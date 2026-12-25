// Одна цель у клавиши E. Раньше подсказка, метка и нажатие искали каждый своё: ближайшую точку, потом ящик, потом костёр, —
// и игрок смотрел на стеллаж, а брал плёнку сбоку. Теперь все виды целей сходятся сюда, и выбирает взгляд.
// Модуль добавляет свои цели через source(), а спрашивает chosen(): ответ есть только у одного вида.
import { WORLD, rayBox, type Box } from '@db/shared';

export type Kind = 'point' | 'suit' | 'car' | 'fire' | 'piece' | 'loot' | 'col' | 'board' | 'chair';
/** d — сколько до цели от игрока (у машины — до борта), v — что вернуть */
export interface Cand { x: number; z: number; d: number; v: unknown; /** добавка к штрафу вида: сумка под ногами уступает делу перед глазами */ pen?: number }
export interface View { me: { x: number; y: number; z: number }; eye: { x: number; z: number }; yaw: number }

/** Крупное и фоновое уступает мелкому при равном взгляде: стул и костёр не перебивают человека рядом */
const PENALTY: Record<Kind, number> = { point: 0, suit: 0.1, car: 0.3, fire: 0.5, piece: 0.1, loot: 0, col: 0, board: 0.2, chair: 0.8 };
/** Половина угла «смотрит на неё» */
const CONE = 0.6;

/** Сначала видимое, из него — то, на что смотрят; иначе ближайшее. За стеной — только если больше ничего нет */
export function pick<T extends Cand & { kind: Kind }>(list: T[], v: View, hidden: (c: T) => boolean): T | null {
  if (list.length < 2) return list[0] ?? null;
  let best: T | null = null, bs = Infinity;
  for (const c of list) {
    const dx = c.x - v.eye.x, dz = c.z - v.eye.z, near = Math.hypot(dx, dz) < 0.35;
    let a = near ? 0 : Math.abs(Math.atan2(-dx, -dz) - v.yaw) % (Math.PI * 2); if (a > Math.PI) a = Math.PI * 2 - a;
    const s = (hidden(c) ? 200 : 0) + (a < CONE ? a * 2.5 : 100) + c.d * 0.5 + PENALTY[c.kind] + (c.pen ?? 0);
    if (s < bs) { bs = s; best = c; }
  }
  return best;
}

/** Между игроком и целью стена выше груди. Последние 0,6 м не считаем: вещь стоит на полке, в шкафу, у стены */
export function behindWall(me: View['me'], c: { x: number; z: number }, boxes: readonly Box[] = WORLD.boxes): boolean {
  const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz); if (d < 0.9) return false;
  const o = { x: me.x, y: me.y + 1.5, z: me.z }, dir = { x: dx / d, y: 0, z: dz / d };
  for (const b of boxes) { if (b.kind === 'water' || b.kind === 'bound' || Math.abs(b.x - me.x) > b.w / 2 + d || Math.abs(b.z - me.z) > b.d / 2 + d) continue; if (rayBox(o, dir, b) < d - 0.6) return true; }
  return false;
}

const sources = new Map<Kind, () => Cand[]>();
export const source = (kind: Kind, list: () => Cand[]) => { sources.set(kind, list); };
/** Откуда смотрит камера и где стоит игрок: пишет Game.tsx каждый кадр */
export const view: View = { me: { x: 0, y: 0, z: 0 }, eye: { x: 0, z: 0 }, yaw: 0 };

let at = -1e9, now: (Cand & { kind: Kind }) | null = null;
/** Цель этого вида, если выбрана именно она. Перебор всех точек — раз в 40 мс, а не на каждый вопрос */
export function chosen<T>(kind: Kind): T | null {
  const t = performance.now();
  if (t - at > 40) { at = t; now = pick([...sources].flatMap(([k, f]) => f().map(c => ({ ...c, kind: k }))), view, c => behindWall(view.me, c)); }
  return now?.kind === kind ? now.v as T : null;
}
