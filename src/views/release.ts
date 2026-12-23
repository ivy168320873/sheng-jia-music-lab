import { escapeHTML } from '../core/format';
import { checkCount, isTrackReady } from '../core/storage';
import { RELEASE_CHECKS } from '../data/presets';
import type { AppState } from '../types';

export function renderRelease(state: AppState): string {
  return `
    <div class="note">
      以下是自我檢核與發行詮釋資料紀錄，不代表 AI 工具授權或平台已核准。上架前請確認
      <a href="https://support.distrokid.com/hc/en-us/articles/41182362733715-Can-I-Upload-Music-Made-With-AI-Tools-to-DistroKid" target="_blank" rel="noopener noreferrer">DistroKid AI 政策</a>、
      <a href="https://support.spotify.com/uk/artists/article/track-monetization-eligibility/" target="_blank" rel="noopener noreferrer">Spotify 分潤門檻</a> 與實際授權文件。
    </div>

    <div class="section">
      <h2>EP / 單曲發行專案 (${state.releaseProjects.length})</h2>
      <div class="actions">
        <button class="btn small" type="button" data-act="open-project-modal">+ 建立發行專案</button>
        <button class="btn small primary" type="button" data-export-sheet="all">匯出全部送審清單 (.md)</button>
      </div>
    </div>

    ${
      state.releaseProjects.length > 0
        ? `
      <div class="grid three" style="margin-bottom:20px">
        ${state.releaseProjects
          .map((p) => {
            const linked = state.tracks.filter((t) => t.meta.releaseProjectId === p.id);
            const readyCount = linked.filter((t) => isTrackReady(t)).length;
            const stLabel = p.status === 'live' ? '已上架' : p.status === 'submitted' ? '送審中' : '規劃中';
            const stClass = p.status === 'live' ? 'ok' : p.status === 'submitted' ? 'info' : '';
            return `
              <div class="panel">
                <div class="track-summary" style="margin-bottom:6px">
                  <h3>${escapeHTML(p.title)}</h3>
                  <span class="pill ${stClass}">${escapeHTML(p.type)} · ${stLabel}</span>
                </div>
                <div class="subtle" style="margin:0 0 8px">
                  發行商：${escapeHTML(p.distributor || state.settings.defaultDistributor)}
                  ${p.upc ? ` · UPC <span class="mono">${escapeHTML(p.upc)}</span>` : ''}
                  ${p.targetDate ? ` · 目標日 ${escapeHTML(p.targetDate)}` : ''}
                </div>
                <div class="subtle" style="margin:0 0 12px">收錄 ${linked.length} 首（符合自查 ${readyCount} 首）</div>
                <div class="actions">
                  <button class="btn small" type="button" data-export-sheet="${escapeHTML(p.id)}">匯出送審清單</button>
                  <button class="btn small danger" type="button" data-del-project="${escapeHTML(p.id)}">刪除</button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `
        : `<div class="panel empty" style="padding:18px;margin-bottom:18px">尚未建立 EP / 單曲發行專案（選用）。可將多首曲目歸類為一張 EP 並統一管理 UPC 與送審清單。</div>`
    }

    <div class="section">
      <h2>單曲授權自查與發行商 Metadata</h2>
    </div>

    ${
      state.tracks.length > 0
        ? `
      <div class="grid two">
        ${state.tracks
          .map((t) => {
            const done = checkCount(t);
            const ready = isTrackReady(t);
            return `
              <form class="panel release-form" data-id="${escapeHTML(t.id)}">
                <div class="track-summary">
                  <h3>${escapeHTML(t.title)}</h3>
                  <span class="pill ${ready ? 'ok' : 'warn'}">${done} / ${RELEASE_CHECKS.length}</span>
                </div>
                <div class="progress" style="margin:10px 0 12px"><div style="width:${(done / RELEASE_CHECKS.length) * 100}%"></div></div>

                <div class="actions" style="margin-bottom:12px">
                  <span class="pill ${t.audioQc?.status === 'pass' ? 'ok' : t.audioQc ? 'warn' : ''}">
                    ${t.audioQc ? `音檔：${t.audioQc.estLufs.toFixed(1)} LUFS` : '尚未做本機音質檢測'}
                  </span>
                  <span class="pill ${t.coverQc?.status === 'pass' ? 'ok' : t.coverQc ? 'warn' : ''}">
                    ${t.coverQc ? `封面：${t.coverQc.width}×${t.coverQc.height}` : '尚未做封面規格檢測'}
                  </span>
                </div>

                <div class="formrows">
                  <div class="field">
                    <label>歸屬發行專案</label>
                    <select name="releaseProjectId">
                      <option value="">獨立單曲（未分組）</option>
                      ${state.releaseProjects
                        .map(
                          (p) =>
                            `<option value="${escapeHTML(p.id)}" ${t.meta.releaseProjectId === p.id ? 'selected' : ''}>${escapeHTML(p.title)} (${escapeHTML(p.type)})</option>`
                        )
                        .join('')}
                    </select>
                  </div>
                  <div class="field">
                    <label>ISRC 編碼（選填）</label>
                    <input name="isrc" class="mono" value="${escapeHTML(t.meta.isrc)}" placeholder="例：QZ-XXX-26-00001" maxlength="40" />
                  </div>
                </div>

                <div class="formrows">
                  <div class="field">
                    <label>主要藝名 (Primary Artist)</label>
                    <input name="primaryArtist" value="${escapeHTML(t.meta.primaryArtist)}" placeholder="SHENG JIA MUSIC LAB" maxlength="120" />
                  </div>
                  <div class="field">
                    <label>AI 使用揭露申報</label>
                    <select name="aiDisclosure">
                      <option value="generated" ${t.meta.aiDisclosure === 'generated' ? 'selected' : ''}>AI 生成（依平台規範揭露）</option>
                      <option value="assisted" ${t.meta.aiDisclosure === 'assisted' ? 'selected' : ''}>AI 輔助創作</option>
                      <option value="none" ${t.meta.aiDisclosure === 'none' ? 'selected' : ''}>純人工製作</option>
                    </select>
                  </div>
                </div>

                <div class="formrows">
                  <div class="field">
                    <label>作曲者 (Composer)</label>
                    <input name="composer" value="${escapeHTML(t.meta.composer)}" placeholder="法定姓名（發行商需求）" maxlength="120" />
                  </div>
                  <div class="field">
                    <label>製作人 / 曲目編號</label>
                    <div style="display:grid;grid-template-columns:1fr 68px;gap:6px">
                      <input name="producer" value="${escapeHTML(t.meta.producer)}" placeholder="製作人" maxlength="120" />
                      <input name="trackNumber" type="number" min="1" max="99" value="${t.meta.trackNumber}" title="曲目編號" />
                    </div>
                  </div>
                </div>

                <div class="field">
                  <label>實際生成平台與方案</label>
                  <input name="provider" value="${escapeHTML(t.provider)}" placeholder="例：Noiz Pro / 2026-12-23" />
                </div>
                <div class="field">
                  <label>授權與權利憑證紀錄</label>
                  <textarea name="license" placeholder="條款網址、截圖檔名、授權版本或付款訂單編號">${escapeHTML(t.license)}</textarea>
                </div>

                ${RELEASE_CHECKS.map(
                  ([k, label, desc]) => `
                  <label class="check">
                    <input type="checkbox" name="${k}" ${t.checks[k] ? 'checked' : ''} />
                    <span>${escapeHTML(label)}<small>${escapeHTML(desc)}</small></span>
                  </label>
                `
                ).join('')}

                <div class="formrows" style="margin-top:12px">
                  <div class="field">
                    <label>實際發行日期</label>
                    <input name="date" type="date" value="${escapeHTML(t.date)}" />
                  </div>
                  <div class="field">
                    <label>發行作品網址</label>
                    <input name="url" type="url" value="${escapeHTML(t.url)}" placeholder="https://open.spotify.com/..." />
                  </div>
                </div>

                <label class="check">
                  <input type="checkbox" name="released" ${t.released ? 'checked' : ''} />
                  <span>已實際完成發行<small>需先完成 6 項自查、生成平台、授權憑證、發行日與有效網址。</small></span>
                </label>

                <button class="btn primary" style="margin-top:12px" type="submit">儲存自查與發行資料</button>
              </form>
            `;
          })
          .join('')}
      </div>
    `
        : `<div class="panel empty">先新增原創曲目，才能建立發行與授權清單。<br/><button class="btn primary" type="button" style="margin-top:12px" data-nav="create">建立第一首作品</button></div>`
    }
  `;
}
