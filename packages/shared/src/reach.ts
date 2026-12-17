// Разговор через прилавок: радиус точки «поговорить» дотягивается до места покупателя перед столом или стойкой.
// Считается один раз при загрузке, когда известны все коробки мира; подключает index.ts.
import { WORLD } from './world.ts';
import { INTERACT } from './mission.ts';
import { DWELLERS } from './places.ts';

const PAD = 0.36, MAX = 3.6;
/** Расстояние от жителя до первого свободного места за низкой мебелью перед ним; 0 — мебели нет или за ней стена */
export function acrossCounter(d: { x: number; z: number; yaw: number }): number {
  const near = WORLD.boxes.filter(b => b.kind !== 'bound' && (b.y ?? 0) < 1.5 && b.h > 0.3 && Math.abs(b.x - d.x) < b.w / 2 + 5 && Math.abs(b.z - d.z) < b.d / 2 + 5); let seen = false;
  for (let k = 0.3; k <= MAX; k += 0.05) {
    const x = d.x + Math.sin(d.yaw) * k, z = d.z + Math.cos(d.yaw) * k, hit = near.find(b => Math.abs(x - b.x) < b.w / 2 + PAD && Math.abs(z - b.z) < b.d / 2 + PAD);
    if (hit && hit.h > 1.5) return 0; if (hit) seen = true; else if (seen) return k; else if (k > 1.6) return 0;
  }
  return 0;
}
for (const d of DWELLERS) { const it = INTERACT.find(i => i.id === `talk_${d.id}`), k = it && acrossCounter(d); if (it && k) it.r = Math.max(it.r, Math.min(MAX, k + 0.4)); }
