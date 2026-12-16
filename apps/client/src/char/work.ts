// Занятые руки: канистра, вентиль, лампа, пульт, верёвка колокола, скобы лестницы — и жесты Клода. Поза считается поверх клипа:
// кисти ставятся в точку обратной кинематикой (arms.ts), ноги на лестнице — двухзвенным расчётом. Вещь в руках висит на персонаже.
import * as THREE from 'three';
import type { Work } from '@db/shared';
import type { createCharacter } from './character';

type Ch = Awaited<ReturnType<typeof createCharacter>>;
/** Клип под работу: руки поверх него ставит pose() */
export const WORK_CLIP: Record<Work, [string, number]> = { pour: ['idle', 1], siphon: ['fix', 0.8], fix: ['fix', 1], dig: ['fix', 1.5], hands: ['idle', 1], wheel: ['idle', 1], chop: ['baton', 0.9], pick: ['pickup', 1.2], bulb: ['idle', 1], strike: ['idle', 1] };
/** Что сейчас делают руками: точка → доля и время. По ним живут шланг, канистра, генератор */
export const jobsNow = new Map<string, { k: number; at: number }>();
export const jobK = (id: string) => { const j = jobsNow.get(id); return j && performance.now() - j.at < 200 ? j.k : 0; };
/** Клип под жест Клода */
export const EMOTE_CLIP: Record<string, [string, number, boolean?]> = { dance: ['dance', 1], squat: ['idle', 1], duck: ['crouch', 1], jump: ['idle', 1], wave: ['idle', 1], sit: ['sit', 1], dead: ['death', 1, true], box: ['guard', 1], spin: ['idle', 1], bow: ['idle', 1], work: ['idle', 1], loot: ['fix', 1.4], give: ['interact', 1.1] };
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

export function makeHands(ch: Ch) {
  const R = ch.root, pr = V(), pl = V(), dr = V(), dl = V(), up = V(), a = V(), q = new THREE.Quaternion(), can = jerrycan(), lamp = bulb(), drip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, 1, 8), std('#b98a2e', { transparent: true, opacity: 0.85, roughness: 0.15, metalness: 0.1 }));
  for (const o of [can, lamp.g, drip]) { o.visible = false; R.add(o); }
  const at = (out: THREE.Vector3, x: number, y: number, z: number) => out.set(x, y, z).applyMatrix4(R.matrixWorld), dir = (out: THREE.Vector3, x: number, y: number, z: number) => out.set(x, y, z).applyQuaternion(R.getWorldQuaternion(q));
  /** Обе кисти в осях персонажа: +x — влево, +z — вперёд */
  const hands = (r: [number, number, number], l: [number, number, number], fr: [number, number, number] = [0, 0.2, 1], fl: [number, number, number] = fr, tilt = 0.5) => { R.updateMatrixWorld(true); ch.rig.fists(at(pr, ...r), dir(dr, ...fr), at(pl, ...l), dir(dl, ...fl), dir(up, 0, 1, 0), tilt); };
  let w = 0, was = '', hit = 0, boxT = 0, boxN = 0, frame = -1;
  const legs = (side: 'l' | 'r', h: number, z: number) => { const L = 0.44, hip = 0.92, d = Math.min(2 * L - 0.01, Math.hypot(hip - h, z)), al = Math.atan2(z, hip - h), be = Math.acos(d / (2 * L)); ch.bend(`thigh_${side}`, -(al + be)); ch.bend(`calf_${side}`, 2 * be); ch.bend(`foot_${side}`, al - be); };

  return {
    /** Вещи убрать */ clear() { can.visible = lamp.g.visible = drip.visible = false; was = ''; },
    /** Поза по скобам лестницы: y — высота над землёй; скобы через 0,35 м, руки и ноги перехватывают накрест */
    climb(y: number) {
      if (ch.frame === frame) return; frame = ch.frame; const ph = y / 0.7, p = (o: number) => ((ph + o) % 1 + 1) % 1, rel = (o: number, hi: number): [number, number] => { const t = p(o); return t < 0.5 ? [hi - 0.7 * t, 0] : [hi - 0.35 + 0.35 * ease(t, 0.5, 1), Math.sin((t - 0.5) * 2 * Math.PI)]; };
      const [ry, rz] = rel(0, 1.75), [ly, lz] = rel(0.5, 1.75), [fr, frz] = rel(0.5, 0.35), [fl, flz] = rel(0, 0.35); ch.bend('spine_01', 0.1); legs('r', fr, 0.24 - frz * 0.1); legs('l', fl, 0.24 - flz * 0.1);
      hands([-0.17, ry, 0.36 - rz * 0.1], [0.17, ly, 0.36 - lz * 0.1], [0, 0.75, 0.6]);
    },
    /** k — доля сделанного 0–1, t — часы */
    work(kind: Work, k: number, t: number) {
      if (ch.frame === frame) return; frame = ch.frame; can.visible = kind === 'pour'; lamp.g.visible = kind === 'bulb'; drip.visible = false; was = kind;
      if (kind === 'pour') {
        const lift = ease(k, 0, 0.14) * (1 - ease(k, 0.86, 1)), tip = ease(k, 0.14, 0.26) * (1 - ease(k, 0.76, 0.86)), ang = tip * (1.05 + 0.35 * k), y = 1.02 + 0.5 * lift, z = 0.4 + 0.06 * lift; can.position.set(0, y, z); can.rotation.x = ang; can.updateMatrix(); ch.bend('spine_01', 0.1 + 0.08 * tip);
        const on = (x: number, b: number, c: number): [number, number, number] => { const p = a.set(x, b, c).applyMatrix4(can.matrix); return [p.x, p.y, p.z]; }, top = on(-0.02, 0.29, -0.05), low = on(0.03, -0.2, -0.1), tipAt = on(0, 0.29, 0.2); hands(top, low, [0.5, 0.1, 0.85], [-0.5, 0.35, 0.8], 0.2);
        if (tip > 0.5) { const len = 0.13 + 0.02 * Math.sin(t * 23); drip.visible = true; drip.scale.set(1 + 0.15 * Math.sin(t * 31), len, 1); drip.position.set(tipAt[0], tipAt[1] - len / 2, tipAt[2] + 0.005); }
      } else if (kind === 'bulb') {
        const swap = ease(k, 0.42, 0.5) * (1 - ease(k, 0.54, 0.62)), turnA = Math.sin(t * 4) * 0.5, y = 1.42 - swap * 0.45, z = 0.46 - swap * 0.14; lamp.g.position.set(-0.02, y + 0.1, z); lamp.g.rotation.set(0, turnA, 0); lamp.hot.color.set(k < 0.5 ? '#141210' : '#6a4a2a'); lamp.hot.emissiveIntensity = k > 0.93 ? 3 : 0;
        hands([-0.08, y - 0.02 + Math.sin(t * 4) * 0.02, z - 0.03], [0.13, y + 0.04, z - 0.02], [0.3, 0.9, 0.4], [-0.4, 0.8, 0.5]);
      } else if (kind === 'wheel') {
        const s = (t * 0.55) % 1, an = -0.9 + 1.8 * ease(s, 0.1, 0.8) * (1 - ease(s, 0.88, 1)), c = Math.cos(an) * 0.2, d = Math.sin(an) * 0.2; ch.bend('spine_01', 0.16); hands([-c, 1.12 + d, 0.46], [c, 1.12 - d, 0.46], [0, 0.4, 0.9]);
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
    emote(name: string, t: number, dt: number): number {
      if (name !== was) { was = name; w = 0; boxT = 0; hit = 0; } w = Math.min(1, w + dt * 4); can.visible = lamp.g.visible = drip.visible = false;
      const fresh = ch.frame !== frame; frame = ch.frame; hit += dt;
      if (name === 'jump') { const s = (hit % 0.8) / 0.8; if (fresh) { const b = s < 0.25 ? Math.sin(s * 4 * Math.PI) : 0; for (const e of ['l', 'r']) { ch.bend(`thigh_${e}`, -0.7 * b); ch.bend(`calf_${e}`, 1.3 * b); ch.bend(`foot_${e}`, -0.6 * b); } } return s < 0.2 ? -0.12 * Math.sin(s * 5 * Math.PI) : Math.max(0, Math.sin((s - 0.2) / 0.8 * Math.PI)) * 0.55; }
      if (name === 'squat') { const s = (1 - Math.cos(hit / 1.5 * Math.PI * 2)) / 2; if (fresh) { ch.bend('spine_01', 0.35 * s); for (const e of ['l', 'r']) { ch.bend(`thigh_${e}`, -1.5 * s); ch.bend(`calf_${e}`, 2.1 * s); ch.bend(`foot_${e}`, -0.6 * s); } hands([-0.16, 1.3, 0.2 + 0.35 * s], [0.16, 1.3, 0.2 + 0.35 * s], [0, 0, 1]); } return -0.4 * s; }
      if (!fresh) return 0;
      if (name === 'sit') { for (const e of ['l', 'r']) { ch.bend(`calf_${e}`, -1.15 * w); ch.bend(`foot_${e}`, 0.5 * w); } ch.bend('spine_01', -0.15); return -0.4 * w; }
      if (name === 'wave') { R.updateMatrixWorld(true); const s = Math.sin(t * 9) * 0.16; ch.rig.reach('R', at(pr, -0.36 + s, 1.82, 0.12), dir(dr, s * 2, 1, 0), dir(up, 0, 0, -1)); }
      if (name === 'bow') { const s = Math.sin(Math.min(1, hit / 2) * Math.PI); ch.bend('spine_01', 0.45 * s); ch.bend('spine_02', 0.4 * s); }
      if (name === 'box') { if ((boxT -= dt) <= 0) { boxT = 0.5; ch.strike(boxN++ % 2 ? 'punch' : 'jab', 0.18); } }
      if (name === 'work') this.work('hands', 0, t);
      return 0;
    },
  };
}
