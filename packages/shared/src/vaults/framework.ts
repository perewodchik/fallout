// Каркас убежищ «Купол-Строя» (В0): палитры перекраски кит-набора, универсальные контейнеры с хозяином и тайником по ВОС
// (переиспользуется для П14 M6.5), терминалы с записями и паролями, сейфы «код или Взлом», ключ-карты, входы на поверхности,
// флаги мира v156_* / v174_* / v189_* / v163_* и сетевой протокол MsgVaults. Убежище 67 не затрагивается.
import type { Box } from '../world.ts';
import type { Inv } from '../items.ts';
import type { FlagValue } from '../legends/flags.ts';

export type VaultId = '156' | '174' | '189' | '163';
export const VAULT_IDS: readonly VaultId[] = ['156', '174', '189', '163'] as const;

// ——— Палитры перекраски кит-набора убежищ и варианты маскота «Атомчик» ———
export interface VaultTheme {
  id: VaultId;
  code: string;
  title: string;
  subtitle: string;
  /** Основные цвета модульного кит-набора (перекраска стен, панелей, отделки) */
  primary: string;
  secondary: string;
  accent: string;
  wall: string;
  floor: string;
  trim: string;
  light: string;
  glow: string;
  crtColor: string;
  /** Маскот «Атомчик» в образе этого убежища */
  mascot: {
    outfit: string;
    prop: string;
    slogan: string;
  };
  /** Дополнительная палитра сна «слайд-плёнка» (для Убежища 163) */
  dream?: {
    sky: string;
    sun: string;
    pastelWall: string;
    pastelTrim: string;
    cssFilter: string;
    vignette: string;
  };
}

export const VAULT_THEMES: Record<VaultId, VaultTheme> = {
  '156': {
    id: '156',
    code: 'УБЕЖИЩЕ 156',
    title: 'Тихий Эфир',
    subtitle: 'Управление правдой · бирюзово-тёплая радиорубка',
    primary: '#1f5a66',
    secondary: '#153a44',
    accent: '#e88234',
    wall: '#2a5661',
    floor: '#2b3236',
    trim: '#df8c3c',
    light: '#ffd7a3',
    glow: '#ff9642',
    crtColor: '#f5b056',
    mascot: {
      outfit: 'сине-бирюзовый комбинезон и большие студийные наушники',
      prop: 'ретро-микрофон на стойке',
      slogan: 'Атомчик слушает за тебя!',
    },
  },
  '174': {
    id: '174',
    code: 'УБЕЖИЩЕ 174',
    title: 'Долгий Счёт',
    subtitle: 'Контрольная группа · холодно-серая сталь и красные лампы счётчика',
    primary: '#5e6b66',
    secondary: '#3c4543',
    accent: '#d93a32',
    wall: '#7b8782',
    floor: '#464d4b',
    trim: '#9fb0a8',
    light: '#d8ebe6',
    glow: '#ff3b30',
    crtColor: '#7be0c3',
    mascot: {
      outfit: 'стерильный серо-зелёный комбинезон, марлевая маска и резиновые перчатки',
      prop: 'табличка обратного отсчёта',
      slogan: 'Чистота — залог Счёта!',
    },
  },
  '189': {
    id: '189',
    code: 'УБЕЖИЩЕ 189',
    title: 'Чёт-Нечет',
    subtitle: 'Равенство через случай · золотисто-изумрудное казино',
    primary: '#175442',
    secondary: '#4a1c24',
    accent: '#e2b546',
    wall: '#1d4f40',
    floor: '#2a181c',
    trim: '#d9ab3f',
    light: '#ffe39c',
    glow: '#2de09c',
    crtColor: '#f0c859',
    mascot: {
      outfit: 'зелёный козырёк крупье и жилет с мастями',
      prop: 'веер игральных карт и пара костей',
      slogan: 'Случай — справедлив!',
    },
  },
  '163': {
    id: '163',
    code: 'УБЕЖИЩЕ 163',
    title: 'Сладкий Сон',
    subtitle: 'Симуляция лагеря «Утро» · тёмные руины и пастельная слайд-плёнка',
    primary: '#43464b',
    secondary: '#26292e',
    accent: '#c94c42',
    wall: '#59554e',
    floor: '#2d2f33',
    trim: '#b89f82',
    light: '#9ec4d6',
    glow: '#62c8e8',
    crtColor: '#7cd8f0',
    mascot: {
      outfit: 'белая панамка, пионерский галстук и шорты отдыхающего',
      prop: 'медный горн подъёма',
      slogan: 'Ваш отдых — наша забота!',
    },
    dream: {
      sky: '#88c9f2',
      sun: '#fff1b8',
      pastelWall: '#f0e2c6',
      pastelTrim: '#d95b4c',
      cssFilter: 'saturate(1.32) contrast(1.04) sepia(0.14) brightness(1.06)',
      vignette: 'radial-gradient(ellipse at center, rgba(255,244,214,0.03) 52%, rgba(92,58,30,0.34) 100%)',
    },
  },
};

export const getVaultTheme = (id: VaultId): VaultTheme => VAULT_THEMES[id];

// ——— Уровни ключ-карт убежищ ———
export type VaultAccessLevel = 'resident' | 'tech' | 'overseer' | 'curator';
export const ACCESS_ORDER: readonly VaultAccessLevel[] = ['resident', 'tech', 'overseer', 'curator'] as const;
export const ACCESS_LABELS: Record<VaultAccessLevel, string> = {
  resident: 'Жилой допуск',
  tech: 'Технический допуск',
  overseer: 'Допуск смотрителя',
  curator: 'Допуск куратора «Купол-Строй»',
};

export interface VaultKeycard {
  id: string;
  vault: VaultId;
  level: VaultAccessLevel;
  name: string;
  unlocks: string[];
  foundAt: string;
}

export function accessRank(level: VaultAccessLevel): number {
  return ACCESS_ORDER.indexOf(level);
}

export function hasKeycardAccess(inv: Inv, vault: VaultId, req: VaultAccessLevel, cards: readonly VaultKeycard[]): boolean {
  const need = accessRank(req);
  for (const c of cards) {
    if (c.vault !== vault) continue;
    if ((inv[c.id] ?? 0) > 0 && accessRank(c.level) >= need) return true;
  }
  return false;
}

// ——— Универсальные контейнеры (переиспользуемо для П14 M6.5) ———
export type VaultContainerKind =
  | 'chest'
  | 'wardrobe'
  | 'fridge'
  | 'desk'
  | 'nightstand'
  | 'safe'
  | 'stash'
  | 'locker'
  | 'crate';

export interface VaultLootRoll {
  item: string;
  chance: number;
  count: [number, number];
}

export interface VaultContainer {
  id: string;
  vault: VaultId;
  room: string;
  kind: VaultContainerKind;
  name: string;
  x: number;
  z: number;
  /** Хозяин вещи: в населённых убежищах кража на глазах вызывает тревогу/штраф; undefined — бесхозное */
  owner?: string;
  /** Замок по навыку (Взлом / Наука) */
  lock?: { skill: 'Взлом' | 'Наука'; req: number };
  /** Открывается конкретным ключом из инвентаря */
  key?: string;
  /** Открывается ключ-картой указанного уровня доступа */
  keycard?: VaultAccessLevel;
  /** Тайник (kind === 'stash'): скрыт, пока Восприятие < perReq (если не поднят hintFlag) */
  perReq?: number;
  hintFlag?: string;
  /** Л-содержимое: лежит всегда */
  fixed: Inv;
  /** Уникальные лор-предметы (★) */
  loreItems?: string[];
  /** Имя таблицы С-лута (случайные предметы) */
  randomTable?: string;
  /** Доступен только при наличии флага */
  needsFlag?: string;
  /** Вскрытие до указанного флага считается тяжким нарушением (например, склад НЗ 174 до Дня Счёта) */
  crimeBeforeFlag?: string;
}

export function canSeeStash(
  c: Pick<VaultContainer, 'kind' | 'perReq' | 'hintFlag'>,
  perception: number,
  flags: VaultFlags | Record<string, FlagValue | undefined>,
): boolean {
  if (c.kind !== 'stash' || !c.perReq) return true;
  if (c.hintFlag && Boolean((flags as Record<string, FlagValue | undefined>)[c.hintFlag])) return true;
  return perception >= c.perReq;
}

// ——— Терминалы убежищ (запись <= 6 строк, Наука N или пароль из мира) ———
export interface VaultTerminalEntry {
  id: string;
  title: string;
  /** Строго <= 6 строк на запись (правило «никаких экранов текста») */
  lines: string[];
  unlockFlag?: string;
  revealCode?: string;
  revealPassword?: string;
}

export type VaultTerminalActionKind =
  | 'open_door'
  | 'open_safe'
  | 'toggle_light'
  | 'disable_turrets'
  | 'play_tape'
  | 'set_flag'
  | 'broadcast'
  | 'service';

export interface VaultTerminalAction {
  id: string;
  label: string;
  kind: VaultTerminalActionKind;
  target: string;
  reqFlag?: string;
  doneFlag?: string;
  note?: string;
}

export interface VaultTerminal {
  id: string;
  vault: VaultId;
  room: string;
  name: string;
  x: number;
  z: number;
  scienceReq: number;
  /** Пароль, который можно найти в записке/дневнике и ввести без навыка Наука */
  password: string;
  passwordHint: string;
  /** Необязательный предмет-ключ, снижающий порог Науки (напр., ключ обслуживания Фрола) */
  keyBonus?: { itemId: string; reducedReq: number };
  entries: VaultTerminalEntry[];
  actions: VaultTerminalAction[];
}

export function normalizeCode(s: string): string {
  return s.trim().toUpperCase().replace(/\s+/g, '');
}

export function verifyTerminalPassword(term: Pick<VaultTerminal, 'password'>, input: string): boolean {
  return normalizeCode(input) === normalizeCode(term.password);
}

export function effectiveScienceReq(term: Pick<VaultTerminal, 'scienceReq' | 'keyBonus'>, inv: Inv): number {
  if (term.keyBonus && (inv[term.keyBonus.itemId] ?? 0) > 0) return term.keyBonus.reducedReq;
  return term.scienceReq;
}

// ——— Сейфы убежищ (всегда «Взлом N» ИЛИ ввод кода из мира) ———
export interface VaultSafe {
  id: string;
  vault: VaultId;
  room: string;
  name: string;
  x: number;
  z: number;
  lockpickReq: number;
  code: string;
  codeSource: string;
  /** Если задано 'yesterday_ticket', код берётся из v189_yesterday_code */
  dynamicCode?: 'yesterday_ticket';
  owner?: string;
  fixed: Inv;
  loreItems?: string[];
  randomTable?: string;
  unlockFlag?: string;
}

export function verifySafeCode(safe: Pick<VaultSafe, 'code' | 'dynamicCode'>, input: string, dynamicTicket?: string): boolean {
  const expected = safe.dynamicCode === 'yesterday_ticket' && dynamicTicket ? dynamicTicket : safe.code;
  return normalizeCode(input) === normalizeCode(expected);
}

// ——— Входы убежищ на поверхности долины ———
export type VaultSurfaceKind = 'hill_bunker' | 'cliff_counter' | 'metro_pavilion' | 'camp_dome';

export interface VaultEntrance {
  vault: VaultId;
  title: string;
  subtitle: string;
  x: number;
  z: number;
  yaw: number;
  radius: number;
  minLevel: number;
  maxLevel: number;
  accessNote: string;
  surfaceKind: VaultSurfaceKind;
  altEntrance?: {
    id: string;
    name: string;
    x: number;
    z: number;
    perReq?: number;
    hintFlag?: string;
    keycard?: string;
  };
  /** Прямоугольники столкновений поверхностной постройки */
  boxes: Box[];
}

// ——— Флаги мира для всех 4 убежищ (совместимо с WorldFlags / world.json) ———
export type V156DoorOutcome = 'closed' | 'open' | 'ksenia' | 'secret';
export type V174DoorState = 'closed' | 'open' | 'relocked';
export type V174HodokState = 'missing' | 'escorted' | 'exiled' | 'returned' | 'base' | 'ford_with_varya';
export type V174DeckDOutcome = 'hidden' | 'truth' | 'silent' | 'blackmail';
export type V189AutomatState = 'rigged_spades' | 'fair' | 'fair_quiet' | 'rigged_band' | 'stolen';
export type V189CroupierOutcome = 'none' | 'fair' | 'clubs' | 'bribe';
export type V163Outcome = 'none' | 'freed' | 'jailed' | 'executed' | 'tortured' | 'collapsed';
export type V163ProfessorState = 'active' | 'jailed' | 'dead' | 'triumphant';

export interface VaultFlags {
  // Убежище 156 «Тихий Эфир»
  v156_found?: boolean;
  v156_news?: boolean;
  v156_portraits?: boolean;
  v156_door?: V156DoorOutcome;
  v156_bullies?: boolean;
  v156_coffee?: boolean;
  v156_soil?: boolean;
  v156_archive_unlocked?: boolean;
  v156_mitrich_hint?: boolean;

  // Убежище 174 «Долгий Счёт»
  v174_door?: V174DoorState;
  v174_hodok?: V174HodokState;
  v174_open?: boolean;
  v174_quarantine?: boolean;
  v174_filter_fixed?: boolean;
  v174_deck_d?: V174DeckDOutcome;
  v174_mail?: boolean;
  v174_days_left?: number;

  // Убежище 189 «Чёт-Нечет»
  v189_automat?: V189AutomatState;
  v189_syndicate?: boolean;
  v189_croupier?: V189CroupierOutcome;
  v189_concrete?: boolean;
  v189_yesterday_code?: string;
  v189_weapons_checked?: boolean;
  v189_evidence_count?: number;

  // Убежище 163 «Сладкий Сон»
  v163_outcome?: V163Outcome;
  v163_professor?: V163ProfessorState;
  v163_arrival?: boolean;
  v163_shift_num?: number;
  v163_shift_code_heard?: boolean;
  v163_stress?: 0 | 1 | 2 | 3;
  v163_badges?: number;
  v163_perk_xp_pct?: number;
  v163_glitch?: boolean;
  v163_p1?: 'none' | 'done' | 'refused';
  v163_p2?: 'none' | 'done' | 'refused' | 'forgiven';
  v163_p3?: 'none' | 'cruel' | 'gentle' | 'saved' | 'refused';
  v163_p4?: 'none' | 'done' | 'saved' | 'refused';
  v163_p5?: 'none' | 'done' | 'refused';

  // Произвольные дочерние флаги убежищ (v163_imp_1..12, v163_fire_*, открытые двери и т.д.)
  [key: `v156_${string}`]: FlagValue | undefined;
  [key: `v174_${string}`]: FlagValue | undefined;
  [key: `v189_${string}`]: FlagValue | undefined;
  [key: `v163_${string}`]: FlagValue | undefined;
}

// ——— Сетевой протокол MsgVaults (сервер → клиент) и VaultClientCmd (клиент → сервер) ———
export type VaultPanelKind =
  | 'vault_hub'
  | 'terminal'
  | 'safe'
  | 'airlock174'
  | 'automat189'
  | 'races189'
  | 'dream163';

export type SuitId = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export interface VaultQuestState {
  id: string;
  vault: VaultId;
  stage: number;
  status: 'locked' | 'available' | 'active' | 'done';
  outcome?: string;
}

export interface Vault174StateView {
  daysLeft: number;
  cabins: [string | null, string | null];
  cabinNames: [string | null, string | null];
  washProgress: Record<string, number>;
  filterValveHolder: string | null;
  filterBlocksDone: number;
  filterBlocksTotal: number;
  airlockCleared: boolean;
}

export interface Vault189RaceRunnerView {
  id: number;
  name: string;
  suit: SuitId;
  form: string;
  odds: number;
  boosted: boolean;
  scared: boolean;
}

export interface Vault189StateView {
  weights: Record<SuitId, number>;
  weightsKnown: boolean;
  yesterdayCode: string;
  lastDraw: { suit: SuitId; winner: string; decree: string; day: number } | null;
  croupierDisputesDone: number;
  races: {
    runners: Vault189RaceRunnerView[];
    bets: Record<string, { runnerId: number; chips: number }>;
    lastWinner: { runnerId: number; name: string; payout: number } | null;
    bannedIds: string[];
  };
  syndicateVotes: Record<string, boolean>;
}

export interface Vault163DreamView {
  inDream: boolean;
  layer: 'real' | 'dream';
  capsule: number | null;
  bodyHpPct: number;
  dreamClockMin: number;
  scheduleSlot: string;
  scheduleWhere: string;
  shiftNum: number;
  stress: 0 | 1 | 2 | 3;
  physics: { grav: number; jump: number; speed: number };
  dutyNpcId: string;
  dutyNpcName: string;
  dreamers: { id: string; name: string; capsule: number; bodyHpPct: number }[];
  dreamPockets: string[];
  helpedGuests: number[];
  fireItems: string[];
  isolatedStaff: string[];
  glitchActive: boolean;
  glitchNodes: [boolean, boolean, boolean];
  micFeed: { who: string; text: string; at: number }[];
  wallboardFeed: { who: string; text: string; at: number }[];
  collapseVotes: Record<string, boolean>;
  p5Votes: Record<string, boolean>;
}

export interface MsgVaults {
  flags: VaultFlags;
  activePanel: { kind: VaultPanelKind; vault: VaultId; targetId?: string } | null;
  unlockedTerminals: string[];
  unlockedSafes: string[];
  lootedContainers: string[];
  quests: Record<string, VaultQuestState>;
  v156: {
    liveRadio: boolean;
    restoredPortraits: string[];
    councilVotes: Record<string, V156DoorOutcome>;
  };
  v174: Vault174StateView;
  v189: Vault189StateView;
  v163: Vault163DreamView;
  note?: string;
}

export type VaultClientCmd =
  | { do: 'open_hub'; vault: VaultId }
  | { do: 'close_panel' }
  | { do: 'open_terminal'; id: string }
  | { do: 'terminal_password'; id: string; password: string }
  | { do: 'terminal_hack'; id: string }
  | { do: 'terminal_action'; id: string; actionId: string }
  | { do: 'open_safe'; id: string }
  | { do: 'safe_code'; id: string; code: string }
  | { do: 'safe_pick'; id: string }
  | { do: 'loot_container'; id: string }
  | { do: 'quest_start'; questId: string }
  | { do: 'quest_advance'; questId: string; choice?: string }
  // 156
  | { do: 'v156_switch_radio' }
  | { do: 'v156_restore_portrait'; scout: 'lapina' | 'vetrov' | 'garanin' }
  | { do: 'v156_council'; outcome: Exclude<V156DoorOutcome, 'closed'> }
  // 174
  | { do: 'open_airlock174' }
  | { do: 'v174_airlock_enter'; cabin: 0 | 1 }
  | { do: 'v174_airlock_leave' }
  | { do: 'v174_airlock_wash' }
  | { do: 'v174_filter_valve'; hold: boolean }
  | { do: 'v174_filter_block' }
  | { do: 'v174_day_of_count'; approach: 'calm' | 'airlock' | 'scare' }
  | { do: 'v174_deck_d'; outcome: Exclude<V174DeckDOutcome, 'hidden'> }
  // 189
  | { do: 'open_automat189' }
  | { do: 'v189_pull_automat' }
  | { do: 'v189_automat_choice'; outcome: 'fair' | 'fair_quiet' | 'rigged_band' | 'stolen' }
  | { do: 'v189_croupier_dispute'; dispute: 1 | 2 | 3; mode: 'fair' | 'clubs' | 'bribe' }
  | { do: 'open_races189' }
  | { do: 'v189_race_bet'; runnerId: number; chips: number }
  | { do: 'v189_race_sabotage'; runnerId: number; kind: 'feed' | 'scare' }
  | { do: 'v189_race_run' }
  // 163
  | { do: 'open_dream163' }
  | { do: 'v163_enter_dream'; capsule?: number }
  | { do: 'v163_exit_dream'; reason?: 'edge' | 'sleep' | 'manual' }
  | { do: 'v163_guest_help'; guestNum: number }
  | { do: 'v163_fire_item'; itemId: 'banner' | 'bugle' | 'wood' | 'matches' | 'song' }
  | { do: 'v163_task_choice'; task: 1 | 2 | 3 | 4 | 5; mode: 'do' | 'refuse' | 'save' | 'forgive' }
  | { do: 'v163_isolate_staff'; staffId: 'ada' | 'klava' | 'stepan' | 'palych' }
  | { do: 'v163_trigger_glitch' }
  | { do: 'v163_glitch_node'; node: 0 | 1 | 2 }
  | { do: 'v163_mic_say'; text: string }
  | { do: 'v163_wallboard_write'; text: string }
  | { do: 'v163_ending'; ending: Exclude<V163Outcome, 'none'> };
