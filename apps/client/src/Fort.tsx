// Форт «Арсенал-9»: Цитадель в два этажа под стальным куполом, ангар брони за воротами, казарма, столовая, лазарет, склад, знамёна и двери.
// Стены и сборка зданий — fortBuild.ts, техника — fortVehicles.ts, размеры и столкновения — packages/shared/src/legends/arsenal.ts
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { COURIER, FORT, FORT_HUTS, FORT_STAIRS, FORT_STANDS, GATE_HOUSE, HANGAR_DOOR, HANGAR_FRAMES, HANGAR_LEAF, HQ_COLUMNS, HQ_RAILS, terrainAt, FORT_PROPS } from '@db/shared';
import { net } from './net';
import { Build, Poster, Screen, Static, Stencil, type Mat } from './Vault';
import { Inst, Sign } from './Surface';
import { GOODS, bench, bunk, corrugated, domeGeo, hash, house, makeWalls, ribGeo, searchlight, shelf, stairs, table } from './fortBuild';
import { makeApc } from './fortVehicles';
import { sfx } from './sfx';

const H = Math.PI / 2, gate = FORT.gate, G = GATE_HOUSE, GOLD = '#d8b04a', INK = '#1c2024';

function makeCitadel(b: Build) {
  const h = FORT_HUTS[0], hx0 = h.x - h.w / 2, hx1 = h.x + h.w / 2, hz0 = h.z - h.d / 2, hz1 = h.z + h.d / 2, F = FORT.hq.f2, cz = h.z;
  house(b, h, { mat: 'concrete', inner: 'cream', floor: 'floorTech', win: 5, winY: 6.2, dh: 3.4 });
  // парадный вход: портал на пилонах
  for (const s of [-1, 1]) { b.box('concrete', hx1 + 1.2, 3.1, cz + s * 3.1, 2.4, 6.2, 1.5).box('slab', hx1 + 1.2, 0.5, cz + s * 3.1, 2.7, 1, 1.8).box('steel', hx1 + 1.2, 6.25, cz + s * 3.1, 2.6, 0.14, 1.7).box('copper', hx1 + 2.42, 3.4, cz + s * 3.1, 0.05, 4, 0.3); searchlight(b, hx1 + 1.2, 6.3, cz + s * 3.1, H); }
  b.box('concrete', hx1 + 1.1, 4.6, cz, 2.2, 0.8, 5).box('lamp', hx1 + 1.1, 4.16, cz, 1.6, 0.06, 2.6).box('slab', hx1 + 2, 0.035, cz, 4, 0.05, 7);
  // купол с медными рёбрами и антенной
  b.cyl('concrete', h.x, h.h + 0.9, cz, 9.6, 1.2, undefined, 9.4, 40).cyl('steel', h.x, h.h + 1.55, cz, 9.5, 0.14, undefined, 9.5, 40).add('tech', domeGeo(9, 0.62), [h.x, h.h + 1.5, cz]); for (let i = 0; i < 12; i++) b.add('copper', ribGeo(9.06, 0.62), [h.x, h.h + 1.5, cz], [0, i * Math.PI / 6, 0]);
  b.torus('copper', h.x, h.h + 5.1, cz, 6.9, 0.08, [H, 0, 0]).cyl('copper', h.x, h.h + 7.2, cz, 0.6, 0.5).cyl('steel', h.x, h.h + 9.4, cz, 0.07, 4.4).sphere('red', h.x, h.h + 11.6, cz, 0.14);
  // галерея, колонны, перила, лестницы
  const deck = (x: number, z: number, w: number, d: number) => b.box('floorTech', x, F - 0.09, z, w, 0.18, d).box('ceil', x, F - 0.22, z, w, 0.06, d); deck(h.x, hz0 + 2.75, h.w - 0.36, 5.5); deck(h.x, hz1 - 2.75, h.w - 0.36, 5.5); deck(hx0 + 3.5, cz, 7, h.d - 11);
  for (const s of [-1, 1]) b.box('steel', h.x + 3.5, F - 0.2, cz + s * (h.d / 2 - 5.5), h.w - 7.4, 0.4, 0.14); b.box('steel', hx0 + 7, F - 0.2, cz, 0.14, 0.4, h.d - 11);
  for (const [x, z] of HQ_COLUMNS) b.box('concrete', x, F / 2, z, 0.6, F, 0.6).box('slab', x, 0.2, z, 0.8, 0.4, 0.8).box('copper', x, F - 0.5, z, 0.66, 0.12, 0.66).box('concrete', x, (F + h.h) / 2, z, 0.44, h.h - F, 0.44);
  for (const [x, z, w, d] of HQ_RAILS) { const X = w > d, l = X ? w : d, n = Math.ceil(l / 1.5); for (const y of [0.35, 0.7, 1.05]) b.box('steel', x, F + y, z, X ? l : 0.05, 0.05, X ? 0.05 : l); for (let i = 0; i <= n; i++) { const a = -l / 2 + i * l / n; b.box('steel', x + (X ? a : 0), F + 0.52, z + (X ? 0 : a), 0.05, 1.04, 0.05); } }
  for (const s of FORT_STAIRS) if (Math.max(s.a, s.b) < 4.1) stairs(b, s);
  // зал: дорожка, стол с рельефной картой долины, лампы над столом
  const mx = 468.4; b.box('red', 470, 0.066, cz, 21, 0.012, 2.4); for (const s of [-1, 1]) b.box('copper', 470, 0.068, cz + s * 1.26, 21, 0.014, 0.1);
  b.box('dark', mx, 0.4, cz, 3.8, 0.8, 2).box('wood', mx, 0.86, cz, 4.4, 0.14, 2.6).box('sand', mx, 0.94, cz, 4, 0.03, 2.2); for (const s of [-1, 1]) b.box('cold', mx, 0.6, cz + s * 1.02, 3, 0.1, 0.03);
  for (let i = 0; i < 14; i++) b.cyl(hash(i, 2) > 0.5 ? 'sand' : 'burlap', mx - 1.8 + hash(i, 3) * 3.6, 0.96 + hash(i, 5) * 0.1, cz - 0.9 + hash(i, 4) * 1.8, 0.16 + hash(i, 6) * 0.22, 0.1 + hash(i, 5) * 0.2, undefined, 0.03, 9); for (let i = 0; i < 7; i++) b.cyl(i % 2 ? 'red' : 'amber', mx - 1.5 + i * 0.5, 1.12, cz - 0.6 + hash(i, 8) * 1.2, 0.02, 0.26); b.box('teal', mx + 0.3, 0.962, cz, 0.22, 0.01, 2.1, [0, 0.3, 0]);
  for (const s of [-1, 1]) { b.box('dark', mx, 6.6, cz + s * 0.7, 3.6, 0.18, 0.4).box('lamp', mx, 6.49, cz + s * 0.7, 3.4, 0.04, 0.3); for (const k of [-1.5, 1.5]) b.cyl('dark', mx + k, 7.5, cz + s * 0.7, 0.015, 1.7); }
  // место командора: стол, кресло, экраны за спиной
  b.box('copper', 457.6, 0.07, cz, 0.06, 0.02, 6.6); table(b, 454, cz, 1.2, 3.4, 0.95); b.box('dark', 452.6, 0.6, cz, 0.7, 0.16, 0.8).box('dark', 452.3, 1.2, cz, 0.16, 1.2, 0.9).box('red', 452.4, 1.25, cz, 0.05, 1, 0.7).box('tech', hx0 + 0.45, 1.6, cz, 0.5, 2.8, 6); for (const k of [-1.9, 0, 1.9]) b.box('black', hx0 + 0.72, 1.9, cz + k, 0.06, 1.2, 1.6);
  b.box('cream', 454, 0.97, cz - 0.5, 0.3, 0.02, 0.42).cyl('copper', 454.1, 1.1, cz + 1.2, 0.05, 0.3).sphere('amber', 454.1, 1.3, cz + 1.2, 0.09).box('dark', 454, 1.05, cz + 0.5, 0.3, 0.2, 0.3);
  // узел связи под северной галереей
  b.box('green', 476, 0.6, hz0 + 1, 7, 1.2, 1).box('dark', 476, 1.24, hz0 + 1.05, 7.1, 0.07, 1.1);
  for (let i = 0; i < 4; i++) { const x = 473.4 + i * 1.7; b.box('tech', x, 1.75, hz0 + 0.8, 1.3, 0.95, 0.6).box('black', x - 0.25, 1.85, hz0 + 1.11, 0.6, 0.5, 0.02).box(i % 2 ? 'cold' : 'amber', x + 0.4, 1.95, hz0 + 1.11, 0.3, 0.1, 0.02); for (let k = 0; k < 3; k++) b.cyl('steel', x + 0.28 + k * 0.14, 1.6, hz0 + 1.12, 0.04, 0.04, [H, 0, 0]); }
  b.pipe('copper', 473, hz0 + 0.3, 480, hz0 + 0.3, 3.2, 0.05).pipe('steel', 452, hz0 + 0.3, 480, hz0 + 0.3, 3.45, 0.07);
  // архив и стеллажи под галереями
  shelf(b, 476, 0, hz1 - 0.7, 8, true); shelf(b, 459, 0, hz1 - 0.7, 6, true); shelf(b, 459, 0, hz0 + 0.7, 6, true); table(b, 454.6, hz0 + 3, 1.6, 2.6); b.box('cream', 454.6, 0.83, hz0 + 2.6, 0.5, 0.06, 0.7).box('green', 454.4, 0.9, hz0 + 3.7, 0.4, 0.2, 0.3);
  // верхний ярус: койка командора, библиотека, карты, рабочие столы
  b.box('steel', 454, F + 0.3, hz0 + 1.2, 1.1, 0.1, 2.2).box('green', 454, F + 0.45, hz0 + 1.2, 1, 0.2, 2.05).box('cream', 454, F + 0.6, hz0 + 0.5, 0.7, 0.1, 0.4); shelf(b, 462, F, hz0 + 0.6, 6, true); shelf(b, 474, F, hz0 + 0.6, 8, true); table(b, 470, hz1 - 0.8, 9, 0.9, 1, F); for (let i = 0; i < 6; i++) b.box(i % 2 ? 'cream' : 'green', 466.4 + i * 1.4, F + 1.06, hz1 - 0.8, 0.5, 0.1, 0.36, [0, hash(i, 1) - 0.5, 0]);
  table(b, 453, cz, 1.6, 3, 0.8, F); b.box('cream', 453, F + 0.82, cz, 1.2, 0.02, 2).cyl('copper', 453.3, F + 0.95, cz + 1.2, 0.05, 0.3);
  for (const x of [456, 463, 470, 477]) for (const s of [-1, 1]) b.box('dark', x, F - 0.28, cz + s * 10.2, 1.6, 0.06, 0.3).box('lamp', x, F - 0.32, cz + s * 10.2, 1.5, 0.04, 0.2);
}
function makeHangar(b: Build) {
  const h = FORT_HUTS[1], hx0 = h.x - h.w / 2;
  house(b, h, { mat: 'tech', inner: 'slab', floor: 'concrete', win: 6.5, winY: 6.1, dh: HANGAR_DOOR.h });
  for (const x of HANGAR_FRAMES) { for (const s of [-1, 1]) b.box('steel', x, 3.8, h.z + s * (h.d / 2 - 0.4), 0.34, 7.6, 0.4).box('hazard', x, 0.7, h.z + s * (h.d / 2 - 0.4), 0.38, 1.2, 0.44).box('steel', x, 6.6, h.z + s * (h.d / 2 - 1.7), 0.2, 0.2, 3.2, [s * 0.45, 0, 0]); b.box('steel', x, 7.2, h.z, 0.3, 0.5, h.d - 0.6); }
  for (const x of [457, 468, 479]) for (const z of [672, 678, 684]) b.box('dark', x, 7, z, 2.4, 0.16, 0.5).box('lamp', x, 6.9, z, 2.2, 0.05, 0.36);
  // кран-балка с двигателем на крюке
  for (const s of [-1, 1]) b.box('yellow', h.x, 6.3, h.z + s * (h.d / 2 - 1.1), h.w - 1, 0.4, 0.24); b.box('yellow', 459.4, 6.6, h.z, 0.5, 0.5, h.d - 2).box('dark', 459.4, 6.25, 675.8, 1, 0.5, 0.8).cyl('steel', 459.4, 4.6, 675.8, 0.025, 3).torus('steel', 459.4, 3.05, 675.8, 0.14, 0.035); for (const k of [-1, 1]) b.cyl('steel', 459.4 + k * 0.26, 2.6, 675.8, 0.015, 1.05, [0, 0, k * 0.5]);
  b.box('rust', 459.4, 1.7, 675.8, 1.5, 0.8, 0.8).cyl('steel', 460.25, 1.7, 675.8, 0.34, 0.12, [0, 0, H]).cyl('copper', 459.4, 2.18, 675.8, 0.14, 1.2, [0, 0, H]); for (let i = 0; i < 4; i++) b.cyl('steel', 458.9 + i * 0.34, 1.66, 676.28, 0.1, 0.22, [H, 0, 0]); b.box('green', 459.4, 0.5, 675.8, 2.2, 1, 1.3).box('steel', 459.4, 1.02, 675.8, 2.26, 0.06, 1.36);
  // стенды силовой брони с захватами
  for (const [x, z] of FORT_STANDS) {
    b.box('steel', x, 0.06, z, 2.4, 0.12, 2.4).box('hazard', x, 0.125, z - 1.1, 2.4, 0.01, 0.2).cyl('dark', x, 0.13, z, 0.85, 0.02, undefined, 0.85, 28).torus('cold', x, 0.145, z, 0.85, 0.02, [H, 0, 0]);
    for (const s of [-1, 1]) b.box('dark', x + s * 1.1, 1.7, z + 0.9, 0.24, 3.2, 0.3).box('yellow', x + s * 0.85, 1.66, z + 0.55, 0.4, 0.12, 0.6).cyl('steel', x + s * 0.68, 1.66, z + 0.22, 0.06, 0.16, [0, 0, H]).box('yellow', x + s * 0.85, 0.8, z + 0.6, 0.4, 0.1, 0.5).box('lamp', x + s * 1.1, 2, z + 0.74, 0.07, 1.6, 0.02).cyl('copper', x + s * 0.75, 2.6, z + 1.1, 0.04, 1.4, [0.3, 0, 0]);
    b.box('dark', x, 3.35, z + 0.9, 2.5, 0.3, 0.5).box('lamp', x, 3.18, z + 0.7, 1.6, 0.03, 0.3).box('tech', x, 1.7, z + 1.5, 1.6, 3, 0.5).box('amber', x, 2.75, z + 1.24, 0.8, 0.08, 0.02).pipe('copper', x - 0.5, z + 1.7, x - 0.5, z + 2.6, 3.1, 0.05);
  }
  // верстак Тигеля с инструментом на стене, стеллаж, пульт, броневик в ремонте, диспетчерская, бочки
  b.box('wood', 453, 0.92, 671, 1.2, 0.08, 5).box('steel', 453, 0.46, 671, 1, 0.88, 4.8); for (const [z, m, w, hh] of [[669.2, 'rust', 0.5, 0.2], [670, 'red', 0.44, 0.26], [671.1, 'steel', 0.6, 0.4], [672.2, 'copper', 0.3, 0.3], [672.9, 'green', 0.5, 0.18]] as const) b.box(m, 452.9, 0.96 + hh / 2, z, w, hh, 0.5, [0, hash(z, 1) - 0.5, 0]);
  b.box('wood', hx0 + 0.3, 2.1, 671, 0.08, 1.5, 4.8); for (let i = 0; i < 12; i++) b.box(i % 3 ? 'steel' : 'red', hx0 + 0.38, 1.7 + (i % 2) * 0.6, 668.9 + i * 0.38, 0.04, 0.42, 0.07, [hash(i, 4) * 0.4, 0, 0]); shelf(b, 451.9, 0, 679, 5, false, 4, 2.3);
  b.box('tech', 475.4, 0.55, 682, 1, 1.1, 2.4).box('dark', 475.2, 1.22, 682, 0.7, 0.2, 2.2, [0, 0, 0.35]).box('cold', 475, 1.32, 681.6, 0.02, 0.2, 0.8, [0, 0, 0.35]).box('amber', 475, 1.32, 682.6, 0.02, 0.12, 0.3, [0, 0, 0.35]);
  makeApc(b, 479.6, 673.4, Math.PI, { parts: true }); for (const [x, z] of [[476.6, 669.4], [476.4, 676.6]]) b.cyl('black', x, 0.2, z, 0.6, 0.4, undefined, 0.6, 24).cyl('steel', x, 0.41, z, 0.3, 0.03); b.box('crateBox', 473.6, 0.55, 668.2, 2.4, 1.1, 1.2).box('steel', 473.6, 1.12, 668.2, 2.46, 0.05, 1.26);
  for (const [x, z] of [[462.6, 668.4], [463.3, 668.5], [462.9, 669.1]]) { b.cyl('green', x, 0.45, z, 0.29, 0.9, undefined, 0.29, 18); for (const y of [0.3, 0.6]) b.torus('dark', x, y, z, 0.295, 0.015, [H, 0, 0]); }
  b.box('cream', 481.4, 1.5, 685.6, 6.6, 3, 6.2).box('green', 481.4, 0.6, 685.6, 6.66, 1.2, 6.26).box('steel', 481.4, 3.06, 685.6, 6.9, 0.14, 6.5).box('amber', 478.08, 1.95, 686.2, 0.04, 0.9, 3).box('dark', 478.08, 1.05, 683.4, 0.06, 2.1, 1).box('steel', 478.02, 1, 683.7, 0.06, 0.06, 0.14); for (const k of [-1, 0, 1]) b.box('dark', 478.04, 1.95, 686.2 + k, 0.06, 0.95, 0.05); for (let i = 0; i < 4; i++) b.box('crateBox', 479.4 + i * 1.3, 3.5, 685 + hash(i, 1), 1, 0.7, 0.8, [0, hash(i, 2) * 0.4, 0]);
  for (const x of [457.6, 473]) b.box('yellow', x, 0.066, 678, 0.14, 0.01, 8); b.box('yellow', 463, 0.066, 682.6, 16, 0.01, 0.14).box('rust', 468, 0.065, 674, 2.4, 0.008, 1.6).box('dark', 466.4, 0.066, 676.4, 1.2, 0.006, 1.5);
}
function makeYards(b: Build) {
  const [, , bar, mess, med, store] = FORT_HUTS;
  house(b, bar, { mat: 'concrete', inner: 'cream', floor: 'wood', win: 4, gable: 'rib' });
  for (const x of [501, 503.8, 506.6, 509.4, 512.2, 515]) { bunk(b, x, 682.5, 1); b.box('green', x + 1.15, 0.9, 683.6, 0.6, 1.7, 0.45).box('dark', x + 1.15, 1.3, 683.36, 0.4, 0.04, 0.02); } for (const x of [501, 503.8, 506.6]) bunk(b, x, 673.5, -1);
  for (const [z, l] of [[673.6, 3.2], [681.4, 5.2]]) b.box('cream', 518, 2, z, 0.25, 4, l).box('green', 518, 0.6, z, 0.29, 1.2, l + 0.04); b.box('cream', 518, 3.3, 677, 0.25, 1.4, 3.6).box('burlap', 508, 0.07, 678, 14, 0.015, 1.6);
  table(b, 522.6, 678.6, 2.8, 1.3); bench(b, 522.6, 677.4, 2.4); bench(b, 522.6, 679.9, 2.4); for (let i = 0; i < 6; i++) b.box(i % 2 ? 'cream' : 'red', 521.8 + i * 0.3, 0.81, 678.4 + hash(i, 3) * 0.5, 0.09, 0.008, 0.13, [0, hash(i, 5) * 3, 0]); b.cyl('steel', 523.6, 0.88, 678.9, 0.05, 0.14);
  b.box('wood', 523, 0.96, 672.7, 4, 0.08, 0.8).box('cream', 523, 0.46, 672.7, 3.8, 0.9, 0.7).box('dark', 522, 1.25, 672.6, 0.7, 0.5, 0.5).box('cold', 522, 1.28, 672.86, 0.5, 0.36, 0.02).cyl('copper', 524, 1.14, 672.7, 0.12, 0.28); for (const z of [679.4, 680.4, 681.4, 682.4]) b.box('green', 526.3, 1, z, 0.7, 2, 0.94).box('dark', 525.94, 1, z + 0.36, 0.02, 0.2, 0.05).box('dark', 525.94, 1.6, z, 0.02, 0.04, 0.5);
  for (const x of [503, 509, 515, 522.6]) b.box('dark', x, 3.78, 678, 1.8, 0.1, 0.34).box('lamp', x, 3.72, 678, 1.7, 0.04, 0.24);
  house(b, mess, { mat: 'concrete', inner: 'cream', floor: 'floorTech', win: 4.4, gable: 'rib' });
  for (const x of [462, 467, 472, 477]) { table(b, x, 617.6, 2.8, 1); bench(b, x, 616.7, 2.6); bench(b, x, 618.5, 2.6); for (const k of [-0.7, 0.6]) b.cyl('cream', x + k, 0.83, 617.6 + k * 0.3, 0.13, 0.03).cyl('steel', x + k + 0.3, 0.87, 617.5, 0.04, 0.1); }
  b.box('steel', 468, 1.02, 613, 14, 0.07, 0.8).box('tech', 468, 0.5, 613, 13.8, 1, 0.7).box('steel', 468, 1.5, 612.9, 14, 0.04, 0.4); for (let i = 0; i < 6; i++) b.cyl('steel', 463 + i * 2, 1.2, 613, 0.24, 0.3).cyl('dark', 463 + i * 2, 1.36, 613, 0.21, 0.02);
  b.box('steel', 466, 0.5, 610.9, 10, 1, 0.8).box('dark', 466, 2.7, 610.9, 10, 0.7, 1); for (let i = 0; i < 5; i++) b.cyl('black', 462.2 + i * 1.9, 1.02, 610.9, 0.26, 0.04).cyl(i % 2 ? 'steel' : 'rust', 462.2 + i * 1.9, 1.2, 610.9, 0.22, 0.34); shelf(b, 458, 0, 615, 5, false); for (const x of [462, 470, 478]) b.box('lamp', x, 3.72, 616, 2, 0.05, 0.24);
  house(b, med, { mat: 'concrete', inner: 'cream', floor: 'floorTech', win: 4, gable: 'rust' });
  for (const x of [488.4, 491]) b.box('steel', x, 0.42, 612.4, 1, 0.06, 2.1).box('cream', x, 0.54, 612.4, 0.94, 0.18, 2).box('teal', x, 0.68, 611.7, 0.6, 0.1, 0.4).cyl('steel', x + 0.6, 1, 611.6, 0.02, 2).box('cold', x + 0.6, 1.8, 611.6, 0.14, 0.26, 0.06).box('red', x, 0.65, 612.9, 0.96, 0.03, 0.7);
  table(b, 495.4, 613, 1.6, 0.8); b.box('dark', 495.7, 1.05, 612.9, 0.5, 0.4, 0.4).box('cold', 495.7, 1.06, 613.11, 0.36, 0.28, 0.02); shelf(b, 488, 0, 617.4, 2.2, false, 4, 2); b.box('lamp', 492, 3.72, 615, 2, 0.05, 0.3).cyl('dark', 493.6, 2.6, 612.6, 0.34, 0.1).cyl('lamp', 493.6, 2.54, 612.6, 0.28, 0.02);
  house(b, store, { mat: 'tech', inner: 'slab', floor: 'concrete', win: 5, winY: 2.8, gable: 'rib' });
  shelf(b, 509, 0, 611.1, 15, true, 4, 2.3); b.box('wood', 509, 1.02, 615.4, 13, 0.08, 0.9).box('green', 509, 0.5, 615.4, 12.8, 1, 0.7).box('hazard', 509, 0.86, 615.77, 12.8, 0.12, 0.02); for (let i = 0; i < 5; i++) if (i !== 2) b.box(GOODS[i], 504.6 + i * 2.1, 1.18, 615.3, 0.6, 0.24, 0.4, [0, hash(i, 9) - 0.5, 0]);
  b.cyl('cold', 507.6, 1.22, 615.5, 0.06, 0.26).cyl('steel', 507.6, 1.08, 615.5, 0.08, 0.04).box('crateBox', 501.4, 0.6, 618.4, 1, 1.2, 2.4).box('green', 516.4, 0.65, 618.2, 1.2, 1.3, 2.6); for (const x of [504, 509, 514]) b.box('lamp', x, 4.1, 616.5, 1.8, 0.05, 0.3);
  // тир у южной стены
  makeYardLife(b);
  for (const z of [686.9, 688.3]) b.box('wood', 510, 0.25, z, 20, 0.5, 0.06); b.box('wood', 520.4, 0.9, 687.6, 0.5, 0.06, 4); for (const z of [686, 689.2]) b.box('wood', 520.4, 0.45, z, 0.4, 0.9, 0.1);
}
/** Жизнь двора: навес у казармы, пожарный щит, бочки с горючим, генератор Цитадели, баки у кухни, пятна масла, колеи, песок у стен.
 *  Столкновения — в FORT_PROPS (packages/shared/src/legends/arsenal.ts, «двор») */
function makeYardLife(b: Build) {
  // казарма: навес над входом на двух стойках, скамья, скребок для сапог, пожарный щит
  for (const x of [511.6, 514.4]) b.box('steel', x, 1.45, 670.6, 0.12, 2.9, 0.12).box('slab', x, 0.08, 670.6, 0.3, 0.16, 0.3);
  b.add('rib', corrugated(3.6, 1.9), [513, 2.95, 671.05], [0.18, 0, 0]).box('dark', 513, 2.88, 671.05, 3.6, 0.05, 1.9, [0.18, 0, 0]).box('steel', 513, 2.8, 670.2, 3.7, 0.1, 0.1);
  b.box('wood', 507.4, 0.46, 671.5, 2.8, 0.06, 0.4); for (const x of [506.2, 508.6]) b.box('dark', x, 0.22, 671.5, 0.08, 0.44, 0.36);
  b.box('steel', 513, 0.05, 670.4, 0.8, 0.1, 0.06).box('dark', 513, 0.02, 670.4, 1.1, 0.04, 0.5);
  b.box('red', 519.1, 1.4, 671.78, 1.6, 1.3, 0.04); for (const [k, m] of [[-0.5, 'red'], [0, 'red'], [0.5, 'steel']] as const) b.cyl(m, 519.1 + k, 1.35, 671.6, 0.14, 0.32, undefined, 0.1, 10); b.cyl('wood', 518.7, 1.55, 671.7, 0.02, 1.2, [0, 0, 0.9]).box('steel', 519.5, 1.0, 671.7, 0.24, 0.3, 0.03);
  // кухня: два бака у задней двери, ящики из-под консервов
  for (const z of [619.4, 620.6]) b.cyl('green', 484.6, 0.55, z, 0.42, 1.1, undefined, 0.38, 14).cyl('dark', 484.6, 1.12, z, 0.44, 0.06);
  b.box('crateBox', 485.9, 0.25, 619.9, 0.7, 0.5, 0.5, [0, 0.3, 0]).box('crateBox', 485.8, 0.7, 619.95, 0.6, 0.4, 0.45, [0, -0.2, 0]);
  // склад горючего у ангара: бочки, ручной насос, лужа
  for (const [i, [x, z]] of [[491.6, 673.8], [492.4, 673.8], [493.2, 673.8], [491.6, 674.7], [492.4, 674.7], [493.2, 674.9]].entries()) { const m: Mat = i % 3 === 1 ? 'rust' : 'red'; b.cyl(m, x, 0.45, z, 0.29, 0.9, undefined, 0.29, 16); for (const y of [0.3, 0.6]) b.torus('dark', x, y, z, 0.295, 0.015, [Math.PI / 2, 0, 0]); }
  b.cyl('steel', 492.4, 1.15, 673.8, 0.03, 0.5).box('red', 492.4, 1.4, 673.8, 0.16, 0.2, 0.12).cyl('dark', 492.55, 1.45, 673.8, 0.015, 0.4, [0, 0, 1.2]);
  b.stain(492.4, 0.07, 676, 1.1);
  // генератор Цитадели: кожух, выхлоп, кабели по земле к стене
  b.box('green', 485, 0.7, 627, 2.2, 1.2, 1.2).box('dark', 485, 1.33, 627, 2.3, 0.06, 1.3).box('steel', 484, 0.7, 627.61, 0.6, 0.5, 0.02).box('amber', 484.2, 0.95, 627.62, 0.12, 0.06, 0.01);
  b.cyl('rust', 485.8, 1.8, 626.7, 0.07, 1.0).cyl('dark', 485.8, 2.32, 626.7, 0.1, 0.06).box('dark', 485, 0.05, 627, 2.4, 0.1, 1.4);
  for (const [k, m] of [[-0.25, 'black'], [0.15, 'dark']] as const) b.pipe(m, 483.9, 627 + k, 481.4, 627 + k * 1.6, 0.075, 0.03, false);
  // пятна масла под техникой, колеи от ворот к ангару
  for (const [x, z, r] of [[517.6, 659.2, 1.4], [515.4, 660.4, 0.8], [474.4, 658.6, 1.2], [470.8, 657.9, 0.7], [468, 666, 1.6]] as const) b.stain(x, 0.068, z, r);
  { const c = new THREE.CatmullRomCurve3([[529, 636], [512, 644.5], [494, 653.5], [480, 661.5], [468.5, 665.8]].map(([x, z]) => new THREE.Vector3(x, 0, z))), P = c.getSpacedPoints(30);
    for (let i = 0; i < P.length - 1; i++) { const p = P[i], q = P[i + 1], l = p.distanceTo(q), yaw = Math.atan2(q.x - p.x, q.z - p.z); for (const k of [-0.9, 0.9]) b.add('rut', new THREE.PlaneGeometry(0.4, l), [(p.x + q.x) / 2 + Math.cos(yaw) * k, 0.066, (p.z + q.z) / 2 - Math.sin(yaw) * k], [-Math.PI / 2, yaw, 0]); } }
  // песок, нанесённый ветром к подножию стен
  const drift = (x: number, z: number, len: number, along: boolean) => { const g = new THREE.CylinderGeometry(1, 1, len, 10, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.scale(1, 0.32, 1.1); if (!along) g.rotateY(Math.PI / 2); b.add('sand', g, [x, 0.02, z]); };
  for (const [x, z, len] of [[460, 607.8, 6], [497, 607.8, 4], [523, 607.8, 5]] as const) drift(x, z, len, true);
  for (const [x, z, len] of [[452, 692.2, 5], [494, 692.2, 7], [528, 692.2, 4]] as const) drift(x, z, len, true);
  for (const [x, z, len] of [[448.8, 656, 6], [529.2, 665, 5]] as const) drift(x, z, len, false);
}
/** Связной: мотоцикл на боку и вещи */
function makeCourier(b: Build) {
  for (const [x, z, t] of [[-0.8, 0, 0.35], [0.75, 0.1, 0.25]]) b.torus('black', x, 0.2, z, 0.32, 0.08, [H - t, 0, 0]).cyl('steel', x, 0.2, z, 0.2, 0.05, [-t, 0, 0]);
  b.box('red', 0, 0.4, 0.1, 0.8, 0.26, 0.34, [0.5, 0.1, 0]).box('dark', 0, 0.2, 0, 0.6, 0.3, 0.4).cyl('steel', -0.55, 0.5, 0.3, 0.02, 0.9, [0.9, 0, 0]).box('crateBox', 1.5, 0.2, -0.8, 0.6, 0.4, 0.4).box('cold', 0.9, 0.06, -1, 0.3, 0.05, 0.2);
  b.box('burlap', 0.3, 0.16, -1.5, 1.7, 0.28, 0.6, [0, 0.3, 0]).box('burlap', -0.2, 0.3, -1.4, 0.7, 0.14, 0.5, [0, 0.3, 0.1]);
}
/** Полотнище Ордена: купол и меч */
function Banner({ pos, rot = 0, h = 3 }: { pos: [number, number, number]; rot?: number; h?: number }) {
  const map = useMemo(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#23272b'; g.fillRect(0, 0, 256, 512); g.strokeStyle = g.fillStyle = '#c29b35'; g.lineWidth = 10; g.strokeRect(14, 14, 228, 484);
    g.beginPath(); g.arc(128, 250, 78, Math.PI, 0); g.closePath(); g.stroke(); for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(128, 250); g.lineTo(128 + Math.sin(a) * 78, 250 - Math.cos(a) * 78); g.stroke(); }
    g.fillRect(122, 120, 12, 250); g.fillRect(92, 300, 72, 12); g.beginPath(); g.moveTo(116, 120); g.lineTo(128, 88); g.lineTo(140, 120); g.fill(); g.font = '700 40px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('АРСЕНАЛ-9', 128, 716);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  return <mesh position={pos} rotation-y={rot} castShadow><planeGeometry args={[h / 2, h, 1, 6]} /><meshStandardMaterial map={map} roughness={0.95} side={THREE.DoubleSide} /></mesh>;
}
/** Раздвижная дверь: две створки расходятся, когда рядом кто-то есть */
function Doors({ x, z, w, h, X }: { x: number; z: number; w: number; h: number; X: boolean }) {
  const a = useRef<THREE.Group>(null!), c = useRef<THREE.Group>(null!), k = useRef(0), was = useRef(false);
  const make = useMemo(() => (b: Build) => { b.box('steel', 0, h / 2, 0, w / 2, h, 0.14); for (const y of [0.15, h * 0.38, h * 0.7, h - 0.15]) b.box('dark', 0, y, 0, w / 2, 0.14, 0.2); for (const s of [-1, 1]) b.box('dark', s * (w / 4 - 0.07), h / 2, 0, 0.14, h, 0.2).box('hazard', 0, 0.9, s * 0.075, w / 2 - 0.3, 0.3, 0.01); b.box('steel', 0, h * 0.54, 0, 0.5, 0.4, 0.24); }, [w, h]);
  useFrame((_, dt) => {
    const d = Math.hypot(net.me.x - x, net.me.z - z), R = w / 2 + 3.2; if (d > 160) return; let near = d < R; if (!near) for (const r of net.remotes.values()) if (Math.hypot(r.view.x - x, r.view.z - z) < R) near = true;
    const open = near; if (open !== was.current) { was.current = open; if (d < 25) sfx(open ? 'open' : 'close', d, 0, 1, 0.6); }
    k.current = THREE.MathUtils.damp(k.current, open ? 1 : 0, 4.5, dt); const o = w / 4 + k.current * (w / 2 - 0.08); a.current.position.x = -o; c.current.position.x = o;
  });
  // створки расходятся, когда подходишь — проверка мира стенкой их не считает
  return <group position={[x, 0.03, z]} rotation-y={X ? 0 : H} userData={{ passable: true }}><group ref={a}><Static make={make} /></group><group ref={c}><Static make={make} /></group></group>;
}
/** Створка ворот ангара: клёпаная рама, листы в три ряда, раскос, смотровое окошко, ролики на рельсе. s — сторона: кромка стыка у x = -s·w/2 */
function makeLeaf(b: Build, s: number) {
  const L = HANGAR_LEAF, y0 = 0.05, h = L.h - y0, m = y0 + h / 2, f = 0.2, rows = [y0 + f / 2, 1.75, 3.45, L.h - f / 2];
  b.box('green', 0, m, 0, L.w - 0.04, h - 0.04, 0.06);
  for (const k of [-1, 1]) b.box('dark', k * (L.w / 2 - f / 2), m, 0, f, h, 0.16); for (const y of rows) b.box('dark', 0, y, 0, L.w - 2 * f, f, 0.13);
  for (const k of [-1, 1]) for (const z of [-1, 1]) for (let i = 0; i < 9; i++) b.sphere('steel', k * (L.w / 2 - f / 2), y0 + 0.25 + i * (h - 0.5) / 8, z * 0.08, 0.026);
  // рёбра жёсткости на листах: средний ряд держит раскос
  for (let r = 0; r < 3; r++) { const a = rows[r] + f / 2, c = rows[r + 1] - f / 2; if (r !== 1) for (const x of [-0.95, -0.32, 0.32, 0.95]) b.box('green', x, (a + c) / 2, 0, 0.09, c - a, 0.12); }
  { const w = L.w - 2 * f, c = rows[2] - rows[1] - f, l = Math.hypot(w, c); for (const z of [-0.045, 0.045]) b.box('dark', 0, (rows[1] + rows[2]) / 2, z, l, 0.12, 0.035, [0, 0, s * Math.atan2(c, w)]); }
  // полосы у стыка, скоба, заплата, окошко с решёткой
  b.box('hazard', -s * (L.w / 2 - f / 2), 0.95, 0, f + 0.01, 1.5, 0.175); for (const z of [-1, 1]) b.box('steel', -s * (L.w / 2 - 0.42), 1.15, z * 0.12, 0.05, 0.6, 0.04).box('steel', -s * (L.w / 2 - 0.42), 0.88, z * 0.08, 0.05, 0.05, 0.1).box('steel', -s * (L.w / 2 - 0.42), 1.42, z * 0.08, 0.05, 0.05, 0.1);
  if (s > 0) b.box('rust', 0.5, 0.75, -0.07, 0.75, 0.6, 0.02, [0, 0, 0.05]); else b.box('rust', -0.7, 4.2, -0.07, 0.6, 0.8, 0.02, [0, 0, -0.06]);
  b.box('dark', 0, 4.35, 0, 0.9, 0.42, 0.15).box('glass', 0, 4.35, 0, 0.74, 0.27, 0.16); for (const x of [-0.19, 0, 0.19]) b.box('dark', x, 4.35, 0, 0.03, 0.3, 0.19);
  // подвесы и ролики
  for (const x of [-1.25, 1.25]) { b.box('steel', x, L.h + 0.13, -0.07, 0.16, 0.42, 0.03).cyl('dark', x, L.h + 0.27, -0.03, 0.12, 0.05, [H, 0, 0]).cyl('steel', x, L.h + 0.27, -0.09, 0.035, 0.05, [H, 0, 0]); }
}
/** Рельс над проёмом на кронштейнах, нижняя направляющая, упоры — стоят на месте */
function makeRail(b: Build) {
  const L = HANGAR_LEAF, D = HANGAR_DOOR, w = 2 * (L.w + L.open) + 0.3, z = D.z - L.off;
  b.box('steel', D.x, L.h + 0.13, z, w, 0.1, 0.05).box('dark', D.x, L.h + 0.42, z - 0.04, w + 0.1, 0.05, 0.34).box('dark', D.x, 0.075, z, w, 0.03, 0.26);
  for (let i = 0; i <= 8; i++) { const x = D.x - w / 2 + 0.15 + i * (w - 0.3) / 8; b.box('dark', x, L.h + 0.3, D.z - 0.36, 0.09, 0.32, 0.4); }
  for (const s of [-1, 1]) b.box('hazard', D.x + s * (w / 2 - 0.03), L.h + 0.2, z, 0.12, 0.3, 0.2).box('dark', D.x + s * (w / 2 - 0.03), 0.17, z, 0.12, 0.3, 0.26);
}
const leafL = (b: Build) => makeLeaf(b, -1), leafR = (b: Build) => makeLeaf(b, 1);
/** Ворота ангара: заперты, пока Орден не принял; потом разъезжаются и стоят открытыми — ровно там, где их коробки (fortDoorBoxes) */
function HangarGate() {
  const a = useRef<THREE.Group>(null!), c = useRef<THREE.Group>(null!), k = useRef(-1), was = useRef<boolean | null>(null), L = HANGAR_LEAF, D = HANGAR_DOOR;
  useFrame((_, dt) => {
    const d = Math.hypot(net.me.x - D.x, net.me.z - D.z); if (d > 200 && k.current >= 0) return;
    const open = !!net.quest.flags.order_in; if (k.current < 0) k.current = open ? 1 : 0;
    if (was.current !== null && was.current !== open && d < 40) sfx(open ? 'open' : 'close', d, 0, 1, 0.9); was.current = open;
    k.current = THREE.MathUtils.clamp(k.current + (open ? dt : -dt) / 2.6, 0, 1); const o = L.w / 2 + THREE.MathUtils.smootherstep(k.current, 0, 1) * L.open; a.current.position.x = -o; c.current.position.x = o;
  });
  return <><Static make={makeRail} /><group position={[D.x, 0, D.z - L.off]}><group ref={a} position-x={-L.w / 2}><Static make={leafL} /></group><group ref={c} position-x={L.w / 2}><Static make={leafR} /></group></group></>;
}
const DOORS = FORT_HUTS.filter(h => h.id !== 'f_hangar').map(h => ({ id: h.id, x: h.door === 'e' ? h.x + h.w / 2 : h.x, z: h.door === 'n' ? h.z - h.d / 2 : h.door === 's' ? h.z + h.d / 2 : h.z, X: h.door !== 'e', w: h.dw, h: h.id === 'f_hq' ? 3.4 : 2.6 }));
const PROPS = FORT_PROPS;
export function Fort() {
  const g = useRef<THREE.Group>(null!), inner = useRef<THREE.Group>(null!), y = useMemo(() => terrainAt(COURIER.x, COURIER.z), []), HQ = FORT.hq, bk = FORT.barracks;
  useFrame(() => { const d = Math.hypot(net.me.x - FORT.x, net.me.z - FORT.z); g.current.visible = d < 690; inner.current.visible = d < 110; });
  return <>
    <group ref={g}>
      <Static make={makeWalls} /><Static make={makeCitadel} /><Static make={makeHangar} /><Static make={makeYards} />
      <Sign text="АРСЕНАЛ-9" sub="вход по пропускам" pos={[G.x + G.w / 2 + 0.45, 7, gate.z]} rot={H} w={7.4} color={GOLD} bg={INK} />
      <Sign text="ЦИТАДЕЛЬ" pos={[HQ.x + HQ.w / 2 + 2.3, 4.6, HQ.z]} rot={H} w={4.4} color={GOLD} bg={INK} /><Sign text="АНГАР БРОНИ" sub="только для послушников" pos={[FORT.hangar.x, 6.7, HANGAR_DOOR.z - 0.6]} rot={Math.PI} w={6} color={GOLD} bg={INK} />
      <Sign text="КАЗАРМА" pos={[bk.x, 3.6, bk.z - bk.d / 2 - 0.6]} rot={Math.PI} w={3} color={GOLD} bg={INK} /><Sign text="СКЛАД" sub="ячейки · патроны" pos={[509, 3.8, 621.1]} w={3} color={GOLD} bg={INK} /><Sign text="СТОЛОВАЯ" pos={[483.6, 3.6, 615.5]} rot={H} w={2.8} color={GOLD} bg={INK} /><Sign text="ЛАЗАРЕТ" pos={[492, 3.6, 621.1]} w={2.6} color={GOLD} bg={INK} />
      {[-8.4, 8.4].map(k => <Banner key={k} pos={[G.x + G.w / 2 + 0.5, 3, gate.z + k]} rot={H} h={3} />)}<Banner pos={[505.8, 10.2, 642]} h={2.6} />{[-9.2, 9.2].map(k => <Banner key={k} pos={[HQ.x + HQ.w / 2 + 0.5, 4.4, HQ.z + k]} rot={H} h={4.4} />)}
      {DOORS.map(d => <Doors key={d.id} {...d} />)}<HangarGate />
    </group>
    <group ref={inner}>
      {[-5.6, 5.6].map(k => <Banner key={k} pos={[HQ.x - HQ.w / 2 + 0.5, 6.2, HQ.z + k]} rot={H} h={2.6} />)}{[460, 478].flatMap(x => [-1, 1].map(s => <Banner key={`${x}${s}`} pos={[x, 2.6, HQ.z + s * 12.7]} rot={s > 0 ? Math.PI : 0} h={2.2} />))}
      {[-1.9, 0, 1.9].map((k, i) => <Screen key={k} pos={[HQ.x - HQ.w / 2 + 0.77, 1.9, HQ.z + k]} rot={[0, H, 0]} w={1.5} h={1.1} kind={i} />)}{[0, 1, 2, 3].map(i => <Screen key={i} pos={[473.15 + i * 1.7, 1.85, HQ.z - HQ.d / 2 + 1.13]} w={0.56} h={0.44} kind={i % 3} />)}
      {FORT_STANDS.map(([x, z], i) => <Stencil key={i} text={`СТЕНД ${i + 1}`} pos={[x, 0.14, z - 1.45]} rot={[-H, 0, Math.PI]} w={1.5} h={0.36} />)}
      <Poster pos={[510, 1.9, 672.24]} kind={1} /><Poster pos={[516.6, 1.9, 672.24]} kind={3} />
      {PROPS.map(([n, l]) => <Inst key={n} name={n} list={l} />)}
    </group>
    <group position={[COURIER.x, y, COURIER.z]}><Static make={makeCourier} /></group>
  </>;
}
