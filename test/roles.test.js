import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoleList, MIN_PLAYERS } from '../src/roles.js';

const count = (list, role) => list.filter((r) => r === role).length;

test('wolf count follows the player-count table', () => {
  const table = { 5: 1, 7: 1, 8: 2, 11: 2, 12: 3, 15: 3 };
  for (const [n, wolves] of Object.entries(table)) {
    assert.equal(count(buildRoleList(Number(n)), 'wolf'), wolves, `n=${n}`);
  }
});

test('always exactly one seer and one doctor, list length equals player count', () => {
  for (const n of [5, 8, 12, 15]) {
    const list = buildRoleList(n);
    assert.equal(list.length, n);
    assert.equal(count(list, 'seer'), 1);
    assert.equal(count(list, 'doctor'), 1);
  }
});

test('rest are villagers', () => {
  const list = buildRoleList(8);
  assert.equal(count(list, 'villager'), 8 - 2 - 2);
});

test('fewer than 5 players throws', () => {
  assert.equal(MIN_PLAYERS, 5);
  assert.throws(() => buildRoleList(4));
});

test('kamikaze option swaps exactly one villager for a kamikaze', () => {
  const list = buildRoleList(8, Math.random, { kamikaze: true });
  assert.equal(list.length, 8);
  assert.equal(count(list, 'kamikaze'), 1);
  assert.equal(count(list, 'villager'), 8 - 2 - 2 - 1);
  assert.equal(count(buildRoleList(8), 'kamikaze'), 0);
  assert.equal(count(buildRoleList(5, Math.random, { kamikaze: true }), 'kamikaze'), 1);
});
