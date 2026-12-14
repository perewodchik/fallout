// Бой: оружие, урон, хитскан, враги. Числа — docs/balance.md и docs/content/weapons.md, правила — docs/systems/combat.md
import type { Box } from './world.ts';

export interface Weapon { id: string; name: string; dmg: number; rate: number; mag: number; reload: number; spread: number; range: number; skill: string }
export const WEAPONS: Record<string, Weapon> = {
  pistol10: { id: 'pistol10', name: 'Пистолет охраны 10мм', dmg: 18, rate: 3.0, mag: 12, reload: 1.6, spread: 0.018, range: 60, skill: 'Лёгкое оружие' },
};

/** Стрельба врага: урон, выстрелов в секунду, дистанции (держится между near и far), базовая меткость, дробь */
export interface EnemyGun { dmg: number; rate: number; near: number; far: number; acc: number; pellets?: number }
export interface EnemyDef { id: string; name: string; level: number; hp: number; dt: number; speed: number; reach: number; windup: number; cooldown: number; dmg: number; xp: number; aggro: number
  gun?: EnemyGun; human?: boolean
  /** Машина (турель, робот): своя модель, без лута-сумки с человека; static — не ходит */
  robot?: boolean; static?: boolean }
export const ENEMIES: Record<string, EnemyDef> = {
  // Гуль-бродяга (4 ур.): 60 ХП, DT 1 — 4 выстрела из 10мм при навыке 40 (balance.md §3); бьёт на 10–15% ХП игрока
  ghoul: { id: 'ghoul', name: 'Гуль-бродяга', level: 4, hp: 60, dt: 1, speed: 3.1, reach: 1.25, windup: 0.45, cooldown: 1.3, dmg: 26, xp: 40, aggro: 30 },
  // Охрана с дубинками (техуровень, M01 стадия 1): против безоружных жителей — пинками; слабее обычной охраны
  guardb: { id: 'guardb', name: 'Охранник с дубинкой', level: 2, hp: 38, dt: 1, speed: 3.2, reach: 1.4, windup: 0.5, cooldown: 1.3, dmg: 11, xp: 20, aggro: 16, human: true },
  // Охрана Убежища 77 (3 ур.): 10мм, держит 6–14 м; попадание ~5% ХП игрока — опасна числом, а не уроном
  guard: { id: 'guard', name: 'Охранник', level: 3, hp: 70, dt: 2, speed: 3.0, reach: 1.3, windup: 0.4, cooldown: 1.2, dmg: 14, xp: 30, aggro: 40, human: true,
    gun: { dmg: 11, rate: 1.1, near: 6, far: 14, acc: 0.55 } },
  // Офицер Хват (мини-босс M01): дробовик, лезет ближе — 4–8 м
  hvat: { id: 'hvat', name: 'Офицер Хват', level: 6, hp: 320, dt: 4, speed: 2.7, reach: 1.4, windup: 0.5, cooldown: 1.4, dmg: 30, xp: 150, aggro: 50, human: true,
    gun: { dmg: 7, rate: 0.75, near: 3.5, far: 8, acc: 0.6, pellets: 6 } },
  // Турель «Купол-Строй» у гермодвери (M01, 2 шт.): очереди с короткой дистанции, крепкая (DT 6) — проще взломать терминалом (Наука 30)
  turret: { id: 'turret', name: 'Турель', level: 4, hp: 140, dt: 6, speed: 0, reach: 0, windup: 0, cooldown: 1, dmg: 0, xp: 60, aggro: 22, robot: true, static: true,
    gun: { dmg: 6, rate: 3, near: 0, far: 20, acc: 0.45 } },
  // Робот-уборщик РУ-3 «Пылесос» (жилой уровень): патрулирует коридор, увидел жителя — зовёт охрану; взломанный — «пылесосит» охранников
  vacuum: { id: 'vacuum', name: 'РУ-3 «Пылесос»', level: 1, hp: 90, dt: 3, speed: 1.6, reach: 1.3, windup: 0.6, cooldown: 1.0, dmg: 9, xp: 25, aggro: 5, robot: true },
  // Рейдеры пустоши (M02, пригород Солнечные Холмы): самопалы, держат 5–16 м, меткость хуже охраны
  raider: { id: 'raider', name: 'Рейдер', level: 4, hp: 50, dt: 1, speed: 3.2, reach: 1.3, windup: 0.45, cooldown: 1.2, dmg: 12, xp: 35, aggro: 32, human: true,
    gun: { dmg: 8, rate: 1.0, near: 5, far: 16, acc: 0.45 } },
  // Рейдер с трубой: бежит в ближний бой
  raiderb: { id: 'raiderb', name: 'Рейдер с трубой', level: 3, hp: 45, dt: 1, speed: 3.5, reach: 1.4, windup: 0.45, cooldown: 1.2, dmg: 14, xp: 30, aggro: 28, human: true },
  // Шипастый — главарь рейдеров (награда на доске заказов): обрез, броня из дорожных знаков
  spiky: { id: 'spiky', name: 'Шипастый', level: 8, hp: 380, dt: 5, speed: 2.9, reach: 1.4, windup: 0.5, cooldown: 1.3, dmg: 32, xp: 200, aggro: 45, human: true,
    gun: { dmg: 8, rate: 0.7, near: 3.5, far: 9, acc: 0.6, pellets: 6 } },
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

/** Части тела по высоте попадания (доля роста): голова ×2, торс ×1, руки/ноги ×0.8 */
export function bodyPart(yRel: number): ['голова' | 'торс' | 'ноги', number] {
  if (yRel > 0.84) return ['голова', 2]; if (yRel > 0.5) return ['торс', 1]; return ['ноги', 0.8];
}
/** урон = базовый × (0.75 + 0.5×навык/100) × часть × крит; итог = max(урон×0.2, урон − DT) × (1 − DR) */
export function damage(w: Weapon, skill: number, partMul: number, crit: boolean, dt: number, dr = 0) {
  const raw = w.dmg * (0.75 + 0.5 * skill / 100) * partMul * (crit ? 1.5 : 1);
  return Math.max(raw * 0.2, raw - dt) * (1 - dr);
}
/** Разброс по навыку: spread = base × (1.6 − skill/100) */
export const spreadFor = (w: Weapon, skill: number) => w.spread * Math.max(0.3, 1.6 - skill / 100);

/** XP(n) = 150 × n^1.6 — опыт, чтобы перейти на уровень n (2-й — 455); всего с начала — сумма (balance.md §1). Максимум 40 */
export const xpFor = (n: number) => Math.round(150 * Math.pow(n, 1.6));
export const xpTotal = (n: number) => { let s = 0; for (let k = 2; k <= n; k++) s += xpFor(k); return s; };
export function levelOf(xp: number) { let n = 1; while (n < 40 && xp >= xpTotal(n + 1)) n++; return n; }

// ——— геометрия попаданий ———
export interface Vec3 { x: number; y: number; z: number }
/** Луч против прямоугольника уровня (от пола до h). Возвращает расстояние или Infinity */
export function rayBox(o: Vec3, d: Vec3, b: Box): number {
  const min = [b.x - b.w / 2, 0, b.z - b.d / 2], max = [b.x + b.w / 2, b.h, b.z + b.d / 2], O = [o.x, o.y, o.z], D = [d.x, d.y, d.z];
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
      const t = (-b2 - Math.sqrt(disc2)) / a2, y = o.y + d.y * t - py;
      if (t > 0 && y >= 0 && y <= height * 0.82 && t < best) { best = t; yHit = y; }
    }
  }
  return [best, yHit / height];
}

// ——— пинок (F) ———
/** Удар ногой: урон + отброс + оглушение; задевает и напарника (отталкивает, без урона) — docs/systems/combat.md «Ближний бой» */
export const KICK = { dmg: 4, reach: 1.8, cone: 0.35, knock: 2.6, stun: 1.0, cooldown: 0.9, friendPush: 2.2 };
/** Урон пинка: кулачный урон × (1 + СИЛ/5) × навык Рукопашный бой */
export const kickDamage = (str: number, melee: number) => KICK.dmg * (1 + str / 5) * (0.75 + 0.5 * melee / 100);

// ——— граната (G) ———
export const GRENADE = { dmg: 70, radius: 5, fuse: 2.4, speed: 13, up: 4, gravity: 18, bounce: 0.35, friendly: 0.25, perLife: 3, r: 0.08 };
export interface Nade { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number }
/** Шаг полёта гранаты (общий для сервера и предпросмотра дуги на клиенте): гравитация, отскок от пола, стен и ящиков */
export function nadeStep(n: Nade, dt: number, boxes: Box[], ceil = 7) {
  n.vy -= GRENADE.gravity * dt;
  const px = n.x, pz = n.z;
  n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt; n.t += dt;
  if (n.y < GRENADE.r) { n.y = GRENADE.r; n.vy = -n.vy * GRENADE.bounce; n.vx *= 0.7; n.vz *= 0.7; }
  if (n.y > ceil - GRENADE.r) { n.y = ceil - GRENADE.r; n.vy = -Math.abs(n.vy) * GRENADE.bounce; }
  for (const b of boxes) {
    if (n.y > b.h + GRENADE.r) continue;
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
