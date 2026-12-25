// Бой: оружие, урон, хитскан, враги. Числа — docs/balance.md и docs/content/weapons.md, правила — docs/systems/combat.md
import { terrainAt } from './ground.ts';
import type { Box } from './world.ts';

/** Класс оружия: от него — поза и звук; hands 2 — длинное (приклад у плеча, левая рука у цевья в виде от 1-го лица) */
export type WeaponClass = 'pistol' | 'revolver' | 'smg' | 'rifle' | 'shotgun' | 'sniper';
export interface Weapon { id: string; name: string; dmg: number; rate: number; mag: number; reload: number; spread: number; range: number; skill: string
  /** Патрон (предмет инвентаря) */
  ammo: string; cls: WeaponClass; hands: 1 | 2
  /** Дробь: столько дробин за выстрел, каждая — со своим разбросом и уроном dmg */
  pellets?: number
  /** Автоматический огонь (держать ЛКМ); иначе — одиночные (каждый выстрел — новое нажатие) */
  auto?: boolean
  /** Отдача: подброс ствола за выстрел (рад) и случайный увод вбок; ствол сам возвращается на ~60% */
  kick: number; sway: number
  /** Нарастание разброса от выстрела к выстрелу (очередь «уводит»), спадает за ~0,4 с */
  bloom: number
  /** Урон полный до falloff м, дальше линейно падает до 50% к range */
  falloff: number
  /** Поле зрения при ПКМ (градусы); scope — оптика: затемнение вокруг круга и дыхание */
  zoom: number; scope?: boolean
  /** Перезарядка по одному патрону (помпа, продольный затвор): reload — время на один патрон */
  perRound?: boolean
  /** Громкость выстрела: на сколько метров его слышат враги */
  noise: number
  /** Конец ствола в координатах модели (как у пистолета: ствол по +X, спуск в 0,053/0,026) — вспышка и трассер */
  muzzle: [number, number, number] }
/** Огнестрел игрока (docs/content/weapons.md): номера и названия — из каталога. Модели — Quaternius Ultimate Gun Pack (CC0), пистолет — Poly Haven */
export const WEAPONS: Record<string, Weapon> = {
  pistol10: { id: 'pistol10', name: 'Пистолет охраны 10мм', dmg: 18, rate: 3.0, mag: 12, reload: 1.6, spread: 0.018, range: 60, skill: 'Лёгкое оружие',
    ammo: 'ammo10', cls: 'pistol', hands: 1, kick: 0.012, sway: 0.006, bloom: 0.35, falloff: 25, zoom: 52, noise: 30, muzzle: [0.17, 0.06, 0] },
  revolver44: { id: 'revolver44', name: 'Револьвер «Шериф» .44', dmg: 45, rate: 1.2, mag: 6, reload: 2.8, spread: 0.012, range: 70, skill: 'Лёгкое оружие',
    ammo: 'ammo44', cls: 'revolver', hands: 1, kick: 0.05, sway: 0.016, bloom: 0.6, falloff: 30, zoom: 50, noise: 36, muzzle: [0.23, 0.09, 0] },
  smg: { id: 'smg', name: 'Пистолет-пулемёт «Шершень» 10мм', dmg: 12, rate: 10, mag: 30, reload: 2.2, spread: 0.03, range: 45, skill: 'Лёгкое оружие',
    ammo: 'ammo10', cls: 'smg', hands: 2, auto: true, kick: 0.0075, sway: 0.007, bloom: 0.12, falloff: 18, zoom: 55, noise: 30, muzzle: [0.32, 0.07, 0] },
  rifle: { id: 'rifle', name: 'Штурмовая винтовка «А-49»', dmg: 16, rate: 8, mag: 30, reload: 2.6, spread: 0.02, range: 100, skill: 'Лёгкое оружие',
    ammo: 'ammo556', cls: 'rifle', hands: 2, auto: true, kick: 0.011, sway: 0.006, bloom: 0.14, falloff: 45, zoom: 45, noise: 42, muzzle: [0.6, 0.065, 0] },
  hunting: { id: 'hunting', name: 'Охотничья винтовка «Беркут»', dmg: 55, rate: 0.8, mag: 5, reload: 0.6, spread: 0.004, range: 160, skill: 'Лёгкое оружие',
    ammo: 'ammo308', cls: 'sniper', hands: 2, kick: 0.07, sway: 0.012, bloom: 1, falloff: 120, zoom: 16, scope: true, perRound: true, noise: 48, muzzle: [0.84, 0.115, 0] },
  sawnoff: { id: 'sawnoff', name: 'Обрез «Двухстволка»', dmg: 8, rate: 3, mag: 2, reload: 2.2, spread: 0.085, range: 25, skill: 'Лёгкое оружие',
    ammo: 'shell12', cls: 'shotgun', hands: 2, pellets: 8, kick: 0.08, sway: 0.025, bloom: 0.5, falloff: 7, zoom: 60, noise: 40, muzzle: [0.59, 0.11, 0] },
  shotgun: { id: 'shotgun', name: 'Помповый дробовик «Фермер»', dmg: 8, rate: 1.1, mag: 6, reload: 0.5, spread: 0.055, range: 35, skill: 'Лёгкое оружие',
    ammo: 'shell12', cls: 'shotgun', hands: 2, pellets: 8, kick: 0.065, sway: 0.02, bloom: 0.5, falloff: 12, zoom: 55, perRound: true, noise: 40, muzzle: [0.76, 0.1, 0] },
  tesla: { id: 'tesla', name: 'Разрядник «Гроза»', dmg: 62, rate: 1.3, mag: 8, reload: 2.8, spread: 0.012, range: 55, skill: 'Энергооружие',
    ammo: 'ammo_arc', cls: 'rifle', hands: 2, kick: 0.03, sway: 0.012, bloom: 0.4, falloff: 30, zoom: 50, noise: 38, muzzle: [0.6, 0.065, 0] },
};
/** Порядок в кольце выбора (колесо мыши) и номер в снимке (0 — без оружия) */
export const WEAPON_IDS = ['pistol10', 'revolver44', 'smg', 'sawnoff', 'shotgun', 'rifle', 'hunting', 'tesla'];
/** Перезарядка: обычная — целиком; по одному патрону — reload × недостающие + 0,3 с на подготовку */
export const reloadTime = (w: Weapon, missing: number) => w.perRound ? 0.3 + w.reload * Math.max(1, missing) : w.reload;
/** Множитель урона по дальности: до falloff — 1, к range — 0,5 */
export const falloffMul = (w: Weapon, dist: number) => dist <= w.falloff ? 1 : Math.max(0.5, 1 - 0.5 * (dist - w.falloff) / Math.max(1, w.range - w.falloff));
/** Разброс в момент выстрела (рад): навык, прицел, стойка, движение, очередь. Клиент считает его для своих лучей, сервер — для проверки дроби */
export function spreadNow(w: Weapon, skill: number, o: { aim: boolean; crouch: boolean; speed: number; air: boolean; bloom: number }) {
  let k = o.aim ? (w.scope ? 0.12 : 0.35) : 1;
  if (o.crouch) k *= 0.75;
  if (o.air) k *= 2.2; else if (o.speed > 4.6) k *= 1.7; else if (o.speed > 0.5) k *= w.scope && o.aim ? 6 : 1.2;
  return spreadFor(w, skill) * k * (1 + o.bloom * 0.5);
}

/** Стрельба врага: урон, выстрелов в секунду, дистанции (держится между near и far), базовая меткость, дробь */
export interface EnemyGun { dmg: number; rate: number; near: number; far: number; acc: number; pellets?: number
  /** Очередь: столько выстрелов через 0,1 с, потом пауза 1/rate */
  burst?: number
  /** Снайпер: прежде чем выстрелить, столько секунд целится (видно блик) — можно успеть в укрытие */
  aimT?: number }
export interface EnemyDef { /** в силовой броне (вид) */ power?: 'molot' | 'vityaz'; id: string; name: string; level: number; hp: number; dt: number; speed: number; reach: number; windup: number; cooldown: number; dmg: number; xp: number; aggro: number
  gun?: EnemyGun; human?: boolean
  /** Машина (турель, робот): своя модель, без лута-сумки с человека; static — не ходит; civil — довоенный гражданский робот */
  robot?: boolean; static?: boolean; civil?: boolean
  /** Хитбокс: рост и радиус (по умолчанию человек 1,8 × 0,32); fly — летает на такой высоте */
  h?: number; r?: number; fly?: number
  /** Зверь (без лута-сумки «с человека», своя добыча); prey — не нападает, убегает; flee — доля ХП, ниже которой убегает */
  beast?: boolean; prey?: boolean; flee?: number
  /** Оружие в руках (модель у людей) и противогаз */
  weapon?: string; mask?: boolean
  /** Модель машины/зверя (assets/creatures, assets/robots) */
  model?: string }
export const ENEMIES: Record<string, EnemyDef> = {
  // Убежище 12: санитары Опекуна — андроиды в белом, с дубинками и извинениями
  orderly: { id: 'orderly', name: 'Санитар', level: 9, hp: 130, dt: 3, speed: 3.3, reach: 1.4, windup: 0.55, cooldown: 1.4, dmg: 20, xp: 90, aggro: 40, human: true, weapon: 'baton' },
  // плотина «Ясное» (M14): люди Синдиката — в пиджаках, при автоматах и винтовках
  synd_smg: { id: 'synd_smg', name: 'Боец Синдиката', level: 9, hp: 115, dt: 2, speed: 3.4, reach: 1.3, windup: 0.4, cooldown: 1.2, dmg: 13, xp: 95, aggro: 40, human: true,
    gun: { dmg: 8, rate: 0.85, near: 6, far: 17, acc: 0.42, burst: 4 }, weapon: 'smg' },
  synd_rifle: { id: 'synd_rifle', name: 'Стрелок Синдиката', level: 9, hp: 95, dt: 2, speed: 3, reach: 1.3, windup: 0.5, cooldown: 1.6, dmg: 13, xp: 95, aggro: 45, human: true,
    gun: { dmg: 27, rate: 0.35, near: 12, far: 32, acc: 0.6, aimT: 1.2 }, weapon: 'hunting' },
  // Убежище 189: громила Синдиката «Сияние» (ночной налёт на Зал Жребия) и светящийся «Техник» бетонного яруса (лечит гулей рядом)
  v189_thug: { id: 'v189_thug', name: 'Громила Синдиката', level: 5, hp: 75, dt: 2, speed: 3.1, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 13, xp: 50, aggro: 36, human: true,
    gun: { dmg: 10, rate: 1.2, near: 5, far: 13, acc: 0.5 }, weapon: 'pistol10' },
  v189_technik: { id: 'v189_technik', name: '«Техник» (светящийся гуль)', level: 8, hp: 260, dt: 4, speed: 2.7, reach: 1.4, windup: 0.5, cooldown: 1.3, dmg: 30, xp: 220, aggro: 26 },
  // Гуль-бродяга (4 ур.): 60 ХП, DT 1 — 4 выстрела из 10мм при навыке 40 (balance.md §3); бьёт на 10–15% ХП игрока
  ghoul: { id: 'ghoul', name: 'Гуль-бродяга', level: 4, hp: 60, dt: 1, speed: 3.1, reach: 1.25, windup: 0.45, cooldown: 1.3, dmg: 26, xp: 40, aggro: 30 },
  // Охрана с дубинками (техуровень, M01 стадия 1): против безоружных жителей — пинками; слабее обычной охраны
  guardb: { id: 'guardb', name: 'Охранник с дубинкой', level: 2, hp: 38, dt: 1, speed: 3.2, reach: 1.4, windup: 0.5, cooldown: 1.3, dmg: 11, xp: 20, aggro: 16, human: true },
  // Охрана Убежища 67 (3 ур.): 10мм, держит 6–14 м; попадание ~5% ХП игрока — опасна числом, а не уроном
  guard: { id: 'guard', name: 'Охранник', level: 3, hp: 70, dt: 2, speed: 3.0, reach: 1.3, windup: 0.4, cooldown: 1.2, dmg: 14, xp: 30, aggro: 40, human: true,
    gun: { dmg: 11, rate: 1.1, near: 6, far: 14, acc: 0.55 }, weapon: 'pistol10' },
  // Офицер Хват (мини-босс M01): дробовик, лезет ближе — 4–8 м
  hvat: { id: 'hvat', name: 'Офицер Хват', level: 6, hp: 250, dt: 2, speed: 2.7, reach: 1.4, windup: 0.5, cooldown: 1.4, dmg: 30, xp: 150, aggro: 50, human: true,
    gun: { dmg: 7, rate: 0.75, near: 3.5, far: 8, acc: 0.6, pellets: 6 }, weapon: 'shotgun' },
  // Турель «Купол-Строй» у гермодвери (M01, 2 шт.): очереди с короткой дистанции, крепкая (DT 6) — проще взломать терминалом (Наука 30)
  turret: { id: 'turret', name: 'Турель', level: 4, hp: 140, dt: 6, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 60, aggro: 22, robot: true, static: true,
    gun: { dmg: 6, rate: 3, near: 0, far: 20, acc: 0.45 } },
  // Робот-уборщик РУ-3 «Пылесос» (жилой уровень): патрулирует коридор, увидел жителя — зовёт охрану; взломанный — «пылесосит» охранников
  vacuum: { id: 'vacuum', name: 'РУ-3 «Пылесос»', level: 1, hp: 90, dt: 3, speed: 1.6, reach: 1.3, windup: 0.6, cooldown: 1.0, dmg: 9, xp: 25, aggro: 5, robot: true },
  // тир охраны (пролог M00): не нападают и опыта не дают
  target: { id: 'target', name: 'Мишень', level: 1, hp: 1, dt: 0, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 0, aggro: 0, robot: true, static: true, civil: true, h: 1.75, r: 0.36 },
  dummy: { id: 'dummy', name: 'Манекен', level: 1, hp: 26, dt: 0, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 0, aggro: 0, robot: true, static: true, civil: true, h: 1.75, r: 0.34 },
  // гражданские роботы старого мира (А3, docs/systems/old-world-routine.md)
  postman: { id: 'postman', name: 'Почтарь', level: 1, hp: 95, dt: 4, speed: 2.2, reach: 1.2, windup: 0.5, cooldown: 1.5, dmg: 5, xp: 20, aggro: 0, robot: true, civil: true, h: 1.3, r: 0.45 },
  // Фургон Свидетелей с тарелкой-глушилкой (эфир L10): сам не стреляет, ездит по команде Efir.ts
  jamvan: { id: 'jamvan', name: 'Тарелка-глушилка', level: 6, hp: 190, dt: 1, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 60, aggro: 0, robot: true, static: true, h: 3.1, r: 1.25 },
  // Караван Синдиката (ограбления): тягач и багги водит сервер (legends/H1.ts), багги стреляет на ходу
  synd_truck: { id: 'synd_truck', name: 'Тягач Синдиката', level: 12, hp: 4000, dt: 14, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 0, aggro: 0, robot: true, static: true, h: 2.6, r: 1.5 },
  synd_buggy: { id: 'synd_buggy', name: 'Багги Синдиката', level: 9, hp: 260, dt: 3, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 140, aggro: 60, robot: true, static: true, h: 1.7, r: 1.2,
    gun: { dmg: 8, rate: 0.55, near: 0, far: 34, acc: 0.38, burst: 4 } },
  // Соперник в Яме «Колеса»: ездит по физике машин, бьёт бортом (legends/Derby.ts)
  derby_buggy: { id: 'derby_buggy', name: 'Багги «Колеса»', level: 6, hp: 200, dt: 1, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 60, aggro: 0, robot: true, static: true, h: 1.7, r: 1.2 },
  order_apc: { id: 'order_apc', name: 'Броневик «Цитадель»', level: 14, hp: 620, dt: 9, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 320, aggro: 60, robot: true, static: true, h: 2.6, r: 1.9,
    gun: { dmg: 13, rate: 0.5, near: 0, far: 38, acc: 0.36, burst: 4 } },
  synd_courier: { id: 'synd_courier', name: 'Курьер Жетон', level: 2, hp: 60, dt: 0, speed: 4.7, reach: 1.3, windup: 0.5, cooldown: 1.5, dmg: 1, xp: 5, aggro: 0, human: true },
  mower: { id: 'mower', name: 'Газонокос', level: 1, hp: 90, dt: 4, speed: 2.5, reach: 1.3, windup: 0.2, cooldown: 1.2, dmg: 15, xp: 25, aggro: 0, robot: true, civil: true, h: 0.75, r: 0.5 },
  traffic_bot: { id: 'traffic_bot', name: 'Регулировщик Жезл', level: 1, hp: 115, dt: 5, speed: 4.5, reach: 1.4, windup: 0.4, cooldown: 1.4, dmg: 8, xp: 30, aggro: 0, robot: true, civil: true, h: 1.55, r: 0.45 },
  // Рейдеры пустоши (M02, пригород Солнечные Холмы): самопалы, держат 5–16 м, меткость хуже охраны
  raider: { id: 'raider', name: 'Рейдер', level: 4, hp: 50, dt: 1, speed: 3.2, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 35, aggro: 32, human: true,
    gun: { dmg: 8, rate: 1.0, near: 5, far: 16, acc: 0.45 }, weapon: 'pistol10' },
  // Рейдер с трубой: бежит в ближний бой
  raiderb: { id: 'raiderb', name: 'Рейдер с трубой', level: 3, hp: 45, dt: 1, speed: 3.5, reach: 1.4, windup: 0.45, cooldown: 1.2, dmg: 14, xp: 30, aggro: 28, human: true },
  // Шипастый — главарь рейдеров (награда на доске заказов): обрез, броня из дорожных знаков
  spiky: { id: 'spiky', name: 'Шипастый', level: 8, hp: 380, dt: 5, speed: 2.9, reach: 1.4, windup: 0.5, cooldown: 1.3, dmg: 32, xp: 200, aggro: 45, human: true,
    gun: { dmg: 8, rate: 0.7, near: 3.5, far: 9, acc: 0.6, pellets: 6 }, weapon: 'shotgun', mask: true },
  // ——— рейдеры: разное оружие и повадки (docs/content/bestiary.md) ———
  // С обрезом: бежит в упор, дробь страшна вблизи; в противогазе
  raider_shot: { id: 'raider_shot', name: 'Рейдер с обрезом', level: 4, hp: 55, dt: 1, speed: 3.7, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 40, aggro: 30, human: true,
    gun: { dmg: 5, rate: 0.8, near: 2.5, far: 8, acc: 0.6, pellets: 7 }, weapon: 'sawnoff', mask: true },
  // Автоматчик: очереди по 4, держит 6–16 м, меткость низкая — опасен, если стоять на открытом
  raider_smg: { id: 'raider_smg', name: 'Рейдер-автоматчик', level: 5, hp: 55, dt: 2, speed: 3.1, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 45, aggro: 34, human: true,
    gun: { dmg: 5, rate: 0.9, near: 6, far: 16, acc: 0.32, burst: 4 }, weapon: 'smg' },
  // Стрелок с охотничьей винтовкой: держится далеко (14–34 м), целится 1,2 с — блик прицела выдаёт его
  raider_rifle: { id: 'raider_rifle', name: 'Рейдер-стрелок', level: 5, hp: 45, dt: 1, speed: 3.0, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 10, xp: 50, aggro: 42, human: true,
    gun: { dmg: 24, rate: 0.35, near: 14, far: 34, acc: 0.62, aimT: 1.2 }, weapon: 'hunting', mask: true },
  // ——— звери пустоши ———
  // Пустошный пёс: стаей, быстро, кусает; раненый (меньше 25%) — убегает
  dog: { id: 'dog', name: 'Пустошный пёс', level: 3, hp: 40, dt: 0, speed: 6.2, reach: 1.3, windup: 0.3, cooldown: 1.0, dmg: 11, xp: 25, aggro: 26, beast: true, flee: 0.25, h: 0.95, r: 0.42, model: 'wolf' },
  // Рак-переросток у реки: медленный, панцирь (DT 7) — нужен крупный калибр или голова
  crab: { id: 'crab', name: 'Рак-переросток', level: 6, hp: 170, dt: 7, speed: 2.4, reach: 1.8, windup: 0.55, cooldown: 1.5, dmg: 28, xp: 90, aggro: 15, beast: true, h: 1.0, r: 0.75, model: 'crab' },
  // Кожан (летучая мышь) в руинах: слабый, вёрткий, нападает роем
  bat: { id: 'bat', name: 'Кожан', level: 2, hp: 16, dt: 0, speed: 5.2, reach: 1.5, windup: 0.25, cooldown: 1.2, dmg: 6, xp: 12, aggro: 16, beast: true, fly: 1.5, h: 0.8, r: 0.45, model: 'bat' },
  // Олень пустоши: не нападает — убегает; добыча — мясо и шкура
  deer: { id: 'deer', name: 'Олень пустоши', level: 1, hp: 55, dt: 0, speed: 7.5, reach: 1.5, windup: 0.4, cooldown: 1.5, dmg: 0, xp: 20, aggro: 18, beast: true, prey: true, h: 2.0, r: 0.45, model: 'stag' },
  // ——— машины «Купол-Строй» на поверхности (пост у шоссе) ———
  // Страж: ходит, бьёт очередями по 3, броня (DT 8)
  sentry: { id: 'sentry', name: 'Страж «Купол-Строй»', level: 7, hp: 200, dt: 8, speed: 2.2, reach: 1.4, windup: 0.6, cooldown: 1.6, dmg: 24, xp: 140, aggro: 34, robot: true,
    gun: { dmg: 8, rate: 0.8, near: 8, far: 22, acc: 0.5, burst: 3 }, h: 1.2, r: 0.7, model: 'robot_gunner' },
  // Казначей хранилища Смотрителей (H4): тяжёлый счетовод с автоматом; в рукопашную неделю — без ствола
  keeper: { id: 'keeper', name: 'Казначей', level: 14, hp: 2600, dt: 7, speed: 2.3, reach: 2.2, windup: 0.7, cooldown: 1.7, dmg: 40, xp: 900, aggro: 44, robot: true,
    gun: { dmg: 11, rate: 0.9, near: 7, far: 26, acc: 0.5, burst: 5 }, h: 2.5, r: 1.1, model: 'robot_large' },
  keeper_bare: { id: 'keeper_bare', name: 'Казначей', level: 14, hp: 900, dt: 3, speed: 2.6, reach: 2.2, windup: 0.75, cooldown: 1.9, dmg: 34, xp: 900, aggro: 44, robot: true, h: 2.5, r: 1.1, model: 'robot_large' },
  // Дрон-наблюдатель: летает, жалит одиночными, хрупкий
  drone: { id: 'drone', name: 'Дрон-наблюдатель', level: 4, hp: 60, dt: 3, speed: 4.2, reach: 1.2, windup: 0.4, cooldown: 1.2, dmg: 0, xp: 50, aggro: 30, robot: true,
    gun: { dmg: 6, rate: 1.4, near: 6, far: 18, acc: 0.45 }, fly: 2.4, h: 0.8, r: 0.6 },   // своя модель — robots.tsx
  // Грузчик: тяжёлый погрузочный робот, ближний бой, DT 10 — гранаты и крупный калибр
  loader: { id: 'loader', name: 'Грузчик «Купол-Строй»', level: 8, hp: 320, dt: 10, speed: 2.6, reach: 1.9, windup: 0.7, cooldown: 1.8, dmg: 38, xp: 180, aggro: 26, robot: true, h: 1.6, r: 0.9, model: 'robot_large' },
  // Турель шоссе: спаренные стволы, очереди
  turret2: { id: 'turret2', name: 'Турель поста', level: 5, hp: 160, dt: 6, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 70, aggro: 26, robot: true, static: true,
    gun: { dmg: 6, rate: 0.9, near: 0, far: 26, acc: 0.45, burst: 3 }, h: 1.1, r: 0.7, model: 'turret_double' },
  // ——— места пустоши (places.ts, docs/content/bestiary.md) ———
  // Ополченец поселения: мирный, пока нет розыска; винтовка, короткие очереди, держит дистанцию
  militia: { id: 'militia', name: 'Ополченец', level: 5, hp: 90, dt: 3, speed: 3.0, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 45, aggro: 40, human: true,
    gun: { dmg: 6, rate: 0.8, near: 8, far: 24, acc: 0.5, burst: 3 }, weapon: 'rifle' },
  // Стрелок на вышке Колеса: стоит на площадке 3,2 м, бьёт издалека, целится 1,4 с
  raider_tower: { id: 'raider_tower', name: 'Рейдер на вышке', level: 5, hp: 45, dt: 1, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 55, aggro: 45, human: true, static: true,
    gun: { dmg: 22, rate: 0.35, near: 0, far: 45, acc: 0.58, aimT: 1.4 }, weapon: 'hunting', mask: true, fly: 3.2 },
  // Стрелок форта: стоит на стене, тяжёлая винтовка
  fort_gunner: { id: 'fort_gunner', name: 'Стрелок форта', level: 9, hp: 160, dt: 6, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 90, aggro: 60, human: true, static: true,
    gun: { dmg: 20, rate: 0.6, near: 0, far: 60, acc: 0.6, aimT: 0.9 }, weapon: 'rifle', power: 'molot', fly: 4.4 },
  // Паладин Ордена: в «Молоте», мирный, пока не тронут форт
  paladin: { id: 'paladin', name: 'Паладин Ордена', level: 9, hp: 340, dt: 9, speed: 2.7, reach: 1.5, windup: 0.5, cooldown: 1.3, dmg: 30, xp: 120, aggro: 40, human: true,
    gun: { dmg: 9, rate: 0.8, near: 8, far: 26, acc: 0.55, burst: 4 }, weapon: 'rifle', power: 'molot' },
  // Король Покрышек: главарь Колеса — дробовик, броня из покрышек (DT 6), ключ от сундука на шее
  tireking: { id: 'tireking', name: 'Король Покрышек', level: 9, hp: 600, dt: 6, speed: 2.7, reach: 1.5, windup: 0.5, cooldown: 1.3, dmg: 34, xp: 350, aggro: 40, human: true,
    gun: { dmg: 8, rate: 0.8, near: 3.5, far: 11, acc: 0.6, pellets: 7 }, weapon: 'shotgun', mask: true },
  // Обозник и охрана торгового обоза (случайное событие): мирные, пока их не тронуть
  convoy_trader: { id: 'convoy_trader', name: 'Обозник Савва', level: 4, hp: 80, dt: 2, speed: 3.0, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 10, xp: 40, aggro: 30, human: true,
    gun: { dmg: 14, rate: 0.6, near: 6, far: 20, acc: 0.5 }, weapon: 'revolver44' },
  convoy_guard: { id: 'convoy_guard', name: 'Охранник обоза', level: 5, hp: 85, dt: 3, speed: 3.1, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 50, aggro: 36, human: true,
    gun: { dmg: 5, rate: 0.9, near: 6, far: 18, acc: 0.4, burst: 4 }, weapon: 'smg' },
};

/** Шанс попадания врага: меткость падает с расстоянием, по бегущему и присевшему — ниже */
export const enemyHitChance = (g: EnemyGun, dist: number, targetSpeed: number, crouch: boolean) =>
  Math.max(0.08, Math.min(0.8, g.acc - dist / 40 - (targetSpeed > 4 ? 0.15 : targetSpeed > 1 ? 0.07 : 0) - (crouch ? 0.1 : 0)));

// Игрок
export const DOWN_TIME = 30;          // с — нокдаун до «смерти» (balance.md §2)
export const REVIVE_TIME = 4;         // с — удержание E рядом
export const REVIVE_HP = 0.25;        // встаёт с 25% ХП
export const REVIVE_DIST = 1.8;
export const RESPAWN_TIME = 6;        // с — после истечения нокдауна: у входа в атриум с полным ХП
export const DOWNED_SPEED = 0.3;      // ползком — доля обычной скорости
export const CARRY_SPEED = 0.7;       // с раненым на плече — медленнее, без спринта и прыжков
export const EYE = 1.6;

/** Высота низа тела врага: стрелок на вышке стоит на площадке, у летающих fly — середина корпуса (так они и нарисованы) */
/** Рост и радиус тела для пуль: плечи, руки и ствол в руках человека — тоже он */
export const bodySize = (d?: EnemyDef): [number, number] => [d?.h ?? 1.8, d?.r ?? (d?.human ? 0.4 : 0.32)];
export const bodyBase = (d: EnemyDef) => !d.fly ? 0 : d.human ? d.fly : d.fly - (d.h ?? 0.5) / 2;
/** Части тела по высоте попадания (доля роста): голова ×2, торс ×1, руки/ноги ×0.8 */
export function bodyPart(yRel: number): ['голова' | 'торс' | 'ноги', number] {
  if (yRel > 0.84) return ['голова', 2]; if (yRel > 0.5) return ['торс', 1]; return ['ноги', 0.8];
}
/** урон = базовый × (0.75 + 0.5×навык/100) × часть × крит; итог = max(урон×0.2, урон − DT) × (1 − DR) */
export function damage(w: Weapon, skill: number, partMul: number, crit: boolean, dt: number, dr = 0) {
  const raw = w.dmg * (0.75 + 0.5 * skill / 100) * partMul * (crit ? 1.5 : 1);
  return Math.max(raw * 0.2, raw - dt) * (1 - dr);
}
/** Разброс по навыку: spread = base × (1.2 − 0.8 × skill/100) */
export const spreadFor = (w: Weapon, skill: number) => w.spread * Math.max(0.3, 1.2 - 0.8 * skill / 100);

/** XP(n) = 150 × n^1.6 — опыт, чтобы перейти на уровень n (2-й — 455); всего с начала — сумма (balance.md §1). Максимум 40 */
export const xpFor = (n: number) => Math.round(150 * Math.pow(n, 1.6));
export const xpTotal = (n: number) => { let s = 0; for (let k = 2; k <= n; k++) s += xpFor(k); return s; };
export function levelOf(xp: number) { let n = 1; while (n < 40 && xp >= xpTotal(n + 1)) n++; return n; }

// ——— геометрия попаданий ———
export interface Vec3 { x: number; y: number; z: number }
/** Луч против прямоугольника уровня (от пола до h). Возвращает расстояние или Infinity */
export function rayBox(o: Vec3, d: Vec3, b: Box): number {
  const min = [b.x - b.w / 2, b.y ?? 0, b.z - b.d / 2], max = [b.x + b.w / 2, b.h, b.z + b.d / 2], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-9) { if (O[i] < min[i] || O[i] > max[i]) return Infinity; continue; }
    let a = (min[i] - O[i]) / D[i], c = (max[i] - O[i]) / D[i]; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}
/** Луч против персонажа: вертикальный цилиндр (тело) + сфера (голова). Возвращает [расстояние, высота попадания] */
export function rayBody(o: Vec3, d: Vec3, px: number, py: number, pz: number, height = 1.8, r = 0.32): [number, number] {
  let best = Infinity, yHit = 0;
  // голова
  const hy = py + height * 0.9, hr = height * 0.09;
  const ox = o.x - px, oy = o.y - hy, oz = o.z - pz;
  const b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - hr * hr, disc = b * b - c;
  if (disc >= 0) { const t = -b - Math.sqrt(disc); if (t > 0) { best = t; yHit = height * 0.92; } }
  // тело: цилиндр по XZ, y от py до py+0.82·рост
  const a2 = d.x * d.x + d.z * d.z;
  if (a2 > 1e-9) {
    const fx = o.x - px, fz = o.z - pz, b2 = fx * d.x + fz * d.z, c2 = fx * fx + fz * fz - r * r, disc2 = b2 * b2 - a2 * c2;
    if (disc2 >= 0) {
      const inside = c2 < 0 && b2 < 0, t = inside ? 0.01 : (-b2 - Math.sqrt(disc2)) / a2, y = o.y + d.y * t - py;
      if (t > 0 && y >= 0 && y <= height * 0.82 && t < best) { best = t; yHit = y; }
    }
  }
  return [best, yHit / height];
}

// ——— мишень в тире ———
/** Лист мишени: центр круга над полом, радиус зачётного круга, половина листа. Лицом на юг (+z) */
export const SHEET = { y: 1.3, r: 0.3, hw: 0.36, hh: 0.46 };
/** Луч против листа: [расстояние, удаление от центра круга] или null. Засчитывается только круг */
export function raySheet(o: Vec3, d: Vec3, x: number, y: number, z: number): [number, number] | null {
  if (d.z > -1e-4) return null; const t = (z + 0.03 - o.z) / d.z, dx = o.x + d.x * t - x, dy = o.y + d.y * t - y - SHEET.y;
  return t <= 0 || Math.abs(dx) > SHEET.hw || Math.abs(dy) > SHEET.hh ? null : [t, Math.hypot(dx, dy)];
}
/** Очки за попадание: 10 в яблочко, 6 с краю, 0 — мимо круга */
export const sheetScore = (r: number) => r > SHEET.r ? 0 : 10 - Math.min(4, Math.floor(r / SHEET.r * 5));

// ——— пинок (F) ———
/** Удар ногой: урон + отброс + оглушение; задевает и напарника (отталкивает, без урона) — docs/systems/combat.md «Ближний бой» */
export const KICK = { dmg: 5, reach: 2.2, cone: 0.15, knock: 1.1, stun: 0.9, cooldown: 0.9, friendPush: 1.2, hitAt: 0.2 };
/** Урон пинка: кулачный урон × (1 + СИЛ/5) × навык Рукопашный бой */
export const kickDamage = (str: number, melee: number) => KICK.dmg * (1 + str / 5) * (0.75 + 0.5 * melee / 100);

// ——— ближний бой (ЛКМ без огнестрела): кулаки и дубинка ———
// hitAt — когда удар долетает (с): урон, звук и вздрагивание — в этот миг, а не по нажатию. knock — на сколько врага сдвигает (м), плавно.
/** Кого достанет удар: из врагов в секторе — ближе и прямее. Общая для сервера (урон) и клиента (куда развернуться). */
export function meleeTarget<T extends { x: number; z: number }>(x: number, z: number, yaw: number, reach: number, cone: number, list: Iterable<T>, extra: (t: T) => number = () => 0): T | null {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best: T | null = null, bs = Infinity;
  for (const t of list) {
    const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz), c = d < 0.4 ? 1 : (dx * fx + dz * fz) / d;
    if (d > reach + extra(t) || c < cone) continue;
    const s = d + (1 - c) * 1.5; if (s < bs) { bs = s; best = t; }
  }
  return best;
}
export const MELEE = {
  fists: { dmg: 7, reach: 2.1, cone: 0.1, knock: 0.12, stun: 0.45, cooldown: 0.46, hitAt: 0.12 },
  baton: { dmg: 13, reach: 2.4, cone: 0.1, knock: 0.25, stun: 0.6, cooldown: 0.78, hitAt: 0.2 },
};
export type MeleeKind = keyof typeof MELEE;
export const meleeKind = (inv: Record<string, number>): MeleeKind => (inv.baton ?? 0) > 0 ? 'baton' : 'fists';
export const meleeDamage = (k: MeleeKind, str: number, melee: number) => MELEE[k].dmg * (1 + str / 10) * (0.75 + 0.5 * melee / 100);

// ——— граната (G) ———
export const GRENADE = { dmg: 70, radius: 5, fuse: 2.4, speed: 13, up: 4, gravity: 18, bounce: 0.35, friendly: 0.25, perLife: 3, r: 0.08 };
export interface Nade { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
/** Шаг полёта гранаты (общий для сервера и предпросмотра дуги на клиенте): гравитация, отскок от пола, стен и ящиков */
export function nadeStep(n: Nade, dt: number, boxes: Box[], ceil = 7) {
  n.vy -= GRENADE.gravity * dt;
  const px = n.x, pz = n.z;
  n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt; n.t += dt;
  const low = terrainAt(n.x, n.z) + GRENADE.r; if (n.y < low) { n.y = low; n.vy = -n.vy * GRENADE.bounce; n.vx *= 0.7; n.vz *= 0.7; }
  if (n.y > ceil - GRENADE.r) { n.y = ceil - GRENADE.r; n.vy = -Math.abs(n.vy) * GRENADE.bounce; }
  for (const b of boxes) {
    if (n.y > b.h + GRENADE.r || b.y && n.y < b.y - GRENADE.r) continue;
    const inX = n.x > b.x - b.w / 2 - GRENADE.r && n.x < b.x + b.w / 2 + GRENADE.r, inZ = n.z > b.z - b.d / 2 - GRENADE.r && n.z < b.z + b.d / 2 + GRENADE.r;
    if (!inX || !inZ) continue;
    // откуда прилетели: если сверху — на крышу ящика, иначе отскок по оси, по которой вошли
    if (n.y - n.vy * dt >= b.h) { n.y = b.h + GRENADE.r; n.vy = -n.vy * GRENADE.bounce; n.vx *= 0.7; n.vz *= 0.7; continue; }
    const wasInX = px > b.x - b.w / 2 - GRENADE.r && px < b.x + b.w / 2 + GRENADE.r;
    if (!wasInX) { n.x = px; n.vx = -n.vx * GRENADE.bounce; } else { n.z = pz; n.vz = -n.vz * GRENADE.bounce; }
  }
}
/** Бросок: из точки у плеча по направлению взгляда, сила 0.4–1 (удержание G) */
export function nadeLaunch(o: Vec3, d: Vec3, power: number): Nade {
  const p = Math.max(0.4, Math.min(1, power)), l = Math.hypot(d.x, d.y, d.z) || 1;
  return { x: o.x, y: o.y, z: o.z, vx: d.x / l * GRENADE.speed * p, vy: d.y / l * GRENADE.speed * p + GRENADE.up * p, vz: d.z / l * GRENADE.speed * p, t: 0 };
}
/** Урон взрыва на расстоянии: линейный спад до края радиуса; навык Взрывчатка — как у оружия */
export const blastDamage = (dist: number, skill: number) => dist >= GRENADE.radius ? 0 : GRENADE.dmg * (1 - dist / GRENADE.radius) * (0.75 + 0.5 * skill / 100);

// ——— Прицел-Пульс (Q) ———
/** Личный «замедленный» прицел: очередь до 4 идеальных выстрелов за 1,2 с по одной цели, −50% входящего урона, тратит ОД (docs/systems/combat.md) */
export const PULSE = { apPerShot: 20, maxShots: 4, interval: 0.3, apRegen: 6, dmgTaken: 0.5, syncWindow: 1.0, syncBonus: 1.3, range: 40 };
/** Шанс попадания в Пульсе: навык оружия и ВОС, падает с расстоянием */
export const pulseChance = (skill: number, per: number, dist: number) => Math.max(0.1, Math.min(0.95, 0.45 + skill / 200 + per * 0.03 - dist / 60));
