// Серверный контроллер шоу «Счастливый билет» (Ш1–Ш4):
// — Проверка билетов (настоящий vs подделка Пыля; Наука 30 замечает подделку до покупки)
// — Ставки Варвары (динамические коэффициенты, максимум 200 крышек)
// — 4 раунда (дуэт, 3–4 игрока в 2 пары, соло с Клодом-компаньоном)
// — Призы, финал 2077 года (конверт Гордея Зотова, «Метеор-77», адрес к L02, колокольчик Мирры)
// — Кража сейфа склада призов → пожизненная дисквалификация и отмена эфиров
// — Телевизор в баре «Последний звонок» (лампа-кинескоп) и Доска славы / позора
// — Расписание эфиров по часам долины (каждые 3-и сутки в 21:00, маяк в 20:00, тихий час в полдень)
import { ENEMIES, ES, ITEMS, skillValue, type Inv } from '@db/shared';
import {
  SHOW_PAVILION,
  SHOW_HOST,
  SHOW_SCHEDULE,
  SHOW_ITEMS,
  SHOW_MAX_BET,
  SHOW_BET_META,
  SHOW_R1_SEC,
  SHOW_R1_QUESTIONS,
  SHOW_R1_SCORE,
  SHOW_PIT_CLIMB_SEC,
  SHOW_WET_SEC,
  SHOW_R2_SEC,
  POTATO_TIMER_SEC,
  POTATO_HOLD_MAX_SEC,
  POTATO_DELIVER_SCORE,
  POTATO_SOOT_SEC,
  POTATO_CONVEYOR_PUSH,
  SHOW_MUTATOR_SEC,
  SHOW_FINAL_THRESHOLD,
  SHOW_TURRET_FIGHT_SEC,
  SHOW_2077_SILENCE_SEC,
  SHOW_PRIZE_POOL,
  SHOW_REPEAT_GRAND_PRIZES,
  emptyHeroStats,
  sanitizeHeroStats,
  recordHeroKill,
  recordHeroDown,
  recordHeroEmote,
  isShowBeaconLit,
  isShowQuietHour,
  nextShowScheduleLabel,
  calcBetOdds,
  showQuestions,
  potatoObstacleAt,
  wheelSectorAt,
  spinWheelAngle,
  setupDoors,
  hostRevealDoor,
  evaluatePrizeTier,
  type DownCause,
  type HeroStats,
  type HeroStatSnapshot,
  type ShowPhase,
  type ShowBetKind,
  type ShowBet,
  type ShowBetResult,
  type ShowQuestion,
  type PotatoState,
  type ShowMutator,
  type DoorContent,
  type ShowParticipant,
  type ShowHallEntry,
  type ShowShamePhoto,
  type ShowSave,
  type MsgShow,
  type ShowCmd,
} from '../../../../packages/shared/src/legends/show.ts';
import type { WorldRoom, Player } from '../WorldRoom.ts';

interface InternalParticipant {
  id: string;
  name: string;
  pair: 0 | 1;
  isKlod?: boolean;
  pitSec: number;
  spinsLeft: number;
}

interface ActiveMutator {
  kind: ShowMutator;
  timeLeft: number;
}

export class ShowController {
  phase: ShowPhase = 'idle';
  episode = 1;
  done2077 = false;
  banned = false;
  tvFixed = false;
  pastShows = 0;
  pastWins = 0;
  fameUntilDay = 0;
  izdelieRep = 0;
  shamePhoto: ShowShamePhoto | null = null;
  hallOfFame: ShowHallEntry[] = [];

  /** Статистика Ш1 по heroId (или sessionId гостя) */
  heroStats = new Map<string, HeroStats>();

  /** Текущий выпуск */
  private participants: InternalParticipant[] = [];
  private bets: ShowBet[] = [];
  private score = 0;
  private pairScores: [number, number] = [0, 0];
  private timeLeft = 0;
  private hostLine = SHOW_HOST.greeting2077;
  private crowdFx: MsgShow['crowdFx'] = 'none';
  private roleSwapped = false;
  private mutators: ActiveMutator[] = [];

  /** Временные эффекты шоу (без урона) */
  private wetUntil = new Map<string, number>();
  private sootUntil = new Map<string, number>();

  /** Открытые небоевые панели по playerId */
  private openPanel = new Map<string, MsgShow['panel']>();
  /** Текущий осмотренный билет у Пыля на игрока */
  private pylOffers = new Map<string, { genuine: boolean; spottedFake: boolean }>();

  /** Раунд 1 */
  private r1Questions: ShowQuestion[] = [];
  private r1Idx = 0;
  private r1AskerChoice: number | null = null;
  private r1TargetChoice: number | null = null;
  private r1RevealT = 0;
  private r1LastReveal: { askerChoice: number; targetChoice: number; correctIndex: number; matched: boolean; statSummary: string } | null = null;
  private firstPitId: string | null = null;

  /** Раунд 2 */
  private r2: PotatoState | null = null;

  /** Раунд 3 */
  private wheelAngle = 0;
  private wheelSpinT = 0;
  private wheelPending: { playerId: string; playerName: string; targetAngle: number } | null = null;
  private wheelLastSector?: { label: string; desc: string; by: string };

  /** Раунд 4 + Финал 2077 */
  private doors: [DoorContent, DoorContent, DoorContent] = ['grand', 'consolation', 'turrets'];
  private doorPicks: Record<string, number> = {};
  private agreedDoor: number | null = null;
  private revealedDoor: number | null = null;
  private finalDoor: number | null = null;
  private finalOutcome?: DoorContent;
  private crowdShouts: { who: string; text: 'Меняй!' | 'Не меняй!' }[] = [];
  private turretEnemyIds: number[] = [];
  private pickedTurrets = false;
  private finale2077Step: 0 | 1 | 2 = 0;
  private finale2077Timer = 0;

  /** Итоги */
  private lastPrizes: MsgShow['prizes'] | undefined;

  /** Планировщик и синхронизация */
  private syncAcc = 0;
  private lastRadioAnnounceDay = -1;
  private clockSec = 0;

  constructor(private room: WorldRoom) {}

  // ════════════════════════════════════════════════════════════════════════════
  // Ш1. ХУКИ СТАТИСТИКИ ГЕРОЯ (вызываются из WorldRoom / Garage / Towns)
  // ════════════════════════════════════════════════════════════════════════════

  private keyOf(p: Player): string {
    return p.heroId || p.id;
  }

  statsOf(p: Player): HeroStats {
    const k = this.keyOf(p);
    let s = this.heroStats.get(k);
    if (!s) {
      s = emptyHeroStats();
      this.heroStats.set(k, s);
    }
    return s;
  }

  loadHeroStats(p: Player, raw?: unknown) {
    this.heroStats.set(this.keyOf(p), sanitizeHeroStats(raw));
  }

  recordKill(p: Player, weaponId: string) { recordHeroKill(this.statsOf(p), weaponId); }
  recordDown(p: Player, cause: DownCause) { recordHeroDown(this.statsOf(p), cause); }
  recordRevive(p: Player, self: boolean) {
    const s = this.statsOf(p);
    if (self) s.revivesSelf += 1; else s.revivesGiven += 1;
  }
  recordChemSpend(p: Player, caps: number) { if (caps > 0) this.statsOf(p).capsOnChems += Math.round(caps); }
  recordCarCrash(p: Player) { this.statsOf(p).carCrashes += 1; }
  recordWanted(p: Player) { this.statsOf(p).wanted += 1; }
  recordEmote(p: Player, emoteId: string) { recordHeroEmote(this.statsOf(p), emoteId); }
  setGostAnswers(p: Player, answers: number[]) {
    const s = this.statsOf(p);
    s.gostAnswers = sanitizeHeroStats({ gostAnswers: answers }).gostAnswers;
  }

  /** Действует ли скидка Пыля −10% после звёздного эфира (600+ баллов) */
  get fameActive(): boolean {
    return this.fameUntilDay >= this.room.worldDay;
  }

  get pylDiscountPct(): number {
    return this.fameActive ? 10 : 0;
  }

  get seasonYear(): 2077 | 2078 {
    return this.done2077 ? 2078 : 2077;
  }

  // ════════════════════════════════════════════════════════════════════════════
  // СЕТЕВОЙ ОБРАБОТЧИК КОМАНД ('show' или переадресация из Legends.on)
  // ════════════════════════════════════════════════════════════════════════════

  on(p: Player, raw: unknown) {
    if (!raw || typeof raw !== 'object') return;
    const msg = raw as ShowCmd;
    switch (msg.do) {
      case 'open':
        this.openPanel.set(p.id, msg.panel ?? 'kiosk');
        this.sendTo(p);
        break;
      case 'close':
        this.openPanel.delete(p.id);
        this.pylOffers.delete(p.id);
        this.sendTo(p);
        break;
      case 'inspect_pyl':
        this.inspectPylTicket(p);
        break;
      case 'buy_ticket':
        this.buyTicketFromPyl(p, !!msg.demandReal);
        break;
      case 'join':
        this.registerParticipant(p);
        break;
      case 'start_now':
        this.startBroadcastNow(p);
        break;
      case 'bet':
        this.placeBet(p, msg.kind, msg.amount, msg.targetId);
        break;
      case 'r1_answer':
        this.answerR1(p, msg.choice);
        break;
      case 'r2_move':
        this.potatoMove(p);
        break;
      case 'r2_pass':
        this.potatoPass(p);
        break;
      case 'r2_deliver':
        this.potatoDeliver(p);
        break;
      case 'r3_spin':
        this.spinWheel(p, msg.holdSec);
        break;
      case 'r4_pick':
        this.pickDoor(p, msg.door);
        break;
      case 'r4_decide':
        this.decideDoor(p, msg.switchDoor);
        break;
      case 'r4_shout':
        this.crowdShout(p, msg.shout);
        break;
      case 'read_log':
        this.readHostLog(p);
        break;
      case 'steal_safe':
        this.stealPrizeSafe(p);
        break;
      case 'fix_tv':
        this.fixBarTv(p);
        break;
      case 'attack_host':
        this.onHostAttacked(p);
        break;
      case 'finish_prizes':
        if (this.phase === 'prizes') this.resetToIdle();
        break;
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш2. БИЛЕТЫ ПЫЛЯ, КАССА «Я УЧАСТНИК», СТАВКИ ВАРВАРЫ
  // ════════════════════════════════════════════════════════════════════════════

  private ticketPrice(): number {
    const base = SHOW_SCHEDULE.ticketPrice;
    return this.fameActive ? Math.round(base * 0.9) : base;
  }

  /** Осмотреть билет на прилавке Пыля: половина поддельные, Наука 30 сразу видит обман */
  inspectPylTicket(p: Player) {
    const genuine = Math.random() >= 0.5;
    const sci = skillValue(p.profile, 'Наука');
    const spottedFake = !genuine && sci >= SHOW_SCHEDULE.fakeDetectScience;
    this.pylOffers.set(p.id, { genuine, spottedFake });
    if (spottedFake) {
      this.say('Аристарх Пыль', 'Тс-с! Хорошо, глаз у тебя намётанный… Не ори на весь павильон! Дам настоящий из-под полы.');
    }
    this.sendTo(p);
  }

  buyTicketFromPyl(p: Player, demandReal: boolean) {
    const price = this.ticketPrice();
    if ((p.inv.caps ?? 0) < price) {
      this.deny(p, `Нужно ${price} крышек на билет участника`);
      return;
    }
    let offer = this.pylOffers.get(p.id);
    if (!offer) {
      const genuine = Math.random() >= 0.5;
      const sci = skillValue(p.profile, 'Наука');
      offer = { genuine, spottedFake: !genuine && sci >= SHOW_SCHEDULE.fakeDetectScience };
    }
    // Если игрок поймал Пыля по Науке 30 и потребовал настоящий — выдаём подлинный!
    const isGenuine = offer.genuine || (demandReal && offer.spottedFake);
    this.room.take(p, 'caps', price);
    this.pylOffers.delete(p.id);
    if (isGenuine) {
      this.room.give(p, { lucky_ticket: 1 }, 'Касса «Медь-ТВ» (Пыль)');
      this.say('Аристарх Пыль', 'Подлинный билет 2077 года! Штрихкод звенит, как новый. Удачи под софитами!');
    } else {
      this.room.give(p, { lucky_ticket_fake: 1 }, 'Касса «Медь-ТВ» (Пыль)');
      this.say('Аристарх Пыль', 'Отличный билет, с печатью эпохи! Только ведущему близко не показывай… шутка!');
    }
    this.sendTo(p);
  }

  /** Кнопка «Я участник» у кассы / на сцене */
  registerParticipant(p: Player) {
    if (this.banned) {
      this.setHost(SHOW_HOST.banned, 'gasp');
      this.deny(p, 'Банда дисквалифицирована пожизненно за кражу со склада призов');
      this.sync();
      return;
    }
    if (isShowQuietHour(this.room.worldTime)) {
      this.setHost(SHOW_HOST.quietHour, 'none');
      this.deny(p, 'В полдень на 7-м канале профилактика (тихий час Сестры Мирры)');
      this.sync();
      return;
    }
    if (this.phase !== 'idle' && this.phase !== 'lobby') {
      this.deny(p, 'Эфир уже идёт! Дождитесь окончания выпуска (или смотрите по ТВ в баре).');
      return;
    }
    if (this.participants.some(x => x.id === p.id)) {
      this.deny(p, 'Вы уже записаны на этот выпуск!');
      return;
    }

    const hasReal = (p.inv.lucky_ticket ?? 0) > 0;
    const hasFake = (p.inv.lucky_ticket_fake ?? 0) > 0;

    if (!hasReal && hasFake) {
      // Поддельный билет — ведущий проверяет штрихкод и со смехом выгоняет со сцены!
      this.room.take(p, 'lucky_ticket_fake', 1);
      this.setHost(SHOW_HOST.fakeTicket, 'laugh');
      this.say(SHOW_HOST.name, `${p.name}, ваш штрихкод смазался от пальца! Смех в студию — поддельный билет от Пыля!`);
      this.room.fx.push({ k: 'deny', id: p.id, text: 'Лев Улыбин распознал поддельный билет и выгнал со сцены под смех зала!' });
      this.sync();
      return;
    }
    if (!hasReal) {
      this.deny(p, 'Нужен настоящий билет «Счастливого билета» (купите у Пыля или найдите в почтовых ящиках долины)');
      return;
    }

    this.room.take(p, 'lucky_ticket', 1);
    const pair: 0 | 1 = this.participants.length < 2 ? 0 : 1;
    this.participants.push({
      id: p.id,
      name: p.name,
      pair,
      pitSec: 0,
      spinsLeft: 1,
    });
    this.openPanel.set(p.id, 'stage');

    if (this.phase === 'idle') {
      this.phase = 'lobby';
      this.timeLeft = SHOW_SCHEDULE.lobbyCountdownSec;
      this.score = 0;
      this.pairScores = [0, 0];
      this.bets = [];
      this.firstPitId = null;
      this.pickedTurrets = false;
      this.roleSwapped = false;
      this.lastPrizes = undefined;
      this.setHost(this.done2077 ? SHOW_HOST.greeting2078 : SHOW_HOST.greeting2077, 'applause');
      this.say(SHOW_HOST.name, `${p.name} прошёл(ла) проверку штрихкода! Эфир начнётся через ${SHOW_SCHEDULE.lobbyCountdownSec} с (или жмите «Начать сейчас»).`);
    } else {
      this.setHost(`К нам присоединяется ${p.name}! Камеры, общий план!`, 'applause');
    }

    // Если все живые игроки комнаты уже записались — сокращаем ожидание до 10 с (но можно успеть сделать ставки)
    const activePlayers = [...this.room.players.values()].filter(pl => !pl.offline);
    if (activePlayers.length > 0 && activePlayers.every(pl => this.participants.some(u => u.id === pl.id))) {
      this.timeLeft = Math.min(this.timeLeft, 15);
    }
    this.sync();
  }

  startBroadcastNow(p: Player) {
    if (this.phase !== 'lobby' || !this.participants.length) return;
    if (!this.participants.some(u => u.id === p.id)) {
      this.deny(p, 'Начать эфир могут только записанные участники');
      return;
    }
    this.beginRound1();
  }

  /** Ставка в окне Варвары Кнут (максимум 200 крышек на игрока) */
  placeBet(p: Player, kind: ShowBetKind, rawAmount: number, targetId?: string) {
    if (this.banned) {
      this.deny(p, 'После закрытия шоу Варвара ставки больше не принимает');
      return;
    }
    if (this.phase !== 'idle' && this.phase !== 'lobby') {
      this.deny(p, 'Ставки принимаются только до начала Раунда 1!');
      return;
    }
    if (!SHOW_BET_META[kind]) return;
    const amount = Math.floor(Number(rawAmount) || 0);
    if (amount < 10 || amount > SHOW_MAX_BET) {
      this.deny(p, `Ставка от 10 до ${SHOW_MAX_BET} крышек`);
      return;
    }
    const already = this.bets.filter(b => b.playerId === p.id).reduce((s, b) => s + b.amount, 0);
    if (already + amount > SHOW_MAX_BET) {
      this.deny(p, `Лимит Варвары — ${SHOW_MAX_BET} крышек на участника (уже поставлено ${already})`);
      return;
    }
    if ((p.inv.caps ?? 0) < amount) {
      this.deny(p, 'Недостаточно крышек для ставки');
      return;
    }
    this.room.take(p, 'caps', amount);
    const odds = calcBetOdds(kind, this.pastShows, this.pastWins);
    const chosenTarget = kind === 'first_pit' ? (targetId || this.participants[0]?.id || p.id) : undefined;
    this.bets.push({
      playerId: p.id,
      playerName: p.name,
      kind,
      amount,
      targetId: chosenTarget,
      odds,
    });
    this.say('Варвара Кнут', `Ставка принята: ${p.name} ставит ${amount} крышек на «${SHOW_BET_META[kind].title}» (×${odds}). Мелом на доске!`);
    this.sync();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш3. РАУНД 1: «ЗНАЕШЬ ЛИ ТЫ НАПАРНИКА?» (4 мин, 5 вопросов, Яма уныния)
  // ════════════════════════════════════════════════════════════════════════════

  private makeSnapshot(part: InternalParticipant): HeroStatSnapshot {
    if (part.isKlod) {
      return {
        id: 'klod',
        name: 'Клод',
        bg: 2,
        stats: {
          killsBy: { pistol10: 14, melee: 4 },
          downs: 2,
          downsBy: { enemy: 1, rad: 0, ally: 1, fall: 0 },
          revivesGiven: 9,
          revivesSelf: 1,
          capsOnChems: 0,
          carCrashes: 1,
          wanted: 0,
          emotes: { salute: 12, wave: 4 },
          gostAnswers: [1, 1, 1, 0, 0, 1],
        },
      };
    }
    const pl = this.room.players.get(part.id);
    return {
      id: part.id,
      name: pl?.name ?? part.name,
      bg: pl?.profile.bg ?? 0,
      stats: pl ? this.statsOf(pl) : emptyHeroStats(),
    };
  }

  private beginRound1() {
    // Соло-режим: если участник один, напарником становится Клод («наш электронный участник»)
    if (this.participants.length === 1) {
      this.participants.push({
        id: 'klod',
        name: 'Клод (электронный участник)',
        pair: 0,
        isKlod: true,
        pitSec: 0,
        spinsLeft: 1,
      });
    }

    const usedKeys = new Set<string>();
    const rnd = () => Math.random();
    const qs: ShowQuestion[] = [];

    // Формируем 5 вопросов, чередуя напарников внутри пар
    const pair0 = this.participants.filter(u => u.pair === 0);
    const pair1 = this.participants.filter(u => u.pair === 1);
    const pairs = pair1.length >= 2 ? [pair0, pair1] : [pair0];

    for (let i = 0; i < SHOW_R1_QUESTIONS; i++) {
      const pair = pairs[i % pairs.length];
      if (pair.length < 2) continue;
      const asker = pair[i % 2];
      const subject = pair[(i + 1) % 2];
      const snap = this.makeSnapshot(subject);
      const [q] = showQuestions(snap, asker.id, rnd, 1, usedKeys);
      if (q) qs.push(q);
    }

    // Если вдруг не добрали до 5 (уникальные ключи кончились) — добираем со свежим пулом
    if (qs.length < SHOW_R1_QUESTIONS && pair0.length >= 2) {
      const fresh = showQuestions(this.makeSnapshot(pair0[1]), pair0[0].id, rnd, SHOW_R1_QUESTIONS - qs.length);
      qs.push(...fresh);
    }

    this.phase = 'r1';
    this.timeLeft = SHOW_R1_SEC;
    this.r1Questions = qs;
    this.r1Idx = 0;
    this.r1AskerChoice = null;
    this.r1TargetChoice = null;
    this.r1RevealT = 0;
    this.r1LastReveal = null;

    this.setHost(
      this.participants.some(u => u.isKlod)
        ? 'Раунд 1: «Знаешь ли ты напарника?» В соседней кабине — наш электронный участник Клод! Стекло заклеено, связь выключена!'
        : 'Раунд 1: «Знаешь ли ты напарника?» Кабины закрыты, микрофоны между ними отключены! Поехали!',
      'applause',
    );
    this.autoKlodR1();
    this.sync();
  }

  /** Если в текущем вопросе участвует Клод — он отвечает автоматически (иногда с шутливой ошибкой) */
  private autoKlodR1() {
    const q = this.r1Questions[this.r1Idx];
    if (!q) return;
    if (q.askerId === 'klod' && this.r1AskerChoice === null) {
      // Клод знает правду, но в ~25% случаев нарочно ошибается ради смеха
      const intentionalMiss = Math.random() < 0.25;
      this.r1AskerChoice = intentionalMiss ? (q.correctIndex + 1) % 3 : q.correctIndex;
    }
    if (q.targetId === 'klod' && this.r1TargetChoice === null) {
      this.r1TargetChoice = q.correctIndex;
    }
  }

  private answerR1(p: Player, choice: number) {
    if (this.phase !== 'r1' || this.r1RevealT > 0) return;
    const q = this.r1Questions[this.r1Idx];
    if (!q || !Number.isInteger(choice) || choice < 0 || choice > 2) return;

    const part = this.participants.find(u => u.id === p.id);
    if (!part || part.pitSec > 0) {
      this.deny(p, 'Сначала вылезьте из Ямы уныния!');
      return;
    }

    if (p.id === q.askerId && this.r1AskerChoice === null) {
      this.r1AskerChoice = choice;
    } else if (p.id === q.targetId && this.r1TargetChoice === null) {
      this.r1TargetChoice = choice;
    } else {
      return;
    }

    this.autoKlodR1();
    if (this.r1AskerChoice !== null && this.r1TargetChoice !== null) {
      this.resolveR1Question();
    } else {
      this.sync();
    }
  }

  private resolveR1Question() {
    const q = this.r1Questions[this.r1Idx];
    if (!q) return;
    const askerChoice = this.r1AskerChoice ?? 0;
    const targetChoice = this.r1TargetChoice ?? q.correctIndex;
    // Совпадение ответов пары (или точное попадание в факт для соло-напарника)
    const matched = askerChoice === targetChoice;

    const askerPart = this.participants.find(u => u.id === q.askerId);
    const pairIdx = askerPart?.pair ?? 0;

    if (matched) {
      this.addScore(SHOW_R1_SCORE, pairIdx);
      this.setHost(
        `Бинго! Ответы совпали — «${q.options[askerChoice]}» (${q.statSummary})! Плюс ${SHOW_R1_SCORE} баллов! Аплодисменты!`,
        'applause',
      );
    } else {
      if (askerPart) {
        askerPart.pitSec = SHOW_PIT_CLIMB_SEC;
        this.wetUntil.set(askerPart.id, this.clockSec + SHOW_WET_SEC);
        if (!this.firstPitId) this.firstPitId = askerPart.id;
      }
      const pitJoke = SHOW_HOST.pitLines[this.r1Idx % SHOW_HOST.pitLines.length];
      this.setHost(
        `Вы сказали «${q.options[askerChoice]}», а правильный ответ — «${q.options[q.correctIndex]}» (${q.statSummary}) ${pitJoke}`,
        'laugh',
      );
    }

    this.r1LastReveal = {
      askerChoice,
      targetChoice,
      correctIndex: q.correctIndex,
      matched,
      statSummary: q.statSummary,
    };
    this.r1RevealT = matched ? 3.2 : SHOW_PIT_CLIMB_SEC;
    this.sync();
  }

  private advanceR1() {
    this.r1Idx += 1;
    this.r1AskerChoice = null;
    this.r1TargetChoice = null;
    this.r1LastReveal = null;
    if (this.r1Idx >= this.r1Questions.length) {
      this.beginRound2();
    } else {
      this.autoKlodR1();
      this.sync();
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш3. РАУНД 2: «ГОРЯЧАЯ КАРТОШКА» (3 мин, таймер 10 с, удержание 4 с, +150)
  // ════════════════════════════════════════════════════════════════════════════

  private beginRound2() {
    this.phase = 'r2';
    this.timeLeft = SHOW_R2_SEC;
    const first = this.participants[0];
    this.r2 = {
      holderId: first.id,
      holderName: first.name,
      progress: 0,
      fuse: POTATO_TIMER_SEC,
      holdT: 0,
      delivered: 0,
      obstacle: 'conveyor',
      event: 'Хватайте студийную картофелину и передавайте напарнику каждые 3–4 секунды!',
    };
    this.setHost(
      'Раунд 2: «Горячая картошка»! Донесите студийную гранату до кастрюли! Держать можно не дольше 4 секунд — бросок напарнику сбрасывает 10-секундный таймер!',
      'applause',
    );
    this.sync();
  }

  private potatoMove(p: Player) {
    if (this.phase !== 'r2' || !this.r2) return;
    const st = this.r2;
    if (st.holderId !== p.id && st.holderId !== 'klod') {
      this.deny(p, `Картофелина сейчас у ${st.holderName} — примите пас!`);
      return;
    }
    const obs = potatoObstacleAt(st.progress);
    // Шанс запнуться о боксёра-манекена или складные ступени (небольшой откат)
    const stumbleChance = obs === 'boxers' ? 0.16 : obs === 'stairs' ? 0.12 : 0.05;
    if (Math.random() < stumbleChance) {
      st.progress = Math.max(0, st.progress - 6);
      st.event = obs === 'boxers'
        ? 'Манекен-боксёр задел плечом! (−6%)'
        : obs === 'stairs'
          ? 'Ступени сложились под ногами! (−6%)'
          : 'Лента транспортёра дёрнулась! (−6%)';
    } else {
      const step = obs === 'conveyor' ? 14 : obs === 'boxers' ? 16 : 18;
      st.progress = Math.min(100, st.progress + step);
      st.obstacle = potatoObstacleAt(st.progress);
      st.event = st.progress >= 100
        ? 'У кастрюли! Бросайте картофелину внутрь (+150)!'
        : `${st.holderName} прорывается вперёд (${Math.round(st.progress)}%)!`;
    }
    this.sync();
  }

  private potatoPass(p: Player) {
    if (this.phase !== 'r2' || !this.r2) return;
    const st = this.r2;
    if (st.holderId !== p.id && st.holderId !== 'klod') return;
    const others = this.participants.filter(u => u.id !== st.holderId);
    const receiver = others[0];
    if (!receiver) return;
    st.holderId = receiver.id;
    st.holderName = receiver.name;
    st.fuse = POTATO_TIMER_SEC;
    st.holdT = 0;
    st.progress = Math.min(100, st.progress + 7);
    st.obstacle = potatoObstacleAt(st.progress);
    st.event = `Отличный пас! ${receiver.name} ловит картофелину — таймер сброшен до ${POTATO_TIMER_SEC} с!`;
    this.setHost(`Пас на ${receiver.name}! Таймер сброшен — публика в восторге!`, 'applause');
    this.sync();
  }

  private potatoDeliver(p: Player) {
    if (this.phase !== 'r2' || !this.r2) return;
    const st = this.r2;
    if (st.progress < 100) {
      this.deny(p, 'Сначала дойдите до кастрюли (100% полосы)!');
      return;
    }
    const holder = this.participants.find(u => u.id === st.holderId);
    this.addScore(POTATO_DELIVER_SCORE, holder?.pair ?? 0);
    st.delivered += 1;
    st.progress = 0;
    st.fuse = POTATO_TIMER_SEC;
    st.holdT = 0;
    st.obstacle = 'conveyor';
    st.event = `ГОЛ В КАСТРЮЛЮ! +${POTATO_DELIVER_SCORE} баллов! (Всего доставлено: ${st.delivered})`;
    this.setHost(`ЕСТЬ! Картофелина в кастрюле! Плюс ${POTATO_DELIVER_SCORE} баллов — берём следующую!`, 'applause');
    this.sync();
  }

  private tickRound2(dt: number) {
    const st = this.r2;
    if (!st) return;

    // Лента транспортёра слегка тянет назад на первом участке
    if (st.progress > 0 && st.progress < 34) {
      st.progress = Math.max(0, st.progress - POTATO_CONVEYOR_PUSH * dt);
    }

    st.fuse -= dt;
    st.holdT += dt;

    // Если держит Клод в соло — он автоматически бежит и возвращает пас игроку через ~2.2 с
    if (st.holderId === 'klod' && st.holdT >= 2.2) {
      const human = this.participants.find(u => !u.isKlod);
      if (human) {
        st.progress = Math.min(100, st.progress + 12);
        st.obstacle = potatoObstacleAt(st.progress);
        st.holderId = human.id;
        st.holderName = human.name;
        st.fuse = POTATO_TIMER_SEC;
        st.holdT = 0;
        st.event = `Клод ловко подкинул картофелину обратно ${human.name}!`;
      }
    }

    // Жжёт руку через 4 секунды — падает на пол
    if (st.holdT >= POTATO_HOLD_MAX_SEC) {
      st.holdT = 0;
      st.progress = Math.max(0, st.progress - 14);
      st.obstacle = potatoObstacleAt(st.progress);
      st.event = `Ай, горячо! ${st.holderName} выронил(а) картофелину — откат полосы!`;
      this.setHost(`Ой-ой, обжигает! Передавайте быстрее, не держите дольше ${POTATO_HOLD_MAX_SEC} секунд!`, 'laugh');
    }

    // Взрыв студийной пиротехники (конфетти + сажа на 5 минут, без урона!)
    if (st.fuse <= 0) {
      this.sootUntil.set(st.holderId, this.clockSec + POTATO_SOOT_SEC);
      this.room.fx.push({ k: 'boom', x: SHOW_PAVILION.stage[0], y: 1.5, z: SHOW_PAVILION.stage[1], by: st.holderId, hits: 0 });
      st.progress = 0;
      st.fuse = POTATO_TIMER_SEC;
      st.holdT = 0;
      st.obstacle = 'conveyor';
      st.event = `БАБАХ! Конфетти и сажа на лице у ${st.holderName} (5 мин, без урона). Полоса заново!`;
      this.setHost(`ХЛОПОК! Какой фейерверк из конфетти! ${st.holderName}, вам очень идёт сажа! Начинаем полосу заново!`, 'laugh');
      this.sync();
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш3. РАУНД 3: «КОЛЕСО МУТАТОРОВ» (12 секторов)
  // ════════════════════════════════════════════════════════════════════════════

  private beginRound3() {
    this.phase = 'r3';
    this.timeLeft = 90;
    this.wheelSpinT = 0;
    this.wheelPending = null;
    this.wheelLastSector = undefined;
    for (const u of this.participants) u.spinsLeft = u.isKlod ? 0 : 1;
    this.setHost(
      'Раунд 3: «Колесо удачи и мутаторов»! Зажмите и отпустите кнопку, чтобы раскрутить барабан! 12 секторов — от +500 баллов до «Банкрота» и мутаторов!',
      'applause',
    );
    this.sync();
  }

  private spinWheel(p: Player, holdSec: number) {
    if (this.phase !== 'r3' || this.wheelPending) return;
    const part = this.participants.find(u => u.id === p.id);
    if (!part || part.spinsLeft <= 0) {
      this.deny(p, 'Вы уже крутили колесо в этом раунде!');
      return;
    }
    part.spinsLeft -= 1;
    const targetAngle = spinWheelAngle(this.wheelAngle, holdSec || 1.2, () => Math.random());
    this.wheelPending = { playerId: p.id, playerName: p.name, targetAngle };
    this.wheelAngle = targetAngle;
    this.wheelSpinT = 2.6;
    this.setHost(`${p.name} крутит колесо! Сектор за сектором… куда же укажет стрелка?!`, 'gasp');
    this.sync();
  }

  private resolveWheel() {
    const pend = this.wheelPending;
    if (!pend) return;
    this.wheelPending = null;
    const sector = wheelSectorAt(pend.targetAngle);
    const part = this.participants.find(u => u.id === pend.playerId);
    const pl = this.room.players.get(pend.playerId);
    const pairIdx = part?.pair ?? 0;

    this.wheelLastSector = { label: sector.label, desc: sector.desc, by: pend.playerName };

    switch (sector.kind) {
      case 'points': {
        const pts = sector.points ?? 200;
        this.addScore(pts, pairIdx);
        this.setHost(`Сектор «${sector.label}»! Плюс ${pts} баллов на табло! Аплодисменты!`, 'applause');
        break;
      }
      case 'bankrupt': {
        this.score = Math.floor(this.score / 2);
        this.pairScores[pairIdx] = Math.floor(this.pairScores[pairIdx] / 2);
        this.setHost('О нет — «БАНКРОТ»! Половина баллов сгорает в прямом эфире! Зал ахает!', 'laugh');
        break;
      }
      case 'double': {
        this.score = this.score * 2;
        this.pairScores[pairIdx] = this.pairScores[pairIdx] * 2;
        this.setHost('ВОТ ЭТО ДА! «УДВОЕНИЕ»! Баллы команды умножаются на два!', 'applause');
        break;
      }
      case 'gift': {
        let gifted = 'сувенир';
        if (pl) {
          const candidates = Object.keys(pl.inv).filter(id => id !== 'caps' && ITEMS[id]?.cat !== 'key' && pl.inv[id] > 0);
          if (candidates.length) {
            const pick = candidates[Math.floor(Math.random() * candidates.length)];
            this.room.take(pl, pick, 1);
            gifted = ITEMS[pick]?.name ?? pick;
          }
        }
        this.izdelieRep += 5;
        this.room.legends.set('show_izdelie_rep', this.izdelieRep);
        this.setHost(`«Подарок зрителю»! ${pend.playerName} дарит «${gifted}» жителю в первом ряду! Репутация Изделия +5!`, 'applause');
        break;
      }
      case 'mutator': {
        if (sector.mutator) {
          this.mutators = this.mutators.filter(m => m.kind !== sector.mutator);
          this.mutators.push({ kind: sector.mutator, timeLeft: SHOW_MUTATOR_SEC });
          this.room.legends.set(`show_mut_${sector.mutator}`, true);
        }
        this.setHost(`Мутатор «${sector.label}» на 10 минут после эфира! Статистика героев продолжает работать — это магия телевидения!`, 'laugh');
        break;
      }
      case 'swap_looks': {
        this.roleSwapped = true;
        this.setHost('«СМЕНА РОЛЕЙ»! Участники меняются внешностью до конца эфира — ой, простите, я уже перепутал ваши имена!', 'laugh');
        break;
      }
      case 'instant_prize': {
        const prizeId = SHOW_PRIZE_POOL[Math.floor(Math.random() * SHOW_PRIZE_POOL.length)];
        if (pl) this.room.give(pl, { [prizeId]: 1 }, 'Колесо удачи «Медь-ТВ»');
        const label = SHOW_ITEMS[prizeId]?.name ?? prizeId;
        this.setHost(`«ПРИЗ В СТУДИЮ!» ${pend.playerName} получает прямо сейчас: ${label}!`, 'applause');
        break;
      }
      case 'spin_again': {
        if (part) part.spinsLeft += 1;
        this.setHost(`«ЕЩЁ РАЗ»! ${pend.playerName} получает дополнительное вращение колеса!`, 'applause');
        break;
      }
    }

    // Если все участники открутили колесо — переходим к Раунду 4 (или к утешительным призам)
    const anyLeft = this.participants.some(u => u.spinsLeft > 0);
    if (!anyLeft) {
      this.timeLeft = 3.5; // короткая пауза на чтение результата перед переходом
    }
    this.sync();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш3–Ш4. РАУНД 4: СУПЕР-ИГРА «ТРИ ДВЕРИ» (МОНТИ ХОЛЛ) И ФИНАЛ 2077
  // ════════════════════════════════════════════════════════════════════════════

  private beginRound4OrPrizes() {
    const bestScore = this.effectiveTeamScore();
    if (bestScore < SHOW_FINAL_THRESHOLD) {
      this.finishWithPrizes(null);
      return;
    }

    this.phase = 'final_pick';
    this.timeLeft = 60;
    this.doors = setupDoors(() => Math.random());
    this.doorPicks = {};
    this.agreedDoor = null;
    this.revealedDoor = null;
    this.finalDoor = null;
    this.finalOutcome = undefined;
    this.crowdShouts = [];
    this.setHost(
      `У вас ${bestScore} баллов — добро пожаловать в СУПЕР-ИГРУ «ТРИ ДВЕРИ»! За одной — Главный приз, за второй — фаянсовый кот, за третьей — «путёвка в вечность»! Выберите ОДНУ дверь вместе!`,
      'applause',
    );
    this.sync();
  }

  /** Игроки, допущенные к выбору двери (в 3–4p — пара с большим счётом) */
  private finalistIds(): string[] {
    const pair1 = this.participants.filter(u => u.pair === 1 && !u.isKlod);
    if (pair1.length > 0) {
      const winPair: 0 | 1 = this.pairScores[1] > this.pairScores[0] ? 1 : 0;
      return this.participants.filter(u => u.pair === winPair && !u.isKlod).map(u => u.id);
    }
    return this.participants.filter(u => !u.isKlod).map(u => u.id);
  }

  private pickDoor(p: Player, door: number) {
    if (this.phase !== 'final_pick' || !Number.isInteger(door) || door < 0 || door > 2) return;
    const finalists = this.finalistIds();
    if (!finalists.includes(p.id)) {
      this.deny(p, 'Сейчас выбирает пара-финалист — вы можете кричать из зала «Меняй!»');
      return;
    }
    this.doorPicks[p.id] = door;

    const chosen = finalists.map(id => this.doorPicks[id]).filter((d): d is number => d !== undefined);
    if (chosen.length < finalists.length) {
      this.setHost(`${p.name} встал(а) у двери №${door + 1}. Ждём решения напарника!`, 'gasp');
      this.sync();
      return;
    }

    const allSame = chosen.every(d => d === chosen[0]);
    if (!allSame) {
      this.setHost(SHOW_HOST.doorsDiscord, 'laugh');
      this.sync();
      return;
    }

    // Договорились! Ведущий честно открывает одну из оставшихся дверей БЕЗ главного приза
    this.agreedDoor = chosen[0];
    this.revealedDoor = hostRevealDoor(this.doors, this.agreedDoor, () => Math.random());
    this.phase = 'final_switch';
    this.timeLeft = 45;

    // Жители в зале кричат «Меняй!» и «Не меняй!» поровну
    this.crowdShouts = [
      { who: 'Варвара Кнут', text: 'Меняй!' },
      { who: 'Аристарх Пыль', text: 'Не меняй!' },
      { who: 'Мастер Ёлка', text: 'Меняй!' },
      { who: 'Шериф Лаптев', text: 'Не меняй!' },
    ];

    const revLabel = this.doors[this.revealedDoor] === 'turrets' ? 'студийные турели' : 'фаянсовый кот';
    this.setHost(
      `Вы выбрали дверь №${this.agreedDoor + 1}. А я открываю дверь №${this.revealedDoor + 1} — там ${revLabel}! ${SHOW_HOST.montyOffer}`,
      'gasp',
    );
    this.sync();
  }

  private crowdShout(p: Player, shout: 'Меняй!' | 'Не меняй!') {
    if (this.phase !== 'final_switch') return;
    const text = shout === 'Меняй!' ? 'Меняй!' : 'Не меняй!';
    this.crowdShouts.push({ who: p.name, text });
    if (this.crowdShouts.length > 10) this.crowdShouts.shift();
    this.say(p.name, text);
    this.sync();
  }

  private decideDoor(p: Player, switchDoor: boolean) {
    if (this.phase !== 'final_switch' || this.agreedDoor === null || this.revealedDoor === null) return;
    if (!this.finalistIds().includes(p.id)) return;

    const otherDoor = [0, 1, 2].find(i => i !== this.agreedDoor && i !== this.revealedDoor)!;
    this.finalDoor = switchDoor ? otherDoor : this.agreedDoor;
    this.finalOutcome = this.doors[this.finalDoor];

    if (this.finalOutcome === 'grand') {
      if (!this.done2077) {
        this.beginFinale2077();
      } else {
        this.finishWithPrizes('grand');
      }
      return;
    }

    if (this.finalOutcome === 'consolation') {
      this.setHost(
        `За дверью №${this.finalDoor + 1} — наш легендарный ФАЯНСОВЫЙ КОТ! Зато целый и довоенный! Аплодисменты!`,
        'laugh',
      );
      this.finishWithPrizes('consolation');
      return;
    }

    // «Путёвка в вечность»: 2 студийные турели-прожектора и бой на 60 секунд!
    this.pickedTurrets = true;
    this.phase = 'final_turrets';
    this.timeLeft = SHOW_TURRET_FIGHT_SEC;
    this.spawnStudioTurrets();
    this.setHost(
      `Дверь №${this.finalDoor + 1} — «ПУТЁВКА В ВЕЧНОСТЬ»! Выпустите студийные турели под конфетти! Продержитесь 60 секунд или разбейте их!`,
      'gasp',
    );
    this.sync();
  }

  private spawnStudioTurrets() {
    this.clearStudioTurrets();
    const def = ENEMIES.turret;
    if (!def) return;
    const spots: [number, number][] = [
      [SHOW_PAVILION.stage[0] - 1.2, SHOW_PAVILION.stage[1] - 2.2],
      [SHOW_PAVILION.stage[0] - 1.2, SHOW_PAVILION.stage[1] + 2.2],
    ];
    for (const [x, z] of spots) {
      const e = this.room.spawnAt(def, x, z);
      e.tag = 'show_turret';
      e.passive = false;
      this.turretEnemyIds.push(e.id);
    }
  }

  private clearStudioTurrets() {
    if (!this.turretEnemyIds.length) return;
    const ids = new Set(this.turretEnemyIds);
    this.room.enemies = this.room.enemies.filter(e => !ids.has(e.id));
    this.turretEnemyIds = [];
  }

  /** Финал 2077 года (один раз за мир): свет гаснет, смех обрывается, конверт Гордея Зотова! */
  private beginFinale2077() {
    this.phase = 'final_2077';
    this.finale2077Step = 0;
    this.finale2077Timer = 4.5; // пауза на вскрытие конверта → 10 с тишины → передача «Метеора-77»
    this.timeLeft = 4.5 + SHOW_2077_SILENCE_SEC;
    this.setHost(SHOW_HOST.finale2077Intro, 'silence');
    this.say(SHOW_HOST.name, SHOW_HOST.finale2077Intro);
    this.sync();
  }

  private tickFinale2077(dt: number) {
    this.finale2077Timer -= dt;
    if (this.finale2077Step === 0 && this.finale2077Timer <= 0) {
      // Камеры поворачиваются к пустому креслу в первом ряду. 10 секунд тишины.
      this.finale2077Step = 1;
      this.finale2077Timer = SHOW_2077_SILENCE_SEC;
      this.setHost('…(Тишина. Камеры смотрят на пустое кресло в первом ряду. 10 секунд ожидания)…', 'silence');
      this.sync();
    } else if (this.finale2077Step === 1 && this.finale2077Timer <= 0) {
      this.finale2077Step = 2;
      this.done2077 = true;
      this.room.legends.set('show_2077_done', true);
      this.room.legends.set('meteor77_unlocked', true);
      this.setHost(SHOW_HOST.finale2077Transfer, 'applause');
      this.say(SHOW_HOST.name, SHOW_HOST.finale2077Transfer);

      // Зацепка в дело браслета для L02 (если ещё не знают историю Зотова)
      this.room.legends.addCaseEntry({
        id: 'show_zotov_envelope',
        caseId: 'l02',
        title: 'Конверт 23.10.2077 · Билет №0947-23',
        kind: 'clue',
        body: 'Победителем сезона 2077 года «Счастливого билета» оказался инженер Гордей Ильич Зотов. Он не пришёл за «Метеором-77» в 9:47 — адрес победителя записан в журнале Льва Улыбина в аппаратной (Наука 50).',
        meta: 'Медь-ТВ · 7 канал',
      });

      // Если банда уже прошла L10 — Сестра Мирра молча вешает колокольчик Сторожей на «Метеор-77»
      if (this.room.legends.get('l10_done')) {
        this.room.legends.set('meteor77_bell', true);
        this.say('Сестра Мирра', SHOW_HOST.mirraBell);
      } else {
        this.say('Сестра Мирра', SHOW_HOST.mirraWin);
      }

      this.finishWithPrizes('grand', true);
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // ВЫДАЧА ПРИЗОВ, РАСЧЁТ СТАВОК ВАРВАРЫ, СЛАВА И ДОСКА ПОЗОРА
  // ════════════════════════════════════════════════════════════════════════════

  /** Враги исчезли не победой (Mission.foesLost): отряд лёг под турелями — утешительный приз, а не приз за храбрость */
  foesLost() {
    if (this.phase !== 'final_turrets') return;
    this.setHost('Санитары! Унесите участников. И дайте им что-нибудь на память.', 'applause');
    this.finishWithPrizes('consolation');
  }

  private finishWithPrizes(outcome: DoorContent | null, is2077Finale = false) {
    this.clearStudioTurrets();
    const totalScore = this.effectiveTeamScore();
    const tier = evaluatePrizeTier(totalScore);
    const awardedLabels: string[] = [];
    const humanParticipants = this.participants
      .filter(u => !u.isKlod)
      .map(u => this.room.players.get(u.id))
      .filter((p): p is Player => !!p);
    const names = humanParticipants.map(p => p.name);

    const giveAll = (items: Inv, label: string) => {
      for (const pl of humanParticipants) this.room.give(pl, items, 'Шоу «Счастливый билет»');
      awardedLabels.push(label);
    };

    // Значок участника выдаётся всегда
    giveAll({ show_badge: 1 }, SHOW_ITEMS.show_badge.name);

    let grandPrizeLabel = 'Участие в выпуске';

    if (outcome === 'grand') {
      if (is2077Finale) {
        giveAll({ meteor77_keys: 1, caps: 250 }, 'Ключи от «Метеора-77» (билет 0947-23) + 250 крышек');
        grandPrizeLabel = 'Ключи от «Метеора-77» (финал 2077)';
        this.room.giveXp(150, 'Шоу «Счастливый билет»: Финал 2077 года');
      } else {
        const repeat = SHOW_REPEAT_GRAND_PRIZES[this.pastWins % SHOW_REPEAT_GRAND_PRIZES.length];
        giveAll(repeat.items, repeat.label);
        grandPrizeLabel = repeat.label;
        this.room.giveXp(100, 'Победа в супер-игре «Счастливого билета»');
      }
      this.pastWins += 1;
      if (!is2077Finale) this.say('Сестра Мирра', SHOW_HOST.mirraWin);
    } else if (outcome === 'turrets') {
      const poolId = SHOW_PRIZE_POOL[Math.floor(Math.random() * SHOW_PRIZE_POOL.length)];
      giveAll({ [poolId]: 1, caps: 100 }, `Приз за храбрость: ${SHOW_ITEMS[poolId].name} + 100 крышек`);
      grandPrizeLabel = 'Приз за храбрость (турели)';
      this.room.giveXp(80, 'Выжили в «Путёвке в вечность»');
    } else if (outcome === 'consolation') {
      giveAll({ faience_cat: 1, caps: 80 }, 'Фаянсовый кот + 80 крышек');
      grandPrizeLabel = 'Фаянсовый кот';
      this.room.giveXp(50, 'Финал «Счастливого билета»');
    } else if (tier === 'mid') {
      const poolId = SHOW_PRIZE_POOL[Math.floor(Math.random() * SHOW_PRIZE_POOL.length)];
      const caps = 100 + Math.floor(Math.random() * 101);
      giveAll({ [poolId]: 1, caps }, `${SHOW_ITEMS[poolId].name} + ${caps} крышек`);
      grandPrizeLabel = SHOW_ITEMS[poolId].name;
      this.room.giveXp(45, 'Выпуск «Счастливого билета» (300–599)');
    } else {
      this.room.giveXp(25, 'Участие в «Счастливом билете»');
    }

    // Ставки Варвары
    const reachedFinal = totalScore >= SHOW_FINAL_THRESHOLD;
    const betResults: ShowBetResult[] = this.bets.map(b => {
      let won = false;
      if (b.kind === 'reach_final') won = reachedFinal;
      else if (b.kind === 'first_pit') won = !!this.firstPitId && this.firstPitId === b.targetId;
      else if (b.kind === 'pick_turrets') won = this.pickedTurrets;
      const payout = won ? Math.round(b.amount * b.odds) : 0;
      if (won && payout > 0) {
        const bettor = this.room.players.get(b.playerId);
        if (bettor) this.room.give(bettor, { caps: payout }, 'Выигрыш по ставке (Варвара Кнут)');
      }
      return { ...b, won, payout };
    });

    // Знаменитость (600+) и Доска позора (<200)
    const fame = totalScore >= SHOW_FINAL_THRESHOLD;
    const shame = totalScore < 200;
    if (fame) {
      this.fameUntilDay = this.room.worldDay + 7;
      this.shamePhoto = null;
      this.hallOfFame.unshift({
        names: names.length ? names : ['Участники'],
        score: totalScore,
        season: is2077Finale ? 2077 : this.seasonYear,
        grandPrize: grandPrizeLabel,
        day: this.room.worldDay,
      });
      if (this.hallOfFame.length > 8) this.hallOfFame.length = 8;
      this.room.legends.set('show_fame', true);
      this.room.legends.set('show_shame', false);
      this.say('Изделие', 'Жители в восторге! Банду узнают в лицо, а Пыль неделю продаёт вам билеты на десятую часть дешевле!');
    } else if (shame) {
      this.shamePhoto = {
        names: names.length ? names : ['Участники'],
        score: totalScore,
        episode: this.episode,
      };
      this.room.legends.set('show_shame', true);
      this.say('Варвара Кнут', 'Ха! Мокрое фото из Ямы уныния уже висит на доске в баре до следующего эфира!');
    }

    this.pastShows += 1;
    this.episode += 1;
    this.phase = 'prizes';
    this.timeLeft = 25;
    this.roleSwapped = false;
    this.lastPrizes = {
      tier,
      summary: is2077Finale
        ? 'Финал 2077 года завершён! «Метеор-77» ждёт у гаража павильона.'
        : `Выпуск завершён со счётом ${totalScore} баллов!`,
      items: awardedLabels,
      betResults,
      fame,
      shame,
    };

    this.room.saveAll();
    this.sync();
  }

  private resetToIdle() {
    this.clearStudioTurrets();
    this.phase = 'idle';
    this.timeLeft = 0;
    this.participants = [];
    this.bets = [];
    this.r1Questions = [];
    this.r2 = null;
    this.wheelPending = null;
    this.doorPicks = {};
    this.agreedDoor = null;
    this.revealedDoor = null;
    this.finalDoor = null;
    this.finalOutcome = undefined;
    this.roleSwapped = false;
    this.openPanel.clear();
    this.sync();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // Ш4. АППАРАТНАЯ (ЖУРНАЛ), КРАЖА СЕЙФА, ТЕЛЕВИЗОР В БАРЕ, НАПАДЕНИЕ НА ВЕДУЩЕГО
  // ════════════════════════════════════════════════════════════════════════════

  readHostLog(p: Player) {
    if (this.phase !== 'idle' && this.phase !== 'prizes') {
      this.deny(p, 'Нельзя взламывать аппаратную и ведущего во время прямого эфира!');
      return;
    }
    const sci = skillValue(p.profile, 'Наука');
    if (sci < SHOW_SCHEDULE.logScienceReq) {
      this.deny(p, `Нужна Наука ${SHOW_SCHEDULE.logScienceReq} для чтения журнала «Конферансье-3» (у ${p.name} — ${sci})`);
      return;
    }
    this.room.legends.set('show_log_read', true);
    this.room.legends.addCaseEntry({
      id: 'show_host_log',
      caseId: 'l02',
      title: 'Журнал Льва Улыбина (80 000 записей)',
      kind: 'clue',
      body: SHOW_HOST.logText,
      meta: 'Аппаратная «Медь-ТВ»',
    });
    this.room.giveXp(30, 'Журнал аппаратной «Медь-ТВ»');
    this.say('Аппаратная «Медь-ТВ»', SHOW_HOST.logText);
    this.openPanel.set(p.id, 'log');
    this.sync();
  }

  /** Взлом сейфа склада призов (Взлом 75): если поймают или сработает тревога — пожизненный бан и отмена эфиров! */
  stealPrizeSafe(p: Player) {
    if (this.phase !== 'idle') {
      this.deny(p, 'Склад призов под присмотром камер во время эфира!');
      return;
    }
    const lock = skillValue(p.profile, 'Взлом');
    if (lock < SHOW_SCHEDULE.safeLockpickReq) {
      this.triggerShowBan(p, `Сигнализация склада сработала! Нужен Взлом ${SHOW_SCHEDULE.safeLockpickReq} (у ${p.name} — ${lock}).`);
      return;
    }
    // Если крадёт не присев или на глазах свидетеля в Изделии — пойман!
    const witness = this.room.mission?.towns.witness(p, 'izdelie');
    if (witness || !p.crouch) {
      this.triggerShowBan(p, `${witness ?? 'Студийная камера'} заметила кражу со склада призов!`);
      return;
    }
    if (this.room.legends.get('show_safe_looted')) {
      this.deny(p, 'Сейф склада призов уже пуст');
      return;
    }
    this.room.legends.set('show_safe_looted', true);
    this.room.give(p, { sequin_jacket: 1, young_tech_kit: 1, caps: 180 }, 'Сейф склада призов «Медь-ТВ»');
    this.say('Склад призов', `${p.name} тихо вскрыл(а) сейф склада призов, не задев камеры!`);
    this.sync();
  }

  private triggerShowBan(p: Player, reason: string) {
    this.banned = true;
    this.izdelieRep -= 30;
    this.room.legends.set('show_banned', true);
    this.room.legends.set('show_izdelie_rep', this.izdelieRep);
    this.recordWanted(p);
    this.setHost(SHOW_HOST.banned, 'gasp');
    this.say(SHOW_HOST.name, `${reason} ${SHOW_HOST.banned}`);
    this.say('Изделие', 'Жители в ярости: их праздник отменён навсегда! (Репутация Изделия −30)');
    this.room.mission?.towns.setWanted('izdelie', SHOW_HOST.name);
    this.spawnStudioTurrets();
    this.room.saveAll();
    this.sync();
  }

  /** Если напасть на Льва Улыбина — сам не дерётся, гасит свет и включает студийные турели! */
  onHostAttacked(p: Player) {
    this.setHost(SHOW_HOST.turretBreak, 'gasp');
    this.say(SHOW_HOST.name, SHOW_HOST.turretBreak);
    this.spawnStudioTurrets();
    this.room.mission?.towns.setWanted('izdelie', SHOW_HOST.name);
    this.recordWanted(p);
    this.sync();
  }

  /** Починка телевизора в баре «Последний звонок» (лампа-кинескоп из «Солнца-2») */
  fixBarTv(p: Player) {
    if (this.tvFixed) {
      this.openPanel.set(p.id, 'tv');
      this.sendTo(p);
      return;
    }
    if ((p.inv.kinescope_tube ?? 0) < 1) {
      this.deny(p, 'Мастер Ёлка просит принести лампу-кинескоп «Радуга-7» из подвалов «Солнца-2»');
      return;
    }
    this.room.take(p, 'kinescope_tube', 1);
    this.tvFixed = true;
    this.room.legends.set('show_tv_fixed', true);
    this.room.giveXp(40, 'Починен телевизор в баре «Последний звонок»');
    this.say('Мастер Ёлка', 'Заработал! Лампа-кинескоп встала как родная — теперь эфиры «Медь-ТВ» показывают прямо в баре!');
    this.openPanel.set(p.id, 'tv');
    this.room.saveAll();
    this.sync();
  }

  // ════════════════════════════════════════════════════════════════════════════
  // ТИК ОБНОВЛЕНИЯ (таймеры раундов, мутаторы, турели, расписание по часам долины)
  // ════════════════════════════════════════════════════════════════════════════

  update(dt: number) {
    this.clockSec += dt;

    // Расписание: за игровой час до эфира (20:00 на каждый 3-й день) DJ Кривой Лёня объявляет эфир
    if (!this.banned && this.room.worldDay !== this.lastRadioAnnounceDay) {
      const beacon = isShowBeaconLit(this.room.worldDay, this.room.worldTime, false);
      if (beacon) {
        this.lastRadioAnnounceDay = this.room.worldDay;
        this.say('DJ Кривой Лёня', 'В Изделии опять кино крутят! На мачте «Медь-ТВ» горит красная лампа — в 21:00 прямой эфир!');
        this.sync();
      }
    }

    // Убывание пост-шоу мутаторов (10 минут)
    if (this.mutators.length) {
      let changed = false;
      for (const m of this.mutators) m.timeLeft -= dt;
      const alive = this.mutators.filter(m => m.timeLeft > 0);
      if (alive.length !== this.mutators.length) {
        for (const m of this.mutators) if (m.timeLeft <= 0) this.room.legends.set(`show_mut_${m.kind}`, false);
        this.mutators = alive;
        changed = true;
      }
      if (changed) this.sync();
    }

    // Подъём из Ямы уныния
    for (const u of this.participants) {
      if (u.pitSec > 0) u.pitSec = Math.max(0, u.pitSec - dt);
    }

    if (this.phase === 'idle') return;

    this.timeLeft = Math.max(0, this.timeLeft - dt);

    if (this.phase === 'lobby') {
      if (this.timeLeft <= 0) this.beginRound1();
    } else if (this.phase === 'r1') {
      if (this.r1RevealT > 0) {
        this.r1RevealT -= dt;
        if (this.r1RevealT <= 0) this.advanceR1();
      } else if (this.timeLeft <= 0) {
        this.beginRound2();
      }
    } else if (this.phase === 'r2') {
      this.tickRound2(dt);
      if (this.timeLeft <= 0) this.beginRound3();
    } else if (this.phase === 'r3') {
      if (this.wheelPending) {
        this.wheelSpinT -= dt;
        if (this.wheelSpinT <= 0) this.resolveWheel();
      } else if (this.timeLeft <= 0) {
        this.beginRound4OrPrizes();
      }
    } else if (this.phase === 'final_pick') {
      if (this.timeLeft <= 0) {
        // Автовыбор первой двери по таймауту
        const f = this.finalistIds()[0];
        if (f) {
          this.agreedDoor = this.doorPicks[f] ?? 0;
          this.revealedDoor = hostRevealDoor(this.doors, this.agreedDoor, () => Math.random());
          this.phase = 'final_switch';
          this.timeLeft = 30;
          this.sync();
        }
      }
    } else if (this.phase === 'final_switch') {
      if (this.timeLeft <= 0) {
        const f = this.finalistIds()[0];
        const pl = f ? this.room.players.get(f) : undefined;
        if (pl) this.decideDoor(pl, false);
        else this.finishWithPrizes('consolation');
      }
    } else if (this.phase === 'final_turrets') {
      const aliveTurrets = this.room.enemies.filter(e => this.turretEnemyIds.includes(e.id) && e.state !== ES.Dead);
      if (aliveTurrets.length === 0 || this.timeLeft <= 0) {
        this.setHost('ВЫ ВЫЖИЛИ! Бурные аплодисменты смельчакам — приз за храбрость ваш!', 'applause');
        this.finishWithPrizes('turrets');
      }
    } else if (this.phase === 'final_2077') {
      this.tickFinale2077(dt);
    } else if (this.phase === 'prizes') {
      if (this.timeLeft <= 0) this.resetToIdle();
    }

    if ((this.syncAcc += dt) >= 0.5) {
      this.syncAcc = 0;
      this.sync();
    }
  }

  // ════════════════════════════════════════════════════════════════════════════
  // ФОРМИРОВАНИЕ СНИМКА (view) И СОХРАНЕНИЕ (save / restore)
  // ════════════════════════════════════════════════════════════════════════════

  private effectiveTeamScore(): number {
    const hasTwoPairs = this.participants.some(u => u.pair === 1);
    return hasTwoPairs ? Math.max(this.pairScores[0], this.pairScores[1]) : this.score;
  }

  private addScore(delta: number, pair: 0 | 1) {
    this.score = Math.max(0, this.score + delta);
    this.pairScores[pair] = Math.max(0, this.pairScores[pair] + delta);
  }

  private setHost(line: string, fx: MsgShow['crowdFx']) {
    this.hostLine = line;
    this.crowdFx = fx;
  }

  private say(who: string, text: string) {
    if (this.room.mission) this.room.mission.say(who, text);
    else this.room.fx.push({ k: 'say', who, text });
  }

  private deny(p: Player, text: string) {
    this.room.fx.push({ k: 'deny', id: p.id, text });
  }

  view(forPlayerId?: string): MsgShow {
    const live = this.phase !== 'idle';
    const panel = forPlayerId ? (this.openPanel.get(forPlayerId) ?? (live && this.participants.some(u => u.id === forPlayerId) ? 'stage' : 'none')) : 'none';
    const open = panel !== 'none' || (live && !!forPlayerId && this.participants.some(u => u.id === forPlayerId));

    const participants: ShowParticipant[] = this.participants.map(u => ({
      id: u.id,
      name: u.name,
      pair: u.pair,
      ...(u.isKlod ? { isKlod: true } : {}),
      pitSec: Math.ceil(u.pitSec),
      wet: (this.wetUntil.get(u.id) ?? 0) > this.clockSec,
      soot: (this.sootUntil.get(u.id) ?? 0) > this.clockSec,
      spinsLeft: u.spinsLeft,
    }));

    let r1: MsgShow['r1'];
    if (this.phase === 'r1' && this.r1Questions[this.r1Idx]) {
      const q = this.r1Questions[this.r1Idx];
      const askerName = this.participants.find(u => u.id === q.askerId)?.name ?? 'Участник';
      const myChoice =
        forPlayerId === q.askerId
          ? this.r1AskerChoice
          : forPlayerId === q.targetId
            ? this.r1TargetChoice
            : null;
      r1 = {
        index: this.r1Idx,
        total: this.r1Questions.length,
        prompt: q.prompt,
        options: q.options,
        askerId: q.askerId,
        askerName,
        targetId: q.targetId,
        targetName: q.targetName,
        myChoice,
        askerDone: this.r1AskerChoice !== null,
        targetDone: this.r1TargetChoice !== null,
        ...(this.r1LastReveal ? { revealed: this.r1LastReveal } : {}),
      };
    }

    const offer = forPlayerId ? this.pylOffers.get(forPlayerId) : undefined;

    return {
      open,
      panel,
      phase: this.phase,
      seasonYear: this.seasonYear,
      episode: this.episode,
      done2077: this.done2077,
      banned: this.banned,
      tvFixed: this.tvFixed,
      beaconLit: isShowBeaconLit(this.room.worldDay, this.room.worldTime, live),
      quietHour: isShowQuietHour(this.room.worldTime),
      scheduleLabel: nextShowScheduleLabel(this.room.worldDay, this.room.worldTime, this.banned),
      score: this.score,
      pairScores: [...this.pairScores] as [number, number],
      timeLeft: Math.ceil(this.timeLeft),
      hostLine: this.hostLine,
      crowdFx: this.crowdFx,
      chatMuted: this.phase === 'r1',
      roleSwapped: this.roleSwapped,
      mutators: this.mutators.map(m => ({ kind: m.kind, timeLeft: Math.ceil(m.timeLeft) })),
      participants,
      bets: this.bets.map(b => ({ ...b })),
      betOdds: {
        reach_final: calcBetOdds('reach_final', this.pastShows, this.pastWins),
        first_pit: calcBetOdds('first_pit', this.pastShows, this.pastWins),
        pick_turrets: calcBetOdds('pick_turrets', this.pastShows, this.pastWins),
      },
      ...(r1 ? { r1 } : {}),
      ...(this.phase === 'r2' && this.r2 ? { r2: { ...this.r2 } } : {}),
      wheelAngle: this.wheelAngle,
      wheelSpinning: !!this.wheelPending,
      ...(this.wheelLastSector ? { wheelLastSector: this.wheelLastSector } : {}),
      doorPicks: { ...this.doorPicks },
      agreedDoor: this.agreedDoor,
      revealedDoor: this.revealedDoor,
      ...(this.revealedDoor !== null ? { revealedContent: this.doors[this.revealedDoor] } : {}),
      finalDoor: this.finalDoor,
      ...(this.finalOutcome ? { finalOutcome: this.finalOutcome } : {}),
      crowdShouts: [...this.crowdShouts],
      finale2077Step: this.finale2077Step,
      ...(this.phase === 'prizes' && this.lastPrizes ? { prizes: this.lastPrizes } : {}),
      hallOfFame: [...this.hallOfFame],
      shamePhoto: this.shamePhoto ? { ...this.shamePhoto } : null,
      fameActive: this.fameActive,
      pylDiscountPct: this.pylDiscountPct,
      izdelieRep: this.izdelieRep,
      pylOffer: offer ? { ...offer, price: this.ticketPrice() } : null,
    };
  }

  sendTo(p: Player) {
    p.client?.send('show', this.view(p.id));
  }

  sync() {
    for (const p of this.room.players.values()) this.sendTo(p);
  }

  save(): ShowSave {
    const heroStats: Record<string, HeroStats> = {};
    for (const [k, v] of this.heroStats) heroStats[k] = sanitizeHeroStats(v);
    return {
      episode: this.episode,
      done2077: this.done2077,
      banned: this.banned,
      tvFixed: this.tvFixed,
      pastShows: this.pastShows,
      pastWins: this.pastWins,
      fameUntilDay: this.fameUntilDay,
      izdelieRep: this.izdelieRep,
      shamePhoto: this.shamePhoto ? { ...this.shamePhoto } : null,
      hallOfFame: this.hallOfFame.map(h => ({ ...h, names: [...h.names] })),
      heroStats,
    };
  }

  restore(raw?: ShowSave) {
    this.resetToIdle();
    this.heroStats.clear();
    if (!raw || typeof raw !== 'object') {
      this.episode = 1;
      this.done2077 = false;
      this.banned = false;
      this.tvFixed = false;
      this.pastShows = 0;
      this.pastWins = 0;
      this.fameUntilDay = 0;
      this.izdelieRep = 0;
      this.shamePhoto = null;
      this.hallOfFame = [];
      return;
    }
    this.episode = Math.max(1, Math.floor(raw.episode || 1));
    this.done2077 = !!raw.done2077;
    this.banned = !!raw.banned;
    this.tvFixed = !!raw.tvFixed;
    this.pastShows = Math.max(0, Math.floor(raw.pastShows || 0));
    this.pastWins = Math.max(0, Math.floor(raw.pastWins || 0));
    this.fameUntilDay = Math.max(0, Math.floor(raw.fameUntilDay || 0));
    this.izdelieRep = Number.isFinite(raw.izdelieRep) ? Math.round(raw.izdelieRep) : 0;
    this.shamePhoto = raw.shamePhoto && Array.isArray(raw.shamePhoto.names)
      ? { names: raw.shamePhoto.names.map(String), score: Number(raw.shamePhoto.score) || 0, episode: Number(raw.shamePhoto.episode) || 1 }
      : null;
    this.hallOfFame = Array.isArray(raw.hallOfFame)
      ? raw.hallOfFame.slice(0, 8).map(h => ({
          names: Array.isArray(h.names) ? h.names.map(String) : ['Участники'],
          score: Number(h.score) || 0,
          season: Number(h.season) || 2077,
          grandPrize: String(h.grandPrize || 'Приз'),
          day: Math.max(1, Math.floor(Number(h.day) || 1)),
        }))
      : [];
    if (raw.heroStats && typeof raw.heroStats === 'object') {
      for (const [k, v] of Object.entries(raw.heroStats)) {
        if (k.length <= 64) this.heroStats.set(k, sanitizeHeroStats(v));
      }
    }
  }
}
