// Поверхность (M4, глава 2): долина у выхода из Убежища 67 — пригород Солнечные Холмы, шоссе №7, река Медянка и хаб
// Ржавый Брод на мосту. Столкновения — packages/shared/src/surface.ts (пол долины ровный, y = 0); здесь только вид:
// рельеф холмов за границей долины, текстуры и модели Poly Haven (CC0, apps/client/public/assets/CREDITS.md), небо HDRI.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { inZone, RAMPS, PARKING, WORLD, SURF, ROAD, HOUSES, HOUSE_HALF, RIVER, DECK, BARGES, SALOON, NPCS, SKIN_TONES, PATHS, PLACES, CH1_LAST, RAD_SPOTS, SIREN_MASTS, MAILBOXES, POSTMAN_BOOTH, TRAFFIC_POS, STOPPED_CLOCK_SPOTS, SERVER_HZ, trafficState, levelAt, dwellerPosAt, type Box, type Look, type Npc } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { BaseView, Station } from './baseView';
import { loadGLTF } from './char/character';
import { moveLips } from './voice';
import { eyesOfNear } from './gaze';
import { useCharacter } from './char/useCharacter';
import { textTexture } from './Level';
import { Html } from '@react-three/drei';
import { Places, isPlaceBox } from './Places';
import { Campfires } from './Campfire';

const ASSETS = `${import.meta.env.BASE_URL}assets/`;
const texLoader = new THREE.TextureLoader();

const M = {
  concrete: () => pbr('cracked_concrete_wall', 3),
  planks: () => pbr('weathered_planks', 2),
  iron: () => pbr('rusty_corrugated_iron', 2, { metal: 0.5 }),
  rust: () => pbr('rusty_metal_02', 2, { metal: 0.6 }),
  plate: () => pbr('metal_plate', 2, { metal: 0.5 }),
  shutter: (color: string) => pbr('painted_metal_shutter', 2.5, { color }),
};
const HOUSE_PAINT = ['#d9c9a4', '#b8c9b0', '#d6b3a0', '#a9bccb', '#d8d0b8', '#c9b28a', '#c4a9b8'];
const dark = new THREE.MeshBasicMaterial({ color: '#0b0907' });
const lampMat = new THREE.MeshStandardMaterial({ color: '#fff0c8', emissive: '#ffcf7a', emissiveIntensity: 2.4 });

// ——— рельеф: холмы и столовые горы за границей долины, русло реки; пол долины — отдельная плоскость на y = 0 ———
const perm = (() => { let s = 77; return Array.from({ length: 512 }, () => ((s = (s * 9301 + 49297) % 233280) / 233280)); })();
function vnoise(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, h = (a: number, b: number) => perm[(((a * 374761393) ^ (b * 668265263)) >>> 0) % 512];
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v;
}
const fbm = (x: number, y: number, o = 4) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * vnoise(x * f, y * f); f *= 2.03; a *= 0.5; } return s; };
const sstep = (x: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RIVER_BED = -2.6;
function hillHeight(x: number, z: number) {
  const dx = Math.max(0, SURF.x0 + 2 - x, x - SURF.x1 + 2), dz = Math.max(0, SURF.z0 + 2 - z, z - SURF.z1 + 2), out = Math.hypot(dx, dz);
  let h = out <= 0 ? -0.05 : sstep(out, 0, 70) * (6 + fbm(x * 0.012, z * 0.012) * 46) + sstep(out, 120, 320) * Math.pow(fbm(x * 0.006 + 5, z * 0.006), 2) * 160 + (fbm(x * 0.08, z * 0.08) - 0.5) * 1.5 * sstep(out, 0, 10);
  const inRiver = Math.min(z - RIVER.z0, RIVER.z1 - z);                 // русло тянется через холмы — каньон
  if (inRiver > -6) h = THREE.MathUtils.lerp(h, RIVER_BED, sstep(inRiver, -6, 2));
  return h;
}

function groundMaterial() {
  const g = pbr('dry_ground_rocks', 4), sand = pbr('sand_01', 3);
  const mat = new THREE.MeshStandardMaterial({ map: g.map, normalMap: g.normalMap, roughness: 0.95, metalness: 0 });
  const u = { uSand: { value: sand.map } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vW; uniform sampler2D uSand;\nfloat gh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }\nfloat gn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(gh(i),gh(i+vec2(1,0)),f.x),mix(gh(i+vec2(0,1)),gh(i+vec2(1,1)),f.x),f.y); }\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 wuv = vW.xz / 4.0;
        vec3 ground = mix(texture2D(map, wuv).rgb, texture2D(map, wuv * 0.23 + 0.37).rgb, smoothstep(0.3, 0.7, gn(vW.xz * 0.05)));
        vec3 sandC = texture2D(uSand, vW.xz / 3.0).rgb * vec3(1.05, 0.98, 0.9);
        float sandM = smoothstep(0.45, 0.7, gn(vW.xz * 0.018) * 0.8 + gn(vW.xz * 0.11) * 0.25);
        vec3 col = mix(ground, sandC, sandM) * (0.82 + 0.32 * gn(vW.xz * 0.004));
        col = mix(col, vec3(0.32, 0.27, 0.2), smoothstep(-0.3, -1.6, vW.y));   // мокрый ил у реки
        diffuseColor.rgb *= col;`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vW.xz / 4.0).xyz * 2.0 - 1.0; mapN.xy *= normalScale; normal = normalize(tbn * mapN);`);
  };
  mat.customProgramCacheKey = () => 'surface-ground';
  return mat;
}

function Terrain() {
  const { hills, floor, mat } = useMemo(() => {
    const mat = groundMaterial();
    const hills = new THREE.PlaneGeometry(1400, 1400, 140, 140); hills.rotateX(-Math.PI / 2); hills.translate(SURF.cx, 0, 7);
    const p = hills.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, hillHeight(p.getX(i), p.getZ(i)));
    hills.computeVertexNormals();
    // пол долины: две части — к югу и к северу от реки
    const floor = [[SURF.x0 - 2, SURF.x1 + 2, RIVER.z1, SURF.z1 + 2], [SURF.x0 - 2, SURF.x1 + 2, SURF.z0 - 2, RIVER.z0]].map(([x0, x1, z0, z1]) => {
      const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g;
    });
    return { hills, floor, mat };
  }, []);
  return (
    <>
      {/* холмы лучу камеры не нужны (за границей долины не пройти) — без raycast, иначе 40 тыс. треугольников каждый кадр */}
      <mesh geometry={hills} material={mat} receiveShadow raycast={() => null} />
      {floor.map((g, i) => <mesh key={i} geometry={g} material={mat} receiveShadow />)}
    </>
  );
}

/** Лента дороги по ломаной: асфальт road_damaged, v — по длине в метрах */
export function ribbon(pts: [number, number][], width: number, y: number) {
  const pos: number[] = [], uv: number[] = [], idx: number[] = []; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const nx = -dz / l * width / 2, nz = dx / l * width / 2;
    if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    pos.push(pts[i][0] + nx, y, pts[i][1] + nz, pts[i][0] - nx, y, pts[i][1] - nz); uv.push(0, len / width, 1, len / width);
    if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { g.setIndex(idx.map((_, i) => idx[i - (i % 3) + [0, 2, 1][i % 3]])); g.computeVertexNormals(); }
  return g;
}
function Roads() {
  const road = useMemo(() => { const m = pbr('road_damaged', 1); m.map!.repeat.set(1, 1); return m; }, []);
  const hw = useMemo(() => ribbon([[514, 176], ...ROAD, [500, -66]], 9, 0.02), []);
  const street = useMemo(() => ribbon([[418, 95], [460, 95.5], [513, 95]], 7, 0.025), []);
  return <><mesh geometry={hw} material={road} receiveShadow /><mesh geometry={street} material={road} receiveShadow /></>;
}

// ——— модели Poly Haven: инстансы по списку [x, z, поворот, масштаб, y] ———
export type P = [number, number, number?, number?, number?];
export function Inst({ name, list, shadow = true }: { name: string; list: P[]; shadow?: boolean }) {
  const [g, setG] = useState<THREE.Group | null>(null);
  useEffect(() => {
    let off = false;
    loadGLTF(`props/${name}.glb`).then(gl => {
      if (off) return;
      const src = gl.scene; src.updateMatrixWorld(true);
      const grp = new THREE.Group();
      src.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        m.geometry.morphAttributes = {};   // у обода в файле лишние morph-цели: с экземплярами three падает на каждом кадре
        const im = new THREE.InstancedMesh(m.geometry, m.material, list.length), local = m.matrixWorld.clone(), t = new THREE.Matrix4();
        list.forEach(([x, z, ry = 0, s = 1, y = 0], i) => im.setMatrixAt(i, t.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s)).multiply(local)));
        im.castShadow = shadow; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im);
      });
      setG(grp);
    }).catch(() => {});
    return () => { off = true; };
  }, [name, list]);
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
    const lampsBridge: P[] = [-70, -86, -100, -116, -128].flatMap(z => [[492.4, z, Math.PI / 2], [507.6, z, -Math.PI / 2]] as P[]);
    // окраина долины: крупные валуны и сухие деревья у границ, мелочь — по всей долине
    const edge = (n: number, seed: number) => scatter(n * 4, seed, 6).filter(([x, z]) => x < SURF.x0 + 25 || x > SURF.x1 - 25 || z > SURF.z1 - 20).slice(0, n);
    return {
      lamps: [...lampsStreet, ...lampsBridge],
      boulders: edge(26, 11).map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 3.2, -0.3] as P),
      boulders2: edge(30, 23).map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 2.4, -0.1] as P),
      trees: [...edge(10, 31), ...scatter(8, 37, 10)].map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 1.2, -0.2] as P),
      branches: scatter(40, 41, 4), bushes: scatter(40, 53, 4).map(([x, z, r, s]) => [x, z, r, (s ?? 1) * 1.4] as P),
      rims: scatter(8, 67, 3),
      tyres: scatter(14, 61, 3).map(([x, z, r]) => [x, z, r, 1.6, 0.48] as P),
      barriers: [[511, 70, 0.1], [513.6, 69.4, -0.2], [506, 20, 0], [508.4, 20.4, 0.15], [508, -40, 0.05], [510.2, -40.3, -0.1], [497, -58.5, 0.2], [503.5, -58.2, -0.15]] as P[],
      hydrants: [[432, 88.6, 0], [468, 101.4, Math.PI]] as P[],
      boxes: [[428, 91, 0.3], [496, 101, 2]] as P[],
    };
  }, []);
  return (
    <>
      <Inst name="street_lamp_01" list={L.lamps} />
      <Inst name="namaqualand_boulder_02" list={L.boulders} />
      <Inst name="namaqualand_boulder_05" list={L.boulders2} />
      <Inst name="dead_tree_trunk_02" list={L.trees} />
      <Inst name="dry_branches_medium_01" list={L.branches} shadow={false} />
      <Inst name="wild_rooibos_bush" list={L.bushes} shadow={false} />
      <Inst name="old_tyre" list={L.tyres} />
      <Inst name="concrete_road_barrier" list={L.barriers} />
      <Inst name="rusted_wheel_rim_01" list={L.rims} />
      <Inst name="old_military_crate" list={[[519, -129, 0.1, 1], [480.5, -131, 1.5, 1], [430, 103, 0.8, 1]]} />
      <Inst name="fire_hydrant" list={L.hydrants} />
      <Inst name="utility_box_01" list={L.boxes} />
      {/* хаб: товары на прилавках, верстак, бочки-жаровни, генератор */}
      <Inst name="metal_jerrycan" list={[[493.6, -91, 0.4, 1, 0.95], [493.9, -89.2, 2, 1, 0.95]]} />
      <Inst name="vintage_radio_transceiver" list={[[506.3, -93.6, -Math.PI / 2, 1, 0.95], [500.2, -144.6, Math.PI, 0.8, 1.1]]} />
      <Inst name="Television_01" list={[[506.3, -95, -Math.PI / 2, 1, 0.95]]} />
      <Inst name="propane_tank" list={[[506.1, -81.1, 0, 1, 0.95], [506.3, -79, 0, 0.8, 0.95]]} />
      <Inst name="metal_tool_chest" list={[[506.6, -103.2, -Math.PI / 2, 1, 0.95]]} />
      <Inst name="tool_cart" list={[[508.6, -102, Math.PI, 1]]} />
      <Inst name="portable_generator" list={[[508.8, -106.4, 0.6, 1], [519.5, -120.5, 0, 1]]} />
      <Inst name="worn_metal_rack" list={[[493.2, -77.6, Math.PI / 2, 1], [508.8, -126, -Math.PI / 2, 1], [523.6, -127, -Math.PI / 2, 1]]} />
      <Inst name="wooden_military_crate" list={[[493.4, -74.2, 1.6, 1], [493.4, -74.2, 1.5, 1, 0.46], [515.5, -128, 0, 1], [520, -128.2, 0.2, 1], [474.4, -45.5, 1, 1], [486, 92.6, 0.3, 1]]} />
      <Inst name="barrel_03" list={[[491.5, -84, 0, 1], [508.6, -87, 1, 1], [515.2, -101.5, 0, 1], [477.6, -101, 2, 1], [470, -58, 0, 1.2], [461, 95.5, 0, 1.2], [497, 92, 0, 1.2], [502, -30, 0, 1.2]]} />
      <Inst name="Barrel_01" list={[[491.6, -98, 0, 1], [508.4, -71.5, 0, 1], [524.2, -123, 0, 1], [479, -131.5, 0, 1]]} />
      <Inst name="wooden_picnic_table" list={[[499.5, -122, 0, 1], [499.5, -112, Math.PI, 1]]} />
      <Inst name="caged_hanging_light" list={[[500, -137, 0, 1, 3.3], [500, -143, 0, 1, 3.3]]} />
      <Inst name="Shelf_01" list={[[498, -145.6, 0, 1], [502, -145.6, 0, 1]]} />
      <Inst name="WoodenTable_03" list={[[433, 107, 0, 1.15], [486.5, 106.8, Math.PI, 1]]} />
    </>
  );
}

// ——— постройки ———
export function Sign({ text, pos, rot = 0, w = 3.6, sub, color = '#e8b83a', bg = 'rgba(20,14,8,.92)' }: { text: string; pos: [number, number, number]; rot?: number; w?: number; sub?: string; color?: string; bg?: string }) {
  const map = useMemo(() => textTexture(sub ? [text, sub] : [text], 1024, 220, { font: '700 96px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '500 44px Roboto Condensed, Segoe UI, sans-serif', color, bg, frame: true }), [text, sub, color, bg]);
  return <mesh position={pos} rotation-y={rot}><planeGeometry args={[w, w * 220 / 1024]} /><meshStandardMaterial map={map} roughness={0.8} side={THREE.DoubleSide} /></mesh>;
}

/** Стены поверхности: дома пригорода (крашеный бетон), салун (доски); прочее — по виду коробки */
function SurfaceBoxes() {
  const boxes = useMemo(() => WORLD.boxes.filter(b => b.x > 250 && !isPlaceBox(b) && b.kind !== 'bound' && b.kind !== 'water' && b.kind !== 'build' && b.kind !== 'pump'), []);
  return <>{boxes.map((b, i) => <SBox key={i} b={b} />)}</>;
}
const inSaloon = (b: Box) => b.x >= SALOON.x0 - 0.5 && b.x <= SALOON.x1 + 0.5 && b.z >= SALOON.z0 - 0.5 && b.z <= SALOON.z1 + 0.5;
function houseOf(b: Box) { return HOUSES.findIndex(h => Math.abs(b.x - h.x) <= HOUSE_HALF + 0.5 && Math.abs(b.z - h.z) <= HOUSE_HALF + 0.5); }

function SBox({ b }: { b: Box }) {
  const geo = useMemo(() => meterBox(b.w, b.h, b.d), [b]);
  if (b.kind === 'rock') return <RockProp b={b} />;
  if (b.kind === 'bus') return <Bus b={b} />;
  if (b.kind === 'stall') return <Stall b={b} />;
  if (b.kind === 'shack') return <Shack b={b} />;
  if (b.kind === 'board') return <Board b={b} />;
  if (b.kind === 'barrel' || (b.kind === 'crate' && Math.abs(b.d - 0.8) < 0.01)) return null;   // бочки и бетонные блоки — модели в Props
  let mat: THREE.Material = M.concrete();
  if (b.kind === 'ruin') { const h = houseOf(b); mat = inSaloon(b) ? M.planks() : h >= 0 ? M.shutter(HOUSE_PAINT[h % HOUSE_PAINT.length]) : M.concrete(); }
  else if (b.kind === 'desk' || b.kind === 'bench' || b.kind === 'fence' || b.kind === 'crate') mat = M.planks();
  else if (b.kind === 'locker') mat = M.rust();
  else if (b.kind === 'pillar') mat = M.concrete();
  else if (b.kind === 'bed') mat = pbr('weathered_planks', 2, { color: '#8a7a6a' });
  if (b.kind === 'desk' && inSaloon(b) && b.w < 2) return <Inst name="WoodenTable_03" list={[[b.x, b.z, 0, 1.1]]} />;
  if (b.kind === 'desk' && !inSaloon(b)) return null;                                     // столы в домах — модели в Props
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh geometry={geo} position-y={b.h / 2} material={mat} castShadow receiveShadow />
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
  const paint = useMemo(() => pbr('painted_metal_shutter', 2.5, { color: b.x < 500 ? '#d8a83a' : '#5f8f8a' }), [b.x]);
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
  const canvas = useMemo(() => new THREE.MeshStandardMaterial({ color: b.z > -85 ? '#a8432e' : '#6d7a3a', roughness: 0.9, side: THREE.DoubleSide }), [b.z]);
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

function Shack({ b }: { b: Box }) {
  const face = b.x < 500 ? 1 : -1;               // дверь — к мосту
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh geometry={useMemo(() => meterBox(b.w, b.h, b.d), [b])} position-y={b.h / 2} material={M.iron()} castShadow receiveShadow />
      <mesh position={[0, b.h + 0.15, 0]} rotation-z={0.1 * face} material={M.iron()} castShadow><boxGeometry args={[b.w + 0.6, 0.06, b.d + 0.6]} /></mesh>
      <mesh position={[face * (b.w / 2 + 0.01), 1.0, 0]} rotation-y={face * Math.PI / 2} material={dark}><planeGeometry args={[1.0, 2.0]} /></mesh>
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
  return <>{HOUSES.map((h, i) => {
    const ruined = !!h.holes?.length, doorZ = h.door === 'n' ? h.z - HOUSE_HALF : h.z + HOUSE_HALF, out = h.door === 'n' ? -1 : 1;
    return (
      <group key={h.n}>
        <mesh rotation-x={-Math.PI / 2} position={[h.x, 0.03, h.z]} receiveShadow material={M.planks()}><planeGeometry args={[HOUSE_HALF * 2, HOUSE_HALF * 2]} /></mesh>
        {/* крыша: у целых домов — на 2/3 (дыра над чердаком), у разрушенных — обломок */}
        <mesh position={[h.x - (ruined ? 2.5 : 1.5), 3.45, h.z]} rotation-z={ruined ? 0.25 : 0} material={pbr('rusty_corrugated_iron', 2, { color: '#8a6a5a', metal: 0.4 })} castShadow>
          <boxGeometry args={[ruined ? 5 : 7.6, 0.1, HOUSE_HALF * 2 + 0.6]} /></mesh>
        <Sign text={`№${h.n}`} pos={[h.x + 1.6, 2.5, doorZ + out * 0.25]} rot={out < 0 ? Math.PI : 0} w={0.9} color="#1b3a73" bg="#e8dcc0" />
        {i % 2 === 0 && <mesh position={[h.x - 3, 0.5, doorZ + out * 3]} material={M.planks()} castShadow><boxGeometry args={[3, 0.9, 0.08]} /></mesh>}
      </group>
    );
  })}</>;
}

function Bridge() {
  const deckLen = -62 - (RIVER.z0 - 3), cz = (-62 + RIVER.z0 - 3) / 2, w = DECK.x1 - DECK.x0;
  const deck = useMemo(() => meterBox(w, 0.5, deckLen), [w, deckLen]);
  return (
    <group>
      <mesh geometry={deck} position={[500, -0.25, cz]} material={M.planks()} receiveShadow castShadow />
      {/* балки и опоры моста — ржавый металл */}
      {[-1, 1].map(s => <mesh key={s} position={[500 + s * (w / 2 - 0.2), -0.9, cz]} material={M.rust()} castShadow><boxGeometry args={[0.4, 0.8, deckLen]} /></mesh>)}
      {[-70, -84, -98, -112, -126, -140].map(z => [-1, 1].map(s => <mesh key={`${z}${s}`} position={[500 + s * 6, -3, z]} material={M.concrete()}><boxGeometry args={[1.4, 5, 1.4]} /></mesh>))}
      {/* перила с проёмами к трапам барж */}
      {([[DECK.x0, -1], [DECK.x1, 1]] as const).map(([x, s]) => {
        const gz = s < 0 ? BARGES[0].gz : BARGES[1].gz;
        return [[-66, gz + 2], [gz - 2, RIVER.z0 + 4]].map(([z0, z1], k) => <mesh key={`${x}${k}`} position={[x + s * 0.05, 0.55, (z0 + z1) / 2]} material={M.rust()}><boxGeometry args={[0.08, 0.08, Math.abs(z1 - z0)]} /></mesh>);
      })}
      {BARGES.map((bg, i) => (
        <group key={i}>
          <mesh geometry={useMemo(() => meterBox(bg.x1 - bg.x0, 0.4, bg.z1 - bg.z0), [bg])} position={[(bg.x0 + bg.x1) / 2, -0.2, (bg.z0 + bg.z1) / 2]} material={M.plate()} receiveShadow />
          <mesh position={[(bg.x0 + bg.x1) / 2, -1.3, (bg.z0 + bg.z1) / 2]} material={M.rust()} castShadow><boxGeometry args={[bg.x1 - bg.x0 + 0.3, 1.8, bg.z1 - bg.z0 + 0.3]} /></mesh>
          {/* трап к мосту */}
          <mesh position={[i ? (DECK.x1 + bg.x0) / 2 : (bg.x1 + DECK.x0) / 2, -0.05, bg.gz]} material={M.planks()} receiveShadow><boxGeometry args={[i ? bg.x0 - DECK.x1 : DECK.x0 - bg.x1, 0.12, 4]} /></mesh>
        </group>
      ))}
      {/* салун «Ржавый Якорь»: крыша и вывеска */}
      <mesh position={[500, 3.35, (SALOON.z0 + SALOON.z1) / 2]} material={M.iron()} castShadow receiveShadow><boxGeometry args={[SALOON.x1 - SALOON.x0 + 0.8, 0.12, SALOON.z1 - SALOON.z0 + 0.8]} /></mesh>
      <Sign text="«РЖАВЫЙ ЯКОРЬ»" sub="салун · ночлег · «Девятка»" pos={[500, 4.0, SALOON.z1 + 0.45]} w={6} />
      {/* ворота: рама над автобусами и створки, открываются по флагу gate */}
      <Sign text="РЖАВЫЙ БРОД" sub="чужакам — оружие в кобуру" pos={[500, 5.0, -61.4]} w={7} />
      {[-1, 1].map(s => <mesh key={s} position={[500 + s * 6.2, 2.6, -62]} material={M.rust()}><boxGeometry args={[0.3, 5.2, 0.3]} /></mesh>)}
      <Gate />
      <Sign text="ОРУЖИЕ · ГРИША" pos={[492.6, 3.0, -76]} rot={Math.PI / 2} w={2.6} />
      <Sign text="БАКАЛЕЯ · ТИМОФЕЙ" pos={[492.6, 3.0, -90]} rot={Math.PI / 2} w={2.6} />
      <Sign text="ХИМИЯ · БАБКА ФАЯ" pos={[507.4, 3.0, -80]} rot={-Math.PI / 2} w={2.6} />
      <Sign text="ХЛАМ · ЖОРА" pos={[507.4, 3.0, -94]} rot={-Math.PI / 2} w={2.6} />
      <Sign text="ВЕРСТАК" pos={[507.6, 2.2, -104]} rot={-Math.PI / 2} w={1.8} />
      <Sign text="ШЕРИФ" pos={[484.1, 2.4, -104.5]} rot={Math.PI / 2} w={1.8} />
      <Sign text="НОЧЛЕЖКА" pos={[484.6, 2.4, -124]} rot={Math.PI / 2} w={1.8} />
      <Sign text="МЭРИЯ" pos={[518.9, 2.4, -103]} rot={-Math.PI / 2} w={1.8} />
      <Sign text="СКЛАД" pos={[515.4, 2.4, -126]} rot={-Math.PI / 2} w={1.8} />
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
  return <><group ref={l} position={[494, 0, -62.6]}>{leaf}</group><group ref={r} position={[506, 0, -62.6]} rotation-y={0}><group position={[-6, 0, 0]}>{leaf}</group></group></>;
}

function Water() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4a5a44', roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.88 }), []);
  useFrame(({ clock }) => { mat.color.setHSL(0.25, 0.12, 0.3 + Math.sin(clock.elapsedTime * 0.4) * 0.01); });
  return <mesh rotation-x={-Math.PI / 2} position={[SURF.cx, -0.55, (RIVER.z0 + RIVER.z1) / 2]} material={mat} raycast={() => null}><planeGeometry args={[1400, RIVER.z1 - RIVER.z0 + 10]} /></mesh>;
}

const CAVE = () => pbr('cracked_concrete_wall', 0.4, { color: '#a08058' }), BEAM = new THREE.MeshStandardMaterial({ color: '#5a412b', roughness: 0.9 }), LAMP = new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb650', emissiveIntensity: 3 });
/** Выход из пещеры: тёмный проём в скале и табличка над обзорной площадкой */
function CaveMouth() {
  return (
    <group>
      {/* штольня: каменные стены и свод, крепь из балок, в глубине — темнота и свет дежурной лампы из убежища */}
      {[[496.2, 2.3, 166.4, 1.6, 5.4, 6], [503.8, 2.3, 166.4, 1.6, 5.4, 6], [500, 5.3, 166.4, 9, 2, 6]].map(([x, y, z, w, h, d], i) => <mesh key={i} position={[x, y, z]} material={CAVE()} castShadow receiveShadow><boxGeometry args={[w, h, d]} /></mesh>)}
      <mesh position={[500, 2.2, 169.2]} rotation-y={Math.PI} material={dark}><planeGeometry args={[6.4, 4.6]} /></mesh>
      {[163.2, 166].map(z => <group key={z} position={[500, 0, z]}>{[-2.75, 2.75].map(x => <mesh key={x} position={[x, 2, 0]} material={BEAM} castShadow><boxGeometry args={[0.34, 4.1, 0.34]} /></mesh>)}<mesh position={[0, 4.15, 0]} material={BEAM} castShadow><boxGeometry args={[6.3, 0.36, 0.4]} /></mesh></group>)}
      <mesh position={[500, 3.6, 165.7]} material={LAMP}><sphereGeometry args={[0.12, 12, 8]} /></mesh>
      <Sign text="УБЕЖИЩЕ 67" sub="вход закрыт. навсегда" pos={[500, 4.95, 163.2]} rot={Math.PI} w={2.8} color="#e8b83a" bg="#1a1c1e" />
      <Sign text="СОЛНЕЧНЫЕ ХОЛМЫ ←" sub="шоссе №7 · Ржавый Брод ↑ 2 км" pos={[514, 2.6, 128]} rot={-0.3} w={4} color="#1b3a73" bg="#e2d6b4" />
      <Billboard />
    </group>
  );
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
const npcLook = (n: Npc): Look => ({ sex: n.look?.sex ?? 'm', skin: SKIN_TONES[n.look?.skin ?? 1], hair: n.look?.hair ?? '', hairColor: n.look?.hairColor ?? '#2a2a2a', beard: !!n.look?.beard,
  suit: n.look?.suit ?? '#5a4a32', trim: n.look?.trim ?? '#8a6a3a', num: '', height: n.look?.height ?? 1, build: n.look?.build ?? 0.5, dirt: n.look?.dirt ?? 0.4, mood: n.look?.mood });
const DLG_OF: Record<string, string> = { guard_l: 'gate', guard_r: 'gate' };
function SurfaceNpcs() {
  const [, force] = useState(0), v = useRef(0);
  useFrame(() => { if (net.questVersion !== v.current) { v.current = net.questVersion; force(n => n + 1); } });
  const st = net.quest.stage;
  if (st <= CH1_LAST) return null;
  const f = net.quest.flags;
  return <>{NPCS.filter(n => n.look && n.stages?.includes(st) && (!n.show || f[n.show]) && (!n.gone || !f[n.gone])).map(n => <SNpc key={n.id} n={n} />)}</>;
}
const NPC_EXTRA = { bracelet: false, weapon: false }, GUARD_EXTRA = { bracelet: false, weapon: true };
function SNpc({ n }: { n: Npc }) {
  const look = useMemo(() => npcLook(n), [n]);
  const ch = useCharacter(look, 'idle', n.id.startsWith('guard') || n.id === 'sheriff' || n.id === 'laptev' ? GUARD_EXTRA : NPC_EXTRA);
  const [show, setShow] = useState(false), near = useRef(false);
  const gRef = useRef<THREE.Group>(null!);
  const cur = useRef({ x: n.x, z: n.z, yaw: n.yaw });
  useFrame((_, dt) => {
    if (!ch || !gRef.current) return;
    const goal = dwellerPosAt(n, net.worldTimeNow());
    const dx = goal.x - cur.current.x, dz = goal.z - cur.current.z, dist = Math.hypot(dx, dz);
    const moving = dist > 0.15;
    if (moving) {
      const step = Math.min(dist, dt * 1.9);
      cur.current.x += (dx / dist) * step; cur.current.z += (dz / dist) * step;
      cur.current.yaw = Math.atan2(dx, dz);
    } else {
      cur.current.yaw = goal.yaw;
    }
    gRef.current.position.set(cur.current.x, 0, cur.current.z);
    const talk = !!net.dlg.node && net.dlg.npc === (DLG_OF[n.id] ?? n.id);
    const clip = moving ? 'walk' : talk ? 'talk' : n.id.startsWith('guard') ? 'pistolIdle' : 'idle'; if (ch.anim !== clip) ch.play(clip, { fade: 0.3 });
    moveLips(ch.face, n.name); ch.look(eyesOfNear(cur.current.x, cur.current.z));
    ch.update(dt); ch.root.rotation.y = cur.current.yaw;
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
  useFrame(() => { const e = net.quest.ev ?? null; if ((e?.kind ?? '') + (e?.x ?? '') !== (ev?.kind ?? '') + (ev?.x ?? '')) setEv(e); });
  const blink = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { if (blink.current) blink.current.visible = Math.sin(clock.elapsedTime * 9) > 0; });
  if (!ev) return null;
  const at: [number, number, number] = [ev.x, 0, ev.z];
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
    case 'prophet': return <group position={at}><ProphetNpc /></group>;
    default: return null;
  }
}
function ProphetNpc() {
  const ch = useCharacter(PROPHET, 'talk', NPC_EXTRA);
  useFrame((_, dt) => { if (!ch) return; if (ch.anim !== 'talk') ch.play('talk'); ch.update(dt); ch.root.rotation.y = Math.atan2(net.me.x - ch.root.getWorldPosition(tmpV).x, net.me.z - tmpV.z); });
  return ch ? <primitive object={ch.root} /> : null;
}
const tmpV = new THREE.Vector3();

/** Свет хаба: салун и фонари — только когда отряд на поверхности рядом с хабом */
function HubLights() {
  const g = useRef<THREE.Group>(null!);
  useFrame(() => { g.current.visible = levelAt(net.me.x) === 4 && net.me.z < -20; });
  return (
    <group ref={g}>
      {[-70, -100, -128].map(z => <mesh key={z} position={[492.6, 3.75, z]} material={lampMat}><sphereGeometry args={[0.16, 8, 6]} /></mesh>)}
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
      <mesh position={[818, 0.05, -29]} rotation-x={-Math.PI / 2} material={puddleMat} raycast={() => null}><planeGeometry args={[5.5, 5.5]} /></mesh>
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
  const garageRef = useRef<THREE.Mesh>(null!);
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
    // ворота гаража дома №14
    if (garageRef.current) {
      const open = rt.garage ? (Math.sin(t * 0.45) * 0.5 + 0.5) : 0;
      garageRef.current.position.y = 1.2 + open * 1.65;
    }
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
      {/* почтовые ящики Солнечных Холмов и будка Почтаря */}
      {MAILBOXES.map(m => (
        <group key={m.id} position={[m.x, 0, m.z]}>
          <mesh position-y={0.55} material={M.planks()} castShadow><boxGeometry args={[0.09, 1.1, 0.09]} /></mesh>
          <mesh position-y={1.16} material={M.shutter(m.house === 0 ? '#2e5c8a' : '#8c4a38')} castShadow><boxGeometry args={[0.26, 0.22, 0.44]} /></mesh>
          <mesh position={[0.15, 1.24, 0.05]} material={M.shutter('#d84a32')}><boxGeometry args={[0.03, 0.16, 0.08]} /></mesh>
        </group>
      ))}
      <group position={[POSTMAN_BOOTH[0], 0, POSTMAN_BOOTH[1]]}>
        <mesh position-y={0.95} material={M.shutter('#2e5c8a')} castShadow><boxGeometry args={[1.3, 1.9, 0.12]} /></mesh>
        <mesh position={[0, 1.92, 0.55]} material={M.rust()} castShadow><boxGeometry args={[1.5, 0.1, 1.3]} /></mesh>
        <Sign text="ПОЧТА" pos={[0, 1.65, 0.1]} w={1.0} color="#ffd86a" />
      </group>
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
      {/* ворота гаража дома №14 (поднимаются в 07:00 и 19:00) */}
      <mesh ref={garageRef} position={[454.8, 1.2, 85.2]} material={M.shutter('#a9bccb')} castShadow>
        <boxGeometry args={[2.6, 2.2, 0.14]} />
      </mesh>
      {/* вечерний телевизор в доме №12 (светится в 18:00) */}
      <group position={[430, 0.85, 76.5]}>
        <mesh material={M.planks()} castShadow><boxGeometry args={[0.9, 0.65, 0.55]} /></mesh>
        <mesh position={[0, 0.04, 0.285]} material={tvMat}><planeGeometry args={[0.62, 0.44]} /></mesh>
      </group>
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
      <Terrain />
      <Roads />
      <Water />
      <SurfaceBoxes />
      <Places />
      <Houses />
      <Bridge />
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

// ——— небо: HDRI Poly Haven на поверхности, тёмный туман в убежище ———
let sky: Promise<THREE.DataTexture> | null = null;
export function SurfaceSky() {
  const { scene, gl, camera } = useThree();
  const saved = useRef<{ bg: THREE.Color | THREE.Texture | null; env: THREE.Texture | null; fog: THREE.Fog | null; envI: number } | null>(null);
  const outEnv = useRef<{ bg: THREE.Texture; env: THREE.Texture } | null>(null);
  const [out, setOut] = useState(false);
  useFrame(() => { const o = levelAt(net.me.x) === 4; if (o !== out) setOut(o); });
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (!out) {
      if (saved.current) { scene.background = saved.current.bg; scene.environment = saved.current.env; scene.fog = saved.current.fog; scene.environmentIntensity = saved.current.envI; }
      cam.far = 120; cam.updateProjectionMatrix(); return;
    }
    saved.current = { bg: scene.background as THREE.Color, env: scene.environment, fog: scene.fog as THREE.Fog, envI: scene.environmentIntensity };
    scene.fog = new THREE.Fog('#c8b496', 90, 520); scene.background = new THREE.Color('#c8b496'); scene.environmentIntensity = 0.7;
    cam.far = 900; cam.updateProjectionMatrix();
    let off = false;
    sky ??= new HDRLoader().loadAsync(`${ASSETS}hdri/wasteland_clouds_puresky_2k.hdr`);
    sky.then(t => {
      if (off) return;
      if (!outEnv.current) {
        t.mapping = THREE.EquirectangularReflectionMapping;
        const pm = new THREE.PMREMGenerator(gl); outEnv.current = { bg: t, env: pm.fromEquirectangular(t).texture }; pm.dispose();
      }
      scene.background = outEnv.current.bg; scene.backgroundIntensity = 0.9; scene.environment = outEnv.current.env;
    }).catch(() => {});
    return () => { off = true; };
  }, [out, scene, gl, camera]);
  return null;
}
