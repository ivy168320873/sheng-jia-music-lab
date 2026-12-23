import { renderSpotifyThresholdBars } from '../components/charts';
import {
  aggregateLedgerAnalytics,
  getExperimentProgress,
  getSpotifyEligibilitySummary,
} from '../core/analytics';
import { escapeHTML, formatMoney, formatNumber } from '../core/format';
import { isTrackReady } from '../core/storage';
import type { AppState } from '../types';

export function renderDashboard(state: AppState): string {
  const released = state.tracks.filter((t) => t.released).length;
  const ready = state.tracks.filter((t) => isTrackReady(t) && !t.released).length;
  const ledger = aggregateLedgerAnalytics(state.transactions);
  const exp = getExperimentProgress(state.settings);
  const spotify = getSpotifyEligibilitySummary(state.tracks);
  const phase1Goal = state.settings.phase1Goal || 6;
  const phase1Pct = Math.min(100, Math.round((state.tracks.length / phase1Goal) * 100));

  const autoLabPromos = state.promoItems.filter((p) => p.brand === 'SHENG JIA AUTO LAB');
  const publishedPromos = state.promoItems.filter((p) => p.status === 'published').length;

  const phases: Array<{ num: 1 | 2 | 3; range: string; title: string; desc: string }> = [
    {
      num: 1,
      range: '第 1–30 天',
      title: `建立 4–${phase1Goal} 首精選作品`,
      desc: '完成原創曲目企劃、本機音質／封面檢測與權利確認，驗證單曲實際時間與金錢成本。',
    },
    {
      num: 2,
      range: '第 31–60 天',
      title: '正式發行與自然曝光',
      desc: '整理 ISRC 與送審清單手動上架，搭配 SHENG JIA AUTO LAB 影音配樂與獨立短影音導流。',
    },
    {
      num: 3,
      range: '第 61–90 天',
      title: '數據驗收與擴大決策',
      desc: '檢視單曲距離 Spotify 1,000 次門檻進度與實際淨收益，有真實數據證據再擴編曲庫。',
    },
  ];

  const nextAction = !state.tracks.length
    ? {
        title: '建立第一首原創企劃',
        desc: '挑選曲風與段落結構，一次產生 Noiz / Suno / Udio 與 1:1 封面提示詞。',
        nav: 'create',
        btn: '前往創作企劃',
      }
    : ready > 0
      ? {
          title: `有 ${ready} 首曲目已符合自查條件`,
          desc: '匯出發行商送審 Metadata 清單，核對授權文件後到發行商完成上架。',
          nav: 'release',
          btn: '前往發行管理',
        }
      : released > 0 && state.promoItems.length === 0
        ? {
            title: '為已發行曲目規劃影音曝光',
            desc: '將已上架曲目配對到 SHENG JIA AUTO LAB 影片或 Reels / Shorts，累積真實聽眾。',
            nav: 'promo',
            btn: '規劃影音推廣',
          }
        : {
            title: '完善音質檢測與權利自查',
            desc: '在曲庫上傳本機音檔與封面執行自動 QC，並補齊授權紀錄。',
            nav: 'library',
            btn: '開啟原創曲庫',
          };

  return `
    <section class="hero">
      <div>
        <div class="hero-eyebrow">90 天原創音樂實驗 · V4.0 OPEN MUSIC AI</div>
        <h2>先做能被聽見、可合規發行的作品。</h2>
        <p>由自由描述開始，連接生成式音樂模型，結合本機音質／封面檢測、發行授權自查、Spotify 1,000 次分潤門檻追蹤與影音推廣，以真實數據評估投入。</p>
        <div class="actions">
          <button class="btn primary" type="button" data-nav="create">開始創作企劃</button>
          <button class="btn" type="button" data-nav="library">管理曲庫與音質檢測</button>
        </div>
      </div>
      <div class="countdown-box">
        <div class="countdown-top">
          <span class="pill ok">Day ${exp.dayNumber} / 90</span>
          <button class="btn small ghost" type="button" data-act="open-exp-modal">調整起始日</button>
        </div>
        <div class="countdown-day">剩餘 ${exp.remainingDays} 天</div>
        <div class="progress" style="margin-top:8px"><div style="width:${exp.percent}%"></div></div>
        <div class="countdown-meta">
          <span>起始：${escapeHTML(exp.startDate)}</span>
          <span>第一階段曲庫 ${state.tracks.length}/${phase1Goal} (${phase1Pct}%)</span>
        </div>
      </div>
    </section>

    <div class="grid kpis">
      <div class="kpi">
        <small>曲庫作品</small>
        <strong>${state.tracks.length}</strong>
        <div class="kpi-sub">90 天目標 ${state.settings.catalogGoal} 首 · 待送審 ${ready} 首</div>
      </div>
      <div class="kpi">
        <small>手動標記已發行</small>
        <strong>${released}</strong>
        <div class="kpi-sub">發行專案 ${state.releaseProjects.length} 個</div>
      </div>
      <div class="kpi">
        <small>累計紀錄播放量</small>
        <strong>${formatNumber(spotify.totalStreams)}</strong>
        <div class="kpi-sub">Spotify 千次達標：${spotify.eligibleCount} 首</div>
      </div>
      <div class="kpi">
        <small>累計實際淨收入</small>
        <strong>${formatMoney(ledger.totalNet)}</strong>
        <div class="kpi-sub">收入 ${formatMoney(ledger.totalIncome)} · 成本 ${formatMoney(ledger.totalCost)}</div>
      </div>
    </div>

    <div class="grid two">
      <div class="panel">
        <div class="track-summary" style="margin-bottom:12px">
          <h3>Spotify 1,000 次分潤門檻進度</h3>
          <button class="btn small" type="button" data-nav="library">更新播放量</button>
        </div>
        ${renderSpotifyThresholdBars(spotify.tracks, 5)}
        <p class="subtle" style="margin-top:12px;margin-bottom:0">
          Spotify 個別曲目需達近 12 個月至少 1,000 次播放及不公開獨立聽眾門檻，始具備分潤資格。
        </p>
      </div>

      <div class="panel">
        <div class="track-summary" style="margin-bottom:12px">
          <h3>SHENG JIA AUTO LAB 影音連動</h3>
          <button class="btn small" type="button" data-nav="promo">管理推廣</button>
        </div>
        <div class="grid two" style="margin-bottom:12px">
          <div class="qc-stat">
            <small>AUTO LAB 配樂企劃</small>
            <b>${autoLabPromos.length} 支</b>
          </div>
          <div class="qc-stat">
            <small>總已發布曝光</small>
            <b>${publishedPromos} / ${state.promoItems.length}</b>
          </div>
        </div>
        ${
          state.promoItems.length > 0
            ? state.promoItems
                .slice(0, 3)
                .map((p) => {
                  const track = state.tracks.find((t) => t.id === p.trackId);
                  const stLabel = p.status === 'published' ? '已發布' : p.status === 'editing' ? '剪輯中' : '企劃中';
                  const stClass = p.status === 'published' ? 'ok' : p.status === 'editing' ? 'info' : '';
                  return `
                    <div class="take-item" style="margin-bottom:8px">
                      <div>
                        <strong>${escapeHTML(p.title)}</strong>
                        <div class="subtle" style="margin:2px 0 0">${escapeHTML(p.brand)} · ${escapeHTML(p.channel)}${track ? ` · 配樂：${escapeHTML(track.title)}` : ''}</div>
                      </div>
                      <span class="pill ${stClass}">${stLabel}</span>
                    </div>
                  `;
                })
                .join('')
            : '<div class="empty" style="padding:18px 10px">尚未建立影音連動企劃。可把原創駕駛氛圍曲配對至 SHENG JIA AUTO LAB 影片。</div>'
        }
      </div>
    </div>

    <div class="section">
      <h2>90 天三階段執行計畫</h2>
      <span class="pill info">${escapeHTML(exp.phaseLabel)}</span>
    </div>
    <div class="grid three">
      ${phases
        .map(
          (ph) => `
          <div class="panel">
            <div class="phase ${exp.currentPhase === ph.num ? 'active' : ''}">
              <span class="pill ${exp.currentPhase === ph.num ? 'ok' : ''}">${ph.range}${exp.currentPhase === ph.num ? ' · 進行中' : ''}</span>
              <strong>${escapeHTML(ph.title)}</strong>
              <p>${escapeHTML(ph.desc)}</p>
            </div>
          </div>
        `
        )
        .join('')}
    </div>

    <div class="section"><h2>下一個建議行動</h2></div>
    <div class="panel track-summary" style="flex-wrap:wrap">
      <div>
        <h3>${escapeHTML(nextAction.title)}</h3>
        <p class="muted" style="margin:0">${escapeHTML(nextAction.desc)}</p>
      </div>
      <button class="btn primary" type="button" data-nav="${nextAction.nav}">${nextAction.btn}</button>
    </div>
  `;
}
