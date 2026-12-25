// Ограбление «Первый Атомный»: вид. Банк у башни «Купол-Строй» (фасад, зал, коридор, хранилище, двери), подстанция, ремонт трубы, ящики золота, картина.
// Места, столкновения и ход — packages/shared/src/legends/h2.ts; apps/server/src/legends/H2.ts
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BANK, GOLD2, H2_AT, H2_BOXES, MARTA, floorAt, setH2 } from '@db/shared';
import { flagOn, lerpAngle, net } from './net';
import { loadGLTF } from './char/character';
import { Inst, Sign, type P } from './Surface';
import { M, Static, type Build } from './Vault';
import { pic } from './Vault163';
import { PAL } from './style/palette';
import { haulPose } from './haulView';
import { SafeBox } from './Heists';

const H = Math.PI / 2, K = BANK, noRay = () => {}, CZ = K.z, FX = K.x1 + 0.2;
const fl = (k: string) => flagOn(k);

// ——— здание ———
/** Стены: снаружи облезлая штукатурка на каменном цоколе; коробки те же, что у столкновений */
const shell = (b: Build) => {
  b.dusty = true;
  for (const w of H2_BOXES.slice(0, 5)) b.box('lime', w.x, K.h / 2, w.z, w.w, K.h, w.d);
  b.box('lime', K.x1, 3.5, CZ, 0.4, 1.4, 2); b.box('lime', 911.7, 3.65, K.z0, 3.4, 1.1, 0.4);                                    // над дверью и воротами
  const cx = (K.x0 + K.x1) / 2, w = K.x1 - K.x0, d = K.z1 - K.z0;
  // цоколь с фаской, карниз и парапет
  for (const s of [-1, 1]) { const z = s < 0 ? K.z0 : K.z1; if (s > 0) b.box('concrete', cx, 0.35, z + 0.26, w + 0.9, 0.9, 0.14); else { b.box('concrete', 906.9, 0.35, z - 0.26, 6.2, 0.9, 0.14); b.box('concrete', 919.8, 0.35, z - 0.26, 12.8, 0.9, 0.14); } b.box('concrete', cx, 4.12, z + s * 0.36, w + 1.3, 0.24, 0.36); b.box('lime', cx, 4.72, z + s * 0.08, w + 0.7, 0.75, 0.24); b.box('concrete', cx, 5.13, z + s * 0.08, w + 0.9, 0.1, 0.38); }
  b.box('concrete', K.x0 - 0.26, 0.35, CZ, 0.14, 0.9, d + 0.6); for (const z of [324.9, 335.1]) b.box('concrete', FX + 0.06, 0.35, z, 0.14, 0.9, 7.9);
  for (const s of [-1, 1]) { const x = s < 0 ? K.x0 : K.x1; b.box('concrete', x + s * 0.36, 4.12, CZ, 0.36, 0.24, d + 1.2); b.box('lime', x + s * 0.08, 4.72, CZ, 0.24, 0.75, d + 0.1); b.box('concrete', x + s * 0.08, 5.13, CZ, 0.38, 0.1, d + 0.5); }
  b.box('concrete', cx, 4.3, CZ, w + 0.4, 0.2, d + 0.4);
  // угловые накладки, пилястры и заколоченные окна фасада
  for (const x of [K.x0 - 0.24, K.x1 + 0.24]) for (const z of [K.z0 - 0.24, K.z1 + 0.24]) b.box('concrete', x, 2.4, z, 0.5, 3.3, 0.5);
  for (const z of [323.2, 326.1, 333.9, 336.8]) window_(b, FX, z, 1);
  for (const x of [907.5, 912.5, 917.5, 922.5]) windowZ(b, x, K.z1 + 0.2);
  // портик: две колонны на базах, плита, ступень
  for (const z of [326, 334]) { b.box('concrete', 928.6, 0.2, z, 0.86, 0.5, 0.86); b.cyl('lime', 928.6, 1.95, z, 0.27, 3, undefined, 0.23, 20); b.box('concrete', 928.6, 3.5, z, 0.74, 0.2, 0.74); }
  b.box('concrete', 927.7, 3.75, CZ, 3.2, 0.32, 9.6); b.box('lime', 929.2, 4.02, CZ, 0.2, 0.3, 9.4); b.box('concrete', 927.8, 0.03, CZ, 3.2, 0.06, 9.4);
  // щит справа от двери
  b.box('steel', FX + 0.16, 1.35, H2_AT.shield[1], 0.24, 1, 0.7).box('hazard', FX + 0.29, 1.72, H2_AT.shield[1], 0.02, 0.12, 0.6).pipe('steelRound', FX + 0.12, H2_AT.shield[1], FX + 0.121, H2_AT.shield[1] + 1.4, 2.05, 0.035);
  // надписи «инкассация» над северными воротами: рельсы и козырёк
  for (const x of [909.9, 913.5]) b.box('steel', x, 1.6, K.z0 - 0.24, 0.12, 3.2, 0.1); b.box('roofB', 911.7, 3.35, K.z0 - 0.75, 4.2, 0.06, 1.3, [0.16, 0, 0]);
  b.stain(911.7, 0.012, 317.6, 1.1);
  // люк коллектора за юго-западным углом
  const [mx, mz] = H2_AT.manhole; b.cyl('concrete', mx, 0.03, mz, 0.72, 0.1, undefined, 0.66, 24); b.torus('steelRound', mx, 0.09, mz, 0.5, 0.035, [H, 0, 0]);
};
/** Окно в восточной стене: наличник, решётка, доски крест-накрест */
const window_ = (b: Build, x: number, z: number, s: number) => {
  b.box('black', x + s * 0.02, 2.3, z, 0.06, 1.9, 1.3); b.box('glass', x + s * 0.055, 2.3, z, 0.02, 1.8, 1.2); for (const t of [-0.72, 0.72]) b.box('concrete', x + s * 0.06, 2.3, z + t, 0.16, 2.1, 0.16); b.box('concrete', x + s * 0.08, 1.27, z, 0.24, 0.12, 1.75).box('concrete', x + s * 0.07, 3.36, z, 0.2, 0.16, 1.7);
  for (const t of [-0.4, 0, 0.4]) b.cyl('dark', x + s * 0.09, 2.3, z + t, 0.016, 1.9); b.box('wood', x + s * 0.14, 2.15, z, 0.03, 0.2, 1.55, [0.35 * (z % 2 > 1 ? 1 : -1), 0, 0]); if (z < CZ) b.box('wood', x + s * 0.17, 2.6, z, 0.03, 0.2, 1.5, [-0.2, 0, 0]);
};
const windowZ = (b: Build, x: number, z: number) => {
  b.box('black', x, 2.3, z + 0.02, 1.3, 1.9, 0.06); b.box('glass', x, 2.3, z + 0.055, 1.2, 1.8, 0.02); for (const t of [-0.72, 0.72]) b.box('concrete', x + t, 2.3, z + 0.06, 0.16, 2.1, 0.16); b.box('concrete', x, 1.27, z + 0.08, 1.75, 0.12, 0.24).box('concrete', x, 3.36, z + 0.07, 1.7, 0.16, 0.2);
  for (const t of [-0.4, 0, 0.4]) b.cyl('dark', x + t, 2.3, z + 0.09, 0.016, 1.9);
};
/** Нутро: зал с кассой, коридор охраны, хранилище с ячейками, колодец коллектора */
const inside = (b: Build) => {
  const top = 4.18, hx = (K.part + K.x1) / 2; for (const w of H2_BOXES.slice(5, 11)) b.box(w.w > w.d ? 'concrete' : 'homeLime', w.x, top / 2, w.z, w.w, top, w.d);
  b.box('homeLime', K.part, 3.3, 323.7, 0.4, 1.8, 1.4).box('concrete', K.vault, 3.5, 332.2, 0.8, 1.4, 2.4).box('concrete', 906.7, 3.2, K.cell, 1.4, 2, 0.4);
  // полы
  b.box('checker', hx, -0.03, CZ, K.x1 - K.part - 0.4, 0.09, 17.6); b.box('lino', 912.4, -0.03, CZ, 5.2, 0.09, 17.6); b.box('floorTech', 906.6, -0.03, 332.9, 4.9, 0.09, 12.2); b.box('concrete', 906.6, -0.03, 323.8, 4.9, 0.09, 5.2);
  for (const [x, w] of [[hx, 10.6], [912.4, 5.2], [906.6, 4.9]]) b.box(x === hx ? 'homeLime' : 'concrete', x, 4.16, CZ, w, 0.06, 17.6);
  // зал: панель понизу, золотая тяга, карниз
  const x0 = K.part + 0.2, x1 = K.x1 - 0.2, z0 = K.z0 + 0.2, z1 = K.z1 - 0.2;
  for (const [z, s] of [[z0, 1], [z1, -1]]) { b.box('emerald', hx, 0.65, z + s * 0.02, x1 - x0, 1.26, 0.04).box('homeLime', hx, 2.7, z + s * 0.01, x1 - x0, 2.84, 0.02).box('gold', hx, 1.3, z + s * 0.035, x1 - x0, 0.05, 0.07).box('gold', hx, 3.9, z + s * 0.05, x1 - x0, 0.09, 0.1); }
  for (const [a, c] of [[z0, 329], [331, z1]]) { const z = (a + c) / 2, d = c - a; b.box('emerald', x1 - 0.02, 0.65, z, 0.04, 1.26, d).box('homeLime', x1 - 0.01, 2.7, z, 0.02, 2.84, d).box('gold', x1 - 0.035, 1.3, z, 0.07, 0.05, d).box('gold', x1 - 0.05, 3.9, z, 0.1, 0.09, d); }
  // касса: прилавок, стойки, стёкла окошек, латунные решётки
  const cz = 331.4; b.box('wood', 916, 0.52, cz, 0.62, 1.04, 8.5).box('marble', 916, 1.07, cz, 0.78, 0.07, 8.66).box('gold', 916.33, 0.12, cz, 0.05, 0.12, 8.5);
  for (let i = 0; i <= 4; i++) { const z = cz - 4.2 + i * 2.1; b.box('wood', 916.05, 1.95, z, 0.12, 1.7, 0.12); if (i < 4) { b.box('glass', 916.05, 2.05, z + 1.05, 0.03, 1.2, 1.95); for (let k = 0; k < 5; k++) b.cyl('gold', 916.1, 1.28, z + 0.65 + k * 0.2, 0.012, 0.34); b.box('gold', 916.1, 1.46, z + 1.05, 0.04, 0.03, 0.95); } }
  b.box('wood', 916.05, 2.84, cz, 0.2, 0.12, 8.6); b.box('emerald', 916.1, 3.08, cz, 0.08, 0.36, 8.5);
  // скамьи посетителей и стойка бланков
  for (const z of [324, 336]) { b.box('wood', 923.4, 0.45, z, 2.2, 0.07, 0.6); for (const s of [-0.95, 0.95]) b.box('steelRound', 923.4 + s, 0.21, z, 0.07, 0.42, 0.5); b.box('wood', 923.4, 0.78, z + (z < CZ ? -0.32 : 0.32), 2.2, 0.36, 0.06); }
  b.box('wood', 921, 0.96, 337.9, 1.6, 0.07, 0.75); for (const s of [-0.7, 0.7]) b.box('wood', 921 + s, 0.46, 337.9, 0.08, 0.93, 0.65); for (let i = 0; i < 4; i++) b.box('homeLime', 920.5 + i * 0.3, 1.005, 337.85 + (i % 2) * 0.08, 0.2, 0.015, 0.28, [0, 0.2 - i * 0.13, 0]);
  // линия ожидания
  b.box('yellow', 918.6, 0.022, 330.5, 0.09, 0.012, 9);
  // коридор: трубы, пульт замка, маховик, стрелка к воротам
  b.pipe('pipe', 914.6, 321.4, 914.6, 338.6, 3.7, 0.06).pipe('copper', 914.62, 321.4, 914.62, 338.6, 3.5, 0.035);
  b.box('steel', 910, 1.25, 330.2, 0.36, 1.1, 0.8).box('dark', 910.2, 1.45, 330.2, 0.05, 0.45, 0.6).box('hazard', 910.19, 0.92, 330.2, 0.03, 0.1, 0.78); b.box('steel', 909.95, 1.25, 334.4, 0.3, 0.7, 0.7);
  b.box('hazard', 912.4, 0.02, 322, 4.6, 0.012, 0.25); b.box('steel', 914.62, 1.3, 321.9, 0.24, 0.6, 0.4);
  // круглый проём хранилища: стальная обойма с болтами
  for (const x of [K.vault - 0.42, K.vault + 0.42]) { b.box('steel', x, 1.45, 330.86, 0.12, 2.9, 0.34).box('steel', x, 1.45, 333.54, 0.12, 2.9, 0.34).box('steel', x, 2.92, 332.2, 0.12, 0.3, 3.02); for (let i = 0; i < 6; i++) for (const z of [330.86, 333.54]) b.sphere('steelRound', x + Math.sign(x - K.vault) * 0.07, 0.3 + i * 0.5, z, 0.045); }
  // ячейки вдоль западной стены, стеллажи
  for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const z = 327.3 + i * 0.85, y = 0.55 + j * 0.46; if (z > 334.8) continue; b.box('steel', K.x0 + 0.26, y, z, 0.12, 0.42, 0.8).box('dark', K.x0 + 0.325, y, z, 0.012, 0.34, 0.7).sphere('gold', K.x0 + 0.34, y, z + 0.24, 0.028); }
  b.box('steel', K.x0 + 0.24, 3.75, 331, 0.1, 0.16, 7.6);
  // колодец: скобы, решётка стока, мокрое пятно
  const [ix, iz] = H2_AT.inside; for (let i = 0; i < 8; i++) b.torus('rust', ix - 1.16, 0.4 + i * 0.42, iz, 0.17, 0.02, [0, H, 0], Math.PI); b.cyl('grate', ix, 0.03, iz, 0.55, 0.04, undefined, 0.55, 24); b.pipe('rust', 904.5, 321.6, 908.9, 321.6, 0.5, 0.16).pipe('pipe', 904.5, 321.55, 908.9, 321.55, 2.9, 0.09); b.stain(907.6, 0.03, 324.4, 0.8);
};
const DESK: P[] = [[913.9, 328, H, 1]], PLANT: P[] = [[925.2, 322.2, 0.4, 1.4], [925.2, 337.8, 2, 1.4]], CAB: P[] = [[910.3, 337.9, H]], SHELF: P[] = [[904.62, 337.6, H]], LOCKER: P[] = [[907.6, 338.4, Math.PI, 0.95]], CHAIR: P[] = [[912.9, 327.7, H]], PHONE: P[] = [[913.9, 327.4, -H, 1, 0.79]];

// ——— двери ———
/** Створка на петле: at — петля, open — угол, на который распахивается */
function Leaf({ at, flag, angle, speed = 3, children }: { at: [number, number]; flag: string; angle: number; speed?: number; children: ReactNode }) {
  const g = useRef<THREE.Group>(null!), on = () => fl(flag) || fl('h2_done'); const a = useRef(on() ? angle : 0);
  useFrame((_, dt) => { const w = on() ? angle : 0; a.current += Math.max(-speed * dt, Math.min(speed * dt, w - a.current)); g.current.rotation.y = a.current; });
  return <group ref={g} position={[at[0], 0, at[1]]} userData={{ passable: true }}>{children}</group>;
}
const frontLeaf = (s: number) => (b: Build) => { b.dusty = true; b.box('wood', 0, 1.3, s * 0.49, 0.09, 2.6, 0.96).box('glass', 0.05, 1.75, s * 0.5, 0.02, 1, 0.6).box('black', 0.045, 1.75, s * 0.5, 0.012, 1.05, 0.66).box('gold', 0.06, 0.25, s * 0.49, 0.02, 0.36, 0.86).cyl('gold', 0.12, 1.15, s * 0.85, 0.022, 0.5); };
const LEFT = frontLeaf(1), RIGHT = frontLeaf(-1);
const staffLeaf = (b: Build) => { b.box('doorLeaf', 0, 1.2, 0.69, 0.08, 2.4, 1.36).box('yellow', 0.045, 1.9, 0.69, 0.012, 0.16, 0.9).box('steel', 0.05, 1.05, 1.22, 0.05, 0.22, 0.1).box('steel', -0.05, 1.05, 1.22, 0.05, 0.22, 0.1); };
/** Дверь хранилища: стальной диск 2,5 м с засовами и штурвалом с обеих сторон; петля — у z = 333,4 */
const vaultLeaf = (b: Build) => {
  const c = -1.2, y = 1.42; b.cyl('steelRound', 0, y, c, 1.24, 0.34, [0, 0, H], 1.24, 40).cyl('steelRound', 0.24, y, c, 1.06, 0.16, [0, 0, H], 1.06, 40).cyl('steelRound', -0.24, y, c, 1.06, 0.16, [0, 0, H], 1.06, 40).torus('gold', 0.325, y, c, 0.92, 0.03, [0, H, 0]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; b.sphere('steelRound', 0.33, y + Math.sin(a) * 0.98, c + Math.cos(a) * 0.98, 0.045); if (i % 2) b.cyl('gold', 0.36, y + Math.sin(a) * 0.64, c + Math.cos(a) * 0.64, 0.05, 0.42, [a, 0, 0]); }
  b.box('steel', 0.1, y, -0.14, 0.3, 1.1, 0.24);
};
const wheel = (b: Build) => { b.torus('steelRound', 0, 0, 0, 0.36, 0.03, [0, H, 0]).cyl('steelRound', 0, 0, 0, 0.09, 0.14, [0, 0, H]); for (let i = 0; i < 3; i++) b.cyl('steelRound', 0, 0, 0, 0.02, 0.7, [i * Math.PI / 3, 0, 0]); };
function Doors() {
  const w1 = useRef<THREE.Group>(null!), w2 = useRef<THREE.Group>(null!), w3 = useRef<THREE.Group>(null!), gate = useRef<THREE.Group>(null!), lamp = useRef<THREE.Mesh>(null!), up = useRef(fl('h2_gate') || fl('h2_done') ? 1 : 0), bars = [useRef<THREE.Group>(null!), useRef<THREE.Group>(null!)];
  useFrame((_, dt) => {
    setH2(net.quest.flags); const spin = fl('h2_spin'), v = spin ? 1.4 : 0; for (const w of [w1, w2, w3]) w.current.rotation.x += v * dt;
    up.current += Math.max(-dt * 0.6, Math.min(dt * 0.6, (fl('h2_gate') || fl('h2_done') ? 1 : 0) - up.current)); gate.current.position.y = up.current * 2.75;
    lamp.current.material = fl('h2_vault') || fl('h2_done') ? M().lampG : spin ? M().amber : M().lampR;
    bars.forEach((b, i) => { b.current.visible = !fl(`h2_cut${i + 1}`) && !fl('h2_done'); });
  });
  return <group name="h2:doors">
    <Leaf at={[K.x1, 329]} flag="h2_front" angle={-1.75}><Static make={LEFT} /></Leaf><Leaf at={[K.x1, 331]} flag="h2_front" angle={1.75}><Static make={RIGHT} /></Leaf>
    <Leaf at={[K.part, 323]} flag="h2_staff" angle={-1.7}><Static make={staffLeaf} /></Leaf>
    <Leaf at={[K.vault + 0.05, 333.4]} flag="h2_vault" angle={-1.95} speed={0.7}><Static make={vaultLeaf} /><group ref={w1} position={[0.44, 1.42, -1.2]}><Static make={wheel} /></group><group ref={w2} position={[-0.42, 1.42, -1.2]}><Static make={wheel} /></group></Leaf>
    <group ref={w3} position={[910.2, 1.25, 334.4]}><Static make={wheel} /></group><mesh ref={lamp} position={[910.23, 1.52, 330.2]} material={M().lampR} raycast={noRay}><boxGeometry args={[0.03, 0.12, 0.34]} /></mesh>
    <group ref={gate} userData={{ passable: true }}><Static make={gateLeaf} /></group>
    {bars.map((r, i) => <group key={i} ref={r} userData={{ passable: true }}><Static make={i ? BAR_R : BAR_L} /></group>)}
  </group>;
}
const gateLeaf = (b: Build) => { b.dusty = true; for (let i = 0; i < 12; i++) b.box('steel', 911.7, 0.14 + i * 0.25, K.z0, 3.3, 0.23, 0.07 + (i % 2) * 0.03); b.box('hazard', 911.7, 0.06, K.z0 - 0.02, 3.3, 0.12, 0.12); };
const bar = (x: number) => (b: Build) => { for (let i = 0; i < 4; i++) b.cyl('rust', x + i * 0.17, 1.1, K.cell, 0.025, 2.2); for (const y of [0.35, 1.1, 1.85]) b.box('rust', x + 0.26, y, K.cell, 0.68, 0.06, 0.05); };
const BAR_L = bar(906.09), BAR_R = bar(906.8);

// ——— подстанция ———
const [CX] = H2_AT.coil, sub = (b: Build) => {
  b.dusty = true; const g = floorAt(CX, 118); b.box('concrete', CX, g + 0.05, 117.6, 3, 0.2, 2.3).box('green', CX, g + 0.95, 117.6, 1.9, 1.6, 1.1); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) b.box('green', CX - 0.84 + i * 0.21, g + 0.9, 117.6 + s * 0.66, 0.05, 1.3, 0.24);
  b.box('hazard', CX, g + 1.55, 118.17, 1.2, 0.14, 0.02); for (const x of [-0.6, 0, 0.6]) { for (let i = 0; i < 4; i++) b.cyl('cream', CX + x, g + 1.83 + i * 0.09, 117.4, 0.1 - (i % 2) * 0.03, 0.09); b.cyl('copper', CX + x, g + 2.28, 117.4, 0.02, 0.24); }
  for (const [x, z] of [H2_AT.sw1, H2_AT.sw2]) { const q = floorAt(x, z - 0.9); b.box('concrete', x, q + 0.04, 121.7, 0.7, 0.14, 0.6).box('steel', x, q + 0.8, 121.7, 0.46, 1.4, 0.34).box('dark', x, q + 1.15, 121.88, 0.3, 0.5, 0.03).box('hazard', x, q + 1.44, 121.885, 0.42, 0.08, 0.02); b.pipe('pipe', x, 121.5, x, 118.4, q + 0.12, 0.04, false).pipe('pipe', x, 118.4, CX, 118.4, q + 0.12, 0.04, false); }
  for (const [x, z] of [[882, 116], [882, 124.6], [897.6, 116], [897.6, 124.6]]) b.box('wood', x, floorAt(x, z) + 0.7, z, 0.12, 1.6, 0.12);
};
function Substation() {
  const l = [useRef<THREE.Group>(null!), useRef<THREE.Group>(null!)], coil = useRef<THREE.Group>(null!), g = floorAt(CX, 118.6);
  useFrame((_, dt) => { l.forEach((r, i) => { const t = fl(`h2_sw${i + 1}d`) ? 1.15 : -1.15; r.current.rotation.x += (t - r.current.rotation.x) * Math.min(1, dt * 7); }); coil.current.visible = !fl('h2_jam'); });
  return <group name="h2:sub"><Static make={sub} />{[H2_AT.sw1, H2_AT.sw2].map(([x, z], i) => <group key={i} ref={l[i]} position={[x, floorAt(x, z - 0.9) + 1.15, 121.9]}><Static make={LEVER} /></group>)}<group ref={coil} position={[CX, g + 0.75, 118.32]}><Static make={COIL} /></group><Sign text="НЕ ТРОГАТЬ" sub="трогать можно вдвоём" pos={[CX, g + 2.55, 117.6]} w={2} /></group>;
}
const LEVER = (b: Build) => { b.cyl('dark', 0, 0, 0.16, 0.025, 0.34, [H, 0, 0]).sphere('red', 0, 0, 0.35, 0.055); };
const COIL = (b: Build) => { for (let i = 0; i < 6; i++) b.torus('copper', 0, -0.2 + i * 0.08, 0, 0.13, 0.03, [H, 0, 0]); b.cyl('cream', 0, 0, 0, 0.09, 0.6).box('steel', 0, 0.33, 0, 0.3, 0.05, 0.2).box('steel', 0, -0.33, 0, 0.3, 0.05, 0.2); };

// ——— ремонт трубопровода ———
const [TX, TZ] = H2_AT.cutter, [PX, PZ] = H2_AT.crewPanel, CART: P[] = [[TX + 1.1, TZ, H, 1]], TANK: P[] = [[TX + 1.5, TZ + 1.1, 0.4, 1]], POWER: P[] = [[PX - 0.8, PZ, H, 1.2, 0.75]];
const site = (b: Build) => {
  b.dusty = true; const g = (x: number, z: number) => floorAt(x, z); b.pipe('rust', 1117, 353.4, 1122.6, 353.4, g(1120, 353.4) + 0.55, 0.42).pipe('rust', 1123.7, 353.4, 1130, 353.4, g(1127, 353.4) + 0.55, 0.42);
  for (const x of [1117.6, 1121.9, 1124.6, 1129.4]) b.box('wood', x, g(x, 353.4) + 0.08, 353.4, 0.3, 0.28, 1.3); b.torus('steelRound', 1122.6, g(1122.6, 353.4) + 0.55, 353.4, 0.46, 0.05, [0, H, 0]).torus('steelRound', 1123.7, g(1123.7, 353.4) + 0.55, 353.4, 0.46, 0.05, [0, H, 0]);
  b.box('concrete', PX - 0.8, g(PX - 0.8, PZ) + 0.02, PZ, 0.7, 0.14, 1.1).box('steel', PX - 0.8, g(PX - 0.8, PZ) + 0.4, PZ, 0.3, 0.75, 0.6);
};
const torch = (b: Build) => { const y = floorAt(TX + 1.1, TZ) + 0.92; b.cyl('steelRound', TX + 1.05, y, TZ, 0.035, 0.6, [H, 0.4, 0]).cyl('copper', TX + 0.92, y, TZ - 0.3, 0.03, 0.14, [H, 0.4, 0], 0.012).box('yellow', TX + 1.15, y - 0.02, TZ + 0.2, 0.12, 0.14, 0.2, [0, 0.4, 0]).torus('black', TX + 1.2, y - 0.03, TZ + 0.3, 0.16, 0.022, [H, 0, 0]); };
function Site({ taken }: { taken: boolean }) { return <group name="h2:site"><Static make={site} />{!taken && <Static make={torch} />}<Inst name="tool_cart" list={CART} /><Inst name="propane_tank" list={TANK} /><Inst name="power_box_01" list={POWER} /><Sign text="РЕМОНТ" sub="идут работы, 74 291-й день" pos={[1121, floorAt(1121, 355) + 1.5, 355]} w={2.6} /></group>; }

// ——— золото ———
/** Краска построек ждёт цвета вершин, у модели из файла их нет */
const plain = (m: THREE.MeshStandardMaterial) => { const c = m.clone(); c.vertexColors = false; return c; };
let GOLD: Promise<THREE.Group> | null = null;
/** Слитки из файла, приведены к ширине 0,5 м, низ на нуле */
const goldModel = () => GOLD ??= loadGLTF('props/gold.glb').then(gl => {
  const o = gl.scene.clone(true), w = new THREE.Group(); o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o, true), s = bb.getSize(new THREE.Vector3()), k = 0.54 / Math.max(s.x, s.z), c = bb.getCenter(new THREE.Vector3());
  const m = plain(M().gold); o.traverse(q => { const e = q as THREE.Mesh; if (!e.isMesh) return; e.material = m; e.castShadow = true; e.raycast = noRay; });
  const h = new THREE.Group(); h.add(o); h.scale.setScalar(k); h.position.set(-c.x * k, -bb.min.y * k, -c.z * k); w.add(h); if (s.z > s.x) w.rotation.y = H; const out = new THREE.Group(); out.add(w); return out;
});
const crate = (b: Build) => { b.box('wood', 0, 0.03, 0, 0.74, 0.05, 0.5); for (const s of [-1, 1]) { b.box('wood', 0, 0.16, s * 0.25, 0.78, 0.24, 0.035).box('wood', s * 0.375, 0.16, 0, 0.035, 0.24, 0.5).box('steel', s * 0.3, 0.16, 0.272, 0.05, 0.26, 0.012).box('steel', s * 0.3, 0.16, -0.272, 0.05, 0.26, 0.012); b.torus('dark', s * 0.4, 0.2, 0, 0.08, 0.014, [0, H, 0], Math.PI); } };
function Crate() {
  const [o, set] = useState<THREE.Group | null>(null); useEffect(() => { let on = true; void goldModel().then(m => { if (on) set(m.clone(true)); }).catch(() => {}); return () => { on = false; }; }, []);
  return <><Static make={crate} />{o && <group position-y={0.055}><primitive object={o} /></group>}</>;
}
/** Ящик в мире: в хранилище, в руках, в кузове */
function Loose({ k }: { k: string }) {
  const g = useRef<THREE.Group>(null!), yaw = useRef(H);
  useFrame((_, dt) => { const p = haulPose(k); g.current.visible = !!p; if (!p) return; yaw.current = lerpAngle(yaw.current, p.yaw, Math.min(1, dt * 14)); g.current.position.set(p.x, p.y, p.z); g.current.rotation.y = yaw.current; });
  return <group ref={g} name={`h2:${k}`} userData={{ passable: true }}><Crate /></group>;
}

// ——— картина «Мона Атомика» и доска ———
let MONA: THREE.CanvasTexture | null = null;
const mona = () => MONA ??= pic(384, 512, g => {
  const q = g.createLinearGradient(0, 0, 0, 512); q.addColorStop(0, PAL.teal); q.addColorStop(0.55, PAL.mustard); q.addColorStop(1, PAL.rustDark); g.fillStyle = q; g.fillRect(0, 0, 384, 512);
  g.fillStyle = PAL.grass; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(i * 100, 330, 90, 40 + i % 2 * 20, 0, 0, 7); g.fill(); }
  g.strokeStyle = PAL.vaultYellow; g.lineWidth = 5; for (const a of [0, 1.05, 2.1]) { g.beginPath(); g.ellipse(192, 170, 150, 46, a, 0, 7); g.stroke(); } g.fillStyle = PAL.neonRed; for (const a of [0.4, 2.3, 4.4]) { g.beginPath(); g.arc(192 + Math.cos(a) * 120, 170 + Math.sin(a) * 105, 9, 0, 7); g.fill(); }
  g.fillStyle = PAL.rustDark; g.beginPath(); g.ellipse(192, 190, 74, 104, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(60, 512); g.quadraticCurveTo(90, 310, 192, 300); g.quadraticCurveTo(294, 310, 324, 512); g.fill();
  g.fillStyle = PAL.cream; g.beginPath(); g.ellipse(192, 188, 50, 68, 0, 0, 7); g.fill(); g.fillRect(172, 240, 40, 56); g.beginPath(); g.ellipse(192, 316, 66, 28, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(192, 462, 78, 20, -0.12, 0, 7); g.fill();
  g.fillStyle = PAL.rustDark; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(192 + s * 20, 180, 8, 4.5, 0, 0, 7); g.fill(); } g.strokeStyle = PAL.rustDark; g.lineWidth = 3; g.beginPath(); g.moveTo(192, 184); g.lineTo(188, 206); g.lineTo(196, 208); g.stroke(); g.strokeStyle = PAL.coral; g.lineWidth = 5; g.beginPath(); g.moveTo(174, 224); g.quadraticCurveTo(194, 231, 212, 220); g.stroke();
});
const frame = (b: Build) => { for (const s of [-1, 1]) b.box('gold', s * 0.41, 0, 0, 0.09, 1.16, 0.07).box('gold', 0, s * 0.54, 0, 0.9, 0.09, 0.07); b.box('wood', 0, 0, -0.02, 0.8, 1.04, 0.02); };
const Mona = ({ pos, rot }: { pos: [number, number, number]; rot: number }) => { const map = useMemo(mona, []); return <group position={pos} rotation-y={rot} userData={{ passable: true }}><Static make={frame} /><mesh position-z={0.012} raycast={noRay}><planeGeometry args={[0.76, 1.01]} /><meshStandardMaterial map={map} roughness={0.7} /></mesh></group>; };
/** Мел второго дела: план банка (Heists.tsx вешает его вместо маршрута каравана) */
export const bankChalk = (g: CanvasRenderingContext2D) => {
  g.fillStyle = PAL.chalkboard; g.fillRect(0, 0, 1024, 600); g.strokeStyle = g.fillStyle = PAL.cream; g.lineCap = 'round'; const F = (s: number) => { g.font = `700 ${s}px Oswald, Bahnschrift, sans-serif`; };
  F(54); g.fillText('ПЕРВЫЙ АТОМНЫЙ', 40, 74); F(26); g.fillText('три ящика, замок на полторы минуты', 42, 112); g.lineWidth = 6; g.strokeRect(430, 150, 540, 260); g.beginPath(); g.moveTo(570, 150); g.lineTo(570, 410); g.moveTo(700, 150); g.lineTo(700, 410); g.stroke();
  F(26); g.fillText('золото', 456, 300); g.fillText('охрана', 592, 380); g.fillText('зал, касса', 770, 300); g.fillText('← ворота', 585, 140); g.fillText('дверь →', 880, 440); g.fillText('люк', 440, 445);
  g.strokeStyle = g.fillStyle = PAL.mustard; for (const [x, y, n] of [[940, 280, '1'], [880, 370, '2'], [480, 370, '3']] as const) { g.lineWidth = 5; g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke(); F(30); g.fillText(n, x - 7, y + 11); }
  g.fillStyle = PAL.cream; F(32); ['1  Громко: глушилка', '2  Тихо: карта, куртки', '3  Хитро: люк, резак'].forEach((t, i) => g.fillText(t, 40, 230 + i * 50)); F(28); g.fillText('Две вещи из трёх!', 40, 480); g.fillText('Не жадничать. Ладно, жадничать.', 40, 530);
};

const SIGN_Y = 4.95;
const emblem = (b: Build) => { for (const a of [0, Math.PI / 3, -Math.PI / 3]) b.torus('gold', 0, 0, 0, 0.62, 0.035, [a, H, 0]); b.sphere('gold', 0, 0, 0, 0.17); for (const z of [-2.6, 2.6]) b.box('dark', -0.1, -0.85, z, 0.08, 0.7, 0.08); };
/** Всё от второго ограбления (Heists.tsx) */
export function Bank() {
  const [k, setK] = useState(''), next = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.3; const v = ['h2_cutter', 'h2_art', 'h2_done', 'h2_met'].map(f => +fl(f)).join('') + (net.legends.flags.h2_in ?? 0); if (v !== k) setK(v); });
  const [dx, dz] = MARTA.drop, dy = floorAt(dx, dz) + 0.17, n = fl('h2_done') ? 0 : Number(net.legends.flags.h2_in ?? 0);
  return <group name="h2"><Static make={shell} /><Static make={inside} /><Doors /><Substation /><Site taken={fl('h2_cutter')} />
    <Inst name="metal_office_desk" list={DESK} /><Inst name="potted_plant_02" list={PLANT} /><Inst name="drawer_cabinet" list={CAB} /><Inst name="steel_frame_shelves_03" list={SHELF} /><Inst name="steel_frame_shelves_03" list={LOCKER} /><Inst name="SchoolChair_01" list={CHAIR} /><Inst name="vintage_telephone_wall_clock" list={PHONE} />
    <group position={[929.5, SIGN_Y, CZ]}><Sign text="ПЕРВЫЙ АТОМНЫЙ БАНК" sub="ваши крышки в надёжном распаде" pos={[0, 0, 0]} rot={H} w={6.4} /></group><group position={[929.5, SIGN_Y + 1.35, CZ]}><Static make={emblem} /></group>
    <Sign text="ИНКАССАЦИЯ" sub="не сигналить, золото спит" pos={[911.7, 3.75, K.z0 - 0.26]} rot={Math.PI} w={2.6} /><Sign text="КАССА" sub="приём с 9 до 9.15" pos={[916.17, 3.1, 331.4]} rot={H} w={2.2} />
    {GOLD2.map(g => <Loose key={g} k={g} />)}{Array.from({ length: n }, (_, i) => <group key={i} position={[dx - 0.4 + (i % 2) * 0.8, dy + (i > 1 ? 0.29 : 0), dz + (i > 1 ? 0.1 : 0.2)]} rotation-y={0.1 + i * 0.2}><Crate /></group>)}
    <group position={[907.6, 0.02, 328.1]}><SafeBox rot={Math.PI} /></group>
    {!fl('h2_art') ? <Mona pos={[K.x0 + 0.26, 1.75, 335.6]} rot={H} /> : fl('h2_done') && <Mona pos={[MARTA.at[0] - 1.9, floorAt(...MARTA.at) + 1.3, MARTA.at[1] + 0.6]} rot={H} />}
  </group>;
}
