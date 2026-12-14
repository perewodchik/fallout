// Ближний бой и проходимость: удары ЛКМ, убрать ствол, пинок не пробивает стены, из серверной есть выход; моды всех стволов
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { ENEMIES, DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, WORLD, pushOut, MODS, WEAPONS, gunMods, weaponOf, noiseOf } from '@db/shared';

function room() {
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = true; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, a: r.players.get('A') };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (r: any, x: number, z: number) => { r.spawn(ENEMIES.guardb, 1); const e = r.enemies[r.enemies.length - 1]; e.x = x; e.z = z; return e; };

test('удар ЛКМ: ранит врага впереди, не бьёт за спину и сквозь стену, со стволом в руках не работает', () => {
  const { r, a } = room(); a.s.x = 88; a.s.z = 10; const e = put(r, 89.2, 10);
  const east = -Math.PI / 2;
  r.melee('A', east); assert.equal(e.hp, e.maxHp, 'ствол в руках — удара нет');
  r.putAway('A'); assert.equal(a.weapon, '');
  const hit = (yaw: number) => { r.melee('A', yaw); run(r, 0.25); };
  hit(east); assert.ok(e.hp < e.maxHp, 'ранен'); assert.ok(e.x > 89.15 && e.x < 89.6, `не улетел: ${e.x}`);
  const hp = e.hp; a.meleeCd = 0.3; hit(east); assert.equal(e.hp, hp, 'пауза между ударами');
  a.meleeCd = 0; e.x = 89.2; e.z = 10; hit(east + Math.PI); assert.equal(e.hp, hp, 'за спиной не достаёт');
  a.meleeCd = 0; a.s.z = 10.9; e.x = 88; e.z = 12.1; hit(Math.PI); assert.equal(e.hp, hp, 'через стену не достаёт');
  r.putAway('A'); assert.equal(a.weapon, 'pistol10', 'ствол снова в руках');
});

test('пинок: враг у стены остаётся по эту сторону', () => {
  const { r, a } = room(); a.s.x = 88; a.s.z = 9.7; const e = put(r, 88, 10.8);
  r.kick('A', Math.PI); run(r, 0.6); assert.ok(e.hp < e.maxHp); assert.ok(e.z < 11.5, `не вылетел за стену: z=${e.z.toFixed(2)}`);
});

test('двое врагов в углу у стены не выдавливают друг друга наружу', () => {
  const { r, a } = room(); a.s.x = 84.9; a.s.z = 10.9; a.hp = a.maxHp = 1e6; const e = put(r, 85.6, 10.6), o = put(r, 86.2, 10.5);
  run(r, 8); for (const x of [e, o]) assert.ok(x.z < 11.5, `z=${x.z.toFixed(2)}`);
});

test('из серверной есть проход до лестницы и в реакторный зал', () => {
  const key = (x: number, z: number) => `${Math.round(x * 5)},${Math.round(z * 5)}`, seen = new Set<string>(), q: [number, number][] = [[80, 10]];
  const free = (x: number, z: number) => { const n = { x, z, y: 0 }; pushOut(n, WORLD.boxes, 0.3); return Math.hypot(n.x - x, n.z - z) < 0.01; };
  while (q.length) { const [x, z] = q.pop()!; if (x < 70 || x > 106 || z < 2 || z > 22 || seen.has(key(x, z)) || !free(x, z)) continue; seen.add(key(x, z)); for (const [i, j] of [[.2, 0], [-.2, 0], [0, .2], [0, -.2]]) q.push([x + i, z + j]); }
  assert.ok(seen.has(key(103, 10)), 'лестница'); assert.ok([...seen].some(k => +k.split(',')[1] > 80), 'реакторный зал');
});

test('моды: у каждого ствола свои, на чужой не действуют', () => {
  for (const w of Object.keys(WEAPONS)) assert.ok(gunMods(w).length, `${w}: есть моды`);
  for (const m of Object.values(MODS)) { const g = m.gun ?? 'pistol10'; assert.ok(WEAPONS[g]); const on = weaponOf(g, { [m.slot]: m.id }); assert.ok(m.silent || JSON.stringify(on) !== JSON.stringify(WEAPONS[g]), m.id); }
  const mods = { 'smg:mag': 'smg_drum', 'smg:barrel': 'smg_silencer' };
  assert.equal(weaponOf('smg', mods).mag, 50); assert.equal(weaponOf('pistol10', mods).mag, 12); assert.equal(noiseOf('smg', mods), 8); assert.equal(noiseOf('rifle', mods), WEAPONS.rifle.noise);
});
