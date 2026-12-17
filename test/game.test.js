import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, addPlayer, startGame, submitNight, submitVote, checkWinner,
} from '../src/game.js';

const deepFreeze = (o) => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.values(o).forEach(deepFreeze);
  }
  return o;
};
const rng0 = () => 0;
const IDS = ['p1', 'p2', 'p3', 'p4', 'p5'];

function lobby(ids = IDS) {
  let g = createGame(ids[0]);
  ids.forEach((id, i) => { g = addPlayer(g, id, `Nome${i + 1}`); });
  return g;
}
// p1 wolf, p2 seer, p3 doctor, p4/p5 villagers (roles overridden for determinism)
function night1(roles = ['wolf', 'seer', 'doctor', 'villager', 'villager']) {
  const g = startGame(lobby(), 'p1', rng0);
  return deepFreeze({ ...g, players: g.players.map((p, i) => ({ ...p, role: roles[i] })) });
}
function fullNight(g, kill, protect, investigate = 'p1') {
  let n = submitNight(g, 'p1', kill, rng0);
  n = submitNight(n, 'p2', investigate, rng0);
  return submitNight(n, 'p3', protect, rng0);
}
const aliveIds = (g) => g.players.filter((p) => p.alive).map((p) => p.id);

test('addPlayer rejects duplicate names case-insensitively, empty and >16 chars', () => {
  const g = addPlayer(createGame('p1'), 'p1', 'Ana');
  assert.throws(() => addPlayer(g, 'p2', 'ana'), /nome/i);
  assert.throws(() => addPlayer(g, 'p2', '   '), /nome/i);
  assert.throws(() => addPlayer(g, 'p2', 'x'.repeat(17)), /nome/i);
  assert.equal(addPlayer(g, 'p2', '  Bia  ').players[1].name, 'Bia');
});

test('addPlayer is refused after the game started', () => {
  assert.throws(() => addPlayer(night1(), 'p9', 'Tarde'));
});

test('startGame refuses non-host and fewer than 5 players', () => {
  assert.throws(() => startGame(lobby(), 'p2', rng0), /anfitri/i);
  assert.throws(() => startGame(lobby(['p1', 'p2', 'p3', 'p4']), 'p1', rng0), /5/);
});

test('startGame with 5 players assigns every role and enters night 1', () => {
  const g = startGame(lobby(), 'p1', rng0);
  assert.equal(g.phase, 'night');
  assert.equal(g.round, 1);
  assert.ok(g.players.every((p) => p.role && p.alive));
});

test('wolf kill without protection kills the target', () => {
  const g = fullNight(night1(), 'p4', 'p5');
  assert.equal(g.phase, 'day');
  assert.equal(g.lastNight.killedId, 'p4');
  assert.deepEqual(aliveIds(g), ['p1', 'p2', 'p3', 'p5']);
});

test('doctor protecting the victim saves them', () => {
  const g = fullNight(night1(), 'p4', 'p4');
  assert.equal(g.lastNight.killedId, null);
  assert.equal(aliveIds(g).length, 5);
});

test('seer learns whether the target is a wolf', () => {
  const g = submitNight(night1(), 'p2', 'p1', rng0);
  assert.deepEqual(g.seerResult, { targetId: 'p1', isWolf: true });
  const h = submitNight(night1(), 'p2', 'p4', rng0);
  assert.deepEqual(h.seerResult, { targetId: 'p4', isWolf: false });
});

test('night does not resolve until every acting role has acted', () => {
  const g = submitNight(night1(), 'p1', 'p4', rng0);
  assert.equal(g.phase, 'night');
});

test('villager cannot act at night; target must be alive, existing and not self/wolf for wolves', () => {
  const g = night1();
  assert.throws(() => submitNight(g, 'p4', 'p1', rng0));
  assert.throws(() => submitNight(g, 'p1', 'nobody', rng0));
  assert.throws(() => submitNight(g, 'p1', 'p1', rng0));
  assert.throws(() => submitNight(g, 'p2', 'p2', rng0));
});

test('dead players cannot act or vote; dead targets are refused', () => {
  const day = fullNight(night1(), 'p4', 'p5');
  assert.throws(() => submitVote(day, 'p4', 'p1'));
  assert.throws(() => submitVote(day, 'p1', 'p4'));
  assert.throws(() => submitVote(day, 'p1', 'p1'));
});

test('doctor may self-protect once but not the same person two nights in a row', () => {
  let g = fullNight(night1(), 'p4', 'p3'); // night 1: protects self
  g = voteTie(g);
  assert.equal(g.phase, 'night');
  assert.throws(() => submitNight(g, 'p3', 'p3', rng0), /mesma pessoa/i);
  assert.equal(g.nightActions.p3, undefined);
  const ok = submitNight(g, 'p3', 'p2', rng0); // different person is fine
  assert.equal(ok.nightActions.p3, 'p2');
});

test('doctor cannot protect another person two nights in a row either, but can on night 3', () => {
  let g = fullNight(night1(), 'p5', 'p4'); // night 1: protects p4, p5 dies
  g = voteTie(g);
  assert.throws(() => submitNight(g, 'p3', 'p4', rng0), /mesma pessoa/i);
  g = submitNight(g, 'p1', 'p2', rng0);
  g = submitNight(g, 'p2', 'p1', rng0);
  g = submitNight(g, 'p3', 'p3', rng0); // night 2: protects self, p2 dies
  assert.equal(g.lastNight.killedId, 'p2');
  g = voteTie(g);
  const n3 = submitNight(g, 'p3', 'p4', rng0); // night 3: p4 allowed again
  assert.equal(n3.nightActions.p3, 'p4');
  assert.throws(() => submitNight(n3, 'p3', 'p4', rng0), /já agiu/i);
});

// everyone alive votes so that no one is eliminated (tie) -> back to night
function voteTie(g) {
  const alive = aliveIds(g);
  let n = g;
  alive.forEach((id, i) => { n = submitVote(n, id, alive[(i + 1) % alive.length]); });
  return n;
}

test('vote: most voted is eliminated; a tie eliminates nobody', () => {
  const day = fullNight(night1(), 'p4', 'p4'); // nobody dies
  let g = day;
  for (const id of ['p2', 'p3', 'p4', 'p5']) g = submitVote(g, id, 'p1');
  g = submitVote(g, 'p1', 'p2');
  assert.equal(g.lastVote.eliminatedId, 'p1');
  const tie = voteTie(day);
  assert.equal(tie.lastVote.eliminatedId, null);
  assert.equal(tie.phase, 'night');
  assert.equal(tie.round, 2);
});

test('villagers win when the last wolf is eliminated', () => {
  let g = fullNight(night1(), 'p4', 'p4');
  for (const id of ['p2', 'p3', 'p4', 'p5']) g = submitVote(g, id, 'p1');
  g = submitVote(g, 'p1', 'p2');
  assert.equal(g.phase, 'ended');
  assert.equal(g.winner, 'villagers');
});

test('wolves win when they equal the remaining villagers', () => {
  const g0 = night1();
  const base = { ...g0, players: g0.players.map((p) => ({ ...p, alive: !['p2', 'p3'].includes(p.id) })) };
  const g = submitNight(deepFreeze(base), 'p1', 'p4', rng0);
  assert.equal(g.phase, 'ended');
  assert.equal(g.winner, 'wolves');
  assert.equal(checkWinner(g), 'wolves');
});

test('state is never mutated by actions', () => {
  const g = night1(); // already deep-frozen: any mutation would throw in strict mode
  assert.doesNotThrow(() => submitNight(g, 'p2', 'p1', rng0));
});

// ---- kamikaze (optional role) ----
function kamikazeGame() {
  const base = night1(['wolf', 'seer', 'doctor', 'kamikaze', 'villager']);
  return base;
}

test('setOption: only the host, only in the lobby, only known boolean options', async () => {
  const { setOption } = await import('../src/game.js');
  const l = lobby();
  assert.equal(l.options.kamikaze, false);
  assert.equal(setOption(l, 'p1', 'kamikaze', true).options.kamikaze, true);
  assert.throws(() => setOption(l, 'p2', 'kamikaze', true), /anfitri/i);
  assert.throws(() => setOption(l, 'p1', 'hack', true), /opção/i);
  assert.throws(() => setOption(l, 'p1', 'kamikaze', 'yes'), /opção/i);
  assert.throws(() => setOption(night1(), 'p1', 'kamikaze', true), /começou/i);
});

test('startGame with the kamikaze option deals one kamikaze', async () => {
  const { setOption } = await import('../src/game.js');
  const g = startGame(setOption(lobby(), 'p1', 'kamikaze', true), 'p1', rng0);
  assert.equal(g.players.filter((p) => p.role === 'kamikaze').length, 1);
  const off = startGame(lobby(), 'p1', rng0);
  assert.equal(off.players.filter((p) => p.role === 'kamikaze').length, 0);
});

test('kamikaze voted out by the vote wins alone and ends the game', () => {
  let g = fullNight(kamikazeGame(), 'p5', 'p5'); // p5 saved, nobody dies
  for (const id of ['p1', 'p2', 'p3', 'p5']) g = submitVote(g, id, 'p4');
  g = submitVote(g, 'p4', 'p1');
  assert.equal(g.phase, 'ended');
  assert.equal(g.winner, 'kamikaze');
});

test('kamikaze killed at night does not win and the game goes on', () => {
  const g = fullNight(kamikazeGame(), 'p4', 'p5');
  assert.equal(g.lastNight.killedId, 'p4');
  assert.equal(g.winner, null);
  assert.equal(g.phase, 'day');
});

test('a living kamikaze counts as a civil for the assassins parity', () => {
  const g0 = kamikazeGame();
  const base = { ...g0, players: g0.players.map((p) => ({ ...p, alive: ['p1', 'p4', 'p5'].includes(p.id) })) };
  const g = submitNight(deepFreeze(base), 'p1', 'p5', rng0); // p1 + kamikaze left
  assert.equal(g.winner, 'wolves');
});
