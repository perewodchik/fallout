// Машины Купола и третий путь наверх: турели у гермодвери (молчат при разговоре с Хватом, стреляют на стадии двери, взлом — за отряд),
// робот-уборщик «Пылесос» (патруль, тревога, взлом — «чистит» охрану, аварийный стоп), перегрузка реактора (таймер, эвакуация, лестница).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, PS, ES, ENEMIES, S, REACTOR_TIME, REACTOR_RETRY, rideTime, INTERACT, skillValue } from '@db/shared';

const SCI = { stats: { СИЛ: 4, ВОС: 5, ВЫН: 5, ИНТ: 10, ХАР: 6, ЛОВ: 5, УДЧ: 5 }, tags: ['Наука', 'Взлом', 'Красноречие'], bg: 2 };
function room(start: number) {
  const r = new WorldRoom() as any;
  const sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, m]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
  const join = (id: string, profile: any = DEFAULT_PROFILE) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile });
  return { r, join, sent };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const fx = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx);
const place = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, vx: 0, vz: 0 }; };
const turrets = (r: any) => r.enemies.filter((e: any) => e.def.id === 'turret' && e.state !== ES.Dead);
/** Взломать терминал: «Подбор слова» — сразу верное слово */
function hack(r: any, p: any, id: string) {
  const m = r.mission; m.startUse(p, id); run(r, 0.05);
  assert.ok(m.hack?.open, `открылся взлом ${id}`); m.guess(p, m.hack.password); run(r, 0.1);
}

test('профиль учёного проходит проверки Науки 30 и 40', () => {
  assert.ok(skillValue(SCI as any, 'Наука') >= 40, `Наука ${skillValue(SCI as any, 'Наука')}`);
});

test('турели: молчат при Хвате и до рычага, с первой волной стреляют, взлом — бьют охрану', () => {
  const { r, join } = room(S.hvat); join('A', SCI);
  const m = r.mission, a = r.players.get('A');
  assert.equal(turrets(r).length, 2, 'две турели у двери');
  assert.ok(turrets(r).every((e: any) => e.passive), 'пока идёт разговор — молчат');
  // сдача Хвата: охрана уходит, турели остаются и включаются на стадии двери
  m.dlg = null; m.hvat = 'surrender';
  for (const e of r.enemies) if (e.passive && !e.def.robot) e.leaving = true;
  m.setStage(S.door);
  assert.ok(turrets(r).every((e: any) => e.passive && !e.leaving), 'турели остались и ждут');
  m.activateTurrets();   // то же делает первая волна у рычага
  assert.ok(turrets(r).every((e: any) => !e.passive), 'турели в бою');
  place(a, 4.6, -8.8); a.hp = a.maxHp; run(r, 6);
  assert.ok(a.hp < a.maxHp || a.state === PS.Down, 'турели бьют того, кто у рычага');
  // взлом терминала у восточной стены
  a.state = PS.Ok; a.hp = a.maxHp; place(a, 16.9, -6);
  hack(r, a, 'turret_term');
  assert.ok(m.flags.turrets && turrets(r).every((e: any) => e.ally), 'турели за отряд');
  const g = r.spawnAt(ENEMIES.guard, 0, -6); const hp0 = g.hp;
  place(a, -16, 9); run(r, 6);
  assert.ok(g.hp < hp0 || g.state === ES.Dead, `турели стреляют по охране: ${g.hp}/${hp0}`);
  // свои турели неуязвимы для отряда
  const t = turrets(r)[0]; assert.equal(r.damageEnemy(a, t, 999, 'торс', false), false); assert.ok(t.hp > 0);
});

test('турели: после перезапуска стадии двери — снова на месте, взломанные — снова свои', () => {
  const { r, join } = room(S.door); join('A', SCI);
  const m = r.mission;
  assert.equal(turrets(r).length, 2); assert.ok(turrets(r).every((e: any) => e.passive && !e.ally));
  // рычаг: первая волна будит турели
  const a = r.players.get('A'); m.flags.unlocked = true; const lv = INTERACT.find(i => i.id === 'lever')!; place(a, lv.x, lv.z);
  m.startUse(a, 'lever'); run(r, 2);
  assert.ok(turrets(r).every((e: any) => !e.passive), 'с первой волной — огонь');
  m.flags.turrets = true; m.resetStage();
  assert.equal(turrets(r).length, 2); assert.ok(turrets(r).every((e: any) => e.ally));
});

test('«Пылесос»: патрулирует коридор, замечает жителя впереди и зовёт охрану; пригнувшегося — нет', () => {
  const { r, join, sent } = room(S.rooms); join('A');
  const m = r.mission, a = r.players.get('A'), v = m.vacuum();
  assert.ok(v, 'робот на жилом уровне');
  place(a, 141.5, 0); run(r, 2);
  assert.ok(v.x > 150, `едет по маршруту: ${v.x.toFixed(1)}`);
  // пригнулся прямо по курсу — не замечает
  place(a, v.x + 2.5, v.z); a.crouch = true; r.update(); assert.ok(!m.flags.vacuumAlarm, 'пригнувшегося не видит');
  a.crouch = false; place(a, v.x + 2.5, v.z); run(r, 0.2);
  assert.ok(m.flags.vacuumAlarm && m.flags.l2guards, 'тревога и охрана');
  assert.ok(fx(sent).some((f: any) => f.k === 'say' && f.who === 'Пылесос'));
  assert.ok(r.enemies.some((e: any) => e.def.id === 'guard'));
});

test('«Пылесос»: взлом (Наука 20) — гоняет охрану; аварийный стоп — просто встаёт', () => {
  {
    const { r, join } = room(S.rooms); join('A', SCI);
    const m = r.mission, a = r.players.get('A'), v = m.vacuum();
    place(a, v.x, v.z + 1); run(r, 0.05);
    const it = INTERACT.find(i => i.id === 'vacuum')!; place(a, it.x, it.z + 1);
    m.startUse(a, 'vacuum'); run(r, 3.3);
    assert.ok(v.ally && m.flags.vacuumAlly, 'робот за отряд');
    const g = r.spawnAt(ENEMIES.guard, v.x + 4, v.z); const hp0 = g.hp;
    run(r, 5);
    assert.ok(g.hp < hp0, `«чистит» охранника: ${g.hp}/${hp0}`);
  }
  {
    const { r, join } = room(S.rooms); join('B');
    const m = r.mission, b = r.players.get('B'), v = m.vacuum();
    run(r, 0.05); const it = INTERACT.find(i => i.id === 'vacuum')!; place(b, it.x, it.z + 1);
    m.startUse(b, 'vacuum'); run(r, 2.3);
    assert.ok(v.off && !v.ally, 'выключен аварийной кнопкой'); const x = v.x; run(r, 2); assert.equal(v.x, x, 'стоит');
  }
});

test('реактор: перегрузка — таймер, меньше охраны, аварийная лестница на пост; не успели — чекпоинт и ещё 2 минуты', () => {
  const { r, join } = room(S.path); join('A', SCI);
  const m = r.mission, a = r.players.get('A');
  assert.equal(m.reactorLeft(), undefined);
  // без перегрузки лестница не пускает
  place(a, 98.6, 18.6); m.startUse(a, 'reactor_ladder'); run(r, 0.1); assert.ok(a.s.x > 90, 'лестница закрыта');
  place(a, 90.6, 18.3); m.startUse(a, 'reactor_term'); run(r, 5.3);
  assert.ok(m.flags.reactor); assert.ok(Math.abs(m.reactorLeft() - REACTOR_TIME) < 1, `таймер ${m.reactorLeft()}`);
  place(a, 98.6, 18.6); m.startUse(a, 'reactor_ladder'); run(r, rideTime('reactor_ladder') + 0.1);
  assert.ok(a.s.x < 0 && a.s.z > 11, 'на посту охраны уровня 1'); assert.equal(m.stage, S.code);
  assert.ok(!r.enemies.some((e: any) => e.def.id === 'guard'), 'лифтовой засады нет — охрана на эвакуации');
  m.setStage(S.hvat);
  assert.equal(r.enemies.filter((e: any) => e.def.id === 'guard').length, 2, 'на посту у Хвата — двое вместо трёх (соло)');
  // время вышло
  m.reactorAt = m.t + 0.05; const wipe = m.wipe; run(r, 0.2);
  assert.equal(m.wipe, wipe + 1, 'взрыв — перезапуск этапа');
  assert.ok(Math.abs(m.reactorLeft() - REACTOR_RETRY) < 1, 'аварийные стержни: ещё 2 минуты');
});
