// Форт «Арсенал-9» и силовая броня в мире: стены, Цитадель, ангар со стендами, казарма, склад, броневик; пустые костюмы,
// подсказка «E — надеть», приборы внутри шлема. Столкновения и люди — packages/shared/src/legends/arsenal.ts, правила — Power.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FORT, FORT_HUTS, FORT_STANDS, PATROL, POWER, SUIT_REACH, PS, levelAt, terrainAt, type Look, type PowerSuit } from '@db/shared';
import { net } from './net';
import { Build, Static, Stencil } from './Vault';
import { Sign } from './Surface';
import { createCharacter } from './char/character';
import { sfx } from './sfx';
import { kb } from './input';

const H = Math.PI / 2, W = FORT.wall;
/** Стена форта: плита, цоколь, контрфорсы, козырёк с колючей проволокой */
function rampart(b: Build, ax: number, az: number, bx: number, bz: number, out: number) {
  const X = az === bz, len = Math.abs(X ? bx - ax : bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2, B = (m: any, a: number, y: number, o: number, l: number, h: number, t: number) => b.box(m, cx + (X ? a : o * out), y, cz + (X ? o * out : a), X ? l : t, h, X ? t : l);
  B('concrete', 0, W / 2, 0, len, W, 0.6); B('slab', 0, 0.3, 0.12, len, 0.6, 0.7); B('dark', 0, W + 0.05, 0.05, len, 0.12, 0.8); B('rust', 0, 2.5, 0.31, len, 0.22, 0.02);
  for (let a = -len / 2 + 1.6; a < len / 2 - 0.6; a += 4) { B('concrete', a, W * 0.42, 0.45, 0.6, W * 0.84, 0.5); B('steel', a, W + 0.45, 0.2, 0.07, 0.8, 0.07); }
  for (const [y, o] of [[0.3, 0.14], [0.55, 0.24], [0.8, 0.34]]) B('steel', 0, W + y, o, len, 0.018, 0.018);
  for (let a = -len / 2 + 0.5; a < len / 2; a += 0.85) b.torus('steel', cx + (X ? a : 0.24 * out), W + 0.62, cz + (X ? 0.24 * out : a), 0.26, 0.012, X ? [0, H, 0] : [0, 0, 0]);
}
function tower(b: Build, x: number, z: number, w: number) {
  b.box('concrete', x, 3, z, w, 6, w).box('slab', x, 0.35, z, w + 0.24, 0.7, w + 0.24).box('dark', x, 5.0, z, w + 0.12, 0.14, w + 0.12).box('steel', x, 6.1, z, w + 0.7, 0.2, w + 0.7);
  for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { b.box('black', x + dx * (w / 2 + 0.005), 4.1, z + dz * (w / 2 + 0.005), dx ? 0.02 : 1.2, 0.34, dz ? 0.02 : 1.2); b.box('steel', x + dx * (w / 2 + 0.25), 6.75, z + dz * (w / 2 + 0.25), dx ? 0.06 : w + 0.5, 0.06, dz ? 0.06 : w + 0.5); }
  for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.box('steel', x + dx * (w / 2 + 0.25), 6.5, z + dz * (w / 2 + 0.25), 0.07, 0.9, 0.07);
  b.cyl('dark', x, 6.75, z, 0.22, 1.1).box('dark', x, 7.35, z, 0.5, 0.4, 0.6).cyl('lamp', x, 7.35, z + 0.31, 0.18, 0.04, [H, 0, 0]);
}
/** Стены постройки с проёмом и перекрытием; fr — сколько крыши оставить открытой со стороны двери (камере видно, что внутри) */
function house(b: Build, h: (typeof FORT_HUTS)[number], mat: 'concrete' | 'tech') {
  const x0 = h.x - h.w / 2, x1 = h.x + h.w / 2, z0 = h.z - h.d / 2, z1 = h.z + h.d / 2, dw = h.dw ?? 1.8, dh = h.dw ? 4.3 : 2.5;
  const side = (X: boolean, at: number, a0: number, a1: number, door: boolean) => {
    const put = (p: number, q: number, y0 = 0) => { const l = q - p, c = (p + q) / 2; if (l < 0.02) return; b.box(mat, X ? c : at, (y0 + h.h) / 2, X ? at : c, X ? l : 0.36, h.h - y0, X ? 0.36 : l); if (!y0) { b.box('slab', X ? c : at, 0.25, X ? at : c, X ? l : 0.46, 0.5, X ? 0.46 : l); b.box('dark', X ? c : at, 0.54, X ? at : c, X ? l : 0.43, 0.08, X ? 0.43 : l); } };
    if (!door) return put(a0 - 0.18, a1 + 0.18); const c = (a0 + a1) / 2; put(a0 - 0.18, c - dw / 2); put(c + dw / 2, a1 + 0.18); put(c - dw / 2, c + dw / 2, dh);
    for (const s of [-1, 1]) b.box('hazard', X ? c + s * (dw / 2 + 0.07) : at, dh / 2, X ? at : c + s * (dw / 2 + 0.07), X ? 0.16 : 0.5, dh, X ? 0.5 : 0.16);
    b.box('steel', X ? c : at, dh + 0.1, X ? at : c, X ? dw + 0.4 : 0.52, 0.22, X ? 0.52 : dw + 0.4); b.box('lamp', X ? c : at + 0.3, dh + 0.42, X ? at - 0.3 : c, X ? 0.7 : 0.1, 0.1, X ? 0.1 : 0.7);
  };
  const D = h.door as string; side(true, z0, x0, x1, D === 'n'); side(true, z1, x0, x1, D === 's'); side(false, x0, z0, z1, D === 'w'); side(false, x1, z0, z1, D === 'e');
  b.box('floorTech', h.x, 0.03, h.z, h.w - 0.3, 0.06, h.d - 0.3);
  const k = 0.62, along = D === 'n' || D === 's', off = (1 - k) / 2 * (D === 'n' ? 1 : D === 's' ? -1 : -1);
  b.box('concrete', h.x + (along ? 0 : off * h.w), h.h + 0.15, h.z + (along ? off * h.d : 0), along ? h.w + 0.9 : (h.w + 0.9) * k, 0.3, along ? (h.d + 0.9) * k : h.d + 0.9);
  for (let i = 0; i < 4; i++) { const t = -0.5 + (i + 0.5) / 4; b.box('steel', h.x + (along ? t * h.w : 0), h.h - 0.12, h.z + (along ? 0 : t * h.d), along ? 0.16 : h.w, 0.24, along ? h.d : 0.16); }
}
function makeFort(b: Build) {
  const { x0, x1, z0, z1, gate } = FORT, g0 = gate.z - gate.w / 2, g1 = gate.z + gate.w / 2;
  rampart(b, x0, z0, x1, z0, -1); rampart(b, x0, z1, x1, z1, 1); rampart(b, x0, z0, x0, z1, -1); rampart(b, x1, z0, x1, g0, 1); rampart(b, x1, g1, x1, z1, 1);
  for (const z of [g0 - 1, g1 + 1]) tower(b, x1, z, 2.6); for (const [x, z] of [[x0 + 1, z0 + 1], [x0 + 1, z1 - 1], [x1 - 1, z1 - 1]]) tower(b, x, z, 2.8);
  // ворота: балка с названием, раздвинутые створки, полосы и ежи перед въездом
  b.box('steel', x1, 5.3, gate.z, 0.9, 0.7, gate.w + 1).box('hazard', x1 + 0.46, 4.98, gate.z, 0.03, 0.14, gate.w); for (const s of [-1, 1]) { b.box('rust', x1 - 0.55, 1.8, gate.z + s * (gate.w / 2 - 0.5), 0.16, 3.5, 1.1); b.box('hazard', x1 - 0.46, 1.1, gate.z + s * (gate.w / 2 - 0.5), 0.02, 0.3, 1.1); }
  for (const [x, z] of [[537, 359.5], [538, 372.5], [541, 360.6]]) for (const r of [[0.6, 0, 0.78], [-0.6, 0.9, 0.78], [0, 1.6, 0.78]] as const) b.box('rust', x, 0.55, z, 0.12, 1.7, 0.12, [r[0], r[1], r[2]]);
  // плац: плиты, разметка, флагшток
  for (let x = 496; x < 530; x += 4) for (let z = 363; z < 392; z += 4) b.box('slab', x, 0.015, z, 3.94, 0.03, 3.94); b.box('yellow', 513, 0.034, 366, 34, 0.01, 0.14).box('yellow', 503, 0.034, 384.5, 18, 0.01, 0.14);
  b.box('concrete', 503, 0.3, 378, 2.2, 0.6, 2.2).cyl('steel', 503, 5, 378, 0.06, 8.8).sphere('copper', 503, 9.45, 378, 0.12);
  for (const h of FORT_HUTS) house(b, h, h.id === 'f_hangar' ? 'tech' : 'concrete');
  // Цитадель: стол с рельефной картой долины, рация, полки с железом, лампы
  b.box('wood', 483, 0.82, 364, 3.2, 0.1, 1.7).box('dark', 483, 0.4, 364, 2.8, 0.76, 1.3).box('teal', 483, 0.885, 364, 2.8, 0.03, 1.34); for (const [x, z, h] of [[482.2, 363.7, 0.16], [482.9, 364.3, 0.1], [483.7, 363.8, 0.2], [484, 364.4, 0.08]]) b.cyl('sand', x, 0.9 + h / 2, z, 0.2, h, undefined, 0.06);
  b.box('green', 481, 0.6, 359.2, 2.4, 1.2, 0.7).box('black', 480.6, 1.35, 359.1, 0.8, 0.45, 0.5).box('amber', 480.6, 1.4, 359.36, 0.5, 0.12, 0.02).box('steel', 481.6, 1.35, 359.1, 0.6, 0.35, 0.4).cyl('steel', 482, 2.3, 359, 0.015, 1.7);
  for (const x of [485, 487.5]) { b.box('dark', x, 1.1, 358.6, 2, 2.2, 0.06); for (const y of [0.5, 1.1, 1.7]) b.box('steel', x, y, 358.85, 2, 0.05, 0.5); }
  for (const [x, y, m] of [[484.5, 0.72, 'crateBox'], [485.4, 0.7, 'rust'], [487, 1.32, 'copper'], [487.9, 1.3, 'crateBox'], [485, 1.92, 'green'], [488, 0.72, 'teal']] as const) b.box(m, x, y, 358.85, 0.5, 0.36, 0.36);
  b.box('lamp', 484, 4.7, 364, 3, 0.08, 0.24);
  // ангар: стенды с захватами, кран-балка, верстак, пульт
  for (const [x, z] of FORT_STANDS) {
    b.box('steel', x, 0.06, z, 1.9, 0.12, 1.9).box('hazard', x, 0.125, z - 0.86, 1.9, 0.01, 0.16); for (const s of [-1, 1]) { b.box('dark', x + s * 0.86, 1.35, z + 0.72, 0.16, 2.5, 0.2).box('yellow', x + s * 0.7, 1.62, z + 0.45, 0.34, 0.1, 0.55).cyl('steel', x + s * 0.58, 1.62, z + 0.2, 0.05, 0.14, [0, 0, H]); b.box('lamp', x + s * 0.86, 1.9, z + 0.61, 0.05, 1, 0.02); }
    b.box('dark', x, 2.62, z + 0.72, 1.9, 0.16, 0.24).pipe('copper', x - 0.35, z + 0.7, x - 0.35, z + 2, 2.5, 0.035).box('tech', x, 1.6, z + 1.2, 0.9, 1.6, 0.4).box('amber', x, 2.1, z + 0.99, 0.5, 0.06, 0.02);
  }
  b.box('yellow', 488, 4.9, 395.6, 17.4, 0.34, 0.26).box('dark', 489.4, 4.62, 395.6, 0.9, 0.34, 0.6).cyl('steel', 489.4, 3.9, 395.6, 0.02, 1.2).torus('steel', 489.4, 3.2, 395.6, 0.12, 0.03);
  b.box('wood', 481.2, 0.92, 388.6, 3.4, 0.08, 1).box('steel', 481.2, 0.45, 388.6, 3.2, 0.86, 0.8).box('rust', 480.2, 1.06, 388.7, 0.5, 0.2, 0.34).cyl('steel', 481.4, 1.1, 388.6, 0.17, 0.28).box('red', 482.4, 1.07, 388.5, 0.5, 0.22, 0.26).cyl('copper', 481.9, 1, 388.9, 0.03, 0.4, [0, 0, H]);
  b.box('tech', 495.8, 0.55, 390, 1, 1.1, 2.4).box('dark', 495.62, 1.2, 390, 0.7, 0.2, 2.2, [0, 0, 0.35]).box('cold', 495.42, 1.3, 389.6, 0.02, 0.2, 0.8, [0, 0, 0.35]).box('amber', 495.42, 1.3, 390.6, 0.02, 0.12, 0.3, [0, 0, 0.35]);
  for (const z of [391, 396]) b.box('lamp', 488, 5.2, z, 8, 0.08, 0.3); b.box('crateBox', 479.4, 0.35, 389.6 + 1, 1.1, 0.7, 0.7); b.box('green', 479.4, 0.3, 389.6, 0.9, 0.6, 0.6).box('steel', 479.4, 0.62, 389.6, 0.94, 0.05, 0.64);
  // казарма
  for (const x of [510, 513, 516, 519]) { b.box('steel', x, 0.36, 401.6, 1, 0.06, 2.1).box('green', x, 0.46, 401.5, 0.94, 0.16, 1.9).box('cream', x, 0.58, 402.4, 0.6, 0.1, 0.36); for (const [a, c] of [[-.46, -1], [.46, -1], [-.46, 1], [.46, 1]]) b.box('steel', x + a, 0.45, 401.6 + c, 0.06, 0.9, 0.06); }
  b.box('green', 520, 1, 396.1, 1, 2, 0.5).box('dark', 520, 1, 396.36, 0.03, 1.9, 0.02).box('steel', 520.2, 1.05, 396.38, 0.05, 0.16, 0.04).box('lamp', 514, 3.1, 399, 2, 0.07, 0.2);
  // склад сестры Описи: прилавок под навесом
  b.box('wood', 508.5, 1.02, 358, 5, 0.08, 1).box('tech', 508.5, 0.5, 358, 4.8, 1, 0.8).box('hazard', 508.5, 0.86, 358.41, 4.8, 0.1, 0.02); for (const x of [506.1, 510.9]) b.box('steel', x, 1.4, 359, 0.12, 2.8, 0.12);
  b.box('rust', 508.5, 2.9, 357, 5.8, 0.08, 4.8, [0.06, 0, 0]); b.box('dark', 508.5, 1.05, 354.6, 5.2, 2.1, 0.08); for (const y of [0.4, 1, 1.6]) b.box('steel', 508.5, y, 354.9, 5.2, 0.05, 0.6);
  for (const [x, y, m] of [[506.6, 0.6, 'green'], [507.5, 0.58, 'crateBox'], [508.8, 0.6, 'green'], [510, 0.6, 'red'], [506.9, 1.2, 'copper'], [508, 1.22, 'green'], [509.4, 1.2, 'crateBox'], [510.4, 1.2, 'teal'], [507.4, 1.78, 'cream'], [509, 1.78, 'green']] as const) b.box(m, x, y, 354.95, 0.7, 0.32, 0.4);
  b.cyl('cold', 507, 1.2, 358, 0.06, 0.26).cyl('steel', 507, 1.08, 358, 0.08, 0.04).cyl('steel', 507, 1.34, 358, 0.08, 0.04).box('green', 509.6, 1.16, 358.1, 0.5, 0.2, 0.3);
  // ящики у стены; дозорные манекены тира
  for (const [x, z] of [[523.4, 361.2], [524.8, 361.6], [500.4, 355.4]]) { b.box('green', x, 0.5, z, 1.2, 1, 1.2).box('steel', x, 0.5, z, 1.24, 0.08, 1.24).box('steel', x, 0.96, z, 1.24, 0.08, 1.24); }
  // броневик «Цитадель»: клиновидный корпус, шесть колёс, башня с пулемётом
  const X = 522.5, Z = 377.5;
  b.box('green', X, 1.25, Z, 5.6, 1.1, 2.5).box('green', X + 2.9, 1.15, Z, 1.2, 0.8, 2.4, [0, 0, -0.5]).box('green', X - 0.5, 2, Z, 3.6, 0.6, 2.1).box('green', X + 1.5, 1.95, Z, 1.1, 0.6, 2.0, [0, 0, -0.55]);
  b.box('black', X + 1.82, 2.06, Z, 0.04, 0.2, 1.5, [0, 0, -0.55]).box('steel', X + 3.3, 0.85, Z, 0.3, 0.3, 2.6).box('yellow', X - 2.82, 1.5, Z, 0.02, 0.3, 1.6); for (const s of [-1, 1]) b.cyl('lamp', X + 3.42, 1.25, Z + s * 0.85, 0.13, 0.08, [0, 0, H]);
  for (const a of [-2, 0, 2]) for (const s of [-1, 1]) { b.cyl('black', X + a, 0.58, Z + s * 1.2, 0.58, 0.46, [H, 0, 0], 0.58, 24).cyl('steel', X + a, 0.58, Z + s * 1.44, 0.26, 0.04, [H, 0, 0]); b.torus('dark', X + a, 0.58, Z + s * 1.43, 0.46, 0.06); }
  b.cyl('green', X - 0.7, 2.5, Z, 0.75, 0.45, undefined, 0.6, 20).cyl('dark', X + 0.5, 2.55, Z, 0.07, 1.9, [0, 0, H]).cyl('steel', X - 1.8, 3.3, Z + 0.8, 0.015, 2.2).box('crateBox', X - 2, 2.45, Z - 0.5, 0.7, 0.35, 0.8);
}
const UNDER: Look = { sex: 'm', skin: '#3a3a38', hair: '', hairColor: '#111', beard: false, suit: '#22252a', trim: '#22252a', num: '', height: 1, build: 0.6, dirt: 0.6 };

/** Пустой костюм: стоит, визор погашен; сошёл со стенда — стоит там, где бросили */
function EmptySuit({ s }: { s: PowerSuit }) {
  const g = useRef<THREE.Group>(null!);
  useEffect(() => {
    let dead = false, ch: Awaited<ReturnType<typeof createCharacter>> | null = null;
    void createCharacter({ ...UNDER, power: s.kind, bracelet: false, weapon: false }).then(c => { if (dead) return c.dispose(); ch = c; c.update(0.4); c.powerLight(false); g.current.add(c.root); });
    return () => { dead = true; ch?.dispose(); };
  }, [s.kind]);
  return <group ref={g} position={[s.x, (levelAt(s.x) === 4 ? terrainAt(s.x, s.z) : 0) + (s.fort ? 0.12 : 0), s.z]} rotation-y={s.fort ? Math.PI : s.yaw} />;
}
export function PowerSuits() {
  const [list, set] = useState<PowerSuit[]>([]), key = useRef(''), t = useRef(0);
  useFrame((_, dt) => {
    if ((t.current += dt) < 0.25) return; t.current = 0;
    const l = net.suits.filter(s => !s.by && Math.hypot(s.x - net.me.x, s.z - net.me.z) < 90), k = l.map(s => `${s.id}${s.x.toFixed(1)}${s.z.toFixed(1)}`).join(); if (k !== key.current) { key.current = k; set(l); }
  });
  return <>{list.map(s => <EmptySuit key={s.id} s={s} />)}</>;
}
/** Полотнище Ордена: купол и меч */
function Banner({ pos, rot = 0, h = 3 }: { pos: [number, number, number]; rot?: number; h?: number }) {
  const map = useMemo(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#23272b'; g.fillRect(0, 0, 256, 512); g.strokeStyle = g.fillStyle = '#c29b35'; g.lineWidth = 10; g.strokeRect(14, 14, 228, 484);
    g.beginPath(); g.arc(128, 250, 78, Math.PI, 0); g.closePath(); g.stroke(); for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.moveTo(128, 250); g.lineTo(128 + Math.sin(a) * 78, 250 - Math.cos(a) * 78); g.stroke(); }
    g.fillRect(122, 120, 12, 250); g.fillRect(92, 300, 72, 12); g.beginPath(); g.moveTo(116, 120); g.lineTo(128, 88); g.lineTo(140, 120); g.fill(); g.font = '700 40px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('АРСЕНАЛ-9', 128, 446);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }, []);
  return <mesh position={pos} rotation-y={rot} castShadow><planeGeometry args={[h / 2, h, 1, 6]} /><meshStandardMaterial map={map} roughness={0.95} side={THREE.DoubleSide} /></mesh>;
}
/** Место гибели дозора: разбитый «Молот» на боку, воронка, след гусениц */
function makeWreck(b: Build) {
  b.box('rust', 0.5, 0.28, 0.5, 0.9, 0.5, 0.7, [0.3, 0.6, 0.2]).box('dark', -0.4, 0.2, -0.5, 0.3, 0.3, 0.9, [0, 0.7, 0.3]).box('rust', 1.4, 0.12, -0.5, 0.5, 0.2, 0.3, [0.2, 0.3, 0]).cyl('steel', -1.2, 0.1, 0.6, 0.12, 0.7, [H, 0.5, 0]);
  b.cyl('dark', 0, 0.02, 0, 1.9, 0.04, undefined, 1.7, 20).cyl('cold', 0.5, 0.62, 0.62, 0.06, 0.24, [0.4, 0, 0.4]).box('crateBox', 3.4, 0.2, -2, 0.7, 0.4, 0.45).box('green', 3.4, 0.44, -2, 0.5, 0.16, 0.36);
}
export function Arsenal() {
  const g = useRef<THREE.Group>(null!), y = useMemo(() => terrainAt(PATROL.x, PATROL.z), []);
  useFrame(() => { g.current.visible = Math.hypot(net.me.x - FORT.x, net.me.z - FORT.z) < 420; });
  return <>
    <group ref={g}><Static make={makeFort} />
      <Sign text="АРСЕНАЛ-9" sub="ОРДЕН СТАЛЬНОГО КУПОЛА · стволы в землю" pos={[FORT.x1 + 0.5, 5.35, FORT.gate.z]} rot={H} w={6.6} color="#d8b04a" bg="#1c2024" />
      <Sign text="ЦИТАДЕЛЬ" pos={[493.4, 3.6, 364]} rot={H} w={3} color="#d8b04a" bg="#1c2024" /><Sign text="АНГАР БРОНИ" pos={[488, 5, 386.7]} rot={Math.PI} w={4.6} color="#d8b04a" bg="#1c2024" />
      <Sign text="КАЗАРМА" pos={[514, 3, 394.2]} rot={Math.PI} w={2.8} color="#d8b04a" bg="#1c2024" /><Sign text="СКЛАД" sub="ячейки · патроны" pos={[508.5, 2.6, 359.5]} w={2.6} color="#d8b04a" bg="#1c2024" />
      <Banner pos={[479.3, 2.9, 364]} rot={H} /><Banner pos={[503.8, 8, 378]} h={2.4} /><Banner pos={[FORT.x1 + 1.35, 3.6, 361]} rot={H} h={2.6} /><Banner pos={[FORT.x1 + 1.35, 3.6, 371]} rot={H} h={2.6} />
      {FORT_STANDS.map(([x, z], i) => <Stencil key={i} text={`СТЕНД ${i + 1}`} pos={[x, 0.14, z - 1.1]} rot={[-H, 0, Math.PI]} w={1.3} h={0.32} />)}
    </group>
    <group position={[PATROL.x, y, PATROL.z]}><Static make={makeWreck} /></group>
    <PowerSuits />
  </>;
}

// ——— управление и приборы ———
export function nearSuit(): PowerSuit | null {
  if (net.vitals.state !== PS.Ok || net.suitOf(net.id!) || net.seatOf(net.id!)) return null;
  return net.suits.filter(s => !s.by && Math.hypot(s.x - net.me.x, s.z - net.me.z) < SUIT_REACH).sort((a, b) => Math.hypot(a.x - net.me.x, a.z - net.me.z) - Math.hypot(b.x - net.me.x, b.z - net.me.z))[0] ?? null;
}
export function SuitPrompt() {
  const s = nearSuit(); if (!s) return null; const d = POWER[s.kind], locked = s.fort && !net.quest.flags.order_in;
  return <div className="prompt loot"><div className="lootwhat">{d.name}</div><span>{locked ? 'Заперта: броню выдаёт Командор Ворон' : <><kbd>{kb('KeyE')}</kbd> надеть</>}</span><span className="muted">заряд {Math.round(s.cell)}% · целость {Math.round(s.hp)}%</span></div>;
}
export function SuitHud() {
  const s = net.suitOf(net.id!), was = useRef(''), on = s?.id ?? '';
  useEffect(() => { if (was.current !== on) { sfx(on ? 'open' : 'close', 0, 0, 1, 0.7); was.current = on; } }, [on]);
  if (!s) return null; const d = POWER[s.kind], cells = net.inv.items.power_cell ?? 0;
  const Bar = ({ n, v }: { n: string; v: number }) => <div className="gline"><span>{n}</span><div className={`gauge${v < 20 ? ' low' : ''}`}><b style={{ width: `${v}%` }} /></div><em>{Math.round(v)}%</em></div>;
  return <><div className="suitvisor" /><div className="suithud"><div className="suitname">{d.short}<span><kbd>{kb('KeyJ')}</kbd> выйти</span></div><Bar n="ЗАРЯД" v={s.cell} /><Bar n="ПЛАСТИНЫ" v={s.hp} />
    <div className="sub">{s.cell <= 0 ? <b className="bad">ЯЧЕЙКА СЕЛА — нужна новая</b> : `запасных ячеек: ${cells}`}</div></div></>;
}
