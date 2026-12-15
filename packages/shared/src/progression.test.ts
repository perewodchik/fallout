import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE, skillValue, derived } from './profile.ts';
import { emptyProg, applyProg, progView, spendSkill, takePerk, perkBlock, sanitizeProg, perkSlots, skillPtsTotal, PERKS, type Prog } from './progression.ts';
import { weaponOf } from './economy.ts';

const base = DEFAULT_PROFILE;   // ИНТ 5 → 15 очков за уровень
const ok = (r: Prog | string): Prog => { assert.equal(typeof r, 'object', String(r)); return r as Prog; };

test('Прокачка: очки навыков 10 + ИНТ за уровень, перк каждые 2 уровня', () => {
  assert.equal(skillPtsTotal(1, 5), 0);
  assert.equal(skillPtsTotal(3, 5), 30);
  assert.deepEqual([1, 2, 3, 4, 5, 10].map(perkSlots), [0, 1, 1, 2, 2, 5]);
  const v = progView(base, emptyProg(), 4);
  assert.equal(v.skillPts, 45); assert.equal(v.perkPts, 2);
});

test('Прокачка: вложенные очки поднимают навык, не выше 100 и не больше свободных', () => {
  const before = skillValue(base, 'Наука');
  let prog = ok(spendSkill(base, emptyProg(), 2, 'Наука', 5));
  assert.equal(skillValue(applyProg(base, prog), 'Наука'), before + 5);
  assert.equal(progView(base, prog, 2).skillPts, 10);
  prog = ok(spendSkill(base, prog, 2, 'Наука', 50));                  // просили 50 — дали остаток 10
  assert.equal(progView(base, prog, 2).skillPts, 0);
  assert.equal(typeof spendSkill(base, prog, 2, 'Наука', 1), 'string', 'очки кончились');
  assert.equal(typeof spendSkill(base, emptyProg(), 1, 'Наука', 1), 'string', 'на 1-м уровне очков нет');
  assert.equal(typeof spendSkill(base, emptyProg(), 5, 'Полёты', 1), 'string');
  const capped = ok(spendSkill(base, emptyProg(), 40, 'Наука', 100));
  assert.equal(skillValue(applyProg(base, capped), 'Наука'), 100);
  assert.equal(typeof spendSkill(base, capped, 40, 'Наука', 1), 'string', 'навык уже 100');
});

test('Прокачка: перки — уровень, требования, ранги, «Тренированный» с характеристикой', () => {
  assert.match(perkBlock(base, emptyProg(), 1, 'cover'), /2-й уровень/);
  let prog = ok(takePerk(base, emptyProg(), 2, 'cover'));
  assert.equal(typeof takePerk(base, prog, 3, 'tough'), 'string', 'второй перк — только на 4-м уровне');
  assert.match(perkBlock(base, prog, 4, 'ram'), /6-й уровень/);
  assert.match(perkBlock(base, prog, 2, 'medic'), /Медицина/);
  prog = ok(takePerk(base, prog, 4, 'tough'));
  assert.equal(derived(applyProg(base, prog)).hp, derived(base).hp + 30, 'Живучий: +30 ХП');
  assert.equal(perkBlock(base, prog, 4, 'tough'), 'Уже взят');
  // Тренированный: раз в 10 уровней, нужна характеристика
  let hi = emptyProg();
  assert.equal(typeof takePerk(base, hi, 10, 'trained'), 'string', 'без характеристики нельзя');
  hi = ok(takePerk(base, hi, 10, 'trained', 'ИНТ'));
  assert.equal(applyProg(base, hi).stats['ИНТ'], base.stats['ИНТ'] + 1);
  assert.match(perkBlock(base, hi, 19, 'trained'), /20-й уровень/);
  assert.equal(progView(base, hi, 10).skillPts, 9 * 16, 'ИНТ выше — очков больше');
  assert.ok(PERKS.length >= 10);
});

test('Прокачка: сохранение чистится — чужие перки, лишние очки и подделки отбрасываются', () => {
  const p = sanitizeProg({ up: { 'Наука': 20, 'Полёты': 5, 'Ремонт': -3 }, perks: ['cover', 'god_mode', 'cover', 'tough'], stat: { СИЛ: 5 } }, base, 4);
  assert.deepEqual(p.up, { 'Наука': 20 });
  assert.deepEqual(p.perks, ['cover', 'tough']);
  assert.deepEqual(p.stat, {}, 'без «Тренированного» прибавок нет');
  const over = sanitizeProg({ up: { 'Наука': 90 } }, base, 2);
  assert.deepEqual(over.up, {}, 'перерасход — очки возвращаются');
  const tr = sanitizeProg({ perks: ['trained'], stat: {} }, base, 10);
  assert.deepEqual(tr.perks, [], '«Тренированный» без характеристики снимается');
  assert.deepEqual(sanitizeProg(null, base, 5), emptyProg());
});

test('Прокачка: «Ковбой» ускоряет револьвер и охотничью винтовку, но не пистолет', () => {
  assert.ok(Math.abs(weaponOf('revolver44', {}, ['cowboy']).rate - weaponOf('revolver44').rate * 1.2) < 1e-9);
  assert.ok(Math.abs(weaponOf('hunting', {}, ['cowboy']).rate - weaponOf('hunting').rate * 1.2) < 1e-9);
  assert.equal(weaponOf('pistol10', {}, ['cowboy']).rate, weaponOf('pistol10').rate);
});
