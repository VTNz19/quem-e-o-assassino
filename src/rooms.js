import { randomUUID } from 'node:crypto';
import {
  createGame, addPlayer, startGame, submitNight, submitVote, normalizeName, setOption,
} from './game.js';
import { secureRandom } from './random.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CODE_ATTEMPTS = 200;
export const IDLE_MS = 60 * 60 * 1000;

function fail(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

export function createRegistry(rng = secureRandom, { maxRooms = 500 } = {}) {
  const rooms = new Map();
  const normalize = (code) => (typeof code === 'string' ? code.trim().toUpperCase() : '');

  function newCode() {
    for (let i = 0; i < CODE_ATTEMPTS; i++) {
      const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(rng() * 26)]).join('');
      if (!rooms.has(code)) return code;
    }
    throw fail('server_full', 'Servidor cheio, tente novamente em instantes.');
  }

  const getRoom = (code) => rooms.get(normalize(code));

  function requireRoom(code) {
    const room = getRoom(code);
    if (!room) throw fail('room_not_found', 'Sala não encontrada.');
    return room;
  }

  function addSeat(room, playerId, name) {
    const token = randomUUID();
    room.game = addPlayer(room.game, playerId, name);
    room.tokens.set(token, playerId);
    room.lastActive = Date.now();
    return { token, playerId };
  }

  function createRoom(name) {
    if (rooms.size >= maxRooms) throw fail('server_full', 'Servidor cheio, tente novamente em instantes.');
    const code = newCode();
    const hostId = randomUUID();
    const room = { game: createGame(hostId), tokens: new Map(), conns: new Map(), lastActive: Date.now() };
    const seat = addSeat(room, hostId, name);
    rooms.set(code, room);
    return { code, ...seat };
  }

  // A seat without a live connection can be reclaimed by nickname (lost phone / other browser).
  function reclaimByName(room, name) {
    let wanted;
    try { wanted = normalizeName(name).toLowerCase(); } catch { return null; }
    const seat = room.game.players.find((p) => p.name.toLowerCase() === wanted);
    if (!seat || room.conns.has(seat.id)) return null;
    const token = randomUUID();
    room.tokens.set(token, seat.id);
    return { token, playerId: seat.id };
  }

  function joinRoom(code, name, token) {
    const room = requireRoom(code);
    room.lastActive = Date.now();
    const known = typeof token === 'string' ? room.tokens.get(token) : undefined;
    if (known) return { code: normalize(code), token, playerId: known };
    if (room.game.phase !== 'lobby') {
      const seat = reclaimByName(room, name);
      if (seat) return { code: normalize(code), ...seat };
    }
    return { code: normalize(code), ...addSeat(room, randomUUID(), name) };
  }

  function resumeRoom(code, token) {
    const room = requireRoom(code);
    const playerId = typeof token === 'string' ? room.tokens.get(token) : undefined;
    if (!playerId) throw fail('session_invalid', 'Sua sessão expirou. Entre novamente.');
    room.lastActive = Date.now();
    return { code: normalize(code), token, playerId };
  }

  function applyAction(code, playerId, action) {
    const room = requireRoom(code);
    const { game } = room;
    let next;
    switch (action?.type) {
      case 'start': next = startGame(game, playerId, rng); break;
      case 'night': next = submitNight(game, playerId, action.target, rng); break;
      case 'vote': next = submitVote(game, playerId, action.target); break;
      case 'option': next = setOption(game, playerId, action.key, action.value); break;
      default: throw new Error('Ação desconhecida.');
    }
    room.game = next;
    room.lastActive = Date.now();
  }

  function sweep(now = Date.now()) {
    for (const [code, room] of rooms) {
      if (room.conns.size === 0 && now - room.lastActive > IDLE_MS) rooms.delete(code);
    }
  }

  return { createRoom, joinRoom, resumeRoom, getRoom, applyAction, sweep };
}
