// Занятые руки: канистра, вентиль, лампа, пульт, верёвка колокола, скобы лестницы — и жесты Клода. Поза считается поверх клипа:
// кисти ставятся в точку обратной кинематикой (arms.ts), ноги на лестнице — двухзвенным расчётом. Вещь в руках висит на персонаже.
import * as THREE from 'three';
import type { Work } from '@db/shared';
import type { createCharacter } from './character';

type Ch = Awaited<ReturnType<typeof createCharacter>>;
/** Клип под работу: руки поверх него ставит pose() */
export const WORK_CLIP: Record<Work, [string, number]> = { pour: ['idle', 1], siphon: ['fix', 0.8], fix: ['fix', 1], dig: ['fix', 1.5], hands: ['idle', 1], wheel: ['idle', 1], chop: ['baton', 0.9], pick: ['pickup', 1.2], bulb: ['idle', 1], strike: ['idle', 1], lever: ['idle', 1], keypad: ['idle', 1], type: ['idle', 1], button: ['idle', 1], safe: ['crouch', 1], pry: ['idle', 1], extinguish: ['idle', 1], read: ['idle', 1], take: ['idle', 1], sick: ['idle', 1] };
/** Что сейчас делают руками: точка → доля и время. По ним живут шланг, канистра, генератор */
export const jobsNow = new Map<string, { k: number; at: number }>();
export const jobK = (id: string) => { const j = jobsNow.get(id); return j && performance.now() - j.at < 200 ? j.k : 0; };
/** Клип под жест Клода */
export const EMOTE_CLIP: Record<string, [string, number, boolean?]> = { ...Object.fromEntries(['point', 'five', 'clap', 'pat', 'way', 'hush', 'wings', 'curtain', 'doze'].map(n => [n, ['idle', 1] as [string, number]])), dance: ['dance', 1], squat: ['idle', 1], duck: ['crouch', 1], jump: ['idle', 1], wave: ['idle', 1], sit: ['sit', 1], dead: ['death', 1, true], box: ['guard', 1], spin: ['idle', 1], bow: ['idle', 1], work: ['idle', 1], loot: ['fix', 1.4], give: ['interact', 1.1] };
/** Насколько повёрнут вентиль при доле k: три перехвата. По нему же крутится колесо */
export const wheelTurn = (k: number) => { const c = k * 3, n = Math.min(2, Math.floor(c)); return (n + THREE.MathUtils.smoothstep(c - n, 0.05, 0.75)) * 1.6; };
const ease = THREE.MathUtils.smoothstep, V = () => new THREE.Vector3();
const std = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });

/** Армейская канистра: носик спереди сверху, три ручки */
export function jerrycan() {
  const g = new THREE.Group(), m = std('#4d5b34', { metalness: 0.45, roughness: 0.5 }), d = std('#2c331f', { metalness: 0.5 }), add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0) => { const q = new THREE.Mesh(geo, mat); q.position.set(x, y, z); q.rotation.x = rx; q.castShadow = true; g.add(q); return q; };
  add(new THREE.BoxGeometry(0.15, 0.4, 0.32), m, 0, 0, 0); add(new THREE.BoxGeometry(0.11, 0.05, 0.2), m, 0, 0.22, -0.05); for (const x of [-0.045, 0, 0.045]) add(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 8), d, x, 0.29, -0.05, Math.PI / 2); for (const z of [-0.14, 0.04]) add(new THREE.BoxGeometry(0.11, 0.06, 0.02), d, 0, 0.265, z);
  for (const s of [-1, 1]) { const a = add(new THREE.BoxGeometry(0.012, 0.3, 0.02), d, s * 0.077, 0, 0, 0.7), b = add(new THREE.BoxGeometry(0.012, 0.3, 0.02), d, s * 0.077, 0, 0, -0.7); a.castShadow = b.castShadow = false; }
  add(new THREE.CylinderGeometry(0.022, 0.03, 0.12, 12), d, 0, 0.24, 0.15, 0.75); return g;
}
function bulb() {
  const g = new THREE.Group(), glass = std('#d8e4e0', { transparent: true, opacity: 0.45, roughness: 0.1 }), hot = std('#2a2420', { emissive: '#ffb45a', emissiveIntensity: 0 });
  const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.1, 6, 16), glass), b = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 14), std('#b8954a', { metalness: 0.8, roughness: 0.35 })), c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 8), hot); b.position.y = -0.11; g.add(a, b, c); return { g, hot };
}

/** Огнетушитель с раструбом и белой струёй */
function extinguisher() {
  const g = new THREE.Group(), red = std('#b3221a', { metalness: 0.35, roughness: 0.35 }), dark = std('#1b1d1f'), steel = std('#9aa3a8', { metalness: 0.8, roughness: 0.3 }), add = (geo: THREE.BufferGeometry, m: THREE.Material, y: number) => { const q = new THREE.Mesh(geo, m); q.position.y = y; q.castShadow = true; g.add(q); };
  add(new THREE.CylinderGeometry(0.075, 0.075, 0.36, 20), red, 0); add(new THREE.SphereGeometry(0.075, 20, 8, 0, 7, 0, Math.PI / 2), red, 0.18); add(new THREE.CylinderGeometry(0.077, 0.077, 0.05, 20), std('#e8e2d0'), 0.04); add(new THREE.CylinderGeometry(0.025, 0.03, 0.07, 12), steel, 0.27); add(new THREE.BoxGeometry(0.03, 0.025, 0.16), dark, 0.32);
  const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.018, 0.2, 14, 1, true), std('#15171a', { side: THREE.DoubleSide })); horn.geometry.rotateX(Math.PI / 2); horn.geometry.translate(0, 0, 0.1);
  const puff = new THREE.MeshBasicMaterial({ color: '#f2f6f7', transparent: true, opacity: 0.2, depthWrite: false }), jet = new THREE.Group(); for (let i = 0; i < 26; i++) { const q = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), puff); q.raycast = () => {}; jet.add(q); } return { g, horn, jet };
}
function crowbar() { const g = new THREE.Group(), m = std('#7d2a20', { metalness: 0.6, roughness: 0.4 }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.72, 10), m), b = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.013, 8, 14, 2.6), m); b.position.set(0.05, 0.36, 0); b.rotation.z = 0.5; a.castShadow = true; g.add(a, b); return g; }

export function makeHands(ch: Ch) {
  const R = ch.root, pr = V(), pl = V(), dr = V(), dl = V(), up = V(), a = V(), q = new THREE.Quaternion(), can = jerrycan(), lamp = bulb(), drip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 1, 8), std('#b98a2e', { transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.1 }));
  const ext = extinguisher(), bar = crowbar(), T = V(), things = [can, lamp.g, drip, ext.g, ext.horn, ext.jet, bar]; let began = 0, last = -9;
  for (const o of things) { o.visible = false; R.add(o); }
  const at = (out: THREE.Vector3, x: number, y: number, z: number) => out.set(x, y, z).applyMatrix4(R.matrixWorld), dir = (out: THREE.Vector3, x: number, y: number, z: number) => out.set(x, y, z).applyQuaternion(R.getWorldQuaternion(q));
  /** Обе кисти в осях персонажа: +x — влево, +z — вперёд */
  const hands = (r: [number, number, number], l: [number, number, number], fr: [number, number, number] = [0, 0.2, 1], fl: [number, number, number] = fr, tilt = 0.5) => { R.updateMatrixWorld(true); ch.rig.fists(at(pr, ...r), dir(dr, ...fr), at(pl, ...l), dir(dl, ...fl), dir(up, 0, 1, 0), tilt); };
  let w = 0, was = '', hit = 0, boxT = 0, boxN = 0, frame = -1;
  const legs = (side: 'l' | 'r', h: number, z: number) => { const L = 0.44, hip = 0.92, d = Math.min(2 * L - 0.01, Math.hypot(hip - h, z)), al = Math.atan2(z, hip - h), be = Math.acos(d / (2 * L)); ch.bend(`thigh_${side}`, -(al + be)); ch.bend(`calf_${side}`, 2 * be); ch.bend(`foot_${side}`, al - be); };

  const curl = ['middle', 'ring', 'pinky'].flatMap(f => ['01', '02', '03'].map(i => `${f}_${i}_r`));
  /** Указательный вперёд, остальные поджаты */
  const point = () => { for (const n of curl) ch.bend(n, 0.9); };
  return {
    /** Вещи убрать */ clear() { for (const o of things) o.visible = false; was = ''; },
    /** Поза по скобам лестницы: y — высота над землёй; скобы через 0,35 м, руки и ноги перехватывают накрест */
    climb(y: number) {
      if (ch.frame === frame) return; frame = ch.frame; const ph = y / 0.7, p = (o: number) => ((ph + o) % 1 + 1) % 1, rel = (o: number, hi: number): [number, number] => { const t = p(o); return t < 0.5 ? [hi - 0.7 * t, 0] : [hi - 0.35 + 0.35 * ease(t, 0.5, 1), Math.sin((t - 0.5) * 2 * Math.PI)]; };
      const [ry, rz] = rel(0, 1.75), [ly, lz] = rel(0.5, 1.75), [fr, frz] = rel(0.5, 0.35), [fl, flz] = rel(0, 0.35); ch.bend('spine_01', 0.1); legs('r', fr, 0.24 - frz * 0.1); legs('l', fl, 0.24 - flz * 0.1);
      hands([-0.17, ry, 0.36 - rz * 0.1], [0.17, ly, 0.36 - lz * 0.1], [0, 0.75, 0.6]);
    },
    /** k — доля сделанного 0–1, t — часы, touch — где рука касается предмета (мир) */
    work(kind: Work, k: number, t: number, touch?: [number, number, number]) {
      if (ch.frame === frame) return; frame = ch.frame; if (was !== kind || t - last > 0.3) began = t; last = t; const on = t - began, inn = ease(on, 0, 0.35);
      ext.g.visible = ext.horn.visible = ext.jet.visible = kind === 'extinguish'; bar.visible = kind === 'pry';
      R.updateMatrixWorld(true); if (touch) { T.set(...touch); R.worldToLocal(T); T.x = THREE.MathUtils.clamp(T.x, -0.35, 0.35); T.z = THREE.MathUtils.clamp(T.z, 0.3, 0.72); } else T.set(0, kind === 'safe' ? 0.72 : kind === 'type' ? 1.02 : kind === 'read' ? 0.9 : 1.15, 0.52);
      can.visible = kind === 'pour'; lamp.g.visible = kind === 'bulb'; drip.visible = false; was = kind;
      if (kind === 'pour') {
        const lift = ease(k, 0, 0.14) * (1 - ease(k, 0.86, 1)), tip = ease(k, 0.14, 0.26) * (1 - ease(k, 0.76, 0.86)), ang = tip * (1.05 + 0.35 * k), y = 1.02 + 0.5 * lift, z = 0.4 + 0.06 * lift; can.position.set(0, y, z); can.rotation.x = ang; can.updateMatrix(); ch.bend('spine_01', 0.1 + 0.08 * tip);
        const on = (x: number, b: number, c: number): [number, number, number] => { const p = a.set(x, b, c).applyMatrix4(can.matrix); return [p.x, p.y, p.z]; }, top = on(-0.02, 0.29, -0.05), low = on(0.03, -0.2, -0.1), tipAt = on(0, 0.29, 0.2); hands(top, low, [0.5, 0.1, 0.85], [-0.5, 0.35, 0.8], 0.2);
        if (tip > 0.5) { const len = 0.13 + 0.02 * Math.sin(t * 23); drip.visible = true; drip.scale.set(1 + 0.15 * Math.sin(t * 31), len, 1); drip.position.set(tipAt[0], tipAt[1] - len / 2, tipAt[2] + 0.005); }
      } else if (kind === 'bulb') {
        const swap = ease(k, 0.42, 0.5) * (1 - ease(k, 0.54, 0.62)), turnA = Math.sin(t * 4) * 0.5, y = 1.42 - swap * 0.45, z = 0.46 - swap * 0.14; lamp.g.position.set(-0.02, y + 0.1, z); lamp.g.rotation.set(0, turnA, 0); lamp.hot.color.set(k < 0.5 ? '#141210' : '#6a4a2a'); lamp.hot.emissiveIntensity = k > 0.93 ? 3 : 0;
        hands([-0.08, y - 0.02 + Math.sin(t * 4) * 0.02, z - 0.03], [0.13, y + 0.04, z - 0.02], [0.3, 0.9, 0.4], [-0.4, 0.8, 0.5]);
      } else if (kind === 'wheel') {
        const c3 = k * 3, n = Math.min(2, Math.floor(c3)), f = c3 - n, r = touch ? 0.33 : 0.2, an = -0.8 + 1.6 * ease(f, 0.05, 0.75) * (1 - ease(f, 0.8, 1)), off = Math.sin(Math.max(0, f - 0.78) / 0.22 * Math.PI) * 0.06, c = Math.cos(an) * r, d = Math.sin(an) * r, y = touch ? T.y : 1.12, z = (touch ? T.z : 0.5) - 0.05 - off; ch.bend('spine_01', 0.14 + 0.06 * Math.abs(d) / r); hands([T.x - c, y + d, z], [T.x + c, y - d, z], [0, 0.4, 0.9]);
      } else if (kind === 'button') {   // указательным пальцем в кнопку: поднёс, нажал, убрал
        const go = ease(k, 0, 0.35), push = ease(k, 0.4, 0.52) * (1 - ease(k, 0.66, 0.8)), y = T.y - 0.25 * (1 - go); ch.bend('spine_01', 0.05 * go); ch.rig.reach('R', at(pr, T.x - 0.06 * (1 - go), y, T.z - 0.21 - 0.2 * (1 - go) + 0.055 * push), dir(dr, 0, 0.1, 1), dir(up, 0, 1, 0)); point();
      } else if (kind === 'keypad') {   // по цифре на касание; вторая рука придерживает корпус панели
        const s = t * 2.6, n = Math.floor(s), f = s - n, tap = Math.sin(ease(f, 0.35, 0.85) * Math.PI), P = [[0, 0], [1, -1], [-1, 1], [0, -1], [1, 1], [-1, -1]], [ax, ay] = P[n % 6], [bx, by] = P[(n + 1) % 6], m = ease(f, 0.7, 1), x = (ax + (bx - ax) * m) * 0.08, y = (ay + (by - ay) * m) * 0.08;
        ch.bend('spine_01', 0.08); ch.rig.reach('R', at(pr, T.x + x, T.y - 0.05 + y, T.z - 0.24 + 0.05 * tap), dir(dr, 0, 0.12, 1), dir(up, 0, 1, 0)); point(); ch.rig.reach('L', at(pl, T.x + 0.27, T.y - 0.08, T.z - 0.1), dir(dl, -0.15, 1, 0.35), dir(up, 0, 0.2, -1));
      } else if (kind === 'type') {   // печатает двумя руками, иногда бьёт по вводу
        const a1 = Math.max(0, Math.sin(t * 13)) * 0.022, a2 = Math.max(0, Math.sin(t * 11 + 2)) * 0.022, e = Math.max(0, Math.sin(t * 1.7) - 0.93) * 1.4, w2 = Math.sin(t * 2.3) * 0.05; ch.bend('spine_01', 0.16); ch.bend('spine_02', 0.06);
        ch.rig.reach('R', at(pr, T.x - 0.13 + w2 - e * 0.5, T.y + 0.05 + a1 + e, T.z - 0.19), dir(dr, 0.12, -0.22, 1), dir(up, 0, 1, 0)); ch.rig.reach('L', at(pl, T.x + 0.13 + w2, T.y + 0.05 + a2, T.z - 0.19), dir(dl, -0.12, -0.22, 1), dir(up, 0, 1, 0));
      } else if (kind === 'lever') {   // обеими руками берётся за рукоять и тянет на себя, потом держит весом
        const a0 = -0.6 + 1.5 * (1 - Math.exp(-Math.max(0, on - 0.25) * 8)), L = 0.36, y = T.y + Math.cos(a0) * L, z = T.z - Math.sin(a0) * L, sh = Math.sin(t * 9) * 0.004 * inn; ch.bend('spine_01', a0 > 0.4 ? -0.08 : 0.16); hands([T.x - 0.045, y + 0.03 + sh, z - 0.05], [T.x + 0.045, y - 0.06 + sh, z - 0.04], [0.35, 0.15, 0.9], [-0.35, 0.15, 0.9]);
      } else if (kind === 'safe') {   // на корточках у дверцы: правая крутит лимб, левая прижата к металлу, ухо к замку
        const s = t * 0.5, f = s % 1, an = (f < 0.6 ? ease(f, 0, 0.55) : 1 - ease(f, 0.62, 0.95)) * 2.1 - 1; ch.bend('spine_01', 0.2); ch.bend('neck_01', 0.12);
        ch.rig.reach('R', at(pr, T.x - 0.02, T.y - 0.02, T.z - 0.15), dir(dr, Math.sin(an) * 0.25, 0.05, 1), dir(up, Math.sin(an), Math.cos(an), 0)); ch.rig.reach('L', at(pl, T.x + 0.25, T.y + 0.16, T.z - 0.09), dir(dl, -0.2, 1, 0.3), dir(up, 0, 0.2, -1));
      } else if (kind === 'pry') {   // лом в щель и навалиться всем телом
        const s = (t * 0.8) % 1, push = Math.sin(ease(s, 0, 0.8) * Math.PI); ch.bend('spine_01', 0.32 + push * 0.2); for (const e of ['l', 'r']) { ch.bend(`thigh_${e}`, -0.25); ch.bend(`calf_${e}`, 0.4); ch.bend(`foot_${e}`, -0.15); }
        const tip = a.set(T.x + 0.12, T.y + 0.2, T.z - 0.02).clone(), end: [number, number, number] = [T.x - 0.3 - push * 0.12, T.y + 0.42, T.z - 0.28 - push * 0.22], mid = (q2: number): [number, number, number] => [tip.x + (end[0] - tip.x) * q2, tip.y + (end[1] - tip.y) * q2, tip.z + (end[2] - tip.z) * q2];
        bar.position.set(...mid(0.5)); bar.quaternion.setFromUnitVectors(dr.set(0, 1, 0), dl.set(tip.x - end[0], tip.y - end[1], tip.z - end[2]).normalize()); hands(mid(0.95), mid(0.62), [0.3, 0.2, 0.9], [-0.2, 0.2, 0.9]);
      } else if (kind === 'extinguish') {   // баллон в левой, раструб в правой, струя гуляет по огню
        const sw = Math.sin(t * 2.4) * 0.35, up2 = -0.05 + Math.sin(t * 1.1) * 0.16, h: [number, number, number] = [-0.13 + sw * 0.1, 1.16 + up2 * 0.2, 0.42]; ch.bend('spine_01', 0.1);
        ext.g.position.set(0.2, 0.78, 0.2); ext.g.rotation.set(0.12, 0, -0.08); ext.horn.position.set(h[0], h[1], h[2] + 0.05); ext.horn.rotation.set(-up2, sw, 0); hands(h, [0.22, 1.08, 0.23], [0.1, 0.25, 1], [-0.3, 0.1, 1]);
        ext.jet.position.copy(ext.horn.position); ext.jet.rotation.copy(ext.horn.rotation); ext.jet.visible = k > 0.08 && k < 0.97; ext.jet.children.forEach((m, i) => { const q2 = (t * 2.2 + i / 26) % 1, sp = q2 * 0.22; m.position.set(Math.sin(i * 7.3 + t * 3) * sp, Math.cos(i * 4.1 + t * 2) * sp + q2 * q2 * 0.12, 0.2 + q2 * 1.5); m.scale.setScalar(0.025 + q2 * 0.17); });
      } else if (kind === 'read') {   // склонился над столом, листает
        const f = (t * 0.9) % 1, p = ease(f, 0.1, 0.6); ch.bend('spine_01', 0.3); ch.bend('neck_01', 0.22); ch.rig.reach('R', at(pr, T.x - 0.18 + 0.28 * p * (1 - ease(f, 0.7, 1)), T.y + 0.07 + Math.sin(p * Math.PI) * 0.09, T.z - 0.14), dir(dr, 0.25, -0.2, 1), dir(up, 0, 1, 0)); ch.rig.reach('L', at(pl, T.x + 0.22, T.y + 0.05, T.z - 0.14), dir(dl, -0.2, -0.15, 1), dir(up, 0, 1, 0));
      } else if (kind === 'take') {   // потянулся, взял, прижал к себе
        const go = ease(k, 0, 0.4) * (1 - ease(k, 0.6, 0.95)), back = ease(k, 0.6, 0.95); ch.bend('spine_01', 0.22 * go); ch.rig.reach('R', at(pr, -0.18 + (T.x + 0.1) * go + 0.08 * back, 1.02 + (T.y + 0.02 - 1.02) * go + 0.08 * back, 0.24 + (T.z - 0.36) * go), dir(dr, 0.2, 0.05, 1), dir(up, -0.4, 1, 0));
        if (T.y < 1.2) ch.rig.reach('L', at(pl, 0.2, 1.0 + (T.y + 0.02 - 1.0) * go, 0.22 + (T.z - 0.34) * go), dir(dl, -0.2, 0, 1), dir(up, 0.4, 1, 0));
      } else if (kind === 'sick') {   // за живот, согнулся, кашляет
        const c = Math.max(0, Math.sin(t * 5)) * Math.max(0, Math.sin(t * 1.3)); ch.bend('spine_01', 0.32 * inn + 0.1 * c); ch.bend('spine_02', 0.18 * inn); ch.bend('neck_01', 0.15 + 0.12 * c); hands([0.02, 0.98, 0.2], [0.04, 0.9, 0.2], [1, 0.1, 0.25], [-1, 0.1, 0.25]);
      } else if (kind === 'strike') {
        const s = Math.sin(t * 2.6), y = 1.62 + s * 0.2; ch.bend('spine_01', 0.12 - s * 0.14); hands([-0.02, y + 0.12, 0.3], [0.02, y - 0.06, 0.3], [0.4, 0.8, 0.3], [-0.4, 0.8, 0.3]);
      } else if (kind === 'hands') { const j = (o: number) => Math.max(0, Math.sin(t * 7 + o)) * 0.035; ch.bend('spine_01', 0.1); hands([-0.13 + Math.sin(t * 1.7) * 0.05, 1.1 - j(0), 0.4], [0.14 + Math.sin(t * 1.3 + 1) * 0.04, 1.12 - j(2), 0.4], [0, -0.15, 1]); }
    },
    /** Реакция жителя: закрыл голову, поднял руки, помахал; w — вес 0–1 */
    folk(mood: string, t: number, w: number) {
      if (ch.frame === frame) return; frame = ch.frame;
      if (mood === 'scared') { ch.bend('spine_01', 0.35 * w); const j = Math.sin(t * 19) * 0.012; hands([-0.13, 0.86 + j, 0.1 + 0.32 * w], [0.13, 0.86 - j, 0.1 + 0.32 * w], [0.35, 0.8, -0.3], [-0.35, 0.8, -0.3]); }
      else if (mood === 'hands') hands([-0.34 - 0.04 * w, 1.1 + 0.55 * w, 0.18], [0.34 + 0.04 * w, 1.1 + 0.55 * w, 0.18], [-0.1, 1, 0.1], [0.1, 1, 0.1]);
      else { R.updateMatrixWorld(true); const s = Math.sin(t * (mood === 'cheer' ? 12 : 8)) * 0.13; ch.rig.reach('R', at(pr, -0.34 + s, 1.15 + (mood === 'cheer' ? 0.72 : 0.5) * w, 0.2), dir(dr, s * 1.6, 1, 0), dir(up, 0, 0, -1)); if (mood === 'cheer') ch.rig.reach('L', at(pl, 0.3 - s, 1.15 + 0.7 * w, 0.2), dir(dl, -s * 1.6, 1, 0), dir(up, 0, 0, -1)); }
    },
    /** Жесты Клода; возвращает, на сколько поднять тело над землёй */
    emote(name: string, t: number, dt: number, since?: number): number {
      if (name !== was) { was = name; w = 0; boxT = 0; hit = 0; } w = Math.min(1, w + dt * 4); for (const o of things) o.visible = false;
      const fresh = ch.frame !== frame; frame = ch.frame; hit = since ?? hit + dt;
      if (name === 'jump') { const s = (hit % 0.8) / 0.8; if (fresh) { const b = s < 0.25 ? Math.sin(s * 4 * Math.PI) : 0; for (const e of ['l', 'r']) { ch.bend(`thigh_${e}`, -0.7 * b); ch.bend(`calf_${e}`, 1.3 * b); ch.bend(`foot_${e}`, -0.6 * b); } } return s < 0.2 ? -0.12 * Math.sin(s * 5 * Math.PI) : Math.max(0, Math.sin((s - 0.2) / 0.8 * Math.PI)) * 0.55; }
      if (name === 'squat') { const s = (1 - Math.cos(hit / 1.5 * Math.PI * 2)) / 2; if (fresh) { ch.bend('spine_01', 0.35 * s); for (const e of ['l', 'r']) { ch.bend(`thigh_${e}`, -1.5 * s); ch.bend(`calf_${e}`, 2.1 * s); ch.bend(`foot_${e}`, -0.6 * s); } hands([-0.16, 1.3, 0.2 + 0.35 * s], [0.16, 1.3, 0.2 + 0.35 * s], [0, 0, 1]); } return -0.4 * s; }
      if (!fresh) return 0;
      if (name === 'sit') { for (const e of ['l', 'r']) { ch.bend(`calf_${e}`, -1.15 * w); ch.bend(`foot_${e}`, 0.5 * w); } ch.bend('spine_01', -0.15); return (since === undefined ? -0.4 : -0.5) * w; }
      if (name === 'wave') { R.updateMatrixWorld(true); const s = Math.sin(t * 9) * 0.16; ch.rig.reach('R', at(pr, -0.36 + s, 1.82, 0.12), dir(dr, s * 2, 1, 0), dir(up, 0, 0, -1)); }
      if (name === 'bow') { const s = Math.sin(Math.min(1, hit / 2) * Math.PI); ch.bend('spine_01', 0.45 * s); ch.bend('spine_02', 0.4 * s); }
      if (name === 'box') { if ((boxT -= dt) <= 0) { boxT = 0.5; ch.strike(boxN++ % 2 ? 'punch' : 'jab', 0.18); } }
      if (name === 'work') this.work('hands', 0, t);
      const R1 = (x: number, y: number, z: number, d: [number, number, number], u: [number, number, number] = [0, 1, 0]) => ch.rig.reach('R', at(pr, x, y, z), dir(dr, ...d), dir(up, ...u)), L1 = (x: number, y: number, z: number, d: [number, number, number], u: [number, number, number] = [0, 1, 0]) => ch.rig.reach('L', at(pl, x, y, z), dir(dl, ...d), dir(up, ...u));
      R.updateMatrixWorld(true);
      if (name === 'point') { ch.bend('spine_01', 0.06 * w); R1(-0.2 + 0.04 * w, 1.0 + 0.46 * w, 0.2 + 0.4 * w + Math.sin(Math.min(1, hit) * 9) * 0.03, [0.05, 0.02, 1]); point(); }
      if (name === 'way') { const s = ease(hit, 0.3, 1.1); L1(0.24, 1.0, 0.16, [-0.7, -0.2, 0.3]); R1(-0.1 - 0.42 * s, 1.0 + 0.32 * w, 0.42 - 0.12 * s, [-0.25 - 0.7 * s, 0.12, 1 - 0.7 * s], [0.2, -1, 0.1]); ch.bend('neck_01', 0.05); }
      if (name === 'hush') { ch.bend('neck_01', 0.14 * w); ch.bend('spine_01', 0.08 * w); R1(-0.05, 1.12 + 0.36 * w, 0.24, [0.12, 1, 0.1], [0, 0.1, 1]); point(); }
      if (name === 'wings') { const s = Math.sin(t * 1.6) * 0.05; ch.bend('neck_01', -0.18 * w); ch.bend('spine_01', -0.1 * w); R1(-0.3 - 0.42 * w, 1.05 + 0.4 * w + s, 0.04, [-1, 0.1 + s, 0], [0, 1, 0]); L1(0.3 + 0.42 * w, 1.05 + 0.4 * w - s, 0.04, [1, 0.1 - s, 0], [0, 1, 0]); }
      if (name === 'curtain') { const s = Math.pow(Math.sin(Math.min(1, hit / 4.2) * Math.PI), 0.6), arm = 1 - s; ch.bend('spine_01', 0.5 * s); ch.bend('spine_02', 0.4 * s); ch.bend('neck_01', 0.2 * s); R1(-0.2 + 0.2 * s, 1.06, 0.26 + 0.12 * s, [1, 0, 0.35]); L1(0.35 + 0.3 * s, 1.1 + 0.25 * s - 0.1 * arm, 0.05 + 0.12 * s, [1, 0.35, 0], [0, 0.3, -1]); }
      if (name === 'doze') { const s = Math.sin(t * 1.1), jerk = Math.pow(Math.max(0, Math.sin(t * 0.7)), 24); ch.bend('neck_01', (0.62 - 0.55 * jerk) * w); ch.bend('spine_01', (0.16 + 0.05 * s - 0.12 * jerk) * w); ch.bend('spine_02', 0.12 * w); }
      if (name === 'pat') { const s = Math.max(0, Math.sin(hit * 8)); ch.bend('spine_01', 0.08 * w); R1(-0.16, 1.05 + 0.36 * w, 0.3 + 0.18 * w + 0.07 * s, [0.15, 0.25, 1], [0, 1, -0.2]); }
      if (name === 'five') { const s = Math.sin(t * 3) * 0.02; R1(-0.22, 1.1 + 0.62 * w, 0.26 + 0.05 * w + s, [0, 1, 0.12], [0, 0, -1]); }
      if (name === 'clap') { const go = ease(hit, 0.08, 0.3) * (1 - ease(hit, 0.42, 0.8)), out = 1 - ease(hit, 0.75, 1.1); ch.bend('spine_01', 0.12 * go); R1(-0.2 + 0.19 * go, 1.2 + 0.48 * out + 0.03 * go, 0.2 + 0.27 * go, [0, 1, 0.05 + 0.15 * go], [0, 0, -1]); }
      return 0;
    },
  };
}
