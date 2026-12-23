import { renderCostCategoryBreakdown, renderMonthlyLedgerSvg } from '../components/charts';
import {
  aggregateLedgerAnalytics,
  computeFinanceSimulation,
  getSpotifyEligibilitySummary,
} from '../core/analytics';
import { escapeHTML, formatMoney, formatNumber } from '../core/format';
import { todayTaipei } from '../core/storage';
import { COST_CATEGORIES, INCOME_CATEGORIES } from '../data/presets';
import type { AppState } from '../types';

export interface FinanceViewState {
  ledgerFilter: 'all' | 'income' | 'cost';
  simStreams: number;
  txnTypeDraft: 'cost' | 'income';
}

export function renderFinance(state: AppState, ui: FinanceViewState): string {
  const s = state.settings;
  const ledger = aggregateLedgerAnalytics(state.transactions);
  const spotify = getSpotifyEligibilitySummary(state.tracks);
  const sim = computeFinanceSimulation({
    streams: ui.simStreams,
    rateLow: s.rateLow,
    rateHigh: s.rateHigh,
    fx: s.fx,
    monthlyCost: s.cost,
    targetNet: s.target,
  });

  const categories = ui.txnTypeDraft === 'income' ? INCOME_CATEGORIES : COST_CATEGORIES;
  const filteredTxns = state.transactions.filter((t) =>
    ui.ledgerFilter === 'all' ? true : t.type === ui.ledgerFilter
  );

  return `
    <div class="grid four" style="margin-bottom:18px">
      <div class="kpi">
        <small>實際入帳收入</small>
        <strong>${formatMoney(ledger.totalIncome)}</strong>
      </div>
      <div class="kpi">
        <small>實際已記錄成本</small>
        <strong>${formatMoney(ledger.totalCost)}</strong>
      </div>
      <div class="kpi">
        <small>實際淨收入</small>
        <strong style="color:${ledger.totalNet >= 0 ? 'var(--accent)' : 'var(--danger)'}">${formatMoney(ledger.totalNet)}</strong>
      </div>
      <div class="kpi">
        <small>總累計播放量</small>
        <strong>${formatNumber(spotify.totalStreams)}</strong>
      </div>
    </div>

    <div class="grid two" style="margin-bottom:18px">
      <div class="panel">
        <h3>每月收支與淨利趨勢</h3>
        ${renderMonthlyLedgerSvg(ledger.monthly)}
      </div>
      <div class="panel">
        <h3>實際支出結構佔比</h3>
        ${renderCostCategoryBreakdown(ledger.costCategories)}
      </div>
    </div>

    <div class="section"><h2>每月收益情境與損益平衡試算</h2></div>
    <div class="grid two">
      <div class="panel">
        <div class="field">
          <label for="sim-streams">預估每月符合分潤條件的真實播放量</label>
          <input id="sim-streams" type="number" min="0" value="${ui.simStreams}" />
        </div>
        <div class="formrows">
          <div class="field">
            <label for="low">低情境 美元 / 次</label>
            <input id="low" type="number" min="0" max="1" step=".0001" value="${s.rateLow}" />
          </div>
          <div class="field">
            <label for="high">高情境 美元 / 次</label>
            <input id="high" type="number" min="0" max="1" step=".0001" value="${s.rateHigh}" />
          </div>
          <div class="field">
            <label for="fx">假設匯率：台幣 / 美元</label>
            <input id="fx" type="number" min="1" max="100" step=".1" value="${s.fx}" />
          </div>
          <div class="field">
            <label for="sim-cost">每月預估固定成本（台幣）</label>
            <input id="sim-cost" type="number" min="0" value="${s.cost}" />
          </div>
        </div>
        <div class="field">
          <label for="target">每月目標淨收入（台幣）</label>
          <input id="target" type="number" min="0" value="${s.target}" />
        </div>
        <button class="btn" type="button" data-act="save-settings">儲存估算參數</button>
      </div>

      <div class="panel">
        <h3>每月估算毛收入</h3>
        <div class="money" id="gross">${formatMoney(sim.grossLow)}～${formatMoney(sim.grossHigh)}</div>

        <div style="margin-top:16px">
          <h3>扣除預估成本後</h3>
          <div class="money" id="net">${formatMoney(sim.netLow)}～${formatMoney(sim.netHigh)}</div>
        </div>

        <div class="grid two" style="margin-top:16px">
          <div class="qc-stat">
            <small>損益平衡播放量 / 月</small>
            <b id="breakeven">${
              !sim.valid
                ? '—'
                : s.cost <= 0
                  ? '0 次（無固定成本）'
                  : `${formatNumber(sim.breakEvenLow)}～${formatNumber(sim.breakEvenHigh)} 次`
            }</b>
          </div>
          <div class="qc-stat">
            <small>達成目標所需播放量 / 月</small>
            <b id="goal">${
              sim.valid
                ? `${formatNumber(sim.goalStreamsLow)}～${formatNumber(sim.goalStreamsHigh)} 次`
                : '請輸入正數費率與匯率'
            }</b>
          </div>
        </div>

        <div class="note warnbox" style="margin-bottom:0">
          假設值而非保證收益。Spotify 無固定單次費率；個別曲目需達近 12 個月至少 1,000 次播放與不公開獨立聽眾門檻，且未扣稅費與其他分潤。
        </div>
      </div>
    </div>

    <div class="section">
      <h2>實際收支帳本</h2>
      <div class="actions">
        <button type="button" class="btn small ${ui.ledgerFilter === 'all' ? 'primary' : ''}" data-ledger-filter="all">全部 (${state.transactions.length})</button>
        <button type="button" class="btn small ${ui.ledgerFilter === 'income' ? 'primary' : ''}" data-ledger-filter="income">僅收入</button>
        <button type="button" class="btn small ${ui.ledgerFilter === 'cost' ? 'primary' : ''}" data-ledger-filter="cost">僅支出</button>
      </div>
    </div>

    <form id="txn-form" class="panel">
      <div class="formrows-3">
        <div class="field">
          <label for="txn-date">日期</label>
          <input id="txn-date" type="date" value="${todayTaipei()}" required />
        </div>
        <div class="field">
          <label for="txn-type">類別</label>
          <select id="txn-type">
            <option value="cost" ${ui.txnTypeDraft === 'cost' ? 'selected' : ''}>支出</option>
            <option value="income" ${ui.txnTypeDraft === 'income' ? 'selected' : ''}>實際收入</option>
          </select>
        </div>
        <div class="field">
          <label for="txn-category">項目分類</label>
          <select id="txn-category">
            ${categories.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="formrows-3">
        <div class="field">
          <label for="txn-amount">金額（台幣）</label>
          <input id="txn-amount" type="number" min="0.01" step="0.01" required placeholder="0" />
        </div>
        <div class="field">
          <label for="txn-track">關聯曲目（選填）</label>
          <select id="txn-track">
            <option value="">（專案整體 / 不指定）</option>
            ${state.tracks.map((t) => `<option value="${escapeHTML(t.id)}">${escapeHTML(t.title)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="txn-note">用途 / 平台說明</label>
          <input id="txn-note" required maxlength="500" placeholder="例如：DistroKid 年費 / 12 月串流報表" />
        </div>
      </div>

      <button class="btn primary" type="submit">+ 新增收支紀錄</button>
    </form>

    ${
      filteredTxns.length > 0
        ? `
      <div class="tablewrap" style="margin-top:12px">
        <table>
          <thead>
            <tr>
              <th>日期 / 說明</th>
              <th>分類</th>
              <th>類型</th>
              <th>金額</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            ${filteredTxns
              .map((t) => {
                const track = t.trackId ? state.tracks.find((x) => x.id === t.trackId) : undefined;
                return `
                  <tr>
                    <td class="title-col">
                      <span class="mono" style="font-size:12px;color:var(--muted)">${escapeHTML(t.date)}</span><br/>
                      <strong>${escapeHTML(t.note)}</strong>
                      ${track ? `<span class="pill" style="margin-left:6px">${escapeHTML(track.title)}</span>` : ''}
                    </td>
                    <td><span class="pill">${escapeHTML(t.category)}</span></td>
                    <td><span class="pill ${t.type === 'income' ? 'ok' : 'warn'}">${t.type === 'income' ? '收入' : '支出'}</span></td>
                    <td class="mono num">${formatMoney(t.amount)}</td>
                    <td><button class="btn small danger" type="button" data-del-txn="${escapeHTML(t.id)}">刪除</button></td>
                  </tr>
                `;
              })
              .join('')}
          </tbody>
        </table>
      </div>
    `
        : '<div class="panel empty" style="margin-top:12px">尚無收支紀錄。請依發行商實際報表與支出收據記帳。</div>'
    }
  `;
}
