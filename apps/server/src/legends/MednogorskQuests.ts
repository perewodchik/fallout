// Серверный контроллер пакетов M6.5 П7–П12 (Медногорская линия: L02, L08, L09, L05, L07, L10).
// Реализует механики 3, 4 (пеленгация и тарелка «Око»), 13 (перфокарты Алтына), 14 (прикрытие на Колесе и порванный дневник),
// 8 и 9 (нормализация паролей и неуправляемый патруль «Витязь»), 11 и 12 (ремонт опор и рейс-оборона «Стрелы» + расписание),
// 15 (передача «Помнящие»: последствия; сама передача — Efir.ts).
import { ENEMIES, ES, ITEMS, SCHOOL, WHEEL, skillValue, type Inv } from '@db/shared';
import {
  ALTYN_MAX_REFLASHES, ALTYN_SLOTS,
  L09_COVER_CHECKS, L09_GATE_PASS, L09_GATE_POS, L09_PRISONERS_TOTAL,
  L10_ENDINGS,
  OKO_FREQ, OKO_INIT_AZ, OKO_INIT_EL, OKO_POS, OKO_REPLY_SHIFT_DAYS, OKO_TARGET_AZ, OKO_TARGET_EL,
  PUNCHCARDS, STRELA_PYLONS, STRELA_RUN_DURATION_S, SUSPICION_DELTA, SYCH_DIARY_PAGES,
  VITYAZ_ENCOUNTERS, VITYAZ_MAX_TRIES, VITYAZ_PASSWORDS, VITYAZ_PROOFS, VITYAZ_ROUTE,
  checkPassword, clampSuspicion, dfBearing, dfTriangulate, dishSignalQuality,
  evaluateAltynPersona, isDishDesynced, isDishLocked, punchcardById, strelaPosAt, strelaScheduleAt, wrapDeg,
  type AltynPersona, type DFReading, type L10Ending, type MsgMednogorsk,
  type OkoReplyKind, type PylonStage, type StrelaMural, type StrelaOwner, type StrelaRole, type VityazOutcome,
} from '../../../../packages/shared/src/legends/mednogorsk.ts';
import type { WorldRoom, Player, Enemy } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';
import { Efir, type EfirSave } from './Efir.ts';

export interface MednogorskSave {
  l02: {
    readings: DFReading[];
    bunkerOpen: boolean;
    az: number;
    el: number;
    locked: boolean;
    answered: boolean;
    replyKind?: OkoReplyKind;
    replyText?: string;
    signalStage: number;
  };
  l08: {
    ownedCards: Record<string, string[]>;
    slots: ({ cardId: string; ownerId: string; ownerName: string } | null)[];
    locked: boolean;
    reflashesUsed: number;
    persona: AltynPersona | null;
    quizDone: boolean;
  };
  l09: {
    active: boolean;
    hasDisguise: boolean;
    wearingMask: boolean;
    suspicion: number;
    blown: boolean;
    gateOpened: boolean;
    insiderId: string | null;
    spotterId: string | null;
    stashLooted: boolean;
    prisonersFreed: number;
    zhgutTalked: boolean;
    zhgutEscorted: boolean;
    fuelSabotaged: boolean;
    completed: boolean;
  };
  l05: {
    stage: 'idle' | 'challenge' | 'patrol' | 'izdelie' | 'done' | 'hostile';
    x: number;
    z: number;
    yaw: number;
    waypoint: number;
    triesLeft: number;
    passwordsSolved: number;
    cluesFound: string[];
    clearedEncounters: string[];
    failedEncounters: string[];
    innocentsKilled: number;
    proofsShown: string[];
    outcome: VityazOutcome | null;
  };
  l07: {
    pylons: Record<string, { stage: PylonStage; lift: number; levelOffset: number }>;
    depoRepaired: boolean;
    powerMode: 'sun2' | 'generators';
    running: boolean;
    owner: StrelaOwner | null;
    mural: StrelaMural | null;
  };
  l10: EfirSave;
}

/** Отзыв вслух, как его записал часовой */
const L05_WORD: Record<string, string> = { vp_1: 'Солнце', vp_2: 'Утро не ждёт' };
/** Где взять доказательства для «Витязя» */
const L05_PROOF_WHERE: Record<string, string> = {
  newspaper_2077: 'Газета найдётся в почтовых ящиках долины: разнесите довоенные письма Нюры.',
  ark_calendar: 'Календарь отдаст Бабка Зоя, когда спасёте холодильники Ковчега.',
  mirra_testimony: 'Сестра Мирра скажет своё слово, когда броня дойдёт до Изделия.',
};

export class MednogorskController {
  // — L02 «Око» —
  private l02Readings: DFReading[] = [];
  private l02BunkerOpen = false;
  private l02Az = OKO_INIT_AZ;
  private l02El = OKO_INIT_EL;
  private l02AzTurns = 0;
  private l02ElTurns = 0;
  private l02Locked = false;
  private l02DesyncWarn = false;
  private l02Answered = false;
  private l02ReplyKind?: OkoReplyKind;
  private l02ReplyText?: string;
  private l02SignalStage = 1;
  private l02OpenPanel: 'none' | 'df' | 'dish' = 'none';
  private dfSeed = 4177;

  // — L08 Алтын —
  private l08Open = false;
  private l08Owned = new Map<string, string[]>(); // playerId -> cardIds[]
  private l08Slots: ({ cardId: string; ownerId: string; ownerName: string } | null)[] = Array(ALTYN_SLOTS).fill(null);
  private l08Locked = false;
  private l08Reflashes = 0;
  private l08Persona: AltynPersona | null = null;
  private l08QuizIdx = -1;
  private l08QuizScore = 0;
  private l08QuizDone = false;
  /** Награда первого урока Алтына к опыту всей банды: учитель +5%, чудак +3% */
  get altynXpPct(): number { if (!this.l08QuizDone) return 0; return this.l08Persona === 'teacher' ? 5 : this.l08Persona === 'eccentric' ? 3 : 0; }

  // — L09 «Чужое лицо» —
  private l09Open = false;
  private l09Active = false;
  private l09HasDisguise = false;
  private l09WearingMask = false;
  private l09Suspicion = 0;
  private l09Blown = false;
  private l09GateOpened = false;
  private l09InsiderId: string | null = null;
  private l09SpotterId: string | null = null;
  private l09CheckIdx = -1;
  private l09StashLooted = false;
  private l09PrisonersFreed = 0;
  private l09ZhgutTalked = false;
  private l09ZhgutEscorted = false;
  private l09FuelSabotaged = false;
  private l09Completed = false;
  /** После ворот кто-то побывал внутри ограды: выход наружу закрывает задание */
  private l09WasIn = false;
  isL09Blown() { return this.l09Blown; }
  isL09Undercover() { return this.l09GateOpened && this.l09WearingMask && !this.l09Blown; }
  /** Что видит привратник Ржавый: маскировку, маску, пропущен ли уже, раскрыт ли */
  l09Gate() { return { disguise: this.l09HasDisguise, mask: this.l09WearingMask, opened: this.l09GateOpened, blown: this.l09Blown }; }
  /** Ржавый пропустил «Сыча» в ворота; doubt — с сомнением (перепутал кличку пса): подозрение с порога */
  l09PassGate(p: Player, doubt: number) {
    if (!this.l09HasDisguise || this.l09GateOpened || this.l09Blown) return;
    this.l09GateOpened = true; this.l09Active = true; this.l09InsiderId = p.id; this.leg.set('l09_inside', true);   // Жгут переходит с шоссе на «Колесо»
    this.say('Ржавый', doubt ? 'Иди. Но я за тобой пригляжу, Сыч.' : 'Проходи, Сыч. Король заждался дани с Заставы. Противогаз не снимай, пылища.');
    if (doubt) this.addSuspicion(doubt, 'Ржавый засомневался на воротах');
    this.sync(); this.room.saveAll();
  }
  /** Ржавый понял, что перед ним не Сыч */
  l09GateBlown() { if (!this.l09Blown) this.addSuspicion(100, 'Ржавый узнал чужака'); }

  // — L05 «Последний патруль» («Витязь» / Пост-14) —
  private l05Open = false;
  private l05Stage: 'idle' | 'challenge' | 'patrol' | 'izdelie' | 'done' | 'hostile' = 'idle';
  private l05X = VITYAZ_ROUTE[0][0];
  private l05Z = VITYAZ_ROUTE[0][1];
  private l05Yaw = 0;
  private l05Waypoint = 0;
  private l05TriesLeft = VITYAZ_MAX_TRIES;
  private l05PasswordsSolved = 0;
  private l05Clues = new Set<string>();
  private l05Cleared = new Set<string>();
  private l05Failed = new Set<string>();
  private l05Innocents = 0;
  private l05Proofs = new Set<string>();
  private l05Outcome: VityazOutcome | null = null;
  private l05EncounterWait = 0;

  // — L07 «Монорельс «Стрела»» —
  private l07Panel: 'none' | 'pylon' | 'ride' | 'schedule' = 'none';
  private l07ActivePylon: string | null = null;
  private l07Pylons: Record<string, { stage: PylonStage; lift: number; levelOffset: number; lifterId: string | null }> = {};
  private l07DepoRepaired = false;
  private l07PowerMode: 'sun2' | 'generators' = 'generators';
  private l07RideActive = false;
  private l07RideT = 0;
  private l07RideSpeed = 0.5;
  private l07RideTilt = 0;
  private l07WagonHp = 100;
  private l07Fire = 0;
  private l07Threats = 0;
  private l07EventAcc = 0;
  private l07Roles: Record<string, StrelaRole> = {};
  private l07Running = false;
  private l07Owner: StrelaOwner | null = null;
  private l07Mural: StrelaMural | null = null;
  private l07TrainX = STRELA_PYLONS[1].x;
  private l07TrainZ = STRELA_PYLONS[1].z;
  private l07TrainYaw = 0;

  // — L10 «Помнящие»: сама передача — в Efir.ts —
  private l10Open = false;
  readonly efir: Efir;

  private syncAcc = 0;

  constructor(private room: WorldRoom, private leg: Legends) {
    this.efir = new Efir(room, leg, () => this.sync(), e => this.l10FinishBroadcast(e));
    this.initPylons();
    // Отложенное изменение сигнала 91,7 МГц через 7 игровых дней после ответа с «Ока»
    leg.onEffect('oko_signal_shift', () => {
      if (this.l02SignalStage < 2) {
        this.l02SignalStage = 2;
        this.leg.set('oko_signal_stage', 2);
        this.room.mission?.say('Радио · 91,7 МГц', 'В повторяющемся сигнале «Ока» появился второй, чистый тон. Больше ничего не происходит…');
        this.sync();
      }
    });
  }

  private initPylons() {
    this.l07Pylons = {};
    for (const p of STRELA_PYLONS) {
      this.l07Pylons[p.id] = { stage: 'broken', lift: 0, levelOffset: 24, lifterId: null };
    }
  }

  /** Безопасная выдача предметов (работает и до слияния MEDNOGORSK_ITEMS в ITEMS) */
  private grant(p: Player, items: Inv, from: string) {
    const known: Inv = {};
    const extra: Inv = {};
    for (const [k, v] of Object.entries(items)) {
      if (v <= 0) continue;
      if (ITEMS[k]) known[k] = v;
      else extra[k] = v;
    }
    if (Object.keys(known).length) this.room.give(p, known, from);
    if (Object.keys(extra).length) {
      for (const [k, v] of Object.entries(extra)) p.inv[k] = (p.inv[k] ?? 0) + v;
      this.room.fx.push({ k: 'got', id: p.id, items: extra, from });
      this.room.sendInv(p);
    }
  }

  private grantAll(items: Inv, from: string) {
    for (const p of this.room.players.values()) this.grant(p, items, from);
  }

  private say(who: string, text: string) {
    this.room.mission?.say(who, text);
  }

  private deny(id: string, text: string) {
    this.room.fx.push({ k: 'deny', id, text });
  }

  private isSolo(): boolean {
    return this.room.players.size <= 1;
  }

  // ============================================================================
  // ВЗАИМОДЕЙСТВИЕ С ТОЧКАМИ В МИРЕ (MEDNOGORSK_INTERACT)
  // ============================================================================

  /** Кто сейчас смотрит в окно: само окно общее на мир, но показываем его только открывшему */
  private viewers: Record<string, Set<string>> = {};
  private openNow(): Record<string, boolean> {
    return { l02: this.l02OpenPanel !== 'none', l08: this.l08Open, l09: this.l09Open, l05: this.l05Open, l07: this.l07Panel !== 'none', l10: this.l10Open };
  }
  private sees(k: string, id: string): boolean { const v = this.viewers[k]; return !v || v.has(id); }
  /** Выполнить действие игрока и отметить, какие окна он открыл или закрыл */
  private watch(p: Player, what: string, f: () => boolean): boolean {
    const close = /^(l\d\d)_close$/.exec(what)?.[1];
    if (close) {
      const v = this.viewers[close]; v?.delete(p.id);
      for (const id of [...(v ?? [])]) if (!this.room.players.has(id)) v!.delete(id);
      if (v?.size) { this.sync(); return true; }   // окно ещё смотрит напарник
      const done = f(); delete this.viewers[close]; return done;
    }
    const was = this.openNow(), key = /^(l\d\d)/.exec(what)?.[1] ?? (what.startsWith('oko') ? 'l02' : what === 'altyn_bot' ? 'l08' : '');
    const mine = (k: string) => { (this.viewers[k] ??= new Set()).add(p.id); };
    if (key && was[key]) mine(key);
    const done = f(), now = this.openNow(); let again = false;
    for (const k of Object.keys(now)) if (now[k] && !was[k]) { this.viewers[k] = new Set([p.id]); again = true; }
    if (done && (again || (key && was[key]))) this.sync();
    return done;
  }

  interact(p: Player, id: string): boolean { return this.watch(p, id, () => this.interactNow(p, id)); }
  private interactNow(p: Player, id: string): boolean {
    // L02 «Око»
    if (id === 'oko_bunker') { this.l02OpenBunker(p, false); return true; }
    if (id === 'oko_console') { this.l02OpenPanel = 'dish'; this.sync(); return true; }
    if (id === 'oko_winch_az') { this.l02OpenPanel = 'dish'; this.l02TurnDish(p, 'az', 12); return true; }
    if (id === 'oko_winch_el') { this.l02OpenPanel = 'dish'; this.l02TurnDish(p, 'el', 8); return true; }

    // L08 Алтын и перфокарты
    if (id === 'altyn_bot') { this.l08Open = true; this.sync(); return true; }
    if (id === 'school_safe') { this.l08OpenDirectorSafe(p); return true; }
    if (id.startsWith('card_')) { this.l08PickupCard(p, id.slice(5)); return true; }

    // L09 «Чужое лицо»
    if (id === 'l09_sych') { this.l09LootSych(p); return true; }
    if (id === 'l09_overlook') { this.l09JoinOverlook(p); return true; }
    if (id === 'l09_gate') { this.l09Open = true; this.sync(); return true; }
    if (id === 'l09_stash') { this.l09LootStash(p); return true; }
    if (id === 'l09_cages') { this.l09FreePrisoner(p); return true; }
    if (id === 'l09_zhgut') { this.l09TalkZhgut(p); return true; }
    if (id === 'l09_fuel') { this.l09SabotageFuel(p); return true; }

    // L05 «Витязь»
    if (id === 'l05_vityaz') { this.l05Approach(p); return true; }
    if (id.startsWith('l05_clue_')) { this.l05PickupClue(p, id.slice(9)); return true; }

    // L07 «Стрела»
    if (id === 'l07_depo') {
      this.l07PowerMode = this.leg.get('izdelie_bomb') === 'sun' ? 'sun2' : 'generators';
      this.l07Panel = this.l07Running ? 'schedule' : 'ride';
      this.sync();
      return true;
    }
    if (id.startsWith('l07_pylon_')) {
      this.l07ActivePylon = id.slice(4);
      this.l07Panel = 'pylon';
      this.sync();
      return true;
    }

    // L10 «Помнящие»
    if (id === 'l10_console') { this.l10Open = true; this.sync(); return true; }

    return false;
  }

  // ============================================================================
  // СЕТЕВЫЕ КОМАНДЫ ОТ КЛИЕНТА (on)
  // ============================================================================

  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object' || typeof msg.do !== 'string') return false;
    return this.watch(p, msg.do, () => this.onNow(p, msg));
  }
  private onNow(p: Player, msg: any): boolean {
    const act: string = msg.do;

    // — L02 —
    if (act === 'l02_open_df') { this.l02OpenPanel = 'df'; this.sync(); return true; }
    if (act === 'l02_open_dish') { this.l02OpenPanel = 'dish'; this.sync(); return true; }
    if (act === 'l02_close') { this.l02OpenPanel = 'none'; this.sync(); return true; }
    if (act === 'l02_df_measure') { this.l02Measure(p); return true; }
    if (act === 'l02_df_clear') { this.l02Readings = []; this.sync(); return true; }
    if (act === 'l02_bunker_open') { this.l02OpenBunker(p, !!msg.blast); return true; }
    if (act === 'l02_dish_turn' && (msg.axis === 'az' || msg.axis === 'el')) {
      this.l02TurnDish(p, msg.axis, Number(msg.delta) || 0);
      return true;
    }
    if (act === 'l02_dish_set' && (msg.axis === 'az' || msg.axis === 'el') && Number.isFinite(msg.value)) {
      this.l02SetDish(msg.axis, Number(msg.value), msg.done === true);
      return true;
    }
    if (act === 'l02_reply' && (msg.kind === 'zotov_tape' || msg.kind === 'voices' || msg.kind === 'custom')) {
      this.l02SendReply(p, msg.kind, typeof msg.text === 'string' ? msg.text : '');
      return true;
    }

    // — L08 —
    if (act === 'l08_open') { this.l08Open = true; this.sync(); return true; }
    if (act === 'l08_close') { this.l08Open = false; this.sync(); return true; }
    if (act === 'l08_pickup' && typeof msg.cardId === 'string') { this.l08PickupCard(p, msg.cardId); return true; }
    if (act === 'l08_slot_set' && typeof msg.slot === 'number' && typeof msg.cardId === 'string') {
      this.l08SetSlot(p, msg.slot, msg.cardId); return true;
    }
    if (act === 'l08_slot_clear' && typeof msg.slot === 'number') { this.l08ClearSlot(p, msg.slot); return true; }
    if (act === 'l08_commit') { this.l08Commit(p); return true; }
    if (act === 'l08_reflash') { this.l08StartReflash(p); return true; }
    if (act === 'l08_quiz_answer' && typeof msg.choice === 'number') { this.l08AnswerQuiz(p, msg.choice); return true; }

    // — L09 —
    if (act === 'l09_open') { this.l09Open = true; this.sync(); return true; }
    if (act === 'l09_close') { this.l09Open = false; this.sync(); return true; }
    if (act === 'l09_loot_sych') { this.l09LootSych(p); return true; }
    if (act === 'l09_toggle_mask') { this.l09ToggleMask(p); return true; }
    if (act === 'l09_overlook') { this.l09JoinOverlook(p); return true; }
    if (act === 'l09_camp_action' && typeof msg.kind === 'string') { this.l09CampAction(p, msg.kind); return true; }
    if (act === 'l09_trigger_check') { this.l09TriggerCheck(); return true; }
    if (act === 'l09_answer_check' && typeof msg.choice === 'number') { this.l09AnswerCheck(p, msg.choice); return true; }
    if (act === 'l09_stash') { this.l09LootStash(p); return true; }
    if (act === 'l09_prisoner') { this.l09FreePrisoner(p); return true; }
    if (act === 'l09_zhgut') { this.l09TalkZhgut(p); return true; }
    if (act === 'l09_fuel') { this.l09SabotageFuel(p); return true; }
    if (act === 'l09_escape') { this.l09EscapeAsk(p); return true; }

    // — L05 —
    if (act === 'l05_open') { this.l05Open = true; this.sync(); return true; }
    if (act === 'l05_close') { this.l05Open = false; this.sync(); return true; }
    if (act === 'l05_approach') { this.l05Approach(p); return true; }
    if (act === 'l05_pass' && typeof msg.text === 'string') { this.l05SubmitPassword(p, msg.text); return true; }
    if (act === 'l05_clear_encounter' && typeof msg.id === 'string') { this.l05ClearEncounter(p, msg.id); return true; }
    if (act === 'l05_show_proof' && typeof msg.proofId === 'string') { this.l05ShowProof(p, msg.proofId); return true; }
    if (act === 'l05_decide' && typeof msg.outcome === 'string') { this.l05Decide(p, msg.outcome as VityazOutcome); return true; }

    // — L07 —
    if (act === 'l07_open' && typeof msg.mode === 'string') {
      if (msg.mode === 'pylon' && typeof msg.pylonId === 'string') this.l07ActivePylon = msg.pylonId;
      this.l07Panel = msg.mode as 'none' | 'pylon' | 'ride' | 'schedule';
      this.sync();
      return true;
    }
    if (act === 'l07_close') { this.l07Panel = 'none'; this.sync(); return true; }
    if (act === 'l07_repair_depo') { this.l07RepairDepo(p); return true; }
    if (act === 'l07_pylon_jack' && typeof msg.pylonId === 'string') { this.l07PylonJack(p, msg.pylonId); return true; }
    if (act === 'l07_pylon_level' && typeof msg.pylonId === 'string') { this.l07PylonLevel(p, msg.pylonId, Number(msg.delta) || 0); return true; }
    if (act === 'l07_pylon_weld' && typeof msg.pylonId === 'string') { this.l07PylonWeld(p, msg.pylonId); return true; }
    if (act === 'l07_start_ride') { this.l07StartRide(p); return true; }
    if (act === 'l07_role' && (msg.role === 'driver' || msg.role === 'gunner' || msg.role === 'firefighter')) {
      this.l07Roles[p.id] = msg.role; this.sync(); return true;
    }
    if (act === 'l07_speed' && typeof msg.speed === 'number') {
      this.l07RideSpeed = Math.max(0.1, Math.min(1, msg.speed)); this.sync(); return true;
    }
    if (act === 'l07_extinguish') { this.l07Extinguish(p); return true; }
    if (act === 'l07_shoot_threat') { this.l07ShootThreat(p); return true; }
    if (act === 'l07_choose_owner' && (msg.owner === 'scavengers' || msg.owner === 'izdelie' || msg.owner === 'syndicate')) {
      this.l07ChooseOwner(p, msg.owner); return true;
    }
    if (act === 'l07_paint_mural' && (msg.mural === 'yolka' || msg.mural === 'mirra' || msg.mural === 'king' || msg.mural === 'gang')) {
      this.l07PaintMural(p, msg.mural); return true;
    }
    if (act === 'l07_travel' && (msg.station === 'brod' || msg.station === 'izdelie' || msg.station === 'gora')) {
      this.l07FastTravel(p, msg.station); return true;
    }

    // — L10 —
    if (act === 'l10_open') { this.l10Open = true; this.sync(); return true; }
    if (act === 'l10_close') { this.l10Open = false; this.sync(); return true; }
    const no = (why: string) => { if (why) this.deny('l10_console', why); return true; };
    if (act === 'l10_slot' && typeof msg.slot === 'number') return no(this.efir.setSlot(msg.slot, typeof msg.tapeId === 'string' ? msg.tapeId : null));
    if (act === 'l10_start') { const why = this.efir.start(); if (!why) { this.l10Open = false; this.sync(); } return no(why); }
    if (act === 'l10_finale' && (msg.finale === 'zotov' || msg.finale === 'own_word' || msg.finale === 'silence')) {
      const why = this.efir.finish(p, msg.finale, typeof msg.speech === 'string' ? msg.speech : ''); if (!why) { this.l10Open = false; this.sync(); } return no(why);
    }

    return false;
  }

  // ============================================================================
  // ЧАТ-ХУК (МЕХАНИКА 8: ПАРОЛИ L05 И L09 ИЗ ЧАТА)
  // ============================================================================

  onChat(p: Player, text: string): boolean {
    const trimmed = text.trim();
    if (!trimmed) return false;

    // L05: пароль Пост-14 — засчитывается ТОЛЬКО ближайшему к броне игроку (дуэт-фишка!)
    if (this.l05Stage === 'challenge') {
      const nearest = this.nearestPlayerTo(this.l05X, this.l05Z);
      const dist = Math.hypot(p.s.x - this.l05X, p.s.z - this.l05Z);
      if (dist <= 28) {
        if (nearest && nearest.id !== p.id) {
          this.say('Пост-14', `Отклонено. Говорить должен ближайший к периметру (${nearest.name}), а не ${p.name}!`);
          return true;
        }
        return this.l05SubmitPassword(p, trimmed);
      }
    }

    // L09: пароль ворот Колеса
    if (this.l09HasDisguise && !this.l09GateOpened && !this.l09Blown) {
      const dist = Math.hypot(p.s.x - L09_GATE_POS.x, p.s.z - L09_GATE_POS.z);
      if (dist <= 18 && checkPassword(trimmed, L09_GATE_PASS)) { this.l09PassGate(p, 0); return true; }
    }

    return false;
  }

  private nearestPlayerTo(x: number, z: number): Player | null {
    let best: Player | null = null, bd = Infinity;
    for (const pl of this.room.players.values()) {
      const d = Math.hypot(pl.s.x - x, pl.s.z - z);
      if (d < bd) { bd = d; best = pl; }
    }
    return best;
  }

  // ============================================================================
  // L02 · МЕХАНИКИ 3 (ПЕЛЕНГАЦИЯ) И 4 (ДВЕ РУЧКИ ТАРЕЛКИ «ОКО»)
  // ============================================================================

  private l02Measure(p: Player) {
    const idx = this.l02Readings.length;
    const { bearingDeg, noiseDeg } = dfBearing(p.s.x, p.s.z, OKO_POS.x, OKO_POS.z, idx, this.dfSeed);
    const reading: DFReading = {
      id: `df_${idx + 1}`,
      by: p.id,
      byName: p.name,
      x: Math.round(p.s.x),
      z: Math.round(p.s.z),
      bearingDeg,
      noiseDeg,
      at: this.room.now(),
    };
    this.l02Readings.push(reading);
    if (this.l02Readings.length > 8) this.l02Readings.shift();
    const tri = dfTriangulate(this.l02Readings, this.isSolo());
    if (tri.ok && !this.leg.get('oko_found')) {
      this.leg.set('oko_found', true);
      this.room.giveXp(150, 'Источник сигнала 91,7 МГц запеленгован');
      this.say('Пульс-3', `Пеленги сошлись! Источник «пустошного дятла» (${OKO_FREQ}) — в северном лесу, около (${Math.round(tri.x!)}, ${Math.round(tri.z!)}).`);
    } else {
      this.say('Пульс-3', `${p.name}: пеленг на ${OKO_FREQ} — ${bearingDeg}° (±${noiseDeg}°). ${tri.hint}`);
    }
    this.sync();
    this.room.saveAll();
  }

  private l02OpenBunker(p: Player, blast: boolean) {
    if (this.l02BunkerOpen) {
      this.l02OpenPanel = 'dish';
      this.sync();
      return;
    }
    const hasCard = !!(p.inv.reactor_card || this.leg.get('sun2_keycard'));
    const lock = skillValue(p.profile, 'Взлом');
    if (hasCard) {
      this.l02BunkerOpen = true;
      this.say('Бункер «Ока»', 'Магнитный пропуск «Солнца-2» принят. Дверь открыта. На столе — кружка «Лучшему папе на Земле» и плёнка Зотова.');
    } else if (!blast && lock >= 70) {
      this.l02BunkerOpen = true;
      this.say('Бункер «Ока»', `${p.name} вскрыл замок (Взлом ${lock}). Все плёнки внутри целы!`);
    } else if (blast) {
      this.l02BunkerOpen = true;
      this.leg.set('oko_bunker_blasted', true);
      this.room.fx.push({ k: 'boom', x: OKO_POS.x - 16, y: 1.5, z: OKO_POS.z + 9, by: p.id, hits: 0 });
      this.say('Бункер «Ока»', 'Дверь выбита взрывом! Часть архивных плёнок сгорела, но пульт тарелки уцелел.');
    } else {
      this.deny('oko_bunker', `Нужна ключ-карта «Солнца-2», Взлом 70 (у вас ${lock}) или подрыв двери.`);
      return;
    }
    this.l02OpenPanel = 'dish';
    this.sync();
    this.room.saveAll();
  }

  /** Ползунок на пульте: точный градус. Захват проверяем, когда ручку отпустили, а не пока её ведут мимо */
  private l02SetDish(axis: 'az' | 'el', value: number, done: boolean) {
    if (this.l02Locked) return;
    if (axis === 'az') this.l02Az = Math.max(0, Math.min(359, Math.round(value)));
    else this.l02El = Math.max(5, Math.min(85, Math.round(value)));
    this.l02DesyncWarn = false;
    if (done) this.l02TryLock();
    this.sync();
    if (done) this.room.saveAll();
  }
  private l02TryLock() {
    if (this.l02Locked || !isDishLocked(this.l02Az, this.l02El)) return;
    this.l02Locked = true;
    this.leg.set('oko_restored', true);
    this.say('Радиотелескоп «Око»', `Захват сигнала на ${OKO_FREQ}! Тарелка выведена в небо (${this.l02Az}° / ${this.l02El}°). Выберите ответ на пульте.`);
    this.room.giveXp(250, 'Тарелка «Око» наведена');
  }

  private l02TurnDish(p: Player, axis: 'az' | 'el', delta: number) {
    if (this.l02Locked) return;
    const solo = this.isSolo();
    const step = Math.max(-18, Math.min(18, solo ? delta * 0.65 : delta));
    if (axis === 'az') {
      this.l02Az = Math.round(wrapDeg(this.l02Az + step) * 10) / 10;
      this.l02AzTurns++;
    } else {
      this.l02El = Math.round(Math.max(5, Math.min(85, this.l02El + step)) * 10) / 10;
      this.l02ElTurns++;
    }

    // Проверка рассинхрона двух лебёдок в дуэте → скрип и налёт птиц-трещоток!
    if (isDishDesynced(this.l02AzTurns, this.l02ElTurns, solo)) {
      this.l02DesyncWarn = true;
      this.l02AzTurns = 0;
      this.l02ElTurns = 0;
      this.say('Радиотелескоп «Око»', 'СКРИП РЕДУКТОРА! Лебёдки идут вразнобой — стая птиц-трещоток срывается с ферм!');
      this.spawnRattlebirds(OKO_POS.x, OKO_POS.z, 3, 'l02_birds');
    } else {
      this.l02DesyncWarn = false;
    }

    this.l02TryLock();
    this.sync();
    this.room.saveAll();
  }

  private l02SendReply(p: Player, kind: OkoReplyKind, text: string) {
    if (!this.l02Locked || this.l02Answered) return;
    if (kind === 'voices') {
      const voices = this.leg.tapes.found.filter(id => id.startsWith('voice_')).length;
      if (voices < 6) {
        this.deny('oko_console', `Для передачи «Голосов Медногорска» нужно минимум 6 плёнок (найдено ${voices}).`);
        return;
      }
    }
    this.l02Answered = true;
    this.l02ReplyKind = kind;
    this.l02ReplyText = kind === 'custom' ? (text.trim().slice(0, 160) || 'Медногорск жив. Мы слышим.') : undefined;
    this.leg.setMany({
      oko_answered: true,
      oko_reply_kind: kind,
      oko_signal_stage: 1,
      ...(this.l02ReplyText ? { oko_reply_text: this.l02ReplyText } : {}),
    });
    // Через 7 игровых дней сигнал меняется: появляется второй тон!
    this.leg.scheduleIn('oko_signal_shift', OKO_REPLY_SHIFT_DAYS, 0, {
      kind: 'oko_signal_shift',
      setFlags: { oko_signal_stage: 2 },
    });
    this.room.giveXp(1200, 'Последний сеанс Зотова завершён');
    this.grantAll({ oko_antenna: 1, zotov_signal_tape: 1 }, 'Радиотелескоп «Око»');
    const summary = kind === 'zotov_tape' ? 'плёнка Гордея Зотова'
      : kind === 'voices' ? '«Голоса Медногорска»'
      : `сообщение «${this.l02ReplyText}»`;
    this.say('Радиотелескоп «Око»', `Передача ушла в небо (${summary}). «Око» открыто для быстрого перемещения. Через неделю послушайте ${OKO_FREQ} снова…`);
    this.sync();
    this.room.saveAll();
  }

  private spawnRattlebirds(x: number, z: number, count: number, tag: string) {
    const def = ENEMIES.bat;
    if (!def) return;
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2;
      const e = this.room.spawnAt({ ...def, name: 'Птица-трещотка' }, x + Math.cos(a) * 10, z + Math.sin(a) * 10);
      e.tag = tag;
    }
  }

  // ============================================================================
  // L08 · МЕХАНИКА 13 (ЛИЧНОСТЬ АЛТЫНА ИЗ ПЕРФОКАРТ)
  // ============================================================================

  private l08PickupCard(p: Player, cardId: string) {
    const card = punchcardById(cardId);
    if (!card) return;
    // Каждая карта уникальна в мире — принадлежит тому, кто её нашёл!
    for (const [ownerId, list] of this.l08Owned) {
      if (list.includes(cardId)) {
        const who = this.room.players.get(ownerId)?.name ?? 'напарник';
        this.deny(`card_${cardId}`, `Перфокарту «${card.name}» уже забрал ${who}.`);
        return;
      }
    }
    const mine = this.l08Owned.get(p.id) ?? [];
    mine.push(cardId);
    this.l08Owned.set(p.id, mine);
    this.room.giveXp(15, `Перфокарта: ${card.name}`);
    this.say(p.name, `Нашёл перфокарту «${card.name}» (${card.room}). Она закреплена за мной.`);
    this.sync();
    this.room.saveAll();
  }

  private l08OpenDirectorSafe(p: Player) {
    const lock = skillValue(p.profile, 'Взлом');
    if (lock < 50) {
      this.deny('school_safe', `Сейф директора заперт (нужен Взлом 50, у вас ${lock}).`);
      return;
    }
    const mine = this.l08Owned.get(p.id) ?? [];
    let added = 0;
    for (const c of PUNCHCARDS.filter(x => x.forbidden)) {
      const taken = [...this.l08Owned.values()].some(l => l.includes(c.id));
      if (!taken) { mine.push(c.id); added++; }
    }
    this.l08Owned.set(p.id, mine);
    if (added > 0) {
      this.say('Сейф директора', 'Найдены 3 запрещённые перфокарты 2076 года: «Сомнение», «Правда о войне», «Право спросить “почему”»!');
      this.room.giveXp(60, 'Вскрыт сейф директора школы №1');
    } else {
      this.say('Сейф директора', 'В сейфе пусто — запрещённые перфокарты уже забраны.');
    }
    this.sync();
    this.room.saveAll();
  }

  private l08SetSlot(p: Player, slot: number, cardId: string) {
    if (this.l08Locked || slot < 0 || slot >= ALTYN_SLOTS) return;
    const mine = this.l08Owned.get(p.id) ?? [];
    if (!mine.includes(cardId)) {
      this.deny('altyn_bot', 'Можно вставлять только перфокарты, которые нашли лично вы!');
      return;
    }
    const cur = this.l08Slots[slot];
    if (cur && cur.ownerId !== p.id) {
      this.deny('altyn_bot', `Слот №${slot + 1} занят картой ${cur.ownerName} — чужую карту вынимать нельзя!`);
      return;
    }
    // Если эта карта уже стоит в другом слоте — снимем оттуда
    for (let i = 0; i < this.l08Slots.length; i++) {
      if (this.l08Slots[i]?.cardId === cardId) this.l08Slots[i] = null;
    }
    this.l08Slots[slot] = { cardId, ownerId: p.id, ownerName: p.name };
    this.sync();
  }

  private l08ClearSlot(p: Player, slot: number) {
    if (this.l08Locked || slot < 0 || slot >= ALTYN_SLOTS) return;
    const cur = this.l08Slots[slot];
    if (!cur) return;
    if (cur.ownerId !== p.id) {
      this.deny('altyn_bot', `Карту в слоте №${slot + 1} может вынуть только ${cur.ownerName}!`);
      return;
    }
    this.l08Slots[slot] = null;
    this.sync();
  }

  private l08Commit(p: Player) {
    if (this.l08Locked) return;
    const filled = this.l08Slots.filter((s): s is NonNullable<typeof s> => !!s);
    if (filled.length < 3) {
      this.deny('altyn_bot', 'Вставьте минимум 3 перфокарты в грудь Алтына (до 8 слотов).');
      return;
    }
    // Правило дуэта: если в комнате >= 2 игроков и у обоих есть карты, каждый должен занять хотя бы 1 слот
    if (this.room.players.size >= 2) {
      const ownersInSlots = new Set(filled.map(s => s.ownerId));
      const playersWithCards = [...this.room.players.keys()].filter(id => (this.l08Owned.get(id)?.length ?? 0) > 0);
      if (playersWithCards.length >= 2 && playersWithCards.some(id => !ownersInSlots.has(id))) {
        this.deny('altyn_bot', 'В дуэте каждый игрок со своими картами должен вставить хотя бы одну перфокарту!');
        return;
      }
    }
    const ev = evaluateAltynPersona(filled.map(s => s.cardId));
    this.l08Locked = true;
    this.l08Persona = ev.persona;
    this.l08QuizIdx = 0;
    this.l08QuizScore = 0;
    this.l08QuizDone = false;
    this.leg.setMany({ altyn_persona: ev.persona, altyn_active: true });
    this.say(ev.title, ev.speech);
    if (!this.l08Reflashes) this.room.giveXp(700, ev.title);
    this.sync();
    this.room.saveAll();
  }

  private l08StartReflash(p: Player) {
    if (!this.l08Locked) return;
    if (this.l08Reflashes >= ALTYN_MAX_REFLASHES) {
      this.deny('altyn_bot', 'Перфокарты стёрлись — перепрошить Алтына больше нельзя.');
      return;
    }
    this.l08Reflashes++;
    this.l08Locked = false;
    this.l08QuizIdx = -1;
    this.say('Алтын', `${p.name} открыл крышку слотов. Внимание: это последняя перепрошивка перед износом лент!`);
    this.sync();
    this.room.saveAll();
  }

  private l08AnswerQuiz(p: Player, choice: number) {
    if (!this.l08Locked || this.l08QuizDone || this.l08QuizIdx < 0) return;
    const filled = this.l08Slots.filter((s): s is NonNullable<typeof s> => !!s).map(s => s.cardId);
    const ev = evaluateAltynPersona(filled);
    const q = ev.quiz[this.l08QuizIdx];
    if (!q) return;
    if (choice === q.correct) {
      this.l08QuizScore++;
      this.room.giveXp(60, 'Урок Алтына: верный ответ');
      this.say(ev.title, `Верно, ${p.name}! Отличная работа.`);
    } else {
      if (q.shockOnFail) {
        this.room.hurt(p, 8, -1);
        this.say(ev.title, `Неверно! [Лёгкий разряд током] — запоминайте устав, ${p.name}!`);
      } else {
        this.say(ev.title, `Не совсем так, ${p.name}. Но ошибка — тоже часть урока.`);
      }
    }
    this.l08QuizIdx++;
    if (this.l08QuizIdx >= ev.quiz.length) {
      this.l08QuizDone = true;
      this.l08QuizIdx = -1;
      this.say(ev.title, `Первый урок окончен! Верных ответов: ${this.l08QuizScore}/${ev.quiz.length}. Награда: ${ev.perk}.`);
      if (ev.persona === 'philosopher') this.grant(p, { stim: 2, chem: 2 }, 'Алтын-философ');
    }
    this.sync();
    this.room.saveAll();
  }

  // ============================================================================
  // L09 · МЕХАНИКА 14 (ПРИКРЫТИЕ НА «КОЛЕСЕ», ПОРВАННЫЙ ДНЕВНИК, ПЛЕННЫЕ, ОБЩАК)
  // ============================================================================

  private l09LootSych(p: Player) {
    if (this.l09HasDisguise) { this.l09Open = true; this.sync(); return; }
    this.l09HasDisguise = true;
    this.l09WearingMask = true;
    this.l09InsiderId = p.id;
    // Если есть второй игрок — он автоматически получает вторую половину дневника (B) для роли снаружи!
    for (const pl of this.room.players.values()) {
      if (pl.id !== p.id && !this.l09SpotterId) this.l09SpotterId = pl.id;
    }
    this.grant(p, { sych_jacket: 1, sych_mask: 1, sych_diary: 1 }, 'Курьер Сыч');
    if (this.l09SpotterId) {
      const sp = this.room.players.get(this.l09SpotterId);
      if (sp) this.grant(sp, { sych_diary: 1 }, 'Вторая половина дневника Сыча');
    }
    this.say(p.name, this.l09SpotterId
      ? 'Куртка, противогаз и дневник. Дневник порван: верх у меня, низ у напарника. Пароль ворот и кличка пса где-то там.'
      : 'Куртка, противогаз и дневник Сыча. В дневнике пароль ворот «Колеса» и кличка его пса.');
    this.l09Open = true;
    this.sync();
    this.room.saveAll();
  }

  private l09JoinOverlook(p: Player) {
    this.l09SpotterId = p.id;
    if (this.l09InsiderId === p.id) this.l09InsiderId = null;
    this.l09Open = true;
    this.say('Рация', `${p.name} на холме с биноклем. Вторая половина дневника у него: подсказывайте тому, кто внутри.`);
    this.sync();
  }

  private l09ToggleMask(p: Player) {
    if (!this.l09HasDisguise) return;
    this.l09WearingMask = !this.l09WearingMask;
    if (!this.l09WearingMask && this.l09Active) {
      this.addSuspicion(SUSPICION_DELTA.noMask, `${p.name} снял противогаз на территории Колеса!`);
    }
    this.sync();
  }

  private addSuspicion(delta: number, reason: string) {
    if (this.l09Blown) return;
    this.l09Suspicion = clampSuspicion(this.l09Suspicion + delta);
    if (this.l09Suspicion >= 100) {
      this.l09Blown = true;
      this.leg.set('l09_blown', true);
      for (const e of this.room.enemies) if (e.tag.startsWith('wild:wheel') && e.state !== ES.Dead) { e.passive = false; e.alert = Math.max(e.alert, 20); }
      this.say('Король Покрышек', 'Это не Сыч! Ребята, бей чужака!');
      const def = ENEMIES.raider;
      if (def) {
        for (let i = 0; i < 3; i++) {
          const e = this.room.spawnAt(def, 332 + i * 4, -4 + i * 3);
          e.tag = 'l09_alarm';
        }
      }
    } else if (delta > 0) {
      this.say('Прикрытие · Колесо', `${reason} (Подозрение: ${this.l09Suspicion}/100)`);
    } else if (delta < 0) {
      this.say('Прикрытие · Колесо', `${reason} (Подозрение снижено до ${this.l09Suspicion}/100)`);
    }
  }

  private l09CampAction(p: Player, kind: string) {
    if (!this.l09Active || this.l09Blown) return;
    if (kind === 'drink') this.addSuspicion(SUSPICION_DELTA.drinkWithRaiders, `${p.name} выпил самогона с рейдерами.`);
    else if (kind === 'pit') this.addSuspicion(SUSPICION_DELTA.pitFight, `${p.name} поддержал драку на ринге — свои приняли!`);
    else if (kind === 'curse_order') this.addSuspicion(SUSPICION_DELTA.curseOrder, `${p.name} смачно обругал Орден Стального Купола.`);
    else if (kind === 'peek') this.addSuspicion(SUSPICION_DELTA.peekDiary, `${p.name} подглядел в дневник прямо на глазах у часового.`);
    this.sync();
  }

  private l09TriggerCheck() {
    if (!this.l09Active || this.l09Blown) return;
    this.l09CheckIdx = (this.l09CheckIdx + 1) % L09_COVER_CHECKS.length;
    const q = L09_COVER_CHECKS[this.l09CheckIdx];
    this.say(q.asker, q.question);
    this.sync();
  }

  private l09AnswerCheck(p: Player, choice: number) {
    if (this.l09CheckIdx < 0 || this.l09Blown) return;
    const q = L09_COVER_CHECKS[this.l09CheckIdx];
    this.l09CheckIdx = -1;
    if (choice === q.correct) {
      this.addSuspicion(SUSPICION_DELTA.rightAnswer, `${q.asker} рассмеялся: «Ну точно Сыч!»`);
    } else {
      this.addSuspicion(SUSPICION_DELTA.wrongAnswer, `${q.asker} прищурился: «Что-то ты путаешься, курьер…»`);
    }
    this.sync();
  }

  private l09LootStash(p: Player) {
    if (this.l09StashLooted) { this.deny('l09_stash', 'Общак Короля уже обчищен.'); return; }
    const lock = skillValue(p.profile, 'Взлом');
    const hasKey = !!(p.inv.king_key);
    if (!hasKey && lock < 60) {
      this.addSuspicion(SUSPICION_DELTA.nearStash, 'Возня у общака Короля привлекла внимание!');
      this.deny('l09_stash', `Нужен Взлом 60 (у вас ${lock}) или ключ Короля Покрышек.`);
      this.sync();
      return;
    }
    this.l09StashLooted = true;
    const caps = 800;
    this.grantAll({ caps, stim: 2, ammo44: 18 }, 'Общак Короля Покрышек');
    this.addSuspicion(SUSPICION_DELTA.nearStash, 'Общак Короля вскрыт (+800 крышек и редкие вещи)!');
    this.sync();
    this.room.saveAll();
  }

  private l09FreePrisoner(p: Player) {
    if (!this.l09Active) { this.deny('l09_cages', 'Клетки под охраной. Вывести пленных можно только своему, под видом допроса'); return; }
    if (this.l09PrisonersFreed >= L09_PRISONERS_TOTAL) {
      this.deny('l09_cages', 'Все пленные уже выведены из клеток!');
      return;
    }
    this.l09PrisonersFreed++;
    this.addSuspicion(8, `${p.name} вывел пленного №${this.l09PrisonersFreed}/${L09_PRISONERS_TOTAL} под видом «на допрос к Королю».`);
    this.room.giveXp(120, `Выведен пленный (${this.l09PrisonersFreed}/${L09_PRISONERS_TOTAL})`);
    this.sync();
    this.room.saveAll();
  }

  private l09TalkZhgut(p: Player) {
    if (!this.l09Active || this.l09ZhgutEscorted) return;
    this.l09ZhgutTalked = true;
    this.l09ZhgutEscorted = true;
    this.leg.set('l09_zhgut_freed', true);
    const letterSent = !!this.leg.get('l04_zhgut_letter_delivered');
    this.say('Жгут', letterSent
      ? 'Отец ждёт у ворот? Один? Он с ума сошёл, его тут каждая собака знает. Уходим, пока Король на ринге.'
      : this.leg.get('knows_zhgut_is_laptev_son')
        ? 'Ты тот, кто про кружку на подоконнике говорил. Ладно. Выведи меня, а к отцу или на восток, я сам решу.'
        : 'Сыч? Ты не Сыч, Сыч мне ни разу слова не сказал. Ладно, плевать. Если уходишь отсюда, я с тобой.');
    this.sync();
    this.room.saveAll();
  }

  private l09SabotageFuel(p: Player) {
    if (this.l09FuelSabotaged) return;
    this.l09FuelSabotaged = true;
    this.leg.set('wheel_fuel_sabotaged', true);
    this.addSuspicion(10, `${p.name} подсыпал песок в топливные баки гаража «Колеса» (подготовка к M07)!`);
    this.sync();
    this.room.saveAll();
  }

  /** Кто-то из отряда сейчас внутри ограды «Колеса» */
  private l09AnyInside() {
    for (const pl of this.room.players.values()) if (pl.s.x > WHEEL.x0 && pl.s.x < WHEEL.x1 && pl.s.z > WHEEL.z0 && pl.s.z < WHEEL.z1) return true;
    return false;
  }
  /** Сделано ли внутри хоть одно дело: уйти ни с чем — не конец задания, можно вернуться через ворота */
  private l09AnyJob() { return this.l09StashLooted || this.l09PrisonersFreed > 0 || this.l09ZhgutEscorted || this.l09FuelSabotaged; }
  /** Кнопка «Уйти» в окне: засчитывается только за воротами */
  private l09EscapeAsk(p: Player) {
    if (this.l09Completed || !this.l09Active) return;
    if (this.l09AnyInside()) { this.deny('l09_gate', 'Сначала выйдите за ворота «Колеса»'); return; }
    this.l09Escape(p);
  }
  private l09Escape(p: Player) {
    if (this.l09Completed) return;
    this.l09Completed = true;
    this.l09Active = false;
    const chase = this.l09Suspicion > 70 || this.l09Blown;
    this.leg.setMany({ l09_done: true, l09_outcome: chase ? 'chase' : 'clean' });   // l09_inside остаётся: Жгут живёт на «Колесе» или ушёл с отрядом
    this.room.giveXp(1100, '«Чужое лицо» завершено');
    this.say(chase ? 'Рация' : p.name, chase
      ? 'Вырвались! Но за воротами заводят мотоциклы: на шоссе будет погоня.'
      : 'Ушли тихо. Ржавый ещё помахал вслед: «Не задерживайся в другой раз, Сыч».');
    this.sync();
    this.room.saveAll();
  }

  // ============================================================================
  // L05 · МЕХАНИКИ 8 (ПАРОЛЬ) И 9 (НЕУПРАВЛЯЕМЫЙ СОЮЗНИК «ВИТЯЗЬ» / ПОСТ-14)
  // ============================================================================

  private l05PickupClue(p: Player, vpId: string) {
    const vp = VITYAZ_PASSWORDS.find(v => v.id === vpId);
    if (!vp) return;
    this.l05Clues.add(vpId);
    this.leg.addCaseEntry({ id: `l05_${vpId}`, caseId: 'l05', title: `Пароль Пост-14 (${vp.cluePlace})`, kind: 'clue', body: vp.clueText });
    this.say(p.name, `Найдена запись довоенного пароля: ${vp.clueText}`);
    this.sync();
    this.room.saveAll();
  }

  /** Подошли к броне: без отзыва — начинается побочное задание (шаг и подсказка в нём, shared/quests.ts), с найденным — отвечают сами */
  private l05Approach(p: Player) {
    if (!this.leg.get('l05_met')) this.leg.set('l05_met', true);   // теперь о «Витязе» можно спросить Тигеля
    const cur = VITYAZ_PASSWORDS[Math.min(this.l05PasswordsSolved, VITYAZ_PASSWORDS.length - 1)];
    if (this.l05Stage === 'idle' || this.l05Stage === 'challenge') {
      const first = this.l05Stage === 'idle'; if (first) { this.l05Stage = 'challenge'; this.l05TriesLeft = VITYAZ_MAX_TRIES; }
      if (this.l05Clues.has(cur.id)) { this.say(p.name, `Отзыв — «${L05_WORD[cur.id] ?? cur.accepted[0]}».`); this.l05SubmitPassword(p, cur.accepted[0]); }
      else this.say('Пост-14 («Витязь»)', first ? cur.challenge : 'Отзыв не получен. Жду отзыв. Ближе не подходить.');
      this.sync(); this.room.saveAll(); return;
    }
    this.l05Open = true; this.sync();
  }

  private l05SubmitPassword(p: Player, raw: string): boolean {
    if (this.l05Stage !== 'challenge') return false;
    const cur = VITYAZ_PASSWORDS[Math.min(this.l05PasswordsSolved, VITYAZ_PASSWORDS.length - 1)];
    if (checkPassword(raw, cur.accepted)) {
      this.l05PasswordsSolved++;
      this.l05TriesLeft = VITYAZ_MAX_TRIES;
      this.say('Пост-14 («Витязь»)', cur.mayaMemory);
      this.room.giveXp(120, `Пароль Пост-14 #${this.l05PasswordsSolved}`);
      if (this.l05Stage === 'challenge') {
        this.l05Stage = 'patrol';
        this.say('Пост-14 («Витязь»)', 'Свои опознаны. Продолжаю патруль по маршруту к Медногорску-7. Уберите гражданских с линии огня!');
      }
      this.sync();
      this.room.saveAll();
      return true;
    }

    this.l05TriesLeft--;
    if (this.l05TriesLeft > 0) {
      this.say('Пост-14 («Витязь»)', `Неверно. Предупреждение ${VITYAZ_MAX_TRIES - this.l05TriesLeft} из ${VITYAZ_MAX_TRIES}. Повторите пароль.`);
    } else {
      this.l05Stage = 'hostile';
      this.say('Пост-14 («Витязь»)', 'Три ошибки. Нарушитель периметра — открываю огонь!');
      const def = ENEMIES.sentry;
      if (def) {
        const e = this.room.spawnAt({ ...def, name: 'Силовая броня «Витязь» (Пост-14)', hp: 380, dt: 10 }, this.l05X, this.l05Z);
        e.tag = 'l05_vityaz_hostile';
      }
    }
    this.sync();
    return true;
  }

  private l05ClearEncounter(p: Player, encId: string) {
    if (this.l05Cleared.has(encId) || this.l05Failed.has(encId)) return;
    const enc = VITYAZ_ENCOUNTERS.find(e => e.id === encId);
    if (!enc) return;
    this.l05Cleared.add(encId);
    this.room.giveXp(80, `Уведены с пути — ${enc.name}`);
    this.say(p.name, `Успели увести «${enc.name}» с дороги до подхода «Витязя»!`);
    this.sync();
    this.room.saveAll();
  }

  private l05ShowProof(p: Player, proofId: string) {
    if (this.l05Stage !== 'izdelie') return;
    const def = VITYAZ_PROOFS.find(x => x.id === proofId);
    if (!def || this.l05Proofs.has(proofId)) return;
    if (![...this.room.players.values()].some(pl => (pl.inv[proofId] ?? 0) > 0)) {
      this.deny('l05_vityaz', `Нет при себе: «${ITEMS[proofId]?.name ?? def.name}». ${L05_PROOF_WHERE[proofId] ?? ''}`);
      return;
    }
    this.l05Proofs.add(proofId);
    this.say('Пост-14 («Витязь»)', `Принято доказательство «${def.name}». ${def.errorLabel} — СНЯТА (${this.l05Proofs.size}/3).`);
    if (this.l05Proofs.size >= 3) {
      this.say('Пост-14 («Витязь»)', 'Шлем открыт… Внутри фото: «Сержант Майя Остапенко. Последний приказ: береги их. Выполнено?»');
    }
    this.sync();
    this.room.saveAll();
  }

  private l05Decide(p: Player, outcome: VityazOutcome) {
    if (this.l05Outcome || !['guard_izdelie', 'join_gang', 'sold_order', 'destroyed'].includes(outcome)) return;
    if (outcome === 'destroyed' ? this.l05Stage !== 'hostile' : this.l05Stage !== 'izdelie') return;   // разбить — только в бою, решать — только у Изделия
    if ((outcome === 'guard_izdelie' || outcome === 'join_gang') && this.l05Proofs.size < 3) {
      this.deny('l05_vityaz', 'Сначала предъявите все 3 доказательства окончания войны!');
      return;
    }
    this.l05Outcome = outcome;
    this.l05Stage = 'done';
    const clean = this.l05Innocents === 0;
    this.leg.setMany({
      vityaz_outcome: outcome,
      vityaz_innocents: this.l05Innocents,
      izdelie_guarded: outcome === 'guard_izdelie',
    });
    this.room.giveXp(1600, 'Последний патруль «Витязя»');
    if (outcome === 'guard_izdelie') {
      this.l05X = 747; this.l05Z = -14;
      this.say('Пост-14 («Витязь»)', clean
        ? '«Приказ выполнен. Смена окончена. Остаюсь охранять город навсегда.» Изделие под защитой!'
        : `«Приказ выполнен… с потерями среди гражданских (${this.l05Innocents}). Остаюсь у воронки искупать вину.»`);
      this.grantAll({ maya_photo: 1 }, 'Пост-14');
    } else if (outcome === 'join_gang') {
      this.say('Пост-14 («Витязь»)', '«Нет, ещё нет? Тогда иду с вами. Передаю управление силовой бронёй “Витязь”.»');
      this.grantAll({ vityaz_armor: 1, maya_photo: 1 }, 'Пост-14');
    } else if (outcome === 'sold_order') {
      this.say('Пост-14 («Витязь»)', '«Отключение… Отчёт: город на месте. Город на месте…»');
      this.grantAll({ caps: 2000 }, 'Командор Ворон (Орден)');
    } else {
      this.say('Пустошь', 'Силовая броня «Витязь» разрушена в бою. Собраны энергоячейки и сталь.');
      this.grantAll({ steel: 10, elec: 6 }, 'Обломки «Витязя»');
    }
    this.sync();
    this.room.saveAll();
  }

  // ============================================================================
  // L07 · МЕХАНИКИ 11 (РЕМОНТ ОПОР ВДВОЁМ) И 12 (РЕЙС-ОБОРОНА «СТРЕЛЫ»)
  // ============================================================================

  private l07RepairDepo(p: Player) {
    if (this.l07DepoRepaired) return;
    const rep = skillValue(p.profile, 'Ремонт');
    if (rep < 40) {
      this.deny('l07_depo', `Для ремонта вагона «Стрела-3» нужен Ремонт 40 (у вас ${rep}).`);
      return;
    }
    this.l07DepoRepaired = true;
    this.l07PowerMode = this.leg.get('izdelie_bomb') === 'sun' ? 'sun2' : 'generators';
    this.say('Мастер Ёлка', `Вагон «Стрела-3» на ходу! Питание: ${this.l07PowerMode === 'sun2' ? '«Солнце-2» (круглосуточно!)' : 'станционные генераторы (днём)'}. Осталось починить 3 опоры!`);
    this.sync();
    this.room.saveAll();
  }

  private l07PylonJack(p: Player, pylonId: string) {
    const py = this.l07Pylons[pylonId];
    if (!py || py.stage === 'welded') return;
    py.lifterId = p.id;
    py.lift = Math.min(100, py.lift + (this.isSolo() ? 24 : 30));
    if (py.lift >= 85 && py.stage === 'broken') {
      py.stage = 'lifted';
      this.say('Ремонт опоры', `${p.name} поднял пролёт домкратом (${py.lift}%). Второй игрок — выравнивайте по нивелиру!`);
    }
    this.sync();
  }

  private l07PylonLevel(p: Player, pylonId: string, delta: number) {
    const py = this.l07Pylons[pylonId];
    if (!py || py.stage === 'welded') return;
    if (py.lift < 85) {
      this.deny(`l07_${pylonId}`, 'Сначала поднимите опору домкратом минимум до 85%!');
      return;
    }
    const duoBonus = !this.isSolo() && py.lifterId && py.lifterId !== p.id ? 1.35 : 1;
    py.levelOffset = Math.max(-30, Math.min(30, Math.round((py.levelOffset + delta * duoBonus) * 10) / 10));
    if (Math.abs(py.levelOffset) <= 4) {
      py.levelOffset = 0;
      py.stage = 'leveled';
      this.say('Ремонт опоры', `${p.name} поймал горизонт в нивелир! Теперь закрепите сваркой.`);
    }
    this.sync();
  }

  private l07PylonWeld(p: Player, pylonId: string) {
    const py = this.l07Pylons[pylonId];
    if (!py || py.stage !== 'leveled') {
      this.deny(`l07_${pylonId}`, 'Опора должна быть поднята домкратом и выровнена по нивелиру!');
      return;
    }
    py.stage = 'welded';
    this.room.giveXp(140, `Опора монорельса закреплена: ${Object.values(this.l07Pylons).filter(x => x.stage === 'welded').length} из ${Object.keys(this.l07Pylons).length}`);
    const allDone = Object.values(this.l07Pylons).every(x => x.stage === 'welded');
    this.say('Мастер Ёлка', allDone
      ? 'Все опоры стоят как струна! Возвращайтесь в депо Изделия — запускаем первый рейс «Стрелы»!'
      : `Опора сварена! Осталось опор: ${Object.values(this.l07Pylons).filter(x => x.stage !== 'welded').length}.`);
    this.sync();
    this.room.saveAll();
  }

  private l07StartRide(p: Player) {
    if (this.l07RideActive || this.l07Running) return;
    if (!this.l07DepoRepaired) { this.deny('l07_depo', 'Сначала почините вагон в депо (Ремонт 40)!'); return; }
    if (!Object.values(this.l07Pylons).every(x => x.stage === 'welded')) {
      this.deny('l07_depo', 'Не все опоры отремонтированы — состав сойдёт с пути!');
      return;
    }
    this.l07RideActive = true;
    this.l07RideT = 0;
    this.l07RideSpeed = 0.5;
    this.l07RideTilt = 0;
    this.l07WagonHp = 100;
    this.l07Fire = 0;
    this.l07Threats = 2;
    this.l07EventAcc = 0;
    this.l07Roles[p.id] = 'driver';
    this.l07Panel = 'ride';
    this.say('Мастер Ёлка', 'ПОЕХАЛИ!! Держите скорость на поворотах, отстреливайте рейдеров и трещоток, и тушите щиток, если задымится!');
    this.sync();
  }

  private l07Extinguish(p: Player) {
    if (!this.l07RideActive) return;
    this.l07Fire = Math.max(0, this.l07Fire - 35);
    this.say('Стрела-3', `${p.name} сбил пламя на щитке (огонь: ${Math.round(this.l07Fire)}%).`);
    this.sync();
  }

  private l07ShootThreat(p: Player) {
    if (!this.l07RideActive || this.l07Threats <= 0) return;
    this.l07Threats--;
    this.room.giveXp(35, 'Отражён налёт на «Стрелу»');
    this.say('Стрела-3', `${p.name} снял нападающего с пролёта! Осталось угроз: ${this.l07Threats}.`);
    this.sync();
  }

  private l07CompleteRide() {
    this.l07RideActive = false;
    this.l07Running = true;
    this.l07PowerMode = this.leg.get('izdelie_bomb') === 'sun' ? 'sun2' : 'generators';
    this.leg.setMany({ strela_running: true, strela_power: this.l07PowerMode });
    this.room.giveXp(1400, 'Монорельс «Стрела» запущен!');
    this.grantAll({ strela_pass: 1, mural_paint: 1 }, 'Депо «Стрелы»');
    this.say('Тётя Гайка', '«Стрела» дошла до Горы Мусора! Весь базар сбежался! Кому отдадим управление линией — Сборщикам, Изделию или Синдикату?');
    this.l07Panel = 'schedule';
    this.sync();
    this.room.saveAll();
  }

  private l07ChooseOwner(p: Player, owner: StrelaOwner) {
    if (!this.l07Running) return;
    this.l07Owner = owner;
    this.leg.set('strela_owner', owner);
    if (owner === 'scavengers') {
      this.grantAll({ caps: 250 }, 'Тётя Гайка (доля 10%)');
      this.say('Тётя Гайка', 'По рукам! 10% с каждого рейса — ваши, а банда ездит бесплатно.');
    } else if (owner === 'izdelie') {
      this.say('Мастер Ёлка', 'Изделие сделает проезд бесплатным для бедных и караванщиков. Зотов бы гордился!');
    } else {
      this.grantAll({ caps: 900 }, 'Синдикат «Сияние»');
      this.say('Синдикат', '900 крышек на руки. Не спрашивайте, что поедет в закрытых ночных вагонах…');
    }
    this.sync();
    this.room.saveAll();
  }

  private l07PaintMural(p: Player, mural: StrelaMural) {
    if (!this.l07Running) return;
    this.l07Mural = mural;
    this.leg.set('strela_mural', mural);
    const names: Record<StrelaMural, string> = { yolka: 'Ёлку с разводным ключом', mirra: 'Сестру Мирру с колокольчиком', king: 'Короля Покрышек на колесе', gang: 'ваш отряд рядом с довоенными строителями' };
    this.say('Станция «Стрелы»', `${p.name} дорисовал мозаику: теперь солнце в ладонях держат и новые герои — ${names[mural]}!`);
    this.sync();
    this.room.saveAll();
  }

  private l07FastTravel(p: Player, stationId: 'brod' | 'izdelie' | 'gora') {
    if (!this.l07Running) return;
    const targets = { brod: [532, -35], izdelie: [744, 28], gora: [1282, 56] } as const;
    const [tx, tz] = targets[stationId];
    p.s.x = tx; p.s.z = tz; p.s.vx = 0; p.s.vz = 0;
    this.say('Монорельс «Стрела»', `${p.name} прибыл на станцию «${stationId === 'brod' ? 'Ржавый Брод' : stationId === 'izdelie' ? 'Изделие' : 'Гора Мусора'}» (проезд для банды бесплатный).`);
    this.sync();
  }

  // ============================================================================
  // L10 · МЕХАНИКА 15 («ПОМНЯЩИЕ»): ПЕРЕДАЧА ИДЁТ В Efir.ts, ЗДЕСЬ — ПОСЛЕДСТВИЯ
  // ============================================================================

  onEnemyKilled(e: Enemy) { if (e.tag.startsWith('efir_')) this.efir.onKilled(e); }

  private l10FinishBroadcast(ending: L10Ending) {
    const endDef = L10_ENDINGS[ending];
    if (ending === 'remembering') {
      this.l02SignalStage = 3;
    }
    this.leg.setMany({
      l10_ending: ending,
      ...(ending === 'own_voice' ? { l10_custom_speech: this.efir.speech } : {}),
      ...(ending === 'remembering' ? { oko_signal_stage: 3, izdelie_monument: true, evsey_zotov_map: true } : {}),
    });
    this.room.giveXp(2000, `Финал долины — ${endDef.title}`);
    this.grantAll({ voice_of_valley: 1 }, 'Радиовышка «Волна»');
    this.say('Эфир Медной Долины', `${endDef.title}: ${endDef.epilogue}`);
    this.sync();
    this.room.saveAll();
  }

  // ============================================================================
  // ТИК ОБНОВЛЕНИЯ (update): ПАТРУЛЬ «ВИТЯЗЯ», ПОЕЗД «СТРЕЛА», ЭФИР L10
  // ============================================================================

  update(dt: number) {
    let dirty = false;

    // 0. L08: задание об Алтыне начинается, как только отряд вошёл в школу
    if (!this.leg.get('altyn_met')) for (const p of this.room.players.values()) if (p.s.x > SCHOOL.x0 - 3 && p.s.x < SCHOOL.x1 + 3 && p.s.z > SCHOOL.z0 - 3 && p.s.z < SCHOOL.z1 + 3) { this.leg.set('altyn_met', true); break; }

    // 1. L05: броня, открывшая огонь, разбита в бою — исход «уничтожен»
    if (this.l05Stage === 'hostile' && !this.l05Outcome) {
      const armor = this.room.enemies.find(e => e.tag === 'l05_vityaz_hostile');
      if (armor && armor.state === ES.Dead) { this.l05Decide(this.room.players.values().next().value!, 'destroyed'); dirty = true; }
    }
    // 1а. L05: неуправляемый патруль «Витязя» по маршруту
    if (this.l05Stage === 'patrol') {
      const nextWp = Math.min(this.l05Waypoint + 1, VITYAZ_ROUTE.length - 1);
      const [tx, tz] = VITYAZ_ROUTE[nextWp];
      const dx = tx - this.l05X, dz = tz - this.l05Z;
      const dist = Math.hypot(dx, dz);
      const speed = 2.6; // медленный уверенный шаг — банда успевает расчищать дорогу
      if (dist > 0.6) {
        this.l05Yaw = Math.atan2(dx, dz);
        this.l05X += (dx / dist) * Math.min(dist, speed * dt);
        this.l05Z += (dz / dist) * Math.min(dist, speed * dt);
        dirty = true;
      } else {
        this.l05Waypoint = nextWp;
        // Проверяем встречу с невинными на этой точке
        const enc = VITYAZ_ENCOUNTERS.find(e => e.waypointIdx === nextWp && !this.l05Cleared.has(e.id) && !this.l05Failed.has(e.id));
        if (enc) {
          this.l05EncounterWait += dt;
          if (this.l05EncounterWait === dt) {
            this.say('Пост-14 («Витязь»)', `Обнаружены неизвестные (${enc.name})! «Стой. Пароль.» — Уведите их, пока не истекли 12 секунд!`);
          }
          if (this.l05EncounterWait >= 12) {
            this.l05EncounterWait = 0;
            this.l05Failed.add(enc.id);
            this.l05Innocents += enc.count;
            this.say('Пост-14 («Витязь»)', `Отзыв не получен. Цель «${enc.name}» нейтрализована. Невинных потерь: ${this.l05Innocents}.`);
            dirty = true;
          }
        } else if (nextWp >= VITYAZ_ROUTE.length - 1) {
          this.l05Stage = 'izdelie';
          if (![...this.room.players.values()].some(pl => (pl.inv.mirra_testimony ?? 0) > 0)) {
            this.grantAll({ mirra_testimony: 1 }, 'Сестра Мирра');
            this.say('Сестра Мирра', 'Я видела этот город до войны и вижу его сейчас. Скажите броне от меня: войны больше нет, людей здесь никто не держит в осаде.');
          }
          this.say('Пост-14 («Витязь»)', 'Прибыл в Медногорск-7. Встал перед объектом. Требую доклад: «Город на месте?» (Предъявите 3 доказательства окончания войны!)');
          dirty = true;
        }
      }
    }

    // 1б. L09: вышли за ворота «Колеса», сделав дело (или раскрытыми) — задание закрыто
    if (this.l09Active && !this.l09Completed) {
      const inside = this.l09AnyInside();
      if (inside) this.l09WasIn = true;
      else if (this.l09WasIn && (this.l09AnyJob() || this.l09Blown)) { this.l09WasIn = false; this.l09Escape(this.room.players.get(this.l09InsiderId ?? '') ?? this.room.players.values().next().value!); dirty = true; }
    }

    // 2. L07: откат домкрата в соло на опорах + рейс-оборона + расписание «Стрелы»
    if (this.isSolo()) {
      for (const py of Object.values(this.l07Pylons)) {
        if (py.stage === 'broken' && py.lift > 0) {
          py.lift = Math.max(0, Math.round((py.lift - dt * 2.5) * 10) / 10);
        }
      }
    }

    if (this.l07RideActive) {
      const rate = (0.45 + this.l07RideSpeed * 0.95) / STRELA_RUN_DURATION_S;
      this.l07RideT = Math.min(1, this.l07RideT + rate * dt);
      const pos = strelaPosAt(this.l07RideT);
      this.l07TrainX = pos.x; this.l07TrainZ = pos.z; this.l07TrainYaw = pos.yaw;
      this.l07RideTilt = Math.round(pos.curve * this.l07RideSpeed * 100) / 100;
      // Слишком высокая скорость на крутом повороте кренит вагон и поджигает проводку
      if (this.l07RideTilt > 0.58) {
        this.l07Fire = Math.min(100, this.l07Fire + dt * 9);
      }
      if (this.l07Fire > 0) {
        this.l07WagonHp = Math.max(0, this.l07WagonHp - (this.l07Fire / 100) * dt * 2.8);
      }
      if (this.l07Threats > 0) {
        this.l07WagonHp = Math.max(0, this.l07WagonHp - this.l07Threats * dt * 1.4);
      }
      this.l07EventAcc += dt;
      if (this.l07EventAcc >= 26) {
        this.l07EventAcc = 0;
        this.l07Threats = Math.min(4, this.l07Threats + 2);
        this.l07Fire = Math.min(100, this.l07Fire + 22);
        this.say('Мастер Ёлка', 'Налёт вдоль пути и искрит щиток! Стрелки — отбивайте, пожарный — хватай огнетушитель!');
      }
      if (this.l07WagonHp <= 0) {
        this.l07RideActive = false;
        this.say('Мастер Ёлка', 'Вагон встал на пролёте — щиток выгорел! Вернитесь в депо Изделия, перезапустим рейс.');
      } else if (this.l07RideT >= 1) {
        this.l07CompleteRide();
      }
      dirty = true;
    } else if (this.l07Running) {
      const sch = strelaScheduleAt(this.room.worldTime, this.l07PowerMode);
      this.l07TrainX = sch.x; this.l07TrainZ = sch.z; this.l07TrainYaw = sch.yaw;
    }

    this.efir.update();

    this.syncAcc += dt;
    if (dirty && this.syncAcc >= 0.4) {
      this.syncAcc = 0;
      this.sync();
    }
  }

  // ============================================================================
  // АСИММЕТРИЧНЫЙ СНИМОК ДЛЯ КОНКРЕТНОГО ИГРОКА (view)
  // ============================================================================

  view(playerId: string): MsgMednogorsk {
    const solo = this.isSolo();
    const tri = dfTriangulate(this.l02Readings, solo);
    const birdsActive = this.room.enemies.filter(e => e.tag === 'l02_birds' && e.state !== ES.Dead).length;

    // L08: только личные карты данного игрока + оценка текущей личности
    const myCards = [...(this.l08Owned.get(playerId) ?? [])];
    const totalFound = [...this.l08Owned.values()].reduce((s, l) => s + l.length, 0);
    const filledIds = this.l08Slots.filter((s): s is NonNullable<typeof s> => !!s).map(s => s.cardId);
    const ev = filledIds.length >= 3 ? evaluateAltynPersona(filledIds) : null;

    // L09: асимметричный порванный дневник!
    const diaryHalf: 'A' | 'B' | 'both' = solo
      ? 'both'
      : playerId === this.l09SpotterId ? 'B' : 'A';
    const diaryPages = diaryHalf === 'both'
      ? SYCH_DIARY_PAGES
      : SYCH_DIARY_PAGES.filter(pg => pg.half === diaryHalf);

    // L05: текущая встреча на пути
    const nextWp = Math.min(this.l05Waypoint + 1, VITYAZ_ROUTE.length - 1);
    const activeEncounter = VITYAZ_ENCOUNTERS.find(e => (e.waypointIdx === nextWp || e.waypointIdx === this.l05Waypoint) && !this.l05Cleared.has(e.id) && !this.l05Failed.has(e.id)) ?? null;
    const curPass = VITYAZ_PASSWORDS[Math.min(this.l05PasswordsSolved, VITYAZ_PASSWORDS.length - 1)];

    // L07: расписание
    const sch = strelaScheduleAt(this.room.worldTime, this.l07PowerMode);
    const scheduleText = this.l07Running
      ? (sch.running
          ? `Следует к ст. «${sch.nextStation}» (~${sch.etaMin} игр. мин) · Питание: ${this.l07PowerMode === 'sun2' ? 'Солнце-2 (24/7)' : 'генераторы (07–21)'}`
          : `Стоянка в депо · ${sch.nextStation}`)
      : 'Линия не запущена';

    return {
      l02: {
        openPanel: this.sees('l02', playerId) ? this.l02OpenPanel : 'none',
        readings: this.l02Readings,
        tri,
        bunkerOpen: this.l02BunkerOpen,
        az: this.l02Az,
        el: this.l02El,
        signal: dishSignalQuality(this.l02Az, this.l02El, OKO_TARGET_AZ, OKO_TARGET_EL),
        locked: this.l02Locked,
        desyncWarn: this.l02DesyncWarn,
        birdsActive,
        answered: this.l02Answered,
        replyKind: this.l02ReplyKind,
        replyText: this.l02ReplyText,
        signalStage: this.l02SignalStage,
      },
      l08: {
        openPanel: this.l08Open && this.sees('l08', playerId),
        myCards,
        taken: [...this.l08Owned.values()].flat(),
        totalFound,
        slots: this.l08Slots.map(s => (s ? { ...s } : null)),
        locked: this.l08Locked,
        reflashesLeft: Math.max(0, ALTYN_MAX_REFLASHES - this.l08Reflashes),
        persona: this.l08Persona,
        personaTitle: ev?.title,
        speech: ev?.speech,
        quizIdx: this.l08QuizIdx,
        quizScore: this.l08QuizScore,
        quizDone: this.l08QuizDone,
        quizQuestion: ev && this.l08QuizIdx >= 0 ? ev.quiz[this.l08QuizIdx] ?? null : null,
      },
      l09: {
        openPanel: this.l09Open && this.sees('l09', playerId),
        active: this.l09Active,
        hasDisguise: this.l09HasDisguise,
        wearingMask: this.l09WearingMask,
        suspicion: this.l09Suspicion,
        blown: this.l09Blown,
        gateOpened: this.l09GateOpened,
        diaryHalf,
        diaryPages,
        activeCheck: this.l09CheckIdx >= 0 ? L09_COVER_CHECKS[this.l09CheckIdx] : null,
        stashLooted: this.l09StashLooted,
        prisonersFreed: this.l09PrisonersFreed,
        zhgutTalked: this.l09ZhgutTalked,
        zhgutEscorted: this.l09ZhgutEscorted,
        fuelSabotaged: this.l09FuelSabotaged,
        completed: this.l09Completed,
      },
      l05: {
        openPanel: this.l05Open && this.sees('l05', playerId),
        stage: this.l05Stage,
        x: Math.round(this.l05X * 10) / 10,
        z: Math.round(this.l05Z * 10) / 10,
        yaw: Math.round(this.l05Yaw * 100) / 100,
        waypoint: this.l05Waypoint,
        triesLeft: this.l05TriesLeft,
        passwordsSolved: this.l05PasswordsSolved,
        currentChallenge: curPass.challenge,
        cluesFound: [...this.l05Clues],
        activeEncounter,
        clearedEncounters: [...this.l05Cleared],
        innocentsKilled: this.l05Innocents,
        proofsShown: [...this.l05Proofs],
        outcome: this.l05Outcome,
      },
      l07: {
        openPanel: this.sees('l07', playerId) ? this.l07Panel : 'none',
        activePylonId: this.l07ActivePylon,
        pylons: Object.fromEntries(Object.entries(this.l07Pylons).map(([k, v]) => [k, { ...v }])),
        depoRepaired: this.l07DepoRepaired,
        powerMode: this.l07PowerMode,
        rideActive: this.l07RideActive,
        rideT: Math.round(this.l07RideT * 1000) / 1000,
        rideSpeed: this.l07RideSpeed,
        rideTilt: this.l07RideTilt,
        wagonHp: Math.round(this.l07WagonHp),
        fireLevel: Math.round(this.l07Fire),
        threatsLeft: this.l07Threats,
        roles: { ...this.l07Roles },
        running: this.l07Running,
        owner: this.l07Owner,
        mural: this.l07Mural,
        trainX: Math.round(this.l07TrainX * 10) / 10,
        trainZ: Math.round(this.l07TrainZ * 10) / 10,
        trainYaw: Math.round(this.l07TrainYaw * 100) / 100,
        scheduleText,
      },
      l10: { ...this.efir.view(), openPanel: this.l10Open && this.sees('l10', playerId) },
    };
  }

  sync() {
    for (const pl of this.room.players.values()) {
      pl.client?.send('mednogorsk', this.view(pl.id));
    }
  }

  send(sendFn: (type: string, data: unknown) => void, playerId: string) {
    sendFn('mednogorsk', this.view(playerId));
  }

  // ============================================================================
  // СОХРАНЕНИЕ И ВОССТАНОВЛЕНИЕ (save / restore)
  // ============================================================================

  save(): MednogorskSave {
    return {
      l02: {
        readings: this.l02Readings.map(r => ({ ...r })),
        bunkerOpen: this.l02BunkerOpen,
        az: this.l02Az,
        el: this.l02El,
        locked: this.l02Locked,
        answered: this.l02Answered,
        replyKind: this.l02ReplyKind,
        replyText: this.l02ReplyText,
        signalStage: this.l02SignalStage,
      },
      l08: {
        ownedCards: Object.fromEntries([...this.l08Owned.entries()].map(([k, v]) => [k, [...v]])),
        slots: this.l08Slots.map(s => (s ? { ...s } : null)),
        locked: this.l08Locked,
        reflashesUsed: this.l08Reflashes,
        persona: this.l08Persona,
        quizDone: this.l08QuizDone,
      },
      l09: {
        active: this.l09Active,
        hasDisguise: this.l09HasDisguise,
        wearingMask: this.l09WearingMask,
        suspicion: this.l09Suspicion,
        blown: this.l09Blown,
        gateOpened: this.l09GateOpened,
        insiderId: this.l09InsiderId,
        spotterId: this.l09SpotterId,
        stashLooted: this.l09StashLooted,
        prisonersFreed: this.l09PrisonersFreed,
        zhgutTalked: this.l09ZhgutTalked,
        zhgutEscorted: this.l09ZhgutEscorted,
        fuelSabotaged: this.l09FuelSabotaged,
        completed: this.l09Completed,
      },
      l05: {
        stage: this.l05Stage,
        x: this.l05X,
        z: this.l05Z,
        yaw: this.l05Yaw,
        waypoint: this.l05Waypoint,
        triesLeft: this.l05TriesLeft,
        passwordsSolved: this.l05PasswordsSolved,
        cluesFound: [...this.l05Clues],
        clearedEncounters: [...this.l05Cleared],
        failedEncounters: [...this.l05Failed],
        innocentsKilled: this.l05Innocents,
        proofsShown: [...this.l05Proofs],
        outcome: this.l05Outcome,
      },
      l07: {
        pylons: Object.fromEntries(Object.entries(this.l07Pylons).map(([k, v]) => [k, { stage: v.stage, lift: v.lift, levelOffset: v.levelOffset }])),
        depoRepaired: this.l07DepoRepaired,
        powerMode: this.l07PowerMode,
        running: this.l07Running,
        owner: this.l07Owner,
        mural: this.l07Mural,
      },
      l10: this.efir.save(),
    };
  }

  restore(raw?: MednogorskSave) {
    if (!raw || typeof raw !== 'object') return;
    if (raw.l02) {
      this.l02Readings = Array.isArray(raw.l02.readings) ? raw.l02.readings : [];
      this.l02BunkerOpen = !!raw.l02.bunkerOpen;
      this.l02Az = typeof raw.l02.az === 'number' ? raw.l02.az : OKO_INIT_AZ;
      this.l02El = typeof raw.l02.el === 'number' ? raw.l02.el : OKO_INIT_EL;
      this.l02Locked = !!raw.l02.locked;
      this.l02Answered = !!raw.l02.answered;
      this.l02ReplyKind = raw.l02.replyKind;
      this.l02ReplyText = raw.l02.replyText;
      this.l02SignalStage = typeof raw.l02.signalStage === 'number' ? raw.l02.signalStage : 1;
    }
    if (raw.l08) {
      this.l08Owned = new Map(Object.entries(raw.l08.ownedCards ?? {}));
      this.l08Slots = Array.isArray(raw.l08.slots) && raw.l08.slots.length === ALTYN_SLOTS ? raw.l08.slots : Array(ALTYN_SLOTS).fill(null);
      this.l08Locked = !!raw.l08.locked;
      this.l08Reflashes = Number(raw.l08.reflashesUsed ?? 0);
      this.l08Persona = raw.l08.persona ?? null;
      this.l08QuizDone = !!raw.l08.quizDone;
    }
    if (raw.l09) {
      this.l09Active = !!raw.l09.active;
      this.l09HasDisguise = !!raw.l09.hasDisguise;
      this.l09WearingMask = !!raw.l09.wearingMask;
      this.l09Suspicion = clampSuspicion(Number(raw.l09.suspicion ?? 0));
      this.l09Blown = !!raw.l09.blown;
      this.l09GateOpened = !!raw.l09.gateOpened;
      this.l09InsiderId = raw.l09.insiderId ?? null;
      this.l09SpotterId = raw.l09.spotterId ?? null;
      this.l09StashLooted = !!raw.l09.stashLooted;
      this.l09PrisonersFreed = Number(raw.l09.prisonersFreed ?? 0);
      this.l09ZhgutTalked = !!raw.l09.zhgutTalked;
      this.l09ZhgutEscorted = !!raw.l09.zhgutEscorted;
      this.l09FuelSabotaged = !!raw.l09.fuelSabotaged;
      this.l09Completed = !!raw.l09.completed;
      if (this.l09GateOpened && !this.l09Completed && !this.leg.get('l09_inside')) this.leg.set('l09_inside', true);   // сохранения до флага
    }
    if (raw.l05) {
      this.l05Stage = raw.l05.stage ?? 'idle';
      this.l05X = typeof raw.l05.x === 'number' ? raw.l05.x : VITYAZ_ROUTE[0][0];
      this.l05Z = typeof raw.l05.z === 'number' ? raw.l05.z : VITYAZ_ROUTE[0][1];
      this.l05Yaw = typeof raw.l05.yaw === 'number' ? raw.l05.yaw : 0;
      this.l05Waypoint = Number(raw.l05.waypoint ?? 0);
      // карту раздвинули: сохранённая точка могла остаться на старом маршруте — ставим на ближайший отрезок нового
      const near = VITYAZ_ROUTE.reduce((b, [x, z], i) => { const d = Math.hypot(x - this.l05X, z - this.l05Z); return d < b.d ? { d, i } : b; }, { d: 1e9, i: 0 });
      if (raw.l05.outcome === 'guard_izdelie') { this.l05X = 747; this.l05Z = -14; } else if (near.d > 160 || this.l05Waypoint === 0) { this.l05X = VITYAZ_ROUTE[0][0]; this.l05Z = VITYAZ_ROUTE[0][1]; this.l05Waypoint = 0; }
      this.l05TriesLeft = Number(raw.l05.triesLeft ?? VITYAZ_MAX_TRIES);
      this.l05PasswordsSolved = Number(raw.l05.passwordsSolved ?? 0);
      this.l05Clues = new Set(raw.l05.cluesFound ?? []);
      this.l05Cleared = new Set(raw.l05.clearedEncounters ?? []);
      this.l05Failed = new Set(raw.l05.failedEncounters ?? []);
      this.l05Innocents = Number(raw.l05.innocentsKilled ?? 0);
      this.l05Proofs = new Set(raw.l05.proofsShown ?? []);
      this.l05Outcome = raw.l05.outcome ?? null;
    }
    if (raw.l07) {
      this.initPylons();
      for (const [k, v] of Object.entries(raw.l07.pylons ?? {})) {
        if (this.l07Pylons[k]) this.l07Pylons[k] = { stage: v.stage, lift: v.lift, levelOffset: v.levelOffset, lifterId: null };
      }
      this.l07DepoRepaired = !!raw.l07.depoRepaired;
      this.l07PowerMode = raw.l07.powerMode === 'sun2' ? 'sun2' : 'generators';
      this.l07Running = !!raw.l07.running;
      this.l07Owner = raw.l07.owner ?? null;
      this.l07Mural = raw.l07.mural ?? null;
    }
    if (raw.l10) this.efir.restore(raw.l10);
  }
}
