// Сеть клиента: подключение к комнате, предсказание своего движения, сверка со снимками сервера, интерполяция напарников и врагов,
// стрельба с отметкой времени для лаг-компенсации. Схема и обоснование — docs/03-networking.md
import { Client, type Room } from '@colyseus/sdk';
import { getSlots, putSlots, onSlots, type Slots } from './slots';
import { setBarrelsDown, DEAD_SUIT_SPEED, type PowerSuit, PORT, ROOM, WEAPON_IDS, INPUT_DT, INTERP_DELAY_MS, INTERP_MAX_MS, SERVER_HZ, DOWNED_SPEED, CARRY_SPEED, PS, RAD_MAX, START_WORLD_TIME, wrapTime, step, spawnState,
  ES, HAULS, haulMul, haulParse, floorAt, CARS, carNpcs, carStep, carBlobs, carObstacles, seatPos, levelAt, type CarState, type CarType, type Blob,
  type FolkMood, type PState, type Input, type MsgHello, type MsgSnap, type MsgPong, type MsgRoster, type MsgClock, type MsgRoutine, type MsgLetters, type MsgCamp, type CampFireSnap, type MsgLegends, type MsgDefuse, type MsgPower, type MsgBlowVote, EMPTY_TAPES, type MsgFx, type Fx, type RosterEntry, type JoinOptions, type Anim, type MsgAchievements, type TeamMark, type MsgMark, type MsgMarks, type MsgEmotes,
  type PlayerState, type EnemyState, type MsgQuest, type MsgDlg, type MsgTalk, type MsgInv, type MsgHack, type MsgPick, type MsgShop, type MsgPanel, MsgLootBox, type Look, type MsgBase, type MsgKlod, type KlodTease, type Piece, type Inv, setBuilt, rideAt, serpDriveTime, type SerpDir, S, CH1_LAST, setDoorOpen, setGateOpen, fordGateOpen, setRustDoors, setPrologueDoors, type Sit } from '@db/shared';

export interface Frame { at: number; x: number; y: number; z: number; yaw: number; anim: Anim; state: number; hp: number; aim: boolean; rv: number; armed?: boolean; weapon?: string; rads?: number; frozen?: boolean; /** вид гостя передачи: 4 — тарелка разбита, 8 — сидит и слушает */ fl?: number; /** доля дела на удержании */ use?: number }
export interface Remote { id: string; frames: Frame[]; view: Frame }
export interface EnemyView { id: number; type: string; frames: Frame[]; view: Frame }
/** Машина в снимке и на экране */
export interface CarFrame extends CarState { at: number; hp: number; hand: boolean; boost: boolean; fire: boolean; gas: boolean; brake: boolean; seats: (string | 0)[] }
export interface CarView { id: number; type: CarType; frames: CarFrame[]; view: CarFrame }
export interface NetStats { rtt: number; jitter: number; snapsPerSec: number; pending: number; corr: number; corrMax: number; sent: number; tick: number }
export interface Sample { mx: number; mz: number; yaw: number; jump: boolean; sprint: boolean; crouch: boolean }
/** Своё боевое состояние — только с сервера */
export interface Vitals { hp: number; state: PlayerState; ammo: number; reloading: boolean; revive: number; timer: number; ap: number; nades: number; pulse: boolean; carried: boolean; carrying: boolean; use: number; armed: boolean; weapon: string; rads: number; radShield: boolean; noRevive: boolean }

const TICK_MS = 1000 / SERVER_HZ;

/** Адрес сервера: ?server=host:port, иначе тот же хост (клиент раздаёт сервер), а в dev-режиме Vite — порт игры. */
export function serverAddress(): string {
  const q = new URLSearchParams(location.search).get('server');
  if (q) return q;
  return location.port === String(PORT) || !import.meta.env.DEV ? location.host : `${location.hostname}:${PORT}`;
}

/** Открыто ли окно заданий Медногорска (тарелка, Алтын, ворота, «Витязь», эфир) */
export const medOpen = (m: any) => !!m && ((m.l02?.openPanel && m.l02.openPanel !== 'none') || [m.l05, m.l08, m.l09, m.l10].some(v => !!v?.openPanel));
export class Net {
  room!: Room;
  /** Связь потеряна, идёт возвращение */
  offline = false;
  hello!: MsgHello;
  /** Последнее подтверждённое + предсказанное состояние (истина для логики) */
  me: PState = spawnState(0);
  /** Предыдущее состояние — для плавного рендера между шагами 60 Гц на мониторах 120/144 Гц */
  prev: PState = spawnState(0);
  /** Визуальное смещение после поправки сервера: гасится за ~0,1 с, чтобы не было рывка */
  offset = { x: 0, y: 0, z: 0 };
  anim: Anim = 'idle';
  vitals: Vitals = { hp: 1, state: PS.Ok, ammo: 12, reloading: false, revive: 0, timer: 0, ap: 1, nades: 3, pulse: false, carried: false, carrying: false, use: 0, armed: false, weapon: '', rads: 0, radShield: false, noRevive: false };
  remotes = new Map<string, Remote>();
  enemies = new Map<number, EnemyView>();
  /** Машины; своя (за рулём) — drive: предсказание с поправками, как у пешехода */
  cars = new Map<number, CarView>();
  drive: { id: number; s: CarState; prev: CarState; off: { x: number; y: number; z: number; yaw: number } } | null = null;
  /** Сцены Серпантина по машинам (сообщение 'serp'): at — когда машина тронется по пути (performance.now). Свою машину в сцене
   *  не предсказываем — её ведёт сервер, водитель едет как пассажир; шлагбаум и ворота Арки открываются по ним (ExpoEntry.tsx) */
  serp = new Map<number, { dir: SerpDir; at: number; from?: [number, number] }>();
  alpha = 1;
  /** Где сидит: машина и место; null — пешком */
  seatOf(id: string): [CarView, number] | null { for (const c of this.cars.values()) { const i = (c.frames[c.frames.length - 1] ?? c.view).seats.indexOf(id); if (i >= 0) return [c, i]; } return null; }
  /** База: детали, склад, налёт, разобранные кучи завала */
  base = { pieces: new Map<number, Piece>(), stock: {} as Inv, raid: null as MsgBase['raid'], piles: [] as string[], version: 0 };
  build(m: Record<string, unknown>) { this.room.send('build', m); }
  private onBase(m: MsgBase) {
    const b = this.base; if (m.full) b.pieces.clear(); for (const d of m.del ?? []) b.pieces.delete(d); for (const p of m.add ?? []) b.pieces.set(p.id, p);
    if (m.stock) b.stock = m.stock; if (m.raid !== undefined) b.raid = m.raid; if (m.piles) b.piles = m.piles;
    if (m.full || m.add || m.del) setBuilt(b.pieces.values()); b.version++; this.questVersion++;
  }
  /** Метки отряда (Marks.tsx) */ marks: TeamMark[] = []; private markFns: ((m: TeamMark[]) => void)[] = [];
  mark(m: MsgMark) { this.room.send('mark', m); }
  onMarks(fn: (m: TeamMark[]) => void) { this.markFns.push(fn); return () => { this.markFns = this.markFns.filter(f => f !== fn); }; }
  car(what: 'door' | 'swap' | 'horn' | 'fix' | 'unstick') { this.room.send('car', { do: what }); }
  /** Машины сцен (фургон-глушилка у «Волны», караван Синдиката): в них упираются, как в машину */
  private jamBodies() { const l: { id: number; x: number; y: number; z: number; yaw: number; def: (typeof CARS)[CarType]; v: number }[] = []; for (const e of this.enemies.values()) { const t = SCENE_CARS[e.type]; if (t && e.view.state !== ES.Dead) l.push({ id: -1 - l.length, x: e.view.x, y: floorAt(e.view.x, e.view.z), z: e.view.z, yaw: e.view.yaw + Math.PI, def: CARS[t], v: 0 }); } return l; }
  private blobs(me: number): Blob[] { return [...this.jamBodies().flatMap(j => carBlobs(j, j.def)), ...[...this.cars.values()].filter(c => c.id !== me).flatMap(c => carBlobs(c.view, CARS[c.type])), ...carNpcs(this.quest.stage)]; }
  nades = new Map<number, { frames: Frame[]; view: Frame }>();
  /** Лиза-компаньон (если идёт с отрядом); rt — секунд до взрыва реактора (перегруз) */
  lisa: { frames: Frame[]; view: Frame } | null = null;
  /** Клод: тело (нет, пока он только голос в браслете) и чем занят разум */
  klod: { frames: Frame[]; view: Frame } | null = null;
  klodState: MsgKlod | null = null;
  /** Фраза отряду; toKlod — сказано прямо Клоду */
  tease(mode: KlodTease) { this.room.send('tease', { mode }); }
  /** at — точка под прицелом: «иди туда», «что это за вышка» */
  /** предметы в кадре (seen.ts) */ seen: (() => [string, number, number][]) | null = null;
  chat(text: string, toKlod = false, toNpc?: string | null) { const npc = toNpc === null ? null : toNpc ?? (/(^|[^а-яё])клод(?![а-яё])/i.test(text) ? null : this.listener?.()); this.room.send('chat', { text, klod: toKlod, ...(npc ? { npc } : {}), at: this.aimPoint?.(), see: npc ? undefined : this.seen?.(), ...(!npc && this.klodState?.mind === 'live' ? this.shot?.() : undefined) }); }
  /** Что видит игрок: снимок экрана и камера — чтобы Клод понял «иди вон к той штуке» */ shot: (() => { shot: string; cam: number[] } | undefined) | null = null;
  /** Житель перед игроком: фраза из чата — ему (Talk.tsx) */
  listener: (() => string | undefined) | null = null;
  talk: MsgTalk | null = null; talkAt = 0;
  aimPoint: (() => [number, number] | undefined) | null = null; klodPose = '';
  reactor: number | null = null;
  /** Миссия: стадия, флаги, Хват, итоги; дверь 0–1 — из снимков */
  quest: MsgQuest = { stage: 0, flags: {}, hvat: 'idle', wipe: 0 };
  questVersion = 0;
  /** Часы долины (А2): синхронизируются сервером раз в 10 с, между пакетами — плавная интерполяция */
  clock = { t: START_WORLD_TIME, day: 1, rate: 0, at: 0 };
  /** Расписание старого мира (А3) и прочитанные письма */
  routine = { siren: false, sprinklers: false, garage: false, tv: false, lamps: false };
  letters: string[] = [];
  /** Костры и состояние привала (А4) */
  camp: MsgCamp = { fires: [], rested: {} };
  campVersion = 0;
  /** M6.5 «Люди и легенды»: флаги мира, плёнки Медногорска, дела, мини-игры */
  legends: MsgLegends = { flags: {}, tapes: EMPTY_TAPES(), cases: [], playing: null };
  defuse: MsgDefuse = { open: false, id: '', mode: 'defuse', role: 'spectator', techName: '', stage: 0, total: 4, timeLeft: 0, errors: 0, maxErrors: 3 };
  power: MsgPower = { open: false, id: '', title: '', unit: 'МВт', budget: 0, used: 0, timeLeft: 0, nodes: [], orderDone: [] };
  blowVote: MsgBlowVote = { open: false, initiator: '', votes: {} };
  mednogorsk: any = null;
  court: any = null;
  mail: any = null;
  ark: any = null;
  homes: any = null;
  union: any = null;
  zavtra: any = null;
  vaults: any = null;
  achievements: MsgAchievements | null = null;
  achievementsVersion = 0;
  legendsVersion = 0;
  legendsCmd(msg: Record<string, unknown>) { this.room.send('legends', msg); }
  achCmd(msg: Record<string, unknown>) { this.room.send('ach', msg); }
  /** Кто на чём сидит */ sits: Record<string, Sit> = {};
  campCmd(msg: Record<string, unknown>) { this.room.send('camp', msg); }
  myFire(): CampFireSnap | null { return this.camp.fires.find(f => f.seated.includes(this.id)) ?? null; }
  nearFire(maxD = 4.2): CampFireSnap | null {
    let best: CampFireSnap | null = null, bd = maxD;
    for (const f of this.camp.fires) { const d = Math.hypot(f.x - this.me.x, f.z - this.me.z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  worldTimeNow() {
    if (!this.clock.at || !this.clock.rate) return this.clock.t;
    return wrapTime(this.clock.t + ((performance.now() - this.clock.at) / 1000) * this.clock.rate);
  }
  door = 0;
  dlg: MsgDlg = { node: null, speaker: '', checks: [] };
  /** Свой инвентарь (только с сервера) и сумки с лутом на полу */
  inv: MsgInv = { items: {}, weight: 0, limit: 200, looted: [] };
  drops: [number, number, number][] = [];
  lootBox: MsgLootBox | null = null;
  /** Силовая броня: все костюмы мира; suitOf — в каком игрок */
  suits: PowerSuit[] = [];
  suitOf(id: string) { return this.suits.find(s => s.by === id); }
  pick: MsgPick = { open: false, id: '', picker: '' };
  /** Хаб (M5): открытое окно — торговец, доска заказов или верстак; запас торговца */
  panel: MsgPanel | null = null;
  shop: MsgShop | null = null;
  hack: MsgHack = { open: false, id: '', hacker: '', words: [], removed: [], log: [], tries: 0, len: 0, seed: 0 };
  /** Отряд: имена, цвета, внешность (приходит при входе/выходе любого игрока) */
  roster = new Map<string, RosterEntry>();
  rosterVersion = 0;
  /** Флаги, которые уходят вместе с вводом: прицеливание (видно напарнику) и удержание E (ревайв) */
  aim = false;
  reviveHeld = false;
  stats: NetStats = { rtt: 0, jitter: 0, snapsPerSec: 0, pending: 0, corr: 0, corrMax: 0, sent: 0, tick: 0 };
  onLeave: (reason: string) => void = () => {};
  onFirstSnap: (s: PState) => void = () => {};
  onNote: (text: string) => void = () => {};
  /** Кто сейчас едет между уровнями: сцена, когда началась, откуда шагнул */
  rides = new Map<string, { id: string; at: number; start: [number, number, number]; off?: number }>();
  /** Положение едущего (rides.ts); null — никуда не едет */
  ride(who: string) { const r = this.rides.get(who); if (!r) return null; const p = rideAt(r.id, (performance.now() - r.at) / 1000, r.start, r.off); if (!p) { this.rides.delete(who); return null; } return { ...p, id: r.id }; }
  private fxListeners: ((f: Fx) => void)[] = [];
  /** Реакции жителей: поза до времени until, x z — на что реагирует */ folk = new Map<string, { mood: FolkMood; from: number; until: number; x: number; z: number }>();
  onFx(fn: (f: Fx) => void) { this.fxListeners.push(fn); return () => { this.fxListeners = this.fxListeners.filter(f => f !== fn); }; }

  private seq = 0;
  private fireSeq = 0;
  private pending: Input[] = [];
  private outbox: Input[] = [];
  private lastSent: Input[] = [];
  private ackSeq = 0;
  private acc = 0;
  private gotFirst = false;
  private clockOffset: number | null = null;   // локальное время прихода минус время тика сервера (мин. оценка)
  private offs: [number, number][] = []; private wantOffset = 0; private wantDelay = INTERP_DELAY_MS; private slewAt = 0;
  /** Буфер интерполяции сейчас, мс */
  delay = INTERP_DELAY_MS;
  private snapTimes: number[] = [];
  private pingTimer = 0;
  private lastRtt = 0;
  private leaving = false;
  private flagsDirty = false;
  private seated = false;
  private lastFlags = '';

  /** Чей это браслет: на телефоне — id жителя за ПК, в игре — своя сессия */
  phone = '';
  get id() { return this.phone || this.room?.sessionId; }
  get self() { return this.roster.get(this.id); }
  /** Браслет надет: без него нет ни экрана, ни карты, ни радио */
  get hasPip() { return !!this.phone || (this.inv.items.pulse3 ?? 0) > 0; }

  async connect(opts: JoinOptions | { pip: string; build?: string }) {
    // повторный вход после «Выйти»: начинаем с чистого листа
    this.remotes.clear(); this.enemies.clear(); this.cars.clear(); this.drive = null; carObstacles.length = 0; this.nades.clear(); this.roster.clear(); this.pending = []; this.outbox = []; this.lastSent = []; this.ackSeq = 0;
    this.marks = []; this.emotes = new Map(); this.gotFirst = false; this.clockOffset = null; this.offs = []; this.offset = { x: 0, y: 0, z: 0 }; this.stats.corrMax = 0;
    const client = new Client(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${serverAddress()}`);
    let resolveHello: (m: MsgHello) => void = () => {};
    const helloP = new Promise<MsgHello>((res) => { resolveHello = res; });
    this.room = 'pip' in opts ? await client.join(ROOM, opts) : await client.joinOrCreate(ROOM, opts);   // телефон сам мир не создаёт
    this.room.onMessage('hello', (m: MsgHello) => { this.hello = m; this.phone = m.phone ? m.id : ''; resolveHello(m); });
    this.room.onMessage('slots', (m: Slots) => putSlots(m));
    this.room.onMessage('roster', (m: MsgRoster) => { this.roster = new Map(m.players.map(p => [p.id, p])); this.rosterVersion++; if (m.note) this.onNote(m.note); });
    this.room.onMessage('snap', (m: MsgSnap) => this.onSnap(m));
    this.room.onMessage('fx', (m: MsgFx) => { for (const f of m.fx) if (f.k === 'ride') { const v = f.by === this.id ? this.me : this.remotes.get(f.by)?.view; if (v) this.rides.set(f.by, { id: f.id, at: performance.now(), start: [v.x, v.y, v.z], off: f.o }); }
      for (const f of m.fx) if (f.k === 'warp' && f.id === this.id) this.onFirstSnap({ ...this.me, yaw: f.yaw });
      for (const f of m.fx) if (f.k === 'serp') this.serp.set(f.car, { dir: f.dir, at: performance.now() + f.lead * 1000, from: f.from });
      for (const f of m.fx) if (f.k === 'folk') this.folk.set(f.id, { mood: f.mood, from: performance.now(), until: performance.now() + f.t * 1000, x: f.x, z: f.z });
      for (const f of m.fx) this.fxListeners.forEach(l => l(f)); });
    this.room.onMessage('klod', (m: MsgKlod | null) => { this.klodState = m; });
    this.room.onMessage('base', (m: MsgBase) => this.onBase(m));
    this.room.onMessage('quest', (m: MsgQuest) => { this.quest = m; this.questVersion++; setDoorOpen(m.stage >= S.exit); setGateOpen(fordGateOpen(m.stage, m.flags)); setPrologueDoors(m.flags); setRustDoors(m.flags); });
    this.room.onMessage('clock', (m: MsgClock) => { this.clock = { t: m.t, day: m.day, rate: m.rate, at: performance.now() }; });
    this.room.onMessage('routine', (m: MsgRoutine) => { this.routine = { ...this.routine, [m.kind]: m.active }; this.questVersion++; });
    this.room.onMessage('letters', (m: MsgLetters) => { this.letters = m.ids; this.questVersion++; });
    this.room.onMessage('marks', (m: MsgMarks) => { this.marks = m.m; this.markFns.forEach(f => f(m.m)); });
    this.room.onMessage('emotes', (m: MsgEmotes) => { const now = performance.now(), was = this.emotes; const clap = Object.keys(m.m).find(id => m.m[id].e === 'clap' && was.get(id)?.e !== 'clap'); if (clap) this.onClap?.(clap); this.emotes = new Map(Object.entries(m.m).map(([id, v]) => { const o = was.get(id); return [id, { e: v.e, yaw: v.yaw, at: o?.e === v.e ? o.at : now - v.t * 1000 }]; })); });
    this.room.onMessage('sits', (m: Record<string, Sit>) => { this.sits = m ?? {}; });
    this.room.onMessage('camp', (m: MsgCamp) => { this.camp = m; this.campVersion++; });
    this.room.onMessage('legends', (m: MsgLegends) => { this.legends = m; this.legendsVersion++; this.questVersion++; });
    this.room.onMessage('defuse', (m: MsgDefuse) => { this.defuse = m; this.legendsVersion++; this.questVersion++; if (m.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('power', (m: MsgPower) => { this.power = m; this.legendsVersion++; this.questVersion++; if (m.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('blowvote', (m: MsgBlowVote) => { this.blowVote = m; this.legendsVersion++; this.questVersion++; if (m.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('mednogorsk', (m: any) => { const was = medOpen(this.mednogorsk); this.mednogorsk = m; this.legendsVersion++; if (!was && medOpen(m) && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('court', (m: any) => { this.court = m; this.legendsVersion++; if (m?.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('mail', (m: any) => { this.mail = m; this.legendsVersion++; if (m?.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('ark', (m: any) => { this.ark = m; this.legendsVersion++; if (m?.open && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('homes', (m: any) => { this.homes = m; this.legendsVersion++; if (m?.openPanel && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('union', (m: any) => { this.union = m; this.legendsVersion++; if (m?.openTab && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('zavtra', (m: any) => { this.zavtra = m; this.legendsVersion++; });
    this.room.onMessage('vaults', (m: any) => { this.vaults = m; this.legendsVersion++; if (m?.activePanel && document.pointerLockElement) document.exitPointerLock(); });
    this.room.onMessage('ach', (m: MsgAchievements) => { this.achievements = m; this.achievementsVersion++; });
    this.room.onMessage('suits', (m: { s: PowerSuit[] }) => { const key = (l: PowerSuit[]) => l.map(s => s.id + s.by).join(); const ch = key(m.s) !== key(this.suits); this.suits = m.s; if (ch) this.rosterVersion++; });
    this.room.onMessage('lootbox', (m: MsgLootBox) => { this.lootBox = m; this.questVersion++; });
    this.room.onMessage('panel', (m: MsgPanel) => { this.panel = m; this.questVersion++; });
    this.room.onMessage('shop', (m: MsgShop) => { this.shop = m; this.questVersion++; });
    this.room.onMessage('talk', (m: MsgTalk) => { this.talk = m; this.talkAt = performance.now(); });
    this.room.onMessage('dlg', (m: MsgDlg) => { this.dlg = m; this.talk = null; this.questVersion++; });
    this.room.onMessage('inv', (m: MsgInv) => { this.inv = m; this.questVersion++; });
    this.room.onMessage('barrels', (m: { d: number[] }) => setBarrelsDown(m.d));
    this.room.onMessage('drops', (m: { d: [number, number, number][] }) => { this.drops = m.d; this.questVersion++; });
    this.room.onMessage('pick', (m: MsgPick) => { this.pick = m; this.questVersion++; });
    this.room.onMessage('hack', (m: MsgHack) => { this.hack = m.open ? m : { ...this.hack, open: false }; this.questVersion++; });
    this.room.onMessage('pong', (m: MsgPong) => this.onPong(m));
    this.offline = false;
    this.room.onDrop(() => { this.offline = true; });   // SDK сам возвращается в ту же сессию
    this.room.onReconnect(() => { this.offline = false; this.outbox.length = 0; });
    this.room.onLeave((code: number, reason?: string) => { clearInterval(this.pingTimer); this.onLeave(this.leaving ? 'выход' : reason || `соединение закрыто (${code})`); this.leaving = false; });
    this.pingTimer = window.setInterval(() => this.room.send('ping', { t: performance.now() }), 1000);
    this.hello = await Promise.race([helloP, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('сервер не ответил')), 5000))]);
    if (!this.phone) this.room.send('slots', getSlots());
    return this.hello;
  }

  leave() { this.leaving = true; clearInterval(this.pingTimer); this.room?.leave(); }

  /** Скорость своего движения: лёжа — ползком, «мёртв» (ждёт возрождения) — стоит */
  /** Несу груз ограбления, а не напарника: своя скорость (shared/legends/haul.ts) */
  private haulMul() { for (const q of HAULS) { const h = haulParse(this.legends.flags[q.key]); if (h?.by.includes(this.id ?? '')) return haulMul(h); } return null; }
  private get mul() { const v = this.vitals; return v.carried || this.rides.has(this.id) ? 0 : v.state === PS.Ok ? (v.carrying ? this.haulMul() ?? CARRY_SPEED : Math.min((this.suitOf(this.id)?.cell ?? 1) <= 0 ? DEAD_SUIT_SPEED : 1, this.inv.weight > this.inv.limit ? 0.999 : 1)) : v.state === PS.Down ? DOWNED_SPEED : 0; }

  /** Вызывается каждый кадр: шаги предсказания с фиксированным dt = 1/60, отправка пачки вводов. Возвращает alpha для рендера. */
  update(dtSec: number, sample: Sample): number {
    if (!this.gotFirst) return 1;
    this.acc += Math.min(dtSec, 0.25); const seat = this.seatOf(this.id), blobs = this.drive ? this.blobs(this.drive.id) : [];
    carObstacles.length = 0; if (!seat) for (const c of this.cars.values()) carObstacles.push({ id: c.id, x: c.view.x, y: c.view.y, z: c.view.z, yaw: c.view.yaw, def: CARS[c.type], v: Math.hypot(c.view.vx, c.view.vz) });
    if (!seat) carObstacles.push(...this.jamBodies());
    while (this.acc >= INPUT_DT) {
      this.acc -= INPUT_DT;
      const inp: Input = { seq: ++this.seq, ...sample };
      if (!this.drive) sample.jump = false;                        // прыжок — одно нажатие, не удержание
      this.prev = this.me;
      if (this.drive) { const d = this.drive, def = CARS[this.cars.get(d.id)!.type]; d.prev = d.s; d.s = carStep(d.s, inp, INPUT_DT, def, blobs); this.sit(d.s, def.seats[0]); }
      else if (seat) { /* пассажир: везут */ }
      else if (!this.vitals.carried) this.me = step(this.me, inp, INPUT_DT, undefined, this.mul);   // на плече — позиция только от сервера
      this.pending.push(inp); this.outbox.push(inp);
    }
    const flags = `${this.aim}|${this.reviveHeld}`;
    if (flags !== this.lastFlags) { this.lastFlags = flags; this.flagsDirty = true; }
    if (this.outbox.length || this.flagsDirty) {
      // к новым вводам добавляем 2 предыдущих неподтверждённых: потеря пакета не даёт рывка (сервер отбрасывает дубли)
      const resend = this.lastSent.filter(i => i.seq > this.ackSeq);
      this.room.send('in', { inputs: [...resend, ...this.outbox], aim: this.aim, revive: this.reviveHeld }); this.stats.sent += this.outbox.length;
      if (this.outbox.length) this.lastSent = this.outbox.slice(-2);
      this.outbox = []; this.flagsDirty = false;
    }
    const k = Math.exp(-dtSec * 12);                // затухание поправки
    this.offset.x *= k; this.offset.y *= k; this.offset.z *= k;
    if (this.drive) { const o = this.drive.off; const q = Math.exp(-dtSec * 7); o.x *= q; o.y *= q; o.z *= q; o.yaw *= q; }   // машина тяжёлая: поправка после наезда мягче, чем у пешего
    this.alpha = this.acc / INPUT_DT; this.stats.pending = this.pending.length;
    return this.acc / INPUT_DT;
  }

  private sit(c: CarState, seat: (typeof CARS)[CarType]['seats'][number]) { const [x, y, z] = seatPos(c, seat); this.prev = this.me; this.me = { ...this.me, x, y, z, vx: c.vx, vy: 0, vz: c.vz, ground: true }; }
  /** Машина на экране в этот миг: своя — предсказанная, чужая — по снимкам */
  carPose(c: CarView): CarState {
    const d = this.drive; if (d?.id !== c.id) return c.view; const a = d.prev, b = d.s, k = this.alpha, o = d.off;
    return { ...b, x: a.x + (b.x - a.x) * k + o.x, y: a.y + (b.y - a.y) * k + o.y, z: a.z + (b.z - a.z) * k + o.z, yaw: lerpAngle(a.yaw, b.yaw, k) + o.yaw };
  }

  /** Время мира, которое сейчас видит игрок (для лаг-компенсации выстрела) — то же, по которому интерполируются враги */
  viewTime() { return this.clockOffset === null ? 0 : performance.now() - this.clockOffset - this.delay; }
  /** Часы сервера «сейчас», без задержки показа: по ним стоят трамваи плато и для своего шага, и для вида */
  serverNow() { return this.clockOffset === null ? 0 : performance.now() - this.clockOffset; }
  /** Выстрел: луч первой пули (или дробины) и, у дробовика, направления остальных дробин; w — из какого ствола (смена на лету) */
  fire(o: [number, number, number], d: [number, number, number], ds?: [number, number, number][], w?: string, h?: ([number, number] | 0)[]) { this.room.send('fire', { seq: ++this.fireSeq, o, d, vt: this.viewTime(), ...(h?.some(Boolean) ? { h } : {}), ...(ds?.length ? { ds } : {}), ...(w ? { w } : {}) }); }
  weapon(id: string) { this.room.send('weapon', { id }); }
  reload() { this.room.send('reload', {}); }
  /** Кто что показывает жестом (Emotes.tsx); at — начало по часам страницы */ emotes = new Map<string, { e: string; yaw: number; at: number }>();
  /** Ладони сошлись */ onClap: ((id: string) => void) | null = null;
  emote(e: string) { this.room.send('emote', { e }); }
  kick(yaw: number) { this.room.send('kick', { yaw }); }
  melee(yaw: number) { this.room.send('melee', { yaw }); }
  holster() { this.room.send('holster', {}); }
  nade(d: [number, number, number], power: number) { this.room.send('nade', { d, power }); }
  pulse(eid: number) { this.room.send('pulse', { eid }); }
  carry() { this.room.send('carry', {}); }
  use(id: string, on: boolean) { this.room.send('use', { id, on }); }
  say(i: number) { this.talk = null; this.room.send('say', { i }); }
  restart() { this.room.send('restart', {}); }
  useItem(id: string) { this.room.send('item', { id }); }
  injectItem(item: string, to: string) { this.room.send('inject', { item, to }); }
  docCure() { this.room.send('doccure', {}); }
  powerSuit(what: 'enter' | 'exit', id = '') { this.room.send('power', { do: what, id }); }
  loot(id: string) { this.room.send('loot', { id }); }
  /** «Обыскать»: сервер откроет окно с содержимым */
  look(id: string) { this.room.send('look', { id }); }
  lootTake(id: string, item: string, n = 0) { this.room.send('lootTake', { id, item, n }); }
  guess(w: string) { this.room.send('guess', { w }); }
  hackQuit() { this.room.send('hackquit', {}); }
  giveItem(id: string, to: string) { this.room.send('giveitem', { id, to }); }
  pickResult(r: 'ok' | 'break' | 'quit') { this.room.send('pickres', { r }); }
  next() { this.room.send('next', {}); }
  trade(shop: string, item: string, n: number, sell: boolean) { this.room.send('trade', { shop, item, n, sell }); }
  salvage(item: string) { this.room.send('salvage', { item }); }
  craft(id: string) { this.room.send('craft', { id }); }
  unmod(slot: string) { this.room.send('unmod', { slot }); }
  job(id: string, act: 'take' | 'turnin') { this.room.send('job', { id, act }); }
  setLook(look: Look) { this.room.send('mirror', { look }); }
  closePanel() { if (this.panel?.kind === 'loot') this.room.send('lootClose'); this.panel = null; this.lootBox = null; this.shop = null; this.questVersion++; }

  private onSnap(m: MsgSnap) {
    const now = performance.now();
    this.stats.tick = m.t; this.door = m.d ?? 0; this.reactor = m.rt ?? null;
    this.snapTimes.push(now); while (this.snapTimes.length && now - this.snapTimes[0] > 1000) this.snapTimes.shift();
    this.stats.snapsPerSec = this.snapTimes.length;
    // часы сервера: самая быстрая доставка за последние 2 с; буфер — по разбросу доставки. К новым значениям подходим плавно (interpolate)
    const off = now - m.t * TICK_MS, w = this.offs; w.push([now, off]); while (now - w[0][0] > 2000) w.shift();
    let lo = Infinity, hi = -Infinity; for (const [, o] of w) { lo = Math.min(lo, o); hi = Math.max(hi, o); }
    this.wantOffset = lo; this.wantDelay = Math.min(INTERP_MAX_MS, Math.max(INTERP_DELAY_MS, hi - lo + 45));
    if (this.clockOffset === null || Math.abs(lo - this.clockOffset) > 400) { this.clockOffset = lo; this.delay = this.wantDelay; }
    const at = m.t * TICK_MS;
    const seenC = new Set<number>(), myId = this.id;
    for (const [id, v] of this.serp) if (now > v.at + serpDriveTime(v.dir) * 1000 + 300) this.serp.delete(id);
    for (const [id, type, x, y, z, yaw, vx, vy, vz, steer, nitro, hp, fl, seats] of m.c ?? []) {
      seenC.add(id); const f: CarFrame = { at, x, y, z, yaw, vx, vy, vz, steer, nitro, hp, ground: !!(fl & 1), hand: !!(fl & 2), boost: !!(fl & 4), fire: !!(fl & 8), gas: !!(fl & 16), brake: !!(fl & 32), seats };
      let c = this.cars.get(id); if (!c) { c = { id, type, frames: [], view: { ...f } }; this.cars.set(id, c); }
      const last = c.frames[c.frames.length - 1]; if (last && Math.hypot(last.x - x, last.z - z) > 8) c.frames = [];   // вернули на стоянку — без скольжения через всю карту
      c.frames.push(f); if (c.frames.length > 30) c.frames.shift();
      if (seats[0] === myId && !f.fire && !this.serp.has(id)) {
        let s: CarState = { x, y, z, yaw, vx, vy, vz, steer, nitro, ground: f.ground }; const ack = m.acks[myId] ?? -1, def = CARS[type], bl = this.blobs(id);
        for (const i of this.pending) if (i.seq > ack) s = carStep(s, i, INPUT_DT, def, bl);
        const d = this.drive; if (d?.id !== id) this.drive = { id, s, prev: s, off: { x: 0, y: 0, z: 0, yaw: 0 } };
        else {
          const dx = d.s.x - s.x, dy = d.s.y - s.y, dz = d.s.z - s.z, far = Math.hypot(dx, dz) > 5; let dw = d.s.yaw - s.yaw; dw = Math.atan2(Math.sin(dw), Math.cos(dw));
          this.stats.corr = Math.hypot(dx, dz); if (far) d.off = { x: 0, y: 0, z: 0, yaw: 0 }; else { d.off.x += dx; d.off.y += dy; d.off.z += dz; d.off.yaw += dw; }
          d.prev = { ...s, x: s.x - (d.s.x - d.prev.x), y: s.y - (d.s.y - d.prev.y), z: s.z - (d.s.z - d.prev.z), yaw: s.yaw - (d.s.yaw - d.prev.yaw) }; d.s = s;
        }
      } else if (this.drive?.id === id) this.drive = null;
    }
    for (const id of this.cars.keys()) if (!seenC.has(id)) { this.cars.delete(id); if (this.drive?.id === id) this.drive = null; }
    const seated = !!this.seatOf(myId);
    const seen = new Set<string>();
    for (const [id, x, y, z, yaw, anim, vx, vy, vz, ground, hp, state, ammo, reloading, revive, timer, aim, ap, nades, pulse, carried, carrying, use, wn, rad01, rfl] of m.p) {
      const weapon = wn ? WEAPON_IDS[wn - 1] ?? '' : '', armed = !!weapon;
      const rads = Math.round((rad01 ?? 0) * RAD_MAX);
      seen.add(id);
      if (id === this.id) {
        this.vitals = { hp, state, ammo, reloading: !!reloading, revive, timer, ap, nades, pulse: !!pulse, carried: !!carried, carrying: !!carrying, use, armed, weapon, rads, radShield: !!((rfl ?? 0) & 1), noRevive: !!((rfl ?? 0) & 2) };
        const ack = m.acks[id] ?? -1; this.ackSeq = ack;
        let s: PState = { x, y, z, vx, vy, vz, yaw, ground: !!ground };
        this.anim = anim;
        if (carried) { this.pending = []; this.me = this.prev = s; this.offset = { x: 0, y: 0, z: 0 }; this.gotFirst = true; continue; }   // на плече — позиция только с сервера
        if (!this.gotFirst) { this.gotFirst = true; this.me = this.prev = s; this.seq = Math.max(this.seq, ack); this.onFirstSnap(s); continue; }
        if (seated) { this.pending = this.pending.filter(i => i.seq > ack); if (!this.drive || this.phone) { this.prev = this.me; this.me = this.phone ? s : { ...s, yaw: this.me.yaw }; } this.offset = { x: 0, y: 0, z: 0 }; this.seated = true; continue; }
        if (this.seated) { this.seated = false; this.pending = this.pending.filter(i => i.seq > ack); this.me = this.prev = { ...s, yaw: this.me.yaw }; continue; }   // вышел из машины
        // сверка: от состояния сервера заново проигрываем неподтверждённые вводы
        this.pending = this.pending.filter(i => i.seq > ack);
        for (const i of this.pending) s = step(s, i, INPUT_DT, undefined, this.mul);
        const dx = this.me.x - s.x, dy = this.me.y - s.y, dz = this.me.z - s.z, err = Math.hypot(dx, dy, dz);
        this.stats.corr = err; this.stats.corrMax = Math.max(this.stats.corrMax * 0.98, err);
        if (err > 3) { this.offset = { x: 0, y: 0, z: 0 }; }                 // телепорт (возрождение) — без сглаживания
        else if (err > 1e-3) { this.offset.x += dx; this.offset.y += dy; this.offset.z += dz; }
        if (!this.phone) s.yaw = this.me.yaw;                                                  // взгляд — всегда свой, без отката
        this.prev = { ...s, x: s.x - (this.me.x - this.prev.x), y: s.y - (this.me.y - this.prev.y), z: s.z - (this.me.z - this.prev.z) };
        this.me = s;
        continue;
      }
      let r = this.remotes.get(id);
      const f: Frame = { at, x, y, z, yaw, anim, state, hp, aim: !!aim, rv: revive, armed, weapon, rads, use };
      if (!r) { r = { id, frames: [], view: { ...f } }; this.remotes.set(id, r); }
      r.frames.push(f); if (r.frames.length > 30) r.frames.shift();
    }
    for (const id of this.remotes.keys()) if (!seen.has(id)) this.remotes.delete(id);
    const seenE = new Set<number>();
    for (const [id, type, x, z, yaw, state, hp, flags] of m.e) {
      seenE.add(id);
      const f: Frame = { at, x, y: 0, z, yaw, anim: 'idle', state, hp, aim: !!((flags ?? 0) & 1), rv: 0, frozen: !!((flags ?? 0) & 2), fl: flags ?? 0 };   // aim — свой (взломан); frozen — гуль замер от сирены
      let e = this.enemies.get(id);
      if (!e) { e = { id, type, frames: [], view: { ...f } }; this.enemies.set(id, e); }
      e.frames.push(f); if (e.frames.length > 30) e.frames.shift();
    }
    for (const id of this.enemies.keys()) if (!seenE.has(id)) this.enemies.delete(id);
    const seenG = new Set<number>();
    for (const [id, x, y, z] of m.g ?? []) {
      seenG.add(id);
      const f: Frame = { at, x, y, z, yaw: 0, anim: 'idle', state: 0, hp: 1, aim: false, rv: 0 };
      let g = this.nades.get(id); if (!g) { g = { frames: [], view: { ...f } }; this.nades.set(id, g); }
      g.frames.push(f); if (g.frames.length > 10) g.frames.shift();
    }
    for (const id of this.nades.keys()) if (!seenG.has(id)) this.nades.delete(id);
    if (m.l) {
      const [x, y, z, yaw, anim, state, hp, rv] = m.l, f: Frame = { at, x, y, z, yaw, anim, state, hp, aim: false, rv };
      if (!this.lisa) this.lisa = { frames: [], view: { ...f } };
      this.lisa.frames.push(f); if (this.lisa.frames.length > 30) this.lisa.frames.shift();
    } else this.lisa = null;
    if (m.k) {
      const [x, y, z, yaw, anim, state, hp, rv, aim, pose] = m.k; this.klodPose = pose ?? ''; const f: Frame = { at, x, y, z, yaw, anim, state, hp, aim: !!aim, rv };
      if (!this.klod) this.klod = { frames: [], view: { ...f } };
      this.klod.frames.push(f); if (this.klod.frames.length > 30) this.klod.frames.shift();
    } else this.klod = null;
  }

  /** Положение напарников и врагов на момент «сейчас − 100 мс» по часам сервера: всегда между двумя настоящими снимками. */
  interpolate() {
    if (this.clockOffset === null) return;
    // подстройка часов: не быстрее 6% хода — на глаз незаметно, рывков нет
    const now = performance.now(), m = Math.min(60, now - this.slewAt) * 0.06; this.slewAt = now; const to = (v: number, w: number, k: number) => v + Math.max(-k, Math.min(k, w - v));
    this.clockOffset = to(this.clockOffset, this.wantOffset, m); this.delay = to(this.delay, this.wantDelay, this.wantDelay > this.delay ? m : m / 6);
    const t = this.viewTime();
    for (const r of this.remotes.values()) interp(r, t);
    for (const e of this.enemies.values()) interp(e, t);
    for (const g of this.nades.values()) interp(g, t);
    for (const c of this.cars.values()) interpCar(c, t);
    if (this.lisa) interp(this.lisa, t);
    if (this.klod) interp(this.klod, t);
  }

  private onPong(m: MsgPong) {
    if (!(window as { __ready?: boolean }).__ready) return;   // пока мир грузится, замер меряет загрузку, а не связь
    const rtt = performance.now() - m.t;
    this.stats.jitter = this.lastRtt ? this.stats.jitter * 0.8 + Math.abs(rtt - this.lastRtt) * 0.2 : 0;
    this.stats.rtt = this.stats.rtt ? this.stats.rtt * 0.7 + rtt * 0.3 : rtt; this.lastRtt = rtt;
  }
}

function interp(r: { frames: Frame[]; view: Frame }, t: number) {
  const fr = r.frames; if (!fr.length) return;
  let a = fr[0], b = fr[fr.length - 1];
  if (t <= a.at) { r.view = { ...a }; return; }
  if (t >= b.at) {                                 // снимки опаздывают — короткая экстраполяция, не дальше 150 мс
    const p = fr[fr.length - 2]; const ext = Math.min(t - b.at, 150);
    if (p && b.at > p.at && b.state !== 3) { const k = ext / (b.at - p.at); r.view = { ...b, x: b.x + (b.x - p.x) * k, z: b.z + (b.z - p.z) * k }; }
    else r.view = { ...b };
    return;
  }
  for (let i = fr.length - 1; i > 0; i--) if (fr[i - 1].at <= t) { a = fr[i - 1]; b = fr[i]; break; }
  const k = (t - a.at) / (b.at - a.at || 1);
  r.view = { ...(k < 0.5 ? a : b), at: t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: lerpAngle(a.yaw, b.yaw, k), hp: b.hp, rv: b.rv };
}

function interpCar(c: CarView, t: number) {
  const fr = c.frames, n = fr.length; if (!n) return; let a = fr[0], b = fr[n - 1]; if (t <= a.at) { c.view = a; return; }
  if (t >= b.at) { const k = Math.min(t - b.at, 150) / 1000; c.view = { ...b, x: b.x + b.vx * k, z: b.z + b.vz * k }; return; }
  for (let i = n - 1; i > 0; i--) if (fr[i - 1].at <= t) { a = fr[i - 1]; b = fr[i]; break; }
  const k = (t - a.at) / (b.at - a.at || 1), L = (p: number, q: number) => p + (q - p) * k;
  c.view = { ...(k < 0.5 ? a : b), x: L(a.x, b.x), y: L(a.y, b.y), z: L(a.z, b.z), yaw: lerpAngle(a.yaw, b.yaw, k), vx: L(a.vx, b.vx), vy: L(a.vy, b.vy), vz: L(a.vz, b.vz), steer: L(a.steer, b.steer) };
}

/** Враги-машины, которых ведёт сервер, и чей у них кузов */
const SCENE_CARS: Record<string, CarType> = { jamvan: 'farmer', synd_truck: 'bus', order_apc: 'bus', synd_buggy: 'sand', derby_buggy: 'sand' };
export const lerpAngle = (a: number, b: number, k: number) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + d * k; };
export type { EnemyState };
export const net = new Net();
/** Флаг мира: задания пишут свои флаги в разные места (сюжет — в quest, легенды — в legends), а проверять их надо одинаково */
export const flagOn = (k: string | undefined): boolean => !!k && (!!net.quest.flags[k] || !!net.legends.flags[k]);
(window as any).__net = net;   // для автотестов и отладки из консоли
import('@db/shared').then(m => { (window as any).__nav = m.pathStep; (window as any).__interact = m.INTERACT; (window as any).__shared = { INTERACT: m.INTERACT, DIALOGS: m.DIALOGS, WORLD: m.WORLD, PS: m.PS, ES: m.ES, pushOut: m.pushOut, floorAt: m.floorAt, levelAt: m.levelAt, spotOf: m.spotOf, credits14: m.credits14, void12: m.void12, hallAt: m.hallAt, layout4: m.layout4, place4: m.place4, stripOn: m.stripOn, CONTAINERS: m.CONTAINERS }; });   // навигация через дверные проёмы — для ботов автотестов
onSlots(s => net.room?.send('slots', s));   // назначил слот — браслет на другом экране узнаёт сразу
