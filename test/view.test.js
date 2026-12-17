import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, addPlayer, startGame, submitNight, submitVote } from '../src/game.js';
import { viewFor } from '../src/view.js';

const rng0 = () => 0;
// p1 wolf, p2 wolf, p3 seer, p4 doctor, p5..p8 villagers (8 players -> 2 wolves)
function night1() {
  const ids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
  let g = createGame('p1');
  ids.forEach((id, i) => { g = addPlayer(g, id, `N${i + 1}`); });
  g = startGame(g, 'p1', rng0);
  const roles = ['wolf', 'wolf', 'seer', 'doctor', 'villager', 'villager', 'villager', 'villager'];
  return { ...g, players: g.players.map((p, i) => ({ ...p, role: roles[i] })) };
}

test('a villager view never contains another player role before the end', () => {
  const v = viewFor(night1(), 'p5');
  assert.equal(v.you.role, 'villager');
  const raw = JSON.stringify(v.players);
  assert.ok(!raw.includes('role'), raw);
  assert.ok(!JSON.stringify(v).includes('wolf'));
  assert.equal(v.wolfMates, undefined);
  assert.equal(v.seerResult, undefined);
});

test('wolves see their mates (not themselves); others do not', () => {
  assert.deepEqual(viewFor(night1(), 'p1').wolfMates, ['p2']);
  assert.equal(viewFor(night1(), 'p3').wolfMates, undefined);
});

test('only the seer sees the investigation result', () => {
  const g = submitNight(night1(), 'p3', 'p1', rng0);
  assert.deepEqual(viewFor(g, 'p3').seerResult, { targetId: 'p1', isWolf: true });
  assert.equal(viewFor(g, 'p1').seerResult, undefined);
  assert.equal(viewFor(g, 'p4').seerResult, undefined);
});

test('needsAction turns false once the player acted; villagers never act at night', () => {
  const g0 = night1();
  assert.equal(viewFor(g0, 'p3').needsAction, true);
  assert.equal(viewFor(g0, 'p5').needsAction, false);
  const g1 = submitNight(g0, 'p3', 'p1', rng0);
  assert.equal(viewFor(g1, 'p3').needsAction, false);
});

test('dead players have needsAction false and reveal nothing extra', () => {
  let g = night1();
  g = submitNight(g, 'p1', 'p5', rng0);
  g = submitNight(g, 'p2', 'p5', rng0);
  g = submitNight(g, 'p3', 'p1', rng0);
  g = submitNight(g, 'p4', 'p6', rng0);
  assert.equal(g.phase, 'day');
  const dead = viewFor(g, 'p5');
  assert.equal(dead.you.alive, false);
  assert.equal(dead.needsAction, false);
  assert.equal(viewFor(g, 'p6').lastNight.killedId, 'p5');
  assert.ok(!JSON.stringify(viewFor(g, 'p6').players).includes('role'));
});

test('doctor view tells who is blocked tonight', () => {
  let g = night1();
  ['p1', 'p2'].forEach((w) => { g = submitNight(g, w, 'p5', rng0); });
  g = submitNight(g, 'p3', 'p1', rng0);
  g = submitNight(g, 'p4', 'p4', rng0);
  for (const id of ['p1', 'p2', 'p3', 'p4', 'p6', 'p7', 'p8']) {
    g = submitVote(g, id, id === 'p1' ? 'p2' : 'p1');
  }
  assert.equal(g.phase, 'night');
  assert.equal(viewFor(g, 'p4').blockedTargetId, 'p4');
  assert.equal(viewFor(g, 'p1').blockedTargetId, undefined);
});

test('after the game ends every role is revealed', () => {
  let g = night1();
  g = { ...g, players: g.players.map((p) => ({ ...p, alive: p.id === 'p1' || p.id === 'p5' })) };
  g = submitNight(g, 'p1', 'p5', rng0);
  assert.equal(g.phase, 'ended');
  const v = viewFor(g, 'p5');
  assert.equal(v.winner, 'wolves');
  assert.equal(v.players.find((p) => p.id === 'p2').role, 'wolf');
  assert.equal(v.needsAction, false);
});

test('unknown player id throws', () => {
  assert.throws(() => viewFor(night1(), 'ghost'));
});

test('options are visible to everyone in the lobby', async () => {
  const { setOption } = await import('../src/game.js');
  let g = createGame('p1');
  ['p1', 'p2'].forEach((id, i) => { g = addPlayer(g, id, `N${i}`); });
  g = setOption(g, 'p1', 'kamikaze', true);
  assert.deepEqual(viewFor(g, 'p2').options, { kamikaze: true });
});
