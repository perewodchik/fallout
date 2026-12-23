// Плотина «Ясное» (финал M14): стена, двор ГЭС, лагерь Веры, водохранилище — на поверхности; машинный зал с ЖИВИЦЕЙ — уровень 13.
// Коробки, точки и люди — packages/shared/src/legends/m14.ts, ход дела — legends/M14.ts на сервере. Здесь только вид.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BURST14, DAM, HALL13, HALL13_BOXES, M14_DWELLERS, NPCS, ORDER14, SOCKETS14, TAPS14, TURBINES14, VALVES14, YARD14, terrainAt, type Npc } from '@db/shared';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { flagOn, net } from './net';
import { loadGLTF } from './char/character';
import { Build, Poster, Static, Stencil } from './Vault';
import { PAL } from './style/palette';
import { basicMat, stdMat } from './style/materials';
import { pbr } from './pbr';
import { on } from './Points';
import { Inst, SNpc, type P } from './Surface';
import { VaultSign } from './VaultSign';
import { lampOf } from './lights';
import { Water } from './River';

const noRay = () => {}, H = Math.PI / 2, PI = Math.PI, W = DAM.wall, flag = (k: string) => !!net.quest.flags[k], num = (k: string) => Number(net.legends.flags[k] ?? -1);
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };

// ——— плотина ———
function wall(b: Build) {
  const cx = (W.x0 + W.x1) / 2, cz = (W.z0 + W.z1) / 2, L = W.z1 - W.z0;
  b.box('slab', cx, 3.4, cz, 10, 11.2, L).box('slab', 1467, 3.4, -258.8, 26, 11.2, 6.4);                               // тело плотины и береговой устой, подошва — ниже воды
  for (const z of [-276, -288, -312, -324, -336, -347]) b.box('slab', W.x0 - 0.7, 3, z, 1.8, 10.4, 1.4);             // контрфорсы
  for (const z of [-294, -300, -306]) { b.box('dark', W.x0 - 0.04, 5.6, z, 0.1, 3, 4.4); b.box('steelRound', W.x0 - 0.2, 7.3, z, 0.5, 0.5, 4.8); for (const s of [-1, 1]) b.box('slab', W.x0 - 0.9, 4.4, z + s * 3, 1.8, 7.6, 0.7); b.box('rust', W.x0 + 0.6, 9.7, z, 0.8, 1.4, 1.4).cyl('steelRound', W.x0 + 0.6, 10.7, z, 0.45, 0.08, [H, 0, 0]); }   // водосбросы и лебёдки затворов
  for (const [x, z, w, d] of [[1456.15, -306, 0.3, 88], [1465.85, -306, 0.3, 88], [1461, -349.8, 10, 0.3], [1473, -261.9, 14, 0.3], [1469.4, -255.75, 21, 0.3], [1454.15, -259, 0.3, 6]]) { b.box('slab', x, 9.35, z, w, 0.7, d); const X = w > d, n = Math.floor((X ? w : d) / 2.4); for (let i = 0; i <= n; i++) b.cyl('steelRound', x + (X ? (i / n - 0.5) * (w - 0.3) : 0), 9.9, z + (X ? 0 : (i / n - 0.5) * (d - 0.3)), 0.03, 0.5); b.box('steelRound', x, 10.12, z, X ? w : 0.07, 0.06, X ? 0.07 : d); }
  for (let i = 0; i < 6; i++) { const z = -270 - i * 14; b.cyl('slab', 1465, 11, z, 0.09, 4).cyl('steelRound', 1464.5, 13, z, 0.04, 1.1, [0, 0, H]).box('dark', 1464, 12.9, z, 0.5, 0.1, 0.24).box('lamp', 1464, 12.83, z, 0.4, 0.04, 0.18); }
  b.box('rust', cx, 9.02, cz, 0.12, 0.04, L).box('rust', cx + 1.4, 9.02, cz, 0.12, 0.04, L);                                    // рельсы крана по гребню
  for (let i = 0; i < 48; i++) { const t = 9 - (i + 0.5) * 0.1875; b.box('slab', 1457, t / 2 - 0.1, -255.35 + i * 0.5, 3.6, t + 0.2, 0.5); }   // ступени до самой земли: под маршем не пройти
  for (const x of [1455.05, 1458.95]) { b.box('slab', x, 4.95, -243.6, 0.25, 0.5, 25.6, [Math.atan2(9, 24), 0, 0]); for (let i = 0; i < 13; i++) b.cyl('steelRound', x, 9.5 - i * 0.75, -255.2 + i * 2, 0.03, 0.8); b.box('steelRound', x, 5.55, -243.6, 0.07, 0.06, 25.6, [Math.atan2(9, 24), 0, 0]); }
  b.box('wood', 1461, 9.46, -279.7, 0.5, 0.07, 1.8).box('wood', 1461.24, 9.85, -279.7, 0.06, 0.4, 1.8); for (const z of [-280.4, -279]) b.box('steelRound', 1461, 9.23, z, 0.4, 0.44, 0.08);
}
/** Опора линии на устое: её видно с шоссе, красный огонь — ночью */
function pylon(b: Build) {
  const [x, z] = DAM.pylon, y0 = 9, h = 24, r = (y: number) => 1.15 - y / h * 0.85, P4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; b.box('concrete', x, y0 + 0.2, z, 2.8, 0.4, 2.8);
  const bar = (p: THREE.Vector3, q: THREE.Vector3, t: number) => { const d = q.clone().sub(p), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), 'YXZ'), m = p.clone().add(q).multiplyScalar(0.5); b.cyl('steelRound', m.x, m.y, m.z, t, d.length(), [e.x, e.y, e.z], t, 5); }, V = (k: number, y: number) => new THREE.Vector3(x + P4[k][0] * r(y), y0 + 0.4 + y, z + P4[k][1] * r(y));
  for (let k = 0; k < 4; k++) { bar(V(k, 0), V(k, h), 0.08); for (let i = 0; i < 8; i++) { const a = i * 3, n = (k + 1) % 4; bar(V(k, a), V(n, a + 3), 0.04); bar(V(k, a + 3), V(n, a + 3), 0.035); } }
  for (const [y, w] of [[17, 7], [20.5, 5.4], [23.6, 3.6]]) { b.box('steelRound', x, y0 + y, z, 0.16, 0.16, w); for (const s of [-1, 1]) b.cyl('white', x, y0 + y - 0.45, z + s * (w / 2 - 0.2), 0.07, 0.75); } b.sphere('lampR', x, y0 + h + 0.7, z, 0.22);
}
/** Машинный зал снаружи: кирпич, высокие окна, ворота, трубы водоводов */
function house(b: Build) {
  const [x, z] = [1445, -260.6], f = z + 4.8;
  b.box('concrete', x, 0.3, z, 17.4, 0.8, 10).box('creamOut', x, 3.4, z, 17, 5.6, 9.6).box('concrete', x, 6.35, z, 17.8, 0.3, 10.4).box('teal', x, 6.05, f + 0.1, 17.4, 0.3, 0.14);
  for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) { const wx = x - 6.9 + i * 2.76; b.box('dark', wx, 3.4, f + 0.02, 1.5, 3.4, 0.06); b.box('pane', wx, 3.4, f + 0.045, 1.36, 3.26, 0.03); for (const k of [-0.68, 0, 0.68]) b.box('teal', wx + k, 3.4, f + 0.08, 0.06, 3.3, 0.05); for (const k of [-1.6, -0.5, 0.6, 1.66]) b.box('teal', wx, 3.4 + k, f + 0.08, 1.4, 0.06, 0.05); }
  for (const dz of [-4.4, 0, 4.4]) b.box('concrete', x - 8.6, 3.2, z + dz, 0.4, 6, 0.7); for (const dz of [-2.2, 2.2]) { b.box('dark', x - 8.52, 3.4, z + dz, 0.06, 3.4, 2); b.box('pane', x - 8.56, 3.4, z + dz, 0.03, 3.26, 1.86); for (const k of [-0.93, -0.31, 0.31, 0.93]) b.box('teal', x - 8.6, 3.4, z + dz + k, 0.05, 3.3, 0.06); for (const k of [-1.6, -0.5, 0.6, 1.66]) b.box('teal', x - 8.6, 3.4 + k, z + dz, 0.05, 0.06, 1.9); }
  b.box('steelRound', 1445, 1.6, f + 0.06, 3.4, 3.2, 0.12).box('concrete', 1445, 3.35, f + 0.2, 4.2, 0.3, 0.6); for (const s of [-1, 1]) { b.box('teal', 1445 + s * 0.84, 1.55, f + 0.14, 1.56, 2.9, 0.06); b.box('steelRound', 1445 + s * 0.2, 1.4, f + 0.22, 0.06, 0.5, 0.08); b.box('concrete', 1445 + s * 1.95, 1.7, f + 0.15, 0.3, 3.4, 0.4); }
  b.box('dark', 1442.6, 3.1, f + 0.18, 0.4, 0.2, 0.2).box('lamp', 1442.6, 2.98, f + 0.2, 0.32, 0.05, 0.16).box('dark', 1447.4, 3.1, f + 0.18, 0.4, 0.2, 0.2).box('lamp', 1447.4, 2.98, f + 0.2, 0.32, 0.05, 0.16);
  for (const dz of [-3, 0, 3]) { b.cyl('rust', 1454.6, 3, z + dz, 0.9, 3.4, [0, 0, H]); b.torus('steelRound', 1453.7, 3, z + dz, 0.95, 0.1, [0, H, 0]); }
  for (const s of [-5, 5]) { b.cyl('concrete', x + s, 7.1, z, 0.5, 1.4).cyl('dark', x + s, 7.86, z, 0.62, 0.12); }
}
function yard(b: Build) {
  for (const [x, z, w, d] of YARD14.fence) { const X = w > d, L = X ? w : d, n = Math.ceil(L / 2.4); for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * L, px = x + (X ? a : 0), pz = z + (X ? 0 : a), g = terrainAt(px, pz); b.cyl('steelRound', px, g + 1.25, pz, 0.045, 2.6); } for (const y of [0.15, 1.25, 2.4]) b.box('steelRound', x, terrainAt(x, z) + y, z, X ? L : 0.04, 0.04, X ? 0.04 : L); }
  for (const [x, z, w, d] of YARD14.bags) { const X = w > d, L = X ? w : d; for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - (r % 2); i++) { const a = (i + 0.5 + (r % 2) * 0.5) / 6 - 0.5; const g = new THREE.SphereGeometry(0.5, 12, 8); g.scale(X ? 0.68 : 0.86 - r * 0.08, 0.4, X ? 0.86 - r * 0.08 : 0.68); b.add('burlap', g, [x + (X ? a * L : (hash(i, r) - 0.5) * 0.1), 0.17 + r * 0.33, z + (X ? (hash(i, r) - 0.5) * 0.1 : a * L)], [0, (hash(r, i) - 0.5) * 0.2, 0]); } }
  for (const [x, z] of YARD14.trans) { const o = on(b, x, z, 0); o.box('concrete', 0, 0.15, 0, 2.6, 0.3, 2).box('digger', 0, 1.2, 0, 1.7, 1.8, 1.2); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) o.box('steelRound', -0.7 + i * 0.28, 1.15, s * 0.78, 0.07, 1.5, 0.36); for (const i of [-0.5, 0, 0.5]) o.cyl('white', i, 2.35, 0, 0.09, 0.5).cyl('copper', i, 2.65, 0, 0.03, 0.14); }
  for (const x of [1429.2, 1434.8]) { b.box('concrete', x, 1.5, -232, 0.5, 3, 0.5).box('hazard', x, 0.6, -231.72, 0.5, 0.5, 0.05); } b.box('steelRound', 1432, 3.1, -232, 6.1, 0.24, 0.2);
  // клочок живой земли: грядка, полив от настольного образца
  const [gx, gz] = DAM.green; b.cyl('soil', gx, 0.02, gz, 1.9, 0.08); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 1.7; b.sprout(gx + Math.cos(a) * r, 0.05, gz + Math.sin(a) * r, 0.16 + hash(i, 1) * 0.2, undefined, 4); } b.cyl('glass', gx + 1.5, 0.75, gz - 1, 0.2, 0.7).cyl('steelRound', gx + 1.5, 0.2, gz - 1, 0.26, 0.4).cyl('copper', gx + 1.5, 1.15, gz - 1, 0.22, 0.1);
  for (const [x, z, r] of [[1431, -238, 1], [1440, -243, 1.3], [1446, -251, 0.9]]) b.stain(x, 0.02, z, r);
  // колея от трактора Синдиката и провода к зданию
  const wires = [1423.4, 1424].map((x, i) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(([[x, 2.7, i ? -236 : -249.6], [x + 6, 3.6, -250], [1439 + i * 2, 5.6, -255.7]] as [number, number, number][]).map(p => new THREE.Vector3(...p))), 16, 0.02, 5)); for (const g of wires) b.add('dark', g, [0, 0, 0]);
}
/** Лагерь Веры: палатка, стол с картой, костёр ей разводить некогда */
function camp(b: Build) {
  const t = on(b, 1433.8, -209.6, PI), q = on(b, 1435.6, -212, 0), c = on(b, 1425.4, -210, 0.04);
  for (const s of [-1, 1]) t.box('burlap', s * 0.68, 0.95, 0, 0.05, 2.25, 2.3, [0, 0, s * 0.66]); t.box('burlap', 0, 0.8, -1.12, 1.5, 1.5, 0.04).cyl('wood', 0, 0.95, 1.1, 0.04, 1.9).box('homeLime', 0, 0.16, 0, 1, 0.14, 1.9);
  q.box('wood', 0, 0.74, 0, 1.8, 0.07, 0.8); for (const [x, z] of [[-0.8, -0.3], [0.8, -0.3], [-0.8, 0.3], [0.8, 0.3]]) q.box('wood', x, 0.36, z, 0.07, 0.72, 0.07); q.box('homeLime', -0.2, 0.785, 0, 0.9, 0.01, 0.6, [0, 0.1, 0]).cyl('white', 0.55, 0.83, 0.1, 0.045, 0.1).box('dark', 0.6, 0.85, -0.2, 0.3, 0.16, 0.22);
  c.box('wood', -0.5, 0.35, 0, 1.1, 0.7, 0.8).box('wood', 0.6, 0.3, 0.1, 0.9, 0.6, 0.7, [0, 0.15, 0]).box('digger', -0.5, 0.95, 0, 0.7, 0.5, 0.5);
}
const mkWall = (b: Build) => { b.dusty = true; wall(b); pylon(b); }, mkHouse = (b: Build) => { b.dusty = true; house(b); }, mkYard = (b: Build) => { b.dusty = true; yard(b); }, mkCamp = (b: Build) => { b.dusty = true; camp(b); };
const CRATES: P[] = YARD14.crates.map(([x, z], i) => [x, z, i * 0.3, 1.3]), ROCKS14: P[] = [[1418, -226, 0.4, 1.2], [1448, -228, 2, 0.9], [1451.5, -252.5, 1, 0.5], [1424, -205, 3, 1], [1440, -207, 1.7, 0.8]], BUSH14: P[] = [[1420.8, -222, 0, 1], [1441, -222, 1, 1.2], [1437, -206, 2, 1], [1450, -234, 3, 0.8]];

/** Берега водохранилища: пологая гряда, крупная сетка */
function Banks() {
  const geo = useMemo(() => {
    const nx = 36, nz = 40, x0 = 1452, x1 = 1640, z0 = -392, z1 = -216, pos: number[] = [], uv: number[] = [], idx: number[] = [], S = THREE.MathUtils.smoothstep;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, out = Math.max(-352 - z, z + 259, x - 1600), n = Math.sin(x * 0.21 + z * 0.13) + Math.sin(z * 0.31 - x * 0.17) * 0.6, base = x < 1480 ? terrainAt(x, z) : 2;
      const y = out < -2 ? -4 : 5 + S(out, -2, 5) * 5.4 + n * 0.7, near = z > -259 ? S(x, 1480, 1488) : S(x, 1466, 1472), far = S(Math.max(z + 232, -376 - z), 0, 16); pos.push(x, THREE.MathUtils.lerp(base - 0.6, y, near) * (1 - far) - far * 1.5, z); uv.push(x / 4, z / 4);
      if (i < nx && j < nz) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }, []);
  return <mesh geometry={geo} material={pbr('dry_ground_rocks', 3, { proj: true, color: PAL.sand })} receiveShadow raycast={noRay} />;
}
/** Струи: полосы, бегущие вниз. Цвет — ржавый, пока ЖИВИЦА не прочистила трубы, потом прозрачно-бирюзовый */
const fallMat = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d')!; for (let i = 0; i < 150; i++) { g.fillStyle = `rgba(255,255,255,${0.12 + hash(i, 1) * 0.4})`; g.fillRect(hash(i, 2) * 64, hash(i, 3) * 256, 1 + hash(i, 4) * 3, 20 + hash(i, 5) * 70); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
  return stdMat({ map: t, color: PAL.rust, transparent: true, opacity: 0.9, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }); };
const RUSTY = new THREE.Color(PAL.rust), CLEAN = new THREE.Color(PAL.lampCold);
const RESERVOIR: [number, number, number, number, number] = [1466, 1610, -358, -254, 7.4];
function Waters() {
  const falls = useRef<THREE.Group>(null!), m = useMemo(fallMat, []), k = useRef(flag('m14_done') ? 1 : 0);
  const curve = useMemo(() => { const g = new THREE.PlaneGeometry(4.2, 1, 1, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i); p.setXYZ(i, p.getX(i), 6.6 - t * t * 7.3, 0.2 + t * 2.6); } g.computeVertexNormals(); return g; }, []);
  useFrame((_, dt) => { const w = flag('m14_water'); falls.current.visible = w; if (!w) { k.current = 0; return; } k.current = Math.min(1, k.current + dt / 50); m.color.lerpColors(RUSTY, CLEAN, k.current); m.map!.offset.y += dt * 0.9; });
  return <><Water area={RESERVOIR} />
    <group ref={falls}>{[-294, -300, -306].map(z => <group key={z}><mesh position={[W.x0, 0, z]} rotation-y={-H} geometry={curve} material={m} raycast={noRay} /><mesh position={[W.x0 - 3.2, -0.42, z]} rotation-x={-H} raycast={noRay}><circleGeometry args={[2.8, 20]} /><meshStandardMaterial color={PAL.cream} transparent opacity={0.35} depthWrite={false} /></mesh></group>)}</group></>;
}
/** Два робота Директора у ворот: приехали, если солнце «Прогресса» пощадили */
const SENTRY: Record<string, string> = { Main: PAL.cream, Main2: PAL.navy, Edge: PAL.mustard, LightGrey: PAL.steel, Grey: PAL.concreteDark, Eye: PAL.amber };
function Sentry({ x, z, yaw }: { x: number; z: number; yaw: number }) {
  const [m, set] = useState<{ o: THREE.Object3D; mix: THREE.AnimationMixer } | null>(null);
  useEffect(() => { let off = false; void loadGLTF('robots/robot_gunner.glb').then(g => {
    if (off) return; const o = SkeletonUtils.clone(g.scene), mix = new THREE.AnimationMixer(o), clip = g.animations.find(a => a.name.endsWith('Idle')) ?? g.animations[0]; if (clip) { mix.clipAction(clip).play(); mix.update(0); }
    o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o, true), k = 1.95 / (box.max.y - box.min.y); o.scale.setScalar(k); o.position.y = -box.min.y * k;
    o.traverse(q => { const e = q as THREE.Mesh; if (!e.isMesh) return; const one = (a: THREE.Material) => { const c = (a as THREE.MeshStandardMaterial).clone(); if (SENTRY[c.name]) c.color.set(SENTRY[c.name]); c.roughness = 0.5; return c; }; e.material = Array.isArray(e.material) ? e.material.map(one) : one(e.material); e.castShadow = true; e.frustumCulled = false; e.raycast = noRay; });
    set({ o, mix }); }); return () => { off = true; }; }, []);
  useFrame((_, dt) => { if (m && Math.hypot(net.me.x - x, net.me.z - z) < 60) m.mix.update(dt); });
  return m ? <group position={[x, terrainAt(x, z), z]} rotation-y={yaw}><primitive object={m.o} /></group> : null;
}
const TAPS = (b: Build) => { b.dusty = true; for (const t of TAPS14) { const o = on(b, t.x, t.z - 0.7, 0); o.box('concrete', 0, 0.12, 0.2, 1.4, 0.24, 1.2).cyl('digger', 0, 0.8, 0, 0.13, 1.2).cyl('digger', 0, 1.42, 0, 0.17, 0.1).cyl('steelRound', 0, 1.1, 0.24, 0.035, 0.4, [H, 0, 0]).box('steelRound', 0.24, 1.25, 0, 0.5, 0.05, 0.05, [0, 0, 0.4]).cyl('steelRound', 0, 0.4, 0.46, 0.17, 0.3).cyl('water', 0, 0.53, 0.46, 0.15, 0.02); } };
const PEOPLE = new Set(M14_DWELLERS.map(d => d.id));

/** Плотина и двор на поверхности; колонки в посёлках — после пуска */
export function SurfaceDam() {
  const sun = useRef<THREE.Group>(null!), taps = useRef<THREE.Group>(null!), sign = { bg: PAL.cream, ink: PAL.navy, edge: PAL.teal };
  useFrame(() => { sun.current.visible = flag('m14_a_sun') && flag('m13_done') && !flag('m14_done'); taps.current.visible = flag('m14_done'); });
  return <group name="dam"><Static make={mkWall} /><Static make={mkHouse} /><Static make={mkYard} /><Static make={mkCamp} /><Banks /><Waters />
    <group ref={sun}><Sentry x={1427.6} z={-230} yaw={0.2} /><Sentry x={1436.4} z={-230} yaw={-0.2} /></group><group ref={taps}><Static make={TAPS} /></group>
    <Inst name="wooden_military_crate" list={CRATES} /><Inst name="namaqualand_boulder_05" list={ROCKS14} /><Inst name="shrub_02" list={BUSH14} />
    <VaultSign text="ГЭС «ЯСНОЕ»" pos={[1445, 5.1, -255.66]} w={5} h={0.8} {...sign} /><VaultSign text="ВХОД ТОЛЬКО С ХОРОШИМ НАСТРОЕНИЕМ" pos={[1432, 3.26, -231.88]} w={5} h={0.36} {...sign} />
    <Stencil text="ЯСНОЕ" pos={[W.x0 - 0.06, 6.4, -281.8]} rot={[0, -H, 0]} w={7.6} h={2.4} color={PAL.cream} /></group>;
}

// ——— машинный зал ———
function shell(b: Build) {
  const c = (HALL13.x0 + HALL13.x1) / 2; b.box('tile', c, -0.05, 0, 40, 0.1, 24).box('white', c, 9.1, 0, 40.5, 0.2, 24.5); for (let i = 0; i < 9; i++) b.box('teal', HALL13.x0 + 2 + i * 4.5, 8.8, 0, 0.3, 0.4, 24);
  for (const s of [-1, 1]) { b.box('homeLime', c, 5.4, s * 12, 40.5, 7.2, 0.5).box('teal', c, 0.9, s * 12, 40.5, 1.8, 0.54).box('dark', c, 1.84, s * 11.74, 40, 0.06, 0.06); for (let i = 0; i < 9; i++) b.box('homeLime', HALL13.x0 + 2 + i * 4.5, 4.5, s * 11.6, 0.6, 9, 0.4); }
  for (const x of [HALL13.x0, HALL13.x1]) b.box('homeLime', x, 5.4, 0, 0.5, 7.2, 24.5).box('teal', x, 0.9, 0, 0.54, 1.8, 24.5);
  for (let i = 0; i < 8; i++) { const x = HALL13.x0 + 4.2 + i * 4.5; b.box('dark', x, 6, -11.72, 3, 3.6, 0.06).box('pane', x, 6, -11.69, 2.8, 3.4, 0.03); for (const k of [-1.4, -0.47, 0.47, 1.4]) b.box('teal', x + k, 6, -11.65, 0.07, 3.5, 0.06); for (const k of [-0.85, 0.85]) b.box('teal', x, 6 + k, -11.65, 2.9, 0.07, 0.06); }
  for (const s of [-1, 1]) b.box('digger', c, 7.6, s * 11.1, 40, 0.4, 0.3); b.box('digger', 4319, 7.95, 0, 0.7, 0.6, 22.4).box('digger', 4321, 7.95, 0, 0.7, 0.6, 22.4).box('dark', 4320, 8.2, 4, 2, 0.7, 1.6).cyl('steelRound', 4320, 6.4, 4, 0.03, 3).torus('steelRound', 4320, 4.8, 4, 0.16, 0.05);
  for (let i = 0; i < 6; i++) { const x = 4304 + i * 6.4; for (const z of [-5, 5]) b.cyl('dark', x, 8.4, z, 0.02, 1.2).cyl('teal', x, 7.72, z, 0.42, 0.24, undefined, 0.12).cyl('lamp', x, 7.58, z, 0.2, 0.05); }
  // ворота внутрь, нижняя галерея
  b.box('steelRound', 4300.32, 1.6, 0, 0.14, 3.2, 3.4); for (const s of [-1, 1]) b.box('teal', 4300.42, 1.55, s * 0.84, 0.08, 2.9, 1.56); b.box('dark', 4302.4, 1.2, 11.72, 2.2, 2.4, 0.08).box('hazard', 4302.4, 2.5, 11.7, 2.4, 0.2, 0.1); for (let i = 0; i < 7; i++) b.box('steelRound', 4301.5 + i * 0.3, 1.2, 11.64, 0.05, 2.3, 0.05);
}
function machines(b: Build) {
  for (const [x, z] of TURBINES14) {
    b.cyl('concrete', x, 0.25, z, 2.75, 0.5, undefined, 2.75, 40).cyl('teal', x, 1.2, z, 2.3, 1.5, undefined, 2.1, 40).cyl('steelRound', x, 2, z, 2.2, 0.16, undefined, 2.2, 40).cyl('teal', x, 2.4, z, 1.4, 0.7, undefined, 1.1, 32).sphere('gold', x, 2.8, z, 0.42).torus('gold', x, 1.96, z, 2.24, 0.06, [H, 0, 0]);
    for (let i = 0; i < 16; i++) { const a = i * PI / 8; b.box('dark', x + Math.cos(a) * 2.25, 1.2, z + Math.sin(a) * 2.25, 0.05, 0.9, 0.4, [0, -a, 0]); b.cyl('steelRound', x + Math.cos(a) * 2.55, 0.54, z + Math.sin(a) * 2.55, 0.06, 0.1); }
    b.cyl('pipe', x, 0.7, z - 4.4, 0.75, 4.2, [H, 0, 0]).torus('steelRound', x, 0.7, z - 2.7, 0.8, 0.1); b.box('hazard', x, 0.01, z + 3.2, 5.6, 0.02, 0.3);
  }
  VALVES14.forEach(v => { b.cyl('pipe', v.x, 1.6, v.z + 1.1, 0.5, 3.2).cyl('pipe', v.x, 3.6, v.z + 1.1, 0.5, 1.2).torus('steelRound', v.x, 3.1, v.z + 1.1, 0.55, 0.09, [H, 0, 0]).torus('steelRound', v.x, 0.5, v.z + 1.1, 0.55, 0.09, [H, 0, 0]).cyl('steelRound', v.x, 1.2, v.z + 0.5, 0.06, 0.6, [H, 0, 0]).box('white', v.x, 2.55, v.z + 0.56, 0.9, 0.3, 0.05); });
  for (const [x, z] of BURST14) { const s = z < 0 ? -1 : 1; b.cyl('rust', x, 1, z + s * 1, 0.34, 2).cyl('rust', x, 4.5, z + s * 1.05, 0.2, 5.2).torus('steelRound', x, 1.7, z + s * 1, 0.4, 0.08, [H, 0, 0]).cyl('steelRound', x, 1.15, z + s * 0.55, 0.05, 0.5, [H, 0, 0]); }
  // трубы: водоводы под потолком к ЖИВИЦЕ
  b.pipe('pipe', 4306, 11.1, 4336, 11.1, 4.2, 0.4); b.pipe('copper', 4302, -11.2, 4338, -11.2, 3.5, 0.1); b.pipe('pipe', 4334, 11, 4334, 0, 5.4, 0.34);
  // ЖИВИЦА: постамент, три стеклянные колонны, корона, ящики управления
  const [x, z] = HALL13.core; b.box('white', x, 0.35, z, 5.4, 0.7, 7.6).box('teal', x, 0.78, z, 5.2, 0.16, 7.4).box('white', x + 1.2, 3.2, z, 2.4, 5, 7).box('teal', x + 1.2, 5.8, z, 2.7, 0.3, 7.3).box('gold', x - 0.06, 5.2, z, 0.06, 0.1, 6.8).box('gold', x - 0.06, 1.2, z, 0.06, 0.1, 6.8);
  for (const s of SOCKETS14) { b.cyl('steelRound', x - 1.1, 1, s.z, 0.86, 0.36, undefined, 0.8, 32).cyl('steelRound', x - 1.1, 5.1, s.z, 0.8, 0.4, undefined, 0.86, 32).cyl('copper', x - 1.1, 5.7, s.z, 0.18, 1).box('dark', x - 2.5, 1.15, s.z, 0.5, 0.7, 0.9).box('steelRound', x - 2.5, 1.52, s.z, 0.56, 0.06, 0.96); }
  // пульт с часами, вокруг — рабочие мелочи тех, кто ушёл на обед
  const [px, pz] = [HALL13.console[0] + 1.6, HALL13.console[1]]; b.box('teal', px, 0.5, pz, 1.2, 1, 4).box('steelRound', px - 0.15, 1.06, pz, 1.1, 0.12, 4, [0, 0, 0.18]).box('teal', px + 0.45, 1.8, pz, 0.3, 1.6, 4); for (let i = 0; i < 30; i++) b.box((['amber', 'lampG', 'red', 'white'] as const)[i % 4], px - 0.5 + (i % 3) * 0.22, 1.12 + (i % 3) * 0.04, pz - 1.8 + (i / 30) * 3.6, 0.07, 0.05, 0.07); for (let i = 0; i < 5; i++) b.cyl('homeLime', px + 0.29, 2.1, pz + 0.2 + i * 0.36, 0.15, 0.03, [0, 0, H], 0.15, 20);
  for (const [x, z, w, d] of [[4313, 3.6, 1.8, 1.2], [4327.6, 4.6, 1.8, 1]]) b.box('wood', x, 0.78, z, w, 0.08, d).box('teal', x, 0.38, z, w - 0.2, 0.74, d - 0.2); b.cyl('white', 4312.6, 0.88, 3.5, 0.045, 0.1).box('homeLime', 4313.3, 0.83, 3.6, 0.4, 0.02, 0.3, [0, 0.3, 0]).box('burlap', 4327.4, 0.9, 4.6, 0.35, 0.14, 0.22).cyl('white', 4328, 0.88, 4.5, 0.045, 0.1); b.box('teal', 4321.4, 0.5, 3.2, 1.2, 1, 1.8);
}
const mkShell = (b: Build) => { b.fresh = true; shell(b); }, mkMach = (b: Build) => { b.fresh = true; machines(b); };
const CARTS: P[] = [[4304.6, 6.4, 0.4, 1], [4321, -10.4, H, 1]], CHEST: P[] = [[4313, -10.6, 0, 1], [4329.4, 10.8, PI, 1]], SHELF14: P[] = [[4338.8, 2.4, -H, 1], [4338.8, -10.4, -H, 1]], TRUCK: P[] = [[4329, -10.6, 0.3, 1]], POT14: P[] = [[4301.4, 3.4, 0, 1.2], [4338.4, 4.4, 1, 1.1]];
const CHAIRS14: P[] = [[4313, 4.8, PI], [4327.6, 5.8, PI]], EXT: P[] = [[4316, 11.4, PI, 1.2, 1.2], [4301, -7, H, 1.2, 1.2]];
/** Столкновения для камеры: стены, потолок и станки */
function Col13() {
  const ms = useMemo(() => { const mat = basicMat({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; }; return [...HALL13_BOXES.map(b => add(b.x, b.h / 2, b.z, b.w, b.h, b.d)), add(4320, 9.1, 0, 41, 0.2, 25), add(4320, -0.1, 0, 41, 0.2, 25)]; }, []);
  return <group name="colliders13">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
/** Всё подвижное: колёса вентилей, стрелки, пар, части машины, вода в колоннах, часы, турбины */
function Live13() {
  const needles = useRef<(THREE.Mesh | null)[]>([]), wheels = useRef<(THREE.Group | null)[]>([]), parts = useRef<(THREE.Mesh | null)[]>([]), rotors = useRef<(THREE.Group | null)[]>([]), steam = useRef<(THREE.Group | null)[]>([]), hm = useRef<THREE.Mesh>(null!), mm = useRef<THREE.Mesh>(null!), started = useRef(0), clean = useRef(flag('m14_done') ? 1 : 0);
  const mats = useMemo(() => ({ water: stdMat({ color: PAL.rust, emissive: PAL.rust, emissiveIntensity: 0.35, transparent: true, opacity: 0.75, roughness: 0.1 }), glass: stdMat({ color: PAL.lampCold, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }), steam: stdMat({ color: PAL.cream, transparent: true, opacity: 0.22, depthWrite: false }),
    p: [PAL.amber, PAL.neonTeal, PAL.radGreen].map(c => stdMat({ color: c, emissive: c, emissiveIntensity: 1.3 })), red: stdMat({ color: PAL.coral, metalness: 0.3, roughness: 0.5 }), face: stdMat({ color: PAL.cream, emissive: PAL.lampSoft, emissiveIntensity: 0.35 }), ink: stdMat({ color: PAL.rustDark }) }), []);
  const wheel = useMemo(() => new THREE.TorusGeometry(0.34, 0.035, 8, 28), []), spoke = useMemo(() => new THREE.BoxGeometry(0.64, 0.04, 0.04), []), [cx] = HALL13.core;
  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime, f = net.quest.flags, n = f.m14_valves ? 3 : Math.max(0, num('m14_valve_n')), run = !!f.m14_water;
    VALVES14.forEach((_, i) => { const k = ORDER14.indexOf(i), open = k < n, nd = needles.current[i], w = wheels.current[i]; if (nd) nd.rotation.z = open ? -0.9 : k === n && f.m14_hall ? 0.9 + Math.sin(t * 23) * 0.22 + Math.sin(t * 37) * 0.12 : 2; if (w) w.rotation.z = THREE.MathUtils.damp(w.rotation.z, open ? 5 : 0, 2, dt); });
    parts.current.forEach((p, i) => { if (p) { p.visible = !!f[SOCKETS14[i].flag]; p.rotation.y = t * 0.6; } }); mats.p.forEach((m, i) => { m.emissiveIntensity = 1 + Math.sin(t * 2 + i) * 0.4; });
    clean.current = run ? Math.min(1, clean.current + dt / 45) : 0; mats.water.color.lerpColors(RUSTY, CLEAN, clean.current); mats.water.emissive.copy(mats.water.color); mats.water.opacity = f.m14_valves ? 0.75 : 0;
    rotors.current.forEach((r, i) => { if (r) r.rotation.y += dt * (run ? 5 : f.m14_valves ? 0.6 : 0) * (i % 2 ? -1 : 1); });
    steam.current.forEach((g, i) => { if (!g) return; g.visible = !!f.m14_burst && num('m14_lever') !== i; g.children.forEach((c, k) => { const a = (t * 0.9 + k / 7) % 1; c.position.set(Math.sin(k * 2.1 + t) * a * 0.7, 1.7 + a * 2.6, (i ? -1 : 1) * a * 1.5); c.scale.setScalar(0.2 + a * 0.8); }); });
    if (run && !started.current) started.current = f.m14_done ? -1 : t; const mins = 9 * 60 + 47 + (started.current > 0 ? Math.min(133, (t - started.current) * 9) : run ? 133 : 0); hm.current.rotation.x = mins / 720 * PI * 2; mm.current.rotation.x = mins / 60 * PI * 2;
    const l = lampOf('core13'); if (l) l.intensity = run ? 16 : f.m14_part3 ? 10 + Math.sin(t * 9) * 4 : 4;
  });
  const px = HALL13.console[0] + 1.6, pz = HALL13.console[1];
  return <>{VALVES14.map((v, i) => <group key={i}><group ref={r => { wheels.current[i] = r; }} position={[v.x, 1.2, v.z + 0.18]}><mesh geometry={wheel} material={mats.red} castShadow raycast={noRay} />{[0, H].map(a => <mesh key={a} geometry={spoke} rotation-z={a} material={mats.red} raycast={noRay} />)}</group>
      <group position={[v.x, 2, v.z + 0.5]} rotation-y={PI}><mesh material={mats.face} raycast={noRay}><circleGeometry args={[0.28, 28]} /></mesh><mesh ref={r => { needles.current[i] = r; }} position-z={0.02} raycast={noRay} material={mats.ink}><boxGeometry args={[0.03, 0.42, 0.01]} /></mesh></group></group>)}
    {BURST14.map(([x, z], i) => { const s = i ? 1 : -1; return <group key={i}><group position={[x, 1.15, z + s * 0.28]}><mesh geometry={wheel} material={mats.red} raycast={noRay} /><mesh geometry={spoke} material={mats.red} raycast={noRay} /></group><group ref={r => { steam.current[i] = r; }} position={[x, 0, z + s * 0.6]}>{Array.from({ length: 7 }, (_, k) => <mesh key={k} material={mats.steam} raycast={noRay}><icosahedronGeometry args={[0.6, 2]} /></mesh>)}</group></group>; })}
    {SOCKETS14.map((s, i) => <group key={i}><mesh position={[cx - 1.1, 3.05, s.z]} material={mats.glass} raycast={noRay}><cylinderGeometry args={[0.74, 0.74, 3.8, 32, 1, true]} /></mesh><mesh position={[cx - 1.1, 3.05, s.z]} material={mats.water} raycast={noRay}><cylinderGeometry args={[0.62, 0.62, 3.7, 28]} /></mesh>
      <mesh ref={r => { parts.current[i] = r; }} position={[cx - 2.5, 1.85, s.z]} material={mats.p[i]} raycast={noRay}>{i === 0 ? <cylinderGeometry args={[0.13, 0.13, 0.55, 20]} /> : i === 1 ? <torusGeometry args={[0.2, 0.07, 12, 28]} /> : <icosahedronGeometry args={[0.24, 1]} />}</mesh></group>)}
    {TURBINES14.map(([x, z], i) => <group key={i} ref={r => { rotors.current[i] = r; }} position={[x, 3.1, z]}>{[0, PI / 3, 2 * PI / 3].map(a => <mesh key={a} rotation-y={a} material={mats.red} raycast={noRay}><boxGeometry args={[1.7, 0.08, 0.16]} /></mesh>)}</group>)}
    <group position={[px + 0.29, 2.1, pz - 1.2]}><mesh rotation-y={-H} material={mats.face} raycast={noRay}><circleGeometry args={[0.42, 32]} /></mesh>{[hm, mm].map((r, i) => <mesh key={i} ref={r} position-x={-0.015 - i * 0.01} raycast={noRay} material={mats.ink}><boxGeometry args={[0.008, i ? 0.62 : 0.42, i ? 0.025 : 0.045]} /></mesh>)}</group></>;
}
function Person13({ n }: { n: Npc }) {
  const [on1, set] = useState(false), look = () => (!n.show || flagOn(n.show)) && (!n.gone || !flagOn(n.gone)); useFrame(() => { const v = look(); if (v !== on1) set(v); }); return on1 ? <SNpc n={n} /> : null;
}
export function Hall13() {
  const people = useMemo(() => NPCS.filter(n => PEOPLE.has(n.id) && n.x > 4290), []), sign = { bg: PAL.cream, ink: PAL.navy, edge: PAL.teal };
  return <group name="hall13"><Static make={mkShell} /><Static make={mkMach} /><Live13 /><Col13 />{people.map(n => <Person13 key={n.id} n={n} />)}<Inst name="tool_cart" list={CARTS} /><Inst name="metal_tool_chest" list={CHEST} /><Inst name="steel_frame_shelves_03" list={SHELF14} /><Inst name="hand_truck" list={TRUCK} /><Inst name="potted_plant_02" list={POT14} /><Inst name="dining_chair_02" list={CHAIRS14} /><Inst name="korean_fire_extinguisher_01" list={EXT} />
    {VALVES14.map((v, i) => <group key={i}><VaultSign text={v.name.toUpperCase()} pos={[v.x, 2.55, v.z + 0.52]} rot={PI} w={1.5} h={0.24} {...sign} /></group>)}
    <VaultSign text="ЖИВИЦА" pos={[HALL13.core[0] - 0.1, 6.5, HALL13.core[1]]} rot={-H} w={4.4} h={0.8} {...sign} />{SOCKETS14.map(s => <VaultSign key={s.name} text={s.name.toUpperCase()} pos={[HALL13.core[0] - 2.78, 1.2, s.z]} rot={-H} w={0.86} h={0.16} {...sign} />)}
    <VaultSign text="НИЖНЯЯ ГАЛЕРЕЯ" pos={[4302.4, 2.85, 11.7]} rot={PI} w={2.2} h={0.28} {...sign} /><Poster pos={[4306, 2.6, -11.38]} rot={0} kind={1} s={1.3} /></group>;
}
