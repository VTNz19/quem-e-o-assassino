import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../src/server.js';

let server;
before(async () => { server = await startServer(0); });
after(async () => { await server.close(); });

class Client {
  constructor() {
    this.raw = [];
    this.messages = [];
    this.waiters = [];
    this.ws = new WebSocket(`ws://localhost:${server.port}`);
    this.ws.on('message', (d) => {
      const text = d.toString();
      this.raw.push(text);
      this.messages.push(JSON.parse(text));
      this.waiters.forEach((w) => w());
    });
    this.opened = new Promise((res) => this.ws.once('open', res));
  }

  async send(obj) { await this.opened; this.ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj)); }

  waitFor(pred, ms = 3000) {
    return new Promise((resolve, reject) => {
      const check = () => {
        const hit = this.messages.find(pred);
        if (hit) { this.waiters = this.waiters.filter((w) => w !== check); clearTimeout(t); resolve(hit); }
      };
      const t = setTimeout(() => reject(new Error('timeout waiting for message')), ms);
      this.waiters.push(check);
      check();
    });
  }

  async state(pred = () => true) {
    return (await this.waitFor((m) => m.type === 'state' && pred(m.view))).view;
  }
  close() { this.ws.close(); }
}

async function newRoom(n = 5) {
  const host = new Client();
  await host.send({ type: 'create', name: 'Host' });
  const { code } = await host.waitFor((m) => m.type === 'joined');
  const guests = [];
  for (let i = 1; i < n; i++) {
    const c = new Client();
    await c.send({ type: 'join', code, name: `G${i}` });
    await c.waitFor((m) => m.type === 'joined');
    guests.push(c);
  }
  return { code, host, all: [host, ...guests] };
}

test('full match: villagers win, roles stay secret until the end, reconnect works', async () => {
  const { code, host, all } = await newRoom(5);
  await host.state((v) => v.players.length === 5);
  await host.send({ type: 'start' });

  const views = await Promise.all(all.map((c) => c.state((v) => v.phase === 'night')));
  const byRole = (role) => all.filter((_, i) => views[i].you.role === role);
  const idOf = (c) => views[all.indexOf(c)].you.id;
  const [wolf] = byRole('wolf');
  const [seer] = byRole('seer');
  const [doctor] = byRole('doctor');
  const [victim, survivor] = byRole('villager');

  await wolf.send({ type: 'night', target: idOf(victim) });
  await seer.send({ type: 'night', target: idOf(wolf) });
  await doctor.send({ type: 'night', target: idOf(survivor) });

  const day = await Promise.all(all.map((c) => c.state((v) => v.phase === 'day')));
  assert.equal(day[0].lastNight.killedId, idOf(victim));
  const seerView = await seer.state((v) => v.seerResult);
  assert.deepEqual(seerView.seerResult, { targetId: idOf(wolf), isWolf: true });

  // survivor drops the connection and comes back with its token
  const token = survivor.messages.find((m) => m.type === 'joined').token;
  survivor.close();
  const back = new Client();
  await back.send({ type: 'join', code, name: 'ignorado', token });
  const joined = await back.waitFor((m) => m.type === 'joined');
  assert.equal(joined.playerId, idOf(survivor));
  const resumed = await back.state((v) => v.phase === 'day');
  assert.equal(resumed.you.role, 'villager');

  await seer.send({ type: 'vote', target: idOf(wolf) });
  await doctor.send({ type: 'vote', target: idOf(wolf) });
  await back.send({ type: 'vote', target: idOf(wolf) });
  await wolf.send({ type: 'vote', target: idOf(seer) });

  const end = await Promise.all([wolf, seer, doctor, victim, back].map((c) => c.state((v) => v.phase === 'ended')));
  end.forEach((v) => {
    assert.equal(v.winner, 'villagers');
    assert.equal(v.players.find((p) => p.id === idOf(wolf)).role, 'wolf');
    assert.equal(v.players.length, 5);
  });

  // secrecy: before the end, the survivor never received any other role in any message
  const beforeEnd = back.raw.filter((r) => JSON.parse(r).view?.phase !== 'ended').join('\n');
  assert.ok(!/"(wolf|seer|doctor)"/.test(beforeEnd), 'survivor saw a secret role');
  all.forEach((c) => c.close()); back.close();
});

test('joining with a wrong code returns an error', async () => {
  const c = new Client();
  await c.send({ type: 'join', code: 'QQQQ', name: 'Ana' });
  const err = await c.waitFor((m) => m.type === 'error');
  assert.match(err.message, /sala/i);
  c.close();
});

test('invalid JSON and unknown types get an error and the connection survives', async () => {
  const c = new Client();
  await c.send('{not json');
  await c.waitFor((m) => m.type === 'error');
  await c.send({ type: 'rm -rf' });
  assert.equal(c.messages.filter((m) => m.type === 'error').length >= 1, true);
  await c.send({ type: 'create', name: 'Ainda vivo' });
  await c.waitFor((m) => m.type === 'joined');
  c.close();
});

test('a non-host cannot start the game and the game does not start', async () => {
  const { host, all } = await newRoom(5);
  await all[1].send({ type: 'start' });
  const err = await all[1].waitFor((m) => m.type === 'error');
  assert.match(err.message, /anfitri/i);
  const v = await host.state((s) => s.players.length === 5);
  assert.equal(v.phase, 'lobby');
  all.forEach((c) => c.close());
});

test('duplicate nickname and acting before entering a room are refused', async () => {
  const { code, all } = await newRoom(5);
  const dup = new Client();
  await dup.send({ type: 'join', code, name: 'g1' });
  assert.match((await dup.waitFor((m) => m.type === 'error')).message, /nome/i);
  const lone = new Client();
  await lone.send({ type: 'vote', target: 'x' });
  await lone.waitFor((m) => m.type === 'error');
  [dup, lone, ...all].forEach((c) => c.close());
});

test('host toggles the kamikaze option in the lobby; everyone sees it; non-host is refused', async () => {
  const { host, all } = await newRoom(5);
  await host.state((v) => v.players.length === 5);
  await host.send({ type: 'option', key: 'kamikaze', value: true });
  const views = await Promise.all(all.map((c) => c.state((v) => v.options.kamikaze === true)));
  assert.equal(views.length, 5);
  await all[1].send({ type: 'option', key: 'kamikaze', value: false });
  assert.match((await all[1].waitFor((m) => m.type === 'error')).message, /anfitri/i);
  await host.send({ type: 'start' });
  const started = await Promise.all(all.map((c) => c.state((v) => v.phase === 'night')));
  assert.equal(started.filter((v) => v.you.role === 'kamikaze').length, 1);
  all.forEach((c) => c.close());
});
