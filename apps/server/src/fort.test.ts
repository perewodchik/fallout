// Форт «Арсенал-9»: без пропуска охрана стреляет, ангар закрыт, по стенам и галерее Цитадели можно ходить
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, FORT, FORT_STAIRS, HANGAR_DOOR, FORT_HUTS, FORT_DWELLERS, FORT_GUARDS, WORLD, S, step, setFort, pathStep, sideQuests } from '@db/shared';

function room() {
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  for (const [x, z] of FORT_GUARDS.at) { const e = r.spawnAt((globalThis as any).DEF, x, z, { passive: true }); e.tag = 'wild:arsenal_guard'; }
  return { r, p: r.players.get('A') };
}
import { ENEMIES } from '@db/shared'; (globalThis as any).DEF = ENEMIES.paladin;
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const walk = (s: any, x: number, z: number, sec = 14) => { for (let i = 0; i < sec * 60 && Math.hypot(x - s.x, z - s.z) > 0.25; i++) s = step(s, { seq: i, mx: 0, mz: -1, yaw: Math.atan2(-(x - s.x), -(z - s.z)), jump: false, sprint: false, crouch: false }, 1 / 60); return s; };
const at = (x: number, z: number) => ({ x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true });

test('без пропуска: у ворот окликают, внутри охрана стреляет; ушли — успокоилась', () => {
  const { r, p } = room(), T = r.mission.towns, g = () => T.guards('arsenal');
  put(p, 541, 636); run(r, 0.3); assert.ok(r.mission.flags.order_seen, 'началось задание'); assert.ok(g().every((e: any) => e.passive));
  assert.equal(T.startNode('rubezh'), 'stop'); p.hp = p.maxHp = 1e6; put(p, 515, 636); run(r, 0.3); assert.ok(g().length >= 8 && g().every((e: any) => !e.passive), 'все паладины взялись за оружие');
  run(r, 4); assert.ok(p.hp < p.maxHp, 'попадают'); put(p, 640, 636); run(r, 9); assert.ok(g().every((e: any) => e.passive), 'тревога стихла');
});
test('с пропуском пускают; ангар открывается, когда приняли в Орден', () => {
  const { r, p } = room(), T = r.mission.towns; T.endDialog('rubezh', 'order_pass', p); put(p, 541, 636); run(r, 0.2); put(p, 515, 636); run(r, 1); assert.ok(T.guards('arsenal').every((e: any) => e.passive));
  const D = HANGAR_DOOR; setFort(false); assert.ok(walk(at(D.x, D.z - 3), D.x, D.z + 4, 4).z < D.z, 'ворота закрыты');
  T.endDialog('voron', 'order_join', p); run(r, 0.1); assert.ok(WORLD.fort); assert.ok(walk(at(D.x, D.z - 3), D.x, D.z + 4, 4).z > D.z + 3, 'открыты'); setFort(false);
});
test('по лестницам поднимаются на стену и на галерею, со стены — в надвратную комнату', () => {
  for (const r of FORT_STAIRS) {
    const X = r.axis === 'x', c = X ? (r.z0 + r.z1) / 2 : (r.x0 + r.x1) / 2, up = r.b > r.a, lo = X ? (up ? r.x0 : r.x1) : up ? r.z0 : r.z1, hi = X ? (up ? r.x1 : r.x0) : up ? r.z1 : r.z0, k = Math.sign(hi - lo);
    const s = walk(X ? at(lo - k, c) : at(c, lo - k), X ? hi - k * 0.5 : c, X ? c : hi - k * 0.5); assert.ok(s.y > Math.max(r.a, r.b) - 0.5, `лестница ${r.x0},${r.z0}: поднялся на ${s.y.toFixed(1)}`);
    const side = X ? (c < (r.a === 4 ? FORT.hq.z : FORT.z) ? -1 : 1) : c < FORT.x ? -1 : 1, t = walk(s, X ? s.x : c + side * 2, X ? c + side * 2 : s.z, 3); assert.ok(t.y > Math.max(r.a, r.b) - 0.1, `с лестницы ${r.x0},${r.z0} шагнул на ${t.y.toFixed(1)}`);
  }
  let s: any = { ...at(531, 650), y: FORT.wall }; s = walk(s, 531, 620); assert.ok(s.z < 621 && s.y > 4.3, `прошёл над воротами: ${s.z.toFixed(1)}, ${s.y.toFixed(1)}`);
});
test('внутрь каждого здания можно войти, жители не стоят в мебели', () => {
  setFort(true);
  for (const h of FORT_HUTS) { let x = h.door === 'e' ? h.x + h.w / 2 + 3 : h.x, z = h.door === 'n' ? h.z - h.d / 2 - 3 : h.door === 's' ? h.z + h.d / 2 + 3 : h.z; const tx = h.door === 'e' ? h.x + h.w / 2 - 1.2 : h.x, tz = h.door === 'n' ? h.z - h.d / 2 + 1.2 : h.door === 's' ? h.z + h.d / 2 - 1.2 : h.z;
    for (let i = 0; i < 1500 && Math.hypot(tx - x, tz - z) > 0.6; i++) { const [a, b] = pathStep(x, z, tx, tz), d = Math.hypot(a - x, b - z) || 1; x += (a - x) / d * 0.2; z += (b - z) / d * 0.2; } assert.ok(Math.hypot(tx - x, tz - z) < 1, h.id); }
  for (const d of FORT_DWELLERS) for (const b of WORLD.boxes) if (!b.y && b.h > 0.5) assert.ok(Math.abs(b.x - d.x) > b.w / 2 + 0.1 || Math.abs(b.z - d.z) > b.d / 2 + 0.1, `${d.id} в ${b.kind} ${b.x},${b.z}`);
  setFort(false);
});
test('задание «Стальной Купол» ведёт от ворот до брони', () => {
  const st = (flags: any) => sideQuests({ flags }).find(q => q.id === 'order')?.step;
  assert.equal(st({}), undefined); assert.equal(st({ order_seen: true }), 'gate'); assert.equal(st({ order_seen: true, order_pass: true }), 'voron'); assert.equal(st({ order_trial: true }), 'wreck'); assert.equal(st({ order_trial: true, order_core: true }), 'back'); assert.equal(st({ order_in: true }), 'suit'); assert.equal(st({ order_in: true, order_suit: true }), 'done');
});
