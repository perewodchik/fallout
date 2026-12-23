// Механика 7 (M6.5): «Письма» — переиспользуемый модуль (L04 «Почта Пустоши» + постоянная «маленькая политика»).
// 12 живых писем, 20 проработанных довоенных писем (10 из них «с ответом») + детерминированный генератор
// шаблонных адресов для остальных 180 (итого 200 довоенных). Действия: доставить, вскрыть над паром, подделать, сжечь.
// Последствия приходят через 1–3 игровых дня через очередь Legends.delayed.
// Документы: docs/missions/l04-wasteland-post.md, docs/systems/legends-mechanics.md#7-письма
import { S } from '../stages.ts';
import type { Interactable } from '../mission.ts';
import type { WorldFlags } from './flags.ts';

export const MAILBAG_CAPACITY = 10;
export const PREWAR_TOTAL = 200;
export const PREWAR_VAN_MILESTONE = 50;

export type LetterAction = 'deliver' | 'steam' | 'forge' | 'burn';

export interface LetterEffect {
  /** Задержка срабатывания в игровых днях (1–3) */
  delayDays: number;
  setFlags?: WorldFlags;
  say?: { who: string; text: string };
  journalText: string;
  xp?: number;
  caps?: number;
}

export interface ForgeVariant {
  id: string;
  label: string;
  text: string;
  effect: LetterEffect;
}

export interface LivingLetter {
  id: string;
  from: string;
  fromId: string;
  to: string;
  toId: string;
  place: string;
  /** Координаты адресата / ящика доставки */
  x: number;
  z: number;
  /** Срок доставки (в игровых днях, ориентир) */
  deadlineDays: number;
  subject: string;
  text: string;
  sealed: boolean;
  /** Требуемый навык для подделки (по умолчанию Наука 40; для письма Луки — Красноречие 30) */
  forgeSkill?: { skill: string; req: number };
  /** Нужен ли образец почерка отправителя */
  needsSample?: boolean;
  /** Если вскрыть письмо над паром — какие флаги-компромат открываются сразу */
  steamFlags?: WorldFlags;
  steamNote?: string;
  forgedVariants: [ForgeVariant, ForgeVariant, ForgeVariant];
  effects: {
    delivered: LetterEffect;
    burned: LetterEffect;
  };
}

export interface PrewarLetterItem {
  /** Номер 1..200 */
  num: number;
  id: string;
  from: string;
  to: string;
  /** Довоенная улица Медногорска */
  oldAddress: string;
  /** Перевод картографа Евсея в нынешнюю локацию долины */
  modernPlace: string;
  x: number;
  z: number;
  text: string;
  /** Письмо «с ответом»: в ящике лежит неотправленный ответ 2077 года */
  hasReply?: boolean;
  replyText?: string;
}

export interface MailLetterState {
  id: string;
  kind: 'living' | 'prewar';
  prewarNum?: number;
  sealed: boolean;
  steamed: boolean;
  steamBotched: boolean;
  forgedIdx: number | null;
  holderId?: string;
  status: 'in_bag' | 'delivered' | 'burned';
  deliveredDay?: number;
}

export interface MailConsequenceEntry {
  id: string;
  letterId: string;
  title: string;
  action: LetterAction;
  day: number;
  text: string;
  resolved: boolean;
}

export interface MailState {
  active: boolean;
  bag: MailLetterState[];
  completedLiving: string[];
  completedPrewar: number[];
  burned: string[];
  journal: MailConsequenceEntry[];
  /** Собранные образцы почерка (fromId) для подделки */
  handwritingSamples: string[];
  vanUnlocked: boolean;
  stampUnlocked: boolean;
}

export interface MsgMail {
  open: boolean;
  state: MailState;
  nearCampfire: boolean;
  atNyura: boolean;
  bagDetails: {
    entry: MailLetterState;
    title: string;
    from: string;
    to: string;
    place: string;
    x: number;
    z: number;
    text: string | null;
    sealed: boolean;
    forgedVariants?: { id: string; label: string; text: string }[];
    forgeReq?: string;
    hasSample?: boolean;
    canDeliverHere: boolean;
  }[];
  availableLiving: { id: string; from: string; to: string; place: string; subject: string }[];
  nextPrewarBatch: { num: number; id: string; oldAddress: string; modernPlace: string; from: string; to: string }[];
}

/** Точка Нюры «Марки» в Изделии (совпадает с IZDELIE_DWELLERS в izdelie.ts) */
export const L04_NYURA_POINT = {
  id: 'nyura',
  name: 'Нюра «Марка»',
  x: 772,
  z: -41.5,
  postOffice: 'Почта Изделия',
} as const;

/** 12 живых писем долины (L04 «Почта Пустоши») */
export const LIVING_LETTERS: LivingLetter[] = [
  {
    id: 'live_zhgut_laptev',
    from: 'Жгут (Колесо)',
    fromId: 'zhgut',
    to: 'Шериф Лаптев',
    toId: 'laptev',
    place: 'Изделие · участок шерифа',
    x: 767.2, z: 4,
    deadlineDays: 5,
    subject: 'Свёрнутый листок в саже',
    text: '«Отец, я жив. Я с ними, на Колесе. Пишу стихи на покрышках, чтобы не сойти с ума. Прости меня — я не смел показаться тебе на глаза.»',
    sealed: true,
    needsSample: true,
    steamFlags: { knows_zhgut_is_laptev_son: true },
    steamNote: 'Жгут с Колеса — пропавший сын шерифа Лаптева!',
    forgedVariants: [
      {
        id: 'dead',
        label: 'Написать: «Сын погиб на дороге»',
        text: '«Шериф, передаю весть: твой старший погиб в прошлом году под Колесом. Не ищи его, береги Кирилла.»',
        effect: {
          delayDays: 2,
          setFlags: { laptev_believes_zhgut_dead: true },
          say: { who: 'Шериф Лаптев', text: 'Прочёл письмо… Что ж. Хоть знать наверняка. Останусь в Изделии.' },
          journalText: 'Шериф поверил, что Жгут мёртв — остался в Изделии; Жгут остался у рейдеров.',
          xp: 50, caps: 15,
        },
      },
      {
        id: 'peace',
        label: 'Написать: «Встретимся у моста без стволов»',
        text: '«Отец, я жив и хочу уйти с Колеса. Встретимся на южном берегу Ржавого Брода, без оружия.»',
        effect: {
          delayDays: 2,
          setFlags: { laptev_zhgut_truce: true },
          say: { who: 'Шериф Лаптев', text: 'Он хочет уйти от Короля… Передайте ему — я буду у моста.' },
          journalText: 'Лаптев и Жгут договорились о мирной встрече у Ржавого Брода.',
          xp: 60, caps: 15,
        },
      },
      {
        id: 'threat',
        label: 'Написать: «Колесо идёт на Изделие»',
        text: '«Старик, я жив и теперь с Королём. Передай посёлку, что скоро мы придём за данью.»',
        effect: {
          delayDays: 1,
          setFlags: { izdelie_high_alert: true, laptev_disowned_zhgut: true },
          say: { who: 'Шериф Лаптев', text: 'Ополчение — к воротам! У меня больше нет старшего сына.' },
          journalText: 'Шериф поднял ополчение и отрёкся от Жгута. Нападения не было.',
          xp: 45, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { laptev_knows_zhgut: true, laptev_goes_wheel: true },
        say: { who: 'Шериф Лаптев', text: 'Жив… он жив! К Колесу бы сейчас, забрать его… А посёлок на кого?' },
        journalText: 'Шериф Лаптев узнал, что Жгут жив. Рвётся к Колесу, но посёлок не бросает.',
        xp: 60, caps: 15,
      },
      burned: {
        delayDays: 3,
        setFlags: { zhgut_waits_answer: true },
        say: { who: 'Пустошь', text: 'На Колесе Жгут третий день не сходит с вышки, глядя на дорогу из Изделия. Ответа нет.' },
        journalText: 'Письмо Жгута сгорело. Лаптев так и не узнал, что его сын жив.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_varvara_syndicate',
    from: 'Варвара Кнут',
    fromId: 'varvara',
    to: 'Синдикат «Сияние»',
    toId: 'syndicate',
    place: 'Почтовый ящик у шоссе №7',
    x: 508.5, z: 91,
    deadlineDays: 4,
    subject: 'Сургучный конверт без обратного адреса',
    text: '«Скарлетт, докладываю: Изделие держится на шерифе, бомба гудит. В долину вышли синие из Убежища 67 — шустрые, суют нос в дела. Жду указаний. В.»',
    sealed: true,
    needsSample: true,
    steamFlags: { varvara_compromat: true },
    steamNote: 'Компромат! Варвара тайно шлёт отчёты Синдикату «Сияние».',
    forgedVariants: [
      {
        id: 'allies',
        label: 'Написать: «Синие — полезные союзники»',
        text: '«Скарлетт, выходцы из Убежища 67 надёжны и готовы торговать с «Сиянием». Советую принять их как друзей. В.»',
        effect: {
          delayDays: 2,
          setFlags: { syndicate_friendly: true },
          say: { who: 'Радио «Волна»', text: 'Говорят, в «Сиянии» нахваливают синие куртки. Кто бы мог подумать!' },
          journalText: 'Поддельный отчёт дошёл: в «Сиянии» теперь хорошо говорят о синих куртках.',
          xp: 60, caps: 15,
        },
      },
      {
        id: 'nothing',
        label: 'Написать: «В Изделии брать нечего»',
        text: '«Скарлетт, в воронке одна глина и ржавчина. Присылать людей не имеет смысла, закрывай точку. В.»',
        effect: {
          delayDays: 2,
          setFlags: { syndicate_ignores_izdelie: true },
          say: { who: 'Варвара Кнут', text: 'Странно… от «Сияния» тишина. Может, и к лучшему.' },
          journalText: 'Синдикат потерял интерес к Изделию и отозвал разведку.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'expose',
        label: 'Написать: «Варвара уходит с кассой»',
        text: '«Скарлетт, я больше на тебя не работаю. Долг выплачен моей рукой, больше не пиши. В.»',
        effect: {
          delayDays: 3,
          setFlags: { syndicate_hunts_varvara: true },
          say: { who: 'Варвара Кнут', text: 'Кто, чёрт возьми, отправил Скарлетт такое?! Мне теперь спать с обрезом под подушкой!' },
          journalText: 'Варвара узнала про письмо в «Сияние» и спит с обрезом.',
          xp: 50, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { syndicate_knows_band: true },
        say: { who: 'Пустошь', text: 'Синдикат «Сияние» получил свежий отчёт Варвары о посёлке и выходцах из Убежища 67.' },
        journalText: 'Отчёт Варвары дошёл до Синдиката: там прочли и про ваш отряд.',
        xp: 45, caps: 15,
      },
      burned: {
        delayDays: 3,
        setFlags: { syndicate_inspector_sent: true },
        say: { who: 'Варвара Кнут', text: 'Мой конверт не дошёл… Скарлетт такого не любит. Беда.' },
        journalText: 'Отчёт Варвары сожжён, и она ждёт неприятностей от Скарлетт.',
        xp: 35, caps: 0,
      },
    },
  },
  {
    id: 'live_mirra_atom',
    from: 'Сестра Мирра',
    fromId: 'mirra',
    to: 'Мать Атома',
    toId: 'atom',
    place: 'Восточный столб у Заставы Хмыря',
    x: 1060, z: 46,
    deadlineDays: 3,
    subject: 'Серая бумага с ленточкой',
    text: '«Сестра, умоляю по старой крови: не присылай сюда Брата Фитиля. У него глаза человека, который хочет забрать посёлок с собой. Дай нам спать в тишине. Мирра.»',
    sealed: true,
    needsSample: true,
    steamFlags: { knows_mirra_atom_sisters: true },
    steamNote: 'Сестра Мирра и Мать Атома из Святой Воронки — родные сёстры!',
    forgedVariants: [
      {
        id: 'reconcile',
        label: 'Написать: «Приходи мириться без оружия»',
        text: '«Сестра, пора прекратить вражду. Приходи в Изделие сама, без Фитиля — поговорим у чаши, как в юности.»',
        effect: {
          delayDays: 3,
          setFlags: { mirra_atom_truce: true, fitil_recalled: true },
          say: { who: 'Сестра Мирра', text: 'Мать Атома прислала весточку о мире и зовёт Фитиля домой… Как это вышло?' },
          journalText: 'Мать Атома написала о мире и зовёт Фитиля домой. Он пока не слушает.',
          xp: 60, caps: 15,
        },
      },
      {
        id: 'awake',
        label: 'Написать: «Бомба проснулась, нужны ваши люди»',
        text: '«Сестра, тишина кончилась. Изделие зовёт — присылай Свидетелей с детонатором.»',
        effect: {
          delayDays: 2,
          setFlags: { witnesses_reinforced: true },
          say: { who: 'Брат Фитиль', text: 'Слышите? Сестра Мирра сама позвала братьев из Воронки! Рассвет близок!' },
          journalText: 'Фитиль решил, что Мирра на его стороне, и проповедует громче прежнего.',
          xp: 50, caps: 10,
        },
      },
      {
        id: 'break',
        label: 'Написать: «Забудь дорогу в Изделие»',
        text: '«Сестра, между нами больше нет родства. Кто ступит в Изделие с именем Воронки — встретит шерифа.»',
        effect: {
          delayDays: 2,
          setFlags: { witnesses_angry_mirra: true },
          say: { who: 'Сестра Мирра', text: 'Из Воронки передали проклятие. Неужели сестра так разозлилась на мою просьбу?' },
          journalText: 'Отношения между Сторожами Тишины и Свидетелями Воронки обострились.',
          xp: 45, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { fitil_recalled: true },
        say: { who: 'Сестра Мирра', text: 'Гонец из Воронки передал: Фитиля зовут обратно. Он не идёт, но сестра меня услышала. Спасибо.' },
        journalText: 'Мать Атома зовёт Фитиля домой, а он сидит у бомбы и делает вид, что не слышал.',
        xp: 60, caps: 15,
      },
      burned: {
        delayDays: 2,
        setFlags: { mirra_letter_lost: true },
        say: { who: 'Сестра Мирра', text: 'Ответа от сестры нет… Значит, Фитиль останется здесь.' },
        journalText: 'Письмо Мирры сожжено — Брат Фитиль действует в Изделии без помех.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_gaika_laptev',
    from: 'Голова Гайка',
    fromId: 'gaika',
    to: 'Шериф Лаптев',
    toId: 'laptev',
    place: 'Изделие · участок шерифа',
    x: 767.2, z: 4,
    deadlineDays: 4,
    subject: 'Смятая квитанция Горы Мусора',
    text: '«Отвес, двенадцать лет прошло. Должок за то зерно в голодную зиму всё ещё на тебе. Ты сам подписывал: бомба на металл — наша, если не вернёшь. Гайка.»',
    sealed: true,
    needsSample: true,
    steamFlags: { laptev_secret_known: true },
    steamNote: 'Тайна шерифа! 12 лет назад Лаптев пообещал Гайке продать бомбу на металл ради спасения посёлка от голода.',
    forgedVariants: [
      {
        id: 'forgiven',
        label: 'Написать: «Старый долг списан»',
        text: '«Отвес, спи спокойно. Сборщики списали старую расписку — живите со своей железкой. Гайка.»',
        effect: {
          delayDays: 2,
          setFlags: { laptev_debt_forgiven: true },
          say: { who: 'Шериф Лаптев', text: 'Гайка списала долг?! Впервые за двенадцать лет гора с плеч…' },
          journalText: 'Лаптев уверен, что старый долг списан — он стал спокойнее и доверчивее.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'trade',
        label: 'Написать: «Отдашь долг медью, а не бомбой»',
        text: '«Отвес, бомбу не трогаем — пришли две телеги кабеля с Ёлкой, и мы в расчёте. Гайка.»',
        effect: {
          delayDays: 2,
          setFlags: { gora_izdelie_trade: true },
          say: { who: 'Шериф Лаптев', text: 'Разумное предложение от Горы Мусора. Договоримся по-человечески.' },
          journalText: 'Гайка и Лаптев договорились по-человечески, без шантажа.',
          xp: 60, caps: 15,
        },
      },
      {
        id: 'public',
        label: 'Написать: «Мирра знает, скажем всему посёлку»',
        text: '«Отвес, если не откроешь ворота моим сборщикам до пятницы — я покажу расписку всему Изделию. Гайка.»',
        effect: {
          delayDays: 1,
          setFlags: { laptev_secret_known: true, laptev_pressured: true },
          say: { who: 'Шериф Лаптев', text: 'Гайка блефует… или нет? Ладно, пусть весь посёлок знает, ради чего я тогда подписывал!' },
          journalText: 'Тайна шерифа всплыла наружу; доверие в Изделии пошатнулось.',
          xp: 45, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { laptev_got_debt_note: true },
        say: { who: 'Шериф Лаптев', text: 'Чёрт бы побрал Гору Мусора… Неужели Гайка всё ещё помнит ту голодную зиму?' },
        journalText: 'Лаптев получил напоминание о старом долге Гайке и заметно нервничает.',
        xp: 45, caps: 15,
      },
      burned: {
        delayDays: 3,
        setFlags: { gaika_annoyed_laptev: true },
        say: { who: 'Голова Гайка', text: 'Отвес молчит. Значит, пришлём сборщиков с напоминанием погромче.' },
        journalText: 'Квитанция сожжена; Голова Гайка раздражена молчанием шерифа.',
        xp: 25, caps: 0,
      },
    },
  },
  {
    id: 'live_luka_ford',
    from: 'Фермер Лука (Сухой Ключ)',
    fromId: 'luka',
    to: 'Маша (Ржавый Брод)',
    toId: 'masha_ford',
    place: 'Мост Ржавого Брода',
    x: 497, z: -269,
    deadlineDays: 5,
    subject: 'Смятый конверт с нарисованным колоском',
    text: '«Здраствуй Маша, я Лука ис Сухова Ключа. Ты мне очен нравишся как корова с хорошым удоем. Приежай к нам, грядки копать веселее в двоем.»',
    sealed: false,
    forgeSkill: { skill: 'Красноречие', req: 30 },
    needsSample: false,
    forgedVariants: [
      {
        id: 'poetic',
        label: 'Исправить ошибки и красиво переписать (Красноречие 30)',
        text: '«Здравствуй, Маша! Пишет Лука из Сухого Ключа. С тех пор как увидел тебя у моста, даже наша сухая земля кажется мягче. Приезжай — будем строить дом вместе.»',
        effect: {
          delayDays: 3,
          setFlags: { klyuch_wedding: true },
          say: { who: 'Фермер Лука', text: 'Она сказала «ДА»!! В Сухом Ключе будет свадьба! Агафья уже считает пироги!' },
          journalText: 'После правки письма Маша приехала к Луке — в Сухом Ключе сыграли свадьбу!',
          xp: 60, caps: 15,
        },
      },
      {
        id: 'polite',
        label: 'Убрать неловкое сравнение, оставить просто и честно',
        text: '«Здравствуй, Маша. Пишет Лука из Сухого Ключа. Ты мне очень нравишься. Приезжай в гости на выходных — испечём лепёшки, погуляем у колодца.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_courtship: true },
          say: { who: 'Фермер Лука', text: 'Маша ответила! Приедет в гости на неделе. Хорошо, что я перечитал… стоп, я же не перечитывал?' },
          journalText: 'Маша согласилась приехать в гости к Луке в Сухой Ключ.',
          xp: 45, caps: 10,
        },
      },
      {
        id: 'prank',
        label: 'Приписать: «У меня сто крышек и два трактора»',
        text: '«Маша, я самый богатый человек в Ключе, приезжай скорее — трактор уже прогрет!»',
        effect: {
          delayDays: 2,
          setFlags: { luka_embarrassed: true },
          say: { who: 'Фермер Лука', text: 'Она спросила, где мои два трактора… Кто дописал эту чушь?!' },
          journalText: 'Шутка в письме поставила Луку в неловкое положение перед Машей.',
          xp: 30, caps: 5,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { luka_letter_awkward: true },
        say: { who: 'Фермер Лука', text: 'Маша прислала ответ: «Сам ты корова». Эх, надо было попросить кого пограмотней…' },
        journalText: 'Лука получил обиженный ответ из-за неловкого сравнения в письме.',
        xp: 35, caps: 10,
      },
      burned: {
        delayDays: 3,
        setFlags: { luka_sad: true },
        say: { who: 'Фермер Лука', text: 'Не ответила Маша… Ну и ладно, одному на огороде тише.' },
        journalText: 'Письмо Луки сгорело — он так и не решился написать второе.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_kirill_voron',
    from: 'Кирилл Лаптев',
    fromId: 'kirill',
    to: 'Командор Ворон (Орден)',
    toId: 'voron',
    place: 'Почтовый столб у Заставы Хмыря',
    x: 1060, z: 46,
    deadlineDays: 4,
    subject: 'Аккуратный рапорт на клетчатом листке',
    text: '«Командор Ворон, прошу принять меня в рекруты Ордена Стального Купола. Отец держит меня в Изделии, а я хочу защищать всю долину. Кирилл Лаптев.»',
    sealed: true,
    needsSample: true,
    steamFlags: { knows_kirill_wants_order: true },
    steamNote: 'Кирилл тайком от отца просится в Орден Стального Купола.',
    forgedVariants: [
      {
        id: 'stay',
        label: 'Написать: «Передумал, нужен отцу»',
        text: '«Командор, отзываю прошение — я нужен в Изделии рядом с отцом. Кирилл.»',
        effect: {
          delayDays: 2,
          setFlags: { kirill_stayed_home: true },
          say: { who: 'Кирилл', text: 'Орден прислал отказ… Наверное, я им не гожусь. Останусь в Изделии.' },
          journalText: 'Орден не принял Кирилла; он остался в Изделии рядом с отцом.',
          xp: 45, caps: 10,
        },
      },
      {
        id: 'bless',
        label: 'Приписать: «Шериф Лаптев одобряет»',
        text: '«Командор Ворон, прошу зачислить моего сына Кирилла в кадеты Ордена с полным моим благословением.»',
        effect: {
          delayDays: 2,
          setFlags: { kirill_joined_order: true, laptev_proud: true },
          say: { who: 'Кирилл', text: 'Меня берут в кадеты! С весны. И отец даже не кричал — только руку пожал!' },
          journalText: 'Кирилла берут в Орден Стального Купола с весны. Отец не против.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'patrol',
        label: 'Написать: «Пришлите патруль в Изделие»',
        text: '«Командор, в Изделии неспокойно, нужен наблюдатель Ордена у воронки.»',
        effect: {
          delayDays: 3,
          setFlags: { order_scout_in_izdelie: true },
          say: { who: 'Шериф Лаптев', text: 'К воротам приходил разведчик Ордена. Говорит, по письму из посёлка…' },
          journalText: 'К воротам Изделия приходил разведчик Ордена. Посмотрел и ушёл.',
          xp: 50, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { kirill_joined_order: true },
        say: { who: 'Кирилл', text: 'Ответ от Командора Ворона! Берут с весеннего набора. Осталось дожить до весны!' },
        journalText: 'Кирилла записали в весенний набор Ордена.',
        xp: 50, caps: 15,
      },
      burned: {
        delayDays: 2,
        setFlags: { kirill_in_izdelie: true },
        say: { who: 'Кирилл', text: 'Ни слова от Ордена… Может, письмо пропало? Придётся остаться в воронке.' },
        journalText: 'Прошение сгорело — Кирилл остался в Изделии.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_agafya_efim',
    from: 'Староста Агафья',
    fromId: 'agafya',
    to: 'Пасечник Ефим',
    toId: 'efim',
    place: 'Хутор Пасечника',
    x: 1287.6, z: 598,
    deadlineDays: 5,
    subject: 'Записка на обёрточной бумаге',
    text: '«Ефим, рейдеры с Колеса обчистили амбар. Выручи тремя банками мёда для детей — отдадим свежей мукой, как только соберём.»',
    sealed: false,
    needsSample: false,
    forgedVariants: [
      {
        id: 'double',
        label: 'Приписать: «И мешок воска для свечей»',
        text: '«Ефим, выручи мёдом и воском — Сухой Ключ поможет тебе с охраной ульев.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_hutor_alliance: true },
          say: { who: 'Пасечник Ефим', text: 'Охрана ульев — дело нужное! Шлю в Сухой Ключ двойной бидон мёда.' },
          journalText: 'Сухой Ключ и Хутор Пасечника заключили союз о взаимопомощи.',
          xp: 50, caps: 15,
        },
      },
      {
        id: 'price',
        label: 'Написать: «Заплатим крышками вперёд»',
        text: '«Ефим, присылай мёд — староста отдаст звонкими крышками.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_hutor_trade: true },
          say: { who: 'Староста Агафья', text: 'Ефим прислал мёд и счёт… Ну хоть дети сыты.' },
          journalText: 'Мёд доставлен в Сухой Ключ, но Агафье пришлось раскошелиться.',
          xp: 40, caps: 10,
        },
      },
      {
        id: 'cancel',
        label: 'Написать: «Обошлись без мёда»',
        text: '«Ефим, не беспокойся, справились сами.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_no_honey: true },
          say: { who: 'Староста Агафья', text: 'Странно, Ефим даже не ответил. Видно, пчёлы совсем озверели.' },
          journalText: 'Сухой Ключ остался без медовой помощи от Хутора.',
          xp: 25, caps: 5,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { klyuch_hutor_trade: true },
        say: { who: 'Пасечник Ефим', text: 'Для детишек Агафьи — всегда пожалуйста! Передам три банки с первым обозом.' },
        journalText: 'Пасечник Ефим отправил мёд в Сухой Ключ.',
        xp: 45, caps: 12,
      },
      burned: {
        delayDays: 3,
        setFlags: { klyuch_no_honey: true },
        say: { who: 'Староста Агафья', text: 'Нет вестей с Хутора. Придётся зимовать на одной воде.' },
        journalText: 'Записка Агафьи сожжена — Хутор не узнал о просьбе.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_yolka_vintik',
    from: 'Мастер Ёлка',
    fromId: 'yolka',
    to: 'Механик Винтик',
    toId: 'vintik',
    place: 'Гора Мусора · прилавок Винтика',
    x: 1297, z: 50.6,
    deadlineDays: 4,
    subject: 'Чертёж на миллиметровке',
    text: '«Дядя Винтик! Нужна медная обмотка 0,8 мм и два реле от старого щитка — для пульта под чашей. Отдам довоенными конденсаторами! Ёлка.»',
    sealed: false,
    needsSample: false,
    forgedVariants: [
      {
        id: 'bonus',
        label: 'Дописать: «И запасной кабель для Сухого Ключа»',
        text: '«Дядя Винтик! Пришли обмотку, два реле и моток силового кабеля — пригодится для Ковчега! Ёлка.»',
        effect: {
          delayDays: 2,
          setFlags: { yolka_vintik_deal: true, ark_spare_cable: true },
          say: { who: 'Мастер Ёлка', text: 'Винтик прислал целый ящик меди и силовой кабель! Вот это мастер!' },
          journalText: 'Ёлка и Винтик обменялись деталями и довольны друг другом.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'urgent',
        label: 'Написать: «Срочно, плачу вдвойне»',
        text: '«Винтик, шлю срочный заказ, крышек не пожалею!»',
        effect: {
          delayDays: 1,
          setFlags: { yolka_vintik_deal: true },
          say: { who: 'Механик Винтик', text: 'Ух, девчонка торопится! Собрал посылку в тот же вечер.' },
          journalText: 'Запчасти пришли в Изделие за один день.',
          xp: 45, caps: 12,
        },
      },
      {
        id: 'cancel',
        label: 'Написать: «Уже нашла детали на месте»',
        text: '«Дядя Винтик, отбой — собрала из старого тостера.»',
        effect: {
          delayDays: 2,
          setFlags: { yolka_short_parts: true },
          say: { who: 'Мастер Ёлка', text: 'Винтик не прислал обмотку… Придётся мотать проволоку с забора.' },
          journalText: 'Обмен между Ёлкой и Винтиком сорвался.',
          xp: 25, caps: 5,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { yolka_vintik_deal: true },
        say: { who: 'Механик Винтик', text: 'Толковая девчонка эта Ёлка! Передам ей лучшую медь. Спасибо, что донесли, а не потеряли.' },
        journalText: 'Ёлка получила медную обмотку от Винтика; оба мастера благодарны отряду.',
        xp: 50, caps: 15,
      },
      burned: {
        delayDays: 2,
        setFlags: { yolka_short_parts: true },
        say: { who: 'Мастер Ёлка', text: 'Видно, Винтик забыл про мой чертёж…' },
        journalText: 'Чертёж Ёлки сгорел — ей пришлось чинить всё из подручного хлама.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_pyl_klepa',
    from: 'Аристарх Пыль',
    fromId: 'pyl',
    to: 'Старьёвщица Клёпа',
    toId: 'klepa',
    place: 'Гора Мусора · прилавок Клёпы',
    x: 1312, z: 50.6,
    deadlineDays: 4,
    subject: 'Накладная в жирном конверте',
    text: '«Клёпа, пришли ещё ящик толстых банок от тушёнки — мои «осколки Изделия № 7» разлетаются как горячие пирожки! Только не болтай шерифу. Пыль.»',
    sealed: true,
    needsSample: true,
    steamFlags: { pyl_scam_proof: true },
    steamNote: 'Доказательство жульничества Пыля с «подлинными осколками»!',
    forgedVariants: [
      {
        id: 'spools',
        label: 'Переписать: «Шли магнитные катушки вместо банок»',
        text: '«Клёпа, банки не нужны — шли все довоенные магнитные катушки, какие найдёшь. Пыль.»',
        effect: {
          delayDays: 2,
          setFlags: { pyl_stocks_spools: true },
          say: { who: 'Аристарх Пыль', text: 'Клёпа прислала кучу магнитных катушек! Ну что ж, продам любителям плёнок!' },
          journalText: 'Клёпа прислала Пылю катушки для починки плёнок.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'stop',
        label: 'Написать: «Шериф всё узнал, сворачиваем лавочку»',
        text: '«Клёпа, тихо — Лаптев проверяет товар. Никаких банок больше не шли!»',
        effect: {
          delayDays: 2,
          setFlags: { pyl_scam_stopped: true },
          say: { who: 'Старьёвщица Клёпа', text: 'Ой, Пыль испугался шерифа! Ладно, оставлю банки себе.' },
          journalText: 'Клёпа отказала Пылю в банках. Пыль клянётся, что старых «осколков» ему хватит.',
          xp: 45, caps: 10,
        },
      },
      {
        id: 'confess',
        label: 'Отправить копию на имя Гайки',
        text: '«Клёпа, передай Голове Гайке, что я продавал пустышки под маркой Горы Мусора.»',
        effect: {
          delayDays: 2,
          setFlags: { pyl_fined_by_gora: true },
          say: { who: 'Голова Гайка', text: 'Аристарх Пыль опозорил наш лом? Выпишу ему штраф, как только покажется!' },
          journalText: 'Голова Гайка наложила на Пыля торговый штраф.',
          xp: 50, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { pyl_got_tins: true },
        say: { who: 'Старьёвщица Клёпа', text: 'Банки так банки — бизнес есть бизнес! Передам Пылю свежий ящик.' },
        journalText: 'Пыль получил новую партию консервной жести для «подлинников».',
        xp: 35, caps: 12,
      },
      burned: {
        delayDays: 2,
        setFlags: { pyl_scam_stopped: true },
        say: { who: 'Аристарх Пыль', text: 'Ни банок, ни ответа от Клёпы… Хорошо, что на складе ещё ящик древностей!' },
        journalText: 'Заказ Пыля сгорел. Торгует тем, что успел наштамповать.',
        xp: 25, caps: 0,
      },
    },
  },
  {
    id: 'live_bint_agafya',
    from: 'Фельдшер Бинт',
    fromId: 'bint',
    to: 'Староста Агафья',
    toId: 'agafya',
    place: 'Сухой Ключ · изба старосты',
    x: 336.5, z: 565.4,
    deadlineDays: 5,
    subject: 'Рецепт с красным крестом',
    text: '«Агафья, посылаю пропись отвара от лучевого недомогания: сушёный клевер, мёд Ефима и кипячёная вода. Пейте после пыльных бурь. Бинт.»',
    sealed: false,
    needsSample: false,
    forgedVariants: [
      {
        id: 'share_all',
        label: 'Дописать: «Передайте рецепт и в Изделие»',
        text: '«Агафья, отвар помогает всей долине — перепиши копию и для Изделия! Бинт.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_rad_tea: true, izdelie_rad_tea: true },
          say: { who: 'Староста Агафья', text: 'Какой толковый рецепт! Заварила котелок на всю деревню и послала Мирре.' },
          journalText: 'Рецепт Бинта разошёлся по Сухому Ключу и Изделию — люди легче переносят фон.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'pricey',
        label: 'Дописать: «За рецепт причитается 30 крышек»',
        text: '«Агафья, рецепт стоит тридцать крышек в кассу медпункта. Бинт.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_rad_tea: true },
          say: { who: 'Староста Агафья', text: 'И медики теперь крышки дерут… Ну ладно, здоровье дороже.' },
          journalText: 'Сухой Ключ получил рецепт, но отношения с медпунктом охладели.',
          xp: 35, caps: 15,
        },
      },
      {
        id: 'empty',
        label: 'Заменить на: «Пейте больше воды из колодца»',
        text: '«Агафья, лекарств нет — кипятите воду и держитесь.»',
        effect: {
          delayDays: 2,
          setFlags: { klyuch_no_recipe: true },
          say: { who: 'Староста Агафья', text: 'Кипятите воду из сухого колодца… Шутник этот Бинт.' },
          journalText: 'Жители Сухого Ключа не получили рецепт от лучевой болезни.',
          xp: 20, caps: 5,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 2,
        setFlags: { klyuch_rad_tea: true },
        say: { who: 'Староста Агафья', text: 'Дай бог здоровья фельдшеру Бинту — и вам за ноги, синие!' },
        journalText: 'В Сухом Ключе начали варить защитный травяной отвар.',
        xp: 45, caps: 12,
      },
      burned: {
        delayDays: 3,
        setFlags: { klyuch_no_recipe: true },
        say: { who: 'Фельдшер Бинт', text: 'Странно, из Сухого Ключа опять привезли облучённого — неужели рецепт не дошёл?' },
        journalText: 'Рецепт сгорел; жители Сухого Ключа остались без защиты от пыльных бурь.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_lyusya_varvara',
    from: 'Барменша Люся (Гора Мусора)',
    fromId: 'lyusya',
    to: 'Варвара Кнут',
    toId: 'varvara',
    place: 'Изделие · бар «Последний звонок»',
    x: 725, z: 6.9,
    deadlineDays: 3,
    subject: 'Салфетка из бара «Шестерёнка»',
    text: '«Варя, предупреждаю по старой дружбе: вчера у стойки крутился парень от Скарлетт, выспрашивал про рыжую с железной рукой. Пригнись на пару дней. Люся.»',
    sealed: true,
    needsSample: true,
    steamFlags: { knows_scarlett_looks_varvara: true },
    steamNote: 'Люди Скарлетт ищут Варвару Кнут на Горе Мусора.',
    forgedVariants: [
      {
        id: 'safe',
        label: 'Написать: «Скарлетт забыла о тебе»',
        text: '«Варя, всё чисто — люди Синдиката ушли на юг и про тебя не вспоминали. Люся.»',
        effect: {
          delayDays: 2,
          setFlags: { varvara_caught_offguard: true },
          say: { who: 'Варвара Кнут', text: 'Не может быть, чтобы Скарлетт забыла… но Люсе я верю. Расслаблюсь хоть вечер.' },
          journalText: 'Варвара потеряла бдительность из-за поддельной записки.',
          xp: 45, caps: 10,
        },
      },
      {
        id: 'help_band',
        label: 'Дописать: «Доверяй синим из 67-го, они прикроют»',
        text: '«Варя, ищейка Скарлетт рядом, но выходцы из Убежища 67 — надёжные ребята, держись их. Люся.»',
        effect: {
          delayDays: 2,
          setFlags: { varvara_warned: true, varvara_trusts_band: true },
          say: { who: 'Варвара Кнут', text: 'Спасибо за предупреждение, синие! Дверь запру, книгу спрячу. Я такое помню.' },
          journalText: 'Варвара предупреждена и благодарна отряду.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'blame_laptev',
        label: 'Написать: «Тебя сдал шериф Лаптев»',
        text: '«Варя, ищейка сказал, что наводку дал сам шериф из Изделия. Беги! Люся.»',
        effect: {
          delayDays: 2,
          setFlags: { varvara_feuds_laptev: true },
          say: { who: 'Варвара Кнут', text: 'Ах ты старый столб… Значит, я для тебя разменная монета, Лаптев?!' },
          journalText: 'Между Варварой Кнут и шерифом Лаптевым вспыхнула ссора.',
          xp: 50, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 1,
        setFlags: { varvara_warned: true },
        say: { who: 'Варвара Кнут', text: 'Вовремя принесли! Я перепрячу книгу должников и замкну двери. Держите за ноги.' },
        journalText: 'Варвара вовремя узнала об ищейке Синдиката и скрыла следы.',
        xp: 50, caps: 15,
      },
      burned: {
        delayDays: 3,
        setFlags: { varvara_caught_offguard: true },
        say: { who: 'Варвара Кнут', text: 'Ночью в бар ломился гость от Скарлетт… Почему Люся не шепнула?!' },
        journalText: 'Предупреждение сожжено — Варвару застали врасплох.',
        xp: 20, caps: 0,
      },
    },
  },
  {
    id: 'live_mitrich_lenya',
    from: 'Дед Митрич (Сухой Ключ)',
    fromId: 'mitrich',
    to: 'DJ Кривой Лёня (радиовышка)',
    toId: 'dj',
    place: 'Почтовый ящик у шоссе №7',
    x: 508.5, z: 91,
    deadlineDays: 6,
    subject: 'Открытка с поблёкшей сиренью',
    text: '«Лёнька, поставь вечером старый медногорский вальс. Пусть в Сухом Ключе послушают — и пусть та, что сидит под землёй, услышит, что наверху весна.»',
    sealed: false,
    needsSample: false,
    forgedVariants: [
      {
        id: 'fair',
        label: 'Дописать: «И объяви ярмарку в Сухом Ключе»',
        text: '«Лёнька, поставь вальс и крикни на всю долину, что в Сухом Ключе ждут караваны!»',
        effect: {
          delayDays: 2,
          setFlags: { radio_waltz_played: true, klyuch_fair_announced: true },
          say: { who: 'DJ Кривой Лёня', text: 'В эфире старый вальс по просьбе деда Митрича — а заодно все караваны приглашаются в Сухой Ключ!' },
          journalText: 'Лёня поставил вальс и позвал караваны в Сухой Ключ.',
          xp: 55, caps: 15,
        },
      },
      {
        id: 'king',
        label: 'Подписать: «Привет Королю Покрышек от пустоши»',
        text: '«Лёнька, поставь бодрый марш и передай, что Сухой Ключ рейдеров не боится!»',
        effect: {
          delayDays: 2,
          setFlags: { radio_taunt_king: true },
          say: { who: 'DJ Кривой Лёня', text: 'Ого, Сухой Ключ передаёт горячий привет на Колесо! Держитесь там, ребята!' },
          journalText: 'Смелый эфир поднял дух деревни. Король Покрышек, говорят, слушал и ругался.',
          xp: 45, caps: 10,
        },
      },
      {
        id: 'silence',
        label: 'Написать: «В Изделии просят тишины в эфире»',
        text: '«Лёнька, сделай в восемь вечера минуту тишины для Сторожей.»',
        effect: {
          delayDays: 2,
          setFlags: { radio_minute_silence: true },
          say: { who: 'DJ Кривой Лёня', text: 'Минута тишины на «Волне Пустоши»… Для тех, кто бережёт Изделие.' },
          journalText: 'Эфирная минута тишины тронула Сестру Мирру и жителей Изделия.',
          xp: 50, caps: 10,
        },
      },
    ],
    effects: {
      delivered: {
        delayDays: 1,
        setFlags: { radio_waltz_played: true },
        say: { who: 'DJ Кривой Лёня', text: 'Специально для Сухого Ключа и для тех, кто давно не видел солнца — медногорский вальс 2074 года!' },
        journalText: 'Над долиной прозвучал довоенный вальс; дед Митрич и Бабка Зоя услышали его.',
        xp: 50, caps: 10,
      },
      burned: {
        delayDays: 2,
        setFlags: { mitrich_letter_burned: true },
        say: { who: 'Дед Митрич', text: 'Ждал вальс весь вечер… Видно, пластинка у Лёньки треснула.' },
        journalText: 'Открытка Митрича сгорела — вальс так и не прозвучал.',
        xp: 15, caps: 0,
      },
    },
  },
];

/** 20 проработанных довоенных писем 2077 года (10 из них — «с ответом» в почтовом ящике!) */
export const PREWAR_LETTERS_20: PrewarLetterItem[] = [
  {
    num: 1, id: 'pw_001', from: 'Дима, 8 лет', to: 'Бабушка Валя',
    oldAddress: 'ул. Солнечная, д. 17', modernPlace: 'Солнечные Холмы · дом №17', x: 490, z: 102.5,
    text: '«Бабушка, я получил пятёрку по природоведению! Мы в субботу поедем в Медногорск смотреть запуск Солнца-2?»',
    hasReply: true,
    replyText: 'Ответ 23.10.2077 (лежал в ящике 220 лет): «Конечно, Димочка! Приезжай на салют, я уже испекла пирог с яблоками.»',
  },
  {
    num: 2, id: 'pw_002', from: 'Ксюша Ремез, 2-Б', to: 'Агроном Зоя, «Ковчег»',
    oldAddress: 'Родниковый пер., д. 4', modernPlace: 'Сухой Ключ · у колодца', x: 325, z: 554.6,
    text: '«Тётя Зоя, спасибо за подсолнухи для Аллеи Первоклассников! Я оставила три самых крупных семечка вам в ящик 114.»',
    hasReply: true,
    replyText: 'Ответ 22.10.2077: «Убрала в холодильник, Ксюшенька. Доживут хоть до следующего века — обещаю.»',
  },
  {
    num: 3, id: 'pw_003', from: 'Гордей Зотов', to: 'Аня Зотова (интернат)',
    oldAddress: 'ул. Академика Громова, д. 12', modernPlace: 'Солнечные Холмы · дом №12', x: 430, z: 87.5,
    text: '«Анюта, в субботу у меня смена на «Оке», но к обеду заберу тебя. Купил тебе значок «Мы строим утро».»',
    hasReply: true,
    replyText: 'Ответ 23.10.2077: «Пап, не забудь взять шарф! На станции ветер. Жду тебя у третьего вагона «Стрелы».»',
  },
  {
    num: 4, id: 'pw_004', from: 'Сергей, инженер «Стрелы»', to: 'Марина',
    oldAddress: 'пр. Энергетиков, д. 14', modernPlace: 'Солнечные Холмы · дом №14', x: 450, z: 87.5,
    text: '«Маришка, монорельс прошёл обкатку без единого скрипа! В ноябре берём отпуск и едем к морю.»',
    hasReply: true,
    replyText: 'Ответ 23.10.2077: «Чемодан уже собран в прихожей! Только ключи от дачи не забудь.»',
  },
  {
    num: 5, id: 'pw_005', from: 'Мастер Селезнёв', to: 'Гражданин Ковалёв',
    oldAddress: 'ул. Солнечная, д. 15', modernPlace: 'Солнечные Холмы · дом №15', x: 470, z: 102.5,
    text: '«Ваш будильник «Заря» выверен до секунды — теперь не остановится ещё сто лет. Забирайте в субботу в 10:00.»',
    hasReply: true,
    replyText: 'Записка в ящике: «Забегу сразу после утреннего рейса в 9:50!»',
  },
  {
    num: 6, id: 'pw_006', from: 'Директор школы №1', to: 'Институт Кибернетики',
    oldAddress: 'Школьная пл., д. 1', modernPlace: 'Изделие · у школы', x: 750, z: -38.2,
    text: '«Учитель Алтын снова спрашивал семиклассников, зачем нужны ракеты. Прошу прислать техника изъять три лишние перфокарты.»',
    hasReply: true,
    replyText: 'Резолюция от 20.10.2077: «Карты изъяты и заперты в сейфе кабинета. Робота перепрошить в понедельник.»',
  },
  {
    num: 7, id: 'pw_007', from: 'Сержант Майя Остапенко', to: 'Мама',
    oldAddress: 'ул. Заречная, д. 11', modernPlace: 'Солнечные Холмы · дом №11', x: 430, z: 102.5,
    text: '«Мам, дали новую броню «Витязь» на испытания. Тяжёлая, но помощник вежливый — здоровается с каждой собакой.»',
    hasReply: true,
    replyText: 'Ответ 21.10.2077: «Береги спину, дочка! Связала тебе тёплые носки под эти железные сапоги.»',
  },
  {
    num: 8, id: 'pw_008', from: 'Оля, акустик «Ока»', to: 'Подруга Лена',
    oldAddress: 'ул. Солнечная, д. 16', modernPlace: 'Солнечные Холмы · дом №16', x: 470, z: 87.5,
    text: '«Зотов опять сидит на крыше с наушниками. Говорит, тот ритм на 91,7 стал громче. А мне от него мурашки.»',
    hasReply: true,
    replyText: 'Ответ 22.10.2077: «Олька, это просто осенняя гроза в ионосфере. Приходи пить чай с малиной!»',
  },
  {
    num: 9, id: 'pw_009', from: 'Прораб Иван («Купол-Строй»)', to: 'Семья Глуховых',
    oldAddress: 'ул. Солнечная, д. 13', modernPlace: 'Солнечные Холмы · дом №13', x: 450, z: 102.5,
    text: '«Место в Убежище 67 подтверждено. Если услышите длинную сирену не в полдень — берите только документы и бегите к северному склону.»',
    hasReply: true,
    replyText: 'Записка на конверте: «Тревожный чемоданчик стоит у двери. Дай бог, не понадобится.»',
  },
  {
    num: 10, id: 'pw_010', from: 'Бортинженер «Буревестника»', to: 'Диспетчерская Медногорска',
    oldAddress: 'Аэродромная, д. 8', modernPlace: 'Обломки «Буревестника»', x: 1260, z: 314,
    text: '«Привезём праздничные транспаранты «МЫ СТРОИМ УТРО» к 24 октября. Держите посадочную мачту свободной!»',
    hasReply: true,
    replyText: 'Пометка диспетчера: «Мачта готова, ветер южный 4 м/с. Ждём вас в 10:15.»',
  },
  {
    num: 11, id: 'pw_011', from: 'Библиотека Медногорска', to: 'Пётр Савельев',
    oldAddress: 'пр. Мирного Атома, д. 3', modernPlace: 'Почта Изделия', x: 772, z: -40,
    text: '«Напоминаем о возврате книги «Садоводство в степной полосе». За вами уже очередь из шести читателей.»',
  },
  {
    num: 12, id: 'pw_012', from: 'Пасека №2', to: 'Столовая Института Солнца',
    oldAddress: 'Медовый хутор, уч. 1', modernPlace: 'Хутор Пасечника', x: 1286, z: 598,
    text: '«Отгрузили сорок килограммов гречишного мёда к празднику запуска. Ульи убрали на зимовку.»',
  },
  {
    num: 13, id: 'pw_013', from: 'Автоцентр «Прогресс»', to: 'Товарищ Сидоров',
    oldAddress: 'Северная кольцевая, д. 1', modernPlace: 'У ворот Колеса', x: 358, z: 0,
    text: '«Ваши зимние шины для «Метеора-77» поступили на склад. Переобувка в субботу с девяти утра.»',
  },
  {
    num: 14, id: 'pw_014', from: 'Парк отдыха «Тихая Гавань»', to: 'Жителям трейлерного городка',
    oldAddress: 'Берёзовая аллея, д. 7', modernPlace: 'Тихая Гавань', x: 1010, z: 250,
    text: '«Робот-газонокосилка переведён на тихий режим. Просим не оставлять на лужайках садовые шланги.»',
  },
  {
    num: 15, id: 'pw_015', from: 'Пункт приёма вторсырья', to: 'Склад №9',
    oldAddress: 'Промзона Восточная, д. 22', modernPlace: 'Гора Мусора · западные ворота', x: 1282, z: 60,
    text: '«Площадка переполнена — вывезите металлолом до ноября, иначе вырастет настоящая гора!»',
  },
  {
    num: 16, id: 'pw_016', from: 'Тётя Люба, почтальон', to: 'Начальник отделения связи',
    oldAddress: 'ул. Почтовая, д. 2', modernPlace: 'Почта Изделия', x: 772, z: -40,
    text: '«Робот Почтарь опять опустил газету в чужой ящик и вежливо извинился перед фонарным столбом. Но трудится без устали!»',
  },
  {
    num: 17, id: 'pw_017', from: 'Академик Громов', to: 'Совет Медногорска',
    oldAddress: 'Центральная чаша, корп. 1', modernPlace: 'Изделие · у ворот', x: 750, z: 14,
    text: '«Через сорок один день «Солнце-2» даст долине тепло на триста лет вперёд. Мы доказали, что атом может греть.»',
  },
  {
    num: 18, id: 'pw_018', from: 'Диспетчер моста Семён', to: 'Речное пароходство',
    oldAddress: 'Набережная Медянки, д. 5', modernPlace: 'Мост Ржавого Брода', x: 497, z: -269,
    text: '«Вода в Медянке спала, баржа «Рассвет» прошла чисто. Ночью ждём заморозки до минус двух.»',
  },
  {
    num: 19, id: 'pw_019', from: 'Редакция газеты «Утро долины»', to: 'Подписчикам',
    oldAddress: 'Шоссе №7, киоск 1', modernPlace: 'Почтовый ящик у шоссе №7', x: 508.5, z: 91,
    text: '«В воскресном номере: интервью с создателями «Солнца-2» и расписание праздничного салюта в 20:00!»',
  },
  {
    num: 20, id: 'pw_020', from: 'Музыкальная школа №2', to: 'Семья Ремез',
    oldAddress: 'Родниковый пер., д. 9', modernPlace: 'Сухой Ключ · у колодца', x: 325, z: 554.6,
    text: '«Ксюша прекрасно сыграла этюд на прослушивании! Ждём вас на осеннем концерте 26 октября.»',
  },
];

// Детерминированный генератор для оставшихся 180 довоенных писем (№21..№200)
const OLD_STREETS = [
  { street: 'ул. Солнечная', modernPlace: 'Солнечные Холмы · дом №14', x: 450, z: 87.5 },
  { street: 'пр. Мирного Атома', modernPlace: 'Солнечные Холмы · дом №17', x: 490, z: 102.5 },
  { street: 'Родниковый пер.', modernPlace: 'Сухой Ключ · у колодца', x: 325, z: 554.6 },
  { street: 'Школьная пл.', modernPlace: 'Изделие · у школы', x: 750, z: -38.2 },
  { street: 'Промзона Восточная', modernPlace: 'Гора Мусора · западные ворота', x: 1282, z: 60 },
  { street: 'Берёзовая аллея', modernPlace: 'Тихая Гавань', x: 1010, z: 250 },
  { street: 'Медовый хутор', modernPlace: 'Хутор Пасечника', x: 1286, z: 598 },
  { street: 'Набережная Медянки', modernPlace: 'Мост Ржавого Брода', x: 497, z: -269 },
  { street: 'Шоссе №7', modernPlace: 'Почтовый ящик у шоссе №7', x: 508.5, z: 91 },
  { street: 'Аэродромная', modernPlace: 'Обломки «Буревестника»', x: 1260, z: 314 },
];

const PW_SENDERS = [
  'Сосед Виктор', 'Тётя Нина', 'ЖЭК №4', 'Поликлиника №3', 'Дядя Коля',
  'Книжный магазин «Искра»', 'Фотоателье «Луч»', 'Света из Гранд-Сити', 'Учительница Лидия', 'Мастерская «Рембыттехника»',
];
const PW_RECEIVERS = [
  'Семья Морозовых', 'Товарищ Белов', 'Гражданка Орлова', 'Семья Ковалёвых', 'Инженер Соколов',
  'Бабушка Тоня', 'Семья Волгиных', 'Товарищ Лебедев', 'Гражданка Ерофеева', 'Семья Кузнецовых',
];
const PW_BODIES = [
  '«Заезжайте в воскресенье на вишнёвое варенье — банок накрутили на три зимы вперёд!»',
  '«Напоминаем: плановая проверка счётчиков электричества в понедельник с 10 до 12.»',
  '«Открытка с курорта! Море тёплое, привезём ракушки и чурчхелу.»',
  '«Ваш заказ в фотоателье готов — семейный снимок у арки «Мы строим утро» вышел на славу!»',
  '«Передай Серёже, чтобы не забыл вернуть плоскогубцы — кран на кухне опять подтекает.»',
  '«Приглашаем на субботник в сквере у фонтана. После — горячий чай с баранками!»',
  '«В книжном привезли новый атлас звёздного неба — отложила один экземпляр под прилавком.»',
  '«Поздравляем с наступающим праздником запуска «Солнца-2»! Пусть в доме всегда будет светло.»',
  '«Квитанция об оплате радиоточки за октябрь 2077 года. Задолженности нет.»',
  '«Ребёнок нарисовал ракету и подписал «бабушке». Вешаем на холодильник!»',
];

/** Получить любое из 200 довоенных писем (1..20 — ручные, 21..200 — детерминированный генератор адресов) */
export function getPrewarLetter(num: number): PrewarLetterItem | null {
  const n = Math.floor(num);
  if (n < 1 || n > PREWAR_TOTAL) return null;
  if (n <= PREWAR_LETTERS_20.length) return PREWAR_LETTERS_20[n - 1];
  const idx = n - 1;
  const st = OLD_STREETS[(idx * 7 + 3) % OLD_STREETS.length];
  const house = 1 + ((idx * 13 + 5) % 48);
  const apt = 1 + ((idx * 17) % 24);
  return {
    num: n,
    id: `pw_${String(n).padStart(3, '0')}`,
    from: PW_SENDERS[(idx * 3 + 1) % PW_SENDERS.length],
    to: PW_RECEIVERS[(idx * 5 + 2) % PW_RECEIVERS.length],
    oldAddress: `${st.street}, д. ${house}, кв. ${apt}`,
    modernPlace: st.modernPlace,
    x: st.x,
    z: st.z,
    text: PW_BODIES[(idx * 11 + 4) % PW_BODIES.length],
  };
}

export function livingLetterById(id: string): LivingLetter | undefined {
  return LIVING_LETTERS.find(l => l.id === id);
}

export function createEmptyMailState(): MailState {
  return {
    active: false,
    bag: [],
    completedLiving: [],
    completedPrewar: [],
    burned: [],
    journal: [],
    handwritingSamples: [],
    vanUnlocked: false,
    stampUnlocked: false,
  };
}

/** Вскрытие письма над паром (котелок у костра): при Проворстве < 30 остаются следы */
export function steamOpenLetter(entry: MailLetterState, agilitySkill: number): { ok: boolean; botched: boolean; message: string } {
  if (!entry.sealed || entry.steamed) {
    return { ok: false, botched: false, message: 'Письмо уже открыто.' };
  }
  entry.steamed = true;
  entry.sealed = false;
  entry.steamBotched = agilitySkill < 30;
  return {
    ok: true,
    botched: entry.steamBotched,
    message: entry.steamBotched
      ? `Конверт вскрыт над паром, но бумага покоробилась (Проворство ${agilitySkill}/30) — адресат заметит!`
      : 'Конверт аккуратно расклеен над паром — ни единого следа!',
  };
}

/** Проверка возможности подделки почерка */
export function canForgeLetter(
  def: LivingLetter,
  skills: { science: number; speech: number },
  samples: string[],
): { ok: boolean; reason?: string } {
  const reqSkill = def.forgeSkill ?? { skill: 'Наука', req: 40 };
  const val = reqSkill.skill === 'Красноречие' ? skills.speech : skills.science;
  if (val < reqSkill.req) {
    return { ok: false, reason: `Нужен навык ${reqSkill.skill} ${reqSkill.req} (сейчас ${val})` };
  }
  if (def.needsSample && !samples.includes(def.fromId)) {
    return { ok: false, reason: `Нужен образец почерка «${def.from}» (сначала вскройте письмо над паром)` };
  }
  return { ok: true };
}

/** Точки взаимодействия L04 (Почта Нюры + ключевые ящики доставки) для подключения в places.ts */
const SURF_ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const L04_INTERACT: Interactable[] = [
  {
    id: 'l04_nyura_post',
    name: 'Сумка почтальона · Нюра «Марка» (L04)',
    x: L04_NYURA_POINT.x,
    z: L04_NYURA_POINT.z + 1.8,
    r: 2.2,
    hold: 0.5,
    stages: SURF_ST,
    place: true,
    town: 'izdelie',
  },
];

export function sanitizeMailState(raw: unknown): MailState {
  const base = createEmptyMailState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  base.active = !!r.active;
  base.vanUnlocked = !!r.vanUnlocked;
  base.stampUnlocked = !!r.stampUnlocked;
  if (Array.isArray(r.completedLiving)) {
    base.completedLiving = [...new Set(r.completedLiving.filter((x): x is string => typeof x === 'string' && x.length <= 64))];
  }
  if (Array.isArray(r.completedPrewar)) {
    base.completedPrewar = [...new Set(r.completedPrewar.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= PREWAR_TOTAL))];
  }
  if (Array.isArray(r.burned)) {
    base.burned = [...new Set(r.burned.filter((x): x is string => typeof x === 'string' && x.length <= 64))];
  }
  if (Array.isArray(r.handwritingSamples)) {
    base.handwritingSamples = [...new Set(r.handwritingSamples.filter((x): x is string => typeof x === 'string' && x.length <= 48))];
  }
  if (Array.isArray(r.bag)) {
    for (const item of r.bag.slice(0, MAILBAG_CAPACITY)) {
      if (!item || typeof item !== 'object') continue;
      const b = item as Record<string, unknown>;
      if (typeof b.id !== 'string' || (b.kind !== 'living' && b.kind !== 'prewar')) continue;
      base.bag.push({
        id: b.id.slice(0, 64),
        kind: b.kind,
        ...(typeof b.prewarNum === 'number' ? { prewarNum: Math.max(1, Math.min(PREWAR_TOTAL, Math.floor(b.prewarNum))) } : {}),
        sealed: !!b.sealed,
        steamed: !!b.steamed,
        steamBotched: !!b.steamBotched,
        forgedIdx: typeof b.forgedIdx === 'number' && b.forgedIdx >= 0 && b.forgedIdx <= 2 ? b.forgedIdx : null,
        ...(typeof b.holderId === 'string' ? { holderId: b.holderId.slice(0, 64) } : {}),
        status: b.status === 'delivered' || b.status === 'burned' ? b.status : 'in_bag',
        ...(typeof b.deliveredDay === 'number' ? { deliveredDay: b.deliveredDay } : {}),
      });
    }
  }
  if (Array.isArray(r.journal)) {
    const acts = new Set(['deliver', 'steam', 'forge', 'burn']);
    for (const j of r.journal.slice(-60)) {
      if (!j || typeof j !== 'object') continue;
      const x = j as Record<string, unknown>;
      if (typeof x.id !== 'string' || typeof x.letterId !== 'string' || typeof x.title !== 'string' || typeof x.text !== 'string') continue;
      base.journal.push({
        id: x.id.slice(0, 64),
        letterId: x.letterId.slice(0, 64),
        title: x.title.slice(0, 120),
        action: acts.has(String(x.action)) ? (x.action as LetterAction) : 'deliver',
        day: typeof x.day === 'number' ? Math.max(1, Math.floor(x.day)) : 1,
        text: x.text.slice(0, 400),
        resolved: !!x.resolved,
      });
    }
  }
  return base;
}
