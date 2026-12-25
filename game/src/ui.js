// BotArena screen renderers (Arena, Replay, Leaderboard, Version Comparison, Developer).
import { BOT_INTERFACE, getAllBots } from './bots.js';
import { DUEL_RULES } from './engine.js';
import { exportDuelLogJson } from './duelLog.js';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function botOptionsHtml(selectedId) {
  return getAllBots()
    .map((b) => `<option value="${esc(b.id)}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)} (v${esc(b.version)})</option>`)
    .join('');
}

function capacitySegments(left, cls) {
  let html = '';
  for (let i = 0; i < DUEL_RULES.START_CAPACITY; i++) {
    html += `<span class="cap-seg${i < left ? ` ${cls}` : ''}"></span>`;
  }
  return html;
}

function buildScoreChartSvg(leg, bot1Name, bot2Name, currentOrder) {
  const width = 490;
  const height = 108;
  const padL = 32;
  const padR = 12;
  const padT = 10;
  const padB = 20;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const isLeg1 = leg.leg === 1;
  const pts1 = [{ x: 0, y: 0 }];
  const pts2 = [{ x: 0, y: 0 }];
  let maxY = 20;

  for (const s of leg.steps) {
    const score1 = isLeg1 ? s.scoreAAfter : s.scoreBAfter;
    const score2 = isLeg1 ? s.scoreBAfter : s.scoreAAfter;
    pts1.push({ x: s.orderIndex, y: score1 });
    pts2.push({ x: s.orderIndex, y: score2 });
    if (score1 > maxY) maxY = score1;
    if (score2 > maxY) maxY = score2;
  }
  maxY = Math.ceil(maxY / 10) * 10;

  const sx = (x) => padL + (x / DUEL_RULES.ORDERS_PER_DUEL) * plotW;
  const sy = (y) => padT + plotH - (y / maxY) * plotH;
  const pathOf = (arr) => arr.map((p, i) => `${i === 0 ? 'M' : 'L'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  const curX = sx(currentOrder).toFixed(1);

  const curStep = leg.steps[currentOrder - 1];
  const curY1 = sy(isLeg1 ? curStep.scoreAAfter : curStep.scoreBAfter).toFixed(1);
  const curY2 = sy(isLeg1 ? curStep.scoreBAfter : curStep.scoreAAfter).toFixed(1);

  return `
    <svg class="chart-box" viewBox="0 0 ${width} ${height}" aria-label="Cumulative score trajectory">
      <line x1="${padL}" y1="${sy(0)}" x2="${width - padR}" y2="${sy(0)}" stroke="#23324d" stroke-width="1" />
      <line x1="${padL}" y1="${sy(maxY / 2)}" x2="${width - padR}" y2="${sy(maxY / 2)}" stroke="#1e2c44" stroke-dasharray="3 3" stroke-width="1" />
      <line x1="${padL}" y1="${sy(maxY)}" x2="${width - padR}" y2="${sy(maxY)}" stroke="#1e2c44" stroke-dasharray="3 3" stroke-width="1" />
      <text x="${padL - 5}" y="${sy(maxY) + 4}" fill="#64748b" font-size="10" text-anchor="end" font-family="monospace">${maxY}</text>
      <text x="${padL - 5}" y="${sy(maxY / 2) + 4}" fill="#64748b" font-size="10" text-anchor="end" font-family="monospace">${Math.round(maxY / 2)}</text>
      <text x="${padL - 5}" y="${sy(0) + 4}" fill="#64748b" font-size="10" text-anchor="end" font-family="monospace">0</text>
      <text x="${sx(1)}" y="${height - 4}" fill="#64748b" font-size="10" text-anchor="middle" font-family="monospace">#1</text>
      <text x="${sx(15)}" y="${height - 4}" fill="#64748b" font-size="10" text-anchor="middle" font-family="monospace">#15</text>
      <text x="${sx(30)}" y="${height - 4}" fill="#64748b" font-size="10" text-anchor="middle" font-family="monospace">#30</text>
      <line x1="${curX}" y1="${padT}" x2="${curX}" y2="${padT + plotH}" stroke="#ffffff" stroke-opacity="0.35" stroke-dasharray="2 2" stroke-width="1.2" />
      <path d="${pathOf(pts1)}" fill="none" stroke="#38bdf8" stroke-width="2.4" stroke-linejoin="round" />
      <path d="${pathOf(pts2)}" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-linejoin="round" />
      <circle cx="${curX}" cy="${curY1}" r="3.8" fill="#38bdf8" stroke="#0b101b" stroke-width="1.2" />
      <circle cx="${curX}" cy="${curY2}" r="3.8" fill="#f59e0b" stroke="#0b101b" stroke-width="1.2" />
      <text x="${padL + 6}" y="${padT + 10}" fill="#7dd3fc" font-size="10.5" font-weight="700" font-family="monospace">${esc(bot1Name)}</text>
      <text x="${padL + 90}" y="${padT + 10}" fill="#fcd34d" font-size="10.5" font-weight="700" font-family="monospace">${esc(bot2Name)}</text>
    </svg>`;
}

function fmtBid(bid, valid, invalidReason) {
  if (bid === null || bid === undefined) return 'PASS';
  if (!valid && invalidReason) return `${bid} (inv)`;
  return String(bid);
}

export function renderArenaScreen(state) {
  const log = state.duelLog;
  const leg = log.legs[state.legIndex];
  const step = leg.steps[state.stepIndex];
  const isLeg1 = leg.leg === 1;

  // Map bot1 (Cyan) and bot2 (Amber) regardless of seat swap
  const bot1Seat = isLeg1 ? 'A' : 'B';
  const bot2Seat = isLeg1 ? 'B' : 'A';
  const bot1ScoreLeg = isLeg1 ? step.scoreAAfter : step.scoreBAfter;
  const bot2ScoreLeg = isLeg1 ? step.scoreBAfter : step.scoreAAfter;
  const bot1Cap = isLeg1 ? step.capAAfter : step.capBAfter;
  const bot2Cap = isLeg1 ? step.capBAfter : step.capAAfter;
  const bot1Bid = isLeg1 ? step.bidA : step.bidB;
  const bot2Bid = isLeg1 ? step.bidB : step.bidA;
  const bot1Valid = isLeg1 ? step.validA : step.validB;
  const bot2Valid = isLeg1 ? step.validB : step.validA;
  const bot1Invalid = isLeg1 ? step.invalidReasonA : step.invalidReasonB;
  const bot2Invalid = isLeg1 ? step.invalidReasonB : step.invalidReasonA;
  const bot1Won = step.winnerSeat === bot1Seat;
  const bot2Won = step.winnerSeat === bot2Seat;
  const bot1OtherLeg = isLeg1 ? 0 : log.legs[0].finalScoreA;
  const bot2OtherLeg = isLeg1 ? 0 : log.legs[0].finalScoreB;

  const verdictCls =
    step.winnerSeat === null ? 'unfilled' : step.reasonCode === 'TIE_SEAT_A' ? 'tie' : '';

  const timelineHtml = leg.steps
    .map((s, idx) => {
      const cls = ['tl-tile'];
      if (s.winnerSeat === bot1Seat) cls.push('win-a');
      else if (s.winnerSeat === bot2Seat) cls.push('win-b');
      else cls.push('unfilled');
      if (idx > state.stepIndex) cls.push('future');
      if (idx === state.stepIndex) cls.push('current');
      if (s.reasonCode === 'TIE_SEAT_A') cls.push('tie-mark');
      return `<button class="${cls.join(' ')}" data-action="goto-step" data-step="${idx}" title="Order #${s.orderIndex}: ${esc(s.reason)}">${s.orderIndex}</button>`;
    })
    .join('');

  // Show a window of 7 orders ending at or around current step so it fits cleanly at 1280x800
  const startIdx = Math.max(0, Math.min(leg.steps.length - 7, state.stepIndex - 5));
  const windowSteps = leg.steps.slice(startIdx, startIdx + 7);
  const ledgerRows = windowSteps
    .map((s, offset) => {
      const idx = startIdx + offset;
      const isCur = idx === state.stepIndex;
      const wName =
        s.winnerSeat === null
          ? '<span class="num-muted">Nobody</span>'
          : s.winnerSeat === bot1Seat
            ? `<span class="num-a">${esc(log.botA.name)}</span>`
            : `<span class="num-b">${esc(log.botB.name)}</span>`;
      const profitStr = s.winnerSeat === null ? '<span class="num-muted">—</span>' : `<span class="num-pos">+${s.profit}</span>`;
      return `
        <tr class="clickable${isCur ? ' current-row' : ''}" data-action="goto-step" data-step="${idx}">
          <td><strong>#${s.orderIndex}</strong></td>
          <td>${s.size}u</td>
          <td>${s.cost}</td>
          <td>${s.ceiling}</td>
          <td>${esc(fmtBid(s.bidA, s.validA, s.invalidReasonA))}</td>
          <td>${esc(fmtBid(s.bidB, s.validB, s.invalidReasonB))}</td>
          <td>${wName}</td>
          <td>${profitStr}</td>
          <td>${s.capAAfter}/${s.capBAfter}</td>
          <td>${esc(s.reason)}</td>
        </tr>`;
    })
    .join('');

  return `
    <div class="control-bar">
      <div class="control-group">
        <span class="field-label">Bot 1</span>
        <select id="select-bot-a">${botOptionsHtml(state.botAId)}</select>
        <span class="field-label">vs</span>
        <select id="select-bot-b">${botOptionsHtml(state.botBId)}</select>
        <span class="field-label">Seed</span>
        <input id="input-seed" class="input-text input-seed" value="${esc(state.seed)}" />
        <button class="btn btn-primary btn-sm" data-action="apply-duel">Run</button>
      </div>

      <div class="control-group">
        <button class="btn btn-sm${state.legIndex === 0 ? ' btn-active' : ''}" data-action="set-leg" data-leg="0">Leg 1</button>
        <button class="btn btn-sm${state.legIndex === 1 ? ' btn-active' : ''}" data-action="set-leg" data-leg="1">Leg 2 (Swap)</button>
        <button class="btn btn-sm" data-action="step-back" title="Previous order">◀</button>
        <button class="btn btn-sm btn-emerald" data-action="toggle-play">${state.playing ? 'Pause' : 'Play'}</button>
        <button class="btn btn-sm" data-action="step-forward" title="Next order">▶</button>
        <button class="btn btn-sm" data-action="reset-duel" title="Reset to order 1">Reset</button>
      </div>

      <div class="id-badges">
        <div class="id-badge seed"><span class="k">SEED</span><span class="v">${esc(log.seed)}</span></div>
        <div class="id-badge hash"><span class="k">HASH</span><span class="v">#${esc(log.shortHash)}</span></div>
      </div>
    </div>

    <div class="arena-stage">
      <section class="card bot-card bot-a">
        <div class="bot-header">
          <div>
            <div class="bot-name">${esc(log.botA.name)}<span class="bot-ver">v${esc(log.botA.version)}</span></div>
          </div>
          <span class="seat-badge ${bot1Seat === 'A' ? 'seat-a' : 'seat-b'}">SEAT ${bot1Seat}${bot1Seat === 'A' ? ' · TIE PRIORITY' : ''}</span>
        </div>
        <div class="score-row">
          <div class="big-score">${bot1ScoreLeg}</div>
          <div class="score-sub">Leg ${leg.leg} Score<br />Total: <strong>${log.summary.botATotal}</strong>${!isLeg1 ? ` (L1: ${bot1OtherLeg})` : ''}</div>
        </div>
        <div class="cap-wrap">
          <div class="cap-meta"><span>CAPACITY LEFT</span><span>${bot1Cap} / ${DUEL_RULES.START_CAPACITY} u</span></div>
          <div class="cap-segments">${capacitySegments(bot1Cap, 'filled-a')}</div>
        </div>
        <div class="bid-box${bot1Won ? ' winner' : ''}">
          <span class="lbl">ORDER #${step.orderIndex} BID</span>
          <span class="val">${esc(fmtBid(bot1Bid, bot1Valid, bot1Invalid))}${bot1Won ? ` (+${step.profit})` : ''}</span>
        </div>
      </section>

      <section class="card order-card">
        <div class="order-head">
          <span class="order-badge">ORDER #${step.orderIndex} / ${DUEL_RULES.ORDERS_PER_DUEL} · LEG ${leg.leg}</span>
          <button class="btn btn-sm" data-action="open-replay">Inspect in Replay →</button>
        </div>
        <div class="order-metrics">
          <div class="metric-tile"><div class="mk">Size</div><div class="mv">${step.size}u</div></div>
          <div class="metric-tile"><div class="mk">Cost (3/u)</div><div class="mv">${step.cost}</div></div>
          <div class="metric-tile"><div class="mk">Ceiling</div><div class="mv">${step.ceiling}</div></div>
        </div>
        <div class="showdown">
          <div class="showdown-side">
            <div class="sn">SEAT A (${esc(leg.seatABotName)})</div>
            <div class="sb num-a">${esc(fmtBid(step.bidA, step.validA, step.invalidReasonA))}</div>
          </div>
          <div class="showdown-vs">VS</div>
          <div class="showdown-side">
            <div class="sn">SEAT B (${esc(leg.seatBBotName)})</div>
            <div class="sb num-b">${esc(fmtBid(step.bidB, step.validB, step.invalidReasonB))}</div>
          </div>
        </div>
        <div class="verdict-banner ${verdictCls}">${esc(step.reason)}</div>
      </section>

      <section class="card bot-card bot-b">
        <div class="bot-header">
          <div>
            <div class="bot-name">${esc(log.botB.name)}<span class="bot-ver">v${esc(log.botB.version)}</span></div>
          </div>
          <span class="seat-badge ${bot2Seat === 'A' ? 'seat-a' : 'seat-b'}">SEAT ${bot2Seat}${bot2Seat === 'A' ? ' · TIE PRIORITY' : ''}</span>
        </div>
        <div class="score-row">
          <div class="big-score">${bot2ScoreLeg}</div>
          <div class="score-sub">Leg ${leg.leg} Score<br />Total: <strong>${log.summary.botBTotal}</strong>${!isLeg1 ? ` (L1: ${bot2OtherLeg})` : ''}</div>
        </div>
        <div class="cap-wrap">
          <div class="cap-meta"><span>CAPACITY LEFT</span><span>${bot2Cap} / ${DUEL_RULES.START_CAPACITY} u</span></div>
          <div class="cap-segments">${capacitySegments(bot2Cap, 'filled-b')}</div>
        </div>
        <div class="bid-box${bot2Won ? ' winner' : ''}">
          <span class="lbl">ORDER #${step.orderIndex} BID</span>
          <span class="val">${esc(fmtBid(bot2Bid, bot2Valid, bot2Invalid))}${bot2Won ? ` (+${step.profit})` : ''}</span>
        </div>
      </section>
    </div>

    <div class="timeline-row">
      <section class="card">
        <h3 class="card-title">
          <span>30-Order Sequence · Leg ${leg.leg} (Click any order)</span>
          <span>2-Leg Match Total: <span class="num-a">${esc(log.botA.name)} ${log.summary.botATotal}</span> — <span class="num-b">${log.summary.botBTotal} ${esc(log.botB.name)}</span></span>
        </h3>
        <div class="timeline-grid">${timelineHtml}</div>
      </section>
      <section class="card">
        <h3 class="card-title">
          <span>Cumulative Score Trajectory · Leg ${leg.leg}</span>
          <span>Tie-breaks: ${leg.tieBreaks} · Unfilled: ${leg.ordersUnfilled}</span>
        </h3>
        ${buildScoreChartSvg(leg, log.botA.name, log.botB.name, step.orderIndex)}
      </section>
    </div>

    <section class="card">
      <h3 class="card-title">
        <span>Order Ledger (Leg ${leg.leg}: Seat A = ${esc(leg.seatABotName)}, Seat B = ${esc(leg.seatBBotName)})</span>
        <span>${log.summary.winnerId === 'draw' ? 'Result: Draw' : `2-Leg Leader: ${esc(log.summary.winnerName)} (+${log.summary.margin})`}</span>
      </h3>
      <table class="data-table">
        <thead>
          <tr>
            <th>Order</th>
            <th>Size</th>
            <th>Cost</th>
            <th>Ceil</th>
            <th>Seat A Bid</th>
            <th>Seat B Bid</th>
            <th>Winner</th>
            <th>Profit</th>
            <th>Cap Left A/B</th>
            <th>Outcome Reason</th>
          </tr>
        </thead>
        <tbody>${ledgerRows}</tbody>
      </table>
    </section>
  `;
}

export function renderReplayScreen(state) {
  const log = state.duelLog;
  const leg = log.legs[state.legIndex];
  const step = leg.steps[state.stepIndex];
  const otherLeg = log.legs[state.legIndex === 0 ? 1 : 0];
  const swapStep = otherLeg.steps[state.stepIndex];
  const whyCls =
    step.winnerSeat === null ? 'unfilled' : step.reasonCode === 'TIE_SEAT_A' ? 'tie' : '';

  const scrubberHtml = leg.steps
    .map((s, idx) => {
      const cls = ['tl-tile'];
      if (s.winnerSeat === 'A') cls.push('win-a');
      else if (s.winnerSeat === 'B') cls.push('win-b');
      else cls.push('unfilled');
      if (idx === state.stepIndex) cls.push('current');
      if (s.reasonCode === 'TIE_SEAT_A') cls.push('tie-mark');
      return `<button class="${cls.join(' ')}" data-action="goto-step" data-step="${idx}">${s.orderIndex}</button>`;
    })
    .join('');

  const ctxStart = Math.max(0, Math.min(leg.steps.length - 5, state.stepIndex - 2));
  const ctxRows = leg.steps
    .slice(ctxStart, ctxStart + 5)
    .map((s, i) => {
      const idx = ctxStart + i;
      const wName =
        s.winnerSeat === null
          ? 'Nobody'
          : s.winnerSeat === 'A'
            ? leg.seatABotName
            : leg.seatBBotName;
      return `
        <tr class="clickable${idx === state.stepIndex ? ' current-row' : ''}" data-action="goto-step" data-step="${idx}">
          <td><strong>#${s.orderIndex}</strong></td>
          <td>${s.size}u</td>
          <td>${s.cost}</td>
          <td>${s.ceiling}</td>
          <td class="num-a">${esc(fmtBid(s.bidA, s.validA, s.invalidReasonA))}</td>
          <td class="num-b">${esc(fmtBid(s.bidB, s.validB, s.invalidReasonB))}</td>
          <td>${esc(wName)}</td>
          <td>${s.winnerSeat ? `+${s.profit}` : '0'}</td>
          <td>${s.capAAfter}/${s.capBAfter}</td>
          <td>${esc(s.reason)}</td>
        </tr>`;
    })
    .join('');

  return `
    <div class="replay-hero-banner">
      <div class="replay-huge-item seed">
        <span class="rk">SEED</span>
        <span class="rv">${esc(log.seed)}</span>
      </div>
      <div class="replay-huge-item hash">
        <span class="rk">HASH</span>
        <span class="rv">#${esc(log.shortHash)}</span>
      </div>
      <div class="verified-pill">✓ DETERMINISTIC SHA-256</div>
    </div>

    <div class="control-bar">
      <div class="control-group">
        <span class="field-label">Bot 1</span>
        <select id="select-bot-a">${botOptionsHtml(state.botAId)}</select>
        <span class="field-label">vs</span>
        <select id="select-bot-b">${botOptionsHtml(state.botBId)}</select>
        <span class="field-label">Seed</span>
        <input id="input-seed" class="input-text input-seed" value="${esc(state.seed)}" />
        <button class="btn btn-primary btn-sm" data-action="apply-duel">Load from Seed</button>
      </div>
      <div class="control-group">
        <button class="btn btn-sm${state.legIndex === 0 ? ' btn-active' : ''}" data-action="set-leg" data-leg="0">Leg 1</button>
        <button class="btn btn-sm${state.legIndex === 1 ? ' btn-active' : ''}" data-action="set-leg" data-leg="1">Leg 2 (Swap)</button>
        <button class="btn btn-sm" data-action="step-back">◀ Prev</button>
        <button class="btn btn-sm" data-action="step-forward">Next ▶</button>
        <button class="btn btn-sm btn-amber" data-action="jump-tie">Jump to Tie</button>
        <button class="btn btn-sm" data-action="export-json">Export JSON</button>
      </div>
    </div>

    <div class="replay-main-grid">
      <section class="card">
        <h3 class="card-title">
          <span>Order #${step.orderIndex} / 30 Audit · Leg ${leg.leg}</span>
          <span>Rule: Lowest Valid Bid · Equal = Seat A Priority</span>
        </h3>
        <div class="replay-why-box ${whyCls}">
          WHY ${step.winnerSeat ? 'WON' : 'UNFILLED'}: ${esc(step.reason)}
        </div>
        <div class="replay-stats-row">
          <div class="replay-stat"><div class="k">Size / Cost</div><div class="v">${step.size}u / ${step.cost}</div></div>
          <div class="replay-stat"><div class="k">Ceiling</div><div class="v">${step.ceiling}</div></div>
          <div class="replay-stat"><div class="k">Seat A (${esc(leg.seatABotName)})</div><div class="v num-a">${esc(fmtBid(step.bidA, step.validA, step.invalidReasonA))}</div></div>
          <div class="replay-stat"><div class="k">Seat B (${esc(leg.seatBBotName)})</div><div class="v num-b">${esc(fmtBid(step.bidB, step.validB, step.invalidReasonB))}</div></div>
        </div>
        <div class="replay-stats-row">
          <div class="replay-stat"><div class="k">Cap A (Before→After)</div><div class="v" style="font-size:21px">${step.capABefore} → ${step.capAAfter}</div></div>
          <div class="replay-stat"><div class="k">Cap B (Before→After)</div><div class="v" style="font-size:21px">${step.capBBefore} → ${step.capBAfter}</div></div>
          <div class="replay-stat"><div class="k">Profit Earned</div><div class="v num-pos">${step.winnerSeat ? `+${step.profit}` : '0'}</div></div>
          <div class="replay-stat"><div class="k">Leg Score (A : B)</div><div class="v" style="font-size:21px">${step.scoreAAfter} : ${step.scoreBAfter}</div></div>
        </div>
      </section>

      <section class="card">
        <h3 class="card-title">
          <span>Seat-Swap Comparison · Same Order #${step.orderIndex}</span>
          <span>2-Leg Total: ${log.summary.botATotal} – ${log.summary.botBTotal}</span>
        </h3>
        <div class="swap-grid">
          <div class="swap-leg${leg.leg === 1 ? ' active' : ''}">
            <div class="title">Leg 1: ${esc(log.botA.name)} = Seat A</div>
            <div class="line">Bids: A ${esc(fmtBid(leg.leg === 1 ? step.bidA : swapStep.bidA, true))} / B ${esc(fmtBid(leg.leg === 1 ? step.bidB : swapStep.bidB, true))}</div>
            <div class="line">Winner: ${(leg.leg === 1 ? step.winnerSeat : swapStep.winnerSeat) ? esc((leg.leg === 1 ? step.winnerSeat : swapStep.winnerSeat) === 'A' ? log.botA.name : log.botB.name) : 'Nobody'}</div>
            <div class="line">Profit: +${leg.leg === 1 ? step.profit : swapStep.profit} pts</div>
            <div class="line" style="color:#94a3b8;font-size:11.5px;margin-top:4px">${esc(leg.leg === 1 ? step.reasonCode : swapStep.reasonCode)}</div>
          </div>
          <div class="swap-leg${leg.leg === 2 ? ' active' : ''}">
            <div class="title">Leg 2: ${esc(log.botB.name)} = Seat A</div>
            <div class="line">Bids: A ${esc(fmtBid(leg.leg === 2 ? step.bidA : swapStep.bidA, true))} / B ${esc(fmtBid(leg.leg === 2 ? step.bidB : swapStep.bidB, true))}</div>
            <div class="line">Winner: ${(leg.leg === 2 ? step.winnerSeat : swapStep.winnerSeat) ? esc((leg.leg === 2 ? step.winnerSeat : swapStep.winnerSeat) === 'A' ? log.botB.name : log.botA.name) : 'Nobody'}</div>
            <div class="line">Profit: +${leg.leg === 2 ? step.profit : swapStep.profit} pts</div>
            <div class="line" style="color:#94a3b8;font-size:11.5px;margin-top:4px">${esc(leg.leg === 2 ? step.reasonCode : swapStep.reasonCode)}</div>
          </div>
        </div>
        <div style="margin-top:12px;font-family:var(--font-mono);font-size:11px;color:var(--muted);word-break:break-all;">
          Full SHA-256: <span style="color:#cbd5e1">${esc(log.fullHash)}</span>
        </div>
      </section>
    </div>

    <section class="card">
      <h3 class="card-title"><span>Order Scrubber (Leg ${leg.leg})</span><span>Click any order to inspect</span></h3>
      <div class="timeline-grid">${scrubberHtml}</div>
    </section>

    <section class="card">
      <h3 class="card-title"><span>Surrounding Orders</span><span>${esc(log.botA.name)} ${log.summary.botATotal} vs ${log.summary.botBTotal} ${esc(log.botB.name)}</span></h3>
      <table class="data-table">
        <thead>
          <tr><th>Order</th><th>Size</th><th>Cost</th><th>Ceil</th><th>Seat A</th><th>Seat B</th><th>Winner</th><th>Profit</th><th>Cap A/B</th><th>Reason</th></tr>
        </thead>
        <tbody>${ctxRows}</tbody>
      </table>
    </section>
  `;
}

export function renderLeaderboardScreen(state) {
  const lb = state.leaderboard;
  const rowsHtml = lb.standings
    .map((r) => `
      <tr>
        <td><span class="lb-rank-badge${r.rank === 1 ? ' lb-rank-1' : ''}">${r.rank}</span></td>
        <td>
          <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(r.color)};margin-right:8px;"></span>
          ${esc(r.name)} <span style="font-size:12px;color:#94a3b8">v${esc(r.version)}</span>
        </td>
        <td>${r.played}</td>
        <td class="num-pos">${r.wins}</td>
        <td>${r.draws}</td>
        <td class="num-neg">${r.losses}</td>
        <td class="lb-pts">${r.points}</td>
        <td>${r.avgScore.toFixed(1)}</td>
        <td>${r.avgCapUsed.toFixed(1)} / 24</td>
      </tr>`)
    .join('');

  const botsOrder = lb.standings;
  const h2hHead = `<th>Bot \\ Opp</th>${botsOrder.map((b) => `<th>${esc(b.name)}</th>`).join('')}`;
  const h2hBody = botsOrder
    .map((rowBot) => {
      const cells = botsOrder
        .map((colBot) => {
          const cell = lb.h2h[rowBot.botId][colBot.botId];
          if (cell.self) return '<td class="h2h-self">—</td>';
          const cls = cell.wins > cell.losses ? 'h2h-win' : cell.wins < cell.losses ? 'h2h-loss' : 'h2h-draw';
          const diff = cell.scoreFor - cell.scoreAgainst;
          return `<td class="${cls}" data-action="open-h2h" data-a="${esc(rowBot.botId)}" data-b="${esc(colBot.botId)}" data-seed="${esc(cell.sampleSeed)}" title="Click to replay vs ${esc(colBot.name)}">${cell.wins}-${cell.draws}-${cell.losses}<br/><span style="font-size:10.5px">${diff >= 0 ? '+' : ''}${diff} pts</span></td>`;
        })
        .join('');
      return `<tr><th style="text-align:left;padding-left:10px">${esc(rowBot.name)}</th>${cells}</tr>`;
    })
    .join('');

  return `
    <div class="screen-header">
      <div>
        <h1 class="screen-title">Round-Robin Leaderboard</h1>
        <div class="screen-sub">${lb.standings.length} Bots · ${lb.seeds.length} Shared Seeds (${esc(lb.seeds.join(', '))}) · ${lb.totalDuels} Seat-Swapped Duels (${lb.totalLegs} Legs) · W=3, D=1, L=0</div>
      </div>
      <div class="row-actions">
        <button class="btn btn-primary btn-sm" data-action="refresh-leaderboard">Re-run Tournament</button>
      </div>
    </div>

    <section class="card" style="padding:8px 12px;">
      <table class="lb-table">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Bot</th>
            <th>Duels</th>
            <th>W</th>
            <th>D</th>
            <th>L</th>
            <th>Pts</th>
            <th>Avg Score</th>
            <th>Avg Cap / Leg</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </section>

    <section class="card">
      <h3 class="card-title">
        <span>Head-to-Head Matrix (W-D-L & Score Diff — click any cell to open in Replay)</span>
        <span>Every pair plays both seat orders per seed</span>
      </h3>
      <table class="h2h-table">
        <thead><tr>${h2hHead}</tr></thead>
        <tbody>${h2hBody}</tbody>
      </table>
    </section>
  `;
}

export function renderCompareScreen(state) {
  const cmp = state.comparison;
  const deltaSign = cmp.scoreDelta >= 0 ? '+' : '';
  const deltaCls = cmp.scoreDelta > 0 ? 'num-pos' : cmp.scoreDelta < 0 ? 'num-neg' : '';

  const oppCards = cmp.byOpponent
    .map((o) => {
      const s = o.delta >= 0 ? '+' : '';
      const cls = o.delta > 0 ? 'num-pos' : o.delta < 0 ? 'num-neg' : '';
      return `
        <div class="opp-card">
          <div>
            <div class="oname">vs ${esc(o.opponentName)}</div>
            <div class="oscores">${esc(cmp.botX.name)}: ${o.scoreX} · ${esc(cmp.botY.name)}: ${o.scoreY} · ${o.changedOrders} diff</div>
          </div>
          <div class="odelta ${cls}">${s}${o.delta}</div>
        </div>`;
    })
    .join('');

  const diffRows = cmp.changedOrders
    .slice(0, 8)
    .map((c) => {
      const ds = c.deltaProfit >= 0 ? '+' : '';
      const dc = c.deltaProfit > 0 ? 'num-pos' : c.deltaProfit < 0 ? 'num-neg' : '';
      return `
        <tr class="clickable" data-action="open-compare-order" data-y="${esc(cmp.botY.id)}" data-opp="${esc(c.opponentId)}" data-seed="${esc(c.seed)}" data-leg="${c.leg - 1}" data-step="${c.orderIndex - 1}">
          <td>${esc(c.seed)}</td>
          <td>${esc(c.opponentName)}</td>
          <td>L${c.leg} #${c.orderIndex}</td>
          <td>${c.size}u / ${c.ceiling}</td>
          <td>${c.xBid ?? 'pass'} ${c.xWon ? `(+${c.xProfit})` : ''}</td>
          <td>${c.yBid ?? 'pass'} ${c.yWon ? `(+${c.yProfit})` : ''}</td>
          <td class="${dc}">${ds}${c.deltaProfit}</td>
          <td>${esc(c.why)}</td>
        </tr>`;
    })
    .join('');

  return `
    <div class="screen-header">
      <div>
        <h1 class="screen-title">Version Comparison</h1>
        <div class="screen-sub">${esc(cmp.botX.name)} (X) vs ${esc(cmp.botY.name)} (Y) against same 3 opponents & ${cmp.seeds.length} seeds (${cmp.duelsPerVersion} duels each · ${cmp.totalOrdersCompared} orders)</div>
      </div>
      <div class="control-group">
        <span class="field-label">X</span>
        <select id="select-cmp-x">${botOptionsHtml(state.cmpXId)}</select>
        <span class="field-label">Y</span>
        <select id="select-cmp-y">${botOptionsHtml(state.cmpYId)}</select>
        <button class="btn btn-primary btn-sm" data-action="apply-compare">Compare</button>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-card">
        <span class="k">Total Score Delta (Y − X)</span>
        <span class="v ${deltaCls}">${deltaSign}${cmp.scoreDelta} pts</span>
        <span class="s">X: ${cmp.totalScoreX} pts · Y: ${cmp.totalScoreY} pts</span>
      </div>
      <div class="kpi-card">
        <span class="k">Duel Record (W-D-L)</span>
        <span class="v">${cmp.winsY}-${cmp.drawsY}-${cmp.lossesY}</span>
        <span class="s">vs X: ${cmp.winsX}-${cmp.drawsX}-${cmp.lossesX} (${cmp.duelsPerVersion} duels)</span>
      </div>
      <div class="kpi-card">
        <span class="k">Changed Orders</span>
        <span class="v num-a">${cmp.changedOrders.length}</span>
        <span class="s">of ${cmp.totalOrdersCompared} orders compared</span>
      </div>
    </div>

    <div class="opp-strip">${oppCards}</div>

    <div class="compare-bottom-grid">
      <section class="card">
        <h3 class="card-title">
          <span>Orders Where Result Changed (Top ${Math.min(8, cmp.changedOrders.length)} of ${cmp.changedOrders.length} by |Δ pts|)</span>
          <span>Click row to replay</span>
        </h3>
        <table class="data-table">
          <thead>
            <tr><th>Seed</th><th>Opp</th><th>Ord</th><th>Sz/Ceil</th><th>Version X</th><th>Version Y</th><th>Δ Pts</th><th>Change</th></tr>
          </thead>
          <tbody>${diffRows}</tbody>
        </table>
      </section>

      <aside class="dev-dock">
        <div>
          <h3 class="card-title" style="margin-bottom:6px">
            <span>Developer Interface & Log I/O</span>
            <button class="btn btn-sm" data-action="goto-developer">Full Page →</button>
          </h3>
          <pre class="code-snippet">// ${esc(BOT_INTERFACE.signature)}
export const myBot = {
  id: 'my-bot', name: 'MyBot', version: '1.0',
  decide(state) {
    // { orderSize, priceCeiling, orderCost,
    //   remainingCapacity, ordersRemaining, rng }
    const { orderSize, orderCost, priceCeiling } = state;
    if (state.remainingCapacity &lt; orderSize) return null;
    if (priceCeiling &lt;= orderCost) return null;
    return Math.min(priceCeiling, orderCost + 2);
  }
};</pre>
        </div>
        <div class="row-actions" style="justify-content:space-between">
          <button class="btn btn-emerald btn-sm" data-action="export-json">Export Duel JSON</button>
          <button class="btn btn-primary btn-sm" data-action="trigger-import-file">Import Duel JSON</button>
          <input id="quick-import-file" type="file" accept=".json,application/json" class="hidden" />
        </div>
        <div style="font-family:var(--font-mono);font-size:11px;color:#94a3b8;">
          Active log: <strong style="color:#38bdf8">${esc(state.duelLog.seed)}</strong> · <strong style="color:#34d399">#${esc(state.duelLog.shortHash)}</strong> · schema <code>botarena/duel-log/v1</code>
        </div>
      </aside>
    </div>
  `;
}

export function renderDeveloperScreen(state) {
  const jsonText = exportDuelLogJson(state.duelLog);
  const importRes = state.lastImportResult;
  const resultHtml = importRes
    ? `<div class="verify-result ${importRes.ok ? 'verify-ok' : 'verify-err'}">${
        importRes.ok
          ? `✓ VALID · Hash #${esc(importRes.log.shortHash)} verified · ${
              importRes.deterministicMatch === true
                ? 'Deterministic re-simulation exact match'
                : 'Schema & hash valid (custom bot not loaded locally)'
            }`
          : `✗ INVALID · ${esc(importRes.errors.join(' | '))}`
      }</div>`
    : '';

  const fieldsList = BOT_INTERFACE.visibleFields.map((f) => `<code>${esc(f)}</code>`).join(', ');

  return `
    <div class="screen-header">
      <div>
        <h1 class="screen-title">Developer Interface & Log JSON</h1>
        <div class="screen-sub">Pure offline bot contract (no eval / no network) · Canonical SHA-256 duel-log export & import</div>
      </div>
    </div>

    <div class="dev-grid">
      <section class="card" style="display:flex;flex-direction:column;gap:10px;">
        <h3 class="card-title"><span>1. Bot Interface Specification</span><span>${esc(BOT_INTERFACE.signature)}</span></h3>
        <div style="font-size:12px;color:#cbd5e1;line-height:1.5;">
          A bot is a deterministic JavaScript object with <code>id</code>, <code>name</code>, <code>version</code>, and <code>decide(state)</code>.
          Visible fields: ${fieldsList}.<br />
          ${esc(BOT_INTERFACE.returnContract)}
        </div>
        <pre class="code-snippet">export const myBot = {
  id: 'my-bot-v1',
  name: 'MyBot',
  version: '1.0',
  decide(state) {
    const { orderSize, priceCeiling, orderCost,
            remainingCapacity, ordersRemaining, seat } = state;
    if (remainingCapacity &lt; orderSize || priceCeiling &lt;= orderCost) {
      return null; // pass
    }
    const spread = priceCeiling - orderCost;
    let bid = orderCost + Math.round(spread * 0.42);
    if (seat === 'B' &amp;&amp; bid &gt; orderCost + 1) bid -= 1;
    return Math.min(priceCeiling, Math.max(orderCost + 1, bid));
  },
};</pre>

        <h3 class="card-title" style="margin-top:4px;"><span>2. CSP-Safe Custom Bot Builder</span><span>Adds live to all screens</span></h3>
        <div class="form-grid">
          <div class="form-field"><label>Bot Name</label><input id="cb-name" class="input-text" value="ShadowBidder" /></div>
          <div class="form-field"><label>Version</label><input id="cb-ver" class="input-text" value="1.0" /></div>
          <div class="form-field"><label>Bid Fraction (0.05 – 1.0)</label><input id="cb-frac" class="input-text" type="number" step="0.05" min="0.05" max="1" value="0.38" /></div>
          <div class="form-field"><label>Min Profit / Unit</label><input id="cb-minppu" class="input-text" type="number" step="0.2" min="0" max="10" value="1.8" /></div>
          <div class="form-field"><label>Scarcity Weight</label><input id="cb-scarcity" class="input-text" type="number" step="0.05" min="0" max="1.5" value="0.4" /></div>
          <div class="form-field"><label>Seat B Undercut (0–3)</label><input id="cb-undercut" class="input-text" type="number" step="1" min="0" max="3" value="1" /></div>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary" data-action="register-custom-bot">Register Bot Live</button>
          <span style="font-size:11.5px;color:#94a3b8;">Registered bots: ${getAllBots().length}</span>
        </div>
      </section>

      <section class="card" style="display:flex;flex-direction:column;gap:10px;">
        <h3 class="card-title">
          <span>3. Duel Log JSON Export & Import</span>
          <span>${esc(state.duelLog.seed)} · #${esc(state.duelLog.shortHash)}</span>
        </h3>
        <div class="row-actions">
          <button class="btn btn-emerald btn-sm" data-action="export-json">Download JSON File</button>
          <button class="btn btn-sm" data-action="copy-json">Copy JSON</button>
          <button class="btn btn-sm" data-action="load-current-into-import">Load Current Log</button>
        </div>
        <textarea id="dev-json-output" class="json-area" readonly>${esc(jsonText)}</textarea>
        <div class="form-field">
          <label>Import & Verify Duel Log JSON (paste JSON or choose a .json file)</label>
          <textarea id="dev-json-import" class="json-area" style="height:125px" placeholder='{"schema":"botarena/duel-log/v1",...}'>${esc(state.importDraft)}</textarea>
        </div>
        <div class="row-actions">
          <button class="btn btn-primary btn-sm" data-action="import-json">Import & Verify JSON</button>
          <input id="dev-import-file" type="file" accept=".json,application/json" />
        </div>
        ${resultHtml}
      </section>
    </div>
  `;
}
