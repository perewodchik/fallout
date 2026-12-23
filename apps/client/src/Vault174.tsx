// Убежище 174 «Долгий Счёт» (уровень 11, x 3500–3620): вид. Стены, точки E и люди — packages/shared/src/vaults/v174.ts, механики — Vault174.ts на сервере.
// Больничный серо-зелёный: шлюз, Зал Счёта с барабанами во всю стену, кабинет, медблок, архив «Пера», столовая, школа, оранжерея, ячейки,
// водоочистка с «фильтр-сердцем», генераторная, склад НЗ и тёмный ярус «Д» за фальш-стеной.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BENCHES174, BLOCKS174, CELLS174, CRACK174, DOORS174, NZ_DOOR, ROOMS174, V174, V174_BOXES, V174_DWELLERS, ceil174, setV174, setFort, NPCS, levelAt, type Box, type Npc } from '@db/shared';
import { net } from './net';
import { lampOf } from './lights';
import { Build, MP, Static, Stencil, Poster, doorway, tube, wall, type Mat, type Style } from './Vault';
import { PAL } from './style/palette';
import { on } from './Points';
import { pic } from './Vault163';
import { SNpc } from './Surface';
import { VaultSign } from './VaultSign';
import { useVaultsState } from './VaultsExtra';

const noRay = () => {}, H = Math.PI / 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const CLEAN: Style = { h: 4, low: 'green', up: 'cream', rib: 4, dado: 1.3, door: 2.7 }, TECH: Style = { h: 4, low: 'tech', up: 'tech', rib: 2.6, dado: 1, door: 2.9 }, DECK: Style = { h: 3, low: 'concrete', up: 'concrete', rib: 4, dado: 0.8, door: 2.4 };
const styleAt = (x: number): Style => x > 3606.3 ? DECK : x > 3580.3 ? TECH : CLEAN;
const FLOOR: Record<string, Mat> = { lock: 'floorTech', hall: 'tile', corr: 'checker', office: 'lino', med: 'kafel', arch: 'wood', guest: 'lino', mess: 'checker', school: 'wood', green: 'soil', water: 'floorTech', gen: 'grate', nz: 'concrete', deck: 'concrete' };
/** Высота стены — по самому высокому помещению, которого она касается */
const overH = (w: Box) => { const X = w.w >= w.d, n = Math.max(1, Math.round((X ? w.w : w.d) / 2)); let h = 0; for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * ((X ? w.w : w.d) - 0.8); for (const s of [-0.7, 0.7]) h = Math.max(h, ceil174(w.x + (X ? a : s), w.z + (X ? s : a))); } return h; };

function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, top = (m: Mat) => b.box(m, x, h - 0.03, z, w + 0.06, 0.06, d + 0.06), k = f.kind as string;
  switch (k) {
    case 'frame': { const s = Math.sign(z); b.box('steel', x, 0.06, z, w, 0.12, d); for (const q of [-1, 1]) b.box('rib', x + q * (w / 2 - 0.06), h / 2, z, 0.12, h, d); b.box('rib', x, h, z, w, 0.14, d); b.box('mint', x, h / 2, z + s * 0.44, w - 0.2, h - 0.3, 0.06); for (const q of [-0.6, 0, 0.6]) b.cyl('copper', x + q, h - 0.18, z, 0.09, 0.14, undefined, 0.03); b.box('lampG', x, h + 0.12, z - s * 0.4, 0.5, 0.1, 0.05); break; }
    case 'bench2': b.box('wood', x, 0.46, z, w, 0.08, d); b.box('wood', x - w / 2 + 0.05, 0.85, z, 0.07, 0.5, d); for (const q of [-0.46, 0, 0.46]) { b.box('rib', x, 0.22, z + q * d, w - 0.1, 0.44, 0.08); b.box('rib', x - w / 2 + 0.05, 0.7, z + q * d, 0.06, 0.8, 0.08); } break;
    case 'prop': b.box('wood', x, 0.1, z, w, 0.2, d); for (const s of [-1, 1]) b.box('wood', x, h / 2, z + s * 0.36, 0.14, h, 0.1); b.box('wood', x, h, z, 0.18, 0.14, d + 0.2); b.cyl('gold', x, 1.68, z, 0.3, 0.5, undefined, 0.14, 24); b.torus('gold', x, 1.44, z, 0.3, 0.035, [H, 0, 0]); b.sphere('dark', x, 1.38, z, 0.07); b.cyl('cloth', x, 1.05, z, 0.015, 0.6); break;
    case 'mailbox': b.box('red', x, 0.95, z, w * 0.8, 0.7, d * 0.8); b.box('rib', x, 0.3, z, 0.12, 0.6, 0.12); b.box('black', x + w * 0.41, 1.12, z, 0.02, 0.05, 0.5); break;
    case 'tub': b.cyl('cream', x, 0.32, z, 0.3, 0.64, undefined, 0.42); b.cyl('wood', x, 1.1, z, 0.04, 1); for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; b.box('leaf', x + Math.sin(a) * 0.36, 1.6 - (i % 2) * 0.12, z + Math.cos(a) * 0.36, 0.14, 0.02, 0.85, [0.5, a, 0]); } break;
    case 'desk': {
      // Двухтумбовый стол с ящиками и выдвижными ручками вместо глухого куба
      top('mint');
      const X = w >= d;
      if (Math.max(w, d) >= 1.3) {
        const pedW = X ? Math.min(0.46, w * 0.28) : w - 0.1;
        const pedD = X ? d - 0.12 : Math.min(0.46, d * 0.28);
        for (const s of [-1, 1]) {
          const px = X ? x + s * (w / 2 - pedW / 2 - 0.04) : x;
          const pz = X ? z : z + s * (d / 2 - pedD / 2 - 0.04);
          b.box('wood', px, (h - 0.06) / 2, pz, pedW, h - 0.06, pedD);
          for (const dy of [0.22, 0.46]) b.box('steel', px, dy, pz + (X ? pedD / 2 + 0.01 : 0), X ? pedW * 0.45 : 0.02, 0.025, X ? 0.02 : pedD * 0.45);
        }
        b.box('wood', x, h * 0.56, z, X ? w - 2 * pedW - 0.08 : 0.06, h * 0.6, X ? 0.06 : d - 2 * pedD - 0.08);
      } else {
        b.box('wood', x, h - 0.14, z, w - 0.08, 0.16, d - 0.08);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box('rib', x + sx * (w / 2 - 0.07), (h - 0.06) / 2, z + sz * (d / 2 - 0.07), 0.055, h - 0.06, 0.055);
      }
      break;
    }
    case 'terminal': {
      const s = x < 3560 ? 1 : -1;
      b.box('tech', x, h * 0.34, z, w, h * 0.68, d);
      b.box('rib', x, h * 0.68, z, w + 0.04, 0.05, d + 0.04);
      b.box('cream', x - s * 0.04, h * 0.84, z, w * 0.72, h * 0.36, d * 0.72);
      b.box('black', x + s * w * 0.34, h * 0.85, z, 0.03, h * 0.24, d * 0.54);
      b.box('lampG', x + s * w * 0.36, h * 0.85, z, 0.015, 0.035, d * 0.44);
      b.box('dark', x + s * w * 0.36, h * 0.71, z, 0.24, 0.05, d * 0.56, [0, 0, -s * 0.22]);
      break;
    }
    case 'safe': {
      b.box('dark', x, h / 2, z, w, h, d);
      b.box('rib', x, h / 2, z + d / 2 + 0.01, w - 0.08, h - 0.08, 0.03);
      b.torus('steel', x, 0.75, z + d / 2 + 0.05, 0.18, 0.025);
      for (let i = 0; i < 4; i++) b.cyl('steel', x, 0.75, z + d / 2 + 0.05, 0.016, 0.34, [0, 0, i * Math.PI / 4], 0.016, 6);
      b.box('gold', x, 1.1, z + d / 2 + 0.03, 0.3, 0.08, 0.025);
      break;
    }
    case 'pillar': b.cyl('rib', x, h / 2, z, 0.16, h, undefined, 0.16, 18); b.cyl('copper', x, 1.5, z, 0.22, 0.3); b.box('dark', x + 0.2, 1.5, z, 0.2, 0.16, 0.26); for (const s of [-1, 1]) b.cyl('steel', x, 1.4, z + s * 0.32, 0.025, 0.34, [H, 0, 0]); break;
    case 'locker': {
      const m: Mat = z > 0 && x > 3590 ? 'blue' : 'mint', X = w >= d;
      b.box(m, x, h / 2, z, w, h, d);
      b.box('rib', x, h - 0.05, z, w + 0.04, 0.07, d + 0.04);
      b.box('dark', x, 0.05, z, w - 0.02, 0.1, d - 0.02);
      // створки, жалюзи и ручки
      const n = Math.max(2, Math.round((X ? w : d) / 0.55));
      for (let i = 1; i < n; i++) {
        const a = -0.5 + i / n;
        b.box('dark', x + (X ? a * w : 0), h / 2, z + (X ? 0 : a * d), X ? 0.02 : w + 0.015, h - 0.24, X ? d + 0.015 : 0.02);
      }
      for (let i = 0; i < n; i++) {
        const a = -0.5 + (i + 0.5) / n;
        b.box('steel', x + (X ? a * w : 0), h * 0.56, z + (X ? 0 : a * d), X ? 0.03 : w + 0.04, 0.14, X ? d + 0.04 : 0.03);
        b.box('dark', x + (X ? a * w : 0), h - 0.24, z + (X ? 0 : a * d), X ? 0.22 : w + 0.02, 0.08, X ? d + 0.02 : 0.22);
      }
      break;
    }
    case 'bed': for (const y of h > 1.5 ? [0.35, 1.35] : [0.35]) { b.box('rib', x, y - 0.08, z, w, 0.08, d); b.box('white', x, y + 0.04, z, w - 0.06, 0.16, d - 0.06); b.box('green', x, y + 0.12, z - d * 0.12, w - 0.02, 0.06, d * 0.6); b.box('cloth', x, y + 0.16, z + d * 0.36, w - 0.3, 0.1, 0.34); } if (h > 1.5) for (const p of [-1, 1]) for (const q of [-1, 1]) b.cyl('rib', x + p * (w / 2 - 0.04), 0.85, z + q * (d / 2 - 0.04), 0.03, 1.7); break;
    case 'shelf': { const X = w > d, L = X ? w : d; b.box('wood', x, h / 2, z, X ? w : 0.06, h, X ? 0.06 : d); for (const q of [-1, 1]) b.box('wood', x + (X ? q * L / 2 : 0), h / 2, z + (X ? 0 : q * L / 2), X ? 0.08 : w, h, X ? d : 0.08); for (let r = 0; r < 6; r++) { const y = 0.12 + r * 0.56; b.box('wood', x, y, z, w, 0.05, d); for (let i = 0; i < L / 0.17; i++) for (const s of [-1, 1]) { const a = -L / 2 + 0.15 + i * 0.17, hh = 0.36 + hash(i, r) * 0.08; if (a < L / 2 - 0.1) b.box((['green', 'wine', 'wood', 'blue'] as Mat[])[r % 4], x + (X ? a : s * 0.26), y + 0.03 + hh / 2, z + (X ? s * 0.24 : a), X ? 0.14 : 0.3, hh, X ? 0.3 : 0.14); } } break; }
    case 'counter': b.box('green', x, h / 2, z, w, h, d); top('steel'); b.box('glass', x, 1.6, z, w, 0.9, 0.04); b.box('cream', x, 2.3, z, w, 0.5, 0.2); for (let i = 0; i < 6; i++) b.cyl('white', x - 3.6 + i * 1.4, h + 0.05, z + 0.26, 0.16, 0.05, undefined, 0.2); break;
    case 'table': b.box('mint', x, h - 0.03, z, w * 0.5, 0.06, d); for (const q of [-1, 1]) { b.box('rib', x, h / 2, z + q * (d / 2 - 0.4), 0.08, h, 0.5); b.box('wood', x + q * (w / 2 - 0.2), 0.44, z, 0.36, 0.06, d); b.box('rib', x + q * (w / 2 - 0.2), 0.2, z, 0.08, 0.4, d - 1); } for (let i = 0; i < 6; i++) b.cyl('white', x + (i % 2 ? 0.28 : -0.28), h + 0.03, z - d / 2 + 0.6 + Math.floor(i / 2) * 1.2, 0.12, 0.04, undefined, 0.15); break;
    case 'board': if (x > 3600) { for (const q of [-1, 0, 1]) b.box('wood', x + q * 0.52, 1, z, 0.5, 2, 0.08, [0, 0, q * 0.06]); b.box('steel', x, 1.1, z - 0.08, 1.5, 0.1, 0.06); } else { b.box('wood', x, h / 2 + 0.3, z, w, h - 0.7, d); } break;
    case 'bed2': b.box('wood', x, h / 2, z, w, h, d); b.box('soil', x, h, z, w - 0.16, 0.04, d - 0.16); for (let i = 0; i < w * d * 2.4; i++) { const px = x + (hash(i, x) - 0.5) * (w - 0.4), pz = z + (hash(x, i) - 0.5) * (d - 0.4); if (i % 3) { b.box('leaf', px, h + 0.16, pz, 0.26, 0.02, 0.12, [0.5, i, 0.3]); b.box('leaf', px, h + 0.2, pz, 0.12, 0.02, 0.26, [-0.4, i, 0]); } else { b.cyl('cream', px, h + 0.1, pz, 0.03, 0.18); b.sphere('orange', px, h + 0.2, pz, 0.07); } } break;
    case 'cage': b.box('wood', x, 0.3, z, w, 0.6, d); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.cyl('steel', x - w / 2 + i * w / 8, 0.8, z + s * d / 2, 0.012, 0.45); b.box('wood', x, 1.03, z, w, 0.05, d); for (const [q, r] of [[-0.3, 0.1], [0.1, -0.15], [0.4, 0.15]]) { b.sphere('white', x + q, 0.7, z + r, 0.11); b.sphere('white', x + q - 0.1, 0.78, z + r, 0.07); for (const s of [-1, 1]) b.box('white', x + q - 0.1, 0.9, z + r + s * 0.03, 0.03, 0.14, 0.02); } break;
    case 'core': {   // «фильтр-сердце»: лежачий цилиндр; сверху окошко (Heart)
      b.box('concrete', x, 0.25, z, w, 0.5, d); b.cyl('pipe', x, 1.9, z, 1.35, w - 1, [0, 0, H], 1.35, 32); for (const q of [-2.4, -1.5, 1.5, 2.4]) b.torus('rib', x + q, 1.9, z, 1.37, 0.07, [0, H, 0]); for (const s of [-1, 1]) { b.cyl('copper', x + s * 2.7, 1.9, z, 0.5, 0.5, [0, 0, H]); b.pipe('copper', x + s * 2.9, z, x + s * 2.9, -11, 1.9, 0.14); }
      for (const q of [-2, 0, 2]) { b.box('tech', x + q, 0.95, z + 1.75, 1.2, 1.5, 0.5); b.box('dark', x + q, 1.05, z + 2.02, 0.9, 0.9, 0.04); for (const s of [-1, 1]) b.cyl('steel', x + q + s * 0.3, 1.05, z + 2.07, 0.03, 0.5); } break;
    }
    case 'tank': b.cyl('pipe', x, h / 2, z, w / 2 - 0.05, h, undefined, w / 2 - 0.05, 28); for (const y of [0.5, h / 2, h - 0.5]) b.torus('rib', x, y, z, w / 2, 0.05, [H, 0, 0]); b.box('cream', x, h / 2, z + w / 2, 0.7, 0.5, 0.03); break;
    case 'valve': b.box('tech', x, h / 2, z, w, h, d); b.box('hazard', x, h + 0.02, z, w, 0.06, d); b.cyl('steel', x, 1.05, z - d / 2 - 0.1, 0.04, 0.2, [H, 0, 0]); break;
    case 'turbine': b.box('rib', x, 0.25, z, w, 0.5, d); b.cyl('green', x, 1.05, z, 0.75, w * 0.9, [0, 0, H], 0.75, 24); for (let i = 0; i < 5; i++) b.torus('dark', x - w * 0.36 + i * w * 0.18, 1.05, z, 0.77, 0.03, [0, H, 0]); break;
    case 'server': b.box('dark', x, h / 2, z, w, h, d); for (let i = 0; i < 12; i++) b.box(i % 4 ? 'grow' : 'amber', x - w / 2 - 0.01, 0.5 + (i % 4) * 0.4, z - 0.8 + Math.floor(i / 4) * 0.8, 0.02, 0.05, 0.3); break;
    case 'crate': b.box(x < 3520 ? 'shutter' : 'crateBox', x, h / 2, z, w, h, d); if (w > 2) { b.box('crateBox', x + 0.3, h + 0.35, z, w * 0.6, 0.7, d * 0.8, [0, 0.12, 0]); for (const s of [-0.8, 0.8]) b.box('steel', x + s, h / 2, z, 0.08, h + 0.02, d + 0.02); } break;
    case 'rug': {   // детская постель: тюфяк, пустая подушка, одеяло укрыто с головой; рядом то, что поставили сами, — ботиночки, кружка, игрушка
      const o = on(b, x, z, (hash(x, 1) - 0.5) * 0.16), i = Math.round((x - 3609) / 2.4); o.box('burlap', 0, 0.05, 0, w - 0.1, 0.1, d).box('cream', 0, 0.13, -0.58, 0.5, 0.07, 0.28, [0, 0.1, 0]);
      const g = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, H); g.scale(0.34, 0.2, 0.62); b.add((['navy', 'wine', 'green'] as Mat[])[i % 3], g, [x, 0.095, z + 0.12]); o.box((['navy', 'wine', 'green'] as Mat[])[i % 3], 0, 0.107, 0.14, 0.84, 0.014, 1.2); o.box('cream', 0, 0.118, -0.4, 0.84, 0.012, 0.12);
      for (const s of [-1, 1]) o.box('leather', 0.62 + s * 0.055, 0.035, 0.62, 0.075, 0.07, 0.17, [0, s * 0.12, 0]).box('leather', 0.62 + s * 0.055, 0.09, 0.67, 0.07, 0.07, 0.07);
      o.cyl('white', 0.64, 0.045, -0.5, 0.04, 0.09, undefined, 0.045); b.torus('white', x + 0.7, 0.05, z - 0.5, 0.025, 0.007);
      if (i === 0) { o.ball('sand', -0.3, 0.2, -0.5, 0.075).ball('sand', -0.3, 0.31, -0.5, 0.055); for (const s of [-1, 1]) o.ball('sand', -0.3 + s * 0.045, 0.36, -0.5, 0.022); }   // мишка
      else if (i === 1) { o.box('red', -0.62, 0.07, 0.1, 0.12, 0.08, 0.24).box('cream', -0.62, 0.13, 0.05, 0.1, 0.06, 0.1); for (const s of [-1, 1]) for (const q of [-1, 1]) o.cyl('dark', -0.62 + s * 0.065, 0.03, 0.1 + q * 0.07, 0.03, 0.02, [0, 0, H]); }   // машинка
      else for (let k = 0; k < 4; k++) o.box((['red', 'yellow', 'blue', 'green'] as Mat[])[k], -0.62 + (k % 2) * 0.13 - (k === 3 ? 0.07 : 0), k === 3 ? 0.15 : 0.05, 0.1 + (k === 2 ? 0.14 : 0), 0.1, 0.1, 0.1, [0, k * 0.4, 0]);   // кубики
      break;
    }
    case 'chest': b.box('wood', x, 0.3, z, w, 0.6, d); b.cyl('wood', x, 0.6, z, d / 2, w, [0, 0, H], d / 2, 16); for (const s of [-0.5, 0.5]) b.box('rust', x + s, 0.5, z, 0.08, 1, d + 0.04); break;
    default: b.box('tech', x, h / 2, z, w, h, d);
  }
}
function make174(b: Build) {
  for (const w of V174_BOXES) if (w.kind === 'wall') if (w.x > 3606.3) { b.box('slab', w.x, 1.5, w.z, w.w, 3, w.d); b.box('rust', w.x, 0.5, w.z, w.w + (w.w < 1 ? 0.06 : 0), 0.04, w.d + (w.d < 1 ? 0.06 : 0)); } else wall(b, w, { ...styleAt(w.x), h: overH(w) });
  for (const [x, z, w, a] of DOORS174) { const s = styleAt(x); doorway(b, x, z, w, a, { ...s, h: overH({ x, z, w: a === 'x' ? w : 0.5, d: a === 'x' ? 0.5 : w, h: 1 } as Box) }); }
  for (const r of ROOMS174) { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0; b.box(FLOOR[r.id] ?? 'tile', cx, -0.05, cz, w + 0.5, 0.1, d + 0.5, undefined, 1.4); b.box(r.id === 'deck' ? 'concrete' : 'ceil', cx, r.h + 0.08, cz, w + 0.5, 0.16, d + 0.5); if (r.id !== 'deck') for (let i = 0, n = Math.max(1, Math.round(w / 6)); i < n; i++) tube(b, r.x0 + (i + 0.5) * w / n, r.h - 0.06, cz, 1.5, true, r.x0 >= 3580 ? 'cold' : 'lamp'); }
  for (const f of V174_BOXES) if (f.kind !== 'wall') furniture(b, f);
  decor(b);
}
/** Табличка комнаты: щиток перед рёбрами стены — на самой стене буквы закрывала рама двери */
const SIGNS = ROOMS174.filter(r => !['lock', 'hall', 'corr', 'water', 'gen', 'nz', 'deck'].includes(r.id)).map(r => { const n = r.z0 < 0, cell = CELLS174.some(c => c[0] === r.id), name = cell ? r.name.slice(7) : r.name; return { id: r.id, text: name.toUpperCase(), x: (r.x0 + r.x1) / 2, n, z: (r.x0 < 3540 ? 11.75 : 1.75) * (n ? -1 : 1), w: Math.min(4.6, 0.26 * r.name.length) }; });
function decor(b: Build) {
  const P = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, r?: [number, number, number]) => b.box(m, x, y, z, w, h, d, r);
  // шлюз: гермодверь изнутри, шланги, щётки
  b.cyl('steel', 3502.32, 1.75, 0, 1.6, 0.2, [0, 0, H], 1.6, 32); b.torus('hazard', 3502.45, 1.75, 0, 1.62, 0.1, [0, H, 0]); b.cyl('red', 3502.5, 1.75, 0, 0.35, 0.12, [0, 0, H]); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.cyl('rib', 3502.5, 1.75 + Math.sin(a) * 0.8, Math.cos(a) * 0.8, 0.05, 1.1, [a, 0, 0]); }
  P('hazard', 3507, 0.012, 0, 2.4, 0.024, 4); P('floorTech', 3507, 0.016, 0, 2.1, 0.028, 3.7); for (const s of [-1, 1]) b.torus('orange', 3504.4, 1.5, s * 3.65, 0.35, 0.05); for (let i = 0; i < 4; i++) b.cyl('wood', 3509 + i * 0.16, 1.1, -3.6, 0.02, 2, [0.1, 0, 0]);
  // зал: дорожка к счётчику, балки, короб счётчика, лампы
  P('carpetR', 3525.6, 0.01, 0, 26.6, 0.02, 2); for (const x of [3516, 3522, 3528, 3534]) { P('cream', x, 6.8, 0, 0.4, 0.4, 23.6); for (const z of [-6, 6]) { b.cyl('dark', x + 3, 6, z, 0.02, 2); b.cyl('green', x + 3, 5, z, 0.5, 0.24, undefined, 0.16, 24); b.cyl('lamp', x + 3, 4.88, z, 0.42, 0.03, undefined, 0.42, 24); } }
  P('dark', 3539.45, 5, 0, 0.5, 3.1, 15); for (const s of [-1, 1]) { P('gold', 3539.1, 5, s * 7.6, 0.5, 3.5, 0.24); P('wood', 3538.9, 3.36, s * 4.6, 0.7, 0.16, 6); } P('gold', 3539.1, 6.66, 0, 0.5, 0.2, 15.4); for (const z of [-4.35, -1.45, 1.45, 4.35]) P('gold', 3538.6, 5, z, 0.2, 2.9, 0.1);
  for (let i = 0; i < 14; i++) { const s = i < 7 ? -1 : 1, x = 3514.6 + (i % 7) * 3.8; if ((i % 7 === 1 || i % 7 === 5)) continue; P('wood', x, 2.5, s * 11.7, 0.8, 1, 0.05); }   // рамы портретов, сами портреты — Portraits
  for (const [x, z] of BENCHES174) P('mint', x + 0.1, 0.52, z + (hash(x, z) - 0.5) * 5, 0.3, 0.04, 0.24);
  // кабинет: карта, рамка «Устава», лампа, графин
  P('wood', 3520, 2.1, -20.7, 3, 1.5, 0.06); P('sand', 3520, 2.1, -20.66, 2.8, 1.3, 0.04); for (let i = 0; i < 8; i++) P(i % 3 ? 'green' : 'teal', 3518.9 + i * 0.3, 2 + hash(i, 1) * 0.5 - 0.25, -20.63, 0.2, 0.12, 0.02, [0, 0, hash(i, 2) * 3]);
  b.cyl('gold', 3519.1, 0.85, -18, 0.12, 0.05); b.cyl('steel', 3519.1, 1.05, -18, 0.015, 0.4); b.cyl('lampG', 3519.1, 1.28, -18, 0.2, 0.14, undefined, 0.09); b.cyl('amber', 3520.9, 0.95, -18.2, 0.08, 0.24, undefined, 0.05); P('white', 3520, 0.82, -17.8, 0.4, 0.02, 0.3); const c = on(b, 3520, -19.2, 0); c.box('wine', 0, 0.5, -0.5, 0.6, 0.1, 0.5).box('wine', 0, 1, -0.75, 0.6, 0.9, 0.08);
  // медблок: ширма, микроскоп, банки
  P('mint', 3529.5, 1, -18.6, 0.05, 1.8, 2.2); b.cyl('dark', 3536.8, 0.95, -14.6, 0.12, 0.06); b.cyl('steel', 3536.8, 1.12, -14.6, 0.05, 0.34, [0.3, 0, 0]); for (let i = 0; i < 7; i++) b.cyl(i % 2 ? 'glass' : 'mint', 3537, 0.98, -15.5 + i * 0.12, 0.045, 0.2); P('red', 3532, 2.6, -20.7, 0.7, 0.2, 0.04); P('red', 3532, 2.6, -20.7, 0.2, 0.7, 0.04);
  // гостевая: доска с шашками
  for (let i = 0; i < 64; i++) P((i + (i >> 3)) % 2 ? 'dark' : 'cream', 3533.72 + (i % 8) * 0.08, 0.775, 15.12 + (i >> 3) * 0.08, 0.08, 0.02, 0.08); for (let i = 0; i < 11; i++) b.cyl(i % 2 ? 'red' : 'white', 3533.72 + (i * 3 % 8) * 0.08, 0.8, 15.12 + (i * 5 % 8) * 0.08, 0.03, 0.02); for (const s of [-1, 1]) { b.cyl('wood', 3534 + s, 0.24, 15.4, 0.17, 0.48); b.cyl('mint', 3534 + s, 0.5, 15.4, 0.2, 0.05); }
  // коридор: трубы, номера; школа: стулья; ячейки: мелочи
  b.pipe('pipe', 3541, -1.6, 3579.6, -1.6, 3.3, 0.1); b.pipe('copper', 3541, 1.65, 3579.6, 1.65, 3.35, 0.06); for (const x of [3557.4, 3560, 3562.8]) for (const z of [-7.6, -5]) { P('wood', x, 0.4, z + 0.7, 0.4, 0.05, 0.36); P('wood', x, 0.65, z + 0.88, 0.4, 0.4, 0.04); P('rib', x, 0.2, z + 0.7, 0.3, 0.4, 0.04); P('white', x + 0.2, 0.69, z, 0.3, 0.02, 0.22, [0, 0.2, 0]); }
  // №4 Сыч: склянки, весы, книга с закладкой, маска и халат на крюке, саквояж; №17 Варя: рюкзак, ботинки у двери, компас, банка с перьями
  for (let i = 0; i < 5; i++) b.cyl(i % 2 ? 'amber' : 'glass', 3542.5 + i * 0.12, 0.85, 8.5, 0.04, 0.16 + (i % 3) * 0.03);
  P('dark', 3543.42, 0.78, 8.3, 0.3, 0.04, 0.16); b.cyl('gold', 3543.42, 0.94, 8.3, 0.012, 0.3); P('gold', 3543.42, 1.08, 8.3, 0.32, 0.015, 0.015, [0, 0, 0.1]); for (const s of [-1, 1]) { b.cyl('gold', 3543.42 + s * 0.15, 1 + s * 0.015, 8.3, 0.003, 0.15); b.cyl('gold', 3543.42 + s * 0.15, 0.93 + s * 0.015, 8.3, 0.05, 0.012, undefined, 0.06, 14); }
  P('green', 3542.95, 0.78, 8.14, 0.3, 0.05, 0.22, [0, 0.2, 0]); P('red', 3542.98, 0.808, 8.02, 0.02, 0.006, 0.08, [0, 0.2, 0]); P('wood', 3544.1, 1.75, 8.7, 0.6, 0.08, 0.04); b.cyl('steel', 3544.1, 1.72, 8.64, 0.012, 0.1, [H, 0, 0]); P('white', 3544.1, 1.24, 8.62, 0.46, 0.92, 0.1); for (const s of [-1, 1]) P('white', 3544.1 + s * 0.27, 1.38, 8.62, 0.1, 0.6, 0.09, [0, 0, s * 0.08]); P('leather', 3542, 0.17, 6, 0.5, 0.3, 0.24, [0, 0.3, 0]); P('gold', 3542, 0.33, 6, 0.12, 0.03, 0.06, [0, 0.3, 0]);
  P('green', 3553.9, 0.24, 6, 0.4, 0.46, 0.26, [0.1, 0.4, 0]); P('burlap', 3553.9, 0.52, 6, 0.44, 0.13, 0.15, [0, 0.4, 0]); for (const s of [-1, 1]) { P('leather', 3554.6 + s * 0.08, 0.05, 2.5, 0.1, 0.1, 0.27); P('leather', 3554.6 + s * 0.08, 0.15, 2.58, 0.09, 0.14, 0.1); }
  for (let i = 0; i < 5; i++) P((['cream', 'sand', 'mint'] as Mat[])[i % 3], 3554.2 + (i % 3) * 0.6, 1.5 + Math.floor(i / 3) * 0.5 + hash(i, 2) * 0.08, 8.72, 0.42, 0.32, 0.015, [0, 0, (hash(i, 4) - 0.5) * 0.16]); for (let i = 0; i < 5; i++) { b.sphere('yellow', 3554.2 + (i % 3) * 0.6 - 0.1, 1.56 + Math.floor(i / 3) * 0.5, 8.705, 0.05); P('green', 3554.2 + (i % 3) * 0.6, 1.4 + Math.floor(i / 3) * 0.5, 8.708, 0.32, 0.05, 0.006); }
  b.cyl('gold', 3554.75, 0.775, 8.1, 0.05, 0.02, undefined, 0.05, 18); b.cyl('white', 3554.75, 0.788, 8.1, 0.04, 0.006, undefined, 0.04, 18); b.cyl('glass', 3555.5, 0.84, 8.45, 0.05, 0.15); for (const q of [-0.2, 0, 0.22]) P('cream', 3555.5 + q * 0.2, 0.97, 8.45, 0.02, 0.22, 0.006, [0, 0, q]); for (let i = 0; i < 6; i++) P(i % 2 ? 'cream' : 'sand', 3549.3 + (i % 3) * 0.75 - 0.6, 1.7 + Math.floor(i / 3) * 0.6, 8.72, 0.6, 0.45, 0.02); for (let i = 0; i < 8; i++) P((['wine', 'green', 'blue'] as Mat[])[i % 3], 3554.6 + i * 0.09, 0.92, 8.3, 0.07, 0.3, 0.22); P('cream', 3561, 1.8, 8.72, 1, 0.8, 0.02); b.torus('wine', 3561, 1.8, 8.7, 0.25, 0.02); b.sphere('wine', 3566.7, 0.9, 8.2, 0.14); b.sphere('mint', 3567, 0.88, 8.4, 0.12); P('white', 3567.3, 0.79, 8.2, 0.3, 0.03, 0.22);
  // оранжерея: лампы для рассады
  for (const x of [3569, 3577]) { P('rib', x, 2.5, -7.6, 1.2, 0.1, 6.2); for (const s of [-0.35, 0.35]) P('lampP', x + s, 2.43, -7.6, 0.08, 0.05, 6); } P('lampP', 3573, 2.43, -10.6, 2.6, 0.05, 0.1);
  // водоочистка и генераторная: магистрали, лужи, шланг Остапа
  for (const z of [-11.4, -7.9]) b.pipe('pipe', 3581, z, 3595.6, z, 4.8, 0.2); b.pipe('copper', 3580.6, 8.4, 3595.6, 8.4, 4.4, 0.1); P('black', 3584.4, 0.005, 1.6, 1.6, 0.008, 1, [0, 0.5, 0]); b.torus('orange', 3584.5, 0.06, 5.8, 0.5, 0.05, [H, 0, 0]); for (let i = 0; i < 9; i++) b.cyl('steel', 3587 + i * 0.35, 1.06, 8.2, 0.03, 0.3 + (i % 3) * 0.1, [H, 0, 0]); b.pipe('yellow', 3597, -11.5, 3605.6, -11.5, 3.6, 0.1); b.pipe('black', 3602.5, -9, 3604.4, -9, 0.1, 0.06, false);
  // склад: плакат-стенд, палатка в чехле
  P('green', 3600.2, 0.2, 2.6, 2.2, 0.4, 0.5, [0, 0.2, 0]); for (const s of [-0.6, 0.6]) P('wood', 3600.2 + s, 0.22, 2.6, 0.08, 0.44, 0.54, [0, 0.2, 0]); for (let i = 0; i < 4; i++) P('rib', 3597 + i * 0.2, 0.7, 2.1, 0.04, 1.4, 0.04, [0.1, 0, 0.05 * i]);
  // ярус «Д»: обломки, качели, свечи, рисунки мелом
  for (let i = 0; i < 14; i++) P('concrete', 3606.7 + hash(i, 3) * 1.3, 0.08, 4.2 + hash(i, 4) * 1.6, 0.16 + hash(i, 5) * 0.3, 0.14, 0.2 + hash(i, 6) * 0.2, [hash(i, 7), hash(i, 8) * 3, 0]); for (const s of [-1, 1]) b.cyl('rust', 3613, 1.5, 1.4 + s * 0.25, 0.012, 2.2); P('wood', 3613, 0.42, 1.4, 0.3, 0.05, 0.6); P('rust', 3613, 2.6, 1.4, 0.08, 0.08, 2.4);
  for (let i = 0; i < 9; i++) b.cyl('cream', 3608.2 + hash(i, 9) * 8, 0.04 + hash(i, 1) * 0.05, 6.4 + hash(i, 2) * 0.5, 0.035, 0.1 + hash(i, 3) * 0.08); P('steel', 3616.8, 2.92, -2.2, 1.2, 0.1, 1.2); b.torus('rust', 3616.8, 2.8, -2.2, 0.3, 0.03, [H, 0, 0]); for (let i = 0; i < 8; i++) P('rust', 3616.8, 0.35 + i * 0.35, -2.75, 0.6, 0.04, 0.04);
}

/** Счётчик: пять барабанов с цифрами. В семь утра и при колоколе проворачиваются */
function Counter() {
  const v = useVaultsState(), mp = MP(), days = v?.flags.v174_open ? 0 : v?.v174.daysLeft ?? 14, gs = useRef<THREE.Mesh[]>([]);
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(), p: number[] = [], n: number[] = [], uv: number[] = [], ix: number[] = [], r = 1.38, w = 1.36, N = 60; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2; for (const s of [-1, 1]) { p.push(-Math.cos(a) * r, Math.sin(a) * r, s * w); n.push(-Math.cos(a), Math.sin(a), 0); uv.push((s + 1) / 2, i / N); } if (i < N) { const o = i * 2; ix.push(o, o + 1, o + 3, o, o + 3, o + 2); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g; }, []);
  const mat = useMemo(() => { const map = pic(256, 2048, g => { g.fillStyle = '#e6ddc4'; g.fillRect(0, 0, 256, 2048); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let d = 0; d < 10; d++) { const y = 2048 - (d + 0.5) * 204.8; g.fillStyle = d % 2 ? '#e0d6ba' : '#ece4cf'; g.fillRect(0, y - 102, 256, 204); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, y + 100, 256, 4); g.fillStyle = '#8e1f16'; g.font = `700 190px ${FONT}`; g.fillText(String(d), 128, y + 8); } for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(70,50,25,${hash(i, 1) * 0.16})`; g.fillRect(hash(i, 2) * 256, hash(i, 3) * 2048, 3 + hash(i, 4) * 12, 2); } }); return new THREE.MeshStandardMaterial({ map, roughness: 0.6, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.14 }); }, []);
  useFrame((_, dt) => gs.current.forEach((m, i) => { if (!m) return; const d = Math.floor(days / 10 ** (4 - i)) % 10, to = (d + 0.5) / 10 * Math.PI * 2; m.rotation.z += (to - m.rotation.z) * Math.min(1, dt * 1.2); }));
  return <>{[0, 1, 2, 3, 4].map(i => <mesh key={i} ref={e => { if (e) gs.current[i] = e; }} position={[3539.75, 5, (i - 2) * 2.9]} geometry={geo} material={mat} raycast={noRay} />)}
    {/* окошко счёта: средняя строка в латунной рамке со стрелками, соседние строки за матовым стеклом */}
    {[-1, 1].map(s => <group key={s}>
      <mesh position={[3538.27, 5 + s * 1.02, 0]} rotation-y={-H} raycast={noRay}><planeGeometry args={[14.6, 1.02]} /><meshStandardMaterial color={PAL.rustDark} transparent opacity={0.66} roughness={0.6} depthWrite={false} /></mesh>
      <mesh position={[3538.24, 5 + s * 0.5, 0]} material={mp.gold} raycast={noRay}><boxGeometry args={[0.1, 0.07, 14.7]} /></mesh>
      <mesh position={[3538.2, 5, s * 7.62]} rotation={[s * H, 0, 0]} material={mp.red} raycast={noRay}><coneGeometry args={[0.2, 0.36, 3]} /></mesh></group>)}</>;
}
/** «Первая смена 2077»: шесть нарисованных лиц на десять рам, у каждого имя и должность на латунной полоске */
function Portraits() {
  const maps = useMemo(() => ([['А. РЯБОВ', 'СМОТРИТЕЛЬ', PAL.concreteDark, PAL.concrete, 1], ['З. СЫЧ', 'ВРАЧ', PAL.cream, PAL.woodDark, 0], ['П. ГУЛЬ', 'ИНЖЕНЕР', PAL.mustard, PAL.rustDark, 1], ['О. ЛОЗОВАЯ', 'АГРОНОМ', PAL.lawn, PAL.rust, 0], ['Н. ВЕРЕСОВ', 'СНАБЖЕНИЕ', PAL.wood, PAL.sandDark, 1], ['Т. НОРКИНА', 'ПОВАР', PAL.cream, PAL.rustDark, 0]] as const).map(([name, job, suit, hair, man], k) => pic(264, 344, g => {
    const bg = g.createLinearGradient(0, 0, 0, 344); bg.addColorStop(0, PAL.concrete); bg.addColorStop(1, PAL.woodDark); g.fillStyle = bg; g.fillRect(0, 0, 264, 344); const skin = [PAL.lampSoft, PAL.sand, PAL.cream][k % 3], shade = 'rgba(80,45,25,.28)';
    if (!man) { g.fillStyle = hair; g.beginPath(); g.ellipse(132, 138, 66, 82, 0, 0, 7); g.fill(); }
    g.fillStyle = suit; g.beginPath(); g.moveTo(22, 300); g.quadraticCurveTo(30, 222, 100, 210); g.lineTo(164, 210); g.quadraticCurveTo(234, 222, 242, 300); g.fill(); g.fillStyle = skin; g.fillRect(110, 176, 44, 44); g.fillStyle = shade; g.fillRect(110, 184, 44, 14);
    g.fillStyle = PAL.cream; g.beginPath(); g.moveTo(104, 208); g.lineTo(132, 246); g.lineTo(160, 208); g.lineTo(148, 204); g.lineTo(132, 222); g.lineTo(116, 204); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(132, 130, 45, 58, 0, 0, 7); g.fill(); for (const e of [-46, 46]) { g.beginPath(); g.ellipse(132 + e, 134, 8, 14, 0, 0, 7); g.fill(); }
    g.fillStyle = shade; g.beginPath(); g.ellipse(158, 136, 20, 50, 0.1, 0, 7); g.fill(); g.fillStyle = hair; g.beginPath(); g.moveTo(84, 122); g.quadraticCurveTo(82, 62, 134, 62); g.quadraticCurveTo(184, 62, 180, 122); g.quadraticCurveTo(168, 92, k % 2 ? 150 : 112, 92); g.quadraticCurveTo(94, 96, 84, 122); g.fill();
    for (const e of [-18, 18]) { g.fillStyle = PAL.cream; g.beginPath(); g.ellipse(132 + e, 128, 9, 5.5, 0, 0, 7); g.fill(); g.fillStyle = PAL.rustDark; g.beginPath(); g.arc(132 + e, 128, 4.4, 0, 7); g.fill(); g.strokeStyle = hair; g.lineWidth = 5; g.beginPath(); g.moveTo(132 + e - 12, 115); g.quadraticCurveTo(132 + e, 109, 132 + e + 12, 115); g.stroke(); }
    g.strokeStyle = 'rgba(80,45,25,.6)'; g.lineWidth = 4; g.beginPath(); g.moveTo(132, 130); g.lineTo(127, 150); g.lineTo(136, 152); g.stroke(); g.strokeStyle = PAL.coral; g.beginPath(); g.moveTo(118, 168); g.quadraticCurveTo(132, 168 + (k % 3) * 4, 146, 168); g.stroke();
    if (k === 1 || k === 4) { g.strokeStyle = PAL.rustDark; g.lineWidth = 3; for (const e of [-18, 18]) { g.beginPath(); g.arc(132 + e, 128, 14, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(128, 128); g.lineTo(136, 128); g.stroke(); } if (k === 2 || k === 0) { g.fillStyle = hair; g.beginPath(); g.moveTo(108, 162); g.quadraticCurveTo(132, 150, 156, 162); g.quadraticCurveTo(132, 164, 108, 162); g.fill(); }
    g.fillStyle = PAL.mustard; g.fillRect(0, 292, 264, 52); g.fillStyle = PAL.rustDark; g.textAlign = 'center'; g.font = `700 25px ${FONT}`; g.fillText(name, 132, 315); g.font = `500 17px ${FONT}`; g.fillText(job, 132, 336);
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(70,50,25,${hash(i, k) * 0.2})`; g.fillRect(hash(i, k + 1) * 264, hash(i, k + 2) * 344, 2 + hash(i, 3) * 14, 2); }
  })), []);
  return <>{Array.from({ length: 14 }, (_, i) => i).filter(i => i % 7 !== 1 && i % 7 !== 5).map((i, n) => { const s = i < 7 ? -1 : 1; return <mesh key={i} position={[3514.6 + (i % 7) * 3.8, 2.5, s * 11.66]} rotation-y={s > 0 ? Math.PI : 0} raycast={noRay}><planeGeometry args={[0.66, 0.86]} /><meshStandardMaterial map={maps[n % 6]} roughness={0.7} /></mesh>; })}</>;
}
/** «Фильтр-сердце»: окошко с мутной водой, лампы блоков, манометр, крутящийся вентиль */
function Heart() {
  const [x, z] = V174.heart, win = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a1c0c', emissive: '#8a5a1c', emissiveIntensity: 0.8, roughness: 0.15 }), []), lamps = useMemo(() => BLOCKS174.map(() => new THREE.MeshStandardMaterial({ color: '#222', emissive: '#f00', emissiveIntensity: 0 })), []), needle = useRef<THREE.Mesh>(null!), wheel = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }, dt) => {
    const f = net.quest.flags, t = clock.elapsedTime, ok = !!f.v174_filter_fixed, beat = ok ? 0.5 + 0.5 * Math.sin(t * 2.4) : Math.max(0, Math.sin(t * 3.1)) ** 8 * (Math.sin(t * 0.9) > -0.3 ? 1 : 0); win.emissive.set(ok ? '#3fc8ff' : '#8a5a1c'); win.emissiveIntensity = 0.5 + beat * (ok ? 1 : 1.4);
    lamps.forEach((m, i) => { const done = !!f[`v174_block${i}`], next = !!f[`v174_next${i}`] && !!f.v174_fixing; m.emissive.set(done ? '#3aff8a' : '#ff3a20'); m.emissiveIntensity = done ? 1.6 : next ? (Math.sin(t * 8) > 0 ? 3.4 : 0.4) : 0.05; }); needle.current.rotation.z = ok ? 0.4 + Math.sin(t) * 0.04 : -1.5 + Math.sin(t * 13) * 0.08 + beat * 0.3;
    if (f.v174_fixing && [net.me, ...[...net.remotes.values()].map(r => r.view)].some(p => Math.hypot(p.x - 3582.4, p.z - 5.4) < 1.4)) wheel.current.rotation.z += dt * 0.6; const l = lampOf('heart174'); if (l) { l.color.set(ok ? '#8fdcff' : '#ffb060'); l.intensity = 8 + beat * 6; }
  });
  return <><mesh position={[x, 1.95, z + 1.05]} material={win} rotation-x={H} raycast={noRay}><cylinderGeometry args={[0.5, 0.5, 0.75, 28]} /></mesh>{BLOCKS174.map(([bx], i) => <mesh key={i} position={[bx, 1.86, z + 2]} material={lamps[i]} raycast={noRay}><sphereGeometry args={[0.11, 14, 10]} /></mesh>)}
    <group position={[x, 2.9, z + 1.15]}><mesh raycast={noRay}><circleGeometry args={[0.32, 28]} /><meshStandardMaterial color="#efe6cf" roughness={0.5} /></mesh><mesh position={[0.2, -0.04, 0.005]} raycast={noRay}><circleGeometry args={[0.08, 12]} /><meshStandardMaterial color="#b02a1c" /></mesh><mesh ref={needle} position={[0, 0, 0.02]} raycast={noRay}><boxGeometry args={[0.025, 0.5, 0.01]} /><meshStandardMaterial color="#111" /></mesh></group>
    <mesh ref={wheel} position={[3582, 1.05, 5.9]} raycast={noRay}><torusGeometry args={[0.3, 0.04, 8, 6]} /><meshStandardMaterial color="#c0281c" roughness={0.5} metalness={0.3} /></mesh></>;
}
/** Ворота склада и фальш-стена: видны, пока не открыты; за стеной горит одинокая лампа */
function Gates() {
  const nz = useRef<THREE.Group>(null!), cr = useRef<THREE.Group>(null!), mk = useMemo(() => ({ nz: (b: Build) => { b.box('steel', NZ_DOOR.x, 1.45, NZ_DOOR.z, 0.24, 2.9, 2.3); for (const y of [0.6, 1.45, 2.3]) b.box('rib', NZ_DOOR.x - 0.14, y, NZ_DOOR.z, 0.08, 0.16, 2.2); b.box('red', NZ_DOOR.x - 0.2, 1.45, NZ_DOOR.z, 0.04, 0.3, 0.3); b.box('cream', NZ_DOOR.x - 0.2, 1.9, NZ_DOOR.z, 0.02, 0.26, 1.3); }, crack: (b: Build) => wall(b, CRACK174, { ...TECH, h: 4.4 }) }), []);
  const lines = useMemo(() => pic(256, 256, g => { g.clearRect(0, 0, 256, 256); g.strokeStyle = '#0b0a09'; g.lineCap = 'round'; for (let k = 0; k < 5; k++) { let px = 128, py = 128; g.lineWidth = 5; g.beginPath(); g.moveTo(px, py); for (let i = 0; i < 9; i++) { px += Math.cos(k * 1.26) * 15 + (hash(k, i) - 0.5) * 26; py += Math.sin(k * 1.26) * 15 + (hash(i, k) - 0.5) * 26; g.lineTo(px, py); } g.stroke(); } }), []);
  useFrame(() => { const f = net.quest.flags; nz.current.visible = !f.v174_nz_open; cr.current.visible = !f.v174_crack; });
  return <><group ref={nz}><Static make={mk.nz} /><Stencil text="ВСКРЫТЬ В ДЕНЬ СЧЁТА" pos={[NZ_DOOR.x - 0.22, 1.9, NZ_DOOR.z]} rot={[0, -H, 0]} w={1.2} h={0.18} color="#8a1c14" /></group>
    <group ref={cr}><Static make={mk.crack} top={4.4} /><mesh position={[CRACK174.x - 0.32, 1.4, CRACK174.z]} rotation-y={-H} raycast={noRay}><planeGeometry args={[1.5, 2]} /><meshStandardMaterial map={lines} transparent roughness={1} polygonOffset polygonOffsetFactor={-2} /></mesh></group></>;
}
/** Летописец «Перо»: детализированный робот-секретарь за столом, с опорой на пол и пишущей рукой */
function Pero() {
  const arm = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!);
  const body = useMemo(() => (b: Build) => {
    b.cyl('rib', 0, 0.08, 0, 0.34, 0.16, undefined, 0.38, 14);
    b.cyl('dark', 0, 0.5, 0, 0.15, 0.72, undefined, 0.18, 12);
    b.torus('gold', 0, 0.88, 0, 0.22, 0.03, [H, 0, 0]);
    b.box('green', 0, 1.2, 0, 0.62, 0.62, 0.42);
    b.box('cream', 0, 1.2, -0.22, 0.44, 0.42, 0.03);
    b.box('gold', 0, 1.38, -0.24, 0.34, 0.09, 0.02);
    for (const s of [-0.14, 0, 0.14]) b.sphere(s === 0 ? 'lampG' : 'amber', s, 1.08, -0.24, 0.03);
    b.cyl('steel', 0.38, 1.24, -0.1, 0.04, 0.52, [0.5, 0, 0.3], 0.035, 8);
    b.box('gold', 0.46, 1.0, -0.26, 0.09, 0.06, 0.12);
  }, []);
  const top = useMemo(() => (b: Build) => {
    b.cyl('rib', 0, -0.1, 0, 0.11, 0.14, undefined, 0.14, 10);
    b.box('cream', 0, 0.04, 0, 0.48, 0.34, 0.36);
    for (const s of [-1, 1]) {
      b.torus('gold', s * 0.12, 0.05, -0.19, 0.072, 0.016);
      b.cyl('amber', s * 0.12, 0.05, -0.18, 0.062, 0.04, [H, 0, 0], 0.062, 10);
    }
    b.box('wine', 0, 0.24, 0, 0.52, 0.07, 0.42);
    b.box('leaf', 0.22, 0.44, 0.05, 0.03, 0.48, 0.1, [0.3, 0, 0.2]);
  }, []);
  const hand = useMemo(() => (b: Build) => {
    b.cyl('steel', 0, -0.2, -0.16, 0.035, 0.52, [0.9, 0, 0], 0.03, 8);
    b.cyl('gold', 0, -0.35, -0.38, 0.022, 0.26, [0.4, 0, 0.3], 0.008, 6);
    b.box('white', 0.03, -0.44, -0.44, 0.06, 0.18, 0.015, [0.4, 0, 0.3]);
  }, []);
  useFrame(({ clock }) => { const t = clock.elapsedTime; arm.current.position.x = -0.3 + Math.sin(t * 5) * 0.03 + (t * 0.06 % 0.3); arm.current.rotation.x = Math.sin(t * 11) * 0.05; head.current.rotation.y = Math.sin(t * 0.4) > 0.8 ? 0.5 : Math.sin(t * 0.8) * 0.08; });
  return <group position={[3520, 0, 17.3]}><Static make={body} /><group ref={head} position={[0, 1.67, 0]}><Static make={top} /></group><group ref={arm} position={[-0.3, 1.35, -0.1]}><Static make={hand} /></group></group>;
}
/** Школьная доска с рисунками «Наружа» и портрет Атомчика в маске; надписи мелом на ярусе «Д» */
function Pictures() {
  const school = useMemo(() => pic(1024, 440, g => {
    g.fillStyle = '#1f3d34'; g.fillRect(0, 0, 1024, 440); g.fillStyle = '#e8eee6'; g.textAlign = 'left'; g.font = `500 40px ${FONT}`; g.fillText('Урок 7. Что такое птица (по книгам)', 36, 60); g.strokeStyle = '#e8eee6'; g.lineWidth = 5; g.beginPath(); g.ellipse(200, 220, 90, 40, -0.1, 0, 7); g.moveTo(280, 200); g.lineTo(340, 214); g.lineTo(284, 226); g.moveTo(180, 190); g.quadraticCurveTo(150, 90, 110, 130); g.moveTo(180, 258); g.lineTo(176, 310); g.moveTo(214, 258); g.lineTo(218, 310); g.stroke(); g.fillText('поёт (?)', 130, 370);
    [['#f4e8c8', '#d84a20'], ['#e8f0d8', '#7a2a8a'], ['#f8e0d0', '#2a5a2a']].forEach(([bg, c], k) => { const x = 440 + k * 190; g.fillStyle = bg; g.fillRect(x, 110, 170, 230); g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); g.arc(x + 85, 210, 46, 0, 7); for (let i = 0; i < 6; i++) { g.moveTo(x + 50 + i * 14, 224); g.lineTo(x + 57 + i * 14, 240); } g.stroke(); g.fillStyle = c; for (const s of [-18, 18]) { g.beginPath(); g.arc(x + 85 + s, 198, 8, 0, 7); g.fill(); } g.font = `600 26px ${FONT}`; g.fillText(['Наружа', 'Ещё наружа', 'Гость'][k], x + 24, 320); });
  }), []), chalk = useMemo(() => pic(1024, 420, g => { g.clearRect(0, 0, 1024, 420); g.fillStyle = 'rgba(235,235,225,.85)'; g.font = '46px "Segoe Print", "Comic Sans MS", cursive'; g.fillText('Нам бы 104 дня осталось…', 40, 90); g.fillText('103… 102… 101… 100!', 70, 170); g.fillText('99  98  97', 130, 250); g.font = '34px "Segoe Print", "Comic Sans MS", cursive'; g.fillText('Ника + солнце', 620, 330); g.strokeStyle = g.fillStyle; g.lineWidth = 4; g.beginPath(); g.arc(860, 220, 40, 0, 7); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; g.moveTo(860 + Math.cos(a) * 52, 220 + Math.sin(a) * 52); g.lineTo(860 + Math.cos(a) * 76, 220 + Math.sin(a) * 76); } g.stroke(); }), []);
  return <><mesh position={[3560, 1.65, -11.33]} raycast={noRay}><planeGeometry args={[4.7, 1.95]} /><meshStandardMaterial map={school} roughness={0.9} /></mesh><mesh position={[3613, 1.75, 8.7]} rotation-y={Math.PI} raycast={noRay}><planeGeometry args={[6, 2.2]} /><meshStandardMaterial map={chalk} transparent roughness={1} /></mesh></>;
}
function Colliders174() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    return [...V174_BOXES.map(b => add(b.x, b.h / 2, b.z, b.w, b.h, b.d)), ...ROOMS174.flatMap(r => { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0 + 0.5, d = r.z1 - r.z0 + 0.5; return [add(cx, r.h + 0.1, cz, w, 0.2, d), add(cx, -0.1, cz, w, 0.2, d)]; })];
  }, []);
  return <group name="colliders174">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
/** Житель виден, только пока он внутри: Ефим бывает на остановке, Варя уходит в Брод */
function Person({ n }: { n: Npc }) {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { const f = net.quest.flags; g.current.visible = (!n.show || !!f[n.show]) && (!n.gone || !f[n.gone]); });
  return <group ref={g}><SNpc n={n} /></group>;
}
const PEOPLE = new Set(V174_DWELLERS.map(d => d.id));
/** Всё Убежище 174 (внутри OnLevel 11) */
export function Vault174() {
  const people = useMemo(() => NPCS.filter(n => PEOPLE.has(n.id) && levelAt(n.x) === 11), []);
  return <group name="vault174">
    <Static make={make174} top={4} /><Colliders174 /><Counter /><Portraits /><Heart /><Gates /><Pero /><Pictures />{people.map(n => <Person key={n.id} n={n} />)}
    <VaultSign text="ЧИСТОТА — ЗАЛОГ СЧЁТА!" pos={[3539.75, 2.7, 8.4]} rot={-H} w={4.4} h={0.5} bg={PAL.cream} ink={PAL.danger} edge={PAL.danger} />
    <VaultSign text="ТЫ ПРИНЁС ЗАРАЗУ? ПРИЗНАЙСЯ!" pos={[3511.75, 3.2, 0]} rot={-H} w={4.2} h={0.42} bg={PAL.cream} ink={PAL.danger} edge={PAL.danger} /><VaultSign text="ПАРА ЗА ПАРОЙ, ПО УСТАВУ" pos={[3505, 3.2, -3.75]} w={3.2} h={0.36} bg={PAL.cream} ink={PAL.leafDark} edge={PAL.leafDark} />
    {SIGNS.map(s => <VaultSign key={s.id} text={s.text} pos={[s.x, 3.05, s.z]} rot={s.n ? 0 : Math.PI} w={s.w} h={0.36} bg={PAL.cream} ink={PAL.leafDark} edge={PAL.leafDark} />)}
    <VaultSign text="ВОДООЧИСТКА" pos={[3579.75, 3.2, 0]} rot={-H} w={2.4} h={0.38} bg={PAL.cream} ink={PAL.leafDark} edge={PAL.leafDark} /><VaultSign text="ГЕНЕРАТОРНАЯ" pos={[3595.75, 3.2, -7]} rot={-H} w={2.2} h={0.38} bg={PAL.cream} ink={PAL.leafDark} edge={PAL.leafDark} /><VaultSign text="СКЛАД НЗ" pos={[3595.75, 3.2, 4]} rot={-H} w={1.8} h={0.38} bg={PAL.cream} ink={PAL.leafDark} edge={PAL.leafDark} />
    <Stencil text="ОДНА ПОРЦИЯ. ОДИН ЖЕТОН" pos={[3547, 2.3, -10.48]} rot={[0, 0, 0]} w={3.4} h={0.34} color={PAL.leafDark} /><Poster pos={[3513.6, 2.1, -11.7]} kind={1} s={1.2} /><Poster pos={[3512.3, 2.1, -7]} rot={H} kind={1} s={1.2} /><Poster pos={[3553.7, 1.9, -5]} rot={-H} kind={1} /><Poster pos={[3540.3, 2.1, -8]} rot={H} kind={0} />
  </group>;
}
/** Снаружи: куча фильтров на Горе Мусора */
export function Surface174() {
  const make = useMemo(() => (b: Build) => { const o = on(b, 1303, 41.6, 0); for (let i = 0; i < 26; i++) { const a = hash(i, 1) * 6.3, r = hash(i, 2) * 1.3, y = 0.15 + (1.3 - r) * 0.5 * hash(i, 3); if (i % 3) o.cyl((['pipe', 'rust', 'cream', 'blue'] as Mat[])[i % 4], Math.sin(a) * r, y, Math.cos(a) * r * 0.6, 0.14 + hash(i, 4) * 0.1, 0.5 + hash(i, 5) * 0.4, [hash(i, 6) * 3, hash(i, 7) * 3, 1.2]); else o.box('rust', Math.sin(a) * r, y, Math.cos(a) * r * 0.6, 0.5, 0.2, 0.4, [hash(i, 6), hash(i, 7) * 3, 0.3]); } o.box('wood', 1.9, 0.7, 0.2, 0.08, 1.4, 0.08).box('cream', 1.9, 1.3, 0.25, 0.9, 0.4, 0.04); }, []);
  return <><Static make={make} /><Stencil text="ФИЛЬТРЫ" pos={[1304.9, 1.3, 41.89]} rot={[0, 0, 0]} w={0.8} h={0.26} color={PAL.rustDark} /></>;
}
export function Flags174() { useFrame(() => { setV174(net.quest.flags); setFort(!!net.quest.flags.order_in); }); return null; }
