// Уровень 1 Убежища 67: атриум, южные помещения (пост охраны, коридор, офис смотрителя), пещера за гермодверью.
// Столкновения — packages/shared/src/world.ts; здесь только вид.
import { RedBarrels } from './RedBarrels';
import { Marks } from './Points';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VaultDoor } from './VaultDoor';
import { WORLD, INTERACT, STAGES, ROOM_LOCKERS, ROOM_PIPS, S, alarmOn, vaultGoal, levelAt, CAVE, cavePoint, type Box, type Interactable } from '@db/shared';
import { roomTasks, interactHidden } from './MissionHud';
import { Surface } from './Surface';
import { pbr } from './pbr';
import { net } from './net';
import { Npcs } from './Npcs';
import { lampOf } from './lights';
import { Colliders, OnLevel, Vault } from './Vault';
import { Vault156 } from './Vault156';
import { Vault189 } from './Vault189';
import { Flags163, pic, Vault163 } from './Vault163';
import { PAL } from './style/palette';
import { ZavtraHalls } from './ZavtraHalls';
import { Flags174, Surface174, Vault174 } from './Vault174';
import { Hall13, SurfaceDam } from './Dam';
import { SurfaceTower, Tower15, Tower16 } from './Tower';
import { Hotel14, SurfaceHotel } from './Hotel';
import { Home67 } from './Home67';
import { Flags12, Surface12, Vault12 } from './Vault12';
import { Dream163 } from './Dream163';
import { Salvage } from './Salvage';
import { BottleTree } from './BottleTree';
import { Volna } from './Volna';
import { Heists } from './Heists';
import { Keep18, KeepDoor } from './Keep12';
import { Silo17 } from './Silo';
import { VaultWalls } from './VaultWalls';
import { TagDeclutter } from './TagDeclutter';
import { Plateau, OffPlateau } from './Plateau';
import { Collectibles } from './Collectibles';

const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: '#56626c', metalness: 0.55, roughness: 0.55 }),
  trim: new THREE.MeshStandardMaterial({ color: '#2f3840', metalness: 0.7, roughness: 0.4 }),
  pillar: new THREE.MeshStandardMaterial({ color: '#6b7680', metalness: 0.6, roughness: 0.45 }),
  crate: new THREE.MeshStandardMaterial({ color: '#7a5a36', metalness: 0.05, roughness: 0.85 }),
  console: new THREE.MeshStandardMaterial({ color: '#3a4249', metalness: 0.6, roughness: 0.5 }),
  terminal: new THREE.MeshStandardMaterial({ color: '#3d4a44', metalness: 0.5, roughness: 0.5 }),
  door: new THREE.MeshStandardMaterial({ color: '#6f746e', metalness: 0.8, roughness: 0.35 }),
  desk: new THREE.MeshStandardMaterial({ color: '#5a4630', metalness: 0.1, roughness: 0.7 }),
  locker: new THREE.MeshStandardMaterial({ color: '#4d5a52', metalness: 0.6, roughness: 0.5 }),
  safe: new THREE.MeshStandardMaterial({ color: '#2a2e30', metalness: 0.85, roughness: 0.35 }),
  rock: pbr('cracked_concrete_wall', 0.5, { color: '#7d6046' }),
  stripe: new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 0.2, roughness: 0.6 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#fff0c8', emissiveIntensity: 2.2 }),
  screen: new THREE.MeshStandardMaterial({ color: '#0a1a0a', emissive: '#59ff7a', emissiveIntensity: 1.2 }),
  red: new THREE.MeshStandardMaterial({ color: '#400', emissive: '#ff3020', emissiveIntensity: 1.5 }),
  bed: new THREE.MeshStandardMaterial({ color: '#7d8a92', metalness: 0.3, roughness: 0.7 }),
  blanket: new THREE.MeshStandardMaterial({ color: '#2d5fb0', roughness: 0.9 }),
  server: new THREE.MeshStandardMaterial({ color: '#23292e', metalness: 0.7, roughness: 0.4 }),
  leds: new THREE.MeshStandardMaterial({ color: '#031', emissive: '#3bff7a', emissiveIntensity: 1.6 }),
  pipe: new THREE.MeshStandardMaterial({ color: '#6b5a3e', metalness: 0.8, roughness: 0.45 }),
  vent: new THREE.MeshStandardMaterial({ color: '#3a3f42', metalness: 0.7, roughness: 0.5 }),
  ladder: new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.6, roughness: 0.5 }),
};

function tileTexture(base: string, line: string, rx: number, rz: number, speck = 0.05) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * speck})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = line; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; g.strokeRect(5, 5, 246, 246);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, rz); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Надписи на стенах — текстурой на плоскости: перекрываются персонажами и не «висят» поверх 3D, как DOM-подписи. */
export function textTexture(lines: string[], w: number, h: number, o: { font: string; small?: string; color: string; bg?: string; frame?: boolean }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
  if (o.frame) { g.strokeStyle = o.color; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color;
  const room = w - 56;
  const fit = (text: string, font: string) => {
    g.font = font;
    const tw = g.measureText(text).width;
    if (tw > room) g.font = font.replace(/(\d+)px/, (_, n) => `${Math.max(12, Math.floor(+n * room / tw))}px`);
  };
  fit(lines[0], o.font);
  g.fillText(lines[0], w / 2, lines[1] ? h * 0.4 : h / 2, room);
  if (lines[1]) {
    fit(lines[1], o.small || o.font);
    g.fillStyle = !o.bg || /^#[c-f]/i.test(o.bg) ? o.color : '#cfc8b8';
    g.fillText(lines[1], w / 2, h * 0.76, room);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const H1 = '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', SMALL = '500 30px Roboto Condensed, Segoe UI, sans-serif';

export function Level() {
  const boxes = useMemo(() => WORLD.boxes.filter(b => b.x < 250 && b.kind === 'rock' && b.h < 3), []);   // стены и мебель убежища — Vault.tsx
  return (
    <group name="level">
      <Colliders /><Vault />
      {/* пещера за гермодверью */}
      <Cave />
      {boxes.map((b, i) => <BoxView key={i} b={b} i={i} />)}
      <VaultDoor />
      <Sign text={['УБЕЖИЩЕ 67 · АТРИУМ', '«Купол-Строй» — безопасность прежде всего']} pos={[0, 6.68, -10.36]} size={0.62} />
      <Sign text={['ПОСТ ОХРАНЫ']} pos={[-10, 3.75, 10.9]} rot={Math.PI} small size={0.8} />
      <Sign text={['ЛИФТ · ЖИЛОЙ УРОВЕНЬ ↓']} pos={[0, 3.75, 10.9]} rot={Math.PI} small />
      <Sign text={['ЛИФТ · ЖИЛОЙ УРОВЕНЬ ↓']} pos={[0, 3.1, 18.95]} rot={Math.PI} small size={0.8} />
      <Sign text={['ОФИС СМОТРИТЕЛЯ']} pos={[10, 3.75, 10.9]} rot={Math.PI} small size={0.8} />
      
      <Marks />
      <Lower />
      <OnLevel n={4}><OffPlateau><Surface /><Salvage /><Volna /><BottleTree /><Surface174 /><Surface12 /><SurfaceDam /><SurfaceHotel /><SurfaceTower /><Heists /></OffPlateau><Plateau /><TagDeclutter /></OnLevel>
      <RedBarrels />
      <Home67 />
      <OnLevel n={6}><Vault156 /><VaultWalls id="156" /></OnLevel>
      <OnLevel n={7}><Vault189 /><VaultWalls id="189" /></OnLevel>
      <OnLevel n={8}><Vault163 /></OnLevel>
      <OnLevel n={10}><ZavtraHalls /></OnLevel>
      <OnLevel n={11}><Vault174 /></OnLevel><Flags174 />
      <OnLevel n={15}><Tower15 /></OnLevel><OnLevel n={16}><Tower16 /></OnLevel>
      <OnLevel n={12}><KeepDoor /></OnLevel>
      <OnLevel n={18}><Keep18 /></OnLevel>
      <OnLevel n={17}><Silo17 /></OnLevel>
      <OnLevel n={14}><Hotel14 /></OnLevel>
      <OnLevel n={13}><Hall13 /></OnLevel>
      <OnLevel n={12}><Vault12 /></OnLevel><Flags12 />
      <OnLevel n={9}><Dream163 /></OnLevel><Flags163 />
      <Collectibles />
    </group>
  );
}

function BoxView({ b, i }: { b: Box; i: number }) {
  if (b.kind === 'bound') return null;
  if (b.kind === 'rock') return <Rock b={b} seed={i} />;
  return null;
}

/** Пещера за гермодверью: цельный неровный свод, к выходу сужается до пролома с дневным светом */
function Cave() {
  const { wall, floor } = useMemo(() => {
    // свод — из общей формулы (shared vaultCave.ts): по ней же стоят коробки стен
    const N = CAVE.cols, K = CAVE.rows, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let k = 0; k <= K; k++) for (let i = 0; i <= N; i++) {
      const [x, y, z] = cavePoint(k, i); pos.push(x, y, z); uv.push(Math.PI * i / N * 2, z / 3);
      if (k < K && i < N) { const o = k * (N + 1) + i; idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const wall = pbr('cracked_concrete_wall', 3, { color: PAL.sandDark, proj: true, soft: 0.5 }).clone(); wall.side = THREE.DoubleSide; wall.roughnessMap = null; wall.metalnessMap = null; wall.roughness = 1; const floor = pbr('gravelly_sand', 2.5, { color: PAL.sandDark, proj: true });
    return { wall: new THREE.Mesh(g, wall), floor };
  }, []);
  useMemo(() => { wall.receiveShadow = true; wall.raycast = () => {}; }, [wall]);
  return <><primitive object={wall} /><mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -19.8]} material={floor} receiveShadow><planeGeometry args={[14, 17]} /></mesh><CaveMouth /></>;
}
/** Что видно в пролом: утреннее небо, гряды холмов в дымке и песок у порога; из пролома — столбы света с пылью и тёплое пятно на полу */
function CaveMouth() {
  const { view, ray, spot } = useMemo(() => ({
    view: pic(1024, 512, g => {
      const l = g.createLinearGradient(0, 0, 0, 512); l.addColorStop(0, PAL.teal); l.addColorStop(0.34, PAL.cream); l.addColorStop(0.55, PAL.lampSoft); l.addColorStop(1, PAL.sand); g.fillStyle = l; g.fillRect(0, 0, 1024, 512);
      const sun = g.createRadialGradient(600, 215, 6, 600, 215, 230); sun.addColorStop(0, 'rgba(255,244,214,1)'); sun.addColorStop(0.2, 'rgba(255,236,196,.6)'); sun.addColorStop(1, 'rgba(255,236,196,0)'); g.fillStyle = sun; g.fillRect(0, 0, 1024, 512);
      for (const [y, a, c, f] of [[300, 0.35, PAL.concrete, 1], [328, 0.6, PAL.sandDark, 2.3], [366, 0.95, PAL.sandDark, 3.7], [410, 1, PAL.sand, 5.1]] as [number, number, string, number][]) { g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(0, 512); for (let x = 0; x <= 1024; x += 8) g.lineTo(x, y - 26 * Math.sin(x * 0.006 * f + f) - 11 * Math.sin(x * 0.021 + f * 3) - 3 * Math.sin(x * 0.09 + f)); g.lineTo(1024, 512); g.fill(); } g.globalAlpha = 1;
      g.fillStyle = PAL.woodDark; g.fillRect(396, 262, 5, 116); g.fillRect(378, 274, 41, 4); g.fillRect(384, 290, 29, 4);   // столб линии у дороги
    }),
    ray: pic(64, 256, g => { const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, 'rgba(255,226,176,.5)'); l.addColorStop(1, 'rgba(255,226,176,0)'); g.fillStyle = l; g.fillRect(0, 0, 64, 256); g.globalCompositeOperation = 'destination-in'; const m = g.createLinearGradient(0, 0, 64, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.5, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = m; g.fillRect(0, 0, 64, 256); }),
    spot: pic(128, 128, g => { const l = g.createRadialGradient(64, 64, 2, 64, 64, 64); l.addColorStop(0, 'rgba(255,222,168,.55)'); l.addColorStop(1, 'rgba(255,222,168,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128); }),
  }), []);
  const rays = useRef<THREE.Group>(null!), sand = pbr('gravelly_sand', 2.5, { proj: true, color: PAL.sand });
  useFrame(({ clock }) => rays.current.children.forEach((c, i) => { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.42 + Math.sin(clock.elapsedTime * 0.5 + i * 1.9) * 0.14; }));
  return <group>
    <mesh position={[0, 4.4, -44]} raycast={() => {}}><planeGeometry args={[38, 19]} /><meshBasicMaterial map={view} fog={false} /></mesh>
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, -36]} material={sand}><planeGeometry args={[24, 16]} /></mesh>
    <group ref={rays}>{[[-1.3, 0.16, 1.5], [0, 0, 2], [1.2, -0.14, 1.4]].map(([x, t, w], i) => <mesh key={i} position={[x * 0.7, 2.3, -25.2]} rotation={[Math.PI / 2 - 0.32, 0, t]} raycast={() => {}}><planeGeometry args={[w, 7.6]} /><meshBasicMaterial map={ray} transparent depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} /></mesh>)}</group>
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.014, -25]} raycast={() => {}}><planeGeometry args={[6, 9]} /><meshBasicMaterial map={spot} transparent depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
  </group>;
}

/** Камень: неровные многогранники; длинная стена пещеры — цепочка валунов, а не один вытянутый «осколок» */
function Rock({ b, seed }: { b: Box; seed: number }) {
  const parts = useMemo(() => {
    let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const long = Math.max(b.w, b.d), thin = Math.min(b.w, b.d), alongX = b.w >= b.d;
    const n = Math.max(1, Math.round(long / 2.2)), step = long / n;
    return Array.from({ length: n }, (_, i) => {
      // смещение зависит от места точки, а не от номера вершины: соседние грани не расходятся щелями
      const g = new THREE.IcosahedronGeometry(1, 4), p = g.attributes.position, f = rnd() * 50;
      for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v), k = 1 + 0.13 * Math.sin(x * 3.1 + f) * Math.cos(y * 2.7 + f) + 0.08 * Math.sin(y * 6.3 + z * 5.1 + f) + 0.05 * Math.sin(x * 11 + y * 9 - z * 13 + f); p.setXYZ(v, x * k, y * k, z * k); }
      g.computeVertexNormals();
      const off = -long / 2 + step * (i + 0.5), sz = Math.max(step, thin) * (0.75 + rnd() * 0.25);
      const hgt = b.h * (n > 1 ? 0.5 + rnd() * 0.2 : 0.55);
      return { g, pos: [b.x + (alongX ? off : 0), hgt * 0.85, b.z + (alongX ? 0 : off)] as [number, number, number],
        // радиус многогранника 1 → масштаб ≈ половина размера коллизии (камень не залезает в проходы)
        scale: [alongX ? sz * 0.6 : thin * 0.6, hgt, alongX ? thin * 0.6 : sz * 0.6] as [number, number, number], rot: rnd() * 6 };
    });
  }, [b, seed]);
  return <>{parts.map((r, i) => <mesh key={i} geometry={r.g} material={MAT.rock} position={r.pos} scale={r.scale} rotation-y={r.rot} castShadow receiveShadow />)}</>;
}

function Sign({ text, pos, rot = 0, small, size = 1 }: { text: string[]; pos: [number, number, number]; rot?: number; small?: boolean; size?: number }) {
  const map = useMemo(() => textTexture(text, small ? 640 : 1024, small ? 120 : 200,
    { font: small ? '700 56px Oswald, Bahnschrift, Arial Narrow, sans-serif' : H1, small: SMALL, color: '#e8b83a', bg: 'rgba(10,12,14,.85)', frame: true }), [text, small]);
  return <mesh position={pos} rotation-y={rot} scale={size}><planeGeometry args={small ? [3.2, 0.6] : [5.6, 1.1]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} transparent /></mesh>;
}

/** Уровни 3 (технический) и 2 (жилой): полы, потолки, лампы, таблички, дым в серверной, NPC */
function Lower() {
  return (
    <>
      <Sign text={['СЕРВЕРНАЯ «ОПЕКУН-УЗЕЛ»']} pos={[84.32, 3.15, 10]} rot={Math.PI / 2} small size={0.75} />
      <Sign text={['ВЫХОД → ЛЕСТНИЦА']} pos={[83.68, 3.15, 10]} rot={-Math.PI / 2} small size={0.75} />
      <Sign text={['ЛЕСТНИЦА ↑ ЖИЛОЙ УРОВЕНЬ']} pos={[103.6, 4.02, 10]} rot={-Math.PI / 2} small size={0.5} />
      <Sign text={['ТИР ОХРАНЫ']} pos={[94, 3.15, 8.82]} small size={0.75} />
      <Smoke />
      <Sign text={['РЕАКТОРНЫЙ ЗАЛ']} pos={[94, 3.15, 11.18]} rot={Math.PI} small size={0.75} />
      {[['А1', 143], ['А2', 149], ['Б1', 155], ['Б2', 161], ['МЕДОТСЕК', 169]].map(([t, x]) => <Sign key={t as string} text={[t as string]} pos={[x as number, 2.95, 1.68]} rot={Math.PI} small size={0.6} />)}
      <Sign text={['КАФЕТЕРИЙ']} pos={[159.5, 3.1, -1.68]} small size={0.7} />
      <Sign text={['ЛИФТ ↑ УРОВЕНЬ 1']} pos={[181.68, 2.98, 0]} rot={-Math.PI / 2} small size={0.7} />
      <Sign text={['ЛЕСТНИЦА ↓ ТЕХТОННЕЛИ']} pos={[140.32, 2.98, 0]} rot={Math.PI / 2} small size={0.7} />
      <Npcs />
    </>
  );
}

/** Дым в серверной на стадии «Тревога»: полупрозрачные клубы под потолком, со временем гуще */
function Smoke() {
  const puffs = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#6e6a66', transparent: true, opacity: 0, depthWrite: false }));
    m.renderOrder = 3; m.raycast = () => {}; return m;
  }), []);
  useFrame(({ clock }) => {
    const on = alarmOn(net.quest.stage, net.quest.flags) && !net.quest.done && !net.quest.flags.fireOut;
    // клубы поднимаются из горелой стойки, растут и расползаются под потолком
    for (const [i, m] of puffs.entries()) {
      m.visible = on; const k = (clock.elapsedTime * 0.13 + i / puffs.length) % 1, a = i * 2.4, r = Math.max(0, k - 0.35) * 5;
      m.position.set(79.5 + Math.cos(a) * r, 1.5 + Math.min(k * 5.5, 2.15), 5.5 + Math.abs(Math.sin(a)) * r); m.scale.setScalar(0.25 + k * 1.5); m.scale.y *= k > 0.4 ? 0.45 : 0.9;
      (m.material as THREE.MeshBasicMaterial).opacity = on ? 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.05)) : 0;
    }
  });
  return <>{puffs.map((m, i) => <primitive key={i} object={m} />)}</>;
}
