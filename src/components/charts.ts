import type { CategorySlice, MonthlyLedgerPoint, SpotifyTrackEligibility } from '../core/analytics';
import { escapeHTML, formatMoney, formatNumber } from '../core/format';
import { SPOTIFY_MONETIZATION_THRESHOLD } from '../data/presets';

export function renderMonthlyLedgerSvg(points: MonthlyLedgerPoint[]): string {
  if (points.length === 0) {
    return '<div class="empty">新增收支紀錄後，這裡會自動繪製每月收入／成本趨勢圖。</div>';
  }

  const width = 620;
  const height = 220;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(
    1000,
    ...points.map((p) => Math.max(p.income, p.cost, Math.abs(p.cumulativeNet)))
  );

  const slotW = plotW / points.length;
  const barW = Math.min(22, Math.max(8, slotW * 0.28));

  const yFor = (val: number) => padT + plotH - (Math.max(0, val) / maxVal) * plotH;

  const gridSteps = [0, 0.5, 1];
  const gridLines = gridSteps
    .map((ratio) => {
      const y = padT + plotH * (1 - ratio);
      const label = Math.round(maxVal * ratio).toLocaleString('zh-TW');
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#263244" stroke-dasharray="3 3" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" fill="#7f8fa8" font-size="10" text-anchor="end" font-family="ui-monospace,monospace">${label}</text>
      `;
    })
    .join('');

  const bars = points
    .map((p, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const incH = (p.income / maxVal) * plotH;
      const costH = (p.cost / maxVal) * plotH;
      const incY = padT + plotH - incH;
      const costY = padT + plotH - costH;
      const shortMonth = p.month.length >= 7 ? p.month.slice(2) : p.month;
      return `
        <g>
          <rect x="${(cx - barW - 2).toFixed(1)}" y="${incY.toFixed(1)}" width="${barW}" height="${Math.max(2, incH).toFixed(1)}" rx="3" fill="#8ce9bb">
            <title>${escapeHTML(p.month)} 收入：${formatMoney(p.income)}</title>
          </rect>
          <rect x="${(cx + 2).toFixed(1)}" y="${costY.toFixed(1)}" width="${barW}" height="${Math.max(2, costH).toFixed(1)}" rx="3" fill="#f38b96">
            <title>${escapeHTML(p.month)} 支出：${formatMoney(p.cost)}</title>
          </rect>
          <text x="${cx.toFixed(1)}" y="${height - 10}" fill="#9aa7bc" font-size="10.5" text-anchor="middle" font-family="ui-monospace,monospace">${escapeHTML(shortMonth)}</text>
        </g>
      `;
    })
    .join('');

  // Net trend polyline (clamped to positive display or 0 baseline for clean visual)
  const netPoints = points
    .map((p, idx) => {
      const cx = padL + idx * slotW + slotW / 2;
      const y = yFor(Math.max(0, p.income - p.cost));
      return `${cx.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return `
    <div style="display:flex;gap:14px;font-size:12px;color:var(--muted);margin-bottom:8px;flex-wrap:wrap">
      <span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#8ce9bb;margin-right:5px"></i>實際收入 (NT$)</span>
      <span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:#f38b96;margin-right:5px"></i>實際支出 (NT$)</span>
      <span><i style="display:inline-block;width:12px;height:2px;background:#8db9ff;vertical-align:middle;margin-right:5px"></i>當月正淨利</span>
    </div>
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="每月收支柱狀圖">
      ${gridLines}
      ${bars}
      ${points.length > 1 ? `<polyline fill="none" stroke="#8db9ff" stroke-width="2" points="${netPoints}" />` : ''}
    </svg>
  `;
}

export function renderCostCategoryBreakdown(slices: CategorySlice[]): string {
  if (slices.length === 0) {
    return '<div class="empty">尚無支出分類紀錄。</div>';
  }
  return slices
    .map(
      (s) => `
      <div class="bar-row">
        <div class="bar-row-head">
          <span>${escapeHTML(s.category)}</span>
          <span class="mono num">${formatMoney(s.amount)} <span class="muted">(${s.percent}%)</span></span>
        </div>
        <div class="progress warn"><div style="width:${Math.max(3, s.percent)}%"></div></div>
      </div>
    `
    )
    .join('');
}

export function renderSpotifyThresholdBars(tracks: SpotifyTrackEligibility[], maxItems = 6): string {
  if (tracks.length === 0) {
    return '<div class="empty">尚無曲目。建立作品並記錄串流數後，將追蹤每首歌曲距離 Spotify 1,000 次分潤門檻的進度。</div>';
  }
  return tracks
    .slice(0, maxItems)
    .map(
      (t) => `
      <div class="bar-row">
        <div class="bar-row-head">
          <span>
            <strong>${escapeHTML(t.title)}</strong>
            ${t.eligible ? '<span class="pill ok" style="margin-left:6px">達標 ≥ 1,000</span>' : t.released ? '<span class="pill info" style="margin-left:6px">累積中</span>' : '<span class="pill" style="margin-left:6px">未發行</span>'}
          </span>
          <span class="mono num">${formatNumber(t.streams)} / ${formatNumber(SPOTIFY_MONETIZATION_THRESHOLD)}</span>
        </div>
        <div class="progress ${t.eligible ? '' : 'info'}"><div style="width:${Math.max(t.streams > 0 ? 3 : 0, t.percent)}%"></div></div>
      </div>
    `
    )
    .join('');
}
