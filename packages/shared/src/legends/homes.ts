// Пакеты M6.5 П13 (персонажи по долине: Евсей-картограф, Жгут, Нюра «Марка», реакции старых NPC)
// и П14 (11 домов персонажей с интерьерами, сундуками с хозяевами, тайниками по Восприятию, пропами и реакцией на пропажу).
// Документы: docs/content/homes-and-props.md, docs/content/characters-lore.md
import { S } from '../stages.ts';
import type { BoxKind } from '../world.ts';
import type { Interactable, NpcLook, DlgNode } from '../mission.ts';
import type { ItemDef, Inv } from '../items.ts';
import type { Town } from '../places.ts';
import { flagSeen } from './flags.ts';
import type { FlagValue, TapeProgress, WorldFlags } from './flags.ts';
import type { NpcReaction } from './reactions.ts';

const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
const HUB_ST = [S.ask, S.hub];
const L = (
  sex: 'm' | 'f',
  skin: number,
  hair: string,
  hairColor: string,
  suit: string,
  trim: string,
  o: NpcLook = {},
): NpcLook => ({ sex, skin, hair, hairColor, suit, trim, beard: false, height: 1, build: 0.5, dirt: 0.45, ...o });

// ============================================================================
// П13. ПЕРСОНАЖИ ПО ДОЛИНЕ (Евсей-картограф, Жгут, Нюра «Марка»)
// ============================================================================

export interface ValleyLegendNpc {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  yaw: number;
  stages: number[];
  town?: Town;
  /** true, если NPC уже размещён в IZDELIE_DWELLERS и здесь хранится его расширенный лор/почта/диалог */
  existingInIzdelie?: boolean;
  look: NpcLook;
  pockets?: Inv;
  want: string;
  secret: string;
  voiceLines: string[];
}

export const VALLEY_LEGENDS_NPCS: ValleyLegendNpc[] = [
  {
    id: 'evsey',
    name: 'Картограф Евсей',
    role: 'Бывший писарь Ордена Стального Купола, собиратель двух карт долины',
    x: 495,
    z: -284,
    yaw: Math.PI / 2,
    stages: HUB_ST,
    pockets: { caps: 34, evsey_compass: 1 },
    look: L('m', 1, 'Hair_SimpleParted', '#a89f8c', '#4a5244', '#c9a227', {
      mood: 'calm',
      beard: true,
      height: 0.98,
      build: 0.32,
      dirt: 0.4,
    }),
    want: 'Нарисовать полную карту долины — с довоенными и нынешними названиями вместе.',
    secret: 'Выгнан из Ордена за то, что отказывался стирать с карт народные названия и хранит старую карту Ордена с пометками «стереть».',
    voiceLines: [
      'Вы зовёте это «Колесо». А на моей старой карте здесь — «Автоцентр „Прогресс“». Оба названия правильные. Оба — неправда.',
      'Принесёте отметку с нового места или плёнку Медногорска — заплачу крышками и воткну булавку в карту на стене.',
      'Орден любит прямые линии на бумаге. А долина, ребята, вся в трещинах и тропах.',
    ],
  },
  {
    id: 'zhgut',
    name: 'Жгут',
    role: 'Рейдер-поэт с Колеса, замечен у заставы и шоссе',
    x: 530,
    z: 26,
    yaw: -Math.PI * 0.65,
    stages: SURF_ST,
    pockets: { caps: 18, chalk_stub: 1 },
    look: L('m', 2, '', '#1c1410', '#5a3228', '#d8a642', {
      mood: 'worried',
      height: 0.99,
      build: 0.48,
      dirt: 0.72,
    }),
    want: 'Уйти с Колеса и чтобы его стихи услышали не только рейдеры.',
    secret: 'Сын шерифа Лаптева, считавшийся погибшим в резне каравана. Хранит детскую звезду-заготовку в баке своего автобуса на Колесе.',
    voiceLines: [
      'Покрышка горит — значит, кто-то жил. / Пепел летит — значит, кто-то любил.',
      'Да, это я написал мелом на борту. Нет, Король не знает, что четвёртая строчка про него.',
      'В Изделие не хожу. Там у ворот стоит один человек с жестяной звездой… Мне ему в глаза смотреть нечем.',
    ],
  },
  {
    id: 'nyura',
    name: 'Нюра «Марка»',
    role: 'Последняя почтальонша долины, хранительница 200 писем 2077 года',
    x: 772,
    z: -41.5,
    yaw: 0,
    stages: SURF_ST,
    town: 'izdelie',
    existingInIzdelie: true,
    pockets: { prewar_letter: 1, caps: 14 },
    look: L('f', 1, 'Hair_Long', '#c8c0b4', '#325270', '#d9caa0', {
      mood: 'smile',
      height: 0.95,
      build: 0.45,
      dirt: 0.3,
    }),
    want: 'Доставить все двести довоенных писем и сделать так, чтобы почта снова стала почтой.',
    secret: 'Умеет вскрывать конверты над паром примуса и заклеивать обратно — знает почти все секреты долины, но молчит.',
    voiceLines: [
      'Письмо — оно как пуля. Дошло — значит, работает.',
      'Я не читаю чужие письма, внучек. Я их помню.',
      'У меня в ячейках ещё с 23 октября семьдесят седьмого конверты лежат. И каждый — кому-то нужен.',
    ],
  },
];

// ——— Карта Евсея на стене Ржавого Брода (обновляется по флагам мира!) ———

export interface EvseyMapPin {
  id: string;
  modernName: string;
  prewarName: string;
  /** Мировые координаты */
  x: number;
  z: number;
  /** Положение булавки на полотне карты (0..1) */
  mx: number;
  mz: number;
  /** Ключевой флаг мира, определяющий цвет и подпись булавки */
  flag: string;
  /** Текст по умолчанию, пока флаг не поднят */
  defaultSummary: string;
  defaultColor: string;
  /** Состояния по значению флага */
  states: Record<string, { color: string; label: string; summary: string }>;
}

export const EVSEY_MAP_PINS: EvseyMapPin[] = [
  {
    id: 'pin_izdelie',
    modernName: 'Посёлок «Изделие»',
    prewarName: 'Медногорск-7 · Объект С-2',
    x: 750,
    z: -18,
    mx: 0.60,
    mz: 0.16,
    flag: 'izdelie_bomb',
    defaultColor: '#e0a93a',
    defaultSummary: 'Воронка вокруг неразорвавшегося «Изделия № 7». Сторожа слушают тишину.',
    states: {
      sleep: { color: '#e0a93a', label: 'СПИТ', summary: '«Изделие № 7» гудит в чаше. Шериф Лаптев держит периметр.' },
      dead: { color: '#45d483', label: 'ОБЕЗВРЕЖЕНО', summary: 'Взрыватель остановлен. Колокольчики замолчали — посёлок дышит спокойно.' },
      sun: { color: '#ffdf6b', label: 'СОЛНЦЕ-2 ГОРИТ', summary: 'Под воронкой зажгли довоенный реактор! На улицах горят фонари.' },
      blown: { color: '#e84836', label: 'СТЕКЛЯННАЯ ВОРОНКА', summary: 'Посёлка больше нет. Осталась дымящаяся стеклянная чаша.' },
      expired: { color: '#d85a2e', label: 'ПРОРВАЛО', summary: 'Корпус не выдержал десяти дней бездействия. Жители ушли к Броду.' },
    },
  },
  {
    id: 'pin_strela',
    modernName: 'Эстакада «Стрела»',
    prewarName: 'Кольцевой монорельс Медногорска',
    x: 816,
    z: -12,
    mx: 0.69,
    mz: 0.17,
    flag: 'strela_running',
    defaultColor: '#848c84',
    defaultSummary: 'Оборванная ветка монорельса с мозаиками и стихами Жгута.',
    states: {
      true: { color: '#4fc3f7', label: 'ХОДИТ ПОЕЗД', summary: 'Вагон «Стрелы» снова идёт по опорам! Долина связана рельсами.' },
    },
  },
  {
    id: 'pin_klyuch',
    modernName: 'Сухой Ключ и «Ковчег»',
    prewarName: 'Семенной фонд № 4',
    x: 330,
    z: 554,
    mx: 0.08,
    mz: 0.63,
    flag: 'ark_alive',
    defaultColor: '#b59d68',
    defaultSummary: 'Деревня у сухого колодца. Под ней — старый холодильник Бабки Зои.',
    states: {
      true: { color: '#6ee05a', label: 'САД ЦВЕТЁТ', summary: '«Ковчег» спасён! Грядки Сухого Ключа зеленеют, Бабка Зоя вышла к солнцу.' },
    },
  },
  {
    id: 'pin_school',
    modernName: 'Школа-интернат № 1',
    prewarName: 'Экспериментальная школа «Наставник»',
    x: 620,
    z: 230,
    mx: 0.44,
    mz: 0.45,
    flag: 'altyn_persona',
    defaultColor: '#98a098',
    defaultSummary: 'Разбросанные перфокарты и молчаливый робот-учитель Алтын.',
    states: {
      curious: { color: '#78e0b8', label: 'АЛТЫН: ВОПРОШАЮЩИЙ', summary: 'Алтын ведёт уроки для детей долины — и задаёт трудные вопросы.' },
      rebel: { color: '#ff9642', label: 'АЛТЫН: ВОЛЬНОДУМЕЦ', summary: 'Запрещённые карты 2076 года вставлены. Алтын учит не верить приказам.' },
      strict: { color: '#6ca0dc', label: 'АЛТЫН: ПРОГРАММА-77', summary: 'Уроки строго по школьной программе 2077 года. Дисциплина железная.' },
      free: { color: '#b4f06c', label: 'АЛТЫН: НАСТАВНИК', summary: 'Ёлка — его первая ученица. В школе снова слышен звонок.' },
    },
  },
  {
    id: 'pin_elevator',
    modernName: 'Пост № 3 «Элеватор»',
    prewarName: 'Зерновой терминал Южного округа',
    x: 776,
    z: 344,
    mx: 0.52,
    mz: 0.57,
    flag: 'union_treaty',
    defaultColor: '#c29c5a',
    defaultSummary: 'Шесть бетонных силосов Союза Южных Общин на южном тракте.',
    states: {
      ally: { color: '#45d483', label: 'СОЮЗНЫЙ ДОГОВОР', summary: 'Подписан честный договор о воде и торговле с долиной.' },
      trade: { color: '#ffd166', label: 'ТОРГОВЫЙ ПАКТ', summary: 'Караваны Союза ходят до Брода и Изделия, облигации в ходу.' },
      war: { color: '#e84836', label: 'КОНФЛИКТ', summary: 'Союз закрыл КПП и стягивает патрули к границе долины.' },
      free: { color: '#7ad7f0', label: 'ВОЛЬНАЯ ДОЛИНА', summary: 'Долина отстояла независимость — без налогов и без крови.' },
    },
  },
  {
    id: 'pin_zavtra',
    modernName: 'Город «Прогресс»',
    prewarName: 'ВДНХ «Восточное плато»',
    x: 1446,
    z: 350,
    mx: 0.95,
    mz: 0.36,
    flag: 'zavtra_ending',
    defaultColor: '#d482ff',
    defaultSummary: 'Огни на восточном плато: шпиль, казино и машина, ждущая открытия.',
    states: {
      open: { color: '#ffdf6b', label: 'ОТКРЫТО ВСЕМ', summary: 'Торжественное открытие состоялось — ворота Выставки открыты для долины.' },
      people: { color: '#6ee05a', label: 'ГОРОД ЖИТЕЛЕЙ', summary: 'Власть перешла совету павильонов и трущобы у стены.' },
      director: { color: '#b078ff', label: 'ДИРЕКТОР У РУЛЯ', summary: 'Машина в Шпиле продолжает идеальный праздник по расписанию 2077 года.' },
      shutdown: { color: '#e86842', label: 'ОГНИ ПОГАСЛИ', summary: 'Шпиль остановлен. Выставка стала тихим памятником прошлому.' },
    },
  },
  {
    id: 'pin_wheel',
    modernName: 'Автокладбище «Колесо»',
    prewarName: 'Автоцентр «Прогресс»',
    x: 330,
    z: 0,
    mx: 0.08,
    mz: 0.18,
    flag: 'king_dead',
    defaultColor: '#e06636',
    defaultSummary: 'Стены из битых кузовов, трон Короля Покрышек и автобус Жгута.',
    states: {
      true: { color: '#8ac97a', label: 'ТРОН ПУСТ', summary: 'Король Покрышек свергнут. Дорога к Сухому Ключу стала тише.' },
    },
  },
  {
    id: 'pin_gora',
    modernName: 'Гора Мусора',
    prewarName: 'Сортировочная станция № 3',
    x: 1330,
    z: 60,
    mx: 0.86,
    mz: 0.25,
    flag: 'freed_rita',
    defaultColor: '#c48f47',
    defaultSummary: 'Город из контейнеров под управлением Головы Тёти Гайки.',
    states: {
      true: { color: '#6ee05a', label: 'РЫНОК РАСТЁТ', summary: 'Рита вернулась из плена — торговые ряды снова полны.' },
    },
  },
  {
    id: 'pin_rustford',
    modernName: 'Ржавый Брод',
    prewarName: 'Автодорожный мост через Медянку',
    x: 500,
    z: -295,
    mx: 0.29,
    mz: 0.07,
    flag: 'gate',
    defaultColor: '#58b8ff',
    defaultSummary: 'Хаб на мосту, баржи, салун «Ржавый Якорь» и стена с картой Евсея.',
    states: {
      true: { color: '#58d4ff', label: 'ВОРОТА ОТКРЫТЫ', summary: 'Отряд из Убежища 67 принят на мосту. Карта Евсея обновляется каждый день.' },
    },
  },
  {
    id: 'pin_oko',
    modernName: 'Радиотелескоп «Око»',
    prewarName: 'Обсерватория дальнего эфира',
    x: 960,
    z: 480,
    mx: 0.37,
    mz: 0.13,
    flag: 'zotov_tape_repaired',
    defaultColor: '#76b5a0',
    defaultSummary: 'Место, где Гордей Зотов поймал сигнал 2071 года и записал последнее письмо дочери.',
    states: {
      true: { color: '#ffe066', label: 'ПЛЁНКА ЗОТОВА ПРОЧТЕНА', summary: 'Тайна «Солнца-2» и последних 41 секунд Зотова раскрыта.' },
    },
  },
  {
    id: 'pin_zeppelin',
    modernName: 'Обломки «Буревестника»',
    prewarName: 'Дирижабль «Купол-Строй»',
    x: 1260,
    z: 304,
    mx: 0.92,
    mz: 0.48,
    flag: 'mednogorsk_all_tapes',
    defaultColor: '#9b8a70',
    defaultSummary: 'Рухнувшая оболочка дирижабля под охраной старых роботов.',
    states: {
      true: { color: '#ffdf6b', label: 'ВСЕ 12 ГОЛОСОВ СОБРАНЫ', summary: 'Летопись Медногорска восстановлена целиком.' },
    },
  },
];

export interface EvseyMapPinView {
  id: string;
  modernName: string;
  prewarName: string;
  x: number;
  z: number;
  mx: number;
  mz: number;
  flag: string;
  flagValue: FlagValue | null;
  color: string;
  label: string;
  summary: string;
  active: boolean;
}

export interface EvseyDiscovery {
  id: string;
  title: string;
  kind: 'place' | 'tape' | 'mosaic' | 'lore';
  rewardCaps: number;
  rewardXp: number;
  /** Условие: флаг мира/миссии ИЛИ минимум найденных плёнок */
  reqFlag?: string;
  reqTapes?: number;
  reqItem?: string;
  /** что сделать, чтобы было что сдать */
  how: string;
  note: string;
}

export const EVSEY_DISCOVERIES: EvseyDiscovery[] = [
  {
    id: 'disc_izdelie',
    title: 'Обмеры воронки «Изделия»',
    kind: 'place',
    rewardCaps: 45,
    rewardXp: 25,
    reqFlag: 'l01_started',
    how: 'Дойдите до посёлка «Изделие» и осмотрите воронку с бомбой.',
    note: 'Евсей сверяет очертания воронки со старым планом Медногорска-7.',
  },
  {
    id: 'disc_tapes_3',
    title: 'Три «Голоса Медногорска»',
    kind: 'tape',
    rewardCaps: 60,
    rewardXp: 35,
    reqTapes: 3,
    how: 'Найдите три плёнки «Голоса Медногорска»: они лежат в старых домах и развалинах.',
    note: 'Голоса довоенных жителей возвращают старые названия улиц на карту.',
  },
  {
    id: 'disc_tapes_all',
    title: 'Полный архив (12 плёнок)',
    kind: 'tape',
    rewardCaps: 150,
    rewardXp: 80,
    reqFlag: 'mednogorsk_all_tapes',
    how: 'Соберите все 12 плёнок «Голоса Медногорска».',
    note: 'Евсей подписывает карту двумя чернилами: «Медногорск-7 / Наша долина».',
  },
  {
    id: 'disc_strela',
    title: 'Мозаики станций «Стрелы»',
    kind: 'mosaic',
    rewardCaps: 75,
    rewardXp: 40,
    reqFlag: 'strela_running',
    how: 'Запустите монорельс «Стрела» к югу от Горы Мусора.',
    note: 'Линия монорельса снова прочерчена синим карандашом поверх пыли.',
  },
  {
    id: 'disc_ark',
    title: 'Координаты «Ковчега» Бабки Зои',
    kind: 'place',
    rewardCaps: 70,
    rewardXp: 40,
    reqFlag: 'ark_alive',
    how: 'Найдите и спасите «Ковчег» — семенной фонд под Сухим Ключом.',
    note: 'Под Сухим Ключом появляется зелёная отметка «Семенной фонд № 4 — жив».',
  },
  {
    id: 'disc_order_map',
    title: 'Старая карта Ордена с пометками «стереть»',
    kind: 'lore',
    rewardCaps: 90,
    rewardXp: 45,
    reqItem: 'order_erased_map',
    how: 'Нужна старая карта Ордена: её хранят в форте «Арсенал-9».',
    note: 'Евсей смеётся сквозь зубы: «Вернули, черти? Ладно, пусть обе правды лежат рядом».',
  },
];

/** Есть ли у отряда сведения для этой отметки: одно правило для сервера и для окна */
export const discoveryReady = (d: EvseyDiscovery, flag: (f: string) => unknown, tapes: number, inv: Record<string, number>) =>
  (!d.reqFlag || !!flag(d.reqFlag)) && tapes >= (d.reqTapes ?? 0) && (!d.reqItem || (inv[d.reqItem] ?? 0) > 0);

export interface EvseyRumor {
  id: string;
  title: string;
  price: number;
  text: string;
  /** Подсвечиваемый тайник (если слух раскрывает подсказку о тайнике) */
  revealsStashId?: string;
}

export const EVSEY_RUMORS: EvseyRumor[] = [
  {
    id: 'rumor_laptev_floor',
    title: 'Скрипучая половица у печки шерифа',
    price: 30,
    text: 'В Изделии шепчут, будто двенадцать лет назад Лаптев прятал важную бумагу прямо под половицей возле буржуйки. Глаз намётанный нужен.',
    revealsStashId: 'home_laptev_chest',
  },
  {
    id: 'rumor_mirra_candle',
    title: 'Полый подсвечник в часовне Тишины',
    price: 35,
    text: 'Сестра Мирра в молодости что-то вытянула из лючка бомбы и спрятала в основании большого подсвечника. Говорят, там кусок плёнки Зотова.',
    revealsStashId: 'home_mirra_nightstand',
  },
  {
    id: 'rumor_zhgut_bus',
    title: 'Старый автобус на краю Колеса',
    price: 25,
    text: 'У рейдера-поэта Жгута весь автобус исписан мелом, а в пустом баке лежит детская жестянка — точь-в-точь звезда шерифа из Изделия.',
    revealsStashId: 'home_king_chest',
  },
  {
    id: 'rumor_agafya_samovar',
    title: 'Самовар из гильзы в Сухом Ключе',
    price: 30,
    text: 'У старосты Агафьи в избе стоит самовар из снарядной гильзы. Внутри двойное дно — от приёмной матери, говорят, ещё до Распада.',
    revealsStashId: 'home_agafya_chest',
  },
];

/** Построить снимок карты Евсея по текущим флагам мира и миссии */
export function buildEvseyMap(
  worldFlags: WorldFlags,
  missionFlags: Record<string, boolean> = {},
): EvseyMapPinView[] {
  return EVSEY_MAP_PINS.map((pin) => {
    const raw = flagSeen(pin.flag, worldFlags, missionFlags);
    const key = raw === undefined ? '' : String(raw);
    const st = key ? pin.states[key] : undefined;
    if (st) {
      return {
        id: pin.id,
        modernName: pin.modernName,
        prewarName: pin.prewarName,
        x: pin.x,
        z: pin.z,
        mx: pin.mx,
        mz: pin.mz,
        flag: pin.flag,
        flagValue: raw ?? null,
        color: st.color,
        label: st.label,
        summary: st.summary,
        active: true,
      };
    }
    return {
      id: pin.id,
      modernName: pin.modernName,
      prewarName: pin.prewarName,
      x: pin.x,
      z: pin.z,
      mx: pin.mx,
      mz: pin.mz,
      flag: pin.flag,
      flagValue: raw ?? null,
      color: pin.defaultColor,
      label: 'НАНЕСЕНО',
      summary: pin.defaultSummary,
      active: false,
    };
  });
}

// ============================================================================
// П13. РАСШИРЕННАЯ ТАБЛИЦА РЕАКЦИЙ СТАРЫХ И ДОЛИННЫХ NPC НА ВСЕ ФЛАГИ M6.5
// ============================================================================

export const EXTRA_NPC_REACTIONS: NpcReaction[] = [
  // ——— Староста Агафья (Сухой Ключ) ———
  { npc: 'agafya', flag: 'izdelie_bomb', value: 'expired', priority: 10,
    line: 'Пепел с востока до нашего колодца долетел. Говорила же — не ждут такие железки.' },
  { npc: 'agafya', flag: 'strela_running', value: true, priority: 7,
    line: 'Внук прибегал, кричит — по эстакаде вагон сам едет! Как до войны, ей-богу.' },
  { npc: 'agafya', flag: 'altyn_persona', value: 'curious', priority: 6,
    line: 'Говорят, железный учитель в Изделии снова детей учит. Может, и Сеньку туда послать на осень?' },
  { npc: 'agafya', flag: 'altyn_persona', value: 'rebel', priority: 6,
    line: 'Учитель этот железный шибко смелые вопросы задаёт. Но по нынешним временам — может, оно и верно.' },
  { npc: 'agafya', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Южные с «Элеватора» прислали насос к колодцу! Впервые за сорок лет не с пустым ведром стоим.' },
  { npc: 'agafya', flag: 'union_treaty', value: 'trade', priority: 7,
    line: 'Бумажки ихние, облигации, у меня в сундуке лежат. Пока за них зерно дают — пусть ходят.' },
  { npc: 'agafya', flag: 'union_treaty', value: 'war', priority: 9,
    line: 'Раз Союз злится, значит, опять по нашей меже сапоги пойдут. Убирайте Сеньку с дороги!' },
  { npc: 'agafya', flag: 'zavtra_ending', value: 'open', priority: 8,
    line: 'Внуки рассказывают, на востоке целый город из стекла открыли. А мне бы огурцы дорастить, да Зою проведать.' },
  { npc: 'agafya', flag: 'zavtra_ending', value: 'people', priority: 8,
    line: 'Хорошо, коли в том «Прогрессе» сами жители порядок навели. Без хозяев оно спокойнее.' },

  // ——— Голова Тётя Гайка (Гора Мусора) ———
  { npc: 'gaika', flag: 'izdelie_bomb', value: 'dead', priority: 7,
    line: 'Лаптев всё-таки не продал мне ту махину двенадцать лет назад — и правильно сделал. Пусть лучше спит.' },
  { npc: 'gaika', flag: 'ark_alive', value: true, priority: 7,
    line: 'Из Сухого Ключа повезли свежую зелень на обмен! У меня даже Винтик салат попросил — мир перевернулся.' },
  { npc: 'gaika', flag: 'altyn_persona', value: 'strict', priority: 6,
    line: 'Робот-учитель по старой программе? Пришли ко мне пару учеников, пусть научатся резьбу не срывать.' },
  { npc: 'gaika', flag: 'altyn_persona', value: 'free', priority: 7,
    line: 'Ёлка теперь у робота-наставника учится? Значит, через год она мне всю свалку в завод соберёт.' },
  { npc: 'gaika', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'С Союзом по рукам ударили? Отлично — их бронедрезине вечно нужны мои рессоры.' },
  { npc: 'gaika', flag: 'union_treaty', value: 'war', priority: 9,
    line: 'Пусть только сунутся к Горе Мусора — мои ребята из старых контейнеров им такую засаду сварят!' },
  { npc: 'gaika', flag: 'zavtra_ending', value: 'open', priority: 8,
    line: 'В «Прогрессе» ворота распахнули? Значит, жетоны пойдут в обмен на мой металл. Заживём!' },
  { npc: 'gaika', flag: 'zavtra_ending', value: 'shutdown', priority: 7,
    line: 'Выключили тот блестящий Шпиль? Жаль, конечно, сколько там меди пропадает без толку.' },

  // ——— Король Покрышек (Колесо) ———
  { npc: 'king', flag: 'izdelie_bomb', value: 'sun', priority: 8,
    line: 'В Изделии лампочки зажгли? Отлично — будет лучше видно, куда наши налётчики заходят!' },
  { npc: 'king', flag: 'izdelie_bomb', value: 'dead', priority: 6,
    line: 'Эх, скука! Вынули жало у такой игрушки. Ну ничего, у меня ещё козырь против Лаптева на поводке бегает.' },
  { npc: 'king', flag: 'ark_alive', value: true, priority: 6,
    line: 'В Сухом Ключе урожай пошёл? Значит, пора пересчитать мой шинный налог!' },
  { npc: 'king', flag: 'altyn_persona', value: 'rebel', priority: 6,
    line: 'Жестянка в школе учит бунтовать? Ха! Приведите её на Колесо — Жгуту напарница будет.' },
  { npc: 'king', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Союзные вояки в долине? Пусть попробуют сунуться в мои покрышки — завязнут по уши!' },
  { npc: 'king', flag: 'union_treaty', value: 'war', priority: 8,
    line: 'Драка между Союзом и посёлками — лучшая музыка! Пока они грызутся, дорога наша.' },
  { npc: 'king', flag: 'zavtra_ending', value: 'open', priority: 7,
    line: 'Говорят, в «Прогрессе» казино открыли для всех. Поеду с ребятами — поставлю триста шин на красное!' },

  // ——— Мать Атома (Святая Воронка) ———
  { npc: 'atom', flag: 'izdelie_bomb', value: 'expired', priority: 10,
    line: 'Сама проснулась! Без рук людских, волей Света! Сестра моя Мирра — простила ли ты теперь тишину?' },
  { npc: 'atom', flag: 'strela_running', value: true, priority: 7,
    line: 'Железная змея снова бежит над пылью. Пусть везёт паломников к Воронке!' },
  { npc: 'atom', flag: 'ark_alive', value: true, priority: 7,
    line: 'Зелень из старого подвала — тоже чудо, только тихое. Но Свет всё равно сильнее.' },
  { npc: 'atom', flag: 'altyn_persona', value: 'curious', priority: 6,
    line: 'Железный проповедник в Изделии? Сестра Мирра вечно окружает себя теми, кто спорит со Светом.' },
  { npc: 'atom', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Бумажные законы Союза не остановят сияние. Но пусть приходят — послушают звон.' },
  { npc: 'atom', flag: 'zavtra_ending', value: 'director', priority: 8,
    line: 'На востоке горит искусственная башня. Ложный свет — но паломники всё равно смотрят туда.' },
  { npc: 'atom', flag: 'zavtra_ending', value: 'shutdown', priority: 8,
    line: 'Погас ложный маяк Выставки. Остался только истинный свет Воронки.' },

  // ——— DJ Кривой Лёня (радиовышка «Волна») ———
  { npc: 'dj', flag: 'strela_running', value: true, priority: 9,
    line: 'Внимание, долина! На частоте 91,7 слышен перестук колёс — монорельс «Стрела» снова на линии! Не забудьте прокомпостировать билеты, которых нет!' },
  { npc: 'dj', flag: 'ark_alive', value: true, priority: 8,
    line: 'Свежая сводка с грядок: Бабка Зоя открыла «Ковчег», и в Сухом Ключе впервые за двести лет пахнет укропом!' },
  { npc: 'dj', flag: 'altyn_persona', value: 'curious', priority: 7,
    line: 'В Изделии прозвенел школьный звонок — робот Алтын спрашивает, зачем люди строят будущее. Ставлю пластинку на подумать.' },
  { npc: 'dj', flag: 'altyn_persona', value: 'rebel', priority: 8,
    line: 'Ого! Учитель Алтын дошёл до запрещённых перфокарт 2076 года. Прямо-таки пиратский эфир в классе!' },
  { npc: 'dj', flag: 'union_treaty', value: 'ally', priority: 9,
    line: 'Мир, дружба и общие трубы! Долина и Союз Южных Общин подписали договор. Поднимаю кружку за тех, кто не стрелял!' },
  { npc: 'dj', flag: 'union_treaty', value: 'war', priority: 10,
    line: 'Тревога в эфире: на южном тракте снова запах пороха. Договор с «Элеватором» сорван — держите головы ниже!' },
  { npc: 'dj', flag: 'zavtra_ending', value: 'open', priority: 10,
    line: 'Свершилось, пустошь! Выставка «Прогресс» распахнула арку спустя двести двадцать лет опоздания! Кто первый к фонтанам?' },
  { npc: 'dj', flag: 'zavtra_ending', value: 'people', priority: 9,
    line: 'На Восточном плато теперь без Директора — город «Прогресс» ведут сами жители. Хороший день для старого радио!' },
  { npc: 'dj', flag: 'zavtra_ending', value: 'director', priority: 8,
    line: 'Шпиль «Прогресса» поёт гимны 2077 года так громко, что у меня на вышке предохранители дрожат.' },
  { npc: 'dj', flag: 'zhgut_poems_aired', value: true, priority: 8,
    line: 'А теперь рубрика поэзии с шоссе! Стихи безымянного рейдера: «Покрышка горит — значит, кто-то жил…» Сильно, брат!' },

  // ——— Шериф Колт (Ржавый Брод) ———
  { npc: 'sheriff', flag: 'strela_running', value: true, priority: 7,
    line: 'Монорельс пошёл? Значит, придётся выставить пост у северной опоры — мало ли кто на нём прикатит.' },
  { npc: 'sheriff', flag: 'ark_alive', value: true, priority: 6,
    line: 'Если в Сухом Ключе пойдёт зерно — грабежей на шоссе станет меньше. Сытый человек реже берётся за обрез.' },
  { npc: 'sheriff', flag: 'altyn_persona', value: 'strict', priority: 6,
    line: 'Слышал про робота-учителя в Изделии. Уважение к порядку — это правильно, даже если его преподаёт жестянка.' },
  { npc: 'sheriff', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Патрули Союза на южном шоссе — это минус половина рейдеров и плюс куча их уставов. Переживём.' },
  { npc: 'sheriff', flag: 'union_treaty', value: 'war', priority: 9,
    line: 'Мост переводим на усиленное дежурство. Если Союз пойдёт на север, Брод просто так не сдадим.' },
  { npc: 'sheriff', flag: 'zavtra_ending', value: 'open', priority: 7,
    line: 'Пол-моста уже собралось в этот ваш «Прогресс» на казино поглядеть. Хоть ворота запирай, чтоб последние не ушли.' },

  // ——— Мэр Ковыль (Ржавый Брод) ———
  { npc: 'mayor', flag: 'izdelie_bomb', value: 'dead', priority: 7,
    line: 'Бомбу в Изделии обезвредили? Отлично — страховка караванов сразу падает вдвое!' },
  { npc: 'mayor', flag: 'strela_running', value: true, priority: 9,
    line: '«Стрела» на ходу! Если договоримся о станции у моста, Ржавый Брод станет столицей долины!' },
  { npc: 'mayor', flag: 'ark_alive', value: true, priority: 8,
    line: 'Семена из «Ковчега» — это и еда, и товар! Уже пишу Агафье предложение.' },
  { npc: 'mayor', flag: 'altyn_persona', value: 'curious', priority: 6,
    line: 'Грамотные люди нужны и на мосту. Когда Алтын выпустит первый класс, позову их в счётную палату Брода.' },
  { npc: 'mayor', flag: 'union_treaty', value: 'ally', priority: 9,
    line: 'Союзный договор подписан — курс крышки к облигации стабилизировался. Вы сделали то, чего я не смог за десять лет.' },
  { npc: 'mayor', flag: 'union_treaty', value: 'trade', priority: 8,
    line: 'Торговый пакт с «Элеватором» — уже хлеб. Пошлину на мосту держим умеренной.' },
  { npc: 'mayor', flag: 'union_treaty', value: 'war', priority: 10,
    line: 'Война с Союзом разорит мост за месяц! Надо срочно искать обходные пути через восток.' },
  { npc: 'mayor', flag: 'zavtra_ending', value: 'open', priority: 9,
    line: 'Открытая Выставка «Прогресс» — это рынок на тысячи душ! Надо срочно снаряжать делегацию от Ржавого Брода.' },
  { npc: 'mayor', flag: 'zavtra_ending', value: 'director', priority: 8,
    line: 'С машиной-Директором торговать сложно — требует печать 2077 года на каждой накладной.' },

  // ——— Бармен Сёма (салун «Ржавый Якорь», Ржавый Брод) ———
  { npc: 'barman', flag: 'izdelie_bomb', value: 'dead', priority: 6,
    line: 'Народ в салуне спорил три года, рванёт Изделие или нет. Пол-зала проиграли крышки — пьют с горя!' },
  { npc: 'barman', flag: 'strela_running', value: true, priority: 8,
    line: 'Говорят, по «Стреле» уже до Горы Мусора за полчаса долетают. Так скоро и ко мне в салун из-за реки на ужин ездить будут.' },
  { npc: 'barman', flag: 'ark_alive', value: true, priority: 7,
    line: 'Агафья обещала свежего хмеля, когда рассада из «Ковчега» приживётся. Сварю такое, что «Полдень» обзавидуется!' },
  { npc: 'barman', flag: 'altyn_persona', value: 'rebel', priority: 6,
    line: 'Слышал, робот-учитель в Изделии спорит со старой властью. Приходи ко мне, Алтын, за стойкой все философы!' },
  { npc: 'barman', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Союзные бойцы заходили — вежливые, форму чистят, платят облигациями. Сёма всем нальёт, пока стволы в кобуре.' },
  { npc: 'barman', flag: 'union_treaty', value: 'war', priority: 9,
    line: 'Когда на тракте стреляют, у меня в салуне только одно заказывают — покрепче и без сдачи.' },
  { npc: 'barman', flag: 'zavtra_ending', value: 'open', priority: 8,
    line: 'Приезжал один из «Прогресса» — хвастал их коктейлями в «Космосе». Ничего, наш самогон честнее.' },

  // ——— Евсей, Жгут, Нюра ———
  { npc: 'evsey', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'Я поставил золотую булавку прямо на Изделие! Впервые в жизни рисую на карте не руину, а живой фонарь.' },
  { npc: 'evsey', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Пришлось закрасить Изделие чёрным кружком… Самая тяжёлая пометка на моей карте.' },
  { npc: 'evsey', flag: 'strela_running', value: true, priority: 8,
    line: 'Синяя линия «Стрелы» снова жива! Карта долины наконец-то похожа на сеть, а не на кладбище.' },
  { npc: 'evsey', flag: 'ark_alive', value: true, priority: 8,
    line: 'Зелёная точка под Сухим Ключом — «Ковчег» ожил. Орден такого в своих чертежах не рисовал.' },
  { npc: 'evsey', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Южная граница на карте теперь не колючая проволока, а дорога. Славная работа, путники.' },
  { npc: 'evsey', flag: 'zavtra_ending', value: 'open', priority: 9,
    line: 'Придётся приклеивать новый лист с востока — город «Прогресс» теперь часть нашей долины!' },

  { npc: 'zhgut', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'С шоссе видно, как Изделие светится. Написал про это стих… «Отец стоит в жёлтом свете, а я всё ещё в пыли».' },
  { npc: 'zhgut', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Я видел вспышку со стороны Изделия… Не успел я к нему прийти. Не успел.' },
  { npc: 'zhgut', flag: 'strela_running', value: true, priority: 8,
    line: 'Вагон проехал мимо моей мозаики на станции! Теперь мои строчки читает вся долина.' },
  { npc: 'zhgut', flag: 'zhgut_star_back', value: true, priority: 10,
    line: 'Отец взял звезду? И ничего не сказал?.. Ладно. Может, дойду до Изделия. Не сегодня.' },
  { npc: 'laptev', flag: 'zhgut_star_back', value: true, priority: 9,
    line: 'Звезда на подоконнике, рядом со второй кружкой. Пусть стоят вместе.' },
  { npc: 'zhgut', flag: 'zhgut_poems_aired', value: true, priority: 9,
    line: 'Вы правда отдали мою тетрадь DJ Лёне?! Я слышал свои строчки по радио… Руки до сих пор дрожат.' },

  { npc: 'nyura', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'Свет провели прямо в почту! Теперь и вечером марки клеить можно, не слепнуть над керосинкой.' },
  { npc: 'nyura', flag: 'strela_running', value: true, priority: 9,
    line: 'Почтовый мешок на «Стрелу» — и за час письмо на Горе Мусора! Вот это почта, вот это дело!' },
  { npc: 'nyura', flag: 'ark_alive', value: true, priority: 7,
    line: 'Из Сухого Ключа пришло письмо с вложенным сухим цветком. Впервые за мой век.' },
  { npc: 'nyura', flag: 'union_treaty', value: 'ally', priority: 8,
    line: 'Союз открыл почтовый обмен! Наконец-то штемпель «Медногорск-7» пойдёт и на юг.' },
  { npc: 'nyura', flag: 'zavtra_ending', value: 'open', priority: 8,
    line: 'Из «Прогресса» принесли тридцать старых открыток с Выставки. Работы мне ещё лет на сто!' },
];

/** Все реакции NPC из расширенной таблицы */
export function extraNpcReactions(
  npc: string,
  worldFlags: WorldFlags,
  boolFlags: Record<string, boolean> = {},
): NpcReaction[] {
  const out: NpcReaction[] = [];
  for (const r of EXTRA_NPC_REACTIONS) {
    if (r.npc !== npc) continue;
    const cur = flagSeen(r.flag, worldFlags, boolFlags);
    if (cur === r.value || (r.flag in worldFlags && worldFlags[r.flag] === r.value)) out.push(r);
  }
  return out.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

// ============================================================================
// П14. 11 ДОМОВ ПЕРСОНАЖЕЙ С ИНТЕРЬЕРАМИ, СУНДУКАМИ, ТАЙНИКАМИ И ПРОПАМИ
// ============================================================================

export type ContainerKind =
  | 'chest'
  | 'wardrobe'
  | 'fridge'
  | 'desk'
  | 'nightstand'
  | 'safe'
  | 'stash'
  | 'locker'
  | 'crate';

export interface HomePartition {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  kind: 'wood' | 'scrap' | 'bars' | 'stairs';
}

export type ProceduralPropKind =
  | 'retro_fridge'
  | 'tube_radio_50s'
  | 'turntable'
  | 'cola_machine'
  | 'iron_bed'
  | 'wardrobe_50s'
  | 'wood_stove'
  | 'hammock'
  | 'bells_wall'
  | 'candles_altar'
  | 'wanted_board'
  | 'post_wall'
  | 'primus_kettle'
  | 'samovar_shell'
  | 'rocket_icon'
  | 'car_throne'
  | 'scrap_showcase'
  | 'hubcap_trophies'
  | 'evsey_map_wall'
  | 'theodolite_globe'
  | 'school_board'
  | 'strela_model';

export interface HomeProp {
  /** 'poly:<glbName>' для ассетов Poly Haven из public/assets/props/ или процедурный 50-х PBR-проп */
  model: `poly:${string}` | ProceduralPropKind;
  x: number;
  z: number;
  y?: number;
  rot?: number;
  scale?: number;
  owner?: string;
  label?: string;
  /** столкновение даёт уже чужая коробка (прилавок, стойка) — своей не ставим */
  boxed?: boolean;
}

export interface CharacterHome {
  id: string;
  /** Ссылка на HUTS id из places.ts / izdelie.ts (или новый павильон/фургон) */
  hutId: string;
  ownerId: string;
  ownerName: string;
  title: string;
  placeName: string;
  town?: Town;
  bounds: { x: number; z: number; w: number; d: number; h: number; door: 'n' | 's' | 'w' | 'e'; kind: BoxKind };
  /** Полная крыша, которая скрывается, когда игрок заходит внутрь */
  hideRoofInside: boolean;
  entryRule: string;
  /** Три слоя рассказа дома (docs/content/homes-and-props.md) */
  layers: { look: string; personal: string; secret: string };
  partitions: HomePartition[];
  props: HomeProp[];
  containers: string[];
}

export interface StashDef {
  /** Требуемое Восприятие (ВОС) для автоматического обнаружения и подсветки */
  perReq: number;
  /** Подсказка, где спрятан тайник */
  hint: string;
  /** Координаты тайника в мире (для 3D-подсветки и взаимодействия) */
  x: number;
  z: number;
  y?: number;
  items: Inv;
  loreItems: string[];
  /** Запись, добавляемая во вкладку «ДЕЛО» при нахождении тайника */
  caseEntry?: {
    id: string;
    caseId: string;
    title: string;
    kind: 'clue' | 'witness' | 'manual' | 'note';
    body: string;
  };
}

export interface OwnerContainer {
  id: string;
  homeId: string;
  name: string;
  kind: ContainerKind;
  x: number;
  z: number;
  ownerId: string;
  ownerName: string;
  town?: Town;
  lock?: [string, number];
  key?: string;
  /** При неудачной попытке взлома срабатывает самодельный звонок (мастерская Ёлки) */
  alarmOnFail?: boolean;
  /** Постоянное содержимое (Л) */
  fixed: Inv;
  /** ID уникальных лор-предметов ★ внутри fixed */
  loreItems: string[];
  /** Случайное из таблицы лута (С) */
  lootTable?: string;
  /** Встроенный или соседний тайник, видимый только при достаточном ВОС (или подсказке) */
  stash?: StashDef;
}

export interface TheftReaction {
  ownerId: string;
  ownerName: string;
  /** Если пусто — срабатывает на любой украденный лор-предмет из дома хозяина */
  itemIds: string[];
  /** Реплика хозяина на следующий игровой день */
  ownerLine: string;
  /** Слух в баре Варвары / салуне Ржавого Брода */
  barWho: string;
  barRumor: string;
  /** Флаги последствий (например, обида Ёлки в L07/L08) */
  penaltyFlags?: WorldFlags;
}

// ——— 11 ДОМОВ ПЕРСОНАЖЕЙ ———

export const CHARACTER_HOMES: CharacterHome[] = [
  // 1. Шериф Лаптев
  {
    id: 'home_laptev',
    hutId: 'iz_sheriff',
    ownerId: 'laptev',
    ownerName: 'Шериф Лаптев',
    title: 'Дом шерифа Лаптева «Отвес»',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 774, z: 4, w: 10, d: 8, h: 3.4, door: 'w', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Днём открыто; ночью — ключ шерифа или Взлом 50. Шериф спит чутко (ВОС 8).',
    layers: {
      look: 'Приёмная с доской «РАЗЫСКИВАЮТСЯ», решёткой-камерой и идеально заправленной армейской койкой.',
      personal: 'Две кружки на подоконнике — одна пустая для сына; детская машинка с вырезанным «КИР».',
      secret: 'Под половицей у буржуйки спрятана расписка Тёте Гайке о сделке на продажу бомбы 12 лет назад.',
    },
    partitions: [
      { x: 774.2, z: 2.2, w: 0.2, d: 3.8, h: 3.0, kind: 'wood' },
      { x: 772.2, z: 6.4, w: 3.2, d: 0.16, h: 2.8, kind: 'bars' },
      { x: 768.2, z: 1.5, w: 1.2, d: 2.2, h: 1.1, kind: 'stairs' },
    ],
    props: [
      { model: 'iron_bed', x: 777.2, z: 1.8, rot: Math.PI / 2, owner: 'laptev' },
      { model: 'wood_stove', x: 777.5, z: 4.5, owner: 'laptev' },
      { model: 'wanted_board', x: 771.2, z: 0.35, rot: 0, owner: 'laptev' },
      { model: 'poly:metal_office_desk', x: 771.6, z: 2.4, rot: -Math.PI / 2, owner: 'laptev' },
      { model: 'poly:vintage_radio_transceiver', x: 771.6, z: 2, y: 0.78, rot: -Math.PI / 2 },
      { model: 'poly:old_gas_mask', x: 769.5, z: 6.8, y: 1.4, rot: Math.PI / 2 },
      { model: 'poly:old_military_crate', x: 775.5, z: 7.2, rot: 0 },   // левее шкафчика: на прежнем месте ящик уходил в него
      { model: 'poly:desk_lamp_arm_01', x: 771.8, z: 2.8, y: 0.88, rot: 0.6 },
    ],
    containers: ['home_laptev_locker', 'home_laptev_desk', 'home_laptev_chest'],
  },

  // 2. Сестра Мирра
  {
    id: 'home_mirra',
    hutId: 'iz_chapel',
    ownerId: 'mirra',
    ownerName: 'Сестра Мирра',
    title: 'Келья Сестры Мирры',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 726, z: -18, w: 9, d: 8, h: 3.6, door: 'e', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Всегда открыто («Тишине нечего прятать»). В полдень на молитве Сторожа в часовне всё видят.',
    layers: {
      look: 'Серо-белая узкая келья, сотни свечей в банках и стена жестяных колокольчиков с именами умерших.',
      personal: '«Книга Тишины» за 80 лет и неотправленный ответ родной сестре — Матери Атома.',
      secret: 'В полом основании большого подсвечника — кусок ленты Зотова («…не будите…»).',
    },
    partitions: [
      { x: 725.2, z: -19.8, w: 0.18, d: 4.0, h: 2.8, kind: 'wood' },
    ],
    props: [
      { model: 'bells_wall', x: 721.8, z: -18, rot: Math.PI / 2, owner: 'mirra' },
      { model: 'candles_altar', x: 723.2, z: -20.8, rot: 0, owner: 'mirra' },
      { model: 'iron_bed', x: 723.2, z: -15.4, rot: 0, scale: 0.88, owner: 'mirra' },
      { model: 'poly:WoodenTable_03', x: 727.2, z: -20.6, rot: 0, scale: 0.75 },
      { model: 'poly:drawer_cabinet', x: 723.4, z: -17.6, rot: Math.PI / 2 },
      { model: 'poly:caged_hanging_light', x: 726, z: -18, y: 3.0 },
    ],
    containers: ['home_mirra_chest', 'home_mirra_nightstand'],
  },

  // 3. Варвара Кнут
  {
    id: 'home_varvara',
    hutId: 'iz_bar',
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    title: 'Бар «Последний звонок» и комнаты Варвары',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 726, z: 4, w: 12, d: 9, h: 3.4, door: 'e', kind: 'scrap' },
    hideRoofInside: true,
    entryRule: 'Бар открыт 16:00–04:00. Комнаты Варвары за стойкой — Взлом 50 или ключ из её кармана.',
    layers: {
      look: 'Купол радиотелескопа над стойкой из крыла вагона, проигрыватель, автомат с ситро и спальня с довоенной кроватью.',
      personal: 'Записки должников на гвоздях, запасная перчатка на протез и подзорная труба на площадь.',
      secret: 'В столе — копии отчётов Синдикату «Сияние»; в сломанном автомате с ситро — тайник бармена.',
    },
    partitions: [
      { x: 723.2, z: 4.2, w: 0.22, d: 5.4, h: 3.1, kind: 'scrap' },
    ],
    props: [
      { model: 'retro_fridge', x: 728.6, z: 7.4, rot: Math.PI, owner: 'varvara' },
      { model: 'turntable', x: 725.2, z: 6.2, y: 1.08, rot: 0, owner: 'varvara' },
      { model: 'cola_machine', x: 730.4, z: 0.6, rot: 0, owner: 'varvara' },
      { model: 'iron_bed', x: 721.6, z: 2.2, rot: Math.PI / 2, owner: 'varvara' },
      { model: 'wardrobe_50s', x: 720.8, z: 6.6, rot: Math.PI / 2, owner: 'varvara' },
      { model: 'tube_radio_50s', x: 722.2, z: 0.7, y: 0.46, rot: 0 },
      { model: 'poly:wooden_military_crate', x: 722.2, z: 0.7, rot: 0 }, // тумбочка у кровати: радио стоит на ящике, а не в воздухе
      { model: 'poly:metal_stool_01', x: 724.2, z: 4.2, rot: 0 },
      { model: 'poly:metal_stool_01', x: 725.8, z: 4.2, rot: 0.3 },
      { model: 'poly:metal_stool_01', x: 727.4, z: 4.2, rot: -0.2 },
      { model: 'poly:WoodenTable_03', x: 729, z: 2.2, rot: 0.1 },
      { model: 'poly:WoodenTable_03', x: 726.2, z: 1.4, rot: 0 },
      { model: 'poly:SchoolChair_01', x: 725.3, z: 1.4, rot: Math.PI / 2 },
      { model: 'poly:SchoolChair_01', x: 727.1, z: 1.4, rot: -Math.PI / 2 },
      { model: 'poly:Shelf_01', x: 724.4, z: 8.1, rot: 0 },
      { model: 'poly:Shelf_01', x: 726.6, z: 8.1, rot: 0 },
      { model: 'poly:wall_clock', x: 726, z: 8.2, y: 2.1, rot: Math.PI },
    ],
    containers: ['home_varvara_safe', 'home_varvara_fridge', 'home_varvara_desk', 'home_varvara_wardrobe'],
  },

  // 4. Мастер Ёлка
  {
    id: 'home_yolka',
    hutId: 'iz_workshop',
    ownerId: 'yolka',
    ownerName: 'Мастер Ёлка',
    title: 'Мастерская-спальня Ёлки',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 774, z: -18, w: 9, d: 8, h: 3.2, door: 'w', kind: 'scrap' },
    hideRoofInside: true,
    entryRule: 'Днём открыто; ночью самодельный замок Взлом 40 — при ошибке звенит звонок и будит Ёлку!',
    layers: {
      look: 'Верстак во всю стену, гамак под потолком, банки с надписями «болтики хорошие / плохие» и жестяная модель «Стрелы».',
      personal: 'Фотография родителей-сборщиков и тетрадь «Мои изобретения» (3 из 9 работают!).',
      secret: 'Плата пульта бомбы в носке под гамаком и тайное отделение в верстаке с чертежами.',
    },
    partitions: [
      { x: 774.6, z: -20.4, w: 3.4, d: 0.18, h: 2.4, kind: 'scrap' },
    ],
    props: [
      { model: 'hammock', x: 775.8, z: -20.8, y: 1.5, rot: 0, owner: 'yolka' },
      { model: 'strela_model', x: 773.5, z: -18, y: 2.6, rot: 0.4, owner: 'yolka' },
      { model: 'tube_radio_50s', x: 777.2, z: -16.8, y: 0.98, rot: -Math.PI / 2 },
      { model: 'poly:tool_cart', x: 772.4, z: -15.4, rot: 0.5 },
      { model: 'poly:propane_tank', x: 777.5, z: -14.8, rot: 0 },
      { model: 'poly:portable_generator', x: 771.2, z: -21, rot: Math.PI / 2 },
      { model: 'poly:Television_01', x: 777.2, z: -19.2, y: 0.96, rot: -Math.PI / 2 },
      { model: 'poly:metal_toolbox', x: 777.2, z: -18, y: 0.96, rot: 0.2 },
      { model: 'poly:steel_frame_shelves_03', x: 771, z: -14.6, rot: 0 },
    ],
    containers: ['home_yolka_chest', 'home_yolka_desk', 'home_yolka_crates'],
  },

  // 5. Аристарх Пыль
  {
    id: 'home_pyl',
    hutId: 'iz_shop',
    ownerId: 'pyl',
    ownerName: 'Аристарх Пыль',
    title: 'Лавка и подсобка Аристарха Пыля',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 728, z: -40, w: 9, d: 7, h: 3.0, door: 's', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Лавка открыта днём; подсобка — Взлом 45 или ключ из кармана Пыля.',
    layers: {
      look: 'Киоск с навесом «Купол-Строй», полки с жестяными сувенирами и тесная подсобка с раскладушкой.',
      personal: 'Мечта на стене — нарисованный с размахом план «Магазин Пыля, Гранд-Сити» и золотые зубы-заготовки.',
      secret: 'В мешке со «святыми осколками» спрятаны ножовка с бурыми пятнами и кирка Гаврилы — улика L03.',
    },
    partitions: [
      { x: 728, z: -41.4, w: 5.8, d: 0.2, h: 2.8, kind: 'wood' },
    ],
    props: [
      { model: 'iron_bed', x: 726.3, z: -42.9, rot: Math.PI / 2, scale: 0.8, owner: 'pyl' },   // вдоль стены: у прохода в подсобку (x 731) она его загораживала
      { model: 'wardrobe_50s', x: 724.4, z: -42.4, rot: 0, owner: 'pyl', boxed: true },
      { model: 'poly:steel_frame_shelves_03', x: 731.4, z: -38.6, rot: -Math.PI / 2 },
      { model: 'poly:cardboard_box_01', x: 724.8, z: -38.4, rot: 0.4 },
      { model: 'poly:wooden_military_crate', x: 729.4, z: -43.05, rot: 0 },   // к задней стене: подсобка 2 м, иначе ящик с сейфом перекрывали проход
      { model: 'poly:metal_tool_chest', x: 727.5, z: -43.1, rot: 0 },
    ],
    containers: ['home_pyl_safe', 'home_pyl_crates'],
  },

  // 6. Нюра «Марка»
  {
    id: 'home_nyura',
    hutId: 'iz_post',
    ownerId: 'nyura',
    ownerName: 'Нюра «Марка»',
    title: 'Почта Нюры «Марки»',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 772, z: -40, w: 9, d: 7, h: 3.0, door: 's', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Днём открыто; ночью Нюра спит в кресле у входа (пройти незаметно — Проворство 40).',
    layers: {
      look: 'Довоенное отделение связи, стена из 200 ячеек «до востребования», сортировочный стол и кресло-качалка.',
      personal: 'Запасная лыжа-протез и бесценный альбом довоенных марок; плакат «Пишите письма — им снова есть куда идти!».',
      secret: 'Примус с чайником для вскрытия конвертов над паром и тайные заметки под креслом-качалкой.',
    },
    partitions: [
      { x: 770.6, z: -40.2, w: 4.8, d: 0.2, h: 1.2, kind: 'wood' },
    ],
    props: [
      { model: 'post_wall', x: 772, z: -43.1, rot: 0, owner: 'nyura' },
      { model: 'primus_kettle', x: 769.2, z: -41.6, y: 0.82, rot: 0, owner: 'nyura' },
      { model: 'tube_radio_50s', x: 775.3, z: -42.2, y: 1, rot: -Math.PI / 2 },
      { model: 'poly:ArmChair_01', x: 769.2, z: -38.4, rot: 0.6 },
      { model: 'poly:metal_office_desk', x: 769.2, z: -41.6, rot: 0 },
      { model: 'poly:vintage_telephone_wall_clock', x: 768, z: -40, y: 1.5, rot: Math.PI / 2 },
      { model: 'poly:Shelf_01', x: 775.4, z: -39, rot: -Math.PI / 2 },
    ],
    containers: ['home_nyura_desk', 'home_nyura_chest'],
  },

  // 7. Кирилл (Школа и теплица)
  {
    id: 'home_kirill',
    hutId: 'iz_school',
    ownerId: 'kirill',
    ownerName: 'Кирилл',
    title: 'Угол летописца Кирилла в Школе',
    placeName: 'Изделие',
    town: 'izdelie',
    bounds: { x: 750, z: -44, w: 10, d: 7, h: 3.2, door: 's', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Днём открыто; вечером Кирилл сидит у костра у ворот — комната пустует.',
    layers: {
      look: 'Школьная доска с набросками Медногорска, стопки тетрадей, горшки с рассадой и узкая койка за перегородкой.',
      personal: 'Летопись Изделия, старый радиоприёмник для прослушивания «Волны» и схемы «Солнца-2».',
      secret: 'За школьной доской спрятан самодельный знак Ордена Стального Купола — Кирилл мечтает уйти в Орден.',
    },
    partitions: [
      { x: 752.2, z: -44.6, w: 0.18, d: 4.2, h: 2.6, kind: 'wood' },
    ],
    props: [
      { model: 'school_board', x: 748.6, z: -47.1, rot: 0, owner: 'kirill' },
      { model: 'iron_bed', x: 753.8, z: -45.4, rot: 0, scale: 0.88, owner: 'kirill' },
      { model: 'tube_radio_50s', x: 747.2, z: -44.8, y: 0.71, rot: 0.3 },
      { model: 'poly:WoodenTable_03', x: 747.2, z: -44.8, rot: 0, scale: 0.85 },
      { model: 'poly:SchoolChair_01', x: 747.2, z: -43.6, rot: Math.PI },
      { model: 'poly:potted_plant_02', x: 753.5, z: -41.6, rot: 0 },
      { model: 'poly:potted_plant_02', x: 746.2, z: -41.6, rot: 1.2 },
    ],
    containers: ['home_kirill_chest', 'home_kirill_desk'],
  },

  // 8. Староста Агафья (Сухой Ключ)
  {
    id: 'home_agafya',
    hutId: 'k_elder',
    ownerId: 'agafya',
    ownerName: 'Староста Агафья',
    title: 'Изба старосты Агафьи',
    placeName: 'Сухой Ключ',
    town: 'klyuch',
    bounds: { x: 335, z: 564, w: 10, d: 8, h: 3.4, door: 'n', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Днём открыто (Агафья часто на крыльце или у колодца); сундук с приданым — Взлом 30.',
    layers: {
      look: 'Уютная деревенская изба с перегородкой горницы, иконой-ракетой в углу и самоваром из снарядной гильзы.',
      personal: 'Сундук с приданым и довоенная лента «Аллея Первоклассников» с детскими подписями 2077 года.',
      secret: 'В двойном дне самовара из гильзы — медальон приёмной матери, связывающий Агафью с Бабкой Зоей из «Ковчега».',
    },
    partitions: [
      { x: 333.2, z: 565.4, w: 0.2, d: 4.4, h: 2.9, kind: 'wood' },
    ],
    props: [
      { model: 'samovar_shell', x: 335.4, z: 564.2, y: 0.71, rot: 0, owner: 'agafya' },
      { model: 'rocket_icon', x: 339.4, z: 567.4, y: 1.7, rot: -Math.PI * 0.75, owner: 'agafya' },
      { model: 'iron_bed', x: 331.4, z: 566.2, rot: Math.PI / 2, owner: 'agafya' },
      { model: 'wardrobe_50s', x: 331.2, z: 562.4, rot: Math.PI / 2, owner: 'agafya' },
      { model: 'wood_stove', x: 338.4, z: 562.2, owner: 'agafya' },
      { model: 'poly:WoodenTable_03', x: 335.4, z: 564.2, rot: 0, scale: 0.85 },
      { model: 'poly:potted_plant_02', x: 338.6, z: 565.2, rot: 0.5 },
    ],
    containers: ['home_agafya_chest', 'home_agafya_wardrobe'],
  },

  // 9. Голова Тётя Гайка (Гора Мусора)
  {
    id: 'home_gaika',
    hutId: 'g_gaika',
    ownerId: 'gaika',
    ownerName: 'Голова Гайка',
    title: 'Дом Головы Тёти Гайки',
    placeName: 'Гора Мусора',
    town: 'gora',
    bounds: { x: 1364, z: 80, w: 9, d: 8, h: 3.2, door: 'n', kind: 'scrap' },
    hideRoofInside: true,
    entryRule: 'Днём открыто; сейф — Взлом 45 или ключ из кармана Гайки (она его щупает, когда врёт).',
    layers: {
      look: 'Собранный из листов железа кабинет с креслом-троном из автосиденья и витриной «лучшее со свалки».',
      personal: 'Ламповый приёмник, радиостанция, старый холодильник с круглыми углами и коллекция инструментов.',
      secret: 'В сейфе лежит вторая половина расписки шерифа Лаптева; под троном — чёрная касса Горы Мусора.',
    },
    partitions: [
      { x: 1362.4, z: 81.8, w: 0.2, d: 3.8, h: 2.8, kind: 'scrap' },
    ],
    props: [
      { model: 'car_throne', x: 1364.2, z: 82.6, rot: Math.PI, owner: 'gaika' },
      { model: 'scrap_showcase', x: 1367.6, z: 78.6, rot: -Math.PI / 2, owner: 'gaika' },
      { model: 'retro_fridge', x: 1360.6, z: 82.8, rot: Math.PI / 2, owner: 'gaika' },
      { model: 'tube_radio_50s', x: 1367.6, z: 83.2, y: 1.2, rot: Math.PI },
      { model: 'iron_bed', x: 1360.8, z: 78.8, rot: 0, scale: 0.9, owner: 'gaika' },
      { model: 'poly:metal_tool_chest', x: 1367.4, z: 81, rot: -Math.PI / 2 },
      { model: 'poly:industrial_wall_lamp', x: 1364, z: 83.7, y: 2.3, rot: Math.PI },
    ],
    containers: ['home_gaika_safe', 'home_gaika_showcase'],
  },

  // 10. Король Покрышек (Колесо) + рядом бокс Жгута
  {
    id: 'home_king',
    hutId: 'w_throne',
    ownerId: 'king',
    ownerName: 'Король Покрышек',
    title: 'Трон Короля Покрышек и бокс Жгута',
    placeName: 'Колесо',
    bounds: { x: 308, z: 0, w: 12, d: 12, h: 3.4, door: 'e', kind: 'scrap' },
    hideRoofInside: false,
    entryRule: 'Территория рейдеров (враждебно без прикрытия). Сундук Короля — Взлом 50 или ключ Короля.',
    layers: {
      look: 'Трон из покрышек, коллекция кубков из колпаков, трофейный проигрыватель и ржавый бокс-автобус Жгута рядом.',
      personal: 'Список «должников Изделия» с пометкой «сын шерифа — козырь» и тетрадь стихов Жгута.',
      secret: 'В пустом баке автобуса Жгута спрятана детская жестяная звезда шерифа — доказательство родства с Лаптевым.',
    },
    partitions: [
      { x: 304.2, z: -3.2, w: 0.25, d: 4.0, h: 2.6, kind: 'scrap' },
    ],
    props: [
      { model: 'hubcap_trophies', x: 305.5, z: -2.4, rot: Math.PI / 2, owner: 'king' },
      { model: 'turntable', x: 306.2, z: 4.8, y: 0.46, rot: 0.2 },
      { model: 'cola_machine', x: 304.6, z: 5.4, rot: Math.PI / 2 },
      { model: 'poly:rusted_wheel_rim_01', x: 306.8, z: -4.2, y: 0.22, rot: 0.4 },
      { model: 'poly:old_tyre', x: 309.5, z: -4.5, y: 0.3, rot: 0.8 },
      { model: 'poly:wooden_military_crate', x: 306.2, z: 4.8, rot: 0.2 },
    ],
    containers: ['home_king_chest', 'home_zhgut_box'],
  },

  // 11. Картограф Евсей (Ржавый Брод)
  {
    id: 'home_evsey',
    hutId: 'rf_evsey',
    ownerId: 'evsey',
    ownerName: 'Картограф Евсей',
    title: 'Походный фургон и стена карт Евсея',
    placeName: 'Ржавый Брод',
    bounds: { x: 495.2, z: -284, w: 5.2, d: 6.4, h: 2.8, door: 'e', kind: 'hut' },
    hideRoofInside: true,
    entryRule: 'Открыто днём у прилавков моста; сундук с картами сокровищ — Взлом 35.',
    layers: {
      look: 'Настенная карта всей долины с цветными булавками, походный столик, теодолит и самодельный глобус из хлама.',
      personal: 'Три карты-сокровищницы, компасы и тубусы с чертежами старых дорог Медногорска.',
      secret: 'Старая карта Ордена Стального Купола с пометками «стереть» и схема тайного брода через Медянку.',
    },
    partitions: [
      { x: 493.1, z: -284, w: 0.2, d: 4.6, h: 2.5, kind: 'wood' },
    ],
    props: [
      { model: 'evsey_map_wall', x: 493.35, z: -284.0, rot: Math.PI / 2, owner: 'evsey' },
      { model: 'theodolite_globe', x: 494.6, z: -286.1, rot: 0.3, owner: 'evsey' },
      { model: 'tube_radio_50s', x: 494.2, z: -281.8, y: 0.6, rot: Math.PI / 2 },
      { model: 'poly:WoodenTable_03', x: 494.3, z: -282.0, rot: Math.PI / 2, scale: 0.72 },
      { model: 'poly:desk_lamp_arm_01', x: 494.4, z: -282.4, y: 0.69, rot: 0.5 },
      { model: 'poly:cardboard_box_01', x: 493.8, z: -286.4, rot: 0.2 },
    ],
    containers: ['home_evsey_desk', 'home_evsey_chest'],
  },
];

// ——— ХОЗЯЙСКИЕ КОНТЕЙНЕРЫ И ТАЙНИКИ ПО ВОСПРИЯТИЮ ———

export const OWNER_CONTAINERS: OwnerContainer[] = [
  // 1. Лаптев
  {
    id: 'home_laptev_locker',
    homeId: 'home_laptev',
    name: 'Шкафчик «Конфискат» Лаптева',
    kind: 'locker',
    x: 776.7,
    z: 6.4,
    ownerId: 'laptev',
    ownerName: 'Шериф Лаптев',
    town: 'izdelie',
    lock: ['Взлом', 45],
    key: 'laptev_key',
    fixed: { revolver44: 1, ammo44: 18, chem: 2, radshield: 1 },
    loreItems: [],
    lootTable: 'militia',
  },
  {
    id: 'home_laptev_desk',
    homeId: 'home_laptev',
    name: 'Стол приёмной Лаптева',
    kind: 'desk',
    x: 771.6,
    z: 2.4,
    ownerId: 'laptev',
    ownerName: 'Шериф Лаптев',
    town: 'izdelie',
    fixed: { laptev_logbook: 1, caps: 30 },
    loreItems: ['laptev_logbook'],
  },
  {
    id: 'home_laptev_chest',
    homeId: 'home_laptev',
    name: 'Сундук у койки Лаптева',
    kind: 'chest',
    x: 777,
    z: 3.1,
    ownerId: 'laptev',
    ownerName: 'Шериф Лаптев',
    town: 'izdelie',
    lock: ['Взлом', 30],
    fixed: { kir_toy_car: 1, laptev_son_photo: 1 },
    loreItems: ['kir_toy_car', 'laptev_son_photo'],
    stash: {
      perReq: 6,
      hint: 'Скрипучая половица прямо под печкой-буржуйкой.',
      x: 777.5,
      z: 4.7,
      y: 0.08,
      items: { laptev_receipt: 1, caps: 45 },
      loreItems: ['laptev_receipt'],
      caseEntry: {
        id: 'clue_laptev_receipt',
        caseId: 'l01',
        title: 'Расписка шерифа Тёте Гайке',
        kind: 'clue',
        body: '«Бомба — ваша за 3000 крышек, задаток получен. Т.Л.» — сделку 12 лет назад сорвала Сестра Мирра.',
      },
    },
  },

  // 2. Сестра Мирра
  {
    id: 'home_mirra_chest',
    homeId: 'home_mirra',
    name: 'Сундук Сторожей в келье Мирры',
    kind: 'chest',
    x: 723.4,
    z: -16.8,
    ownerId: 'mirra',
    ownerName: 'Сестра Мирра',
    town: 'izdelie',
    fixed: { watcher_robe: 1, silence_ribbon: 1, water: 2 },
    loreItems: ['watcher_robe'],
  },
  {
    id: 'home_mirra_nightstand',
    homeId: 'home_mirra',
    name: 'Тумбочка Сестры Мирры',
    kind: 'nightstand',
    x: 723.4,
    z: -18.2,
    ownerId: 'mirra',
    ownerName: 'Сестра Мирра',
    town: 'izdelie',
    fixed: { atom_sister_letter: 1 },
    loreItems: ['atom_sister_letter'],
    stash: {
      perReq: 6,
      hint: 'Полое основание большого подсвечника у алтаря свечей.',
      x: 723.2,
      z: -20.8,
      y: 0.55,
      items: { mirra_tape_strip: 1 },
      loreItems: ['mirra_tape_strip'],
      caseEntry: {
        id: 'clue_mirra_tape',
        caseId: 'l01',
        title: 'Обрывок ленты из подсвечника Мирры',
        kind: 'clue',
        body: 'Половина фразы Гордея Зотова из лючка бомбы: «…не будите…» — открывает короткий путь к «Солнцу-2».',
      },
    },
  },

  // 3. Варвара Кнут
  {
    id: 'home_varvara_safe',
    homeId: 'home_varvara',
    name: 'Сейф «Последнего звонка»',
    kind: 'safe',
    x: 722.6,
    z: 7.4,
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    town: 'izdelie',
    lock: ['Взлом', 60],
    fixed: { debtors_book: 1, caps: 260 },
    loreItems: ['debtors_book'],
  },
  {
    id: 'home_varvara_fridge',
    homeId: 'home_varvara',
    name: 'Довоенный холодильник бара',
    kind: 'fridge',
    x: 728.6,
    z: 7.4,
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    town: 'izdelie',
    fixed: { ice_sitro: 1, cola: 2, stew: 2 },
    loreItems: ['ice_sitro'],
    stash: {
      perReq: 6,
      hint: 'Внутри сломанного автомата с ситро у входа в бар — тайник бармена.',
      x: 730.4,
      z: 0.6,
      y: 0.85,
      items: { barman_love_note: 1, caps: 50 },
      loreItems: ['barman_love_note'],
    },
  },
  {
    id: 'home_varvara_desk',
    homeId: 'home_varvara',
    name: 'Стол у окна Варвары',
    kind: 'desk',
    x: 722,
    z: 0.8,
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    town: 'izdelie',
    lock: ['Взлом', 50],
    fixed: { syndicate_reports: 1, caps: 40 },
    loreItems: ['syndicate_reports'],
  },
  {
    id: 'home_varvara_wardrobe',
    homeId: 'home_varvara',
    name: 'Шкаф в спальне Варвары',
    kind: 'wardrobe',
    x: 720.8,
    z: 6.8,
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    town: 'izdelie',
    fixed: { prewar_dress: 1, servo: 1 },
    loreItems: ['prewar_dress'],
  },

  // 4. Мастер Ёлка
  {
    id: 'home_yolka_chest',
    homeId: 'home_yolka',
    name: 'Сундук под гамаком Ёлки',
    kind: 'chest',
    x: 775.8,
    z: -20.8,
    ownerId: 'yolka',
    ownerName: 'Мастер Ёлка',
    town: 'izdelie',
    lock: ['Взлом', 40],
    alarmOnFail: true,
    fixed: { yolka_board: 1, yolka_parents_photo: 1 },
    loreItems: ['yolka_board', 'yolka_parents_photo'],
  },
  {
    id: 'home_yolka_desk',
    homeId: 'home_yolka',
    name: 'Верстак и тетрадь Ёлки',
    kind: 'desk',
    x: 776.5,
    z: -18,
    ownerId: 'yolka',
    ownerName: 'Мастер Ёлка',
    town: 'izdelie',
    fixed: { yolka_notebook: 1, elec: 2, pins: 3 },
    loreItems: ['yolka_notebook'],
    stash: {
      perReq: 7,
      hint: 'Потайной ящик снизу верстака, помеченный мелком «СЕКРЕТНО!».',
      x: 777,
      z: -16.2,
      y: 0.45,
      items: { yolka_blueprints: 1, copper: 4, fuse: 2 },
      loreItems: ['yolka_blueprints'],
    },
  },
  {
    id: 'home_yolka_crates',
    homeId: 'home_yolka',
    name: 'Ящики «хлам» в мастерской Ёлки',
    kind: 'crate',
    x: 772.4,
    z: -15.4,
    ownerId: 'yolka',
    ownerName: 'Мастер Ёлка',
    town: 'izdelie',
    fixed: { screw: 6, spring: 4, tape: 2, steel: 4 },
    loreItems: [],
  },

  // 5. Аристарх Пыль
  {
    id: 'home_pyl_safe',
    homeId: 'home_pyl',
    name: 'Сейф в подсобке Пыля',
    kind: 'safe',
    x: 727.5,
    z: -42.85,   // точка E чуть перед сейфом: сам он у стены
    ownerId: 'pyl',
    ownerName: 'Аристарх Пыль',
    town: 'izdelie',
    lock: ['Взлом', 50],
    fixed: { caps: 300, gold_teeth_blanks: 1 },
    loreItems: ['gold_teeth_blanks'],
  },
  {
    id: 'home_pyl_crates',
    homeId: 'home_pyl',
    name: 'Складские ящики и мешки Пыля',
    kind: 'crate',
    x: 729.4,
    z: -42.85,
    ownerId: 'pyl',
    ownerName: 'Аристарх Пыль',
    town: 'izdelie',
    lock: ['Взлом', 45],
    fixed: { fake_shard: 2, tape_spool: 1, clock: 1 },
    loreItems: [],
    stash: {
      perReq: 6,
      hint: 'На самом дне мешка со «святыми осколками» что-то тяжёлое и железное.',
      x: 724.8,
      z: -38.4,
      y: 0.35,
      items: { gavrila_pickaxe: 1 },
      loreItems: ['gavrila_pickaxe'],
      caseEntry: {
        id: 'clue_gavrila_pickaxe',
        caseId: 'l03',
        title: 'Ножовка и кирка Гаврилы из мешка Пыля',
        kind: 'clue',
        body: 'Главная улика дела L03 «Суд в воронке»: Пыль сам пилит обшивку бомбы по ночам.',
      },
    },
  },

  // 6. Нюра «Марка»
  {
    id: 'home_nyura_desk',
    homeId: 'home_nyura',
    name: 'Стол начальника почты',
    kind: 'desk',
    x: 769.2,
    z: -41.6,
    ownerId: 'nyura',
    ownerName: 'Нюра «Марка»',
    town: 'izdelie',
    fixed: { mednogorsk_stamp: 1, prewar_letter: 1 },
    loreItems: ['mednogorsk_stamp'],
  },
  {
    id: 'home_nyura_chest',
    homeId: 'home_nyura',
    name: 'Личный сундук Нюры «Марки»',
    kind: 'chest',
    x: 775,
    z: -39.2,
    ownerId: 'nyura',
    ownerName: 'Нюра «Марка»',
    town: 'izdelie',
    lock: ['Взлом', 30],
    fixed: { nyura_stamp_album: 1, cloth: 2 },
    loreItems: ['nyura_stamp_album'],
    stash: {
      perReq: 6,
      hint: 'Скрытый свёрток под сиденьем кресла-качалки Нюры.',
      x: 769.2,
      z: -38.4,
      y: 0.22,
      items: { nyura_steam_notes: 1, caps: 35 },
      loreItems: ['nyura_steam_notes'],
    },
  },

  // 7. Кирилл
  {
    id: 'home_kirill_chest',
    homeId: 'home_kirill',
    name: 'Сундук летописца Кирилла',
    kind: 'chest',
    x: 753.8,
    z: -43.8,
    ownerId: 'kirill',
    ownerName: 'Кирилл',
    town: 'izdelie',
    fixed: { kirill_chronicle: 1, caps: 20, bandage: 1 },
    loreItems: ['kirill_chronicle'],
  },
  {
    id: 'home_kirill_desk',
    homeId: 'home_kirill',
    name: 'Парта Кирилла в Школе',
    kind: 'desk',
    x: 747.2,
    z: -44.8,
    ownerId: 'kirill',
    ownerName: 'Кирилл',
    town: 'izdelie',
    fixed: { clock: 1, pins: 2 },
    loreItems: [],
    stash: {
      perReq: 6,
      hint: 'За деревянной школьной доской приклеен изолентой свёрток.',
      x: 748.6,
      z: -47,
      y: 1.25,
      items: { kirill_order_badge: 1 },
      loreItems: ['kirill_order_badge'],
    },
  },

  // 8. Староста Агафья (Сухой Ключ)
  {
    id: 'home_agafya_chest',
    homeId: 'home_agafya',
    name: 'Сундук с приданым Агафьи',
    kind: 'chest',
    x: 337.5,
    z: 566.2,
    ownerId: 'agafya',
    ownerName: 'Староста Агафья',
    town: 'klyuch',
    lock: ['Взлом', 30],
    fixed: { first_grade_ribbon: 1, caps: 80, stim: 1 },
    loreItems: ['first_grade_ribbon'],
    stash: {
      perReq: 7,
      hint: 'Двойное дно самовара из снарядной гильзы на столе.',
      x: 335.4,
      z: 564.2,
      y: 1.05,
      items: { zoya_locket: 1 },
      loreItems: ['zoya_locket'],
      caseEntry: {
        id: 'clue_zoya_locket',
        caseId: 'l06',
        title: 'Медальон из самовара Агафьи',
        kind: 'clue',
        body: 'Старое фото девочки у «Ковчега» — Агафья не знает, что под её деревней живёт её прабабка Бабка Зоя.',
      },
    },
  },
  {
    id: 'home_agafya_wardrobe',
    homeId: 'home_agafya',
    name: 'Шкаф в горнице Агафьи',
    kind: 'wardrobe',
    x: 331.2,
    z: 562.4,
    ownerId: 'agafya',
    ownerName: 'Староста Агафья',
    town: 'klyuch',
    fixed: { water: 2, cloth: 3, bandage: 2 },
    loreItems: [],
  },

  // 9. Голова Тётя Гайка (Гора Мусора)
  {
    id: 'home_gaika_safe',
    homeId: 'home_gaika',
    name: 'Сейф Головы Тёти Гайки',
    kind: 'safe',
    x: 1367.6,
    z: 82.4,
    ownerId: 'gaika',
    ownerName: 'Голова Гайка',
    town: 'gora',
    lock: ['Взлом', 45],
    key: 'safe_key',
    fixed: { gaika_receipt_half: 1, caps: 150, elec: 2 },
    loreItems: ['gaika_receipt_half'],
    stash: {
      perReq: 6,
      hint: 'Под сиденьем кресла-трона из автомобильного кресла спрятан железный ящичек.',
      x: 1364.2,
      z: 82.6,
      y: 0.3,
      items: { gaika_secret_ledger: 1, caps: 120 },
      loreItems: ['gaika_secret_ledger'],
    },
  },
  {
    id: 'home_gaika_showcase',
    homeId: 'home_gaika',
    name: 'Витрина «Лучшее со свалки»',
    kind: 'locker',
    x: 1367.6,
    z: 78.6,
    ownerId: 'gaika',
    ownerName: 'Голова Гайка',
    town: 'gora',
    fixed: { servo: 1, tube_radio: 1 },
    loreItems: [],
    lootTable: 'loader',
  },

  // 10. Король Покрышек + бокс Жгута (Колесо)
  {
    id: 'home_king_chest',
    homeId: 'home_king',
    name: 'Сундук у трона Короля Покрышек',
    kind: 'chest',
    x: 305.6,
    z: 7.9,
    ownerId: 'king',
    ownerName: 'Король Покрышек',
    lock: ['Взлом', 50],
    key: 'king_key',
    fixed: { wheel_debtors_list: 1, caps: 200, shell12: 16 },
    loreItems: ['wheel_debtors_list'],
    stash: {
      perReq: 6,
      hint: 'В пустом бензобаке ржавого автобуса Жгута на краю двора что-то звякает.',
      x: 306.8,
      z: -4.2,
      y: 0.45,
      items: { zhgut_tin_star: 1 },
      loreItems: ['zhgut_tin_star'],
      caseEntry: {
        id: 'clue_zhgut_star',
        caseId: 'l09',
        title: 'Детская звезда-заготовка шерифа из автобуса Жгута',
        kind: 'clue',
        body: 'Точно такая же жесть из таблички «Медногорск-7», как у Лаптева. Прямое доказательство, что Жгут — его сын.',
      },
    },
  },
  {
    id: 'home_zhgut_box',
    homeId: 'home_king',
    name: 'Сундук в автобусе Жгута',
    kind: 'chest',
    x: 306.2,
    z: 4.8,
    ownerId: 'zhgut',
    ownerName: 'Жгут',
    lock: ['Взлом', 25],
    fixed: { zhgut_poems: 1, sawnoff: 1 },
    loreItems: ['zhgut_poems'],
  },

  // 11. Картограф Евсей (Ржавый Брод)
  {
    id: 'home_evsey_desk',
    homeId: 'home_evsey',
    name: 'Походный столик Евсея',
    kind: 'desk',
    x: 494.3,
    z: -282.0,
    ownerId: 'evsey',
    ownerName: 'Картограф Евсей',
    fixed: { order_erased_map: 1 },
    loreItems: ['order_erased_map'],
  },
  {
    id: 'home_evsey_chest',
    homeId: 'home_evsey',
    name: 'Сундук чертежей Евсея',
    kind: 'chest',
    x: 493.8,
    z: -286.4,
    ownerId: 'evsey',
    ownerName: 'Картограф Евсей',
    lock: ['Взлом', 35],
    fixed: { evsey_treasure_map: 3, caps: 150 },
    loreItems: ['evsey_treasure_map'],
    stash: {
      perReq: 7,
      hint: 'В полом медном тубусе рядом с теодолитом — свёрнутая калька.',
      x: 494.6,
      z: -286.1,
      y: 0.9,
      items: { evsey_secret_route: 1, caps: 60 },
      loreItems: ['evsey_secret_route'],
    },
  },
];

// ——— РЕАКЦИИ ХОЗЯЕВ НА ПРОПАЖУ (СЛЕДУЮЩИЙ ИГРОВОЙ ДЕНЬ + СЛУХ В БАРЕ) ———

export const THEFT_REACTIONS: TheftReaction[] = [
  {
    ownerId: 'laptev',
    ownerName: 'Шериф Лаптев',
    itemIds: ['kir_toy_car', 'laptev_son_photo', 'laptev_receipt', 'laptev_logbook'],
    ownerLine: 'Кто-то шарил у моей койки. Пропали личные вещи сына… Если узнаю, что это синие — закона на вас не хватит.',
    barWho: 'Варвара Кнут',
    barRumor: 'Шериф Лаптев с утра черный как туча — говорит, из «Отвеса» пропала самая дорогая для него память. Ополчение на взводе.',
    penaltyFlags: { laptev_suspects_band: true },
  },
  {
    ownerId: 'mirra',
    ownerName: 'Сестра Мирра',
    itemIds: ['atom_sister_letter', 'mirra_tape_strip', 'watcher_robe'],
    ownerLine: 'В моей келье стало тише, чем должно… Кто-то взял то, что лежало при свечах. Тишина всё помнит.',
    barWho: 'Варвара Кнут',
    barRumor: 'В часовне переполох — у Мирры пропали письма и реликвия из подсвечника. Даже колокольчики сняли.',
    penaltyFlags: { mirra_saddened: true },
  },
  {
    ownerId: 'varvara',
    ownerName: 'Варвара Кнут',
    itemIds: ['debtors_book', 'syndicate_reports', 'prewar_dress', 'barman_love_note', 'ice_sitro'],
    ownerLine: 'Кто-то влез ко мне наверх и обчистил кабинет! Я найду, чьи это пальцы, и цена им будет — вдвое.',
    barWho: 'Бармен Сёма',
    barRumor: 'Слышали? В «Последнем звонке» обнесли саму Варвару Кнут! Говорят, ушла её книга должников — половина Изделия теперь пляшет.',
    penaltyFlags: { varvara_furious: true },
  },
  {
    ownerId: 'yolka',
    ownerName: 'Мастер Ёлка',
    itemIds: ['yolka_board', 'yolka_parents_photo', 'yolka_notebook', 'yolka_blueprints'],
    ownerLine: 'Вы украли из-под моего гамака?! Я думала, вы нормальные, а вы обычные воры! Больше не подходите к моей мастерской!',
    barWho: 'Варвара Кнут',
    barRumor: 'Ёлка в слезах и в ярости — кто-то обчистил её мастерскую и стащил плату с фото родителей. Теперь она всем говорит, что «синие» — воры.',
    penaltyFlags: { yolka_angry: true, yolka_refuses_help: true },
  },
  {
    ownerId: 'pyl',
    ownerName: 'Аристарх Пыль',
    itemIds: ['gavrila_pickaxe', 'gold_teeth_blanks'],
    ownerLine: 'Караул! Обокрали честного торговца! И из мешка моего пропало… то есть, ценный антиквариат пропал!',
    barWho: 'Варвара Кнут',
    barRumor: 'Пыль бегает по улице белый как мел — кто-то вывернул его подсобку. Больше всего он боится не за крышки, а за какой-то мешок.',
    penaltyFlags: { pyl_panicked: true },
  },
  {
    ownerId: 'nyura',
    ownerName: 'Нюра «Марка»',
    itemIds: ['nyura_stamp_album', 'mednogorsk_stamp', 'nyura_steam_notes'],
    ownerLine: 'У старой почтальонши альбом марок утащить?! Да чтоб ваши письма сто лет в болоте лежали! Не будет вам почты!',
    barWho: 'Варвара Кнут',
    barRumor: 'На почте беда — у Нюры «Марки» пропали штемпель и альбом марок. Старуха так расстроилась, что закрыла окошко выдачи.',
    penaltyFlags: { nyura_offended: true },
  },
  {
    ownerId: 'kirill',
    ownerName: 'Кирилл',
    itemIds: ['kirill_chronicle', 'kirill_order_badge'],
    ownerLine: 'Мою летопись забрали… Я три года записывал каждый день Изделия. Зачем она ворам?!',
    barWho: 'Варвара Кнут',
    barRumor: 'Бедный Кирилл места себе не находит — кто-то вынес из школы его тетради и жестяной знак из-за доски.',
    penaltyFlags: { kirill_hurt: true },
  },
  {
    ownerId: 'agafya',
    ownerName: 'Староста Агафья',
    itemIds: ['first_grade_ribbon', 'zoya_locket'],
    ownerLine: 'В сундук мой влезли, да ещё и в самоваре рылись! Убирайтесь с глаз моих, пока я ополчению не велела стрелять!',
    barWho: 'Бармен Сёма',
    barRumor: 'Из Сухого Ключа караванщик приехал — говорит, у старосты Агафьи стащили довоенную ленту и медальон. Деревня вся на ушах.',
    penaltyFlags: { agafya_offended: true },
  },
  {
    ownerId: 'gaika',
    ownerName: 'Голова Гайка',
    itemIds: ['gaika_receipt_half', 'gaika_secret_ledger'],
    ownerLine: 'Кто-то вскрыл мой сейф на Горе Мусора. Бумага там лежала старая, с подписью… Вы ведь знаете, кто это, синие?',
    barWho: 'Бармен Сёма',
    barRumor: 'На Горе Мусора шухер: кто-то обнёс саму Голову Гайку! Она обещала триста крышек тому, кто найдёт пропавшую расписку.',
    penaltyFlags: { gaika_suspicious: true },
  },
  {
    ownerId: 'king',
    ownerName: 'Король Покрышек',
    itemIds: ['wheel_debtors_list'],
    ownerLine: 'Мой список должников увели прямо из-под трона! Найти вора и повесить на воротах вместо покрышки!',
    barWho: 'Бармен Сёма',
    barRumor: 'С Колеса доносятся крики — у Короля Покрышек увели главную тетрадь компромата на Изделие.',
    penaltyFlags: { king_furious: true },
  },
  {
    ownerId: 'zhgut',
    ownerName: 'Жгут',
    itemIds: ['zhgut_poems', 'zhgut_tin_star'],
    ownerLine: 'Ты залез в мой автобус?! Стихи — ладно, они для всех. Но жестяную звезду верни… она одна от отца осталась.',
    barWho: 'Бармен Сёма',
    barRumor: 'Говорят, рейдер-поэт с шоссе ищет свою тетрадь и какую-то детскую звезду. Даже стихи мелом писать бросил.',
    penaltyFlags: { zhgut_robbed: true },
  },
  {
    ownerId: 'evsey',
    ownerName: 'Картограф Евсей',
    itemIds: ['order_erased_map', 'evsey_treasure_map', 'evsey_secret_route'],
    ownerLine: 'Мои чертежи пропали! Двадцать лет я носил их на спине от Ордена, а обчистили прямо на мосту…',
    barWho: 'Бармен Сёма',
    barRumor: 'У картографа Евсея с моста стащили старую карту Ордена и схемы тайников. Старик теперь замок на рюкзак вешает.',
    penaltyFlags: { evsey_offended: true },
  },
];

// ============================================================================
// ПРЕДМЕТЫ ДОМОВ (HOMES_ITEMS)
// ============================================================================

export const HOMES_ITEMS: Record<string, ItemDef> = {
  // Лаптев
  laptev_logbook: { id: 'laptev_logbook', name: 'Журнал происшествий Лаптева', cat: 'key', w: 0.2, price: 0, desc: 'Двенадцать лет смешных и страшных случаев в Изделии, записанных ровным почерком.' },
  kir_toy_car: { id: 'kir_toy_car', name: 'Деревянная машинка «КИР»', cat: 'key', w: 0.1, price: 0, desc: 'Старая детская машинка с вырезанным на днище именем сына шерифа.' },
  laptev_son_photo: { id: 'laptev_son_photo', name: 'Выцветшее фото у каравана', cat: 'key', w: 0, price: 0, desc: 'Шериф Лаптев и мальчишка в слишком большом брезентовом плаще.' },
  laptev_receipt: { id: 'laptev_receipt', name: 'Расписка шерифа Тёте Гайке', cat: 'key', w: 0, price: 0, desc: '«Бомба — ваша за 3000, задаток получен. Т.Л.» — главная тайна Лаптева.' },
  // Мирра
  watcher_robe: { id: 'watcher_robe', name: 'Балахон Сторожа Тишины', cat: 'key', w: 1.0, price: 25, desc: 'Серый балахон-маскировка: в толпе Сторожей вас не заметят.' },
  atom_sister_letter: { id: 'atom_sister_letter', name: 'Письмо от Матери Атома', cat: 'key', w: 0, price: 0, desc: '«Сестра, вернись. Бомба зовёт тебя» и неотправленный ответ Мирры.' },
  mirra_tape_strip: { id: 'mirra_tape_strip', name: 'Обрывок ленты Зотова', cat: 'key', w: 0, price: 0, desc: 'Вытянут Миррой из лючка бомбы: «…не будите…». Ключ к короткому пути L01-В.' },
  // Варвара
  debtors_book: { id: 'debtors_book', name: '«Книга должников» Варвары', cat: 'key', w: 0.3, price: 0, desc: 'Кто, кому и сколько должен во всём Изделии. Можно вернуть должникам или продать Пылю.' },
  ice_sitro: { id: 'ice_sitro', name: 'Ситро «Полдень» со льдом', cat: 'aid', w: 1.0, price: 85, desc: 'Ледяная довоенная бутылка из бара Варвары: +50 ХП и чистый восторг.', heal: 50, healTime: 3 },
  syndicate_reports: { id: 'syndicate_reports', name: 'Отчёты Синдикату «Сияние»', cat: 'key', w: 0.1, price: 0, desc: 'Шифровки Варвары Кнут о положении дел в Изделии. Компромат для L04.' },
  prewar_dress: { id: 'prewar_dress', name: 'Довоенное платье 50-х', cat: 'junk', w: 0.8, price: 90, desc: 'Аккуратно зашитое платье довоенного фасона из спальни Варвары.' },
  barman_love_note: { id: 'barman_love_note', name: 'Любовная записка бармена', cat: 'key', w: 0, price: 0, desc: 'Тайная записка Варваре, спрятанная в сломанном автомате с ситро.' },
  // Ёлка
  yolka_parents_photo: { id: 'yolka_parents_photo', name: 'Фото родителей Ёлки', cat: 'key', w: 0, price: 0, desc: 'Двое сборщиков в касках у входа в «Солнце-2». Ёлка никогда не простит пропажу.' },
  yolka_notebook: { id: 'yolka_notebook', name: 'Тетрадь «Мои изобретения»', cat: 'key', w: 0.2, price: 0, desc: '9 изобретений Ёлки детским почерком — три из них реально работают!' },
  yolka_blueprints: { id: 'yolka_blueprints', name: 'Чертежи усилителя «Стрелы»', cat: 'key', w: 0.1, price: 0, desc: 'Потайные схемы из верстака Ёлки для починки монорельса.' },
  // Пыль
  gold_teeth_blanks: { id: 'gold_teeth_blanks', name: 'Золотые зубы-заготовки', cat: 'junk', w: 0.1, price: 140, desc: 'Собственная ювелирная работа Аристарха Пыля.' },
  gavrila_pickaxe: { id: 'gavrila_pickaxe', name: 'Ножовка и кирка Гаврилы', cat: 'key', w: 1.4, price: 0, desc: 'Ножовка с бурыми пятнами и кирка — главная улика суда в воронке (L03).' },
  // Нюра
  mednogorsk_stamp: { id: 'mednogorsk_stamp', name: 'Штемпель «Медногорск-7 23.10.2077»', cat: 'key', w: 0.2, price: 0, desc: 'Тяжёлый почтовый штемпель. Годится для подделки довоенных писем в L04.' },
  nyura_stamp_album: { id: 'nyura_stamp_album', name: 'Альбом марок Нюры', cat: 'key', w: 0.4, price: 0, desc: 'Самый ценный коллекционный предмет долины. Нюра собирала его сорок лет.' },
  nyura_steam_notes: { id: 'nyura_steam_notes', name: 'Заметки «над паром»', cat: 'key', w: 0.1, price: 0, desc: 'Сжатые выписки Нюры из чужих писем — кто с кем в сговоре по всей долине.' },
  // Кирилл
  kirill_chronicle: { id: 'kirill_chronicle', name: 'Летопись Изделия', cat: 'key', w: 0.3, price: 0, desc: 'Тетради Кирилла обо всём, что случилось в посёлке за последние годы.' },
  kirill_order_badge: { id: 'kirill_order_badge', name: 'Жестяной знак Ордена', cat: 'key', w: 0.1, price: 0, desc: 'Самодельная эмблема Ордена Стального Купола — тайная мечта Кирилла.' },
  // Агафья
  first_grade_ribbon: { id: 'first_grade_ribbon', name: 'Лента «Аллея Первоклассников»', cat: 'key', w: 0.1, price: 0, desc: 'Довоенная алая лента с подписями детей 2077 года из сундука Агафьи.' },
  zoya_locket: { id: 'zoya_locket', name: 'Медальон приёмной матери', cat: 'key', w: 0.1, price: 0, desc: 'Фото на крыльце «Ковчега» — доказательство родства Агафьи и Бабки Зои (L06).' },
  // Гайка
  gaika_receipt_half: { id: 'gaika_receipt_half', name: 'Вторая половина расписки шерифа', cat: 'key', w: 0, price: 0, desc: 'Оторванный край с подписью Тёти Гайки и печатью Горы Мусора.' },
  gaika_secret_ledger: { id: 'gaika_secret_ledger', name: 'Чёрная касса Горы Мусора', cat: 'key', w: 0.2, price: 0, desc: 'Скрытая бухгалтерия сделок с рейдерами и Союзом.' },
  // Король и Жгут
  wheel_debtors_list: { id: 'wheel_debtors_list', name: 'Список «должников Изделия»', cat: 'key', w: 0.1, price: 0, desc: 'Пометка красным карандашом: «сын шерифа — козырь против Лаптева».' },
  zhgut_poems: { id: 'zhgut_poems', name: 'Тетрадь стихов Жгута', cat: 'key', w: 0.2, price: 0, desc: 'Исписанная мелом и углём тетрадь. Можно отнести DJ Лёне — он прочтёт в эфире!' },
  zhgut_tin_star: { id: 'zhgut_tin_star', name: 'Детская звезда шерифа', cat: 'key', w: 0.1, price: 0, desc: 'Заготовка из таблички «Медногорск-7», сделанная отцом для Жгута в детстве. Шериф Лаптев в Изделии узнал бы её.' },
  chalk_stub: { id: 'chalk_stub', name: 'Огрызок школьного мела', cat: 'junk', w: 0.05, price: 2, desc: 'Им Жгут пишет стихи на покрышках и эстакаде.' },
  // Евсей
  order_erased_map: { id: 'order_erased_map', name: 'Карта Ордена с пометками «стереть»', cat: 'key', w: 0.1, price: 0, desc: 'Довоенная карта с красными крестами на народных названиях долины.' },
  evsey_treasure_map: { id: 'evsey_treasure_map', name: 'Карта-сокровищница Евсея', cat: 'key', w: 0.05, price: 45, desc: 'Отмечает старый тайник в долине Медногорска.' },
  evsey_secret_route: { id: 'evsey_secret_route', name: 'Калька тайного брода Медянки', cat: 'key', w: 0.05, price: 0, desc: 'Отмечена мель, по которой можно обойти заставы в обход моста.' },
  evsey_compass: { id: 'evsey_compass', name: 'Латунный компас Евсея', cat: 'junk', w: 0.1, price: 35, desc: 'Стрелка слегка дрожит в сторону Изделия.' },
};

// ============================================================================
// ТОЧКИ ВЗАИМОДЕЙСТВИЯ (HOMES_INTERACT)
// ============================================================================

export const HOMES_INTERACT: Interactable[] = [
  // Новые персонажи долины (П13)
  { id: 'evsey_map_board', name: 'Карта долины Евсея (осмотреть)', x: 493.8, z: -284, r: 2.2, hold: 0, stages: HUB_ST, place: true },
  { id: 'nyura_post_wall', name: 'Почтовые ячейки Нюры (200 писем)', x: 772, z: -42.5, r: 2.0, hold: 0.8, stages: SURF_ST, place: true, town: 'izdelie' },
  // Хозяйские контейнеры (П14)
  ...OWNER_CONTAINERS.map((c): Interactable => ({
    id: `home_box_${c.id}`,
    name: `${c.name} (${c.ownerName})`,
    x: c.x,
    z: c.z,
    r: 1.7,
    hold: 0,
    stages: SURF_ST,
    place: true,
    ...(c.town ? { town: c.town } : {}),
  })),
  // Тайники по Восприятию (П14)
  ...OWNER_CONTAINERS.filter((c) => !!c.stash).map((c): Interactable => ({
    id: `home_stash_${c.id}`,
    name: `Тайник: ${c.ownerName} (ВОС ${c.stash!.perReq}+)`,
    x: c.stash!.x,
    z: c.stash!.z,
    r: 1.6,
    hold: 0,
    stages: SURF_ST,
    place: true,
    ...(c.town ? { town: c.town } : {}),
  })),
];

// ============================================================================
// ДИАЛОГИ ПЕРСОНАЖЕЙ ДОЛИНЫ (HOMES_DIALOGS)
// ============================================================================

export const HOMES_DIALOGS: Record<string, Record<string, DlgNode>> = {
  evsey: {
    start: {
      who: 'Картограф Евсей',
      text: 'Вы зовёте это «Колесо», а на моей старой карте здесь — «Автоцентр „Прогресс“». Оба названия правильные. Оба — неправда. Я Евсей, рисую полную карту долины. Есть новости с дорог?',
      options: [
        { text: 'Покажи свою карту на стене — что сейчас в долине?', ok: 'show_map' },
        { text: 'У нас есть открытия (места, плёнки, находки). Купишь?', ok: 'sell_info' },
        { text: 'Продай слух — где в домах прячут самое интересное?', ok: 'rumor_ask' },
        { text: 'Почему ты ушёл из Ордена Стального Купола?', ok: 'order_past', needFlag: ['order_seen', 'order_pass', 'order_in'] },
        { text: 'До встречи, картограф.', ok: 'bye' },
      ],
    },
    show_map: {
      who: 'Картограф Евсей',
      text: 'Подходи ближе к щиту! Каждая булавка — дело ваших рук или весть с тракта. Чем больше узнаёте о долине, тем меньше белых пятен остаётся.',
      end: 'evsey_open_map',
    },
    sell_info: {
      who: 'Картограф Евсей',
      text: 'Открытия — это мой хлеб! Открой мою карту на стене и отметь, что вы видели: воронку Изделия, плёнки Медногорска, мозаики «Стрелы» или «Ковчег» — заплачу честно.',
      end: 'evsey_open_map',
    },
    rumor_ask: {
      who: 'Картограф Евсей',
      text: 'За двадцать пять — тридцать пять крышек подскажу пару тайников в домах долины. Я их сам не трогаю — писарь я, не вор. Загляни на мой щит, там все наводки.',
      end: 'evsey_open_map',
    },
    order_past: {
      who: 'Картограф Евсей',
      text: 'В Ордене велели стирать народные названия — оставить только номера объектов 2077 года. Я не стал. Если люди прозвали воронку «Изделием», значит, они в ней живут, а не помирают.',
      options: [
        { text: 'А старую карту с пометками «стереть» ты сохранил?', check: { skill: 'Красноречие', req: 35 }, ok: 'order_secret', fail: 'order_guard' },
        { text: 'Мудро. Покажи карту.', ok: 'show_map' },
      ],
    },
    order_secret: {
      who: 'Картограф Евсей',
      text: 'Глазастый ты… Лежит на моём столике. Только руками не тащи — я по ней сверяю, чего Орден больше всего боится вспомнить.',
      options: [{ text: 'Не тронем. Бывай.', ok: 'bye' }],
    },
    order_guard: {
      who: 'Картограф Евсей',
      text: 'Старые бумаги любят тишину. Заслужите доверие делами — тогда и поговорим.',
      options: [{ text: 'Договорились.', ok: 'bye' }],
    },
    bye: { who: 'Картограф Евсей', text: 'Идите с компасом и глядите под ноги — тропы меняются быстрее карт.', end: 'bye' },
  },

  zhgut: {
    start: {
      who: 'Жгут',
      text: '«Покрышка горит — значит, кто-то жил. / Пепел летит — значит, кто-то любил». Не дёргайтесь за стволы, синие. Я Жгут. На заставу я сам не лезу — просто сижу тут, на шоссе, и пишу мелом.',
      options: [
        { text: 'Рейдер, который пишет стихи? Необычно.', ok: 'poems' },
        { text: 'Ты с Колеса? Что задумал Король Покрышек?', ok: 'king' },
        { text: 'Постой… Ты похож на одного шерифа из Изделия.', needFlag: 'met_laptev', check: { skill: 'Красноречие', req: 40 }, ok: 'father_truth', fail: 'father_dodge' },
        { text: 'Бывай, поэт.', ok: 'bye' },
      ],
    },
    poems: {
      who: 'Жгут',
      text: 'Король держит меня «для духа» — перед налётом ору строчки громче выстрелов. А мне бы, чтоб их услышал кто-то ещё… В моём автобусе на Колесе лежит тетрадь. Если отнесёте её DJ Лёне — я ваш должник.',
      options: [
        { text: 'Если найдём тетрадь — передадим на радиовышку.', ok: 'poems_ok' },
        { text: 'Подумаем.', ok: 'bye' },
      ],
    },
    poems_ok: {
      who: 'Жгут',
      text: 'Автобус без колёс, у западной стены Колеса — весь в белых строчках. И да… если Король спросит, четвёртая строка не про него.',
      end: 'zhgut_poems_hint',
    },
    king: {
      who: 'Жгут',
      text: 'Король Покрышек хвастает, что держит Изделие за горло — какой-то «козырь» в его списке должников. Я догадываюсь, кто этот козырь… но уходить мне пока некуда.',
      options: [
        { text: 'Речь ведь о тебе и шерифе Лаптеве?', needFlag: 'met_laptev', ok: 'father_truth' },
        { text: 'Учтём. Береги себя.', ok: 'bye' },
      ],
    },
    father_truth: {
      who: 'Жгут',
      text: 'Тише ты… Да, Тимофей Лаптев — мой отец. После резни каравана я попал на Колесо мальчишкой, потому что там кормили. В баке моего автобуса до сих пор лежит жестяная звезда, которую он мне вырезал. Стыдно мне к нему идти.',
      options: [
        { text: 'Отец до сих пор держит для тебя вторую кружку на подоконнике.', ok: 'reconcile_hope' },
        { text: 'Тайну сохраним. Пока.', ok: 'bye' },
      ],
    },
    reconcile_hope: {
      who: 'Жгут',
      text: 'Вторую кружку?.. Чёрт, пыль в глаза попала. Если когда-нибудь найдёте ту детскую звезду и поговорите с ним — может, я и решусь зайти к воротам Изделия.',
      end: 'zhgut_secret_known',
    },
    father_dodge: {
      who: 'Жгут',
      text: 'В пустоши все на кого-то похожи, когда лицо в саже. Не выдумывай, путник.',
      options: [{ text: 'Ладно, не давлю.', ok: 'bye' }],
    },
    bye: { who: 'Жгут', text: 'Не сотрите строчки на камне, когда пойдёте дальше.', end: 'bye' },
  },

  nyura: {
    start: {
      who: 'Нюра «Марка»',
      text: 'Почта Изделия! Письма принимаем, сортируем, храним. У меня за спиной двести ячеек ещё с 23 октября 2077 года — каждая ждёт потомка. Письмо — оно как пуля: дошло, значит работает.',
      options: [
        { text: 'Расскажи про 200 довоенных писем.', ok: 'letters_200' },
        { text: 'Зачем у тебя на столе всё время кипит чайник на примусе?', check: { skill: 'Красноречие', req: 40 }, ok: 'steam_secret', fail: 'steam_dodge' },
        { text: 'Что это за старый штемпель и альбом марок?', ok: 'album' },
        { text: 'Хорошо, зайду ещё.', ok: 'bye' },
      ],
    },
    letters_200: {
      who: 'Нюра «Марка»',
      text: 'Вытащила их из подвала Медногорска тридцать лет назад, ещё на обеих ногах. Кто-то пишет невесте, кто-то в Синдикат, кто-то про «Солнце-2». Без моего разрешения в ячейки не лезьте — обижусь на весь посёлок!',
      options: [
        { text: 'Будем уважать почтовую тайну.', ok: 'bye' },
      ],
    },
    steam_secret: {
      who: 'Нюра «Марка»',
      text: 'Ох, глазастый внучек… Я не читаю чужие письма. Я их помню. Над паром клей отходит чисто — зато я знаю, кто в долине врёт, а кто правду бережёт. Но никому ни слова!',
      options: [
        { text: 'Тайна почты — святое. А про Варвару или шерифа ничего не скажешь?', ok: 'steam_hint' },
        { text: 'Могила, Нюра.', ok: 'bye' },
      ],
    },
    steam_hint: {
      who: 'Нюра «Марка»',
      text: 'Варвара Кнут до сих пор шлёт шифровки на север — конверты тяжёлые, сургуч чужой. А у Лаптева душа болит не за бомбу, а за пропавшего сына. Вот и всё, больше не выпытаешь!',
      end: 'nyura_steam_hint',
    },
    steam_dodge: {
      who: 'Нюра «Марка»',
      text: 'Чаю попить старухе нельзя, что ли? Лыжа ноет к дождю — вот и греюсь.',
      options: [{ text: 'Понял, не мешаю.', ok: 'bye' }],
    },
    album: {
      who: 'Нюра «Марка»',
      text: 'Штемпель «Медногорск-7 23.10.2077» — рабочий, а альбом марок — вся моя жизнь. Не продаётся ни за какие крышки, и не дай бог кто тронет!',
      options: [{ text: 'Береги его, Нюра.', ok: 'bye' }],
    },
    bye: { who: 'Нюра «Марка»', text: 'Без марки письмо не полетит! Заходите ещё.', end: 'bye' },
  },
};

// ——— Утилиты для поиска домов, контейнеров и проверки положения внутри дома ———

export const homeById = (id: string) => CHARACTER_HOMES.find((h) => h.id === id);
export const containerById = (id: string) => OWNER_CONTAINERS.find((c) => c.id === id);
export const theftReactionFor = (ownerId: string, itemId?: string) =>
  THEFT_REACTIONS.find((r) => r.ownerId === ownerId && (!itemId || r.itemIds.length === 0 || r.itemIds.includes(itemId)))
  ?? THEFT_REACTIONS.find((r) => r.ownerId === ownerId);

/** Столкновения перегородок домов: картинка (HomesInteriors.tsx) и столкновения берутся из одних и тех же partitions.
 *  Раньше перегородки только рисовались — сквозь них проходили (найдено npm run check:world). */
export const HOME_PARTITION_BOXES = CHARACTER_HOMES.flatMap(h => h.partitions.map(p => ({
  x: p.x, z: p.z, w: Math.max(p.w, 0.12), d: Math.max(p.d, 0.12), h: p.h,
  // 'prop': рисует только HomesInteriors.tsx; с 'wall'/'cage'/'crate' их ещё раз рисовал Surface.tsx — белая стена поверх досок и решётки
  kind: 'prop' as BoxKind,
})));

/** Мебель домов, что стоит на полу: ширина вдоль своей оси X, глубина, высота (размеры как в HomesInteriors.tsx).
 *  Раньше её только рисовали — холодильник, шкаф, кровать и витрины проходили насквозь (npm run check:world). */
const HOME_PROP_SIZE: Partial<Record<string, [number, number, number]>> = {
  retro_fridge: [0.78, 0.68, 1.6], cola_machine: [0.92, 0.72, 2.2], iron_bed: [1.06, 2.02, 0.75], wardrobe_50s: [1.18, 0.56, 2],
  wood_stove: [0.62, 0.62, 1], candles_altar: [1.2, 0.6, 0.7], car_throne: [1, 0.85, 1.4], scrap_showcase: [1.6, 0.55, 1.8],
  hubcap_trophies: [2, 0.38, 1.5], post_wall: [3.4, 0.22, 2.5],
  // модели Poly Haven: размеры по рамке файла, без них сквозь стол, шкаф и генератор проходили насквозь
  'poly:WoodenTable_03': [1.33, 0.57, 0.83], 'poly:metal_office_desk': [2, 0.95, 0.79], 'poly:drawer_cabinet': [1.14, 0.49, 1.88],
  'poly:Shelf_01': [1, 0.4, 2.08], 'poly:steel_frame_shelves_03': [2.4, 0.72, 2.31], 'poly:metal_tool_chest': [0.69, 0.41, 0.65],
  'poly:tool_cart': [1.28, 0.75, 0.96], 'poly:portable_generator': [0.81, 0.56, 0.58], 'poly:wooden_military_crate': [1.24, 0.52, 0.46],
  'poly:old_military_crate': [1.81, 1, 0.3],
};
export const HOME_PROP_BOXES = CHARACTER_HOMES.flatMap(h => h.props.flatMap(p => {
  const s = HOME_PROP_SIZE[p.model]; if (!s || p.boxed) return [];
  const k = p.scale ?? 1, c = Math.abs(Math.cos(p.rot ?? 0)), n = Math.abs(Math.sin(p.rot ?? 0)), w = s[0] * k, d = s[1] * k;
  return [{ x: p.x, z: p.z, w: w * c + d * n, d: w * n + d * c, h: (p.y ?? 0) + s[2] * k, kind: 'prop' as BoxKind }];
}));

/** Находится ли точка (x, z) внутри одного из 11 домов персонажей */
export function homeAt(x: number, z: number): CharacterHome | null {
  for (const h of CHARACTER_HOMES) {
    const b = h.bounds;
    if (Math.abs(x - b.x) <= b.w / 2 && Math.abs(z - b.z) <= b.d / 2) return h;
  }
  return null;
}

// ——— Типы синхронизации и сохранения для HomesController / HomesHud ———

export interface TheftRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  containerId: string;
  items: string[];
  stolenDay: number;
  stolenMin: number;
  noticed: boolean;
  by: string;
}

export interface BarRumorEntry {
  id: string;
  who: string;
  text: string;
  day: number;
  ownerId?: string;
}

export interface HomesSave {
  thefts: TheftRecord[];
  lootedContainers: string[];
  lootedStashes: string[];
  discoveredStashes: string[];
  soldDiscoveries: string[];
  boughtRumors: string[];
  rumors: BarRumorEntry[];
  /** начатые сундуки и тайники: что осталось внутри */
  rest?: Record<string, Record<string, number>>;
}

export interface MsgHomesView {
  openPanel: { kind: 'map' } | { kind: 'container'; containerId: string } | null;
  playerPer: number;
  mapPins: EvseyMapPinView[];
  soldDiscoveries: string[];
  boughtRumors: string[];
  lootedContainers: string[];
  lootedStashes: string[];
  visibleStashes: string[];
  noticedThefts: { ownerId: string; ownerName: string; ownerLine: string; barWho: string; barRumor: string }[];
  rumors: BarRumorEntry[];
}
