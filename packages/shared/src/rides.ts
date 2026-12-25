// Переходы между уровнями: не мгновенный телепорт, а короткая сцена — герой поднимается по ступеням, едет в кабине, лезет в люк.
// Сервер держит игрока на месте, пока идёт сцена, и переставляет его в точке «в темноте»; клиент по этим же путям ведёт модель и камеру.
import { TALE_RIDES } from './legends/spotTales.ts';
import { VOLNA_RIDES } from './legends/volna.ts';
import { PLATEAU_RIDES } from './legends/plateau.ts';
import { CAPER_RIDES } from './legends/capers.ts';
import { ENTRY_RIDES } from './legends/entry.ts';
import { HALL_RIDES } from './legends/halls.ts';
import { HOME_RIDES } from './hillhomes.ts';
import { RUST_RIDES } from './rustford.ts';
import { EXPO_RIDES } from './legends/expoEntry.ts';

export interface Ride {
  /** сколько секунд идём туда (потом — смена уровня) и сколько выходим на новом месте */
  in: number; out: number
  /** путь до смены уровня (от места, где стоял игрок) и после неё: точки x, y, z */
  from: [number, number, number][]; to: [number, number, number][]
  /** поза: шагом, по скобам, стоя, ползком */
  pose: 'walk' | 'climb' | 'stand' | 'crawl'; pose2?: 'walk' | 'climb' | 'stand' | 'drop'
  /** куда смотреть, если не по ходу движения (рад, как facing персонажа) */
  face?: number; /** то же на второй половине пути (спускаемся лицом к лестнице) */ face2?: number
  /** без затемнения: всё на одном месте, просто долго лезем */ open?: boolean
  /** кабина лифта (halls.ts LIFT_CABS): в конце первой части stay секунд стоим лицом к дверям (закрываются, кабина едет),
   *  в начале второй wait секунд ждём, пока откроются; кабины на обоих концах одинаковые — затемнения нет. floors — табло: откуда и куда */
  stay?: number; wait?: number; cab?: { floors: [number, number] }
  label: string
}
export const RIDES: Record<string, Ride> = {
  stairs3: { in: 2.1, out: 1.3, from: [[104.4, 0, 10], [108, 2.4, 10]], to: [[137.2, -1.6, 0], [139.6, 0, 0], [142, 0, 0]], pose: 'walk', label: 'Подъём на жилой уровень' },
  stairs2: { in: 2, out: 1.3, from: [[139.6, 0, 0], [136.2, -2.3, 0]], to: [[107, 1.75, 10], [104.4, 0, 10], [101, 0, 10]], pose: 'walk', label: 'Спуск в техтоннели' },
  lift2: { in: 2.8, out: 1.4, from: [[183.5, 0, 0]], to: [[0, 0, 20.9], [0, 0, 20.85], [0, 0, 17.6]], pose: 'stand', pose2: 'walk', face: -Math.PI / 2, label: 'Лифт на уровень 1' },
  lift1: { in: 2.8, out: 1.4, from: [[0, 0, 20.9]], to: [[183.5, 0, 0], [183.45, 0, 0], [180.4, 0, 0]], pose: 'stand', pose2: 'walk', face: Math.PI, label: 'Лифт на жилой уровень' },
  cargo3: { in: 3.4, out: 1.6, from: [[104, 0, 42.7]], to: [[-13.5, 0, 21.2], [-13.5, 0, 21.15], [-13.5, 0, 17.4]], pose: 'stand', pose2: 'walk', face: Math.PI, label: 'Грузовой подъёмник на уровень 1' },
  cargo1: { in: 3.4, out: 1.6, from: [[-13.5, 0, 21.2]], to: [[104, 0, 42.7], [104, 0, 42.65], [104, 0, 39.2]], pose: 'stand', pose2: 'walk', face: Math.PI, label: 'Грузовой подъёмник к реактору' },
  ...({ ...HOME_RIDES, ...RUST_RIDES } as unknown as Record<string, Ride>),
  ...PLATEAU_RIDES, ...ENTRY_RIDES, ...CAPER_RIDES,
  ...EXPO_RIDES,
  ...HALL_RIDES,
  ...VOLNA_RIDES, ...TALE_RIDES,
  vent: { in: 1.9, out: 0.9, from: [[168.5, 0, -11.25], [168.5, 0.95, -11.4], [168.5, 1, -13]], to: [[13.5, 2.4, 12.5], [13.5, 0, 13.5], [13.5, 0, 13.6]], pose: 'crawl', pose2: 'drop', label: 'Вентиляция в офис смотрителя' },
};
export const rideTime = (id: string) => { const r = RIDES[id]; return r ? r.in + r.out : 0; };

/** Где герой через t секунд после начала сцены; null — сцена закончилась. start — откуда шагнул; off — сдвиг пути по x (второй в кабине лифта) */
export function rideAt(id: string, t: number, start: [number, number, number], off = 0) {
  const r = RIDES[id]; if (!r || t < 0 || t >= r.in + r.out) return null;
  const sh = (l: [number, number, number][]) => off ? l.map(([x, y, z]): [number, number, number] => [x + off, y, z]) : l, rf = sh(r.from), rt = sh(r.to);
  const gap = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), from = rf.length > 1 && gap(start, rf[1]) < gap(rf[0], rf[1]) ? rf.slice(1) : rf;   // уже на середине лестницы — не спускаться к её началу
  const walk = r.in - (r.stay ?? 0), wait = r.wait ?? 0, second = t >= r.in, still = second ? t - r.in < wait : !!r.stay && t >= walk;   // в кабине: стоим, пока двери и кабина
  const pts = second ? rt : [start, ...from], k = second ? Math.max(0, t - r.in - wait) / (r.out - wait) : Math.min(1, t / walk);
  const len = pts.slice(1).map((p, i) => Math.max(0.05, Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1], p[2] - pts[i][2]))), all = len.reduce((a, b) => a + b, 0);
  // в лифте и на месте — дойти и стоять, а не растягивать один шаг на всю поездку
  let d = Math.min(all, (r.pose === 'stand' && !second ? Math.min(1, t / 0.5) : k) * all), i = 0; while (i < len.length - 1 && d > len[i]) d -= len[i++];
  const a = pts[i], b = pts[i + 1], f = Math.min(1, d / len[i]);
  const dx = b[0] - a[0], dz = b[2] - a[2], move = Math.hypot(dx, dz) > 0.2 ? Math.atan2(dx, dz) : undefined;
  return { x: a[0] + dx * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + dz * f, second, t, left: r.in - t,
    pose: still ? 'stand' as const : second ? r.pose2 ?? r.pose : r.pose, facing: second ? r.face2 ?? move : r.stay ? still ? r.face : move : r.face ?? move };
}
/** Сколько секунд закрываются и открываются двери кабины; на сколько расходятся двое в кабине */
export const CAB_DOOR = 0.45, CAB_PAIR = 0.4, CAB_OPEN = 0.35;
/** Кабина по секундам сцены: двери (1 — открыты), доля пути (null — стоит), этаж на табло */
export function cabState(id: string, t: number) {
  const r = RIDES[id]; if (!r?.cab) return null; const walk = r.in - (r.stay ?? 0), shut = walk + CAB_DOOR, [a, b] = r.cab.floors, c = (v: number) => Math.max(0, Math.min(1, v));
  // нажал вызов — двери разъезжаются (кабина ждала на этаже закрытой), вошёл — съезжаются, кабина едет
  if (t < r.in) { const move = t > shut ? c((t - shut) / (r.in - shut)) : null, e = move === null ? 0 : move < 0.5 ? 2 * move * move : 1 - (-2 * move + 2) ** 2 / 2; return { doors: Math.min(c(t / CAB_OPEN), 1 - c((t - walk) / CAB_DOOR)), move, floor: Math.round(a + (b - a) * e), second: false }; }
  return { doors: c((t - r.in) / CAB_DOOR), move: null, floor: b, second: true };
}
