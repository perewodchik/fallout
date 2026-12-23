// Сто первый километр, второй заход (19.12.2026, баги владельца #110–#126): асфальт главной улицы, мощёная площадь перед Аркой,
// касса с окошком и кассиршей, столбы указателей и щита правил, барахольщики у Арки, кочки и щебень, задник за краем плато.
// Здесь — раскладка и столкновения (одно описание для вида и сервера), вид — apps/client/src/SlumOverhaul.tsx.
// Коробки кладёт рядом с PLATEAU_BOXES world.ts (SLUM_BOXES); жителей и их разговоры — places.ts (SLUM_FOLK, SLUM_DIALOGS).
// Документ: docs/locations/progress-audit/trushchoby.md
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, NpcLook } from '../mission.ts';
import { PLATEAU as P, PLATEAU_X0, pw, ARCH_KASSY, SLUM_FRONT_Z, SLUM_FRONT, SLUM_SHACKS, SLUM_KEEP, PLATEAU_BOXES, PLATEAU_INTERACT, CROWD_LOOPS, FOLK_PROPS, SLUM_CLUTTER, LAUNDRY } from './plateau.ts';
import { PROGRESS_FOLK, PROGRESS_DWELLERS } from './progress.ts';
import { HALL_INTERACT } from './halls.ts';
import { slumHouseBoxes, shackCells, shackCellBoxes, kassaBoxes, KASSA, houseDoorDx, houseRoom, shopCounter, SHOP_EXTRA } from './slumRooms.ts';
import { TOP_STATION_BOXES } from './expoEntry.ts';

/** Главная улица: асфальт от ворот Серпантина до восточного края, бордюры; к северу тротуар из бетонных плит до фасадов */
export const SLUM_ROAD = { x0: P.edge.x0, x1: P.edge.x1, z0: P.road.z - P.road.w / 2, z1: P.road.z + P.road.w / 2, walk: SLUM_FRONT_Z };
/** Площадь перед Аркой: бетонные плиты от стены до улицы, под турникетами — полоса гранитной брусчатки (#124) */
export const ARCH_PLAZA = { x0: -36, x1: 36, z0: P.wall.z1, z1: P.road.z - P.road.w / 2 };
/** Ямы в асфальте и лужи в них: x, z, радиус (вид — плоские пятна, ниже машины, столкновений нет) */
export const ROAD_HOLES: [number, number, number][] = (() => {
  const out: [number, number, number][] = []; let s = 4110;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let x = P.edge.x0 + 14; x < P.edge.x1 - 6; x += 9 + r() * 14) {
    if (Math.abs(x) < 20) continue;   // у Арки улицу латают
    out.push([x, SLUM_ROAD.z0 + 1.5 + r() * (P.road.w - 3), 0.6 + r() * 1.1]);
  }
  return out;
})();

/** Столбы-указатели «◄ СЕРПАНТИН» на северной обочине (#114): столб, к нему сбоку прикручена доска-стрелка */
export const SERP_POINTERS: number[] = [-125, -75, 45, 95, 140];
export const POINTER_Z = P.road.z + 7;
/** Самодельные столбы-указатели у устьев переулков: места в глубине Сто первого (Толкучка, Яма, клиника, бар, часовня) с улицы не видно.
 *  dir — куда уходит доска: 'in' — вглубь трущоб (+z, по переулку), 'w' / 'e' — вдоль улицы. Доски выше 2,1 м: под ними проходят */
export interface SlumGuide { x: number; z: number; to: { text: string; sub: string; dir: 'in' | 'w' | 'e' }[] }
export const SLUM_GUIDES: SlumGuide[] = [
  { x: 5.7, z: P.road.z + 8.6, to: [{ text: 'ТОЛКУЧКА', sub: 'рынок · всё за крышки', dir: 'w' }, { text: 'ЯМА', sub: 'бои · ставки', dir: 'in' }, { text: 'КЛИНИКА АДЫ', sub: 'по переулку до конца', dir: 'in' }] },
  { x: -82.7, z: P.road.z + 8.6, to: [{ text: 'БАР «СТО ГРАММ»', sub: 'по переулку', dir: 'in' }, { text: 'ЧАСОВНЯ', sub: 'мимо бара и направо', dir: 'in' }] },
];
export const GUIDE_H = 3.9, guideY = (i: number) => GUIDE_H - 0.5 - i * 0.55;
/** Щит «ПРАВИЛА ПОСЕЩЕНИЯ» перед турникетами (#122): центр и ширина; стоит на двух стойках, а не висит в воздухе */
export const RULES_SIGN = { x: -8, z: P.wall.z1 + 6, w: 7, y: 3.4 };

/** Бедняки у дороги и у Арки (#111: «неравенство, бедняки должны быть всякие»): x, z, куда смотрит, сидит ли (на ящике — его коробка 'bench') */
export const SLUM_POOR: { id: string; name: string; x: number; z: number; ry: number; sit?: number }[] = [
  { id: 'zs_beggar', name: 'Нищий Тимоша', x: -40, z: 149.9, ry: Math.PI, sit: 0.4 },
  { id: 'zs_veteran', name: 'Инвалид Степан', x: -42.5, z: 133.4, ry: 0, sit: 0.4 },
  { id: 'zs_bottles', name: 'Сборщица Галя', x: 62, z: 149.6, ry: Math.PI },
  { id: 'zs_kid', name: 'Пацан Шнырь', x: 8.5, z: 134.2, ry: Math.PI },
];
/** Кочки, щебень и строительный бой (#111): x, z, радиус, высота. Низкие (≤ 0,3 м) — по ним идут; выше — куча с коробкой */
export const SLUM_BUMPS: [number, number, number, number][] = (() => {
  const out: [number, number, number, number][] = []; let s = 7111;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // вдоль южной обочины и у стены Выставки — там, где не ходит машина и толпа
  for (let x = P.edge.x0 + 8; x < P.edge.x1 - 6; x += 6 + r() * 9) {
    if (Math.abs(x) < 38) continue;
    const z = r() < 0.5 ? SLUM_ROAD.z1 + 1.4 + r() * 1.6 : P.wall.z1 + 2.5 + r() * 2;
    if (SLUM_POOR.some(p => Math.hypot(p.x - x, p.z - z) < 4)) continue;
    out.push([x, z, 0.8 + r() * 1.4, 0.08 + r() * 0.2]);
  }
  return out;
})();

/** Бар «Сто грамм» (#117): лежачий барабан бетономешалки (ось вдоль x) — середина цилиндром 8 м, к торцам конусы; дверь в тамбуре
 *  из листа на северной стороне; вывеска на двух трубах; у восточного торца — грузовик-кухня носом на север. Местные коробки */
export const BAR = { r: 3.7, rEnd: 2.4, mid: 8, cy: 3.2, vest: [1.8, 1.4, 2.6] as [number, number, number], postX: 3.3, truck: { dx: 9.5, w: 2.6, l: 7 } };
export const barBoxes = (): [number, number, number, number, BoxKind, number][] => { const b = P.bar, T = BAR.truck;
  return [[b.x, b.z, BAR.mid, BAR.r * 2, 'pavilion', 6], ...[-1, 1].map(s => [b.x + s * (BAR.mid / 2 + 1.5), b.z, 3, (BAR.r + BAR.rEnd), 'pavilion', 5.4] as [number, number, number, number, BoxKind, number]),
    [b.x, b.z - BAR.r - BAR.vest[1] / 2 + 0.7, BAR.vest[0], BAR.vest[1], 'prop', BAR.vest[2]],
    ...[-1, 1].map(s => [b.x + s * BAR.postX, b.z - b.d / 2 - 0.45, 0.2, 0.2, 'pillar', 7.6] as [number, number, number, number, BoxKind, number]),
    [b.x + T.dx, b.z, T.w, T.l, 'prop', 3.2]]; };
/** Барахольщики у Арки (#126): кто, где стоит и что разложил. x, z — местные; ry — куда смотрит; лоток — перед ним */
export interface Vendor { id: string; name: string; x: number; z: number; ry: number; stall: 'badges' | 'seeds' | 'junk'; sit?: number; shop?: string }
export const ARCH_VENDORS: Vendor[] = [
  { id: 'zs_badges', name: 'Значкист Гоша', x: -15, z: 134.1, ry: Math.PI, stall: 'badges' },
  { id: 'zs_seeds', name: 'Бабка Нюра', x: -6.5, z: 134.2, ry: Math.PI, stall: 'seeds', sit: 0.42 },
  { id: 'zs_junk', name: 'Барахольщик Фёдор', x: 23, z: 134.1, ry: Math.PI, stall: 'junk', shop: 'fedor' },
];
/** Лоток перед продавцом: центр (местные), ширина, глубина, высота (коробка столкновения) */
export const vendorStall = (v: Vendor): [number, number, number, number, number] => v.stall === 'badges' ? [v.x, v.z - 0.95, 1.5, 0.6, 0.85]
  : v.stall === 'seeds' ? [v.x, v.z - 0.85, 0.7, 0.55, 0.62] : [v.x - 0.2, v.z - 1.05, 2.2, 0.9, 0.12];

// ——— плотность трущоб (#092, #115, #078): лачуги на пустырях между старыми рядами и заборы из листа между соседями ———
/** Что нельзя застраивать: старые коробки, лачуги, проходы, точки E и жители, пути толпы, вещи жителей. Местные координаты */
const BUSY: [number, number, number][] = [
  ...[...PROGRESS_FOLK, ...PROGRESS_DWELLERS].map(f => [f.x - PLATEAU_X0, f.z, 3.5] as [number, number, number]),
  ...[...PLATEAU_INTERACT, ...HALL_INTERACT].filter(i => i.x > 1900 && i.x < 2780).map(i => [i.x - PLATEAU_X0, i.z, 4.5] as [number, number, number]),
  ...FOLK_PROPS.map(([, x, z]) => [x, z, 2.5] as [number, number, number]), ...SLUM_CLUTTER.map(([x, z]) => [x, z, 1.5] as [number, number, number]),
];
const clearOf = (x: number, z: number, w: number, d: number, pad: number) =>
  !PLATEAU_BOXES.some(b => b.kind !== 'bound' && Math.abs(b.x - PLATEAU_X0 - x) < (b.w + w) / 2 + pad && Math.abs(b.z - z) < (b.d + d) / 2 + pad)
  && !SLUM_KEEP.some(([x0, x1, z0, z1]) => x + w / 2 + 1 > x0 && x - w / 2 - 1 < x1 && z + d / 2 + 1 > z0 && z - d / 2 - 1 < z1)
  && !BUSY.some(([bx, bz, r]) => Math.abs(bx - x) < w / 2 + r && Math.abs(bz - z) < d / 2 + r)
  && !LAUNDRY.some(([x0, x1, lz]) => x + w / 2 > x0 - 1 && x - w / 2 < x1 + 1 && Math.abs(lz - z) < d / 2 + 1.2)
  && !CROWD_LOOPS.some(l => l.pts.some(([px, pz], i) => { const [qx, qz] = l.pts[(i + 1) % l.pts.length]; for (let t = 0; t <= 1; t += 0.05) { const cx = px + (qx - px) * t, cz = pz + (qz - pz) * t; if (Math.abs(cx - x) < w / 2 + 3 && Math.abs(cz - z) < d / 2 + 3) return true; } return false; }));
/** Новые лачуги на пустырях: те же ряды из клетушек (x, z, ширина, глубина, высота), что SLUM_SHACKS; рисуются и сталкиваются так же */
export const SLUM_INFILL: [number, number, number, number, number][] = (() => {
  const out: [number, number, number, number, number][] = []; let s = 9201;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let z = 154; z < P.edge.z1 - 5; z += 5.0) for (let x = P.edge.x0 + 7; x < P.edge.x1 - 7; x += 3.0) {
    const w = 7 + Math.round(r() * 5), d = 5 + Math.round(r() * 1), h = 2.5 + r() * 1.1, cx = x + w / 2, cz = z + r();
    if (cx + w / 2 > P.edge.x1 - 3.5 || cz + d / 2 > P.edge.z1 - 4.5) continue;
    if (!clearOf(cx, cz, w, d, 2.3)) continue;
    if ([...SLUM_SHACKS, ...out].some(([ox, oz, ow, od]) => Math.abs(ox - cx) < (ow + w) / 2 + 2.3 && Math.abs(oz - cz) < (od + d) / 2 + 2.3)) continue;
    out.push([cx, cz, w, d, h]); x += w;
  }
  return out;
})();

/** Фонарные столбы в глубине Сто первого (#078, #185, #186): вдоль переулков, у Часовни, Ямы, клиники и вдоль южного парапета */
export const SLUM_DEEP_LAMPS: [number, number][] = [
  [-132, 184], [-132, 214], [-132, 232.5],
  [-85, 178], [-85, 206], [-85, 232.5],
  [-44, 198], [-44, 232.5],
  [-6, 176], [-6, 206], [-6, 232.5],
  [36, 188], [36, 232.5],
  [82, 214], [82, 232.5],
  [124, 178], [124, 210], [124, 232.5],
];
/** Дворовые бочки-жаровни в глубине района (тёплый свет и живые точки) */
export const SLUM_DEEP_FIRES: [number, number][] = [
  [-93.5, 204], [-108, 204], [-55, 191], [5.5, 198], [5.5, 207], [-20, 208], [41, 218], [-126, 224], [96, 224],
];
/** Дворовые скамейки и столики в глубине Сто первого (у Часовни, клиники, переулков) */
export const SLUM_DEEP_BENCHES: [number, number, number][] = [
  [-94.5, 207, -Math.PI / 2], [-109.5, 207, Math.PI / 2], [-102, 202.5, 0],
  [-21, 211, Math.PI / 2], [-7, 211, -Math.PI / 2],
  [-124, 231, Math.PI], [-62, 231, Math.PI], [12, 231, Math.PI], [76, 231, Math.PI],
];
/** Обжитые пустыри в глубине района: общая кухня между двумя переулками, постирочная Любы, огород у часовни, дровяной угол у котлована.
 *  Вид (SlumOverhaul.tsx, makeYard) и столкновение — отсюда: вид, x, z, ширина, глубина, высота */
export type YardKind = 'pit' | 'table' | 'bench' | 'wood' | 'post' | 'drums' | 'boiler' | 'tubs' | 'pump' | 'bed' | 'butt' | 'saw' | 'reel' | 'crate';
export const SLUM_YARD: [YardKind, number, number, number, number, number][] = [
  ['pit', 10.2, 171.2, 1.3, 1.3, 0.45], ['bench', 8.2, 171.2, 0.4, 1.8, 0.46], ['bench', 12.2, 171.2, 0.4, 1.8, 0.46], ['wood', 7.4, 175.4, 2.4, 0.8, 1.15], ['drums', 12.4, 175.4, 1.4, 0.7, 0.95],
  ['table', 10.2, 165.6, 2.8, 0.9, 0.78], ['bench', 10.2, 164.4, 2.6, 0.4, 0.46], ['bench', 10.2, 166.8, 2.6, 0.4, 0.46],
  ...[8, 12.4].flatMap(x => [163.6, 167.6].map((z): [YardKind, number, number, number, number, number] => ['post', x, z, 0.14, 0.14, 2.5])),
  ['boiler', 28.6, 167.2, 1.5, 1.0, 1.15], ['tubs', 32, 168.6, 1.9, 0.8, 0.8], ['pump', 26.4, 164.6, 0.4, 0.4, 1.35], ['wood', 26.6, 169.6, 2.0, 0.8, 0.9],
  ...[183.5, 186.5, 189.5].map((z): [YardKind, number, number, number, number, number] => ['bed', -98.5, z, 5, 1.2, 0.34]), ['butt', -95, 181.4, 0.7, 0.7, 1.0],
  ['wood', 46.4, 163.4, 0.8, 2.6, 1.2], ['saw', 46.4, 159.6, 1.5, 0.8, 0.85],
  ['reel', -57.5, 174.5, 1.3, 1.3, 0.72], ['crate', -58.9, 173.7, 0.5, 0.5, 0.45], ['crate', -56.2, 175.4, 0.5, 0.5, 0.45],
];
/** Верёвки постирочной: x0, x1, z (рисует PlateauLife Laundry вместе с дворовыми) */
export const SLUM_YARD_LINES: [number, number, number][] = [[25, 30.4, 157.8], [25, 30.4, 160.4]];
/** Все ряды лачуг с номером для жребия клетушек (старые — 0…, новые — с 100) */
export const ALL_SHACKS: { s: [number, number, number, number, number]; i: number }[] = [...SLUM_SHACKS.map((s, i) => ({ s, i })), ...SLUM_INFILL.map((s, i) => ({ s, i: 100 + i }))];
/** Заборы из листа между соседними лачугами одного ряда, по линии фасадов; посередине калитка 1,6 м. x0, x1, z, высота */
export const SLUM_FENCES: [number, number, number, number][] = (() => {
  const out: [number, number, number, number][] = [], rows = ALL_SHACKS.map(a => a.s).filter((_, k) => k > 0).sort((a, b) => a[0] - b[0]);
  for (const a of rows) { const b = rows.filter(o => o !== a && o[0] > a[0] && Math.abs(o[1] - a[1]) < 1.6).sort((p, q) => p[0] - q[0])[0]; if (!b) continue;
    const x0 = a[0] + a[2] / 2 + 0.05, x1 = b[0] - b[2] / 2 - 0.05, gap = x1 - x0; if (gap < 3 || gap > 10) continue;
    const z = (a[1] + b[1]) / 2 + (Math.max(0, Math.floor((a[1] - 151) / 11)) % 2 === 0 ? -1 : 1) * (Math.min(a[3], b[3]) / 2 - 0.3);   // по фасадной стороне
    if (SLUM_KEEP.some(([kx0, kx1, kz0, kz1]) => x1 > kx0 && x0 < kx1 && z > kz0 - 1 && z < kz1 + 1) || BUSY.some(([bx, bz, rr]) => bx > x0 - rr && bx < x1 + rr && Math.abs(bz - z) < rr)) continue;
    out.push([x0, x1, z, 1.8 + ((a[0] * 7) % 5) * 0.08]); }
  return out;
})();
/** Пролёты забора: от x0 до калитки и от калитки до x1 */
export const fenceSpans = ([x0, x1]: [number, number, number, number]): [number, number][] => { const m = (x0 + x1) / 2; return [[x0, m - 0.8], [m + 0.8, x1]].filter(([a, b]) => b - a > 0.3) as [number, number][]; };

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number, y?: number): Box => ({ x: PLATEAU_X0 + x, z, w, d, h, kind, ...(y ? { y } : {}) });
/** Столкновения второго захода (мировые координаты). Лачуги и дома Сто первого — тоже здесь: у части клетушек и у лавок
 *  первых этажей теперь есть вход (#113), коробка стала стенами с проёмом (slumRooms.ts) */
export const SLUM_BOXES: Box[] = (() => {
  const out: Box[] = [];
  for (const x of SERP_POINTERS) out.push(B(x, POINTER_Z, 0.22, 0.22, 'pillar', 3));
  for (const g of SLUM_GUIDES) out.push(B(g.x, g.z, 0.22, 0.22, 'pillar', GUIDE_H));
  for (const [x, z, w, d, k, h] of barBoxes()) out.push(B(x, z, w, d, k, h));
  for (const s of [-1, 1]) out.push(B(RULES_SIGN.x + s * (RULES_SIGN.w / 2 - 0.4), RULES_SIGN.z - 0.1, 0.2, 0.2, 'pillar', RULES_SIGN.y + 0.8));
  for (const [x, z] of ARCH_KASSY) out.push(...kassaBoxes(x, z).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y)));
  for (const p of SLUM_POOR) if (p.sit) out.push(B(p.x, p.z + (p.ry ? -1 : 1) * 0.05, 0.45, 0.45, 'bench', p.sit));
  for (const v of ARCH_VENDORS) { const [x, z, w, d, h] = vendorStall(v); if (h > 0.3) out.push(B(x, z, w, d, 'stall', h)); if (v.sit) out.push(B(v.x, v.z + 0.05, 0.45, 0.45, 'bench', v.sit)); }
  for (const [x, z, rad, h] of SLUM_BUMPS) if (h > 0.3) out.push(B(x, z, rad * 1.4, rad * 1.4, 'pile', h));
  SLUM_FRONT.forEach((h, i) => out.push(...slumHouseBoxes(h, i).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y))));
  for (const { s, i } of ALL_SHACKS) for (const c of shackCells(s, i)) out.push(...shackCellBoxes(c).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y)));
  for (const f of SLUM_FENCES) for (const [a, b] of fenceSpans(f)) out.push(B((a + b) / 2, f[2], b - a, 0.12, 'fence', f[3]));
  for (const [x, z] of SLUM_DEEP_LAMPS) out.push(B(x, z, 0.32, 0.32, 'pillar', 5.4));
  for (const [x, z] of SLUM_DEEP_FIRES) out.push(B(x, z, 0.8, 0.8, 'barrel', 1.0));
  for (const [x, z, ry] of SLUM_DEEP_BENCHES) { const s = Math.abs(Math.sin(ry)) > 0.7; out.push(B(x, z, s ? 0.65 : 1.9, s ? 1.9 : 0.65, 'bench', 0.85)); }
  for (const [k, x, z, w, d, h] of SLUM_YARD) out.push(B(x, z, w, d, k === 'post' ? 'pillar' : k === 'bench' || k === 'crate' ? 'bench' : 'prop', h));
  out.push(...TOP_STATION_BOXES);
  return out;
})();

// ——— люди: кассирша в окошке и барахольщики у Арки ———
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.05, mood: 'calm', ...o });
export interface SlumFolk { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk: true; idle?: string; sit?: number; shop?: string; at?: [number, number] }
const F = (id: string, name: string, [x, z]: [number, number], yaw: number, look: NpcLook, o: Partial<SlumFolk> = {}): SlumFolk => { const [wx, wz] = pw(x, z); return { id, name, x: wx, z: wz, yaw, look, talk: true, ...o }; };
/** Хозяева лавок Сто первого: [лавка SLUM_SHOPS, id, имя, облик, торговля из SLUM_TRADE]. Стоят за прилавком лицом к двери */
const KEEPERS: [number, string, string, NpcLook, string?][] = [
  [0, 'zs_hotel', 'Хозяйка «Привала» Раиса', K('f', 1, 'Hair_SimpleParted', '#8a7a6a', '#6a5a4a', '#b8644e', { build: 0.75, dirt: 0.3 })],
  [1, 'zs_ammo', 'Оружейник Кузьма', K('m', 2, 'Hair_Buzzed', '#4a4038', '#4a3d30', '#8a7a5a', { beard: true, build: 0.7, dirt: 0.5, mood: 'stern' }), 'kuzma'],
  [2, 'zs_water', 'Водовоз Прохор', K('m', 1, 'Hair_SimpleParted', '#6a5a3a', '#3e4f66', '#5e8c86', { build: 0.6, dirt: 0.35 }), 'prohor'],
  [3, 'zs_bar', 'Рюмочница Клавдия', K('f', 2, 'Hair_Long', '#5a2a1a', '#7a6650', '#c39a3e', { build: 0.65, dirt: 0.25, mood: 'smile' })],
  [4, 'zs_pawn', 'Ломбардщик Захар', K('m', 0, 'Hair_SimpleParted', '#b0a898', '#5f5b54', '#c39a3e', { build: 0.35, dirt: 0.15, height: 0.95 }), 'zahar'],
  [6, 'zs_uyut', 'Хозяйка «Уюта» Элла', K('f', 0, 'Hair_Long', '#2a1a14', '#8a4e2c', '#d9ccae', { build: 0.5, dirt: 0.1 })],
  [7, 'zs_barber', 'Парикмахер Семён', K('m', 3, 'Hair_SimpleParted', '#1a1410', '#9c978c', '#b8644e', { build: 0.4, dirt: 0.1, mood: 'smile' })],
  [8, 'zs_cans', 'Лавочница Тамара', K('f', 3, 'Hair_SimpleParted', '#3a2a20', '#7b7a52', '#d9ccae', { build: 0.8, dirt: 0.3 }), 'tamara'],
  [9, 'zs_radio', 'Радист Валентин', K('m', 1, 'Hair_Long', '#7a6a4a', '#5e8c86', '#4a3d30', { build: 0.3, dirt: 0.3, mood: 'worried' }), 'valentin'],
  [10, 'zs_pills', 'Аптекарша Дора Львовна', K('f', 1, 'Hair_SimpleParted', '#c8c0b0', '#d9ccae', '#5e8c86', { build: 0.45, dirt: 0.05, mood: 'stern', height: 0.94 }), 'dora'],
  [11, 'zs_video', 'Киномеханик Гоги', K('m', 2, 'Hair_Buzzed', '#1a1614', '#4a3d30', '#b8644e', { beard: true, build: 0.6, dirt: 0.25, mood: 'smile' })],
  [12, 'zs_tattoo', 'Татуировщица Рита', K('f', 2, 'Hair_Buzzed', '#1a1410', '#4e2e1e', '#8a4e2c', { build: 0.45, dirt: 0.2 })],
];
export const SHOP_KEEPERS: SlumFolk[] = KEEPERS.flatMap(([shop, id, name, look, trade]) => { const i = SLUM_FRONT.findIndex(h => h[5] === shop); if (i < 0 || SHOP_EXTRA[shop] === 'hall') return [];
  const [x, z, w, d] = SLUM_FRONT[i], zb = z + d / 2 - houseRoom(d), [cx, cz] = shopCounter(x, w, zb, x + houseDoorDx(i, w, x));
  return [F(id, name, [cx, zb + 0.93], 0, look, trade ? { shop: trade, at: pw(cx + 0.9, cz + 0.8) } : {})]; });
export const SLUM_FOLK: SlumFolk[] = [
  ...SHOP_KEEPERS,
  // кассирша за окошком левой кассы (правая, «Почётный посетитель», закрыта — у неё стоит очередь, progress.ts)
  F('zs_cashier', 'Кассирша Зинаида Петровна', [ARCH_KASSY[0][0] + KASSA.clerk[0], ARCH_KASSY[0][1] + KASSA.clerk[1]], 0, K('f', 1, 'Hair_SimpleParted', '#5a3a2a', '#3e4f66', '#e8b83a', { mood: 'stern', build: 0.7, height: 0.96 })),
  ...ARCH_VENDORS.map(v => F(v.id, v.name, [v.x, v.z], v.ry, v.stall === 'badges' ? K('m', 1, 'Hair_Buzzed', '#3a2a1a', '#5a4a3a', '#d9ccae', { dirt: 0.45, build: 0.35, mood: 'smile' })
    : v.stall === 'seeds' ? K('f', 0, 'Hair_SimpleParted', '#d8d2c4', '#5a4a6a', '#a89070', { dirt: 0.4, build: 0.7, height: 0.92 })
      : K('m', 2, 'Hair_Long', '#6a6050', '#4a3d30', '#8a7a5a', { beard: true, dirt: 0.8, build: 0.5 }),
  { ...(v.sit ? { idle: 'sit', sit: v.sit } : {}), ...(v.shop ? { shop: v.shop, at: pw(v.x + 1.6, v.z - 0.6) } : {}) })),
  ...SLUM_POOR.map((p, i) => F(p.id, p.name, [p.x, p.z], p.ry, [
    K('m', 2, 'Hair_Long', '#5a5048', '#4a3d30', '#5a4a3a', { beard: true, dirt: 1, build: 0.25, mood: 'worried' }),
    K('m', 1, 'Hair_Buzzed', '#8a8478', '#4a5a4a', '#6a6050', { beard: true, dirt: 0.8, build: 0.45, mood: 'stern' }),
    K('f', 3, 'Hair_Long', '#3a2a1a', '#6a5a4a', '#8a6a5a', { dirt: 0.85, build: 0.3, mood: 'worried' }),
    K('m', 0, 'Hair_Buzzed', '#c8a060', '#5a4a3a', '#8a7a5a', { dirt: 0.9, height: 0.74, build: 0.12, mood: 'smile' }),
  ][i], p.sit ? { idle: 'sit', sit: p.sit } : {})),
];
/** Лавка барахольщика (economy.ts SHOPS) */
export const SLUM_TRADE = {
  fedor: { id: 'fedor', name: 'Барахольщик Фёдор', title: 'У АРКИ · БАРАХЛО', caps: 220, stock: { clock: 1, phone: 1, tube_radio: 1, cloth: 6, tape: 2, glue: 2, water: 4 }, buys: ['junk', 'part'] },
  kuzma: { id: 'kuzma', name: 'Оружейник Кузьма', title: 'СТО ПЕРВЫЙ · ПАТРОНЫ', caps: 300, stock: { ammo10: 120, ammo556: 60, shell12: 32, ammo44: 18 }, buys: ['ammo', 'weapon'] },
  prohor: { id: 'prohor', name: 'Водовоз Прохор', title: 'СТО ПЕРВЫЙ · ВОДА', caps: 120, stock: { water: 14, boiled_water: 10, dirty_water: 8 }, buys: ['junk'] },
  zahar: { id: 'zahar', name: 'Ломбардщик Захар', title: 'СТО ПЕРВЫЙ · ЛОМБАРД', caps: 450, stock: { clock: 2, phone: 1 }, buys: ['junk', 'weapon', 'part'] },
  tamara: { id: 'tamara', name: 'Лавочница Тамара', title: 'СТО ПЕРВЫЙ · КОНСЕРВЫ', caps: 160, stock: { stew: 10, pickles: 4, cola: 4 }, buys: ['aid'] },
  valentin: { id: 'valentin', name: 'Радист Валентин', title: 'СТО ПЕРВЫЙ · РАДИОДЕТАЛИ', caps: 200, stock: { elec: 8, copper: 10, screw: 12, tape: 3, tube_radio: 1 }, buys: ['part', 'junk'] },
  dora: { id: 'dora', name: 'Аптекарша Дора Львовна', title: 'СТО ПЕРВЫЙ · АПТЕКА № 101', caps: 220, stock: { bandage: 10, stim: 4, radaway: 3, radshield: 2, chem: 6 }, buys: ['aid'] },
};
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (t = 'Понятно.') => ({ text: t, ok: 'start' }), bye = (t = 'Не нужно.') => ({ text: t, ok: 'bye' });
export const SLUM_DIALOGS: Record<string, Record<string, DlgNode>> = (() => {
  const zi = say('Кассирша Зинаида Петровна'), go = say('Значкист Гоша'), nu = say('Бабка Нюра'), fe = say('Барахольщик Фёдор');
  const ti = say('Нищий Тимоша'), st = say('Инвалид Степан'), ga = say('Сборщица Галя'), sh = say('Пацан Шнырь');
  return {
    zs_hotel: { start: say('Хозяйка «Привала» Раиса')('Койка пять крышек, верхняя четыре. Сапоги на матрас не класть, я потом на нём сама сплю.', [{ text: 'Есть свободные?', ok: 'a' }, { text: 'Кто у вас живёт?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Хозяйка «Привала» Раиса')('Сегодня нет, третий день дождя ждут, никто не съезжает. Приходите после ярмарки.', [ok()]), b: say('Хозяйка «Привала» Раиса')('Кто на билет копит. Один копит шестой год. Как накопит, так цену поднимут.', [ok()]), bye: say('Хозяйка «Привала» Раиса')('Дверью не хлопайте, ночная смена спит.', undefined, 'bye') },
    zs_ammo: { start: say('Оружейник Кузьма')('Патрон свой, капсюль чужой, претензии в письменном виде. Чего калибром?', [{ text: 'Осечки бывают?', ok: 'a' }, { text: 'Почините нам ствол?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Оружейник Кузьма')('Одна на сотню. Кому попалась, тот не жаловался.', [ok()]), b: say('Оружейник Кузьма')('Верстак занят до пятницы: сержант с КПП сдал пять штук и ни одного масла не принёс.', [ok()]), bye: say('Оружейник Кузьма')('На улице не пробуйте. Постреляли тут уже.', undefined, 'bye') },
    zs_water: { start: say('Водовоз Прохор')('Литр честный, до риски. Фильтр меняли в среду. В какую среду, не спрашивайте.', [{ text: 'Откуда воду возите?', ok: 'a' }, { text: 'А подешевле есть?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Водовоз Прохор')('С колонки у шестого километра. Наверху фонтаны бьют, а мне оттуда ведра не дают.', [ok()]), b: say('Водовоз Прохор')('Мутная есть. Кипятить полчаса, потом нюхать, потом думать.', [ok()]), bye: say('Водовоз Прохор')('Тару верните, канистры нынче дороже воды.', undefined, 'bye') },
    zs_bar: { start: say('Рюмочница Клавдия')('Стоя пьют, стоя платят. Сядешь, потом не поднимешь. Чего вам?', [{ text: 'Наливайте.', ok: 'a' }, { text: 'Что нового слышно?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Рюмочница Клавдия')('Рано вам. Гляньте на себя: с дороги, пыльные. Сначала воды у Прохора, потом ко мне.', [ok()]), b: say('Рюмочница Клавдия')('Говорят, муки опять не привезут. Как хлеба нет, так ко мне очередь.', [ok()]), bye: say('Рюмочница Клавдия')('Стаканы на стол, не в карман.', undefined, 'bye') },
    zs_pawn: { start: say('Ломбардщик Захар')('Берём всё. Совесть не берём, её тут никто не выкупает.', [{ text: 'Часто выкупают?', ok: 'a' }, { text: 'Чьи это часы у стены?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Ломбардщик Захар')('Обручальные выкупают. Инструмент нет. Из этого я и понимаю, как дела в районе.', [ok()]), b: say('Ломбардщик Захар')('Бригадира со стройки Шпиля. Оставил на неделю, двадцать лет назад. Завожу каждое утро, вдруг зайдёт.', [ok()]), bye: say('Ломбардщик Захар')('Квитанцию не теряйте, без неё я вас не знаю.', undefined, 'bye') },
    zs_uyut: { start: say('Хозяйка «Уюта» Элла')('На час или на ночь? Имён не спрашиваю, ботинки снимают у двери.', [{ text: 'Нам просто отдохнуть.', ok: 'a' }, { text: 'Дирекция не гоняет?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Хозяйка «Уюта» Элла')('Все так говорят. Свободно будет к вечеру, бельё сохнет.', [ok()]), b: say('Хозяйка «Уюта» Элла')('Дирекция у меня по четвергам. Второй номер, просят не шуметь.', [ok()]), bye: say('Хозяйка «Уюта» Элла')('Занавеску задёрните за собой.', undefined, 'bye') },
    zs_barber: { start: say('Парикмахер Семён')('Садитесь, кто первый. Стрижка, бритьё. Зубы не рвём, это через дорогу и по пьяни.', [{ text: 'Кого стрижёте чаще?', ok: 'a' }, { text: 'Что за одеколон?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Парикмахер Семён')('Кто наверх собрался. Лохматых турникет не любит. Я считай тоже пропуска выдаю.', [ok()]), b: say('Парикмахер Семён')('«Рассвет», довоенный. На бороду капля, на рану две, внутрь ни одной. Проверено Клавдией.', [ok()]), bye: say('Парикмахер Семён')('Чёлку не трогайте сами, приходите.', undefined, 'bye') },
    zs_cans: { start: say('Лавочница Тамара')('Банки без этикеток, крышки не вздутые. Что внутри, сама гадаю.', [{ text: 'А если там краска?', ok: 'a' }, { text: 'Мука есть?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Лавочница Тамара')('Тогда у вас будет краска. Один забор покрасил, доволен.', [ok()]), b: say('Лавочница Тамара')('Нет. Второй раз спросите, и второй раз нет. Мука вся у Баргузиных, туда и ходите.', [ok()]), bye: say('Лавочница Тамара')('Банку сдадите, полкрышки верну.', undefined, 'bye') },
    zs_radio: { start: say('Радист Валентин')('Тише. Слышите? Вот, пропало. Лампы, провод, аккумуляторы, говорите шёпотом.', [{ text: 'Что вы ловите?', ok: 'a' }, { text: 'Приёмник почините?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Радист Валентин')('Каждую ночь в девять сорок семь Шпиль щёлкает в эфире. Один раз. Я четыре года записываю.', [ok()]), b: say('Радист Валентин')('Если лампа цела, починю. Если не цела, продам вам лампу. Так и живу.', [ok()]), bye: say('Радист Валентин')('Провод под ногами не рвите.', undefined, 'bye') },
    zs_pills: { start: say('Аптекарша Дора Львовна')('На что жалуетесь? Если на жизнь, это к Клавдии. Если на рану, показывайте.', [{ text: 'Антирад настоящий?', ok: 'a' }, { text: 'Много больных?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Аптекарша Дора Львовна')('Настоящий. Поддельный продают у Арки, он сладкий. Мой горький, от него и толк.', [ok()]), b: say('Аптекарша Дора Львовна')('Кашель у всех, кто в Котловане живёт. Там сыро. Я писала в Дирекцию, прислали плакат.', [ok()]), bye: say('Аптекарша Дора Львовна')('Бинт стирать в кипятке, слышите меня?', undefined, 'bye') },
    zs_video: { start: say('Киномеханик Гоги')('Заходите, садитесь! Сегодня «Завтра — это мы». Завтра тоже «Завтра — это мы».', [{ text: 'Другого кино нет?', ok: 'a' }, { text: 'О чём фильм?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Киномеханик Гоги')('Была вторая плёнка, комедия. Засмотрели до дыр. Теперь её рассказываю я, со звуками.', [ok()]), b: say('Киномеханик Гоги')('Как всем хорошо в будущем. Люди плачут. Я раньше думал, от радости.', [ok()]), bye: say('Киномеханик Гоги')('Приходите к вечеру, буду за комедию.', undefined, 'bye') },
    zs_tattoo: { start: say('Татуировщица Рита')('Набью что угодно, сведу за двойную. Имена не советую, их сводят чаще всего.', [{ text: 'Что бьют чаще?', ok: 'a' }, { text: 'Больно?', ok: 'b' }, bye('Мы пойдём.')]), a: say('Татуировщица Рита')('Билет на Выставку. На запястье, с номером. Турникет не верит, а людям приятно.', [ok()]), b: say('Татуировщица Рита')('Мне нет. Кричать можно, стенка у Гоги тонкая, решат, что кино.', [ok()]), bye: say('Татуировщица Рита')('Надумаете, эскизы на стене.', undefined, 'bye') },
    zs_cashier: {
      start: zi('Суточный, сто крышек или двадцать пять жетонов. Деньги в лоток, билет из лотка. Следующий.', [{ text: 'А по пропуску с КПП пустят?', ok: 'pass' }, { text: 'Почему правая касса закрыта?', ok: 'right' }, bye('Пока не надо.')]),
      pass: zi('Картонка сержанта — на машину, до Арки. Турникет её не читает, ему нужен билет с номерком камеры хранения. Так что ко мне.', [ok()]),
      right: zi('«Почётный посетитель», две тысячи. Её открывают, когда приезжает кто-нибудь почётный. Последний раз открывали в позапрошлом году. Люди всё равно стоят.', [ok()]),
      bye: zi('Билет на руки, оружие сдать у рамки. Следующий.', undefined, 'bye'),
    },
    zs_badges: {
      start: go('Значок «Я был в Будущем»! Латунь, эмаль, булавка своя. Наверху такой же за жетон, у меня за три крышки.', [{ text: 'Откуда у вас значки?', ok: 'where' }, { text: 'Кто их берёт?', ok: 'who' }, bye()]),
      where: go('Сувенирный «Изобилия» выбрасывает брак. Эмаль поплыла, буква кривая. Я подбираю. Кривое будущее дешевле.', [ok()]),
      who: go('Те, кто на билет не накопил. Повесит на грудь и как будто сходил. Покупают больше, чем наверху, честное слово.', [ok()]),
      bye: go('Будете выходить — подходите. Выходящие щедрее.', undefined, 'bye'),
    },
    zs_seeds: {
      start: nu('Семечки, сынок. Стакан крышка. Жареные, с солью. Наверх с ними не пускают, так что лузгай здесь.', [{ text: 'Давно тут сидите?', ok: 'long' }, { text: 'Почему наверх нельзя?', ok: 'why' }, bye('Спасибо, бабушка.')]),
      long: nu('С открытия. Двадцать лет. Внучка на открытии ленточку резала. Теперь подметает Проспект.', [ok()]),
      why: nu('Шелуху роботы не любят. Метёлка за одним шёл до самого фонтана. Мусор, говорит, мусор. Так и не понял, кого он имел в виду.', [ok()]),
      bye: nu('Иди с богом. Шелуху в урну.', undefined, 'bye'),
    },
    zs_junk: {
      start: fe('Часы, приёмник, телефон с диском. Всё с той стороны стены. Что там выкинули, тут ещё послужит.', [{ text: 'Как это сюда попадает?', ok: 'how' }, bye()]),
      how: fe('Мусорная машина Выставки ездит через техворота. Шофёр мне кум. Остальное не спрашивайте.', [ok()]),
      bye: fe('Будет что лишнее — несите, разберусь.', undefined, 'bye'),
    },
    zs_beggar: {
      start: ti('Подайте на билет, люди добрые. Сто крышек, и я в будущем. Шучу. Подайте на хлеб.', [{ text: 'Давно здесь сидите?', ok: 'long' }, { text: 'Почему не наверху?', ok: 'up' }, bye('Нечего дать.')]),
      long: ti('С тех пор, как Котлован затопило. Работал там, землю возил. Работа кончилась, Выставка осталась.', [ok()]),
      up: ti('Наверху меня робот развернёт ещё у рамки. Рваное не положено. Будущее, говорят, в чистом.', [ok()]),
      bye: ti('И на том спасибо. Машиной не задавите, я тут сижу.', undefined, 'bye'),
    },
    zs_veteran: {
      start: st('Стройбат, второй участок. Эту стену мы клали. Теперь я с этой стороны, а она с той.', [{ text: 'Вы строили Выставку?', ok: 'built' }, { text: 'Что с ногой?', ok: 'leg' }, bye('Удачи вам.')]),
      built: st('Арку, стену, фундамент Шпиля. На открытии нам дали по значку и по ведомости. Значок я продал. Ведомость храню.', [ok()]),
      leg: st('Плита с крана. Директор лично руку жал в больнице. Потом его фотограф ушёл, и Директор тоже ушёл.', [ok()]),
      bye: st('Иди. Стену мою там не трогай.', undefined, 'bye'),
    },
    zs_bottles: {
      start: ga('Бутылку не выкидывай, мне отдай. Стекло наверху принимают по крышке за три. Если через стену передать.', [{ text: 'Через стену?', ok: 'wall' }, bye('Нет бутылок.')]),
      wall: ga('Там у техворот мусорщик, он берёт. Себе две крышки, мне одну. Честно, по-соседски.', [ok()]),
      bye: ga('Будет пустая — я тут, у фонаря.', undefined, 'bye'),
    },
    zs_kid: {
      start: sh('Дядь, а вы наверх идёте? Принесите мороженого. Я его видел, оно розовое, на палочке.', [{ text: 'Ты наверху был?', ok: 'up' }, { text: 'Где твои родители?', ok: 'mom' }, bye('Посмотрим.')]),
      up: sh('Один раз. Под турникетом пролез, меня робот за шиворот вынес. Зато я колесо видел. Оно не крутится, но красивое.', [ok()]),
      mom: sh('Мамка на Толкучке лампы продаёт. Отец в Котловане, на работе. Давно уже на работе.', [ok()]),
      bye: sh('Розовое! На палочке!', undefined, 'bye'),
    },
  };
})();
