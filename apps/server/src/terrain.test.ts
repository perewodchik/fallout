// Рельеф пустоши (shared/terrain.ts): площадки ровные, по холмам ходят и ездят, гребень закрывает, дороги проезжие
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, CRATERS, DIG_BOXES, GROUND, HOLES, INPUT_DT, INTERACT, NPCS, PATHS, ROAD, ROCKS, SURF_SPAWN, HOUSES, asphaltDist, carSpeed, carState, carStep, isWildBox, WORLD, rayTerrain, roughAt, slopeAt, spawnState, step, terrainAt, trackDist } from '@db/shared';
import { carPath } from './CarPath.ts';
const go = { mx: 0, mz: -1, jump: false, sprint: false };

test('рельеф есть, но построенное стоит на ровном', () => {
  let hills = 0; for (const h of GROUND.h) if (Math.abs(h) > 0.5) hills++; assert.ok(hills / GROUND.h.length > 0.25, `холмистого ${hills / GROUND.h.length}`);
  // на ровном — всё, кроме того, что лежит в чаше воронки (CRATERS): там не ниже её дна
  const flat = (x: number, z: number) => { const c = CRATERS.find(([a, b, r]) => Math.hypot(x - a, z - b) < r + 0.3), y = terrainAt(x, z); return c ? y <= 0.01 && y >= -c[3] - 0.01 : Math.abs(y) < 0.35; };
  for (const p of [...Object.values(INTERACT), ...NPCS].filter(p => p.x > 250 && !p.id.startsWith('dig_'))) assert.ok(flat(p.x, p.z), `${p.id}: ${terrainAt(p.x, p.z)}`);
  for (const [x, z] of SURF_SPAWN) assert.ok(Math.abs(terrainAt(x, z)) < 0.2); for (const h of HOUSES) assert.ok(Math.abs(terrainAt(h.x, h.z)) < 0.05, `дом ${h.n}: ${terrainAt(h.x, h.z)}`);
  for (const b of WORLD.boxes) if (b.x > 250 && !isWildBox(b) && !DIG_BOXES.includes(b) && b.kind !== 'bound' && b.kind !== 'water') assert.ok(flat(b.x, b.z), `${b.kind} ${b.x},${b.z}: ${terrainAt(b.x, b.z)}`);
  assert.equal(terrainAt(0, 0), 0, 'в убежище рельефа нет');
});
test('воронка «Изделия»: чаша глубже метра, из неё выходят пешком на все стороны', () => {
  const [cx, cz, r, d] = CRATERS[0]; assert.ok(terrainAt(cx, cz) < -d * 0.9);
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; let top = 0; for (let t = 0; t < r + 2; t += 0.5) top = Math.max(top, Math.hypot(...slopeAt(cx + Math.cos(a) * t, cz + Math.sin(a) * t))); assert.ok(top < 0.7, `склон ${top}`); }
  let m = { ...spawnState(0), x: cx + 3.2, z: cz + 2.2, y: terrainAt(cx + 3.2, cz + 2.2) }; for (let i = 0; i < 240; i++) m = step(m, { seq: i, yaw: Math.PI, crouch: false, ...go }, INPUT_DT);
  assert.ok(Math.abs(m.y) < 0.35 && Math.hypot(m.x - cx, m.z - cz) > r, `остался в чаше: ${m.x},${m.z}, y ${m.y}`);
});
test('круче 45° склонов нет, валуны не стоят на дорогах', () => {
  for (let x = 264; x < 1068; x += 1.5) for (let z = -256; z < 170; z += 1.5) assert.ok(Math.hypot(...slopeAt(x, z)) < 1, `${x},${z}: ${Math.hypot(...slopeAt(x, z))}`);
  assert.ok(ROCKS.length > 100); for (const r of ROCKS) assert.ok(asphaltDist(r.x, r.z) > 1 && trackDist(r.x, r.z) > 1);
});
test('пешком: в гору и с горы без полётов, из-под земли — наверх', () => {
  // самый холмистый прямой отрезок без камней
  let best = [0, 0], d = 0; for (let x = 300; x < 1050; x += 4) for (let z = 0; z < 150; z += 4) { if (WORLD.boxes.some(b => b.kind !== 'bound' && Math.abs(b.x - x) < b.w / 2 + 1 && b.z < z + 2 && b.z > z - 24)) continue; let a = 0; for (let k = 0; k < 20; k++) a += Math.abs(terrainAt(x, z - k) - terrainAt(x, z - k - 1)); if (a > d) { d = a; best = [x, z]; } }
  assert.ok(d > 4, `перепад ${d}`); let m = { ...spawnState(0), x: best[0], z: best[1], y: -5 }, air = 0;
  for (let i = 0; i < 180; i++) { m = step(m, { seq: i, yaw: 0, crouch: false, ...go }, INPUT_DT); if (!m.ground) air++; assert.ok(Math.abs(m.y - terrainAt(m.x, m.z)) < 0.35, `${m.y} и ${terrainAt(m.x, m.z)}`); }
  assert.ok(air < 12, `в воздухе ${air}`); assert.ok(best[1] - m.z > 8, 'прошёл');
});
test('целина медленнее асфальта, у багги — меньше всех', () => {
  assert.ok(roughAt(507, 30) < 0.1 || roughAt(508, 40) < 0.1, 'шоссе гладкое'); let wild: [number, number] = [0, 0]; for (let x = 300; x < 1050 && !wild[0]; x += 3) for (let z = 0; z < 150; z += 3) if (roughAt(x, z) > 0.98) { wild = [x, z]; break; } assert.ok(wild[0], 'целина есть');
  const top = (t: keyof typeof CARS) => { let s = carState(...wild, 0); for (let i = 0; i < 400; i++) s = { ...carStep(s, go, INPUT_DT, CARS[t], [], undefined, []), x: wild[0], z: wild[1] }; return carSpeed(s); };
  assert.ok(top('kometa') < CARS.kometa.vmax * 0.65, `комета ${top('kometa')}`); assert.ok(top('sand') > top('farmer') && top('farmer') > top('kometa'));
});
test('гребень закрывает луч, над ним — видно', () => {
  let i = 0; for (let k = 0; k < GROUND.h.length; k++) if (GROUND.h[k] > GROUND.h[i]) i = k; const x = GROUND.x0 + i % GROUND.nx, z = GROUND.z0 + Math.floor(i / GROUND.nx), h = GROUND.h[i];
  const a = { x: x - 20, y: h - 1, z }, d = { x: 1, y: 0, z: 0 }; assert.ok(rayTerrain(a, d, 40) < 21, 'упёрся в холм'); assert.equal(rayTerrain({ ...a, y: GROUND.max + 1 }, d, 40), Infinity);
  assert.ok(Math.abs(rayTerrain({ x: 0, y: 1.5, z: 0 }, { x: 0, y: -1, z: 0 }, 9) - 1.5) < 1e-6, 'в убежище — ровный пол');
});
test('по шоссе и грунтовкам машина проходит: ни обрывов, ни валунов', () => {
  assert.ok(HOLES.length > 20); for (const l of [ROAD, ...PATHS]) for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.hypot(bx - ax, bz - az); for (let k = 1; k < n; k++) { const s = Math.hypot(...slopeAt(ax + (bx - ax) * k / n, az + (bz - az) * k / n)); assert.ok(s < 0.65, `уклон ${s} у ${ax + (bx - ax) * k / n},${az + (bz - az) * k / n}`); } }
  for (const [x, z] of [[455, 90], [1252, 56], [850, 120]]) { const p = carPath(508, 60, x, z); assert.ok(p && Math.hypot(p[p.length - 1][0] - x, p[p.length - 1][1] - z) < 14, `путь до ${x},${z}`); }
});
