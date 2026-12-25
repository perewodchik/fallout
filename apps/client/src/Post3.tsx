// Пост № 3 «Элеватор»: стена с воротами, мостовые, нижние этажи башен с обстановкой, рынок, касса, столовая, склад, теплица, перрон, жители.
// План и столкновения — packages/shared/src/legends/post3.ts. Сами силосы, лифт и дрезина — UnionElevator.tsx, окна — UnionPanel.tsx
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { paintFrame } from './lights';
import { ANYA, BronzeFigure } from './Figures';
import { POST, POST_BEDS, POST_COTS, POST_HUTS, POST_SACKS, POST_STALLS, POST_TENTS, POST_TOWERS, POST_WAGONS, setPost3, terrainAt, type Look } from '@db/shared';
import { net } from './net';
import { sfx } from './sfx';
import { Build, Poster, Static, type Mat } from './Vault';
import { Sign, Inst } from './Surface';
import { on } from './Points';
import { bags, bench, bunk, hash, house, searchlight, shelf, table } from './fortBuild';
import { Folk, chair, churn, deskOn, look as L, sack } from './UnionYard';
import { Door, type DoorSpec } from './doors';
import { gateShot } from './photo';

const H = Math.PI / 2, { x0, x1, z0, z1, gate, wall: WH } = POST, g0 = gate.z - gate.w / 2, g1 = gate.z + gate.w / 2;
const [T1, T2, T3, T4, T5, T6, KPP, KASSA, STOL, ZERNO, TEPL] = POST_HUTS;
const CLOTH: Mat[] = ['red', 'yellow', 'teal', 'lime', 'orange', 'mint', 'wine', 'blue'];

const SACK = new THREE.SphereGeometry(0.5, 12, 8).scale(0.74, 0.36, 0.56);

// ——— мостовые ———
function makeGround(b: Build) {
  b.box('gravel', (x0 + x1) / 2, 0.005, (z0 + z1) / 2, x1 - x0, 0.02, z1 - z0);
  // въезд: бетонные плиты со швами, местами битые; у проспекта — светлая плитка с тёмной каймой
  for (let x = 720; x < 767; x += 3) for (let i = 0; i < 2; i++) { const k = hash(x, i); if (x < 743 && k < 0.2) continue; b.box(k > 0.55 ? 'slab' : 'concrete', x + 1.5, 0.018 + k * 0.012, g0 + 1.75 + i * 3.5, 2.94, 0.03, 3.44, [0, (k - 0.5) * 0.01, 0]); }
  for (const z of [g0 - 0.15, g1 + 0.15]) b.box('slab', 755, 0.07, z, 23.4, 0.14, 0.26);
  for (let x = 767; x < 803; x += 1.5) for (let z = 339.75; z < 346; z += 1.5) { const m = Math.abs(z + 0.75 - 343) < 0.8 ? 'cream' : hash(z, x) > 0.8 ? 'concrete' : 'slab'; b.box(m, x + 0.75, 0.022 + hash(x, z) * 0.008, z + 0.75, 1.46, 0.03, 1.46); }
  for (const z of [339.7, 346.4]) b.box('dark', 785, 0.03, z, 36, 0.05, 0.14); for (let x = 803.2; x < 808.6; x += 1.2) for (let z = 340; z < 346; z += 1.2) b.box(hash(x, z + 1) > 0.5 ? 'slab' : 'concrete', x + 0.6, 0.026, z + 0.6, 1.18, 0.04, 1.18);   // площадка памятника — плиткой, как проспект
  // рынок — настил из досок, лагерь — утоптанная земля с поддонами, грузовой двор — бетон с жёлтой кромкой
  for (let x = 746.4; x < 766.9; x += 0.46) b.box(hash(x, 3) > 0.4 ? 'wood' : 'deck', x + 0.23, 0.03, 320, 0.43, 0.04, 13 + hash(x, 1) * 0.6);
  // лагерь: не сплошной тёмный круг (#069), а натоптанные пятна у костра и проходов
  for (const [i, [x, z, r]] of ([[751.5, 357.8, 2.6], [748.6, 359.4, 1.7], [754.2, 360.2, 1.9], [749.6, 355.2, 1.5], [753.8, 355.4, 1.4]] as const).entries()) b.cyl('gravel', x, 0.012 + i * 0.003, z, r, 0.01, undefined, r * (0.92 + hash(i, 4) * 0.1), 9); for (let i = 0; i < 9; i++) b.box('wood', 752.4 + Math.sin(i * 2) * 0.2, 0.05, 346.8 + i * 1.15, 1.5, 0.06, 0.9, [0, hash(i, 2) * 0.2, 0]);
  for (let x = 768.5; x < 808; x += 4) for (let i = 0; i < 2; i++) b.box(hash(x, i + 9) > 0.5 ? 'concrete' : 'slab', x + 2, 0.03, 360.2 + i * 4.1, 3.95, 0.05, 4.05); b.box('yellow', 788, 0.06, 366.7, 40, 0.02, 0.3);
  for (let x = 768; x < 804; x += 2.4) b.box(hash(x, 7) > 0.5 ? 'slab' : 'concrete', x + 1.2, 0.02, 327, 2.36, 0.03, 2.7);
}

// ——— стена: бетонные плиты с рёбрами, колючая проволока, щиты над рельсами, вышки, ворота ———
function makeWall(b: Build) {
  const run = (ax: number, az: number, bx: number, bz: number, o: number) => {
    const X = az === bz, l = X ? bx - ax : bz - az, n = Math.max(1, Math.round(l / 2.6)), cx = (ax + bx) / 2, cz = (az + bz) / 2;
    const P = (m: Mat, a: number, y: number, off: number, w: number, h: number, d: number, r?: number) => b.box(m, X ? cx + a : cx + off, y, X ? cz + off : cz + a, X ? w : d, h, X ? d : w, r ? (X ? [r, 0, 0] : [0, 0, -r]) : undefined);
    P('slab', 0, 0.3, 0, l, 0.6, 0.8); P('dark', 0, WH - 0.02, 0, l, 0.08, 0.66);
    for (let i = 0; i < n; i++) { const a = -l / 2 + (i + 0.5) * l / n, w = l / n; P(hash(i, ax + az) > 0.3 ? 'concrete' : 'slab', a, WH / 2, 0, w - 0.06, WH, 0.42); for (const s of [-1, 1]) { P('slab', a, 2.1, s * 0.22, w - 0.7, 2.3, 0.05); P('concrete', a, 2.1, s * 0.245, w - 1.1, 1.9, 0.05); } if (hash(i, az) > 0.75) P('rust', a + 0.2, 1.7, o * 0.28, 0.5, 2.6, 0.012); }
    for (let i = 0; i <= n; i++) { const a = -l / 2 + i * l / n; P('concrete', a, WH / 2, 0, 0.3, WH + 0.1, 0.62); P('dark', a, WH + 0.36, o * 0.14, 0.06, 0.8, 0.06, o * 0.4); }
    for (const [y, k] of [[0.25, 0.1], [0.5, 0.2], [0.72, 0.29]]) P('steel', 0, WH + y, o * k, l, 0.014, 0.014); for (let a = -l / 2 + 0.4; a < l / 2; a += 0.75) b.torus('steel', X ? cx + a : cx + o * 0.2, WH + 0.5, X ? cz + o * 0.2 : cz + a, 0.2, 0.01, X ? [0, H, 0] : [0, 0, 0]);
  };
  run(x0, z0, x1, z0, -1); run(x0, z1, x1, z1, 1); run(x0, z0, x0, g0, -1); run(x0, g1, x0, z1, -1); run(x1, z0, x1, z1, 1);
  for (const x of [x0, x1]) { b.box('shutter', x, 1.9, POST.rail, 0.7, 3.8, 3.8).box('hazard', x, 0.9, POST.rail, 0.74, 0.4, 3.8).box('steel', x, 3.9, POST.rail, 0.9, 0.3, 4.4); for (const s of [-1, 1]) b.box('steel', x, 2, POST.rail + s * 2, 0.9, 4, 0.3); }
  // угловые вышки: ноги, будка с бойницами, крыша, прожектор, лестница
  for (const [x, z] of POST_TOWERS) {
    const sx = x < 776 ? -1 : 1, sz = z < 344 ? -1 : 1;
    for (const a of [-1.2, 1.2]) for (const c of [-1.2, 1.2]) b.box('wood', x + a, 2.6, z + c, 0.2, 5.2, 0.2); for (const y of [1.4, 3.4]) for (const s of [-1.2, 1.2]) b.box('wood', x, y, z + s, 2.5, 0.12, 0.1, [0, 0, 0.5 * s]).box('wood', x + s, y, z, 0.1, 0.12, 2.5, [0.5 * s, 0, 0]);
    b.box('wood', x, 5.2, z, 3.2, 0.16, 3.2); for (const s of [-1.5, 1.5]) b.box('shutter', x, 5.8, z + s, 3.1, 1.1, 0.08).box('shutter', x + s, 5.8, z, 0.08, 1.1, 3.1); for (const a of [-1.45, 1.45]) for (const c of [-1.45, 1.45]) b.box('wood', x + a, 6.6, z + c, 0.12, 2.8, 0.12);
    b.cyl('roofB', x, 8.5, z, 2.7, 1.2, [0, H / 2, 0], 0.15, 4); searchlight(b, x + sx * 1.1, 6.3, z + sz * 1.1, Math.atan2(sx, sz)); for (let y = 0.4; y < 5; y += 0.4) b.box('steel', x - sx * 1.5, y, z, 0.05, 0.05, 0.6); for (const s of [-0.3, 0.3]) b.box('steel', x - sx * 1.5, 2.6, z + s, 0.06, 5.2, 0.06);
  }
  // ворота: два пилона, балка с вывеской, флагштоки
  for (const z of [g0 - 0.6, g1 + 0.6]) { b.box('concrete', x0, 2.6, z, 1.6, 5.2, 1.4).box('slab', x0, 0.5, z, 1.9, 1, 1.7).box('slab', x0, 5.3, z, 1.9, 0.3, 1.7).box('lamp', x0 - 0.86, 4.2, z, 0.1, 0.5, 0.3); b.box('hazard', x0 - 0.82, 1.7, z, 0.04, 1.2, 1.3); }
  b.box('steel', x0, 5.1, gate.z, 0.7, 0.4, gate.w).box('dark', x0, 6, gate.z, 0.3, 1.6, 7.4); for (const z of [-3.4, 0, 3.4]) b.box('steel', x0 + 0.2, 6, gate.z + z, 0.14, 1.9, 0.14);
}

// ——— ветка за стеной: рельсы выходят из-под щитов, на западе тонут в песке склона, на востоке полотно завалено осыпью ———
function makeTrack(b: Build) {
  const z = POST.rail, line = (from: number, to: number) => {
    const dir = Math.sign(to - from), n = Math.round(Math.abs(to - from) / 0.75), Y = (x: number) => terrainAt(x, z), sunk = (i: number) => 0.24 * Math.max(0, i / n - 0.35);   // чем дальше, тем глубже занесено
    for (let i = 0; i < n; i++) { const x = from + dir * (i + 0.5) * 0.75, tilt = Math.atan2(Y(x + 0.4) - Y(x - 0.4), 0.8), k = hash(i, from);
      if (k > 0.12) b.box('wood', x, Y(x) + 0.05 - sunk(i), z + (k - 0.5) * 0.12, 0.26, 0.12, 2.3, [0, (k - 0.5) * 0.1, tilt]);
      for (const s of [-0.78, 0.78]) if (i < n - (s > 0 ? 1 : 4)) b.box('rust', x, Y(x) + 0.16 - sunk(i), z + s, 0.77 / Math.cos(tilt), 0.14, 0.12, [0, 0, tilt]); }
  };
  line(x0 - 0.4, x0 - 21); line(x1 + 0.4, x1 + 7);
  // тупиковый завал у осыпи: шпалы кучей и загнутый рельс
  { const x = x1 + 7.4, y = terrainAt(x, z); for (let i = 0; i < 4; i++) b.box('wood', x + (i % 2) * 0.3, y + 0.1 + i * 0.13, z - 0.5 + i * 0.3, 0.26, 0.14, 2.2, [0, 0.5 + i * 0.7, 0]); }
}

// ——— перед воротами: фотобудка, стол проверки, порядок входа, заслоны ———
function makeOutside(b: Build) {
  const Z = 332.2; { const o = on(b, 738.4, Z); o.box('blue', 0, 1.15, -0.62, 2.1, 2.3, 0.08).box('blue', -1.01, 1.15, 0, 0.08, 2.3, 1.3).box('blue', 1.01, 1.15, 0, 0.08, 2.3, 1.3).box('blue', 0, 2.34, 0, 2.2, 0.1, 1.42).box('blue', 0.62, 1.15, 0.62, 0.82, 2.3, 0.07).box('dark', 0, 0.06, 0, 2.1, 0.1, 1.3)
    .box('yellow', 0, 2.2, 0.68, 2.14, 0.06, 0.04).box('yellow', 0, 2.5, 0.4, 2, 0.34, 0.5).box('lamp', 0, 2.5, 0.66, 1.9, 0.26, 0.02).cyl('steel', -0.4, 0.28, 0, 0.04, 0.5).cyl('red', -0.4, 0.56, 0, 0.2, 0.08).box('black', 0.5, 1.4, 0, 0.5, 0.9, 1).box('cold', 0.24, 1.5, 0, 0.02, 0.3, 0.3)
    .box('steel', 0.62, 0.95, 0.67, 0.3, 0.4, 0.03).box('black', 0.62, 0.95, 0.69, 0.18, 0.28, 0.02); for (let i = 0; i < 6; i++) o.box('red', -0.92 + i * 0.1, 1.25, 0.62, 0.1, 1.9, i % 2 ? 0.03 : 0.08); for (let i = 0; i < 4; i++) o.box('cream', 0.62, 1.5 + i * 0.14, 0.665, 0.16, 0.12, 0.01).box('dark', 0.62, 1.5 + i * 0.14, 0.672, 0.12, 0.08, 0.005); }
  { const o = deskOn(on(b, 740.2, 335.2), 1.9, 0.8); o.box('cream', -0.3, 0.805, 0.1, 0.3, 0.03, 0.22, [0, 0.2, 0]).box('teal', 0.15, 0.82, -0.1, 0.32, 0.06, 0.24).box('red', 0.15, 0.87, -0.1, 0.3, 0.04, 0.23, [0, 0.1, 0]).cyl('wood', 0.6, 0.87, 0.14, 0.035, 0.14).cyl('red', 0.6, 0.81, 0.14, 0.06, 0.03).cyl('copper', -0.75, 1, -0.15, 0.014, 0.36).cyl('green', -0.72, 1.2, -0.08, 0.14, 0.14, [0.5, 0, 0], 0.05); chair(o, 0, -0.6);
    for (const x of [-1.1, 1.1]) o.box('wood', x, 1.2, -0.5, 0.08, 2.4, 0.08).box('wood', x, 1.1, 0.5, 0.08, 2.2, 0.08); o.box('roofR', 0, 2.36, 0, 2.6, 0.05, 1.6, [0.1, 0, 0]); }
  // щит «как войти», бетонные заслоны, мешки, перила очереди
  { const o = on(b, 732, 330.4); for (const x of [-1.4, 1.4]) o.box('steel', x, 1.5, 0, 0.1, 3, 0.1); o.box('navy', 0, 2, 0.02, 3.2, 1.9, 0.08); }
  for (const [x, z] of [[728, 333.4], [728, 346.6]]) b.box('concrete', x, 0.5, z, 1.4, 1, 1.4).box('hazard', x, 0.8, z, 1.42, 0.3, 1.42); bags(b, 738.6, 348.6, 6, true);
  for (let i = 0; i < 5; i++) b.cyl('yellow', 731 + i * 2.2, 0.5, 343.9, 0.04, 1).sphere('yellow', 731 + i * 2.2, 1.02, 343.9, 0.06); b.box('rust', 735.4, 0.94, 343.9, 8.8, 0.03, 0.03);
  for (const z of [329, 351]) { b.cyl('steel', 741.6, 4, z, 0.07, 8); }
}

// ——— нижние этажи башен ———
function makeTowers(b: Build) {
  const o: [typeof T1, Mat, Mat, Mat][] = [[T1, 'slab', 'green', 'wood'], [T2, 'slab', 'emerald', 'marble'], [T3, 'slab', 'lime', 'wood'], [T4, 'slab', 'mint', 'wood'], [T5, 'slab', 'cream', 'tile'], [T6, 'slab', 'sand', 'wood']];
  for (const [h, mat, inner, floor] of o) house(b, h, { mat, inner, floor, win: 4, winY: 2.2, dh: 2.6, trim: 'steelRound', blind: h === T2 ? 'n' : '' });   // в казначействе задняя стена — стена хранилища
  // столбы света под потолком
  for (const h of [T1, T2, T3, T4, T5, T6]) for (const s of [-2.6, 2.6]) b.box('steel', h.x, 4.02, h.z + s, 3.2, 0.08, 0.3).box('lamp', h.x, 3.96, h.z + s, 3, 0.05, 0.18);
  // 1 · казарма: стол с картой, стена карт, койки, оружейная стойка, прилавок каптенармуса
  table(b, 774, 331.4, 2.4, 0.9); b.box('cream', 773.8, 0.82, 331.4, 1.3, 0.01, 0.7, [0, 0.1, 0]).cyl('green', 774.9, 1.02, 331.3, 0.1, 0.1, undefined, 0.04).cyl('copper', 774.9, 0.9, 331.3, 0.02, 0.2).box('dark', 773, 0.86, 331.6, 0.3, 0.1, 0.2).box('wood', 774, 2.2, 328.74, 4.4, 2.1, 0.08).box('sand', 774, 2.2, 328.8, 4.1, 1.8, 0.02);
  for (let i = 0; i < 7; i++) b.box('red', 772.4 + i * 0.5, 1.8 + hash(i, 2) * 0.9, 328.83, 0.5, 0.03, 0.01, [0, 0, hash(i, 5) - 0.4]).sphere(i % 2 ? 'red' : 'blue', 772.3 + i * 0.55, 1.6 + hash(i, 4) * 1.2, 328.84, 0.05);
  bunk(b, 769.7, 333.4, -1); bunk(b, 769.7, 336.4, -1); b.box('green', 770, 0.25, 329.4, 1.1, 0.5, 0.6).box('green', 770, 0.54, 329.4, 1.14, 0.1, 0.64).box('steel', 770, 0.46, 329.73, 0.12, 0.14, 0.03);
  b.box('wood', 777.2, 0.5, 335.2, 0.7, 1, 3.6).box('steel', 777.2, 1.03, 335.2, 0.86, 0.06, 3.7).box('green', 777.2, 1.15, 334.2, 0.4, 0.18, 0.6).box('crateBox', 777.2, 1.18, 336.3, 0.5, 0.24, 0.5); shelf(b, 778.85, 0, 335.2, 4, false, 4, 2.4);
  b.box('wood', 777.6, 1, 329.1, 2.6, 2, 0.5); for (let i = 0; i < 6; i++) b.box('dark', 776.6 + i * 0.4, 1.15, 329.42, 0.07, 1.2, 0.1).box('wood', 776.6 + i * 0.4, 0.62, 329.43, 0.09, 0.5, 0.14);
  // 2 · казначейство: стойка с латунной решёткой, круглая дверь хранилища, печатный станок, стол казначея
  b.box('wood', 785, 0.55, 334.8, 7.2, 1.1, 0.7).box('marble', 785, 1.13, 334.8, 7.4, 0.08, 0.9).box('gold', 785, 2.4, 334.8, 7.2, 0.1, 0.12); for (let i = 0; i <= 36; i++) { const x = 781.4 + i * 0.2; if (Math.abs(x - 785) < 0.55) continue; b.cyl('gold', x, 1.78, 334.8, 0.014, 1.2); } for (const x of [781.4, 784.4, 785.6, 788.6]) b.box('wood', x, 1.75, 334.8, 0.12, 1.3, 0.14); for (let i = 0; i < 5; i++) b.cyl('copper', 784.6, 1.19 + i * 0.016, 334.6, 0.06, 0.014);
  // хранилище: дверь утоплена в бетонную раму у глухой задней стены (раньше плоская плита с кругом стояла поверх окна)
  { const v = on(b, 788.6, 328.68), y = 1.45;
    v.box('concrete', 0, 3.02, 0.3, 3.4, 0.56, 0.6).box('concrete', 0, 0.08, 0.3, 3.4, 0.16, 0.6).box('concrete', -1.5, y, 0.3, 0.4, 2.6, 0.6).box('concrete', 1.5, y, 0.3, 0.4, 2.6, 0.6).box('black', 0, y, 0.04, 2.6, 2.6, 0.06);
    v.box('steel', -1.32, y, 0.61, 0.06, 2.6, 0.04).box('steel', 1.32, y, 0.61, 0.06, 2.6, 0.04).box('steel', 0, 2.76, 0.61, 2.7, 0.06, 0.04).box('steel', 0, 0.15, 0.61, 2.7, 0.06, 0.04);
    v.cyl('steel', 0, y, 0.3, 1.16, 0.42, [H, 0, 0], 1.16, 40).cyl('dark', 0, y, 0.52, 1.0, 0.04, [H, 0, 0], 1.0, 40).ring('copper', 0, y, 0.55, 0.82, 0.035).ring('steel', 0, y, 0.6, 0.3, 0.04).cyl('steel', 0, y, 0.6, 0.08, 0.16, [H, 0, 0]);
    for (let i = 0; i < 3; i++) v.box('steel', 0, y, 0.66, 0.7, 0.05, 0.05, [0, 0, i * Math.PI / 3]); for (let i = 0; i < 12; i++) v.cyl('copper', Math.cos(i * Math.PI / 6) * 0.92, y + Math.sin(i * Math.PI / 6) * 0.92, 0.55, 0.045, 0.06, [H, 0, 0]);
    for (const hy of [y - 0.65, y + 0.65]) v.cyl('dark', 1.18, hy, 0.5, 0.11, 0.42).box('steel', 1.0, hy, 0.5, 0.36, 0.14, 0.1);
    v.box('hazard', 0, 0.012, 0.95, 2.6, 0.012, 0.18); }
  table(b, 781.8, 332, 0.9, 1.7); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) b.sphere(j === 2 ? 'dark' : 'copper', 781.7 + j * 0.06, 0.86, 331.8 + i * 0.08, 0.022); b.box('yellow', 781.8, 0.85, 332.6, 0.24, 0.1, 0.14);
  b.box('tech', 783.6, 0.55, 329.6, 2.6, 1.1, 1.3).cyl('steel', 783.2, 1.25, 329.6, 0.28, 1.2, [H, 0, 0], 0.28, 20).cyl('dark', 783.9, 1.2, 329.6, 0.2, 1.2, [H, 0, 0], 0.2, 20).box('lime', 784.6, 1.14, 329.6, 0.7, 0.02, 0.9).torus('red', 782.2, 1.1, 330.28, 0.3, 0.03).box('green', 784.7, 1.2, 329.5, 0.5, 0.1, 0.24);
  // 3 · комиссариат: стол на помосте, знамя и печать Союза, сейф, бидоны избиркома, скамьи для посетителей
  b.box('carpetR', 798, 0.07, 335, 1.8, 0.02, 8.4).box('wood', 798, 0.5, 331.2, 3, 0.8, 0.9).box('wood', 798, 0.92, 331.2, 3.2, 0.07, 1.05).box('gold', 798, 0.5, 331.67, 0.5, 0.5, 0.02).box('cream', 797.4, 0.97, 331.3, 0.4, 0.04, 0.3).box('teal', 798.9, 1, 331.1, 0.34, 0.1, 0.26).cyl('wood', 798.2, 1.03, 331.4, 0.04, 0.14).cyl('copper', 796.8, 1.1, 331, 0.02, 0.3).cyl('green', 796.8, 1.28, 331.05, 0.13, 0.13, [0.4, 0, 0], 0.05);
  b.box('wood', 798, 2.4, 328.74, 2.2, 2.6, 0.06).box('navy', 798, 2.4, 328.79, 2, 2.4, 0.03).cyl('gold', 798, 2.6, 328.84, 0.5, 0.04, [H, 0, 0], 0.5, 28).cyl('navy', 798, 2.6, 328.87, 0.4, 0.02, [H, 0, 0], 0.4, 28).box('gold', 798, 2.6, 328.89, 0.05, 0.6, 0.02); for (const k of [-1, 1]) for (let i = 0; i < 4; i++) b.box('gold', 798 + k * 0.1, 2.45 + i * 0.11, 328.89, 0.16, 0.05, 0.02, [0, 0, k * 0.7]);
  for (const k of [-1.9, 1.9]) b.cyl('copper', 798 + k, 1.5, 329.3, 0.025, 3).box('red', 798 + k + 0.28, 2.3, 329.3, 0.56, 1.2, 0.03).cyl('dark', 798 + k, 0.06, 329.3, 0.2, 0.1);
  { const v = on(b, 802.4, 329.3); v.box('green', 0, 0.55, 0, 0.9, 1.1, 0.8).box('dark', 0, 0.55, 0.41, 0.74, 0.94, 0.02).ring('steel', 0.1, 0.6, 0.45, 0.1, 0.018).box('copper', -0.24, 0.6, 0.44, 0.05, 0.22, 0.04); }
  { const v = on(b, 801.8, 335.6, -H); v.box('wood', 0, 0.76, 0, 2.8, 0.06, 0.9).box('velvet', 0, 0.8, 0, 2.86, 0.03, 0.96).box('velvet', 0, 0.5, 0.48, 2.86, 0.6, 0.02); for (const x of [-1.3, 1.3]) for (const z of [-0.38, 0.38]) v.box('wood', x, 0.37, z, 0.07, 0.74, 0.07); for (const x of [-0.9, 0, 0.9]) churn(v, x, 0, 0.81); for (const [x, m] of [[-0.9, 'blue'], [0, 'green'], [0.9, 'yellow']] as const) v.box(m, x, 1.1, 0.195, 0.2, 0.16, 0.01); }
  // стол переговоров по Водному договору: на месте скамей для посетителей, на виду у коменданта (раньше стоял посреди проспекта под навесом)
  { const o = on(b, 795.2, 335.5); for (const x of [-0.85, 0, 0.85]) { chair(o, x, -0.95); chair(o, x, 0.95, Math.PI); } for (const x of [-1.15, 1.15]) for (const z of [-0.45, 0.45]) o.box('wood', x, 0.37, z, 0.07, 0.74, 0.07);
    o.box('wood', 0, 0.76, 0, 2.6, 0.05, 1.1).box('blue', 0, 0.79, 0, 2.7, 0.012, 1.2).box('blue', 0, 0.62, 0.6, 2.7, 0.34, 0.01).box('blue', 0, 0.62, -0.6, 2.7, 0.34, 0.01).cyl('cold', 0, 0.92, 0, 0.07, 0.24, undefined, 0.04);
    for (const x of [-0.85, 0, 0.85]) o.box('cream', x, 0.8, 0.32, 0.24, 0.006, 0.32, [0, (x - 0.2) * 0.15, 0]).box('cream', x, 0.8, -0.32, 0.24, 0.006, 0.32, [0, x * 0.12, 0]); }
  b.box('wood', 793.3, 1.05, 330.8, 0.6, 2.1, 3.2); for (let i = 0; i < 4; i++) for (let j = 0; j < 14; j++) b.box(pickM(i * 5 + j * 3), 793.62, 0.34 + i * 0.48, 329.4 + j * 0.21, 0.06, 0.36, 0.16);
  // 4 · мастерская и школа: мольберт, стол с красками, сохнущие плакаты, парты, доска
  { const v = on(b, 770.6, 355.8, Math.PI + 0.3); for (const x of [-0.35, 0.35]) v.box('wood', x, 0.95, 0.05, 0.05, 1.8, 0.05, [-0.14, 0, x * -0.25]); v.box('wood', 0, 0.85, -0.3, 0.05, 1.7, 0.05, [0.3, 0, 0]).box('cream', 0, 1.25, 0.08, 1, 1.2, 0.03, [-0.14, 0, 0]).box('sand', 0, 1.42, 0.11, 1.06, 0.9, 0.03, [-0.14, 0, 0.03]); }
  table(b, 775.6, 356.6, 3, 0.9, 0.85); for (let i = 0; i < 8; i++) b.cyl(CLOTH[i], 774.4 + i * 0.34, 0.93, 356.6 + (i % 2) * 0.2, 0.08, 0.16); for (let i = 0; i < 6; i++) b.box(i % 2 ? 'cream' : 'lime', 770.2 + i * 1.4, 2.9, 353.4, 0.9, 1.2, 0.01).box(CLOTH[i], 770.2 + i * 1.4, 3, 353.39, 0.7, 0.5, 0.012).box('dark', 770.2 + i * 1.4, 2.55, 353.39, 0.6, 0.07, 0.012); b.box('dark', 774, 3.54, 353.4, 10, 0.02, 0.02);
  for (const z of [349.6, 351.8]) { table(b, 776.8, z, 2, 0.7, 0.75); bench(b, 776.8, z + 0.75, 1.8); for (const k of [-0.5, 0.5]) b.box('cream', 776.8 + k, 0.77, z, 0.3, 0.02, 0.24, [0, k, 0]); } b.box('wood', 776.8, 1.9, 346.72, 2.6, 1.4, 0.06).box('green', 776.8, 1.9, 346.77, 2.4, 1.2, 0.03).box('cream', 776.4, 2.1, 346.8, 1.2, 0.04, 0.01).box('cream', 776.6, 1.8, 346.8, 1.5, 0.03, 0.01);
  // 5 · лазарет: койки за ширмами, стойка, шкаф с лекарствами
  for (const [x, z] of POST_COTS) { const s = x < 786 ? 1 : -1; b.box('steel', x, 0.42, z, 1, 0.08, 2.08).box('cream', x, 0.55, z, 0.92, 0.18, 1.95).box('lime', x, 0.68, z - 0.75, 0.6, 0.1, 0.36).box('teal', x, 0.66, z + 0.4, 0.96, 0.05, 1.1); for (const a of [-0.45, 0.45]) for (const c of [-1, 1]) b.box('steel', x + a, 0.4, z + c, 0.05, 0.8, 0.05); b.box('mint', x + s * 0.2, 1.1, z + 1.4, 1.5, 1.7, 0.03).cyl('steel', x + s * 0.7, 1.1, z - 0.9, 0.015, 2).sphere('cold', x + s * 0.7, 1.9, z - 0.9, 0.09); }
  b.box('cream', 786, 0.5, 354.2, 3, 1, 0.7).box('steel', 786, 1.03, 354.2, 3.1, 0.05, 0.84).box('red', 786, 0.55, 353.84, 0.5, 0.14, 0.02).box('red', 786, 0.55, 353.84, 0.14, 0.5, 0.02).box('lime', 786, 1.05, 356.9, 4, 2.1, 0.45); for (let r = 0; r < 4; r++) for (let i = 0; i < 18; i++) b.cyl(pickM(r * 3 + i), 784.2 + i * 0.21, 0.42 + r * 0.48, 356.62, 0.06, 0.2);
  // 6 · архив: стеллажи дел до потолка, стол с лампой, пюпитр с дневником, витрина, глобус, часы
  for (const [x, z, l, s] of [[793.3, 354, 5.4, 1], [802.7, 353.6, 6.4, -1]] as const) { b.box('wood', x - s * 0.22, 1.2, z, 0.06, 2.4, l); for (let i = 0; i < 6; i++) b.box('wood', x, 0.1 + i * 0.46, z, 0.5, 0.04, l); for (let i = 0; i < 5; i++) for (let a = -l / 2 + 0.2; a < l / 2 - 0.1; a += 0.17) if (hash(i, a + z) > 0.08) b.box(pickM(Math.floor(hash(a, i) * 9)), x + s * 0.04, 0.3 + i * 0.46, z + a, 0.32, 0.3 + hash(a, i + 2) * 0.08, 0.13, [(hash(i, a) - 0.5) * 0.16, 0, 0]); }
  table(b, 798, 353.8, 2.2, 0.8); b.box('cream', 797.8, 0.83, 353.8, 0.5, 0.04, 0.36, [0, 0.1, 0]).cyl('copper', 798.8, 0.95, 353.8, 0.02, 0.3).cyl('green', 798.8, 1.12, 353.8, 0.15, 0.12, undefined, 0.06).cyl('red', 797.2, 0.88, 353.7, 0.05, 0.12).box('crateBox', 798.2, 0.9, 354, 0.4, 0.16, 0.3);
  { const v = on(b, 794.8, 350, Math.PI); v.box('wood', 0, 0.55, 0, 0.5, 1.1, 0.4).box('wood', 0, 1.16, 0.05, 0.8, 0.05, 0.56, [0.35, 0, 0]).box('red', 0, 1.2, 0.06, 0.5, 0.03, 0.36, [0.35, 0, 0]).box('cream', 0, 1.225, 0.06, 0.46, 0.03, 0.32, [0.35, 0, 0]); }
  b.box('wood', 801, 0.42, 349.2, 0.9, 0.84, 0.55).box('glass', 801, 1.07, 349.2, 0.84, 0.44, 0.5).box('red', 801, 0.88, 349.2, 0.6, 0.04, 0.36).box('cream', 801, 0.92, 349.2, 0.3, 0.05, 0.22); for (const a of [-0.42, 0.42]) for (const c of [-0.25, 0.25]) b.box('copper', 801 + a, 1.07, 349.2 + c, 0.025, 0.44, 0.025); b.sphere('teal', 795.4, 1.3, 356.6, 0.34).cyl('copper', 795.4, 0.5, 356.6, 0.04, 1).cyl('wood', 795.4, 0.04, 356.6, 0.3, 0.06);
}
const pickM = (i: number): Mat => (['cream', 'teal', 'rust', 'sand', 'red', 'green', 'wood', 'navy'] as Mat[])[((i % 8) + 8) % 8];

// ——— караульная, касса, столовая, склад, теплица ———
function makeHouses(b: Build) {
  house(b, KPP, { mat: 'concrete', inner: 'green', floor: 'concrete', win: 3.4, winY: 1.8, dh: 2.3, trim: 'hazard' }); house(b, KASSA, { mat: 'teal', inner: 'cream', floor: 'checker', win: 3.6, winY: 1.8, dh: 2.3, trim: 'gold' });
  house(b, STOL, { mat: 'cream', inner: 'lime', floor: 'wood', win: 3, winY: 1.7, dh: 2.3, trim: 'wood' }); house(b, ZERNO, { mat: 'shutter', inner: 'rib', floor: 'deck', win: 5, winY: 3.8, dh: 3, trim: 'hazard' });
  for (const h of [KPP, KASSA, STOL]) b.box('lamp', h.x, h.h - 0.06, h.z, 2.2, 0.05, 0.2).box('steel', h.x, h.h - 0.02, h.z, 2.4, 0.06, 0.34); for (const k of [-4, 1, 6]) b.box('lamp', ZERNO.x + k - 1, 4.4, ZERNO.z, 0.2, 0.06, 3);
  // караульная: стол дежурного, рация, решётка камеры с нарами, доска нарядов
  table(b, 747, 331, 2, 0.8); b.box('green', 746.4, 0.96, 330.9, 0.5, 0.32, 0.34).box('amber', 746.4, 1, 331.08, 0.3, 0.08, 0.01).cyl('dark', 746.2, 1.4, 330.9, 0.008, 0.6).box('cream', 747.5, 0.82, 331.1, 0.3, 0.02, 0.4).cyl('red', 747.8, 0.87, 330.9, 0.04, 0.1);
  for (let i = 0; i < 15; i++) b.cyl('steel', 750.4, 1.5, 328.8 + i * 0.19, 0.018, 2.9); for (const y of [0.1, 1.4, 2.7]) b.box('steel', 750.4, y, 330.1, 0.05, 0.06, 2.8); b.box('wood', 751.1, 0.45, 329.9, 0.6, 0.08, 2); b.box('wood', 744.74, 1.8, 331.6, 0.05, 1.2, 1.8).box('cream', 744.78, 1.8, 331.6, 0.02, 1, 1.6);
  for (let i = 0; i < 5; i++) b.box('dark', 744.8, 1.45 + i * 0.18, 331.6, 0.01, 0.03, 1.3); b.box('green', 745.3, 0.9, 329.3, 0.9, 1.8, 0.5);
  // касса: прилавок во всю ширину, решётка, две лампы, мешочки, очередь за верёвкой
  b.box('wood', 761.6, 0.55, 330.6, 7.6, 1.1, 0.6).box('wood', 761.6, 1.12, 330.6, 7.7, 0.06, 0.78).box('teal', 761.6, 2.7, 330.6, 7.6, 0.3, 0.2); for (let i = 0; i <= 38; i++) { const x = 757.8 + i * 0.2; if (Math.abs(x - 760.4) < 0.6 || Math.abs(x - 763.4) < 0.6) continue; b.cyl('copper', x, 1.85, 330.6, 0.012, 1.42); } for (const x of [759.8, 761, 762.8, 764]) b.box('wood', x, 1.85, 330.6, 0.1, 1.42, 0.12);
  for (let i = 0; i < 7; i++) b.cyl('copper', 762.9 + (i % 3) * 0.14, 1.17 + Math.floor(i / 3) * 0.02, 330.5, 0.06, 0.016); b.box('yellow', 763.8, 1.2, 330.5, 0.24, 0.08, 0.14).box('yellow', 760, 1.2, 330.4, 0.24, 0.08, 0.14).box('tech', 764.9, 0.6, 328.2, 1, 1.2, 0.7).box('wood', 758.6, 1, 327.98, 1.6, 2, 0.3); for (let i = 0; i < 4; i++) b.box('burlap', 758 + i * 0.4, 1.15, 328.2, 0.3, 0.3, 0.2);
  for (const x of [759.4, 762]) b.cyl('gold', x, 0.5, 332.6, 0.03, 1).sphere('gold', x, 1.02, 332.6, 0.05).cyl('gold', x, 0.03, 332.6, 0.14, 0.05); b.box('wine', 760.7, 0.86, 332.6, 2.6, 0.05, 0.05);
  // столовая: раздача с котлами, плита с трубой, два стола, меню
  b.box('wood', 761, 0.5, 352, 6, 1, 0.6).box('steel', 761, 1.03, 352, 6.1, 0.05, 0.76); for (const [x, m] of [[759, 'green'], [760, 'steel'], [762.6, 'red']] as const) b.cyl(m, x, 1.2, 352, 0.24, 0.3, undefined, 0.26, 20); for (let i = 0; i < 6; i++) b.cyl('lime', 763.5, 1.08 + i * 0.025, 352, 0.13, 0.02); b.box('dark', 758.2, 0.5, 353.7, 2, 1, 0.6).box('amber', 758.2, 0.5, 353.39, 0.5, 0.2, 0.02).cyl('dark', 757.6, 2.2, 353.7, 0.1, 2.4);
  for (const x of [758, 764.2]) { table(b, x, 349.1, 1.8, 0.9); for (const s of [-0.75, 0.75]) bench(b, x, 349.1 + s, 1.7); for (let i = 0; i < 4; i++) b.cyl(i % 2 ? 'lime' : 'copper', x - 0.6 + i * 0.4, 0.84, 349.1 + (i % 2) * 0.24 - 0.12, 0.1, 0.05, undefined, 0.13); } b.box('wood', 765.74, 1.8, 350.6, 0.05, 1.2, 1.6).box('dark', 765.7, 1.8, 350.6, 0.03, 1.06, 1.46); for (let i = 0; i < 5; i++) b.box('cream', 765.67, 2.15 - i * 0.18, 350.6, 0.01, 0.04, 1 - hash(i, 1) * 0.4);
  // зерновой склад: горы мешков, весы, бункер, тележка
  // мешки (0,74 × 0,56 м) ровной сеткой по середине штабеля: раньше ряд начинался от края и последний мешок вылезал за коробку на 0,3 м
  for (const [x, z, w, d, h] of POST_SACKS) { const na = Math.floor((w - 0.74) / 0.66) + 1, nc = Math.floor((d - 0.56) / 0.5) + 1; for (let y = 0; y < h - 0.2; y += 0.3) for (let ia = 0; ia < na; ia++) for (let ic = 0; ic < nc; ic++) { const a = (ia - (na - 1) / 2) * 0.66, c = (ic - (nc - 1) / 2) * 0.5; if (y < h - 0.5 || hash(a, c) > 0.3) { if (y > 0 && y < h - 0.7 && Math.abs(a) < w / 2 - 0.9 && Math.abs(c) < d / 2 - 0.7) continue; b.add('burlap', SACK, [x + a + (hash(a, y) - 0.5) * 0.08, y + 0.17, z + c], [0, (hash(c, a + y) - 0.5) * 0.3, 0]); } } }
  b.cyl('tech', 783.2, 2.6, 321.6, 1.2, 2, undefined, 1.3, 24).cyl('tech', 783.2, 1.2, 321.6, 0.3, 0.9, undefined, 1.2, 24); for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('steel', 783.2 + a * 0.9, 1, 321.6 + c * 0.9, 0.12, 2, 0.12); b.box('steel', 772, 0.1, 323.6, 1.3, 0.16, 1).box('steel', 772, 0.8, 324.05, 0.1, 1.4, 0.1).cyl('cream', 772, 1.5, 324, 0.24, 0.06, [H, 0, 0], 0.24, 20);
  // теплица: стальной каркас со стеклом, грядки, трубы полива, лампы
  { const h = TEPL, a0 = h.x - h.w / 2, a1 = h.x + h.w / 2, c0 = h.z - h.d / 2, c1 = h.z + h.d / 2; b.box('soil', h.x, 0.03, h.z, h.w, 0.04, h.d).box('slab', h.x, 0.06, h.z, h.w, 0.04, 2.6);
    for (const z of [c0, c1]) { b.box('concrete', h.x, 0.35, z, h.w, 0.7, 0.3).box('glass', h.x, 2.1, z, h.w, 2.8, 0.04); for (let i = 0; i <= 10; i++) b.box('cream', a0 + i * h.w / 10, 2.1, z, 0.08, 2.9, 0.1); for (const y of [0.76, 2.1, 3.5]) b.box('cream', h.x, y, z, h.w, 0.08, 0.1); }
    for (const x of [a0, a1]) for (const s of x === a0 ? [-1, 1] : [0]) { const l = s ? h.d / 2 - 1.1 : h.d, z = h.z + s * (1.1 + l / 2); b.box('concrete', x, 0.35, z, 0.3, 0.7, l).box('glass', x, 2.1, z, 0.04, 2.8, l); for (const k of [-0.5, 0, 0.5]) b.box('cream', x, 2.1, z + k * l, 0.1, 2.9, 0.08); b.box('cream', x, 3.5, z, 0.1, 0.08, l); }
    const rise = 1.5, run = h.d / 2, an = Math.atan2(rise, run), L2 = Math.hypot(rise, run); for (const s of [-1, 1]) { b.box('glass', h.x, 3.5 + rise / 2, h.z + s * run / 2, h.w, 0.04, L2, [s * an, 0, 0]); for (let i = 0; i <= 10; i++) b.box('cream', a0 + i * h.w / 10, 3.52 + rise / 2, h.z + s * run / 2, 0.08, 0.08, L2, [s * an, 0, 0]); } b.box('cream', h.x, 5.02, h.z, h.w, 0.12, 0.14);
    for (const [x, z] of POST_BEDS) { b.box('wood', x, 0.35, z, 13, 0.7, 1.5).box('soil', x, 0.7, z, 12.8, 0.04, 1.3).cyl('copper', x, 2.3, z, 0.03, 13, [0, 0, H]).box('grow', x, 2.9, z, 11, 0.05, 0.14); for (const rx of [793.1, 799.9]) b.cyl('copper', rx, 3.2, z, 0.012, 1.8); /* подвесы: держат трубу полива и лампу, уходят к стропилам */ for (let i = 0; i < 26; i++) for (const c of [-0.36, 0.36]) { const q = hash(i, c + z), px = x - 6.1 + i * 0.49; b.sprout(px, 0.71, z + c, 0.55 + q * 0.35, q > 0.5 ? z < 320 ? 'red' : 'yellow' : undefined); } }
    b.cyl('rust', 789.6, 0.9, 324, 0.5, 1.4).torus('dark', 789.6, 1.3, 324, 0.51, 0.02, [H, 0, 0]); }
}

// ——— рынок ———
/** Прилавок: столешница, стойки, полосатый навес, товар по виду лавки */
function stall(b: Build, x: number, z: number, s: 1 | -1, kind: number) {
  const o = on(b, x, z, s > 0 ? 0 : Math.PI), m = CLOTH[kind % 8], m2: Mat = kind % 2 ? 'cream' : 'lime'; o.box('wood', 0, 0.5, 0, 3.1, 0.94, 0.9).box('wood', 0, 1, 0.04, 3.3, 0.07, 1.14).box(m, 0, 0.6, 0.5, 3.1, 0.7, 0.02);
  for (const a of [-1.58, 1.58]) o.box('wood', a, 1.3, 0.5, 0.09, 2.6, 0.09).box('wood', a, 1.45, -1.5, 0.09, 2.9, 0.09); for (let i = 0; i < 8; i++) o.box(i % 2 ? m2 : m, -1.54 + i * 0.44, 2.72, -0.42, 0.44, 0.04, 2.6, [0.12, 0, 0]).box(i % 2 ? m2 : m, -1.54 + i * 0.44, 2.46, 0.88, 0.42, 0.26 + (i % 2) * 0.06, 0.02);
  const r = (i: number, k = 0) => hash(i + x, k + z);
  // товар в размер руки и в таре: раньше лежали ряды мячей по 26 см и оранжевые кирпичи (#075)
  const tray = (cx: number, cz: number, w: number, d: number) => o.box('wood', cx, 1.09, cz, w, 0.04, d).box('wood', cx, 1.14, cz - d / 2, w, 0.1, 0.025).box('wood', cx, 1.14, cz + d / 2, w, 0.1, 0.025).box('wood', cx - w / 2, 1.14, cz, 0.025, 0.1, d).box('wood', cx + w / 2, 1.14, cz, 0.025, 0.1, d);
  if (kind === 0) { o.box('burlap', 0, 1.07, 0.05, 2.8, 0.01, 0.7); for (let i = 0; i < 9; i++) o.cyl('crust', -1.2 + (i % 5) * 0.5 + (i > 4 ? 0.25 : 0), 1.15, i > 4 ? 0.24 : -0.1, 0.08, 0.28, [0, r(i) * 0.6, H], 0.08, 12); for (let i = 0; i < 4; i++) o.ball('crust', 0.9 + (i % 2) * 0.2, 1.1 + Math.floor(i / 2) * 0.12, -0.22 + (i % 2) * 0.1, 0.1); }   // хлеб: батоны на мешковине, караваи горкой
  else if (kind === 1) { for (let i = 0; i < 16; i++) o.cyl(CLOTH[i % 5], -1.35 + (i % 8) * 0.38, 1.14 + Math.floor(i / 8) * 0.22, 0.1, 0.09, 0.2); sack(o, -1, 1.04, -0.1); sack(o, 1.1, 0, 0.9); }   // консервы, вода
  else if (kind === 2) { for (let i = 0; i < 12; i++) o.box(i % 3 ? 'steel' : 'rust', -1.3 + (i % 6) * 0.5, 1.08, i > 5 ? 0.28 : -0.12, 0.3, 0.06 + r(i) * 0.08, 0.1, [0, r(i, 1) * 3, 0]); for (let i = 0; i < 5; i++) o.box('steel', -1.1 + i * 0.5, 2, -1.45, 0.06, 0.6, 0.04).box('wood', -1.1 + i * 0.5, 1.7, -1.45, 0.07, 0.26, 0.06); }   // инструмент
  else if (kind === 3) { for (let i = 0; i < 6; i++) o.box(CLOTH[(i * 3) % 8], -1.25 + i * 0.5, 1.12 + r(i) * 0.06, 0, 0.42, 0.16 + r(i) * 0.14, 0.5); for (let i = 0; i < 4; i++) o.box(CLOTH[i + 2], -1.1 + i * 0.75, 1.95, -1.46, 0.6, 1, 0.02, [0, 0, (r(i) - 0.5) * 0.06]); }   // ткани
  else if (kind === 4) { for (const [k, cx] of [[0, -0.95], [1, 0], [2, 0.95]] as const) { tray(cx, 0.05, 0.84, 0.6); for (let i = 0; i < (k === 1 ? 6 : 16); i++) { const u = (r(i, k) - 0.5) * 0.66, v = (r(i, k + 3) - 0.5) * 0.44, top = i >= (k === 1 ? 4 : 10) ? 1 : 0; if (k === 1) o.ball('leaf', cx + u * 0.8, 1.2 + top * 0.12, 0.05 + v * 0.8, 0.1); else if (k === 0) o.ball('red', cx + u, 1.16 + top * 0.07, 0.05 + v, 0.05); else o.cyl('orange', cx + u, 1.15 + top * 0.04, 0.05 + v, 0.012, 0.17, [H, r(i) * 3, 0], 0.028, 8); } } }   // овощи: помидоры, капуста, морковь — в ящиках
  else if (kind === 5) for (let i = 0; i < 8; i++) { o.cyl('rust', -1.3 + i * 0.37, 1.16, 0.06, 0.12, 0.24, undefined, 0.08).cyl('copper', -1.3 + i * 0.37, 1.32, 0.06, 0.05, 0.08); }   // горшки
  else if (kind === 6) { tray(-0.5, 0.05, 1.5, 0.66); for (let i = 0; i < 8; i++) { const fx = -1.1 + (i % 4) * 0.38, fz = i > 3 ? 0.22 : -0.12; o.cyl('tech', fx, 1.14, fz, 0.02, 0.3, [0, 0.3, H], 0.045, 8).box('tech', fx - 0.17, 1.14, fz - 0.05, 0.05, 0.02, 0.09, [0, 0.3, 0]); } o.cyl('teal', 1, 1.3, -0.1, 0.2, 0.5); for (let i = 0; i < 5; i++) o.cyl('tech', -1.2 + i * 0.45, 2.05, -1.45, 0.018, 0.34, undefined, 0.04, 8); }   // рыба: в лотке и вяленая на верёвке
  else { o.box('crateBox', -1, 1.2, 0, 0.6, 0.3, 0.4).box('wine', 0.2, 1.06, 0, 0.9, 0.02, 0.6).cyl('steel', 0.1, 1.12, 0, 0.032, 0.1, undefined, 0.038, 16).cyl('leather', 0.1, 1.168, 0, 0.034, 0.006, undefined, 0.034, 16)   // стакан в подстаканнике, а не белёная банка
    .cyl('copper', 0.6, 1.1, 0, 0.09, 0.06, undefined, 0.12, 20).cyl('copper', 0.6, 1.24, 0, 0.13, 0.22, undefined, 0.11, 20).cyl('dark', 0.6, 1.4, 0, 0.03, 0.1, undefined, 0.03, 10).box('dark', 0.45, 1.18, 0, 0.08, 0.02, 0.02); }   // чай у сплетника: самовар с трубой и краником
  for (const a of [-1.2, 1.2]) o.box('crateBox', a, 0.22, -0.9, 0.5, 0.44, 0.4);
}
function makeMarket(b: Build) {
  POST_STALLS.forEach(([x, z, s], i) => stall(b, x, z, s, [3, 0, 1, 4, 2, 5, 6, 7][i]));
  // гирлянды над рядом, арка входа, доска курса, доска дел, бочки и ящики по углам
  for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const x = 747 + i * 1.7, y = 3.5 - Math.sin((i % 6) / 5 * Math.PI) * 0.35; b.sphere(i % 3 ? 'amber' : 'lamp', x, y, 317.8 + k * 1.5, 0.05); if (i < 11) b.box('dark', x + 0.85, y + 0.04, 317.8 + k * 1.5, 1.7, 0.012, 0.012); }
  for (const x of [752, 757.2]) b.box('wood', x, 1.8, 334.8, 0.18, 3.6, 0.18); b.box('wood', 754.6, 3.55, 334.8, 5.8, 0.18, 0.2).box('roofR', 754.6, 3.8, 334.8, 6, 0.05, 1, [0.2, 0, 0]);
  for (const z of [319.9, 322.1]) b.box('wood', 767, 1.2, z, 0.12, 2.4, 0.12); b.box('dark', 767, 1.6, 321, 0.1, 1.5, 2.4).box('wood', 767, 2.4, 321, 0.14, 0.1, 2.6);
  { const o = on(b, 750.5, 345.8, Math.PI); for (const x of [-1.35, 1.35]) o.box('wood', x, 1.25, 0, 0.12, 2.5, 0.12); o.box('wood', 0, 1.5, 0, 2.7, 1.5, 0.08).box('rust', 0, 2.46, 0.14, 3.1, 0.06, 0.7, [0.3, 0, 0]);
    for (let i = 0; i < 7; i++) { const x = -0.98 + (i % 4) * 0.65 + (i > 3 ? 0.3 : 0), y = i > 3 ? 1.12 : 1.8; o.box(i % 3 === 1 ? 'yellow' : 'cream', x, y, 0.055, 0.44, 0.54, 0.01, [0, 0, (i % 2 ? 1 : -1) * 0.04]).ball('steel', x, y + 0.22, 0.07, 0.025).box('dark', x, y + 0.1, 0.062, 0.3, 0.03, 0.004); for (let k = 0; k < 4; k++) o.box('dark', x - 0.03, y - k * 0.06, 0.062, 0.24 + hash(i, k) * 0.08, 0.012, 0.004); } }
  for (const [x, z, m] of [[746.2, 318.6, 'rust'], [746.4, 321.4, 'green'], [766, 327, 'rust'], [756.6, 327.2, 'teal']] as [number, number, Mat][]) b.cyl(m, x, 0.45, z, 0.32, 0.9, undefined, 0.32, 20).torus('dark', x, 0.6, z, 0.325, 0.015, [H, 0, 0]);
}

// ——— лагерь, проспект, грузовой двор ———
function makeYards(b: Build) {
  POST_TENTS.forEach(([x, z, r], i) => { const o = on(b, x, z, r), m = (['burlap', 'sand', 'green'] as Mat[])[i]; for (const s of [-1, 1]) o.box(m, s * 0.82, 1.05, 0, 0.05, 2.6, 3, [0, 0, s * 0.68]); o.box('wood', 0, 2.1, 0, 0.08, 0.08, 3.2).box('wood', 0, 1.05, 1.45, 0.08, 2.1, 0.08).box('wood', 0, 1.05, -1.45, 0.08, 2.1, 0.08); o.box('cloth', 0, 0.12, 0, 1.6, 0.14, 2).box(CLOTH[i * 2], 0.1, 0.2, 0.3, 1.5, 0.06, 1.2).box('lime', 0, 0.24, -0.8, 0.7, 0.12, 0.4); });
  // костёр с котлом, колонка с водой и очередь вёдер, бельё, дрова, тюки
  { const o = on(b, 752, 356.8); for (let i = 0; i < 9; i++) o.ball('concrete', Math.cos(i * 0.7) * 0.6, 0.08, Math.sin(i * 0.7) * 0.6, 0.14); o.cyl('black', 0, 0.04, 0, 0.5, 0.05); for (let i = 0; i < 4; i++) o.cyl('wood', 0, 0.16, 0, 0.05, 0.9, [H, i * 0.8, 0]); for (const s of [-1, 1]) o.box('steel', s * 0.75, 0.6, 0, 0.05, 1.2, 0.05); o.box('steel', 0, 1.2, 0, 1.6, 0.05, 0.05).cyl('dark', 0, 0.72, 0, 0.26, 0.34, undefined, 0.3, 20).cyl('steel', 0, 1, 0, 0.01, 0.4); }
  b.cyl('teal', 753.4, 0.55, 350.6, 0.14, 1.1).box('teal', 753.4, 1.15, 350.6, 0.3, 0.2, 0.3).box('steel', 753.1, 1.3, 350.6, 0.7, 0.05, 0.05, [0, 0, 0.4]).cyl('steel', 753.66, 0.95, 350.6, 0.04, 0.3, [0, 0, H]); for (let i = 0; i < 4; i++) b.cyl(i % 2 ? 'steel' : 'blue', 753.9 + i * 0.1, 0.16, 351.5 + i * 0.5, 0.15, 0.32, undefined, 0.19);
  for (const x of [745, 750.4]) b.box('wood', x, 1.1, 356.2, 0.1, 2.2, 0.1); b.box('dark', 747.7, 2.1, 356.2, 5.4, 0.015, 0.015); for (let i = 0; i < 6; i++) b.box(CLOTH[(i * 3 + 1) % 8], 745.6 + i * 0.8, 1.7, 356.2, 0.56, 0.75, 0.02, [(hash(i, 1) - 0.5) * 0.2, 0, 0]);
  for (let y = 0; y < 4; y++) for (let i = 0; i < 8 - (y % 2); i++) b.cyl('wood', 744.6, 0.13 + y * 0.2, 363.8 + i * 0.24, 0.11, 0.9, [0, 0, H], 0.11, 8); for (const [x, z] of [[749.6, 354.6], [750.2, 361.2], [755.8, 361], [756.2, 365.4]]) { const o = on(b, x, z, x); sack(o, 0, 0, 0); sack(o, 0.1, 0.32, 0.05, 0.4); }
  // проспект Хартии: мачта — UnionElevator; стол переговоров, скамьи, клумбы, фонари, памятник Ане
  for (const [x, z, r] of [[780, 340.1, 0], [780, 345.9, Math.PI], [792, 340.1, 0], [792, 345.9, Math.PI]] as const) { const o = on(b, x, z, r); o.box('wood', 0, 0.46, 0, 1.8, 0.06, 0.42).box('wood', 0, 0.8, -0.2, 1.8, 0.3, 0.05).box('concrete', -0.7, 0.22, 0, 0.14, 0.44, 0.4).box('concrete', 0.7, 0.22, 0, 0.14, 0.44, 0.4); }
  for (const x of [768, 803.4]) for (const z of [340.4, 345.6]) { b.cyl('steel', x, 2, z, 0.06, 4).cyl('dark', x, 4, z, 0.22, 0.16, undefined, 0.06).sphere('lamp', x, 3.84, z, 0.16).cyl('slab', x, 0.15, z, 0.24, 0.3); }
  // памятник Ане Зотовой: девушка с кувшином на плече протягивает кружку — «вода общая». Здесь постамент, сама фигура — ANYA (Figures.tsx)
  { const o = on(b, 805, 343, -H); o.box('slab', 0, 0.18, 0, 2.8, 0.36, 2.8).box('slab', 0, 0.68, 0, 2.4, 0.64, 2.4).box('marble', 0, 1.42, 0, 1.5, 0.86, 1.5).box('slab', 0, 1.88, 0, 1.7, 0.08, 1.7).box('gold', 0, 1.4, 0.76, 1, 0.5, 0.02);
    // по сторонам — бетонные клумбы с землёй; кусты и цветы в них — модели, ниже в Post3 (BEDS_ANYA)
    for (const s of [-1, 1]) { o.box('concrete', s * 2.2, 0.3, 0, 0.9, 0.6, 2.2).box('soil', s * 2.2, 0.61, 0, 0.74, 0.04, 2.04); } }
  // лестница и пост Полыни у шестой башни: бочка, подзорная труба, спальник
  { const o = on(b, 806.8, 354.8); o.cyl('rust', 0, 0.45, 0, 0.32, 0.9).ring('dark', 0, 0.3, 0, 0.325, 0.015, [H, 0, 0]).ring('dark', 0, 0.62, 0, 0.325, 0.015, [H, 0, 0]).cyl('wood', 0.06, 0.92, 0.04, 0.34, 0.04, [0.05, 0, 0.08]); } b.box('burlap', 807.4, 0.08, 350.4, 0.8, 0.12, 1.9).box('teal', 807.4, 0.16, 350.7, 0.78, 0.06, 1.2); for (const k of [0, 2.1, 4.2]) b.cyl('wood', 806.6 + Math.sin(k) * 0.2, 0.6, 348.4 + Math.cos(k) * 0.2, 0.02, 1.25, [-Math.cos(k) * 0.3, 0, Math.sin(k) * 0.3]); b.cyl('copper', 806.6, 1.28, 348.4, 0.05, 0.6, [H, 0.8, 0], 0.07);
  // грузовой двор: навес перрона, вагоны, мешки у лифта, тюки, тележка
  for (const x of [790, 796, 802]) b.box('steel', x, 1.6, 364.6, 0.16, 3.2, 0.16).box('steel', x, 3.1, 364.6, 0.12, 0.12, 3); b.box('roofB', 796, 3.3, 364.6, 14.4, 0.08, 3.6, [0.06, 0, 0]).box('cream', 796, 3.1, 366.36, 14.4, 0.24, 0.04);
  { const o = on(b, 783.4, 361.6); o.box('wood', 0, 0.07, 0, 1.5, 0.14, 1.1); for (const [x, y, z, r] of [[-0.42, 0.14, -0.25, 0], [0.34, 0.14, -0.22, 0.3], [-0.3, 0.14, 0.28, -0.2], [0.42, 0.14, 0.28, 0.1], [0, 0.46, 0, 0.5]]) sack(o, x, y, z, r); }
  for (let i = 0; i < 4; i++) b.box(i % 2 ? 'green' : 'crateBox', 792.5 + (i % 2) * 1.05, 0.42 + Math.floor(i / 2) * 0.72, 361.6, 1, 0.7, 1.2, [0, i * 0.04, 0]); b.box('wood', 799.6, 0.5, 361.8, 2.4, 0.1, 1.3); for (const a of [-0.8, 0.8]) for (const c of [-0.6, 0.6]) b.cyl('dark', 799.6 + a, 0.24, 361.8 + c, 0.24, 0.1, [H, 0, 0], 0.24, 18); for (let i = 0; i < 5; i++) b.box('burlap', 798.8 + (i % 3) * 0.75, 0.7 + Math.floor(i / 3) * 0.3, 361.8, 0.66, 0.28, 0.9);
  POST_WAGONS.forEach(([x, z], k) => { const m: Mat = k ? 'rust' : 'teal'; b.box('dark', x, 0.85, z, 6.8, 0.3, 2.4).box(m, x, 2.2, z, 6.6, 2.4, 2.6).box('dark', x, 3.48, z, 6.8, 0.16, 2.8); for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) b.box(m, x - 3.2 + i * 0.8, 2.2, z + s * 1.34, 0.12, 2.4, 0.08); for (const s of [-1, 1]) b.box('shutter', x + 0.4, 2.2, z + s * 1.4, 2, 2.2, 0.06).box('steel', x, 3.3, z + s * 1.44, 5, 0.08, 0.06); for (const a of [-2.3, -1.3, 1.3, 2.3]) for (const s of [-1, 1]) b.cyl('steel', x + a, 0.48, z + s * 0.78, 0.42, 0.14, [H, 0, 0], 0.42, 22); for (const s of [-1, 1]) b.cyl('steel', x + s * 3.6, 0.95, z, 0.12, 0.4, [0, 0, H]); });
}

// ——— ворота, двери, костёр ———
function Gate() {
  const a = useRef<THREE.Group>(null!), c = useRef<THREE.Group>(null!), k = useRef(0), was = useRef<boolean | null>(null), w = gate.w / 2;
  const make = useMemo(() => (b: Build) => { b.box('shutter', 0, 1.55, 0, 0.16, 2.9, w); for (const y of [0.2, 1.5, 2.9]) b.box('steel', 0, y, 0, 0.26, 0.16, w); for (const s of [-1, 1]) b.box('steel', 0, 1.55, s * (w / 2 - 0.08), 0.26, 2.9, 0.16); b.box('hazard', -0.1, 0.8, 0, 0.02, 0.4, w - 0.3).box('navy', -0.1, 2.1, 0, 0.02, 0.9, 1.6); }, [w]);
  useFrame((_, dt) => {
    const open = !!net.quest.flags.post3_pass; setPost3(open); if (was.current === null) { was.current = open; k.current = open ? 1 : 0; } if (open !== was.current) { was.current = open; sfx('door', Math.hypot(net.me.x - gate.x, net.me.z - gate.z), 0, 1); }
    k.current = THREE.MathUtils.damp(k.current, open ? 1 : 0, 1.6, dt); a.current.position.z = -w / 2 - k.current * (w - 0.1); c.current.position.z = w / 2 + k.current * (w - 0.1);
  });
  return <group position={[x0 + 0.55, 0, gate.z]}><group ref={a}><Static make={make} /></group><group ref={c}><Static make={make} /></group></group>;
}
const DOORS: DoorSpec[] = POST_HUTS.filter(h => h !== TEPL && h !== ZERNO).map((h, i) => ({ x: h.x, z: h.z + (h.door === 's' ? h.d / 2 : -h.d / 2), out: h.door, w: h.dw - 0.06, h: i < 6 ? 2.54 : 2.24, mat: (['green', 'emerald', 'red', 'orange', 'cream', 'navy', 'steel', 'wine', 'wood'] as Mat[])[i], iron: i === 0 || i === 1 || i === 6 }))
  .concat({ x: 789.9, z: 334.8, out: 's', w: 2.4, h: 1.1, mat: 'wood', iron: false });   // калитка за стойку казначейства: туда ходят к хранилищу

// ——— люди без разговоров: продавцы, покупатели, дежурный, дети за партами, очередь в столовой ———
const PEOPLE: [Look, number, number, number, string][] = [
  [L('f', '#c99a7c', 'Hair_Long', '#241d18', '#4d6558', '#e2b548'), 748.5, 315.4, 0, 'idle'], [L('m', '#e0bf9f', 'Hair_SimpleParted', '#8a6a3e', '#e4dec8', '#a8502a', { build: 0.8 }), 748.5, 324.8, Math.PI, 'talk'], [L('f', '#d8b08c', 'Hair_BuzzedFemale', '#6a5a48', '#6d7a3a', '#c9b28a'), 753.5, 324.8, Math.PI, 'idle'],
  [L('m', '#b5835f', 'Hair_Buzzed', '#241d18', '#7a3320', '#e2b548', { beard: true }), 758.5, 324.8, Math.PI, 'talk'], [L('m', '#c69678', '', '#555', '#24527a', '#d8d0c0', { beard: true, build: 0.7 }), 763.5, 315.4, 0, 'idle'],
  [L('f', '#e0bf9f', 'Hair_Long', '#8a6a3e', '#7a3320', '#e2b548'), 749.2, 318.5, Math.PI, 'talk'], [L('m', '#d8b08c', 'Hair_SimpleParted', '#8b8378', '#24527a', '#d8b43c', { beard: true }), 756, 321.4, 0.2, 'idle'], [L('f', '#b5835f', 'Hair_Long', '#1c1410', '#5d5648', '#8a7e5c'), 757, 321, -1.6, 'talk'], [L('m', '#c69678', 'Hair_Buzzed', '#6e5034', '#6e6442', '#d2b458'), 762.2, 321.4, 0.4, 'idle'],
  [L('m', '#c99a7c', 'Hair_Buzzed', '#3a2a20', '#635c46', '#c9a227', { build: 0.7 }), 747, 330.1, 0, 'idle'], [L('m', '#e0bf9f', 'Hair_Buzzed', '#6a4526', '#635c46', '#c9a227'), 771.6, 336.6, 1.8, 'talk'], [L('f', '#d8b08c', 'Hair_BuzzedFemale', '#33261c', '#635c46', '#c9a227'), 772.8, 336.9, -1.6, 'idle'],
  [L('f', '#d8a988', 'Hair_Long', '#a08a70', '#4d6558', '#e8d7b0', { build: 0.4 }), 784.4, 336.4, Math.PI, 'talk'], [L('m', '#c69678', '', '#b8b0a0', '#3f474f', '#d8b43c', { beard: true }), 796.4, 337.4, Math.PI, 'idle'],
  [L('m', '#e0bf9f', 'Hair_SimpleParted', '#8a6a3e', '#5d5648', '#8a7e5c', { height: 0.78, build: 0.05 }), 776.2, 350.8, Math.PI, 'idle'], [L('f', '#d8b08c', 'Hair_Long', '#6a4526', '#4d6558', '#e2b548', { height: 0.76, build: 0.05 }), 777.4, 353, Math.PI, 'idle'],
  [L('m', '#c69678', 'Hair_Buzzed', '#33261c', '#635c46', '#c9a227'), 762.4, 350.8, 0.2, 'idle'], [L('f', '#d8b08c', 'Hair_Long', '#6a4526', '#5d5648', '#8a7e5c', { dirt: 0.8 }), 750.6, 356, 1, 'idle'], [L('m', '#b5835f', '', '#555', '#4d4a40', '#6f6a5c', { beard: true, dirt: 0.9 }), 751.4, 358.4, 0.2, 'talk'], [L('f', '#c99a7c', 'Hair_Long', '#8b8378', '#5d5648', '#8a7e5c', { dirt: 0.7 }), 754.4, 351.6, -2.4, 'idle'],
  [L('m', '#d8a988', 'Hair_Buzzed', '#3a2a20', '#596150', '#c9a227', { build: 0.8 }), 785.6, 362.4, -0.6, 'idle'], [L('m', '#c69678', 'Hair_SimpleParted', '#6a4526', '#596150', '#c9a227'), 795.2, 363, 2.6, 'talk'], [L('f', '#e0bf9f', 'Hair_Long', '#a8502a', '#6d7a3a', '#e2b548'), 792, 321.6, 0.2, 'idle'],
  [L('m', '#d8b08c', 'Hair_SimpleParted', '#8b8378', '#4d4a40', '#d8b43c', { beard: true }), 778.6, 342, 2.2, 'talk'], [L('f', '#d8a988', 'Hair_Long', '#5a3a2a', '#7a3320', '#e2b548'), 779, 340.9, -0.3, 'idle'],
];
/** Клумбы у памятника Ане: [x, z, поворот, масштаб, высота земли] */
const BEDS_ANYA = [340.8, 345.2].flatMap((z, k) => Array.from({ length: 9 }, (_, i): [number, number, number, number, number] => [804.18 + i * 0.205, z + (hash(i, k) - 0.5) * 0.36, i * 1.7 + k, i % 3 === 1 ? 0.42 : 1.3, 0.62]));
const INK = '#24384a', PAPER = '#f3e3b0';
export function Post3() {
  const { gl, scene } = useThree();
  useEffect(() => { gateShot.take = () => { try {
    const cam = new THREE.PerspectiveCamera(34, 560 / 340, 0.1, 200); cam.position.set(722, 1.7, 341.4); cam.lookAt(743, 4.4, 339.6);
    const size = gl.getSize(new THREE.Vector2()); paintFrame(gl, scene, cam); const c = document.createElement('canvas'); c.width = 840; c.height = 510; const k = size.x / size.y, want = 840 / 510, W = gl.domElement.width, Hh = gl.domElement.height, sw = k > want ? Hh * want : W, sh = k > want ? Hh : W / want;
    cam.aspect = k; cam.updateProjectionMatrix(); paintFrame(gl, scene, cam); const g2 = c.getContext('2d')!; g2.filter = 'blur(1.6px)'; g2.drawImage(gl.domElement, (W - sw) / 2, (Hh - sh) / 2, sw, sh, 0, 0, 840, 510); return c; } catch { return null; } }; return () => { gateShot.take = null; }; }, [gl, scene]);
  const g = useRef<THREE.Group>(null!), inner = useRef<THREE.Group>(null!), fire = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { const d = Math.hypot(net.me.x - 776, net.me.z - 344), t = clock.elapsedTime; g.current.visible = d < 460; inner.current.visible = d < 95; if (inner.current.visible) { const s = 0.9 + 0.16 * Math.sin(t * 7.5) + 0.07 * Math.cos(t * 13); fire.current.scale.set(s, 0.9 + 0.22 * Math.sin(t * 9), s); } });
  // вывеска — накладной лист на лицо парапета (парапет house() выступает на d/2+0.45): на стене ниже её закрывал козырёк двери (кадр стенда 22-44)
  const S3 = (t: string, sub: string, h: typeof T1, y = h.h + 0.5, w = 3.6) => <Sign text={t} sub={sub} pos={[h.x, y, h.z + (h.door === 's' ? 1 : -1) * (h.d / 2 + 0.47)]} rot={h.door === 's' ? 0 : Math.PI} w={w} color={PAPER} bg={INK} />;
  return <group name="post3">
    <group ref={g}>
      <Static make={makeGround} /><Static make={makeWall} /><Static make={makeTrack} /><Static make={makeOutside} /><Static make={makeTowers} /><Static make={makeHouses} /><Static make={makeYards} /><Gate />
      <Sign text="ПОСТ № 3" sub="СОЮЗ ЮЖНЫХ ОБЩИН · ВХОД ПО ПРОПУСКАМ" pos={[x0 - 0.18, 6, gate.z]} rot={-H} w={7} color="#f2cf66" bg="rgba(22,36,48,.96)" />
      <Sign text="КАК ВОЙТИ" sub="1 снимок в будке · 2 сержанту Груше · 3 добро пожаловать" pos={[732, 2, 330.48]} w={3} color={PAPER} bg="rgba(28,42,82,.98)" /><Sign text="ФОТО НА ПРОПУСК" pos={[738.4, 2.5, 332.9]} w={1.8} color={INK} bg={PAPER} />
      {S3('КАЗАРМА', 'капитан Гуменюк', T1)}{S3('КАЗНАЧЕЙСТВО', 'казначей Шпак', T2)}{S3('КОМИССАРИАТ', 'комиссар Бравина · избирком', T3)}{S3('МАСТЕРСКАЯ', 'плакаты · школа', T4)}{S3('ЛАЗАРЕТ', 'фельдшер Ася', T5)}{S3('АРХИВ ХАРТИИ', 'летописец Ефим', T6)}
      {S3('КАРАУЛЬНАЯ', 'дежурный', KPP, KPP.h + 0.42, 3.2)}{S3('ОБМЕННАЯ КАССА', 'крышки · облигации', KASSA, KASSA.h + 0.42, 3.2)}{S3('СТОЛОВАЯ', 'горячее до отбоя', STOL, STOL.h + 0.42, 3.2)}
      <Sign text="ЗЕРНОВОЙ СКЛАД" pos={[ZERNO.x - ZERNO.w / 2 - 0.36, 4, ZERNO.z]} rot={-H} w={3.4} color={PAPER} bg={INK} /><Sign text="ТЕПЛИЦА" pos={[TEPL.x - TEPL.w / 2 - 0.1, 3.3, TEPL.z]} rot={-H} w={2} color={PAPER} bg="#2f5a3a" />
      <Sign text="РЫНОК «ДВЕ ЦЕНЫ»" pos={[754.6, 3.2, 334.95]} w={4.2} color={PAPER} bg="#7a2a20" /><Sign text="ДОСКА ДЕЛ" pos={[750.5, 2.2, 345.74]} rot={Math.PI} w={1.4} /><group position={[805, 1.92, 343]} rotation={[0, -H, 0]}><BronzeFigure of={ANYA} /></group><Sign text="АНЯ ЗОТОВА" sub="вода — общая, голос — у каждого" pos={[804.22, 1.4, 343]} rot={-H} w={1.1} color={INK} bg="#d9ab3f" />
      <Sign text="ПЕРРОН" sub="грузы · бронедрезина" pos={[796, 3.1, 366.4]} w={3} color={INK} bg={PAPER} />
    </group>
    <group ref={inner}>
      <Static make={makeMarket} />{DOORS.map((d, i) => <Door key={i} d={d} />)}{PEOPLE.map(([l, x, z, yaw, anim], i) => <Folk key={i} look={l} x={x} z={z} yaw={yaw} anim={anim} />)}
      <mesh ref={fire} position={[752, 0.4, 356.8]}><coneGeometry args={[0.34, 0.8, 9]} /><meshStandardMaterial color="#ff9632" emissive="#ff5e12" emissiveIntensity={2.6} /></mesh><pointLight position={[752, 1.3, 356.8]} color="#ff9238" intensity={4} distance={11} decay={2} />
      <Poster pos={[744.62, 1.9, 333.6]} rot={H} kind={2} /><Poster pos={[779.02, 2, 331]} rot={-H} kind={1} /><Poster pos={[791.02, 2.1, 332]} rot={-H} kind={0} />
      <Inst name="shrub_02" list={BEDS_ANYA.filter((_, i) => i % 3 === 1)} /><Inst name="flower_gazania" list={BEDS_ANYA.filter((_, i) => i % 3 !== 1)} shadow={false} />
      <Inst name="potted_plant_02" list={[[793.6, 338.6, 0, 1], [802.4, 338.4, 1, 1], [781.4, 338.6, 2, 1], [790.6, 338.4, 0.5, 1]]} /><Inst name="metal_office_desk" list={[[750.7, 333.3, H, 1]]} />
    </group>
  </group>;
}
