// Предметы и инвентарь (весовой, патроны и ключевое — без веса). Числа — docs/content/items.md, docs/systems/inventory-economy.md
import type { Profile } from './profile.ts';

export type ItemCat = 'weapon' | 'aid' | 'ammo' | 'junk' | 'key' | 'money';
export interface ItemDef { id: string; name: string; cat: ItemCat; w: number; price: number; desc: string; heal?: number; healTime?: number }
export const ITEMS: Record<string, ItemDef> = {
  pistol10: { id: 'pistol10', name: 'Пистолет охраны 10мм', cat: 'weapon', w: 2.5, price: 120, desc: 'Табельный пистолет охраны Убежища 77. Надёжный, как смотритель.' },
  ammo10: { id: 'ammo10', name: 'Патроны 10мм', cat: 'ammo', w: 0, price: 2, desc: 'Подбираются сами, когда проходите рядом.' },
  nade: { id: 'nade', name: 'Осколочная граната', cat: 'weapon', w: 0.5, price: 40, desc: '70 урона в радиусе 5 м. Своих задевает слабее.' },
  stim: { id: 'stim', name: 'Стимулятор', cat: 'aid', w: 0, price: 50, desc: '+60 ХП за 2 с. Медицина усиливает.', heal: 60, healTime: 2 },
  stew: { id: 'stew', name: 'Тушёнка «Купол»', cat: 'aid', w: 0.5, price: 15, desc: '+30 ХП за 5 с. Вкус детства.', heal: 30, healTime: 5 },
  cola: { id: 'cola', name: 'Ядер-Кола', cat: 'aid', w: 1, price: 20, desc: '+20 ХП и +20 ОД.', heal: 20, healTime: 3 },
  talons: { id: 'talons', name: 'Талоны Купола', cat: 'money', w: 0, price: 1, desc: 'Ходят только в убежищах. Снаружи — бумага.' },
  tape1: { id: 'tape1', name: 'Кассета Веры №1', cat: 'key', w: 0, price: 0, desc: '«Если вы это слышите — смотритель солгал. Дверь можно открыть…»' },
  card77: { id: 'card77', name: 'Ключ-карта «77»', cat: 'key', w: 0, price: 0, desc: 'Пропуск уровня 1. Пригодится, если придётся вернуться.' },
  baton: { id: 'baton', name: 'Дубинка охраны', cat: 'weapon', w: 2, price: 30, desc: 'Ближний бой — следующий этап (пока для продажи).' },
  pins: { id: 'pins', name: 'Шпильки', cat: 'junk', w: 0, price: 3, desc: 'Для «Отмычки»: ломаются, если давить не туда.' },
  tape: { id: 'tape', name: 'Изолента', cat: 'junk', w: 0.1, price: 8, desc: 'Чинит всё. Почти.' },
  can: { id: 'can', name: 'Пустая банка', cat: 'junk', w: 0.1, price: 1, desc: 'Хлам для крафта.' },
  fuse: { id: 'fuse', name: 'Предохранитель', cat: 'junk', w: 0.2, price: 12, desc: 'Хлам для крафта: электроника.' },
};
export const CAT_NAMES: Record<ItemCat, string> = { weapon: 'Оружие', aid: 'Помощь', ammo: 'Патроны', junk: 'Хлам', key: 'Ключевое', money: 'Деньги' };
export type Inv = Record<string, number>;

/** Стартовый набор жителя (после побега из серверной у каждого есть пистолет «одолженный» у охраны — M01, стадия 2) */
/** Начало главы: оружия нет (пистолет — в своей комнате, ROOM_KIT в mission.ts); кассета найдена в серверной (M00) */
export const START_INV: Inv = { ammo10: 12, stim: 1, nade: 2, tape1: 1, pins: 3 };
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
  ghoul: [{ item: 'can', chance: 0.4, count: [1, 2] }, { item: 'ammo10', chance: 0.3, count: [3, 6] }],
};
export function rollLoot(table: string, rnd = Math.random): Inv {
  const out: Inv = {};
  for (const r of LOOT_TABLES[table] ?? []) if (rnd() < r.chance) out[r.item] = (out[r.item] ?? 0) + r.count[0] + Math.floor(rnd() * (r.count[1] - r.count[0] + 1));
  return out;
}
/** Контейнеры уровня 1: содержимое у каждого игрока своё (инстансный лут — не надо делить) */
export interface Container { id: string; name: string; x: number; z: number; items: Inv }
export const CONTAINERS: Container[] = [
  { id: 'locker_post1', name: 'Шкафчик охраны', x: -17, z: 13.5, items: { ammo10: 12, stim: 1 } },
  { id: 'locker_post2', name: 'Шкафчик охраны', x: -17, z: 17.5, items: { nade: 1, stew: 1, pins: 2 } },
  { id: 'rack_post', name: 'Оружейная пирамида', x: -6.5, z: 18.2, items: { ammo10: 24, baton: 1 } },
  { id: 'office_locker', name: 'Шкаф смотрителя', x: 17, z: 13.5, items: { cola: 2, talons: 40, fuse: 1 } },
  { id: 'crate_atrium', name: 'Ящик снабжения', x: 12.5, z: -1.6, items: { stim: 1, fuse: 1, ammo10: 8 } },
];
export const LOOT_RADIUS = 1.6, PICKUP_RADIUS = 1.4;
/** Передать напарнику: рядом (до 5 м); патроны — пачкой по 12, остальное — по одному; ключевое и пистолет в руках не передаются */
export const GIVE_RADIUS = 5;
export const giveCount = (id: string, have: number) => Math.min(have, id === 'ammo10' ? 12 : id === 'talons' ? 10 : 1);
export const canGive = (id: string) => !!ITEMS[id] && ITEMS[id].cat !== 'key' && id !== 'pistol10';
