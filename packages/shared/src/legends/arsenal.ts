// Форт «Арсенал-9» — база Ордена Стального Купола. Ворота на восток, к броду; внутри плац, штаб «Цитадель», ангар брони, казарма и тир.
// Чтобы надеть «Молот», надо пройти «Испытание огнём»: вернуть ячейку пропавшего дозора. Документ — docs/locations/arsenal-9.md
import type { Box, BoxKind } from '../world.ts';
import type { Interactable, DlgNode, NpcLook } from '../mission.ts';
import type { Container } from '../items.ts';
import { S } from '../stages.ts';

const B = (x: number, z: number, w: number, d: number, kind: BoxKind, h = 3): Box => ({ x, z, w, d, h, kind });
export const FORT = { x: 503, z: 380, x0: 475, x1: 531, z0: 353, z1: 407, gate: { x: 531, z: 366, w: 8 }, wall: 3.6,
  hq: { x: 486, z: 364 }, hangar: { x: 488, z: 394 }, barracks: { x: 514, z: 399 }, range: { x: 520, z: 384 } };
export const FORT_HUTS = [
  { id: 'f_hq', name: 'Цитадель', x: FORT.hq.x, z: FORT.hq.z, w: 14, d: 12, door: 'e' as const, kind: 'wall' as BoxKind, h: 5 },
  { id: 'f_hangar', name: 'Ангар брони', x: FORT.hangar.x, z: FORT.hangar.z, w: 18, d: 14, door: 'n' as const, kind: 'wall' as BoxKind, h: 5.6, dw: 5 },
  { id: 'f_barracks', name: 'Казарма Ордена', x: FORT.barracks.x, z: FORT.barracks.z, w: 14, d: 9, door: 'n' as const, kind: 'wall' as BoxKind, h: 3.4 },
];
const { x0, x1, z0, z1, gate, wall: H } = FORT, g0 = gate.z - gate.w / 2, g1 = gate.z + gate.w / 2;
export const FORT_STANDS: [number, number, number][] = [[481.5, 398.4, 0], [485.8, 398.4, 0], [490.2, 398.4, 0], [494.5, 398.4, 0]];
export const FORT_PROPS: Box[] = [
  B(FORT.x, z0, x1 - x0 + 0.8, 0.8, 'wall', H), B(FORT.x, z1, x1 - x0 + 0.8, 0.8, 'wall', H), B(x0, FORT.z, 0.8, z1 - z0, 'wall', H),
  B(x1, (z0 + g0) / 2, 0.8, g0 - z0, 'wall', H), B(x1, (g1 + z1) / 2, 0.8, z1 - g1, 'wall', H),
  ...[g0 - 1, g1 + 1].map(z => B(x1, z, 2.6, 2.6, 'wall', 6)),                                            // башни ворот
  ...[[x0 + 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]].map(([x, z]) => B(x, z, 2.8, 2.8, 'wall', 6)),   // угловые
  B(483, 364, 3.2, 1.7, 'desk', 0.9), B(481, 359.2, 2.4, 0.7, 'desk', 1.2),                                // штаб: стол с картой, рация
  B(481.2, 388.6, 3.4, 1, 'desk', 0.95), B(495.8, 390, 1, 2.4, 'desk', 1.1),                               // ангар: верстак, пульт стенда
  ...[510, 513, 516, 519].map(x => B(x, 401.6, 1, 2.1, 'bed', 0.6)),                                       // казарма
  B(508.5, 358, 5, 1, 'desk', 1.05), B(508.5, 354.9, 5.2, 0.7, 'locker', 2.1),                             // склад-прилавок под навесом
  ...[506.1, 510.9].map(x => B(x, 359, 0.2, 0.2, 'pillar', 2.8)),
  B(503, 378, 2.2, 2.2, 'wall', 0.6),                                                                      // флагшток на плацу
  B(522.5, 377.5, 6.6, 2.9, 'wall', 2.6),                                                                  // броневик «Цитадель»
  B(523.4, 361.2, 1.2, 1.2, 'crate', 1), B(524.8, 361.6, 1.2, 1.2, 'crate', 1), B(500.4, 355.4, 1.2, 1.2, 'crate', 1),
];
interface FortDweller { id: string; name: string; x: number; z: number; yaw: number; town: 'arsenal'; talk?: boolean; shop?: string; at?: [number, number]; pockets?: Record<string, number>; look: NpcLook; power?: 'molot' }
const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: Partial<NpcLook> = {}): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, ...o });
export const FORT_DWELLERS: FortDweller[] = [
  { id: 'voron', name: 'Командор Ворон', x: 484.6, z: 366, yaw: Math.PI / 2, town: 'arsenal' as const, talk: true, pockets: { caps: 25 },
    look: L('m', 3, 'Hair_SimpleParted', '#8c8a86', '#23272b', '#b5922f', { mood: 'stern', beard: true, height: 1.04, build: 0.75, dirt: 0.1 }) },
  { id: 'rubezh', name: 'Паладин Рубеж', x: 526.5, z: 370.8, yaw: Math.PI / 2, town: 'arsenal' as const, talk: true, pockets: { ammo556: 10 }, power: 'molot' as const,
    look: L('f', 2, 'Hair_BuzzedFemale', '#4a3424', '#23272b', '#b5922f', { mood: 'stern', height: 1.02, build: 0.7, dirt: 0.15 }) },
  { id: 'tigel', name: 'Оружейник Тигель', x: 483, z: 390.4, yaw: 0.4, town: 'arsenal' as const, talk: true, pockets: { screw: 4, caps: 14 },
    look: L('m', 1, '', '#2a1a10', '#4a3a2a', '#b5922f', { mood: 'calm', beard: true, height: 0.98, build: 0.9, dirt: 0.7 }) },
  { id: 'opis', name: 'Сестра Опись', x: 508.5, z: 356.6, yaw: 0, town: 'arsenal' as const, shop: 'opis', at: [508.5, 359.3] as [number, number], pockets: { caps: 30 },
    look: L('f', 4, 'Hair_Buns', '#1c1410', '#2e343a', '#b5922f', { mood: 'calm', height: 0.95, build: 0.4, dirt: 0.1 }) },
];
/** Где лёг дозор: разбитый «Молот» в степи к юго-западу от форта */
export const PATROL = { x: 438, z: 440 };
export const FORT_INTERACT: Interactable[] = [
  { id: 'order_wreck', name: 'Разбитый «Молот» дозора: снять ячейку', x: PATROL.x, z: PATROL.z, r: 2.2, hold: 3, stages: [S.hub], needs: 'order_trial', place: true },
  { id: 'order_bench', name: 'Пульт стенда: обслужить броню (40 крышек)', x: 494.8, z: 390, r: 1.8, hold: 1.5, stages: [S.hub], place: true },
];
export const FORT_CONTAINERS: Container[] = [
  { id: 'f_parts', name: 'Ящик запчастей Тигеля', x: 479.4, z: 389.6, items: { steel: 6, screw: 6, elec: 3, servo: 1 }, owner: 'arsenal', lock: ['Взлом', 45] },
  { id: 'f_locker', name: 'Оружейный шкаф казармы', x: 520, z: 396.4, items: { ammo556: 60, nade: 2, stim: 2 }, owner: 'arsenal', lock: ['Взлом', 60] },
  { id: 'order_bag', name: 'Вещмешок дозорного', x: PATROL.x + 3.4, z: PATROL.z - 2, items: { ammo556: 40, stim: 1, caps: 35, radaway: 1 } },
];
export const FORT_GUARDS = { id: 'arsenal_guard', type: 'paladin', at: [[528, 362.6], [499, 371], [512, 388]] as [number, number][], respawn: 900, town: 'arsenal' as const };
export const PATROL_FOES = { id: 'order_patrol', type: 'sentry', at: [[PATROL.x - 8, PATROL.z + 4], [PATROL.x + 7, PATROL.z + 7]] as [number, number][], respawn: 1800 };
const V = 'Командор Ворон';
export const FORT_DIALOGS: Record<string, Record<string, DlgNode>> = {
  voron: {
    start: { who: V, text: 'Гражданские в Цитадели. Говорите коротко: Орден собирает то, что люди сломали, и держит подальше от тех, кто сломает снова.', options: [
      { text: 'Нам нужна силовая броня.', ok: 'trial' }, { text: 'Кто вы такие?', ok: 'who' }, { text: 'Просто смотрим.', ok: 'bye' } ] },
    who: { who: V, text: 'Орден Стального Купола. До войны здесь охраняли ракеты. Ракеты ушли, охрана осталась. Броню не продаём: её носят те, кто доказал, что вернётся.', options: [
      { text: 'Как доказать?', ok: 'trial' }, { text: 'Понятно.', ok: 'bye' } ] },
    trial: { who: V, text: '«Испытание огнём». Дозор ушёл на юго-запад, в степь, и замолчал. Там остался «Молот» с живой ячейкой и те, кто его уложил. Принесите ячейку — получите броню.', options: [
      { text: 'Берёмся.', ok: 'go' }, { text: 'Не сейчас.', ok: 'bye' } ] },
    go: { who: V, text: 'Отметка на карте. Машины «Купол-Строя» бьют очередями: держите укрытие между собой и стволом.', end: 'order_trial' },
    wait: { who: V, text: 'Ячейка дозора всё ещё в степи на юго-западе. Я подожду. Я это умею.', end: 'none' },
    back: { who: V, text: 'Ячейка… Значит, Кремень не дошёл. Вы вернули больше, чем железо. С этого дня вы — послушники Ордена. В ангаре четыре «Молота»: берите, только возвращайте на ногах.', options: [
      { text: 'Вернём.', ok: 'joined' } ] },
    joined: { who: V, text: 'Подойдите к стенду и нажмите на плечевую защёлку. Тигель объяснит остальное.', end: 'order_join' },
    in: { who: V, text: 'Послушники. Броня в ангаре, ячейки у Описи. Если вернётесь без костюма — покажете место на карте.', end: 'none' },
    bye: { who: V, text: 'Плац справа, выход там же, где вход.', end: 'none' },
    wanted: { who: V, text: 'Вор в форте Ордена. Платите или уходите под прицелом.', options: [
      { text: '[Заплатить 150 крышек] Виноваты. Вот.', pay: 150, ok: 'paid' }, { text: 'Ещё посмотрим.', ok: 'threat' } ] },
    paid: { who: V, text: 'Записано и забыто. Второй записи не будет.', end: 'fine' },
    threat: { who: V, text: 'Паладины. Проводить.', end: 'none' },
  },
  rubezh: {
    start: { who: 'Паладин Рубеж', text: 'Форт «Арсенал-9». Стволы в землю не упираем, руками железо не трогаем. Командор — в Цитадели, прямо через плац.', options: [
      { text: 'Каково внутри этой штуки?', ok: 'suit' }, { text: 'Идём к командору.', ok: 'bye' } ] },
    suit: { who: 'Паладин Рубеж', text: 'Тесно и тепло. Пули стучат, как дождь по крыше. Следи за ячейкой: сядет — и ты статуя весом в полтонны. В легковушку не лезь, только пешком.', end: 'none' },
    bye: { who: 'Паладин Рубеж', text: 'Прямо через плац. И не бегом.', end: 'none' },
  },
  tigel: {
    start: { who: 'Оружейник Тигель', text: 'Не дышите на сервоприводы. Ну? Спрашивайте, пока припой греется.', options: [
      { text: 'Как надевать «Молот»?', ok: 'wear' }, { text: 'Броня побита. Что делать?', ok: 'fix' }, { text: 'А «Витязь» с Поста-14 вы знаете?', ok: 'vityaz' }, { text: 'Потом.', ok: 'bye' } ] },
    wear: { who: 'Оружейник Тигель', text: 'Подошёл к спине, E — створки сами откроются. J — вышел, костюм стоит и ждёт. Бросил в степи — сам за ним и пойдёшь, я не такси.', end: 'none' },
    fix: { who: 'Оружейник Тигель', text: 'Заходи в ангар прямо в ней и нажми на пульт стенда. Сорок крышек за припой. Ячейка сядет — поставь новую, они у Описи; в запасе есть — броня возьмёт сама.', end: 'none' },
    vityaz: { who: 'Оружейник Тигель', text: 'Караульная модель. Пластины тоньше, зато ячейку бережёт. Если уговорите его отдать костюм — просто поставьте и залезайте: замков у караульных не было.', end: 'none' },
    bye: { who: 'Оружейник Тигель', text: 'Дверь не закрывайте, тут дым.', end: 'none' },
  },
};
