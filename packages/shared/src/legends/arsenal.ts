// Форт «Арсенал-9» — база Ордена Стального Купола. Ворота на восток, к шоссе №7; стоит на юге долины, между Сухим Ключом и погостом; внутри плац, штаб «Цитадель», ангар брони, казарма и тир.
// Чтобы надеть «Молот», надо пройти «Испытание огнём»: вернуть ячейку пропавшего дозора. Документ — docs/locations/arsenal-9.md
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, DlgNode, NpcLook } from '../mission.ts';
import type { Container } from '../items.ts';
import { S } from '../stages.ts';
import { ramp, type Stair } from '../ramps.ts';

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
/** Коробка на высоте: низ y, верх h */
const U = (x: number, z: number, w: number, d: number, y: number, h: number, kind: BoxKind = 'wall'): Box => ({ x, z, w, d, h, y, kind });
/** Верх стены и пола башен: по нему ходят. walk — толщина стены */
export const FORT = { x: 489, z: 650, x0: 447, x1: 531, z0: 606, z1: 694, gate: { x: 531, z: 636, w: 8 }, wall: 4.4, walk: 3,
  hq: { x: 466, z: 636, w: 30, d: 26, h: 8.4, f2: 4 }, hangar: { x: 468, z: 678, w: 34, d: 22, h: 7.6 }, barracks: { x: 513, z: 678, w: 28, d: 12, h: 4 },
  mess: { x: 470, z: 615.5, w: 26, d: 10.6, h: 4 }, med: { x: 492, z: 615.5, w: 10, d: 10, h: 4 }, store: { x: 509, z: 615.5, w: 17, d: 10, h: 4.4 }, range: { x: 512, z: 687.6 } };
const hut = (id: string, name: string, o: { x: number; z: number; w: number; d: number; h: number }, door: 'n' | 's' | 'e', dw = 2) => ({ id, name, x: o.x, z: o.z, w: o.w, d: o.d, door, kind: 'wall' as BoxKind, h: o.h, dw });
export const FORT_HUTS = [
  hut('f_hq', 'Цитадель', FORT.hq, 'e', 3.4), hut('f_hangar', 'Ангар брони', FORT.hangar, 'n', 7), hut('f_barracks', 'Казарма Ордена', FORT.barracks, 'n', 2.2),
  hut('f_mess', 'Столовая', FORT.mess, 'e', 2.2), hut('f_med', 'Лазарет', FORT.med, 's', 2), hut('f_store', 'Склад Ордена', FORT.store, 's', 2.6),
];
/** Двор форта для пути ИИ: внутрь — только через ворота */
export const FORT_REGION = { id: 'fort', x0: FORT.x0, x1: FORT.x1, z0: FORT.z0, z1: FORT.z1, door: [FORT.gate.x, FORT.gate.z] as [number, number], out: [1, 0] as [number, number], open: true };
const { x0, x1, z0, z1, gate, wall: H, walk: T } = FORT, HQ = FORT.hq, hx0 = HQ.x - HQ.w / 2, hx1 = HQ.x + HQ.w / 2, hz0 = HQ.z - HQ.d / 2, hz1 = HQ.z + HQ.d / 2, F2 = HQ.f2;
export const FORT_STANDS: [number, number, number][] = [[456, 685.2, 0], [460.6, 685.2, 0], [465.2, 685.2, 0], [469.8, 685.2, 0]];
/** Ворота ангара: стоят закрытыми, пока Орден не принял (флаг order_in) */
export const HANGAR_DOOR = { x: FORT.hangar.x, z: FORT.hangar.z - FORT.hangar.d / 2, w: 7, h: 5.2 };
/** Две створки на рельсе снаружи стены: w — ширина створки, t — толщина, off — на сколько рельс впереди стены (мимо контрфорсов), open — на сколько створка отъезжает.
 *  Из этих же чисел рисует ворота Fort.tsx (HangarGate): открытые створки стоят у стены по бокам проёма, и сквозь них не пройти */
export const HANGAR_LEAF = { w: 3.7, h: 5.24, t: 0.2, off: 0.56, open: 3.6 };
export const fortDoorBoxes = (open: boolean): Box[] => [-1, 1].map(s => B(HANGAR_DOOR.x + s * (HANGAR_LEAF.w / 2 + (open ? HANGAR_LEAF.open : 0)), HANGAR_DOOR.z - HANGAR_LEAF.off, HANGAR_LEAF.w, HANGAR_LEAF.t + 0.1, 'wall', HANGAR_LEAF.h));
/** Рамы ангара (стойки у длинных стен и ферма над ними), x. Две средние стоят по бокам ворот: при ровном шаге обе стойки торчали прямо в проёме */
export const HANGAR_FRAMES = [453.8, 458.9, 463.95, 472.05, 477.1, 482.2];
/** Лестницы: четыре на стены, две на галерею Цитадели */
export const FORT_STAIRS: Stair[] = [
  { x0: 518, x1: 526, z0: z0 + T / 2, z1: z0 + T / 2 + 1.8, axis: 'x', a: 0, b: H }, { x0: 487, x1: 495, z0: z1 - T / 2 - 1.8, z1: z1 - T / 2, axis: 'x', a: 0, b: H },
  { x0: x1 - T / 2 - 1.8, x1: x1 - T / 2, z0: 648, z1: 656, axis: 'z', a: H, b: 0 }, { x0: x0 + T / 2, x1: x0 + T / 2 + 1.8, z0: 653, z1: 661, axis: 'z', a: 0, b: H },
  { x0: 462, x1: 470, z0: hz0 + 5.5, z1: hz0 + 7.3, axis: 'x', a: F2, b: 0 }, { x0: 462, x1: 470, z0: hz1 - 7.3, z1: hz1 - 5.5, axis: 'x', a: F2, b: 0 },
];
/** Башни ворот и угловые бастионы: [x, z, ширина, глубина] — сплошные до уровня стены */
export const GATE_HOUSE = { x: x1, w: 8, z0: gate.z - 10, z1: gate.z + 10, top: 7.6 };
export const BASTIONS: [number, number][] = [[x0, z0], [x0, z1], [x1, z0], [x1, z1]];
export const BASTION = 8;
const PH = H + 1.1, b2 = BASTION / 2, gh = GATE_HOUSE, top = (x: number, z: number, w: number, d: number): Box => ({ x, z, w, d, h: H, kind: 'wall', slab: true });
/** Пролёты наружной стены [ax, az, bx, bz, наружу ±1] и контрфорсы на них — каждые 5 м, 0,9 × 0,5 снаружи.
 *  Вид (fortBuild.ts rampart) и столкновения берут их отсюда: раньше контрфорсы и цоколь торчали из стены на полметра без столкновения */
export const RAMPARTS: [number, number, number, number, number][] = [[x0, z0, x1, z0, -1], [x0, z1, x1, z1, 1], [x0, z0, x0, z1, -1], [x1, z0, x1, GATE_HOUSE.z0, 1], [x1, GATE_HOUSE.z1, x1, z1, 1]];
export const buttressAlong = (len: number) => { const out: number[] = []; for (let a = -len / 2 + 2; a < len / 2 - 0.5; a += 5) out.push(a); return out; };
const BUTTRESS_BOXES: Box[] = RAMPARTS.flatMap(([ax, az, bx, bz, o]) => {
  const X = az === bz, len = Math.abs(X ? bx - ax : bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2, off = o * (T / 2 + 0.25);
  return [
    { x: cx, z: cz, w: X ? len : T + 0.3, d: X ? T + 0.3 : len, h: 0.9, kind: 'wall' as BoxKind },   // цоколь шире стены на 15 см с каждой стороны
    ...buttressAlong(len).map(a => ({ x: cx + (X ? a : off), z: cz + (X ? off : a), w: X ? 0.9 : 0.5, d: X ? 0.5 : 0.9, h: 3.4, kind: 'wall' as BoxKind })),
  ];
});
/** Подъезд к воротам: бетонные зубы, ежи и мешки у ворот изнутри. Вид — fortBuild.ts, столкновения — FORT_APPROACH_BOXES */
export const FORT_TEETH: [number, number][] = [[541, 626.6], [543.4, 625.2], [546, 627], [541.6, 647], [544, 648.4], [546.4, 646.4]];
export const FORT_HEDGEHOGS: [number, number][] = [[538.6, 623], [540, 651], [545.6, 622.4]];
export const FORT_GATE_BAGS: [number, number][] = [[522.4, 628.6], [522.4, 643.4]];
/** Контрфорсы башен ворот снаружи и изнутри (вид — fortBuild.ts makeWalls): по 0,45 м за гранью основания */
export const GATE_BUTTRESSES: [number, number][] = [-1, 1].flatMap(s => [-1, 1].map(e => [GATE_HOUSE.x + e * (GATE_HOUSE.w / 2 + 0.2), gate.z + s * 9.2] as [number, number]));
/** Вид у всех — 'prop': подъезд за чертой inFort (Places.tsx), и любой другой вид рисовался поверх зубов и ежей дощатым ящиком */
const FORT_APPROACH_BOXES: Box[] = [
  ...FORT_TEETH.map(([x, z]) => B(x, z, 1.1, 1.1, 'prop', 1.3)), ...FORT_HEDGEHOGS.map(([x, z]) => B(x, z, 1.4, 1.4, 'prop', 1.2)),
  ...FORT_GATE_BAGS.map(([x, z]) => B(x, z, 0.6, 3.1, 'crate', 1.15)),
  ...FORT_GATE_BAGS.map(([x, z]) => B(x - 1, z, 0.6, 0.6, 'crate', 1.1)),   // пулемёт на треноге за мешками (fortBuild.ts gun): тренога 0,5 м, короб на высоте пояса
  ...GATE_BUTTRESSES.map(([x, z]) => B(x, z, 0.5, 1, 'wall', H - 0.4)),
];
/** Парапеты: наружный край стены и бастионов, окна надвратной башни */
export const FORT_PARAPETS: Box[] = [
  ...[[z0, -1], [z1, 1]].map(([z, s]) => U(FORT.x, z + s * (T / 2 - 0.2), x1 - x0 - BASTION, 0.4, H, PH)), U(x0 - T / 2 + 0.2, FORT.z, 0.4, z1 - z0 - BASTION, H, PH),
  U(x1 + T / 2 - 0.2, (z0 + b2 + gh.z0) / 2, 0.4, gh.z0 - z0 - b2, H, PH), U(x1 + T / 2 - 0.2, (z1 - b2 + gh.z1) / 2, 0.4, z1 - b2 - gh.z1, H, PH),
  ...BASTIONS.flatMap(([x, z]) => { const sx = Math.sign(x - FORT.x), sz = Math.sign(z - FORT.z); return [U(x + sx * (b2 - 0.2), z, 0.4, BASTION, H, PH), U(x, z + sz * (b2 - 0.2), BASTION, 0.4, H, PH)]; }),
];
/** Верхняя комната над воротами: стены с дверями на стену и крыша */
export const GATE_ROOM: Box[] = [
  U(gh.x + gh.w / 2 - 0.2, gate.z, 0.4, 20, H, H + 1.2), U(gh.x + gh.w / 2 - 0.2, gate.z, 0.4, 20, H + 2.2, gh.top), U(gh.x - gh.w / 2 + 0.2, gate.z, 0.4, 20, H, H + 1.2), U(gh.x - gh.w / 2 + 0.2, gate.z, 0.4, 20, H + 2.2, gh.top),
  ...[gh.z0 + 0.2, gh.z1 - 0.2].flatMap(z => [U(gh.x - 2.4, z, 3.2, 0.4, H, gh.top), U(gh.x + 2.4, z, 3.2, 0.4, H, gh.top), U(gh.x, z, 1.6, 0.4, H + 2.2, gh.top)]),
];
/** Перила галереи Цитадели: [x, z, ширина, глубина] */
export const HQ_RAILS: [number, number, number, number][] = [[460.2, hz0 + 5.5, 3.6, 0.1], [(463.4 + hx1) / 2, hz0 + 5.5, hx1 - 463.4, 0.1], [460.2, hz1 - 5.5, 3.6, 0.1], [(463.4 + hx1) / 2, hz1 - 5.5, hx1 - 463.4, 0.1], [hx0 + 7, HQ.z, 0.1, HQ.d - 11]];
export const HQ_COLUMNS: [number, number][] = [458, 472.5, 477.5].flatMap(x => [[x, hz0 + 5.2], [x, hz1 - 5.2]] as [number, number][]);
const lid = (x: number, z: number, w: number, d: number, y: number, h: number): Box => ({ x, z, w, d, y, h, kind: 'wall', slab: true });
export const FORT_PROPS: Box[] = [
  top(FORT.x, z0, x1 - x0, T), top(FORT.x, z1, x1 - x0, T), top(x0, FORT.z, T, z1 - z0), top(x1, (z0 + gh.z0) / 2, T, gh.z0 - z0), top(x1, (z1 + gh.z1) / 2, T, z1 - gh.z1),
  top(x1, (gh.z0 + gate.z - 4) / 2, gh.w, 6), top(x1, (gh.z1 + gate.z + 4) / 2, gh.w, 6), lid(x1, gate.z, gh.w, 8, H - 0.5, H), lid(x1, gate.z, gh.w + 0.6, 20.6, gh.top, gh.top + 0.3),
  ...BASTIONS.map(([x, z]) => top(x, z, BASTION, BASTION)), ...BASTIONS.map(([x, z]) => lid(x, z, BASTION, BASTION, H + 2.9, H + 3.1)), ...FORT_PARAPETS, ...BUTTRESS_BOXES, ...FORT_APPROACH_BOXES, ...GATE_ROOM, ...FORT_STAIRS.flatMap(ramp),
  // крыши: наверх не попасть, зато камера остаётся под потолком
  ...FORT_HUTS.map(h => lid(h.x, h.z, h.w + 0.8, h.d + 0.8, h.h, h.h + 0.35)),
  // Цитадель: галерея, перила, колонны, стол с картой, помост командора, рация, архив
  lid(HQ.x, hz0 + 2.75, HQ.w, 5.5, F2 - 0.25, F2), lid(HQ.x, hz1 - 2.75, HQ.w, 5.5, F2 - 0.25, F2), lid(hx0 + 3.5, HQ.z, 7, HQ.d - 11, F2 - 0.25, F2), ...HQ_RAILS.map(([x, z, w, d]) => U(x, z, w, d, F2, F2 + 1.05)), ...HQ_COLUMNS.map(([x, z]) => B(x, z, 0.6, 0.6, 'pillar', F2)),
  B(468.4, 636, 4.4, 2.6, 'desk', 0.95), B(454, 636, 1.2, 3.4, 'desk', 0.95), B(451.55, 636, 0.7, 6, 'console', 2.8), B(452.5, 636, 0.7, 0.9, 'prop', 1.2), B(476, hz0 + 1, 7, 1, 'desk', 1.2), B(476, hz1 - 0.9, 8, 0.8, 'locker', 2.2), B(459, hz1 - 0.9, 6, 0.8, 'locker', 2.2), B(459, hz0 + 0.9, 6, 0.8, 'locker', 2.2), B(454.6, hz0 + 3, 1.6, 2.6, 'desk', 0.8),
  U(454, hz0 + 1.2, 1.1, 2.2, F2, F2 + 0.6), U(462, hz0 + 0.6, 6, 0.6, F2, F2 + 2.2), U(474, hz0 + 0.6, 8, 0.6, F2, F2 + 2.2), U(470, hz1 - 0.8, 9, 0.9, F2, F2 + 1), U(453, 636, 1.6, 3, F2, F2 + 0.8),
  // ангар: верстаки, пульт, разобранный броневик, двигатель на козлах, диспетчерская, стеллажи
  B(453, 671, 1.2, 5, 'desk', 0.95), B(475.4, 682, 1, 2.4, 'desk', 1.1), B(479.6, 673.4, 3.1, 7.6, 'wall', 2.6), B(459.4, 675.8, 2.2, 1.3, 'crate', 1.1), B(481.4, 685.6, 6.6, 6.2, 'wall', 3), B(451.9, 679, 0.9, 5, 'locker', 2.3), B(473.6, 668.2, 2.4, 1.2, 'crate', 1.1),
  // казарма: койки в два яруса, перегородка, стол, шкафы
  ...[501, 503.8, 506.6, 509.4, 512.2, 515].map(x => B(x, 682.5, 1, 2.1, 'bed', 1.75)), ...[501, 503.8, 506.6, 509.4, 512.2, 515].map(x => B(x + 1.15, 683.6, 0.6, 0.45, 'locker', 1.7)), B(520.4, 687.6, 0.5, 4, 'prop', 1), ...[501, 503.8, 506.6].map(x => B(x, 673.5, 1, 2.1, 'bed', 1.75)), B(518, 673.6, 0.25, 3.2, 'wall', 4), B(518, 681.4, 0.25, 5.2, 'wall', 4), B(522.6, 678.6, 2.8, 1.3, 'table', 0.8), B(526.3, 681, 0.8, 4, 'locker', 2.1), B(523, 672.7, 4, 0.8, 'desk', 1),
  // столовая: столы, раздача, плиты
  ...[462, 467, 472, 477].flatMap(x => [B(x, 617.6, 2.8, 1, 'table', 0.8)]), B(468, 613, 14, 0.8, 'desk', 1.05), B(466, 610.9, 10, 0.8, 'desk', 1), B(458, 615, 0.9, 5, 'locker', 2.1),
  // лазарет: койки, стол врача, шкаф
  B(488.4, 612.4, 1, 2.1, 'bed', 0.6), B(491, 612.4, 1, 2.1, 'bed', 0.6), B(495.4, 613, 1.6, 0.8, 'desk', 0.8), B(488, 617.4, 0.8, 2.2, 'locker', 2),
  // склад: прилавок и стеллажи за ним
  B(509, 615.4, 13, 0.9, 'desk', 1.05), B(509, 611.1, 15, 0.8, 'locker', 2.3), B(501.4, 618.4, 1, 2.4, 'crate', 1.2), B(516.4, 618.2, 1.2, 2.6, 'crate', 1.3),
  B(505, 642, 2.6, 2.6, 'wall', 0.6),                                     // флагшток на плацу
  B(517, 659.5, 7.4, 3, 'wall', 2.7),                                      // броневик на плацу
  B(474, 658.4, 7.8, 2.6, 'wall', 2.9),                                    // грузовик у ангара
  ...[[522.4, 628.6], [522.4, 643.4]].map(([x, z]) => B(x, z, 1, 3.2, 'wall', 1.1)),   // мешки у ворот
  ...[[487.6, 669.4], [489, 669.8], [488.2, 671.2], [498.8, 626.4], [523.6, 620.4]].map(([x, z]) => B(x, z, 1.2, 1.2, 'crate', 1)), B(523.6, 615, 3.6, 3.6, 'wall', 5),
  // парадный портал Цитадели: два пилона на цоколе по сторонам двери (Fort.tsx makeCitadel)
  ...[-1, 1].map(s => B(HQ.x + HQ.w / 2 + 1.2, HQ.z + s * 3.1, 2.7, 1.8, 'pillar', 6.2)),
  // ангар: стальные стойки вдоль длинных стен и стенды брони у южной стены (Fort.tsx makeHangar)
  ...HANGAR_FRAMES.flatMap(x => [-1, 1].map(s => B(x, FORT.hangar.z + s * (FORT.hangar.d / 2 - 0.4), 0.4, 0.45, 'pillar', 7.6))),
  ...FORT_STANDS.map(([x, z]) => B(x, z + 1.4, 2.5, 1.2, 'locker', 3.5)),
  // распахнутые внутрь створки ворот
  ...[-1, 1].map(s => B(GATE_HOUSE.x - 6.2, FORT.gate.z + s * 3.86, 4, 0.3, 'wall', 3.9)),
  // двор: стойки навеса казармы, скамья, пожарный щит, баки кухни, бочки с горючим, генератор Цитадели
  ...[511.6, 514.4].map(x => B(x, 670.6, 0.2, 0.2, 'wall', 2.9)), B(507.4, 671.5, 2.8, 0.45, 'table', 0.5), B(519.1, 671.6, 1.7, 0.36, 'wall', 2.1),
  B(484.6, 620, 0.9, 2.1, 'crate', 1.15), B(485.85, 619.9, 0.8, 0.6, 'crate', 0.9), B(492.4, 674.3, 2.3, 1.7, 'crate', 1.0), B(485, 627, 2.3, 1.3, 'wall', 1.4),
];
interface FortDweller { id: string; name: string; x: number; z: number; yaw: number; town: 'arsenal'; talk?: boolean; shop?: string; at?: [number, number]; pockets?: Record<string, number>; look: NpcLook; power?: 'molot' }
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: Partial<NpcLook> = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, ...o });
export const FORT_DWELLERS: FortDweller[] = [
  { id: 'voron', name: 'Командор Ворон', x: 457.4, z: 636, yaw: Math.PI / 2, town: 'arsenal' as const, talk: true, pockets: { caps: 25 },
    look: L('m', 3, 'Hair_SimpleParted', '#8c8a86', '#23272b', '#b5922f', { mood: 'stern', beard: true, height: 1.04, build: 0.75, dirt: 0.1 }) },
  { id: 'rubezh', name: 'Паладин Рубеж', x: 537.4, z: 642.4, yaw: Math.PI / 2, town: 'arsenal' as const, talk: true, pockets: { ammo556: 10 }, power: 'molot' as const,
    look: L('f', 2, 'Hair_BuzzedFemale', '#4a3424', '#23272b', '#b5922f', { mood: 'stern', height: 1.02, build: 0.7, dirt: 0.15 }) },
  { id: 'tigel', name: 'Оружейник Тигель', x: 455, z: 673.4, yaw: 0.9, town: 'arsenal' as const, talk: true, pockets: { screw: 4, caps: 14 },
    look: L('m', 1, '', '#2a1a10', '#4a3a2a', '#b5922f', { mood: 'calm', beard: true, height: 0.98, build: 0.9, dirt: 0.7 }) },
  { id: 'opis', name: 'Сестра Опись', x: 509, z: 614, yaw: 0, town: 'arsenal' as const, shop: 'opis', at: [509, 616.8] as [number, number], pockets: { caps: 30 },
    look: L('f', 4, 'Hair_Long', '#1c1410', '#2e343a', '#b5922f', { mood: 'calm', height: 0.95, build: 0.4, dirt: 0.1 }) },
];
/** Где лёг дозор: разбитый «Молот» в степи к юго-западу от форта, на полпути к погосту */
export const PATROL = { x: 400, z: 738 };
/** Где лежит связной Ордена с планшетом: за планшет Рубеж даёт пропуск */
export const COURIER = { x: 556, z: 600 };
const ALL = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const FORT_INTERACT: Interactable[] = [
  { id: 'order_wreck', name: 'Разбитый «Молот» дозора: снять ячейку', x: PATROL.x, z: PATROL.z, r: 2.2, hold: 3, stages: ALL, needs: 'order_trial', place: true },
  { id: 'order_tag', name: 'Связной Ордена: забрать планшет', x: COURIER.x, z: COURIER.z, r: 2.2, hold: 1.5, stages: ALL, needs: 'order_seen', gone: 'order_tag', place: true },
  { id: 'order_bench', name: 'Пульт стенда: обслужить броню (40 крышек)', x: 474.4, z: 682, r: 1.8, hold: 1.5, stages: ALL, place: true },
];
export const FORT_CONTAINERS: Container[] = [
  { id: 'f_parts', name: 'Ящик запчастей Тигеля', x: 459.4, z: 675.8, items: { steel: 6, screw: 6, elec: 3, servo: 1 }, owner: 'arsenal', lock: ['Взлом', 45] },
  { id: 'f_locker', name: 'Оружейный шкаф казармы', x: 526, z: 681, items: { ammo556: 60, nade: 2, stim: 2 }, owner: 'arsenal', lock: ['Взлом', 60] },
  { id: 'order_bag', name: 'Вещмешок дозорного', x: PATROL.x + 3.4, z: PATROL.z - 2, items: { ammo556: 40, stim: 1, caps: 35, radaway: 1 } },
];
export const FORT_GUARDS = { id: 'arsenal_guard', type: 'paladin', at: [[525, 631], [525, 641], [484, 633], [484, 639], [463, 664.6], [473, 664.6], [504, 632], [510, 666]] as [number, number][], respawn: 900, town: 'arsenal' as const };
/** Стрелки на бастионах и над воротами: стоят на стене, бьют далеко */
export const FORT_GUNNERS = { id: 'arsenal_tower', type: 'fort_gunner', at: [[530, 607], [530, 693], [448, 607], [448, 693], [533.4, 630.6], [533.4, 641.4]] as [number, number][], respawn: 900, town: 'arsenal' as const };
export const PATROL_FOES = { id: 'order_patrol', type: 'sentry', at: [[PATROL.x - 8, PATROL.z + 4], [PATROL.x + 7, PATROL.z + 7]] as [number, number][], respawn: 1800 };
const V = 'Командор Ворон';
export const FORT_DIALOGS: Record<string, Record<string, DlgNode>> = {
  voron: {
    start: { who: V, text: 'Гражданские в Цитадели. Говорите коротко: Орден собирает то, что люди сломали, и держит подальше от тех, кто сломает снова.', options: [
      { text: 'Нам нужна силовая броня.', ok: 'trial' }, { text: 'Кто вы такие?', ok: 'who' }, { text: 'Просто смотрим.', ok: 'bye' } ] },
    who: { who: V, text: 'Орден Стального Купола. До войны здесь охраняли ракеты. Ракеты ушли, охрана осталась. Броню не продаём: её носят те, кто доказал, что вернётся.', options: [
      { text: 'Как доказать?', ok: 'trial' }, { text: 'Понятно.', ok: 'bye' } ] },
    trial: { who: V, text: '«Испытание огнём». Дозор ушёл на юго-запад, в степь, и замолчал. Там остался «Молот» с живой ячейкой и те, кто его уложил. Принесите ячейку — получите броню.', options: [
      { text: 'Берёмся.', ok: 'go' }, { text: 'Не сейчас.', ok: 'bye' } ] },
    go: { who: V, text: 'Отметка на карте. Машины «Купол-Строя» бьют очередями: держите укрытие между собой и стволом.', end: 'order_trial' },
    wait: { who: V, text: 'Ячейка дозора всё ещё в степи на юго-западе. Я подожду. Я это умею.', end: 'none' },
    back: { who: V, text: 'Ячейка… Значит, Кремень не дошёл. Вы вернули больше, чем железо. С этого дня вы — послушники Ордена. В ангаре четыре «Молота»: берите, только возвращайте на ногах.', options: [
      { text: 'Вернём.', ok: 'joined' } ] },
    joined: { who: V, text: 'Подойдите к стенду и нажмите на плечевую защёлку. Тигель объяснит остальное.', end: 'order_join' },
    in: { who: V, text: 'Послушники. Броня в ангаре, ячейки у Описи. Если вернётесь без костюма — покажете место на карте.', end: 'none' },
    bye: { who: V, text: 'Плац справа, выход там же, где вход.', end: 'none' },
    wanted: { who: V, text: 'Вор в форте Ордена. Платите или уходите под прицелом.', options: [
      { text: '[Заплатить 150 крышек] Виноваты. Вот.', pay: 150, ok: 'paid' }, { text: 'Ещё посмотрим.', ok: 'threat' } ] },
    paid: { who: V, text: 'Записано и забыто. Второй записи не будет.', end: 'fine' },
    threat: { who: V, text: 'Паладины. Проводить.', end: 'none' },
  },
  rubezh: {
    stop: { who: 'Паладин Рубеж', text: 'Стоять. Дальше ворот без пропуска не ходят, охрана стреляет сразу. Говорите, зачем пришли.', options: [
      { text: 'Мы из Убежища 67. Командору нужны люди, которые держат слово.', check: { skill: 'Красноречие', req: 40 }, ok: 'talked', fail: 'no' },
      { text: '[Заплатить 100 крышек] Может, есть сбор за вход?', pay: 100, ok: 'fee' },
      { text: '[Отдать планшет] Мы нашли вашего связного.', needFlag: 'order_tag', ok: 'tag' },
      { text: 'Как ещё получить пропуск?', ok: 'how' } ] },
    how: { who: 'Паладин Рубеж', text: 'Вчера к нам не доехал связной. Мотоцикл видели к северо-востоку от ворот, у дороги. Принесите его планшет, и пропуск ваш.', end: 'order_seen' },
    no: { who: 'Паладин Рубеж', text: 'Красивые слова у нас не пропуск. Найдите связного: он ехал с северо-востока и не доехал. Или платите сбор.', end: 'order_seen' },
    talked: { who: 'Паладин Рубеж', text: 'Убежище 67… Слышал. Ладно, держите пропуск. Командор в Цитадели, прямо через плац. Ангар под замком, не суйтесь.', end: 'order_pass' },
    fee: { who: 'Паладин Рубеж', text: 'Сбор принят. Вот пропуск. Командор в Цитадели, прямо через плац. Ангар под замком, не суйтесь.', end: 'order_pass' },
    tag: { who: 'Паладин Рубеж', text: 'Это Лис. Значит, не доехал… Спасибо, что не бросили. Пропуск ваш. Командор в Цитадели, прямо через плац.', end: 'order_pass' },
    crime: { who: 'Паладин Рубеж', text: 'На вас запись о краже. Платите, или разговор продолжат пулемёты.', options: [ { text: '[Заплатить 150 крышек] Виноваты. Вот.', pay: 150, ok: 'clean' }, { text: 'Мы уходим.', ok: 'out' } ] },
    clean: { who: 'Паладин Рубеж', text: 'Запись закрыта. Второй раз не закроем.', end: 'order_fine' },
    out: { who: 'Паладин Рубеж', text: 'Быстрее.', end: 'none' },
    start: { who: 'Паладин Рубеж', text: 'Форт «Арсенал-9». Стволы в землю не упираем, руками железо не трогаем. Командор — в Цитадели, прямо через плац.', options: [
      { text: 'Каково внутри этой штуки?', ok: 'suit' }, { text: 'Идём к командору.', ok: 'bye' } ] },
    suit: { who: 'Паладин Рубеж', text: 'Тесно и тепло. Пули стучат, как дождь по крыше. Следи за ячейкой: сядет — и ты статуя весом в полтонны. В легковушку не лезь, только пешком.', end: 'none' },
    bye: { who: 'Паладин Рубеж', text: 'Прямо через плац. И не бегом.', end: 'none' },
  },
  tigel: {
    start: { who: 'Оружейник Тигель', text: 'Не дышите на сервоприводы. Ну? Спрашивайте, пока припой греется.', options: [
      { text: 'Как надевать «Молот»?', ok: 'wear' }, { text: 'Броня побита. Что делать?', ok: 'fix' }, { text: 'А «Витязь» с Поста-14 вы знаете?', ok: 'vityaz', needFlag: 'l05_met' }, { text: 'Потом.', ok: 'bye' } ] },
    wear: { who: 'Оружейник Тигель', text: 'Подошёл к спине, E — створки сами откроются. J — вышел, костюм стоит и ждёт. Бросил в степи — сам за ним и пойдёшь, я не такси.', end: 'none' },
    fix: { who: 'Оружейник Тигель', text: 'Заходи в ангар прямо в ней и нажми на пульт стенда. Сорок крышек за припой. Ячейка сядет — поставь новую, они у Описи; в запасе есть — броня возьмёт сама.', end: 'none' },
    vityaz: { who: 'Оружейник Тигель', text: 'Караульная модель. Пластины тоньше, зато ячейку бережёт. Если уговорите его отдать костюм — просто поставьте и залезайте: замков у караульных не было.', end: 'none' },
    bye: { who: 'Оружейник Тигель', text: 'Дверь не закрывайте, тут дым.', end: 'none' },
  },
};
