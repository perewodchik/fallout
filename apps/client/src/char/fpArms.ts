// Руки от первого лица — те же, что у персонажа: его модель, комбинезон, перчатки и браслет, только без остального тела.
// Кисти на рукояти и цевье ставит arms.ts.
import * as THREE from 'three';
import type { Look } from '@db/shared';
import { createCharacter, type Character } from './character';
import { armRig, CUP } from './arms';

const ARM = /^(clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
/** Оставить у меша только треугольники рук */
function cut(m: THREE.SkinnedMesh) {
  const g = m.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, bones = m.skeleton.bones, keep = new Uint8Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < 4; j++) if (ARM.test(bones[si.getComponent(i, j)]?.name ?? '') && !/^clav/.test(bones[si.getComponent(i, j)].name)) s += sw.getComponent(i, j); keep[i] = s > 0.6 ? 1 : 0; }
  const ix = g.index, out: number[] = [], cnt = ix ? ix.count : n, at = (k: number) => ix ? ix.getX(k) : k;
  for (let k = 0; k < cnt; k += 3) { const a = at(k), b = at(k + 1), c = at(k + 2); if (keep[a] && keep[b] && keep[c]) out.push(a, b, c); }
  const h = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) h.setAttribute(k, a); h.setIndex(out); m.geometry = h; return out.length;
}

export interface FpArms { ch: Character; root: THREE.Object3D; hold: (gun: THREE.Matrix4, left: [number, number] | null, leftAway: number) => void; guard: (baton: boolean, r: number, l: number, dy: number) => void; gun: () => THREE.Object3D | undefined; dispose: () => void }
/** Руки живут в группе камеры: −z вперёд, +y вверх. Персонаж смотрит в +z, поэтому корень развёрнут */
export async function createFpArms(look: Look): Promise<FpArms> {
  const ch = await createCharacter({ ...look, hair: '', beard: false, weapon: false, anim: 'aim', fpOnly: true }), root = ch.root; root.rotation.set(0, Math.PI, 0);
  root.traverse(o => { const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.castShadow = false; m.renderOrder = 10; if (m.isSkinnedMesh && !cut(m)) m.visible = false; });
  ch.update(1 / 60); root.updateMatrixWorld(true);
  const rig = armRig(root), { L, R } = rig, v = () => new THREE.Vector3(), w4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  /** Плечи — за нижним краем кадра */
  const seat = (y: number, z: number) => { root.position.set(0, 0, 0); root.updateMatrixWorld(true); const a = root.parent!.worldToLocal(L.up.getWorldPosition(v())), b = root.parent!.worldToLocal(R.up.getWorldPosition(v())); root.position.set(-(a.x + b.x) / 2, y - (a.y + b.y) / 2, z - (a.z + b.z) / 2); root.updateMatrixWorld(true); };
  return {
    ch, root, gun: () => root.userData.gun,
    hold(gun, left, away) { seat(-0.27, left ? -0.1 : 0.02); const g = root.userData.gun as THREE.Object3D | undefined; if (g) rig.hold(g, w4.multiplyMatrices(root.parent!.matrixWorld, gun), left ?? CUP, 1, away); },
    /** Без ствола: стойка, удар рукой вперёд к центру кадра (r, l: 0–1) или взмах дубинкой (baton) */
    guard(baton, r, l, dy) {
      seat(-0.27, 0.0); const par = root.parent!, P = (x: number, y: number, z: number) => par.localToWorld(v().set(x, y + dy, z)), D = (x: number, y: number, z: number) => v().set(x, y, z).applyQuaternion(par.getWorldQuaternion(q));
      const m = THREE.MathUtils.lerp;
      if (baton) { const up = r < 0.5 ? r * 2 : 1, hit = r < 0.5 ? 0 : (r - 0.5) * 2;   // занёс над плечом — ударил вниз наискось
        rig.fists(P(m(m(0.2, 0.27, up), 0.0, hit), m(m(-0.2, -0.02, up), -0.2, hit), m(m(-0.36, -0.28, up), -0.5, hit)), D(m(-0.1, -0.35, hit), m(m(0.15, 0.9, up), -0.45, hit), -0.8), P(-0.2, -0.24, -0.3), D(0.25, 0.35, -0.9), D(m(-0.1, -0.5, hit), 1, m(0.1, 0.5, up)), 0.1);
      } else rig.fists(P(m(0.15, 0.03, r), m(-0.2, -0.09, r), m(-0.31, -0.55, r)), D(m(-0.3, -0.05, r), m(0.45, 0.02, r), -0.85), P(m(-0.14, -0.03, l), m(-0.17, -0.08, l), m(-0.37, -0.55, l)), D(m(0.3, 0.05, l), m(0.4, 0.02, l), -0.85), D(0, 1, 0), 0.35);
    },
    dispose: () => ch.dispose(),
  };
}
