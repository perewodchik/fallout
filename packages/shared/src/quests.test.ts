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

test('L01: в журнале показывается остаток дней таймера до развязки', () => {
  const q = one('l01', { l01_started: true, izdelie_bomb: 'sleep', l01_days_left: 6 });
  assert.match(q.goal, /6/);
  assert.ok(q.log?.some(x => x.includes('6')));
  assert.ok(q.ways?.some(([, t]) => t.includes('6')));
});

test('M03, M06, M07, M08: полноценные сюжетные записи в журнале и на компасе', () => {
  // M03 «Пожарный пикап»
  assert.ok(!ids({}, {}).includes('m03'));
  const m03a = one('m03', {}, { m03_started: true }); assert.equal(m03a.step, 'parts_0'); assert.equal(m03a.at.length, 3);
  const m03b = one('m03', {}, { m03_started: true, m03_wheel: true, m03_battery: true, m03_fuel: true }); assert.equal(m03b.step, 'repair');
  const m03c = one('m03', {}, { m03_started: true, m03_fixed: true }); assert.equal(m03c.step, 'drive');
  assert.ok(one('m03', {}, { m03_done: true }).done);

  // M06 «Своя заправка»
  assert.equal(one('m06', {}, { m06_started: true }).step, 'clear');
  assert.equal(one('m06', {}, { m06_started: true, m06_cleared: true }).step, 'build');
  assert.equal(one('m06', {}, { m06_started: true, m06_cleared: true, m06_built: true }).step, 'sign');
  assert.equal(one('m06', {}, { m06_started: true, m06_cleared: true, m06_built: true, m06_raid_active: true }).step, 'raid');
  assert.ok(one('m06', {}, { m06_done: true, m06_cook: true }).done);

  // M07 «Король Покрышек»
  const m07a = one('m07', {}, { m07_started: true }); assert.equal(m07a.step, 'choose'); assert.equal(m07a.at.length, 3);
  assert.equal(one('m07', { m07_race_cp: 2 }, { m07_started: true, m07_race_active: true }).step, 'race_2');
  assert.equal(one('m07', {}, { m07_started: true, wheel_ally: true }).step, 'truck');
  assert.equal(one('m07', {}, { m07_started: true, kingDead: true }).step, 'heir');
  assert.equal(one('m07', {}, { m07_done: true, king_job: true }).step, 'done', 'Король жив — награды за него нет');
  assert.equal(one('m07', {}, { m07_done: true, king_job: true, kingDead: true }).step, 'bounty');
  assert.ok(one('m07', { m07_outcome: 'race' }, { m07_done: true }).done);

  // M08 «Кассеты Веры»
  assert.ok(!ids({}, {}).includes('m08'));
  const m08a = one('m08', {}, { m00_tape: true, tape2: true }); assert.equal(m08a.step, 'tapes_2'); assert.equal(m08a.at.length, 4);
  const m08done = one('m08', {}, { m00_tape: true, tape2: true, m08_tape3: true, volna_tape: true, m08_tape5: true, m08_tape6: true, m08_code_ready: true });
  assert.ok(m08done.done);
});

test('убежища 156, 174, 189 и 163 появляются в общем журнале QUESTS и дают метки на компас', () => {
  const q156 = sideQuests({ flags: {}, vaults: { flags: { v156_found: true, v156_door: 'closed' } } }).find(q => q.id === 'v156')!;
  assert.ok(q156); assert.equal(q156.step, 'council'); assert.equal(q156.at.length, 1);
  assert.ok(sideQuests({ flags: {}, vaults: { flags: { v156_found: true, v156_door: 'open' } } }).find(q => q.id === 'v156')!.done);

  const q174 = sideQuests({ flags: {}, vaults: { flags: { v174_open: true, v174_days_left: 4, v174_door: 'closed' } } }).find(q => q.id === 'v174')!;
  assert.ok(q174); assert.match(q174.goal, /4/); assert.equal(q174.at.length, 1);

  const q189 = sideQuests({ flags: {}, vaults: { flags: { v189_weapons_checked: true, v189_automat: 'rigged_spades' } } }).find(q => q.id === 'v189')!;
  assert.ok(q189); assert.equal(q189.step, 'automat'); assert.equal(q189.at.length, 1);
  assert.ok(sideQuests({ flags: {}, vaults: { flags: { v189_weapons_checked: true, v189_automat: 'fair' } } }).find(q => q.id === 'v189')!.done);

  const q163 = sideQuests({ flags: {}, vaults: { flags: { v163_arrival: true, v163_outcome: 'none' } } }).find(q => q.id === 'v163')!;
  assert.ok(q163); assert.equal(q163.step, 'dream'); assert.equal(q163.at.length, 1);
  assert.ok(sideQuests({ flags: {}, vaults: { flags: { v163_arrival: true, v163_outcome: 'freed' } } }).find(q => q.id === 'v163')!.done);
});
