import type { LocalRecipe } from './core/localComposer';

export type PageId = 'dash' | 'create' | 'library' | 'release' | 'promo' | 'finance';

export type CheckKey = 'plan' | 'distribution' | 'original' | 'quality' | 'art' | 'policy';

export interface Genre {
  id: string;
  name: string;
  en: string;
  tone: string;
  instrument: string;
  tempo: number;
  mood: string;
  titles: string[];
  custom?: boolean;
}

export interface TrackTake {
  id: string;
  label: string;
  tool: 'Noiz' | 'Suno' | 'Udio' | 'Other';
  rating: number;
  isKeeper: boolean;
  notes: string;
  createdAt: string;
}

export interface AudioQcResult {
  fileName: string;
  fileSize: number;
  mimeType: string;
  durationSec: number;
  sampleRate: number;
  channels: number;
  peakDbfs: number;
  rmsDbfs: number;
  estLufs: number;
  clippingSamples: number;
  leadingSilenceSec: number;
  trailingSilenceSec: number;
  waveform: number[];
  status: 'pass' | 'warn' | 'fail';
  warnings: string[];
  analyzedAt: string;
}

export interface CoverQcResult {
  fileName: string;
  fileSize: number;
  mimeType: string;
  width: number;
  height: number;
  isSquare: boolean;
  status: 'pass' | 'warn' | 'fail';
  warnings: string[];
  analyzedAt: string;
}

export interface TrackMetadata {
  isrc: string;
  primaryArtist: string;
  composer: string;
  producer: string;
  language: string;
  instrumental: boolean;
  explicit: boolean;
  aiDisclosure: 'none' | 'assisted' | 'generated';
  aiToolVersion: string;
  releaseProjectId: string;
  trackNumber: number;
}

export interface StreamSnapshot {
  month: string; // YYYY-MM
  streams: number;
}

export interface Track {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  duration: string;
  moodNote: string;
  structure: string[];
  prompt: string;
  promptSunoStyle: string;
  promptSunoStructure: string;
  promptUdio: string;
  cover: string;
  provider: string;
  license: string;
  checks: Record<CheckKey, boolean>;
  released: boolean;
  date: string;
  url: string;
  notes: string;
  streams: number;
  monthlyStreams: StreamSnapshot[];
  takes: TrackTake[];
  meta: TrackMetadata;
  localRecipe?: LocalRecipe;
  audioQc: AudioQcResult | null;
  coverQc: CoverQcResult | null;
  created: string;
}

export interface ReleaseProject {
  id: string;
  title: string;
  type: 'Single' | 'EP' | 'Album';
  upc: string;
  distributor: string;
  targetDate: string;
  status: 'planning' | 'submitted' | 'live';
  notes: string;
  created: string;
}

export type PromoChannel =
  | 'YouTube 長片配樂'
  | 'YouTube Shorts'
  | 'IG Reels'
  | 'TikTok'
  | 'Spotify Canvas'
  | 'Podcast / 其他';

export type PromoBrand = 'SHENG JIA AUTO LAB' | 'SHENG JIA MUSIC LAB' | '獨立社群 / 合作';

export interface PromoItem {
  id: string;
  trackId: string;
  brand: PromoBrand;
  channel: PromoChannel;
  title: string;
  usageNote: string;
  publishDate: string;
  status: 'planned' | 'editing' | 'published';
  url: string;
  created: string;
}

export interface Transaction {
  id: string;
  date: string;
  type: 'income' | 'cost';
  category: string;
  amount: number;
  note: string;
  trackId?: string;
}

export interface Settings {
  target: number;
  rateLow: number;
  rateHigh: number;
  fx: number;
  cost: number;
  experimentStartDate: string;
  phase1Goal: number;
  catalogGoal: number;
  defaultArtist: string;
  defaultDistributor: string;
}

export interface AppState {
  version: 2;
  tracks: Track[];
  customGenres: Genre[];
  releaseProjects: ReleaseProject[];
  promoItems: PromoItem[];
  transactions: Transaction[];
  settings: Settings;
  created: string;
}

export interface PromptDraftInput {
  title: string;
  genre: Genre;
  bpm: number;
  duration: string;
  moodNote: string;
  structure: string[];
  existingTitles: string[];
  nextIndex: number;
}

export interface GeneratedPrompts {
  title: string;
  general: string;
  sunoStyle: string;
  sunoStructure: string;
  udio: string;
  cover: string;
}
