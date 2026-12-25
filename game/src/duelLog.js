// Canonical duel-log serialization, pure-JS SHA-256 hashing, and JSON export/import.
import { DUEL_RULES, runDuel } from './engine.js';

export const DUEL_LOG_SCHEMA = 'botarena/duel-log/v1';

export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`)
      .join(',')}}`;
  }
  return 'null';
}

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr(x, n) {
  return (x >>> n) | (x << (32 - n));
}

function utf8Bytes(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c < 0x80) {
      bytes.push(c);
    } else if (c < 0x800) {
      bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    } else if (c < 0xd800 || c >= 0xe000) {
      bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    } else {
      i++;
      c = 0x10000 + (((c & 0x3ff) << 10) | (str.charCodeAt(i) & 0x3ff));
      bytes.push(
        0xf0 | (c >> 18),
        0x80 | ((c >> 12) & 0x3f),
        0x80 | ((c >> 6) & 0x3f),
        0x80 | (c & 0x3f)
      );
    }
  }
  return bytes;
}

export function sha256Hex(input) {
  const msg = utf8Bytes(String(input));
  const bitLen = msg.length * 8;
  msg.push(0x80);
  while (msg.length % 64 !== 56) msg.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  msg.push(
    (hi >>> 24) & 0xff, (hi >>> 16) & 0xff, (hi >>> 8) & 0xff, hi & 0xff,
    (lo >>> 24) & 0xff, (lo >>> 16) & 0xff, (lo >>> 8) & 0xff, lo & 0xff
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Array(64);
  for (let offset = 0; offset < msg.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((msg[j] << 24) | (msg[j + 1] << 16) | (msg[j + 2] << 8) | msg[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

export function computeDuelLogHash(log) {
  const payload = {
    schema: log.schema ?? DUEL_LOG_SCHEMA,
    seed: log.seed,
    rules: log.rules,
    botA: log.botA,
    botB: log.botB,
    orders: log.orders,
    legs: log.legs,
    summary: log.summary,
  };
  const fullHash = sha256Hex(canonicalJson(payload));
  return { fullHash, shortHash: fullHash.slice(0, 8) };
}

export function exportDuelLogJson(log) {
  const { fullHash, shortHash } = computeDuelLogHash(log);
  const exported = {
    schema: DUEL_LOG_SCHEMA,
    seed: log.seed,
    shortHash,
    fullHash,
    rules: log.rules,
    botA: log.botA,
    botB: log.botB,
    orders: log.orders,
    legs: log.legs,
    summary: log.summary,
  };
  return JSON.stringify(exported, null, 2);
}

export function importDuelLogJson(jsonText, botsById) {
  const errors = [];
  let parsed;
  try {
    parsed = JSON.parse(String(jsonText ?? ''));
  } catch (err) {
    return {
      ok: false,
      log: null,
      hashVerified: false,
      deterministicMatch: null,
      errors: [`Invalid JSON: ${err.message}`],
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, log: null, hashVerified: false, deterministicMatch: null, errors: ['Root must be a JSON object.'] };
  }
  if (parsed.schema !== DUEL_LOG_SCHEMA) {
    errors.push(`Unexpected schema "${parsed.schema}" (expected "${DUEL_LOG_SCHEMA}").`);
  }
  if (!parsed.seed || typeof parsed.seed !== 'string') {
    errors.push('Missing or invalid seed.');
  }
  if (!Array.isArray(parsed.orders) || parsed.orders.length !== DUEL_RULES.ORDERS_PER_DUEL) {
    errors.push(`Expected exactly ${DUEL_RULES.ORDERS_PER_DUEL} orders.`);
  }
  if (!Array.isArray(parsed.legs) || parsed.legs.length !== 2) {
    errors.push('Expected exactly 2 legs (seat-swapped duel).');
  }

  if (errors.length > 0) {
    return { ok: false, log: null, hashVerified: false, deterministicMatch: null, errors };
  }

  // Validate per-leg rules invariants
  for (const leg of parsed.legs) {
    if (!Array.isArray(leg.steps) || leg.steps.length !== DUEL_RULES.ORDERS_PER_DUEL) {
      errors.push(`Leg ${leg.leg}: expected ${DUEL_RULES.ORDERS_PER_DUEL} steps.`);
      continue;
    }
    let capA = DUEL_RULES.START_CAPACITY;
    let capB = DUEL_RULES.START_CAPACITY;
    for (const s of leg.steps) {
      if (s.capABefore !== capA || s.capBBefore !== capB) {
        errors.push(`Leg ${leg.leg} Order #${s.orderIndex}: capacity mismatch.`);
      }
      if (s.winnerSeat === 'A') {
        if (s.winningBid <= s.cost || s.winningBid > s.ceiling || capA < s.size) {
          errors.push(`Leg ${leg.leg} Order #${s.orderIndex}: invalid winning bid by Seat A.`);
        }
        capA -= s.size;
      } else if (s.winnerSeat === 'B') {
        if (s.winningBid <= s.cost || s.winningBid > s.ceiling || capB < s.size) {
          errors.push(`Leg ${leg.leg} Order #${s.orderIndex}: invalid winning bid by Seat B.`);
        }
        capB -= s.size;
      }
    }
  }

  const { fullHash, shortHash } = computeDuelLogHash(parsed);
  const hashVerified =
    (typeof parsed.fullHash === 'string' && parsed.fullHash === fullHash) ||
    (!parsed.fullHash && typeof parsed.shortHash === 'string' && parsed.shortHash === shortHash);

  if (parsed.fullHash && parsed.fullHash !== fullHash) {
    errors.push(`Hash mismatch: expected ${fullHash.slice(0, 8)}, got ${String(parsed.fullHash).slice(0, 8)}.`);
  } else if (!parsed.fullHash && parsed.shortHash && parsed.shortHash !== shortHash) {
    errors.push(`Short hash mismatch: expected ${shortHash}, got ${parsed.shortHash}.`);
  }

  let deterministicMatch = null;
  if (botsById && parsed.botA?.id && parsed.botB?.id) {
    const botA = botsById.get ? botsById.get(parsed.botA.id) : botsById[parsed.botA.id];
    const botB = botsById.get ? botsById.get(parsed.botB.id) : botsById[parsed.botB.id];
    if (botA && botB) {
      const rerun = runDuel(botA, botB, parsed.seed);
      deterministicMatch = rerun.fullHash === fullHash;
      if (!deterministicMatch) {
        errors.push(`Re-simulation hash (${rerun.shortHash}) differs from imported log (${shortHash}).`);
      }
    }
  }

  return {
    ok: errors.length === 0,
    log: { ...parsed, fullHash, shortHash },
    hashVerified,
    deterministicMatch,
    errors,
  };
}
