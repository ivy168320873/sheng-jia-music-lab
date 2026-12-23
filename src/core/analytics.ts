import { SPOTIFY_MONETIZATION_THRESHOLD } from '../data/presets';
import type { Settings, Track, Transaction } from '../types';

export interface ExperimentProgress {
  startDate: string;
  dayNumber: number; // 1..90+
  clampedDay: number; // 1..90
  remainingDays: number;
  percent: number;
  currentPhase: 1 | 2 | 3;
  phaseLabel: string;
}

export function getExperimentProgress(settings: Settings, nowDateStr?: string): ExperimentProgress {
  const startStr = settings.experimentStartDate || new Date().toISOString().slice(0, 10);
  const startMs = Date.parse(`${startStr}T00:00:00Z`);
  const nowMs = nowDateStr ? Date.parse(`${nowDateStr}T00:00:00Z`) : Date.now();
  const diffDays = Number.isFinite(startMs)
    ? Math.floor((nowMs - startMs) / (1000 * 60 * 60 * 24)) + 1
    : 1;
  const dayNumber = Math.max(1, diffDays);
  const clampedDay = Math.min(90, dayNumber);
  const remainingDays = Math.max(0, 90 - dayNumber);
  const percent = Math.min(100, Math.max(1, Math.round((clampedDay / 90) * 100)));
  const currentPhase: 1 | 2 | 3 = dayNumber <= 30 ? 1 : dayNumber <= 60 ? 2 : 3;
  const phaseLabel =
    currentPhase === 1
      ? '第一階段：建立精選曲庫與授權自查'
      : currentPhase === 2
        ? '第二階段：正式發行與真實聽眾曝光'
        : '第三階段：回收數據驗證與擴大決策';

  return {
    startDate: startStr,
    dayNumber,
    clampedDay,
    remainingDays,
    percent,
    currentPhase,
    phaseLabel,
  };
}

export interface SpotifyTrackEligibility {
  trackId: string;
  title: string;
  streams: number;
  released: boolean;
  percent: number;
  remaining: number;
  eligible: boolean;
}

export interface SpotifyPortfolioSummary {
  totalStreams: number;
  eligibleCount: number;
  releasedCount: number;
  inProgressCount: number;
  tracks: SpotifyTrackEligibility[];
}

export function getSpotifyEligibilitySummary(tracks: Track[]): SpotifyPortfolioSummary {
  const items: SpotifyTrackEligibility[] = tracks
    .map((t) => {
      const streams = Math.max(0, Number(t.streams) || 0);
      const eligible = streams >= SPOTIFY_MONETIZATION_THRESHOLD;
      const percent = Math.min(100, Math.round((streams / SPOTIFY_MONETIZATION_THRESHOLD) * 100));
      return {
        trackId: t.id,
        title: t.title,
        streams,
        released: t.released,
        percent,
        remaining: Math.max(0, SPOTIFY_MONETIZATION_THRESHOLD - streams),
        eligible,
      };
    })
    .sort((a, b) => b.streams - a.streams);

  return {
    totalStreams: items.reduce((sum, x) => sum + x.streams, 0),
    eligibleCount: items.filter((x) => x.eligible).length,
    releasedCount: items.filter((x) => x.released).length,
    inProgressCount: items.filter((x) => x.released && !x.eligible).length,
    tracks: items,
  };
}

export interface FinanceSimInput {
  streams: number;
  rateLow: number;
  rateHigh: number;
  fx: number;
  monthlyCost: number;
  targetNet: number;
}

export interface FinanceSimResult {
  valid: boolean;
  grossLow: number;
  grossHigh: number;
  netLow: number;
  netHigh: number;
  breakEvenLow: number; // streams needed at high rate (optimistic)
  breakEvenHigh: number; // streams needed at low rate (conservative)
  goalStreamsLow: number;
  goalStreamsHigh: number;
}

export function computeFinanceSimulation(input: FinanceSimInput): FinanceSimResult {
  const lo = Math.min(Math.max(0, input.rateLow), Math.max(0, input.rateHigh));
  const hi = Math.max(Math.max(0, input.rateLow), Math.max(0, input.rateHigh));
  const fx = Math.max(0, input.fx);
  const streams = Math.max(0, input.streams);
  const cost = Math.max(0, input.monthlyCost);
  const target = Math.max(0, input.targetNet);

  const grossLow = streams * lo * fx;
  const grossHigh = streams * hi * fx;
  const netLow = grossLow - cost;
  const netHigh = grossHigh - cost;

  if (lo <= 0 || hi <= 0 || fx <= 0) {
    return {
      valid: false,
      grossLow,
      grossHigh,
      netLow,
      netHigh,
      breakEvenLow: 0,
      breakEvenHigh: 0,
      goalStreamsLow: 0,
      goalStreamsHigh: 0,
    };
  }

  return {
    valid: true,
    grossLow,
    grossHigh,
    netLow,
    netHigh,
    breakEvenLow: cost > 0 ? Math.ceil(cost / (hi * fx)) : 0,
    breakEvenHigh: cost > 0 ? Math.ceil(cost / (lo * fx)) : 0,
    goalStreamsLow: Math.ceil((target + cost) / (hi * fx)),
    goalStreamsHigh: Math.ceil((target + cost) / (lo * fx)),
  };
}

export interface MonthlyLedgerPoint {
  month: string;
  income: number;
  cost: number;
  net: number;
  cumulativeNet: number;
}

export interface CategorySlice {
  category: string;
  amount: number;
  percent: number;
}

export function aggregateLedgerAnalytics(transactions: Transaction[]): {
  totalIncome: number;
  totalCost: number;
  totalNet: number;
  monthly: MonthlyLedgerPoint[];
  costCategories: CategorySlice[];
} {
  let totalIncome = 0;
  let totalCost = 0;
  const monthMap = new Map<string, { income: number; cost: number }>();
  const costMap = new Map<string, number>();

  for (const txn of transactions) {
    const amount = Math.max(0, Number(txn.amount) || 0);
    const month = /^\d{4}-\d{2}/.test(txn.date) ? txn.date.slice(0, 7) : '未指定';
    const bucket = monthMap.get(month) ?? { income: 0, cost: 0 };
    if (txn.type === 'income') {
      totalIncome += amount;
      bucket.income += amount;
    } else {
      totalCost += amount;
      bucket.cost += amount;
      const cat = txn.category || '其他成本';
      costMap.set(cat, (costMap.get(cat) ?? 0) + amount);
    }
    monthMap.set(month, bucket);
  }

  const sortedMonths = Array.from(monthMap.keys()).sort().slice(-8);
  let runningNet = 0;
  const monthly: MonthlyLedgerPoint[] = sortedMonths.map((month) => {
    const b = monthMap.get(month)!;
    const net = b.income - b.cost;
    runningNet += net;
    return {
      month,
      income: b.income,
      cost: b.cost,
      net,
      cumulativeNet: runningNet,
    };
  });

  const costCategories: CategorySlice[] = Array.from(costMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      amount,
      percent: totalCost > 0 ? Math.round((amount / totalCost) * 100) : 0,
    }));

  return {
    totalIncome,
    totalCost,
    totalNet: totalIncome - totalCost,
    monthly,
    costCategories,
  };
}
