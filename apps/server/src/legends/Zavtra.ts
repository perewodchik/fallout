// Серверный контроллер города-казино «Прогресс» на Восточном плато (M6.5 П18–П23):
// — Все 6 азартных игр (+ Спортлото-2077), 4 казино, лимиты, подозрение, баны и журнал сидов
// — Обмен жетонов (zavtra_chip), 8 Правил посещения, штрафы, выдворение, расписание дня и 9 городских событий
// — Компаньон Гид-7 (23 точки маршрута, апгрейды у Ладыги), слухи Аркаши, лифт Шпиля
// — Полная серверная логика всех 14 заданий Z01–Z14, 6 финалов Z14 и таймер аварии «Солнца-1»
import { INTERACT, hallAt, isBetween, skillValue, tableOf } from '@db/shared';
import {
  CASINOS, CASINO_IDS, CHIP_ITEM_ID, CHIP_RATES, RACERS, SEKACH_NPCS, SPORTLOTO_PRICE,
  addCasinoSuspicion, calcRaceOdds, checkCasinoAccess, createBlackjackShoe, createRng, createSekachGame,
  emptyCasinoRecord, makeGameSeed, playDice, playRouletteTable, cleanRouletteBets, ROULETTE_SPIN_SEC, SLOT_SPIN_SEC, DICE_ROLL_SEC, playSlots, playSportloto, recordCasinoResult,
  resetDailyIfNeeded, settleRaceBet, shoeNeedsReshuffle, shoeTrueCount, simulateRace, startBlackjackRound,
  stepBlackjackRound, stepSekachGame,
  type BlackjackAction, type BlackjackRound, type BlackjackShoe, type CasinoGameId, type CasinoId,
  type DiceBetKind, type DuetSignal21, type PlayerCasinoRecord, type RaceBetKind, type RaceEntryOdds,
  type RaceSabotage, type RaceSimulation, type SeedLogEntry, type SekachAction,
  type SekachState,
} from '../../../../packages/shared/src/legends/casino.ts';
import {
  ARKASHA_RUMORS, COSMOS_HEIST_BOARD, GUIDE7_TOUR_STOPS, GUIDE7_UPGRADES, SPIRE_FLOORS, ZAVTRA,
  ZAVTRA_ENDINGS, ZAVTRA_EVENTS, ZAVTRA_QUESTS, ZAVTRA_RULES, ZAVTRA_SCHEDULE, directorLineForFlags,
  type HeistStageId, type MsgZavtraView, type TableShow, type SpireFloorId, type ZavtraEndingId, type ZavtraQuestId,
} from '../../../../packages/shared/src/legends/zavtra.ts';
import type { WorldRoom, Player } from '../WorldRoom.ts';
import type { Legends } from './Legends.ts';

export interface ZavtraSave {
  seedCounter: number;
  visitorsCount: number;
  entryMethod: string | null;
  spireFloor: SpireFloorId;
  wantedLevel: 0 | 1 | 2 | 3;
  finesDue: number;
  litterCount: number;
  debtBargu: number;
  debtDays: number;
  lastDayChecked: number;
  slotJackpot: number;
  slotHackedSpins: number;
  slotSpinsTotal: number;
  casinoRecords: Record<string, Record<CasinoId, PlayerCasinoRecord>>;
  seedLog: SeedLogEntry[];
  guide7: {
    recruited: boolean;
    tourActive: boolean;
    currentStop: number;
    completedStops: number[];
    groupScore: number;
    upgrades: string[];
    guide3Rescued: boolean;
  };
  crowd: { anger: number; hunger: number; fear: number; hope: number; outcome: string | null };
  heist: { selected: Record<string, string>; outcome: string | null };
  ringRobot: { chassis: string; weapon: string; core: string; card: string; power: number; built: boolean; wonCup: boolean };
  conZ07: { scene: number; suspicion: number; outcome: string | null };
  z13: { apt58Open: boolean; fragments: string[]; tapeRestored: boolean; core947Found: boolean; memoryShocked: boolean };
  z14: { sun1Fixed: boolean; sun1MeltdownDay: number | null; sun1Melted: boolean; councilChoice: string | null; ribbonReadyBy: string[]; outcome: ZavtraEndingId | null };
  rumors: string[];
  turnstileCheats: number;
}

interface ActiveRaceState {
  running: boolean;
  elapsed: number;
  duration: number;
  lineupIds: string[];
  sabotage: RaceSabotage;
  inspected: Set<string>;
  /** Z05: в этом забеге «Буран» на пульте Оси */
  osya?: boolean;
  bets: { playerId: string; playerName: string; kind: RaceBetKind; targetId: string; target2Id?: string; amount: number }[];
  sim: RaceSimulation | null;
  odds: RaceEntryOdds[];
  lastSummary: string[];
  /** Номер забега: новый — клиенты запускают показ с начала */
  n: number;
}

export class ZavtraController {
  private seedCounter = 100;
  private visitorsCount: number = ZAVTRA.startVisitors;
  private entryMethod: string | null = null;
  private spireFloor: SpireFloorId = 'vestibule';
  private wantedLevel: 0 | 1 | 2 | 3 = 0;
  private finesDue = 0;
  private litterCount = 0;
  private debtBargu = 0;
  private debtDays = 0;
  private lastDayChecked = 1;

  // Казино и столы
  private slotJackpot = 1250;
  private slotHackedSpins = 0;
  private slotSpinsTotal = 0;
  private casinoRecords = new Map<string, Record<CasinoId, PlayerCasinoRecord>>();
  private avgBets = new Map<string, number>();
  private shoes = new Map<CasinoId, BlackjackShoe>();
  private bjRounds = new Map<string, BlackjackRound>();
  private sekachTables = new Map<string, SekachState>();
  private seedLog: SeedLogEntry[] = [];
  private lastRoulette = new Map<string, MsgZavtraView['lastRoulette']>();
  /** Колесо ещё крутится: выплата и слова крупье — когда шарик ляжет */
  private spins = new Map<string, { left: number; pay: () => void }>();
  private lastSlots = new Map<string, MsgZavtraView['lastSlots']>();
  private lastDice = new Map<string, MsgZavtraView['lastDice']>();
  /** Показ у столов: барабаны автомата и кубики видят все, кто рядом (ключ — точка стола) */
  private tables = new Map<string, TableShow>();
  private lastSportloto = new Map<string, MsgZavtraView['lastSportloto']>();
  /** Кто из напарников сейчас «отвлекает» крупье (истекает через 15 с) */
  private distractUntil = new Map<CasinoId, { by: string; at: number }>();

  // Электроипподром
  private race: ActiveRaceState = {
    running: false,
    elapsed: 0,
    duration: 30,
    lineupIds: RACERS.slice(0, 6).map(r => r.id),
    sabotage: {},
    inspected: new Set(),
    bets: [],
    sim: null,
    odds: calcRaceOdds(RACERS.slice(0, 6)),
    lastSummary: ['Ставки на следующий забег Электроипподрома открыты!'],
    n: 0,
  };

  // Городские события и расписание
  private activeEvent: { id: string; title: string; text: string; leftSec: number } | null = null;
  private eventCooldown = 180; // секунд реального времени до следующего городского события
  private blackoutLeftSec = 0;
  private lastScheduleId = '';

  // Гид-7 (Z02)
  private guide7 = {
    recruited: false,
    tourActive: false,
    currentStop: 0,
    completedStops: [] as number[],
    groupScore: 50,
    upgrades: [] as string[],
    guide3Rescued: false,
  };

  // Толпа Сто первого (Z09)
  private crowd = { anger: 38, hunger: 52, fear: 25, hope: 30, outcome: null as string | null };

  // Доска ограбления «Космоса» (Z11)
  private heist = { selected: {} as Record<string, string>, outcome: null as string | null };

  // Железный ринг (Z06)
  private ringRobot = { chassis: 'metelka', weapon: 'saw', core: 'std', card: 'balanced', power: 45, built: false, wonCup: false };

  // Афера «Карнавальная ночь» (Z07)
  private conZ07 = { scene: 0, suspicion: 0, outcome: null as string | null };

  // Квартира 58 и плёнка Лучинского (Z13)
  private z13 = { apt58Open: false, fragments: [] as string[], tapeRestored: false, core947Found: false, memoryShocked: false };

  // Торжественное открытие (Z14) и «Солнце-1»
  private z14 = {
    sun1Fixed: false,
    sun1MeltdownDay: null as number | null,
    sun1Melted: false,
    councilChoice: null as string | null,
    ribbonReadyBy: [] as string[],
    outcome: null as ZavtraEndingId | null,
  };

  private rumors = new Set<string>();
  private turnstileCheats = 0;

  constructor(private room: WorldRoom, private leg: Legends) {
    // Инициализируем башмаки 4 колод для Очка
    for (const c of CASINO_IDS) {
      this.shoes.set(c, createBlackjackShoe(this.nextSeed(`shoe_${c}`), 4));
    }

    // Таймер аварии «Солнца-1» (Чёрная Выставка) — через 7 игровых дней после Z14, если реактор не починен
    this.leg.onEffect('zavtra_sun1_meltdown', () => this.onSun1Meltdown());

    // Сборщики Баргузиных при просрочке долга Z03
    this.leg.onEffect('zavtra_z03_collectors', () => {
      if (this.debtBargu <= 0) return;
      this.room.mission?.say('Илья Баргузин', `Время вышло! Долг семье Баргузиных уже ${this.debtBargu} жетонов. Пройдёмте в Подземный цех — отрабатывать!`);
      this.leg.set('z10_forced_entry', true);
      this.broadcastView();
    });

    // Еженедельная прибыль от будки Оси Каплуна (Z05 ally)
    this.leg.onEffect('zavtra_z05_income', () => {
      if (this.leg.get('race_fixed') !== 'ally') return;
      for (const p of this.room.players.values()) this.room.give(p, { [CHIP_ITEM_ID]: 150 }, 'Будка букмекера (Z05)');
      this.leg.scheduleIn('zavtra_z05_income', 7, 0, {
        kind: 'zavtra_z05_income',
        say: { who: 'Электроипподром', text: 'С вашей букмекерской будки поступила недельная доля: +150 жетонов.' },
      });
    });
  }

  // ——— ВСПОМОГАТЕЛЬНЫЕ МЕТОДЫ ———

  private nextSeed(salt: string): number {
    this.seedCounter += 1;
    return makeGameSeed(this.seedCounter, `${salt}:${this.room.worldDay}:${Math.floor(this.room.worldTime)}`);
  }

  private pushSeedLog(entry: Omit<SeedLogEntry, 'id' | 'day' | 'time'>) {
    this.seedLog.unshift({
      ...entry,
      id: this.seedCounter,
      day: this.room.worldDay,
      time: Math.floor(this.room.worldTime),
    });
    if (this.seedLog.length > 40) this.seedLog.length = 40;
  }

  private recOf(playerId: string, casino: CasinoId): PlayerCasinoRecord {
    let map = this.casinoRecords.get(playerId);
    if (!map) {
      map = {
        cosmos: emptyCasinoRecord(this.room.worldDay),
        aurora: emptyCasinoRecord(this.room.worldDay),
        wheel: emptyCasinoRecord(this.room.worldDay),
        automatics: emptyCasinoRecord(this.room.worldDay),
      };
      this.casinoRecords.set(playerId, map);
    }
    resetDailyIfNeeded(map[casino], this.room.worldDay);
    return map[casino];
  }

  private chipsOf(p: Player): number {
    return p.inv[CHIP_ITEM_ID] ?? 0;
  }

  private takeChipsOrCredit(p: Player, casino: CasinoId, amount: number, allowCredit = false): boolean {
    if (amount <= 0 || !Number.isFinite(amount)) return false;
    const have = this.chipsOf(p);
    if (have >= amount) {
      this.room.take(p, CHIP_ITEM_ID, amount);
      return true;
    }
    if (allowCredit && CASINOS[casino].creditAllowed) {
      const shortage = amount - have;
      if (have > 0) this.room.take(p, CHIP_ITEM_ID, have);
      this.addDebt(shortage, `Кредит за столом «Колеса Обозрения» (+${shortage} жетонов)`);
      return true;
    }
    this.deny(p, `Нужно ${amount} жетонов (у вас ${have}). Обменяйте крышки в Сберкассе Выставки.`);
    return false;
  }

  private giveChips(p: Player, amount: number, from: string) {
    if (amount > 0) this.room.give(p, { [CHIP_ITEM_ID]: Math.floor(amount) }, from);
  }

  private deny(p: Player, text: string) {
    this.room.fx.push({ k: 'deny', id: `zavtra_${p.id}`, text });
  }

  private say(who: string, text: string) {
    this.room.mission?.say(who, text);
  }

  private addVisitors(delta: number, reason?: string) {
    const prevThousand = Math.floor(this.visitorsCount / 1000);
    this.visitorsCount = Math.max(950000, Math.min(1000000, Math.round(this.visitorsCount + delta)));
    this.leg.set('visitors_count', this.visitorsCount);
    const nextThousand = Math.floor(this.visitorsCount / 1000);
    if (nextThousand > prevThousand && delta > 0) {
      this.say('Табло Арки «Прогресс»', `ЩЁЛК! Нас уже ${this.visitorsCount.toLocaleString('ru-RU')}!${reason ? ` (${reason})` : ''}`);
    }
    if (this.visitorsCount >= 990000 && !this.leg.get('z12_sun1_warned')) {
      this.leg.set('z12_sun1_warned', true);
      this.say('Беглый техник (подвал Ады)', 'На табло уже 990 000! Вы понимаете, что «Солнце-1» не выдержит Открытия?! Шесть-девять дней — и плато сгорит!');
    }
    if (this.visitorsCount >= ZAVTRA.targetVisitors && !this.leg.get('z14_ready')) {
      this.leg.set('z14_ready', true);
      this.room.giveXp(1500, 'Миллионный посетитель');
      this.say('Директор', 'МИЛЛИОН! Миллион посетителей!! Товарищи… я столько лет гладил эту ленточку! Объявляю Торжественное открытие в Шаре Шпиля (60-й этаж)!');
    }
  }

  private addDebt(amount: number, reason: string) {
    const wasZero = this.debtBargu <= 0;
    this.debtBargu += Math.max(0, Math.round(amount));
    this.leg.set('debt_bargu', this.debtBargu);
    if (wasZero && this.debtBargu > 0) {
      this.debtDays = 0;
      this.leg.scheduleIn('zavtra_z03_collectors', 7, 0, { kind: 'zavtra_z03_collectors' });
    }
    this.say('Нинель Баргузина', `${reason}. Итого по книге: ${this.debtBargu} жетонов (+10% в сутки).`);
  }

  private isPartnerDistracting(casino: CasinoId, playerId: string): boolean {
    const d = this.distractUntil.get(casino);
    return !!d && d.by !== playerId && this.room.now() < d.at;
  }

  private hasFormalWear(p: Player): boolean {
    return !!(p.inv.luchinsky_jacket || p.inv.guard_uniform || p.inv.zavtra_vip_pass || p.inv.press_pass || this.leg.get('zavtra_formal_wear'));
  }

  private isDisguised(p: Player): boolean {
    return !!(p.inv.guard_uniform || p.inv.luchinsky_jacket || this.leg.get('zavtra_disguised'));
  }

  // ——— ТИК СЕРВЕРА: ЗАБЕГИ, РАСПИСАНИЕ, СОБЫТИЯ, ПРОЦЕНТЫ, БУНТ ———

  update(dt: number) {
    for (const [id, q] of this.spins) if ((q.left -= dt) <= 0) { this.settle(id); this.broadcastView(); this.room.saveAll(); }
    for (const t of this.tables.values()) t.left = Math.max(0, t.left - dt);
    // 1. Блэкаут от сбоя «Солнца-1»
    if (this.blackoutLeftSec > 0) {
      this.blackoutLeftSec = Math.max(0, this.blackoutLeftSec - dt);
    }

    // 2. Активное городское событие
    if (this.activeEvent) {
      this.activeEvent.leftSec -= dt;
      if (this.activeEvent.leftSec <= 0) this.activeEvent = null;
    } else if (this.leg.get('zavtra_entered') && !this.z14.sun1Melted) {
      this.eventCooldown -= dt;
      if (this.eventCooldown <= 0) {
        this.triggerRandomCityEvent();
        this.eventCooldown = 240;
      }
    }

    // 3. Расписание дня города
    const curSlot = ZAVTRA_SCHEDULE.find(s => isBetween(this.room.worldTime, s.from, s.to));
    if (curSlot && curSlot.id !== this.lastScheduleId) {
      this.lastScheduleId = curSlot.id;
      if (this.leg.get('zavtra_entered')) {
        if (curSlot.id === 'salute') this.say('Директор', 'Полдень! «Полуденный салют» — генеральная репетиция Открытия! Фанфары!');
        if (curSlot.id === 'lights') this.say('Директор', 'Двадцать один ноль-ноль! Включаем праздничную подсветку Шпиля и поющие фонтаны!');
        if (curSlot.id === 'curfew') this.say('Старшина', '23:00. Выставка закрывается! Посетителей без номера в Шпиле просим покинуть Проспект.');
      }
    }

    // 4. Смена игровых суток: проценты по долгу Z03 и нарастание голода/злости Z09
    if (this.room.worldDay > this.lastDayChecked) {
      const daysPassed = this.room.worldDay - this.lastDayChecked;
      this.lastDayChecked = this.room.worldDay;
      if (this.debtBargu > 0) {
        for (let i = 0; i < daysPassed; i++) {
          this.debtBargu = Math.round(this.debtBargu * 1.1);
          this.debtDays += 1;
        }
        this.leg.set('debt_bargu', this.debtBargu);
        this.say('Нинель Баргузина', `Проценты выросли, как внуки! Долг Баргузиным: ${this.debtBargu} жетонов (день ${this.debtDays}/7).`);
      }
      if (this.leg.get('zavtra_entered') && !this.crowd.outcome) {
        this.crowd.hunger = Math.min(100, this.crowd.hunger + 8 * daysPassed);
        this.crowd.anger = Math.min(100, this.crowd.anger + 7 * daysPassed);
        if (this.crowd.anger > 80) {
          this.say('Лёха «Гвоздь»', 'Хватит ждать! Злость в Котловане перевалила за 80 — Сто первый идёт на Арку!');
        }
      }
    }

    // 5. Тик активного забега Электроипподрома (30 с)
    if (this.race.running && this.race.sim) {
      this.race.elapsed += dt;
      if (this.race.elapsed >= this.race.duration) {
        this.finishRace();
      }
    }
  }

  private triggerRandomCityEvent() {
    const rng = createRng(this.nextSeed('city_event'));
    // Чем ближе счётчик к миллиону, тем чаще сбой «Солнца-1»
    const flickerBias = this.visitorsCount >= 990000 && !this.z14.sun1Fixed && rng.next() < 0.35;
    const ev = flickerBias ? ZAVTRA_EVENTS[ZAVTRA_EVENTS.length - 1] : ZAVTRA_EVENTS[rng.int(0, ZAVTRA_EVENTS.length - 1)];
    this.activeEvent = { id: ev.id, title: ev.title, text: ev.text, leftSec: 90 };
    if (ev.visitorsDelta) this.addVisitors(ev.visitorsDelta, ev.title);
    if (ev.blackoutSec) this.blackoutLeftSec = ev.blackoutSec;
    if (ev.chipsBonus) {
      const players = [...this.room.players.values()];
      if (players.length) {
        const lucky = players[rng.int(0, players.length - 1)];
        this.giveChips(lucky, ev.chipsBonus, 'Директор («Счастливый посетитель»)');
      }
    }
    this.say('Город «Прогресс»', `${ev.title}: ${ev.text}`);
    this.broadcastView();
  }

  private onSun1Meltdown() {
    if (this.z14.sun1Fixed || this.z14.sun1Melted) return;
    this.z14.sun1Melted = true;
    this.z14.outcome = 'blackout';
    this.blackoutLeftSec = 999999;
    this.leg.setMany({ opening_outcome: 'blackout', sun1_meltdown: true, black_exhibition: true });
    this.say('ТРЕВОГА «СОЛНЦА-1»', 'ПЕРЕГРЕВ РЕАКТОРА! Событие «Чёрная Выставка»! Прожекторы Шпиля гаснут, 3 000 роботов замирают, начинается эвакуация плато!');
    this.broadcastView();
  }

  // ——— ОБРАБОТКА КОМАНД КЛИЕНТА (on(p, msg)) ———

  on(p: Player, msg: any): boolean {
    if (!msg || typeof msg !== 'object') return false;
    const act = String(msg.act ?? msg.do ?? '');
    if (!act) return false;

    let handled = true;
    switch (act) {
      // Обмен жетонов
      case 'exchange': this.cmdExchange(p, msg); break;

      // 4 казино и 6+1 азартных игр
      case 'distract': this.cmdDistract(p, msg); break;
      case 'roulette_play': this.cmdRoulette(p, msg); break;
      case 'bj_deal': this.cmdBlackjackDeal(p, msg); break;
      case 'bj_act': this.cmdBlackjackAct(p, msg); break;
      case 'bj_signal': this.cmdBlackjackSignal(p, msg); break;
      case 'slots_spin': this.cmdSlotsSpin(p, msg); break;
      case 'slots_hack': this.cmdSlotsHack(p); break;
      case 'slots_kick': this.cmdSlotsKick(p); break;
      case 'dice_play': this.cmdDicePlay(p, msg); break;
      case 'sekach_start': this.cmdSekachStart(p, msg); break;
      case 'sekach_act': this.cmdSekachAct(p, msg); break;
      case 'sekach_spot': this.cmdSekachSpot(p, msg); break;
      case 'race_bet': this.cmdRaceBet(p, msg); break;
      case 'race_inspect': this.cmdRaceInspect(p, msg); break;
      case 'race_sabotage': this.cmdRaceSabotage(p, msg); break;
      case 'race_start': this.cmdRaceStart(p); break;
      case 'sportloto_play': this.cmdSportloto(p, msg); break;

      // Правила посещения, штрафы, слухи, Шпиль
      case 'rule_violate': this.cmdViolateRule(p, msg); break;
      case 'fine_pay': this.cmdPayFine(p); break;
      case 'rumor_buy': this.cmdBuyRumor(p, msg); break;
      case 'spire_floor': this.cmdSpireFloor(p, msg); break;

      // Гид-7 (Z02)
      case 'guide_start': this.cmdGuideStart(p); break;
      case 'guide_next': this.cmdGuideNext(p); break;
      case 'guide_choice': this.cmdGuideChoice(p, msg); break;
      case 'guide_question': this.cmdGuideQuestion(p); break;
      case 'guide_upgrade': this.cmdGuideUpgrade(p, msg); break;
      case 'guide_distract': this.cmdGuideDistract(p); break;

      // Задания Z01–Z14
      case 'z01_enter': this.cmdZ01Enter(p, msg); break;
      case 'z03_debt_start': this.cmdZ03StartDebt(p); break;
      case 'z03_resolve': this.cmdZ03Resolve(p, msg); break;
      case 'z04_resolve': this.cmdZ04Resolve(p, msg); break;
      case 'z05_resolve': this.cmdZ05Resolve(p, msg); break;
      case 'z06_build': this.cmdZ06Build(p, msg); break;
      case 'z06_fight': this.cmdZ06Fight(p, msg); break;
      case 'z07_scene': this.cmdZ07Scene(p, msg); break;
      case 'z07_resolve': this.cmdZ07Resolve(p, msg); break;
      case 'z08_resolve': this.cmdZ08Resolve(p, msg); break;
      case 'z09_action': this.cmdZ09Action(p, msg); break;
      case 'z09_resolve': this.cmdZ09Resolve(p, msg); break;
      case 'z10_resolve': this.cmdZ10Resolve(p, msg); break;
      case 'z11_board': this.cmdZ11Board(p, msg); break;
      case 'z11_launch': this.cmdZ11Launch(p); break;
      case 'z12_boost': this.cmdZ12Boost(p, msg); break;
      case 'z13_climb': this.cmdZ13Climb(p); break;
      case 'z13_fragment': this.cmdZ13Fragment(p, msg); break;
      case 'z13_core947': this.cmdZ13Core947(p); break;
      case 'z14_fix_sun1': this.cmdZ14FixSun1(p); break;
      case 'z14_council': this.cmdZ14Council(p, msg); break;
      case 'z14_open': this.cmdZ14Open(p, msg); break;
      case 'sync': this.sendView(p); break;
      default: handled = false;
    }

    if (handled) {
      this.broadcastView();
      this.room.saveAll();
    }
    return handled;
  }

  // ——— ОБМЕН ЖЕТОНОВ ———

  private cmdExchange(p: Player, msg: any) {
    const dir = msg.dir === 'sell' ? 'sell' : 'buy';
    const place = msg.place === 'tolkuchka' ? 'tolkuchka' : 'sberkassa';
    const count = Math.max(1, Math.min(5000, Math.floor(Number(msg.amount) || 10)));
    if (dir === 'buy') {
      const rate = place === 'tolkuchka' ? CHIP_RATES.tolkuchkaBuy : CHIP_RATES.sberkassaBuy;
      const cost = count * rate;
      if ((p.inv.caps ?? 0) < cost) { this.deny(p, `Нужно ${cost} крышек (у вас ${p.inv.caps ?? 0}).`); return; }
      this.room.take(p, 'caps', cost);
      this.giveChips(p, count, place === 'tolkuchka' ? 'Меняла на Толкучке' : 'Сберкасса Выставки');
    } else {
      const rate = place === 'tolkuchka' ? CHIP_RATES.tolkuchkaSell : CHIP_RATES.sberkassaSell;
      if (this.chipsOf(p) < count) { this.deny(p, `Недостаточно жетонов (${this.chipsOf(p)}).`); return; }
      this.room.take(p, CHIP_ITEM_ID, count);
      this.room.give(p, { caps: count * rate }, place === 'tolkuchka' ? 'Меняла на Толкучке' : 'Сберкасса Выставки');
    }
  }

  private cmdDistract(p: Player, msg: any) {
    const casino = this.parseCasino(msg.casino);
    this.distractUntil.set(casino, { by: p.id, at: this.room.now() + 15000 });
    this.say(p.name, `Отвлекает крупье в ${CASINOS[casino].name} (15 секунд для напарника!).`);
  }

  // ——— 1. РУЛЕТКА ———

  private cmdRoulette(p: Player, msg: any) {
    const casino = this.parseCasino(msg.casino);
    const rec = this.recOf(p.id, casino);
    const access = checkCasinoAccess(casino, rec, this.room.worldDay, {
      disguised: this.isDisguised(p),
      hasFormalWear: this.hasFormalWear(p) || casino !== 'cosmos',
    });
    if (!access.ok) { this.deny(p, access.reason!); return; }

    const def = CASINOS[casino];
    if (this.spins.has(p.id)) { this.deny(p, 'Ставок больше нет: колесо ещё крутится.'); return; }
    const bets = cleanRouletteBets(msg.bets), amount = bets.reduce((n, b) => n + b.amount, 0);
    if (!bets.length) { this.deny(p, 'Положите фишку на сукно.'); return; }
    if (amount < def.minBet || amount > def.maxBet) { this.deny(p, `За этим столом ставят от ${def.minBet} до ${def.maxBet} жетонов.`); return; }
    if (!this.takeChipsOrCredit(p, casino, amount, !!msg.credit)) return;

    const seed = this.nextSeed(`roulette_${casino}_${p.id}`);
    const magnetExposed = !!this.leg.get('wheel_rigged_exposed');
    const cheatMode = String(msg.cheat ?? '');
    const res = playRouletteTable(bets, seed, {
      houseMagnetActive: def.hasMagnet && !magnetExposed,
      playerMagnetHijack: cheatMode === 'magnet' && skillValue(p.profile, 'Наука') >= 50,
      postBet: cheatMode === 'postbet' && skillValue(p.profile, 'Проворство') >= 40,
      orbitaNudge: cheatMode === 'orbita' && !!(p.inv.orbita_ball || this.leg.get('cosmos_robbed')),
      partnerDistracting: this.isPartnerDistracting(casino, p.id),
      luck: p.profile.stats['УДЧ'],
      sleight: skillValue(p.profile, 'Проворство'),
    });

    this.spins.set(p.id, { left: ROULETTE_SPIN_SEC, pay: () => {
      if (res.payout > 0) this.giveChips(p, res.payout, def.name);
      if (res.suspicionDelta > 0 || res.caughtCheating) {
        const s = addCasinoSuspicion(casino, rec, res.suspicionDelta, this.room.worldDay, res.caughtCheating);
        if (s.caught && s.message) this.say(def.ownerName, s.message);
      }
      const lim = recordCasinoResult(casino, rec, res.net, this.room.worldDay);
      if (lim.hitLimit && lim.message) this.say(def.ownerName, lim.message);
      const zeroWin = res.number === 0 && bets.some(b => b.kind === 'straight' && b.target === 0);
      this.room.achievements.onCasinoResult(p, 'roulette', {
        net: res.net, bet: amount, payout: res.payout, zeroWin,
        fairWheelWin: def.hasMagnet && magnetExposed && res.payout > 0,
      });
      if (res.zeroRitual && casino === 'cosmos') {
        this.leg.set('scarlett_zero_ritual', true);
        this.say('Скарлетт «Сияние»', '«Всё на зеро» — и выпало зеро?! Смело. Прошу за мой личный стол «Секача».');
      }
    } });

    this.lastRoulette.set(p.id, {
      number: res.number, color: res.color, payout: res.payout, net: res.net,
      seed: res.seed, note: res.note, zeroRitual: res.zeroRitual,
      spin: (this.lastRoulette.get(p.id)?.spin ?? 0) + 1, bets: res.bets, total: amount, left: 0, history: [...(this.lastRoulette.get(p.id)?.history ?? []), res.number].slice(-12),
    });
    this.pushSeedLog({
      casino, game: 'roulette', seed: res.seed, playerId: p.id, playerName: p.name,
      bet: amount, payout: res.payout, summary: `Рулетка: ${res.number} (${res.color})`, cheated: cheatMode || undefined,
    });
  }

  /** Не пускать за столы несколько дней */
  ban(playerId: string, casino: CasinoId, days: number) { const rec = this.recOf(playerId, casino); rec.bannedUntilDay = Math.max(rec.bannedUntilDay, this.room.worldDay + days); }
  /** Шарик лёг (или игрок уходит): отдать выигрыш */
  settle(id: string) { const q = this.spins.get(id); if (!q) return; this.spins.delete(id); q.pay(); }

  // ——— 2. ОЧКО (21) С ПОДСЧЁТОМ КАРТ В ДУЭТЕ ———

  private cmdBlackjackDeal(p: Player, msg: any) {
    const casino = this.parseCasino(msg.casino);
    const rec = this.recOf(p.id, casino);
    const access = checkCasinoAccess(casino, rec, this.room.worldDay, { disguised: this.isDisguised(p) });
    if (!access.ok) { this.deny(p, access.reason!); return; }

    const def = CASINOS[casino];
    const bet = Math.max(def.minBet, Math.min(def.maxBet, Math.floor(Number(msg.amount) || def.minBet)));
    if (!this.takeChipsOrCredit(p, casino, bet, !!msg.credit)) return;

    let shoe = this.shoes.get(casino)!;
    if (shoeNeedsReshuffle(shoe)) {
      shoe = createBlackjackShoe(this.nextSeed(`shoe_${casino}`), 4);
      this.shoes.set(casino, shoe);
      this.say(def.name, 'Крупье «Фортуна» перетасовывает 4 колоды в башмаке.');
    }

    const prevAvg = this.avgBets.get(p.id) ?? bet;
    this.avgBets.set(p.id, Math.round(prevAvg * 0.7 + bet * 0.3));
    const duetPresent = this.room.players.size > 1 && [...this.bjRounds.values()].some(r => r.casino === casino && r.playerId !== p.id && r.baseBet <= def.minBet * 2);

    const round = startBlackjackRound(this.nextSeed(`bj_${p.id}`), casino, p.id, bet, shoe, {
      avgBet: prevAvg,
      duetCounterPresent: duetPresent,
    });
    this.bjRounds.set(p.id, round);

    if (round.suspicionDelta > 0) {
      const s = addCasinoSuspicion(casino, rec, round.suspicionDelta, this.room.worldDay);
      if (s.caught && s.message) this.say(def.ownerName, s.message);
    }
    if (round.phase === 'done') this.finishBlackjack(p, round);
  }

  private cmdBlackjackAct(p: Player, msg: any) {
    const round = this.bjRounds.get(p.id);
    if (!round || round.phase === 'done') return;
    const shoe = this.shoes.get(round.casino)!;
    const action = String(msg.move ?? 'stand') as BlackjackAction;
    const step = stepBlackjackRound(round, action, shoe, extra => this.chipsOf(p) >= extra);
    if (step.error) { this.deny(p, step.error); return; }
    if (step.extraBet > 0) this.room.take(p, CHIP_ITEM_ID, step.extraBet);
    if (step.done) this.finishBlackjack(p, round);
  }

  private finishBlackjack(p: Player, round: BlackjackRound) {
    const def = CASINOS[round.casino];
    const rec = this.recOf(p.id, round.casino);
    if (round.payout > 0) this.giveChips(p, round.payout, `${def.name} (Очко 21)`);
    const lim = recordCasinoResult(round.casino, rec, round.payout - round.bet, this.room.worldDay);
    if (lim.hitLimit && lim.message) this.say(def.ownerName, lim.message);
    const handScore = (cards: { rank: string }[]) => {
      let sum = 0, aces = 0;
      for (const c of cards) { if (c.rank === 'A') { aces++; sum += 11; } else if (c.rank === 'K' || c.rank === 'Q' || c.rank === 'J') sum += 10; else sum += Number(c.rank) || 0; }
      while (sum > 21 && aces > 0) { sum -= 10; aces--; }
      return sum;
    };
    const bjThreeCards21 = round.payout > round.bet && round.hands.some(h => h.length === 3 && handScore(h) === 21);
    this.room.achievements.onCasinoResult(p, 'blackjack', { net: round.payout - round.bet, bet: round.bet, payout: round.payout, bjThreeCards21 });
    this.pushSeedLog({
      casino: round.casino, game: 'blackjack', seed: round.id, playerId: p.id, playerName: p.name,
      bet: round.bet, payout: round.payout, summary: `Очко (21): ${round.resultText}`,
    });
  }

  /** Знак напарника-счетовода в дуэте (Очко 21) */
  private cmdBlackjackSignal(p: Player, msg: any) {
    const signal = (['hot', 'cold', 'hold', 'stand_down'].includes(msg.signal) ? msg.signal : 'hot') as DuetSignal21;
    for (const r of this.bjRounds.values()) {
      if (r.playerId !== p.id) r.partnerSignal = { from: p.name, signal, at: this.room.now() };
    }
    const labels: Record<DuetSignal21, string> = {
      hot: '«Колода горячая — поднимай ставку!» (почесал бровь)',
      cold: '«Колода пустая — ставь минимум» (постучал по стакану)',
      hold: '«Стой на текущих!» (кашлянул)',
      stand_down: '«Охрана смотрит — сворачиваемся!» (снял шляпу)',
    };
    this.say(p.name, `Знак напарнику за столом Очка: ${labels[signal]}`);
  }

  // ——— 3. ИГРОВЫЕ АВТОМАТЫ «СПУТНИК» ———

  /** Точка стола из сообщения: только настоящая точка этой игры в этом казино, иначе первая */
  private tableAt(msg: any, casino: CasinoId, game: 'slots' | 'dice') {
    const at = String(msg.at ?? ''), t = tableOf(at);
    return t && t.casino === casino && t.game === game && INTERACT.some(i => i.id === at) ? at : `zavtra_t_${casino}_${game}_1`;
  }

  private cmdSlotsSpin(p: Player, msg: any) {
    const casino: CasinoId = msg.casino === 'automatics' ? 'automatics' : 'cosmos';
    const rec = this.recOf(p.id, casino);
    const access = checkCasinoAccess(casino, rec, this.room.worldDay, { disguised: this.isDisguised(p) });
    if (!access.ok) { this.deny(p, access.reason!); return; }
    const at = this.tableAt(msg, casino, 'slots'), busy = this.tables.get(at);
    if (this.spins.has(p.id)) { this.deny(p, 'Барабаны ещё крутятся.'); return; }
    if (busy && busy.left > 0) { this.deny(p, `За этим автоматом играет ${busy.byName}.`); return; }

    const stake = [1, 5, 25].includes(Number(msg.stake)) ? Number(msg.stake) : 5;
    if (!this.takeChipsOrCredit(p, casino, stake, false)) return;

    this.slotSpinsTotal += 1;
    const hacked = this.slotHackedSpins > 0;
    if (hacked) this.slotHackedSpins -= 1;

    const seed = this.nextSeed(`slots_${p.id}`);
    const res = playSlots(stake, seed, this.slotJackpot, { horseshoeHacked: hacked, spinCount: this.slotSpinsTotal });
    this.slotJackpot = res.jackpotPoolAfter;
    // выплата и крик автомата — когда встанет третий барабан (баг #141)
    this.spins.set(p.id, { left: SLOT_SPIN_SEC, pay: () => {
      if (res.payout > 0) this.giveChips(p, res.payout, 'Автомат «Спутник»');
      if (res.jackpotWon) this.say('Автомат «Спутник»', `«ПОЕХАЛИ!» ${p.name} сорвал общий джекпот: ${res.payout} жетонов!`);
      const lim = recordCasinoResult(casino, rec, res.net, this.room.worldDay);
      if (lim.hitLimit && lim.message) this.say(CASINOS[casino].ownerName, lim.message);
    } });
    this.tables.set(at, { n: (busy?.n ?? 0) + 1, game: 'slots', by: p.id, byName: p.name, left: SLOT_SPIN_SEC, stake, payout: res.payout, reels: res.reels, jackpot: res.jackpotWon, note: res.shout });
    this.lastSlots.set(p.id, {
      reels: res.reels, payout: res.payout, net: res.net, jackpotWon: res.jackpotWon, seed: res.seed, shout: res.shout,
    });
    this.pushSeedLog({
      casino, game: 'slots', seed: res.seed, playerId: p.id, playerName: p.name,
      bet: stake, payout: res.payout, summary: `«Спутник»: [${res.reels.join(' | ')}]`, cheated: hacked ? 'horseshoe' : undefined,
    });
  }

  private cmdSlotsHack(p: Player) {
    const sci = skillValue(p.profile, 'Наука');
    if (sci < 60) { this.deny(p, `Нужна Наука 60 для установки «подковы» (у вас ${sci}).`); return; }
    this.slotHackedSpins = 30;
    const rec = this.recOf(p.id, 'cosmos');
    addCasinoSuspicion('cosmos', rec, 22, this.room.worldDay);
    this.say(p.name, 'Панель «Спутника» вскрыта — установлена «подкова»! Следующие 30 прокрутов дают выигрыш каждый 10-й раз.');
  }

  private cmdSlotsKick(p: Player) {
    if (p.profile.stats['СИЛ'] < 6) { this.deny(p, 'Нужна Сила ≥ 6, чтобы пнуть автомат «Спутник».'); return; }
    const rng = createRng(this.nextSeed(`kick_${p.id}`));
    const r = rng.next();
    if (r < 0.01) {
      this.giveChips(p, 50, 'Автомат «Спутник» (пинок)');
      this.say('Автомат «Спутник»', 'ДЗЫНЬ! Из приёмника высыпалось 50 жетонов!');
    } else if (r < 0.31) {
      this.applyRuleViolation(p, 'robots', 100);
      this.say('Постовой ПС-4', 'Гражданин! Не пинайте довоенную автоматику! Штраф 100 жетонов.');
    } else {
      this.say(p.name, 'Автомат гулко звякнул, но жетонов не отдал.');
    }
  }

  // ——— 4. КОСТИ «ЗАРИКИ» ———

  private cmdDicePlay(p: Player, msg: any) {
    const casino: CasinoId = msg.casino === 'automatics' ? 'automatics' : 'aurora';
    const rec = this.recOf(p.id, casino);
    const access = checkCasinoAccess(casino, rec, this.room.worldDay, { disguised: this.isDisguised(p) });
    if (!access.ok) { this.deny(p, access.reason!); return; }
    const at = this.tableAt(msg, casino, 'dice'), busy = this.tables.get(at);
    if (this.spins.has(p.id)) { this.deny(p, 'Кубики ещё катятся.'); return; }
    if (busy && busy.left > 0) { this.deny(p, `Кости сейчас бросает ${busy.byName}.`); return; }

    const bet = Math.max(5, Math.min(300, Math.floor(Number(msg.amount) || 10)));
    if (!this.takeChipsOrCredit(p, casino, bet, false)) return;

    const kind = (['over7', 'under7', 'exact7', 'double'].includes(msg.kind) ? msg.kind : 'over7') as DiceBetKind;
    const useLoaded = !!msg.loadedDice && !!(p.inv.loaded_dice || skillValue(p.profile, 'Проворство') >= 40);
    const seed = this.nextSeed(`dice_${p.id}`);
    const res = playDice(kind, bet, seed, {
      loadedDice: useLoaded,
      sleight: skillValue(p.profile, 'Проворство'),
      luck: p.profile.stats['УДЧ'],
    });

    // кубики летят и катятся: выплата — когда легли (баг #143)
    this.spins.set(p.id, { left: DICE_ROLL_SEC, pay: () => {
      if (res.payout > 0) this.giveChips(p, res.payout, 'Кости «Зарики»');
      if (res.suspicionDelta > 0 || res.caughtCheating) {
        const s = addCasinoSuspicion(casino, rec, res.suspicionDelta, this.room.worldDay, res.caughtCheating);
        if (s.caught && s.message) this.say(CASINOS[casino].ownerName, s.message);
      }
      recordCasinoResult(casino, rec, res.net, this.room.worldDay);
      this.room.achievements.onCasinoResult(p, 'dice', { net: res.net, bet, payout: res.payout, diceDoubleSix: res.d1 === 6 && res.d2 === 6 });
    } });
    this.tables.set(at, { n: (busy?.n ?? 0) + 1, game: 'dice', by: p.id, byName: p.name, left: DICE_ROLL_SEC, stake: bet, payout: res.payout, dice: [res.d1, res.d2], kind, note: res.note });
    this.lastDice.set(p.id, { d1: res.d1, d2: res.d2, sum: res.sum, payout: res.payout, net: res.net, seed: res.seed, note: res.note });
    this.pushSeedLog({
      casino, game: 'dice', seed: res.seed, playerId: p.id, playerName: p.name,
      bet, payout: res.payout, summary: `Зарики: [${res.d1}]+[${res.d2}]=${res.sum}`, cheated: useLoaded ? 'loaded_dice' : undefined,
    });
  }

  // ——— 5. «СЕКАЧ» С ПОВАДКАМИ И ДУЭТОМ (МЕХАНИКА 24, Z04) ———

  private cmdSekachStart(p: Player, msg: any) {
    const npcId = Object.hasOwn(SEKACH_NPCS, String(msg.npcId)) ? String(msg.npcId) : 'erast';
    const npc = SEKACH_NPCS[npcId];
    const rec = this.recOf(p.id, npc.casino);
    const access = checkCasinoAccess(npc.casino, rec, this.room.worldDay, { disguised: this.isDisguised(p) });
    if (!access.ok) { this.deny(p, access.reason!); return; }

    const ante = Math.max(10, Math.min(250, Math.floor(Number(msg.ante) || 25)));
    if (!this.takeChipsOrCredit(p, npc.casino, ante, false)) return;

    const marked = !!msg.markedDeck && !!(p.inv.scarlett_deck);
    const stone = !!msg.stoneFace && !!(p.inv.stone_face_tonic);
    if (stone) this.room.take(p, 'stone_face_tonic', 1);

    const seed = this.nextSeed(`sekach_${npcId}_${p.id}`);
    // Z04: финал турнира арендаторов — только против Скарлетт и только после записи у неё (z04_seat); Вета подсказала про перстень — +25 к Восприятию
    const f = this.room.mission?.flags ?? {}, tour = npcId === 'scarlett' && !!f.z04_seat && !f.z04_done, tip = npcId === 'scarlett' && !!f.z04_tell;
    const st = createSekachGame(seed, npc.casino, p.id, npcId, ante, seed, {
      perception: (skillValue(p.profile, 'Восприятие') || p.profile.stats['ВОС'] * 10) + (tip ? 25 : 0),
      markedDeck: marked,
      stoneFace: stone,
      tournament: tour,
    });
    if (tip) st.log.push('Вета говорила: перестала крутить перстень — значит, у Скарлетт Секач.');
    if (tour) st.log.push('Финал турнира арендаторов: фишки по две тысячи, до последней.');
    this.sekachTables.set(p.id, st);
  }

  private cmdSekachAct(p: Player, msg: any) {
    const st = this.sekachTables.get(p.id);
    if (!st || st.phase === 'done') return;
    let action: SekachAction;
    if (msg.kind === 'fold') action = { kind: 'fold' };
    else if (msg.kind === 'raise') action = { kind: 'raise', amount: Number(msg.amount) || st.currentBet };
    else if (msg.kind === 'swap') action = { kind: 'swap', cardIndex: typeof msg.cardIndex === 'number' ? msg.cardIndex : null };
    else action = { kind: 'call' };

    if (action.kind === 'raise' && !this.takeChipsOrCredit(p, st.casino, Math.floor(action.amount), false)) return;

    const step = stepSekachGame(st, action, { perception: p.profile.stats['ВОС'] * 10 });
    if (step.done) {
      const def = CASINOS[st.casino];
      const rec = this.recOf(p.id, st.casino);
      if (st.markedDeck) {
        const caught = createRng(st.seed + 77).next() < 0.25;
        if (caught) {
          addCasinoSuspicion(st.casino, rec, 100, this.room.worldDay, true);
          st.payout = 0;
          st.log.push('Скарлетт узнала свою меченую колоду! Пожизненный запрет в «Космосе»!');
        }
      }
      if (st.payout > 0) this.giveChips(p, st.payout, `${def.name} («Секач»)`);
      recordCasinoResult(st.casino, rec, st.payout - st.currentBet, this.room.worldDay);
      this.pushSeedLog({
        casino: st.casino, game: 'sekach', seed: st.seed, playerId: p.id, playerName: p.name,
        bet: st.currentBet, payout: st.payout, summary: `Секач против ${SEKACH_NPCS[st.npcId]?.name}: ${st.winner}`,
      });
      // Обыграли Скарлетт: это помнит M11 («обыграйте меня в „Секач“»). Финал турнира (Z04) — только за столом после записи у неё
      const won = st.winner === 'player' || st.winner === 'fold_npc';
      this.room.achievements.onCasinoResult(p, 'sekach', {
        net: st.payout - st.currentBet, bet: st.currentBet, payout: st.payout,
        sekachTellWin: won && (!!st.npcTellHint || !!st.spotterSign),
      });
      if (won && st.npcId === 'scarlett' && !this.leg.get('scarlett_beaten')) this.leg.set('scarlett_beaten', true);
      if (st.tournament && won) this.completeZ04(p, this.room.mission?.flags.z04_ilya ? 'family_win' : 'band_win');
      else if (st.tournament) this.loseZ04();
    }
  }

  /** Дуэт в «Секаче»: напарник стоит за спиной NPC и подаёт условный жест */
  private cmdSekachSpot(p: Player, msg: any) {
    const gesture = String(msg.gesture ?? 'почесал нос');
    for (const st of this.sekachTables.values()) {
      if (st.playerId === p.id || st.phase === 'done') continue;
      const npc = SEKACH_NPCS[st.npcId];
      const stealth = skillValue(p.profile, 'Проворство');
      if (stealth < (npc?.perception ?? 60) - 25) {
        addCasinoSuspicion(st.casino, this.recOf(st.playerId, st.casino), 35, this.room.worldDay);
        st.log.push(`Охрана заметила ${p.name} за спиной соперника! Скандал (+35 подозрения).`);
      } else {
        const maxVal = Math.max(...st.npcHand.map(c => c.rank === 'A' ? 14 : c.rank === 'K' ? 13 : Number(c.rank) || 10));
        const revealedStrength = maxVal >= 13 ? 'strong' : maxVal >= 10 ? 'medium' : 'weak';
        st.spotterSign = { from: p.name, gesture, revealedStrength };
        st.log.push(`${p.name} подал условный знак («${gesture}») из-за спины соперника!`);
      }
    }
  }

  // ——— 6. ЭЛЕКТРОИППОДРОМ (МЕХАНИКА 25, Z05) ———

  private currentLineup() {
    return this.race.lineupIds.map(id => RACERS.find(r => r.id === id) ?? RACERS[0]);
  }

  private cmdRaceInspect(p: Player, msg: any) {
    const rep = skillValue(p.profile, 'Ремонт');
    if (rep < 30) { this.deny(p, `Нужен Ремонт 30 для осмотра рысака в стойле (у вас ${rep}).`); return; }
    const id = String(msg.racerId ?? 'raketa');
    this.race.inspected.add(id);
    const r = RACERS.find(x => x.id === id);
    if (r) this.say(p.name, `Осмотр в стойле: ${r.name} — износ ${r.wear}%, нрав «${r.temperLabel}». Таблица Оси явно привирает!`);
    // Z05 в мире: под крышкой «Бурана» — приёмник Оси (docs/locations/progress-v2.md, Р12)
    const m = this.room.mission;
    if (id === 'buran' && m && !m.flags.z05_clue && !this.leg.get('race_fixed')) { m.flags.z05_clue = true; m.flags.z05_heard = true; m.sync(); this.say('Клод', 'Под крышкой у «Бурана» приёмник на изоленте. Не заводской: кто-то рулит рысаком по радио.'); }
  }

  private cmdRaceSabotage(p: Player, msg: any) {
    const mode = String(msg.mode ?? '');
    const targetId = String(msg.racerId ?? 'raketa');
    if (mode === 'bearing') {
      const rep = skillValue(p.profile, 'Ремонт');
      if (rep < 40) { this.deny(p, `Нужен Ремонт 40 для подкрутки подшипника ночью (у вас ${rep}).`); return; }
      this.race.sabotage.sabotagedBearingId = targetId;
      this.say(p.name, `Ночью в стойле подкручен подшипник рысаку «${targetId}»!`);
    } else if (mode === 'lube') {
      if (p.inv.ladyga_lube) this.room.take(p, 'ladyga_lube', 1);
      else if (!this.takeChipsOrCredit(p, 'automatics', 120, false)) return;
      this.race.sabotage.lubeTargetId = targetId;
      this.say(p.name, `Рысак «${targetId}» заправлен «смазкой» Ладыги (+скорость, 10% риск взрыва на финише!).`);
    } else if (mode === 'remote') {
      this.race.sabotage.remoteTargetId = targetId;
      this.race.sabotage.remoteMode = msg.remoteMode === 'slow' ? 'slow' : 'boost';
      this.say(p.name, `Пульт Оси настроен на «${targetId}» (${this.race.sabotage.remoteMode === 'boost' ? 'форсаж' : 'тормоз'}).`);
    } else if (mode === 'custom') {
      this.race.sabotage.customRacer = { name: String(msg.name || 'Молния-67').slice(0, 24), speed: 94, stamina: 90 };
      this.say(p.name, `Собственный рысак банды «${this.race.sabotage.customRacer.name}» заявлен на 6-ю дорожку!`);
    }
    this.recalcRaceOdds();
  }

  private recalcRaceOdds() {
    const pool: Record<string, number> = {};
    for (const b of this.race.bets) pool[b.targetId] = (pool[b.targetId] ?? 0) + b.amount;
    this.race.odds = calcRaceOdds(this.currentLineup(), pool, !this.leg.get('race_fixed'));
  }

  private cmdRaceBet(p: Player, msg: any) {
    if (this.race.running) { this.deny(p, 'Ставки закрыты — рысаки уже на треке!'); return; }
    const amount = Math.max(5, Math.min(400, Math.floor(Number(msg.amount) || 20)));
    if (!this.takeChipsOrCredit(p, 'automatics', amount, false)) return;
    const kind = (['win', 'place', 'exacta', 'buran_upset'].includes(msg.kind) ? msg.kind : 'win') as RaceBetKind;
    const targetId = kind === 'buran_upset' ? 'buran' : String(msg.targetId ?? 'raketa');
    this.race.bets.push({
      playerId: p.id, playerName: p.name, kind, targetId,
      target2Id: typeof msg.target2Id === 'string' ? msg.target2Id : undefined,
      amount,
    });
    this.recalcRaceOdds();
  }

  private cmdRaceStart(p: Player) {
    if (this.race.running) return;
    this.recalcRaceOdds();
    const seed = this.nextSeed(`race_${p.id}`);
    if (this.room.mission?.flags.z05_deal && !this.leg.get('race_fixed')) this.race.sabotage = { ...this.race.sabotage, remoteTargetId: 'buran', remoteMode: 'boost' };   // Z05: пульт Оси
    this.race.sim = simulateRace(this.currentLineup(), seed, this.race.sabotage);
    this.race.running = true;
    this.race.elapsed = 0;
    this.race.n += 1;
    this.race.duration = 12; // сжатый динамичный забег (в лоре 30с, в HUD 12с чтобы веселее играть)
    this.race.osya = !!this.room.mission?.flags.z05_deal && !this.leg.get('race_fixed');
    this.say('Ося Каплун', 'СТАВОК БОЛЬШЕ НЕТ! Рысаки Электроипподрома пошли по первому кругу!');
  }

  private finishRace() {
    const sim = this.race.sim;
    this.race.running = false;
    if (!sim) return;

    const summary = [...sim.commentary];
    const osya = this.race.osya && sim.order[0] === 'buran' ? this.race.bets.filter(b => b.targetId === 'buran' && (b.kind === 'win' || b.kind === 'buran_upset')) : [];
    for (const b of this.race.bets) {
      const pl = this.room.players.get(b.playerId);
      const res = settleRaceBet(b, sim, this.race.odds);
      if (pl) {
        if (res.payout > 0) this.giveChips(pl, res.payout, 'Электроипподром');
        recordCasinoResult('automatics', this.recOf(pl.id, 'automatics'), res.payout - b.amount, this.room.worldDay);
        const odd = this.race.odds.find(o => o.racerId === b.targetId)?.winOdds ?? 0;
        this.room.achievements.onCasinoResult(pl, 'races', {
          net: res.payout - b.amount, bet: b.amount, payout: res.payout,
          raceUnderdogWin: res.won && (b.kind === 'buran_upset' || odd >= 4),
        });
      }
      summary.push(`${b.playerName}: ${res.note}`);
      this.pushSeedLog({
        casino: 'automatics', game: 'race', seed: sim.seed, playerId: b.playerId, playerName: b.playerName,
        bet: b.amount, payout: res.payout, summary: `Ипподром: 1-й ${sim.racers[0]?.name} · ${res.won ? 'выигрыш' : 'мимо'}`,
      });
    }

    if (this.race.osya) this.osyaPayday(osya.map(b => b.playerId));
    this.race.osya = false;
    this.race.lastSummary = summary;
    this.race.bets = [];
    this.race.sabotage = {};
    this.say('Электроипподром', summary[summary.length - 1] ?? `Победил ${sim.racers[0]?.name}!`);
    this.broadcastView();
  }

  // ——— 7. «СПОРТЛОТО-2077» ———

  private cmdSportloto(p: Player, msg: any) {
    if (!this.takeChipsOrCredit(p, 'aurora', SPORTLOTO_PRICE, false)) return;
    const picked = Array.isArray(msg.numbers) ? msg.numbers.map(Number) : [7, 14, 23, 31, 42, 47];
    const seed = this.nextSeed(`loto_${p.id}`);
    const rigged = msg.rigZ12 && this.leg.get('zavtra_entered') ? 4 : undefined;
    const res = playSportloto(picked, seed, rigged);
    if (res.payout > 0) this.giveChips(p, res.payout, 'Спортлото-2077');
    this.room.achievements.onCasinoResult(p, 'sportloto', { net: res.payout - SPORTLOTO_PRICE, bet: SPORTLOTO_PRICE, payout: res.payout, lotoMatches: res.matches });
    if (rigged) this.addVisitors(600, '«Счастливый билет» Спортлото');
    this.lastSportloto.set(p.id, res);
    this.pushSeedLog({
      casino: 'aurora', game: 'sportloto', seed: res.seed, playerId: p.id, playerName: p.name,
      bet: SPORTLOTO_PRICE, payout: res.payout, summary: `Спортлото: [${res.drawn.join(',')}] · совп. ${res.matches}`,
    });
  }

  // ——— ПРАВИЛА ПОСЕЩЕНИЯ, ШТРАФЫ, СЛУХИ И ЛИФТ ШПИЛЯ ———

  private applyRuleViolation(p: Player, ruleId: string, overrideFine?: number) {
    const rule = ZAVTRA_RULES.find(r => r.id === ruleId);
    if (!rule) return;
    // Если Старшина — союзник (после Z10), мелкие нарушения игнорируются
    if (this.leg.get('shop_freed') && rule.wantedBump <= 1) {
      this.say('Старшина', 'Гражданин… а, это вы. Помню вашу помощь с Правилом 12. Проходите.');
      return;
    }
    const fine = overrideFine ?? rule.fineChips;
    this.finesDue += fine;
    if (rule.id === 'litter') {
      this.litterCount += 1;
      if (this.litterCount === 10) {
        this.say('Директор (на весь проспект)', `ПОЗОР! Посетитель ${p.name} в ДЕСЯТЫЙ раз бросил окурок на Проспекте Республик! Уборщик «Метёлка», аплодисменты!`);
      }
    }
    this.wantedLevel = Math.min(3, Math.max(this.wantedLevel, rule.wantedBump)) as 0 | 1 | 2 | 3;
    this.room.achievements.onProgressFine();
    this.leg.set('zavtra_wanted', this.wantedLevel);
    this.say('Директор', rule.directorQuip);
  }

  private cmdViolateRule(p: Player, msg: any) {
    this.applyRuleViolation(p, String(msg.ruleId ?? 'litter'));
  }

  private cmdPayFine(p: Player) {
    if (this.finesDue <= 0 && this.wantedLevel === 0) return;
    const pay = Math.max(25, this.finesDue);
    if (!this.takeChipsOrCredit(p, 'cosmos', pay, false)) return;
    this.finesDue = 0;
    this.wantedLevel = 0;
    this.leg.set('zavtra_wanted', 0);
    this.say('Старшина', 'Квитанция погашена. Розыск снят. Приятного отдыха на Выставке «Прогресс-2077»!');
  }

  private cmdBuyRumor(p: Player, msg: any) {
    const r = ARKASHA_RUMORS.find(x => x.id === msg.id) ?? ARKASHA_RUMORS.find(x => !this.rumors.has(x.id));
    if (!r) { this.deny(p, 'Аркаша уже рассказал вам все городские слухи.'); return; }
    if (!this.takeChipsOrCredit(p, 'cosmos', r.price, false)) return;
    this.rumors.add(r.id);
    this.leg.addCaseEntry({ id: `rumor_${r.id}`, caseId: r.hintQuest, title: `Слух Аркаши (${r.hintQuest})`, kind: 'note', body: r.text });
    this.say('Аркаша (чистильщик обуви)', r.text);
  }

  private cmdSpireFloor(p: Player, msg: any) {
    const floorId = String(msg.floor) as SpireFloorId;
    const def = SPIRE_FLOORS.find(f => f.id === floorId);
    if (!def) return;
    if (floorId === 'machine_halls' && this.room.mission?.flags.m11_key) { const it = INTERACT.find(i => i.id === 'zh_up_sun')!; if (hallAt(p.s.x)?.id === 'spire') { p.client?.send('panel', { kind: '', id: '' }); this.room.mission.travel(p, it); } }
    const hasMaster = !!(p.inv.gen_pass_1 || this.leg.get('gen_pass_1'));
    if (def.needFlag && !hasMaster && !this.leg.get(def.needFlag)) {
      this.deny(p, `Этаж «${def.name}» закрыт (${def.access}).`);
      return;
    }
    this.spireFloor = floorId;
    this.say('Лифт Шпиля (Директор)', `Этаж ${def.floors}: ${def.name}. Кстати, знаете анекдот 2075 года про инженера и гвоздику?`);
  }

  // ——— КОМПАНЬОН ГИД-7 И 23 ТОЧКИ (Z02, МЕХАНИКА 33) ———

  private cmdGuideStart(p: Player) {
    this.guide7.tourActive = true;
    if (this.guide7.currentStop === 0) this.guide7.currentStop = 1;
    this.say('Гид-7', `Ура! Настоящая экскурсионная группа! ${p.name}, посмотрите налево — Арка «Прогресс»! Пожалуйста, задавайте вопросы!`);
  }

  private cmdGuideNext(p: Player) {
    if (!this.guide7.tourActive) this.cmdGuideStart(p);
    const cur = this.guide7.currentStop;
    if (cur >= 1 && !this.guide7.completedStops.includes(cur)) this.guide7.completedStops.push(cur);
    if (cur < GUIDE7_TOUR_STOPS.length) {
      this.guide7.currentStop = cur + 1;
      const stop = GUIDE7_TOUR_STOPS[this.guide7.currentStop - 1];
      this.guide7.groupScore = Math.min(100, this.guide7.groupScore + 3);
      this.say('Гид-7', `Точка ${stop.num}/23 · ${stop.title}: «${stop.quote2077}»`);
    } else {
      this.finishGuideTour(p);
    }
  }

  private cmdGuideChoice(p: Player, msg: any) {
    const stopNum = Number(msg.stop ?? this.guide7.currentStop);
    const stop = GUIDE7_TOUR_STOPS.find(s => s.num === stopNum);
    const ch = stop?.scene?.choices.find(c => c.id === msg.choiceId);
    if (!stop || !ch) return;
    if (ch.id === 'rescue3') {
      if (this.chipsOf(p) >= 50) this.room.take(p, CHIP_ITEM_ID, 50);
      this.guide7.guide3Rescued = true;
    }
    this.guide7.groupScore = Math.max(0, Math.min(100, this.guide7.groupScore + ch.scoreDelta));
    if (!this.guide7.completedStops.includes(stop.num)) this.guide7.completedStops.push(stop.num);
    if (ch.flag) this.leg.set(ch.flag, true);
    this.say('Гид-7', ch.rewardText);
    if (stop.num === 23) this.finishGuideTour(p);
  }

  private finishGuideTour(p: Player) {
    this.guide7.tourActive = false;
    if (this.guide7.groupScore >= 60 && !this.guide7.recruited) {
      this.guide7.recruited = true;
      this.leg.set('guide7_companion', true);
      this.leg.set('zavtra_orbita_open', true);
      this.room.giveXp(900, 'Экскурсия для бедных (Гид-7 завербован)');
      for (const pl of this.room.players.values()) this.room.give(pl, { zavtra_guidebook: 1 }, 'Гид-7');
      this.say('Гид-7', 'Экскурсия окончена! Это было по-настоящему! Принимайте меня в банду — я открою вам любую служебную дверь Выставки!');
    }
  }

  private cmdGuideQuestion(_p: Player) {
    this.guide7.groupScore = Math.min(100, this.guide7.groupScore + 6);
    this.say('Гид-7', 'ВОПРОС?! Вы задали вопрос! В 2163 году я придумал шутку: почему робот не играет в кости? Потому что он уже знает сид! Ха-ха!');
  }

  private cmdGuideUpgrade(p: Player, msg: any) {
    const up = GUIDE7_UPGRADES.find(u => u.id === msg.id);
    if (!up || this.guide7.upgrades.includes(up.id)) return;
    if (!this.takeChipsOrCredit(p, 'automatics', up.costChips, false)) return;
    this.guide7.upgrades.push(up.id);
    if (up.id === 'memory') {
      this.addZ13Fragment('guide7');
    }
    this.say('Мастер Ладыга', `Готово! Установил Гиду-7 «${up.name}». ${up.desc}`);
  }

  private cmdGuideDistract(_p: Player) {
    if (!this.guide7.recruited) return;
    this.wantedLevel = Math.max(0, this.wantedLevel - 1) as 0 | 1 | 2 | 3;
    this.say('Гид-7', 'Постовой! Постовой, не мешайте — у меня официальная экскурсия 2077 года! Проходите, товарищи!');
  }

  // ——— ВСЕ 14 ЗАДАНИЙ Z01–Z14 ———

  private cmdZ01Enter(p: Player, msg: any) {
    const route = String(msg.route ?? 'ticket');
    if (route === 'ticket') {
      if ((p.inv.caps ?? 0) >= ZAVTRA.ticketCaps) this.room.take(p, 'caps', ZAVTRA.ticketCaps);
      else if (this.chipsOf(p) >= ZAVTRA.ticketChips) this.room.take(p, CHIP_ITEM_ID, ZAVTRA.ticketChips);
      else { this.deny(p, `Билет стоит ${ZAVTRA.ticketCaps} крышек или ${ZAVTRA.ticketChips} жетонов.`); return; }
      this.room.give(p, { zavtra_ticket: 1 }, 'Касса Арки «Прогресс»');
    } else if (route === 'invite') {
      if (!this.room.mission?.towns.m11.on) return;
      this.room.give(p, { zavtra_ticket: 1 }, 'Директор, по приглашению');
    } else if (route === 'press') {
      this.room.give(p, { press_pass: 1 }, 'Киоск «Правда Завтра»');
    } else if (route === 'wall') {
      if (this.chipsOf(p) >= 10) this.room.take(p, CHIP_ITEM_ID, 10);
      this.say('Пятак', 'Тихо, постовой повернулся! Ныряйте в дыру у депо — только билета у вас нет, на глаза Старшине не лезьте!');
    }
    this.entryMethod = route;
    if (!this.leg.get('zavtra_entered')) {
      this.leg.setMany({ zavtra_entered: true, zavtra_entry_route: route });
      this.addVisitors(Math.max(1, this.room.players.size), 'Новый посетитель');
      this.room.giveXp(400, 'Входной билет в город «Прогресс»');
      for (const pl of this.room.players.values()) this.giveChips(pl, 50, 'Приветственный бонус Выставки');
      this.say('Директор', `Товарищи посетители! Вы — ${this.visitorsCount.toLocaleString('ru-RU')}-й гость Выставки! Добро пожаловать в будущее!`);
    }
  }

  private cmdZ03StartDebt(_p: Player) {
    if (this.debtBargu > 0 || this.leg.get('z03_outcome')) return;
    this.addDebt(2000, 'Вы проснулись на вершине «Колеса Обозрения» с распиской на 2 000 жетонов');
  }

  private cmdZ03Resolve(p: Player, msg: any) {
    if (this.debtBargu <= 0) { this.deny(p, 'Это дело уже закрыто'); return; }
    const path = String(msg.path ?? 'expose');
    if (path === 'pay') {
      const owe = Math.max(2000, this.debtBargu);
      if (!this.takeChipsOrCredit(p, 'cosmos', owe, false)) return;
      this.debtBargu = 0;
      this.leg.setMany({ debt_bargu: 0, z03_outcome: 'paid' });
      this.say('Нинель Баргузина', 'Умницы! Всегда приятно иметь дело с честными людьми.');
    } else if (path === 'win_magnet') {
      this.debtBargu = 0;
      this.leg.setMany({ debt_bargu: 0, z03_outcome: 'win_magnet' });
      this.say('Феликс', 'Перехватили магнит прямо под носом у Мамы Нины! Долг списан — но берегитесь её сыновей.');
    } else if (path === 'expose') {
      this.debtBargu = 0;
      this.leg.setMany({ debt_bargu: 0, wheel_rigged_exposed: true, z03_outcome: 'exposed' });
      this.giveChips(p, 1000, 'Директор (награда за честность Z03)');
      this.say('Старшина', 'Электромагнит изъят! Стол «Колесо фортуны» опечатан, семья Баргузиных оштрафована!');
    } else if (path === 'burn_ledger') {
      this.debtBargu = 0;
      this.leg.setMany({ debt_bargu: 0, wheel_rigged_exposed: true, debt_ledger_burned: true, z03_outcome: 'burned' });
      this.crowd.hope = Math.min(100, this.crowd.hope + 20);
      this.say('Лёха «Гвоздь»', 'Книга должников сгорела дотла! Триста человек в Сто первом свободны! Вы наши друзья навсегда!');
    } else {
      this.debtBargu = 0;
      this.leg.setMany({ debt_bargu: 0, z03_outcome: 'forged' });
      this.say('Эраст Вольный', 'Подпись фальшивая — почерк моей бывшей актрисы! Долг аннулирован, а труппа ждёт вас на Z07.');
    }
    this.leg.cancel('zavtra_z03_collectors');
    this.room.giveXp(1100, 'Колесо Обозрения');
  }

  private cmdZ04Resolve(p: Player, msg: any) {
    this.completeZ04(p, msg.path === 'family_win' ? 'family_win' : 'band_win');
  }

  private completeZ04(p: Player, path: 'band_win' | 'family_win') {
    if (this.leg.get('card_champion')) return;
    this.leg.setMany({ card_champion: path === 'band_win' ? true : 'family', zavtra_orbita_open: true });
    const m = this.room.mission; if (m) { m.flags.z04_done = true; if (path === 'band_win') m.flags.z04_win = true; else m.flags.z04_family = true; m.flags.z04_seat = false; m.sync(); }
    this.giveChips(p, path === 'band_win' ? 1500 : 800, 'Турнир арендаторов по «Секачу» (Z04)');
    this.room.giveXp(250, 'Секач по-крупному');
    this.say('Скарлетт «Сияние»', path === 'band_win'
      ? 'Двадцать лет никто не обыгрывал меня за этим столом… Что ж. Место в Совете арендаторов ваше. Выпьем.'
      : 'Отличная игра. Ваша семья получает кресло в Совете.');   // обе реплики записаны в озвучку: текст не менять
    if (path === 'family_win') this.say('Илья Баргузин', 'Кресло наше, половина выигрыша ваша, как договаривались. В Книгу не запишу, честное слово.');
    this.room.saveAll();
  }
  /** Z04: финал проигран — кресло снова свободно, записаться можно ещё раз */
  private loseZ04() {
    const m = this.room.mission; if (!m?.flags.z04_seat) return;
    m.flags.z04_seat = false; m.sync();
    this.say('Скарлетт «Сияние»', 'Кресло остаётся пустым. Красиво проиграли, мне понравилось. Захотите ещё раз, взнос тот же.');
  }

  /** Z05 в мире: подставной забег прошёл. Поставили на «Бурана» — Ося забирает свои две тысячи на долг, будка остаётся при нём */
  private osyaPayday(ids: string[]) {
    const m = this.room.mission; if (!m) return;
    const who = ids.map(id => this.room.players.get(id)).filter((q): q is Player => !!q).sort((a, b) => this.chipsOf(b) - this.chipsOf(a))[0];
    if (!who) { this.say('Ося Каплун', 'Вы что, не поставили?! «Буран» пришёл первым, а касса Баргузиных при своих. Ладно, пульт ещё живой. Следующий забег.'); return; }
    const back = Math.min(2000, this.chipsOf(who)); if (back > 0) this.room.take(who, CHIP_ITEM_ID, back);
    m.flags.z05_ally = true; m.flags.z05_done = true; m.sync();
    this.leg.set('race_fixed', 'ally');
    this.leg.scheduleIn('zavtra_z05_income', 7, 0, { kind: 'zavtra_z05_income' });
    this.room.giveXp(120, 'Электроипподром');
    this.say('Ося Каплун', `Пришёл! «Буран» пришёл! ${back} жетонов — на долг, как договаривались. Пульт я выкинул, будку оставлю. С будки вам доля, раз в неделю.`);
    this.room.saveAll();
  }

  private cmdZ05Resolve(p: Player, msg: any) {
    if (this.leg.get('race_fixed')) { this.deny(p, 'Это дело уже закрыто'); return; }
    const path = String(msg.path ?? 'ally');
    const val = path === 'betray_nina' ? 'nina' : path === 'report_law' ? 'law' : path === 'own_racer' ? 'custom' : 'ally';
    this.leg.set('race_fixed', val);
    this.room.giveXp(1000, 'Электроипподром');
    if (val === 'ally') {
      this.giveChips(p, 600, 'Ося Каплун (Z05)');
      this.leg.scheduleIn('zavtra_z05_income', 7, 0, { kind: 'zavtra_z05_income' });
      this.say('Ося Каплун', '«Буран» взял тридцать к одному! Я ухожу на юг, а будка букмекера — ваша!');
    } else if (val === 'nina') {
      this.giveChips(p, 400, 'Нинель Баргузина (Z05)');
      this.say('Нинель Баргузина', 'Спасибо за бдительность. Ося теперь поработает у Директора в Подземном цехе.');
    } else if (val === 'law') {
      this.giveChips(p, 500, 'Старшина (Z05)');
      this.say('Старшина', 'Пульт саботажа изъят! Электроипподром очищен от мошенников.');
    } else {
      this.giveChips(p, 1200, 'Электроипподром (свой рысак Z05)');
      this.say('Ося Каплун', 'Ваш самодельный рысак обошёл всех! Забирайте пожизненное стойло и куш!');
    }
  }

  /** Z11 в мире: бак вскрыт (люк у ракеты — ProgressQuests.ts). Реплики Скарлетт те же, что записаны в озвучку: текст не менять */
  heistDone(clean: boolean) {
    if (this.heist.outcome) return false;
    this.heist.outcome = clean ? 'clean' : 'loud';
    this.leg.setMany({ cosmos_robbed: this.heist.outcome, sun1_report_found: true, zavtra_tech_access: true });
    if (clean) this.say('Скарлетт «Сияние»', 'Пустой топливный бак… и ни одной царапины. Вы хороши. Но вы нашли мой отчёт «Пусть горит» — давайте поговорим как взрослые.');
    else {
      this.wantedLevel = 3;
      this.addVisitors(-1200, 'Перестрелка на ракете «Космоса»');
      this.say('Скарлетт «Сияние»', 'ТРЕВОГА НА ФЕРМЕ! Они уносят золото и отчёт о «Солнце-1»! Закрыть «Космос»!');
    }
    return true;
  }
  /** Z09 в мире: исход бунта Сто первого (разговоры — legends/progress.ts, развязки — ProgressQuests.ts). Посетителей меняет так же, как старая вкладка */
  resolveCrowd(path: 'fed' | 'leader_gvozd' | 'leader_ada' | 'calmed') {
    if (this.crowd.outcome) return false;
    this.crowd.outcome = path; this.leg.set('slum_uprising', path);
    if (path === 'fed') { this.crowd.hunger = Math.max(0, this.crowd.hunger - 40); this.crowd.anger = Math.max(0, this.crowd.anger - 30); }
    if (path === 'leader_gvozd') this.addVisitors(-1500, 'Бунт Сто первого');
    if (path === 'leader_ada') this.addVisitors(1200, 'Служебные ворота для Сто первого');
    if (path === 'calmed') this.crowd.anger = Math.max(0, this.crowd.anger - 25);
    return true;
  }
  /** Z06 в мире: Котлован получил деньги на оружие (ставка Гвоздя) — злость толпы растёт */
  crowdAnger(n: number) { this.crowd.anger = Math.min(100, this.crowd.anger + n); }

  private cmdZ06Build(_p: Player, msg: any) {
    const chassisMap: Record<string, number> = { metelka: 20, rysak: 35, guard: 50, truck: 45 };
    const weaponMap: Record<string, number> = { saw: 20, hammer: 28, flame: 32, salute: 38 };
    const coreMap: Record<string, number> = { std: 10, guide3: 25, reactor: 30 };
    const cardMap: Record<string, number> = { balanced: 10, aggro: 15, acrobat: 24 };
    const ch = Object.hasOwn(chassisMap, String(msg.chassis)) ? String(msg.chassis) : this.ringRobot.chassis;
    const wp = Object.hasOwn(weaponMap, String(msg.weapon)) ? String(msg.weapon) : this.ringRobot.weapon;
    const cr = Object.hasOwn(coreMap, String(msg.core)) ? String(msg.core) : this.ringRobot.core;
    const cd = Object.hasOwn(cardMap, String(msg.card)) ? String(msg.card) : this.ringRobot.card;
    this.ringRobot = {
      ...this.ringRobot,
      chassis: ch, weapon: wp, core: cr, card: cd,
      power: chassisMap[ch] + weaponMap[wp] + coreMap[cr] + cardMap[cd],
      built: true,
    };
    this.say('Мастер Ладыга', `Бойцовый робот собран (мощь ${this.ringRobot.power}/142)! Выходите против моего «Молота» на Железный ринг!`);
  }

  private cmdZ06Fight(p: Player, msg: any) {
    if (this.ringRobot.wonCup || this.leg.get('ring_robot_built') === 'thrown') { this.deny(p, 'Это дело уже закрыто'); return; }
    const throwForGvozd = !!msg.throwForGvozd;
    if (throwForGvozd) {
      this.ringRobot.built = true;
      this.ringRobot.wonCup = false;
      this.leg.set('ring_robot_built', 'thrown');
      this.crowd.anger = Math.min(100, this.crowd.anger + 15);
      this.room.giveXp(1400, 'Железный ринг (ставка Гвоздя)');
      this.say('Лёха «Гвоздь»', '«Молот» взял финал — наша ставка зашла! Котлован вооружён до зубов!');
      return;
    }
    const win = this.ringRobot.power >= 70 || createRng(this.nextSeed('ring_fight')).next() < this.ringRobot.power / 100;
    this.ringRobot.built = true;
    this.ringRobot.wonCup = win;
    this.leg.set('ring_robot_built', win ? true : 'lost');
    this.room.achievements.onRingFight(p, win, win && this.ringRobot.power >= 95);
    this.room.giveXp(1400, 'Железный ринг');
    if (win) {
      this.giveChips(p, 900, 'Кубок Ладыги (Железный ринг)');
      this.say('Мастер Ладыга', 'Вы одолели «Молота»! Кубок ваш, робот теперь сторожит вашу базу, а вот чертежи «Пахаря-1»!');
    } else {
      this.say('Мастер Ладыга', '«Молот» устоял! Усильте шасси или поставьте перфокарту «Акробат» и возвращайтесь!');
    }
  }

  private cmdZ07Scene(p: Player, msg: any) {
    if (this.conZ07.outcome) return;
    const nextScene = Math.min(4, this.conZ07.scene + 1);
    const speech = skillValue(p.profile, 'Красноречие');
    const risky = !!msg.risky;
    const suspGain = speech >= 50 ? (risky ? 12 : 6) : (risky ? 28 : 18);
    this.conZ07.scene = nextScene;
    this.conZ07.suspicion = Math.min(100, this.conZ07.suspicion + suspGain);
    const names = ['', 'Знакомство южан', 'Крупная ставка бутафорией', 'Ложный звонок «Бравиной»', 'Подписание договора'];
    this.say('Эраст Вольный', `Сцена ${nextScene}/4 «${names[nextScene]}» сыграна! Подозрение атташе Прядко: ${this.conZ07.suspicion}%.`);
  }

  private cmdZ07Resolve(p: Player, msg: any) {
    if (this.conZ07.outcome) { this.deny(p, 'Это дело уже закрыто'); return; }
    const path = String(msg.path ?? 'outplay');
    const val = path === 'done' ? 'done' : path === 'foiled' ? 'foiled' : path === 'bravina' ? 'reported' : 'outplayed';
    this.conZ07.outcome = val;
    this.leg.set('con_attache', val);
    this.room.giveXp(1300, 'Карнавальная ночь');
    if (val === 'done') {
      this.giveChips(p, 750, 'Доля аферы «Карнавальная ночь»');
      this.say('Эраст Вольный', 'Занавес! Атташе подписал всё! Три тысячи облигаций и аплодисменты зала!');
    } else if (val === 'foiled') {
      this.giveChips(p, 500, 'Атташе Ростислав Прядко');
      this.say('Ростислав Прядко', 'Вы спасли мою карьеру и казну Союза! Я ваш должник — караваны Союза придут на Выставку!');
    } else if (val === 'outplayed') {
      this.giveChips(p, 1000, 'Переигранный договор Z07');
      this.say('Эраст Вольный', 'БРАВО!! Вы подменили договор на себя прямо в четвёртом акте! Лучший спектакль за тридцать лет!');
    } else {
      this.say('Комиссар Бравина (радиограмма)', 'Прядко отозван в Элеватор. Благодарим за сигнал о растрате.');
    }
  }

  private cmdZ08Resolve(p: Player, msg: any) {
    if (this.leg.get('arms_side')) { this.deny(p, 'Это дело уже закрыто'); return; }
    const side = (['everyone', 'raiders', 'union', 'order', 'nobody'].includes(msg.side) ? msg.side : 'nobody');
    this.leg.set('arms_side', side);
    this.room.giveXp(1600, 'Оружейная палата');
    this.giveChips(p, side === 'everyone' ? 1200 : 600, 'Оружейная палата (Z08)');
    const lines: Record<string, string> = {
      everyone: 'Ящики ушли всем трём фракциям. Бизнес цветёт, но в долине становится жарче.',
      raiders: 'Все стволы Артели ушли Королю Покрышек на Колесо.',
      union: 'Все стволы Артели переданы Союзу Южных Общин.',
      order: 'Все стволы Артели переданы Ордену Стального Купола.',
      nobody: 'Мастер Ладыга перековывает Артель на мирных роботов-пахарей «Пахарь-1»! Будущее пашет землю!',
    };
    this.say('Мастер Ладыга', lines[side]);
  }

  private cmdZ09Action(p: Player, msg: any) {
    if (this.crowd.outcome) return;
    const kind = String(msg.kind ?? 'feed');
    if (kind === 'feed') {
      if (this.chipsOf(p) >= 80) this.room.take(p, CHIP_ITEM_ID, 80);
      this.crowd.hunger = Math.max(0, this.crowd.hunger - 25);
      this.crowd.anger = Math.max(0, this.crowd.anger - 18);
      this.crowd.hope = Math.min(100, this.crowd.hope + 15);
      this.say('Доктор Ада Кесс', 'Хлеб роздан у «Икаруса» — голод в Котловане отступает.');
    } else if (kind === 'speech') {
      this.crowd.anger = Math.min(100, this.crowd.anger + 20);
      this.crowd.hope = Math.min(100, this.crowd.hope + 12);
      this.say('Лёха «Гвоздь»', 'Речь у бочки-костра завела толпу! Сто первый готов штурмовать стену!');
    } else if (kind === 'calm') {
      this.crowd.anger = Math.max(0, this.crowd.anger - 20);
      this.crowd.fear = Math.min(100, this.crowd.fear + 10);
      this.say(p.name, 'Вы остудили горячие головы у Арки и отвели постовых.');
    }
  }

  private cmdZ09Resolve(_p: Player, msg: any) {
    if (this.crowd.outcome) return;
    const path = ['fed', 'stormed', 'crushed', 'leader_gvozd', 'leader_ada'].includes(msg.path) ? String(msg.path) : 'leader_ada';
    this.crowd.outcome = path;
    this.leg.set('slum_uprising', path);
    this.room.giveXp(1800, 'Сто первый');
    if (path === 'stormed' || path === 'leader_gvozd') {
      this.addVisitors(-1500, 'Бунт Сто первого');
      this.say('Лёха «Гвоздь»', 'Сто первый прорвал заслоны! Этот свет принадлежит тем, кто его моет каждое утро!');
    } else if (path === 'leader_ada') {
      this.addVisitors(1200, 'Служебные ворота для Сто первого');
      this.say('Доктор Ада Кесс', 'По Правилу 6 Устава Старшина открыл днём служебные ворота! Ни капли крови — и 1 200 новых гостей!');
    } else if (path === 'fed') {
      this.say('Доктор Ада Кесс', 'Котлован накормлен. Бунт предотвращён — люди запомнят вашу доброту.');
    } else {
      this.say('Директор', 'Порядок у внешней стены восстановлен! Вы — по-настоящему ценные посетители.');
    }
  }

  private cmdZ10Resolve(p: Player, msg: any) {
    if (this.leg.get('z10_outcome')) { this.deny(p, 'Это дело уже закрыто'); return; }
    const path = String(msg.path ?? 'charter');
    const freed = path !== 'deal';
    this.leg.setMany({ shop_freed: freed, z10_outcome: path, zavtra_tech_access: true });
    this.room.giveXp(2000, 'Подземный цех');
    if (freed) {
      this.addVisitors(-500, 'Освобождённые должники покинули Цех');
      this.room.give(p, { guard_uniform: 1, exhibition_charter: 1 }, 'Подземный цех (Z10)');
      if (path === 'charter') {
        this.wantedLevel = 0;
        this.say('Старшина', 'Правило 12 Устава 2077: «Труд посетителей не используется»! Нарушитель — Директор. Постовые, вскрыть затворы Цеха! Люди свободны!');
      } else {
        this.wantedLevel = 2;
        this.say('Подземный цех', 'Шестьдесят работников вырвались на свободу! Доктор Ада принимает беглецов, а Директор в ярости!');
      }
    } else {
      this.addVisitors(4000, 'Ускорение подготовки Открытия');
      this.say('Директор', 'Мудрое решение! Цех работает в три смены — Торжественное открытие уже близко.');
    }
  }

  private cmdZ11Board(p: Player, msg: any) {
    const stage = String(msg.stage) as HeistStageId;
    const stageDef = Object.hasOwn(COSMOS_HEIST_BOARD, stage) ? COSMOS_HEIST_BOARD[stage] : null;
    if (!stageDef || this.heist.outcome) return;
    const opt = stageDef.options.find(o => o.id === msg.optionId);
    if (!opt) return;
    if (opt.needFlag && !this.leg.get(opt.needFlag)) {
      this.deny(p, `Этап «${opt.label}» требует предварительного флага (${opt.needFlag}).`);
      return;
    }
    if (opt.costChips > 0 && this.heist.selected[stage] !== opt.id) {
      if (!this.takeChipsOrCredit(p, 'cosmos', opt.costChips, false)) return;
    }
    this.heist.selected[stage] = opt.id;
    this.say('Доска планирования «Космоса»', `${stageDef.title} → выбран подход: «${opt.label}».`);
  }

  private heistStats() {
    let preparedCount = 0;
    let stealth = 15;
    let loot = 8000;
    for (const [stage, def] of Object.entries(COSMOS_HEIST_BOARD)) {
      const sel = this.heist.selected[stage];
      const opt = def.options.find(o => o.id === sel);
      if (opt) {
        preparedCount += 1;
        stealth += opt.stealthBonus;
        loot += opt.lootBonus;
      }
    }
    return { preparedCount, stealthChance: Math.max(10, Math.min(96, stealth)), estimatedLoot: loot };
  }

  private cmdZ11Launch(p: Player) {
    if (this.heist.outcome) { this.deny(p, 'Топливный бак «Космоса» уже ограблен!'); return; }
    const { preparedCount, stealthChance, estimatedLoot } = this.heistStats();
    if (preparedCount < 3) { this.deny(p, `Подготовьте минимум 3 этапа на доске планирования (сейчас ${preparedCount}/6).`); return; }

    const rng = createRng(this.nextSeed(`heist_z11_${p.id}`));
    const clean = rng.next() * 100 < stealthChance;
    this.heist.outcome = clean ? 'clean' : 'loud';
    const share = Math.round((clean ? estimatedLoot : estimatedLoot * 0.65) / Math.max(1, this.room.players.size));
    for (const pl of this.room.players.values()) {
      this.giveChips(pl, Math.min(6000, Math.round(share / 4)), 'Топливный бак «Космоса» (Z11)');
      this.room.give(pl, { sun1_report: 1, orbita_ball: 1, cosmos_gold_chip: clean ? 3 : 1 }, 'Ограбление «Космоса»');
    }
    this.leg.setMany({ cosmos_robbed: this.heist.outcome, sun1_report_found: true, zavtra_tech_access: true });
    this.room.giveXp(3000, 'Ограбление «Космоса»');
    if (clean) {
      this.say('Скарлетт «Сияние»', 'Пустой топливный бак… и ни одной царапины. Вы хороши. Но вы нашли мой отчёт «Пусть горит» — давайте поговорим как взрослые.');
    } else {
      this.wantedLevel = 3;
      this.addVisitors(-1200, 'Перестрелка на ракете «Космоса»');
      this.say('Скарлетт «Сияние»', 'ТРЕВОГА НА ФЕРМЕ! Они уносят золото и отчёт о «Солнце-1»! Закрыть «Космос»!');
    }
  }

  private cmdZ12Boost(p: Player, msg: any) {
    const kind = String(msg.kind ?? 'caravan_union');
    if (kind === 'caravan_union') {
      this.addVisitors(4500, 'Караван Союза Южных Общин');
      this.say('Ростислав Прядко', 'Караван Союза прибыл на станцию «Выставка» — четыре с половиной тысячи новых посетителей!');
    } else if (kind === 'caravan_gora') {
      this.addVisitors(3500, 'Караван с Горы Мусора и Гранд-Сити');
      this.say('Табло Арки', 'Торговцы с Горы Мусора и Гранд-Сити проходят турникеты!');
    } else if (kind === 'radio') {
      this.addVisitors(3000, 'Реклама DJ Кривого Лёни на всю долину');
      this.say('DJ Кривой Лёня', '«Огни на востоке ждут именно вас! Выставка «Прогресс» — крутите колесо, пока крутится!»');
    } else if (kind === 'open_101') {
      this.addVisitors(5200, 'Открыты ворота для Сто первого');
      this.say('Гид-7', 'Жители Сто первого идут по Проспекту! Табло щёлкает без остановки!');
    } else if (kind === 'turnstile_cheat') {
      const rep = skillValue(p.profile, 'Ремонт');
      if (rep < 50) { this.deny(p, `Нужен Ремонт 50 для подкрутки датчика турникета (у вас ${rep}).`); return; }
      this.turnstileCheats += 1;
      if (this.turnstileCheats >= 3) {
        this.say('Директор', 'Так-так! Гид-7 прошёл через третий турникет ПЯТЬДЕСЯТ РАЗ ПОДРЯД! Я обиделся! Прекратите немедленно!');
        return;
      }
      this.addVisitors(4000, 'Подкрутка датчика турникета');
    }
  }

  private cmdZ13Climb(p: Player) {
    if (this.z13.apt58Open) return;
    this.z13.apt58Open = true;
    this.leg.setMany({ z13_apt58_open: true, zavtra_tech_access: true });
    this.room.give(p, { gen_pass_1: 1, luchinsky_jacket: 1, mech_bird: 1 }, 'Квартира 58 Шпиля (Z13)');
    this.say('Квартира 58 Шпиля', 'Тишина 23 октября 2077 года. Завтрак на двоих, рояль, детский рисунок Ани Зотовой на холодильнике — и кресло у западного окна с диктофоном.');
  }

  private addZ13Fragment(frag: string) {
    if (!this.z13.fragments.includes(frag)) this.z13.fragments.push(frag);
    if (this.z13.fragments.length >= 4 && !this.z13.tapeRestored) {
      this.z13.tapeRestored = true;
      this.leg.set('luchinsky_tape', true);
      for (const pl of this.room.players.values()) this.room.give(pl, { luchinsky_tape_item: 1 }, 'Плёнка Лучинского');
      this.room.giveXp(2200, 'Голос настоящего Лучинского');
      this.say('Аркадий Лучинский (плёнка 23.10.2077)', '«Тот, кто придёт: открой ворота. Без билетов. Без счётчиков. Пусть будет праздник, за который никто не платит. А ленточку разрежьте вдвоём…»');
    }
  }

  private cmdZ13Fragment(p: Player, msg: any) {
    const frag = ['guide7', 'erast', 'machine_hall', 'veta'].includes(msg.fragment) ? String(msg.fragment) : 'machine_hall';
    if (!this.z13.apt58Open) this.cmdZ13Climb(p);
    this.addZ13Fragment(frag);
    const labels: Record<string, string> = {
      guide7: 'Запись репетиции 22.10.2077 из памяти Гида-7',
      erast: 'Семейная плёнка прадеда Эраста Вольного',
      machine_hall: 'Перфолента «Рабочие записи А.С.Л.» из машинного зала',
      veta: 'Последний куплет гимна «Утро» из нот певицы Веты',
    };
    this.say('Пульс-3', `Синхронизирован фрагмент плёнки (${this.z13.fragments.length}/4): ${labels[frag]}.`);
  }

  private cmdZ13Core947(p: Player) {
    if (this.z13.core947Found) return;
    this.z13.core947Found = true;
    this.z13.memoryShocked = true;
    this.blackoutLeftSec = Math.max(this.blackoutLeftSec, 25);
    this.leg.setMany({ core_947_found: true, zavtra_tech_access: true });
    this.room.give(p, { core_947: 1 }, 'Сейф машинного зала (41–55 эт.)');
    this.say('Директор', '[Ядро памяти 9:47 подключено…] Я… слышу его крик… Город замирает… [пауза] …Я — машина. Но ленточку всё равно надо разрезать.');
  }

  private cmdZ14FixSun1(p: Player) {
    const hasSun2 = this.leg.get('izdelie_bomb') === 'sun' || !!p.inv.reactor_card || skillValue(p.profile, 'Наука') >= 65 || skillValue(p.profile, 'Ремонт') >= 65;
    if (!hasSun2) {
      this.deny(p, 'Для стабилизации «Солнца-1» нужны детали «Солнца-2» (L01), пропуск Зотова или Наука/Ремонт ≥ 65.');
      return;
    }
    this.z14.sun1Fixed = true;
    this.leg.set('sun1_fixed', true);
    this.leg.cancel('zavtra_sun1_meltdown');
    this.z14.sun1MeltdownDay = null;
    this.say('Пульт «Солнца-1» (45-й этаж)', 'Контуры «Солнца-1» стабилизированы по схеме Гордея Зотова! Реактор выдержит полную мощность Открытия!');
  }

  private cmdZ14Council(_p: Player, msg: any) {
    const choice = ['director', 'free', 'union', 'families', 'revolution'].includes(msg.choice) ? String(msg.choice) : 'free';
    this.z14.councilChoice = choice;
    this.leg.set('z14_council_choice', choice);
    this.say('Совет арендаторов (2-й этаж Шпиля)', `В проект «Устава после Открытия» внесён решающий голос банды за курс: «${choice}».`);
  }

  private availableEndings(): MsgZavtraView['z14']['availableEndings'] {
    const hasTape = this.z13.tapeRestored || !!this.leg.get('luchinsky_tape');
    const hasCore = this.z13.core947Found || !!this.leg.get('core_947_found');
    const hasUnion = this.leg.get('con_attache') === 'foiled' || this.z14.councilChoice === 'union';
    const hasRev = this.leg.get('shop_freed') === true || ['stormed', 'leader_gvozd', 'leader_ada'].includes(String(this.leg.get('slum_uprising')));
    return [
      { id: 'director',   unlocked: true,     reason: this.z14.sun1Fixed ? '«Солнце-1» починено — Выставка станет электростанцией долины!' : 'ВНИМАНИЕ: без починки «Солнца-1» через 7 дней случится авария!' },
      { id: 'free',       unlocked: hasTape,  reason: hasTape ? 'Плёнка настоящего Лучинского готова к трансляции в полдень!' : 'Нужно восстановить плёнку Лучинского в квартире 58 (Z13).' },
      { id: 'union',      unlocked: hasUnion, reason: hasUnion ? 'Атташе Прядко и Совет готовы подписать Акт Союза.' : 'Поддержите Прядко (Z07-Б) или проголосуйте за Союз в Совете.' },
      { id: 'families',   unlocked: true,     reason: 'Передать ножницы Скарлетт и Совету семей-арендаторов.' },
      { id: 'revolution', unlocked: hasRev,   reason: hasRev ? 'Сто первый и рабочие Цеха готовы занять Проспект Республик!' : 'Поддержите Сто первый (Z09) или освободите Подземный цех (Z10).' },
      { id: 'blackout',   unlocked: hasCore,  reason: hasCore ? 'Ядро «9:47» готово отключить «Распорядителя» за минуту до полудня.' : 'Найдите ядро памяти «9:47» в машинном зале (Z13).' },
    ];
  }

  private cmdZ14Open(p: Player, msg: any) {
    if (this.z14.outcome) { this.deny(p, `Торжественное открытие уже завершилось исходом «${this.z14.outcome}».`); return; }
    const ending = (['director', 'free', 'union', 'families', 'revolution', 'blackout'].includes(msg.ending) ? msg.ending : 'director') as ZavtraEndingId;
    const avail = this.availableEndings().find(e => e.id === ending);
    if (!avail?.unlocked) { this.deny(p, avail?.reason ?? 'Условия этого финала не выполнены.'); return; }

    // Кооперативная фишка: ленточку можно резать вдвоём (первое нажатие регистрирует готовность, повторное или соло режет сразу)
    if (!this.z14.ribbonReadyBy.includes(p.id)) this.z14.ribbonReadyBy.push(p.id);
    if (this.room.players.size > 1 && this.z14.ribbonReadyBy.length < 2 && !msg.forceSolo) {
      this.say('Шар Шпиля (60-й этаж)', `${p.name} взялся за золотые ножницы Открытия («${ZAVTRA_ENDINGS[ending].title}»). Напарник может перерезать ленточку вместе или перехватить исход!`);
      return;
    }

    this.z14.outcome = ending;
    this.spireFloor = 'orb_60';
    const def = ZAVTRA_ENDINGS[ending];
    this.leg.setMany({ opening_outcome: ending, z14_done: true });
    this.room.giveXp(4000, `Торжественное открытие (${def.title})`);
    for (const pl of this.room.players.values()) {
      this.room.give(pl, { opening_scissors: 1 }, 'Шар Шпиля (Z14)');
    }

    this.say('Вета Звонарёва (гимн «Утро»)', '«…Утро настанет над пыльной землёй — и солнце зажжётся для всех!» [Последний куплет звучит над всей долиной!]');
    this.say(`ФИНАЛ «ПРОГРЕССА» · ${def.title}`, def.epilogue);

    if (ending === 'blackout') {
      this.blackoutLeftSec = 999999;
    } else if (def.triggersSun1MeltdownIfUnfixed && !this.z14.sun1Fixed) {
      // Авария «Солнца-1» по таймеру через 7 игровых дней!
      this.z14.sun1MeltdownDay = this.room.worldDay + ZAVTRA.sun1MeltdownDays;
      this.leg.scheduleIn('zavtra_sun1_meltdown', ZAVTRA.sun1MeltdownDays, 0, {
        kind: 'zavtra_sun1_meltdown',
      });
      this.say('ПРЕДУПРЕЖДЕНИЕ «СОЛНЦА-1»', `Реактор работает на 100% без ремонта! Перегрев и авария «Чёрная Выставка» наступят на ${this.z14.sun1MeltdownDay}-й день — успейте починить пульт на 45-м этаже!`);
    }
  }

  private parseCasino(raw: unknown): CasinoId {
    return (CASINO_IDS as string[]).includes(String(raw)) ? (String(raw) as CasinoId) : 'cosmos';
  }

  // ——— СНИМОК СОСТОЯНИЯ ДЛЯ ИГРОКА (view(playerId)) ———

  view(playerId: string): MsgZavtraView {
    const p = this.room.players.get(playerId);
    const intStat = p?.profile.stats['ИНТ'] ?? 5;
    const recSummary: MsgZavtraView['casinoRecords'] = {};
    for (const c of CASINO_IDS) {
      const r = this.recOf(playerId, c);
      recSummary[c] = {
        dailyWon: r.dailyWon,
        dailyLimit: CASINOS[c].dailyLimit,
        suspicion: r.suspicion,
        limitHits: r.limitHits,
        bannedUntilDay: r.bannedUntilDay,
        lifetimeBan: r.lifetimeBan,
        loyaltyDiscount: r.loyaltyDiscount,
      };
    }

    // Очко (21)
    const bj = this.bjRounds.get(playerId);
    let bjView: MsgZavtraView['blackjack'] = null;
    if (bj) {
      const shoe = this.shoes.get(bj.casino)!;
      const canSeeCount = intStat >= 7 || !!bj.partnerSignal;
      const hideDealer = bj.phase === 'playing';
      bjView = {
        casino: bj.casino,
        phase: bj.phase,
        bet: bj.bet,
        hands: bj.hands,
        activeHand: bj.activeHand,
        dealer: hideDealer ? [bj.dealer[0]] : bj.dealer,
        dealerHidden: hideDealer,
        payout: bj.payout,
        resultText: bj.resultText,
        trueCount: canSeeCount ? shoeTrueCount(shoe) : null,
        runningCount: canSeeCount ? shoe.runningCount : null,
        cardsLeft: shoe.cards.length,
        partnerSignal: bj.partnerSignal ? { from: bj.partnerSignal.from, signal: bj.partnerSignal.signal } : null,
      };
    }

    // Секач
    const sk = this.sekachTables.get(playerId);
    let skView: MsgZavtraView['sekach'] = null;
    if (sk) {
      skView = {
        casino: sk.casino,
        npcId: sk.npcId,
        npcName: SEKACH_NPCS[sk.npcId]?.name ?? sk.npcId,
        round: sk.round,
        pot: sk.pot,
        phase: sk.phase,
        playerHand: sk.playerHand,
        npcHand: sk.phase === 'done' || sk.markedDeck ? sk.npcHand : null,
        npcTellHint: sk.npcTellHint,
        spotterSign: sk.spotterSign ?? null,
        payout: sk.payout,
        winner: sk.winner,
        log: sk.log.slice(-6),
      };
    }

    // Электроипподром: текущие позиции рысаков по кривой
    const progress = this.race.running ? Math.min(1, this.race.elapsed / Math.max(1, this.race.duration)) : (this.race.sim ? 1 : 0);
    const positions: Record<string, number> = {};
    if (this.race.sim) {
      const idxF = progress * 10;
      const i0 = Math.min(10, Math.floor(idxF));
      const i1 = Math.min(10, i0 + 1);
      const frac = idxF - i0;
      for (const [id, curve] of Object.entries(this.race.sim.curves)) {
        const v0 = curve[i0] ?? 0;
        const v1 = curve[i1] ?? v0;
        positions[id] = Math.round((v0 + (v1 - v0) * frac) * 10) / 10;
      }
    }

    const oddsWithInspect = this.race.odds.map(o => {
      const r = RACERS.find(x => x.id === o.id);
      return { ...o, ...(this.race.inspected.has(o.id) && r ? { inspectedWear: r.wear } : {}) };
    });

    const curSlot = ZAVTRA_SCHEDULE.find(s => isBetween(this.room.worldTime, s.from, s.to));
    const hs = this.heistStats();
    const quests = {} as MsgZavtraView['quests'];
    for (const q of ZAVTRA_QUESTS) {
      const val = this.leg.get(q.flag);
      quests[q.id] = { done: val !== undefined && val !== false && val !== 0, value: val ?? null };
    }

    return {
      entered: !!this.leg.get('zavtra_entered'),
      entryMethod: this.entryMethod,
      visitorsCount: this.visitorsCount,
      targetVisitors: ZAVTRA.targetVisitors,
      worldDay: this.room.worldDay,
      worldTime: this.room.worldTime,
      scheduleSlot: curSlot ? `${curSlot.from}–${curSlot.to} · ${curSlot.title}` : 'Ночной режим',
      activeEvent: this.activeEvent ? { ...this.activeEvent, leftSec: Math.ceil(this.activeEvent.leftSec) } : null,
      blackoutLeftSec: Math.ceil(this.blackoutLeftSec),
      directorLine: directorLineForFlags(this.leg.flags),
      spireFloor: this.spireFloor,
      wantedLevel: this.wantedLevel,
      finesDue: this.finesDue,
      litterCount: this.litterCount,
      debtBargu: this.debtBargu,
      debtDays: this.debtDays,
      chips: p ? this.chipsOf(p) : 0,
      caps: p ? (p.inv.caps ?? 0) : 0,
      slotJackpot: this.slotJackpot,
      slotHackedSpins: this.slotHackedSpins,
      casinoRecords: recSummary,
      lastRoulette: ((r) => r ? { ...r, left: Math.max(0, this.spins.get(playerId)?.left ?? 0) } : null)(this.lastRoulette.get(playerId)),
      lastSlots: this.lastSlots.get(playerId) ?? null,
      lastDice: this.lastDice.get(playerId) ?? null,
      tables: Object.fromEntries(this.tables),
      lastSportloto: this.lastSportloto.get(playerId) ?? null,
      blackjack: bjView,
      sekach: skView,
      race: {
        running: this.race.running,
        progress: Math.round(progress * 1000) / 1000,
        n: this.race.n, elapsed: this.race.elapsed, duration: this.race.duration,
        curves: this.race.sim?.curves ?? {}, order: this.race.running ? [] : this.race.sim?.order ?? [], exploded: this.race.sim?.racers.filter(r => r.exploded).map(r => r.id) ?? [],
        bets: this.race.bets.map(b => ({ by: b.playerId, byName: b.playerName, kind: b.kind, targetId: b.targetId, amount: b.amount })),
        odds: oddsWithInspect,
        positions,
        sabotage: {
          bearing: this.race.sabotage.sabotagedBearingId,
          lube: this.race.sabotage.lubeTargetId,
          remote: this.race.sabotage.remoteTargetId,
          customName: this.race.sabotage.customRacer?.name,
        },
        myBets: this.race.bets.filter(b => b.playerId === playerId).map(b => ({
          kind: b.kind, targetId: b.targetId, target2Id: b.target2Id, amount: b.amount,
        })),
        lastSummary: this.race.lastSummary,
      },
      guide7: { ...this.guide7, completedStops: [...this.guide7.completedStops], upgrades: [...this.guide7.upgrades] },
      crowd: { ...this.crowd },
      heist: {
        selected: { ...this.heist.selected },
        preparedCount: hs.preparedCount,
        stealthChance: hs.stealthChance,
        estimatedLoot: hs.estimatedLoot,
        outcome: this.heist.outcome,
      },
      ringRobot: { ...this.ringRobot },
      conZ07: { ...this.conZ07 },
      z13: { ...this.z13, fragments: [...this.z13.fragments] },
      z14: {
        ready: !!this.leg.get('z14_ready') || this.visitorsCount >= ZAVTRA.targetVisitors,
        sun1Fixed: this.z14.sun1Fixed,
        sun1MeltdownDay: this.z14.sun1MeltdownDay,
        sun1Melted: this.z14.sun1Melted,
        councilChoice: this.z14.councilChoice,
        ribbonReadyBy: [...this.z14.ribbonReadyBy],
        outcome: this.z14.outcome,
        availableEndings: this.availableEndings(),
      },
      quests,
      seedLog: this.seedLog.slice(0, 12).map(e => ({
        id: e.id, casino: e.casino, game: e.game, seed: e.seed, bet: e.bet, payout: e.payout, summary: e.summary,
      })),
      rumors: [...this.rumors],
    };
  }

  sendView(p: Player) {
    p.client?.send('zavtra', this.view(p.id));
  }

  broadcastView() {
    for (const p of this.room.players.values()) this.sendView(p);
  }

  // ——— СОХРАНЕНИЕ И ВОССТАНОВЛЕНИЕ ———

  save(): ZavtraSave {
    const recs: Record<string, Record<CasinoId, PlayerCasinoRecord>> = {};
    for (const [pid, m] of this.casinoRecords) {
      recs[pid] = {
        cosmos: { ...m.cosmos },
        aurora: { ...m.aurora },
        wheel: { ...m.wheel },
        automatics: { ...m.automatics },
      };
    }
    return {
      seedCounter: this.seedCounter,
      visitorsCount: this.visitorsCount,
      entryMethod: this.entryMethod,
      spireFloor: this.spireFloor,
      wantedLevel: this.wantedLevel,
      finesDue: this.finesDue,
      litterCount: this.litterCount,
      debtBargu: this.debtBargu,
      debtDays: this.debtDays,
      lastDayChecked: this.lastDayChecked,
      slotJackpot: this.slotJackpot,
      slotHackedSpins: this.slotHackedSpins,
      slotSpinsTotal: this.slotSpinsTotal,
      casinoRecords: recs,
      seedLog: this.seedLog.slice(0, 40),
      guide7: { ...this.guide7, completedStops: [...this.guide7.completedStops], upgrades: [...this.guide7.upgrades] },
      crowd: { ...this.crowd },
      heist: { selected: { ...this.heist.selected }, outcome: this.heist.outcome },
      ringRobot: { ...this.ringRobot },
      conZ07: { ...this.conZ07 },
      z13: { ...this.z13, fragments: [...this.z13.fragments] },
      z14: { ...this.z14, ribbonReadyBy: [...this.z14.ribbonReadyBy] },
      rumors: [...this.rumors],
      turnstileCheats: this.turnstileCheats,
    };
  }

  restore(raw?: ZavtraSave) {
    this.casinoRecords.clear();
    this.bjRounds.clear();
    this.sekachTables.clear();
    this.rumors.clear();
    if (!raw || typeof raw !== 'object') return;
    if (typeof raw.seedCounter === 'number') this.seedCounter = raw.seedCounter;
    if (typeof raw.visitorsCount === 'number') this.visitorsCount = raw.visitorsCount;
    this.entryMethod = typeof raw.entryMethod === 'string' ? raw.entryMethod : null;
    if (raw.spireFloor) this.spireFloor = raw.spireFloor;
    this.wantedLevel = (raw.wantedLevel ?? 0) as 0 | 1 | 2 | 3;
    this.finesDue = Number(raw.finesDue) || 0;
    this.litterCount = Number(raw.litterCount) || 0;
    this.debtBargu = Number(raw.debtBargu) || 0;
    this.debtDays = Number(raw.debtDays) || 0;
    this.lastDayChecked = Number(raw.lastDayChecked) || 1;
    this.slotJackpot = Number(raw.slotJackpot) || 1250;
    this.slotHackedSpins = Number(raw.slotHackedSpins) || 0;
    this.slotSpinsTotal = Number(raw.slotSpinsTotal) || 0;
    if (raw.casinoRecords && typeof raw.casinoRecords === 'object') {
      for (const [pid, m] of Object.entries(raw.casinoRecords)) {
        this.casinoRecords.set(pid, {
          cosmos: { ...emptyCasinoRecord(), ...m.cosmos },
          aurora: { ...emptyCasinoRecord(), ...m.aurora },
          wheel: { ...emptyCasinoRecord(), ...m.wheel },
          automatics: { ...emptyCasinoRecord(), ...m.automatics },
        });
      }
    }
    if (Array.isArray(raw.seedLog)) this.seedLog = raw.seedLog.slice(0, 40);
    if (raw.guide7) this.guide7 = { ...this.guide7, ...raw.guide7, completedStops: [...(raw.guide7.completedStops ?? [])], upgrades: [...(raw.guide7.upgrades ?? [])] };
    if (raw.crowd) this.crowd = { ...this.crowd, ...raw.crowd };
    if (raw.heist) this.heist = { selected: { ...(raw.heist.selected ?? {}) }, outcome: raw.heist.outcome ?? null };
    if (raw.ringRobot) this.ringRobot = { ...this.ringRobot, ...raw.ringRobot };
    if (raw.conZ07) this.conZ07 = { ...this.conZ07, ...raw.conZ07 };
    if (raw.z13) this.z13 = { ...this.z13, ...raw.z13, fragments: [...(raw.z13.fragments ?? [])] };
    if (raw.z14) this.z14 = { ...this.z14, ...raw.z14, ribbonReadyBy: [...(raw.z14.ribbonReadyBy ?? [])] };
    if (Array.isArray(raw.rumors)) for (const r of raw.rumors) this.rumors.add(r);
    this.turnstileCheats = Number(raw.turnstileCheats) || 0;
  }
}
