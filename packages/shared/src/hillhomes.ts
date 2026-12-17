// Дома Солнечных Холмов внутри: комнаты, мебель (она же — столкновения и сундуки), дом №17 в два этажа с чердаком,
// лестница водонапорной башни и поручение деда Архипа «Чистая вода». Вид — apps/client/src/HillHomes.tsx.
import type { Box } from './world.ts';
import type { Interactable } from './mission.ts';
import { S } from './stages.ts';
import { ramp } from './ramps.ts';

export type Dir = 'n' | 's' | 'w' | 'e';
/** Мебель: ширина (вдоль лица), глубина, высота столкновения (0 — сквозь неё ходят) */
export const FURN = {
  bed2: [1.7, 2.1, 0.55], bed1: [1, 2.05, 0.55], wardrobe: [1.3, 0.62, 2.1], dresser: [1.1, 0.5, 0.9], nightstand: [0.5, 0.45, 0.55], bookcase: [1.2, 0.36, 2],
  sofa: [2, 0.9, 0.8], armchair: [0.9, 0.9, 0.8], coffee: [1.1, 0.6, 0.42], table: [1.4, 0.9, 0.76], chair: [0.44, 0.46, 0.9], desk: [1.4, 0.7, 0.78],
  counter: [1.1, 0.62, 0.92], stove: [0.7, 0.65, 0.94], fridge: [0.76, 0.7, 1.75], sink: [1, 0.62, 0.92], bath: [1.7, 0.8, 0.6], toilet: [0.42, 0.66, 0.8], basin: [0.6, 0.45, 0.85],
  tv: [0.95, 0.5, 1.15], fireplace: [1.6, 0.5, 1.3], bench: [1.9, 0.7, 0.92], chest: [1, 0.55, 0.55], trunk: [0.9, 0.5, 0.5], crates: [1.3, 0.75, 1.15], boxes: [1, 0.7, 0.85], safe: [0.6, 0.55, 0.85],
  cabinet: [0.9, 0.42, 1.8], couch: [0.75, 1.95, 0.72], piano: [1.45, 0.62, 1.2], gramophone: [0.6, 0.5, 0.85], locker: [0.9, 0.5, 1.9], toys: [0.9, 0.6, 0.5], sewing: [1, 0.5, 0.95],
  rug: [2.6, 1.8, 0], lamp: [0.4, 0.4, 0], plant: [0.4, 0.4, 0], clock: [0.4, 0.1, 0], picture: [0.8, 0.05, 0], shelf: [1.2, 0.28, 0], mirror: [0.6, 0.05, 0], coats: [1, 0.2, 0], calendar: [0.4, 0.03, 0], poster: [0.8, 0.03, 0], hang: [0.3, 0.3, 0], rubble: [1.6, 1.4, 0],
} as const satisfies Record<string, [number, number, number]>;
export type FurnKind = keyof typeof FURN;
export interface Furn { k: FurnKind; x: number; z: number; /** куда смотрит лицом */ dir: Dir; /** на какой высоте стоит (второй этаж, чердак) */ y: number; house: number; id: number }
export const YAW: Record<Dir, number> = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };

export interface HouseShape { n: number; x: number; z: number; door: 'n' | 's'; hx?: number; hz?: number; holes?: unknown[] }
/** Внутренняя стена: x0, z0 — x1, z1 (одна из сторон нулевая), y — низ, h — верх */
export interface Wall { x0: number; z0: number; x1: number; z1: number; y: number; h: number; house: number }

// ——— дом №17: два этажа и чердак ———
/** hx, hz — половины размеров; f2 — пол второго этажа, f3 — чердака; hole — проём над лестницей, hatch — люк чердака (от центра) */
export const H17 = { x: 490, z: 110, hx: 6.5, hz: 5.5, f2: 3.2, f3: 6.1, ridge: 9, stair: { x0: -4.6, x1: -1, z0: 3.9, z1: 5.3, n: 12 }, hatch: { x0: 4, x1: 5.1, z0: 1.3, z1: 2.5 }, ladder: [494.4, 111.9] as [number, number] };
const X = (d: number) => H17.x + d, Z = (d: number) => H17.z + d;

/** Плита с прямоугольным проёмом: четыре куска */
function slabWithHole(y: number, t: number, h: { x0: number; x1: number; z0: number; z1: number }, hx: number, hz: number): Box[] {
  const p = (x0: number, x1: number, z0: number, z1: number): Box => ({ x: X((x0 + x1) / 2), z: Z((z0 + z1) / 2), w: x1 - x0, d: z1 - z0, h: y, y: y - t, kind: 'prop', slab: true });
  return [p(-hx, hx, -hz, h.z0), p(-hx, h.x0, h.z0, h.z1), p(h.x1, hx, h.z0, h.z1), ...(hz - h.z1 > 0.05 ? [p(-hx, hx, h.z1, hz)] : [])];
}
/** Куски пола второго этажа и чердака — их же рисует клиент */
export const H17_FLOOR2 = slabWithHole(H17.f2, 0.2, H17.stair, H17.hx, H17.hz), H17_ATTIC = slabWithHole(H17.f3, 0.16, H17.hatch, H17.hx, H17.hz);
/** Перекрытия для камеры: те же плиты, но люк чердака закрыт — снизу в него не заглянуть */
export const H17_LIDS: Box[] = [...H17_FLOOR2, { x: H17.x, z: H17.z, w: H17.hx * 2, d: H17.hz * 2, h: H17.f3, y: H17.f3 - 0.16, kind: 'prop', slab: true }];
const up = (x: number, z: number, w: number, d: number, y: number, h: number): Box => ({ x: X(x), z: Z(z), w, d, h, y, kind: 'prop' });
const H17_BOXES: Box[] = [
  ...H17_FLOOR2, ...H17_ATTIC,
  ...ramp({ x0: X(H17.stair.x0), x1: X(H17.stair.x1), z0: Z(H17.stair.z0), z1: Z(H17.stair.z1), axis: 'x', a: 0, b: H17.f2 }),
  // перила у проёма лестницы
  up((H17.stair.x0 + H17.stair.x1) / 2, H17.stair.z0 - 0.1, H17.stair.x1 - H17.stair.x0, 0.08, H17.f2, H17.f2 + 1), up(H17.stair.x0 - 0.05, (H17.stair.z0 + H17.stair.z1) / 2, 0.08, 1.4, H17.f2, H17.f2 + 1),
  // лестница к люку чердака: сквозь неё не проходят
  up(4.82, H17.ladder[1] - H17.z, 0.12, 0.5, H17.f2, H17.f3 - 0.16),
  // скаты крыши над чердаком — ступеньками: и камера, и голова упираются
  ...[-1, 1].flatMap(s => [[4.9, 1.2, 6.2], [3.9, 1, 6.75], [2.9, 1, 7.3], [1.9, 1, 7.85], [0.7, 1.4, 8.45]].map(([z, d, y]) => up(0, s * z, 13, d, y, y + 0.5))),
  ...[-1, 1].map(s => up(s * 6.5, 0, 0.3, 7, 6.1, 8.6)),
];

// ——— гараж у восточной стены дома №17: внутри красная «Комета», ворота открывает рубильник на кухне ———
/** x0 — стена дома; gate — середина и ширина проёма, h — высота стен */
export const GARAGE17 = { x0: 496.7, x1: 501.3, z0: 105.2, z1: 112, h: 3, gate: { x: 499, w: 3.4, h: 2.6 }, car: [498.9, 108.75] as [number, number], lever: [496.24, 109.65] as [number, number] };
const G7 = GARAGE17, g7 = (x: number, z: number, w: number, d: number, h: number, y = 0, slab = false): Box => ({ x, z, w, d, h, ...(y ? { y } : {}), kind: 'prop', ...(slab ? { slab } : {}) });
/** Створка ворот: убирается по флагу garage17 (world.ts: setRustDoors) */
export const GARAGE_DOOR: Box = g7(G7.gate.x, G7.z0, G7.gate.w, 0.2, G7.h);
const GARAGE_BOXES: Box[] = [
  g7(G7.x1, (G7.z0 + G7.z1) / 2, 0.24, G7.z1 - G7.z0 + 0.24, G7.h), g7((G7.x0 + G7.x1) / 2, G7.z1, G7.x1 - G7.x0, 0.24, G7.h), g7((G7.x0 + G7.gate.x - G7.gate.w / 2) / 2, G7.z0, G7.gate.x - G7.gate.w / 2 - G7.x0, 0.24, G7.h), g7((G7.x1 + G7.gate.x + G7.gate.w / 2) / 2, G7.z0, G7.x1 - G7.gate.x - G7.gate.w / 2, 0.24, G7.h),
  g7((G7.x0 + G7.x1) / 2, (G7.z0 + G7.z1) / 2, G7.x1 - G7.x0 + 0.5, G7.z1 - G7.z0 + 0.5, G7.h + 0.16, G7.h, true), g7(499, 111.72, 3.4, 0.4, 1.9),   // крыша и стеллаж у задней стены
];
export const inGarage17 = (x: number, z: number) => x > G7.x0 - 0.1 && x < G7.x1 && z > G7.z0 - 0.1 && z < G7.z1;

// ——— комнаты ———
const F: Furn[] = [], WALLS: Wall[] = [];
export interface HomeLoot { id: string; name: string; items: Record<string, number>; needs?: string; key?: string; lock?: [string, number] }
const LOOT: { f: Furn; l: HomeLoot }[] = [];
/** Проёмы в перегородках: над ними — стена до потолка, по бокам — косяки (рисует клиент) */
export const DOORWAYS: { x: number; z: number; w: number; X: boolean; y: number; h: number }[] = [];
const FLIP: Record<Dir, Dir> = { n: 's', s: 'n', w: 'e', e: 'w' };
let nextId = 0;
/** Поставить мебель в доме: u — вправо от середины, v — к двери; mx — зеркально */
function room(n: number, cx: number, cz: number, out: number, mx: number, y = 0) {
  const turn = (d: Dir): Dir => d === 'w' || d === 'e' ? (mx < 0 ? FLIP[d] : d) : out < 0 ? FLIP[d] : d;
  return {
    put(k: FurnKind, u: number, v: number, d: Dir, loot?: HomeLoot) { const f: Furn = { k, x: cx + u * mx, z: cz + v * out, dir: turn(d), y, house: n, id: nextId++ }; F.push(f); if (loot) LOOT.push({ f, l: loot }); return this; },
    /** перегородка с проёмами: вдоль u (v = at) или вдоль v (u = at) */
    wall(along: 'u' | 'v', at: number, a0: number, a1: number, h: number, ...gaps: [number, number][]) {
      let from = a0; for (const [g, w] of gaps) DOORWAYS.push(along === 'u' ? { x: cx + g * mx, z: cz + at * out, w, X: true, y, h: y ? h : 3.2 } : { x: cx + at * mx, z: cz + g * out, w, X: false, y, h: y ? h : 3.2 }); for (const [g, w] of [...gaps.sort((p, q) => p[0] - q[0]), [a1 + 1, 2]] as [number, number][]) { const to = Math.min(a1, g - w / 2); if (to - from > 0.05) { const [x0, x1] = along === 'u' ? [cx + from * mx, cx + to * mx] : [cx + at * mx, cx + at * mx], [z0, z1] = along === 'u' ? [cz + at * out, cz + at * out] : [cz + from * out, cz + to * out]; WALLS.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, h: y + h, house: n }); } from = g + w / 2; }
      return this;
    },
  };
}
/** Обычная планировка: гостиная у двери, сзади две комнаты. BL — та, что в руинах разбита */
const plan = (n: number, cx: number, cz: number, out: number, mx: number) => room(n, cx, cz, out, mx).wall('u', 0, -4.9, 4.9, 3.2, [-2.6, 1.4], [2.7, 1.4]).wall('v', 0, -4.9, 0, 3.2);
const kitchen = (r: ReturnType<typeof room>, a?: HomeLoot, b?: HomeLoot) => r.put('stove', 0.6, -4.42, 's').put('counter', 1.52, -4.44, 's', b).put('sink', 2.6, -4.44, 's').put('fridge', 4.3, -4.4, 's', a).put('table', 3.6, -1.9, 'w').put('chair', 3.6, -2.75, 's').put('chair', 2.75, -1.9, 'e').put('shelf', 1.1, -4.66, 's').put('calendar', 4.74, -3.1, 'w').put('hang', 3.6, -1.9, 's');

// №12 — семья: сбоку пролом, спальня разбита, гостиная и кухня целы
kitchen(plan(12, 430, 80, 1, 1), { id: 'h12_fridge', name: 'Холодильник', items: { cola: 2, stew: 1, dirty_water: 1 } }, { id: 'h12_counter', name: 'Кухонный ящик', items: { can: 2, cleaner: 1, caps: 6 } })
  .put('sofa', -3, 4.2, 'n').put('rug', -3, 2.6, 's').put('coffee', -3, 2.7, 'n').put('tv', -4.05, 0.42, 's').put('armchair', -4.2, 2.4, 'e').put('lamp', -4.5, 4.5, 'n').put('picture', -1.2, 0.08, 's')
  .put('bookcase', 4.6, 1.5, 'w', { id: 'h12_books', name: 'Книжный шкаф', items: { prewar_letter: 1, glue: 1, caps: 4 } }).put('piano', 3.1, 4.42, 'n').put('toys', 4.3, 3.2, 'w', { id: 'h12_toys', name: 'Коробка с игрушками', items: { spring: 2, plastic: 2, screw: 2 } }).put('coats', -1.3, 4.72, 'n')
  .put('bed2', -2, -3.6, 's').put('wardrobe', -0.42, -1.3, 'w', { id: 'h12_ward', name: 'Платяной шкаф', items: { cloth: 3, rags: 2, bandage: 1 } }).put('rubble', -4.1, -2.4, 's').put('trunk', -0.5, -4.4, 's', { id: 'h12_trunk', name: 'Сундук у кровати', items: { ammo10: 10, talons: 12, stim: 1 } });
// №14 — мастеровой: спальня и мастерская
plan(14, 450, 80, 1, -1)
  .put('armchair', -3.9, 3.8, 'e').put('armchair', -3.9, 1.4, 'e').put('rug', -2.6, 2.6, 's').put('coffee', -2.4, 2.6, 'e').put('gramophone', -4.4, 2.6, 'e').put('lamp', -4.5, 4.6, 'e').put('fireplace', 0, 0.36, 's').put('mirror', 0, 0.09, 's')
  .put('table', 3.1, 2.8, 's').put('chair', 3.1, 3.6, 'n').put('chair', 3.1, 2, 's').put('hang', 3.1, 2.8, 's').put('dresser', 4.55, 3.8, 'w', { id: 'h14_dresser', name: 'Комод с посудой', items: { caps: 9, cola: 1, rags: 1 } }).put('plant', 4.5, 4.6, 's').put('poster', 4.74, 1.6, 'w').put('coats', -1.3, 4.72, 'n')
  .put('bed2', -3.2, -3.7, 's').put('nightstand', -1.95, -4.5, 's', { id: 'h14_bed', name: 'Тумбочка у кровати', items: { caps: 8, cleaner: 1, rags: 2 } }).put('nightstand', -4.5, -4.5, 's').put('wardrobe', -0.42, -1.4, 'w', { id: 'h14_ward', name: 'Шкаф мастера', items: { cloth: 2, bandage: 2, baton: 1 } }).put('rug', -3, -1.5, 's').put('picture', -3.2, -4.74, 's')
  .put('bench', 1.4, -4.4, 's', { id: 'h14_bench', name: 'Верстак', items: { pipe: 2, screw: 4, spring: 2, tape: 1 } }).put('shelf', 1.4, -4.66, 's').put('crates', 4.1, -4.35, 's', { id: 'h14_crates', name: 'Ящики с запчастями', items: { steel: 4, copper: 2, elec: 1, fuse: 1 } }).put('safe', 4.45, -2.6, 'w', { id: 'h14_safe', name: 'Сейф мастера', items: { revolver44: 1, ammo44: 12, caps: 60 }, lock: ['Взлом', 35] }).put('boxes', 0.55, -2.4, 'e').put('hang', 2.4, -2.6, 's');
// №16 — фельдшер: приёмная, процедурная; сзади пролом
plan(16, 470, 80, 1, 1)
  .put('desk', -3.2, 2.6, 's').put('chair', -3.2, 1.8, 's').put('chair', -3.2, 3.9, 'n').put('chair', -4.4, 4.3, 'e').put('couch', 4.25, 2.6, 's').put('cabinet', 2.2, 4.5, 'n', { id: 'h16_med', name: 'Аптечный шкаф', items: { stim: 2, bandage: 3, radaway: 1 } }).put('poster', 0, 0.07, 's').put('poster', 4.74, 1.2, 'w').put('lamp', 3.2, 3.4, 's').put('bookcase', -4.6, 1, 'e', { id: 'h16_books', name: 'Картотека фельдшера', items: { prewar_letter: 1, caps: 5, talons: 8 } }).put('clock', -1.4, 0.07, 's')
  .put('bath', 1.2, -4.35, 's').put('toilet', 2.7, -4.45, 's').put('basin', 3.7, -4.55, 's').put('mirror', 3.7, -4.74, 's').put('locker', 4.5, -2.6, 'w', { id: 'h16_locker', name: 'Шкаф', items: { toaster: 1, fuse: 1, water: 1 } }).put('boxes', 0.6, -2.2, 'e', { id: 'h16_boxes', name: 'Коробки с медикаментами', items: { bandage: 2, cleaner: 2, chem: 2 } })
  .put('bed1', -3.75, -1.45, 'e').put('rubble', -2.4, -4, 's').put('nightstand', -4.5, -2.75, 'e', { id: 'h16_night', name: 'Тумбочка', items: { radshield: 1, caps: 7 } });
// №11 — вдова с радио: сбоку пролом
kitchen(plan(11, 430, 110, -1, -1), { id: 'h11_fridge', name: 'Холодильник', items: { water: 1, stew: 1, can: 1 } }, { id: 'h11_desk', name: 'Кухонный стол', items: { phone: 1, stew: 1, can: 2 } })
  .put('sofa', -3.1, 4.2, 'n').put('rug', -3.1, 2.5, 's').put('tv', -4.05, 0.42, 's').put('sewing', 4.5, 1.6, 'w', { id: 'h11_sew', name: 'Швейный столик', items: { cloth: 4, rags: 2, pins: 3 } }).put('armchair', 3.6, 3.9, 'n').put('lamp', 4.5, 4.5, 'n').put('plant', 2.3, 4.5, 'n').put('picture', 0.2, 0.08, 's').put('clock', -1, 0.08, 's').put('coats', -1.3, 4.72, 'n')
  .put('bed2', -2.1, -3.6, 's').put('wardrobe', -0.42, -1.3, 'w', { id: 'h11_ward', name: 'Шкаф вдовы', items: { vinyl_twist: 1, cloth: 1, caps: 11 } }).put('rubble', -4.1, -2.3, 's').put('chest', -0.65, -4.4, 's', { id: 'h11_chest', name: 'Окованный сундук', items: { hunting: 1, ammo308: 8, caps: 25 }, lock: ['Взлом', 30] });
// №15 — дом деда Архипа: сзади пролом, его сундук — под ключ
kitchen(plan(15, 470, 110, -1, -1), { id: 'h15_fridge', name: 'Холодильник', items: { honey: 1, dirty_water: 2 } }, { id: 'h15_counter', name: 'Кухонный ящик', items: { cleaner: 1, tape: 1, can: 2 } })
  .put('armchair', -3.2, 1.5, 's').put('rug', -3.2, 2.9, 's').put('fireplace', -4.55, 3, 'e').put('bookcase', -2.6, 4.6, 'n', { id: 'h15_books', name: 'Полка с подшивками', items: { prewar_fine: 1, prewar_letter: 1, glue: 1 } }).put('lamp', -4.4, 1.2, 's').put('table', 3.2, 2.8, 's').put('chair', 3.2, 2, 's').put('chair', 4.1, 2.8, 'w').put('hang', 3.2, 2.8, 's').put('picture', 0, 0.08, 's').put('calendar', 4.74, 1.5, 'w')
  .put('chest', 4.45, 4.2, 'w', { id: 'h15_chest', name: 'Сундук деда Архипа', items: { rifle: 1, ammo556: 45, stim: 2, caps: 80 }, key: 'ded_key', lock: ['Взлом', 70] })
  .put('bed1', -3.75, -1.45, 'e').put('rubble', -2.2, -4, 's').put('dresser', -0.38, -1.5, 'w', { id: 'h15_dresser', name: 'Комод', items: { rags: 2, clock: 1, caps: 6 } });
// №13 — дом Клода: старая мебель хозяев у стены
room(13, 450, 110, -1, 1).put('locker', 4.5, -3, 'w', { id: 'h13_locker', name: 'Шкаф', items: { tube_radio: 1, caps: 10 } }).put('crates', 4.1, 4.35, 'n', { id: 'h13_parts', name: 'Ящик с платами', items: { elec: 3, fuse: 2, copper: 2 } });
// №17 — большой дом: первый этаж
room(17, H17.x, H17.z, -1, 1).wall('v', 1.6, -5.3, 5.3, 2.95, [-1.6, 1.5], [3, 1.5])
  .put('sofa', -3.4, 4.7, 'n').put('rug', -3.4, 2.7, 's').put('coffee', -3.4, 2.9, 'n').put('armchair', -5.5, 2.6, 'e').put('lamp', -6.1, 4.9, 'n').put('tv', -3.4, 0.9, 's').put('fireplace', -6.05, 0.4, 'e').put('mirror', -6.22, 0.4, 'e').put('gramophone', 1.2, 4.6, 'w')
  .put('desk', -5.7, -2, 'e', { id: 'h17_desk', name: 'Письменный стол', items: { typewriter: 1, glue: 1 } }).put('chair', -5, -2, 'w').put('bookcase', 1.4, -4.2, 'w', { id: 'h17_books', name: 'Книжный шкаф', items: { prewar_letter: 1, caps: 9, pins: 2 } }).put('bookcase', 1.4, 1.2, 'w').put('picture', 1.49, -3, 'w').put('plant', -0.4, -2.9, 's').put('coats', -1.3, 5.22, 'n')
  .put('stove', 2.2, -4.92, 's').put('counter', 3.12, -4.94, 's', { id: 'h17_counter', name: 'Кухонный ящик', items: { can: 2, stew: 1, cleaner: 1 } }).put('sink', 4.2, -4.94, 's').put('counter', 5.28, -4.94, 's').put('shelf', 2.7, -5.16, 's').put('fridge', 6, -3.6, 'w', { id: 'h17_fridge', name: 'Холодильник', items: { cola: 3, stew: 2, water: 1 } })
  .put('table', 4.2, -1.2, 's').put('chair', 4.2, -0.4, 'n').put('chair', 4.2, -2, 's').put('chair', 3.3, -1.2, 'e').put('chair', 5.1, -1.2, 'w').put('hang', 4.2, -1.2, 's').put('calendar', 6.24, -1.2, 'w')
  .put('piano', 6, 2, 'w').put('dresser', 4, 5.02, 'n', { id: 'h17_dresser', name: 'Буфет', items: { caps: 12, cola: 1, talons: 10 } }).put('locker', 2, 4.4, 'e', { id: 'h17_locker', name: 'Шкаф в прихожей', items: { caps: 15, bandage: 2, clock: 1 } }).put('rug', 4, 2.4, 's').put('boxes', 5.8, 4.8, 'n');
// второй этаж: спальня, детская, ванная
room(17, H17.x, H17.z, -1, 1, H17.f2).wall('v', 0.4, -3.6, 5.3, 2.7, [-1.8, 1.4]).wall('u', -3.6, -0.95, 0.4, 2.7).wall('v', 2.6, 1.4, 5.3, 2.7, [2.6, 1.3]).wall('u', 1.4, 0.4, 6.3, 2.7, [1.5, 1.3])
  .put('bed2', -3.4, 4.1, 'n').put('nightstand', -4.8, 4.9, 'n', { id: 'h17_night', name: 'Прикроватная тумба', items: { ammo10: 14, stim: 1 } }).put('nightstand', -2, 4.9, 'n').put('wardrobe', -6, 1.5, 'e', { id: 'h17_ward', name: 'Платяной шкаф', items: { cloth: 3, hide: 1, bandage: 2 } }).put('dresser', 0.1, 2.4, 'w', { id: 'h17_vanity', name: 'Туалетный столик', items: { mednogorsk_stamp: 1, caps: 18 } }).put('mirror', 0.29, 2.4, 'w').put('rug', -3.2, 1.6, 's').put('picture', -6.22, 3.6, 'e').put('armchair', -5.6, -1, 'e').put('lamp', -6, -2.2, 'e').put('plant', -0.1, 4.8, 'n')
  .put('bed1', 5.1, -4.2, 'w').put('toys', 2.2, -4.8, 's', { id: 'h17_toys', name: 'Ящик с игрушками', items: { spring: 2, plastic: 3, nade: 1 } }).put('rug', 3.4, -2, 's').put('desk', 5.9, 0.4, 'w').put('chair', 5.2, 0.4, 'e').put('poster', 6.24, 0.4, 'w').put('bookcase', 3.2, -5.1, 's').put('hang', 3.4, -2, 's')
  .put('bath', 5.8, 4.4, 'w').put('toilet', 4.4, 4.95, 'n').put('basin', 3.2, 5.05, 'n').put('cabinet', 6.05, 2.4, 'w', { id: 'h17_med', name: 'Аптечка в ванной', items: { stim: 1, radaway: 1, cleaner: 1 } }).put('boxes', 1.4, 4.8, 'n');
// чердак
room(17, H17.x, H17.z, -1, 1, H17.f3)
  .put('chest', -4.6, 0.4, 'e', { id: 'h17_attic', name: 'Сундук на чердаке', items: { shotgun: 1, shell12: 16, caps: 40 } }).put('crates', -5.4, 2.4, 'e', { id: 'h17_attic2', name: 'Армейские ящики', items: { ammo10: 24, ammo556: 20, nade: 2 } }).put('trunk', -5.6, -1, 'e').put('boxes', -2.2, 2.6, 'n').put('trunk', 1, 2.6, 'n', { id: 'h17_trunk', name: 'Дорожный сундук', items: { cloth: 2, prewar_letter: 1, caps: 14 } }).put('sewing', 3.2, 2.5, 'n').put('armchair', -2.8, -2, 's').put('lamp', -3.8, -2.4, 's').put('gramophone', 2, -2.6, 's').put('boxes', 5.6, 1.2, 'w').put('rug', -2.6, -0.4, 's').put('toys', 0, -2.7, 's').put('hang', -1, 0, 's').put('hang', 3.6, 0, 's');

export const HOME_FURN = F, HOME_WALLS = WALLS;
/** Размеры мебели вдоль осей мира */
export const furnBox = (f: Furn): Box => { const [w, d, h] = FURN[f.k], side = f.dir === 'w' || f.dir === 'e'; return { x: f.x, z: f.z, w: side ? d : w, d: side ? w : d, h: f.y + h, ...(f.y ? { y: f.y } : {}), kind: 'prop' }; };
/** Что загораживает путь: мебель, перегородки, дом №17 целиком */
export const HOME_BOXES: Box[] = [
  ...F.filter(f => FURN[f.k][2] > 0).map(furnBox),
  ...WALLS.map((w): Box => ({ x: (w.x0 + w.x1) / 2, z: (w.z0 + w.z1) / 2, w: Math.max(0.14, w.x1 - w.x0), d: Math.max(0.14, w.z1 - w.z0), h: w.h, ...(w.y ? { y: w.y } : {}), kind: 'prop' })),
  ...H17_BOXES, ...GARAGE_BOXES,
];
/** Сундуки, шкафы и ящики в домах: точка — у передней стенки */
export const HOME_CONTAINERS = LOOT.map(({ f, l }) => {
  const d = FURN[f.k][1] / 2 + 0.05, a = YAW[f.dir], items = l.items as Record<string, number>;
  return { ...l, items, x: Math.round((f.x + Math.sin(a) * d) * 100) / 100, z: Math.round((f.z + Math.cos(a) * d) * 100) / 100, y: f.y, top: Math.min(1.5, FURN[f.k][2]) };
});

// ——— водонапорная башня: настоящая лестница и площадка ———
/** top — настил, half — половина площадки, rung — плоскость перекладин лестницы */
export const TOWER = { x: 440, z: 77.5, top: 5.1, half: 2.5, rung: 80.18 };
const T = TOWER, tb = (x: number, z: number, w: number, d: number, y: number, h: number, kind: Box['kind'] = 'prop', slab = false): Box => ({ x: T.x + x, z: T.z + z, w, d, y, h, kind, ...(slab ? { slab } : {}) });
export const TOWER_BOXES: Box[] = [
  ...[-1, 1].flatMap(a => [-1, 1].map(b => tb(a * 1.5, b * 1.5, 0.34, 0.34, 0, T.top - 0.15))), tb(0, 0, T.half * 2, T.half * 2, T.top - 0.15, T.top, 'prop', true), tb(0, 0, 2.6, 2.6, T.top, 7.8),
  tb(-T.half, 0, 0.1, T.half * 2, T.top, T.top + 1, 'bound'), tb(T.half, 0, 0.1, T.half * 2, T.top, T.top + 1, 'bound'), tb(0, -T.half, T.half * 2, 0.1, T.top, T.top + 1, 'bound'), tb(-1.5, T.half, 2, 0.1, T.top, T.top + 1, 'bound'), tb(1.5, T.half, 2, 0.1, T.top, T.top + 1, 'bound'),
];

const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const I = (id: string, name: string, x: number, z: number, r: number, hold: number, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, place: true, stages: ST, ...o });
const [lx, lz] = H17.ladder;
/** Тайник Веры — на чердаке */
export const VERA_STASH = { x: X(-5), z: Z(1), y: H17.f3, stand: [X(-4.7), Z(1)] as [number, number], face: [X(-5.7), Z(1)] as [number, number], hand: [X(-5.3), H17.f3 + 0.5, Z(1)] as [number, number, number] };
export const HOME_INTERACT: Interactable[] = [
  I('h17_up', 'Лестница на чердак', lx - 0.1, lz, 1.3, 0, { y: H17.f2, to: [X(3.4), lz], face: [X(5.3), lz], hand: [X(4.8), H17.f2 + 1.4, lz] }),
  I('h17_down', 'Спуститься с чердака', X(3.4), lz, 1.2, 0, { y: H17.f3, to: [X(3.9), lz], hand: [X(4.5), H17.f3 + 0.6, lz] }),
  I('h17_lever', 'Рубильник ворот гаража', 495.8, 109.65, 1.5, 0.8, { y: 0, gone: 'garage17', stand: [495.66, 109.65], face: [496.4, 109.65], hand: [496.2, 1.35, 109.65], work: 'lever' }),
  I('h17_gate', 'Ворота гаража', G7.gate.x, G7.z0 - 0.7, 1.7, 0.4, { y: 0, gone: 'garage17', stand: [G7.gate.x, G7.z0 - 0.75], face: [G7.gate.x, G7.z0], hand: [G7.gate.x, 1, G7.z0 - 0.12], work: 'hands' }),
  I('tower_up', 'Лестница на башню', T.x, 80.75, 1.4, 0, { y: 0, to: [T.x, 79.45], face: [T.x, 80], hand: [T.x, 1.4, T.rung] }),
  I('tower_down', 'Спуститься с башни', T.x, 79.4, 1.1, 0, { y: T.top, to: [T.x, 80.8], hand: [T.x, T.top + 0.8, 80] }),
  // «Чистая вода»: фильтр в доме №12, бак на башне, вентиль внизу
  I('hw_filter', 'Запасной фильтр для башни', 432.5, 75.6, 1.6, 1.6, { y: 0, needs: 'hw_job', gone: 'hw_got', face: [432.5, 75], hand: [432.5, 1.02, 75.5], work: 'take', stand: [432.5, 76.3] }),
  I('hw_tank', 'Фильтр водяного бака', 438.15, 77.5, 1.3, 5, { y: T.top, needs: 'hw_got', gone: 'hw_fixed', stand: [438.05, 77.5], face: [439, 77.5], hand: [438.55, T.top + 1, 77.5], work: 'fix' }),
  I('hw_valve', 'Вентиль под башней', 441.7, 80, 1.5, 3, { y: 0, needs: 'hw_fixed', gone: 'hw_open', stand: [441.6, 80], face: [441.6, 79], hand: [441.6, 1.15, 79.35], work: 'wheel' }),
];
/** Лазят по перекладинам: без затемнения, руками и ногами */
export const HOME_RIDES = {
  h17_up: { in: 3.4, out: 0.7, from: [[X(4.45), H17.f2, lz], [X(4.45), H17.f3 - 0.2, lz]], to: [[X(4.45), H17.f3, lz], [X(3.4), H17.f3, lz]], pose: 'climb', pose2: 'walk', face: Math.PI / 2, open: true, label: 'На чердак' },
  h17_down: { in: 1, out: 3, from: [[X(4.4), H17.f3, lz]], to: [[X(4.45), H17.f3 - 0.2, lz], [X(4.45), H17.f2, lz]], pose: 'walk', pose2: 'climb', face2: Math.PI / 2, open: true, label: 'С чердака' },
  tower_up: { in: 4.6, out: 0.8, from: [[T.x, 0, 80.5], [T.x, T.top - 0.1, 80.5]], to: [[T.x, T.top, 80.4], [T.x, T.top, 79.45]], pose: 'climb', pose2: 'walk', face: Math.PI, open: true, label: 'Водонапорная башня' },
  tower_down: { in: 0.8, out: 4, from: [[T.x, T.top, 80.35]], to: [[T.x, T.top - 0.1, 80.5], [T.x, 0, 80.5]], pose: 'walk', pose2: 'climb', face2: Math.PI, open: true, label: 'Вниз' },
} as const;
