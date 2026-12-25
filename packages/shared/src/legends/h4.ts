// Ограбление H4 «Хранилище Смотрителей»: под лабораторией Убежища 12, после финала. Четыре комнаты из шести видов, зал Казначея, правила недели, таблица времени.
// Всё, что меняется, считается из номера недели (seed): сервер и клиент получают одно и то же. Ход — apps/server/src/legends/H4.ts, вид — apps/client/src/Keep12.tsx.
// Документ — docs/missions/h4-vault-12-vault.md. Из world.ts и mission.ts — только типы: они импортируют нас.
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, Interactable } from '../mission.ts';
import { S } from '../stages.ts';
import { MARTA } from './h1.ts';

type P2 = [number, number]; type F = Record<string, unknown>;
export type Kind4 = 'guard' | 'keys' | 'floor' | 'steam' | 'lock' | 'files';
export const KINDS4: Kind4[] = ['guard', 'keys', 'floor', 'steam', 'lock', 'files'];
export const KIND_NAME: Record<Kind4, string> = { guard: 'Пост охраны', keys: 'Релейная', floor: 'Пол под током', steam: 'Котельная', lock: 'Шлюз учёта', files: 'Личные дела' };
export type Mod4 = 'noammo' | 'storm' | 'double' | 'melee';
export const MODS4: Record<Mod4, [string, string]> = {
  noammo: ['Пустые ящики', 'патронов и стимуляторов на складе у входа нет'], storm: ['Радиобуря внутри', 'облучение копится всё время, пока вы внизу'],
  double: ['Двойная охрана', 'сторожей в каждой комнате вдвое больше'], melee: ['Только рукопашка', 'стволы внизу не достать, сторожа тоже без них'],
};
/** Где что: приёмная, четыре комнаты по 24 м, зал Казначея */
export const KEEP = { x0: 4900, hall: 4912, rooms: 4, len: 24, core: 5008, x1: 5036, hz: 6, rz: 10, cz: 14, hh: 4, rh: 5, ch: 9, down: [4903, 0] as P2, out: [4902, 2.6] as P2, box: [4906, -5] as P2, board: [4906, 5.6] as P2, vault: [5033.6, 0] as P2, boss: [5022, 0] as P2 };
export const LAB4 = { door: [4151.6, 9.4] as P2, stand: [4149.8, 9.4] as P2, back: [4148.6, 9.4] as P2 };
export const in18 = (x: number) => x >= 4892 && x < 5050;
export const ceil18 = (x: number) => x < KEEP.hall ? KEEP.hh : x < KEEP.core ? KEEP.rh : KEEP.ch;
/** Начало комнаты i по x */
export const roomX = (i: number) => KEEP.hall + i * KEEP.len;
/** В какой комнате точка: −1 — приёмная, 0…3 — комнаты, 4 — зал */
export const part4 = (x: number) => x < KEEP.hall ? -1 : x >= KEEP.core ? 4 : Math.floor((x - KEEP.hall) / KEEP.len);

// ——— неделя: что внизу ———
const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffle = <T>(l: T[], r: () => number) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Неделя по часам сервера: новая — в понедельник */
export const weekOf = (ms: number) => Math.floor((ms / 86400000 + 3) / 7);
export interface Layout4 { week: number; rooms: Kind4[]; mods: Mod4[]; /** порядок реле */ order: number[]; /** чьё дело нужно */ file: number; /** зеркально по z */ flip: boolean[] }
const cache = new Map<number, Layout4>();
export function layout4(week: number): Layout4 {
  const was = cache.get(week); if (was) return was; const r = rnd(week + 12), rooms = shuffle(KINDS4, r).slice(0, KEEP.rooms), mods = shuffle(Object.keys(MODS4) as Mod4[], r).slice(0, 2);
  const l = { week, rooms, mods, order: shuffle([0, 1, 2, 3], r), file: Math.floor(r() * FILES4.length), flip: rooms.map(() => r() < 0.5) }; cache.set(week, l); return l;
}
/** Личные дела: по чему узнать и чьё имя на ящике. Приметы есть у каждого, нужное дело названо приметой */
export const FILES4 = [
  { name: 'Смотритель Бережной', clue: 'тот, кто каждое утро сам протирал часы' }, { name: 'Смотритель Крупа', clue: 'та, что считала ложки после обеда и записывала фамилии' }, { name: 'Смотритель Ладный', clue: 'тот, кто запретил сквозняки приказом' },
  { name: 'Смотритель Полынцева', clue: 'та, что держала в сейфе не печать, а варенье' }, { name: 'Смотритель Гудок', clue: 'тот, кто объявлял отбой собственным голосом, по нотам' }, { name: 'Смотритель Нулин', clue: 'тот, кто вышел за дверь и попросил не ждать' },
];
/** Что известно о каждом: читают на табличках ящиков */
export const FILE_NOTE = ['«Часы — лицо убежища. Вытирать ежедневно, лично»', '«Ложек сорок одна. Утром было сорок две. Фамилии на обороте»', '«Приказ № 6: сквозняк считать посторонним»', '«Опись сейфа: вишнёвое, три банки. Печать — в шкафу»', '«Отбой в ля миноре. Соседи довольны, кто спит»', '«Пост сдал сам себе. Дверь за собой закрыл»'];

// ——— комнаты: коробки, точки, сторожа. Координаты местные: x от начала комнаты 0…24, z −10…10 ———
type Loc = [number, number, number, number, number];
/** Обстановка вида: рисует Keep12.tsx из этого же списка */
export const FURN4: Record<Kind4, Loc[]> = {
  guard: [[6, -3.4, 1.6, 1.1, 1.05], [6.4, 4.2, 1.6, 1.1, 1.05], [11.4, 0, 1.1, 1.6, 1.05], [16, -5.4, 1.6, 1.1, 1.05], [16.4, 5, 1.6, 1.1, 1.05], [11.6, -8.4, 0.9, 2, 1.9], [11.6, 8.4, 0.9, 2, 1.9]],
  keys: [[5, -8.6, 1.2, 0.7, 1.3], [5, 8.6, 1.2, 0.7, 1.3], [19, -8.6, 1.2, 0.7, 1.3], [19, 8.6, 1.2, 0.7, 1.3], [12, -4.4, 1.1, 3, 2.2], [12, 4.4, 1.1, 3, 2.2]],
  floor: [[2.6, -7.4, 1.6, 1.1, 1.05], [21.6, 6.2, 0.9, 1.4, 1.3]],
  steam: [[7, -7.6, 3.2, 3.2, 3], [16, 7.6, 3.2, 3.2, 3], [17, -7.6, 3.2, 3.2, 3], [7.4, 7.8, 1.6, 1.1, 1.05]],
  lock: [[4.4, -4, 1.6, 1.1, 1.05], [4.4, 4, 1.6, 1.1, 1.05], [12, -7.4, 1.1, 1.6, 1.05], [12, 7.4, 1.1, 1.6, 1.05], [21.8, -4.6, 0.8, 1.6, 1.4]],
  files: [[7, -8.9, 1.4, 0.8, 1.5], [12, -8.9, 1.4, 0.8, 1.5], [17, -8.9, 1.4, 0.8, 1.5], [7, 8.9, 1.4, 0.8, 1.5], [12, 8.9, 1.4, 0.8, 1.5], [17, 8.9, 1.4, 0.8, 1.5], [4, 0, 1.1, 1.8, 0.95]],
};
/** Полосы пола под током: местные x, ширина 2; горят по очереди */
export const STRIPS4 = [6, 9, 12, 15, 18], STRIP4 = { w: 2.2, cycle: 4.8, on: 2.5, shift: 1.5, hurt: 14 };
export const stripOn = (i: number, t: number) => (t + i * STRIP4.shift) % STRIP4.cycle < STRIP4.on;
const VALVES: P2[] = [[9.2, -7.6], [13.8, 7.6], [14.8, -7.6]], LEVERS: P2[] = [[5, -7.6], [5, 7.6], [19, -7.6], [19, 7.6]], CABS: P2[] = [[7, -7.9], [12, -7.9], [17, -7.9], [7, 7.9], [12, 7.9], [17, 7.9]];
/** Точка комнаты в мире */
export const at4 = (l: Layout4, i: number, [x, z]: P2): P2 => [roomX(i) + x, l.flip[i] ? -z : z];
const B = (x: number, z: number, w: number, d: number, h: number, o: Partial<Box> = {}): Box => ({ x, z, w, d, h, kind: 'prop' as BoxKind, ...o });
const K = KEEP, T = 0.5, wx = (z: number, a: number, b: number, h: number) => B((a + b) / 2, z, b - a, T, h), gap = (x: number, z: number, h: number) => [B(x, -(z + 1.6) / 2, T, z - 1.6, h), B(x, (z + 1.6) / 2, T, z - 1.6, h)];
/** Зал Казначея: колонны и укрытия */
export const CORE_PILLARS: P2[] = [[5014.5, -7], [5014.5, 7], [5028.5, -7], [5028.5, 7]], CORE_CRATES: Loc[] = [[5012.4, -3.2, 1.1, 1.6, 1.05], [5012.4, 3.2, 1.1, 1.6, 1.05], [5021, -9.4, 1.6, 1.1, 1.05], [5021, 9.4, 1.6, 1.1, 1.05]];
export const CORE_SW: P2[] = [[5021, -12.9], [5021, 12.9]];
export const H4_BOXES: Box[] = [
  B(K.x0, 0, T, K.hz * 2, K.hh), wx(-K.hz, K.x0, K.hall, K.hh), wx(K.hz, K.x0, K.hall, K.hh), ...gap(K.hall, K.rz, K.rh),
  ...[0, 1, 2, 3].flatMap(i => [wx(-K.rz, roomX(i), roomX(i + 1), K.rh), wx(K.rz, roomX(i), roomX(i + 1), K.rh), ...(i < 3 ? gap(roomX(i + 1), K.rz, K.rh) : gap(K.core, K.cz, K.ch))]),
  wx(-K.cz, K.core, K.x1, K.ch), wx(K.cz, K.core, K.x1, K.ch), B(5031, -8, T, 12, K.ch), B(5031, 8, T, 12, K.ch), B(K.x1, 0, T, K.cz * 2, K.ch),
  ...CORE_PILLARS.map(([x, z]) => B(x, z, 1.2, 1.2, K.ch)), ...CORE_CRATES.map(([x, z, w, d, h]) => B(x, z, w, d, h)), ...CORE_SW.map(([x, z]) => B(x, z + Math.sign(z) * 0.55, 1.1, 0.4, 1.9)),
  B(K.box[0], -5.45, 1.6, 0.6, 1.9), B(5034.8, 0, 1.2, 2.6, 1.5),
];
/** Двери: h4_d0…h4_d4 — из приёмной и из каждой комнаты дальше, h4_d5 — решётка хранилища */
const DOORS: Box[] = [0, 1, 2, 3, 4].map(i => B(roomX(i), 0, 0.4, 3.2, 3)).concat(B(5031, 0, 0.4, 4, 3.4));
export const DOORS4 = 6, doorShut = (f: F, i: number) => !f[`h4_d${i}`];
/** Всё подвижное: обстановка недели и закрытые двери */
export const boxes4 = (week: number, f: F): Box[] => { const l = layout4(week); return [...l.rooms.flatMap((k, i) => FURN4[k].map(([x, z, w, d, h]) => { const [X, Z] = at4(l, i, [x, z]); return B(X, Z, w, d, h); })), ...DOORS.filter((_, i) => doorShut(f, i))]; };
export const H4_REGIONS = [0, 1, 2, 3, 4].map(i => ({ id: `h4_r${i}`, x0: roomX(i), x1: i < 4 ? roomX(i + 1) : K.x1, z0: i < 4 ? -K.rz : -K.cz, z1: i < 4 ? K.rz : K.cz, door: [roomX(i), 0] as P2, out: [-1, 0] as P2, ...(i ? { in: `h4_r${i - 1}` } : {}) }));

export const DUTY4 = { core: 0.33, lockT: 48, steamT: 75, solo: 1500 };
/** Награда каждому: первый проход недели, за время, за то, что никто не упал; повтор на той же неделе */
export const PAY4 = { base: 15000, gold: [8 * 60, 10000] as P2, silver: [12 * 60, 5000] as P2, clean: 5000, again: 1000 };
export const pay4 = (sec: number, fell: boolean, again: boolean) => again ? PAY4.again : PAY4.base + (sec <= PAY4.gold[0] ? PAY4.gold[1] : sec <= PAY4.silver[0] ? PAY4.silver[1] : 0) + (fell ? 0 : PAY4.clean);
/** Таблица: «секунды|имена|неделя;…», лучшие восемь */
export interface Best4 { sec: number; who: string; week: number }
export const readBest = (s: unknown): Best4[] => String(s ?? '').split(';').filter(Boolean).map(l => { const [sec, who, week] = l.split('|'); return { sec: +sec, who, week: +week }; }).filter(b => b.sec > 0 && b.who);
export const addBest = (s: unknown, b: Best4) => [...readBest(s), { ...b, who: b.who.replace(/[|;]/g, ' ') }].sort((a, c) => a.sec - c.sec).slice(0, 8).map(q => `${q.sec}|${q.who}|${q.week}`).join(';');
export const clock4 = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

// ——— точки. Места комнатных точек ставит place4 по неделе: у сервера и клиента одинаково ———
const ST = [S.hub], P = (id: string, name: string, [x, z]: P2, r = 1.7, hold = 0, o: Partial<Interactable> = {}): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
const FAR: P2 = [4960, 60];
export const H4_INTERACT: Interactable[] = [
  P('h4_down', 'Спуск Смотрителей: вниз', LAB4.stand, 1.8, 1.5, { needs: 'h4_met' }), P('h4_table', 'Таблица обходов', [4144.6, 3], 1.7, 0, { npc: 'h4_table', needs: 'h4_met' }),
  P('h4_up', 'Подъёмник: в лабораторию', K.out, 1.7, 1.2), P('h4_rules', 'Доска правил', K.board, 1.8, 0, { npc: 'h4_table' }), P('h4_supply', 'Шкаф обходчика: патроны и стимуляторы', K.box, 1.7, 1.2, { gone: 'h4_supplied' }),
  P('h4_start', 'Рубильник обхода: начать', [K.hall - 1.2, 2.6], 1.5, 1, { gone: 'h4_go' }),
  ...[0, 1, 2, 3].map(i => P(`h4_key${i}`, 'Реле: перекинуть', FAR, 1.6, 0.4, { needs: 'h4_keys', gone: 'h4_keysok' })), ...[0, 1, 2].map(i => P(`h4_valve${i}`, 'Вентиль: закрыть', FAR, 1.6, 4, { needs: 'h4_steam', gone: `h4_v${i}`, work: 'hands' })),
  ...FILES4.map((q, i) => P(`h4_file${i}`, `Ящик: ${q.name}`, FAR, 1.6, 0.8, { needs: 'h4_files', gone: 'h4_fileok' })), P('h4_term', 'Картотека: чьё дело нужно', FAR, 1.8, 0, { npc: 'h4_term', needs: 'h4_files' }),
  P('h4_panel', 'Пульт: обесточить пол', FAR, 1.6, 2, { needs: 'h4_floor', gone: 'h4_floorok', work: 'hands' }), P('h4_count', 'Пульт учёта: запустить пересчёт', FAR, 1.6, 1.5, { needs: 'h4_lock', gone: 'h4_lockon', work: 'hands' }),
  ...[0, 1].map(i => P(`h4_sw${i}`, 'Щит обмотки: выбить предохранитель', CORE_SW[i], 1.7, 2, { needs: 'h4_shield', gone: `h4_s${i}`, work: 'hands' })), P('h4_loot', 'Сейф Смотрителей: выгрести', K.vault, 1.9, 5, { needs: 'h4_d5', gone: 'h4_won', work: 'take' }),
];
/** Расставить комнатные точки по неделе */
export function place4(week: number, list: Interactable[]) {
  const l = layout4(week), put = (id: string, i: number, p: P2) => { const it = list.find(q => q.id === id); if (it) [it.x, it.z] = i < 0 ? FAR : at4(l, i, p); }, of = (k: Kind4) => l.rooms.indexOf(k);
  LEVERS.forEach((p, j) => put(`h4_key${j}`, of('keys'), p)); VALVES.forEach((p, j) => put(`h4_valve${j}`, of('steam'), p)); CABS.forEach((p, j) => put(`h4_file${j}`, of('files'), p));
  put('h4_term', of('files'), [3.1, 0]); put('h4_panel', of('floor'), [20.7, 6.2]); put('h4_count', of('lock'), [20.9, -4.6]);
}
/** Сторожа комнаты: кто и где, до поправки на число игроков и правила недели */
export const FOES4: Record<Kind4, [string, number, number][]> = {
  guard: [['turret2', 21, -7], ['turret2', 21, 7], ['sentry', 16, 0], ['sentry', 13.5, 5]], keys: [], floor: [['drone', 21, 0]], steam: [['loader', 18, 0]], lock: [], files: [],
};
export const WAVES4: [string, string[]][] = [['Пересчёт начат. Лишних просят назваться.', ['drone', 'sentry']], ['Недостача. Повторный пересчёт.', ['drone', 'drone', 'sentry']], ['Недостача подтверждена. Виновные в комнате.', ['loader', 'sentry']]];

// ——— разговоры ———
const W = (who: string) => (text: string, options?: DlgOption[], end = 'bye', mark?: string): DlgNode => ({ who, text, ...(options ? { options } : { end }), ...(mark ? { mark } : {}) });
const M = W('Марта Копейка'), D = W('Таблица обходов'), Q = W('Картотека'), BYE: DlgOption = { text: 'Пойдём.', ok: 'bye' };
export const H4_MARTA: Record<string, DlgNode> = {
  h4_job: M('Последнее. Под Убежищем 12 касса Смотрителей: взносы за места со всех убежищ долины. Опекуна вы уже решили, а его Казначей об этом не знает. Он всё ещё считает.', [{ text: 'Почему сейчас?', ok: 'h4_why' }, { text: 'Берёмся.', ok: 'h4_take' }, { text: 'Не сейчас.', ok: 'bye' }]),
  h4_why: M('Потому что раньше туда не пускали живых. Дверь в комнате отдыха лаборатории, за холодильником. По понедельникам там всё переставляют: порядок у него такой.', [{ text: 'Берёмся.', ok: 'h4_take' }, { text: 'Не сейчас.', ok: 'bye' }]),
  h4_take: M('Моей доли не надо. Я двести лет слушаю про эту кассу от бабки, бабка от своей. Принесите мне бумажку, что она пустая.', undefined, 'h4_met'),
  h4_after: M('Пустая, говорите? А в понедельник он опять насчитает. Казначеи не банкротятся, они переставляют мебель.', [{ text: 'Что там платят за повтор?', ok: 'h4_again' }, BYE]),
  h4_again: M('Новая неделя — новая касса. На той же неделе только мелочь: он не дурак, он бухгалтер.', [BYE]),
};
export const H4_DIALOGS: Record<string, Record<string, DlgNode>> = {
  h4_table: { start: D('Расписание недели и лучшие обходы. Чернила свежие, рука железная.', [{ text: 'Как считают награду?', ok: 'pay' }, { text: 'Что за правила недели?', ok: 'mods' }, { text: '[Отойти]', ok: 'bye' }]),
    pay: D('«Первый обход недели: 15 000 каждому. До восьми минут — ещё 10 000, до двенадцати — 5 000. Никто не упал — ещё 5 000. Повторный обход: 1 000».', [{ text: 'Понятно.', ok: 'start' }]),
    mods: D('«Правил два, на всю неделю. Смотреть на доске. Жалобы принимает Казначей, лично, при пересчёте».', [{ text: 'Понятно.', ok: 'start' }]), bye: D('Внизу приписка: «Время идёт с рубильника».') },
  h4_term: { start: Q('«Дверь открывает дело нужного Смотрителя. Запрос на экране». Приметы — на ящиках.', [{ text: 'Показать запрос.', ok: 'ask' }, { text: '[Отойти]', ok: 'bye' }]), ask: Q('«Запрос готов. Примета на экране над картотекой. Ошибка будет учтена».', undefined), bye: Q('Лампочка мигает: ждёт.') },
};
export function h4Start(npc: string, f: F): string | null {
  if (npc === 'h1_marta') return !f.h4_met ? null : f.h4_done ? 'h4_after' : null;
  return null;
}

// ——— журнал ———
export interface KeepGoal { id: string; goal: string; hint: string; at: P2[] }
export function h4Goal(f: F, week: number, left = 0): KeepGoal | null {
  const G = (id: string, goal: string, hint: string, ...at: P2[]): KeepGoal => ({ id, goal, hint, at }); if (!f.h4_unlocked && !f.h4_met) return null;
  if (!f.h4_met) return G('meet', 'Спросите у Марты Копейки про последнее дело', 'Она у своего стола, через шоссе от «Атом-Ойла»', MARTA.at);
  if (!f.h4_go) return f.h4_done ? G('done', 'Касса Смотрителей пуста до понедельника', '') : G('down', 'Спуститесь в хранилище под лабораторией Убежища 12', 'Дверь в комнате отдыха лаборатории. Внизу дёрните рубильник: с него идёт время', LAB4.stand, [K.hall - 1.2, 2.6]);
  const l = layout4(week), i = [1, 2, 3, 4].findIndex(d => doorShut(f, d)), end = f.h4_d5 ? G('loot', 'Выгребите сейф Смотрителей', 'За решёткой в конце зала', K.vault) : f.h4_shield ? G('shield', 'Выбейте предохранители обмотки', 'Два щита у боковых стен зала. Пока обмотка гудит, Казначея не пробить', ...CORE_SW.filter((_, j) => !f[`h4_s${j}`])) : G('boss', 'Разберитесь с Казначеем', 'Он в круглом зале за последней дверью', K.boss);
  if (i < 0) return end; const k = l.rooms[i], a = (...p: P2[]) => p.map(q => at4(l, i, q));
  switch (k) {
    case 'guard': return G(k, 'Уберите охрану поста', 'Дверь откроется, когда сторожей не останется', ...a([20, 0]));
    case 'keys': return G(k, 'Перекиньте четыре реле по порядку', 'Порядок — на табло над дальней дверью. Ошибка — удар током и дрон', ...a(...LEVERS));
    case 'floor': return G(k, 'Обесточьте пол с дальнего пульта', 'Полосы пола гаснут по очереди. Идите, когда полоса впереди тёмная', ...a([20.7, 6.2]));
    case 'steam': return G(k, `Закройте три вентиля${left ? `: котёл рванёт через ${left} с` : ''}`, 'Вдвоём быстрее. Не успели — пар обожжёт, и отсчёт начнётся снова', ...VALVES.filter((_, j) => !f[`h4_v${j}`]).map(p => at4(l, i, p)));
    case 'lock': return f.h4_lockon ? G(k, `Продержитесь до конца пересчёта${left ? `: ${left} с` : ''}`, 'Сторожа выходят из дальних углов', ...a([12, 0])) : G(k, 'Запустите пересчёт на пульте', 'Дверь откроется, когда Казначей всех сосчитает', ...a([20.9, -4.6]));
    default: return G('files', 'Найдите дело нужного Смотрителя', `Требуется ${FILES4[l.file].clue}. Приметы — на табличках ящиков`, ...a(...CABS));
  }
}
export const h4Log = (f: F, w: F): string[] => [readBest(w.h4_best)[0] && `Лучший обход: ${clock4(readBest(w.h4_best)[0].sec)}, ${readBest(w.h4_best)[0].who}`, f.h4_done && 'Марта знает: касса существует'].filter((x): x is string => !!x);
