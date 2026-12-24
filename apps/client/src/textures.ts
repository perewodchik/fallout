// Какие текстуры держать в видеокарте. Мир большой: все его текстуры разом — это весь запас карты на 8 ГБ, и на «Высокой» страница падала
// через минуту после входа. Поэтому заранее везём только то, что рядом с игроком (ближние первыми, по одной за кадр, чтобы не было рывка),
// а ушедшее далеко выгружаем: картинка остаётся в памяти браузера и вернётся сама.
import * as THREE from 'three';

/** Везём заранее ближе TEX_NEAR; выгружаем дальше тумана плюс запас и не ближе TEX_FAR. Дальше тумана ничего не рисуется, поэтому выгруженного в кадре не бывает.
 *  Между ними — промежуток, чтобы не гонять туда-сюда */
export const TEX_NEAR = 220, TEX_FAR = 450, TEX_STEP = 60;
/** Что делать с текстурой на расстоянии d: loaded — уже в видеокарте */
export const texPlan = (d: number, loaded: boolean, fog = 0) => d < TEX_NEAR && !loaded ? 'load' : d > Math.max(TEX_FAR, fog + TEX_STEP * 2) && loaded ? 'drop' : 'keep';

const p = new THREE.Vector3();
/** Расстояние по земле от игрока до ближнего края детали */
function reach(o: THREE.Mesh, x: number, z: number) {
  let s: THREE.Sphere | null;
  if ((o as unknown as THREE.InstancedMesh).isInstancedMesh) { const m = o as unknown as THREE.InstancedMesh; if (!m.boundingSphere) m.computeBoundingSphere(); s = m.boundingSphere; }
  else if (!o.geometry) s = null; else { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere; }
  if ((o as unknown as THREE.SkinnedMesh).isSkinnedMesh || !s || !(s.radius >= 0)) { p.setFromMatrixPosition(o.matrixWorld); return Math.max(0, Math.hypot(p.x - x, p.z - z) - 3); }
  p.copy(s.center).applyMatrix4(o.matrixWorld); return Math.max(0, Math.hypot(p.x - x, p.z - z) - s.radius * o.matrixWorld.getMaxScaleOnAxis());
}
/** Все текстуры сцены и расстояние до ближайшей детали с каждой */
export function texDistances(scene: THREE.Object3D, x: number, z: number) {
  const out = new Map<THREE.Texture, number>();
  scene.traverse(o => { const m = (o as THREE.Mesh).material; if (!m) return; let d = -1;
    for (const q of Array.isArray(m) ? m : [m]) for (const t of Object.values(q)) if (t instanceof THREE.Texture && t.image && !(t as any).isRenderTargetTexture) { if (d < 0) d = reach(o as THREE.Mesh, x, z); const was = out.get(t); if (was === undefined || d < was) out.set(t, d); } });
  return out;
}

/** Очередь на загрузку. scan — при входе и каждые TEX_STEP метров пути, next — одна текстура за кадр */
export class TexQueue {
  private list: THREE.Texture[] = []; private x = NaN; private z = NaN;
  scan(gl: THREE.WebGLRenderer, scene: THREE.Object3D, x: number, z: number, fog: number) {
    this.x = x; this.z = z; const want: [THREE.Texture, number][] = [];
    for (const [t, d] of texDistances(scene, x, z)) { const a = texPlan(d, (gl.properties.get(t) as { __webglTexture?: unknown }).__webglTexture !== undefined, fog); if (a === 'load') want.push([t, d]); else if (a === 'drop') t.dispose(); }
    this.list = want.sort((a, b) => b[1] - a[1]).map(q => q[0]);   // ближние — в конце: берём с конца
  }
  moved(x: number, z: number) { return !(Math.hypot(x - this.x, z - this.z) < TEX_STEP); }
  next(gl: THREE.WebGLRenderer) { const t = this.list.pop(); if (!t) return; try { gl.initTexture(t); } catch { /* текстура ещё не готова — загрузится при показе */ } }
}
