// Убежище 156 «Тихий Эфир» (уровень 6, x 1510–1760): вид. Столкновения, помещения, точки E и жители — packages/shared/src/vaults/v156.ts.
// Ярус 1: труба тайного хода, архив, кабинет и радиорубка смотрителя, атриум с кафе и Доской почёта, пост охраны, шлюз с гермоворотами.
// Ярус 2: жилые блоки, класс, медотсек, сад, парикмахерская, клуб, спортзал, покои смотрителя. Ярус 3: реактор, водоочистка, мастерская, склад, техтоннель.
// Палитра «Тихого Эфира»: бирюзовый низ стен, песочный верх, оранжевые полосы; лампы тёплые. Мебель — процедурные коробки (моделей пока нет).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NPCS, V156, V156_BOXES, ROOMS2, ROOMS3, LIVING156, ceil156, levelAt, setV156Doors, type Box, type Room156 } from '@db/shared';
import { net } from './net';
import { Build, M, MP, Static, Stencil, Screen, Poster, doorway, tube, wall, wallsIn, type Mat, type Style, type V3 } from './Vault';
import { SNpc } from './Surface';
import { useVaultsState } from './VaultsExtra';

const noRay = () => {};
const FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const S156: Style = { h: 4.4, low: 'teal', up: 'sand', rib: 2.4, dado: 1.2, door: 2.6 };
const PIPE: Style = { h: 4.4, low: 'concrete', up: 'concrete', rib: 2.4, dado: 0.4, door: 3 };
let seed = 156; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Полы и потолки: [x0, x1, z0, z1, материал пола] (потолок — по ceil156) */
type Rect = [number, number, number, number, Mat];
const room = (r: Room156, m: Mat): Rect => [r.x0, r.x1, r.side === 'n' ? r.z : 2, r.side === 'n' ? -2 : r.z, m];
const floorOf = (id: string): Mat => id === 'reactor' || id === 'water' || id === 'shop' || id === 'store' || id === 'tunnel' ? 'floorTech' : id === 'garden' ? 'concrete' : id === 'med' || id === 'salon' ? 'kafel' : id === 'class' ? 'lino' : id === 'club' || id === 'suite' || /^[abv]\d$/.test(id) ? 'wood' : 'tile';
const RECTS: Rect[] = [
  [1510, 1541, -1.6, 1.6, 'concrete'], [1541, 1552, -5, 5, 'wood'], [1552, 1564, -5, 5, 'wood'], [1552, 1564, 5, 11, 'floorTech'],
  [1564, 1592, -12, 12, 'tile'], [1575, 1581, 12, 16, 'floorTech'], [1592, 1604, -6, 6, 'floorTech'], [1604, 1615, -3, 3, 'grate'],
  [1624, 1702, -2, 2, 'tile'], ...ROOMS2.map(r => room(r, floorOf(r.id))),
  [1715, 1755, -2, 2, 'floorTech'], ...ROOMS3.map(r => room(r, floorOf(r.id))),
];
/** Проёмы: x, z, ширина, вдоль чего стена */
const DOORS: [number, number, number, 'x' | 'z'][] = [
  [1541, 0, 2.7, 'z'], [1564, 0, 2.2, 'z'], [1564, 8, 1.6, 'z'], [1578, 12, 5.5, 'x'], [1592, 0, 3, 'z'], [1604, 0, 2.4, 'z'],
  ...[...ROOMS2, ...ROOMS3].map(r => [r.door, r.side === 'n' ? -2 : 2, r.id === 'garden' || r.id === 'club' || r.id === 'reactor' ? 2.6 : 1.8, 'x'] as [number, number, number, 'x']),
];
/** Лестницы: проём на грани стены (x, z), стена вдоль axis, dir — куда «вглубь» от игрока, down — вниз */
const STAIRS: [number, number, 'x' | 'z', 1 | -1, boolean][] = [[1578, 15.75, 'x', 1, true], [1624.25, 0, 'z', -1, false], [1701.75, 0, 'z', 1, true], [1715.25, 0, 'z', -1, false]];
/** Лампы под потолком (плафоны); свет — lights.tsx LEVELS[6.x] */
const TUBES: [number, number, boolean?][] = [[1520, 0], [1534, 0], [1546.5, 0], [1558, 0], [1558, 8], [1571, -6], [1585, -6], [1571, 6], [1585, 6], [1598, 0], [1609, 0],
  ...[1630, 1643, 1656, 1669, 1682, 1695].map(x => [x, 0] as [number, number]), ...ROOMS2.map(r => [(r.x0 + r.x1) / 2, (r.z + Math.sign(r.z) * 2) / 2] as [number, number]),
  ...[1720, 1735, 1750].map(x => [x, 0] as [number, number]), ...ROOMS3.map(r => [(r.x0 + r.x1) / 2, (r.z + Math.sign(r.z) * 2) / 2] as [number, number])];

const ceilOver = (b: Box) => { const X = b.w >= b.d, o = 0.7; return Math.max(ceil156(b.x + (X ? 0 : o), b.z + (X ? o : 0)), ceil156(b.x - (X ? 0 : o), b.z - (X ? o : 0))); };

function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, top = (m: Mat) => b.box(m, x, h - 0.03, z, w + 0.06, 0.06, d + 0.06);
  switch (f.kind) {
    case 'desk': b.box('wood', x, (h - 0.06) / 2, z, w - 0.12, h - 0.06, d - 0.12); top('dark'); b.box('orange', x, 0.12, z, w - 0.1, 0.06, d - 0.1); break;
    case 'locker': b.box('teal', x, h / 2, z, w, h, d); for (let i = 0, n = Math.max(1, Math.round(Math.max(w, d) / 0.6)); i < n; i++) { const a = -0.5 + (i + 0.5) / n, X = w >= d; b.box('rib', x + (X ? a * w : 0), h / 2, z + (X ? 0 : a * d), X ? 0.03 : d + 0.02, h - 0.1, X ? d + 0.02 : 0.03); } b.box('orange', x, h - 0.1, z, w + 0.02, 0.06, d + 0.02); break;
    case 'safe': b.box('dark', x, h / 2, z, w, h, d); b.cyl('steel', x, h * 0.6, z + d / 2 + 0.02, 0.12, 0.04, [Math.PI / 2, 0, 0]); break;
    case 'terminal': b.box('tech', x, h / 2, z, w, h, d); b.box('black', x, h * 0.75, z, w * 0.8, h * 0.3, d + 0.02); break;
    case 'tape': b.box('tech', x, h / 2, z, w, h, d); for (let i = 0; i < Math.floor(w / 0.9); i++) for (const y of [1.4, 1.75]) b.cyl('black', x - w / 2 + 0.45 + i * 0.9, y, z - d / 2 - 0.01, 0.15, 0.03, [Math.PI / 2, 0, 0], 0.15, 20); break;
    case 'console': b.box('tech', x, h / 2, z, w, h, d); b.box('dark', x + 0.2, h + 0.08, z, 0.5, 0.06, d - 0.1, [0, 0, 0.35]); for (let i = 0; i < 10; i++) b.box(i % 4 ? 'white' : 'orange', x + 0.2, h + 0.13, z - d / 2 + 0.25 + i * (d - 0.5) / 9, 0.05, 0.04, 0.05); break;
    case 'bench2': b.box('wood', x, h, z, w, 0.06, d); for (const k of [-0.42, 0.42]) b.box('rib', x + k * w, h / 2, z, 0.06, h, d - 0.06); break;
    case 'board': b.box('wood', x, h / 2 + 0.4, z, w, h - 0.8, d); break;
    case 'pillar': b.box('teal', x, 3.25, z, w, 6.5, d); b.box('slab', x, 0.5, z, w + 0.3, 1, d + 0.3); b.box('orange', x, 1.06, z, w + 0.28, 0.1, d + 0.28); b.box('rib', x, 6.3, z, w + 0.4, 0.4, d + 0.4); break;
    case 'bed': b.box('rib', x, h * 0.35, z, w, h * 0.7, d); b.box('cloth', x, h * 0.75, z, w - 0.08, 0.16, d - 0.1); b.box('white', x, h * 0.8, z - Math.sign(z) * (d / 2 - 0.3), w - 0.2, 0.12, 0.4); if (h > 1) { b.box('cloth', x, h, z, w - 0.08, 0.14, d - 0.1); for (const s of [-1, 1]) b.box('rib', x + s * w / 2, h / 2 + 0.1, z, 0.06, h + 0.2, d); } break;
    case 'crate': if (Math.abs(z) > 4 && x > 1660 && x < 1672) { b.box('green', x, h / 2, z, w, h, d); b.box('soil', x, h - 0.04, z, w - 0.12, 0.08, d - 0.12); for (let k = 0; k < 30; k++) { const px = x - w / 2 + 0.15 + rnd() * (w - 0.3), pz = z - d / 2 + 0.15 + rnd() * (d - 0.3), hh = 0.15 + rnd() * 0.3; b.box('leaf', px, h + hh / 2, pz, 0.14, hh, 0.004, [rnd() * 0.6 - 0.3, rnd() * 3, 0]); } b.box('grow', x, 2.3, z, w * 0.8, 0.04, d * 0.9); } else b.box('crateBox', x, h / 2, z, w, h, d); break;
    case 'frame': b.box('rib', x, h / 2, z, w, 0.08, d); for (const s of [-1, 1]) b.box('steel', x + s * (w / 2 - 0.05), h / 2, z, 0.08, h, 0.08); b.box('steel', x, h - 0.04, z, w, 0.08, 0.08); b.box('black', x, 0.5, z, w * 0.7, 0.2, d * 0.7); break;
    case 'reactor': b.cyl('teal', x, 0.6, z, w / 2, 1.2, undefined, w / 2 + 0.1, 28); b.cyl('rib', x, 3.2, z, w / 2 - 0.4, 4, undefined, w / 2 - 0.4, 28); b.cyl('orange', x, 1.3, z, w / 2 + 0.02, 0.12, undefined, w / 2 + 0.02, 28); b.cyl('rib', x, 5.4, z, w / 2, 0.6, undefined, w / 2, 28); break;
    case 'tank': b.cyl('pipe', x, h / 2, z, w / 2, h, undefined, w / 2, 20); b.cyl('orange', x, h * 0.7, z, w / 2 + 0.02, 0.1, undefined, w / 2 + 0.02, 20); break;
    case 'tub': { b.cyl('orange', x, h * 0.36, z, w * 0.4, h * 0.72, undefined, w * 0.5, 16); b.cyl('soil', x, h * 0.72, z, w * 0.46, 0.04, undefined, w * 0.46, 16); b.cyl('wood', x, h + 0.35, z, 0.04, 0.8);
      for (let k = 0; k < 14; k++) { const a = k * 2.4, y = h + 0.4 + rnd() * 0.9; b.box('leaf', x + Math.cos(a) * 0.22, y, z + Math.sin(a) * 0.22, 0.3, 0.22, 0.004, [rnd() * 0.8 - 0.4, a, 0.3]); } break; }
    case 'barrel': b.cyl('rust', x, h / 2, z, w / 2, h, undefined, w / 2, 16); for (const y of [0.2, h - 0.2]) b.cyl('rib', x, y, z, w / 2 + 0.02, 0.05, undefined, w / 2 + 0.02, 16); b.cyl('hazard', x, h * 0.55, z, w / 2 + 0.01, 0.16, undefined, w / 2 + 0.01, 16); break;
    case 'vent': b.box('rib', x, h / 2, z, w, h, d); b.box('grate', x, h / 2, z - d / 2 - 0.01, w - 0.2, h - 0.2, 0.02, undefined, 0.5); break;
    default: b.box('tech', x, h / 2, z, w, h, d);
  }
}

function make156(b: Build) {
  for (const w of wallsIn(w => w.x >= 1509 && w.x < 1760)) wall(b, w, w.x < 1541 ? PIPE : { ...S156, h: ceilOver(w) });
  for (const [x, z, w, axis] of DOORS) doorway(b, x, z, w, axis, { ...S156, h: Math.max(ceil156(x + 0.6, z + 0.6), ceil156(x - 0.6, z - 0.6)) });
  for (const [x0, x1, z0, z1, m] of RECTS) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = ceil156(cx, cz);
    b.box(m, cx, -0.05, cz, x1 - x0 + 0.5, 0.1, z1 - z0 + 0.5, undefined, m === 'wood' ? 1.4 : 1.2); b.box('ceil', cx, h + 0.08, cz, x1 - x0 + 0.5, 0.16, z1 - z0 + 0.5);
  }
  for (const f of V156_BOXES) if (f.kind !== 'wall') furniture(b, f);
  decor(b);
  for (const [x, z] of TUBES) tube(b, x, ceil156(x, z) - 0.1, z, 1.4, Math.abs(z) < 3);
  // труба тайного хода: бетонные кольца, лужи, скобы-лестница к люку
  for (let x = 1512; x < 1541; x += 2.4) { b.box('rib', x, 2.2, -1.42, 0.3, 4.4, 0.2); b.box('rib', x, 2.2, 1.42, 0.3, 4.4, 0.2); b.box('rib', x, 4.25, 0, 0.3, 0.3, 3.2); }
  for (let y = 0.5; y < 4.2; y += 0.42) b.box('steel', 1510.35, y, 0, 0.06, 0.05, 0.8); b.cyl('dark', 1511.2, 4.4, 0, 0.6, 0.1); b.box('glass', 1522, 0.005, 0.3, 2.4, 0.01, 1.4); b.pipe('rust', 1510.4, -1.2, 1541, -1.2, 3.6, 0.12);
  // архив: стол с зелёной лампой, папки
  b.cyl('green', 1547, 0.95, 3.0, 0.16, 0.2, undefined, 0.05); b.cyl('dark', 1547, 0.84, 3.0, 0.1, 0.04);
  for (let i = 0; i < 24; i++) b.box((['cream', 'teal', 'orange', 'white'] as Mat[])[i % 4], 1542.4 + (i % 8) * 0.32, 0.5 + Math.floor(i / 8) * 0.7, -4.15, 0.22, 0.5, 0.36);
  // кабинет: ковёр, кресло, аквариум
  b.box('red', 1558.6, 0.006, -0.6, 4.6, 0.012, 3.2); b.box('leather', 1558.6, 0.5, -3.2, 0.8, 1.0, 0.7); b.box('glass', 1556, 1.4, 4.4, 1.9, 0.6, 0.5); b.box('cold', 1556, 1.12, 4.4, 1.8, 0.04, 0.45);
  // атриум: эмблема на полу, кафе (кофемашина, витрина), столики-табуреты, лестничная клетка
  b.cyl('teal', 1578, 0.004, 0, 4.2, 0.008, undefined, 4.2, 64); b.add('orange', new THREE.RingGeometry(4.2, 4.45, 72), [1578, 0.012, 0], [-Math.PI / 2, 0, 0]);
  b.box('steel', 1568.5, 1.35, 8.5, 0.5, 0.6, 0.4); b.box('glass', 1570.5, 1.3, 8.2, 1.4, 0.5, 0.3); b.box('teal', 1569.5, 2.8, 11.7, 4.2, 0.5, 0.4); b.box('dark', 1565.2, 1, 11.4, 0.9, 2, 0.7);
  for (const [x, z] of [[1573, 6.2], [1574.4, 8.6]]) for (const [dx, dz] of [[0.9, 0], [-0.9, 0], [0, 0.9]]) { b.cyl('rib', x + dx, 0.25, z + dz, 0.04, 0.5); b.cyl('orange', x + dx, 0.5, z + dz, 0.2, 0.05, undefined, 0.2, 16); }
  for (let i = 0; i < 10; i++) b.box('steel', 1578, 0.12 - i * 0.0001 + 0.0001, 12.6 + i * 0.32, 5.6, 0.04, 0.3); b.box('black', 1578, -0.5, 15.2, 5.8, 0.05, 1.6);
  // пост охраны: решётка оружейной, мониторы дежурного; шлюз: разметка и душ
  for (let k = 0; k < 9; k++) b.box('steel', 1594.4 + k * 0.4, 1.1, -5.12, 0.04, 2.2, 0.04); b.box('hazard', 1609, 0.01, 0, 3.6, 0.02, 0.5);
  b.cyl('steel', 1606, 2.6, -2.4, 0.03, 0.6); b.cyl('rib', 1606, 2.3, -2.4, 0.18, 0.06, undefined, 0.1);
  // жилой ярус: двери-шторки, коврики; сад — фитолампы; клуб — экран; класс — доска мелом
  for (const r of ROOMS2) b.box('orange', r.door, 0.008, r.side === 'n' ? -2.8 : 2.8, 1.4, 0.016, 0.9);
  // лестницы между ярусами: проём в торцевой стене, за ним уходящие в темноту ступени
  for (const [x, z, axis, dir, down] of STAIRS) {
    const X = axis === 'x', B = (m: Mat, a: number, y: number, depth: number, w: number, h: number, d: number) => b.box(m, x + (X ? a : depth), y, z + (X ? depth : a), X ? w : d, h, X ? d : w);
    B('black', 0, 1.3, dir * 0.27, 2.2, 2.6, 0.02); B('hazard', 0, 2.68, dir * 0.28, 2.5, 0.16, 0.04); for (const k of [-1.18, 1.18]) B('hazard', k, 1.3, dir * 0.28, 0.14, 2.6, 0.04);
    for (let i = 0; i < 5; i++) B('steel', 0, down ? 0.02 - i * 0.22 : 0.12 + i * 0.22, dir * (0.45 + i * 0.3) - dir * 0.6, 2, 0.06, 0.3);
  }
  // технический ярус: трубы под потолком, пульт реактора, цистерны водоочистки связаны трубами
  b.pipe('pipe', 1715, -1.4, 1755, -1.4, 3.8, 0.14); b.pipe('copper', 1715, 1.5, 1755, 1.5, 3.6, 0.08); b.pipe('orange', 1738, -6.5, 1742.5, -6.5, 2.6, 0.09);
  b.pipe('pipe', 1624, -1.6, 1702, -1.6, 3.9, 0.1); b.pipe('copper', 1564, -11.6, 1592, -11.6, 6, 0.08);
}

/** Обжитость: у каждого жилого блока свой характер; атриум — громкоговорители и часы; внизу — кабели и инструмент */
function decor(b: Build) {
  const P = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3) => b.box(m, x, y, z, w, h, d, rot);
  for (const r of LIVING156) {
    const sg = r.side === 'n' ? -1 : 1, tx = r.x0 + 1.3, tz = sg * 4.0, back = r.z - sg * 0.27, top = 0.78;
    P('cloth', r.door, 0.006, sg * 6, 2.6, 0.012, 2.2); P('orange', r.door, 0.007, sg * 6, 2.2, 0.012, 1.8);   // коврик
    b.cyl('rib', tx + 0.85, 0.22, tz, 0.04, 0.44); b.cyl('wood', tx + 0.85, 0.46, tz, 0.22, 0.05, undefined, 0.22, 14);   // табурет у столика
    P('wood', r.x0 + 1.4, 1.9, back, 1.0, 0.7, 0.04); P('cream', r.x0 + 1.4, 1.9, back - sg * 0.025, 0.86, 0.56, 0.01);   // фото над койкой
    switch (r.id) {
      case 'a1': b.cyl('white', tx, top + 0.2, tz, 0.07, 0.4); b.cyl('orange', tx, top + 0.48, tz, 0, 0.16, undefined, 0.07); for (const k of [-0.6, 0, 0.6]) P(k ? 'blue' : 'yellow', r.x0 + 4 + k * 2.4, 1.5, back, 0.5, 0.36, 0.02); break;   // ракета Тёмы и рисунки
      case 'a2': P('dark', tx, top + 0.06, tz, 0.5, 0.12, 0.4); b.cyl('black', tx, top + 0.13, tz, 0.17, 0.01); for (let k = 0; k < 8; k++) P(k % 2 ? 'teal' : 'red', tx - 0.4 + k * 0.03, 0.17, tz + sg * 0.75, 0.02, 0.32, 0.32); break;   // проигрыватель Ксении
      case 'a3': for (const [dx, dz] of [[-0.25, -0.2], [0.2, 0.15], [0.25, -0.25]]) { b.cyl('orange', tx + dx, top + 0.08, tz + dz, 0.08, 0.16, undefined, 0.1); for (let k = 0; k < 6; k++) P('leaf', tx + dx, top + 0.24 + k * 0.03, tz + dz, 0.16, 0.12, 0.004, [0, k, 0.4]); } break;   // рассада Оли
      case 'a4': for (let k = 0; k < 8; k++) P(k % 3 ? 'wood' : 'red', r.x0 + 3 + (k % 4) * 0.42, 1.4 + Math.floor(k / 4) * 0.42, back, 0.32, 0.32, 0.03); P('wood', 1666.4, 0.95, -8.2, 0.6, 0.3, 0.4); P('orange', 1666.4, 1.11, -8.2, 0.62, 0.04, 0.42); break;   // значки и коробка деда Захара
      case 'v1': b.cyl('cream', 1674.2, 0.3, -7.6, 0.28, 0.6, undefined, 0.22, 10); for (const k of [-0.2, 0.2]) b.cyl('steel', tx + k, top + 0.1, tz, 0.13, 0.2, undefined, 0.13, 14); break;   // мешок муки и кастрюли Тамары
      case 'v2': P('glass', r.x1 - 1.6, 1.6, back, 0.8, 1.1, 0.03); P('orange', r.x1 - 1.6, 1.6, back - sg * 0.01, 0.9, 1.2, 0.01); for (let k = 0; k < 4; k++) P(k % 2 ? 'red' : 'cream', tx, top + 0.01 + k * 0.012, tz, 0.3, 0.01, 0.42, [0, k * 0.3, 0]); break;   // зеркало и журналы Людочки
      case 'v3': P('tech', tx, top + 0.14, tz, 0.6, 0.28, 0.32); for (let k = 0; k < 3; k++) b.cyl(k ? 'white' : 'amber', tx - 0.18 + k * 0.18, top + 0.18, tz - sg * 0.17, 0.035, 0.02, [Math.PI / 2, 0, 0]); b.cyl('steel', tx + 0.25, top + 0.6, tz, 0.01, 0.9); break;   // самодельный приёмник Юры
      case 'b1': for (let k = 0; k < 3; k++) P('dark', r.x1 - 1.8 + k * 0.3, 1.3, back, 0.06, 1.1, 0.06, [0, 0, 0.1]); P('wood', r.x1 - 1.5, 1.85, back, 1.1, 0.08, 0.1); break;   // пирамида для дубинок Дымова
      case 'b3': P('steel', tx - 0.2, top + 0.03, tz, 0.4, 0.05, 0.06, [0, 0.4, 0]); b.cyl('rust', tx + 0.2, top + 0.04, tz, 0.12, 0.06, undefined, 0.12, 8); P('red', tx, top + 0.08, tz + 0.25, 0.36, 0.16, 0.18); break;   // инструмент Щербака
      case 'b4': for (const [dx, m] of [[-0.25, 'red'], [0.2, 'blue']] as [number, Mat][]) P(m, tx + dx, top + 0.1, tz, 0.16, 0.2, 0.16); P('red', r.x0 + 1.4, 1.06, r.z - sg * 1.2, 0.95, 0.05, 1.9); break;   // кубики и второй плед близнецов
    }
  }
  // атриум: громкоговорители на колоннах (через них идёт «Последний эфир»), часы над Доской почёта
  for (const [x, z] of [[1571, -5], [1585, -5], [1571, 5], [1585, 5]]) {   // раструб широким концом к центру атриума и чуть вниз
    const l = Math.hypot(1578 - x, z), ux = (1578 - x) / l, uz = -z / l;
    b.box('rib', x + ux * 0.5, 5.4, z + uz * 0.5, 0.12, 0.12, 0.12); b.cyl('steel', x + ux * 0.8, 5.33, z + uz * 0.8, 0.07, 0.55, [0, Math.atan2(uz, -ux), Math.PI / 2 + 0.3], 0.3, 12);
  }
  b.cyl('white', 1578, 3.4, -11.43, 0.45, 0.04, [Math.PI / 2, 0, 0], 0.45, 24); b.cyl('orange', 1578, 3.4, -11.44, 0.5, 0.03, [Math.PI / 2, 0, 0], 0.5, 24); P('black', 1578, 3.5, -11.4, 0.03, 0.3, 0.01); P('black', 1578.1, 3.4, -11.4, 0.22, 0.03, 0.01);
  // коридор жилого яруса: доска объявлений, фонтанчик и кадки (только вид, без столкновений)
  P('wood', 1644, 1.5, 1.76, 1.8, 1.0, 0.04); for (let k = 0; k < 5; k++) P(k % 2 ? 'cream' : 'white', 1643.4 + k * 0.3, 1.5 + (k % 2) * 0.15, 1.73, 0.22, 0.3, 0.01, [0, 0, (k - 2) * 0.05]); P('steel', 1676, 0.5, -1.6, 0.4, 1.0, 0.25); b.cyl('steel', 1676, 1.02, -1.55, 0.12, 0.05, undefined, 0.16, 14);
  for (const [x, z] of [[1644, -1.5], [1668, -1.5], [1692, -1.5], [1652, 1.5], [1680, 1.5]]) furniture(b, { x, z, w: 0.45, d: 0.45, h: 0.7, kind: 'tub' });   // кадки у перегородок, вплотную к стене
  // медотсек — красный крест и капельница; класс — глобус; парикмахерская — кресло-колпак; клуб — проектор под потолком; спортзал — маты
  P('white', 1632, 2.1, 8.73, 1.0, 1.0, 0.02); P('red', 1632, 2.1, 8.72, 0.7, 0.22, 0.01); P('red', 1632, 2.1, 8.72, 0.22, 0.7, 0.01); b.cyl('steel', 1630.6, 0.9, 6.4, 0.015, 1.8); P('glass', 1630.6, 1.7, 6.4, 0.16, 0.24, 0.06);
  b.cyl('rib', 1634.8, 0.92, -7.9, 0.03, 0.2); b.add('blue', new THREE.SphereGeometry(0.16, 16, 12), [1634.8, 1.15, -7.9]);
  b.cyl('cream', 1674, 1.55, 8.0, 0.32, 0.4, undefined, 0.2, 18); b.cyl('steel', 1674, 1.25, 8.25, 0.02, 0.6);
  P('dark', 1686, 3.55, 3.2, 0.5, 0.3, 0.6); b.cyl('glass', 1686, 3.55, 3.5, 0.08, 0.08, [Math.PI / 2, 0, 0]); b.cyl('rib', 1686, 3.9, 3.2, 0.02, 0.5);
  P('blue', 1696, 0.03, -4.4, 2.6, 0.06, 1.4); P('teal', 1696, 0.031, -4.4, 2.2, 0.06, 1.0);
  // мастерская — тиски и щит с инструментом; склад — консервы «Купол» на полках; техтоннель — кабельные лотки
  P('steel', 1722, 1.05, 8.0, 0.26, 0.16, 0.2); P('dark', 1722, 1.17, 8.0, 0.36, 0.06, 0.08);
  P('wood', 1724, 1.9, 8.74, 2.2, 1.0, 0.03); for (let k = 0; k < 6; k++) P(k % 2 ? 'steel' : 'red', 1723.2 + k * 0.32, 1.9, 8.71, 0.05, 0.5, 0.03, [0, 0, (k % 3 - 1) * 0.3]);
  for (const sx of [1732.5, 1737.5]) for (let k = 0; k < 18; k++) b.cyl(k % 3 ? 'steel' : 'orange', sx - 1.2 + (k % 9) * 0.3, 0.9 + Math.floor(k / 9) * 0.75, 7.85, 0.07, 0.14, undefined, 0.07, 10);
  for (const z of [3.2, 5.0]) { P('rib', 1748, 3.6, z, 12, 0.08, 0.5); for (const [dz, m] of [[-0.15, 'black'], [0, 'red'], [0.15, 'black']] as [number, Mat][]) b.pipe(m, 1742.2, z + dz, 1753.8, z + dz, 3.68, 0.04, false); }
}

/** Поворотный портрет первого смотрителя (тайная дверь архива): открыт — повёрнут ребром */
function Portrait() {
  const g = useRef<THREE.Group>(null!), k = useRef(0);
  const map = useMemo(() => canvas(256, 480, c => {
    c.fillStyle = '#3a2a18'; c.fillRect(0, 0, 256, 480); c.fillStyle = '#c9a227'; c.fillRect(10, 10, 236, 460); c.fillStyle = '#2b3236'; c.fillRect(26, 26, 204, 380);
    c.fillStyle = '#1f5a66'; c.beginPath(); c.ellipse(128, 300, 80, 110, 0, Math.PI, 0); c.fill(); c.fillRect(48, 300, 160, 106);
    c.fillStyle = '#d8b48a'; c.beginPath(); c.ellipse(128, 170, 52, 64, 0, 0, 7); c.fill(); c.fillStyle = '#5a5a5a'; c.beginPath(); c.ellipse(128, 120, 54, 26, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#2b2018'; for (const x of [108, 148]) { c.beginPath(); c.arc(x, 168, 5, 0, 7); c.fill(); } c.fillRect(112, 204, 32, 4); c.fillStyle = '#e88234'; c.fillRect(110, 250, 36, 60);
    c.fillStyle = '#c9a227'; c.textAlign = 'center'; c.font = `700 26px ${FONT}`; c.fillText('ПЕРВЫЙ СМОТРИТЕЛЬ', 128, 440); c.font = `500 18px ${FONT}`; c.fillText('«ТИШИНА — ЭТО ПОРЯДОК»', 128, 462);
  }), []);
  useFrame((_, dt) => { const open = net.quest.flags.v156_portrait_open ? 1 : 0; k.current += (open - k.current) * (1 - Math.exp(-dt * 3)); g.current.rotation.y = k.current * Math.PI / 2; });
  return <group ref={g} position={[1552, 0, 0]}>
    <mesh position={[0, 1.5, 0]} material={MP().wood} raycast={noRay}><boxGeometry args={[0.22, 3, 1.6]} /></mesh>
    {[1, -1].map(s => <mesh key={s} position={[s * 0.115, 1.6, 0]} rotation-y={s * Math.PI / 2} raycast={noRay}><planeGeometry args={[1.4, 2.6]} /><meshStandardMaterial map={map} roughness={0.7} /></mesh>)}
  </group>;
}
/** Гермоворота «156»: шестерёнка откатывается в стену (на юг) */
function Gate() {
  const g = useRef<THREE.Group>(null!), k = useRef(0);
  useFrame((_, dt) => { const open = net.quest.flags.v156_gate_open ? 1 : 0; k.current += (open - k.current) * (1 - Math.exp(-dt * 0.8)); g.current.position.z = k.current * 3.8; g.current.rotation.x = -k.current * Math.PI * 1.2; });
  return <group position={[1612, 2.1, 0]}><group ref={g}>
    <mesh rotation-z={Math.PI / 2} material={MP().doorLeaf} raycast={noRay}><cylinderGeometry args={[2, 2, 0.55, 12]} /></mesh>
    <mesh position-x={-0.3} rotation-z={Math.PI / 2} material={MP().orange} raycast={noRay}><cylinderGeometry args={[1.3, 1.3, 0.04, 12]} /></mesh>
    <mesh position-x={-0.33} rotation-y={-Math.PI / 2} raycast={noRay}><planeGeometry args={[1.4, 0.7]} /><meshStandardMaterial map={useMemo(() => canvas(256, 128, c => { c.fillStyle = '#1f5a66'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#ffd7a3'; c.textAlign = 'center'; c.font = `700 96px ${FONT}`; c.fillText('156', 128, 100); }), [])} /></mesh>
  </group></group>;
}
/** Доска почёта: двенадцать рамок, три — пустые, пока их не вернут */
function Board() {
  const v = useVaultsState(), restored = v?.v156.restoredPortraits ?? [], key = restored.slice().sort().join(',');
  const map = useMemo(() => canvas(1024, 440, c => {
    c.fillStyle = '#5a3a22'; c.fillRect(0, 0, 1024, 440); c.fillStyle = '#e88234'; c.textAlign = 'center'; c.font = `700 52px ${FONT}`; c.fillText('ДОСКА ПОЧЁТА · УБЕЖИЩЕ 156', 512, 60);
    const empty = ['lapina', 'vetrov', 'garanin'].map(id => !key.split(',').includes(id));
    for (let i = 0; i < 12; i++) {
      const x = 40 + (i % 6) * 162, y = 90 + Math.floor(i / 6) * 170, hole = i === 3 ? empty[0] : i === 7 ? empty[1] : i === 10 ? empty[2] : false;
      c.fillStyle = '#c9a227'; c.fillRect(x, y, 136, 150); c.fillStyle = hole ? '#111' : '#d9cfb8'; c.fillRect(x + 8, y + 8, 120, 134);
      if (!hole) { c.fillStyle = '#1f5a66'; c.beginPath(); c.ellipse(x + 68, y + 130, 46, 40, 0, Math.PI, 0); c.fill(); c.fillStyle = '#d8b48a'; c.beginPath(); c.arc(x + 68, y + 62, 26, 0, 7); c.fill(); }
      else { c.strokeStyle = '#444'; c.lineWidth = 2; c.strokeRect(x + 20, y + 20, 96, 110); }
    }
  }), [key]);
  return <mesh position={[1578, 1.7, -11.44]} raycast={noRay}><planeGeometry args={[5.8, 2.5]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh>;
}
/** Лампа «ЭФИР» над пультом радиорубки и динамики атриума: горят, пока идёт живой эфир */
function OnAir() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#102010', emissive: '#40ff70', emissiveIntensity: 0 }), []);
  useFrame(({ clock }) => { mat.emissiveIntensity = net.quest.flags.v156_news ? 1.6 + Math.sin(clock.elapsedTime * 4) * 0.4 : 0.05; });
  return <>{[[1554.3, 2.4, 7.6], [1578, 5.8, -11.69], [1564.31, 5.4, 0]].map((p, i) => <mesh key={i} position={p as V3} rotation-y={i === 2 ? Math.PI / 2 : 0} material={mat} raycast={noRay}><boxGeometry args={i ? [0.9, 0.3, 0.12] : [0.6, 0.2, 0.6]} /></mesh>)}</>;
}
/** Невидимые простые коробки для лучей камеры и выстрелов (как Colliders в Vault.tsx) */
function Colliders156() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    const out = V156_BOXES.map(b => add(b.x, Math.min(b.h, 6.5) / 2, b.z, b.w, Math.min(b.h, 6.5), b.d));
    for (const [x0, x1, z0, z1] of RECTS) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; out.push(add(cx, ceil156(cx, cz) + 0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5), add(cx, -0.1, cz, x1 - x0 + 0.5, 0.2, z1 - z0 + 0.5)); }
    return out;
  }, []);
  return <group name="colliders156">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
/** Жители 156: только с уровня 6 (вышедшие наружу — Surface) */
function Dwellers156() {
  const list = useMemo(() => NPCS.filter(n => n.look && levelAt(n.x) === 6), []);
  return <>{list.map(n => <Gate156Npc key={n.id} id={n.id} />)}</>;
}
function Gate156Npc({ id }: { id: string }) {
  const n = NPCS.find(x => x.id === id)!, g = useRef<THREE.Group>(null!);
  useFrame(() => { const f = net.quest.flags; g.current.visible = (!n.show || !!f[n.show]) && (!n.gone || !f[n.gone]); });
  return <group ref={g}><SNpc n={n} /></group>;
}

/** Всё Убежище 156 (внутри OnLevel 6): заодно держит столкновения портрета и ворот в такт флагам */
export function Vault156() {
  useFrame(() => { const f = net.quest.flags; setV156Doors(!!f.v156_portrait_open, !!f.v156_gate_open); });
  const tier = useRef<THREE.Group[]>([]);
  useFrame(() => { const t = V156.tier(net.me.x); tier.current.forEach((g, i) => { if (g) g.visible = i + 1 === t; }); });
  return <group name="vault156">
    <Static make={make156} top={4.4} />
    <Colliders156 />
    <group ref={g => { if (g) tier.current[0] = g; }}>
      <Portrait /><Gate /><Board /><OnAir />
      <Stencil text="156" pos={[1578, 0.03, 0]} w={3} h={2.2} color="#e88234" />
      <Stencil text="ТИШИНА — ЭТО ПОРЯДОК" pos={[1578, 5.2, 11.72]} rot={[0, Math.PI, 0]} w={8} h={0.8} color="#e88234" />
      <Stencil text="ЖИЛОЙ ЯРУС ↓" pos={[1578, 3.0, 11.7]} rot={[0, Math.PI, 0]} w={3} h={0.5} color="#ffd7a3" />
      <Stencil text="ПОСТ · ШЛЮЗ" pos={[1589.5, 0.03, 0]} rot={[-Math.PI / 2, 0, -Math.PI / 2]} w={2.6} h={0.5} arrow={1} />
      <Stencil text="КАБИНЕТ СМОТРИТЕЛЯ" pos={[1564.3, 3, 0]} rot={[0, Math.PI / 2, 0]} w={3} h={0.4} color="#ffd7a3" />
      <Stencil text="РАДИОРУБКА" pos={[1564.3, 2.4, 8]} rot={[0, Math.PI / 2, 0]} w={1.8} h={0.36} color="#ffd7a3" />
      <Stencil text="АРХИВ" pos={[1541.3, 3.6, 0]} rot={[0, Math.PI / 2, 0]} w={1.4} h={0.4} color="#c9bfa6" />
      <Screen pos={[1554.82, 1.25, 7.6]} rot={[0, Math.PI / 2, -0.3]} w={0.7} h={0.4} kind={1} color="#7fffb0" />
      <Poster pos={[1591.7, 2.2, -8]} rot={-Math.PI / 2} kind={2} s={1.3} /><Poster pos={[1564.3, 2.2, -8]} rot={Math.PI / 2} kind={0} s={1.3} />
    </group>
    <group ref={g => { if (g) tier.current[1] = g; }}>
      {ROOMS2.map(r => <Stencil key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.05, r.side === 'n' ? -1.72 : 1.72]} rot={[0, r.side === 'n' ? 0 : Math.PI, 0]} w={Math.min(5, 0.42 * r.name.length)} h={0.42} color="#ffd7a3" />)}
      <Stencil text="АТРИУМ ↑" pos={[1625.6, 0.03, 0]} rot={[-Math.PI / 2, 0, Math.PI / 2]} w={2} h={0.5} />
      <Stencil text="ТЕХЯРУС ↓" pos={[1700.6, 0.03, 0]} rot={[-Math.PI / 2, 0, -Math.PI / 2]} w={2} h={0.5} />
      <Poster pos={[1648, 2.2, -2.27]} kind={1} s={1.1} /><Poster pos={[1676, 2.2, 2.27]} rot={Math.PI} kind={3} s={1.1} />
    </group>
    <group ref={g => { if (g) tier.current[2] = g; }}>
      {ROOMS3.map(r => <Stencil key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.05, r.side === 'n' ? -1.72 : 1.72]} rot={[0, r.side === 'n' ? 0 : Math.PI, 0]} w={Math.min(5, 0.42 * r.name.length)} h={0.42} color="#ffd7a3" />)}
      <Stencil text="ЖИЛОЙ ЯРУС ↑" pos={[1716.6, 0.03, 0]} rot={[-Math.PI / 2, 0, Math.PI / 2]} w={2.4} h={0.5} />
      <ReactorGlow />
    </group>
    <Dwellers156 />
  </group>;
}
function ReactorGlow() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a2a30', emissive: '#4fe0d0', emissiveIntensity: 1.6 }), []);
  useFrame(({ clock }) => { mat.emissiveIntensity = 1.4 + Math.sin(clock.elapsedTime * 1.3) * 0.3; });
  return <mesh position={[1726, 2.6, -7.5]} material={mat} raycast={noRay}><cylinderGeometry args={[1.1, 1.1, 2.2, 24]} /></mesh>;
}
