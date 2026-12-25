// Хранилище Смотрителей (ограбление H4): вид. Дверь в лаборатории Убежища 12, приёмная с доской правил, четыре комнаты недели, зал Казначея, сейф.
// Раскладка, обстановка и столкновения — packages/shared/src/legends/h4.ts; ход — apps/server/src/legends/H4.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CORE_CRATES, CORE_PILLARS, CORE_SW, ES, FILES4, FILE_NOTE, FURN4, H4_BOXES, INTERACT, KEEP, KIND_NAME, LAB4, MODS4, STRIP4, STRIPS4, at4, ceil18, clock4, layout4, place4, readBest, roomX, setH4, stripOn, type Layout4 } from '@db/shared';
import { flagOn, net } from './net';
import { basicMat, stdMat } from './style/materials';
import { PAL } from './style/palette';
import { Inst, type P } from './Surface';
import { Static, type Build } from './Vault';
import { VaultSign } from './VaultSign';

const H = Math.PI / 2, noRay = () => {}, K = KEEP, SIGN = { bg: PAL.navy, ink: PAL.cream, edge: PAL.mustard }, PAPER = { bg: PAL.cream, ink: PAL.navy, edge: PAL.teal };
const week = () => Number(net.legends.flags.h4_week ?? 0);

// ——— стены: крашеный бетон, синяя панель, латунная полоса ———
const shell = (b: Build) => {
  for (const w of H4_BOXES.slice(0, 5)) b.box('slab', w.x, K.hh / 2, w.z, w.w, K.hh, w.d);
  for (const w of H4_BOXES.slice(5, -10)) b.box(w.h > 6 ? 'slab' : 'limeNew', w.x, w.h / 2, w.z, w.w, w.h, w.d);
  b.box('floorTech', 4906, -0.05, 0, 12, 0.1, 12).box('ceil', 4906, K.hh + 0.1, 0, 12.4, 0.2, 12.4);
  for (const s of [-1, 1]) b.box('navy', 4906, 0.6, s * 5.73, 11.4, 1.2, 0.04).box('gold', 4906, 1.23, s * 5.725, 11.4, 0.05, 0.05);
  b.box('navy', 4900.27, 0.6, 0, 0.04, 1.2, 11.4).box('steel', 4902, 0.02, 2.6, 2, 0.04, 2).box('hazard', 4902, 0.045, 3.55, 2, 0.01, 0.12).box('hazard', 4902, 0.045, 1.65, 2, 0.01, 0.12); for (const z of [1.7, 3.5]) b.box('steel', 4900.6, 1.5, z, 0.16, 3, 0.16); b.box('steel', 4900.6, 3, 2.6, 0.2, 0.2, 2);
  // шкаф обходчика и рубильник
  b.box('steel', K.box[0], 0.95, -5.45, 1.6, 1.9, 0.56).box('dark', K.box[0], 0.95, -5.16, 0.02, 1.8, 0.02); for (const s of [-1, 1]) b.box('gold', K.box[0] + s * 0.12, 1, -5.14, 0.04, 0.24, 0.05); b.box('steel', K.hall - 0.36, 1.3, 2.6, 0.16, 0.7, 0.5).box('red', K.hall - 0.5, 1.45, 2.6, 0.1, 0.34, 0.07).box('hazard', K.hall - 0.36, 0.88, 2.6, 0.17, 0.1, 0.5);
  for (let i = 0; i < K.rooms; i++) {
    const x = roomX(i), c = x + K.len / 2; b.box('slab', c, -0.05, 0, K.len, 0.1, K.rz * 2).box('ceil', c, K.rh + 0.1, 0, K.len + 0.4, 0.2, K.rz * 2 + 0.4);
    for (const s of [-1, 1]) { b.box('navy', c, 0.6, s * 9.73, K.len - 0.6, 1.2, 0.04).box('gold', c, 1.23, s * 9.725, K.len - 0.6, 0.05, 0.05); for (let k = 0; k < 5; k++) b.box('rib', x + 2.4 + k * 4.8, K.rh / 2, s * 9.68, 0.3, K.rh, 0.14); b.pipe(s > 0 ? 'pipe' : 'copper', x + 0.3, s * 9.5, x + K.len - 0.3, s * 9.5, 4.3, 0.09); }
    for (const [lx, lz] of [[6, 0], [18, 0]]) b.box('cold', x + lx, K.rh - 0.05, lz, 0.3, 0.05, 5).box('steel', x + lx, K.rh - 0.01, lz, 0.5, 0.03, 5.2);
    for (const s of [-1, 1]) b.box('hazard', c, 0.008, s * 1.9, K.len - 1, 0.012, 0.1);
  }
  // дверные рамы: шестая — решётка хранилища
  for (let i = 0; i < 5; i++) { const x = roomX(i), top = i < 4 ? K.rh : K.ch; b.box('slab', x, (3 + top) / 2, 0, 0.5, top - 3, 3.22).box('hazard', x - 0.27, 3.08, 0, 0.05, 0.16, 3.3); for (const s of [-1, 1]) b.box('steel', x, 1.5, s * 1.66, 0.6, 3, 0.14); }
  // зал Казначея
  b.box('slab', 5022, -0.05, 0, 28, 0.1, 28).box('ceil', 5022, K.ch + 0.15, 0, 28.4, 0.3, 28.4).cyl('marble', 5021, 0.01, 0, 5, 0.025, undefined, 5, 56).torus('gold', 5021, 0.025, 0, 5, 0.05, [H, 0, 0]).torus('gold', 5021, 0.025, 0, 3.4, 0.03, [H, 0, 0]); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.box('gold', 5021 + Math.cos(a) * 4.2, 0.028, Math.sin(a) * 4.2, 0.6, 0.01, 0.1, [0, -a, 0]); }
  for (const s of [-1, 1]) { b.box('navy', 5019.5, 0.8, s * 13.73, 22.4, 1.6, 0.04).box('gold', 5019.5, 1.63, s * 13.725, 22.4, 0.06, 0.05); for (let k = 0; k < 6; k++) b.box('rib', 5010 + k * 4, 4.5, s * 13.68, 0.4, 9, 0.16); }
  for (const [x, z] of CORE_PILLARS) b.box('slab', x, K.ch / 2, z, 1.2, K.ch, 1.2).box('marble', x, 0.7, z, 1.24, 1.4, 1.24).box('gold', x, 1.44, z, 1.27, 0.07, 1.27).box('gold', x, 7.6, z, 1.27, 0.07, 1.27);
  for (const [x, z] of CORE_SW) { const s = Math.sign(z); b.box('steel', x, 0.95, z + s * 0.55, 1.1, 1.9, 0.4).box('dark', x, 1.25, z + s * 0.34, 0.8, 0.8, 0.03); for (const o of [-0.22, 0, 0.22]) b.cyl('copper', x + o, 1.3, z + s * 0.3, 0.06, 0.4); b.pipe('copper', x, z + s * 0.75, x, z + s * 0.76, 8.4, 0.08); b.cyl('copper', x, 5.2, z + s * 0.62, 0.07, 6.6); }
  for (const [x, z] of [[5014.5, 0], [5021, 0], [5027.5, 0]]) b.cyl('steelRound', x, 7.2, z, 0.5, 0.24, undefined, 0.14, 28).cyl('cold', x, 7.08, z, 0.43, 0.03, undefined, 0.43, 28).cyl('dark', x, 8.1, z, 0.02, 1.8);
  // хранилище: сейф, полки с пачками
  b.box('slab', 5031, 6.2, 0, 0.5, 5.6, 4.02).box('steel', 5034.8, 0.75, 0, 1.2, 1.5, 2.6).box('navy', 5034.18, 0.78, 0, 0.05, 1.24, 2.3).cyl('gold', 5034.12, 0.85, 0.5, 0.22, 0.07, [0, 0, H], 0.22, 32).box('gold', 5034.1, 0.85, -0.5, 0.06, 0.34, 0.06);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const z = s * (4 + k * 3); b.box('steel', 5035.2, 1.1, z, 0.7, 2.2, 2.2); for (const y of [0.35, 0.95, 1.55]) { b.box('dark', 5034.83, y + 0.2, z, 0.02, 0.44, 2); for (let q = 0; q < 6; q++) b.box(q % 3 ? 'homeLime' : 'cream', 5034.8, y + 0.12, z - 0.8 + q * 0.32, 0.1, 0.22, 0.24); } }
};
/** Обстановка комнаты недели */
const furnish = (l: Layout4) => (b: Build) => l.rooms.forEach((k, i) => {
  const at = (x: number, z: number) => at4(l, i, [x, z]);
  if (k === 'guard') for (const [x, z, w, d, h] of FURN4.guard.slice(5)) { const [X, Z] = at(x, z), s = -Math.sign(Z); b.box('steel', X, h / 2, Z, w, h, d); for (let q = 0; q < 4; q++) b.box('navy', X - w / 2 - 0.01, h / 2, Z - 0.75 + q * 0.5, 0.02, h - 0.2, 0.44).box('gold', X - w / 2 - 0.03, 1, Z - 0.6 + q * 0.5, 0.03, 0.14, 0.03); b.box('hazard', X, h + 0.02, Z + s * 0.9, w, 0.03, 0.12); }
  if (k === 'keys') {
    FURN4.keys.slice(0, 4).forEach(([x, z, w, d, h]) => { const [X, Z] = at(x, z), s = -Math.sign(Z); b.box('steel', X, h / 2, Z, w, h, d).box('dark', X, 0.95, Z + s * (d / 2 + 0.01), 0.7, 0.5, 0.03).cyl('red', X, 1.0, Z + s * (d / 2 + 0.16), 0.035, 0.36, [s * 0.7, 0, 0]).sphere('red', X, 1.14, Z + s * (d / 2 + 0.29), 0.07); });
    FURN4.keys.slice(4).forEach(([x, z, w, d, h]) => { const [X, Z] = at(x, z); b.box('dark', X, h / 2, Z, w - 0.2, h, d - 0.1); for (const e of [-1, 1]) { b.box('steel', X, h / 2, Z + e * (d / 2), w, h, 0.08); for (let r = 0; r < 5; r++) for (let q = 0; q < 7; q++) b.box((r * 3 + q) % 4 ? 'copper' : 'amber', X + e * (w / 2 - 0.08), 0.3 + r * 0.4, Z - 1.2 + q * 0.4, 0.06, 0.18, 0.22); } });
  }
  if (k === 'floor') { const [x, z, w, d, h] = FURN4.floor[1], [X, Z] = at(x, z); b.box('steel', X, h / 2, Z, w, h, d).box('dark', X - w / 2 - 0.01, 0.95, Z, 0.03, 0.4, 1.1); for (let q = 0; q < 4; q++) b.cyl(q % 2 ? 'amber' : 'red', X - w / 2 - 0.04, 0.95, Z - 0.4 + q * 0.27, 0.06, 0.05, [0, 0, H]); for (const s of STRIPS4) { b.box('dark', roomX(i) + s, 0.006, 0, STRIP4.w, 0.01, 19.3); for (const e of [-1, 1]) b.box('hazard', roomX(i) + s + e * (STRIP4.w / 2 + 0.06), 0.012, 0, 0.12, 0.014, 19.3); } }
  if (k === 'steam') FURN4.steam.slice(0, 3).forEach(([x, z, w, , h], j) => { const [X, Z] = at(x, z), e = j ? -1 : 1; b.cyl('teal', X, h / 2 + 0.1, Z, w / 2 - 0.12, h - 0.4, undefined, w / 2 - 0.12, 40).cyl('teal', X, h + 0.1, Z, 0.7, 0.5, undefined, w / 2 - 0.14, 40).cyl('steelRound', X, 0.12, Z, w / 2, 0.24, undefined, w / 2, 40); for (const y of [0.8, 1.7, 2.6]) b.torus('steelRound', X, y, Z, w / 2 - 0.1, 0.04, [H, 0, 0]); b.cyl('steelRound', X, 4.1, Z, 0.24, 1.8); b.cyl('copper', X + e * (w / 2 + 0.05), 1.15, Z, 0.07, 0.5, [0, 0, H]); b.cyl('cream', X, 2.1, Z - Math.sign(Z) * (w / 2 - 0.08), 0.22, 0.08, [H, 0, 0], 0.22, 28); });
  if (k === 'lock') { const [x, z, w, d, h] = FURN4.lock[4], [X, Z] = at(x, z); b.box('steel', X, h / 2, Z, w, h, d).box('dark', X - w / 2 - 0.01, 1.05, Z, 0.03, 0.4, 1.2).box('amber', X - w / 2 - 0.03, 1.1, Z, 0.02, 0.2, 0.9).cyl('red', X - w / 2 - 0.04, 0.72, Z, 0.11, 0.08, [0, 0, H], 0.11, 28); }
  if (k === 'files') {
    FURN4.files.slice(0, 6).forEach(([x, z, w, d, h]) => { const [X, Z] = at(x, z), s = -Math.sign(Z); b.box('green', X, h / 2, Z, w, h, d); for (let r = 0; r < 3; r++) for (const o of [-0.34, 0.34]) b.box('cream', X + o, 0.28 + r * 0.46, Z + s * (d / 2 + 0.01), 0.6, 0.38, 0.03).box('gold', X + o, 0.28 + r * 0.46, Z + s * (d / 2 + 0.05), 0.2, 0.04, 0.05); });
    const [x, z, w, d, h] = FURN4.files[6], [X, Z] = at(x, z); b.box('wood', X, h - 0.03, Z, w, 0.06, d); for (const e of [-1, 1]) b.box('steel', X, h / 2 - 0.03, Z + e * (d / 2 - 0.15), w - 0.1, h - 0.06, 0.26).box('steel', X + 0.3, 1.55, Z + e * 1.0, 0.07, 1.3, 0.07); b.box('dark', X - 0.1, h + 0.07, Z, 0.4, 0.08, 0.7);
  }
});
/** Ящики-укрытия: списком для модели */
const crates = (l: Layout4): P[] => [...l.rooms.flatMap((k, i) => FURN4[k].filter(([, , w, d, h]) => h === 1.05 && w + d > 2.6 && w + d < 2.8).map(([x, z, w, d], q): P => { const [X, Z] = at4(l, i, [x, z]); return [X, Z, (w > d ? 0 : H) + (q % 2 ? 0.03 : -0.02), 1.15]; })), ...CORE_CRATES.map(([x, z, w, d]): P => [x, z, w > d ? 0 : H, 1.15])];

// ——— подвижное ———
const leaf = (b: Build) => { b.box('steel', 0, 1.5, 0, 0.26, 3, 3.2); for (const s of [-1, 1]) { b.box('gold', s * 0.14, 0.25, 0, 0.02, 0.1, 3.1).box('gold', s * 0.14, 2.75, 0, 0.02, 0.1, 3.1); for (const y of [0.9, 2.1]) b.box('navy', s * 0.14, y, 0, 0.02, 0.9, 2.8); b.cyl('gold', s * 0.17, 1.5, 0, 0.34, 0.07, [0, 0, H], 0.34, 32); } };
const grate = (b: Build) => { for (let i = 0; i < 14; i++) b.cyl('steelRound', 0, 1.7, -1.89 + i * 0.29, 0.035, 3.4); for (const y of [0.1, 1.2, 2.3, 3.3]) b.box('steel', 0, y, 0, 0.09, 0.09, 3.96); };
function Door({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null!), k = useRef(flagOn(`h4_d${i}`) ? 1 : 0);
  useFrame((_, dt) => { k.current += Math.max(-dt * 0.8, Math.min(dt * 0.8, (flagOn(`h4_d${i}`) ? 1 : 0) - k.current)); g.current.position.y = k.current * (i < 5 ? 2.96 : 3.36); g.current.visible = k.current < 0.99 || i < 5; });
  return <group ref={g} position-x={i < 5 ? roomX(i) : 5031} userData={{ passable: true }}><Static make={i < 5 ? leaf : grate} /></group>;
}
/** Полосы пола: горят голубым, перед включением мигают */
function Strips({ i }: { i: number }) {
  const m = useMemo(() => STRIPS4.map(() => stdMat({ color: PAL.concreteDark, emissive: PAL.neonTeal, emissiveIntensity: 0, transparent: true, opacity: 0.9 })), []); useEffect(() => () => m.forEach(q => q.dispose()), [m]);
  useFrame(() => { const t = net.viewTime() / 1000, live = flagOn('h4_floor'); m.forEach((q, j) => { const on = live && stripOn(j, t), soon = live && !on && stripOn(j, t + 0.6); q.emissiveIntensity = on ? 1.5 + Math.sin(t * 50 + j) * 0.35 : soon && Math.sin(t * 34) > 0 ? 0.7 : 0; }); });
  return <>{STRIPS4.map((s, j) => <mesh key={j} position={[roomX(i) + s, 0.018, 0]} rotation-x={-H} material={m[j]} raycast={noRay}><planeGeometry args={[STRIP4.w - 0.1, 19.2]} /></mesh>)}</>;
}
/** Вентили: закрытый стоит, открытый подрагивает и парит */
function Valves({ l, i }: { l: Layout4; i: number }) {
  const refs = useRef<(THREE.Group | null)[]>([]), puff = useRef<(THREE.Mesh | null)[]>([]), m = useMemo(() => ({ red: stdMat({ color: PAL.danger, roughness: 0.6, metalness: 0.3 }), fog: basicMat({ color: PAL.cream, transparent: true, opacity: 0.16, depthWrite: false }) }), []); useEffect(() => () => { m.red.dispose(); m.fog.dispose(); }, [m]);
  const list = FURN4.steam.slice(0, 3).map(([x, z, w], j) => { const [X, Z] = at4(l, i, [x, z]), e = j ? -1 : 1; return [X + e * (w / 2 + 0.3), Z, e] as const; });
  useFrame((_, dt) => { const t = net.viewTime() / 1000; list.forEach((_, j) => { const shut = flagOn(`h4_v${j}`) || !flagOn('h4_steam'), g = refs.current[j], p = puff.current[j]; if (g) g.rotation.x += shut ? (0 - g.rotation.x) * Math.min(1, dt * 4) : Math.sin(t * 30 + j) * 0.01; if (p) { p.visible = !shut; const k = (t * 0.9 + j * 0.3) % 1; p.position.y = 2.7 + k * 1.6; p.scale.setScalar(0.4 + k * 1.1); } }); });
  return <>{list.map(([x, z], j) => <group key={j}><group ref={r => { refs.current[j] = r; }} position={[x, 1.15, z]}><mesh rotation-y={H} material={m.red} raycast={noRay}><torusGeometry args={[0.24, 0.035, 12, 32]} /></mesh>{[0, H].map(a => <mesh key={a} rotation-x={a} material={m.red} raycast={noRay}><cylinderGeometry args={[0.02, 0.02, 0.46, 10]} /></mesh>)}</group><mesh ref={r => { puff.current[j] = r; }} position={[x, 2.7, z]} material={m.fog} raycast={noRay}><sphereGeometry args={[0.6, 20, 14]} /></mesh></group>)}</>;
}
/** Обмотка Казначея: золотистый кокон вокруг него и искрящие щиты */
function Coil() {
  const g = useRef<THREE.Group>(null!), lamps = useRef<(THREE.Mesh | null)[]>([]), m = useMemo(() => ({ ring: basicMat({ color: PAL.neonTeal, transparent: true, opacity: 0.7, depthWrite: false }), on: basicMat({ color: PAL.neonRed }), off: basicMat({ color: PAL.rustDark }) }), []); useEffect(() => () => Object.values(m).forEach(q => q.dispose()), [m]);
  useFrame(() => {
    const t = net.viewTime() / 1000, live = flagOn('h4_shield'), e = live ? [...net.enemies.values()].find(e => e.type.startsWith('keeper') && e.view.state !== ES.Dead) : undefined; g.current.visible = !!e;
    if (e) { g.current.position.set(e.view.x, 0, e.view.z); g.current.children.forEach((c, i) => { c.position.y = 0.35 + ((t * 0.7 + i / 5) % 1) * 2.4; }); m.ring.opacity = 0.5 + Math.sin(t * 24) * 0.2; }
    lamps.current.forEach((q, j) => { if (q) q.material = live && !flagOn(`h4_s${j}`) ? m.on : m.off; });
  });
  return <><group ref={g}>{[0, 1, 2, 3, 4].map(i => <mesh key={i} rotation-x={H} material={m.ring} raycast={noRay}><torusGeometry args={[1.45, 0.03, 8, 48]} /></mesh>)}</group>{CORE_SW.map(([x, z], j) => <mesh key={j} ref={r => { lamps.current[j] = r; }} position={[x, 2.05, z + Math.sign(z) * 0.4]} raycast={noRay}><sphereGeometry args={[0.13, 20, 14]} /></mesh>)}</>;
}

// ——— доска: правила недели и лучшие обходы ———
function RuleBoard({ pos, rot }: { pos: [number, number, number]; rot: number }) {
  const [key, setKey] = useState(''), cv = useMemo(() => { const c = document.createElement('canvas'); c.width = 1024; c.height = 720; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, t, m: stdMat({ map: t, roughness: 0.85 }) }; }, []); useEffect(() => () => { cv.t.dispose(); cv.m.dispose(); }, [cv]);
  useFrame(() => { const k = `${week()}#${net.legends.flags.h4_best ?? ''}`; if (k !== key) setKey(k); });
  useEffect(() => {
    if (!key) return; const g = cv.c.getContext('2d')!, l = layout4(week()), F = (s: number, w = 700) => { g.font = `${w} ${s}px Oswald, Bahnschrift, sans-serif`; }; g.fillStyle = PAL.chalkboard; g.fillRect(0, 0, 1024, 720); g.fillStyle = PAL.cream;
    F(50); g.fillText('ОБХОД НЕДЕЛИ', 44, 78); F(30); l.rooms.forEach((k, i) => g.fillText(`${i + 1}. ${KIND_NAME[k]}`, 48, 136 + i * 40)); g.fillText('5. Казначей', 48, 296); g.fillStyle = PAL.coral; F(34); g.fillText('ПРАВИЛА', 48, 372); F(28);
    l.mods.forEach((k, i) => { const [a, t] = MODS4[k], cut = t.length > 34 ? t.lastIndexOf(' ', 34) : t.length; g.fillStyle = PAL.mustard; F(30); g.fillText(a, 48, 418 + i * 126); g.fillStyle = PAL.cream; F(25, 400); g.fillText(t.slice(0, cut), 48, 452 + i * 126); g.fillText(t.slice(cut).trim(), 48, 482 + i * 126); });
    g.strokeStyle = PAL.cream; g.globalAlpha = 0.5; g.lineWidth = 3; g.beginPath(); g.moveTo(500, 40); g.lineTo(500, 680); g.stroke(); g.globalAlpha = 1; g.fillStyle = PAL.cream; F(40); g.fillText('ЛУЧШИЕ ОБХОДЫ', 536, 78); F(28, 400); const best = readBest(net.legends.flags.h4_best);
    if (!best.length) g.fillText('Пусто. Чернила ждут.', 536, 136); best.forEach((q, i) => { g.fillStyle = i ? PAL.cream : PAL.mustard; g.fillText(`${clock4(q.sec)}`, 536, 136 + i * 46); g.fillText(q.who.slice(0, 24), 640, 136 + i * 46, 350); });
    cv.t.needsUpdate = true;
  }, [key, cv]);
  return <group position={pos} rotation-y={rot}><mesh material={cv.m} raycast={noRay}><planeGeometry args={[2.7, 1.9]} /></mesh><Static make={frame} /></group>;
}
const frame = (b: Build) => { for (const s of [-1, 1]) b.box('wood', 0, s * 0.99, -0.01, 2.86, 0.08, 0.07).box('wood', s * 1.39, 0, -0.01, 0.08, 1.98, 0.07); };

/** Невидимые коробки для камеры и выстрелов: вид собран одной сеткой */
const cols = (l: Layout4) => { const mat = basicMat({ visible: false }); return [...H4_BOXES.map(b => [b.x, b.h / 2, b.z, b.w, b.h, b.d]), ...l.rooms.flatMap((k, i) => FURN4[k].map(([x, z, w, d, h]) => { const [X, Z] = at4(l, i, [x, z]); return [X, h / 2, Z, w, h, d]; })), [4906, ceil18(4906) + 0.1, 0, 12, 0.2, 12], [4960, K.rh + 0.1, 0, 96, 0.2, 20], [5022, K.ch + 0.1, 0, 28, 0.2, 28], [4968, -0.1, 0, 136, 0.2, 28]].map(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; }); };
function Rooms({ w }: { w: number }) {
  const l = layout4(w), make = useMemo(() => furnish(l), [l]), boxes = useMemo(() => cols(l), [l]), list = useMemo(() => crates(l), [l]);
  return <><Static make={make} /><Inst name="wooden_military_crate" list={list} />{boxes.map((m, i) => <primitive key={i} object={m} />)}
    {l.rooms.map((k, i) => { const x = roomX(i), end = roomX(i + 1), of = (p: [number, number]) => at4(l, i, p); return <group key={i}><VaultSign text={KIND_NAME[k].toUpperCase()} pos={[x - 0.28, 3.42, 0]} rot={-H} w={2.8} h={0.4} {...SIGN} />
      {k === 'keys' && <><VaultSign text={`ПОРЯДОК: ${l.order.map(j => j + 1).join(' · ')}`} pos={[end - 0.3, 3.7, 0]} rot={-H} w={3} h={0.5} {...PAPER} />{FURN4.keys.slice(0, 4).map(([a, b], j) => { const [X, Z] = of([a, b]); return <VaultSign key={j} text={`РЕЛЕ ${j + 1}`} pos={[X, 1.7, Z - Math.sign(Z) * 0.2]} rot={Z > 0 ? Math.PI : 0} w={0.9} h={0.32} {...PAPER} />; })}</>}
      {k === 'floor' && <><Strips i={i} /><VaultSign text="ПОЛ ПОД ТОКОМ. ЖДАТЬ ТЁМНОЙ ПОЛОСЫ" pos={[end - 0.3, 3.7, 0]} rot={-H} w={4.6} h={0.42} {...PAPER} /></>}
      {k === 'steam' && <><Valves l={l} i={i} /><VaultSign text="КОТЕЛ: ТРИ ВЕНТИЛЯ, ОДНО ТЕРПЕНИЕ" pos={[end - 0.3, 3.7, 0]} rot={-H} w={4.4} h={0.42} {...PAPER} /></>}
      {k === 'lock' && <VaultSign text="НЕ ВЫХОДИТЬ, ПОКА НЕ СОШЛОСЬ" pos={[end - 0.3, 3.7, 0]} rot={-H} w={4} h={0.42} {...PAPER} />}
      {k === 'files' && <><VaultSign text={`НУЖЕН ${FILES4[l.file].clue.toUpperCase()}`} pos={[x + 3.96, 2.1, 0]} rot={-H} w={2.5} h={0.42} {...SIGN} />{FURN4.files.slice(0, 6).map(([a, b], j) => { const [X, Z] = of([a, b]), s = Math.sign(Z), rot = Z > 0 ? Math.PI : 0; return <group key={j}><VaultSign text={FILES4[j].name.toUpperCase()} pos={[X, 2.2, Z + s * 0.72]} rot={rot} w={2.3} h={0.32} {...SIGN} /><VaultSign text={FILE_NOTE[j]} pos={[X, 1.8, Z + s * 0.72]} rot={rot} w={3.6} h={0.26} {...PAPER} /></group>; })}</>}
    </group>; })}</>;
}
export function Keep18() {
  const [w, set] = useState(week()); useFrame(() => { const n = week(); setH4(n, net.quest.flags); if (n !== w) set(n); }); useEffect(() => { place4(w, INTERACT); }, [w]);
  return <group name="h4:keep"><Static make={shell} top={K.ch} /><Rooms key={w} w={w} />{[0, 1, 2, 3, 4, 5].map(i => <Door key={i} i={i} />)}<Coil /><RuleBoard pos={[K.board[0], 1.9, 5.7]} rot={Math.PI} />
    <VaultSign text="ХРАНИЛИЩЕ СМОТРИТЕЛЕЙ" pos={[4906, 3.3, -5.7]} w={4.2} h={0.5} {...SIGN} /><VaultSign text="КАЗНАЧЕЙ" pos={[5007.72, 3.42, 0]} rot={-H} w={2.8} h={0.4} {...SIGN} /><VaultSign text="ВЗНОС СДАН — МЕСТО ТВОЁ" pos={[5030.7, 4.6, 0]} rot={-H} w={5.4} h={0.6} {...SIGN} /><VaultSign text="ПОДЪЁМНИК" pos={[4900.5, 3.35, 2.6]} rot={H} w={1.7} h={0.3} {...PAPER} /></group>;
}

// ——— дверь в лаборатории ———
const labDoor = (b: Build) => { const [x, z] = LAB4.door; b.box('steel', x + 0.06, 1.15, z, 0.12, 2.3, 1.5).box('navy', x - 0.01, 1.1, z, 0.04, 2.1, 1.2).cyl('gold', x - 0.06, 1.1, z, 0.24, 0.06, [0, 0, H], 0.24, 32).box('hazard', x - 0.02, 0.06, z, 0.06, 0.12, 1.5); };
export function KeepDoor() {
  const [x, z] = LAB4.door, t = INTERACT.find(i => i.id === 'h4_table')!; return <group name="h4:door"><Static make={labDoor} /><VaultSign text="СПУСК СМОТРИТЕЛЕЙ" pos={[x - 0.03, 2.55, z]} rot={-H} w={1.7} h={0.3} {...SIGN} /><RuleBoard pos={[t.x, 1.75, 2.36]} rot={0} /></group>;
}
