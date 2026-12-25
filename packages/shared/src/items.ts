// Предметы и инвентарь (весовой, патроны и ключевое — без веса). Числа — docs/content/items.md, docs/systems/inventory-economy.md
import { HOME_CONTAINERS } from './hillhomes.ts';
import { RUST_CONTAINERS } from './rustford.ts';
import type { Profile } from './profile.ts';
import { SHOW_ITEMS } from './legends/show.ts';
import { MEDNOGORSK_ITEMS } from './legends/mednogorsk.ts';
import { HOMES_ITEMS } from './legends/homes.ts';
import { UNION_ITEMS } from './legends/union.ts';
import { ZAVTRA_ITEMS } from './legends/zavtra.ts';
import { M13_ITEMS } from './legends/m13.ts';
import { M09_ITEMS } from './legends/m09.ts';
import { M11_ITEMS } from './legends/m11.ts';
import { PLATEAU_ITEMS } from './legends/plateau.ts';
import { EXPO_ITEMS } from './legends/expo.ts';
import { PROGRESS_ITEMS } from './legends/progress.ts';
import { UPRISING_ITEMS } from './legends/uprising.ts';
import { ENTRY_ITEMS } from './legends/entry.ts';
import { OPENING_ITEMS } from './legends/opening.ts';
import { STORY_ITEMS } from './legends/storyMissions.ts';
import { VAULT_ITEMS } from './vaults/vaultsData.ts';
import { PLACE_CONTAINERS, type Town } from './places.ts';

export type ItemCat = 'weapon' | 'aid' | 'ammo' | 'junk' | 'part' | 'key' | 'money';
export interface ItemDef { id: string; name: string; cat: ItemCat; w: number; price: number; desc: string; heal?: number; healTime?: number; rads?: number; radCure?: number; radCureTime?: number; radShield?: number }
export const ITEMS: Record<string, ItemDef> = {
  pistol10: { id: 'pistol10', name: 'Пистолет охраны 10мм', cat: 'weapon', w: 2.5, price: 120, desc: 'Табельный пистолет охраны Убежища 67. Надёжный, как смотритель.' },
  ammo10: { id: 'ammo10', name: 'Патроны 10мм', cat: 'ammo', w: 0, price: 2, desc: 'Подбираются сами, когда проходите рядом.' },
  // ——— огнестрел и патроны (docs/content/weapons.md) ———
  revolver44: { id: 'revolver44', name: 'Револьвер «Шериф» .44', cat: 'weapon', w: 3.5, price: 350, desc: '45 урона, 6 в барабане. Отдача — как у мула.' },
  smg: { id: 'smg', name: 'ПП «Шершень» 10мм', cat: 'weapon', w: 3.5, price: 400, desc: 'Автоматический огонь, 30 патронов 10мм. Ведите очередь короткими.' },
  rifle: { id: 'rifle', name: 'Штурмовая винтовка «А-49»', cat: 'weapon', w: 7, price: 700, desc: 'Автомат 5.56: точен на дистанции, пока очередь короткая.' },
  hunting: { id: 'hunting', name: 'Охотничья винтовка «Беркут»', cat: 'weapon', w: 6, price: 450, desc: 'Оптика ×4, .308, заряжается по патрону. Один выстрел — одно решение.' },
  sawnoff: { id: 'sawnoff', name: 'Обрез «Двухстволка»', cat: 'weapon', w: 4, price: 150, desc: 'Два ствола, дробь 12к. В упор — страшно, дальше 10 м — щекотно.' },
  shotgun: { id: 'shotgun', name: 'Помповый дробовик «Фермер»', cat: 'weapon', w: 6, price: 380, desc: '6 патронов 12к, заряжается по одному. Для ближнего боя и крупных тварей.' },
  ammo44: { id: 'ammo44', name: 'Патроны .44', cat: 'ammo', w: 0, price: 5, desc: 'Для револьвера «Шериф».' },
  ammo556: { id: 'ammo556', name: 'Патроны 5.56', cat: 'ammo', w: 0, price: 3, desc: 'Для винтовки «А-49».' },
  tesla: { id: 'tesla', name: 'Разрядник «Гроза»', cat: 'weapon', w: 8, price: 1800, desc: 'Довоенная опытная работа из шахты № 9. Бьёт молнией, ест ячейки, радио рядом хрипит.' },
  ammo_arc: { id: 'ammo_arc', name: 'Ячейка разрядника', cat: 'ammo', w: 0, price: 12, desc: 'Для «Грозы». Тёплая даже зимой.' },
  ammo308: { id: 'ammo308', name: 'Патроны .308', cat: 'ammo', w: 0, price: 7, desc: 'Для «Беркута». Дорогие — не мажьте.' },
  shell12: { id: 'shell12', name: 'Дробь 12к', cat: 'ammo', w: 0, price: 4, desc: 'Для обреза и «Фермера».' },
  nade: { id: 'nade', name: 'Осколочная граната', cat: 'weapon', w: 0.5, price: 40, desc: '70 урона в радиусе 5 м. Своих задевает слабее.' },
  stim: { id: 'stim', name: 'Стимулятор', cat: 'aid', w: 0, price: 50, desc: '+60 ХП за 2 с. Медицина усиливает.', heal: 60, healTime: 2 },
  stew: { id: 'stew', name: 'Тушёнка «Купол»', cat: 'aid', w: 0.5, price: 15, desc: '+30 ХП за 5 с. Вкус детства.', heal: 30, healTime: 5 },
  cola: { id: 'cola', name: 'Ситро «Полдень»', cat: 'aid', w: 1, price: 20, desc: '+20 ХП и +20 ОД.', heal: 20, healTime: 3 },
  talons: { id: 'talons', name: 'Талоны Купола', cat: 'money', w: 0, price: 1, desc: 'Ходят только в убежищах. Снаружи — бумага.' },
  tape1: { id: 'tape1', name: 'Кассета Веры №1', cat: 'key', w: 0, price: 0, desc: '«Если вы это слышите — смотритель солгал. Дверь можно открыть…»' },
  card77: { id: 'card77', name: 'Ключ-карта «67»', cat: 'key', w: 0, price: 0, desc: 'Пропуск уровня 1. Пригодится, если придётся вернуться.' },
  baton: { id: 'baton', name: 'Дубинка охраны', cat: 'weapon', w: 2, price: 30, desc: 'Ближний бой: уберите ствол (X) и бейте ЛКМ. Сильнее и длиннее кулака.' },
  pins: { id: 'pins', name: 'Шпильки', cat: 'junk', w: 0, price: 3, desc: 'Для «Отмычки»: ломаются, если давить не туда.' },
  tape: { id: 'tape', name: 'Изолента', cat: 'junk', w: 0.1, price: 8, desc: 'Чинит всё. Почти.' },
  can: { id: 'can', name: 'Пустая банка', cat: 'junk', w: 0.1, price: 1, desc: 'Хлам для крафта.' },
  fuse: { id: 'fuse', name: 'Предохранитель', cat: 'junk', w: 0.2, price: 12, desc: 'Хлам для крафта: электроника.' },
  // ——— поверхность (M4–M5) ———
  caps: { id: 'caps', name: 'Крышки', cat: 'money', w: 0, price: 1, desc: 'Деньги пустоши. Наконец-то настоящие.' },
  tape2: { id: 'tape2', name: 'Кассета Веры №2', cat: 'key', w: 0, price: 0, desc: '«Я иду в Ржавый Брод. Если вы за мной — спросите обо мне на мосту.»' },
  water_filter: { id: 'water_filter', name: 'Фильтр для водяного бака', cat: 'key', w: 0, price: 0, desc: 'Запасной. Его ждут на водонапорной башне в Солнечных Холмах.' },
  ded_key: { id: 'ded_key', name: 'Ключ деда Архипа', cat: 'key', w: 0, price: 0, desc: 'От сундука в доме №15. Дед Архип разрешил.' },
  tape4: { id: 'tape4', name: 'Кассета Веры №4', cat: 'key', w: 0, price: 0, desc: '«Катализатор у Шиномонтажников, Регулятор в Гранд-Сити, Ядро в Убежище 12.»' },
  vinyl_twist: { id: 'vinyl_twist', name: 'Пластинка «Атомный твист»', cat: 'junk', w: 0.2, price: 60, desc: 'Подарок Кривого Лёни. Гули под неё когда-то танцевали.' },
  parcel: { id: 'parcel', name: 'Посылка для Пахома', cat: 'key', w: 0, price: 0, desc: 'Заказ с доски: отнести отшельнику на западе долины. Не трясти.' },
  water: { id: 'water', name: 'Очищенная вода', cat: 'aid', w: 0.5, price: 10, desc: '+15 ХП за 3 с.', heal: 15, healTime: 3 },
  bandage: { id: 'bandage', name: 'Бинт', cat: 'aid', w: 0.1, price: 12, desc: '+25 ХП за 4 с.', heal: 25, healTime: 4 },
  toaster: { id: 'toaster', name: 'Тостер', cat: 'junk', w: 1.5, price: 10, desc: 'Разбирается: сталь, медь, пружина.' },
  typewriter: { id: 'typewriter', name: 'Пишущая машинка', cat: 'junk', w: 4, price: 18, desc: 'Разбирается: пружины, винты, сталь.' },
  phone: { id: 'phone', name: 'Телефонный аппарат', cat: 'junk', w: 1.2, price: 12, desc: 'Разбирается: медь, пластмасса, электроника.' },
  clock: { id: 'clock', name: 'Будильник «Заря»', cat: 'junk', w: 0.5, price: 6, desc: 'Стрелки застыли на 9:47. Заводить бесполезно. Разбирается: пружина, винты.' },
  tube_radio: { id: 'tube_radio', name: 'Ламповый приёмник', cat: 'junk', w: 3, price: 25, desc: 'Разбирается: электроника, медь, пластмасса. Вера бы починила.' },
  cleaner: { id: 'cleaner', name: 'Бутыль чистящего средства', cat: 'junk', w: 0.8, price: 8, desc: 'Разбирается: химреактивы, пластмасса.' },
  rags: { id: 'rags', name: 'Тряпьё', cat: 'junk', w: 0.3, price: 2, desc: 'Разбирается: ткань.' },
  pipe: { id: 'pipe', name: 'Обрезок трубы', cat: 'junk', w: 1, price: 4, desc: 'Разбирается: сталь.' },
  steel: { id: 'steel', name: 'Сталь', cat: 'part', w: 0.2, price: 3, desc: 'Компонент для крафта.' },
  wood: { id: 'wood', name: 'Доски', cat: 'part', w: 0.3, price: 2, desc: 'Материал для строительства базы.' },
  concrete: { id: 'concrete', name: 'Бетон', cat: 'part', w: 0.5, price: 3, desc: 'Материал для строительства базы.' },
  copper: { id: 'copper', name: 'Медь', cat: 'part', w: 0.1, price: 5, desc: 'Компонент для крафта.' },
  spring: { id: 'spring', name: 'Пружина', cat: 'part', w: 0.05, price: 4, desc: 'Компонент для крафта.' },
  screw: { id: 'screw', name: 'Винты', cat: 'part', w: 0.05, price: 3, desc: 'Компонент для крафта.' },
  glue: { id: 'glue', name: 'Клей', cat: 'part', w: 0.1, price: 6, desc: 'Компонент для крафта.' },
  cloth: { id: 'cloth', name: 'Ткань', cat: 'part', w: 0.1, price: 2, desc: 'Компонент для крафта.' },
  plastic: { id: 'plastic', name: 'Пластмасса', cat: 'part', w: 0.1, price: 3, desc: 'Компонент для крафта.' },
  chem: { id: 'chem', name: 'Химреактивы', cat: 'part', w: 0.2, price: 8, desc: 'Компонент для крафта: химия и гранаты.' },
  // свой браслет: лежит в комнате жителя; пока не подобран — ни экрана браслета, ни телефона
  pulse3: { id: 'pulse3', name: 'Браслет «Пульс-3»', cat: 'key', w: 0, price: 0, desc: 'Личный браслет жителя: состояние, инвентарь, карта, радио. Снимается только вместе с рукой. Шутка. Наверное.' },
  // ——— добыча со зверей и машин ———
  venison: { id: 'venison', name: 'Оленина', cat: 'aid', w: 0.5, price: 14, desc: '+25 ХП за 6 с. Жёсткая, но честная.', heal: 25, healTime: 6 },
  crabmeat: { id: 'crabmeat', name: 'Мясо рака', cat: 'aid', w: 0.6, price: 18, desc: '+35 ХП за 6 с, +15 рад. Лучше пожарить на костре.', heal: 35, healTime: 6, rads: 15 },
  radshield: { id: 'radshield', name: 'Рад-Щит', cat: 'aid', w: 0.1, price: 60, desc: '+40% защиты от радиации на 3 мин.', radShield: 180 },
  radaway: { id: 'radaway', name: 'Рад-Вон', cat: 'aid', w: 0.2, price: 80, desc: '−150 рад за 10 с (капельница). Можно вколоть напарнику рядом.', radCure: 150, radCureTime: 10 },
  dirty_water: { id: 'dirty_water', name: 'Грязная вода', cat: 'aid', w: 0.5, price: 2, desc: '+10 ХП, +10 рад. Можно вскипятить на костре.', heal: 10, healTime: 3, rads: 10 },
  boiled_water: { id: 'boiled_water', name: 'Кипячёная вода', cat: 'aid', w: 0.5, price: 6, desc: '+12 ХП за 3 с, без радиации.', heal: 12, healTime: 3 },
  crab_roast: { id: 'crab_roast', name: 'Жареное мясо рака', cat: 'aid', w: 0.5, price: 24, desc: '+45 ХП за 5 с, +5 рад. После костра фонит втрое слабее.', heal: 45, healTime: 5, rads: 5 },
  venison_roast: { id: 'venison_roast', name: 'Жареная оленина', cat: 'aid', w: 0.5, price: 22, desc: '+40 ХП за 5 с. Горячая и сытная.', heal: 40, healTime: 5 },
  camp_kit: { id: 'camp_kit', name: 'Набор для костра', cat: 'aid', w: 1.2, price: 15, desc: 'Доски и тряпьё. Развести свой костёр в пустоши (горит 10 мин, не ближе 40 м от поселений).' },
  hide: { id: 'hide', name: 'Шкура', cat: 'junk', w: 0.8, price: 9, desc: 'Разбирается: ткань. Бакалейщик берёт с охотой.' },
  servo: { id: 'servo', name: 'Сервопривод «Купол-Строй»', cat: 'junk', w: 1.2, price: 30, desc: 'Разбирается: электроника, пружины, сталь.' },
  // места пустоши (places.ts): ключи и мёд
  king_key: { id: 'king_key', name: 'Ключ Короля Покрышек', cat: 'key', w: 0, price: 0, desc: 'Висел у Короля на шее, на верёвочке. Открывает сундук у трона.' },
  barn_key: { id: 'barn_key', name: 'Ключ от амбара', cat: 'key', w: 0, price: 0, desc: 'Ключ старосты Агафьи от амбара Сухого Ключа. Она носит его в кармане фартука.' },
  safe_key: { id: 'safe_key', name: 'Ключ от сейфа Головы', cat: 'key', w: 0, price: 0, desc: 'Голова Гайка трогает его, когда врёт.' },
  honey: { id: 'honey', name: 'Мёд пасечника', cat: 'aid', w: 0.4, price: 22, desc: '+35 ХП за 6 с. Пчёлы радиоактивные, мёд — нет. Почти.', heal: 35, healTime: 6 },
  pickles: { id: 'pickles', name: 'Соленья тётки Маланьи', cat: 'aid', w: 0.6, price: 14, desc: '+25 ХП за 5 с. Огурцы с огорода под Аркой, где сливают воду фонтанов.', heal: 25, healTime: 5 },
  prewar_letter: { id: 'prewar_letter', name: 'Довоенное письмо', cat: 'key', w: 0, price: 0, desc: 'Свежедоставленное Почтарём письмо из прошлого века. Записи — во вкладке ДАННЫЕ.' },
  prewar_fine: { id: 'prewar_fine', name: 'Штраф $25 (довоенный)', cat: 'junk', w: 0, price: 0, desc: 'Квитанция от регулировщика Жезла за проезд на красный. Бумага хрустит, как новая.' },
  // посёлок «Изделие» (M6.5 П1–П3)
  silence_ribbon: { id: 'silence_ribbon', name: 'Лента Тишины', cat: 'key', w: 0, price: 0, desc: 'Сшитая Сторожами лента с колокольчиком. +10% к защите от радиации.' },
  laptev_key: { id: 'laptev_key', name: 'Ключ шерифа Лаптева', cat: 'key', w: 0, price: 0, desc: 'Латунный ключ от склада участка в Изделии.' },
  fake_shard: { id: 'fake_shard', name: '«Осколок обшивки»', cat: 'junk', w: 0.3, price: 15, desc: 'Аристарх Пыль клянётся, что это кусок Изделия № 7. На деле — консервная жесть, потёртая напильником.' },
  tape_spool: { id: 'tape_spool', name: 'Магнитная катушка', cat: 'part', w: 0.1, price: 35, desc: 'Довоенная плёночная катушка — годится для починки повреждённых «Голосов Медногорска».' },
  yolka_board: { id: 'yolka_board', name: 'Плата контактов Ёлки', cat: 'key', w: 0.2, price: 0, desc: 'Переходник для шлейфа Изделия № 7. Без неё в корпус лезть опасно.' },
  reactor_card: { id: 'reactor_card', name: 'Пропуск «Солнце-2»', cat: 'key', w: 0, price: 0, desc: 'Магнитная карта инженера Зотова от технического люка под Изделием.' },
  light_robe: { id: 'light_robe', name: 'Риза Света', cat: 'key', w: 1.5, price: 0, desc: 'Свинцово-тканая накидка Свидетелей Воронки. +50% к защите от радиации.' },
  steady_hand: { id: 'steady_hand', name: 'Жетон «Твёрдая рука»', cat: 'key', w: 0, price: 0, desc: 'Награда шерифа Лаптева за обезвреживание «Изделия № 7». +10 к Взрывчатке.' },
  // П4–П6: Суд, Почта, Семенной Ковчег
  seed_ksusha: { id: 'seed_ksusha', name: 'Семена подсолнухов Ксюши', cat: 'key', w: 0.1, price: 0, desc: 'Ящик №114 из Семенного Ковчега. Подписано: «Ксюша Ремез, 2 «Б» класс».' },
  seed_pack: { id: 'seed_pack', name: 'Пакет семян Ковчега', cat: 'part', w: 0.1, price: 25, desc: 'Довоенные всхожие семена для грядок в Сухом Ключе, Изделии и на базе.' },
  mednogorsk_stamp: { id: 'mednogorsk_stamp', name: 'Почтовая марка Медногорска', cat: 'key', w: 0, price: 0, desc: 'Штемпель «23.10.2077» с почты Нюры.' },
  postman_bag: { id: 'postman_bag', name: 'Сумка почтальона', cat: 'key', w: 0.4, price: 0, desc: 'Кожаная сумка курьера Пустоши на 10 писем.' },
  elec: { id: 'elec', name: 'Электроника', cat: 'part', w: 0.1, price: 10, desc: 'Компонент для крафта.' },
  ...SHOW_ITEMS,
  ...MEDNOGORSK_ITEMS,
  ...HOMES_ITEMS,
  power_cell: { id: 'power_cell', name: 'Ядерная ячейка', cat: 'part', w: 3, price: 140, desc: 'Питание силовой брони. Применить в броне — заменить севшую. Если ячейка кончилась, броня возьмёт запасную из рюкзака сама.' },
  ...UNION_ITEMS,
  ...ZAVTRA_ITEMS,
  ...M11_ITEMS,
  ...M13_ITEMS, ...M09_ITEMS,
  ...PLATEAU_ITEMS,
  ...EXPO_ITEMS,
  ...PROGRESS_ITEMS,
  ...OPENING_ITEMS, ...ENTRY_ITEMS, ...UPRISING_ITEMS,
  ...STORY_ITEMS,
  ...VAULT_ITEMS,
};
export const CAT_NAMES: Record<ItemCat, string> = { weapon: 'Оружие', aid: 'Помощь', ammo: 'Патроны', junk: 'Хлам', part: 'Компоненты', key: 'Ключевое', money: 'Деньги' };
export type Inv = Record<string, number>;

/** Стартовый набор жителя (после побега из серверной у каждого есть пистолет «одолженный» у охраны — M01, стадия 2) */
/** Начало главы: оружия нет (пистолет — в своей комнате, ROOM_KIT в mission.ts); кассета найдена в серверной (M00) */
/** Стартовый набор жителя. Кассеты Веры № 1 здесь нет: её находят в серверной (M00), без пролога выдаёт Mission.ensureKit */
export const START_INV: Inv = { ammo10: 12, stim: 1, nade: 2, pins: 3 };
export const START_BG_ITEM: Record<number, Inv> = { 0: { card77: 1 }, 1: { baton: 1 }, 2: { tape: 2 }, 3: { stew: 3 }, 4: { ammo10: 12 }, 5: { cola: 1 } };

export const invWeight = (inv: Inv) => Object.entries(inv).reduce((s, [id, n]) => s + (ITEMS[id]?.w ?? 0) * n, 0);
export const carryLimit = (p: Profile) => 150 + 10 * p.stats['СИЛ'];
/** Лечение стимулятора с навыком Медицина: ×(1 + Медицина/100) */
export const healAmount = (def: ItemDef, medicine: number) => Math.round((def.heal ?? 0) * (def.id === 'stim' ? 1 + medicine / 100 : 1));
export function addItems(inv: Inv, add: Inv) { for (const [id, n] of Object.entries(add)) if (ITEMS[id] && n > 0) inv[id] = (inv[id] ?? 0) + n; return inv; }

// ——— лут ———
export interface LootRoll { item: string; chance: number; count: [number, number] }
export const LOOT_TABLES: Record<string, LootRoll[]> = {
  guardb: [{ item: 'baton', chance: 0.5, count: [1, 1] }, { item: 'stim', chance: 0.25, count: [1, 1] }, { item: 'talons', chance: 0.6, count: [2, 6] }, { item: 'pins', chance: 0.3, count: [1, 2] }],
  guard: [{ item: 'ammo10', chance: 1, count: [6, 12] }, { item: 'stim', chance: 0.2, count: [1, 1] }, { item: 'talons', chance: 0.6, count: [3, 8] }, { item: 'nade', chance: 0.1, count: [1, 1] }],
  hvat: [{ item: 'ammo10', chance: 1, count: [18, 24] }, { item: 'stim', chance: 1, count: [2, 2] }, { item: 'card77', chance: 1, count: [1, 1] }, { item: 'talons', chance: 1, count: [20, 30] }],
  ghoul: [{ item: 'can', chance: 0.4, count: [1, 2] }, { item: 'ammo10', chance: 0.3, count: [3, 6] }, { item: 'rags', chance: 0.3, count: [1, 2] }],
  raider: [{ item: 'caps', chance: 1, count: [6, 18] }, { item: 'ammo10', chance: 0.8, count: [6, 12] }, { item: 'pipe', chance: 0.3, count: [1, 1] }, { item: 'stim', chance: 0.1, count: [1, 1] }, { item: 'cleaner', chance: 0.2, count: [1, 1] }],
  raiderb: [{ item: 'caps', chance: 1, count: [4, 12] }, { item: 'pipe', chance: 0.5, count: [1, 1] }, { item: 'rags', chance: 0.4, count: [1, 2] }, { item: 'bandage', chance: 0.2, count: [1, 1] }],
  spiky: [{ item: 'caps', chance: 1, count: [60, 90] }, { item: 'shotgun', chance: 1, count: [1, 1] }, { item: 'shell12', chance: 1, count: [12, 18] }, { item: 'stim', chance: 1, count: [2, 2] }, { item: 'elec', chance: 1, count: [2, 2] }],
  raider_shot: [{ item: 'caps', chance: 1, count: [6, 16] }, { item: 'shell12', chance: 1, count: [4, 8] }, { item: 'sawnoff', chance: 0.25, count: [1, 1] }, { item: 'rags', chance: 0.3, count: [1, 1] }],
  raider_smg: [{ item: 'caps', chance: 1, count: [8, 20] }, { item: 'ammo10', chance: 1, count: [12, 24] }, { item: 'smg', chance: 0.15, count: [1, 1] }, { item: 'stim', chance: 0.1, count: [1, 1] }],
  raider_rifle: [{ item: 'caps', chance: 1, count: [10, 20] }, { item: 'ammo308', chance: 1, count: [3, 6] }, { item: 'hunting', chance: 0.15, count: [1, 1] }, { item: 'bandage', chance: 0.3, count: [1, 1] }],
  dog: [{ item: 'hide', chance: 0.5, count: [1, 1] }],
  crab: [{ item: 'crabmeat', chance: 1, count: [1, 2] }],
  bat: [{ item: 'hide', chance: 0.15, count: [1, 1] }],
  deer: [{ item: 'venison', chance: 1, count: [2, 3] }, { item: 'hide', chance: 1, count: [1, 1] }],
  sentry: [{ item: 'ammo556', chance: 1, count: [15, 30] }, { item: 'servo', chance: 0.6, count: [1, 1] }, { item: 'elec', chance: 0.6, count: [1, 2] }],
  drone: [{ item: 'elec', chance: 0.7, count: [1, 1] }, { item: 'fuse', chance: 0.5, count: [1, 1] }],
  loader: [{ item: 'servo', chance: 1, count: [2, 3] }, { item: 'steel', chance: 1, count: [3, 5] }, { item: 'elec', chance: 1, count: [1, 2] }],
  turret2: [{ item: 'ammo556', chance: 1, count: [10, 20] }, { item: 'elec', chance: 0.5, count: [1, 1] }],
  // места пустоши (places.ts)
  militia: [{ item: 'caps', chance: 1, count: [5, 15] }, { item: 'ammo556', chance: 1, count: [10, 20] }, { item: 'rifle', chance: 0.1, count: [1, 1] }, { item: 'bandage', chance: 0.4, count: [1, 1] }],
  raider_tower: [{ item: 'caps', chance: 1, count: [8, 18] }, { item: 'ammo308', chance: 1, count: [4, 8] }, { item: 'hunting', chance: 0.2, count: [1, 1] }],
  tireking: [{ item: 'king_key', chance: 1, count: [1, 1] }, { item: 'caps', chance: 1, count: [80, 120] }, { item: 'shotgun', chance: 1, count: [1, 1] }, { item: 'shell12', chance: 1, count: [16, 24] }, { item: 'stim', chance: 1, count: [2, 2] }],
  convoy_trader: [{ item: 'caps', chance: 1, count: [60, 120] }, { item: 'ammo44', chance: 1, count: [12, 18] }, { item: 'chem', chance: 1, count: [2, 4] }, { item: 'elec', chance: 0.6, count: [1, 2] }, { item: 'stim', chance: 0.6, count: [1, 2] }],
  convoy_guard: [{ item: 'caps', chance: 1, count: [10, 25] }, { item: 'ammo10', chance: 1, count: [20, 30] }, { item: 'smg', chance: 0.25, count: [1, 1] }],
  postman: [{ item: 'steel', chance: 1, count: [2, 3] }, { item: 'spring', chance: 1, count: [2, 3] }, { item: 'caps', chance: 1, count: [30, 30] }],
  mower: [{ item: 'steel', chance: 1, count: [2, 4] }, { item: 'spring', chance: 1, count: [1, 2] }, { item: 'elec', chance: 0.7, count: [1, 1] }],
  traffic_bot: [{ item: 'steel', chance: 1, count: [3, 4] }, { item: 'elec', chance: 1, count: [1, 2] }, { item: 'servo', chance: 0.8, count: [1, 1] }],
};
export function rollLoot(table: string, rnd = Math.random): Inv {
  const out: Inv = {};
  for (const r of LOOT_TABLES[table] ?? []) if (rnd() < r.chance) out[r.item] = (out[r.item] ?? 0) + r.count[0] + Math.floor(rnd() * (r.count[1] - r.count[0] + 1));
  return out;
}
/** Контейнеры уровня 1: содержимое у каждого игрока своё (инстансный лут — не надо делить) */
export interface Container { id: string; name: string; x: number; z: number; items: Inv
  /** Чужое (places.ts): взять на глазах жителей или ополчения — розыск в поселении */
  owner?: Town
  /** Заперто: навык [название, порог] или ключ-предмет */
  lock?: [string, number]; key?: string
  /** Появляется только с флагом (тайник Риты — после её освобождения) */
  needs?: string; /** Высота пола, если не на земле (второй этаж), и где верх предмета — для метки */ y?: number; top?: number }
export const CONTAINERS: Container[] = [
  { id: 'locker_post1', name: 'Шкафчик охраны', x: -17, z: 13.5, items: { ammo10: 12, stim: 1 } },
  { id: 'locker_post2', name: 'Шкафчик охраны', x: -17, z: 17.5, items: { nade: 1, stew: 1, pins: 2 } },
  { id: 'rack_post', name: 'Оружейная пирамида', x: -6.5, z: 18.2, items: { shotgun: 1, shell12: 12, ammo10: 24, baton: 1 } },
  { id: 'post_cache', name: 'Ящик дежурного', x: -5.4, z: 12.6, items: { stim: 2, nade: 2, bandage: 2, talons: 25 } },
  // техуровень: то, что припрятали ремонтники
  { id: 'tech_stash', name: 'Тайник ремонтников', x: 107, z: 38.6, items: { ammo10: 18, stim: 1, nade: 1, fuse: 1, stew: 1 } },
  { id: 'tech_locker', name: 'Шкаф химзащиты', x: 89.5, z: 14.6, items: { bandage: 1, water: 1, cleaner: 1 } },
  { id: 'office_locker', name: 'Шкаф смотрителя', x: 17, z: 13.5, items: { cola: 2, talons: 40, fuse: 1 } },
  { id: 'crate_atrium', name: 'Ящик снабжения', x: 12.5, z: -1.6, items: { stim: 1, fuse: 1, ammo10: 8 } },
  // поверхность: пригород Солнечные Холмы (у каждого своё содержимое)
  ...HOME_CONTAINERS, ...RUST_CONTAINERS,
  { id: 'road_crate', name: 'Ящик у дороги', x: 480, z: 93.8, items: { ammo10: 12, pipe: 1, fuse: 1 } },
  // пост «Купол-Строй» у шоссе (восточнее дороги, у реки): склад охраны поста
  { id: 'kupol_cache', name: 'Склад поста «Купол-Строй»', x: 966, z: 500.4, items: { rifle: 1, ammo556: 30, servo: 1 } },
  // логово рейдеров на востоке (заказ «Шипастый»): ящик с дробью
  { id: 'raider_stash', name: 'Рейдерская заначка', x: 572, z: 63, items: { shell12: 12, ammo44: 6, revolver44: 1 } },
  // места пустоши: деревня, город, Колесо, трейлеры, дирижабль, застава, хутор (places.ts)
  ...PLACE_CONTAINERS,
];
export const LOOT_RADIUS = 1.6, PICKUP_RADIUS = 1.4;
/** Передать напарнику: рядом (до 5 м); патроны — пачкой, остальное — по одному; ключевое и табельный пистолет не передаются (другие стволы — можно) */
export const GIVE_RADIUS = 5;
/** Пачка патронов (передача, торговля) */
export const AMMO_LOT: Record<string, number> = { ammo10: 12, ammo44: 6, ammo556: 15, ammo308: 5, shell12: 8, ammo_arc: 8 };
export const giveCount = (id: string, have: number) => Math.min(have, AMMO_LOT[id] ?? (id === 'talons' ? 10 : 1));
export const canGive = (id: string) => !!ITEMS[id] && ITEMS[id].cat !== 'key' && id !== 'pistol10';
