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
import { nadeLaunch, nadeStep, blastDamage, GRENADE, pulseChance } from './combat.ts';
test('граната: летит дугой, отскакивает от стены, не уходит сквозь пол', () => {
  const n = nadeLaunch({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, 1);
  const wall = { x: 0, z: -6, w: 10, d: 0.5, h: 7, kind: 'wall' as const };
  let minZ = 0;
  while (n.t < GRENADE.fuse) { nadeStep(n, 1 / 30, [wall]); minZ = Math.min(minZ, n.z); assert.ok(n.y >= GRENADE.r - 1e-9); }
  assert.ok(minZ > -5.8, `не прошла сквозь стену: ${minZ}`);
  assert.ok(n.z > -5.8 && n.z < 0);
});
test('взрыв и Пульс', () => {
  assert.equal(blastDamage(GRENADE.radius + 1, 50), 0);
  assert.ok(blastDamage(0, 50) === GRENADE.dmg);
  assert.ok(pulseChance(35, 5, 10) > 0.5 && pulseChance(35, 5, 10) < 0.95);
});
import { rollLoot, invWeight, healAmount, ITEMS, START_INV } from './items.ts';
test('предметы: лут, вес, лечение', () => {
  const l = rollLoot('guard', () => 0); assert.ok(l.ammo10 >= 6 && l.stim === 1);
  assert.equal(invWeight(START_INV), 1, 'две гранаты по 0,5 кг (пистолет — в своей комнате)');
  assert.equal(healAmount(ITEMS.stim, 50), 90);
});
import { HACK_WORDS, makePuzzle, likeness, hackDump } from './hack.ts';
test('«Подбор слова»: слова одной длины, пароль среди кандидатов, есть похожие, дамп содержит все слова', () => {
  for (const [len, ws] of Object.entries(HACK_WORDS)) assert.ok(ws.every(w => w.length === +len));
  for (let i = 0; i < 50; i++) {
    const p = makePuzzle(25); assert.equal(p.words.length, 10); assert.ok(p.words.includes(p.password));
    assert.ok(p.words.filter(w => w !== p.password && likeness(w, p.password) > 0).length >= 2);
    const rows = hackDump(p.words, i); const text = rows.map(r => r.cells.map(c => c.c).join('')).join('');
    for (const w of p.words) assert.ok(text.includes(w), `${w} в дампе`);
  }
});
