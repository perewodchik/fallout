// Камера в разговоре: плавно (0,35 с) встаёт сбоку от говорящих, лица обоих в верхней половине кадра — снизу окно диалога.
// Только у того, кто говорит; напарник свободен. Место ищет сама: два бока, потом из-за плеча; нигде не влезла — вид не меняется.
// Обычная камера и взгляд (look) живут как жили, поэтому выход возвращает прежний угол. Выключается в настройках.
import * as THREE from 'three';
import { WORLD, dwellerFoot, dwellerPosAt, levelAt, terrainAt } from '@db/shared';
import { net } from './net';
import { look } from './input';
import { prefs } from './settings';
import { talkTo } from './Talk';
import { nearHeaders, sweepBoxes } from './cameraCollide';

const FAR = 4.5, FOV = 42, TIME = 0.35;
const N = new THREE.Vector3(), P = new THREE.Vector3(), mid = new THREE.Vector3(), ax = new THREE.Vector3(), sd = new THREE.Vector3(), d = new THREE.Vector3(), eye = new THREE.Vector3(), to = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 70 }, shot = { p: new THREE.Vector3(), q: new THREE.Quaternion(), key: '', ok: false };
let k = 0, on = false, hurtAt = -1e9, yaw = 0, pitch = 0;
net.onFx(f => { if (f.k === 'hurt' && f.id === net.id) hurtAt = performance.now(); });
/** Голова собеседника, если он рядом телом (а не по рации) и камеру не выключили; иначе null. Герой поворачивается к нему */
export function talkFace(x: number, z: number): THREE.Vector3 | null {
  if (!prefs.talkCam || !net.dlg.node || net.dlg.speaker !== net.id || net.panel || performance.now() - hurtAt < 4000) return null;
  const n = talkTo(); if (!n) return null; const w = dwellerPosAt(n, net.worldTimeNow()), far = Math.hypot(w.x - x, w.z - z); if (far > FAR || far < 0.5) return null;
  return N.set(w.x, dwellerFoot(n, w.x, w.z) + 1.55, w.z);
}
/** Ещё не вернулась: до этого вид от первого лица не включать */
export const talkHeld = () => on || k > 0.35;
type Near = { boxes: Parameters<typeof sweepBoxes>[3]; mesh: THREE.Object3D[] };
const ray = new THREE.Raycaster();
/** Сколько места от точки a в сторону dir: коробки мира и видимые сетки */
function room(a: THREE.Vector3, dir: THREE.Vector3, far: number, near: Near, cam: THREE.Camera) {
  let t = sweepBoxes(a, dir, far, near.boxes, 0.2);
  ray.set(a, dir); ray.near = 0; ray.far = t + 0.2; ray.camera = cam; const h = ray.intersectObjects(near.mesh, true).find(h => !((h.object as THREE.Mesh).material as THREE.Material)?.transparent); if (h) t = Math.min(t, h.distance - 0.2);
  return t;
}
function plan(near: Near, cam: THREE.Camera): boolean {
  mid.addVectors(P, N).multiplyScalar(0.5); ax.subVectors(N, P).setY(0); const far = ax.length(); ax.normalize(); sd.set(-ax.z, 0, ax.x);
  if (sd.x * (cam.position.x - mid.x) + sd.z * (cam.position.z - mid.z) < 0) sd.negate();   // с той стороны, где камера уже стоит
  const D = far * 0.85 + 0.95;
  for (const s of [1, -1]) {
    d.copy(sd).multiplyScalar(s * 0.9).addScaledVector(ax, -0.42); d.y = 0.06; d.normalize(); const t = room(mid, d, D, near, cam); if (t < D * 0.82) continue;
    eye.copy(mid).addScaledVector(d, t); to.copy(mid); to.y -= 0.24 * t; return true;
  }
  for (const s of [1, -1]) {   // тесно: из-за плеча героя — лицо собеседника и затылок
    d.copy(ax).multiplyScalar(-0.9).addScaledVector(sd, s * 0.62); d.y = 0.14; d.normalize(); const t = room(P, d, 1.15, near, cam); if (t < 0.8) continue;
    eye.copy(P).addScaledVector(d, t); to.copy(N).lerp(P, 0.25); to.y -= 0.3; return true;
  }
  return false;
}
/** Поверх готовой камеры кадра. x, y, z — ноги героя */
export function talkCamera(cam: THREE.PerspectiveCamera, dt: number, face: THREE.Vector3 | null, x: number, y: number, z: number, h: number, near: () => Near) {
  if (face) {
    P.set(x, y + 1.58 * h, z); const key = `${Math.round(face.x * 2)},${Math.round(face.z * 2)},${Math.round(x * 2)},${Math.round(z * 2)}`;
    if (key !== shot.key) {
      shot.key = key; shot.ok = plan(near(), cam);
      if (shot.ok) { if (levelAt(eye.x) === 4) eye.y = Math.max(eye.y, terrainAt(eye.x, eye.z) + 0.4); shot.p.copy(eye); shot.q.setFromRotationMatrix(m4.lookAt(eye, to, UP)); }
    }
  }
  const want = !!face && shot.ok;
  if (want && !on) { on = true; from.p.copy(last.p); from.q.copy(last.q); from.fov = last.fov; yaw = look.yaw; pitch = look.pitch; }
  if (!want && on) { on = false; shot.key = ''; look.yaw = yaw; look.pitch = pitch; }
  k = want ? Math.min(1, k + dt / TIME) : Math.max(0, k - dt / TIME); if (!face) shot.key = '';
  if (k > 0) {
    const e = k * k * (3 - 2 * k), bp = on ? from.p : cam.position, bq = on ? from.q : cam.quaternion, bf = on ? from.fov : cam.fov;
    d.copy(bp).lerp(shot.p, e); q.copy(bq).slerp(shot.q, e); cam.position.copy(d); cam.quaternion.copy(q); const f = bf + (FOV - bf) * e; if (Math.abs(cam.fov - f) > 0.05) { cam.fov = f; cam.updateProjectionMatrix(); }
  }
  last.p.copy(cam.position); last.q.copy(cam.quaternion); last.fov = cam.fov;
}
const last = { p: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 70 };
export const talkBoxes = (x: number, y: number, z: number, nearBoxes: (b: typeof WORLD.boxes, x: number, z: number) => typeof WORLD.boxes) => [...nearBoxes(WORLD.boxes, x, z), ...nearHeaders(x, z, 8)];
