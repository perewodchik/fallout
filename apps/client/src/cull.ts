// Что не видно — то не считаем. Туман полностью скрывает всё дальше fog.far, а three без подсказки обходит весь мир: матрицы 30 тысяч узлов,
// сотня жителей за километр, тени. Здесь сцена делится на куски (до 24 м) и персонажей; перед кадром невидимые куски прячутся, после кадра
// возвращаются — компоненты о подмене не знают. Картинка не меняется: прячется только скрытое туманом или то, что вне кадра и не даёт тени.
import * as THREE from 'three';
import { lookFrom, throughRoom, throughRoomBox } from './rooms';

// 1. Матрицы внутри спрятанных групп не считаем; у самой группы — считаем (по ней видно, где она). Показали — пересчитать всё внутри.
type Node = THREE.Object3D & { _stale?: boolean; _px?: number; _py?: number; _pz?: number; _moves?: boolean };
THREE.Object3D.prototype.updateMatrixWorld = function (this: Node, force?: boolean) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
    this.matrixWorldNeedsUpdate = false; force = true;
  }
  const c = this.children; if (!c.length) return;
  if (!this.visible) { if (force) this._stale = true; return; }
  if (this._stale) { this._stale = false; force = true; }
  for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force);
};

/** Кусок сцены: корень, шар в его осях; far — светится сквозь туман; lamp — внутри лампа: прячем только по расстоянию */
interface Unit { o: Node; x: number; y: number; z: number; r: number; /** самая крупная деталь куска: мелочь вдали не рисуем */ big: number; far: boolean; lamp: boolean; level: boolean; body: boolean; /** сетка крупнее 8 м: коробка в её осях — точнее шара, когда сетка длинная */ box?: THREE.Box3 }
interface Ball { x: number; y: number; z: number; r: number; big: number; far: boolean; lamp: boolean; any: boolean }
const MAX_R = 24;
/** Обход сцены делится по времени, а не по числу узлов: 350 узлов за кадр — это ~270 кадров на мир в 94 тыс. узлов, и пока первый обход
 *  не кончился, кусков нет и рисуется весь мир (стенд: первый кадр в коридоре убежища — 2 700 вызовов и 7,5 млн треугольников).
 *  Пока кусков нет (первый обход, загрузка) — до 30 мс за кадр, дальше — 1,5 мс */
const SLICE_FIRST = 30, SLICE = 1.5;
let until = 0;
let units: Unit[] = [], always: Node[] = [], next: Unit[] = [], nextAlways: Node[] = [], job: Generator<void, void> | null = null, rest = 0, seen = 0;
const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();

/** Коробка одиночной сетки в её осях; в мир переводится живой матрицей каждый кадр: Колесо и карусель крутятся */
const boxOf = (o: Node) => { const g = (o as unknown as THREE.Mesh).geometry; if (!(o as any).isMesh || (o as any).isSkinnedMesh || o.children.length || o._moves) return undefined; if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox!; };
/** Копии предметов: коробка по всем местам. Кто двигается, у того растёт версия матриц — такие не трогаем */
const instBox = new WeakMap<THREE.InstancedMesh, { v: number; n: number; box: THREE.Box3 | null }>();
function boxOfCopies(m: THREE.InstancedMesh) {
  const q = instBox.get(m), v = m.instanceMatrix.version, n = m.count; if (q && q.v === v && q.n === n) return q.box ??= (m.computeBoundingBox(), m.boundingBox!.clone());
  if (q) { q.v = v; q.n = n; q.box = null; } else instBox.set(m, { v, n, box: null }); return null;
}
const emit = (o: Node, b: Ball, level: boolean, body = false) => {
  if (!b.any) return; m4.copy(o.matrixWorld).invert(); v.set(b.x, b.y, b.z).applyMatrix4(m4); const s = o.matrixWorld.getMaxScaleOnAxis() || 1;
  if (!Number.isFinite(v.x + v.y + v.z + b.r)) return; next.push({ o, x: v.x, y: v.y, z: v.z, r: b.r / s, big: body ? 3 : b.big, far: b.far, lamp: b.lamp, level, body, box: level && !body && b.r > 8 ? boxOf(o) : undefined });
};
const join = (a: Ball, b: Ball) => {
  a.far ||= b.far; a.lamp ||= b.lamp; a.big = Math.max(a.big, b.big); if (!b.any) return; if (!a.any) { a.x = b.x; a.y = b.y; a.z = b.z; a.r = b.r; a.any = true; return; }
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.hypot(dx, dy, dz); if (d + b.r <= a.r) return; if (d + a.r <= b.r) { a.x = b.x; a.y = b.y; a.z = b.z; a.r = b.r; return; }
  const r = (d + a.r + b.r) / 2, k = (r - a.r) / d; a.x += dx * k; a.y += dy * k; a.z += dz * k; a.r = r;
};
const unfogged = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m : [m]).some(q => q && (q as THREE.MeshBasicMaterial).fog !== true);

const glows = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m : [m]).some(q => { const e = (q as THREE.MeshStandardMaterial)?.emissive; return !!e && e.r + e.g + e.b > 0.2 && (q as THREE.MeshStandardMaterial).emissiveIntensity > 0.3; });
/** Обойти ветку. Вернуть шар, если её можно прятать целиком; null — нельзя (внутри уже выданы куски поменьше) */
function* walk(o: Node, level: boolean, inBody = false): Generator<void, Ball | null> {
  if ((++seen & 63) === 0 && performance.now() > until) yield;
  level ||= o.name === 'level'; inBody ||= o.name === 'character';
  const p = o.position; if (o._px !== undefined && Math.abs(p.x - o._px) + Math.abs(p.y - o._py!) + Math.abs(p.z - o._pz!) > 0.5) o._moves = true; o._px = p.x; o._py = p.y; o._pz = p.z;
  const b: Ball = { x: 0, y: 0, z: 0, r: 0, big: 0, far: false, lamp: false, any: false };
  if ((o as any).isLight) { if (!(o as any).isPointLight) return null; b.lamp = true; return b; }
  if ((o as any).isCamera) return null;
  if (!o.visible && o.children.length && inBody) return b;   // убранное с персонажа (ствол, канистра) не делит его на куски: иначе руки отстают от тела
  if (!o.visible && o.children.length) return null;   // спрятано самой игрой: матрицы внутри старые, найдём, когда покажут
  const mesh = o as THREE.Mesh;
  if ((o as any).isSkinnedMesh) { const bone = (o as THREE.SkinnedMesh).skeleton?.bones[0]; v.setFromMatrixPosition((bone ?? o).matrixWorld); b.x = v.x; b.y = v.y; b.z = v.z; b.r = 3; b.any = true; }
  else if ((o as any).isInstancedMesh || (mesh.geometry && !o.frustumCulled)) { if (level) nextAlways.push(o); return null; }
  else if ((o as any).isSprite) { v.setFromMatrixPosition(o.matrixWorld); b.x = v.x; b.y = v.y; b.z = v.z; b.r = o.matrixWorld.getMaxScaleOnAxis(); b.any = true; b.far = unfogged((o as THREE.Sprite).material); }
  else if (mesh.geometry) { const g = mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); ball.copy(g.boundingSphere!).applyMatrix4(o.matrixWorld); b.x = ball.center.x; b.y = ball.center.y; b.z = ball.center.z; b.r = ball.radius; b.any = true; b.far = unfogged(mesh.material); if (!Number.isFinite(b.x + b.y + b.z + b.r)) { if (level) nextAlways.push(o); return null; } }
  if (b.any) b.big = glows(mesh.material) ? b.r * 4 : b.r;   // огни видно издалека
  if (o.children.length) {
    const kids: [Node, Ball][] = []; let whole = true, body = false;
    for (const c of [...o.children] as Node[]) {
      if (c.name === 'character') body = true;
      const q: Ball | null = yield* walk(c, level, inBody); if (!q) { if (!inBody) whole = false; continue; }
      if (c._moves && !inBody) { emit(c, q, level); whole = false; continue; }   // ездит сама по себе — отдельный кусок
      kids.push([c, q]); join(b, q);
    }
    // Персонаж неделим. Обход растянут на кадры: перенесли героя посреди обхода — часть костей ещё на старом месте, шар выходит в сотни метров.
    // Раньше тело резалось, рука пряталась как далёкая, её матрицы замирали, и она тянулась полосой через весь экран, пока не сменят оружие
    if (inBody) { if (o.name === 'character' && b.any && b.r > 6) { v.setFromMatrixPosition(o.matrixWorld); b.x = v.x; b.y = v.y + 0.9; b.z = v.z; b.r = 3; } return b; }
    if (body && whole) { emit(o, b, level, true); return null; }   // персонаж: ходит вместе со своей группой
    if (!whole || (b.any && b.r > MAX_R)) {
      if (mesh.geometry || (o as any).isSkinnedMesh) { if (level) nextAlways.push(o); }   // узел с геометрией и большими детьми прятать нельзя — пропали бы дети
      for (const [c, q] of kids) emit(c, q, level, (c as any).isSkinnedMesh); return null;
    }
  }
  return b;
}
function* scan(scene: THREE.Scene): Generator<void, void> { next = []; nextAlways = []; for (const c of [...scene.children] as Node[]) { const b: Ball | null = yield* walk(c, false); if (b) emit(c, b, c.name === 'level'); } units = next; always = nextAlways; }

/** Персонаж сам решает, считать ли позу: не виден — не считать, далеко — через кадр */
export const bodyOf = (root: THREE.Object3D) => (root.parent?.userData ?? {}) as { unseen?: boolean; distant?: boolean; /** до камеры, м, с поправкой на прицел: по нему выбирается детальность тела (char/farBody.ts) */ eye?: number };

/** Попадает ли в кадр тень шара: сам шар, сдвинутый вдоль луча до земли (floor — чуть ниже самой низкой земли рядом) */
function shadowSeen(x: number, y: number, z: number, r: number, sun: { x: number; y: number; z: number }, floor: number) {
  const len = Math.min(70, Math.max(0, y + r - floor) / Math.max(0.15, sun.y)), step = Math.max(r * 1.2, len / 14); ball.radius = r + step / 2;
  for (let t = step / 2; t < len + step / 2; t += step) { ball.center.set(x - sun.x * t, y - sun.y * t, z - sun.z * t); if (inView()) return true; }
  return false;
}
/** Шар в кадре и, если камера в комнате, не за её стеной */
const inView = () => fr.intersectsSphere(ball) && throughRoom(ball);
const swept = new THREE.Box3();
/** Коробка (вместе со своей тенью до земли) в кадре и не за стеной комнаты */
function boxSeen(local: THREE.Box3, m: THREE.Matrix4, casts: boolean, sun: { x: number; y: number; z: number }, floor: number) {
  swept.copy(local).applyMatrix4(m);
  if (casts) { const len = Math.min(70, Math.max(0, swept.max.y - floor) / Math.max(0.15, sun.y)), dx = -sun.x * len, dz = -sun.z * len; swept.min.x += Math.min(0, dx); swept.max.x += Math.max(0, dx); swept.min.z += Math.min(0, dz); swept.max.z += Math.max(0, dz); swept.min.y = Math.min(swept.min.y, floor); }
  return fr.intersectsBox(swept) && throughRoomBox(swept);
}
const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), hidden: Node[] = [];
/** Куски уровня рядом с игроком: по ним камера ищет стены, а не по всему миру */
export const nearby: Node[] = [];
export const cullStats = { units: 0, hidden: 0 };
/** Перед кадром: спрятать невидимое. coarse > 1 — грубее к мелочи (отражение в воде). px, pz — игрок (вокруг него тени) */
export function cullBegin(scene: THREE.Scene, camera: THREE.Camera, px: number, pz: number, shade: number, shadows: boolean, sun: { x: number; y: number; z: number }, floor: number, coarse = 1) {
  until = performance.now() + (units.length ? SLICE : SLICE_FIRST);
  if (!job && --rest <= 0) job = scan(scene);
  if (job && job.next().done) { job = null; rest = 60; }
  camera.updateWorldMatrix(true, false); fr.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, pv.copy(camera.matrixWorld).invert()));
  const fog = (scene.fog as THREE.Fog | null)?.far ?? 1e9, all = (camera as THREE.PerspectiveCamera).far ?? 1e9, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  const zoom = Math.tan(((camera as THREE.PerspectiveCamera).fov ?? 70) * Math.PI / 360) / 0.7;   // прицел приближает: в нём и далёкий человек крупный
  hidden.length = 0; nearby.length = 0; lookFrom(camera.position);
  for (const u of units) {
    const o = u.o, e = o.matrixWorld.elements, x = e[0] * u.x + e[4] * u.y + e[8] * u.z + e[12], y = e[1] * u.x + e[5] * u.y + e[9] * u.z + e[13], z = e[2] * u.x + e[6] * u.y + e[10] * u.z + e[14];
    const r = u.r * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])), d = Math.hypot(x - cx, y - cy, z - cz) - r, p = Math.hypot(x - px, z - pz) - r;
    if (u.level && !u.body && p < 9) nearby.push(o);
    let show = d <   // туман — по расстоянию (style/fog.ts), поэтому и прячем по расстоянию: от поворота камеры ничего не появляется и не пропадает
       (u.far || (u.big > 1.5 && y - cy > d * 0.08) ? all : Math.min(fog, all));   // высокое над горизонтом (шпиль «Прогресса») видно силуэтом на небе
    const near = Math.min(d + 8, Math.max(0, p));   // мелочь меряем от игрока: камера за плечом ходит по кругу, и от неё мусор вдали мигал при повороте
    if (show && coarse > 1 && u.body && d > 22) show = false;   // в отражении далёкий человек — пара пикселей
    if (show && !u.far && !u.lamp && u.big < coarse * near * (0.006 + 0.014 * Math.min(1, near / fog) ** 2)) show = false;   // меньше пары пикселей; в тумане — ещё строже
    // вне кадра кусок нужен только ради тени: мелочь даёт её рядом, крупное — во весь радиус
    // вне кадра кусок нужен, только если в кадр падает его тень: ведём шар по лучу солнца до земли. Раньше был порог по размеру (мелочь — 14 м,
    // среднее — 30 м): тень столба за спиной пропадала при повороте, а дома, чья тень в кадр не попадает, рисовались зря
    if (show && !u.lamp) { ball.center.set(x, y, z); ball.radius = r; show = inView() || (shadows && p <= (u.big < 0.3 ? 14 : shade) && shadowSeen(x, y, z, r, sun, floor)); }
    if (show && u.box && !u.lamp && !boxSeen(u.box, o.matrixWorld, o.castShadow, sun, floor)) show = false;
    if (u.body) { o.userData.unseen = !show && p > shade; o.userData.distant = d > 32; o.userData.eye = (d + r) * zoom; }
    if (!show && o.visible) { o.visible = false; hidden.push(o); }
  }
  for (const o of always) {
    const m = o as unknown as THREE.InstancedMesh; if (!m.isInstancedMesh || !o.visible || !o.frustumCulled || o.children.length) continue;
    const b = boxOfCopies(m); if (b && !b.isEmpty() && !boxSeen(b, m.matrixWorld, m.castShadow, sun, floor)) { o.visible = false; hidden.push(o); }
  }
  if (always.length) nearby.push(...always); cullStats.units = units.length; cullStats.hidden = hidden.length;
}
/** После кадра: вернуть всё как было */
export function cullEnd() { for (const o of hidden) o.visible = true; hidden.length = 0; }
(window as any).__cull = cullStats;
