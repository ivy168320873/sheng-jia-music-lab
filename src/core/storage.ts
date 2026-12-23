import { sanitizeRecipe } from './localComposer';
import { BUILTIN_GENRES, DEFAULT_STRUCTURE, RELEASE_CHECKS } from '../data/presets';
import type {
  AppState,
  AudioQcResult,
  CheckKey,
  CoverQcResult,
  Genre,
  PromoBrand,
  PromoChannel,
  PromoItem,
  ReleaseProject,
  Settings,
  StreamSnapshot,
  Track,
  TrackMetadata,
  TrackTake,
  Transaction,
} from '../types';

export const STORAGE_KEY_V2 = 'sheng-jia-music-lab-v2';
export const STORAGE_KEY_V1 = 'sheng-jia-music-lab-v1';

export function todayTaipei(): string {
  try {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Taipei' });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function currentMonthTaipei(): string {
  return todayTaipei().slice(0, 7);
}

export function generateId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  );
}

export function clampNum(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, n) : fallback;
}

function cleanText(v: unknown, max = 10000): string {
  return String(v ?? '').slice(0, max);
}

export function createDefaultSettings(): Settings {
  return {
    target: 20000,
    rateLow: 0.003,
    rateHigh: 0.005,
    fx: 32,
    cost: 0,
    experimentStartDate: todayTaipei(),
    phase1Goal: 6,
    catalogGoal: 15,
    defaultArtist: 'SHENG JIA MUSIC LAB',
    defaultDistributor: 'DistroKid',
  };
}

export function createEmptyState(): AppState {
  return {
    version: 2,
    tracks: [],
    customGenres: [],
    releaseProjects: [],
    promoItems: [],
    transactions: [],
    settings: createDefaultSettings(),
    created: new Date().toISOString(),
  };
}

export function getAllGenres(state: AppState): Genre[] {
  return [...BUILTIN_GENRES, ...state.customGenres];
}

export function getGenreById(state: AppState, genreId: string): Genre {
  return getAllGenres(state).find((g) => g.id === genreId) ?? BUILTIN_GENRES[0];
}

export function defaultMetadata(settings?: Partial<Settings>): TrackMetadata {
  return {
    isrc: '',
    primaryArtist: settings?.defaultArtist || 'SHENG JIA MUSIC LAB',
    composer: '',
    producer: '',
    language: 'Instrumental',
    instrumental: true,
    explicit: false,
    aiDisclosure: 'generated',
    aiToolVersion: '',
    releaseProjectId: '',
    trackNumber: 1,
  };
}

function sanitizeAudioQc(raw: unknown): AudioQcResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!o.fileName || typeof o.durationSec !== 'number') return null;
  const status = o.status === 'pass' || o.status === 'warn' || o.status === 'fail' ? o.status : 'warn';
  return {
    fileName: cleanText(o.fileName, 260),
    fileSize: clampNum(o.fileSize),
    mimeType: cleanText(o.mimeType, 100),
    durationSec: clampNum(o.durationSec),
    sampleRate: clampNum(o.sampleRate, 44100),
    channels: clampNum(o.channels, 2),
    peakDbfs: Number.isFinite(Number(o.peakDbfs)) ? Number(o.peakDbfs) : -1,
    rmsDbfs: Number.isFinite(Number(o.rmsDbfs)) ? Number(o.rmsDbfs) : -14,
    estLufs: Number.isFinite(Number(o.estLufs)) ? Number(o.estLufs) : -14,
    clippingSamples: clampNum(o.clippingSamples),
    leadingSilenceSec: clampNum(o.leadingSilenceSec),
    trailingSilenceSec: clampNum(o.trailingSilenceSec),
    waveform: Array.isArray(o.waveform)
      ? o.waveform.slice(0, 120).map((n) => Math.min(1, Math.max(0.02, Number(n) || 0.05)))
      : [],
    status,
    warnings: Array.isArray(o.warnings) ? o.warnings.slice(0, 20).map((w) => cleanText(w, 200)) : [],
    analyzedAt: cleanText(o.analyzedAt, 40),
  };
}

function sanitizeCoverQc(raw: unknown): CoverQcResult | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (!o.fileName || typeof o.width !== 'number') return null;
  const status = o.status === 'pass' || o.status === 'warn' || o.status === 'fail' ? o.status : 'warn';
  return {
    fileName: cleanText(o.fileName, 260),
    fileSize: clampNum(o.fileSize),
    mimeType: cleanText(o.mimeType, 100),
    width: clampNum(o.width),
    height: clampNum(o.height),
    isSquare: Boolean(o.isSquare),
    status,
    warnings: Array.isArray(o.warnings) ? o.warnings.slice(0, 10).map((w) => cleanText(w, 200)) : [],
    analyzedAt: cleanText(o.analyzedAt, 40),
  };
}

/**
 * Validates and upgrades both V1.0 and V2.0 workspace JSON payloads into a clean V2 AppState.
 */
export function validateAndMigrateState(raw: unknown): AppState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('不符合工作區格式');
  }
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.tracks) || !Array.isArray(obj.transactions) || !obj.settings || typeof obj.settings !== 'object') {
    throw new Error('缺少必要欄位（tracks / transactions / settings）');
  }
  if (obj.tracks.length > 2000 || obj.transactions.length > 10000) {
    throw new Error('資料量超出上限');
  }

  const rawSettings = obj.settings as Record<string, unknown>;
  const defaults = createDefaultSettings();
  const low = clampNum(rawSettings.rateLow, defaults.rateLow);
  const high = clampNum(rawSettings.rateHigh, defaults.rateHigh);
  const settings: Settings = {
    target: clampNum(rawSettings.target, defaults.target),
    rateLow: Math.min(low, high),
    rateHigh: Math.max(low, high),
    fx: clampNum(rawSettings.fx, defaults.fx) || 32,
    cost: clampNum(rawSettings.cost, 0),
    experimentStartDate: cleanText(rawSettings.experimentStartDate, 20) || defaults.experimentStartDate,
    phase1Goal: Math.max(1, clampNum(rawSettings.phase1Goal, defaults.phase1Goal)),
    catalogGoal: Math.max(1, clampNum(rawSettings.catalogGoal, defaults.catalogGoal)),
    defaultArtist: cleanText(rawSettings.defaultArtist, 120) || defaults.defaultArtist,
    defaultDistributor: cleanText(rawSettings.defaultDistributor, 120) || defaults.defaultDistributor,
  };

  const customGenres: Genre[] = [];
  const genreIds = new Set<string>(BUILTIN_GENRES.map((g) => g.id));
  if (Array.isArray(obj.customGenres)) {
    for (const item of obj.customGenres.slice(0, 60)) {
      if (!item || typeof item !== 'object') continue;
      const g = item as Record<string, unknown>;
      const gid = cleanText(g.id, 60).trim();
      const name = cleanText(g.name, 60).trim();
      const en = cleanText(g.en, 80).trim();
      if (!gid || !name || !en || genreIds.has(gid)) continue;
      genreIds.add(gid);
      customGenres.push({
        id: gid,
        name,
        en,
        tone: cleanText(g.tone, 120) || 'linear-gradient(145deg,#6fe0b8,#1f5c6e)',
        instrument: cleanText(g.instrument, 500) || 'warm analog synths, soft piano',
        tempo: Math.min(200, Math.max(40, clampNum(g.tempo, 85))),
        mood: cleanText(g.mood, 400) || 'atmospheric and focused',
        titles: Array.isArray(g.titles)
          ? g.titles.slice(0, 20).map((t) => cleanText(t, 120)).filter(Boolean)
          : [],
        custom: true,
      });
    }
  }

  const releaseProjects: ReleaseProject[] = [];
  const projectIds = new Set<string>();
  if (Array.isArray(obj.releaseProjects)) {
    for (const item of obj.releaseProjects.slice(0, 300)) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const pid = cleanText(p.id, 100) || generateId();
      if (projectIds.has(pid)) continue;
      projectIds.add(pid);
      const type = p.type === 'EP' || p.type === 'Album' ? p.type : 'Single';
      const status = p.status === 'submitted' || p.status === 'live' ? p.status : 'planning';
      releaseProjects.push({
        id: pid,
        title: cleanText(p.title, 200) || '未命名發行專案',
        type,
        upc: cleanText(p.upc, 40),
        distributor: cleanText(p.distributor, 120) || settings.defaultDistributor,
        targetDate: cleanText(p.targetDate, 20),
        status,
        notes: cleanText(p.notes, 2000),
        created: cleanText(p.created, 40) || new Date().toISOString(),
      });
    }
  }

  const seenTrackIds = new Set<string>();
  const tracks: Track[] = obj.tracks.map((item) => {
    if (!item || typeof item !== 'object') {
      throw new Error('曲目格式錯誤');
    }
    const t = item as Record<string, unknown>;
    const tid = cleanText(t.id, 100);
    if (!tid || seenTrackIds.has(tid)) {
      throw new Error('曲目 ID 重複或缺漏');
    }
    seenTrackIds.add(tid);

    const rawChecks = (t.checks && typeof t.checks === 'object' ? t.checks : {}) as Record<string, unknown>;
    const checks = Object.fromEntries(
      RELEASE_CHECKS.map(([k]) => [k, Boolean(rawChecks[k])])
    ) as Record<CheckKey, boolean>;

    const rawMeta = (t.meta && typeof t.meta === 'object' ? t.meta : {}) as Record<string, unknown>;
    const baseMeta = defaultMetadata(settings);
    const aiDisclosure =
      rawMeta.aiDisclosure === 'none' || rawMeta.aiDisclosure === 'assisted' || rawMeta.aiDisclosure === 'generated'
        ? rawMeta.aiDisclosure
        : baseMeta.aiDisclosure;

    const meta: TrackMetadata = {
      isrc: cleanText(rawMeta.isrc, 40),
      primaryArtist: cleanText(rawMeta.primaryArtist, 120) || baseMeta.primaryArtist,
      composer: cleanText(rawMeta.composer, 120),
      producer: cleanText(rawMeta.producer, 120),
      language: cleanText(rawMeta.language, 40) || 'Instrumental',
      instrumental: rawMeta.instrumental !== undefined ? Boolean(rawMeta.instrumental) : true,
      explicit: Boolean(rawMeta.explicit),
      aiDisclosure,
      aiToolVersion: cleanText(rawMeta.aiToolVersion, 120),
      releaseProjectId: projectIds.has(cleanText(rawMeta.releaseProjectId, 100))
        ? cleanText(rawMeta.releaseProjectId, 100)
        : '',
      trackNumber: Math.max(1, clampNum(rawMeta.trackNumber, 1)),
    };

    const takes: TrackTake[] = Array.isArray(t.takes)
      ? t.takes.slice(0, 50).map((tk) => {
          const x = (tk && typeof tk === 'object' ? tk : {}) as Record<string, unknown>;
          const tool =
            x.tool === 'Noiz' || x.tool === 'Suno' || x.tool === 'Udio' || x.tool === 'Other'
              ? x.tool
              : 'Noiz';
          return {
            id: cleanText(x.id, 100) || generateId(),
            label: cleanText(x.label, 80) || 'Take',
            tool,
            rating: Math.min(5, Math.max(1, Math.round(clampNum(x.rating, 3)))),
            isKeeper: Boolean(x.isKeeper),
            notes: cleanText(x.notes, 1000),
            createdAt: cleanText(x.createdAt, 40) || new Date().toISOString(),
          };
        })
      : [];

    const monthlyStreams: StreamSnapshot[] = Array.isArray(t.monthlyStreams)
      ? t.monthlyStreams
          .slice(0, 60)
          .map((ms) => {
            const x = (ms && typeof ms === 'object' ? ms : {}) as Record<string, unknown>;
            return {
              month: cleanText(x.month, 10),
              streams: clampNum(x.streams),
            };
          })
          .filter((ms) => /^\d{4}-\d{2}$/.test(ms.month))
      : [];

    const genreId = cleanText(t.genre, 60);
    const validGenre = genreIds.has(genreId) ? genreId : 'night';

    return {
      id: tid,
      title: cleanText(t.title, 200) || 'Untitled Track',
      genre: validGenre,
      bpm: validGenre==='open'?Math.min(300,Math.max(0,clampNum(t.bpm,0))):Math.min(200, Math.max(40, clampNum(t.bpm, 88))),
      duration: cleanText(t.duration, 16) || '3:00',
      moodNote: cleanText(t.moodNote, 600),
      structure: Array.isArray(t.structure) && (t.structure.length > 0 || validGenre==='open')
        ? t.structure.slice(0, 12).map((s) => cleanText(s, 40)).filter(Boolean)
        : [...DEFAULT_STRUCTURE],
      prompt: cleanText(t.prompt),
      promptSunoStyle: cleanText(t.promptSunoStyle, 1000),
      promptSunoStructure: cleanText(t.promptSunoStructure, 4000),
      promptUdio: cleanText(t.promptUdio, 4000),
      cover: cleanText(t.cover),
      provider: cleanText(t.provider, 300),
      license: cleanText(t.license),
      checks,
      released: Boolean(t.released),
      date: cleanText(t.date, 20),
      url: cleanText(t.url, 1000),
      notes: cleanText(t.notes),
      streams: clampNum(t.streams),
      monthlyStreams,
      takes,
      meta,
      ...(t.localRecipe && typeof t.localRecipe === 'object' ? {localRecipe:sanitizeRecipe(t.localRecipe)} : {}),
      audioQc: sanitizeAudioQc(t.audioQc),
      coverQc: sanitizeCoverQc(t.coverQc),
      created: cleanText(t.created, 40) || new Date().toISOString(),
    };
  });

  const promoItems: PromoItem[] = [];
  if (Array.isArray(obj.promoItems)) {
    for (const item of obj.promoItems.slice(0, 1000)) {
      if (!item || typeof item !== 'object') continue;
      const p = item as Record<string, unknown>;
      const brand: PromoBrand =
        p.brand === 'SHENG JIA AUTO LAB' || p.brand === 'SHENG JIA MUSIC LAB' || p.brand === '獨立社群 / 合作'
          ? p.brand
          : 'SHENG JIA AUTO LAB';
      const channel: PromoChannel =
        p.channel === 'YouTube 長片配樂' ||
        p.channel === 'YouTube Shorts' ||
        p.channel === 'IG Reels' ||
        p.channel === 'TikTok' ||
        p.channel === 'Spotify Canvas' ||
        p.channel === 'Podcast / 其他'
          ? p.channel
          : 'YouTube 長片配樂';
      const status = p.status === 'editing' || p.status === 'published' ? p.status : 'planned';
      promoItems.push({
        id: cleanText(p.id, 100) || generateId(),
        trackId: seenTrackIds.has(cleanText(p.trackId, 100)) ? cleanText(p.trackId, 100) : '',
        brand,
        channel,
        title: cleanText(p.title, 200) || '未命名影音企劃',
        usageNote: cleanText(p.usageNote, 1000),
        publishDate: cleanText(p.publishDate, 20),
        status,
        url: cleanText(p.url, 1000),
        created: cleanText(p.created, 40) || new Date().toISOString(),
      });
    }
  }

  const transactions: Transaction[] = obj.transactions.map((item) => {
    const x = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const type = x.type === 'income' ? 'income' : 'cost';
    const defaultCat = type === 'income' ? 'Spotify 串流分潤' : '其他成本';
    return {
      id: cleanText(x.id, 100) || generateId(),
      date: cleanText(x.date, 20) || todayTaipei(),
      type,
      category: cleanText(x.category, 80) || defaultCat,
      amount: clampNum(x.amount),
      note: cleanText(x.note, 500),
      trackId: seenTrackIds.has(cleanText(x.trackId, 100)) ? cleanText(x.trackId, 100) : undefined,
    };
  });

  return {
    version: 2,
    tracks,
    customGenres,
    releaseProjects,
    promoItems,
    transactions,
    settings,
    created: cleanText(obj.created, 40) || new Date().toISOString(),
  };
}

export function loadStateFromStorage(): { state: AppState; migratedFromV1: boolean; error?: string } {
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      return { state: validateAndMigrateState(JSON.parse(rawV2)), migratedFromV1: false };
    }
    const rawV1 = localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = validateAndMigrateState(JSON.parse(rawV1));
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(migrated));
      return { state: migrated, migratedFromV1: true };
    }
    return { state: createEmptyState(), migratedFromV1: false };
  } catch (err) {
    return {
      state: createEmptyState(),
      migratedFromV1: false,
      error: err instanceof Error ? err.message : '載入失敗',
    };
  }
}

export function saveStateToStorage(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function checkCount(track: Track): number {
  return RELEASE_CHECKS.filter(([k]) => track.checks[k]).length;
}

export function isTrackReady(track: Track): boolean {
  return (
    checkCount(track) === RELEASE_CHECKS.length &&
    track.license.trim().length > 0 &&
    track.provider.trim().length > 0
  );
}

export function trackStatusLabel(track: Track): '已發行' | '待送審' | '製作中' | '草稿' {
  if (track.released) return '已發行';
  if (isTrackReady(track)) return '待送審';
  if (track.prompt.trim().length > 0) return '製作中';
  return '草稿';
}

function escapeCsvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}

export function buildLibraryCsv(state: AppState): string {
  const header = [
    '曲名',
    '曲風',
    '狀態',
    'BPM',
    '長度',
    '累計播放量',
    '發行專案',
    'ISRC',
    '藝名',
    'AI揭露',
    '生成平台',
    '授權紀錄',
    '發行日期',
    '發行網址',
    '音質檢測',
    '封面檢測',
    'Noiz/通用提示詞',
    'Suno風格',
    '封面提示詞',
  ];
  const rows = [
    header,
    ...state.tracks.map((t) => {
      const proj = state.releaseProjects.find((p) => p.id === t.meta.releaseProjectId);
      return [
        t.title,
        getGenreById(state, t.genre).name,
        trackStatusLabel(t),
        t.bpm,
        t.duration,
        t.streams,
        proj ? `${proj.title} (${proj.type})` : '',
        t.meta.isrc,
        t.meta.primaryArtist,
        t.meta.aiDisclosure,
        t.provider,
        t.license,
        t.date,
        t.url,
        t.audioQc ? `${t.audioQc.status} (${t.audioQc.estLufs.toFixed(1)} LUFS)` : '未檢測',
        t.coverQc ? `${t.coverQc.status} (${t.coverQc.width}x${t.coverQc.height})` : '未檢測',
        t.prompt,
        t.promptSunoStyle,
        t.cover,
      ];
    }),
  ];
  return '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
}

export function buildDistributorSheetMarkdown(state: AppState, projectId?: string): string {
  const project = projectId ? state.releaseProjects.find((p) => p.id === projectId) : undefined;
  const tracks = project
    ? state.tracks
        .filter((t) => t.meta.releaseProjectId === project.id)
        .sort((a, b) => a.meta.trackNumber - b.meta.trackNumber)
    : state.tracks;

  const lines: string[] = [
    `# SHENG JIA MUSIC LAB — 發行商送審 Metadata 清單`,
    ``,
    `- 匯出日期：${todayTaipei()}`,
    project ? `- 發行專案：${project.title} (${project.type})` : `- 範圍：全部曲目（共 ${tracks.length} 首）`,
    project ? `- 發行商：${project.distributor || state.settings.defaultDistributor}` : `- 預設發行商：${state.settings.defaultDistributor}`,
    project && project.upc ? `- UPC：${project.upc}` : `- UPC：待發行商核發`,
    project && project.targetDate ? `- 預計發行日：${project.targetDate}` : '',
    ``,
    `> 注意：本表為自我整理之送審詮釋資料與授權紀錄，實際送審前請確認各平台最新 AI 政策與商業發行權文件。`,
    ``,
  ].filter((x) => x !== '');

  tracks.forEach((t, idx) => {
    const genre = getGenreById(state, t.genre);
    const aiLabel =
      t.meta.aiDisclosure === 'generated'
        ? 'AI 生成（需依平台政策揭露）'
        : t.meta.aiDisclosure === 'assisted'
          ? 'AI 輔助創作'
          : '純人工製作';
    lines.push(`## ${t.meta.trackNumber || idx + 1}. ${t.title}`);
    lines.push(`- **藝名 (Primary Artist)**：${t.meta.primaryArtist || state.settings.defaultArtist}`);
    lines.push(`- **曲風 (Genre)**：${genre.name} (${genre.en}) · ${t.bpm} BPM · ${t.duration}`);
    lines.push(`- **ISRC**：${t.meta.isrc || '（由發行商自動配發）'}`);
    lines.push(`- **作曲 / 製作 (Composer / Producer)**：${t.meta.composer || '—'} / ${t.meta.producer || '—'}`);
    lines.push(`- **人聲與分級**：${t.meta.instrumental ? '純音樂 Instrumental' : t.meta.language} · ${t.meta.explicit ? 'Explicit' : 'Clean'}`);
    lines.push(`- **AI 使用揭露**：${aiLabel}${t.meta.aiToolVersion ? `（${t.meta.aiToolVersion}）` : ''}`);
    lines.push(`- **生成平台與方案**：${t.provider || '未填寫'}`);
    lines.push(`- **授權憑證紀錄**：${t.license || '未填寫'}`);
    lines.push(`- **自查進度**：${checkCount(t)} / ${RELEASE_CHECKS.length}${isTrackReady(t) ? '（符合送審條件）' : '（未完成）'}`);
    if (t.audioQc) {
      lines.push(
        `- **本機音質檢測**：${t.audioQc.status.toUpperCase()} · ${t.audioQc.durationSec.toFixed(1)}s · ${t.audioQc.sampleRate}Hz · Peak ${t.audioQc.peakDbfs.toFixed(1)} dBFS · 約 ${t.audioQc.estLufs.toFixed(1)} LUFS`
      );
    }
    if (t.coverQc) {
      lines.push(
        `- **本機封面檢測**：${t.coverQc.status.toUpperCase()} · ${t.coverQc.width}×${t.coverQc.height}px`
      );
    }
    lines.push('');
  });

  return lines.join('\n');
}
