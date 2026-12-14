// Уровень 1 Убежища 67: атриум, южные помещения (пост охраны, коридор, офис смотрителя), пещера за гермодверью.
// Столкновения — packages/shared/src/world.ts; здесь только вид.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WORLD, INTERACT, STAGES, ROOM_LOCKERS, S, type Box, type Interactable } from '@db/shared';
import { mySlot, interactHidden } from './MissionHud';
import { Surface } from './Surface';
import { pbr } from './pbr';
import { net } from './net';
import { Npcs } from './Npcs';
import { lampOf } from './lights';
import { Colliders, OnLevel, Vault } from './Vault';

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
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color; g.font = o.font;
  const tw = g.measureText(lines[0]).width, room = w - 56; if (tw > room) g.font = o.font.replace(/(\d+)px/, (_, n) => `${Math.floor(+n * room / tw)}px`);   // длинная надпись — мельче, а не за рамку
  g.fillText(lines[0], w / 2, lines[1] ? h * 0.4 : h / 2);
  if (lines[1]) { g.font = o.small || o.font; g.fillStyle = '#cfc8b8'; g.fillText(lines[1], w / 2, h * 0.76); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const H1 = '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', SMALL = '500 30px Roboto Condensed, Segoe UI, sans-serif';

export function Level() {
  const boxes = useMemo(() => WORLD.boxes.filter(b => b.x < 250 && (['reactor', 'ladder'].includes(b.kind) || (b.kind === 'rock' && b.h < 3))), []);   // стены и мебель убежища — Vault.tsx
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
      <Markers />
      <Lower />
      <OnLevel n={4}><Surface /></OnLevel>
    </group>
  );
}

function BoxView({ b, i }: { b: Box; i: number }) {
  if (b.kind === 'bound') return null;
  if (b.kind === 'rock') return <Rock b={b} seed={i} />;
  if (b.kind === 'reactor') return <ReactorCore b={b} />;
  if (b.kind === 'ladder') return (
    <group position={[b.x, 0, b.z]}>
      {[-0.55, 0.55].map(z => <mesh key={z} position={[0, b.h / 2, z]} material={MAT.ladder}><boxGeometry args={[0.08, b.h, 0.08]} /></mesh>)}
      {Array.from({ length: Math.floor(b.h / 0.35) }, (_, k) => <mesh key={k} position={[0, 0.3 + k * 0.35, 0]} material={MAT.ladder}><boxGeometry args={[0.05, 0.05, 1.1]} /></mesh>)}
    </group>
  );
  return null;
}

/** Пещера за гермодверью: цельный неровный свод, к выходу сужается до пролома с дневным светом */
function Cave() {
  const { wall, floor } = useMemo(() => {
    const N = 40, K = 34, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let k = 0; k <= K; k++) for (let i = 0; i <= N; i++) {
      const z = -11.6 - k * 0.5, a = Math.PI * i / N, t = THREE.MathUtils.smoothstep(-z, 22.5, 26.4), w = 6.7 + (2.9 - 6.7) * t, h = 5.9 + (4.2 - 5.9) * t;
      const n = (1 - t * 0.75) * (0.34 * Math.sin(z * 1.3 + a * 5) * Math.cos(a * 9 + z * 0.7) + 0.2 * Math.sin(z * 3.1 - a * 13) + 0.09 * Math.sin(z * 7 + a * 11)), sq = 1 / Math.max(Math.abs(Math.cos(a)) ** 1.0, Math.abs(Math.sin(a)) ** 0.7, 0.75);
      pos.push(Math.cos(a) * sq * (w + n), Math.max(0, Math.sin(a) * Math.min(1.08, sq) * (h + n)) - 0.05, z); uv.push(a * 2, z / 3);
      if (k < K && i < N) { const o = k * (N + 1) + i; idx.push(o, o + 1, o + N + 1, o + 1, o + N + 2, o + N + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const wall = pbr('cracked_concrete_wall', 1, { color: '#8a6a4c' }).clone(); wall.side = THREE.DoubleSide; wall.roughnessMap = null; wall.metalnessMap = null; wall.roughness = 1; const floor = pbr('cracked_concrete_wall', 0.25, { color: '#6d543d' });
    return { wall: new THREE.Mesh(g, wall), floor };
  }, []);
  useMemo(() => { wall.receiveShadow = true; wall.raycast = () => {}; }, [wall]);
  return <><primitive object={wall} /><mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -19.8]} material={floor} receiveShadow><planeGeometry args={[14, 17]} /></mesh></>;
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

function VaultDoor() {
  // гермодверь-шестерня Ø 6,4 м: по мере открытия откатывается влево и проворачивается
  const g = useRef<THREE.Group>(null!);
  const label = useMemo(() => textTexture(['67'], 256, 256, { font: '700 150px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#1b1404' }), []);
  useFrame((_, dt) => {
    const target = net.quest.stage >= S.exit ? 1 : net.door;
    const cur = g.current.userData.k ?? 0, k = cur + (target - cur) * Math.min(1, dt * 4);
    g.current.userData.k = k;
    g.current.position.set(-k * 7.2, 3.3, -10.95 - k * 0.9); g.current.rotation.z = k * 2.2;
  });
  const teeth = 14;
  return (
    <>
      <mesh position={[0, 3.3, -11.05]} rotation-x={Math.PI / 2} material={MAT.trim}><cylinderGeometry args={[3.55, 3.55, 0.3, 48, 1, true]} /></mesh>
      <group ref={g}>
        <mesh rotation-x={Math.PI / 2} position-z={0.25} material={MAT.door} castShadow><cylinderGeometry args={[3.2, 3.2, 0.5, 48]} /></mesh>
        {Array.from({ length: teeth }, (_, i) => { const a = (i / teeth) * Math.PI * 2; return (
          <mesh key={i} position={[Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.25]} rotation-z={a} material={MAT.door}><boxGeometry args={[0.5, 0.55, 0.5]} /></mesh>); })}
        {/* рельеф плиты: кольцо усиления, радиальные рёбра, болты */}
        <mesh position-z={0.5} material={MAT.trim}><torusGeometry args={[2.75, 0.13, 10, 56]} /></mesh><mesh position-z={0.5} material={MAT.trim}><torusGeometry args={[1.42, 0.1, 10, 48]} /></mesh>
        {Array.from({ length: 12 }, (_, i) => { const a = (i + 0.5) / 12 * Math.PI * 2; return <group key={i}><mesh position={[Math.cos(a) * 2.08, Math.sin(a) * 2.08, 0.52]} rotation-z={a} material={MAT.trim}><boxGeometry args={[1.25, 0.17, 0.12]} /></mesh><mesh position={[Math.cos(a) * 2.75, Math.sin(a) * 2.75, 0.63]} rotation-x={Math.PI / 2} material={MAT.door}><cylinderGeometry args={[0.1, 0.1, 0.08, 6]} /></mesh></group>; })}
        <mesh rotation-x={Math.PI / 2} position-z={0.52} material={MAT.stripe}><cylinderGeometry args={[1.25, 1.25, 0.06, 40]} /></mesh>
        <mesh position-z={0.56}><planeGeometry args={[2.2, 2.2]} /><meshStandardMaterial map={label} transparent metalness={0.3} roughness={0.6} /></mesh>
      </group>
      {/* лампа тревоги над дверью: мигает, пока дверь открывается */}
      <AlarmLamp />
    </>
  );
}
function AlarmLamp() {
  const m = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { const on = net.quest.stage === S.door && net.door > 0.01; m.current.visible = !on || Math.sin(clock.elapsedTime * 8) > 0; });
  return <mesh ref={m} position={[0, 6.6, -10.9]} material={MAT.red}><sphereGeometry args={[0.22, 16, 10]} /></mesh>;
}

function Sign({ text, pos, rot = 0, small, size = 1 }: { text: string[]; pos: [number, number, number]; rot?: number; small?: boolean; size?: number }) {
  const map = useMemo(() => textTexture(text, small ? 640 : 1024, small ? 120 : 200,
    { font: small ? '700 56px Oswald, Bahnschrift, Arial Narrow, sans-serif' : H1, small: SMALL, color: '#e8b83a', bg: 'rgba(10,12,14,.85)', frame: true }), [text, small]);
  return <mesh position={pos} rotation-y={rot} scale={size}><planeGeometry args={small ? [3.2, 0.6] : [5.6, 1.1]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} transparent /></mesh>;
}

/** Маркеры целей текущей стадии: янтарный ромб над предметом */
function Markers() {
  const items = useMemo(() => [...INTERACT.filter(it => it.id !== 'stairs2' && !it.shop && !it.board && !it.bench), ...ROOM_LOCKERS.map(l => ({ id: l.id, x: l.x, z: l.z, stages: [S.rooms], needs: undefined } as unknown as Interactable))].map(it => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshBasicMaterial({ color: '#ffcf5c', transparent: true, opacity: 0.9, depthTest: false }));
    m.renderOrder = 5; return { it, m };
  }), []);
  useFrame(({ clock }) => {
    const q = net.quest;
    for (const { it, m } of items) {
      const own = it.id.startsWith('room_') ? ROOM_LOCKERS[mySlot()]?.id === it.id && !net.inv.looted.includes(it.id) : true;   // своя комната — только свой шкафчик
      const active = own && it.stages.includes(q.stage) && (!it.needs || q.flags[it.needs]) && q.stage < STAGES.length && !interactHidden(it) && !(it.id === 'hvat') && !(it.id === 'vent' && q.flags.ladder);
      m.visible = active && !net.rides.size && Math.hypot(it.x - net.me.x, it.z - net.me.z) > 2.2;   // вплотную ромб только мешает — там уже подсказка с клавишей
      m.position.set(it.x, 2.1 + Math.sin(clock.elapsedTime * 2.5) * 0.08, it.z); m.rotation.y = clock.elapsedTime * 1.5;
    }
  });
  return <>{items.map(({ m }, i) => <primitive key={i} object={m} />)}</>;
}

/** Уровни 3 (технический) и 2 (жилой): полы, потолки, лампы, таблички, дым в серверной, NPC */
function Lower() {
  return (
    <>
      <Sign text={['СЕРВЕРНАЯ «ОПЕКУН-УЗЕЛ»']} pos={[84.32, 3.15, 10]} rot={Math.PI / 2} small size={0.75} />
      <Sign text={['ВЫХОД → ЛЕСТНИЦА']} pos={[83.68, 3.15, 10]} rot={-Math.PI / 2} small size={0.75} />
      <Sign text={['ЛЕСТНИЦА ↑ ЖИЛОЙ УРОВЕНЬ']} pos={[103.6, 4.02, 10]} rot={-Math.PI / 2} small size={0.5} />
      <Smoke />
      <Sign text={['РЕАКТОРНЫЙ ЗАЛ']} pos={[94, 3.15, 11.18]} rot={Math.PI} small size={0.75} />
      <Sign text={['АВАРИЙНЫЙ ЛЮК ↑ УРОВЕНЬ 1']} pos={[99.7, 3.2, 14.65]} rot={-Math.PI / 2} small size={0.58} />
      {[['А1', 143], ['А2', 149], ['Б1', 155], ['Б2', 161], ['МЕДОТСЕК', 169]].map(([t, x]) => <Sign key={t as string} text={[t as string]} pos={[x as number, 2.95, 1.68]} rot={Math.PI} small size={0.6} />)}
      <Sign text={['КАФЕТЕРИЙ']} pos={[159.5, 3.1, -1.68]} small size={0.7} />
      <Sign text={['ЛИФТ ↑ УРОВЕНЬ 1']} pos={[181.68, 2.98, 0]} rot={-Math.PI / 2} small size={0.7} />
      <Sign text={['ЛЕСТНИЦА ↓ ТЕХТОННЕЛИ']} pos={[140.32, 2.98, 0]} rot={Math.PI / 2} small size={0.7} />
      <Npcs />
    </>
  );
}

/** Активная зона реактора: корпус, кольца, светящееся ядро. Перегрузка (флаг reactor) — ядро краснеет и пульсирует, мигает аварийный свет */
const coreMat = new THREE.MeshStandardMaterial({ color: '#0a2030', emissive: '#4fd6ff', emissiveIntensity: 1.6, transparent: true, opacity: 0.85 });
function ReactorCore({ b }: { b: Box }) {
  useFrame(({ clock }) => {
    const hot = !!net.quest.flags.reactor, t = clock.elapsedTime;
    coreMat.emissive.set(hot ? '#ff4a20' : '#4fd6ff');
    coreMat.emissiveIntensity = hot ? 1.6 + Math.sin(t * 9) * 0.9 : 1.4 + Math.sin(t * 1.5) * 0.2;
    const light = lampOf('reactor'); if (light) { light.color.set(hot ? '#ff5530' : '#5fd8ff'); light.intensity = hot ? (Math.sin(t * 6) > 0 ? 22 : 6) : 10; }
  });
  const r = Math.min(b.w, b.d) / 2;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={0.25} material={MAT.trim} castShadow><cylinderGeometry args={[r, r * 1.05, 0.5, 28]} /></mesh>
      <mesh position-y={b.h / 2} material={coreMat}><cylinderGeometry args={[r * 0.55, r * 0.55, b.h - 0.8, 24]} /></mesh>
      {[0.25, 0.5, 0.75].map(k => <mesh key={k} position-y={b.h * k + 0.2} material={MAT.pipe}><torusGeometry args={[r * 0.72, 0.09, 8, 28]} /></mesh>)}
      {[0, 1, 2, 3].map(k => <mesh key={k} position={[Math.cos(k * Math.PI / 2) * r * 0.8, b.h / 2, Math.sin(k * Math.PI / 2) * r * 0.8]} material={MAT.trim}><boxGeometry args={[0.18, b.h - 0.6, 0.18]} /></mesh>)}
      <mesh position-y={b.h - 0.2} material={MAT.trim}><cylinderGeometry args={[r * 0.9, r * 0.9, 0.4, 28]} /></mesh>
      <mesh position-y={0.52} rotation-x={-Math.PI / 2} material={MAT.stripe}><ringGeometry args={[r * 1.08, r * 1.3, 32]} /></mesh>
    </group>
  );
}

/** Дым в серверной на стадии «Тревога»: полупрозрачные клубы под потолком, со временем гуще */
function Smoke() {
  const puffs = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: '#6e6a66', transparent: true, opacity: 0, depthWrite: false }));
    m.renderOrder = 3; m.raycast = () => {}; return m;
  }), []);
  useFrame(({ clock }) => {
    const on = net.quest.stage === S.alarm && !net.quest.done;
    // клубы поднимаются из горелой стойки, растут и расползаются под потолком
    for (const [i, m] of puffs.entries()) {
      m.visible = on; const k = (clock.elapsedTime * 0.13 + i / puffs.length) % 1, a = i * 2.4, r = Math.max(0, k - 0.35) * 5;
      m.position.set(79.5 + Math.cos(a) * r, 1.5 + Math.min(k * 5.5, 2.15), 5.5 + Math.abs(Math.sin(a)) * r); m.scale.setScalar(0.25 + k * 1.5); m.scale.y *= k > 0.4 ? 0.45 : 0.9;
      (m.material as THREE.MeshBasicMaterial).opacity = on ? 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.05)) : 0;
    }
  });
  return <>{puffs.map((m, i) => <primitive key={i} object={m} />)}</>;
}
