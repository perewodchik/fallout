// Вход в Убежище 67 со стороны пустоши: бетонный портал в скале, короткая штольня и закрытая круглая дверь с номером.
// Столкновения — четыре коробки 'rock' в packages/shared/src/surface.ts; здесь только вид.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GATE67, GATE_ROCKS, noise2, wildRng } from '@db/shared';
import { Static, Stencil, type Build } from './Vault';
import { makePlug, makePortal } from './VaultDoor';
import { rockGeo, rockMat } from './Wasteland';

// всё ниже нарисовано в своих осях (штольня на x = 500, порог на z = 161,4), на место ставит общая группа: GATE67 в anchors.ts
const X = 500, Z0 = 161.4, Z1 = 169.2, W = 7.8, H = 5.9, Q = Math.PI / 2;
export const isGateRock = (b: { x: number; z: number }) => GATE_ROCKS.some(g => g.x === b.x && g.z === b.z);

/** Сечение штольни: стены и плоский свод со скошенными углами */
const arch = (w: number, h: number, c: number): [number, number][] => [[-w / 2, -0.4], [-w / 2, h - c], [-w / 2 + c, h], [w / 2 - c, h], [w / 2, h - c], [w / 2, -0.4]];
function frame(inner: [number, number][], outer: [number, number][], depth: number) {
  const s = new THREE.Shape(outer.map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path(inner.map(p => new THREE.Vector2(...p))));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) / 2, t.getY(i) / 2); return g;
}
function makeTunnel(b: Build) {
  const L = Z1 - Z0;
  // портал: толстая бетонная рама, выступает из скалы; над ней — козырёк с водостоком
  b.add('concrete', frame(arch(W - 0.5, H - 0.25, 1.3), arch(W + 2.6, H + 1.5, 1.7), 1.1), [X, 0, Z0 - 0.5]);
  b.add('rib', frame(arch(W - 0.62, H - 0.31, 1.3), arch(W - 0.1, H, 1.35), 0.34), [X, 0, Z0 - 0.62]);
  b.box('concrete', X, H + 1.62, Z0 + 0.1, W + 3.2, 0.28, 2); b.box('rib', X, H + 1.44, Z0 - 0.86, W + 3.2, 0.12, 0.14);
  // обшивка штольни: стены, скосы, потолок, пол
  for (const s of [-1, 1]) {
    b.box('slab', X + s * (W / 2 + 0.15), 2.2, (Z0 + Z1) / 2, 0.3, 5, L); b.box('slab', X + s * (W / 2 - 0.6), H - 0.6, (Z0 + Z1) / 2, 0.3, 2.1, L, [0, 0, s * Math.PI / 4]);
    b.box('hazard', X + s * (W / 2 - 0.02), 1.05, (Z0 + Z1) / 2, 0.03, 0.22, L); b.box('dark', X + s * (W / 2 - 0.04), 0.12, (Z0 + Z1) / 2, 0.08, 0.24, L);
    for (let i = 0; i < 3; i++) b.cyl('steel', X + s * (W / 2 - 0.16), 3.1 + i * 0.24, (Z0 + Z1) / 2, 0.06 + (i === 1 ? 0.03 : 0), L, [Q, 0, 0]);
    // подпорные стенки, расходятся наружу и держат осыпь
    b.box('concrete', X + s * (W / 2 + 3.1), 1.35, Z0 - 1.5, 3.9, 2.7, 0.55, [0, s * 0.6, 0]); b.box('rib', X + s * (W / 2 + 3.1), 2.74, Z0 - 1.5, 4.05, 0.14, 0.72, [0, s * 0.6, 0]);
    b.box('concrete', X + s * (W / 2 + 0.55), 0.5, Z0 - 1.6, 0.6, 1, 0.6); b.box('hazard', X + s * (W / 2 + 0.55), 0.62, Z0 - 1.6, 0.62, 0.3, 0.62);
  }
  b.box('slab', X, H + 0.1, (Z0 + Z1) / 2, W, 0.3, L); b.box('concrete', X, -0.06, (Z0 + Z1) / 2 - 1.2, W + 0.4, 0.14, L + 2.4);
  for (const z of [Z0 + 2.4, Z0 + 4.8]) b.add('rib', frame(arch(W - 0.5, H - 0.2, 1.35), arch(W + 0.1, H + 0.06, 1.4), 0.3), [X, 0, z]);
  // настил к двери и рельс, по которому она когда-то откатывалась
  b.box('steel', X, 0.03, (Z0 + Z1) / 2, 2.6, 0.05, L - 0.6, undefined, 0.8); for (let z = Z0 + 0.6; z < Z1 - 1; z += 0.55) b.box('rib', X, 0.06, z, 2.6, 0.02, 0.06);
  // пульт у двери: мёртвый, крышка сорвана
  b.box('tech', X + 3.2, 1.35, Z1 - 1.7, 0.34, 0.9, 0.7); b.box('black', X + 3.02, 1.45, Z1 - 1.7, 0.02, 0.4, 0.44); b.cyl('copper', X + 3.3, 2.6, Z1 - 1.7, 0.05, 1.8);
}

/** Скальный останец над убежищем: слоистые уступы, рваные гребни. Над штольней — не ниже козырька, перед порталом — вырез */
function cragGeo() {
  const x0 = 479, z0 = 158.4, st = 0.55, nx = 77, nz = 66, W = nx + 1, pos: number[] = [], raw: number[] = [], idx: number[] = [];
  const fbm = (x: number, z: number) => noise2(x, z) * 0.55 + noise2(x * 2.1 + 7, z * 2.1) * 0.28 + noise2(x * 4.3, z * 4.3 + 5) * 0.17;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * st, z = z0 + j * st, n = (fbm(x / 7, z / 7) - 0.5) * 7;
    // внутрь пятна скалы; спереди она ниже и круче, к середине растёт
    const ax = Math.abs(x - X), d = (z > 174 ? Math.min(9.5 - Math.hypot(Math.max(0, ax - 7.1), Math.max(0, z - 182.1)), 16.6 - ax) : Math.min(16.6 - ax, z - (161.6 + Math.max(0, ax - 11) * 0.9))) + n * 0.45;
    let h = d <= 0 ? -1.2 : 4.6 * Math.min(1, d / 1.1) + Math.min(9.5, Math.max(0, d - 1.6) * 1.15) + n * 0.5;
    if (h > 0) { const s = 1.7, k = h / s, f = k - Math.floor(k); h = (Math.floor(k) + Math.min(1, f * f * 2.2)) * s * 0.8 + h * 0.2; }   // уступы пластов
    const over = Math.abs(x - X) < W2 && z > Z0 + 0.3 && z < Z1 + 1.5; if (over) h = Math.max(h, H + 0.75 + (z - Z0) * 0.12);
    if (Math.abs(x - X) < W2 && z <= Z0 + 0.3) h = -1.2;
    const jag = Math.abs(x - X) < W2 + 1 && z < Z1 ? 0 : Math.min(1, Math.max(0, h) / 2) * 0.9;
    raw.push(h); pos.push(x + (noise2(z / 1.7, h / 1.3) - 0.5) * jag, h, z + (noise2(x / 1.7 + 9, h / 1.3) - 0.5) * jag);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * W + i, q = [a, a + 1, a + W, a + W + 1], x = x0 + i * st; if (q.every(k => raw[k] < 0)) continue;
    if (Math.abs(x + st / 2 - X) < W2 - 0.6 && q.some(k => raw[k] < 0)) continue;   // проём штольни остаётся открытым
    idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); g.computeVertexNormals();
  // наполовину гранёные нормали: видно и пласты, и сколы
  f.computeVertexNormals(); const n = f.attributes.normal, sm = g.attributes.normal; for (let k = 0; k < idx.length; k++) { const v = new THREE.Vector3(n.getX(k) + sm.getX(idx[k]) * 0.7, n.getY(k) + sm.getY(idx[k]) * 0.7, n.getZ(k) + sm.getZ(idx[k]) * 0.7).normalize(); n.setXYZ(k, v.x, v.y, v.z); }
  return f;
}
const W2 = 5;
function Massif() {
  const meshes = useMemo(() => {
    const r = wildRng(670), geos = [1, 2, 3].map(i => rockGeo(400 + i * 13, 2)), mat = rockMat(), out = [new THREE.Mesh(cragGeo(), mat)];
    const add = (x: number, z: number, k: number) => { const m = new THREE.Mesh(geos[out.length % 3], mat); m.position.set(x, -0.15 * k, z); m.scale.set(k * 1.35, k * 0.85, k); m.rotation.y = r() * 6; out.push(m); };
    // осыпь у подножия: крупное ближе к скале, мелочь разлетелась дальше
    for (let i = 0; i < 60; i++) { const a = r() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), far = r() * 3.4, x = X + c * (17 + far), z = 177 + s * (15.5 + far); if (Math.abs(x - X) < 8 && z < 164) continue; add(x, z, (0.35 + r() * r() * 2.1) * (1 - far * 0.16)); }
    for (const [x, z, k] of [[490.2, 161, 1.9], [488.6, 159.8, 0.9], [510.6, 161.2, 2.2], [512.6, 159.9, 1], [509.4, 159.6, 0.5], [491.8, 159.4, 0.45]]) add(x, z, k);
    for (const m of out) { m.castShadow = m.receiveShadow = true; m.raycast = () => {}; } return out;
  }, []);
  return <>{meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
}

export function VaultGate() {
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#301008', emissive: '#ff5a1e', emissiveIntensity: 2 }), []), glow = useRef<THREE.PointLight>(null!);
  const bulb = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf8a', emissiveIntensity: 2.2 }), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime, k = Math.sin(t * 2.1) > -0.2 ? 1 : 0.12; lamp.emissiveIntensity = 2.4 * k; const f = Math.sin(t * 31) * Math.sin(t * 7.3) > 0.86 ? 0.35 : 1; bulb.emissiveIntensity = 2.2 * f; if (glow.current) glow.current.intensity = 16 * f; });
  return (
    <group position={[GATE67.x - X, 0, GATE67.z - Z0]}>
      <Massif />
      <Static make={makeTunnel} top={H + 2.5} />
      {/* та же дверь, что изнутри: снаружи видна её внешняя сторона */}
      <group position={[X, 0, Z1 - 11.95]} scale={[1, 1, 1]}><group position={[0, 0, 23.0]} scale={[1, 1, 1]}><Static make={makePortal} top={7} /></group>
        <group position={[0, 2.75, 11.7]}><Static make={makePlug} /><Stencil text="67" pos={[0, 0, -0.62]} rot={[0, Math.PI, 0]} w={1.9} h={1.3} color="#1b1404" /></group></group>
      <Stencil text="УБЕЖИЩЕ 67" pos={[X, H + 0.98, Z0 - 0.53]} rot={[0, Math.PI, 0]} w={5.6} h={0.86} color="#e0ad2a" />
      <Stencil text="ВХОД ЗАКРЫТ. НАВСЕГДА" pos={[X, H + 0.28, Z0 - 0.53]} rot={[0, Math.PI, 0]} w={5.4} h={0.5} color="#f2ead2" />
      {[-1, 1].map(s => <group key={s} position={[X + s * 3.1, H + 0.35, Z0 - 0.62]}><mesh><boxGeometry args={[0.36, 0.36, 0.2]} /><meshStandardMaterial color="#23262a" roughness={0.6} metalness={0.5} /></mesh><mesh position-z={-0.13} material={lamp}><sphereGeometry args={[0.13, 14, 10]} /></mesh></group>)}
      {[Z0 + 1.3, Z0 + 3.75, Z0 + 6.1].map(z => <group key={z} position={[X, H - 0.1, z]}><mesh><boxGeometry args={[1.5, 0.1, 0.26]} /><meshStandardMaterial color="#2a2d30" metalness={0.5} roughness={0.5} /></mesh><mesh position-y={-0.07} material={bulb}><boxGeometry args={[1.36, 0.06, 0.14]} /></mesh></group>)}
      <pointLight ref={glow} position={[X, 4.6, Z0 + 4.6]} color="#ffc480" intensity={16} distance={15} decay={2} />
    </group>
  );
}
