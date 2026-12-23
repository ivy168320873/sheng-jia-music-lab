import { renderLocalProduction } from '../components/localProduction';
import { escapeHTML, formatDuration, formatNumber } from '../core/format';
import { formatBytes } from '../core/mediaDb';
import {
  checkCount,
  currentMonthTaipei,
  getAllGenres,
  getGenreById,
  trackStatusLabel,
} from '../core/storage';
import { RELEASE_CHECKS, SPOTIFY_MONETIZATION_THRESHOLD } from '../data/presets';
import type { AppState, Track } from '../types';

export interface LibraryViewState {
  search: string;
  genreFilter: string;
  statusFilter: string;
  sortBy: 'newest' | 'streams' | 'readiness' | 'title';
  editingId: string | null;
  editorTab: 'studio' | 'prompts' | 'takes';
}

function qcBadge(status: 'pass' | 'warn' | 'fail' | undefined, label: string): string {
  if (!status) return `<span class="pill">${label} 未檢測</span>`;
  if (status === 'pass') return `<span class="pill ok">${label} 通過</span>`;
  if (status === 'warn') return `<span class="pill warn">${label} 提醒</span>`;
  return `<span class="pill danger">${label} 需修正</span>`;
}

function renderTrackStudioEditor(state: AppState, track: Track, tab: LibraryViewState['editorTab']): string {
  const genres = getAllGenres(state);
  const aqc = track.audioQc;
  const cqc = track.coverQc;
  const pct1k = Math.min(100, Math.round((track.streams / SPOTIFY_MONETIZATION_THRESHOLD) * 100));

  return `
    <section class="panel" style="margin-bottom:18px" data-studio-track="${escapeHTML(track.id)}">
      <div class="track-summary" style="margin-bottom:12px;flex-wrap:wrap">
        <div>
          <div class="crumb">TRACK STUDIO WORKBENCH</div>
          <h2 style="margin:2px 0 0">${escapeHTML(track.title)}</h2>
        </div>
        <div class="actions">
          ${qcBadge(aqc?.status, '音質')}
          ${qcBadge(cqc?.status, '封面')}
          <button class="btn small" type="button" data-act="close-editor">收合工作室</button>
        </div>
      </div>

      <div class="tabs">
        <button type="button" class="tab-btn ${tab === 'studio' ? 'active' : ''}" data-editor-tab="studio">音樂製作・檢測・數據</button>
        <button type="button" class="tab-btn ${tab === 'prompts' ? 'active' : ''}" data-editor-tab="prompts">多平台提示詞</button>
        <button type="button" class="tab-btn ${tab === 'takes' ? 'active' : ''}" data-editor-tab="takes">版本 A/B 紀錄 (${track.takes.length})</button>
      </div>

      ${
        tab === 'studio'
          ? `
        ${renderLocalProduction(track)}
        <div class="grid two" style="margin-bottom:16px">
          <div>
            <div class="track-summary" style="margin-bottom:8px">
              <h3>本機音檔試聽與自動音質檢測 (QC)</h3>
              <label class="btn small" style="cursor:pointer">
                上傳音檔 (WAV/MP3/FLAC)
                <input type="file" accept="audio/*" class="hidden" data-upload-audio="${escapeHTML(track.id)}" />
              </label>
            </div>

            ${
              aqc
                ? `
              <div class="player-card" id="active-audio-player" data-player-track="${escapeHTML(track.id)}">
                <div class="player-controls">
                  <button type="button" class="play-btn" data-player-toggle aria-label="播放">▶</button>
                  <div class="waveform-track" data-player-waveform title="點擊波形跳轉進度">
                    ${(aqc.waveform.length ? aqc.waveform : Array(48).fill(0.35))
                      .map((v) => `<div class="wf-bar" style="height:${Math.round(Math.max(12, v * 100))}%"></div>`)
                      .join('')}
                  </div>
                  <div class="player-time" data-player-time>0:00 / ${formatDuration(aqc.durationSec)}</div>
                </div>
                <div class="qc-metrics">
                  <div class="qc-stat"><small>取樣率 / 聲道</small><b>${(aqc.sampleRate / 1000).toFixed(1)}kHz · ${aqc.channels}ch</b></div>
                  <div class="qc-stat"><small>峰值 Peak</small><b>${aqc.peakDbfs.toFixed(1)} dBFS</b></div>
                  <div class="qc-stat"><small>估算響度</small><b>${aqc.estLufs.toFixed(1)} LUFS</b></div>
                  <div class="qc-stat"><small>前 / 後靜音</small><b>${aqc.leadingSilenceSec.toFixed(1)}s / ${aqc.trailingSilenceSec.toFixed(1)}s</b></div>
                </div>
                <div class="track-summary" style="font-size:12px">
                  <span class="muted">${escapeHTML(aqc.fileName)} (${formatBytes(aqc.fileSize)})</span>
                  <button type="button" class="btn small danger" data-remove-audio="${escapeHTML(track.id)}">移除音檔</button>
                </div>
                ${
                  aqc.warnings.length > 0
                    ? `<ul class="qc-list">${aqc.warnings.map((w) => `<li>${escapeHTML(w)}</li>`).join('')}</ul>`
                    : `<div class="pill ok" style="width:fit-content">✓ 音質檢測全項通過（無削波、響度與取樣率符合串流基準）</div>`
                }
              </div>
            `
                : `
              <div class="player-card empty" style="padding:22px 14px">
                尚未掛載本機音檔。上傳後將以 Web Audio API 自動分析波形、峰值削波、估算 LUFS 與開頭靜音，檔案僅儲存在本機 IndexedDB。
              </div>
            `
            }
          </div>

          <div>
            <div class="track-summary" style="margin-bottom:8px">
              <h3>專輯封面預覽與規格檢測</h3>
              <label class="btn small" style="cursor:pointer">
                上傳封面 (PNG/JPG)
                <input type="file" accept="image/*" class="hidden" data-upload-cover="${escapeHTML(track.id)}" />
              </label>
            </div>

            <div class="player-card">
              <div class="cover-preview-box">
                <div class="cover-preview-img" data-cover-slot="${escapeHTML(track.id)}">
                  <span>尚未上傳封面<br/>1:1</span>
                </div>
                <div style="flex:1;min-width:0">
                  ${
                    cqc
                      ? `
                    <div class="actions" style="margin-bottom:8px">
                      ${qcBadge(cqc.status, '規格')}
                      <span class="pill mono">${cqc.width} × ${cqc.height} px</span>
                    </div>
                    <div class="subtle" style="margin:0 0 8px">${escapeHTML(cqc.fileName)} (${formatBytes(cqc.fileSize)})</div>
                    ${
                      cqc.warnings.length > 0
                        ? `<ul class="qc-list">${cqc.warnings.map((w) => `<li>${escapeHTML(w)}</li>`).join('')}</ul>`
                        : `<div class="pill ok">✓ 符合 3000×3000 1:1 串流高解析規範</div>`
                    }
                    <div style="margin-top:10px">
                      <button type="button" class="btn small danger" data-remove-cover="${escapeHTML(track.id)}">移除封面</button>
                    </div>
                  `
                      : `
                    <p class="muted" style="margin:0;font-size:13px">上傳封面後會自動檢核是否為 1:1 正方形與 3000×3000 px 發行標準，並顯示於曲庫縮圖。</p>
                  `
                  }
                </div>
              </div>
            </div>
          </div>
        </div>

        <form id="track-form" data-id="${escapeHTML(track.id)}">
          <div class="formrows-3">
            <div class="field">
              <label for="edit-title">曲名</label>
              <input id="edit-title" value="${escapeHTML(track.title)}" required maxlength="200" />
            </div>
            <div class="field">
              <label for="edit-genre">曲風</label>
              <select id="edit-genre">
                ${genres.map((g) => `<option value="${escapeHTML(g.id)}" ${g.id === track.genre ? 'selected' : ''}>${escapeHTML(g.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="edit-bpm">節奏 BPM</label>
              <input id="edit-bpm" type="number" min="${track.genre==='open'?0:40}" max="${track.genre==='open'?300:200}" value="${track.bpm}" />
            </div>
          </div>

          <div class="formrows">
            <div class="field">
              <label for="edit-streams">目前累計播放量（Spotify 1,000 次進度：${pct1k}%）</label>
              <input id="edit-streams" type="number" min="0" value="${track.streams}" />
            </div>
            <div class="field">
              <label for="edit-duration">目標長度</label>
              <input id="edit-duration" value="${escapeHTML(track.duration)}" maxlength="16" />
            </div>
          </div>

          <div class="field">
            <label for="edit-notes">製作筆記與混音檢討</label>
            <textarea id="edit-notes" placeholder="記錄母帶調整、AI 版本差異、聽感筆記">${escapeHTML(track.notes)}</textarea>
          </div>

          <div class="actions">
            <button class="btn primary" type="submit">儲存作品設定</button>
            <button class="btn" type="button" data-log-month-stream="${escapeHTML(track.id)}">記錄本月 (${currentMonthTaipei()}) 播放快照</button>
          </div>
        </form>
      `
          : tab === 'prompts'
            ? `
        <form id="track-prompts-form" data-id="${escapeHTML(track.id)}">
          <div class="field">
            <label for="edit-prompt">Noiz / 通用音樂提示詞</label>
            <textarea id="edit-prompt">${escapeHTML(track.prompt)}</textarea>
          </div>
          <div class="formrows">
            <div class="field">
              <label for="edit-suno-style">Suno Style 標籤</label>
              <textarea id="edit-suno-style" style="min-height:74px">${escapeHTML(track.promptSunoStyle)}</textarea>
            </div>
            <div class="field">
              <label for="edit-cover-prompt">1:1 封面提示詞</label>
              <textarea id="edit-cover-prompt" style="min-height:74px">${escapeHTML(track.cover)}</textarea>
            </div>
          </div>
          <div class="field">
            <label for="edit-suno-structure">Suno 段落結構標記</label>
            <textarea id="edit-suno-structure">${escapeHTML(track.promptSunoStructure)}</textarea>
          </div>
          <div class="field">
            <label for="edit-udio">Udio 提示詞</label>
            <textarea id="edit-udio">${escapeHTML(track.promptUdio)}</textarea>
          </div>
          <div class="actions">
            <button class="btn primary" type="submit">儲存提示詞</button>
            <button class="btn small" type="button" data-copy-track-prompt="${escapeHTML(track.id)}">複製通用提示詞</button>
          </div>
        </form>
      `
            : `
        <form id="take-form" data-track-id="${escapeHTML(track.id)}" style="margin-bottom:14px">
          <div class="formrows-3">
            <div class="field">
              <label for="take-label">版本名稱</label>
              <input id="take-label" placeholder="例如：Take B - 減弱鼓組" required maxlength="80" />
            </div>
            <div class="field">
              <label for="take-tool">使用工具</label>
              <select id="take-tool">
                <option value="Noiz">Noiz</option>
                <option value="Suno">Suno</option>
                <option value="Udio">Udio</option>
                <option value="Other">其他 / DAW</option>
              </select>
            </div>
            <div class="field">
              <label for="take-rating">評分 (1-5)</label>
              <select id="take-rating">
                <option value="5">★★★★★ (5)</option>
                <option value="4" selected>★★★★ (4)</option>
                <option value="3">★★★ (3)</option>
                <option value="2">★★ (2)</option>
                <option value="1">★ (1)</option>
              </select>
            </div>
          </div>
          <div class="field">
            <label for="take-notes">聽感比較與調整筆記</label>
            <input id="take-notes" placeholder="例如：中段弦樂自然，但 2:40 處收尾略快" maxlength="500" />
          </div>
          <button class="btn primary small" type="submit">+ 新增 A/B 生成版本</button>
        </form>

        <div class="grid" style="gap:8px">
          ${
            track.takes.length > 0
              ? track.takes
                  .map(
                    (tk) => `
                  <div class="take-item ${tk.isKeeper ? 'keeper' : ''}">
                    <div>
                      <div class="actions" style="gap:6px;margin-bottom:4px">
                        <strong>${escapeHTML(tk.label)}</strong>
                        <span class="pill">${escapeHTML(tk.tool)}</span>
                        <span class="pill warn">${'★'.repeat(tk.rating)}</span>
                        ${tk.isKeeper ? '<span class="pill ok">採用版 Keeper</span>' : ''}
                      </div>
                      <div class="muted" style="font-size:13px">${escapeHTML(tk.notes || '無備註')}</div>
                    </div>
                    <div class="actions">
                      <button type="button" class="btn small" data-toggle-keeper="${escapeHTML(track.id)}|${escapeHTML(tk.id)}">${tk.isKeeper ? '取消採用' : '設為採用'}</button>
                      <button type="button" class="btn small danger" data-del-take="${escapeHTML(track.id)}|${escapeHTML(tk.id)}">刪除</button>
                    </div>
                  </div>
                `
                  )
                  .join('')
              : '<div class="empty" style="padding:18px">尚無 A/B 生成版本紀錄。可記錄不同提示詞或工具的生成結果並標記最終採用版。</div>'
          }
        </div>
      `
      }
    </section>
  `;
}

export function renderLibrary(state: AppState, ui: LibraryViewState): string {
  const genres = getAllGenres(state);
  const editingTrack = ui.editingId ? state.tracks.find((t) => t.id === ui.editingId) ?? null : null;

  const q = ui.search.trim().toLowerCase();
  const filtered = state.tracks
    .filter((t) => {
      if (ui.genreFilter !== 'all' && t.genre !== ui.genreFilter) return false;
      if (ui.statusFilter !== 'all' && trackStatusLabel(t) !== ui.statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.notes.toLowerCase().includes(q) ||
        t.meta.isrc.toLowerCase().includes(q) ||
        t.prompt.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (ui.sortBy === 'streams') return b.streams - a.streams;
      if (ui.sortBy === 'readiness') return checkCount(b) - checkCount(a);
      if (ui.sortBy === 'title') return a.title.localeCompare(b.title);
      return b.created.localeCompare(a.created);
    });

  return `
    ${editingTrack ? renderTrackStudioEditor(state, editingTrack, ui.editorTab) : ''}

    <div class="section">
      <h2>曲庫總計 ${state.tracks.length} 首（篩選顯示 ${filtered.length} 首）</h2>
      <div class="actions">
        <button class="btn" type="button" data-act="csv">匯出 CSV</button>
        <button class="btn primary" type="button" data-nav="create">+ 新增曲目</button>
      </div>
    </div>

    <div class="toolbar">
      <input id="lib-search" type="search" placeholder="搜尋曲名、筆記、ISRC、提示詞..." value="${escapeHTML(ui.search)}" />
      <select id="lib-genre" aria-label="篩選曲風">
        <option value="all" ${ui.genreFilter === 'all' ? 'selected' : ''}>全部曲風</option>
        ${genres.map((g) => `<option value="${escapeHTML(g.id)}" ${ui.genreFilter === g.id ? 'selected' : ''}>${escapeHTML(g.name)}</option>`).join('')}
      </select>
      <select id="lib-status" aria-label="篩選狀態">
        ${['all', '已發行', '待送審', '製作中', '草稿']
          .map(
            (s) =>
              `<option value="${s}" ${ui.statusFilter === s ? 'selected' : ''}>${s === 'all' ? '全部狀態' : s}</option>`
          )
          .join('')}
      </select>
      <select id="lib-sort" aria-label="排序方式">
        <option value="newest" ${ui.sortBy === 'newest' ? 'selected' : ''}>最新建立優先</option>
        <option value="streams" ${ui.sortBy === 'streams' ? 'selected' : ''}>播放量高到低</option>
        <option value="readiness" ${ui.sortBy === 'readiness' ? 'selected' : ''}>自查完成度優先</option>
        <option value="title" ${ui.sortBy === 'title' ? 'selected' : ''}>曲名 A–Z</option>
      </select>
    </div>

    ${
      filtered.length > 0
        ? `
      <div class="tablewrap">
        <table>
          <thead>
            <tr>
              <th>作品 / 曲風 / QC</th>
              <th>目前狀態</th>
              <th>播放量 / 1,000 門檻</th>
              <th>發行自查</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filtered
              .map((t) => {
                const g = getGenreById(state, t.genre);
                const st = trackStatusLabel(t);
                const pct = Math.min(100, Math.round((t.streams / SPOTIFY_MONETIZATION_THRESHOLD) * 100));
                const stClass = st === '已發行' ? 'ok' : st === '待送審' ? 'info' : '';
                return `
                  <tr>
                    <td class="title-col">
                      <div class="track-cell">
                        <div class="cover-thumb" data-cover-slot="${escapeHTML(t.id)}" style="background:${escapeHTML(g.tone)}">♪</div>
                        <div>
                          <strong>${escapeHTML(t.title)}</strong>
                          <div class="muted" style="font-size:12px">${escapeHTML(g.name)} · ${t.bpm?t.bpm+' BPM':'BPM 未確認'} · ${escapeHTML(t.duration)}</div>
                          <div class="actions" style="gap:5px;margin-top:4px">
                            ${t.audioQc ? qcBadge(t.audioQc.status, '音檔') : ''}
                            ${t.coverQc ? qcBadge(t.coverQc.status, '封面') : ''}
                            ${t.takes.length ? `<span class="pill">${t.takes.length} 版本</span>` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td><span class="pill ${stClass}">${st}</span></td>
                    <td style="min-width:155px">
                      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
                        <span class="mono num">${formatNumber(t.streams)}</span>
                        <span class="muted">${pct}%</span>
                      </div>
                      <div class="progress ${t.streams >= SPOTIFY_MONETIZATION_THRESHOLD ? '' : 'info'}"><div style="width:${Math.max(t.streams > 0 ? 3 : 0, pct)}%"></div></div>
                    </td>
                    <td class="mono num">${checkCount(t)} / ${RELEASE_CHECKS.length}</td>
                    <td>
                      <div class="actions">
                        <button class="btn small primary" type="button" data-edit="${escapeHTML(t.id)}">開啟工作室</button>
                        <button class="btn small" type="button" data-quick-stream="${escapeHTML(t.id)}">+播放</button>
                        <button class="btn small danger" type="button" data-delete="${escapeHTML(t.id)}">刪除</button>
                      </div>
                    </td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
        : `<div class="panel empty">${state.tracks.length === 0 ? '尚未建立任何作品。先從創作企劃開始。' : '沒有符合目前篩選條件的作品。'}</div>`
    }
  `;
}
