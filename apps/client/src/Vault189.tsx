// Убежище 189 «Чёт-Нечет» (уровень 7, x 1760–1910): вид. Столкновения, помещения, точки E и жители — packages/shared/src/vaults/v189.ts.
// Ярус 1 (север, z < −30): ломбард с лестницей с улицы, касса и рамка «банкомётов», холл с рулеткой ключей, бар «Последняя ставка», номера.
// Ярус 2 (z −30…30): тамбур метро, Зал Жребия с Автоматом Судьбы и амфитеатром, крылья мастей, мастерская, хранилище, архив, кухня, ипподром.
// Ярус 3 (юг, z > 30): прорубленный ход, наполовину залитый бетоном реактор, кабинет куратора за бетонной пробкой.
// Палитра: изумрудный низ стен, винный ковролин, латунь, зелёное сукно. Мебель — процедурные коробки (моделей пока нет: Автомат, банкомёты, «однорукие», тараканы).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NPCS, V189, V189_BOXES, V189_PLUG_BOX, ROOMS189_1, ROOMS189_2, HOTEL_CZ, ceil189, levelAt, setV189Doors, type Box, type Room189 } from '@db/shared';
import { net } from './net';
import { Build, M, MP, Static, Stencil, Poster, doorway, tube, wall, wallsIn, type Mat, type Style, type V3 } from './Vault';
import { SNpc } from './Surface';
import { useVaultsState } from './VaultsExtra';

const noRay = () => {};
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
const floorOf = (id: string): Mat => id === 'shop' || id === 'vault' ? 'floorTech' : id === 'kitchen' ? 'checker' : id === 'races' ? 'concrete' : id.startsWith('p') ? 'wine' : 'wood';
const RECTS: Rect[] = [
  // ярус 1
  [1762, 1770, -52, -44, 'wood'], [1770, 1782, -52, -44, 'tile'], [1782, 1808, -58, -38, 'wine'], [1784.4, 1789.6, -62, -58, 'concrete'], [1808, 1824, -56, -40, 'wood'],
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
  [1858, 39, 4, 'x'],
];
/** Плафоны под потолком; свет — lights.tsx LEVELS[7.x] */
const TUBES: [number, number][] = [[1766, -48], [1776, -48], [1795, -45], [1795, -51], [1816, -48], [1837, -48], ...ROOMS189_1.map(r => [r.door, (r.z + r.cz) / 2] as [number, number]),
  [1767, 0], [1780, -8], [1796, -8], [1780, 8], [1796, 8], ...[1814, 1834, 1854, 1874].map(x => [x, 0] as [number, number]), ...ROOMS189_2.map(r => [r.door, (r.z + Math.sign(r.z) * 2) / 2] as [number, number]),
  [1830, 37], [1850, 37], [1850, 46], [1866, 46], [1882, 49]];

const ceilOver = (b: Box) => { const X = b.w >= b.d, o = 0.7; return Math.max(ceil189(b.x + (X ? 0 : o), b.z + (X ? o : 0)), ceil189(b.x - (X ? 0 : o), b.z - (X ? o : 0))); };

function furniture(b: Build, f: Box) {
  const { x, z, w, d, h } = f, top = (m: Mat) => b.box(m, x, h - 0.03, z, w + 0.06, 0.06, d + 0.06);
  switch (f.kind) {
    case 'desk': b.box('wood', x, (h - 0.06) / 2, z, w - 0.12, h - 0.06, d - 0.12); top('felt'); b.box('gold', x, h - 0.07, z, w + 0.08, 0.03, d + 0.08); break;
    case 'locker': b.box('emerald', x, h / 2, z, w, h, d); b.box('gold', x, h - 0.1, z, w + 0.02, 0.05, d + 0.02); break;
    case 'safe': b.box('dark', x, h / 2, z, w, h, d); b.cyl('gold', x, h * 0.6, z + (z < 0 ? d / 2 + 0.02 : -d / 2 - 0.02), Math.min(0.5, h * 0.25), 0.05, [Math.PI / 2, 0, 0], undefined, 24); break;
    case 'terminal': b.box('tech', x, h / 2, z, w, h, d); b.box('black', x, h * 0.75, z, w * 0.8, h * 0.3, d + 0.02); break;
    case 'console': b.box('tech', x, h / 2, z, w, h, d); for (let i = 0; i < 6; i++) b.box(i % 3 ? 'white' : 'amber', x - w / 2 + 0.2 + i * (w - 0.4) / 5, h + 0.03, z, 0.06, 0.04, 0.06); break;
    case 'bench2': b.box('wine', x, h, z, w, 0.08, d); b.box('gold', x, h + 0.05, z, w, 0.02, 0.04); for (const k of [-0.45, 0, 0.45]) b.box('rib', x + k * w, h / 2, z, 0.08, h, d - 0.08); break;
    case 'board': b.box('felt', x, h / 2 + 0.4, z, w, h - 0.8, d); b.box('gold', x, h + 0.02, z, w + 0.1, 0.08, d + 0.04); break;
    case 'pillar': b.box('emerald', x, 3.25, z, w, 6.5, d); b.box('gold', x, 1.06, z, w + 0.08, 0.1, d + 0.08); b.box('gold', x, 6.3, z, w + 0.3, 0.3, d + 0.3); break;
    case 'bed': b.box('wood', x, h * 0.35, z, w, h * 0.7, d); b.box('wine', x, h * 0.75, z, w - 0.08, 0.16, d - 0.1); if (h > 1) { b.box('cloth', x, h, z, w - 0.08, 0.14, d - 0.1); for (const s of [-1, 1]) b.box('rib', x + s * w / 2, h / 2 + 0.1, z, 0.06, h + 0.2, d); } break;
    case 'crate': b.box('crateBox', x, h / 2, z, w, h, d); break;
    case 'frame': b.box('steel', x, h / 2, z, w, h, d); b.cyl('gold', x, h + 0.15, z, 0.18, 0.3, undefined, 0.12); b.box('black', x, h * 0.65, z + 0.18, 0.25, 0.18, 0.02); break;   // банкомёт (нужна модель)
    case 'slot': b.box('wine', x, h / 2, z, w, h, d); b.box('black', x, h * 0.62, z + d / 2 + 0.01, w * 0.7, 0.35, 0.02); b.box('gold', x, h - 0.08, z, w + 0.04, 0.16, d + 0.04); b.cyl('steel', x + w / 2 + 0.05, h * 0.6, z, 0.03, 0.5); b.add('red', new THREE.SphereGeometry(0.07, 10, 8), [x + w / 2 + 0.05, h * 0.6 + 0.27, z]); break;
    case 'rail': b.box('gold', x, h - 0.03, z, w, 0.06, d); for (let i = 0, n = Math.max(2, Math.round(Math.max(w, d) / 1.2)); i <= n; i++) { const a = -0.5 + i / n, X = w >= d; b.box('rib', x + (X ? a * w : 0), h / 2, z + (X ? 0 : a * d), 0.05, h, 0.05); } break;
    case 'concrete': b.box('concrete', x, h / 2, z, w, h, d); for (let i = 0; i < 4; i++) b.cyl('rust', x - w / 3 + i * w / 4.5, h + 0.2, z + (i % 2 ? d / 4 : -d / 4), 0.025, 0.6, [0.3 * (i % 2 ? 1 : -1), 0, 0.2]); break;
    case 'reactor': b.cyl('emerald', x, 0.6, z, w / 2, 1.2, undefined, w / 2 + 0.1, 28); b.cyl('rib', x, 3.2, z, w / 2 - 0.6, 4, undefined, w / 2 - 0.6, 28); b.box('concrete', x + w * 0.1, 2.2, z, w * 0.75, 4.4, w * 0.7); break;   // кожух не выходит за коробку столкновений
    case 'tank': b.box('glass', x, h / 2, z, w, h, d); b.box('cold', x, h * 0.4, z, w * 0.9, h * 0.75, d * 0.95); break;   // окно-аквариум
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
  decor(b);
}

/** Обжитость: фишки на столах, бутылки в баре, вымпелы мастей, трибуна, тараканья дорожка, арматура и лужи внизу */
function decor(b: Build) {
  const P = (m: Mat, x: number, y: number, z: number, w: number, h: number, d: number, rot?: V3) => b.box(m, x, y, z, w, h, d, rot);
  // лестница с улицы в ломбарде и лестничная клетка вниз из холла
  for (let i = 0; i < 8; i++) P('steel', 1763.2, 0.12 + i * 0.3, -48 - 2.4 + i * 0.01, 1.4, 0.06, 0.3);
  for (let i = 0; i < 6; i++) P('steel', 1787, 0.02 - i * 0.22, -59 - i * 0.4, 4, 0.06, 0.4); P('black', 1787, -0.6, -61, 4.6, 0.05, 2);
  // касса: решётка, табличка курса
  for (let k = 0; k < 10; k++) P('gold', 1777.8 + k * 0.36, 1.7, -50.6, 0.03, 1.2, 0.03);
  // холл: ковёр с ромбом, рулетка (диск на столе), фишки
  P('felt', 1795, 0.006, -48, 10, 0.012, 6); P('gold', 1795, 0.008, -48, 3, 0.012, 3, [0, Math.PI / 4, 0]);
  b.cyl('wood', 1795, 1.0, -53.6, 0.75, 0.08, undefined, 0.8, 37); b.cyl('red', 1795, 1.05, -53.6, 0.6, 0.02, undefined, 0.6, 37); b.cyl('gold', 1795, 1.12, -53.6, 0.06, 0.14);
  for (let k = 0; k < 6; k++) b.cyl(['red', 'black', 'gold', 'cream'][k % 4] as Mat, 1793 + k * 0.35, 1.1 + (k % 3) * 0.025, -40.4, 0.07, 0.025, undefined, 0.07, 12);
  // бар: бутылки на полках, табурет-грибки у стойки
  for (let k = 0; k < 22; k++) b.cyl((['glass', 'amber', 'green', 'cold'] as Mat[])[k % 4], 1812.4 + (k % 11) * 0.7, 1.2 + Math.floor(k / 11) * 0.7, -55.35, 0.06, 0.32, undefined, 0.06, 8);
  for (let k = 0; k < 6; k++) { b.cyl('rib', 1812.6 + k * 1.3, 0.35, -52.1, 0.04, 0.7); b.cyl('wine', 1812.6 + k * 1.3, 0.72, -52.1, 0.22, 0.06, undefined, 0.22, 14); }
  // Зал Жребия: вымпелы четырёх мастей над амфитеатром, ковровая дорожка к Автомату
  const SUITS: Mat[] = ['black', 'red', 'orange', 'green'];
  SUITS.forEach((m, i) => { P(m, 1775 + i * 8.5, 5.6, 15.6, 1.4, 2.2, 0.04); P('gold', 1775 + i * 8.5, 6.75, 15.6, 1.6, 0.06, 0.06); });
  P('wine', 1788, 0.007, 3, 3, 0.014, 12); P('gold', 1788, 0.009, -6, 6, 0.014, 0.1);
  // ипподром: дорожка с разметкой, кормушка, пять «стойл»
  P('sand', 1832, 0.01, 11.5, 19.4, 0.02, 7.6); for (let k = 1; k < 6; k++) P('cream', 1832, 0.022, 7.7 + k * 1.3, 19.4, 0.004, 0.04); P('gold', 1823, 0.024, 11.5, 0.12, 0.004, 7.6);
  // крыло Треф: сырость (тёмные пятна) и тазик под капелью
  for (const [x, z] of [[1842, -10.9], [1847, -10.9], [1850, 9.9]]) P('dark', x, 2.6, z, 1.6, 1.2, 0.01);
  b.cyl('steel', 1845, 0.08, -7.4, 0.3, 0.16, undefined, 0.25, 14);
  // бетонный ярус: лужи, кабели из бетона
  for (const [x, z, w] of [[1825, 37, 3], [1850, 51, 2], [1872, 50, 1.6]]) P('glass', x, 0.004, z, w, 0.01, w * 0.6);
  b.pipe('rust', 1840.5, 40, 1840.5, 57, 3.2, 0.1); b.pipe('black', 1814.5, 36, 1875.5, 36, 3.4, 0.05, false);
}

/** Автомат Судьбы: корпус с латунью, барабан с четырьмя секторами мастей крутится; увезён — пустой постамент */
function Automat() {
  const g = useRef<THREE.Group>(null!), drum = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!);
  const map = useMemo(() => canvas(512, 128, c => { c.fillStyle = '#4a1c24'; c.fillRect(0, 0, 512, 128); c.fillStyle = '#e2b546'; c.textAlign = 'center'; c.font = `700 64px ${FONT}`; c.fillText('ТЯНИ СУДЬБУ', 256, 88); }), []);
  const suits = useMemo(() => ['♠', '♥', '♦', '♣'].map((s, i) => canvas(128, 128, c => { c.fillStyle = '#f0e6cc'; c.fillRect(0, 0, 128, 128); c.fillStyle = i === 1 || i === 2 ? '#a01c2a' : '#141414'; c.textAlign = 'center'; c.font = `700 96px ${FONT}`; c.fillText(s, 64, 100); })), []);
  const [x, z] = V189.automat;
  useFrame((_, dt) => { const f = net.quest.flags; body.current.visible = !f.v189_automat_stolen; drum.current.rotation.x += dt * (f.v189_automat_fair ? 0.6 : 1.4); });
  return <group ref={g} position={[x, 0, z]}>
    <mesh position={[0, 0.1, 0]} material={MP().gold} raycast={noRay}><boxGeometry args={[4.4, 0.2, 2.4]} /></mesh>
    <group ref={body}>
      <mesh position={[0, 1.7, 0]} material={MP().emerald} raycast={noRay}><boxGeometry args={[4, 3.2, 2]} /></mesh>
      <mesh position={[0, 3.35, 0]} material={MP().gold} raycast={noRay}><boxGeometry args={[4.2, 0.16, 2.2]} /></mesh>
      <mesh position={[0, 2.9, 1.01]} raycast={noRay}><planeGeometry args={[3.2, 0.8]} /><meshStandardMaterial map={map} emissive="#e2b546" emissiveIntensity={0.25} emissiveMap={map} /></mesh>
      <group ref={drum} position={[0, 1.7, 1.02]}>
        {suits.map((t, i) => <mesh key={i} rotation-x={i * Math.PI / 2} position={[0, Math.sin(i * Math.PI / 2) * 0.55, Math.cos(i * Math.PI / 2) * 0.55 - 0.55]} raycast={noRay}><planeGeometry args={[1.2, 1.0]} /><meshStandardMaterial map={t} /></mesh>)}
      </group>
      <mesh position={[2.2, 1.9, 0.3]} rotation-z={-0.3} material={MP().steel} raycast={noRay}><cylinderGeometry args={[0.06, 0.06, 1.6]} /></mesh>
      <mesh position={[2.45, 2.65, 0.3]} raycast={noRay}><sphereGeometry args={[0.16, 14, 10]} /><meshStandardMaterial color="#a01c2a" /></mesh>
    </group>
  </group>;
}
/** Табло над Автоматом: жребий дня и вывеска (подкрученный / честный) */
function DrawBoard() {
  const v = useVaultsState(), last = v?.v189.lastDraw, fair = net.quest.flags.v189_automat_fair, key = `${last?.day}:${last?.suit}:${fair}`;
  const map = useMemo(() => canvas(1024, 320, c => {
    c.fillStyle = '#123a30'; c.fillRect(0, 0, 1024, 320); c.fillStyle = '#e2b546'; c.textAlign = 'center'; c.font = `700 60px ${FONT}`;
    c.fillText(fair ? 'СЛУЧАЙ — ЧЕСТНЫЙ' : 'СЛУЧАЙ — ЗАКОН', 512, 78);
    const name: Record<string, string> = { spades: 'ПИКИ ♠', hearts: 'ЧЕРВИ ♥', diamonds: 'БУБНЫ ♦', clubs: 'ТРЕФЫ ♣' };
    c.font = `500 46px ${FONT}`; c.fillStyle = '#f0e6cc'; c.fillText(last ? `ЖРЕБИЙ ДНЯ ${last.day}: ${name[last.suit]}` : 'ЖРЕБИЙ — В 08:00', 512, 170);
    c.font = `400 34px ${FONT}`; c.fillStyle = '#9fd8b8'; c.fillText(last ? last.decree.toUpperCase().slice(0, 52) : 'НЕ ПРОСПИТЕ', 512, 250);
  }), [key]);
  return <mesh position={[1788, 2.2, -15.53]} raycast={noRay}><planeGeometry args={[9.6, 3]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} /></mesh>;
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
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0a2a1c', emissive: '#2de09c', emissiveIntensity: 1.6 }), []);
  useFrame(({ clock }) => { const dead = !!net.quest.flags.v189_technik_dead; mat.emissiveIntensity = dead ? 0.25 : 1.4 + Math.sin(clock.elapsedTime * 2.1) * 0.5; });
  return <>{[2.3, 3.9].map(y => <mesh key={y} position={[1858, y, 50]} material={mat} raycast={noRay}><cylinderGeometry args={[3.44, 3.44, 0.28, 32, 1, true]} /></mesh>)}</>;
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
      <Stencil text="ЧЁТ-НЕЧЕТ" pos={[1795, 4.2, -38.3]} rot={[0, Math.PI, 0]} w={6} h={1.1} color="#e2b546" />
      <Stencil text="КАССА · ДОСМОТР" pos={[1776, 3.2, -44.3]} rot={[0, Math.PI, 0]} w={3.4} h={0.45} color="#e2b546" />
      <Stencil text="БАР «ПОСЛЕДНЯЯ СТАВКА»" pos={[1807.7, 3.4, -48]} rot={[0, -Math.PI / 2, 0]} w={4.6} h={0.45} color="#e2b546" />
      <Stencil text="ЗАЛ ЖРЕБИЯ ↓" pos={[1787, 3.4, -57.7]} w={3} h={0.5} rot={[0, 0, 0]} color="#f0e6cc" />
      {ROOMS189_1.map(r => <Stencil key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.05, r.side === 'n' ? r.cz - 1.72 : r.cz + 1.72]} rot={[0, r.side === 'n' ? 0 : Math.PI, 0]} w={Math.min(5, 0.42 * r.name.length)} h={0.42} color="#e2b546" />)}
      <Poster pos={[1782.3, 2.2, -41]} rot={Math.PI / 2} kind={2} s={1.2} />
    </group>
    <group ref={g => { if (g) tier.current[1] = g; }}>
      <Automat /><DrawBoard />
      <Stencil text="189" pos={[1788, 0.03, 0]} w={3} h={2.2} color="#e2b546" />
      <Stencil text="УСТАВ: СЛУЧАЙ РЕШАЕТ ВСЁ" pos={[1803.7, 5.2, -8]} rot={[0, -Math.PI / 2, 0]} w={8} h={0.7} color="#e2b546" />
      <Stencil text="ГОСТИНИЦА ↑" pos={[1765, 0.03, 3.6]} rot={[-Math.PI / 2, 0, 0]} w={2.4} h={0.5} />
      {ROOMS189_2.map(r => <Stencil key={r.id} text={r.name.toUpperCase()} pos={[r.door, 3.05, r.side === 'n' ? -1.72 : 1.72]} rot={[0, r.side === 'n' ? 0 : Math.PI, 0]} w={Math.min(5, 0.42 * r.name.length)} h={0.42} color="#e2b546" />)}
    </group>
    <group ref={g => { if (g) tier.current[2] = g; }}>
      <Plug /><ReactorGlow />
      <Stencil text="КУРАТОР «КУПОЛ-СТРОЙ»" pos={[1876.3, 3.2, 49]} rot={[0, -Math.PI / 2, 0]} w={4} h={0.4} color="#c9bfa6" />
    </group>
    <Dwellers189 />
  </group>;
}
