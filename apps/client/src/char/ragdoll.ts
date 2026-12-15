// Рэгдолл: тело падает по физике, а не по заготовленному клипу. Полтора десятка точек (суставы) со связями жёсткой длины (Верле),
// столкновения с полом и ящиками мира; кости скелета поворачиваются вслед за точками. Только картинка: где лежит враг, знает сервер.
import * as THREE from 'three';
import { WORLD, terrainAt, type Box } from '@db/shared';

const V = THREE.Vector3, Q = THREE.Quaternion;
/** Точки: сустав → радиус (толщина тела в этом месте), масса */
const POINTS: Record<string, [number, number]> = {
  pelvis: [0.12, 3], spine_03: [0.13, 3], neck_01: [0.08, 2], head: [0.1, 1.4],
  upperarm_l: [0.08, 1.6], upperarm_r: [0.08, 1.6], lowerarm_l: [0.05, 0.8], lowerarm_r: [0.05, 0.8], hand_l: [0.045, 0.6], hand_r: [0.045, 0.6],
  thigh_l: [0.1, 2.2], thigh_r: [0.1, 2.2], calf_l: [0.065, 1.2], calf_r: [0.065, 1.2], foot_l: [0.05, 0.8], foot_r: [0.05, 0.8], ball_l: [0.035, 0.4], ball_r: [0.035, 0.4],
};
type Link = [a: string, b: string, stiff: number];
const LINKS: Link[] = [
  // таз и плечевой пояс — жёсткие треугольники, между ними — гнущаяся поясница
  ['thigh_l', 'thigh_r', 1], ['pelvis', 'thigh_l', 1], ['pelvis', 'thigh_r', 1],
  ['upperarm_l', 'upperarm_r', 1], ['spine_03', 'upperarm_l', 1], ['spine_03', 'upperarm_r', 1], ['neck_01', 'upperarm_l', 1], ['neck_01', 'upperarm_r', 1], ['neck_01', 'spine_03', 1],
  ['pelvis', 'spine_03', 1], ['pelvis', 'neck_01', 0.35], ['thigh_l', 'upperarm_l', 0.18], ['thigh_r', 'upperarm_r', 0.18], ['thigh_l', 'upperarm_r', 0.18], ['thigh_r', 'upperarm_l', 0.18],
  ['neck_01', 'head', 1], ['head', 'spine_03', 0.12], ['head', 'upperarm_l', 0.08], ['head', 'upperarm_r', 0.08],
  ...(['l', 'r'] as const).flatMap((s): Link[] => [[`upperarm_${s}`, `lowerarm_${s}`, 1], [`lowerarm_${s}`, `hand_${s}`, 1], [`thigh_${s}`, `calf_${s}`, 1], [`calf_${s}`, `foot_${s}`, 1], [`foot_${s}`, `ball_${s}`, 1], [`calf_${s}`, `ball_${s}`, 0.5]]),
];
/** Не ближе: доля исходной длины «через сустав» (колено и локоть не складываются в точку), конечности не входят в тело */
const APART: [string, string, number][] = [
  ['thigh_l', 'foot_l', 0.42], ['thigh_r', 'foot_r', 0.42], ['upperarm_l', 'hand_l', 0.3], ['upperarm_r', 'hand_r', 0.3],
  ['calf_l', 'calf_r', 0.16], ['foot_l', 'foot_r', 0.12], ['hand_l', 'spine_03', 0.22], ['hand_r', 'spine_03', 0.22], ['lowerarm_l', 'spine_03', 0.2], ['lowerarm_r', 'spine_03', 0.2],
  ['calf_l', 'spine_03', 0.36], ['calf_r', 'spine_03', 0.36], ['head', 'pelvis', 0.45], ['hand_l', 'pelvis', 0.18], ['hand_r', 'pelvis', 0.18],
];
interface P { n: string; p: THREE.Vector3; o: THREE.Vector3; r: number; w: number }
/** Чем убили: направление и сила толчка (м/с), в какую часть тела */
export interface Impulse { x: number; y: number; z: number; part?: string; /** скорость тела в момент смерти */ vx?: number; vz?: number }

const STEP = 1 / 90, GRAV = 15;
const a = new V(), b = new V(), c = new V(), q = new Q(), m = new THREE.Matrix4();

export function createRagdoll(root: THREE.Object3D, imp: Impulse) {
  root.updateWorldMatrix(true, true);
  const bone = (n: string) => root.getObjectByName(n)!;
  const scale = root.getWorldScale(new V()).y;
  const pts = new Map<string, P>();
  for (const [n, [r, mass]] of Object.entries(POINTS)) {
    const p = new V();
    if (n === 'head') { const h = bone('Head'); h.getWorldPosition(p); p.addScaledVector(a.set(0, 1, 0).applyQuaternion(h.getWorldQuaternion(q)), 0.13 * scale); } else bone(n).getWorldPosition(p);
    pts.set(n, { n, p, o: p.clone(), r: r * scale, w: 1 / mass });
  }
  const P = (n: string) => pts.get(n)!, list = [...pts.values()];
  // начальная скорость: бежал — по инерции, плюс толчок: попавшая часть улетает сильнее, остальное — следом
  const hitAt = imp.part === 'голова' ? ['head', 'neck_01'] : imp.part === 'ноги' ? ['calf_l', 'calf_r', 'foot_l'] : ['spine_03', 'upperarm_l', 'upperarm_r', 'neck_01'];
  const spin = (Math.random() - 0.5) * 1.6, cx = P('pelvis').p.x, cz = P('pelvis').p.z, ground = terrainAt(cx, cz);
  for (const k of list) {
    const f = hitAt.includes(k.n) ? 1.35 : k.p.y - ground > 0.8 ? 0.8 : 0.3;
    a.set((imp.vx ?? 0) * (k.p.y - ground > 0.5 ? 1 : 0.4) + imp.x * f - (k.p.z - cz) * spin, imp.y * f, (imp.vz ?? 0) * (k.p.y - ground > 0.5 ? 1 : 0.4) + imp.z * f + (k.p.x - cx) * spin);
    k.o.copy(k.p).addScaledVector(a, -STEP);
  }
  const links = LINKS.map(([x, y, s]) => ({ a: P(x), b: P(y), d: P(x).p.distanceTo(P(y).p), s }));
  const sum = (x: string, y: string, z: string) => P(x).p.distanceTo(P(y).p) + P(y).p.distanceTo(P(z).p);
  const apart = APART.map(([x, y, k]) => ({ a: P(x), b: P(y), d: /^(thigh|upperarm)/.test(x) ? sum(x, x.startsWith('thigh') ? x.replace('thigh', 'calf') : x.replace('upperarm', 'lowerarm'), y) * k : k * scale }));
  // препятствия рядом (тело далеко не улетит)
  const near: Box[] = WORLD.boxes.filter(o => o.kind !== 'bound' && o.kind !== 'water' && Math.abs(o.x - cx) < o.w / 2 + 4 && Math.abs(o.z - cz) < o.d / 2 + 4);

  // кости: как стояли в начале; дальше новый поворот = поворот «пучка» точек × начальный
  const chain = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r'].filter(n => bone(n));
  const world0 = new Map(chain.map(n => [n, bone(n).getWorldQuaternion(new Q())]));
  const worldNow = new Map(chain.map(n => [n, new Q()]));
  const top = bone('pelvis').parent!;
  /** Ориентация таза (бёдра) и груди (плечи): вправо — от левой к правой, вверх — вдоль позвоночника */
  const frame = (l: string, r: string, lo: string, hi: string, out: THREE.Quaternion) => {
    a.subVectors(P(r).p, P(l).p).normalize(); b.subVectors(P(hi).p, P(lo).p); b.addScaledVector(a, -b.dot(a)).normalize(); c.crossVectors(a, b);
    return out.setFromRotationMatrix(m.makeBasis(a, b, c));
  };
  const hip0 = frame('thigh_l', 'thigh_r', 'pelvis', 'spine_03', new Q()).invert(), chest0 = frame('upperarm_l', 'upperarm_r', 'pelvis', 'neck_01', new Q()).invert();
  const dirs = new Map<string, THREE.Vector3>(), NEXT: Record<string, string> = { neck_01: 'head' };
  for (const s of ['l', 'r']) Object.assign(NEXT, { [`upperarm_${s}`]: `lowerarm_${s}`, [`lowerarm_${s}`]: `hand_${s}`, [`thigh_${s}`]: `calf_${s}`, [`calf_${s}`]: `foot_${s}`, [`foot_${s}`]: `ball_${s}` });
  for (const [x, y] of Object.entries(NEXT)) dirs.set(x, new V().subVectors(P(y).p, P(x).p).normalize());
  const fwd0 = new V().subVectors(P('ball_l').p, P('foot_l').p).add(a.subVectors(P('ball_r').p, P('foot_r').p)).setY(0).normalize();

  const hipD = new Q(), chestD = new Q(), delta = new Map<string, THREE.Quaternion>(chain.map(n => [n, new Q()]));
  /** Мягкие пределы: колено не гнётся вперёд, локоть — назад */
  const hinge = (up: string, mid: string, low: string, ref: THREE.Quaternion, sign: number) => {
    a.copy(fwd0).applyQuaternion(ref).multiplyScalar(sign);
    b.addVectors(P(up).p, P(low).p).multiplyScalar(0.5); const off = c.subVectors(P(mid).p, b).dot(a);
    if (off < 0) { P(mid).p.addScaledVector(a, -off * 0.25); P(up).p.addScaledVector(a, off * 0.08); P(low).p.addScaledVector(a, off * 0.12); }
  };
  const collide = (k: P) => {
    const low = terrainAt(k.p.x, k.p.z) + k.r; if (k.p.y < low) {   // пол: трение — по нему тело скользит недолго
      k.p.y = low; k.o.x += (k.p.x - k.o.x) * 0.32; k.o.z += (k.p.z - k.o.z) * 0.32; if (k.o.y > k.p.y) k.o.y = k.p.y; else k.o.y = k.p.y - (k.p.y - k.o.y) * 0.1;
    }
    for (const o of near) {
      const dx = k.p.x - o.x, dz = k.p.z - o.z, hx = o.w / 2 + k.r, hz = o.d / 2 + k.r; if (Math.abs(dx) >= hx || Math.abs(dz) >= hz || k.p.y >= o.h + k.r) continue;
      const px = hx - Math.abs(dx), pz = hz - Math.abs(dz), py = o.h + k.r - k.p.y;
      if (py < px && py < pz) { k.p.y += py; k.o.y = k.p.y; k.o.x += (k.p.x - k.o.x) * 0.3; k.o.z += (k.p.z - k.o.z) * 0.3; }
      else if (px < pz) { k.p.x += Math.sign(dx) * px; k.o.x = k.p.x; } else { k.p.z += Math.sign(dz) * pz; k.o.z = k.p.z; }
    }
  };
  const tick = () => {
    for (const k of list) {
      a.subVectors(k.p, k.o); const l = a.length(); if (l > 0.16) a.multiplyScalar(0.16 / l);   // предел скорости — ничего не выстрелит в небо
      k.o.copy(k.p); k.p.addScaledVector(a, 0.994); k.p.y -= GRAV * STEP * STEP;
    }
    frame('thigh_l', 'thigh_r', 'pelvis', 'spine_03', hipD).multiply(hip0); frame('upperarm_l', 'upperarm_r', 'pelvis', 'neck_01', chestD).multiply(chest0);
    for (const s of ['l', 'r']) { hinge(`thigh_${s}`, `calf_${s}`, `foot_${s}`, hipD, 1); hinge(`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, chestD, -1); }
    for (let i = 0; i < 7; i++) {
      for (const L of links) { a.subVectors(L.b.p, L.a.p); const d = a.length() || 1e-6, k = (d - L.d) / d * L.s / (L.a.w + L.b.w); L.a.p.addScaledVector(a, k * L.a.w); L.b.p.addScaledVector(a, -k * L.b.w); }
      for (const L of apart) { a.subVectors(L.b.p, L.a.p); const d = a.length() || 1e-6; if (d >= L.d) continue; const k = (d - L.d) / d * 0.5 / (L.a.w + L.b.w); L.a.p.addScaledVector(a, k * L.a.w); L.b.p.addScaledVector(a, -k * L.b.w); }
      for (const k of list) collide(k);
    }
  };

  const gun = root.userData.gun as THREE.Object3D | undefined, gunV = new V(imp.x * 0.5 + (Math.random() - 0.5), 1.2, imp.z * 0.5 + (Math.random() - 0.5)), gunSpin = new V(Math.random() * 8 - 4, 3, Math.random() * 8 - 4);
  if (gun) { const host = root.parent ?? root; host.attach(gun); }   // ствол выпадает из руки
  let acc = 0, time = 0, calm = 0, asleep = false, gunDown = !gun;
  const qa = new Q(), qb = new Q(), tp = new V();
  const pose = () => {
    frame('thigh_l', 'thigh_r', 'pelvis', 'spine_03', hipD).multiply(hip0); frame('upperarm_l', 'upperarm_r', 'pelvis', 'neck_01', chestD).multiply(chest0);
    root.updateWorldMatrix(true, false); top.updateWorldMatrix(true, false); top.getWorldQuaternion(qa);
    bone('pelvis').position.copy(top.worldToLocal(tp.copy(P('pelvis').p)));
    for (const n of chain) {
      const D = delta.get(n)!, parent = bone(n).parent!.name, d0 = dirs.get(n);
      if (n === 'pelvis') D.copy(hipD); else if (n === 'spine_01') D.slerpQuaternions(hipD, chestD, 0.33); else if (n === 'spine_02') D.slerpQuaternions(hipD, chestD, 0.66); else if (n === 'spine_03') D.copy(chestD);
      else D.copy(delta.get(parent) ?? chestD);
      if (d0) { a.copy(d0).applyQuaternion(D); b.subVectors(P(NEXT[n]).p, P(n).p).normalize(); D.premultiply(q.setFromUnitVectors(a, b)); }
      const W = worldNow.get(n)!.multiplyQuaternions(D, world0.get(n)!);
      bone(n).quaternion.copy(qb.copy(worldNow.get(parent) ?? qa).invert().multiply(W));
    }
  };
  return {
    get asleep() { return asleep; },
    /** Тело ещё толкнули (добивание, взрыв рядом) */
    push(x: number, y: number, z: number) { asleep = false; calm = 0; for (const k of list) k.o.addScaledVector(a.set(x, y, z), -STEP * (0.6 + Math.random() * 0.6)); },
    update(dt: number) {
      if (gun && !gunDown) {
        gunV.y -= GRAV * dt; gun.position.addScaledVector(gunV, dt); gun.rotateOnWorldAxis(a.copy(gunSpin).normalize(), gunSpin.length() * dt);
        const low = terrainAt(gun.position.x, gun.position.z) + 0.04; if (gun.position.y < low) { gun.position.y = low; gunDown = true; gun.rotation.set(Math.PI / 2, 0, Math.random() * 6.28, 'XYZ'); }
      }
      if (!asleep) {
        acc = Math.min(acc + dt, 0.1); let moved = 0;
        while (acc >= STEP) { acc -= STEP; time += STEP; tick(); }
        for (const k of list) moved = Math.max(moved, k.p.distanceToSquared(k.o));
        calm = moved < 4e-7 ? calm + dt : 0; if (calm > 0.4 || time > 6) asleep = true;
      }
      pose();
    },
    /** Для проверок: точки и растяжение связей */
    debug: () => ({ low: Math.min(...list.map(k => k.p.y)), high: Math.max(...list.map(k => k.p.y)), stretch: Math.max(...links.filter(l => l.s === 1).map(l => Math.abs(l.a.p.distanceTo(l.b.p) - l.d))), time, asleep }),
    dispose() { gun?.removeFromParent(); },
  };
}
export type Ragdoll = ReturnType<typeof createRagdoll>;
