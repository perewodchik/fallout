// Серверный контроллер линии «Союз Южных Общин» (M6.5 П15–П17):
// — Законы Поста «Элеватор» (оружие в кобуре, комендантский час 22:00–06:00, только облигации в башнях, явка вместо штрафа)
// — Обменник крышки ↔ облигации с лагом курса на Горе Мусора, слухи, фальшивомонетчики и ограбление банка (R02)
// — Все 7 заданий линии: R01 Выборы, R02 Валюта и банк, R03 Ходок и погоня, R04 Межа, R05 Дневник Ани, R06 Призыв и КПП, R07 Водный договор (с таблицей флагов мира и таймером штурма)
// Изолированный модуль: подключается из Legends.ts (см. отчёт по интеграции).
import {
  DAY_MINUTES, ITEMS, floorAt, skillValue,
  type Inv, type WorldFlags,
} from '@db/shared';
import {
  ELEVATOR, UNION_CASES, UNION_FACTION, UNION_ITEMS,
  R01_CANDIDATES, R01_CONFIG, R01_DECREES, R01_GROUPS,
  R02_CONFIG, R02_HEIST_ROLES, R02_RUMORS,
  R03_CLUES, R03_HIGHWAY_ENCOUNTER,
  R04_CONFIG, R04_STAKES,
  R05_CIPHER_TOKENS, R05_CONFIG,
  R06_CONFIG, R06_DAILY_RULES, R06_TRAVELERS,
  R07_CLAUSES, R07_CONFIG, R07_DELEGATIONS,
  calcBondRate, checkPaperAgainstRule, convertBondsToCaps, convertCapsToBonds,
  decodeAnyaPage, evaluateBoundary, evaluateTreaty, inElevator, inElevatorTowers,
  isUnionCurfew, scoreSpeech, tallyElection, unionBroadcastLine, unionRepTier, visibleCluesFor,
  type R01CandidateId, type R01Concern, type R01Decree, type R01VoterGroup,
  type R02HeistStep, type R07ClauseId, type R07DelegationId,
  type R06Verdict, type UnionSave, type UnionTab, type UnionView,
} from '../../../../packages/shared/src/legends/union.ts';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';

function defaultR01Scores(): Record<R01CandidateId, Record<R01VoterGroup['id'], number>> {
  return {
    bravina: { ...R01_CANDIDATES.bravina.baseSupport },
    gumenyuk: { ...R01_CANDIDATES.gumenyuk.baseSupport },
    gang: { ...R01_CANDIDATES.gang.baseSupport },
  };
}

/** Развязки заданий: только эти значения, иначе команда не действует */
const CHOICES: Record<string, Record<string, readonly unknown[]>> = {
  r03_resolve: { choice: ['return', 'release', 'bravina', 'betray_polyn'] },
  r04_start: { role: [undefined, 'rod', 'theodolite'] },
  r05_decide: { choice: ['bravina', 'gumenyuk', 'radio', 'syndicate'] },
  r06_start: { role: [undefined, 'inspector', 'guide'] },
  r06_guide: { act: ['forge', 'distract'] },
  r06_inspect: { act: ['search_cart', 'approve', 'detain', 'bribe'] },
  r07_toggle: { clauseId: R07_CLAUSES.map(c => c.id) },
  r07_lobby: { delId: R07_DELEGATIONS.map(d => d.id) },
  r07_favor: { delId: R07_DELEGATIONS.map(d => d.id) },
  r07_assault: { choice: ['defend_dam', 'aid_union', 'mutiny', 'force_withdraw'] },
};

/** Точки мира и диалоги открывают терминал по номеру задания */
const TAB_OF: Record<string, UnionTab> = { r01: 'elections', r02: 'exchange', r03: 'walker', r04: 'boundary', r05: 'diary', r06: 'kpp', r07: 'treaty', laws: 'laws', board: 'board', heist: 'heist', photo: 'photo', rumors: 'rumors', money: 'money' };

export class UnionController {
  rep = 0;
  bondRate: number = UNION_FACTION.baseRate;
  goraBondRate: number = UNION_FACTION.baseRate;
  rumorOffset = 0;
  counterfeitDrops = 0;
  counterfeitHeat = 0;
  heistStep: R02HeistStep = 'idle';
  heistLooted = false;
  heistRoles = new Map<string, string>(); // role -> playerId

  // Законы Элеватора и состояние игроков
  private openTabs = new Map<string, UnionTab | null>();
  private weaponWarn = new Map<string, number>();
  private curfewWarn = new Map<string, number>();
  private jailLeft = new Map<string, number>(); // playerId -> real seconds remaining
  private lawTickAcc = 0;
  private broadcastAcc = 0;
  private broadcastSeq = 0;

  // R01 «Фасоль в бидоне»
  r01 = {
    active: false,
    done: false,
    winner: null as R01CandidateId | 'cancelled' | null,
    startDay: 1,
    candidate: null as R01CandidateId | null,
    playerCandidates: new Map<string, R01CandidateId>(),
    scores: defaultR01Scores(),
    actionsDay: 1,
    actionsCount: 0,
    postersUp: [] as R01CandidateId[],
    favorsDone: [] as string[],
    debateDone: false,
    rigged: null as { target: R01CandidateId; bonus: number } | null,
    activeDecree: null as string | null,
    claqueReadyBy: '' as string,
  };

  // R03 «Ходок»
  r03 = {
    active: false,
    done: false,
    outcome: null as string | null,
    startDay: 1,
    startMin: 0,
    seed: 1,
    inspected: [] as string[],
    polynSuspected: false,
    highwayReady: false,
  };

  // R04 «Межа»
  r04 = {
    active: false,
    done: false,
    outcome: null as string | null,
    roles: new Map<string, 'rod' | 'theodolite' | 'solo'>(),
    stakesDone: [] as string[],
    biases: {} as Record<string, number>,
    pendingBias: 0,
    pendingStake: '' as string,
    detectedCheat: false,
  };

  // R05 «Дневник Основательницы»
  r05 = {
    active: false,
    done: false,
    outcome: null as string | null,
    decodedIds: [] as string[],
  };

  // R06 «Призыв и КПП»
  r06 = {
    active: false,
    done: false,
    outcome: null as string | null,
    roles: new Map<string, 'inspector' | 'guide' | 'solo'>(),
    shiftDay: 1,
    travelerIndex: 0,
    forgedCurrent: false,
    hiddenSearched: false,
    distracted: false,
    score: 0,
    warnings: 0,
    escapedRefugees: 0,
    last: null as R06Verdict | null,
  };
  /** Сколько мешков отправил игрок за день: работа на зерновом лифте */
  private sacks = new Map<string, { day: number; n: number }>();

  // R07 «Водный договор»
  r07 = {
    active: false,
    done: false,
    outcome: null as string | null,
    startDay: 1,
    selectedClauses: ['shared_yasnoe', 'bonds_legal_tender', 'zhivitsa_joint_vote'] as R07ClauseId[],
    revealedRedLines: [] as R07DelegationId[],
    favors: {} as Partial<Record<R07DelegationId, boolean>>,
    lobbied: {} as Partial<Record<R07DelegationId, boolean>>,
    assaultStarted: false,
  };

  constructor(private room: WorldRoom, private leg: Legends) {
    // Отложенные эффекты через каркас Legends
    leg.onEffect('union_rumor', (e) => {
      const delta = Number(e.payload?.delta ?? 0);
      if (Number.isFinite(delta) && delta !== 0) {
        this.rumorOffset = Math.max(-0.85, Math.min(1.2, this.rumorOffset + delta));
        this.recalcRates(false);
        this.scheduleGoraSync();
        this.sync();
      }
    });
    leg.onEffect('union_gora_sync', () => {
      this.goraBondRate = this.bondRate;
      this.sync();
    });
    leg.onEffect('union_r01_tally', () => {
      if (this.r01.active && !this.r01.done) this.finishR01();
    });
    leg.onEffect('union_r07_assault', () => {
      if (this.r07.active && !this.r07.done && !this.r07.assaultStarted) this.triggerR07Assault();
    });
  }

  // ——— Вспомогательные методы ———

  private allFlags(): WorldFlags {
    return { ...(this.room.mission?.flags ?? {}), ...this.leg.flags };
  }

  private say(who: string, text: string) {
    this.room.mission?.say(who, text);
  }

  private deny(id: string, text: string) {
    this.room.fx.push({ k: 'deny', id, text });
  }

  /** Выдать предметы с поддержкой UNION_ITEMS даже до их слияния в ITEMS */
  private giveItems(p: Player, items: Inv, from: string) {
    const standard: Inv = {};
    let hadExtra = false;
    for (const [id, n] of Object.entries(items)) {
      if (n <= 0) continue;
      if (ITEMS[id]) standard[id] = n;
      else if (UNION_ITEMS[id]) {
        p.inv[id] = (p.inv[id] ?? 0) + n;
        hadExtra = true;
      }
    }
    if (Object.keys(standard).length) this.room.give(p, standard, from);
    if (hadExtra) {
      this.room.fx.push({ k: 'got', id: p.id, items, from });
      this.room.sendInv(p);
    }
  }

  private giveParty(items: Inv, from: string) {
    for (const p of this.room.players.values()) this.giveItems(p, items, from);
  }

  private addRep(delta: number, reason?: string) {
    this.rep = Math.max(-100, Math.min(100, Math.round(this.rep + delta)));
    this.leg.set(UNION_FACTION.repFlag, this.rep);
    if (reason) this.say('Союз Южных Общин', `${reason} (репутация СЮО: ${delta >= 0 ? '+' : ''}${delta} → ${this.rep}, ${unionRepTier(this.rep).name}).`);
  }

  private setWanted(who: string, reason: string) {
    const m = this.room.mission; if (m) { m.flags[UNION_FACTION.wantedFlag] = true; m.sync(); }
    this.say(who, `${reason} Патруль объявил розыск! Снять можно у дежурного в караульной.`);
    this.sync();
  }

  private isWanted(): boolean {
    return !!this.room.mission?.flags[UNION_FACTION.wantedFlag];
  }
  private clearWanted() { this.room.mission?.towns.clearWanted('elevator'); }

  private hasNightPass(p: Player): boolean {
    return !!(p.inv.union_pass_night || p.inv.union_pass_officer || p.inv.union_citizen_card || this.leg.get('r01_winner') === 'gang');
  }

  private hasCitizenDiscount(p: Player): boolean {
    return !!(p.inv.union_citizen_card || this.rep >= 35);
  }

  private recalcRates(syncGoraImmediately = false) {
    this.bondRate = calcBondRate(this.allFlags(), this.rumorOffset, this.counterfeitDrops);
    if (syncGoraImmediately) this.goraBondRate = this.bondRate;
  }

  private scheduleGoraSync() {
    this.leg.scheduleIn('union_gora_sync', 0, UNION_FACTION.rateLagHours * 60, {
      kind: 'union_gora_sync',
      say: { who: 'Гора Мусора', text: `Менялы Тёти Гайки обновили доску курса облигаций: 1 обл. = ${this.bondRate.toFixed(2)} кр.` },
    });
  }

  // ——— Тик сервера: законы Элеватора, комендантский час, явка и громкоговоритель ———

  update(dt: number) {
    this.greet(dt);
    // 1. Отсчёт ускоренного срока по явке с повинной (60 с)
    let jailChanged = false;
    for (const [pid, left] of [...this.jailLeft.entries()]) {
      const next = Math.max(0, left - dt);
      if (next <= 0) {
        this.jailLeft.delete(pid);
        this.clearWanted();
        const pl = this.room.players.get(pid);
        if (pl) {
          pl.s.x = ELEVATOR.gate[0] + 3;
          pl.s.z = ELEVATOR.gate[1];
          this.say('Комиссариат СЮО', `${pl.name} отбыл срок по явке. Розыск на Посту «Элеватор» снят. Соблюдайте Хартию.`);
        }
        jailChanged = true;
      } else {
        this.jailLeft.set(pid, next);
      }
    }
    if (jailChanged) this.sync();

    // 2. Проверка законов Элеватора раз в секунду
    this.lawTickAcc += dt;
    if (this.lawTickAcc >= 1) {
      this.lawTickAcc = 0;
      this.checkPostLaws();
      this.checkTimedQuests();
    }

    // 3. Громкоговоритель Союза раз в 50 секунд, если кто-то в пределах Элеватора
    this.broadcastAcc += dt;
    if (this.broadcastAcc >= 50) {
      this.broadcastAcc = 0;
      let anyoneNear = false;
      for (const p of this.room.players.values()) {
        if (inElevator(p.s.x, p.s.z)) { anyoneNear = true; break; }
      }
      if (anyoneNear) {
        this.broadcastSeq++;
        this.say('Громкоговоритель Элеватора', unionBroadcastLine(this.allFlags(), this.broadcastSeq));
        this.sync();
      }
    }
  }

  private checkPostLaws() {
    const curfew = isUnionCurfew(this.room.worldTime);
    const gangCommander = this.leg.get('r01_winner') === 'gang';

    for (const p of this.room.players.values()) {
      if (!inElevatorTowers(p.s.x, p.s.z)) {
        this.weaponWarn.delete(p.id);
        this.curfewWarn.delete(p.id);
        continue;
      }
      // Закон 1: Оружие в кобуре на Проспекте Хартии и в башнях
      const drawn = !!p.weapon && !p.holstered && (p.inv[p.weapon] ?? 0) > 0;
      if (drawn && !gangCommander && !this.isWanted()) {
        const w = (this.weaponWarn.get(p.id) ?? 0) + 1;
        this.weaponWarn.set(p.id, w);
        if (w === 1) {
          this.say('Патруль Элеватора', `${p.name}! Уберите оружие в кобуру (X): у башен с ним не ходят.`);
        } else if (w >= 12) {   // за оружие в руках не стреляют: патруль просто убирает его в кобуру
          p.prevWeapon = p.weapon; p.weapon = ''; p.ammo = 0; p.holstered = true; this.weaponWarn.delete(p.id);
          this.deny('union', 'Патруль убрал ваше оружие в кобуру. На проспекте башен его не достают');
          this.addRep(-1);
        }
      } else if (!drawn) {
        this.weaponWarn.delete(p.id);
      }

      // Закон 2: Комендантский час 22:00–06:00
      if (curfew && !this.hasNightPass(p) && !this.curfewWarn.has(p.id)) {
        this.curfewWarn.set(p.id, 1);
        this.say('Ночной патруль', `${p.name}, комендантский час с 22:00 до 06:00. Не шумите и идите по своим делам.`);
      }
    }
  }

  private checkTimedQuests() {
    // Автоматический подсчёт R01 на 5-й день
    if (this.r01.active && !this.r01.done) {
      if (this.room.worldDay >= this.r01.startDay + R01_CONFIG.durationDays) {
        this.finishR01();
      }
    }
    // Автоматический штурм R07 по истечении таймера
    if (this.r07.active && !this.r07.done && !this.r07.assaultStarted) {
      const ev = evaluateTreaty(this.r07.selectedClauses, this.allFlags(), this.r07.favors, this.r07.lobbied);
      if (!ev.assaultBlocked && this.room.worldDay >= this.r07.startDay + ev.assaultDaysTotal) {
        this.triggerR07Assault();
      }
    }
  }

  // ——— Законы: фотобудка, явка с повинной, поручительство, торговля в башнях ———

  takePhotoPass(p: Player): boolean {
    // Снимок общий, на весь отряд. Пропуск по снимку выдаёт сержант Груша у ворот
    const bx = ELEVATOR.photobooth[0] - 0.4, bz = ELEVATOR.photobooth[1];
    p.s = { ...p.s, x: bx, z: bz, y: floorAt(bx, bz), vx: 0, vy: 0, vz: 0, ground: true };
    this.room.chairs?.put(p.id, { x: bx, z: bz, y: 0, h: 0.58, yaw: Math.PI / 2 });
    const f = this.room.mission?.flags, first = !!f && !f.post3_photo && !f.post3_pass;
    for (const q of this.room.players.values()) if (!q.inv.union_photo) this.giveItems(q, { union_photo: 1 }, 'Фотобудка');
    if (first) { f.post3_job = f.post3_photo = true; this.room.mission!.sync(); }
    this.say('Фотобудка', f?.post3_pass ? 'Щёлк! Снимок готов.' : 'Щёлк! Снимок готов. Несите его сержанту Груше.');
    this.openTabs.set(p.id, 'photo');
    this.sync();
    return true;
  }
  /** Сержант Груша приклеила снимок: пропуск каждому, ворота открыты */
  issuePass() {
    const m = this.room.mission; if (!m || m.flags.post3_pass) return;
    m.flags.post3_job = m.flags.post3_photo = m.flags.post3_pass = true;
    for (const q of this.room.players.values()) if (!q.inv.union_pass_temp) this.giveItems(q, { union_pass_temp: 1 }, 'Сержант Груша');
    this.room.giveXp(60, 'Пропуск на Пост № 3'); m.sync(); this.sync();
  }

  /** Фальшивые облигации: три партии в день на весь отряд */
  private printed = { day: 0, n: 0 };
  private beds = new Map<string, { day: number; n: number }>();
  /** Работа в теплице: 10 облигаций за полив, три раза в день */
  waterBeds(p: Player): boolean {
    const was = this.beds.get(p.id), n = was?.day === this.room.worldDay ? was.n : 0;
    if (n >= 3) { this.deny('union_water', 'Грядки политы. Приходите завтра'); return false; }
    this.beds.set(p.id, { day: this.room.worldDay, n: n + 1 });
    this.giveItems(p, { union_bond: 10 }, `Теплица: полив ${n + 1} из 3`); if (n === 2) this.addRep(1, `${p.name} полил всю теплицу`);
    return true;
  }

  /** Работа грузчика на зерновом лифте: 15 облигаций за мешок, четыре мешка в день */
  loadSack(p: Player): boolean {
    const was = this.sacks.get(p.id), n = was?.day === this.room.worldDay ? was.n : 0;
    if (n >= 4) { this.deny('union_lift', 'Четыре мешка за день — норма выполнена. Приходите завтра'); return false; }
    this.sacks.set(p.id, { day: this.room.worldDay, n: n + 1 });
    this.giveItems(p, { union_bond: 15 }, `Зерновой лифт: мешок ${n + 1} из 4`);
    if (n === 3) this.addRep(2, `${p.name} выполнил норму на зерновом лифте`);
    else this.sync();
    return true;
  }

  surrender(p: Player): boolean {
    if (!this.isWanted()) {
      this.deny('union', 'Вы не в розыске на Посту «Элеватор»');
      return false;
    }
    this.jailLeft.set(p.id, UNION_FACTION.jailRealSeconds);
    p.holstered = true;
    this.say('Комиссариат СЮО', `${p.name} явился с повинной. Ускоренный срок: ${UNION_FACTION.jailRealSeconds} с вместо штрафа.`);
    this.sync();
    return true;
  }

  vouchClearWanted(p: Player): boolean {
    if (!this.isWanted()) return false;
    const canVouch = this.rep >= 35 || skillValue(p.profile, 'Красноречие') >= 55 || !!p.inv.union_citizen_card;
    if (!canVouch) {
      this.deny('union', 'Для поручительства нужно гражданство СЮО, репутация ≥ 35 или Красноречие 55');
      return false;
    }
    this.clearWanted();
    this.jailLeft.clear();
    this.addRep(-5, 'Поручительство принято комиссариатом');
    this.sync();
    return true;
  }

  /** Проверка закона «только облигации в башнях» (для интеграции с торговлей) */
  canPayWithCapsInTowers(): boolean {
    return !!this.leg.get('union_decree_caps');
  }

  // ============================================================================
  // R02 · ОБМЕННИК, КУРС, СЛУХИ, ФАЛЬШИВКИ И ОГРАБЛЕНИЕ КАЗНАЧЕЙСТВА
  // ============================================================================

  exchange(p: Player, dir: 'caps_to_bonds' | 'bonds_to_caps', amount: number, where: 'elevator' | 'gora' = 'elevator'): boolean {
    const qty = Math.floor(Number(amount) || 0);
    if (qty <= 0) return false;
    this.recalcRates(false);
    const baseRate = where === 'gora' ? this.goraBondRate : this.bondRate;
    const disc = this.hasCitizenDiscount(p) ? 0.95 : 1.0;

    if (dir === 'caps_to_bonds') {
      if ((p.inv.caps ?? 0) < qty) { this.deny('union', 'Недостаточно крышек для обмена'); return false; }
      const { bonds, spentCaps } = convertCapsToBonds(qty, baseRate * disc);
      if (bonds <= 0) { this.deny('union', 'Слишком малая сумма по текущему курсу'); return false; }
      this.room.take(p, 'caps', spentCaps);
      this.giveItems(p, { union_bond: bonds }, where === 'gora' ? 'Менялы Горы Мусора' : 'Казначейство Союза');
      this.say('Обменник', `${p.name} обменял ${spentCaps} крышек → ${bonds} облигаций (курс ${baseRate.toFixed(2)}).`);
    } else {
      if ((p.inv.union_bond ?? 0) < qty) { this.deny('union', 'Недостаточно облигаций для обмена'); return false; }
      const { caps, spentBonds } = convertBondsToCaps(qty, baseRate);
      if (caps <= 0) { this.deny('union', 'Облигации почти обесценены — не хватает даже на 1 крышку'); return false; }
      this.room.take(p, 'union_bond', spentBonds);
      this.giveItems(p, { caps }, where === 'gora' ? 'Менялы Горы Мусора' : 'Казначейство Союза');
      this.say('Обменник', `${p.name} обменял ${spentBonds} облигаций → ${caps} крышек (курс ${baseRate.toFixed(2)}).`);
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  plantRumor(p: Player, rumorId: string): boolean {
    const r = R02_RUMORS.find(x => x.id === rumorId);
    if (!r) return false;
    if ((p.inv.caps ?? 0) < r.costCaps) {
      this.deny('union', `Нужно ${r.costCaps} крышек, чтобы пустить слух в «${r.bar}»`);
      return false;
    }
    this.room.take(p, 'caps', r.costCaps);
    this.leg.scheduleIn(`union_rumor_${r.id}_${this.room.worldDay}`, 1, 0, {
      kind: 'union_rumor',
      payload: { delta: r.rateDelta },
      say: { who: 'Слухи долины', text: `${r.title} — доска курсов на Элеваторе качнулась!` },
    });
    this.say(r.bar, `${p.name} пустил слух: ${r.title} Курс среагирует завтра.`);
    this.sync();
    return true;
  }

  r02RuinCaps(p: Player): boolean {
    if (this.leg.get('r02_outcome')) { this.deny('union', 'Валютная война уже завершена'); return false; }
    if ((p.inv.caps ?? 0) < R02_CONFIG.ruinCapsCost) {
      this.deny('union', `Нужно ${R02_CONFIG.ruinCapsCost} крышек, чтобы выкупить и утопить запас Гайки`);
      return false;
    }
    this.room.take(p, 'caps', R02_CONFIG.ruinCapsCost);
    this.leg.set('r02_outcome', 'ruin_caps');
    this.recalcRates(false);
    this.scheduleGoraSync();
    this.giveParty({ union_bond: 1500 }, 'Казначей Эммануил Шпак');
    this.room.giveXp(R02_CONFIG.xpReward, 'Облигации победили крышки');
    this.addRep(25, 'Казначей Шпак ликует: крышки подорваны');
    this.say('Казначей Эммануил Шпак', 'Победа бумаги над металлоломом! Вот ваши 1500 облигаций. Скоро вся долина будет считать по Хартии!');
    this.sync();
    return true;
  }

  r02CrashBonds(p: Player): boolean {
    if (this.leg.get('r02_outcome')) { this.deny('union', 'Валютная война уже завершена'); return false; }
    if (!p.inv.union_emission_book) {
      this.deny('union', 'Нужна «Настоящая книга эмиссии» из хранилища казначейства Шпака');
      return false;
    }
    this.leg.set('r02_outcome', 'bonds_crash');
    this.recalcRates(true);
    this.giveParty({ caps: 1500 }, 'Голова Гайка (Гора Мусора)');
    this.room.giveXp(R02_CONFIG.xpReward, 'Крах облигаций Союза');
    this.addRep(-30, 'Книга эмиссии оглашена в эфире DJ Лёни');
    this.say('DJ Кривой Лёня', 'Срочный выпуск! Облигаций Союза напечатано втрое больше, чем хлеба в башнях! У казначейства паника — курс рухнул!');
    this.sync();
    return true;
  }

  r02PrintCounterfeit(p: Player): boolean {
    if (!p.inv.union_print_plate) {
      this.deny('union', 'Нужна «Печатная форма облигации» со стола казначея Шпака');
      return false;
    }
    const n = this.printed.day === this.room.worldDay ? this.printed.n : 0;
    if (n >= 3) { this.deny('union', 'Краска кончилась. Новую привезут завтра'); return false; }
    this.printed = { day: this.room.worldDay, n: n + 1 };
    this.giveItems(p, { union_bond: R02_CONFIG.counterfeitBatchBonds }, 'Подпольный печатный станок');
    this.counterfeitDrops = Math.max(-0.8, this.counterfeitDrops + R02_CONFIG.counterfeitRateHit);
    this.counterfeitHeat = Math.min(100, this.counterfeitHeat + R02_CONFIG.counterfeitHeatStep);
    if (!this.leg.get('r02_outcome')) {
      this.leg.set('r02_outcome', 'counterfeit');
      this.room.giveXp(R02_CONFIG.xpReward, 'Подпольная типография');
    }
    this.recalcRates(false);
    this.scheduleGoraSync();
    this.say('Типография', `Отпечатано ${R02_CONFIG.counterfeitBatchBonds} фальшивых облигаций! Курс просел до ${this.bondRate.toFixed(2)}. Внимание Союза: ${this.counterfeitHeat}%.`);
    if (this.counterfeitHeat >= 75) {
      this.setWanted('Казначей Эммануил Шпак', 'Обнаружены фальшивые купюры с медным браком! Степные ходоки вышли на след печатников!');
    }
    this.sync();
    return true;
  }

  /** Флаги легенд по шагу ограбления: по ним в мире появляются и пропадают точки (окошко кассы, замок хранилища — union.ts, UNION_INTERACT).
   *  Только вперёд: отыгранный шаг не возвращается */
  private heistFlags() {
    const i = ['idle', 'scouted', 'distracted', 'lift_jammed', 'vault_open', 'escaped'].indexOf(this.heistStep), want: Record<string, boolean> = {};
    if (i >= 1 && !this.leg.get('r02_heist_scouted')) want.r02_heist_scouted = true;
    if (i >= 2 && !this.leg.get('r02_heist_ready')) want.r02_heist_ready = true;
    if (i >= 4 && !this.leg.get('r02_heist_open')) want.r02_heist_open = true;
    if (Object.keys(want).length) this.leg.setMany(want);
  }
  r02HeistAction(p: Player, action: 'claim_role' | 'scout' | 'distract' | 'jam_lift' | 'crack_vault' | 'loot_escape', payload?: any): boolean {
    const ok = this.r02HeistStep(p, action, payload); if (ok) this.heistFlags(); return ok;
  }
  private r02HeistStep(p: Player, action: 'claim_role' | 'scout' | 'distract' | 'jam_lift' | 'crack_vault' | 'loot_escape', payload?: any): boolean {
    if (action === 'claim_role') {
      const role = String(payload?.role ?? '');
      if (!R02_HEIST_ROLES.some(r => r.id === role)) return false;
      this.heistRoles.set(role, p.id);
      this.sync();
      return true;
    }
    if (action === 'scout') {
      this.heistStep = 'scouted';
      this.say('Разведка банка', 'График кассиров снят. Код хранилища выставлен на счётах Шпака; зерновой лифт — единственный быстрый путь охраны.');
      this.sync();
      return true;
    }
    if (action === 'distract') {
      if (this.heistStep !== 'scouted') { this.deny('union', 'Сначала проведите разведку казначейства'); return false; }
      const sp = skillValue(p.profile, 'Красноречие');
      if (sp < 35) { this.deny('union', `Нужно Красноречие 35 (у ${p.name} — ${sp})`); return false; }
      this.heistStep = 'distracted';
      this.say('Казначейство', `${p.name} устроил спор в очереди — кассиры и постовой у окошек отвлечены!`);
      this.sync();
      return true;
    }
    if (action === 'jam_lift') {
      if (this.heistStep !== 'distracted' && this.heistStep !== 'scouted') { this.deny('union', 'Сначала разведайте смену кассиров'); return false; }
      const rep = skillValue(p.profile, 'Ремонт');
      if (rep < 40) { this.deny('union', `Нужен Ремонт 40 (у ${p.name} — ${rep})`); return false; }
      this.heistStep = 'lift_jammed';
      this.say('Зерновой лифт', `${p.name} заклинил ковшовый транспортёр! Гарнизон с верхних колец не успеет спуститься вовремя.`);
      this.sync();
      return true;
    }
    if (action === 'crack_vault') {
      if (this.heistStep !== 'lift_jammed' && this.heistStep !== 'distracted') {
        this.deny('union', 'Сначала отвлеките кассиров или заглушите зерновой лифт');
        return false;
      }
      const lock = skillValue(p.profile, 'Взлом');
      if (!p.inv.shpak_abacus_code && lock < 80) {
        this.deny('union', `Нужен код со счётов Шпака или Взлом 80 (у ${p.name} — ${lock})`);
        return false;
      }
      this.heistStep = 'vault_open';
      this.say('Хранилище СЮО', 'Круглый силос-сейф открыт! Внутри пачки облигаций, три золотых слитка и настоящая книга эмиссии!');
      this.sync();
      return true;
    }
    if (action === 'loot_escape') {
      if (this.heistStep !== 'vault_open' || this.heistLooted) {
        this.deny('union', 'Хранилище ещё не вскрыто (или уже вынесено)');
        return false;
      }
      const takeGold = payload?.takeGold !== false;
      const takeBonds = payload?.takeBonds !== false;
      this.heistLooted = true;
      this.heistStep = 'escaped';
      const loot: Inv = { union_emission_book: 1 };
      if (takeGold) loot.union_gold_bar = 3;
      if (takeBonds) loot.union_bond = 2500;
      this.giveParty(loot, 'Ограбление Казначейства СЮО');
      this.leg.setMany({ union_bank_robbed: true, r02_outcome: 'heist' });
      this.recalcRates(true);
      this.room.giveXp(R02_CONFIG.xpReward, 'Набег на Казначейство Союза');
      this.addRep(-60, 'Ограбление Казначейства и угон бронедрезины');
      this.setWanted('Громкоговоритель Элеватора', 'ТРЕВОГА! Хранилище пусто, бандиты уходят по ж/д ветке на бронедрезине!');
      this.sync();
      return true;
    }
    return false;
  }

  // ============================================================================
  // R01 · ПРЕДВЫБОРНАЯ КАМПАНИЯ «ФАСОЛЬ В БИДОНЕ» (МЕХАНИКА 16)
  // ============================================================================

  r01Start(p: Player, candidate: R01CandidateId): boolean {
    if (this.r01.done) { this.deny('union', 'Выборы коменданта уже состоялись'); return false; }
    if (!this.r01.active) {
      this.r01.active = true;
      this.r01.startDay = this.room.worldDay;
      this.r01.actionsDay = this.room.worldDay;
      this.r01.actionsCount = 0;
      this.r01.scores = defaultR01Scores();
      this.leg.scheduleIn('union_r01_tally', R01_CONFIG.durationDays, 0, {
        kind: 'union_r01_tally',
        say: { who: 'Избирком Элеватора', text: 'Пять дней прошли! Начинаем вслух считать фасоль в бидонах на площади!' },
      });
    }
    this.r01.candidate = candidate;
    this.r01.playerCandidates.set(p.id, candidate);
    this.say('Избирком Элеватора', `${p.name} вступил в кампанию за кандидата: ${R01_CANDIDATES[candidate].name}. До подсчёта фасоли — ${Math.max(1, this.r01.startDay + R01_CONFIG.durationDays - this.room.worldDay)} дн.`);
    this.sync();
    this.room.saveAll();
    return true;
  }

  private bumpR01Action(): boolean {
    if (this.r01.actionsDay !== this.room.worldDay) {
      this.r01.actionsDay = this.room.worldDay;
      this.r01.actionsCount = 0;
    }
    if (this.r01.actionsCount >= 3) {
      this.deny('union', 'На сегодня лимит кампании исчерпан (3 действия в день) — приходите завтра или на дебаты');
      return false;
    }
    this.r01.actionsCount++;
    return true;
  }

  r01Action(p: Player, kind: 'speech' | 'claque' | 'posters' | 'canvass' | 'dirt' | 'debate' | 'rig' | 'tally' | 'decree', payload?: any): boolean {
    if (kind === 'decree') {
      if (this.leg.get('r01_winner') !== 'gang') { this.deny('union', 'Указы подписывает только комендант Поста'); return false; }
      const d = R01_DECREES.find(x => x.id === payload?.id) as R01Decree | undefined;
      if (!d) return false;
      this.r01.activeDecree = d.id;
      this.leg.set(d.flag, true);
      if (d.id === 'low_tax') this.addRep(8, `Указ коменданта: ${d.name}`);
      if (d.id === 'open_granary') this.addRep(10, `Указ коменданта: ${d.name}`);
      if (d.id === 'cancel_draft') {
        this.leg.set('r06_outcome', 'draft_cancelled');
        this.say('Совет Союза', 'Комендант отменил призыв! Совет Южных Общин направляет на Элеватор проверяющего.');
      }
      this.say('Проспект Хартии', `Подписан указ коменданта: «${d.name}». ${d.desc}`);
      this.sync();
      return true;
    }

    if (!this.r01.active || this.r01.done) { this.deny('union', 'Сначала начните избирательную кампанию'); return false; }
    const cand: R01CandidateId = this.r01.playerCandidates.get(p.id) ?? this.r01.candidate ?? 'bravina';

    if (kind === 'claque') {
      this.r01.claqueReadyBy = p.id;
      this.say('Толпа на Проспекте', `${p.name} раздаёт листовки и разогревает толпу — следующая речь получит бонус «клакёра»!`);
      this.sync();
      return true;
    }

    if (kind === 'tally') {
      this.finishR01();
      return true;
    }

    if (!this.bumpR01Action()) return false;

    if (kind === 'speech') {
      const groupId = String(payload?.group ?? 'refugees') as R01VoterGroup['id'];
      const grp = R01_GROUPS.find(g => g.id === groupId);
      const theses = (Array.isArray(payload?.theses) ? payload.theses : ['bread', 'peace', 'law']) as R01Concern[];
      if (!grp) return false;
      const claque = !!this.r01.claqueReadyBy && this.r01.claqueReadyBy !== p.id;
      this.r01.claqueReadyBy = '';
      const res = scoreSpeech(grp, theses, skillValue(p.profile, 'Красноречие'), claque);
      this.r01.scores[cand][grp.id] = Math.max(5, Math.min(100, this.r01.scores[cand][grp.id] + res.delta));
      this.say('Проспект Хартии', `Речь ${p.name} перед группой «${grp.name}»: попаданий ${res.hits}, промахов ${res.misses}${claque ? ' (+клакёр напарника!)' : ''} → ${res.delta >= 0 ? '+' : ''}${res.delta} к поддержке.`);
    } else if (kind === 'posters') {
      const pro = !!payload?.professional;
      if (pro) {
        const payBond = (p.inv.union_bond ?? 0) >= R01_CONFIG.posterCost;
        const payCaps = (p.inv.caps ?? 0) >= R01_CONFIG.posterCost;
        if (!payBond && !payCaps) { this.deny('union', `Зинаида берёт ${R01_CONFIG.posterCost} облигаций или крышек`); return false; }
        this.room.take(p, payBond ? 'union_bond' : 'caps', R01_CONFIG.posterCost);
      }
      const boost = pro ? 10 : 4;
      if (!this.r01.postersUp.includes(cand)) this.r01.postersUp.push(cand);
      for (const g of R01_GROUPS) this.r01.scores[cand][g.id] = Math.min(100, this.r01.scores[cand][g.id] + boost);
      this.say('Зинаида «Плакат»', pro ? `Плакаты за «${R01_CANDIDATES[cand].name}» висят на всех шести башнях (+${boost} всем)!` : `Самодельные листовки вышли кривовато, но улыбнули народ (+${boost}).`);
    } else if (kind === 'canvass') {
      const groupId = String(payload?.group ?? 'soldiers') as R01VoterGroup['id'];
      const grp = R01_GROUPS.find(g => g.id === groupId);
      if (!grp || this.r01.favorsDone.includes(groupId)) { this.deny('union', 'Услуга для этой группы уже выполнена'); return false; }
      if (groupId === 'soldiers' && skillValue(p.profile, 'Ремонт') < 30 && (p.inv.steel ?? 0) < 2) {
        this.deny('union', 'Повару казармы нужен Ремонт 30 или 2 стали'); return false;
      }
      if (groupId === 'settlers' && (p.inv.bandage ?? 0) < 1 && (p.inv.stim ?? 0) < 1) {
        this.deny('union', 'Семье Гречко нужен 1 бинт или 1 стимулятор'); return false;
      }
      if (groupId === 'refugees' && skillValue(p.profile, 'Красноречие') < 35 && (p.inv.union_bond ?? 0) < 25) {
        this.deny('union', 'Старейшине нужно Красноречие 35 или 25 облигаций на выкуп пропуска'); return false;
      }
      if (groupId === 'soldiers' && skillValue(p.profile, 'Ремонт') < 30) this.room.take(p, 'steel', 2);
      if (groupId === 'settlers') this.room.take(p, (p.inv.bandage ?? 0) >= 1 ? 'bandage' : 'stim', 1);
      if (groupId === 'refugees' && skillValue(p.profile, 'Красноречие') < 35) this.room.take(p, 'union_bond', 25);
      this.r01.favorsDone.push(groupId);
      this.r01.scores[cand][groupId] = Math.min(100, this.r01.scores[cand][groupId] + 18);
      this.say(grp.leaderName, `Спасибо, ребята! Группа «${grp.name}» запомнит, кто реально помогает (+18 голосов).`);
    } else if (kind === 'dirt') {
      const target = String(payload?.target ?? 'gumenyuk') as R01CandidateId;
      if (!Object.hasOwn(R01_CANDIDATES, target)) return false;
      if (target === 'bravina' && !p.inv.union_secret_order) { this.deny('union', 'Нужен секретный приказ Совета из сейфа Бравиной'); return false; }
      if (target === 'gumenyuk' && !p.inv.union_assault_plan) { this.deny('union', 'Нужен план штурма Ясного из стола Гуменюка'); return false; }
      for (const g of R01_GROUPS) this.r01.scores[target][g.id] = Math.max(5, this.r01.scores[target][g.id] - 24);
      this.leg.set(target === 'bravina' ? 'union_order_exposed' : 'union_assault_exposed', true);
      this.say('Громкоговоритель Элеватора', `Скандал! Обнародован компромат на ${R01_CANDIDATES[target].name}! Поддержка резко рухнула.`);
    } else if (kind === 'debate') {
      if (this.r01.debateDone) { this.deny('union', 'Дебаты уже прошли'); return false; }
      this.r01.debateDone = true;
      const win = skillValue(p.profile, 'Красноречие') >= 40;
      const delta = win ? 14 : 6;
      for (const g of R01_GROUPS) this.r01.scores[cand][g.id] = Math.min(100, this.r01.scores[cand][g.id] + delta);
      this.say('Площадь Элеватора', `Дебаты на Проспекте Хартии! ${R01_CANDIDATES[cand].name} получает +${delta} во всех группах.`);
    } else if (kind === 'rig') {
      const lock = skillValue(p.profile, 'Взлом');
      const stealth = skillValue(p.profile, 'Проворство');
      if (lock < R01_CONFIG.rigLockSkill && (p.inv.union_bond ?? 0) < 120) {
        this.deny('union', `Нужен Взлом ${R01_CONFIG.rigLockSkill} (склад бидонов) или 120 облигаций на подкуп счётчика`);
        return false;
      }
      if (lock < R01_CONFIG.rigLockSkill) this.room.take(p, 'union_bond', 120);
      if (stealth < 30 && Math.random() < 0.35) {
        // Пойманы с поличным!
        this.r01.active = false;
        this.r01.done = true;
        this.r01.winner = 'cancelled';
        this.leg.setMany({ r01_winner: 'gumenyuk', r01_cancelled: true });
        this.setWanted('Избирком', 'ПОДЛОГ БИДОНОВ! Выборы признаны недействительными, капитан Гуменюк вводит военное положение!');
        this.sync();
        return true;
      }
      this.r01.rigged = { target: cand, bonus: 28 };
      this.say('Склад избиркома', `Бидоны с фасолью незаметно подменены в пользу «${R01_CANDIDATES[cand].name}» (+28 белых фасолин).`);
    }

    this.sync();
    this.room.saveAll();
    return true;
  }

  private finishR01() {
    this.leg.cancel('union_r01_tally');
    const { winner, beans } = tallyElection(this.r01.scores, this.r01.rigged);
    this.r01.active = false;
    this.r01.done = true;
    this.r01.winner = winner;
    this.leg.setMany({ r01_winner: winner, perk_orator: true });
    this.room.giveXp(R01_CONFIG.xpReward, `Итоги выборов (${R01_CANDIDATES[winner].name})`);
    this.giveParty({ union_citizen_card: 1, union_pass_night: 1 }, 'Избирком Союза');
    this.addRep(winner === 'gang' ? 30 : 20, `Выборы завершены: победитель — ${R01_CANDIDATES[winner].name}`);
    this.say('Избирком Элеватора', `Фасоль подсчитана! Бравина: ${beans.bravina}, Гуменюк: ${beans.gumenyuk}, Банда: ${beans.gang}. Комендант Поста — ${R01_CANDIDATES[winner].name}!`);
    this.sync();
    this.room.saveAll();
  }

  // ============================================================================
  // R03 · СЛЕДОПЫТ И ПОГОНЯ ПО ШОССЕ «ХОДОК» (МЕХАНИКА 18)
  // ============================================================================

  r03Start(): boolean {
    if (this.r03.done) { this.deny('union', 'Задание «Ходок» уже завершено'); return false; }
    if (!this.r03.active) {
      this.r03.active = true;
      this.r03.startDay = this.room.worldDay;
      this.r03.startMin = this.room.worldTime;
      this.r03.seed = 1 + (this.room.worldDay % 7);
      this.leg.set('r03_started', true);
      this.say('Полынь', 'След свежий у КПП и тянется вдоль шоссе № 7. Вдвоём вы видите разные признаки — делитесь тем, что найдёте!');
    }
    this.sync();
    return true;
  }

  r03InspectClue(p: Player, clueId: string): boolean {
    if (!this.r03.active || this.r03.done) return false;
    const clue = R03_CLUES.find(c => c.id === clueId);
    if (!clue) return false;
    if (!this.r03.inspected.includes(clueId)) this.r03.inspected.push(clueId);

    const per = p.profile.stats['ВОС'];
    const surv = skillValue(p.profile, 'Выживание');
    if (clue.decoy) {
      this.say('Следопыт', surv >= 40
        ? `${p.name} (Выживание ${surv}): это обманка! Ветка срезана ножом ходока, чтобы увести погоню.`
        : `${p.name} осмотрел ветку: след петляет в сторону поля, но что-то здесь нечисто…`);
    } else {
      this.say('Следопыт', `${p.name} нашёл признак «${clue.title}»: ${clue.trait}`);
    }
    if (clue.polynSuspicion && per >= 7 && !this.r03.polynSuspected) {
      this.r03.polynSuspected = true;
      this.say('Наблюдательность', `${p.name} (Восприятие ${per}) заметил: Полынь сама затирает следы Юрко! Она спасает свидетеля расстрела каравана.`);
    }
    if (this.r03.inspected.length >= 3) {
      this.r03.highwayReady = true;
      this.say('Шоссе № 7', 'Укрытие Юрко найдено у реки! На шоссе № 7 уже перекрывает дорогу патруль Гуменюка — решайте судьбу дезертира!');
    }
    this.sync();
    return true;
  }

  r03Resolve(p: Player, choice: 'return' | 'release' | 'bravina' | 'betray_polyn'): boolean {
    if (!this.r03.active || this.r03.done) return false;
    if (!this.r03.highwayReady) { this.deny('union', 'Сначала найдите Юрко по следам'); return false; }
    if (choice === 'betray_polyn' && !p.inv.polyn_deserter_list && !this.r03.polynSuspected) {
      this.deny('union', 'Нет доказательств против Полыни (нужно раскрыть её на следу или найти список в тайнике)');
      return false;
    }
    this.r03.active = false;
    this.r03.done = true;
    this.r03.outcome = choice;
    this.leg.setMany({
      r03_outcome: choice,
      r03_yurko_gone: true,
      perk_tracker: true,
      ...(choice === 'release' ? { polyn_companion: true } : {}),
      ...(choice === 'bravina' ? { union_garrison_split: true } : {}),
    });
    this.room.giveXp(R03_HIGHWAY_ENCOUNTER.xpReward, 'Судьба рядового Юрко');

    if (choice === 'return') {
      this.giveParty({ union_pass_officer: 1, union_bond: 200 }, 'Капитан Тарас Гуменюк');
      this.addRep(15, 'Юрко возвращён в казарму. Полынь больше не разговаривает с отрядом');
    } else if (choice === 'release') {
      const lieOk = skillValue(p.profile, 'Красноречие') >= 40;
      this.addRep(lieOk ? 5 : -10, lieOk ? 'Юрко выведен на юг по шоссе; Гуменюк поверил в ложный рапорт' : 'Юрко ушёл, но Гуменюк подозревает отряд');
      this.say('Полынь', 'Спасибо. Теперь я с вами — пока в этой долине ещё есть люди, а не одни флаги. (Полынь стала спутницей!)');
    } else if (choice === 'bravina') {
      this.giveParty({ union_pass_night: 1, union_bond: 150 }, 'Комиссар Лидия Бравина');
      this.addRep(12, 'Юрко дал показания Бравиной — в гарнизоне раскол против Гуменюка');
    } else if (choice === 'betray_polyn') {
      this.giveParty({ union_pass_officer: 1, union_bond: 350 }, 'Капитан Тарас Гуменюк');
      this.addRep(-15, 'Полынь арестована; Степные ходоки покинули Пост «Элеватор»');
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  // ============================================================================
  // R04 · МЕЖЕВАНИЕ ВДВОЁМ «МЕЖА» (МЕХАНИКА 19)
  // ============================================================================

  r04Start(p: Player, role?: 'rod' | 'theodolite'): boolean {
    if (this.r04.done) { this.deny('union', 'Спор о меже уже решён'); return false; }
    this.r04.active = true;
    const total = this.room.players.size;
    if (total <= 1) {
      this.r04.roles.set(p.id, 'solo');
    } else {
      const want = role ?? ([...this.r04.roles.values()].includes('rod') ? 'theodolite' : 'rod');
      this.r04.roles.set(p.id, want);
    }
    this.say('Евсей-картограф', 'Размечаем шесть межевых столбов надела № 117! Один держит рейку (и может незаметно сдвинуть границу), второй снимает отсчёт в теодолит.');
    this.sync();
    return true;
  }

  /** Межу меряют ногами: рейку и отсчёт — только у самого столба */
  private atStake(p: Player, st: { x: number; z: number; name: string }): boolean {
    if (Math.hypot(p.s.x - st.x, p.s.z - st.z) < 8) return true;
    this.deny('union', `Подойдите к столбу: ${st.name}`); return false;
  }
  /** Напарник вышел — оставшийся меряет один */
  dropSurveyor(id: string) {
    if (!this.r04.roles.delete(id)) return;
    for (const k of this.r04.roles.keys()) if (this.r04.roles.size === 1) this.r04.roles.set(k, 'solo');
    if (this.r04.active) this.sync();
  }

  r04PlaceRod(p: Player, stakeId: string, bias: -1 | 0 | 1): boolean {
    if (!this.r04.active || this.r04.done) return false;
    const role = this.r04.roles.get(p.id) ?? 'solo';
    if (role === 'theodolite') { this.deny('union', 'Вы у теодолита — рейку ставит напарник'); return false; }
    const st = R04_STAKES.find(s => s.id === stakeId);
    if (!st) return false;
    if (!this.atStake(p, st)) return false;
    const clamped: -1 | 0 | 1 = bias < 0 ? -1 : bias > 0 ? 1 : 0;
    this.r04.pendingStake = st.id;
    this.r04.pendingBias = clamped;
    if (role === 'solo') {
      // В соло сразу фиксируем отсчёт
      return this.r04Sight(p, st.id);
    }
    this.say('Межевание', `${p.name} поставил рейку на точке «${st.name}». Напарник у теодолита может снять отсчёт!`);
    this.sync();
    return true;
  }

  r04Sight(p: Player, stakeId?: string): boolean {
    if (!this.r04.active || this.r04.done) return false;
    const id = stakeId || this.r04.pendingStake || R04_STAKES[this.r04.stakesDone.length]?.id;
    const st = R04_STAKES.find(s => s.id === id);
    if (!st || !this.atStake(p, st)) return false;
    if (this.r04.roles.get(p.id) === 'theodolite' && this.r04.pendingStake !== st.id) { this.deny('union', 'Напарник ещё не поставил рейку на этот столб'); return false; }
    const bias = this.r04.pendingStake === st.id ? this.r04.pendingBias : 0;
    this.r04.biases[st.id] = bias;
    if (!this.r04.stakesDone.includes(st.id)) this.r04.stakesDone.push(st.id);
    this.r04.pendingStake = '';
    this.r04.pendingBias = 0;

    const role = this.r04.roles.get(p.id) ?? 'solo';
    if (role === 'theodolite' && bias !== 0 && p.profile.stats['ВОС'] >= R04_CONFIG.detectCheatPer) {
      this.r04.detectedCheat = true;
      this.say('Теодолит', `${p.name} (Восприятие ${p.profile.stats['ВОС']}) заметил, что напарник сдвинул рейку на «${st.name}»!`);
    } else {
      this.say('Теодолит', `Отсчёт по «${st.name}» снят (${st.trueAngle}° / ${st.trueDist} м). Готово ${this.r04.stakesDone.length}/${R04_STAKES.length}.`);
    }
    this.sync();
    return true;
  }

  r04Finish(refuse = false): boolean {
    if (!this.r04.active || this.r04.done) return false;
    if (!refuse && this.r04.stakesDone.length < R04_STAKES.length) {
      this.deny('union', `Нужно снять все ${R04_STAKES.length} точек межи (готово ${this.r04.stakesDone.length})`);
      return false;
    }
    const res = refuse ? { outcome: 'refused' as const, netShiftMeters: 0 } : evaluateBoundary(this.r04.biases);
    this.r04.active = false;
    this.r04.done = true;
    this.r04.outcome = res.outcome;
    this.leg.set('r04_border', res.outcome);
    this.room.giveXp(R04_CONFIG.xpReward, `Межа (${res.outcome})`);
    this.giveParty({ theodolite: 1 }, 'Евсей-картограф');

    if (res.outcome === 'fair') {
      this.addRep(15, 'Честная межа: колодец у Сухого Ключа, поле поделено с семьёй Гречко');
    } else if (res.outcome === 'klyuch') {
      this.addRep(-15, 'Межа в пользу Сухого Ключа: семья Гречко вынуждена уехать');
    } else if (res.outcome === 'grechko') {
      this.addRep(10, 'Межа в пользу Гречко: Сухой Ключ потерял колодец, Агафья в ярости');
    } else {
      this.addRep(0, 'Отряд отказался: патруль Союза отдал поле Гречко и обложил деревню налогом');
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  // ============================================================================
  // R05 · ШИФР ПО ПЛЁНКАМ «ДНЕВНИК ОСНОВАТЕЛЬНИЦЫ» (МЕХАНИКА 20)
  // ============================================================================

  r05Start(p: Player): boolean {
    if (this.r05.done) { this.deny('union', 'Судьба дневника Ани Зотовой уже решена'); return false; }
    const hasAccess = !!(this.leg.get('union_archive_access') || this.leg.get('r01_winner') || p.inv.anya_diary || p.inv.union_citizen_card || skillValue(p.profile, 'Красноречие') >= 50);
    if (!hasAccess) {
      this.deny('union', 'В архив пускают граждан Поста и после выборов. Или уговорите: Красноречие 50');
      return false;
    }
    this.r05.active = true;
    this.say('Архивариус Ефим', 'Смотрите на поля дневника Ани: рисунок тарелки «Око» и числа «плёнка-секунда-слово». Подставьте голоса из вашего браслета!');
    this.sync();
    return true;
  }

  r05DecodeToken(p: Player, tokenId: string): boolean {
    if (!this.r05.active) this.r05.active = true;
    if (this.r05.done) return false;
    const tk = R05_CIPHER_TOKENS.find(t => t.id === tokenId);
    if (!tk) return false;
    if (this.r05.decodedIds.includes(tk.id)) return true;

    const status = decodeAnyaPage(this.leg.tapes.found, this.leg.tapes.repaired, this.r05.decodedIds);
    const entry = status.tokens.find(t => t.id === tk.id);
    if (!entry?.hasTape) {
      this.deny('union', `Нужна плёнка №${tk.tapeNum} («${entry?.tapeTitle ?? tk.tapeId}») в коллекции браслета ГОЛОСА`);
      return false;
    }
    if (entry.needsRepair) {
      this.deny('union', `Плёнка №${tk.tapeNum} повреждена — сначала почините её в браслете (Ремонт 40 или катушка)`);
      return false;
    }
    this.r05.decodedIds.push(tk.id);
    this.say('Дешифратор Ани', `${p.name} расшифровал фрагмент [${tk.code}]: «${tk.phrase}»`);
    this.sync();
    this.room.saveAll();
    return true;
  }

  r05Decide(choice: 'bravina' | 'gumenyuk' | 'radio' | 'syndicate'): boolean {
    if (this.r05.done) return false;
    const dec = decodeAnyaPage(this.leg.tapes.found, this.leg.tapes.repaired, this.r05.decodedIds);
    if (!dec.canDecide) {
      this.deny('union', `Расшифруйте хотя бы ${R05_CONFIG.minTokensToDecide} фрагментов по плёнкам (сейчас ${dec.solvedCount}/${dec.total})`);
      return false;
    }
    this.r05.active = false;
    this.r05.done = true;
    this.r05.outcome = choice;
    this.leg.set('r05_diary', choice);
    this.room.giveXp(R05_CONFIG.xpReward, `Дневник Ани Зотовой (${choice})`);
    this.giveParty({ anya_diary_copy: 1 }, 'Архивариус Ефим Летописец');

    if (choice === 'bravina') {
      this.addRep(25, 'Бравина зачитала завещание Ани на площади — штурм Ясного стал невозможен!');
      this.say('Комиссар Лидия Бравина', '«Придите с хлебом. Уйдите, если не позовут». Солдаты сняли кепи. Мы будем договариваться миром.');
    } else if (choice === 'radio') {
      this.addRep(20, 'Завещание Ани прозвучало в эфире DJ Лёни на всю долину!');
      this.say('DJ Кривой Лёня', 'Долина слышит голос Матери Хартии! Сторожа Тишины в Изделии зовут южан на вечерний звон.');
    } else if (choice === 'gumenyuk') {
      this.addRep(5, 'Капитан Гуменюк сжёг страницу: «Мёртвые не воюют. А мы — да»');
    } else if (choice === 'syndicate') {
      this.giveParty({ caps: 800 }, 'Синдикат «Сияние»');
      this.addRep(-25, 'Синдикат подделал текст дневника и разжигает войну за Ясное');
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  // ============================================================================
  // R06 · КПП И ДОКУМЕНТЫ «ПРИЗЫВ» (МЕХАНИКА 21)
  // ============================================================================

  r06Start(p: Player, role?: 'inspector' | 'guide'): boolean {
    if (this.r06.done) { this.deny('union', 'Задание «Призыв» уже завершено'); return false; }
    this.r06.active = true;
    this.r06.last = null;
    if (this.room.players.size <= 1) {
      this.r06.roles.set(p.id, 'solo');
    } else {
      const want = role ?? ([...this.r06.roles.values()].includes('inspector') ? 'guide' : 'inspector');
      this.r06.roles.set(p.id, want);
    }
    this.say('КПП «Ворота»', `Смена на КПП открыта! ${p.name} — ${this.r06.roles.get(p.id) === 'guide' ? 'проводник беженцев' : 'инспектор Союза'}.`);
    this.sync();
    return true;
  }

  r06GuideAction(p: Player, act: 'forge' | 'distract'): boolean {
    if (!this.r06.active || this.r06.done) return false;
    const role = this.r06.roles.get(p.id) ?? 'solo';
    if (role === 'inspector') { this.deny('union', 'Вы на посту инспектора — подделывает проводник'); return false; }

    if (act === 'forge') {
      const tech = Math.max(skillValue(p.profile, 'Наука'), skillValue(p.profile, 'Ремонт'));
      if (!p.inv.commissar_stamp && tech < 45) {
        this.deny('union', 'Нужна печать комиссариата (из кармана клерка/Ефима) или Наука/Ремонт 45');
        return false;
      }
      this.r06.forgedCurrent = true;
      this.giveItems(p, { fake_papers: 1 }, 'Подделка на КПП');
      this.say('Проводник КПП', `${p.name} подготовил чистые поддельные бумаги для текущего путника!`);
    } else if (act === 'distract') {
      this.r06.distracted = true;
      this.say('Проводник КПП', `${p.name} отвлёк постового у шлагбаума — досмотр телеги затруднён!`);
    }
    this.sync();
    return true;
  }

  r06InspectAction(p: Player, act: 'search_cart' | 'approve' | 'detain' | 'bribe'): boolean {
    if (!this.r06.active || this.r06.done) return false;
    const t = R06_TRAVELERS[this.r06.travelerIndex];
    if (!t) return false;
    const rule = R06_DAILY_RULES[Math.min(R06_DAILY_RULES.length - 1, this.r06.shiftDay - 1)];

    if (act === 'search_cart') {
      this.r06.hiddenSearched = true;
      if (t.hiddenCargo && !this.r06.distracted) {
        this.say('Досмотр КПП', `В телеге найден тайник: ${t.hiddenCargo}!`);
      } else {
        this.say('Досмотр КПП', this.r06.distracted ? 'Постовой отвлечён — досмотр ничего подозрительного не заметил.' : 'Телега чиста.');
      }
      this.sync();
      return true;
    }

    const check = checkPaperAgainstRule(t, rule, this.room.worldDay, this.r06.forgedCurrent);
    const hasUnseenContraband = !!t.hiddenCargo && !this.r06.hiddenSearched;

    const verdict = (ok: boolean, text: string, pay = 0) => { this.r06.last = { name: t.name, ok, text, pay }; };
    if (act === 'bribe') {
      if (!t.bribeBonds) { this.deny('union', 'Этот путник не предлагает взятку'); return false; }
      verdict(false, 'Вы взяли взятку и пропустили нарушителя. Деньги ваши, выговор тоже.', t.bribeBonds);
      this.giveItems(p, { union_bond: t.bribeBonds }, `Взятка на КПП (${t.name})`);
      this.r06.warnings++;
      if (t.isDraftTarget || t.isBreakout) this.r06.escapedRefugees += t.isBreakout ? 20 : 1;
      this.say('КПП «Ворота»', `${p.name} взял ${t.bribeBonds} облигаций и поднял шлагбаум для ${t.name}.`);
    } else if (act === 'approve') {
      if (t.isDraftTarget || t.isBreakout) this.r06.escapedRefugees += t.isBreakout ? 20 : 1;
      if (check.shouldApprove || (hasUnseenContraband && this.r06.forgedCurrent)) {
        this.r06.score++;
        this.giveItems(p, { union_bond: R06_CONFIG.inspectorPayPerCase }, 'Жалованье КПП');
        this.say('КПП «Ворота»', `Пропущен: ${t.name}.`);
        verdict(true, 'Бумаги в порядке, решение верное.', R06_CONFIG.inspectorPayPerCase);
      } else {
        this.r06.warnings++;
        this.say('Старший смены', `Выговор! Пропущен нарушитель (${check.violations[0] ?? 'подделка'}).`);
        verdict(false, `${t.isDraftTarget || t.isBreakout ? 'Люди ушли на волю. По уставу это нарушение' : 'Пропускать было нельзя'}: ${(check.violations[0] ?? 'подделка').toLowerCase()}.`);
      }
    } else if (act === 'detain') {
      if (!check.shouldApprove) {
        this.r06.score++;
        this.giveItems(p, { union_bond: R06_CONFIG.inspectorPayPerCase }, 'Премия КПП');
        this.say('КПП «Ворота»', `Задержан нарушитель: ${t.name} (${check.violations[0]}).`);
        verdict(true, `Верно, причина: ${check.violations[0].toLowerCase()}.`, R06_CONFIG.inspectorPayPerCase);
      } else {
        this.r06.warnings++;
        this.say('Старший смены', `Жалоба! Задержан добросовестный путник (${t.name}).`);
        verdict(false, 'Бумаги были в порядке, задерживать было не за что.');
      }
    }

    // Переход к следующему путнику или завершение R06
    this.r06.travelerIndex++;
    this.r06.forgedCurrent = false;
    this.r06.hiddenSearched = false;
    this.r06.distracted = false;
    if (this.r06.travelerIndex === 2) this.r06.shiftDay = 2;
    if (this.r06.travelerIndex === 4) this.r06.shiftDay = 3;

    if (this.r06.travelerIndex >= R06_TRAVELERS.length) {
      this.finishR06();
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  private finishR06() {
    this.r06.active = false;
    this.r06.done = true;
    const sabotaged = this.r06.escapedRefugees >= 10;
    const outcome = sabotaged ? 'draft_sabotaged' : 'draft_passed';
    this.r06.outcome = outcome;
    this.leg.set('r06_outcome', outcome);
    this.room.giveXp(R06_CONFIG.xpReward, `Итог призыва (${outcome})`);
    if (sabotaged) {
      this.addRep(-10, `Большой прорыв удался: выведено ${this.r06.escapedRefugees} беженцев! Гарнизон ослаблен, Бравина тайно благодарит`);
      this.say('Лагерь беженцев', 'Люди ушли в Сухой Ключ и Ковчег! Вся долина запомнит доброту банды.');
    } else {
      this.giveParty({ union_bond: 300, union_pass_officer: 1 }, 'Капитан Тарас Гуменюк');
      this.addRep(18, 'Призыв прошёл по уставу: гарнизон усилен, получены облигации и звание');
    }
  }

  // ============================================================================
  // R07 · ВОДНЫЙ ДОГОВОР И ШТУРМ «ЯСНОГО» (МЕХАНИКА 22)
  // ============================================================================

  r07Start(): boolean {
    if (this.r07.done) { this.deny('union', 'Водный договор уже завершён'); return false; }
    if (!this.r07.active) {
      this.r07.active = true;
      this.r07.startDay = this.room.worldDay;
      const ev = evaluateTreaty(this.r07.selectedClauses, this.allFlags(), this.r07.favors, this.r07.lobbied);
      if (!ev.assaultBlocked) {
        this.leg.scheduleIn('union_r07_assault', ev.assaultDaysTotal, 0, {
          kind: 'union_r07_assault',
          say: { who: 'Капитан Тарас Гуменюк', text: 'Время вышло! Договора нет — гарнизон выступает на штурм водохранилища «Ясное»!' },
        });
      }
      this.say('Баржа переговоров', `Открыт Водный конгресс долины! Соберите ≥ ${R07_CONFIG.minClauses} пунктов и согласие делегаций.${ev.assaultBlocked ? ' (Штурм Гуменюка заблокирован!)' : ` Таймер штурма: ${ev.assaultDaysTotal} дн.`}`);
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  r07ToggleClause(clauseId: R07ClauseId): boolean {
    if (!this.r07.active || this.r07.done) return false;
    if (!R07_CLAUSES.some(c => c.id === clauseId)) return false;
    const idx = this.r07.selectedClauses.indexOf(clauseId);
    if (idx >= 0) this.r07.selectedClauses.splice(idx, 1);
    else this.r07.selectedClauses.push(clauseId);
    this.sync();
    return true;
  }

  r07Lobby(p: Player, delId: R07DelegationId): boolean {
    if (!this.r07.active || this.r07.done) return false;
    const d = R07_DELEGATIONS.find(x => x.id === delId);
    if (!d) return false;
    if (!this.r07.revealedRedLines.includes(delId)) this.r07.revealedRedLines.push(delId);
    if (skillValue(p.profile, 'Красноречие') >= 40) {
      this.r07.lobbied[delId] = true;
      this.say(d.leader, `${p.name} убедил нас не спешить вставать из-за стола. Вот наши красные линии — учтите их.`);
    } else {
      this.say(d.leader, `Наши красные линии раскрыты. Хотите голос «ЗА» — выполните нашу просьбу.`);
    }
    this.sync();
    return true;
  }

  r07DoFavor(p: Player, delId: R07DelegationId): boolean {
    if (!this.r07.active || this.r07.done) return false;
    const d = R07_DELEGATIONS.find(x => x.id === delId);
    if (!d || this.r07.favors[delId]) return false;
    const hasCaps = (p.inv.caps ?? 0) >= d.favorCostCaps;
    const hasBonds = (p.inv.union_bond ?? 0) >= d.favorCostCaps;
    if (!hasCaps && !hasBonds) {
      this.deny('union', `Для услуги делегации «${d.name}» нужно ${d.favorCostCaps} крышек или облигаций`);
      return false;
    }
    this.room.take(p, hasCaps ? 'caps' : 'union_bond', d.favorCostCaps);
    this.r07.favors[delId] = true;
    if (!this.r07.revealedRedLines.includes(delId)) this.r07.revealedRedLines.push(delId);
    this.say(d.leader, `Услуга выполнена (${d.favorTitle})! Делегация «${d.name}» теперь гораздо благосклоннее (+2).`);
    this.sync();
    return true;
  }

  r07ExposeSecret(p: Player): boolean {
    if (!p.inv.union_secret_order && !p.inv.union_assault_plan) {
      this.deny('union', 'Нужен секретный приказ Совета или план штурма «Ясного»');
      return false;
    }
    this.leg.set('union_order_exposed', true);
    this.leg.cancel('union_r07_assault');
    this.r07.assaultStarted = false;
    this.say('Баржа переговоров', `${p.name} положил на стол секретные приказы! Угроза штурма «Ясного» сорвана!`);
    this.sync();
    return true;
  }

  r07Sign(partial = false): boolean {
    if (!this.r07.active || this.r07.done) return false;
    const ev = evaluateTreaty(this.r07.selectedClauses, this.allFlags(), this.r07.favors, this.r07.lobbied);
    if (!ev.canSignFull && (!partial || !ev.canSignPartial)) {
      this.deny('union', `Нужно ≥ ${ev.minClauses} пунктов и согласие делегаций (сейчас пунктов ${ev.selectedCount}, согласны ${ev.agreeCount}/${ev.presentCount})`);
      return false;
    }
    this.leg.cancel('union_r07_assault');
    this.r07.active = false;
    this.r07.done = true;
    const outcome = ev.canSignFull ? 'signed_all' : 'signed_partial';
    this.r07.outcome = outcome;
    this.leg.setMany({ union_treaty: outcome, free_valley_water: true });
    this.recalcRates(true);
    this.room.giveXp(R07_CONFIG.xpReward, 'Водный договор подписан');
    this.addRep(ev.canSignFull ? 35 : 15, ev.canSignFull ? 'Водный договор подписан ВСЕМИ общинами!' : 'Подписан частичный Водный договор');
    this.say('Водный конгресс', ev.canSignFull
      ? 'Исторический мир! По долине ставят столбы с двумя флагами, вода бесплатна, а «Ясное» под общей охраной!'
      : 'Договор подписан, но ушедшие делегации не простят компромисса.');
    this.sync();
    this.room.saveAll();
    return true;
  }

  private triggerR07Assault() {
    this.r07.assaultStarted = true;
    this.say('Тревога у плотины', 'Капитан Гуменюк вывел батальон на штурм водохранилища «Ясное»! Выберите исход на столе R07!');
    this.sync();
  }

  r07ResolveAssault(p: Player, choice: 'defend_dam' | 'aid_union' | 'mutiny' | 'force_withdraw'): boolean {
    if (this.r07.done) return false;
    if (!this.r07.active) { this.deny('union', 'Переговоры ещё не начались: откройте их на барже'); return false; }
    if (choice === 'mutiny') {
      const ok = !!(p.inv.union_assault_plan || this.leg.get('r03_outcome') === 'release' || this.leg.get('r03_outcome') === 'bravina');
      if (!ok) {
        this.deny('union', 'Для остановки штурма изнутри нужен план штурма или поддержка Полыни / показания Юрко');
        return false;
      }
    }
    if (choice === 'force_withdraw' && this.leg.get('r02_outcome') !== 'bonds_crash') {
      this.deny('union', 'Союз отзовёт войска сам только при обрушенных облигациях');
      return false;
    }
    this.leg.cancel('union_r07_assault');
    this.r07.active = false;
    this.r07.done = true;
    const map = {
      defend_dam: 'assault_repelled',
      aid_union: 'assault_union',
      mutiny: 'assault_mutiny',
      force_withdraw: 'union_withdrew',
    } as const;
    const outcome = map[choice];
    this.r07.outcome = outcome;
    this.leg.set('union_treaty', outcome);
    this.recalcRates(true);
    this.room.giveXp(R07_CONFIG.xpReward, `Финал линии Союза (${outcome})`);

    if (outcome === 'assault_mutiny') {
      this.addRep(25, 'Солдаты опустили винтовки! Полынь и свидетельство о караване остановили кровопролитие');
    } else if (outcome === 'assault_union') {
      this.addRep(30, 'Водохранилище «Ясное» взято Союзом: посты на дорогах, налог 20%');
    } else if (outcome === 'assault_repelled') {
      this.addRep(-40, 'Штурм отбит ополчением долины! Гуменюк отступает на юг');
    } else {
      this.addRep(-20, 'Совет Союза отозвал войска из-за банкротства. Пост «Элеватор» пустеет');
    }
    this.sync();
    this.room.saveAll();
    return true;
  }

  // ============================================================================
  // ЕДИНЫЙ ОБРАБОТЧИК КОМАНД on(p, msg), VIEW, SAVE / RESTORE
  // ============================================================================

  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object') return false;
    const cmd = String(msg.do ?? '');
    if (!cmd.startsWith('union_') && !cmd.startsWith('r01_') && !cmd.startsWith('r02_') && !cmd.startsWith('r03_') && !cmd.startsWith('r04_') && !cmd.startsWith('r05_') && !cmd.startsWith('r06_') && !cmd.startsWith('r07_')) {
      return false;
    }

    if (Object.hasOwn(CHOICES, cmd) && !Object.entries(CHOICES[cmd]).every(([f, ok]) => ok.includes(msg[f]))) return false;

    // Открытие/закрытие панели HUD
    if (cmd === 'union_open') {
      const t = String(msg.tab ?? ''), tab = Object.hasOwn(TAB_OF, t) ? TAB_OF[t] : t as UnionTab;
      this.openTabs.set(p.id, Object.values(TAB_OF).includes(tab) ? tab : 'exchange');
      this.syncPlayer(p);
      return true;
    }
    if (cmd === 'union_close') {
      const wasPhoto = this.openTabs.get(p.id) === 'photo';
      this.openTabs.set(p.id, null);
      if (wasPhoto) {
        const seat = this.room.chairs?.of(p.id);
        if (seat && Math.hypot(seat.x - (ELEVATOR.photobooth[0] - 0.4), seat.z - ELEVATOR.photobooth[1]) < 0.25) {
          this.room.chairs.leave(p.id);
        }
      }
      this.syncPlayer(p);
      return true;
    }
    if (cmd === 'union_take') {   // листок с доски: дело становится заданием в браслете
      const c = UNION_CASES.find(x => x.tab === msg.tab), m = this.room.mission; if (!c || !m) return false;
      if (!m.flags[`case_${c.tab}`]) { m.flags[`case_${c.tab}`] = true; m.sync(); }
      return true;
    }
    if (cmd === 'union_photo') return this.takePhotoPass(p);
    if (cmd === 'union_work') return this.loadSack(p);
    if (cmd === 'union_surrender') return this.surrender(p);
    if (cmd === 'union_vouch') return this.vouchClearWanted(p);

    // R02
    if (cmd === 'r02_exchange') return this.exchange(p, msg.dir === 'bonds_to_caps' ? 'bonds_to_caps' : 'caps_to_bonds', Number(msg.amount), msg.where === 'gora' ? 'gora' : 'elevator');
    if (cmd === 'r02_rumor') return this.plantRumor(p, String(msg.id ?? ''));
    if (cmd === 'r02_ruin_caps') return this.r02RuinCaps(p);
    if (cmd === 'r02_crash_bonds') return this.r02CrashBonds(p);
    if (cmd === 'r02_counterfeit') return this.r02PrintCounterfeit(p);
    if (cmd === 'r02_heist') return this.r02HeistAction(p, msg.step, msg);

    // R01
    if (cmd === 'r01_start') return this.r01Start(p, Object.hasOwn(R01_CANDIDATES, String(msg.candidate)) ? msg.candidate as R01CandidateId : 'bravina');
    if (cmd === 'r01_act') return this.r01Action(p, msg.kind, msg);

    // R03
    if (cmd === 'r03_start') return this.r03Start();
    if (cmd === 'r03_clue') return this.r03InspectClue(p, String(msg.id ?? ''));
    if (cmd === 'r03_resolve') return this.r03Resolve(p, msg.choice);

    // R04
    if (cmd === 'r04_start') return this.r04Start(p, msg.role);
    if (cmd === 'r04_rod') return this.r04PlaceRod(p, String(msg.stakeId ?? ''), Number(msg.bias ?? 0) as -1 | 0 | 1);
    if (cmd === 'r04_sight') return this.r04Sight(p, msg.stakeId);
    if (cmd === 'r04_finish') return this.r04Finish(!!msg.refuse);

    // R05
    if (cmd === 'r05_start') return this.r05Start(p);
    if (cmd === 'r05_decode') return this.r05DecodeToken(p, String(msg.tokenId ?? ''));
    if (cmd === 'r05_decide') return this.r05Decide(msg.choice);

    // R06
    if (cmd === 'r06_start' && !this.room.mission?.flags.post3_pass) { this.deny('union', 'Сначала сделайте пропуск себе: синяя будка рядом'); return true; }
    if (cmd === 'r06_start') return this.r06Start(p, msg.role);
    if (cmd === 'r06_guide') return this.r06GuideAction(p, msg.act);
    if (cmd === 'r06_inspect') return this.r06InspectAction(p, msg.act);

    // R07
    if (cmd === 'r07_start') return this.r07Start();
    if (cmd === 'r07_toggle') return this.r07ToggleClause(msg.clauseId);
    if (cmd === 'r07_lobby') return this.r07Lobby(p, msg.delId);
    if (cmd === 'r07_favor') return this.r07DoFavor(p, msg.delId);
    if (cmd === 'r07_expose') return this.r07ExposeSecret(p);
    if (cmd === 'r07_sign') return this.r07Sign(!!msg.partial);
    if (cmd === 'r07_assault') return this.r07ResolveAssault(p, msg.choice);

    return false;
  }

  view(playerId: string): UnionView {
    const flags = this.allFlags();
    const playerIds = [...this.room.players.keys()];
    const pIdx = Math.max(0, playerIds.indexOf(playerId));

    // R03: асимметричное деление следов + старение по часам долины
    const elapsedHours = Math.max(0, ((this.room.worldDay - this.r03.startDay) * DAY_MINUTES + (this.room.worldTime - this.r03.startMin)) / 60);
    const visClues = visibleCluesFor(pIdx, playerIds.length, this.r03.seed).map(c => ({
      ...c,
      inspected: this.r03.inspected.includes(c.id),
      stale: elapsedHours > c.maxAgeHours && !this.r03.inspected.includes(c.id),
    }));

    // R04: скрытые смещения рейки видит только игрок с рейкой (или соло)
    const r04Role = this.r04.roles.get(playerId) ?? null;

    // R06: текущий путник и правило дня
    const rule = R06_DAILY_RULES[Math.min(R06_DAILY_RULES.length - 1, this.r06.shiftDay - 1)];
    const traveler = R06_TRAVELERS[this.r06.travelerIndex] ?? null;

    // R07: оценка договора с актуальной таблицей флагов мира
    const evaluation = evaluateTreaty(this.r07.selectedClauses, flags, this.r07.favors, this.r07.lobbied);
    const r07DaysLeft = Math.max(0, this.r07.startDay + evaluation.assaultDaysTotal - this.room.worldDay);

    return {
      openTab: this.openTabs.get(playerId) ?? null,
      rep: this.rep,
      repTier: unionRepTier(this.rep).name,
      wanted: this.isWanted(),
      inCurfew: isUnionCurfew(this.room.worldTime),
      jailLeftSec: Math.ceil(this.jailLeft.get(playerId) ?? 0),
      loudspeaker: unionBroadcastLine(flags, this.broadcastSeq),
      bondRate: this.bondRate,
      goraBondRate: this.goraBondRate,
      counterfeitHeat: this.counterfeitHeat,
      heistStep: this.heistStep,
      heistRoles: Object.fromEntries(this.heistRoles.entries()),
      r01: {
        active: this.r01.active,
        done: this.r01.done,
        winner: this.r01.winner,
        daysLeft: Math.max(0, this.r01.startDay + R01_CONFIG.durationDays - this.room.worldDay),
        dayIndex: Math.max(1, this.room.worldDay - this.r01.startDay + 1),
        myCandidate: this.r01.playerCandidates.get(playerId) ?? this.r01.candidate,
        scores: {
          bravina: { ...this.r01.scores.bravina },
          gumenyuk: { ...this.r01.scores.gumenyuk },
          gang: { ...this.r01.scores.gang },
        },
        actionsToday: this.r01.actionsDay === this.room.worldDay ? this.r01.actionsCount : 0,
        postersUp: [...this.r01.postersUp],
        favorsDone: [...this.r01.favorsDone],
        debateDone: this.r01.debateDone,
        activeDecree: this.r01.activeDecree,
      },
      r03: {
        active: this.r03.active,
        done: this.r03.done,
        outcome: this.r03.outcome,
        visibleClues: visClues,
        inspectedCount: this.r03.inspected.length,
        polynSuspected: this.r03.polynSuspected,
        highwayReady: this.r03.highwayReady,
        polynCompanion: !!flags.polyn_companion,
      },
      r04: {
        active: this.r04.active,
        done: this.r04.done,
        outcome: this.r04.outcome,
        myRole: r04Role,
        stakesDone: [...this.r04.stakesDone],
        currentStake: this.r04.stakesDone.length,
        detectedCheat: this.r04.detectedCheat,
        ...(r04Role === 'rod' || r04Role === 'solo' ? { myBiases: { ...this.r04.biases } } : {}),
      },
      r05: {
        active: this.r05.active,
        done: this.r05.done,
        outcome: this.r05.outcome,
        decoded: decodeAnyaPage(this.leg.tapes.found, this.leg.tapes.repaired, this.r05.decodedIds),
      },
      r06: {
        active: this.r06.active,
        done: this.r06.done,
        outcome: this.r06.outcome,
        myRole: this.r06.roles.get(playerId) ?? null,
        shiftDay: this.r06.shiftDay,
        rule,
        travelerIndex: this.r06.travelerIndex,
        traveler: traveler ? {
          ...traveler,
          // Инспектор не видит тайник, пока не обыскал телегу
          hiddenCargo: (this.r06.roles.get(playerId) === 'guide' || this.r06.hiddenSearched) ? traveler.hiddenCargo : undefined,
        } : null,
        forgedCurrent: this.r06.forgedCurrent,
        hiddenSearched: this.r06.hiddenSearched,
        distracted: this.r06.distracted,
        score: this.r06.score,
        warnings: this.r06.warnings,
        escapedRefugees: this.r06.escapedRefugees,
        last: this.r06.last,
      },
      r07: {
        active: this.r07.active,
        done: this.r07.done,
        outcome: this.r07.outcome,
        daysLeft: r07DaysLeft,
        selectedClauses: [...this.r07.selectedClauses],
        revealedRedLines: [...this.r07.revealedRedLines],
        favors: { ...this.r07.favors },
        lobbied: { ...this.r07.lobbied },
        evaluation,
        assaultStarted: this.r07.assaultStarted,
      },
    };
  }

  /** Вошедшему — картина дел через пару секунд, когда его экран уже слушает: по ней браслет строит задания */
  private hello = new Map<string, number>();
  private greet(dt: number) {
    for (const p of this.room.players.values()) { const t = this.hello.get(p.id) ?? 0; if (t < 0) continue; this.hello.set(p.id, t + dt > 4 ? -1 : t + dt); if (t + dt > 4) this.syncPlayer(p); }
    for (const id of this.hello.keys()) if (!this.room.players.has(id)) this.hello.delete(id);
  }
  syncPlayer(p: Player) {
    p.client?.send('union', this.view(p.id));
  }

  sync() {
    for (const p of this.room.players.values()) this.syncPlayer(p);
  }

  save(): UnionSave {
    return {
      rep: this.rep,
      bondRate: this.bondRate,
      goraBondRate: this.goraBondRate,
      rumorOffset: this.rumorOffset,
      counterfeitDrops: this.counterfeitDrops,
      counterfeitHeat: this.counterfeitHeat,
      heistStep: this.heistStep,
      heistLooted: this.heistLooted,
      r01: {
        active: this.r01.active,
        done: this.r01.done,
        winner: this.r01.winner,
        startDay: this.r01.startDay,
        candidate: this.r01.candidate,
        scores: {
          bravina: { ...this.r01.scores.bravina },
          gumenyuk: { ...this.r01.scores.gumenyuk },
          gang: { ...this.r01.scores.gang },
        },
        actionsDay: this.r01.actionsDay,
        actionsCount: this.r01.actionsCount,
        postersUp: [...this.r01.postersUp],
        favorsDone: [...this.r01.favorsDone],
        debateDone: this.r01.debateDone,
        rigged: this.r01.rigged ? { ...this.r01.rigged } : null,
        activeDecree: this.r01.activeDecree,
      },
      r03: {
        active: this.r03.active,
        done: this.r03.done,
        outcome: this.r03.outcome,
        startDay: this.r03.startDay,
        startMin: this.r03.startMin,
        seed: this.r03.seed,
        inspected: [...this.r03.inspected],
        polynSuspected: this.r03.polynSuspected,
        highwayReady: this.r03.highwayReady,
      },
      r04: {
        active: this.r04.active,
        done: this.r04.done,
        outcome: this.r04.outcome,
        stakesDone: [...this.r04.stakesDone],
        biases: { ...this.r04.biases },
        detectedCheat: this.r04.detectedCheat,
      },
      r05: {
        active: this.r05.active,
        done: this.r05.done,
        outcome: this.r05.outcome,
        decodedIds: [...this.r05.decodedIds],
      },
      r06: {
        active: this.r06.active,
        done: this.r06.done,
        outcome: this.r06.outcome,
        shiftDay: this.r06.shiftDay,
        travelerIndex: this.r06.travelerIndex,
        forgedCurrent: this.r06.forgedCurrent,
        hiddenSearched: this.r06.hiddenSearched,
        distracted: this.r06.distracted,
        score: this.r06.score,
        warnings: this.r06.warnings,
        escapedRefugees: this.r06.escapedRefugees,
      },
      r07: {
        active: this.r07.active,
        done: this.r07.done,
        outcome: this.r07.outcome,
        startDay: this.r07.startDay,
        selectedClauses: [...this.r07.selectedClauses],
        revealedRedLines: [...this.r07.revealedRedLines],
        favors: { ...this.r07.favors },
        lobbied: { ...this.r07.lobbied },
        assaultStarted: this.r07.assaultStarted,
      },
    };
  }

  restore(raw?: UnionSave) {
    delete this.leg.flags[UNION_FACTION.wantedFlag];   // раньше розыск объявляли за оружие в руках и прогулку ночью — прощаем
    this.openTabs.clear();
    this.weaponWarn.clear();
    this.curfewWarn.clear();
    this.jailLeft.clear();
    this.heistRoles.clear();
    this.r01.playerCandidates.clear();
    this.r04.roles.clear();
    this.r06.roles.clear();

    if (!raw || typeof raw !== 'object') {
      this.rep = 0;
      this.bondRate = UNION_FACTION.baseRate;
      this.goraBondRate = UNION_FACTION.baseRate;
      this.rumorOffset = 0;
      this.counterfeitDrops = 0;
      this.counterfeitHeat = 0;
      this.heistStep = 'idle';
      this.heistLooted = false;
      this.r01 = { active: false, done: false, winner: null, startDay: 1, candidate: null, playerCandidates: new Map(), scores: defaultR01Scores(), actionsDay: 1, actionsCount: 0, postersUp: [], favorsDone: [], debateDone: false, rigged: null, activeDecree: null, claqueReadyBy: '' };
      this.r03 = { active: false, done: false, outcome: null, startDay: 1, startMin: 0, seed: 1, inspected: [], polynSuspected: false, highwayReady: false };
      this.r04 = { active: false, done: false, outcome: null, roles: new Map(), stakesDone: [], biases: {}, pendingBias: 0, pendingStake: '', detectedCheat: false };
      this.r05 = { active: false, done: false, outcome: null, decodedIds: [] };
      this.r06 = { active: false, done: false, outcome: null, roles: new Map(), shiftDay: 1, travelerIndex: 0, forgedCurrent: false, hiddenSearched: false, distracted: false, score: 0, warnings: 0, escapedRefugees: 0, last: null };
      this.r07 = { active: false, done: false, outcome: null, startDay: 1, selectedClauses: ['shared_yasnoe', 'bonds_legal_tender', 'zhivitsa_joint_vote'], revealedRedLines: [], favors: {}, lobbied: {}, assaultStarted: false };
      return;
    }

    this.rep = Number.isFinite(raw.rep) ? Math.max(-100, Math.min(100, raw.rep)) : 0;
    this.rumorOffset = Number.isFinite(raw.rumorOffset) ? raw.rumorOffset : 0;
    this.counterfeitDrops = Number.isFinite(raw.counterfeitDrops) ? raw.counterfeitDrops : 0;
    this.counterfeitHeat = Number.isFinite(raw.counterfeitHeat) ? raw.counterfeitHeat : 0;
    this.bondRate = Number.isFinite(raw.bondRate) ? raw.bondRate : calcBondRate(this.allFlags(), this.rumorOffset, this.counterfeitDrops);
    this.goraBondRate = Number.isFinite(raw.goraBondRate) ? raw.goraBondRate : this.bondRate;
    this.heistStep = raw.heistStep ?? 'idle';
    this.heistFlags();   // сохранения до флагов шага
    this.heistLooted = !!raw.heistLooted;

    if (raw.r01) Object.assign(this.r01, raw.r01, { playerCandidates: new Map(), claqueReadyBy: '' });
    if (raw.r03) Object.assign(this.r03, raw.r03);
    if (raw.r04) Object.assign(this.r04, raw.r04, { roles: new Map(), pendingBias: 0, pendingStake: '' });
    if (raw.r05) Object.assign(this.r05, raw.r05);
    if (raw.r06) Object.assign(this.r06, raw.r06, { roles: new Map() });
    if (raw.r07) Object.assign(this.r07, raw.r07);
  }
}
