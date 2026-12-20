// Поверхность (M4 «Пустошь», глава 2): долина у выхода из пещеры Убежища 67, пригород Солнечные Холмы,
// шоссе №7 и хаб Ржавый Брод на мосту через реку Медянку. Мир один — поверхность сдвинута по X (500 ± 100), см. levelAt.
// Здесь только геометрия столкновений и точки; вид — apps/client/src/Surface.tsx. Описание — docs/locations/rustford.md, docs/missions/m02-first-light.md
import type { Box, BoxKind } from './world.ts';
import { GATE67, STATION, byGate } from './anchors.ts';
import { ramp } from './ramps.ts';
import { HUTS, PLACE_BOXES, PLACE_REGIONS } from './places.ts';
import { BARGES, RUST_BOXES, RUST_REGIONS } from './rustford.ts';
import { HILLS_BOXES } from './hills.ts';
import { H17, HOME_BOXES, TOWER_BOXES, GARAGE17 } from './hillhomes.ts';
import { SCHOOL, SCHOOL_BOXES } from './legends/school.ts';
import { OKO_BOXES } from './legends/mednogorsk.ts';
import { ELEVATOR } from './legends/union.ts';
import { TAPE2_CABINET, TAPE_DESKS } from './legends/tapes.ts';
import { HOME_PARTITION_BOXES, HOME_PROP_BOXES } from './legends/homes.ts';

const W = (x: number, z: number, w: number, d: number, kind: BoxKind = 'ruin', h = 3.2): Box => ({ x, z, w, d, h, kind });
const { x: GX, z: GZ } = GATE67, { x: AX, z: AZ } = STATION;
/** Скала над Убежищем 67 (вид — VaultGate.tsx) */
export const GATE_ROCKS: Box[] = [W(GX - 7.4, GZ + 4.25, 7.4, 9.7, 'rock', 7), W(GX + 7.4, GZ + 4.25, 7.4, 9.7, 'rock', 7), W(GX, GZ + 8.35, 10, 2.7, 'rock', 7), W(GX, GZ + 17.6, 34.4, 13, 'rock', 11), W(GX, GZ + 19.9, 25, 20.6, 'rock', 11),
  // крылья по бокам у подножия: скала шире входа (|x| до 16,6) и спускается к земле косо — VaultGate.tsx cragGeo
  ...[-1, 1].flatMap(s => [W(GX + s * 12.4, GZ + 5.9, 2.8, 10.4, 'rock', 6), W(GX + s * 15.5, GZ + 7.6, 3.4, 7, 'rock', 4.6), W(GX + s * 13.25, GZ + 25.8, 3.5, 3.4, 'rock', 9)]),
  // перед порталом: подпорные стенки расходятся наружу (две коробки вдоль косой стенки) и бетонные тумбы
  ...[-1, 1].flatMap(s => [W(GX + s * 6.25, GZ - 0.95, 1.7, 1.2, 'prop', 2.7), W(GX + s * 7.85, GZ - 2.05, 1.7, 1.2, 'prop', 2.7), W(GX + s * 4.45, GZ - 1.6, 0.6, 0.6, 'prop', 1)]),
  // два крупных обломка у входа в штольню (VaultGate.tsx Massif, k 1,9 и 2,2)
  W(GX - 9.8, GZ - 0.4, 2.6, 2.2, 'rock', 0.9), W(GX + 10.6, GZ - 0.2, 3, 2.5, 'rock', 1.05)];

/** Границы долины: дальше — холмы (декор) */
export const SURF = { x0: 262, x1: 1480, z0: -358, z1: 980, cx: 871, cz: 411 };
/** Выход из пещеры (юг долины) — точки появления отряда, лицом на север */
export const SURF_SPAWN: [number, number][] = [byGate(-1.4, -3.4), byGate(1.4, -3.4), byGate(-1.4, -1), byGate(1.4, -1)];
/** Обзорная площадка над долиной: здесь браслет находит карту */
export const OVERLOOK: [number, number] = byGate(0, -23.4);
/** Шоссе №7 — ломаная (для вида и случайных событий «на дороге») */
export const ROAD: [number, number][] = [[760, 980], [728, 900], [690, 800], [642, 700], [604, 610], [584, 520], [572, 430], [556, 340], [545, 270], [534, 205], [525, 162], [516, 130], [513, 95], [508, 40], [503, -20], [496, -64], [486, -108], [484, -150], [492, -196], [499, -236], [500, -262]];
/** Ближайшая точка шоссе и расстояние до него */
export function roadDist(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < ROAD.length - 1; i++) {
    const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Дома пригорода: номер, центр, сторона двери (к улице), заделанные досками проломы: стена цела, снаружи следы боя */
export interface House { n: number; x: number; z: number; door: 'n' | 's'; holes?: ['n' | 's' | 'w' | 'e', number, number][]; /** половины размеров, если не обычные 5 м, и высота стен */ hx?: number; hz?: number; h?: number }
export const HOUSES: House[] = [
  { n: 12, x: 430, z: 80, door: 's', holes: [['w', 78, 3]] },
  { n: 14, x: 450, z: 80, door: 's' },
  { n: 16, x: 470, z: 80, door: 's', holes: [['n', 468, 4]] },
  { n: 11, x: 430, z: 110, door: 'n', holes: [['e', 112, 2.5]] },
  { n: 13, x: 450, z: 110, door: 'n' },
  { n: 15, x: 470, z: 110, door: 'n', holes: [['s', 472, 3]] },
  { n: 17, x: H17.x, z: H17.z, door: 'n', hx: H17.hx, hz: H17.hz, h: H17.f3 },
];
export const HOUSE_HALF = 5;
export const halfX = (h: House) => h.hx ?? HOUSE_HALF, halfZ = (h: House) => h.hz ?? HOUSE_HALF;
/** Стены дома с проёмом двери и проломами */
export function house(h: House): Box[] {
  const out: Box[] = [], t = 0.4, x0 = h.x - halfX(h), x1 = h.x + halfX(h), z0 = h.z - halfZ(h), z1 = h.z + halfZ(h), H = h.h ?? 3.2;
  const gaps: ['n' | 's' | 'w' | 'e', number, number][] = [[h.door, h.x, 1.8]];
  for (const s of ['n', 's', 'w', 'e'] as const) {
    const horiz = s === 'n' || s === 's', a0 = horiz ? x0 : z0, a1 = horiz ? x1 : z1, fixed = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1;
    const cuts = gaps.filter(g => g[0] === s).map(g => [g[1] - g[2] / 2, g[1] + g[2] / 2]).sort((a, b) => a[0] - b[0]);
    let from = a0 - t / 2;
    for (const [c0, c1] of [...cuts, [a1 + t / 2, a1 + t / 2]]) {
      if (c0 - from > 0.05) { const mid = (from + c0) / 2, len = c0 - from; out.push(horiz ? W(mid, fixed, len, t, 'ruin', H) : W(fixed, mid, t, len, 'ruin', H)); }
      from = c1;
    }
  }
  if (H > 4) out.push({ ...W(h.x, h.door === 'n' ? z0 : z1, 1.8, t, 'ruin', H), y: 2.45 });   // над дверью — стена второго этажа
  return out;
}

/** Река Медянка (непроходима, по ней не пройти — только мост и баржи) и хаб на мосту */
export const RIVER = { z0: -350, z1: -266 };
export const DECK = { x0: 492, x1: 508 };                                 // настил моста
export { BARGES } from './rustford.ts';
const water = (x0: number, x1: number, z0: number, z1: number): Box => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, h: 1.2, kind: 'water' });
function river(): Box[] {
  const { z0, z1 } = RIVER, [bw, be] = BARGES, g = 2;
  return [
    water(SURF.x0, bw.x0, z0, z1), water(be.x1, SURF.x1, z0, z1),
    ...[bw, be].flatMap(b => { const c = (b.x0 + b.x1) / 2, n = b.z0 - 4.5, l = b === bw ? b.x0 : DECK.x1, r = b === bw ? DECK.x0 : b.x1; return [water(l, r, z0, n), water(l, c - 6, n, b.z0), water(c + 6, r, n, b.z0)]; }),   // нос баржи — по нему ходят
    water(bw.x0, DECK.x0, bw.z1, z1),           // над и под западной баржей
    water(bw.x1, DECK.x0, bw.z0, bw.gz - g), water(bw.x1, DECK.x0, bw.gz + g, bw.z1),   // между баржей и мостом, кроме трапа
    water(DECK.x1, be.x1, be.z1, z1),
    water(DECK.x1, be.x0, be.z0, be.gz - g), water(DECK.x1, be.x0, be.gz + g, be.z1),
  ];
}
/** Ворота Ржавого Брода — два автобуса; проход закрыт, пока стража не пустит (флаг gate) */
export const GATE_BOX: Box = { x: 500, z: -263, w: 12, d: 0.8, h: 3.4, kind: 'bound' };
/** Открыты ли ворота Брода: стража пустила (флаг gate) и их не закрыли изнутри (gate_shut). Вызывают сервер и клиент (вид и столкновение) */
export const fordGateOpen = (stage: number, flags: Record<string, unknown>) => stage > 7 && !!flags.gate && !flags.gate_shut;
/** Ворота открывают клавишей действия: изнутри — всегда (из хаба не запереться), снаружи — когда стража уже пускает */
export const FORD_GATE_IN: [number, number] = [500, -265.2], FORD_GATE_OUT: [number, number] = [500, -260.4];
/** Салун «Ржавый Якорь» в северном конце моста */
export const SALOON = { x0: 493, x1: 507, z0: -346, z1: -330 };

/** Полы: дома пригорода, постройки мест, плац форта, школа, площадь Поста № 3 — здесь не растёт трава */
const FLOORS: [number, number, number, number][] = [
  ...HOUSES.map(h => [h.x - halfX(h), h.z - halfZ(h), h.x + halfX(h), h.z + halfZ(h)] as [number, number, number, number]), ...HUTS.map(h => [h.x - h.w / 2, h.z - h.d / 2, h.x + h.w / 2, h.z + h.d / 2] as [number, number, number, number]),
  [GARAGE17.x0, GARAGE17.z0, GARAGE17.x1, GARAGE17.z1], [485, 625, 526, 670], [SCHOOL.x0, SCHOOL.z0, SCHOOL.x1, SCHOOL.z1 + 3], [ELEVATOR.x0 - 18, ELEVATOR.z0 + 20, ELEVATOR.x0, ELEVATOR.z1 - 25], [ELEVATOR.x0, ELEVATOR.z0, ELEVATOR.x1, ELEVATOR.z1],
];
export const indoors = (x: number, z: number) => FLOORS.some(f => x > f[0] && x < f[2] && z > f[1] && z < f[3]);

export const SURFACE_BOXES: Box[] = [
  // границы долины (невидимые) и скалы у выхода из пещеры
  W(SURF.cx, SURF.z1, SURF.x1 - SURF.x0, 1, 'bound', 6), W(SURF.cx, SURF.z0, SURF.x1 - SURF.x0, 1, 'bound', 6),
  W(SURF.x0, (SURF.z0 + SURF.z1) / 2, 1, SURF.z1 - SURF.z0, 'bound', 6), W(SURF.x1, (SURF.z0 + SURF.z1) / 2, 1, SURF.z1 - SURF.z0, 'bound', 6),
  // места пустоши за долиной (places.ts): деревня, город, логово рейдеров, трейлеры, дирижабль, застава, хутор
  ...PLACE_BOXES, ...SCHOOL_BOXES, ...OKO_BOXES,
  ...GATE_ROCKS,   // гора над убежищем: обходится кругом
  W(486, 150, 4, 3, 'rock', 1.6), W(508, 145, 3, 2.4, 'rock', 1.1), W(476, 128, 5, 3.4, 'rock', 2.4), W(526, 112, 4, 4, 'rock', 2.2),
  // пригород: дома и мебель внутри (укрытия)
  ...HOUSES.flatMap(house),
  ...HOME_BOXES, ...TOWER_BOXES, ...HOME_PARTITION_BOXES, ...HOME_PROP_BOXES,
  W(467, 100.6, 1.2, 1.2, 'barrel', 1.1), W(480, 93, 2.6, 1.2, 'crate', 1.0), W(442, 91, 3, 0.4, 'fence', 1.2), W(497, 92, 1.0, 1.0, 'barrel', 1.1),
  ...HILLS_BOXES,   // посёлок: баррикады, лавка, костёр, башня…
  // шоссе: бетонные блоки и бочки — укрытия для засады; стоят на обочине, полоса остаётся свободной
  W(AX - 7, AZ + 8, 3, 0.8, 'crate', 1.0), W(509.6, 20, 3, 0.8, 'crate', 1.0), W(497.4, -30, 1, 1, 'barrel', 1.1), W(509, -40, 2.4, 0.8, 'crate', 1.0),
  // старая заправка «Атом-Ойл» рядом с базой: стойки навеса, колонки, столб вывески, верстак строителя
  W(AX, AZ - 3.5, 0.5, 0.5, 'pump', 4), W(AX, AZ + 3.5, 0.5, 0.5, 'pump', 4), W(AX, AZ - 1.4, 0.9, 0.6, 'pump', 1.7), W(AX, AZ + 1.4, 0.9, 0.6, 'pump', 1.7), W(AX - 1.5, AZ + 8.5, 0.4, 0.4, 'pump', 7), W(AX + 4.2, AZ + 5.4, 2, 0.9, 'pump', 0.95),
  W(TAPE2_CABINET.x, TAPE2_CABINET.z, 1, 0.5, 'prop', 1.9), ...Object.values(TAPE_DESKS).map(t => W(t.x, t.z, t.w, t.d, 'prop', t.h)),
  // опора моста на южном берегу — логово гулей (поручение шерифа) и рухнувший пролёт-рампа
  W(482, -256, 2.4, 2.4, 'pillar', 4), W(474, -252, 2.4, 2.4, 'pillar', 4), W(478, -246, 2.6, 1.0, 'crate', 1.0), W(470, -258, 1.0, 1.0, 'barrel', 1.1),
  ...ramp({ x0: 483.9, x1: 492.1, z0: -258.9, z1: -255.9, axis: 'x', a: 4.72, b: 0 }).map(b => ({ ...b, drive: true })),   // упавший пролёт: вид — River.tsx OldPiers, машинам — EXTRA_RAMPS
  // река и хаб
  ...river(),
  W(489.5, -262, 9, 2.6, 'bus', 3.2), W(510.5, -262, 9, 2.6, 'bus', 3.2),                 // ворота-автобусы
  W(506.6, -272.8, 0.3, 2.4, 'board', 2.2),                                                // доска заказов у ворот
  W(493.8, -276, 1, 2.8, 'stall', 0.95), W(493.8, -290, 1, 2.8, 'stall', 0.95),             // прилавки: Гриша, Тимофей
  W(506.2, -280, 1, 2.8, 'stall', 0.95), W(506.2, -294, 1, 2.8, 'stall', 0.95),             // Бабка Фая, Жора
  W(506.6, -304, 1.2, 2.4, 'bench', 0.95),                                                // верстак
  ...RUST_BOXES,                                                                          // баржи: каюты, обстановка, палубный груз
  // салун: стены с дверью на юг, стойка и стол «Девятки»
  W(500, SALOON.z0, 14.4, 0.4), W(SALOON.x0, -338, 0.4, 16), W(SALOON.x1, -338, 0.4, 16), W(495.8, SALOON.z1, 5.6, 0.4), W(504.2, SALOON.z1, 5.6, 0.4),
  W(500, -343.2, 6, 0.8, 'desk', 1.1), W(496, -336, 1.6, 1.6, 'desk', 0.8), W(504.5, -336, 1.4, 1.4, 'desk', 0.8),
  W(500, -352, 16, 1, 'bound', 6),                                                          // северный конец моста — следующая глава
];

/** Помещения поверхности (для путевых точек ИИ): дома и салун */
export const SURFACE_REGIONS = [
  ...HOUSES.map(h => ({ id: `house${h.n}`, x0: h.x - halfX(h), x1: h.x + halfX(h), z0: h.z - halfZ(h), z1: h.z + halfZ(h),
    door: [h.x, h.door === 'n' ? h.z - halfZ(h) : h.z + halfZ(h)] as [number, number], out: [0, h.door === 'n' ? -1 : 1] as [number, number] })),
  { id: 'saloon', x0: SALOON.x0, x1: SALOON.x1, z0: SALOON.z0, z1: SALOON.z1, door: [500, SALOON.z1] as [number, number], out: [0, 1] as [number, number] },
  ...RUST_REGIONS,
  // избы и дворы мест пустоши; дворы (open) — для пути ИИ, от бури не спасают
  ...PLACE_REGIONS,
] as { id: string; x0: number; x1: number; z0: number; z1: number; door?: [number, number]; out?: [number, number]; open?: boolean }[];
/** Где игрок «в укрытии» (под крышей): дома, салун, лачуги — для радиобури */
export const sheltered = (x: number, z: number) => SURFACE_REGIONS.some(r => !r.open && x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
/** В хабе (за воротами, на мосту и баржах) — безопасная зона: случайных событий нет */
export const inHub = (x: number, z: number) => z < -263.5 && z > RIVER.z0 - 2 && x > 470 && x < 530;
