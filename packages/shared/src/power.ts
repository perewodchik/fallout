// Силовая броня: костюм — вещь в мире. Подошёл, E — надел и пошёл в нём; J — вышел, костюм остался стоять там же.
// Работает от ядерной ячейки (заряд тратится на ходу), пластины изнашиваются от попаданий, чинят её на стенде форта.
// Правила — apps/server/src/Power.ts, вид — apps/client/src/char/power.ts и PowerArmor.tsx; документ — docs/systems/power-armor.md
export type SuitKind = 'molot' | 'vityaz';
export interface SuitDef { name: string; short: string; /** порог и доля поглощения урона */ dt: number; dr: number; /** прибавка к ноше, кг */ carry: number; /** сила удара рукой */ melee: number; /** защита от радиации 0–1 */ rad: number
  /** минут хода на одной ячейке */ minutes: number; paint: string; trim: string }
export const POWER: Record<SuitKind, SuitDef> = {
  molot: { name: 'Силовая броня «Т-5 Молот»', short: 'Т-5 «МОЛОТ»', dt: 8, dr: 0.4, carry: 100, melee: 1.7, rad: 0.5, minutes: 25, paint: '#5c666b', trim: '#b5922f' },
  vityaz: { name: 'Силовая броня «Витязь»', short: '«ВИТЯЗЬ»', dt: 6, dr: 0.35, carry: 70, melee: 1.5, rad: 0.35, minutes: 40, paint: '#56643f', trim: '#a5342a' },
};
/** Костюм в мире; by — кто внутри ('' — стоит пустой); fort — на стенде форта (надеть может только принятый в Орден) */
export interface PowerSuit { id: string; kind: SuitKind; x: number; z: number; yaw: number; cell: number; hp: number; by: string; fort?: boolean }
export const POWER_CELL = 'power_cell';
/** Урон по человеку в броне: формула как у врагов, но изношенные пластины держат хуже, а без заряда сервоприводы не подставляют плечо */
export function suitDamage(dmg: number, kind: SuitKind, hp: number) {
  const s = POWER[kind], k = hp <= 0 ? 0.25 : 0.5 + hp / 200; return Math.max(dmg * 0.2, dmg - s.dt * k) * (1 - s.dr * k);
}
/** Шаг без заряда: броня весит полтонны */
export const DEAD_SUIT_SPEED = 0.55;
/** Расход заряда, % в секунду: бег вдвое дороже шага, стоя — почти ничего */
export const drain = (kind: SuitKind, speed: number) => 100 / (POWER[kind].minutes * 60) * (speed > 5 ? 2 : speed > 0.4 ? 1 : 0.15);
export const SUIT_REACH = 2.1;
