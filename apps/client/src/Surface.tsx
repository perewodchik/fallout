// Поверхность (M4, глава 2): долина у выхода из Убежища 67 — пригород Солнечные Холмы, шоссе №7, река Медянка и хаб
// Ржавый Брод на мосту. Столкновения — packages/shared/src/surface.ts (пол долины ровный, y = 0); здесь только вид:
// рельеф холмов за границей долины, текстуры и модели Poly Haven (CC0, apps/client/public/assets/CREDITS.md), небо HDRI.
import { HouseDoors } from './doors';
import { markProps } from './seen';
import { DLG_OF } from './Talk';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LodInstances, lodChain, toFloat } from './geoDetail';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { inPost, STATION, ROAD_SIGNS, V189, terrainAt, isWildBox, inZone, RAMPS, PARKING, WORLD, SURF, ROAD, HOUSES, HOUSE_HALF, halfX, halfZ, RIVER, DECK, BARGES, SALOON, NPCS, SKIN_TONES, PATHS, PLACES, CH1_LAST, RAD_SPOTS, SIREN_MASTS, MAILBOXES, TRAFFIC_POS, STOPPED_CLOCK_SPOTS, SERVER_HZ, trafficState, levelAt, dwellerPosAt, pathStep, V156, type Box, type Look, type Npc, faceFor } from '@db/shared';
import { net, flagOn } from './net';
import { meterBox, pbr } from './pbr';
import { BaseView, Station } from './baseView';
import { loadGLTF } from './char/character';
import { moveLips } from './voice';
import { eyesOfNear } from './gaze';
import { makeHands } from './char/work';
import { useCharacter } from './char/useCharacter';
import { textTexture } from './Level';
import { Html } from '@react-three/drei';
import { Places, isPlaceBox } from './Places';
import { Campfires } from './Campfire';
import { chairsFrom } from './Chairs';
import { Hills } from './Hills';
import { Wasteland } from './Wasteland';
import { Rustford } from './Rustford';
import { River, isPier } from './River';
import { VaultGate, isGateRock } from './VaultGate';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const texLoader = new THREE.TextureLoader();

const M = {
  concrete: () => pbr('cracked_concrete_wall', 3, { proj: true }),
  planks: () => pbr('weathered_planks', 2, { proj: true }),
  iron: () => pbr('rusty_corrugated_iron', 2, { proj: true, metal: 0.5 }),
  rust: () => pbr('rusty_metal_02', 2, { proj: true, metal: 0.6 }),
  plate: () => pbr('metal_plate', 2, { proj: true, metal: 0.5 }),
  shutter: (color: string) => pbr('painted_metal_shutter', 2.5, { proj: true, color }),
};
const HOUSE_PAINT = ['#d9c9a4', '#b8c9b0', '#d6b3a0', '#a9bccb', '#d8d0b8', '#c9b28a', '#c4a9b8'];
const dark = new THREE.MeshBasicMaterial({ color: '#0b0907' });
const lampMat = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 2.4 });

// ——— модели Poly Haven: инстансы по списку [x, z, поворот, масштаб, y] ———
/** Лестница детализации модели — одна на файл, сколько бы мест её ни ставили */
const LODS = new Map<string, { levels: THREE.BufferGeometry[][]; mats: THREE.Material[] }>();
function lodOf(name: string, src: THREE.Object3D, box: number) {
  let e = LODS.get(name); if (e) return e;
  const geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [];
  src.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const q = toFloat(m.geometry.clone()); q.morphAttributes = {}; q.applyMatrix4(m.matrixWorld); geos.push(q); mats.push(m.material as THREE.Material); });   // у обода в файле лишние morph-цели: с экземплярами three падает
  const chains = geos.map(q => lodChain(q, box)); e = { levels: [0, 1, 2].map(k => chains.map(c => c[k])), mats }; LODS.set(name, e); return e;
}
export type P = [number, number, number?, number?, number?];
export function Inst({ name, list, shadow = true }: { name: string; list: P[]; shadow?: boolean }) {
  const [g, setG] = useState<THREE.Group | null>(null);
  useEffect(() => markProps(name, list as any), [name, list]);
  useEffect(() => chairsFrom(name, list), [name, list]);   // на стулья из моделей можно сесть
  useEffect(() => {
    let off = false;
    loadGLTF(`props/${name}.glb`).then(gl => {
      if (off) return;
      const src = gl.scene; src.updateMatrixWorld(true);
      const grp = new THREE.Group();
      // куски по 80 м: камера и солнце отсекают дальние целиком, а мелочь за полторы сотни метров не рисуем вовсе
      const parts = new Map<string, P[]>(); for (const p of list) { const k = `${Math.floor(p[0] / 80)}:${Math.floor(p[1] / 80)}`; (parts.get(k) ?? parts.set(k, []).get(k)!).push(p); }
      const box = new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3()).length(), size = box * Math.max(...list.map(p => p[3] ?? 1), 0.1), far = Math.max(60, size * 75), near = Math.max(12, size * 8);
      // части модели запечены в её оси (у каждой своя матрица в файле), у каждой — лестница детализации: модели Poly Haven по 10–30 тыс. треугольников,
      // а канистру в сорока метрах видно в два десятка пикселей
      const { levels, mats } = lodOf(name, src, box), t = new THREE.Matrix4();
      const lods = [...parts.values()].map(part => new LodInstances(levels, mats, part.map(([x, z, ry = 0, s = 1, y = 0]) => t.clone().compose(new THREE.Vector3(x, terrainAt(x, z) + y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s))), [near, near * 3, far], undefined, shadow));
      for (const l of lods) grp.add(l.group); grp.userData.lods = lods; grp.userData.t = 0;
      setG(grp);
    }).catch(() => {});
    return () => { off = true; };
  }, [name, list]);
  useFrame((_, dt) => { if (!g || (g.userData.t -= dt) > 0) return; g.userData.t = 0.25; for (const l of g.userData.lods as LodInstances[]) l.update(net.me.x, net.me.z); });   // от игрока, как земля и остовы: камера в паре метров за плечом
  return g ? <primitive object={g} /> : null;
}

/** Детерминированный разброс по долине, в стороне от дорог, домов и реки */
function scatter(n: number, seed: number, pad = 6): P[] {
  let s = seed; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280); const out: P[] = []; let guard = 0;
  while (out.length < n && guard++ < n * 30) {
    const x = SURF.x0 + 4 + r() * (SURF.x1 - SURF.x0 - 8), z = SURF.z0 + 4 + r() * (SURF.z1 - SURF.z0 - 8);
    if (z < RIVER.z1 + 4) continue;                                                  // мост и река
    if (Math.abs(z - 95) < 6 && x < 516) continue;                                   // улица
    if (HOUSES.some(h => Math.abs(x - h.x) < HOUSE_HALF + pad && Math.abs(z - h.z) < HOUSE_HALF + pad)) continue;
    if (WORLD.boxes.some(b => b.x > 250 && b.kind !== 'bound' && Math.abs(x - b.x) < b.w / 2 + 1.5 && Math.abs(z - b.z) < b.d / 2 + 1.5) || inZone(x, z, 3)) continue;
    let near = Infinity; for (let i = 0; i < ROAD.length - 1; i++) { const [ax, az] = ROAD[i], [bx, bz] = ROAD[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t)); }
    for (const path of PATHS) for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t) + 2); }
    if (PLACES.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 4)) continue;
    if (near < pad || RAMPS.some(r => Math.hypot(x - r.x, z - r.z) < 12) || PARKING.some(p => Math.hypot(x - p.x, z - p.z) < 5)) continue;
    out.push([x, z, r() * 6.28, 0.7 + r() * 0.7]);
  }
  return out;
}

function Props() {
  const L = useMemo(() => {
    const lampsStreet: P[] = [[425, 90.5, 0], [455, 90.5, 0], [485, 90.5, 0], [440, 99.5, Math.PI], [470, 99.5, Math.PI], [500, 99.5, Math.PI]];
    const lampsBridge: P[] = [-270, -286, -300, -316, -328].flatMap(z => [[492.4, z, Math.PI / 2], [507.6, z, -Math.PI / 2]] as P[]);
    // окраина долины: крупные валуны и сухие деревья у границ, мелочь — по всей долине
    const edge = (n: number, seed: number) => scatter(n * 4, seed, 6).filter(([x, z]) => x < SURF.x0 + 25 || x > SURF.x1 - 25 || z > SURF.z1 - 20).slice(0, n);
    return {
      lamps: [...lampsStreet, ...lampsBridge],
      trees: [...edge(10, 31), ...scatter(8, 37, 10)].map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 1.2, -0.2] as P),
      branches: scatter(40, 41, 4), bushes: scatter(40, 53, 4).map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 1.4] as P),
      rims: scatter(8, 67, 3),
      tyres: scatter(14, 61, 3).map(([x, z, r]) => [x, z, r, 1.6, 0.48] as P),
      barriers: [[STATION.x - 8, STATION.z + 8, 0.1], [STATION.x - 5.4, STATION.z + 7.4, -0.2], [508.6, 20, 0], [511, 20.4, 0.15], [508, -40, 0.05], [510.2, -40.3, -0.1], [497, -258.5, 0.2], [503.5, -258.2, -0.15]] as P[],
      hydrants: [[432, 88.6, 0], [468, 101.4, Math.PI]] as P[],
      boxes: [[428, 91, 0.3], [496, 101, 2]] as P[],
    };
  }, []);
  return (
    <>
      <Inst name="street_lamp_01" list={L.lamps} />
      <Inst name="dead_tree_trunk_02" list={L.trees} />
      <Inst name="dry_branches_medium_01" list={L.branches} shadow={false} />
      <Inst name="wild_rooibos_bush" list={L.bushes} shadow={false} />
      <Inst name="old_tyre" list={L.tyres} />
      <Inst name="concrete_road_barrier" list={L.barriers} />
      <Inst name="rusted_wheel_rim_01" list={L.rims} />
      <Inst name="old_military_crate" list={[[532, -326, 0.1, 1], [482.6, -336, 1.5, 1], [430, 103, 0.8, 1]]} />
      <Inst name="fire_hydrant" list={L.hydrants} />
      <Inst name="utility_box_01" list={L.boxes} />
      {/* хаб: товары на прилавках, верстак, бочки-жаровни, генератор */}
      <Inst name="metal_jerrycan" list={[[493.6, -291, 0.4, 1, 0.95], [493.9, -289.2, 2, 1, 0.95]]} />
      <Inst name="vintage_radio_transceiver" list={[[506.3, -293.6, -Math.PI / 2, 1, 0.95], [500.2, -344.6, Math.PI, 0.8, 1.1]]} />
      <Inst name="Television_01" list={[[506.3, -295, -Math.PI / 2, 1, 0.95]]} />
      <Inst name="propane_tank" list={[[506.1, -281.1, 0, 1, 0.95], [506.3, -279, 0, 0.8, 0.95]]} />
      <Inst name="metal_tool_chest" list={[[506.6, -303.2, -Math.PI / 2, 1, 0.95]]} />
      <Inst name="tool_cart" list={[[506.8, -301.4, Math.PI / 2, 1]]} />
      <Inst name="portable_generator" list={[[507, -306.6, 0.6, 1], [514, -304, 0, 1]]} />
      <Inst name="worn_metal_rack" list={[[493.2, -278.2, Math.PI / 2, 1]]} />
      <Inst name="wooden_military_crate" list={[[493.4, -274.2, 1.6, 1], [493.4, -274.2, 1.5, 1, 0.46], [530, -328.5, 0, 1], [530, -327.4, 0.2, 1], [530, -328.3, 0.3, 1, 0.46], [474.4, -245.5, 1, 1], [486, 92.6, 0.3, 1]]} />
      <Inst name="barrel_03" list={[[493, -293.4, 0, 1], [507.3, -290, 1, 1], [514.6, -308.8, 0, 1], [468, -297, 2, 1], [470, -258, 0, 1.2], [467, 100.6, 0, 1.2], [497, 92, 0, 1.2], [497.4, -30, 0, 1.2]]} />
      <Inst name="wooden_picnic_table" list={[[502.4, -322, 0, 1], [503, -308, Math.PI, 1]]} />
      <Inst name="caged_hanging_light" list={[[500, -337, 0, 1, 3.3], [500, -343, 0, 1, 3.3]]} />
      <Inst name="Shelf_01" list={[[498, -345.6, 0, 1], [502, -345.6, 0, 1]]} />
      <Inst name="WoodenTable_03" list={[[433, 107, 0, 1.15], [486.5, 106.8, Math.PI, 1]]} />
    </>
  );
}

// ——— постройки ———
export function Sign({ text, pos, rot = 0, w = 3.6, sub, color = '#e8b83a', bg = 'rgba(20,14,8,.92)' }: { text: string; pos: [number, number, number]; rot?: number; w?: number; sub?: string; color?: string; bg?: string }) {
  const map = useMemo(() => textTexture(sub ? [text, sub] : [text], 1024, 220, { font: '700 96px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '500 44px Roboto Condensed, Segoe UI, sans-serif', color, bg, frame: true }), [text, sub, color, bg]);
  // лицо — только спереди; сзади ржавая изнанка листа (раньше DoubleSide показывал надпись зеркально)
  const h = w * 220 / 1024;
  return <group position={pos} rotation-y={rot}>
    <mesh><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh>
    <mesh rotation-y={Math.PI} material={signBack()}><planeGeometry args={[w, h]} /></mesh>
  </group>;
}
let SIGN_BACK: THREE.Material | null = null;
const signBack = () => (SIGN_BACK ??= M.rust());

/** Стены поверхности: дома пригорода (крашеный бетон), салун (доски); прочее — по виду коробки */
function SurfaceBoxes() {
  const boxes = useMemo(() => WORLD.boxes.filter(b => b.x > 250 && b.x < 1900 && levelAt(b.x) !== 6 && levelAt(b.x) !== 7 && !isPlaceBox(b) && !isWildBox(b) && !inPost(b.x, b.z, 2) && b.kind !== 'bound' && b.kind !== 'water' && b.kind !== 'build' && b.kind !== 'pump' && b.kind !== 'prop'), []);
  return <>{boxes.map((b, i) => <SBox key={i} b={b} />)}</>;
}
const inSaloon = (b: Box) => b.x >= SALOON.x0 - 0.5 && b.x <= SALOON.x1 + 0.5 && b.z >= SALOON.z0 - 0.5 && b.z <= SALOON.z1 + 0.5;
function houseOf(b: Box) { return HOUSES.findIndex(h => Math.abs(b.x - h.x) <= halfX(h) + 0.5 && Math.abs(b.z - h.z) <= halfZ(h) + 0.5); }

function SBox({ b }: { b: Box }) {
  const geo = useMemo(() => meterBox(b.w, b.h - (b.y ?? 0), b.d), [b]);
  if (b.kind === 'rock') return isGateRock(b) ? null : <RockProp b={b} />;
  if (isPier(b)) return null;
  if (b.kind === 'bus') return <Bus b={b} />;
  if (b.kind === 'stall') return <Stall b={b} />;
  if (b.kind === 'board') return <Board b={b} />;
  if (b.kind === 'barrel' || (b.kind === 'crate' && Math.abs(b.d - 0.8) < 0.01)) return null;   // бочки и бетонные блоки — модели в Props
  let mat: THREE.Material = M.concrete();
  if (b.kind === 'ruin') { const h = houseOf(b); mat = inSaloon(b) ? M.planks() : h >= 0 ? M.shutter(HOUSE_PAINT[h % HOUSE_PAINT.length]) : M.concrete(); }
  else if (b.kind === 'desk' || b.kind === 'bench' || b.kind === 'fence' || b.kind === 'crate') mat = M.planks();
  else if (b.kind === 'locker') mat = M.rust();
  else if (b.kind === 'pillar') mat = M.concrete();
  else if (b.kind === 'bed') mat = pbr('weathered_planks', 2, { proj: true, color: '#8a7a6a' });
  if (b.kind === 'desk' && inSaloon(b) && b.w < 2) return null;   // столы салуна — Rustford.tsx
  if (b.kind === 'desk' && !inSaloon(b)) return null;                                     // столы в домах — модели в Props
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh geometry={geo} position-y={(b.h + (b.y ?? 0)) / 2} material={mat} castShadow receiveShadow />
      {b.kind === 'bench' && <mesh position={[0, b.h + 0.02, 0]} material={M.plate()}><boxGeometry args={[b.w * 0.9, 0.04, b.d * 0.9]} /></mesh>}
      {b.kind === 'ruin' && houseOf(b) >= 0 && <mesh position-y={b.h + 0.06} material={M.concrete()}><boxGeometry args={[b.w + 0.05, 0.12, b.d + 0.05]} /></mesh>}
    </group>
  );
}

/** Скалы у выхода из пещеры и укрытия в долине — валуны Poly Haven, растянутые под коробку столкновений */
function RockProp({ b }: { b: Box }) {
  const n = Math.max(1, Math.round(Math.max(b.w, b.d) / 3)), alongX = b.w >= b.d;
  const list = useMemo(() => Array.from({ length: n }, (_, i) => {
    const off = (i + 0.5) / n - 0.5;
    return [b.x + (alongX ? off * b.w : 0), b.z + (alongX ? 0 : off * b.d), i * 1.7 + b.x, 1, 0] as P;
  }), [b, n, alongX]);
  const [g, setG] = useState<THREE.Object3D | null>(null);
  useEffect(() => {
    loadGLTF('props/namaqualand_boulder_02.glb').then(gl => {
      const grp = new THREE.Group();
      for (const [x, z, ry] of list) {
        const o = gl.scene.clone(true); o.rotation.y = ry!;
        // боулдер 2,5 × 0,9 × 1,2 м → под размер одного куска коробки
        o.scale.set((alongX ? b.w / n : b.w) / 2.0, b.h / 0.85, (alongX ? b.d : b.d / n) / 1.0);
        o.position.set(x, -0.15, z); o.traverse(m => { if ((m as THREE.Mesh).isMesh) { m.castShadow = m.receiveShadow = true; } });
        grp.add(o);
      }
      setG(grp);
    }).catch(() => {});
  }, [list, b, n, alongX]);
  return g ? <primitive object={g} /> : null;
}

function Bus({ b }: { b: Box }) {
  const paint = useMemo(() => pbr('painted_metal_shutter', 2.5, { proj: true, color: b.x < 500 ? '#d8a83a' : '#5f8f8a' }), [b.x]);
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={1.75} material={paint} castShadow receiveShadow><boxGeometry args={[b.w, 2.6, b.d]} /></mesh>
      <mesh position-y={3.1} material={paint} castShadow><boxGeometry args={[b.w - 0.3, 0.2, b.d - 0.2]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[0, 2.25, s * (b.d / 2 + 0.01)]} rotation-y={s < 0 ? Math.PI : 0} material={dark}><planeGeometry args={[b.w - 1, 0.8]} /></mesh>)}
      <mesh position-y={0.62} material={M.rust()}><boxGeometry args={[b.w + 0.05, 0.5, b.d + 0.05]} /></mesh>
      {[-b.w / 2 + 1.6, b.w / 2 - 1.6].flatMap(x => [-1, 1].map(s => <mesh key={`${x}${s}`} position={[x, 0.5, s * b.d / 2]} rotation-x={Math.PI / 2} material={M.rust()}><cylinderGeometry args={[0.5, 0.5, 0.3, 16]} /></mesh>))}
    </group>
  );
}

function Stall({ b }: { b: Box }) {
  const canvas = useMemo(() => new THREE.MeshStandardMaterial({ color: b.z > -285 ? '#a8432e' : '#6d7a3a', roughness: 0.9, side: THREE.DoubleSide }), [b.z]);
  const side = b.x < 500 ? -1 : 1;              // продавец стоит снаружи прилавка (у перил)
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={b.h / 2} material={M.planks()} castShadow receiveShadow><boxGeometry args={[b.w, b.h, b.d]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[side * 1.4, 1.3, s * (b.d / 2 + 0.1)]} material={M.rust()}><boxGeometry args={[0.08, 2.6, 0.08]} /></mesh>)}
      {[-1, 1].map(s => <mesh key={-s} position={[-side * 0.5, 1.1, s * (b.d / 2 + 0.1)]} material={M.rust()}><boxGeometry args={[0.08, 2.2, 0.08]} /></mesh>)}
      <mesh position={[side * 0.45, 2.5, 0]} rotation-z={side * 0.22} material={canvas} castShadow><boxGeometry args={[2.2, 0.04, b.d + 0.6]} /></mesh>
      <mesh position={[-side * 0.5, 2.15, 0]} material={lampMat}><sphereGeometry args={[0.09, 8, 6]} /></mesh>
    </group>
  );
}

/** Доска заказов: листки на досках */
function Board({ b }: { b: Box }) {
  const noteTex = useMemo(() => textTexture(['ЗАКАЗЫ'], 512, 128, { font: '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#2a1a0a', bg: '#d8c9a0' }), []);
  return (
    <group position={[b.x, 0, b.z]}>
      {[-1, 1].map(s => <mesh key={s} position={[0, 1.1, s * (b.d / 2 - 0.1)]} material={M.rust()}><boxGeometry args={[0.1, 2.2, 0.1]} /></mesh>)}
      <mesh position={[0, 1.45, 0]} material={M.planks()} castShadow><boxGeometry args={[0.08, 1.4, b.d]} /></mesh>
      <mesh position={[-0.05, 2.0, 0]} rotation-y={-Math.PI / 2}><planeGeometry args={[1.6, 0.4]} /><meshStandardMaterial map={noteTex} /></mesh>
      {[[-0.7, 1.45], [0, 1.5], [0.7, 1.4], [-0.35, 1.05], [0.4, 1.05]].map(([z, y], i) => <mesh key={i} position={[-0.05, y, z]} rotation={[0, -Math.PI / 2, (i - 2) * 0.06]}><planeGeometry args={[0.45, 0.32]} /><meshStandardMaterial color="#e8e0c8" roughness={0.9} /></mesh>)}
    </group>
  );
}

function Houses() {
  return <><HouseDoors />{HOUSES.map(h => {
    const doorZ = h.door === 'n' ? h.z - halfZ(h) : h.z + halfZ(h), out = h.door === 'n' ? -1 : 1;
    return (
      <group key={h.n}>
        <mesh rotation-x={-Math.PI / 2} position={[h.x, 0.03, h.z]} receiveShadow material={M.planks()}><planeGeometry args={[halfX(h) * 2, halfZ(h) * 2]} /></mesh>
        <Sign text={`№${h.n}`} pos={[h.x + 1.6, 2.5, doorZ + out * 0.25]} rot={out < 0 ? Math.PI : 0} w={0.9} color="#1b3a73" bg="#e8dcc0" />
      </group>
    );
  })}</>;
}

function Bridge() {
  const deckLen = -262 - (RIVER.z0 - 3), cz = (-262 + RIVER.z0 - 3) / 2, w = DECK.x1 - DECK.x0;
  const deck = useMemo(() => meterBox(w, 0.5, deckLen), [w, deckLen]);
  return (
    <group>
      <mesh geometry={deck} position={[500, -0.22, cz]} material={M.planks()} receiveShadow castShadow />
      {/* аккуратный порожек-съезд на стыке деревянного настила и асфальта (убирает z-fighting) */}
      <mesh position={[500, 0.015, -261.82]} rotation-x={0.1} material={M.rust()} receiveShadow castShadow><boxGeometry args={[w, 0.032, 0.42]} /></mesh>
      {/* балки и опоры моста — ржавый металл */}
      {[-1, 1].map(s => <mesh key={s} position={[500 + s * (w / 2 - 0.2), -0.9, cz]} material={M.rust()} castShadow><boxGeometry args={[0.4, 0.8, deckLen]} /></mesh>)}
      {[-270, -284, -298, -312, -326, -340].map(z => [-1, 1].map(s => <mesh key={`${z}${s}`} position={[500 + s * 6, -3, z]} material={M.concrete()}><boxGeometry args={[1.4, 5, 1.4]} /></mesh>))}
      {/* перила с проёмами к трапам барж */}
      {([[DECK.x0, -1], [DECK.x1, 1]] as const).map(([x, s]) => {
        const gz = s < 0 ? BARGES[0].gz : BARGES[1].gz;
        return [[-266, gz + 2], [gz - 2, RIVER.z0 + 4]].map(([z0, z1], k) => <mesh key={`${x}${k}`} position={[x + s * 0.05, 0.55, (z0 + z1) / 2]} material={M.rust()}><boxGeometry args={[0.08, 0.08, Math.abs(z1 - z0)]} /></mesh>);
      })}
      {/* салун «Ржавый Якорь»: крыша и вывеска */}
      <mesh position={[500, 3.35, (SALOON.z0 + SALOON.z1) / 2]} material={M.iron()} castShadow receiveShadow><boxGeometry args={[SALOON.x1 - SALOON.x0 + 0.8, 0.12, SALOON.z1 - SALOON.z0 + 0.8]} /></mesh>
      <Sign text="«РЖАВЫЙ ЯКОРЬ»" sub="салун · ночлег · «Девятка»" pos={[500, 4.0, SALOON.z1 + 0.45]} w={6} />
      {/* ворота: высокая рама с поперечными балками и кронштейнами вывески, створки открываются по флагу gate */}
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh position={[500 + s * 6.2, 3.05, -262]} material={M.rust()} castShadow><boxGeometry args={[0.32, 6.1, 0.32]} /></mesh>
          <mesh position={[500 + s * 5.45, 5.2, -262]} rotation-z={s * 0.72} material={M.rust()} castShadow><boxGeometry args={[0.16, 1.8, 0.16]} /></mesh>
          <mesh position={[500 + s * 3.0, 5.05, -262]} material={M.rust()} castShadow><boxGeometry args={[0.14, 1.7, 0.14]} /></mesh>
        </group>
      ))}
      <mesh position={[500, 5.95, -262]} material={M.rust()} castShadow><boxGeometry args={[12.8, 0.28, 0.28]} /></mesh>
      <mesh position={[500, 4.25, -262]} material={M.rust()} castShadow><boxGeometry args={[12.6, 0.18, 0.18]} /></mesh>
      <Sign text="РЖАВЫЙ БРОД" sub="чужакам — оружие в кобуру" pos={[500, 5.1, -261.82]} w={7} />
      <Gate />
      <Sign text="ОРУЖИЕ · ГРИША" pos={[492.6, 3.0, -276]} rot={Math.PI / 2} w={2.6} />
      <Sign text="БАКАЛЕЯ · ТИМОФЕЙ" pos={[492.6, 3.0, -290]} rot={Math.PI / 2} w={2.6} />
      <Sign text="ХИМИЯ · БАБКА ФАЯ" pos={[507.4, 3.0, -280]} rot={-Math.PI / 2} w={2.6} />
      <Sign text="ХЛАМ · ЖОРА" pos={[507.4, 3.0, -294]} rot={-Math.PI / 2} w={2.6} />
    </group>
  );
}
function Gate() {
  const l = useRef<THREE.Group>(null!), r = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    const open = net.quest.stage > CH1_LAST && !!net.quest.flags.gate ? 1 : 0, k = l.current.userData.k ?? 0, n = k + (open - k) * Math.min(1, dt * 2);
    l.current.userData.k = n; l.current.rotation.y = n * 1.6; r.current.rotation.y = -n * 1.6;
  });
  const leaf = <mesh position={[3, 1.4, 0]} material={M.iron()} castShadow><boxGeometry args={[6, 2.6, 0.12]} /></mesh>;
  return <><group ref={l} position={[494, 0, -262.6]}>{leaf}</group><group ref={r} position={[506, 0, -262.6]} rotation-y={0}><group position={[-6, 0, 0]}>{leaf}</group></group></>;
}

/** Выход из пещеры: тёмный проём в скале и табличка над обзорной площадкой */
function CaveMouth() {
  return (
    <group>
      <VaultGate />
      <RoadSign n={0} /><RoadSign n={1} />
      <Billboard />
    </group>
  );
}
/** Указатели у обочины: щит на двух трубах. Спереди — для идущих от Убежища 67 на север, сзади — для идущих обратно */
const SIGN_TEXT: [string, number][][][] = [   // стрелка: 0 — вправо, π — влево, −π/2 — прямо
  [[['СОЛНЕЧНЫЕ ХОЛМЫ · 750 м', -Math.PI / 2], ['заправка «АТОМ-ОЙЛ» · 350 м', -Math.PI / 2]], [['УБЕЖИЩЕ 67', Math.PI], ['ШОССЕ № 7 · юг', -Math.PI / 2]]],
  [[['СОЛНЕЧНЫЕ ХОЛМЫ', Math.PI], ['РЖАВЫЙ БРОД · шоссе № 7', -Math.PI / 2]], [['СОЛНЕЧНЫЕ ХОЛМЫ', 0], ['УБЕЖИЩЕ 67 · 750 м', -Math.PI / 2]]],
];
function RoadSign({ n }: { n: number }) {
  const maps = useMemo(() => SIGN_TEXT[n].map(([big, low]) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 420; const g = c.getContext('2d')!; g.fillStyle = '#e2d6b4'; g.fillRect(0, 0, 1024, 420); g.strokeStyle = '#1b3a73'; g.lineWidth = 12; g.strokeRect(14, 14, 996, 392); g.fillStyle = '#1b3a73'; g.textBaseline = 'middle';
    const arrow = (x: number, y: number, a: number) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(58, 0); g.lineTo(6, -44); g.lineTo(6, -15); g.lineTo(-52, -15); g.lineTo(-52, 15); g.lineTo(6, 15); g.lineTo(6, 44); g.closePath(); g.fill(); g.restore(); };
    const row = ([t, a]: [string, number], y: number, px: number) => { g.font = `700 ${px}px Oswald, Bahnschrift, Arial Narrow, sans-serif`; const right = a === 0; g.fillText(t, right ? 52 : 178, y, 780); arrow(right ? 918 : 100, y - 2, a); };
    row(big, 122, 84); g.fillRect(40, 208, 944, 6); row(low, 306, 64);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }), [n]);
  const [x, z, ry] = ROAD_SIGNS[n];
  return <group position={[x, terrainAt(x, z), z]} rotation-y={ry}>
    {[-1.3, 1.3].map(x => <mesh key={x} position={[x, 1.4, 0]} material={M.rust()} castShadow><cylinderGeometry args={[0.06, 0.06, 2.9, 10]} /></mesh>)}
    <mesh position={[0, 2.35, 0]} material={M.rust()} castShadow><boxGeometry args={[3.5, 1.46, 0.14]} /></mesh>
    {maps.map((map, i) => <mesh key={i} position={[0, 2.35, i ? -0.08 : 0.08]} rotation-y={i ? Math.PI : 0}><planeGeometry args={[3.4, 1.39]} /><meshStandardMaterial map={map} roughness={0.8} /></mesh>)}
  </group>;
}
function Billboard() {
  const map = useMemo(() => textTexture(['ВАШ ДОМ ПОД КУПОЛОМ!', '«Купол-Строй» — места ещё есть* · *мест нет'], 1024, 448, { font: '700 84px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '500 40px Roboto Condensed, Segoe UI, sans-serif', color: '#1b3a73', bg: '#e8c47a', frame: true }), []);
  return (
    <group position={[528, 0, 40]} rotation-y={-Math.PI / 2 + 0.3}>
      {[-3, 3].map(x => <mesh key={x} position={[x, 3, 0]} material={M.rust()} castShadow><boxGeometry args={[0.25, 6, 0.25]} /></mesh>)}
      <mesh position={[0, 6.2, 0]} castShadow><boxGeometry args={[9, 3.9, 0.15]} /><meshStandardMaterial map={map} roughness={0.85} /></mesh>
    </group>
  );
}

// ——— NPC главы 2 и событие пустоши ———
export const npcLook = (n: Npc): Look => ({ sex: n.look?.sex ?? 'm', skin: SKIN_TONES[n.look?.skin ?? 1], hair: n.look?.hair ?? '', hairColor: n.look?.hairColor ?? '#2a2a2a', beard: !!n.look?.beard,
  suit: n.look?.suit ?? '#5a4a32', trim: n.look?.trim ?? '#8a6a3a', num: '', height: n.look?.height ?? 1, build: n.look?.build ?? 0.5, dirt: n.look?.dirt ?? 0.4, mood: n.look?.mood, ...faceFor(n.id, n.look?.sex), ...(n.look?.face && { face: n.look.face }), ...(n.look?.mark && { mark: n.look.mark }) });
function SurfaceNpcs() {
  const [, force] = useState(0), v = useRef(0);
  useFrame(() => { if (net.questVersion !== v.current) { v.current = net.questVersion; force(n => n + 1); } });
  const st = net.quest.stage;
  if (st <= CH1_LAST) return null;
  const f = net.quest.flags;
  return <>{NPCS.filter(n => n.look && levelAt(n.x) < 6 && n.stages?.includes(st) && (!n.show || flagOn(n.show)) && (!n.gone || !flagOn(n.gone))).map(n => <SNpc key={n.id} n={n} />)}</>;
}
const POWER_EXTRA = { bracelet: false, weapon: 'rifle', power: 'molot' as const }, NPC_EXTRA = { bracelet: false, weapon: false }, GUARD_EXTRA = { bracelet: false, weapon: true };
/** Житель: идёт к точке своего распорядка (dwellerPosAt). В Убежище 156 — через дверные проёмы (pathStep), а на другой ярус — сразу (лестницы — переходы) */
/** Таз сидящего над подушкой, м */
export const SIT_UP = 0.1; const sitAt = new THREE.Vector3();
export function SNpc({ n }: { n: Npc }) {
  const look = useMemo(() => npcLook(n), [n]);
  // на поверхности — рабочая одежда пустоши; комбинезон остаётся в убежищах и у тех, кто ходит в броне
  const extra = useMemo(() => { const e = n.id.startsWith('guard') || n.id === 'sheriff' || n.id === 'laptev' || n.id === 'h_guard' ? GUARD_EXTRA : n.power ? POWER_EXTRA : NPC_EXTRA; return levelAt(n.x) === 4 && !n.power ? { ...e, outfit: 'work' as const } : e; }, [n]);
  const ch = useCharacter(look, 'idle', extra);
  const [show, setShow] = useState(false), near = useRef(false);
  const gRef = useRef<THREE.Group>(null!);
  const cur = useRef({ x: n.x, z: n.z, yaw: n.yaw, w: 0, ox: 0, oz: 0, mood: '' }), arms = useMemo(() => ch ? makeHands(ch) : null, [ch]);
  useFrame((_, dt) => {
    if (!ch || !gRef.current) return;
    const goal = dwellerPosAt(n, net.worldTimeNow()), lv = levelAt(n.x), vault = lv >= 6, tier = (x: number, z: number) => lv === 7 ? V189.tier(z) : lv === 6 ? V156.tier(x) : 0;
    if (vault && (tier(goal.x, goal.z) !== tier(cur.current.x, cur.current.z) || Math.hypot(goal.x - cur.current.x, goal.z - cur.current.z) > 40)) { cur.current.x = goal.x; cur.current.z = goal.z; }
    const [tx, tz] = vault ? pathStep(cur.current.x, cur.current.z, goal.x, goal.z) : [goal.x, goal.z];
    const dx = tx - cur.current.x, dz = tz - cur.current.z, dist = Math.hypot(dx, dz);
    const talk = !!net.dlg.node && net.dlg.npc === (DLG_OF[n.id] ?? n.id);
    const moving = !talk && dist > 0.15;
    if (moving) {
      const step = Math.min(dist, dt * 1.9);
      cur.current.x += (dx / dist) * step; cur.current.z += (dz / dist) * step;
      cur.current.yaw = Math.atan2(dx, dz);
    } else {
      // поворачивается к собеседнику и к тому, на что реагирует; занятый делом (n.idle) — только при испуге
      const f = net.folk.get(n.id), hot = f && f.until > performance.now() ? f : null, who = talk ? eyesOfNear(cur.current.x, cur.current.z) : null;
      const to = hot && (!n.idle || hot.mood !== 'greet') ? Math.atan2(hot.x - cur.current.x, hot.z - cur.current.z) : who && !n.idle ? Math.atan2(who.x - cur.current.x, who.z - cur.current.z) : goal.yaw, d = Math.atan2(Math.sin(to - cur.current.yaw), Math.cos(to - cur.current.yaw));
      cur.current.yaw += d * (1 - Math.exp(-dt * (hot ? 9 : 4)));
    }
    const fk = net.folk.get(n.id), act = fk && fk.until > performance.now() ? fk : null, c = cur.current; if (act) c.mood = act.mood; c.w = THREE.MathUtils.damp(c.w, act ? 1 : 0, act ? 12 : 6, dt); if (c.w < 0.03) c.mood = '';
    const push = act?.mood === 'bump' ? 0.35 : 0, bx = act ? c.x - act.x : 0, bz = act ? c.z - act.z : 0, bl = Math.hypot(bx, bz) || 1; c.ox = THREE.MathUtils.damp(c.ox, push * bx / bl, 9, dt); c.oz = THREE.MathUtils.damp(c.oz, push * bz / bl, 9, dt);
    gRef.current.position.set(cur.current.x + c.ox, terrainAt(cur.current.x, cur.current.z) - (n.id === 'v163_g1' && net.quest.flags.v163_lida_water ? 1.1 : 0), cur.current.z + c.oz);   // Лидия (сон 163) уходит в воду
    const clip = c.mood === 'scared' ? 'crouch' : c.mood === 'hands' || c.mood === 'cheer' ? 'idle' : c.mood === 'alert' ? 'aim' : moving ? 'walk' : talk && !n.idle ? 'talk' : n.id.startsWith('guard') || n.id === 'h_guard' ? 'pistolIdle' : n.idle ?? 'idle'; if (ch.anim !== clip) ch.play(clip, { fade: 0.3 });
    moveLips(ch.face, n.name); ch.look(eyesOfNear(cur.current.x, cur.current.z));
    ch.update(dt); ch.root.rotation.y = cur.current.yaw; if (n.sit) { const pv = ch.root.getObjectByName('pelvis'); ch.root.position.set(0, 0, 0); if (pv && !moving) { gRef.current.updateMatrixWorld(true); gRef.current.worldToLocal(pv.getWorldPosition(sitAt)); ch.root.position.set(-sitAt.x, n.sit + SIT_UP - sitAt.y, -sitAt.z); } }
    if (arms && c.mood && c.mood !== 'bump' && c.mood !== 'alert' && !(c.mood === 'greet' && (n.idle || talk)) && near.current) arms.folk(c.mood, performance.now() / 1000, c.w);
    const nn = Math.hypot(net.me.x - cur.current.x, net.me.z - cur.current.z) < 9; if (nn !== near.current) { near.current = nn; setShow(nn); }
  });
  return (
    <group ref={gRef} position={[n.x, 0, n.z]}>
      {ch && <primitive object={ch.root} />}
      {show && <Html position={[0, 2.1, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="nametag npc">{n.name}</div></Html>}
    </group>
  );
}

const PROPHET: Look = { sex: 'm', skin: SKIN_TONES[2], hair: 'Hair_Long', hairColor: '#8a3a1a', beard: true, suit: '#6a3a1a', trim: '#b8452e', num: '', height: 1.02, build: 0.3, dirt: 0.9 };
function EventProp() {
  const [ev, setEv] = useState(net.quest.ev ?? null);
  useFrame(() => { const e = net.quest.ev ?? null; if ((e?.kind ?? '') + (e?.done ? '1' : '0') + (e?.kind === 'prophet' ? '' : (e?.x ?? '')) !== (ev?.kind ?? '') + (ev?.done ? '1' : '0') + (ev?.kind === 'prophet' ? '' : (ev?.x ?? ''))) setEv(e ? { ...e } : null); });
  const blink = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { if (blink.current) blink.current.visible = Math.sin(clock.elapsedTime * 9) > 0; });
  if (!ev) return null;
  const at: [number, number, number] = [ev.x, terrainAt(ev.x, ev.z), ev.z];
  switch (ev.kind) {
    case 'caravan': return <group position={at}>
      <mesh position={[0, 1.1, 0]} material={M.planks()} castShadow><boxGeometry args={[1.8, 0.8, 3.2]} /></mesh>
      <mesh position={[0, 1.7, 0]} rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.95, 0.95, 3.0, 16, 1, true, 0, Math.PI]} /><meshStandardMaterial color="#cdbb94" side={THREE.DoubleSide} roughness={0.95} /></mesh>
      {[-1.1, 1.1].flatMap(z => [-1, 1].map(s => <mesh key={`${z}${s}`} position={[s * 0.95, 0.45, z]} rotation-z={Math.PI / 2} material={M.planks()}><cylinderGeometry args={[0.45, 0.45, 0.1, 14]} /></mesh>))}
      <Inst name="wooden_military_crate" list={[[1.6, 0.5, 0.4, 1], [-1.8, -1, 1.2, 1]]} />
    </group>;
    case 'convoy': return <group position={at}>
      <mesh position={[0, 1.1, 0]} material={M.planks()} castShadow><boxGeometry args={[2, 0.9, 3.8]} /></mesh>
      <mesh position={[0, 1.8, -0.2]} rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[1.05, 1.05, 3.0, 16, 1, true, 0, Math.PI]} /><meshStandardMaterial color="#4a7a7a" side={THREE.DoubleSide} roughness={0.95} /></mesh>
      {[-1.3, 1.3].flatMap(z => [-1, 1].map(s => <mesh key={`${z}${s}`} position={[s * 1.05, 0.5, z]} rotation-z={Math.PI / 2} material={M.rust()}><cylinderGeometry args={[0.5, 0.5, 0.12, 16]} /></mesh>))}
      <mesh position={[0, 0.9, 2.6]} rotation-x={-0.3} material={M.rust()}><boxGeometry args={[0.1, 0.1, 1.8]} /></mesh>
      <Sign text="МЕДНЫЙ ПУТЬ" sub="торг на привале" pos={[1.03, 1.15, 0]} rot={Math.PI / 2} w={2.4} color="#e8c070" />
      <Inst name="wooden_military_crate" list={[[2, 1.2, 0.3, 1], [-2.1, -0.6, 1.1, 1], [-2.3, 1, 0.4, 0.8]]} />
      <Inst name="metal_jerrycan" list={[[1.6, -1.4, 0, 1]]} />
    </group>;
    case 'doll': return <group position={at}>
      <mesh position={[0, 0.25, 0]} castShadow><boxGeometry args={[0.22, 0.32, 0.14]} /><meshStandardMaterial color="#e86aa0" /></mesh>
      <mesh position={[0, 0.5, 0]} castShadow><sphereGeometry args={[0.13, 12, 10]} /><meshStandardMaterial color="#f3d0b6" /></mesh>
      <mesh ref={blink} position={[0, 0.3, 0.08]}><sphereGeometry args={[0.03, 6, 6]} /><meshBasicMaterial color="#ff2010" /></mesh>
    </group>;
    case 'corpse': return <group position={at}>
      <mesh position={[0, 0.18, 0]} rotation-z={Math.PI / 2} castShadow><capsuleGeometry args={[0.22, 1.2, 4, 10]} /><meshStandardMaterial color="#4a3a2a" roughness={1} /></mesh>
      <mesh position={[0.6, 0.12, 0.5]} castShadow><boxGeometry args={[0.45, 0.22, 0.3]} /><meshStandardMaterial color="#5a4a2e" /></mesh>
    </group>;
    case 'robot': return <group position={at}>
      <mesh position={[0, 1.0, 0]} material={M.shutter('#c9a227')} castShadow><boxGeometry args={[1.1, 1.6, 0.9]} /></mesh>
      <mesh position={[0, 2.0, 0]} castShadow><sphereGeometry args={[0.35, 14, 10]} /><meshStandardMaterial color="#8a9aa0" metalness={0.7} roughness={0.35} /></mesh>
      <mesh position={[0, 2.05, 0.3]}><boxGeometry args={[0.4, 0.1, 0.05]} /><meshBasicMaterial color="#59ff7a" /></mesh>
      <mesh position={[0, 0.15, 0]} material={M.rust()}><cylinderGeometry args={[0.5, 0.6, 0.3, 16]} /></mesh>
      <Sign text="ЛАРЁК" pos={[0, 1.4, 0.46]} w={0.9} />
    </group>;
    case 'picnic': return <group position={at}>
      <Inst name="wooden_picnic_table" list={[[0, 0, 0.6, 1]]} />
      <mesh rotation-x={-Math.PI / 2} position={[1.8, 0.03, 0.4]}><planeGeometry args={[1.6, 1.2]} /><meshStandardMaterial color="#b8322a" roughness={1} /></mesh>
    </group>;
    case 'prophet': return <ProphetNpc x={ev.x} z={ev.z} done={!!ev.done} />;
    default: return null;
  }
}
function ProphetNpc({ x, z, done }: { x: number; z: number; done: boolean }) {
  const ch = useCharacter(PROPHET, 'talk', NPC_EXTRA);
  const gRef = useRef<THREE.Group>(null!);
  const st = useRef({ x, z, doneAt: -1 });
  useFrame(({ clock }, dt) => {
    if (!ch || !gRef.current) return;
    if (done && st.current.doneAt < 0) st.current.doneAt = clock.elapsedTime;
    if (!done) { st.current.x = x; st.current.z = z; st.current.doneAt = -1; }
    const walking = done && st.current.doneAt >= 0 && clock.elapsedTime - st.current.doneAt > 3;
    if (walking) st.current.x += 1.5 * dt;
    gRef.current.position.set(st.current.x, terrainAt(st.current.x, st.current.z), st.current.z);
    const clip = walking ? 'walk' : 'talk';
    if (ch.anim !== clip) ch.play(clip, { fade: 0.3 });
    moveLips(ch.face, 'Проповедник Ржавчины');
    ch.update(dt);
    ch.root.rotation.y = walking ? Math.PI / 2 : Math.atan2(net.me.x - st.current.x, net.me.z - st.current.z);
  });
  return <group ref={gRef} position={[x, terrainAt(x, z), z]}>{ch ? <primitive object={ch.root} /> : null}</group>;
}
const tmpV = new THREE.Vector3();

/** Свет хаба: салун и фонари — только когда отряд на поверхности рядом с хабом */
function HubLights() {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { g.current.visible = levelAt(net.me.x) === 4 && net.me.z < -20; });
  return (
    <group ref={g}>
      {[-270, -300, -328].map(z => <mesh key={z} position={[492.6, 3.75, z]} material={lampMat}><sphereGeometry args={[0.16, 8, 6]} /></mesh>)}
    </group>
  );
}

/** Источники радиации (А1): ржавые бочки Poly Haven с зелёной течью и светящиеся лужи с анимированным шейдером */
function RadSpots() {
  const barrels = useMemo(() => RAD_SPOTS.filter(s => s.kind === 'barrel').map((s, i) => [s.x, s.z, i * 1.1, 1] as P), []);
  const puddles = useMemo(() => RAD_SPOTS.filter(s => s.kind === 'puddle'), []);
  const barrelSpots = useMemo(() => RAD_SPOTS.filter(s => s.kind === 'barrel'), []);
  const puddleMat = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      uniform float uTime; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
      void main() {
        vec2 c = vUv * 2.0 - 1.0;
        float w = n(c * 3.5 + uTime * 0.25) * 0.22 + n(c * 7.0 - uTime * 0.4) * 0.1;
        float d = length(c) + w - 0.14;
        float alpha = smoothstep(0.95, 0.48, d);
        if (alpha < 0.02) discard;
        float pulse = 0.8 + 0.2 * sin(uTime * 2.2 + n(c * 4.0) * 6.0);
        float core = smoothstep(0.65, 0.05, d);
        vec3 darkEdge = vec3(0.08, 0.16, 0.06);
        vec3 toxic = vec3(0.28, 0.92, 0.16) * pulse;
        vec3 col = mix(darkEdge, toxic, core * 0.85 + n(c * 6.0 + uTime * 0.3) * 0.25);
        gl_FragColor = vec4(col, alpha * 0.88);
      }`,
  }), []);
  const oozeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#38c824', emissive: '#4dff2e', emissiveIntensity: 1.5, roughness: 0.25, transparent: true, opacity: 0.82 }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    puddleMat.uniforms.uTime.value = t;
    oozeMat.emissiveIntensity = 1.2 + Math.sin(t * 2.8) * 0.35;
  });
  return (
    <group>
      <Inst name="barrel_03" list={barrels} />
      {barrelSpots.map((s, i) => (
        <group key={s.id} position={[s.x, 0, s.z]}>
          {/* органичная светящаяся лужица утечки и предупреждающая полоса на бочке */}
          <mesh rotation-x={-Math.PI / 2} position={[0.22, 0.035, 0.14]} material={puddleMat} raycast={() => null}><planeGeometry args={[2.1 + (i % 3) * 0.3, 2.1 + (i % 3) * 0.3]} /></mesh>
          <mesh position={[0, 0.52, 0]} material={oozeMat}><cylinderGeometry args={[0.315, 0.315, 0.1, 16, 1, true]} /></mesh>
        </group>
      ))}
      {puddles.map(s => (
        <mesh key={s.id} position={[s.x, 0.04, s.z]} rotation-x={-Math.PI / 2} material={puddleMat} raycast={() => null}>
          <planeGeometry args={[s.r * 1.9, s.r * 1.9]} />
        </mesh>
      ))}
      {/* ядро реактора «Буревестника»: слабое зелёное свечение в гондоле */}
      <mesh position={[1264, 0.05, 311]} rotation-x={-Math.PI / 2} material={puddleMat} raycast={() => null}><planeGeometry args={[5.5, 5.5]} /></mesh>
    </group>
  );
}

/** Мир, который не знает, что умер (А3): мачты сирены, почтовые ящики, светофор, часы 9:47, расписание */
function OldWorldRoutine() {
  const sirenBeacons = useRef<THREE.MeshStandardMaterial[]>([]);
  const lightMats = useMemo(() => ({
    red: new THREE.MeshStandardMaterial({ color: '#300', emissive: '#ff2418', emissiveIntensity: 0 }),
    yellow: new THREE.MeshStandardMaterial({ color: '#320', emissive: '#ffbe20', emissiveIntensity: 0 }),
    green: new THREE.MeshStandardMaterial({ color: '#031', emissive: '#28ff58', emissiveIntensity: 0 }),
  }), []);
  const tvMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#111618', emissive: '#68b8ff', emissiveIntensity: 0 }), []);
  const nightLampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 0 }), []);
  const flickLampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 0 }), []);
  const sprayRef = useRef<THREE.Group>(null!);
  const clockFace = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d')!;
    g.fillStyle = '#e8dfc8'; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a3228'; g.lineWidth = 6; g.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.beginPath(); g.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46); g.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54); g.lineWidth = i % 3 === 0 ? 4 : 2; g.stroke();
    }
    // стрелки навеки застыли на 9:47
    const hAng = ((9 + 47 / 60) / 12) * Math.PI * 2, mAng = (47 / 60) * Math.PI * 2;
    g.strokeStyle = '#181410'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(hAng) * 32, 64 - Math.cos(hAng) * 32); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.sin(mAng) * 46, 64 - Math.cos(mAng) * 46); g.stroke();
    g.fillStyle = '#8a2a1e'; g.beginPath(); g.arc(64, 64, 4, 0, Math.PI * 2); g.fill();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime, rt = net.routine;
    // маяки мачт сирены
    const sGlow = rt.siren ? 1.5 + Math.sin(t * 7) * 1.2 : 0;
    for (const m of sirenBeacons.current) if (m) m.emissiveIntensity = sGlow;
    // светофор (90 с цикл)
    const tc = trafficState(net.stats.tick / SERVER_HZ);
    lightMats.red.emissiveIntensity = tc === 'red' ? 3 : 0;
    lightMats.yellow.emissiveIntensity = tc === 'yellow' ? 3 : 0;
    lightMats.green.emissiveIntensity = tc === 'green' ? 3 : 0;
    // вечерний телевизор в доме №12
    tvMat.emissiveIntensity = rt.tv ? 1.4 + Math.sin(t * 17) * 0.35 : 0;
    // ночные уличные фонари (3 из 8, один мигает)
    nightLampMat.emissiveIntensity = rt.lamps ? 2.2 : 0;
    flickLampMat.emissiveIntensity = rt.lamps ? (Math.sin(t * 19) * Math.sin(t * 7.3) > -0.35 ? 2.0 : 0.15) : 0;
    // разбрызгиватели на газонах (06:00)
    if (sprayRef.current) {
      sprayRef.current.visible = rt.sprinklers;
      if (rt.sprinklers) sprayRef.current.rotation.y = t * 1.6;
    }
  });

  return (
    <group>
      {/* 3 мачты-громкоговорителя гражданской обороны */}
      {SIREN_MASTS.map(([x, z], i) => (
        <group key={`siren-${i}`} position={[x, 0, z]}>
          <mesh position-y={4.5} material={M.rust()} castShadow><cylinderGeometry args={[0.1, 0.18, 9, 8]} /></mesh>
          <mesh position-y={8.4} material={M.plate()}><cylinderGeometry args={[0.32, 0.32, 0.25, 10]} /></mesh>
          {[0, 2.1, 4.2].map((a, j) => (
            <mesh key={j} position={[Math.sin(a) * 0.45, 8.65, Math.cos(a) * 0.45]} rotation={[Math.PI / 2, 0, -a]} material={M.rust()} castShadow>
              <coneGeometry args={[0.26, 0.65, 10, 1, true]} />
            </mesh>
          ))}
          <mesh position-y={9.15}><sphereGeometry args={[0.14, 10, 8]} />
            <meshStandardMaterial ref={el => { if (el) sirenBeacons.current[i] = el; }} color="#401010" emissive="#ff3020" emissiveIntensity={0} />
          </mesh>
        </group>
      ))}
      {/* почтовые ящики Солнечных Холмов; будка Почтаря — в Points.tsx */}
      {MAILBOXES.map(m => (
        <group key={m.id} position={[m.x, 0, m.z]}>
          <mesh position-y={0.55} material={M.planks()} castShadow><boxGeometry args={[0.09, 1.1, 0.09]} /></mesh>
          <mesh position-y={1.16} material={M.shutter(m.house === 0 ? '#2e5c8a' : '#8c4a38')} castShadow><boxGeometry args={[0.26, 0.22, 0.44]} /></mesh>
          <mesh position={[0.15, 1.24, 0.05]} material={M.shutter('#d84a32')}><boxGeometry args={[0.03, 0.16, 0.08]} /></mesh>
        </group>
      ))}
      {/* светофор на перекрёстке шоссе №7 */}
      <group position={[TRAFFIC_POS[0] + 1.8, 0, TRAFFIC_POS[1] - 1.2]}>
        <mesh position-y={2.4} material={M.rust()} castShadow><cylinderGeometry args={[0.08, 0.11, 4.8, 8]} /></mesh>
        <mesh position={[-0.9, 4.5, 0]} rotation-z={Math.PI / 2} material={M.rust()}><cylinderGeometry args={[0.06, 0.06, 2.0, 8]} /></mesh>
        <mesh position={[-1.6, 4.1, 0]} material={M.plate()} castShadow><boxGeometry args={[0.38, 1.05, 0.32]} /></mesh>
        <mesh position={[-1.6, 4.42, 0.17]} material={lightMats.red}><circleGeometry args={[0.11, 12]} /></mesh>
        <mesh position={[-1.6, 4.1, 0.17]} material={lightMats.yellow}><circleGeometry args={[0.11, 12]} /></mesh>
        <mesh position={[-1.6, 3.78, 0.17]} material={lightMats.green}><circleGeometry args={[0.11, 12]} /></mesh>
      </group>
      {/* остановившиеся часы 9:47 */}
      {STOPPED_CLOCK_SPOTS.map((c, i) => (
        <mesh key={`clk-${i}`} position={[c.x, c.y, c.z]} rotation-y={c.ry}>
          <circleGeometry args={[0.28, 20]} />
          <meshStandardMaterial map={clockFace} roughness={0.6} />
        </mesh>
      ))}
      {/* вечерний телевизор в доме №12 (светится в 18:00) */}
      <mesh position={[425.87, 0.91, 80.67]} material={tvMat}><planeGeometry args={[0.52, 0.38]} /></mesh>
      {/* ночные фонари Солнечных Холмов (3 из 8, один мигает) */}
      <mesh position={[425, 3.9, 90.5]} material={nightLampMat}><sphereGeometry args={[0.2, 8, 6]} /></mesh>
      <mesh position={[455, 3.9, 90.5]} material={flickLampMat}><sphereGeometry args={[0.2, 8, 6]} /></mesh>
      <mesh position={[485, 3.9, 90.5]} material={nightLampMat}><sphereGeometry args={[0.2, 8, 6]} /></mesh>
      {/* разбрызгиватели на газонах (06:00: облачка пыли + 1 ржавая струя) */}
      <group ref={sprayRef} visible={false}>
        {[[430, 86], [450, 86], [470, 86], [430, 104], [450, 104], [490, 104]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.45, z]} raycast={() => null}>
            <coneGeometry args={[i === 1 ? 0.9 : 1.4, 1.0, 10, 1, true]} />
            <meshBasicMaterial color={i === 1 ? '#b8683a' : '#cbbca0'} transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function Surface() {
  return (
    <group name="surface">
      <Wasteland />
      <River />
      <SurfaceBoxes />
      <Places />
      <Houses /><Hills />
      <Bridge /><Rustford />
      <CaveMouth />
      <Props />
      <RadSpots />
      <OldWorldRoutine />
      <Campfires />
      <HubLights />
      <SurfaceNpcs />
      <EventProp />
      <Station /><BaseView />
    </group>
  );
}
