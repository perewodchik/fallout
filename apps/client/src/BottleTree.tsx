// Дерево жажды в Сухом Ключе: мёртвый великан над колодцем в сотнях цветных бутылок. Днём кидает на землю цветные пятна,
// ночью светится, в ветер звенит. Четыре большие бутылки — песня для колодца. Данные — packages/shared/src/legends/bottletree.ts
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NOTES, TREE } from '@db/shared';
import { look } from './input';
import { net } from './net';
import { pbr } from './pbr';
import { chime } from './sfx';
import { SKY } from './Sky';
import { Sign } from './Surface';
import { Build, Static } from './Vault';
import { PAL } from './style/palette';

const V = THREE.Vector3, [WX, WZ] = TREE.well;
const rng = (s: number) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/** Ветка: сужающаяся труба по кривой */
function limb(pts: THREE.Vector3[], r0: number, r1: number) {
  const c = new THREE.CatmullRomCurve3(pts), n = Math.max(4, Math.round(c.getLength() * 2.2)), seg = r0 > 0.2 ? 12 : 6, g = new THREE.TubeGeometry(c, n, 1, seg), p = g.attributes.position, uv = g.attributes.uv, L = c.getLength(), q = new V();
  for (let i = 0; i <= n; i++) { const t = i / n, o = c.getPointAt(t), r = THREE.MathUtils.lerp(r0, r1, t ** 0.8); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j, knot = 1 + 0.16 * Math.sin(j * 2.1 + i * 0.9) * Math.min(1, r * 3); q.fromBufferAttribute(p, k).sub(o).multiplyScalar(r * knot).add(o); p.setXYZ(k, q.x, q.y, q.z); uv.setXY(k, j / seg * Math.max(0.4, r * 4), t * L * 0.6); } }
  g.computeVertexNormals(); return g;
}
/** Дерево и точки, где висят бутылки */
function grow() {
  const r = rng(67), parts: THREE.BufferGeometry[] = [], hang: THREE.Vector3[] = [];
  const branch = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const pts = [from.clone()], d = dir.clone(); let at = from.clone();
    for (let i = 0; i < 4; i++) { d.x += (r() - 0.5) * 0.7; d.z += (r() - 0.5) * 0.7; d.y += (r() - 0.45) * 0.5 - (depth ? 0.1 : 0); d.normalize(); at = at.clone().addScaledVector(d, len / 4); pts.push(at); }
    const tip = rad * (depth === 2 ? 0.25 : 0.5); parts.push(limb(pts, rad, tip));
    const c = new THREE.CatmullRomCurve3(pts); if (depth) for (let i = 0; i < (depth === 2 ? 7 : 5); i++) { const p = c.getPointAt(0.25 + r() * 0.74); if (p.y > 3.1) hang.push(p); }
    if (depth < 2) { const n = depth ? 3 : 4; for (let i = 0; i < n; i++) { const t = 0.4 + i / n * 0.6, p = c.getPointAt(Math.min(1, t)), a = r() * 6.283, q = d.clone().multiplyScalar(0.7).add(new V(Math.cos(a), 0.25 + r() * 0.4, Math.sin(a)).multiplyScalar(0.8)).normalize(); branch(p, q, len * (0.5 + r() * 0.22), tip * 0.95, depth + 1); } }
  };
  parts.push(limb([new V(0, -0.4, 0), new V(0.15, 1.2, 0.05), new V(-0.1, 2.6, -0.1), new V(0.1, 4.2, -0.1)], 0.78, 0.5));
  for (let i = 0; i < 7; i++) { const a = i * 0.9; parts.push(limb([new V(Math.cos(a) * 0.3, 0.9, Math.sin(a) * 0.3), new V(Math.cos(a) * 0.85, 0.22, Math.sin(a) * 0.85), new V(Math.cos(a + 0.2) * (1.6 + r()), -0.12, Math.sin(a + 0.2) * (1.6 + r()))], 0.26, 0.07)); }
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3; branch(new V(0.05 + Math.cos(a) * 0.15, 3.6 + i * 0.12, -0.1 + Math.sin(a) * 0.15), new V(Math.cos(a), 0.62 + r() * 0.3, Math.sin(a)).normalize(), 4.6 + r() * 1.4, 0.3, 0); }
  // нижняя ветка-дуга над тропой: на ней большие бутылки
  parts.push(limb([new V(0, 3, -0.2), new V(-0.6, 3.35, -1.6), new V(-2, 3.15, -2.1), new V(-3.4, 3.3, -1.9)], 0.2, 0.05), limb([new V(0.1, 3, -0.2), new V(0.6, 3.3, -1.7), new V(1.9, 3.2, -2.3), new V(3.6, 3.15, -1.4)], 0.2, 0.05));
  return { geo: mergeGeometries(parts.map(g => g.toNonIndexed()))!, hang };
}
/** Бутылка донышком вниз: привязана за горлышко, верёвка входит в модель; начало координат — узел на ветке */
const bottle = (rope: number, seg = 8) => {
  const P = (x: number, y: number) => new THREE.Vector2(x, y), y = -rope;
  const b = new THREE.LatheGeometry([P(0.001, y - 1), P(0.32, y - 0.99), P(0.34, y - 0.5), P(0.24, y - 0.34), P(0.11, y - 0.22), P(0.12, y), P(0.08, y)], seg).toNonIndexed();
  const s = new THREE.CylinderGeometry(0.02, 0.02, rope + 0.1, 4, 1, true).translate(0, -rope / 2 + 0.02, 0).toNonIndexed();
  const g = mergeGeometries([b, s])!, n = b.attributes.position.count, c = new Float32Array(g.attributes.position.count * 3).fill(1); for (let i = n; i < g.attributes.position.count; i++) c.set([0.3, 0.22, 0.14], i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
};
// цвета настоящего бутылочного стекла: кобальт, зелёное, бурое, прозрачное с прозеленью. Лиловые и жёлтые читались как ёлочные игрушки
const COLORS = ['#2f58b0', '#2f7a46', '#8a4a1c', '#c9e8e0', '#5f9a6e', '#a8642a', '#9cc8c0', '#1f4a78'];
const TIME = { value: 0 }, WIND = { value: 0.5 };
/** Стекло качается на ветру: поворот вокруг узла, у каждой бутылки свой ход */
function glass() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.86, envMapIntensity: 2, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true });
  m.onBeforeCompile = s => {
    s.uniforms.uT = TIME; s.uniforms.uW = WIND;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uW;').replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, aa = (sin(uT * 1.6 + ph) * .6 + sin(uT * 2.7 + ph * 2.) * .4) * .16 * uW; transformed.xy = mat2(cos(aa), sin(aa), -sin(aa), cos(aa)) * transformed.xy; transformed.z += transformed.y * .1 * uW * sin(uT * 1.2 + ph * 1.3);
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;');
  };
  return m;
}
const swing = new Map<string, number>();
function ding(id: string) { const n = NOTES.find(x => x.id === id); if (!n) return; swing.set(id, performance.now() / 1000); ring(n.hz, 0.9, n.x, n.z); }
function ring(hz: number, vol: number, x: number, z: number) { const dx = x - net.me.x, dz = z - net.me.z, d = Math.hypot(dx, dz); chime(hz, d, d > 0.4 ? (dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw)) / d : 0, vol); }
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
const DROPS = 170;

export function BottleTree() {
  const root = useRef<THREE.Group>(null!), big = useRef<(THREE.Group | null)[]>([]), pool = useRef<THREE.Mesh>(null!), strike = useRef<THREE.Mesh>(null!), st = useRef({ next: 0, wet: -1, since: 0 });
  const w = useMemo(() => {
    const { geo, hang } = grow(), r = rng(9), bark = pbr('dry_ground_rocks', 1.4, { color: '#b3a28c' }), g = glass(), tree = new THREE.Mesh(geo, bark); tree.castShadow = tree.receiveShadow = true;
    const small = new THREE.InstancedMesh(bottle(1.1), g, hang.length), m = new THREE.Matrix4(), c = new THREE.Color(); hang.forEach((p, i) => { const s = 0.26 + r() * 0.22; small.setMatrixAt(i, m.compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 6.28, 0)), new V(s * (0.75 + r() * 0.5), s * (0.9 + r() * 0.6), s))); small.setColorAt(i, c.set(COLORS[Math.floor(r() * COLORS.length)])); });
    small.frustumCulled = false; small.castShadow = false;
    // цветные пятна света под кроной: бледные и мягкие, только в тени кроны (на стенде 1b90df0 яркие овалы до 7 м от ствола читались конфетти)
    const spot = document.createElement('canvas'); spot.width = spot.height = 64; const x = spot.getContext('2d')!, gr = x.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const glow = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spot), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }), pts = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glow, 90);
    for (let i = 0; i < 90; i++) { const a = r() * 6.283, d = 1.2 + Math.sqrt(r()) * 4.5, s = 0.2 + r() * 0.45; pts.setMatrixAt(i, m.compose(new V(Math.cos(a) * d - 1, 0.05 + i * 0.0004, Math.sin(a) * d - 1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * 3, 0)), new V(s, 1, s * (1.2 + r())))); pts.setColorAt(i, c.set(COLORS[i % COLORS.length])); }
    const notes = NOTES.map(n => { const q = g.clone(); q.onBeforeCompile = g.onBeforeCompile; q.color.set(n.color); const l = n.r / 0.34; return { n, mat: q, geo: bottle(3.05, 12), s: new V(l, 0.5, l) }; });
    const drop = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 5), new THREE.MeshStandardMaterial({ color: '#bfe6f2', roughness: 0.05, transparent: true, opacity: 0.75, envMapIntensity: 2 }), DROPS); drop.frustumCulled = false; const D = Array.from({ length: DROPS }, () => ({ t: -r() * 2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
    return { tree, small, g, glow, pts, notes, drop, D, m, one: new V(1, 1, 1), q: new THREE.Quaternion(), p: new V() };
  }, []);
  useEffect(() => net.onFx(f => { if (f.k === 'ding') ding(f.n); }), []);
  useFrame(({ clock }, dt) => {
    const d = Math.hypot(net.me.x - TREE.x, net.me.z - TREE.z); root.current.visible = d < 260; if (d > 260) return;
    const t = clock.elapsedTime, night = 1 - THREE.MathUtils.clamp((SKY.power - 0.6) / 1.6, 0, 1), s = st.current, wet = net.quest.flags.kl_water ? 1 : 0;
    TIME.value = t; WIND.value = 0.55 + 0.45 * Math.sin(t * 0.23) + 0.25 * Math.sin(t * 0.71); w.g.emissiveIntensity = 0.06 + night * 1.1; w.glow.opacity = (1 - night) * 0.18 + night * 0.12;
    if (d < 45 && t > s.next) { s.next = t + (0.25 + Math.random() * 2.4) / Math.max(0.35, WIND.value); ring(SCALE[Math.floor(Math.random() * SCALE.length)] * (Math.random() < 0.3 ? 2 : 1), 0.05 + 0.07 * WIND.value, TREE.x + (Math.random() - 0.5) * 9, TREE.z + (Math.random() - 0.5) * 9); }
    const now = performance.now() / 1000;
    w.notes.forEach(({ n, mat }, i) => { const g = big.current[i]; if (!g) return; const a = now - (swing.get(n.id) ?? -99), k = a < 5 ? Math.exp(-a * 0.9) : 0; g.rotation.x = Math.sin(t * 1.1 + i) * 0.015 + Math.sin(a * 5) * 0.16 * k; g.rotation.z = Math.sin(t * 0.9 + i * 2) * 0.015; mat.emissiveIntensity = 0.12 + night * 0.8 + k * 2.2; });
    // вода: сначала столб выше крон, потом спокойный ключ
    if (s.wet < 0) { s.wet = wet; s.since = wet ? -99 : 0; } else if (wet !== s.wet) { s.wet = wet; s.since = t; }
    pool.current.visible = strike.current.visible = w.drop.visible = !!wet; if (!wet) return;
    const age = t - s.since, power = age < 14 ? 1 : THREE.MathUtils.lerp(1, 0.2, Math.min(1, (age - 14) / 6)); pool.current.position.y = 0.45 + Math.min(1, Math.max(0, age) / 4) * 0.47;
    w.D.forEach((q, i) => {
      q.t += dt; if (q.t > 0 && q.y < 0.1 || q.t > 3) { q.t = 0; const a = Math.random() * 6.283, v = (0.35 + Math.random() * 1.1) * (0.4 + power * 0.6); q.x = WX + Math.cos(a) * 0.15; q.z = WZ + Math.sin(a) * 0.15; q.y = 0.95; q.vx = Math.cos(a) * v; q.vz = Math.sin(a) * v; q.vy = (7.5 + Math.random() * 2.6) * Math.sqrt(power); }
      if (q.t > 0) { q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; } const z = q.t > 0 ? 1 + power : 0; w.m.compose(w.p.set(q.x, q.y, q.z), w.q, w.one); w.m.scale(w.p.set(z, z * (1 + Math.abs(q.vy) * 0.22), z)); w.drop.setMatrixAt(i, w.m);
    }); w.drop.instanceMatrix.needsUpdate = true;
  });
  // Аккуратная каменная отмостка у корней, ящик с запасными бутылками и деревянное ведро у колодца
  const makeCurb = useMemo(() => (b: Build) => {
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      b.box('concrete', TREE.x + Math.cos(a) * 1.45, 0.09, TREE.z + Math.sin(a) * 1.45, 0.52, 0.18, 0.28, [0, -a, 0]);
    }
    // ящик с бутылками у основания ствола и ведро у колодца
    b.box('wood', TREE.x + 1.55, 0.18, TREE.z + 0.95, 0.56, 0.36, 0.42, [0, 0.3, 0]);
    for (let k = 0; k < 4; k++) b.cyl(k % 2 ? 'green' : 'amber', TREE.x + 1.45 + (k % 2) * 0.18, 0.44, TREE.z + 0.86 + Math.floor(k / 2) * 0.16, 0.04, 0.24, undefined, 0.025, 6);
    b.cyl('wood', WX - 1.15, 0.19, WZ + 0.55, 0.19, 0.38, undefined, 0.15, 10);
    b.torus('steel', WX - 1.15, 0.32, WZ + 0.55, 0.19, 0.015, [Math.PI / 2, 0, 0]);
  }, []);
  return <group ref={root}>
    <Static make={makeCurb} />
    <group position={[TREE.x, 0, TREE.z]}><primitive object={w.tree} /><primitive object={w.small} /><primitive object={w.pts} /></group>
    {w.notes.map(({ n, mat, geo, s }, i) => <group key={n.id} ref={g => { big.current[i] = g; }} position={[n.x, 3.25, n.z]}><mesh geometry={geo} material={mat} scale={s} castShadow /></group>)}
    <mesh ref={pool} position={[WX, 0.5, WZ]} rotation-x={-Math.PI / 2} visible={false}><circleGeometry args={[0.74, 24]} /><meshStandardMaterial color={PAL.teal} roughness={0.04} metalness={0.2} envMapIntensity={2} /></mesh>
    <mesh ref={strike} position={[366.14, 2.5, 547.97]} rotation-x={0.05} visible={false}><boxGeometry args={[0.03, 0.1, 1.1]} /><meshStandardMaterial color={PAL.danger} roughness={0.8} /></mesh>
    <primitive object={w.drop} />
    <Sign text="ДЕРЕВО ЖАЖДЫ" sub="одна бутылка — одно лето без воды" pos={[TREE.x - 0.1, 1.75, TREE.z - 0.95]} rot={Math.PI} w={1.5} color={PAL.woodDark} bg={PAL.cream} />
  </group>;
}
