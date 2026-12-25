# botarena-duel-deck

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Lynnsq/botarena-duel-deck/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/Lynnsq/botarena-duel-deck/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena · Duel Deck** is a zero-dependency, offline browser app where autonomous bot strategies compete in deterministic, replayable sealed-bid delivery order duels. It runs entirely from static ES modules under `game/` with **no build step** and **no network requests**.

## Sealed-Bid Delivery Order Rules

- Exactly **30 delivery orders** per leg (`ORDERS_PER_DUEL = 30`).
- Each order needs **1 to 5** capacity units and has a price ceiling of **8 to 28** points.
- Each bot starts each leg with **24 capacity units** (`START_CAPACITY = 24`).
- Unit cost is **3 points per capacity unit** (`orderCost = size * 3`).
- On every order, both bots see the order size, price ceiling, and their own remaining capacity (never the opponent's current bid).
- A bid is **valid** only if:
  1. It is an integer
  2. It is strictly above cost (`bid > size * 3`)
  3. It is not above the price ceiling (`bid <= priceCeiling`)
  4. The bot has enough capacity left (`remainingCapacity >= size`)
- **Lowest valid bid wins**. Equal valid bids break in favor of **fixed Seat A priority** (`TIE_BREAK_SEAT = 'A'`). Orders with no valid bid go to nobody.
- The winner spends `size` capacity and earns `winningBid - size * 3` points.
- Every 30-order sequence is played twice with **seats swapped** (both bots reset to 24 capacity in Leg 2). Higher combined score wins; equal totals are a draw.

## Built-in Deterministic Bots

1. **Sprint (v1.0)** — Volume hunter; bids aggressively low to capture order volume early.
2. **Marge (v1.0)** — Margin maximizer; skips low-yield orders early and shades bids high.
3. **Taktik (v1.0)** — Adaptive strategist; adjusts bid shading and minimum yield to remaining capacity vs orders left.
4. **Taktik v2 (v2.0)** — Upgraded adaptive strategist; prices capacity shadow cost, undercuts by 1 on Seat B ties, and clears leftover capacity in the endgame.
5. **Zufall-fix (v1.0)** — Seeded pseudo-random bidder driven deterministically by `state.rng()`.

## How to Open the App

Serve `game/` from any static HTTP server (Chrome requires HTTP for ES modules):

```bash
node serve.ts
# Open http://127.0.0.1:8080
```

You can also open a specific screenshot scene via query parameters:

- `http://127.0.0.1:8080/?shot=arena&seed=BA-2026-07&step=14`
- `http://127.0.0.1:8080/?shot=replay&seed=BA-2026-07&step=14`
- `http://127.0.0.1:8080/?shot=leaderboard&seed=BA-2026-07`
- `http://127.0.0.1:8080/?shot=compare&seed=BA-2026-07`

## Bot Interface & Adding a Bot

A bot is a JavaScript object exposing `id`, `name`, `version`, and `decide(state)`:

```js
export const myBot = {
  id: 'my-bot-v1',
  name: 'MyBot',
  version: '1.0',
  decide(state) {
    // Visible state fields:
    //   orderIndex, totalOrders, ordersRemaining, orderSize, priceCeiling,
    //   unitCost, orderCost, remainingCapacity, seat, leg, seed, history, rng
    if (state.remainingCapacity < state.orderSize) return null;
    if (state.priceCeiling <= state.orderCost) return null;
    const spread = state.priceCeiling - state.orderCost;
    return Math.min(state.priceCeiling, state.orderCost + Math.max(1, Math.round(spread * 0.45)));
  },
};
```

Return an **integer** strictly above `orderCost` and at most `priceCeiling`, or `null` to pass.

To add a bot permanently, append it to `BUILTIN_BOTS` in `game/src/bots.js`. To experiment immediately without editing files or using `eval`, use the **CSP-Safe Custom Bot Builder** on the **5. Developer** tab.

## Determinism & Duel Log JSON

- PRNG: FNV-1a string hash + Mulberry32 seeded from the duel seed.
- Hashing: Pure-JS synchronous SHA-256 over canonical JSON (`game/src/duelLog.js`, schema `botarena/duel-log/v1`).
- Short hash: First 8 hex characters displayed on both Arena and Replay screens.
- Import verifies schema, rules invariants, SHA-256 hash integrity, and deterministic re-simulation.

## Generating the Dossier (`main.ts`)

Requires Node 22 (standard library only):

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` to `out/` and writes `out/dossier.json` using the vendored `vendor/makefun-game.ts` library unchanged.

## License

MIT — see [LICENSE](./LICENSE). No third-party runtime libraries or external fonts/scripts are used.

---

<sub>Entered on [make.fun](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
