// BotArena deterministic bot interface, built-in reference bots, and CSP-safe builder.

export const BOT_INTERFACE = Object.freeze({
  signature: 'bot.decide(state) => integer | null',
  visibleFields: [
    'orderIndex',
    'totalOrders',
    'ordersRemaining',
    'orderSize',
    'priceCeiling',
    'unitCost',
    'orderCost',
    'remainingCapacity',
    'seat',
    'leg',
    'seed',
    'history',
    'rng',
  ],
  returnContract: 'Return an integer strictly above orderCost and <= priceCeiling, or null to pass.',
});

function clampBid(value, orderCost, priceCeiling) {
  if (priceCeiling <= orderCost) return null;
  const rounded = Math.round(value);
  if (rounded <= orderCost) return orderCost + 1;
  if (rounded > priceCeiling) return priceCeiling;
  return rounded;
}

export function validateBotFunction(bot) {
  if (!bot || typeof bot !== 'object') {
    return { ok: false, error: 'Bot must be an object with id, name, and decide(state).' };
  }
  if (typeof bot.id !== 'string' || !bot.id.trim()) {
    return { ok: false, error: 'Bot must have a non-empty string id.' };
  }
  if (typeof bot.name !== 'string' || !bot.name.trim()) {
    return { ok: false, error: 'Bot must have a non-empty string name.' };
  }
  if (typeof bot.decide !== 'function') {
    return { ok: false, error: 'Bot must expose a decide(state) function.' };
  }
  return { ok: true, error: null };
}

export function createParametricBot(config) {
  const name = String(config.name ?? 'Custom Bot').trim() || 'Custom Bot';
  const version = String(config.version ?? '1.0').trim() || '1.0';
  const safeSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'custom';
  const id = String(config.id ?? `custom-${safeSlug}-${version.replace(/[^a-z0-9]+/gi, '')}`);
  const bidFraction = Math.min(1, Math.max(0.05, Number(config.bidFraction ?? 0.45)));
  const minProfitPerUnit = Math.max(0, Number(config.minProfitPerUnit ?? 1.5));
  const scarcityWeight = Math.min(1.5, Math.max(0, Number(config.scarcityWeight ?? 0.35)));
  const seatBUndercut = Math.max(0, Math.min(3, Math.round(Number(config.seatBUndercut ?? 0))));
  const endgameOrders = Math.max(1, Math.min(15, Math.round(Number(config.endgameOrders ?? 5))));
  const description = String(
    config.description ??
      `Custom parametric bot (frac ${bidFraction.toFixed(2)}, min ${minProfitPerUnit.toFixed(1)}/u, scarcity ${scarcityWeight.toFixed(2)}, B-${seatBUndercut})`
  );

  return {
    id,
    name,
    version,
    style: 'Custom',
    color: config.color ?? '#A78BFA',
    description,
    params: { bidFraction, minProfitPerUnit, scarcityWeight, seatBUndercut, endgameOrders },
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity, ordersRemaining, seat } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      const spread = priceCeiling - orderCost;
      const maxProfitPerUnit = spread / orderSize;
      const capRatio = remainingCapacity / 24;
      const orderRatio = ordersRemaining / 30;
      const scarcity = Math.max(0, Math.min(1, orderRatio - capRatio + 0.3));

      if (ordersRemaining > endgameOrders && maxProfitPerUnit < minProfitPerUnit) {
        return null;
      }

      const adjustedFraction = Math.min(
        0.95,
        Math.max(0.08, bidFraction + (scarcity - 0.3) * scarcityWeight)
      );
      let bid = orderCost + spread * adjustedFraction;
      if (seat === 'B' && seatBUndercut > 0) bid -= seatBUndercut;
      if (ordersRemaining <= endgameOrders && remainingCapacity >= orderSize) {
        bid = Math.min(bid, orderCost + Math.max(1, Math.round(spread * 0.28)));
      }
      return clampBid(bid, orderCost, priceCeiling);
    },
  };
}

export const BUILTIN_BOTS = [
  {
    id: 'sprint',
    name: 'Sprint',
    version: '1.0',
    style: 'Volume Hunter',
    color: '#34D399',
    description: 'Bids aggressively low to capture maximum order volume early and spend capacity quickly.',
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      const spread = priceCeiling - orderCost;
      if (spread <= 3) return orderCost + 1;
      const bid = orderCost + Math.max(1, Math.round(spread * 0.22));
      return clampBid(bid, orderCost, priceCeiling);
    },
  },
  {
    id: 'marge',
    name: 'Marge',
    version: '1.0',
    style: 'Margin Maximizer',
    color: '#F59E0B',
    description: 'Filters out low-margin orders and shades bids high for large profit per capacity unit.',
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity, ordersRemaining } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      const spread = priceCeiling - orderCost;
      const profitPerUnit = spread / orderSize;
      if (ordersRemaining > 4 && profitPerUnit < 2.2) return null;
      const bid = orderCost + Math.max(1, Math.round(spread * 0.72));
      return clampBid(bid, orderCost, priceCeiling);
    },
  },
  {
    id: 'taktik',
    name: 'Taktik',
    version: '1.0',
    style: 'Adaptive',
    color: '#38BDF8',
    description: 'Adapts bid shading and minimum yield to remaining capacity versus orders left.',
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity, ordersRemaining } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      const spread = priceCeiling - orderCost;
      const maxPpu = spread / orderSize;
      const scarcity = Math.max(0, Math.min(1, ordersRemaining / 30 - remainingCapacity / 24 + 0.35));
      if (ordersRemaining > 5 && maxPpu < 1.2 + scarcity * 1.4) return null;
      const fraction = 0.34 + scarcity * 0.28;
      return clampBid(orderCost + spread * fraction, orderCost, priceCeiling);
    },
  },
  {
    id: 'taktik-v2',
    name: 'Taktik v2',
    version: '2.0',
    style: 'Adaptive Pro',
    color: '#60A5FA',
    description: 'Upgraded Taktik: reserves capacity for high-margin orders, shades near ceiling when scarce, and clears late capacity.',
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity, ordersRemaining, seat } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      const spread = priceCeiling - orderCost;
      const maxPpu = spread / orderSize;
      const capPressure = Math.max(0, (ordersRemaining * 0.8 - remainingCapacity) / 20);

      // Reserve capacity for high profit-per-unit orders outside endgame
      const reserveFloor = ordersRemaining <= 5 ? 0.5 : 2.3 + Math.min(1.6, capPressure * 1.1);
      if (maxPpu < reserveFloor) return null;

      let targetFraction = 0.62 + Math.min(0.18, capPressure * 0.14);
      if (orderSize >= 4) targetFraction -= 0.04;
      if (ordersRemaining <= 5) targetFraction = 0.52;

      let bid = orderCost + Math.max(1, Math.round(spread * targetFraction));
      if (seat === 'B' && bid > orderCost + 1 && maxPpu >= 3.0) {
        bid -= 1;
      }
      return clampBid(bid, orderCost, priceCeiling);
    },
  },
  {
    id: 'zufall-fix',
    name: 'Zufall-fix',
    version: '1.0',
    style: 'Seeded Random',
    color: '#F43F5E',
    description: 'Deterministic pseudo-random bidder driven by seed, leg, order index, and seat.',
    decide(state) {
      const { orderSize, priceCeiling, orderCost, remainingCapacity, rng } = state;
      if (remainingCapacity < orderSize || priceCeiling <= orderCost) return null;
      if (rng() < 0.15) return null;
      const minBid = orderCost + 1;
      const span = priceCeiling - minBid + 1;
      return minBid + Math.floor(rng() * span);
    },
  },
];

const customBots = [];

export function getAllBots() {
  return [...BUILTIN_BOTS, ...customBots];
}

export function getBotById(id) {
  return getAllBots().find((b) => b.id === id) ?? null;
}

export function registerCustomBot(config) {
  const bot = typeof config.decide === 'function' ? config : createParametricBot(config);
  const check = validateBotFunction(bot);
  if (!check.ok) return { ok: false, bot: null, error: check.error };
  const existingIdx = customBots.findIndex((b) => b.id === bot.id);
  if (existingIdx >= 0) customBots[existingIdx] = bot;
  else customBots.push(bot);
  return { ok: true, bot, error: null };
}

export function getBotsMap() {
  const map = new Map();
  for (const bot of getAllBots()) map.set(bot.id, bot);
  return map;
}
