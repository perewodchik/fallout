// Башня «Купол-Строй» и «Стрекоза» (M12): высотка посреди долины, этаж 10 с провалом, архив, площадки над пустотой, крыша; вертолёт и его площадки. Только вид.
// Коробки, точки и путь полёта — packages/shared/src/legends/m12.ts, ход дела — legends/M12.ts на сервере.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { DESKS12, GAP12, KUPOL, PADS, PADS12, PAD_H, PLANK12, RACKS12, T12, T12_BOXES, heliAt, heliSeat, in16, levelAt } from '@db/shared';
import { net } from './net';
import { loadGLTF } from './char/character';
import { SKY } from './Sky';
import { basicMat, stdMat } from './style/materials';
import { PAL } from './style/palette';
import { Inst, type P } from './Surface';
import { Build, Poster, Static } from './Vault';
import { VaultSign } from './VaultSign';

const PI = Math.PI, H = PI / 2, noRay = () => {}, flag = (k: string) => !!net.quest.flags[k], now = () => net.viewTime() / 1000, SIGN = { bg: PAL.navy, ink: PAL.cream, edge: PAL.mustard };

// ——— снаружи ———
function tower(b: Build) {
  b.dusty = true; const { x, z, w, d, h } = KUPOL, n = 26, y0 = 5.4, step = (h - 1.5 - y0) / n; b.box('concrete', x, 2.4, z, w + 0.6, 5.6, d + 0.6).box('navy', x, (h + y0) / 2, z, w - 0.5, h - y0 - 0.6, d - 0.5);
  for (let i = 0; i <= n; i++) b.box('concrete', x, y0 + i * step, z, w, 0.95, d);                                                       // пояса этажей
  for (let i = 0; i <= 6; i++) { const o = -w / 2 + 0.35 + i * (w - 0.7) / 6; for (const s of [-1, 1]) { b.box('creamOut', x + o, (h + y0) / 2, z + s * (d / 2 + 0.05), i % 6 ? 0.55 : 1.1, h - y0, 0.4).box('creamOut', x + s * (w / 2 + 0.05), (h + y0) / 2, z + o, 0.4, h - y0, i % 6 ? 0.55 : 1.1); } }
  for (let i = 0; i < 22; i++) { const k = (i * 7) % 6, f = (i * 11) % n, s = i % 4, o = -w / 2 + 0.35 + (k + 0.5) * (w - 0.7) / 6, y = y0 + (f + 0.5) * step; if (s < 2) b.box(i % 3 ? 'pane' : 'dark', x + o, y, z + (s ? 1 : -1) * (d / 2 - 0.17), 1.9, step - 0.95, 0.1); else b.box(i % 3 ? 'pane' : 'dark', x + (s > 2 ? 1 : -1) * (w / 2 - 0.17), y, z + o, 0.1, step - 0.95, 1.9); }   // где-то ещё горит дежурный свет, где-то окно выбито
  b.box('concrete', x, h - 0.4, z, w + 1, 0.8, d + 1).box('creamOut', x, h + 0.35, z - 5.4, 6, 0.9, 3); for (const s of [-1, 1]) b.box('concrete', x, h + 0.35, z + s * (d / 2 + 0.2), w + 1, 0.8, 0.3).box('concrete', x + s * (w / 2 + 0.2), h + 0.35, z, 0.3, 0.8, d + 1);
  // вход: козырёк, двери, купол над ними — знак конторы
  const W = x - w / 2 - 0.3; b.box('concrete', W - 1.2, 3.7, z, 2.8, 0.3, 7).box('hazard', W - 2.62, 3.7, z, 0.06, 0.24, 7); for (const s of [-1, 1]) b.cyl('steelRound', W - 2.3, 1.8, z + s * 3, 0.13, 3.5).box('steelRound', W - 0.05, 1.4, z + s * 0.8, 0.1, 2.7, 1.5).box('pane', W - 0.12, 1.5, z + s * 0.8, 0.05, 2.1, 1.2); b.box('concrete', W - 1.2, 0.03, z, 2.8, 0.14, 5);
  // строительный кран на крыше
  const cx = x + 5, cz = z + 5; for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('orange', cx + s * 0.7, h + 8, cz + t * 0.7, 0.16, 16, 0.16); for (let i = 0; i < 9; i++) b.box('orange', cx, h + 0.6 + i * 1.8, cz, 1.5, 0.12, 1.5); b.box('orange', cx - 8, h + 16, cz, 30, 0.2, 0.9).box('orange', cx - 8, h + 17.1, cz, 29, 0.14, 0.14).box('concrete', cx + 6, h + 15.2, cz, 2.2, 1.6, 1.4).box('yellow', cx, h + 15, cz + 1.2, 1.4, 1.6, 1.3);
  for (let i = 0; i < 18; i++) b.box('orange', cx - 22 + i * 1.6, h + 16.55, cz, 0.1, 1.35, 0.1, [0, 0, i % 2 ? 0.75 : -0.75]); b.cyl('dark', cx - 17, h + 12.5, cz, 0.03, 7).box('red', cx - 17, h + 8.9, cz, 0.5, 0.6, 0.3);
}
function pads(b: Build) {
  b.dusty = true; for (const p of PADS) { b.box('concrete', p.x, PAD_H / 2 - 0.15, p.z, 10, PAD_H + 0.3, 10).torus('yellow', p.x, PAD_H, p.z, 3.6, 0.07, [H, 0, 0]); for (const s of [-1, 1]) { b.box('yellow', p.x + s * 0.8, PAD_H + 0.012, p.z, 0.32, 0.02, 2.6); for (const t of [-1, 1]) b.cyl('dark', p.x + s * 4.7, PAD_H + 0.12, p.z + t * 4.7, 0.12, 0.24).sphere('lamp', p.x + s * 4.7, PAD_H + 0.28, p.z + t * 4.7, 0.09); } b.box('yellow', p.x, PAD_H + 0.012, p.z, 1.3, 0.02, 0.32); b.cyl('steelRound', p.x + 4.4, 1.2, p.z + 5.6, 0.06, 2.6); }
}
/** Башня и площадки на поверхности: площадки размечает Шуруп после первого полёта */
export function SurfaceTower() {
  const { x, z, w, h } = KUPOL, W = x - w / 2 - 0.3, pg = useRef<THREE.Group>(null!); useFrame(() => { pg.current.visible = flag('m12_done') || !!net.legends.flags.m12_fly; });
  return <group name="kupol"><Static make={tower} top={h} /><VaultSign text="КУПОЛ-СТРОЙ" pos={[W - 2.7, 4.35, z]} rot={-H} w={5.4} h={0.9} neon={PAL.neonTeal} /><VaultSign text="КУПОЛ-СТРОЙ" pos={[x - w / 2 - 0.62, h - 3, z]} rot={-H} w={14} h={2.6} neon={PAL.neonTeal} /><VaultSign text="КУПОЛ-СТРОЙ" pos={[x + w / 2 + 0.62, h - 3, z]} rot={H} w={14} h={2.6} neon={PAL.neonTeal} />
    <group ref={pg}><Static make={pads} />{PADS.map(p => <VaultSign key={p.id} text={`СТРЕКОЗА · ${p.name.toUpperCase()}`} pos={[p.x + 4.4, 2.3, p.z + 5.68]} w={2.6} h={0.4} {...SIGN} />)}</group><Heli /></group>;
}

// ——— «Стрекоза» ———
const BODY = [PAL.teal, PAL.coral, PAL.cream, PAL.steel], S = 2.6, HUB = new THREE.Vector3(0, 0, -0.5);
/** Корпус из модели, винт отдельно (в файле это четвёртый кусок), лавки на полозьях, груз */
function useHeli() {
  const [m, set] = useState<{ o: THREE.Group; rotor: THREE.Group; gun: THREE.Group; box: THREE.Group } | null>(null);
  useEffect(() => { let off = false; void Promise.all([loadGLTF('vehicles/strekoza.glb'), loadGLTF('weapons/rifle.glb'), loadGLTF('props/drawer_cabinet.glb')]).then(([g, gu, bx]) => {
    if (off) return; const o = new THREE.Group(), rotor = new THREE.Group(); g.scene.updateMatrixWorld(true); const parts: THREE.Mesh[] = []; g.scene.traverse(q => { if ((q as THREE.Mesh).isMesh) parts.push(q as THREE.Mesh); });
    const low = Math.min(...parts.map(p => new THREE.Box3().setFromObject(p, true).min.y));
    parts.forEach((p, i) => { const geo = p.geometry.clone().applyMatrix4(p.matrixWorld).translate(0, -low, 0).scale(S, S, S), q = new THREE.Mesh(geo, stdMat({ color: BODY[i % 4], metalness: 0.35, roughness: i === 2 ? 0.25 : 0.6 })); q.castShadow = q.receiveShadow = true; q.raycast = noRay;
      if (i === 3) { geo.computeBoundingBox(); geo.boundingBox!.getCenter(HUB); geo.translate(-HUB.x, 0, -HUB.z); rotor.position.set(HUB.x, 0, HUB.z); rotor.add(q); } else o.add(q); });
    const wood = stdMat({ color: PAL.wood, roughness: 0.9 }), iron = stdMat({ color: PAL.rust, roughness: 0.8 }); for (const s of [-1, 1]) for (const [w, h, d, x, y, z, mt] of [[0.5, 0.07, 1.9, 1.32, 0.84, 0.18, wood], [0.07, 0.5, 1.9, 1.1, 1.1, 0.18, wood], [0.5, 0.05, 0.05, 1.3, 0.62, 0.9, iron], [0.5, 0.05, 0.05, 1.3, 0.62, -0.6, iron]] as const) { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); q.position.set(s * x, y, z); q.castShadow = true; q.raycast = noRay; o.add(q); }
    const put = (src: THREE.Object3D, size: number, at: [number, number, number], ry: number) => { const a = src.clone(true), w = new THREE.Group(), bb = new THREE.Box3().setFromObject(a, true), l = bb.getSize(new THREE.Vector3()), k = size / Math.max(l.x, l.y, l.z); a.scale.multiplyScalar(k); a.position.y -= bb.min.y * k; a.traverse(q => { q.raycast = noRay; }); w.add(a); w.position.set(...at); w.rotation.y = ry; o.add(w); return w; };
    const gun = put(gu.scene, 1.9, [0, 0.5, 3.1], -H), box = put(bx.scene, 1.05, [0, 0.95, -1.9], 0); o.add(rotor); set({ o, rotor, gun, box }); }); return () => { off = true; }; }, []);
  return m;
}
/** Где она сейчас: летит, на крыше башни, на последней площадке; на уровне 16 — та же машина на крыше */
function place(): { x: number; y: number; z: number; yaw: number; tilt: number; fly: boolean } | null {
  const fl = String(net.legends.flags.m12_fly ?? ''); if (fl) { const [t, a, b] = fl.split(':').map(Number), h = heliAt(a, b, now() - t / 10); return { ...h, fly: true }; }
  if (in16(net.me.x)) return { x: T12.heli[0], y: 0, z: T12.heli[1], yaw: 0, tilt: 0, fly: false }; if (levelAt(net.me.x) !== 4) return null;
  if (flag('m12_done')) { const p = PADS[Number(net.legends.flags.m12_at ?? 2)] ?? PADS[2]; return { x: p.x, y: PAD_H, z: p.z, yaw: 0, tilt: 0, fly: false }; } return { x: KUPOL.roof[0], y: KUPOL.roof[1], z: KUPOL.roof[2], yaw: 0, tilt: 0, fly: false };
}
function Heli() {
  const m = useHeli(), g = useRef<THREE.Group>(null!), spin = useRef(0);
  useFrame((_, dt) => {
    for (const s of Object.values(net.sits)) if (s[6]?.startsWith('h:')) { const q = heliSeat(s[6], now()); if (q) { s[0] = q.x; s[1] = q.y; s[2] = q.z; s[3] = q.h; s[4] = q.yaw; } }
    if (!m) return; const p = place(); g.current.visible = !!p; if (!p) return; g.current.position.set(p.x, p.y, p.z); g.current.rotation.set(p.tilt, p.yaw, 0, 'YXZ');
    const want = p.fly ? 26 : flag('m12_loaded') && !flag('m12_done') ? 9 : 0; spin.current += (want - spin.current) * Math.min(1, dt * 0.8); m.rotor.rotation.y += spin.current * dt; m.gun.visible = net.legends.flags.m12_load === 'gun'; m.box.visible = net.legends.flags.m12_load === 'archive';
  });
  return <group ref={g} name="strekoza">{m && <primitive object={m.o} />}</group>;
}

// ——— этаж 10 и архив ———
const [gx0, gx1] = GAP12;
function shell(b: Build, x0: number, x1: number, y = 3.6) {
  const cx = (x0 + x1) / 2, w = x1 - x0; b.box('ceil', cx, y + 0.1, 0, w + 0.4, 0.2, 18.4); for (const s of [-1, 1]) { b.box('homeLime', cx, 0.45, s * 9, w + 0.4, 0.9, 0.4).box('homeLime', cx, y - 0.3, s * 9, w + 0.4, 0.6, 0.4); for (let x = x0; x <= x1; x += 4) b.box('steelRound', x, y / 2, s * 8.86, 0.24, y, 0.24); }
  for (const x of [x0, x1]) b.box('homeLime', x, y / 2, 0, 0.4, y, 18.4).box('wood', x + (x === x0 ? 0.24 : -0.24), 0.5, 0, 0.06, 1, 17.8); for (let i = 0; i < 6; i++) b.box('concrete', cx, y - 0.12, -7.5 + i * 3, w, 0.24, 0.2);
}
function floor10(b: Build) {
  shell(b, 4520, 4548); b.box('checker', (4520 + gx0) / 2, -0.12, 0, gx0 - 4520, 0.24, 18).box('checker', (4548 + gx1) / 2, -0.12, 0, 4548 - gx1, 0.24, 18).box('slab', 4535, -3.7, 0, 9, 0.2, 18).box('slab', gx0 - 0.1, -0.35, 0, 0.3, 0.24, 18).box('slab', gx1 + 0.1, -0.35, 0, 0.3, 0.24, 18).box('homeLime', gx0 - 1, -2, 0, 0.2, 3.3, 18).box('homeLime', gx1 + 1, -2, 0, 0.2, 3.3, 18);
  const [px0, px1, pz0, pz1] = PLANK12; b.box('steelRound', (px0 + px1) / 2, -0.09, (pz0 + pz1) / 2, px1 - px0 + 1.2, 0.18, pz1 - pz0).box('hazard', (px0 + px1) / 2, 0.005, pz0 + 0.08, px1 - px0 + 1, 0.02, 0.12).box('hazard', (px0 + px1) / 2, 0.005, pz1 - 0.08, px1 - px0 + 1, 0.02, 0.12);
  for (let i = 0; i < 9; i++) { b.box('slab', gx0 + 0.6 + (i * 1.7) % 3.6, -3.4 + (i % 3) * 0.12, -8 + i * 1.9, 1.1, 0.35, 0.9, [0.2 * (i % 3), i, 0.16]); b.cyl('rust', i % 2 ? gx0 + 0.3 : gx1 - 0.3, -0.2, -8.2 + i * 2, 0.02, 0.9, [0, 0, H + 0.3]); }
  b.box('steelRound', 4520.3, 1.3, 0, 0.12, 2.6, 2).box('dark', 4520.38, 1.3, 0, 0.04, 2.5, 0.05).box('dark', 4520.3, 2.9, 0, 0.1, 0.3, 1.2).box('amber', 4520.37, 2.9, 0.2, 0.03, 0.14, 0.14).box('dark', 4547.7, 1.2, 3, 0.1, 2.4, 1.3).box('orange', 4547.62, 1.2, 3, 0.08, 2.3, 1.1).box('dark', 4547.6, 1.2, 4, 0.08, 0.4, 0.26).box('red', 4547.55, 1.3, 4, 0.03, 0.07, 0.07);
}
function archive(b: Build) {
  shell(b, 4552, 4576); b.box('floorTech', 4564, -0.05, 0, 24, 0.1, 18).box('carpetB', 4564, 0.012, 0, 23, 0.02, 2);
  RACKS12.forEach(([x, z], k) => { for (const e of [-2.45, 0, 2.45]) b.box('steelRound', x, 1.15, z + e, 0.8, 2.3, 0.06); for (let r = 0; r < 4; r++) { b.box('steelRound', x, 0.12 + r * 0.6, z, 0.8, 0.04, 5); for (let i = 0; i < 16; i++) if ((i * 7 + r * 5 + k * 3) % 6) b.box((['cream', 'teal', 'orange', 'white', 'navy'] as const)[(i + r + k) % 5], x, 0.36 + r * 0.6, z - 2.2 + i * 0.29, 0.62, 0.4, 0.2, [0, 0, (i % 5) * 0.02]); } });
  T12.docs.forEach(([x, z], i) => { const dz = z + Math.sign(z) * 0.8; b.box('wood', x, 0.97, dz, 1.6, 0.06, 0.8).box('wood', x, 0.48, dz, 1.5, 0.94, 0.7); if (i === 0) b.box('red', x, 1.03, dz, 0.42, 0.05, 0.56, [0, 0.2, 0]); else if (i === 1) b.box('green', x, 1.04, dz, 0.6, 0.07, 0.42).box('white', x, 1.085, dz, 0.56, 0.01, 0.38); else b.box('dark', x, 1.12, dz, 0.6, 0.24, 0.42).cyl('white', x - 0.14, 1.25, dz, 0.11, 0.02).cyl('white', x + 0.14, 1.25, dz, 0.11, 0.02); });
  b.box('dark', 4552.3, 1.2, -5, 0.1, 2.4, 1.3).box('orange', 4552.38, 1.2, -5, 0.08, 2.3, 1.1).box('dark', 4575.72, 1.7, 0, 0.1, 2.2, 2.2).box('steelRound', 4575.64, 1.7, 0, 0.06, 2, 0.08).box('steelRound', 4575.64, 1.7, 0, 0.06, 0.08, 2).box('hazard', 4575.6, 0.62, 0, 0.12, 0.1, 2.3);
  for (let i = 0; i < 26; i++) b.box('white', 4553 + (i * 5.3) % 22, 0.02 + (i % 3) * 0.004, -8 + (i * 3.7) % 16, 0.21, 0.006, 0.3, [0, i * 1.3, 0]);   // бумаги на полу: дроны роются каждую ночь
}
// ——— над пустотой ———
const DEEP = -62;
function open(b: Build) {
  b.dusty = true; PADS12.forEach(({ r: [x0, x1, z0, z1], beam }, k) => {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
    if (beam) { b.box('orange', x, -0.07, z, w + 1, 0.14, d).box('orange', x, -0.7, z, w + 0.6, 0.14, 0.3); for (let i = 0; i < w; i++) b.box('orange', x0 + i + 0.5, -0.4, z, 0.1, 0.85, 0.1, [0, 0, i % 2 ? 0.7 : -0.7]); for (const s of [-1, 1]) b.box('hazard', x, 0.005, z + s * (d / 2 - 0.06), w, 0.02, 0.1); return; }
    b.box('slab', x, -0.2, z, w, 0.4, d); for (const s of [-1, 1]) b.box('hazard', x, 0.006, z + s * (d / 2 - 0.12), w, 0.02, 0.16);
    if (k === 6) { b.box('creamOut', x, DEEP / 2 - 0.4, z, w - 0.4, -DEEP, d - 0.4); for (let i = 1; i < 20; i++) b.box('dark', x, -i * 3, z, w - 0.2, 1.5, d - 0.2); return; }
    for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('concrete', x + s * (w / 2 - 0.5), DEEP / 2, z + t * (d / 2 - 0.5), 0.8, -DEEP, 0.8); for (let i = 1; i < 16; i++) b.box('slab', x, -i * 3.7, z, w, 0.3, d);   // недостроенный корпус
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl('rust', x + (i - 1) * w * 0.36, 0.5, z + s * (d / 2 - 0.1), 0.02, 1.1, [0, 0, (i - 1) * 0.12]);
  });
  // крыша: будка лестницы, ящики, посадочный круг, парапет, мачта с огнём; кран, чья стрела стала мостом
  b.box('creamOut', 4665, 1.3, 9.4, 4, 2.6, 3).box('concrete', 4665, 2.7, 9.4, 4.4, 0.2, 3.4).box('orange', 4665, 1.1, 7.86, 1, 2.1, 0.08); b.torus('yellow', 4673, 0.01, 0, 5.4, 0.09, [H, 0, 0]); for (const s of [-1, 1]) b.box('concrete', 4672, 0.25, s * 11.85, 24, 0.5, 0.3); b.box('concrete', 4683.85, 0.25, 0, 0.3, 0.5, 24);
  b.cyl('steelRound', 4682, 4, 10.4, 0.08, 8).sphere('red', 4682, 8.1, 10.4, 0.16); const cx = 4644.5, cz = -8.6; for (const s of [-1, 1]) for (const t of [-1, 1]) b.box('orange', cx + s * 0.8, -20, cz + t * 0.8, 0.18, 64, 0.18); for (let i = 0; i < 20; i++) b.box('orange', cx, 11 - i * 3, cz, 1.7, 0.12, 1.7); b.box('orange', cx - 6, 12, cz, 34, 0.24, 1).box('concrete', cx + 9, 11, cz, 2.4, 1.8, 1.6).box('yellow', cx, 10.6, cz + 1.6, 1.6, 1.9, 1.5).cyl('dark', cx - 20, 6, cz, 0.03, 12);
  b.box('steelRound', 4601, 0.5, 4.4, 1.8, 1, 0.9).cyl('dark', 4600.3, 2.4, 4.4, 0.02, 4).cyl('dark', 4601.7, 2.4, 4.4, 0.02, 4);
}
/** Долина далеко внизу: песок, дорога, посёлки — грубо, сквозь дымку */
function below(b: Build) {
  b.dusty = true; b.box('sand', 4640, DEEP - 0.5, 0, 900, 1, 900, undefined, 40).box('asphaltY', 4610, DEEP + 0.06, -30, 7, 0.1, 880).box('asphaltY', 4780, DEEP + 0.06, 40, 340, 0.1, 6);
  for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 60 + (i * 37) % 300, s = 5 + (i % 5) * 2; b.box((['creamOut', 'roofR', 'rust', 'tealOut', 'concrete'] as const)[i % 5], 4640 + Math.cos(a) * r, DEEP + 1.6, Math.sin(a) * r, s, 3 + (i % 3), s * 0.8, [0, a, 0]); }
}
const CRATES: P[] = [[4666, -8.6, 0.2, 1.4], [4680, 6.8, 0, 1.4], [4680, 8.4, 0.3, 1.3], [4679.7, -7, 1.6, 1.4], [4681.2, -7, 1.5, 1.3], [4624, -2.8, 0.4, 1.4], [4643, 3.6, 1, 1.4]], GEN: P[] = [[4678.6, 10.6, 0, 1]];
const DESKS: P[] = DESKS12.map(([x, z], i) => [x, z, i % 2 ? PI : 0, 1]), CHAIRS: P[] = DESKS12.map(([x, z], i) => [x + 0.3, z + (i % 2 ? -0.9 : 0.9), i * 1.3, 1]), DESK0: P[] = [[4546.6, -8.2, 0, 1]], CABS: P[] = [[4521, -7.8, H], [4521, -7, H], [4547.3, -5, -H], [4575.2, 7, -H], [4575.2, 6, -H], [4575.2, 5, -H]].map(([x, z, r]) => [x, z, r, 1] as P);

const cols = (x0: number, x1: number, roofs: number[][]) => { const mat = basicMat({ visible: false }); return [...T12_BOXES.filter(b => b.x > x0 && b.x < x1 && b.kind !== 'bound').map(b => [b.x, b.h / 2, b.z, b.w, b.h, b.d]), ...roofs].map(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; }); };
export function Tower15() {
  const c = useMemo(() => cols(4515, 4580, [[4534, 3.7, 0, 29, 0.2, 19], [4564, 3.7, 0, 25, 0.2, 19]]), []);
  // за окнами — небо по часам долины, сквозь пыльное стекло
  const air = useMemo(() => basicMat({ color: PAL.sand }), []); useEffect(() => () => air.dispose(), [air]); useFrame(() => { air.color.copy(SKY.horizon).multiplyScalar(0.62); });
  return <group name="kupol15">{[4534, 4564].flatMap(x => [-1, 1].map(s => <mesh key={`${x}${s}`} position={[x, 1.9, s * 9.12]} material={air} raycast={noRay}><boxGeometry args={[x === 4534 ? 28 : 24, 2.2, 0.05]} /></mesh>))}<Static make={floor10} top={3.6} /><Static make={archive} top={3.6} />{c.map((m, i) => <primitive key={i} object={m} />)}
    <Inst name="metal_office_desk" list={DESKS} /><Inst name="metal_office_desk" list={DESK0} /><Inst name="SchoolChair_01" list={CHAIRS} /><Inst name="drawer_cabinet" list={CABS} />
    <VaultSign text="КУПОЛ-СТРОЙ. МЕСТ ОСТАЛОСЬ МАЛО!" pos={[4534, 3.05, -8.74]} w={6} h={0.5} {...SIGN} /><VaultSign text="ОТДЕЛ СПРОСА" pos={[4547.72, 2.8, 3]} rot={-H} w={2} h={0.34} {...SIGN} /><VaultSign text="АРХИВ. ЭТАЖ 22" pos={[4552.26, 2.9, 0]} rot={H} w={3} h={0.4} {...SIGN} />
    <Poster pos={[4526, 1.9, -8.7]} kind={1} s={1.2} /><Poster pos={[4542, 1.9, 8.7]} rot={PI} kind={2} s={1.2} /></group>;
}
export function Tower16() {
  const c = useMemo(() => cols(4590, 4700, PADS12.map(({ r: [a, b, d, e] }) => [(a + b) / 2, -0.1, (d + e) / 2, b - a, 0.2, e - d])), []), lamp = useRef<THREE.Mesh>(null!), red = useMemo(() => basicMat({ color: PAL.neonRed }), []); useEffect(() => () => red.dispose(), [red]);
  useFrame(({ clock }) => { lamp.current.visible = SKY.night < 0.2 || Math.sin(clock.elapsedTime * 2.4) > 0; });
  return <group name="kupol16"><Static make={open} /><Static make={below} />{c.map((m, i) => <primitive key={i} object={m} />)}<Heli /><mesh ref={lamp} position={[4682, 8.1, 10.4]} material={red} raycast={noRay}><sphereGeometry args={[0.18, 14, 10]} /></mesh>
    <Inst name="wooden_military_crate" list={CRATES} /><Inst name="portable_generator" list={GEN} /></group>;
}
