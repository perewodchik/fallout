import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE, faceFor, validateProfile, randomProfile, sanitizeLook, randomLook, freePoints, skillValue, derived } from './profile.ts';

test('ПРОФИЛЬ: по умолчанию корректен, подделки отклоняются', () => {
  assert.ok(validateProfile(DEFAULT_PROFILE));
  assert.equal(freePoints(DEFAULT_PROFILE), 0);
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, stats: { ...DEFAULT_PROFILE.stats, СИЛ: 10 } }), null, 'лишние очки');
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, tags: ['Наука', 'Наука', 'Ремонт'] }), null, 'повтор навыка');
  assert.equal(validateProfile({ ...DEFAULT_PROFILE, bg: 9 }), null);
  for (let i = 0; i < 200; i++) assert.ok(validateProfile(randomProfile()), 'случайный профиль всегда корректен');
});
test('навыки и производные', () => {
  // Лёгкое оружие: 2 + 2×ЛОВ(7) + ⌈УДЧ 7/2⌉ + профильный 15 + предыстория 0 = 35
  assert.equal(skillValue(DEFAULT_PROFILE, 'Лёгкое оружие'), 35);
  assert.equal(skillValue(DEFAULT_PROFILE, 'Ремонт'), 2 + 10 + 4 + 15 + 10);
  assert.equal(derived(DEFAULT_PROFILE).hp, 220);
});
test('внешность: мусор заменяется, случайная — в допустимых пределах', () => {
  const l = sanitizeLook({ sex: 'f', skin: 'red', hair: '../../etc', beard: true, height: 99, num: '<b>7</b>' });
  assert.equal(l.sex, 'f'); assert.equal(l.beard, false); assert.equal(l.height, 1.08); assert.equal(l.num, 'b7b'); assert.equal(l.hair, 'Hair_Long');
  for (let i = 0; i < 100; i++) { const r = randomLook(i % 2 === 0); assert.deepEqual(sanitizeLook(r), r); }
});
test('лица: мусор заменяется, у женщины нет щетины, у жителя лицо всегда одно и то же, а у разных — разные', () => {
  assert.equal(sanitizeLook({ face: 'dragon', mark: 'x' }).face, 'base'); assert.equal(sanitizeLook({ sex: 'f', mark: 'stubble' }).mark, 'none');
  assert.deepEqual(faceFor('grisha'), faceFor('grisha')); assert.ok(new Set(Array.from({ length: 60 }, (_, i) => faceFor(`npc${i}`).face)).size >= 8);
  for (let i = 0; i < 60; i++) assert.notEqual(faceFor(i, 'f').mark, 'stubble');
});
