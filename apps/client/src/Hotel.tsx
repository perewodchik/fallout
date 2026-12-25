// Отель «Зенит» (M10): здание у восточной дороги и три его части внутри — вестибюль с рестораном, четвёртый этаж с номером 404, подвал. Только вид.
// Коробки, точки и люди — packages/shared/src/legends/m10.ts, ход дела — legends/M10.ts на сервере.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HOTEL, HOTEL_BOXES, M10_DWELLERS, NPCS, TABLES10, ZENIT, type Npc } from '@db/shared';
import { flagOn, net } from './net';
import { basicMat, stdMat } from './style/materials';
import { PAL } from './style/palette';
import { Inst, SNpc, type P } from './Surface';
import { Build, Poster, Static } from './Vault';
import { VaultSign } from './VaultSign';

const PI = Math.PI, H = PI / 2, noRay = () => {}, flag = (k: string) => !!net.quest.flags[k], IDS = new Set(M10_DWELLERS.map(d => d.id));

// ——— снаружи: семь этажей у дороги, вход с запада ———
function facade(b: Build) {
  const { x, z, w, d, h } = ZENIT, W = x - w / 2, E = x + w / 2; b.box('concrete', x, 0.3, z, w + 0.5, 1.4, d + 0.5).box('creamOut', x, h / 2 + 0.4, z, w - 0.1, h - 1, d - 0.1);
  for (const s of [-1, 1]) for (const wx of [W + 0.35, E - 0.35]) b.box('teal', wx, h / 2 + 0.3, z + s * (d / 2 - 0.35), 0.9, h - 0.6, 0.9);                    // угловые пилоны
  for (let f = 1; f < 7; f++) {
    const y = 1.1 + f * 2.35; b.box('concrete', x, y - 0.75, z, w + 0.14, 0.16, d + 0.14);
    for (let i = 0; i < 8; i++) { const wz = z - d / 2 + 2.3 + i * 3.06; if (Math.abs(wz - z) < 1.6) continue; for (const [fx, s] of [[W, -1], [E, 1]]) { const dead = (i * 7 + f * 5 + (s > 0 ? 3 : 0)) % 6 === 0; b.box('dark', fx + s * 0.0, y + 0.42, wz, 0.12, 1.5, 1.5).box(dead ? 'wood' : 'pane', fx + s * 0.07, y + 0.42, wz, 0.04, 1.36, 1.36); if (!dead) b.box('white', fx + s * 0.1, y + 0.42, wz, 0.04, 1.4, 0.06); b.box('concrete', fx + s * 0.12, y - 0.38, wz, 0.3, 0.08, 1.7); } }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const wx = W + 2.6 + i * 2.94; b.box('dark', wx, y + 0.42, z + s * d / 2, 1.5, 1.5, 0.12).box('pane', wx, y + 0.42, z + s * (d / 2 + 0.07), 1.36, 1.36, 0.04); }
  }
  // вертикаль над входом, козырёк на стойках, двери, ступень, карниз и машинное отделение лифта
  b.box('teal', W - 0.1, 10.2, z, 0.5, 12.6, 2.6).box('concrete', W - 1.3, 3.55, z, 3.2, 0.3, 8.6).box('hazard', W - 2.92, 3.55, z, 0.06, 0.24, 8.6).box('concrete', W - 1, 0.02, z, 2.6, 0.12, 6);
  for (const s of [-1, 1]) { b.cyl('steelRound', 1327.2, 1.75, z + s * 3.6, 0.14, 3.4).box('gold', W - 0.12, 1.35, z + s * 0.8, 0.08, 2.5, 1.5).box('pane', W - 0.17, 1.5, z + s * 0.8, 0.05, 1.9, 1.2).cyl('gold', W - 0.26, 1.3, z + s * 0.2, 0.03, 0.7); b.box('dark', W - 0.03, 1.7, z + s * 3.4, 0.1, 2.4, 2.8).box('pane', W - 0.1, 1.7, z + s * 3.4, 0.04, 2.2, 2.6); }
  b.box('concrete', x, h + 0.1, z, w + 0.9, 0.4, d + 0.9).box('creamOut', x + 1.5, h + 1.3, z - 5, 5, 2.2, 6).box('concrete', x + 1.5, h + 2.5, z - 5, 5.4, 0.2, 6.4); for (const dz of [2, 6, 9]) b.cyl('rust', x + 2, h + 0.8, z + dz, 0.35, 1.1);
  // вентиль отеля: колодец с трубой
  const [vx, vz] = [1327.4, 389.6]; b.box('concrete', vx, 0.35, vz, 1.4, 0.8, 1).cyl('pipe', vx, 1, vz, 0.2, 0.9).torus('red', vx, 1.15, vz - 0.42, 0.28, 0.04).box('red', vx, 1.15, vz - 0.42, 0.5, 0.05, 0.05).box('red', vx, 1.15, vz - 0.42, 0.05, 0.5, 0.05); b.pipe('pipe', vx, vz, 1330, 383, 0.4, 0.14);
}
// ——— вестибюль и «Орбита» ———
function lobby(b: Build) {
  b.box('marble', 4412, -0.05, 0, 24, 0.1, 18).box('wood', 4432, -0.05, 0, 16, 0.1, 18).box('carpetR', 4412, 0.012, 0, 23, 0.02, 2.6).box('white', 4420, 5.1, 0, 40.5, 0.2, 18.5);
  for (const s of [-1, 1]) { b.box('homeLime', 4420, 3.1, s * 9, 40.4, 3.8, 0.4).box('wood', 4420, 0.6, s * 9, 40.4, 1.2, 0.46).box('gold', 4420, 1.24, s * 8.76, 40, 0.06, 0.05).box('white', 4420, 4.86, s * 8.7, 40, 0.24, 0.24); for (let i = 0; i < 9; i++) b.box('teal', 4402.2 + i * 4.45, 3, s * 8.74, 0.5, 3.5, 0.12); }
  for (const x of [4400, 4440]) b.box('homeLime', x, 3.1, 0, 0.4, 3.8, 18.4).box('wood', x, 0.6, 0, 0.46, 1.2, 18.4); for (const s of [-1, 1]) b.box('homeLime', 4424, 2.5, s * 6.2, 0.4, 5, 5.6).box('gold', 4424, 2.3, s * 3.36, 0.5, 4.6, 0.1); b.box('homeLime', 4424, 4.5, 0, 0.4, 1, 6.8);
  // двери на улицу, стойка портье, доска ключей
  for (const s of [-1, 1]) b.box('gold', 4400.24, 1.3, s * 0.78, 0.06, 2.6, 1.46).box('pane', 4400.29, 1.45, s * 0.78, 0.04, 1.9, 1.16); b.box('wood', 4412, 0.52, -7.6, 6, 1.04, 0.8).box('marble', 4412, 1.08, -7.6, 6.2, 0.07, 1).box('gold', 4412, 0.2, -7.18, 6, 0.06, 0.04);
  b.box('wood', 4412, 2.6, -8.7, 4.4, 1.7, 0.1); for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) { b.box('dark', 4410.1 + i * 0.345, 3.2 - r * 0.4, -8.63, 0.26, 0.3, 0.05); if ((i * 5 + r * 3) % 7) b.cyl('gold', 4410.1 + i * 0.345, 3.16 - r * 0.4, -8.58, 0.025, 0.14); }
  b.cyl('gold', 4410.4, 1.17, -7.4, 0.09, 0.08, undefined, 0.03).box('white', 4414, 1.14, -7.5, 0.5, 0.05, 0.36, [0, 0.2, 0]);
  // лифт и лестница в подвал
  b.box('gold', 4422, 1.5, -8.72, 2.2, 3, 0.1); for (const s of [-1, 1]) b.box('steelRound', 4422 + s * 0.48, 1.3, -8.64, 0.92, 2.5, 0.06); b.box('dark', 4422, 3.2, -8.66, 1.4, 0.24, 0.08).box('amber', 4422.3, 3.2, -8.61, 0.12, 0.12, 0.03).box('dark', 4417.6, 1.3, -8.72, 1.5, 2.6, 0.08).box('wood', 4417.6, 1.25, -8.66, 1.3, 2.4, 0.06);
  // люстры: три кольца хрусталя
  for (const [x, z, k] of [[4411, 0, 1], [4432, 0, 0.8]] as const) { b.cyl('gold', x, 4.7, z, 0.03, 0.8); for (let r = 0; r < 3; r++) { const R = (1.3 - r * 0.38) * k, y = 4.25 - r * 0.24; b.torus('gold', x, y, z, R, 0.035, [H, 0, 0]); const n = 20 - r * 5; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; b.cyl(i % 3 ? 'pane' : 'lamp', x + Math.cos(a) * R, y - 0.1, z + Math.sin(a) * R, 0.03, 0.16, undefined, 0.012); } } }
  // ресторан: стойка, бутылки, столы со скатертью, пианино
  b.box('wood', 4438.4, 0.52, 0, 1, 1.04, 8).box('marble', 4438.35, 1.08, 0, 1.2, 0.07, 8.2).box('wood', 4439.7, 2.2, 0, 0.3, 2, 7); for (let r = 0; r < 2; r++) for (let i = 0; i < 18; i++) b.cyl((['teal', 'amber', 'red', 'white', 'emerald'] as const)[(i * 3 + r) % 5], 4439.45, 1.75 + r * 0.7, -3.2 + i * 0.37, 0.05, 0.3, undefined, 0.03);
  for (const [x, z] of TABLES10) { b.cyl('steelRound', x, 0.38, z, 0.06, 0.74).cyl('white', x, 0.77, z, 0.68, 0.05, undefined, 0.68, 28).cyl('white', x, 0.66, z, 0.72, 0.2, undefined, 0.68, 28).cyl('gold', x + 0.1, 0.9, z, 0.05, 0.22, undefined, 0.02).sphere('lamp', x + 0.1, 1.04, z, 0.045); for (const s of [-1, 1]) b.cyl('white', x - 0.1, 0.81, z + s * 0.36, 0.13, 0.02); }
  b.box('black', 4436.4, 0.6, 8.3, 2.2, 1.2, 0.7).box('black', 4436.4, 0.82, 7.85, 2.1, 0.1, 0.4).box('white', 4436.4, 0.88, 7.8, 1.9, 0.02, 0.24); for (let i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) b.box('dark', 4435.5 + i * 0.105, 0.9, 7.86, 0.05, 0.03, 0.14);
  b.cyl('wood', 4436.4, 0.24, 7, 0.05, 0.46).cyl('velvet', 4436.4, 0.47, 7, 0.22, 0.08, undefined, 0.22, 24);
  for (const [x, z, w, d] of [[4407, 5, 2.2, 0.9], [4413, 5, 2.2, 0.9]]) b.box('velvet', x, 0.25, z, w, 0.4, d).box('velvet', x, 0.65, z + d / 2 - 0.1, w, 0.5, 0.2).box('gold', x, 0.04, z, w, 0.06, d); b.cyl('wood', 4410, 0.4, 7.2, 0.42, 0.78).cyl('marble', 4410, 0.8, 7.2, 0.5, 0.05);
}
// ——— четвёртый этаж ———
function floor4(b: Build) {
  b.box('carpetR', 4455, -0.05, 0, 18, 0.1, 4).box('wood', 4456, -0.05, 6.5, 12, 0.1, 9).box('white', 4455, 3.5, 0, 18.4, 0.2, 4.4).box('white', 4456, 3.5, 6.5, 12.4, 0.2, 9.2);
  b.box('homeLime', 4455, 1.7, -2, 18.4, 3.4, 0.4).box('homeLime', 4450.4, 1.7, 2, 9.2, 3.4, 0.4).box('homeLime', 4460.6, 1.7, 2, 7.2, 3.4, 0.4).box('homeLime', 4456, 3, 2, 2, 0.8, 0.4); for (const x of [4446, 4464]) b.box('homeLime', x, 1.7, 0, 0.4, 3.4, 4.4); b.box('wood', 4455, 0.5, -1.78, 18, 1, 0.06);
  for (const [x, z, w, d] of [[4450, 6.5, 0.4, 9.4], [4462, 6.5, 0.4, 9.4], [4456, 11, 12.4, 0.4]]) b.box('emerald', x, 1.7, z, w, 3.4, d);
  for (const x of [4449.4, 4452.8, 4459.4, 4462.4]) b.box('wood', x, 1.1, 1.77, 1, 2.2, 0.08).sphere('gold', x + 0.36, 1.05, 1.7, 0.05); for (const x of [4450, 4454, 4458, 4462]) b.box('wood', x, 1.1, -1.77, 1, 2.2, 0.08).sphere('gold', x + 0.36, 1.05, -1.7, 0.05);
  b.box('gold', 4446.26, 1.3, 0, 0.1, 2.6, 1.8); for (const s of [-1, 1]) { b.box('steelRound', 4446.33, 1.25, s * 0.42, 0.05, 2.4, 0.8); b.box('gold', 4456 + s * 1.02, 1.3, 2, 0.1, 2.6, 0.5); } b.box('wood', 4456.95, 1.2, 2.5, 0.08, 2.4, 0.95);
  // номер 404: кровать, стол с телефоном, кульман с чертежом, верстак у стены, окно
  b.box('wood', 4451.4, 0.2, 9.6, 2, 0.4, 1.4).box('white', 4451.5, 0.48, 9.6, 1.8, 0.2, 1.34).box('velvet', 4451.9, 0.6, 9.6, 1.1, 0.06, 1.38).box('white', 4450.8, 0.65, 9.6, 0.4, 0.14, 0.9); b.box('wood', 4460.6, 0.76, 4.6, 1.4, 0.07, 2.4); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('wood', 4460.6 + s * 0.6, 0.37, 4.6 + t * 1.1, 0.07, 0.74, 0.07);
  b.box('black', 4460.6, 0.86, 4.2, 0.26, 0.12, 0.24).box('black', 4460.6, 0.97, 4.2, 0.1, 0.06, 0.42).box('white', 4460.5, 0.81, 5, 0.5, 0.01, 0.7, [0, 0.12, 0]); b.box('wood', 4457, 1, 10.3, 3, 2, 0.1).box('white', 4457, 1.1, 10.22, 2.7, 1.6, 0.03); for (let i = 0; i < 3; i++) { b.torus('navy', 4456.1 + i * 0.9, 1.2, 10.2, 0.26, 0.012); b.box('navy', 4456.1 + i * 0.9, 0.7, 10.2, 0.5, 0.012, 0.01); }
  b.box('dark', 4461.76, 1.8, 8, 0.06, 1.6, 2.2).box('pane', 4461.71, 1.8, 8, 0.03, 1.44, 2.04).box('white', 4461.68, 1.8, 8, 0.03, 1.5, 0.06); for (const s of [-1, 1]) b.box('velvet', 4461.6, 1.8, 8 + s * 1.2, 0.1, 2.2, 0.4);
}
// ——— подвал ———
function cellar(b: Build) {
  b.box('slab', 4480, -0.05, 0, 24, 0.1, 20).box('slab', 4480, 3.5, 0, 24.4, 0.2, 20.4); for (const s of [-1, 1]) b.box('slab', 4480, 1.7, s * 10, 24.4, 3.4, 0.4); for (const x of [4468, 4492]) b.box('slab', x, 1.7, 0, 0.4, 3.4, 20.4); for (let i = 0; i < 6; i++) b.box('concrete', 4470 + i * 4, 3.25, 0, 0.35, 0.3, 20);
  for (const [x, z] of [[4476, -3.6], [4476, 4]]) b.box('crateBox', x, 0.7, z, 1.6, 1.4, 1.6); for (const [x, z] of [[4484, -4], [4484, 4.4]]) for (let r = 0; r < 4; r++) for (let i = 0; i < 4; i++) b.sphere('burlap', x + (r % 2 ? 0.08 : -0.08), 0.15 + r * 0.27, z - 1 + i * 0.66, 0.36);
  b.cyl('rust', 4470, 1.35, 7.4, 1.25, 2.3, undefined, 1.25, 32).torus('dark', 4470, 0.6, 7.4, 1.27, 0.05, [H, 0, 0]).torus('dark', 4470, 2.1, 7.4, 1.27, 0.05, [H, 0, 0]).box('red', 4470, 1.2, 6.12, 0.6, 0.5, 0.1); b.pipe('copper', 4469, 9.6, 4491, 9.6, 2.9, 0.09); b.pipe('pipe', 4469, -9.5, 4491, -9.5, 2.7, 0.16);
  // рельс-гонг, зевы коллектора
  b.box('steelRound', 4474, 2.6, -8.6, 1.4, 0.08, 0.08).cyl('dark', 4474, 2.35, -8.6, 0.015, 0.5).box('rust', 4474, 1.6, -8.6, 0.14, 1, 0.12); for (const [x, z] of HOTEL.grates) { const wx = x === 4491.2; b.cyl('concrete', wx ? 4491.72 : x, 1.2, wx ? z : Math.sign(z) * 9.72, 1.35, 0.2, wx ? [0, 0, H] : [H, 0, 0], 1.35, 32).cyl('black', wx ? 4491.6 : x, 1.2, wx ? z : Math.sign(z) * 9.6, 1.12, 0.04, wx ? [0, 0, H] : [H, 0, 0], 1.12, 32); }
  b.box('dark', 4468.26, 1.25, -0.6, 0.08, 2.5, 1.4).box('wood', 4468.33, 1.2, -0.6, 0.06, 2.3, 1.2); for (const x of [4474, 4482, 4489]) b.cyl('dark', x, 3.1, 0, 0.015, 0.5).cyl('steelRound', x, 2.84, 0, 0.26, 0.14, undefined, 0.08).sphere('lamp', x, 2.76, 0, 0.07);
}
const mkFacade = (b: Build) => { b.dusty = true; facade(b); }, CHAIRS: P[] = TABLES10.slice(0, 3).flatMap(([x, z]): P[] => [[x, z - 1.05, 0], [x, z + 1.05, PI]]), PLANTS: P[] = [[4402, 7.6, 0, 1.3], [4402, -7.4, 1, 1.3], [4418.6, 7.8, 2, 1.2], [4426, 8, 0.4, 1.2]], PHONE: P[] = [[4439, 4.6, -H, 1, 1.12]], SHELF: P[] = [[4472.4, 9.2, PI, 1]], BARREL: P[] = [[4489, 8, 0.2, 1], [4488, 8.8, 1, 1], [4490, -8.4, 0.6, 1]];

export function Person({ n }: { n: Npc }) { const look = () => (!n.show || flagOn(n.show)) && (!n.gone || !flagOn(n.gone)), [on, set] = useState(false); useFrame(() => { const v = look(); if (v !== on) set(v); }); return on ? <SNpc n={n} /> : null; }
/** Решётки: открыты, пока их не заварят; последнюю закрывает развязка */
function Grates() {
  const refs = useRef<(THREE.Group | null)[]>([]), m = useMemo(() => ({ bar: stdMat({ color: PAL.steel, metalness: 0.6, roughness: 0.5 }), seam: stdMat({ color: PAL.amber, emissive: PAL.amber, emissiveIntensity: 0.6 }) }), []); useEffect(() => () => Object.values(m).forEach(q => q.dispose()), [m]);
  useFrame((_, dt) => refs.current.forEach((g, i) => { if (!g) return; const shut = i < 2 ? flag(`m10_welded${i}`) || flag('m10_waves_done') : flag('m10_waves_done'); g.rotation.y += ((shut ? 0 : -1.9) - g.rotation.y) * Math.min(1, dt * 5); }));
  return <>{HOTEL.grates.map(([x, z], i) => { const wx = i === 2; return <group key={i} position={[wx ? 4491.45 : x, 1.2, wx ? z : Math.sign(z) * 9.42]} rotation-y={wx ? H : z < 0 ? 0 : PI}><group position-x={-1.15} ref={r => { refs.current[i] = r; }}><group position-x={1.15}><mesh material={m.bar} raycast={noRay}><torusGeometry args={[1.12, 0.05, 10, 40]} /></mesh>{Array.from({ length: 7 }, (_, k) => { const a = -0.9 + k * 0.3; return <mesh key={k} position-x={a} material={m.bar} raycast={noRay}><cylinderGeometry args={[0.035, 0.035, 2 * Math.sqrt(1.24 - a * a), 10]} /></mesh>; })}</group></group></group>; })}</>;
}
/** Неоновая вывеска и лампы окон: горят всегда — отель ждёт гостей; вода в кране — после вентиля */
export function SurfaceHotel() {
  const { x, z, w } = ZENIT, W = x - w / 2, warm = useMemo(() => basicMat({ color: PAL.lampWarm }), []); useEffect(() => () => warm.dispose(), [warm]);
  const lit = useMemo(() => Array.from({ length: 48 }, (_, i) => [1 + i % 6, i >> 3 === 0 ? 0 : i % 8] as const).filter(([f, i], k) => (k * 11 + f) % 5 === 0 && Math.abs(-ZENIT.d / 2 + 2.3 + i * 3.06) > 1.6 && (i * 7 + f * 5) % 6 !== 0), []);
  return <group name="hotel"><Static make={mkFacade} top={ZENIT.h} /><VaultSign text="ОТЕЛЬ «ЗЕНИТ»" pos={[W - 2.84, 4.3, z]} rot={-H} w={6.4} h={0.95} neon={PAL.neonRed} />
    {[...'ЗЕНИТ'].map((c, i) => <VaultSign key={i} text={c} pos={[W - 0.34, 15.2 - i * 2.1, z]} rot={-H} w={1.9} h={1.8} neon={PAL.neonRed} />)}{lit.map(([f, i], k) => <mesh key={k} position={[W - 0.13, 1.52 + f * 2.35, z - ZENIT.d / 2 + 2.3 + i * 3.06]} rotation-y={-H} material={warm} raycast={noRay}><planeGeometry args={[1.3, 1.3]} /></mesh>)}</group>;
}
function Col14() { const ms = useMemo(() => { const mat = basicMat({ visible: false }); return [...HOTEL_BOXES.map(b => [b.x, b.h / 2, b.z, b.w, b.h, b.d]), [4420, 5.1, 0, 41, 0.2, 19], [4456, 3.5, 4, 20, 0.2, 15], [4480, 3.5, 0, 25, 0.2, 21]].map(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; }); }, []); return <group name="colliders14">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>; }
export function Hotel14() {
  const people = useMemo(() => NPCS.filter(n => IDS.has(n.id) && n.x > 4390), []), sign = { bg: PAL.rustDark, ink: PAL.lampWarm, edge: PAL.mustard };
  return <group name="hotel14"><Static make={lobby} top={5} /><Static make={floor4} top={3.4} /><Static make={cellar} top={3.4} /><Grates /><Col14 />{people.map(n => <Person key={n.id} n={n} />)}
    <Inst name="dining_chair_02" list={CHAIRS} /><Inst name="potted_plant_02" list={PLANTS} /><Inst name="vintage_radio_transceiver" list={PHONE} /><Inst name="worn_metal_rack" list={SHELF} /><Inst name="barrel_03" list={BARREL} />
    <VaultSign text="ГОСТЬ ВСЕГДА ЖИВ" pos={[4412, 4, -8.76]} w={4} h={0.44} {...sign} /><VaultSign text="РЕСТОРАН «ОРБИТА»" pos={[4423.78, 4.45, 0]} rot={-H} w={4} h={0.5} {...sign} /><VaultSign text="404" pos={[4456, 2.95, 1.78]} rot={PI} w={0.7} h={0.3} {...sign} /><VaultSign text="ТИШЕ. ЖДУТ ЗВОНКА" pos={[4457.9, 1.7, 1.78]} rot={PI} w={1.4} h={0.24} {...sign} /><VaultSign text="КОЛЛЕКТОР. ПОСТОРОННИМ НЕ ВЫЛЕЗАТЬ" pos={[4491.76, 2.85, 0]} rot={-H} w={3.6} h={0.3} {...sign} />
    <Poster pos={[4404, 2.4, 8.74]} rot={PI} kind={1} s={1.4} /><Poster pos={[4420.6, 2.4, 8.74]} rot={PI} kind={2} s={1.4} /></group>;
}
