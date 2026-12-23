// Посёлок «Изделие» (M6.5 П1): чаша воронки, «Изделие № 7» в центре, Сторожа Тишины,
// 8 жителей с распорядком, законы посёлка (тихий час, «не трогать Изделие», покаяние, вечерний звон в 20:00).
// Документы: docs/locations/izdelie.md, docs/content/characters-lore.md
import { S } from '../stages.ts';
import { isBetween } from '../clock.ts';
import { V156_SCHEDULES } from '../vaults/v156.ts';
import { V12_SCHEDULES } from '../vaults/v12.ts';
import { V174_SCHEDULES } from '../vaults/v174.ts';
import { V189_SCHEDULES } from '../vaults/v189.ts';
import { v163Pos } from '../vaults/v163.ts';
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, NpcLook, DlgNode } from '../mission.ts';
import type { Container } from '../items.ts';

/** Границы и центр посёлка «Изделие» на поверхности (свободный сектор восточнее шоссе №7, южнее Медянки) */
export const IZDELIE = {
  cx: 750, cz: -18, r: 44,
  x0: 710, x1: 790, z0: -56, z1: 20,
  gate: [734.5, 765.5] as [number, number],
  /** Координаты центра бомбы «Изделие № 7» */
  bomb: [750, -18] as [number, number],
  /** Глубина воронки под бомбой, м (terrain.ts, CRATERS) */
  pit: 1.4,
  /** Координаты люка «Солнце-2» у края лужи */
  hatch: [757.5, -18] as [number, number],
  /** Колокол Сторожей Тишины у часовни */
  bell: [736.5, -18] as [number, number],
  /** Арка «МЫ СТРОИМ УТРО» над воротами */
  arch: [750, 19.6] as [number, number],
  /** Фонарные столбы улицы (загораются при «Солнце-2») */
  lamps: [[742, 10], [758, 10], [738, -8], [762, -8]] as [number, number][],
};

/** Тропа от восточной дороги к воротам Изделия */
export const IZDELIE_PATH: [number, number][] = [[736, 46], [742, 32], [750, 24], [750, 10]];

export const IZDELIE_FINE = 120;
export const IZDELIE_BELL_WINDOW = { from: '19:30', to: '21:00' }; // вечерний звон в 20:00

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook =>
  ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.45, ...o });

export interface IzHut {
  id: string; name: string; x: number; z: number; w: number; d: number;
  door: 'n' | 's' | 'w' | 'e'; kind: BoxKind; h: number; town: 'izdelie';
}

export const IZDELIE_HUTS: IzHut[] = [
  // Верхнее кольцо (у южных ворот)
  { id: 'iz_bar', name: 'Бар «Последний звонок»', x: 726, z: 4, w: 12, d: 9, door: 'e', kind: 'scrap', h: 3.4, town: 'izdelie' },
  { id: 'iz_sheriff', name: 'Участок шерифа Лаптева', x: 774, z: 4, w: 10, d: 8, door: 'w', kind: 'hut', h: 3.4, town: 'izdelie' },
  // Нижнее кольцо (вокруг чаши воронки)
  { id: 'iz_chapel', name: 'Часовня Сторожей Тишины', x: 726, z: -18, w: 9, d: 8, door: 'e', kind: 'hut', h: 3.6, town: 'izdelie' },
  { id: 'iz_workshop', name: 'Мастерская Ёлки', x: 774, z: -18, w: 9, d: 8, door: 'w', kind: 'scrap', h: 3.2, town: 'izdelie' },
  // Северная дуга (лавка, школа, почта)
  { id: 'iz_shop', name: 'Лавка «Подлинники прошлого»', x: 728, z: -40, w: 9, d: 7, door: 's', kind: 'hut', h: 3.0, town: 'izdelie' },
  { id: 'iz_school', name: 'Школа и теплица', x: 750, z: -44, w: 10, d: 7, door: 's', kind: 'hut', h: 3.2, town: 'izdelie' },
  { id: 'iz_post', name: 'Почта Изделия', x: 772, z: -40, w: 9, d: 7, door: 's', kind: 'hut', h: 3.0, town: 'izdelie' },
];

/** Объекты внутри Изделия (без стен изб и периметра — они добавляются в places.ts) */
/** Корпус «Изделия № 7»: цилиндр длиной с автобус и носовой обтекатель, ушедший в глину. Поворот — Euler XYZ группы (Izdelie.tsx).
 *  Вид и коробки — отсюда: одна коробка 2,8 × 5,6 вдоль z стояла поперёк корпуса, развёрнутого на 33°, и в хвост входили на метр */
export const BOMB7 = { y: 0.65, dz: 0.15, rot: [-0.44, 0.58, 0.06] as [number, number, number], len: 5.8, r: 1.12, nose: 1.9, noseR: 1.05 };
/** Ось корпуса: точка на расстоянии t от середины (t < 0 — к носу). [x, y, z] относительно IZDELIE.bomb */
export const bomb7Axis = (t: number): [number, number, number] => {
  const [ax, ay] = BOMB7.rot, d = [Math.sin(ay), -Math.cos(ay) * Math.sin(ax), Math.cos(ay) * Math.cos(ax)];
  return [d[0] * t, BOMB7.y + d[1] * t, BOMB7.dz + d[2] * t];
};
function bomb7Boxes(): Box[] {
  const [bx, bz] = IZDELIE.bomb, yaw = BOMB7.rot[1], c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)), t0 = -BOMB7.len / 2 - BOMB7.nose * 0.75, t1 = BOMB7.len / 2, n = 8, seg = (t1 - t0) / n;
  return Array.from({ length: n }, (_, i) => {
    const t = t0 + seg * (i + 0.5), [x, y, z] = bomb7Axis(t), r = t < -BOMB7.len / 2 ? BOMB7.noseR * (t + BOMB7.len / 2 + BOMB7.nose) / BOMB7.nose : BOMB7.r;
    const L = seg * Math.hypot(Math.sin(yaw), Math.cos(yaw) * Math.cos(BOMB7.rot[0])), W = r * 1.8;   // на поясе срез корпуса уже диаметра
    return { ...B(bx + x, bz + z, L * s + W * c, L * c + W * s, 'bomb', y + r), y: -IZDELIE.pit };
  });
}

/** Плёночная теплица у школы: центр, длина вдоль x, радиус свода, высота бортов, грядки ±bed по z. Дверь — с востока */
export const GREENHOUSE = (() => {
  const g = { x: 760.5, z: -44, len: 6.2, r: 2.1, side: 1.2, bed: 1.3, bedW: 0.95, bedH: 0.38 };
  return { ...g, boxes: [...[-1, 1].flatMap(s => [B(g.x, g.z + s * g.r, g.len, 0.12, 'prop', 2.1), B(g.x, g.z + s * g.bed, g.len - 0.8, g.bedW, 'prop', g.bedH), B(g.x + g.len / 2, g.z + s * 1.35, 0.12, 1.4, 'prop', 2.4)]), B(g.x - g.len / 2, g.z, 0.12, g.r * 2, 'prop', 2.6)] };
})();
export const IZDELIE_PROPS: Box[] = [
  // Ворота-вагоны по бокам от проёма [618, 630]
  ...[-4.8, 4.8].map(dx => B(IZDELIE.arch[0] + dx, IZDELIE.arch[1], 1.15, 1.15, 'prop', 5.8)),   // столбы арки «МЫ СТРОИМ УТРО» (Izdelie.tsx) — сквозь них проходили
  B(739, 20, 8, 2.8, 'wagon', 3.4),
  B(761, 20, 8, 2.8, 'wagon', 3.4),
  // «Изделие № 7» в центре чаши: корпус лежит наискось, коробки — цепочкой по его оси (BOMB7)
  ...bomb7Boxes(),
  ...IZDELIE.lamps.map(([x, z]) => B(x, z, 0.2, 0.2, 'pillar', 4.3)), ...[-0.95, 0.95].map(dz => B(IZDELIE.bell[0], IZDELIE.bell[1] + dz, 0.2, 0.2, 'pillar', 3.3)),   // фонари и стойки звонницы
  // теплица у школы: борта, глухой торец, косяки двери и две грядки (Izdelie.tsx, GREENHOUSE)
  ...GREENHOUSE.boxes,
  // Внутри построек
  B(725.6, 5.6, 4.4, 0.8, 'desk', 1.1), // стойка бара «Последний звонок»
  B(721.4, 7.6, 1.0, 0.8, 'safe', 1.2),        // сейф Варвары
  B(777.8, 6.8, 1.2, 0.8, 'locker', 1.6),      // склад шерифа Лаптева
  B(728.5, -15.4, 0.8, 0.8, 'crate', 0.9),     // кружка подаяний в часовне
  B(777.4, -18, 1.0, 2.4, 'bench', 0.95),      // верстак Ёлки
  B(777.2, -15.2, 1.2, 0.8, 'locker', 1.1),    // инструментальный ящик Ёлки
  B(728, -40.8, 4.4, 0.8, 'kiosk', 1.0),       // прилавок Пыля
  B(724.8, -42.4, 1.2, 0.8, 'locker', 1.2),    // задник лавки Пыля
  B(775.4, -42.2, 1.2, 0.8, 'crate', 1.0),     // почтовые мешки Нюры
];

export interface IzSchedule { from: string; to: string; x: number; z: number; yaw: number }

/** Распорядок дня для жителей Изделия (общий на сервере и клиенте по часам долины) */
export const IZDELIE_SCHEDULES: Record<string, IzSchedule[]> = {
  laptev: [
    // Вечером (19:00–23:30) заходит к бару «Последний звонок»
    { from: '19:00', to: '23:30', x: 734.5, z: 4, yaw: -Math.PI / 2 },
  ],
  mirra: [
    // Вечерний звон (19:30–21:00) — выходит к колоколу у чаши
    { from: '19:30', to: '21:00', x: 734.8, z: -16.8, yaw: Math.PI / 2 },
  ],
  fitil: [
    // Вечером и ночью (20:00–05:00) переходит ближе к часовне и шепчет прохожим
    { from: '20:00', to: '05:00', x: 733.5, z: -13.5, yaw: 0.4 },
  ],
  kirill: [
    // Вечером (18:00–22:00) сидит ближе к костру у входа
    { from: '18:00', to: '22:00', x: 746.5, z: 5.5, yaw: 0.7 },
  ],
};

/** Позиция жителя в заданное время суток (в минутах 0–1440) */
export function dwellerPosAt(d: { id: string; x: number; z: number; yaw: number }, worldTime: number): { x: number; z: number; yaw: number } {
  const in163 = v163Pos(d.id, worldTime); if (in163) return in163;   // сон Убежища 163 живёт по своим часам
  const list = IZDELIE_SCHEDULES[d.id] ?? V156_SCHEDULES[d.id] ?? V189_SCHEDULES[d.id] ?? V174_SCHEDULES[d.id] ?? V12_SCHEDULES[d.id];   // посёлок «Изделие», Убежища 156, 189, 174 и 12
  if (list) {
    for (const s of list) {
      if (isBetween(worldTime, s.from, s.to)) return { x: s.x, z: s.z, yaw: s.yaw };
    }
  }
  return { x: d.x, z: d.z, yaw: d.yaw };
}

export interface IzDweller {
  id: string; name: string; x: number; z: number; yaw: number; town: 'izdelie'; look: NpcLook;
  talk?: boolean; shop?: string; at?: [number, number]; pockets?: Record<string, number>;
}
/** 8 именных жителей посёлка «Изделие» */
export const IZDELIE_DWELLERS: IzDweller[] = [
  { id: 'laptev', name: 'Шериф Лаптев', x: 767.2, z: 4, yaw: -Math.PI / 2, town: 'izdelie' as const, talk: true,
    pockets: { laptev_key: 1, caps: 24 },
    look: L('m', 1, 'Hair_SimpleParted', '#b4aea0', '#3a4654', '#c9a227', { mood: 'stern', beard: true, height: 1.03, build: 0.7, dirt: 0.35 }) },
  { id: 'mirra', name: 'Сестра Мирра', x: 724.8, z: -18, yaw: Math.PI / 2, town: 'izdelie' as const, talk: true,
    pockets: { silence_ribbon: 1, caps: 10 },
    look: L('f', 0, 'Hair_Long', '#dad5ca', '#4e4842', '#d2be88', { mood: 'calm', height: 0.96, build: 0.35, dirt: 0.25 }) },
  { id: 'varvara', name: 'Варвара Кнут', x: 725, z: 6.9, yaw: Math.PI, town: 'izdelie' as const, talk: true, shop: 'varvara', at: [725, 4.2] as [number, number],
    pockets: { caps: 45, cola: 1 },
    look: L('f', 2, 'Hair_BuzzedFemale', '#6e281d', '#6e2e2a', '#e0b868', { mood: 'stern', height: 1.02, build: 0.65, dirt: 0.3 }) },
  { id: 'yolka', name: 'Мастер Ёлка', x: 774.4, z: -18, yaw: -Math.PI / 2, town: 'izdelie' as const, talk: true, shop: 'yolka', at: [772.4, -18] as [number, number],
    pockets: { elec: 2, pins: 2, caps: 18 },
    look: L('f', 1, 'Hair_SimpleParted', '#2e241b', '#3b5848', '#d4a33a', { mood: 'smile', height: 0.94, build: 0.4, dirt: 0.7 }) },
  { id: 'pyl', name: 'Аристарх Пыль', x: 728, z: -42, yaw: 0, town: 'izdelie' as const, talk: true, shop: 'pyl', at: [728, -39.2] as [number, number],
    pockets: { fake_shard: 1, caps: 36 },
    look: L('m', 0, 'Hair_SimpleParted', '#9a8f7c', '#6a5438', '#c8a862', { mood: 'smile', beard: true, height: 0.97, build: 0.45, dirt: 0.35 }) },
  { id: 'fitil', name: 'Брат Фитиль', x: 743.5, z: -18, yaw: Math.PI / 2, town: 'izdelie' as const, talk: true,
    pockets: { fuse: 2, caps: 8 },
    look: L('m', 2, 'Hair_Buzzed', '#1f1916', '#3d3632', '#c85028', { mood: 'worried', height: 0.99, build: 0.3, dirt: 0.6 }) },
  { id: 'nyura', name: 'Нюра «Марка»', x: 772, z: -41.5, yaw: 0, town: 'izdelie' as const, talk: true,
    pockets: { prewar_letter: 1, caps: 14 },
    look: L('f', 1, 'Hair_Long', '#5e3c22', '#325270', '#d9caa0', { mood: 'smile', height: 0.95, build: 0.45, dirt: 0.3 }) },
  { id: 'kirill', name: 'Кирилл', x: 750, z: -38.2, yaw: 0, town: 'izdelie' as const, talk: true,
    look: L('m', 1, 'Hair_Buzzed', '#4d3622', '#52624a', '#b6a880', { mood: 'calm', height: 0.86, build: 0.2, dirt: 0.55 }) },
];

/** Особые точки взаимодействия в Изделии (бомба, колокол, люк «Солнца-2») */
export const IZDELIE_INTERACT: Interactable[] = [
  { id: 'bomb_izdelie', name: 'Осмотреть «Изделие № 7»', x: 750, z: -13.8, r: 2.4, hold: 1.5, stages: SURF_ST, place: true, town: 'izdelie' },
  { id: 'iz_bell', name: 'Ударить в колокол Сторожей Тишины', x: IZDELIE.bell[0], z: IZDELIE.bell[1], r: 2.0, hold: 1.2, stages: SURF_ST, place: true, town: 'izdelie' },
  { id: 'iz_hatch', name: 'Технический люк «Солнце-2»', x: IZDELIE.hatch[0], z: IZDELIE.hatch[1], r: 2.0, hold: 1.5, stages: SURF_ST, place: true, town: 'izdelie' },
];

/** Контейнеры Изделия (кружка подаяний, сейф Варвары, склад шерифа и др.) */
export const IZDELIE_CONTAINERS: Container[] = [
  { id: 'iz_alms', name: 'Кружка подаяний часовни', x: 728.5, z: -16.4, items: { caps: 42, water: 1 }, owner: 'izdelie' },
  { id: 'iz_yolka_box', name: 'Ящик с запчастями Ёлки', x: 775.8, z: -15.2, items: { elec: 3, copper: 4, screw: 6, pins: 3 }, owner: 'izdelie' },
  { id: 'iz_pyl_box', name: 'Задник лавки Пыля', x: 726, z: -42.4, items: { tape_spool: 1, clock: 2, tube_radio: 1, caps: 55 }, owner: 'izdelie', lock: ['Взлом', 25] },
  { id: 'iz_post_box', name: 'Мешки старой почты', x: 774, z: -42.2, items: { prewar_letter: 1, cloth: 3, caps: 18 }, owner: 'izdelie' },
];

/** Ополчение Изделия */
export const IZDELIE_GUARDS: { id: string; type: string; at: [number, number][]; respawn: number; town: 'izdelie' } = {
  id: 'izdelie_guard',
  type: 'militia',
  at: [[746, 16.5], [754, 16.5], [766, 1]],
  respawn: 600,
  town: 'izdelie',
};

/** Диалоги 8 жителей Изделия */
export const IZDELIE_DIALOGS: Record<string, Record<string, DlgNode>> = {
  laptev: {
    start: {
      who: 'Шериф Лаптев',
      mark: 'met_laptev', text: 'Добро пожаловать в Изделие. Три правила: оружие держите спокойно, в полдень под сирену — ни выстрела, и руками «Изделие № 7» в воронке не трогать. Ясно?',
      options: [
        { text: 'Что это за махина лежит в центре посёлка?', ok: 'about_bomb' },
        { text: 'Говорят, она снова гудит. Можно нам её осмотреть?', ok: 'permit_ask', hideFlag: 'izdelie_permit' },
        { text: 'Понятно. Не нарушим.', ok: 'bye' },
      ],
    },
    about_bomb: {
      who: 'Шериф Лаптев',
      text: '«Изделие № 7». Прилетело в день Распада и не сработало — легло в глину. Сторожа Тишины молятся, чтоб оно спало, а я слежу, чтоб никто не стучал по нему гаечным ключом.',
      options: [
        { text: 'А если оно проснётся? Дайте допуск осмотреть лючок.', ok: 'permit_ask' },
        { text: 'Учтём.', ok: 'bye' },
      ],
    },
    permit_ask: {
      who: 'Шериф Лаптев',
      mark: 'iz_asked', text: 'В последнее время корпус действительно дрожит. Если разбираетесь в технике — дам допуск. Но сначала зайдите к Ёлке в мастерскую, без её платы туда лучше не соваться.',
      options: [
        { text: 'Мы разберёмся аккуратно. Дайте допуск.', check: { skill: 'Красноречие', req: 30 }, ok: 'permit_ok', fail: 'permit_tech' },
        { text: 'Я знаю довоенную автоматику. Пустите.', check: { skill: 'Наука', req: 30 }, ok: 'permit_ok', fail: 'permit_fail' },
        { text: 'Понял, сначала к Ёлке.', ok: 'bye' },
      ],
    },
    permit_tech: {
      who: 'Шериф Лаптев',
      text: 'Слова — хорошо, но там боевая электроника. Либо покажите, что смыслите в науке, либо сперва поговорите с Ёлкой.',
      options: [
        { text: 'Показать знания схемы автоматики.', check: { skill: 'Наука', req: 30 }, ok: 'permit_ok', fail: 'permit_fail' },
        { text: 'Ладно, зайдём позже.', ok: 'bye' },
      ],
    },
    permit_ok: {
      who: 'Шериф Лаптев',
      text: 'Ладно. Записываю на вас официальный допуск к чаше. Ополчение не тронет, но если рванёт — отвечать будем все вместе. Зайдите к Ёлке за платой контактов.',
      end: 'iz_permit',
    },
    permit_fail: {
      who: 'Шериф Лаптев',
      text: 'Не убедили. Поговорите с Ёлкой или наберитесь опыта — с бомбой дилетантам делать нечего.',
      end: 'bye',
    },
    bye: { who: 'Шериф Лаптев', text: 'Тихого дня. И помните про полдень.', end: 'bye' },
    wanted: {
      who: 'Шериф Лаптев',
      text: 'Вы нарушили закон Изделия. Штраф — сто двадцать крышек, и ополчение опустит стволы. Или объяснитесь, если это вышло случайно.',
      options: [
        { text: `[Заплатить ${IZDELIE_FINE} крышек] Виноваты. Вот штраф.`, pay: IZDELIE_FINE, ok: 'paid' },
        { text: 'Это вышло случайно — мы не враги посёлку!', check: { skill: 'Красноречие', req: 50 }, ok: 'talked', fail: 'nope' },
        { text: 'Ещё поговорим.', ok: 'threat' },
      ],
    },
    paid: { who: 'Шериф Лаптев', text: 'Принято. Закон есть закон — теперь вы свободны. Но глаз с вас не спущу.', end: 'fine' },
    talked: { who: 'Шериф Лаптев', text: '…Ладно. Снимаю тревогу. В последний раз, синие.', end: 'fine' },
    nope: { who: 'Шериф Лаптев', text: 'В Изделии разговоры штраф не заменяют. Приходите с крышками.', end: 'bye' },
    threat: { who: 'Шериф Лаптев', text: 'Тогда держитесь подальше от моих постов.', end: 'bye' },
    broke: { who: 'Шериф Лаптев', text: 'Нет крышек? Тогда ищите работу, а не лезьте в чужое.', end: 'bye' },
  },
  mirra: {
    start: {
      who: 'Сестра Мирра',
      text: 'Тише, путники. Слушайте, как звенят жестянки на ветру. Пока они звенят — долина жива. Чем помочь?',
      options: [
        { text: 'Расскажите о Сторожах Тишины.', ok: 'about' },
        { text: 'Что за вечерний звон у часовни?', ok: 'bell' },
        { text: 'Мы оступились в посёлке. Хотим загладить вину.', ok: 'penance' },
        { text: 'Мира вам.', ok: 'bye' },
      ],
    },
    about: {
      who: 'Сестра Мирра',
      text: 'Мы не поклоняемся взрыву — мы благодарны за тишину. Кто-то остановил «Изделие № 7» двести лет назад. Мы храним память о той секунде. Только Брат Фитиль шепчет о другом — не слушайте его.',
      options: [{ text: 'Понятно.', ok: 'bye' }],
    },
    bell: {
      who: 'Сестра Мирра',
      text: 'Каждый вечер с половины восьмого до девяти мы ударяем в колокол у часовни. Приходите вдвоём — кто звонит вместе, тому я повяжу Ленту Тишины. Она бережёт от фона.',
      options: [{ text: 'Придём к закату.', ok: 'bye' }],
    },
    penance: {
      who: 'Сестра Мирра',
      text: 'Покаяние — дело тихое. Положите сорок крышек в пользу посёлка, и я попрошу шерифа Лаптева опустить оружие.',
      options: [
        { text: '[Пожертвовать 40 крышек] Примите покаяние.', pay: 40, ok: 'penance_ok' },
        { text: 'Мы ещё подумаем.', ok: 'bye' },
      ],
    },
    penance_ok: { who: 'Сестра Мирра', text: 'Тишина прощает того, кто слышит. Я передам шерифу — вас больше не тронут.', end: 'iz_penance' },
    broke: { who: 'Сестра Мирра', text: 'В карманах пусто. Вернитесь, когда сможете вернуть долг посёлку.', end: 'bye' },
    bye: { who: 'Сестра Мирра', text: 'Ступайте мягко.', end: 'bye' },
  },
  varvara: {
    start: {
      who: 'Варвара Кнут',
      text: '«Последний звонок» — лучший бар под крышей радиотелескопа! Налить, поторговать или сплетни послушать?',
      options: [
        { text: 'Что нового в Изделии?', ok: 'rumors' },
        { text: 'Расскажи про купол над баром.', ok: 'dome' },
        { text: 'Зайду позже.', ok: 'bye' },
      ],
    },
    rumors: {
      who: 'Варвара Кнут',
      text: 'Шериф не спит третью ночь — бомба внизу гудит. Ёлка паяет какую-то плату, а Пыль опять впаривает приезжим консервные крышки под видом обшивки.',
      options: [{ text: 'Спасибо за наводку.', ok: 'bye' }],
    },
    dome: {
      who: 'Варвара Кнут',
      text: 'Раньше им звёзды слушали, а теперь от радиобури прячутся. Зато акустика — шепнёшь у стойки, а у входа уже всё знают.',
      options: [{ text: 'Уютно.', ok: 'bye' }],
    },
    bye: { who: 'Варвара Кнут', text: 'Крышки вперёд, обиды за дверью.', end: 'bye' },
  },
  yolka: {
    start: {
      who: 'Мастер Ёлка',
      text: 'Осторожно, не наступи на конденсатор! Я Ёлка. Чиню всё, что ещё не рассыпалось в пыль. По делу или поглазеть?',
      options: [
        { text: 'Шериф сказал, ты делаешь плату для «Изделия № 7».', ok: 'board', needFlag: ['iz_asked', 'izdelie_permit'], hideFlag: 'izdelie_board' },
        { text: 'Что это у тебя на верстаке?', ok: 'board', hideFlag: ['iz_asked', 'izdelie_permit', 'izdelie_board'] },
        { text: 'Что за люк у края воронки?', ok: 'hatch' },
        { text: 'Пока просто осматриваюсь.', ok: 'bye' },
      ],
    },
    board: {
      who: 'Мастер Ёлка',
      text: 'Сделала! Переходник на довоенный разъём «Краб-4». Без него при вскрытии замкнёт на корпус. Если шериф дал добро — берите, только руки не дрожите.',
      options: [
        { text: 'Давай плату, мы аккуратные.', ok: 'give_board' },
        { text: 'Сначала поговорю с шерифом.', ok: 'bye' },
      ],
    },
    give_board: {
      who: 'Мастер Ёлка',
      text: 'Держите плату контактов. И помните: схема внутри перепутана, лучше работать вдвоём — один у проводов, другой читает схему на браслете.',
      end: 'iz_yolka_board',
    },
    hatch: {
      who: 'Мастер Ёлка',
      text: 'Люк «Солнце-2». Старики говорят, под чашей не просто яма — там старый кабельный коллектор Медногорска. Но нужен довоенный магнитный пропуск.',
      options: [{ text: 'Будем искать пропуск.', ok: 'bye' }],
    },
    bye: { who: 'Мастер Ёлка', text: 'Не ломайте то, что я уже починила!', end: 'bye' },
  },
  pyl: {
    start: {
      who: 'Аристарх Пыль',
      text: 'Ах, ценители древностей! Лавка «Подлинники прошлого». Всё настоящее, с печатью эпохи! Даже подлинный осколок обшивки «Изделия № 7»!',
      options: [
        { text: 'Дай-ка поближе взглянуть на этот «осколок»…', check: { skill: 'Наука', req: 30 }, ok: 'busted', fail: 'fooled' },
        { text: 'Есть что-нибудь для старых магнитофонных плёнок?', ok: 'spool' },
        { text: 'Просто смотрю.', ok: 'bye' },
      ],
    },
    busted: {
      who: 'Аристарх Пыль',
      text: 'Тс-с! Не кричите на всю улицу! Ну ладно, ну жесть от тушёнки… Зато обработана с душой! Возьмите двадцать крышек за молчание — и не говорите шерифу.',
      end: 'pyl_hush',
    },
    fooled: {
      who: 'Аристарх Пыль',
      text: 'Видите этот благородный блеск? Чистый титан Медногорска! Берите на прилавке, пока Сторожа не раскупили.',
      end: 'bye',
    },
    spool: {
      who: 'Аристарх Пыль',
      text: 'Магнитные катушки! Есть парочка на прилавке — самые настоящие, без шуток. Ими чинят порванные плёнки «Голосов Медногорска».',
      options: [{ text: 'Хорошо, посмотрим на прилавке.', ok: 'bye' }],
    },
    bye: { who: 'Аристарх Пыль', text: 'Прошлое дорожает каждый день, господа!', end: 'bye' },
  },
  fitil: {
    start: {
      who: 'Брат Фитиль',
      text: 'Вы слышите его? Мирра притворяется, будто оно спит. Нет! Оно ждёт, когда найдутся смелые и снимут предохранитель. Один миг — и всё станет чистым светом.',
      options: [
        { text: 'Ты предлагаешь взорвать посёлок?!', ok: 'offer' },
        { text: 'Держись подальше от бомбы, фанатик.', ok: 'bye' },
      ],
    },
    offer: {
      who: 'Брат Фитиль',
      text: 'Не разрушить — пробудить! В хвосте есть импульсный запал. Надёжный, как рассвет. Подумайте… за такой свет я отдам «Ризу Света» — старую защиту от любого фона.',
      end: 'fitil_talk',
    },
    bye: { who: 'Брат Фитиль', text: 'Слепые боятся рассвета. Но он всё равно придёт.', end: 'bye' },
  },
  nyura: {
    start: {
      who: 'Нюра «Марка»',
      text: 'Почта Изделия! Письма принимаем, сортируем, храним. У меня тут мешки ещё с 2077 года лежат — ждут своих адресатов.',
      options: [
        { text: 'А кто-нибудь ещё пишет письма в пустоши?', ok: 'about' },
        { text: 'Зайду попозже.', ok: 'bye' },
      ],
    },
    about: {
      who: 'Нюра «Марка»',
      text: 'Пишут! И в Сухой Ключ, и в Брод, и на Гору Мусора. Скоро соберу сумку на маршрут — если пойдёте в курьеры, заходите.',
      options: [{ text: 'Договорились.', ok: 'bye' }],
    },
    bye: { who: 'Нюра «Марка»', text: 'Без марки письмо не полетит!', end: 'bye' },
  },
  kirill: {
    start: {
      who: 'Кирилл',
      text: 'Вы из Убежища, да? Я по синим курткам сразу понял! Я записываю всё, что происходит в Изделии — чтобы не забылось, как Медногорск.',
      options: [
        { text: 'Что ты знаешь про Медногорск и бомбу?', ok: 'lore' },
        { text: 'Молодец, продолжай писать.', ok: 'bye' },
      ],
    },
    lore: {
      who: 'Кирилл',
      text: 'Ночью, когда ветер стихает, из люка рядом с бомбой слышно ровное гудение — не как бомба, а как генератор! И по долине до сих пор лежат плёнки инженера Зотова. Найдёте — послушайте!',
      options: [{ text: 'Обязательно поищем.', ok: 'bye' }],
    },
    bye: { who: 'Кирилл', text: 'Если увидите что-нибудь великое — расскажите мне!', end: 'bye' },
  },
};
