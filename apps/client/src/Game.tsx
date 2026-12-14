// Игровой экран M0: атриум Убежища 77, свой персонаж (предсказание), напарники (интерполяция), камера от третьего лица.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WORLD, type Anim, type Box } from '@db/shared';
import { net } from './net';
import { bindInput, look, readSample } from './input';
import { Overlay } from './Overlay';

export function Game() {
  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 70, near: 0.1, far: 120 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        onCreated={({ gl }) => { (window as any).__gl = gl; }}>
        <Scene />
      </Canvas>
      <Overlay />
    </>
  );
}

function Scene() {
  const { gl, scene } = useThree();
  useEffect(() => bindInput(gl.domElement), [gl]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.35; scene.background = new THREE.Color('#0b0f13'); scene.fog = new THREE.Fog('#0b0f13', 18, 48);
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#c9d8e6', '#2a2418', 0.55]} />
      <directionalLight position={[6, 14, 8]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={13} shadow-camera-bottom={-13} />
      {[[-9, -5], [9, -5], [-9, 5], [9, 5], [0, 0]].map(([x, z], i) => <pointLight key={i} position={[x, 6.2, z]} intensity={14} distance={16} decay={1.6} color={i === 4 ? '#ffd38a' : '#dfe9ff'} />)}
      <pointLight position={[0, 4.5, -9]} intensity={10} distance={10} color="#ffb000" />
      <Atrium />
      <LocalPlayer />
      <Remotes />
    </>
  );
}

// ——— уровень ———
const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: '#56626c', metalness: 0.55, roughness: 0.55 }),
  trim: new THREE.MeshStandardMaterial({ color: '#2f3840', metalness: 0.7, roughness: 0.4 }),
  pillar: new THREE.MeshStandardMaterial({ color: '#6b7680', metalness: 0.6, roughness: 0.45 }),
  crate: new THREE.MeshStandardMaterial({ color: '#7a5a36', metalness: 0.05, roughness: 0.85 }),
  console: new THREE.MeshStandardMaterial({ color: '#3a4249', metalness: 0.6, roughness: 0.5 }),
  door: new THREE.MeshStandardMaterial({ color: '#6f746e', metalness: 0.8, roughness: 0.35 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 0.2, roughness: 0.6 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#fff0c8', emissiveIntensity: 2.2 }),
  screen: new THREE.MeshStandardMaterial({ color: '#0a1a0a', emissive: '#59ff7a', emissiveIntensity: 1.2 }),
};

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#3a3f43'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = '#25292c'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; g.strokeRect(5, 5, 246, 246);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18, 11); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function Atrium() {
  const floor = useMemo(floorTexture, []);
  const { halfW, halfD } = WORLD;
  return (
    <group name="level">
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[halfW * 2, halfD * 2]} /><meshStandardMaterial map={floor} metalness={0.3} roughness={0.7} /></mesh>
      {/* жёлтая разметка безопасности перед гермодверью */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -8.3]}><ringGeometry args={[3.4, 3.7, 48, 1, 0, Math.PI]} /><primitive object={MAT.stripe} attach="material" /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 7, 0]}><planeGeometry args={[halfW * 2, halfD * 2]} /><meshStandardMaterial color="#20262b" metalness={0.5} roughness={0.7} side={THREE.DoubleSide} /></mesh>
      {WORLD.boxes.map((b, i) => <BoxView key={i} b={b} />)}
      {/* светильники */}
      {[-12, -6, 0, 6, 12].map(x => [-6, 0, 6].map(z => <mesh key={`${x}${z}`} position={[x, 6.95, z]}><boxGeometry args={[2.2, 0.06, 0.35]} /><primitive object={MAT.lamp} attach="material" /></mesh>))}
      <VaultDoor />
      <Sign />
    </group>
  );
}

function BoxView({ b }: { b: Box }) {
  if (b.kind === 'door') return null;                         // рисуется отдельно — круглая гермодверь
  const mat = MAT[b.kind as keyof typeof MAT] ?? MAT.wall;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={b.h / 2} castShadow receiveShadow material={mat}><boxGeometry args={[b.w, b.h, b.d]} /></mesh>
      {b.kind === 'wall' && <mesh position-y={1.0} material={MAT.trim}><boxGeometry args={[b.w + 0.02, 0.12, b.d + 0.04]} /></mesh>}
      {b.kind === 'wall' && <mesh position-y={0.1} material={MAT.stripe}><boxGeometry args={[b.w + 0.02, 0.2, b.d + 0.04]} /></mesh>}
      {b.kind === 'pillar' && <mesh position-y={1.3} material={MAT.stripe}><boxGeometry args={[b.w + 0.04, 0.16, b.d + 0.04]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0, b.h + 0.18, -0.12]} rotation-x={-0.5} material={MAT.screen}><boxGeometry args={[0.8, 0.45, 0.05]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0.35, b.h + 0.2, 0.15]} rotation-x={0.5} material={MAT.stripe}><cylinderGeometry args={[0.04, 0.04, 0.4]} /></mesh>}
      {b.kind === 'crate' && <mesh position-y={b.h + 0.001} rotation-x={-Math.PI / 2} material={MAT.trim}><planeGeometry args={[b.w * 0.9, b.d * 0.9]} /></mesh>}
    </group>
  );
}

function VaultDoor() {
  // гермодверь-шестерня Ø 6,4 м, утоплена в северную стену
  const teeth = 14;
  return (
    <group position={[0, 3.3, -10.95]}>
      <mesh rotation-x={Math.PI / 2} material={MAT.trim}><cylinderGeometry args={[3.55, 3.55, 0.3, 48]} /></mesh>
      <mesh rotation-x={Math.PI / 2} position-z={0.25} material={MAT.door} castShadow><cylinderGeometry args={[3.2, 3.2, 0.5, 48]} /></mesh>
      {Array.from({ length: teeth }, (_, i) => { const a = (i / teeth) * Math.PI * 2; return (
        <mesh key={i} position={[Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.25]} rotation-z={a} material={MAT.door}><boxGeometry args={[0.5, 0.55, 0.5]} /></mesh>); })}
      <mesh rotation-x={Math.PI / 2} position-z={0.52} material={MAT.stripe}><cylinderGeometry args={[1.25, 1.25, 0.06, 40]} /></mesh>
      <mesh position-z={0.56}><planeGeometry args={[2.2, 2.2]} /><meshStandardMaterial map={useMemo(() => textTexture(['77'], 256, 256, { font: '700 150px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#1b1404' }), [])} transparent metalness={0.3} roughness={0.6} /></mesh>
    </group>
  );
}

function Sign() {
  const map = useMemo(() => textTexture(['УБЕЖИЩЕ 77 · АТРИУМ', '«Купол-Строй» — безопасность прежде всего'], 1024, 200,
    { font: '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '500 30px Roboto Condensed, Segoe UI, sans-serif', color: '#e8b83a', bg: 'rgba(10,12,14,.85)', frame: true }), []);
  return <mesh position={[-9, 4.6, -10.98]}><planeGeometry args={[5.6, 1.1]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} transparent /></mesh>;
}

/** Надписи на стенах — текстурой на плоскости: перекрываются персонажами и не «висят» поверх 3D, как DOM-подписи. */
function textTexture(lines: string[], w: number, h: number, o: { font: string; small?: string; color: string; bg?: string; frame?: boolean }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
  if (o.frame) { g.strokeStyle = o.color; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color; g.font = o.font;
  g.fillText(lines[0], w / 2, lines[1] ? h * 0.4 : h / 2);
  if (lines[1]) { g.font = o.small || o.font; g.fillStyle = '#cfc8b8'; g.fillText(lines[1], w / 2, h * 0.76); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ——— персонажи (в M1 капсулы заменит модель с шейдером комбинезона) ———
function Avatar({ color, anim, name, self }: { color: string; anim: Anim; name: string; self?: boolean }) {
  const body = useRef<THREE.Group>(null!);
  const suit = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3d6fb0', metalness: 0.15, roughness: 0.6 }), []);
  const stripe = useMemo(() => new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.5 }), [color]);
  const skin = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9a982', roughness: 0.7 }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, g = body.current; if (!g) return;
    const moving = anim === 'walk' || anim === 'run';
    const f = anim === 'run' ? 13 : 8.5;
    g.position.y = moving ? Math.abs(Math.sin(t * f)) * (anim === 'run' ? 0.09 : 0.05) : Math.sin(t * 2) * 0.008;
    g.scale.y = THREE.MathUtils.lerp(g.scale.y, anim === 'crouch' ? 0.7 : 1, 0.2);
    g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, anim === 'run' ? 0.18 : anim === 'walk' ? 0.06 : 0, 0.15);
  });
  return (
    <group>
      <group ref={body}>
        <mesh position-y={0.85} castShadow material={suit}><capsuleGeometry args={[0.3, 0.9, 6, 16]} /></mesh>
        <mesh position-y={1.12} castShadow material={stripe}><cylinderGeometry args={[0.305, 0.305, 0.1, 20]} /></mesh>
        <mesh position-y={1.62} castShadow material={skin}><sphereGeometry args={[0.2, 20, 16]} /></mesh>
        {/* «нос» — куда смотрит персонаж (модель смотрит в +z, поворот yaw + π) */}
        <mesh position={[0, 1.62, 0.19]} material={stripe}><boxGeometry args={[0.22, 0.06, 0.06]} /></mesh>
      </group>
      {!self && <Html position={[0, 2.15, 0]} center distanceFactor={10} pointerEvents="none"><div className="nametag" style={{ borderColor: color }}>{name}</div></Html>}
    </group>
  );
}

const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), dir = new THREE.Vector3();

function LocalPlayer() {
  const g = useRef<THREE.Group>(null!);
  const [anim, setAnim] = useState<Anim>('idle');
  const camDist = useRef(3.6);
  const { camera, scene } = useThree();
  useEffect(() => { net.onFirstSnap = (s) => { look.yaw = s.yaw; }; }, []);
  useFrame((_, dt) => {
    net.interpolate();
    const alpha = net.update(dt, readSample());
    const a = net.prev, b = net.me, o = net.offset;
    const x = a.x + (b.x - a.x) * alpha + o.x, y = a.y + (b.y - a.y) * alpha + o.y, z = a.z + (b.z - a.z) * alpha + o.z;
    g.current.position.set(x, y, z);
    g.current.rotation.y = look.yaw + Math.PI;
    if (net.anim !== anim) setAnim(net.anim);
    // камера: за правым плечом, не проходит сквозь стены
    const crouch = net.anim === 'crouch' ? 0.45 : 0;
    const pivot = tmp.set(x, y + 1.6 - crouch, z);
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    const back = dir.set(0.45, 0.15, 1).applyEuler(camera.rotation).normalize();
    const level = scene.getObjectByName('level');
    let want = 3.6;
    if (level) { ray.set(pivot, back); ray.far = 3.6; const hit = ray.intersectObject(level, true)[0]; if (hit) want = Math.max(0.6, hit.distance - 0.25); }
    camDist.current = want < camDist.current ? want : THREE.MathUtils.lerp(camDist.current, want, 1 - Math.exp(-dt * 6));
    camera.position.copy(pivot).addScaledVector(back, camDist.current);
  });
  return <group ref={g}><Avatar color={net.hello?.color ?? '#e8b83a'} anim={anim} name={net.hello?.name ?? ''} self /></group>;
}

function Remotes() {
  const [ids, setIds] = useState<string[]>([]);
  useFrame(() => {
    const now = [...net.remotes.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  return <>{ids.map(id => <RemotePlayer key={id} id={id} />)}</>;
}

function RemotePlayer({ id }: { id: string }) {
  const g = useRef<THREE.Group>(null!);
  const [anim, setAnim] = useState<Anim>('idle');
  const r = net.remotes.get(id);
  useFrame(() => {
    const v = net.remotes.get(id)?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, v.y, v.z); g.current.rotation.y = v.yaw + Math.PI;
    if (v.anim !== anim) setAnim(v.anim);
  });
  if (!r) return null;
  return <group ref={g}><Avatar color={r.color} anim={anim} name={r.name} /></group>;
}
