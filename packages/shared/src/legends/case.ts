// Механика 6 (M6.5): «Расследование и суд» — переиспользуемый модуль (L03 «Суд в воронке», заказы с доски).
// Улики (facts[]), показания свидетелей (witnesses[]), противоречия (contradicts[]), шкала доверия присяжных,
// роли дуэта (защита / обвинение / наблюдатель) и расчёт исходов суда.
// Документы: docs/missions/l03-trial-in-the-crater.md, docs/systems/legends-mechanics.md#6-расследование-и-суд
import { S } from '../stages.ts';
import type { Interactable } from '../mission.ts';
import type { Box } from '../world.ts';

export type CaseRole = 'defense' | 'prosecution' | 'observer';

export type CasePhase = 'idle' | 'roles' | 'investigate' | 'trial' | 'verdict' | 'done';

export type CaseOutcome =
  | 'truth'               // Полная правда (Пыль + Кирилл); шериф снимает звезду
  | 'truth_order'         // Полная правда + Красноречие 60: Кирилл отправляется в Орден вместо петли
  | 'innocent_hanged'     // Повесили невиновного (Нестора); через день Ёлка приносит кирку из мастерской Пыля
  | 'acquitted_unsolved'  // Защита спасла Нестора «за недостатком улик», настоящий убийца на свободе
  | 'deal';               // Сделка / взятка Пыля (потеряна улика) или сговор сторон

export interface CaseFact {
  id: string;
  title: string;
  desc: string;
  /** Координаты улики на карте */
  x: number;
  z: number;
  /** Дополнительное наблюдение при высоком навыке (Медицина / Наука / Ремонт) */
  skillBonus?: {
    skill: string;
    req: number;
    extraText: string;
  };
}

export interface WitnessStatement {
  id: string;
  text: string;
  /** Что свидетель признаёт, когда его ловят на противоречии */
  brokenText?: string;
  /** Свидетельское показание ключевое для раскрытия полной правды */
  isKey?: boolean;
}

export interface CaseWitness {
  id: string;
  name: string;
  /** ID жителя в мире (если совпадает с IZDELIE_DWELLERS / DWELLERS) */
  npcId?: string;
  roleLabel: string;
  statements: WitnessStatement[];
  /** Предложение взятки под давлением (например, Пыль предлагает 300 крышек за «потерю» улики) */
  bribe?: {
    caps: number;
    factId: string;
    text: string;
  };
}

export interface CaseContradiction {
  factId: string;
  statementId: string;
  whoBreaks: string;
  /** Чьей линии помогает противоречие */
  sideBonus: 'defense' | 'prosecution' | 'truth';
  /** Сдвиг присяжных (> 0 — в пользу Нестора/правды, < 0 — против Нестора) */
  juryDelta: number;
  /** Вклад в раскрытие полной правды (0..2) */
  truthPoints: number;
  /** Реплика в зале суда при предъявлении */
  revealLine: string;
}

export interface CaseDef {
  id: string;
  title: string;
  defendant: string;
  victim: string;
  judge: string;
  place: string;
  /** Координаты судебной трибуны */
  tribunePos: [number, number];
  /** Время на осмотр места до того, как жители «затопчут» улики (сек) */
  inspectSeconds: number;
  /** Максимум делений на шкале доверия присяжных */
  maxJuryTrust: number;
  /** Порог очков правды для выхода на полного виновника */
  truthThreshold: number;
  /** Требуемое Красноречие для убеждения судьи на мягкий исход */
  persuadeSkillReq: number;
  facts: CaseFact[];
  witnesses: CaseWitness[];
  contradicts: CaseContradiction[];
  rewards: {
    baseXp: number;
    winnerXp: number;
    perkId: string;
    perkName: string;
  };
}

export interface CaseState {
  caseId: string;
  phase: CasePhase;
  /** playerId → выбранная роль */
  roles: Record<string, CaseRole>;
  /** Если игроки соло или оба на одной стороне — вторую ведёт NPC (Варвара) */
  npcSide: 'defense' | 'prosecution' | null;
  /** Найденные улики (id) */
  foundFacts: string[];
  /** Открытые по навыкам доп. наблюдения: factId → extraText */
  factExtras: Record<string, string>;
  /** Улики, «потерянные» по сделке/взятке */
  lostFacts: string[];
  /** Помеченные игроками пары [factId, statementId] */
  markedPairs: [string, string][];
  /** Сломанные на суде утверждения (statementId) */
  brokenStatements: string[];
  /** Индекс текущего свидетеля и утверждения на суде */
  witnessIdx: number;
  statementIdx: number;
  /** Доверие присяжных к защите и обвинению (0..5) */
  defenseTrust: number;
  prosecutionTrust: number;
  /** Настроение 8 присяжных (−5..+5; < 0 — виновен Нестор, > 0 — невиновен / виновен Пыль) */
  juryLean: number;
  /** Накопленные очки правды */
  truthScore: number;
  /** Взята ли взятка Пыля */
  bribeTaken: boolean;
  bribeBy?: string;
  /** Голоса игроков-наблюдателей (3–4 игрока в банде; каждый весит как 3 присяжных) */
  observerVotes: Record<string, 'guilty' | 'innocent' | 'truth'>;
  /** Оставшееся время осмотра места (сек) */
  inspectTimeLeft: number;
  /** Затоптаны ли оставшиеся ненайденные улики */
  trampled: boolean;
  /** Итог суда */
  outcome: CaseOutcome | null;
  /** Протокол заседания (последние реплики) */
  log: string[];
}

export interface CaseVerdictResult {
  outcome: CaseOutcome;
  guiltyVotes: number;
  innocentVotes: number;
  truthVotes: number;
  winnerSide: 'defense' | 'prosecution' | 'both';
  summary: string;
}

export interface MsgCourt {
  open: boolean;
  def: {
    id: string;
    title: string;
    defendant: string;
    victim: string;
    judge: string;
    place: string;
    maxJuryTrust: number;
    truthThreshold: number;
    persuadeSkillReq: number;
  };
  state: CaseState;
  myRole: CaseRole | null;
  players: { id: string; name: string; role: CaseRole | null }[];
  currentWitness: CaseWitness | null;
  facts: CaseFact[];
  witnesses: CaseWitness[];
  canBribe: boolean;
  canOrderPersuade: boolean;
}

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];

/** Координаты судебной трибуны в Изделии (площадка у часовни и края чаши) */
export const COURT_TRIBUNE_POS: [number, number] = [737, -25.5];
/** Столкновения трибуны: кафедра судьи, два пюпитра и лавки присяжных (помост 0.24 м — на него шагают) */
export const COURT_PROPS: Box[] = [[0, 0.25, 1.35, 0.72, 1.34], [-2.2, 1.6, 0.9, 0.65, 1.16], [2.2, 1.6, 0.9, 0.65, 1.16], [-1.2, 3.2, 2, 0.46, 0.46], [1.2, 3.2, 2, 0.46, 0.46]]
  .map(([dx, dz, w, d, h]): Box => ({ x: COURT_TRIBUNE_POS[0] + dx, z: COURT_TRIBUNE_POS[1] + dz, w, d, h, kind: 'prop' }));

/** Данные задания L03 «Суд в воронке» (Изделие) */
export const L03_CASE: CaseDef = {
  id: 'l03_crater_trial',
  title: 'L03 · СУД В ВОРОНКЕ',
  defendant: 'Сторож Нестор',
  victim: 'Старатель Гаврила',
  judge: 'Шериф Тимофей Лаптев',
  place: 'Часовня и чаша посёлка «Изделие»',
  tribunePos: COURT_TRIBUNE_POS,
  inspectSeconds: 300,
  maxJuryTrust: 5,
  truthThreshold: 3,
  persuadeSkillReq: 60,
  facts: [
    {
      id: 'fact_boot',
      title: 'След сапога с подковкой',
      desc: 'Чёткий отпечаток тяжёлого сапога со стальной подковкой в мокрой глине у тела. У всех Сторожей Тишины обувь тряпичная.',
      x: 746.5, z: -22.8,
      skillBonus: {
        skill: 'Ремонт',
        req: 25,
        extraText: 'Подковка прибита латунными шайбами — точно такими же Аристарх Пыль латает свою кольчугу и сапоги.',
      },
    },
    {
      id: 'fact_shell',
      title: 'Стреляная гильза 10 мм',
      desc: 'Тёплая латунная гильза 10 мм в грязи у края лужи. Сторож Нестор был безоружен; табельный 10 мм носит ополчение шерифа.',
      x: 752.8, z: -23.4,
      skillBonus: {
        skill: 'Наука',
        req: 25,
        extraText: 'Нагар свежий, угол выброса указывает на выстрел вертикально вверх — кто-то палил в воздух, чтобы сбежались люди.',
      },
    },
    {
      id: 'fact_bell',
      title: 'Колокольчик с сухим язычком',
      desc: 'Латунный колокольчик, с которым застали Нестора: снаружи залит кровью, но внутри и на язычке — ни капли.',
      x: 748.2, z: -12.6,
      skillBonus: {
        skill: 'Медицина',
        req: 30,
        extraText: 'Характер раны Гаврилы исключает удар тупым колокольчиком — проникающий удар нанесён острым инструментом, скорее всего киркой.',
      },
    },
    {
      id: 'fact_purse_pick',
      title: 'Пустой кошелёк и пропавшая кирка',
      desc: 'Кошелёк старателя Гаврилы вывернут наизнанку, а его рабочая кирка исчезла с места происшествия.',
      x: 744.4, z: -15.2,
      skillBonus: {
        skill: 'Медицина',
        req: 25,
        extraText: 'На костяшках Гаврилы ссадины — перед смертью он успел ударить нападавшего в лицо или по рукам.',
      },
    },
    {
      id: 'fact_scratches',
      title: 'Свежие пропилы на обшивке бомбы',
      desc: 'У нижнего стабилизатора «Изделия № 7» блестят свежие следы ножовки по металлу и мелкая титановая стружка.',
      x: 753.6, z: -14.8,
      skillBonus: {
        skill: 'Наука',
        req: 30,
        extraText: 'Срез ровный, сделан ювелирной пилкой этой ночью — точно такой же металл Пыль продаёт под видом «подлинных осколков».',
      },
    },
  ],
  witnesses: [
    {
      id: 'w_nestor',
      name: 'Сторож Нестор',
      roleLabel: 'Подсудимый · Сторож Тишины',
      statements: [
        {
          id: 'st_nestor_1',
          text: 'Я шёл на ночную вахту слушать колокольчики. Услышал выстрел, спустился в чашу — Гаврила уже лежал. Колокольчик валялся рядом, я поднял его.',
        },
        {
          id: 'st_nestor_2',
          text: 'Клянусь Тишиной, у меня даже оружия никогда не было! И обуви со следами подковок у Сторожей нет — мы ходим в обмотках.',
        },
      ],
    },
    {
      id: 'w_varvara',
      name: 'Варвара Кнут',
      npcId: 'varvara',
      roleLabel: 'Хозяйка бара «Последний звонок»',
      statements: [
        {
          id: 'st_varvara_1',
          text: 'Гаврила сидел у меня до полуночи. Хвастался, что поймает вора у бомбы и стрясёт с него «полмешка крышек». Ушёл со своей киркой.',
        },
        {
          id: 'st_varvara_2',
          text: 'А под утро я видела, как парень в ополченской куртке шмыгнул от воронки за часовню — слишком быстро, чтобы просто идти на пост.',
          brokenText: 'Ладно, скажу прямо, чтоб не врать под присягой: это был Кирилл, сын шерифа. Он и сам трясся, когда прятал пистолет 10 мм.',
          isKey: true,
        },
      ],
    },
    {
      id: 'w_yolka',
      name: 'Мастер Ёлка',
      npcId: 'yolka',
      roleLabel: 'Механик мастерской',
      statements: [
        {
          id: 'st_yolka_1',
          text: 'Ночью я слышала металлический визг со стороны чаши — будто кто-то пилил обшивку бомбы ножовкой. А потом крик и один выстрел.',
        },
        {
          id: 'st_yolka_2',
          text: 'Под утро Пыль заходил ко мне «поточить инструмент», но у него в сумке что-то тяжёлое звякнуло и капнуло на верстак.',
          brokenText: 'Погодите… если у Гаврилы пропала кирка, то это ОНА торчала у Пыля из мешка! На рукояти ещё буква «Г» выжжена!',
          isKey: true,
        },
      ],
    },
    {
      id: 'w_pyl',
      name: 'Аристарх Пыль',
      npcId: 'pyl',
      roleLabel: 'Торговец «Подлинники прошлого»',
      bribe: {
        caps: 300,
        factId: 'fact_scratches',
        text: 'Тише, друзья… Триста крышек прямо сейчас, если вы «потеряете» протокол о царапинах на обшивке. Никто не пострадает, кроме этого фанатика!',
      },
      statements: [
        {
          id: 'st_pyl_1',
          text: 'Я честный купец! Всю ночь спал в своей лавке и к проклятой бомбе за версту не подходил — я же не сумасшедший, чтобы пилить боеголовку!',
          brokenText: 'Ах, чёрт с вами! Ну пилил я край стабилизатора! Старатель Гаврила нагрянул, стал требовать долю… Сцепились, я вырвал его кирку и… это была самооборона!',
          isKey: true,
        },
        {
          id: 'st_pyl_2',
          text: 'Нестор его и прикончил! Сам видел, как он замахивался этим кровавым колокольчиком — весь перемазался!',
          brokenText: 'Ладно, не бил он колокольчиком! Нестор вообще прибежал уже после… когда всё кончилось!',
          isKey: true,
        },
      ],
    },
    {
      id: 'w_kirill',
      name: 'Кирилл',
      npcId: 'kirill',
      roleLabel: 'Сын шерифа · Ополченец',
      statements: [
        {
          id: 'st_kirill_1',
          text: 'Я стоял на дежурстве у южных ворот, к чаше даже не спускался и из пистолета не стрелял — проверяйте барабан… то есть магазин!',
          brokenText: 'Пап, прости… Я был в доле с Пылём — хотел скопить крышек на дорогу к Ордену. Когда Пыль ударил Гаврилу, я испугался, сунул колокольчик в грязь рядом с Нестором и выстрелил в воздух, чтобы сбежались люди…',
          isKey: true,
        },
        {
          id: 'st_kirill_2',
          text: 'У тела были только следы Нестора — больше никого у воронки не было, клянусь!',
          brokenText: '…Нет. В глине сапоги Пыля с его подковками. Я видел, как он убегал к мастерской.',
          isKey: true,
        },
      ],
    },
    {
      id: 'w_mirra',
      name: 'Сестра Мирра',
      npcId: 'mirra',
      roleLabel: 'Настоятельница Сторожей Тишины',
      statements: [
        {
          id: 'st_mirra_1',
          text: 'Нестор десять лет носит обмотки и ни разу не поднял руки на живого. Если посёлок повесит невиновного — Тишина от нас отвернётся.',
        },
      ],
    },
  ],
  contradicts: [
    {
      factId: 'fact_scratches',
      statementId: 'st_pyl_1',
      whoBreaks: 'w_pyl',
      sideBonus: 'truth',
      juryDelta: 2,
      truthPoints: 2,
      revealLine: 'Свежие пропилы на стабилизаторе и титановая стружка! Пыль пилил «Изделие № 7» этой ночью, а Гаврила застал его с поличным!',
    },
    {
      factId: 'fact_bell',
      statementId: 'st_pyl_2',
      whoBreaks: 'w_pyl',
      sideBonus: 'defense',
      juryDelta: 2,
      truthPoints: 1,
      revealLine: 'Язычок колокольчика сухой! Им никого не били — кровь снаружи от того, что колокольчик сунули в лужу, а рана нанесена острым инструментом!',
    },
    {
      factId: 'fact_shell',
      statementId: 'st_kirill_1',
      whoBreaks: 'w_kirill',
      sideBonus: 'truth',
      juryDelta: 2,
      truthPoints: 2,
      revealLine: 'Гильза 10 мм у края лужи! Нестор безоружен — стрелял ополченец в воздух, чтобы созвать толпу и подставить Сторожа!',
    },
    {
      factId: 'fact_boot',
      statementId: 'st_kirill_2',
      whoBreaks: 'w_kirill',
      sideBonus: 'defense',
      juryDelta: 1,
      truthPoints: 1,
      revealLine: 'В глине след сапога с подковкой! У Сторожей тряпичная обувь — у тела был кто-то в тяжёлых подбитых сапогах!',
    },
    {
      factId: 'fact_purse_pick',
      statementId: 'st_yolka_2',
      whoBreaks: 'w_yolka',
      sideBonus: 'truth',
      juryDelta: 2,
      truthPoints: 1,
      revealLine: 'У Гаврилы пропала кирка — именно её Пыль утром притащил в мастерскую Ёлки отмывать от крови!',
    },
    {
      factId: 'fact_shell',
      statementId: 'st_varvara_2',
      whoBreaks: 'w_varvara',
      sideBonus: 'truth',
      juryDelta: 1,
      truthPoints: 1,
      revealLine: 'Гильза 10 мм подтверждает слова Варвары: от воронки убегал человек с табельным пистолетом ополчения — Кирилл!',
    },
  ],
  rewards: {
    baseXp: 800,
    winnerXp: 400,
    perkId: 'perk_investigator',
    perkName: 'Следователь',
  },
};

/** Точки взаимодействия L03 (трибуна суда + 5 улик в чаше Изделия) для подключения в places.ts */
export const L03_INTERACT: Interactable[] = [
  {
    id: 'l03_tribune',
    name: 'Судебная трибуна Изделия (L03)',
    x: COURT_TRIBUNE_POS[0],
    z: COURT_TRIBUNE_POS[1] + 2.4,   // перед кафедрой, между пюпитрами
    r: 2.4,
    hold: 0.6,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
  ...L03_CASE.facts.map(f => ({
    id: `l03_${f.id}`,
    name: `Осмотреть улику: ${f.title}`,
    x: f.x,
    z: f.z,
    r: 2.0,
    hold: 1.0,
    stages: SURF_ST,
    place: true,
    town: 'izdelie' as const,
  })),
];

/** Создать чистое состояние дела */
export function createCaseState(def: CaseDef): CaseState {
  return {
    caseId: def.id,
    phase: 'idle',
    roles: {},
    npcSide: null,
    foundFacts: [],
    factExtras: {},
    lostFacts: [],
    markedPairs: [],
    brokenStatements: [],
    witnessIdx: 0,
    statementIdx: 0,
    defenseTrust: 3,
    prosecutionTrust: 3,
    juryLean: -1, // Посёлок изначально склоняется к виновности Нестора
    truthScore: 0,
    bribeTaken: false,
    observerVotes: {},
    inspectTimeLeft: def.inspectSeconds,
    trampled: false,
    outcome: null,
    log: [],
  };
}

/** Найти противоречие между уликой и утверждением свидетеля */
export function findContradiction(def: CaseDef, factId: string, statementId: string): CaseContradiction | undefined {
  return def.contradicts.find(c => c.factId === factId && c.statementId === statementId);
}

/** Предъявить улику на суде: проверяет противоречие, обновляет шкалу присяжных и протокол */
export function presentEvidence(
  def: CaseDef,
  state: CaseState,
  side: 'defense' | 'prosecution',
  factId: string,
  statementId: string,
): { ok: boolean; hit: boolean; message: string; contradiction?: CaseContradiction } {
  if (state.phase !== 'trial') {
    return { ok: false, hit: false, message: 'Сейчас не идёт судебное заседание.' };
  }
  if (!state.foundFacts.includes(factId) || state.lostFacts.includes(factId)) {
    return { ok: false, hit: false, message: 'Этой улики нет в материалах дела.' };
  }
  if (state.brokenStatements.includes(statementId)) {
    return { ok: false, hit: false, message: 'Это утверждение уже опровергнуто!' };
  }

  const c = findContradiction(def, factId, statementId);
  if (c) {
    state.brokenStatements.push(statementId);
    state.truthScore += c.truthPoints;
    if (side === 'defense') {
      state.defenseTrust = Math.min(def.maxJuryTrust, state.defenseTrust + 1);
      state.juryLean = Math.min(5, state.juryLean + Math.abs(c.juryDelta));
    } else {
      state.prosecutionTrust = Math.min(def.maxJuryTrust, state.prosecutionTrust + 1);
      // Обвинение тоже может либо вскрыть правду (Пыль/Кирилл), либо усилить давление
      state.juryLean = c.sideBonus === 'truth'
        ? Math.min(5, state.juryLean + Math.abs(c.juryDelta))
        : Math.max(-5, state.juryLean - 1);
    }
    state.log = [...state.log.slice(-14), `[ПРОТИВОРЕЧИЕ] ${c.revealLine}`];
    return { ok: true, hit: true, message: c.revealLine, contradiction: c };
  }

  // Промах: присяжные теряют доверие к стороне
  if (side === 'defense') {
    state.defenseTrust = Math.max(0, state.defenseTrust - 1);
    state.juryLean = Math.max(-5, state.juryLean - 1);
  } else {
    state.prosecutionTrust = Math.max(0, state.prosecutionTrust - 1);
    state.juryLean = Math.min(5, state.juryLean + 1);
  }
  const msg = side === 'defense'
    ? 'Промах защиты! Присяжные качают головой: эта улика не противоречит показанию.'
    : 'Промах обвинения! Присяжные недовольны натянутым доводом.';
  state.log = [...state.log.slice(-14), `[ПРОМАХ] ${msg}`];
  return { ok: true, hit: false, message: msg };
}

/** Итоговый подсчёт голосов 8 присяжных + игроков-наблюдателей (каждый наблюдатель = 3 голоса) */
export function computeCaseOutcome(
  def: CaseDef,
  state: CaseState,
  orderPersuaded = false,
): CaseVerdictResult {
  // 8 базовых присяжных распределяются по juryLean (-5..+5) и truthScore
  let guiltyVotes = 0;
  let innocentVotes = 0;
  let truthVotes = 0;

  if (state.bribeTaken) {
    // Сделка / взятка — ключевая улика «потеряна», правда погребена
    guiltyVotes = state.juryLean < 0 ? 6 : 3;
    innocentVotes = 8 - guiltyVotes;
  } else if (state.truthScore >= def.truthThreshold) {
    truthVotes = 6 + (state.juryLean >= 2 ? 2 : 0);
    innocentVotes = 8 - truthVotes;
  } else {
    // Чем выше juryLean, тем больше присяжных за оправдание Нестора
    innocentVotes = Math.max(0, Math.min(8, Math.round(4 + state.juryLean * 0.8 + (state.defenseTrust - state.prosecutionTrust) * 0.4)));
    guiltyVotes = 8 - innocentVotes;
  }

  // Голоса игроков-наблюдателей (вес = 3 присяжных каждый)
  for (const v of Object.values(state.observerVotes)) {
    if (v === 'guilty') guiltyVotes += 3;
    else if (v === 'innocent') innocentVotes += 3;
    else if (v === 'truth') truthVotes += 3;
  }

  let outcome: CaseOutcome;
  let winnerSide: 'defense' | 'prosecution' | 'both' = 'defense';
  let summary: string;

  if (state.bribeTaken) {
    outcome = 'deal';
    winnerSide = guiltyVotes > innocentVotes ? 'prosecution' : 'defense';
    summary = 'Ключевая улика пропала из дела. Аристарх Пыль ушёл чистым, но посёлок шепчется о нечистом суде.';
  } else if (truthVotes >= guiltyVotes && truthVotes >= innocentVotes && state.truthScore >= def.truthThreshold) {
    outcome = orderPersuaded ? 'truth_order' : 'truth';
    winnerSide = 'both';
    summary = orderPersuaded
      ? 'Полная правда раскрыта: убийца — Аристарх Пыль, соучастник — Кирилл. Вы убедили шерифа Лаптева отправить сына на службу в Орден вместо петли.'
      : 'Полная правда раскрыта: убийца — Аристарх Пыль, соучастник — сын шерифа Кирилл. Шериф Лаптев молча снимает жестяную звезду и кладёт её на трибуну.';
  } else if (guiltyVotes > innocentVotes) {
    outcome = 'innocent_hanged';
    winnerSide = 'prosecution';
    summary = 'Присяжные признали Сторожа Нестора виновным. Приговор исполнен до заката… Но правда ещё напомнит о себе.';
  } else {
    outcome = 'acquitted_unsolved';
    winnerSide = 'defense';
    summary = 'Защита отстояла Нестора за недостатком улик! Сторож свободен, но настоящий убийца Гаврилы остался среди жителей Изделия.';
  }

  return { outcome, guiltyVotes, innocentVotes, truthVotes, winnerSide, summary };
}

/** Генератор повторяемого дела для «Доски заказов» (переиспользование механики 6) */
export function generateBoardCase(seed: number): CaseDef {
  const s = Math.abs(Math.floor(seed)) || 1;
  const suspects = ['Сборщик Фома', 'Караванщик Игнат', 'Механик Стёпа'];
  const culprits = ['Перекупщик Жора', 'Смотритель склада Клим', 'Торговец Тимоха'];
  const items = ['генераторную катушку', 'ящик тушёнки «Купол»', 'флягу чистого спирта'];
  const defendant = suspects[s % suspects.length];
  const culprit = culprits[(s + 1) % culprits.length];
  const stolen = items[(s + 2) % items.length];

  return {
    id: `board_case_${s}`,
    title: `ДЕЛО №${100 + (s % 899)} · КРАЖА НА СКЛАДЕ`,
    defendant,
    victim: 'Община долины',
    judge: 'Шериф Лаптев',
    place: 'Изделие',
    tribunePos: COURT_TRIBUNE_POS,
    inspectSeconds: 240,
    maxJuryTrust: 5,
    truthThreshold: 2,
    persuadeSkillReq: 50,
    facts: [
      { id: 'bf_lock', title: 'Срезанный замок', desc: `Замок склада вскрыт отмычкой, а не сбит ломом. Пропала добыча: ${stolen}.`, x: 741, z: -22 },
      { id: 'bf_oil', title: 'Пятно машинного масла', desc: 'У порога следы густого солидола — у обвиняемого сапоги сухие.', x: 743, z: -20 },
      { id: 'bf_receipt', title: 'Обрывок расписки', desc: `На клочке бумаги почерк ${culprit} и сумма сбыта за ${stolen}.`, x: 745, z: -23 },
    ],
    witnesses: [
      {
        id: 'bw_def',
        name: defendant,
        roleLabel: 'Обвиняемый',
        statements: [
          { id: 'bs_def_1', text: 'Я просто проходил мимо склада, когда дверь уже была открыта!' },
        ],
      },
      {
        id: 'bw_culp',
        name: culprit,
        roleLabel: 'Свидетель обвинения',
        statements: [
          {
            id: 'bs_culp_1',
            text: `Я видел, как ${defendant} сбил замок ломом и унёс ${stolen}!`,
            brokenText: 'Погодите… ладно, замок никто не сбивал, его открыли тихо…',
            isKey: true,
          },
          {
            id: 'bs_culp_2',
            text: `Сам я ни с кем не торговал и к ${stolen} отношения не имею!`,
            brokenText: `Чёрт с вами! Это я вынес ${stolen}, хотел продать на Горе Мусора!`,
            isKey: true,
          },
        ],
      },
    ],
    contradicts: [
      {
        factId: 'bf_lock',
        statementId: 'bs_culp_1',
        whoBreaks: 'bw_culp',
        sideBonus: 'defense',
        juryDelta: 2,
        truthPoints: 1,
        revealLine: 'Замок не сбит, а аккуратно вскрыт отмычкой — свидетель соврал!',
      },
      {
        factId: 'bf_receipt',
        statementId: 'bs_culp_2',
        whoBreaks: 'bw_culp',
        sideBonus: 'truth',
        juryDelta: 2,
        truthPoints: 1,
        revealLine: `Расписка с почерком ${culprit} прямо доказывает, кто украл и продал ${stolen}!`,
      },
    ],
    rewards: {
      baseXp: 250,
      winnerXp: 150,
      perkId: 'perk_investigator',
      perkName: 'Следователь',
    },
  };
}
