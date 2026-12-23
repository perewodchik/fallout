// Сообщения клиент ↔ сервер (Colyseus сам упаковывает в msgpack). См. docs/03-networking.md
import type { Input } from './movement.ts';
import type { Look, Profile } from './profile.ts';
import type { ProgView } from './progression.ts';
import type { SnapCar } from './vehicles.ts';
import type { JobState, EventKind, Mods } from './economy.ts';
import type { RoutineKind } from './routine.ts';
export type Anim = 'idle' | 'walk' | 'run' | 'crouch' | 'jump';
/** Клиент → сервер. При входе: joinOrCreate(ROOM, JoinOptions) */
export interface JoinOptions { name: string; look: Look; profile: Profile; /** ключ сохранения жителя у хоста */ heroId?: string; /** сборка страницы: старая вкладка не должна играть с новым сервером */ build?: string }
/** Сервер обновился, а вкладка осталась старой: текст отказа при входе (новая страница сама перезагрузится) */
export const OLD_PAGE = 'Игра обновилась — обновите страницу (F5)';
export interface MsgInputs { inputs: Input[] }               // 'in' — пачка вводов за кадр
export interface MsgPing { t: number }                        // 'ping'
/** Сервер → клиент */
export interface MsgHello { id: string; urls: string[]; code: string
  /** Личный ключ браслета: ссылка для телефона <адрес>/#pip=<ключ>. У телефона здесь же — чей это браслет */
  pip?: string; phone?: { profile: Profile; look: Look } }   // 'hello'
/** 'roster' — «медленное» состояние отряда: рассылается при входе/выходе. color = окантовка (уникальна в комнате) */
export interface RosterEntry { id: string; name: string; color: string; look: Look; level: number; xp: number; maxHp: number; /** место в отряде 0–3: чья комната, кровать и браслет */ slot: number; /** браслет надет */ pip?: boolean; /** к браслету подключён телефон */ phone?: boolean; /** активный титул из заслуг */ title?: string }
export interface MsgRoster { players: RosterEntry[]; note?: string }
/** 'snap': t — тик сервера; acks — последний применённый seq по игрокам;
 *  p — [id, x, y, z, yaw, anim, vx, vy, vz, на земле] (скорости нужны клиенту для сверки предсказания; имя и внешность — в 'roster') */
export type SnapPlayer = [string, number, number, number, number, Anim, number, number, number, 0 | 1,
  /*10 хп 0–1 (от базового макс. ХП)*/ number, /*11 состояние*/ PlayerState, /*12 патроны*/ number, /*13 перезарядка*/ 0 | 1, /*14 ревайв 0–1*/ number, /*15 таймер нокдауна/возрождения, с*/ number, /*16 прицел*/ 0 | 1,
  /*17 ОД 0–1*/ number, /*18 гранат*/ number, /*19 в Пульсе*/ 0 | 1, /*20 его несут*/ 0 | 1, /*21 несёт раненого*/ 0 | 1, /*22 взаимодействие 0–1*/ number, /*23 оружие в руках: номер в WEAPON_IDS + 1, 0 — без оружия*/ number,
  /*24 радиация 0–1 (рад / 1000)*/ number, /*25 флаги рад: 1 — Рад-Щит, 2 — нельзя поднять (1000 рад)*/ number?];
export const PS = { Ok: 0, Down: 1, Dead: 2 } as const;
export type PlayerState = 0 | 1 | 2;
/** Враг: [id, тип, x, z, yaw, состояние, хп 0–1, флаги: 1 — на нашей стороне (взломан)] */
export type SnapEnemy = [number, string, number, number, number, EnemyState, number, number?];
/** Лиза-компаньон: [x, y, z, yaw, анимация, состояние (PS), хп 0–1, ревайв 0–1] */
export type SnapLisa = [number, number, number, number, Anim, PlayerState, number, number];
export const ES = { Idle: 0, Chase: 1, Attack: 2, Dead: 3 } as const;
export type EnemyState = 0 | 1 | 2 | 3;
/** Граната в полёте: [id, x, y, z] */
export type SnapNade = [number, number, number, number];
export interface MsgSnap { t: number; acks: Record<string, number>; p: SnapPlayer[]; e: SnapEnemy[]; g: SnapNade[]; /** открытие гермодвери 0–1 */ d: number
  /** Лиза, если идёт с отрядом */ l?: SnapLisa; /** Клод: то же, признак прицеливания и поза (танец, присед, работа руками — KLOD_EMOTES и work) */ k?: [...SnapLisa, 0 | 1, string]; /** перегруз реактора: секунд до взрыва */ rt?: number; /** машины (на поверхности) */ c?: SnapCar[] }
/** Клиент → сервер: 'use' { id, on } — начать/прекратить взаимодействие (удержание E); 'say' { i } — выбрать реплику; 'restart' — заново */
/** Сервер → клиенты: 'quest' — состояние миссии (при изменениях) */
export interface QuestStats { id: string; name: string; kills: number; revives: number; downs: number }
export interface MsgQuest { stage: number; flags: Record<string, boolean>; hvat: 'idle' | 'talk' | 'surrender' | 'fight' | 'duel' | 'dead'; wipe: number
  done?: { seconds: number; xp: number; stats: QuestStats[]; pacifist: boolean }
  /** Глава 2: заказы доски и текущее случайное событие пустоши */
  jobs?: JobState[]; ev?: MsgEvent | null }
/** Случайное событие: вид, имя, где, секунд до конца */
export interface MsgEvent { kind: EventKind; name: string; x: number; z: number; t: number; done?: boolean }
/** 'clock' — часы долины (А2): минуты суток 0–1440, день (1+), текущая скорость (игр. мин/с) */
export interface MsgClock { t: number; day: number; rate: number }
/** 'routine' — расписание старого мира (А3): сирена, разбрызгиватели, гараж, ТВ, фонари, письма */
export interface MsgRoutine { kind: RoutineKind; active: boolean; left?: number; text?: string }
/** 'letters' — прочитанные довоенные письма игрока/отряда */
export interface MsgLetters { ids: string[] }
/** 'camp' — костры и состояние привала (А4) */
export interface CampCookSnap { item: string; out: string; t: number; ready: boolean; burned: boolean }
export interface CampFireSnap { id: string; name: string; x: number; z: number; kit?: boolean; burnLeft?: number; seated: string[]; watch: string[]; cooking: CampCookSnap[]; phase: 'idle' | 'rest' | 'wait'; restT: number; waitTo?: string; question?: string; harmonica: string[] }
export interface MsgCamp { fires: CampFireSnap[]; rested: Record<string, number> }
/** 'shop' — только покупателю: запас и касса торговца, скидка (спасли караван) */
export interface MsgShop { id: string; items: Record<string, number>; caps: number; disc: number }
/** 'panel' — только владельцу: открыть окно торговли, доски, верстака, лючка бомбы или города «Прогресс» (по E) */
export interface MsgPanel { kind: 'shop' | 'board' | 'bench' | 'mirror' | 'stock' | 'neon' | 'bomb' | 'zavtra' | 'loot' | 'trophies' | 'shame'; id: string }
/** 'lootbox' — открывшему: что лежит в ящике, сумке или тайнике прямо сейчас */
export interface MsgLootBox { id: string; name: string; x: number; z: number; r: number; items: Record<string, number>; foreign: boolean; note: string }
/** 'dlg' — диалог: узел, кто говорит за отряд, результаты проверок (у лучшего рядом); null — закрыт */
export interface DlgCheck { i: number; who: string; value: number; ok: boolean }
/** 'inv' — только владельцу: инвентарь, вес, предел, какие контейнеры уже обысканы им */
export interface MsgInv { items: Record<string, number>; weight: number; limit: number; looted: string[]; /** моды пистолета */ mods?: Mods
  /** патроны в магазинах стволов, которые сейчас не в руках */ mags?: Record<string, number>
  /** прокачка: вложенные очки, перки и сколько очков ещё свободно */ prog?: ProgView }
/** 'drops' — всем: сумки с лутом с убитых врагов [id, x, z] */
export interface MsgDrops { d: [number, number, number][] }
/** 'hack' — всем: экран взлома терминала (пароль на клиент не уходит) */
export interface MsgHack { open: boolean; id: string; hacker: string; words: string[]; removed: string[]; log: { w: string; like: number }[]; tries: number; len: number; seed: number }
/** 'pick' — только вскрывающему: верный угол и ширина зоны (локальная мини-игра); всем — кто вскрывает */
export interface MsgPick { open: boolean; id: string; picker: string; sweet?: number; zone?: number; pins?: number }
export interface MsgDlg { npc?: string; node: string | null; speaker: string; /** слова реплики, если они зависят от дел отряда */ text?: string; checks: DlgCheck[]; result?: { i: number; ok: boolean; who: string } }
/** Клиент → сервер: выстрел. o — начало луча (камера), d — направление (с разбросом), vt — время мира, которое видел стрелок (лаг-компенсация);
 *  ds — у дроби остальные дробины (направления), w — каким стволом стрелял (сервер сверяет с тем, что в руках).
 *  'weapon' { id } — взять ствол из инвентаря (колесо мыши, 1 — предыдущий) */
export interface MsgFire { seq: number; o: [number, number, number]; d: [number, number, number]; vt: number; ds?: [number, number, number][]; w?: string; /** в кого попал луч на экране стрелка: номер врага и высота попадания — по каждой пуле (0 — мимо) */ h?: ([number, number] | 0)[] }
/** Сервер → клиенты: события боя для эффектов и интерфейса */
export type Fx =
  | { k: 'shot'; by: string; o: [number, number, number]; e: [number, number, number]; hit: 0 | 1 | 2; w?: string; es?: [number, number, number][] }   // 0 — мимо, 1 — стена, 2 — враг; es — концы остальных дробин
  | { k: 'hit'; by: string; eid: number; dmg: number; part: string; crit: boolean; kill: boolean; name: string; w?: string }
  | { k: 'hurt'; id: string; dmg: number; from: number }
  | { k: 'atk'; eid: number }
  /** звякнула бутылка на Дереве жажды */ | { k: 'ding'; n: string }
  | { k: 'down'; id: string } | { k: 'up'; id: string; by: string } | { k: 'respawn'; id: string } | /** Перенесла админка: взгляд ведёт клиент, поэтому куда смотреть — отдельно */ { k: 'warp'; id: string; yaw: number }
  | { k: 'xp'; amount: number; why: string } | { k: 'level'; id: string; level: number }
  /** перк: взят или сработал («Везунчик») */ | { k: 'perk'; id: string; text: string }
  | { k: 'kick'; by: string } | { k: 'bump'; by: string; id: string }   // bump — пинком достался напарник
  | { k: 'melee'; by: string; w: 'fists' | 'baton' }
  /** Переход между уровнями начался (rides.ts): модель и камеру ведёт клиент */ | { k: 'ride'; by: string; id: string; /** сдвиг пути по x: двое в одной кабине лифта */ o?: number }
  /** Переезд с затемнением (Серпантин «Прогресса»): ids — кому темнеет экран, label — подпись, t — длина, с */ | { k: 'transit'; ids: string[]; label: string; t: number }
  /** Сцена Серпантина (legends/serpentine.ts): машина car едет по пути dir; lead — сколько секунд до старта пути (вниз — затемнение), from — где стояла у шлагбаума */ | { k: 'serp'; car: number; dir: 'up' | 'down'; lead: number; from?: [number, number] }
  | { k: 'carry'; by: string; id: string; on: boolean }
  | { k: 'pulse'; by: string; eid: number; shots: number; chance: number } | { k: 'sync'; eid: number; by: string[] }
  | { k: 'boom'; x: number; y: number; z: number; by: string; hits: number }
  | { k: 'eshot'; eid: number; o: [number, number, number]; e: [number, number, number]; hit: boolean }
  /** Снайпер-рейдер целится: блик прицела на t секунд */ | { k: 'glint'; eid: number; t: number }
  | { k: 'got'; id: string; items: Record<string, number>; from: string } | { k: 'heal'; id: string; item: string }
  | { k: 'rad'; id: string; what: 'shield' | 'cure' | 'inject' | 'dead' | 'doc'; by?: string }
  /** База: поставили, снесли, починили, удар врага, пролом, сложили на склад */ | { k: 'build'; what: 'place' | 'plan' | 'remove' | 'fix' | 'hit' | 'break' | 'stock'; x: number; z: number; lv: number; by: string; t: string }
  /** Машина: сели, вышли, гудок, удар, приземление, наезд, починили, загорелась; v — м/с */ | { k: 'car'; id: number; by: string; what: 'in' | 'out' | 'horn' | 'crash' | 'land' | 'ram' | 'fix' | 'fire'; v?: number }
  /** Житель среагировал: поза на t секунд, x z — на что */ | { k: 'folk'; id: string; mood: FolkMood; t: number; x: number; z: number }
  | /** враг насторожился, поднял тревогу, ищет, вернулся; text — у людей */ { k: 'shout'; eid: number; mood: 'wary' | 'fight' | 'search' | 'home'; text: string }
  | { k: 'say'; who: string; text: string; /** слышно только рядом: x, z, радиус (репродукторы, роботы) */ near?: [number, number, number] } | { k: 'used'; id: string; by: string; how: string } | { k: 'deny'; id: string; text: string } | /** спокойная строка сверху: счёт заказа, «осталось двое» */ { k: 'tally'; text: string } | /** пианино: кто и какая нота (MIDI) */ { k: 'note'; by: string; n: number }
  /** Заслуга открыта (ретро-плашка и реплика браслета) */ | { k: 'ach'; id: string; achId: string; name: string; desc: string; reward: string; line: string; by: string; duo?: boolean; shame?: boolean }
  /** Коллекционная находка подобрана или выдана */ | { k: 'find'; setId: string; itemId: string; name: string; setName: string; count: number; total: number; by: string; complete?: boolean };
/** Разговор с жителем своими словами: think — думает, say — ответил, off — разум не подключён (ответ готовой фразой) */
export interface MsgTalk { npc: string; name: string; q: string; a?: string; st: 'think' | 'say' | 'off' }
/** Ближе этого житель слышит, что говорят ему, м */
export const TALK_NEAR = 3.4;
export type FolkMood = 'scared' | 'hands' | 'alert' | 'bump' | 'cheer' | 'greet';
export interface MsgFx { fx: Fx[] }
export interface MsgPong { t: number; st: number }           // 'pong'
export const animOf = (vx: number, vz: number, ground: boolean, crouch: boolean): Anim => {
  if (!ground) return 'jump'; const s = Math.hypot(vx, vz); if (crouch) return 'crouch'; return s > 4.5 ? 'run' : s > 0.3 ? 'walk' : 'idle';
};
