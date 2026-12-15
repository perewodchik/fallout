// Данные задания L01 «Тишина над Изделием» (M6.5 П3).
// Документ: docs/missions/l01-silence-over-izdelie.md

export type IzdelieBombState = 'sleep' | 'dead' | 'blown' | 'sun';

export const L01 = {
  xp: 1500,
  /** Минимальный навык (Взрывчатка или Наука) для обезвреживания; с платой Ёлки снижен на 15 */
  skillBase: 50,
  skillWithBoard: 30,
  /** Награды путей */
  defuseCaps: 300,
  blowCaps: 500,
  sunCapsChunk: 80,
  sunPayoutDays: 2,
  sunPayoutCount: 10,
  /** Путь Г: 10 игровых дней до самопроизвольного взрыва, предупреждение DJ на 9-й день */
  expireDays: 10,
  warnDays: 9,
  /** Рейд Свидетелей Воронки после пути А — через 3 дня */
  raidDays: 3,
} as const;

export interface MsgBlowVote {
  open: boolean;
  initiator: string;
  votes: Record<string, 'yes' | 'no' | null>;
}

/** Радиация от воронки «Изделия № 7» в зависимости от исхода L01 */
export function izdelieBombRad(x: number, z: number, state: IzdelieBombState | string | undefined): number {
  const d = Math.hypot(x - 750, z - (-18));
  if (state === 'dead' || state === 'defused' || state === 'sun') return 0;
  if (state === 'blown') return d < 14 ? 12 * (1 - d / 14) : 0;
  // Спит: лёгкий фон у самой лужи
  return d < 6 ? 2.5 * (1 - d / 6) : 0;
}
