// M01 «Побег из Убежища 67» целиком (docs/missions/m01-escape-vault-67.md): серверная → жилой уровень → медотсек → путь наверх → код → Хват → дверь → выход.
// Данные общие: сервер ведёт сценарий, клиент показывает цели, подсказки и диалоги.

import type { FaceShape, Mark } from './profile.ts';
import type { SuitKind } from './power.ts';
import { S } from './stages.ts';
import { levelAt } from './world.ts';
import { STAGES2, CHECKPOINT2, INTERACT2, NPCS2, DIALOGS2 } from './chapter2.ts';
import { PLACE_INTERACT, PLACE_NPCS, PLACE_DIALOGS, type Town } from './places.ts';
export { S };

export interface Interactable {
  id: string; name: string; x: number; z: number; r: number
  /** Удержание E, с (0 — мгновенно). lever — держать сколько нужно (дверь) */
  hold: number; lever?: boolean
  /** Проверка навыка того, кто взаимодействует (терминалы, сейфы — руками, не «лучший рядом») */
  skill?: [string, number]
  /** Если навыка не хватает: грубый способ — дольше и с тревогой */
  fallback?: { hold: number; label: string; alarm: boolean }
  /** На каких стадиях доступно */
  stages: number[]
  /** Нужен флаг миссии */
  needs?: string
  /** Зеркало: сменить внешность, голос и походку */
  mirror?: boolean
  /** Терминал с мини-игрой «Подбор слова» (вместо удержания) */
  hack?: boolean
  /** Замок с мини-игрой «Отмычка» */
  pick?: boolean
  /** Разговор с NPC (ключ диалога в DIALOGS) */
  npc?: string
  /** Перемещение на другой уровень: куда и на какую стадию переводит (лифт, лестница, вентиляция) */
  to?: [number, number]
  /** Хаб (M5): торговец (ключ в SHOPS), доска заказов, верстак — открывают панели вместо удержания */
  shop?: string; board?: boolean; bench?: boolean
  /** Места пустоши (places.ts): place — не цель сюжета (компас молчит); gone — исчезает, когда флаг поднят; town — чьё (кражи) */
  place?: boolean; gone?: string; town?: Town
  /** Высота над землёй, если дело не внизу (площадка мачты): с земли не достать */
  y?: number
  /** Дошёл до этого места своими ногами — действие начинается само (верх лестницы) */
  auto?: [number, number, number]
  /** Рабочее место: куда встать и на что смотреть, пока руки заняты; work — поза (work.ts) */
  stand?: [number, number]; face?: [number, number]; /** где рука касается предмета */ hand?: [number, number, number]; work?: import('./work.ts').Work
}
/** Пути наверх открыты и после первого поднявшегося — отставший напарник не застрянет внизу */
const LATER = [S.path, S.code, S.hvat, S.door, S.exit];
/** Внутри убежища лестницы, лифт и подъёмник работают всю первую главу: между уровнями можно ходить свободно */
const VAULT = [S.alarm, S.rooms, S.med, ...LATER];
export const INTERACT: Interactable[] = [
  // зеркала в жилых комнатах: сменить облик (любой житель, сколько угодно раз)
  ...[140, 146, 152, 158].map((x, i): Interactable => ({ id: `mirror_${i}`, name: 'Зеркало', x: x + 0.95, z: 5.1, r: 0.95, hold: 0, mirror: true, stages: [S.rooms, S.med, S.path] })),
  // уровень 3 — лестница из техтоннеля на жилой уровень
  { id: 'stairs3', name: 'Лестница на жилой уровень', x: 103.1, z: 10, r: 2, hold: 0, auto: [108.1, 10, 0.75], to: [142, 0], stages: VAULT },
  // уровень 2 — доктор, вентиляция (подсадка — выход сразу в офис), лифт на уровень 1 (ключ-карта, наверху встречает охрана)
  { id: 'doctor', name: 'Доктор Мирский', x: 170.4, z: 6, r: 2.4, hold: 0, npc: 'doctor', stages: [S.med] },
  { id: 'vent', name: 'Вентиляция в офис смотрителя', x: 168.5, z: -11.1, r: 2.2, hold: 0, to: [13.5, 13.6], stages: LATER },
  { id: 'lift2', name: 'Лифт на уровень 1', x: 183.6, z: 0.5, r: 2.2, hold: 1.2, stand: [183.6, 0.5], face: [183.6, 1.6], hand: [183.6, 1.28, 1.1], work: 'button', needs: 'keycard', to: [0, 17.6], stages: VAULT },
  { id: 'lift1', name: 'Лифт на жилой уровень', x: 0.55, z: 20.6, r: 2, hold: 1.2, stand: [0.55, 20.6], face: [1.6, 20.6], hand: [1.1, 1.28, 20.6], work: 'button', to: [180.4, 0], stages: VAULT },
  { id: 'stairs2', name: 'Лестница в техтоннели', x: 140.5, z: 0, r: 1.4, hold: 0, auto: [140.15, 0, 0.3], to: [101, 10], stages: VAULT },
  // робот-уборщик: позицию держат по самому роботу (сервер — каждый тик, клиент — по снимку); взлом — Наука 20, без навыка — аварийная кнопка
  { id: 'vacuum', name: 'Робот-уборщик «Пылесос»', x: 150, z: -0.6, r: 1.9, hold: 3, skill: ['Наука', 20], fallback: { hold: 2, label: 'Нажать аварийный стоп — просто выключить', alarm: false },
    stages: [S.rooms, S.med, S.path] },
  // пролог M00 (prologue.ts): тир и ночная дверь; needs — шаг начался, gone — закрыт
  { id: 'm00_rack', name: 'Стойка с учебными пистолетами', x: 88.7, z: 4.8, r: 1.6, hold: 0.4, stand: [88.7, 4.8], face: [87.6, 4.8], hand: [88, 1.12, 4.8], work: 'take', needs: 'm00', gone: 'm00_night', stages: [S.alarm] },
  { id: 'm00_skip', name: 'Сказаться больным — сразу отбой', x: 94, z: 7.5, r: 1.3, hold: 2.5, stand: [94, 7.5], face: [94, 8.6], hand: [94, 1.2, 8.3], work: 'sick', needs: 'm00', gone: 'm00_night', stages: [S.alarm] },
  { id: 'm00_journal', name: 'Журнал дежурств', x: 88.6, z: 6.75, r: 1.6, hold: 1, stand: [88.6, 6.75], face: [88.6, 7.8], hand: [88.6, 0.9, 7.3], work: 'read', needs: 'm00_night', gone: 'm00_code', stages: [S.alarm] },
  { id: 'm00_lever', name: 'Рычаг двери серверной', x: 88.8, z: 9.35, r: 1.3, hold: 0, stand: [88.8, 9.35], face: [88.8, 8.5], hand: [88.8, 1.25, 8.95], work: 'lever', needs: 'm00_code', gone: 'm00_door', stages: [S.alarm] },
  { id: 'm00_panel', name: 'Кодовая панель серверной', x: 85, z: 10.72, r: 1.3, hold: 3, stand: [85, 10.72], face: [85, 11.6], hand: [85, 1.36, 11.16], work: 'keypad', needs: 'm00_code', gone: 'm00_door', stages: [S.alarm] },
  { id: 'm00_tape', name: 'Кассета «Вера»', x: 72.4, z: 12.1, r: 1.6, hold: 1.5, stand: [72.4, 12.1], face: [72.4, 13], hand: [72.4, 0.9, 12.7], work: 'take', needs: 'm00_door', gone: 'm00_tape', stages: [S.alarm] },
  // серверная: потушить стойку, снять журнал «Опекуна» — по желанию, но с пользой
  { id: 'fire', name: 'Горящая стойка', x: 79.5, z: 6.5, r: 1.7, hold: 2.5, stand: [79.5, 6.5], face: [79.5, 4.8], hand: [79.5, 1.1, 5.3], work: 'extinguish', gone: 'fireOut', stages: [S.alarm] },
  { id: 'guardian_log', name: 'Пульт оператора «Опекуна»', x: 70.05, z: 8.6, r: 1.5, hold: 4, stand: [70.05, 8.6], face: [69, 8.6], hand: [69.5, 1.02, 8.6], work: 'type', gone: 'log', stages: VAULT },
  // уровень 3 — реакторный зал: три вентиля охлаждения дают ток подъёмнику; перегрузка (Наука 40) — эвакуация, охрана отвлечена, таймер 5 мин
  { id: 'valve_w', name: 'Вентиль насосной', x: 82.05, z: 29.2, r: 1.5, hold: 2.5, stand: [82.05, 29.2], face: [81, 29.2], hand: [81.5, 1.2, 29.2], work: 'wheel', gone: 'valve_w', stages: VAULT },
  { id: 'valve_s', name: 'Вентиль бассейна', x: 94, z: 39.15, r: 1.5, hold: 2.5, stand: [94, 39.15], face: [94, 40.2], hand: [94, 1.2, 39.7], work: 'wheel', gone: 'valve_s', stages: VAULT },
  { id: 'valve_e', name: 'Вентиль теплообменника', x: 105.95, z: 31.6, r: 1.5, hold: 2.5, stand: [105.95, 31.6], face: [107, 31.6], hand: [106.5, 1.2, 31.6], work: 'wheel', gone: 'valve_e', stages: VAULT },
  { id: 'reactor_term', name: 'Пульт реактора', x: 87, z: 19.6, r: 1.8, hold: 5, stand: [87, 19.6], face: [87, 18.5], hand: [87, 1.06, 18.95], work: 'type', skill: ['Наука', 40], stages: [S.path] },
  { id: 'cargo3', name: 'Грузовой подъёмник на уровень 1', x: 104.9, z: 42.2, r: 1.8, hold: 0.8, stand: [104.9, 42.2], face: [106, 42.2], hand: [105.5, 1.28, 42.2], work: 'button', needs: 'cargo', to: [-13.5, 17.4], stages: VAULT },
  { id: 'cargo1', name: 'Грузовой подъёмник к реактору', x: -12.65, z: 20.9, r: 1.7, hold: 0.8, stand: [-12.65, 20.9], face: [-11.6, 20.9], hand: [-12.08, 1.28, 20.9], work: 'button', needs: 'cargo', to: [104, 39.2], stages: VAULT },
  // уровень 1: пост охраны заперт изнутри — попасть сюда можно только снизу, грузовым подъёмником; открыл засов — вышел в атриум
  { id: 'post_door', name: 'Засов двери поста', x: -10.75, z: 12.05, r: 1.6, hold: 1.2, stand: [-10.75, 12.05], face: [-10.75, 11.2], hand: [-10.75, 1.25, 11.62], work: 'lever', gone: 'post_open', stages: VAULT },
  { id: 'office_term', name: 'Терминал смотрителя', x: 10, z: 16.25, r: 1.6, hold: 3, stand: [10, 16.25], face: [10, 17.3], hand: [10, 0.92, 16.9], work: 'type', skill: ['Наука', 25], hack: true, stages: [S.code] },
  { id: 'office_safe', name: 'Сейф смотрителя', x: 16.8, z: 17.5, r: 1.6, hold: 3, stand: [16.8, 17.5], face: [16.8, 18.6], hand: [16.8, 0.72, 18.04], work: 'safe', skill: ['Взлом', 25], pick: true,
    fallback: { hold: 10, label: 'Выломать дверцу ломом — громко', alarm: true }, stages: [S.code] },
  { id: 'hvat', name: 'Офицер Хват', x: 0, z: -3.5, r: 3.2, hold: 0, npc: 'hvat', stages: [S.hvat] },
  { id: 'door_term', name: 'Терминал гермодвери', x: -16.75, z: -2, r: 1.6, hold: 1.5, stand: [-16.75, -2], face: [-17.6, -2], hand: [-17.25, 1.06, -2], work: 'type', needs: 'code', stages: [S.door] },
  { id: 'turret_term', name: 'Терминал турелей', x: 16.75, z: -6, r: 1.6, hold: 3, stand: [16.75, -6], face: [17.6, -6], hand: [17.25, 1.06, -6], work: 'type', skill: ['Наука', 30], hack: true, stages: [S.hvat, S.door, S.exit] },
  { id: 'lever', name: 'Рычаг гермодвери', x: 4.6, z: -8.95, r: 1.5, hold: 0, stand: [4.6, -8.95], face: [4.6, -9.8], hand: [4.6, 1.3, -9.5], work: 'lever', lever: true, needs: 'unlocked', stages: [S.door] },
  // глава 2 — поверхность (chapter2.ts)
  ...INTERACT2,
  // места пустоши: жители, карманы, лавки, клетки на Колесе, колодец (places.ts)
  ...PLACE_INTERACT,
];
/** Точки убежища, куда вести сейчас: цели стадии, а если игрок на другом уровне — переход в нужную сторону. null — точка не из убежища */
const VAULT_SIDE = new Set(['stairs2', 'stairs3', 'lift1', 'lift2', 'vent', 'cargo1', 'cargo3', 'guardian_log', 'fire', 'valve_w', 'valve_s', 'valve_e', 'reactor_term', 'vacuum', 'turret_term']);
export function vaultGoal(id: string, stage: number, f: Record<string, boolean>, lv: number): boolean | null {
  if (!VAULT_SIDE.has(id)) return null;
  const want = stage === S.alarm || stage === S.rooms || stage === S.med ? 2 : stage === S.path ? 0 : 1;   // 0 — путь наверх: годится и жилой уровень, и реактор
  if (id === 'stairs3') return lv === 3 && (want === 2 || (want === 1 && !f.cargo));
  if (id === 'lift2') return lv === 2 && !!f.keycard && want !== 2;
  if (id === 'vent') return lv === 2 && want !== 2;
  if (id === 'lift1') return lv === 1 && want === 2;
  if (id === 'cargo3') return lv === 3 && !!f.cargo && !!f.keycard && want !== 2;
  if (id.startsWith('valve_')) return lv === 3 && stage === S.path && !f[id] && !f.cargo;
  if (id === 'fire') return stage === S.alarm && !f.fireOut;
  if (id === 'guardian_log') return stage === S.alarm && !f.log;
  if (id === 'reactor_term') return stage === S.path && !f.reactor;
  if (id === 'turret_term') return !f.turrets && (stage === S.hvat || stage === S.door);
  return false;
}
/** Свои комнаты на жилом уровне: шкафчик по слоту игрока (А1, Б2 — дуэт расходится в разные концы коридора, 08-duo-design) */
export const ROOM_LOCKERS: { id: string; name: string; x: number; z: number; slot: number }[] = [
  { id: 'room_a1', name: 'Шкафчик в комнате А1', x: 144.8, z: 4, slot: 0 },
  { id: 'room_b2', name: 'Шкафчик в комнате Б2', x: 162.8, z: 4, slot: 1 },
  { id: 'room_a2', name: 'Шкафчик в комнате А2', x: 150.8, z: 4, slot: 2 },
  { id: 'room_b1', name: 'Шкафчик в комнате Б1', x: 156.8, z: 4, slot: 3 },
];
/** Браслеты «Пульс-3» — на столе в своей комнате; стадия «Свои комнаты» не закончится, пока его не наденет каждый */
export const ROOM_PIPS = ROOM_LOCKERS.map(l => ({ id: l.id.replace('room_', 'pip_'), name: 'Браслет «Пульс-3»', x: l.x - 0.7, z: 8.5, y: 0.75, slot: l.slot }));
/** Что лежит в своей комнате: «одолженный» у охраны пистолет, патроны, стимулятор */
export const ROOM_KIT = { pistol10: 1, ammo10: 24, stim: 1 };
/** NPC (не враги): где стоят и при каких условиях видны */
export interface NpcLook { sex?: 'm' | 'f'; skin?: number; hair?: string; hairColor?: string; beard?: boolean; suit?: string; trim?: string; height?: number; build?: number; dirt?: number; /** тело гуля */ ghoul?: boolean; mood?: 'calm' | 'smile' | 'stern' | 'worried'; /** нет — лицо выбирается по id */ face?: FaceShape; mark?: Mark }
/** NPC (не враги): где стоят; stages — на каких стадиях видны (нет — всегда, по правилам Npcs.tsx); look — внешность на клиенте */
export interface Npc { id: string; name: string; x: number; z: number; yaw: number; stages?: number[]; look?: NpcLook; idle?: string; /** сидит: высота сиденья, м */ sit?: number
  /** Места пустоши: town — житель поселения; show — виден только с флагом; gone — исчезает с флагом */
  town?: Town; show?: string; gone?: string; /** высота пола, если стоит не на земле */ y?: number; /** ходит в силовой броне */ power?: SuitKind; /** гуль: другая кожа и глаза */ ghoul?: boolean }
/** Жители, в которых упирается машина. Одна функция на сервер и клиент: разошлись списки — машину рывком отбрасывает на метры */
export const carNpcs = (stage: number) => NPCS.filter(n => levelAt(n.x) === 4 && n.z > -262 && (!n.stages || n.stages.includes(stage as never))).map(n => ({ x: n.x, z: n.z, r: 0.35 }));
export const NPCS: Npc[] = [
  { id: 'doctor', name: 'Доктор Мирский', x: 170.4, z: 6, yaw: -Math.PI / 2 },
  { id: 'lisa_med', name: 'Лиза Глухова', x: 166.5, z: 6.2, yaw: Math.PI / 2 },
  ...NPCS2,
  ...PLACE_NPCS,
];

export interface Stage { id: string; title: string; goal: string; hint?: string }
export const STAGES: Stage[] = [
  { id: 'alarm', title: 'Тревога', goal: 'Вас засекли в серверной. Выбирайтесь через техтоннели к лестнице на жилой уровень', hint: 'Ствола пока нет: ЛКМ — удар, F — пинок (оглушает и отбрасывает). Дым в серверной жжёт — потушите стойку или уходите' },
  { id: 'rooms', title: 'Свои комнаты', goal: 'В своей комнате на жилом уровне: наденьте браслет «Пульс-3» и заберите снаряжение', hint: 'У каждого — своя комната (А1, Б2…): браслет лежит на столе под лампой, оружие — в шкафчике. Охрана уже на уровне' },
  { id: 'med', title: 'Медотсек', goal: 'Найдите доктора Мирского в медотсеке', hint: 'Доктор на вашей стороне. Рядом с ним — Лиза, дочь смотрителя' },
  { id: 'path', title: 'Путь наверх', goal: 'Поднимитесь на уровень 1: лифт в конце коридора, вентиляция в кафетерии или грузовой подъёмник за реактором', hint: 'Лифт — наверху ждёт охрана. Вентиляция: один подсаживает (держит E), второй лезет. Подъёмник: спуститесь в техтоннели и откройте в реакторном зале три вентиля' },
  { id: 'code', title: 'Код гермодвери', goal: 'Добудьте код в офисе смотрителя (юго-восток)', hint: 'Терминал — Наука 25 · сейф — Взлом 25 · без навыков сейф можно выломать, но поднимется тревога' },
  { id: 'hvat', title: 'Офицер Хват', goal: 'Хват с охраной перекрыл атриум — поговорите с ним (E)', hint: 'В разговоре проверка берётся у лучшего из вас рядом' },
  { id: 'door', title: 'Гермодверь', goal: 'Введите код на терминале у западной стены, затем держите рычаг', hint: 'Дверь открывается 20 с, пока рычаг держат. Турели у двери можно взломать — терминал у восточной стены (Наука 30)' },
  { id: 'exit', title: 'Наружу', goal: 'Выйдите через пещеру на поверхность', hint: 'Все живые игроки должны дойти до выхода' },
  ...STAGES2,
];
/** Глава 1 (побег) — стадии до S.exit включительно; дальше — поверхность (глава 2) */
export const CH1_LAST = S.exit;
/** Турели у гермодвери: молчат, пока идёт разговор с Хватом; со стадии «Гермодверь» или с началом боя — огонь */
export const TURRETS: [number, number][] = [[-9.5, -10.3], [9.5, -10.3]];
/** Маршрут робота-уборщика по коридору жилого уровня (туда-обратно) */
export const VACUUM_ROUTE: [number, number][] = [[146, -0.6], [178, -0.6]];
export const VACUUM_LINES = {
  alarm: 'РУ-3 «Пылесос»: ОБНАРУЖЕН МУСОР В ФОРМЕ ЖИТЕЛЯ. Вызываю службу порядка!',
  hacked: 'РУ-3 «Пылесос»: Протокол обновлён. Режим — ГЕНЕРАЛЬНАЯ УБОРКА. Мусор — охрана.',
  off: 'РУ-3 «Пылесос»: Аварийная оста… вжжж… нов…',
  work: ['Вжжжжжж!', 'Охранник классифицирован как крупный мусор. Утилизирую.', 'Не двигайтесь. Я вас почищу.', 'Пятно на полу. Пятно — это вы.', 'Сопротивление засоряет фильтр!'],
};
/** Перегруз реактора: 5 минут на всю миссию; не успели — отряд падает, стадия заново, аварийные стержни дают ещё 2 минуты */
export const REACTOR_TIME = 300, REACTOR_RETRY = 120;
export const DOOR_TIME = 20;            // с — открытие при удержанном рычаге
export const DOOR_DECAY = 0.03;         // доля в секунду — закрывается без рычага
export const DOOR_WAVES = [0.02, 0.35, 0.7];   // при какой доле открытия идёт волна охраны
export const WAVE_SIZE = [3, 3, 4];     // охранников в волне (× масштаб отряда)
export const MISSION_XP = 250;
/** Соло: рычаг фиксируется клином — держать не нужно, но дверь идёт в 1,5 раза дольше (08-duo-design) */
export const SOLO_DOOR_K = 1.5;
const C1: [number, number][] = [[-1.2, 15.5], [1.2, 15.5], [-1.2, 17.5], [1.2, 17.5]];   // коридор уровня 1
export const CHECKPOINT: [number, number][][] = [
  [[72, 11], [74.5, 11], [72, 12.6], [74.5, 12.6]],          // тревога — серверная
  [[142.5, -0.8], [142.5, 0.8], [144, -0.8], [144, 0.8]],    // свои комнаты — у лестницы жилого уровня
  [[166, 0], [168, 0], [166, -1], [168, -1]],                // медотсек — коридор у медотсека
  [[166, 0], [168, 0], [166, -1], [168, -1]],                // путь наверх
  C1, C1,                                                    // код, Хват — коридор уровня 1
  [[-2, 6], [2, 6], [-4, 7], [4, 7]],                        // дверь — атриум
  [[-1.5, -13], [1.5, -13], [-1.5, -14.5], [1.5, -14.5]],    // наружу — пещера
  ...CHECKPOINT2,
];

// ——— диалог с Хватом (вместо Ink — граф в данных; формат совместим с переносом в Ink позже) ———
export interface DlgOption { text: string; check?: { skill: string; req: number }; ok: string; fail?: string; /** реплика видна, только когда есть флаг миссии или легенд (список — хватит любого) */ needFlag?: string | string[]; /** …и пока нет ни одного из этих */ hideFlag?: string | string[]
  /** заплатить крышками (у говорящего): не хватает — переход в fail */
  pay?: number }
/** end — исход разговора: глава 1 — surrender/fight/duel/lisa/nolisa; глава 2 — ключи в Mission.endDialog (gate, sheriff_job, …) */
export interface DlgNode { who: string; text: string; options?: DlgOption[]; end?: string; /** услышали это — отряд теперь знает: ставится флаг, и у других жителей открываются вопросы */ mark?: string }
/** Видна ли реплика: никто не спрашивает о том, чего отряд ещё не узнал */
export const optionOpen = (o: DlgOption, has: (flag: string) => boolean): boolean => (!o.needFlag || [o.needFlag].flat().some(has)) && !(o.hideFlag && [o.hideFlag].flat().some(has));
export const HVAT_DIALOG: Record<string, DlgNode> = {
  start: { who: 'Офицер Хват', text: 'Стоять! Смотритель сказал: вы заражены внешним влиянием. Руки за голову — медленно. Без глупостей, я вас с пелёнок знаю.',
    options: [
      { text: '[Лиза] «Дядя Хват, это я. Отец врёт — ты же сам слышал запись.»', ok: 'yield_lisa', needFlag: 'lisaNear' },
      { text: 'Хват, ты слышал кассету Веры. Смотритель врёт — и тебе тоже.', check: { skill: 'Красноречие', req: 40 }, ok: 'yield', fail: 'angry' },
      { text: 'Посмотри на меня. Ты правда хочешь это проверить?', check: { skill: 'СИЛ', req: 7 }, ok: 'duel', fail: 'laugh' },
      { text: 'Отдай пульт по-хорошему — и разойдёмся.', ok: 'threat' },
      { text: '[Выхватить пистолет]', ok: 'fight' },
    ] },
  yield: { who: 'Офицер Хват', text: '…Чёрт. Я слышал эту запись. Двадцать лет я охранял дверь, которую незачем было закрывать. Ребята, опустить оружие. Идите. Быстро, пока я не передумал.', end: 'surrender' },
  yield_lisa: { who: 'Офицер Хват', text: 'Лиза?.. Ты-то куда… Эх. Я качал тебя на руках, девочка. Ребята, опустить оружие. Уводите её отсюда — быстро.', end: 'surrender' },
  angry: { who: 'Офицер Хват', text: 'Красиво говоришь. Как твой отец. Взять их!', end: 'fight' },
  duel: { who: 'Офицер Хват', text: 'Ха! А ты вырос, громила. Ладно. Парни, назад — это между нами.', end: 'duel' },
  laugh: { who: 'Офицер Хват', text: 'Проверить? Да я тебя в тире учил пистолет держать. Взять их!', end: 'fight' },
  threat: { who: 'Офицер Хват', text: 'По-хорошему уже не выйдет. Огонь!', end: 'fight' },
  fight: { who: 'Офицер Хват', text: 'Ах вы ж… Огонь!', end: 'fight' },
};
export const DOCTOR_DIALOG: Record<string, DlgNode> = {
  start: { who: 'Доктор Мирский', text: 'Тише, тише. Я знал, что этот день наступит. Держите: стимуляторы и ключ-карта уровня 1 — лифт в конце коридора. И ещё… Лиза. Она слышала больше, чем вы. Возьмёте её?',
    options: [
      { text: 'Лиза, идёшь с нами? Снаружи понадобится медик.', ok: 'take' },
      { text: 'Там слишком опасно. Пусть остаётся — так будет лучше.', ok: 'leave' },
    ] },
  take: { who: 'Лиза Глухова', text: 'Наконец-то. Я пойду за вами — держитесь впереди, я прикрою стимуляторами. Только не бросайте меня, если что.', end: 'lisa' },
  leave: { who: 'Лиза Глухова', text: 'Понятно. Тогда я останусь и расскажу всем правду. Кто-то же должен. Идите.', end: 'nolisa' },
};
export const DIALOGS: Record<string, Record<string, DlgNode>> = { hvat: {} as Record<string, DlgNode>, doctor: DOCTOR_DIALOG, ...DIALOGS2, ...PLACE_DIALOGS };
export const HVAT_TALK_RADIUS = 10;

/** Лиза-компаньон (флаг lisa): ходит за отрядом, держится за спинами, лечит упавшего стимулятором раз в 60 с; её можно ранить и нести.
 *  Не умирает — лежит раненой, пока её не поднимут (E 4 с) или не унесут на плече. Выход из главы — только вместе с ней. */
export const LISA = {
  hp: 90, walk: 3.4, run: 5.2, keep: 2.4,        // держится в 2,4 м за ближайшим игроком
  retreat: 12,                                    // враг ближе — уходит за спину игрока (по другую сторону от врага)
  healCd: 60, healTime: 1.6, healRange: 25, healHp: 0.5,   // стимулятор: поднимает упавшего с 50% ХП
  catchUp: 2.5,                                   // с — на уровне никого нет: догоняет отряд (лифт, вентиляция, лестница)
  look: { sex: 'f', hair: 'Hair_Long', hairColor: '#d8b46e', suit: '#2d5fb0', trim: '#f2f2f2', num: '67', height: 0.96, build: 0.3 },
};     // «лучший из вас рядом» — в этом радиусе от Хвата

export const LOUDSPEAKER = [
  'Смотритель (громкоговоритель): Жители Убежища 67, сохраняйте спокойствие. Дверь будет закрыта через…',
  'Смотритель: Вы не понимаете, что там. Там ничего нет. Слышите? Ни-че-го.',
  'Смотритель: …Если всё-таки вернётесь — постучите. Мы не откроем.',
];

DIALOGS.hvat = HVAT_DIALOG;
