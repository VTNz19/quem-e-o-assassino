import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { startServer } from '../src/server.js';
import { createRegistry } from '../src/rooms.js';
import { createGame, addPlayer } from '../src/game.js';
import { buildRoleList } from '../src/roles.js';
import { viewFor } from '../src/view.js';
import { startGame, submitNight } from '../src/game.js';

let server;
before(async () => { server = await startServer(0); });
after(async () => { await server.close(); });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function client(opts) {
  const ws = new WebSocket(`ws://localhost:${server.port}`, opts);
  const messages = [];
  ws.on('error', () => {});
  ws.on('message', (d) => messages.push(JSON.parse(d.toString())));
  const opened = new Promise((res) => ws.once('open', res));
  const closed = new Promise((res) => ws.once('close', (code) => res(code)));
  const send = async (o) => { await opened; ws.send(typeof o === 'string' ? o : JSON.stringify(o)); };
  const waitFor = async (pred, ms = 3000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const m = messages.find(pred); if (m) return m; await sleep(20); }
    throw new Error('timeout');
  };
  return { ws, messages, send, waitFor, opened, closed };
}

// ---- server robustness ----
test('an oversized frame does not crash the server', async () => {
  const bad = client();
  await bad.send('x'.repeat(10000));
  await bad.closed;
  const ok = client();
  await ok.send({ type: 'create', name: 'Sobrevivente' });
  await ok.waitFor((m) => m.type === 'joined');
  ok.ws.close();
});

test('a socket that already has a seat cannot create or join another room', async () => {
  const c = client();
  await c.send({ type: 'create', name: 'A' });
  await c.waitFor((m) => m.type === 'joined');
  await c.send({ type: 'create', name: 'B' });
  const err = await c.waitFor((m) => m.type === 'error');
  assert.match(err.message, /já está/i);
  c.ws.close();
});

test('flooding messages gets the socket closed', async () => {
  const c = client();
  await c.opened;
  for (let i = 0; i < 200; i++) c.ws.send('{}');
  assert.equal(await c.closed, 1008);
});

test('cross-origin WebSocket upgrades are rejected, same-origin and no-origin accepted', async () => {
  const evil = client({ headers: { Origin: 'http://evil.example' } });
  let evilOpened = false;
  evil.ws.on('open', () => { evilOpened = true; });
  await sleep(400);
  assert.equal(evilOpened, false);
  const same = client({ headers: { Origin: `http://localhost:${server.port}` } });
  await same.opened;
  assert.equal(same.ws.readyState, WebSocket.OPEN);
  same.ws.close();
  evil.ws.terminate();
});

test('static responses carry CSP and nosniff headers', async () => {
  const headers = await new Promise((res) => http.get(`http://localhost:${server.port}/`, (r) => { r.resume(); res(r.headers); }));
  assert.match(headers['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(headers['x-content-type-options'], 'nosniff');
});

test('villagers get no extra frame when a night action does not change their view', async () => {
  const host = client();
  await host.send({ type: 'create', name: 'Host' });
  const { code } = await host.waitFor((m) => m.type === 'joined');
  const guests = [];
  for (let i = 1; i < 5; i++) { const g = client(); await g.send({ type: 'join', code, name: `G${i}` }); await g.waitFor((m) => m.type === 'joined'); guests.push(g); }
  const all = [host, ...guests];
  await host.send({ type: 'start' });
  const views = [];
  for (const c of all) views.push((await c.waitFor((m) => m.type === 'state' && m.view.phase === 'night')).view);
  const wolf = all[views.findIndex((v) => v.you.role === 'wolf')];
  const villager = all[views.findIndex((v) => v.you.role === 'villager')];
  const target = views.find((v) => v.you.role === 'villager').you.id;
  await sleep(100);
  const before = villager.messages.length;
  await wolf.send({ type: 'night', target });
  await sleep(300);
  assert.equal(villager.messages.length, before, 'villager received a frame caused by someone else acting');
  all.forEach((c) => c.ws.close());
});

test('resume with a bad token fails with code session_invalid; good token resumes', async () => {
  const a = client();
  await a.send({ type: 'create', name: 'Ana' });
  const joined = await a.waitFor((m) => m.type === 'joined');
  const bad = client();
  await bad.send({ type: 'resume', code: joined.code, token: 'nope' });
  assert.equal((await bad.waitFor((m) => m.type === 'error')).code, 'session_invalid');
  const gone = client();
  await gone.send({ type: 'resume', code: 'QQQQ', token: joined.token });
  assert.equal((await gone.waitFor((m) => m.type === 'error')).code, 'room_not_found');
  const good = client();
  await good.send({ type: 'resume', code: joined.code, token: joined.token });
  assert.equal((await good.waitFor((m) => m.type === 'joined')).playerId, joined.playerId);
  [a, bad, gone, good].forEach((c) => c.ws.close());
});

// ---- registry limits and rejoin ----
test('room cap and bounded code search never hang', () => {
  const capped = createRegistry(Math.random, { maxRooms: 2 });
  capped.createRoom('a'); capped.createRoom('b');
  assert.throws(() => capped.createRoom('c'), /cheio/i);
  const stuck = createRegistry(() => 0);
  stuck.createRoom('a');
  assert.throws(() => stuck.createRoom('b'), /cheio|código/i);
});

test('a disconnected seat can be taken back by nickname mid-game; a connected one cannot', () => {
  const reg = createRegistry();
  const host = reg.createRoom('Host');
  const guests = Array.from({ length: 4 }, (_, i) => reg.joinRoom(host.code, `G${i + 1}`));
  reg.applyAction(host.code, host.playerId, { type: 'start' });
  const back = reg.joinRoom(host.code, 'g1');
  assert.equal(back.playerId, guests[0].playerId);
  reg.getRoom(host.code).conns.set(guests[1].playerId, {});
  assert.throws(() => reg.joinRoom(host.code, 'G2'), /começou/i);
  assert.throws(() => reg.joinRoom(host.code, 'Estranho'), /começou/i);
});

// ---- names, caps, randomness ----
test('names must be strings, visible, NFKC-unique and the lobby is capped at 20', () => {
  const g = addPlayer(createGame('p1'), 'p1', 'Ana');
  for (const bad of [{}, ['Ana2'], 123, true, '\u200B', 'Ana\u200B', '\u202EAna', 'A\u0000na']) {
    assert.throws(() => addPlayer(g, 'p9', bad), /nome/i, JSON.stringify(bad));
  }
  const nfc = addPlayer(createGame('p1'), 'p1', 'Jos\u00e9');
  assert.throws(() => addPlayer(nfc, 'p2', 'Jose\u0301'), /nome/i);
  let full = createGame('h');
  for (let i = 0; i < 20; i++) full = addPlayer(full, `id${i}`, `N${i}`);
  assert.throws(() => addPlayer(full, 'extra', 'Extra'), /cheia|limite/i);
});

test('role shuffle and room codes do not use Math.random', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random used'); };
  try {
    assert.equal(buildRoleList(8).length, 8);
    assert.match(createRegistry().createRoom('Ana').code, /^[A-Z]{4}$/);
  } finally { Math.random = orig; }
});

// ---- wolves see each other's picks ----
test('wolves see their mates picks, others do not', () => {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
  let g = createGame('p1');
  ids.forEach((id, i) => { g = addPlayer(g, id, `N${i}`); });
  g = startGame(g, 'p1', () => 0);
  const roles = ['wolf', 'wolf', 'seer', 'doctor', 'villager', 'villager', 'villager', 'villager'];
  g = { ...g, players: g.players.map((p, i) => ({ ...p, role: roles[i] })) };
  g = submitNight(g, 'p2', 'p5', () => 0);
  assert.deepEqual(viewFor(g, 'p1').wolfVotes, { p2: 'p5' });
  assert.equal(viewFor(g, 'p3').wolfVotes, undefined);
  assert.equal(viewFor(g, 'p5').wolfVotes, undefined);
});
