// Груз ограбления на клиенте: где он сейчас (по строке из флагов легенд, машинам и игрокам). Правила — shared/legends/haul.ts
import { CARS, HAULS, HAUL_APART, floorAt, haulParse, haulRear, type CarType } from '@db/shared';
import { look } from './input';
import { flagOn, net } from './net';

/** Куда ложится груз: у пикапа и багги — на корму, у остальных — на крышу. x — вперёд, y — высота низа */
const BED: Record<CarType, [number, number]> = { farmer: [-1.35, 0.78], sand: [-1.35, 0.95], kometa: [-0.3, 1.5], bus: [-1.6, 2.74] };
export const haul = (key: string) => { const q = HAULS.find(h => h.key === key); return q && flagOn(q.on) ? haulParse(net.legends.flags[key]) : null; };
/** Груз, который несу я */
export const hauling = () => (net.id ? HAULS.find(q => haul(q.key)?.by.includes(net.id!)) : undefined) ?? null;
const spot = (id: string) => id === net.id ? net.me : net.remotes.get(id)?.view;
export function haulPose(key: string): { x: number; y: number; z: number; yaw: number; grip: [number, number] } | null {
  const h = haul(key); if (!h) return null;
  if (h.car) { const c = net.cars.get(h.car); if (!c) return null; const v = c.view, d = CARS[c.type], [f, y] = BED[c.type] ?? [0, d.h]; const n = /^h[23]_[gc]\d$/.test(key) ? +key[4] - 2 : 0, q = n * 0.62, lift = 0; return { x: v.x - Math.sin(v.yaw) * (f + q) , y: v.y + y + lift, z: v.z - Math.cos(v.yaw) * (f + q), yaw: v.yaw, grip: haulRear(v, d.hl) }; }
  const a = h.by[0] ? spot(h.by[0]) : undefined, b = h.by[1] ? spot(h.by[1]) : undefined;
  if (a && b && Math.hypot(a.x - b.x, a.z - b.z) < HAUL_APART) { const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; return { x, y: (a.y + b.y) / 2 + 0.45, z, yaw: Math.atan2(b.x - a.x, b.z - a.z), grip: [a.x, a.z] }; }
  if (a) { const yaw = h.by[0] === net.id ? look.yaw : (a as { yaw?: number }).yaw ?? 0; return { x: a.x - Math.sin(yaw) * 0.75, y: a.y + 0.4, z: a.z - Math.cos(yaw) * 0.75, yaw, grip: [a.x, a.z] }; }
  return { x: h.x, y: floorAt(h.x, h.z), z: h.z, yaw: 0.4, grip: [h.x, h.z] };
}
