import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WEAPONS, ENEMIES, damage, rayBody, rayBox, bodyPart, levelOf, xpFor, xpTotal } from './combat.ts';

test('TTK: гуль-бродяга падает с 4 выстрелов 10мм при навыке 40 (balance.md)', () => {
  const d = damage(WEAPONS.pistol10, 40, 1, false, ENEMIES.ghoul.dt);
  assert.equal(Math.ceil(ENEMIES.ghoul.hp / d), 4);
  assert.equal(Math.ceil(ENEMIES.ghoul.hp / damage(WEAPONS.pistol10, 40, 2, false, 1)), 2, 'в голову — 2');
});
test('хитскан: голова, торс, промах, стена', () => {
  const o = { x: 0, y: 1.6, z: 5 }, fwd = { x: 0, y: 0, z: -1 };
  const [t, y] = rayBody(o, fwd, 0, 0, 0); assert.ok(t > 4.5 && t < 5); assert.equal(bodyPart(y)[0], 'голова');
  const [t2, y2] = rayBody({ x: 0, y: 1.1, z: 5 }, fwd, 0, 0, 0); assert.ok(t2 < 5); assert.equal(bodyPart(y2)[0], 'торс');
  assert.equal(rayBody({ x: 1, y: 1.1, z: 5 }, fwd, 0, 0, 0)[0], Infinity);
  assert.ok(rayBox(o, fwd, { x: 0, z: 2, w: 2, d: 0.5, h: 3, kind: 'wall' }) < 3.1);
  assert.equal(rayBox(o, fwd, { x: 0, z: 2, w: 2, d: 0.5, h: 1, kind: 'crate' }), Infinity, 'над низким ящиком');
});
test('уровни', () => { assert.equal(levelOf(0), 1); assert.equal(xpFor(2), 455); assert.equal(levelOf(454), 1); assert.equal(levelOf(455), 2); assert.ok(Math.abs(xpTotal(5) - 4400) < 400); assert.ok(Math.abs(xpTotal(10) - 26000) < 500); });
