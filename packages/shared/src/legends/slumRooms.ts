// Входы в дома Сто первого километра (#113, #115–#117): правило и геометрия, одна на вид (SlumOverhaul.tsx, SlumStreet.tsx) и столкновения.
// ПРАВИЛО (docs/locations/progress-audit/trushchoby.md): в лавку первого этажа входят все — проём с открытой дверью, внутри прилавок,
// полки с товаром, лампа; жилой первый этаж заколочен досками крест-накрест и видно это издали. В лачугах открыта примерно каждая
// третья клетушка — проём, внутри койка, стол, печка с трубой; остальные двери на висячем замке или подпёрты. Наверх не ходят:
// верхние этажи — окна, бельё и свет ночью. Координаты здесь — местные (x сектора, z мира); в мир их переводит slums.ts.
import type { BoxKind } from '../world.ts';
import { FIRE_BARRELS, SLUM_BARRELS, FIRE_Z, SLUM_FRONT } from './plateau.ts';

export interface LBox { x: number; z: number; w: number; d: number; h: number; kind: BoxKind; y?: number }
const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// ——— дома вдоль улицы ———
/** Высота первого этажа-лавки (Plateau: slumFrontH — 3,8 + 3,1 на этаж) */
export const SHOP_FLOOR = 3.8;
/** Дверь дома: смещение от середины фасада. Одно для вида и столкновений */
export function houseDoorDx(i: number, w: number, x: number) {
  const lim = Math.max(0, w - 5) / 2, base = (hash(i, 4041) - 0.5) * 2 * lim;
  // перед дверью не должно стоять жаровни или бочки (они на линии FIRE_Z, в 1,5 м от фасада): сдвигаем дверь вдоль фасада
  const busy = (dx: number) => [...FIRE_BARRELS.map(b => [b, FIRE_Z]), ...SLUM_BARRELS.map(([bx, bz]) => [bx, bz])].some(([bx, bz]) => Math.abs(bz - FIRE_Z) < 1.2 && Math.abs(bx - (x + dx)) < 1.6);
  for (const s of [0, 1.8, -1.8, 3.6, -3.6]) { const dx = Math.max(-lim, Math.min(lim, base + s)); if (!busy(dx)) return dx; }
  return base;
}
const WT = 0.3;
/** Своё в лавке, что стоит на полу и сталкивается (индекс SLUM_SHOPS, plateau.ts): 13 — шиномонтаж, покрышки столбом.
 *  5 — казино «Подкова» (#128): не лавка с одним «бандитом», а свой зал (halls.ts, podkova): фасад глухой, дверь обита дерматином,
 *  E у двери — внутрь, к автоматам и костям */
export const SHOP_EXTRA: Record<number, 'hall' | 'tyres'> = { 5: 'hall', 13: 'tyres' };
/** Мебель ремесла в зале лавки, у стены, дальней от двери: [что, от этой стены, от фасада (середина), ширина, глубина, высота].
 *  Отсюда и столкновение (slumHouseBoxes), и вид (SlumOverhaul.tsx, shopThing). Ближе 2,6 м к фасаду: дальше — проход за прилавок */
export type ShopThing = 'bunk' | 'sofa' | 'bed' | 'bench' | 'radios' | 'cistern' | 'canisters' | 'hightable' | 'glasscase' | 'clock' | 'barber' | 'crates' | 'couch' | 'cabinet' | 'seats' | 'safe';
const SHOP_THINGS: Record<number, [ShopThing, number, number, number, number, number][]> = {
  0: [['bunk', 0.5, 1.45, 0.9, 2, 1.75], ['sofa', 2.3, 0.8, 1.6, 0.75, 0.85]],
  1: [['bench', 0.45, 1.5, 0.75, 2, 0.95], ['safe', 1.7, 0.7, 0.7, 0.6, 1.3]],
  2: [['cistern', 0.8, 1.5, 1.3, 1.3, 1.9], ['canisters', 2.4, 0.75, 1.2, 0.6, 0.8]],
  3: [['hightable', 0.65, 1, 0.7, 0.7, 1.05], ['hightable', 0.65, 2.25, 0.7, 0.7, 1.05]],
  4: [['glasscase', 0.45, 1.5, 0.65, 1.8, 1], ['clock', 1.6, 0.6, 0.5, 0.4, 2.1]],
  6: [['bed', 0.85, 1.4, 1.4, 2, 0.95], ['sofa', 2.9, 0.8, 1.6, 0.75, 0.85]],
  7: [['barber', 1.15, 1, 0.75, 0.8, 1.25], ['barber', 1.15, 2.3, 0.75, 0.8, 1.25]],
  8: [['crates', 0.6, 1.5, 1, 1.8, 1.35]],
  9: [['radios', 0.45, 1.5, 0.75, 2, 1.5]],
  10: [['couch', 0.5, 1.45, 0.75, 1.95, 0.6], ['cabinet', 1.8, 0.6, 0.9, 0.4, 1.9]],
  11: [['seats', 1.3, 1, 1.9, 0.55, 0.9], ['seats', 1.3, 2.1, 1.9, 0.55, 0.9]],
  12: [['barber', 1.3, 1.5, 0.75, 0.8, 1.25], ['cabinet', 2.8, 0.6, 0.9, 0.4, 1.9]],
};
/** Мебель лавки на местах: x, z, размеры и wall — в какой стороне по x стена, к которой она прислонена */
export const shopThings = (shop: number, x: number, w: number, front: number, door: number) => { const wall = door > x ? -1 : 1;
  return (SHOP_THINGS[shop] ?? []).map(([t, u, v, tw, td, h]) => ({ t, x: x + wall * (w / 2 - WT - u), z: front - WT - v, w: tw, d: td, h, wall })); };
/** В лавку входят ногами (проём с открытой дверью); в лавку-зал — через дверь со сценой */
export const shopWalk = (shop: number) => shop >= 0 && SHOP_EXTRA[shop] !== 'hall';
/** Дверь «Подковы» на улицу Сто первого: местные x, z линии фасада */
export const PODKOVA_DOOR: [number, number] = (() => { const i = SLUM_FRONT.findIndex(h => SHOP_EXTRA[h[5]] === 'hall'), [x, z, w, d] = SLUM_FRONT[i]; return [x + houseDoorDx(i, w, x), z + d / 2]; })();
/** Лавка изнутри: глубина зала от фасада, толщина стен */
export const houseRoom = (d: number) => Math.min(d - 1.2, 6.5);
/** Коробки дома [x, z, w, d, этажей, лавка]: жильё — глухой корпус, лавка — стены первого этажа с проёмом, прилавок и полки, сверху этажи */
export function slumHouseBoxes([x, z, w, d, f, shop]: [number, number, number, number, number, number], i: number): LBox[] {
  const H = 3.8 + (f - 1) * 3.1 + 0.6, front = z + d / 2;
  if (!shopWalk(shop)) return [{ x, z, w, d, h: H, kind: 'pavilion' }];
  const D = houseRoom(d), zb = front - D, door = x + houseDoorDx(i, w, x), out: LBox[] = [];
  out.push({ x, z, w, d, h: H, kind: 'pavilion', y: SHOP_FLOOR });                                         // этажи над лавкой
  if (zb - (z - d / 2) > 0.05) out.push({ x, z: (z - d / 2 + zb) / 2, w, d: zb - (z - d / 2), h: SHOP_FLOOR, kind: 'pavilion' });   // подсобка за задней стеной
  for (const s of [-1, 1]) out.push({ x: x + s * (w / 2 - WT / 2), z: zb + D / 2, w: WT, d: D, h: SHOP_FLOOR, kind: 'wall' });
  const l0 = x - w / 2, l1 = door - 0.6, r0 = door + 0.6, r1 = x + w / 2;
  if (l1 - l0 > 0.05) out.push({ x: (l0 + l1) / 2, z: front - WT / 2, w: l1 - l0, d: WT, h: SHOP_FLOOR, kind: 'wall' });
  if (r1 - r0 > 0.05) out.push({ x: (r0 + r1) / 2, z: front - WT / 2, w: r1 - r0, d: WT, h: SHOP_FLOOR, kind: 'wall' });
  out.push({ x: door, z: front - WT / 2, w: 1.2, d: WT, h: SHOP_FLOOR, kind: 'wall', y: 2.3 });           // перемычка над дверью
  const [cx, cz, cw, cd] = shopCounter(x, w, zb, door);
  out.push({ x: cx, z: cz, w: cw, d: cd, h: 1.0, kind: 'desk' });                                          // прилавок
  out.push({ x, z: zb + 0.22, w: w - 2 * WT - 0.2, d: 0.44, h: 2.2, kind: 'locker' });                     // полки у задней стены
  out.push({ x: door - 0.57, z: front - 0.62, w: 0.08, d: 1.1, h: 2.2, kind: 'door' });                    // полотно распахнуто внутрь, к косяку
  const ex = SHOP_EXTRA[shop], sx = door > x ? -1 : 1;
  if (ex === 'tyres') out.push({ x: x + sx * (w / 2 - WT - 0.5), z: front - 1.2, w: 0.75, d: 0.75, h: 0.9, kind: 'prop' });
  for (const t of shopThings(shop, x, w, front, door)) out.push({ x: t.x, z: t.z, w: t.w, d: t.d, h: t.h, kind: 'prop' });
  return out;
}
/** Прилавок поперёк зала, в 1,7 м от задней стены; проход за него — со стороны, дальней от двери. x, z, ширина, глубина */
export function shopCounter(x: number, w: number, zb: number, door: number): [number, number, number, number] {
  const inner = w - 2 * WT, len = Math.max(1.6, inner - 1.4), sg = door > x ? 1 : -1;   // разрыв у дальней от двери стены
  return [x + sg * (inner / 2 - len / 2), zb + 1.75, len, 0.65];
}

// ——— лачуги ———
export interface ShackCell { cx: number; z: number; cw: number; d: number; h: number; open: boolean; /** дверь на север (к улице) или на юг */ north: boolean; dx: number; i: number; c: number }
/** Ряд лачуг [x, z, w, d, h] → клетушки. Ряды через один смотрят на улицу и друг на друга через проход (первый ряд — дверью к дороге).
 *  Лачуга Воронец (i = 0) глухая: вход в неё — дверь зала (halls.ts) */
export function shackCells([x, z, w, d, h]: [number, number, number, number, number], i: number): ShackCell[] {
  const n = Math.max(2, Math.round(w / 7)), cw = w / n, row = Math.max(0, Math.floor((z - 151) / 11)), north = row % 2 === 0;
  return Array.from({ length: n }, (_, c) => {
    const k = hash(i, c), hh = h * (0.85 + hash(c, i + 17) * 0.3);
    return { cx: x - w / 2 + cw * (c + 0.5), z, cw, d, h: hh, open: i > 0 && (i * 7 + c * 3) % 3 === 0, north, dx: (k - 0.5) * (cw - 2.4), i, c };
  });
}
const ST = 0.14;   // стенка лачуги: лист на каркасе
/** Мебель открытой клетушки: койка у задней стены, стол у передней с дальней от двери стороны, печка в заднем углу со стороны двери.
 *  u — поперёк (от середины клетушки), v — от передней стены внутрь; w, d — по u и v; h; вид */
export function shackFurniture(c: ShackCell): { u: number; v: number; w: number; d: number; h: number; what: 'cot' | 'table' | 'stove' }[] {
  const sg = c.dx >= 0 ? 1 : -1, iw = c.cw - 0.1 - 2 * ST, id = c.d - 2 * ST;
  return [
    { u: -sg * (iw / 2 - 1.05), v: id - 0.5, w: 2.0, d: 0.9, h: 0.5, what: 'cot' },
    { u: -sg * (iw / 2 - 0.4), v: 1.3, w: 0.7, d: 1.1, h: 0.76, what: 'table' },
    { u: sg * (iw / 2 - 0.4), v: id - 0.42, w: 0.6, d: 0.6, h: 1.0, what: 'stove' },
  ];
}
/** Точка клетушки (u, v) → местные x, z */
export const shackCellAt = (c: ShackCell, u: number, v: number): [number, number] => [c.cx + u, c.north ? c.z - c.d / 2 + ST + v : c.z + c.d / 2 - ST - v];
export function shackCellBoxes(c: ShackCell): LBox[] {
  const w = c.cw - 0.1;
  if (!c.open) return [{ x: c.cx, z: c.z, w, d: c.d, h: c.h, kind: 'shack' }];
  const fz = c.north ? c.z - c.d / 2 + ST / 2 : c.z + c.d / 2 - ST / 2, bz = c.north ? c.z + c.d / 2 - ST / 2 : c.z - c.d / 2 + ST / 2, out: LBox[] = [];
  out.push({ x: c.cx, z: bz, w, d: ST, h: c.h, kind: 'shack' });
  for (const s of [-1, 1]) out.push({ x: c.cx + s * (w / 2 - ST / 2), z: c.z, w: ST, d: c.d, h: c.h, kind: 'shack' });
  const door = c.cx + c.dx, l0 = c.cx - w / 2, l1 = door - 0.5, r0 = door + 0.5, r1 = c.cx + w / 2;
  if (l1 - l0 > 0.05) out.push({ x: (l0 + l1) / 2, z: fz, w: l1 - l0, d: ST, h: c.h, kind: 'shack' });
  if (r1 - r0 > 0.05) out.push({ x: (r0 + r1) / 2, z: fz, w: r1 - r0, d: ST, h: c.h, kind: 'shack' });
  out.push({ x: door, z: fz, w: 1.0, d: ST, h: c.h, kind: 'shack', y: 2.0 });   // над проёмом
  out.push({ x: door - 0.48, z: c.north ? fz + 0.5 : fz - 0.5, w: 0.08, d: 0.9, h: 1.95, kind: 'door' });   // дверь распахнута внутрь
  for (const f of shackFurniture(c)) { const [fx, fz2] = shackCellAt(c, f.u, f.v); out.push({ x: fx, z: fz2, w: f.w, d: f.d, h: f.h, kind: f.what === 'cot' ? 'bed' : f.what === 'table' ? 'desk' : 'prop' }); }
  return out;
}

// ——— касса Арки (#121) ———
/** Будка 7 × 4 м, окошко на юг (к улице). Внутри — стол под окошком и кассирша (clerk — от центра будки) */
export const KASSA = { w: 7, d: 4, h: 3.2, clerk: [0, 0.7] as [number, number], desk: 0.95 };
export function kassaBoxes(x: number, z: number): LBox[] {
  const { w, d, h } = KASSA;
  return [
    { x, z: z - d / 2 + 0.15, w, d: 0.3, h, kind: 'kiosk' }, { x, z: z + d / 2 - 0.15, w, d: 0.3, h, kind: 'kiosk' },
    ...[-1, 1].map(s => ({ x: x + s * (w / 2 - 0.15), z, w: 0.3, d: d - 0.6, h, kind: 'kiosk' as BoxKind })),
    { x, z, w: w + 0.8, d: d + 0.8, h: h + 0.5, kind: 'kiosk', y: h },   // крыша с козырьком
    { x, z: z + d / 2 - 0.55, w: 4.6, d: 0.5, h: KASSA.desk, kind: 'desk' },   // стол под окошком
  ];
}
