// Азартные игры и 4 казино города «Прогресс» (M6.5 П19, механики 23–25).
// Чистая детерминированная логика с перевесом заведения, журналом сидов, счётом карт, повадками и электроипподромом.
// Документы: docs/systems/casino-games.md, docs/systems/legends-mechanics.md#линия-завтра-z01z14

export type CasinoId = 'cosmos' | 'aurora' | 'wheel' | 'automatics';
export type CasinoGameId = 'roulette' | 'blackjack' | 'slots' | 'dice' | 'sekach' | 'race' | 'sportloto';

export const CHIP_ITEM_ID = 'zavtra_chip';
/** Базовый курс: 1 жетон = 4 крышки (Сберкасса Выставки); на Толкучке курс хуже/волатильнее */
export const CHIP_BASE_RATE = 4;
export const CHIP_RATES = {
  sberkassaBuy: 4,     // купить 1 жетон за 4 крышки
  sberkassaSell: 4,    // продать 1 жетон за 4 крышки (комиссия 0% для своих фишек)
  tolkuchkaBuy: 5,     // у менял на Толкучке дороже
  tolkuchkaSell: 3,    // сдать на Толкучке дешевле (комиссия 15–25%)
} as const;

export interface CasinoDef {
  id: CasinoId;
  name: string;
  family: string;
  ownerId: string;
  ownerName: string;
  subtitle: string;
  /** Суточный потолок выигрыша в жетонах — при превышении вручают «Билет почётного счастливчика» и бан на 3 дня */
  dailyLimit: number;
  /** Проигрыш, после которого семья даёт скидку и приглашения */
  loyaltyLossThreshold: number;
  /** Требуется довоенный наряд (в рваной броне не пускают) */
  dressCode: boolean;
  /** Можно играть в долг (расписка Баргузиным) */
  creditAllowed: boolean;
  /** Есть ли подкрученный магнит под рулеткой (пока не разоблачён) */
  hasMagnet: boolean;
  /** Есть ли довоенные телекамеры */
  hasCameras: boolean;
  minBet: number;
  maxBet: number;
  games: CasinoGameId[];
  chipName: string;
  themeColor: string;
}

export const CASINOS: Record<CasinoId, CasinoDef> = {
  cosmos: {
    id: 'cosmos',
    name: 'Казино «Космос»',
    family: 'Синдикат «Сияние»',
    ownerId: 'scarlett',
    ownerName: 'Скарлетт «Сияние»',
    subtitle: '70-метровая ракета под куполом · высокие ставки и VIP-кабина',
    dailyLimit: 5000,
    loyaltyLossThreshold: 2000,
    dressCode: true,
    creditAllowed: false,
    hasMagnet: false,
    hasCameras: true,
    minBet: 10,
    maxBet: 500,
    games: ['roulette', 'blackjack', 'slots', 'sekach'],
    chipName: 'Звёздная фишка «Космоса»',
    themeColor: '#38bdf8',
  },
  aurora: {
    id: 'aurora',
    name: 'Театр-казино «Аврора»',
    family: 'Труппа «Карнавальная ночь»',
    ownerId: 'erast',
    ownerName: 'Эраст Вольный',
    subtitle: 'Белый театр с поворотной сценой · «Секач», кости и аферы',
    dailyLimit: 3000,
    loyaltyLossThreshold: 2000,
    dressCode: true,
    creditAllowed: false,
    hasMagnet: false,
    hasCameras: false,
    minBet: 5,
    maxBet: 300,
    games: ['sekach', 'dice', 'sportloto'],
    chipName: 'Театральная марка «Авроры»',
    themeColor: '#f59e0b',
  },
  wheel: {
    id: 'wheel',
    name: '«Колесо Обозрения»',
    family: 'Семья Баргузиных',
    ownerId: 'nina',
    ownerName: 'Нинель Баргузина («Мама Нина»)',
    subtitle: '36 кабинок-столов на высоте 90 м · ломбард и игра в кредит',
    dailyLimit: 4000,
    loyaltyLossThreshold: 2000,
    dressCode: false,
    creditAllowed: true,
    hasMagnet: true,
    hasCameras: false,
    minBet: 1,
    maxBet: 200,
    games: ['roulette', 'blackjack'],
    chipName: 'Жетон-билет «Колеса»',
    themeColor: '#f97316',
  },
  automatics: {
    id: 'automatics',
    name: '«Автоматика» и Парк Чудес',
    family: 'Артель «Золотые Руки»',
    ownerId: 'ladyga',
    ownerName: 'Мастер Самсон Ладыга',
    subtitle: 'Железный ринг, Электроипподром и тотализатор',
    dailyLimit: 3500,
    loyaltyLossThreshold: 2000,
    dressCode: false,
    creditAllowed: false,
    hasMagnet: false,
    hasCameras: false,
    minBet: 5,
    maxBet: 400,
    games: ['race', 'slots', 'dice'],
    chipName: 'Квитанция тотализатора',
    themeColor: '#22c55e',
  },
};

export const CASINO_IDS: CasinoId[] = ['cosmos', 'aurora', 'wheel', 'automatics'];

// ——— Детерминированный ГСЧ (Mulberry32) и журнал сидов ———

export interface SeededRng {
  readonly seed: number;
  /** Случайное число [0, 1) */
  next(): number;
  /** Целое в [min, max] включительно */
  int(min: number, max: number): number;
  /** Перемешать массив (копия) */
  shuffle<T>(arr: readonly T[]): T[];
}

export function createRng(seed: number): SeededRng {
  let state = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    seed: seed >>> 0,
    next,
    int(min: number, max: number) {
      return min + Math.floor(next() * (max - min + 1));
    },
    shuffle<T>(arr: readonly T[]) {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}

/** Сгенерировать детерминированный 32-битный сид из соли (сервер пишет его в журнал для проверки честности) */
export function makeGameSeed(counter: number, salt: string): number {
  let h = (2166136261 ^ counter) >>> 0;
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

export interface SeedLogEntry {
  id: number;
  casino: CasinoId;
  game: CasinoGameId;
  seed: number;
  playerId: string;
  playerName: string;
  bet: number;
  payout: number;
  summary: string;
  cheated?: string;
  day: number;
  time: number;
}

// ——— Лимиты выигрыша, подозрение, жульничество и баны ———

export interface PlayerCasinoRecord {
  dailyWon: number;
  dailyLost: number;
  totalLost: number;
  lastResetDay: number;
  /** Сколько раз игрок пробивал потолок казино (3 раза = пожизненный запрет) */
  limitHits: number;
  /** День, до которого вход закрыт (обычный бан на 3 дня) */
  bannedUntilDay: number;
  /** Пожизненный запрет (обходится только маскировкой) */
  lifetimeBan: boolean;
  /** Шкала подозрения крупье и службы безопасности (0–100) */
  suspicion: number;
  /** Получил бесплатный номер «Билет почётного счастливчика» */
  luckySuiteDay: number;
  /** Скидка на услуги семьи (проиграл > 2000 жетонов) */
  loyaltyDiscount: boolean;
}

export function emptyCasinoRecord(day = 1): PlayerCasinoRecord {
  return {
    dailyWon: 0,
    dailyLost: 0,
    totalLost: 0,
    lastResetDay: day,
    limitHits: 0,
    bannedUntilDay: 0,
    lifetimeBan: false,
    suspicion: 0,
    luckySuiteDay: 0,
    loyaltyDiscount: false,
  };
}

export function resetDailyIfNeeded(rec: PlayerCasinoRecord, day: number): void {
  if (rec.lastResetDay !== day) {
    rec.dailyWon = 0;
    rec.dailyLost = 0;
    rec.lastResetDay = day;
    rec.suspicion = Math.max(0, rec.suspicion - 25);
  }
}

export interface CasinoAccessCheck {
  ok: boolean;
  reason?: string;
  disguisedBypass?: boolean;
}

export function checkCasinoAccess(
  casino: CasinoId,
  rec: PlayerCasinoRecord,
  day: number,
  opts: { disguised?: boolean; hasFormalWear?: boolean } = {},
): CasinoAccessCheck {
  const def = CASINOS[casino];
  if (rec.lifetimeBan) {
    if (opts.disguised) return { ok: true, disguisedBypass: true };
    return { ok: false, reason: `Пожизненный запрет в ${def.name}. Пройти можно только в маскировке.` };
  }
  if (rec.bannedUntilDay > day) {
    if (opts.disguised) return { ok: true, disguisedBypass: true };
    const left = rec.bannedUntilDay - day;
    return { ok: false, reason: `Запрет на вход в ${def.name} ещё на ${left} игр. дн. («Билет почётного счастливчика»).` };
  }
  if (def.dressCode && opts.hasFormalWear === false) {
    return { ok: false, reason: `В ${def.name} в рваной броне не пускают — нужен довоенный костюм или платье.` };
  }
  return { ok: true };
}

export interface LimitOutcome {
  hitLimit: boolean;
  lifetimeBan: boolean;
  bannedUntilDay: number;
  message?: string;
}

/** Применить выигрыш/проигрыш к рекорду игрока и проверить потолок казино */
export function recordCasinoResult(
  casino: CasinoId,
  rec: PlayerCasinoRecord,
  netProfit: number,
  day: number,
): LimitOutcome {
  resetDailyIfNeeded(rec, day);
  const def = CASINOS[casino];
  if (netProfit > 0) {
    rec.dailyWon += netProfit;
  } else if (netProfit < 0) {
    rec.dailyLost += -netProfit;
    rec.totalLost += -netProfit;
    if (rec.totalLost >= def.loyaltyLossThreshold) rec.loyaltyDiscount = true;
  }
  if (rec.dailyWon >= def.dailyLimit) {
    rec.limitHits += 1;
    rec.luckySuiteDay = day;
    if (rec.limitHits >= 3) {
      rec.lifetimeBan = true;
      return {
        hitLimit: true,
        lifetimeBan: true,
        bannedUntilDay: 99999,
        message: `Вы трижды сорвали банк в ${def.name}! Охрана вежливо выносит вас в кресле: пожизненный запрет на игру.`,
      };
    }
    rec.bannedUntilDay = day + 3;
    return {
      hitLimit: true,
      lifetimeBan: false,
      bannedUntilDay: rec.bannedUntilDay,
      message: `Превышен лимит выигрыша (${def.dailyLimit} жетонов)! Вручён «Билет почётного счастливчика» (номер в Шпиле), вход закрыт на 3 дня.`,
    };
  }
  return { hitLimit: false, lifetimeBan: false, bannedUntilDay: rec.bannedUntilDay };
}

/** Увеличить подозрение (при 100 — немедленное выдворение и бан) */
export function addCasinoSuspicion(
  casino: CasinoId,
  rec: PlayerCasinoRecord,
  delta: number,
  day: number,
  severeCheat = false,
): { caught: boolean; lifetime: boolean; message?: string } {
  const def = CASINOS[casino];
  rec.suspicion = Math.max(0, Math.min(100, Math.round(rec.suspicion + delta)));
  if (rec.suspicion >= 100 || severeCheat) {
    rec.suspicion = 100;
    if (severeCheat) {
      rec.lifetimeBan = true;
      return {
        caught: true,
        lifetime: true,
        message: `Пойманы с поличным в ${def.name}! Охрана семьи изымает выигрыш и выписывает пожизненный запрет.`,
      };
    }
    rec.bannedUntilDay = Math.max(rec.bannedUntilDay, day + 3);
    rec.limitHits += 1;
    if (rec.limitHits >= 3) rec.lifetimeBan = true;
    return {
      caught: true,
      lifetime: rec.lifetimeBan,
      message: `Служба безопасности ${def.name} просит вас покинуть зал! Запрет на вход на 3 дня.`,
    };
  }
  return { caught: false, lifetime: false };
}

// ——— 1. РУЛЕТКА (европейская с 1 зеро: перевес 1/37 ≈ 2.70%) ———

export const ROULETTE_RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export type RouletteBetKind =
  | 'straight'   // одно число (35:1)
  | 'zero'       // «Всё на зеро» (35:1)
  | 'split'      // два числа (17:1)
  | 'dozen'      // дюжина 1 (1–12), 2 (13–24), 3 (25–36) (2:1)
  | 'column'     // колонка 1, 2, 3 (2:1)
  | 'red' | 'black' | 'even' | 'odd' | 'low' | 'high'; // 1:1

export const ROULETTE_BET_KINDS: readonly RouletteBetKind[] = ['straight', 'zero', 'split', 'dozen', 'column', 'red', 'black', 'even', 'odd', 'low', 'high'];

export interface RouletteBet {
  kind: RouletteBetKind;
  amount: number;
  /** Для straight (0..36), dozen (1..3), column (1..3) */
  target?: number;
  /** Для split: второе число */
  target2?: number;
}

export interface RouletteCheatOpts {
  /** Магнит «Колеса фортуны» активен (подкрутка казино при ставках >= 50) */
  houseMagnetActive?: boolean;
  /** Игрок перехватил пульт магнита (Наука 50 + отвлечение напарником) */
  playerMagnetHijack?: boolean;
  /** Пост-ставка после «Ставок больше нет» (Карманы/Проворство 50 + отвлечение) */
  postBet?: boolean;
  /** Шар-«Орбита» + магнитный перстень: подтолкнуть на соседний сектор колеса */
  orbitaNudge?: boolean;
  /** Напарник отвлекает крупье */
  partnerDistracting?: boolean;
  /** Удача игрока (1–10) влияет только на незаметность/ошибки крупье, НЕ на честный ГСЧ */
  luck?: number;
  /** Проворство / Карманы (0–100) */
  sleight?: number;
}

export interface RouletteResult {
  seed: number;
  number: number;
  color: 'green' | 'red' | 'black';
  bet: RouletteBet;
  /** Все фишки на сукне (поздняя ставка могла передвинуть последнюю) */
  bets: RouletteBet[];
  won: boolean;
  /** Полная выплата (включая возврат ставки) */
  payout: number;
  net: number;
  zeroRitual: boolean;
  magnetTriggered: boolean;
  suspicionDelta: number;
  caughtCheating: boolean;
  note: string;
}

export function rouletteColor(n: number): 'green' | 'red' | 'black' {
  if (n === 0) return 'green';
  return ROULETTE_RED.has(n) ? 'red' : 'black';
}

export function rouletteBetMatches(bet: RouletteBet, n: number): { win: boolean; multiplier: number } {
  switch (bet.kind) {
    case 'zero': return { win: n === 0, multiplier: 35 };
    case 'straight': return { win: n === (bet.target ?? 0), multiplier: 35 };
    case 'split': return { win: n === (bet.target ?? 0) || n === (bet.target2 ?? 1), multiplier: 17 };
    case 'dozen': {
      const d = bet.target ?? 1;
      const win = n >= (d - 1) * 12 + 1 && n <= d * 12;
      return { win, multiplier: 2 };
    }
    case 'column': {
      const c = bet.target ?? 1;
      const win = n > 0 && ((n - 1) % 3) + 1 === c;
      return { win, multiplier: 2 };
    }
    case 'red': return { win: ROULETTE_RED.has(n), multiplier: 1 };
    case 'black': return { win: n > 0 && !ROULETTE_RED.has(n), multiplier: 1 };
    case 'even': return { win: n > 0 && n % 2 === 0, multiplier: 1 };
    case 'odd': return { win: n > 0 && n % 2 === 1, multiplier: 1 };
    case 'low': return { win: n >= 1 && n <= 18, multiplier: 1 };
    case 'high': return { win: n >= 19 && n <= 36, multiplier: 1 };
  }
}

/** Сколько секунд крутится колесо: сервер платит, когда шарик лёг; столько же длится показ в окне */
export const ROULETTE_SPIN_SEC = 8;
/** Фишки со стола, присланные игроком: только существующие клетки, соседние числа для «сплита», не больше 40 стопок */
export function cleanRouletteBets(raw: unknown): RouletteBet[] {
  const out: RouletteBet[] = [], int = (v: unknown, a: number, b: number) => typeof v === 'number' && Number.isInteger(v) && v >= a && v <= b;
  for (const b of Array.isArray(raw) ? raw.slice(0, 40) : []) {
    const kind = b?.kind as RouletteBetKind, amount = Math.floor(Number(b?.amount)), t = b?.target, t2 = b?.target2;
    if (!ROULETTE_BET_KINDS.includes(kind) || !(amount >= 1 && amount <= 100000)) continue;
    if (kind === 'straight') { if (int(t, 0, 36)) out.push({ kind, amount, target: t }); }
    else if (kind === 'dozen' || kind === 'column') { if (int(t, 1, 3)) out.push({ kind, amount, target: t }); }
    else if (kind === 'split') { if (int(t, 0, 36) && int(t2, 1, 36) && (t === 0 ? t2 <= 3 : t2 === t + 3 || t2 === t + 1 && t % 3 > 0)) out.push({ kind, amount, target: t, target2: t2 }); }
    else out.push({ kind, amount });
  }
  return out;
}
/** Сколько стол отдаст за все фишки, если выпадет n (вместе со ставками) */
export const rouletteReturn = (bets: readonly RouletteBet[], n: number) => bets.reduce((sum, b) => { const r = rouletteBetMatches(b, n); return sum + (r.win ? b.amount * (r.multiplier + 1) : 0); }, 0);

export const playRoulette = (bet: RouletteBet, seed: number, cheat: RouletteCheatOpts = {}): RouletteResult => playRouletteTable([bet], seed, cheat);
/** Вращение для любого набора фишек. «Выиграл» — стол отдаёт больше, чем на нём лежит */
export function playRouletteTable(table: readonly RouletteBet[], seed: number, cheat: RouletteCheatOpts = {}): RouletteResult {
  let bets = [...table];
  const total = bets.reduce((a, b) => a + b.amount, 0), good = (n: number) => rouletteReturn(bets, n) > total;
  const rng = createRng(seed);
  let num = rng.int(0, 36);
  let magnetTriggered = false;
  let suspicionDelta = 0;
  let caughtCheating = false;
  const notes: string[] = [];
  const luck = cheat.luck ?? 5;
  const sleight = cheat.sleight ?? 30;

  // 1. Магнит «Колеса фортуны» (включается только при крупной ставке >= 50)
  if (cheat.houseMagnetActive && !cheat.playerMagnetHijack && total >= 50) {
    if (good(num) && rng.next() < 0.72) {
      // Перетягивает шар на соседний проигрышный сектор
      const idx = ROULETTE_WHEEL_ORDER.indexOf(num as any);
      for (let step = 1; step <= 4; step++) {
        const cand = ROULETTE_WHEEL_ORDER[(idx + step) % ROULETTE_WHEEL_ORDER.length];
        if (!good(cand)) {
          num = cand;
          magnetTriggered = true;
          notes.push('Шар странно дёрнулся на ободе (магнит под столом!).');
          break;
        }
      }
    }
  }

  // 2. Игрок перехватил пульт магнита
  if (cheat.playerMagnetHijack) {
    magnetTriggered = true;
    suspicionDelta += cheat.partnerDistracting ? 18 : 42;
    const detectChance = Math.max(0.05, (cheat.partnerDistracting ? 0.12 : 0.45) - luck * 0.02);
    if (rng.next() < detectChance) {
      caughtCheating = true;
      notes.push('Крупье заметил перехват магнита!');
    } else if (!good(num)) {
      // Ищем ближайший выигрышный сектор
      for (const cand of ROULETTE_WHEEL_ORDER) {
        if (good(cand)) {
          num = cand;
          notes.push('Перехваченный магнит притянул шар прямо в ваш сектор!');
          break;
        }
      }
    }
  }

  // 3. Шар-«Орбита» + магнитный перстень (сдвиг на 1 соседний сектор)
  if (cheat.orbitaNudge && !caughtCheating) {
    const idx = ROULETTE_WHEEL_ORDER.indexOf(num as any);
    const left = ROULETTE_WHEEL_ORDER[(idx + ROULETTE_WHEEL_ORDER.length - 1) % ROULETTE_WHEEL_ORDER.length];
    const right = ROULETTE_WHEEL_ORDER[(idx + 1) % ROULETTE_WHEEL_ORDER.length];
    if (!good(num)) {
      if (good(left)) { num = left; notes.push('Перстень чуть подтолкнул шар-«Орбиту» влево.'); }
      else if (good(right)) { num = right; notes.push('Перстень чуть подтолкнул шар-«Орбиту» вправо.'); }
    }
    suspicionDelta += cheat.partnerDistracting ? 12 : 26;
  }

  // 4. Пост-ставка после «Ставок больше нет»
  if (cheat.postBet && !caughtCheating) {
    const passChance = Math.min(0.92, (sleight / 100) + (cheat.partnerDistracting ? 0.35 : -0.2) + luck * 0.015);
    if (rng.next() < passChance) {
      // Пост-ставка подкладывает фишку на выпавшее число (если ставка была одиночной/цветной)
      if (!good(num)) {
        bets = [...bets.slice(0, -1), { kind: 'straight', target: num, amount: bets[bets.length - 1].amount }];
      }
      suspicionDelta += cheat.partnerDistracting ? 22 : 48;
      notes.push('Фишка легла на сукно на долю секунды позже гонга.');
    } else {
      caughtCheating = true;
      suspicionDelta += 65;
      notes.push('Крупье «Фортуна» зафиксировал пост-ставку оптикой!');
    }
  }

  // Мелкая «ошибка крупье в пользу игрока» от высокой Удачи (не меняет ГСЧ, лишь редкий бонус чаевых при выигрыше)
  const back = rouletteReturn(bets, num);
  let payout = caughtCheating ? 0 : back;
  if (!caughtCheating && back > 0 && luck >= 8 && rng.next() < (luck - 7) * 0.03) {
    const bonus = Math.max(1, Math.round(total * 0.1));
    payout += bonus;
    notes.push(`Удача! Крупье просчитался в вашу пользу (+${bonus} жетонов).`);
  }

  const zeroRitual = bets.every(b => b.kind === 'zero') && num === 0 && !caughtCheating;
  if (zeroRitual) notes.push('«ВСЁ НА ЗЕРО!» — зал замер, Скарлетт поднимает бокал.');

  return {
    seed,
    number: num,
    color: rouletteColor(num),
    bet: bets[0],
    bets,
    won: payout > 0,
    payout,
    net: payout - total,
    zeroRitual,
    magnetTriggered,
    suspicionDelta,
    caughtCheating,
    note: notes.join(' ') || `Выпало ${num} (${rouletteColor(num) === 'red' ? 'красное' : rouletteColor(num) === 'black' ? 'чёрное' : 'зеро'}).`,
  };
}

// ——— 2. ОЧКО (21) — 4 колоды в башмаке, подсчёт карт Hi-Lo и дуэт ———

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Rank = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'A';
export interface Card { rank: Rank; suit: Suit }

const SUITS: Suit[] = ['♠', '♥', '♦', '♣'];
const RANKS_52: Rank[] = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
const RANKS_36: Rank[] = ['6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];

export interface BlackjackShoe {
  cards: Card[];
  dealt: Card[];
  runningCount: number;
  seed: number;
}

export function hiLoValue(c: Card): number {
  if (['2', '3', '4', '5', '6'].includes(c.rank)) return 1;
  if (['10', 'J', 'Q', 'K', 'A'].includes(c.rank)) return -1;
  return 0;
}

export function createBlackjackShoe(seed: number, decks = 4): BlackjackShoe {
  const rng = createRng(seed);
  const full: Card[] = [];
  for (let d = 0; d < decks; d++) {
    for (const suit of SUITS) for (const rank of RANKS_52) full.push({ rank, suit });
  }
  return { cards: rng.shuffle(full), dealt: [], runningCount: 0, seed };
}

export function shoeNeedsReshuffle(shoe: BlackjackShoe): boolean {
  const total = shoe.cards.length + shoe.dealt.length;
  return shoe.dealt.length >= Math.floor(total * 0.75) || shoe.cards.length < 20;
}

export function shoeTrueCount(shoe: BlackjackShoe): number {
  const decksLeft = Math.max(0.5, shoe.cards.length / 52);
  return Math.round((shoe.runningCount / decksLeft) * 10) / 10;
}

export function drawShoeCard(shoe: BlackjackShoe): Card {
  const card = shoe.cards.pop() ?? { rank: '7', suit: '♠' };
  shoe.dealt.push(card);
  shoe.runningCount += hiLoValue(card);
  return card;
}

export function handTotal21(hand: readonly Card[]): { total: number; soft: boolean; blackjack: boolean; bust: boolean } {
  let total = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.rank === 'A') { total += 11; aces += 1; }
    else if (c.rank === 'K' || c.rank === 'Q' || c.rank === 'J') total += 10;
    else total += Number(c.rank);
  }
  while (total > 21 && aces > 0) { total -= 10; aces -= 1; }
  return {
    total,
    soft: aces > 0,
    blackjack: hand.length === 2 && total === 21,
    bust: total > 21,
  };
}

export type DuetSignal21 = 'hot' | 'cold' | 'hold' | 'stand_down';

export interface BlackjackRound {
  id: number;
  casino: CasinoId;
  playerId: string;
  bet: number;
  baseBet: number;
  /** Руки игрока (1 обычная или 2 при split) */
  hands: Card[][];
  handBets: number[];
  activeHand: number;
  dealer: Card[];
  phase: 'playing' | 'done';
  /** Знак напарника-счетовода в дуэте */
  partnerSignal?: { from: string; signal: DuetSignal21; at: number };
  /** True count в момент ставки (для проверки корреляции ставок службой безопасности) */
  betTrueCount: number;
  payout: number;
  resultText: string;
  suspicionDelta: number;
}

/** Оценка роста подозрения при скачке ставки вслед за «правдивым счётом» (в дуэте — медленнее) */
export function countCorrelationSuspicion(
  bet: number,
  avgBet: number,
  trueCount: number,
  duetCounterPresent: boolean,
): number {
  if (trueCount < 2 || avgBet <= 0) return 0;
  const ratio = bet / avgBet;
  if (ratio < 2.2) return 0;
  const raw = Math.round((ratio - 1.5) * trueCount * 4);
  // Классический дуэт: считает один (ставит минимум), ставит «невинный» напарник — подозрение растёт вдвое медленнее
  return Math.max(2, Math.min(35, duetCounterPresent ? Math.round(raw * 0.45) : raw));
}

export function startBlackjackRound(
  id: number,
  casino: CasinoId,
  playerId: string,
  bet: number,
  shoe: BlackjackShoe,
  opts: { avgBet?: number; duetCounterPresent?: boolean } = {},
): BlackjackRound {
  const tc = shoeTrueCount(shoe);
  const p1 = drawShoeCard(shoe);
  const d1 = drawShoeCard(shoe);
  const p2 = drawShoeCard(shoe);
  const d2 = drawShoeCard(shoe);
  const suspicionDelta = countCorrelationSuspicion(bet, opts.avgBet ?? bet, tc, !!opts.duetCounterPresent);

  const round: BlackjackRound = {
    id,
    casino,
    playerId,
    bet,
    baseBet: bet,
    hands: [[p1, p2]],
    handBets: [bet],
    activeHand: 0,
    dealer: [d1, d2],
    phase: 'playing',
    betTrueCount: tc,
    payout: 0,
    resultText: 'Ваш ход: взять, хватит, удвоить или разделить пару.',
    suspicionDelta,
  };

  const pt = handTotal21(round.hands[0]);
  const dt = handTotal21(round.dealer);
  if (pt.blackjack || dt.blackjack) {
    round.phase = 'done';
    if (pt.blackjack && dt.blackjack) {
      round.payout = bet;
      round.resultText = 'Ничья — обоюдное «Очко» (21). Ставка возвращена.';
    } else if (pt.blackjack) {
      round.payout = Math.floor(bet * 2.5); // 3:2
      round.resultText = 'ОЧКО (21)! Выплата 3:2.';
    } else {
      round.payout = 0;
      round.resultText = 'У крупье «Очко» (21).';
    }
  }
  return round;
}

export type BlackjackAction = 'hit' | 'stand' | 'double' | 'split';

export function stepBlackjackRound(
  round: BlackjackRound,
  action: BlackjackAction,
  shoe: BlackjackShoe,
  canAffordExtra: (extra: number) => boolean,
): { extraBet: number; done: boolean; error?: string } {
  if (round.phase === 'done') return { extraBet: 0, done: true };
  const h = round.hands[round.activeHand];
  let extraBet = 0;

  if (action === 'split') {
    if (round.hands.length >= 2 || h.length !== 2) return { extraBet: 0, done: false, error: 'Разделить можно только стартовую пару.' };
    const v0 = handTotal21([h[0]]).total;
    const v1 = handTotal21([h[1]]).total;
    if (v0 !== v1) return { extraBet: 0, done: false, error: 'Карты разного достоинства.' };
    const add = round.handBets[round.activeHand];
    if (!canAffordExtra(add)) return { extraBet: 0, done: false, error: 'Недостаточно жетонов для сплита.' };
    extraBet = add;
    round.bet += add;
    round.hands = [[h[0], drawShoeCard(shoe)], [h[1], drawShoeCard(shoe)]];
    round.handBets = [add, add];
    round.resultText = 'Пара разделена! Играем первую руку.';
    return { extraBet, done: false };
  }

  if (action === 'double') {
    if (h.length !== 2) return { extraBet: 0, done: false, error: 'Удвоить можно только на первых двух картах.' };
    const add = round.handBets[round.activeHand];
    if (!canAffordExtra(add)) return { extraBet: 0, done: false, error: 'Недостаточно жетонов для удвоения.' };
    extraBet = add;
    round.bet += add;
    round.handBets[round.activeHand] += add;
    h.push(drawShoeCard(shoe));
    return advanceBlackjackHand(round, shoe, extraBet);
  }

  if (action === 'hit') {
    h.push(drawShoeCard(shoe));
    const t = handTotal21(h);
    if (t.bust || t.total === 21) return advanceBlackjackHand(round, shoe, 0);
    round.resultText = `На руках ${t.total}${t.soft ? ' (мягких)' : ''}.`;
    return { extraBet: 0, done: false };
  }

  // stand
  return advanceBlackjackHand(round, shoe, 0);
}

function advanceBlackjackHand(round: BlackjackRound, shoe: BlackjackShoe, extraBet: number): { extraBet: number; done: boolean } {
  if (round.activeHand + 1 < round.hands.length) {
    round.activeHand += 1;
    round.resultText = 'Переход ко второй разделённой руке.';
    return { extraBet, done: false };
  }
  // Все руки сыграны — добор крупье до 17 (стоит на всех 17)
  const anyAlive = round.hands.some(h => !handTotal21(h).bust);
  if (anyAlive) {
    while (handTotal21(round.dealer).total < 17) {
      round.dealer.push(drawShoeCard(shoe));
    }
  }
  const dt = handTotal21(round.dealer);
  let totalPay = 0;
  const parts: string[] = [];
  for (let i = 0; i < round.hands.length; i++) {
    const pt = handTotal21(round.hands[i]);
    const hb = round.handBets[i];
    if (pt.bust) {
      parts.push(`Перебор (${pt.total})`);
    } else if (dt.bust || pt.total > dt.total) {
      totalPay += hb * 2;
      parts.push(`Победа (${pt.total} против ${dt.total})`);
    } else if (pt.total === dt.total) {
      totalPay += hb;
      parts.push(`Ничья (${pt.total})`);
    } else {
      parts.push(`Крупье взял (${dt.total} против ${pt.total})`);
    }
  }
  round.payout = totalPay;
  round.phase = 'done';
  round.resultText = parts.join(' · ');
  return { extraBet, done: true };
}

// ——— 3. ОДНОРУКИЕ БАНДИТЫ «СПУТНИК» (~8% перевес заведения + общий джекпот) ———

export type SlotSymbol = 'rocket' | 'star' | 'spire' | 'carnation' | 'sickle' | 'atom' | 'seven';

export const SLOT_SYMBOLS: { id: SlotSymbol; icon: string; name: string; weight: number; pay3: number }[] = [
  { id: 'carnation', icon: 'Г', name: 'Гвоздика', weight: 22, pay3: 4 },
  { id: 'sickle',    icon: 'К', name: 'Серп-колос', weight: 20, pay3: 6 },
  { id: 'star',      icon: 'З', name: 'Звезда', weight: 18, pay3: 10 },
  { id: 'atom',      icon: 'А', name: 'Атом', weight: 14, pay3: 15 },
  { id: 'rocket',    icon: 'Р', name: 'Ракета', weight: 12, pay3: 25 },
  { id: 'spire',     icon: 'Ш', name: 'Шпиль', weight: 9, pay3: 40 },
  { id: 'seven',     icon: '7', name: 'Семёрка', weight: 5, pay3: 100 }, // + прогрессивный джекпот!
];

export const SLOT_STAKES = [1, 5, 25] as const;
/** Сколько крутятся барабаны «Спутника»: первый встаёт через 1,4 с, третий — к концу. Выплата — когда встал третий */
export const SLOT_SPIN_SEC = 2.8;
/** Сколько летят и катятся кубики «Зарики» до остановки; выплата — когда легли */
export const DICE_ROLL_SEC = 2.6;

export interface SlotResult {
  seed: number;
  reels: [SlotSymbol, SlotSymbol, SlotSymbol];
  stake: number;
  payout: number;
  jackpotWon: boolean;
  jackpotPoolAfter: number;
  net: number;
  shout: string;
}

function pickWeightedSlot(rng: SeededRng): SlotSymbol {
  const total = SLOT_SYMBOLS.reduce((s, x) => s + x.weight, 0);
  let r = rng.next() * total;
  for (const sym of SLOT_SYMBOLS) {
    r -= sym.weight;
    if (r <= 0) return sym.id;
  }
  return 'carnation';
}

export function playSlots(
  stake: number,
  seed: number,
  jackpotPool: number,
  opts: { horseshoeHacked?: boolean; spinCount?: number } = {},
): SlotResult {
  const rng = createRng(seed);
  // 5% от каждой ставки копится в общий джекпот «Космоса»
  let pool = jackpotPool + Math.max(1, Math.round(stake * 0.08));
  let reels: [SlotSymbol, SlotSymbol, SlotSymbol] = [
    pickWeightedSlot(rng),
    pickWeightedSlot(rng),
    pickWeightedSlot(rng),
  ];

  // Взлом «подковой» (Наука 60): гарантированный выигрыш раз в 10 прокрутов
  if (opts.horseshoeHacked && ((opts.spinCount ?? 0) % 10 === 0)) {
    const winSym: SlotSymbol = rng.next() < 0.35 ? 'rocket' : 'star';
    reels = [winSym, winSym, winSym];
  }

  let payout = 0;
  let jackpotWon = false;
  let shout = 'Крутите ещё, товарищ посетитель!';

  if (reels[0] === reels[1] && reels[1] === reels[2]) {
    if (reels[0] === 'seven') {
      jackpotWon = true;
      payout = stake * 100 + pool;
      pool = 500; // сброс базового банка джекпота
      shout = '«ПОЕХАЛИ!» — ТРИ СЕМЁРКИ! СОРВАН ДЖЕКПОТ «СПУТНИКА»!';
    } else {
      const def = SLOT_SYMBOLS.find(s => s.id === reels[0])!;
      payout = stake * def.pay3;
      shout = `Три в ряд: ${def.name}! Выигрыш ${payout} жетонов.`;
    }
  } else if (reels[0] === reels[1] || reels[1] === reels[2] || reels[0] === reels[2]) {
    // Пара двух старших символов (ракета/шпиль/семёрка) даёт небольшой утешительный возврат ×2
    const pairSym = reels[0] === reels[1] ? reels[0] : reels[2];
    if (pairSym === 'seven' || pairSym === 'spire' || pairSym === 'rocket') {
      payout = stake * 2;
      shout = `Пара старших символов! Возврат ×2 (${payout} жетонов).`;
    }
  }

  return {
    seed,
    reels,
    stake,
    payout,
    jackpotWon,
    jackpotPoolAfter: pool,
    net: payout - stake,
    shout,
  };
}

// ——— 4. КОСТИ «ЗАРИКИ» (против заведения + гружёные кости с Толкучки) ———

export type DiceBetKind = 'over7' | 'under7' | 'exact7' | 'double';

export interface DiceResult {
  seed: number;
  d1: number;
  d2: number;
  sum: number;
  kind: DiceBetKind;
  bet: number;
  won: boolean;
  payout: number;
  net: number;
  caughtCheating: boolean;
  suspicionDelta: number;
  note: string;
}

export function playDice(
  kind: DiceBetKind,
  bet: number,
  seed: number,
  opts: { loadedDice?: boolean; sleight?: number; luck?: number } = {},
): DiceResult {
  const rng = createRng(seed);
  let d1 = rng.int(1, 6);
  let d2 = rng.int(1, 6);
  let caughtCheating = false;
  let suspicionDelta = 0;
  let note = '';

  if (opts.loadedDice) {
    const sleight = opts.sleight ?? 30;
    const luck = opts.luck ?? 5;
    suspicionDelta = sleight >= 60 ? 12 : 30;
    const detectChance = sleight >= 60 ? Math.max(0.05, 0.14 - luck * 0.01) : Math.max(0.2, 0.55 - sleight * 0.005);
    if (rng.next() < detectChance) {
      caughtCheating = true;
      suspicionDelta = 80;
      note = 'Крупье взвесил кубик на ладони — гружёные кости с Толкучки!';
    } else {
      // Гружёные кости смещают результат в пользу выбранной ставки (65% шанс срабатывания)
      if (rng.next() < 0.65) {
        if (kind === 'over7') { d1 = rng.int(4, 6); d2 = rng.int(4, 6); }
        else if (kind === 'under7') { d1 = rng.int(1, 3); d2 = rng.int(1, 3); }
        else if (kind === 'exact7') { d1 = rng.int(1, 6); d2 = 7 - d1; }
        else if (kind === 'double') { d1 = rng.int(1, 6); d2 = d1; }
        note = 'Гружёные кости легли как по заказу.';
      }
    }
  }

  const sum = d1 + d2;
  let win = false;
  let mult = 1;
  if (kind === 'over7') { win = sum > 7; mult = 1; }
  else if (kind === 'under7') { win = sum < 7; mult = 1; }
  else if (kind === 'exact7') { win = sum === 7; mult = 4; }
  else if (kind === 'double') { win = d1 === d2; mult = 5; }

  const payout = !caughtCheating && win ? bet * (mult + 1) : 0;
  return {
    seed,
    d1,
    d2,
    sum,
    kind,
    bet,
    won: payout > 0,
    payout,
    net: payout - bet,
    caughtCheating,
    suspicionDelta,
    note: note || `Выпало [${d1}] + [${d2}] = ${sum}.`,
  };
}

// ——— 5. «СЕКАЧ» — карточный стол с повадками (механика 24) ———

export interface NpcTell {
  trigger: 'strong' | 'weak' | 'bluff';
  anim: string;
  /** Надёжность (0..1); 0 = всегда блеф (Эраст!) */
  reliability: number;
  fake?: boolean;
}

export interface SekachNpcProfile {
  id: string;
  name: string;
  casino: CasinoId;
  perception: number;
  bluffRate: number;
  tells: NpcTell[];
}

export const SEKACH_NPCS: Record<string, SekachNpcProfile> = {
  scarlett: {
    id: 'scarlett',
    name: 'Скарлетт «Сияние»',
    casino: 'cosmos',
    perception: 82,
    bluffRate: 0.35,
    tells: [
      { trigger: 'strong', anim: 'перестала крутить перстень-печать', reliability: 0.85 },
      { trigger: 'bluff', anim: 'лениво поправляет серебряный локон', reliability: 0.25, fake: true },
      { trigger: 'weak', anim: 'смотрит на звёзды купола', reliability: 0.65 },
    ],
  },
  erast: {
    id: 'erast',
    name: 'Эраст Вольный',
    casino: 'aurora',
    perception: 75,
    bluffRate: 0.55,
    tells: [
      { trigger: 'strong', anim: 'театрально вздыхает и потирает усы', reliability: 0.1, fake: true },
      { trigger: 'weak', anim: 'победно улыбается и стучит тростью', reliability: 0.1, fake: true },
      { trigger: 'bluff', anim: 'цитирует оперетту вполголоса', reliability: 0.15, fake: true },
    ],
  },
  ilya: {
    id: 'ilya',
    name: 'Илья Баргузин',
    casino: 'wheel',
    perception: 45,
    bluffRate: 0.22,
    tells: [
      { trigger: 'bluff', anim: 'дёргает себя за мочку уха', reliability: 0.9 },
      { trigger: 'strong', anim: 'сжимает кастет-перстень', reliability: 0.85 },
      { trigger: 'weak', anim: 'громко хрустит костяшками', reliability: 0.78 },
    ],
  },
  ladyga: {
    id: 'ladyga',
    name: 'Мастер Ладыга',
    casino: 'automatics',
    perception: 50,
    bluffRate: 0.05,
    tells: [
      { trigger: 'strong', anim: 'удовлетворённо хмыкает в бороду', reliability: 0.95 },
      { trigger: 'weak', anim: 'крутит гаечный мизинец протеза', reliability: 0.92 },
    ],
  },
  felix: {
    id: 'felix',
    name: 'Феликс',
    casino: 'wheel',
    perception: 70,
    bluffRate: 0.25,
    tells: [
      { trigger: 'strong', anim: 'поправляет белую перчатку', reliability: 0.72 },
      { trigger: 'weak', anim: 'поглядывает на часы Шпиля', reliability: 0.75 },
    ],
  },
};

export type SekachCombo = 'sekach' | 'ladder' | 'pair' | 'flush' | 'high';

const RANK36_VAL: Record<string, number> = { '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, J: 11, Q: 12, K: 13, A: 14 };

export function evaluateSekachHand(cards: readonly Card[]): { combo: SekachCombo; label: string; score: number } {
  const vals = cards.map(c => RANK36_VAL[c.rank] ?? 6).sort((a, b) => b - a);
  const sameSuit = cards.length === 3 && cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const isSeq = vals.length === 3 && vals[0] - vals[1] === 1 && vals[1] - vals[2] === 1;

  if (vals[0] === vals[1] && vals[1] === vals[2]) {
    return { combo: 'sekach', label: `Секач (${cards[0].rank})`, score: 5000 + vals[0] * 100 };
  }
  if (sameSuit && isSeq) {
    return { combo: 'ladder', label: `Лесенка (${cards[0].suit})`, score: 4000 + vals[0] * 100 };
  }
  if (vals[0] === vals[1] || vals[1] === vals[2]) {
    const pv = vals[1];
    const kicker = vals[0] === pv ? vals[2] : vals[0];
    return { combo: 'pair', label: 'Пара', score: 3000 + pv * 50 + kicker };
  }
  if (sameSuit) {
    return { combo: 'flush', label: `Масть (${cards[0].suit})`, score: 2000 + vals[0] * 20 + vals[1] };
  }
  return { combo: 'high', label: 'Старшая карта', score: 1000 + vals[0] * 20 + vals[1] * 2 + vals[2] };
}

export interface SekachState {
  id: number;
  casino: CasinoId;
  seed: number;
  playerId: string;
  npcId: string;
  deck: Card[];
  playerHand: Card[];
  npcHand: Card[];
  /** Круги торговли 1..3 */
  round: number;
  pot: number;
  currentBet: number;
  playerStack: number;
  npcStack: number;
  phase: 'bet' | 'swap' | 'done';
  /** Видимая повадка NPC (если Восприятие >= 40) */
  npcTellHint: string;
  /** Знак напарника-наблюдателя за спиной NPC */
  spotterSign?: { from: string; gesture: string; revealedStrength: 'strong' | 'medium' | 'weak' };
  /** Используется меченая колода Скарлетт */
  markedDeck: boolean;
  /** Тоник «Каменное лицо» скрывает повадку игрока */
  stoneFace: boolean;
  /** Финал турнира арендаторов (Z04): фишки по две тысячи */
  tournament?: boolean;
  winner?: 'player' | 'npc' | 'fold_player' | 'fold_npc' | 'draw';
  payout: number;
  log: string[];
}

/** Финал турнира (Z04): по две тысячи фишек, взнос за раздачу растёт, играют до последней */
export const SEKACH_FINAL = { stack: 2000, antes: [200, 300, 400, 600, 800, 1000, 1500, 2000] };

export function createSekachGame(
  id: number,
  casino: CasinoId,
  playerId: string,
  npcId: string,
  stake: number,
  seed: number,
  /** stacks — сколько фишек осталось у игрока и соперника перед этой раздачей финала */
  opts: { perception?: number; markedDeck?: boolean; stoneFace?: boolean; tournament?: boolean; stacks?: [number, number] } = {},
): SekachState {
  const [mine, theirs] = opts.stacks ?? [SEKACH_FINAL.stack, SEKACH_FINAL.stack], ante = opts.tournament ? Math.min(stake, mine, theirs) : stake;
  const rng = createRng(seed);
  const full: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS_36) full.push({ rank, suit });
  const deck = rng.shuffle(full);
  const playerHand = [deck.pop()!, deck.pop()!, deck.pop()!];
  const npcHand = [deck.pop()!, deck.pop()!, deck.pop()!];
  const npc = SEKACH_NPCS[npcId] ?? SEKACH_NPCS.erast;
  const tell = observeNpcTell(npc, npcHand, opts.perception ?? 50, rng);

  return {
    id,
    casino,
    seed,
    playerId,
    npcId: npc.id,
    deck,
    playerHand,
    npcHand,
    round: 1,
    pot: ante * 2,
    currentBet: ante,
    playerStack: opts.tournament ? mine - ante : ante * 10,
    npcStack: opts.tournament ? theirs - ante : ante * 10,
    phase: 'bet',
    npcTellHint: tell,
    markedDeck: !!opts.markedDeck,
    stoneFace: !!opts.stoneFace,
    tournament: !!opts.tournament,
    payout: 0,
    log: [`Раздача «Секача» против ${npc.name}. Банк: ${ante * 2} ${opts.tournament ? 'фишек' : 'жетонов'}.`],
  };
}

export function observeNpcTell(npc: SekachNpcProfile, hand: readonly Card[], perception: number, rng: SeededRng): string {
  if (perception < 40) return 'Лицо соперника непроницаемо (нужно Восприятие ≥ 40).';
  const ev = evaluateSekachHand(hand);
  const strength: 'strong' | 'weak' | 'bluff' =
    ev.score >= 3500 ? 'strong' : (rng.next() < npc.bluffRate ? 'bluff' : 'weak');
  const pool = npc.tells.filter(t => t.trigger === strength);
  const tell = pool[0] ?? npc.tells[0];
  if (!tell) return 'Соперник спокоен.';
  const prefix = perception >= 70 ? 'Вы точно замечаете:' : 'Вам кажется:';
  return `${prefix} ${npc.name} ${tell.anim}.`;
}

export type SekachAction =
  | { kind: 'call' }
  | { kind: 'raise'; amount: number }
  | { kind: 'fold' }
  | { kind: 'swap'; cardIndex: number | null };

export function stepSekachGame(state: SekachState, action: SekachAction, opts: { perception?: number } = {}): { extraCost: number; done: boolean } {
  const was = state.phase, res = playSekach(state, action, opts);
  if (state.tournament && was !== 'done' && res.done) { state.playerStack += state.payout; state.npcStack += state.pot - state.payout; }   // финал: банк ложится в чью-то стопку
  return res;
}
function playSekach(
  state: SekachState,
  action: SekachAction,
  opts: { perception?: number } = {},
): { extraCost: number; done: boolean } {
  if (state.phase === 'done') return { extraCost: 0, done: true };
  const rng = createRng(state.seed + state.round * 97 + state.pot);
  const npc = SEKACH_NPCS[state.npcId] ?? SEKACH_NPCS.erast;
  let extraCost = 0;

  if (action.kind === 'fold') {
    state.phase = 'done';
    state.winner = 'fold_player';
    state.payout = 0;
    state.log.push(`Вы сбросили карты. ${npc.name} забирает банк (${state.pot}).`);
    return { extraCost: 0, done: true };
  }

  if (state.phase === 'bet') {
    const cap = state.tournament ? Math.min(state.playerStack, state.npcStack) : Infinity;   // в финале больше, чем есть у любого из двоих, не поставить
    const raiseAmt = action.kind === 'raise' ? Math.min(cap, Math.max(5, Math.min(state.currentBet * 3, Math.floor(action.amount)))) : 0;
    if (raiseAmt > 0) {
      if (state.tournament) state.playerStack -= raiseAmt;
      extraCost = raiseAmt;
      state.pot += raiseAmt;
      state.currentBet = raiseAmt;
      state.log.push(`Вы повышаете на ${raiseAmt}.`);
    } else {
      state.log.push('Вы поддерживаете ставку.');
    }

    // Реакция NPC с учётом силы руки, блефа и повадок игрока (если нет «Каменного лица»)
    const npcEval = evaluateSekachHand(state.npcHand);
    const pEval = evaluateSekachHand(state.playerHand);
    const readsPlayer = !state.stoneFace && npc.perception >= 65 && pEval.score >= 4000 && rng.next() < 0.35;
    if (raiseAmt > 0 && (readsPlayer || (npcEval.score < 2200 && rng.next() > npc.bluffRate))) {
      state.phase = 'done';
      state.winner = 'fold_npc';
      state.payout = state.pot;
      state.log.push(`${npc.name} пасует! Вы забираете банк (${state.pot} ${state.tournament ? 'фишек' : 'жетонов'}).`);
      return { extraCost, done: true };
    }
    if (raiseAmt > 0) {
      if (state.tournament) state.npcStack -= raiseAmt;
      state.pot += raiseAmt;
      state.log.push(`${npc.name} уравнивает ${raiseAmt}.`);
    }
    state.phase = 'swap';
    return { extraCost, done: false };
  }

  // Фаза обмена одной карты
  if (action.kind === 'swap') {
    if (action.cardIndex !== null && action.cardIndex >= 0 && action.cardIndex < 3 && state.deck.length > 0) {
      state.playerHand[action.cardIndex] = state.deck.pop()!;
      state.log.push(`Вы сменили карту №${action.cardIndex + 1}.`);
    } else {
      state.log.push('Вы оставили карты без обмена.');
    }
    // NPC меняет младшую карту, если нет пары/лесенки/секача
    const npcEval = evaluateSekachHand(state.npcHand);
    if (npcEval.score < 3000 && state.deck.length > 0) {
      let minIdx = 0;
      for (let i = 1; i < 3; i++) {
        if ((RANK36_VAL[state.npcHand[i].rank] ?? 6) < (RANK36_VAL[state.npcHand[minIdx].rank] ?? 6)) minIdx = i;
      }
      state.npcHand[minIdx] = state.deck.pop()!;
      state.log.push(`${npc.name} меняет одну карту.`);
    }
    if (state.round >= 3) {
      // Вскрытие!
      const pe = evaluateSekachHand(state.playerHand);
      const ne = evaluateSekachHand(state.npcHand);
      state.phase = 'done';
      if (pe.score > ne.score) {
        state.winner = 'player';
        state.payout = state.pot;
        state.log.push(`Вскрытие! У вас ${pe.label}, у ${npc.name} — ${ne.label}. Вы выиграли ${state.pot} ${state.tournament ? 'фишек' : 'жетонов'}!`);
      } else if (pe.score < ne.score) {
        state.winner = 'npc';
        state.payout = 0;
        state.log.push(`Вскрытие! У вас ${pe.label}, у ${npc.name} — ${ne.label}. Банк уходит сопернику.`);
      } else {
        state.winner = 'draw';
        state.payout = Math.floor(state.pot / 2);
        state.log.push(`Вскрытие: ничья (${pe.label}). Банк пополам.`);
      }
      return { extraCost: 0, done: true };
    }
    state.round += 1;
    state.phase = 'bet';
    state.npcTellHint = observeNpcTell(npc, state.npcHand, opts.perception ?? 50, rng);
    return { extraCost: 0, done: false };
  }

  return { extraCost: 0, done: false };
}

// ——— 6. ЭЛЕКТРОИППОДРОМ (механика 25): 8 рысаков, маржа 10%, саботаж и забег 30 с ———

export interface RacerDef {
  id: string;
  lane: number;
  name: string;
  /** Базовая скорость (50–100) */
  speed: number;
  /** Выносливость (50–100) */
  stamina: number;
  /** Износ (0–100; виден при осмотре в стойле Ремонт ≥ 30) */
  wear: number;
  temper: 'sprint_start' | 'steady' | 'noise_shy' | 'rain_lover' | 'wild';
  temperLabel: string;
  /** Ложная «реклама» из таблицы Оси */
  osyaPitch: string;
  color: string;
}

export const RACERS: RacerDef[] = [
  { id: 'raketa',   lane: 1, name: 'Ракета',    speed: 92, stamina: 82, wear: 18, temper: 'sprint_start', temperLabel: 'рвёт со старта', osyaPitch: 'Железный фаворит!', color: '#ef4444' },
  { id: 'sputnik',  lane: 2, name: 'Спутник-М', speed: 84, stamina: 88, wear: 24, temper: 'steady',       temperLabel: 'ровный ход',     osyaPitch: 'Надёжный, как часы Шпиля', color: '#38bdf8' },
  { id: 'iskra',    lane: 3, name: 'Искра',     speed: 86, stamina: 70, wear: 32, temper: 'noise_shy',    temperLabel: 'боится шума',    osyaPitch: 'Быстра, если тихо', color: '#eab308' },
  { id: 'molniya',  lane: 4, name: 'Молния',    speed: 80, stamina: 76, wear: 28, temper: 'rain_lover',   temperLabel: 'любит пыль/дождь', osyaPitch: 'Тёмная лошадка', color: '#a855f7' },
  { id: 'buran',    lane: 5, name: 'Буран',     speed: 64, stamina: 74, wear: 55, temper: 'wild',         temperLabel: 'под пультом Оси', osyaPitch: '30:1! Вечный аутсайдер!', color: '#f97316' },
  { id: 'kolos',    lane: 6, name: 'Колос',     speed: 77, stamina: 90, wear: 20, temper: 'steady',       temperLabel: 'сильный финиш',  osyaPitch: 'Тянет до конца', color: '#22c55e' },
  { id: 'orbita',   lane: 7, name: 'Орбита',    speed: 82, stamina: 78, wear: 35, temper: 'sprint_start', temperLabel: 'резвый круг',    osyaPitch: 'Любимец Скарлетт', color: '#ec4899' },
  { id: 'zvezda',   lane: 8, name: 'Звезда',    speed: 75, stamina: 84, wear: 30, temper: 'steady',       temperLabel: 'без срывов',     osyaPitch: 'Для скромных ставок', color: '#14b8a6' },
];

export type RaceBetKind = 'win' | 'place' | 'exacta' | 'buran_upset';

export interface RaceSabotage {
  /** Пульт Оси замедляет или разгоняет выбранного рысака */
  remoteTargetId?: string;
  remoteMode?: 'boost' | 'slow';
  /** Подкрученный подшипник в стойле ночью (Ремонт 40) */
  sabotagedBearingId?: string;
  /** «Смазка» Ладыги (+скорость, 10% шанс взрыва на финише!) */
  lubeTargetId?: string;
  /** Свой собранный рысак банды заменяет 6-ю дорожку */
  customRacer?: { name: string; speed: number; stamina: number };
}

export interface RaceEntryOdds {
  id: string;
  name: string;
  lane: number;
  color: string;
  /** Коэффициент победы (с 10% маржой букмекера) */
  winOdds: number;
  placeOdds: number;
  osyaPitch: string;
  /** Открывается при осмотре в стойле (Ремонт 30) */
  inspectedWear?: number;
}

export interface RaceSimulation {
  seed: number;
  racers: { id: string; name: string; lane: number; color: string; finishTime: number; exploded?: boolean; events: string[] }[];
  order: string[]; // id рысаков с 1-го по 6-е место
  /** Позиции 0..100 на 10 контрольных отсечках (для плавной 30-секундной анимации на клиенте) */
  curves: Record<string, number[]>;
  commentary: string[];
}

/** Расчёт коэффициентов с 10% маржой букмекера и учётом пула ставок */
export function calcRaceOdds(
  lineup: readonly RacerDef[],
  betPool: Record<string, number> = {},
  isZ05FixedRun = false,
): RaceEntryOdds[] {
  const scores = lineup.map(r => {
    const raw = Math.max(10, r.speed * 0.6 + r.stamina * 0.4 - r.wear * 0.35);
    const poolBoost = (betPool[r.id] ?? 0) * 0.02;
    return { r, power: raw + poolBoost };
  });
  const totalPower = scores.reduce((s, x) => s + x.power, 0);
  return scores.map(({ r, power }) => {
    const prob = power / totalPower;
    // Маржа букмекера 10%: умножаем вероятностный коэффициент на 0.90
    let winOdds = Math.max(1.4, Math.min(30, Math.round((0.9 / Math.max(0.03, prob)) * 10) / 10));
    if (isZ05FixedRun && r.id === 'buran') winOdds = Math.max(12, Math.min(30, 30 - Math.floor((betPool.buran ?? 0) / 80)));
    const placeOdds = Math.max(1.2, Math.round((winOdds * 0.42) * 10) / 10);
    return { id: r.id, name: r.name, lane: r.lane, color: r.color, winOdds, placeOdds, osyaPitch: r.osyaPitch };
  });
}

export function simulateRace(
  lineup: readonly RacerDef[],
  seed: number,
  sabotage: RaceSabotage = {},
): RaceSimulation {
  const rng = createRng(seed);
  const runners = lineup.map(r => {
    if (sabotage.customRacer && r.lane === 6) {
      return {
        ...r,
        id: 'band_racer',
        name: sabotage.customRacer.name,
        speed: sabotage.customRacer.speed,
        stamina: sabotage.customRacer.stamina,
        wear: 8,
        color: '#facc15',
      };
    }
    return { ...r };
  });

  const curves: Record<string, number[]> = {};
  const commentary: string[] = ['Звучит гонг Электроипподрома! Механические рысаки срываются со старта!'];
  const results: RaceSimulation['racers'] = [];

  for (const r of runners) {
    let effSpeed = r.speed - r.wear * 0.25;
    let effStamina = r.stamina;
    const events: string[] = [];
    let exploded = false;

    if (sabotage.sabotagedBearingId === r.id) {
      effSpeed -= 24;
      events.push('На 3-м круге заклинил подшипник — рысак хромает!');
    }
    if (sabotage.remoteTargetId === r.id) {
      effSpeed += sabotage.remoteMode === 'boost' ? 60 : -22;
      events.push(sabotage.remoteMode === 'boost' ? 'Робот-жокей выжал форсаж!' : 'Жокей «перепутал» сигнал управления.');
    }
    if (sabotage.lubeTargetId === r.id) {
      effSpeed += 26;
      if (rng.next() < 0.10) {
        exploded = true;
        events.push('Смазка Ладыги воспламенилась на финишной прямой! ВЗРЫВ КОТЛА!');
      } else {
        events.push('Дымит «смазкой» Ладыги — несёт как ракета!');
      }
    }

    const pts: number[] = [0];
    let pos = 0;
    for (let step = 1; step <= 10; step++) {
      let stepGain = (effSpeed * 0.085 + effStamina * 0.025) * (0.82 + rng.next() * 0.36);
      if (r.temper === 'sprint_start' && step <= 3) stepGain *= 1.18;
      if (r.temper === 'steady' && step >= 7) stepGain *= 1.1;
      if (step === 6 && rng.next() < 0.14) {
        stepGain *= 0.65;
        events.push(`${r.name} споткнулся на вираже!`);
      }
      if (exploded && step >= 9) stepGain = 0;
      pos += stepGain;
      pts.push(Math.round(pos * 10) / 10);
    }

    const finalPos = exploded ? 0 : pts[pts.length - 1];
    // Переводим итоговый прогресс в условное время финиша ~26..34 сек (меньше — быстрее)
    const finishTime = exploded ? 99.9 : Math.round((36 - Math.min(12, finalPos / 11)) * 100) / 100;
    curves[r.id] = pts;
    results.push({ id: r.id, name: r.name, lane: r.lane, color: r.color, finishTime, exploded, events });
    if (events.length) commentary.push(`${r.name}: ${events[0]}`);
  }

  results.sort((a, b) => a.finishTime - b.finishTime);
  const order = results.map(r => r.id);
  const winner = results[0];
  commentary.push(`ФИНИШ! Побеждает ${winner.name} (${winner.finishTime} с)!`);

  // Нормализуем кривые к 0..100 по победителю
  const maxPos = Math.max(1, ...Object.values(curves).map(c => c[c.length - 1]));
  for (const id of Object.keys(curves)) {
    curves[id] = curves[id].map(v => Math.min(100, Math.round((v / maxPos) * 1000) / 10));
  }

  return { seed, racers: results, order, curves, commentary };
}

export function settleRaceBet(
  bet: { kind: RaceBetKind; amount: number; targetId: string; target2Id?: string },
  sim: RaceSimulation,
  odds: readonly RaceEntryOdds[],
): { won: boolean; payout: number; note: string } {
  const first = sim.order[0];
  const top3 = sim.order.slice(0, 3);
  const o1 = odds.find(o => o.id === bet.targetId)?.winOdds ?? 2;
  const p1 = odds.find(o => o.id === bet.targetId)?.placeOdds ?? 1.4;

  if (bet.kind === 'win') {
    const won = first === bet.targetId;
    const payout = won ? Math.round(bet.amount * o1) : 0;
    return { won, payout, note: won ? `Победа! Коэффициент ${o1}:1 → ${payout} жетонов.` : 'Рысак не пришёл первым.' };
  }
  if (bet.kind === 'place') {
    const won = top3.includes(bet.targetId);
    const payout = won ? Math.round(bet.amount * p1) : 0;
    return { won, payout, note: won ? `В тройке! Коэффициент ${p1}:1 → ${payout} жетонов.` : 'Рысак вне призовой тройки.' };
  }
  if (bet.kind === 'exacta') {
    const won = first === bet.targetId && sim.order[1] === bet.target2Id;
    const o2 = odds.find(o => o.id === bet.target2Id)?.winOdds ?? 2;
    const mult = Math.min(60, Math.round(o1 * o2 * 0.7 * 10) / 10);
    const payout = won ? Math.round(bet.amount * mult) : 0;
    return { won, payout, note: won ? `ЭКСПРЕСС ЗАШЁЛ (${mult}:1)! Выплата ${payout} жетонов!` : 'Порядок первых двух не совпал.' };
  }
  // buran_upset — против всех на «Бурана»
  const won = first === 'buran';
  const bo = odds.find(o => o.id === 'buran')?.winOdds ?? 15;
  const payout = won ? Math.round(bet.amount * bo) : 0;
  return { won, payout, note: won ? `СЕНСАЦИЯ! «БУРАН» ПРИШЁЛ ПЕРВЫМ (${bo}:1) → ${payout} жетонов!` : '«Буран» снова отстал.' };
}

// ——— 7. «СПОРТЛОТО-2077» (6 из 49, 2 жетона билет) ———

export const SPORTLOTO_PRICE = 2;
export const SPORTLOTO_PAYOUTS: Record<number, number> = { 3: 10, 4: 200, 5: 2000, 6: 50000 };

export function playSportloto(
  picked: readonly number[],
  seed: number,
  riggedMatchCount?: number,
): { seed: number; drawn: number[]; matches: number; payout: number } {
  const rng = createRng(seed);
  const clean = [...new Set(picked.map(n => Math.max(1, Math.min(49, Math.floor(n)))))].slice(0, 6);
  while (clean.length < 6) {
    const n = rng.int(1, 49);
    if (!clean.includes(n)) clean.push(n);
  }
  const pool = Array.from({ length: 49 }, (_, i) => i + 1);
  let drawn = rng.shuffle(pool).slice(0, 6).sort((a, b) => a - b);

  // Подстава Директора в Z12 («счастливый билет» ради притока караванов)
  if (riggedMatchCount && riggedMatchCount >= 3 && riggedMatchCount <= 5) {
    const matched = clean.slice(0, riggedMatchCount);
    const rest = rng.shuffle(pool.filter(n => !clean.includes(n))).slice(0, 6 - riggedMatchCount);
    drawn = [...matched, ...rest].sort((a, b) => a - b);
  }

  const matches = clean.filter(n => drawn.includes(n)).length;
  return { seed, drawn, matches, payout: SPORTLOTO_PAYOUTS[matches] ?? 0 };
}
