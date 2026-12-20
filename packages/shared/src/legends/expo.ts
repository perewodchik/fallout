// Въезд в город «Прогресс» только на машине и по пропуску (решение Р1, docs/locations/progress-v2.md).
// Внизу, в долине, — КПП «Серпантин»: шлагбаум поперёк проезда под Аркой-ладонями, будка, сержант Выставки, пешие у обочины.
// Наверху, на плато, — верхний пост у ворот Серпантина: оттуда машина спускается обратно, без машины везёт служебный грузовик.
// Машина подъехала к шлагбауму → сервер (apps/server/src/legends/Expo.ts) проверяет пропуск у всех в машине → затемнение
// «Серпантин» → машина с людьми стоит наверху. Здесь — зоны, точки, пропуска, люди и их разговоры; вид — apps/client/src/ExpoGate.tsx
import type { Box } from '../world.ts';
import type { DlgNode, NpcLook } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import { PLATEAU_X0, PLATEAU } from './plateau.ts';
import { serpDriveTime, SERP_FADE } from './serpentine.ts';
import { EXPO_CAMP, faceFire } from './expoEntry.ts';
/** Верхний пост стоит у западного края плато, на главной улице Сто первого: всё — от края и от улицы */
const TX = PLATEAU_X0 + PLATEAU.edge.x0, TZ = PLATEAU.road.z;

type P = [number, number];
/** Зона на земле: машина (её центр) внутри — значит, стоит у шлагбаума */
export interface ExpoZone { x0: number; x1: number; z0: number; z1: number }
export const inExpoZone = (z: ExpoZone, x: number, y: number) => x > z.x0 && x < z.x1 && y > z.z0 && y < z.z1;

/** Нижний КПП в долине: шлагбаум в проёме между пилонами Арки (x = 1446, z 344,5…355,5) */
export const EXPO_KPP = {
  x: 1446, z0: 344.5, z1: 355.5,
  /** Машина въехала сюда с запада — сержант смотрит пропуск */
  car: { x0: 1437, x1: 1446.5, z0: 345.2, z1: 354.8 } as ExpoZone,
  /** Пеший подошёл к шлагбауму — окрик */
  foot: { x0: 1439, x1: 1446.5, z0: 344.5, z1: 355.5 } as ExpoZone,
  /** Будка сержанта у южной стены, окошко — на проезд */
  booth: [1442.4, 341.6] as P,
  /** Куда ставим машину, спустившись с плато: носом на запад, в долину */
  back: { x: 1434, z: 350, yaw: Math.PI / 2 },
};
/** Верхний пост на плато у ворот Серпантина (местные метры плато: x — от PLATEAU_X0) */
export const EXPO_TOP = {
  /** Машина въехала сюда — едет вниз */
  car: { x0: TX, x1: TX + 13, z0: TZ - 1, z1: TZ + 7.5 } as ExpoZone,
  /** Куда ставим машину, поднявшись: на улице Сто первого, носом на восток, к Арке */
  up: { x: TX + 36, z: TZ + 2.5, yaw: -Math.PI / 2 },
  /** Пешие, которых отвёз вниз служебный грузовик, выходят у будки */
  walkDown: [1440.4, 338.9] as P,
  /** Служебный грузовик Выставки у верхнего поста (стоит носом на восток) и будка ефрейтора */
  truck: [TX + 22.5, TZ - 10.4] as P,
  booth: [TX + 14, TZ - 11.6] as P,
};
/** Сколько длится сцена «Серпантин» целиком, с (машина едет по всем плечам, legends/serpentine.ts); служебный грузовик — затемнение */
export const EXPO_TRANSIT = Math.ceil(Math.max(serpDriveTime('up'), serpDriveTime('down')) + SERP_FADE), EXPO_TRUCK_T = 3.2;
export const EXPO_DAY_PASS_CAPS = 150, EXPO_TRUCK_CAPS = 20;

/** Чем можно проехать: пропуск представителя конструктора, суточный на машину, «Почётный», пресса, Генеральный.
 *  Суточный на машину — только въезд по Серпантину: на Выставку за Арку с ним не пускают, билет — в кассе у Арки (#121).
 *  Раньше сержант выдавал за 150 крышек сам билет «Посетитель», и турникет пускал без кассы */
export const EXPO_PASSES = ['expo_guest_pass', 'expo_car_pass', 'zavtra_ticket', 'zavtra_vip_pass', 'press_pass', 'gen_pass_1'] as const;
export const hasExpoPass = (inv: Record<string, number>) => EXPO_PASSES.some(id => (inv[id] ?? 0) > 0);
export const EXPO_ITEMS: Record<string, ItemDef> = {
  expo_car_pass: { id: 'expo_car_pass', name: 'Суточный пропуск на машину', cat: 'key', w: 0, price: 0, desc: 'Жёлтая картонка с номером КПП «Серпантин»: въезд на плато с транспортом. На Выставку не пускает — билет за Аркой продаёт касса.' },
  expo_guest_pass: { id: 'expo_guest_pass', name: 'Пропуск представителя конструктора', cat: 'key', w: 0, price: 0, desc: 'Картонка с латунной печатью Дирекции: «Пропустить с транспортом в любое время. Лучинский». Бессрочный. Сержант на КПП козыряет.' },
};

/** Шлагбаум с воротами стоит всегда: пешком не пройти, машину переставляет сцена. Будки — у стены, не в проезде; служебный грузовик наверху стоит */
export const EXPO_KPP_BOXES: Box[] = [
  { x: EXPO_KPP.x - 0.3, z: (EXPO_KPP.z0 + EXPO_KPP.z1) / 2, w: 0.5, d: EXPO_KPP.z1 - EXPO_KPP.z0, h: 1.2, kind: 'prop' },
  { x: EXPO_KPP.booth[0], z: EXPO_KPP.booth[1], w: 2.4, d: 2.2, h: 2.9, kind: 'prop' },
];
/** Верхний пост — в секторе плато (world.ts кладёт рядом с PLATEAU_BOXES) */
export const EXPO_TOP_BOXES: Box[] = [
  { x: EXPO_TOP.booth[0], z: EXPO_TOP.booth[1], w: 2.4, d: 2.2, h: 2.9, kind: 'prop' },
  { x: EXPO_TOP.truck[0], z: EXPO_TOP.truck[1], w: 4.6, d: 2.0, h: 1.9, kind: 'prop' },
];

// ——— люди ———
const K = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.2, mood: 'calm', ...o });
export interface ExpoDweller { id: string; name: string; x: number; z: number; yaw: number; look: NpcLook; talk?: boolean; idle?: string; sit?: number }
export const EXPO_DWELLERS: ExpoDweller[] = [
  // сержант стоит у будки, сбоку от проезда, лицом к подъезжающим (на северо-запад)
  { id: 'expo_sgt', name: 'Сержант Гладких', x: 1441.4, z: 343.7, yaw: -0.8, talk: true, look: K('m', 2, 'Hair_Buzzed', '#2a2016', '#3e4f66', '#e8b83a', { mood: 'stern', build: 0.75, height: 1.03, dirt: 0.05 }) },
  // пешие — на стоянке у обочины шоссе, в двадцати метрах от шлагбаума (#109): сидят у костра лицом к огню, мальчишка
  // стоит с мешком, Таисья развешивает бельё. Ждут смену: вдруг сменщик подобреет (legends/expoEntry.ts EXPO_CAMP)
  { id: 'expo_walker', name: 'Пеший Федот', x: EXPO_CAMP.seats[0][0], z: EXPO_CAMP.seats[0][1], yaw: faceFire(EXPO_CAMP.seats[0]), talk: true, idle: 'sit', sit: 0.42, look: K('m', 3, 'Hair_Long', '#5a4a3a', '#5a4a3a', '#8a7a5a', { beard: true, mood: 'worried', dirt: 0.85, build: 0.35 }) },
  { id: 'expo_w1', name: 'Пешая Нюра', x: EXPO_CAMP.seats[1][0], z: EXPO_CAMP.seats[1][1], yaw: faceFire(EXPO_CAMP.seats[1]), idle: 'sit', sit: 0.42, look: K('f', 1, 'Hair_Long', '#2a1810', '#6a4a3a', '#a89070', { dirt: 0.8, mood: 'worried' }) },
  { id: 'expo_w2', name: 'Мальчишка с мешком', x: 1423.4, z: 357.9, yaw: faceFire([1423.4, 357.9]), look: K('m', 0, 'Hair_Buzzed', '#3a2a1a', '#4a4a3a', '#7a6a4a', { dirt: 0.9, height: 0.86, build: 0.2 }) },
  { id: 'expo_w3', name: 'Пеший Ермолай', x: EXPO_CAMP.seats[2][0], z: EXPO_CAMP.seats[2][1], yaw: faceFire(EXPO_CAMP.seats[2]), idle: 'sit', sit: 0.42, look: K('m', 4, 'Hair_SimpleParted', '#1a1a1a', '#3a3a30', '#8a7a5a', { dirt: 0.8, beard: true }) },
  { id: 'expo_w4', name: 'Пешая Таисья', x: 1416.1, z: 364.3, yaw: 0.12, look: K('f', 2, 'Hair_BuzzedFemale', '#4a2a18', '#5a5040', '#a89070', { dirt: 0.7 }) },
  // верхний пост: ефрейтор у будки на северной стороне улицы, лицом к воротам Серпантина и к улице
  { id: 'expo_top', name: 'Ефрейтор Мокеева', x: TX + 16.6, z: TZ - 9.6, yaw: 0, talk: true, look: K('f', 1, 'Hair_BuzzedFemale', '#3a2418', '#3e4f66', '#e8b83a', { mood: 'stern', build: 0.6, dirt: 0.05 }) },
];

const say = (who: string) => (text: string, options?: DlgNode['options'], end?: string, mark?: string): DlgNode => ({ who, text, ...(options ? { options } : {}), ...(end ? { end } : {}), ...(mark ? { mark } : {}) });
const sg = say('Сержант Гладких'), fe = say('Пеший Федот'), mo = say('Ефрейтор Мокеева');
export const EXPO_DIALOGS: Record<string, Record<string, DlgNode>> = {
  expo_sgt: {
    start: sg('КПП «Серпантин». На Выставку въезд только на транспорте и по пропуску. Пропуск есть?', [
      { text: 'Мы в гостевом списке. Представители конструктора.', ok: 'list', needFlag: 'm11_call', hideFlag: 'expo_listed' },
      { text: 'Сколько стоит пропуск?', ok: 'price' },
      { text: 'А пешком нельзя?', ok: 'walk' },
      { text: 'Кто эти люди у дороги?', ok: 'poor' },
      { text: 'Счастливо оставаться.', ok: 'bye' },
    ]),
    list: sg('Секунду… Есть такие. «Представители конструктора, лично от Дирекции». Двадцать лет тут стою, первый раз такую запись вижу. Держите пропуска. С машиной — хоть ночью.', undefined, 'expo_list'),
    price: sg(`Суточный на машину — ${EXPO_DAY_PASS_CAPS} крышек. Со всех, кто в машине, один. Без машины тоже продам: полезете по балке монорельса, дело ваше.`, [
      { text: `Берём. ${EXPO_DAY_PASS_CAPS} крышек.`, ok: 'buy', pay: EXPO_DAY_PASS_CAPS }, { text: 'Дорого.', ok: 'dear' }]),
    buy: sg('Пропуск на машину. Это только въезд: на саму Выставку билет в кассе у Арки, там свои порядки и стволы — в камеру хранения. Шлагбаум подниму, как подъедете.', undefined, 'expo_buy'),
    dear: sg('Дорого. Поэтому внизу и сидят. Надумаете — я тут до смены.', [{ text: 'Ладно.', ok: 'bye' }]),
    walk: sg('По Серпантину — нет: тротуара нет, пешего сносит первая же машина, а отчёт пишу я. С пропуском лезьте по лестнице станции и дальше по балке монорельса, турникет на платформе пропуск читает. Без пропуска не пробуйте.', [{ text: 'Понятно.', ok: 'start' }]),
    poor: sg('Пешие. Кто без машины, кто без пропуска, кто без того и другого. Сидят, ждут смену, думают, сменщик подобреет. Не подобреет.', [{ text: 'Понятно.', ok: 'start' }]),
    broke: sg('Крышек не хватает. Внизу в долине за такие деньги дом продают, а тут пропуск на сутки. Соберёте — приезжайте.', [{ text: 'Ладно.', ok: 'bye' }]),
    bye: sg('Проезжайте, не задерживайте.', undefined, 'bye'),
  },
  expo_walker: {
    start: fe('Наверх едете? Счастливые. Я третью неделю тут. Пропуск продают, а машину нет.', [
      { text: 'Зачем тебе наверх?', ok: 'why' }, { text: 'Почему не продают машину?', ok: 'car' }, { text: 'Держись.', ok: 'bye' }]),
    why: fe('Дочка там, в «Колесе» полы моет. Год не виделись. Говорят, у них внутри вода из фонтанов просто так на землю льётся. Я не верю.', [{ text: 'Мы посмотрим.', ok: 'bye' }]),
    car: fe('Машин в долине штук двадцать, и у каждой хозяин с ружьём. Сержант говорит: «Пешим нельзя, сорвётесь». А по-моему, пешим нельзя, потому что у пешего денег нет.', [{ text: 'Держись.', ok: 'bye' }]),
    bye: fe('Если увидите там рыжую в синем фартуке — скажите, отец ждёт внизу.', undefined, 'bye'),
  },
  expo_top: {
    start: mo('Верхний пост. Вниз — на своей машине, ворота за мной. Своей нет — служебный грузовик, двадцать крышек.', [
      { text: `Отвезите вниз. ${EXPO_TRUCK_CAPS} крышек.`, ok: 'truck', pay: EXPO_TRUCK_CAPS }, { text: 'Много народу поднимается?', ok: 'many' }, { text: 'Мы ещё погуляем.', ok: 'bye' }]),
    truck: mo('Садитесь в кузов, держитесь за борт. Шофёр не тормозит на поворотах, он так экономит.', undefined, 'expo_truck'),
    many: mo('Машин десять за день. Обратно уезжают девять. Десятая остаётся в Сто первом, а хозяин — в «Колесе». Так тут считают.', [{ text: 'Понятно.', ok: 'start' }]),
    broke: mo('Двадцати крышек нет? Тогда «Колесо» вас ждёт, там всегда нужны руки. Шучу. Наполовину.', [{ text: 'Ладно.', ok: 'bye' }]),
    bye: mo('Не потеряйте номерок от камеры хранения. Его потом не восстановить.', undefined, 'bye'),
  },
};
