// Машины на экране: кузов на подвеске, колёса, пыль, дым и огонь, звук мотора, трамплины, приборы водителя.
// Физика — packages/shared/src/vehicles.ts (сервер и предсказание в net.ts); модели — carModels.ts. См. docs/systems/vehicles.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { garageShut, fireCarDead, FIRE_CAR, FIRE_CAR_DEAD, CARS, CAR_ENTER, CAR_FIX, PS, RAMPS, carLocal, carSpeed, groundAt, levelAt, roughAt, terrainAt, type CarType } from '@db/shared';
import { carModel } from './carModels';
import { hauling } from './haulView';
import { look, kb } from './input';
import { flagOn, net, type CarView } from './net';
import { useUI } from './store';
import { loopSound, sfx, type Loop, type Sfx } from './sfx';
import { at } from './Soundscape';
import { pbr } from './pbr';
import { textTexture } from './Level';
import { chosen, source } from './target';
import { lamp } from './lights';
import { PAL } from './style/palette';
import { SKY } from './Sky';
import { combatUI } from './combat';

// ——— краска: два цвета, ржавчина пятнами, пыль снизу, копоть от повреждений ———
const PAINT: Record<CarType, { a: string; b: string; split: number; rust: number; metal: number }> = {
  farmer: { a: '#3f8f86', b: '#e6dcc0', split: 1.3, rust: 0.5, metal: 0.25 }, kometa: { a: '#b8322c', b: '#efe3cc', split: -0.63, rust: 0.34, metal: 0.45 }, sand: { a: '#d08a24', b: '#3a3732', split: 5, rust: 0.6, metal: 0.2 }, bus: { a: '#3d7486', b: '#dfcfa8', split: 1.06, rust: 0.82, metal: 0.2 },
};
function paintMat(t: CarType, own: { a?: string; b?: string } = {}) {
  const P = { ...PAINT[t], ...own }, u = { uA: { value: new THREE.Color(P.a) }, uB: { value: new THREE.Color(P.b) }, uSplit: { value: P.split }, uRust: { value: P.rust }, uHurt: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ metalness: P.metal, roughness: 0.34, envMapIntensity: 1.15 }); m.name = 'car-paint'; m.userData.u = u;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCar;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCar = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCar; uniform vec3 uA, uB; uniform float uSplit, uRust, uHurt;
float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
float carRust;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 P = vCar + 20.; float big = n3(P * 2.1) * .55 + n3(P * 5.3) * .3 + n3(P * 17.) * .15, fine = n3(P * 60.);
bool low = vCar.y < abs(uSplit); vec3 base = (uSplit < 0.) ? (low ? uB : uA) : (low ? uA : uB);
base *= .9 + .16 * n3(P * 1.3); base = mix(base, vec3(dot(base, vec3(.33))) * 1.08, .16 * big);
float lim = big + smoothstep(1.0, .3, vCar.y) * .16 + fine * .05 - mix(.78, .5, uRust) + uHurt * .12;
carRust = smoothstep(0., .07, lim); float chip = smoothstep(.02, 0., abs(lim)) * .5;
vec3 rust = mix(vec3(.13, .045, .02), vec3(.34, .15, .06), n3(P * 23.) * .7 + fine * .3);
base = mix(mix(base, vec3(.55, .5, .44), chip), rust, carRust);
float dust = smoothstep(.75, .25, vCar.y) * (.35 + .4 * n3(P * 3.)); base = mix(base, vec3(.5, .39, .26), dust * .6);
base *= 1. - uHurt * .6 * smoothstep(.35, .75, n3(P * 1.7 + 4.)); diffuseColor.rgb = base; carRust = max(carRust, dust * .7);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .92, carRust);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1. - .8 * carRust;');
  };
  return m;
}
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const MAT = {
  chrome: std({ color: '#d9d6cc', metalness: 1, roughness: 0.17, envMapIntensity: 1.3 }), dark: std({ color: '#1b1a18', roughness: 0.8 }), tyre: std({ color: '#171614', roughness: 0.95 }),
  glass: std({ color: '#9fb3ae', metalness: 0.1, roughness: 0.06, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }),
  head: std({ color: '#fff6dc', emissive: '#ffedb8', emissiveIntensity: 0.5, roughness: 0.2 }), tail: std({ color: '#8e1410', emissive: '#ff2a18', emissiveIntensity: 0.25, roughness: 0.3 }),
  seat: std({ color: '#8b5a35', roughness: 0.62 }), rust: std({ color: '#5a3524', metalness: 0.4, roughness: 0.78 }), wood: std({ color: '#8a6a45', roughness: 0.9 }), red: std({ color: '#a82c20', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }), rim: std({ color: '#cfc9bb', metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }),
};

// ——— положение на экране: одно на кадр, его берут и кузов, и сидящие, и камера ———
export interface Pose { x: number; y: number; z: number; yaw: number; speed: number; m: THREE.Matrix4; q: THREE.Quaternion; /** наклон кузова без поворота — для сидящих */ tilt: THREE.Quaternion; dYaw: number; pitch: number; roll: number; bp: number; br: number; by: number; vb: number; spin: number; v0: number; steer: number; fresh: boolean }
export const poses = new Map<number, Pose>();
const eul = new THREE.Euler(0, 0, 0, 'YXZ'), qi = new THREE.Quaternion(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
export function updateCarPoses(dt: number) {
  for (const id of poses.keys()) if (!net.cars.has(id)) poses.delete(id);
  for (const c of net.cars.values()) {
    const s = net.carPose(c), d = CARS[c.type]; let p = poses.get(c.id);
    if (!p) poses.set(c.id, p = { x: 0, y: 0, z: 0, yaw: s.yaw, speed: 0, m: new THREE.Matrix4(), q: new THREE.Quaternion(), tilt: new THREE.Quaternion(), dYaw: 0, pitch: 0, roll: 0, bp: 0, br: 0, by: 0, vb: 0, spin: 0, v0: 0, steer: 0, fresh: true });
    const v = carSpeed(s), sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), b = d.base / 2, k = (r: number) => 1 - Math.exp(-dt * r), h = Math.min(dt, 0.03);
    p.dYaw = p.fresh ? 0 : Math.atan2(Math.sin(s.yaw - p.yaw), Math.cos(s.yaw - p.yaw));
    const slope = s.ground ? Math.atan2(groundAt(s.x - sn * b, s.z - cs * b) - groundAt(s.x + sn * b, s.z + cs * b), d.base) : Math.atan2(s.vy, Math.max(6, Math.abs(v))) * Math.sign(v || 1) * 0.8;
    // крен по склону; в воздухе и на трамплине выравнивается
    const w = d.hw, side = s.ground && s.y < terrainAt(s.x, s.z) + 0.4 ? Math.atan2(terrainAt(s.x + cs * w, s.z - sn * w) - terrainAt(s.x - cs * w, s.z + sn * w), w * 2) : 0; p.roll += (side - p.roll) * k(9);
    p.pitch += (slope - p.pitch) * k(14); const acc = dt > 0 ? THREE.MathUtils.clamp((v - p.v0) / dt, -20, 20) : 0, yr = dt > 0 ? THREE.MathUtils.clamp(p.dYaw / dt, -3, 3) : 0;
    p.bp += (acc * 0.0035 - p.bp) * k(5); p.br += (THREE.MathUtils.clamp(-yr * v * 0.0055, -0.09, 0.09) - p.br) * k(6);
    const bump = s.ground ? (Math.sin(s.x * 2.1 + s.z * 1.3) + Math.sin(s.x * 0.9 - s.z * 2.7)) * Math.min(1, Math.abs(v) / 12) * (0.45 + roughAt(s.x, s.z) * 1.5) : 0;   // на целине трясёт, на асфальте — почти нет
    p.vb += (-p.by * 160 - p.vb * 13 + bump * 3.5) * h; p.by = THREE.MathUtils.clamp(p.by + p.vb * h, -0.12, 0.1);
    p.spin -= v * dt; p.steer += (s.steer - p.steer) * k(14); p.x = s.x; p.y = s.y; p.z = s.z; p.yaw = s.yaw; p.speed = v; p.v0 = v; p.fresh = false;
    p.q.setFromEuler(eul.set(p.pitch, s.yaw, p.roll)).multiply(qi.setFromEuler(eul.set(p.bp, 0, p.br))); p.m.compose(v3.set(s.x, s.y + p.by, s.z), p.q, one); p.tilt.copy(p.q).multiply(qi.setFromEuler(eul.set(0, -s.yaw, 0)));
  }
}
/** Место сидящего в мире; null — пешком */
export interface Ride { car: CarView; i: number; pose: Pose; sit: 'drive' | 'sit' | 'stand'; /** сидит на лавке: поворот относительно машины */ face: number; /** куда посадить таз — относительно места, в осях мира */ hip: THREE.Vector3 }
const hipAt = new THREE.Vector3(), rise = new Map<string, number>();   // лавка в кузове: 0 — сидит, 1 — встал и целится
export function riding(id: string, out: THREE.Vector3, aim = false): Ride | null {
  const seat = net.seatOf(id); if (!seat) return null; const [car, i] = seat, pose = poses.get(car.id); if (!pose) return null; const s = CARS[car.type].seats[i];
  let up = 0; if (s.face !== undefined) { up = rise.get(id) ?? 0; up += ((aim ? 1 : 0) - up) * 0.12; rise.set(id, up); }
  out.set(s.x * (1 - 0.35 * up), s.y, -s.z).applyMatrix4(pose.m); const f = s.hip[1] - s.z; hipAt.set(-Math.sin(pose.yaw) * f, s.hip[0] - s.y, -Math.cos(pose.yaw) * f); return { car, i, pose, hip: hipAt, face: s.face ?? 0, sit: i === 0 ? 'drive' : s.face !== undefined && aim ? 'stand' : 'sit' };
}

// ——— посадка и высадка: подошёл к двери, открыл, сел (в кузов — перелез через борт); на сервере место занято сразу ———
interface Trip { on: boolean; t0: number; from: THREE.Vector3; car: number; i: number; walk: number }
const trips = new Map<string, Trip>(), last = new Map<string, { pos: THREE.Vector3; car: number; i: number }>(), door = new THREE.Vector3(), seatP = new THREE.Vector3();
const ease = (k: number) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }, INTO = 0.75, OUT = 0.6;
export interface Step { facing?: number; clip: 'walk' | 'climb' | 'idle' | null; /** 0 — на земле, 1 — на месте */ k: number }
/** Кадр посадки: правит pos (место в кадре). null — сидит или идёт сам. Вызывать каждый кадр для каждого, кто может ездить */
export function boarding(id: string, car: Ride | null, pos: THREE.Vector3): Step | null {
  const now = performance.now() / 1000, w = last.get(id);
  if (!w) last.set(id, { pos: pos.clone(), car: car?.car.id ?? 0, i: car?.i ?? 0 });
  else {
    const cid = car?.car.id ?? 0;
    if (cid && !w.car && w.pos.distanceTo(pos) < 7) { const p = car!.pose; gate(door, p, CARS[car!.car.type], car!.i); trips.set(id, { on: true, t0: now, from: w.pos.clone(), car: cid, i: car!.i, walk: THREE.MathUtils.clamp(Math.hypot(door.x - w.pos.x, door.z - w.pos.z) / 3, 0.15, 0.9) }); }
    else if (!cid && w.car && Math.abs(poses.get(w.car)?.speed ?? 9) < 4 && w.pos.distanceTo(pos) < 5) trips.set(id, { on: false, t0: now, from: w.pos.clone(), car: w.car, i: w.i, walk: 0 });
    w.car = cid; if (car) w.i = car.i; w.pos.copy(pos);
  }
  const t = trips.get(id); if (!t) return null; const c = net.cars.get(t.car), p = poses.get(t.car), age = now - t.t0; if (!c || !p || (t.on !== !!car)) { trips.delete(id); return null; }
  const d = CARS[c.type], high = d.seats[t.i].face !== undefined; gate(door, p, d, t.i);
  const inward = Math.atan2(p.x - door.x, p.z - door.z);
  if (t.on) {
    if (age < t.walk) { const k = age / t.walk, a = Math.atan2(door.x - t.from.x, door.z - t.from.z); pos.lerpVectors(t.from, door, k); return { facing: k < 0.7 ? a : inward, clip: 'walk', k: 0 }; }
    const u = (age - t.walk) / INTO; if (u >= 1) { trips.delete(id); return null; } seatP.copy(pos); const k = ease(u);
    pos.lerpVectors(door, seatP, high ? ease(u * 1.3 - 0.3) : k); pos.y = door.y + (seatP.y - door.y) * (high ? ease(u * 1.7) : k) + Math.sin(Math.min(1, u) * Math.PI) * (high ? 0.45 : 0.06);
    return u < 0.45 ? { facing: inward, clip: high ? 'climb' : 'walk', k } : { clip: null, k };
  }
  const u = age / OUT; if (u >= 1) { trips.delete(id); return null; } const s = d.seats[t.i]; seatP.set(s.x, s.y, -s.z).applyMatrix4(p.m); const k = ease(u), foot = door.copy(pos);
  pos.lerpVectors(seatP, foot, k); pos.y = seatP.y + (foot.y - seatP.y) * ease(u * 1.2 - 0.1) + Math.sin(u * Math.PI) * (high ? 0.35 : 0.06);
  return { facing: inward + Math.PI, clip: high && u < 0.5 ? 'climb' : 'walk', k: 1 - k };
}
/** Точка у борта, откуда садятся: напротив места */
function gate(out: THREE.Vector3, p: Pose, d: (typeof CARS)[CarType], i: number) { const s = d.seats[i], side = s.x > 0 ? 1 : -1; out.set(side * (d.hw + 0.5), 0, -s.z + (s.face === undefined ? 0.05 : 0)).applyMatrix4(p.m); out.y = p.y; }
/** Насколько открыта дверь кабины (0–1): side −1 левая, 1 правая */
function doorAt(car: number, side: number): number {
  let v = 0; const now = performance.now() / 1000;
  for (const t of trips.values()) {
    const c = net.cars.get(t.car); if (t.car !== car || !c) continue; const s = CARS[c.type].seats[t.i]; if (s.open || (s.x > 0 ? 1 : -1) !== side) continue; const a = now - t.t0;
    v = Math.max(v, t.on ? Math.min(ease((a - t.walk + 0.3) / 0.25), 1 - ease((a - t.walk - INTO * 0.75) / 0.25)) : Math.min(ease(a / 0.15 + 0.5), 1 - ease((a - OUT + 0.15) / 0.2)));
  }
  return v;
}
/** Двери: лист на петлях и тёмный проём под ним — видны, только пока открыты. [x борта, от, до (z), низ, верх] */
const DOORS: Partial<Record<CarType, [number, number, number, number, number]>> = { farmer: [0.905, -0.72, 0.42, 0.48, 1.12], kometa: [0.955, -0.84, 0.2, 0.34, 0.93] };

/** Пожарный пикап до ремонта: рядом виден, но не заводится */
export const carDead = (id: number) => fireCarDead(id, flagOn);
/** Ближайшая машина: в неё можно сесть, а если она не на ходу (carDead) — подсказка скажет почему */
export const nearCar = () => chosen<CarView>('car');
source('car', () => { const c = levelAt(net.me.x) === 4 ? closestCar() : null; return c ? [{ x: c.view.x, z: c.view.z, d: carGap, v: c }] : []; });
let carGap = 0;
function closestCar(): CarView | null {
  if (net.vitals.state !== PS.Ok || net.vitals.carrying && !hauling() || net.seatOf(net.id)) return null; let best: CarView | null = null, bd = CAR_ENTER, bad = true;
  for (const c of net.cars.values()) {
    if (c.view.fire || !c.view.seats.includes(0) && !hauling() || garageShut(c.view, net.me)) continue; const d = CARS[c.type], [a, b] = carLocal(c.view, net.me.x, net.me.z), g = Math.hypot(Math.max(0, Math.abs(a) - d.hw), Math.max(0, Math.abs(b) - d.hl));
    const no = carDead(c.id); if (g < CAR_ENTER && (g < bd ? !no || bad : bad && !no)) { bd = carGap = g; best = c; bad = no; }   // машина на ходу важнее сломанной
  }
  return best;
}

// ——— пыль, дым, огонь: один буфер точек ———
const MAXP = 420;
const P = { pos: new Float32Array(MAXP * 3), col: new Float32Array(MAXP * 4), size: new Float32Array(MAXP), vel: new Float32Array(MAXP * 3), life: new Float32Array(MAXP), max: new Float32Array(MAXP), grow: new Float32Array(MAXP), a0: new Float32Array(MAXP), n: 0 };
export function puff(x: number, y: number, z: number, c: [number, number, number], a: number, size: number, grow: number, life: number, vx = 0, vy = 0.4, vz = 0) {
  const i = P.n++ % MAXP, r = () => Math.random() - 0.5;
  P.pos.set([x + r() * 0.2, y + r() * 0.1, z + r() * 0.2], i * 3); P.vel.set([vx + r() * 0.8, vy + r() * 0.3, vz + r() * 0.8], i * 3); P.col.set([...c, a], i * 4);
  P.a0[i] = a; P.size[i] = size; P.grow[i] = grow; P.life[i] = P.max[i] = life;
}
const PUFF_V = `attribute vec4 aCol; attribute float aSize; uniform float uH; varying vec4 vC; varying float vS;
void main() { vC = aCol; vS = fract(position.x * 7.1 + aSize); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = aCol.a < .002 ? 0. : min(700., aSize * uH * projectionMatrix[1][1] / max(.3, -p.z)); }`;
const PUFF_F = `varying vec4 vC; varying float vS;
void main() { vec2 q = gl_PointCoord - .5; float a = atan(q.y, q.x) + vS * 6.28, r = length(q) * (1. + .16 * sin(a * 3.) + .1 * sin(a * 5. + 1.)), d = smoothstep(.5, .05, r); if (d < .01) discard; gl_FragColor = vec4(vC.rgb * (.85 + .3 * (.5 - gl_PointCoord.y)), vC.a * d);
#include <colorspace_fragment>
}`;
function Puffs() {
  const { size } = useThree();
  const pts = useMemo(() => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P.pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(P.col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(P.size, 1));
    const p = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 800 } }, vertexShader: PUFF_V, fragmentShader: PUFF_F })); p.frustumCulled = false; return p;
  }, []);
  useFrame((_, dt) => {
    (pts.material as THREE.ShaderMaterial).uniforms.uH.value = size.height * 0.5; let any = false;
    for (let i = 0; i < MAXP; i++) {
      if (P.life[i] <= 0) { if (P.col[i * 4 + 3]) { P.col[i * 4 + 3] = 0; any = true; } continue; }
      any = true; P.life[i] -= dt; const k = Math.max(0, P.life[i] / P.max[i]), f = Math.exp(-dt * 1.8);
      for (let j = 0; j < 3; j++) { P.pos[i * 3 + j] += P.vel[i * 3 + j] * dt; if (j !== 1) P.vel[i * 3 + j] *= f; }
      P.size[i] = Math.max(0.01, P.size[i] + P.grow[i] * dt); P.col[i * 4 + 3] = P.a0[i] * k * Math.min(1, (1 - k) * 8 + 0.2);
    }
    if (any) for (const a of ['position', 'aCol', 'aSize']) pts.geometry.attributes[a].needsUpdate = true;
  });
  return <primitive object={pts} />;
}
const DUST: [number, number, number] = [0.6, 0.45, 0.28];

/** Мягкая радиально-овальная тень под машиной: плавно сходит в ноль задолго до краёв прямоугольника */
let carShadowTex: THREE.CanvasTexture | null = null;
function getCarShadowTex() {
  if (carShadowTex) return carShadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 8, 128, 128, 110);
  r.addColorStop(0, 'rgba(0,0,0,0.32)');
  r.addColorStop(0.38, 'rgba(0,0,0,0.22)');
  r.addColorStop(0.68, 'rgba(0,0,0,0.07)');
  r.addColorStop(0.88, 'rgba(0,0,0,0)');
  r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  carShadowTex = new THREE.CanvasTexture(c);
  return carShadowTex;
}

/** Табличка маршрута над лобовым стеклом автобуса */
function Route() { const m = useMemo(() => new THREE.MeshBasicMaterial({ map: textTexture(['7  СОЛНЕЧНЫЕ ХОЛМЫ'], 1024, 150, { font: '700 100px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#e8d9a8', bg: '#1c1b18' }), color: '#cfc6ae' }), []); return <mesh position={[0, 2.37, -3.675]} rotation-y={Math.PI} material={m}><planeGeometry args={[1.62, 0.24]} /></mesh>; }
const GEARS: Record<CarType, number> = { farmer: 3, kometa: 4, sand: 4, bus: 4 };
/** Пожарный пикап до ремонта (М03): вместо этого колеса — тормозной барабан на стопке кирпичей. Только вид, физика прежняя */
const LAME = 0, BRICK = { w: 0.25, h: 0.065, d: 0.12 };
function Bricks({ top, inward }: { top: number; inward: number }) {
  const mat = useMemo(() => pbr('large_red_bricks', 1.8, { proj: true }), []), r = 0.13, rows = Math.max(1, Math.round((top - r + 0.06) / BRICK.h)), y0 = top - r - rows * BRICK.h;
  return <><mesh material={MAT.dark} position={[inward * 0.06, top, 0]} rotation-z={Math.PI / 2} castShadow><cylinderGeometry args={[r, r, 0.12, 20]} /></mesh>
    <mesh material={MAT.rim} position={[-inward * 0.03, top, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[0.05, 0.06, 0.08, 14]} /></mesh>
    {Array.from({ length: rows * 2 }, (_, i) => { const row = i >> 1, s = i % 2 ? 1 : -1, turn = row % 2, j = Math.sin(i * 7.3) * 0.06; return <mesh key={i} material={mat} castShadow receiveShadow rotation-y={(turn ? Math.PI / 2 : 0) + j} position={[inward * 0.06 + (turn ? s * 0.066 : 0), y0 + (row + 0.5) * BRICK.h, turn ? 0 : s * 0.066]}><boxGeometry args={[BRICK.w, BRICK.h - 0.004, BRICK.d]} /></mesh>; })}</>;
}
function Car({ id, type }: { id: number; type: CarType }) {
  const M = useMemo(() => carModel(type), [type]), paint = useMemo(() => paintMat(type), [type]), head = useMemo(() => MAT.head.clone(), []), tail = useMemo(() => MAT.tail.clone(), []);
  const shadowMat = useMemo(() => new THREE.MeshBasicMaterial({ map: getCarShadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), []);
  const prop = useRef<THREE.Group>(null), root = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), helm = useRef<THREE.Group>(null!), wh = useRef<(THREE.Group | null)[]>([]), doors = useRef<(THREE.Group | null)[]>([]), holes = useRef<(THREE.Mesh | null)[]>([]), acc = useRef(0), rpm = useRef(0), snd = useRef<Record<string, Loop | null>>({});
  useEffect(() => () => { for (const l of Object.values(snd.current)) l?.stop(); snd.current = {}; shadowMat.dispose(); }, [shadowMat]);
  useFrame((_, dt) => {
    const c = net.cars.get(id), p = poses.get(id); if (!c || !p) return; const f = net.drive?.id === id ? { ...c.frames[c.frames.length - 1], ...net.drive.s } : c.view, d = CARS[type];
    root.current.position.set(p.x, p.y, p.z); root.current.rotation.set(p.pitch, p.yaw, p.roll, 'YXZ'); body.current.position.y = p.by; body.current.rotation.set(p.bp, 0, p.br); helm.current.rotation.z = -p.steer * 2.2;
    shadowMat.opacity = Math.max(0, 1 - Math.max(0, p.y - groundAt(p.x, p.z)) * 0.45);
    const close = Math.hypot(p.x - net.me.x, p.z - net.me.z) < 45;
    const lame = id === FIRE_CAR && carDead(id); if (prop.current) prop.current.visible = lame;
    M.wheels.forEach((w, i) => { const g = wh.current[i]; if (!g) return; g.visible = !(lame && i === LAME);
      // колесо стоит на земле под собой, а не на плоскости машины; в воздухе провисает
      if (close) { v3.set(w.x, 0, -w.f).applyEuler(root.current.rotation).add(root.current.position); g.position.y = THREE.MathUtils.damp(g.position.y, w.y + (f.ground ? THREE.MathUtils.clamp(groundAt(v3.x, v3.z) - v3.y, -0.14, 0.14) : -0.1), 18, dt); } g.rotation.y = w.steer ? -p.steer * d.turn * 0.95 : 0; g.children[0].rotation.x = p.spin / w.r; });
    [-1, 1].forEach((s, i) => { const g = doors.current[i], h = holes.current[i]; if (!g || !h) return; const v = doorAt(id, s); g.visible = h.visible = v > 0.01; g.rotation.y = s * v * 1.1; });
    if (id === FIRE_CAR) {   // пожарный: до ремонта выгоревший и ржавый, после — красный; «Корона» его не перекрашивает
      const dead = carDead(id); if (paint.userData.dead !== dead) { paint.userData.dead = dead; paint.userData.u.uA.value.set(dead ? PAL.coral : PAL.danger); paint.userData.u.uB.value.set(PAL.cream); paint.userData.u.uRust.value = dead ? 0.95 : 0.3; }
    } else if (type === 'farmer') { const crown = flagOn('car_paint_crown'); if (paint.userData.crown !== crown) { paint.userData.crown = crown; paint.userData.u.uA.value.set(crown ? PAL.navy : PAINT.farmer.a); paint.userData.u.uB.value.set(crown ? PAL.mustard : PAINT.farmer.b); } }   // краска «Корона» за гонку Короля (М07)
    const on = !!f.seats[0], hurt = 1 - f.hp; paint.userData.u.uHurt.value = f.fire ? 1 : Math.max(0, hurt - 0.15); head.emissiveIntensity = on ? 3 : 0.15; tail.emissiveIntensity = on ? f.brake || f.hand ? 3.5 : 0.9 : 0.2;
    // пыль из-под колёс, выхлоп, дым повреждений, огонь форсажа и пожар
    const v = Math.abs(p.speed), slip = Math.abs(f.vx * Math.cos(p.yaw) - f.vz * Math.sin(p.yaw)), near = Math.hypot(p.x - net.me.x, p.z - net.me.z) < 90, rough = roughAt(p.x, p.z);
    acc.current += dt;
    if (near && acc.current > 0.045) {
      acc.current = 0; const L = (x: number, y: number, z: number) => v3.set(x, y, z).applyMatrix4(p.m);
      if (f.ground && (v > 5 || (f.gas && on))) for (const w of M.wheels) { if (w.steer || Math.random() > (0.25 + v / 24) * (0.25 + 0.75 * rough) + slip / 5) continue; L(w.x, 0.12, -w.f + 0.2); puff(v3.x, v3.y, v3.z, rough > 0.4 ? DUST : slip > 2.5 ? [0.62, 0.6, 0.57] : DUST, Math.min(0.42, 0.1 + v * 0.008 + slip * 0.05) * (0.25 + 0.75 * Math.max(rough, Math.min(1, slip / 5))), 0.5, 1.6 + v * 0.05, 1.3 + Math.random(), f.vx * 0.25, 0.5, f.vz * 0.25); }
      if (on && v < 6 && Math.random() < 0.35) for (const [x, y, z] of M.exhaust) { L(x, y, -z); puff(v3.x, v3.y, v3.z, [0.3, 0.3, 0.31], 0.14, 0.12, 0.5, 0.9, f.vx * 0.5, 0.3, f.vz * 0.5); }
      if (f.boost) for (const [x, y, z] of M.exhaust) for (let k = 0; k < 3; k++) { L(x, y, -z + k * 0.16); puff(v3.x, v3.y, v3.z, type === 'kometa' ? [0.35, 0.8, 1.6] : [1.8, 0.8, 0.2], 0.85, 0.3 - k * 0.05, -0.5, 0.14, f.vx * 0.9, 0, f.vz * 0.9); }
      if (hurt > 0.55 || f.fire) { L(M.engine[0], M.engine[1], -M.engine[2]); puff(v3.x, v3.y, v3.z, f.fire ? [0.05, 0.045, 0.04] : [0.2, 0.19, 0.18], f.fire ? 0.6 : 0.3, 0.4, 1.4, 1.7, f.vx * 0.6, 1.8, f.vz * 0.6); }
      if (f.fire) for (let k = 0; k < 3; k++) { L(M.engine[0] + (Math.random() - 0.5) * 0.9, M.engine[1], -M.engine[2] + (Math.random() - 0.5)); puff(v3.x, v3.y, v3.z, [2, 0.7 + Math.random() * 0.5, 0.12], 0.8, 0.55, -0.5, 0.5, 0, 2.2, 0); }
    }
    // мотор: обороты растут внутри передачи и падают на следующей
    const g = v / d.vmax * GEARS[type], want = on ? 0.62 + (v < 0.5 ? (f.gas ? 0.5 : 0) : (g - Math.floor(Math.min(g, GEARS[type] - 1))) * 0.75 + 0.18) + (f.boost ? 0.3 : 0) : 0; rpm.current += (want - rpm.current) * (1 - Math.exp(-dt * (on ? 7 : 2.5)));
    const dx = p.x - net.me.x, dz = p.z - net.me.z, dist = Math.hypot(dx, dz), inside = net.seatOf(net.id)?.[0].id === id, vol = inside ? 1 : 1 / (1 + dist / 7), pan = dist > 1.5 ? (dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / dist * 0.8 : 0, S = snd.current;
    const loop = (n: Sfx, a: number, r = 1) => { if (a < 0.012 || dist > 90) { if (S[n]) { S[n]!.stop(); S[n] = null; } return; } S[n] ??= loopSound(n); S[n]?.set(a * vol, r, pan, inside ? 20000 : Math.max(700, 9000 - dist * 160)); };
    loop(`car_${type === 'bus' ? 'farmer' : type}`, rpm.current > 0.15 ? (f.gas ? 0.5 : 0.3) * Math.min(1, rpm.current * 1.4) : 0, Math.max(0.35, rpm.current) * (type === 'bus' ? 0.72 : 1)); if (type === 'kometa') loop('car_hum', rpm.current * 0.16, 0.6 + rpm.current * 0.6);
    loop('car_gravel', f.ground ? Math.min(0.3, v * 0.014) * (0.3 + 0.7 * rough) : 0, 0.75 + v * 0.015); loop('car_skid', f.ground ? Math.min(0.4, Math.max(0, slip - 2.5) * 0.12 * (1 - rough)) : 0, 0.9 + slip * 0.02);
  });
  const big = M.wheels[2], D = DOORS[type], dim = CARS[type];
  const leaf = useMemo(() => { if (!D) return null; const [x, a, b, y0, y1] = D, box = (s: number, w: number, off: number, pad: number) => new THREE.BoxGeometry(w, y1 - y0 - pad, b - a - pad).translate(s * (x + off), (y0 + y1) / 2, (a + b) / 2); return [-1, 1].map(s => ({ s, skin: box(s, 0.03, 0.012, 0), trim: box(s, 0.03, -0.018, 0.08), hole: box(s, 0.012, 0.002, 0.03) })); }, [D]);
  return (
    <group ref={root} name={`car-${type}`}>
      <mesh position={[0, 0.04, 0]} rotation-x={-Math.PI / 2} material={shadowMat} renderOrder={1} raycast={() => {}}><planeGeometry args={[dim.hw * 2.8, dim.hl * 2.6]} /></mesh>
      <group ref={body}>
        {[...M.parts].map(([k, g]) => <mesh key={k} geometry={g} material={k === 'paint' ? paint : k === 'head' ? head : k === 'tail' ? tail : MAT[k]} castShadow={k === 'paint'} receiveShadow={k !== 'glass'} renderOrder={k === 'glass' ? 2 : 0} />)}
        {leaf && D && leaf.map(({ s, skin, trim, hole }, i) => <group key={s}>
          <mesh ref={m => { holes.current[i] = m; }} geometry={hole} material={MAT.dark} visible={false} />
          <group ref={g => { doors.current[i] = g; }} position={[s * D[0], 0, D[1]]} visible={false}><group position={[-s * D[0], 0, -D[1]]}><mesh geometry={skin} material={paint} /><mesh geometry={trim} material={MAT.seat} />
            <mesh material={MAT.chrome} position={[s * (D[0] + 0.035), D[4] - 0.14, D[2] - 0.12]}><boxGeometry args={[0.03, 0.03, 0.15]} /></mesh></group></group></group>)}
        {type === 'bus' && <Route />}
        <group position={[M.helm[0], M.helm[1], -M.helm[2]]} rotation-x={-M.helm[3]}>
          <group ref={helm}><mesh material={MAT.dark}><torusGeometry args={[0.17, 0.014, 8, 28]} /></mesh>{[0, 1, 2].map(i => <mesh key={i} material={MAT.chrome} rotation-z={i * 2.094 + 0.52}><boxGeometry args={[0.32, 0.014, 0.01]} /></mesh>)}</group>
          <mesh material={MAT.dark} position={[0, 0, -0.16]} rotation-x={Math.PI / 2}><cylinderGeometry args={[0.02, 0.025, 0.32, 10]} /></mesh>
        </group>
      </group>
      {id === FIRE_CAR && <group ref={prop} position={[M.wheels[LAME].x, 0, -M.wheels[LAME].f]}><Bricks top={M.wheels[LAME].y} inward={-Math.sign(M.wheels[LAME].x)} /></group>}
      {M.wheels.map((w, i) => (
        <group key={i} ref={g => { wh.current[i] = g; }} position={[w.x, w.y, -w.f]}><group>
          <group rotation-y={w.x < 0 ? Math.PI : 0} scale={[w.w / big.w, w.r / big.r, w.r / big.r]}><mesh geometry={M.wheel.tyre} material={MAT.tyre} castShadow /><mesh geometry={M.wheel.metal} material={type === 'sand' ? MAT.red : MAT.rim} /></group>
        </group></group>))}
    </group>
  );
}

/** Только кузов и колёса, без водителя и физики: машины, которыми управляет сюжет (фургон Свидетелей). spin — пройдено метров */
export function CarShell({ type, a, b, spin }: { type: CarType; a?: string; b?: string; spin: { current: number } }) {
  const M = useMemo(() => carModel(type), [type]), paint = useMemo(() => paintMat(type, { ...(a ? { a } : {}), ...(b ? { b } : {}) }), [type, a, b]), wh = useRef<(THREE.Group | null)[]>([]), big = M.wheels[2];
  useFrame(() => M.wheels.forEach((w, i) => { const g = wh.current[i]; if (g) g.rotation.x = -spin.current / w.r; }));
  return <>
    {[...M.parts].map(([k, g]) => <mesh key={k} geometry={g} material={k === 'paint' ? paint : MAT[k]} receiveShadow={k !== 'glass'} castShadow={k === 'paint'} renderOrder={k === 'glass' ? 2 : 0} />)}
    {M.wheels.map((w, i) => <group key={i} position={[w.x, w.y, -w.f]} ref={g => { wh.current[i] = g; }}><group rotation-y={w.x < 0 ? Math.PI : 0} scale={[w.w / big.w, w.r / big.r, w.r / big.r]}><mesh geometry={M.wheel.tyre} material={MAT.tyre} castShadow /><mesh geometry={M.wheel.metal} material={MAT.rim} /></group></group>)}
  </>;
}

/** Земляные трамплины с дощатым настилом */
function Ramps() {
  const list = useMemo(() => RAMPS.map(r => {
    const w = r.w / 2, l = r.l / 2, e = 0.7, g = new THREE.BufferGeometry(), V: number[] = [], U: number[] = [];
    const q = (a: number[], b: number[], c: number[], d: number[]) => { for (const p of [a, b, c, a, c, d]) { V.push(...p); U.push(p[0] + p[2] * 0.3, p[1] + p[2]); } };
    const A = [-w, 0, l], B = [w, 0, l], C = [w, r.h, -l], D = [-w, r.h, -l], c = [w + e, 0, -l - e * 0.4], d = [-w - e, 0, -l - e * 0.4]; q(A, B, C, D); q(B, [w + 0.02, 0, l], c, C); q([-w - 0.02, 0, l], A, D, d); q(C, c, d, D);
    g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('uv1', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals();
    return { r, g, a: Math.atan2(r.h, r.l), len: Math.hypot(r.h, r.l) };
  }), []);
  return <>{list.map(({ r, g, a, len }, i) => (
    <group key={i} position={[r.x, 0, r.z]} rotation-y={r.yaw}>
      <mesh geometry={g} material={pbr('dry_ground_rocks', 3)} castShadow receiveShadow />
      <group position-y={r.h / 2} rotation-x={a}>{Array.from({ length: 9 }, (_, k) => <mesh key={k} material={pbr('weathered_planks', 2)} position={[-r.w / 2 + 0.35 + k * (r.w - 0.7) / 8, 0.03, (k % 3) * 0.08]} rotation-y={Math.sin(k * 7 + i) * 0.015} castShadow receiveShadow><boxGeometry args={[(r.w - 0.7) / 8 - 0.03, 0.05, len - 0.3]} /></mesh>)}</group>
    </group>))}</>;
}

/** Фары: одна лампа на ближайшую машину с водителем (своя — первой). Одна и всегда на сцене: число ламп меняться не должно (lights.tsx) */
function Headlight() {
  const l = useMemo(() => { const l = lamp(PAL.lampWarm, 0, 26, 1.3); l.name = 'headlight'; return l; }, []);
  useFrame(() => {
    l.intensity = 0; if (levelAt(net.me.x) !== 4 || SKY.night < 0.05) return; const own = net.seatOf(net.id ?? '')?.[0].id; let best: Pose | undefined, bd = 60, len = 0;
    for (const c of net.cars.values()) { const p = poses.get(c.id); if (!p || !c.view.seats[0]) continue; const d = c.id === own ? -1 : Math.hypot(p.x - net.me.x, p.z - net.me.z); if (d < bd) { bd = d; best = p; len = CARS[c.type].hl; } }
    if (!best) return; l.position.set(0, 1.7, -len - 5.5).applyMatrix4(best.m); l.position.y = Math.max(l.position.y, groundAt(l.position.x, l.position.z) + 1.5); l.intensity = 80 * SKY.night;
  });
  return <primitive object={l} />;
}
export function Cars() {
  const [list, set] = useState<{ id: number; type: CarType }[]>([]);
  useFrame(() => { if (list.length !== net.cars.size || list.some(c => !net.cars.has(c.id))) set([...net.cars.values()].map(c => ({ id: c.id, type: c.type }))); });
  useEffect(() => net.onFx(f => {
    if (f.k !== 'car') return; const c = net.cars.get(f.id); if (!c) return; const { x, z } = c.view, mine = net.seatOf(net.id)?.[0].id === f.id, v = f.v ?? 0, s = (n: Sfx, vol = 1) => mine ? sfx(n, 0, 0, vol) : at(n, x, z, vol);
    if (f.what === 'in') s('doorSlam', 0.6);
    if (f.what === 'out') s('close', 0.9);
    if (f.what === 'horn' && c.id === FIRE_CAR) s('siren', 0.5);   // пожарная сирена
    else if (f.what === 'horn') s(`horn_${c.type === 'bus' ? 'farmer' : c.type}`, 0.75);
    if (f.what === 'fix') { s('metalHit', 0.8); setTimeout(() => s('clank', 0.5), 250); }
    if (f.what === 'crash') { s('metalHit', Math.min(1.3, 0.4 + v / 14)); s('clank', Math.min(1.2, v / 14)); }
    if (f.what === 'land') s('clank', 0.5);
    if (f.what === 'ram') { s('kickHit', 1.2); s('metalHit', 0.6); }
    if (f.what === 'fire') s('steam');
    if (mine) combatUI.shake = Math.max(combatUI.shake, f.what === 'crash' ? Math.min(0.6, v / 30) : f.what === 'land' ? Math.min(0.3, v / 35) : f.what === 'ram' ? 0.15 : 0);
    if (f.what === 'crash' || f.what === 'land') { const p = poses.get(f.id); if (p) p.vb -= Math.min(2, v * 0.14); for (let i = 0; i < 6; i++) puff(x, 0.2, z, DUST, 0.35, 0.8, 2.4, 1.2, (Math.random() - 0.5) * 5, 0.6, (Math.random() - 0.5) * 5); }
  }), []);
  return <>{list.map(c => <Car key={c.id} {...c} />)}<Headlight /><Ramps /><Puffs /></>;
}

/** Приборы: скорость, прочность, форсаж, клавиши; рядом с машиной — подсказка «сесть» */
let satAt = 0;
export function CarHud() {
  const seat = net.seatOf(net.id ?? ''); if (net.panel || net.dlg.node || useUI.getState().pip) return null;
  if (!seat) { const c = levelAt(net.me.x) === 4 ? nearCar() : null; satAt = performance.now(); return c ? <div className="prompt carprompt"><kbd>{kb('KeyE')}</kbd> {carDead(c.id) ? FIRE_CAR_DEAD : hauling() ? <>погрузить {hauling()!.acc}: {CARS[c.type].name}</> : <>{c.view.seats[0] ? 'сесть пассажиром' : 'за руль'}: {CARS[c.type].name}</>}</div> : null; }
  const [c, i] = seat, d = CARS[c.type], f = c.frames[c.frames.length - 1], v = Math.round(Math.abs(poses.get(c.id)?.speed ?? 0) * 3.6), nitro = net.drive?.s.nitro ?? f.nitro, steel = net.inv.items[CAR_FIX.item] ?? 0;
  const bar = (k: number, n = 14) => <span className="segs">{Array.from({ length: n }, (_, j) => <i key={j} className={j < Math.round(k * n) ? 'on' : ''} />)}</span>;
  return (
    <><div className={`carhud${f.hp < 0.35 ? ' bad' : ''}${i === 0 ? ' drv' : ''}`}>
      <b>{v}</b><u>км/ч</u><em>{d.name} · {d.seats[i].name}</em>
      <label>КОРПУС {bar(f.hp)}</label>{i === 0 && <label>ФОРСАЖ {bar(nitro)}</label>}
      {f.fire && <strong>ГОРИМ! [{kb('KeyE')}] — НАРУЖУ</strong>}</div>
      {!f.fire && performance.now() - satAt < 9000 && <div className="carkeys">{i === 0
        ? <><kbd>{kb('KeyW')}</kbd><kbd>{kb('KeyS')}</kbd> газ, тормоз <kbd>{kb('Space')}</kbd> ручник <kbd>{kb('ShiftLeft')}</kbd> форсаж <kbd>{kb('KeyH')}</kbd> {c.id === FIRE_CAR ? 'сирена' : 'гудок'} <kbd>{kb('KeyR')}</kbd> {f.hp < 0.99 ? `ремонт (сталь ${steel}/${CAR_FIX.n}), держать — застряли` : 'держать, если застряли'}</>
        : <><kbd>ПКМ</kbd> целиться</>} <kbd>{kb('KeyF')}</kbd> пересесть <kbd>{kb('KeyE')}</kbd> выйти</div>}
    </>
  );
}
