// Костры пустоши (А4): каменное кольцо, тлеющие угли, дрова, брёвна для сидения, живое пламя, искры,
// тёплый мерцающий свет и еда, которая жарится прямо на углях.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { terrainAt, type CampFireSnap } from '@db/shared';
import { net } from './net';
import { pbr } from './pbr';

const STONE = new THREE.MeshStandardMaterial({ color: '#4a433b', roughness: 0.96 });
const CHAR = new THREE.MeshStandardMaterial({ color: '#1c1714', roughness: 0.98 });
const EMBER = new THREE.MeshStandardMaterial({ color: '#2b0d04', emissive: '#ff4b10', emissiveIntensity: 1.9, roughness: 0.9 });
const FLAME_OUT = new THREE.MeshBasicMaterial({ color: '#ff7018', transparent: true, opacity: 0.86, depthWrite: false });
const FLAME_IN = new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.92, depthWrite: false });
const SPARK = new THREE.MeshBasicMaterial({ color: '#ffcc55', transparent: true, opacity: 0.9, depthWrite: false });
const MEAT_RAW = new THREE.MeshStandardMaterial({ color: '#8f3a32', roughness: 0.75 });
const MEAT_OK = new THREE.MeshStandardMaterial({ color: '#a86428', roughness: 0.5 });
const MEAT_BURN = new THREE.MeshStandardMaterial({ color: '#1c1816', roughness: 0.95 });
const TIN = new THREE.MeshStandardMaterial({ color: '#7a8086', metalness: 0.7, roughness: 0.45 });

function OneCampfire({ fire }: { fire: CampFireSnap }) {
  const light = useRef<THREE.PointLight>(null!);
  const flameA = useRef<THREE.Mesh>(null!), flameB = useRef<THREE.Mesh>(null!);
  const sparks = useRef<THREE.Mesh[]>([]);
  const logMat = useMemo(() => pbr('weathered_planks', 2, { proj: true, color: '#7a6550' }), []);
  const stones = useMemo(() => Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return [Math.sin(a) * 0.62, Math.cos(a) * 0.62, a] as [number, number, number];
  }), []);
  const benches = useMemo(() => fire.kit ? [] : [0, 1, 2, 3, 4, 5].map(i => {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    return [Math.sin(a) * 1.72, Math.cos(a) * 1.72, a] as [number, number, number];
  }), [fire.kit]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + fire.x * 0.13;
    const d = Math.hypot(net.me.x - fire.x, net.me.z - fire.z);
    if (light.current) {
      light.current.intensity = d < 36 ? 4.2 + Math.sin(t * 9.3) * 0.65 + Math.sin(t * 17.1) * 0.35 : 0;
    }
    if (flameA.current) {
      flameA.current.scale.set(0.85 + Math.sin(t * 8.1) * 0.14, 0.9 + Math.sin(t * 11.4) * 0.22, 0.85 + Math.cos(t * 7.3) * 0.14);
      flameA.current.rotation.y = t * 1.2;
    }
    if (flameB.current) {
      flameB.current.scale.set(0.75 + Math.cos(t * 9.7) * 0.12, 0.85 + Math.cos(t * 13.2) * 0.2, 0.75 + Math.sin(t * 8.5) * 0.12);
      flameB.current.rotation.y = -t * 1.6;
    }
    sparks.current.forEach((m, i) => {
      if (!m) return;
      const p = ((t * (0.45 + (i % 3) * 0.15) + i * 0.27) % 1);
      m.position.set(Math.sin(t * 2 + i * 1.9) * (0.14 + p * 0.28), 0.25 + p * 1.55, Math.cos(t * 1.7 + i * 2.3) * (0.14 + p * 0.28));
      const s = Math.max(0.01, (1 - p) * 0.045);
      m.scale.setScalar(s);
    });
  });

  return (
    <group position={[fire.x, terrainAt(fire.x, fire.z), fire.z]}>
      {/* каменное кольцо */}
      {stones.map(([x, z, a], i) => (
        <mesh key={i} position={[x, 0.1, z]} rotation={[0.2, a, 0.15]} material={STONE} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.16 + (i % 2) * 0.03, 0]} />
        </mesh>
      ))}
      {/* угли и крест из дров */}
      <mesh position-y={0.05} rotation-x={-Math.PI / 2} material={EMBER}><circleGeometry args={[0.52, 16]} /></mesh>
      {[0.2, 1.25, 2.35].map((ry, i) => (
        <mesh key={`log-${i}`} position={[0, 0.14, 0]} rotation={[0.22, ry, Math.PI / 2 - 0.15]} material={CHAR} castShadow>
          <cylinderGeometry args={[0.06, 0.075, 0.95, 8]} />
        </mesh>
      ))}
      {/* языки пламени */}
      <mesh ref={flameA} position={[0, 0.44, 0]} material={FLAME_OUT} raycast={() => null}><coneGeometry args={[0.26, 0.72, 7]} /></mesh>
      <mesh ref={flameB} position={[0.03, 0.34, -0.02]} material={FLAME_IN} raycast={() => null}><coneGeometry args={[0.15, 0.48, 6]} /></mesh>
      {/* искры */}
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={`sp-${i}`} ref={el => { if (el) sparks.current[i] = el; }} material={SPARK} raycast={() => null}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
      <pointLight ref={light} position={[0, 0.95, 0]} color="#ff9340" distance={16} decay={2} intensity={0} />
      {/* брёвна-скамейки по кругу вокруг стационарных костровищ (касательно к кругу) */}
      {benches.filter((_, i) => i % 2 === 0 || i === 1).map(([x, z, a], i) => (
        <mesh key={`b-${i}`} position={[x, 0.2, z]} rotation={[0, a, Math.PI / 2]} material={logMat} castShadow receiveShadow>
          <cylinderGeometry args={[0.19, 0.21, 1.35, 10]} />
        </mesh>
      ))}
      {/* еда, которая жарится прямо на углях */}
      {fire.cooking.map((c, i) => {
        const a = i * 2.1, mat = c.burned ? MEAT_BURN : c.ready ? MEAT_OK : MEAT_RAW;
        const isCan = c.item === 'dirty_water';
        return (
          <group key={i} position={[Math.sin(a) * 0.34, 0.28, Math.cos(a) * 0.34]}>
            {isCan
              ? <mesh material={TIN} castShadow><cylinderGeometry args={[0.08, 0.08, 0.16, 10]} /></mesh>
              : <mesh material={mat} castShadow><boxGeometry args={[0.22, 0.08, 0.14]} /></mesh>}
          </group>
        );
      })}
    </group>
  );
}

export function Campfires() {
  const [ver, setVer] = useState(0);
  useFrame(() => { if (net.campVersion !== ver) setVer(net.campVersion); });
  return <>{net.camp.fires.map(f => <OneCampfire key={f.id} fire={f} />)}</>;
}
