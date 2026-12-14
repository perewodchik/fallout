// Экономика (M5): торговцы Ржавого Брода, цены по Торговле и ХАР, разбор хлама, верстак (моды пистолета и химия), доска заказов.
// Документы: docs/systems/inventory-economy.md, docs/systems/crafting-mods.md. Числа — здесь, сервер и клиент считают одинаково.
import { ITEMS, type Inv } from './items.ts';
import { WEAPONS, type Weapon } from './combat.ts';
import type { Profile } from './profile.ts';
import { skillValue } from './profile.ts';

// ——— торговля ———
export interface Shop { id: string; name: string; title: string; caps: number
  /** Что продаёт: предмет → запас (обновляется при перезапуске хоста) */
  stock: Inv
  /** Что покупает: категории; × к цене продажи (коллекционер платит за хлам больше) */
  buys: string[]; bonus?: Record<string, number> }
export const SHOPS: Record<string, Shop> = {
  grisha: { id: 'grisha', name: 'Оружейник Гриша', title: 'ОРУЖИЕ · ГРИША', caps: 500, stock: { ammo10: 240, nade: 6, pistol10: 2 }, buys: ['weapon', 'ammo'] },
  faya: { id: 'faya', name: 'Бабка Фая', title: 'ХИМИЯ · БАБКА ФАЯ', caps: 350, stock: { stim: 8, bandage: 10, chem: 12, glue: 6 }, buys: ['aid', 'part'] },
  timofey: { id: 'timofey', name: 'Бакалейщик Тимофей', title: 'БАКАЛЕЯ', caps: 250, stock: { stew: 10, water: 12, cola: 6, cloth: 10 }, buys: ['aid', 'junk'] },
  // торгобот «Ларёк» — случайное событие у шоссе: немного всего и дороже нет
  robot: { id: 'robot', name: 'Торгобот «Ларёк»', title: 'ТОРГОБОТ «ЛАРЁК»', caps: 200, stock: { ammo10: 48, stim: 2, nade: 1, bandage: 3, glue: 2 }, buys: ['junk', 'weapon', 'ammo'] },
  zhora: { id: 'zhora', name: 'Коллекционер Жора', title: 'ХЛАМ · КОЛЛЕКЦИОНЕР', caps: 600, stock: { steel: 20, spring: 10, screw: 16, plastic: 12, copper: 8, elec: 4 }, buys: ['junk', 'part', 'money'], bonus: { junk: 1.5 } },
};
/** Цены (inventory-economy.md): продажа = base × (0,3 + 0,004×Торговля + 0,02×ХАР); покупка = base × (1,6 − 0,004×Торговля − 0,02×ХАР). disc — скидка (спасли караван) */
export function buyPrice(item: string, p: Profile, disc = 0) {
  const base = ITEMS[item]?.price ?? 0, k = Math.max(1.05, 1.6 - 0.004 * skillValue(p, 'Торговля') - 0.02 * p.stats['ХАР']);
  return Math.max(1, Math.round(base * k * (1 - disc)));
}
export function sellPrice(item: string, p: Profile, shop?: Shop) {
  const def = ITEMS[item]; if (!def || def.cat === 'key' || item === 'caps') return 0;
  const k = Math.min(0.95, 0.3 + 0.004 * skillValue(p, 'Торговля') + 0.02 * p.stats['ХАР']);
  return Math.max(1, Math.floor(def.price * k * (shop?.bonus?.[def.cat] ?? 1)));
}
/** Патроны продаются и покупаются пачкой */
export const lotSize = (item: string) => item === 'ammo10' ? 12 : 1;
export const canSellTo = (shop: Shop, item: string) => { const d = ITEMS[item]; return !!d && d.cat !== 'key' && item !== 'caps' && shop.buys.includes(d.cat); };

// ——— разбор хлама ———
export const SALVAGE: Record<string, Inv> = {
  toaster: { steel: 2, copper: 1, spring: 1 }, typewriter: { spring: 2, screw: 3, steel: 1 }, phone: { copper: 1, plastic: 1, elec: 1 },
  clock: { spring: 1, screw: 1 }, tube_radio: { elec: 2, copper: 1, plastic: 1 }, cleaner: { chem: 1, plastic: 1 }, rags: { cloth: 1 }, pipe: { steel: 1 },
  can: { steel: 1 }, fuse: { elec: 1, copper: 1 }, tape: { glue: 1 }, baton: { steel: 1, plastic: 1 },
};

// ——— верстак: моды пистолета и химия ———
export type ModSlot = 'barrel' | 'mag' | 'grip';
export interface ModDef { id: string; name: string; slot: ModSlot; desc: string; skill: [string, number]; cost: Inv
  dmg?: number; spread?: number; range?: number; mag?: number; reload?: number; silent?: boolean }
export const MODS: Record<string, ModDef> = {
  barrel_long: { id: 'barrel_long', name: 'Длинный ствол', slot: 'barrel', desc: '+10% урона, −25% разброса, +20% дальности', skill: ['Ремонт', 25], cost: { steel: 2, screw: 2 }, dmg: 1.1, spread: 0.75, range: 1.2 },
  silencer: { id: 'silencer', name: 'Глушитель', slot: 'barrel', desc: 'Выстрел слышно только вблизи (6 м) — остальные враги не сбегаются. −5% урона', skill: ['Ремонт', 35], cost: { steel: 1, cloth: 2, glue: 1, screw: 1 }, dmg: 0.95, silent: true },
  mag_big: { id: 'mag_big', name: 'Большой магазин', slot: 'mag', desc: '18 патронов вместо 12', skill: ['Ремонт', 30], cost: { steel: 2, spring: 2 }, mag: 18 },
  mag_fast: { id: 'mag_fast', name: 'Быстрый магазин', slot: 'mag', desc: 'Перезарядка на 40% быстрее', skill: ['Ремонт', 20], cost: { spring: 1, plastic: 1, screw: 1 }, reload: 0.6 },
  grip: { id: 'grip', name: 'Прорезиненная рукоять', slot: 'grip', desc: '−20% разброса (меньше отдача)', skill: ['Ремонт', 15], cost: { cloth: 1, glue: 1, plastic: 1 }, spread: 0.8 },
};
export const SLOT_NAMES: Record<ModSlot, string> = { barrel: 'Ствол', mag: 'Магазин', grip: 'Рукоять' };
export type Mods = Partial<Record<ModSlot, string>>;
/** Пистолет с модами: сервер (урон, магазин, перезарядка) и клиент (разброс, интерфейс) считают одинаково */
export function gunWith(mods: Mods | undefined, base: Weapon = WEAPONS.pistol10): Weapon {
  const w = { ...base };
  for (const id of Object.values(mods ?? {})) {
    const m = id ? MODS[id] : undefined; if (!m) continue;
    if (m.dmg) w.dmg *= m.dmg; if (m.spread) w.spread *= m.spread; if (m.range) w.range *= m.range; if (m.mag) w.mag = m.mag; if (m.reload) w.reload *= m.reload;
  }
  return w;
}
export const isSilent = (mods: Mods | undefined) => Object.values(mods ?? {}).some(id => id && MODS[id]?.silent);
/** Шум выстрела: враги в этом радиусе слышат и идут на стрелка (глушитель — 6 м) */
export const shotNoise = (mods: Mods | undefined) => isSilent(mods) ? 6 : 30;

export interface Recipe { id: string; name: string; desc: string; skill: [string, number]; cost: Inv; out: Inv }
export const RECIPES: Recipe[] = [
  { id: 'stim', name: 'Стимулятор', desc: '+60 ХП (с Медициной больше)', skill: ['Медицина', 30], cost: { chem: 2, glue: 1 }, out: { stim: 1 } },
  { id: 'bandage', name: 'Бинт', desc: '+25 ХП', skill: ['Медицина', 10], cost: { cloth: 2 }, out: { bandage: 1 } },
  { id: 'nade', name: 'Самодельная граната', desc: 'Банка, порох из химреактивов и немного веры', skill: ['Взрывчатка', 30], cost: { can: 1, chem: 2, steel: 1 }, out: { nade: 1 } },
  { id: 'ammo10', name: 'Патроны 10мм ×12', desc: 'Перезарядка гильз', skill: ['Ремонт', 20], cost: { steel: 1, chem: 1 }, out: { ammo10: 12 } },
  { id: 'water', name: 'Очищенная вода', desc: 'Фильтр из ткани и химии', skill: ['Наука', 15], cost: { cloth: 1, chem: 1 }, out: { water: 2 } },
];
export const hasItems = (inv: Inv, cost: Inv) => Object.entries(cost).every(([id, n]) => (inv[id] ?? 0) >= n);

// ——— доска заказов ———
export type JobKind = 'clear' | 'deliver' | 'fetch' | 'bounty';
export interface JobDef { id: string; kind: JobKind; title: string; text: string; caps: number; xp: number
  /** зачистка/награда: кого и где выставить */
  spawn?: [string, number, number][]
  /** «принести»: что сдать у доски */
  need?: Inv }
export const JOBS: JobDef[] = [
  { id: 'watertower', kind: 'clear', title: 'Зачистка: гули у водокачки', text: 'Гули заняли водокачку на западе пригорода. Вода нужна всем. — Мэр Ковыль', caps: 150, xp: 120,
    spawn: [['ghoul', 422, 40], ['ghoul', 428, 34], ['ghoul', 416, 30], ['ghoul', 432, 44]] },
  { id: 'roadpost', kind: 'clear', title: 'Рейдерский пост на шоссе', text: 'На шоссе южнее моста рейдеры собирают «пошлину» с торговцев. Разогнать. — Шериф Колт', caps: 220, xp: 150,
    spawn: [['raider', 528, 0], ['raider', 532, 6], ['raiderb', 524, -6]] },
  { id: 'parcel', kind: 'deliver', title: 'Доставка: посылка Пахому', text: 'Отнести посылку отшельнику Пахому на западный край долины, у скал. Не трясти. — Бабка Фая', caps: 120, xp: 80 },
  { id: 'fuses', kind: 'fetch', title: 'Сбор: три предохранителя', text: 'Для фонарей на мосту нужны три предохранителя. Сдать у доски. — Мэр Ковыль', caps: 100, xp: 60, need: { fuse: 3 } },
  { id: 'spiky', kind: 'bounty', title: 'Награда: рейдер Шипастый', text: 'Главарь рейдеров Шипастый засел в руинах на востоке долины. Живым не обязательно. — Шериф Колт', caps: 350, xp: 250,
    spawn: [['spiky', 566, 60], ['raider', 560, 66], ['raider', 570, 54]] },
];
/** Выполненный заказ возвращается на доску через JOB_COOLDOWN с */
export const JOB_COOLDOWN = 600;
export interface JobState { id: string; state: 'open' | 'active' | 'done'; left?: number; t?: number }

// ——— случайные события пустоши (docs/systems/world-events.md) ———
export type EventKind = 'caravan' | 'doll' | 'corpse' | 'robot' | 'picnic' | 'storm' | 'pack' | 'prophet';
export interface EventDef { name: string; radio: string; use?: boolean; hint?: string }
export const EVENTS: Record<EventKind, EventDef> = {
  caravan: { name: 'Караван под обстрелом', radio: 'Слышна стрельба у шоссе — кто-то зовёт на помощь!', use: true },
  doll: { name: 'Кукла посреди дороги', radio: 'На дороге впереди — что-то яркое. Слишком яркое.', use: true },
  corpse: { name: 'Мёртвый путник', radio: 'У обочины кто-то лежит. Не шевелится.', use: true },
  robot: { name: 'Торгобот «Ларёк»', radio: '«ЛАРЁК ОТКРЫТ! ЛАРЁК ОТКРЫТ!» — металлический голос с дороги.', use: true },
  picnic: { name: 'Брошенный пикник', radio: 'У дороги расстелено одеяло. Еда на месте. Людей нет.', use: true },
  storm: { name: 'Радиобуря', radio: 'Браслет трещит: радиобуря! Прячьтесь под крышу — в дома, автобусы, салун.' },
  pack: { name: 'Стая гулей', radio: 'Вой со стороны шоссе. Гули идут стаей.' },
  prophet: { name: 'Проповедник Ржавчины', radio: 'У дороги кто-то громко проповедует. Ржавчине.', use: true },
};
