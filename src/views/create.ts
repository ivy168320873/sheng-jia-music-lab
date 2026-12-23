import { escapeHTML } from '../core/format';
import { getAllGenres, getGenreById } from '../core/storage';
import { STRUCTURE_PRESETS } from '../data/presets';
import type { AppState, Track } from '../types';

export type PromptTab = 'general' | 'suno' | 'udio' | 'cover';

export interface CreateViewState {
  genreId: string;
  structure: string[];
  promptTab: PromptTab;
  draft: Track | null;
}

export function renderCreate(state: AppState, ui: CreateViewState): string {
  const genres = getAllGenres(state).filter(g=>g.id!=='open');
  const currentGenre = getGenreById(state, ui.genreId);
  const activeSections = STRUCTURE_PRESETS.filter((s) => ui.structure.includes(s.id));

  return `
    <div class="section">
      <h2>選擇音樂方向</h2>
      <div class="actions">
        <button class="btn small" type="button" data-act="open-genre-modal">+ 新增自訂曲風</button>
      </div>
    </div>

    <div class="grid genre-grid">
      ${genres
        .map(
          (g) => `
          <button class="genre ${g.id === currentGenre.id ? 'selected' : ''}" type="button" data-genre="${escapeHTML(g.id)}">
            <div class="swatch" style="--tone:${escapeHTML(g.tone)}"></div>
            <b>${escapeHTML(g.name)} ${g.custom ? '<span class="pill info" style="font-size:10px;padding:1px 6px">自訂</span>' : ''}</b>
            <small>${escapeHTML(g.en)}</small>
            <div class="genre-meta">${g.tempo} BPM</div>
          </button>
        `
        )
        .join('')}
      <button class="genre genre-add" type="button" data-act="open-genre-modal">
        <span style="font-size:22px;line-height:1">+</span>
        <b>新增自訂曲風</b>
        <small>自訂樂器與氛圍模板</small>
      </button>
    </div>

    ${
      currentGenre.custom
        ? `
      <div class="actions" style="margin-top:10px;justify-content:flex-end">
        <button class="btn small danger" type="button" data-del-genre="${escapeHTML(currentGenre.id)}">刪除此自訂曲風「${escapeHTML(currentGenre.name)}」</button>
      </div>
    `
        : ''
    }

    <div class="grid two" style="margin-top:14px">
      <form id="creative-form" class="panel">
        <h2>原創企劃設定</h2>
        <div class="field">
          <label for="create-title">英文曲名</label>
          <input id="create-title" maxlength="120" placeholder="留空將依曲風自動建議未重複曲名" value="${escapeHTML(ui.draft?.title ?? '')}" />
        </div>
        <div class="formrows">
          <div class="field">
            <label for="create-tempo">節奏 BPM</label>
            <input id="create-tempo" type="number" min="40" max="200" value="${ui.draft?.bpm ?? currentGenre.tempo}" required />
          </div>
          <div class="field">
            <label for="create-duration">目標長度</label>
            <select id="create-duration">
              ${['0:15', '0:30', '1:00', '2:30', '3:00', '3:30', '4:00', '5:00']
                .map(
                  (d) =>
                    `<option value="${d}" ${(ui.draft?.duration ?? '3:00') === d ? 'selected' : ''}>${d}</option>`
                )
                .join('')}
            </select>
          </div>
        </div>

        <div class="field">
          <label>段落結構編排（點擊開關段落）</label>
          <div class="chip-row">
            ${STRUCTURE_PRESETS.map((s) => {
              const on = ui.structure.includes(s.id);
              return `<button type="button" class="chip ${on ? 'active' : ''}" data-toggle-section="${s.id}" title="${escapeHTML(s.desc)}">${escapeHTML(s.label)}</button>`;
            }).join('')}
          </div>
          <div class="subtle" style="margin-bottom:0">
            目前流程：${activeSections.map((s) => s.label).join(' → ') || '請至少選擇 1 個段落'}
          </div>
        </div>

        <div class="field">
          <label for="create-mood">想傳達的場景與心情（選填）</label>
          <textarea id="create-mood" maxlength="600" placeholder="例如：雨後午夜高架橋行駛、車室微光與平靜節奏">${escapeHTML(ui.draft?.moodNote ?? '')}</textarea>
        </div>

        <div class="actions">
          <button class="btn primary" type="submit">產生多平台創作企劃</button>
        </div>
        <p class="subtle" style="margin-top:10px;margin-bottom:0">
          本機引擎組裝 Noiz / Suno / Udio 與封面提示詞。舊版本機程序化合成可產出 WAV、封面和影片（非生成式 AI）。
        </p>
      </form>

      <div class="panel">
        <h2>多平台提示詞輸出</h2>
        <div id="output">
          ${ui.draft ? renderPromptOutput(state, ui.draft, ui.promptTab) : '<div class="empty">設定曲風、節奏與段落結構後，點擊「產生多平台創作企劃」即可一次取得 Noiz、Suno、Udio 與封面提示詞。</div>'}
        </div>
      </div>
    </div>

    <div class="note">
      可在外部工具製作音樂（例如 <a href="https://noiz.ai/lp/ai-music-generator" target="_blank" rel="noopener noreferrer">Noiz</a>、Suno 或 Udio）。實際生成前請確認你的方案具備商業使用與獨立發行權，切勿要求仿製特定歌曲或歌手聲音。
    </div>
  `;
}

export function renderPromptOutput(state: AppState, draft: Track, activeTab: PromptTab): string {
  const genre = getGenreById(state, draft.genre);
  const tabs: Array<{ id: PromptTab; label: string }> = [
    { id: 'general', label: 'Noiz / 通用' },
    { id: 'suno', label: 'Suno 專用' },
    { id: 'udio', label: 'Udio 專用' },
    { id: 'cover', label: '1:1 封面' },
  ];

  let bodyHtml = '';
  if (activeTab === 'general') {
    bodyHtml = `
      <p class="subtle">自然語言完整音樂提示詞（適合 Noiz / 通用生成器）</p>
      <div class="promptbox">${escapeHTML(draft.prompt)}</div>
      <div class="actions" style="margin-top:10px">
        <button class="btn small" type="button" data-copy-draft="general">複製 Noiz / 通用提示詞</button>
      </div>
    `;
  } else if (activeTab === 'suno') {
    bodyHtml = `
      <p class="subtle">Suno Style 欄位（精簡標籤）</p>
      <div class="promptbox" style="min-height:68px">${escapeHTML(draft.promptSunoStyle)}</div>
      <div class="actions" style="margin:8px 0 12px">
        <button class="btn small" type="button" data-copy-draft="sunoStyle">複製 Suno Style</button>
      </div>
      <p class="subtle">Suno 段落結構標記（Lyrics / Custom Mode）</p>
      <div class="promptbox" style="min-height:110px">${escapeHTML(draft.promptSunoStructure)}</div>
      <div class="actions" style="margin-top:8px">
        <button class="btn small" type="button" data-copy-draft="sunoStructure">複製 Suno 段落標記</button>
      </div>
    `;
  } else if (activeTab === 'udio') {
    bodyHtml = `
      <p class="subtle">Udio 標籤與段落指引</p>
      <div class="promptbox">${escapeHTML(draft.promptUdio)}</div>
      <div class="actions" style="margin-top:10px">
        <button class="btn small" type="button" data-copy-draft="udio">複製 Udio 提示詞</button>
      </div>
    `;
  } else {
    bodyHtml = `
      <p class="subtle">1:1 專輯封面提示詞（無文字、無商標、3000×3000 規範）</p>
      <div class="promptbox">${escapeHTML(draft.cover)}</div>
      <div class="actions" style="margin-top:10px">
        <button class="btn small" type="button" data-copy-draft="cover">複製封面提示詞</button>
      </div>
    `;
  }

  return `
    <div class="track-summary" style="margin-bottom:10px">
      <h3>${escapeHTML(draft.title)}</h3>
      <span class="pill">${escapeHTML(genre.en)} · ${draft.bpm} BPM</span>
    </div>
    <div class="tabs" role="tablist">
      ${tabs
        .map(
          (t) =>
            `<button type="button" class="tab-btn ${activeTab === t.id ? 'active' : ''}" data-prompt-tab="${t.id}">${t.label}</button>`
        )
        .join('')}
    </div>
    ${bodyHtml}
    <div class="actions" style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line-soft)">
      <button class="btn primary" type="button" data-act="save-draft">加入作品曲庫並開始製作</button>
    </div>
  `;
}
