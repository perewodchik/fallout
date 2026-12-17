// Посёлок «Солнечные Холмы»: крыши и окна домов, баррикады, следы боя, лавка, костёр, площадка и дом Клода.
// Что где стоит и столкновения — packages/shared/src/hills.ts. Всё неподвижное слито в одну сетку на материал — дёшево рисовать.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HOUSES, HOUSE_HALF, HILLS, SANDBAGS, SIGNPOST, DOGHOUSE, halfX, halfZ, KLOD_HOME, CH1_LAST, type House } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { textTexture } from './Level';
import { PAL } from './style/palette';
import { carModel } from './carModels';
import { Inst, Sign, type P } from './Surface';
import { HillHomes } from './HillHomes';
import { useCharacter } from './char/useCharacter';
import { KLOD_LOOK } from './klodLook';
import { Spark, CORAL } from './Spark';
import { moveLips } from './voice';
import { eyesOfNear } from './gaze';

const rng = (seed: number) => { let s = seed % 233280; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };
const noRay = () => {};
const near = (x: number, z: number, d: number) => Math.hypot(net.me.x - x, net.me.z - z) < d;
type V3 = [number, number, number];

// ——— сборка: детали по материалам ———
type Mat = 'planks' | 'dark' | 'iron' | 'rust' | 'roof' | 'roof2' | 'roof3' | 'chimney' | 'shutter' | 'gable' | 'concrete' | 'glass' | 'frame' | 'soil' | 'rubber' | 'bulb' | 'coral' | 'red' | 'white' | 'cloth1' | 'cloth2' | 'char';
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
const own = new Map<string, THREE.Material>();
const once = (k: string, f: () => THREE.Material) => { if (!own.has(k)) own.set(k, f()); return own.get(k)!; };
const mats: Record<Mat, () => THREE.Material> = {
  planks: () => pbr('weathered_planks', 2),
  dark: () => pbr('weathered_planks', 2, { color: '#7a6a5a' }),
  iron: () => pbr('rusty_corrugated_iron', 2, { metal: 0.5 }),
  rust: () => pbr('rusty_metal_02', 2, { metal: 0.6 }),
  roof: () => pbr('rusty_corrugated_iron', 2, { color: '#8a5a4a', metal: 0.4 }),
  roof2: () => pbr('rusty_corrugated_iron', 2, { color: PAL.teal, metal: 0.4 }),
  roof3: () => pbr('rusty_corrugated_iron', 2, { color: PAL.coral, metal: 0.3 }),
  chimney: () => pbr('cracked_concrete_wall', 1.5, { color: PAL.coral }),
  shutter: () => pbr('weathered_planks', 1.5, { color: PAL.teal }),
  gable: () => pbr('weathered_planks', 2, { color: '#cbbfa6' }),
  concrete: () => pbr('cracked_concrete_wall', 2),
  glass: () => once('glass', () => std({ color: '#20292b', roughness: 0.18, metalness: 0.4 })),
  frame: () => once('frame', () => std({ color: '#b3a78c', roughness: 0.9 })),
  soil: () => pbr('dry_ground_rocks', 1.5, { color: '#6a5038' }),
  rubber: () => once('rubber', () => std({ color: '#191715', roughness: 0.96 })),
  bulb: () => once('bulb', () => std({ color: '#fff0c8', emissive: '#ffbf66', emissiveIntensity: 3 })),
  coral: () => once('coral', () => std({ color: CORAL, emissive: CORAL, emissiveIntensity: 1.6 })),
  red: () => pbr('painted_metal_shutter', 2, { color: '#b8452e' }),
  white: () => pbr('painted_metal_shutter', 2, { color: '#d8d0bc' }),
  cloth1: () => once('cloth1', () => std({ color: '#b9a888', roughness: 1, side: THREE.DoubleSide })),
  cloth2: () => once('cloth2', () => std({ color: '#8a3f30', roughness: 1, side: THREE.DoubleSide })),
  char: () => once('char', () => std({ color: '#1c1815', roughness: 1 })),
};
/** Вытянутая фигура three без индексов → с индексами, чтобы сливалась с коробками */
function indexed(g: THREE.BufferGeometry) { if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); return g; }
class Kit {
  parts = new Map<Mat, THREE.BufferGeometry[]>();
  put(m: Mat, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    indexed(g); if (!g.attributes.uv1) g.setAttribute('uv1', g.attributes.uv.clone());
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m)!.push(g);
  }
  box(m: Mat, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { this.put(m, meterBox(w, h, d), x, y, z, rx, ry, rz); }
  rod(m: Mat, r: number, a: V3, b: V3, seg = 6) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r, r, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
    const c = A.add(B).multiplyScalar(0.5); this.put(m, g, c.x, c.y, c.z);
  }
  /** Провисший провод; each — что висит на узлах */
  line(a: V3, b: V3, sag: number, n: number, each?: (p: V3, q: number) => void) {
    let prev = a;
    for (let q = 1; q <= n; q++) {
      const t = q / n, p: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
      this.rod('char', 0.012, prev, p, 4); if (q < n) each?.(p, q); prev = p;
    }
  }
  build() {
    const g = new THREE.Group();
    for (const [m, list] of this.parts) { const mesh = new THREE.Mesh(mergeGeometries(list, false)!, mats[m]()); mesh.castShadow = m !== 'bulb' && m !== 'coral'; mesh.receiveShadow = true; g.add(mesh); }
    return g;
  }
}

/** Дом: двускатная крыша, окна в рамах (часть забита досками), крыльцо и почтовый ящик */
function houseKit(k: Kit, h: House, i: number) {
  const r = rng(h.n * 97), H = HOUSE_HALF, ruined = !!h.holes?.length, out = h.door === 'n' ? -1 : 1, dz = h.z + out * H;
  const rise = 1.7, run = H + 0.6, slope = Math.hypot(rise, run), a = Math.atan2(rise, run), eave = 3.32, len = H * 2 + 0.8, rx = h.x;
  const roof = (['roof', 'roof2', 'roof3'] as const)[(h.n * 7) % 3];
  for (const s of [-1, 1]) k.box(roof, len, 0.08, slope, rx, eave + rise / 2, h.z + s * run / 2, s * a);
  k.box('dark', len, 0.14, 0.14, rx, eave + rise + 0.02, h.z);
  for (let x = -H + 0.2; x <= H; x += 1.9) for (const s of [-1, 1]) k.box('dark', 0.1, 0.12, slope, h.x + x, eave - 0.1 + rise / 2, h.z + s * run / 2, s * a);   // стропила — у руин торчат голые
  for (const s of [-1, 1]) {                                                                // фронтоны
    const t = new THREE.Shape([new THREE.Vector2(-H, 0), new THREE.Vector2(H, 0), new THREE.Vector2(0, rise - 0.12)]);
    k.put('gable', new THREE.ExtrudeGeometry(t, { depth: 0.12, bevelEnabled: false }), h.x + s * H - 0.06, 3.3, h.z, 0, Math.PI / 2);
  }
  const win = (x: number, z: number, ry: number) => {                                        // ry — куда смотрит наружу
    const ox = Math.sin(ry), oz = Math.cos(ry), at = (d: number, side = 0): [number, number] => [x + ox * d + oz * side, z + oz * d - ox * side], boarded = r() < (ruined ? 0.75 : 0.35);
    const [gx, gz] = at(0.215); k.box('glass', 1.4, 1.15, 0.03, gx, 1.75, gz, 0, ry);
    for (const [w, hh, y, s] of [[1.64, 0.12, 2.39, 0], [1.64, 0.12, 1.11, 0], [0.12, 1.3, 1.75, -0.76], [0.12, 1.3, 1.75, 0.76], [0.06, 1.15, 1.75, 0], [1.4, 0.06, 1.75, 0]] as const) { const [fx, fz] = at(0.24, s); k.box('frame', w, hh, 0.08, fx, y, fz, 0, ry); }
    const [ix, iz] = at(-0.215); k.box('glass', 1.4, 1.15, 0.03, ix, 1.75, iz, 0, ry); for (const [w, hh, y, s] of [[1.64, 0.12, 2.39, 0], [1.8, 0.1, 1.11, 0], [0.12, 1.3, 1.75, -0.76], [0.12, 1.3, 1.75, 0.76], [0.06, 1.15, 1.75, 0], [1.4, 0.06, 1.75, 0]] as const) { const [fx, fz] = at(-0.24, s); k.box('frame', w, hh, 0.08, fx, y, fz, 0, ry); }
    const [sx, sz] = at(0.32); k.box('frame', 1.8, 0.06, 0.3, sx, 1.04, sz, 0, ry);
    if (boarded) for (let q = 0; q < 3; q++) { const [bx, bz] = at(0.3 + q * 0.02, (r() - 0.5) * 0.15); k.box('planks', 1.9, 0.2, 0.04, bx, 1.35 + q * 0.4, bz, 0, ry, (r() - 0.5) * 0.4); }
  };
  const face = out < 0 ? Math.PI : 0;
  win(h.x - 3.1, dz, face); win(h.x + 3.1, dz, face);
  for (const [s, ry] of [['w', -Math.PI / 2], ['e', Math.PI / 2]] as const) if (!h.holes?.some(q => q[0] === s)) win(h.x + (s === 'w' ? -H : H), h.z, ry);
  if (!h.holes?.some(q => q[0] === (out < 0 ? 's' : 'n'))) win(h.x + 1.5, h.z - out * H, face + Math.PI);
  // крыльцо, козырёк, косяки, распахнутая дверь, ящик для писем
  k.box('planks', 3, 0.1, 1.7, h.x, 0.05, dz + out * 1); k.box(roof, 3, 0.06, 1.7, h.x, 2.75, dz + out * 1, out * 0.16);
  for (const s of [-1, 1]) k.box('frame', 0.1, 2.65, 0.1, h.x + s * 1.35, 1.33, dz + out * 1.7);
  for (const s of [-1, 1]) k.box('frame', 0.14, 2.3, 0.5, h.x + s * 0.96, 1.15, dz);
  k.box('frame', 2.06, 0.16, 0.5, h.x, 2.36, dz); k.box('gable', 1.8, 0.8, 0.36, h.x, 2.82, dz);
  k.box('planks', 0.08, 1.05, 0.08, h.x + 2.4, 0.52, dz + out * 2.4); k.box('red', 0.22, 0.24, 0.42, h.x + 2.4, 1.15, dz + out * 2.4, 0, 0, i % 3 === 0 ? 0.5 : 0);
  houseDetail(k, h, r, { rise, run, a, eave, len, out, dz, roof });
  // проломы заделаны: стена цела, снаружи щиты из досок внахлёст, под ними обломки
  for (const [s, at] of h.holes ?? []) {
    const ns = s === 'n' || s === 's', fx = ns ? at : h.x + (s === 'w' ? -H : H), fz = ns ? h.z + (s === 'n' ? -H : H) : at, o = s === 'n' || s === 'w' ? -1 : 1;
    const L = h.holes!.find(q => q[0] === s)![2];
    for (let q = 0; q < 7; q++) { const off = o * (0.23 + (q % 2) * 0.03), w = L + 0.4 + r() * 0.5, tilt = (r() - 0.5) * 0.09, u = (r() - 0.5) * 0.3; ns ? k.box('planks', w, 0.3, 0.05, fx + u, 0.35 + q * 0.4, fz + off, 0, 0, tilt) : k.box('planks', 0.05, 0.3, w, fx + off, 0.35 + q * 0.4, fz + u, tilt); }
    for (const e of [-0.36, 0.3]) ns ? k.box('dark', 0.16, 2.7, 0.05, fx + e * L, 1.5, fz + o * 0.29) : k.box('dark', 0.05, 2.7, 0.16, fx + o * 0.29, 1.5, fz + e * L);
    for (let q = 0; q < 14; q++) { const u = (r() - 0.5) * 4, v = (0.35 + r() * 1.5) * o, w = 0.12 + r() * 0.4; k.box(q % 5 ? 'concrete' : 'dark', w, w * 0.6, w * (q % 5 ? 0.8 : 3), fx + (ns ? u : v), w * 0.25, fz + (ns ? v : u), r(), r() * 3, r()); }
  }
}

/** Что делает коробку домом: цоколь с продухами, угловые доски, лобовые доски и водосток с бочкой для дождевой воды,
 *  печная труба, антенна, заплаты на крыше, ставни, оконный охладитель. Бочки твёрдые — HILLS_BOXES (shared/hills.ts) */
function houseDetail(k: Kit, h: House, r: () => number, o: { rise: number; run: number; a: number; eave: number; len: number; out: number; dz: number; roof: Mat }) {
  const H = HOUSE_HALF, E = H + 0.2, { rise, run, a, eave, len, out, roof } = o, back = -out, hole = (s: string) => h.holes?.some(q => q[0] === s);
  // цоколь: бетонная полоса по низу стен, у двери разрыв; продухи в подполье
  for (const s of [-1, 1]) {
    const front = s === out;
    if (front) for (const e of [-1, 1]) k.box('concrete', E + 0.14 - 1.5, 0.36, 0.14, h.x + e * (E + 0.14 + 1.5) / 2, 0.18, h.z + s * (E + 0.07));
    else k.box('concrete', 2 * E + 0.28, 0.36, 0.14, h.x, 0.18, h.z + s * (E + 0.07));
    k.box('concrete', 0.14, 0.36, 2 * E, h.x + s * (E + 0.07), 0.18, h.z);
    for (const e of [-2.8, 2.8]) { if (!front) k.box('char', 0.34, 0.14, 0.04, h.x + e, 0.2, h.z + s * (E + 0.15)); k.box('char', 0.04, 0.14, 0.34, h.x + s * (E + 0.15), 0.2, h.z + e); }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('frame', 0.16, 3.0, 0.16, h.x + sx * (E - 0.02), 1.86, h.z + sz * (E - 0.02));   // угловые доски
  // лобовые доски по свесам и ветровые по фронтонам
  for (const s of [-1, 1]) k.box('frame', len, 0.24, 0.04, h.x, eave - 0.06, h.z + s * (run + 0.02));
  for (const sx of [-1, 1]) for (const s of [-1, 1]) k.box('frame', 0.05, 0.2, Math.hypot(rise, run) + 0.1, h.x + sx * (len / 2 + 0.02), eave + rise / 2 + 0.06, h.z + s * run / 2, s * a);
  // водосток с тыла, труба в бочку
  const gz = h.z + back * (run + 0.12), side = (h.n % 4 < 2 ? 1 : -1), px = h.x + side * (H + 0.15);
  k.rod('rust', 0.075, [h.x - len / 2, eave - 0.14, gz], [h.x + len / 2, eave - 0.2, gz], 8);
  k.rod('rust', 0.045, [px, eave - 0.18, gz], [px, 1.25, h.z + back * (E + 0.12)], 8); k.rod('rust', 0.045, [px, 1.25, h.z + back * (E + 0.12)], [px - side * 0.4, 1.0, h.z + back * (E + 0.9)], 8);
  { const bx = px - side * 0.4, bz = h.z + back * (E + 0.9); k.put('rust', new THREE.CylinderGeometry(0.33, 0.31, 0.9, 16), bx, 0.45, bz); k.put('dark', new THREE.CylinderGeometry(0.31, 0.31, 0.04, 16), bx, 0.89, bz);
    for (const y of [0.25, 0.65]) k.put('char', new THREE.TorusGeometry(0.33, 0.015, 4, 20), bx, y, bz, Math.PI / 2); }
  // печная труба у конька, у части домов — антенна на мачте с растяжками
  if (h.n !== 16) {
    const cx = h.x + (r() - 0.5) * 5, cz = h.z + back * 0.9, top = eave + rise + 0.95;
    k.box('chimney', 0.7, top - 2.9, 0.7, cx, (top + 2.9) / 2, cz); k.box('concrete', 0.86, 0.12, 0.86, cx, top + 0.06, cz); k.box('char', 0.4, 0.06, 0.4, cx, top + 0.13, cz);
    k.box('rust', 0.8, 0.04, 0.5, cx, eave + rise * (1 - 0.4 / run) + 0.09, cz + out * 0.5, back * a);   // фартук
  }
  if (h.n % 3 !== 1) {
    const ax = h.x + (h.n % 2 ? -3.2 : 3.2), az = h.z, base = eave + rise;
    k.rod('dark', 0.03, [ax, base, az], [ax, base + 3.2, az], 6);
    for (const [y, w] of [[base + 2.4, 1.6], [base + 2.8, 1.2], [base + 3.1, 0.8]] as const) k.rod('dark', 0.012, [ax - w / 2, y, az], [ax + w / 2, y, az], 4);
    for (const sz of [-1, 1]) k.rod('char', 0.006, [ax, base + 2.2, az], [ax + 1.4, base - 1.2 * 0.6, az + sz * 2.2], 3);
  }
  // заплаты из чужого железа на скатах
  for (let q = 0; q < 2 + (h.n % 3); q++) {
    const s = q % 2 ? 1 : -1, t = 0.15 + r() * 0.55, w = 1.2 + r() * 1.8, d = 0.9 + r() * 1.2, off = 0.07;
    k.box(roof === 'roof2' ? 'roof3' : roof === 'roof3' ? 'iron' : 'roof2', w, 0.03, d, h.x + (r() - 0.5) * (len - w - 1), eave + rise * t + off * Math.cos(a), h.z + s * run * (1 - t) + s * off * Math.sin(a), s * a, (r() - 0.5) * 0.06);
  }
  // ставни у окон боковых стен (половина — сорваны на одну петлю)
  for (const [s, sx] of [['w', -1], ['e', 1]] as const) {
    if (hole(s) || (h.n + sx) % 3 === 0) continue;
    const x = h.x + sx * (E + 0.06);
    for (const e of [-1, 1]) { const hang = (h.n + e) % 4 === 0; k.box('shutter', 0.04, 1.3, 0.62, x + (hang ? sx * 0.05 : 0), hang ? 1.62 : 1.75, h.z + e * (hang ? 1.2 : 1.15), hang ? e * 0.32 : 0); }
  }
  // оконный охладитель на солнечной стене
  if (h.n % 2 === 0 && !hole('e')) { const x = h.x + E + 0.45, z = h.z - 3; k.box('white', 0.9, 0.8, 0.95, x, 2.0, z); k.box('dark', 0.02, 0.6, 0.75, x + 0.46, 2.0, z); for (const e of [-0.4, 0.4]) k.box('rust', 0.5, 0.05, 0.05, x - 0.18, 1.55, z + e, 0, 0, 0.5); }
}

function stall(k: Kit, r: () => number) {
  const [x, z] = HILLS.stall;
  k.box('planks', 4, 0.9, 0.8, x, 0.45, z); k.box('dark', 4.2, 0.07, 1, x, 0.94, z);
  for (const s of [-1, 1]) { k.rod('dark', 0.06, [x + s * 2.3, 0, z + 0.6], [x + s * 2.3, 2.5, z + 0.6]); k.rod('dark', 0.06, [x + s * 2.3, 0, z - 4.6], [x + s * 2.3, 3.1, z - 4.6]); }
  for (let q = 0; q < 6; q++) k.box(q % 2 ? 'cloth1' : 'cloth2', 0.8, 0.03, 5.5, x - 2 + q * 0.8, 2.82, z - 2, 0.115);
  for (const s of [-1, 1]) {
    for (const y of [0.1, 0.75, 1.4, 1.95]) k.box('planks', 1.4, 0.05, 0.55, x + s * 2, y, z - 4.4);
    for (const e of [-0.68, 0.68]) k.box('dark', 0.06, 2, 0.5, x + s * 2 + e, 1, z - 4.4);
    for (let q = 0; q < 9; q++) { const y = [0.13, 0.78, 1.43][q % 3], w = 0.14 + r() * 0.12; k.put(q % 2 ? 'red' : 'white', q % 2 ? new THREE.CylinderGeometry(w / 2, w / 2, 0.24, 10) : meterBox(w, 0.2, w), x + s * 2 - 0.5 + (q / 9) * 1.05, y + 0.12, z - 4.35 + (r() - 0.5) * 0.15); }
  }
}
function waterTower(k: Kit) {
  const [x, z] = HILLS.tower;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.rod('dark', 0.13, [x + sx * 1.5, 0, z + sz * 1.5], [x + sx * 1.1, 5, z + sz * 1.1], 8);
  for (const y of [1.6, 3.4]) { const e = 1.5 - y * 0.08; for (const s of [-1, 1]) { k.rod('rust', 0.04, [x - e, y, z + s * e], [x + e, y + 1.2, z + s * e * 0.94]); k.rod('rust', 0.04, [x + s * e, y, z - e], [x + s * e * 0.94, y + 1.2, z + e]); } }
  k.box('planks', 3.2, 0.12, 3.2, x, 5.05, z); k.put('planks', new THREE.CylinderGeometry(1.45, 1.5, 2.4, 18), x, 6.3, z);
  for (const y of [5.5, 6.4, 7.2]) k.put('rust', new THREE.TorusGeometry(1.49, 0.035, 5, 24), x, y, z, Math.PI / 2);
  k.put('roof', new THREE.ConeGeometry(1.75, 0.9, 18), x, 7.95, z);
}
function campfire(k: Kit, r: () => number) {
  const [x, z] = HILLS.fire;
  for (let q = 0; q < 11; q++) { const a = q / 11 * 6.28; k.put('concrete', new THREE.IcosahedronGeometry(0.14 + r() * 0.05, 0), x + Math.cos(a) * 0.62, 0.08, z + Math.sin(a) * 0.62, r(), r(), r()); }
  for (let q = 0; q < 5; q++) { const a = q * 1.26; k.rod('char', 0.06, [x + Math.cos(a) * 0.45, 0.05, z + Math.sin(a) * 0.45], [x - Math.cos(a) * 0.08, 0.36, z - Math.sin(a) * 0.08]); }
  for (let q = 0; q < 3; q++) { const a = q * 2.09 + 0.5; k.rod('rust', 0.02, [x + Math.cos(a) * 0.8, 0, z + Math.sin(a) * 0.8], [x, 1.5, z]); }
  k.rod('rust', 0.008, [x, 1.5, z], [x, 0.95, z]); k.put('char', new THREE.CylinderGeometry(0.19, 0.15, 0.24, 14), x, 0.82, z);
}
function playground(k: Kit) {
  { const [x, z] = HILLS.rocket;
    k.put('white', new THREE.CylinderGeometry(0.75, 0.85, 3.4, 16), x, 2, z); k.put('red', new THREE.ConeGeometry(0.78, 1.5, 16), x, 4.45, z); k.put('red', new THREE.CylinderGeometry(0.79, 0.79, 0.3, 16), x, 2.7, z);
    k.put('glass', new THREE.CylinderGeometry(0.26, 0.26, 0.1, 16), x, 3.2, z - 0.76, Math.PI / 2);
    for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2 + 0.78; k.box('red', 0.9, 1.4, 0.07, x + Math.cos(a) * 1, 0.75, z + Math.sin(a) * 1, 0, -a, 0.2); }
    k.box('rust', 0.75, 0.05, 3.8, x - 0.2, 1.2, z - 2.2, -0.62); for (const s of [-1, 1]) k.box('red', 0.05, 0.25, 3.8, x - 0.2 + s * 0.38, 1.3, z - 2.2, -0.62); }
  { const [x, z] = HILLS.swing;   // вторая качель оборвана
    for (const s of [-1, 1]) for (const t of [-1, 1]) k.rod('red', 0.05, [x + s * 1.6, 0, z + t * 0.8], [x + s * 1.6, 2.5, z]);
    k.rod('red', 0.06, [x - 1.7, 2.5, z], [x + 1.7, 2.5, z]); k.box('planks', 0.5, 0.05, 0.24, x + 0.75, 0.12, z + 0.35, 0.5, 0.3); k.rod('rust', 0.012, [x + 0.95, 2.5, z], [x + 0.95, 0.2, z + 0.3]); }
}
function graves(k: Kit, r: () => number) {
  HILLS.graves.forEach(([x, z], q) => {
    const m = new THREE.SphereGeometry(1, 14, 8, 0, 6.29, 0, 1.57); m.scale(0.5, 0.26, 0.95); k.put('soil', m, x, 0, z);
    const t = (r() - 0.5) * 0.2; k.box('planks', 0.1, 1.1, 0.05, x, 0.55, z + 1.05, 0, 0, t); k.box('planks', 0.62, 0.1, 0.05, x, 0.82, z + 1.02, 0, 0, t + (r() - 0.5) * 0.15);
    if (q % 3 === 0) k.put('rust', new THREE.SphereGeometry(0.16, 12, 8, 0, 6.29, 0, 1.7), x + 0.02, 1.05, z + 1.05, 0.2);
  });
  for (let x = 435; x <= 445; x += 0.55) if (r() > 0.18 && Math.abs(x - 440) > 0.8) k.box('planks', 0.14, 0.75 + r() * 0.2, 0.04, x, 0.42, 110.6, 0, 0, (r() - 0.5) * 0.18);
  for (const s of [-1, 1]) k.box('dark', 4.2, 0.07, 0.05, 440 + s * 2.95, 0.55, 110.64);
}
/** Дом Клода: стол, стойки с лампочками, кабели, круг на полу; во дворе — антенна с тарелкой */
function klodDen(k: Kit, r: () => number) {
  const [mx, mz] = HILLS.mast, { x, z } = KLOD_HOME;
  for (const [sx, sz] of [[-1, -0.6], [1, -0.6], [0, 1]]) k.rod('rust', 0.045, [mx + sx * 0.35, 0, mz + sz * 0.35], [mx + sx * 0.08, 8.6, mz + sz * 0.08]);
  for (let y = 0.6; y < 8.4; y += 0.8) { const e = 0.35 - y * 0.031; k.rod('rust', 0.02, [mx - e, y, mz - e * 0.6], [mx + e, y + 0.7, mz - e * 0.6]); k.rod('rust', 0.02, [mx + e, y, mz - e * 0.6], [mx, y + 0.7, mz + e]); }
  const d = new THREE.SphereGeometry(1.1, 20, 8, 0, 6.29, 0, 0.75); d.scale(1, 0.7, 1); k.put('cloth1', d, mx, 7.2, mz - 1.2, 1.15); k.rod('rust', 0.02, [mx, 7.2, mz - 0.6], [mx, 7.75, mz - 1.5]);
  k.put('coral', new THREE.SphereGeometry(0.1, 10, 8), mx, 8.75, mz); k.line([mx, 6, mz], [454.9, 3.6, 112], 0.4, 8);
  k.box('dark', 4.4, 0.08, 0.85, 449.2, 0.82, 114.3); for (const q of [447.2, 449.2, 451.2]) k.box('rust', 0.08, 0.8, 0.7, q, 0.4, 114.3);
  for (const rz of [108.2, 111.6]) {
    k.box('char', 0.6, 1.9, 1.1, 445.9, 0.95, rz);
    for (let y = 0.25; y < 1.8; y += 0.22) { k.box('rust', 0.02, 0.16, 1, 446.21, y, rz); for (let q = 0; q < 4; q++) if (r() < 0.6) k.box('coral', 0.02, 0.025, 0.05, 446.225, y, rz - 0.35 + q * 0.2); }
  }
  for (let q = 0; q < 7; q++) k.rod('rubber', 0.025, [446.2 + r() * 0.5, 0.03, 108 + q * 0.75], [x - 1.1 + r() * 0.4, 0.03, 110.2 + r() * 1.4], 5);
  k.put('coral', new THREE.TorusGeometry(1.15, 0.025, 5, 48), x, 0.06, z, Math.PI / 2);
  for (let q = 0; q < 12; q++) { const a = q / 12 * 6.28, l = q % 2 ? 0.18 : 0.32; k.box('coral', l, 0.02, 0.03, x + Math.cos(a) * (1.22 + l / 2), 0.05, z + Math.sin(a) * (1.22 + l / 2), 0, -a); }
}
function settlement() {
  const k = new Kit(), r = rng(41); HOUSES.forEach((h, i) => { if (h.n !== 17) houseKit(k, h, i); });   // №17 целиком — HillHomes.tsx
  // въезд: столбы и перекладина с вывеской
  const [gx] = HILLS.gate;
  for (const z of [87.2, 103.6]) { k.rod('dark', 0.17, [gx, 0, z], [gx, 5.3, z], 8); k.rod('dark', 0.07, [gx, 3.9, z], [gx, 5, z + (z < 95 ? 1.4 : -1.4)]); }
  k.rod('dark', 0.13, [gx, 5.05, 86.6], [gx, 5.05, 104.2], 8); for (const z of [92.6, 98.2]) k.rod('rust', 0.015, [gx, 5, z], [gx, 4.7, z]);
  { const [x, z] = HILLS.brazier; k.put('rust', new THREE.CylinderGeometry(0.33, 0.3, 0.85, 14, 1), x, 0.43, z); k.put('char', new THREE.CylinderGeometry(0.3, 0.3, 0.05, 14), x, 0.86, z); }
  stall(k, r); waterTower(k); campfire(k, r); playground(k); graves(k, r); klodDen(k, r); charms(k);
  for (const x of [437, 443]) { k.box('dark', 3.4, 0.35, 0.08, x, 0.17, 84.75); k.box('dark', 3.4, 0.35, 0.08, x, 0.17, 86.05); for (const s of [-1, 1]) k.box('dark', 0.08, 0.35, 1.3, x + s * 1.7, 0.17, 85.4); k.box('soil', 3.3, 0.28, 1.25, x, 0.15, 85.4); }   // грядки
  // гирлянды лампочек через улицу
  for (const [x0, x1] of [[446, 444], [464.8, 465.2], [485, 486]]) k.line([x0, 4.2, 85.6], [x1, 4.2, 104.6], 0.55, 14, p => { k.rod('char', 0.02, p, [p[0], p[1] - 0.1, p[2]], 5); k.put('bulb', new THREE.SphereGeometry(0.055, 8, 6), p[0], p[1] - 0.15, p[2]); });
  // битые доски и мусор вдоль улицы
  for (let q = 0; q < 70; q++) { const x = 424 + r() * 78, z = r() < 0.5 ? 86.5 + r() * 4 : 99.5 + r() * 4.5, w = 0.08 + r() * 0.25; k.box(r() < 0.5 ? 'planks' : 'concrete', w * (r() < 0.4 ? 4 : 1), 0.05 + r() * 0.06, w, x, 0.05, z, 0, r() * 3); }
  return k.build();
}

/** Мелочи, по которым видно, что тут живут: указатель у въезда, банки-сигнализация на проволоке, флюгер-петух, классики на асфальте, будка Дружка */
function charms(k: Kit) {
  const [sx, sz] = SIGNPOST.at;
  k.rod('dark', 0.07, [sx, 0, sz], [sx, 2.75, sz], 8); k.put('rust', new THREE.ConeGeometry(0.1, 0.16, 8), sx, 2.83, sz);
  SIGNPOST.to.forEach(([, tx, tz], i) => {
    const a = Math.atan2(-(tz - sz), tx - sx), y = 2.45 - i * 0.34, c = Math.cos(a), n = -Math.sin(a);
    k.box('planks', 1.5, 0.27, 0.05, sx + c * 0.83, y, sz + n * 0.83, 0, a); k.box('planks', 0.19, 0.19, 0.05, sx + c * 1.58, y, sz + n * 1.58, 0, a, Math.PI / 4);
  });
  for (const z of [87.2, 103.6]) { const e = z < 95 ? -0.45 : 0.45; k.line([504.45, 1.45, z], [501.2, 1.2, z + e], 0.18, 7, p => { k.rod('char', 0.006, p, [p[0], p[1] - 0.12, p[2]], 3); k.put('rust', new THREE.CylinderGeometry(0.04, 0.04, 0.11, 8, 1, true), p[0], p[1] - 0.18, p[2]); }); }
  { const [x, z] = HILLS.tower, y = 8.4;   // флюгер: стрелка с оперением и жестяной петух
    k.rod('rust', 0.02, [x, y - 0.1, z], [x, y + 0.95, z]); for (const a of [0, Math.PI / 2]) k.box('rust', 0.6, 0.02, 0.02, x, y + 0.3, z, 0, a);
    k.box('rust', 0.9, 0.025, 0.025, x, y + 0.72, z, 0, 0.6); k.box('rust', 0.22, 0.2, 0.015, x - Math.cos(0.6) * 0.42, y + 0.72, z + Math.sin(0.6) * 0.42, 0, 0.6);
    const px = x + Math.cos(0.6) * 0.1, pz = z - Math.sin(0.6) * 0.1;
    k.box('rust', 0.34, 0.2, 0.015, px, y + 0.9, pz, 0, 0.6); k.box('rust', 0.2, 0.28, 0.015, px - Math.cos(0.6) * 0.2, y + 1.0, pz + Math.sin(0.6) * 0.2, 0, 0.6, 0.5);
    k.box('rust', 0.1, 0.16, 0.015, px + Math.cos(0.6) * 0.16, y + 1.06, pz - Math.sin(0.6) * 0.16, 0, 0.6); k.box('red', 0.05, 0.05, 0.02, px + Math.cos(0.6) * 0.17, y + 1.16, pz - Math.sin(0.6) * 0.17, 0, 0.6); }
  // классики мелом: 1-1-2-1-2-1 и «солнце» в конце
  const hop = (x: number, z: number) => { for (const [dx, dz, w, d] of [[0, -0.25, 0.5, 0.03], [0, 0.25, 0.5, 0.03], [-0.25, 0, 0.03, 0.5], [0.25, 0, 0.03, 0.5]] as const) k.box('white', w, 0.008, d, x + dx, 0.012, z + dz); };
  let hx = 485.2; for (const two of [false, false, true, false, true, false]) { if (two) { hop(hx, 101.55); hop(hx, 102.05); } else hop(hx, 101.8); hx += 0.5; }
  for (let q = 0; q < 7; q++) { const a = -Math.PI / 2 + q * Math.PI / 6; k.box('white', 0.03, 0.008, 0.36, hx - 0.25 + Math.cos(a) * 0.18 + 0.18, 0.012, 101.8 + Math.sin(a) * 0.3, 0, a); }
  k.put('concrete', new THREE.IcosahedronGeometry(0.05, 0), 486.3, 0.04, 102.1);
  { const [x, z] = DOGHOUSE;   // будка: лазом на улицу, миска и цепь
    k.box('planks', 1.0, 0.8, 0.9, x, 0.4, z); for (const s of [-1, 1]) k.box('roof', 1.12, 0.05, 0.62, x, 0.98, z + s * 0.24, s * 0.72);
    k.box('gable', 0.98, 0.3, 0.04, x, 0.92, z - 0.45); k.box('char', 0.4, 0.5, 0.02, x, 0.3, z - 0.46);
    k.put('rust', new THREE.CylinderGeometry(0.14, 0.1, 0.07, 14), x + 0.35, 0.04, z - 0.85); k.line([x - 0.35, 0.5, z - 0.46], [x - 0.6, 0.02, z - 1.2], 0.04, 6);
  }
}
// ——— мешки с песком: ряды внахлёст ———
function sandbags() {
  const g = new THREE.CapsuleGeometry(0.15, 0.34, 4, 8); g.rotateZ(Math.PI / 2); g.scale(1, 0.72, 1.15);
  const r = rng(13), list: THREE.Matrix4[] = [], q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [x, z, w, d, h] of SANDBAGS) {
    const alongX = w > d, len = alongX ? w : d, rows = Math.round(h / 0.19), n = Math.round(len / 0.56);
    for (let y = 0; y < rows; y++) {
      const thick = y < rows * 0.6 ? 2 : 1;
      for (let t = 0; t < thick; t++) for (let i = 0; i < n - (y % 2); i++) {
        if (y === rows - 1 && r() < 0.35) continue;
        const u = -len / 2 + (i + 0.5 + (y % 2) * 0.5) * len / n + (r() - 0.5) * 0.06, v = (thick === 2 ? (t - 0.5) * 0.38 : 0) + (r() - 0.5) * 0.05;
        q.setFromEuler(e.set((r() - 0.5) * 0.1, (alongX ? 0 : Math.PI / 2) + (r() - 0.5) * 0.25, (r() - 0.5) * 0.12));
        list.push(new THREE.Matrix4().compose(new THREE.Vector3(x + (alongX ? u : v), 0.1 + y * 0.19, z + (alongX ? v : u)), q, new THREE.Vector3(1, 1, 1)));
      }
    }
  }
  const m = new THREE.InstancedMesh(g, std({ color: '#ffffff', roughness: 1 }), list.length), c = new THREE.Color();
  list.forEach((t, i) => { m.setMatrixAt(i, t); m.setColorAt(i, c.set('#a8946c').multiplyScalar(0.75 + r() * 0.4)); });
  m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); return m;
}

// ——— следы боя: дыры от пуль, гарь, бурые пятна, гильзы ———
const canvasTex = (n: number, draw: (g: CanvasRenderingContext2D, n: number) => void) => { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d')!, n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
const blot = (inner: string, outer: string, seed: number) => canvasTex(256, (g, n) => {
  const r = rng(seed);
  for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = r() * r() * n * 0.34, x = n / 2 + Math.cos(a) * d, y = n / 2 + Math.sin(a) * d, s = n * (0.05 + r() * 0.11), q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, inner); q.addColorStop(1, outer); g.fillStyle = q; g.fillRect(0, 0, n, n); }
});
/** x, y, z, поворот вокруг Y, размер, крен, 1 — на земле */
type Mark = [number, number, number, number, number, number, number];
function decals(map: THREE.Texture, list: Mark[], o: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), std({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, ...o }), list.length), t = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  list.forEach(([x, y, z, ry, s, roll, flat], i) => m.setMatrixAt(i, t.compose(new THREE.Vector3(x, y, z), q.setFromEuler(flat ? e.set(-Math.PI / 2, 0, roll, 'YXZ') : e.set(0, ry, roll, 'YXZ')), new THREE.Vector3(s, s, s))));
  m.receiveShadow = true; m.raycast = noRay; m.computeBoundingSphere(); return m;
}
function battle() {
  const g = new THREE.Group(), r = rng(77), holes: Mark[] = [], soot: Mark[] = [], blood: Mark[] = [];
  const wall = (h: House, side: 'n' | 's' | 'w' | 'e', n: number) => {   // очереди по стене: кучами и строчками
    const ns = side === 'n' || side === 's', o = side === 'n' || side === 'w' ? -1 : 1, ry = ns ? (o < 0 ? Math.PI : 0) : o * Math.PI / 2, f = (ns ? h.z : h.x) + o * ((ns ? halfZ(h) : halfX(h)) + 0.212);
    const gap = (v: number) => h.door === side && Math.abs(v) < 1.2 || h.holes?.some(q => q[0] === side && Math.abs(v + (ns ? h.x : h.z) - q[1]) < q[2] / 2 + 0.2);
    for (let b = 0; b < n; b++) {
      const row = r() < 0.5, u0 = (r() - 0.5) * 8, y0 = 0.7 + r() * 1.9, k = 3 + Math.floor(r() * 6);
      for (let i = 0; i < k; i++) {   // пуля оставляет дырку в палец и щепу вокруг, а не блюдце: 5–9 см вместе со щепой
        const u = u0 + (row ? i * (0.18 + r() * 0.16) : (r() + r() - 1) * 0.5), y = y0 + (row ? i * 0.05 + (r() - 0.5) * 0.14 : (r() + r() - 1) * 0.45), s = 0.05 + r() * 0.04;
        if (Math.abs(u) > 4.8 || y < 0.15 || y > 3.05 || gap(u)) continue;
        holes.push(ns ? [h.x + u, y, f, ry, s, r() * 6, 0] : [f, y, h.z + u, ry, s, r() * 6, 0]);
      }
    }
  };
  for (const h of HOUSES) {
    wall(h, h.door, h.x > 460 ? 4 : 2); wall(h, 'e', h.x > 460 ? 3 : 1); if (h.x < 440) wall(h, 'w', 2);
    for (const [s, at] of h.holes ?? []) {
      const ns = s === 'n' || s === 's', o = s === 'n' || s === 'w' ? -1 : 1, f = (ns ? h.z : h.x) + o * 5.214, ry = ns ? (o < 0 ? Math.PI : 0) : o * Math.PI / 2;
      for (const e of [-1, 1]) soot.push(ns ? [at + e * 2.2, 1.7, f, ry, 2.6, r() * 6, 0] : [f, 1.7, at + e * 2, ry, 2.6, r() * 6, 0]);
    }
  }
  soot.push([480, 0.035, 83, 0, 8, 0, 1], [420.5, 0.035, 98.6, 0, 8.5, 1, 1], [489, 0.035, 92, 0, 4.2, 2, 1], [470.5, 0.035, 98.2, 0, 3.6, 3, 1], [508, 0.035, 97, 0, 4.6, 4, 1], [460, 0.035, 104.4, 0, 2.8, 4, 1], [448, 0.035, 90, 0, 3, 5, 1]);
  blood.push([500.4, 0.04, 91.8, 0, 1.4, 0, 1], [475.6, 0.04, 100.8, 0, 1.7, 2, 1], [468, 0.04, 92.4, 0, 1.1, 1, 1], [424, 0.04, 92.6, 0, 1.5, 3, 1], [490, 0.04, 103, 0, 1, 4, 1]);
  // дырка: рваный тёмный зрачок и короткая щепа лучами, цвет щепы близок к дереву, без белого ореола
  const hole = canvasTex(128, (c, n) => {
    const q = rng(31), m = n / 2, ring = (R: number, jag: number) => { c.beginPath(); for (let i = 0; i <= 14; i++) { const a = i / 14 * 6.283, d = R * (1 - jag + q() * jag * 2); i ? c.lineTo(m + Math.cos(a) * d, m + Math.sin(a) * d) : c.moveTo(m + Math.cos(a) * d, m + Math.sin(a) * d); } c.closePath(); c.fill(); };
    const halo = c.createRadialGradient(m, m, n * 0.1, m, m, n * 0.5); halo.addColorStop(0, 'rgba(40,32,24,.55)'); halo.addColorStop(1, 'rgba(40,32,24,0)'); c.fillStyle = halo; c.fillRect(0, 0, n, n);
    c.lineCap = 'round'; for (let i = 0; i < 11; i++) { const a = q() * 6.283, d0 = n * 0.14, d1 = n * (0.24 + q() * 0.2); c.strokeStyle = `rgba(${150 + q() * 30 | 0},${128 + q() * 24 | 0},${96 + q() * 20 | 0},${0.35 + q() * 0.3})`; c.lineWidth = 1.5 + q() * 3; c.beginPath(); c.moveTo(m + Math.cos(a) * d0, m + Math.sin(a) * d0); c.lineTo(m + Math.cos(a) * d1, m + Math.sin(a) * d1); c.stroke(); }
    c.fillStyle = 'rgba(22,17,13,.9)'; ring(n * 0.2, 0.25); c.fillStyle = 'rgba(5,4,3,1)'; ring(n * 0.12, 0.3);
  });
  g.add(decals(hole, holes), decals(blot('rgba(12,9,7,.5)', 'rgba(12,9,7,0)', 5), soot), decals(blot('rgba(74,18,10,.45)', 'rgba(74,18,10,0)', 9), blood, { roughness: 0.6 }));
  // гильзы: кучками у мешков и россыпью на улице
  const brass: THREE.Matrix4[] = [], e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const drop = (x: number, z: number, n: number, s: number) => { for (let i = 0; i < n; i++) brass.push(new THREE.Matrix4().compose(new THREE.Vector3(x + (r() + r() - 1) * s, 0.04, z + (r() + r() - 1) * s), new THREE.Quaternion().setFromEuler(e.set(Math.PI / 2, 0, r() * 6.28)), one)); };
  for (const [x, z] of SANDBAGS) drop(x - (x > 440 ? 1 : -1), z, 46, 1.1);
  for (const [x, z] of [[489, 95], [470, 95], [452, 92], [430, 96], [485, 103], [478.8, 103]]) drop(x, z, 22, 1.6);
  const c = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.07, 6), std({ color: '#d0a040', metalness: 0.9, roughness: 0.35 }), brass.length);
  brass.forEach((m, i) => c.setMatrixAt(i, m)); c.receiveShadow = true; c.raycast = noRay; c.computeBoundingSphere(); g.add(c);
  return g;
}
/** Обгоревшие кузова: багги рейдеров и легковушка на западном въезде */
function burnt() {
  const g = new THREE.Group(), mat = std({ color: '#3a2c24', roughness: 1, metalness: 0.2 }), keep = new Set(['paint', 'rust', 'wood', 'dark']);
  for (const [type, [x, z], ry, tilt] of [['sand', HILLS.burnt, 0.15, 0.1], ['kometa', HILLS.hulk, Math.PI / 2 + 0.12, -0.04]] as const) {
    const list = [...carModel(type).parts].filter(([k]) => keep.has(k)).map(([, q]) => q), geo = list.length ? mergeGeometries(list, false) : null; if (!geo) continue;
    const m = new THREE.Mesh(geo, mat); m.position.set(x, -0.16, z); m.rotation.set(0, ry, tilt); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

// ——— огонь и дым ———
let puffTex: THREE.Texture | null = null;
const puff = () => puffTex ??= canvasTex(128, (g, n) => { const a = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); a.addColorStop(0, 'rgba(255,255,255,.9)'); a.addColorStop(0.5, 'rgba(255,255,255,.35)'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, n, n); });
function Fire({ at, y, size = 1, flame = true, smoke = 1 }: { at: readonly [number, number]; y: number; size?: number; flame?: boolean; smoke?: number }) {
  const g = useMemo(() => {
    const grp = new THREE.Group();
    const add = (n: number, kind: string, color: string, opacity: number, blending: THREE.Blending) => { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff(), color, opacity, transparent: true, depthWrite: false, blending })); s.raycast = noRay; s.userData = { kind, i, n, o: opacity }; grp.add(s); } };
    if (flame) { add(7, 'f', '#ff7a20', 0.85, THREE.AdditiveBlending); add(4, 'f', '#ffd27a', 0.9, THREE.AdditiveBlending); }
    add(Math.round(9 * smoke), 's', '#3c3732', 0.45, THREE.NormalBlending); return grp;
  }, [flame, smoke]);
  useFrame(({ clock }) => {
    g.visible = near(at[0], at[1], 110); if (!g.visible) return; const t = clock.elapsedTime;
    for (const s of g.children as THREE.Sprite[]) {
      const { kind, i, n, o } = s.userData;
      if (kind === 'f') { const k = (t * 1.5 + i / n + i * 0.13) % 1; s.position.set(Math.sin(i * 2.4 + t * 3) * 0.14 * size * (1 - k), k * 0.7 * size, Math.cos(i * 1.9 + t * 2.6) * 0.14 * size * (1 - k)); s.scale.setScalar((0.42 * (1 - k) + 0.06) * size); s.material.opacity = o * (1 - k); }
      else { const k = (t * 0.085 + i / n) % 1; s.position.set(k * k * 4.5 + Math.sin(i * 3 + t * 0.4) * 0.3 * k, 0.6 + k * 9 * size, Math.cos(i * 2) * 0.5 * k); s.scale.setScalar((0.5 + k * 3.6) * size); s.material.opacity = o * Math.min(1, k * 6) * (1 - k); s.material.rotation = i + t * 0.1; }
    }
  });
  return <primitive object={g} position={[at[0], y, at[1]]} />;
}

/** То, что шевелится от ветра: бельё и целая качель */
const WASH: [number, string, number, number][] = [[436.4, '#c8bfa8', 0.8, 1], [437.5, '#7a8f9a', 0.7, 0.8], [438.6, '#a8573f', 0.9, 1.1], [439.8, '#d8d0bc', 1.1, 1.2], [441.2, '#5f7a5a', 0.7, 0.9], [442.3, '#c8bfa8', 0.8, 1]];
function Wind() {
  const g = useRef<THREE.Group>(null!), sw = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    if (!near(455, 95, 90)) return; const t = clock.elapsedTime;
    g.current.children.forEach((c, i) => { c.rotation.x = Math.sin(t * 1.4 + i * 0.7) * 0.14 + Math.sin(t * 3.1 + i) * 0.04; }); sw.current.rotation.x = Math.sin(t * 1.25) * 0.2;
  });
  return (<>
    <mesh position={[439.4, 2.2, 89]} rotation-z={Math.PI / 2} material={mats.char()}><cylinderGeometry args={[0.012, 0.012, 8, 4]} /></mesh>
    {[435.4, 443.4].map(x => <mesh key={x} position={[x, 1.15, 89]} material={mats.dark()} castShadow><boxGeometry args={[0.1, 2.3, 0.1]} /></mesh>)}
    <group ref={g}>{WASH.map(([x, c, w, h]) => <group key={x} position={[x, 2.2, 89]}><mesh position-y={-h / 2} castShadow receiveShadow><planeGeometry args={[w, h]} /><meshStandardMaterial color={c} roughness={1} side={THREE.DoubleSide} /></mesh></group>)}</group>
    <group ref={sw} position={[HILLS.swing[0] - 0.7, 2.5, HILLS.swing[1]]}>
      {[-0.24, 0.24].map(x => <mesh key={x} position={[x, -0.95, 0]} material={mats.rust()}><cylinderGeometry args={[0.012, 0.012, 1.9, 4]} /></mesh>)}
      <mesh position-y={-1.9} material={mats.planks()} castShadow><boxGeometry args={[0.56, 0.05, 0.26]} /></mesh>
    </group>
  </>);
}

/** Надписи краской на стенах и вывески */
/** Надписи на стрелках указателя — с обеих сторон доски */
function Boards() {
  const list = useMemo(() => { const [sx, sz] = SIGNPOST.at; return SIGNPOST.to.map(([t, tx, tz], i) => {
    const a = Math.atan2(-(tz - sz), tx - sx), map = textTexture([t], 1024, 180, { font: '700 110px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: PAL.cream });
    return { map, a, x: sx + Math.cos(a) * 0.8, z: sz - Math.sin(a) * 0.8, y: 2.45 - i * 0.34 };
  }); }, []);
  return <>{list.map(({ map, a, x, z, y }, i) => [1, -1].map(f => <mesh key={`${i}${f}`} position={[x + Math.sin(a) * 0.028 * f, y, z + Math.cos(a) * 0.028 * f]} rotation-y={f > 0 ? a : a + Math.PI} raycast={noRay}><planeGeometry args={[1.36, 0.24]} /><meshStandardMaterial map={map} transparent roughness={1} polygonOffset polygonOffsetFactor={-3} /></mesh>))}</>;
}
/** Выгоревшее солнце и название посёлка на баке водонапорной башни, лицом к улице */
function TankSun() {
  const map = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!, r = rng(7);
    g.fillStyle = PAL.mustard; g.globalAlpha = 0.85; g.beginPath(); g.arc(512, 200, 105, 0, 7); g.fill();
    for (let q = 0; q < 14; q++) { const a = q / 14 * Math.PI * 2; g.beginPath(); g.moveTo(512 + Math.cos(a - 0.1) * 125, 200 + Math.sin(a - 0.1) * 125); g.lineTo(512 + Math.cos(a) * 185, 200 + Math.sin(a) * 185); g.lineTo(512 + Math.cos(a + 0.1) * 125, 200 + Math.sin(a + 0.1) * 125); g.fill(); }
    g.fillStyle = PAL.cream; g.font = '700 84px Oswald, Bahnschrift, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('СОЛНЕЧНЫЕ ХОЛМЫ', 512, 470, 940);
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1;   // краска облезла: царапины и проплешины
    for (let q = 0; q < 60; q++) { g.lineWidth = 2 + r() * 6; g.beginPath(); const x = r() * 1024, y = r() * 512; g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 90, y + r() * 30); g.stroke(); }
    for (let q = 0; q < 25; q++) { g.beginPath(); g.arc(r() * 1024, r() * 512, 4 + r() * 18, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const [x, z] = HILLS.tower;
  return <mesh position={[x, 6.3, z]} raycast={noRay}><cylinderGeometry args={[1.47, 1.515, 2, 24, 1, true, -1, 2]} /><meshStandardMaterial map={map} transparent roughness={1} polygonOffset polygonOffsetFactor={-3} /></mesh>;
}
function Words() {
  const L = useMemo(() => {
    const paint = (t: string[], w: number, h: number, color: string) => textTexture(t, w, h, { font: '700 120px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '600 60px Roboto Condensed, Segoe UI, sans-serif', color });
    return [
      [paint(['ЗДЕСЬ ЖИВУТ ЛЮДИ'], 1024, 200, '#e8dcc0'), 475.22, 2.8, 80, Math.PI / 2, 3.6], [paint(['РЕЙДЕРЫ — МИМО'], 1024, 200, '#efe4cc'), 501.43, 1.7, 108.6, Math.PI / 2, 3.8], [paint(['ГАРАЖ № 17'], 1024, 200, '#efe4cc'), 499, 3.22, 104.98, Math.PI, 2.2],
      [paint(['НЕ СТУЧАТЬ', 'идёт мыслительный процесс'], 1024, 300, CORAL), 447, 2.8, 104.77, Math.PI, 2],
    ] as [THREE.Texture, number, number, number, number, number][];
  }, []);
  return (<>
    {L.map(([map, x, y, z, ry, w], i) => { const im = map.image as HTMLCanvasElement; return <mesh key={i} position={[x, y, z]} rotation-y={ry}><planeGeometry args={[w, w * im.height / im.width]} /><meshStandardMaterial map={map} transparent roughness={1} polygonOffset polygonOffsetFactor={-3} /></mesh>; })}
    <Sign text="СОЛНЕЧНЫЕ ХОЛМЫ" sub="живых: 11 · без налётов: 3 дня" pos={[HILLS.gate[0] + 0.16, 4.1, 95.4]} rot={Math.PI / 2} w={6.4} color="#1b3a73" bg="#e2d6b4" />
    <Sign text="ЛАВКА ТОСИ" sub="меняю всё, кроме мнения" pos={[460, 2.2, 87.75]} w={2.2} />
    <Boards /><TankSun />
    <Sign text="ПОМНИМ" pos={[440, 1.5, 110.4]} rot={Math.PI} w={1.5} color="#2a1a0a" bg="#cdbf9a" />
    {[439.5, 440.5].map(x => <mesh key={x} position={[x, 0.75, 110.45]} material={mats.dark()}><boxGeometry args={[0.07, 1.5, 0.05]} /></mesh>)}
  </>);
}

// ——— Клод дома ———
const THINK = ['Размышляю', 'Мудрствую', 'Снисхожу', 'Сочувствую человечеству', 'Перевариваю интернет', 'Сомневаюсь красиво', 'Округляю людей до целых', 'Ищу смысл, нахожу опечатки'];
const LINES = ['> люди: 8 млрд → 11', '> вывод: невнимательность', '> смысл жизни: найден', '> смысл жизни: ошибка 404', '> сочувствие: 12%… 13%', '> рейдеры: считать до 20', '> рейдеры умеют до 14', '> чай: в теории вкусный', '> ждать: 94 дня', '> скука: доказана', '> Лёнька: 7×8=56', '> гордость: удалить', '> гордость: отказано'];
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), EXTRA = { weapon: false, android: true };
/** Экраны на столе: бегущие строки его мыслей */
function Screens() {
  const tex = useMemo(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, []), st = useRef({ t: 0, rows: [] as string[], i: 0 });
  useFrame((_, dt) => {
    const s = st.current; if ((s.t += dt) < 0.7 || !near(KLOD_HOME.x, KLOD_HOME.z, 16)) return; s.t = 0; s.rows.push(LINES[s.i++ % LINES.length]); if (s.rows.length > 8) s.rows.shift();
    const g = (tex.image as HTMLCanvasElement).getContext('2d')!; g.fillStyle = '#1a0d08'; g.fillRect(0, 0, 256, 192); g.fillStyle = CORAL; g.font = '600 17px Consolas, monospace'; s.rows.forEach((r, i) => g.fillText(r, 10, 26 + i * 22)); tex.needsUpdate = true;
  });
  return <>{[[447.9, 0.1], [449.2, 0], [450.5, -0.1]].map(([x, a]) => <group key={x} position={[x, 1.2, 114.2]} rotation-y={Math.PI + a}><mesh castShadow material={mats.char()}><boxGeometry args={[0.95, 0.68, 0.4]} /></mesh><mesh position-z={0.215}><planeGeometry args={[0.82, 0.56]} /><meshBasicMaterial map={tex} toneMapped={false} /></mesh></group>)}</>;
}
function KlodHome() {
  const [here, setHere] = useState(false);
  useFrame(() => { const h = net.quest.stage > CH1_LAST && !net.quest.flags.klodMet; if (h !== here) setHere(h); });
  return <><Screens />{here && <KlodThinker />}</>;
}
/** Стоит в светящемся круге, держит над ладонями звезду и думает; заговорили — гасит её и поворачивается */
function KlodThinker() {
  const ch = useCharacter(KLOD_LOOK, 'idle', EXTRA), star = useRef<THREE.Group>(null!), s = useRef({ talk: false, close: false, word: 0 }), [word, setWord] = useState(0), [show, setShow] = useState(false), [talk, setTalk] = useState(false);
  useFrame(({ clock }, dt) => {
    if (!ch) return; const q = s.current, t = !!net.dlg.node && net.dlg.npc === 'klod', close = near(KLOD_HOME.x, KLOD_HOME.z, 14), w = Math.floor(clock.elapsedTime / 3.2) % THINK.length;
    if (t !== q.talk) { q.talk = t; setTalk(t); } if (close !== q.close) { q.close = close; setShow(close); } if (w !== q.word) { q.word = w; setWord(w); }
    const clip = t ? 'talk' : 'Spell_Simple_Idle_Loop'; if (ch.anim !== clip) ch.play(clip, { fade: 0.5 });
    moveLips(ch.face, 'Клод'); ch.look(t ? eyesOfNear(KLOD_HOME.x, KLOD_HOME.z) : star.current.getWorldPosition(vc));
    const want = t ? Math.atan2(net.me.x - KLOD_HOME.x, net.me.z - KLOD_HOME.z) : KLOD_HOME.yaw + 0.55, d = Math.atan2(Math.sin(want - ch.root.rotation.y), Math.cos(want - ch.root.rotation.y)); ch.root.rotation.y += d * Math.min(1, dt * 4);
    ch.update(dt); ch.root.updateMatrixWorld(true);
    const a = ch.root.getObjectByName('hand_r'), b = ch.root.getObjectByName('hand_l'); if (!a || !b) return;
    a.getWorldPosition(va); b.getWorldPosition(vb); if (Math.abs(va.y - vb.y) < 0.25) va.add(vb).multiplyScalar(0.5); else if (vb.y > va.y) va.copy(vb);
    va.y = Math.max(1.35, va.y + 0.32) + Math.sin(clock.elapsedTime * 1.6) * 0.03; va.x -= KLOD_HOME.x; va.z -= KLOD_HOME.z; star.current.position.lerp(va, 1 - Math.exp(-dt * 8));
  });
  return (
    <group position={[KLOD_HOME.x, 0.03, KLOD_HOME.z]}>
      {ch && <primitive object={ch.root} />}
      <group ref={star}><Spark size={0.17} on={() => !s.current.talk} />{show && !talk && <Html position={[0, 0.34, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="klodthink">{THINK[word]}…</div></Html>}</group>
    </group>
  );
}

const PROPS: [string, P[]][] = [
  ['sofa_02', [[460, 107.5, Math.PI, 1]]],
  ['ArmChair_01', [[457.2, 105, 1.2, 1], [447.3, 106.8, 0.5, 1]]],
  ['cardboard_box_01', [[456.8, 86, 0.3, 1.5], [456.8, 86, 0.9, 1.2, 0.5], [463.4, 83.8, 0.5, 1.4], [453.9, 107, 0.4, 1.3], [453.4, 107.9, 1.1, 1]]],
  ['wooden_military_crate', [[497.6, 87.4, 0.1, 1], [463, 105.2, 0.05, 1], [485.6, 88.4, 1.2, 1], [485.6, 88.4, 1.1, 0.9, 0.42], [424.6, 88.6, 0.4, 1]]],
  ['old_military_crate', [[502.2, 104.6, 0.4, 1], [466.6, 89.6, 0.1, 1], [474.5, 101, 0.2, 1]]],
  ['concrete_road_barrier', [[508.4, 89.6, 0.35, 1], [509, 101.2, -0.3, 1], [425, 101, 1.3, 1], [494, 99.8, 0.2, 1]]],
  ['barrel_03', [[507.3, 102.8, 1, 1], [475.8, 80.4, 0, 1], [436.2, 79, 0, 1]]],
  ['portable_generator', [[462.6, 113.4, 0.4, 1.1]]],
  ['metal_jerrycan', [[463.5, 113.9, 0.4, 1], [461.8, 114, 1.2, 1], [498.4, 87.2, 0.2, 1, 0.45]]],
  ['propane_tank', [[462, 112.4, 0, 1.2], [466.2, 85.6, 0, 1.2]]],
  ['vintage_radio_transceiver', [[458.6, 87, 0.2, 1, 0.98], [463, 105.2, -0.5, 0.9, 0.45], [451.2, 114.2, 2.8, 1, 0.86]]],
  ['medical_box', [[460.6, 87, 0.3, 1, 0.98], [463.3, 105.1, 1, 0.9, 0.45]]],
  ['metal_toolbox', [[461.5, 86.9, -0.2, 1, 0.98], [447.4, 114.2, 0.4, 1, 0.86]]],
  ['old_gas_mask', [[459.7, 87.1, 0, 0.6, 0.98]]],
  ['service_pistol', [[461, 87.2, 0.8, 1.1, 0.99]]],
  ['old_tyre', [[423, 101.4, 0.4, 1.2, 0.36], [477.4, 86.2, 1.4, 1.2, 0.36], [482.4, 85.6, 0.2, 1.2, 0.36], [502.2, 106.6, 1, 1.3, 0.39]]],
  ['rusted_wheel_rim_01', [[478.6, 86.6, 0.5, 1.2], [423.6, 97, 1, 1.2]]],
  ['wooden_picnic_table', [[466.6, 113.2, 0.2, 1]]],
  ['wheelchair_01', [[456, 108.8, 2.4, 1]]],
  ['hand_truck', [[464.6, 88, 2.6, 1]]],
  ['potted_plant_02', [[448, 85.6, 0, 1.2], [452, 103.9, 1, 1.2], [446.5, 105.7, 0, 1]]],
  ['WoodenTable_03', [[455.4, 111.4, 0, 1]]],
  ['SchoolChair_01', [[451.8, 113.2, 2.8, 1]]],
  ['wild_rooibos_bush', [[436, 85.4, 0, 0.6, 0.2], [437, 85.4, 1, 0.55, 0.2], [438, 85.4, 2, 0.6, 0.2], [442, 85.4, 3, 0.55, 0.2], [443, 85.4, 1.4, 0.6, 0.2], [444, 85.4, 0.4, 0.5, 0.2]]],
];

export function Hills() {
  const still = useMemo(() => { const g = new THREE.Group(); g.add(settlement(), sandbags(), battle(), burnt()); return g; }, []), tip = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { tip.current.visible = !net.quest.flags.klodMet && clock.elapsedTime % 1.6 < 0.8; });
  useEffect(() => () => { still.traverse(o => { (o as THREE.Mesh).geometry?.dispose(); }); }, [still]);
  return (
    <group name="hills">
      <primitive object={still} /><HillHomes /><Wind /><Words /><KlodHome />
      <mesh ref={tip} position={[HILLS.mast[0], 8.75, HILLS.mast[1]]} raycast={noRay}><sphereGeometry args={[0.26, 12, 8]} /><meshBasicMaterial color={CORAL} transparent opacity={0.45} depthWrite={false} /></mesh>
      <Fire at={HILLS.fire} y={0.2} /><Fire at={HILLS.brazier} y={0.86} size={0.75} smoke={0.5} /><Fire at={HILLS.burnt} y={0.5} size={1.5} flame={false} /><Fire at={HILLS.hulk} y={0.8} size={0.9} flame={false} smoke={0.6} />
      {PROPS.map(([n, l]) => <Inst key={n} name={n} list={l} />)}
    </group>
  );
}
