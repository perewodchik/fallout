// Авторитетная комната мира: движение, бой (хитскан с лаг-компенсацией), ИИ врагов, нокдаун и ревайв, миссия. См. docs/03-networking.md, docs/systems/combat.md
import { renameId } from './renameId.ts';
import { NpcTalk } from './NpcTalk.ts';
import { RedBarrels } from './RedBarrels.ts';
import type { Box } from '@db/shared';
import { barrelOf, OLD_PAGE, bodyBase, STAGES, CH1_LAST, WHEEL, HMYR_ZONE } from '@db/shared';
import { Room, type Client } from 'colyseus';
import { Mission, chapterStartInv } from './Mission.ts';
import { Saves } from './persistence.ts';
import { Garage } from './Garage.ts';
import { Base } from './Base.ts';
import { Power } from './Power.ts';
import { LootWindow } from './LootWindow.ts';
import { Lisa } from './Lisa.ts';
import { KlodCrew } from './Klod.ts';
import { Routine } from './Routine.ts';
import { recordTick } from './admin/Metrics.ts';
import { pushEvent } from './admin/EventTap.ts';
import { Camp } from './Camp.ts';
import { safeSpot } from './SafeSpot.ts';
import { Chairs } from './Chairs.ts';
import { Marks } from './Marks.ts';
import { Emotes } from './Emotes.ts';
import { walkPath } from './WalkPath.ts';
import { Senses, type Mind } from './Senses.ts';
import { Legends } from './legends/Legends.ts';
import { VaultsController } from './vaults/VaultsController.ts';
import { Achievements } from './Achievements.ts';
import { updateBeast } from './Fauna.ts';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { MAX_PLAYERS, SERVER_HZ, SNAP_HZ, MAX_INPUTS_PER_TICK, INPUT_DT, TRIM_COLORS, WORLD, step, spawnState, sanitize, animOf, pushOut, shove,
  sanitizeLook, GOLD_SUIT, SUITS, validateProfile, randomProfile, derived, skillValue, WEAPONS, ENEMIES, damage, rayBox, rayBody, raySheet, sheetScore, bodySize, bodyPart, levelOf, xpTotal,
  KICK, MELEE, meleeTarget, type MeleeKind, meleeKind, meleeDamage, GRENADE, PULSE, kickDamage, nadeLaunch, nadeStep, blastDamage, pulseChance, type Nade,
  pathStep, floorAt, terrainAt, rayTerrain, levelAt, ceilAt, S, enemyHitChance, weaponOf, noiseOf, reloadTime, falloffMul, WEAPON_IDS, type Mods, type Weapon, INTERACT, setDoorOpen, VACUUM_ROUTE, VACUUM_LINES,
  GIVE_RADIUS, giveCount, canGive, ITEMS, START_INV, START_BG_ITEM, CONTAINERS, LOOT_RADIUS, PICKUP_RADIUS, invWeight, carryLimit, healAmount, addItems, rollLoot, type Inv, type MsgInv,
  HAUL, haulMul, CARRY_SPEED, DOWN_TIME, REVIVE_TIME, REVIVE_HP, REVIVE_DIST, RESPAWN_TIME, DOWNED_SPEED, EYE, PS, ES,
  RAD_MAX, RAD_STEP, RAD_GLOW_TIER, radRate, radEffects, radResist, radCurePrice, sheltered, inHub, placeAt, izdelieBombRad,
  DAY_MINUTES, DEFAULT_DAY_MIN, START_WORLD_TIME, clockRateFor, wrapTime,
  applyProg, emptyProg, sanitizeProg, spendSkill, takePerk, progView, hasPerk, perkById, type Prog,
  type PState, type Input, type MsgSnap, type MsgHello, type MsgRoster, type MsgClock, type Look, type Profile, type Fx, type EnemyDef, type PlayerState, type EnemyState, type SnapEnemy } from '@db/shared';

export interface Player {
  id: string; name: string; color: string; slot: number; s: PState; queue: Input[]; ack: number; crouch: boolean; aim: boolean
  look: Look; profile: Profile; level: number; xp: number
  hp: number; maxHp: number; state: PlayerState; timer: number; ammo: number; reloadT: number; nextShot: number; gunSkill: number
  revive: number; revivingId: string; reviveHeld: number; lastHurt: number
  ap: number; apMax: number; kickCd: number; meleeSkill: number; nadeSkill: number; medSkill: number
  /** Инвентарь (патроны в запасе, гранаты, химия…), обысканные им контейнеры, лечение во времени */
  /** Ключ сохранения жителя (из браузера игрока); пусто — гость без сохранения */
  heroId: string; /** ключ, с которым телефон подключается к этому браслету */ pipKey?: string; slots?: Record<string, string>
  inv: Inv; looted: Set<string>; /** начатые ящики: что там осталось */ boxes: Record<string, Inv>; heals: { left: number; rate: number }[]; client: Client | null
  pulse: { eid: number; shots: number; next: number; chance: number } | null
  carrying: string; carriedBy: string
  /** Пауза ближнего боя; ствол убран вручную (X) — не доставать сам */
  /** связь потеряна, ждём возвращения */ offline?: boolean; /** играет за ПК хоста */ host?: boolean; /** предметы в кадре в миг последней фразы: имя, x, z */ see?: [string, number, number][]; /** точка под прицелом в миг последней фразы: «иди туда» */ aimAt?: [number, number]; chatAt?: number
  meleeCd: number; holstered: boolean; /** удар в полёте: когда долетит */ swing: { t: number; yaw: number; kind: MeleeKind | 'kick' } | null
  /** едет между уровнями (rides.ts): сколько прошло, сменил ли уровень */ ride: { id: string; t: number; done: boolean; off?: number } | null
  /** Удержание E на предмете миссии */
  use: { id: string; t: number; hold: number; how: string; /** идёт к рабочему месту, с */ walk?: number; /** дошёл */ here?: boolean } | null
  /** Моды пистолета (верстак, M5) — сохраняются с жителем */
  mods: Mods
  /** Ствол в руках ('' — без оружия), патроны в магазинах остальных стволов, предыдущий ствол (клавиша 1) */
  weapon: string; mags: Record<string, number>; prevWeapon: string
  /** Радиация (А1): накопленная доза 0–1000, базовое макс. ХП, таймер Рад-Щита, капельницы Рад-Вона, запрет ревайва (1000 рад), лимит бега при 600+ */
  rads: number; baseMaxHp: number; radShieldT: number; radCures: { left: number; rate: number }[]; noRevive: boolean; /** Где игрок вошёл на этот уровень: в убежище встают у входа, а не за километр в хабе */ entry?: { lv: number; x: number; z: number }; sprintT: number; sprintCd: number; rested?: boolean
  /** Прокачка: ПРОФИЛЬ из редактора без прибавок, вложенные очки и перки; когда «Везунчик» снова готов (мс); пауза «Тарана» */
  base: Profile; prog: Prog; luckyAt: number; ramCd: number
  god?: boolean; frozen?: boolean; frozenUntil?: number
  /** Активный титул из системы заслуг */ title?: string
}
interface Grenade extends Nade { id: number; by: string }
const SLIDE = 9;   // как быстро гаснет толчок, 1/с
export interface Enemy { id: number; def: EnemyDef; x: number; z: number; yaw: number; hp: number; maxHp: number; state: EnemyState; t: number; target: string; hist: { t: number; x: number; z: number }[]; stun: number; /** толчок: скорость, м/с */ kx: number; kz: number; pulsedBy: Map<string, number>
  /** Охрана до начала боя — стоит и следит; уходящая (сдались) — идёт на пост и исчезает */
  /** вид: 4 — тарелка разбита, 8 — сидит и слушает (передача у «Волны») */ fl?: number; passive: boolean; leaving: boolean; fireT: number; strafe: number; strafeT: number
  /** Взломан — на стороне отряда (турели, «Пылесос»): бьёт охрану, игроки его не трогают */
  ally: boolean; owner: string
  /** «Пылесос» выключен аварийной кнопкой; sayT — пауза между репликами робота */
  off: boolean; sayT: number
  /** Метка сценария: засада, логово, заказ (job:id), событие (ev) — по ней считают, что все побеждены */
  tag: string
  /** Услышал выстрел: столько секунд ищет стрелка дальше обычного (60 м) */
  alert: number; /** чутьё лагерного врага (Senses.ts) */ mind?: Mind
  /** Стрельба очередью: выстрелов осталось; снайпер — сколько ещё целится (сек); зверь — убегает ещё flee с, дом (для стаи и стада) */
  burst: number; aimT: number; fleeT: number; home: [number, number]; wp?: [number, number]
  /** обход препятствия (approach): путь и мерка, сколько прошёл за полсекунды */ way?: { path: [number, number][]; i: number; x: number; z: number; bx: number; bz: number; n: number; wait: number } }
/** Кого могут атаковать враги: игрок или Лиза-компаньон */
export type Target = Player | Lisa;

const LAG = Number(process.env.LAG_MS || 0);   // искусственный пинг (RTT) для проверки сетевого кода: по LAG/2 в каждую сторону
const later = (fn: () => void) => (LAG ? setTimeout(fn, LAG / 2) : fn());
const GOD = !!process.env.GOD_MODE;            // отладка и скриншоты: игроков не ранят
const TICK_MS = 1000 / SERVER_HZ, DT = 1 / SERVER_HZ;
const REWIND_MAX_MS = 500;
/** Масштаб от числа игроков (04-game-logic): ХП врагов и их число; дуэт — эталон */
const SCALE: Record<number, [number, number]> = { 1: [0.8, 0.75], 2: [1, 1], 3: [1.25, 1.3], 4: [1.5, 1.6] };
const BASE_GHOULS = 3;
const pistol = WEAPONS.pistol10;
/** Ствол в руках игрока (у пистолета — с модами верстака) */
const gunOf = (p: Player): Weapon => weaponOf(p.weapon || 'pistol10', p.mods, p.profile.perks);
/** Вооружён: ствол в руках и есть в инвентаре */
export const armed = (p: Player) => !!p.weapon && (p.inv[p.weapon] ?? 0) > 0;
/** Хитбокс врага: рост, радиус, высота полёта */
export const bodyOf = (d: EnemyDef): [number, number, number] => [...bodySize(d), bodyBase(d)];

/** Предметы в кадре приходят от клиента: имя — только буквы, место — не дальше 90 м */
const cleanSee = (v: unknown, at: { x: number; z: number }): [string, number, number][] => Array.isArray(v) ? v.slice(0, 24).flatMap(q => Array.isArray(q) && typeof q[0] === 'string' && /^[а-яё ]{3,40}$/i.test(q[0]) && Number.isFinite(q[1]) && Number.isFinite(q[2]) && Math.hypot(q[1] - at.x, q[2] - at.z) < 90 ? [[q[0], q[1], q[2]] as [string, number, number]] : []) : [];

export class WorldRoom extends Room {
  maxClients = MAX_PLAYERS * 3;   // жители и их телефоны; жителей — не больше MAX_PLAYERS (onJoin)
  /** Телефоны-браслеты: сессия телефона → id жителя */
  phones = new Map<string, { client: Client; owner: string }>();
  /** Ключ браслета жителя — один, пока работает сервер: переподключился — сканировать заново не надо */
  static pipKeys = new Map<string, string>();
  players = new Map<string, Player>();
  enemies: Enemy[] = [];
  nades: Grenade[] = [];
  drops: { id: number; x: number; z: number; items: Inv; /** надбавка «Старьёвщика» уже учтена */ scav?: boolean }[] = [];
  nextDropId = 1;
  nextNadeId = 1;
  nextEnemyId = 1;
  spawnCd = 5;                 // первые гули — через 5 с после входа: успеть осмотреться
  tick = 0;
  snapAcc = 0;
  fx: Fx[] = [];
  /** Отключить врагов (тесты движения/сети) */
  static noEnemies = !!process.env.NO_ENEMIES;
  /** ARENA=1 — песочница M2: бесконечные гули из вентиляции, без сценария */
  static arena = !!process.env.ARENA;
  /** START_STAGE=code (или номер) — начать главу с нужной стадии: разработка и автотесты */
  /** Новый мир начинается с пролога M00 (тир и серверная): включает index.ts, тесты и START_STAGE — сразу со стадии */
  static prologue = false;
  static startStage = ((v: string) => (S as Record<string, number>)[v] ?? (Number(v) || 0))(process.env.START_STAGE ?? '');
  mission: Mission | null = null;
  /** Напарник Клод: включает index.ts (в тестах по умолчанию его нет) */
  static klodOn = false;
  klod: KlodCrew | null = null;
  /** Свободный разговор с жителями */
  npcs: NpcTalk | null = null;
  /** Компаньоны, которых можно поднять, нести и посадить в машину */
  get pals(): Lisa[] { return [this.mission?.lisa, this.klod?.body].filter(Boolean) as Lisa[]; }
  garage = new Garage(this);
  barrels = new RedBarrels(this);
  base = new Base(this);
  routine = new Routine(this);
  camp = new Camp(this); chairs = new Chairs(this);
  marks = new Marks(this); emotes = new Emotes(this); senses = new Senses(this);
  legends = new Legends(this);
  vaults = new VaultsController(this);
  achievements = new Achievements(this);
  static urls: string[] = [];
  /** Сборка страницы, которую раздаёт сервер (index.ts); пусто — не проверяем */
  static build = '';
  /** Папка сохранений хоста (SAVE_DIR, по умолчанию apps/server/saves); null — без сохранений (тесты, NO_SAVE=1) */
  static saveDir: string | null = process.env.NO_SAVE ? null : process.env.SAVE_DIR || fileURLToPath(new URL('../saves', import.meta.url));
  saves: Saves | null = null;
  autosaveT = 0;
  radAcc = 0;
  /** Часы долины (А2): минуты суток 0–1440, день (1+), скорость (игр. мин/с), ускорение (привал) */
  worldTime = START_WORLD_TIME;
  worldDay = 1;
  clockBaseRate = clockRateFor(Number(process.env.DAY_MIN) || DEFAULT_DAY_MIN);
  clockPaused = false;
  suppressSaveOnDispose = false;
  adminQueue: (() => void)[] = [];
  clockBoost = 1;
  clockSyncT = 0;
  static code = String(1000 + Math.floor(Math.random() * 9000));
  /** Работающая комната — для /api/info (начальный экран показывает, кто в игре и где сюжет) */
  static live: WorldRoom | null = null;
  /** Кратко для начального экрана: кто в игре, глава и цель, уровень жителя у этого хоста */
  static info(hero?: string) {
    const r = WorldRoom.live, m = r?.mission;
    // в мире никого — читаем с диска: житель и глава видны и до первого входа
    const disk = r?.saves ?? (WorldRoom.saveDir ? new Saves(WorldRoom.saveDir) : null), w = m ? null : disk?.loadWorld();
    const players = r ? [...r.players.values()].filter(p => !p.offline).map(p => ({ name: p.name, color: p.color, level: p.level })) : [];
    const stage = m ? m.stage : w ? w.stage : -1, done = m ? !!m.done : !!w?.done, st = STAGES[Math.min(stage, STAGES.length - 1)];
    const on = hero && r ? [...r.players.values()].find(p => p.heroId === hero) : undefined;
    const saved = hero && !on ? disk?.loadChar(hero) : null;
    return { players, chapter: stage < 0 ? 0 : stage > CH1_LAST ? 2 : 1, stage: done ? 'Глава пройдена' : st?.title ?? '', level: on ? on.level : saved ? levelOf(saved.xp) : 0, world: !!m || !!w };
  }
  /** «Начать заново» с начального экрана: житель с нуля, а если просит хозяин ПК — и мир с пролога. Возвращает причину отказа или '' */
  static async startOver(hero: string, host: boolean): Promise<string> {
    const r = WorldRoom.live; if (!WorldRoom.saveDir) return 'Сохранения на этом сервере выключены.';
    const on = r ? [...r.players.values()].filter(p => !p.offline) : []; if (on.length) return `Сейчас в игре: ${on.map(p => p.name).join(', ')}. Начать заново можно, когда все выйдут.`;
    try {
      if (r) { r.saveAll(); r.saves = null; r.klod?.forget(); WorldRoom.live = null; }   // комната ещё ждёт отключившихся — дальше она ничего не запишет
      const to = new Saves(WorldRoom.saveDir).archive(hero, host); if (r) await r.disconnect();
      console.log(`[сохранения] начато заново (${host ? 'мир и житель' : 'только житель'}), прежнее: ${to || 'пусто'}`); return '';
    } catch (e) { console.warn('[сохранения] не удалось начать заново', e); return 'Не получилось убрать старое сохранение. Подробности — в окне сервера.'; }
  }

  onCreate() {
    WorldRoom.live = this;
    this.setPatchRate(null);                       // состояние шлём своими снимками, без схемы Colyseus
    this.onMessage('in', (client: Client, msg: any) => later(() => {
      const p = this.players.get(client.sessionId); if (!p || !Array.isArray(msg?.inputs)) return;
      for (const raw of msg.inputs.slice(0, 30)) { const i = sanitize(raw); if (i && i.seq > p.ack && !p.queue.some(q => q.seq === i.seq)) p.queue.push(i); }
      p.queue.sort((a, b) => a.seq - b.seq); if (p.queue.length > 60) p.queue.splice(0, p.queue.length - 60);
      if (typeof msg.aim === 'boolean') p.aim = msg.aim;
      if (typeof msg.revive === 'boolean') p.reviveHeld = msg.revive ? 1 : 0;
    }));
    // силовая броня: надеть, выйти
    this.onMessage('power', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.power.on(p, msg); }));
    this.onMessage('fire', (client: Client, msg: any) => later(() => this.fire(client.sessionId, msg)));
    // машины: сесть/выйти, пересесть, гудок, ремонт
    this.onMessage('car', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (!p) return; const g = this.garage;
      if (msg?.do === 'door') g.toggle(p); else if (msg?.do === 'swap') g.swap(p); else if (msg?.do === 'horn') g.horn(p); else if (msg?.do === 'fix') g.fix(p); else if (msg?.do === 'unstick') g.unstick(p); }));
    // стройка базы (Base.ts): поставить, снести, отменить, починить, склад, надпись
    this.onMessage('build', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.base.on(p, msg); }));
    // привал у костра (Camp.ts): сесть, встать, жарка, переждать, дозор, набор для костра, гармошка
    this.onMessage('sit', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.chairs.on(p, msg); }));
    this.onMessage('camp', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.camp.on(p, msg); }));
    // M6.5 «Люди и легенды», шоу «Счастливый билет» и убежища 156/174/189/163
    this.onMessage('legends', (client: Client, msg: any) => later(() => { const p = this.players.get(this.who(client)); if (p) this.legends.on(p, msg); }));
    this.onMessage('show', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.legends.show.on(p, msg); }));
    this.onMessage('vaults', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.vaults.on(p, msg); }));
    this.onMessage('ach', (client: Client, msg: any) => later(() => { const p = this.players.get(this.who(client)); if (p) this.achievements.on(p, msg); }));
    this.onMessage('reload', (client: Client) => later(() => this.reload(client.sessionId)));
    this.onMessage('weapon', (client: Client, msg: any) => later(() => this.switchWeapon(this.who(client), String(msg?.id ?? ''))));
    // отладка (только с DEBUG_CMDS=1): ранить себя — проверить нокдаун, ревайв и перенос без долгого боя
    if (process.env.DEBUG_CMDS) this.onMessage('dbg', (client: Client, msg: any) => { const p = this.players.get(client.sessionId); if (this.mission && Number.isInteger(msg?.stage)) { const m = this.mission; m.flags.code = true; if (msg.stage >= 3) m.flags.unlocked = true; m.setStage(msg.stage); for (const q of this.players.values()) { m.ensureKit(q); this.sendInv(q); } this.sendRoster(); if (msg.stage >= 3) m.door = 1; return; }
      if (Array.isArray(msg?.car)) { const c = this.garage.cars[0], [x, z, yaw] = msg.car.map(Number); c.s = { ...c.s, x, z, yaw, y: floorAt(x, z), vx: 0, vz: 0 }; }
      if (p && Array.isArray(msg?.at)) this.garage.leave(p.id);
      if (p && Array.isArray(msg?.at)) p.s = { ...p.s, x: +msg.at[0], z: +msg.at[1], y: floorAt(+msg.at[0], +msg.at[1]) + (+msg.at[2] || 0), vy: 0 };
      if (Array.isArray(msg?.flags)) for (const f of msg.flags) if (this.mission) { this.mission.flags[String(f)] = true; this.mission.sync(); }
      if (Array.isArray(msg?.spawn) && ENEMIES[msg.spawn[0]]) { const e = this.spawnAt(ENEMIES[msg.spawn[0]], +msg.spawn[1], +msg.spawn[2]); e.passive = !!msg.passive; e.yaw = +msg.yaw || 0; e.tag = String(msg.tag ?? ''); }
      if (msg?.event && this.mission) this.mission.events.start(msg.event, msg.pos);
      // «убить всех врагов» — только врагов: охрана на посту, жители, свои и гражданские роботы живут (иначе стенд объявлял розыск в шести посёлках и убирал людей заданий с кадров)
      // Король Покрышек — один на игру: его смерть ставит kingDead, и с «Колеса» уходит привратник Ржавый (стенд терял его на всех кадрах)
      if (msg?.kill) for (const e of [...this.enemies]) if (p && e.state !== ES.Dead && !e.ally && !e.passive && !e.def.civil && e.tag !== 'civil' && e.def.id !== 'tireking') this.damageEnemy(p, e, 9999, 'торс', false);
      if (p && Number.isFinite(msg?.hp)) p.hp = p.maxHp * msg.hp;
      if (p && Number.isFinite(msg?.level)) { const lv = Math.max(1, Math.min(40, Math.round(msg.level))); p.xp = xpTotal(lv); p.level = levelOf(p.xp); this.fx.push({ k: 'level', id: p.id, level: p.level }); this.sendInv(p); this.sendRoster(); }
      if (msg?.dump) client.send('dbg', this.debugDump());
      if (p && msg?.give) this.give(p, msg.give, 'отладка');
      if (p && typeof msg?.rads === 'number') this.setRads(p, msg.rads);
      if (typeof msg?.time === 'number') this.setWorldTime(msg.time, typeof msg?.day === 'number' ? msg.day : undefined);
      if (Array.isArray(msg?.flag) && msg.flag.length >= 2) this.legends.set(String(msg.flag[0]), msg.flag[1]);
      if (msg?.worldFlags && typeof msg.worldFlags === 'object') this.legends.setMany(msg.worldFlags);
      if (msg?.siren) this.routine.startSiren(typeof msg.siren === 'number' ? msg.siren : 60);
      if (p && msg?.down && p.state === PS.Ok) { p.hp = 1; p.state = PS.Ok; const g = GOD; if (!g) this.hurt(p, 9999, -1); else { p.hp = 0; p.state = PS.Down; p.timer = DOWN_TIME; this.fx.push({ k: 'down', id: p.id }); } } });
    this.onMessage('use', (client: Client, msg: any) => later(() => {
      const p = this.players.get(client.sessionId); if (!p || !this.mission) return;
      if (msg?.on) this.mission.startUse(p, String(msg.id)); else if (p.use && (!msg?.id || p.use.id === msg.id)) p.use = null;
    }));
    this.onMessage('say', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.choose(p, Number(msg?.i)); }));
    this.onMessage('guess', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.guess(p, String(msg?.w)); }));
    this.onMessage('pickres', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.pickResult(p, String(msg?.r)); }));
    this.onMessage('hackquit', (client: Client) => later(() => { if (this.mission?.hack?.hacker === client.sessionId) this.mission.closeHack(); }));
    this.onMessage('restart', (client: Client) => later(() => { if (this.mission?.done && this.players.has(client.sessionId)) this.mission.restart(); }));
    this.onMessage('next', (client: Client) => later(() => { if (this.mission?.done && this.players.has(client.sessionId)) this.mission.ch2.start(); }));
    // хаб (M5): торговля, верстак, доска заказов — сервер проверяет, что игрок рядом
    this.onMessage('trade', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.eco.trade(p, String(msg?.shop), String(msg?.item), Number(msg?.n), !!msg?.sell); }));
    // зеркало: новая внешность (та же проверка, что при входе); цвет окантовки — если не занят напарником
    this.onMessage('mirror', (client: Client, msg: any) => later(() => {
      const p = this.players.get(client.sessionId); if (!p || p.state !== PS.Ok || !msg?.look) return;
      if (!INTERACT.some(i => i.mirror && Math.hypot(p.s.x - i.x, p.s.z - i.z) < i.r + 1.5)) return;
      const look = sanitizeLook(msg?.look); let note = ''; if (look.suit === GOLD_SUIT[0] && !this.legends.flags.h4_gold) look.suit = p.look.suit;
      if ([...this.players.values()].some(o => o !== p && o.color === look.trim)) { note = `${p.name}: этот цвет окантовки занят напарником — остался прежний`; look.trim = p.color; }
      p.look = look; p.color = look.trim; this.sendRoster(note);
    }));
    this.onMessage('salvage', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.eco.salvage(p, String(msg?.item)); }));
    this.onMessage('craft', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.eco.craft(p, String(msg?.id)); }));
    this.onMessage('unmod', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.eco.unmod(p, String(msg?.slot)); }));
    this.onMessage('job', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && this.mission) this.mission.eco.job(p, String(msg?.id), String(msg?.act)); }));
    this.onMessage('item', (client: Client, msg: any) => later(() => this.useItem(this.who(client), String(msg?.id))));
    this.onMessage('prog', (client: Client, msg: any) => later(() => this.progress(this.who(client), msg)));
    this.onMessage('inject', (client: Client, msg: any) => later(() => this.injectItem(this.who(client), String(msg?.item), String(msg?.to))));
    this.onMessage('doccure', (client: Client) => later(() => this.docCure(this.who(client))));
    this.onMessage('giveitem', (client: Client, msg: any) => later(() => this.giveItem(this.who(client), String(msg?.id), String(msg?.to))));
    this.onMessage('loot', (client: Client, msg: any) => later(() => this.loot(client.sessionId, String(msg?.id))));
    // окно обыска: посмотреть, взять одну вещь (n штук) или закрыть
    this.onMessage('look', (client: Client, msg: any) => later(() => { if (typeof msg?.id !== 'string') return; const p = this.players.get(client.sessionId); if (p && !this.mission?.roomLocker(p, msg.id)) this.lootWin.look(p, msg.id); }));
    this.onMessage('lootTake', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p && typeof msg?.id === 'string' && typeof msg?.item === 'string') this.lootWin.take(p, msg.id, msg.item, Number(msg.n) || Infinity); }));
    this.onMessage('lootClose', (client: Client) => this.lootWin.close(client.sessionId));
    this.onMessage('carry', (client: Client) => later(() => this.carry(client.sessionId)));
    this.onMessage('emote', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.emotes.on(p, msg); }));
    this.onMessage('kick', (client: Client, msg: any) => later(() => this.kick(client.sessionId, Number(msg?.yaw))));
    this.onMessage('melee', (client: Client, msg: any) => later(() => this.melee(client.sessionId, Number(msg?.yaw))));
    this.onMessage('holster', (client: Client) => later(() => this.putAway(this.who(client))));
    this.onMessage('mark', (client: Client, msg: any) => later(() => { const p = this.players.get(client.sessionId); if (p) this.marks.on(p, msg); }));
    this.onMessage('nade', (client: Client, msg: any) => later(() => this.throwNade(client.sessionId, msg)));
    this.onMessage('pulse', (client: Client, msg: any) => later(() => this.startPulse(client.sessionId, Number(msg?.eid))));
    this.onMessage('ping', (client: Client, msg: any) => later(() => { const st = Date.now(); later(() => client.send('pong', { t: msg?.t, st })); }));   // туда и обратно — по LAG/2
    if (WorldRoom.saveDir) this.saves = new Saves(WorldRoom.saveDir);
    if (WorldRoom.arena) setDoorOpen(false); else {
      this.mission = new Mission(this, WorldRoom.startStage);
      const w = process.env.NEW_GAME ? null : this.saves?.loadWorld(); if (w) { this.mission.restore(w); console.log(`[сохранения] мир загружен: стадия ${w.stage}`); } else if (WorldRoom.prologue) this.mission.prologue.begin();
    }
    if (WorldRoom.klodOn && this.mission) { this.klod = new KlodCrew(this, WorldRoom.saveDir); this.npcs = new NpcTalk(this); }
    // быстрые слоты живут на ПК, но назначать их можно и с телефона: каждая сторона шлёт свои, вторая повторяет
    this.onMessage('slots', (client: Client, msg: any) => { const p = this.players.get(this.who(client)); if (!p || !msg || typeof msg !== 'object') return;
      p.slots = Object.fromEntries(Object.entries(msg).filter(([k, v]) => /^[1-8]$/.test(k) && typeof v === 'string' && (v === '' || ITEMS[v]))) as Record<string, string>;
      for (const c of [p.client, ...[...this.phones.values()].filter(f => f.owner === p.id).map(f => f.client)]) if (c && c !== client) c.send('slots', p.slots); });
    this.onMessage('chat', (client: Client, msg: any) => later(() => { const p = this.players.get(this.who(client)); if (!p || this.now() - (p.chatAt ?? -1e9) < 700) return; p.chatAt = this.now(); const txt = String(msg?.text ?? ''), at = msg?.at; p.aimAt = Array.isArray(at) && at.length === 2 && at.every(Number.isFinite) && Math.hypot(at[0] - p.s.x, at[1] - p.s.z) < 450 ? [at[0], at[1]] : undefined; p.see = cleanSee(msg?.see, p.s); this.legends.mednogorsk.onChat(p, txt); if (this.npcs?.hear(p, txt, msg?.npc)) return; const sh = msg?.shot, cam = msg?.cam; this.klod?.chat(p, txt, !!msg?.klod, typeof sh === 'string' && sh.length < 260_000 && /^[A-Za-z0-9+/=]+$/.test(sh) && Array.isArray(cam) && cam.length === 9 && cam.every(Number.isFinite) && Math.hypot(cam[0] - p.s.x, cam[2] - p.s.z) < 12 ? { jpg: sh, cam } : undefined); }));
    this.onMessage('tease', (client: Client, msg: any) => later(() => { if (this.players.has(this.who(client))) this.klod?.tease(msg?.mode); }));
    this.nextTick = performance.now(); this.setSimulationInterval(() => this.pump(), 8);
  }
  private nextTick = 0;
  /** Ровно SERVER_HZ тиков в секунду по часам. Таймер Windows срабатывает с шагом ~15 мс: «раз в 33 мс» на деле 36 и больше, и мир отставал от часов клиентов */
  pump(now = performance.now()) {
    const step = 1000 / SERVER_HZ; if (now - this.nextTick > 250) this.nextTick = now;   // долгий провал (сон ПК) — не догоняем пачкой
    for (let n = 0; n < 4 && now >= this.nextTick; n++) { this.nextTick += step; this.safeTick(); }
  }

  private lastErr = ''; private errN = 0;
  /** Ошибка в одном тике не должна выключать игру всем: пишем в журнал (одинаковые — не чаще раза в 10 с) и продолжаем */
  private safeTick() { try { this.update(); } catch (e) { const t = String((e as Error)?.stack ?? e); if (t !== this.lastErr || ++this.errN % (SERVER_HZ * 10) === 0) console.error('[тик] ошибка, игра продолжается:', t); this.lastErr = t; } }

  /** Кто действует: сам житель или телефон с его браслетом */
  who(client: Client) { return this.phones.get(client.sessionId)?.owner ?? client.sessionId; }
  /** Телефон подключается к браслету: видит то же, что житель, и может то, что можно с браслета */
  joinPhone(client: Client, key: string) {
    const p = [...this.players.values()].find(p => p.pipKey === key); if (!p) throw new Error('Браслет не найден: зайдите в игру и отсканируйте код заново');
    if (!p.inv.pulse3) throw new Error('Сначала наденьте браслет в своей комнате');
    for (const [sid, f] of this.phones) if (f.owner === p.id) { this.phones.delete(sid); f.client.leave(4001, 'Браслет открыт на другом телефоне'); }
    this.phones.set(client.sessionId, { client, owner: p.id }); this.sendAll(client, p); this.sendRoster(`${p.name}: браслет на телефоне`);
  }
  /** Всё, что нужно знать только что подключившемуся (жителю или его телефону) */
  sendAll(client: Client, p: Player) {
    const phone = client !== p.client; client.send('hello', { id: p.id, urls: WorldRoom.urls, code: WorldRoom.code, pip: p.pipKey, ...(phone ? { phone: { profile: p.base, look: p.look } } : {}) } satisfies MsgHello);
    if (this.mission) { client.send('quest', this.mission.state()); if (this.mission.hack) { const { password, ...pub } = this.mission.hack; client.send('hack', pub); } }
    client.send('barrels', this.barrels.msg()); client.send('base', this.base.full()); if (this.klod) client.send('klod', this.klod.msg());
    client.send('clock', this.clockMsg());
    this.routine.sendSync((t, d) => client.send(t, d));
    this.camp.send((t, d) => client.send(t, d)); client.send('sits', this.chairs.msg()); client.send('marks', this.marks.msg()); client.send('emotes', this.emotes.msg());
    this.legends.send((t, d) => client.send(t, d), p.id);
    if (!phone) this.vaults.sync(p.id);
    client.send('ach', this.achievements.viewFor(p));
    client.send('suits', { s: this.power.suits }); this.sendInv(p); if (p.slots) client.send('slots', p.slots); client.send('drops', { d: this.drops.map(d => [d.id, r2(d.x), r2(d.z)]) });
  }
  onJoin(client: Client, options: any) {
    if (WorldRoom.build && options?.build !== WorldRoom.build && options?.build !== 'dev') throw new Error(OLD_PAGE);
    if (options?.pip) return this.joinPhone(client, String(options.pip));
    // тот же житель вернулся новой вкладкой, а прежняя ещё «на связи» (ждём 45 с): забираем его место, вещи и прогресс, а не заходим гостем
    const ghost = options?.heroId && [...this.players.values()].find(o => o.offline && o.heroId === String(options.heroId)), was = ghost ? { s: ghost.s, state: ghost.state } : null;
    if (ghost) this.onLeave(ghost.client);
    if (this.players.size >= MAX_PLAYERS) throw new Error('В убежище нет мест: играют четверо');
    const used = new Set([...this.players.values()].map(p => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    const name = String(options?.name || '').replace(/\s+/g, ' ').trim().slice(0, 20) || `Житель ${slot + 1}`;
    const look = sanitizeLook(options?.look); if (look.suit === GOLD_SUIT[0] && !this.legends?.flags.h4_gold) look.suit = SUITS[0][0];
    // окантовка = цвет игрока; если такой уже занят — первый свободный (и сообщаем, чтобы не было путаницы на компасе)
    let note = '';
    const taken = new Set([...this.players.values()].map(p => p.color));
    if (taken.has(look.trim)) { const was = look.trim; look.trim = TRIM_COLORS.find(c => !taken.has(c))!; note = `${name}: окантовка ${was} занята — выдана ${look.trim}`; }
    // неверный ПРОФИЛЬ (подделка или старая версия клиента) — не отказываем во входе, выдаём случайный корректный
    const profile = validateProfile(options?.profile) ?? randomProfile();
    const dv = derived(profile), maxHp = dv.hp;
    const p: Player = { id: client.sessionId, name, color: look.trim, slot, s: spawnState(slot), queue: [], ack: -1, crouch: false, aim: false, look, profile, level: 1, xp: 0,
      hp: maxHp, maxHp, state: PS.Ok, timer: 0, ammo: pistol.mag, reloadT: 0, nextShot: 0, gunSkill: skillValue(profile, pistol.skill), revive: 0, revivingId: '', reviveHeld: 0, lastHurt: 0,
      meleeCd: 0, holstered: false, swing: null, ride: null, use: null, carrying: '', carriedBy: '', ap: dv.ap, apMax: dv.ap, kickCd: 0, medSkill: skillValue(profile, 'Медицина'),
      heroId: '', inv: WorldRoom.startInv(profile), looted: new Set(), boxes: {}, heals: [], client, mods: {}, weapon: '', mags: {}, prevWeapon: '', meleeSkill: skillValue(profile, 'Рукопашный бой'), nadeSkill: skillValue(profile, 'Взрывчатка'), pulse: null,
      rads: 0, baseMaxHp: maxHp, radShieldT: 0, radCures: [], noRevive: false, sprintT: 0, sprintCd: 0, base: profile, prog: emptyProg(), luckyAt: 0, ramCd: 0 };
    // прогресс жителя — с диска хоста (тот же житель с другой вкладки одновременно — гостем, чтобы сейвы не затирали друг друга)
    const hid = String(options?.heroId ?? '');
    if (this.saves && hid && ![...this.players.values()].some(o => o.heroId === hid)) {
      p.heroId = hid;
      const c = this.saves.loadChar(hid);
      if (c) { p.xp = c.xp; p.level = levelOf(c.xp); p.inv = c.inv; p.looted = new Set(c.looted); p.boxes = c.boxes ?? {}; p.mods = c.mods ?? {}; p.mags = { ...(c.mags ?? {}) }; p.rads = c.rads ?? 0; this.legends.show.loadHeroStats(p, c.stats); this.syncRadHp(p); if (c.weapon && WEAPONS[c.weapon]) { p.weapon = c.weapon; p.ammo = p.mags[c.weapon] ?? gunOf(p).mag; delete p.mags[c.weapon]; } p.ammo = Math.min(p.ammo, gunOf(p).mag); console.log(`[сохранения] ${name}: уровень ${p.level}, предметов ${Object.keys(c.inv).length}`); }
      if (c) p.prog = sanitizeProg(c.prog, profile, p.level);
      this.achievements.loadChar(p, c?.achievements, c?.title);
    } else {
      this.achievements.loadChar(p, undefined, undefined);
    }
    this.refreshProfile(p, true);
    p.host = isLocal(client); this.players.set(client.sessionId, p);
    if (p.heroId) { const old = this.legends.lastId[p.heroId]; if (old) for (const q of [this.legends, this.vaults]) renameId(q, old, p.id, [this, this.players, this.legends.lastId, ...(this.mission ? [this.mission] : [])]); this.legends.lastId[p.heroId] = p.id; }
    this.mission?.ensureKit(p);
    if (this.mission) { const [x, z] = this.mission.spawnPoint(slot); p.s = { ...p.s, x, z }; }
    if (was?.state === PS.Ok) p.s = { ...was.s, vx: 0, vy: 0, vz: 0 };
    const own = p.heroId || client.sessionId; p.pipKey = WorldRoom.pipKeys.get(own) ?? randomBytes(6).toString('hex'); WorldRoom.pipKeys.set(own, p.pipKey);
    this.sendAll(client, p);
    this.sendRoster(note);
    console.log(`[мир] вошёл ${name} (${client.sessionId}), игроков: ${this.players.size}`);
  }

  /** Wi-Fi моргнул: житель остаётся на месте 45 с, клиент сам возвращается в ту же сессию */
  onDrop(client: Client) {
    if (this.phones.has(client.sessionId)) return this.onLeave(client);   // телефон заснул — страница сама подключится заново
    const p = this.players.get(client.sessionId); if (!p) return;
    p.offline = true; p.queue.length = 0; p.use = null; p.reviveHeld = 0; this.saveChar(p);
    this.sendRoster(`${p.name}: связь потеряна, ждём`); console.log(`[мир] связь потеряна: ${p.name}`);
    this.allowReconnection(client, 45).catch(() => {});   // не вернулся — сработает onLeave
  }
  onReconnect(client: Client) {
    const p = this.players.get(client.sessionId); if (!p) return;
    p.offline = false; p.client = client; p.queue.length = 0; client.send('barrels', this.barrels.msg()); client.send('base', this.base.full()); if (this.klod) client.send('klod', this.klod.msg());
    client.send('clock', this.clockMsg());
    this.routine.sendSync((t, d) => client.send(t, d));
    this.camp.send((t, d) => client.send(t, d)); client.send('sits', this.chairs.msg()); client.send('marks', this.marks.msg()); client.send('emotes', this.emotes.msg());
    this.legends.send((t, d) => client.send(t, d), client.sessionId);
    this.vaults.sync(client.sessionId);
    client.send('ach', this.achievements.viewFor(p));
    if (this.mission) { client.send('quest', this.mission.state()); if (this.mission.hack) { const { password, ...pub } = this.mission.hack; client.send('hack', pub); } }
    client.send('suits', { s: this.power.suits }); this.sendInv(p); client.send('drops', { d: this.drops.map(d => [d.id, r2(d.x), r2(d.z)]) });
    this.sendRoster(`${p.name}: снова на связи`); console.log(`[мир] вернулся ${p.name}`);
  }
  onLeave(client: Client) {
    if (this.phones.has(client.sessionId)) { this.phones.delete(client.sessionId); this.sendRoster(); return; }
    const p = this.players.get(client.sessionId);
    if (p) for (const [sid, f] of this.phones) if (f.owner === p.id) { this.phones.delete(sid); f.client.leave(4002, 'Житель вышел из игры'); }
    if (p) { this.legends.zavtra.settle(p.id); this.camp.leave(p.id); this.garage.leave(p.id); this.drop(p); this.saveChar(p); } this.players.delete(client.sessionId); this.sendRoster();
    if (p) { this.legends.l01.dropVoter(p.id); this.legends.union.dropSurveyor(p.id); }   // не ждать голос и рейку того, кого нет
    console.log(`[мир] вышел ${p?.name ?? client.sessionId}, игроков: ${this.players.size}`);
  }

  saveChar(p: Player) { if (this.saves && p.heroId) this.saves.saveChar(p.heroId, { name: p.name, xp: p.xp, inv: p.inv, looted: [...p.looted], boxes: p.boxes, mods: p.mods, weapon: p.weapon, mags: { ...p.mags, ...(p.weapon ? { [p.weapon]: p.ammo } : {}) }, rads: Math.round(p.rads), stats: this.legends.show.statsOf(p), prog: p.prog, ...this.achievements.saveChar(p) }); }
  /** Сохранить всё: мир и всех жителей (смена стадии, раз в 2 мин, выход, остановка сервера) */
  saveAll() {
    if (!this.saves) return;
    try {
      if (this.mission) this.saves.saveWorld(this.mission.saveState());
      for (const p of this.players.values()) this.saveChar(p);
      pushEvent('save', 'Мир и жители сохранены');
    } catch (e) { console.warn('[сохранения] не удалось записать', e); pushEvent('saveError', `Ошибка сохранения: ${String((e as Error)?.message ?? e)}`); }
  }
  onDispose() { if (WorldRoom.live === this) WorldRoom.live = null; for (const p of this.players.values()) this.legends.zavtra.settle(p.id); if (!this.suppressSaveOnDispose) this.saveAll(); this.saves?.releaseLock(); this.klod?.mind.stop(); this.npcs?.stop(); }

  /** Отладка (DEBUG_CMDS=1): правда сервера одним сообщением — для пульта ?debug=1 и будущей админки */
  debugDump() {
    const r = (v: number) => Math.round(v * 10) / 10, m = this.mission;
    return { players: [...this.players.values()].map(p => ({ name: p.name, pos: [r(p.s.x), r(p.s.y), r(p.s.z)], hp: r(p.hp), state: p.state, level: p.level, weapon: p.weapon })),
      enemies: this.enemies.filter(e => e.state !== ES.Dead).map(e => ({ type: e.def.name, pos: [r(e.x), r(e.z)], hp: r(e.hp), state: e.state, target: e.target })).slice(0, 30),
      stage: m ? m.stage : null, flags: m ? Object.keys(m.flags).filter(k => m.flags[k]) : [], uptime: Math.round(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1e6) + ' МБ' };
  }
  sendRoster(note = '') {
    const msg: MsgRoster = { players: [...this.players.values()].map(p => ({ id: p.id, name: p.name, color: p.color, look: p.look, level: p.level, xp: p.xp, maxHp: p.baseMaxHp, slot: p.slot, pip: p.inv.pulse3 > 0, phone: [...this.phones.values()].some(f => f.owner === p.id), ...(p.title ? { title: p.title } : {}) })), ...(note ? { note } : {}) };
    this.broadcast('roster', msg);
  }
  now() { return this.tick * TICK_MS; }
  clockMsg(): MsgClock { return { t: Math.round(this.worldTime * 10) / 10, day: this.worldDay, rate: this.players.size > 0 && !this.clockPaused ? this.clockBaseRate * this.clockBoost : 0 }; }
  sendClock() { this.broadcast('clock', this.clockMsg()); }
  setWorldTime(mins: number, day?: number) {
    this.worldTime = wrapTime(mins); this.routine?.clockJumped();
    if (day !== undefined && day >= 1) this.worldDay = Math.floor(day);
    this.sendClock();
  }
  advanceClock(dt: number) {
    if (!this.players.size || this.clockPaused) return;
    this.worldTime += this.clockBaseRate * this.clockBoost * dt;
    while (this.worldTime >= DAY_MINUTES) { this.worldTime -= DAY_MINUTES; this.worldDay++; }
    if ((this.clockSyncT += dt) >= 10) { this.clockSyncT = 0; this.sendClock(); }
  }

  // ——— стрельба ———
  fire(id: string, msg: any) {
    const p = this.players.get(id); if (!p || p.frozen || p.state !== PS.Ok || this.garage.of(id)?.[1] === 0 || this.vaults.isInDream(id)) return;   // водитель держит руль; во сне 163 без боя
    this.camp.leave(id); this.chairs.leave(id, true); this.emotes.stop(id);
    const t = this.now();
    if (!armed(p) || p.pulse || p.reloadT > 0 || p.ammo <= 0 || t < p.nextShot - Math.max(250, 1000 / gunOf(p).rate + 100)) return;   // в Пульсе стреляет сервер; выстрелы могут прийти пачкой — темп считаем в среднем, с запасом на один выстрел
    if (msg?.w && msg.w !== p.weapon) return;                                                    // выстрел из ствола, который уже убран (смена на лету)
    if (this.vaults.fireBlocked189(p)) return;                                                  // Убежище 189: стволы сданы банкомётам, стрельба при свидетелях — сеть
    const o = vec(msg?.o), d0 = vec(msg?.d); if (!o || !d0) return;
    const norm = (v: { x: number; y: number; z: number }) => { const l = Math.hypot(v.x, v.y, v.z); return l < 0.5 ? null : { x: v.x / l, y: v.y / l, z: v.z / l }; };
    const d = norm(d0); if (!d) return;
    const eye = { x: p.s.x, y: p.s.y + EYE * p.look.height, z: p.s.z };
    if (Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z) > (this.garage.of(id) ? 6.5 : 4.5)) return;   // луч должен начинаться у стрелка (камера за плечом)
    const gun = gunOf(p);
    p.ammo--; p.nextShot = Math.max(t, p.nextShot) + 1000 / gun.rate;
    this.achievements.onShot(p);
    // «Тихий час» в посёлке «Изделие»: выстрел во время полуденной сирены — немедленный розыск
    if (this.routine.sirenT > 0 && placeAt(p.s.x, p.s.z)?.id === 'izdelie') this.mission?.towns.onQuietHourShot(p);
    // дробь: остальные дробины — в конусе разумного разброса вокруг первой (не «наводка» по разным врагам)
    const dirs = [d], seen = (i: number): [number, number] | null => { const c = Array.isArray(msg?.h) ? msg.h[i] : 0; return Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[0], c[1]] : null; }, claims = [seen(0)];
    if (gun.pellets && Array.isArray(msg?.ds)) for (const [i, raw] of msg.ds.slice(0, gun.pellets - 1).entries()) {
      const v = vec(raw), n = v && norm(v); if (!n) continue;
      if (n.x * d.x + n.y * d.y + n.z * d.z < Math.cos(Math.min(0.5, gun.spread * 6 + 0.05))) continue;
      dirs.push(n); claims.push(seen(i + 1));
    }
    // начало — точка луча камеры, ближайшая к глазам: всё, что между камерой и стрелком, не задевается
    const t0 = Math.max(0, (eye.x - o.x) * d.x + (eye.y - o.y) * d.y + (eye.z - o.z) * d.z);
    const s = { x: o.x + d.x * t0, y: o.y + d.y * t0, z: o.z + d.z * t0 };
    // лаг-компенсация: враги — там, где их видел стрелок (интерполяция на 100 мс назад + пинг), но не дальше 350 мс
    const vt = Math.max(t - REWIND_MAX_MS, Math.min(t, Number(msg?.vt) || t));
    const live = this.enemies.filter(e => e.state !== ES.Dead && !e.ally).map(e => ({ e, at: posAt(e, vt) }));   // свои роботы лучу не мешают
    const crit = Math.random() * 100 < p.profile.stats['УДЧ'];
    const hits = new Map<Enemy, { dmg: number; part: string; mul: number }>();
    const ends: [number, number, number][] = []; let firstHit: 0 | 1 | 2 = 0;
    for (const dd of dirs) {
      let wall = gun.range, wallBox: Box | null = null;
      for (const b of WORLD.boxes) if (b.kind !== 'bound' && b.kind !== 'water') { const q = rayBox(s, dd, b); if (q < wall) { wall = q; wallBox = b; } }   // невидимые границы и вода пулю не держат
      wall = Math.min(wall, rayTerrain(s, dd, wall), dd.y > 0 ? (ceilAt(s.x, s.z) - s.y) / dd.y : Infinity);   // пол и потолок (под открытым небом — высоко)
      let best: Enemy | null = null, bestT = wall, bestY = 0;
      let off = 0;
      for (const { e, at: [x, z] } of live) {
        if (e.def.id === 'target') { const q = raySheet(s, dd, x, floorAt(x, z), z); if (q && q[0] < bestT) { best = e; bestT = q[0]; off = q[1]; } continue; }   // мишень: лист бумаги, очки — только за круг
        const [h, r, fly] = bodyOf(e.def);
        const [ht, hy] = rayBody(s, dd, x, fly + floorAt(x, z), z, h, r);
        if (ht < bestT) { best = e; bestT = ht; bestY = hy; }
      }
      // стрелок видел попадание сам: верим его экрану, если луч правда шёл рядом с врагом и между ними нет стены
      const claim = !best && claims[dirs.indexOf(dd)]; if (claim) {
        const e = this.enemies.find(e => e.id === claim[0] && e.state !== ES.Dead && !e.ally && e.def.id !== 'target'), got = e && claimHit(s, dd, e, vt);
        if (e && got && got <= gun.range && levelAt(e.x) === levelAt(s.x) && this.clear(s, dd, got)) { const [h, , fly] = bodyOf(e.def); best = e; bestT = got; bestY = Math.max(0.1, Math.min(1, (claim[1] - fly - floorAt(e.x, e.z)) / h)); }
      }
      ends.push([r2(s.x + dd.x * bestT), r2(s.y + dd.y * bestT), r2(s.z + dd.z * bestT)]);
      if (!best && bestT > wall - 0.01) { const i = barrelOf(wallBox); if (i >= 0) this.barrels.light(i, id); }
      const kind = best ? 2 : bestT < gun.range ? 1 : 0; if (dd === d) firstHit = kind;
      if (!best) continue;
      if (best.def.id === 'target') { const n = sheetScore(off); if (n) hits.set(best, { dmg: 99, part: String(Math.max(n, +(hits.get(best)?.part ?? 0))), mul: 1 }); continue; }
      // дробь и пули: урон по каждой (броня DT режет каждую дробину), падение с дистанцией
      const [part, mul] = bodyPart(bestY);
      const dmg = damage(gun, p.gunSkill, mul, crit, best.def.dt) * falloffMul(gun, bestT + t0);
      const acc = hits.get(best); if (acc) { acc.dmg += dmg; if (mul > acc.mul) { acc.mul = mul; acc.part = part; } } else hits.set(best, { dmg, part, mul });
    }
    this.fx.push({ k: 'shot', by: id, o: [r2(eye.x), r2(eye.y - 0.2), r2(eye.z)], e: ends[0], hit: firstHit, w: p.weapon, ...(ends.length > 1 ? { es: ends.slice(1) } : {}) });
    this.noise(p);
    for (const [e, h] of hits) this.damageEnemy(p, e, h.dmg, h.part, crit);
  }

  /** Нет ли стены на первых dist метрах луча. Низкие предметы (стол, ящик, ограда) не в счёт: их край на экране и в расчёте чуть разный */
  clear(s: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, dist: number) {
    if (rayTerrain(s, d, dist) < dist - 0.8) return false;
    for (const b of WORLD.boxes) if (b.h >= 2.2 && b.kind !== 'bound' && b.kind !== 'water' && rayBox(s, d, b.w > 0.3 && b.d > 0.3 ? { ...b, w: b.w - 0.2, d: b.d - 0.2 } : b) < dist - 0.5) return false;
    return true;
  }

  /** Шум выстрела: враги поблизости (30 м, с глушителем — 6 м) идут на звук и ищут стрелка дальше обычного */
  noise(p: Player) {
    this.mission?.towns.m13.shot(p); this.mission?.towns.m14.shot(p);   // выстрел на Улице Счастья слышит Опекун
    const r = noiseOf(p.weapon, p.mods); if (r > 10) this.mission?.folk.noise(p);
    for (const e of this.enemies) if (e.state !== ES.Dead && !e.ally && !e.passive && !e.def.robot && levelAt(e.x) === levelAt(p.s.x) && Math.hypot(e.x - p.s.x, e.z - p.s.z) < r) {
      if (e.def.prey) e.fleeT = Math.max(e.fleeT, 5); else if (this.senses.has(e)) { if (this.senses.hear(e, p.s.x, p.s.z, r)) e.alert = 8; } else e.alert = 8;   // лагерные идут проверить, за стеной слышат ближе; олени от выстрела бегут, остальные идут на звук
    }
  }
  /** Урон врагу из любого источника: попадание, пинок, взрыв, Пульс. Возвращает true, если убит */
  damageEnemy(p: Player, e: Enemy, dmg: number, part: string, crit: boolean, by = ''): boolean {
    if (e.state === ES.Dead || e.leaving || e.ally) return false;
    if (e.target && e.target !== p.id && this.players.has(e.target) && hasPerk(p.profile, 'cover')) dmg *= 1.25;   // «Прикрою!»
    this.mission?.onEnemyHurt(e);
    const wasStunned = e.stun > 0.05;
    e.hp -= dmg;
    this.achievements.onEnemyDamage(p, dmg);
    if (e.state === ES.Idle) { e.state = ES.Chase; e.target = p.id; }
    e.stun = Math.max(e.stun, e.def.robot ? 0.05 : 0.12);   // вздрагивает от попадания (машины — почти нет)
    if (e.def.prey) e.fleeT = 6;
    else {
      if (this.senses.has(e)) this.senses.rouse(e, p.s.x, p.s.z);
      e.alert = Math.max(e.alert, 8);   // раненый помнит стрелка: ищет дальше обычного, сирена его уже не держит
      if (e.def.flee && e.hp > 0 && e.hp / e.maxHp < e.def.flee) e.fleeT = 4;   // раненый пёс удирает
    }
    // стая и отряд: свои по метке рядом (30 м) просыпаются — олени разбегаются, остальные идут на стрелка
    if (e.tag) for (const o of this.enemies) if (o !== e && o.tag === e.tag && o.state !== ES.Dead && !o.ally && Math.hypot(o.x - e.x, o.z - e.z) < 30) { if (o.def.prey) o.fleeT = 6; else if (this.senses.has(o)) { if (this.senses.hear(o, e.x, e.z, 30)) o.alert = 8; } else o.alert = Math.max(o.alert, 8); }
    const kill = e.hp <= 0;
    this.fx.push({ k: 'hit', by: p.id, eid: e.id, dmg: Math.round(dmg), part, crit, kill, name: e.def.name, ...(by ? { w: by } : {}) });
    if (kill) { e.hp = 0; e.state = ES.Dead; e.t = 8; this.giveXp(e.def.xp, e.def.name); this.dropLoot(e); this.mission?.onEnemyKilled(e, p.id); this.achievements.onEnemyKill(p, wasStunned); }
    return kill;
  }

  /** Перенос раненого (E дважды): взять лежащего рядом на плечо / положить перед собой */
  carry(id: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok || this.garage.of(id)) return;
    if (p.carrying) { this.drop(p); return; }
    const pal = this.pals.find(l => l.state === PS.Down && !l.carriedBy && Math.hypot(l.s.x - p.s.x, l.s.z - p.s.z) < REVIVE_DIST);
    const d: Target | undefined = [...this.players.values()].find(o => o.state === PS.Down && !o.carriedBy && Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z) < REVIVE_DIST)
      ?? pal;
    if (!d) return;
    p.carrying = d.id; d.carriedBy = p.id; d.revive = 0;
    this.fx.push({ k: 'carry', by: p.id, id: d.id, on: true });
  }
  drop(p: Player) {
    if (p.carrying) {
      const d = this.carried(p);
      if (d) { d.carriedBy = ''; d.s = { ...d.s, x: p.s.x - Math.sin(p.s.yaw) * 0.9, z: p.s.z - Math.cos(p.s.yaw) * 0.9, y: p.s.y, vy: 0 }; pushOut(d.s, WORLD.boxes, 0.35); this.fx.push({ k: 'carry', by: p.id, id: d.id, on: false }); }
      const mate = p.carrying !== HAUL; p.carrying = '';
      if (mate) this.achievements.onDropCarry(p);
    }
    if (p.carriedBy) { const c = this.players.get(p.carriedBy); if (c) c.carrying = ''; p.carriedBy = ''; }
  }
  /** Кого несёт игрок: напарника или Лизу */
  carried(p: Player): Target | undefined { return this.pals.find(l => l.id === p.carrying) ?? this.players.get(p.carrying); }

  /** Толкнуть врага: скорость, которая гаснет за ~0,3 с (см. slide) — сдвигается, а не телепортируется. Здоровяки и машины почти не двигаются */
  push(e: Enemy, dx: number, dz: number) { if (e.def.static) return; const k = (e.def.hp >= 150 ? 0.25 : 1) * SLIDE; e.kx += dx * k; e.kz += dz * k; }
  slide(e: Enemy) {
    if (Math.abs(e.kx) + Math.abs(e.kz) < 0.05) { e.kx = e.kz = 0; return; }
    const k = (1 - Math.exp(-SLIDE * DT)) / SLIDE; shove(e, e.kx * k, e.kz * k, WORLD.boxes, 0.35);
    const f = Math.exp(-SLIDE * DT); e.kx *= f; e.kz *= f;
  }
  /** Сбить удар врага и оглушить. Здоровяков (Хват, Шипастый, большие машины) обычный удар не останавливает */
  stagger(e: Enemy, stun: number) {
    if (e.def.robot || e.def.hp >= 300) { e.stun = Math.max(e.stun, e.def.robot ? 0.05 : 0.1); return; }
    e.stun = Math.max(e.stun, stun); if (e.state === ES.Attack) { e.state = ES.Chase; e.t = Math.max(0.35, e.def.cooldown * 0.5); }
  }

  /** Пинок: нога долетает через KICK.hitAt. Сектор перед игроком; враги — урон, толчок, оглушение; напарник — просто отлетает */
  kick(id: string, yaw: number) {
    const p = this.players.get(id); if (!p || p.frozen || p.state !== PS.Ok || this.garage.of(id) || p.kickCd > 0 || !Number.isFinite(yaw)) return;
    p.kickCd = KICK.cooldown; p.swing = { t: KICK.hitAt, yaw, kind: 'kick' };
    this.fx.push({ k: 'kick', by: id });
  }
  landKick(p: Player, yaw: number) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const inCone = (x: number, z: number, reach = KICK.reach) => { const dx = x - p.s.x, dz = z - p.s.z, d = Math.hypot(dx, dz); return d < reach && (d < 0.4 || (dx * fx + dz * fz) / d > KICK.cone); };
    for (const e of this.enemies) {
      if (e.state === ES.Dead || e.ally || e.leaving || !inCone(e.x, e.z, KICK.reach + bodyOf(e.def)[1] - 0.32) || !this.los(p.s.x, p.s.z, e.x, e.z)) continue;
      this.push(e, fx * KICK.knock, fz * KICK.knock); this.stagger(e, KICK.stun);
      this.damageEnemy(p, e, kickDamage(p.profile.stats['СИЛ'], p.meleeSkill), 'торс', false, 'kick');
    }
    for (const o of this.players.values()) {
      // «Дружеский пинок»: раненый напарник встаёт сразу и отлетает
      if (o !== p && o.state === PS.Down && !o.noRevive && !o.carriedBy && hasPerk(p.profile, 'kickup') && inCone(o.s.x, o.s.z)) {
        o.state = PS.Ok; o.hp = Math.round(o.maxHp * REVIVE_HP); o.revive = 0; o.revivingId = ''; o.timer = 0; this.fx.push({ k: 'up', id: o.id, by: p.id });
        if (this.mission) this.mission.stat(p.id).revives++;
        this.achievements.onRevive(p);
      }
      if (o === p || o.state !== PS.Ok || !inCone(o.s.x, o.s.z)) continue;
      o.s = { ...o.s, vy: 3, ground: false };   // «дружеский пинок»
      shove(o.s, fx * KICK.friendPush, fz * KICK.friendPush, WORLD.boxes, 0.35); this.fx.push({ k: 'bump', by: p.id, id: o.id });
    }
  }

  /** «Таран»: бегом в упор — враг отлетает, оглушён и получает урон от Силы; пауза 1.5 с */
  ram(p: Player) {
    if (p.carrying || p.ride || this.garage.of(p.id) || Math.hypot(p.s.vx, p.s.vz) < 5) return;
    const sp = Math.hypot(p.s.vx, p.s.vz), fx = p.s.vx / sp, fz = p.s.vz / sp;
    for (const e of this.enemies) {
      if (e.state === ES.Dead || e.ally || e.leaving || e.def.static) continue;
      const dx = e.x - p.s.x, dz = e.z - p.s.z, d = Math.hypot(dx, dz);
      if (d > 0.6 + bodyOf(e.def)[1] || (d > 0.2 && (dx * fx + dz * fz) / d < 0.5)) continue;
      this.push(e, fx * KICK.knock * 1.5, fz * KICK.knock * 1.5); this.stagger(e, 1);
      this.damageEnemy(p, e, 8 + 2 * p.profile.stats['СИЛ'], 'торс', false, 'ram');
      p.ramCd = 1.5; this.fx.push({ k: 'kick', by: p.id });
    }
  }

  /** Удар рукой или дубинкой (ЛКМ без ствола): попадание — через M.hitAt, по ближайшему врагу в секторе, не сквозь стену */
  melee(id: string, yaw: number) {
    const p = this.players.get(id); if (!p || p.frozen || p.state !== PS.Ok || this.garage.of(id) || p.carrying || armed(p) || p.meleeCd > 0 || !Number.isFinite(yaw)) return;
    const w = meleeKind(p.inv), M = MELEE[w]; p.meleeCd = M.cooldown - 0.08;   // запас на джиттер сети
    p.swing = { t: M.hitAt, yaw, kind: w };
    this.fx.push({ k: 'melee', by: id, w });
  }
  landMelee(p: Player, yaw: number, w: MeleeKind) {
    const M = MELEE[w];
    const e = meleeTarget(p.s.x, p.s.z, yaw, M.reach, M.cone, this.enemies.filter(e => e.state !== ES.Dead && !e.ally && !e.leaving && this.los(p.s.x, p.s.z, e.x, e.z)), e => bodyOf(e.def)[1] - 0.32);
    if (!e) return;
    const dx = e.x - p.s.x, dz = e.z - p.s.z, d = Math.hypot(dx, dz) || 1;
    this.push(e, dx / d * M.knock, dz / d * M.knock); this.stagger(e, M.stun);
    this.damageEnemy(p, e, Math.max(1, meleeDamage(w, p.profile.stats['СИЛ'], p.meleeSkill) * this.power.melee(p) - e.def.dt), 'торс', Math.random() * 100 < p.profile.stats['УДЧ'], w);
  }
  /** Убрать ствол / достать обратно (X) */
  putAway(id: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok || p.pulse) return;
    if (armed(p)) { this.holster(p); p.prevWeapon = p.weapon; p.weapon = ''; p.ammo = 0; p.holstered = true; return; }
    if (this.vaults.gunsHeld(p) || this.mission?.towns.h4.gunsHeld(p)) return;   // ствол в шкафу у кассы 189
    p.holstered = false;
    if (p.prevWeapon && p.inv[p.prevWeapon] > 0) this.draw(p, p.prevWeapon); else this.fixWeapon(p);
  }

  throwNade(id: string, msg: any) {
    const p = this.players.get(id); if (!p || p.frozen || p.state !== PS.Ok || this.garage.of(id)?.[1] === 0 || !(p.inv.nade > 0)) return;
    const d = vec(msg?.d); if (!d) return;
    this.take(p, 'nade', 1);
    const h = p.look.height, sx = p.s.x + Math.cos(p.s.yaw) * 0.3, sz = p.s.z - Math.sin(p.s.yaw) * 0.3;
    this.nades.push({ ...nadeLaunch({ x: sx, y: p.s.y + 1.55 * h, z: sz }, d, Number(msg?.power) || 1), id: this.nextNadeId++, by: id });
  }
  /** Взрыв гранаты или красной бочки: враги, свои, постройки, машины, соседние бочки. mul — сила против гранаты */
  explode(x: number, y: number, z: number, by: string, mul = 1) {
    const p = this.players.get(by), skill = p?.nadeSkill ?? 30, lv = levelAt(x), at = (d: number) => blastDamage(d, skill) * mul;
    let hits = 0;
    for (const e of this.enemies) {
      if (levelAt(e.x) !== lv) continue; const dmg = at(Math.hypot(e.x - x, floorAt(e.x, e.z) + 0.9 - y, e.z - z));
      if (dmg > 0 && e.state !== ES.Dead && !e.ally && p) { hits++; e.stun = 0.8; this.damageEnemy(p, e, Math.max(dmg * 0.2, dmg - e.def.dt), 'торс', false); }
    }
    // взрывы бьют и своих (×0,25 — настройка мира по умолчанию), включая бросившего
    for (const o of this.players.values()) {
      const dmg = at(Math.hypot(o.s.x - x, o.s.y + 0.9 - y, o.s.z - z)) * GRENADE.friendly;
      if (dmg > 0 && !this.mission?.flags.m00) {
        const wasOk = o.state === PS.Ok;
        this.hurt(o, dmg, -1);
        if (o.id === by && wasOk && o.state === PS.Down) this.achievements.onSelfGrenadeDown(o);
        else if (p && o.id !== by) this.achievements.onFriendlyDamage(p, dmg);
      }
    }
    this.base.blast(x, y, z, at);
    for (const c of this.garage.cars) if (!c.gone) this.garage.hurt(c, at(this.garage.gap(c, x, z)));
    this.barrels.near(x, z, by);
    this.mission?.folk.noise({ s: { x, z } }, 26); for (const e of this.enemies) if (e.state !== ES.Dead && this.senses.has(e)) this.senses.hear(e, x, z, 45); this.fx.push({ k: 'boom', x: r2(x), y: r2(y), z: r2(z), by, hits });
  }
  updateNades() {
    for (const n of this.nades) nadeStep(n, DT, WORLD.boxes, ceilAt(n.x, n.z));
    for (const n of this.nades.filter(n => n.t >= GRENADE.fuse)) {
      this.explode(n.x, n.y, n.z, n.by);
    }
    this.nades = this.nades.filter(n => n.t < GRENADE.fuse);
  }

  /** Прицел-Пульс: очередь идеальных выстрелов по выбранной цели; двое по одной цели за 1 с — «Синхронный залп» */
  startPulse(id: string, eid: number) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok || this.garage.of(id)?.[1] === 0 || !armed(p) || p.pulse || p.reloadT > 0) return;
    const e = this.enemies.find(x => x.id === eid && x.state !== ES.Dead && !x.ally); if (!e) return;
    const dist = Math.hypot(e.x - p.s.x, e.z - p.s.z); if (dist > PULSE.range) return;
    const shots = Math.min(PULSE.maxShots, Math.floor(p.ap / PULSE.apPerShot), p.ammo); if (shots < 1) return;
    p.ap -= shots * PULSE.apPerShot;
    const chance = pulseChance(p.gunSkill, p.profile.stats['ВОС'], dist);
    p.pulse = { eid, shots, next: 0.15, chance };
    this.fx.push({ k: 'pulse', by: id, eid, shots, chance: r2(chance) });
    const t = this.now();
    for (const [other, at] of e.pulsedBy) if (other !== id && t - at < PULSE.syncWindow * 1000) this.fx.push({ k: 'sync', eid, by: [other, id] });
    e.pulsedBy.set(id, t);
  }
  updatePulse(p: Player) {
    const q = p.pulse; if (!q) return;
    q.next -= DT; if (q.next > 0) return;
    const e = this.enemies.find(x => x.id === q.eid);
    if (!e || e.state === ES.Dead || p.state !== PS.Ok || p.ammo <= 0) { p.pulse = null; return; }
    q.next = PULSE.interval; q.shots--; p.ammo--;
    const eye = { x: p.s.x, y: p.s.y + EYE * p.look.height - 0.2, z: p.s.z };
    const hit = Math.random() < q.chance;
    const tx = e.x + (hit ? 0 : (Math.random() - 0.5) * 1.6), tz = e.z + (hit ? 0 : (Math.random() - 0.5) * 1.6);
    this.fx.push({ k: 'shot', by: p.id, o: [r2(eye.x), r2(eye.y), r2(eye.z)], e: [r2(tx), r2(floorAt(tx, tz) + (hit ? 1.2 : 0.6)), r2(tz)], hit: hit ? 2 : 1, w: p.weapon });
    if (hit) {
      const t = this.now(), synced = [...e.pulsedBy].some(([o, at]) => o !== p.id && t - at < (PULSE.syncWindow + 1.5) * 1000);
      const crit = Math.random() * 100 < p.profile.stats['УДЧ'] * 2;   // в Пульсе крит вдвое чаще
      const g = gunOf(p);   // дробь в Пульсе — как будто легли 70% дробин
      this.damageEnemy(p, e, damage(g, p.gunSkill, 1, crit, e.def.dt) * (g.pellets ? g.pellets * 0.7 : 1) * (synced ? PULSE.syncBonus : 1), 'торс', crit);
    }
    if (q.shots <= 0) p.pulse = null;
  }
  reload(id: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok || !armed(p) || p.reloadT > 0) return;
    const g = gunOf(p); if (p.ammo >= g.mag) return;
    if (!(p.inv[g.ammo] > 0)) { this.klod?.jokes.dry(p); this.fx.push({ k: 'deny', id: 'reload', text: `Нет патронов: ${ITEMS[g.ammo]?.name ?? g.ammo}` }); return; }
    p.reloadT = reloadTime(g, Math.min(g.mag - p.ammo, p.inv[g.ammo]));
  }
  finishReload(p: Player) {
    const g = gunOf(p), n = Math.min(g.mag - p.ammo, p.inv[g.ammo] ?? 0);
    p.ammo += n; this.take(p, g.ammo, n);
  }
  /** Сменить ствол (колесо мыши, клавиша 1): магазин убранного запоминается; новый ствол из лута — заряжен */
  switchWeapon(id: string, wid: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok || p.pulse || !WEAPONS[wid] || !(p.inv[wid] > 0) || wid === p.weapon) return;
    if (this.vaults.gunsHeld(p) || this.mission?.towns.h4.gunsHeld(p)) return;
    this.holster(p); p.prevWeapon = p.weapon; this.draw(p, wid);
    p.nextShot = Math.max(p.nextShot, this.now() + 450);   // достать ствол — не мгновенно
  }
  holster(p: Player) { if (p.weapon) p.mags[p.weapon] = p.ammo; p.reloadT = 0; }
  draw(p: Player, wid: string) { p.holstered = false; p.weapon = wid; p.ammo = Math.min(p.mags[wid] ?? weaponOf(wid, p.mods).mag, weaponOf(wid, p.mods).mag); delete p.mags[wid]; }
  /** Ствол в руках пропал из инвентаря (продан, передан) или его не было — берём первый имеющийся */
  fixWeapon(p: Player) {
    if (armed(p) || p.holstered) return;
    if (p.weapon) { p.reloadT = 0; p.weapon = ''; p.ammo = 0; }
    for (const w of Object.keys(p.mags)) if (!(p.inv[w] > 0)) delete p.mags[w];
    const next = WEAPON_IDS.find(w => p.inv[w] > 0); if (next) this.draw(p, next);
  }

  // ——— инвентарь и лут ———
  /** Начало главы — без оружия; в арене (песочница боя) сразу с пистолетом */
  static startInv(profile: Profile): Inv { const inv = chapterStartInv(profile.bg); return WorldRoom.arena ? addItems(inv, { pistol10: 1, ammo10: 36, pulse3: 1 }) : inv; }
  take(p: Player, id: string, n: number) { p.inv[id] = Math.max(0, (p.inv[id] ?? 0) - n); if (!p.inv[id]) delete p.inv[id]; this.sendInv(p); }
  give(p: Player, items: Inv, from: string) {
    if (!Object.keys(items).length) return;
    addItems(p.inv, items); this.fx.push({ k: 'got', id: p.id, items, from }); this.sendInv(p);
  }
  /** Награда за задание — каждому игроку в сети (docs/STYLE.md, раздел 11). `one` — вещь в одном экземпляре (ключ, улика): она у `to`, а если он вышел — у первого в отряде.
   *  Торговля, добыча, взятки и ставки — личные, для них `give` */
  reward(items: Inv, from: string, to?: Player, one: Inv = {}) {
    for (const p of this.players.values()) this.give(p, items, from);
    const keeper = to && this.players.has(to.id) ? to : [...this.players.values()][0];
    if (keeper) this.give(keeper, one, from);
  }
  sendInv(p: Player) { this.fixWeapon(p); const m: MsgInv = { items: p.inv, weight: Math.round(invWeight(p.inv) * 10) / 10, limit: this.power.carry(p), looted: [...p.looted], mods: p.mods, mags: p.mags, prog: progView(p.base, p.prog, p.level) }; p.client?.send('inv', m); for (const f of this.phones.values()) if (f.owner === p.id) f.client.send('inv', m); }
  sendDrops() { this.broadcast('drops', { d: this.drops.map(d => [d.id, r2(d.x), r2(d.z)]) }); }
  /** Использовать предмет: химия, еда (лечение во времени и возможная доза рад), Рад-Щит и Рад-Вон */
  useItem(id: string, item: string) {
    const p = this.players.get(id), def = ITEMS[item]; if (!p || !def || p.state !== PS.Ok || !(p.inv[item] > 0)) return;
    if (this.power.useItem(p, item)) return;
    if (item === 'camp_kit') { this.camp.placeKit(p); return; }
    if (def.radShield) {
      p.radShieldT = Math.max(p.radShieldT, def.radShield);
      this.take(p, item, 1); this.fx.push({ k: 'rad', id: p.id, what: 'shield' }); return;
    }
    if (def.radCure) {
      if (p.rads <= 0) { this.fx.push({ k: 'deny', id: 'item', text: 'Радиации нет' }); return; }
      p.radCures.push({ left: def.radCure, rate: def.radCure / (def.radCureTime ?? 10) });
      this.achievements.onUseRadaway(p);
      this.take(p, item, 1); this.fx.push({ k: 'rad', id: p.id, what: 'cure' }); return;
    }
    if (!def.heal) return;
    if (p.hp >= p.maxHp && item !== 'cola') { this.fx.push({ k: 'deny', id: 'item', text: 'Здоровье и так полное' }); return; }
    const amount = healAmount(def, p.medSkill);
    p.heals.push({ left: amount, rate: amount / (def.healTime ?? 1) });
    if (item === 'cola') p.ap = Math.min(p.apMax, p.ap + 20);
    if (def.rads) this.addRads(p, def.rads);
    this.take(p, item, 1); this.fx.push({ k: 'heal', id: p.id, item });
  }
  /** Кооп-укол: вколоть Рад-Вон или стимулятор напарнику рядом (до 3 м) */
  injectItem(from: string, item: string, to: string) {
    const a = this.players.get(from), b = this.players.get(to), def = ITEMS[item];
    if (!a || !b || a === b || !def || a.state !== PS.Ok || b.state !== PS.Ok || !(a.inv[item] > 0) || Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z) > 3.2) return;
    if (def.radCure) {
      if (b.rads <= 0) { this.fx.push({ k: 'deny', id: 'inject', text: `У ${b.name} нет радиации` }); return; }
      b.radCures.push({ left: def.radCure, rate: def.radCure / (def.radCureTime ?? 10) });
      this.take(a, item, 1); this.fx.push({ k: 'rad', id: b.id, what: 'inject', by: a.id }); return;
    }
    if (item === 'stim') {
      if (b.hp >= b.maxHp) { this.fx.push({ k: 'deny', id: 'inject', text: `У ${b.name} полное здоровье` }); return; }
      const amount = healAmount(def, a.medSkill);
      b.heals.push({ left: amount, rate: amount / (def.healTime ?? 2) });
      this.take(a, item, 1); this.fx.push({ k: 'heal', id: b.id, item });
    }
  }
  /** Доктор в медпункте Горы Мусора (Фельдшер Бинт): вывести радиацию за крышки */
  docCure(id: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok) return;
    const it = INTERACT.find(i => i.shop === 'bint'); if (!it || Math.hypot(p.s.x - it.x, p.s.z - it.z) > it.r + 2.5) return;
    if (this.mission?.towns.wanted('gora')) { this.fx.push({ k: 'deny', id: 'doc', text: 'Воров не лечим. Штраф — у Головы Гайки.' }); return; }
    if (p.rads <= 0) { this.fx.push({ k: 'deny', id: 'doc', text: 'Вы чисты, радиации нет.' }); return; }
    const disc = this.mission?.flags.caravan ? 0.1 : 0;
    const price = radCurePrice(p.rads, p.profile, disc);
    if ((p.inv.caps ?? 0) < price) { this.fx.push({ k: 'deny', id: 'doc', text: `Нужно ${price} крышек` }); return; }
    this.take(p, 'caps', price);
    p.radCures = []; this.setRads(p, 0);
    this.fx.push({ k: 'rad', id: p.id, what: 'doc' });
  }
  syncRadHp(p: Player) {
    const eff = radEffects(p.rads);
    p.maxHp = Math.max(1, Math.round(p.baseMaxHp * eff.maxHpMul));
    if (p.hp > p.maxHp) p.hp = p.maxHp;
    if (p.rads >= RAD_GLOW_TIER && this.mission && !this.mission.flags.radGlow) { this.mission.flags.radGlow = true; this.mission.sync(); }
  }
  setRads(p: Player, val: number) {
    p.rads = Math.max(0, Math.min(RAD_MAX, val));
    this.syncRadHp(p);
    this.achievements.onRadsChanged(p);
    if (p.rads >= RAD_MAX && p.state === PS.Ok && !GOD && !p.god && !p.frozen) this.radDown(p);
  }
  addRads(p: Player, delta: number) {
    if (delta <= 0 || p.state !== PS.Ok || GOD) return;
    this.setRads(p, p.rads + delta);
  }
  radDown(p: Player) {
    this.drop(p); p.use = null; if (this.mission) this.mission.stat(p.id).downs++;
    p.hp = 0; p.state = PS.Down; p.noRevive = true; p.timer = RESPAWN_TIME; p.reloadT = 0; p.revive = 0; p.pulse = null;
    this.fx.push({ k: 'down', id: p.id });
    this.fx.push({ k: 'rad', id: p.id, what: 'dead' });
  }
  updateRads() {
    const storm = this.mission?.events.ev?.kind === 'storm', reactor = this.mission?.reactorLeft() !== undefined;
    for (const p of this.players.values()) {
      if (p.state !== PS.Ok) continue;
      const lv = levelAt(p.s.x);
      const bombRad = lv === 4 ? izdelieBombRad(p.s.x, p.s.z, String(this.legends.get('izdelie_bomb') ?? 'sleep')) : 0;
      const rate = radRate(p.s.x, p.s.z, { storm, sheltered: sheltered(p.s.x, p.s.z) || inHub(p.s.x, p.s.z), level: lv, reactor }) + bombRad;
      if (rate <= 0) continue;
      const res = radResist(p.profile, { shield: p.radShieldT > 0, ribbon: (p.inv.silence_ribbon ?? 0) > 0, robe: (p.inv.light_robe ?? 0) > 0 }), suit = this.power.rad(p);
      this.addRads(p, rate * RAD_STEP * (1 - res) * (1 - suit));
    }
  }
  /** Обыскать контейнер (своё содержимое у каждого) или сумку с врага (общая — кто первый) */
  loot(id: string, what: string) {
    const p = this.players.get(id); if (!p || p.state !== PS.Ok) return;
    if (this.mission?.roomLocker(p, what)) return;
    this.lootWin.take(p, what);
  }
  /** Передать предмет напарнику рядом */
  giveItem(from: string, item: string, to: string) {
    const a = this.players.get(from), b = this.players.get(to);
    if (!a || !b || a === b || a.state !== PS.Ok || !canGive(item) || !(a.inv[item] > 0) || Math.hypot(a.s.x - b.s.x, a.s.z - b.s.z) > GIVE_RADIUS) return;
    const n = giveCount(item, a.inv[item]);
    this.take(a, item, n); this.give(b, { [item]: n }, a.name);
  }
  lootWin = new LootWindow(this); power = new Power(this);
  dropLoot(e: Enemy) {
    const items = rollLoot(e.def.id); if (!Object.keys(items).length) return;
    this.drops.push({ id: this.nextDropId++, x: e.x, z: e.z, items }); this.sendDrops();
  }

  /** Опыт за убийство — каждому полностью, кооп не делит (balance.md); бонусы к опыту — у каждого свои */
  giveXp(amount: number, why: string) {
    if (!(amount > 0)) return;
    this.fx.push({ k: 'xp', amount, why });
    for (const p of this.players.values()) {
      p.xp += Math.round(amount * (1 + this.xpBonusPct(p) / 100)); const lv = levelOf(p.xp);
      if (lv !== p.level) { p.level = lv; this.fx.push({ k: 'level', id: p.id, level: lv }); this.sendInv(p); }   // новые очки навыков и перк — на браслет
    }
    this.sendRoster();   // опыт меняется редко (убийства) — отряд целиком, полоса опыта обновится у всех
  }

  /** Бонус к опыту, %: предыстория «Отличник» +5, урок Алтына (+5 учитель, +3 чудак), «Хорошая смена» Убежища 163 (до +15) */
  xpBonusPct(p: Player) { return (p.base.bg === 2 ? 5 : 0) + this.legends.mednogorsk.altynXpPct + (Number(this.vaults.flags.v163_perk_xp_pct) || 0); }

  /** ПРОФИЛЬ с прокачкой: навыки, ХП, ОД и ноша пересчитываются сразу. join — при входе: полное здоровье, без рассылки (её делает sendAll) */
  /** Личный опыт от админки (без бонусов и не на весь отряд) */
  addXp(p: Player, delta: number, setLevel?: number) {
    const prev = p.level;
    if (setLevel !== undefined) {
      const target = Math.max(1, Math.min(40, Math.floor(setLevel)));
      let xp = 0;
      while (levelOf(xp) < target && xp < 10_000_000) xp += 50;
      while (xp > 0 && levelOf(xp - 1) >= target) xp--;
      p.xp = xp;
    } else {
      p.xp = Math.max(0, Math.floor(p.xp + delta));
    }
    p.level = levelOf(p.xp);
    if (p.level < prev) p.prog = sanitizeProg(p.prog, p.base, p.level);
    else if (p.level > prev) {
      this.fx.push({ k: 'level', id: p.id, level: p.level });
      pushEvent('level', `${p.name} достиг уровня ${p.level}`);
    }
    this.refreshProfile(p);
    this.saveChar(p);
  }
  refreshProfile(p: Player, join = false) {
    p.profile = applyProg(p.base, p.prog);
    const dv = derived(p.profile), oldMax = p.maxHp;
    p.gunSkill = skillValue(p.profile, gunOf(p).skill); p.medSkill = skillValue(p.profile, 'Медицина'); p.meleeSkill = skillValue(p.profile, 'Рукопашный бой'); p.nadeSkill = skillValue(p.profile, 'Взрывчатка');
    p.baseMaxHp = dv.hp; p.apMax = dv.ap; this.syncRadHp(p);
    if (join) { p.hp = p.maxHp; p.ap = p.apMax; return; }
    if (p.state === PS.Ok && p.maxHp > oldMax) p.hp = Math.min(p.maxHp, p.hp + p.maxHp - oldMax);   // «Живучий» — прибавка сразу
    this.sendInv(p); this.sendRoster();
  }
  /** Прокачка с браслета: вложить очки в навык или взять перк (правила — progression.ts) */
  progress(id: string, msg: any) {
    const p = this.players.get(id); if (!p || !msg || typeof msg !== 'object') return;
    const r = msg.k === 'skill' ? spendSkill(p.base, p.prog, p.level, String(msg.skill ?? ''), Math.floor(Number(msg.n) || 1))
      : msg.k === 'perk' ? takePerk(p.base, p.prog, p.level, String(msg.id ?? ''), msg.stat === undefined ? undefined : String(msg.stat))
      : 'Неизвестное действие';
    if (typeof r === 'string') { this.fx.push({ k: 'deny', id: 'prog', text: r }); return; }
    p.prog = r; this.refreshProfile(p);
    if (msg.k === 'perk') this.fx.push({ k: 'perk', id: p.id, text: `${p.name}: перк «${perkById(String(msg.id))!.name}»` });
    this.saveChar(p);
  }
  /** «Мусорщик»: патронов и денег в полтора раза больше */
  scav(p: Player, items: Inv): Inv {
    if (!hasPerk(p.profile, 'scavenger')) return items;
    return Object.fromEntries(Object.entries(items).map(([k, n]) => [k, ITEMS[k]?.cat === 'ammo' || ITEMS[k]?.cat === 'money' ? Math.ceil(n * 1.5) : n]));
  }

  hurt(p: Target, dmg: number, from: number) {
    if (p instanceof Lisa) { p.hurt(dmg, from); return; }
    if (p.carriedBy) return;                         // на плече у напарника — гули по нему не бьют
    if (p.state !== PS.Ok || GOD || p.god || p.frozen) return;
    if (p.pulse) dmg *= PULSE.dmgTaken;              // в Пульсе — перекат, половина урона
    const car = from >= 0 ? this.garage.of(p.id) : null; if (car) { this.garage.hurt(car[0], dmg * 0.8); dmg *= car[0].def.seats[car[1]].open ? Math.max(0.7, car[0].def.cover) : car[0].def.cover; }   // борта принимают часть удара
    dmg = this.power.hurt(p, dmg);   // силовая броня
    p.hp -= dmg; p.lastHurt = this.now();
    this.fx.push({ k: 'hurt', id: p.id, dmg, from });
    if (p.hp <= 0 && hasPerk(p.profile, 'lucky') && this.now() >= p.luckyAt) { p.hp = 1; p.luckyAt = this.now() + 600_000; this.fx.push({ k: 'perk', id: p.id, text: `${p.name}: Везунчик! Смертельный удар — и 1 ХП` }); }
    if (p.hp <= 0) { this.drop(p); p.use = null; if (this.mission) this.mission.stat(p.id).downs++; p.hp = 0; p.state = PS.Down; p.timer = DOWN_TIME; p.reloadT = 0; p.revive = 0; p.pulse = null; this.fx.push({ k: 'down', id: p.id }); }
  }

  // ——— враги ———
  scale(): [number, number] { return SCALE[Math.max(1, Math.min(4, this.players.size))]; }
  spawnAt(def: EnemyDef, x: number, z: number, o: { passive?: boolean } = {}) {
    const hp = Math.round(def.hp * this.scale()[0]);
    const e: Enemy = { id: this.nextEnemyId++, def, x, z, yaw: Math.random() * 6.28 - 3.14, hp, maxHp: hp, state: ES.Idle, t: 0, target: '', hist: [], stun: 0, kx: 0, kz: 0, pulsedBy: new Map(),
      passive: !!o.passive, leaving: false, fireT: 1 + Math.random(), strafe: Math.random() < 0.5 ? 1 : -1, strafeT: 2, ally: false, owner: '', off: false, sayT: 0, tag: '', alert: 0,
      burst: 0, aimT: 0, fleeT: 0, home: [x, z] };
    this.enemies.push(e); return e;
  }
  /** Волна охраны: выходят из поста (запад) или офиса (восток) южных помещений */
  spawnWave(n: number, from: 'post' | 'office') {
    const k = Math.max(1, Math.round(n * this.scale()[1]));
    const base: [number, number] = from === 'post' && !WORLD.post ? [-11, 16.5] : [12, 13.5];
    for (let i = 0; i < k; i++) this.spawnAt(ENEMIES.guard, base[0] + (i % 3 - 1) * 1.4, base[1] + Math.floor(i / 3) * 1.3);
  }
  /** Путевая точка: через дверные проёмы помещений (world.ts REGIONS) */
  waypoint(e: Enemy, tx: number, tz: number): [number, number] { return pathStep(e.x, e.z, tx, tz); }
  /** Есть ли прямая видимость (по ящикам и стенам) */
  los(ax: number, az: number, bx: number, bz: number, y = 1.4, by = y) {
    y += terrainAt(ax, az); by += terrainAt(bx, bz);   // высоты — от земли в своей точке: гребень холма закрывает
    const dx = bx - ax, dy = by - y, dz = bz - az, d = Math.hypot(dx, dy, dz); if (d < 1e-3) return true;
    const o = { x: ax, y, z: az }, dir = { x: dx / d, y: dy / d, z: dz / d };
    if (rayTerrain(o, dir, d) < d - 0.6) return false;
    for (const b of WORLD.boxes) if (rayBox(o, dir, b) < d - 0.4) return false;
    return true;
  }
  /** Идти к цели. Полсекунды топчется — строит обход по сетке, как спутники (Lisa.moveTo): по прямой в забор можно упираться вечно, и бой не кончится.
   *  Обход — не чаще раза в полторы секунды на врага и одного за такт на мир. Возвращает точку, к которой шагнул */
  approach(e: Enemy, tx: number, tz: number, speed: number): [number, number] {
    const w = e.way ??= { path: [], i: 0, x: tx, z: tz, bx: e.x, bz: e.z, n: 0, wait: 0 };
    if (w.path.length && Math.hypot(w.x - tx, w.z - tz) > 4) w.path = [];
    while (w.i < w.path.length && Math.hypot(w.path[w.i][0] - e.x, w.path[w.i][1] - e.z) < 0.5) w.i++;
    if (w.i >= w.path.length) { w.path = []; w.i = 0; }
    const to = w.path[w.i] ?? this.waypoint(e, tx, tz); this.moveEnemy(e, to[0], to[1], speed); w.wait -= DT; w.n += DT;
    if (w.n >= 0.5) {
      const slow = Math.hypot(e.x - w.bx, e.z - w.bz) < speed * w.n * 0.35 && Math.hypot(tx - e.x, tz - e.z) > 1; w.bx = e.x; w.bz = e.z; w.n = 0;
      if (slow && w.wait <= 0 && !this.planned && levelAt(e.x) === 4) { this.planned = true; const r = walkPath(e.x, e.z, tx, tz); w.path = r.path; w.i = 0; w.x = tx; w.z = tz; w.wait = r.near > 1.5 && r.whole ? 5 : 1.5; }
    }
    return to;
  }
  private planned = false;
  moveEnemy(e: Enemy, tx: number, tz: number, speed: number) {
    const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz); if (d < 1e-3) return;
    const sp = Math.min(d, speed * DT), x0 = e.x, z0 = e.z;
    e.x += (dx / d) * sp; e.z += (dz / d) * sp;
    // расталкиваются между собой, не проходят сквозь стены
    for (const o of this.enemies) if (o !== e && o.state !== ES.Dead) { const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz); if (od < 0.7 && od > 1e-4) { e.x += ox / od * (0.7 - od) * 0.5; e.z += oz / od * (0.7 - od) * 0.5; } }
    // толчея в углу не должна выдавить врага за стену: весь сдвиг — короткими шагами от прежнего места
    const mx = e.x - x0, mz = e.z - z0; e.x = x0; e.z = z0; shove(e, mx, mz, WORLD.boxes, 0.35);
  }
  /** Выстрел врага: шанс по дистанции и движению цели; дробь — несколько дробин с падением урона */
  enemyFire(e: Enemy, tgt: Target, dist: number) {
    const g = e.def.gun!;
    const chance = enemyHitChance(g, dist, Math.hypot(tgt.s.vx, tgt.s.vz), tgt.crouch);
    let dmg = 0;
    for (let i = 0; i < (g.pellets ?? 1); i++) if (Math.random() < chance) dmg += g.dmg * (g.pellets ? Math.max(0.2, 1 - Math.max(0, dist - g.near) / g.far) : 1);
    const hit = dmg > 0, ty = tgt.s.y + (hit ? 1.2 : 0.6 + Math.random()), sp = hit ? 0 : 1.4;
    const [h, , fly] = bodyOf(e.def);
    this.fx.push({ k: 'eshot', eid: e.id, o: [r2(e.x), r2(floorAt(e.x, e.z) + (e.def.human && fly ? fly + 1.45 : fly ? fly + h / 2 : h * 0.75)), r2(e.z)], e: [r2(tgt.s.x + (Math.random() - 0.5) * sp), r2(ty), r2(tgt.s.z + (Math.random() - 0.5) * sp)], hit });
    if (hit) this.hurt(tgt, dmg, e.id);
  }
  /** Темп стрельбы врага: одиночные, очереди (burst — через 0,1 с), снайпер сначала целится aimT с (блик виден игрокам) */
  gunTick(e: Enemy, tgt: Target, dist: number, canShoot: boolean) {
    const g = e.def.gun!, pause = () => (1 / g.rate) * (0.8 + Math.random() * 0.4);
    e.fireT -= DT;
    if (e.burst > 0) { if (e.fireT <= 0) { if (canShoot) this.enemyFire(e, tgt, dist); e.burst--; e.fireT = e.burst > 0 ? 0.1 : pause(); } return; }
    if (!canShoot) { e.aimT = 0; return; }
    if (e.fireT > 0) return;
    if (g.aimT) {
      if (e.aimT <= 0) { e.aimT = g.aimT; this.fx.push({ k: 'glint', eid: e.id, t: g.aimT }); return; }
      e.aimT -= DT; if (e.aimT > 0) return; e.aimT = 0;
    }
    this.enemyFire(e, tgt, dist);
    if (g.burst && g.burst > 1) { e.burst = g.burst - 1; e.fireT = 0.1; } else e.fireT = pause();
  }
  updateEnemies() {
    this.planned = false;
    const n = this.players.size; if (!n) { if (this.enemies.length) { this.enemies = []; this.mission?.foesLost(); } return; }
    const [hpK, countK] = this.scale();
    const alive = this.enemies.filter(e => e.state !== ES.Dead).length;
    this.spawnCd -= DT;
    if (WorldRoom.arena && !WorldRoom.noEnemies && alive < Math.round(BASE_GHOULS * countK) && this.spawnCd <= 0) { this.spawn(ENEMIES.ghoul, hpK); this.spawnCd = 4; }
    const targets: Target[] = [...this.players.values()].filter(p => p.state === PS.Ok && !p.frozen);
    for (const l of this.pals) if (l.ok()) targets.push(l);
    for (const e of this.enemies) {
      if (e.state === ES.Dead) { e.t -= DT; continue; }
      this.slide(e);
      if (e.stun > 0) { e.stun -= DT; continue; }      // оглушён пинком/взрывом или вздрогнул от попадания
      if (e.tag.startsWith('efir_') && this.legends?.mednogorsk.efir.step(e, targets)) continue;   // гости передачи у «Волны»
      if (e.tag === 'z11_guard' && this.mission?.plateau.quests.tank.step(e)) continue;   // обход у ракеты «Космоса» (Z11)
      if (e.def.id === 'derby_buggy' && this.mission?.towns.derby.step(e)) continue;   // Яма «Колеса»
      if (e.tag.startsWith('h3_') && this.mission?.towns.h3.step(e, targets)) continue;   // шахта «Арсенал-9» и броневик
      if (e.tag.startsWith('h2_') && this.mission?.towns.h2.step(e, targets)) continue;   // банк «Первый Атомный» и погоня
      if (e.tag.startsWith('h1_') && this.mission?.towns.h1.step(e, targets)) continue;   // караван «Золотой Телец» и погоня
      if (e.leaving) {                                  // сдались — уходят к лифту, вниз, и исчезают
        const [wx, wz] = this.waypoint(e, 0, 17); this.moveEnemy(e, wx, wz, e.def.speed); e.state = ES.Chase; e.yaw = Math.atan2(wx - e.x, wz - e.z);
        if (e.z > 13 && Math.abs(e.x) < 4) { e.state = ES.Dead; e.t = 0; }   // дошёл до лифта — исчез из сцены
        continue;
      }
      if (e.ally) { this.updateAlly(e); continue; }
      if (e.def.civil) continue;
      if (e.def.id === 'vacuum') { this.updateVacuum(e); continue; }
      // сирена в полдень: гули на поверхности замирают на 60 с и смотрят вверх — пока их не разбудит выстрел или пуля
      if (this.routine.sirenT > 0 && e.def.id === 'ghoul' && levelAt(e.x) === 4 && e.alert <= 0) { e.state = ES.Idle; e.target = ''; continue; }
      if (e.tag.startsWith('volna_') && this.mission?.towns.volna.dance(e, targets)) continue;   // гули у «Волны» идут на музыку
      if (e.def.beast && updateBeast(this, e, targets)) continue;   // звери: олени убегают, раненые псы удирают
      // цель — ближайший стоящий на ногах: лежачих не добивают (у напарника есть шанс поднять)
      let tgt: Target | null = null, dist = Infinity;
      if (e.alert > 0) e.alert -= DT;
      const aggro = e.alert > 0 ? Math.max(60, e.def.aggro) : e.def.aggro;
      const wheelCalm = e.tag.startsWith('wild:wheel') && e.alert <= 0 && !this.legends?.mednogorsk?.isL09Blown();
      const wheelCover = wheelCalm && !!this.legends?.mednogorsk?.isL09Undercover();
      const hmyrCalm = e.tag.startsWith('wild:hmyr') && e.alert <= 0 && !this.mission?.flags.hmyr_hostile;
      const hmyrPass = hmyrCalm && !!this.mission?.flags.hmyr_pass;
      for (const p of targets) {
        if (p.carriedBy || levelAt(p.s.x) !== levelAt(e.x)) continue;
        if (wheelCalm) {
          if (wheelCover) continue;
          if (p.s.x < WHEEL.x0 - 0.5 || p.s.x > WHEEL.x1 + 0.5 || p.s.z < WHEEL.z0 - 0.5 || p.s.z > WHEEL.z1 + 0.5) continue;
          if (this.mission?.towns.wheelGrace(p.id)) continue;   // привратник окрикнул: даём выйти за ворота
        }
        if (hmyrCalm) {
          if (hmyrPass) continue;
          if (p.s.x < HMYR_ZONE.x0 || p.s.x > HMYR_ZONE.x1 || p.s.z < HMYR_ZONE.z0 || p.s.z > HMYR_ZONE.z1) continue;
          if (this.mission?.towns.hmyrGrace(p.id)) continue;   // Хмырь окрикнул: даём отойти за шлагбаум
        }
        const dd = Math.hypot(p.s.x - e.x, p.s.z - e.z);
        if (dd < dist && dd < aggro) { dist = dd; tgt = p; }
      }
      if (e.passive) { e.state = ES.Idle; if (tgt && dist < 14) e.yaw = Math.atan2(tgt.s.x - e.x, tgt.s.z - e.z); continue; }
      if (this.senses.has(e) && this.senses.step(e, tgt, dist)) continue;
      if (!tgt) { e.state = ES.Idle; e.target = ''; continue; }
      e.target = tgt.id;
      const dx = tgt.s.x - e.x, dz = tgt.s.z - e.z;
      e.yaw = Math.atan2(dx, dz);
      if (e.state === ES.Attack) {
        e.t -= DT;
        if (e.t <= 0) {
          if (dist < e.def.reach + 0.5 && Math.abs(tgt.s.y - terrainAt(tgt.s.x, tgt.s.z)) < 1.6 && this.los(e.x, e.z, tgt.s.x, tgt.s.z)) this.hurt(tgt, e.def.dmg * (0.85 + Math.random() * 0.3), e.id);
          e.state = ES.Chase; e.t = e.def.cooldown;
        }
        continue;
      }
      e.state = ES.Chase; e.t -= DT;
      if (dist < e.def.reach && Math.abs(tgt.s.y - terrainAt(tgt.s.x, tgt.s.z)) < 1.6 && this.los(e.x, e.z, tgt.s.x, tgt.s.z)) { if (e.t <= 0) { e.state = ES.Attack; e.t = e.def.windup; this.fx.push({ k: 'atk', eid: e.id }); } continue; }
      const g = e.def.gun;
      if (g) {
        // стрелок: держит дистанцию near…far при прямой видимости, иначе идёт к цели; в бою — смещается вбок
        // стрелок на вышке смотрит сверху: стены из машин и покрышек ему не помеха
        const see = e.def.human && e.def.fly ? this.los(e.x, e.z, tgt.s.x, tgt.s.z, e.def.fly + 1.45, tgt.s.y - terrainAt(tgt.s.x, tgt.s.z) + 1.4) : this.los(e.x, e.z, tgt.s.x, tgt.s.z);
        if (e.def.static) {   // турель: не ходит, бьёт очередями всё, что видит
          this.gunTick(e, tgt, dist, see && dist <= g.far);
          continue;
        }
        e.strafeT -= DT; if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = 1.5 + Math.random() * 2; }
        if (see && dist <= g.far) {
          if (e.aimT > 0) { /* снайпер целится — стоит */ }
          else if (dist < g.near * 0.7) this.moveEnemy(e, e.x - dx, e.z - dz, e.def.speed * 0.6);
          else this.moveEnemy(e, e.x - dz / dist * e.strafe, e.z + dx / dist * e.strafe, e.def.speed * 0.35);
          this.gunTick(e, tgt, dist, true);
        } else { const way = this.base.walk(e, tgt.s.x, tgt.s.z); if (way?.busy) continue; if (way) this.moveEnemy(e, way.to[0], way.to[1], e.def.speed); else { const [wx, wz] = this.approach(e, tgt.s.x, tgt.s.z, e.def.speed); if (e.way!.path.length) e.yaw = Math.atan2(wx - e.x, wz - e.z); } this.gunTick(e, tgt, dist, false); }
        continue;
      }
      if (tgt.s.y - terrainAt(tgt.s.x, tgt.s.z) > 1.6 && dist < 4 && this.base.undermine(e)) continue;   // цель на крыше — ломает стены под ней
      const way = this.base.walk(e, tgt.s.x, tgt.s.z); if (way?.busy) continue;
      const [wx, wz] = way?.to ?? this.approach(e, tgt.s.x, tgt.s.z, e.def.speed);
      if (way) this.moveEnemy(e, wx, wz, e.def.speed); if (way || e.way!.path.length) e.yaw = Math.atan2(wx - e.x, wz - e.z);
    }
    this.enemies = this.enemies.filter(e => e.state !== ES.Dead || e.t > 0);
  }
  /** Взломанные машины: турель стреляет по охране в зоне видимости, «Пылесос» гоняется за охраной и «чистит» (урон + оглушение) */
  updateAlly(e: Enemy) {
    const owner = this.players.get(e.owner) ?? [...this.players.values()][0]; if (!owner) return;
    const g = e.def.gun, range = e.def.static ? g!.far : 14;
    let foe: Enemy | null = null, fd = Infinity;
    for (const o of this.enemies) {
      if (o === e || o.ally || o.state === ES.Dead || o.passive || o.leaving || o.def.robot || o.def.civil || levelAt(o.x) !== levelAt(e.x)) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z);
      if (d < fd && d < range && (!e.def.static || this.los(e.x, e.z, o.x, o.z))) { fd = d; foe = o; }
    }
    e.target = '';
    if (e.def.static) {
      e.state = ES.Idle; e.fireT -= DT;
      if (!foe || !g) return;
      e.yaw = Math.atan2(foe.x - e.x, foe.z - e.z); e.state = ES.Chase;
      if (e.fireT > 0) return;
      e.fireT = (1 / g.rate) * (0.8 + Math.random() * 0.4);
      const hit = Math.random() < Math.max(0.25, 0.75 - fd / 40), sp = hit ? 0 : 1.2;
      this.fx.push({ k: 'eshot', eid: e.id, o: [r2(e.x), r2(floorAt(e.x, e.z) + (e.def.id === 'turret' ? 1.35 : bodyOf(e.def)[0] * 0.75)), r2(e.z)], e: [r2(foe.x + (Math.random() - 0.5) * sp), r2(floorAt(foe.x, foe.z) + (hit ? 1.2 : 0.6)), r2(foe.z + (Math.random() - 0.5) * sp)], hit });
      if (hit) this.damageEnemy(owner, foe, Math.max(g.dmg * 0.2, g.dmg - foe.def.dt), 'торс', false);
      return;
    }
    e.sayT -= DT;
    if (foe) {
      e.yaw = Math.atan2(foe.x - e.x, foe.z - e.z);
      if (fd > e.def.reach) { this.approach(e, foe.x, foe.z, e.def.speed * 1.4); e.state = ES.Chase; return; }
      e.state = ES.Attack; e.t -= DT;
      if (e.t > 0) return;
      e.t = e.def.cooldown; foe.stun = Math.max(foe.stun, 1.1);
      this.fx.push({ k: 'atk', eid: e.id });
      this.damageEnemy(owner, foe, Math.max(e.def.dmg * 0.3, e.def.dmg - foe.def.dt), 'ноги', false);
      if (e.sayT <= 0 && this.mission) { e.sayT = 7; this.mission.say('Пылесос', VACUUM_LINES.work[Math.floor(Math.random() * VACUUM_LINES.work.length)]); }
      return;
    }
    // охраны рядом нет — едет за ближайшим жителем на своём уровне
    let lead: Player | null = null, ld = Infinity;
    for (const p of this.players.values()) { if (p.state !== PS.Ok || levelAt(p.s.x) !== levelAt(e.x)) continue; const d = Math.hypot(p.s.x - e.x, p.s.z - e.z); if (d < ld) { ld = d; lead = p; } }
    e.state = ES.Idle;
    if (lead && ld > 2.6) { const [wx, wz] = this.approach(e, lead.s.x, lead.s.z, e.def.speed); e.yaw = Math.atan2(wx - e.x, wz - e.z); e.state = ES.Chase; }
  }
  /** «Пылесос» на службе Купола: катается по коридору; заметил жителя впереди (не пригнувшегося, 4,5 м) — зовёт охрану. Сам не дерётся */
  updateVacuum(e: Enemy) {
    e.state = ES.Idle;
    if (e.off || [...this.players.values()].some(p => p.use?.id === 'vacuum')) return;   // выключен или его как раз взламывают
    const [tx, tz] = VACUUM_ROUTE[e.strafe > 0 ? 1 : 0];
    if (Math.hypot(tx - e.x, tz - e.z) < 0.3) e.strafe = -e.strafe;
    this.moveEnemy(e, tx, tz, e.def.speed); e.yaw = Math.atan2(tx - e.x, tz - e.z); e.state = ES.Chase;
    if (this.mission?.flags.vacuumAlarm) return;
    const fx = Math.sin(e.yaw), fz = Math.cos(e.yaw);
    for (const p of this.players.values()) {
      if (p.state !== PS.Ok || p.crouch || levelAt(p.s.x) !== levelAt(e.x)) continue;
      const dx = p.s.x - e.x, dz = p.s.z - e.z, d = Math.hypot(dx, dz);
      if (d < 4.5 && d > 1e-3 && (dx * fx + dz * fz) / d > 0.4 && this.los(e.x, e.z, p.s.x, p.s.z)) { this.mission?.vacuumAlarm(); return; }
    }
  }
  spawn(def: EnemyDef, hpK: number) {
    // самая дальняя от игроков вентиляция
    let best = WORLD.vents[0], bd = -1;
    for (const v of WORLD.vents) { let m = Infinity; for (const p of this.players.values()) m = Math.min(m, Math.hypot(p.s.x - v[0], p.s.z - v[1])); if (m > bd) { bd = m; best = v; } }
    const e = this.spawnAt(def, best[0] * 0.95, best[1] * 0.95); e.hp = e.maxHp = Math.round(def.hp * hpK);
  }

  update() {
    const tickStart = performance.now();
    while (this.adminQueue.length) { const fn = this.adminQueue.shift()!; try { fn(); } catch (e) { console.error('[админка] ошибка команды:', e); } }
    this.tick++;
    this.advanceClock(DT); this.power.update();
    if ((this.autosaveT += DT) >= 120) { this.autosaveT = 0; this.saveAll(); }
    const nowWall = Date.now();
    // движение: каждый тик (1/30 с) — до MAX_INPUTS_PER_TICK вводов по 1/60 с; нормальный клиент присылает ~2
    for (const p of this.players.values()) {
      if (p.frozen && p.frozenUntil && nowWall > p.frozenUntil) { p.frozen = false; p.frozenUntil = 0; }
      // перегруз — без бега и прыжков (множитель < 1); то же правило в предсказании клиента
      const mul = p.frozen || p.carriedBy || p.ride ? 0 : p.state === PS.Ok ? (p.carrying === HAUL ? haulMul(this.mission?.towns.haulOf(p.id)?.at ?? null) : p.carrying ? CARRY_SPEED : Math.min(this.power.speed(p), invWeight(p.inv) > this.power.carry(p) ? 0.999 : 1)) : p.state === PS.Down ? DOWNED_SPEED : 0;
      const radEff = radEffects(p.rads);
      for (let n = 0; n < MAX_INPUTS_PER_TICK && p.queue.length; n++) {
        const raw = p.queue.shift()!;
        if (p.frozen) { p.ack = raw.seq; continue; }
        if (this.camp.seatedFire(p.id)) {
          if (raw.mx || raw.mz || raw.jump) this.camp.leave(p.id);
          else { p.s.yaw = raw.yaw; p.ack = raw.seq; continue; }
        }
        if ((raw.mx || raw.mz || raw.jump) && this.emotes.of(p.id)) this.emotes.stop(p.id);   // шагнул — жест кончился
        if (this.chairs.of(p.id)) { if (raw.mx || raw.mz || raw.jump) this.chairs.leave(p.id); if (this.chairs.of(p.id)) { p.s.yaw = raw.yaw; p.ack = raw.seq; continue; } }   // кабина колеса наверху не отпускает: сидит дальше
        let i = raw;
        if (radEff.sprintCap) {
          if (raw.sprint && (raw.mx || raw.mz) && p.sprintCd <= 0) {
            p.sprintT += INPUT_DT;
            if (p.sprintT >= radEff.sprintCap) { p.sprintCd = 1.5; p.sprintT = 0; i = { ...raw, sprint: false }; }
          } else { p.sprintT = Math.max(0, p.sprintT - INPUT_DT); if (p.sprintCd > 0) { p.sprintCd = Math.max(0, p.sprintCd - INPUT_DT); i = { ...raw, sprint: false }; } }
        } else { p.sprintT = 0; p.sprintCd = 0; }
        const car = this.garage.of(p.id); if (car) { p.s.yaw = i.yaw; if (car[1] === 0) this.garage.drive(car[0], i); } else p.s = step(p.s, i, INPUT_DT, WORLD.boxes, mul); p.ack = i.seq; p.crouch = !car && i.crouch;
      }
      p.ap = Math.min(p.apMax, p.ap + PULSE.apRegen * DT); if (p.kickCd > 0) p.kickCd -= DT; if (p.meleeCd > 0) p.meleeCd -= DT;
      if (p.ramCd > 0) p.ramCd -= DT; else if (p.state === PS.Ok && hasPerk(p.profile, 'ram')) this.ram(p);
      if (p.radShieldT > 0) p.radShieldT = Math.max(0, p.radShieldT - DT);
      if (p.swing) { if (p.state !== PS.Ok) p.swing = null; else if ((p.swing.t -= DT) <= 0) { const w = p.swing; p.swing = null; if (w.kind === 'kick') this.landKick(p, w.yaw); else this.landMelee(p, w.yaw, w.kind); } }
      this.updatePulse(p);
      if (p.reloadT > 0) { p.reloadT -= DT; if (p.reloadT <= 0) { p.reloadT = 0; this.finishReload(p); } }
      if (p.state === PS.Down) {
        p.timer -= DT;
        if (p.timer <= 0) {
          if (p.noRevive) { this.respawn(p); }
          else { this.drop(p); p.state = PS.Dead; p.timer = RESPAWN_TIME; p.revive = 0; }
        }
      }
      else if (p.state === PS.Dead) { p.timer -= DT; if (p.timer <= 0) this.respawn(p); }
    }
    this.garage.update();
    for (const p of this.players.values()) { const lv = levelAt(p.s.x); if (p.entry?.lv !== lv) p.entry = { lv, x: p.s.x, z: p.s.z }; }
    // раненый лежит на плече у несущего
    for (const p of this.players.values()) {
      if (!p.carrying || p.carrying === HAUL) continue;   // груз ограбления ведёт Haul.ts
      const d = this.carried(p);
      if (!d || d.state !== PS.Down || p.state !== PS.Ok) { this.drop(p); continue; }
      d.s = { ...d.s, x: p.s.x, y: p.s.y + 1.25, z: p.s.z, vx: 0, vy: 0, vz: 0, yaw: p.s.yaw, ground: true };
    }
    // лечение во времени, капельницы Рад-Вона и автоподбор патронов из сумок рядом
    for (const p of this.players.values()) {
      if (p.heals.length && p.state === PS.Ok) {
        for (const h of p.heals) { const d = Math.min(h.left, h.rate * DT); h.left -= d; p.hp = Math.min(p.maxHp, p.hp + d); }
        p.heals = p.heals.filter(h => h.left > 0.01);
      }
      if (p.radCures.length && p.state === PS.Ok) {
        let drop = 0;
        for (const c of p.radCures) { const d = Math.min(c.left, c.rate * DT); c.left -= d; drop += d; }
        p.radCures = p.radCures.filter(c => c.left > 0.01);
        if (drop > 0) { p.rads = Math.max(0, p.rads - drop); this.syncRadHp(p); }
      }
      if (p.state === PS.Ok && p.rads > 0 && p.hp < p.maxHp && hasPerk(p.profile, 'radsponge')) p.hp = Math.min(p.maxHp, p.hp + DT);   // «Рад-губка»: 1 ХП/с
      if (p.state !== PS.Ok) continue;
      for (const d of this.drops) { const ammo = Object.keys(d.items).filter(k => ITEMS[k]?.cat === 'ammo'); if (!ammo.length || Math.hypot(p.s.x - d.x, p.s.z - d.z) >= PICKUP_RADIUS) continue;
        const picked = Object.fromEntries(ammo.map(k => [k, d.items[k]])); this.give(p, d.scav ? picked : this.scav(p, picked), 'патроны'); for (const k of ammo) delete d.items[k];
        if (!Object.keys(d.items).length) { this.drops = this.drops.filter(x => x !== d); this.sendDrops(); }
        break;
      }
    }
    if ((this.radAcc += DT) >= RAD_STEP) { this.radAcc -= RAD_STEP; this.updateRads(); }
    this.updateRevives();
    this.updateEnemies();
    this.updateNades(); this.barrels.update(DT);
    this.mission?.update();
    this.routine.update();
    this.camp.update(); this.chairs.update(DT); this.marks.update(); this.emotes.update();
    this.legends.step(this.worldDay, this.worldTime, DT);
    this.vaults.step(DT);
    this.achievements.step(DT);
    this.klod?.update(DT);
    this.base.update(DT);
    // след врагов для перемотки: в конце тика — ровно те же положения и время, что уходят игрокам в снимке
    for (const e of this.enemies) { e.hist.push({ t: this.now(), x: e.x, z: e.z }); if (e.hist.length > 24) e.hist.shift(); }
    recordTick(performance.now() - tickStart);
    if (this.fx.length) { const fx = this.fx; this.fx = []; later(() => this.broadcast('fx', { fx })); }
    this.snapAcc += SNAP_HZ; if (this.snapAcc < SERVER_HZ) return; this.snapAcc -= SERVER_HZ;   // ровно SNAP_HZ снимков в секунду
    const snap: MsgSnap = { t: this.tick, acks: {}, p: [], e: [], g: this.nades.map(n => [n.id, r2(n.x), r2(n.y), r2(n.z)]), d: r2(this.mission?.door ?? 0) };
    for (const p of this.players.values()) {
      snap.acks[p.id] = p.ack;
      const rfl = (p.radShieldT > 0 ? 1 : 0) | (p.noRevive ? 2 : 0);
      snap.p.push([p.id, r3(p.s.x), r3(p.s.y), r3(p.s.z), r3(p.s.yaw), animOf(p.s.vx, p.s.vz, p.s.ground, p.crouch), r3(p.s.vx), r3(p.s.vy), r3(p.s.vz), p.s.ground ? 1 : 0,
        r2(p.hp / p.baseMaxHp), p.state, p.ammo, p.reloadT > 0 ? 1 : 0, r2(p.revive / REVIVE_TIME), Math.ceil(p.timer), p.aim ? 1 : 0, r2(p.ap / p.apMax), p.inv.nade ?? 0, p.pulse ? 1 : 0, p.carriedBy ? 1 : 0, p.carrying ? 1 : 0, p.use && p.use.here !== false ? (p.use.hold ? r2(Math.min(1, p.use.t / p.use.hold)) : 1) : 0, armed(p) ? WEAPON_IDS.indexOf(p.weapon) + 1 : 0, r3(p.rads / RAD_MAX), rfl]);
    }
    for (const e of this.enemies) {
      const fl = (e.ally ? 1 : 0) | (this.routine.sirenT > 0 && e.def.id === 'ghoul' && levelAt(e.x) === 4 ? 2 : 0) | (e.fl ?? 0) | this.senses.flags(e);
      snap.e.push((fl ? [e.id, e.def.id, r3(e.x), r3(e.z), r3(e.yaw), e.state, r2(e.hp / e.maxHp), fl] : [e.id, e.def.id, r3(e.x), r3(e.z), r3(e.yaw), e.state, r2(e.hp / e.maxHp)]) as SnapEnemy);
    }
    const l = this.mission?.lisa;
    if (l) snap.l = [r3(l.s.x), r3(l.s.y), r3(l.s.z), r3(l.s.yaw), l.anim(), l.state, r2(l.hp / l.maxHp), r2(l.revive / REVIVE_TIME)];
    const k = this.klod?.body; if (k) snap.k = [r3(k.s.x), r3(k.s.y), r3(k.s.z), r3(k.s.yaw), k.anim(), k.state, r2(k.hp / k.maxHp), r2(k.revive / REVIVE_TIME), k.aimT > 0 ? 1 : 0, k.pose];
    const cars = this.garage.snap(); if (cars.length) snap.c = cars;
    const rt = this.mission?.reactorLeft(); if (rt !== undefined) snap.rt = Math.ceil(rt);
    later(() => this.broadcast('snap', snap));
  }

  /** Ревайв: держать E рядом с лежащим напарником 4 с; отпустил или отошёл — прогресс сбрасывается */
  updateRevives() {
    const downed = [...this.players.values()].filter(p => p.state === PS.Down && !p.noRevive);
    for (const d of downed) {
      if (d.carriedBy) { d.revive = 0; continue; }
      const helper = [...this.players.values()].find(h => h.state === PS.Ok && !h.carrying && h.reviveHeld && Math.hypot(h.s.x - d.s.x, h.s.z - d.s.z) < REVIVE_DIST);
      if (!helper) { d.revive = 0; d.revivingId = ''; continue; }
      const medic = hasPerk(helper.profile, 'medic');   // «Санитар»: вдвое быстрее и с половиной здоровья
      d.revivingId = helper.id; d.revive += medic ? DT * 2 : DT;
      if (d.revive >= REVIVE_TIME) { if (this.mission) this.mission.stat(helper.id).revives++; d.state = PS.Ok; d.hp = Math.round(d.maxHp * (medic ? 0.5 : REVIVE_HP)); d.revive = 0; d.revivingId = ''; this.fx.push({ k: 'up', id: d.id, by: helper.id }); this.achievements.onRevive(helper); }
    }
    // Лизу поднимают так же: удерживать E рядом 4 с
    for (const l of this.pals) if (l.state === PS.Down && !l.carriedBy) {
      const helper = [...this.players.values()].find(h => h.state === PS.Ok && !h.carrying && h.reviveHeld && Math.hypot(h.s.x - l.s.x, h.s.z - l.s.z) < REVIVE_DIST);
      if (!helper) l.revive = 0; else if ((l.revive += DT) >= REVIVE_TIME) { this.mission!.stat(helper.id).revives++; l.getUp(helper.id); this.achievements.onRevive(helper); }
    }
  }
  respawn(p: Player) {
    this.garage.leave(p.id);
    if (p.noRevive) { p.rads = 500; p.noRevive = false; this.syncRadHp(p); }
    const s = spawnState(p.slot), at = { x: p.s.x, z: p.s.z }; p.s = { ...s, yaw: p.s.yaw }; p.state = PS.Ok; p.use = null; this.drop(p);
    if (this.mission) {
      const lv = levelAt(at.x), door: [number, number] | null = lv > 4 && p.entry?.lv === lv ? [p.entry.x, p.entry.z] : null, quest = this.legends?.mednogorsk.efir.spawn(p.slot, at) ?? this.mission.towns.m11.spawn(p.slot, at) ?? this.mission.towns.m09.spawn(p.slot, at) ?? this.mission.towns.m10.spawn(p.slot, at) ?? this.mission.towns.m12.spawn(p.slot, at) ?? this.mission.towns.m13.spawn(p.slot, at) ?? this.mission.towns.m14.spawn(p.slot, at) ?? this.mission.towns.h3.spawn(p.slot, at);
      const safe = quest || door ? null : safeSpot(this, p, at), usual = quest ?? door ?? (safe ? [safe[0], safe[1]] as [number, number] : this.mission.spawnPoint(p.slot));
      const far = (q: readonly number[]) => Math.hypot(q[0] - at.x, q[1] - at.z), fire = lv === 4 && !quest ? this.camp.respawnPoint(p.slot) : null, campAt = fire && (!safe || far(fire) <= far(safe)) ? fire : null;   // свой костёр — если он ближе поселения и напарника
      const home = this.base.spawn(p, at.x, at.z, campAt ?? usual);
      if (home) [p.s.x, p.s.y, p.s.z] = home; else if (campAt) [p.s.x, p.s.z] = campAt; else { [p.s.x, p.s.z] = usual; if (door) p.s.y = floorAt(...usual); else if (safe) p.s.y = safe[2]; }
    }
    p.hp = p.maxHp; this.fixWeapon(p); if (p.weapon) p.ammo = gunOf(p).mag; p.timer = 0; p.ap = p.apMax; p.heals = []; p.radCures = []; p.pulse = null;
    this.fx.push({ k: 'respawn', id: p.id });
  }
}
/** Подключение с самого ПК хоста */
const isLocal = (c: Client) => /^(::1|127\.|::ffff:127\.)/.test(String((c as any).ref?._socket?.remoteAddress ?? ''));
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r2 = (v: number) => Math.round(v * 100) / 100;
const vec = (a: any) => (Array.isArray(a) && a.length === 3 && a.every((v: any) => Number.isFinite(v)) ? { x: +a[0], y: +a[1], z: +a[2] } : null);
/** Попадание «по экрану стрелка»: луч прошёл не дальше полуметра от тела врага там, где тот был за последние полсекунды. Расстояние до врага или 0 */
function claimHit(s: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, e: Enemy, vt: number): number {
  const a2 = d.x * d.x + d.z * d.z; if (a2 < 1e-6) return 0; const r = bodyOf(e.def)[1] + 0.5;
  for (const [x, z] of [posAt(e, vt), [e.x, e.z], ...e.hist.slice(-15).map(h => [h.x, h.z])]) {
    const t = Math.max(0, ((x - s.x) * d.x + (z - s.z) * d.z) / a2);
    if (Math.hypot(s.x + d.x * t - x, s.z + d.z * t - z) < r) return Math.max(0.05, t);
  }
  return 0;
}
function posAt(e: Enemy, t: number): [number, number] {
  const h = e.hist; if (!h.length) return [e.x, e.z];
  if (t >= h[h.length - 1].t) return [e.x, e.z];
  for (let i = h.length - 1; i > 0; i--) if (h[i - 1].t <= t) { const a = h[i - 1], b = h[i], k = (t - a.t) / (b.t - a.t || 1); return [a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k]; }
  return [h[0].x, h[0].z];
}
