import { secureRandom } from './random.js';

export const MIN_PLAYERS = 5;

function wolfCount(n) {
  if (n >= 12) return 3;
  if (n >= 8) return 2;
  return 1;
}

function shuffle(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function buildRoleList(playerCount, rng = secureRandom, { kamikaze = false } = {}) {
  if (!Number.isInteger(playerCount) || playerCount < MIN_PLAYERS) {
    throw new Error(`São necessários pelo menos ${MIN_PLAYERS} jogadores.`);
  }
  const wolves = wolfCount(playerCount);
  const roles = [
    ...Array(wolves).fill('wolf'),
    'seer',
    'doctor',
    ...(kamikaze ? ['kamikaze'] : []),
    ...Array(playerCount - wolves - 2 - (kamikaze ? 1 : 0)).fill('villager'),
  ];
  return shuffle(roles, rng);
}
