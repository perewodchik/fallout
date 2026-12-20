// Школа-интернат №1: развалины с классами вокруг зала, где стоит Алтын (L08). Стены и мебель — столкновения;
// вид рисует apps/client/src/School.tsx. Где лежат перфокарты — PUNCHCARDS в mednogorsk.ts. Документ — docs/missions/l08-voice-in-the-machine.md
import type { Box } from '../world.ts';

/** Прямоугольник школы, стены по сетке 3×4 и зал посередине; вход с юга */
export const SCHOOL = { x: 620, z: 230, x0: 602, x1: 638, z0: 215, z1: 245, west: 613, east: 627, hall0: 223, hall1: 237, mid: 230 };
export interface SchoolRoom { id: string; name: string; x: number; z: number; w: number; d: number; floor: 'wood' | 'slab' | 'checker' }
export const SCHOOL_ROOMS: SchoolRoom[] = [
  { id: 'lab', name: 'ХИМИЯ · ФИЗИКА', x: 607.5, z: 219, w: 11, d: 8, floor: 'checker' },
  { id: 'library', name: 'БИБЛИОТЕКА', x: 620, z: 219, w: 14, d: 8, floor: 'wood' },
  { id: 'director', name: 'ДИРЕКТОР', x: 632.5, z: 219, w: 11, d: 8, floor: 'wood' },
  { id: 'class', name: 'КЛАСС 1 «А»', x: 607.5, z: 226.5, w: 11, d: 7, floor: 'wood' },
  { id: 'computer', name: 'ИНФОРМАТИКА', x: 607.5, z: 233.5, w: 11, d: 7, floor: 'checker' },
  { id: 'hall', name: 'АКТОВЫЙ ЗАЛ', x: 607.5, z: 241, w: 11, d: 8, floor: 'wood' },
  { id: 'med', name: 'МЕДКАБИНЕТ', x: 632.5, z: 226.5, w: 11, d: 7, floor: 'checker' },
  { id: 'workshop', name: 'МАСТЕРСКАЯ', x: 632.5, z: 233.5, w: 11, d: 7, floor: 'slab' },
  { id: 'canteen', name: 'СТОЛОВАЯ', x: 632.5, z: 241, w: 11, d: 8, floor: 'checker' },
];
export interface SchoolWall { x: number; z: number; len: number; along: 'x' | 'z'; h: number; outer: boolean }
/** Дверные проёмы: середина, ширина и направление стены — над ними перемычка */
export const SCHOOL_DOORS: { x: number; z: number; w: number; along: 'x' | 'z'; outer: boolean }[] = [];
/** Стена с проёмами: куски между дверями */
function run(along: 'x' | 'z', at: number, a0: number, a1: number, outer: boolean, doors: [number, number][] = []): SchoolWall[] {
  const out: SchoolWall[] = []; let from = a0; for (const [c, w] of doors) SCHOOL_DOORS.push({ x: along === 'x' ? c : at, z: along === 'x' ? at : c, w, along, outer });
  for (const [c, w] of [...doors, [a1 + 1, 2] as [number, number]]) { const to = c - w / 2, len = to - from; if (len > 0.05) out.push({ along, len, h: 3.2, outer, x: along === 'x' ? from + len / 2 : at, z: along === 'x' ? at : from + len / 2 }); from = c + w / 2; }
  return out;
}
const { x0, x1, z0, z1, west, east, hall0, hall1, mid } = SCHOOL;
export const SCHOOL_WALLS: SchoolWall[] = [
  ...run('x', z0, x0, x1, true), ...run('x', z1, x0, x1, true, [[620, 3.4]]),
  ...run('z', x0, z0, z1, true, [[226.5, 2.6]]), ...run('z', x1, z0, z1, true, [[241.5, 2.8]]),        // пролом в классе и в столовой
  ...run('x', hall0, x0, x1, false, [[607.5, 2], [615.5, 2.2]]), ...run('x', hall1, x0, x1, false, [[607.5, 2], [620, 3.4], [632.5, 2]]),
  ...run('z', west, z0, z1, false, [[219, 2], [226.5, 2.2], [233.5, 2.2], [241, 2.2]]), ...run('z', east, z0, z1, false, [[219, 2], [226.5, 2.2], [233.5, 2.2], [241, 2.2]]),
  ...run('x', mid, x0, west, false), ...run('x', mid, east, x1, false),
];
const B = (x: number, z: number, w: number, d: number, h: number): Box => ({ x, z, w, d, h, kind: 'prop' });
/** Сейф директора */
export const SCHOOL_SAFE = { x: 636.3, z: 216.5 };
/** Стулья зрителей у сцены (School.tsx рисует по этому же списку): часть мест пустует — шум по координатам */
const shash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };
export const SCHOOL_HALL_CHAIRS: [number, number][] = [607.4, 608.6, 609.8].flatMap(x => [239.6, 241, 242.4].filter(z => shash(x, z) > 0.2).map((z): [number, number] => [x, z]));
/** Вид «prop»: рисует School.tsx, здесь только столкновения */
export const SCHOOL_BOXES: Box[] = [
  ...SCHOOL_WALLS.map(w => B(w.x, w.z, w.along === 'x' ? w.len : 0.4, w.along === 'x' ? 0.4 : w.len, w.h)),
  B(604.8, 216.6, 3.4, 0.9, 0.95), B(609.8, 219.4, 2.6, 1, 0.95),                 // лаборатория
  B(620, 215.6, 10, 0.6, 2.2), B(617.4, 219, 0.7, 0.6, 1.15), B(622.6, 219.6, 2.4, 1.1, 0.8),   // библиотека
  B(632, 218.6, 2.4, 1.1, 0.8), B(SCHOOL_SAFE.x, SCHOOL_SAFE.z, 1, 0.9, 1.2), B(628.5, 221.6, 0.6, 0.6, 1.1),   // кабинет директора
  B(611, 224.6, 1.5, 0.8, 0.8), ...[604, 606.6].flatMap(x => [225, 228].map(z => B(x, z, 1.2, 0.6, 0.75))),   // класс
  B(606, 236.1, 5.4, 0.9, 2.1), B(605, 232.4, 1.6, 0.8, 0.8),                    // ламповая ЭВМ
  B(604, 241, 3.4, 7, 0.45),                                                              // сцена
  ...SCHOOL_HALL_CHAIRS.map(([x, z]) => B(x + 0.005, z, 0.53, 0.5, 0.46)),   // стулья зрителей — по сиденью, спинка на x + 0,24
  B(635.6, 224, 2, 0.8, 1.9), B(634.4, 228.6, 2, 0.9, 0.6),                       // медкабинет
  B(633.4, 234.2, 2.2, 0.9, 0.95), B(637.2, 232.6, 0.5, 3.4, 1),                  // станок и щит с инструментом
  B(631.5, 243.6, 5, 0.8, 1), B(632.6, 239.6, 2.2, 0.9, 0.75),                     // раздача и стол
  B(614.6, 239.2, 1.2, 3, 0.6), B(625.6, 243, 1.2, 0.5, 1),                        // зимний сад, дежурный пост
  B(620, 230, 1, 0.9, 1.9),                                                               // Алтын
  B(617.4, 246.9, 0.5, 0.5, 3.4), B(622.6, 246.9, 0.5, 0.5, 3.4),                  // колонны крыльца
  B(613.6, 229.6, 0.5, 2.4, 1.9), B(626.4, 230, 0.5, 2.6, 1.9),              // шкафчики в зале
  B(630, 225.2, 2.2, 2, 0.6), B(636, 239.4, 1.8, 0.8, 0.75), B(636, 241.2, 1.8, 0.8, 0.75),   // койки изолятора, столы столовой
  // двор: качели, горка, турник, бюст у входа, скамейки
  ...[[645.5, 229], [645.5, 233]].map(([x, z]) => B(x, z, 0.5, 0.4, 2.4)), B(646, 239, 1.2, 3.6, 1.8), B(594.5, 224, 0.3, 4.4, 2.2), B(612, 251.5, 1, 1, 2.2), B(628, 251.5, 1.9, 0.6, 0.5),
  B(616.2, 233.8, 1.1, 1.1, 0.5),                                                       // упавший школьный телескоп
  // распахнутые створки главного входа (School.tsx): повёрнуты на 20°, по два куска вдоль створки — коробка по габариту заняла бы проход
  ...[-1, 1].flatMap(s => [-1, 1].map(t => B(620 + s * 1.95 + s * t * 0.129, 244.2 + t * 0.352, 0.32, 0.72, 2.2))),
  ...[-1, 1].map(s => B(620 + s * 2.6, 256.5, 0.6, 0.6, 4)),   // столбы ворот двора (вид ставит их на землю склона)
  B(634.8, 220.4, 0.5, 0.5, 0.5), B(635.3, 219.7, 0.5, 0.5, 0.5),   // кресла в кабинете директора
  B(628.2, 229.15, 0.4, 0.4, 2),   // стойка капельницы в медкабинете
];
