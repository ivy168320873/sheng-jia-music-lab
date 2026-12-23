import { mountOpenStudio } from './components/openStudio';
import { mountLocalProduction } from './components/localProduction';
import './styles/main.css';
import { mountAudioPlayer, stopActiveAudio } from './components/audioPlayer';
import { computeFinanceSimulation } from './core/analytics';
import { analyzeAudioFile } from './core/audioQc';
import { analyzeCoverFile } from './core/coverQc';
import { copyToClipboard, downloadTextFile, escapeHTML, formatMoney, formatNumber } from './core/format';
import {
  deleteSingleMedia,
  deleteTrackMedia,
  formatBytes,
  getMediaBlob,
  getMediaStorageSummary,
  saveMediaFile,
} from './core/mediaDb';
import { buildMultiToolPrompts } from './core/prompts';
import {
  buildDistributorSheetMarkdown,
  buildLibraryCsv,
  clampNum,
  currentMonthTaipei,
  defaultMetadata,
  generateId,
  getGenreById,
  isTrackReady,
  loadStateFromStorage,
  saveStateToStorage,
  todayTaipei,
  validateAndMigrateState,
} from './core/storage';
import {
  DEFAULT_STRUCTURE,
  GENRE_TONES,
  PAGES,
  RELEASE_CHECKS,
} from './data/presets';
import type { AppState, CheckKey, PageId, PromoBrand, PromoChannel, Track } from './types';
import { renderCreate, type CreateViewState, type PromptTab } from './views/create';
import { renderDashboard } from './views/dashboard';
import { renderFinance, type FinanceViewState } from './views/finance';
import { renderLibrary, type LibraryViewState } from './views/library';
import { buildVideoCreditSnippet, renderPromo, type PromoViewState } from './views/promo';
import { renderRelease } from './views/release';

const NAV_ICONS: Record<PageId, string> = {
  dash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
  create: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v18M3 12h18M6 6l12 12M18 6 6 18" stroke-linecap="round"/></svg>',
  library: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  release: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
  promo: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>',
  finance: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="m7 14 4-4 3 3 6-6"/></svg>',
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const initial = loadStateFromStorage();
let state: AppState = initial.state;
let page: PageId = 'dash';
let toastTimer: number | undefined;
let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
const coverUrlCache = new Map<string, string>();

const createUi: CreateViewState = {
  genreId: 'night',
  structure: [...DEFAULT_STRUCTURE],
  promptTab: 'general',
  draft: null,
};

const libraryUi: LibraryViewState = {
  search: '',
  genreFilter: 'all',
  statusFilter: 'all',
  sortBy: 'newest',
  editingId: null,
  editorTab: 'studio',
};

const promoUi: PromoViewState = {
  brandFilter: 'all',
  statusFilter: 'all',
};

const financeUi: FinanceViewState = {
  ledgerFilter: 'all',
  simStreams: 100000,
  txnTypeDraft: 'cost',
};

const q = <T extends Element = HTMLElement>(sel: string): T | null => document.querySelector<T>(sel);

function toast(msg: string): void {
  const el = q('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.add('hidden'), 3000);
}

function persist(): boolean {
  const ok = saveStateToStorage(state);
  if (!ok) {
    toast('瀏覽器儲存失敗，請立即匯出 JSON 備份。');
  }
  return ok;
}

function revokeCoverCache(trackId?: string): void {
  if (trackId) {
    const existing = coverUrlCache.get(trackId);
    if (existing) {
      URL.revokeObjectURL(existing);
      coverUrlCache.delete(trackId);
    }
    return;
  }
  for (const url of coverUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  coverUrlCache.clear();
}

async function refreshStorageBadge(): Promise<void> {
  const badge = q('#storage-badge');
  if (!badge) return;
  const summary = await getMediaStorageSummary();
  badge.textContent =
    summary.count > 0
      ? `本機影音快取：${summary.count} 檔 (${formatBytes(summary.totalBytes)})`
      : 'IndexedDB 影音快取就緒';
}

async function hydrateCoverSlots(): Promise<void> {
  const slots = document.querySelectorAll<HTMLElement>('[data-cover-slot]');
  if (slots.length === 0) return;

  for (const slot of slots) {
    const trackId = slot.dataset.coverSlot;
    if (!trackId) continue;

    let url = coverUrlCache.get(trackId);
    if (!url) {
      const media = await getMediaBlob(trackId, 'cover');
      if (media) {
        url = URL.createObjectURL(media.blob);
        coverUrlCache.set(trackId, url);
      }
    }
    if (url && document.body.contains(slot)) {
      slot.innerHTML = `<img src="${url}" alt="專輯封面" />`;
    }
  }
}

async function hydrateAudioPlayer(): Promise<void> {
  const container = q<HTMLElement>('#active-audio-player');
  if (!container) return;
  const trackId = container.dataset.playerTrack;
  if (!trackId) return;
  await mountAudioPlayer(container, trackId);
}

function openModal(title: string, bodyHtml: string): void {
  const root = q('#modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-card">
      <div class="modal-head">
        <h2 id="modal-title" style="margin:0">${escapeHTML(title)}</h2>
        <button type="button" class="btn small ghost" data-act="close-modal" aria-label="關閉">✕</button>
      </div>
      ${bodyHtml}
    </div>
  `;
  root.classList.remove('hidden');
}

function closeModal(): void {
  const root = q('#modal-root');
  if (!root) return;
  root.classList.add('hidden');
  root.innerHTML = '';
}

function go(nextPage: PageId): void {
  if (page !== nextPage) {
    stopActiveAudio();
  }
  page = nextPage;
  render();
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}

function updateFinanceLiveOutput(): void {
  if (page !== 'finance') return;
  const streams = clampNum(q<HTMLInputElement>('#sim-streams')?.value);
  const low = clampNum(q<HTMLInputElement>('#low')?.value);
  const high = clampNum(q<HTMLInputElement>('#high')?.value);
  const fx = clampNum(q<HTMLInputElement>('#fx')?.value);
  const monthlyCost = clampNum(q<HTMLInputElement>('#sim-cost')?.value);
  const targetNet = clampNum(q<HTMLInputElement>('#target')?.value);
  financeUi.simStreams = streams;

  const sim = computeFinanceSimulation({
    streams,
    rateLow: low,
    rateHigh: high,
    fx,
    monthlyCost,
    targetNet,
  });

  const grossEl = q('#gross');
  const netEl = q('#net');
  const beEl = q('#breakeven');
  const goalEl = q('#goal');

  if (grossEl) grossEl.textContent = `${formatMoney(sim.grossLow)}～${formatMoney(sim.grossHigh)}`;
  if (netEl) netEl.textContent = `${formatMoney(sim.netLow)}～${formatMoney(sim.netHigh)}`;
  if (beEl) {
    beEl.textContent = !sim.valid
      ? '—'
      : monthlyCost <= 0
        ? '0 次（無固定成本）'
        : `${formatNumber(sim.breakEvenLow)}～${formatNumber(sim.breakEvenHigh)} 次`;
  }
  if (goalEl) {
    goalEl.textContent = sim.valid
      ? `${formatNumber(sim.goalStreamsLow)}～${formatNumber(sim.goalStreamsHigh)} 次`
      : '請輸入正數費率與匯率';
  }
}

let disposeLocalProduction: (()=>void)|null=null;
let disposeOpenStudio: (()=>void)|null=null;
let creativeMode: 'open'|'legacy'='open';
function render(): void {
  disposeLocalProduction?.(); disposeLocalProduction=null;
  disposeOpenStudio?.(); disposeOpenStudio=null;
  const navEl = q('#main-nav');
  if (navEl) {
    navEl.innerHTML = PAGES.map((p) => {
      const badge =
        p.id === 'library'
          ? state.tracks.length
          : p.id === 'promo'
            ? state.promoItems.length
            : p.id === 'release'
              ? state.releaseProjects.length
              : null;
      return `
        <button type="button" data-nav="${p.id}" class="${page === p.id ? 'active' : ''}">
          <span class="nav-icon" aria-hidden="true">${NAV_ICONS[p.id]}</span>
          <span>${p.shortLabel}</span>
          ${badge !== null && badge > 0 ? `<span class="nav-badge">${badge}</span>` : ''}
        </button>
      `;
    }).join('');
  }

  const pageMeta = PAGES.find((p) => p.id === page) ?? PAGES[0];
  const crumbEl = q('#crumb');
  const headingEl = q('#heading');
  const actionsEl = q('#header-actions');
  const viewEl = q('#view');

  if (crumbEl) crumbEl.textContent = pageMeta.label;
  if (headingEl) headingEl.textContent = pageMeta.heading;
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button class="btn small" type="button" data-act="backup">匯出備份</button>
      <button class="btn small" type="button" data-act="import">還原備份</button>
    `;
  }

  if (viewEl) {
    if (page === 'dash') viewEl.innerHTML = renderDashboard(state);
    else if (page === 'create') viewEl.innerHTML = `<div class="studio-switch tabs"><button class="tab-btn ${creativeMode==='open'?'active':''}" data-creative-mode="open" type="button">開放式 AI 創作</button><button class="tab-btn ${creativeMode==='legacy'?'active':''}" data-creative-mode="legacy" type="button">舊版企劃工具</button></div>`+(creativeMode==='open'?'<div id="open-studio"></div>':renderCreate(state,createUi));
    else if (page === 'library') viewEl.innerHTML = renderLibrary(state, libraryUi);
    else if (page === 'release') viewEl.innerHTML = renderRelease(state);
    else if (page === 'promo') viewEl.innerHTML = renderPromo(state, promoUi);
    else if (page === 'finance') viewEl.innerHTML = renderFinance(state, financeUi);
  }

  const openStudio=q<HTMLElement>('#open-studio');
  if(openStudio) disposeOpenStudio=mountOpenStudio(openStudio,async (input,result,file)=>{
    const workspace=state;
    const qc=await analyzeAudioFile(file);
    if(state!==workspace)throw new Error('資料已還原或變更，請重新收錄。');
    const id=generateId(), seconds=Math.round(qc.durationSec), title=input.title.trim()||'AI 原創作品';
    const model=String(result.dit_model||'ACE-Step 1.5').slice(0,120);
    const tempo=Number(result.metas?.bpm||input.bpm||0);
    const t:Track={id,title,genre:'open',bpm:Number.isFinite(tempo)&&tempo>=30&&tempo<=300?Math.round(tempo):0,
      duration:Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'),moodNote:input.prompt.slice(0,600),
      structure:[],prompt:input.prompt,promptSunoStyle:'',promptSunoStructure:'',promptUdio:'',
      cover:'Original square album artwork for '+title+'. No logos or copyrighted characters.',
      provider:'ACE-Step 1.5 / '+model,license:'',checks:Object.fromEntries(RELEASE_CHECKS.map(([k])=>[k,false])) as Record<CheckKey,boolean>,
      released:false,date:'',url:'',notes:'【開放式 AI 生成紀錄】\n' + JSON.stringify({input,returnedPrompt:result.prompt,returnedLyrics:result.lyrics,metas:result.metas,seed:result.seed_value,model,lmModel:result.lm_model},null,2).slice(0,8500)+'\n授權與發行資格尚未確認。',
      streams:0,monthlyStreams:[],takes:[],meta:{...defaultMetadata(state.settings),instrumental:input.voice==='instrumental',
        language:input.voice==='instrumental'?'Instrumental':input.language,aiDisclosure:'generated',aiToolVersion:model},
      audioQc:qc,coverQc:null,created:new Date().toISOString()};
    await saveMediaFile(id,'audio',file);
    if(state!==workspace){await deleteSingleMedia(id,'audio');throw new Error('資料已變更，請重試。');}
    state.tracks.unshift(t);
    if(!persist()){state.tracks=state.tracks.filter(x=>x.id!==id);await deleteSingleMedia(id,'audio');throw new Error('曲庫儲存失敗，請下載音檔備份。');}
    toast('已收錄 AI 原創音檔與音質檢測結果');void refreshStorageBadge();
    const libButton=q<HTMLElement>('button[data-nav="library"]');
    if(libButton){let badge=libButton.querySelector('.nav-badge');if(!badge){badge=document.createElement('span');badge.className='nav-badge';libButton.append(badge);}badge.textContent=String(state.tracks.length);}
  });
  const productionPanel=q<HTMLElement>('[data-local-production]');
  const productionTrack=productionPanel?state.tracks.find(t=>t.id===productionPanel.dataset.localProduction):null;
  if(productionPanel&&productionTrack){
    disposeLocalProduction=mountLocalProduction(productionPanel,productionTrack,async(kind,file,recipe)=>{
      if(!state.tracks.includes(productionTrack)||productionTrack.released)throw new Error('作品已變更或發行，請重新整理。');
      if(kind==='audio'){
        const qc=await analyzeAudioFile(file);
        if(!state.tracks.includes(productionTrack)||productionTrack.released)throw new Error('作品已變更。');
        await saveMediaFile(productionTrack.id,'audio',file);
        stopActiveAudio();
        productionTrack.audioQc=qc;
        productionTrack.localRecipe=recipe;
        productionTrack.bpm=recipe.bpm;
        productionTrack.duration=Math.floor(recipe.seconds/60)+':'+String(recipe.seconds%60).padStart(2,'0');
        if(productionTrack.provider||productionTrack.license){
          productionTrack.notes += '\n\n【採用新本機音檔前的原始權利紀錄】\n生成工具：'+productionTrack.provider+'\n授權憑證：'+productionTrack.license;
        }
        productionTrack.provider='SHENG JIA MUSIC LAB '+(recipe.arrangement==='classic'?'V3.0 經典循環':'V3.1 進展式')+'（本機程序化合成）';
        productionTrack.license='';
        productionTrack.meta.aiToolVersion='SHENG JIA MUSIC LAB '+(recipe.arrangement==='classic'?'V3.0 classic':'V3.1 '+recipe.arrangement)+' (procedural composition)';
        for(const [key] of RELEASE_CHECKS)productionTrack.checks[key]=false;
      }else{
        const qc=await analyzeCoverFile(file);
        if(!state.tracks.includes(productionTrack)||productionTrack.released)throw new Error('作品已變更。');
        await saveMediaFile(productionTrack.id,'cover',file);
        revokeCoverCache(productionTrack.id);
        productionTrack.coverQc=qc;
        productionTrack.checks.art=false;
      }
      const ok=persist();render();if(!ok)throw new Error('媒體已儲存，但曲庫設定儲存失敗，請備份資料。');
    },toast);
  }
  void hydrateCoverSlots();
  void hydrateAudioPlayer();
  void refreshStorageBadge();
}

function createDraftFromForm(): void {
  const genre = getGenreById(state, createUi.genreId);
  const titleInput = q<HTMLInputElement>('#create-title')?.value ?? '';
  const bpm = Math.min(200, Math.max(40, clampNum(q<HTMLInputElement>('#create-tempo')?.value, genre.tempo)));
  const duration = q<HTMLSelectElement>('#create-duration')?.value || '3:00';
  const moodNote = q<HTMLTextAreaElement>('#create-mood')?.value ?? '';

  const prompts = buildMultiToolPrompts({
    title: titleInput,
    genre,
    bpm,
    duration,
    moodNote,
    structure: createUi.structure.length ? createUi.structure : [...DEFAULT_STRUCTURE],
    existingTitles: state.tracks.map((t) => t.title),
    nextIndex: state.tracks.length + 1,
  });

  createUi.draft = {
    id: generateId(),
    title: prompts.title,
    genre: genre.id,
    bpm,
    duration,
    moodNote: moodNote.trim(),
    structure: createUi.structure.length ? [...createUi.structure] : [...DEFAULT_STRUCTURE],
    prompt: prompts.general,
    promptSunoStyle: prompts.sunoStyle,
    promptSunoStructure: prompts.sunoStructure,
    promptUdio: prompts.udio,
    cover: prompts.cover,
    provider: '',
    license: '',
    checks: Object.fromEntries(RELEASE_CHECKS.map(([k]) => [k, false])) as Record<CheckKey, boolean>,
    released: false,
    date: '',
    url: '',
    notes: '',
    streams: 0,
    monthlyStreams: [],
    takes: [],
    meta: defaultMetadata(state.settings),
    audioQc: null,
    coverQc: null,
    created: new Date().toISOString(),
  };

  render();
  toast('已產生 Noiz / Suno / Udio 與封面提示詞');
}

// Global Click Delegation
document.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement | null;
  if (!target) return;

  // Close modal when clicking backdrop directly
  if (target.id === 'modal-root') {
    closeModal();
    return;
  }

  const btn = target.closest<HTMLElement>('button');
  if (!btn) return;

  // Navigation
  if (btn.dataset.nav) {
    go(btn.dataset.nav as PageId);
    return;
  }

  if(btn.dataset.creativeMode==='open'||btn.dataset.creativeMode==='legacy'){
    creativeMode=btn.dataset.creativeMode;render();return;
  }

  // Genre select
  if (btn.dataset.genre) {
    createUi.genreId = btn.dataset.genre;
    createUi.draft = null;
    render();
    return;
  }

  // Delete custom genre
  if (btn.dataset.delGenre) {
    const gid = btn.dataset.delGenre;
    if (confirm('確定刪除此自訂曲風？（既有曲目將改為預設曲風顯示）')) {
      state.customGenres = state.customGenres.filter((g) => g.id !== gid);
      createUi.genreId = 'night';
      createUi.draft = null;
      persist();
      render();
      toast('已刪除自訂曲風');
    }
    return;
  }

  // Structure section chip toggle
  if (btn.dataset.toggleSection) {
    const sid = btn.dataset.toggleSection;
    if (createUi.structure.includes(sid)) {
      if (createUi.structure.length > 1) {
        createUi.structure = createUi.structure.filter((x) => x !== sid);
      } else {
        toast('請至少保留 1 個段落');
      }
    } else {
      createUi.structure = [...createUi.structure, sid];
    }
    render();
    return;
  }

  // Prompt output tab
  if (btn.dataset.promptTab) {
    createUi.promptTab = btn.dataset.promptTab as PromptTab;
    render();
    return;
  }

  // Copy draft prompt
  if (btn.dataset.copyDraft && createUi.draft) {
    const key = btn.dataset.copyDraft;
    const map: Record<string, string> = {
      general: createUi.draft.prompt,
      sunoStyle: createUi.draft.promptSunoStyle,
      sunoStructure: createUi.draft.promptSunoStructure,
      udio: createUi.draft.promptUdio,
      cover: createUi.draft.cover,
    };
    const ok = await copyToClipboard(map[key] ?? '');
    toast(ok ? '已複製到剪貼簿' : '無法自動複製，請手動選取文字');
    return;
  }

  // Library studio edit
  if (btn.dataset.edit) {
    stopActiveAudio();
    libraryUi.editingId = btn.dataset.edit;
    libraryUi.editorTab = 'studio';
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  // Library studio inner tab
  if (btn.dataset.editorTab) {
    stopActiveAudio();
    libraryUi.editorTab = btn.dataset.editorTab as LibraryViewState['editorTab'];
    render();
    return;
  }

  // Quick stream update modal
  if (btn.dataset.quickStream) {
    const track = state.tracks.find((t) => t.id === btn.dataset.quickStream);
    if (!track) return;
    openModal(
      `更新播放量：${track.title}`,
      `
      <form id="modal-stream-form" data-track-id="${escapeHTML(track.id)}">
        <div class="field">
          <label for="m-streams">最新累計播放量（Spotify 1,000 次分潤門檻）</label>
          <input id="m-streams" type="number" min="0" value="${track.streams}" required />
        </div>
        <p class="subtle">目前進度：${formatNumber(track.streams)} / 1,000 次。儲存後同步紀錄本月快照。</p>
        <div class="actions">
          <button class="btn primary" type="submit">更新播放量</button>
          <button class="btn" type="button" data-act="close-modal">取消</button>
        </div>
      </form>
    `
    );
    return;
  }

  // Log monthly stream snapshot
  if (btn.dataset.logMonthStream) {
    const track = state.tracks.find((t) => t.id === btn.dataset.logMonthStream);
    if (!track) return;
    const val = clampNum(q<HTMLInputElement>('#edit-streams')?.value, track.streams);
    track.streams = val;
    const ym = currentMonthTaipei();
    const existing = track.monthlyStreams.find((m) => m.month === ym);
    if (existing) existing.streams = val;
    else track.monthlyStreams.push({ month: ym, streams: val });
    persist();
    render();
    toast(`已記錄 ${ym} 累計播放快照：${formatNumber(val)} 次`);
    return;
  }

  // Copy track prompt in editor
  if (btn.dataset.copyTrackPrompt) {
    const track = state.tracks.find((t) => t.id === btn.dataset.copyTrackPrompt);
    if (track) {
      const ok = await copyToClipboard(track.prompt);
      toast(ok ? '已複製音樂提示詞' : '複製失敗');
    }
    return;
  }

  // Remove audio / cover media
  if (btn.dataset.removeAudio) {
    const track = state.tracks.find((t) => t.id === btn.dataset.removeAudio);
    if (track && confirm('確定移除此曲目的本機音檔與 QC 數據？')) {
      stopActiveAudio();
      await deleteSingleMedia(track.id, 'audio');
      track.audioQc = null;
      persist();
      render();
      toast('已移除本機音檔');
    }
    return;
  }

  if (btn.dataset.removeCover) {
    const track = state.tracks.find((t) => t.id === btn.dataset.removeCover);
    if (track && confirm('確定移除此曲目的本機封面圖？')) {
      await deleteSingleMedia(track.id, 'cover');
      revokeCoverCache(track.id);
      track.coverQc = null;
      persist();
      render();
      toast('已移除本機封面');
    }
    return;
  }

  // Toggle keeper take
  if (btn.dataset.toggleKeeper) {
    const [trackId, takeId] = btn.dataset.toggleKeeper.split('|');
    const track = state.tracks.find((t) => t.id === trackId);
    if (track) {
      const targetTake = track.takes.find((tk) => tk.id === takeId);
      if (targetTake) {
        const nextVal = !targetTake.isKeeper;
        track.takes.forEach((tk) => {
          tk.isKeeper = tk.id === takeId ? nextVal : false;
        });
        persist();
        render();
        toast(nextVal ? `已設為採用版：${targetTake.label}` : '已取消採用標記');
      }
    }
    return;
  }

  // Delete take
  if (btn.dataset.delTake) {
    const [trackId, takeId] = btn.dataset.delTake.split('|');
    const track = state.tracks.find((t) => t.id === trackId);
    if (track) {
      track.takes = track.takes.filter((tk) => tk.id !== takeId);
      persist();
      render();
      toast('已刪除版本紀錄');
    }
    return;
  }

  // Delete track
  if (btn.dataset.delete) {
    const tid = btn.dataset.delete;
    if (confirm('確定刪除此曲目與本機掛載音檔／封面？')) {
      stopActiveAudio();
      await deleteTrackMedia(tid);
      revokeCoverCache(tid);
      state.tracks = state.tracks.filter((t) => t.id !== tid);
      if (libraryUi.editingId === tid) libraryUi.editingId = null;
      persist();
      render();
      toast('已刪除作品');
    }
    return;
  }

  // Release: export distributor sheet
  if (btn.dataset.exportSheet) {
    const scope = btn.dataset.exportSheet;
    const md = buildDistributorSheetMarkdown(state, scope === 'all' ? undefined : scope);
    const filename =
      scope === 'all'
        ? 'SHENG_JIA_MUSIC_LAB_發行送審清單.md'
        : `SHENG_JIA_MUSIC_LAB_送審清單_${scope.slice(0, 8)}.md`;
    downloadTextFile(filename, md, 'text/markdown;charset=utf-8');
    toast('已匯出發行商送審清單 (.md)');
    return;
  }

  // Release: delete project
  if (btn.dataset.delProject) {
    const pid = btn.dataset.delProject;
    if (confirm('確定刪除此發行專案？（曲目本身不會被刪除，將改回獨立單曲）')) {
      state.releaseProjects = state.releaseProjects.filter((p) => p.id !== pid);
      state.tracks.forEach((t) => {
        if (t.meta.releaseProjectId === pid) t.meta.releaseProjectId = '';
      });
      persist();
      render();
      toast('已刪除發行專案');
    }
    return;
  }

  // Promo: cycle status
  if (btn.dataset.cyclePromo) {
    const item = state.promoItems.find((p) => p.id === btn.dataset.cyclePromo);
    if (item) {
      item.status = item.status === 'planned' ? 'editing' : item.status === 'editing' ? 'published' : 'planned';
      persist();
      render();
      toast('已切換推廣狀態');
    }
    return;
  }

  // Promo: copy credit snippet
  if (btn.dataset.copyCredit) {
    const item = state.promoItems.find((p) => p.id === btn.dataset.copyCredit);
    if (item) {
      const ok = await copyToClipboard(buildVideoCreditSnippet(state, item));
      toast(ok ? '已複製影片資訊欄配樂標註' : '無法自動複製');
    }
    return;
  }

  // Promo: delete
  if (btn.dataset.delPromo) {
    if (confirm('確定刪除此影音推廣排程？')) {
      state.promoItems = state.promoItems.filter((p) => p.id !== btn.dataset.delPromo);
      persist();
      render();
      toast('已刪除推廣排程');
    }
    return;
  }

  // Finance: ledger filter
  if (btn.dataset.ledgerFilter) {
    financeUi.ledgerFilter = btn.dataset.ledgerFilter as FinanceViewState['ledgerFilter'];
    render();
    return;
  }

  // Finance: delete transaction
  if (btn.dataset.delTxn) {
    if (confirm('確定刪除此筆收支紀錄？')) {
      state.transactions = state.transactions.filter((x) => x.id !== btn.dataset.delTxn);
      persist();
      render();
      toast('已刪除收支紀錄');
    }
    return;
  }

  // Named Actions
  switch (btn.dataset.act) {
    case 'close-modal':
      closeModal();
      break;
    case 'backup':
      downloadTextFile(
        `SHENG_JIA_MUSIC_LAB_v3_backup_${todayTaipei()}.json`,
        JSON.stringify(state, null, 2),
        'application/json'
      );
      toast('已匯出 V3.1 JSON 備份（不含本機大檔音訊）');
      break;
    case 'import':
      q<HTMLInputElement>('#importInput')?.click();
      break;
    case 'csv':
      downloadTextFile('SHENG_JIA_MUSIC_LAB_曲庫_V3.csv', buildLibraryCsv(state), 'text/csv;charset=utf-8');
      toast('已匯出曲庫 CSV');
      break;
    case 'close-editor':
      stopActiveAudio();
      libraryUi.editingId = null;
      render();
      break;
    case 'save-draft':
      if (createUi.draft) {
        if (state.tracks.some((t) => t.id === createUi.draft!.id)) {
          toast('這份企劃已加入曲庫');
          break;
        }
        state.tracks.unshift(createUi.draft);
        const savedId = createUi.draft.id;
        createUi.draft = null;
        persist();
        libraryUi.editingId = savedId;
        libraryUi.editorTab = 'studio';
        go('library');
        toast('已加入曲庫並開啟工作室');
      }
      break;
    case 'save-settings': {
      const low = clampNum(q<HTMLInputElement>('#low')?.value);
      const high = clampNum(q<HTMLInputElement>('#high')?.value);
      const fx = clampNum(q<HTMLInputElement>('#fx')?.value);
      if (!low || !high || !fx || low > high) {
        toast('請輸入正數，且低情境不可大於高情境。');
        break;
      }
      state.settings = {
        ...state.settings,
        rateLow: low,
        rateHigh: high,
        fx,
        cost: clampNum(q<HTMLInputElement>('#sim-cost')?.value),
        target: clampNum(q<HTMLInputElement>('#target')?.value),
      };
      persist();
      updateFinanceLiveOutput();
      toast('已儲存估算參數');
      break;
    }
    case 'open-exp-modal':
      openModal(
        '調整 90 天實驗與預設發行設定',
        `
        <form id="modal-exp-form">
          <div class="field">
            <label for="m-start-date">90 天實驗起始日</label>
            <input id="m-start-date" type="date" value="${escapeHTML(state.settings.experimentStartDate)}" required />
          </div>
          <div class="formrows">
            <div class="field">
              <label for="m-phase1-goal">第 1 階段目標首數</label>
              <input id="m-phase1-goal" type="number" min="1" max="50" value="${state.settings.phase1Goal}" required />
            </div>
            <div class="field">
              <label for="m-catalog-goal">90 天累計曲庫目標</label>
              <input id="m-catalog-goal" type="number" min="1" max="200" value="${state.settings.catalogGoal}" required />
            </div>
          </div>
          <div class="formrows">
            <div class="field">
              <label for="m-default-artist">預設藝名</label>
              <input id="m-default-artist" value="${escapeHTML(state.settings.defaultArtist)}" maxlength="120" />
            </div>
            <div class="field">
              <label for="m-default-dist">預設發行商</label>
              <input id="m-default-dist" value="${escapeHTML(state.settings.defaultDistributor)}" maxlength="120" />
            </div>
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">儲存設定</button>
            <button class="btn" type="button" data-act="close-modal">取消</button>
          </div>
        </form>
      `
      );
      break;
    case 'open-genre-modal':
      openModal(
        '新增自訂曲風模板',
        `
        <form id="modal-genre-form">
          <div class="formrows">
            <div class="field">
              <label for="mg-name">中文曲風名</label>
              <input id="mg-name" required maxlength="40" placeholder="例：雨夜爵士" />
            </div>
            <div class="field">
              <label for="mg-en">英文曲風名</label>
              <input id="mg-en" required maxlength="60" placeholder="例：Midnight Jazz Lounge" />
            </div>
          </div>
          <div class="formrows">
            <div class="field">
              <label for="mg-tempo">預設 BPM</label>
              <input id="mg-tempo" type="number" min="40" max="200" value="84" required />
            </div>
            <div class="field">
              <label for="mg-tone">代表色票</label>
              <select id="mg-tone">
                ${GENRE_TONES.map((t) => `<option value="${escapeHTML(t.value)}">${escapeHTML(t.label)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label for="mg-instrument">樂器編制（英文，供提示詞使用）</label>
            <input id="mg-instrument" required maxlength="300" placeholder="例：muted trumpet, Rhodes electric piano, upright bass, brushed snare" />
          </div>
          <div class="field">
            <label for="mg-mood">預設氛圍描述（英文）</label>
            <input id="mg-mood" required maxlength="300" placeholder="例：intimate late-night urban warmth, relaxed sophistication" />
          </div>
          <div class="field">
            <label for="mg-titles">自動曲名建議清單（選填，以逗號分隔）</label>
            <input id="mg-titles" maxlength="400" placeholder="例：Velvet Lane, After Midnight Rain, Harbor Glow" />
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">建立自訂曲風</button>
            <button class="btn" type="button" data-act="close-modal">取消</button>
          </div>
        </form>
      `
      );
      break;
    case 'open-project-modal':
      openModal(
        '建立 EP / 單曲發行專案',
        `
        <form id="modal-project-form">
          <div class="field">
            <label for="mp-title">專案名稱</label>
            <input id="mp-title" required maxlength="160" placeholder="例：Night Drive Vol. 1" />
          </div>
          <div class="formrows">
            <div class="field">
              <label for="mp-type">發行型態</label>
              <select id="mp-type">
                <option value="EP">EP (2–6 首)</option>
                <option value="Single">Single 單曲</option>
                <option value="Album">Album 專輯</option>
              </select>
            </div>
            <div class="field">
              <label for="mp-status">狀態</label>
              <select id="mp-status">
                <option value="planning">規劃中</option>
                <option value="submitted">已送審</option>
                <option value="live">已上架</option>
              </select>
            </div>
          </div>
          <div class="formrows">
            <div class="field">
              <label for="mp-dist">發行商</label>
              <input id="mp-dist" value="${escapeHTML(state.settings.defaultDistributor)}" maxlength="100" />
            </div>
            <div class="field">
              <label for="mp-upc">UPC（選填）</label>
              <input id="mp-upc" class="mono" maxlength="40" placeholder="核發後補填" />
            </div>
          </div>
          <div class="field">
            <label for="mp-date">預計發行日</label>
            <input id="mp-date" type="date" value="${todayTaipei()}" />
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">建立專案</button>
            <button class="btn" type="button" data-act="close-modal">取消</button>
          </div>
        </form>
      `
      );
      break;
  }
});

// Form Submissions
document.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement;
  e.preventDefault();

  if (form.id === 'creative-form') {
    createDraftFromForm();
    return;
  }

  if (form.id === 'track-form') {
    const track = state.tracks.find((t) => t.id === form.dataset.id);
    if (!track) return;
    const title = q<HTMLInputElement>('#edit-title')?.value.trim() ?? '';
    if (!title) {
      toast('曲名不可空白');
      return;
    }
    track.title = title;
    track.genre = q<HTMLSelectElement>('#edit-genre')?.value || track.genre;
    track.bpm = track.genre==='open'?Math.min(300,Math.max(0,clampNum(q<HTMLInputElement>('#edit-bpm')?.value,track.bpm))):Math.min(200, Math.max(40, clampNum(q<HTMLInputElement>('#edit-bpm')?.value, track.bpm)));
    track.duration = q<HTMLInputElement>('#edit-duration')?.value.trim() || track.duration;
    track.streams = clampNum(q<HTMLInputElement>('#edit-streams')?.value, track.streams);
    track.notes = q<HTMLTextAreaElement>('#edit-notes')?.value ?? '';
    persist();
    render();
    toast('已儲存作品設定');
    return;
  }

  if (form.id === 'track-prompts-form') {
    const track = state.tracks.find((t) => t.id === form.dataset.id);
    if (!track) return;
    track.prompt = q<HTMLTextAreaElement>('#edit-prompt')?.value ?? '';
    track.promptSunoStyle = q<HTMLTextAreaElement>('#edit-suno-style')?.value ?? '';
    track.promptSunoStructure = q<HTMLTextAreaElement>('#edit-suno-structure')?.value ?? '';
    track.promptUdio = q<HTMLTextAreaElement>('#edit-udio')?.value ?? '';
    track.cover = q<HTMLTextAreaElement>('#edit-cover-prompt')?.value ?? '';
    persist();
    render();
    toast('已儲存多平台提示詞');
    return;
  }

  if (form.id === 'take-form') {
    const track = state.tracks.find((t) => t.id === form.dataset.trackId);
    if (!track) return;
    const label = q<HTMLInputElement>('#take-label')?.value.trim() ?? '';
    if (!label) return;
    const tool = (q<HTMLSelectElement>('#take-tool')?.value as 'Noiz' | 'Suno' | 'Udio' | 'Other') || 'Noiz';
    const rating = Math.min(5, Math.max(1, clampNum(q<HTMLSelectElement>('#take-rating')?.value, 4)));
    const notes = q<HTMLInputElement>('#take-notes')?.value.trim() ?? '';
    track.takes.unshift({
      id: generateId(),
      label,
      tool,
      rating,
      isKeeper: track.takes.length === 0,
      notes,
      createdAt: new Date().toISOString(),
    });
    persist();
    render();
    toast('已新增 A/B 版本紀錄');
    return;
  }

  if (form.classList.contains('release-form')) {
    const track = state.tracks.find((t) => t.id === form.dataset.id);
    if (!track) return;
    const d = new FormData(form);
    const aiVal = String(d.get('aiDisclosure') || 'generated');
    const candidate: Track = {
      ...track,
      provider: String(d.get('provider') || '').trim(),
      license: String(d.get('license') || '').trim(),
      checks: Object.fromEntries(RELEASE_CHECKS.map(([k]) => [k, d.has(k)])) as Record<CheckKey, boolean>,
      date: String(d.get('date') || ''),
      url: String(d.get('url') || '').trim(),
      released: d.has('released'),
      meta: {
        ...track.meta,
        releaseProjectId: String(d.get('releaseProjectId') || ''),
        isrc: String(d.get('isrc') || '').trim(),
        primaryArtist: String(d.get('primaryArtist') || '').trim() || state.settings.defaultArtist,
        composer: String(d.get('composer') || '').trim(),
        producer: String(d.get('producer') || '').trim(),
        trackNumber: Math.max(1, clampNum(d.get('trackNumber'), 1)),
        aiDisclosure: aiVal === 'none' || aiVal === 'assisted' || aiVal === 'generated' ? aiVal : 'generated',
      },
    };

    if (
      candidate.released &&
      (!isTrackReady(candidate) || !candidate.date || !/^https?:\/\//i.test(candidate.url))
    ) {
      toast('已發行標記需要完整 6 項自查、生成平台、授權憑證、發行日期與有效網址。');
      return;
    }

    Object.assign(track, candidate);
    persist();
    render();
    toast('已儲存自查與發行資料');
    return;
  }

  if (form.id === 'promo-form') {
    const title = q<HTMLInputElement>('#promo-title')?.value.trim() ?? '';
    if (!title) return;
    state.promoItems.unshift({
      id: generateId(),
      brand: (q<HTMLSelectElement>('#promo-brand')?.value as PromoBrand) || 'SHENG JIA AUTO LAB',
      channel: (q<HTMLSelectElement>('#promo-channel')?.value as PromoChannel) || 'YouTube 長片配樂',
      trackId: q<HTMLSelectElement>('#promo-track')?.value || '',
      title,
      usageNote: q<HTMLInputElement>('#promo-usage')?.value.trim() ?? '',
      publishDate: q<HTMLInputElement>('#promo-date')?.value || todayTaipei(),
      status:
        (q<HTMLSelectElement>('#promo-status')?.value as 'planned' | 'editing' | 'published') || 'planned',
      url: q<HTMLInputElement>('#promo-url')?.value.trim() ?? '',
      created: new Date().toISOString(),
    });
    persist();
    render();
    toast('已加入影音推廣排程');
    return;
  }

  if (form.id === 'txn-form') {
    const type = (q<HTMLSelectElement>('#txn-type')?.value as 'income' | 'cost') || 'cost';
    const amount = clampNum(q<HTMLInputElement>('#txn-amount')?.value);
    const note = q<HTMLInputElement>('#txn-note')?.value.trim() ?? '';
    if (!amount || !note) return;
    state.transactions.unshift({
      id: generateId(),
      date: q<HTMLInputElement>('#txn-date')?.value || todayTaipei(),
      type,
      category: q<HTMLSelectElement>('#txn-category')?.value || (type === 'income' ? 'Spotify 串流分潤' : '其他成本'),
      amount,
      note,
      trackId: q<HTMLSelectElement>('#txn-track')?.value || undefined,
    });
    persist();
    render();
    toast('已新增收支紀錄');
    return;
  }

  // Modal Forms
  if (form.id === 'modal-exp-form') {
    state.settings.experimentStartDate = q<HTMLInputElement>('#m-start-date')?.value || todayTaipei();
    state.settings.phase1Goal = Math.max(1, clampNum(q<HTMLInputElement>('#m-phase1-goal')?.value, 6));
    state.settings.catalogGoal = Math.max(1, clampNum(q<HTMLInputElement>('#m-catalog-goal')?.value, 15));
    state.settings.defaultArtist = q<HTMLInputElement>('#m-default-artist')?.value.trim() || 'SHENG JIA MUSIC LAB';
    state.settings.defaultDistributor = q<HTMLInputElement>('#m-default-dist')?.value.trim() || 'DistroKid';
    persist();
    closeModal();
    render();
    toast('已更新 90 天實驗與預設設定');
    return;
  }

  if (form.id === 'modal-genre-form') {
    const name = q<HTMLInputElement>('#mg-name')?.value.trim() ?? '';
    const en = q<HTMLInputElement>('#mg-en')?.value.trim() ?? '';
    const instrument = q<HTMLInputElement>('#mg-instrument')?.value.trim() ?? '';
    const mood = q<HTMLInputElement>('#mg-mood')?.value.trim() ?? '';
    if (!name || !en) return;
    const rawTitles = q<HTMLInputElement>('#mg-titles')?.value ?? '';
    const titles = rawTitles
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const newId = `custom-${Date.now().toString(36)}`;
    state.customGenres.push({
      id: newId,
      name,
      en,
      tempo: Math.min(200, Math.max(40, clampNum(q<HTMLInputElement>('#mg-tempo')?.value, 84))),
      tone: q<HTMLSelectElement>('#mg-tone')?.value || GENRE_TONES[0].value,
      instrument,
      mood,
      titles,
      custom: true,
    });
    createUi.genreId = newId;
    createUi.draft = null;
    persist();
    closeModal();
    render();
    toast(`已建立自訂曲風「${name}」`);
    return;
  }

  if (form.id === 'modal-project-form') {
    const title = q<HTMLInputElement>('#mp-title')?.value.trim() ?? '';
    if (!title) return;
    state.releaseProjects.unshift({
      id: generateId(),
      title,
      type: (q<HTMLSelectElement>('#mp-type')?.value as 'Single' | 'EP' | 'Album') || 'EP',
      status: (q<HTMLSelectElement>('#mp-status')?.value as 'planning' | 'submitted' | 'live') || 'planning',
      distributor: q<HTMLInputElement>('#mp-dist')?.value.trim() || state.settings.defaultDistributor,
      upc: q<HTMLInputElement>('#mp-upc')?.value.trim() ?? '',
      targetDate: q<HTMLInputElement>('#mp-date')?.value || '',
      notes: '',
      created: new Date().toISOString(),
    });
    persist();
    closeModal();
    render();
    toast(`已建立發行專案「${title}」`);
    return;
  }

  if (form.id === 'modal-stream-form') {
    const track = state.tracks.find((t) => t.id === form.dataset.trackId);
    if (!track) return;
    const val = clampNum(q<HTMLInputElement>('#m-streams')?.value, track.streams);
    track.streams = val;
    const ym = currentMonthTaipei();
    const snap = track.monthlyStreams.find((m) => m.month === ym);
    if (snap) snap.streams = val;
    else track.monthlyStreams.push({ month: ym, streams: val });
    persist();
    closeModal();
    render();
    toast(`已更新播放量：${formatNumber(val)} 次`);
  }
});

// Input & Change Listeners (Live Filters, Simulator, Media Uploads, Backup Restore)
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement | null;
  if (!el) return;
  if (page === 'finance' && ['sim-streams', 'low', 'high', 'fx', 'sim-cost', 'target'].includes(el.id)) {
    updateFinanceLiveOutput();
    return;
  }
  if (page === 'library' && el.id === 'lib-search') {
    libraryUi.search = el.value;
    const cursor = el.selectionStart ?? el.value.length;
    render();
    const ref = q<HTMLInputElement>('#lib-search');
    if (ref) {
      ref.focus();
      ref.setSelectionRange(cursor, cursor);
    }
  }
});

document.addEventListener('change', async (e) => {
  const el = e.target as HTMLInputElement | HTMLSelectElement | null;
  if (!el) return;

  // Library filters
  if (el.id === 'lib-genre') {
    libraryUi.genreFilter = el.value;
    render();
    return;
  }
  if (el.id === 'lib-status') {
    libraryUi.statusFilter = el.value;
    render();
    return;
  }
  if (el.id === 'lib-sort') {
    libraryUi.sortBy = el.value as LibraryViewState['sortBy'];
    render();
    return;
  }

  // Promo filters
  if (el.id === 'promo-filter-brand') {
    promoUi.brandFilter = el.value;
    render();
    return;
  }
  if (el.id === 'promo-filter-status') {
    promoUi.statusFilter = el.value;
    render();
    return;
  }

  // Finance transaction type change updates category options
  if (el.id === 'txn-type') {
    financeUi.txnTypeDraft = el.value === 'income' ? 'income' : 'cost';
    render();
    return;
  }

  // Audio upload + automated Web Audio QC
  if (el instanceof HTMLInputElement && el.dataset.uploadAudio) {
    const trackId = el.dataset.uploadAudio;
    const file = el.files?.[0];
    const track = state.tracks.find((t) => t.id === trackId);
    if (!file || !track) return;
    try {
      toast('正在進行本機音質分析（Web Audio QC）...');
      const qc = await analyzeAudioFile(file);
      await saveMediaFile(track.id, 'audio', file);
      stopActiveAudio();
      track.audioQc = qc;
      persist();
      render();
      toast(
        qc.status === 'pass'
          ? `音質檢測通過（約 ${qc.estLufs.toFixed(1)} LUFS）`
          : `音質檢測完成：有 ${qc.warnings.length} 項提醒`
      );
    } catch (err) {
      toast(`音檔分析失敗：${err instanceof Error ? err.message : '不支援的格式'}`);
    } finally {
      el.value = '';
    }
    return;
  }

  // Cover upload + automated dimension QC
  if (el instanceof HTMLInputElement && el.dataset.uploadCover) {
    const trackId = el.dataset.uploadCover;
    const file = el.files?.[0];
    const track = state.tracks.find((t) => t.id === trackId);
    if (!file || !track) return;
    try {
      const qc = await analyzeCoverFile(file);
      await saveMediaFile(track.id, 'cover', file);
      revokeCoverCache(track.id);
      track.coverQc = qc;
      persist();
      render();
      toast(
        qc.status === 'pass'
          ? `封面規格通過 (${qc.width}×${qc.height})`
          : `封面分析完成 (${qc.width}×${qc.height})，請查看提醒`
      );
    } catch (err) {
      toast(`封面分析失敗：${err instanceof Error ? err.message : '圖片無效'}`);
    } finally {
      el.value = '';
    }
    return;
  }

  // JSON Backup Import (supports both V1.0 and V2.0 backups!)
  if (el.id === 'importInput' && el instanceof HTMLInputElement) {
    const file = el.files?.[0];
    if (!file) return;
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error('備份檔超過 15 MB 上限');
      const parsed = JSON.parse(await file.text());
      const migrated = validateAndMigrateState(parsed);
      if (confirm('還原會覆蓋目前文字與帳本資料（建議先匯出備份）。確定繼續？')) {
        stopActiveAudio();
        state = migrated;
        createUi.draft = null;
        libraryUi.editingId = null;
        persist();
        go('dash');
        toast(parsed.version === 2 ? '已還原相容工作區備份' : '已自動升級並還原 V1.0 備份至 V3.0');
      }
    } catch (err) {
      toast(`還原失敗：${err instanceof Error ? err.message : '格式錯誤'}`);
    } finally {
      el.value = '';
    }
  }
});

// Keyboard Escape closes modal
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

// PWA Install Prompt & Service Worker Registration
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e as BeforeInstallPromptEvent;
  const installBtn = q<HTMLButtonElement>('#pwa-install-btn');
  if (installBtn) {
    installBtn.classList.remove('hidden');
    installBtn.onclick = async () => {
      if (!deferredInstallPrompt) return;
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        installBtn.classList.add('hidden');
        toast('已加入裝置桌面，可離線啟動！');
      }
      deferredInstallPrompt = null;
    };
  }
});

if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

// Initial Render
render();
if (initial.migratedFromV1) {
  toast('已自動將你的 V1.0 本機資料升級至 V4.0 工作區！');
} else if (initial.error) {
  toast('無法載入舊資料，已開啟空白 V4.0 工作區。');
}
