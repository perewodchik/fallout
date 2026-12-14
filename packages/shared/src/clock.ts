// Часы долины (А2): игровое время 0–1440 мин (сутки по умолчанию = 24 реальных минуты, 1 мин = 1 игровой час).
// Новая игра начинается в 08:00 (День 1). Используется расписанием старого мира (А3), привалом (А4), шоу и убежищами.
// Документ — docs/systems/old-world-routine.md#часы-долины

export const DAY_MINUTES = 1440;
export const DEFAULT_DAY_MIN = 24;        // реальных минут на игровые сутки (по умолчанию 1 реал. мин = 1 игр. час)
export const START_WORLD_TIME = 8 * 60;   // 08:00

/** Перевести «ЧЧ:ММ» в минуты суток (0–1439) */
export function parseHHMM(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return (((h || 0) * 60 + (m || 0)) % DAY_MINUTES + DAY_MINUTES) % DAY_MINUTES;
}

/** Привести время к диапазону 0–1440 */
export function wrapTime(t: number): number {
  const r = t % DAY_MINUTES;
  return r < 0 ? r + DAY_MINUTES : r;
}

/** Строка «ЧЧ:ММ» для HUD и браслета */
export function clockLabel(worldTime: number): string {
  const mins = Math.floor(wrapTime(worldTime));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Время суток по часам долины */
export function clockPhase(worldTime: number): 'ночь' | 'утро' | 'день' | 'вечер' {
  const h = wrapTime(worldTime) / 60;
  if (h >= 5 && h < 11) return 'утро';
  if (h >= 11 && h < 18) return 'день';
  if (h >= 18 && h < 22) return 'вечер';
  return 'ночь';
}

/** Попадает ли время в интервал [from, to) с поддержкой перехода через полночь (например, 20:00–06:00) */
export function isBetween(worldTime: number, from: string, to: string): boolean {
  const t = wrapTime(worldTime), a = parseHHMM(from), b = parseHHMM(to);
  if (a === b) return true;
  return a < b ? t >= a && t < b : t >= a || t < b;
}

/** Сколько игровых минут осталось от worldTime до целевого часа (минимум 15 мин, чтобы «до утра» утром перематывало к следующему утру) */
export function minutesUntil(worldTime: number, targetHHMM: string): number {
  const cur = wrapTime(worldTime), tgt = parseHHMM(targetHHMM);
  let diff = tgt - cur;
  if (diff <= 15) diff += DAY_MINUTES;
  return diff;
}

/** Скорость часов (игровых минут в реальную секунду) для заданной длительности суток в реальных минутах */
export function clockRateFor(dayRealMinutes = DEFAULT_DAY_MIN): number {
  return DAY_MINUTES / (Math.max(1, dayRealMinutes) * 60);
}
