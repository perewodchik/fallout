// Машины: каталог и аркадная физика. Детерминированная функция — её считают и сервер (истина), и клиент водителя (предсказание).
// Описание — docs/systems/vehicles.md, каталог — docs/content/vehicle-catalog.md. Машины ездят только по поверхности (уровень 4).
import { STATION } from './anchors.ts';
import { WORLD, type Box } from './world.ts';
import { floorAt } from './building.ts';
import { roughAt, terrainAt } from './ground.ts';
import { nearBoxes } from './near.ts';
import { HOUSES, halfX, halfZ } from './surface.ts';
import { GARAGE17 } from './hillhomes.ts';
import type { Input } from './movement.ts';

export type CarType = 'farmer' | 'kometa' | 'sand' | 'bus';
/** Место: смещение от центра машины (вправо, вверх, вперёд); open — сидит снаружи (кузов, турель): виден целиком и стреляет во все стороны */
export interface Seat { x: number; y: number; z: number; name: string; /** таз сидящего: высота и смещение вперёд — на подушке, а не в багажнике */ hip: [number, number]; open?: boolean; /** лавка: сидит лицом под этим углом к машине, а целится стоя */ face?: number }
export interface CarDef {
  name: string; hp: number
  /** половина длины и ширины, высота крыши, м */ hl: number; hw: number; h: number
  /** разгон м/с², предел м/с, сцепление (боковое, 1/с), поворотливость, м — колёсная база; тормоз м/с², предел бокового ускорения в повороте м/с² */ acc: number; brake: number; lat: number; vmax: number; grip: number; turn: number; base: number
  /** доля урона, которая проходит к сидящим */ cover: number
  /** доля предела скорости на целине */ off: number
  seats: Seat[]
}
export const CARS: Record<CarType, CarDef> = {
  farmer: { name: 'Пикап «Фермер-56»', hp: 500, hl: 2.5, hw: 0.98, h: 1.75, acc: 6.5, brake: 12, lat: 10.5, vmax: 22, grip: 7, turn: 0.56, base: 3.0, cover: 0.45, off: 0.65,
    seats: [{ x: -0.42, y: 0.34, z: 0.16, hip: [0.96, -0.1], name: 'за рулём' }, { x: 0.42, y: 0.34, z: 0.16, hip: [0.96, -0.1], name: 'в кабине' }, { x: -0.6, y: 0.74, z: -1.05, hip: [1.27, -1.05], name: 'в кузове', open: true, face: -Math.PI / 2 }, { x: 0.6, y: 0.74, z: -1.3, hip: [1.27, -1.3], name: 'в кузове', open: true, face: Math.PI / 2 }, { x: -0.6, y: 0.74, z: -1.8, hip: [1.27, -1.8], name: 'в кузове', open: true, face: -Math.PI / 2 }, { x: 0.6, y: 0.74, z: -2.05, hip: [1.27, -2.05], name: 'в кузове', open: true, face: Math.PI / 2 }] },
  kometa: { name: 'Седан «Комета»', hp: 400, hl: 2.65, hw: 0.97, h: 1.42, acc: 7.5, brake: 14, lat: 13, vmax: 30, grip: 8.5, turn: 0.52, base: 3.05, cover: 0.35, off: 0.45,
    seats: [{ x: -0.4, y: 0.09, z: 0.14, hip: [0.65, -0.08], name: 'за рулём' }, { x: 0.4, y: 0.09, z: 0.14, hip: [0.65, -0.08], name: 'впереди' }, { x: -0.42, y: 0.11, z: -0.78, hip: [0.66, -1.02], name: 'сзади слева' }, { x: 0.42, y: 0.11, z: -0.78, hip: [0.66, -1.02], name: 'сзади справа' }] },
  sand: { name: 'Багги «Пескоструй»', hp: 300, hl: 1.85, hw: 0.95, h: 1.7, acc: 9, brake: 13, lat: 12, vmax: 26, grip: 6, turn: 0.62, base: 2.5, cover: 0.7, off: 0.85,
    seats: [{ x: -0.34, y: 0.16, z: 0.02, hip: [0.67, -0.08], name: 'за рулём', open: true }, { x: 0.34, y: 0.16, z: 0.02, hip: [0.67, -0.08], name: 'рядом', open: true }, { x: 0, y: 0.74, z: -0.98, hip: [1.28, -0.8], name: 'на стрелковой площадке', open: true, face: Math.PI }] },
  bus: { name: 'Автобус № 7', hp: 750, hl: 3.95, hw: 1.2, h: 2.7, acc: 4.2, brake: 9, lat: 8, vmax: 18, grip: 6.5, turn: 0.66, base: 4.2, cover: 0.3, off: 0.62,
    seats: [{ x: -0.62, y: 0.58, z: 2.5, hip: [1.2, 2.3], name: 'за рулём' }, { x: 0.72, y: 0.58, z: 1.35, hip: [1.2, 1.15], name: 'у двери' }, { x: -0.72, y: 0.58, z: 1.0, hip: [1.2, 0.8], name: 'у окна слева' }, { x: 0.72, y: 0.58, z: -0.05, hip: [1.2, -0.25], name: 'у окна справа' }, { x: -0.72, y: 0.58, z: -0.4, hip: [1.2, -0.6], name: 'сзади слева' }, { x: 0.72, y: 0.58, z: -1.45, hip: [1.2, -1.65], name: 'сзади справа' }] },
};
/** Где стоят машины: у дороги, на улице посёлка и у старой мойки */
export const PARKING: { type: CarType; x: number; z: number; yaw: number }[] = [
  { type: 'farmer', x: STATION.x - 13.6, z: STATION.z - 20, yaw: 0.13 }, { type: 'kometa', x: GARAGE17.car[0], z: GARAGE17.car[1], yaw: 0 }, { type: 'sand', x: 497, z: 2, yaw: 0.5 },
  { type: 'farmer', x: 388, z: 541, yaw: 0.2 }, { type: 'sand', x: 1266, z: 68, yaw: Math.PI / 2 }, { type: 'farmer', x: 1296, z: 578, yaw: 0.4 }, { type: 'kometa', x: 724, z: 349.5, yaw: -Math.PI / 2 },
  { type: 'bus', x: 701.2, z: 839.4, yaw: 0.36 },   // у остановки Убежища 67, носом к Солнечным Холмам
];
/** Земляные трамплины: центр, куда смотрит подъём (как yaw игрока), ширина, длина, высота */
export interface Ramp { x: number; z: number; yaw: number; w: number; l: number; h: number }
export const RAMPS: Ramp[] = [
  { x: 470, z: 20, yaw: 0, w: 4.4, l: 8, h: 1.7 }, { x: 545, z: -10, yaw: Math.PI, w: 4.4, l: 8, h: 1.9 }, { x: 440, z: -22, yaw: -Math.PI / 2, w: 4.4, l: 7, h: 1.5 },
];
/** Бетонные пролёты-трамплины (визуал свой — не рисуются как земляные в cars.tsx) */
const EXTRA_RAMPS: Ramp[] = [
  { x: 487.95, z: -257.34, yaw: Math.PI / 2 - 0.16, w: 3.2, l: 8.3, h: 4.72 },
];
/** Высота земли в точке (рельеф и трамплины) */
export function groundAt(x: number, z: number): number {
  for (const r of [...RAMPS, ...EXTRA_RAMPS]) {
    const dx = x - r.x, dz = z - r.z; if (Math.abs(dx) > r.l || Math.abs(dz) > r.l) continue;
    const u = -dx * Math.sin(r.yaw) - dz * Math.cos(r.yaw), s = dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw);
    if (Math.abs(u) <= r.l / 2 && Math.abs(s) <= r.w / 2) return Math.max(terrainAt(x, z), r.h * (u + r.l / 2) / r.l);
  }
  return terrainAt(x, z);
}
/** Земля под машиной: подвеска сглаживает кочки короче базы */
function underCar(x: number, z: number, yaw: number, base: number): number {
  const a = Math.sin(yaw) * base / 2, b = Math.cos(yaw) * base / 2, t = terrainAt(x, z), g = Math.max(groundAt(x, z), floorAt(x, z));
  return g > t + 1e-6 ? g : t * 0.4 + (terrainAt(x - a, z - b) + terrainAt(x + a, z + b)) * 0.3;
}

export interface CarState { x: number; y: number; z: number; yaw: number; vx: number; vy: number; vz: number; /** угол руля −1…1 */ steer: number; nitro: number; ground: boolean }
/** Ввод машины — тот же пакет, что у пешехода: mx — руль, mz — газ (−1) и тормоз/назад (+1), jump — ручник, sprint — форсаж */
export type CarInput = Pick<Input, 'mx' | 'mz' | 'jump' | 'sprint'>;
export const IDLE_CAR: CarInput = { mx: 0, mz: 0, jump: false, sprint: false };
/** Помеха-круг: другая машина, человек */
export interface Blob { x: number; z: number; r: number }
/** Итог шага: сильнейший удар (м/с потери) и приземление */
export interface CarHit { hit: number; land: number; blob: number }

export const carState = (x: number, z: number, yaw: number): CarState => ({ x, y: 0, z, yaw, vx: 0, vy: 0, vz: 0, steer: 0, nitro: 1, ground: true });
/** Скорость вдоль машины, м/с (назад — со знаком минус) */
export const carSpeed = (s: CarState) => -s.vx * Math.sin(s.yaw) - s.vz * Math.cos(s.yaw);
/** Три круга вдоль кузова — так машина сталкивается со стенами и другими машинами */
export const carBlobs = (s: { x: number; z: number; yaw: number }, d: CarDef): Blob[] => [-1, 0, 1].map(k => { const o = k * (d.hl - d.hw); return { x: s.x - Math.sin(s.yaw) * o, z: s.z - Math.cos(s.yaw) * o, r: d.hw }; });
/** Точка в осях машины: вправо, вперёд */
export function carLocal(s: { x: number; z: number; yaw: number }, x: number, z: number): [number, number] { const dx = x - s.x, dz = z - s.z, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); return [dx * cs - dz * sn, -dx * sn - dz * cs]; }
export function seatPos(s: { x: number; y: number; z: number; yaw: number }, seat: Seat): [number, number, number] { const sn = Math.sin(s.yaw), cs = Math.cos(s.yaw); return [s.x + cs * seat.x - sn * seat.z, s.y + seat.y, s.z - sn * seat.x - cs * seat.z]; }

/** Машины не протискиваются в двери домов (въезд в Ржавый Брод открыт после открытия ворот) */
export const CAR_STOP: Box[] = [...HOUSES.map((h): Box => ({ x: h.x, z: h.z, w: halfX(h) * 2 + 0.4, d: halfZ(h) * 2 + 0.4, h: 3.2, kind: 'bound' }))];

export function carStep(s0: CarState, inp: CarInput, dt: number, d: CarDef, blobs: Blob[] = [], out?: CarHit, boxes: Box[] = WORLD.boxes): CarState {
  const s = { ...s0 }, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw);
  let vf = -s.vx * sn - s.vz * cs, vl = s.vx * cs - s.vz * sn;      // вдоль и поперёк
  const gas = Math.max(-1, Math.min(1, -inp.mz)), want = Math.max(-1, Math.min(1, inp.mx));
  // на скорости руль набирается медленнее, к нулю возвращается быстро: короткий тычок подправляет курс, а не бросает машину
  const turnIn = dt * (Math.abs(want) < Math.abs(s.steer) ? 8 : 5 / (1 + 0.03 * Math.abs(vf))); s.steer += Math.max(-turnIn, Math.min(turnIn, want - s.steer));
  const boost = inp.sprint && gas > 0.1 && s.nitro > 0 && s.ground;
  s.nitro = boost ? Math.max(0, s.nitro - dt * 0.3) : Math.min(1, s.nitro + dt * 0.07);
  if (s.ground) {
    const wild = roughAt(s.x, s.z), top = d.vmax * (boost ? 1.3 : 1) * (1 - (1 - d.off) * wild), b = d.base / 2;
    if (gas > 0.02 && vf >= -0.3) { if (vf < top) vf += d.acc * (boost ? 1.8 : 1) * gas * Math.max(0.06, 1 - (vf / top) ** 2) * dt; else vf -= (4 + 6 * wild) * dt; }
    else if (gas < -0.02 && vf <= 0.3) vf = Math.max(-7.5, vf + d.acc * 0.7 * gas * dt);
    else if (Math.abs(gas) > 0.02) vf += Math.sign(gas) * Math.min(Math.abs(vf), d.brake * dt);                  // тормоз
    else vf -= Math.sign(vf) * Math.min(Math.abs(vf), (1.6 + Math.abs(vf) * 0.12) * dt);                    // накат
    // уклон: в гору тяжелее, с горы разгоняет; стоящую без газа держит тормоз
    if (Math.abs(gas) > 0.02 || Math.abs(vf) > 0.7) vf -= 8.5 * (terrainAt(s.x - sn * b, s.z - cs * b) - terrainAt(s.x + sn * b, s.z + cs * b)) / d.base * dt;
    if (inp.jump) vf -= Math.sign(vf) * Math.min(Math.abs(vf), 4.5 * dt);                                     // ручник
    const speed = Math.abs(vf), ang = s.steer * d.turn / (1 + speed * 0.028);
    let rate = vf * Math.tan(ang) / d.base; const lim = (inp.jump ? 17 : d.lat) / Math.max(3, speed); rate = Math.max(-lim, Math.min(lim, rate));
    if (inp.jump && speed > 4) rate *= 1.5;
    s.yaw -= rate * dt;
    // занос: сорвавшиеся шины хватают не сразу, скорость не съедается в один миг
    const slip = Math.abs(vl) / Math.max(4, speed); vl *= Math.exp(-(inp.jump ? 1.3 : d.grip * (slip > 0.22 ? 0.35 : 1)) * dt);
  }
  s.vx = cs * vl - sn * vf; s.vz = -sn * vl - cs * vf;
  const px = s.x, pz = s.z; s.x += s.vx * dt; s.z += s.vz * dt;
  // земля и трамплины: съехал с края — летит с той скоростью, с какой поднимался
  const g = underCar(s.x, s.z, s.yaw, d.base); if (s.y < underCar(px, pz, s.yaw, d.base) - 0.4) s.y = g;   // поставили ниже земли — наверх
  if (g - s.y > 0.55) { s.x = px; s.z = pz; if (out) out.hit = Math.max(out.hit, Math.hypot(s.vx, s.vz)); s.vx *= -0.25; s.vz *= -0.25; }   // въехал в торец трамплина
  else if (s.ground && g >= s.y + Math.min(0, s.vy - 16 * dt) * dt - 0.03) { s.vy = Math.min(9, (g - s.y) / dt); s.y = g; }
  else { s.vy -= 16 * dt; s.y += s.vy * dt; s.ground = false; if (s.y <= g) { if (out) out.land = Math.max(out.land, -s.vy); s.y = g; s.vy = 0; s.ground = true; } }
  // столкновения: выталкиваем, гасим скорость в преграду, нос разворачивает
  const push = (bx: number, bz: number, nx: number, nz: number, depth: number, soft: number) => {
    s.x += nx * depth; s.z += nz * depth; const vn = s.vx * nx + s.vz * nz; if (vn >= 0) return;
    if (out) { if (soft < 1) out.blob = Math.max(out.blob, -vn); else out.hit = Math.max(out.hit, -vn); }
    s.vx -= vn * nx * (1 + 0.08 * soft); s.vz -= vn * nz * (1 + 0.08 * soft); const k = 1 - 0.6 * dt * Math.min(6, -vn); s.vx *= k; s.vz *= k;
    const ox = bx - s.x, oz = bz - s.z; s.yaw += Math.max(-0.06, Math.min(0.06, (oz * nx - ox * nz) * -vn * 0.03));
  };
  const solid = [...CAR_STOP, ...nearBoxes(boxes, s.x, s.z)];
  for (let k = 0; k < 3; k++) for (const b of solid) {
    if (s.y >= b.h - 0.05 || b.slab || b.drive || b.y && s.y + d.h <= b.y || Math.abs(b.x - s.x) > b.w / 2 + d.hl + 0.2 || Math.abs(b.z - s.z) > b.d / 2 + d.hl + 0.2) continue;
    const c = carBlobs(s, d)[k], qx = Math.max(b.x - b.w / 2, Math.min(c.x, b.x + b.w / 2)), qz = Math.max(b.z - b.d / 2, Math.min(c.z, b.z + b.d / 2));
    let nx = c.x - qx, nz = c.z - qz; const dist = Math.hypot(nx, nz); if (dist >= c.r) continue;
    if (dist > 1e-5) { nx /= dist; nz /= dist; push(c.x, c.z, nx, nz, c.r - dist, 1); }
    else { const ex = b.w / 2 - Math.abs(c.x - b.x), ez = b.d / 2 - Math.abs(c.z - b.z); if (ex < ez) push(c.x, c.z, c.x >= b.x ? 1 : -1, 0, ex + c.r, 1); else push(c.x, c.z, 0, c.z >= b.z ? 1 : -1, ez + c.r, 1); }
  }
  for (const o of blobs) for (let k = 0; k < 3; k++) { const c = carBlobs(s, d)[k], nx = c.x - o.x, nz = c.z - o.z, dist = Math.hypot(nx, nz); if (dist < c.r + o.r && dist > 1e-5) push(c.x, c.z, nx / dist, nz / dist, (c.r + o.r - dist) * 0.6, 0.5); }
  return s;
}

/** Вытолкнуть пешехода из машины (едущая — вбок, а не катит перед собой). Возвращает, задел ли */
export function pushFromCar(p: { x: number; z: number; y?: number }, c: { x: number; y: number; z: number; yaw: number }, d: CarDef, r: number, v = 0): boolean {
  if ((p.y ?? 0) > c.y + d.h - 0.2 || c.y > (p.y ?? 0) + 1.7) return false;
  const [a, b] = carLocal(c, p.x, p.z), w = d.hw + r, l = d.hl + r; if (Math.abs(a) >= w || Math.abs(b) >= l) return false;
  let na = a, nb = b; if (v > 2 || w - Math.abs(a) < l - Math.abs(b)) na = Math.sign(a || 1) * w; else nb = Math.sign(b || 1) * l;
  const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw); p.x = c.x + cs * na - sn * nb; p.z = c.z - sn * na - cs * nb; return true;
}
/** Машины, о которые упираются пешеходы: обновляет комната сервера и клиент по своим данным */
export const carObstacles: { id: number; x: number; y: number; z: number; yaw: number; def: CarDef; v: number }[] = [];

/** Урон сбитому: растёт с квадратом скорости (14 м/с — гуль не встаёт) */
export const ramDamage = (v: number) => v < 4 ? 0 : Math.round(v * v * 0.6);
/** Урон машине от удара о преграду и пассажирам */
export const crashDamage = (v: number) => ({ car: v < 6 ? 0 : Math.round((v - 6) * 7), men: v < 11 ? 0 : Math.round((v - 11) * 2.2) });
export const CAR_ENTER = 1.5;                  // м от борта — можно сесть
export const CAR_FUSE = 5, CAR_BACK = 45;      // горит до взрыва; новая появится на стоянке, с
export const CAR_FIX = { item: 'steel', n: 3, hp: 0.4 };
/** Снимок машины: [id, тип, x, y, z, yaw, vx, vy, vz, руль, форсаж 0–1, прочность 0–1, флаги: 1 — на земле, 2 — ручник, 4 — форсаж, 8 — горит, 16 — газ, 32 — тормоз; места: id сидящих] */
export type SnapCar = [number, CarType, number, number, number, number, number, number, number, number, number, number, number, (string | 0)[]];
