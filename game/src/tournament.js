// Round-robin leaderboard and two-version bot comparison engine.
import { runDuel } from './engine.js';

export const LEAGUE_POINTS = Object.freeze({
  WIN: 3,
  DRAW: 1,
  LOSS: 0,
});

export const DEFAULT_TOURNAMENT_SEEDS = ['BA-2026-07', 'BA-2026-19', 'BA-2026-42'];
export const DEFAULT_COMPARE_SEEDS = ['BA-2026-07', 'BA-2026-19', 'BA-2026-42'];

export function runRoundRobinLeaderboard(bots, seeds = DEFAULT_TOURNAMENT_SEEDS) {
  const seedList = Array.isArray(seeds) && seeds.length > 0 ? seeds : DEFAULT_TOURNAMENT_SEEDS;
  const stats = new Map();
  const h2h = {};
  const duels = [];

  for (const bot of bots) {
    stats.set(bot.id, {
      botId: bot.id,
      name: bot.name,
      version: bot.version ?? '1.0',
      style: bot.style ?? 'Bot',
      color: bot.color ?? '#38BDF8',
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      points: 0,
      totalScore: 0,
      totalCapUsed: 0,
      ordersWon: 0,
      avgScore: 0,
      avgCapUsed: 0,
    });
    h2h[bot.id] = {};
    for (const opp of bots) {
      h2h[bot.id][opp.id] =
        bot.id === opp.id
          ? { self: true }
          : { self: false, wins: 0, draws: 0, losses: 0, scoreFor: 0, scoreAgainst: 0, sampleSeed: seedList[0], sampleHash: '' };
    }
  }

  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      const a = bots[i];
      const b = bots[j];
      for (const seed of seedList) {
        // Each runDuel executes both seat orders (Leg 1: a=A,b=B; Leg 2: b=A,a=B)
        const log = runDuel(a, b, seed);
        duels.push(log);

        const stA = stats.get(a.id);
        const stB = stats.get(b.id);
        const sA = log.summary.botATotal;
        const sB = log.summary.botBTotal;

        stA.played++;
        stB.played++;
        stA.totalScore += sA;
        stB.totalScore += sB;
        stA.totalCapUsed += log.summary.botACapUsed;
        stB.totalCapUsed += log.summary.botBCapUsed;
        stA.ordersWon += log.summary.botAOrdersWon;
        stB.ordersWon += log.summary.botBOrdersWon;

        const cellAB = h2h[a.id][b.id];
        const cellBA = h2h[b.id][a.id];
        cellAB.scoreFor += sA;
        cellAB.scoreAgainst += sB;
        cellBA.scoreFor += sB;
        cellBA.scoreAgainst += sA;
        if (!cellAB.sampleHash) {
          cellAB.sampleSeed = seed;
          cellAB.sampleHash = log.shortHash;
          cellBA.sampleSeed = seed;
          cellBA.sampleHash = log.shortHash;
        }

        if (sA > sB) {
          stA.wins++;
          stA.points += LEAGUE_POINTS.WIN;
          stB.losses++;
          cellAB.wins++;
          cellBA.losses++;
        } else if (sB > sA) {
          stB.wins++;
          stB.points += LEAGUE_POINTS.WIN;
          stA.losses++;
          cellBA.wins++;
          cellAB.losses++;
        } else {
          stA.draws++;
          stB.draws++;
          stA.points += LEAGUE_POINTS.DRAW;
          stB.points += LEAGUE_POINTS.DRAW;
          cellAB.draws++;
          cellBA.draws++;
        }
      }
    }
  }

  const standings = [...stats.values()].map((row) => ({
    ...row,
    avgScore: row.played > 0 ? row.totalScore / row.played : 0,
    avgCapUsed: row.played > 0 ? row.totalCapUsed / (row.played * 2) : 0,
    winRate: row.played > 0 ? (row.wins / row.played) * 100 : 0,
  }));

  standings.sort((x, y) => {
    if (y.points !== x.points) return y.points - x.points;
    if (y.avgScore !== x.avgScore) return y.avgScore - x.avgScore;
    if (y.wins !== x.wins) return y.wins - x.wins;
    return x.name.localeCompare(y.name);
  });

  standings.forEach((row, idx) => {
    row.rank = idx + 1;
  });

  return {
    seeds: seedList,
    totalDuels: duels.length,
    totalLegs: duels.length * 2,
    standings,
    h2h,
    duels,
  };
}

function outcomeForSubject(step, subjectSeat) {
  const isWinner = step.winnerSeat === subjectSeat;
  const bid = subjectSeat === 'A' ? step.bidA : step.bidB;
  const oppBid = subjectSeat === 'A' ? step.bidB : step.bidA;
  const profit = isWinner ? step.profit : 0;
  return { isWinner, bid, oppBid, profit, reasonCode: step.reasonCode };
}

export function compareBotVersions(botX, botY, opponents, seeds = DEFAULT_COMPARE_SEEDS) {
  const oppList = opponents.slice(0, 3);
  const seedList = Array.isArray(seeds) && seeds.length > 0 ? seeds : DEFAULT_COMPARE_SEEDS;

  let totalScoreX = 0;
  let totalScoreY = 0;
  let winsX = 0;
  let drawsX = 0;
  let lossesX = 0;
  let winsY = 0;
  let drawsY = 0;
  let lossesY = 0;
  let totalOrdersCompared = 0;

  const byOpponent = [];
  const changedOrders = [];

  for (const opp of oppList) {
    let oppScoreX = 0;
    let oppScoreY = 0;
    let oppWinsX = 0;
    let oppWinsY = 0;
    let oppChanged = 0;

    for (const seed of seedList) {
      const logX = runDuel(botX, opp, seed);
      const logY = runDuel(botY, opp, seed);

      const sX = logX.summary.botATotal;
      const sY = logY.summary.botATotal;
      totalScoreX += sX;
      totalScoreY += sY;
      oppScoreX += sX;
      oppScoreY += sY;

      if (sX > logX.summary.botBTotal) { winsX++; oppWinsX++; }
      else if (sX < logX.summary.botBTotal) lossesX++;
      else drawsX++;

      if (sY > logY.summary.botBTotal) { winsY++; oppWinsY++; }
      else if (sY < logY.summary.botBTotal) lossesY++;
      else drawsY++;

      // Compare every order in both legs
      for (let legIdx = 0; legIdx < 2; legIdx++) {
        const legX = logX.legs[legIdx];
        const legY = logY.legs[legIdx];
        const subjectSeat = legIdx === 0 ? 'A' : 'B';

        for (let oi = 0; oi < legX.steps.length; oi++) {
          totalOrdersCompared++;
          const stX = legX.steps[oi];
          const stY = legY.steps[oi];
          const outX = outcomeForSubject(stX, subjectSeat);
          const outY = outcomeForSubject(stY, subjectSeat);

          const resultChanged = outX.isWinner !== outY.isWinner || outX.profit !== outY.profit;
          if (!resultChanged) continue;

          oppChanged++;
          const deltaProfit = outY.profit - outX.profit;
          let why = '';
          if (!outX.isWinner && outY.isWinner) {
            why = `${botY.name} won (${outY.bid ?? 'pass'} vs ${outY.oppBid ?? 'pass'})`;
          } else if (outX.isWinner && !outY.isWinner) {
            why = `${botY.name} ceded (${outY.bid ?? 'pass'} vs ${outX.bid ?? 'pass'})`;
          } else {
            why = `Bid shifted ${outX.bid} -> ${outY.bid} (${deltaProfit >= 0 ? '+' : ''}${deltaProfit} pts)`;
          }

          changedOrders.push({
            seed,
            opponentId: opp.id,
            opponentName: opp.name,
            leg: legIdx + 1,
            orderIndex: stX.orderIndex,
            size: stX.size,
            cost: stX.cost,
            ceiling: stX.ceiling,
            xBid: outX.bid,
            xWon: outX.isWinner,
            xProfit: outX.profit,
            yBid: outY.bid,
            yWon: outY.isWinner,
            yProfit: outY.profit,
            oppBidY: outY.oppBid,
            deltaProfit,
            why,
            logHashY: logY.shortHash,
          });
        }
      }
    }

    byOpponent.push({
      opponentId: opp.id,
      opponentName: opp.name,
      color: opp.color ?? '#94A3B8',
      scoreX: oppScoreX,
      scoreY: oppScoreY,
      delta: oppScoreY - oppScoreX,
      winsX: oppWinsX,
      winsY: oppWinsY,
      duels: seedList.length,
      changedOrders: oppChanged,
    });
  }

  changedOrders.sort((a, b) => {
    const d = Math.abs(b.deltaProfit) - Math.abs(a.deltaProfit);
    if (d !== 0) return d;
    if (a.seed !== b.seed) return a.seed.localeCompare(b.seed);
    if (a.opponentName !== b.opponentName) return a.opponentName.localeCompare(b.opponentName);
    if (a.leg !== b.leg) return a.leg - b.leg;
    return a.orderIndex - b.orderIndex;
  });

  return {
    botX: { id: botX.id, name: botX.name, version: botX.version ?? '1.0' },
    botY: { id: botY.id, name: botY.name, version: botY.version ?? '1.0' },
    opponents: oppList.map((o) => ({ id: o.id, name: o.name, version: o.version ?? '1.0' })),
    seeds: seedList,
    duelsPerVersion: oppList.length * seedList.length,
    totalOrdersCompared,
    totalScoreX,
    totalScoreY,
    scoreDelta: totalScoreY - totalScoreX,
    winsX,
    drawsX,
    lossesX,
    winsY,
    drawsY,
    lossesY,
    byOpponent,
    changedOrders,
  };
}
