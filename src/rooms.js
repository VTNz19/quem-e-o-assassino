import { randomUUID } from 'node:crypto';
import { createGame, addPlayer, startGame, submitNight, submitVote } from './game.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const IDLE_MS = 60 * 60 * 1000;

export function createRegistry(rng = Math.random) {
  const rooms = new Map();

  function newCode() {
    for (;;) {
      const code = Array.from({ length: 4 }, () => LETTERS[Math.floor(rng() * 26)]).join('');
      if (!rooms.has(code)) return code;
    }
  }

  const normalize = (code) => String(code ?? '').trim().toUpperCase();

  function getRoom(code) {
    return rooms.get(normalize(code));
  }

  function requireRoom(code) {
    const room = getRoom(code);
    if (!room) throw new Error('Sala não encontrada.');
    return room;
  }

  function seat(room, name) {
    const playerId = randomUUID();
    const token = randomUUID();
    room.game = addPlayer(room.game, playerId, name);
    room.tokens.set(token, playerId);
    room.lastActive = Date.now();
    return { token, playerId };
  }

  function createRoom(name) {
    const code = newCode();
    const hostId = randomUUID();
    const room = {
      game: createGame(hostId), tokens: new Map(), conns: new Map(), lastActive: Date.now(),
    };
    // the host is the first player; seat() would mint a new id, so register manually
    room.game = addPlayer(room.game, hostId, name);
    const token = randomUUID();
    room.tokens.set(token, hostId);
    rooms.set(code, room);
    return { code, token, playerId: hostId };
  }

  function joinRoom(code, name, token) {
    const room = requireRoom(code);
    const existing = token ? room.tokens.get(token) : undefined;
    room.lastActive = Date.now();
    if (existing) return { code: normalize(code), token, playerId: existing };
    return { code: normalize(code), ...seat(room, name) };
  }

  function applyAction(code, playerId, action) {
    const room = requireRoom(code);
    const { game } = room;
    let next;
    switch (action?.type) {
      case 'start': next = startGame(game, playerId); break;
      case 'night': next = submitNight(game, playerId, action.target); break;
      case 'vote': next = submitVote(game, playerId, action.target); break;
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

  return { createRoom, joinRoom, getRoom, applyAction, sweep };
}
