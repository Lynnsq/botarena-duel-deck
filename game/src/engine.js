// BotArena sealed-bid delivery order duel engine (deterministic, zero network).
import { computeDuelLogHash, DUEL_LOG_SCHEMA } from './duelLog.js';

export const DUEL_RULES = Object.freeze({
  ORDERS_PER_DUEL: 30,
  START_CAPACITY: 24,
  UNIT_COST: 3,
  ORDER_SIZE_MIN: 1,
  ORDER_SIZE_MAX: 5,
  CEILING_MIN: 8,
  CEILING_MAX: 28,
  TIE_BREAK_SEAT: 'A',
});

export function hashSeedString(input) {
  const text = String(input ?? 'BA-2026-07');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr) {
  let state = hashSeedString(seedStr) || 0x9e3779b9;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rng = createSeededRng(`orders::${seed}`);
  const orders = [];
  for (let i = 1; i <= DUEL_RULES.ORDERS_PER_DUEL; i++) {
    const sizeSpan = DUEL_RULES.ORDER_SIZE_MAX - DUEL_RULES.ORDER_SIZE_MIN + 1;
    const ceilSpan = DUEL_RULES.CEILING_MAX - DUEL_RULES.CEILING_MIN + 1;
    const size = DUEL_RULES.ORDER_SIZE_MIN + Math.floor(rng() * sizeSpan);
    const ceiling = DUEL_RULES.CEILING_MIN + Math.floor(rng() * ceilSpan);
    const cost = size * DUEL_RULES.UNIT_COST;
    const maxProfit = Math.max(0, ceiling - cost);
    orders.push({
      index: i,
      size,
      ceiling,
      cost,
      maxProfit,
      feasible: ceiling > cost,
    });
  }
  return orders;
}

export function validateBid(bid, order, remainingCapacity) {
  if (bid === null || bid === undefined) {
    return { valid: false, normalized: null, reason: 'pass' };
  }
  if (typeof bid !== 'number' || !Number.isInteger(bid)) {
    return { valid: false, normalized: bid, reason: 'non-integer bid' };
  }
  if (remainingCapacity < order.size) {
    return { valid: false, normalized: bid, reason: `insufficient capacity (${remainingCapacity} < ${order.size})` };
  }
  if (bid <= order.cost) {
    return { valid: false, normalized: bid, reason: `bid <= cost (${bid} <= ${order.cost})` };
  }
  if (bid > order.ceiling) {
    return { valid: false, normalized: bid, reason: `bid > ceiling (${bid} > ${order.ceiling})` };
  }
  return { valid: true, normalized: bid, reason: 'valid' };
}

export function resolveOrder(order, seatABot, seatBBot, capA, capB, rawBidA, rawBidB, scoreA, scoreB) {
  const checkA = validateBid(rawBidA, order, capA);
  const checkB = validateBid(rawBidB, order, capB);
  const validA = checkA.valid;
  const validB = checkB.valid;
  const bidA = checkA.normalized;
  const bidB = checkB.normalized;

  let winnerSeat = null;
  let winnerBotId = null;
  let winningBid = null;
  let profit = 0;
  let reasonCode = 'NO_VALID_BID';
  let reason = '';

  if (!validA && !validB) {
    if (!order.feasible) {
      reasonCode = 'UNBIDDABLE_CEILING';
      reason = `No valid bid (ceiling ${order.ceiling} <= cost ${order.cost})`;
    } else if (capA < order.size && capB < order.size) {
      reasonCode = 'BOTH_NO_CAPACITY';
      reason = `No valid bid (both lack ${order.size}u capacity)`;
    } else {
      reasonCode = 'BOTH_INVALID_OR_PASS';
      reason = `No valid bid (A: ${checkA.reason}; B: ${checkB.reason})`;
    }
  } else if (validA && !validB) {
    winnerSeat = 'A';
    winnerBotId = seatABot.id;
    winningBid = bidA;
    profit = bidA - order.cost;
    reasonCode = 'SOLE_VALID_A';
    reason = `Sole valid bid by ${seatABot.name} (${bidA}); B: ${checkB.reason}`;
  } else if (!validA && validB) {
    winnerSeat = 'B';
    winnerBotId = seatBBot.id;
    winningBid = bidB;
    profit = bidB - order.cost;
    reasonCode = 'SOLE_VALID_B';
    reason = `Sole valid bid by ${seatBBot.name} (${bidB}); A: ${checkA.reason}`;
  } else if (bidA < bidB) {
    winnerSeat = 'A';
    winnerBotId = seatABot.id;
    winningBid = bidA;
    profit = bidA - order.cost;
    reasonCode = 'LOWER_BID_A';
    reason = `Lower valid bid (${bidA} < ${bidB}): ${seatABot.name} earns +${profit}`;
  } else if (bidB < bidA) {
    winnerSeat = 'B';
    winnerBotId = seatBBot.id;
    winningBid = bidB;
    profit = bidB - order.cost;
    reasonCode = 'LOWER_BID_B';
    reason = `Lower valid bid (${bidB} < ${bidA}): ${seatBBot.name} earns +${profit}`;
  } else {
    winnerSeat = DUEL_RULES.TIE_BREAK_SEAT;
    winnerBotId = seatABot.id;
    winningBid = bidA;
    profit = bidA - order.cost;
    reasonCode = 'TIE_SEAT_A';
    reason = `Equal valid bid (${bidA} = ${bidB}) -> Seat A priority (${seatABot.name})`;
  }

  const capAAfter = winnerSeat === 'A' ? capA - order.size : capA;
  const capBAfter = winnerSeat === 'B' ? capB - order.size : capB;
  const scoreAAfter = winnerSeat === 'A' ? scoreA + profit : scoreA;
  const scoreBAfter = winnerSeat === 'B' ? scoreB + profit : scoreB;

  return {
    orderIndex: order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    maxProfit: order.maxProfit,
    feasible: order.feasible,
    capABefore: capA,
    capBBefore: capB,
    bidA,
    bidB,
    validA,
    validB,
    invalidReasonA: validA ? null : checkA.reason,
    invalidReasonB: validB ? null : checkB.reason,
    winnerSeat,
    winnerBotId,
    winningBid,
    profit,
    reasonCode,
    reason,
    capAAfter,
    capBAfter,
    scoreAAfter,
    scoreBAfter,
  };
}

function invokeBotSafe(bot, visibleState) {
  try {
    const out = bot.decide(visibleState);
    if (out === null || out === undefined) return null;
    if (typeof out === 'number' && Number.isFinite(out)) return out;
    return null;
  } catch {
    return null;
  }
}

export function runLeg(orders, seatABot, seatBBot, legNumber, seed) {
  let capA = DUEL_RULES.START_CAPACITY;
  let capB = DUEL_RULES.START_CAPACITY;
  let scoreA = 0;
  let scoreB = 0;
  const historyA = [];
  const historyB = [];
  const steps = [];
  let ordersWonA = 0;
  let ordersWonB = 0;
  let ordersUnfilled = 0;
  let tieBreaks = 0;

  for (let i = 0; i < orders.length; i++) {
    const order = orders[i];
    const ordersRemaining = orders.length - i;

    const stateA = {
      orderIndex: order.index,
      totalOrders: orders.length,
      ordersRemaining,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      unitCost: DUEL_RULES.UNIT_COST,
      orderCost: order.cost,
      remainingCapacity: capA,
      seat: 'A',
      leg: legNumber,
      seed,
      history: historyA.slice(),
      rng: createSeededRng(`bot::${seed}::L${legNumber}::O${order.index}::A::${seatABot.id}`),
    };
    const stateB = {
      orderIndex: order.index,
      totalOrders: orders.length,
      ordersRemaining,
      orderSize: order.size,
      priceCeiling: order.ceiling,
      unitCost: DUEL_RULES.UNIT_COST,
      orderCost: order.cost,
      remainingCapacity: capB,
      seat: 'B',
      leg: legNumber,
      seed,
      history: historyB.slice(),
      rng: createSeededRng(`bot::${seed}::L${legNumber}::O${order.index}::B::${seatBBot.id}`),
    };

    const rawBidA = invokeBotSafe(seatABot, stateA);
    const rawBidB = invokeBotSafe(seatBBot, stateB);
    const step = resolveOrder(order, seatABot, seatBBot, capA, capB, rawBidA, rawBidB, scoreA, scoreB);

    capA = step.capAAfter;
    capB = step.capBAfter;
    scoreA = step.scoreAAfter;
    scoreB = step.scoreBAfter;

    if (step.winnerSeat === 'A') ordersWonA++;
    else if (step.winnerSeat === 'B') ordersWonB++;
    else ordersUnfilled++;
    if (step.reasonCode === 'TIE_SEAT_A') tieBreaks++;

    historyA.push({
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      myBid: step.bidA,
      won: step.winnerSeat === 'A',
      profit: step.winnerSeat === 'A' ? step.profit : 0,
      remainingCapacity: capA,
    });
    historyB.push({
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      myBid: step.bidB,
      won: step.winnerSeat === 'B',
      profit: step.winnerSeat === 'B' ? step.profit : 0,
      remainingCapacity: capB,
    });

    steps.push(step);
  }

  return {
    leg: legNumber,
    seatABotId: seatABot.id,
    seatBBotId: seatBBot.id,
    seatABotName: seatABot.name,
    seatBBotName: seatBBot.name,
    startCapacity: DUEL_RULES.START_CAPACITY,
    finalScoreA: scoreA,
    finalScoreB: scoreB,
    finalCapA: capA,
    finalCapB: capB,
    capacityUsedA: DUEL_RULES.START_CAPACITY - capA,
    capacityUsedB: DUEL_RULES.START_CAPACITY - capB,
    ordersWonA,
    ordersWonB,
    ordersUnfilled,
    tieBreaks,
    steps,
  };
}

export function runDuel(bot1, bot2, seedInput) {
  const seed = String(seedInput ?? 'BA-2026-07').trim() || 'BA-2026-07';
  const orders = generateOrders(seed);
  const leg1 = runLeg(orders, bot1, bot2, 1, seed);
  const leg2 = runLeg(orders, bot2, bot1, 2, seed);

  const bot1Total = leg1.finalScoreA + leg2.finalScoreB;
  const bot2Total = leg1.finalScoreB + leg2.finalScoreA;
  const bot1CapUsed = leg1.capacityUsedA + leg2.capacityUsedB;
  const bot2CapUsed = leg1.capacityUsedB + leg2.capacityUsedA;
  const bot1OrdersWon = leg1.ordersWonA + leg2.ordersWonB;
  const bot2OrdersWon = leg1.ordersWonB + leg2.ordersWonA;

  let winnerId = 'draw';
  let winnerName = 'Draw';
  if (bot1Total > bot2Total) {
    winnerId = bot1.id;
    winnerName = bot1.name;
  } else if (bot2Total > bot1Total) {
    winnerId = bot2.id;
    winnerName = bot2.name;
  }

  const baseLog = {
    schema: DUEL_LOG_SCHEMA,
    seed,
    rules: { ...DUEL_RULES },
    botA: { id: bot1.id, name: bot1.name, version: bot1.version ?? '1.0' },
    botB: { id: bot2.id, name: bot2.name, version: bot2.version ?? '1.0' },
    orders,
    legs: [leg1, leg2],
    summary: {
      botATotal: bot1Total,
      botBTotal: bot2Total,
      botALeg1: leg1.finalScoreA,
      botALeg2: leg2.finalScoreB,
      botBLeg1: leg1.finalScoreB,
      botBLeg2: leg2.finalScoreA,
      botACapUsed: bot1CapUsed,
      botBCapUsed: bot2CapUsed,
      botAOrdersWon: bot1OrdersWon,
      botBOrdersWon: bot2OrdersWon,
      unfilledOrders: leg1.ordersUnfilled + leg2.ordersUnfilled,
      tieBreaks: leg1.tieBreaks + leg2.tieBreaks,
      winnerId,
      winnerName,
      margin: Math.abs(bot1Total - bot2Total),
    },
  };

  const { fullHash, shortHash } = computeDuelLogHash(baseLog);
  return {
    ...baseLog,
    fullHash,
    shortHash,
  };
}
