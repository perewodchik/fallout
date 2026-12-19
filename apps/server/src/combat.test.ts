// Бой на сервере: попадание с лаг-компенсацией, убийство, опыт, нокдаун и ревайв.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom, bodyOf } from './WorldRoom.ts';
import * as shared from '@db/shared';
WorldRoom.saveDir = null;   // тесты не пишут сохранения на диск
import { ENEMIES, PS, ES, DEFAULT_LOOK, DEFAULT_PROFILE, REVIVE_TIME, SERVER_HZ } from '@db/shared';

/** Комната без сети: вызываем методы напрямую */
function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();   // песочница: сразу с пистолетом, без сценария
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };

test('выстрел в гуля: попадание, 4 выстрела — убит, опыт обоим', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6; a.s.y = 0;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0]; e.x = 0; e.z = 0;
  run(r, 0.2);
  e.x = 0; e.z = 0; e.hist = []; run(r, 0.1);
  let fx: any[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') fx.push(...m.fx); };
  for (let i = 0; i < 4; i++) { r.fire('A', { o: [0, 1.4, 6], d: [0, 0, -1], vt: r.now() }); a.nextShot = 0; run(r, 0.05); e.x = 0; e.z = 0; }
  assert.ok(fx.some(f => f.k === 'hit' && f.kill), 'гуль убит');
  assert.equal(e.state, ES.Dead);
  assert.equal(r.players.get('B').xp, ENEMIES.ghoul.xp, 'опыт и напарнику');
  assert.equal(a.ammo, 8);
});

test('лаг-компенсация: попадание туда, где гуль был 200 мс назад', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0];
  // гуль стоит, потом идёт вбок по x 15 тиков (0,5 с) по 0,15 м
  e.x = 0; e.z = 0; e.state = ES.Idle;
  for (let i = 0; i < 6; i++) r.update();
  const xs: number[] = [];
  for (let i = 0; i < 15; i++) { e.x += 0.15; e.z = 0; r.update(); xs.push(e.x); }
  const ago = 6, vt = r.now() - ago * (1000 / SERVER_HZ), px = e.hist[e.hist.length - 1 - ago + 1]?.x ?? xs[xs.length - 1 - ago];
  const before = e.hp;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt });
  assert.ok(e.hp < before, `попал по позиции 200 мс назад (x=${px.toFixed(2)}, сейчас ${e.x.toFixed(2)})`);
  a.nextShot = 0; const hp2 = e.hp;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt: r.now() - 5000 });   // слишком старое время обрезается до 350 мс — там гуля уже нет
  assert.equal(e.hp, hp2);
  a.nextShot = 0;
  r.fire('A', { o: [px, 1.4, 6], d: [0, 0, -1], vt: r.now() });          // без компенсации — мимо: гуль уже ушёл
  assert.equal(e.hp, hp2);
});

test('нокдаун и ревайв напарником', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  r.hurt(a, 1000, 1);
  assert.equal(a.state, PS.Down);
  b.s.x = a.s.x + 1; b.s.z = a.s.z; b.reviveHeld = 1;
  run(r, REVIVE_TIME + 0.2);
  assert.equal(a.state, PS.Ok); assert.equal(a.hp, Math.round(a.maxHp * 0.25));
  // никто не поднял — «смерть» и возрождение у входа с полным ХП
  b.reviveHeld = 0; r.hurt(a, 1000, 1); run(r, 30 + 6 + 0.5);
  assert.equal(a.state, PS.Ok); assert.equal(a.hp, a.maxHp);
});

test('мусорный выстрел и выстрел издалека отклоняются', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A');
  r.fire('A', { o: 'x', d: [0, 0, 0] }); r.fire('A', { o: [50, 1, 50], d: [0, 0, -1] }); r.fire('A', null);
  assert.equal(a.ammo, 12);
});

test('пинок: гуль отлетает и оглушён, напарник отталкивается без урона', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  a.s.x = 0; a.s.z = 0; b.s.x = 3; b.s.z = 0;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0]; e.x = 0; e.z = -1.2;
  const wait = (s: number) => { for (let i = 0; i < s * SERVER_HZ; i++) r.update(); };
  r.kick('A', 0); assert.equal(e.hp, e.maxHp, 'нога ещё летит'); wait(0.25);   // yaw 0 — смотрит в −z
  assert.ok(e.stun > 0.5); assert.ok(e.hp < e.maxHp);
  const h = e.hp; r.kick('A', 0); wait(0.4); assert.equal(e.hp, h, 'второй пинок — после перезарядки');
  assert.ok(e.z < -1.9 && e.z > -2.9, `сдвинулся примерно на метр, не улетел: ${e.z}`); e.x = 9;
  a.kickCd = 0; b.s.x = 0; b.s.z = -1; const hp = b.hp;
  r.kick('A', 0); wait(0.3); assert.ok(b.s.z < -1.8, 'напарник отлетел'); assert.equal(b.hp, hp);
});

test('граната: взрыв ранит гулей в радиусе и слегка — своих', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6;
  r.spawn(ENEMIES.ghoul, 1); r.spawn(ENEMIES.ghoul, 1);
  const [near, far] = r.enemies; near.x = 0; near.z = 0; far.x = 0; far.z = -15; near.stun = far.stun = 10;   // стоят на месте
  let boom: any = null; r.broadcast = (t: string, m: any) => { if (t === 'fx') boom = m.fx.find((f: any) => f.k === 'boom') ?? boom; };
  r.throwNade('A', { d: [0, 0.15, -1], power: 0.62 });
  assert.equal(a.inv.nade, 1, 'граната ушла из инвентаря');
  run(r, 3);
  assert.ok(boom, 'взорвалась');
  assert.ok(Math.hypot(boom.x, boom.z) < 3, `упала рядом с гулем: ${boom.x}, ${boom.z}`);
  assert.ok(near.hp < near.maxHp, 'ближний ранен'); assert.equal(far.hp, far.maxHp, 'дальний цел');
  assert.equal(a.hp, a.maxHp, 'бросивший далеко — цел');
});

test('Прицел-Пульс: тратит ОД, стреляет очередью; двое по одной цели — синхронный залп', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  a.s.x = -1; a.s.z = 6; b.s.x = 1; b.s.z = 6;
  r.spawn(ENEMIES.ghoul, 3); const e = r.enemies[0]; e.x = 0; e.z = 0; e.state = ES.Idle;
  const fx: any[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') fx.push(...m.fx); };
  const ap0 = a.ap;
  r.startPulse('A', e.id); r.startPulse('B', e.id);
  r.update();
  assert.ok(a.ap < ap0 - 60, 'ОД потрачены');
  assert.ok(fx.some(f => f.k === 'sync'), 'синхронный залп');
  run(r, 1.5);
  assert.equal(fx.filter(f => f.k === 'shot').length, 8, 'по 4 выстрела');
  assert.equal(a.pulse, null); assert.equal(a.ammo, 8);
});

test('перенос раненого: поднять, нести медленнее, положить и поднять ревайвом', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  r.hurt(b, 9999, 1); b.s.x = a.s.x + 1; b.s.z = a.s.z;
  r.carry('A');
  assert.equal(a.carrying, 'B'); assert.equal(b.carriedBy, 'A');
  let seq = 0; const z0 = a.s.z;
  for (let i = 0; i < 30; i++) { a.queue.push({ seq: ++seq, mx: 0, mz: -1, yaw: 0, jump: false, sprint: true, crouch: false }, { seq: ++seq, mx: 0, mz: -1, yaw: 0, jump: false, sprint: true, crouch: false }); r.update(); }
  const moved = z0 - a.s.z;
  assert.ok(moved > 1.5 && moved < 3.4 * 0.75, `несёт медленнее и без спринта: ${moved.toFixed(2)} м за 1 с`);
  assert.ok(Math.abs(b.s.z - a.s.z) < 0.01 && b.s.y > 1, 'раненый на плече');
  r.carry('A');
  assert.equal(a.carrying, ''); assert.ok(b.s.y < 0.1, 'положил');
  a.reviveHeld = 1; run(r, 4.3);
  assert.equal(b.state, PS.Ok);
});

test('инвентарь: перезарядка из запаса, стимулятор, лут с охранника и из шкафчика, автоподбор патронов', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A');
  assert.equal(a.inv.ammo10, 48); assert.equal(a.inv.nade, 2);
  a.ammo = 0; r.reload('A'); run(r, 2); assert.equal(a.ammo, 12); assert.equal(a.inv.ammo10, 36);
  a.inv.ammo10 = 0; a.ammo = 3; r.reload('A'); run(r, 2); assert.equal(a.ammo, 3, 'без запаса — не перезарядиться');
  a.hp = 50; r.useItem('A', 'stim'); run(r, 2.5); assert.ok(a.hp > 50 + 60, `вылечился: ${a.hp}`); assert.equal(a.inv.stim ?? 0, 0);
  // шкафчик: у каждого своё содержимое, второй раз пусто
  a.s.x = -16.4; a.s.z = 13.5; r.loot('A', 'locker_post1'); assert.ok(a.inv.ammo10 >= 12); const n = a.inv.ammo10; r.loot('A', 'locker_post1'); assert.equal(a.inv.ammo10, n);
  // охранник убит → сумка; патроны подбираются сами, остальное — E
  const g = r.spawnAt(ENEMIES.guard, 0, 5); r.damageEnemy(a, g, 9999, 'торс', false);
  assert.equal(r.drops.length, 1);
  a.s.x = 0; a.s.z = 5.5; const before = a.inv.ammo10; run(r, 0.1); assert.ok(a.inv.ammo10 > before, 'автоподбор патронов');
  if (r.drops.length) { r.loot('A', `drop:${r.drops[0].id}`); assert.equal(r.drops.length, 0); }
});

test('передача предметов: рядом — да, далеко и ключевое — нет', () => {
  const { r, join } = room(); join('A'); join('B');
  const a = r.players.get('A'), b = r.players.get('B');
  a.s.x = 0; a.s.z = 0; b.s.x = 2; b.s.z = 0;
  r.giveItem('A', 'stim', 'B'); assert.equal(a.inv.stim ?? 0, 0); assert.equal(b.inv.stim, 2);
  r.giveItem('A', 'ammo10', 'B'); assert.equal(b.inv.ammo10, 60);
  a.inv.tape1 = 1;   // ключевая вещь: в песочнице нет пролога, а в стартовом наборе кассеты Веры № 1 больше нет (её находят в серверной, M00)
  r.giveItem('A', 'tape1', 'B'); assert.equal(b.inv.tape1 ?? 0, 0, 'кассета не передаётся'); assert.equal(a.inv.tape1, 1);
  b.s.x = 20; r.giveItem('A', 'ammo10', 'B'); assert.equal(a.inv.ammo10, 36, 'далеко');
});

test('попадание по экрану стрелка: засчитывается рядом с телом и поверх низкого ящика, но не издалека и не сквозь стену', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 6; a.s.y = 0;
  r.spawn(ENEMIES.ghoul, 1); const e = r.enemies[0]; e.x = 0; e.z = 0; e.state = ES.Idle; e.stun = 99; e.hp = e.maxHp = 900;
  for (let i = 0; i < 4; i++) { e.x = 0; e.z = 0; r.update(); }
  const shoot = (o: number[], d: number[], h?: unknown) => { const hp = e.hp; a.nextShot = 0; a.ammo = 12; r.fire('A', { o, d, vt: r.now(), h }); return hp - e.hp; };
  assert.equal(shoot([0.6, 1.2, 6], [0, 0, -1]), 0, 'без подсказки — мимо');
  assert.ok(shoot([0.6, 1.2, 6], [0, 0, -1], [[e.id, 1.2]]) > 0, 'рядом с телом — верим экрану');
  assert.equal(shoot([2.5, 1.2, 6], [0, 0, -1], [[e.id, 1.2]]), 0, 'в стороне — нет');
  assert.ok(shoot([0, 1.2, 6], [0, 0, -1]) > 0);
  const { WORLD } = shared; const wall = { x: 0, z: 3, w: 4, d: 0.4, h: 3, kind: 'wall' as const }; WORLD.boxes.push(wall);
  assert.equal(shoot([0, 1.2, 6], [0, 0, -1], [[e.id, 1.2]]), 0, 'стена держит'); wall.h = 1.3;
  assert.ok(shoot([0, 1.2, 6], [0, 0, -1], [[e.id, 1.2]]) > 0, 'край низкого ящика не мешает'); WORLD.boxes.splice(WORLD.boxes.indexOf(wall), 1);
});
test('выстрелы, пришедшие пачкой из-за сети, не теряются', () => {
  const { r, join } = room(); join('A'); const a = r.players.get('A'); run(r, 1); const was = a.ammo;
  for (let i = 0; i < 2; i++) r.fire('A', { o: [a.s.x, 1.4, a.s.z], d: [0, 0, -1], vt: r.now() });
  assert.equal(was - a.ammo, 2);
});
test('дрона бьём туда, где он нарисован: высота полёта — середина корпуса', () => {
  const d = ENEMIES.drone, [, , base] = bodyOf(d); assert.ok(Math.abs(base + d.h! / 2 - d.fly!) < 1e-9); assert.equal(bodyOf(ENEMIES.raider_tower)[2], 3.2);
});
test('вернулся новой вкладкой — своё место в отряде, а не гость', () => {
  const { r, join } = room(); join('A'); const a = r.players.get('A'); a.heroId = 'h1'; a.s.x = 1.5; a.client = { sessionId: 'A', send: () => {} }; r.allowReconnection = () => Promise.resolve(); r.onDrop(a.client);
  r.onJoin({ sessionId: 'B', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: 'h1' });
  assert.equal(r.players.size, 1); assert.equal(r.players.get('B').slot, 0); assert.equal(r.players.get('B').s.x, 1.5);
});
