// Сто первый километр, второй заход (19.12.2026, баги владельца #110–#126): асфальт главной улицы, мощёная площадь перед Аркой,
// касса с окошком и кассиршей, столбы указателей и щита правил, барахольщики у Арки, кочки и щебень, задник за краем плато.
// Здесь — раскладка и столкновения (одно описание для вида и сервера), вид — apps/client/src/SlumOverhaul.tsx.
// Коробки кладёт рядом с PLATEAU_BOXES world.ts (SLUM_BOXES); жителей и их разговоры — places.ts (SLUM_FOLK, SLUM_DIALOGS).
// Документ: docs/locations/progress-audit/trushchoby.md
import type { Box, BoxKind } from '../world.ts';
import type { DlgNode, DlgOption, NpcLook } from '../mission.ts';
import { PLATEAU as P, PLATEAU_X0, pw, ARCH_KASSY, SLUM_FRONT_Z, SLUM_FRONT, SLUM_SHACKS } from './plateau.ts';
import { slumHouseBoxes, shackCells, shackCellBoxes, kassaBoxes, KASSA } from './slumRooms.ts';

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
/** Щит «ПРАВИЛА ПОСЕЩЕНИЯ» перед турникетами (#122): центр и ширина; стоит на двух стойках, а не висит в воздухе */
export const RULES_SIGN = { x: -8, z: P.wall.z1 + 6, w: 7, y: 3.4 };

/** Кочки, щебень и строительный бой (#111): x, z, радиус, высота. Низкие (≤ 0,3 м) — по ним идут; выше — куча с коробкой */
export const SLUM_BUMPS: [number, number, number, number][] = (() => {
  const out: [number, number, number, number][] = []; let s = 7111;
  const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  // вдоль южной обочины и у стены Выставки — там, где не ходит машина и толпа
  for (let x = P.edge.x0 + 8; x < P.edge.x1 - 6; x += 6 + r() * 9) {
    if (Math.abs(x) < 38) continue;
    const z = r() < 0.5 ? SLUM_ROAD.z1 + 1.4 + r() * 1.6 : P.wall.z1 + 2.5 + r() * 2;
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

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h: number, y?: number): Box => ({ x: PLATEAU_X0 + x, z, w, d, h, kind, ...(y ? { y } : {}) });
/** Столкновения второго захода (мировые координаты). Лачуги и дома Сто первого — тоже здесь: у части клетушек и у лавок
 *  первых этажей теперь есть вход (#113), коробка стала стенами с проёмом (slumRooms.ts) */
export const SLUM_BOXES: Box[] = (() => {
  const out: Box[] = [];
  for (const x of SERP_POINTERS) out.push(B(x, POINTER_Z, 0.22, 0.22, 'pillar', 3));
  for (const [x, z, w, d, k, h] of barBoxes()) out.push(B(x, z, w, d, k, h));
  for (const s of [-1, 1]) out.push(B(RULES_SIGN.x + s * (RULES_SIGN.w / 2 - 0.4), RULES_SIGN.z - 0.1, 0.2, 0.2, 'pillar', RULES_SIGN.y + 0.8));
  for (const [x, z] of ARCH_KASSY) out.push(...kassaBoxes(x, z).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y)));
  for (const v of ARCH_VENDORS) { const [x, z, w, d, h] = vendorStall(v); if (h > 0.3) out.push(B(x, z, w, d, 'stall', h)); if (v.sit) out.push(B(v.x, v.z + 0.05, 0.45, 0.45, 'bench', v.sit)); }
  for (const [x, z, rad, h] of SLUM_BUMPS) if (h > 0.3) out.push(B(x, z, rad * 1.4, rad * 1.4, 'pile', h));
  SLUM_FRONT.forEach((h, i) => out.push(...slumHouseBoxes(h, i).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y))));
  SLUM_SHACKS.forEach((s, i) => { for (const c of shackCells(s, i)) out.push(...shackCellBoxes(c).map(b => B(b.x, b.z, b.w, b.d, b.kind, b.h, b.y))); });
  return out;
})();

// ——— люди: кассирша в окошке и барахольщики у Арки ———
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.05, mood: 'calm', ...o });
export interface SlumFolk { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk: true; idle?: string; sit?: number; shop?: string; at?: [number, number] }
const F = (id: string, name: string, [x, z]: [number, number], yaw: number, look: NpcLook, o: Partial<SlumFolk> = {}): SlumFolk => { const [wx, wz] = pw(x, z); return { id, name, x: wx, z: wz, yaw, look, talk: true, ...o }; };
export const SLUM_FOLK: SlumFolk[] = [
  // кассирша за окошком левой кассы (правая, «Почётный посетитель», закрыта — у неё стоит очередь, progress.ts)
  F('zs_cashier', 'Кассирша Зинаида Петровна', [ARCH_KASSY[0][0] + KASSA.clerk[0], ARCH_KASSY[0][1] + KASSA.clerk[1]], 0, K('f', 1, 'Hair_SimpleParted', '#5a3a2a', '#3e4f66', '#e8b83a', { mood: 'stern', build: 0.7, height: 0.96 })),
  ...ARCH_VENDORS.map(v => F(v.id, v.name, [v.x, v.z], v.ry, v.stall === 'badges' ? K('m', 1, 'Hair_Buzzed', '#3a2a1a', '#5a4a3a', '#d9ccae', { dirt: 0.45, build: 0.35, mood: 'smile' })
    : v.stall === 'seeds' ? K('f', 0, 'Hair_SimpleParted', '#d8d2c4', '#5a4a6a', '#a89070', { dirt: 0.4, build: 0.7, height: 0.92 })
      : K('m', 2, 'Hair_Long', '#6a6050', '#4a3d30', '#8a7a5a', { beard: true, dirt: 0.8, build: 0.5 }),
  { ...(v.sit ? { idle: 'sit', sit: v.sit } : {}), ...(v.shop ? { shop: v.shop, at: pw(v.x + 1.6, v.z - 0.6) } : {}) })),
];
/** Лавка барахольщика (economy.ts SHOPS) */
export const SLUM_TRADE = {
  fedor: { id: 'fedor', name: 'Барахольщик Фёдор', title: 'У АРКИ · БАРАХЛО', caps: 220, stock: { clock: 1, phone: 1, tube_radio: 1, cloth: 6, tape: 2, glue: 2, water: 4 }, buys: ['junk', 'part'] },
};
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ok = (t = 'Понятно.') => ({ text: t, ok: 'start' }), bye = (t = 'Не нужно.') => ({ text: t, ok: 'bye' });
export const SLUM_DIALOGS: Record<string, Record<string, DlgNode>> = (() => {
  const zi = say('Кассирша Зинаида Петровна'), go = say('Значкист Гоша'), nu = say('Бабка Нюра'), fe = say('Барахольщик Фёдор');
  return {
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
  };
})();
