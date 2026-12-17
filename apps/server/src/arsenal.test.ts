// Арсенал и звери (M5): дробь, смена ствола, перезарядка по своим патронам, очереди и прицел врагов, поведение зверей.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { ENEMIES, ES, DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, WEAPONS } from '@db/shared';
import { Wildlife, WILD } from './Fauna.ts';

function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();
  const join = (id: string) => r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, join };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const fxOf = (r: any) => { const fx: any[] = []; r.broadcast = (t: string, m: any) => { if (t === 'fx') fx.push(...m.fx); }; return fx; };

test('смена ствола: магазин убранного запоминается, чужой ствол не достать, выстрел убранным не проходит', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A');
  assert.equal(a.weapon, 'pistol10');
  a.ammo = 4;
  r.switchWeapon('A', 'shotgun');
  assert.equal(a.weapon, 'pistol10', 'дробовика нет в инвентаре');
  a.inv.shotgun = 1; a.inv.shell12 = 16;
  r.switchWeapon('A', 'shotgun');
  assert.equal(a.weapon, 'shotgun'); assert.equal(a.ammo, WEAPONS.shotgun.mag); assert.equal(a.mags.pistol10, 4);
  a.nextShot = 0;
  r.fire('A', { o: [a.s.x, 1.6, a.s.z], d: [0, 0, -1], vt: r.now(), w: 'pistol10' });
  assert.equal(a.ammo, WEAPONS.shotgun.mag, 'выстрел из убранного пистолета отброшен');
  r.switchWeapon('A', 'pistol10');
  assert.equal(a.ammo, 4, 'в пистолете те же 4 патрона');
  assert.equal(a.prevWeapon, 'shotgun');
});

test('дробовик: дробины в конусе ранят, лишние направления отброшены, вблизи сильнее, чем издалека', () => {
  const X = -20, Z = -20;   // открытое место арены: прямой видимости ничего не мешает
  const shoot = (dist: number) => {
    const { r, join } = room(); join('A');
    const a = r.players.get('A'); a.inv.shotgun = 1; a.inv.shell12 = 16; r.switchWeapon('A', 'shotgun'); a.nextShot = 0;
    a.s.x = X; a.s.z = Z + dist; a.s.y = 0; a.profile.stats['УДЧ'] = 0;
    r.spawn(ENEMIES.crab, 1); const e = r.enemies[0]; e.x = X; e.z = Z; e.hp = e.maxHp = 9999; e.hist = [];
    run(r, 0.1); e.x = X; e.z = Z; e.hist = []; a.s.x = X; a.s.z = Z + dist;
    const fx = fxOf(r);
    const ds = Array.from({ length: 7 }, (_, i) => [Math.sin(i) * 0.02, -0.7 / dist, -1]);
    ds.push([1, 0, 0]);   // «дробина» вбок — вне конуса, не засчитывается
    r.fire('A', { o: [X, 1.2, Z + dist], d: [0, -0.7 / dist, -1], ds, vt: r.now(), w: 'shotgun' }); run(r, 0.04);
    const shot = fx.find(f => f.k === 'shot');
    assert.equal(shot.w, 'shotgun');
    assert.ok(shot.es.length <= 7, 'лишние дробины отброшены');
    return 9999 - e.hp;
  };
  const near = shoot(4), far = shoot(28);
  assert.ok(near > 0, 'вблизи попал');
  assert.ok(near > far * 1.3, `вблизи урон заметно выше (${near.toFixed(0)} против ${far.toFixed(0)})`);
});

test('перезарядка: свои патроны у каждого ствола, дробовик заряжается по одному патрону', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.inv.shotgun = 1; a.inv.shell12 = 3; r.switchWeapon('A', 'shotgun');
  a.ammo = 2; const ten = a.inv.ammo10;
  r.reload('A');
  assert.ok(Math.abs(a.reloadT - (0.3 + 3 * WEAPONS.shotgun.reload)) < 0.01, `три патрона по очереди (${a.reloadT})`);
  run(r, a.reloadT + 0.2);
  assert.equal(a.ammo, 5); assert.equal(a.inv.shell12 ?? 0, 0); assert.equal(a.inv.ammo10, ten, 'патроны пистолета не тронуты');
});

test('очередь врага: автоматчик стреляет очередями, снайпер сначала целится (блик)', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 0;
  const smg = r.spawnAt(ENEMIES.raider_smg, 0, 14); smg.fireT = 0; smg.alert = 5;
  const fx = fxOf(r); const shots: number[] = [];
  for (let i = 0; i < SERVER_HZ * 1.2; i++) { r.update(); for (const f of fx.splice(0)) if (f.k === 'eshot' && f.eid === smg.id) shots.push(i); }
  assert.ok(shots.length >= ENEMIES.raider_smg.gun!.burst!, `очередь из ${shots.length}`);
  assert.ok(shots[1] - shots[0] <= 4, 'выстрелы очереди идут подряд');
  smg.state = ES.Dead; smg.t = 0;
  // точка с прямой видимостью до игрока (в арене есть стены)
  let at: [number, number] = [0, 10];
  for (let z = 20; z >= 6; z--) for (const x of [0, 4, -4, 8, -8]) if (r.los(x, z, 0, 0) && at[1] === 10) at = [x, z];
  const sn = r.spawnAt(ENEMIES.raider_rifle, at[0], at[1]); sn.fireT = 0; sn.alert = 5;
  let glint = -1, first = -1;
  for (let i = 0; i < SERVER_HZ * 3 && first < 0; i++) { r.update(); for (const f of fx.splice(0)) { if (f.k === 'glint' && f.eid === sn.id && glint < 0) glint = i; if (f.k === 'eshot' && f.eid === sn.id) first = i; } }
  assert.ok(glint >= 0, 'перед выстрелом виден блик');
  assert.ok(first - glint >= ENEMIES.raider_rifle.gun!.aimT! * SERVER_HZ - 2, 'выстрел — после прицеливания');
});

test('звери: олень убегает от идущего, раненый пёс удирает, на выстрел стая отвечает', () => {
  const { r, join } = room(); join('A');
  const a = r.players.get('A'); a.s.x = 0; a.s.z = 0;
  const deer = r.spawnAt(ENEMIES.deer, 0, 10);
  run(r, 1);
  assert.ok(Math.hypot(deer.x, deer.z) > 14, `олень ушёл подальше (${Math.hypot(deer.x, deer.z).toFixed(1)} м)`);
  const d1 = r.spawnAt(ENEMIES.dog, 30, 0), d2 = r.spawnAt(ENEMIES.dog, 33, 2); d1.tag = d2.tag = 'wild:test';
  r.damageEnemy(a, d1, d1.maxHp * 0.8, 'тело', false);
  assert.ok(d1.fleeT > 0, 'раненый пёс удирает');
  assert.ok(d2.alert > 0, 'стая услышала');
  const x0 = d1.x; run(r, 0.5);
  assert.ok(d1.x > x0, 'бежит прочь от стрелка');
});

test('звери и машины долины: появляются, когда никого рядом, и возвращаются через несколько минут', () => {
  const { r, join } = room(); join('A');
  // на поверхности, далеко от всех стай (лагеря ставятся по свободному месту, так что точку ищем, а не задаём)
  const far = (x: number, z: number) => WILD.every(g => g.at.every(([gx, gz]) => Math.hypot(gx - x, gz - z) > 60));
  let at: [number, number] = [500, 160];
  for (let x = 420; x < 900 && !far(...at); x += 10) for (let z = 60; z < 500; z += 10) if (far(x, z)) { at = [x, z]; break; }
  const a = r.players.get('A'); [a.s.x, a.s.z] = at;
  r.enemies = [];
  const w = new Wildlife(r);
  for (let i = 0; i < SERVER_HZ * 1.1; i++) w.update();
  for (const g of WILD) assert.ok(r.enemies.some((e: any) => e.tag === 'wild:' + g.id), `появились: ${g.id}`);
  const crab = r.enemies.find((e: any) => e.tag === 'wild:crab_w');
  crab.state = ES.Dead; w.onEnemyKilled(crab);
  r.enemies = r.enemies.filter((e: any) => e !== crab);
  for (let i = 0; i < SERVER_HZ * 5; i++) w.update();
  assert.ok(!r.enemies.some((e: any) => e.tag === 'wild:crab_w'), 'рак не воскрес сразу');
  w.wait.set('crab_w', 0);
  for (let i = 0; i < SERVER_HZ * 1.1; i++) w.update();
  assert.ok(r.enemies.some((e: any) => e.tag === 'wild:crab_w'), 'вернулся после паузы');
});
