// Цель внутри убежищ (189-17): каждый шаг — глагол и место, метка на своём уровне и своём ярусе, конец дела — null
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelAt, vaultHere, V156, V189, type SideQuest } from './index.ts';

const at = (x: number, z: number, flags: Record<string, unknown> = {}, dream?: any): SideQuest | null => {
  const q = vaultHere({ x, z }, { flag: k => flags[k], worldTime: 12 * 60, dream });
  if (q) { assert.ok(q.goal.length > 10, q.step); for (const [a] of q.at) assert.equal(levelAt(a), levelAt(x), `${q.id}/${q.step}: метка на другом уровне`); }
  return q;
};
/** Пройти шаги по одному флагу и сверить их порядок */
const walk = (x: number, z: number, steps: [string | null, Record<string, unknown>][]) => { const f: Record<string, unknown> = {}; for (const [step, add] of steps) { assert.equal(at(x, z, f)?.step ?? null, step, JSON.stringify(f)); Object.assign(f, add); } };

test('на поверхности и в Убежище 67 своей цели нет', () => { for (const x of [0, 90, 160, 587]) assert.equal(at(x, 0), null); });
test('156: портрет → улики → совет → дела жителей → всё', () => {
  assert.equal(at(1545, 0)!.step, 'portrait');
  walk(1578, 0, [['clues', { v156_clue_reel: true }], ['council', { v156_door: 'open' }], ['portraits', { v156_portraits: true }], ['coffee', { v156_coffee: true }], ['bullies', { v156_bullies: true }], ['soil', { v156_soil: true }], [null, {}]]);
});
test('156, 189: с другого яруса метка ведёт к лестнице', () => {
  const q = at(1720, 0, { v156_clue_reel: true })!; assert.deepEqual(q.at, [V156.stairs.vault_156_up3.at]);
  const s = at(1790, -50)!; assert.deepEqual(s.at, [V189.stairs.vault_189_down1.at]);
  assert.deepEqual(at(1790, 0, { v189_automat: 'fair' })!.at, [V189.stairs.vault_189_crack.at]);
});
test('174: фильтр → Рябова → колокол → письма → ярус «Д» → всё', () => {
  walk(3525, 0, [['heart', { v174_fixing: true }], ['filter', { v174_fixing: false, v174_filter_fixed: true }], ['ryabova', { v174_bell_ok: true }], ['bell', { v174_open: true, v174_door: 'open' }], ['letters', { v174_letters_taken: true }], ['mail', { v174_mail: true }],
    ['nz', { v174_nz_open: true, v174_crack: true }], ['deck', { v174_know_d: true }], ['truth', { v174_deck_d: 'truth' }], [null, {}]]);
});
test('189: улики → разоблачение → бетонный ярус → Фрол → всё', () => {
  walk(1790, 0, [['proof', { v189_evidence_count: 2 }], ['expose2', { v189_automat: 'fair' }], ['concrete', { v189_part_held: true }], ['frol', { v189_concrete: true }], [null, {}]]);
});
test('163: капсула наяву, шаги лагеря во сне, узлы при сбое', () => {
  walk(2840, 0, [['pod', { v163_glitch: true, v163_node0: true, v163_node2: true }], ['nodes2', { v163_outcome: 'freed' }], [null, {}]]);
  walk(3050, 0, [['pass', { v163_pass: true }], ['compot', { v163_compot: true }], ['dudkin', { v163_met_dudkin: true }], ['how', { v163_closing: true }], ['guests', {}]]);
  const f = { v163_pass: true, v163_compot: true, v163_met_dudkin: true, v163_closing: true };
  assert.equal(at(3050, 0, f, { helpedGuests: [1, 2, 3, 4, 5, 6, 7, 8], fireItems: ['song'] })!.step, 'items');
  assert.equal(at(3050, 0, f, { helpedGuests: [1, 2, 3, 4, 5, 6, 7, 8], fireItems: ['a', 'b', 'c', 'd', 'e'] })!.step, 'bonfire');
});
