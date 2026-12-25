// Deterministic URL query parser for BotArena screenshot scenes (?shot=arena|replay|leaderboard|compare).
export const VALID_SHOTS = ['arena', 'replay', 'leaderboard', 'compare', 'developer'];

export function parseShotParams(searchString) {
  const params = new URLSearchParams(searchString ?? '');
  const shot = params.get('shot');
  const seed = params.get('seed');
  const stepRaw = params.get('step');
  const legRaw = params.get('leg');
  const botA = params.get('a');
  const botB = params.get('b');

  const tab = shot && VALID_SHOTS.includes(shot) ? shot : 'arena';
  const parsedStep = stepRaw !== null ? Number(stepRaw) : null;
  const parsedLeg = legRaw !== null ? Number(legRaw) : null;

  return {
    tab,
    seed: seed && seed.trim() ? seed.trim() : null,
    stepIndex:
      Number.isInteger(parsedStep) && parsedStep >= 1 && parsedStep <= 30
        ? parsedStep - 1
        : null,
    legIndex: parsedLeg === 2 ? 1 : parsedLeg === 1 ? 0 : null,
    botAId: botA || null,
    botBId: botB || null,
  };
}
