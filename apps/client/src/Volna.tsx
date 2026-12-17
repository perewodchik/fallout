// Радиовышка «Волна»: решётчатая мачта с лестницей и площадкой, студия Кривого Лёни, генераторная, уличные динамики, танцплощадка.
// Где что стоит — packages/shared/src/legends/volna.ts; маяк и кольца эфира — MednogorskWorld.tsx
import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { jerrycan, jobK } from './char/work';
import { VOLNA, VOLNA_BAGS, VOLNA_PEN, VOLNA_SPEAKERS, floorAt, levelAt, setVolna, volnaCrowd } from '@db/shared';
import { net } from './net';
import { Build, M, MP, Static, type Mat } from './Vault';
import { on } from './Points';
import { house } from './Dream163';
import { Inst, Sign } from './Surface';
import { pic } from './Vault163';
import { lampOf } from './lights';
import { updateTwist } from './twist';
import { EfirWorld } from './Efir';

const H = Math.PI / 2, noRay = () => {}, [MX, MZ] = VOLNA.mast, TOP = VOLNA.top;
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
/** Полуширина мачты на высоте y */
const half = (y: number) => THREE.MathUtils.lerp(2.6, 0.55, Math.min(1, y / TOP));
function strut(b: Build, m: Mat, a: THREE.Vector3, c: THREE.Vector3, t: number) {
  const d = c.clone().sub(a), l = d.length(), g = new THREE.BoxGeometry(t, l, t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); b.add(m, g, [(a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2]);
}
function mast(b: Build) {
  const at = (s: number, c: number, y: number) => new THREE.Vector3(MX + s * half(y), y, MZ + c * half(y)), S4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]], N = 10;
  for (let i = 0; i < N; i++) {
    const y0 = i * TOP / N, y1 = (i + 1) * TOP / N, m: Mat = i % 2 ? 'lime' : 'red';
    S4.forEach(([s, c], k) => { const [s2, c2] = S4[(k + 1) % 4]; strut(b, m, at(s, c, y0), at(s, c, y1), 0.2); strut(b, m, at(s, c, y1), at(s2, c2, y1), 0.1); strut(b, 'rust', at(s, c, y0), at(s2, c2, y1), 0.06); strut(b, 'rust', at(s2, c2, y0), at(s, c, y1), 0.06); });
  }
  for (const [s, c] of S4) b.box('concrete', MX + s * 2.6, 0.2, MZ + c * 2.6, 1, 0.4, 1);
  // лестница по восточной грани: тетивы, ступени, дуги ограждения
  const lad = (y: number, z: number) => new THREE.Vector3(MX + half(y) + 0.12, y, MZ + z); for (const z of [-0.26, 0.26]) strut(b, 'steel', lad(0, z), lad(TOP, z), 0.06);
  for (let y = 0.35; y < TOP; y += 0.35) b.box('steel', MX + half(y) + 0.12, y, MZ, 0.04, 0.04, 0.52); for (let y = 3; y < TOP - 1; y += 1.5) b.torus('rust', MX + half(y) + 0.5, y, MZ, 0.42, 0.025, [H, 0, 0]);
  // площадка и передатчик
  b.box('floorTech', MX - 0.425, TOP, MZ, 2.15, 0.1, 3).box('floorTech', MX + 1.45, TOP, MZ, 0.1, 0.1, 3); for (const s of [-1, 1]) b.box('floorTech', MX + 1.025, TOP, MZ + s * 0.95, 0.75, 0.1, 1.1).box('yellow', MX + 1.02, TOP + 0.95, MZ + s * 0.42, 0.75, 0.05, 0.05).box('yellow', MX + 0.66, TOP + 0.48, MZ + s * 0.42, 0.05, 0.96, 0.05);   // настил с люком над лестницей и поручни у люка
  for (const s of [-1.45, 1.45]) { for (const y of [0.55, 1.05]) { b.box('yellow', MX, TOP + y, MZ + s, 2.9, 0.06, 0.06); if (s < 0) b.box('yellow', MX + s, TOP + y, MZ, 0.06, 0.06, 2.9); } for (const c of [-1.45, 1.45]) b.box('yellow', MX + s, TOP + 0.55, MZ + c, 0.07, 1.1, 0.07); }
  // шкаф передатчика: открыт, внутри патрон лампы (сама лампа — в Life)
  b.box('green', MX - 1.05, TOP + 0.75, MZ - 0.5, 0.3, 1.4, 1.2).box('green', MX - 0.8, TOP + 0.1, MZ - 0.5, 0.8, 0.1, 1.2).box('green', MX - 0.8, TOP + 1.45, MZ - 0.5, 0.86, 0.08, 1.26).box('dark', MX - 0.89, TOP + 0.78, MZ - 0.5, 0.03, 1.2, 1.1); for (const s of [-1, 1]) b.box('green', MX - 0.8, TOP + 0.75, MZ - 0.5 + s * 0.58, 0.8, 1.4, 0.04); b.box('green', MX - 0.1, TOP + 0.75, MZ - 1.1, 0.6, 1.3, 0.04, [0, 0.3, 0]).cyl('cream', MX - 0.62, TOP + 1.2, MZ - 0.55, 0.05, 0.08).box('steel', MX - 0.74, TOP + 1.15, MZ - 0.55, 0.3, 0.04, 0.1); for (let i = 0; i < 3; i++) b.box('copper', MX - 0.8, TOP + 0.45 + i * 0.12, MZ - 0.5, 0.16, 0.05, 0.6).cyl('glass', MX - 0.7, TOP + 0.25, MZ - 0.85 + i * 0.3, 0.05, 0.2);
  b.cyl('steel', MX, TOP + 3.4, MZ, 0.08, 6.8).cyl('lime', MX, TOP + 4.1, MZ + 0.7, 0.7, 0.3, [H, 0, 0], 0.15, 20).cyl('lime', MX - 0.7, TOP + 5.2, MZ, 0.6, 0.28, [0, 0, H], 0.12, 20); for (let i = 0; i < 4; i++) b.box('steel', MX, TOP + 4.4 + i * 0.6, MZ, 1.6 - i * 0.3, 0.05, 0.05);
  // внизу: шкаф фидера и кабели к студии и генераторной
  b.box('green', MX, 1.05, MZ, 1.5, 2.1, 1.2).box('yellow', MX, 1.5, MZ + 0.61, 0.5, 0.5, 0.02).box('black', MX, 1.5, MZ + 0.62, 0.08, 0.3, 0.02).cyl('black', MX, 14, MZ + 0.3, 0.05, 28);
  strut(b, 'black', new THREE.Vector3(MX + 0.7, 2, MZ), new THREE.Vector3(350, 3.2, 264), 0.05); strut(b, 'black', new THREE.Vector3(MX - 0.7, 2, MZ), new THREE.Vector3(340, 2.8, 262), 0.05);
  for (const [s, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) strut(b, 'steel', new THREE.Vector3(MX + s, 22, MZ + c), new THREE.Vector3(MX + s * 13, 0, MZ + c * 13), 0.03);   // растяжки
}
function studio(b: Build) {
  house(b, { id: 'volna', name: '', x: 355, z: 262, w: 10, d: 8, door: 's', h: 3.2, roof: '#2f6a74' }, 'cream');
  // пульт Лёни у северной стены: микрофон, проигрыватели, стрелочные приборы
  const o = on(b, 355, 258.8); o.box('wood', 0, 0.5, 0, 4.4, 1, 0.9).box('dark', 0, 1.06, 0.05, 4.4, 0.1, 0.95, [0.1, 0, 0]).box('tech', 0, 1.75, -0.36, 4.4, 1.2, 0.2);
  for (const x of [-1.5, 1.5]) o.box('wood', x, 1.14, 0.06, 0.9, 0.08, 0.7).cyl('black', x, 1.2, 0.06, 0.3, 0.03, undefined, 0.3, 28).cyl('red', x, 1.22, 0.06, 0.1, 0.02).cyl('steel', x + 0.34, 1.26, 0.05, 0.012, 0.5, [H, 0.4, 0]);
  for (let i = 0; i < 14; i++) o.cyl((['red', 'cream', 'amber'] as Mat[])[i % 3], -0.75 + (i % 7) * 0.25, 1.14, -0.05 + Math.floor(i / 7) * 0.2, 0.035, 0.07); for (let i = 0; i < 5; i++) o.box('cream', -1.6 + i * 0.8, 1.9, -0.25, 0.6, 0.42, 0.02).box('red', -1.6 + i * 0.8, 1.88, -0.235, 0.02, 0.3, 0.01, [0, 0, 0.5 - hash(i, 1)]);
  o.cyl('steel', 0, 1.45, 0.3, 0.014, 0.6, [0.5, 0, 0]).ball('dark', 0, 1.7, 0.46, 0.08).ring('steel', 0, 1.7, 0.46, 0.13, 0.012);
  const c = on(b, 355, 260.3, Math.PI); c.cyl('steel', 0, 0.25, 0, 0.04, 0.5).box('wine', 0, 0.5, 0, 0.6, 0.12, 0.56).box('wine', 0, 0.95, -0.28, 0.6, 0.8, 0.1); b.box('wine', 355, 0.045, 262.4, 4.4, 0.02, 3);
  // стол с магнитофоном и приёмником, полка пластинок
  const t = on(b, 359.3, 261.6, -H); t.box('wood', 0, 0.85, 0, 2.3, 0.08, 0.9); for (const x of [-1, 1]) t.box('wood', x, 0.42, 0, 0.08, 0.84, 0.8); t.box('tech', 0, 1.12, -0.1, 0.9, 0.46, 0.5).box('cream', 0, 1.12, 0.16, 0.84, 0.4, 0.02).box('green', -0.9, 1.08, -0.05, 0.6, 0.4, 0.4).box('amber', -0.9, 1.14, 0.16, 0.4, 0.1, 0.02).cyl('steel', -1.1, 1.6, -0.1, 0.008, 0.8);
  const s = on(b, 358.8, 264.8, -H); for (const y of [0.1, 0.7, 1.3, 1.85]) s.box('wood', 0, y, 0, 1, 0.05, 0.6); for (const x of [-0.5, 0.5]) s.box('wood', x, 0.95, 0, 0.05, 1.9, 0.6); for (let i = 0; i < 48; i++) s.box((['red', 'teal', 'cream', 'orange', 'dark', 'yellow'] as Mat[])[Math.floor(hash(i, 3) * 6)], -0.44 + (i % 16) * 0.058, 0.36 + Math.floor(i / 16) * 0.6, 0.05, 0.03, 0.44, 0.44, [0, 0, (hash(i, 4) - 0.5) * 0.12]);
  // угол Веры: лежанка, верстак с разобранным приёмником, плед, кружка, ящик
  const v = on(b, 350.8, 262.2); v.box('wood', 0, 0.2, 0, 0.9, 0.3, 1.9).box('burlap', 0, 0.42, 0, 0.86, 0.14, 1.86).box('blue', 0, 0.53, 0.3, 0.8, 0.08, 0.9).box('cream', 0, 0.54, -0.7, 0.6, 0.1, 0.34).cyl('cream', 0.62, 0.05, -0.6, 0.045, 0.1);
  const w = on(b, 351, 259, 0); w.box('green', 0, 0.4, 0, 1.3, 0.8, 0.7).box('dark', 0, 0.82, 0, 1.34, 0.06, 0.74).box('steel', 0, 0.6, 0.36, 0.2, 0.12, 0.02).box('tech', -0.2, 1, 0, 0.5, 0.28, 0.36).cyl('glass', 0.25, 0.95, 0.05, 0.05, 0.2).cyl('glass', 0.4, 0.95, -0.1, 0.05, 0.2).cyl('copper', 0.2, 0.88, -0.2, 0.08, 0.06);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 5; k++) if (i * 5 + k < 14) b.box('dark', 350.17, 1.5 + (2 - i) * 0.2, 261.6 + k * 0.1 + i * 0.02, 0.01, 0.13, 0.014, [k === 4 ? 0.9 : 0, 0, 0]);   // четырнадцать чёрточек
  for (let x = 350.4; x < 360; x += 0.8) for (let y = 2.4; y < 3.1; y += 0.4) if (x < 352.6 || x > 357.4) b.box('burlap', x, y, 258.2, 0.7, 0.34, 0.08);
  b.cyl('dark', 355, 2.9, 260.4, 0.02, 0.5).cyl('yellow', 355, 2.6, 260.4, 0.36, 0.22, undefined, 0.1, 24);
  // снаружи: лавка, бочка с дождевой водой, окурки в банке, антенна на коньке
  b.box('wood', 352.2, 0.42, 267.4, 2, 0.07, 0.4).box('wood', 351.4, 0.2, 267.4, 0.08, 0.4, 0.36).box('wood', 353, 0.2, 267.4, 0.08, 0.4, 0.36); b.cyl('rust', 349.3, 0.5, 265.2, 0.36, 1, undefined, 0.36, 18); b.cyl('steel', 358, 5.4, 262, 0.03, 2.6); for (let i = 0; i < 4; i++) b.box('steel', 358, 5.2 + i * 0.4, 262, 1.2 - i * 0.2, 0.03, 0.03);
}
function yard(b: Build) {
  for (const [x, z, r] of VOLNA_BAGS) { const o = on(b, x, z, r); for (let y = 0; y < 3; y++) for (let i = 0; i < 5 - (y % 2); i++) o.box('burlap', -1.2 + i * 0.6 + (y % 2) * 0.3, 0.15 + y * 0.28, (hash(i, y) - 0.5) * 0.1, 0.62, 0.28, 0.5, [0, (hash(y, i) - 0.5) * 0.2, 0]); }
  // генератор: дизель на раме, бак, выхлоп сквозь крышу, щит
  on(b, 337, 260.9).box('rust', 0, 0.12, 0, 2.8, 0.24, 1.2);
  on(b, 334.8, 263.2).box('rust', 0, 0.5, 0, 0.6, 1, 0.6).cyl('red', 0, 1.06, 0, 0.1, 0.1); b.box('tech', 339.6, 1.4, 262, 0.12, 0.9, 0.7);
  // грузовик сам рисует Places; у бака — шланг, канистра, лужа
  const t = on(b, 364.5, 281); t.cyl('steel', 0.42, 0.72, 0.1, 0.07, 0.12, [0, 0, H]); on(b, 369, 284.6).cyl('rust', 0, 0.45, 0, 0.32, 0.9, undefined, 0.32, 18);
  for (const [x, z, r] of [[348, 285, 0.3], [345.6, 286.2, 0.1], [328, 276, 1.1], [327.2, 273.4, 1.4]]) { const o = on(b, x, z, r); o.box('wood', -1, 0.55, 0, 0.1, 1.1, 0.1).box('wood', 1, 0.5, 0, 0.1, 1, 0.1, [0, 0, 0.15]).box('wood', 0, 0.8, 0.02, 2.1, 0.1, 0.05, [0, 0, 0.06]).box('wood', 0, 0.45, 0.02, 2.1, 0.1, 0.05); }
}
/** Дизель на раме: отдельно, потому что на ходу дрожит. Горловина с воронкой — куда лить */
const engine = (b: Build) => {
  const g = on(b, 337, 260.9); g.box('green', -0.3, 0.8, 0, 1.6, 1, 0.9).cyl('green', 0.95, 0.75, 0, 0.42, 0.8, [0, 0, H], 0.42, 24).cyl('black', 0.95, 0.75, 0, 0.3, 0.84, [0, 0, H]).box('yellow', -0.3, 1.36, 0, 1, 0.14, 0.6).cyl('rust', -0.9, 2.1, -0.2, 0.07, 2.4); g.cyl('dark', -0.3, 1.46, 0.24, 0.05, 0.1).cyl('steel', -0.3, 1.55, 0.24, 0.045, 0.1, undefined, 0.1, 20).cyl('steel', 0.5, 0.75, 0.48, 0.04, 0.1, [H, 0, 0]).box('cream', -0.85, 1.1, 0.46, 0.22, 0.22, 0.03); for (let i = 0; i < 5; i++) g.box('dark', -0.9 + i * 0.3, 0.8, 0.46, 0.05, 0.8, 0.02);
};
/** Уличные динамики: столб, два рупора, рубильник на уровне груди и кабель к мачте */
function speakers(b: Build) {
  for (const s of VOLNA_SPEAKERS) {
    b.cyl('concrete', s.x, 0.08, s.z, 0.32, 0.16, undefined, 0.36, 16).cyl('rust', s.x, 1.8, s.z, 0.07, 3.6).box('steel', s.x, 3.35, s.z, 0.9, 0.07, 0.07);
    const own = s.id !== 'pen', bx = own ? s.x : s.sw[0], bz = own ? s.z + 0.16 : VOLNA_PEN.z0 - 0.14;   // у площадки рубильник висит на сетке снаружи
    b.box('green', bx, 1.25, bz, 0.34, 0.46, 0.14); if (!own) b.box('wood', bx, 0.75, VOLNA_PEN.z0 - 0.04, 0.12, 1.5, 0.08);
    strut(b, 'black', new THREE.Vector3(s.x, 3.5, s.z), new THREE.Vector3(MX + (s.x > MX ? 1.9 : -1.9), 8, MZ + 1.9), 0.035);
  }
}
/** Старая танцплощадка: дощатый пол, сетка на столбах, гирлянда, вывеска над воротами */
function floor(b: Build) {
  const P = VOLNA_PEN, cx = (P.x0 + P.x1) / 2, cz = (P.z0 + P.z1) / 2, G = P.gate[1], g = P.gw / 2, T = 2.3;
  for (let i = 0; i < 18; i++) b.box(i % 5 === 3 ? 'rust' : 'wood', P.x0 + 0.25 + i * 0.5, 0.03, cz, 0.47, 0.05, 8.9);
  const run = (x0: number, z0: number, x1: number, z1: number) => {   // пролёт: столбы, две доски и проволока крест-накрест
    const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 2.25)), r = Math.atan2(x1 - x0, z1 - z0), V = (k: number, y: number) => new THREE.Vector3(x0 + (x1 - x0) * k, y, z0 + (z1 - z0) * k);
    for (let i = 0; i <= n; i++) { const p = V(i / n, 0); b.box('wood', p.x, T / 2, p.z, 0.12, T, 0.12); }
    for (const y of [0.18, 1.2]) b.box('wood', (x0 + x1) / 2, y, (z0 + z1) / 2, 0.06, 0.12, l, [0, r, 0]);
    const m = Math.round(l / 0.3); for (let i = 0; i < m; i++) { strut(b, 'steel', V(i / m, 0.2), V((i + 1) / m, 1.18), 0.012); strut(b, 'steel', V((i + 1) / m, 0.2), V(i / m, 1.18), 0.012); }
  };
  run(P.x0, P.z0, P.x1, P.z0); run(P.x0, P.z1, P.x1, P.z1); run(P.x0, P.z0, P.x0, P.z1); run(P.x1, P.z0, P.x1, G - g); run(P.x1, G + g, P.x1, P.z1);
  for (const s of [-1, 1]) b.box('wood', P.x1, 1.5, G + s * g, 0.16, 3, 0.16); b.box('wood', P.x1, 2.95, G, 0.14, 0.14, P.gw + 0.3);
  for (const [x0, z0, x1, z1] of [[P.x0, P.z0, P.x1, P.z1], [P.x0, P.z1, P.x1, P.z0]]) strut(b, 'black', new THREE.Vector3(x0, T, z0), new THREE.Vector3(x1, T, z1), 0.02);
  // рычаг ворот: стойка и кабель по верху сетки
  const L = on(b, P.lever[0], P.z0 - 0.14); L.box('steel', 0, 0.55, 0, 0.16, 1.1, 0.12).box('hazard', 0, 1.1, -0.01, 0.3, 0.34, 0.1); b.box('black', (P.lever[0] + P.x1) / 2, 1.28, P.z0, P.x1 - P.lever[0], 0.03, 0.03).box('black', P.x1, 1.28, (P.z0 + G - g) / 2, 0.03, 0.03, G - g - P.z0);
  b.box('wood', P.x0 + 0.6, 0.35, P.z1 - 1.2, 0.4, 0.06, 1.8).box('wood', P.x0 + 0.6, 0.17, P.z1 - 1.9, 0.36, 0.34, 0.06).box('wood', P.x0 + 0.6, 0.17, P.z1 - 0.5, 0.36, 0.34, 0.06);
}
const horns = (b: Build) => { for (const s of [-1, 1]) b.cyl('cream', s * 0.34, 0, 0.16, 0.06, 0.44, [H, 0, 0], 0.26, 22).cyl('dark', s * 0.34, 0, -0.12, 0.1, 0.16, [H, 0, 0]); };
const wing = (b: Build) => { const l = VOLNA_PEN.gw - 0.2; for (const y of [0.16, 0.65, 1.18]) b.box('yellow', 0, y, l / 2, 0.06, 0.07, l); for (let i = 0; i <= 8; i++) b.box('steel', 0, 0.66, i * l / 8, 0.03, 1.05, 0.03); strut(b, 'steel', new THREE.Vector3(0, 0.16, 0), new THREE.Vector3(0, 1.18, l), 0.03); };
const stick = (b: Build) => { b.box('steel', 0, 0.12, 0, 0.035, 0.26, 0.035).sphere('red', 0, 0.26, 0, 0.045); };
/** Живое у динамиков: рупоры дрожат в такт, лампочка горит у того, что играет, рубильники, створка ворот, гирлянда, музыка */
function Dance() {
  const cones = useRef<(THREE.Group | null)[]>([]), sticks = useRef<(THREE.Group | null)[]>([]), gate = useRef<THREE.Group>(null!), rod = useRef<THREE.Group>(null!), P = VOLNA_PEN, y0 = floorAt(P.gate[0], P.gate[1]);
  const lamps = useMemo(() => VOLNA_SPEAKERS.map(() => new THREE.MeshStandardMaterial({ color: '#3a2a10', emissive: '#ffb030', emissiveIntensity: 0 })), []), beads = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a3a20', emissive: '#ffcf70', emissiveIntensity: 0 }), []);
  const bulbs = useMemo(() => Array.from({ length: 22 }, (_, i) => { const k = (i % 11 + 0.5) / 11, a = i < 11; return [P.x0 + (P.x1 - P.x0) * k, 2.22, a ? P.z0 + (P.z1 - P.z0) * k : P.z1 - (P.z1 - P.z0) * k] as [number, number, number]; }), []);
  useFrame(({ clock }, dt) => {
    const on = !!net.quest.flags.volna_power, air = !!net.mednogorsk?.l10?.live, w = volnaCrowd(net.legends.flags), t = clock.elapsedTime, e = 1 - Math.exp(-dt * 8);
    VOLNA_SPEAKERS.forEach((s, i) => { const live = on && w.music === s.id, c = cones.current[i], k = sticks.current[i]; lamps[i].emissiveIntensity = live ? 3 + Math.sin(t * 16) : on ? 0.25 : 0; if (c) c.scale.setScalar(1 + (live ? Math.max(0, Math.sin(t * 15.9)) * 0.05 : 0)); if (k) k.rotation.x += ((live ? -0.9 : 0.9) - k.rotation.x) * e; });
    beads.emissiveIntensity = on ? w.music === 'pen' ? 2.2 + Math.sin(t * 8) * 0.8 : 0.9 : 0;
    gate.current.rotation.y += ((w.shut ? 0 : 1.95) - gate.current.rotation.y) * (1 - Math.exp(-dt * 5)); rod.current.rotation.z += ((w.shut ? -0.7 : 0.7) - rod.current.rotation.z) * e;
    const s = VOLNA_SPEAKERS.find(o => o.id === w.music)!; updateTwist(on && levelAt(net.me.x) === 4 && (!air || s.id === 'pen') ? s : null);   // во время передачи динамики молчат, кроме танцплощадки
  });
  return <>
    {VOLNA_SPEAKERS.map((s, i) => { const own = s.id !== 'pen', y = floorAt(s.x, s.z), aim = s.id === 'road' ? Math.PI * 0.75 : s.id === 'mast' ? 0.4 : H; return <group key={s.id}>
      <group position={[s.x, y + 3.5, s.z]} rotation-y={aim} ref={g => { cones.current[i] = g; }}><Static make={horns} /></group>
      <mesh position={[own ? s.x : s.sw[0], y + 1.56, own ? s.z + 0.2 : P.z0 - 0.18]} material={lamps[i]} raycast={noRay}><sphereGeometry args={[0.05, 14, 10]} /></mesh>
      <mesh position={[s.x, y + 3.82, s.z]} material={lamps[i]} raycast={noRay}><sphereGeometry args={[0.07, 14, 10]} /></mesh>
      <group position={[own ? s.x : s.sw[0], y + 1.25, own ? s.z + 0.24 : P.z0 - 0.22]} rotation-y={own ? 0 : Math.PI} ref={g => { sticks.current[i] = g; }}><Static make={stick} /></group></group>; })}
    <group ref={gate} position={[P.x1, y0, P.gate[1] - P.gw / 2 + 0.1]}><Static make={wing} /></group>
    <group ref={rod} position={[P.lever[0], y0 + 1.12, P.z0 - 0.22]}><Static make={stick} /></group>
    {bulbs.map((p, i) => <mesh key={i} position={[p[0], y0 + p[1], p[2]]} material={beads} raycast={noRay}><sphereGeometry args={[0.055, 10, 8]} /></mesh>)}
    <Sign text="ТАНЦЫ" sub="по субботам · вход в обуви" pos={[P.x1 + 0.09, y0 + 2.5, P.gate[1]]} rot={H} w={2.5} color="#b5362c" bg="#f1e6c8" />
    <Sign text="ВОРОТА" pos={[P.lever[0], y0 + 1.62, P.z0 - 0.06]} rot={Math.PI} w={0.8} color="#1a1a1a" bg="#e8c43a" /><Sign text="МУЗЫКА" pos={[VOLNA_SPEAKERS[2].sw[0], y0 + 1.82, P.z0 - 0.06]} rot={Math.PI} w={0.8} color="#b5362c" bg="#f1e6c8" />
  </>;
}
function make(b: Build) { mast(b); studio(b); yard(b); speakers(b); floor(b); }
/** Баррикада в двери: доски, стол, стул — пока не отбили вышку */
const jam = (b: Build) => { for (let i = 0; i < 5; i++) b.box('wood', 355, 0.4 + i * 0.45, 265.95, 2.3, 0.2, 0.08, [0, 0, (hash(i, 2) - 0.5) * 0.3]); b.box('tech', 354.5, 0.7, 265.6, 0.9, 1.4, 0.5).box('wine', 355.5, 0.5, 265.6, 0.7, 1, 0.5); };

/** Наклейки: пластинка-вывеска и карта Веры */
function Papers() {
  const map = useMemo(() => pic(512, 384, g => {
    g.fillStyle = '#d9cba2'; g.fillRect(0, 0, 512, 384); g.strokeStyle = '#8a7a55'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(120 + i * 8, 110, 26 + i * 15, 18 + i * 11, 0.3, 0, 7); g.stroke(); } g.strokeStyle = '#4a7a8a'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 220); g.bezierCurveTo(150, 170, 300, 290, 512, 210); g.stroke();
    g.fillStyle = '#2a2420'; g.font = `600 26px ${FONT}`; g.fillText('Шиномонтажники: Катализатор', 24, 300); g.fillText('Гранд-Сити, верх: Регулятор', 214, 60); g.fillText('12', 408, 128); g.strokeStyle = '#a8301f'; g.lineWidth = 5; for (const [x, y] of [[90, 262], [330, 90], [420, 118]]) { g.beginPath(); g.arc(x, y, 24, 0, 7); g.stroke(); } g.setLineDash([12, 9]); g.beginPath(); g.moveTo(90, 262); g.lineTo(330, 90); g.lineTo(420, 118); g.stroke(); g.fillStyle = '#a8301f'; g.font = `700 30px ${FONT}`; g.fillText('сначала сюда!', 340, 172);
  }), []);
  return <mesh position={[350.18, 2, 260.3]} rotation-y={H} raycast={noRay}><planeGeometry args={[1.3, 0.98]} /><meshStandardMaterial map={map} roughness={0.95} /></mesh>;
}
/** То, что меняется: баррикада, лампа «ЭФИР», катушки магнитофона, дым генератора, канистра */
function Life() {
  const eng = useRef<THREE.Group>(null!), lamp = useRef<THREE.Mesh>(null!), fill = useRef<THREE.Group>(null!), drops = useRef<THREE.Group>(null!), hose = useRef<THREE.Mesh>(null!), started = useRef(-1), can = useMemo(jerrycan, []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a4038', emissive: '#ffb45a', emissiveIntensity: 0, transparent: true, opacity: 0.85, roughness: 0.15 }), []), pilot = useMemo(() => new THREE.MeshStandardMaterial({ color: '#123', emissive: '#5aff6a', emissiveIntensity: 0 }), []), stain = useMemo(() => pic(128, 128, g => { for (let i = 0; i < 26; i++) { const x = 64 + (hash(i, 8) - 0.5) * 56, y = 64 + (hash(i, 9) - 0.5) * 56, r = 10 + hash(i, 10) * 20, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(14,11,8,.55)'); q.addColorStop(1, 'rgba(14,11,8,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); } }), []), rubber = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.5 }), []), oil = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b98a2e', roughness: 0.2, transparent: true, opacity: 0.9 }), []);
  const tube = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.5, 0.74, 0.02], [0.3, 0.8, -0.02], [0.14, 0.62, -0.03], [0.06, 0.5, 0.02], [0.02, 0.36, 0.1]].map(p => new THREE.Vector3(...p as [number, number, number]))), 30, 0.018, 8), []);
  const door = useRef<THREE.Group>(null!), reels = useRef<THREE.Group>(null!), puff = useRef<THREE.Group>(null!), air = useMemo(() => new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2a1a', emissiveIntensity: 0 }), []), smoke = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3836', transparent: true, opacity: 0.35, depthWrite: false, roughness: 1 }), []);
  useFrame(({ clock }) => {
    const f = net.quest.flags, t = clock.elapsedTime, on = !!f.volna_power; setVolna(!!f.volna_open, !!f.volna_lamp, !!net.legends.flags.volna_gate); door.current.visible = !f.volna_open; air.emissiveIntensity = f.volna_air ? 2.6 : on ? (Math.sin(t * 6) > 0.6 ? 1.2 : 0) : 0;
    // канистра у грузовика: шланг ходит толчками, солярка капает; слили — канистру забрали
    const sip = jobK('volna_fuel'); fill.current.visible = !f.volna_can; hose.current.visible = sip > 0.08; hose.current.scale.setScalar(1 + (sip > 0.2 ? Math.max(0, Math.sin(t * 7)) * 0.03 : 0)); can.position.y = 0.21 + (sip > 0.2 ? Math.abs(Math.sin(t * 7)) * 0.006 : 0);
    drops.current.visible = sip > 0.2; drops.current.children.forEach((d, i) => { const k = (t * 2.2 + i / 4) % 1; d.position.set(0.02, 0.36 - k * k * 0.32, 0.17); });
    // дизель: схватывает рывками, потом ровно дрожит и светит глазком
    const go = jobK('volna_gen'); if (on && started.current < 0) started.current = t; if (!on) started.current = -1; const age = on ? t - started.current : 0, shake = on ? 0.006 + 0.02 * Math.exp(-age * 1.2) : go > 0.88 ? 0.018 * Math.max(0, Math.sin(t * 20)) : 0; eng.current.position.set(Math.sin(t * 61) * shake, Math.abs(Math.sin(t * 47)) * shake * 0.7, Math.sin(t * 53 + 1) * shake * 0.6); pilot.emissiveIntensity = on ? 2 : 0;
    glass.emissiveIntensity = f.volna_air ? 2.4 + Math.sin(t * 9) * 0.2 : 0; glass.color.set(f.volna_air ? '#ffe2b0' : '#1c1815'); lamp.current.visible = !jobK('volna_bulb');
    reels.current.children.forEach((r, i) => { r.rotation.z = f.volna_air ? -t * (i ? 1.3 : 1.1) : 0; }); puff.current.visible = on; if (on) puff.current.children.forEach((p, i) => { const k = (t * 0.4 + i / 5) % 1; p.position.set(k * 0.8, k * 2.6, Math.sin(i + t) * 0.1); p.scale.setScalar(0.12 + k * 0.5); });
    for (const n of ['volna1', 'volna2']) { const l = lampOf(n); if (l) l.intensity = on ? 11 + Math.sin(t * 31) * 0.4 : 3; }
  });
  return <>
    <group ref={door}><Static make={jam} /></group>
    <group ref={eng}><Static make={engine} /><mesh position={[336.15, floorAt(337, 260.9) + 1.1, 261.39]} material={pilot} raycast={noRay}><sphereGeometry args={[0.04, 12, 8]} /></mesh></group>
    <group position={[364.45, floorAt(364.45, 281.1), 281.1]}><mesh rotation-x={-H} position={[0.1, 0.012, -0.1]} raycast={noRay}><planeGeometry args={[1.7, 1.7]} /><meshStandardMaterial map={stain} transparent depthWrite={false} roughness={0.25} polygonOffset polygonOffsetFactor={-2} /></mesh><group ref={fill}><primitive object={can} /><mesh ref={hose} geometry={tube} material={rubber} raycast={noRay} /><group ref={drops}>{[0, 1, 2, 3].map(i => <mesh key={i} material={oil} raycast={noRay}><sphereGeometry args={[0.014, 8, 6]} /></mesh>)}</group></group></group>
    <mesh ref={lamp} position={[MX - 0.62, floorAt(MX, MZ) + TOP + 1.32, MZ - 0.55]} material={glass} raycast={noRay}><capsuleGeometry args={[0.045, 0.1, 6, 16]} /></mesh>
    <group position={[358.78, 1.16, 261.6]} rotation-y={-H}><group ref={reels}>{[-0.2, 0.2].map(x => <mesh key={x} position={[x, 0, 0.03]} material={MP().dark} raycast={noRay}><torusGeometry args={[0.12, 0.035, 6, 3]} /></mesh>)}</group></group>
    <group ref={puff} position={[336.1, 3.4, 260.7]}>{[0, 1, 2, 3, 4].map(i => <mesh key={i} material={smoke} raycast={noRay}><sphereGeometry args={[1, 10, 8]} /></mesh>)}</group>
    <mesh position={[355, 2.95, 266.28]} material={air} raycast={noRay}><boxGeometry args={[1.1, 0.26, 0.1]} /></mesh>
  </>;
}
/** Щит «Не влезай»: раскладная доска поперёк лестницы. Дали лампу — Лёнин щит отставлен в сторону */
const board = (b: Build) => {
  for (const s of [-1, 1]) { b.box('cream', s * 0.24, 0.8, 0, 0.04, 1.2, 1.7, [0, 0, s * 0.24]); for (const z of [-0.82, 0.82]) b.box('wood', s * 0.24, 0.76, z, 0.07, 1.56, 0.08, [0, 0, s * 0.24]); b.box('hazard', s * 0.36, 0.28, 0, 0.05, 0.18, 1.72, [0, 0, s * 0.24]); }
  b.cyl('steel', 0, 1.49, 0, 0.03, 1.7, [H, 0, 0]); for (const z of [-0.6, 0.6]) b.box('burlap', 0, 0.1, z, 0.5, 0.18, 0.34);
};
function MastSign() {
  const g = useRef<THREE.Group>(null!); useFrame(() => { const off = !!net.quest.flags.volna_lamp; g.current.position.set(off ? 349.4 : 349, floorAt(349, 270), off ? 273.4 : 270); g.current.rotation.y = off ? 0.7 : 0; });
  return <group ref={g}><Static make={board} /><group position={[0.275, 0.86, 0]} rotation={[0, 0, 0.24]}><Sign text="НЕ ВЛЕЗАЙ" sub="сначала спроси Лёню" pos={[0, 0, 0]} rot={H} w={1.5} color="#b5362c" bg="#f1e6c8" /></group></group>;
}
export function Volna() {
  const g = useRef<THREE.Group>(null!), { camera } = useThree(); useFrame(() => { g.current.visible = levelAt(camera.position.x) === 4; });
  return <group ref={g} name="volna">
    <Static make={make} /><Papers /><Life /><Dance /><EfirWorld />
    <Inst name="vintage_radio_transceiver" list={[[359.3, 260.8, -H, 0.8, 0.9]] as never} /><Inst name="metal_jerrycan" list={[[335.2, 264, 0.4, 1], [335.7, 264.2, 1.1, 1]] as never} /><Inst name="old_tyre" list={[[362.6, 285, 0, 1], [363.4, 284.4, 1, 1]] as never} />
    <Sign text="ВОЛНА ПУСТОШИ" sub="91,7 · стучите громче, я в наушниках" pos={[355, 3.75, 266.5]} w={4.4} color="#2f6a74" bg="#f1e6c8" /><MastSign />
  </group>;
}
