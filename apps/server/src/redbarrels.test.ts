import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BARREL_BOXES, ENEMIES, ES, RED_BARRELS, STAIRS, WORLD, isRedBarrelBox, rampY, step } from '@db/shared';
import { readFileSync, readdirSync } from 'node:fs';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, S, SERVER_HZ } from '@db/shared';

const room = () => {
  WorldRoom.startStage = S.light; const r = new (WorldRoom as any)(); r.broadcast = () => {}; r.setPatchRate = () => {}; r.setSimulationInterval = () => {}; r.onMessage = () => {}; WorldRoom.noEnemies = true; WorldRoom.arena = false;
  r.onCreate(); r.onJoin({ sessionId: 'a', send() {}, leave() {} }, { name: 'Вася', profile: DEFAULT_PROFILE, look: DEFAULT_LOOK }); return r;
};
const run = (r: any, s: number) => { for (let i = 0; i < s * SERVER_HZ; i++) r.update(); };

test('красная бочка: пуля взрывает, соседняя рвётся следом, врагу больно, коробка исчезает и возвращается', () => {
  const r = room(), p = r.players.get('a'), b = RED_BARRELS.find((q, i) => RED_BARRELS.some((o, j) => j !== i && Math.hypot(o.x - q.x, o.z - q.z) < 1.5) && q.x > 600 && q.x < 700)!;
  const pair = RED_BARRELS.find(o => o !== b && Math.hypot(o.x - b.x, o.z - b.z) < 1.5)!; r.enemies = [];
  const e = r.spawnAt(ENEMIES.raider, b.x + 1.4, b.z + 0.6); e.stun = 99; p.s = { ...p.s, x: b.x, z: b.z - 7, y: 0 }; run(r, 0.1);
  Object.assign(p.inv, { pistol10: 1 }); p.weapon = 'pistol10'; p.ammo = 8; p.nextShot = 0; r.enemies = [e]; const o = [p.s.x, p.s.y + 1.5, p.s.z], d = { x: b.x - o[0], y: 0.5 - o[1], z: b.z - o[2] }, hp = e.hp;
  const l = Math.hypot(d.x, d.y, d.z); r.fire('a', { o, d: [d.x / l, d.y / l, d.z / l], w: 'pistol10' }); run(r, 1);
  assert.equal(BARREL_BOXES[b.id].h, -9, 'взорвалась'); assert.equal(BARREL_BOXES[pair.id].h, -9, 'соседняя — следом'); assert.ok(e.hp < hp || e.state === ES.Dead, 'врага задело');
  p.s.x = 300; run(r, 481); assert.ok(BARREL_BOXES[b.id].h > 0, 'новая встала, когда никого рядом');
});
test('красная модель бочки — только из общего списка: иначе игрок стреляет, а она не рвётся', () => {
  const dir = new URL('../../client/src/', import.meta.url); for (const f of readdirSync(dir)) if (/\.tsx?$/.test(f) && f !== 'RedBarrels.tsx') assert.ok(!/['"]Barrel_01['"]/.test(readFileSync(new URL(f, dir), 'utf8')), `${f}: красная бочка мимо redbarrels.ts`);
  for (const b of RED_BARRELS) assert.ok(!WORLD.boxes.some(o => !isRedBarrelBox(o) && o.w < 100 && (o.y ?? 0) < 0.9 && o.h > 0 && Math.abs(o.x - b.x) < o.w / 2 && Math.abs(o.z - b.z) < o.d / 2), `бочка ${b.x}, ${b.z} внутри другой вещи`);
});
test('лестницы сплошные: ни с какой стороны не войти внутрь ступеней', () => {
  for (const q of STAIRS) for (const base of [Math.min(q.a, q.b)]) for (let sx = q.x0 - 2; sx < q.x1 + 2; sx += 0.6) for (let sz = q.z0 - 2; sz < q.z1 + 2; sz += 0.6) for (let a = 0; a < 8; a++) {
    if (sx > q.x0 - 0.3 && sx < q.x1 + 0.3 && sz > q.z0 - 0.3 && sz < q.z1 + 0.3) continue;
    let s: any = { x: sx, y: base, z: sz, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true };
    for (let i = 0; i < 70; i++) { s = step(s, { seq: i, mx: 0, mz: -1, yaw: a * Math.PI / 4, jump: false, sprint: false, crouch: false }, 1 / 60); if (i > 8 && s.x > q.x0 + 0.05 && s.x < q.x1 - 0.05 && s.z > q.z0 + 0.05 && s.z < q.z1 - 0.05) assert.ok(s.y > rampY(q, s.x, s.z) - 0.65 || s.y < base - 0.3, `лестница ${q.x0}, ${q.z0}: внутри ступеней в ${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)}`); }
  }
});
