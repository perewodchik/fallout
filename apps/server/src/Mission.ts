// Сценарий M01 «Побег из Убежища 67» целиком: серверная (уровень 3) → свои комнаты и медотсек (уровень 2) → путь наверх
// (лифт, вентиляция с подсадкой или шахта после перегрузки реактора) → код двери → офицер Хват → гермодверь → выход. Чекпоинты, итоги.
// Данные — packages/shared/src/mission.ts; документ — docs/missions/m01-escape-vault-67.md
import { noteTowns } from './SafeSpot.ts';
import { INTERACT, STAGES, S, DIALOGS, HVAT_TALK_RADIUS, DOOR_TIME, DOOR_DECAY, DOOR_WAVES, WAVE_SIZE, MISSION_XP, CHECKPOINT, LOUDSPEAKER, ROOM_LOCKERS, ROOM_PIPS, ROOM_KIT, NPCS,
  ENEMIES, EXIT_Z, SOLO_DOOR_K, HACK_TRIES, HACK_LOCKOUT, makePuzzle, hackDuds, likeness, pickZone, setPrologueDoors, spotOf, RANGE_SPAWN, levelAt, regionAt, PS, ES, STAT_KEYS, skillValue, setDoorOpen,
  hallAt, M11_AT, START_INV, START_BG_ITEM, addItems, TURRETS, VACUUM_LINES, REACTOR_TIME, REACTOR_RETRY, CH1_LAST, DIALOGS2, DLG_STARTS, setGateOpen, fordGateOpen, hasExpoPass, setRustDoors,
  RIDES, CAB_PAIR, STAND, floorAt, PLACE_DIALOGS, DWELLERS, dwellerPosAt, type MsgHack, type Interactable, type MsgQuest, type MsgDlg, type DlgCheck, type StatKey, type Inv, type JobState, type PowerSuit, type BaseSave, type LegendsSave, optionOpen } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import { Lisa } from './Lisa.ts';
import { Chapter2 } from './Surface.ts';
import { Economy } from './Economy.ts';
import { Wildlife } from './Fauna.ts';
import { Events } from './Events.ts';
import { Towns } from './Towns.ts';
import { Plateau } from './Plateau.ts';
import { Salvage } from './Salvage.ts';
import { Folk } from './Folk.ts';
import { Prologue } from './Prologue.ts';
import { Legends } from './legends/Legends.ts';
import { VaultsController } from './vaults/VaultsController.ts';

const DT = 1 / 30;
type Hvat = MsgQuest['hvat'];
/** Стартовый набор главы: без оружия (пистолет — в своей комнате, стадия 2) */
export const chapterStartInv = (bg: number): Inv => addItems(addItems({}, START_INV), START_BG_ITEM[bg] ?? {});

/** Отошёл от собеседника дальше, м — разговор прерывается */
const TALK_LEAVE = 7;
/** С какого расстояния слышно чужой разговор, м */
const TALK_HEAR = 14;
/** Сколько секунд последняя реплика ждёт «До свидания» (страховка, если игрок отошёл от компьютера). В тестах нажимать некому — закрывается быстро */
const DLG_WAIT = process.env.NODE_TEST_CONTEXT ? 4 : 60;

interface Dlg { npc: string; node: string; speaker: string; endAt: number; result?: MsgDlg['result'] }
export class Mission {
  stage: number = S.alarm;
  flags: Record<string, boolean> = {};
  hvat: Hvat = 'idle';
  door = 0;
  waves = 0;
  wipe = 0;
  wipeT = 0;
  alarm = false;
  t = 0;
  stageT = 0;
  smokeT = 0;
  done: MsgQuest['done'];
  /** Разговоры идут независимо: у каждого говорящего свой. dlg — тот, с которым сейчас работает код (cur), иначе любой открытый */
  readonly talks = new Map<string, Dlg>();
  private cur = '';
  /** Что показано каждому игроку: пересылаем, только когда меняется, кого он слышит */
  private heardBy = new Map<string, string>();
  get dlg(): Dlg | null { return this.talks.get(this.cur) ?? this.talks.values().next().value ?? null; }
  set dlg(d: Dlg | null) { if (d) { this.cur = d.speaker; this.talks.set(d.speaker, d); } else { const now = this.dlg; if (now) this.talks.delete(now.speaker); } }
  speakerLine = 0;
  speakerT = 0;
  stats = new Map<string, { kills: number; revives: number; downs: number }>();
  /** Взлом терминала: головоломка живёт на сервере, клиенты видят слова и подсказки без пароля */
  hack: (MsgHack & { password: string }) | null = null;
  hackLockUntil = 0;
  wedge = false;
  /** «Отмычка»: кто вскрывает и где верный угол (уходит только ему) */
  pick: { id: string; picker: string; sweet: number } | null = null;
  /** Лиза-компаньон: появляется, если отряд взял её у доктора (флаг lisa) */
  lisa: Lisa | null = null;
  exitWarned = false;
  /** Перегруз реактора: момент взрыва (время миссии t), 0 — реактор в норме */
  reactorAt = 0;

  /** Глава 2 (поверхность), экономика хаба (M5), случайные события (M4) */
  /** Пролог M00: тир и дверь серверной — внутри стадии «Тревога», пока поднят флаг m00 */
  prologue: Prologue;
  ch2: Chapter2; eco: Economy; events: Events; salvage: Salvage; folk: Folk;
  /** Места пустоши (M6.5): кражи и розыск, клетки, обоз */
  towns: Towns;
  /** Город «Прогресс» на плато: турникеты Арки, касса, камера хранения */
  plateau: Plateau;
  /** Звери и машины долины (M5): живут сами по себе, возвращаются через несколько минут */
  wild: Wildlife;

  constructor(public room: WorldRoom, start: number = S.alarm) {
    this.prologue = new Prologue(this, room); setPrologueDoors({});
    this.ch2 = new Chapter2(this, room); this.eco = new Economy(this, room); this.salvage = new Salvage(this, room); this.folk = new Folk(this, room); this.events = new Events(this, room); this.wild = new Wildlife(room); this.towns = new Towns(this, room); this.plateau = new Plateau(this, room);
    setDoorOpen(false); setGateOpen(false); setRustDoors({}); this.stage = start; this.enter(start);
  }

  // ——— состояние для клиентов ———
  state(): MsgQuest {
    return { stage: this.stage, flags: this.flags, hvat: this.hvat, wipe: this.wipe, ...(this.done ? { done: this.done } : {}),
      ...(this.stage > CH1_LAST ? { jobs: this.eco.jobs, ev: this.events.ev } : {}) };
  }
  sync() { setPrologueDoors(this.flags); this.room.broadcast('quest', this.state()); }
  stat(id: string) { let s = this.stats.get(id); if (!s) { s = { kills: 0, revives: 0, downs: 0 }; this.stats.set(id, s); } return s; }
  spawnPoint(slot: number): [number, number] { if (this.stage === S.alarm && this.flags.m00) return RANGE_SPAWN[slot % 4]; const c = CHECKPOINT[Math.min(this.stage, CHECKPOINT.length - 1)]; return c[slot % c.length]; }
  say(who: string, text: string) { this.room.fx.push({ k: 'say', who, text }); }
  /** Вошедший в середине главы (или после перезапуска) получает снаряжение своей комнаты, если оно уже должно у него быть */
  ensureKit(p: Player) {
    if (this.stage >= S.med && !p.inv.pistol10) { addItems(p.inv, ROOM_KIT); p.looted.add(ROOM_LOCKERS[p.slot % 4].id); } if (this.stage >= S.med && !p.inv.pulse3) p.inv.pulse3 = 1;
    // кассету Веры № 1 находят в серверной: в тире её ещё нет, после пролога (или без него) она есть у каждого
    const prologue = this.stage === S.alarm && !!this.flags.m00 && !this.flags.m00_tape;
    if (prologue) delete p.inv.tape1; else if (!p.inv.tape1) p.inv.tape1 = 1;
  }

  /** Для world.json: только то, что переживает перезапуск (враги и дверь — заново с начала стадии, как чекпоинт) */
  saveState() { return { stage: this.stage, flags: this.flags, hvat: this.hvat, wipe: this.wipe, done: !!this.done, jobs: this.eco.saveState(), base: this.room.base.save(), suits: this.room.power.save(), time: Math.round(this.room.worldTime * 10) / 10, day: this.room.worldDay, respawnAt: this.room.camp.respawnAt || undefined, askedQ: this.room.camp.askedQ.length ? [...this.room.camp.askedQ] : undefined, legends: this.room.legends.save(), vaults: this.room.vaults.save(), ...this.room.achievements.saveWorld() }; }
  restore(w: { stage: number; flags: Record<string, boolean>; hvat: string; wipe: number; done: boolean; jobs?: JobState[]; suits?: PowerSuit[]; base?: BaseSave; time?: number; day?: number; respawnAt?: string; askedQ?: number[]; legends?: LegendsSave; vaults?: any; achievements?: any; collections?: any }) {
    this.room.enemies = [];
    this.flags = { ...w.flags }; this.wipe = w.wipe | 0;
    if (typeof w.time === 'number' && Number.isFinite(w.time)) { this.room.worldTime = ((w.time % 1440) + 1440) % 1440; this.room.routine?.clockJumped(); }
    if (typeof w.day === 'number' && w.day >= 1) this.room.worldDay = Math.floor(w.day);
    if (typeof w.respawnAt === 'string') this.room.camp.respawnAt = w.respawnAt;
    if (Array.isArray(w.askedQ)) this.room.camp.askedQ = w.askedQ.filter(Number.isInteger);
    this.room.legends.restore(w.legends); this.room.power.restore(w.suits);
    if (w.vaults) this.room.vaults.restore(w.vaults);
    if (w.achievements || w.collections) this.room.achievements.restoreWorld(w.achievements, w.collections);
    this.room.base.restore(w.base); this.eco.restore(w.jobs); setGateOpen(fordGateOpen(this.stage, this.flags)); setRustDoors(this.flags);
    this.foesLost();   // враги не сохраняются: бой, начатый до перезапуска, начинается заново
    if (w.done) { this.stage = CH1_LAST; setDoorOpen(true); this.done = { seconds: 0, xp: 0, stats: [], pacifist: false }; return; }
    this.hvat = w.stage >= S.door && (w.hvat === 'surrender' || w.hvat === 'dead') ? w.hvat as Hvat : 'idle';
    this.setStage(Math.max(0, Math.min(STAGES.length - 1, w.stage | 0)));
    if (this.flags.lisa && this.stage >= S.path) { const [x, z] = this.spawnPoint(3); this.lisa = new Lisa(this.room, x, z); }
    if (this.flags.reactor && this.stage <= CH1_LAST) this.reactorAt = this.t + REACTOR_RETRY;   // после перезапуска сервера — запас аварийных стержней
  }
  /** Перегруз реактора: секунд до взрыва (undefined — реактор в норме) */
  reactorLeft(): number | undefined { return this.reactorAt && !this.done ? Math.max(0, this.reactorAt - this.t) : undefined; }

  setStage(n: number) {
    this.stage = n; this.stageT = 0;
    this.enter(n);
    if (n < STAGES.length) this.say('Цель', `${STAGES[n].title}: ${STAGES[n].goal}`);
    this.sync(); this.room.saveAll();
  }
  /** Что появляется в начале стадии (и при перезапуске с чекпоинта) */
  enter(n: number) {
    const r = this.room;
    if (n === S.alarm && this.flags.m00) this.prologue.enter();
    else if (n === S.alarm) {   // в техтоннеле — охрана с дубинками; у жителей ещё нет оружия, только пинок
      for (const [x, z] of [[92, 10], [97, 9.6], [100, 10.4]].slice(0, Math.max(2, Math.round(2 * r.scale()[1])))) r.spawnAt(ENEMIES.guardb, x, z);
    }
    if (n === S.rooms && this.flags.l2guards) this.spawnL2();
    if (n === S.hvat) this.spawnPost();
    if (n === S.rooms || n === S.med || n === S.path) this.spawnVacuum();
    if (n >= S.hvat && n <= S.exit) this.spawnTurrets(n);
    if (n === S.exit) { setDoorOpen(true); this.speakerLine = 0; this.speakerT = 1.5; }
    if (n > CH1_LAST) { this.reactorAt = 0; setDoorOpen(true); this.ch2.enter(n); }
  }
  /** Охрана на жилом уровне: появляется, когда кто-то забрал оружие из своей комнаты */
  spawnL2() { const r = this.room; for (const [x, z] of [[178, 0.6], [178, -0.6], [176.5, 0]].slice(0, Math.max(2, Math.round(2 * r.scale()[1])))) r.spawnAt(ENEMIES.guard, x, z); }

  /** Робот-уборщик РУ-3 «Пылесос» на жилом уровне (один на главу: сломан — не возвращается) */
  vacuum(): Enemy | undefined { return this.room.enemies.find(e => e.def.id === 'vacuum' && e.state !== ES.Dead); }
  spawnVacuum() {
    if (this.flags.vacuumGone || this.vacuum()) return;
    const e = this.room.spawnAt(ENEMIES.vacuum, 150, -0.6); e.strafe = 1;
    if (this.flags.vacuumAlly) { e.ally = true; e.owner = [...this.room.players.keys()][0] ?? ''; }
    if (this.flags.vacuumOff) e.off = true;
  }
  /** «Пылесос» заметил жителя (или его ударили): охрана идёт на жилой уровень раньше, чем вы взяли оружие */
  vacuumAlarm() {
    if (this.flags.vacuumAlarm) return;
    this.flags.vacuumAlarm = true; this.say('Пылесос', VACUUM_LINES.alarm);
    if (!this.flags.l2guards) { this.flags.l2guards = true; this.spawnL2(); }
    this.sync();
  }
  /** Две турели у гермодвери: молчат (как охрана), пока дверь не тронули; смотритель включает их вместе с первой волной; взломаны — за отряд */
  spawnTurrets(n: number) {
    const r = this.room, have = r.enemies.filter(e => e.def.id === 'turret' && e.state !== ES.Dead);
    if (!have.length && !this.flags.turretsGone) for (const [x, z] of TURRETS) {
      const e = r.spawnAt(ENEMIES.turret, x, z, { passive: n !== S.exit }); e.yaw = 0; have.push(e);
    }
    for (const e of have) {
      if (this.flags.turrets) { e.ally = true; e.passive = false; e.owner ||= [...r.players.keys()][0] ?? ''; }
      else if (n === S.exit) e.passive = false;
    }
  }
  activateTurrets() {
    const ts = this.room.enemies.filter(e => e.def.id === 'turret' && e.state !== ES.Dead && !e.ally && e.passive);
    if (!ts.length) return;
    for (const e of ts) e.passive = false;
    this.say('Смотритель', 'Турели у гермодвери — огонь по нарушителям!');
  }

  /** Хват и охрана у двери — пока не начался бой, стоят и следят. Реактор в разносе — половина поста на эвакуации */
  spawnPost() {
    const r = this.room, [, countK] = r.scale();
    r.spawnAt(ENEMIES.hvat, 0, -3.5, { passive: true });
    const spots: [number, number][] = [[-3, -5.5], [3, -5.5], [-7, -1.5], [7, -1.5], [-1.5, -8], [1.5, -8]];
    const n = this.flags.reactor ? Math.max(1, Math.round(2 * countK)) : Math.max(2, Math.round(4 * countK));
    for (let i = 0; i < n && i < spots.length; i++) r.spawnAt(ENEMIES.guard, spots[i][0], spots[i][1], { passive: true });
  }

  // ——— взаимодействия (удержание E) ———
  find(id: string) { return INTERACT.find(i => i.id === id); }
  canUse(p: Player, it: Interactable): string {
    if (!it.stages.includes(this.stage)) return it.id === 'vent' ? 'Сначала — к доктору Мирскому в медотсек' : 'сейчас не нужно';
    if (this.flags.m00 && this.stage === S.alarm && !it.id.startsWith('m00_')) return it.id === 'stairs3' ? 'Отбой: жилой уровень заперт до утра' : 'сейчас не нужно';
    if (it.gone && this.knows(it.gone)) return 'уже не нужно';
    if (it.id.startsWith('dig_')) { const why = this.salvage.why(it.id); if (why) return why; }
    if (it.needs && !this.knows(it.needs)) return ({ code: 'Сначала добудьте код в офисе смотрителя', unlocked: 'Сначала введите код на терминале двери', keycard: 'Нужна ключ-карта уровня 1 (у доктора)', cargo: 'Подъёмник обесточен: откройте три вентиля охлаждения в реакторном зале', z10_job: 'Грузовой лифт: только для персонала клиники', m11_947: 'Кодовый замок на четыре цифры. Код знает тот, кто смотрел на часы Шпиля' } as Record<string, string>)[it.needs] ?? 'Нельзя';
    if (it.id === 'post_door' && p.s.z < 11.3) return 'Заперто изнутри. В пост попадают снизу — грузовым подъёмником из реакторного зала';
    if (Math.hypot(p.s.x - it.x, p.s.z - it.z) > it.r + 1 && !(it.auto && Math.hypot(p.s.x - it.auto[0], p.s.z - it.auto[1]) < it.auto[2] + 1.5) || it.y !== undefined && Math.abs(p.s.y - floorAt(p.s.x, p.s.z) - it.y) > 2) return 'далеко';
    if (it.id === 'cargo3' && !this.flags.keycard) return 'Подъёмник просит ключ-карту уровня 1 — она у доктора Мирского в медотсеке';
    if (it.id === 'hvat' && this.hvat !== 'idle') return 'уже не до разговоров';
    if (it.npc && (this.talks.has(p.id) || [...this.talks.values()].some(d => d.npc === it.npc || d.npc === 'hvat' || it.npc === 'hvat' || this.hears(p, d)))) return 'уже разговаривают';   // мешает только разговор рядом или с тем же человеком
    if (it.id === 'vacuum') { const v = this.vacuum(); if (!v || v.ally || v.off) return 'сейчас не нужно'; }
    if (it.id === 'turret_term' && this.flags.turrets) return 'Турели уже работают на вас';
    if (it.id === 'reactor_term' && this.flags.reactor) return 'Реактор уже идёт в разнос — уходите!';
    if (it.id === 'event' && !this.events.ev) return 'сейчас не нужно';
    if (it.id.startsWith('leak') && this.flags.mayorDone) return 'Течь заварена';
    if (it.id.startsWith('pile') && this.room.base.pileBusy(it.id)) return 'Здесь уже всё разобрано — загляните позже';
    if (it.id === 'expo_rail_up' && !hasExpoPass(p.inv)) return 'Посадка на «Стрелу» по пропуску Выставки: нужен пропуск. Суточный продаёт сержант у будки КПП';
    return '';
  }
  /** Чем пользуется игрок: своим навыком (у терминалов и сейфов — руками, не «лучший рядом»); если не хватает — грубым способом */
  method(p: Player, it: Interactable): { hold: number; how: string; alarm?: boolean } | null {
    if (!it.skill) return { hold: it.hold, how: '' };
    const [sk, req] = it.skill, v = valueOf(p, sk);
    if (v >= req) return { hold: it.hold, how: `${sk} ${v}` };
    if (it.fallback) return { hold: it.fallback.hold, how: it.fallback.label, alarm: it.fallback.alarm };
    return null;
  }
  /** Клод делает простое дело руками по просьбе игрока. Возвращает причину отказа */
  klodUse(p: Player, id: string): string { const it = this.find(id); if (!it) return 'Тут нечего делать.'; const why = this.canUse(p, { ...it, r: 1e4 }); if (why) return `Не выйдет: ${why}.`; if (it.id.startsWith('rustdoor_')) { this.ch2.door(p, it.id.slice(9)); return ''; } this.complete(p, it, ''); return ''; }
  startUse(p: Player, id: string) {
    const it = this.find(id); if (!it || p.state !== PS.Ok || p.carrying || p.ride || this.room.garage.of(p.id)) return;
    const why = this.canUse(p, it);
    if (why) { if (why !== 'далеко') this.room.fx.push({ k: 'deny', id, text: why }); return; }
    // хаб (M5): торговцы, доска, верстак — окно у игрока; торгобот — тоже торговец
    if (it.id === 'builder') { p.client?.send('panel', { kind: 'stock', id: 'builder' }); return; }
    if (it.mirror) { p.client?.send('panel', { kind: 'mirror', id: it.id }); return; }
    if (it.id.startsWith('rustdoor_')) { this.ch2.door(p, it.id.slice(9)); return; }
    if (it.id.startsWith('fordgate_')) { this.ch2.gate(p, it.id); return; }
    // места пустоши: карманы, клетки, колодец; лавка поселения в розыске не обслуживает
    if (this.plateau.use(p, it)) return;
    if (this.towns.use(p, it)) return;
    if (it.id === 'event' && this.events.ev?.kind === 'convoy') { if (this.towns.convoyHere()) this.openDialog(p, 'convoy'); return; }
    if (it.shop || it.board || it.bench || (it.id === 'event' && this.events.ev?.kind === 'robot')) {
      const shop = it.shop ?? (it.id === 'event' ? 'robot' : '');
      p.client?.send('panel', { kind: shop ? 'shop' : it.board ? 'board' : 'bench', id: shop || it.id });
      if (shop) this.eco.sendShop(p, shop);
      return;
    }
    if (it.id === 'event' || it.id.startsWith('leak')) {
      const em = it.id === 'event' ? this.events.use(p) : this.ch2.method(p, it)!;
      if (typeof em === 'string') { this.room.fx.push({ k: 'deny', id: it.id, text: em }); return; }
      p.use = { id: it.id, t: 0, hold: em.hold, how: em.how }; return;
    }
    if (this.prologue.startUse(p, it)) return;
    const m = this.method(p, it);
    if (!m) { const [sk, req] = it.skill!; this.room.fx.push({ k: 'deny', id, text: `Нужно: ${sk} ${req} (у ${p.name} — ${valueOf(p, sk)}). Пусть попробует напарник` }); return; }
    if (it.npc) { this.openDialog(p, it.npc); return; }
    if (it.id === 'vent') { this.vent(p); return; }
    if (it.to && !it.hold) { this.travel(p, it); return; }
    if (it.hack && m.how) { this.openHack(p, it); return; }
    if (it.pick && m.how && !m.alarm) { this.openPick(p, it); return; }   // навыка хватает — мини-игра; иначе — грубый путь, если есть
    p.use = { id, t: 0, hold: m.hold, how: m.how };
    if (m.alarm && !this.alarm) { this.alarm = true; this.say('Тревога', 'Скрежет металла слышно на весь уровень — охрана идёт в офис!'); this.room.spawnWave(3, 'office'); }
  }
  updateUse(p: Player) {
    const u = p.use; if (!u) return;
    const it = this.find(u.id)!;
    if (p.state !== PS.Ok || this.canUse(p, it)) { p.use = null; return; }
    const st = spotOf(it).stand;   // сначала подходит к рабочему месту — и рычаг, и пульт
    u.here = !st || Math.hypot(p.s.x - st[0], p.s.z - st[1]) <= STAND || (u.walk = (u.walk ?? 0) + DT) >= 2;
    if (!u.here) return;
    if (it.lever) { if (this.room.players.size === 1) this.wedge = true; else this.door = Math.min(1, this.door + DT / DOOR_TIME); return; }
    if (this.prologue.holding(p, it)) return;
    if (u.how === 'boost') return;                    // подсаживает — стоит, пока держит E
    if (!this.ch2.holdOk(p, it)) return;               // течь: ждём, пока напарник возьмётся за вторую точку
    u.t += DT;
    if (u.t < u.hold) return;
    p.use = null;
    this.complete(p, it, u.how);
  }
  complete(p: Player, it: Interactable, how: string) {
    this.room.fx.push({ k: 'used', id: it.id, by: p.id, how });
    if (it.id.startsWith('m00_')) { this.prologue.complete(p, it.id); return; }
    if (it.id === 'event') { this.events.complete(p, how); return; }
    if (it.id.startsWith('dig_')) { this.salvage.complete(p, it.id); return; }
    if (it.id.startsWith('pile')) { this.room.base.pile(p, it.id); return; }
    if (this.towns.complete(p, it, how)) return;
    if (this.ch2.complete(p, it)) return;
    if (it.id === 'office_term' || it.id === 'office_safe') {
      if (this.flags.code) return;
      this.flags.code = true;
      this.say(p.name, it.id === 'office_term' ? 'Есть код: «Купол-67-Восход». Смотритель даже пароль не поменял.' : 'В сейфе — карточка с кодом двери и пачка Талонов Купола.');
      this.room.giveXp(40, it.id === 'office_term' ? 'Взлом терминала' : 'Сейф смотрителя');
      this.setStage(S.hvat);
    }
    if (it.id === 'door_term') { this.flags.unlocked = true; this.say('Терминал', 'КОД ПРИНЯТ. ГЕРМОДВЕРЬ: РУЧНОЙ ПРИВОД. ТРЕБУЕТСЯ УДЕРЖАНИЕ РЫЧАГА.'); this.sync(); }
    if (RIDES[it.id]) { this.travel(p, it); return; }
    if (it.id === 'turret_term') {
      this.flags.turrets = true;
      for (const e of this.room.enemies) if (e.def.id === 'turret' && e.state !== ES.Dead) { e.ally = true; e.passive = false; e.owner = p.id; e.target = ''; }
      this.say('Терминал', 'ПРОТОКОЛ «ДРУГ-ВРАГ» ПЕРЕЗАПИСАН. ЦЕЛИ ТУРЕЛЕЙ: СЛУЖБА ПОРЯДКА.');
      this.room.giveXp(40, 'Взлом турелей'); this.sync();
    }
    if (it.id === 'vacuum') {
      const v = this.vacuum(); if (!v) return;
      if (how === this.find('vacuum')!.fallback!.label) { v.off = true; this.flags.vacuumOff = true; this.say('Пылесос', VACUUM_LINES.off); }
      else { v.ally = true; v.owner = p.id; this.flags.vacuumAlly = true; this.say('Пылесос', VACUUM_LINES.hacked); this.room.giveXp(25, 'Взлом робота'); }
      this.sync();
    }
    if (it.id === 'post_door') { this.flags.post_open = true; this.say(p.name, 'Засов снят. Теперь пост открыт и из атриума.'); this.room.giveXp(20, 'Пост охраны открыт'); this.sync(); }
    if (it.id === 'fire') { this.flags.fireOut = true; this.say(p.name, 'Потушено. Дым уходит — можно дышать.'); this.room.giveXp(15, 'Пожар в серверной'); this.sync(); }
    if (it.id === 'guardian_log') {
      this.flags.log = true; this.room.giveXp(30, 'Журнал «Опекуна»');
      this.say('Опекун', 'ЗАПИСЬ 25 550. СНАРУЖИ: ВОЗДУХ — НОРМА. ФОН — НОРМА. ПРИКАЗ СМОТРИТЕЛЯ: ЖИТЕЛЯМ НЕ СООБЩАТЬ.');
      this.say(p.name, 'Наверху можно жить. И давно. А нам врали — каждый день.'); this.sync();
    }
    if (it.id.startsWith('valve_')) {
      this.flags[it.id] = true; const n = ['valve_w', 'valve_s', 'valve_e'].filter(v => this.flags[v]).length;
      if (n < 3) this.say('Реакторная', `Контур ${n} из 3 открыт. Давление растёт.`);
      else { this.flags.cargo = true; this.say('Реакторная', 'Турбины на рабочем ходу. ГРУЗОВОЙ ПОДЪЁМНИК: ПИТАНИЕ ЕСТЬ.'); this.room.giveXp(40, 'Питание подъёмника'); }
      this.sync();
    }
    if (it.id === 'reactor_term') {
      this.flags.reactor = this.flags.cargo = true; this.reactorAt = this.t + REACTOR_TIME;
      this.say('Громкоговоритель', 'ВНИМАНИЕ! Перегрузка реактора! Персоналу — эвакуация на уровень 1, охране — обеспечить порядок в коридорах!');
      this.say(p.name, 'Пять минут до взрыва. Грузовой подъёмник за реактором — бегом!');
      this.room.giveXp(40, 'Перегрузка реактора'); this.sync();
    }
  }

  // ——— переходы между уровнями ———
  teleport(p: Player, [x, z]: [number, number], up = 0) {
    p.s = { ...p.s, x, z, y: floorAt(x, z) + up, vx: 0, vy: 0, vz: 0, ground: true }; p.use = null;
    const d = p.carrying ? this.room.carried(p) : null; if (d) d.s = { ...d.s, x, z };
  }
  /** Начать переход: сцена на rides.ts, уровень меняется посередине */
  travel(p: Player, it: Interactable) {
    if (p.ride) return;
    // кабина лифта: напарник у дверей едет вместе, оба стоят рядом и видят одну поездку
    const mate = RIDES[it.id]?.cab ? [...this.room.players.values()].find(q => q !== p && q.state === PS.Ok && !q.ride && !q.carrying && !q.carriedBy && Math.hypot(q.s.x - it.x, q.s.z - it.z) < 2.4) : undefined;
    const go = (q: Player, off: number) => { q.ride = { id: it.id, t: 0, done: false, ...(off ? { off } : {}) }; q.use = null; q.swing = null; q.s = { ...q.s, vx: 0, vz: 0 }; this.room.fx.push({ k: 'ride', by: q.id, id: it.id, ...(off ? { o: off } : {}) }); };
    go(p, mate ? -CAB_PAIR : 0); if (mate) go(mate, CAB_PAIR);
  }
  /** Смена у реактора: появляется один раз, когда кто-то впервые входит в зал */
  reactorCrew() {
    if (this.flags.hall3 || this.stage > CH1_LAST) return;
    const p = [...this.room.players.values()].find(p => p.state === PS.Ok && !p.ride && levelAt(p.s.x) === 3 && p.s.z > 17.8); if (!p) return;
    this.flags.hall3 = true; const armed = p.inv.pistol10 > 0, n = Math.max(2, Math.round(2 * this.room.scale()[1]));   // пока у отряда нет оружия — с дубинками
    for (const [x, z] of ([[91, 36.5], [99, 34.5], [86.5, 29.5], [103, 37]] as [number, number][]).slice(0, n + (armed ? 1 : 0))) this.room.spawnAt(armed && x !== 99 ? ENEMIES.guard : ENEMIES.guardb, x, z);
    this.say('Инженер', 'Посторонние в реакторном! Не стрелять в бассейн!'); this.sync();
  }
  updateRide(p: Player) {
    const r = p.ride; if (!r) return;
    if (p.state !== PS.Ok) { p.ride = null; return; }   // ранили на ступенях — сцена прервана, герой там, где стоит
    r.t += DT; const R = RIDES[r.id];
    if (!r.done && r.t >= R.in) { r.done = true; this.arrive(p, this.find(r.id)!); }
    if (r.t >= R.in + R.out) p.ride = null;
  }
  arrive(p: Player, it: Interactable) {
    const end = RIDES[it.id]?.to.at(-1)?.[1] ?? 0, off = p.ride?.off ?? 0; this.teleport(p, off ? [it.to![0] + off, it.to![1]] : it.to!, end > 5 || RIDES[it.id]?.open && end > 1 ? end - floorAt(...it.to!) : 0);   // на мачту — на высоту площадки
    this.plateau.arrive(p, it);
    if (it.id === 'lift2') {
      this.flags.path = true;
      if (!this.flags.liftAlarm && !this.flags.reactor) {   // на лифт срабатывает допуск: охрана атриума встречает у коридора (при эвакуации ей не до вас)
        this.flags.liftAlarm = true; this.say('Громкоговоритель', 'Лифт на уровень 1 без допуска! Охрана — к южному коридору!');
        for (const [x, z] of [[-3, 7], [3, 7]]) this.room.spawnAt(ENEMIES.guard, x, z);
      }
      if (this.stage === S.path) this.setStage(S.code);
    }
    if (it.id === 'vent') {
      if (!this.flags.ladder) { this.flags.ladder = true; this.flags.path = true; this.say(p.name, 'Я наверху! Сбрасываю лестницу — лезьте.'); this.room.giveXp(30, 'Путь через вентиляцию'); }
      if (this.stage === S.path) this.setStage(S.code); else this.sync();
    }
    if (it.id === 'cargo3') {
      if (!this.flags.path) { this.flags.path = true; this.say(p.name, this.flags.reactor ? 'Пост охраны пуст — все на эвакуации. Отлично.' : 'Грузовой выход прямо в посту охраны. Нас здесь не ждали.'); this.room.giveXp(30, 'Путь через реактор'); }
      if (this.stage === S.path) this.setStage(S.code); else this.sync();
    }
  }
  /** Вентиляция: один подсаживает (держит E), второй лезет; первый пролезший сбрасывает лестницу. Соло — подставить ящик (3 с) */
  vent(p: Player) {
    const it = this.find('vent')!;
    if (this.flags.ladder) { this.travel(p, it); return; }
    if (this.room.players.size === 1) { p.use = { id: 'vent', t: 0, hold: 3, how: 'Подставить ящик и залезть' }; return; }
    const booster = [...this.room.players.values()].find(o => o !== p && o.use?.id === 'vent' && o.use.how === 'boost');
    if (booster) { this.travel(p, it); booster.use = null; return; }
    p.use = { id: 'vent', t: 0, hold: 0, how: 'boost' };
    this.room.fx.push({ k: 'deny', id: 'vent', text: `${p.name} подсаживает — напарнику: E у вентиляции` });
  }
  /** Свой шкафчик в комнате жилого уровня: пистолет, патроны, стимулятор. Чужой — «это не ваша комната» */
  roomLocker(p: Player, id: string): boolean {
    const b = ROOM_PIPS.find(b => b.id === id);
    if (b) {
      if (Math.hypot(p.s.x - b.x, p.s.z - b.z) > 2.2 || p.inv.pulse3) return true;
      if (b.slot !== p.slot % 4) { this.room.fx.push({ k: 'deny', id, text: 'Это браслет напарника — он настроен на чужой пульс. Ваш — в вашей комнате' }); return true; }
      this.room.give(p, { pulse3: 1 }, 'стол'); this.room.sendRoster(); return true;
    }
    return false;
  }
  /** Первый открытый шкафчик — охрана выходит на жилой уровень */
  lockerOpened() {
    if (!this.flags.l2guards) { this.flags.l2guards = true; this.say('Громкоговоритель', 'Охрана — на жилой уровень! Заражённые вооружены!'); this.spawnL2(); this.sync(); }
  }

  // ——— «Подбор слова» ———
  openHack(p: Player, it: Interactable) {
    if (this.t < this.hackLockUntil) { this.room.fx.push({ k: 'deny', id: it.id, text: `Терминал заблокирован: ${Math.ceil(this.hackLockUntil - this.t)} с` }); return; }
    if (this.hack?.open) { if (this.hack.hacker !== p.id) this.room.fx.push({ k: 'deny', id: it.id, text: 'Терминал уже взламывает напарник — подсказывайте!' }); return; }
    const pz = makePuzzle(it.skill![1]);
    const duds = pz.words.filter(w => w !== pz.password).sort(() => Math.random() - 0.5).slice(0, hackDuds(valueOf(p, it.skill![0]), it.skill![1]));
    this.hack = { open: true, id: it.id, hacker: p.id, words: pz.words, removed: duds, log: [], tries: HACK_TRIES, len: pz.len, seed: Math.floor(Math.random() * 1e6), password: pz.password };
    this.sendHack();
  }
  sendHack() { const h = this.hack; const { password, ...pub } = h ?? ({} as any); this.room.broadcast('hack', h ? { ...pub, open: h.open } : { open: false }); }
  closeHack() { if (this.hack) { this.hack.open = false; this.sendHack(); this.hack = null; } }
  guess(p: Player, w: string) {
    const h = this.hack; if (!h?.open || h.hacker !== p.id || !h.words.includes(w) || h.removed.includes(w) || h.log.some(l => l.w === w)) return;
    if (w === h.password) {
      h.log.push({ w, like: h.len }); this.sendHack(); this.closeHack();
      this.complete(p, this.find(h.id)!, `Наука ${valueOf(p, 'Наука')}`);
      return;
    }
    h.tries--; h.log.push({ w, like: likeness(w, h.password) });
    if (h.tries <= 0) { this.hackLockUntil = this.t + HACK_LOCKOUT; this.room.fx.push({ k: 'deny', id: h.id, text: `ТЕРМИНАЛ ЗАБЛОКИРОВАН на ${HACK_LOCKOUT} с` }); this.closeHack(); return; }
    this.sendHack();
  }

  // ——— «Отмычка» ———
  openPick(p: Player, it: Interactable) {
    if (this.pick) { if (this.pick.picker !== p.id) this.room.fx.push({ k: 'deny', id: it.id, text: 'Сейф уже вскрывает напарник' }); return; }
    if (!(p.inv.pins > 0)) { this.room.fx.push({ k: 'deny', id: it.id, text: 'Нет шпилек — поищите в шкафчиках охраны' }); return; }
    this.pick = { id: it.id, picker: p.id, sweet: Math.round(Math.random() * 160 - 80) };
    p.client?.send('pick', { open: true, id: it.id, picker: p.id, sweet: this.pick.sweet, zone: pickZone(valueOf(p, it.skill![0]), it.skill![1]), pins: p.inv.pins });
    this.room.broadcast('pick', { open: true, id: it.id, picker: p.id }, { except: p.client ?? undefined } as any);
  }
  /** Итог от клиента: сломал шпильку / открыл / бросил. Мини-игра локальная (LAN-кооп) — сервер проверяет, что вскрывает тот же игрок рядом */
  pickResult(p: Player, r: string) {
    const k = this.pick; if (!k || k.picker !== p.id) return;
    const it = this.find(k.id)!;
    if (r === 'break') { this.room.take(p, 'pins', 1); if (!(p.inv.pins > 0)) { this.closePick(); this.room.fx.push({ k: 'deny', id: it.id, text: 'Шпильки кончились' }); } else p.client?.send('pick', { open: true, id: it.id, picker: p.id, sweet: k.sweet, zone: pickZone(valueOf(p, it.skill![0]), it.skill![1]), pins: p.inv.pins }); return; }
    if (r === 'ok' && Math.hypot(p.s.x - it.x, p.s.z - it.z) < it.r + 1.2) { this.closePick(); this.complete(p, it, `Взлом ${valueOf(p, 'Взлом')}`); return; }
    this.closePick();
  }
  closePick() { if (this.pick) { this.room.broadcast('pick', { open: false, id: this.pick.id, picker: '' }); this.pick = null; } }

  // ——— диалоги (Хват, доктор Мирский) ———
  /** С чего сейчас начнётся разговор */
  nodeFor(npc: string) { return this.towns.startNode(npc) ?? (DLG_STARTS[npc] ? this.ch2.startNode(npc) : 'start'); }
  openDialog(p: Player, npc: string) {
    if (npc === 'hvat') {
      this.hvat = 'talk';
      // реплика Лизы — только если она с вами, на ногах и рядом с Хватом
      const l = this.lisa, at = this.npcPos('hvat');
      this.flags.lisaNear = !!(l?.ok() && at && Math.hypot(l.s.x - at[0], l.s.z - at[1]) <= HVAT_TALK_RADIUS);
    }
    const node = this.nodeFor(npc);
    const whoLabel = DWELLERS.find(d => d.id === npc)?.name ?? NPCS.find(n => n.id === npc)?.name ?? npc;
    this.room.legends.reactFor(npc, whoLabel);
    this.room.legends.l01.onTalk(p);
    this.dlg = { npc, node, speaker: p.id, endAt: DIALOGS[npc][node].end ? this.t + DLG_WAIT : 0 };   // последняя реплика: закрывает сам игрок («До свидания»)
    this.heard(); this.sendDlg(); this.sync();
  }
  /** Где стоит собеседник: «лучший из вас рядом» — в радиусе 10 м от него */
  npcPos(npc: string): [number, number] | null {
    if (npc === 'zh_director' && hallAt(this.room.players.get(this.dlg?.speaker ?? '')?.s.x ?? 0)?.id === 'sun') return M11_AT.dir;   // переговорная машинного зала
    if (npc === 'hvat') { const e = this.room.enemies.find(e => e.def.id === 'hvat'); return e ? [e.x, e.z] : null; }
    if (npc === 'convoy') return this.towns.convoyPos();
    const dw = DWELLERS.find(d => d.id === npc); if (dw) { const at = dwellerPosAt(dw, this.room.worldTime); return [at.x, at.z]; }   // житель с распорядком — там, где он сейчас
    const n = NPCS.find(n => n.id === npc) ?? INTERACT.find(i => i.npc === npc); return n ? [n.x, n.z] : null;   // «стража у ворот» — точка, а не один человек
  }
  checks(): DlgCheck[] {
    const d = this.dlg!, node = DIALOGS[d.npc][d.node], at = this.npcPos(d.npc);
    return (node.options ?? []).flatMap((o, i) => {
      if (!o.check) return [];
      let best: Player | null = null, bv = -1;
      for (const p of this.room.players.values()) {
        if (p.state !== PS.Ok || (at && Math.hypot(p.s.x - at[0], p.s.z - at[1]) > HVAT_TALK_RADIUS)) continue;
        const v = valueOf(p, o.check.skill); if (v > bv) { bv = v; best = p; }
      }
      return [{ i, who: best?.name ?? '—', value: Math.max(0, bv), ok: bv >= o.check.req }];
    });
  }
  /** Слышит ли игрок чужой разговор: стоит рядом с говорящим (сцену с Хватом слышат все) */
  private hears(p: Player, d: Dlg) { const sp = this.room.players.get(d.speaker); return d.npc === 'hvat' || !!sp && Math.hypot(sp.s.x - p.s.x, sp.s.z - p.s.z) < TALK_HEAR; }
  private talkFor(p: Player) { return this.talks.get(p.id) ?? [...this.talks.values()].find(d => this.hears(p, d)) ?? null; }
  /** Каждому — свой разговор или тот, что идёт рядом; кто далеко, тому чужие реплики экран не закрывают */
  sendDlg(changed = true) {
    const was = this.cur;
    for (const p of this.room.players.values()) {
      const d = this.talkFor(p), key = d?.speaker ?? ''; if (!changed && this.heardBy.get(p.id) === key) continue; this.heardBy.set(p.id, key);
      if (d) this.cur = d.speaker;
      p.client?.send('dlg', d ? { npc: d.npc, node: d.node, speaker: d.speaker, checks: this.checks(), ...(d.npc === 'leonya' ? { text: this.towns.volna.textOf(d.node) } : {}), ...(d.result ? { result: d.result } : {}) } : { node: null, speaker: '', checks: [] });
    }
    this.cur = was;
  }
  choose(p: Player, i: number) {
    const d = this.talks.get(p.id); if (!d) return; this.cur = p.id;
    if (d.endAt) { if (i === 0 || i === -1) this.endDialog(); return; }   // «До свидания»: итог разговора наступает сейчас
    if (i === -1) { if (d.npc !== 'hvat') this.dropDialog(); return; }       // Esc посреди разговора — уйти без последствий
    const tree = DIALOGS[d.npc], o = tree[d.node].options?.[i]; if (!o) return;
    if (!optionOpen(o, this.knows)) return;
    let next = o.ok, ok = true, who = p.name;
    if (o.pay && !this.ch2.pay(p, o.pay)) {   // не хватает крышек: у стражи — своя реплика, у остальных — подсказка
      if (!tree.broke) { this.room.fx.push({ k: 'deny', id: 'dlg', text: `Нужно ${o.pay} крышек` }); return; }
      d.node = 'broke'; d.result = { i, ok: false, who }; this.sendDlg(); return;
    }
    if (o.check) { const c = this.checks().find(c => c.i === i)!; ok = c.ok; who = c.who; next = ok ? o.ok : (o.fail ?? o.ok); }
    d.node = next; d.result = { i, ok, who };
    if (tree[next].end) d.endAt = this.t + DLG_WAIT;
    this.heard(); this.sendDlg();
  }
  /** Знает ли отряд: флаг миссии или легенд */
  knows = (f: string) => !!this.flags[f] || !!this.room.legends.get(f);
  /** Услышали реплику с важным — запомнить, чтобы об этом можно было спрашивать других */
  private heard() { const d = this.dlg!, k = DIALOGS[d.npc][d.node].mark; if (k && !this.flags[k]) { this.flags[k] = true; this.sync(); } }
  /** Собеседник ушёл сам: оборвать разговор с ним, чей бы он ни был */
  dropTalk(npc: string) { for (const d of [...this.talks.values()]) if (d.npc === npc) { this.cur = d.speaker; this.dropDialog(); } }
  dropDialog() { this.dlg = null; this.sendDlg(); this.sync(); }
  endDialog() {
    const d = this.dlg!, end = DIALOGS[d.npc][d.node].end!;
    this.dlg = null; this.sendDlg();
    const r = this.room;
    if (PLACE_DIALOGS[d.npc]) { this.towns.endDialog(d.npc, end, r.players.get(d.speaker)); return; }
    if (DIALOGS2[d.npc]) { this.ch2.endDialog(d.npc, d.node, end, r.players.get(d.speaker)); return; }
    if (end === 'lisa' || end === 'nolisa') {   // доктор: стимуляторы каждому, ключ-карта, выбор про Лизу
      this.flags.keycard = true; if (end === 'lisa') { this.flags.lisa = true; const n = NPCS.find(n => n.id === 'lisa_med')!; this.lisa = new Lisa(r, n.x, n.z); }
      r.reward({ stim: 2, card77: 1 }, 'Доктор Мирский');
      this.setStage(S.path); return;
    }
    if (end === 'surrender') {
      this.hvat = 'surrender';
      for (const e of r.enemies) if (e.passive && !e.def.robot) { e.leaving = true; }
      r.giveXp(75, 'Убеждение');
      this.setStage(S.door);
    } else if (end === 'duel') {
      this.hvat = 'duel';
      for (const e of r.enemies) if (e.passive && !e.def.robot) { if (e.def.id === 'hvat') e.passive = false; else e.leaving = true; }
      this.sync();
    } else this.startFight();
  }
  startFight() {
    if (this.hvat === 'fight' || this.hvat === 'dead' || this.hvat === 'surrender') return;
    this.hvat = 'fight'; this.talks.clear(); this.sendDlg();
    for (const e of this.room.enemies) e.passive = false;
    this.sync();
  }
  /** Враг ранен: если стреляли в стоящую охрану — бой начался */
  onEnemyHurt(e: Enemy) {
    if (this.stage > CH1_LAST) this.towns.onEnemyHurt(e);
    if (e.passive && !e.leaving && this.stage === S.hvat) this.startFight();
    if (e.def.id === 'vacuum') this.vacuumAlarm();
    if (e.def.id === 'turret' && e.passive && this.stage !== S.hvat) this.activateTurrets();   // стреляли по спящей турели — проснулись обе
  }
  onEnemyKilled(e: Enemy, by: string) {
    if (e.def.civil && this.flags.m00) return;
    this.stat(by).kills++;
    this.ch2.onEnemyKilled(e); this.eco.onEnemyKilled(e); this.events.onEnemyKilled(e); this.wild.onEnemyKilled(e); this.folk.killed(e); this.towns.onEnemyKilled(e);
    if (e.def.id === 'vacuum') this.flags.vacuumGone = true;
    this.room.routine.onEnemyKilled(e);
    if (e.def.id === 'turret' && !this.room.enemies.some(o => o.def.id === 'turret' && o.state !== ES.Dead)) this.flags.turretsGone = true;
    if (e.def.id === 'hvat' && this.stage === S.hvat) { this.hvat = 'dead'; this.say('Офицер Хват', 'Смотритель… соврал… и мне…'); this.setStage(S.door); }
  }

  // ——— каждый тик ———
  private townsT = 0;
  update() {
    const r = this.room;
    this.t += DT; this.stageT += DT;
    if (this.done) return;
    for (const p of r.players.values()) { this.updateRide(p); this.updateUse(p); }
    this.plateau.update();
    if ((this.townsT += DT) > 1) { this.townsT = 0; noteTowns(r); }
    if (this.stage > CH1_LAST) { this.ch2.update(); this.eco.update(); this.events.update(); this.salvage.update(); this.folk.update(); this.wild.update(); this.towns.update(); }
    this.lisa?.update(DT);
    // «Пылесос» ездит — точка взаимодействия едет с ним
    const v = this.vacuum(); if (v) { const it = this.find('vacuum')!; it.x = v.x; it.z = v.z; }
    // реактор: не успели уйти — взрыв, отряд с начала этапа, аварийные стержни дают ещё время
    if (this.reactorAt && this.t >= this.reactorAt) {
      this.reactorAt = this.t + REACTOR_RETRY;
      this.say('Реактор', 'КРИТИЧЕСКИЙ ВЫБРОС! …Сработали аварийные стержни — до следующего выброса две минуты.');
      this.resetStage(); return;
    }
    // взламывающий отошёл или упал — сеанс закрывается
    if (this.hack?.open) { const hp = r.players.get(this.hack.hacker), it = this.find(this.hack.id)!; if (!hp || hp.state !== PS.Ok || Math.hypot(hp.s.x - it.x, hp.s.z - it.z) > it.r + 1.2) this.closeHack(); }
    if (this.pick) { const pp = r.players.get(this.pick.picker), it = this.find(this.pick.id)!; if (!pp || pp.state !== PS.Ok || Math.hypot(pp.s.x - it.x, pp.s.z - it.z) > it.r + 1.2) this.closePick(); }
    for (const id of [...this.talks.keys()]) { if (!this.talks.has(id)) continue; this.cur = id;
    if (this.dlg?.endAt && this.t >= this.dlg.endAt) this.endDialog();
    // говорящий ушёл, упал или вышел — разговор прерван: иначе он висел бы вечно и никто в отряде не смог бы начать новый
    else if (this.dlg && this.dlg.npc !== 'hvat') {
      const sp = r.players.get(this.dlg.speaker), at = this.npcPos(this.dlg.npc);
      if (!sp || sp.state !== PS.Ok || (at && Math.hypot(sp.s.x - at[0], sp.s.z - at[1]) > TALK_LEAVE)) this.dlg.endAt ? this.endDialog() : this.dropDialog();   // последнюю реплику уже услышал — итог засчитан
    } }
    if (this.talks.size || this.heardBy.size) this.sendDlg(false);   // подошёл — слышит, отошёл — экран свободен
    this.reactorCrew();
    const alive = [...r.players.values()].filter(p => p.state === PS.Ok);
    if (this.stage === S.alarm && this.flags.m00) this.prologue.update();
    else if (this.stage === S.alarm) {
      // дым в серверной: через 40 с начинает жечь (2 ХП в секунду) — не задерживаться
      if (this.stageT > 40 && !this.flags.fireOut && (this.smokeT += DT) >= 1) { this.smokeT = 0; for (const p of alive) if (regionAt(p.s.x, p.s.z)?.id === 'server') r.hurt(p, 2, -1); }
      if (alive.length && alive.every(p => levelAt(p.s.x) === 2)) this.setStage(S.rooms);
    }
    if (this.stage === S.rooms && r.players.size && [...r.players.values()].every(p => p.inv.pistol10 > 0 && p.inv.pulse3 > 0)) this.setStage(S.med);
    // гермодверь: открывается, пока рычаг держат; без рычага — закрывается; волны охраны на порогах
    if (this.stage === S.door) {
      const held = this.wedge || [...r.players.values()].some(p => p.use?.id === 'lever');
      if (this.wedge) this.door = Math.min(1, this.door + DT / (DOOR_TIME * SOLO_DOOR_K));   // соло: рычаг на клине
      else if (!held) this.door = Math.max(0, this.door - DOOR_DECAY * DT);
      while (this.waves < DOOR_WAVES.length && this.door >= DOOR_WAVES[this.waves] && held) {
        if (!this.waves) this.activateTurrets();
        r.spawnWave(this.flags.reactor ? Math.ceil(WAVE_SIZE[this.waves] / 2) : WAVE_SIZE[this.waves], this.waves % 2 ? 'office' : 'post'); this.waves++;
        this.say('Громкоговоритель', ['Охрана — к гермодвери! Остановить их!', 'Вторая группа — через пост! Не дайте открыть!', 'Всем постам: дверь не открывать любой ценой!'][this.waves - 1]);
      }
      if (this.door >= 1) this.setStage(S.exit);
    }
    if (this.stage === S.exit) {
      this.speakerT -= DT;
      if (this.speakerT <= 0 && this.speakerLine < LOUDSPEAKER.length) { const [who, ...rest] = LOUDSPEAKER[this.speakerLine++].split(': '); this.say(who, rest.join(': ')); this.speakerT = 6; }
      const out = (s: { x: number; z: number }) => s.z < EXIT_Z && levelAt(s.x) === 1;
      if (alive.length && alive.every(p => out(p.s))) {
        // Лиза с отрядом — уходим только вместе с ней (на ногах или на плече)
        if (!this.lisa || out(this.lisa.s)) this.finish();
        else if (!this.exitWarned) { this.exitWarned = true; this.say('Лиза', this.lisa.state === PS.Ok ? 'Подождите меня!' : 'Я здесь… ранена. Не уходите без меня!'); this.room.fx.push({ k: 'deny', id: 'exit', text: 'Лиза осталась позади — без неё не уйдём' }); }
      }
    }
    // все лежат одновременно — перезапуск стадии с чекпоинта, без штрафа (пролог)
    const ps = [...r.players.values()];
    if (ps.length && ps.every(p => p.state !== PS.Ok)) {
      this.wipeT += DT;
      if (this.wipeT > 3) this.resetStage();
    } else this.wipeT = 0;
  }
  resetStage() {
    const r = this.room;
    this.wipe++; this.wipeT = 0; this.stageT = 0;
    r.enemies = []; r.nades = [];
    this.foesLost();
    for (const p of r.players.values()) r.respawn(p);
    if (this.stage === S.hvat) { this.hvat = 'idle'; this.talks.clear(); this.sendDlg(); }
    if (this.stage === S.door) { this.door = 0; this.waves = 0; this.wedge = false; }
    if (this.lisa) { const [x, z] = this.spawnPoint(3); this.lisa.reset(x, z); }
    for (const j of this.eco.jobs) if (j.state === 'active') j.state = 'open';   // враги заказов исчезли — заказ снова на доске
    if (this.events.ev) this.events.end();
    this.enter(this.stage);
    this.say('Чекпоинт', 'Отряд пал — пробуем ещё раз с начала этапа');
    this.sync();
  }
  /** Врагов убрали из мира не победой: отряд пал, все вышли из игры, сервер перезапустился.
   *  Каждое дело с боем возвращается к началу этого боя. «Врагов в списке нет» само по себе победой не считается нигде. */
  foesLost() {
    const r = this.room;
    r.base?.foesLost(); r.vaults?.foesLost(); this.towns.story.foesLost(); this.towns.m09.foesLost(); this.towns.m10.foesLost(); this.towns.m12.foesLost(); this.towns.h1.foesLost(); this.towns.h2.foesLost(); this.towns.h3.foesLost(); this.towns.h4.foesLost(); this.towns.derby.foesLost(); this.towns.m13.foesLost(); this.towns.m14.foesLost(); this.plateau.quests.foesLost();
    r.legends?.show?.foesLost(); r.legends?.mednogorsk?.foesLost();
  }
  finish() {
    const r = this.room;
    r.giveXp(MISSION_XP, 'Побег из Убежища 67');
    this.stage = CH1_LAST;
    const stats = [...r.players.values()].map(p => ({ id: p.id, name: p.name, ...this.stat(p.id) }));
    this.done = { seconds: Math.round(this.t), xp: MISSION_XP, pacifist: false, stats };
    r.achievements.onMissionComplete(stats.reduce((n, s) => n + s.downs, 0));
    this.sync(); r.saveAll();
  }
  restart() {
    const r = this.room;
    Object.assign(this, { stage: S.alarm, flags: {}, hvat: 'idle', door: 0, waves: 0, wipe: 0, wipeT: 0, alarm: false, t: 0, done: undefined, dlg: null, wedge: false, hackLockUntil: 0, lisa: null, exitWarned: false, reactorAt: 0 }); this.closeHack(); this.closePick();
    // мир — с начала: легенды, убежища и отложенные события. База, дома и счёт героев остаются: это их, а не мира
    const was = r.legends; r.legends = new Legends(r); r.legends.homes.restore(was.homes.save()); r.legends.show.heroStats = was.show.heroStats; r.legends.lastId = was.lastId; r.vaults = new VaultsController(r); r.vaults.restore({});
    this.stats.clear(); setDoorOpen(false); setGateOpen(false); setRustDoors({});
    this.eco = new Economy(this, r); this.salvage = new Salvage(this, r); this.events = new Events(this, r); this.wild = new Wildlife(r); this.towns = new Towns(this, r);
    r.enemies = []; r.nades = [];
    r.drops = []; r.sendDrops();
    for (const p of r.players.values()) { p.inv = chapterStartInv(p.profile.bg); this.ensureKit(p); p.looted.clear(); p.boxes = {}; p.weapon = ''; p.mags = {}; p.ammo = 0; r.respawn(p); r.sendInv(p); } r.sendRoster();
    this.sendDlg(); this.setStage(S.alarm);
  }
}

/** Значение навыка или характеристики игрока (в диалогах встречаются обе: «Красноречие 40», «СИЛ 7») */
export function valueOf(p: Player, key: string) {
  const base = (STAT_KEYS as readonly string[]).includes(key) ? p.profile.stats[key as StatKey] : skillValue(p.profile, key);
  return base + (key === 'Красноречие' && p.rested ? 5 : 0) + (key === 'Взрывчатка' && (p.inv.steady_hand ?? 0) > 0 ? 10 : 0);
}
export { ES };
