// Мягкое пятно под ногами персонажа (STYLE.md §4: «ничего не висит»). Тень солнца есть не везде: в тени навеса, под землёй, ночью
// человек без неё стоит на полу как вырезанный. Пятно — то, что делает затенение в углах (N8AO) на «Высокой», только дёшево и всегда.
// Лежит на полу под группой персонажа, а не под его корнем: сидящего корень поднимают к сиденью, пятно остаётся на полу.
// Таз выше обычного (подтянулся, полез) — бледнеет.
import * as THREE from 'three';
import { PAL } from '../style/palette';

let tex: THREE.Texture | null = null;
function blobTex() {
  if (tex) return tex;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!;
  const a = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2), col = new THREE.Color(PAL.rustDark), rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
  a.addColorStop(0, `rgba(${rgb},1)`); a.addColorStop(0.45, `rgba(${rgb},0.6)`); a.addColorStop(1, `rgba(${rgb},0)`);   // к краю — в ноль с запасом (журнал, #013)
  g.fillStyle = a; g.fillRect(0, 0, n, n); tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const pw = new THREE.Vector3(), rw = new THREE.Vector3(), fw = new THREE.Vector3(), sc = new THREE.Vector3();

/** Повесить пятно на персонажа. pelvis — кость таза: по ней видно прыжок */
export function addBlob(root: THREE.Object3D, pelvis: THREE.Object3D | undefined, size = 0.95, strength = 0.42) {
  const mat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false, opacity: strength, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const m = new THREE.Mesh(geo, mat); m.name = 'blob'; m.renderOrder = 1; m.raycast = () => {}; m.matrixAutoUpdate = false;
  root.updateMatrixWorld(true); const s0 = root.getWorldScale(sc).y || 1, rest = pelvis ? pelvis.getWorldPosition(pw).y - root.getWorldPosition(rw).y : 0;
  m.onBeforeRender = () => {
    root.getWorldPosition(rw); root.getWorldScale(sc); const floor = root.parent ? root.parent.getWorldPosition(fw).y : rw.y;
    const up = pelvis ? Math.max(0, pelvis.getWorldPosition(pw).y - rw.y - rest * sc.y / s0) : 0;
    const k = Math.max(0, 1 - Math.max(0, up - 0.08) / 0.7);
    mat.opacity = strength * k;
    // мировая матрица пятна: на полу под персонажем, без поворотов и масштаба корня (matrixWorld от родителя three пересчитал до этого — для отсечения хватает)
    m.matrixWorld.makeScale(size, 1, size).setPosition(rw.x, Math.min(rw.y, floor) + 0.025, rw.z);
  };
  root.add(m); return m;
}
