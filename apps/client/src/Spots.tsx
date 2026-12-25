// Малые места пустоши: ферма, автокинотеатр, карьер, турбаза, автобаза, метеостанция, состав, погост, заправка, аэродром.
// Где что стоит и обо что упираешься — packages/shared/src/legends/spots.ts; стены и крыши домиков рисует Places.tsx
import { useMemo, useRef, type ReactNode } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { biplane } from './planeModel';
import { floorAt, HUTS, DEPO_BUSES, GRAVES, PLANES, ROADSIDE, SPOTS, STELA, TRAIN, levelAt, noise2, terrainAt, type Spot, SPOT_PROPS } from '@db/shared';
import { Build, Static, type Mat } from './Vault';
import { Inst, Sign } from './Surface';
import { on, type Local } from './Points';
import { pbr } from './pbr';
import { PAL } from './style/palette';
import { hash } from './fortBuild';
import { spotHouse } from './TownLife';

const H = Math.PI / 2;
type P4 = [number, number, number, number, number?];

/** Колёсный трактор колхоза: длинный капот с решёткой, кабина на четырёх стойках, большие задние колёса с ёлочкой грунтозацепов
 *  под крыльями, навеска сзади. Правого переднего колеса нет — мост стоит на кирпичах, колесо лежит рядом (#066) */
function tractor(b: Build) {
  const t = on(b, 786, 176, 0);
  t.box('dark', 0, 0.78, 0.2, 0.55, 0.34, 3.6);                                                   // рама
  t.box('red', 0, 1.3, 1.0, 0.86, 0.72, 1.7).box('red', 0, 1.69, 1.0, 0.7, 0.08, 1.62).box('cream', 0.44, 1.38, 1.0, 0.02, 0.1, 1.6).box('cream', -0.44, 1.38, 1.0, 0.02, 0.1, 1.6);   // капот с полосой
  for (const z of [0.45, 0.75, 1.05, 1.35]) for (const x of [-0.44, 0.44]) t.box('dark', x, 1.15, z, 0.02, 0.3, 0.06);       // жалюзи на боках капота
  t.box('dark', 0, 1.28, 1.86, 0.74, 0.66, 0.05); for (let i = 0; i < 6; i++) t.box('steel', 0, 1.02 + i * 0.1, 1.9, 0.7, 0.03, 0.03);   // решётка радиатора
  t.box('black', 0, 0.62, 2.05, 0.9, 0.28, 0.3);                                                  // балласт спереди
  for (const x of [-0.36, 0.36]) t.cyl('steel', x, 1.72, 1.75, 0.09, 0.12, [H, 0, 0]).cyl('glass', x, 1.72, 1.82, 0.075, 0.02, [H, 0, 0]);   // фары
  t.cyl('black', 0.24, 2.15, 1.45, 0.05, 0.9).box('black', 0.24, 2.62, 1.45, 0.12, 0.02, 0.12, [0.4, 0, 0]);                  // выхлопная труба с колпачком
  t.cyl('steel', -0.24, 1.95, 1.2, 0.07, 0.5);   // воздухозаборник
  // передний мост: левое колесо на месте, справа — кирпичи
  t.cyl('steel', 0, 0.48, 1.45, 0.05, 1.5, [0, 0, H]);
  wheel(t, -0.78, 1.45, 0.46, 0.24, 10);
  for (let i = 0; i < 3; i++) t.box(i % 2 ? 'roofR' : 'concrete', 0.78, 0.08 + i * 0.13, 1.45, 0.25, 0.12, 0.5, [0, i * 0.3, 0]);
  // задние колёса под крыльями
  for (const x of [-0.98, 0.98]) {
    wheel(t, x, -0.9, 0.8, 0.44, 16);
    for (let k = 0; k <= 6; k++) { const a = Math.PI * (0.1 + 0.8 * k / 6); t.box('red', x, 0.8 + Math.sin(a) * 0.93, -0.9 + Math.cos(a) * 0.93, 0.52, 0.04, 0.44, [H - a, 0, 0]); }
  }
  // кабина: пол, щиток, четыре стойки, крыша, стёкла спереди и сзади (одно выбито)
  const c = -0.85;
  t.box('dark', 0, 1.5, c, 1.3, 0.08, 1.4).box('red', 0, 1.72, c + 0.66, 1.3, 0.4, 0.06);
  for (const [x, z] of [[-0.62, c + 0.68], [0.62, c + 0.68], [-0.62, c - 0.68], [0.62, c - 0.68]]) t.box('dark', x, 2.12, z, 0.08, 1.2, 0.08);
  t.box('red', 0, 2.76, c, 1.46, 0.08, 1.56).box('dark', 0, 2.71, c, 1.34, 0.04, 1.44);
  t.box('glass', 0, 2.25, c + 0.68, 1.16, 0.85, 0.02).box('dark', 0, 2.25, c + 0.68, 0.04, 0.85, 0.03);
  t.box('glass', 0.3, 2.3, c - 0.68, 0.56, 0.6, 0.02);
  t.box('leather', 0, 1.78, c - 0.25, 0.5, 0.12, 0.45).box('leather', 0, 2.05, c - 0.5, 0.5, 0.45, 0.08).cyl('dark', 0, 1.62, c - 0.25, 0.04, 0.2);   // сиденье
  t.cyl('dark', 0, 1.95, c + 0.42, 0.025, 0.5, [-0.6, 0, 0]).ring('black', 0, 2.17, c + 0.28, 0.19, 0.022, [-0.95, 0, 0]);      // руль
  t.box('steel', 0.6, 1.25, c + 0.3, 0.25, 0.04, 0.3).box('steel', 0.6, 0.95, c + 0.3, 0.25, 0.04, 0.3);                       // подножки
  t.cyl('steel', -0.62, 1.15, c + 0.25, 0.2, 0.6, [H, 0, 0]);                                                                 // бак
  // навеска сзади: две тяги и центральная
  for (const x of [-0.35, 0.35]) t.box('steel', x, 0.7, -2.05, 0.06, 0.06, 0.8, [0.25, 0, 0]); t.box('steel', 0, 1.15, -1.95, 0.06, 0.06, 0.6, [-0.3, 0, 0]);
  // снятое колесо лежит у кирпичей
  const w = on(b, 788.3, 178.2, 0.4); w.cyl('black', 0, 0.12, 0, 0.46, 0.24, undefined, 0.46, 20).cyl('red', 0, 0.13, 0, 0.26, 0.26, undefined, 0.26, 14);
}
/** Колесо с грунтозацепами «ёлочкой»: шина, обод в цвет трактора, ступица */
function wheel(t: ReturnType<typeof on>, x: number, z: number, r: number, w: number, lugs: number) {
  t.cyl('black', x, r, z, r * 0.94, w, [0, 0, H], r * 0.94, 24).cyl('red', x + Math.sign(x) * 0.02, r, z, r * 0.55, w + 0.02, [0, 0, H], r * 0.55, 18).cyl('steel', x + Math.sign(x) * 0.05, r, z, r * 0.16, w + 0.06, [0, 0, H]);
  for (let i = 0; i < lugs * 2; i++) { const a = (i / (lugs * 2)) * Math.PI * 2, side = i % 2 ? 1 : -1; t.box('black', x + side * w * 0.22, r + Math.sin(a) * r * 0.97, z + Math.cos(a) * r * 0.97, w * 0.46, 0.06, 0.07, [H - a, 0, side * 0.4]); }
}
/** Водонапорная башня-«бочка» на ферме: бетонный стакан, стальной ствол, бак с конусной крышей, обход и лестница */
function waterTower(b: Build, x: number, z: number) {
  b.cyl('concrete', x, 0.3, z, 1.1, 0.6, undefined, 1.2, 20).cyl('rust', x, 6, z, 0.5, 11, undefined, 0.5, 16);
  for (let y = 1.5; y < 11; y += 1.8) b.torus('steel', x, y, z, 0.52, 0.04, [H, 0, 0]);
  b.cyl('rust', x, 12.7, z, 1.6, 2.6, undefined, 1.6, 24).cyl('dark', x, 11.35, z, 1.65, 0.12, undefined, 1.65, 24).cyl('steel', x, 14.4, z, 1.75, 0.8, undefined, 0.1, 24);
  b.torus('steel', x, 11.5, z, 1.9, 0.03, [H, 0, 0]).torus('steel', x, 12.2, z, 1.9, 0.03, [H, 0, 0]);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.box('steel', x + Math.cos(a) * 1.9, 11.85, z + Math.sin(a) * 1.9, 0.04, 0.7, 0.04); b.box('steel', x + Math.cos(a) * 1.75, 11.38, z + Math.sin(a) * 1.75, 0.3, 0.04, 0.1, [0, -a, 0]); }
  for (const k of [-0.22, 0.22]) b.box('rust', x + 0.62, 6, z + k, 0.05, 11, 0.05); for (let y = 0.6; y < 11.2; y += 0.4) b.box('rust', x + 0.62, y, z, 0.04, 0.04, 0.44);
  b.pipe('rust', x - 0.5, z, x - 4, z + 0.5, 0.35, 0.09); b.box('wood', x - 4.3, 0.35, z + 0.5, 1.4, 0.5, 0.7);   // перелив в корыто
}
/** Колодец-«журавль»: сруб, стойка с вилкой, длинное коромысло с грузом и ведро на шесте */
function crane(b: Build, x: number, z: number) {
  for (let i = 0; i < 4; i++) { const y = 0.12 + i * 0.22; b.box('wood', x, y, z - 0.55, 1.3, 0.2, 0.16).box('wood', x, y, z + 0.55, 1.3, 0.2, 0.16).box('wood', x - 0.57, y + 0.11, z, 0.16, 0.2, 1.3).box('wood', x + 0.57, y + 0.11, z, 0.16, 0.2, 1.3); }
  b.box('dark', x, 0.9, z, 0.9, 0.02, 0.9);
  b.box('wood', x - 2.2, 1.7, z, 0.2, 3.4, 0.2).box('wood', x - 2.2, 3.35, z + 0.1, 0.08, 0.3, 0.06).box('wood', x - 2.2, 3.35, z - 0.1, 0.08, 0.3, 0.06);
  b.box('wood', x - 1.6, 3.6, z, 6.2, 0.12, 0.12, [0, 0, -0.42]).box('concrete', x - 4.2, 2.55, z, 0.5, 0.4, 0.4, [0, 0, -0.42]);
  b.box('wood', x - 0.02, 2.6, z, 0.05, 3.3, 0.05).cyl('rust', x, 1.05, z, 0.16, 0.3, undefined, 0.13, 12);
}
/** Доска почёта у конторы: выгоревшие портреты передовиков в рамках под жестяным козырьком */
function honorBoard(b: Build, x: number, z: number) {
  const o = on(b, x, z, -H);
  for (const k of [-1.5, 1.5]) o.box('steel', k, 1.2, 0, 0.1, 2.4, 0.1);
  o.box('cream', 0, 1.55, 0, 3.2, 1.5, 0.08).box('red', 0, 2.45, 0, 3.3, 0.36, 0.1).box('steel', 0, 2.72, 0.12, 3.5, 0.04, 0.4, [-0.2, 0, 0]);
  for (let i = 0; i < 6; i++) { const px = -1.1 + (i % 3) * 1.1, py = 1.85 - Math.floor(i / 3) * 0.66; o.box('wood', px, py, 0.05, 0.62, 0.54, 0.02); o.box(i === 4 ? 'dark' : 'white', px, py + 0.05, 0.065, 0.44, 0.38, 0.01); o.box('dark', px, py - 0.2, 0.065, 0.42, 0.04, 0.01); }
}
/** Выцветшие портреты передовиков на доске почёта: пять уцелевших снимков, шестая рамка пустая */
function Portraits() {
  const maps = useMemo(() => [0, 1, 2, 3, 5].map(i => {
    const c = document.createElement('canvas'); c.width = 132; c.height = 114; const g = c.getContext('2d')!, ink = PAL.sandDark, woman = i % 2 === 1; g.fillStyle = PAL.cream; g.fillRect(0, 0, 132, 114);
    const v = g.createRadialGradient(66, 50, 20, 66, 57, 80); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(60,40,20,.55)'); g.fillStyle = ink; g.beginPath(); g.ellipse(66, 118, 44, 34, 0, 0, 7); g.fill(); g.fillStyle = PAL.sand; g.fillRect(58, 72, 16, 18); g.beginPath(); g.ellipse(66, 56, 18, 23, 0, 0, 7); g.fill();
    g.fillStyle = PAL.woodDark; g.beginPath(); if (woman) { g.arc(66, 46, 24, Math.PI, 0); g.lineTo(88, 72); g.lineTo(82, 50); g.lineTo(50, 50); g.lineTo(44, 72); } else if (i === 2) { g.arc(66, 42, 21, Math.PI, 0); g.lineTo(96, 45); g.lineTo(45, 45); } else { g.arc(66, 46, 20, Math.PI, 0); g.lineTo(80, 40); g.lineTo(48, 44); } g.fill();
    g.fillRect(57, 54, 5, 3); g.fillRect(70, 54, 5, 3); g.fillRect(60, 68, 12, 2); if (i === 0 || i === 2) g.fillRect(58, 64, 16, 3); g.fillStyle = v; g.fillRect(0, 0, 132, 114); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { i, t };
  }), []);
  return <group position={[816.4, floorAt(816.4, 166), 166]} rotation-y={-H}>{maps.map(({ i, t }) => <mesh key={i} position={[-1.1 + (i % 3) * 1.1, 1.9 - Math.floor(i / 3) * 0.66, 0.073]}><planeGeometry args={[0.44, 0.38]} /><meshStandardMaterial map={t} roughness={0.9} /></mesh>)}</group>;
}
/** Коровник изнутри: желоб вдоль прохода, лампы на проводах, сено с вилами, бидоны у сепаратора, тачка, кости в дальнем стойле, плакат надоев */
function barnInside(b: Build) {
  b.box('dark', 800, 0.015, 153.6, 15, 0.02, 0.5).box('concrete', 800, 0.04, 153.2, 15, 0.06, 0.12);   // навозный желоб и бортик
  for (const x of [794, 800, 806]) b.box('dark', x, 3.95, 154, 0.02, 0.5, 0.02).cyl('steel', x, 3.62, 154, 0.08, 0.16, undefined, 0.3, 14).sphere('lamp', x, 3.52, 154, 0.07);   // лампы под потолком
  for (const [x, z, r] of [[794.6, 156.9, 1.3], [793.4, 155.7, 0.9]] as const) b.cyl('hay', x, r * 0.35, z, r * 0.5, r * 0.7, undefined, r, 12);   // ворох сена
  b.box('wood', 796.3, 1.0, 158.0, 0.04, 2.0, 0.04, [0.18, 0, 0]).box('steel', 796.3, 2.0, 158.2, 0.3, 0.04, 0.12, [0.18, 0, 0]).box('wood', 796.8, 1.0, 158.0, 0.04, 2.0, 0.04, [0.15, 0, 0.1]);   // вилы у стены
  const t = on(b, 805.6, 156.8, 0); t.box('wood', 0, 0.8, 0, 1.6, 0.06, 0.8); for (const [x, z] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]]) t.box('wood', x, 0.4, z, 0.06, 0.8, 0.06);   // стол с сепаратором
  t.cyl('steel', -0.3, 1.0, 0, 0.16, 0.34, undefined, 0.12, 14).cyl('steel', -0.3, 1.25, 0, 0.26, 0.14, undefined, 0.16, 16).cyl('dark', -0.05, 1.12, 0, 0.02, 0.3, [0, 0, H]).box('cream', 0.45, 0.84, 0.1, 0.3, 0.02, 0.4);
  for (let i = 0; i < 4; i++) { const x = 803 + i * 0.5, tip = i === 3; b.cyl('steel', x, tip ? 0.2 : 0.35, 157.7, 0.17, 0.7, tip ? [H, 0, 0.3] : undefined, 0.2, 14).cyl('steel', x, tip ? 0.2 : 0.75, tip ? 158.1 : 157.7, 0.1, 0.12, tip ? [H, 0, 0.3] : undefined, 0.12, 12); }   // бидоны, один на боку
  const w = on(b, 797.6, 155.8, 0.5); w.box('steel', 0, 0.45, 0, 0.6, 0.3, 0.9, [-0.1, 0, 0]).cyl('black', 0, 0.2, 0.55, 0.2, 0.08, [0, 0, H]).box('wood', -0.22, 0.45, -0.7, 0.04, 0.04, 0.8, [0.2, 0, 0]).box('wood', 0.22, 0.45, -0.7, 0.04, 0.04, 0.8, [0.2, 0, 0]);   // тачка
  b.box('cream', 803.6, 0.12, 151.6, 0.22, 0.2, 0.5).box('cream', 803.6, 0.1, 152.05, 0.3, 0.14, 0.24);   // череп в дальнем стойле
  for (let k = 0; k < 6; k++) b.box('cream', 804.1 + k * 0.17, 0.12, 151.3, 0.04, 0.06, 0.7, [0, 0, (k % 2 ? 0.4 : -0.3)]);   // рёбра
  const pz = 158.33; b.box('cream', 794.6, 2.3, pz, 1.2, 0.9, 0.02).box('red', 794.6, 2.65, pz - 0.01, 1.1, 0.16, 0.02); for (const [dx, hh] of [[-0.25, 0.4], [0.05, 0.24], [0.35, 0.56]]) b.box('dark', 794.6 + dx, 1.95 + hh / 2, pz - 0.01, 0.05, hh, 0.02);   // плакат с надоями у входа
}
function farm(b: Build) {
  for (const [x, z, h] of [[784, 152, 9], [784, 158.4, 8]]) {   // силосные башни с лестницей и обручами
    b.cyl('steel', x, h / 2, z, 2.2, h, undefined, 2.2, 26).cyl('rust', x, h + 0.7, z, 2.35, 1.4, undefined, 0.3, 26); for (let y = 0.8; y < h; y += 1.4) b.torus('rust', x, y, z, 2.22, 0.05, [H, 0, 0]);
    for (const k of [-0.22, 0.22]) b.box('rust', x + 2.4, h / 2, z + k, 0.05, h, 0.05); for (let y = 0.4; y < h; y += 0.4) b.box('rust', x + 2.4, y, z, 0.04, 0.04, 0.44);
  }
  b.pipe('rust', 784, 154.2, 784, 156.2, 6.6, 0.16);
  tractor(b);
  // коровник: ряд окошек под крышей с обеих сторон, рамы и подтёки
  for (const [z, f] of [[158.56, 1], [149.44, -1]] as const) for (const x of [793, 795.6, 804.4, 807]) {
    b.box('dark', x, 3.0, z, 1.1, 0.62, 0.04).box('wood', x, 3.33, z + f * 0.03, 1.3, 0.08, 0.06).box('wood', x, 2.67, z + f * 0.05, 1.3, 0.1, 0.12).box('wood', x, 3.0, z + f * 0.025, 0.06, 0.62, 0.05).box('rust', x + 0.3, 2.2, z + f * 0.01, 0.12, 0.9, 0.02);
  }
  waterTower(b, 776, 170); crane(b, 792, 168); honorBoard(b, 816.4, 166);
  for (let i = 0; i < 5; i++) {   // огород бригадира: грядки с сухой ботвой и пугало
    const z = 154.5 + i * 1.6; b.box('soil', 823, 0.12, z, 8, 0.24, 0.7);
    for (let k = 0; k < 9; k++) b.box('hay', 819.6 + k * 0.85 + (i % 2) * 0.3, 0.42, z + ((k * 7) % 3 - 1) * 0.12, 0.05, 0.4, 0.05, [((k * 3) % 5 - 2) * 0.12, 0, ((k * 5) % 7 - 3) * 0.1]);
  }
  const sc = on(b, 827.6, 162.6, -0.4); sc.box('wood', 0, 0.9, 0, 0.08, 1.8, 0.08).box('wood', 0, 1.45, 0, 1.3, 0.07, 0.07).box('cloth', 0, 1.3, 0, 0.5, 0.6, 0.26).ball('burlap', 0, 1.85, 0, 0.17).cyl('leather', 0, 2.02, 0, 0.22, 0.04, undefined, 0.22, 12).cyl('leather', 0, 2.1, 0, 0.12, 0.14, undefined, 0.13, 12);
  // телега с бортами без одного колеса, оглобли в землю
  const cart = on(b, 777, 183, 0.5); cart.box('wood', 0, 0.75, 0, 1.5, 0.08, 2.6).box('wood', 0.76, 1.0, 0, 0.06, 0.45, 2.6).box('wood', -0.76, 1.0, 0, 0.06, 0.45, 2.6).box('wood', 0, 1.0, -1.3, 1.5, 0.45, 0.06);
  cart.cyl('rust', 0, 0.55, 0.3, 0.04, 1.8, [0, 0, H]).cyl('wood', 0.9, 0.55, 0.3, 0.52, 0.1, [0, 0, H], 0.52, 18).cyl('rust', 0.9, 0.55, 0.3, 0.12, 0.14, [0, 0, H]);
  cart.box('concrete', -0.85, 0.24, 0.3, 0.3, 0.48, 0.4).box('wood', 0.45, 0.4, 2.2, 0.06, 0.06, 1.9, [0.32, 0, 0]).box('wood', -0.45, 0.4, 2.2, 0.06, 0.06, 1.9, [0.32, 0, 0]);
  for (const x of [794.5, 798, 802, 805.5]) { b.box('wood', x, 0.5, 151.4, 0.1, 1, 3); b.box('wood', x + 1.4, 0.35, 150.6, 2, 0.4, 0.6); }   // стойла и кормушки
  barnInside(b);
  for (let i = 0; i < 7; i++) b.cyl('hay', 811 + (i % 3) * 1.7, 0.7 + (i > 5 ? 1.3 : 0), 160 + Math.floor((i % 6) / 3) * 1.8, 0.72, 1.4, [H, 0, 0], 0.72, 18);   // рулоны соломы
  b.box('wood', 799, 0.4, 184, 3, 0.1, 0.8).box('wood', 799, 0.6, 183.6, 3, 0.4, 0.08).box('wood', 799, 0.6, 184.4, 3, 0.4, 0.08).box('cream', 821.6, 0.35, 178, 2, 0.5, 1).box('wood', 818.2, 0.75, 174, 1.4, 0.07, 0.9).box('wood', 818.2, 0.37, 174, 0.2, 0.72, 0.5);
}
const RIPS = [[-5.4, 1.8, 1.25, 1], [4.6, -1.8, 0.95, 0.75]];
/** Полотно с прорехами: по нему же SpotTales.tsx показывает фильм */
export function screenShape() {
  const sh = new THREE.Shape([[-9, -3.7], [9, -3.7], [9, 3.7], [-9, 3.7]].map(([a, c]) => new THREE.Vector2(a, c)));
  for (const [a, y, w, h] of RIPS) sh.holes.push(new THREE.Path(Array.from({ length: 13 }, (_, i) => { const t = -i / 13 * Math.PI * 2, k = 0.72 + hash(i, a) * 0.5; return new THREE.Vector2(a + Math.cos(t) * w * k, y + Math.sin(t) * h * k); })));
  return sh;
}
function kino(b: Build) {
  const [x, z] = [700, 474];
  // полотно с двумя рваными прорехами: сквозь них видно фермы и небо, с верхнего края свисают лоскуты
  { const sh = screenShape();
    for (const [a, y, w, h] of RIPS) {
      for (let i = 0; i < 4; i++) b.box('cream', x + a - w * 0.6 + i * w * 0.4, y + 6 + h * (0.72 - (i % 2) * 0.12), z + 0.44 + (i % 2) * 0.03, 0.2 + hash(i, 5) * 0.14, 0.5 + hash(i, 6) * 0.4, 0.015, [-0.24, 0, (hash(i, 7) - 0.5) * 0.5]); }
    b.add('cream', new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: false }), [x, 6, z + 0.23]); }
  b.box('dark', x, 2.2, z, 18.6, 0.3, 0.5).box('dark', x, 9.85, z, 18.6, 0.3, 0.5); for (const k of [-9.2, 9.2]) b.box('dark', x + k, 6, z, 0.3, 8, 0.5);
  for (const k of [-8, -3, 3, 8]) { b.box('rust', x + k, 5, z - 0.15, 0.3, 10, 0.3); b.box('rust', x + k, 2.6, z - 1.6, 0.2, 6, 0.2, [-0.52, 0, 0]); }
  for (const sz of [484, 493]) for (const sx of [692.5, 700, 708.5]) b.cyl('steel', sx, 0.6, sz, 0.04, 1.2).box('tech', sx, 1.25, sz, 0.3, 0.36, 0.2).box('black', sx, 1.25, sz - 0.105, 0.2, 0.2, 0.01);   // колонки-громкоговорители
  const o = on(b, 700, 507.4); o.box('wood', 0, 0.5, 0, 1.2, 1, 0.8).box('tech', 0, 1.3, 0, 0.6, 0.6, 1).cyl('steel', 0, 1.3, -0.7, 0.1, 0.4, [H, 0, 0]).cyl('black', 0.45, 1.75, 0.1, 0.34, 0.06, [0, 0, H]).cyl('black', 0.45, 1.75, -0.6, 0.34, 0.06, [0, 0, H]);
  for (let i = 0; i < 12; i++) b.sphere(i % 3 ? 'amber' : 'lamp', x - 8.25 + i * 1.5, 10.2, z + 0.1, 0.12);
}
/** Экскаватор: гусеничные тележки, поворотная платформа с моторным отсеком и противовесом, кабина слева, стрела, рукоять и ковш в песке */
function digger(o: Local) {
  for (const x of [-1.5, 1.5]) {
    o.box('dark', x, 0.52, 0, 0.42, 0.5, 4.6);
    for (const y of [0.09, 0.95]) for (let k = -2.2; k <= 2.21; k += 0.4) o.box('rust', x, y, k, 0.72, 0.09, 0.33);   // траки с просветами
    for (const e of [-1, 1]) { o.cyl('dark', x, 0.52, e * 2.3, 0.4, 0.5, [0, 0, H]).cyl('steel', x, 0.52, e * 2.3, 0.16, 0.6, [0, 0, H]); for (const a of [-0.9, 0, 0.9]) o.box('rust', x, 0.52 + Math.sin(a) * 0.46, e * (2.3 + Math.cos(a) * 0.46), 0.72, 0.36, 0.09, [-e * a, 0, 0]); }
    for (let k = -1.5; k <= 1.5; k += 0.75) o.cyl('steel', x, 0.32, k, 0.19, 0.6, [0, 0, H]);
  }
  o.box('dark', 0, 0.72, 0, 2.6, 0.3, 1.8).cyl('steel', 0, 1.0, 0, 0.95, 0.26);
  // платформа и моторный отсек: дверцы, жалюзи, перила, выхлоп
  o.box('digger', 0, 1.24, -0.4, 3.1, 0.24, 4.4).box('digger', 0.1, 2.0, -1.35, 2.9, 1.3, 2.3).box('dark', 0, 1.72, -2.75, 3.1, 1.2, 0.55).box('digger', 0, 2.36, -2.75, 3.1, 0.08, 0.57);
  for (const x of [-1.36, 1.56]) { for (const z of [-2.0, -0.9]) o.box('digger', x, 1.95, z, 0.04, 1.02, 0.96); for (let i = 0; i < 6; i++) o.box('dark', x * 1.02, 1.62 + i * 0.12, -2.0, 0.04, 0.04, 0.7); o.box('steel', x * 1.03, 1.95, -0.52, 0.04, 0.16, 0.05); }
  o.box('dark', 0.1, 2.67, -1.35, 2.7, 0.05, 2.1).cyl('rust', 1.05, 3.1, -1.7, 0.09, 0.9).cyl('dark', 1.05, 3.55, -1.7, 0.11, 0.12, [0.5, 0, 0]);
  for (const x of [-1.15, 0.6]) for (const z of [-2.2, -0.6]) o.cyl('steel', x, 2.95, z, 0.022, 0.55, undefined, 0.022, 6);
  for (const x of [-1.15, 0.6]) o.cyl('steel', x, 3.2, -1.4, 0.022, 1.62, [H, 0, 0], 0.022, 6);
  // кабина: рама, стёкла (переднее выбито), дверь настежь, сиденье и рычаги
  const cx = -0.95, cz = 0.95;
  o.box('digger', cx, 1.65, cz, 1.2, 0.6, 1.5).box('digger', cx, 3.12, cz, 1.3, 0.1, 1.66);
  for (const a of [-0.56, 0.56]) for (const c of [-0.71, 0.71]) o.box('digger', cx + a, 2.5, cz + c, 0.08, 1.2, 0.08);
  o.box('glass', cx + 0.58, 2.5, cz, 0.02, 1.1, 1.34).box('glass', cx, 2.5, cz - 0.72, 1.04, 1.1, 0.02);
  o.box('dark', cx, 2.05, cz - 0.25, 0.5, 0.12, 0.5).box('dark', cx, 2.4, cz - 0.48, 0.5, 0.6, 0.1, [-0.12, 0, 0]); for (const x of [-0.2, 0.2]) o.cyl('steel', cx + x, 2.2, cz + 0.4, 0.018, 0.5, [0.2, 0, 0], 0.018, 6);
  o.box('digger', cx - 0.95, 2.1, cz + 0.62, 0.78, 1.6, 0.05, [0, 0.35, 0]);
  // стрела из двух щёк, рукоять, гидроцилиндры со штоками, ковш с зубьями
  for (const x of [0.4, 0.8]) o.box('digger', x, 4.2, 4, 0.1, 0.62, 5.4, [-0.55, 0, 0]).box('digger', x, 3.9, 7.4, 0.08, 0.46, 4.2, [1.05, 0, 0]);
  o.box('digger', 0.6, 4.48, 3.83, 0.5, 0.06, 5.3, [-0.55, 0, 0]).box('digger', 0.6, 3.92, 4.17, 0.5, 0.06, 5.3, [-0.55, 0, 0]).box('digger', 0.6, 3.9, 7.4, 0.36, 0.34, 4.1, [1.05, 0, 0]);
  for (const x of [0.28, 0.92]) o.cyl('dark', x, 2.75, 2.35, 0.11, 2.2, [H - 0.75, 0, 0], 0.11, 10).cyl('steel', x, 3.75, 3.45, 0.055, 1.6, [H - 0.75, 0, 0], 0.055, 8);
  o.cyl('dark', 0.6, 4.73, 3.9, 0.1, 1.9, [H - 0.55, 0, 0], 0.1, 10).cyl('steel', 0.6, 5.55, 5.24, 0.05, 1.5, [H - 0.55, 0, 0], 0.05, 8).box('digger', 0.6, 5.86, 6.02, 0.24, 0.62, 0.36, [-0.55, 0, 0]).box('digger', 0.6, 4.4, 3.05, 0.24, 0.5, 0.3, [-0.55, 0, 0]);
  for (const [y, z] of [[2.78, 1.7], [5.62, 6.3]]) o.cyl('steel', 0.6, y, z, 0.13, 0.7, [0, 0, H], 0.13, 10);
  o.box('rust', 0.6, 1.2, 7.85, 1.5, 1.25, 0.09, [0.3, 0, 0]).box('rust', 0.6, 0.68, 8.4, 1.5, 0.09, 1.2, [0.3, 0, 0]); for (const x of [-0.12, 1.32]) o.box('rust', x, 1.12, 8.35, 0.08, 1.1, 1.1, [0.3, 0, 0]);
  for (let i = 0; i < 5; i++) o.box('steel', 0.02 + i * 0.29, 0.44, 9.05, 0.1, 0.09, 0.34, [0.45, 0, 0]);
}
function karier(b: Build) {
  digger(on(b, 1392, 706, 0.15));
  const c = on(b, 1401, 725.5, 0.3); c.box('rust', 0, 1.4, 0, 0.8, 0.1, 9, [-0.3, 0, 0]).box('black', 0, 1.47, 0, 0.6, 0.02, 8.8, [-0.3, 0, 0]); for (const z of [-3, 0, 3]) c.box('rust', -0.4, 0.7 + z * 0.14, z, 0.1, 1.5, 0.1).box('rust', 0.4, 0.7 + z * 0.14, z, 0.1, 1.5, 0.1);   // транспортёр
}
/** Отвалы карьера: осыпь под углом естественного откоса, с промоинами и языками внизу. [x, z, радиус, высота] — внутри своих коробок (spots.ts) */
const SPOILS: [number, number, number, number][] = [[1406, 716, 4.9, 4.4], [1402, 732, 4.3, 3.4], [1397, 720, 2.6, 0.45]];
const SPOIL_STONES: P4[] = [[1401.4, 713, 0.6, 0.5], [1410.2, 719.6, 2.1, 0.6], [1398.2, 730, 1.2, 0.5], [1405.4, 735.6, 3.4, 0.55]];
function spoilGeo([cx, cz, R, H0]: [number, number, number, number], seed: number) {
  const NR = 22, NA = 56, pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
    const a = i / NA * Math.PI * 2, t = j / NR, edge = R * (0.93 + 0.05 * Math.sin(a * 3 + seed) + 0.02 * Math.sin(a * 7 + seed * 2)), r = t * edge, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    const rill = (noise2(a * 3.2 + seed * 9, t * 1.6) + noise2(a * 8.5 + seed * 5, t * 2.4 + 4) * 0.6 - 0.8) * 0.16 * Math.sin(t * Math.PI) * Math.min(1, (Math.PI * 2 - a) * 2, a * 2);   // промоины и осыпи; у шва круга сходят на нет
    const lump = (Math.sin(x * 1.9 + z * 0.7) + Math.sin(z * 2.6 - x)) * 0.035 * (1 - t);
    const cone = 1 - Math.pow(t, 0.92), y = H0 * Math.min(0.9 + lump, cone * 1.02 + rill + lump);
    pos.push(x, terrainAt(x, z) - 0.12 + Math.max(0, y), z); if (i < NA && j < NR) { const k = j * (NA + 1) + i; idx.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => i % 3 ? [] : [pos[i] / 3, pos[i + 2] / 3]), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Песок отвала светлее и желтее земли: набор сам красноватый, тянем его к песку палитры */
const SPOIL_TINT = PAL.lampSoft;
function Spoils() {
  const mat = pbr('gravelly_sand', 2.4, { proj: true, color: SPOIL_TINT, soft: 0.35 }), list = useMemo(() => SPOILS.map((s, i) => spoilGeo(s, i * 2.3 + 1)), []);
  return <>{list.map((g, i) => <mesh key={i} geometry={g} material={mat} castShadow receiveShadow />)}<Inst name="namaqualand_boulder_02" list={SPOIL_STONES as never} /></>;
}
function lager(b: Build) {
  b.box('teal', 440, 0.03, 922.5, 7, 0.04, 5).box('cream', 440, 0.7, 920, 7.2, 0.06, 0.7).box('cream', 440, 0.7, 925, 7.2, 0.06, 0.7).box('cream', 436.4, 0.7, 922.5, 0.7, 0.06, 5.4).box('cream', 443.6, 0.7, 922.5, 0.7, 0.06, 5.4);
  for (const [z, d] of [[920, 0.5], [925, 0.5]]) b.box('tile', 440, 0.35, z, 7, 0.7, d); for (const x of [436.4, 443.6]) b.box('tile', x, 0.35, 922.5, 0.5, 0.7, 5);
  for (const k of [-0.25, 0.25]) b.box('steel', 443.2, 1, 922.5 + k, 0.05, 1.3, 0.05); b.cyl('steel', 448, 3.5, 918, 0.07, 7).sphere('gold', 448, 7.05, 918, 0.13);   // флаг поднимают игроки: SpotTales.tsx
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
  for (const [x, z, r] of [[643, 904, 1.4], [628, 914, 1.8], [634, 902, 0.9]]) b.stain(x, 0.03, z, r);   // масляные пятна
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
  b.box('wood', 470, 6.2, 764, 1.5, 1.6, 1.5).cyl('rust', 470, 7.9, 764, 1.2, 1.8, [0, Math.PI / 4, 0], 0.05, 4).sphere('gold', 470, 9, 764, 0.22);   // маковка часовни
  b.box('wood', 470, 0.9, 761.4, 1.6, 0.1, 0.7).box('wood', 470, 0.45, 761.4, 1.4, 0.9, 0.5); for (const x of [469.6, 470, 470.4]) b.cyl('cream', x, 1.04, 761.4, 0.03, 0.2).sphere('amber', x, 1.17, 761.4, 0.025); for (const x of [468.4, 471.6]) b.box('wood', x, 0.42, 765, 0.5, 0.08, 3);
}
function azs(b: Build) {
  b.box('orange', 1150, 4.6, 412, 15, 0.5, 8).box('cream', 1150, 4.6, 416.03, 15, 0.22, 0.03).box('slab', 1150, 0.06, 412, 6, 0.12, 1.4); for (const x of [1144, 1156]) b.box('cream', x, 2.2, 412, 0.4, 4.4, 0.4);
  for (const x of [1148, 1152]) { const o = on(b, x, 412); o.box('orange', 0, 0.85, 0, 0.8, 1.5, 0.5).box('cream', 0, 1.72, 0, 0.84, 0.28, 0.54).box('black', 0, 1.25, 0.26, 0.56, 0.4, 0.02).cyl('black', 0.46, 0.9, 0, 0.03, 1.1).box('steel', 0.46, 1.4, 0.06, 0.07, 0.26, 0.2); }
  b.box('steel', 1164, 4, 426, 0.25, 8, 0.25).box('orange', 1164, 7, 426, 3, 2, 0.3); b.box('tech', 1150, 0.55, 426.6, 3, 1.1, 0.7).box('cream', 1150, 1.13, 426.6, 3.1, 0.06, 0.8).box('steel', 1149.2, 1.3, 426.6, 0.5, 0.3, 0.4);
  for (const y of [0.5, 1, 1.5]) b.box('steel', 1147, y, 429.9, 2, 0.04, 0.4); for (let i = 0; i < 8; i++) b.cyl((['red', 'orange', 'teal'] as Mat[])[i % 3], 1146.2 + (i % 4) * 0.5, 0.62 + (i > 3 ? 0.5 : 0), 429.9, 0.07, 0.2);
}
function aero(b: Build) {
  b.dusty = true; PLANES.forEach((p, i) => biplane(b, p.x, terrainAt(p.x, p.z), p.z, p.yaw, i)); b.dusty = false;   // носом к югу, один без крыла, другой без обшивки
  b.box('slab', 1222, 0.02, 178, 5, 0.03, 46); for (let z = 158; z < 200; z += 6) b.box('cream', 1222, 0.04, z, 0.3, 0.01, 3);   // полоса
  const o = on(b, 1216, 190); for (const [x, z] of [[-2.3, -2.3], [2.3, -2.3], [-2.3, 2.3], [2.3, 2.3]]) o.box('wood', x, 5.2, z, 0.2, 4.4, 0.2); o.box('wood', 0, 6.4, 0, 5.6, 0.2, 5.6).box('cream', 0, 7, 0, 4.6, 1, 4.6).box('black', 0, 7.9, 0, 4.4, 0.9, 4.4).box('rust', 0, 8.5, 0, 5.4, 0.2, 5.4);   // застеклённая вышка
  b.cyl('steel', 1210, 3, 182, 0.05, 6).cyl('orange', 1210.8, 5.8, 182, 0.28, 1.6, [0, 0, H], 0.14);   // ветроуказатель
}
/** Большая крыша над цехом, коровником и ангаром: скаты или свод вдоль длинной стороны, свес 0,5 м, закрытые торцы.
 *  Плоский лист под ней (Roofs в Places.tsx) остаётся потолком. rise — подъём конька */
function bigRoof(b: Build, id: string, m: Mat, end: Mat, rise: number, round = false) {
  const h = HUTS.find(q => q.id === id)!, along = h.w >= h.d, L = (along ? h.w : h.d) + 1, S = (along ? h.d : h.w) / 2 + 0.5, y0 = h.h + 0.13, n = round ? 10 : 2, o = on(b, h.x, h.z, along ? 0 : H);
  const at = (i: number): [number, number] => { const u = -1 + 2 * i / n; return [u * S, y0 + rise * (round ? Math.sqrt(Math.max(0, 1 - u * u)) : 1 - Math.abs(u))]; };
  for (let i = 0; i < n; i++) { const [z0, a] = at(i), [z1, c] = at(i + 1), len = Math.hypot(z1 - z0, c - a); o.box(m, 0, (a + c) / 2, (z0 + z1) / 2, L, 0.1, len + 0.06, [-Math.atan2(c - a, z1 - z0), 0, 0]); }
  const sh = new THREE.Shape(); sh.moveTo(-S + 0.3, 0); for (let i = 0; i <= n; i++) { const [z, y] = at(i); sh.lineTo(Math.max(-S + 0.3, Math.min(S - 0.3, z)), Math.max(0, y - y0 - 0.05)); } sh.lineTo(S - 0.3, 0);
  for (const s of [-1, 1]) b.add(end, new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false }), along ? [h.x + s * (h.w / 2 - 0.02) - 0.06, y0, h.z] : [h.x, y0, h.z + s * (h.d / 2 - 0.02) - 0.06], along ? [0, H, 0] : [0, 0, 0]);
  const cy = y0 + rise + 0.06; if (!round) o.box('rust', 0, cy, 0, L + 0.05, 0.08, 0.5);   // конёк
  for (const k of [-0.25, 0.25]) o.cyl('steel', k * L, cy + 0.15, 0, 0.32, 0.5, undefined, 0.32, 14).cyl('rust', k * L, cy + 0.5, 0, 0.46, 0.2, undefined, 0.06, 14);   // вытяжки
}
/** Окна-ленты цеха и ангара: стекло в раме высоко на стене; x, z — середина на наружной грани, f — куда смотрит */
function strip(b: Build, x: number, y: number, z: number, w: number, yaw: number) {
  const o = on(b, x, z, yaw); o.box('dark', 0, y, 0.02, w, 0.9, 0.04); for (const s of [-1, 1]) o.box('rust', 0, y + s * 0.48, 0.05, w + 0.16, 0.09, 0.12); for (let i = 0, n = Math.round(w / 0.9); i <= n; i++) o.box('rust', -w / 2 + i * w / n, y, 0.045, 0.06, 0.9, 0.08);
}
/** Постройки мест: дома — общим набором, большие — своими крышами */
const HOMES: Record<string, string[]> = { s_ferma: ['s_farmhouse'], s_kino: ['s_booth'], s_lager: ['s_cabin1', 's_cabin2', 's_cabin3', 's_club'], s_depo: ['s_dispatch'], s_meteo: ['s_weather'], s_pogost: ['s_chapel'], s_azs: ['s_kassa'] };
function buildings(b: Build, id: string) {
  b.dusty = true; for (const h of HOMES[id] ?? []) spotHouse(b, h); b.dusty = false;
  if (id === 's_ferma') bigRoof(b, 's_barn', 'roofB', 'wood', 2.2);
  if (id === 's_depo') { bigRoof(b, 's_garage', 'rib', 'rust', 1.9); for (const x of [624, 630, 636]) strip(b, x, 3.6, 886.34, 3.6, Math.PI); for (const s of [-1, 1]) strip(b, 630 + s * 9.16, 3.6, 892, 6, s * H); }
  if (id === 's_aero') { bigRoof(b, 's_hangar', 'rib', 'rust', 3, true); for (const s of [-1, 1]) for (const x of [1239, 1249]) strip(b, x, 4.4, 162 + s * 6.66, 5, s > 0 ? 0 : Math.PI); }
}
/** Западная дорога: автобус заглох на обочине, люди ночевали под навесом у борта; дальше — пустой пост сборщиков «Колеса» */
function roadside(b: Build) {
  const { bus: B, toll: T } = ROADSIDE; bus(b, B.x, B.z, 'teal');
  const o = on(b, B.x, B.z);
  o.box('burlap', 0.4, 2.35, 2.6, 4.4, 0.03, 2.8, [0.2, 0, 0]); for (const x of [-1.7, 2.5]) o.cyl('wood', x, 1.02, 3.9, 0.04, 2.05);
  for (const [x, m, r] of [[-0.8, 'green', 0.08], [0.5, 'burlap', -0.12], [1.8, 'navy', 0.05]] as [number, Mat, number][]) o.box(m, x, 0.06, 2.6, 0.75, 0.1, 1.9, [0, r, 0]).box('cloth', x, 0.15, 1.85, 0.5, 0.1, 0.3, [0, r, 0]);
  const f = on(b, B.x + 0.6, B.z + 6.4); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; f.ball('concrete', Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5, 0.13); } for (const a of [0.3, 1.5, 2.6]) f.box('black', 0, 0.09, 0, 0.75, 0.09, 0.09, [0, a, 0.08]);
  f.cyl('steel', 0.95, 0.11, 0.3, 0.12, 0.2).cyl('rust', -0.9, 0.07, 0.5, 0.05, 0.12).cyl('rust', -1.1, 0.05, 0.3, 0.05, 0.12, [H, 0, 0.6]);
  on(b, 470, 329.6).box('wood', 0, 0.3, 0, 1.2, 0.6, 0.8).box('cream', -0.2, 0.62, 0, 0.3, 0.02, 0.22, [0, 0.3, 0]).cyl('green', 0.3, 0.73, 0.1, 0.04, 0.24);
  o.cyl('black', -5.6, 0.16, 1.2, 0.5, 0.3, undefined, 0.5, 18).box('steel', 5.1, 0.9, 0, 0.05, 0.9, 1.9, [0, 0, -0.9]);   // снятое колесо и откинутый капот
  const t = on(b, T.x, T.z);
  for (const z of [-2.4, 2.4]) for (let i = 0; i < 4; i++) t.cyl('black', 1.1 + (i % 2) * 0.05, 0.15 + i * 0.3, z, 0.46, 0.28, undefined, 0.46, 18);
  t.box('rust', 2.3, 1.15, 0, 0.08, 2.3, 3.6).box('shutter', 1.1, 2.42, 0, 3, 0.06, 4, [0, 0, 0.05]); for (const z of [-1.8, 1.8]) t.cyl('wood', -0.2, 1.17, z, 0.05, 2.34);
  t.box('wood', 0.3, 0.78, 0.6, 0.8, 0.06, 1.5); for (const x of [0, 0.6]) for (const z of [0, 1.2]) t.box('wood', x, 0.38, z, 0.07, 0.75, 0.07);
  t.cyl('rust', 0.3, 0.88, 0.3, 0.1, 0.14).box('cream', 0.25, 0.82, 0.9, 0.3, 0.02, 0.4, [0, 0.2, 0]).cyl('green', 0.5, 0.93, 1.1, 0.04, 0.24);
  t.box('steel', -2.1, 0.6, -2.6, 0.2, 1.2, 0.2); for (let i = 0; i < 6; i++) t.cyl(i % 2 ? 'cream' : 'red', -2.1 - i * 0.26, 1.1 + i * 0.62, -2.6, 0.045, 0.68, [0, 0, 0.4]);   // поднятый шлагбаум
}
/** Стела у шоссе: два бетонных пилона, щит между ними, полоса эмали и стальная звезда-атом наверху. Лицом на восток — к порогу 67 */
function stela(b: Build) {
  const o = on(b, STELA.x, STELA.z);
  o.box('concrete', 0, 0.15, 0, 1.5, 0.9, 6.2).box('concrete', 0, 0.7, 0, 1.1, 0.25, 5.6);
  for (const s of [-1, 1]) {
    const h = s < 0 ? 9.8 : 8.2; o.box('concrete', 0, h / 2, s * 2.35, 0.7, h, 0.75).box('tealOut', 0, h - 1.1, s * 2.35, 0.74, 0.5, 0.79).box('concrete', 0, h + 0.05, s * 2.35, 0.86, 0.14, 0.9);
    for (const y of [2.4, 4.1, 5.8]) o.cyl('rust', 0, y, s * 1.95, 0.05, 0.3, [H, 0, 0], 0.05, 8);
  }
  for (const y of [3.6, 6.9]) o.box('steel', 0, y, 0, 0.14, 0.14, 4);
  o.box('rust', 0, 5.25, 0, 0.08, 3.1, 3.9).box('tealOut', 0.02, 5.25, 0, 0.12, 2.9, 3.7);
  // знак наверху: шар на трёх кольцах, одно погнуто
  o.cyl('steel', 0, 10.3, -2.35, 0.05, 1.1, undefined, 0.05, 8).ball('steel', 0, 11, -2.35, 0.24); for (const [a, c] of [[0, 0], [1.05, 0.2], [-1.05, 0.5]]) o.ring('steel', 0, 11, -2.35, 0.75, 0.035, [a, H + c, 0]);
  // отколотый угол и обломки у подножия
  o.box('concrete', 0.95, 0.1, 2.7, 0.5, 0.3, 0.4, [0.3, 0.7, 0.2]).box('concrete', 1.2, 0.08, 1.9, 0.3, 0.2, 0.26, [0, 0.3, 0.5]).cyl('black', -0.95, 0.14, -1.6, 0.34, 0.2, [0.12, 0, 0], 0.34, 18);
}
const MAKE: Record<string, (b: Build) => void> = { s_ferma: farm, s_kino: kino, s_karier: karier, s_lager: lager, s_depo: depo, s_meteo: meteo, s_poezd: train, s_pogost: pogost, s_azs: azs, s_aero: aero };
for (const [id, f] of Object.entries(MAKE)) MAKE[id] = b => { f(b); buildings(b, id); };

/** Готовые предметы россыпью: [модель, [x, z, поворот, масштаб, высота][]] */
const PROPS = SPOT_PROPS;
/** Вывески: текст, место, поворот, ширина, подпись */
const SIGNS: Record<string, [string, [number, number, number], number, number, string?][]> = {
  s_ferma: [['КОЛХОЗ «ЗАРЯ»', [800, 3.6, 158.76], 0, 4.6], ['ДОСКА ПОЧЁТА', [816.3, 2.45, 166], -H, 2.6]], s_kino: [['АВТОКИНО «ЗВЁЗДОЧКА»', [700, 11.1, 474.2], 0, 8], ],
  s_lager: [['КЛУБ', [428, 3.2, 930.24], Math.PI, 2.2, 'турбаза «Берёзка»']], s_depo: [['АВТОБАЗА № 5', [630, 4.6, 897.76], 0, 5]], s_meteo: [['МЕТЕОСТАНЦИЯ', [1370, 2.9, 895.8], 0, 3, '«Ветер»']],
  s_azs: [['АТОМ-ОЙЛ № 4', [1164, 7, 426.17], 0, 2.8], ['АТОМ-ОЙЛ № 4', [1164, 7, 425.83], Math.PI, 2.8], ['КАССА', [1150, 2.9, 425.22], Math.PI, 2.2]], s_aero: [['ДОСААФ', [1234.72, 5.4, 162], -H, 5]],
};
const FAR = 190;   // дальше место тонет в дымке — не рисуем
export function Near({ s, children }: { s: { x: number; z: number }; children: ReactNode }) {
  const g = useRef<THREE.Group>(null!), { camera } = useThree();
  useFrame(() => { g.current.visible = levelAt(camera.position.x) === 4 && Math.hypot(camera.position.x - s.x, camera.position.z - s.z) < FAR; });
  return <group ref={g}>{children}</group>;
}
const STELA_SPOT = { id: 'stela', name: '', sub: '', ...STELA, r: 0 };
const ROADS = [{ id: 'roadside', name: '', sub: '', x: (ROADSIDE.bus.x + ROADSIDE.toll.x) / 2, z: (ROADSIDE.bus.z + ROADSIDE.toll.z) / 2, r: 0 }];
export function Spots() {
  const list = useMemo(() => SPOTS, []);
  return <>{list.map(s => <Near key={s.id} s={s}><Static make={MAKE[s.id]} />{PROPS[s.id].map(([n, l]) => l.length ? <Inst key={n} name={n} list={l as never} /> : null)}
    {(SIGNS[s.id] ?? []).map(([text, at, ry, w, sub], i) => <Sign key={i} text={text} pos={at} rot={ry} w={w} sub={sub} />)}{s.id === 's_karier' && <Spoils />}{s.id === 's_ferma' && <Portraits />}</Near>)}
    <Near s={STELA_SPOT}><Static make={stela} />{[1, -1].map(k => <Sign key={k} text="ШОССЕ № 7" sub="счастливого пути" pos={[STELA.x + k * 0.1, floorAt(STELA.x, STELA.z) + 5.6, STELA.z]} rot={k * H} w={3.5} color={PAL.cream} bg={PAL.navy} />)}</Near>
    {ROADS.map(s => <Near key={s.id} s={s}><Static make={roadside} /></Near>)}</>;
}
