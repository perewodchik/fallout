// Радиация и счётчик Гейгера (А1): источники фона, спад с расстоянием, защита, пороги и эффекты.
// Сервер начисляет дозу по той же функции radRate, по которой клиент щёлкает Гейгером. Документ — docs/systems/radiation.md
import { skillValue, type Profile, type StatKey } from './profile.ts';

export const RAD_MAX = 1000;
export const RAD_RES_CAP = 0.85;
export const RAD_STEP = 0.5;          // с — шаг начисления дозы на сервере
export const RAD_STORM_RATE = 4;      // рад/с — радиобуря вне укрытия
export const RAD_FRIEND_TIER = 400;   // рад — напарник «фонит» для чужого Гейгера
export const RAD_FRIEND_R = 3;        // м — радиус «фона» друга (только звук)
export const RAD_GLOW_TIER = 600;     // рад — зелёная кайма и ограничение бега

export interface RadSpot {
  id: string;
  kind: 'barrel' | 'puddle' | 'zone';
  x: number;
  z: number;
  power: number;
  r: number;
  core?: { power: number; r: number };
  /** Уровень мира (по умолчанию 4 — поверхность) */
  level?: number;
  /** Только при перегрузке реактора в Убежище 67 */
  needsReactor?: boolean;
}

export const RAD_SPOTS: RadSpot[] = [
  // Бочки с отходами (6 рад/с в центре, радиус 4 м)
  { id: 'rad_b_road', kind: 'barrel', x: 524, z: 34, power: 6, r: 4 },
  { id: 'rad_b_hills', kind: 'barrel', x: 424, z: 72, power: 6, r: 4 },
  { id: 'rad_b_wheel', kind: 'barrel', x: 364, z: -14, power: 6, r: 4 },
  { id: 'rad_b_harbor', kind: 'barrel', x: 1023, z: 236, power: 6, r: 4 },
  { id: 'rad_b_zep', kind: 'barrel', x: 1250, z: 318, power: 6, r: 4 },
  { id: 'rad_b_gora', kind: 'barrel', x: 1268, z: 44, power: 6, r: 4 },
  // Светящиеся лужи (3 рад/с, радиус 3 м — можно набрать грязной воды по E)
  { id: 'rad_p_bridge_e', kind: 'puddle', x: 522, z: -259, power: 3, r: 3 },
  { id: 'rad_p_bridge_w', kind: 'puddle', x: 466, z: -260, power: 3, r: 3 },
  { id: 'rad_p_road', kind: 'puddle', x: 528, z: 12, power: 3, r: 3 },
  { id: 'rad_p_harbor', kind: 'puddle', x: 1003, z: 234, power: 3, r: 3 },
  // Обломки «Буревестника»: гондола и реактор (8 рад/с в 12 м, ядро 3 м — 20 рад/с)
  { id: 'rad_zeppelin', kind: 'zone', x: 1264, z: 311, power: 8, r: 12, core: { power: 20, r: 3 } },
  // Реакторный зал Убежища 67 — только при перегрузке реактора
  { id: 'rad_reactor', kind: 'zone', x: 94, z: 16.2, power: 5, r: 8, level: 3, needsReactor: true },
];

export interface RadCtx {
  storm: boolean;
  sheltered: boolean;
  level: number;
  reactor?: boolean;
}

/** Мощность радиации в точке (рад/с): общая функция для сервера и клиента */
export function radRate(x: number, z: number, ctx: RadCtx): number {
  let sum = 0;
  for (const s of RAD_SPOTS) {
    if ((s.level ?? 4) !== ctx.level) continue;
    if (s.needsReactor && !ctx.reactor) continue;
    const d = Math.hypot(x - s.x, z - s.z);
    if (d < s.r) { const k = 1 - d / s.r; sum += s.power * k * k; }
    if (s.core && d < s.core.r) { const k = 1 - d / s.core.r; sum += s.core.power * k * k; }
  }
  if (ctx.storm && ctx.level === 4 && !ctx.sheltered) sum += RAD_STORM_RATE;
  return sum;
}

export interface RadEffect {
  maxHpMul: number;
  special: Partial<Record<StatKey, number>>;
  sprintCap?: number;
  sway: boolean;
  glow: boolean;
  tier: 0 | 1 | 2 | 3 | 4;
}

/** Эффекты дозы радиации: каждые 100 рад съедают 5% макс. ХП (до −50%), пороги 200/400/600/1000 */
export function radEffects(rads: number): RadEffect {
  const r = Math.max(0, Math.min(RAD_MAX, rads));
  const steps = Math.floor(r / 100);
  const maxHpMul = Math.max(0.5, Math.round((1 - steps * 0.05) * 100) / 100);
  if (r >= RAD_MAX) return { maxHpMul, special: { ВЫН: -2, СИЛ: -2, ЛОВ: -2 }, sprintCap: 3, sway: true, glow: true, tier: 4 };
  if (r >= 600) return { maxHpMul, special: { ВЫН: -2, СИЛ: -2, ЛОВ: -2 }, sprintCap: 3, sway: true, glow: true, tier: 3 };
  if (r >= 400) return { maxHpMul, special: { ВЫН: -1, СИЛ: -1, ЛОВ: -1 }, sway: true, glow: false, tier: 2 };
  if (r >= 200) return { maxHpMul, special: { ВЫН: -1 }, sway: false, glow: false, tier: 1 };
  return { maxHpMul, special: {}, sway: false, glow: false, tier: 0 };
}

export interface RadResistOpts {
  shield?: boolean;
  ribbon?: boolean;
  robe?: boolean;
  armorRes?: number;
}

/** Защита от радиации 0–0,85: ВЫН × 2% + Рад-Щит 40% + Лента Тишины 10% + Риза Света 50% + броня */
export function radResist(profile: Profile, opts: RadResistOpts = {}): number {
  const base = (profile.stats['ВЫН'] ?? 5) * 0.02;
  const total = base + (opts.shield ? 0.4 : 0) + (opts.ribbon ? 0.1 : 0) + (opts.robe ? 0.5 : 0) + (opts.armorRes ?? 0);
  return Math.max(0, Math.min(RAD_RES_CAP, Math.round(total * 1000) / 1000));
}

/** Цена вывода радиации у Фельдшера Бинта: 30 крышек за каждые 100 рад, скидка по ХАР/Торговле */
export function radCurePrice(rads: number, profile: Profile, disc = 0): number {
  if (rads <= 0) return 0;
  const base = Math.ceil(rads / 100) * 30;
  const k = Math.max(0.65, 1.15 - 0.003 * skillValue(profile, 'Торговля') - 0.02 * profile.stats['ХАР']);
  return Math.max(10, Math.round(base * k * (1 - disc)));
}

/** Предупреждения браслета «Пульс-3» (субтитры, не чаще раза в 30 с) */
export const RAD_VOICE = {
  elevated: 'Фон повышен. Сохраняйте улыбку!',
  tier1: 'Доза выше нормы. Обратитесь к ближайшему медработнику убежища.',
  tier2: 'Опасное облучение. Рекомендуется Рад-Вон и покой.',
  tier3: 'Критическая доза. «Купол-Строй» благодарит вас за службу.',
} as const;
