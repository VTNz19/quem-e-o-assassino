import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '../src/rooms.js';

function roomWith(n = 5) {
  const reg = createRegistry();
  const host = reg.createRoom('Host');
  const guests = Array.from({ length: n - 1 }, (_, i) => reg.joinRoom(host.code, `G${i + 1}`));
  return { reg, host, guests };
}

test('createRoom returns a 4-letter uppercase code, token and playerId', () => {
  const { code, token, playerId } = createRegistry().createRoom('Ana');
  assert.match(code, /^[A-Z]{4}$/);
  assert.ok(token && playerId);
});

test('joining an unknown code throws', () => {
  assert.throws(() => createRegistry().joinRoom('ZZZZ', 'Bia'), /sala/i);
});

test('code is case-insensitive when joining', () => {
  const reg = createRegistry();
  const { code } = reg.createRoom('Ana');
  assert.doesNotThrow(() => reg.joinRoom(code.toLowerCase(), 'Bia'));
});

test('duplicate name in the same room is refused', () => {
  const reg = createRegistry();
  const { code } = reg.createRoom('Ana');
  assert.throws(() => reg.joinRoom(code, 'ana'), /nome/i);
});

test('a valid token reconnects to the same seat without adding a player', () => {
  const reg = createRegistry();
  const host = reg.createRoom('Ana');
  const bia = reg.joinRoom(host.code, 'Bia');
  const again = reg.joinRoom(host.code, 'qualquer', bia.token);
  assert.equal(again.playerId, bia.playerId);
  assert.equal(reg.getRoom(host.code).game.players.length, 2);
});

test('after the game started, join without token is refused; token still reconnects', () => {
  const { reg, host, guests } = roomWith(5);
  reg.applyAction(host.code, host.playerId, { type: 'start' });
  assert.throws(() => reg.joinRoom(host.code, 'Tarde'), /começou/i);
  assert.equal(reg.joinRoom(host.code, 'x', guests[0].token).playerId, guests[0].playerId);
});

test('a token from another room does not reconnect', () => {
  const reg = createRegistry();
  const a = reg.createRoom('Ana');
  const b = reg.createRoom('Bia');
  const joined = reg.joinRoom(b.code, 'Caio', a.token);
  assert.notEqual(joined.playerId, a.playerId);
  assert.equal(reg.getRoom(b.code).game.players.length, 2);
});

test('only the host can start; a refused action leaves the game unchanged', () => {
  const { reg, host, guests } = roomWith(5);
  const before = reg.getRoom(host.code).game;
  assert.throws(() => reg.applyAction(host.code, guests[0].playerId, { type: 'start' }), /anfitri/i);
  assert.equal(reg.getRoom(host.code).game, before);
});

test('unknown action type throws', () => {
  const { reg, host } = roomWith(5);
  assert.throws(() => reg.applyAction(host.code, host.playerId, { type: 'hack' }));
});

test('sweep removes rooms idle for over an hour with no connections, keeps others', () => {
  const reg = createRegistry();
  const idle = reg.createRoom('Ana');
  const busy = reg.createRoom('Bia');
  reg.getRoom(busy.code).conns.set(busy.playerId, {});
  reg.sweep(Date.now() + 61 * 60 * 1000);
  assert.equal(reg.getRoom(idle.code), undefined);
  assert.ok(reg.getRoom(busy.code));
});

test('option action goes through the registry (host only)', () => {
  const { reg, host, guests } = roomWith(5);
  reg.applyAction(host.code, host.playerId, { type: 'option', key: 'kamikaze', value: true });
  assert.equal(reg.getRoom(host.code).game.options.kamikaze, true);
  assert.throws(() => reg.applyAction(host.code, guests[0].playerId, { type: 'option', key: 'kamikaze', value: false }), /anfitri/i);
});
