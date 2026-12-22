// Камера у стола казино: пока открыта плашка ставки, смотрим на саму игру — барабаны, кубики, дорожку, — а не в спину герою.
import { HALL_FURN, INTERACT, SLOT_MACHINES, HALLS, hallAt, tableOf } from '@db/shared';
export interface TableShot { eye: [number, number, number]; to: [number, number, number]; fov: number }
const cache = new Map<string, TableShot | null>();
/** Кадр для точки zavtra_t_…; null — игра идёт в окне, камера обычная */
export function tableShot(id: string): TableShot | null {
  if (!cache.has(id)) cache.set(id, make(id)); return cache.get(id)!;
}
function make(id: string): TableShot | null {
  const game = tableOf(id)?.game, it = INTERACT.find(i => i.id === id); if (!it || !game) return null;
  if (game === 'slots') {   // лицом к барабанам, чуть сверху
    const m = SLOT_MACHINES.find(q => q.id === id); if (!m) return null; const { x, z, yaw } = m.f, s = Math.sin(yaw), c = Math.cos(yaw);
    return { eye: [x + s * 1.75, 1.62, z + c * 1.75], to: [x, 1.22, z], fov: 46 };
  }
  const hall = hallAt(it.x)?.id; if (!hall || (game !== 'dice' && game !== 'race')) return null;
  const f = HALL_FURN[hall].filter(q => q.t === (game === 'dice' ? 'dice' : 'racetrack')).sort((a, b) => Math.hypot(a.x - it.x, a.z - it.z) - Math.hypot(b.x - it.x, b.z - it.z))[0]; if (!f) return null;
  const dx = it.x - f.x, dz = it.z - f.z, d = Math.hypot(dx, dz) || 1, far = game === 'dice' ? (Math.abs(dx) > Math.abs(dz) ? f.w : f.d) / 2 + 1.1 : 5.2, up = game === 'dice' ? 2.6 : 4.4, h = HALLS[hall].h;
  return { eye: [f.x + dx / d * far, Math.min(h - 0.4, up), f.z + dz / d * far], to: [f.x, f.h + (game === 'race' ? 0.7 : 0), f.z], fov: game === 'race' ? 62 : 50 };
}
