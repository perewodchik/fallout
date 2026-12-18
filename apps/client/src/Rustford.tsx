// Ржавый Брод: две старые баржи у моста, кран над мэрией, каюты с дверями и обстановкой, салун внутри, хлам на настиле.
// Где что стоит и обо что упираешься — packages/shared/src/rustford.ts; сам мост, ворота и прилавки — Surface.tsx
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BARGES, RUST_CHAIRS, RUST_BEDS, RUST_DOOR, RUST_ROOMS, rustDoorAt, type RustRoom } from '@db/shared';
import { Build, Static, type Mat } from './Vault';
import { Inst, Sign } from './Surface';
import { on } from './Points';
import { net } from './net';
import { build } from './build';
import { cafe, decks } from './RustDecks';

const H = Math.PI / 2;
type P5 = [number, number, number?, number?, number?];
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };

// ——— корпуса ———
/** Корпус баржи: прямые борта, острый нос на север, срезанная корма. Ватерлиния — −0,55, под водой — ещё полтора метра железа */
function hull(b: Build, i: number) {
  const { x0, x1, z0, z1, gz } = BARGES[i], w = x1 - x0, cx = (x0 + x1) / 2, bow = 9, paint: Mat = i ? 'teal' : 'red';
  const s = new THREE.Shape(); s.moveTo(-w / 2, -z1); s.lineTo(w / 2, -z1); s.lineTo(w / 2, -z0); s.quadraticCurveTo(w / 2, -z0 + bow * 0.6, 0, -z0 + bow); s.quadraticCurveTo(-w / 2, -z0 + bow * 0.6, -w / 2, -z0); s.closePath();
  const slab = (m: Mat, y: number, h: number, k: number) => b.add(m, new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 10 }).scale(k, 1 + (k - 1) * 0.25, 1), [cx, y, (k - 1) * 0.25 * z1], [-H, 0, 0]);
  slab('rust', -2.1, 1.7, 1); slab(paint, -0.4, 0.36, 1.012); slab('deck', -0.04, 0.035, 0.995);
  for (const y of [-0.12, -0.46]) for (const x of [x0, x1]) b.box('rust', x, y, (z0 + z1) / 2, 0.28, 0.1, z1 - z0);   // привальный брус
  for (let k = 0; k < 26; k++) for (const x of [x0, x1]) { const z = z0 + 1 + hash(k, x) * (z1 - z0 - 2), h = 0.2 + hash(k, x + 3) * 0.5; b.box('rust', x, hash(k, x + 5) < 0.5 ? 0.84 - h / 2 : -0.25, z, 0.11, h, 0.5 + hash(k, x + 9) * 1.8); }   // ржавые подтёки по бортам
  // фальшборт со стойками; у трапа — проём
  const inner = i ? x0 : x1, outer = i ? x1 : x0, rail = (x: number, a: number, c: number) => { const l = c - a, n = Math.max(1, Math.round(l / 2.4)); b.box(paint, x, 0.42, (a + c) / 2, 0.08, 0.84, l).box('rust', x, 0.88, (a + c) / 2, 0.2, 0.08, l); for (let k = 0; k <= n; k++) b.box('rust', x + (x < cx ? 0.14 : -0.14), 0.4, a + l * k / n, 0.2, 0.8, 0.07); };
  rail(outer, z0, z1); rail(inner, z0, gz - 2); rail(inner, gz + 2, z1); b.box(paint, cx, 0.42, z1, w, 0.84, 0.08).box('rust', cx, 0.88, z1, w, 0.08, 0.2);
  for (const k of [-1, 1]) {   // нос: борта сходятся и поднимаются
    const pts = [[w / 2, 0], [w / 2 * 0.93, bow * 0.32], [w / 2 * 0.72, bow * 0.62], [w / 2 * 0.4, bow * 0.86], [0, bow]];
    for (let q = 0; q < 4; q++) { const [ax, az] = pts[q], [bx, bz] = pts[q + 1], l = Math.hypot(bx - ax, bz - az), h = 1.75 + q * 0.16; b.box(paint, cx + k * (ax + bx) / 2, h / 2, z0 - (az + bz) / 2, 0.09, h, l + 0.06, [0, k * Math.atan2(ax - bx, bz - az), 0]).box('rust', cx + k * (ax + bx) / 2, h, z0 - (az + bz) / 2, 0.2, 0.08, l + 0.08, [0, k * Math.atan2(ax - bx, bz - az), 0]); }
    b.cyl('black', cx + k * 5.2, -0.6, z0 - 6.6, 0.34, 0.2, [H, 0, 0]).cyl('rust', cx + k * 5.2, -1.4, z0 - 6.8, 0.05, 1.8).box('rust', cx + k * 5.2, -2.1, z0 - 6.8, 1.2, 0.16, 0.16);   // клюзы и якоря
  }
  // палуба: сварные швы, заплаты настила, кнехты с канатами, покрышки-кранцы
  for (let z = z0 + 3; z < z1; z += 3) b.box('dark', cx, 0.004, z, w - 0.3, 0.006, 0.04); for (let x = x0 + 4; x < x1; x += 4) b.box('dark', x, 0.004, (z0 + z1) / 2, 0.04, 0.006, z1 - z0 - 0.3);
  for (let k = 0; k < 12; k++) { const x = x0 + 2 + hash(k, i) * (w - 4), z = z0 + 2 + hash(k, i + 7) * (z1 - z0 - 4); b.box('rust', x, 0.004 + k * 0.0005, z, 1.2 + hash(k, 3) * 1.6, 0.012, 0.9 + hash(k, 4) * 1.4, [0, 0, 0]); }
  for (const x of [x0 + 1.15, x1 - 1.15]) b.box('yellow', x, 0.012, (z0 + z1) / 2, 0.09, 0.004, z1 - z0 - 12);   // дорожка вдоль борта
  for (const z of [z0 + 2, gz - 5, gz + 5, z1 - 2]) for (const d of [-0.28, 0.28]) b.cyl('dark', inner + (i ? 0.7 : -0.7), 0.24, z + d, 0.12, 0.48).cyl('dark', inner + (i ? 0.7 : -0.7), 0.5, z + d, 0.17, 0.06);
  for (const z of [z0 + 2, z1 - 2]) b.add('burlap', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(inner + (i ? 0.7 : -0.7), 0.35, z), new THREE.Vector3((inner + (i ? 508 : 492)) / 2, 0.1, z + 0.6), new THREE.Vector3(i ? 508 : 492, 0.5, z + 1)]), 14, 0.05, 6), [0, 0, 0]);
  for (let z = z0 + 4; z < z1 - 2; z += 6.5) for (const x of [inner + (i ? -0.22 : 0.22), outer + (i ? 0.22 : -0.22)]) if (Math.abs(z - gz) > 3 || x === outer + (i ? 0.22 : -0.22)) b.torus('black', x, -0.05, z, 0.36, 0.14, [0, H, 0]).cyl('burlap', x, 0.5, z, 0.02, 0.9);
  // трап к мосту: доски на двух трубах и поручни
  const ga = i ? 508 : x1, gb = i ? x0 : 492, gc = (ga + gb) / 2; for (let k = 0; k < 14; k++) b.box('wood', gc, 0.015 + (k % 3) * 0.006, gz - 1.85 + k * 0.285, gb - ga + 0.7, 0.05, 0.26); for (const d of [-1.95, 1.95]) b.box('rust', gc, -0.06, gz + d, gb - ga + 0.6, 0.12, 0.12).box('rust', gc, 0.95, gz + d, gb - ga + 0.4, 0.06, 0.06).box('rust', ga + 0.1, 0.48, gz + d, 0.07, 0.95, 0.07).box('rust', gb - 0.1, 0.48, gz + d, 0.07, 0.95, 0.07);
}

/** Западная баржа: рубка в два этажа с трубой и мачтой, трюмные люки, лебёдка, лодка на козлах */
function westDeck(b: Build) {
  for (const [x, z, w, d] of [[484.5, -333.6, 3, 3], [471, -306, 3.2, 2.4]]) { b.box('rust', x, 0.35, z, w, 0.7, d).box('steel', x, 0.74, z, w + 0.12, 0.08, d + 0.12); for (const k of [-0.3, 0.3]) b.box('dark', x + k * w, 0.82, z, 0.5, 0.06, 0.06); }
  const l = on(b, 484.6, -295); for (const s of [-0.85, 0.85]) l.box('rust', s, 0.5, 0, 0.12, 1, 1); l.cyl('steel', 0, 0.6, 0, 0.34, 1.6, [0, 0, H]).cyl('burlap', 0, 0.6, 0, 0.4, 1, [0, 0, H]).cyl('rust', 1, 0.6, 0, 0.45, 0.08, [0, 0, H]).box('rust', 1.1, 0.85, 0, 0.05, 0.6, 0.05);   // лебёдка
  for (let y = 0; y < 5; y++) b.torus('burlap', 485.6, 0.12 + y * 0.2, -304.6, 0.4 - (y % 2) * 0.03, 0.1, [H, 0, 0]);   // бухта каната
  const d = on(b, 484.8, -320.4); for (const x of [-1.1, 1.1]) d.box('wood', x, 1, 0, 0.09, 2, 0.09); for (const y of [1.2, 1.85]) d.box('wood', 0, y, 0, 2.3, 0.05, 0.05); for (let k = 0; k < 9; k++) d.box(k % 2 ? 'steel' : 'tech', -0.95 + k * 0.24, 0.95 + (k % 2) * 0.65, 0, 0.1, 0.42, 0.03);   // вяленая рыба
}
/** Восточная баржа: плавучий кран — башня, площадка, кабина над мэрией, стрела с грузом; контейнер-жильё и теплица */
function eastDeck(b: Build) {
  const leg = (x: number, z: number) => { b.box('yellow', x, 6, z, 0.34, 12, 0.34); }, X = [530.4, 533.2], Z = [-296.1, -293.4]; for (const x of X) for (const z of Z) leg(x, z);
  for (let y = 0.6; y < 11.5; y += 1.8) { for (const z of Z) b.box('yellow', 531.8, y, z, 2.8, 0.12, 0.12).box('rust', 531.8, y + 0.9, z, 0.1, 3.2, 0.1, [0, 0, y % 3.6 < 1.8 ? 1 : -1]); for (const x of X) b.box('yellow', x, y, -294.75, 0.12, 0.12, 2.7).box('rust', x, y + 0.9, -294.75, 0.1, 3.1, 0.1, [y % 3.6 < 1.8 ? 1 : -1, 0, 0]); }
  b.box('steel', 531.8, 12.1, -294.75, 5, 0.2, 5).cyl('rust', 531.8, 12.5, -294.75, 1.4, 0.6, undefined, 1.4, 24);
  const c = on(b, 531.8, -294.75, 1.1);   // поворотная часть: кабина, противовес, стрела
  c.box('yellow', 0, 14, 0.3, 2.6, 2.4, 2.6).box('black', 0, 14.3, 1.62, 2.2, 1.3, 0.03).box('black', 1.32, 14.3, 0.5, 0.03, 1.2, 1.6).box('rust', 0, 15.3, 0.3, 3, 0.16, 3).box('concrete', 0, 13.6, -3.6, 2.6, 1.8, 1.6).box('rust', 0, 13, -1.8, 1.6, 0.3, 3.4);
  for (const x of [-0.6, 0.6]) for (const y of [0, 1]) c.box('yellow', x, 18.6 + y, 11, 0.16, 0.16, 20, [-0.42, 0, 0]); for (let k = 0; k < 12; k++) { const z = 2.4 + k * 1.56, y = 14.75 + k * 0.7; for (const x of [-0.6, 0.6]) c.box('rust', x, y + 0.5, z, 0.08, 1.5, 0.08, [k % 2 ? 0.7 : -0.9, 0, 0]); c.box('rust', 0, y, z, 1.2, 0.08, 0.08); }
  c.cyl('dark', 0, 16.6, 19.8, 0.03, 12.4).box('yellow', 0, 10.2, 19.8, 0.5, 0.7, 0.3).box('wood', 0, 8.6, 19.8, 2.2, 1.3, 2.2).box('rust', 0, 9.3, 19.8, 2.3, 0.08, 0.1).cyl('dark', 0, 17.4, 5.2, 0.02, 12, [0.75, 0, 0]);
  const k = on(b, 530, -334.6); k.box('orange', 0, 1.3, 0, 6, 2.5, 2.4); for (let x = -2.8; x <= 2.8; x += 0.4) k.box('rust', x, 1.3, 1.22, 0.1, 2.4, 0.04); k.box('black', -1.4, 1.5, 1.26, 1.2, 0.7, 0.02).box('wood', 1.2, 1.05, 1.26, 0.9, 2, 0.04).box('cream', -1.4, 1.9, 1.3, 1.5, 0.3, 0.06);
  b.box('rust', 518, 0.35, -335, 4, 0.7, 3).box('steel', 518, 0.74, -335, 4.1, 0.08, 3.1);
  const s = on(b, 517.2, -297.6); for (const x of [-0.55, 0.55]) s.cyl('wood', x, 0.65, 0, 0.65, 0.08, [0, 0, H], 0.65, 20); s.cyl('black', 0, 0.65, 0, 0.44, 1, [0, 0, H]);   // катушка кабеля
  const g = on(b, 521, -307.4); g.box('wood', 0, 0.3, 0, 4, 0.6, 1.3).box('soil', 0, 0.6, 0, 3.8, 0.04, 1.1); for (let i = 0; i < 8; i++) g.box('leaf', -1.7 + i * 0.48, 0.85, (i % 2) * 0.4 - 0.2, 0.3, 0.45 + (i % 3) * 0.15, 0.3).ball(i % 2 ? 'red' : 'yellow', -1.6 + i * 0.48, 0.9, (i % 2) * 0.4, 0.07);   // грядка с помидорами
  on(b, 514.6, -324.4).box('tech', 0, 0.5, 0, 1.5, 1, 1.2).box('black', 0, 0.75, 0.61, 1, 0.3, 0.02).cyl('rust', 0.5, 1.5, -0.3, 0.07, 1);   // насос откачки
  const n = on(b, 523.6, -318.6, 0.1); n.box('wood', 0, 0.3, 0, 2, 0.6, 1.2).box('burlap', 0, 0.75, 0, 1.8, 0.35, 1.1).box('burlap', 0.2, 1, 0.1, 1.2, 0.25, 0.8);
}
/** Мост: троллейбус-чайная, порталы с домиком сверху, подвесной ход между баржами, гирлянды, сушилка, жаровня, завалы у ворот */
function bridge(b: Build) {
  cafe(b);
  for (const z of [-282, -298, -314, -328.6]) {   // портальные рамы над настилом
    for (const x of [492.15, 507.85]) { b.box('rust', x, 3.1, z, 0.3, 6.2, 0.3).box('rust', x + (x < 500 ? 0.75 : -0.75), 5.4, z, 0.14, 2.1, 0.14, [0, 0, x < 500 ? -0.8 : 0.8]); } b.box('rust', 500, 6.1, z, 16, 0.3, 0.3).box('rust', 500, 5.3, z, 15.6, 0.14, 0.14); for (let x = 493; x < 507; x += 1.4) b.box('rust', x, 5.7, z, 0.09, 0.95, 0.09, [0, 0, Math.round((x - 493) / 1.4) % 2 ? 0.75 : -0.75]);
  }
  // домик на портале: жильё прямо над рынком
  b.box('wood', 496.6, 6.35, -298, 7.4, 0.14, 4.6).box('shutter', 496, 7.6, -298.2, 5.2, 2.4, 3.4).box('rust', 496, 8.95, -298.2, 5.9, 0.12, 4.2, [0, 0, 0.07]).box('amber', 495, 7.7, -296.48, 1, 0.8, 0.03).box('black', 497.4, 7.4, -296.48, 0.9, 1.9, 0.03).box('cream', 495, 8.2, -296.4, 1.2, 0.1, 0.1);
  for (const x of [493, 496.6, 500.2]) b.box('wood', x, 6.9, -295.8, 0.07, 1, 0.07); b.box('wood', 496.6, 7.4, -295.8, 7.4, 0.06, 0.06); for (let y = 0.3; y < 6.3; y += 0.35) b.box('wood', 492.5, y, -296.2, 0.06, 0.05, 0.6); for (const d of [-0.3, 0.3]) b.box('wood', 492.5, 3.2, -296.2 + d, 0.07, 6.4, 0.07);
  // подвесной ход между рубкой и краном
  for (let i = 0; i <= 44; i++) { const k = i / 44, x = 479 + k * 51, y = 5.9 - Math.sin(k * Math.PI) * 0 + (2 * k - 1) ** 2 * 0.9, z = -334 + k * 4; b.box('wood', x, y, z, 1, 0.05, 1, [0, 0, (2 * k - 1) * 0.06]); if (i % 4 === 0) for (const d of [-0.5, 0.5]) b.box('burlap', x, y + 0.5, z + d, 0.03, 1, 0.03); for (const d of [-0.5, 0.5]) b.box('burlap', x, y + 1, z + d, 1.2, 0.035, 0.035); }
  const f = on(b, 506.4, -324.6); for (const z of [-2.2, 0, 2.2]) f.box('wood', 0, 1, z, 0.09, 2, 0.09); for (const y of [1.3, 1.9]) f.box('wood', 0, y, 0, 0.05, 0.05, 4.5); for (let i = 0; i < 7; i++) f.box((['blue', 'cream', 'red', 'cloth'] as Mat[])[i % 4], 0.02, 1.5, -1.95 + i * 0.64, 0.03, 0.75, 0.46);   // бельё
  on(b, 494, -301).box('wood', 0, 0.6, 0, 1.6, 1.2, 2.2).box('burlap', 0, 1.3, 0.3, 1.3, 0.3, 1.2); on(b, 506.4, -287).box('steel', 0, 0.55, 0, 1.2, 0.9, 2.2).cyl('black', -0.5, 0.35, 1, 0.35, 0.1, [0, 0, H]).cyl('black', 0.5, 0.35, 1, 0.35, 0.1, [0, 0, H]).box('crateBox', 0, 1.2, -0.4, 0.9, 0.5, 0.9);
  const g = on(b, 494.4, -269.6); g.box('wood', 0, 1.2, 0, 2, 2.4, 1.8).box('rust', 0, 2.5, 0, 2.5, 0.1, 2.3, [0, 0, 0.08]).box('black', 1.01, 1.5, 0, 0.02, 0.7, 1.1).box('amber', 1.02, 2.25, 0, 0.02, 0.1, 0.5);   // будка стражи
  const j = on(b, 499.4, -300); j.cyl('rust', 0, 0.45, 0, 0.42, 0.9, undefined, 0.42, 16).cyl('amber', 0, 0.91, 0, 0.36, 0.03); for (const a of [0.6, 2.2, 4, 5.4]) j.box('dark', Math.cos(a) * 0.43, 0.6, Math.sin(a) * 0.43, 0.1, 0.16, 0.1);
  on(b, 494.2, -327.8).box('wood', 0, 0.3, 0, 1.8, 0.6, 1.2).box('soil', 0, 0.6, 0, 1.6, 0.04, 1).box('leaf', -0.4, 0.8, 0, 0.4, 0.4, 0.4).box('leaf', 0.4, 0.85, 0.1, 0.4, 0.5, 0.4);
  for (const x of [484.2, 515.8]) { const w = on(b, x, -264.6); for (let i = 0; i < 4; i++) { const z = -2.5 + i * 1.65; w.box((['rust', 'teal', 'orange', 'red'] as Mat[])[(i + (x > 500 ? 2 : 0)) % 4], (i % 2) * 0.2, 0.75 + (i % 2) * 0.5, z, 2.2, 0.8, 1.6, [0.1 * (i % 3 - 1), 0.15 * (i - 1.5), 0.12 * (i % 2 ? 1 : -1)]); for (const s of [-0.7, 0.7]) w.cyl('black', s, 0.34, z + 0.5, 0.34, 0.24, [H, 0.3 * i, 0]); } w.box('steel', 0, 2.1, 0, 0.06, 0.8, 6).box('wood', 0.3, 1.8, 0.6, 0.2, 0.16, 5.4, [0.15, 0, 0]); }   // завалы из кузовов
}
/** Гирлянды: провис между двумя точками, лампочки разного цвета */
const STRINGS: [number, number, number, number, number, number][] = [[492.2, 5.2, -282, 507.8, 5.2, -270], [507.8, 5.2, -282, 492.2, 5.2, -298], [492.2, 5.2, -298, 507.8, 5.2, -314], [507.8, 5.2, -298, 492.2, 5.2, -314], [492.2, 5.2, -314, 507.8, 5.2, -328.6], [482, 3, -304, 492, 4.6, -310], [508, 4.6, -312, 519.6, 3.2, -304], [482.4, 3, -323, 492.2, 4.8, -314], [518.6, 3.3, -324, 507.8, 4.8, -314]];
function lights(b: Build) {
  for (const [ax, ay, az, bx, by, bz] of STRINGS) {
    const at = (k: number) => new THREE.Vector3(ax + (bx - ax) * k, ay + (by - ay) * k - Math.sin(k * Math.PI) * 0.9, az + (bz - az) * k), n = Math.round(Math.hypot(bx - ax, bz - az) / 1.3);
    b.add('black', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => at(i / 8))), 20, 0.015, 5), [0, 0, 0]);
    for (let i = 1; i < n; i++) { const p = at(i / n); b.sphere((['amber', 'lamp', 'amber', 'cold'] as Mat[])[i % 4], p.x, p.y - 0.09, p.z, 0.07); }
  }
}

// ——— каюты ———
const WALL: Record<string, Mat> = { sheriff: 'wood', flop: 'shutter', fisher: 'wood', mayor: 'cream', store: 'rust', family: 'teal' };
/** Стены каюты: обшивка, рёбра, окна с рамами, дверная коробка; пол и лампа */
function room(b: Build, r: RustRoom) {
  const m = WALL[r.id], x0 = r.x - r.w / 2, x1 = r.x + r.w / 2, z0 = r.z - r.d / 2, z1 = r.z + r.d / 2, [dx, dz] = rustDoorAt(r), t = 0.16;
  b.box(r.id === 'store' ? 'floorTech' : 'wood', r.x, 0.015, r.z, r.w - 0.1, 0.03, r.d - 0.1);
  const put = (X: boolean, f: number, a0: number, a1: number, win: number[]) => {   // сторона с окнами: win — середины
    const B = (mm: Mat, a: number, y: number, l: number, h: number, th = t) => b.box(mm, X ? a : f, y, X ? f : a, X ? l : th, h, X ? th : l); let from = a0;
    for (const w of [...win, NaN]) { const c = Number.isNaN(w) ? a1 : w - 0.5; if (c - from > 0.02) B(m, (from + c) / 2, r.h / 2, c - from, r.h); if (!Number.isNaN(w)) { B(m, w, 0.55, 1, 1.1); B(m, w, (r.h + 1.95) / 2, 1, r.h - 1.95); B('glass', w, 1.52, 1, 0.86, 0.02); B('dark', w, 1.09, 1.16, 0.07, 0.3); B('dark', w, 1.97, 1.16, 0.07, 0.24); B('dark', w, 1.52, 0.05, 0.86, 0.06); from = w + 0.5; } }
    for (let a = a0; a <= a1 + 0.01; a += (a1 - a0) / Math.round((a1 - a0) / 2)) if (!win.some(w => Math.abs(w - a) < 0.6)) B('rust', a, r.h / 2, 0.1, r.h, 0.26); B('rust', (a0 + a1) / 2, r.h - 0.06, a1 - a0 + 0.2, 0.12, 0.28);
  };
  const g = RUST_DOOR.w / 2, side = (s: 'n' | 's' | 'w' | 'e') => { const X = s === 'n' || s === 's', f = s === 'n' ? z0 : s === 's' ? z1 : s === 'w' ? x0 : x1, a0 = X ? x0 : z0, a1 = X ? x1 : z1, c = (a0 + a1) / 2;
    if (s !== r.door) { put(X, f, a0, a1, X ? (r.id === 'flop' && s === 's' ? [c - 3.6, c + 4] : [c - r.w / 4, c + r.w / 4]) : [c]); return; }
    const d = X ? dx : dz; put(X, f, a0, d - g, a1 - a0 > 7 ? [(a0 + d - g) / 2] : []); put(X, f, d + g, a1, a1 - a0 > 7 ? [(a1 + d + g) / 2] : []); const B = (mm: Mat, a: number, y: number, l: number, h: number, th: number) => b.box(mm, X ? a : f, y, X ? f : a, X ? l : th, h, X ? th : l);
    B(m, d, (r.h + RUST_DOOR.h) / 2, RUST_DOOR.w, r.h - RUST_DOOR.h, t); for (const k of [-1, 1]) B('dark', d + k * g, RUST_DOOR.h / 2, 0.1, RUST_DOOR.h, 0.3); B('dark', d, RUST_DOOR.h, RUST_DOOR.w + 0.2, 0.1, 0.3); };
  (['n', 's', 'w', 'e'] as const).forEach(side);
  b.cyl('black', r.x, r.h - 0.25, r.z, 0.01, 0.5).cyl('dark', r.x, r.h - 0.5, r.z, 0.26, 0.14, undefined, 0.06).sphere('lamp', r.x, r.h - 0.58, r.z, 0.09);
}
/** Крыша: волнистое железо с хламом сверху; прячется только при виде сверху в режиме стройки */
function roof(b: Build, r: RustRoom) {
  b.box('shutter', r.x, r.h + 0.12, r.z, r.w + 0.9, 0.1, r.d + 0.9, [0, 0, (r.door === 'e' ? -1 : 1) * 0.03]).box('rust', r.x, r.h + 0.02, r.z, r.w + 0.3, 0.1, r.d + 0.3);
  if (r.id === 'family') return;   // на крыше терраса
  b.box('wood', r.x - r.w * 0.2, r.h + 0.26, r.z + 1, 2.6, 0.06, 1.2, [0, 0.2, 0]).cyl('rust', r.x + r.w * 0.28, r.h + 0.7, r.z - r.d * 0.25, 0.11, 1.2).cyl('rust', r.x + r.w * 0.28, r.h + 1.35, r.z - r.d * 0.25, 0.2, 0.12, undefined, 0.05).torus('black', r.x - r.w * 0.25, r.h + 0.26, r.z - 1.2, 0.34, 0.13, [H, 0, 0]);
}
/** Кровать: рама, матрас, подушка, одеяло; двухъярусная — с лесенкой */
function bed(b: Build, x: number, z: number, side: number, tiers: number, i: number) {
  const o = on(b, x, z, side ? H : 0), c = (['cloth', 'red', 'green', 'burlap', 'orange'] as Mat[])[i % 5];
  for (let t = 0; t < tiers; t++) { const y = 0.4 + t * 0.95; o.box('rust', 0, y, 0, 0.95, 0.08, 2).box('cream', 0, y + 0.11, 0, 0.88, 0.14, 1.9).box(c, 0, y + 0.2, 0.3, 0.92, 0.07, 1.25).box('white', 0, y + 0.22, -0.74, 0.6, 0.12, 0.34); }
  const h = tiers > 1 ? 1.75 : 0.75; for (const a of [-0.45, 0.45]) for (const c2 of [-0.97, 0.97]) o.box('rust', a, h / 2, c2, 0.06, h, 0.06); o.box('rust', 0, h - 0.1, -0.97, 0.9, 0.05, 0.04);
  if (tiers > 1) for (let y = 0.5; y < 1.6; y += 0.3) o.box('rust', 0.5, y, 0.6, 0.04, 0.04, 0.4);
}
const table = (b: Build, x: number, z: number, w: number, d: number, h: number, m: Mat = 'wood') => { b.box(m, x, h, z, w, 0.07, d); for (const s of [-1, 1]) for (const k of [-1, 1]) b.box(m, x + s * (w / 2 - 0.08), h / 2, z + k * (d / 2 - 0.08), 0.08, h, 0.08); };
const shelf = (b: Build, x: number, z: number, w: number, d: number, h: number, seed: number) => {   // стеллаж с товаром
  for (const s of [-1, 1]) for (const k of [-1, 1]) b.box('steel', x + s * (w / 2 - 0.04), h / 2, z + k * (d / 2 - 0.04), 0.06, h, 0.06);
  for (let y = 0.15, q = 0; y < h; y += 0.75, q++) { b.box('steel', x, y, z, w, 0.04, d); let a = -w / 2 + 0.3; while (a < w / 2 - 0.2) { const k = hash(a + seed, q), l = 0.25 + k * 0.4; if (k > 0.2) b.box((['crateBox', 'wood', 'green', 'tech', 'burlap', 'red'] as Mat[])[Math.floor(k * 37) % 6], x + a, y + 0.04 + (0.16 + k * 0.2) / 1, z, l, 0.32 + k * 0.4, d * 0.7); a += l + 0.1; } }
};
function inside(b: Build) {
  RUST_BEDS.forEach(([x, z, s, n], i) => bed(b, x, z, s, n, i));
  // шерифская: камера с решёткой, стол, оружейный шкаф, розыскные листы
  for (let x = 472.75; x < 476.6; x += 0.19) if (x < 474.6 || x > 475.5) b.cyl('steel', x, 1.3, -300.6, 0.022, 2.6, undefined, 0.022, 6); for (let z = -303.9; z < -300.6; z += 0.19) b.cyl('steel', 476.6, 1.3, z, 0.022, 2.6, undefined, 0.022, 6);
  for (const y of [0.1, 1.3, 2.55]) b.box('steel', 474.6, y, -300.6, 3.9, 0.07, 0.06).box('steel', 476.6, y, -302.3, 0.06, 0.07, 3.4); for (let x = 474.7; x < 475.5; x += 0.19) b.cyl('rust', x, 1.2, -300.57, 0.025, 2.3, undefined, 0.025, 6); b.box('dark', 475.4, 1.25, -300.52, 0.16, 0.26, 0.1);
  b.box('wood', 478.6, 0.42, -298.4, 1.7, 0.84, 0.7).box('leather', 478.6, 0.87, -298.4, 1.9, 0.05, 0.9).box('cream', 478.2, 0.91, -298.3, 0.3, 0.02, 0.4, [0, 0.2, 0]).cyl('copper', 479.3, 0.95, -298.5, 0.06, 0.14).sphere('amber', 479.3, 1.1, -298.5, 0.06);
  b.box('green', 480.9, 1, -303.3, 0.7, 2, 1.2); for (const z of [-303.6, -303.3, -303]) b.box('dark', 480.5, 1.15, z, 0.06, 1.3, 0.07).box('wood', 480.5, 0.55, z, 0.07, 0.4, 0.11); b.box('tech', 473.2, 0.9, -296.8, 1.2, 1.8, 0.7).box('dark', 473.2, 1.2, -297.16, 1.1, 0.03, 0.02).box('dark', 473.2, 0.6, -297.16, 1.1, 0.03, 0.02);
  for (const [x, y, k] of [[475.6, 1.9, 0.05], [476.4, 1.8, -0.04], [477.2, 1.95, 0.02]]) b.box('cream', x, y, -296.2, 0.5, 0.7, 0.02, [0, 0, k]).box('dark', x, y + 0.05, -296.215, 0.3, 0.34, 0.01, [0, 0, k]);
  // ночлежка: стол с кружками, буржуйка, шкафчики, бельевая верёвка, тумба кастелянши
  table(b, 478.6, -325, 1.5, 0.9, 0.76); for (const [x, z] of [[478.3, -325.2], [478.9, -324.8], [479.1, -325.2]]) b.cyl('tech', x, 0.85, z, 0.045, 0.1); b.cyl('rust', 476.4, 0.5, -324.2, 0.33, 0.9).cyl('rust', 476.4, 1.95, -324.2, 0.08, 2.1).box('amber', 476.4, 0.45, -324.52, 0.22, 0.16, 0.02);
  b.box('tech', 470.5, 1, -327, 0.6, 2, 1.4); for (const z of [-327.35, -326.65]) b.box('dark', 470.81, 1.5, z, 0.01, 0.06, 0.4).box('dark', 470.81, 1, z + 0.33, 0.01, 1.8, 0.02); b.box('wood', 481.2, 0.55, -330, 1.1, 1.1, 0.9).box('white', 481.2, 1.2, -330, 0.8, 0.2, 0.6).box('cloth', 481.2, 1.35, -330, 0.8, 0.14, 0.6);
  b.box('burlap', 474.6, 2.3, -327, 0.02, 0.02, 7.84); for (const z of [-330.9, -323.1]) b.torus('copper', 474.6, 2.3, z, 0.04, 0.012, [0, H, 0]); for (const [z, m] of [[-329.4, 'cloth'], [-328.5, 'cream'], [-325.7, 'red'], [-324.8, 'cream']] as [number, Mat][]) b.box(m, 474.6, 2, z, 0.03, 0.62, 0.58).box(m, 474.6, 2.31, z, 0.06, 0.03, 0.58); for (const x of [471.2, 473.4, 475.6, 477.8]) b.box('wood', x + 0.75, 0.2, -330.2, 0.42, 0.36, 0.36);
  // рыбак: стол, засолка, сети на стене, удочки
  table(b, 472.4, -309.7, 1.3, 0.8, 0.76); b.box('tech', 472.2, 0.84, -309.7, 0.5, 0.06, 0.16, [0, 0.4, 0]).box('steel', 472.7, 0.82, -309.6, 0.26, 0.02, 0.05).cyl('wood', 474.2, 0.45, -314.3, 0.34, 0.9).cyl('steel', 474.2, 0.91, -314.3, 0.35, 0.04); shelf(b, 470.4, -309.5, 1.6, 0.5, 1.9, 4);
  for (let k = 0; k < 9; k++) b.box('burlap', 468.14, 1.6, -314 + k * 0.4, 0.02, 1.5, 0.02).box('burlap', 468.14, 0.95 + k * 0.17, -312.4, 0.02, 0.02, 3.3); for (const k of [0, 0.15, 0.3]) b.cyl('wood', 471.2 + k, 1.3, -314.8, 0.018, 2.5, [0.08, 0, 0.05]);
  // мэрия: стол с флагом, картотека, диван просителей, пульт крана, карта моста
  b.box('wood', 525.6, 0.42, -298.6, 1.8, 0.84, 0.8).box('red', 525.6, 0.87, -298.6, 2, 0.05, 1).box('tech', 526.2, 0.98, -298.7, 0.24, 0.16, 0.3).box('cream', 525.3, 0.91, -298.5, 0.34, 0.03, 0.44).cyl('gold', 524.9, 1.1, -298.8, 0.015, 0.42).box('red', 525.02, 1.22, -298.8, 0.22, 0.14, 0.01);
  b.box('green', 528.5, 0.95, -301.6, 0.6, 1.9, 2.4); for (let k = 0; k < 12; k++) b.box('steel', 528.19, 0.3 + Math.floor(k / 3) * 0.46, -302.4 + (k % 3) * 0.8, 0.02, 0.05, 0.2); b.box('leather', 522.6, 0.35, -303.3, 2.2, 0.4, 0.8).box('leather', 522.6, 0.75, -303.65, 2.2, 0.6, 0.18);
  b.box('tech', 528.2, 0.55, -297.2, 1.2, 1.1, 1).box('amber', 527.59, 0.9, -297.2, 0.02, 0.16, 0.5); for (const z of [-297.5, -297.2, -296.9]) b.cyl('steel', 528.1, 1.3, z, 0.02, 0.5, [0, 0, 0.3]).sphere('red', 528.03, 1.55, z, 0.05); b.box('cream', 524, 1.85, -296.12, 1.6, 1, 0.03).box('blue', 524, 1.85, -296.14, 1.4, 0.24, 0.02).box('wood', 524, 1.85, -296.15, 0.16, 0.8, 0.02);
  // склад: стеллажи, штабель, конторка с весами
  [522.4, 525.4, 528.4].forEach((x, i) => { shelf(b, x, -331.1, 2.2, 0.8, 2.6, i * 3 + 1); shelf(b, x + 0.6, -325, 2.2, 0.8, 2.6, i * 5 + 2); }); b.box('crateBox', 530, 0.45, -328, 1.4, 0.9, 2).box('green', 530, 1.3, -328.3, 1.1, 0.7, 1.1); b.box('wood', 520.4, 0.52, -325, 1.1, 1.05, 0.8).box('steel', 520.4, 1.12, -325, 0.5, 0.1, 0.4).cyl('copper', 520.4, 1.3, -325, 0.14, 0.04);
  // Никитична: плита с кастрюлей, стол, шкаф, половик, портрет
  b.box('cream', 531.8, 0.47, -311.9, 0.8, 0.94, 1.4).cyl('black', 531.75, 0.96, -312.2, 0.16, 0.03).cyl('tech', 531.75, 1.1, -312.2, 0.16, 0.24).cyl('red', 531.75, 1.05, -311.6, 0.12, 0.16).cyl('rust', 532.05, 1.85, -311.9, 0.07, 1.8); table(b, 528.6, -312.2, 1.2, 0.8, 0.74); b.cyl('cream', 528.4, 0.82, -312.2, 0.05, 0.09).cyl('cream', 528.9, 0.82, -312, 0.05, 0.09).box('white', 528.6, 0.785, -312.2, 0.9, 0.01, 0.5);
  b.box('wood', 526.2, 1, -311.6, 0.9, 2, 0.6).box('dark', 526.2, 1, -311.91, 0.02, 1.9, 0.01); b.box('wine', 528.6, 0.035, -314.1, 2.2, 0.015, 1.4).box('cream', 528.6, 0.04, -314.1, 1.8, 0.015, 1).box('gold', 529, 1.8, -316.88, 0.5, 0.6, 0.03).box('cream', 529, 1.8, -316.86, 0.4, 0.5, 0.03);
}
/** Диван: основание, подушки, спинка, подлокотники, ножки; спиной к стене */
function sofa(o: ReturnType<typeof on>, w: number) {
  o.box('wood', 0, 0.16, 0, w, 0.1, 0.82).box('leather', 0, 0.28, 0, w - 0.04, 0.16, 0.8); const n = Math.round(w / 0.75), k = (w - 0.4) / n; for (let i = 0; i < n; i++) { const x = -w / 2 + 0.2 + k * (i + 0.5); o.box('leather', x, 0.42, 0.06, k - 0.02, 0.14, 0.66).box('leather', x, 0.7, -0.27, k - 0.02, 0.46, 0.15, [-0.16, 0, 0]).ball('copper', x, 0.74, -0.185, 0.016); }
  for (const s of [-1, 1]) { o.box('leather', s * (w / 2 - 0.1), 0.45, 0, 0.19, 0.36, 0.8).cyl('leather', s * (w / 2 - 0.1), 0.63, 0, 0.11, 0.8, [H, 0, 0]); for (const z of [-0.33, 0.33]) o.cyl('wood', s * (w / 2 - 0.12), 0.06, z, 0.035, 0.12); } o.box('leather', 0, 0.6, -0.38, w - 0.06, 0.62, 0.08);
}
/** Рояль: корпус с откинутой крышкой, белые и чёрные клавиши, пюпитр, педали, банкетка */
function piano(o: ReturnType<typeof on>) {
  o.box('black', 0, 0.78, -0.1, 2.5, 0.34, 1.2).box('wood', 0, 0.955, -0.16, 2.3, 0.02, 1).box('copper', 0.2, 0.97, -0.2, 1.7, 0.015, 0.8).box('black', 0, 0.64, 0.6, 2.5, 0.08, 0.36).box('black', 0, 1.3, -0.62, 2.46, 0.04, 1.16, [-1.02, 0, 0]).box('wood', 1.1, 1.15, -0.1, 0.03, 0.5, 0.03, [0.35, 0, 0]);
  for (const s of [-1, 1]) o.box('black', s * 1.12, 0.74, 0.6, 0.26, 0.16, 0.36).cyl('black', s * 1.08, 0.32, 0.45, 0.07, 0.64, undefined, 0.09).cyl('copper', s * 1.08, 0.03, 0.45, 0.05, 0.06); o.cyl('black', 0, 0.32, -0.55, 0.07, 0.64, undefined, 0.09);
  for (let i = 0; i < 35; i++) { const x = -0.96 + i * 0.0565; o.box('cream', x, 0.7, 0.64, 0.053, 0.035, 0.24); if ([0, 1, 3, 4, 5].includes(i % 7) && i < 34) o.box('black', x + 0.028, 0.727, 0.59, 0.03, 0.035, 0.14); }
  o.box('black', 0, 1.08, 0.34, 0.9, 0.26, 0.02, [-0.25, 0, 0]).box('cream', -0.15, 1.1, 0.36, 0.24, 0.2, 0.01, [-0.25, 0, 0]).box('cream', 0.12, 1.1, 0.36, 0.24, 0.2, 0.01, [-0.25, 0, 0]).box('black', 0, 0.3, 0.3, 0.3, 0.6, 0.06); for (const x of [-0.07, 0.07]) o.box('copper', x, 0.07, 0.38, 0.05, 0.02, 0.16);
  o.box('leather', 0, 0.47, 1.2, 0.8, 0.09, 0.38).box('black', 0, 0.4, 1.2, 0.76, 0.06, 0.34); for (const x of [-0.32, 0.32]) for (const z of [1.07, 1.33]) o.box('black', x, 0.19, z, 0.05, 0.38, 0.05);
}
/** Салун: стойка с бутылками, рояль, печка, столы со стульями, гамаки ночлега, створки-«летучие мыши», люстра из штурвала */
function saloon(b: Build) {
  b.box('wood', 500, 1.12, -343.2, 6.3, 0.07, 1).box('rust', 500, 0.2, -342.76, 6, 0.05, 0.05); for (let x = 497.4; x < 503; x += 0.95) b.cyl('steel', x, 0.38, -341.9, 0.05, 0.76).cyl('leather', x, 0.79, -341.9, 0.2, 0.08);
  for (const y of [1.3, 1.75, 2.2]) { b.box('wood', 500, y, -345.68, 5.6, 0.05, 0.3); for (let k = 0; k < 20; k++) { const q = hash(k, y); if (q > 0.18) b.cyl((['green', 'copper', 'red', 'cold', 'amber'] as Mat[])[Math.floor(q * 50) % 5], 497.4 + k * 0.27, y + 0.15, -345.68, 0.045, 0.24, undefined, q > 0.6 ? 0.02 : 0.045, 8); } }
  b.box('steel', 500, 1.75, -345.78, 5.6, 1.2, 0.02); b.cyl('copper', 502.2, 1.4, -343.3, 0.16, 0.5).cyl('steel', 498.2, 1.26, -343.2, 0.05, 0.16).cyl('glass', 499, 1.24, -343.1, 0.04, 0.13).cyl('glass', 500.7, 1.24, -343.3, 0.04, 0.13);
  piano(on(b, 504.6, -344.2));
  b.cyl('rust', 494, 0.6, -331.4, 0.36, 1.1).cyl('rust', 494, 2.2, -331.4, 0.08, 2.2).box('amber', 494.36, 0.55, -331.4, 0.02, 0.2, 0.26).box('wood', 495, 0.16, -331.2, 0.6, 0.3, 0.4);
  for (const [x, z] of [[497.6, -339.6], [503.2, -339.4], [496, -336], [504.5, -336]]) { b.cyl('wood', x, 0.76, z, 0.62, 0.06, undefined, 0.62, 18).cyl('wood', x, 0.38, z, 0.07, 0.74).cyl('wood', x, 0.04, z, 0.3, 0.06).cyl('green', x + 0.15, 0.9, z, 0.04, 0.22).cyl('glass', x - 0.2, 0.85, z + 0.1, 0.04, 0.12); }
  sofa(on(b, 493.95, -342.4, H), 2.6); sofa(on(b, 506.05, -332, -H), 2.2);
  b.torus('wood', 500, 2.75, -337.4, 0.8, 0.05, [H, 0, 0]).cyl('black', 500, 3.05, -337.4, 0.015, 0.6); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; b.box('wood', 500 + Math.cos(a) * 0.4, 2.75, -337.4 + Math.sin(a) * 0.4, 0.8, 0.04, 0.04, [0, -a, 0]).sphere('lamp', 500 + Math.cos(a) * 0.8, 2.85, -337.4 + Math.sin(a) * 0.8, 0.06); }   // люстра-штурвал
  b.box('wine', 500, 0.04, -335.4, 3.4, 0.015, 5).torus('rust', 493.32, 1.9, -337, 0.5, 0.06, [0, H, 0]).box('rust', 493.32, 1.6, -337, 0.06, 1.3, 0.08).box('cream', 506.7, 1.8, -338, 0.02, 0.9, 1.5).box('blue', 506.68, 1.75, -338, 0.02, 0.4, 1.3);   // якорь и картина на стенах
  b.box('wood', 500, 2.75, -330, 2.9, 0.9, 0.3);
}
const PROPS: [string, P5[]][] = [
  ['SchoolChair_01', RUST_CHAIRS.map(([x, z, r]): P5 => [x, z, r, 1])],
  ['ArmChair_01', [[524, -302.9, 2.6, 0.9], [530.6, -313, 4, 0.9]]], ['vintage_radio_transceiver', [[528.6, -312.5, 0.2, 0.8, 0.78], [479, -298.7, 0.1, 0.8, 0.9]]], ['potted_plant_02', [[521.2, -297, 0, 1], [532, -316.4, 0, 0.8], [506.3, -334.2, 0, 1]]],
  ['wall_clock', []], ['desk_lamp_arm_01', [[526.3, -298.5, 2, 1, 0.9]]], ['metal_jerrycan', [[485.8, -301, 0, 1], [515, -323, 1, 1], [486.6, -318.6, 2, 1]]], ['cardboard_box_01', [[530, -326.4, 0.3, 1], [469, -325.2, 1, 1], [532.2, -332, 0.4, 1], [515, -332, 2, 1]]],
  ['barrel_03', [[467.8, -317.2, 1, 1, 0.9], [533, -307.6, 0, 1], [513.2, -291.2, 2, 1, 1.2]]], ['old_tyre', [[487, -325.6, 0.4, 1], [513.4, -302, 1, 1], [468.6, -317.1, 2, 1, 0.9]]], ['propane_tank', [[532.8, -310.4, 0, 1], [480.2, -305, 1, 1]]],
  ['wooden_military_crate', [[486.4, -297, 0.2, 1], [486.6, -297.1, 0.5, 1, 0.46], [514, -328, 1.2, 1], [514.2, -329.2, 1.5, 1], [514, -328.6, 1.4, 1, 0.46], [472.6, -321.3, 0.1, 1, 0.9], [472.5, -317.1, 1.4, 1, 0.9]]], ['old_military_crate', [[532, -305.4, 0.8, 1], [468.6, -304, 1.2, 1]]], ['portable_generator', [[520.4, -318.4, 0.3, 1]]], ['industrial_storage_cart', [[527, -322.4, 0.4, 1]]], ['hand_truck', [[518.4, -331.4, 1.4, 1]]],
  ['korean_fire_extinguisher_01', [[481.2, -296.4, 0, 1], [519.4, -324.4, 0, 1]]], ['sofa_02', []],
];
const SIGNS: [string, [number, number, number], number, number, string?][] = [
  ['ШЕРИФ', [481.72, 2.62, -300], H, 2], ['НОЧЛЕЖКА', [482.22, 2.62, -327], H, 2.2, 'койка — 5 крышек'], ['РЫБА', [475.22, 2.46, -312], H, 1.4], ['МЭРИЯ', [519.78, 2.75, -300], -H, 2], ['СКЛАД', [518.78, 2.85, -328], -H, 2], ['НЕ СТУЧАТЬ', [525.28, 2.46, -314], -H, 1.5],
  ['ВЕРСТАК', [507.72, 2.5, -304], -H, 1.8], ['КАФЕТЕРИЙ', [497, 3.35, -321.5], H, 3.4, 'чай · выпечка · пятый маршрут'], ['РЕЧНИК-7', [475, 3.66, -333.27], 0, 2.2],
];
function frameBench(b: Build) { for (const z of [-304.85, -303.15]) b.box('rust', 507.78, 1.4, z, 0.08, 2.8, 0.08); b.box('rust', 507.78, 2.76, -304, 0.08, 0.08, 1.8); }   // вывеска верстака висит на раме, а не в воздухе

/** Дверь каюты: распахивается наружу, когда флаг поднят */
function Door({ r }: { r: RustRoom }) {
  const g = useRef<THREE.Group>(null!), k = useRef(net.quest.flags[`rd_${r.id}`] ? 1 : 0), [x, z, ox] = rustDoorAt(r), w = RUST_DOOR.w - 0.1;
  useFrame((_, dt) => { const want = net.quest.flags[`rd_${r.id}`] ? 1 : 0; k.current += (want - k.current) * Math.min(1, dt * 6); g.current.rotation.y = (ox > 0 ? 0 : Math.PI) + k.current * 1.75; });
  const make = useMemo(() => (b: Build) => { b.box(r.id === 'store' || r.id === 'flop' ? 'steel' : 'wood', 0, 1.06, w / 2, 0.07, 2.1, w).box('rust', 0, 0.5, w / 2, 0.1, 0.1, w - 0.1).box('rust', 0, 1.65, w / 2, 0.1, 0.1, w - 0.1).box('copper', 0.08, 1.05, w - 0.14, 0.06, 0.2, 0.05).box('copper', -0.08, 1.05, w - 0.14, 0.06, 0.2, 0.05).box('glass', 0, 1.35, w / 2, 0.09, 0.4, 0.5); }, [r, w]);
  return <group position={[x, 0.05, z + (ox > 0 ? -1 : 1) * w / 2]} ref={g}><Static make={make} /></group>;
}
function Roof({ r }: { r: RustRoom }) {
  const g = useRef<THREE.Group>(null!), make = useMemo(() => (b: Build) => roof(b, r), [r]);
  useFrame(() => { g.current.visible = !(build.on && build.top) || Math.abs(net.me.x - r.x) > r.w / 2 || Math.abs(net.me.z - r.z) > r.d / 2; });
  return <group ref={g}><Static make={make} /></group>;
}
/** Створки салуна: качаются, когда кто-то проходит */
function Batwing() {
  const l = useRef<THREE.Group>(null!), r = useRef<THREE.Group>(null!), a = useRef(0), v = useRef(0), way = useRef(0);
  useFrame((_, dt) => { const d = net.me.z + 130, near = Math.abs(net.me.x - 500) < 1.8 && Math.abs(d) < 1, h = Math.min(dt, 0.05); if (!near) way.current = 0; else if (!way.current) way.current = Math.sign(d || 1); v.current += (way.current * 1.25 - a.current) * 60 * h - v.current * 4 * h; a.current += v.current * h; l.current.rotation.y = a.current; r.current.rotation.y = -a.current; });
  const make = useMemo(() => (s: number) => (b: Build) => { b.box('wood', s * 0.68, 1.15, 0, 1.3, 1.1, 0.05); for (let y = 0.75; y < 1.6; y += 0.16) b.box('dark', s * 0.68, y, 0.03, 1.05, 0.02, 0.02); }, []), ml = useMemo(() => make(1), [make]), mr = useMemo(() => make(-1), [make]);
  return <group userData={{ passable: true }}><group ref={l} position={[498.62, 0, -330]}><Static make={ml} /></group><group ref={r} position={[501.38, 0, -330]}><Static make={mr} /></group></group>;   // распашные створки: игрок их толкает
}
function Far({ children }: { children: ReactNode }) {   // внутренности видны только вблизи
  const g = useRef<THREE.Group>(null!); useFrame(() => { g.current.visible = Math.abs(net.me.x - 500) < 70 && net.me.z < -35; }); return <group ref={g}>{children}</group>;
}
const outside = (b: Build) => { hull(b, 0); hull(b, 1); decks(b); westDeck(b); eastDeck(b); bridge(b); lights(b); frameBench(b); RUST_ROOMS.forEach(r => room(b, r)); };
const interiors = (b: Build) => { inside(b); saloon(b); };
export function Rustford() {
  return <>
    <Static make={outside} />
    {RUST_ROOMS.map(r => <group key={r.id}><Door r={r} /><Roof r={r} /></group>)}
    <Far><Static make={interiors} /><Batwing />{PROPS.map(([n, l]) => l.length ? <Inst key={n} name={n} list={l as never} /> : null)}</Far>
    {SIGNS.map(([t, at, ry, w, sub]) => <Sign key={t} text={t} pos={at} rot={ry} w={w} sub={sub} />)}
  </>;
}
