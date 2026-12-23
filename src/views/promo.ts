import { escapeHTML } from '../core/format';
import { todayTaipei } from '../core/storage';
import { PROMO_BRANDS, PROMO_CHANNELS } from '../data/presets';
import type { AppState, PromoItem } from '../types';

export interface PromoViewState {
  brandFilter: string;
  statusFilter: string;
}

export function buildVideoCreditSnippet(state: AppState, item: PromoItem): string {
  const track = state.tracks.find((t) => t.id === item.trackId);
  const artist = track?.meta.primaryArtist || state.settings.defaultArtist || 'SHENG JIA MUSIC LAB';
  const title = track?.title || item.title;
  const link = track?.url ? `\nListen on Streaming: ${track.url}` : '';
  return [
    `🎵 Background Music / Original Soundtrack`,
    `Track: ${title}`,
    `Artist: ${artist}${link}`,
    `Original music produced independently by SHENG JIA MUSIC LAB.`,
  ].join('\n');
}

export function renderPromo(state: AppState, ui: PromoViewState): string {
  const autoCount = state.promoItems.filter((p) => p.brand === 'SHENG JIA AUTO LAB').length;
  const pubCount = state.promoItems.filter((p) => p.status === 'published').length;
  const activeCount = state.promoItems.length - pubCount;

  const filtered = state.promoItems.filter((p) => {
    if (ui.brandFilter !== 'all' && p.brand !== ui.brandFilter) return false;
    if (ui.statusFilter !== 'all' && p.status !== ui.statusFilter) return false;
    return true;
  });

  return `
    <div class="note infobox">
      <strong>品牌定位守則：</strong>優先將深夜駕駛與科技氛圍原創曲目搭配 <b>SHENG JIA AUTO LAB</b> 的試駕／夜景／改裝影音互補曝光，但請保持 <b>SHENG JIA MUSIC LAB</b> 音樂品牌獨立，不在封面、歌名或說明欄暗示 Lexus 或其他車廠官方合作。
    </div>

    <div class="grid three" style="margin-bottom:18px">
      <div class="kpi">
        <small>SHENG JIA AUTO LAB 配樂連動</small>
        <strong>${autoCount}</strong>
      </div>
      <div class="kpi">
        <small>規劃 / 剪輯中</small>
        <strong>${activeCount}</strong>
      </div>
      <div class="kpi">
        <small>已發布自然曝光</small>
        <strong>${pubCount}</strong>
      </div>
    </div>

    <div class="grid two">
      <form id="promo-form" class="panel">
        <h2>新增影音推廣企劃</h2>
        <div class="formrows">
          <div class="field">
            <label for="promo-brand">發布頻道 / 品牌</label>
            <select id="promo-brand">
              ${PROMO_BRANDS.map((b) => `<option value="${escapeHTML(b)}">${escapeHTML(b)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="promo-channel">內容格式</label>
            <select id="promo-channel">
              ${PROMO_CHANNELS.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label for="promo-track">搭配原創曲目</label>
          <select id="promo-track">
            <option value="">（尚未指定曲目）</option>
            ${state.tracks
              .map(
                (t) =>
                  `<option value="${escapeHTML(t.id)}">${escapeHTML(t.title)}${t.released ? ' [已發行]' : ''}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="field">
          <label for="promo-title">影片 / 短影音企劃標題</label>
          <input id="promo-title" required maxlength="200" placeholder="例：雨夜高架實測隔音與車室氛圍光（BGM：Midnight Overpass）" />
        </div>

        <div class="field">
          <label for="promo-usage">使用段落與剪輯筆記</label>
          <input id="promo-usage" maxlength="500" placeholder="例：00:45–02:10 夜景空拍 BGM，尾端放 Spotify 導流卡片" />
        </div>

        <div class="formrows">
          <div class="field">
            <label for="promo-date">預計 / 實際發布日</label>
            <input id="promo-date" type="date" value="${todayTaipei()}" />
          </div>
          <div class="field">
            <label for="promo-status">目前進度</label>
            <select id="promo-status">
              <option value="planned">企劃中</option>
              <option value="editing">剪輯中</option>
              <option value="published">已發布</option>
            </select>
          </div>
        </div>

        <div class="field">
          <label for="promo-url">發布網址（選填）</label>
          <input id="promo-url" type="url" placeholder="https://youtube.com/..." maxlength="1000" />
        </div>

        <button class="btn primary" type="submit">+ 加入推廣排程</button>
      </form>

      <div class="panel">
        <div class="track-summary" style="margin-bottom:12px;flex-wrap:wrap">
          <h2 style="margin:0">推廣排程清單 (${filtered.length})</h2>
          <div class="actions">
            <select id="promo-filter-brand" style="width:auto;padding:5px 9px;font-size:12px">
              <option value="all" ${ui.brandFilter === 'all' ? 'selected' : ''}>全部頻道</option>
              ${PROMO_BRANDS.map((b) => `<option value="${escapeHTML(b)}" ${ui.brandFilter === b ? 'selected' : ''}>${escapeHTML(b)}</option>`).join('')}
            </select>
            <select id="promo-filter-status" style="width:auto;padding:5px 9px;font-size:12px">
              <option value="all" ${ui.statusFilter === 'all' ? 'selected' : ''}>全部狀態</option>
              <option value="planned" ${ui.statusFilter === 'planned' ? 'selected' : ''}>企劃中</option>
              <option value="editing" ${ui.statusFilter === 'editing' ? 'selected' : ''}>剪輯中</option>
              <option value="published" ${ui.statusFilter === 'published' ? 'selected' : ''}>已發布</option>
            </select>
          </div>
        </div>

        <div class="grid" style="gap:10px">
          ${
            filtered.length > 0
              ? filtered
                  .map((p) => {
                    const track = state.tracks.find((t) => t.id === p.trackId);
                    const stLabel = p.status === 'published' ? '已發布' : p.status === 'editing' ? '剪輯中' : '企劃中';
                    const stClass = p.status === 'published' ? 'ok' : p.status === 'editing' ? 'info' : '';
                    return `
                      <div class="take-item" style="flex-direction:column;align-items:stretch">
                        <div class="track-summary">
                          <strong>${escapeHTML(p.title)}</strong>
                          <span class="pill ${stClass}">${stLabel}</span>
                        </div>
                        <div class="subtle" style="margin:2px 0 4px">
                          ${escapeHTML(p.brand)} · ${escapeHTML(p.channel)} · ${escapeHTML(p.publishDate || '未定日')}
                          ${track ? ` · 配樂：<b>${escapeHTML(track.title)}</b>` : ''}
                        </div>
                        ${p.usageNote ? `<div class="muted" style="font-size:12.5px">${escapeHTML(p.usageNote)}</div>` : ''}
                        ${p.url ? `<div style="font-size:12px"><a href="${escapeHTML(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(p.url)}</a></div>` : ''}
                        <div class="actions" style="margin-top:6px">
                          <button type="button" class="btn small" data-cycle-promo="${escapeHTML(p.id)}">切換狀態</button>
                          <button type="button" class="btn small" data-copy-credit="${escapeHTML(p.id)}">複製資訊欄配樂標註</button>
                          <button type="button" class="btn small danger" data-del-promo="${escapeHTML(p.id)}">刪除</button>
                        </div>
                      </div>
                    `;
                  })
                  .join('')
              : '<div class="empty">尚無符合條件的推廣排程。從左側新增第一支 SHENG JIA AUTO LAB 或短影音企劃。</div>'
          }
        </div>
      </div>
    </div>
  `;
}
