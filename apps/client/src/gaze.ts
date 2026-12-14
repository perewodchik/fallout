// Куда смотрит собеседник: на ближайшего игрока (до 6 м) — на того, кто говорит, охотнее.
import * as THREE from 'three';
import { net } from './net';

const out = new THREE.Vector3();
export function eyesOfNear(x: number, z: number, r = 6): THREE.Vector3 | null {
  let best = r, found = false;
  const look = (px: number, py: number, pz: number, id: string) => { const d = Math.hypot(px - x, pz - z) - (net.dlg.node && net.dlg.speaker === id ? 3 : 0); if (d < best) { best = d; found = true; out.set(px, py + 1.62, pz); } };
  look(net.me.x, net.me.y, net.me.z, net.id); for (const [id, r] of net.remotes) look(r.view.x, r.view.y, r.view.z, id);
  return found ? out : null;
}
