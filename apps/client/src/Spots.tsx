// Малые места пустоши: ферма, автокинотеатр, карьер, турбаза, автобаза, метеостанция, состав, погост, заправка, аэродром.
// Где что стоит и обо что упираешься — packages/shared/src/legends/spots.ts; стены и крыши домиков рисует Places.tsx
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { DEPO_BUSES, GRAVES, PLANES, SPOTS, TRAIN, levelAt, type Spot } from '@db/shared';
import { Build, Static, type Mat } from './Vault';
import { Inst, Sign } from './Surface';
import { on } from './Points';

const H = Math.PI / 2;
type P4 = [number, number, number, number, number?];

function farm(b: Build) {
  for (const [x, z, h] of [[784, 152, 9], [784, 158.4, 8]]) {   // силосные башни с лестницей и обручами
    b.cyl('steel', x, h / 2, z, 2.2, h, undefined, 2.2, 26).cyl('rust', x, h + 0.7, z, 2.35, 1.4, undefined, 0.3, 26); for (let y = 0.8; y < h; y += 1.4) b.torus('rust', x, y, z, 2.22, 0.05, [H, 0, 0]);
    for (const k of [-0.22, 0.22]) b.box('rust', x + 2.4, h / 2, z + k, 0.05, h, 0.05); for (let y = 0.4; y < h; y += 0.4) b.box('rust', x + 2.4, y, z, 0.04, 0.04, 0.44);
  }
  b.pipe('rust', 784, 154.2, 784, 156.2, 6.6, 0.16);
  const t = on(b, 786, 176, 0.06);   // трактор без колеса, на кирпичах
  t.box('red', 0, 1.15, 0.9, 0.9, 0.8, 1.9).box('red', 0, 1.3, -0.9, 1.4, 0.5, 1.1).box('rust', 0, 2.3, -0.9, 1.5, 0.08, 1.4).box('black', 0, 1.15, 1.87, 0.7, 0.6, 0.04).cyl('rust', 0.3, 2, 1.2, 0.05, 1);
  for (const x of [-0.65, 0.65]) t.box('rust', x, 1.8, -0.35, 0.06, 1, 0.06).box('rust', x, 1.8, -1.5, 0.06, 1, 0.06);
  for (const x of [-0.85, 0.85]) t.cyl('black', x, 0.8, -1, 0.8, 0.36, [0, 0, H], 0.8, 20).cyl('rust', x, 0.8, -1, 0.36, 0.4, [0, 0, H]); t.cyl('black', -0.7, 0.42, 1.4, 0.42, 0.24, [0, 0, H]).box('concrete', 0.7, 0.2, 1.4, 0.5, 0.4, 0.4);
  for (const x of [794.5, 798, 802, 805.5]) { b.box('wood', x, 0.5, 151.4, 0.1, 1, 3); b.box('wood', x + 1.4, 0.35, 150.6, 2, 0.4, 0.6); }   // стойла и кормушки
  for (let i = 0; i < 7; i++) b.cyl('yellow', 811 + (i % 3) * 1.7, 0.7 + (i > 5 ? 1.3 : 0), 160 + Math.floor((i % 6) / 3) * 1.8, 0.72, 1.4, [H, 0, 0], 0.72, 18);   // рулоны соломы
  b.box('wood', 799, 0.4, 184, 3, 0.1, 0.8).box('wood', 799, 0.6, 183.6, 3, 0.4, 0.08).box('wood', 799, 0.6, 184.4, 3, 0.4, 0.08).box('cream', 821.6, 0.35, 178, 2, 0.5, 1).box('wood', 818.2, 0.75, 174, 1.4, 0.07, 0.9).box('wood', 818.2, 0.37, 174, 0.2, 0.72, 0.5);
}
function kino(b: Build) {
  const [x, z] = [700, 474];
  b.box('cream', x, 6, z + 0.3, 18, 7.4, 0.14).box('dark', x, 2.2, z, 18.6, 0.3, 0.5).box('dark', x, 9.85, z, 18.6, 0.3, 0.5); for (const k of [-9.2, 9.2]) b.box('dark', x + k, 6, z, 0.3, 8, 0.5);
  for (const k of [-8, -3, 3, 8]) { b.box('rust', x + k, 5, z - 0.15, 0.3, 10, 0.3); b.box('rust', x + k, 2.6, z - 1.6, 0.2, 6, 0.2, [-0.52, 0, 0]); }
  for (const [a, y, w, h] of [[-5.4, 7.8, 2, 1.6], [4.6, 4.2, 1.4, 1.2]]) b.box('black', x + a, y, z + 0.38, w, h, 0.02);   // дыры в полотне
  for (const sz of [484, 493]) for (const sx of [692.5, 700, 708.5]) b.cyl('steel', sx, 0.6, sz, 0.04, 1.2).box('tech', sx, 1.25, sz, 0.3, 0.36, 0.2).box('black', sx, 1.25, sz - 0.105, 0.2, 0.2, 0.01);   // колонки-громкоговорители
  const o = on(b, 700, 507.4); o.box('wood', 0, 0.5, 0, 1.2, 1, 0.8).box('tech', 0, 1.3, 0, 0.6, 0.6, 1).cyl('steel', 0, 1.3, -0.7, 0.1, 0.4, [H, 0, 0]).cyl('black', 0.45, 1.75, 0.1, 0.34, 0.06, [0, 0, H]).cyl('black', 0.45, 1.75, -0.6, 0.34, 0.06, [0, 0, H]);
  for (let i = 0; i < 12; i++) b.sphere(i % 3 ? 'amber' : 'lamp', x - 8.25 + i * 1.5, 10.2, z + 0.1, 0.12);
}
function karier(b: Build) {
  const o = on(b, 1392, 706, 0.15);   // экскаватор: гусеницы, кабина, стрела и ковш в песке
  for (const x of [-1.5, 1.5]) { o.box('black', x, 0.5, 0, 0.7, 0.9, 5.4); for (let k = -2.2; k <= 2.2; k += 1.1) o.cyl('rust', x, 0.5, k, 0.42, 0.76, [0, 0, H]); }
  o.box('yellow', 0, 1.9, -0.6, 3.2, 1.6, 4).box('yellow', -0.9, 2.5, 1.9, 1.3, 1.9, 1.5).box('black', -0.9, 2.8, 2.67, 1, 1, 0.03).box('rust', 0, 2.8, -1.6, 2.8, 0.3, 1.6).cyl('rust', 1, 3.2, -1.4, 0.1, 1);
  o.box('yellow', 0.6, 4.2, 4, 0.5, 0.6, 5.4, [-0.55, 0, 0]).box('yellow', 0.6, 3.9, 7.4, 0.4, 0.45, 4.2, [1.05, 0, 0]).box('rust', 0.6, 1.2, 8.4, 1.5, 1.2, 1.3, [0.3, 0, 0]);
  for (const [x, z, r, h] of [[1406, 716, 5.6, 4.6], [1402, 732, 5, 3.6], [1397, 720, 3, 1.4]]) b.cyl('burlap', x, h / 2 - 0.1, z, r, h, undefined, 0.5, 14);   // отвалы
  const c = on(b, 1401, 725.5, 0.3); c.box('rust', 0, 1.4, 0, 0.8, 0.1, 9, [-0.3, 0, 0]).box('black', 0, 1.47, 0, 0.6, 0.02, 8.8, [-0.3, 0, 0]); for (const z of [-3, 0, 3]) c.box('rust', -0.4, 0.7 + z * 0.14, z, 0.1, 1.5, 0.1).box('rust', 0.4, 0.7 + z * 0.14, z, 0.1, 1.5, 0.1);   // транспортёр
}
function lager(b: Build) {
  b.box('teal', 440, 0.03, 922.5, 7, 0.04, 5).box('cream', 440, 0.7, 920, 7.2, 0.06, 0.7).box('cream', 440, 0.7, 925, 7.2, 0.06, 0.7).box('cream', 436.4, 0.7, 922.5, 0.7, 0.06, 5.4).box('cream', 443.6, 0.7, 922.5, 0.7, 0.06, 5.4);
  for (const [z, d] of [[920, 0.5], [925, 0.5]]) b.box('tile', 440, 0.35, z, 7, 0.7, d); for (const x of [436.4, 443.6]) b.box('tile', x, 0.35, 922.5, 0.5, 0.7, 5);
  for (const k of [-0.25, 0.25]) b.box('steel', 443.2, 1, 922.5 + k, 0.05, 1.3, 0.05); b.cyl('steel', 448, 3.5, 918, 0.07, 7).sphere('gold', 448, 7.05, 918, 0.13).box('red', 448.6, 6.3, 918, 1.1, 0.7, 0.02);
  for (const [x, z] of [[425.2, 909.4], [437.2, 907.4], [449.4, 930.8]]) b.box('wood', x, 0.35, z, 0.95, 0.12, 2).box('burlap', x, 0.47, z, 0.9, 0.14, 1.9).box('cream', x, 0.58, z - 0.75, 0.7, 0.1, 0.4).box('wood', x, 0.5, z - 1.02, 0.95, 0.8, 0.06);
  for (const [x, z] of [[426, 932], [430.5, 934.5]]) b.cyl('wood', x, 0.75, z, 0.7, 0.06).cyl('wood', x, 0.37, z, 0.07, 0.75);
  b.box('wood', 452, 0.3, 916, 0.2, 0.6, 0.2).box('red', 452, 0.62, 916, 0.3, 0.05, 3.4, [0.16, 0, 0]);   // качели
  for (const x of [455, 459]) b.box('steel', x, 1.2, 921, 0.08, 2.4, 0.08); b.box('steel', 457, 2.4, 921, 4.1, 0.08, 0.08); for (const x of [456.2, 457.8]) { b.box('steel', x - 0.22, 1.45, 921, 0.02, 1.9, 0.02).box('steel', x + 0.22, 1.45, 921, 0.02, 1.9, 0.02).box('wood', x, 0.5, 921, 0.5, 0.05, 0.25); }
}
function bus(b: Build, x: number, z: number, m: Mat, yaw = 0) {
  const o = on(b, x, z, yaw); o.box(m, 0, 1.05, 0, 9, 1.2, 2.5).box('cream', 0, 2.1, 0, 8.9, 1, 2.44).box(m, 0, 2.8, 0, 9, 0.45, 2.5).box('rust', 0, 3.05, 0, 8.4, 0.08, 2.2).box('dark', 0, 0.45, 0, 8.6, 0.3, 2.2);
  for (let i = 0; i < 6; i++) for (const s of [-1.235, 1.235]) o.box('black', -3.6 + i * 1.4, 2.12, s, 1.15, 0.8, 0.02); o.box('black', 4.47, 2.1, 0, 0.03, 0.95, 2.1);
  for (const a of [-2.8, 2.8]) for (const s of [-1.1, 1.1]) o.cyl('black', a, 0.5, s, 0.5, 0.32, [H, 0, 0], 0.5, 18); for (const s of [-0.9, 0.9]) o.cyl('cream', 4.52, 1, s, 0.15, 0.04, [0, 0, H]);
}
function depo(b: Build) {
  DEPO_BUSES.forEach(([x, z], i) => bus(b, x, z, (['orange', 'teal', 'red'] as Mat[])[i]));
  const o = on(b, 630, 890); for (const s of [-1.2, 1.2]) o.box('yellow', s, 1, 0, 0.4, 2, 0.5).box('hazard', s, 0.1, 0, 0.7, 0.2, 5); o.box('steel', 0, 1.2, 0, 2.6, 0.2, 0.4).box('rust', 0, 1.55, 0, 2, 0.5, 4.4).box('rust', 0, 1.95, -0.5, 1.8, 0.5, 2.2);   // подъёмник с кузовом
  b.box('wood', 624.5, 0.85, 888, 2.6, 0.1, 0.8).box('tech', 624.5, 0.4, 888, 2.4, 0.8, 0.7).box('red', 624, 1.02, 888, 0.6, 0.24, 0.3).cyl('steel', 625.3, 1, 888, 0.08, 0.2);
  for (const [x, z, r] of [[643, 904, 1.4], [628, 914, 1.8], [634, 902, 0.9]]) b.cyl('black', x, 0.02, z, r, 0.02, undefined, r, 20);   // масляные пятна
}
function meteo(b: Build) {
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) b.box('rust', 1358 + x, 3, 898 + z, 0.2, 6, 0.2); for (let y = 1.4; y < 6; y += 1.5) for (const s of [-1.5, 1.5]) b.box('rust', 1358, y, 898 + s, 3.2, 0.1, 0.1).box('rust', 1358 + s, y, 898, 0.1, 0.1, 3.2);
  b.box('steel', 1358, 6.1, 898, 4.2, 0.2, 4.2).sphere('cream', 1358, 8, 898, 2); for (const r of [H, 0]) b.torus('tech', 1358, 8, 898, 2.01, 0.03, [0, r, 0]); b.torus('tech', 1358, 8, 898, 2.01, 0.03, [H, 0, 0]);   // радиолокатор под куполом
  const o = on(b, 1380, 904); for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) o.box('cream', x, 0.5, z, 0.07, 1, 0.07); for (let y = 1.05; y < 1.7; y += 0.1) o.box('cream', 0, y, 0, 0.9, 0.05, 0.9); o.box('cream', 0, 1.78, 0, 1.1, 0.07, 1.1);   // будка с жалюзи
  b.cyl('steel', 1376, 4, 898, 0.06, 8).box('red', 1376, 7.9, 898, 1.2, 0.08, 0.04); for (const a of [0, 2.1, 4.2]) b.sphere('steel', 1376 + Math.cos(a) * 0.5, 7.4, 898 + Math.sin(a) * 0.5, 0.13);
  b.box('tech', 1367.4, 0.8, 890, 2, 0.9, 0.7).box('black', 1367.4, 1.4, 889.8, 1.4, 0.5, 0.1).box('cold', 1367.4, 1.4, 889.86, 1.2, 0.36, 0.02).box('burlap', 1372.4, 0.4, 894, 0.9, 0.2, 2).box('wood', 1372.4, 0.2, 894, 0.95, 0.3, 2.05);
}
function train(b: Build) {
  for (const t of TRAIN) {
    const o = on(b, t.x, t.z, t.yaw), m: Mat = t.x < 950 ? 'red' : 'green';
    for (const a of [-4.2, 4.2]) { o.box('dark', a, 0.65, 0, 2.6, 0.4, 2); for (const c of [-0.8, 0.8]) for (const s of [-0.85, 0.85]) o.cyl('rust', a + c, 0.46, s, 0.46, 0.14, [H, 0, 0], 0.46, 18); } o.box('dark', 0, 1.05, 0, 12.2, 0.35, 2.6);
    if (t.kind === 'box') { o.box(m, 0, 2.4, 0, 12, 2.5, 2.8).box('rust', 0, 3.72, 0, 12.1, 0.16, 2.9); for (let i = 0; i <= 8; i++) for (const s of [-1.43, 1.43]) o.box('rust', -5.9 + i * 1.475, 2.4, s, 0.09, 2.5, 0.06); for (const s of [-1.46, 1.46]) o.box('rust', 0.3, 2.35, s, 2.4, 2.2, 0.05).box('steel', 1.2, 2.2, s * 1.02, 0.08, 0.7, 0.05); }
    else if (t.kind === 'tank') { o.cyl('tech', 0, 2.5, 0, 1.3, 11.4, [0, 0, H], 1.3, 26).cyl('rust', 0, 3.9, 0, 0.5, 0.4).box('steel', 0, 3.85, 0, 5, 0.05, 0.6); for (const a of [-4, 0, 4]) o.ring('rust', a, 2.5, 0, 1.32, 0.05, [0, H, 0]); }
    else { o.box('wood', 0, 1.27, 0, 12, 0.1, 2.8); }
  }
  const r = (x: number, z: number, yaw: number) => { const o = on(b, x, z, yaw); for (const s of [-0.76, 0.76]) o.box('rust', 0, 0.16, s, 12, 0.14, 0.08); for (let i = 0; i < 14; i++) o.box('wood', -5.6 + i * 0.86, 0.06, 0, 0.26, 0.12, 2.5); };
  for (const [x, z, y] of [[918, 900, 0], [930, 900, 0], [942, 900.4, -0.03], [954, 900.8, 0], [966, 900.6, 0.03], [990, 901, 0], [1002, 901, 0]]) r(x, z, y);
}
function pogost(b: Build) {
  GRAVES.forEach(([x, z], i) => { const o = on(b, x, z, ((i * 37) % 11 - 5) * 0.03); o.box('soil', 0, 0.1, 0.5, 0.9, 0.2, 1.8); if (i % 3 === 1) o.box('slab', 0, 0.5, -0.5, 0.6, 1, 0.14, [0, 0, 0.05]); else o.box('wood', 0, 0.75, -0.5, 0.09, 1.5, 0.09, [0, 0, 0.06]).box('wood', 0, 1.1, -0.5, 0.6, 0.09, 0.08, [0, 0, 0.06]); });
  b.box('wood', 470, 5, 764, 1.5, 1.6, 1.5).cyl('rust', 470, 6.7, 764, 1.2, 1.8, [0, Math.PI / 4, 0], 0.05, 4).sphere('gold', 470, 7.8, 764, 0.22);   // маковка часовни
  b.box('wood', 470, 0.9, 761.4, 1.6, 0.1, 0.7).box('wood', 470, 0.45, 761.4, 1.4, 0.9, 0.5); for (const x of [469.6, 470, 470.4]) b.cyl('cream', x, 1.04, 761.4, 0.03, 0.2).sphere('amber', x, 1.17, 761.4, 0.025); for (const x of [468.4, 471.6]) b.box('wood', x, 0.42, 765, 0.5, 0.08, 3);
}
function azs(b: Build) {
  b.box('orange', 1150, 4.6, 412, 15, 0.5, 8).box('cream', 1150, 4.6, 416.03, 15, 0.22, 0.03).box('slab', 1150, 0.06, 412, 6, 0.12, 1.4); for (const x of [1144, 1156]) b.box('cream', x, 2.2, 412, 0.4, 4.4, 0.4);
  for (const x of [1148, 1152]) { const o = on(b, x, 412); o.box('orange', 0, 0.85, 0, 0.8, 1.5, 0.5).box('cream', 0, 1.72, 0, 0.84, 0.28, 0.54).box('black', 0, 1.25, 0.26, 0.56, 0.4, 0.02).cyl('black', 0.46, 0.9, 0, 0.03, 1.1).box('steel', 0.46, 1.4, 0.06, 0.07, 0.26, 0.2); }
  b.box('steel', 1164, 4, 426, 0.25, 8, 0.25).box('orange', 1164, 7, 426, 3, 2, 0.3); b.box('tech', 1150, 0.55, 426.6, 3, 1.1, 0.7).box('cream', 1150, 1.13, 426.6, 3.1, 0.06, 0.8).box('steel', 1149.2, 1.3, 426.6, 0.5, 0.3, 0.4);
  for (const y of [0.5, 1, 1.5]) b.box('steel', 1147, y, 429.9, 2, 0.04, 0.4); for (let i = 0; i < 8; i++) b.cyl((['red', 'orange', 'teal'] as Mat[])[i % 3], 1146.2 + (i % 4) * 0.5, 0.62 + (i > 3 ? 0.5 : 0), 429.9, 0.07, 0.2);
}
function aero(b: Build) {
  for (const p of PLANES) {   // биплан «кукурузник»: носом к югу
    const o = on(b, p.x, p.z, p.yaw); o.cyl('green', 0, 1.5, 0.2, 0.75, 6.4, [H, 0, 0], 0.75, 18).cyl('green', 0, 1.65, -3.9, 0.35, 2, [H, 0, 0], 0.72, 16).cyl('tech', 0, 1.5, 3.7, 0.82, 0.8, [H, 0, 0], 0.7, 18);
    for (const y of [1, 2.7]) o.box(y > 2 ? 'orange' : 'green', 0, y, 1.6, 10.5, 0.12, 1.5); for (const x of [-4.2, -2.2, 2.2, 4.2]) o.box('steel', x, 1.85, 1.1, 0.06, 1.7, 0.06).box('steel', x, 1.85, 2.1, 0.06, 1.7, 0.06);
    o.box('green', 0, 1.9, -4.4, 3.6, 0.08, 0.9).box('orange', 0, 2.6, -4.5, 0.08, 1.5, 1).box('steel', 0, 1.5, 4.16, 2.6, 0.18, 0.05, [0, 0, 0.6]).box('black', 0, 2.2, 1.9, 0.9, 0.5, 0.9); for (const s of [-1, 1]) o.cyl('black', s, 0.4, 2, 0.4, 0.2, [0, 0, H]).box('steel', s * 0.8, 0.8, 2, 0.07, 0.8, 0.07);
  }
  b.box('slab', 1222, 0.02, 178, 5, 0.03, 46); for (let z = 158; z < 200; z += 6) b.box('cream', 1222, 0.04, z, 0.3, 0.01, 3);   // полоса
  const o = on(b, 1216, 190); for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) o.box('wood', x, 5.2, z, 0.2, 4.4, 0.2); o.box('wood', 0, 6.4, 0, 5.6, 0.2, 5.6).box('cream', 0, 7, 0, 4.6, 1, 4.6).box('black', 0, 7.9, 0, 4.4, 0.9, 4.4).box('rust', 0, 8.5, 0, 5.4, 0.2, 5.4);   // застеклённая вышка
  b.cyl('steel', 1210, 3, 182, 0.05, 6).cyl('orange', 1210.8, 5.8, 182, 0.28, 1.6, [0, 0, H], 0.14);   // ветроуказатель
}
const MAKE: Record<string, (b: Build) => void> = { s_ferma: farm, s_kino: kino, s_karier: karier, s_lager: lager, s_depo: depo, s_meteo: meteo, s_poezd: train, s_pogost: pogost, s_azs: azs, s_aero: aero };

/** Готовые предметы россыпью: [модель, [x, z, поворот, масштаб, высота][]] */
const PROPS: Record<string, [string, P4[]][]> = {
  s_ferma: [['wooden_picnic_table', [[812, 182, 0.4, 1]]], ['metal_jerrycan', [[788, 173, 1, 1], [788.6, 173.5, 2, 1]]], ['Barrel_01', [[790.5, 150.5, 0, 1], [791.4, 151.2, 1, 1]]], ['ArmChair_01', [[817.5, 178, 1.2, 1]]]],
  s_kino: [['SchoolChair_01', [[698, 500, 3, 1], [699.4, 500.4, 2.7, 1], [702.2, 500, 3.3, 1]]], ['cardboard_box_01', [[702, 509.6, 0.4, 1], [701.9, 509, 1.2, 1]]], ['old_tyre', [[688, 488.6, 0, 1]]]],
  s_karier: [['Barrel_01', [[1380, 725, 0, 1], [1381, 725.6, 1, 1]]], ['old_military_crate', [[1384.4, 730, 0.3, 1]]], ['wooden_picnic_table', [[1386, 726, 0.8, 1]]], ['portable_generator', [[1376.5, 728, 1.2, 1]]]],
  s_lager: [['wooden_picnic_table', [[436, 930, 0, 1], [444, 914, 0.7, 1]]], ['vintage_radio_transceiver', [[426, 932, 0.5, 1, 0.78]]], ['sofa_02', [[431, 936.4, Math.PI, 1]]], ['SchoolChair_01', [[427.2, 932.3, 4, 1], [429.4, 934.2, 1.4, 1]]]],
  s_depo: [['old_tyre', [[624, 900, 0, 1], [624.6, 900.8, 1, 1], [640, 890, 2, 1]]], ['metal_tool_chest', [[636.8, 890.6, -H, 1]]], ['Barrel_01', [[622.6, 896, 0, 1], [622.8, 895, 1, 1], [656, 900, 2, 1]]], ['metal_office_desk', [[650, 919.4, Math.PI, 1]]], ['hand_truck', [[634.6, 895, 0.4, 1]]]],
  s_meteo: [['metal_stool_01', [[1367.4, 891, 0, 1]]], ['vintage_telephone_wall_clock', []], ['steel_frame_shelves_03', [[1370, 889.6, 0, 1]]], ['portable_generator', [[1376, 890, 1, 1]]]],
  s_poezd: [['wooden_military_crate', [[973.6, 908.4, 0.5, 1], [969, 910.4, 1.9, 1]]], ['old_military_crate', [[966.4, 907.6, 0.8, 1]]], ['Barrel_01', [[952, 906.6, 0, 1], [953.4, 907.6, 2, 1]]]],
  s_pogost: [], s_azs: [['Barrel_01', [[1160.6, 414, 0, 1], [1161.4, 415, 1, 1]]], ['propane_tank', [[1141, 427, 0, 1], [1141.6, 427.6, 1, 1]]], ['old_tyre', [[1138, 426, 0, 1], [1138.7, 425.2, 1, 1]]]],
  s_aero: [['portable_generator', [[1238.6, 158, 0.4, 1]]], ['metal_tool_chest', [[1251.4, 163, -H, 1]]], ['metal_jerrycan', [[1226, 186, 0, 1], [1226.5, 186.6, 1, 1]]], ['steel_frame_shelves_03', [[1246, 156.4, 0, 1]]], ['industrial_storage_cart', [[1240, 166, 1.1, 1]]]],
};
/** Вывески: текст, место, поворот, ширина, подпись */
const SIGNS: Record<string, [string, [number, number, number], number, number, string?][]> = {
  s_ferma: [['КОЛХОЗ «ЗАРЯ»', [800, 3.6, 158.76], 0, 4.6]], s_kino: [['АВТОКИНО «ЗВЁЗДОЧКА»', [700, 11.1, 474.2], 0, 8], ['КОНЕЦ ФИЛЬМА', [699, 5.8, 474.42], 0, 7, 'киностудия «Медногорскфильм»']],
  s_lager: [['КЛУБ', [428, 3.2, 930.24], Math.PI, 2.2, 'турбаза «Берёзка»']], s_depo: [['АВТОБАЗА № 5', [630, 4.6, 897.76], 0, 5]], s_meteo: [['МЕТЕОСТАНЦИЯ', [1370, 2.9, 895.8], 0, 3, '«Ветер»']],
  s_azs: [['АТОМ-ОЙЛ № 4', [1164, 7, 426.17], 0, 2.8], ['КАССА', [1150, 2.9, 425.22], Math.PI, 2.2]], s_aero: [['ДОСААФ', [1234.72, 5.4, 162], -H, 5]],
};
const FAR = 190;   // дальше место тонет в дымке — не рисуем
function Near({ s, children }: { s: Spot; children: ReactNode }) {
  const g = useRef<THREE.Group>(null!), { camera } = useThree();
  useFrame(() => { g.current.visible = levelAt(camera.position.x) === 4 && Math.hypot(camera.position.x - s.x, camera.position.z - s.z) < FAR; });
  return <group ref={g}>{children}</group>;
}
export function Spots() {
  const list = useMemo(() => SPOTS, []);
  return <>{list.map(s => <Near key={s.id} s={s}><Static make={MAKE[s.id]} />{PROPS[s.id].map(([n, l]) => l.length ? <Inst key={n} name={n} list={l as never} /> : null)}
    {(SIGNS[s.id] ?? []).map(([text, at, ry, w, sub], i) => <Sign key={i} text={text} pos={at} rot={ry} w={w} sub={sub} />)}</Near>)}</>;
}
