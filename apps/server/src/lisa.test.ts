// Лиза-компаньон: появляется после выбора у доктора, ходит за отрядом и держится за спиной, догоняет между уровнями,
// лечит упавшего раз в 60 с, ранена — поднимают или несут; реплика для Хвата — только если она рядом; выход — только с ней.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, PS, ES, ENEMIES, LISA, REVIVE_TIME, S, levelAt } from '@db/shared';

function room(start: number = S.med) {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const place = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
/** Взять Лизу у доктора */
function takeLisa(r: any) {
  const m = r.mission, a = r.players.get('A');
  place(a, 169, 5); m.startUse(a, 'doctor'); m.choose(a, 0); run(r, 4.2);
  assert.ok(m.flags.lisa && m.lisa, 'Лиза с отрядом'); assert.equal(m.stage, S.path);
  return m.lisa;
}

test('Лиза идёт за отрядом и держится за спиной, без врагов — рядом', () => {
  const { r, join } = room(); join('A'); join('B');
  const l = takeLisa(r), a = r.players.get('A'), b = r.players.get('B');
  place(a, 150, 0); place(b, 151, 0.8);
  run(r, 8);
  const d = Math.min(...[a, b].map((p: any) => Math.hypot(l.s.x - p.s.x, l.s.z - p.s.z)));
  assert.ok(d < LISA.keep + 1.5 && d > 1, `Лиза рядом с отрядом: ${d.toFixed(1)} м (${l.s.x.toFixed(1)}, ${l.s.z.toFixed(1)})`);
  // враг с запада: Лиза уходит на восточную сторону от ближайшего игрока
  r.spawnAt(ENEMIES.guard, 142, 0);
  place(a, 150, 0); place(b, 150.5, 1); run(r, 2.5);
  assert.ok(l.s.x > a.s.x, `за спиной (дальше от врага): Лиза ${l.s.x.toFixed(1)}, игрок ${a.s.x.toFixed(1)}`);
});

test('Лиза догоняет отряд на другом уровне (лифт / вентиляция)', () => {
  const { r, join, sent } = room(); join('A'); join('B');
  const l = takeLisa(r);
  for (const id of ['A', 'B']) place(r.players.get(id), 0, 16);   // поднялись на уровень 1
  run(r, LISA.catchUp + 0.5);
  assert.equal(levelAt(l.s.x), 1, 'Лиза на уровне 1');
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && f.who === 'Лиза'));
});

test('Лиза лечит упавшего стимулятором, потом ждёт 60 с', () => {
  const { r, join, sent } = room(); join('A'); join('B');
  const l = takeLisa(r), a = r.players.get('A'), b = r.players.get('B');
  place(a, 150, 0); place(b, 155, 0); run(r, 2);
  b.hp = 1; r.hurt(b, 99, -1); assert.equal(b.state, PS.Down);
  run(r, 6);
  assert.equal(b.state, PS.Ok, 'поднялся'); assert.ok(b.hp >= b.maxHp * LISA.healHp - 1);
  assert.ok(fx(sent).some((f: any) => f.k === 'up' && f.id === 'B' && f.by === 'lisa'));
  r.hurt(b, 999, -1); run(r, 10);
  assert.equal(b.state, PS.Down, 'второй раз — не раньше чем через минуту');
});

test('Лизу ранят: лежит; поднимают (E 4 с) или несут на плече; враги её атакуют', () => {
  const { r, join } = room(); join('A'); join('B');
  const l = takeLisa(r), a = r.players.get('A');
  place(a, 150, 0); run(r, 3);
  r.hurt(l, 999, -1); assert.equal(l.state, PS.Down);
  // несём
  place(a, l.s.x + 0.5, l.s.z); r.carry('A');
  assert.equal(a.carrying, 'lisa'); assert.equal(l.carriedBy, 'A');
  place(a, 155, 0); run(r, 0.1);
  assert.ok(Math.abs(l.s.x - 155) < 0.5, 'на плече у несущего');
  r.carry('A'); assert.equal(a.carrying, ''); assert.equal(l.carriedBy, '');
  // поднимаем
  a.reviveHeld = 1; place(a, l.s.x + 0.6, l.s.z);
  run(r, REVIVE_TIME + 0.2);
  assert.equal(l.state, PS.Ok); a.reviveHeld = 0;
  // охрана с дубинкой бьёт Лизу, если она ближе всех
  for (const id of ['A', 'B']) place(r.players.get(id), 175, 0);
  l.reset(150, 0); const g = r.spawnAt(ENEMIES.guardb, 147, 0);
  run(r, 0.3);
  assert.equal(g.target, 'lisa', 'охрана выбрала целью Лизу');
  g.state = ES.Dead;
});

test('Хват: реплика Лизы — только если она на ногах рядом; выход — только с Лизой', () => {
  const { r, join } = room(); join('A'); join('B');
  const l = takeLisa(r), m = r.mission;
  m.flags.code = true; m.setStage(S.hvat);
  for (const id of ['A', 'B']) place(r.players.get(id), 0, 0);
  l.reset(-1, 1);
  const a = r.players.get('A'); place(a, 0, -1); m.startUse(a, 'hvat');
  assert.equal(m.flags.lisaNear, true);
  m.choose(a, 0); run(r, 4.5);
  assert.equal(m.hvat, 'surrender');
  // выход: игроки в пещере, Лиза ранена в атриуме — главу не закончить
  m.setStage(S.exit); r.enemies = [];
  r.hurt(l, 999, -1); l.teleport(0, 5);
  for (const id of ['A', 'B']) place(r.players.get(id), 0, -23);
  run(r, 0.5);
  assert.ok(!m.done, 'без Лизы не уходим');
  l.getUp('A'); l.teleport(0, -23.5); run(r, 0.2);
  assert.ok(m.done, 'вышли вместе');
});

test('Хват: Лиза далеко или ранена — её реплики нет', () => {
  const { r, join } = room(); join('A');
  const l = takeLisa(r), m = r.mission;
  m.flags.code = true; m.setStage(S.hvat);
  l.reset(150, 0);   // осталась на жилом уровне
  const a = r.players.get('A'); place(a, 0, -1); m.startUse(a, 'hvat');
  assert.equal(m.flags.lisaNear, false);
});
