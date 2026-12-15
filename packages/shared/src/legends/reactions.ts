// Реплики-реакции NPC на флаги мира M6.5 (docs/scope/m6-5-people-and-legends.md#п0-каркас-этапа, docs/content/characters-lore.md).
import { flagSeen } from './flags.ts';
import type { FlagValue, WorldFlags } from './flags.ts';
import { MEDNOGORSK_REACTIONS } from './mednogorsk.ts';
import { EXTRA_NPC_REACTIONS } from './homes.ts';

export interface NpcReaction {
  /** id жителя или NPC (например 'agafya', 'gaika', 'sheriff', 'laptev', 'dj') */
  npc: string;
  /** Имя флага мира (проверяется сначала в worldFlags, потом в булевых mission.flags) */
  flag: string;
  /** Значение флага, на которое реагирует NPC */
  value: FlagValue;
  /** Реплика персонажа */
  line: string;
  /** Приоритет: при нескольких совпадениях побеждает больший */
  priority?: number;
}

export const NPC_REACTIONS: NpcReaction[] = [
  // ——— Существующие NPC долины (docs/content/characters-lore.md#уже-существующие-персонажи-что-добавить) ———
  { npc: 'agafya', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Я слышала хлопок. Как тогда, только тише. Посмотри на воду в ведре — пошла рябью.' },
  { npc: 'agafya', flag: 'izdelie_bomb', value: 'sun', priority: 8,
    line: 'Над востоком опять зажглось. Знала, что оно ещё теплится — Зотов всегда умел чинить.' },
  { npc: 'agafya', flag: 'izdelie_bomb', value: 'dead', priority: 6,
    line: 'Уснуло, говоришь? Хорошо. Пусть спит — у меня в колодце вода сегодня даже чище.' },
  { npc: 'agafya', flag: 'ark_alive', value: true, priority: 7,
    line: 'Слышала, Зоя снова огурцы сажает? Неси рассаду, у нас огород пустой.' },

  { npc: 'gaika', flag: 'izdelie_bomb', value: 'sun', priority: 8,
    line: 'Если в Изделии завёлся ток, Ёлка теперь без дела не сидит. Передай ей — у меня есть обмотка на обмен.' },
  { npc: 'gaika', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Стеклянная воронка вместо посёлка… Инструмент Ёлки жалко. И людей.' },
  { npc: 'gaika', flag: 'strela_running', value: true, priority: 9,
    line: 'Монорельс пошёл?! Я думал, рельсы давно в землю ушли. Вот это железка!' },

  { npc: 'king', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Вот это бабахнуло! Я с вышки смотрел — красивее любого фейерверка!' },
  { npc: 'king', flag: 'strela_running', value: true, priority: 7,
    line: 'Поезд-то мой! Колесо на рельсах — значит, наше!' },

  { npc: 'atom', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'Оно засветилось, как в старые дни! Иди, поклонись свету, пока не остыло!' },
  { npc: 'atom', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Свет забрал их всех! Брат Фитиль был прав — это было пришествие!' },
  { npc: 'atom', flag: 'izdelie_bomb', value: 'dead', priority: 7,
    line: 'Убили тишину… вырвали сердце у Изделия. Холодно стало в долине.' },

  { npc: 'sheriff', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'От Изделия одна стеклянная чаша осталась. Лаптев был упрямый старик, но закон держал.' },
  { npc: 'sheriff', flag: 'izdelie_bomb', value: 'sun', priority: 7,
    line: 'В Изделии светло как днём. С моста видно — впервые за двести лет кто-то в долине лампы включил.' },
  { npc: 'sheriff', flag: 'izdelie_bomb', value: 'dead', priority: 6,
    line: 'Говорят, вы бомбу в Изделии утихомирили. Лаптев теперь наконец поспит.' },

  { npc: 'mayor', flag: 'izdelie_bomb', value: 'sun', priority: 8,
    line: 'Если в Изделии теперь электричество — надо слать караван с обменом. Мост с проводами дружит.' },
  { npc: 'mayor', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Беда. Беженцы уже тянутся к мосту, а торговать нам теперь не с кем на востоке.' },

  { npc: 'barman', flag: 'izdelie_bomb', value: 'sun', priority: 7,
    line: 'Говорят, в баре «Последний звонок» холодильник заработал. Завидую Варваре белой завистью.' },
  { npc: 'barman', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Налить за Изделие? За Варвару, за Лаптева… Тихо сегодня за стойкой.' },

  { npc: 'head', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Один посёлок стёрли — цены на лом подскочили вдвое. Страшная вы публика.' },
  { npc: 'head', flag: 'izdelie_bomb', value: 'sun', priority: 7,
    line: 'Ток в Изделии — это заказы на кабель и медь. Гора Мусора не прогадает.' },

  { npc: 'bint', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: 'Фон по долине подскочил после взрыва. Рад-Вон уходит быстрее, чем я его мешаю.' },

  // ——— Жители Изделия (готовятся под П1 и П3) ———
  { npc: 'laptev', flag: 'izdelie_bomb', value: 'dead', priority: 9,
    line: 'Молчит. Первый раз за сорок лет я не слышу, как оно дышит в воронке. Спасибо, ребята.' },
  { npc: 'laptev', flag: 'izdelie_bomb', value: 'sun', priority: 10,
    line: 'Лампы горят на всей улице. Значит, прав был инженер — не на смерть оно тут легло.' },
  { npc: 'mirra', flag: 'izdelie_bomb', value: 'dead', priority: 9,
    line: 'Колокольчики больше не дрожат. Может, так и должно быть — тишина без страха.' },
  { npc: 'mirra', flag: 'izdelie_bomb', value: 'sun', priority: 10,
    line: 'Тёплое. Оно не жжёт — оно греет. Сторожа будут спорить до утра, но я спокойна.' },
  { npc: 'varvara', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'Холодильник завёлся! Первый холодный квас за двести лет — за счёт заведения, герои.' },
  { npc: 'varvara', flag: 'izdelie_bomb', value: 'dead', priority: 8,
    line: 'Народ наконец перестал шептаться. Пить стали громче — значит, жизнь продолжается.' },
  { npc: 'yolka', flag: 'izdelie_bomb', value: 'sun', priority: 10,
    line: 'Четыреста вольт стабильно! Я уже тяну линию к теплице — скоро тут яблоки будут.' },
  { npc: 'yolka', flag: 'izdelie_bomb', value: 'dead', priority: 8,
    line: 'Чисто сработали. Жаль только, батарейку заглушили — но зато все целы.' },
  { npc: 'pyl', flag: 'izdelie_bomb', value: 'sun', priority: 8,
    line: 'Свет горит — люди едут! А я как раз нашёл ящик довоенных лампочек. Подлинник!' },

  // ——— DJ Кривой Лёня (радио) ———
  { npc: 'dj', flag: 'izdelie_bomb', value: 'dead', priority: 8,
    line: 'Новости с востока: в Изделии заглушили ту самую штуку в воронке. Колокольчики висят молча — впервые за наш век.' },
  { npc: 'dj', flag: 'izdelie_bomb', value: 'sun', priority: 9,
    line: 'Выйдите из дому и гляньте на восток! В Изделии горит «Солнце-2» — настоящее довоенное электричество, товарищи!' },
  { npc: 'dj', flag: 'izdelie_bomb', value: 'blown', priority: 10,
    line: '…Тишина в эфире. Посёлка Изделие больше нет. Помолимся за тех, кто остался в воронке.' },
  { npc: 'dj', flag: 'izdelie_bomb', value: 'expired', priority: 10,
    line: 'Корпус в Изделии не выдержал… Кто успел уйти к Броду — ищите Бинта на Горе Мусора.' },
  ...MEDNOGORSK_REACTIONS,
  ...EXTRA_NPC_REACTIONS,
];

/** Все подходящие реакции NPC на текущие флаги мира, от старших по приоритету к младшим */
export function npcReactions(npc: string, worldFlags: WorldFlags, boolFlags: Record<string, boolean> = {}): NpcReaction[] {
  const out: NpcReaction[] = [];
  for (const r of NPC_REACTIONS) {
    if (r.npc !== npc) continue;
    const cur = flagSeen(r.flag, worldFlags, boolFlags);
    if (cur === r.value || (r.flag in worldFlags && worldFlags[r.flag] === r.value)) out.push(r);
  }
  return out.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}

/** Главная (самая приоритетная) реакция NPC на текущие флаги мира */
export function npcReaction(npc: string, worldFlags: WorldFlags, boolFlags: Record<string, boolean> = {}): NpcReaction | null {
  return npcReactions(npc, worldFlags, boolFlags)[0] ?? null;
}
