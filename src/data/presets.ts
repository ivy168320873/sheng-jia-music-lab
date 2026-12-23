import type { CheckKey, Genre, PageId, PromoBrand, PromoChannel } from '../types';

export const BUILTIN_GENRES: Genre[] = [
  {
    id: 'night',
    name: '深夜駕駛',
    en: 'Night Drive',
    tone: 'linear-gradient(145deg,#66aef5,#1d356b)',
    instrument: 'warm analog synths, airy electric piano, rounded bass, minimal brushed electronic drums',
    tempo: 88,
    mood: 'quiet momentum, reflective city lights after rain',
    titles: [
      'Midnight Overpass',
      'Blue Hour Boulevard',
      'Quiet Asphalt',
      'Neon in the Rearview',
      'Last Exit Before Dawn',
      'City Lights Between Us',
    ],
  },
  {
    id: 'space',
    name: '宇宙療癒',
    en: 'Space Ambient',
    tone: 'linear-gradient(145deg,#7cb6d8,#274863)',
    instrument: 'layered synth pads, granular textures, sparse glass-like bells, soft low drones',
    tempo: 64,
    mood: 'weightless, expansive and emotionally reassuring',
    titles: [
      'Orbit of Stillness',
      'Far Beyond the Blue',
      'A Gentle Constellation',
      'Silent Ion Trail',
      'Moonlit Horizon',
      'A Place Between Stars',
    ],
  },
  {
    id: 'lofi',
    name: '日系 Lo-fi',
    en: 'Japanese Lo-fi',
    tone: 'linear-gradient(145deg,#eab97f,#8f5856)',
    instrument: 'mellow piano, nylon-string guitar, soft upright bass, delicate percussion',
    tempo: 76,
    mood: 'an unhurried rainy afternoon, cozy and nostalgic',
    titles: [
      'Rain on the Paper Window',
      'A Small Cup of Quiet',
      'Evening at Platform Two',
      'After the Last Train',
      'Letters in the Drawer',
      'A Lantern in the Rain',
    ],
  },
  {
    id: 'tech',
    name: '科技氛圍',
    en: 'Cinematic Electronic',
    tone: 'linear-gradient(145deg,#6fe0b8,#1f5c6e)',
    instrument: 'clean arpeggiated synths, evolving pads, muted piano, restrained electronic percussion',
    tempo: 100,
    mood: 'precision, clarity, elegant forward movement',
    titles: [
      'Signal Architecture',
      'Silicon Dawn',
      'Quiet Voltage',
      'Motion Without Noise',
      'A New Vector',
      'Refined Frequency',
    ],
  },
  {
    id: 'open', name: '自由 AI 創作', en: 'Open Music AI',
    tone: 'linear-gradient(145deg,#a7b9ff,#5266a1)',
    instrument: '', tempo: 0, mood: '', titles: [],
  },
];

export const RELEASE_CHECKS: Array<[CheckKey, string, string]> = [
  ['plan', '確認生成方案允許商業使用', '保存付費方案、生成日期及當時的授權條款。'],
  ['distribution', '確認可獨立發行至串流平台', '商業使用權未必等於獨立音樂發行權。'],
  ['original', '確認原創性與第三方權利', '無未授權取樣、模仿特定歌手聲音或複製旋律。'],
  ['quality', '完成完整聆聽與音質檢查', '檢查爆音、突兀切點、音量平衡與檔案格式（可搭配本機音質檢測）。'],
  ['art', '完成封面與詮釋資料', '封面解析度 3000×3000 1:1、授權、藝名、歌名、ISRC 與 AI 揭露。'],
  ['policy', '確認發行商與平台規則', '查核當前政策，不買播放量或保證入歌單的服務。'],
];

export const PAGES: Array<{ id: PageId; label: string; shortLabel: string; heading: string }> = [
  { id: 'dash', label: '總覽', shortLabel: '總覽', heading: '工作總覽' },
  { id: 'create', label: '創作', shortLabel: '創作', heading: '音樂創作工作室' },
  { id: 'library', label: '曲庫', shortLabel: '曲庫', heading: '原創作品曲庫' },
  { id: 'release', label: '發行', shortLabel: '發行', heading: '發行與授權管理' },
  { id: 'promo', label: '影音推廣', shortLabel: '推廣', heading: '影音連動與推廣' },
  { id: 'finance', label: '收益', shortLabel: '收益', heading: '收益與成本分析' },
];

export const STRUCTURE_PRESETS: Array<{ id: string; label: string; tag: string; desc: string }> = [
  { id: 'intro', label: 'Intro', tag: '[Intro - Atmospheric Fade In]', desc: '氛圍鋪陳、建立音景' },
  { id: 'motif', label: 'Theme A', tag: '[Theme A - Main Motif]', desc: '主要旋律動機登場' },
  { id: 'build', label: 'Build', tag: '[Build - Gradual Layering]', desc: '節奏與和聲推進' },
  { id: 'variation', label: 'Variation', tag: '[Theme B - Harmonic Variation]', desc: '中段變奏與層次拓展' },
  { id: 'bridge', label: 'Bridge', tag: '[Bridge - Minimal Breakdown]', desc: '留白呼吸、轉換張力' },
  { id: 'climax', label: 'Climax', tag: '[Peak - Full Warm Arrangement]', desc: '飽滿情感張力高點' },
  { id: 'outro', label: 'Outro', tag: '[Outro - Natural Resolution]', desc: '自然收束、不突兀淡出' },
];

export const DEFAULT_STRUCTURE = ['intro', 'motif', 'build', 'variation', 'bridge', 'outro'];

export const GENRE_TONES: Array<{ label: string; value: string }> = [
  { label: '深夜藍', value: 'linear-gradient(145deg,#66aef5,#1d356b)' },
  { label: '薄荷青', value: 'linear-gradient(145deg,#6fe0b8,#1f5c6e)' },
  { label: '琥珀暖', value: 'linear-gradient(145deg,#eab97f,#8f5856)' },
  { label: '海霧灰藍', value: 'linear-gradient(145deg,#7cb6d8,#274863)' },
  { label: '森林松綠', value: 'linear-gradient(145deg,#7ed89c,#215743)' },
  { label: '紅銅夕陽', value: 'linear-gradient(145deg,#f0a489,#733737)' },
];

export const PROMO_BRANDS: PromoBrand[] = [
  'SHENG JIA AUTO LAB',
  'SHENG JIA MUSIC LAB',
  '獨立社群 / 合作',
];

export const PROMO_CHANNELS: PromoChannel[] = [
  'YouTube 長片配樂',
  'YouTube Shorts',
  'IG Reels',
  'TikTok',
  'Spotify Canvas',
  'Podcast / 其他',
];

export const COST_CATEGORIES = [
  '發行商年費 / 上架費',
  'AI 工具訂閱',
  '母帶與素材工具',
  '封面與設計',
  '合法推廣與內容製作',
  '其他成本',
];

export const INCOME_CATEGORIES = [
  'Spotify 串流分潤',
  'Apple Music / 其他串流',
  'YouTube Content ID / 影音',
  '授權 / 商用配樂',
  '其他收入',
];

export const SPOTIFY_MONETIZATION_THRESHOLD = 1000;
