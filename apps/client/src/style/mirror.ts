// Настоящие отражения в воде (STYLE.md §4): берег, баржи, мост и огни рисуются второй раз из-под воды в маленький кадр, а шейдер воды
// (River.tsx) подмешивает его под волны. Только на «Высокой» и только пока вода близко; отражается одна вода — ближайшая к камере.
import * as THREE from 'three';
import { QUALITY } from '../quality';

export interface Pond { mesh: THREE.Mesh; y: number; x0: number; x1: number; z0: number; z1: number; u: { uMir: { value: number } } }
export const MIRROR = QUALITY === 'high';
/** Пульт: fx -mir | +mir */
export const mirOpts = { on: true };
/** Общие для всех вод: кадр отражения и матрица «точка мира → место в кадре» */
export const MIR = { tMir: { value: null as THREE.Texture | null }, mMir: { value: new THREE.Matrix4() } };
const ponds = new Set<Pond>(), NEAR = 70, FAR = 260, SHARE = 0.5;
export const addPond = (p: Pond) => { ponds.add(p); return () => { ponds.delete(p); }; };

let rt: THREE.WebGLRenderTarget | null = null, turn = 0, last: Pond | null = null;
const seenBox = new THREE.Box3(), fr = new THREE.Frustum(), pv = new THREE.Matrix4();
/** Стенд: сколько вызовов и миллисекунд стоило последнее отражение */
const stat = ((globalThis as any).__mir = { calls: 0, ms: 0 });
const cam = new THREE.PerspectiveCamera(), eye = new THREE.Vector3(), size = new THREE.Vector2(), flip = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
const UPV = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3();

/** Какую воду отражать из этой точки; null — рядом воды нет или камера под водой */
export function pondFor(list: Iterable<Pond>, x: number, y: number, z: number): Pond | null {
  let best: Pond | null = null, d = NEAR; for (const p of list) { if (y <= p.y + 0.05) continue; const k = Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)); if (k < d) { d = k; best = p; } } return best;
}

/** Снять отражение перед кадром. draw рисует сцену данной камерой (с отсечением игры) */
export function paintMirror(gl: THREE.WebGLRenderer, camera: THREE.Camera, draw: (c: THREE.Camera) => void) {
  for (const p of ponds) p.u.uMir.value = 0; if (!MIRROR || !mirOpts.on || !(camera as THREE.PerspectiveCamera).isPerspectiveCamera) return;
  const c = camera as THREE.PerspectiveCamera; c.updateMatrixWorld(); eye.setFromMatrixPosition(c.matrixWorld); const p = pondFor(ponds, eye.x, eye.y, eye.z); if (!p) { last = null; return; }
  // воды нет в кадре — отражать нечего
  fr.setFromProjectionMatrix(pv.multiplyMatrices(c.projectionMatrix, pv.copy(c.matrixWorld).invert())); seenBox.min.set(p.x0, p.y - 0.1, p.z0); seenBox.max.set(p.x1, p.y + 0.1, p.z1); if (!fr.intersectsBox(seenBox)) { last = null; return; }
  // через кадр: точка воды ищется в отражении матрицей того кадра, когда его сняли, поэтому поворот камеры точен, а шаг за 1/60 с незаметен
  if (last === p && rt && (turn ^= 1)) { p.u.uMir.value = 1; return; }
  last = p; const t0 = performance.now(), n0 = gl.info.render.calls;
  gl.getDrawingBufferSize(size); const w = Math.max(1, Math.round(size.x * SHARE)), h = Math.max(1, Math.round(size.y * SHARE));
  if (!rt) { rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 2 }); MIR.tMir.value = rt.texture; } else if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
  // зеркальная камера: та же точка и тот же взгляд, перевёрнутые через плоскость воды
  c.getWorldDirection(dir); up.set(0, 1, 0).transformDirection(c.matrixWorld); cam.position.set(eye.x, 2 * p.y - eye.y, eye.z); cam.up.set(-up.x, up.y, -up.z).normalize(); at.set(eye.x + dir.x, cam.position.y - dir.y, eye.z + dir.z); cam.lookAt(at);
  cam.near = c.near; cam.far = Math.min(c.far, FAR); cam.fov = c.fov; cam.aspect = c.aspect; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  MIR.mMir.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(flip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  // всё, что ниже воды, срезаем самой ближней плоскостью (Lengyel): дно и сваи под водой в отражение не попадают
  plane.setFromNormalAndCoplanarPoint(UPV, at.set(0, p.y - 0.02, 0)).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const e = cam.projectionMatrix.elements;
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  const prev = gl.getRenderTarget(), seen = [...ponds].map(o => o.mesh.visible); for (const o of ponds) o.mesh.visible = false;
  try { gl.setRenderTarget(rt); gl.clear(); draw(cam); p.u.uMir.value = 1; stat.calls = gl.info.render.calls - (gl.info.autoReset ? 0 : n0); stat.ms = performance.now() - t0; } finally { gl.setRenderTarget(prev); [...ponds].forEach((o, i) => { o.mesh.visible = seen[i]; }); }
}
