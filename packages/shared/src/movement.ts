// Движение персонажа — детерминированная функция. Сервер — истина, клиент — предсказание тем же кодом.
import { WORLD, type Box } from './world.ts';
import { stairsAt } from './building.ts';
import { terrainAt } from './ground.ts';
import { NEAR, nearBoxes } from './near.ts';
import { carObstacles, groundAt, pushFromCar } from './vehicles.ts';

export interface PState { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; ground: boolean }
/** Ввод одного шага: mx/mz — оси движения относительно взгляда (−1…1), yaw — куда смотрит камера. */
export interface Input { seq: number; mx: number; mz: number; yaw: number; jump: boolean; sprint: boolean; crouch: boolean }

export const RADIUS = 0.35, WALK = 3.4, SPRINT = 6.0, CROUCH = 1.7, ACCEL = 30, GRAVITY = 22, JUMP = 6.5;

export const spawnState = (i: number): PState => { const [x, z] = WORLD.spawn[i % WORLD.spawn.length]; return { x, y: 0, z, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true }; };   // yaw 0 — лицом к гермодвери (−z)

/** mul — множитель скорости (ползком в нокдауне 0.3, мёртв — 0); при mul < 1 нет прыжка и спринта */
export function step(s: PState, inp: Input, dt: number, boxes: Box[] = WORLD.boxes, mul = 1): PState {
  const under = terrainAt(s.x, s.z); if (s.y < under - 0.3) s = { ...s, y: under, vy: 0, ground: true };   // поставили ниже земли — наверх
  const n = { ...s };
  n.yaw = inp.yaw;
  // желаемая скорость в мире: «вперёд» — по направлению взгляда (−z при yaw = 0 → смотрим в −z)
  let mx = clamp(inp.mx), mz = clamp(inp.mz); const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const sin = Math.sin(inp.yaw), cos = Math.cos(inp.yaw);
  const wx = mx * cos + mz * sin, wz = -mx * sin + mz * cos;   // поворот вектора ввода на yaw
  const speed = (inp.crouch ? CROUCH : inp.sprint && mz < -0.3 && mul >= 1 ? SPRINT : WALK) * mul;
  const tx = wx * speed, tz = wz * speed;
  const a = (n.ground ? ACCEL : ACCEL * 0.35) * dt;
  n.vx += clampAbs(tx - n.vx, a); n.vz += clampAbs(tz - n.vz, a);
  if (inp.jump && n.ground && mul >= 1) { n.vy = JUMP; n.ground = false; }
  n.vy -= GRAVITY * dt;
  n.x += n.vx * dt; n.z += n.vz * dt; n.y += n.vy * dt;
  // пол и верх ящиков
  let floor = groundAt(n.x, n.z); if (floor > s.y + 0.45) { n.x = s.x; n.z = s.z; floor = groundAt(n.x, n.z); }   // в торец трамплина не зайти, по склону — можно
  for (const b of nearBoxes(boxes, n.x, n.z)) {
    if (b.kind === 'build' || b.slab) {   // постройки и высокие площадки: стоять можно на любой высоте, на плиту — заступить; головой — в потолок
      if (Math.abs(b.x - n.x) > b.w / 2 + 0.3 || Math.abs(b.z - n.z) > b.d / 2 + 0.3) continue;
      if (overlapXZ(n.x, n.z, b, b.slab ? 0.01 : RADIUS * 0.6) && s.y >= b.h - (b.slab ? 0.45 : 0.05)) floor = Math.max(floor, b.h);
      else if (n.vy > 0 && b.y && s.y + 1.75 <= b.y && n.y + 1.75 > b.y) { n.y = b.y - 1.75; n.vy = 0; }
    } else if (b.h < 1.5 && overlapXZ(n.x, n.z, b, RADIUS * 0.6) && s.y >= b.h - 0.05) floor = Math.max(floor, b.h);
  }
  floor = Math.max(floor, stairsAt(n.x, n.z, s.y));
  if (s.ground && n.vy <= 0 && n.y > floor && n.y - floor < 0.3 && s.y - under < 0.02 && floor === terrainAt(n.x, n.z)) n.y = floor;   // вниз по склону — шагом, а не прыжками
  if (n.y <= floor) { n.y = floor; n.vy = 0; n.ground = true; } else n.ground = false;
  for (const c of carObstacles) if (Math.abs(c.x - n.x) < 4 && Math.abs(c.z - n.z) < 4) pushFromCar(n, c, c.def, RADIUS, c.v);
  pushOut(n, boxes, RADIUS);
  return n;
}

/** Выталкивание круга из препятствий (общая для игроков и врагов); гасит скорость в сторону стены, если она есть */
/** Отбросить тело: короткими шагами, чтобы пинок не пробивал тонкие стены насквозь */
export function shove(n: { x: number; z: number; y?: number }, dx: number, dz: number, boxes: Box[], r: number) {
  const k = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15));
  for (let i = 0; i < k; i++) { n.x += dx / k; n.z += dz / k; pushOut(n, boxes, r); }
}
export function pushOut(n: { x: number; z: number; y?: number; vx?: number; vz?: number }, boxes: Box[], RADIUS: number) {
  const x0 = n.x, z0 = n.z, near = nearBoxes(boxes, x0, z0);
  for (const b of near) {
    // вытолкнуло далеко (стоял внутри большого дома): дальше сверяемся со всеми стенами
    if (near !== boxes && Math.abs(n.x - x0) + Math.abs(n.z - z0) > NEAR - 1) { pushOut(n, boxes.slice(boxes.indexOf(b)), RADIUS); return; }
    if ((n.y ?? 0) >= b.h - (b.slab ? 0.5 : 0.05) || b.y && (n.y ?? 0) + 1.7 <= b.y) continue;
    const cx = Math.max(b.x - b.w / 2, Math.min(n.x, b.x + b.w / 2)), cz = Math.max(b.z - b.d / 2, Math.min(n.z, b.z + b.d / 2));
    const dx = n.x - cx, dz = n.z - cz, d2 = dx * dx + dz * dz;
    if (d2 < RADIUS * RADIUS) {
      if (d2 > 1e-9) { const d = Math.sqrt(d2), push = RADIUS - d; n.x += (dx / d) * push; n.z += (dz / d) * push; if (n.vx !== undefined) { if (Math.abs(dx) > Math.abs(dz)) n.vx = 0; else n.vz = 0; } }
      else { n.x = b.x + (n.x >= b.x ? 1 : -1) * (b.w / 2 + RADIUS); if (n.vx !== undefined) n.vx = 0; }
    }
  }
}
const clamp = (v: number) => Math.max(-1, Math.min(1, Number.isFinite(v) ? v : 0));
const clampAbs = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const overlapXZ = (x: number, z: number, b: Box, r: number) => x > b.x - b.w / 2 - r && x < b.x + b.w / 2 + r && z > b.z - b.d / 2 - r && z < b.z + b.d / 2 + r;

/** Проверка ввода от клиента (сервер не доверяет числам из сети). */
export function sanitize(i: any): Input | null {
  if (!i || typeof i.seq !== 'number' || !Number.isFinite(i.seq)) return null;
  return { seq: i.seq | 0, mx: clamp(+i.mx), mz: clamp(+i.mz), yaw: Number.isFinite(+i.yaw) ? +i.yaw : 0, jump: !!i.jump, sprint: !!i.sprint, crouch: !!i.crouch };
}
