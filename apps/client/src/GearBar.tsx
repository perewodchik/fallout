// Бар «Шестерёнка» на Горе Мусора: стойка, полки с бутылками, столы и музыкальный автомат.
// Места и столкновения — packages/shared/src/places.ts (GEAR_TABLES и строки «стойка бара»); стены и пол строит TownLife
import { GEAR_TABLES } from '@db/shared';
import { PAL } from './style/palette';
import { Static, type Build, type Mat } from './Vault';

const GLASS: Mat[] = ['leaf', 'bronze', 'copper', 'teal', 'red', 'cream'];
function bottle(b: Build, x: number, y: number, z: number, k: number) {
  const m = GLASS[k % GLASS.length], h = 0.2 + (k % 3) * 0.04;
  b.cyl(m, x, y + h / 2, z, 0.04, h, undefined, 0.038, 8).cyl(m, x, y + h + 0.05, z, 0.036, 0.1, undefined, 0.015, 8);
}
export function gearBar(b: Build) {
  // стойка из бортов грузовика: рифлёный лист в раме, доска, труба для ног, шестерня посередине
  b.box('wood', 1337, 1.06, 77.6, 6.1, 0.08, 0.9).box('dark', 1337, 0.08, 77.62, 5.9, 0.16, 0.66).box('shutter', 1337, 0.58, 77.6, 5.8, 0.86, 0.62);
  for (let i = 0; i <= 5; i++) b.box('rust', 1334.1 + i * 1.16, 0.56, 77.27, 0.1, 0.92, 0.06);
  b.box('rust', 1337, 0.97, 77.27, 5.9, 0.08, 0.07).cyl('copper', 1337, 0.2, 77.12, 0.03, 5.7, [0, 0, Math.PI / 2]);
  for (const x of [1334.6, 1337, 1339.4]) b.box('copper', x, 0.2, 77.2, 0.04, 0.04, 0.18);
  b.torus('gold', 1337, 0.56, 77.22, 0.24, 0.05); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.box('gold', 1337 + Math.cos(a) * 0.32, 0.56 + Math.sin(a) * 0.32, 77.22, 0.1, 0.1, 0.07, [0, 0, a]); }
  // на стойке: краны, стаканы, тряпка, миска
  b.box('copper', 1335.4, 1.26, 77.7, 0.5, 0.32, 0.2); for (const x of [1335.25, 1335.4, 1335.55]) b.cyl('gold', x, 1.34, 77.55, 0.018, 0.14, [0.5, 0, 0]).box('red', x, 1.5, 77.62, 0.04, 0.16, 0.04);
  for (const [x, z] of [[1338, 77.5], [1338.2, 77.65], [1338.05, 77.8], [1334.5, 77.4]]) b.cyl('cream', x, 1.16, z, 0.04, 0.12, undefined, 0.045, 8);
  b.cyl('teal', 1339.3, 1.13, 77.6, 0.09, 0.07, undefined, 0.15).box('burlap', 1336.4, 1.11, 77.45, 0.3, 0.02, 0.2, [0, 0.4, 0]);
  // полки: стойки из труб, три доски, бутылки рядами с пропусками
  for (const x of [1334.2, 1336.4, 1338.6]) b.box('rust', x, 1.05, 80.2, 0.07, 2.1, 0.3);
  for (const y of [0.5, 1.02, 1.54]) { b.box('wood', 1336.4, y, 80.14, 4.5, 0.05, 0.34); for (let i = 0; i < 24; i++) { const k = Math.floor(Math.abs(Math.sin(i * 12.9 + y * 78.2)) * 97); if (k % 4) bottle(b, 1334.4 + i * 0.176 + (i > 11 ? 0.1 : 0), y + 0.025, 80.1, k); } }
  b.box('dark', 1336.4, 0.12, 80.16, 4.5, 0.24, 0.36);
  // лампы над стойкой: колпаки из воронок на шнурах
  for (const x of [1335, 1337, 1339]) b.cyl('dark', x, 2.95, 77.6, 0.012, 0.9, undefined, 0.012, 6).cyl('orange', x, 2.45, 77.6, 0.24, 0.2, undefined, 0.05).cyl('amber', x, 2.36, 77.6, 0.08, 0.08);
  // столы: кабельные катушки, на каждом что-то недопитое
  GEAR_TABLES.forEach(([x, z], i) => {
    b.cyl('wood', x, 0.75, z, 0.45, 0.06, undefined, 0.45, 18).cyl('wood', x, 0.39, z, 0.2, 0.68).cyl('wood', x, 0.03, z, 0.4, 0.06, undefined, 0.4, 18);
    bottle(b, x + 0.12, 0.78, z - 0.1, 7 + i * 5); b.cyl('cream', x - 0.14, 0.84, z + 0.08, 0.04, 0.12, undefined, 0.045, 8).cyl('dark', x + 0.05, 0.79, z + 0.2, 0.08, 0.02);
  });
  // музыкальный автомат в углу
  const [jx, jz] = [1332.3, 79.4]; b.box('red', jx, 0.62, jz, 1, 1.2, 0.6).cyl('red', jx, 1.2, jz, 0.5, 0.6, [Math.PI / 2, 0, 0]).box('dark', jx, 0.06, jz, 1.06, 0.12, 0.66);
  b.torus('amber', jx, 1.2, jz - 0.31, 0.42, 0.04, undefined, Math.PI); for (const s of [-1, 1]) b.box('amber', jx + s * 0.42, 0.75, jz - 0.31, 0.07, 0.9, 0.05);
  b.box('black', jx, 1.2, jz - 0.31, 0.6, 0.3, 0.03).box('gold', jx, 0.5, jz - 0.31, 0.62, 0.5, 0.03); for (let i = 0; i < 6; i++) b.box('cream', jx - 0.2 + i * 0.08, 0.92, jz - 0.33, 0.05, 0.05, 0.03);
}
export const GearBar = () => <>
  <Static make={gearBar} />
  <pointLight position={[1337, 2.2, 77]} color={PAL.lampBar} intensity={11} distance={10} decay={1.5} />
  <pointLight position={[1334, 2.4, 74.4]} color={PAL.lampWarm} intensity={6} distance={8} decay={1.5} />
</>;
