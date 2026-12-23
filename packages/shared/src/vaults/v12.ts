// Убежище 12 «Опекун», уровень 12 (x 4000–4214), всё на одном полу, ярусы связаны лифтом:
// ярус 1 — шлюз, приёмная, Улица Счастья с домами и служебный ход за фасадами; ярус 2 — лаборатория; ярус 3 — камера Веры и ядро «Сад».
// Общее для сервера и клиента: помещения, стены, мебель, точки E, жители, распорядок. Ход M13 и его разговоры — legends/m13.ts,
// механики — apps/server/src/legends/M13.ts, вид — apps/client/src/Vault12.tsx. Замысел — docs/locations/vault-12.md.
// Из world.ts ничего не импортировать (он импортирует нас): только типы.
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, NpcLook } from '../mission.ts';
import { S } from '../stages.ts';

type P2 = [number, number];
export const V12 = {
  x0: 4000, x1: 4216,
  /** Вход в холме к северу от Горы Мусора: дверь, куда выходят, плита с кодом */
  door: { x: 1244, z: -172 }, surfaceOut: [1244, -165.4] as P2, pad: [1248.4, -168.6] as P2,
  inside: [4004.4, 0] as P2,
  street: { x0: 4030, x1: 4110, z0: -13, z1: 13, h: 10 },
  fountain: [4070, 0] as P2, clock: [4108.4, 0] as P2, camera: [4070, 7.2] as P2,
  /** Кабины лифта: где выходят на каждом ярусе */
  lift1: [4090, -18] as P2, lift2: [4123, 0] as P2, lift2down: [4163.4, 0] as P2, lift3: [4174, 0] as P2,
  core: [4199, 0] as P2,
  /** Узлы Опекуна по углам Сада: a+d — первая пара, b+c — вторая */
  nodes: { a: [4188, -11], b: [4210, -11], c: [4188, 11], d: [4210, 11] } as Record<'a' | 'b' | 'c' | 'd', P2>,
  curfew: ['22:00', '06:30'] as [string, string],
};
export type Node12 = keyof typeof V12.nodes;
export const PAIRS12: [Node12, Node12][] = [['a', 'd'], ['b', 'c']];
export const in12 = (x: number) => x >= V12.x0 && x < V12.x1;
/** Ярус по x: 1 — Улица, 2 — лаборатория, 3 — Сад */
export const tier12 = (x: number) => x < 4115 ? 1 : x < 4169 ? 2 : 3;

export interface Room12 { id: string; name: string; x0: number; x1: number; z0: number; z1: number; h: number }
const R = (id: string, name: string, x0: number, x1: number, z0: number, z1: number, h = 3.6): Room12 => ({ id, name, x0, x1, z0, z1, h });
export const ROOMS12: Room12[] = [
  R('lock', 'Шлюз', 4002, 4014, -5, 5, 5), R('recept', 'Приёмная', 4014, 4030, -8, 8, 4), R('linen', 'Бельевая', 4016, 4028, -22, -8, 3), R('back', 'Служебный ход', 4016, 4096, -26, -22, 2.8),
  R('street', 'Улица Счастья', 4030, 4110, -13, 13, 10),
  R('repin', 'Дом Репиных', 4032, 4044, -22, -13), R('shop', 'Лавка «Всё есть»', 4044, 4056, -22, -13), R('school', 'Школа', 4056, 4072, -22, -13), R('flat', 'Дом № 9', 4072, 4084, -22, -13), R('lift', 'Лифтовая', 4084, 4096, -22, -13, 4),
  R('bar', 'Молочный бар', 4032, 4048, 13, 22), R('clinic', 'Клиника «Уход»', 4048, 4062, 13, 22), R('piano', 'Квартира Ветошкина', 4062, 4074, 13, 22), R('post', 'Почта', 4074, 4086, 13, 22),
  R('lift2', 'Лифт', 4120, 4126, -3, 3, 3.4), R('lab', 'Коридор лаборатории', 4126, 4160, -2, 2, 3.4), R('exam', 'Экзаменационная', 4160, 4167, -3, 3, 3.4),
  R('model', 'Образцовая комната', 4126, 4138, -12, -2, 3.4), R('arch', 'Архив лент', 4138, 4150, -12, -2, 3.4), R('zero', 'Комната № 0', 4150, 4160, -12, -2, 3.4),
  R('atelier', 'Ателье', 4126, 4142, 2, 13, 3.4), R('staff', 'Комната отдыха', 4142, 4152, 2, 13, 3.4),
  R('hall3', 'Тамбур Сада', 4172, 4184, -4, 4, 4), R('vera', 'Камера с хорошим освещением', 4172, 4184, -16, -4, 4), R('shed', 'Садовая', 4172, 4184, 4, 14, 4),
  R('garden', 'Ядро «Сад»', 4184, 4214, -15, 15, 12),
];
export const room12 = (x: number, z: number) => ROOMS12.find(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
export const ceil12 = (x: number, z: number) => room12(x, z)?.h ?? 4;
/** Проёмы: x, z, ширина, вдоль какой оси стоит стена */
export const DOORS12: [number, number, number, 'x' | 'z'][] = [
  [4014, 0, 3, 'z'], [4030, 0, 3, 'z'], [4022, -8, 1.4, 'x'], [4022, -22, 1.4, 'x'],
  [4038, -13, 1.6, 'x'], [4050, -13, 2, 'x'], [4064, -13, 2, 'x'], [4090, -13, 2, 'x'], [4038, -22, 1.4, 'x'], [4078, -22, 1.4, 'x'], [4090, -22, 1.4, 'x'],
  [4040, 13, 2, 'x'], [4055, 13, 1.8, 'x'], [4068, 13, 1.6, 'x'], [4080, 13, 1.8, 'x'],
  [4126, 0, 2, 'z'], [4160, 0, 2, 'z'], [4132, -2, 1.8, 'x'], [4144, -2, 1.8, 'x'], [4155, -2, 1.6, 'x'], [4134, 2, 2, 'x'], [4147, 2, 1.6, 'x'],
  [4178, -4, 1.6, 'x'], [4178, 4, 1.6, 'x'], [4184, 0, 3, 'z'],
];

// ——— стены: каждая линия один раз, с вырезами под проёмы ———
const T = 0.5, B = (x: number, z: number, w: number, d: number, kind: string = 'wall', h = 7): Box => ({ x, z, w, d, h, kind: kind as BoxKind });
function wallsOf(rooms: Room12[]): Box[] {
  const lines = new Map<string, [number, number][]>(), add = (axis: string, at: number, a: number, b: number) => { const k = axis + at; (lines.get(k) ?? lines.set(k, []).get(k)!).push([a, b]); };
  for (const r of rooms) { add('x', r.z0, r.x0, r.x1); add('x', r.z1, r.x0, r.x1); add('z', r.x0, r.z0, r.z1); add('z', r.x1, r.z0, r.z1); }
  const out: Box[] = [];
  for (const [k, spans] of lines) {
    const axis = k[0] as 'x' | 'z', at = +k.slice(1); spans.sort((p, q) => p[0] - q[0]);
    const merged: [number, number][] = []; for (const [a, b] of spans) { const l = merged[merged.length - 1]; if (l && a <= l[1] + 0.01) l[1] = Math.max(l[1], b); else merged.push([a, b]); }
    for (const [a, b] of merged) {
      const gaps = DOORS12.filter(d => d[3] === axis && (axis === 'x' ? d[1] : d[0]) === at).map(d => [axis === 'x' ? d[0] : d[1], d[2]]).filter(([c]) => c > a && c < b).sort((p, q) => p[0] - q[0]);
      let from = a - T / 2; for (const [c, g] of [...gaps, [b + T / 2, 0]]) { const to = c - g / 2; if (to - from > 0.05) out.push(axis === 'x' ? B((from + to) / 2, at, to - from, T, 'wall', 10) : B(at, (from + to) / 2, T, to - from, 'wall', 10)); from = c + g / 2; }
    }
  }
  return out;
}

// ——— обстановка ———
/** Чехлы с запасными жителями в служебном ходе: x, z */
export const SPARES12: P2[] = [4030, 4032.2, 4034.4, 4044, 4046.2, 4056, 4058.2, 4060.4, 4066, 4068.2, 4070.4].map(x => [x, -25.3]);
export const TREES12: P2[] = [[4046, -7.6], [4060, -7.6], [4080, -7.6], [4094, -7.6], [4046, 7.6], [4060, 7.6], [4080, 7.6], [4094, 7.6]];
export const BENCHES12: [number, number, number][] = [[4062.6, -4.6, 0], [4077.4, -4.6, 0], [4062.6, 5.4, Math.PI], [4077.4, 5.4, Math.PI], [4096.4, -4, Math.PI / 2], [4096.4, 4, Math.PI / 2]];
/** Грядки Сада: x, z, ширина, глубина. Под каждой лежат люди */
export const BEDS12: [number, number, number, number][] = [[4193, -8.6, 5, 2.4], [4205, -8.6, 5, 2.4], [4193, 8.6, 5, 2.4], [4205, 8.6, 5, 2.4], [4199, -12, 8, 2.2], [4199, 12, 8, 2.2], [4209.6, -4, 2.4, 4], [4209.6, 4, 2.4, 4]];
const FURN: Box[] = [
  // шлюз: рамки обеззараживания, вешалка
  B(4007, -4, 2.4, 1, 'frame', 2.6), B(4007, 4, 2.4, 1, 'frame', 2.6), B(4012.6, 4, 1.8, 0.8, 'locker', 2),
  // приёмная: стойка, диван, стойка для оружия, памятка
  B(4024.6, 4.4, 4.4, 1, 'counter', 1.05), B(4017, 6.6, 3, 1, 'sofa', 0.8), B(4028.6, -6.6, 1.2, 1.6, 'locker', 2.1), B(4016, -6.6, 1.2, 1.2, 'tub', 1.2),
  // бельевая: полки с лицами, гладильный стол
  B(4017, -15, 1, 9, 'shelf', 2.6), B(4027, -13, 1, 7, 'shelf', 2.6), B(4024.4, -18.6, 2, 1, 'desk', 0.9),
  // служебный ход: стойки с чехлами, щит, ящики
  ...SPARES12.map(([x, z]) => B(x, z, 0.9, 0.7, 'spare', 2)), B(4082, -25.4, 2, 0.6, 'server', 2.2), B(4072.6, -25.2, 1.2, 0.9, 'crate', 0.9), B(4018, -25.2, 1.4, 1, 'crate', 1), B(4094.6, -25.3, 1.2, 0.8, 'locker', 2),
  // улица: фонтан, эстрада-раковина, деревья, скамьи, киоск, будка постового, тумба, песочница
  B(4070, 0, 5, 5, 'fountain', 0.9), B(4108.8, 0, 1.6, 9, 'stage', 6), ...TREES12.map(([x, z]) => B(x, z, 1.1, 1.1, 'tree', 5)), ...BENCHES12.map(([x, z, r]) => B(x, z, Math.abs(Math.sin(r)) > 0.5 ? 0.7 : 2, Math.abs(Math.sin(r)) > 0.5 ? 2 : 0.7, 'bench2', 0.5)),
  B(4052, 0, 1.5, 1.5, 'booth', 0.5), B(4036.4, 4.6, 1, 1, 'tumba', 2.6), B(4070, 7.2, 0.5, 0.5, 'camera', 3.4), B(4101, 9.6, 3, 3, 'sand', 0.35), B(4101, -9.6, 2.6, 0.5, 'bars', 2.2),
  // дом Репиных: кровать, вторая кровать, стол, шкаф, плита
  B(4033.2, -19.4, 1.1, 2.2, 'bed', 0.6), B(4036, -20.8, 2, 1, 'bed', 0.6), B(4041.6, -16, 1.4, 1.4, 'desk', 0.76), B(4043, -20, 1, 2, 'locker', 2.1), B(4033, -14.6, 1, 1.2, 'stove', 0.9),
  // лавка: прилавок, полки с пустыми коробками
  B(4050, -17.6, 6, 0.9, 'counter', 1.05), B(4050, -21.2, 9, 0.8, 'goods', 2.4), B(4045, -16, 0.8, 4, 'goods', 2.4),
  // школа: доска, стол, шесть парт
  B(4064, -21.6, 5, 0.3, 'board', 2.6), B(4060, -20, 1.8, 0.8, 'desk', 0.78), ...[4060, 4064, 4068].flatMap(x => [-18, -15.6].map(z => B(x, z, 1.3, 0.7, 'pupil', 0.66))), B(4071.2, -18, 0.8, 4, 'shelf', 2),
  // дом № 9: пусто, подпорки декорации и тайник
  ...[4075, 4081].map(x => B(x, -14.4, 0.4, 2, 'prop9', 3)), B(4082.8, -20.8, 1.4, 1, 'crate', 0.9),
  // лифтовая: кабина и пульт
  B(4086, -21, 2, 0.8, 'console', 1.1), B(4095, -18, 0.8, 2, 'server', 2.2),
  // молочный бар: стойка, автомат, столики
  B(4040, 18.6, 9, 0.9, 'counter', 1.05), B(4040, 21.4, 10, 0.7, 'barback', 2.4), B(4034.4, 15.4, 1.2, 1.2, 'round', 0.76), B(4045.6, 15.4, 1.2, 1.2, 'round', 0.76), B(4047, 20, 0.9, 1.4, 'milk', 2),
  // клиника: кресло снятия лент, пульт, койки, шкаф
  B(4055, 18.6, 1.4, 2, 'chair12', 1.4), B(4058.6, 20.8, 2.4, 0.8, 'console', 1.2), B(4049.6, 16.4, 1, 2.2, 'bed', 0.6), B(4049.6, 20, 1, 2.2, 'bed', 0.6), B(4061, 16, 0.9, 1.6, 'locker', 2.1),
  // квартира Ветошкина: пианино, ноты, тахта
  B(4068, 21.2, 1.7, 0.8, 'piano', 1.25), B(4063.2, 18.6, 1, 2.2, 'bed', 0.6), B(4072.8, 17, 0.8, 2.4, 'shelf', 2.2), B(4071.4, 20.8, 1.2, 1, 'desk', 0.76),
  // почта: стойка, ячейки
  B(4080, 18, 5, 0.9, 'counter', 1.05), B(4080, 21.4, 8, 0.6, 'pigeon', 2.4), B(4085, 15.4, 0.9, 0.9, 'mailbox', 1.3),
  // лаборатория: образцовая комната за стеклом
  B(4132, -6.4, 7, 0.16, 'glass12', 2.6), B(4128.6, -10.6, 1, 2, 'bed', 0.6), B(4134.6, -10.8, 1.4, 1, 'desk', 0.76), B(4127.4, -4, 1, 1.8, 'console', 1.1),
  // архив: стеллажи с лентами, терминал, сейф
  ...[4140.4, 4143, 4145.6].map(x => B(x, -8.6, 0.9, 5, 'tapes', 2.6)), B(4149, -5, 0.9, 1.4, 'terminal', 1.3), B(4149, -11, 1, 1, 'safe', 1.3),
  // комната № 0: станок-колыбель, верстак, дыра в стене за шкафом
  B(4155, -10.6, 1.4, 1.2, 'cradle', 2.4), B(4159.2, -6, 0.8, 2.4, 'desk', 0.85), B(4151.2, -8, 0.8, 1.6, 'locker', 2),
  // ателье: три верстака с копиями, полки деталей, терминал
  ...[4129, 4133.4, 4137.8].map(x => B(x, 8, 1.2, 2.4, 'slab12', 0.9)), B(4134, 12.4, 12, 0.7, 'parts', 2.4), B(4141, 5.6, 0.9, 1.4, 'terminal', 1.3),
  // комната отдыха: диван, стол, холодильник, шкафчики
  B(4147, 12, 3, 1, 'sofa', 0.8), B(4147, 9.6, 1.6, 0.9, 'desk', 0.5), B(4151.2, 5.4, 0.8, 1, 'fridge', 1.9), B(4143, 8, 0.8, 3, 'locker', 2),
  // экзаменационная: кафедра с глазом
  B(4164.6, -2.2, 1.6, 0.8, 'eye', 2.2),
  // тамбур, камера Веры, садовая
  B(4183, -3.2, 0.8, 0.8, 'tub', 1.2), B(4183, 3.2, 0.8, 0.8, 'tub', 1.2),
  B(4174, -14.4, 1, 2.2, 'bed', 0.6), B(4181.4, -14.6, 2.6, 1, 'desk', 0.8), B(4182.8, -8, 0.8, 1.2, 'fan', 1.8),
  B(4173.2, 10, 0.9, 5, 'tools', 2.2), B(4181, 12.8, 3, 1, 'desk', 0.85), B(4183, 7, 0.9, 1.4, 'crate', 0.9),
  // Сад: ядро, грядки, узлы, пульт
  B(4199, 0, 4.4, 4.4, 'core', 6), ...BEDS12.map(([x, z, w, d]) => B(x, z, w, d, 'grave', 0.45)), ...Object.values(V12.nodes).map(([x, z]) => B(x + (x < 4199 ? -1.3 : 1.3), z, 1.4, 1.8, 'node', 3)), B(4186.4, 5.6, 0.9, 2, 'console', 1.1), B(4194.2, 0, 0.5, 1.2, 'stand', 1.1),
];
export const V12_BOXES: Box[] = [...wallsOf(ROOMS12), ...FURN, ...[-1, 1].map(s => B(4175, s * 3.35, 2.6, 0.5, 'bench2', 0.5))];   // и скамьи тамбура Сада
/** Двери, которые открывает ход дела: стоят в мире, пока флага нет */
export const GATES12: { flag: string; box: Box; name: string }[] = [
  { flag: 'v12_linen', box: B(4022, -8, 1.4, 0.36, 'door', 4), name: 'Бельевая' },
  { flag: 'v12_repin_back', box: B(4038, -22, 1.4, 0.36, 'door', 4), name: 'Задняя дверь Репиных' },
  { flag: 'm13_lift', box: B(4090, -13, 2, 0.36, 'door', 5), name: 'Лифтовая' },
  { flag: 'm13_cell', box: B(4178, -4, 1.6, 0.36, 'door', 5), name: 'Камера' },
  { flag: 'm13_vera', box: B(4184, 0, 0.36, 3, 'door', 6), name: 'Сад' },
];
const room = (id: string) => ROOMS12.find(r => r.id === id)!;
/** Помещения для путей: как войти и через какое помещение */
const G = (id: string, door: P2, out: P2, inn?: string) => { const r = room(id); return { id: `v12_${id}`, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, door, out, ...(inn ? { in: `v12_${inn}` } : {}) }; };
export const V12_REGIONS: { id: string; x0: number; x1: number; z0: number; z1: number; door?: P2; out?: P2; in?: string }[] = [
  G('recept', [4030, 0], [1, 0]), G('lock', [4014, 0], [1, 0], 'recept'), G('linen', [4022, -8], [0, 1], 'recept'), G('back', [4090, -22], [0, 1], 'lift'),
  ...(['repin', 'shop', 'school', 'lift'] as const).map(id => { const d = DOORS12.find(q => q[1] === -13 && q[0] > room(id).x0 && q[0] < room(id).x1)!; return G(id, [d[0], -13], [0, 1]); }),
  ...(['bar', 'clinic', 'piano', 'post'] as const).map(id => { const d = DOORS12.find(q => q[1] === 13 && q[0] > room(id).x0 && q[0] < room(id).x1)!; return G(id, [d[0], 13], [0, -1]); }),
  G('flat', [4078, -22], [0, -1], 'back'),
  G('lift2', [4126, 0], [1, 0]), G('exam', [4160, 0], [-1, 0]), G('model', [4132, -2], [0, 1]), G('arch', [4144, -2], [0, 1]), G('zero', [4155, -2], [0, 1]), G('atelier', [4134, 2], [0, -1]), G('staff', [4147, 2], [0, -1]),
  G('hall3', [4184, 0], [1, 0]), G('vera', [4178, -4], [0, 1], 'hall3'), G('shed', [4178, 4], [0, -1], 'hall3'),
];

// ——— точки E ———
const ST = [S.hub], P = (id: string, name: string, x: number, z: number, r = 1.6, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const TAGS12: { x: number; z: number; name: string; line: string }[] = [
  { x: 4031.2, z: -23.4, name: 'Репина Анна', line: '2068–2091. Первая. Любила, когда хлопает дверь' },
  { x: 4061.4, z: -23.4, name: 'Незабудов Виктор', line: '2251–2286. Храпел. Жене не сообщать' },
  { x: 4079, z: -15.6, name: 'Дом № 9', line: 'Семья Лаврушиных, четверо. Отказались сдавать ленты' },
  { x: 4193, z: -6.8, name: 'Сдобный Лев', line: '2070–2133. Всем говорил «всё есть»' },
  { x: 4205, z: -6.8, name: 'Вейс Роза Марковна', line: '2098–2141. Последняя видела дождь' },
  { x: 4193, z: 6.8, name: 'Ветошкин Аполлон', line: '2101–2164. Не дописал' },
  { x: 4205, z: 6.8, name: 'Конвертова Зоя', line: '2075–2103. Письмо было ей самой' },
  { x: 4199, z: -10.4, name: 'Синицына Галочка', line: '2204–2213. Корь' },
  { x: 4199, z: 10.4, name: 'Лужин Петя', line: '2204–2213. Корь' },
  { x: 4207.8, z: -4, name: 'Зебров Егор', line: '2088–2150. Ни одной аварии' },
  { x: 4207.8, z: 4, name: 'Грядкин Семён', line: '2080–2139. Копать просил самому' },
  { x: 4181.8, z: 11.6, name: 'Без имени', line: '2277. Прожила два часа. Опекун назвал её Весной' },
];
export const V12_INTERACT: Interactable[] = [
  // снаружи
  P('m13_pad', 'Кодовая плита: шесть кассет', ...V12.pad, 1.8, 3, { gone: 'm13_door' }), P('v12_enter', 'Убежище 12: войти', 1244, -167.6, 2.4, 0.6, { needs: 'm13_door' }),
  // ярус 1
  P('v12_exit', 'Гермодверь: наружу', 4003.6, 0, 1.8, 0.6), P('v12_leaflet', 'Памятка дорогого гостя', 4011, -3.6, 1.6), P('v12_guns', 'Шкаф для оружия', 4027.4, -6.6, 1.5),
  P('v12_linen_door', 'Дверь «Бельё»: замок', 4022, -6.9, 1.4, 3, { gone: 'v12_linen', skill: ['Взлом', 40], pick: true }), P('v12_faces', 'Полка с лицами', 4018.4, -15, 1.5, 0, { needs: 'v12_linen' }),
  P('v12_camera', 'Камера: улыбнуться', 4070, 5.9, 1.4, 2), P('v12_board', 'Доска объявлений Улицы', 4037.6, 4.6, 1.6),
  P('v12_marks', 'Зарубки на дверном косяке', 4039.6, -14.2, 1.3), P('v12_boxes', 'Полки: взять коробку', 4046.4, -16, 1.5), P('v12_lesson', 'Доска: «Что такое дождь»', 4064, -20.6, 1.7),
  P('v12_flat', 'Дом изнутри', 4078, -17, 1.8), P('v12_clinic', 'Кресло, где снимают ленты', 4055, 16.8, 1.6), P('v12_sheet', 'Ноты вальса', 4067, 20, 1.4),
  P('v12_letter', 'Стопка писем: взять одно', 4078, 16.8, 1.5, 0.6, { needs: 'v12_job_post', gone: 'v12_letter' }), P('v12_mailbox', 'Почтовый ящик: опустить письмо', 4084.2, 14.8, 1.4, 0.6, { needs: 'v12_letter', gone: 'v12_posted' }),
  P('v12_crate', 'Ящик «Молоко»: поднять', 4053.4, -16.2, 1.5, 1, { needs: 'v12_job_bar', gone: 'v12_crate' }), P('v12_crate_put', 'Стойка бара: поставить ящик', 4036.4, 17.4, 1.5, 1, { needs: 'v12_crate', gone: 'v12_crated' }),
  P('v12_spares', 'Чехлы на стойках', 4058.2, -24.2, 1.6), P('v12_grate', 'Решётка в лифтовую: отогнуть', 4090, -23.4, 1.5, 2.5, { gone: 'm13_lift', work: 'hands' }),
  P('v12_repin_door', 'Засов: задняя дверь Репиных', 4038, -23.4, 1.4, 1, { gone: 'v12_repin_back' }),
  P('v12_lift_door', 'Лифтовая: приложить карточку', 4091.8, -11.8, 1.6, 0.6, { gone: 'm13_lift' }),
  P('v12_down', 'Лифт: в лабораторию', 4090, -16.6, 2, 0.8), P('v12_up', 'Лифт: на Улицу', 4121.6, 0, 1.6, 0.8),
  // ярус 2
  P('m13_f_model', 'Стекло образцовой комнаты', 4132, -5, 1.8), P('m13_f_log', 'Журнал «Потерь: 0»', 4139, -4, 1.5, 1), P('m13_f_tapes', 'Ленты привычек', 4144.3, -5.2, 1.5, 1), P('v12_page', 'Лента «Ветошкин А. П.», футляр с нотами', 4141.7, -10.4, 1.3, 1, { needs: 'v12_tact', gone: 'v12_page' }),
  P('m13_f_zero', 'Комната № 0: колыбель', 4155, -9, 1.6, 1), P('m13_f_atelier', 'Верстак: незаконченный', 4133.4, 6.2, 1.6, 1), P('v12_staff', 'Надпись на холодильнике', 4150.2, 5.4, 1.3),
  P('m13_exam', 'Глаз Опекуна: экзамен', 4163.6, -1.2, 1.7, 0, { npc: 'm13_exam', gone: 'm13_exam' }), P('v12_down3', 'Лифт: в Сад', 4165.4, 1.4, 1.5, 0.8, { needs: 'm13_exam' }), P('v12_up2', 'Лифт: в лабораторию', 4173.4, 1.6, 1.6, 0.8),
  // ярус 3
  P('m13_cell', 'Замок камеры: шестнадцать ламп', 4179.8, -2.9, 1.4, 3, { gone: 'm13_cell' }), P('v12_lamps', 'Шестнадцать ламп', 4178, -10, 1.8, 0, { needs: 'm13_cell' }), P('v12_fan', 'Перепаянный вентилятор', 4181.8, -8, 1.3, 0, { needs: 'm13_cell' }),
  P('m13_talk_core', 'Опекун', 4188.6, 0, 2.2, 0, { npc: 'm13_guardian', needs: 'm13_vera', gone: 'm13_nodes' }),
  ...(Object.entries(V12.nodes) as [Node12, P2][]).map(([k, [x, z]]) => P(`m13_node_${k}`, 'Рубильник узла', x, z, 1.5, 0, { needs: 'm13_nodes', gone: `m13_off_${k}` })),
  P('m13_reg', 'Стойка: держать Регулятор', 4193, 0, 1.5, 0.6, { needs: 'm13_open', gone: 'm13_core', work: 'hands' }), P('m13_take', 'Ядро «Сад»: вынуть', 4199, 3, 1.6, 3, { needs: 'm13_open', gone: 'm13_core', work: 'hands' }),
  P('m13_decide', 'Пульт: решить, что будет с Опекуном', 4187.4, 5.6, 1.8, 0, { npc: 'm13_decide', needs: 'm13_core', gone: 'm13_done' }),
  ...TAGS12.map((t, i) => P(`v12_tag${i}`, `Бирка: ${t.name}`, t.x, t.z, 1.2, 0.6, { gone: `v12_tag${i}` })),
  // тайники
  P('vault_12_c_lock', 'Шкафчик для пыльной одежды', 4012.6, 3, 1.3), P('vault_12_c_repin', 'Шкаф Филиппа', 4041.9, -20, 1.3), P('vault_12_c_flat', 'Ящик за декорацией', 4082.8, -19.7, 1.4), P('vault_12_c_clinic', 'Аптечный шкаф', 4060, 16, 1.3),
  P('vault_12_c_back', 'Шкаф монтёра', 4094.6, -24.3, 1.3), P('vault_12_c_atelier', 'Полки ателье', 4130, 11.4, 1.5), P('vault_12_c_staff', 'Шкафчики персонала', 4144, 8, 1.4), P('vault_12_c_zero', 'Шкаф комнаты № 0', 4152.2, -8, 1.3), P('vault_12_c_shed', 'Ящик садовника', 4182, 7, 1.4),
  P('vault_12_t_arch', 'Терминал архива', 4148, -5, 1.4), P('vault_12_t_atelier', 'Терминал ателье', 4140, 5.6, 1.4), P('vault_12_s_arch', 'Сейф смотрителя', 4148, -11, 1.4),
];
export const V12_LINKS: Record<string, { container?: string; terminal?: string; safe?: string }> = {
  vault_12_c_lock: { container: 'c12_lock' }, vault_12_c_repin: { container: 'c12_repin' }, vault_12_c_flat: { container: 'c12_flat' }, vault_12_c_clinic: { container: 'c12_clinic' }, vault_12_c_back: { container: 'c12_back' },
  vault_12_c_atelier: { container: 'c12_atelier' }, vault_12_c_staff: { container: 'c12_staff' }, vault_12_c_zero: { container: 'c12_zero' }, vault_12_c_shed: { container: 'c12_shed' },
  vault_12_t_arch: { terminal: 'term_12_arch' }, vault_12_t_atelier: { terminal: 'term_12_atelier' }, vault_12_s_arch: { safe: 'safe_12_arch' },
};
export const v12At = (target: string): P2 | null => {
  const e = Object.entries(V12_LINKS).find(([, l]) => l.container === target || l.terminal === target || l.safe === target); if (!e) return null;
  const p = V12_INTERACT.find(i => i.id === e[0])!; return [p.x, p.z];
};

// ——— жители ———
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;
/** Комбинезон Убежища 12 — кремовый с жёлтой каймой, чистый у всех, кроме живых */
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit: '#d9ccae', trim: '#e8b83a', dirt: 0, mood: 'smile', build: 0.4, ...o });
export interface Dweller12 { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk?: boolean; show?: string; gone?: string; sit?: number; idle?: string; /** копия: замирает, если Опекуна отключили */ copy?: boolean }
const D = (id: string, name: string, x: number, z: number, yaw: number, look: NpcLook, o: Partial<Dweller12> = {}): Dweller12 => ({ id: `v12_${id}`, name, x, z, yaw, look, talk: true, ...o });
const PHILIP = L('m', 1, 'Hair_SimpleParted', '#d8d4cc', { beard: true, build: 0.35, height: 0.96, dirt: 0.2 }), TOSYA = L('f', 0, 'Hair_Long', '#a8683a', { height: 0.72, build: 0.12, dirt: 0.3 }), LIDIA = L('f', 1, 'Hair_Long', '#7a4a2a', { build: 0.5, suit: '#e7d9c0', trim: '#b8644e' });
export const VERA_LOOK: NpcLook = { sex: 'f', skin: 1, hair: 'Hair_SimpleParted', hairColor: '#6a4a34', suit: '#2F5DA8', trim: '#E8B83A', dirt: 0.35, mood: 'calm', build: 0.3 };
const LIVING: Dweller12[] = [
  D('philip', 'Филипп Репин', 4040.4, -17.2, 0, PHILIP, { gone: 'v12_left' }), D('tosya', 'Тося Репина, 9 лет', 4100.6, 6.8, N, TOSYA, { gone: 'v12_left' }), D('lidia', 'Лидия Незабудова', 4040, 20, N, LIDIA, { gone: 'v12_left' }),
];
const COPIES: Dweller12[] = [
  D('victor', 'Виктор Незабудов', 4043.4, 20, N, L('m', 1, 'Hair_SimpleParted', '#3a2a1e', { build: 0.6 })),
  D('leva', 'Лёва Сдобный, лавка', 4050, -19.2, 0, L('m', 0, 'Hair_Buzzed', '#8a5a2a', { build: 0.85, suit: '#e6ece6', trim: '#d9381e' })),
  D('roza', 'Роза Марковна, учительница', 4064, -20.4, 0, L('f', 1, 'Hair_SimpleParted', '#c8c4bc', { mood: 'calm', suit: '#3E4F66', trim: '#d9ccae', build: 0.35 })),
  D('zebrov', 'Постовой Егор Зебров', 4052, 1.4, 0, L('m', 2, 'Hair_Buzzed', '#1e1a18', { mood: 'stern', suit: '#3E4F66', trim: '#e6ece6', build: 0.65, height: 1.03 })),
  D('vetoshkin', 'Аполлон Ветошкин, дирижёр', 4068, 19.6, N, L('m', 0, 'Hair_Long', '#d8d4cc', { mood: 'calm', suit: '#23282c', trim: '#d9ccae', build: 0.2, height: 1.04 })),
  D('zoya', 'Зоя Конвертова, почта', 4080, 19.4, N, L('f', 2, 'Hair_Long', '#2a1a12', { suit: '#5E8C86', trim: '#d9ccae', build: 0.3 })),
  D('galochka', 'Галочка Синицына, 9 лет', 4102.8, 7.4, W, L('f', 0, 'Hair_Long', '#d8b070', { height: 0.72, build: 0.12 })), D('petya', 'Петя Лужин, 9 лет', 4101, -8.2, 0, L('m', 1, 'Hair_SimpleParted', '#8a5a2a', { height: 0.73, build: 0.14 })),
  D('gryadkin', 'Семён Грядкин, садовник', 4180.6, 10.6, W, L('m', 2, 'Hair_Buzzed', '#b8b0a4', { mood: 'calm', beard: true, build: 0.6, suit: '#465A32', trim: '#7E6748', dirt: 0.4 })),
  D('sister', 'Сестра Забота', 4024.6, 6, N, L('f', 0, 'Hair_SimpleParted', '#e8dcc0', { suit: '#e6ece6', trim: '#d9381e', build: 0.35 })),
  // без имени и дела: пары на скамьях и прохожие
  ...([['Супруги Ладушкины: он', 4062.1, -4.6, 0, 'm', '#5a4a3a', 0.5], ['Супруги Ладушкины: она', 4063.2, -4.6, 0, 'f', '#8a6a4a', 0.5], ['Дядя Коля с газетой', 4077.4, 5.2, N, 'm', '#a89a8a', 0.5], ['Гуляющая Нина', 4084, -4, W, 'f', '#4a3a2a', 0], ['Гуляющий Борис', 4058, 4, E, 'm', '#2a2420', 0]] as [string, number, number, number, 'm' | 'f', string, number][])
    .map(([name, x, z, yaw, sex, hair, sit], i) => D(`res${i}`, name, x, z, yaw, L(sex, i % 4, sex === 'f' ? 'Hair_Long' : 'Hair_Buzzed', hair, { build: 0.3 + (i % 3) * 0.15 }), { talk: false, ...(sit ? { sit, idle: 'sit' } : {}) })),
];
/** Опекуна отключили — копии стоят там, где их застало */
const FROZEN: Dweller12[] = COPIES.map((d, i) => ({ ...d, id: `${d.id}_off`, x: d.sit ? d.x : d.x + (i % 3 - 1) * 0.3, talk: false, show: 'm13_off', idle: d.idle ?? 'frozen' }));
export const V12_DWELLERS: Dweller12[] = [
  ...LIVING, ...COPIES.map(d => ({ ...d, copy: true, gone: 'm13_off' })), ...FROZEN,
  D('vera', 'Вера Сомова', 4177.6, -12.4, 0, VERA_LOOK, { show: 'm13_door', gone: 'm13_vera' }), D('vera_core', 'Вера Сомова', 4186, 3.4, E, VERA_LOOK, { show: 'm13_vera', gone: 'm13_done' }),
  // после развязки «Отключить» живые уходят в Ржавый Брод
  D('philip_ford', 'Филипп Репин', 505.6, -257.4, 0, { ...PHILIP, dirt: 0.5 }, { show: 'v12_ford' }), D('tosya_ford', 'Тося Репина', 507, -256.2, 0, { ...TOSYA, dirt: 0.6 }, { show: 'v12_ford' }), D('lidia_ford', 'Лидия Незабудова', 508.4, -257.6, 0, { ...LIDIA, mood: 'calm', dirt: 0.4 }, { show: 'v12_ford' }),
];
type Slot = { from: string; to: string; x: number; z: number; yaw: number };
const at = (from: string, to: string, x: number, z: number, yaw: number): Slot => ({ from, to, x, z, yaw });
/** Зарядка вокруг фонтана, обед в баре, вальс у эстрады, ночью — дома, лицом к стене */
const RING = (i: number, n: number): P2 => { const a = i / n * Math.PI * 2 + 0.3; return [4070 + Math.sin(a) * 4.6, Math.cos(a) * 4.6]; };
const DAY: Record<string, { night: [number, number, number]; lunch?: P2; free?: boolean }> = {
  victor: { night: [4045.4, 20.6, 0], free: true }, leva: { night: [4048, -20.2, N], lunch: [4037, 16.6] }, roza: { night: [4062, -20.6, N], lunch: [4039, 16.6] }, zebrov: { night: [4057, 14.4, N], lunch: [4041, 16.6] }, vetoshkin: { night: [4066, 21.2, 0], lunch: [4043, 16.6] }, zoya: { night: [4082.4, 20.4, 0], lunch: [4045.4, 17] },
  galochka: { night: [4067, -14.2, 0] }, petya: { night: [4069, -14.2, 0] }, res3: { night: [4058, 14.4, N] }, res4: { night: [4059, 14.4, N] },
};
export const V12_SCHEDULES: Record<string, Slot[]> = {
  ...Object.fromEntries(Object.entries(DAY).map(([id, d], i, a): [string, Slot[]] => {
    const [x, z] = RING(i, a.length), yaw = Math.atan2(4070 - x, -z), k = i - (a.length - 1) / 2;
    return [`v12_${id}`, [
      at('22:00', '06:45', ...d.night), at('06:45', '07:30', x, z, yaw), ...(d.lunch ? [at('13:00', '14:00', ...d.lunch, 0)] : []),
      ...(id === 'vetoshkin' ? [at('18:45', '20:00', 4106.4, 0, W)] : d.free ? [] : [at('18:45', '20:00', 4101.6 - Math.abs(k) * 0.3, k * 1.3, E)]),
      ...(id === 'galochka' ? [at('09:00', '13:00', 4064, -14.9, N)] : id === 'petya' ? [at('09:00', '13:00', 4068, -14.9, N)] : []),
    ]];
  })),
  v12_tosya: [at('21:30', '07:30', 4035.2, -18.8, E), at('09:00', '13:00', 4060, -14.9, N)], v12_philip: [at('06:45', '07:30', 4064.4, 1.6, E), at('18:45', '20:00', 4097.4, 8, E)],
};
