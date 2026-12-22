// Глава 2 — поверхность: M02 «Первый свет» (выход, пригород, дом №17, засада рейдеров) и M04 «Брод по колено»
// (ворота Ржавого Брода, расспросы о Вере, одна услуга на выбор). Документы: docs/missions/m02-first-light.md, m04-rustford.md.
// Машины и гараж Михалыча (M03, часть M04) — в M6, по решению владельца: здесь отряд идёт пешком.
import { S } from './stages.ts';
import { BUILDER, PILES, PILE_HOLD } from './building.ts';
import { SURF_SPAWN, FORD_GATE_IN, FORD_GATE_OUT } from './surface.ts';
import { HOME_INTERACT, VERA_STASH } from './hillhomes.ts';
import { RUST_INTERACT } from './rustford.ts';
import { HILLS_DIALOGS, HILLS_INTERACT, HILLS_NPCS } from './hills.ts';
import { RUST_ROOMS, rustDoorAt } from './rustford.ts';
import type { Interactable, Stage, DlgNode, Npc, NpcLook } from './mission.ts';

const SURF = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const HUB = [S.ask, S.hub];

export const STAGES2: Stage[] = [
  { id: 'light', title: 'Первый свет', goal: 'Найдите дом №17 в пригороде Солнечные Холмы — там тайник Веры', hint: 'Выйдите на шоссе и идите по нему на север, мимо старой заправки: это меньше километра. Пригород — к западу от дороги. Дома с нечётными номерами — на южной стороне улицы. В домах можно обыскать шкафы (E)' },
  { id: 'raiders', title: 'Засада', goal: 'Рейдеры пришли на шум — отбейтесь', hint: 'Первый бой под открытым небом: держитесь за стенами домов, Прицел-Пульс (Q) — по одному' },
  { id: 'ford', title: 'В Ржавый Брод', goal: 'Идите по шоссе на север, к Ржавому Броду — хабу на мосту через Медянку', hint: 'На дороге бывает всякое: события пустоши. Радио браслета — клавиша N' },
  { id: 'gate', title: 'Ворота', goal: 'Стража не пускает чужаков с оружием — поговорите у ворот', hint: 'Можно убедить, уступить или заплатить крышками' },
  { id: 'ask', title: 'Где Вера?', goal: 'Расспросите шерифа (западная баржа), мэра (восточная баржа) или бармена салуна — каждый скажет за услугу', hint: 'Хватит одной услуги. Торговцы и доска заказов уже работают' },
  { id: 'hub', title: 'Ржавый Брод', goal: 'Вера ушла к радиовышке «Волна». Идите туда', hint: 'Вышка — к западу от Солнечных Холмов, по старой тропе. Заказы с доски дают крышки, верстак — моды оружия' },
];

export const CHECKPOINT2: [number, number][][] = [
  SURF_SPAWN,                                                 // первый свет — выход из пещеры
  [[488.6, 102], [491.4, 102], [488.6, 100], [491.4, 100]],    // засада — у дома №17
  [[505, 40], [508, 40], [505, 42], [508, 42]],               // в Брод — шоссе
  [[498.5, -256], [501.5, -256], [498.5, -254], [501.5, -254]],    // ворота
  [[498.5, -272], [501.5, -272], [498.5, -274], [501.5, -274]],    // хаб — у доски заказов
  [[498.5, -272], [501.5, -272], [498.5, -274], [501.5, -274]],
];

export const INTERACT2: Interactable[] = [
  ...HILLS_INTERACT, ...HOME_INTERACT, ...RUST_INTERACT,
  { id: 'tape2', name: 'Тайник на чердаке дома №17', ...VERA_STASH, r: 1.5, hold: 2.5, stages: [S.light] },
  { id: 'gate', name: 'Стража у ворот', x: 500, z: -259, r: 3.2, hold: 0, npc: 'gate', stages: [S.ford, S.gate] },
  { id: 'sheriff', name: 'Шериф Колт', x: 486.4, z: -308.6, r: 2.2, hold: 0, npc: 'sheriff', stages: HUB },
  { id: 'mayor', name: 'Мэр Ковыль', x: 515.2, z: -306, r: 2.2, hold: 0, npc: 'mayor', stages: HUB },
  { id: 'barman', name: 'Бармен Сёма', x: 500, z: -342, r: 1.9, hold: 0, npc: 'barman', stages: HUB },
  { id: 'valet', name: 'Валет за столом «Девятки»', x: 496, z: -334.4, r: 1.9, hold: 0, npc: 'valet', stages: HUB },
  // течь в барже: кооп — один держит заплату (E), второй варит (E) одновременно 6 с; соло — Ремонт 30, 12 с
  { id: 'leak_a', name: 'Течь: держать заплату', x: 515, z: -321, r: 1.5, hold: 6, needs: 'mayorJob', stages: HUB },
  { id: 'leak_b', name: 'Течь: варить шов', x: 521, z: -321, r: 1.5, hold: 6, needs: 'mayorJob', stages: HUB },
  // торговцы, доска заказов, верстак (M5)
  { id: 'shop_grisha', name: 'Оружейник Гриша', x: 495, z: -276, r: 1.8, hold: 0, shop: 'grisha', stages: HUB },
  { id: 'shop_timofey', name: 'Бакалейщик Тимофей', x: 495, z: -290, r: 1.8, hold: 0, shop: 'timofey', stages: HUB },
  { id: 'shop_faya', name: 'Химик Бабка Фая', x: 505, z: -280, r: 1.8, hold: 0, shop: 'faya', stages: HUB },
  { id: 'shop_zhora', name: 'Коллекционер хлама Жора', x: 505, z: -294, r: 1.8, hold: 0, shop: 'zhora', stages: HUB },
  { id: 'board', name: 'Доска заказов', x: 505.6, z: -272.8, r: 1.8, hold: 0, board: true, stages: HUB },
  // база «Атом-Ойл» (building.ts)
  { id: 'builder', name: 'Верстак строителя: склад', x: BUILDER[0], z: BUILDER[1], r: 2, hold: 0, stages: SURF },
  ...PILES.map(p => ({ id: p.id, name: p.name, x: p.x, z: p.z, r: 2.2, hold: PILE_HOLD, stages: SURF })),
  { id: 'bench', name: 'Верстак', x: 505.4, z: -304, r: 1.8, hold: 0, bench: true, stages: HUB },
  { id: 'mirror_hub', name: 'Зеркало цирюльни', x: 477.8, z: -323.95, r: 1.3, hold: 0, mirror: true, stages: HUB },
  // двери кают на баржах: открыть и закрыть
  ...RUST_ROOMS.map(d => { const [x, z] = rustDoorAt(d); return { id: `rustdoor_${d.id}`, name: `Дверь: ${d.name}`, x, z, r: 1.7, hold: 0, stages: HUB }; }),
  // ворота Брода: изнутри открыть всегда, снаружи — если стража уже пускала (Surface.ts gate)
  { id: 'fordgate_in', name: 'Ворота Брода', x: FORD_GATE_IN[0], z: FORD_GATE_IN[1], r: 2.2, hold: 0, place: true, stages: SURF },
  { id: 'fordgate_out', name: 'Ворота Брода', x: FORD_GATE_OUT[0], z: FORD_GATE_OUT[1], r: 2.2, hold: 0, place: true, stages: SURF },
  // заказ «Доставка»: отшельник у западного края долины
  { id: 'hermit', name: 'Отшельник Пахом', x: 418, z: 140, r: 2, hold: 0, stages: SURF },
  // случайное событие пустоши: точка ездит за событием (сервер ставит её по событию, клиент — по quest.ev)
  { id: 'event', name: 'Событие', x: 0, z: 0, r: 2, hold: 1.2, stages: SURF },
];

const L = (sex: 'm' | 'f', skin: number, hair: string, hairColor: string, suit: string, trim: string, o: NpcLook = {}) => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.45, ...o });
export const NPCS2: Npc[] = [
  ...HILLS_NPCS,
  { id: 'guard_l', name: 'Стражник Брода', x: 497.6, z: -259.4, yaw: 0, stages: SURF, look: L('m', 3, 'Hair_Buzzed', '#2a1a10', '#5a4a32', '#8a6a3a', { mood: 'stern', beard: true, build: 0.8 }) },
  { id: 'guard_r', name: 'Стражница Брода', x: 502.4, z: -259.4, yaw: 0, stages: SURF, look: L('f', 1, 'Hair_BuzzedFemale', '#4a2a18', '#5a4a32', '#8a6a3a', { mood: 'stern', build: 0.6 }) },
  { id: 'sheriff', name: 'Шериф Колт', x: 485.4, z: -308.6, yaw: Math.PI / 2, stages: HUB, look: L('m', 2, 'Hair_SimpleParted', '#6a6a6a', '#4a3424', '#c9a227', { mood: 'stern', beard: true, height: 1.04, build: 0.7 }) },
  { id: 'mayor', name: 'Мэр Ковыль', x: 516.2, z: -306, yaw: -Math.PI / 2, stages: HUB, look: L('m', 0, 'Hair_SimpleParted', '#d8d0c0', '#3a4a5a', '#d8d0c0', { build: 0.9 }) },
  { id: 'barman', name: 'Бармен Сёма', x: 500, z: -344.6, yaw: Math.PI, stages: HUB, look: L('m', 4, 'Hair_Buzzed', '#1a1008', '#6a2a20', '#e8d7b0', { mood: 'smile', beard: true, build: 1 }) },
  { id: 'valet', name: 'Валет', x: 494.85, z: -336, yaw: Math.PI / 2, idle: 'sit', sit: 0.46, stages: HUB, look: L('m', 1, 'Hair_Long', '#1a1a1a', '#2a2a3a', '#b8322a', { mood: 'smile', build: 0.3 }) },
  { id: 'grisha', name: 'Оружейник Гриша', x: 492.9, z: -276, yaw: Math.PI / 2, stages: HUB, look: L('m', 2, 'Hair_Buzzed', '#3a2a1a', '#4a4a3a', '#b8452e', { mood: 'stern', beard: true, build: 0.9 }) },
  { id: 'timofey', name: 'Бакалейщик Тимофей', x: 492.9, z: -290, yaw: Math.PI / 2, stages: HUB, look: L('m', 0, 'Hair_SimpleParted', '#8a6a3a', '#6d7a3a', '#dcd0a8', { mood: 'smile', build: 1 }) },
  { id: 'faya', name: 'Бабка Фая', x: 507.1, z: -280, yaw: -Math.PI / 2, stages: HUB, look: L('f', 0, 'Hair_Long', '#e0e0e0', '#2f5f8a', '#e2d4b4', { mood: 'smile', height: 0.92, build: 0.3 }) },
  { id: 'zhora', name: 'Коллекционер Жора', x: 507.1, z: -294, yaw: -Math.PI / 2, stages: HUB, look: L('m', 3, 'Hair_Long', '#2a2a2a', '#8a5a2a', '#e8d7b0', { mood: 'smile', build: 0.4 }) },
  // жители барж: живут своей жизнью, поручений не дают
  { id: 'rf_fisher', name: 'Рыбак Степан', x: 484.8, z: -319.2, yaw: Math.PI, stages: HUB, look: L('m', 2, 'Hair_Buzzed', '#8a8378', '#3a4a3e', '#b89a5a', { beard: true, build: 0.6, dirt: 0.7 }) },
  { id: 'rf_dock', name: 'Моторист Лёха', x: 516.2, z: -324.6, yaw: -Math.PI / 2, stages: HUB, look: L('m', 1, 'Hair_SimpleParted', '#2a1a10', '#4a5560', '#c86a2a', { dirt: 0.8, build: 0.7 }) },
  { id: 'rf_widow', name: 'Никитична', x: 530.5, z: -311.9, yaw: Math.PI / 2, stages: HUB, look: L('f', 0, 'Hair_Long', '#c8c2b4', '#6a3a4a', '#e2d4b4', { height: 0.94, mood: 'smile' }) },
  { id: 'rf_store', name: 'Кладовщик Фома', x: 520.5, z: -326.1, yaw: 0, stages: HUB, look: L('m', 3, 'Hair_Buzzed', '#1a1410', '#5a5a3a', '#d8c9a0', { build: 0.9, mood: 'stern' }) },
  { id: 'rf_guest', name: 'Постоялец', x: 479.3, z: -326.2, yaw: 0, stages: HUB, look: L('m', 1, 'Hair_Long', '#4a3a2a', '#5a4a3a', '#8a7a5a', { beard: true, dirt: 0.8 }) },
  { id: 'rf_tea', name: 'Чайница Рая', x: 495.2, z: -321, yaw: Math.PI / 2, stages: HUB, look: L('f', 2, 'Hair_Long', '#5a2a1a', '#b8452e', '#e8d7b0', { mood: 'smile' }) },
  { id: 'rf_drinker', name: 'Бурлак Тихон', x: 499.3, z: -341.9, yaw: Math.PI, idle: 'sit', sit: 0.82, stages: HUB, look: L('m', 2, 'Hair_Buzzed', '#3a2a1a', '#4a3a30', '#8a6a3a', { beard: true, build: 1, dirt: 0.7 }) },
  { id: 'hermit', name: 'Отшельник Пахом', x: 417, z: 141, yaw: Math.PI * 0.75, stages: SURF, look: L('m', 1, 'Hair_Long', '#bfb8a8', '#5a5040', '#5a5040', { mood: 'worried', beard: true, dirt: 0.8 }) },
];

/** С какого узла начинается разговор: первый подходящий флаг (порядок важен) */
export const DLG_STARTS: Record<string, [string, string][]> = {
  sheriff: [['sheriffPaid', 'after'], ['sheriffDone', 'paid'], ['sheriffJob', 'wait'], ['veraInfo', 'offer']],
  mayor: [['mayorPaid', 'after'], ['mayorDone', 'paid'], ['mayorJob', 'wait'], ['veraInfo', 'offer']],
  barman: [['barPaid', 'after'], ['valetDone', 'paid'], ['barJob', 'wait'], ['veraInfo', 'offer']],
  valet: [['valetDone', 'done']],
  gate: [['gate', 'open']],
  klod: [], h_marfa: [], h_guard: [], h_ded: [['hw_done', 'w_after'], ['hw_open', 'w_paid'], ['hw_job', 'w_wait']], h_lyonka: [],
};
/** Ответ про Веру — кто бы ни рассказал после услуги */
export const VERA_ANSWER = 'Вера? Была здесь месяц назад. Чинила всем приёмники за еду, а потом ушла к радиовышке «Волна» на северном берегу. Говорила: «голос пустоши поможет найти детали».';

export const DIALOGS2: Record<string, Record<string, DlgNode>> = {
  ...HILLS_DIALOGS,
  gate: {
    start: { who: 'Стражник Брода', text: 'Стоять! Синие пижамы, да ещё со стволами наголо? В Брод с оружием в руках не ходят. Кто такие?',
      options: [
        { text: '[Убрать пистолет в кобуру] Мы мирные. Видите — руки пустые.', ok: 'holster' },
        { text: 'Мы ищем Веру. Она чинила тут приёмники — вы её знаете.', check: { skill: 'Красноречие', req: 30 }, ok: 'vera', fail: 'nope' },
        { text: '[Заплатить 20 крышек] Пошлина за проход.', pay: 20, ok: 'toll', fail: 'broke' },
        { text: 'А если силой?', ok: 'force' },
      ] },
    holster: { who: 'Стражница Брода', text: 'Так-то лучше. Стрельба в Броде — к шерифу Колту, а он скучный. Проходите.', end: 'gate' },
    vera: { who: 'Стражник Брода', text: 'Вера? Которая мне рацию починила? Так бы сразу. Проходите — и спросите о ней в салуне.', end: 'gate' },
    toll: { who: 'Стражник Брода', text: 'Пошлина принята. Добро пожаловать в Ржавый Брод.', end: 'gate' },
    nope: { who: 'Стражник Брода', text: 'Мало ли кто кого ищет. Оружие убрать — или платите.', options: [{ text: 'Ладно, ладно.', ok: 'start' }] },
    broke: { who: 'Стражница Брода', text: 'Двадцать крышек — это двадцать. Пощупайте карманы рейдеров, они их любят.', options: [{ text: 'Понятно.', ok: 'start' }] },
    force: { who: 'Стражник Брода', text: 'Силой? Нас тут сорок человек на мосту и одна пушка. Ещё раз — как зайдёте?', options: [{ text: 'Шучу. Давай по-хорошему.', ok: 'start' }] },
    open: { who: 'Стражник Брода', text: 'Проходите, проходите. Не стреляйте на мосту.', end: 'bye' },
  },
  sheriff: {
    start: { who: 'Шериф Колт', text: 'Колт, шериф. Вера? Помню такую. Расскажу — если сделаете то, до чего у моих руки не доходят: под южной опорой моста завелись гули. Торговцы к воде не ходят.',
      options: [{ text: 'Берёмся. Гули так гули.', ok: 'take' }, { text: 'Подумаем.', ok: 'later' }] },
    take: { who: 'Шериф Колт', text: 'Опора — у южного берега, западнее ворот. Не геройствуйте, их там четверо, может больше.', end: 'sheriff_job' },
    later: { who: 'Шериф Колт', text: 'Думайте. Гули не уйдут.', end: 'bye' },
    wait: { who: 'Шериф Колт', text: 'Гули ещё под опорой. Южный берег, западнее ворот.', end: 'bye' },
    paid: { who: 'Шериф Колт', text: VERA_ANSWER, end: 'bye' },
    offer: { who: 'Шериф Колт', text: 'Колт, шериф. Про Веру вам, слышал, уже рассказали. А гули под южной опорой моста сидят, как сидели. Уберёте — заплачу шестьдесят крышек.',
      options: [{ text: 'Берёмся. Гули так гули.', ok: 'take' }, { text: 'Подумаем.', ok: 'later' }] },
    thanks: { who: 'Шериф Колт', text: 'Под опорой тихо, торговцы снова ходят к воде. Шестьдесят крышек, как обещал.', end: 'ford_thanks' },
    after: { who: 'Шериф Колт', text: 'Ведите себя в Броде прилично — и мы поладим.', end: 'bye' },
  },
  mayor: {
    start: { who: 'Мэр Ковыль', text: 'Мэр Ковыль. Вы те самые, из-под земли? Баржа с запасами течёт — заварите шов, и я расскажу всё, что знаю о вашей Вере.',
      options: [{ text: 'Заварим. Где течь?', ok: 'take' }, { text: 'Не знаете, где нам обосноваться в долине?', ok: 'station', hideFlag: ['m06_started', 'm06_done'] }, { text: 'Позже.', ok: 'later' }] },
    take: { who: 'Мэр Ковыль', text: 'Корма восточной баржи. Вдвоём: один держит заплату, второй варит. Один справится, только если руки из правильного места — Ремонт нужен.', end: 'mayor_job' },
    later: { who: 'Мэр Ковыль', text: 'Тонуть будем медленно, но уверенно. Возвращайтесь.', end: 'bye' },
    wait: { who: 'Мэр Ковыль', text: 'Течь на корме восточной баржи. Один держит, второй варит.', end: 'bye' },
    paid: { who: 'Мэр Ковыль', text: VERA_ANSWER, end: 'bye' },
    offer: { who: 'Мэр Ковыль', text: 'Мэр Ковыль. Про Веру вам и без меня рассказали, а баржа моя как текла, так и течёт. Заварите шов, и с меня шестьдесят крышек.',
      options: [{ text: 'Заварим. Где течь?', ok: 'take' }, { text: 'Не знаете, где нам обустроить свою базу?', ok: 'station', hideFlag: ['m06_started', 'm06_done'] }, { text: 'Позже.', ok: 'later' }] },
    thanks: { who: 'Мэр Ковыль', text: 'Сухо! Можно снова ходить в тапочках. Шестьдесят крышек, пересчитайте. Кстати, в сейфе в Мэрии осталась старая кассета Веры — можете забрать, вы заслужили.', end: 'ford_thanks' },
    after: { who: 'Мэр Ковыль', text: 'Брод открыт для вас. Не подведите.',
      options: [{ text: 'Где нам в долине обустроить базу?', ok: 'station', hideFlag: ['m06_started', 'm06_done'] }, { text: 'Спасибо, мэр.', ok: 'bye' }] },
    station: { who: 'Мэр Ковыль', text: 'На шоссе седьмом, к югу от Солнечных Холмов, пустует старая заправка «Атом-Ойл». Там и площадка ровная, и верстак строителя, и склад. Правда, недавно туда забрался какой-то Бензобак со шпаной. Выгоните их или договоритесь — заправка ваша.',
      options: [{ text: 'Берёмся. Заправка будет нашей.', ok: 'station_go' }, { text: 'Посмотрим позже.', ok: 'bye' }] },
    station_go: { who: 'Мэр Ковыль', text: 'Добро! Как разберётесь с Бензобаком, ставьте генератор и первые стены. Включите вывеску — и вся долина узнает, что у шоссе новая банда.', end: 'm06_start' },
    bye: { who: 'Мэр Ковыль', text: 'Держитесь шоссе, оно ещё не подводило.', end: 'bye' },
  },
  barman: {
    start: { who: 'Бармен Сёма', text: 'Что налить? Ситро? …Вера? Может, и видел. Но сначала дело: Валет опять обдирает людей в «Девятку». Поймаете шулера — поговорим.',
      options: [{ text: 'Посмотрим на этого Валета.', ok: 'take' }, { text: 'Просто колы.', ok: 'later' }] },
    take: { who: 'Бармен Сёма', text: 'Стол у западной стены. У него глаз на затылке, у вас — пусть будет на руках.', end: 'barman_job' },
    later: { who: 'Бармен Сёма', text: 'Кола кончилась. Шучу. Не кончилась. Но не вам.', end: 'bye' },
    wait: { who: 'Бармен Сёма', text: 'Валет всё ещё сидит за столом. Поймайте его.', end: 'bye' },
    paid: { who: 'Бармен Сёма', text: VERA_ANSWER, end: 'bye' },
    offer: { who: 'Бармен Сёма', text: 'Что налить? Ситро? Про Веру вы уже знаете, тут новости быстрее меня ходят. А вот Валет опять обдирает людей в «Девятку». Поймаете шулера — шестьдесят крышек.',
      options: [{ text: 'Посмотрим на этого Валета.', ok: 'take' }, { text: 'Просто колы.', ok: 'later' }] },
    thanks: { who: 'Бармен Сёма', text: 'Валет раздал всё, что выиграл, и сидит трезвый от горя. Шестьдесят крышек, и кола за мой счёт. Шучу. Только крышки.', end: 'ford_thanks' },
    after: { who: 'Бармен Сёма', text: 'За счёт заведения — улыбка. Колу — за крышки.', end: 'bye' },
  },
  valet: {
    start: { who: 'Валет', text: 'Сыграем в «Девятку»? Три карты, у кого ближе к девяти — забирает. Ставка — десять крышек.',
      options: [
        { text: '[Следить за руками] У тебя девятка в рукаве, Валет.', check: { skill: 'ВОС', req: 6 }, ok: 'caught', fail: 'missed' },
        { text: '[Сыграть честно — 10 крышек] Сдавай.', check: { skill: 'УДЧ', req: 7 }, ok: 'win', fail: 'lose', pay: 10 },
        { text: 'Не сегодня.', ok: 'bye' },
      ] },
    caught: { who: 'Валет', text: '…Ладно, ладно! Не надо шерифа. Вот ваши крышки — и всем, кого я сегодня обул. Только Сёме не говорите. Хотя он уже смотрит.', end: 'valet_done' },
    win: { who: 'Валет', text: 'Девять ровно?! Честно? Чтоб я так жил. Ладно, ваша взяла — и Сёма теперь от меня отстанет.', end: 'valet_done' },
    missed: { who: 'Валет', text: 'В рукаве? Обижаете. Смотрите внимательнее — или играйте.', options: [{ text: 'Ещё раз.', ok: 'start' }] },
    lose: { who: 'Валет', text: 'Восемь против девяти. Не повезло. Ещё партию?', options: [{ text: 'Ещё раз.', ok: 'start' }, { text: 'Хватит.', ok: 'bye' }] },
    bye: { who: 'Валет', text: 'Заходите, когда разбогатеете.', end: 'bye' },
    done: { who: 'Валет', text: 'Я больше не играю. Сёма смотрит.', end: 'bye' },
  },
};

/** Засада рейдеров (M02, стадия 5): приходят с шоссе на шум у дома №17 */
export const RAIDER_SPAWNS: [number, number, string][] = [[524, 104, 'raider'], [522, 116, 'raider_smg'], [526, 96, 'raiderb'], [520, 124, 'raiderb'], [530, 110, 'raider_shot'], [528, 88, 'raider'], [532, 120, 'raiderb'], [519, 92, 'raider_rifle']];
/** Логово гулей под южной опорой моста (поручение шерифа) */
export const GHOUL_DEN: [number, number][] = [[476, -250], [480, -253], [472, -255], [478, -259], [484, -250]];
/** Награды главы 2 (каждому): M02 — после засады, M04 — за ответ о Вере */
export const REWARD_M02 = { xp: 300, caps: 50 }, REWARD_M04 = { xp: 500, caps: 300 }, REWARD_SERVICE = { xp: 120 };
/** Течь в барже: кооп — обе точки одновременно; соло — Ремонт 30 и вдвое дольше */
export const LEAK = { coopHold: 6, soloSkill: 30, soloHold: 12 };
