import { describe, expect, it } from 'vitest';
import {
  aggregateLedgerAnalytics,
  computeFinanceSimulation,
  getExperimentProgress,
  getSpotifyEligibilitySummary,
} from '../src/core/analytics';
import { analyzePcmChannels } from '../src/core/audioQc';
import { evaluateCoverDimensions } from '../src/core/coverQc';
import { escapeHTML } from '../src/core/format';
import { buildMultiToolPrompts } from '../src/core/prompts';
import {
  buildDistributorSheetMarkdown,
  buildLibraryCsv,
  createDefaultSettings,
  isTrackReady,
  validateAndMigrateState,
} from '../src/core/storage';
import { BUILTIN_GENRES } from '../src/data/presets';

describe('V1.0 to V2.0 migration & validation', () => {
  it('migrates a V1.0 backup JSON seamlessly to V2.0 schema', () => {
    const v1Payload = {
      tracks: [
        {
          id: 'v1-track-1',
          title: 'Midnight Overpass',
          genre: 'night',
          prompt: 'Compose a fully original instrumental Night Drive...',
          cover: 'Original square album cover artwork...',
          provider: 'Noiz Pro / 2026-12-23',
          license: 'Order #12345 commercial rights',
          checks: {
            plan: true,
            distribution: true,
            original: true,
            quality: true,
            art: true,
            policy: true,
          },
          released: true,
          date: '2026-12-23',
          url: 'https://open.spotify.com/track/example',
          notes: 'Great bass balance',
          streams: 1250,
          created: '2026-12-23T00:00:00.000Z',
        },
      ],
      transactions: [
        {
          id: 'txn-1',
          date: '2026-12-23',
          type: 'cost',
          amount: 720,
          note: 'DistroKid 年費',
        },
      ],
      settings: { target: 20000, rateLow: 0.003, rateHigh: 0.005, fx: 32, cost: 1000 },
      created: '2026-12-23T00:00:00.000Z',
    };

    const migrated = validateAndMigrateState(v1Payload);
    expect(migrated.version).toBe(2);
    expect(migrated.tracks).toHaveLength(1);
    expect(migrated.tracks[0].title).toBe('Midnight Overpass');
    expect(migrated.tracks[0].streams).toBe(1250);
    expect(migrated.tracks[0].meta.primaryArtist).toBe('SHENG JIA MUSIC LAB');
    expect(isTrackReady(migrated.tracks[0])).toBe(true);
    expect(migrated.transactions[0].category).toBe('其他成本');
    expect(migrated.customGenres).toEqual([]);
    expect(migrated.releaseProjects).toEqual([]);
    expect(migrated.promoItems).toEqual([]);
  });

  it('rejects malformed workspace payloads', () => {
    expect(() => validateAndMigrateState({})).toThrow();
    expect(() => validateAndMigrateState({ tracks: [{ id: '' }], transactions: [], settings: {} })).toThrow();
  });
});

describe('Multi-tool creative prompt engine', () => {
  it('generates Noiz/General, Suno Style/Structure, Udio, and 1:1 Cover prompts with unique title fallback', () => {
    const res = buildMultiToolPrompts({
      title: '',
      genre: BUILTIN_GENRES[0],
      bpm: 88,
      duration: '3:30',
      moodNote: 'rainy midnight highway',
      structure: ['intro', 'motif', 'bridge', 'outro'],
      existingTitles: ['Midnight Overpass'],
      nextIndex: 2,
    });

    expect(res.title).toBe('Blue Hour Boulevard');
    expect(res.general).toContain('88 BPM');
    expect(res.general).toContain('Intro → Theme A → Bridge → Outro');
    expect(res.sunoStyle).toContain('Instrumental Night Drive');
    expect(res.sunoStructure).toContain('[Intro - Atmospheric Fade In]');
    expect(res.sunoStructure).toContain('[Outro - Natural Resolution]');
    expect(res.udio).toContain('instrumental, night drive, 88 bpm');
    expect(res.cover).toContain('3000x3000 px');
  });
});

describe('Audio PCM QC analyzer', () => {
  it('passes a clean stereo 44.1kHz track with healthy headroom and loudness', () => {
    const sr = 44100;
    const dur = 100; // 100 seconds
    const len = sr * dur;
    const ch = new Float32Array(len);
    // Clean sine wave at amplitude 0.28 (~ -11 dBFS peak, ~ -14.7 LUFS est)
    for (let i = 0; i < len; i++) {
      ch[i] = 0.28 * Math.sin((2 * Math.PI * 220 * i) / sr);
    }
    const qc = analyzePcmChannels([ch, ch], sr, {
      fileName: 'clean_master.wav',
      fileSize: 17640000,
      mimeType: 'audio/wav',
    });

    expect(qc.status).toBe('pass');
    expect(qc.warnings).toHaveLength(0);
    expect(qc.waveform).toHaveLength(72);
    expect(qc.clippingSamples).toBe(0);
    expect(qc.estLufs).toBeGreaterThan(-18);
    expect(qc.estLufs).toBeLessThan(-10);
  });

  it('flags clipping and short duration as fail', () => {
    const sr = 44100;
    const len = sr * 10; // only 10 seconds (< 32s Spotify threshold)
    const ch = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      ch[i] = i % 2 === 0 ? 1.0 : -1.0; // hard clipping
    }
    const qc = analyzePcmChannels([ch, ch], sr, {
      fileName: 'clipped_short.wav',
      fileSize: 1000000,
      mimeType: 'audio/wav',
    });

    expect(qc.status).toBe('fail');
    expect(qc.clippingSamples).toBeGreaterThan(25);
    expect(qc.warnings.some((w) => w.includes('32 秒'))).toBe(true);
    expect(qc.warnings.some((w) => w.includes('削波'))).toBe(true);
  });
});

describe('Cover QC analyzer', () => {
  it('evaluates 3000x3000 pass, 1600x1600 warn, and non-square fail', () => {
    expect(evaluateCoverDimensions(3000, 3000, { fileName: 'a.png', fileSize: 2_000_000, mimeType: 'image/png' }).status).toBe('pass');
    expect(evaluateCoverDimensions(1600, 1600, { fileName: 'b.png', fileSize: 1_000_000, mimeType: 'image/png' }).status).toBe('warn');
    expect(evaluateCoverDimensions(1920, 1080, { fileName: 'c.jpg', fileSize: 500_000, mimeType: 'image/jpeg' }).status).toBe('fail');
  });
});

describe('Analytics, 90-day experiment, Spotify 1000 threshold, and finance math', () => {
  it('computes 90-day experiment phases accurately', () => {
    const s = { ...createDefaultSettings(), experimentStartDate: '2026-12-01' };
    expect(getExperimentProgress(s, '2026-12-10').currentPhase).toBe(1);
    expect(getExperimentProgress(s, '2026-12-10').dayNumber).toBe(10);
    expect(getExperimentProgress(s, '2027-01-15').currentPhase).toBe(2);
    expect(getExperimentProgress(s, '2027-02-15').currentPhase).toBe(3);
  });

  it('computes finance gross, net, break-even, and goal streams', () => {
    const sim = computeFinanceSimulation({
      streams: 100000,
      rateLow: 0.003,
      rateHigh: 0.005,
      fx: 32,
      monthlyCost: 1000,
      targetNet: 20000,
    });
    expect(sim.valid).toBe(true);
    expect(Math.round(sim.grossLow)).toBe(9600);
    expect(Math.round(sim.grossHigh)).toBe(16000);
    expect(Math.round(sim.netLow)).toBe(8600);
    expect(Math.round(sim.netHigh)).toBe(15000);
    expect(sim.goalStreamsLow).toBe(131250);
    expect(sim.goalStreamsHigh).toBe(218750);
    expect(sim.breakEvenLow).toBe(6250);
    expect(sim.breakEvenHigh).toBe(10417);
  });

  it('aggregates monthly ledger and Spotify eligibility summary', () => {
    const state = validateAndMigrateState({
      tracks: [
        { id: 't1', title: '=Formula', genre: 'night', streams: 1200, released: true, checks: {} },
        { id: 't2', title: 'Track Two', genre: 'tech', streams: 450, released: true, checks: {} },
      ],
      transactions: [
        { id: 'x1', date: '2026-11-10', type: 'cost', category: '發行商年費 / 上架費', amount: 800, note: 'DK' },
        { id: 'x2', date: '2026-12-05', type: 'income', category: 'Spotify 串流分潤', amount: 1500, note: 'Dec' },
      ],
      settings: { target: 20000, rateLow: 0.003, rateHigh: 0.005, fx: 32, cost: 0 },
    });

    const spotify = getSpotifyEligibilitySummary(state.tracks);
    expect(spotify.totalStreams).toBe(1650);
    expect(spotify.eligibleCount).toBe(1);

    const ledger = aggregateLedgerAnalytics(state.transactions);
    expect(ledger.totalIncome).toBe(1500);
    expect(ledger.totalCost).toBe(800);
    expect(ledger.totalNet).toBe(700);
    expect(ledger.monthly).toHaveLength(2);
    expect(ledger.costCategories[0].percent).toBe(100);

    // CSV formula neutralization & Markdown export
    const csv = buildLibraryCsv(state);
    expect(csv).toContain(`"'=Formula"`);
    const md = buildDistributorSheetMarkdown(state);
    expect(md).toContain('# SHENG JIA MUSIC LAB — 發行商送審 Metadata 清單');
    expect(escapeHTML('<script>alert(1)</script>')).toBe('&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
