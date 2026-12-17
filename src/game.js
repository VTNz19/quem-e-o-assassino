import { buildRoleList, MIN_PLAYERS } from './roles.js';
import { secureRandom } from './random.js';

const MAX_NAME = 16;
export const MAX_PLAYERS = 20;
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const ACTING_ROLES = ['wolf', 'seer', 'doctor'];

export function createGame(hostId) {
  return {
    hostId,
    phase: 'lobby',
    options: { kamikaze: false },
    round: 0,
    players: [],
    nightActions: {},
    votes: {},
    lastNight: null,
    lastVote: null,
    seerResult: null,
    lastProtectedId: null,
    winner: null,
  };
}

const findPlayer = (game, id) => game.players.find((p) => p.id === id);
const alivePlayers = (game) => game.players.filter((p) => p.alive);

function requireAlive(game, id) {
  const p = findPlayer(game, id);
  if (!p) throw new Error('Jogador não encontrado.');
  if (!p.alive) throw new Error('Jogadores eliminados não podem agir.');
  return p;
}

function requireAliveTarget(game, id) {
  const t = findPlayer(game, id);
  if (!t) throw new Error('Alvo inexistente.');
  if (!t.alive) throw new Error('O alvo já foi eliminado.');
  return t;
}

export function normalizeName(raw) {
  if (typeof raw !== 'string') throw new Error('Nome inválido.');
  const name = raw.normalize('NFKC').trim();
  const length = [...name].length;
  if (length < 1 || length > MAX_NAME || HIDDEN_CHARS.test(name)) {
    throw new Error(`O nome deve ter de 1 a ${MAX_NAME} caracteres visíveis.`);
  }
  return name;
}

export function addPlayer(game, id, rawName) {
  if (game.phase !== 'lobby') throw new Error('A partida já começou.');
  if (game.players.length >= MAX_PLAYERS) {
    throw new Error(`A sala está cheia (limite de ${MAX_PLAYERS} jogadores).`);
  }
  const name = normalizeName(rawName);
  if (game.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error('Esse nome já está em uso na sala.');
  }
  if (findPlayer(game, id)) throw new Error('Jogador já está na sala.');
  return { ...game, players: [...game.players, { id, name, role: null, alive: true }] };
}

export function startGame(game, byId, rng = secureRandom) {
  if (game.phase !== 'lobby') throw new Error('A partida já começou.');
  if (byId !== game.hostId) throw new Error('Só a anfitriã pode iniciar o jogo.');
  if (game.players.length < MIN_PLAYERS) {
    throw new Error(`São necessários pelo menos ${MIN_PLAYERS} jogadores.`);
  }
  const roles = buildRoleList(game.players.length, rng, game.options);
  return {
    ...game,
    phase: 'night',
    round: 1,
    players: game.players.map((p, i) => ({ ...p, role: roles[i] })),
  };
}

export function setOption(game, byId, key, value) {
  if (game.phase !== 'lobby') throw new Error('A partida já começou.');
  if (byId !== game.hostId) throw new Error('Só a anfitriã pode mudar as opções.');
  if (!(key in game.options) || typeof value !== 'boolean') throw new Error('Opção inválida.');
  return { ...game, options: { ...game.options, [key]: value } };
}

export function checkWinner(game) {
  const alive = alivePlayers(game);
  const wolves = alive.filter((p) => p.role === 'wolf').length;
  if (wolves === 0) return 'villagers';
  if (wolves >= alive.length - wolves) return 'wolves';
  return null;
}

function validateNightTarget(game, actor, targetId) {
  const target = requireAliveTarget(game, targetId);
  if (actor.role === 'wolf' && target.role === 'wolf') {
    throw new Error('Assassinos não podem escolher outro assassino.');
  }
  if (actor.role === 'seer' && target.id === actor.id) {
    throw new Error('Você não pode investigar a si mesmo.');
  }
  if (actor.role === 'doctor' && target.id === game.lastProtectedId) {
    throw new Error('Você não pode proteger a mesma pessoa duas noites seguidas.');
  }
  return target;
}

function pickVictim(game, rng) {
  const wolves = alivePlayers(game).filter((p) => p.role === 'wolf');
  const tally = {};
  wolves.forEach((w) => { tally[game.nightActions[w.id]] = (tally[game.nightActions[w.id]] ?? 0) + 1; });
  const top = Math.max(...Object.values(tally));
  const tied = Object.keys(tally).filter((id) => tally[id] === top);
  return tied[Math.floor(rng() * tied.length)];
}

function resolveNight(game, rng) {
  const victimId = pickVictim(game, rng);
  const doctor = alivePlayers(game).find((p) => p.role === 'doctor');
  const protectedId = doctor ? game.nightActions[doctor.id] : null;
  const killedId = victimId === protectedId ? null : victimId;
  const players = game.players.map((p) => (p.id === killedId ? { ...p, alive: false } : p));
  const next = {
    ...game,
    players,
    lastNight: { killedId },
    lastProtectedId: protectedId ?? null,
    votes: {},
  };
  const winner = checkWinner(next);
  return winner ? { ...next, phase: 'ended', winner } : { ...next, phase: 'day' };
}

export function submitNight(game, playerId, targetId, rng = secureRandom) {
  if (game.phase !== 'night') throw new Error('Não é de noite.');
  const actor = requireAlive(game, playerId);
  if (!ACTING_ROLES.includes(actor.role)) throw new Error('Seu papel não age à noite.');
  if (game.nightActions[playerId] !== undefined) throw new Error('Você já agiu esta noite.');
  validateNightTarget(game, actor, targetId);
  const target = findPlayer(game, targetId);
  const next = {
    ...game,
    nightActions: { ...game.nightActions, [playerId]: targetId },
    seerResult: actor.role === 'seer'
      ? { targetId, isWolf: target.role === 'wolf' }
      : game.seerResult,
  };
  const waiting = alivePlayers(next).some(
    (p) => ACTING_ROLES.includes(p.role) && next.nightActions[p.id] === undefined,
  );
  return waiting ? next : resolveNight(next, rng);
}

function resolveVote(game) {
  const tally = {};
  Object.values(game.votes).forEach((t) => { tally[t] = (tally[t] ?? 0) + 1; });
  const top = Math.max(...Object.values(tally));
  const leaders = Object.keys(tally).filter((id) => tally[id] === top);
  const eliminatedId = leaders.length === 1 ? leaders[0] : null;
  const players = game.players.map((p) => (p.id === eliminatedId ? { ...p, alive: false } : p));
  const next = { ...game, players, lastVote: { eliminatedId } };
  const eliminated = players.find((p) => p.id === eliminatedId);
  const winner = eliminated?.role === 'kamikaze' ? 'kamikaze' : checkWinner(next);
  if (winner) return { ...next, phase: 'ended', winner };
  return {
    ...next,
    phase: 'night',
    round: game.round + 1,
    nightActions: {},
    votes: {},
    lastNight: null,
    seerResult: null,
  };
}

export function submitVote(game, playerId, targetId) {
  if (game.phase !== 'day') throw new Error('Não é hora de votar.');
  requireAlive(game, playerId);
  if (game.votes[playerId] !== undefined) throw new Error('Você já votou.');
  requireAliveTarget(game, targetId);
  if (targetId === playerId) throw new Error('Você não pode votar em si mesmo.');
  const next = { ...game, votes: { ...game.votes, [playerId]: targetId } };
  const waiting = alivePlayers(next).some((p) => next.votes[p.id] === undefined);
  return waiting ? next : resolveVote(next);
}
