// Красные бочки с горючим: единый список. Красная бочка (модель Barrel_01) в игре всегда взрывается — поэтому ставить её
// можно только отсюда; для простой бочки есть синяя barrel_03. Вид — RedBarrels.tsx, взрыв — apps/server/src/RedBarrels.ts.
import type { Box } from './world.ts';
import { STATION } from './anchors.ts';
import { PLATEAU_X0, SLUM_BARRELS } from './legends/plateau.ts';

export interface RedBarrel { id: number; x: number; z: number; yaw: number }
const AT: [number, number, number?][] = [
  // Солнечные Холмы и мост
  [506.6, 103.4], [424.6, 99.8], [466.2, 84.2], [446.8, 88.2], [493, -298.6], [506.9, -270.8], [532.6, -320], [468, -334], [487, -293], [486.2, -292.6, 1], [513.2, -317.4], [513.4, -318.6, 2], [483, -331],
  // заправка и шоссе у брошенных машин
  [STATION.x + 2.6, STATION.z - 7.4], [STATION.x + 3.5, STATION.z - 7, 1], [STATION.x - 2.5, STATION.z + 11, 2], [593.6, 566], [594.4, 566.7, 1], [565.4, 417],
  // малые места
  [790.5, 150.5], [791.4, 151.2, 1], [1380, 725], [1381, 725.6, 1], [622.6, 896], [622.8, 895, 1], [656, 900, 2], [952, 906.6], [953.4, 907.6, 2], [1160.6, 414], [1161.4, 415, 1], [341, 264.6], [341.7, 264, 1], [349.4, 258, 2],
  // атриум, пещера за гермодверью и реакторный зал
  [-14, -10.3], [-13.3, -10.1, 1], [5.4, -15.6, 2],
  [81.3, 39.6], [82.2, 40, 1], [81.1, 38.7, 2], [106.8, 18.4, 3], [106.9, 19.3, 1],
  ...SLUM_BARRELS.map(([x, z, yaw]): [number, number, number] => [PLATEAU_X0 + x, z, yaw]),
  // у «Волны», на тропе между динамиками: толпу можно подорвать
  [345.4, 281.9], [355.3, 274.6, 1],
];
export const RED_BARRELS: RedBarrel[] = AT.map(([x, z, yaw = 0], id) => ({ id, x, z, yaw }));
/** Взрыв: сильнее гранаты; соседняя бочка загорается через fuse секунд; целая встаёт на место через back секунд, если рядом никого */
export const BARREL = { r: 0.3, h: 0.92, power: 1.35, chain: 4.2, fuse: 0.22, back: 480, far: 60 };
export const BARREL_BOXES: Box[] = RED_BARRELS.map(b => ({ x: b.x, z: b.z, w: BARREL.r * 2, d: BARREL.r * 2, h: BARREL.h, kind: 'barrel' as const }));
const byBox = new Map<Box, number>(BARREL_BOXES.map((b, i) => [b, i]));
/** Красная бочка ли эта коробка; −1 — нет */
export const barrelOf = (b: Box | null) => (b ? byBox.get(b) ?? -1 : -1);
export const isRedBarrelBox = (b: Box) => byBox.has(b);
/** Взорванные: их коробка уходит под землю — ни пройти, ни прострелить больше не мешает. Зовут и сервер, и клиент */
export const barrelsDown = new Set<number>();
export function setBarrelsDown(ids: Iterable<number>) { barrelsDown.clear(); for (const i of ids) barrelsDown.add(i); BARREL_BOXES.forEach((b, i) => { b.h = barrelsDown.has(i) ? -9 : BARREL.h; }); }
