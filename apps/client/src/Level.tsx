// Уровень 1 Убежища 77: атриум, южные помещения (пост охраны, коридор, офис смотрителя), пещера за гермодверью.
// Столкновения — packages/shared/src/world.ts; здесь только вид.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { WORLD, INTERACT, STAGES, ROOM_LOCKERS, S, type Box, type Interactable } from '@db/shared';
import { mySlot, interactHidden } from './MissionHud';
import { Surface } from './Surface';
import { net } from './net';
import { Npcs } from './Npcs';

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
  rock: new THREE.MeshStandardMaterial({ color: '#4e4236', metalness: 0, roughness: 0.95, flatShading: true }),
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
function rockTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#3b332b'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const r = Math.random() * 10 + 2; g.fillStyle = `rgba(${Math.random() < 0.5 ? '120,105,85' : '20,16,12'},${Math.random() * 0.25})`; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 256, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 5); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** Надписи на стенах — текстурой на плоскости: перекрываются персонажами и не «висят» поверх 3D, как DOM-подписи. */
export function textTexture(lines: string[], w: number, h: number, o: { font: string; small?: string; color: string; bg?: string; frame?: boolean }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
  if (o.frame) { g.strokeStyle = o.color; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color; g.font = o.font;
  g.fillText(lines[0], w / 2, lines[1] ? h * 0.4 : h / 2);
  if (lines[1]) { g.font = o.small || o.font; g.fillStyle = '#cfc8b8'; g.fillText(lines[1], w / 2, h * 0.76); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const H1 = '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', SMALL = '500 30px Roboto Condensed, Segoe UI, sans-serif';

export function Level() {
  const floor = useMemo(() => tileTexture('#3a3f43', '#25292c', 18, 11), []);
  const roomFloor = useMemo(() => tileTexture('#33302b', '#1f1c18', 18, 4), []);
  const rock = useMemo(rockTexture, []);
  const boxes = useMemo(() => WORLD.boxes.filter(b => b.kind !== 'door' && b.x < 250), []);
  return (
    <group name="level">
      {/* полы: атриум, южные помещения, пещера */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[36, 22]} /><meshStandardMaterial map={floor} metalness={0.3} roughness={0.7} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 15.4]} receiveShadow><planeGeometry args={[36, 8.2]} /><meshStandardMaterial map={roomFloor} metalness={0.2} roughness={0.8} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, -19.5]} receiveShadow><planeGeometry args={[14, 17]} /><meshStandardMaterial map={rock} roughness={1} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -8.3]}><ringGeometry args={[3.4, 3.7, 48, 1, 0, Math.PI]} /><primitive object={MAT.stripe} attach="material" /></mesh>
      {/* потолки */}
      <mesh rotation-x={Math.PI / 2} position={[0, 7, 4.2]}><planeGeometry args={[36.5, 31]} /><meshStandardMaterial color="#20262b" metalness={0.5} roughness={0.7} side={THREE.DoubleSide} /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 6, -18]}><planeGeometry args={[14, 14]} /><meshStandardMaterial map={rock} color="#6a5a4a" roughness={1} side={THREE.DoubleSide} /></mesh>
      {boxes.map((b, i) => <BoxView key={i} b={b} i={i} />)}
      {[-12, -6, 0, 6, 12].map(x => [-6, 0, 6].map(z => <mesh key={`${x}${z}`} position={[x, 6.95, z]}><boxGeometry args={[2.2, 0.06, 0.35]} /><primitive object={MAT.lamp} attach="material" /></mesh>))}
      {[-11, 0, 11].map(x => <mesh key={x} position={[x, 6.95, 15.4]}><boxGeometry args={[1.6, 0.06, 0.3]} /><primitive object={MAT.lamp} attach="material" /></mesh>)}
      <VaultDoor />
      <Sign text={['УБЕЖИЩЕ 77 · АТРИУМ', '«Купол-Строй» — безопасность прежде всего']} pos={[-9, 4.6, -10.98]} />
      <Sign text={['ПОСТ ОХРАНЫ']} pos={[-10, 3.2, 10.98]} rot={Math.PI} small />
      <Sign text={['ЖИЛОЙ УРОВЕНЬ ↓']} pos={[0, 3.2, 10.98]} rot={Math.PI} small />
      <Sign text={['ОФИС СМОТРИТЕЛЯ']} pos={[10, 3.2, 10.98]} rot={Math.PI} small />
      {/* выход на поверхность: дневной свет из проёма */}
      <mesh position={[0, 3, -27.9]}><planeGeometry args={[5.4, 6]} /><meshBasicMaterial color="#f4e2c0" /></mesh>
      <Markers />
      <Lower />
      <Surface />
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
  const mat = MAT[b.kind as keyof typeof MAT] ?? MAT.wall;
  if (b.kind === 'pipe') return <mesh position={[b.x, b.h / 2 + 1.2, b.z]} rotation-z={Math.PI / 2} material={mat} castShadow><cylinderGeometry args={[b.d * 0.6, b.d * 0.6, b.w, 14]} /></mesh>;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={b.h / 2} castShadow receiveShadow material={mat}><boxGeometry args={[b.w, b.h, b.d]} /></mesh>
      {b.kind === 'wall' && <mesh position-y={1.0} material={MAT.trim}><boxGeometry args={[b.w + 0.02, 0.12, b.d + 0.04]} /></mesh>}
      {b.kind === 'wall' && <mesh position-y={0.1} material={MAT.stripe}><boxGeometry args={[b.w + 0.02, 0.2, b.d + 0.04]} /></mesh>}
      {b.kind === 'pillar' && <mesh position-y={1.3} material={MAT.stripe}><boxGeometry args={[b.w + 0.04, 0.16, b.d + 0.04]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0, b.h + 0.18, -0.12]} rotation-x={-0.5} material={MAT.screen}><boxGeometry args={[0.8, 0.45, 0.05]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0.35, b.h + 0.2, 0.15]} rotation-x={0.5} material={MAT.stripe}><cylinderGeometry args={[0.04, 0.04, 0.4]} /></mesh>}
      {b.kind === 'terminal' && <mesh position={[0.41, b.h * 0.72, 0]} rotation-y={Math.PI / 2} material={MAT.screen}><planeGeometry args={[0.8, 0.5]} /></mesh>}
      {b.kind === 'desk' && <mesh position={[0, b.h + 0.22, -0.15]} material={MAT.terminal}><boxGeometry args={[0.55, 0.42, 0.4]} /></mesh>}
      {b.kind === 'desk' && <mesh position={[0, b.h + 0.24, 0.06]} material={MAT.screen}><planeGeometry args={[0.44, 0.3]} /></mesh>}
      {b.kind === 'safe' && <mesh position={[0, b.h * 0.55, -b.d / 2 - 0.01]} rotation-x={Math.PI / 2} material={MAT.stripe}><cylinderGeometry args={[0.12, 0.12, 0.04, 20]} /></mesh>}
      {b.kind === 'locker' && [0.25, 0.5, 0.75].map(k => <mesh key={k} position={[0, b.h * k, 0]} material={MAT.trim}><boxGeometry args={[b.w + 0.02, 0.03, b.d + 0.02]} /></mesh>)}
      {b.kind === 'bed' && <mesh position-y={b.h + 0.06} material={MAT.blanket}><boxGeometry args={[b.w * 0.95, 0.12, b.d * 0.7]} /></mesh>}
      {b.kind === 'server' && [0.4, 0.9, 1.4, 1.9].map(y => <mesh key={y} position={[0, y, b.d / 2 + 0.01]} material={MAT.leds}><planeGeometry args={[b.w * 0.7, 0.05]} /></mesh>)}
      {b.kind === 'server' && [0.4, 0.9, 1.4, 1.9].map(y => <mesh key={-y} position={[0, y, -b.d / 2 - 0.01]} rotation-y={Math.PI} material={MAT.leds}><planeGeometry args={[b.w * 0.7, 0.05]} /></mesh>)}
      {b.kind === 'vent' && [0.4, 0.8, 1.2, 1.6].map(y => <mesh key={y} position={[0, y, 0.16]} material={MAT.trim}><boxGeometry args={[b.w * 0.9, 0.06, 0.04]} /></mesh>)}
      {b.kind === 'crate' && <mesh position-y={b.h + 0.001} rotation-x={-Math.PI / 2} material={MAT.trim}><planeGeometry args={[b.w * 0.9, b.d * 0.9]} /></mesh>}
    </group>
  );
}

/** Камень: неровные многогранники; длинная стена пещеры — цепочка валунов, а не один вытянутый «осколок» */
function Rock({ b, seed }: { b: Box; seed: number }) {
  const parts = useMemo(() => {
    let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const long = Math.max(b.w, b.d), thin = Math.min(b.w, b.d), alongX = b.w >= b.d;
    const n = Math.max(1, Math.round(long / 2.2)), step = long / n;
    return Array.from({ length: n }, (_, i) => {
      const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
      for (let v = 0; v < p.count; v++) { const k = 0.8 + rnd() * 0.35; p.setXYZ(v, p.getX(v) * k, p.getY(v) * k, p.getZ(v) * k); }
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
  const label = useMemo(() => textTexture(['77'], 256, 256, { font: '700 150px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#1b1404' }), []);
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

function Sign({ text, pos, rot = 0, small }: { text: string[]; pos: [number, number, number]; rot?: number; small?: boolean }) {
  const map = useMemo(() => textTexture(text, small ? 640 : 1024, small ? 120 : 200,
    { font: small ? '700 56px Oswald, Bahnschrift, Arial Narrow, sans-serif' : H1, small: SMALL, color: '#e8b83a', bg: 'rgba(10,12,14,.85)', frame: true }), [text, small]);
  return <mesh position={pos} rotation-y={rot}><planeGeometry args={small ? [3.2, 0.6] : [5.6, 1.1]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} transparent /></mesh>;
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
      m.visible = active;
      m.position.set(it.x, 2.1 + Math.sin(clock.elapsedTime * 2.5) * 0.08, it.z); m.rotation.y = clock.elapsedTime * 1.5;
    }
  });
  return <>{items.map(({ m }, i) => <primitive key={i} object={m} />)}</>;
}

/** Уровни 3 (технический) и 2 (жилой): полы, потолки, лампы, таблички, дым в серверной, NPC */
function Lower() {
  const tech = useMemo(() => tileTexture('#2c3032', '#1a1d1f', 18, 5, 0.08), []);
  const home = useMemo(() => tileTexture('#3b3530', '#26211c', 21, 11), []);
  return (
    <>
      {/* уровень 3: серверная и тоннель */}
      <mesh rotation-x={-Math.PI / 2} position={[86, 0.001, 9]} receiveShadow><planeGeometry args={[36, 10]} /><meshStandardMaterial map={tech} metalness={0.4} roughness={0.7} /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[86, 4.2, 9]}><planeGeometry args={[36, 10]} /><meshStandardMaterial color="#15191c" side={THREE.DoubleSide} /></mesh>
      {[72, 78, 90, 98].map(x => <mesh key={x} position={[x, 4.15, x < 85 ? 9 : 10]}><boxGeometry args={[1.4, 0.05, 0.25]} /><primitive object={MAT.lamp} attach="material" /></mesh>)}
      <Sign text={['СЕРВЕРНАЯ «ОПЕКУН-УЗЕЛ»']} pos={[76, 3.2, 4.27]} small />
      <Sign text={['ЛЕСТНИЦА → ЖИЛОЙ УРОВЕНЬ']} pos={[103.73, 3, 10]} rot={-Math.PI / 2} small />
      <Smoke />
      {/* реакторный зал к югу от тоннеля: потолок выше — активная зона в 5 м */}
      <mesh rotation-x={-Math.PI / 2} position={[94, 0.002, 15.75]} receiveShadow><planeGeometry args={[12, 8.5]} /><meshStandardMaterial map={tech} color="#8a8f80" metalness={0.4} roughness={0.7} /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[94, 6.4, 15.75]}><planeGeometry args={[12, 8.5]} /><meshStandardMaterial color="#121517" side={THREE.DoubleSide} /></mesh>
      {[90, 98].map(x => <mesh key={x} position={[x, 6.35, 15.75]}><boxGeometry args={[1.4, 0.05, 0.25]} /><primitive object={MAT.lamp} attach="material" /></mesh>)}
      <Sign text={['РЕАКТОРНЫЙ ЗАЛ ↓']} pos={[97.6, 3, 11.22]} rot={Math.PI} small />
      <Sign text={['АВАРИЙНЫЙ ВЫХОД ↑ УРОВЕНЬ 1']} pos={[99.73, 3.4, 16.2]} rot={-Math.PI / 2} small />
      {/* уровень 2: коридор, комнаты, медотсек, кафетерий */}
      <mesh rotation-x={-Math.PI / 2} position={[161, 0.001, -1.5]} receiveShadow><planeGeometry args={[42, 22]} /><meshStandardMaterial map={home} metalness={0.15} roughness={0.85} /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[161, 3.6, -1.5]}><planeGeometry args={[42, 22]} /><meshStandardMaterial color="#2a2622" side={THREE.DoubleSide} /></mesh>
      {[144, 152, 160, 168, 176].map(x => <mesh key={x} position={[x, 3.55, 0]}><boxGeometry args={[1.6, 0.05, 0.3]} /><primitive object={MAT.lamp} attach="material" /></mesh>)}
      {[['А1', 143], ['А2', 149], ['Б1', 155], ['Б2', 161], ['МЕДОТСЕК', 169]].map(([t, x]) => <Sign key={t as string} text={[t as string]} pos={[x as number, 2.85, 1.98]} rot={Math.PI} small />)}
      <Sign text={['КАФЕТЕРИЙ']} pos={[159.5, 2.85, -1.98]} small />
      <Sign text={['ЛИФТ → УРОВЕНЬ 1']} pos={[181.73, 2.6, 0]} rot={-Math.PI / 2} small />
      <Sign text={['← ТЕХТОННЕЛИ']} pos={[140.27, 2.6, 0]} rot={Math.PI / 2} small />
      <Npcs />
    </>
  );
}

/** Активная зона реактора: корпус, кольца, светящееся ядро. Перегрузка (флаг reactor) — ядро краснеет и пульсирует, мигает аварийный свет */
const coreMat = new THREE.MeshStandardMaterial({ color: '#0a2030', emissive: '#4fd6ff', emissiveIntensity: 1.6, transparent: true, opacity: 0.85 });
function ReactorCore({ b }: { b: Box }) {
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const hot = !!net.quest.flags.reactor, t = clock.elapsedTime;
    coreMat.emissive.set(hot ? '#ff4a20' : '#4fd6ff');
    coreMat.emissiveIntensity = hot ? 1.6 + Math.sin(t * 9) * 0.9 : 1.4 + Math.sin(t * 1.5) * 0.2;
    if (light.current) { light.current.color.set(hot ? '#ff5530' : '#5fd8ff'); light.current.intensity = hot ? (Math.sin(t * 6) > 0 ? 22 : 6) : 10; }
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
      <pointLight ref={light} position-y={2.5} distance={12} decay={1.6} />
    </group>
  );
}

/** Дым в серверной на стадии «Тревога»: полупрозрачные клубы под потолком, со временем гуще */
function Smoke() {
  const puffs = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: '#6e6a66', transparent: true, opacity: 0, depthWrite: false }));
    m.position.set(69.5 + (i % 7) * 2.2, 2.6 + (i % 3) * 0.4, 5.5 + Math.floor(i / 7) * 6); m.scale.set(2.2, 0.9, 2.2); return m;
  }), []);
  useFrame(({ clock }) => {
    const on = net.quest.stage === S.alarm && !net.quest.done;
    for (const [i, m] of puffs.entries()) { m.visible = on; (m.material as THREE.MeshBasicMaterial).opacity = on ? 0.16 + 0.06 * Math.sin(clock.elapsedTime * 0.7 + i) : 0; m.position.y += Math.sin(clock.elapsedTime + i) * 0.002; }
  });
  return <>{puffs.map((m, i) => <primitive key={i} object={m} />)}</>;
}
