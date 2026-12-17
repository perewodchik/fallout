// Тесты M6.5 П2: «Голоса Медногорска» — 12 плёнок + плёнка Зотова + 5 записей журнала, достижимость, починка и «на громкую».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WorldRoom } from './WorldRoom.ts';
import {
  DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, SURF, WORLD,
  VOICE_TAPES, ZOTOV_JOURNALS, COLLECTIBLE_TAPE_IDS, tapeById, tapeDisplayText, type Box,
} from '@db/shared';

const inside = (x: number, z: number, b: Box, pad = 0.25) =>
  Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad;

function mkRoom(dir: string | null = null) {
  WorldRoom.saveDir = dir; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  r.onCreate();
  const join = (id: string, profile: any = DEFAULT_PROFILE, heroId = '') =>
    r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile, heroId });
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };

test('П2: все 12 плёнок, плёнка Зотова и 5 записей журнала в границах долины и достижимы (не внутри стен)', () => {
  assert.equal(COLLECTIBLE_TAPE_IDS.length, 12);
  assert.equal(ZOTOV_JOURNALS.length, 5);
  const solid = WORLD.boxes.filter(b => b.x > 250 && b.kind !== 'bound' && b.kind !== 'water' && (b.y ?? 0) < 1.8);
  for (const t of VOICE_TAPES) {
    if (t.x === undefined || t.z === undefined) continue;
    assert.ok(t.x > SURF.x0 && t.x < SURF.x1 && t.z > SURF.z0 && t.z < SURF.z1, `плёнка ${t.id} в границах`);
    assert.ok(!solid.some(b => inside(t.x!, t.z!, b)), `плёнка ${t.id} (${t.x},${t.z}) не в стене`);
  }
  for (const j of ZOTOV_JOURNALS) {
    assert.ok(j.x > SURF.x0 && j.x < SURF.x1 && j.z > SURF.z0 && j.z < SURF.z1, `журнал ${j.id} в границах`);
    assert.ok(!solid.some(b => inside(j.x, j.z, b)), `журнал ${j.id} (${j.x},${j.z}) не в стене`);
  }
});

test('П2: повреждённая плёнка Зотова чинится катушкой или Ремонтом 40 и выдаёт пропуск «Солнце-2»', () => {
  const { r, join } = mkRoom();
  const lowRep = { stats: { СИЛ: 6, ВОС: 5, ВЫН: 6, ИНТ: 4, ХАР: 6, ЛОВ: 7, УДЧ: 6 }, tags: ['Красноречие', 'Торговля', 'Вождение'], bg: 1 };
  const highRep = DEFAULT_PROFILE; // Ремонт 41 (профильный + Сын/дочь инженера)
  join('A', lowRep); join('B', highRep);
  const a = r.players.get('A'), b = r.players.get('B'), zt = tapeById('zotov_tape')!;
  put(a, zt.x!, zt.z!);
  r.mission.startUse(a, 'tape_zotov_tape'); run(r, 1);
  assert.ok(r.legends.tapes.found.includes('zotov_tape'));
  assert.ok(tapeDisplayText(zt, false).includes('треск'), 'без починки слышны провалы');

  // Без Ремонта 40 и без катушки — отказ
  assert.equal(r.legends.repairTape(a, 'zotov_tape'), false);
  assert.ok(!a.inv.reactor_card);

  // С катушкой от Пыля — чинится и выдаёт магнитный пропуск «Солнце-2»
  a.inv.tape_spool = 1;
  assert.equal(r.legends.repairTape(a, 'zotov_tape'), true);
  assert.equal(a.inv.tape_spool ?? 0, 0);
  assert.equal(a.inv.reactor_card, 1);
  assert.equal(r.legends.get('zotov_tape_repaired'), true);
  assert.ok(tapeDisplayText(zt, true).includes('Солнце-2'), 'после починки текст полный');

  // Игрок с Ремонтом >= 40 чинит повреждённую плёнку без катушки
  r.legends.findTape(b, 'voice_04');
  assert.equal(r.legends.repairTape(b, 'voice_04'), true);
  assert.ok(r.legends.tapes.repaired.includes('voice_04'));

  // Громкое проигрывание отправляет реплику в эфир отряда
  r.fx.length = 0;
  assert.equal(r.legends.playTape(a, 'zotov_tape', true), true);
  assert.ok(r.legends.tapes.listened.includes('zotov_tape'));
  assert.ok(r.fx.some((x: any) => x.k === 'say' && x.who.includes('Зотов') && x.text.includes('Солнце-2')));
});

test('П2: сбор всех 12 «Голосов Медногорска» открывает финальную запись Зотова и переживает перезапуск', () => {
  const dir = mkdtempSync(join(tmpdir(), 'db-tapes-'));
  const a = mkRoom(dir);
  a.join('A', DEFAULT_PROFILE, 'hero-tape-1111');
  const p = a.r.players.get('A');
  for (const id of COLLECTIBLE_TAPE_IDS) a.r.legends.findTape(p, id);
  assert.ok(a.r.legends.tapes.found.includes('zotov_final'), 'финальная запись Зотова открылась');
  assert.equal(a.r.legends.get('mednogorsk_all_tapes'), true);
  a.r.onDispose();

  const b = mkRoom(dir);
  b.join('A2', DEFAULT_PROFILE, 'hero-tape-1111');
  assert.equal(b.r.legends.tapes.found.length, 13);
  assert.ok(b.r.legends.tapes.found.includes('zotov_final'));
  WorldRoom.saveDir = null;
});
