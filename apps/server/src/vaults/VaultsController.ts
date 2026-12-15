// Единый серверный контроллер 4 убежищ «Купол-Строя»: 156 «Тихий Эфир», 174 «Долгий Счёт», 189 «Чёт-Нечет» и 163 «Сладкий Сон».
// Убежище 67 не затрагивается. Обрабатывает команды 'vaults', терминалы с паролями, сейфы «код или Взлом», контейнеры с хозяином и ВОС,
// задания, парный шлюз 174, Автомат Судьбы и тараканьи бега 189, вход/выход в сон 163, связь слоёв и 5 концовок 163.
import { ITEMS, ENEMIES, DWELLERS, ES, V156, V156_INTERACT, V156_LINKS, V189, V189_INTERACT, V189_LINKS, dwellerPosAt, isBetween, levelAt, setV156Doors, setV189Doors, skillValue, type FlagValue, type Inv } from '@db/shared';
import type { Player, WorldRoom } from '../WorldRoom.ts';
import {
  canSeeStash,
  effectiveScienceReq,
  hasKeycardAccess,
  verifySafeCode,
  verifyTerminalPassword,
  type MsgVaults,
  type SuitId,
  type V156DoorOutcome,
  type V163Outcome,
  type VaultClientCmd,
  type VaultFlags,
  type VaultId,
  type VaultPanelKind,
  type VaultQuestState,
} from '../../../../packages/shared/src/vaults/framework.ts';
import {
  DREAM_DAY_REAL_SEC,
  DREAM_ZONE_OX,
  VAULT_156,
  VAULT_163,
  VAULT_174,
  VAULT_189,
  VAULT_ENTRANCES,
  VAULT_ITEMS,
  VAULT_KEYCARDS,
  VAULT_LOOT_TABLES,
  VAULT_QUESTS,
  vaultContainerById,
  vaultQuestById,
  vaultSafeById,
  vaultTerminalById,
} from '../../../../packages/shared/src/vaults/vaultsData.ts';

interface DreamBodyState {
  playerId: string;
  name: string;
  capsule: number;
  backX: number;
  backZ: number;
  realInv: Inv;
  bodyHp: number;
  bodyMaxHp: number;
  pockets: string[];
  sinceSec: number;
}

/** Что разрешено в полях команд: клиенту не верим, чужое значение отбрасывает всю команду */
const ONE_OF: Record<string, Record<string, readonly unknown[]>> = {
  open_hub: { vault: ['156', '174', '189', '163'] },
  v156_restore_portrait: { scout: ['lapina', 'vetrov', 'garanin'] },
  v156_council: { outcome: ['open', 'ksenia', 'secret'] },
  v174_airlock_enter: { cabin: [0, 1] },
  v174_day_of_count: { approach: ['calm', 'airlock', 'scare'] },
  v174_deck_d: { outcome: ['truth', 'silent', 'blackmail'] },
  v189_automat_choice: { outcome: ['fair', 'fair_quiet', 'rigged_band', 'stolen'] },
  v189_croupier_dispute: { dispute: [1, 2, 3], mode: ['fair', 'clubs', 'bribe'] },
  v189_race_sabotage: { kind: ['feed', 'scare'] },
  v163_exit_dream: { reason: [undefined, 'edge', 'sleep', 'manual'] },
  v163_fire_item: { itemId: ['banner', 'bugle', 'wood', 'matches', 'song'] },
  v163_task_choice: { task: [1, 2, 3, 4, 5], mode: ['do', 'refuse', 'save', 'forgive'] },
  v163_isolate_staff: { staffId: ['ada', 'klava', 'stepan', 'palych'] },
  v163_glitch_node: { node: [0, 1, 2] },
  v163_ending: { ending: ['freed', 'jailed', 'executed', 'tortured', 'collapsed'] },
};
/** Поля-строки и целые числа; со знаком «?» — можно не присылать */
const TEXT: Record<string, readonly string[]> = {
  open_terminal: ['id'], terminal_password: ['id', 'password'], terminal_hack: ['id'], terminal_action: ['id', 'actionId'], open_safe: ['id'], safe_code: ['id', 'code'], safe_pick: ['id'],
  loot_container: ['id'], quest_start: ['questId'], quest_advance: ['questId', 'choice?'], v163_mic_say: ['text'], v163_wallboard_write: ['text'],
};
const WHOLE: Record<string, readonly string[]> = { v189_race_bet: ['runnerId', 'chips'], v189_race_sabotage: ['runnerId'], v163_enter_dream: ['capsule?'], v163_guest_help: ['guestNum'] };
function validCmd(msg: any): boolean {
  const rule = <T,>(t: Record<string, T>): T | undefined => Object.hasOwn(t, msg.do) ? t[msg.do] : undefined;
  const all = (list: readonly string[] | undefined, ok: (v: unknown) => boolean) => (list ?? []).every(f => { const v = msg[f.replace('?', '')]; return (v === undefined && f.endsWith('?')) || ok(v); });
  return Object.entries(rule(ONE_OF) ?? {}).every(([f, ok]) => ok.includes(msg[f])) && all(rule(TEXT), v => typeof v === 'string') && all(rule(WHOLE), v => Number.isSafeInteger(v));
}

export interface VaultsSave {
  flags: VaultFlags;
  unlockedTerminals: string[];
  unlockedSafes: string[];
  lootedContainers: string[];
  quests: Record<string, VaultQuestState>;
  restoredPortraits: string[];
  helpedGuests: number[];
  fireItems: string[];
  isolatedStaff: string[];
  v174DaysLeft: number;
  v174FilterBlocks: number;
  v189YesterdayCode: string;
  v189DisputesDone: number;
  v163ShiftNum: number;
  v163Stress: 0 | 1 | 2 | 3;
}

export class VaultsController {
  flags: VaultFlags = {
    v156_door: 'closed',
    v174_door: 'closed',
    v174_hodok: 'missing',
    v174_deck_d: 'hidden',
    v174_days_left: VAULT_174.defaultCountdownDays,
    v189_automat: 'rigged_spades',
    v189_croupier: 'none',
    v189_yesterday_code: '4712',
    v163_outcome: 'none',
    v163_professor: 'active',
    v163_shift_num: VAULT_163.initialShiftNum,
    v163_stress: 0,
    v163_badges: 0,
    v163_perk_xp_pct: 0,
  };

  unlockedTerminals = new Set<string>();
  unlockedSafes = new Set<string>();
  lootedContainers = new Set<string>();
  quests: Record<string, VaultQuestState> = {};

  // Индивидуальная открытая панель на игрока
  private panels = new Map<string, { kind: VaultPanelKind; vault: VaultId; targetId?: string }>();
  private notes = new Map<string, string>();

  // 156
  private restoredPortraits = new Set<string>();
  private councilVotes = new Map<string, V156DoorOutcome>();
  // Убежище 156 в мире (В1): часы контроллера, засов портрета (кнопка + лампа), «Юры нет у пульта», зеркало флагов в миссию
  private v156T = 0;
  private v156Button = -99;
  private v156Lamp = -99;
  private v156YuraAway = -99;
  private v156MirrorT = 0;

  // 174
  private v174DaysLeft = VAULT_174.defaultCountdownDays;
  private v174LastDaySynced = 1;
  private v174Cabins: [string | null, string | null] = [null, null];
  private v174Wash = new Map<string, number>();
  private v174ValveHolder: string | null = null;
  private v174FilterBlocks = 0;

  // 189
  private v189YesterdayCode = '4712';
  private v189LastDraw: MsgVaults['v189']['lastDraw'] = null;
  private v189DisputesDone = 0;
  private v189Bets = new Map<string, { runnerId: number; chips: number }>();
  private v189Boosted = new Set<number>();
  private v189Scared = new Set<number>();
  private v189LastRaceWinner: MsgVaults['v189']['races']['lastWinner'] = null;
  private v189Banned = new Set<string>();
  private v189SyndicateVotes = new Map<string, boolean>();
  // Убежище 189 в мире (В4): часы, досмотр «банкомётов», номера, барабан, ночной налёт, бетонный ярус
  private v189T = 0;
  private v189MirrorT = 0;
  private v189HealT = 0;
  private v189DrawDay = -1;
  /** Сдали оружие на рамке (в ярусах 1–2 не стреляют) */
  private v189Disarmed = new Set<string>();
  /** Пронесли ствол и попались: сколько раз выводили сетью; до какого дня бан */
  private v189Strikes = new Map<string, number>();
  private v189BanUntil = new Map<string, number>();
  /** Номер гостиницы игрока (снят рулеткой) */
  private v189Rooms = new Map<string, string>();
  private v189PieDay = new Map<string, number>();
  private v189Drum: { by: string; t: number } | null = null;
  private v189HeistIds: number[] = [];
  private v189T3Ids: number[] = [];

  // 163
  private dreamers = new Map<string, DreamBodyState>();
  private dreamClockSec = 7 * 60; // Начало смены в 07:00 (24 реальных мин = 24 игровых часа: 1 мин реала = 1 час сна)
  private dutyNpcId = 'stepan';
  private dutyRotateTimer = 75;
  private helpedGuests = new Set<number>();
  private fireItems = new Set<string>();
  private isolatedStaff = new Set<string>();
  private glitchActive = false;
  private glitchNodes: [boolean, boolean, boolean] = [true, true, true];
  private micFeed: { who: string; text: string; at: number }[] = [];
  private wallboardFeed: { who: string; text: string; at: number }[] = [];
  private collapseVotes = new Map<string, boolean>();
  private p5Votes = new Map<string, boolean>();

  constructor(private room: WorldRoom) {
    for (const q of VAULT_QUESTS) {
      this.quests[q.id] = { id: q.id, vault: q.vault, stage: 0, status: 'available' };
    }
  }

  /** Игрок находится внутри симуляции сна Убежища 163 (запрещает оружие и урон) */
  isInDream(playerId: string): boolean {
    return this.dreamers.has(playerId);
  }

  /** Текущие множители физики сна (настроение Кречета 0..3) */
  dreamPhysics(): { grav: number; jump: number; speed: number } {
    const stress = (this.flags.v163_stress ?? 0) as 0 | 1 | 2 | 3;
    const e = VAULT_163.stressEffects[stress];
    return { grav: e.grav, jump: e.jump, speed: e.speed };
  }

  /** Нанести урон реальному телу игрока, пока он лежит в капсуле 163; при <=50% ХП — выброс из сна */
  damageDreamBody(playerId: string, dmg: number): boolean {
    const d = this.dreamers.get(playerId);
    if (!d || dmg <= 0) return false;
    d.bodyHp = Math.max(1, d.bodyHp - dmg);
    const p = this.room.players.get(playerId);
    if (d.bodyHp <= d.bodyMaxHp * 0.5) {
      if (p) this.exitDream(p, 'hurt');
      return true;
    }
    this.sync(playerId);
    return false;
  }

  /** Быстрая точка входа из обработчика взаимодействий E для VAULT_INTERACT */
  onInteract(p: Player, interactId: string): boolean {
    if (interactId.startsWith('vault_156_') || interactId === 'v156c_council') return this.v156Interact(p, interactId);
    if (interactId === 'vault_174_door') { this.openPanel(p, 'vault_hub', '174'); return true; }
    if (interactId === 'vault_174_cabin_a') { this.enterAirlockCabin(p, 0); return true; }
    if (interactId === 'vault_174_cabin_b') { this.enterAirlockCabin(p, 1); return true; }
    if (interactId.startsWith('vault_189_')) return this.v189Interact(p, interactId);
    if (interactId === 'vault_163_dome') { this.openPanel(p, 'vault_hub', '163'); return true; }
    if (interactId === 'vault_163_capsule') { this.openPanel(p, 'dream163', '163'); return true; }
    return false;
  }

  /** Главный обработчик сетевых команд клиента ('vaults') */
  on(p: Player, msg: VaultClientCmd): void {
    if (!msg || typeof msg !== 'object' || typeof msg.do !== 'string' || !validCmd(msg)) return;
    this.notes.delete(p.id);
    if (!this.v156Near(p, msg) || !this.v189Near(p, msg)) return;

    switch (msg.do) {
      case 'open_hub':
        this.openPanel(p, 'vault_hub', msg.vault);
        return;
      case 'close_panel':
        this.panels.delete(p.id);
        this.sync(p.id);
        return;
      case 'open_terminal': {
        const term = vaultTerminalById(msg.id);
        if (!term) return;
        this.openPanel(p, 'terminal', term.vault, term.id);
        return;
      }
      case 'terminal_password':
        this.tryTerminalPassword(p, msg.id, msg.password);
        return;
      case 'terminal_hack':
        this.tryTerminalHack(p, msg.id);
        return;
      case 'terminal_action':
        this.runTerminalAction(p, msg.id, msg.actionId);
        return;
      case 'open_safe': {
        const safe = vaultSafeById(msg.id);
        if (!safe) return;
        this.openPanel(p, 'safe', safe.vault, safe.id);
        return;
      }
      case 'safe_code':
        this.trySafeCode(p, msg.id, msg.code);
        return;
      case 'safe_pick':
        this.trySafePick(p, msg.id);
        return;
      case 'loot_container':
        this.tryLootContainer(p, msg.id);
        return;
      case 'quest_start':
        this.startQuest(p, msg.questId);
        return;
      case 'quest_advance':
        this.advanceQuest(p, msg.questId, msg.choice);
        return;
      // 156
      case 'v156_switch_radio':
        this.v156TryRadio(p);
        return;
      case 'v156_restore_portrait':
        this.v156Board(p, msg.scout);
        return;
      case 'v156_council':
        this.note(p, 'Совет созывают у стола в атриуме Убежища 156: положите на стол хотя бы одну улику.');
        this.sync(p.id);
        return;
      // 174
      case 'open_airlock174':
        this.openPanel(p, 'airlock174', '174');
        return;
      case 'v174_airlock_enter':
        this.enterAirlockCabin(p, msg.cabin);
        return;
      case 'v174_airlock_leave':
        this.leaveAirlock(p);
        return;
      case 'v174_airlock_wash':
        this.washInAirlock(p);
        return;
      case 'v174_filter_valve':
        this.v174ValveHolder = msg.hold ? p.id : (this.v174ValveHolder === p.id ? null : this.v174ValveHolder);
        this.note(p, msg.hold ? 'Вы держите вентиль давления — напарник может менять блоки фильтра!' : 'Вентиль отпущен.');
        this.sync();
        return;
      case 'v174_filter_block':
        this.v174ReplaceFilterBlock(p);
        return;
      case 'v174_day_of_count':
        this.v174DayOfCount(p, msg.approach);
        return;
      case 'v174_deck_d':
        this.v174DeckDChoice(p, msg.outcome);
        return;
      // 189
      case 'open_automat189':
        this.openPanel(p, 'automat189', '189');
        return;
      case 'v189_pull_automat':
        this.v189PullAutomat(p);
        return;
      case 'v189_automat_choice':
        if (msg.outcome !== 'stolen' || !this.flags.v189_sell_offered) { this.note(p, 'Судьбу Автомата решают у него самого: собрание жителей, кулачок вдвоём через сервисную панель или сделка с «Тузом» в баре.'); this.sync(p.id); return; }
        this.v189AutomatOutcome(p, msg.outcome);
        return;
      case 'v189_croupier_dispute':
        this.v189ResolveDispute(p, msg.dispute, msg.mode);
        return;
      case 'open_races189':
        this.openPanel(p, 'races189', '189');
        return;
      case 'v189_race_bet':
        this.v189PlaceBet(p, msg.runnerId, msg.chips);
        return;
      case 'v189_race_sabotage':
        this.v189SabotageRunner(p, msg.runnerId, msg.kind);
        return;
      case 'v189_race_run':
        this.v189RunRace(p);
        return;
      // 163
      case 'open_dream163':
        this.openPanel(p, 'dream163', '163');
        return;
      case 'v163_enter_dream':
        this.enterDream(p, msg.capsule);
        return;
      case 'v163_exit_dream':
        this.exitDream(p, msg.reason ?? 'manual');
        return;
      case 'v163_guest_help':
        this.v163HelpGuest(p, msg.guestNum);
        return;
      case 'v163_fire_item':
        this.v163CollectFireItem(p, msg.itemId);
        return;
      case 'v163_task_choice':
        this.v163TaskChoice(p, msg.task, msg.mode);
        return;
      case 'v163_isolate_staff':
        this.v163IsolateStaff(p, msg.staffId);
        return;
      case 'v163_trigger_glitch':
        this.triggerGlitch();
        return;
      case 'v163_glitch_node':
        this.v163FixGlitchNode(p, msg.node);
        return;
      case 'v163_mic_say':
        this.v163MicSay(p, msg.text);
        return;
      case 'v163_wallboard_write':
        this.v163WallboardWrite(p, msg.text);
        return;
      case 'v163_ending':
        this.v163SetEnding(p, msg.ending);
        return;
    }
  }

  /** Тик сервера (вызывается из WorldRoom) */
  step(dt: number): void {
    // 0. Убежище 156: свои часы и зеркало флагов в миссию (двери, жители, совет)
    this.v156T += dt;
    this.v156MirrorT -= dt;
    if (this.v156MirrorT <= 0) { this.v156MirrorT = 0.5; this.mirror156(); }
    this.v189Step(dt);
    // 1. Синхронизация обратного отсчёта Убежища 174 с часами долины
    if (this.room.worldDay !== this.v174LastDaySynced) {
      const diff = Math.max(0, this.room.worldDay - this.v174LastDaySynced);
      this.v174LastDaySynced = this.room.worldDay;
      if (this.flags.v174_door === 'closed' && this.v174DaysLeft > 0) {
        this.v174DaysLeft = Math.max(0, this.v174DaysLeft - diff);
        this.flags.v174_days_left = this.v174DaysLeft;
        if (this.v174DaysLeft === 0) {
          this.say('Скала Тишь (174)', 'Табло Убежища 174 обнулилось! Наступил День Счёта — гермодверь готова открыться.');
        }
      }
      // В Убежище 189 каждый игровой день обновляется код со вчерашнего билета
      const code = String(1000 + ((this.room.worldDay * 733 + 189) % 8999));
      this.v189YesterdayCode = code;
      this.flags.v189_yesterday_code = code;
      this.v189Banned.clear();
      this.sync();
    }

    // 2. Душ дезактивации в кабинах 174
    if (this.v174Wash.size > 0) {
      let changed = false;
      for (const [pid, left] of [...this.v174Wash.entries()]) {
        const next = Math.max(0, left - dt);
        const pl = this.room.players.get(pid);
        if (pl && pl.rads > 0) {
          pl.rads = Math.max(0, pl.rads - 20 * dt);
          this.room.syncRadHp(pl);
        }
        if (next <= 0) {
          this.v174Wash.delete(pid);
          if (pl) this.note(pl, 'Ледяной душ окончен — дозиметр зелёный!');
          changed = true;
        } else {
          this.v174Wash.set(pid, next);
        }
      }
      if (changed) this.sync();
    }

    // 3. Часы сна Убежища 163 (идут только когда во сне есть хотя бы один игрок)
    if (this.dreamers.size > 0) {
      this.dreamClockSec += dt;
      // Полный день сна = 24 реальных минуты (1440 с) → в 22:00 (22 * 60 = 1320 с) перезапуск смены
      if (this.dreamClockSec >= DREAM_DAY_REAL_SEC) {
        this.resetDreamShift();
      }
      // Переход повязки «Дежурного» каждые 60–90 с (НИКОГДА на Дудкина и не на отведённый персонал!)
      if (this.flags.v163_professor === 'active') {
        this.dutyRotateTimer -= dt;
        if (this.dutyRotateTimer <= 0) {
          this.dutyRotateTimer = 60 + Math.random() * 30;
          this.rotateDutyArmband();
        }
      }
    }
  }

  // ——— Терминалы (В0) ———
  private tryTerminalPassword(p: Player, id: string, password: string) {
    const term = vaultTerminalById(id);
    if (!term) return;
    if (this.unlockedTerminals.has(id)) { this.sync(p.id); return; }
    if (verifyTerminalPassword(term, password)) {
      this.unlockedTerminals.add(id);
      this.applyTerminalEntryFlags(term);
      this.room.giveXp(25, `Терминал: ${term.name} (пароль)`);
      this.note(p, `Доступ разрешён по паролю «${term.password}».`);
      this.sync();
      this.room.saveAll();
    } else {
      this.note(p, `Неверный пароль. Подсказка: ${term.passwordHint}.`);
      this.sync(p.id);
    }
  }

  private tryTerminalHack(p: Player, id: string) {
    const term = vaultTerminalById(id);
    if (!term) return;
    if (this.unlockedTerminals.has(id)) { this.sync(p.id); return; }
    const req = effectiveScienceReq(term, p.inv);
    const sci = skillValue(p.profile, 'Наука');
    if (sci < req) {
      this.note(p, `Недостаточно Науки (${sci}/${req}). Можно ввести пароль из мира: ${term.passwordHint}.`);
      this.sync(p.id);
      return;
    }
    this.unlockedTerminals.add(id);
    this.applyTerminalEntryFlags(term);
    this.room.giveXp(30, `Взлом терминала: ${term.name}`);
    this.note(p, `Терминал взломан (Наука ${sci} ≥ ${req}).`);
    this.sync();
    this.room.saveAll();
  }

  private applyTerminalEntryFlags(term: NonNullable<ReturnType<typeof vaultTerminalById>>) {
    for (const e of term.entries) {
      if (e.unlockFlag) this.setFlag(e.unlockFlag as keyof VaultFlags, true);
    }
  }

  private runTerminalAction(p: Player, termId: string, actionId: string) {
    const term = vaultTerminalById(termId);
    if (!term || !this.unlockedTerminals.has(termId)) {
      this.note(p, 'Сначала разблокируйте терминал (Наука или пароль).');
      this.sync(p.id);
      return;
    }
    const act = term.actions.find(a => a.id === actionId);
    if (!act) return;
    if (act.reqFlag && !this.flags[act.reqFlag as keyof VaultFlags]) {
      this.note(p, 'Действие заблокировано: не выполнено предварительное условие.');
      this.sync(p.id);
      return;
    }
    if (act.id === 'live_radio') {   // живой эфир — только тумблером в радиорубке, при Юре не выйдет
      this.v156TryRadio(p);
      return;
    }
    if (act.doneFlag) this.setFlag(act.doneFlag as keyof VaultFlags, true);
    if (act.id === 'open_archive_door') this.v156PortraitOpened(p);
    this.say(term.name, `${p.name}: выполнено — «${act.label}».`);
    this.note(p, `Выполнено: ${act.label}.`);
    this.sync();
    this.room.saveAll();
  }

  // ——— Сейфы «Взлом ИЛИ код» (В0) ———
  private trySafeCode(p: Player, id: string, code: string) {
    const safe = vaultSafeById(id);
    if (!safe) return;
    if (this.unlockedSafes.has(id)) { this.sync(p.id); return; }
    if (verifySafeCode(safe, code, this.v189YesterdayCode)) {
      this.openSafeReward(p, safe, 'коду');
    } else {
      this.note(p, `Неверный код. Где искать: ${safe.codeSource}.`);
      this.sync(p.id);
    }
  }

  private trySafePick(p: Player, id: string) {
    const safe = vaultSafeById(id);
    if (!safe) return;
    if (this.unlockedSafes.has(id)) { this.sync(p.id); return; }
    const lp = skillValue(p.profile, 'Взлом');
    if (lp < safe.lockpickReq) {
      this.note(p, `Недостаточно Взлома (${lp}/${safe.lockpickReq}). Можно открыть кодом: ${safe.codeSource}.`);
      this.sync(p.id);
      return;
    }
    this.openSafeReward(p, safe, `Взлому ${lp}`);
  }

  private openSafeReward(p: Player, safe: NonNullable<ReturnType<typeof vaultSafeById>>, how: string) {
    this.unlockedSafes.add(safe.id);
    const loot: Inv = { ...safe.fixed };
    if (safe.randomTable) this.rollTableInto(loot, safe.randomTable);
    this.giveVaultItems(p, loot, safe.name);
    if (safe.unlockFlag) this.setFlag(safe.unlockFlag as keyof VaultFlags, true);
    if (safe.id === 'safe_163_banner') this.fireItems.add('banner');
    this.room.giveXp(40, `Сейф: ${safe.name}`);
    this.note(p, `Сейф «${safe.name}» открыт по ${how}!`);
    this.sync();
    this.room.saveAll();
  }

  // ——— Контейнеры с хозяином, замком и тайником по ВОС (В0 / П14) ———
  private tryLootContainer(p: Player, id: string) {
    const c = vaultContainerById(id);
    if (!c) return;
    if (this.lootedContainers.has(id)) {
      this.note(p, 'Контейнер уже пуст.');
      this.sync(p.id);
      return;
    }
    const per = p.profile.stats['ВОС'] ?? 5;
    if (!canSeeStash(c, per, this.flags)) {
      this.note(p, `Тайник скрыт: требуется Восприятие ${c.perReq} (у вас ${per}) или подсказка.`);
      this.sync(p.id);
      return;
    }
    // Проверка замка / ключа / ключ-карты
    const hasKey = !!(c.key && (p.inv[c.key] ?? 0) > 0);
    const hasCard = !!(c.keycard && hasKeycardAccess(p.inv, c.vault, c.keycard, VAULT_KEYCARDS));
    const hasSkill = !!(c.lock && skillValue(p.profile, c.lock.skill) >= c.lock.req);
    if ((c.lock || c.key || c.keycard) && !hasKey && !hasCard && !hasSkill) {
      const reqs: string[] = [];
      if (c.lock) reqs.push(`${c.lock.skill} ${c.lock.req}`);
      if (c.keycard) reqs.push(`ключ-карта (${c.keycard})`);
      if (c.key) reqs.push(`ключ ${c.key}`);
      this.note(p, `Заперто: требуется ${reqs.join(' или ')}.`);
      this.sync(p.id);
      return;
    }
    // Проверка преступления: кража у хозяина или вскрытие склада НЗ 174 до Дня Счёта
    if (c.crimeBeforeFlag && !this.flags[c.crimeBeforeFlag as keyof VaultFlags]) {
      this.setFlag(`v${c.vault}_alarm` as keyof VaultFlags, true);
      this.say(`Убежище ${c.vault}`, `ТРЕВОГА! ${p.name} вскрыл «${c.name}» раньше срока!`);
    } else if (c.owner) {
      this.note(p, `Взято чужое имущество (владелец: ${c.owner}) — будьте осторожны со свидетелями.`);
      const towns = this.room.mission?.towns;
      if (c.vault === '156' && towns) { const w = towns.witness(p, 'v156'); if (w) towns.setWanted('v156', w); }
      if (c.vault === '189' && towns) { const w = towns.witness(p, 'v189'); if (w) towns.setWanted('v189', w); }
    }
    if (id === 'c156_reel_crate') this.setFlag('v156_clue_reel', true);
    if (id === 'c189_sema_stash') this.setFlag('v189_clue_debt', true);
    this.lootedContainers.add(id);
    const loot: Inv = { ...c.fixed };
    if (c.randomTable) this.rollTableInto(loot, c.randomTable);
    this.giveVaultItems(p, loot, c.name);
    this.room.giveXp(20, `Находка: ${c.name}`);
    this.sync();
    this.room.saveAll();
  }

  // ——— Задания 4 убежищ ———
  private startQuest(p: Player, questId: string) {
    const def = vaultQuestById(questId);
    if (!def) return;
    const st = this.quests[questId] ?? { id: questId, vault: def.vault, stage: 0, status: 'available' as const };
    if (st.status === 'done') return;
    st.status = 'active';
    st.stage = Math.max(1, st.stage);
    this.quests[questId] = st;
    this.say(`Убежище ${def.vault}`, `Начато задание «${def.title}»: ${def.summary}`);
    this.sync();
    this.room.saveAll();
  }

  private advanceQuest(p: Player, questId: string, choice?: string) {
    const def = vaultQuestById(questId);
    if (!def) return;
    if (def.vault === '156' || def.vault === '189') { this.note(p, `Задания Убежища ${def.vault} идут сами: делайте дело внутри убежища.`); this.sync(p.id); return; }
    const st = this.quests[questId] ?? { id: questId, vault: def.vault, stage: 0, status: 'available' as const };
    if (st.status === 'done') return;
    st.status = 'active';
    st.stage += 1;
    if (st.stage >= def.steps.length) {
      const outcome = choice || def.outcomes[0]?.id || 'done';
      this.completeQuest(questId, outcome);
      this.applyQuestOutcomeSideEffects(p, questId, outcome);
    } else {
      this.quests[questId] = st;
      this.note(p, `Этап задания «${def.title}»: ${def.steps[st.stage - 1]}`);
    }
    this.sync();
    this.room.saveAll();
  }

  private completeQuest(questId: string, outcome: string) {
    const def = vaultQuestById(questId);
    if (!def) return;
    const prev = this.quests[questId];
    if (prev?.status === 'done') return;
    this.quests[questId] = { id: questId, vault: def.vault, stage: def.steps.length, status: 'done', outcome };
    this.room.giveXp(def.main ? 120 : 60, `Убежище ${def.vault}: ${def.title}`);
  }

  private applyQuestOutcomeSideEffects(p: Player, questId: string, outcome: string) {
    if (questId === 'q156_bullies') this.setFlag('v156_bullies', true);
    if (questId === 'q156_coffee') { this.setFlag('v156_coffee', true); this.giveVaultItems(p, { v156_pie: 2 }, 'Повар Тамара'); }
    if (questId === 'q156_soil') this.setFlag('v156_soil', true);
    if (questId === 'q174_hodok') { this.setFlag('v174_hodok', 'escorted'); this.giveVaultItems(p, { v174_filter_heart: 1 }, 'Экспедиция ходока'); }
    if (questId === 'q174_exile') this.setFlag('v174_hodok', (outcome as VaultFlags['v174_hodok']) || 'returned');
    if (questId === 'q174_post') this.setFlag('v174_mail', true);
    if (questId === 'q189_concrete') { this.setFlag('v189_concrete', true); this.say('Убежище 189', 'Фрол починил реактор — в крыле Треф впервые загорелся тёплый свет!'); }
    if (questId === 'q189_ace') this.setFlag('v189_syndicate', outcome === 'heist');
    if (questId === 'q163_arrival') this.setFlag('v163_arrival', true);
  }

  // ——— Убежище 156: «Вечер новостей», портреты 2237, совет «Открыть дверь» ———
  private v156SwitchRadio(p: Player) {
    this.setFlag('v156_news', true);
    this.completeQuest('q156_news', 'live');
    this.say('DJ Кривой Лёня', `Привет Убежищу 156! ${p.name} переключил вас с пыльных бобин на живую «Волну Пустоши»!`);
    this.sync();
    this.room.saveAll();
  }

  private v156RestorePortrait(p: Player, scout: 'lapina' | 'vetrov' | 'garanin') {
    this.restoredPortraits.add(scout);
    const info = VAULT_156.scouts2237.find(s => s.id === scout);
    this.note(p, `На Доску почёта возвращено имя: ${info?.name ?? scout} (${this.restoredPortraits.size}/3).`);
    if (this.restoredPortraits.size >= 3) {
      this.setFlag('v156_portraits', true);
      this.completeQuest('q156_portraits', 'restored');
      this.say('Дед Захар', 'Все три портрета 2237 года вернулись на Доску почёта! Мама, тебя снова помнят…');
    }
    this.sync();
    this.room.saveAll();
  }

  private v156Council(p: Player | undefined, outcome: Exclude<V156DoorOutcome, 'closed'>) {
    if (this.flags.v156_door !== 'closed') return;   // совет уже решил
    if (p) this.councilVotes.set(p.id, outcome);
    this.setFlag('v156_door', outcome);
    this.completeQuest('q156_door', outcome);
    if (outcome === 'open') {
      this.setFlag('v156_gate_open', true);
      this.say('Убежище 156', 'Гермодверь 156 открыта! Дед Захар выходит первым, а Тамара открывает столовую в Сухом Ключе.');
    } else if (outcome === 'ksenia') {
      this.setFlag('v156_gate_open', true);
      this.say('Ксения Вершинина', 'Отец ушёл в отставку. Мы будем открывать дверь постепенно — по дню в неделю.');
    } else {
      const to = p ?? [...this.room.players.values()][0];
      if (to) this.giveVaultItems(to, { caps: 300 }, 'Смотритель Вершинин');
      this.say('Платон Вершинин', 'Тайна сохранена. Отряд становится нашим новым торговым связным у люка в овраге (+300 крышек).');
    }
    this.sync();
    this.room.saveAll();
  }

  // ——— Убежище 156 в мире (В1): точки E, двери, лестницы, эфир, Доска почёта, исходы разговоров ———
  /** Точка E внутри или у Убежища 156 (точки — vaults/v156.ts) */
  private v156Interact(p: Player, id: string): boolean {
    const link = V156_LINKS[id];
    if (link?.container) { this.tryLootContainer(p, link.container); return true; }
    if (link?.terminal) { this.openPanel(p, 'terminal', '156', link.terminal); return true; }
    if (link?.safe) { this.openPanel(p, 'safe', '156', link.safe); return true; }
    const stair = V156.stairs[id];
    if (stair) { this.room.mission?.teleport(p, stair.to); return true; }
    const f = this.flags;
    switch (id) {
      case 'vault_156_door': {   // гермодверь снаружи: открыта — внутрь, в шлюз; закрыта — домофон
        if (this.v156GateOpen()) { this.room.mission?.teleport(p, V156.gateIn); this.note(p, 'Шлюз Убежища 156. Гермоворота открыты.'); this.sync(p.id); }
        else this.openPanel(p, 'vault_hub', '156');
        return true;
      }
      case 'vault_156_hatch': {
        const per = p.profile.stats['ВОС'] ?? 5;
        if (per < 5 && !f.v156_mitrich_hint && !f.v156_found) {
          this.deny(p, id, 'В кустах оврага что-то гудит, но люка не видно (нужно ВОС 5 или слух от деда Митрича).');
          return true;
        }
        if (!f.v156_found) {
          this.setFlag('v156_found', true);
          const q = this.quests.q156_voices; if (q && q.status !== 'done') { q.status = 'active'; q.stage = Math.max(q.stage, 2); }
          this.say('Убежище 156', `${p.name} нашёл в кустах люк. Снизу пахнет сыростью и… кофе?`);
        }
        this.room.mission?.teleport(p, V156.pipeIn);
        if (!f.v156_bats) {   // гнездо в трубе: летучие мыши вместо кротокрысов (модели кротокрыса пока нет)
          this.setFlag('v156_bats', true);
          for (const [x, z] of V156.bats) this.room.spawnAt(ENEMIES.bat, x, z);
        }
        this.sync();
        return true;
      }
      case 'vault_156_pipe_hatch': this.room.mission?.teleport(p, V156.ravine); return true;
      case 'vault_156_exit': this.room.mission?.teleport(p, V156.surfaceDoor); return true;
      case 'vault_156_vent': this.room.mission?.teleport(p, V156.ventOut); this.note(p, 'Решётка вентшахты поддалась: вы в овраге.'); this.sync(p.id); return true;
      case 'vault_156_archive_button':
      case 'vault_156_archive_lamp': {
        if (f.v156_archive_unlocked) { this.note(p, 'Засов портрета уже снят.'); this.sync(p.id); return true; }
        if (id === 'vault_156_archive_button') this.v156Button = this.v156T; else this.v156Lamp = this.v156T;
        const win = this.room.players.size > 1 ? V156.portraitWindow : V156.portraitWindowSolo;
        if (Math.abs(this.v156Button - this.v156Lamp) <= win) { this.v156PortraitOpened(p); return true; }
        this.note(p, id === 'vault_156_archive_button' ? 'Щелчок под столом… и тишина. Похоже, нужно одновременно с чем-то ещё.' : 'Зелёная лампа мигнула. Где-то щёлкнуло и стихло.');
        this.sync(p.id);
        return true;
      }
      case 'vault_156_portrait': {
        if (f.v156_archive_unlocked) { this.note(p, 'Портрет первого смотрителя повёрнут: проход между архивом и кабинетом открыт.'); this.sync(p.id); }
        else this.deny(p, id, 'Портрет не поддаётся: засов открывают из архива.');
        return true;
      }
      case 'vault_156_receiver': {
        if (!f.v156_cloth) { this.setFlag('v156_cloth', true); this.note(p, 'Под тряпкой — живой приёмник. В наушниках: «…это «Волна Пустоши», с вами Кривой Лёня!»'); this.sync(); }
        else { this.note(p, 'Приёмник шипит «Волной Пустоши». Осталось переключить тумблер эфира атриума.'); this.sync(p.id); }
        return true;
      }
      case 'vault_156_toggle': this.v156TryRadio(p); return true;
      case 'vault_156_board': this.v156Board(p); return true;
      case 'vault_156_gate': {
        if (this.v156GateOpen()) { this.note(p, 'Гермоворота «156» открыты.'); this.sync(p.id); return true; }
        if (f.v156_door === 'open' || f.v156_door === 'ksenia' || f.v156_door_unlocked) {
          this.setFlag('v156_gate_open', true);
          this.say('Убежище 156', 'Гермоворота «156» с воем уходят в стену. Впервые за двести лет.');
          this.mirror156(); this.sync(); this.room.saveAll();
        } else this.deny(p, id, 'Пульт заблокирован смотрителем. Открыть ворота может только решение совета.');
        return true;
      }
      case 'vault_156_mirror': return false;   // зеркало парикмахерской — обычная смена причёски
      case 'vault_156_soil': {
        if ((p.inv.v156_soil_bag ?? 0) > 0) { this.deny(p, id, 'Мешок уже полон.'); return true; }
        this.giveVaultItems(p, { v156_soil_bag: 1 }, 'Овраг у люка');
        this.note(p, 'Живая земля: червяк, корешки, запах дождя. Оля будет счастлива.'); this.sync(p.id);
        return true;
      }
    }
    return false;
  }

  /** Гермоворота изнутри открыты (решение совета или пульт) */
  private v156GateOpen() { const d = this.flags.v156_door; return !!this.flags.v156_gate_open || d === 'open' || d === 'ksenia'; }

  /** Засов портрета снят: проход архив ↔ кабинет, «Голоса из оврага» пройдены */
  private v156PortraitOpened(p: Player) {
    this.setFlag('v156_archive_unlocked', true);
    this.completeQuest('q156_voices', 'found');
    this.say('Убежище 156', `Засов щёлкнул: портрет первого смотрителя повернулся. ${p.name} — в кабинете Вершинина.`);
    this.mirror156(); this.sync(); this.room.saveAll();
  }

  /** «Вечер новостей»: тряпка снята, вечер, Юры нет у пульта (занят разговором с напарником, ушёл к Тамаре или спит) */
  private v156TryRadio(p: Player) {
    const f = this.flags;
    if (f.v156_news) { this.note(p, 'Атриум уже слушает «Волну Пустоши».'); this.sync(p.id); return; }
    if (!f.v156_cloth) { this.deny(p, 'vault_156_toggle', 'Тумблер переключает эфир на… бобину хрипов. Где-то должен быть живой приёмник.'); return; }
    if (!isBetween(this.room.worldTime, V156.newsFrom, V156.newsTo)) { this.deny(p, 'vault_156_toggle', `Атриум слушает эфир только вечером (${V156.newsFrom}–${V156.newsTo}). Сейчас там пусто.`); return; }
    const yura = DWELLERS.find(d => d.id === 'v156_ogarkov')!, at = dwellerPosAt(yura, this.room.worldTime);
    const dlg = this.room.mission?.dlg;
    const busy = !!dlg && dlg.npc === 'v156_ogarkov' && dlg.speaker !== p.id;
    const away = this.v156YuraAway > this.v156T || Math.hypot(at.x - 1555.2, at.z - 9) > 4;
    if (!busy && !away) { this.deny(p, 'vault_156_toggle', 'Юра хлопает вас по руке: «Эй! Это мой пульт!» Нужно, чтобы кто-то его отвлёк.'); return; }
    this.v156SwitchRadio(p);
  }

  /** Доска почёта: вернуть имена тех разведчиков 2237, для кого есть доказательство */
  private v156Board(p: Player, only?: 'lapina' | 'vetrov' | 'garanin') {
    const have = (id: string) => [...this.room.players.values()].some(o => (o.inv[id] ?? 0) > 0 && Math.hypot(o.s.x - p.s.x, o.s.z - p.s.z) < 8);
    const proof: Record<'lapina' | 'vetrov' | 'garanin', boolean> = { lapina: have('v156_scout_badge'), vetrov: have('v156_medcard'), garanin: !!this.flags.v156_clue_2237 };
    const todo = (Object.keys(proof) as (keyof typeof proof)[]).filter(k => proof[k] && !this.restoredPortraits.has(k) && (!only || only === k));
    if (!todo.length) {
      const left = VAULT_156.scouts2237.filter(s => !this.restoredPortraits.has(s.id)).map(s => `${s.name} — ${s.source}`);
      this.note(p, left.length ? `Пустые рамки. Нужны доказательства: ${left.join('; ')}.` : 'Все три портрета на месте.');
      this.sync(p.id);
      return;
    }
    for (const k of todo) this.v156RestorePortrait(p, k);
  }

  /** Исход разговора с жителем 156 (концовки v156_* из V156_DIALOGS, их передаёт Towns.endDialog) */
  v156DialogEnd(end: string, sp: Player | undefined) {
    const take = (p: Player, id: string) => { if ((p.inv[id] ?? 0) <= 0) return false; p.inv[id] -= 1; if (p.inv[id] <= 0) delete p.inv[id]; this.room.sendInv(p); return true; };
    switch (end) {
      case 'v156_mitrich_hint': {
        this.setFlag('v156_mitrich_hint', true);
        const q = this.quests.q156_voices; if (q && q.status === 'available') { q.status = 'active'; q.stage = 1; }
        break;
      }
      case 'v156_ksenia_hint': case 'v156_dymov_ok': case 'v156_zahar_hint': case 'v156_tamara_hint': this.setFlag(end, true); break;
      case 'v156_yura_away': this.v156YuraAway = this.v156T + V156.yuraAway; this.say('Радист Юра', 'Минутку! Никому не трогать пульт!'); break;
      case 'v156_medcard':
        if (sp && !this.flags.v156_medcard_given) { this.setFlag('v156_medcard_given', true); this.giveVaultItems(sp, { v156_medcard: 1 }, 'Доктор Белова'); }
        break;
      case 'v156_coffee_give':
        if (sp && this.quests.q156_coffee?.status !== 'done') {
          if (!take(sp, 'v156_coffee')) { this.note(sp, 'Кофе у вас нет. Банка «Утро» есть в мешке с мукой у Тамары… или в НЗ смотрителя.'); break; }
          this.completeQuest('q156_coffee', 'done'); this.applyQuestOutcomeSideEffects(sp, 'q156_coffee', 'done');
        }
        break;
      case 'v156_soil_give':
        if (sp && this.quests.q156_soil?.status !== 'done') {
          if (!take(sp, 'v156_soil_bag')) { this.note(sp, 'Мешка земли у вас нет: живая земля — в овраге у люка.'); break; }
          this.completeQuest('q156_soil', 'bloom'); this.applyQuestOutcomeSideEffects(sp, 'q156_soil', 'bloom');
          this.say('Садовница Оля', 'Сад зацветёт! Тамара обещала скидку героям.');
        }
        break;
      case 'v156_bullies':
        if (sp && !this.flags.v156_drawing) { this.setFlag('v156_drawing', true); this.giveVaultItems(sp, { v156_drawing: 1 }, 'Гоша Пестов'); }
        break;
      case 'v156_drawing_give':
        if (sp && this.quests.q156_bullies?.status !== 'done') {
          take(sp, 'v156_drawing');
          this.completeQuest('q156_bullies', 'resolved'); this.applyQuestOutcomeSideEffects(sp, 'q156_bullies', 'resolved');
        }
        break;
      case 'v156_council_open': this.v156Council(sp, 'open'); break;
      case 'v156_council_ksenia': this.v156Council(sp, 'ksenia'); break;
      case 'v156_council_secret': this.v156Council(sp, 'secret'); break;
      default: return;
    }
    this.mirror156();
    if (sp) this.sync(sp.id);
    this.sync();
    this.room.saveAll();
  }

  /** Команды панелей для объектов 156: только рядом с самим объектом (ящик, терминал, сейф, тумблер, доска) */
  private v156Near(p: Player, msg: any): boolean {
    const near = (x: number, z: number, r = 4) => Math.hypot(p.s.x - x, p.s.z - z) <= r;
    const pt = (id: string) => V156_INTERACT.find(i => i.id === id)!;
    const obj = (o: { vault: VaultId; x: number; z: number } | undefined) => !o || o.vault !== '156' || near(o.x, o.z);
    switch (msg.do) {
      case 'open_terminal': case 'terminal_password': case 'terminal_hack': case 'terminal_action': return obj(vaultTerminalById(msg.id));
      case 'open_safe': case 'safe_code': case 'safe_pick': return obj(vaultSafeById(msg.id));
      case 'loot_container': return obj(vaultContainerById(msg.id));
      case 'v156_switch_radio': { const t = pt('vault_156_toggle'); return near(t.x, t.z); }
      case 'v156_restore_portrait': { const b = pt('vault_156_board'); return near(b.x, b.z, 5); }
    }
    return true;
  }

  /** Флаги 156 → флаги миссии (видны клиенту: двери, жители show/gone, реплики needFlag, точка совета) */
  mirror156() {
    const m = this.room.mission, f = this.flags; if (!m) return;
    const door = f.v156_door, gate = this.v156GateOpen();
    const want: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(f)) if (k.startsWith('v156_') && typeof v === 'boolean') want[k] = v;
    Object.assign(want, {
      v156_door_open: door === 'open', v156_door_ksenia: door === 'ksenia', v156_door_secret: door === 'secret',
      v156_gate_open: gate, v156_portrait_open: !!f.v156_archive_unlocked,
      v156_evidence: !!(f.v156_clue_decree || f.v156_clue_reel || f.v156_clue_2237) && door === 'closed',
      v156_drawing_held: !!f.v156_drawing && this.quests.q156_bullies?.status !== 'done',
    });
    setV156Doors(!!f.v156_archive_unlocked, gate);
    if (Object.entries(want).every(([k, v]) => !!m.flags[k] === v)) return;   // миссию могли сбросить — сверяем с её флагами, а не с прошлым разом
    for (const [k, v] of Object.entries(want)) { if (v) m.flags[k] = true; else delete m.flags[k]; }
    m.sync();
  }

  // ——— Убежище 174: Шлюз на 2 кабины, ремонт фильтра вдвоём, День Счёта, Ярус «Д» ———
  private enterAirlockCabin(p: Player, cabin: 0 | 1) {
    this.leaveAirlock(p, false);
    if (this.v174Cabins[cabin] && this.v174Cabins[cabin] !== p.id) {
      this.note(p, `Кабина ${cabin === 0 ? 'А' : 'Б'} занята напарником — займите соседнюю.`);
      this.sync(p.id);
      return;
    }
    this.v174Cabins[cabin] = p.id;
    this.openPanel(p, 'airlock174', '174');
    // Проверяем парный вход (соло — Клод/Лиза занимают вторую кабину)
    const solo = this.room.players.size <= 1;
    const bothOccupied = (this.v174Cabins[0] !== null && this.v174Cabins[1] !== null) || solo;
    if (bothOccupied) {
      const c0 = this.v174Cabins[0] ? this.room.players.get(this.v174Cabins[0]) : null;
      const c1 = this.v174Cabins[1] ? this.room.players.get(this.v174Cabins[1]) : null;
      const dirty = [c0, c1].filter((x): x is Player => !!x && x.rads > VAULT_174.radThreshold);
      if (dirty.length === 0) {
        this.setFlag('v174_quarantine', true);
        this.completeQuest('q174_quarantine', 'cleared');
        this.say('Доктор Мартын Сыч', 'Обе кабины чисты! Рад в норме — добро пожаловать в Зал Счёта 174.');
      } else {
        this.say('Доктор Мартын Сыч', `Фон выше ${VAULT_174.radThreshold} рад! Примите Рад-Вон или включите ледяной душ дезактивации.`);
      }
    }
    this.sync();
  }

  private leaveAirlock(p: Player, doSync = true) {
    if (this.v174Cabins[0] === p.id) this.v174Cabins[0] = null;
    if (this.v174Cabins[1] === p.id) this.v174Cabins[1] = null;
    this.v174Wash.delete(p.id);
    if (doSync) this.sync();
  }

  private washInAirlock(p: Player) {
    if (this.v174Cabins[0] !== p.id && this.v174Cabins[1] !== p.id) {
      this.note(p, 'Сначала зайдите в одну из кабин шлюза.');
      this.sync(p.id);
      return;
    }
    this.v174Wash.set(p.id, 6);
    this.note(p, 'Ледяной душ запущен! Вода смывает радиацию…');
    this.sync();
  }

  private v174ReplaceFilterBlock(p: Player) {
    const solo = this.room.players.size <= 1;
    if (!solo && (!this.v174ValveHolder || this.v174ValveHolder === p.id)) {
      this.note(p, 'Кооп-ремонт: один игрок должен держать вентиль давления, пока второй меняет блоки фильтра!');
      this.sync(p.id);
      return;
    }
    if (this.v174FilterBlocks >= 3) { this.note(p, 'Фильтр-сердце уже исправно.'); this.sync(p.id); return; }
    this.v174FilterBlocks += 1;
    if (this.v174FilterBlocks >= 3) {
      this.setFlag('v174_filter_fixed', true);
      this.say('Инженер Остап Гуль', 'Фильтр-сердце снова в зелёной зоне! Чистой воды хватит ещё на сто лет.');
      this.room.giveXp(70, 'Ремонт фильтра-сердца 174');
    } else {
      this.note(p, `Блок фильтра ${this.v174FilterBlocks}/3 заменён!`);
    }
    this.sync();
    this.room.saveAll();
  }

  private v174DayOfCount(p: Player, approach: 'calm' | 'airlock' | 'scare') {
    if (approach === 'scare') {
      this.v174DaysLeft = 365;
      this.setFlag('v174_days_left', 365);
      this.setFlag('v174_door', 'relocked');
      this.setFlag('v174_open', false);
      this.completeQuest('q174_day', 'relocked');
      this.say('Убежище 174', 'Выстрел в воздух напугал жителей! Гермодверь захлопнулась, табло снова показывает 365 дней.');
    } else {
      this.v174DaysLeft = 0;
      this.setFlag('v174_days_left', 0);
      this.setFlag('v174_door', 'open');
      this.setFlag('v174_open', true);
      this.completeQuest('q174_day', 'open');
      this.say('DJ Кривой Лёня', 'Скала Тишь заговорила! Убежище 174 открыло дверь — табло мигает «ЧИСТО», у входа ставят палатку!');
    }
    this.sync();
    this.room.saveAll();
  }

  private v174DeckDChoice(p: Player, outcome: 'truth' | 'silent' | 'blackmail') {
    this.setFlag('v174_deck_d', outcome);
    this.completeQuest('q174_deck_d', outcome);
    if (outcome === 'truth') {
      this.say('Варя Рябова', 'Правда о 2117 годе сказана вслух. Мать ушла в отставку — я приму Устав по-честному.');
    } else if (outcome === 'blackmail') {
      this.giveVaultItems(p, { caps: 250, pistol10: 1 }, 'Шантаж Рябовой');
      this.say('Евдокия Рябова', 'Забирайте крышки и пистолет… и пусть Варя никогда не узнает, кто вы.');
    } else {
      this.say('Убежище 174', 'Тайна яруса «Д» осталась за бетонной стеной.');
    }
    this.sync();
    this.room.saveAll();
  }

  // ——— Убежище 189: Автомат Судьбы, Крупье дня, Тараканьи бега ———
  private currentAutomatWeights(): Record<SuitId, number> {
    if (this.flags.v189_automat === 'fair' || this.flags.v189_automat === 'fair_quiet') return VAULT_189.fairWeights;
    if (this.flags.v189_automat === 'rigged_band') return VAULT_189.bandWeights;
    return VAULT_189.riggedWeights;
  }

  private v189PullAutomat(p: Player) {
    if (this.flags.v189_automat === 'stolen') {
      this.note(p, 'Автомат Судьбы увезён Синдикатом — в 189 тянут жребий вручную на бумажках.');
      this.sync(p.id);
      return;
    }
    if ((p.inv.key_189_pull ?? 0) <= 0) { this.deny(p, 'vault_189_automat_in', `Рычаг «ТЯНУТЬ» под пломбой. Жребий — каждое утро в ${V189.drawAt}; вне очереди — только ключом куратора.`); return; }
    this.v189Draw(p.name);
  }

  /** Жребий: утром сам, вне очереди — ключом рычага */
  private v189Draw(by?: string) {
    const w = this.currentAutomatWeights();
    const r = Math.random();
    let acc = 0;
    let suit: SuitId = 'clubs';
    for (const s of ['spades', 'hearts', 'diamonds', 'clubs'] as const) {
      acc += w[s];
      if (r <= acc) { suit = s; break; }
    }
    const decrees: Record<SuitId, string> = {
      spades: 'Лучшие комнаты, двойной десерт и освобождение от реактора',
      hearts: 'Свободный вечер в баре «Последняя ставка»',
      diamonds: 'Выдача 20 фишек из кассы и право на ключ без рулетки',
      clubs: 'Ночное дежурство у генератора Фрола',
    };
    const winner = this.flags.v189_automat === 'rigged_band' && suit === 'spades'
      ? `Отряд${by ? ` (${by})` : ''}`
      : VAULT_189.suitNames[suit];
    this.v189LastDraw = { suit, winner, decree: decrees[suit], day: this.room.worldDay };
    this.say('Автомат Судьбы (189)', `Барабан остановился: ${VAULT_189.suitNames[suit]} — ${decrees[suit]}!`);
    this.sync();
  }

  private v189AutomatOutcome(p: Player, outcome: 'fair' | 'fair_quiet' | 'rigged_band' | 'stolen') {
    if (this.flags.v189_automat !== 'rigged_spades') { this.note(p, 'Судьба Автомата уже решена.'); this.sync(p.id); return; }
    if (outcome === 'stolen') {
      this.v189SyndicateVotes.set(p.id, true);
      if (this.room.players.size > 1 && this.v189SyndicateVotes.size < this.room.players.size) {
        this.note(p, `Продажа Автомата Синдикату требует согласия ВСЕХ игроков (${this.v189SyndicateVotes.size}/${this.room.players.size}).`);
        this.sync();
        return;
      }
      this.setFlag('v189_syndicate', true);
      this.setFlag('v189_tuz_gone', true);
      for (const pl of this.room.players.values()) this.giveVaultItems(pl, { caps: 1000 }, 'Посланник «Туз» (Синдикат)');
      this.completeQuest('q189_ace', 'heist'); this.applyQuestOutcomeSideEffects(p, 'q189_ace', 'heist');
    }
    this.setFlag('v189_automat', outcome);
    this.completeQuest('q189_unfair', outcome);
    const msgs: Record<typeof outcome, string> = {
      fair: 'Подкрутка разоблачена при всех! Вывеска меняется на «СЛУЧАЙ — ЧЕСТНЫЙ», веса мастей 25/25/25/25.',
      fair_quiet: 'Кулачок заменён тихо вдвоём: Автомат стал честным, Ася гордится отрядом!',
      rigged_band: 'Автомат перенастроен на бланк отряда! Лучшие номера и скидки ваши, но Ася отворачивается.',
      stolen: 'Автомат Судьбы вывезен в казино «Звёздный Луч»! Отряд получил 1000 крышек от «Туза».',
    };
    this.say('Убежище 189', msgs[outcome]);
    this.mirror189();
    this.sync();
    this.room.saveAll();
  }

  private v189ResolveDispute(p: Player, dispute: 1 | 2 | 3, mode: 'fair' | 'clubs' | 'bribe') {
    this.v189DisputesDone = Math.max(this.v189DisputesDone, dispute);
    if (mode === 'bribe') this.giveVaultItems(p, { v189_chips: 60 }, 'Взятка крыла Пик');
    if (this.v189DisputesDone >= 3) {
      this.setFlag('v189_croupier', mode);
      this.completeQuest('q189_croupier', mode);
      this.say('Зал Жребия 189', `Все 3 спора Крупье дня рассужены (итог: ${mode}).`);
    } else {
      this.note(p, `Спор ${dispute}/3 решён (${mode}).`);
    }
    this.sync();
    this.room.saveAll();
  }

  private v189PlaceBet(p: Player, runnerId: number, chips: number) {
    if (this.v189Banned.has(p.id)) {
      this.note(p, 'Судья-банкомёт выписал вам бан на ипподроме до конца дня!');
      this.sync(p.id);
      return;
    }
    const runner = VAULT_189.runners.find(r => r.id === runnerId);
    const stake = Math.max(5, Math.min(200, Math.floor(chips)));
    if (!runner) return;
    if ((p.inv.v189_chips ?? 0) < stake) {
      // Если фишек нет, принимаем эквивалент или выдаём стартовый кредит-ставку для удобства теста
      if ((p.inv.caps ?? 0) >= stake * 2) {
        this.room.take(p, 'caps', stake * 2);
      } else {
        this.note(p, `Нужно ${stake} фишек «Чёт-Нечет» (или ${stake * 2} крышек в кассе).`);
        this.sync(p.id);
        return;
      }
    } else {
      this.room.take(p, 'v189_chips', stake);
    }
    this.v189Bets.set(p.id, { runnerId, chips: stake });
    this.note(p, `Ставка принята: ${stake} фишек на «${runner.name}» (коэф. ×${runner.odds}).`);
    this.sync();
  }

  private v189SabotageRunner(p: Player, runnerId: number, kind: 'feed' | 'scare') {
    if (this.v189Banned.has(p.id)) {
      this.note(p, 'Вы отстранены от дорожки до завтра.');
      this.sync(p.id);
      return;
    }
    const caughtChance = kind === 'feed' ? 0.15 : 0.28;
    if (Math.random() < caughtChance) {
      this.v189Banned.add(p.id);
      this.say('Судья-банкомёт', `НАРУШЕНИЕ! ${p.name} замечен у бортика дорожки — бан на ипподроме на 1 день!`);
      this.sync();
      return;
    }
    if (kind === 'feed') this.v189Boosted.add(runnerId);
    else this.v189Scared.add(runnerId);
    this.note(p, kind === 'feed' ? `Бегун №${runnerId} получил подкормку (+скорость)!` : `Бегун №${runnerId} напуган стуком по бортику (−скорость)!`);
    this.sync();
  }

  private v189RunRace(p: Player) {
    let bestId = 1;
    let bestScore = -1;
    for (const r of VAULT_189.runners) {
      const boost = this.v189Boosted.has(r.id) ? 0.28 : 0;
      const scare = this.v189Scared.has(r.id) ? -0.25 : 0;
      const score = r.baseSpeed + boost + scare + Math.random() * 0.45;
      if (score > bestScore) { bestScore = score; bestId = r.id; }
    }
    const winner = VAULT_189.runners.find(r => r.id === bestId)!;
    let totalPayout = 0;
    for (const [pid, bet] of this.v189Bets.entries()) {
      if (bet.runnerId === winner.id) {
        const pl = this.room.players.get(pid);
        const payout = Math.round(bet.chips * winner.odds);
        totalPayout += payout;
        if (pl) this.giveVaultItems(pl, { v189_chips: payout }, `Ипподром 189 (${winner.name})`);
      }
    }
    this.v189LastRaceWinner = { runnerId: winner.id, name: winner.name, payout: totalPayout };
    this.v189Bets.clear();
    this.v189Boosted.clear();
    this.v189Scared.clear();
    this.completeQuest('q189_races', 'won');
    this.say('Ипподром 189', `Финиш! Победил ${winner.name}! Выплата отряду: ${totalPayout} фишек.`);
    this.sync();
  }

  // ——— Убежище 189 в мире (В4): вход с досмотром, касса и номера, Автомат, кулачок вдвоём, налёт, бетонный ярус ———
  private v189Alive(ids: number[]) { return this.room.enemies.filter(e => ids.includes(e.id) && e.state !== ES.Dead); }
  private v189Hostiles() { return this.v189Alive([...this.v189HeistIds, ...this.v189T3Ids]).some(e => levelAt(e.x) === 7 && V189.tier(e.z) < 3); }
  private v189InHall(x: number, z: number) { const h = V189.hall; return levelAt(x) === 7 && x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1; }

  /** Точка E внутри или у Убежища 189 (точки — vaults/v189.ts) */
  private v189Interact(p: Player, id: string): boolean {
    const link = V189_LINKS[id];
    if (link?.container) { this.tryLootContainer(p, link.container); return true; }
    if (link?.terminal) { this.openPanel(p, 'terminal', '189', link.terminal); return true; }
    if (link?.safe) { this.openPanel(p, 'safe', '189', link.safe); return true; }
    const f = this.flags, m = this.room.mission;
    const stair = V189.stairs[id];
    if (stair) {
      m?.teleport(p, stair.to);
      if (id === 'vault_189_crack') this.v189EnterConcrete(p);
      return true;
    }
    const chips = (n: number) => (p.inv.v189_chips ?? 0) >= n;
    const roll = () => 1 + Math.floor(Math.random() * 6);
    switch (id) {
      case 'vault_189_door': {   // ломбард на поверхности: лестница вниз, в гостиницу, через рамку «банкомётов»
        const ban = this.v189BanUntil.get(p.name) ?? -1;
        if (ban > this.room.worldDay) { this.deny(p, id, `Банкомёт на лестнице мигает красным: «ГОСТЬ ${p.name.toUpperCase()} — БАН ДО ДНЯ ${ban}». Остаётся служебный ход метро.`); return true; }
        m?.teleport(p, V189.hotelIn);
        if (f.v189_bots_hacked) this.note(p, 'Банкомёты на рамке спят: протокол досмотра выключен. Стволы при вас.');
        else if (skillValue(p.profile, 'Проворство') >= 40) { this.v189Disarmed.delete(p.id); this.note(p, 'Банкомёт сканирует… «ЧИСТО». Ствол вы пронесли (Проворство 40). Выстрел при свидетелях — и вас вынесут сетью.'); }
        else { this.v189Disarmed.add(p.id); this.note(p, 'Банкомёты на рамке забирают стволы под расписку: в гостинице и Зале Жребия стрелять нечем. Отдадут на выходе.'); }
        this.sync(p.id);
        return true;
      }
      case 'vault_189_metro': {   // служебная дверь метро «Линия-1»: без досмотра
        if (!f.v189_metro_open) {
          const hasCard = (p.inv.card_curator_189 ?? 0) > 0;
          if (!hasCard && skillValue(p.profile, 'Взлом') < 60) { this.deny(p, id, 'Служебная дверь метро 189 заперта: нужна ключ-карта куратора «189» или Взлом 60.'); return true; }
          this.setFlag('v189_metro_open', true);
          this.say('Убежище 189', `${p.name} открыл служебный вход метро «Линия-1» в Убежище 189.`);
        }
        this.v189Disarmed.delete(p.id);
        m?.teleport(p, V189.metroIn);
        this.note(p, 'Тамбур Зала Жребия. Здесь вас никто не досматривал.'); this.sync(p.id);
        return true;
      }
      case 'vault_189_exit': this.v189Disarmed.delete(p.id); m?.teleport(p, V189.surfaceOut); this.note(p, 'Банкомёт на выходе возвращает сданное. «ПРИХОДИТЕ ЕЩЁ. КАЗИНО СКУЧАЕТ».'); this.sync(p.id); return true;
      case 'vault_189_metro_door': this.v189Disarmed.delete(p.id); m?.teleport(p, V189.metroOut); return true;
      case 'vault_189_frame':
        this.note(p, f.v189_bots_hacked ? 'Рамка молчит: банкомёты взломаны.' : this.v189Disarmed.has(p.id) ? 'Ваш ствол в шкафу у кассы. Вернут на выходе.' : 'Рамка пищит, но банкомёт смотрит в другую сторону.');
        this.sync(p.id); return true;
      case 'vault_189_cash_buy':
        if ((p.inv.caps ?? 0) < 20) { this.deny(p, id, 'Касса: 10 фишек стоят 20 крышек.'); return true; }
        this.room.take(p, 'caps', 20); this.giveVaultItems(p, { v189_chips: 10 }, 'Касса «Чёт-Нечет»'); this.sync(p.id); return true;
      case 'vault_189_cash_sell':
        if (!chips(10)) { this.deny(p, id, 'Касса выкупает фишки десятками.'); return true; }
        this.room.take(p, 'v189_chips', 10); this.giveVaultItems(p, { caps: 10 }, 'Касса «Чёт-Нечет»'); this.note(p, 'Касса выкупила 10 фишек за 10 крышек. Касса всегда в плюсе.'); this.sync(p.id); return true;
      case 'vault_189_roulette': {
        const had = this.v189Rooms.get(p.id);
        if (had) { this.note(p, `Ваш ключ уже на руках: номер ${had.slice(1)}.`); this.sync(p.id); return true; }
        const taken = new Set(this.v189Rooms.values()), free = ['n1', 'n2', 'n3', 'n4', 'n5'].filter(r => !taken.has(r));
        if (!free.length) { this.deny(p, id, 'Все номера заняты. Ночуйте в баре.'); return true; }
        const n = roll(), price = n * V189.roomPrice;
        if ((p.inv.caps ?? 0) < price) { this.deny(p, id, `Кубик: ${n}. Номер стоит ${price} крышек — у вас не хватает.`); return true; }
        const room = free[Math.floor(Math.random() * free.length)];
        this.room.take(p, 'caps', price); this.v189Rooms.set(p.id, room);
        this.note(p, `Рулетка: номер ${room.slice(1)}, кубик — ${n}, с вас ${price} крышек. Кровать отдыхает за вас.`); this.sync(p.id); return true;
      }
      case 'vault_189_bed_n1': case 'vault_189_bed_n2': case 'vault_189_bed_n3': case 'vault_189_bed_n4': case 'vault_189_bed_n5': {
        const room = id.slice('vault_189_bed_'.length);
        if (this.v189Rooms.get(p.id) !== room) { this.deny(p, id, 'Это не ваш номер. Ключ — у рулетки в холле.'); return true; }
        p.hp = p.maxHp; this.note(p, 'Вы выспались на казённой перине. Здоровье восстановлено.'); this.sync(p.id); return true;
      }
      case 'vault_189_onearm': {
        if (!chips(1)) { this.deny(p, id, 'Нужна 1 фишка.'); return true; }
        this.room.take(p, 'v189_chips', 1);
        const r = Math.random(), win = r < 0.04 ? 25 : r < 0.25 ? 2 : 0;
        if (win) this.giveVaultItems(p, { v189_chips: win }, 'Однорукий бандит');
        this.note(p, win >= 25 ? 'ДЖЕКПОТ! Три туза — 25 фишек!' : win ? 'Две вишни: 2 фишки.' : 'Лимон, бочонок, пика. Мимо.'); this.sync(p.id); return true;
      }
      case 'vault_189_dice': {
        if (!chips(5)) { this.deny(p, id, 'Ставка в кости — 5 фишек.'); return true; }
        this.room.take(p, 'v189_chips', 5);
        const a = roll(), b = roll(), even = (a + b) % 2 === 0, bet = Math.random() < 0.5;   // вы ставите на чёт или нечет наугад
        if (even === bet) this.giveVaultItems(p, { v189_chips: 10 }, 'Кости «чёт-нечет»');
        this.note(p, `${a} + ${b} = ${a + b}, ${even ? 'чёт' : 'нечет'}. ${even === bet ? 'Угадали: +10 фишек.' : 'Не угадали.'}`); this.sync(p.id); return true;
      }
      case 'vault_189_board': this.openPanel(p, 'vault_hub', '189'); return true;
      case 'vault_189_automat_in':
        if (f.v189_automat === 'stolen') { this.note(p, 'На постаменте — только следы тележки. Автомат увезли в казино.'); this.sync(p.id); return true; }
        this.openPanel(p, 'automat189', '189'); return true;
      case 'vault_189_basket':
        this.note(p, `В корзине — вчерашние билеты. На верхнем номер ${this.v189YesterdayCode}.`); this.sync(p.id); return true;
      case 'vault_189_service': {
        if (f.v189_automat === 'stolen') { this.note(p, 'Панели нет. Автомата нет.'); this.sync(p.id); return true; }
        if (!f.v189_service_open) {
          const key = (p.inv.key_189_frol ?? 0) > 0;
          if (!key && skillValue(p.profile, 'Взлом') < 70) { this.deny(p, id, 'Сервисная панель на латунном замке: нужен ключ обслуживания Фрола или Взлом 70.'); return true; }
          this.setFlag('v189_service_open', true);
        }
        this.setFlag('v189_service_known', true);
        this.note(p, 'Под панелью — барабан и кулачок со смещённым грузиком на секторе Пик. Менять вдвоём: один держит барабан, второй меняет кулачок.');
        this.mirror189(); this.sync(); return true;
      }
      case 'vault_189_drum':
        if (!f.v189_service_open) { this.deny(p, id, 'Барабан закрыт сервисной панелью.'); return true; }
        this.v189Drum = { by: p.id, t: this.v189T };
        this.note(p, `Вы держите барабан: у напарника ${V189.drumHold} секунд, чтобы поменять кулачок.`); this.sync(p.id); return true;
      case 'vault_189_cam_fair': case 'vault_189_cam_band': {
        if (f.v189_automat !== 'rigged_spades') { this.note(p, 'Кулачок уже трогали: судьба Автомата решена.'); this.sync(p.id); return true; }
        if (!f.v189_service_open) { this.deny(p, id, 'Сначала снимите сервисную панель сзади Автомата.'); return true; }
        const solo = this.room.players.size <= 1, d = this.v189Drum;
        if (!d || this.v189T - d.t > V189.drumHold || (!solo && d.by === p.id)) { this.deny(p, id, solo ? 'Барабан крутится: сначала застопорите его (точка «Держать барабан»).' : 'Барабан крутится: пусть напарник держит его, пока вы меняете кулачок.'); return true; }
        if (skillValue(p.profile, 'Ремонт') < 40) { this.deny(p, id, 'Кулачок сидит туго: нужен Ремонт 40.'); return true; }
        if (id === 'vault_189_cam_band' && (p.inv.v189_spades_blank ?? 0) <= 0) { this.deny(p, id, 'Чтобы сместить вес на отряд, нужен бланк жителя «Пики» (комод Изольды).'); return true; }
        this.v189Drum = null;
        this.v189AutomatOutcome(p, id === 'vault_189_cam_fair' ? 'fair_quiet' : 'rigged_band');
        return true;
      }
      case 'vault_189_workbench': this.note(p, 'Верстак Фрола: замеры кулачка, напильники, детские рисунки Аси. «НЕ ТРОГАТЬ». ' + (f.v189_concrete ? 'Над ним теперь горит тёплая лампа.' : '')); this.sync(p.id); return true;
      case 'vault_189_ticket': {
        const day = this.room.worldDay;
        if (this.v189PieDay.get(p.id) === day) { this.note(p, 'Сегодня вы уже тянули билет. Тётя Роза грозит половником.'); this.sync(p.id); return true; }
        this.v189PieDay.set(p.id, day);
        if (Math.random() < 0.5) this.giveVaultItems(p, { v189_hearts_pie: 1 }, 'Шведский стол');
        else this.note(p, 'Билет «Трефа»: вам вчерашняя каша. Не расстраивайтесь, пирог дадут проигравшим.');
        this.sync(p.id); return true;
      }
      case 'vault_189_races': case 'vault_189_track': this.openPanel(p, 'races189', '189'); return true;
      case 'vault_189_plug': {
        if (f.v189_plug) { this.note(p, 'Пробки больше нет: проход в кабинет куратора открыт.'); this.sync(p.id); return true; }
        if (skillValue(p.profile, 'Взрывчатка') < 30) { this.deny(p, id, 'Бетонная пробка в двери кабинета. Нужна Взрывчатка 30, чтобы аккуратно её подорвать.'); return true; }
        this.setFlag('v189_plug', true);
        this.say('Убежище 189', `${p.name} подорвал бетонную пробку: дверь кабинета куратора открыта.`);
        this.mirror189(); this.sync(); this.room.saveAll(); return true;
      }
      case 'vault_189_part': {
        if (f.v189_part_taken) { this.note(p, 'Под бетоном пусто: деталь уже забрали.'); this.sync(p.id); return true; }
        if (!f.v189_technik_dead) { this.deny(p, id, '«Техник» светится над реактором и не подпускает к детали.'); return true; }
        this.setFlag('v189_part_taken', true);
        this.giveVaultItems(p, { v189_reactor_part: 1 }, 'Реактор 189');
        this.note(p, 'Регулятор реактора цел. Фрол будет рад.'); this.mirror189(); this.sync(); return true;
      }
    }
    return false;
  }

  /** Первый спуск в бетонный ярус: гули из метро и светящийся «Техник» */
  private v189EnterConcrete(p: Player) {
    if (this.flags.v189_technik_dead || this.v189Alive(this.v189T3Ids).length) return;
    this.v189T3Ids = [];
    for (const [x, z] of V189.ghouls) { const e = this.room.spawnAt(ENEMIES.ghoul, x, z); e.tag = 'v189_t3'; this.v189T3Ids.push(e.id); }
    const t = this.room.spawnAt(ENEMIES.v189_technik, V189.technik[0], V189.technik[1]); t.tag = 'v189_t3'; this.v189T3Ids.push(t.id);
    this.say('Убежище 189', `${p.name} пролез в трещину. Внизу хрипят гули, а над реактором что-то светится зелёным.`);
  }

  /** Выстрел в ярусах 1–2 189: сданный ствол — нечем; пронесённый — сеть и вон (второй раз — бан на 3 дня) */
  fireBlocked189(p: Player): boolean {
    if (levelAt(p.s.x) !== 7 || V189.tier(p.s.z) === 3 || this.flags.v189_bots_hacked || this.v189Hostiles()) return false;
    if (this.v189Disarmed.has(p.id)) { this.deny(p, 'vault_189_frame', 'Ствол сдан банкомётам на входе: в гостинице и Зале Жребия стрелять нечем.'); return true; }
    const n = (this.v189Strikes.get(p.name) ?? 0) + 1;
    this.v189Strikes.set(p.name, n);
    this.room.mission?.teleport(p, V189.surfaceOut);
    if (n >= 2) { this.v189BanUntil.set(p.name, this.room.worldDay + 3); this.say('Банкомёт охраны 189', `НАРУШЕНИЕ УСТАВА ПОВТОРНО. ГОСТЬ ${p.name.toUpperCase()} — БАН НА 3 ДНЯ.`); }
    else this.say('Банкомёт охраны 189', `ВЫСТРЕЛ В ЗОНЕ УСТАВА! ${p.name} упакован в сеть и вынесен в ломбард. Следующий раз — бан.`);
    this.sync();
    return true;
  }

  /** Часы 189: утренний Жребий, ночной налёт «Туза», лечение гулей «Техником», зеркало флагов */
  private v189Step(dt: number) {
    this.v189T += dt;
    const f = this.flags, t = this.room.worldTime, day = this.room.worldDay;
    if (this.v189DrawDay !== day && isBetween(t, V189.drawAt, '08:30') && f.v189_automat !== 'stolen') { this.v189DrawDay = day; this.v189Draw(); }
    // налёт Синдиката: после отказа «Тузу», ночью, если отряд в Зале Жребия
    if (f.v189_ace_refused && this.quests.q189_ace?.status !== 'done' && !this.v189HeistIds.length && isBetween(t, V189.heistFrom, V189.heistTo)
      && [...this.room.players.values()].some(pl => this.v189InHall(pl.s.x, pl.s.z))) {
      for (const [x, z] of V189.thugs) { const e = this.room.spawnAt(ENEMIES.v189_thug, x, z); e.tag = 'v189_heist'; this.v189HeistIds.push(e.id); }
      this.say('Убежище 189', 'Свет в Зале Жребия гаснет. Из тамбура метро — люди в белых пиджаках с тележкой: «Синдикат забирает своё!»');
    }
    if (this.v189HeistIds.length && !this.v189Alive(this.v189HeistIds).length) {
      this.v189HeistIds = [];
      if (this.quests.q189_ace?.status !== 'done') {
        this.setFlag('v189_tuz_gone', true);
        this.completeQuest('q189_ace', 'defended');
        const any = [...this.room.players.values()][0]; if (any) this.applyQuestOutcomeSideEffects(any, 'q189_ace', 'defended');
        this.say('Убежище 189', 'Громилы Синдиката лежат у Автомата. «Туз» и охрана исчезли из номера 6 до рассвета.');
        this.mirror189(); this.sync(); this.room.saveAll();
      }
    }
    // «Техник»: светится и подлечивает гулей рядом; убит — деталь можно брать
    const tech = this.v189Alive(this.v189T3Ids).find(e => e.def.id === 'v189_technik');
    if (this.v189T3Ids.length && !tech && !f.v189_technik_dead) { this.setFlag('v189_technik_dead', true); this.say('Убежище 189', 'Зелёное свечение над реактором погасло. «Техник» больше не встанет.'); this.room.saveAll(); }
    this.v189HealT -= dt;
    if (tech && this.v189HealT <= 0) {
      this.v189HealT = 4;
      for (const g of this.v189Alive(this.v189T3Ids)) if (g !== tech && Math.hypot(g.x - tech.x, g.z - tech.z) < 10) g.hp = Math.min(g.maxHp, g.hp + 12);
    }
    this.v189MirrorT -= dt;
    if (this.v189MirrorT <= 0) { this.v189MirrorT = 0.5; this.mirror189(); }
  }

  /** Команды панелей 189: терминалы, сейфы, ящики, Автомат и ипподром — только рядом с самим объектом */
  private v189Near(p: Player, msg: any): boolean {
    const near = (x: number, z: number, r = 4) => Math.hypot(p.s.x - x, p.s.z - z) <= r;
    const pt = (id: string) => V189_INTERACT.find(i => i.id === id)!;
    const obj = (o: { vault: VaultId; x: number; z: number } | undefined) => !o || o.vault !== '189' || near(o.x, o.z);
    switch (msg.do) {
      case 'open_terminal': case 'terminal_password': case 'terminal_hack': case 'terminal_action': return obj(vaultTerminalById(msg.id));
      case 'open_safe': case 'safe_code': case 'safe_pick': return obj(vaultSafeById(msg.id));
      case 'loot_container': return obj(vaultContainerById(msg.id));
      case 'v189_pull_automat': case 'v189_automat_choice': case 'v189_croupier_dispute': case 'open_automat189': { const a = pt('vault_189_automat_in'); return near(a.x, a.z, 8); }
      case 'v189_race_bet': case 'v189_race_sabotage': case 'v189_race_run': case 'open_races189': { const r = pt('vault_189_races'), k = pt('vault_189_track'); return near(r.x, r.z, 8) || near(k.x, k.z, 8); }
    }
    return true;
  }

  /** Исход разговора с жителем 189 (концовки v189_* из V189_DIALOGS, их передаёт Towns.endDialog) */
  v189DialogEnd(end: string, sp: Player | undefined) {
    const take = (p: Player, id: string) => { if ((p.inv[id] ?? 0) <= 0) return false; p.inv[id] -= 1; if (p.inv[id] <= 0) delete p.inv[id]; this.room.sendInv(p); return true; };
    const activate = (q: string) => { const st = this.quests[q]; if (!st || st.status === 'available') this.quests[q] = { id: q, vault: '189', stage: Math.max(1, st?.stage ?? 0), status: 'active' }; };
    switch (end) {
      case 'v189_sema_confess': this.setFlag('v189_sema_confessed', true); activate('q189_ace'); break;
      case 'v189_izolda_ok': case 'v189_frol_hint': this.setFlag(end, true); activate('q189_unfair'); if (end === 'v189_frol_hint') this.setFlag('v189_service_known', true); break;
      case 'v189_roza_pie':
        if (sp && this.v189PieDay.get(sp.id + ':roza') !== this.room.worldDay) { this.v189PieDay.set(sp.id + ':roza', this.room.worldDay); this.giveVaultItems(sp, { v189_hearts_pie: 1 }, 'Тётя Роза'); }
        activate('q189_concrete'); break;
      case 'v189_concrete_start': activate('q189_concrete'); break;
      case 'v189_part_give':
        if (sp && this.quests.q189_concrete?.status !== 'done') {
          if (!take(sp, 'v189_reactor_part')) { this.note(sp, 'Детали у вас нет: она под бетоном, у реактора.'); break; }
          this.completeQuest('q189_concrete', 'warm'); this.applyQuestOutcomeSideEffects(sp, 'q189_concrete', 'warm');
        }
        break;
      case 'v189_asya_book':
        activate('q189_unfair');
        if (sp && !this.flags.v189_asya_book_given) { this.setFlag('v189_asya_book_given', true); this.giveVaultItems(sp, { v189_asya_notebook: 1 }, 'Ася'); }
        break;
      case 'v189_bots_hack': this.setFlag('v189_bots_hacked', true); this.v189Disarmed.clear(); this.say('Банкомёт-Бар', 'ПРОТОКОЛ ДОСМОТРА ОТКЛЮЧЁН. СТВОЛЫ — ПОД ВАШУ ОТВЕТСТВЕННОСТЬ.'); break;
      case 'v189_ace_refuse': this.setFlag('v189_ace_refused', true); activate('q189_ace'); break;
      case 'v189_sell': if (sp) { this.setFlag('v189_sell_offered', true); this.v189AutomatOutcome(sp, 'stolen'); } break;
      case 'v189_expose': if (sp) this.v189AutomatOutcome(sp, 'fair'); break;
      default: return;
    }
    this.mirror189();
    if (sp) this.sync(sp.id);
    this.sync();
    this.room.saveAll();
  }

  /** Флаги 189 → флаги миссии (видны клиенту: пробка, жители gone, реплики needFlag, точка собрания) */
  mirror189() {
    const m = this.room.mission, f = this.flags; if (!m) return;
    const has = (id: string) => [...this.room.players.values()].some(o => (o.inv[id] ?? 0) > 0);
    const undecided = f.v189_automat === 'rigged_spades';
    const ev = [has('v189_asya_notebook'), has('v189_frol_notes'), !!f.v189_weights_known, has('v189_directive') || !!f.v189_clue_directive].filter(Boolean).length;
    if ((f.v189_evidence_count ?? 0) !== ev) this.flags.v189_evidence_count = ev;
    const want: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(f)) if (k.startsWith('v189_') && typeof v === 'boolean') want[k] = v;
    Object.assign(want, {
      v189_evidence: ev > 0 && undecided, v189_evidence_all: ev >= 4 && undecided,
      v189_part_held: has('v189_reactor_part') && this.quests.q189_concrete?.status !== 'done',
      v189_automat_stolen: f.v189_automat === 'stolen', v189_automat_fair: f.v189_automat === 'fair' || f.v189_automat === 'fair_quiet',
    });
    setV189Doors(!!f.v189_plug);
    if (Object.entries(want).every(([k, v]) => !!m.flags[k] === v)) return;
    for (const [k, v] of Object.entries(want)) { if (v) m.flags[k] = true; else delete m.flags[k]; }
    m.sync();
  }

  // ——— Убежище 163: Сон, «Дежурный», 12 отдыхающих, П1–П5, Сбой, связь слоёв и 5 концовок ———
  private enterDream(p: Player, requestedCapsule?: number) {
    if (this.dreamers.has(p.id)) {
      this.openPanel(p, 'dream163', '163');
      return;
    }
    if (this.flags.v163_outcome === 'collapsed') {
      this.note(p, '«Сердце сна» разбито — симуляция лагеря «Утро» больше не запускается.');
      this.sync(p.id);
      return;
    }
    const used = new Set([...this.dreamers.values()].map(d => d.capsule));
    let cap = requestedCapsule && requestedCapsule >= 1 && requestedCapsule <= 4 && !used.has(requestedCapsule) ? requestedCapsule : 1;
    while (used.has(cap) && cap <= 4) cap++;
    if (cap > 4) {
      this.note(p, 'Все 4 свободные капсулы персонала заняты.');
      this.sync(p.id);
      return;
    }
    const savedInv: Inv = { ...p.inv };
    const state: DreamBodyState = {
      playerId: p.id,
      name: p.name,
      capsule: cap,
      backX: p.s.x,
      backZ: p.s.z,
      realInv: savedInv,
      bodyHp: p.hp,
      bodyMaxHp: p.maxHp,
      pockets: ['dream_panama', 'dream_pillow'],
      sinceSec: this.dreamClockSec,
    };
    this.dreamers.set(p.id, state);
    // Убираем боевое оружие во сне (без боя и урона)
    p.weapon = '';
    p.holstered = true;
    p.inv = { dream_panama: 1, dream_pillow: 1 };
    this.room.sendInv(p);
    if (!this.flags.v163_arrival) {
      this.setFlag('v163_arrival', true);
      this.completeQuest('q163_arrival', 'done');
    }
    this.say('Лагерь «Утро» (Сон 163)', `«Десять… девять… восемь…» — звучит горн! ${p.name} просыпается в корпусе №2 (капсула #${cap}, без оружия).`);
    this.openPanel(p, 'dream163', '163');
    this.sync();
  }

  exitDream(p: Player, reason: 'edge' | 'sleep' | 'hurt' | 'glitch' | 'script' | 'manual' = 'manual') {
    const d = this.dreamers.get(p.id);
    if (!d) return;
    if (reason === 'edge' && this.glitchActive) {
      this.note(p, 'Во время «Сбоя» край сна закрыт! Почините 3 узла питания в генераторной.');
      this.sync(p.id);
      return;
    }
    this.dreamers.delete(p.id);
    // Возвращаем реальный инвентарь и убираем сонные вещи; значки превращаются в перк «Хорошая смена»
    p.inv = { ...d.realInv };
    const badges = this.helpedGuests.size;
    if (badges > 0) {
      p.inv.v163_shift_badge = badges;
      const perkPct = Math.min(15, Math.floor(badges / 4) * 5);
      this.setFlag('v163_badges', badges);
      this.setFlag('v163_perk_xp_pct', perkPct);
    }
    p.s.x = d.backX;
    p.s.z = d.backZ;
    this.room.sendInv(p);
    const reasonText: Record<typeof reason, string> = {
      edge: 'вышел за рябящий край леса',
      sleep: 'лёг спать после отбоя',
      hurt: 'выброшен из-за ранения тела в капсуле (≤50% ХП) — «тяжёлая голова»!',
      glitch: 'выброшен в реальность из-за «Сбоя» Кречета!',
      script: 'проснулся после сценария «Дежурного» с тяжёлой головой',
      manual: 'поднял крышку капсулы сна',
    };
    this.say('Убежище 163', `${p.name} ${reasonText[reason]}. Реальный инвентарь возвращён.`);
    this.sync();
  }

  private resetDreamShift() {
    this.dreamClockSec = 7 * 60;
    const nextShift = Number(this.flags.v163_shift_num ?? VAULT_163.initialShiftNum) + 1;
    this.setFlag('v163_shift_num', nextShift);
    // Перезапуск смены сбрасывает мелкие события, но флаги keep (helpedGuests, fireItems, badges, stress) остаются!
    this.say('Лагерь «Утро»', `22:00 · Отбой и перезапуск смены №${nextShift}. Отдыхающие забыли вчерашнее, но ваши значки и заметки «Путёвки» сохранены.`);
    this.sync();
  }

  private rotateDutyArmband() {
    // Повязка переходит только на видимого сотрудника и НИКОГДА на Дудкина!
    const candidates = VAULT_163.staff.filter(s => s.canHoldDuty && !this.isolatedStaff.has(s.id));
    if (candidates.length <= 1) {
      if (candidates.length === 1) this.dutyNpcId = candidates[0].id;
      return;
    }
    const others = candidates.filter(c => c.id !== this.dutyNpcId);
    const next = others[Math.floor(Math.random() * others.length)] ?? candidates[0];
    this.dutyNpcId = next.id;
    this.sync();
  }

  private v163HelpGuest(p: Player, guestNum: number) {
    const guest = VAULT_163.guests12.find(g => g.num === guestNum);
    if (!guest || this.helpedGuests.has(guestNum)) return;
    if (guest.layer === 'vault174' && (p.inv.v174_sych_letter ?? 0) <= 0 && !this.lootedContainers.has('c174_sych_desk')) {
      this.note(p, 'Для Лены Сыч нужно письмо её отца — доктора Мартына Сыча из Убежища 174!');
      this.sync(p.id);
      return;
    }
    this.helpedGuests.add(guestNum);
    this.setFlag(`v163_imp_${guestNum}`, true);
    const badges = this.helpedGuests.size;
    this.setFlag('v163_badges', badges);
    this.setFlag('v163_perk_xp_pct', Math.min(15, Math.floor(badges / 4) * 5));
    this.bumpKrechetStress(1);
    this.room.giveXp(25, `Сон 163: помощь (${guest.name})`);
    this.note(p, `Вы помогли: ${guest.name}! Получен значок смены (${badges}/12).`);
    this.sync();
    this.room.saveAll();
  }

  private v163CollectFireItem(p: Player, itemId: 'banner' | 'bugle' | 'wood' | 'matches' | 'song') {
    if (itemId === 'banner' && !this.flags.v163_shift_code_heard && !this.unlockedSafes.has('safe_163_banner')) {
      this.note(p, 'Шкатулка знамени заперта на номер смены! Передайте «31417» через микрофон пульта снаружи (или откройте шкатулку).');
      this.sync(p.id);
      return;
    }
    if (itemId === 'matches' && this.flags.v163_p2 === 'done') {
      this.note(p, 'Тётя Клава обижена из-за солёного компота! Сначала помиритесь с ней (П2).');
      this.sync(p.id);
      return;
    }
    this.fireItems.add(itemId);
    this.setFlag(`v163_fire_${itemId}`, true);
    const d = this.dreamers.get(p.id);
    if (d && !d.pockets.includes(`dream_${itemId}`)) d.pockets.push(`dream_${itemId}`);
    if (this.fireItems.size === 3 && !this.glitchActive && !this.flags.v163_glitch_done) {
      this.triggerGlitch();
    }
    this.note(p, `Атрибут «Закрытия смены» собран (${this.fireItems.size}/5).`);
    this.sync();
    this.room.saveAll();
  }

  private v163TaskChoice(p: Player, task: 1 | 2 | 3 | 4 | 5, mode: 'do' | 'refuse' | 'save' | 'forgive') {
    if (mode === 'refuse') {
      this.setFlag(`v163_p${task}` as keyof VaultFlags, 'refused');
      this.bumpKrechetStress(1);
      this.say('«Дежурный» (Кречет)', 'Ну что вы, это же просто шутка… Настроение лагеря портится.');
      this.sync();
      return;
    }
    if (task === 2 && mode === 'forgive') {
      this.setFlag('v163_p2', 'forgiven');
      this.say('Тётя Клава', 'Ладно уж, за полевые цветы прощаю. Вот вам спички для костра.');
      this.sync();
      return;
    }
    if (task === 3 && mode === 'save') {
      this.setFlag('v163_p3', 'saved');
      this.helpedGuests.add(1);
      this.say('Лагерь «Утро»', 'Отряд починил вёсла и спас Лидию из озера вдвоём!');
      this.sync();
      return;
    }
    if (task === 4 && mode === 'save') {
      this.setFlag('v163_p4', 'saved');
      this.say('Медсестра Ада', 'Вы потушили изолятор цепочкой вёдер! Спасибо… он совсем обезумел.');
      this.sync();
      return;
    }
    if (task === 5) {
      this.p5Votes.set(p.id, true);
      if (this.room.players.size > 1 && this.p5Votes.size < this.room.players.size) {
        this.note(p, `Отключение капсулы №12 (тётя Клава) требует согласия ВСЕХ игроков (${this.p5Votes.size}/${this.room.players.size}).`);
        this.sync();
        return;
      }
      this.setFlag('v163_p5', 'done');
      this.v163SetEnding(p, 'tortured');
      return;
    }
    this.setFlag(`v163_p${task}` as keyof VaultFlags, task === 3 ? 'cruel' : 'done');
    // Уменьшаем стресс Кречета, когда ему подыгрывают
    const cur = Number(this.flags.v163_stress ?? 0);
    if (cur > 0) this.setFlag('v163_stress', (cur - 1) as 0 | 1 | 2 | 3);
    if (task === 3 && !this.glitchActive && !this.flags.v163_glitch_done) this.triggerGlitch();
    this.sync();
    this.room.saveAll();
  }

  private v163IsolateStaff(p: Player, staffId: 'ada' | 'klava' | 'stepan' | 'palych') {
    this.isolatedStaff.add(staffId);
    this.rotateDutyArmband();
    const remaining = VAULT_163.staff.filter(s => s.canHoldDuty && !this.isolatedStaff.has(s.id));
    if (remaining.length === 0) {
      this.v163SetEnding(p, 'jailed');
    } else {
      this.note(p, `Персонал отведён (${this.isolatedStaff.size}/4). Повязка осталась на: ${VAULT_163.staff.find(s => s.id === this.dutyNpcId)?.name}.`);
      this.sync();
    }
  }

  /** Главный кооп-момент «Сбой»: выбрасывает ceil(n/2) спящих в реальность, отключает 3 узла генераторной */
  triggerGlitch() {
    if (this.glitchActive) return;
    this.glitchActive = true;
    this.glitchNodes = [false, false, false];
    this.setFlag('v163_glitch', true);
    this.setFlag('v163_stress', 2);
    const list = [...this.dreamers.values()];
    const ejectCount = Math.ceil(list.length / 2);
    for (let i = 0; i < ejectCount; i++) {
      const pl = this.room.players.get(list[i].playerId);
      if (pl) this.exitDream(pl, 'glitch');
    }
    this.say('Убежище 163 · СБОЙ', 'Питание мигает! «Сонные гули» проснулись, край сна закрыт — почините узлы A, Б, В в генераторной и передайте код смены в микрофон!');
    this.sync();
  }

  private v163FixGlitchNode(p: Player, node: 0 | 1 | 2) {
    if (this.dreamers.has(p.id)) {
      this.note(p, 'Узлы генераторной находятся в реальном зале Убежища 163 — выйдите из капсулы или пусть починит напарник снаружи.');
      this.sync(p.id);
      return;
    }
    this.glitchNodes[node] = true;
    if (this.glitchNodes.every(Boolean)) {
      this.glitchActive = false;
      this.setFlag('v163_glitch', false);
      this.setFlag('v163_glitch_done', true);
      this.completeQuest('q163_glitch', 'fixed');
      this.say('Убежище 163', 'Все 3 узла генераторной восстановлены! «Сбой» устранён, край сна снова открыт.');
    }
    this.sync();
    this.room.saveAll();
  }

  /** Связь слоёв: Реальность (микрофон пульта) → Сон (громкоговорители) */
  private v163MicSay(p: Player, rawText: string) {
    const text = rawText.trim().slice(0, 180);
    if (!text) return;
    if (this.dreamers.has(p.id)) {
      this.note(p, 'Микрофон пульта находится в реальности! Во сне пишите мелом на стенгазете.');
      this.sync(p.id);
      return;
    }
    this.micFeed.push({ who: p.name, text, at: Date.now() });
    if (this.micFeed.length > 8) this.micFeed.shift();
    const shiftCode = String(this.flags.v163_shift_num ?? VAULT_163.initialShiftNum);
    if (text.replace(/\s+/g, '').includes(shiftCode) || text.replace(/\s+/g, '').includes('31417')) {
      this.setFlag('v163_shift_code_heard', true);
      this.say('Громкоговоритель «Утро»', `${p.name}: «${text}» — [Код смены услышан во сне! Шкатулка знамени доступна]`);
    } else {
      this.say('Громкоговоритель «Утро»', `${p.name}: «${text}»`);
    }
    this.sync();
  }

  /** Связь слоёв: Сон (стенгазета) → Реальность (монитор пульта) */
  private v163WallboardWrite(p: Player, rawText: string) {
    const text = rawText.trim().slice(0, 140);
    if (!text) return;
    this.wallboardFeed.push({ who: p.name, text, at: Date.now() });
    if (this.wallboardFeed.length > 6) this.wallboardFeed.shift();
    this.say('Монитор стенгазеты (Пульт 163)', `${p.name} написал мелом: «${text}»`);
    this.sync();
  }

  /** 5 концовок Убежища 163 */
  private v163SetEnding(p: Player, ending: Exclude<V163Outcome, 'none'>) {
    if (ending === 'collapsed') {
      this.collapseVotes.set(p.id, true);
      if (this.room.players.size > 1 && this.collapseVotes.size < this.room.players.size) {
        this.note(p, `Разбить «сердце сна» можно только с согласия ВСЕХ игроков (${this.collapseVotes.size}/${this.room.players.size}).`);
        this.sync();
        return;
      }
    }
    if (ending === 'freed' && (this.fireItems.size < 5 || this.helpedGuests.size < 8)) {
      this.note(p, `Для «Закрытия смены» нужно 5 атрибутов костра (${this.fireItems.size}/5) и ≥8 отдыхающих (${this.helpedGuests.size}/12).`);
      this.sync(p.id);
      return;
    }
    if (ending === 'executed' && (p.inv.key_163_grate ?? 0) <= 0 && skillValue(p.profile, 'Взлом') < 80) {
      this.note(p, 'Решётка капсулы Кречета заперта: нужен ключ из сейфа 0615 или Взлом 80.');
      this.sync(p.id);
      return;
    }

    this.setFlag('v163_outcome', ending);
    if (ending === 'jailed') {
      this.setFlag('v163_professor', 'jailed');
      this.completeQuest('q163_isolator', 'jailed');
      this.say('Убежище 163 · ТЮРЬМА', 'Кречет заперт в изоляторе навсегда! На мониторе пультовой он бессильно стучит в дверь.');
    } else if (ending === 'freed') {
      this.completeQuest('q163_closing', 'freed');
      for (const pl of this.room.players.values()) if (this.dreamers.has(pl.id)) this.exitDream(pl, 'manual');
      this.say('Убежище 163 · СВОБОДА', 'Прощальный костёр догорает, Дудкин играет последнюю ноту — 40 жителей просыпаются и уходят жить в Изделие!');
    } else if (ending === 'executed') {
      this.setFlag('v163_professor', 'dead');
      this.say('Убежище 163 · КАЗНЬ', 'Капсула профессора Кречета отключена. Сон потерял режиссёра — отдыхающие наконец спят без кошмаров.');
    } else if (ending === 'tortured') {
      this.setFlag('v163_professor', 'triumphant');
      this.completeQuest('q163_duty', 'tortured');
      for (const pl of this.room.players.values()) this.giveVaultItems(pl, { v163_bugle_wakeup: 1 }, 'Профессор Кречет');
      this.say('Профессор Кречет · ПОМОЩНИКИ', 'Чудесно! Вы лучшие отдыхающие за тридцать одну тысячу смен. «Горн Подъём» — ваш.');
    } else if (ending === 'collapsed') {
      this.setFlag('v163_professor', 'dead');
      for (const pl of this.room.players.values()) if (this.dreamers.has(pl.id)) this.exitDream(pl, 'script');
      this.say('Ваня Дудкин · ОБРУШЕНИЕ', '«Сердце сна» разбито… В последнюю секунду Дудкин шепчет: «Спасибо, что хоть так…»');
    }
    this.sync();
    this.room.saveAll();
  }

  private bumpKrechetStress(delta: number) {
    if (this.flags.v163_professor !== 'active') return;
    const next = Math.max(0, Math.min(3, Number(this.flags.v163_stress ?? 0) + delta)) as 0 | 1 | 2 | 3;
    this.setFlag('v163_stress', next);
  }

  // ——— Снимок состояния view(playerId) и рассылка ———
  view(playerId: string): MsgVaults {
    const dreamState = this.dreamers.get(playerId);
    const dreamHour = Math.floor((this.dreamClockSec / DREAM_DAY_REAL_SEC) * 24);
    const slot = [...VAULT_163.schedule].reverse().find(s => dreamHour >= s.hour) ?? VAULT_163.schedule[0];
    const dutyStaff = VAULT_163.staff.find(s => s.id === this.dutyNpcId) ?? VAULT_163.staff[0];

    const weights = this.currentAutomatWeights();
    const weightsKnown = Boolean(this.flags.v189_weights_known || this.unlockedTerminals.has('term_189_automat') || this.flags.v189_automat !== 'rigged_spades');

    return {
      flags: { ...this.flags },
      activePanel: this.panels.get(playerId) ?? null,
      unlockedTerminals: [...this.unlockedTerminals],
      unlockedSafes: [...this.unlockedSafes],
      lootedContainers: [...this.lootedContainers],
      quests: { ...this.quests },
      v156: {
        liveRadio: Boolean(this.flags.v156_news),
        restoredPortraits: [...this.restoredPortraits],
        councilVotes: Object.fromEntries(this.councilVotes.entries()),
      },
      v174: {
        daysLeft: this.v174DaysLeft,
        cabins: [...this.v174Cabins] as [string | null, string | null],
        cabinNames: [
          this.v174Cabins[0] ? (this.room.players.get(this.v174Cabins[0])?.name ?? null) : null,
          this.v174Cabins[1] ? (this.room.players.get(this.v174Cabins[1])?.name ?? null) : null,
        ],
        washProgress: Object.fromEntries(this.v174Wash.entries()),
        filterValveHolder: this.v174ValveHolder,
        filterBlocksDone: this.v174FilterBlocks,
        filterBlocksTotal: 3,
        airlockCleared: Boolean(this.flags.v174_quarantine),
      },
      v189: {
        weights,
        weightsKnown,
        yesterdayCode: this.v189YesterdayCode,
        lastDraw: this.v189LastDraw,
        croupierDisputesDone: this.v189DisputesDone,
        races: {
          runners: VAULT_189.runners.map(r => ({
            id: r.id,
            name: r.name,
            suit: r.suit,
            form: r.form,
            odds: r.odds,
            boosted: this.v189Boosted.has(r.id),
            scared: this.v189Scared.has(r.id),
          })),
          bets: Object.fromEntries(this.v189Bets.entries()),
          lastWinner: this.v189LastRaceWinner,
          bannedIds: [...this.v189Banned],
        },
        syndicateVotes: Object.fromEntries(this.v189SyndicateVotes.entries()),
      },
      v163: {
        inDream: Boolean(dreamState),
        layer: dreamState ? 'dream' : 'real',
        capsule: dreamState?.capsule ?? null,
        bodyHpPct: dreamState ? Math.round((dreamState.bodyHp / Math.max(1, dreamState.bodyMaxHp)) * 100) : 100,
        dreamClockMin: Math.round((this.dreamClockSec / DREAM_DAY_REAL_SEC) * 1440),
        scheduleSlot: `${String(slot.hour).padStart(2, '0')}:00 · ${slot.title}`,
        scheduleWhere: slot.where,
        shiftNum: Number(this.flags.v163_shift_num ?? VAULT_163.initialShiftNum),
        stress: (this.flags.v163_stress ?? 0) as 0 | 1 | 2 | 3,
        physics: this.dreamPhysics(),
        dutyNpcId: dutyStaff.id,
        dutyNpcName: dutyStaff.name,
        dreamers: [...this.dreamers.values()].map(d => ({
          id: d.playerId,
          name: d.name,
          capsule: d.capsule,
          bodyHpPct: Math.round((d.bodyHp / Math.max(1, d.bodyMaxHp)) * 100),
        })),
        dreamPockets: dreamState ? [...dreamState.pockets] : [],
        helpedGuests: [...this.helpedGuests],
        fireItems: [...this.fireItems],
        isolatedStaff: [...this.isolatedStaff],
        glitchActive: this.glitchActive,
        glitchNodes: [...this.glitchNodes] as [boolean, boolean, boolean],
        micFeed: [...this.micFeed],
        wallboardFeed: [...this.wallboardFeed],
        collapseVotes: Object.fromEntries(this.collapseVotes.entries()),
        p5Votes: Object.fromEntries(this.p5Votes.entries()),
      },
      note: this.notes.get(playerId),
    };
  }

  sync(playerId?: string): void {
    if (playerId) {
      const p = this.room.players.get(playerId);
      if (p?.client) p.client.send('vaults', this.view(p.id));
      return;
    }
    for (const p of this.room.players.values()) {
      p.client?.send('vaults', this.view(p.id));
    }
  }

  // ——— Сохранение и загрузка ———
  save(): VaultsSave {
    return {
      flags: { ...this.flags },
      unlockedTerminals: [...this.unlockedTerminals],
      unlockedSafes: [...this.unlockedSafes],
      lootedContainers: [...this.lootedContainers],
      quests: { ...this.quests },
      restoredPortraits: [...this.restoredPortraits],
      helpedGuests: [...this.helpedGuests],
      fireItems: [...this.fireItems],
      isolatedStaff: [...this.isolatedStaff],
      v174DaysLeft: this.v174DaysLeft,
      v174FilterBlocks: this.v174FilterBlocks,
      v189YesterdayCode: this.v189YesterdayCode,
      v189DisputesDone: this.v189DisputesDone,
      v163ShiftNum: Number(this.flags.v163_shift_num ?? VAULT_163.initialShiftNum),
      v163Stress: (this.flags.v163_stress ?? 0) as 0 | 1 | 2 | 3,
    };
  }

  restore(raw: unknown): void {
    if (!raw || typeof raw !== 'object') return;
    const d = raw as Partial<VaultsSave>;
    if (d.flags && typeof d.flags === 'object') {
      this.flags = { ...this.flags, ...d.flags };
    }
    if (Array.isArray(d.unlockedTerminals)) this.unlockedTerminals = new Set(d.unlockedTerminals.filter(x => typeof x === 'string'));
    if (Array.isArray(d.unlockedSafes)) this.unlockedSafes = new Set(d.unlockedSafes.filter(x => typeof x === 'string'));
    if (Array.isArray(d.lootedContainers)) this.lootedContainers = new Set(d.lootedContainers.filter(x => typeof x === 'string'));
    if (d.quests && typeof d.quests === 'object') this.quests = { ...this.quests, ...d.quests };
    if (Array.isArray(d.restoredPortraits)) this.restoredPortraits = new Set(d.restoredPortraits.filter(x => typeof x === 'string'));
    if (Array.isArray(d.helpedGuests)) this.helpedGuests = new Set(d.helpedGuests.filter(x => typeof x === 'number'));
    if (Array.isArray(d.fireItems)) this.fireItems = new Set(d.fireItems.filter(x => typeof x === 'string'));
    if (Array.isArray(d.isolatedStaff)) this.isolatedStaff = new Set(d.isolatedStaff.filter(x => typeof x === 'string'));
    if (typeof d.v174DaysLeft === 'number' && Number.isFinite(d.v174DaysLeft)) this.v174DaysLeft = Math.max(0, Math.floor(d.v174DaysLeft));
    if (typeof d.v174FilterBlocks === 'number') this.v174FilterBlocks = Math.max(0, Math.min(3, Math.floor(d.v174FilterBlocks)));
    if (typeof d.v189YesterdayCode === 'string' && d.v189YesterdayCode) this.v189YesterdayCode = d.v189YesterdayCode;
    if (typeof d.v189DisputesDone === 'number') this.v189DisputesDone = Math.max(0, Math.min(3, Math.floor(d.v189DisputesDone)));
    if (typeof d.v163ShiftNum === 'number') this.flags.v163_shift_num = d.v163ShiftNum;
    if (d.v163Stress === 0 || d.v163Stress === 1 || d.v163Stress === 2 || d.v163Stress === 3) this.flags.v163_stress = d.v163Stress;
    // По спецификации 163: при загрузке сохранения все просыпаются в капсулах (keep-флаги сохранены)
    this.dreamers.clear();
    this.mirror156();
    this.mirror189();
    this.sync();
  }

  // ——— Вспомогательные методы ———
  private openPanel(p: Player, kind: VaultPanelKind, vault: VaultId, targetId?: string) {
    this.panels.set(p.id, { kind, vault, targetId });
    this.sync(p.id);
  }

  private setFlag<K extends keyof VaultFlags>(key: K, value: VaultFlags[K]) {
    this.flags[key] = value;
    // Зеркалируем в общий Legends.flags (world.json), если он подключён на комнате
    if (value !== undefined && this.room.legends) {
      this.room.legends.set(String(key), value as FlagValue);
    }
  }

  private note(p: Player, text: string) {
    this.notes.set(p.id, text);
  }

  private say(who: string, text: string) {
    this.room.mission?.say(who, text);
  }

  private deny(p: Player, id: string, text: string) {
    this.room.fx.push({ k: 'deny', id, text });
    this.note(p, text);
    this.sync(p.id);
  }

  /** Выдача предметов, работающая и для базовых ITEMS, и для изолированных VAULT_ITEMS */
  private giveVaultItems(p: Player, items: Inv, from: string) {
    const granted: Inv = {};
    for (const [id, n] of Object.entries(items)) {
      if (n <= 0) continue;
      if (ITEMS[id] || VAULT_ITEMS[id]) {
        p.inv[id] = (p.inv[id] ?? 0) + n;
        granted[id] = n;
      }
    }
    if (Object.keys(granted).length > 0) {
      this.room.fx.push({ k: 'got', id: p.id, items: granted, from });
      this.room.sendInv(p);
    }
  }

  private rollTableInto(out: Inv, tableName: string) {
    for (const r of VAULT_LOOT_TABLES[tableName] ?? []) {
      if (Math.random() < r.chance) {
        const count = r.count[0] + Math.floor(Math.random() * (r.count[1] - r.count[0] + 1));
        out[r.item] = (out[r.item] ?? 0) + count;
      }
    }
  }

  /** Справочник координат входов убежищ и зоны сна 163 */
  static readonly ENTRANCES = VAULT_ENTRANCES;
  static readonly DREAM_OX = DREAM_ZONE_OX;
}
