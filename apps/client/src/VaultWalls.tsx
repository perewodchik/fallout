// Обжитые стены Убежищ 156 и 189: плакаты, стенгазеты, полки, лампы, трубы, вытяжки и вымпелы под потолком.
// Места находятся сами: середина пролёта между рёбрами стены, где перед стеной нет мебели и точки E, а напротив есть другая стена.
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { V156, V189, INTERACT, WORLD, type Box, ROOMS189_1 } from '@db/shared';
import { Build, Static, type Mat } from './Vault';
import { Local } from './Points';
import { pic } from './Vault163';

const H = Math.PI / 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif', noRay = () => {};
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
type Poster = [bg: string, ink: string, head: string, lines: string[], art: 'sun' | 'mic' | 'door' | 'cards' | 'horse' | 'hand' | 'cup' | 'list'];
interface Theme { /** Технические и заброшенные ярусы: ни цветов, ни книг, ни афиш — щитки, решётки и трубы */ bare: (x: number, z: number) => boolean; x: [number, number]; rib: number; skip: [number, number, number][]; posters: Poster[]; flags: Mat[]; strings: [number, number, number, number, number][] }
const THEMES: Record<string, Theme> = {
  '156': {
    bare: x => V156.tier(x) === 3, x: [1505, 1758], rib: 2.4, skip: [[1578, -11.5, 4]], flags: ['orange', 'cream', 'teal'], strings: [[1566, -10, 1591, 10, 4.6], [1566, 10, 1591, -10, 4.6], [1566, 0, 1591, 0, 4.8]],
    posters: [
      ['#e8dcc0', '#1f5560', 'ТИШЕ! ИДЁТ ЭФИР', ['Говори после сигнала', 'и только хорошее'], 'mic'], ['#d97b35', '#2a1a10', 'УТРО НАЧИНАЕТСЯ', ['с голоса дяди Паши', '6:55, все рубки'], 'sun'], ['#1f5560', '#f1e6c8', 'ДВЕРЬ ЗАКРЫТА', ['значит, тебя любят'], 'door'], ['#f1e6c8', '#8a2a1e', 'МОЙ РУКИ', ['вирус не слушает радио'], 'hand'],
      ['#efe6cf', '#3a4a4a', 'КРУЖКИ И СЕКЦИИ', ['вт: хор без слов', 'ср: вязание антенн', 'пт: танцы сидя', 'сб: вспоминаем море'], 'list'], ['#c9b48a', '#2a3a3a', 'ЧАЙ ПО ТАЛОНАМ', ['разговоры бесплатно'], 'cup'], ['#efe6cf', '#3a4a4a', 'ДЕЖУРСТВО', ['А-1: полив', 'А-2: полы', 'А-3: совесть', 'А-4: снова полы'], 'list'],
    ],
  },
  '189': {
    bare: (_x, z) => V189.tier(z) === 3, x: [1760, 1890], rib: 2.4, skip: [[1788, -15.5, 6], [1844.4, -38.25, 1.4], ...ROOMS189_1.map((r): [number, number, number] => [r.x0 + 0.25, r.z + (r.side === 'n' ? 5 : -5), 1.3])], flags: ['gold', 'emerald', 'wine'], strings: [[1774, -13, 1802, 13, 5], [1774, 13, 1802, -13, 5], [1774, 0, 1802, 0, 5.2], [1820, 4, 1844, 16, 4.6], [1820, 16, 1844, 4, 4.6]],
    posters: [
      ['#16382e', '#e2b546', 'СЕГОДНЯ ПОВЕЗЁТ', ['вчера мы шутили'], 'cards'], ['#4a1c24', '#f0d890', 'СКАЧКИ', ['каждый вечер', 'ставки до первого звонка'], 'horse'], ['#e2b546', '#2a1a10', 'НЕ ЧЁТ, ТАК НЕЧЕТ', ['третьего не раздавали'], 'cards'], ['#efe2c0', '#4a1c24', 'ДОЛЖНИКИ НЕДЕЛИ', ['1. Гена (опять)', '2. Гена (за брата)', '3. брат Гены', '4. место свободно'], 'list'],
      ['#efe2c0', '#16382e', 'ПРАВИЛА ДОМА', ['не плакать на сукно', 'не кусать жетоны', 'не спорить с Автоматом'], 'list'], ['#16382e', '#efe2c0', 'УБЕРИ РУКИ', ['от рычага. это рычаг судьбы'], 'hand'], ['#4a1c24', '#efe2c0', 'БУФЕТ', ['проиграл: чай даром'], 'cup'],
    ],
  },
};
function draw(p: Poster) {
  const [bg, ink, head, lines, art] = p;
  return pic(384, 512, g => {
    g.fillStyle = bg; g.fillRect(0, 0, 384, 512); g.strokeStyle = ink; g.lineWidth = 7; g.strokeRect(16, 16, 352, 480); g.fillStyle = ink; g.textAlign = 'center'; g.lineCap = 'round';
    let size = 52; do g.font = `700 ${size--}px ${FONT}`; while (g.measureText(head).width > 316);
    const list = art === 'list'; g.fillText(head, 192, list ? 88 : 366);
    if (list) { g.fillRect(40, 108, 304, 4); g.textAlign = 'left'; g.font = `500 29px ${FONT}`; lines.forEach((l, i) => g.fillText(l, 44, 168 + i * 62)); return; }
    g.font = `500 26px ${FONT}`; lines.forEach((l, i) => g.fillText(l, 192, 410 + i * 34));
    g.translate(192, 180); g.lineWidth = 12;
    if (art === 'sun') { g.beginPath(); g.arc(0, 40, 66, Math.PI, 0); g.fill(); for (let i = 0; i < 9; i++) { const a = Math.PI + i * Math.PI / 8; g.beginPath(); g.moveTo(Math.cos(a) * 88, 40 + Math.sin(a) * 88); g.lineTo(Math.cos(a) * 126, 40 + Math.sin(a) * 126); g.stroke(); } g.fillRect(-140, 54, 280, 10); }
    if (art === 'mic') { g.beginPath(); g.roundRect(-42, -110, 84, 140, 42); g.fill(); g.beginPath(); g.arc(0, -20, 76, 0, Math.PI); g.stroke(); g.fillRect(-6, 56, 12, 44); g.fillRect(-50, 96, 100, 12); g.fillStyle = bg; for (let i = 0; i < 4; i++) g.fillRect(-28, -84 + i * 26, 56, 7); }
    if (art === 'door') { for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillRect(-17, -124, 34, 34); g.restore(); } g.beginPath(); g.arc(0, 0, 98, 0, 7); g.fill(); g.strokeStyle = bg; g.beginPath(); g.arc(0, 0, 66, 0, 7); g.stroke(); g.fillStyle = bg; g.font = `700 60px ${FONT}`; g.fillText('156', 0, 21); }
    if (art === 'cards') [-0.35, 0, 0.35].forEach((a, i) => { g.save(); g.translate((i - 1) * 64, Math.abs(i - 1) * 16 - 10); g.rotate(a); g.fillStyle = '#f4ecd8'; g.strokeStyle = ink; g.lineWidth = 5; g.beginPath(); g.roundRect(-52, -82, 104, 164, 12); g.fill(); g.stroke(); g.fillStyle = i % 2 ? '#16382e' : '#a02a24'; g.font = '84px serif'; g.fillText(['♥', '♠', '♦'][i], 0, 30); g.restore(); });
    if (art === 'horse') { g.beginPath(); g.ellipse(-6, 10, 84, 38, 0, 0, 7); g.fill(); g.lineWidth = 17; for (const [a, b] of [[-66, -104], [-40, -22], [40, 74], [62, 112]]) { g.beginPath(); g.moveTo(a, 30); g.lineTo(b, 96); g.stroke(); } g.lineWidth = 34; g.beginPath(); g.moveTo(62, -2); g.lineTo(98, -66); g.stroke(); g.lineWidth = 24; g.beginPath(); g.moveTo(98, -70); g.lineTo(136, -48); g.stroke(); g.lineWidth = 11; g.beginPath(); g.moveTo(-86, 0); g.lineTo(-132, 26); g.stroke(); }
    if (art === 'hand') { g.beginPath(); g.roundRect(-52, -20, 104, 110, 26); g.fill(); g.lineWidth = 25; [-40, -13, 14, 40].forEach((x, i) => { g.beginPath(); g.moveTo(x, 0); g.lineTo(x * 1.2, [-82, -106, -102, -74][i]); g.stroke(); }); g.beginPath(); g.moveTo(44, 52); g.lineTo(96, 6); g.stroke(); }
    if (art === 'cup') { g.beginPath(); g.roundRect(-74, -30, 130, 112, 18); g.fill(); g.beginPath(); g.arc(62, 24, 33, -1.5, 1.5); g.stroke(); for (const x of [-42, -8, 26]) { g.beginPath(); g.moveTo(x, -52); g.bezierCurveTo(x - 22, -76, x + 22, -92, x, -118); g.stroke(); } g.fillRect(-96, 92, 176, 11); }
  });
}
interface Spot { x: number; z: number; yaw: number; room: number }
const inside = (x: number, z: number, b: Box, m = 0) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m;
function spots(t: Theme): Spot[] {
  const near = WORLD.boxes.filter(b => b.x > t.x[0] && b.x < t.x[1]), walls = near.filter(b => b.kind === 'wall'), tall = near.filter(b => b.h > 1.15), use = INTERACT.filter(i => i.x > t.x[0] && i.x < t.x[1]), out: Spot[] = [];
  for (const w of walls) {
    const X = w.w >= w.d, len = X ? w.w : w.d, n = Math.max(1, Math.round(len / t.rib)); if (len < 1.8) continue;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const a = -len / 2 + (i + 0.5) * len / n, half = (X ? w.d : w.w) / 2, x = w.x + (X ? a : s * half), z = w.z + (X ? s * half : a), nx = X ? 0 : s, nz = X ? s : 0;
      if (t.skip.some(([kx, kz, r]) => Math.hypot(x - kx, z - kz) < r) || use.some(u => Math.hypot(x - u.x, z - u.z) < 1.3)) continue;
      if ([-0.6, 0, 0.6].some(q => tall.some(b => b !== w && inside(x + nx * 0.35 + (X ? q : 0), z + nz * 0.35 + (X ? 0 : q), b, 0.02)))) continue;
      let room = 0; for (let d = 1; d < 46; d += 0.4) if (walls.some(b => b !== w && inside(x + nx * d, z + nz * d, b))) { room = d; break; }
      if (room) out.push({ x, z, yaw: Math.atan2(nx, nz), room });
    }
  }
  return out;
}
/** Что висит на стене (не плакат): в осях стены, z — от неё */
function fitting(o: Local, k: number, s: number, flags: Mat[]) {
  if (k < 0.3) { o.box('wood', 0, 1.75, 0.16, 1.3, 0.05, 0.26).box('wood', 0, 1.35, 0.16, 1.3, 0.05, 0.26); for (let i = 0; i < 13; i++) o.box((['red', 'teal', 'cream', 'orange', 'green', 'yellow'] as Mat[])[Math.floor(hash(i, s) * 6)], -0.56 + i * 0.075, 1.9, 0.15, 0.055, 0.22 + hash(i, s + 1) * 0.06, 0.18); o.cyl('orange', 0.46, 1.86, 0.16, 0.07, 0.16, undefined, 0.09).ball('leaf', 0.46, 2.02, 0.16, 0.13).cyl('cream', -0.4, 1.44, 0.16, 0.05, 0.12).box('tech', 0.1, 1.5, 0.15, 0.42, 0.24, 0.18).box('amber', 0.02, 1.52, 0.245, 0.18, 0.08, 0.01); }
  else if (k < 0.52) { o.box('dark', 0, 2.25, 0.1, 0.2, 0.3, 0.1).cyl('steel', 0, 2.36, 0.22, 0.02, 0.24, [H, 0, 0]).cyl(flags[0], 0, 2.3, 0.34, 0.17, 0.16, undefined, 0.07).ball('lamp', 0, 2.22, 0.34, 0.07); }
  else if (k < 0.7) { o.box('rib', 0, 2.1, 0.08, 1.1, 0.6, 0.08).box('black', 0, 2.1, 0.125, 0.98, 0.48, 0.01); for (let i = 0; i < 6; i++) o.box('steel', 0, 1.9 + i * 0.08, 0.14, 0.98, 0.035, 0.03, [0.5, 0, 0]); }
  else if (k < 0.86) { for (const [x, r, m] of [[-0.3, 0.07, 'pipe'], [0, 0.05, 'copper'], [0.24, 0.09, 'pipe']] as [number, number, Mat][]) { o.cyl(m, x, 2.1, 0.14, r, 4.2); for (const y of [0.6, 1.9, 3.2]) o.box('dark', x, y, 0.1, r * 2.6, 0.06, 0.2); } o.ring('red', 0, 1.4, 0.28, 0.13, 0.02).cyl('steel', 0, 1.4, 0.22, 0.02, 0.14, [H, 0, 0]).cyl('cream', 0.24, 1.8, 0.26, 0.09, 0.05, [H, 0, 0]); }
  else { o.cyl('dark', 0, 2.2, 0.09, 0.27, 0.07, [H, 0, 0], 0.27, 24).cyl('cream', 0, 2.2, 0.12, 0.24, 0.04, [H, 0, 0], 0.24, 24).box('black', 0, 2.27, 0.15, 0.02, 0.16, 0.01).box('black', 0.05, 2.2, 0.15, 0.12, 0.02, 0.01); }
}
export function VaultWalls({ id }: { id: '156' | '189' }) {
  const t = THEMES[id];
  const { posters, make } = useMemo(() => {
    const poster = (s: Spot, k: number) => k >= 0.12 && k <= 0.3 && !t.bare(s.x, s.z);   // плакат — на каждом пятом месте: через каждые два метра они сливались в обои
    const at = spots(t), geo: THREE.BufferGeometry[][] = t.posters.map(() => []), rest: Spot[] = []; let last = 0;
    at.forEach((s, i) => {
      const k = hash(s.x, s.z); if (t.bare(s.x, s.z)) { if (k > 0.55) rest.push(s); return; } if (k > 0.62) rest.push(s); if (!poster(s, k)) return;
      last = (last + 1 + Math.floor(hash(i, 5) * (t.posters.length - 1))) % t.posters.length;
      const g = new THREE.PlaneGeometry(0.9, 1.2); g.applyMatrix4(new THREE.Matrix4().makeRotationY(s.yaw).setPosition(s.x + Math.sin(s.yaw) * 0.1, 1.95, s.z + Math.cos(s.yaw) * 0.1)); geo[last].push(g);
    });
    const make = (b: Build) => {
      for (const s of at) { if (poster(s, hash(s.x, s.z))) new Local(b, s.x, 0, s.z, s.yaw).box('wood', 0, 1.95, 0.065, 0.98, 1.28, 0.05); }
      rest.forEach(s => fitting(new Local(b, s.x, 0, s.z, s.yaw), t.bare(s.x, s.z) ? 0.53 + hash(s.x + 3, s.z + 7) * 0.32 : hash(s.x + 3, s.z + 7), Math.round(s.x), t.flags));
      for (const [x0, z0, x1, z1, y] of t.strings) {   // вымпелы через зал
        const l = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), n = Math.round(l / 0.8);
        for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, o = new Local(b, x0 + (x1 - x0) * f, y - Math.sin(f * Math.PI) * 0.8, z0 + (z1 - z0) * f, yaw); o.box('dark', 0, 0, 0, l / n + 0.02, 0.015, 0.015); const sh = new THREE.ConeGeometry(0.2, 0.42, 3); sh.scale(1, 1, 0.08); sh.rotateX(Math.PI); b.add(t.flags[i % t.flags.length], sh, [x0 + (x1 - x0) * f, y - Math.sin(f * Math.PI) * 0.8 - 0.21, z0 + (z1 - z0) * f], [0, yaw, 0]); }
      }
    };
    return { make, posters: geo.map((g, i) => g.length ? new THREE.Mesh(mergeGeometries(g), new THREE.MeshStandardMaterial({ map: draw(t.posters[i]), roughness: 0.85 })) : null) };
  }, [t]);
  return <><Static make={make} />{posters.map((m, i) => m && <primitive key={i} object={m} raycast={noRay} />)}</>;
}
