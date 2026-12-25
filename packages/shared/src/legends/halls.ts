// Залы города «Прогресс» (уровень 10, x 3200–3440): казино «Космос», «Автоматика», бар «Сто грамм», вестибюль Шпиля, театр «Аврора».
// Каждый зал — своё помещение в стороне от плато: пока вы внутри, улица не рисуется. Вход — у павильонов на плато.
// Общее для сервера и клиента: стены, мебель, точки E, сцены переходов, люди и их разговоры.
// Вид — apps/client/src/ZavtraHalls.tsx, события внутри — apps/server/src/Halls.ts. Документ — docs/locations/zavtra.md
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, NpcLook, DlgNode, DlgOption } from '../mission.ts';
import type { Ride } from '../rides.ts';
import type { Chair } from '../chairs.ts';
import { S } from '../stages.ts';
import { PIT_GRATE, PLATEAU as P, FUTURE_HOUSES, LIDA_DOOR, pw } from './plateau.ts';
import { PODKOVA_DOOR } from './slumRooms.ts';

export type HallId = 'cosmos' | 'slots' | 'bar' | 'spire' | 'aurora' | 'sun' | 'orbita' | 'apt58' | 'clinic' | 'tseh' | 'house7' | 'shack' | 'podkova';
export interface Hall { id: HallId; name: string; x0: number; x1: number; z0: number; z1: number; cx: number; h: number }
const H = (id: HallId, name: string, cx: number, w: number, z0: number, z1: number, h: number): Hall => ({ id, name, x0: cx - w / 2, x1: cx + w / 2, z0, z1, cx, h });
export const HALLS: Record<HallId, Hall> = {
  cosmos: H('cosmos', 'Казино «Космос»', 3220, 40, -17, 17, 8),
  slots: H('slots', 'Зал автоматов', 3274, 28, -12, 12, 6),
  // бар — лежачий барабан бетономешалки, как снаружи (павильон P.bar в plateau.ts): 14 м вдоль, свод BAR_VAULT (баг #120)
  bar: H('bar', 'Бар «Сто грамм»', 3308, 14, -3.2, 3.2, 7.2),
  spire: H('spire', 'Вестибюль Шпиля', 3344, 28, -16, 16, 13),
  aurora: H('aurora', 'Театр «Аврора»', 3395, 40, -24, 20, 9),
  sun: H('sun', 'Машинный зал', 3432, 20, -11, 11, 7),
  // второй ряд (docs/locations/progress-v2.md, Р3): жильё и этажи, где видно, кто как живёт
  orbita: H('orbita', 'Ресторан «Орбита», 40-й этаж', 3664, 36, -14, 14, 5),
  apt58: H('apt58', 'Квартира 58', 3696, 16, -8, 8, 3.2),
  clinic: H('clinic', 'Клиника «Здоровье»', 3724, 24, -12, 12, 5),
  tseh: H('tseh', 'Подземный цех', 3762, 34, -12, 12, 6),
  house7: H('house7', 'Дом № 7, Квартал Будущего', 3800, 24, -9, 9, 3.4),
  shack: H('shack', 'Лачуга Воронец', 3830, 12, -5, 5, 2.6),
  // казино Сто первого (#128): подвал-лавка без окон, низкий потолок, сырость; вход — дверь в дерматине на улице (slumRooms.ts PODKOVA_DOOR)
  podkova: H('podkova', 'Казино «Подкова»', 3866, 14, -6, 6, 3.2),
};
export const HALL_LIST = Object.values(HALLS);
export const inHalls = (x: number) => x >= 3190 && x < 3450 || x >= 3640 && x < 3880;
export const hallAt = (x: number) => HALL_LIST.find(h => x > h.x0 - 4 && x < h.x1 + 4);
export const ceilHall = (x: number) => hallAt(x)?.h ?? 8;
/** Вечернее представление «Авроры» и часы его начала и конца */
export const SHOW_TIME: [string, string] = ['19:00', '23:00'];

// ——— мебель: вид рисует клиент по имени t, столкновения — отсюда ———
export interface HallFurn { t: string; x: number; z: number; w: number; d: number; h: number; yaw: number; solid: boolean }
const F = (hall: HallId, t: string, x: number, z: number, w: number, d: number, h: number, yaw = 0, solid = true): HallFurn => ({ t, x: HALLS[hall].cx + x, z, w, d, h, yaw, solid });
const N = Math.PI, E = Math.PI / 2, W = -Math.PI / 2;   // лицом: 0 — к югу (+z), N — к северу, E — к востоку, W — к западу
/** Табуреты бара «Невесомость» (местное z) и рояль на эстраде «Космоса» (местные x, z; на эстраде высотой 0,6) — из Ржавого Брода, баги #149, #150 */
const COSMOS_STOOLS = [-8.4, -6.6, -4.8, -3, -1.2], COSMOS_PIANO: [number, number] = [-3.4, -14.6], STAGE_H = 0.6;
const cosmos: HallFurn[] = [
  F('cosmos', 'rocket', 0, 0, 4.6, 4.6, 8), F('cosmos', 'showcase', 0, 4.4, 1.2, 1.2, 1.5), F('cosmos', 'msafe', 19.2, 7.2, 0.9, 0.9, 1.3, W),
  F('cosmos', 'roulette', -10.5, -5, 3.6, 1.8, 0.95), F('cosmos', 'roulette', -10.5, 4, 3.6, 1.8, 0.95),
  F('cosmos', 'blackjack', 8.6, -5, 2.8, 1.7, 0.95), F('cosmos', 'blackjack', 8.6, 4, 2.8, 1.7, 0.95), F('cosmos', 'sekach', 14.6, 11, 3.1, 3.1, 0.85),
  ...Array.from({ length: 10 }, (_, i) => F('cosmos', 'slot', -19.2, -12 + i * 2.1, 1.2, 0.9, 2, E)),
  ...[-15, -12.6, -10.2, -7.8, 6, 8.4].map(x => F('cosmos', 'slot', x, 16.3, 0.9, 1.2, 2, N)),
  F('cosmos', 'stage', 0, -14.3, 13, 5, 0.6), F('cosmos', 'cash', -14.5, -15.4, 5, 1.0, 1.15),
  F('cosmos', 'counter', 16.4, -5, 1, 10, 1.12, W), F('cosmos', 'shelf', 19.3, -5, 0.8, 10, 2.8, W),
  ...COSMOS_STOOLS.map(z => F('cosmos', 'barstool', 15, z, 0.44, 0.44, 0.8, E)), F('cosmos', 'grand', COSMOS_PIANO[0], COSMOS_PIANO[1], 1.3, 2.5, 1.7, E),
  F('cosmos', 'sofa', 12, -16, 4, 1, 0.5), F('cosmos', 'sofa', -19, 13, 1, 4, 0.5, E), F('cosmos', 'tub', 18.8, 15.8, 1, 1, 1.2), F('cosmos', 'tub', -4.2, 16, 1, 1, 1.2), F('cosmos', 'tub', 4.2, 16, 1, 1, 1.2),
  ...[[-5.6, -9], [5.6, -9], [-5.6, 9], [5.6, 9]].map(([x, z]) => F('cosmos', 'column', x, z, 0.9, 0.9, 8)),
  // где стоят роботы-крупье (их рисует CasinoBots.tsx): сквозь них не пройти
  ...[[-10.5, -6.5], [-10.5, 2.5], [8.6, -6.5], [8.6, 2.5]].map(([x, z]) => F('cosmos', 'bot', x, z, 1.4, 0.8, 2.1)),
];
/** Верстак Ладыги: на нём книга заказов (Z08), под ним ящики «запчастей» */
export const LADYGA_BENCH: [number, number] = [7, -9.7];
const slots: HallFurn[] = [
  // три ряда автоматов спина к спине; перед табло — сам ипподром: стол-дорожка с механическими рысаками (баг #142), справа — стол костей (баг #143)
  ...[-7, 0, 7].flatMap(x => Array.from({ length: 5 }, (_, i) => [F('slots', 'slot', x - 0.5, -1.5 + i * 1.7, 0.9, 1, 2, W), F('slots', 'slot', x + 0.5, -1.5 + i * 1.7, 0.9, 1, 2, E)]).flat()),
  F('slots', 'raceboard', 0, -11.6, 14, 0.5, 4.6), F('slots', 'desk', 0, -8.6, 5, 0.9, 1.1, N), F('slots', 'racetrack', 0, -6.2, 12.4, 1.9, 1.05), F('slots', 'dice', 11, -6.2, 3.2, 1.9, 0.95), F('slots', 'bot', 13.1, -6.2, 0.8, 1.8, 2.1), F('slots', 'cash', -11.6, -10.6, 4, 1.0, 1.15),
  F('slots', 'horse', -12.5, 0, 1.5, 2.9, 2.3, E), F('slots', 'jukebox', 12.9, 3.4, 0.8, 1.3, 1.8, W),   // вместо непонятного робота-станка (баг #144): чемпион Электроипподрома на постаменте и музыкальный автомат
  F('slots', 'artbench', LADYGA_BENCH[0], LADYGA_BENCH[1], 0.9, 2.4, 0.95, W),
  F('slots', 'bench', -8, 11.2, 4, 0.8, 0.5, N), F('slots', 'bench', 8, 11.2, 4, 0.8, 0.5, N), F('slots', 'crate', -12.8, 8, 1.4, 1.4, 1.2), F('slots', 'crate', 12.9, 8.6, 1.2, 1.6, 0.9),
];
/** «Сто грамм» внутри барабана бетономешалки: свод радиусом 4,4 на оси в 3 м над полом (BAR_VAULT) сходится с полом у стен z = ±3,2.
 *  Стойка вдоль северного бока, три стола с ящиками-сиденьями, печка, место чистильщика */
export const BAR_VAULT = { r: 4.4, axis: 3 };
const BAR_TABLES: [number, number][] = [[-4.6, 1.7], [3.6, 1.7], [4.9, -1.4]], BAR_STOOLS = [-3.8, -2.3, -0.8, 0.7], BAR_STOOL_Z = -0.75, SEAT = 0.95;
const bar: HallFurn[] = [
  F('bar', 'mixer', -1.4, -1.6, 6.6, 0.9, 1.12), F('bar', 'shelf', -1.4, -2.95, 6.6, 0.5, 2.4),
  ...BAR_STOOLS.map(x => F('bar', 'stool', x, BAR_STOOL_Z, 0.36, 0.36, 0.75)),
  ...BAR_TABLES.flatMap(([x, z]) => [F('bar', 'table', x, z, 1.3, 1.3, 0.78), ...[-1, 1].map(k => F('bar', 'seat', x + k * SEAT, z, 0.44, 0.44, 0.44, k < 0 ? E : W))]),
  F('bar', 'barrel', -6.3, -2.6, 0.9, 0.9, 1.1), F('bar', 'barrel', 6.4, -2.5, 0.9, 0.9, 1.1), F('bar', 'stove', 6.3, 1.9, 1, 1, 1.2), F('bar', 'shine', -6.2, -0.6, 1, 1.2, 1.5, E),
];
/** Стойки с канатом у лифтов вестибюля: по сторонам прохода к каждой кабине (местные x, z) */
const SPIRE_ROPES: [number, number][] = [-11.4, 11.4].flatMap(x => [-1, 1].map((s): [number, number] => [x + s * 1.45, -11.9]));
const spire: HallFurn[] = [
  // стойка дежурного Дирекции: орех, мраморная столешница (вид — SpireHalls.tsx); по бокам от мозаики — кабины лифта (LIFT_CABS)
  F('spire', 'sdesk', 0, -10.6, 7, 1.2, 1.15),
  ...[-9.5, -3.4, 2.7, 8.8].flatMap(z => [F('spire', 'scol', -7.4, z, 1.1, 1.1, 13), F('spire', 'scol', 7.4, z, 1.1, 1.1, 13)]),
  F('spire', 'guard', -4.6, -12.6, 1, 1, 2.6), F('spire', 'guard', 4.6, -12.6, 1, 1, 2.6), F('spire', 'guard', -4, 13, 1, 1, 2.6, E), F('spire', 'guard', 4, 13, 1, 1, 2.6, W),
  F('spire', 'sbench', -12.8, -4, 1, 4, 0.5, E), F('spire', 'sbench', -12.8, 4, 1, 4, 0.5, E), F('spire', 'sbench', 12.8, -4, 1, 4, 0.5, W), F('spire', 'model', 10.8, 6, 3, 3, 1.1), F('spire', 'ribbon', -10.8, 10, 2.6, 1, 1.1),
  F('spire', 'tub', -12.8, 14.6, 1, 1, 1.2), F('spire', 'tub', 12.8, 14.6, 1, 1, 1.2),
  // очередь к лифтам: латунные стойки с бархатным канатом по бокам прохода; урны с песком у банкеток
  ...SPIRE_ROPES.map(([x, z]) => F('spire', 'srope', x, z, 0.14, 2.6, 0.95)), F('spire', 'surn', -12.9, -6.7, 0.44, 0.44, 0.75), F('spire', 'surn', 12.9, -6.7, 0.44, 0.44, 0.75),
];
const aurora: HallFurn[] = [
  F('aurora', 'sekach', -13, 13, 2.2, 2.2, 0.85), F('aurora', 'dice', 13, 13, 3.2, 2, 0.95), F('aurora', 'loto', 0, 9.6, 3.4, 1.1, 1.2),
  F('aurora', 'counter', -18.6, 13, 1, 6, 1.12, E), F('aurora', 'sofa', 18.8, 13, 1, 4, 0.5, W), F('aurora', 'phone', 19.8, 17.4, 0.3, 0.25, 1.5, W), F('aurora', 'tub', -6, 19, 1, 1, 1.2), F('aurora', 'tub', 6, 19, 1, 1, 1.2),
  F('aurora', 'stage', 0, -19, 26, 9.4, 1), F('aurora', 'wing', -16.6, -19, 6.6, 9.4, 9), F('aurora', 'wing', 16.6, -19, 6.6, 9.4, 9), F('aurora', 'prompter', 0, -13.9, 1.6, 0.8, 0.8),
  ...[-9, -6.4, -3.8, -1.2, 1.4].flatMap(z => [F('aurora', 'seats', -9.2, z, 13, 0.8, 0.5, N), F('aurora', 'seats', 9.2, z, 13, 0.8, 0.5, N)]),
];
/** 45-й этаж Шпиля: «Солнце-1» за стеклом, стойка с Регулятором, рычаг у западной стены, ЭВМ «Распорядитель» */
const sun: HallFurn[] = [
  F('sun', 'reactor', 0, -8.2, 6.4, 4, 6.4), F('sun', 'lever', -6.9, 0.5, 1, 1.8, 1.1, E), F('sun', 'dirpost', 6.6, -1, 1, 1.8, 1.1, W), F('sun', 'armchair', -4.4, 4.7, 0.9, 0.9, 1.1, 0, false), F('sun', 'teatable', -2.9, 4.9, 0.7, 0.7, 0.6, 0, false),
  ...[-8.6, -5.4, 4, 7.2].map(z => F('sun', 'evm', -9.3, z, 0.9, 2.8, 2.5, E)), ...[-8.6, -5.4, 3, 6.2].map(z => F('sun', 'evm', 9.3, z, 0.9, 2.8, 2.5, W)),
];
/** «Орбита»: столы со скатертями вдоль панорамного окна на севере, бар у восточной стены, эстрада с роялем в юго-западном углу,
 *  перед ней танцевальный круг, у лифта — диваны и конторка метрдотеля. Шампанское — пока внизу жгут покрышки (вид — SpireHalls.tsx) */
export const ORBITA_TABLES: [number, number][] = [...[-13, -6.5, 0, 6.5, 13].map((x): [number, number] => [x, -9.6]), ...[-9.75, -3.25, 3.25, 9.75].map((x): [number, number] => [x, -3.6]), [-4.6, 2.8], [5.4, 2.8]];
/** Эстрада: угол у южной и западной стен, высота 0,4 — на неё заступают; рояль из салуна Ржавого Брода (на нём играют), банкетка к югу */
export const ORBITA_STAGE = { x: -13.4, z: 10.875, w: 8.7, d: 5.75, h: 0.4 }, ORBITA_PIANO: [number, number] = [-14.2, 10.2];
const orbita: HallFurn[] = [
  ...ORBITA_TABLES.flatMap(([x, z]) => [F('orbita', 'otable', x, z, 1.4, 1.4, 0.76), F('orbita', 'ochair', x, z - 0.95, 0.5, 0.5, 0.95), F('orbita', 'ochair', x, z + 0.95, 0.5, 0.5, 0.95, N)]),
  F('orbita', 'ochamp', 0.4, 2.8, 1.5, 1.5, 1.05),
  F('orbita', 'obar', 15.6, 6, 1, 8, 1.12, W), F('orbita', 'oshelf', 17.5, 6, 0.6, 8, 2.6, W),
  F('orbita', 'ostage', ORBITA_STAGE.x, ORBITA_STAGE.z, ORBITA_STAGE.w, ORBITA_STAGE.d, ORBITA_STAGE.h, 0, false), F('orbita', 'opiano', ORBITA_PIANO[0], ORBITA_PIANO[1], 2.5, 1.5, 1.45),
  F('orbita', 'odrums', -11, 12.6, 1.6, 1.3, 1.4), F('orbita', 'ospeaker', -9.7, 13.1, 0.7, 0.55, 1.75), F('orbita', 'ospeaker', -17.2, 8.6, 0.55, 0.7, 1.75), F('orbita', 'omic', -11.6, 9.2, 0.3, 0.3, 1.9),
  F('orbita', 'obooth', -4, 12.8, 4, 1, 0.5, N), F('orbita', 'obooth', 4, 12.8, 4, 1, 0.5, N), F('orbita', 'ococktail', -4, 11.6, 0.8, 0.8, 0.4), F('orbita', 'ococktail', 4, 11.6, 0.8, 0.8, 0.4),
  F('orbita', 'opodium', 2.4, 10.6, 0.7, 0.5, 1.1),
  // уголок с креслами между баром и лифтом: курят, ждут столик
  ...[[9, 7], [10, 11.3]].flatMap(([x, z]) => [F('orbita', 'olounge', x - 1.4, z, 1, 1, 0.9, E), F('orbita', 'olounge', x + 1.4, z, 1, 1, 0.9, W), F('orbita', 'ococktail', x, z, 0.8, 0.8, 0.4)]),
  F('orbita', 'tub', -17.2, -13, 1, 1, 1.2), F('orbita', 'tub', 17.2, -13, 1, 1, 1.2), F('orbita', 'tub', -17.2, 3, 1, 1, 1.2), F('orbita', 'tub', 17.2, 12.9, 1, 1, 1.2),
];
/** Квартира 58: время остановилось. Кресло у окна (в нём тот, кто ждал), стол с письмами, кровать, книжный шкаф, напольные часы на 9:47 */
const apt58: HallFurn[] = [
  F('apt58', 'body', -3.4, -6.3, 0.9, 0.9, 1.1, N), F('apt58', 'aside', -2.2, -6.2, 0.56, 0.46, 0.55),
  F('apt58', 'writing', 5.6, -6.6, 2, 0.9, 0.76), F('apt58', 'abed', 6.7, 3.6, 2.0, 0.95, 0.7, W), F('apt58', 'aside', 7.3, 2.3, 0.56, 0.46, 0.55), F('apt58', 'ashelf', 7.4, -1.6, 0.58, 1.38, 2.06, W),
  F('apt58', 'aclock', 3.2, -7.5, 0.62, 0.45, 2.2), F('apt58', 'sofa', -7.4, 1, 1, 3, 0.5, E), F('apt58', 'acoffee', -5.9, 1, 1, 1, 0.4), F('apt58', 'apwall', 3.8, 4.7, 0.16, 6, 3.18), F('apt58', 'acoats', -2, 7.5, 1.3, 0.36, 0.45),
  F('apt58', 'otable', -1.2, 2.6, 1.4, 1.4, 0.76), F('apt58', 'ochair', -2.15, 2.6, 0.5, 0.5, 0.95, E), F('apt58', 'ochair', -0.25, 2.6, 0.5, 0.5, 0.95, W),   // завтрак на двоих
  F('apt58', 'radio', -7.5, 5.6, 0.6, 1, 1.1, E), F('apt58', 'tub', -7.3, -7.3, 0.8, 0.8, 1.2),
];
/** «Здоровье»: радоновые ванны за ширмами, стойка, грузовой лифт в северной стене — он едет вниз полный */
const clinic: HallFurn[] = [
  F('clinic', 'reception', 0, -2, 5, 1, 1.1),
  ...[-8.4, -3.6, 3.6, 8.4].map(x => F('clinic', 'bath', x, 6.4, 1.2, 2.4, 0.7)),
  ...[-6, 0, 6].map(x => F('clinic', 'screen', x, 6.4, 0.1, 2.6, 1.8)),
  F('clinic', 'cot', -9.8, -6, 2.1, 0.9, 0.7, E), F('clinic', 'cot', -9.8, -9, 2.1, 0.9, 0.7, E), F('clinic', 'flift', 6, -11.1, 3.6, 1.2, 3.2),
  F('clinic', 'medcab', -11.4, -3.4, 0.5, 1.6, 2, E), F('clinic', 'medcab', -5.8, -11.4, 1.8, 0.5, 2), F('clinic', 'medcab', -1.4, -11.4, 1.8, 0.5, 2), F('clinic', 'drip', -8.4, -5.2, 0.4, 0.4, 1.9), F('clinic', 'drip', -8.4, -8.2, 0.4, 0.4, 1.9), F('clinic', 'gurney', 3.2, -7.4, 2, 0.8, 0.85, 0.12),
  F('clinic', 'bench', 10.8, 0, 1, 4, 0.5, W), F('clinic', 'tub', 10.9, 10.9, 1, 1, 1.2), F('clinic', 'tub', -10.9, 10.9, 1, 1, 1.2),
];
/** Подземный цех под клиникой: конвейер, верстаки, нары. Здесь должники собирают «Открытие» */
const tseh: HallFurn[] = [
  F('tseh', 'conveyor', 0, -3, 24, 1.4, 1), ...[-8, 0, 8].map(x => F('tseh', 'workbench', x, 2.4, 3, 1, 0.9)),
  ...[-10, -4.6, 1.6, 9].map(x => F('tseh', 'press', x, -5, 1.6, 1.2, 2.5)),
  ...[-12, -8, -4].map(x => F('tseh', 'bunk', x, 9.6, 2, 3.2, 1.9)), F('tseh', 'breaker', 16.5, -6, 0.6, 1.2, 1.8, W),
  F('tseh', 'foremandesk', 10, 9.6, 2.4, 1, 0.8), F('tseh', 'flift', -9, -11.1, 3.6, 1.2, 3.2),
  F('tseh', 'crate', 14, 9.8, 1.4, 1.4, 1.2), F('tseh', 'crate', 15.6, 8, 1.2, 1.2, 0.9), F('tseh', 'barrel', 16, 11, 0.9, 0.9, 1.1),
];
/** Дом № 7: «дом-автомат» Баргузиных — кухня-робот, стена-телевизор, бассейн во дворе за стеклом */
const house7: HallFurn[] = [
  F('house7', 'kitchen', -8, -8.2, 6, 0.8, 0.95), F('house7', 'dtable', -7, -3.6, 1.4, 1.4, 0.76), F('house7', 'tvwall', 4, -8.5, 6, 0.4, 2.4),
  F('house7', 'sofa', 4, -4.6, 4, 1, 0.5, N), F('house7', 'pool', 7, 4.2, 8, 5, 0.3, 0, false), F('house7', 'bed', -8.6, 5.6, 2, 2.2, 0.55, E),
  F('house7', 'floorlamp', 1.4, -5.2, 0.35, 0.35, 1.75), F('house7', 'floorlamp', -11.3, 3.6, 0.35, 0.35, 1.75),
  F('house7', 'wardrobe', -11.4, 1.4, 0.7, 1.8, 2.2, E), F('house7', 'tub', 11.3, -8.3, 0.8, 0.8, 1.2), F('house7', 'tub', -0.6, 8.3, 0.8, 0.8, 1.2),
];
/** Лачуга Лиды Воронец: одна комната на пятерых. Нары, печка-бочка, стол из двери */
const shack: HallFurn[] = [
  F('shack', 'bunk', -4.6, -2.4, 2, 3.2, 1.9), F('shack', 'cot', 4.4, -3.8, 2.1, 0.9, 0.5), F('shack', 'stove', 4.6, 2.6, 1, 1, 1.2),
  F('shack', 'doortable', 0, -1.6, 1.8, 0.9, 0.72), F('shack', 'crate', -4.8, 3.6, 1, 1, 0.8), F('shack', 'barrel', 1.6, -4.2, 0.7, 0.7, 0.9),
];
/** «Подкова» (#128): четыре «одноруких бандита» вдоль западной стены (свои барабаны и рычаг, CasinoGames), стол костей с крупье-роботом
 *  из списанных, ломберный стол для очка на ящиках, касса за решёткой у двери, бочки и ящики. Игры — казино «Автоматика» (жетоны те же) */
const podkova: HallFurn[] = [
  ...[-4.2, -2.5, -0.8, 0.9].map(z => F('podkova', 'slot', -6.1, z, 0.9, 1, 2, E)),
  F('podkova', 'dice', 2.6, -3.6, 3.2, 1.9, 0.95), F('podkova', 'bot', 4.7, -3.6, 0.8, 1.8, 2.1),
  F('podkova', 'table', 3.0, 2.0, 1.3, 1.3, 0.76), ...[[1.9, 2.0], [4.1, 2.0], [3.0, 0.9]].map(([x, z]) => F('podkova', 'stool', x, z, 0.45, 0.45, 0.75)),
  F('podkova', 'pkassa', 4.9, 5.3, 2.6, 0.8, 1.1, N), F('podkova', 'barrel', -6.2, 4.9, 0.7, 0.7, 0.9), F('podkova', 'crate', -5.1, 5.1, 1, 1, 0.8), F('podkova', 'crate', -6.1, -5.3, 1.1, 0.9, 1.1),
];
export const HALL_FURN: Record<HallId, HallFurn[]> = { cosmos, slots, bar, spire, aurora, sun, orbita, apt58, clinic, tseh, house7, shack, podkova };

const T = 0.5, B = (x: number, z: number, w: number, d: number, h: number, kind: BoxKind = 'wall'): Box => ({ x, z, w, d, h, kind });
const shell = (h: Hall): Box[] => { const w = h.x1 - h.x0, d = h.z1 - h.z0, cz = (h.z0 + h.z1) / 2; return [B(h.cx, h.z0, w + T, T, h.h), B(h.cx, h.z1, w + T, T, h.h), B(h.x0, cz, T, d, h.h), B(h.x1, cz, T, d, h.h)]; };
const turned = (f: HallFurn): Box => B(f.x, f.z, f.w, f.d, f.h, f.t === 'column' || f.t === 'rocket' ? 'pillar' : f.t === 'cash' || f.t === 'desk' || f.t === 'counter' ? 'desk' : 'prop');

// ——— лифт Шпиля: две кабины в вестибюле, по одной в «Орбите» и в машинном зале (docs/locations/progress-audit/shpil.md) ———
/** Кабина: x — середина дверей, z — плоскость дверей, dir — куда смотрят двери (+1 — на юг), floor — этаж на табло.
 *  Все кабины одинаковые изнутри: пока двери закрыты, игрок переезжает из одной в другую незаметно — без затемнения */
export interface LiftCab { id: string; hall: HallId; x: number; z: number; dir: 1 | -1; floor: number }
/** Размеры кабины внутри (w × d × h), ширина проёма, толщина стенок и высота портала */
export const CAB = { w: 2.0, d: 2.2, h: 2.6, door: 1.2, t: 0.15, top: 3.3 };
const cab = (id: string, hall: HallId, x: number, dir: 1 | -1, floor: number): LiftCab => ({ id, hall, x: HALLS[hall].cx + x, z: dir > 0 ? HALLS[hall].z0 + T / 2 + CAB.d : HALLS[hall].z1 - T / 2 - CAB.d, dir, floor });
export const LIFT_CABS: Record<'spireW' | 'spireE' | 'orbita' | 'sun', LiftCab> = { spireW: cab('spireW', 'spire', -11.4, 1, 1), spireE: cab('spireE', 'spire', 11.4, 1, 1), orbita: cab('orbita', 'orbita', 0, -1, 40), sun: cab('sun', 'sun', 0, -1, 45) };
/** Точка на оси кабины: k метров перед дверями (минус — внутри) */
export const cabAt = (c: LiftCab, k: number): [number, number] => [c.x, c.z + c.dir * k];
/** Где жать кнопку вызова и где стоять, выйдя из кабины */
export const CAB_CALL = 0.9, CAB_OUT = 1.2;
/** Стенки кабины: бока до стены зала и щёки портала по сторонам от проёма */
const cabBoxes = (c: LiftCab): Box[] => { const side = CAB.w / 2 + CAB.t / 2, cz = c.z - c.dir * (CAB.d - CAB.t) / 2, jw = (CAB.w + 2 * CAB.t - CAB.door) / 2;
  return [B(c.x - side, cz, CAB.t, CAB.d + CAB.t, CAB.top, 'frame'), B(c.x + side, cz, CAB.t, CAB.d + CAB.t, CAB.top, 'frame'), ...[-1, 1].map(s => B(c.x + s * (CAB.door / 2 + jw / 2), c.z + c.dir * CAB.t / 2, jw, CAB.t, CAB.top, 'frame')),
    // двери кабины: в пустую кабину пешком не войти — только вызвав лифт (E)
    B(c.x, c.z - c.dir * 0.04, CAB.door, 0.08, CAB.h, 'frame')]; };
/** Эстрада «Орбиты» — плита: на неё заступают с пола, как на ступень */
const OS = ORBITA_STAGE, SPIRE_BOXES: Box[] = [{ ...B(HALLS.orbita.cx + OS.x, OS.z, OS.w, OS.d, OS.h, 'prop'), slab: true }];
/** Стулья у стола «Секач» (вид — ZavtraHalls.tsx chair): по кругу на 1,45 м, четверть оборота на место; со стороны −z стоит крупье — там стула нет */
export const SEKACH_SEATS = [0, 1, 3].map(k => k * Math.PI / 2), SEKACH_CHAIR_R = 1.45;
/** Коробка стула: сиденье и спинка (спинка на 0,23 м дальше от стола), в осях стола f.yaw */
const sekachChairs = (f: HallFurn): Box[] => f.t !== 'sekach' ? [] : SEKACH_SEATS.map(a => { const r = SEKACH_CHAIR_R + 0.1, q = a + f.yaw; return B(f.x + Math.sin(q) * r, f.z + Math.cos(q) * r, 0.62, 0.62, 1.2, 'prop'); });
const A = HALLS.aurora;
export const HALL_BOXES: Box[] = [
  ...HALL_LIST.flatMap(shell), ...HALL_LIST.flatMap(h => HALL_FURN[h.id].filter(f => f.solid).map(turned)), ...HALL_LIST.flatMap(h => HALL_FURN[h.id].flatMap(sekachChairs)), ...Object.values(LIFT_CABS).flatMap(cabBoxes), ...SPIRE_BOXES,
  // «Аврора»: стена между фойе и залом, два прохода
  B(A.cx, 7, 17, T, A.h), B(A.x0 + 3.5, 7, 7, T, A.h), B(A.x1 - 3.5, 7, 7, T, A.h),
];
/** Проёмы внутри залов (для вида): x, z, ширина */
export const HALL_DOORS: [number, number, number][] = [[A.cx - 10.75, 7, 4.5], [A.cx + 10.75, 7, 4.5]];
export const HALL_REGIONS = [
  ...HALL_LIST.filter(h => h.id !== 'aurora').map(h => ({ id: `hall_${h.id}`, x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1 })),
  { id: 'hall_aurora', x0: A.x0, x1: A.x1, z0: 7, z1: A.z1 }, { id: 'hall_aurora2', x0: A.x0, x1: A.x1, z0: A.z0, z1: 7, door: [A.cx - 10.75, 7] as [number, number], out: [0, 1] as [number, number] },
];

/** Где в залах можно сесть (packages/shared/src/chairs.ts берёт их в общий список): табуреты баров, рояль «Космоса», свободные ящики у столов «Ста грамм» */
const sitAt = (h: HallId, x: number, z: number, yaw: number, hh: number, o: Partial<Chair> = {}): Chair => ({ x: HALLS[h].cx + x, z, yaw, h: hh, ...o });
export const HALL_CHAIRS: Chair[] = [
  ...COSMOS_STOOLS.map(z => sitAt('cosmos', 15, z, E, 0.8, { name: 'табурет' })),
  sitAt('cosmos', COSMOS_PIANO[0] + 1.2, COSMOS_PIANO[1], W, 0.51, { y: STAGE_H, piano: true, name: 'рояль' }),
  ...BAR_STOOLS.map(x => sitAt('bar', x, BAR_STOOL_Z, N, 0.75, { name: 'табурет' })),
  // ящики у столов: первый стол — Аркаша на западном, второй занят гостями, третий свободен
  sitAt('bar', BAR_TABLES[0][0] + SEAT, BAR_TABLES[0][1], W, 0.44, { name: 'ящик' }), ...[-1, 1].map(k => sitAt('bar', BAR_TABLES[2][0] + k * SEAT, BAR_TABLES[2][1], k < 0 ? E : W, 0.44, { name: 'ящик' })),
];

// ——— точки E ———
const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
/** Z13: куски последней плёнки Лучинского — у кого лежат и по какому флагу найдены. Одно описание для сервера, окна Шпиля и журнала */
export const TAPE_PARTS: { id: string; flag: string; name: string; where: string; got: string }[] = [
  { id: 'machine_hall', flag: 'z13_punch', name: 'Перфолента из машинного зала', where: '45-й этаж, столик у кресла', got: 'Тут он спорит сам с собой про ворота.' },
  { id: 'erast', flag: 'z13_erast', name: 'Семейная плёнка Эраста', where: 'Спросите Эраста Вольного в театре «Аврора» про прадеда', got: 'Прадед Эраста держал ему микрофон.' },
  { id: 'guide7', flag: 'z02_done', name: 'Запись репетиции', where: 'Пройдите экскурсию Ларисы Павловны до конца', got: 'Она лежала в путеводителе, на гибкой пластинке.' },
  { id: 'veta', flag: 'z11_song', name: 'Последний куплет «Утра»', where: 'Уговорите Вету из «Космоса» спеть его', got: 'Вета помнит слова, которых в нотах нет.' },
];
const I = (id: string, name: string, [x, z]: [number, number], r: number, to?: [number, number]): Interactable => ({ id, name, x, z, r, hold: 0, stages: ST, place: true, ...(to ? { to } : {}) });
const L = (h: HallId, x: number, z: number): [number, number] => [HALLS[h].cx + x, z];
/** Куда входят и откуда выходят: у двери в южной стене */
const inside = (h: HallId): [number, number] => [HALLS[h].cx, HALLS[h].z1 - (h === 'bar' ? 1.9 : 3.6)], leave = (h: HallId): [number, number] => [HALLS[h].cx, HALLS[h].z1 - 1];
/** Дом № 7 — седьмой в первом ряду Квартала; лачуга Лиды — у главной улицы Сто первого, дверь к дороге */
export const HOUSE7 = FUTURE_HOUSES[6];
/** Вход на плато: точка у павильона и сторона двери (−1 — дверь к северу от точки) */
const GATES: [HallId, string, string, [number, number], 1 | -1][] = [
  ['cosmos', 'zavtra_p_casino', 'Казино «Космос»: войти', [P.cosmos.x, P.cosmos.z + P.cosmos.d / 2 + 2.4], -1],
  ['slots', 'zavtra_p_slots', 'Зал игровых автоматов: войти', [P.automatics.x, P.automatics.z - P.automatics.d / 2 - 2.4], 1],
  ['bar', 'zavtra_p_bar', 'Бар «Сто грамм»: войти', [P.bar.x, P.bar.z - P.bar.d / 2 - 2.2], 1],
  ['spire', 'zavtra_p_spire', 'Шпиль Прогресса: войти в вестибюль', [P.spire.x, P.spire.z + P.spire.d / 2 + 2.4], -1],
  ['aurora', 'zavtra_p_aurora', 'Театр «Аврора»: войти', [P.aurora.x, P.aurora.z + P.aurora.d / 2 + 2.4], -1],
  ['clinic', 'zavtra_p_clinic', 'Клиника «Здоровье»: войти', [P.health.x, P.health.z + P.health.d / 2 + 2.4], -1],
  ['house7', 'zavtra_p_house7', 'Дом № 7: позвонить и войти', [HOUSE7[0] - 3, HOUSE7[1] + P.houses.d / 2 + 2.2], -1],
  ['shack', 'zavtra_p_shack', 'Лачуга Воронец: войти', LIDA_DOOR, 1],
  ['podkova', 'zavtra_p_podkova', 'Казино «Подкова»: войти', [PODKOVA_DOOR[0], PODKOVA_DOOR[1] + 1.3], -1],
];
/** Столы: подошёл, нажал E — окно сразу на этой игре. Имя точки: zavtra_t_<казино>_<игра>_<номер> */
export const tableOf = (id: string): { casino: string; game: string } | null => { const m = /^zavtra_t_([a-z]+)_([a-z]+)_\d+$/.exec(id); return m ? { casino: m[1], game: m[2] } : null; };
const table = (casino: string, game: string, n: number, name: string, at: [number, number], r = 1.6) => I(`zavtra_t_${casino}_${game}_${n}`, name, at, r);
/** Каждый автомат — свой стол: подошёл к нему, E — плашка ставки, рычаг крутит его барабаны (баг #141). at — где стоит игрок, лицом к автомату */
// «Подкова» — та же «Автоматика» (жетоны общие), номера её автоматов с 41
export const SLOT_MACHINES = (['cosmos', 'slots', 'podkova'] as const).flatMap(hall => HALL_FURN[hall].filter(f => f.t === 'slot').map((f, k) => ({
  id: `zavtra_t_${hall === 'cosmos' ? 'cosmos' : 'automatics'}_slots_${k + 1 + (hall === 'podkova' ? 40 : 0)}`, hall, f, at: [f.x + Math.sin(f.yaw) * 0.85, f.z + Math.cos(f.yaw) * 0.85] as [number, number] })));
const LC = LIFT_CABS;
export const HALL_INTERACT: Interactable[] = [
  ...GATES.map(([h, id, name, [x, z], s]) => I(id, name, pw(x, z + s * 0), h === 'bar' ? 2.2 : 2.6, inside(h))),
  ...GATES.map(([h, , , [x, z], s]) => I(`zh_out_${h}`, h === 'bar' || h === 'shack' || h === 'podkova' ? 'Выйти на улицу Сто первого' : 'Выйти на улицу', leave(h), 1.7, pw(x, z - s * 1.2))),
  // Шпиль наверх: левая кабина — «Орбита» (40-й), лестница из машинного зала — квартира 58 (код на двери)
  I('zh_up_orbita', 'Лифт: 40-й этаж, ресторан «Орбита»', cabAt(LC.spireW, CAB_CALL), 1.5, cabAt(LC.orbita, CAB_OUT)), I('zh_out_orbita', 'Лифт: вниз, в вестибюль', cabAt(LC.orbita, CAB_CALL), 1.5, cabAt(LC.spireW, CAB_OUT)),
  { ...I('zh_up_58', 'Служебная лестница: 58-й этаж', L('sun', 7.6, 9.6), 1.6, L('apt58', 0, 5.2)), needs: 'm11_947' }, I('zh_out_58', 'Лестница: вниз, в машинный зал', L('apt58', 0, 7.2), 1.5, L('sun', 7.6, 8.4)),
  // клиника: грузовой лифт в цех и обратно
  { ...I('zh_flift_down', 'Грузовой лифт: вниз', L('clinic', 6, -9.8), 1.8, L('tseh', -9, -8.6)), needs: 'z10_job' }, I('zh_flift_up', 'Грузовой лифт: наверх, в клинику', L('tseh', -9, -9.8), 1.8, L('clinic', 6, -8.6)),
  I('zh_drink_orbita', 'Ужин «Лунная дорожка» за 40 жетонов', L('orbita', 14.6, 6), 1.8),
  I('zq_punch', 'Перфолента на столике: переписать', L('sun', -2.9, 5.7), 1.3),
  I('zq_recorder', 'Диктофон: послушать', L('apt58', -2.2, -5.2), 1.4), { ...I('zq_letters', 'Письма на столе: взять', L('apt58', 5.6, -5.6), 1.4), gone: 'z13_letters' },
  { ...I('zq_ledger', 'Шкаф Баргузиных: взять Книгу должников', L('house7', -10.6, 1.4), 1.3), needs: 'z03_heard', gone: 'z03_book' },
  { ...I('zq_breaker', 'Рубильник конвейера: выключить', L('tseh', 15.6, -6), 1.5), needs: 'z10_job', gone: 'z10_home' },
  table('cosmos', 'roulette', 1, 'Рулетка: сыграть', L('cosmos', -10.5, -3.2)), table('cosmos', 'roulette', 2, 'Рулетка: сыграть', L('cosmos', -10.5, 5.8)),
  table('cosmos', 'blackjack', 1, 'Стол «Очко»: сыграть', L('cosmos', 8.6, -3.2)), table('cosmos', 'blackjack', 2, 'Стол «Очко»: сыграть', L('cosmos', 8.6, 5.8)),
  table('cosmos', 'sekach', 1, 'Стол «Секач»: сесть против Скарлетт', L('cosmos', 14.6, 13)),
  ...SLOT_MACHINES.map(m => I(m.id, m.hall === 'cosmos' ? 'Автомат «Спутник»: сыграть' : 'Автомат: сыграть', m.at, 1.15)),
  I('zh_drink_cosmos', 'Бар «Невесомость»: коктейль за 5 жетонов', L('cosmos', 14.1, -5.7), 1.8),
  table('automatics', 'race', 1, 'Электроипподром: поставить на рысака', L('slots', 0, -4.5), 2.4), table('automatics', 'dice', 1, 'Кости: бросить', L('slots', 8.8, -6.2), 1.3),
  table('automatics', 'dice', 2, '«Подкова», кости: бросить', L('podkova', 0.4, -3.6), 1.3),
  I('zh_drink_bar', 'Налить сто грамм за 10 крышек', L('bar', -1.4, -0.4), 1.6),
  { ...I('zh_director', 'Мозаика: поговорить с Директором', L('spire', 0, -9), 2), npc: 'zh_director' },
  table('aurora', 'sekach', 1, 'Стол «Секач»: сыграть', L('aurora', -13, 15)), table('aurora', 'dice', 1, 'Кости «Зарики»: бросить', L('aurora', 13, 14.8)), table('aurora', 'sportloto', 1, '«Спортлото-2077»: купить билет', L('aurora', 0, 10.9)),
  I('zh_up_sun', 'Лифт: машинный зал, 45-й этаж', cabAt(LC.spireE, CAB_CALL), 1.5, cabAt(LC.sun, CAB_OUT)), I('zh_out_sun', 'Лифт: вниз, в вестибюль', cabAt(LC.sun, CAB_CALL), 1.5, cabAt(LC.spireE, CAB_OUT)),
  { ...I('zq_tank', 'Люк топливного бака ракеты', L('cosmos', 3.2, 0), 1.3), hold: 4, needs: 'z11_heard', gone: 'z11_done' },
  { ...I('zq_orders', 'Верстак Ладыги: взять книгу заказов', L('slots', LADYGA_BENCH[0] + 0.6, LADYGA_BENCH[1]), 1.5), needs: 'z08_heard', gone: 'z08_book' },
  I('zh_drink_aurora', 'Буфет: сироп за 5 жетонов', L('aurora', -17.2, 13), 1.7), { ...I('zq_phone', 'Телефон-автомат: снять трубку', L('aurora', 19.2, 17.4), 1.3), needs: 'z07_s2', gone: 'z07_s3' },
  { ...I('zq_scripts', 'Суфлёрская будка: взять сценарий труппы', L('aurora', 0, -13.1), 1.2), needs: 'z07_heard', gone: 'z07_scripts' }, I('zh_ramp', 'Рампа: выступить перед залом', L('aurora', 4, -12.6), 1.8),
];

// ——— сцены переходов: шаг в дверь и из двери ———
type V = [number, number, number];
/** Лифт Шпиля: вошёл, повернулся к дверям, двери закрылись, кабина едет (табло, тряска, гул), на месте двери открылись — вышел.
 *  Всё вместе не дольше четырёх секунд: дольше держать игрока на месте скучно */
const cabRide = (a: LiftCab, b: LiftCab, label: string): Ride => { const v = (c: LiftCab, k: number): V => { const [x, z] = cabAt(c, k); return [x, 0, z]; };
  return { in: 2.75, out: 1.2, stay: 1.7, wait: 0.4, from: [v(a, 0.3), v(a, -CAB.d / 2)], to: [v(b, -CAB.d / 2), v(b, 0.3), v(b, CAB_OUT)], pose: 'walk', face: a.dir > 0 ? 0 : Math.PI, face2: b.dir > 0 ? 0 : Math.PI, cab: { floors: [a.floor, b.floor] }, label }; };
/** Какая кабина откуда и куда везёт: двери и табло обеих — по сцене (SpireLift.tsx) */
export const CAB_RIDES: Record<string, [from: keyof typeof LIFT_CABS, to: keyof typeof LIFT_CABS]> = { zh_up_orbita: ['spireW', 'orbita'], zh_out_orbita: ['orbita', 'spireW'], zh_up_sun: ['spireE', 'sun'], zh_out_sun: ['sun', 'spireE'] };
const lift = (a: [number, number], az: number, b: [number, number], bz: number, label: string): Ride => ({ in: 1.6, out: 1.4, from: [[a[0], 0, a[1]], [a[0], 0, a[1] + az]], to: [[b[0], 0, b[1] + bz], [b[0], 0, b[1]]], pose: 'walk', label });
const PIT_OUT = L('cosmos', 3.1, 1), pit0 = (y: number): [number, number, number] => { const [x, z] = pw(PIT_GRATE[0], PIT_GRATE[1]); return [x, y, z]; };
export const HALL_RIDES: Record<string, Ride> = {
  // Z11: из решётки у ракеты — по скобам вниз и вверх, под люк бака, мимо зала с охраной
  zq_pit: { in: 2.2, out: 1.8, from: [[...pit0(0)], [...pit0(-1.9)]], to: [[PIT_OUT[0], -1.8, PIT_OUT[1]], [PIT_OUT[0], 0, PIT_OUT[1]]], pose: 'climb', label: 'Пусковая шахта · под ракету' },
  zh_up_orbita: cabRide(LC.spireW, LC.orbita, 'Лифт Шпиля · 40-й этаж'), zh_out_orbita: cabRide(LC.orbita, LC.spireW, 'Лифт Шпиля · вестибюль'),
  zh_up_58: lift(L('sun', 7.6, 9.4), 1, L('apt58', 0, 5.2), 1.6, 'Служебная лестница · 58-й этаж'), zh_out_58: lift(L('apt58', 0, 6.8), 1, L('sun', 7.6, 8.4), -1.2, 'Лестница · машинный зал'),
  zh_flift_down: lift(L('clinic', 6, -9.6), -1, L('tseh', -9, -8.6), 1.6, 'Грузовой лифт · вниз'), zh_flift_up: lift(L('tseh', -9, -9.6), -1, L('clinic', 6, -8.6), 1.6, 'Грузовой лифт · клиника'),
  zh_up_sun: cabRide(LC.spireE, LC.sun, 'Лифт Шпиля · 45-й этаж'), zh_out_sun: cabRide(LC.sun, LC.spireE, 'Лифт Шпиля · вестибюль'), ...Object.fromEntries(GATES.flatMap(([h, id, , [x, z], s]): [string, Ride][] => {
  const [gx, gz] = pw(x, z), a = inside(h), b = HALLS[h].z1, out: [number, number] = [gx, gz - s * 1.2], v = (px: number, pz: number): V => [px, 0, pz];
  return [
    [id, { in: 1.5, out: 1.3, from: [v(gx, gz + s * 1.4), v(gx, gz + s * 2.6)], to: [v(a[0], b - 0.9), v(a[0], b - 2), v(...a)], pose: 'walk', label: HALLS[h].name }],
    [`zh_out_${h}`, { in: 1.3, out: 1.3, from: [v(a[0], b - 0.8), v(a[0], b + 0.4)], to: [v(gx, gz + s * 1.6), v(gx, gz + s * 0.2), v(...out)], pose: 'walk', label: h === 'bar' ? 'Сто первый километр' : 'Выставка «Прогресс»' }],
  ];
})) };

// ——— люди ———
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.1, mood: 'calm', ...o });
export interface HallDweller { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk: true; /** виден только по флагу */ show?: string; gone?: string; /** сидит: высота сиденья, м */ sit?: number; idle?: string }
const D = (id: string, name: string, h: HallId, x: number, z: number, yaw: number, look: NpcLook, o: { show?: string; gone?: string; sit?: number } = {}): HallDweller => ({ id: `zh_${id}`, name, x: HALLS[h].cx + x, z, yaw, look, talk: true, ...o, ...(o.sit ? { idle: 'sit' } : {}) });
export const HALL_DWELLERS: HallDweller[] = [
  D('scarlett', 'Скарлетт «Сияние»', 'cosmos', 14.6, 9.2, 0, K('f', 1, 'Hair_Long', '#b84a2a', '#94a3b8', '#38bdf8', { mood: 'smile', height: 1.04 })),
  D('veta', 'Вета Звонарёва', 'cosmos', 4.8, -10.8, 0.4, K('f', 5, 'Hair_Long', '#d8d2c4', '#334155', '#e2e8f0')),
  D('ladyga', 'Мастер Самсон Ладыга', 'slots', 4.4, -9.6, 0, K('m', 2, 'Hair_Buzzed', '#4a4540', '#4f3b28', '#22c55e', { beard: true, build: 0.8, dirt: 0.6 })),
  D('arkasha', 'Чистильщик Аркаша', 'bar', BAR_TABLES[0][0] - SEAT, BAR_TABLES[0][1], E, K('m', 5, 'Hair_SimpleParted', '#8a8478', '#5a4a3a', '#c9a227', { mood: 'smile', height: 0.95, build: 0.3, dirt: 0.8 }), { sit: 0.44 }),
  D('zoya', 'Барменша Зоя Бетон', 'bar', -1.4, -2.38, 0, K('f', 2, 'Hair_BuzzedFemale', '#2a1a12', '#6a6f72', '#e0702a', { mood: 'stern', build: 0.8, dirt: 0.5 })),
  D('osya', 'Букмекер Ося Каплун', 'slots', -1.4, -9.8, 0, K('m', 1, 'Hair_SimpleParted', '#2a2016', '#6a4a2a', '#e0b040', { mood: 'smile', build: 0.35, height: 0.94 }), { gone: 'z05_nina' }),
  D('pryadko', 'Ростислав Прядко', 'aurora', 18.6, 13, W, K('m', 0, 'Hair_SimpleParted', '#6a5a48', '#3a4a3a', '#c9a227', { build: 0.65, mood: 'worried', height: 0.98 }), { sit: 0.45, gone: 'z07_gone' }),
  D('erast', 'Эраст Вольный', 'aurora', -13, 11, 0, K('m', 1, 'Hair_Long', '#1c1816', '#6b1d2f', '#f59e0b', { mood: 'smile', height: 1.02 })),
  // второй ряд: разговоры — legends/progress.ts
  D('maitre', 'Метрдотель Эдуард', 'orbita', 14.6, 4.6, W, K('m', 0, 'Hair_SimpleParted', '#d8d2c4', '#1d2430', '#e8dfc8', { height: 1.04, build: 0.3 })),
  D('smolina', 'Доктор Белла Смолина', 'clinic', 0, -3.2, N, K('f', 0, 'Hair_SimpleParted', '#c49a4a', '#e8dfc8', '#9ad4bd', { mood: 'calm' })),
  D('kostya_t', 'Костя Воронец', 'tseh', 6.4, -1.6, N, K('m', 2, 'Hair_Buzzed', '#4a3a2a', '#4a3d30', '#7a6650', { dirt: 0.9, build: 0.3, height: 0.97, mood: 'worried' }), { gone: 'z10_home' }),
  D('osya_t', 'Ося Каплун', 'tseh', -8, 3.6, N, K('m', 1, 'Hair_SimpleParted', '#2a2016', '#4a3d30', '#7a6650', { mood: 'worried', build: 0.35, height: 0.94, dirt: 0.7 }), { show: 'z05_nina', gone: 'z05_free' }),
  D('gluhar', 'Старшина цеха Глухарёв', 'tseh', 10, 8.6, 0, K('m', 3, 'Hair_Buzzed', '#3a3a3a', '#3e4f66', '#c39a3e', { build: 0.9, beard: true, mood: 'stern' })),
  D('barguzina', 'Ирина Баргузина', 'house7', -5.8, -3.2, E, K('f', 1, 'Hair_Long', '#2a1810', '#5e8c86', '#d9ccae', { mood: 'smile' })),
  D('kostya', 'Костя Воронец', 'shack', 3.2, 1.6, W, K('m', 2, 'Hair_Buzzed', '#4a3a2a', '#4a3d30', '#7a6650', { dirt: 0.9, build: 0.3, height: 0.97, mood: 'worried' }), { show: 'z10_home' }),
  D('lida', 'Лида Воронец', 'shack', 0.4, -0.2, N, K('f', 2, 'Hair_SimpleParted', '#4a3a2a', '#5a4a3a', '#8a7a5a', { dirt: 0.7, mood: 'worried', build: 0.35 })),
];
/** Гости залов: только вид, без разговоров. anim — поза */
export interface HallGuest { x: number; z: number; yaw: number; anim: 'idle' | 'talk' | 'sit' | 'dance'; look: NpcLook; y?: number; show?: 'evening' }
const G = (h: HallId, x: number, z: number, yaw: number, anim: HallGuest['anim'], look: NpcLook, o: Partial<HallGuest> = {}): HallGuest => ({ x: HALLS[h].cx + x, z, yaw, anim, look, ...o });
export const HALL_GUESTS: Record<HallId, HallGuest[]> = {
  cosmos: [
    G('cosmos', -12.2, -3.2, N, 'idle', K('m', 1, 'Hair_SimpleParted', '#3a2a1a', '#2b2f3a', '#d8c8a0')), G('cosmos', -8.8, -3.2, N, 'talk', K('f', 2, 'Hair_Long', '#2a1810', '#8a2a4a', '#ffd86a', { mood: 'smile' })),
    G('cosmos', -12.3, 5.9, N, 'talk', K('m', 3, 'Hair_Buzzed', '#1a1a1a', '#5a4a2a', '#c9a227', { build: 0.9, mood: 'worried' })), G('cosmos', 10, 5.8, N, 'idle', K('m', 0, 'Hair_Long', '#c8c0b0', '#3a4a5a', '#a8dfd0', { beard: true })),
    G('cosmos', 10, -3.2, N, 'talk', K('f', 0, 'Hair_SimpleParted', '#c49a4a', '#2a5a4a', '#e8d7b0', { mood: 'smile' })), G('cosmos', -17.8, -6.6, W, 'idle', K('m', 2, 'Hair_SimpleParted', '#4a3a2a', '#6a3a2a', '#d8c8a0', { mood: 'worried' })),
  ],
  slots: [G('slots', -5.4, -1.4, W, 'idle', K('m', 1, 'Hair_Buzzed', '#5a3a1a', '#4a5a3a', '#c9b28a')), G('slots', 8.6, 3.6, W, 'idle', K('f', 3, 'Hair_Long', '#1a1210', '#7a3a5a', '#e8d7b0')), G('slots', -2.6, -4.2, N, 'talk', K('m', 4, 'Hair_Buzzed', '#1a1a1a', '#3a3a4a', '#e0702a', { build: 0.8, mood: 'smile' }))],
  bar: [G('bar', BAR_TABLES[1][0] + SEAT, BAR_TABLES[1][1], W, 'sit', K('m', 2, 'Hair_Buzzed', '#2a1a12', '#4a3a2a', '#8a7a5a', { beard: true, dirt: 0.9, build: 0.9 })), G('bar', BAR_TABLES[1][0] - SEAT, BAR_TABLES[1][1], E, 'sit', K('f', 1, 'Hair_Long', '#6a3a1a', '#5a4a3a', '#a8a080', { dirt: 0.8 })), G('bar', 1.6, -0.55, N, 'idle', K('m', 0, 'Hair_Long', '#e0d8c8', '#3a4a3a', '#8a8a6a', { dirt: 0.8, height: 0.95 }))],
  spire: [G('spire', -3, 3, 0.6, 'talk', K('f', 1, 'Hair_SimpleParted', '#a86a3a', '#3a5a7a', '#e8d7b0', { mood: 'smile' })), G('spire', -2, 4.2, -2.4, 'idle', K('m', 2, 'Hair_SimpleParted', '#2a2016', '#5a5a5a', '#c9a227'))],
  aurora: [
    G('aurora', -14.6, 14.8, N, 'idle', K('m', 1, 'Hair_SimpleParted', '#1a1a1a', '#2a2a3a', '#d8c8a0')), G('aurora', 14.6, 14.9, N, 'talk', K('f', 0, 'Hair_Long', '#d8a050', '#8a3a4a', '#ffd86a', { mood: 'smile' })),
    ...[[-12, -6.4], [-7, -3.8], [-4.4, -9], [4, -6.4], [9, -3.8], [12, -9]].map(([x, z], i) => G('aurora', x, z, N, 'sit', K(i % 2 ? 'f' : 'm', i % 4, i % 2 ? 'Hair_Long' : 'Hair_Buzzed', ['#2a1a10', '#8a5a2a', '#c8b890'][i % 3], ['#3a4a6a', '#6a3a4a', '#4a5a3a'][i % 3], '#d8c8a0'), { show: 'evening' })),
    ...[[-4.5, -17.6], [0, -18.6], [4.5, -17.6]].map(([x, z], i) => G('aurora', x, z, 0, 'dance', K('f', i, 'Hair_Long', ['#b84a2a', '#1a1210', '#e0c080'][i], '#c22a4a', '#ffd86a', { mood: 'smile' }), { y: 1, show: 'evening' })),
  ],
  sun: [],
  orbita: [
    ...[[-13, -10.5, 0], [-13, -8.7, N], [0, -10.5, 0], [6.5, -8.7, N], [-3.25, -4.5, 0], [-3.25, -2.7, N], [9.75, -4.5, 0]].map(([x, z, y], i) =>
      G('orbita', x, z, y, 'sit', K(i % 2 ? 'f' : 'm', i % 3, i % 2 ? 'Hair_Long' : 'Hair_SimpleParted', ['#2a1a10', '#c49a4a', '#d8d2c4'][i % 3], ['#2b2f3a', '#6b1d2f', '#e8dfc8', '#3e4f66'][i % 4], '#e0b040', { mood: 'smile' }))),
    G('orbita', 14.2, 4.4, E, 'idle', K('m', 1, 'Hair_SimpleParted', '#1a1a1a', '#e8dfc8', '#1d2430')), G('orbita', 13.9, 8.2, E, 'talk', K('f', 0, 'Hair_Long', '#e0c080', '#6b1d2f', '#e0b040', { mood: 'smile' })),
  ],
  apt58: [],
  clinic: [G('clinic', -9.8, -6, E, 'sit', K('m', 0, 'Hair_SimpleParted', '#c8c0b0', '#e8dfc8', '#9ad4bd', { build: 0.8 }), { y: 0.2 }), G('clinic', 10.6, -1, W, 'sit', K('f', 1, 'Hair_Long', '#6a3a1a', '#3a5a7a', '#e8d7b0'))],
  tseh: [
    ...[-10, -5, 0, 5, 10].map((x, i) => G('tseh', x, -1.6, N, 'idle', K(i % 2 ? 'f' : 'm', (i + 2) % 5, 'Hair_Buzzed', '#2a1a12', '#5a4a3a', '#7a6650', { dirt: 0.9, mood: 'worried', build: 0.3 }))),
    ...[-8, 0, 8].map((x, i) => G('tseh', x, 3.4, N, 'idle', K(i % 2 ? 'm' : 'f', i, 'Hair_Buzzed', '#4a3a2a', '#4a3d30', '#7a6650', { dirt: 0.9, mood: 'worried', build: 0.3 }))),
  ],
  house7: [G('house7', -4.6, -6.2, E, 'idle', K('f', 0, 'Hair_Long', '#c49a4a', '#b8644e', '#e8dfc8', { mood: 'smile' }))],
  podkova: [
    G('podkova', -5.2, -2.5, W, 'idle', K('m', 3, 'Hair_Buzzed', '#3a2a1a', '#4a3d30', '#7a6650', { dirt: 0.7, build: 0.4 })),
    G('podkova', -5.2, 0.9, W, 'idle', K('f', 1, 'Hair_Long', '#5a3a2a', '#7a3a4a', '#c9b28a', { dirt: 0.5, mood: 'worried' })),
    G('podkova', 2.0, 2.9, E, 'talk', K('m', 0, 'Hair_SimpleParted', '#2a1a10', '#3e3a30', '#8a7a5a', { dirt: 0.6, beard: true })),
    G('podkova', 4.1, 2.9, W, 'idle', K('m', 2, 'Hair_Buzzed', '#1a1210', '#5a4a3a', '#a89584', { dirt: 0.8, build: 0.7 })),
    G('podkova', 1.2, -2.2, N, 'idle', K('f', 4, 'Hair_SimpleParted', '#2a1810', '#5d7a48', '#d8c8a0', { dirt: 0.4 })),
  ],
  shack: [G('shack', -4.6, -1.6, E, 'sit', K('f', 2, 'Hair_Long', '#2a1810', '#5a4a3a', '#8a7a5a', { dirt: 0.8, height: 0.7 }), { y: 1 }), G('shack', -4.4, -3.4, E, 'sit', K('m', 2, 'Hair_Buzzed', '#2a1810', '#4a3d30', '#8a7a5a', { dirt: 0.9, height: 0.6 }), { y: 0.1 })],
};

// ——— разговоры (новые, без озвучки) ———
const say = (who: string) => (text: string, options?: DlgOption[], end?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const dir = say('Директор'), sc = say('Скарлетт «Сияние»'), ve = say('Вета Звонарёва'), la = say('Мастер Самсон Ладыга'), ar = say('Чистильщик Аркаша'), zo = say('Барменша Зоя Бетон'), er = say('Эраст Вольный'), pr = say('Ростислав Прядко');
export const HALL_DIALOGS: Record<string, Record<string, DlgNode>> = {
  zh_director: {
    start: dir('Подойдите ближе, товарищи. Не бойтесь, глаза у меня только с виду строгие. Чем Выставка может быть вам полезна?', [
      { text: 'Мы нашли письма Галине в квартире 58.', ok: 'letters', needFlag: 'z13_letters', hideFlag: 'z13_dir' }, { text: 'Книга должников Баргузиных: проценты больше самих долгов.', ok: 'ledger', needFlag: 'z03_book', hideFlag: 'z03_done' }, { text: 'Книга заказов Ладыги: Артель вооружает всю долину.', ok: 'armory', needFlag: 'z08_book', hideFlag: 'z08_done' }, { text: 'Кто вы такой?', ok: 'who' }, { text: 'Что здесь можно делать?', ok: 'what' }, { text: 'Почему часы на Шпиле стоят?', ok: 'clock' }, { text: 'Нам нужен Регулятор из реактора.', ok: 'reg', needFlag: 'm11_key', hideFlag: ['m11_rest_ok', 'm11_regulator'] }, { text: 'До свидания.', ok: 'bye', hideFlag: 'm11_key' }]),
    // Z08, развязка В: Директор закрывает Оружейную палату Артели
    armory: dir('Колесо, Союз, Орден. Одни и те же ящики, одни и те же бирки. Устав Выставки, раздел «Мирный труд»: Оружейная палата закрывается сегодня. Мастер Ладыга остаётся при автоматах. Пусть чинит то, что не стреляет.', undefined, 'z08_closed'),
    // Z03: Книга Баргузиных по Уставу Выставки — займы отменены, Книга остаётся в Дирекции
    ledger: dir('Покажите. …Сорок взяла, сто восемьдесят отдала, должна двести. Устав Выставки, раздел «Торговля», пункт четыре: заём между гостями — не больше десятой части сверху за год. Займы Баргузиных отменяю. Книга останется в Дирекции, а вам от Выставки триста жетонов за бдительность.', undefined, 'z03_law'),
    // Z13: Директор узнаёт почерк. Он машина с голосом Лучинского — помнит, как тот писал, но не что (docs/locations/progress-v2.md)
    letters: dir('…Это его почерк. Мой почерк. Я помню, как он держал перо, а самих писем не помню: эту память он мне не оставил.', [
      { text: 'Он остался, чтобы город светил. Вы держите слово за него.', ok: 'letters_word' }, { text: 'Вы не он. Вы машина с его голосом.', ok: 'letters_machine' }]),
    letters_word: dir('Значит, всё сходится. В девять сорок семь он закончил запись, а я начал работать. Отвезите письма туда, где их прочтут. Мне читать их нельзя: я начну отвечать.', undefined, 'z13_dir'),
    letters_machine: dir('Машина с его голосом, да. Но гостей встречаю я, а не он, и ленточку перережу я. Отвезите письма туда, где их прочтут. А я подожду миллионного посетителя.', undefined, 'z13_dir'),
    reg: dir('По инструкции обязан сообщить: без него солнце не держится. Инструкцию писала сама Галина Сергеевна. Я её берегу. И город берегу.', [
      { text: 'Вы обещали людям, что всё будет хорошо. Сдержите слово хоть на одну ночь.', ok: 'rest', needFlag: 'm11_947' },
      { text: 'Погасите рекламу. Клинике и воротам света хватит.', check: { skill: 'Красноречие', req: 60 }, ok: 'rest', fail: 'noreg' },
      { text: 'Почему на Шпиле всегда 9:47?', ok: 'clock', hideFlag: 'm11_947' }, { text: 'Мы подумаем.', ok: 'bye' }]),
    noreg: dir('Погасить рекламу? Товарищи, это же Выставка. Что я скажу гостям? Спросите меня о чём-нибудь другом.', [{ text: 'Почему на Шпиле всегда 9:47?', ok: 'clock', hideFlag: 'm11_947' }, { text: 'Мы подумаем.', ok: 'bye' }]),
    rest: dir('…В девять сорок семь я тоже мог погасить свет и отправить всех домой. Хорошо. Сегодня санитарный день. Берите экспонат. Клиника и ворота останутся со светом.', undefined, 'm11_rest'),
    who: dir('Генеральный директор Выставки, Аркадий Лучинский. Некоторые говорят, что я машина. Некоторые завидуют: машина не опаздывает.', [{ text: 'Вам больше двухсот лет.', ok: 'age' }, { text: 'Понятно. Ещё вопрос.', ok: 'start' }]),
    age: dir('Двести двадцать с небольшим. Я просто очень жду гостей. Нужен миллион, и тогда я перережу ленточку.', [{ text: 'А если миллиона не будет?', ok: 'never' }, { text: 'Ещё вопрос.', ok: 'start' }]),
    never: dir('Тогда… тогда подождём ещё. Вы ведь зайдёте завтра?', [{ text: 'Зайдём.', ok: 'bye' }]),
    what: dir('Играть можно в «Космосе», «Авроре» и «Автоматике». Жетоны меняет Сберкасса у Арки. На верхние этажи Шпиля ведут два лифта слева и справа от меня: там видно, куда вас пускают.', [{ text: 'Какие тут правила?', ok: 'rules' }, { text: 'Ещё вопрос.', ok: 'start' }]),
    rules: dir('Не драться, не мусорить, платить жетонами. И ещё: после двадцати трёх гости уходят, а город моет полы.', [{ text: 'Ещё вопрос.', ok: 'start' }]),
    clock: dir('Часы? Часы идут. Сейчас девять сорок семь. Всегда девять сорок семь. Давайте сменим тему, мои дорогие.', [{ text: 'Что случилось в 9:47?', check: { skill: 'Красноречие', req: 45 }, ok: 'secret', fail: 'shy' }, { text: 'Ладно, сменим.', ok: 'start' }]),
    secret: { ...dir('Я сказал людям, что всё будет хорошо. По громкой связи, красиво. А потом записи нет. Спросите на пятьдесят восьмом этаже. Я туда не смотрю.', [{ text: 'Сдержите слово хоть сегодня. Отдайте Регулятор.', ok: 'rest', needFlag: 'm11_key', hideFlag: ['m11_rest_ok', 'm11_regulator'] }, { text: 'Спасибо за честность.', ok: 'bye' }]), mark: 'm11_947' },
    shy: dir('Видите ли, это… технический перерыв. Спросите что-нибудь весёлое.', [{ text: 'Ещё вопрос.', ok: 'start' }]),
    bye: dir('Приятного будущего! Ленточку не трогайте.', undefined, 'bye'),
  },
  zh_scarlett: {
    start: sc('Новые лица и пустые карманы. Мой любимый сорт гостей. Хотите сыграть или поговорить?', [{ text: 'Турнир арендаторов. Мы хотим пятое кресло.', ok: 'tour', needFlag: 'z04_heard', hideFlag: ['z04_seat', 'z04_done'] }, { text: 'Как тут выиграть?', ok: 'win' }, { text: 'Вы хозяйка «Космоса»?', ok: 'own' }, { text: 'Витрина под ракетой пустая. Где экспонат?', ok: 'reg', needFlag: 'm11_case', hideFlag: 'm11_key' }, { text: 'Мы осмотримся.', ok: 'bye' }]),
    reg: sc('Наконец-то кто-то прочёл табличку. Знаю, где он. Обыграйте меня в «Секач» или поставьте всё на зеро и выиграйте. Не умеете играть, тогда четыреста жетонов. Или удивите меня.', [
      { text: 'Мы уже выиграли у вас.', ok: 'won', needFlag: 'm11_beat' },
      { text: 'Вета рассказала про девочку со шваброй.', ok: 'girl', needFlag: 'm11_hint' },
      { text: 'Вам самой интересно, что Директор скажет в темноте.', check: { skill: 'Красноречие', req: 45 }, ok: 'talked', fail: 'cold', hideFlag: 'm11_hint' },
      { text: 'Отдать жетоны, сколько есть.', ok: 'pay' }, { text: 'Мы вернёмся.', ok: 'bye', hideFlag: ['m11_beat'] }]),
    cold: sc('Почти. Вы попали в тему, но не в меня. Играйте или платите.', [{ text: 'Отдать жетоны, сколько есть.', ok: 'pay' }, { text: 'Мы уже выиграли у вас.', ok: 'won', needFlag: 'm11_beat' }, { text: 'Мы вернёмся.', ok: 'bye' }]),
    pay: sc('Можно частями. Я не банк, проценты не беру.', undefined, 'm11_pay'),
    won: sc('Помню. Смело сыграли. Слушайте: сорок лет назад у Директора треснул регулятор в реакторе. Запасного не было, зато был экспонат. Город держится на чужой детали. Забирайте.', undefined, 'm11_won'),
    talked: sc('Интересно. Ещё как. Сорок лет назад у Директора треснул регулятор в реакторе. Запасного не было, зато был экспонат. С тех пор город держится на чужой детали. Забирайте.', undefined, 'm11_talked'),
    girl: sc('…Вета болтает. Да, я мыла этот пол, когда его вынимали из витрины ночью. Директор просил прощения у пустого стекла. Регулятор в реакторе под городом. Берите, только Вету не трогайте.', undefined, 'm11_talked'),
    win: sc('Уйти вовремя. В день отсюда уносят не больше пяти тысяч, дальше кассир извиняется, а охрана провожает. «Секач» честнее рулетки: там вы играете против лица, а не против колеса.', [{ text: 'А если жульничать?', ok: 'cheat' }, { text: 'Учтём.', ok: 'bye' }]),
    cheat: sc('Тогда не попадайтесь. Я выросла в Сто первом, дорогие мои: меня обманывали люди без обуви и с талантом.', [{ text: 'Учтём.', ok: 'bye' }]),
    own: sc('Ракета моя, стулья мои, долги ваши. Остальное принадлежит Директору, пока он работает.', [{ text: 'Пока работает?', ok: 'sun' }, { text: 'Красиво сказано.', ok: 'bye' }]),
    sun: sc('Под Шпилем старый реактор, и ему много лет. Больше я вам ничего не говорила.', [{ text: 'Мы ничего и не слышали.', ok: 'bye' }]),
    // Z04: финал турнира арендаторов — за её же столом; если обыграли её в M11 — сажает без взноса
    tour: sc('Пятое кресло пустует третий год. Взнос пятьсот жетонов, фишки турнирные, по две тысячи. Играем до последней фишки, вы против меня. Кто выиграл, тот и сидит в Совете.', [
      { text: 'Вы обещали место без отбора — мы уже обыграли вас в «Космосе».', ok: 'entry_free', needFlag: 'm11_scarlett_won', hideFlag: 'z04_ilya' },
      { text: 'Вот пятьсот жетонов.', ok: 'entry', hideFlag: ['z04_ilya', 'm11_scarlett_won'] }, { text: 'Мы сидим за Баргузиных.', ok: 'entry', needFlag: 'z04_ilya' }, { text: 'Позже.', ok: 'start' }]),
    entry_free: sc('Держу слово: кто обыграл меня раз, взнос не платит. Садитесь за мой стол, сыграем на кресло. И не смотрите на мой перстень, он не продаётся.', undefined, 'z04_entry'),
    entry: sc('Записала. Садитесь за мой стол, когда будете готовы. И не смотрите так на мой перстень, он не продаётся.', undefined, 'z04_entry'),
    bye: sc('Удачи. Она вам понадобится раньше, чем вы думаете.', undefined, 'bye'),
  },
  zh_veta: {
    start: ve('Здравствуйте. Вы не знаете, какая сегодня луна? Я пою про неё каждый вечер, а сама не видела с весны.', [{ text: 'Сегодня красивая.', ok: 'moon' }, { text: 'Вы поёте тут давно?', ok: 'long' }, { text: 'Кто забрал экспонат из витрины?', ok: 'case', needFlag: 'm11_case', hideFlag: 'm11_key' }, { text: 'Как играет Скарлетт?', ok: 'ring', needFlag: 'z04_heard', hideFlag: 'z04_tell' }, { text: 'Что в ракете, кроме ракеты?', ok: 'tank', hideFlag: 'z11_heard' },
      { text: 'Нам нужен ваш последний куплет.', ok: 'song', needFlag: 'z11_heard', hideFlag: ['z11_song', 'z11_done'] }, { text: 'Не будем мешать.', ok: 'bye' }]),
    // Z11 «Ограбление „Космоса“»: казна Синдиката в топливном баке. Вета давно хочет, чтобы Скарлетт осталась без него
    tank: { ...ve('Казна. Скарлетт держит выручку Синдиката в топливном баке, на ферме ракеты. Люк у основания, замок кодовый. Войти мимо охраны зала нельзя, но у «Космоса» есть боковая дверь, а под ракетой — старая пусковая шахта.', [{ text: 'А вам-то что?', ok: 'why' }, { text: 'Запомним.', ok: 'bye' }]), mark: 'z11_heard' },
    why: ve('Двадцать лет я пою ей «Утро». Последний куплет берегла на Открытие. Спою его вам: три минуты весь зал будет смотреть на сцену, даже охрана. Скарлетт тоже. Она его любит.', [{ text: 'Нам нужен ваш последний куплет.', ok: 'song' }, { text: 'Подумаем.', ok: 'bye' }]),
    song: ve('Скажите, когда. Как возьмётесь за люк, я начну. Охрана придёт слушать, она всегда приходит. На сорок пять секунд, дальше у меня кончается куплет.', undefined, 'z11_song'),
    case: { ...ve('Тише. Той ночью тут была девочка со шваброй, лет десяти, из Сто первого. Она всё видела и никому не сказала. Теперь она носит серебряное платье и берёт с гостей жетоны. Скажите ей про швабру.', [{ text: 'Спасибо, Вета.', ok: 'bye' }]), mark: 'm11_hint' },
    moon: ve('Вот и славно. Значит, не вру. Садитесь ближе к сцене, там кресла качаются: бар не зря зовут «Невесомостью».', [{ text: 'Спасибо.', ok: 'bye' }]),
    long: ve('Дольше, чем стоит эта ракета. Публика меняется, песни нет. Последний куплет «Утра» я берегу: спою, когда перережут ленточку.', [{ text: 'Мы бы послушали.', ok: 'bye' }]),
    // Z04: повадка Скарлетт — только у тех, кто знает про турнир
    ring: { ...ve('Скарлетт? Когда к ней приходит Секач, она перестаёт крутить перстень. Двадцать лет смотрю. Смотрите на руки, а не на платье: платьем она и берёт.', [{ text: 'Спасибо, Вета.', ok: 'bye' }]), mark: 'z04_tell' },
    bye: ve('Выигрывайте понемногу. Кто выигрывает сразу, тот не дослушивает.', undefined, 'bye'),
  },
  zh_ladyga: {
    start: la('Руками не трогать, рычагами дёргать. Автоматы мои, вот этими пальцами перебраны. Вопросы?', [{ text: 'Они честные?', ok: 'fair' }, { text: 'Что за бега на табло?', ok: 'race' }, { text: 'У «Бурана» под крышкой приёмник. Ося рулит забегами.', ok: 'buran', needFlag: 'z05_clue', hideFlag: 'z05_done' }, { text: 'Чем заменить Регулятор в реакторе?', ok: 'adapter', needFlag: 'm11_key', hideFlag: ['m11_adapter', 'm11_regulator'] }, { text: 'Говорят, у вас есть средство от лица.', ok: 'tonic', needFlag: 'z04_heard' }, { text: 'Что за Кубок Ладыги в Яме?', ok: 'cup', hideFlag: 'z06_heard' }, { text: 'Что за ящики у вас под верстаком?', ok: 'arms', hideFlag: 'z08_heard' },
      { text: 'Нужен резак по толстому металлу.', ok: 'cutter', needFlag: 'z11_heard', hideFlag: ['z11_cutter', 'z11_done'] }, { text: 'Мы передумали. Давайте ящики.', ok: 'job', needFlag: 'z08_heard', hideFlag: ['z08_job', 'z08_done'] },
      { text: 'Ящики доставлены. Возьмём следующий обоз.', ok: 'again', needFlag: 'z08_all', hideFlag: 'z08_done' },
      { text: 'Мы видели книгу заказов. Переводите Артель на «Пахаря».', ok: 'plow', needFlag: 'z08_book', hideFlag: 'z08_done' }, { text: 'Дайте «Метёлку», будем собирать.', ok: 'gift', needFlag: 'z06_heard', hideFlag: ['z06_chassis', 'z06_done'] }, { text: 'Соберите робота из наших деталей.', ok: 'build', needFlag: 'z06_chassis', hideFlag: 'z06_done' }, { text: 'Вопросов нет.', ok: 'bye' }]),
    adapter: la('Значит, правда вынимаете. Тогда нужен переходник, иначе полгорода сядет. Шесть кусков стали, две электроники, два сервопривода. Работу дарю: мне в темноте паять не нравится.', [
      { text: 'Вот детали. Делайте.', ok: 'craft' }, { text: 'У нас есть кольцо от «Солнца-2».', ok: 'sun2', needFlag: 'm11_sun2' }, { text: 'Принесём.', ok: 'bye' }]),
    craft: la('Давайте сюда, посмотрю, что принесли.', undefined, 'm11_craft'),
    sun2: la('Ёлкина работа? Из Изделия? Тогда и паять нечего, встанет как родное.', undefined, 'm11_sun2'),
    fair: la('Железо не врёт. Как настроено, так и платит: чуть больше дому, чуть меньше вам. Зато общий джекпот растёт, пока его не сорвут.', [{ text: 'А бега?', ok: 'race' }, { text: 'Понятно.', ok: 'bye' }]),
    race: la('Рысаки: рама, колёса, четыре ноги. Перед ставкой осмотрите коня, Ремонт поможет. Изношенный сустав видно сразу, если знать, куда глядеть.', [{ text: 'А «Буран»?', ok: 'lane5', hideFlag: 'z05_done' }, { text: 'Спасибо за совет.', ok: 'bye' }]),
    lane5: { ...la('Пятую дорожку Ося чинит сам и меня к ней не пускает. Говорит, у «Бурана» нрав. Я в чужой нрав не лезу, у меня своих сорок автоматов.', [{ text: 'Понятно.', ok: 'start' }]), mark: 'z05_heard' },
    buran: la('Приёмник? В моём зале? …Вижу. Изолента, малая частота, Кешина работа с Толкучки. Ося, Ося. Сниму сейчас же, а на табло напишу честно: «Буран» — к восьми, сколько он и стоит.', undefined, 'z05_law'),
    // Z04: тоник «Каменное лицо» — на вечер прячет повадку игрока
    tonic: la('«Каменное лицо». Сам варю, пью перед разговором с начальством. Один вечер лицо как у автомата, ничего не выдаёт. Сто пятьдесят крышек.', [{ text: 'Беру.', ok: 'sold', pay: 150 }, { text: 'Дорого.', ok: 'start' }]),
    sold: la('Пейте перед самой игрой, не раньше. И не улыбайтесь: с непривычки трескается.', undefined, 'z04_tonic'),
    broke: la('Крышки вперёд. Я не Сберкасса.', [{ text: 'Понятно.', ok: 'start' }]),
    // Z06 «Железный ринг»: Кубок Ладыги по пятницам в Яме за Аркой. «Молот» три года не проигрывает, и мастеру это надоело
    cup: { ...la('Бои роботов. Внизу, в Яме, по пятницам. Мой «Молот» третий год чемпион, и мне это надоело: если его побьют, я узнаю, как. Дам вам шасси, старого уборщика «Метёлку», я с такого начинал. Руку и перфокарту ищите сами, за Аркой всё есть.', [{ text: 'Берём «Метёлку».', ok: 'gift' }, { text: 'Подумаем.', ok: 'start' }]), mark: 'z06_heard' },
    gift: la('Колёса крутятся, корпус целый, щётки я снял. Принесёте руку и карту — соберу тут же, на верстаке.', undefined, 'z06_chassis'),
    // Z11: резак для люка топливного бака. Ладыга не спрашивает зачем, но догадывается
    cutter: la('Резак есть. Режет люк от цистерны за минуту, только шумит, как трамвай на повороте. Триста крышек. Зачем — не говорите, я не спрашивал.', [{ text: 'Берём.', ok: 'cut', pay: 300 }, { text: 'Дорого.', ok: 'start' }]),
    cut: la('Баллон полный. Защитные очки в комплекте, глаза не в комплекте.', undefined, 'z11_cutter'),
    // Z08 «Оружейная палата»: ящики «запчастей» трём покупателям на караванном дворе, и каждый думает, что он один
    arms: { ...la('Запчасти. Шесть ящиков, по два трём покупателям, а те ждут на караванном дворе у станции. Вынести надо через Арку, а там железный с рамкой. Бирки не трогать, крышки не открывать. За каждую пару сто жетонов.', [{ text: 'Берёмся.', ok: 'job' }, { text: 'Не наше дело.', ok: 'start' }]), mark: 'z08_heard' },
    job: la('Вот накладная. Люди Короля Покрышек, лейтенант из Союза, интендант Ордена. Каждому по два. Они друг друга не знают, и не надо.', undefined, 'z08_job'),
    again: la('Каждую неделю шесть ящиков, каждую неделю шестьсот жетонов. Хорошая работа, тихая. Долина воюет, а мы при деле.', undefined, 'z08_everyone'),
    plow: la('«Пахаря»? Пахать железом, вместо того чтобы стрелять? …Стволы кормят, а роботы строят. Только строить на что? Дайте мне повод, и я подумаю.', undefined, 'z08_plow'),
    build: la('Выкладывайте, что принесли. Посмотрю, на что это железо годится против «Молота».', undefined, 'z06_build'),
    bye: la('Сломаете рычаг, несите сюда. Починю. И вас тоже, если надо.', undefined, 'bye'),
  },
  zh_arkasha: {
    start: ar('Ботиночки, товарищи! Чищу обувь, чищу совесть, слухи даром. Ну, почти.', [{ text: 'Какие слухи?', ok: 'r1' }, { text: 'Почему бар в бетономешалке?', ok: 'mix' }, { text: 'В другой раз.', ok: 'bye' }]),
    r1: ar('Говорят, на Колесе крупье боится магнитов. Наденьте железное кольцо и посмотрите, куда катится шарик.', [{ text: 'Ещё.', ok: 'r2' }, { text: 'Хватит.', ok: 'bye' }]),
    r2: ar('Говорят, в «Здоровье» есть грузовой лифт, который едет вниз полный, а вверх пустой. Я туда чистить не хожу.', [{ text: 'Ещё.', ok: 'r3' }, { text: 'Хватит.', ok: 'bye' }]),
    r3: ar('Говорят, по ночам «Петрушки» водят пьяных в комнату смеха. Утром те выходят трезвые и без денег. Дела посерьёзнее ищите на доске у печки.', [{ text: 'Спасибо, Аркаша.', ok: 'bye' }]),
    mix: ar('Город строили двести лет назад, да не достроили. Мешалка осталась. Зоя в ней сперва жила, потом наливала, а теперь и то и другое.', [{ text: 'А слухи?', ok: 'r1' }, { text: 'Понятно.', ok: 'bye' }]),
    bye: ar('Ходите чистыми!', undefined, 'bye'),
  },
  zh_zoya: {
    start: zo('Сто грамм десять крышек. Жетоны не беру, это деньги для тех, кто за стеной. Драться на улицу.', [{ text: 'Что слышно в Сто первом?', ok: 'news' }, { text: 'Кто тут сидит?', ok: 'who' }, { text: 'Мы просто зашли.', ok: 'bye' }]),
    news: zo('Хлеба мало, Гвоздь обещает стену повалить, доктор Ада лечит и ругается. Как обычно, только громче.', [{ text: 'А кто тут сидит?', ok: 'who' }, { text: 'Понятно.', ok: 'bye' }]),
    who: zo('Те, кого не пустили, и те, кого выпустили. Разницы к вечеру не видно.', [{ text: 'Понятно.', ok: 'bye' }]),
    bye: zo('Кружку верни на место.', undefined, 'bye'),
  },
  // Z07: атташе на диване в фойе «Авроры». Сцены «Знакомство» и «Спасение» играются с ним, звонок «Бравиной» — по телефону рядом
  zh_pryadko: {
    start: pr('Не сейчас, товарищи. Я считаю. Двадцать тысяч облигаций — это сколько лет в Элеваторе? Считаю второй раз, выходит то же самое.', [
      { text: 'Мы с юга. Покупаем павильон. Вы, слышно, тоже не здешний?', ok: 's1', needFlag: 'z07_join', hideFlag: ['z07_s1', 'z07_done'] },
      { text: 'Мы закроем ваш долг. Подпишите договор о культурном обмене.', ok: 's4', needFlag: 'z07_s3', hideFlag: ['z07_sus', 'z07_done'] },
      { text: 'Мы закроем ваш долг. Подпишите договор.', ok: 'sus', needFlag: 'z07_sus', hideFlag: 'z07_done' },
      { text: 'Вас обыграли нарочно. Вот сценарий Эраста.', ok: 'proof', needFlag: 'z07_scripts', hideFlag: 'z07_done' },
      { text: 'Что случилось?', ok: 'what' }, { text: 'Не будем мешать.', ok: 'bye' }]),
    what: pr('Проиграл. Тут, за «Секачом». Сначала играли наверняка, а потом не наверняка. Облигации казённые, Союз отправил меня купить на них павильон. Павильона нет, облигаций нет, а отчёт есть: комиссар Бравина ждёт его к утру.', [{ text: 'Сочувствуем.', ok: 'start' }]),
    s1: pr('С юга? Земляки! Садитесь, садитесь. Откуда именно?', [
      { text: 'С Нижнего рынка, у элеваторной ветки. Где пирожки с ливером.', ok: 's1ok', fail: 's1bad', check: { skill: 'Красноречие', req: 40 } },
      { text: 'Неважно откуда. Важно, сколько у нас денег.', ok: 's1bad' }]),
    s1ok: pr('С ливером у Гали! Господи, двадцать лет не ел. Слушайте, а вы правда покупаете павильон? Может, мне войти в долю…', undefined, 'z07_s1'),
    s1bad: pr('Странные вы южане. У нас про деньги говорят последними. Ну ладно, садитесь.', undefined, 'z07_s1x'),
    s4: pr('Культурный обмен… Если долг правда закрыт, я подпишу что угодно. Где?', [
      { text: 'Вот здесь, договор труппы.', ok: 'signed' },
      { text: 'Вот здесь. (подложить свой бланк)', ok: 'swap', needFlag: 'z07_scripts' },
      { text: 'Не подписывайте. Это спектакль, вот сценарий.', ok: 'proof', needFlag: 'z07_scripts' }]),
    signed: pr('Подписал. Знаете, мне даже легче. Как будто сдал экзамен, которого не учил.', undefined, 'z07_done_con'),
    swap: pr('Подписал. А почему тут ваши фамилии, а не театра? Впрочем, какая разница, лишь бы закрыли.', undefined, 'z07_outplay'),
    sus: pr('Нет. Земляки так не говорят, и облигации так не держат. Я ничего не подпишу. Пойду к Бравиной сам, пусть лучше она, чем вы.', undefined, 'z07_blown'),
    proof: pr('«Сцена третья. Звонок. Люся — комиссар Бравина»… Это же почерк… Это мои двадцать тысяч. Я ваш должник, товарищи. Союз не забудет.', undefined, 'z07_foiled'),
    bye: pr('Идите. Я ещё посчитаю.', undefined, 'bye'),
  },
  zh_erast: {
    start: er('Ах, публика! Фойе играет, зал смотрит, я страдаю. Чем обязан?', [{ text: 'Тот, на диване у буфета, давно так сидит?', ok: 'att', hideFlag: 'z07_heard' },
      { text: 'Мы передумали. Сыграем ваших южан.', ok: 'cast', needFlag: 'z07_heard', hideFlag: ['z07_join', 'z07_done'] },
      { text: 'Первая сцена сыграна. Что дальше?', ok: 's2', needFlag: 'z07_s1', hideFlag: ['z07_s2', 'z07_done'] },
      { text: 'А звонок когда?', ok: 's3', needFlag: 'z07_s2', hideFlag: ['z07_s3', 'z07_done'] },
      { text: 'Ваш прадед знал Лучинского?', ok: 'ded', needFlag: 'z13_heard', hideFlag: 'z13_erast' },
      { text: 'Когда представление?', ok: 'show' }, { text: 'Можно нам на сцену?', ok: 'stage' }, { text: 'Тут все актёры?', ok: 'fake' }, { text: 'Мы пойдём.', ok: 'bye' }]),
    ded: { ...er('Прадед носил за ним микрофон и термос. Дома осталась плёнка: семейный ужин, а на обороте Аркадий Семёнович репетирует речь. Нате, перепишите. Мы под неё двадцать лет котлеты жарим.', [{ text: 'Спасибо.', ok: 'bye' }]), mark: 'z13_erast' },
    show: er('Каждый вечер с семи до одиннадцати. Занавес, свет, танцы, Галочка в третьем ряду плачет. Вход свободный, выход через кассу.', [{ text: 'А нам выступить можно?', ok: 'stage' }, { text: 'Придём.', ok: 'bye' }]),
    stage: er('Вечером подойдите к рампе и нажмите на публику, то есть выступите. Раз в день зал бросает жетоны. Вдвоём платят больше: дуэт жалостнее.', [{ text: 'Попробуем.', ok: 'bye' }]),
    // Z07 «Карнавальная ночь»: атташе Союза проиграл труппе казённые облигации, Эрасту нужны ещё двое на роли «наследников с юга»
    att: { ...er('Третий вечер. Ростислав Прядко, атташе Союза Южных Общин. Проиграл за моим «Секачом» двадцать тысяч облигаций. Казённых. Между нами: стол был мой, и вечер был мой. Осталось десять тысяч и его подпись. Мне не хватает двух актёров: наследники с юга, приехали купить павильон.', [{ text: 'Мы в деле.', ok: 'cast' }, { text: 'Не наше дело.', ok: 'bye' }]), mark: 'z07_heard' },
    cast: er('Прекрасно. Сцена первая: подходите к нему как земляки. Он с Нижнего рынка в Ростове, это пригодится. Не переигрывайте, южане говорят медленно и про деньги последними.', undefined, 'z07_join'),
    s2: er('Ставка. Садитесь при нём за мой «Секач», ставите вот эту пачку, я проигрываю красиво. Облигации бутафорские, так что держите их, как деньги, а не как бумагу.', [{ text: 'Ставим.', ok: 's2ok', fail: 's2bad', check: { skill: 'Проворство', req: 40 } }, { text: 'Позже.', ok: 'bye' }]),
    s2ok: er('Видели, как он смотрел на пачку? Как собака на кость. Он наш.', undefined, 'z07_s2'),
    s2bad: er('Уголок у пачки загнулся, и он это видел. Ничего, сыграем дальше. Но второй раз так нельзя.', undefined, 'z07_s2x'),
    s3: er('Люся уже в будке за кулисами, она у нас комиссар Бравина. Когда он затоскует, снимите трубку телефона в фойе. Она позвонит сама.', [{ text: 'Понятно.', ok: 'bye' }]),
    fake: er('Половина. Вторая половина так думает про первую. Садитесь за «Секач», и я вам больше ничего не скажу.', [{ text: 'Запомним.', ok: 'bye' }]),
    bye: er('Аплодисменты оставьте на стуле.', undefined, 'bye'),
  },
};
/** Что звучит в залах само: певица «Космоса», конферансье «Авроры», приветствие Директора */
export const HALL_SOUNDS = {
  veta: ['Луна висит над плато, как медный грош, светит нашим, светит вашим, никого не разберёшь…', 'А теперь медленная. Кто проиграл, танцует первым.', 'Улыбайтесь, мальчики, в «Космосе» не грустят.'],
  erast: ['Почтеннейшая публика! Сегодня в программе любовь, разлука и ни одного настоящего выстрела!', 'Занавес! Свет на девушек! Вентилятор на занавес!', 'Следующий номер посвящается Галочке из третьего ряда!', 'Не бросайте на сцену бутылки, бросайте жетоны!', 'Антракта не будет: после антракта не все возвращаются!'],
  act: ['исполняет романс. Фальшиво, но с чувством.', 'читает со сцены «Правила посещения Выставки». Зал рыдает.', 'показывает фокус: крышка исчезла. Обратно не появилась.', 'танцует чечётку в армейских ботинках. Люстра звенит.'],
};

/** Где сесть в залах Шпиля (packages/shared/src/chairs.ts): банкетка рояля «Орбиты» на эстраде — на нём играют; свободные стулья у столов
 *  (где не сидит гость), кресла уголков и диваны-кабинки у лифта */
type SpireChair = { x: number; z: number; yaw: number; h: number; y?: number; piano?: boolean; name: string };
const taken = (x: number, z: number) => HALL_GUESTS.orbita.some(g => Math.hypot(g.x - x, g.z - z) < 0.3);
export const SPIRE_CHAIRS: SpireChair[] = [
  { x: HALLS.orbita.cx + ORBITA_PIANO[0], z: ORBITA_PIANO[1] + 1.2, yaw: Math.PI, h: 0.51, y: ORBITA_STAGE.h, piano: true, name: 'рояль' },
  ...HALL_FURN.orbita.filter(f => f.t === 'ochair' && !taken(f.x, f.z)).map(f => ({ x: f.x, z: f.z, yaw: f.yaw, h: 0.47, name: 'стул' })),
  ...HALL_FURN.orbita.filter(f => f.t === 'olounge').map(f => ({ x: f.x, z: f.z, yaw: f.yaw, h: 0.42, name: 'кресло' })),
  ...HALL_FURN.orbita.filter(f => f.t === 'obooth').flatMap(f => [-1, 1].map(k => ({ x: f.x + k, z: f.z - 0.08, yaw: f.yaw, h: 0.46, name: 'диван' }))),
];
