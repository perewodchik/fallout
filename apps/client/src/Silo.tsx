// Ограбление «Арсенал-9»: вид. Будка шахты на плацу форта, ракетный люк за стеной, ревун, лебёдка, лифтовой холл, коридор с сетками, круглый склад.
// Места, столкновения и ход — packages/shared/src/legends/h3.ts; apps/server/src/legends/H3.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { CASE3, ENEMIES, ES, GRIDS9, H3_AT, H3_BOXES, HATCH9, HEAD9, MARTA, NPCS, SILO, SILO_CRATES, SILO_PILLARS, SILO_RACKS, floorAt, gridOn, setH3 } from '@db/shared';
import { PowerSuits } from './Arsenal';
import { Fire } from './Fire';
import { makeApc } from './fortVehicles';
import { useRoll } from './Heists';
import { Person } from './Hotel';
import { haulPose } from './haulView';
import { flagOn, lerpAngle, net } from './net';
import { basicMat } from './style/materials';
import { PAL } from './style/palette';
import { Inst, Sign, type P } from './Surface';
import { M, Static, type Build } from './Vault';
import { VaultSign } from './VaultSign';

const H = Math.PI / 2, noRay = () => {}, K = HEAD9, Q = SILO, SIGN = { bg: PAL.navy, ink: PAL.cream, edge: PAL.mustard };

// ——— будка на плацу ———
const x0 = K.x - K.w / 2, x1 = K.x + K.w / 2, z0 = K.z - K.d / 2, z1 = K.z + K.d / 2;
const booth = (b: Build) => {
  b.dusty = true; for (const w of H3_BOXES.slice(0, 5)) b.box('slab', w.x, K.h / 2, w.z, w.w, K.h, w.d); b.box('slab', K.x, 3, z0, 2.24, 0.8, 0.4);
  b.box('concrete', K.x, K.h + 0.15, K.z, K.w + 0.9, 0.3, K.d + 0.9).box('roofB', K.x, K.h + 0.325, K.z, K.w + 0.5, 0.05, K.d + 0.5);
  for (const x of [x0 - 0.05, x1 + 0.05]) for (const z of [z0 - 0.05, z1 + 0.05]) b.box('concrete', x, K.h / 2, z, 0.6, K.h, 0.6);
  // рама двери, направляющая, козырёк, лампа над входом
  for (const s of [-1, 1]) b.box('steel', K.x + s * 1.12, 1.3, z0 - 0.22, 0.14, 2.6, 0.12); b.box('steel', K.x + 1.1, 2.72, z0 - 0.26, 4.6, 0.14, 0.1); b.box('hazard', K.x, 2.9, z0 - 0.215, 2.2, 0.16, 0.03); b.box('concrete', K.x, 3.15, z0 - 0.7, 3.2, 0.14, 1.1);
  // шахтная машина на крыше: шкив, мотор, воздуховод
  b.box('steel', K.x - 0.9, K.h + 0.7, K.z + 0.6, 1.5, 0.75, 1.1).cyl('steelRound', K.x + 0.9, K.h + 0.95, K.z, 0.62, 0.2, [0, 0, H], 0.62, 28).torus('dark', K.x + 0.9, K.h + 0.95, K.z, 0.62, 0.05, [0, H, 0]); for (const s of [-1, 1]) b.box('rust', K.x + 0.9 + s * 0.22, K.h + 0.65, K.z, 0.08, 0.7, 0.3); b.pipe('pipe', x1 + 0.26, K.z - 1, x1 + 0.26, K.z + 1.6, 0.35, 0.09);
  // считыватель жетона
  b.box('steel', K.x - 1.55, 1.35, z0 - 0.27, 0.34, 0.5, 0.14).box('dark', K.x - 1.55, 1.42, z0 - 0.35, 0.2, 0.14, 0.02);
  // внутри: круг на полу и перила кабины
  b.box('floorTech', K.x, 0.02, K.z, K.w - 0.5, 0.04, K.d - 0.5).torus('yellow', K.x, 0.05, K.cab[1], 1.4, 0.035, [H, 0, 0]); for (const s of [-1, 1]) b.box('hazard', K.x + s * 2.05, 1, K.cab[1], 0.08, 0.1, 2.8).box('steel', K.x + s * 2.05, 0.5, K.cab[1] - 1.35, 0.06, 1, 0.06).box('steel', K.x + s * 2.05, 0.5, K.cab[1] + 1.35, 0.06, 1, 0.06);
  b.box('lamp', K.x, K.h - 0.05, K.z, 1.4, 0.05, 0.16);
};
const boothLeaf = (b: Build) => { b.dusty = true; b.box('steel', K.x, 1.3, z0 - 0.02, 2.2, 2.6, 0.12); for (const y of [0.5, 1.3, 2.1]) b.box('dark', K.x, y, z0 - 0.095, 2.1, 0.07, 0.04); b.box('hazard', K.x, 0.16, z0 - 0.09, 2.18, 0.2, 0.03).box('yellow', K.x, 1.7, z0 - 0.1, 0.5, 0.5, 0.015); };
/** Дверь отъезжает вдоль стены на восток */
function Booth() {
  const g = useRef<THREE.Group>(null!), k = useRef(0);
  useFrame((_, dt) => { setH3(net.quest.flags); const open = flagOn('h3_go') && !flagOn('h3_plan_trick') ? 1 : 0; k.current += Math.max(-dt * 0.8, Math.min(dt * 0.8, open - k.current)); g.current.position.set(k.current * 2.15, 0, k.current ? -0.2 : 0); });
  return <group name="h3:booth"><Static make={booth} /><group ref={g} userData={{ passable: true }}><Static make={boothLeaf} /></group><Sign text="ШАХТА № 9" sub="посторонним вниз запрещено" pos={[K.x, 3.62, z0 - 1.28]} rot={Math.PI} w={2.6} /></group>;
}

// ——— ракетный люк ———
const X = HATCH9.x, Z = HATCH9.z, ring = (b: Build) => {
  b.dusty = true; b.cyl('concrete', X, 0.42, Z, 2.62, 0.96, undefined, 2.45, 40).torus('steelRound', X, 0.9, Z, 2.2, 0.09, [H, 0, 0]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; b.box('hazard', X + Math.cos(a) * 2.33, 0.906, Z + Math.sin(a) * 2.33, 0.2, 0.02, 0.42, [0, -a, 0]); }
  // стойка с блоком: через него идёт трос
  for (const s of [-1, 1]) b.box('rust', X + s * 1.35, 1.75, Z - 2.2, 0.14, 3.3, 0.14, [0, 0, s * 0.38]); b.box('rust', X, 3.28, Z - 1.5, 0.18, 0.18, 1.9).cyl('steelRound', X, 3.08, Z - 0.7, 0.2, 0.12, [0, 0, H], 0.2, 20);
}, hole = (b: Build) => { b.cyl('black', X, 0.905, Z, 2.12, 0.015, undefined, 2.12, 40).cyl('steelRound', X, 2, Z - 0.5, 0.018, 2.2); };
const lid = (b: Build) => { b.dusty = true; b.cyl('steelRound', 0, 0.12, 0, 2.2, 0.24, undefined, 2.12, 40).torus('yellow', 0, 0.245, 0, 1.5, 0.05, [H, 0, 0]).box('steel', 0, 0.27, 0, 0.5, 0.1, 2.6).box('steel', 0, 0.27, 0, 2.6, 0.1, 0.5); for (const s of [-1, 1]) b.torus('dark', s * 1.7, 0.28, 0, 0.16, 0.035, [0, 0, 0], Math.PI); };
const winch = (b: Build) => { b.cyl('steelRound', 0, 0.3, 0, 0.2, 0.62, [0, 0, H], 0.2, 24); for (let i = 0; i < 9; i++) b.torus('dark', -0.24 + i * 0.06, 0.3, 0, 0.215, 0.022, [0, H, 0]); for (const s of [-1, 1]) b.cyl('orange', s * 0.34, 0.3, 0, 0.29, 0.05, [0, 0, H], 0.29, 24).box('steel', s * 0.42, 0.18, 0, 0.06, 0.36, 0.5); b.box('orange', 0.62, 0.3, 0, 0.36, 0.34, 0.34).box('steel', 0, 0.03, 0, 1.3, 0.06, 0.6); };
function Hatch({ off }: { off: boolean }) {
  return <group name="h3:hatch"><Static make={ring} />{off ? <><Static make={hole} /><group position={[546.6, floorAt(546.6, 664), 664]} rotation-y={0.4}><Static make={lid} /></group><group position={[X + 1.5, floorAt(X + 1.5, Z - 3.5), Z - 3.5]}><Static make={winch} /></group></> : <group position={[X, 0.88, Z]}><Static make={lid} /></group>}
    <Sign text="НЕ СТОЯТЬ" sub="взлёт без предупреждения" pos={[X, 0.62, Z - 2.72]} rot={Math.PI} w={1.8} /></group>;
}

// ——— ревун, лебёдка на тали ———
const [RX, RZ] = H3_AT.horn, [WX, WZ] = H3_AT.winch, [JX, JZ] = H3_AT.jack, [NX, NZ] = H3_AT.post;
const horn = (b: Build) => { b.cyl('red', 0, 0.2, 0, 0.17, 0.4, undefined, 0.17, 20).cyl('steelRound', 0, 0.42, 0, 0.05, 0.1).cyl('yellow', 0.3, 0.3, 0, 0.09, 0.42, [0, 0, -H], 0.24, 24).cyl('yellow', -0.3, 0.3, 0, 0.09, 0.42, [0, 0, H], 0.24, 24).cyl('dark', 0, 0.2, 0.2, 0.02, 0.24, [H, 0, 0]).cyl('wood', 0.09, 0.2, 0.32, 0.025, 0.16, [0, 0, H]); };
const pole = (b: Build) => { const g = floorAt(RX, RZ - 0.8); b.dusty = true; b.box('wood', RX, g + 0.8, RZ - 0.8, 0.22, 1.8, 0.22).box('wood', RX, g + 1.68, RZ - 0.8, 0.56, 0.08, 0.46).box('wood', RX, g + 0.6, RZ - 0.8, 0.5, 0.1, 0.1).box('concrete', RX, g + 0.05, RZ - 0.8, 0.5, 0.2, 0.5); };
const crane = (b: Build) => {
  b.dusty = true; for (const s of [-1, 1]) { b.box('orange', WX + s * 1.15, 1.55, WZ - 1.2, 0.16, 3.1, 0.16); for (const t of [-1, 1]) b.box('orange', WX + s * 1.15, 0.62, WZ - 1.2 + t * 0.36, 0.09, 1.35, 0.09, [t * 0.52, 0, 0]); } b.box('orange', WX, 3.12, WZ - 1.2, 2.7, 0.2, 0.2).box('steel', WX, 2.9, WZ - 1.2, 0.34, 0.26, 0.3);
  b.box('wood', WX, 0.44, WZ - 1.2, 1.5, 0.08, 0.9); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('wood', WX + s * 0.66, 0.2, WZ - 1.2 + t * 0.36, 0.1, 0.4, 0.1);
  b.box('steel', JX, 0.62, JZ - 0.8, 0.7, 1.24, 0.4).box('dark', JX, 1.05, JZ - 0.59, 0.5, 0.26, 0.02).torus('dark', JX + 0.42, 0.8, JZ - 0.8, 0.19, 0.025, [0, H, 0]).box('hazard', JX, 0.75, JZ - 0.59, 0.6, 0.07, 0.02); b.pipe('pipe', JX + 0.4, JZ - 0.9, WX - 1.15, WZ - 1.2, 0.05, 0.03, false);
};
function Prep() {
  const w = useRef<THREE.Group>(null!), c = useRef<THREE.Mesh>(null!), y = useRef(1.9);
  useFrame((_, dt) => { const t = flagOn('h3_jacked') ? 0.48 : 1.9; y.current += Math.max(-dt * 0.5, Math.min(dt * 0.5, t - y.current)); w.current.position.y = y.current; w.current.visible = !flagOn('h3_winch'); c.current.scale.y = Math.max(0.05, 2.85 - y.current - (w.current.visible ? 0.4 : 0.9)); c.current.position.y = 2.85 - c.current.scale.y / 2; });
  const blown = flagOn('h3_plan_loud') && flagOn('h3_go');
  return <group name="h3:prep"><Static make={pole} /><Static make={crane} />{!flagOn('h3_horn') && <group position={[RX, floorAt(RX, RZ - 0.8) + 1.72, RZ - 0.8]}><Static make={horn} /></group>}{blown && <group position={[NX, floorAt(NX, NZ + 0.8), NZ + 0.8]} rotation-y={0.3}><Static make={horn} /></group>}
    <group ref={w} position={[WX, 1.9, WZ - 1.2]} userData={{ passable: true }}><Static make={winch} /></group><mesh ref={c} position={[WX, 2.4, WZ - 1.2]} material={M().dark} raycast={noRay}><cylinderGeometry args={[0.02, 0.02, 1, 8]} /></mesh>
    <Sign text="РЕВУН" sub="стадо домой, все прочие прочь" pos={[RX, floorAt(RX, RZ - 0.8) + 1.05, RZ - 0.67]} w={1} /></group>;
}

// ——— ящики Ордена ———
const caseOf = (i: number) => (b: Build) => {
  b.box('green', 0, 0.2, 0, 0.86, 0.36, 0.5).box('green', 0, 0.4, 0, 0.9, 0.06, 0.54); for (const s of [-1, 1]) { b.box('steel', s * 0.3, 0.21, 0, 0.05, 0.4, 0.545).torus('dark', s * 0.45, 0.24, 0, 0.09, 0.014, [0, H, 0], Math.PI).box('gold', s * 0.17, 0.33, 0.27, 0.07, 0.08, 0.02); }
  b.box(i === 0 ? 'yellow' : i === 1 ? 'red' : 'cream', 0, 0.2, 0.254, 0.3, 0.16, 0.012); if (i === 0) for (const s of [-1, 0, 1]) b.torus('copper', s * 0.2, 0.46, 0, 0.1, 0.022, [0, H, 0]); if (i === 1) b.cyl('steelRound', 0, 0.5, 0, 0.09, 0.8, [0, 0, H], 0.09, 20); if (i === 2) for (const s of [-1, 0, 1]) b.cyl('lampG', s * 0.24, 0.47, 0, 0.055, 0.12, undefined, 0.055, 16);
};
const CASES = [0, 1, 2].map(caseOf);
function Loose({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null!), yaw = useRef(H);
  useFrame((_, dt) => { const p = haulPose(CASE3[i]); g.current.visible = !!p; if (!p) return; yaw.current = lerpAngle(yaw.current, p.yaw, Math.min(1, dt * 14)); g.current.position.set(p.x, p.y, p.z); g.current.rotation.y = yaw.current; });
  return <group ref={g} name={`h3:${CASE3[i]}`} userData={{ passable: true }}><Static make={CASES[i]} /></group>;
}
const Cases = () => <>{CASE3.map((k, i) => <Loose key={k} i={i} />)}</>;

/** Мел третьего дела (доска Марты, Heists.tsx) */
export const siloChalk = (g: CanvasRenderingContext2D) => {
  g.fillStyle = PAL.chalkboard; g.fillRect(0, 0, 1024, 600); g.strokeStyle = g.fillStyle = PAL.cream; g.lineCap = 'round'; const F = (s: number) => { g.font = `700 ${s}px Oswald, Bahnschrift, sans-serif`; };
  F(54); g.fillText('ШАХТА № 9', 40, 74); F(26); g.fillText('три ящика, одна броня без хозяина', 42, 112); g.lineWidth = 6; g.beginPath(); g.moveTo(400, 190); g.lineTo(980, 190); g.stroke(); g.strokeRect(440, 130, 60, 60); g.strokeRect(440, 330, 90, 90); g.beginPath(); g.moveTo(455, 190); g.lineTo(455, 330); g.moveTo(485, 190); g.lineTo(485, 330); g.stroke();
  g.beginPath(); g.moveTo(530, 355); g.lineTo(710, 355); g.moveTo(530, 395); g.lineTo(710, 395); g.stroke(); g.strokeRect(710, 260, 230, 170); g.beginPath(); g.moveTo(800, 190); g.lineTo(800, 260); g.moveTo(850, 190); g.lineTo(850, 260); g.stroke();
  F(26); g.fillText('лифт', 520, 170); g.fillText('люк', 805, 175); g.fillText('ящики', 785, 355); g.fillText('север →', 860, 120); g.strokeStyle = g.fillStyle = PAL.coral; g.lineWidth = 4; for (const x of [575, 620, 665]) { g.beginPath(); g.moveTo(x, 358); g.lineTo(x, 392); g.stroke(); } g.fillText('сетки', 590, 435);
  g.fillStyle = PAL.cream; F(32); ['1  Громко: ревун, лифт', '2  Тихо: жетон, щит', '3  Хитро: люк, лебёдка'].forEach((t, i) => g.fillText(t, 40, 230 + i * 50)); F(28); g.fillText('Две вещи из трёх!', 40, 480); g.fillText('Броню не продавать. Выйти в ней.', 40, 530);
};

/** Всё, что третье ограбление ставит на поверхности (Heists.tsx) */
export function SiloTop() {
  const [k, setK] = useState(''), next = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.3; const v = ['h3_lid', 'h3_horn', 'h3_go', 'h3_done', 'h3_plan_loud'].map(f => +flagOn(f)).join('') + (net.legends.flags.h3_in ?? 0); if (v !== k) setK(v); });
  const [dx, dz] = MARTA.drop, dy = floorAt(dx, dz) + 0.17, n = flagOn('h3_done') ? 0 : Number(net.legends.flags.h3_in ?? 0);
  return <group name="h3"><Booth /><Hatch off={flagOn('h3_lid')} /><Prep /><Cases />{Array.from({ length: n }, (_, i) => <group key={i} position={[dx - 0.42 + (i % 2) * 0.92, dy + (i > 1 ? 0.62 : 0), dz + (i > 1 ? 0 : 0.1)]} rotation-y={0.1 + i * 0.2}><Static make={CASES[i]} /></group>)}</group>;
}

// ——— внизу ———
const wall = (b: Build, w: { x: number; z: number; w: number; d: number }, h: number) => b.box('slab', w.x, h / 2, w.z, w.w, h, w.d);
const B0 = 11, UNDER = H3_BOXES.slice(B0), HALL = UNDER.slice(0, 5), CORR = UNDER.slice(9, 11), STORE = UNDER.slice(11, 16);
const halls = (b: Build) => {
  for (const w of HALL) wall(b, w, Q.hh); for (const w of CORR) wall(b, w, Q.ch);
  b.box('floorTech', 4809, -0.05, 0, 10, 0.1, 10).box('concrete', 4809, Q.hh + 0.1, 0, 10.4, 0.2, 10.4).box('slab', Q.hall, 3.7, 0, 0.5, 1, 3.3); b.box('floorTech', 4826, -0.05, 0, 24, 0.1, 4).box('concrete', 4826, Q.ch + 0.1, 0, 24.4, 0.2, 4.4);
  // холл: панель, полоса, лифтовая клеть, щит, скамья
  for (const s of [-1, 1]) { b.box('navy', 4809, 0.6, s * 4.73, 9.4, 1.2, 0.04).box('yellow', 4809, 1.24, s * 4.725, 9.4, 0.06, 0.05); b.pipe('pipe', 4804.4, s * 4.55, 4813.6, s * 4.55, 3.7, 0.08); }
  for (const s of [-1, 1]) { b.box('steel', 4805.8, 1.4, s * 1.75, 3.2, 2.8, 0.08); for (let i = 0; i < 5; i++) b.box('dark', 4804.5 + i * 0.7, 1.4, s * 1.69, 0.07, 2.8, 0.05); b.box('steel', 4807.3, 1.4, s * 1.75, 0.18, 2.8, 0.18); } b.box('hazard', 4807.35, 2.72, 0, 0.12, 0.22, 3.4).box('steel', 4805.8, 2.82, 0, 3.2, 0.08, 3.5).torus('yellow', Q.cab[0], 0.02, 0, 1.4, 0.035, [H, 0, 0]).box('cold', 4805.8, 2.77, 0, 1.2, 0.04, 0.2);
  panel(b, 4811, -4.62, 0); b.box('wood', 4809, 0.47, 4.4, 2.4, 0.07, 0.6); for (const s of [-1, 1]) b.box('steel', 4809 + s * 1, 0.22, 4.4, 0.08, 0.44, 0.5);
  for (const x of [4808.8, 4812.4]) b.box('cold', x, Q.hh - 0.04, 0, 0.2, 0.05, 2.4).box('steel', x, Q.hh - 0.01, 0, 0.34, 0.03, 2.6);
  // коридор: рёбра, трубы, рамы сеток
  for (let x = 4816.3; x < 4837; x += 3.35) { for (const s of [-1, 1]) b.box('rib', x, 1.6, s * 1.68, 0.22, 3.2, 0.14); b.box('rib', x, 3.12, 0, 0.22, 0.14, 3.4); } for (const s of [-1, 1]) { b.pipe(s > 0 ? 'pipe' : 'copper', 4814.4, s * 1.6, 4837.6, s * 1.6, 2.8, 0.06); b.box('hazard', 4826, 0.01, s * 1.55, 23.4, 0.015, 0.16); }
  for (const x of GRIDS9) { for (const s of [-1, 1]) { b.box('dark', x, 1.5, s * 1.64, 0.3, 3, 0.16); for (let i = 0; i < 9; i++) b.cyl('steelRound', x, 0.25 + i * 0.3, s * 1.54, 0.045, 0.06, [H, 0, 0]); } b.box('dark', x, 3.05, 0, 0.3, 0.14, 3.3).box('hazard', x, 0.012, 0, 0.5, 0.02, 3.2); }
  for (const x of [4822.4, 4829.4, 4836]) b.box('cold', x, Q.ch - 0.04, 0, 1.4, 0.05, 0.16);
};
const panel = (b: Build, x: number, z: number, r: number) => { if (r) b.box('steel', x, 1.35, z, 0.36, 1.3, 1.1).box('dark', x + 0.19, 1.6, z, 0.02, 0.5, 0.8).box('hazard', x + 0.19, 0.95, z, 0.02, 0.1, 1).pipe('pipe', x, z, x, z + 0.01, 2.6, 0.05); else b.box('steel', x, 1.35, z, 1.1, 1.3, 0.3).box('dark', x, 1.6, z + 0.16, 0.8, 0.5, 0.02).box('hazard', x, 0.95, z + 0.16, 1, 0.1, 0.02); };
const store = (b: Build) => {
  for (const w of STORE) wall(b, w, Q.sh); b.box('slab', Q.store, 6.1, 0, 0.5, 5.8, 3.3); b.box('slab', 4852, -0.05, 0, 28, 0.1, 26).box('concrete', 4852, Q.sh + 0.15, 0, 28.4, 0.3, 26.4);
  // шахта в полу и потолке: стальной круг под люком, рельсы таль, красный круг «под трос»
  b.cyl('steelRound', 4852, 0.012, 0, 4.4, 0.03, undefined, 4.4, 56).torus('yellow', 4852, 0.035, 0, 1.42, 0.04, [H, 0, 0]).torus('dark', 4852, 0.03, 0, 4.4, 0.06, [H, 0, 0]); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; b.box('hazard', 4852 + Math.cos(a) * 4.05, 0.032, Math.sin(a) * 4.05, 0.2, 0.012, 0.7, [0, -a, 0]); }
  b.cyl('dark', 4852, Q.sh - 0.05, 0, 2.5, 0.12, undefined, 2.5, 48).torus('steelRound', 4852, Q.sh - 0.12, 0, 2.5, 0.16, [H, 0, 0]);
  for (const s of [-1, 1]) { b.box('rib', 4852, 7.6, s * 5.2, 27.4, 0.34, 0.22); for (const x of [4841.6, 4846, 4858, 4862.4]) b.box('rib', x, 7.95, s * 9, 0.2, 0.3, 7.6); }
  // стены: панель, полосы, рёбра тюбинга
  for (const s of [-1, 1]) { b.box('navy', 4852, 0.8, s * 12.73, 27.4, 1.6, 0.04).box('yellow', 4852, 1.64, s * 12.725, 27.4, 0.08, 0.05); for (let i = 0; i < 7; i++) b.box('rib', 4840 + i * 4, 4.5, s * 12.68, 0.4, 9, 0.16); b.pipe('pipe', 4838.6, s * 12.45, 4865.4, s * 12.45, 5.4, 0.12); }
  b.box('navy', 4865.73, 0.8, 0, 0.04, 1.6, 25.4).box('yellow', 4865.725, 1.64, 0, 0.05, 0.08, 25.4); for (const s of [-1, 1]) b.box('navy', 4838.27, 0.8, s * 7.3, 0.04, 1.6, 10.9);
  for (const [x, z] of SILO_PILLARS) { b.box('slab', x, Q.sh / 2, z, 1, Q.sh, 1).box('hazard', x, 0.45, z, 1.03, 0.5, 1.03).box('steel', x, 0.08, z, 1.3, 0.16, 1.3); }
  panel(b, 4838.45, 4, 1);
  // прилавок кладовщицы: стальной лист, лампа, папки, весы
  b.box('steel', 4841.9, 0.46, -8, 0.8, 0.92, 2.1).box('wood', 4841.9, 0.93, -8, 0.94, 0.05, 2.24); for (let i = 0; i < 5; i++) b.box(i % 2 ? 'homeLime' : 'cream', 4841.85, 0.975 + i * 0.03, -8.7, 0.24, 0.028, 0.34, [0, i * 0.12, 0]); b.box('steel', 4841.9, 1, -7.4, 0.36, 0.08, 0.36).cyl('steelRound', 4841.9, 1.06, -7.4, 0.17, 0.03, undefined, 0.17, 20);
  // подставка брони
  const [sx, sz] = Q.suit; b.cyl('steelRound', sx, 0.03, sz + 0.05, 0.85, 0.05, undefined, 0.85, 36).torus('cold', sx, 0.06, sz + 0.05, 0.84, 0.015, [H, 0, 0]);
  // светильники-тарелки
  for (const [x, z] of [[4845, 0], [4852, -8], [4852, 8], [4860, 0]]) b.cyl('steelRound', x, 7, z, 0.42, 0.22, undefined, 0.12, 24).cyl('cold', x, 6.89, z, 0.36, 0.03, undefined, 0.36, 24).cyl('dark', x, 8, z, 0.02, 1.9);
  // поддоны под ящиками
  for (const z of [-9, 0, 9]) { for (const t of [-0.35, 0.35]) b.box('wood', 4863.4, 0.05, z + t, 1.1, 0.1, 0.12); for (let i = 0; i < 4; i++) b.box('wood', 4862.98 + i * 0.28, 0.12, z, 0.22, 0.03, 0.95); b.box('yellow', 4862.3, 0.014, z, 0.08, 0.01, 1.8); }
};
const CRATES: P[] = SILO_CRATES.map(([x, z, w], i) => [x, z, (w > 1.3 ? 0 : H) + (i % 2 ? 0.03 : -0.02), 1.15]), RACKS: P[] = SILO_RACKS.flatMap(([x, z, w, d]) => w > d ? [-2, 0, 2].map((o): P => [x + o, z, z < 0 ? 0 : Math.PI, 1.1]) : [-1, 1].map((o): P => [x, z + o, -H, 1.1]));
const storeLeaf = (b: Build) => { b.box('steel', Q.store, 1.5, 0, 0.26, 3, 3.2); for (const s of [-1, 1]) { b.box('hazard', Q.store + s * 0.14, 0.25, 0, 0.02, 0.4, 3.1); for (const y of [1, 1.7, 2.4]) b.box('dark', Q.store + s * 0.145, y, 0, 0.03, 0.08, 3); b.cyl('steelRound', Q.store + s * 0.17, 1.7, 0, 0.42, 0.08, [0, 0, H], 0.42, 28); } };
const cable = (b: Build) => { b.cyl('dark', 4852, 5, 0, 0.022, 7.6).box('orange', 4852, 1.35, 0, 0.3, 0.42, 0.2).torus('steelRound', 4852, 1.02, 0, 0.13, 0.03, [0, 0, 0], 4.6); b.cyl('dark', Q.rope[0], 4.6, Q.rope[1], 0.03, 8.4); for (let i = 0; i < 6; i++) b.sphere('dark', Q.rope[0], 0.7 + i * 0.6, Q.rope[1], 0.055); };

/** Сетка: горит — красные лучи, за полсекунды до включения тускло мигают рамки */
function Grid({ i }: { i: number }) {
  const g = useRef<THREE.Group>(null!), m = useMemo(() => basicMat({ color: PAL.neonRed, transparent: true, opacity: 0.85 }), []), eye = useRef<THREE.Mesh>(null!), e = useMemo(() => basicMat({ color: PAL.neonRed }), []);
  useEffect(() => () => { m.dispose(); e.dispose(); }, [m, e]);
  useFrame(() => { const t = net.viewTime() / 1000, off = flagOn('h3_dark') || flagOn('h3_done'), on = !off && gridOn(i, t), soon = !off && !on && gridOn(i, t + 0.55); g.current.visible = on; m.opacity = 0.78 + Math.sin(t * 40) * 0.08; e.color.set(off ? PAL.radGreen : on ? PAL.neonRed : soon && Math.sin(t * 34) > 0 ? PAL.neonRed : PAL.mustard); });
  return <group><group ref={g} userData={{ passable: true }}>{Array.from({ length: 9 }, (_, k) => <mesh key={k} position={[GRIDS9[i], 0.25 + k * 0.3, 0]} rotation-x={H} material={m} raycast={noRay}><cylinderGeometry args={[0.012, 0.012, 3.1, 6]} /></mesh>)}</group><mesh ref={eye} position={[GRIDS9[i] - 0.16, 2.92, 0]} material={e} raycast={noRay}><boxGeometry args={[0.03, 0.09, 0.5]} /></mesh></group>;
}
function StoreDoor() {
  const g = useRef<THREE.Group>(null!), k = useRef(flagOn('h3_store') ? 1 : 0), rope = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { setH3(net.quest.flags); k.current += Math.max(-dt * 0.7, Math.min(dt * 0.7, (flagOn('h3_store') || flagOn('h3_done') ? 1 : 0) - k.current)); g.current.position.y = k.current * 2.96; rope.current.visible = flagOn('h3_lid'); });
  return <><group ref={g} userData={{ passable: true }}><Static make={storeLeaf} /></group><group ref={rope} userData={{ passable: true }}><Static make={cable} /></group></>;
}
/** Стены и потолки для камеры и выстрелов: вид собран одной сеткой */
const cols = () => { const mat = basicMat({ visible: false }); return [...UNDER.map(b => [b.x, b.h / 2, b.z, b.w, b.h, b.d]), [4809, Q.hh + 0.1, 0, 10, 0.2, 10], [4826, Q.ch + 0.1, 0, 24, 0.2, 4], [4852, Q.sh + 0.1, 0, 28, 0.2, 26], [4835, -0.1, 0, 62, 0.2, 26]].map(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; }); };
const CLERK = NPCS.find(n => n.id === 'h3_clerk')!;
export function Silo17() {
  const c = useMemo(cols, []);
  return <group name="h3:silo"><Static make={halls} top={Q.hh} /><Static make={store} top={Q.sh} />{c.map((m, i) => <primitive key={i} object={m} />)}<StoreDoor />{GRIDS9.map((_, i) => <Grid key={i} i={i} />)}<Cases /><PowerSuits /><Person n={CLERK} />
    <Inst name="wooden_military_crate" list={CRATES} /><Inst name="steel_frame_shelves_03" list={RACKS} />
    <VaultSign text="ШАХТА № 9" pos={[4808.6, 3.3, -4.7]} w={2.6} h={0.5} {...SIGN} /><VaultSign text="СЕТКА ОБЖИГАЕТ. ДАЖЕ РЫЦАРЕЙ" pos={[4813.72, 3.5, 0]} rot={-H} w={3} h={0.36} {...SIGN} /><VaultSign text="СКЛАД. ВЫНОС ТОЛЬКО ПО БУМАГЕ" pos={[4838.28, 3.7, 0]} rot={H} w={4} h={0.45} {...SIGN} /><VaultSign text="ВЫДАЧА" pos={[4838.28, 2.6, -8]} rot={H} w={1.8} h={0.4} {...SIGN} />
    <VaultSign text="НЕ ВКЛЮЧАТЬ" pos={[4865.7, 3.1, 0]} rot={-H} w={3.2} h={0.6} {...SIGN} /></group>;
}

// ——— броневик в погоне ———
const apc = (b: Build) => makeApc(b, 0, 0, Math.PI);
const BURN: [number, number, number, number, number][] = [[0, 1.6, 0.8, 0.9, 1]];
export function OrderApc({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), spin = useRef(0), roll = useRoll(id, g, spin), [hp, setHp] = useState(1), [dead, setDead] = useState(false);
  useFrame((_, dt) => { const v = roll(dt); if (!v) return; if (Math.abs(v.hp - hp) > 0.004) setHp(v.hp); if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead); });
  return <group ref={g} name="orderapc"><Static make={apc} />{dead && <Fire at={BURN} level={() => 1} />}
    {!dead && hp < 0.999 && <Html position={[0, 3.4, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className="ehp"><b>{ENEMIES.order_apc.name}</b><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>}</group>;
}
