// Журнал заданий: у дел, которые начинаются нажатием E у вещи или входом в посёлок, есть запись и метка на компасе
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sideQuests } from './quests.ts';
import { IZDELIE } from './legends/izdelie.ts';

const ids = (legends: Record<string, unknown>, flags: Record<string, boolean> = {}) => sideQuests({ flags, legends }).map(q => q.id);
const one = (id: string, legends: Record<string, unknown>, flags: Record<string, boolean> = {}) => sideQuests({ flags, legends }).find(q => q.id === id)!;

test('L01: запись появляется при входе в Изделие и ведёт к шерифу, потом к бомбе, исход закрывает её', () => {
  assert.ok(!ids({}).includes('l01'));
  const a = one('l01', { l01_started: true, izdelie_bomb: 'sleep' }); assert.equal(a.step, 'talk'); assert.equal(a.at.length, 1); assert.ok(a.ways && a.ways.length >= 3);
  const b = one('l01', { l01_started: true, izdelie_bomb: 'sleep', izdelie_permit: true }); assert.equal(b.step, 'decide'); assert.ok(Math.hypot(b.at[0][0] - IZDELIE.bomb[0], b.at[0][1] - IZDELIE.bomb[1]) < 4);
  for (const st of ['dead', 'blown', 'sun']) assert.ok(one('l01', { l01_started: true, izdelie_bomb: st }).done, st);
});
test('L03, L04, L06: запись с меткой, пока дело идёт, и итог после', () => {
  assert.equal(one('l03', { l03_started: true }).step, 'court'); assert.ok(one('l03', { l03_done: true, l03_outcome: 'truth' }).done);
  assert.equal(one('l04', { l04_started: true }).at.length, 1); assert.ok(one('l04', { l04_started: true, perk_postman: true }).done);
  assert.equal(one('l06', { ark_discovered: true }).step, 'hatch'); assert.equal(one('l06', { ark_discovered: true, ark_zoya_met: true }).step, 'power');
  assert.ok(one('l06', { ark_discovered: true, ark_choice: 'keep_alive' }).done);
});
test('дела Ржавого Брода остаются в журнале после ответа о Вере', () => {
  assert.ok(!ids({}, { sheriffJob: true }).includes('rf_den'), 'пока ищут Веру — их ведёт цель главы');
  assert.equal(one('rf_den', {}, { veraInfo: true, sheriffJob: true }).step, 'den');
  assert.equal(one('rf_den', {}, { veraInfo: true, sheriffJob: true, sheriffDone: true }).step, 'back');
});
