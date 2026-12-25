// Экономика (M5): торговцы Ржавого Брода, цены по Торговле и ХАР, разбор хлама, верстак (моды пистолета и химия), доска заказов.
// Документы: docs/systems/inventory-economy.md, docs/systems/crafting-mods.md. Числа — здесь, сервер и клиент считают одинаково.
import { ITEMS, AMMO_LOT, type Inv } from './items.ts';
import { WEAPONS, type Weapon } from './combat.ts';
import type { Profile } from './profile.ts';
import { skillValue } from './profile.ts';
import type { Town } from './places.ts';
import { M09_SHOP } from './legends/m09.ts';
import { UNION_SHOPS } from './legends/union.ts';
import { SLUM_TRADE } from './legends/slums.ts';

// ——— торговля ———
export interface Shop { id: string; name: string; title: string; caps: number
  /** Что продаёт: предмет → запас (обновляется при перезапуске хоста) */
  stock: Inv
  /** Что покупает: категории; × к цене продажи (коллекционер платит за хлам больше) */
  buys: string[]; bonus?: Record<string, number>
  /** Лавка поселения (places.ts): в розыске не обслуживают */
  town?: Town }
export const SHOPS: Record<string, Shop> = {
  grisha: { id: 'grisha', name: 'Оружейник Гриша', title: 'ОРУЖИЕ · ГРИША', caps: 500, stock: { ammo10: 240, ammo44: 36, shell12: 64, ammo556: 90, ammo308: 20, nade: 6, pistol10: 2, revolver44: 1, sawnoff: 2, shotgun: 1, smg: 1, hunting: 1 }, buys: ['weapon', 'ammo'] },
  faya: { id: 'faya', name: 'Бабка Фая', title: 'ХИМИЯ · БАБКА ФАЯ', caps: 350, stock: { stim: 8, bandage: 10, chem: 12, glue: 6, radshield: 3, radaway: 2 }, buys: ['aid', 'part'] },
  timofey: { id: 'timofey', name: 'Бакалейщик Тимофей', title: 'БАКАЛЕЯ', caps: 250, stock: { stew: 10, water: 12, cola: 6, cloth: 10, camp_kit: 4 }, buys: ['aid', 'junk'], bonus: { aid: 1.3 } },
  // торгобот «Ларёк» — случайное событие у шоссе: немного всего и дороже нет
  robot: { id: 'robot', name: 'Торгобот «Ларёк»', title: 'ТОРГОБОТ «ЛАРЁК»', caps: 200, stock: { ammo10: 48, stim: 2, nade: 1, bandage: 3, glue: 2, radshield: 2, radaway: 1 }, buys: ['junk', 'weapon', 'ammo'] },
  zhora: { id: 'zhora', name: 'Коллекционер Жора', title: 'ХЛАМ · КОЛЛЕКЦИОНЕР', caps: 600, stock: { steel: 40, wood: 40, concrete: 30, spring: 10, screw: 16, plastic: 12, copper: 8, elec: 4 }, buys: ['junk', 'part', 'money'], bonus: { junk: 1.5 } },
  tosya: { id: 'tosya', name: 'Лавочница Тося', title: 'СОЛНЕЧНЫЕ ХОЛМЫ · ТОСЯ', caps: 120, stock: { ammo10: 60, bandage: 5, stim: 2, water: 8, stew: 5, cloth: 6 }, buys: ['aid', 'junk', 'ammo'] },
  // ——— места пустоши (places.ts) ———
  luka: { id: 'luka', name: 'Фермер Лука', title: 'СУХОЙ КЛЮЧ · ЛУКА', caps: 200, town: 'klyuch', stock: { venison: 6, water: 10, stew: 6, cloth: 12, wood: 20, camp_kit: 3 }, buys: ['aid', 'junk'], bonus: { aid: 1.2 } },
  vintik: { id: 'vintik', name: 'Механик Винтик', title: 'ГОРА МУСОРА · ОРУЖИЕ', caps: 600, town: 'gora', stock: { ammo10: 200, ammo556: 120, ammo308: 30, ammo_arc: 16, shell12: 48, ammo44: 30, rifle: 1, smg: 1, revolver44: 1, nade: 4 }, buys: ['weapon', 'ammo'] },
  klepa: { id: 'klepa', name: 'Старьёвщица Клёпа', title: 'ГОРА МУСОРА · ХЛАМ', caps: 400, town: 'gora', stock: { steel: 30, screw: 20, spring: 12, copper: 10, plastic: 12, elec: 6, glue: 6, tape: 4 }, buys: ['junk', 'part'], bonus: { junk: 1.4 } },
  bint: { id: 'bint', name: 'Фельдшер Бинт', title: 'ГОРА МУСОРА · МЕДПУНКТ', caps: 350, town: 'gora', stock: { stim: 10, bandage: 12, chem: 8, water: 6, radshield: 6, radaway: 5 }, buys: ['aid', 'part'] },
  lyusya: { id: 'lyusya', name: 'Барменша Люся', title: 'БАР «ШЕСТЕРЁНКА»', caps: 300, town: 'gora', stock: { cola: 12, water: 10, stew: 8, honey: 3 }, buys: ['aid', 'junk'] },
  rita: { id: 'rita', name: 'Торговка Рита', title: 'ГОРА МУСОРА · РИТА', caps: 500, town: 'gora', stock: { hunting: 1, shotgun: 1, ammo308: 30, shell12: 40, stim: 6, nade: 3, servo: 2 }, buys: ['weapon', 'ammo', 'aid', 'junk', 'part'] },
  efim: { id: 'efim', name: 'Пасечник Ефим', title: 'ХУТОР · МЁД', caps: 150, town: 'hutor', stock: { honey: 12, water: 6, venison: 3 }, buys: ['aid', 'junk'] },
  // посёлок «Изделие» (M6.5 П1)
  varvara: { id: 'varvara', name: 'Варвара Кнут', title: 'БАР «ПОСЛЕДНИЙ ЗВОНОК»', caps: 380, town: 'izdelie', stock: { cola: 10, water: 10, stew: 8, venison_roast: 4, camp_kit: 3, radshield: 2 }, buys: ['aid', 'junk'] },
  yolka: { id: 'yolka', name: 'Мастер Ёлка', title: 'МАСТЕРСКАЯ ЁЛКИ', caps: 420, town: 'izdelie', stock: { steel: 24, copper: 14, elec: 8, screw: 18, spring: 10, fuse: 4, tape: 4, ammo10: 96, pins: 6 }, buys: ['junk', 'part', 'weapon'], bonus: { part: 1.25 } },
  pyl: { id: 'pyl', name: 'Аристарх Пыль', title: 'ЛАВКА «ПОДЛИННИКИ ПРОШЛОГО»', caps: 480, town: 'izdelie', stock: { fake_shard: 4, tape_spool: 3, clock: 3, tube_radio: 2, phone: 2, radshield: 3, radaway: 2, ammo44: 24 }, buys: ['junk', 'part', 'aid'], bonus: { junk: 1.45 } },
  convoy: { id: 'convoy', name: 'Обозник Савва', title: 'ОБОЗ «МЕДНЫЙ ПУТЬ»', caps: 600, stock: { ammo10: 120, ammo556: 60, ammo44: 24, stim: 6, chem: 6, elec: 4, copper: 10, revolver44: 1, hunting: 1 }, buys: ['weapon', 'ammo', 'aid', 'junk', 'part'] },
  opis: { id: 'opis', name: 'Сестра Опись', title: 'АРСЕНАЛ-9 · СКЛАД ОРДЕНА', caps: 700, town: 'arsenal', stock: { power_cell: 4, ammo556: 180, ammo_arc: 48, ammo308: 30, nade: 6, stim: 6, radaway: 3, servo: 3, elec: 8 }, buys: ['weapon', 'ammo', 'part', 'junk'], bonus: { part: 1.3 } },
  // Толкучка «Прогресса», Сто первый километр и гастроном «Изобилие» (legends/progress.ts, #094, #129)
  kesha: { id: 'kesha', name: 'Радист Кеша', title: 'ТОЛКУЧКА · РАДИОДЕТАЛИ', caps: 300, stock: { elec: 6, copper: 12, fuse: 4, tape: 3, tube_radio: 1 }, buys: ['part', 'junk'] },
  malanya: { id: 'malanya', name: 'Тётка Маланья', title: 'ТОЛКУЧКА · СОЛЕНЬЯ', caps: 200, stock: { pickles: 10, stew: 4, water: 10 }, buys: ['aid', 'junk'] },
  izobilie: { id: 'izobilie', name: 'Завмаг Галина Сергеевна', title: 'ГАСТРОНОМ «ИЗОБИЛИЕ»', caps: 650, stock: { stew: 14, water: 16, cola: 12, honey: 6, venison: 6, pickles: 8, stim: 6, bandage: 10, radshield: 4, radaway: 3, cloth: 8, camp_kit: 3 }, buys: ['aid', 'junk', 'part'], bonus: { aid: 1.15 } },
  vault67: M09_SHOP,   // склад Убежища 67, если дверь открыли (M09)
  ...UNION_SHOPS,
  ...SLUM_TRADE,   // барахольщик у Арки, Сто первый (legends/slums.ts)
};
/** Цены (inventory-economy.md): продажа = base × (0,3 + 0,004×Торговля + 0,02×ХАР); покупка = base × (1,6 − 0,004×Торговля − 0,02×ХАР). disc — скидка (спасли караван) */
export function buyPrice(item: string, p: Profile, disc = 0) {
  const base = ITEMS[item]?.price ?? 0, k = Math.max(1.05, 1.6 - 0.004 * skillValue(p, 'Торговля') - 0.02 * p.stats['ХАР']);
  return Math.max(1, Math.round(base * k * (1 - disc)));
}
/** Скидка покупателю: 10% за спасённый караван; склад Ордена — 20%, если Алтын стал Стражем */
export const shopDisc = (shop: string, caravan: boolean, persona?: unknown) => Math.max(caravan ? 0.1 : 0, shop === 'opis' && persona === 'warden' ? 0.2 : 0);
export function sellPrice(item: string, p: Profile, shop?: Shop) {
  const def = ITEMS[item]; if (!def || def.cat === 'key' || item === 'caps') return 0;
  const k = Math.min(0.95, 0.3 + 0.004 * skillValue(p, 'Торговля') + 0.02 * p.stats['ХАР']);
  return Math.max(1, Math.floor(def.price * k * (shop?.bonus?.[def.cat] ?? 1)));
}
/** Патроны продаются и покупаются пачкой */
export const lotSize = (item: string) => AMMO_LOT[item] ?? 1;
export const canSellTo = (shop: Shop, item: string) => { const d = ITEMS[item]; return !!d && d.cat !== 'key' && item !== 'caps' && shop.buys.includes(d.cat); };

// ——— разбор хлама ———
export const SALVAGE: Record<string, Inv> = {
  toaster: { steel: 2, copper: 1, spring: 1 }, typewriter: { spring: 2, screw: 3, steel: 1 }, phone: { copper: 1, plastic: 1, elec: 1 },
  clock: { spring: 1, screw: 1 }, tube_radio: { elec: 2, copper: 1, plastic: 1 }, cleaner: { chem: 1, plastic: 1 }, rags: { cloth: 1 }, pipe: { steel: 1 },
  can: { steel: 1 }, fuse: { elec: 1, copper: 1 }, tape: { glue: 1 }, baton: { steel: 1, plastic: 1 },
  hide: { cloth: 2 }, servo: { elec: 1, spring: 2, steel: 1 },
};

// ——— верстак: моды стволов и химия ———
/** Слот пистолета — без приставки (так лежит в старых сохранениях), остальных стволов — «ствол:слот» */
export type ModSlot = string;
export interface ModDef { id: string; name: string; /** какой ствол; нет — пистолет */ gun?: string; slot: ModSlot; desc: string; skill: [string, number]; cost: Inv
  dmg?: number; spread?: number; range?: number; mag?: number; reload?: number; silent?: boolean }
export const MODS: Record<string, ModDef> = {
  barrel_long: { id: 'barrel_long', name: 'Длинный ствол', slot: 'barrel', desc: '+10% урона, −25% разброса, +20% дальности', skill: ['Ремонт', 25], cost: { steel: 2, screw: 2 }, dmg: 1.1, spread: 0.75, range: 1.2 },
  silencer: { id: 'silencer', name: 'Глушитель', slot: 'barrel', desc: 'Выстрел слышно только вблизи (6 м) — остальные враги не сбегаются. −5% урона', skill: ['Ремонт', 35], cost: { steel: 1, cloth: 2, glue: 1, screw: 1 }, dmg: 0.95, silent: true },
  mag_big: { id: 'mag_big', name: 'Большой магазин', slot: 'mag', desc: '18 патронов вместо 12', skill: ['Ремонт', 30], cost: { steel: 2, spring: 2 }, mag: 18 },
  mag_fast: { id: 'mag_fast', name: 'Быстрый магазин', slot: 'mag', desc: 'Перезарядка на 40% быстрее', skill: ['Ремонт', 20], cost: { spring: 1, plastic: 1, screw: 1 }, reload: 0.6 },
  grip: { id: 'grip', name: 'Прорезиненная рукоять', slot: 'grip', desc: '−20% разброса (меньше отдача)', skill: ['Ремонт', 15], cost: { cloth: 1, glue: 1, plastic: 1 }, spread: 0.8 },
  revolver_barrel: { id: 'revolver_barrel', name: 'Усиленный ствол', gun: 'revolver44', slot: 'revolver44:barrel', desc: '+12% урона, +15% дальности', skill: ['Ремонт', 35], cost: { steel: 3, screw: 1 }, dmg: 1.12, range: 1.15 },
  revolver_loader: { id: 'revolver_loader', name: 'Скорозарядник', gun: 'revolver44', slot: 'revolver44:mag', desc: 'Перезарядка на 45% быстрее', skill: ['Ремонт', 30], cost: { spring: 2, plastic: 1 }, reload: 0.55 },
  smg_silencer: { id: 'smg_silencer', name: 'Глушитель', gun: 'smg', slot: 'smg:barrel', desc: 'Выстрел слышно только в 8 м. −8% урона', skill: ['Ремонт', 45], cost: { steel: 2, cloth: 2, glue: 2, screw: 1 }, dmg: 0.92, silent: true },
  smg_drum: { id: 'smg_drum', name: 'Барабан на 50', gun: 'smg', slot: 'smg:mag', desc: '50 патронов вместо 30, перезарядка на 20% дольше', skill: ['Ремонт', 40], cost: { steel: 3, spring: 3 }, mag: 50, reload: 1.2 },
  smg_grip: { id: 'smg_grip', name: 'Передняя рукоять', gun: 'smg', slot: 'smg:grip', desc: '−30% разброса', skill: ['Ремонт', 30], cost: { plastic: 2, glue: 1, screw: 1 }, spread: 0.7 },
  rifle_barrel: { id: 'rifle_barrel', name: 'Тяжёлый ствол', gun: 'rifle', slot: 'rifle:barrel', desc: '+12% урона, −15% разброса', skill: ['Ремонт', 50], cost: { steel: 4, screw: 2 }, dmg: 1.12, spread: 0.85 },
  rifle_mag: { id: 'rifle_mag', name: 'Магазин на 45', gun: 'rifle', slot: 'rifle:mag', desc: '45 патронов вместо 30', skill: ['Ремонт', 45], cost: { steel: 3, spring: 2 }, mag: 45 },
  hunting_barrel: { id: 'hunting_barrel', name: 'Прецизионный ствол', gun: 'hunting', slot: 'hunting:barrel', desc: '+15% урона, −40% разброса', skill: ['Ремонт', 50], cost: { steel: 3, screw: 3 }, dmg: 1.15, spread: 0.6 },
  hunting_mag: { id: 'hunting_mag', name: 'Магазин на 8', gun: 'hunting', slot: 'hunting:mag', desc: '8 патронов вместо 5', skill: ['Ремонт', 40], cost: { steel: 2, spring: 2 }, mag: 8 },
  sawnoff_choke: { id: 'sawnoff_choke', name: 'Чок', gun: 'sawnoff', slot: 'sawnoff:barrel', desc: '−30% разброса дроби', skill: ['Ремонт', 25], cost: { steel: 1, screw: 1 }, spread: 0.7 },
  shotgun_choke: { id: 'shotgun_choke', name: 'Чок', gun: 'shotgun', slot: 'shotgun:barrel', desc: '−30% разброса дроби, +15% дальности', skill: ['Ремонт', 30], cost: { steel: 2, screw: 1 }, spread: 0.7, range: 1.15 },
  shotgun_tube: { id: 'shotgun_tube', name: 'Удлинённый подствольник', gun: 'shotgun', slot: 'shotgun:mag', desc: '9 патронов вместо 6', skill: ['Ремонт', 35], cost: { steel: 2, spring: 2 }, mag: 9 },
};
export const modGun = (m: ModDef) => m.gun ?? 'pistol10';
export const gunMods = (gun: string) => Object.values(MODS).filter(m => modGun(m) === gun);
const SLOTS: Record<string, string> = { barrel: 'Ствол', mag: 'Магазин', grip: 'Рукоять' };
export const slotName = (s: ModSlot) => SLOTS[s.split(':').pop()!] ?? s;
export type Mods = Partial<Record<ModSlot, string>>;
/** Ствол с его модами: сервер (урон, магазин, перезарядка) и клиент (разброс, интерфейс) считают одинаково */
export function gunWith(mods: Mods | undefined, base: Weapon = WEAPONS.pistol10): Weapon {
  const w = { ...base };
  for (const id of Object.values(mods ?? {})) {
    const m = id ? MODS[id] : undefined; if (!m || modGun(m) !== base.id) continue;
    if (m.dmg) w.dmg *= m.dmg; if (m.spread) w.spread *= m.spread; if (m.range) w.range *= m.range; if (m.mag) w.mag = m.mag; if (m.reload) w.reload *= m.reload;
  }
  return w;
}
export const isSilent = (mods: Mods | undefined, gun = 'pistol10') => Object.values(mods ?? {}).some(id => id && MODS[id]?.silent && modGun(MODS[id]) === gun);
/** Шум выстрела: враги в этом радиусе слышат и идут на стрелка (глушитель — 6 м) */
export const shotNoise = (mods: Mods | undefined) => isSilent(mods) ? 6 : 30;
/** Ствол в руках с модами верстака */
/** Ствол с модами; perks — перки стрелка («Ковбой»: револьвер и охотничья винтовка на 20% быстрее) */
export function weaponOf(id: string, mods?: Mods, perks?: string[]): Weapon {
  const w = gunWith(mods, WEAPONS[id] ?? WEAPONS.pistol10);
  if (perks?.includes('cowboy') && (w.cls === 'revolver' || w.cls === 'sniper')) w.rate *= 1.2;
  return w;
}
/** Шум выстрела ствола: пистолет — 30 м (с глушителем 6), винтовки громче */
export const noiseOf = (id: string, mods?: Mods) => (WEAPONS[id] ?? WEAPONS.pistol10).id === 'pistol10' ? shotNoise(mods) : isSilent(mods, id) ? 8 : WEAPONS[id].noise;

export interface Recipe { id: string; name: string; desc: string; skill: [string, number]; cost: Inv; out: Inv }
export const RECIPES: Recipe[] = [
  { id: 'stim', name: 'Стимулятор', desc: '+60 ХП (с Медициной больше)', skill: ['Медицина', 30], cost: { chem: 2, glue: 1 }, out: { stim: 1 } },
  { id: 'bandage', name: 'Бинт', desc: '+25 ХП', skill: ['Медицина', 10], cost: { cloth: 2 }, out: { bandage: 1 } },
  { id: 'nade', name: 'Самодельная граната', desc: 'Банка, порох из химреактивов и немного веры', skill: ['Взрывчатка', 30], cost: { can: 1, chem: 2, steel: 1 }, out: { nade: 1 } },
  { id: 'ammo10', name: 'Патроны 10мм ×12', desc: 'Перезарядка гильз', skill: ['Ремонт', 20], cost: { steel: 1, chem: 1 }, out: { ammo10: 12 } },
  { id: 'water', name: 'Очищенная вода', desc: 'Фильтр из ткани и химии', skill: ['Наука', 15], cost: { cloth: 1, chem: 1 }, out: { water: 2 } },
  { id: 'camp_kit', name: 'Набор для костра', desc: 'Развести костёр в пустоши на 10 мин', skill: ['Ремонт', 0], cost: { wood: 2, rags: 1 }, out: { camp_kit: 1 } },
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
    spawn: [['raider', 528, 0], ['raider_smg', 532, 6], ['raiderb', 524, -6]] },
  { id: 'parcel', kind: 'deliver', title: 'Доставка: посылка Пахому', text: 'Отнести посылку отшельнику Пахому на западный край долины, у скал. Не трясти. — Бабка Фая', caps: 120, xp: 80 },
  { id: 'fuses', kind: 'fetch', title: 'Сбор: три предохранителя', text: 'Для фонарей на мосту нужны три предохранителя. Сдать у доски. — Мэр Ковыль', caps: 100, xp: 60, need: { fuse: 3 } },
  { id: 'spiky', kind: 'bounty', title: 'Награда: рейдер Шипастый', text: 'Главарь рейдеров Шипастый засел в руинах на востоке долины. Живым не обязательно. — Шериф Колт', caps: 350, xp: 250,
    spawn: [['spiky', 566, 60], ['raider_shot', 560, 66], ['raider_rifle', 570, 54]] },
];
/** Выполненный заказ возвращается на доску через JOB_COOLDOWN с */
export const JOB_COOLDOWN = 600;
export interface JobState { id: string; state: 'open' | 'active' | 'done'; left?: number; t?: number }

// ——— случайные события пустоши (docs/systems/world-events.md) ———
export type EventKind = 'caravan' | 'doll' | 'corpse' | 'robot' | 'picnic' | 'storm' | 'pack' | 'prophet' | 'dogs' | 'drones' | 'convoy';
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
  dogs: { name: 'Стая псов', radio: 'Лай и визг у дороги — пустошные псы кого-то загнали.' },
  convoy: { name: 'Торговый обоз на привале', radio: 'На дороге впереди стоит обоз: телега, двое с автоматами и торговец. Мирные. Пока что.', use: true, hint: 'E — поговорить с обозником' },
  drones: { name: 'Патруль «Купол-Строй»', radio: 'Браслет ловит чужую частоту: «ПАТРУЛЬ. НАРУШИТЕЛИ БУДУТ УСТРАНЕНЫ». Дроны над шоссе.' },
};
