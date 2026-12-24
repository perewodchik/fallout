// Убежище 189 «Чёт-Нечет» (уровень 7, x 1760–1910): вид. Столкновения, помещения, точки E и жители — packages/shared/src/vaults/v189.ts.
// Ярус 1 (север, z < −30): ломбард с лестницей с улицы, касса и рамка «банкомётов», холл с рулеткой ключей, бар «Последняя ставка», номера.
// Ярус 2 (z −30…30): тамбур метро, Зал Жребия с Автоматом Судьбы и амфитеатром, крылья мастей, мастерская, хранилище, архив, кухня, ипподром.
// Ярус 3 (юг, z > 30): прорубленный ход, наполовину залитый бетоном реактор, кабинет куратора за бетонной пробкой.
// Палитра: изумрудный низ стен, винный ковролин, латунь, зелёное сукно. Детализированные модели: Автомат Судьбы, банкомёты, однорукие, тараканы и «Техник».
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ES, NPCS, V189, V189_BOXES, V189_PLUG_BOX, BANKERS189, ROOMS189_1, ROOMS189_2, HOTEL_CZ, ceil189, levelAt, setV189Doors, type Box, type Room189 } from '@db/shared';
import { net } from './net';
import { Build, M, MP, Static, Stencil, Poster, doorway, tube, wall, wallsIn, type Mat, type Style, type V3 } from './Vault';
import { SNpc } from './Surface';
import { on } from './Points';
import { useVaultsState } from './VaultsExtra';
import { VaultSign } from './VaultSign';
import { HelperBot, type HelperLook } from './Figures';
import { PAL } from './style/palette';

const noRay = () => {};
const H = Math.PI / 2;
const FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const S189: Style = { h: 4.4, low: 'emerald', up: 'cream', rib: 2.4, dado: 1.2, door: 2.6 };
const CONC: Style = { h: 5, low: 'concrete', up: 'concrete', rib: 3, dado: 0.4, door: 3 };
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Полы и потолки: [x0, x1, z0, z1, материал пола] (потолок — по ceil189) */
type Rect = [number, number, number, number, Mat];
const room = (r: Room189, m: Mat): Rect => [r.x0, r.x1, r.side === 'n' ? r.z : r.cz + 2, r.side === 'n' ? r.cz - 2 : r.z, m];
const floorOf = (id: string): Mat => id === 'shop' || id === 'vault' ? 'floorTech' : id === 'kitchen' ? 'kafel' : id === 'races' ? 'concrete' : id.startsWith('p') ? 'wine' : 'wood';
const RECTS: Rect[] = [
  // ярус 1
  [1762, 1770, -52, -44, 'wood'], [1770, 1782, -52, -44, 'tile'], [1782, 1808, -58, -38, 'wine'], [1784.4, 1789.6, -59.75, -58, 'concrete'], [1808, 1824, -56, -40, 'wood'],
  [1824, 1850, HOTEL_CZ - 2, HOTEL_CZ + 2, 'wine'], ...ROOMS189_1.map(r => room(r, 'wine')),
  // ярус 2
  [1762, 1772, -5, 5, 'concrete'], [1772, 1804, -16, 16, 'checker'], [1804, 1884, -2, 2, 'tile'], ...ROOMS189_2.map(r => room(r, floorOf(r.id))),
  // ярус 3
  [1814, 1876, 35, 39, 'concrete'], [1840, 1876, 39, 58, 'floorTech'], [1876, 1888, 44, 54, 'concrete'],
];
/** Проёмы: x, z, ширина, вдоль чего стена */
const DOORS: [number, number, number, 'x' | 'z'][] = [
  [1770, -48, 3.2, 'z'], [1782, -48, 3, 'z'], [1787, -58, 4.6, 'x'], [1808, -48, 3, 'z'], [1824, -48, 2, 'z'],
  ...ROOMS189_1.map(r => [r.door, r.side === 'n' ? r.cz - 2 : r.cz + 2, r.wide ?? 1.8, 'x'] as [number, number, number, 'x']),
  [1772, 0, 3, 'z'], [1804, 0, 3, 'z'],
  ...ROOMS189_2.map(r => [r.door, r.side === 'n' ? -2 : 2, r.wide ?? 1.8, 'x'] as [number, number, number, 'x']),
  [1858, 39, 4, 'x'], [1876, 49, 2.4, 'z'],
];
/** Плафоны под потолком; свет — lights.tsx LEVELS[7.x] */
const TUBES: [number, number][] = [[1766, -48], [1776, -48], [1795, -45], [1795, -51], [1816, -48], [1837, -48], ...ROOMS189_1.map(r => [r.door, (r.z + r.cz) / 2] as [number, number]),
  [1767, 0], [1780, -8], [1796, -8], [1780, 8], [1796, 8], ...[1814, 1834, 1854, 1874].map(x => [x, 0] as [number, number]), ...ROOMS189_2.map(r => [r.door, (r.z + Math.sign(r.z) * 2) / 2] as [number, number]),
  [1830, 37], [1850, 37], [1850, 46], [1866, 46], [1882, 49]];

const ceilOver = (b: Box) => { const X = b.w >= b.d, o = 0.7; return Math.max(ceil189(b.x + (X ? 0 : o), b.z + (X ? o : 0)), ceil189(b.x - (X ? 0 : o), b.z - (X ? o : 0))); };

function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, top = (m: Mat) => b.box(m, x, h - 0.03, z, w + 0.06, 0.06, d + 0.06);
  switch (f.kind) {
    case 'desk': {
      if (x > 1804 && x < 1818 && z > 5 && z < 7) {   // столы столовой: скатерть, миски, табуреты — а не игорное сукно
        for (const sx of [-1, 1]) b.box('wood', x + sx * (w / 2 - 0.14), (h - 0.06) / 2, z, 0.1, h - 0.06, d - 0.2);
        b.box('wood', x, h - 0.03, z, w, 0.06, d); b.box('lime', x, h + 0.006, z, w * 0.62, 0.012, d + 0.01);
        for (const sx of [-1, 1]) { b.cyl('steel', x + sx * 0.36, h + 0.035, z + 0.2, 0.09, 0.05, undefined, 0.13, 14); b.cyl('bronze', x + sx * 0.12, h + 0.06, z - 0.22, 0.04, 0.09, undefined, 0.045, 10); }
        for (const [sx, sz] of [[-0.35, 0.75], [0.35, 0.78], [-0.3, -0.76], [0.38, -0.74]]) { b.cyl('wood', x + sx, 0.44, z + sz, 0.17, 0.05, undefined, 0.17, 14); for (const a of [0, 2.1, 4.2]) b.cyl('wood', x + sx + Math.sin(a) * 0.1, 0.21, z + sz + Math.cos(a) * 0.1, 0.02, 0.42, undefined, 0.02, 6); }
        break;
      }
      if (z === -46.9) {   // игорный стол в холле: сукно с разметкой, карты, стопки фишек и четыре табурета
        b.cyl('wood', x, 0.36, z, 0.2, 0.72, undefined, 0.14, 12); b.cyl('dark', x, 0.03, z, 0.5, 0.06, undefined, 0.44, 16); b.box('wood', x, h - 0.05, z, w, 0.1, d); b.box('felt', x, h + 0.008, z, w - 0.16, 0.02, d - 0.16); b.box('gold', x, h - 0.05, z, w + 0.03, 0.03, d + 0.03);
        b.box('gold', x, h + 0.024, z, 0.02, 0.012, d - 0.4);
        for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box('white', x + s * 0.34 + (i - 1.5) * 0.02, h + 0.026 + i * 0.004, z + (i - 1.5) * 0.075, 0.13, 0.004, 0.09, [0, (i - 1.5) * 0.16, 0]); (['red', 'gold', 'black'] as Mat[]).forEach((m, i) => b.cyl(m, x + s * 0.42, h + 0.03 + (i + 1) * 0.012, z + 0.42 + i * 0.1, 0.035, (i + 1) * 0.026, undefined, 0.035, 12)); }
        for (const s of [-1, 1]) for (const dz of [0, 0.62 * s]) { b.cyl('wood', x + s * 1.3, 0.24, z + dz, 0.04, 0.42); b.cyl('dark', x + s * 1.3, 0.02, z + dz, 0.18, 0.04, undefined, 0.16, 14); b.cyl('wine', x + s * 1.3, 0.47, z + dz, 0.2, 0.07, undefined, 0.2, 16); }
        break;
      }
      b.box('dark', x, 0.04, z, w - 0.14, 0.08, d - 0.14);
      if (w >= 2.4 && d <= 1.2) {
        // длинные стойки (бар, касса, ресепшн, раздача): цоколь, фасад с латунными пилястрами, суконная столешница
        b.box('wood', x, 0.08 + (h - 0.14) / 2, z, w - 0.08, h - 0.14, d - 0.08);
        const n = Math.max(2, Math.round(w / 1.1));
        for (let i = 0; i <= n; i++) b.box('gold', x - w / 2 + 0.08 + i * (w - 0.16) / n, h / 2, z + d / 2 - 0.02, 0.05, h - 0.14, 0.05);
        b.box('gold', x, 0.18, z + d / 2 + 0.03, w - 0.1, 0.035, 0.035);
      } else {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('wood', x + sx * (w / 2 - 0.09), (h - 0.08) / 2, z + sz * (d / 2 - 0.09), 0.08, h - 0.08, 0.08);
        b.box('emerald', x, h - 0.18, z, w - 0.18, 0.2, d - 0.18);
      }
      top('felt');
      b.box('gold', x, h - 0.075, z, w + 0.08, 0.032, d + 0.08);
      break;
    }
    case 'locker': {
      if (z === -55.5) {   // задняя стена бара: открытые полки с бутылками (раньше бутылки стояли внутри глухого шкафа)
        b.box('wood', x, h / 2, z - d / 2 + 0.03, w, h, 0.06); for (const s of [-1, -0.33, 0.33, 1]) b.box('wood', x + s * (w / 2 - 0.04), h / 2, z, 0.08, h, d); b.box('gold', x, h + 0.02, z, w + 0.06, 0.05, d + 0.04); b.box('emerald', x, 0.36, z + 0.02, w - 0.02, 0.72, d - 0.02);
        for (const [r, y] of [0.76, 1.26, 1.76].entries()) {
          b.box('wood', x, y, z, w - 0.04, 0.05, d - 0.02); b.box('lamp', x, y + 0.44, z - d / 2 + 0.09, w - 0.3, 0.02, 0.02);
          for (let i = 0; i < 30; i++) { const bx = x - w / 2 + 0.25 + i * (w - 0.5) / 29, k = (i * 7 + r * 5) % 11, m = (['green', 'bronze', 'amber', 'glass', 'wine'] as Mat[])[k % 5], bh = 0.2 + (k % 3) * 0.035; if (k > 8) continue; b.cyl(m, bx, y + 0.025 + bh / 2, z + 0.06 + (k % 2) * 0.05, 0.042, bh, undefined, 0.042, 9); b.cyl(m, bx, y + 0.065 + bh, z + 0.06 + (k % 2) * 0.05, 0.016, 0.09, undefined, 0.014, 7); }
        }
        break;
      }
      b.box('dark', x, 0.05, z, w - 0.04, 0.1, d - 0.04);
      b.box('emerald', x, 0.1 + (h - 0.18) / 2, z, w, h - 0.18, d);
      b.box('gold', x, h - 0.04, z, w + 0.04, 0.08, d + 0.04);
      const X = w >= d, L = X ? w : d, n = Math.max(1, Math.round(L / 0.7));
      for (let i = 0; i < n; i++) {
        const a = -0.5 + (i + 0.5) / n, cx = x + (X ? a * w : 0), cz = z + (X ? 0 : a * d);
        if (i > 0) { const s = -0.5 + i / n; b.box('dark', x + (X ? s * w : 0), h / 2, z + (X ? 0 : s * d), X ? 0.03 : w + 0.02, h - 0.2, X ? d + 0.02 : 0.03); }
        for (const side of [-1, 1]) {
          if (X) b.box('gold', cx + 0.14, h * 0.52, cz + side * (d / 2 + 0.014), 0.025, 0.18, 0.025);
          else b.box('gold', cx + side * (w / 2 + 0.014), h * 0.52, cz + 0.14, 0.025, 0.18, 0.025);
        }
      }
      break;
    }
    case 'safe': {
      const fz = z < 0 ? d / 2 : -d / 2, sg = z < 0 ? 1 : -1, R = Math.min(0.45, h * 0.22);
      b.box('dark', x, 0.06, z, w + 0.04, 0.12, d + 0.04);
      b.box('rib', x, h / 2 + 0.02, z, w, h - 0.08, d);
      b.box('dark', x, h / 2 + 0.02, z + fz + sg * 0.016, w - 0.14, h - 0.22, 0.032);
      b.torus('gold', x, h * 0.56, z + fz + sg * 0.06, R, 0.028, [0, 0, 0]);
      for (let k = 0; k < 4; k++) b.box('gold', x, h * 0.56, z + fz + sg * 0.06, 0.025, R * 1.9, 0.02, [0, 0, k * Math.PI / 4]);
      b.cyl('steel', x, h * 0.56, z + fz + sg * 0.04, 0.07, 0.06, [H, 0, 0], 0.07, 10);
      break;
    }
    case 'terminal': {
      b.box('dark', x, 0.05, z, w, 0.1, d);
      b.box('emerald', x, h * 0.34, z, w - 0.04, h * 0.58, d - 0.04);
      b.box('tech', x, h * 0.8, z, w * 0.84, h * 0.4, d * 0.78);
      b.box('black', x, h * 0.82, z + d * 0.4, w * 0.68, h * 0.26, 0.025);
      b.box('lampG', x, h * 0.84, z + d * 0.415, w * 0.52, 0.025, 0.01);
      b.box('gold', x, h * 0.62, z, w * 0.9, 0.04, d * 0.86);
      break;
    }
    case 'console': {
      b.box('dark', x, 0.05, z, w, 0.1, d);
      b.box('tech', x, h * 0.48, z, w - 0.04, h * 0.86, d - 0.04);
      b.box('dark', x, h + 0.02, z, w - 0.08, 0.06, d - 0.08, [0.18, 0, 0]);
      for (let i = 0; i < 6; i++) b.box(i % 3 ? 'white' : 'amber', x - w / 2 + 0.2 + i * (w - 0.4) / 5, h + 0.06, z, 0.06, 0.04, 0.06);
      break;
    }
    case 'bench2': {
      b.box('wine', x, h, z, w, 0.09, d);
      b.box('wine', x, h + 0.28, z + d / 2 - 0.05, w, 0.34, 0.08, [-0.14, 0, 0]);
      b.box('gold', x, h + 0.46, z + d / 2 - 0.07, w + 0.02, 0.035, 0.06);
      for (const k of [-0.45, 0, 0.45]) b.box('rib', x + k * w, h / 2, z, 0.08, h, d - 0.08);
      break;
    }
    case 'board':
      if (z === V189.automat[1] - 4.7) { b.box('felt', x, 4, z, w, 6.4, d); b.box('gold', x, 7.24, z, w + 0.1, 0.08, d + 0.04); b.box('gold', x, 4.6, z, w + 0.1, 0.06, d + 0.04); b.box('gold', x, 0.82, z, w + 0.1, 0.06, d + 0.06); break; }   // щит жребия выше Автомата: табло видно поверх корпуса
      b.box('felt', x, h / 2 + 0.4, z, w, h - 0.8, d); b.box('gold', x, h + 0.02, z, w + 0.1, 0.08, d + 0.04); b.box('gold', x, 0.82, z, w + 0.1, 0.06, d + 0.06); break;
    case 'pillar': b.box('emerald', x, 3.25, z, w, 6.5, d); b.box('dark', x, 0.2, z, w + 0.14, 0.4, d + 0.14); b.box('gold', x, 1.06, z, w + 0.1, 0.1, d + 0.1); b.box('gold', x, 6.3, z, w + 0.3, 0.3, d + 0.3); break;
    case 'bed': {
      const tiers = h > 1 ? [0.36, 1.28] : [0.36], poor = x > 1840 && x < 1856 && z > -30, frame: Mat = poor ? 'steel' : 'gold';   // у Треф — железные койки под серым одеялом
      for (const ty of tiers) {
        b.box('wood', x, ty, z, w, 0.08, d);
        b.box('cream', x, ty + 0.09, z, w - 0.08, 0.12, d - 0.1);
        b.box(poor ? 'concrete' : 'wine', x, ty + 0.14, z + 0.16, w - 0.04, 0.07, d * 0.65);
        b.box('white', x, ty + 0.18, z - d / 2 + 0.3, w - 0.24, 0.1, 0.34);
      }
      const postH = h > 1 ? 1.82 : 0.85;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(frame, x + sx * (w / 2 - 0.04), postH / 2, z + sz * (d / 2 - 0.04), 0.028, postH, undefined, 0.028, 8);
      break;
    }
    case 'crate': b.box('crateBox', x, h / 2, z, w, h, d); b.box('wood', x, h - 0.04, z, w + 0.04, 0.08, d + 0.04); b.box('gold', x, h / 2, z, w + 0.02, 0.06, d + 0.02); break;
    case 'frame': {
      if (w > 0.5) {   // лоток для оружия: столик под сукном, бортик, сданный револьвер и бирки
        for (const a of [-1, 1]) for (const c of [-1, 1]) b.cyl('gold', x + a * (w / 2 - 0.05), h / 2, z + c * (d / 2 - 0.05), 0.022, h);
        b.box('wood', x, h - 0.03, z, w, 0.06, d); b.box('emerald', x, h + 0.006, z, w - 0.08, 0.012, d - 0.08);
        for (const c of [-1, 1]) { b.box('wood', x, h + 0.04, z + c * (d / 2 - 0.02), w, 0.08, 0.04); b.box('wood', x + c * (w / 2 - 0.02), h + 0.04, z, 0.04, 0.08, d - 0.08); }
        b.box('steel', x - 0.02, h + 0.03, z - 0.08, 0.05, 0.035, 0.26, [0, 0.5, 0]); b.box('wood', x - 0.12, h + 0.03, z + 0.02, 0.13, 0.03, 0.05, [0, 0.3, 0]); b.box('cream', x + 0.12, h + 0.015, z + 0.1, 0.08, 0.004, 0.05, [0, 0.4, 0]);
        break;
      }
      const faceZ = z < -48 ? 1 : -1;   // стойка рамки: сами банкомёты стоят рядом (Bankers)
      b.box('dark', x, 0.06, z, 0.35, 0.12, 0.3); b.box('emerald', x, 1.26, z, 0.26, 2.3, 0.14); b.box('gold', x, 1.26, z + faceZ * 0.075, 0.08, 2.2, 0.02);
      for (const ry of [0.5, 1.1, 1.7]) b.box('lampG', x, ry, z + faceZ * 0.09, 0.03, 0.2, 0.01);
      // перекладина рамки досмотра над проходом (рисуется один раз от северной стойки)
      if (faceZ > 0) {
        b.box('emerald', x, 2.52, -48, 0.28, 0.22, 3.25);
        b.box('gold', x, 2.66, -48, 0.34, 0.06, 3.35);
        for (const lz of [-49, -48, -47]) b.sphere('lampG', x - 0.15, 2.52, lz, 0.045);
      }
      break;
    }
    case 'slot': {
      // Однорукий бандит 1950-х: тумба, фигурный корпус ар-деко, 3 барабана в окошке, лоток монет, рычаг
      b.box('dark', x, 0.05, z, w, 0.1, d);
      b.box('emerald', x, 0.4, z, w - 0.08, 0.6, d - 0.08);
      b.box('gold', x, 0.72, z, w + 0.02, 0.05, d + 0.02);
      // верхний корпус автомата
      b.box('wine', x, 1.14, z - 0.02, w - 0.04, 0.8, d - 0.06);
      b.box('gold', x, 1.58, z - 0.02, w + 0.04, 0.1, d + 0.02);
      b.cyl('gold', x, 1.68, z - 0.02, w * 0.34, 0.12, [H, 0, 0], w * 0.34, 12);
      b.sphere('amber', x, 1.76, z - 0.02, 0.06);
      // утопленное окно с тремя барабанами
      const fz = z + d / 2;
      b.box('black', x, 1.2, fz - 0.02, w * 0.72, 0.34, 0.06);
      for (const rx of [-0.19, 0, 0.19]) {
        b.cyl('cream', x + rx, 1.2, fz - 0.01, 0.12, 0.14, [0, 0, H], 0.12, 12);
        b.cyl(rx === 0 ? 'red' : 'gold', x + rx, 1.2, fz - 0.006, 0.123, 0.045, [0, 0, H], 0.123, 12);
      }
      b.box('gold', x, 1.44, fz - 0.01, w * 0.76, 0.09, 0.03);
      // монетоприёмник и хромированный лоток выигрыша
      b.box('steel', x, 0.86, fz + 0.04, w * 0.64, 0.12, 0.16);
      b.box('black', x, 0.9, fz + 0.06, w * 0.56, 0.06, 0.1);
      // боковой рычаг с набалдашником
      b.cyl('gold', x + w / 2 + 0.03, 1.05, z, 0.06, 0.08, [0, 0, H], 0.06, 8);
      b.cyl('steel', x + w / 2 + 0.08, 1.28, z + 0.06, 0.024, 0.5, [-0.22, 0, -0.15], 0.024, 8);
      b.sphere('red', x + w / 2 + 0.12, 1.54, z + 0.11, 0.075);
      break;
    }
    case 'rail': b.box('gold', x, h - 0.03, z, w, 0.06, d); for (let i = 0, n = Math.max(2, Math.round(Math.max(w, d) / 1.2)); i <= n; i++) { const a = -0.5 + i / n, X = w >= d; b.box('rib', x + (X ? a * w : 0), h / 2, z + (X ? 0 : a * d), 0.05, h, 0.05); } break;
    case 'concrete': {
      b.box('concrete', x, h * 0.42, z, w, h * 0.84, d);
      b.box('concrete', x + w * 0.06, h * 0.86, z - d * 0.05, w * 0.78, h * 0.28, d * 0.8, [0.06, 0.14, -0.05]);
      for (let i = 0; i < 6; i++) b.cyl('rust', x - w * 0.34 + i * w * 0.14, h + 0.22, z + (i % 2 ? d * 0.24 : -d * 0.24), 0.022, 0.65, [0.35 * (i % 2 ? 1 : -1), i * 0.6, 0.25], 0.022, 6);
      break;
    }
    case 'reactor': b.cyl('emerald', x, 0.6, z, w / 2, 1.2, undefined, w / 2 + 0.1, 24); b.cyl('rib', x, 3.2, z, w / 2 - 0.6, 4, undefined, w / 2 - 0.6, 24); b.box('concrete', x + w * 0.1, 2.2, z, w * 0.75, 4.4, w * 0.7); break;
    case 'tank': b.box('glass', x, h / 2, z, w, h, d); b.box('cold', x, h * 0.4, z, w * 0.9, h * 0.75, d * 0.95); break;
    case 'automat': break;   // Автомат — анимированный (Automat)
    default: b.box('tech', x, h / 2, z, w, h, d);
  }
}

function make189(b: Build) {
  for (const w of wallsIn(w => w.x >= 1760 && w.x < 1910)) wall(b, w, V189.tier(w.z) === 3 ? CONC : { ...S189, h: ceilOver(w) });
  for (const [x, z, w, axis] of DOORS) doorway(b, x, z, w, axis, V189.tier(z) === 3 ? CONC : { ...S189, h: Math.max(ceil189(x + 0.6, z + 0.6), ceil189(x - 0.6, z - 0.6)) });
  for (const [x0, x1, z0, z1, m] of RECTS) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = ceil189(cx, cz);
    b.box(m, cx, -0.05, cz, x1 - x0 + 0.5, 0.1, z1 - z0 + 0.5, undefined, m === 'wood' ? 1.4 : 1.2); b.box(V189.tier(cz) === 3 ? 'concrete' : 'ceil', cx, h + 0.08, cz, x1 - x0 + 0.5, 0.16, z1 - z0 + 0.5);
  }
  for (const f of V189_BOXES) if (f.kind !== 'wall' && f.kind !== 'bound') furniture(b, f);
  for (const [x, z] of TUBES) tube(b, x, ceil189(x, z) - 0.1, z, 1.4, true, V189.tier(z) === 3 ? 'cold' : 'lamp');
  lining(b); decor(b);
}

/** Масть видно по стенам: у Пик — дубовые панели, светлый штоф и латунь, у Червей — домашняя штукатурка, у Треф — штукатурка, облезлая до кирпича, и голый бетон.
 *  Накладки на три стены комнаты: стены между комнатами общие, их самих не перекрасить */
const SUIT: Record<string, { low: Mat; up: Mat; trim: Mat }> = {
  p1: { low: 'wood', up: 'lime', trim: 'gold' }, p2: { low: 'wood', up: 'lime', trim: 'gold' }, ch: { low: 'wine', up: 'mintOut', trim: 'wood' },
  tr: { low: 'concrete', up: 'creamOut', trim: 'steel' }, tr2: { low: 'concrete', up: 'creamOut', trim: 'steel' },
};
function lining(b: Build) {
  for (const r of ROOMS189_2) {
    const s = SUIT[r.id]; if (!s) continue;
    const x0 = r.x0 + 0.25, x1 = r.x1 - 0.25, dir = Math.sign(r.z), zb = r.z - dir * 0.25, zf = r.cz + dir * 2.25, len = Math.abs(zb - zf), cz = (zb + zf) / 2, cx = (x0 + x1) / 2;
    const put = (m: Mat, y: number, h: number, o: number) => {
      b.box(m, cx, y, zb - dir * o / 2, x1 - x0, h, o);
      b.box(m, x0 + o / 2, y, cz, o, h, len); b.box(m, x1 - o / 2, y, cz, o, h, len);
    };
    put(s.low, 0.68, 0.98, 0.045); put(s.trim, 1.23, 0.1, 0.06); put(s.up, 2.62, 2.66, 0.018);
    if (s.trim === 'gold') {   // филёнки по дубу и карниз
      put('gold', 3.98, 0.06, 0.05); const n = Math.round((x1 - x0) / 1.2); for (let i = 1; i < n; i++) b.box('gold', x0 + i * (x1 - x0) / n, 0.68, zb - dir * 0.05, 0.03, 0.8, 0.02);
      b.cyl('gold', cx, 3.9, cz, 0.025, 0.9); b.torus('gold', cx, 3.45, cz, 0.42, 0.03, [H, 0, 0]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.sphere('lamp', cx + Math.sin(a) * 0.42, 3.53, cz + Math.cos(a) * 0.42, 0.06); b.box('gold', cx + Math.sin(a) * 0.21, 3.45, cz + Math.cos(a) * 0.21, 0.02, 0.02, 0.42, [0, a, 0]); }
    }
  }
}

/** Обжитость: фишки на столах, бутылки в баре, вымпелы мастей, трибуна, тараканья дорожка, арматура и лужи внизу */
function decor(b: Build) {
  const P = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3) => b.box(m, x, y, z, w, h, d, rot);
  // лестница с улицы в ломбарде и лестничная клетка вниз из холла
  // марш вдоль западной стены: сплошные дубовые ступени, накладки, косоур, перила и люк в потолке, куда он приходит (столкновение — 'bound')
  const N0 = 22, z0 = -45.9, run = 0.255, up = 0.198, ang = Math.atan2(up, run), len = Math.hypot(up, run) * N0, zm = z0 - run * N0 / 2, ym = up * N0 / 2;
  for (let i = 0; i < N0; i++) { const y = (i + 1) * up, z = z0 - i * run - run / 2; P('wood', 1762.88, y / 2, z, 1.24, y, run); P('gold', 1762.88, y + 0.008, z + run / 2 - 0.02, 1.2, 0.02, 0.04); }
  P('dark', 1763.54, ym + 0.02, zm, 0.06, 0.3, len + 0.2, [ang, 0, 0]);
  for (let i = 0; i <= 5; i++) { const k = i / 5 * (N0 - 5) + 0.5; P('gold', 1763.56, k * up + 0.55, z0 - k * run, 0.045, 0.95, 0.045); }
  { const l = Math.hypot(up, run) * (N0 - 5), k = (N0 - 5) / 2 + 0.5; P('wood', 1763.56, k * up + 1.05, z0 - k * run, 0.08, 0.07, l + 0.1, [ang, 0, 0]); }
  P('black', 1762.9, 4.385, z0 - run * (N0 - 5), 1.2, 0.02, 2.6); for (const s of [-1, 1]) P('gold', 1762.9, 4.35, z0 - run * (N0 - 5) + s * 1.33, 1.34, 0.1, 0.08); P('gold', 1763.56, 4.35, z0 - run * (N0 - 5), 0.08, 0.1, 2.74);
  for (const y of [0.55, 0.98]) P('gold', 1787, y, -59.65, 4.7, 0.05, 0.06); for (let i = 0; i <= 4; i++) P('rib', 1784.7 + i * 1.15, 0.5, -59.65, 0.06, 1, 0.06);
  // проём с маршем вниз: перила по краю шахты (столкновение — 'bound' в V189_BOXES), под ними шахта и сплошные ступени (раньше ступени лежали под целым полом)
  for (const s of [-1, 1]) P('concrete', 1787 + s * 2.6, -1.3, -60.9, 0.3, 2.6, 2.4); P('concrete', 1787, -1.3, -62.05, 5.2, 2.6, 0.3); P('concrete', 1787, -1.3, -59.7, 5.2, 2.6, 0.1); P('black', 1787, -2.62, -60.9, 5.4, 0.06, 2.5);
  for (let i = 0; i < 6; i++) { const y = -0.32 - i * 0.36, z = -59.95 - i * 0.34; P('concrete', 1787, (y - 2.6) / 2, z, 4.9, y + 2.6, 0.34); P('steel', 1787, y + 0.012, z + 0.14, 4.9, 0.024, 0.06); }
  P('ceil', 1787, 4.48, -60.9, 5.7, 0.16, 2.8);
  // касса: решётка, табличка курса
  for (let k = 0; k < 10; k++) P('gold', 1777.8 + k * 0.36, 1.7, -50.6, 0.03, 1.2, 0.03);
  // холл: ковёр с ромбом, рулетка (диск на столе с медной крестовиной), фишки
  P('felt', 1795, 0.006, -48, 10, 0.012, 6); P('gold', 1795, 0.008, -48, 3, 0.012, 3, [0, Math.PI / 4, 0]);
  b.cyl('wood', 1795, 1.0, -53.6, 0.78, 0.09, undefined, 0.82, 24);
  b.torus('gold', 1795, 1.05, -53.6, 0.74, 0.035, [H, 0, 0]);
  b.cyl('red', 1795, 1.05, -53.6, 0.62, 0.025, undefined, 0.62, 24);
  b.cyl('black', 1795, 1.065, -53.6, 0.44, 0.02, undefined, 0.44, 18);
  b.cyl('gold', 1795, 1.14, -53.6, 0.06, 0.16);
  for (let a = 0; a < 4; a++) b.cyl('gold', 1795, 1.19, -53.6, 0.016, 0.32, [H, a * Math.PI / 2, 0], 0.016, 6);
  // люстра из игральных костей: обод с лампами на цепях, кости висят на прутках
  b.cyl('gold', 1795, 5.75, -48, 0.035, 1.5); b.cyl('gold', 1795, 6.44, -48, 0.3, 0.08, undefined, 0.2, 18); b.torus('gold', 1795, 5, -48, 1.7, 0.05, [H, 0, 0]); b.torus('gold', 1795, 5, -48, 0.8, 0.035, [H, 0, 0]);
  for (let i = 0; i < 4; i++) P('gold', 1795, 5, -48, 0.04, 0.04, 3.4, [0, i * Math.PI / 4, 0]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = 1795 + Math.sin(a) * 1.7, z = -48 + Math.cos(a) * 1.7; b.cyl('gold', x, 5.07, z, 0.05, 0.1, undefined, 0.07, 10); b.sphere('lamp', x, 5.18, z, 0.085); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26, q = i % 2 ? 0.8 : 1.7, l = i % 2 ? 0.85 : 0.4, x = 1795 + Math.sin(a) * q, z = -48 + Math.cos(a) * q, d = on(b, x, z, a); b.cyl('gold', x, 5 - l / 2, z, 0.012, l); d.box('cream', 0, 4.85 - l, 0, 0.32, 0.32, 0.32); for (const s of [-1, 1]) for (const [u, v] of s > 0 ? [[-0.08, 0.08], [0.08, -0.08], [0, 0]] : [[-0.08, 0.08], [0.08, -0.08], [0.08, 0.08], [-0.08, -0.08]]) { d.box('black', u, 4.85 - l + v, s * 0.163, 0.055, 0.055, 0.012); d.box('black', s * 0.163, 4.85 - l + v, u, 0.012, 0.055, 0.055); } }
  // зелёные абажуры над сукном
  for (const x of [1791, 1799]) { b.cyl('dark', x, 4.5, -46.9, 0.012, 4); b.cyl('emerald', x, 2.4, -46.9, 0.42, 0.24, undefined, 0.12, 20); b.cyl('lamp', x, 2.29, -46.9, 0.3, 0.02, undefined, 0.3, 18); }
  for (let k = 0; k < 6; k++) b.cyl(['red', 'black', 'gold', 'cream'][k % 4] as Mat, 1793 + k * 0.35, 1.1 + (k % 3) * 0.025, -40.4, 0.07, 0.025, undefined, 0.07, 12);
  // бар: табуреты-грибки у стойки (бутылки — на полках, furniture)
  for (let k = 0; k < 6; k++) { b.cyl('rib', 1812.6 + k * 1.3, 0.35, -52.1, 0.04, 0.7); b.cyl('wine', 1812.6 + k * 1.3, 0.72, -52.1, 0.22, 0.06, undefined, 0.22, 14); }
  // номера: коврик, лампа и графин на столике, стул, чемодан, вешалка; номер 6 — люкс Синдиката: ковёр, лампа-торшер, коньяк, белый пиджак, карта метро
  for (const [i, r] of ROOMS189_1.entries()) {
    const g = r.side === 'n' ? -1 : 1, dz = r.z - g * 0.5, dx = r.x1 - 1, rich = r.id === 'n6', cx = (r.x0 + r.x1) / 2;
    P(rich ? 'carpetR' : i % 2 ? 'felt' : 'burlap', cx - 0.4, 0.008, r.z - g * 3.6, rich ? 4.6 : 2.2, 0.016, rich ? 3 : 1.5); if (rich) for (const s of [-1, 1]) P('gold', cx - 0.4, 0.012, r.z - g * 3.6 + s * 1.36, 4.4, 0.016, 0.06);
    b.cyl('gold', dx + 0.2, 0.79, dz, 0.07, 0.03); b.cyl('gold', dx + 0.2, 0.92, dz, 0.012, 0.26); b.cyl(rich ? 'wine' : 'emerald', dx + 0.2, 1.1, dz, 0.15, 0.16, undefined, 0.08, 16); b.sphere('lamp', dx + 0.2, 1.04, dz, 0.045);
    b.cyl(rich ? 'amber' : 'glass', dx - 0.2, 0.88, dz, 0.05, 0.18, undefined, 0.03, 12); b.cyl('glass', dx - 0.05, 0.83, dz - g * 0.12, 0.03, 0.08);
    const c = on(b, dx, dz - g * 0.5, g < 0 ? Math.PI : 0); c.box('wood', 0, 0.45, 0, 0.42, 0.05, 0.42).box('wood', 0, 0.78, -0.19, 0.42, 0.5, 0.04); for (const u of [-1, 1]) for (const v of [-1, 1]) c.box('wood', u * 0.17, 0.21, v * 0.17, 0.045, 0.42, 0.045);
    const k = on(b, r.x0 + 0.62, r.z - g * 3.1, 0.12); k.box((['wine', 'emerald', 'wood', 'navy', 'bronze', 'cream'] as Mat[])[i], 0, 0.22, 0, 0.26, 0.42, 0.66).box('gold', 0, 0.3, 0, 0.275, 0.03, 0.67).box('dark', 0, 0.46, 0, 0.04, 0.06, 0.16);
    const wx = r.x0 + 0.33, wz = r.z - g * 5; P('wood', wx, 1.7, wz, 0.05, 0.12, 0.9); for (const q of [-0.3, 0, 0.3]) b.cyl('gold', wx + 0.07, 1.68, wz + q, 0.014, 0.1, [0, 0, H]); P(rich ? 'white' : 'burlap', wx + 0.13, 1.28, wz + 0.3, 0.1, 0.78, 0.4); if (rich) P('white', wx + 0.13, 1.28, wz - 0.3, 0.1, 0.78, 0.4);
    if (!rich) { b.cyl('white', r.x1 - 0.55, 1.05, r.z - g * 3.4, 0.17, 0.09, undefined, 0.24, 18); b.cyl('white', r.x1 - 0.55, 1.12, r.z - g * 3.75, 0.05, 0.2, undefined, 0.07, 12); }
    else { b.cyl('dark', r.x0 + 0.7, 0.02, r.z - g * 6, 0.17, 0.04); b.cyl('gold', r.x0 + 0.7, 0.85, r.z - g * 6, 0.018, 1.65); b.cyl('wine', r.x0 + 0.7, 1.72, r.z - g * 6, 0.26, 0.28, undefined, 0.16, 18); b.sphere('lamp', r.x0 + 0.7, 1.64, r.z - g * 6, 0.06);
      P('wood', cx - 0.6, 1.9, r.z - g * 0.36, 1.7, 1.15, 0.04); P('cream', cx - 0.6, 1.9, r.z - g * 0.385, 1.58, 1.03, 0.02); for (const [a, y, l, t] of [[-0.1, 1.95, 1.2, 0.16], [0.15, 1.8, 1, -0.5], [-0.3, 1.8, 0.7, 1.1]]) P('red', cx - 0.6 + a, y, r.z - g * 0.4, l, 0.02, 0.012, [0, 0, t]); b.sphere('red', cx - 0.32, 1.98, r.z - g * 0.41, 0.03); }
  }
  // Зал Жребия: вымпелы четырёх мастей над амфитеатром, ковровая дорожка к Автомату
  const SUITS: Mat[] = ['black', 'red', 'orange', 'green'];
  SUITS.forEach((m, i) => { P(m, 1775 + i * 8.5, 5.6, 15.6, 1.4, 2.2, 0.04); P('gold', 1775 + i * 8.5, 6.75, 15.6, 1.6, 0.06, 0.06); });
  P('wine', 1788, 0.007, 3, 3, 0.014, 12); P('gold', 1788, 0.009, -6, 6, 0.014, 0.1);
  // ипподром: дорожка с разметкой, 5 стартовых боксов, финишная арка и табло ставок
  P('sand', 1832, 0.01, 11.5, 19.4, 0.02, 7.6);
  for (let k = 1; k < 6; k++) P('cream', 1832, 0.022, 7.7 + k * 1.3, 19.4, 0.004, 0.04);
  P('gold', 1823, 0.024, 11.5, 0.14, 0.004, 7.6);
  // стартовые стойла с перегородками на востоке дорожки (x = 1841.3)
  P('wood', 1841.55, 0.22, 11.5, 0.16, 0.44, 7.4);
  for (let k = 0; k <= 5; k++) P('gold', 1841.1, 0.2, 7.7 + k * 1.3, 0.9, 0.36, 0.05);
  P('steel', 1840.62, 0.32, 11.5, 0.04, 0.05, 7.4);
  // финишная арка на западе дорожки (x = 1823)
  for (const zPost of [7.75, 15.25]) {
    b.cyl('gold', 1823, 1.15, zPost, 0.06, 2.3, undefined, 0.08, 10);
    b.sphere('red', 1823, 2.36, zPost, 0.1);
  }
  P('emerald', 1823, 2.15, 11.5, 0.14, 0.34, 7.7);
  for (let k = 0; k < 12; k++) P(k % 2 ? 'cream' : 'black', 1822.92, 2.15, 8.0 + k * 0.63, 0.03, 0.24, 0.56);
  // крыло Треф: сырость (тёмные пятна) и тазик под капелью
  for (const [x, z] of [[1842, -10.9], [1847, -10.9], [1850, 9.9]]) P('dark', x, 2.6, z, 1.6, 1.2, 0.01);
  b.cyl('steel', 1845, 0.08, -7.4, 0.3, 0.16, undefined, 0.25, 14);
  // бетонный ярус: лужи, кабели из бетона
  for (const [x, z, w] of [[1825, 37, 3], [1850, 51, 2], [1872, 50, 1.6]]) P('glass', x, 0.004, z, w, 0.01, w * 0.6);
  b.pipe('rust', 1840.5, 40, 1840.5, 57, 3.2, 0.1); b.pipe('black', 1814.5, 36, 1875.5, 36, 3.4, 0.05, false);
}

/** Автомат Судьбы: ар-деко корпус с латунными колоннами, резной короной, 3D-барабаном мастей, шестернёй и рычагом; увезён — пустой постамент */
function Automat() {
  const g = useRef<THREE.Group>(null!), drum = useRef<THREE.Group>(null!), gear = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!);
  const map = useMemo(() => canvas(512, 128, c => {
    c.fillStyle = PAL.blood; c.fillRect(0, 0, 512, 128);
    c.strokeStyle = PAL.vaultYellow; c.lineWidth = 8; c.strokeRect(8, 8, 496, 112);
    c.fillStyle = PAL.vaultYellow; c.textAlign = 'center'; c.font = `700 62px ${FONT}`; c.fillText('ТЯНИ СУДЬБУ', 256, 86);
  }), []);
  const suits = useMemo(() => ['♠', '♥', '♦', '♣'].map((s, i) => canvas(128, 128, c => {
    c.fillStyle = PAL.cream; c.fillRect(0, 0, 128, 128);
    c.strokeStyle = PAL.vaultYellow; c.lineWidth = 10; c.strokeRect(6, 6, 116, 116);
    c.fillStyle = i === 1 || i === 2 ? PAL.danger : PAL.woodDark;
    c.textAlign = 'center'; c.font = `700 94px ${FONT}`; c.fillText(s, 64, 98);
  })), []);
  // Детализированный корпус и постамент собираются через Build (один общий буфер на материал)
  const makePlinth = useMemo(() => (b: Build) => {
    b.box('dark', 0, 0.08, 0, 4.6, 0.16, 2.6);
    b.box('gold', 0, 0.2, 0, 4.35, 0.1, 2.35);
    for (const sx of [-2.12, 2.12]) for (const sz of [-1.12, 1.12]) b.cyl('gold', sx, 0.16, sz, 0.09, 0.32, undefined, 0.11, 10);
  }, []);
  const makeCabinet = useMemo(() => (b: Build) => {
    // основное тело шкафа и утопленная ниша барабана
    b.box('emerald', 0, 1.72, -0.1, 3.85, 2.95, 1.85);
    b.box('black', 0, 1.66, 0.84, 2.45, 1.24, 0.18);
    // 4 каннелированные латунные колонны по углам
    for (const sx of [-1.88, 1.88]) for (const sz of [-0.94, 0.84]) {
      b.cyl('gold', sx, 1.72, sz, 0.12, 2.96, undefined, 0.14, 12);
      b.cyl('bronze', sx, 0.32, sz, 0.17, 0.16, undefined, 0.19, 12);
      b.cyl('bronze', sx, 3.16, sz, 0.17, 0.14, undefined, 0.15, 12);
    }
    // латунная рамка вокруг окна барабана и боковые индикаторы-лампы
    for (const sy of [1.02, 2.3]) b.box('gold', 0, sy, 0.94, 2.62, 0.1, 0.1);
    for (const sx of [-1.26, 1.26]) b.box('gold', sx, 1.66, 0.94, 0.1, 1.38, 0.1);
    for (let k = 0; k < 4; k++) b.sphere(k % 2 ? 'amber' : 'lampG', -1.56, 1.2 + k * 0.3, 0.92, 0.055);
    for (let k = 0; k < 4; k++) b.sphere(k % 2 ? 'lampG' : 'amber', 1.56, 1.2 + k * 0.3, 0.92, 0.055);
    // ступенчатая ар-деко корона-карниз сверху
    b.box('gold', 0, 3.24, 0, 4.18, 0.14, 2.18);
    b.box('wine', 0, 3.44, -0.02, 3.5, 0.28, 1.76);
    b.box('gold', 0, 3.64, -0.02, 2.6, 0.14, 1.32);
    b.cyl('gold', 0, 3.84, 0, 0.18, 0.34, undefined, 0.34, 12);
    // лоток выдачи жетонов и монет снизу
    b.box('steel', 0, 0.64, 0.94, 1.5, 0.26, 0.26);
    b.box('black', 0, 0.68, 1.0, 1.32, 0.14, 0.16);
    b.box('bronze', 0, 0.42, 0.9, 2.9, 0.16, 0.12);
    // тяжёлый рычаг справа с набалдашником
    b.cyl('gold', 2.08, 1.42, 0.28, 0.16, 0.26, [0, 0, H], 0.16, 12);
    b.cyl('steel', 2.26, 1.98, 0.34, 0.055, 1.35, [0.1, 0, -0.26], 0.055, 10);
    b.sphere('red', 2.46, 2.66, 0.4, 0.17);
  }, []);
  // Сзади — сервисная ниша: шестерни, кулачок и две ручки по краям, за которые барабан держат вдвоём. Дверца откидывается, когда подходят
  const door = useRef<THREE.Group>(null!), cam = useRef<THREE.Group>(null!);
  const makeBack = useMemo(() => (b: Build) => {
    b.box('black', 0, 1.55, -1.035, 1.9, 1.7, 0.02);
    for (const y of [0.66, 2.44]) b.box('gold', 0, y, -1.1, 2.1, 0.08, 0.16); for (const s of [-1, 1]) b.box('gold', s * 1.01, 1.55, -1.1, 0.08, 1.86, 0.16);
    b.cyl('steel', -0.52, 1.9, -1.1, 0.26, 0.07, [H, 0, 0], 0.26, 20); b.cyl('bronze', -0.52, 1.9, -1.15, 0.07, 0.1, [H, 0, 0], 0.07, 12); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box('steel', -0.52 + Math.sin(a) * 0.28, 1.9 + Math.cos(a) * 0.28, -1.1, 0.06, 0.07, 0.06, [0, 0, -a]); }
    b.cyl('bronze', 0.68, 1.12, -1.1, 0.2, 0.07, [H, 0, 0], 0.2, 18); b.box('steel', 0.38, 1.36, -1.09, 0.7, 0.05, 0.05, [0, 0, 0.6]); b.box('steel', 0.1, 0.86, -1.1, 1.5, 0.06, 0.08);
    for (const s of [-1, 1]) { b.cyl('steel', s * 1.45, 1.35, -1.1, 0.13, 0.08, [H, 0, 0], 0.13, 14); b.cyl('steel', s * 1.45, 1.35, -1.2, 0.03, 0.16, [H, 0, 0], 0.03, 8); b.cyl('red', s * 1.45, 1.35, -1.3, 0.035, 0.46, undefined, 0.035, 10); }
  }, []);
  const makeLeaf = useMemo(() => (b: Build) => { b.box('emerald', 0.95, 0, -0.1, 1.86, 1.66, 0.04); for (const y of [-0.6, 0.6]) b.box('gold', 0.95, y, -0.125, 1.7, 0.04, 0.02); b.cyl('gold', 1.7, 0, -0.14, 0.06, 0.05, [H, 0, 0], 0.06, 12); b.box('black', 1.7, -0.01, -0.17, 0.015, 0.05, 0.01); for (let i = 0; i < 5; i++) b.box('black', 0.8, 0.36 - i * 0.07, -0.122, 0.7, 0.025, 0.006); }, []);
  /** Кулачок: у жульнического — горб, ровный — круглый */
  const makeCam = useMemo(() => (b: Build) => { b.cyl('gold', 0, 0, 0, 0.16, 0.06, [H, 0, 0], 0.16, 18); b.cyl('steel', 0, 0, -0.04, 0.04, 0.08, [H, 0, 0], 0.04, 10); }, []);
  const makeGear = useMemo(() => (b: Build) => {
    b.torus('gold', 0, 0, 0, 0.42, 0.06, [0, H, 0]);
    b.cyl('bronze', 0, 0, 0, 0.14, 0.1, [0, 0, H], 0.14, 10);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      b.box('gold', 0, Math.sin(a) * 0.48, Math.cos(a) * 0.48, 0.08, 0.1, 0.1, [a, 0, 0]);
    }
  }, []);
  const [x, z] = V189.automat;
  useFrame((_, dt) => {
    const f = net.quest.flags;
    body.current.visible = !f.v189_automat_stolen;
    const spd = f.v189_automat_fair ? 0.65 : 1.45;
    drum.current.rotation.x += dt * spd;
    gear.current.rotation.x -= dt * spd * 1.3;
    const mz = net.me.z - z, near = mz < -1 && mz > -4.4 && Math.abs(net.me.x - x) < 2.6;
    door.current.rotation.y += ((near ? 2.1 : 0) - door.current.rotation.y) * Math.min(1, dt * 5);
    cam.current.rotation.z += dt * spd; cam.current.scale.set(f.v189_automat_fair ? 1 : 1.5, 1, 1);
  });
  return <group ref={g} position={[x, 0, z]}>
    <Static make={makePlinth} />
    <group ref={body}>
      <Static make={makeCabinet} />
      <mesh position={[0, 2.74, 0.87]} raycast={noRay}>
        <planeGeometry args={[3.1, 0.72]} />
        <meshStandardMaterial map={map} emissive={PAL.vaultYellow} emissiveIntensity={0.28} emissiveMap={map} />
      </mesh>
      <group ref={drum} position={[0, 1.66, 0.56]}>
        <mesh rotation-z={H} material={MP().bronze} raycast={noRay}><cylinderGeometry args={[0.48, 0.48, 2.15, 16]} /></mesh>
        {suits.map((t, i) => <mesh key={i} rotation-x={i * H} position={[0, Math.sin(i * H) * 0.49, Math.cos(i * H) * 0.49]} raycast={noRay}>
          <planeGeometry args={[1.3, 0.9]} />
          <meshStandardMaterial map={t} />
        </mesh>)}
      </group>
      <Static make={makeBack} />
      <group ref={door} position={[-0.95, 1.55, -1.1]}><Static make={makeLeaf} /></group>
      <group ref={cam} position={[0.1, 1.62, -1.16]}><Static make={makeCam} /></group>
      <group ref={gear} position={[-2.04, 1.66, 0.2]}><Static make={makeGear} /></group>
    </group>
  </group>;
}

/** Робот-банкомёт за стойкой бара «Последняя ставка»: перебирает жетоны и подаёт поднос */
const BANKER: HelperLook = { h: 1.75, main: PAL.navy, joints: PAL.mustard, eyes: PAL.amber,
  hat: b => { b.cyl('dark', 0, -0.03, 0, 0.36, 0.03, undefined, 0.36, 28); b.cyl('dark', 0, 0.08, 0, 0.24, 0.2, undefined, 0.26, 28); b.cyl('gold', 0, 0.01, 0, 0.247, 0.045, undefined, 0.247, 28); },
  chest: b => { b.box('gold', 0, 0, 0.27, 0.2, 0.12, 0.03); b.box('black', 0, 0.01, 0.288, 0.14, 0.025, 0.01); } };
/** Банкомёты у рамки досмотра: стоят по бокам прохода, провожают игрока головой */
function Bankers() { return <>{BANKERS189.map(([x, z]) => <group key={z} position={[x, 0, z]} rotation-y={-H}><HelperBot look={BANKER} watch /></group>)}</>; }
function BankBotBar() {
  const head = useRef<THREE.Group>(null!), tray = useRef<THREE.Group>(null!);
  const makeBase = useMemo(() => (b: Build) => {
    b.cyl('dark', 0, 0.1, 0, 0.36, 0.2, undefined, 0.42, 14);
    b.cyl('rib', 0, 0.44, 0, 0.16, 0.52, undefined, 0.2, 12);
    b.cyl('emerald', 0, 1.02, 0, 0.34, 0.66, undefined, 0.28, 14);
    b.torus('gold', 0, 1.32, 0, 0.34, 0.035, [H, 0, 0]);
    b.torus('gold', 0, 0.74, 0, 0.29, 0.03, [H, 0, 0]);
    b.box('gold', 0, 1.04, 0.33, 0.28, 0.18, 0.04);
    b.box('black', 0, 1.04, 0.36, 0.18, 0.035, 0.02);
    // левая рука-манипулятор с захватом
    b.cyl('steel', -0.4, 1.06, 0.08, 0.04, 0.42, [0.4, 0, 0.25], 0.035, 8);
    b.box('gold', -0.46, 0.88, 0.22, 0.1, 0.06, 0.12);
  }, []);
  const makeHead = useMemo(() => (b: Build) => {
    b.cyl('cream', 0, 0.14, 0, 0.22, 0.28, undefined, 0.24, 14);
    b.box('lampG', 0, 0.15, 0.22, 0.28, 0.09, 0.04);
    b.cyl('gold', 0, 0.34, 0, 0.02, 0.16, undefined, 0.02, 6);
    b.sphere('amber', 0, 0.44, 0, 0.045);
  }, []);
  const makeTray = useMemo(() => (b: Build) => {
    b.cyl('steel', 0, 0.0, 0.16, 0.035, 0.38, [1.2, 0, -0.15], 0.035, 8);
    b.cyl('gold', 0.04, 0.06, 0.36, 0.22, 0.025, undefined, 0.2, 12);
    b.cyl('amber', 0.0, 0.18, 0.34, 0.045, 0.22, undefined, 0.04, 8);
    b.cyl('glass', 0.1, 0.13, 0.4, 0.035, 0.12, undefined, 0.03, 8);
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    head.current.rotation.y = Math.sin(t * 0.7) * 0.45;
    tray.current.rotation.x = Math.sin(t * 1.4) * 0.08;
    tray.current.position.y = 1.08 + Math.sin(t * 1.4) * 0.03;
  });
  return <group position={[1816.2, 0, -54.1]}>
    <Static make={makeBase} />
    <group ref={head} position={[0, 1.38, 0]}><Static make={makeHead} /></group>
    <group ref={tray} position={[0.38, 1.08, 0.06]}><Static make={makeTray} /></group>
  </group>;
}

/** Тараканьи бега на ипподроме (5 дорожек): шустрые усатые бегуны с номерными седёлками */
function RoachRaces() {
  const lanes = useMemo(() => [
    { z: 8.35, speed: 1.55, phase: 0.1, color: 'red' as Mat },
    { z: 9.65, speed: 1.72, phase: 2.3, color: 'gold' as Mat },
    { z: 10.95, speed: 1.48, phase: 4.1, color: 'emerald' as Mat },
    { z: 12.25, speed: 1.66, phase: 1.2, color: 'blue' as Mat },
    { z: 13.55, speed: 1.6, phase: 3.4, color: 'cream' as Mat },
  ], []);
  const refs = useRef<THREE.Group[]>([]);
  const makeRoach = useMemo(() => lanes.map(l => (b: Build) => {
    // овальный хитиновый панцирь, голова, усы, 6 лапок и цветной флажок-номер
    b.box('wood', 0, 0.09, 0, 0.42, 0.11, 0.22);
    b.box('dark', -0.04, 0.13, 0, 0.34, 0.06, 0.18);
    b.box('dark', -0.24, 0.07, 0, 0.12, 0.08, 0.14);
    b.box(l.color, 0.02, 0.18, 0, 0.14, 0.04, 0.16);
    // длинные усы вперёд (-X)
    for (const s of [-1, 1]) b.cyl('black', -0.36, 0.1, s * 0.06, 0.008, 0.24, [0, s * 0.35, H - 0.18], 0.006, 5);
    // 6 лапок с опорой на песок
    for (const lx of [-0.14, 0, 0.14]) for (const s of [-1, 1]) {
      b.cyl('dark', lx, 0.045, s * 0.13, 0.012, 0.11, [s * 0.65, 0, 0], 0.01, 5);
    }
  }), [lanes]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    for (let i = 0; i < lanes.length; i++) {
      const g = refs.current[i]; if (!g) continue;
      const l = lanes[i];
      // забег справа налево (от стартовых стойл 1840.5 к финишу 1823.4) с коротким сбросом
      const prog = ((t * l.speed * 0.085 + l.phase * 0.17) % 1);
      const sprint = Math.sin(t * 3.1 + l.phase) * 0.18;
      const rx = 1840.4 - prog * 17.0 + sprint * (1 - prog);
      g.position.set(Math.max(1823.4, Math.min(1840.5, rx)), 0.025 + Math.abs(Math.sin(t * 14 + i)) * 0.014, l.z + Math.sin(t * 4.5 + l.phase) * 0.14);
      g.rotation.y = Math.sin(t * 7 + l.phase) * 0.08;
    }
  });
  return <group name="roachRaces">
    {lanes.map((l, i) => <group key={l.z} ref={el => { if (el) refs.current[i] = el; }} position={[1838, 0.025, l.z]}>
      <Static make={makeRoach[i]} />
    </group>)}
  </group>;
}

/** Светящийся реакторный ранец и лечебная аура босса «Техник» на 3-м ярусе (следит за живым v189_technik) */
function TechnikRig() {
  const g = useRef<THREE.Group>(null!), ring = useRef<THREE.Mesh>(null!);
  const makePack = useMemo(() => (b: Build) => {
    // медный ранец-реактор на спине, два светящихся радиевых баллона и шлем-визор
    b.box('copper', 0, 1.18, -0.26, 0.44, 0.56, 0.22);
    b.box('rib', 0, 1.48, -0.26, 0.48, 0.08, 0.26);
    for (const sx of [-0.14, 0.14]) {
      b.cyl('lampG', sx, 1.18, -0.34, 0.085, 0.44, undefined, 0.085, 10);
      b.cyl('bronze', sx, 1.44, -0.34, 0.095, 0.08, undefined, 0.095, 10);
    }
    b.torus('copper', 0, 1.54, -0.1, 0.24, 0.03, [0.3, 0, 0]);
    b.box('lampG', 0, 1.66, 0.16, 0.24, 0.1, 0.06);
  }, []);
  useFrame(({ clock }) => {
    let found = null as { x: number; y: number; z: number; yaw: number } | null;
    for (const e of net.enemies.values()) {
      if (e.type === 'v189_technik' && e.view.state !== ES.Dead) { found = e.view; break; }
    }
    g.current.visible = !!found;
    if (!found) return;
    g.current.position.set(found.x, found.y, found.z);
    g.current.rotation.y = found.yaw;
    const pulse = 1 + Math.sin(clock.elapsedTime * 3.4) * 0.12;
    ring.current.scale.set(pulse, pulse, 1);
  });
  return <group ref={g} visible={false}>
    <Static make={makePack} />
    <mesh ref={ring} position={[0, 0.04, 0]} rotation-x={-H} material={MP().lampG} raycast={noRay}>
      <ringGeometry args={[1.25, 1.48, 28]} />
    </mesh>
  </group>;
}

/** Табло над Автоматом: жребий дня и вывеска (подкрученный / честный) */
function DrawBoard() {
  const v = useVaultsState(), last = v?.v189.lastDraw, fair = net.quest.flags.v189_automat_fair, key = `${last?.day}:${last?.suit}:${fair}`;
  const map = useMemo(() => canvas(1024, 320, c => {
    c.fillStyle = PAL.teal; c.fillRect(0, 0, 1024, 320); c.fillStyle = PAL.vaultYellow; c.textAlign = 'center'; c.font = `700 60px ${FONT}`;
    c.fillText(fair ? 'СЛУЧАЙ — ЧЕСТНЫЙ' : 'СЛУЧАЙ — ЗАКОН', 512, 78);
    const name: Record<string, string> = { spades: 'ПИКИ ♠', hearts: 'ЧЕРВИ ♥', diamonds: 'БУБНЫ ♦', clubs: 'ТРЕФЫ ♣' };
    c.font = `500 46px ${FONT}`; c.fillStyle = PAL.cream; c.fillText(last ? `ЖРЕБИЙ ДНЯ ${last.day}: ${name[last.suit]}` : 'ЖРЕБИЙ — В 08:00', 512, 170);
    c.font = `400 34px ${FONT}`; c.fillStyle = PAL.lampPool;
    // указ целиком, в две строки по словам: раньше обрывался на полуслове
    const rows = ['']; for (const w of (last ? last.decree.toUpperCase() : 'НЕ ПРОСПИТЕ').split(' ')) { const t = `${rows[rows.length - 1]} ${w}`.trim(); if (rows.length < 3 && c.measureText(t).width > 960) rows.push(w); else rows[rows.length - 1] = t; }
    rows.forEach((t, i) => c.fillText(t, 512, (rows.length > 2 ? 222 : 236) + i * 38, 980));
  }), [key]);
  return <mesh position={[1788, 5.92, -15.53]} raycast={noRay}><planeGeometry args={[7.9, 2.47]} /><meshStandardMaterial map={map} emissive={PAL.lampSoft} emissiveMap={map} emissiveIntensity={0.35} /></mesh>;
}
/** Бетонная пробка в двери кабинета куратора: исчезает, когда её подорвали */
function Plug() {
  const m = useRef<THREE.Mesh>(null!), b = V189_PLUG_BOX;
  useFrame(() => { m.current.visible = !net.quest.flags.v189_plug; });
  return <mesh ref={m} position={[b.x, b.h / 2, b.z]} material={MP().concrete} raycast={noRay}><boxGeometry args={[b.w, b.h, b.d]} /></mesh>;
}
/** Светящиеся пояса на колонне реактора: «Техник» жив — пульсируют зелёным, мёртв — едва тлеют.
 *  Колонна (case 'reactor') — радиус w/2 − 0.6 = 3.4 м, от 1.2 до 5.2 м: пояса чуть шире, иначе их не видно */
function ReactorGlow() {
  const mats = useRef<THREE.MeshStandardMaterial[]>([]);
  useFrame(({ clock }) => {
    const dead = !!net.quest.flags.v189_technik_dead;
    const inten = dead ? 0.25 : 1.4 + Math.sin(clock.elapsedTime * 2.1) * 0.5;
    for (const m of mats.current) if (m) m.emissiveIntensity = inten;
  });
  return <>{[2.3, 3.9].map((y, i) => <mesh key={y} position={[1858, y, 50]} raycast={noRay}>
    <cylinderGeometry args={[3.44, 3.44, 0.28, 28, 1, true]} />
    <meshStandardMaterial ref={el => { if (el) mats.current[i] = el; }} color={PAL.leafDark} emissive={PAL.radGreen} emissiveIntensity={1.6} />
  </mesh>)}</>;
}
/** Невидимые коробки для лучей камеры и выстрелов */
function Colliders189() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    const out = V189_BOXES.filter(b => b.kind !== 'bound').map(b => add(b.x, Math.min(b.h, 7.5) / 2, b.z, b.w, Math.min(b.h, 7.5), b.d));
    for (const [x0, x1, z0, z1] of RECTS) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; out.push(add(cx, ceil189(cx, cz) + 0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5), add(cx, -0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5)); }
    return out;
  }, []);
  return <group name="colliders189">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
function Dwellers189() {
  const list = useMemo(() => NPCS.filter(n => n.look && levelAt(n.x) === 7), []);
  return <>{list.map(n => <Npc189 key={n.id} id={n.id} />)}</>;
}
function Npc189({ id }: { id: string }) {
  const n = NPCS.find(x => x.id === id)!, g = useRef<THREE.Group>(null!);
  useFrame(() => { const f = net.quest.flags; g.current.visible = (!n.show || !!f[n.show]) && (!n.gone || !f[n.gone]); });
  return <group ref={g}><SNpc n={n} /></group>;
}

/** Всё Убежище 189 (внутри OnLevel 7): держит столкновения пробки в такт флагам, показывает только свой ярус */
export function Vault189() {
  useFrame(() => { setV189Doors(!!net.quest.flags.v189_plug); });
  const tier = useRef<THREE.Group[]>([]);
  useFrame(() => { const t = V189.tier(net.me.z); tier.current.forEach((g, i) => { if (g) g.visible = i + 1 === t; }); });
  return <group name="vault189">
    <Static make={make189} top={4.4} />
    <Colliders189 />
    <group ref={g => { if (g) tier.current[0] = g; }}>
      <BankBotBar /><Bankers />
      <VaultSign text="ЧЁТ-НЕЧЕТ" pos={[1795, 4.2, -38.25]} rot={Math.PI} w={6} h={1.1} bg={PAL.rustDark} neon={PAL.neonRed} />
      <VaultSign text="КАССА · ДОСМОТР" pos={[1776, 3.2, -44.25]} rot={Math.PI} w={3.2} h={0.45} />
      <VaultSign text="БАР «ПОСЛЕДНЯЯ СТАВКА»" pos={[1807.75, 3.1, -48]} rot={-H} w={4.2} h={0.5} />
      <VaultSign text="ЗАЛ ЖРЕБИЯ ↓" pos={[1787, 3.1, -57.75]} w={2.6} h={0.45} />
      {ROOMS189_1.map(r => <VaultSign key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.02, r.cz + (r.side === 'n' ? -1.75 : 1.75)]} rot={r.side === 'n' ? 0 : Math.PI} w={1.9} h={0.34} />)}
      <Poster pos={[1782.3, 2.2, -41]} rot={Math.PI / 2} kind={2} s={1.2} />
    </group>
    <group ref={g => { if (g) tier.current[1] = g; }}>
      <Automat /><DrawBoard /><RoachRaces />
      <Stencil text="189" pos={[1788, 0.03, 0]} w={3} h={2.2} color={PAL.vaultYellow} />
      <VaultSign text="УСТАВ: СЛУЧАЙ РЕШАЕТ ВСЁ" pos={[1803.75, 5.2, -8]} rot={-H} w={7} h={0.8} />
      <Stencil text="ГОСТИНИЦА ↑" pos={[1765, 0.03, 3.6]} rot={[-Math.PI / 2, 0, 0]} w={2.4} h={0.5} />
      {ROOMS189_2.map(r => <VaultSign key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.02, r.side === 'n' ? -1.75 : 1.75]} rot={r.side === 'n' ? 0 : Math.PI} w={r.wide ?? 1.9} h={0.36} />)}
    </group>
    <group ref={g => { if (g) tier.current[2] = g; }}>
      <Plug /><ReactorGlow /><TechnikRig />
      <VaultSign text="КУРАТОР «КУПОЛ-СТРОЙ»" pos={[1875.75, 3.42, 49]} rot={-H} w={2.6} h={0.36} bg={PAL.navy} />
    </group>
    <Dwellers189 />
  </group>;
}
