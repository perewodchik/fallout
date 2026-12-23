// Визуальное оформление посёлка «Изделие» (M6.5 П1 + П3):
// — «Изделие № 7» в чаше воронки (многодетальный корпус в заплатах и надписях, стабилизаторы, лючок, звенящие жестянки на проволоке, 3 состояния: спит/обезврежена, «Солнце-2», стеклянная воронка)
// — ворота-вагоны и довоенная арка «МЫ СТРОИМ УТРО»
// — купол радиотелескопа над баром «Последний звонок», звонница Сторожей Тишины, люк «Солнце-2», теплица у школы, вывески.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { IZDELIE, BOMB7, GREENHOUSE, levelAt, terrainAt, type Box } from '@db/shared';
import { net } from './net';
import { pbr } from './pbr';
import { Sign } from './Surface';
import { PAL } from './style/palette';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

function bombTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const g = c.getContext('2d')!;
  // Облупившаяся серо-оливковая сталь с потёками ржавчины
  g.fillStyle = '#4e554d'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = i % 3 === 0 ? 'rgba(118,58,28,0.22)' : 'rgba(32,35,30,0.18)';
    g.fillRect((i * 73) % 1024, (i * 41) % 512, 24 + (i % 7) * 14, 16 + (i % 5) * 18);
  }
  // Швы и ряды заклёпок
  g.strokeStyle = '#262925'; g.lineWidth = 4;
  for (const y of [96, 256, 412]) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
    g.fillStyle = '#73796e';
    for (let x = 16; x < 1024; x += 28) { g.beginPath(); g.arc(x, y - 9, 3, 0, Math.PI * 2); g.fill(); }
  }
  // Жёлто-чёрная предупреждающая полоса
  g.fillStyle = '#c89b28'; g.fillRect(0, 118, 1024, 34);
  g.fillStyle = '#1b1b18';
  for (let x = -40; x < 1060; x += 48) {
    g.beginPath(); g.moveTo(x, 118); g.lineTo(x + 22, 118); g.lineTo(x + 8, 152); g.lineTo(x - 14, 152); g.closePath(); g.fill();
  }
  // Приваренные заплатки разных оттенков
  const patches = [[120, 280, 130, 82, '#625645'], [580, 180, 110, 68, '#5a4c3d'], [810, 290, 120, 76, '#485258']];
  for (const [x, y, w, h, col] of patches as [number, number, number, number, string][]) {
    g.fillStyle = col; g.fillRect(x, y, w, h);
    g.strokeStyle = '#241e18'; g.lineWidth = 3; g.strokeRect(x, y, w, h);
  }
  // Трафаретная надпись «ИЗДЕЛИЕ № 7»
  g.fillStyle = '#e8dfc2'; g.font = '700 62px Oswald, Bahnschrift, Arial Narrow, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('ИЗДЕЛИЕ № 7', 350, 212);
  g.fillText('ИЗДЕЛИЕ № 7', 860, 212);
  g.fillStyle = '#b9aa85'; g.font = '600 22px monospace';
  g.fillText('МЕДНОГОРСК-7 · ОБЪЕКТ С-2 · НЕ ВСКРЫВАТЬ', 350, 345);
  // Нацарапанные имена путников
  g.fillStyle = 'rgba(225,218,196,0.52)'; g.font = 'italic 20px serif';
  g.fillText('Зотов 77', 175, 325);
  g.fillText('Мирра · Тишина', 635, 222);
  g.fillText('Здесь был Лёня', 870, 336);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function makeCraterPuddleMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uMode: { value: 0 }, // 0=sleep(toxic green), 1=defused(muddy), 2=sun(golden warm), 3=blown(obsidian glow)
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform float uMode; varying vec2 vUv;
      float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
      void main(){
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float a = atan(p.y, p.x);
        float edge = 0.86 + 0.10 * sin(a * 4.0 + 0.7) + 0.06 * cos(a * 7.0 - 1.1);
        float alpha = smoothstep(edge, edge - 0.16, r);
        if (alpha < 0.01) discard;
        float w = noise(p * 3.8 + vec2(uTime * 0.16, -uTime * 0.11));
        float ripple = 0.5 + 0.5 * sin(r * 16.0 - uTime * 1.4 + w * 3.2);
        vec3 col;
        if (uMode < 0.5) {
          col = mix(vec3(0.10, 0.09, 0.05), vec3(0.27, 0.30, 0.13), w * 0.65 + ripple * 0.22 * (1.0 - r * 0.5));
        } else if (uMode < 1.5) {
          col = mix(vec3(0.16, 0.18, 0.15), vec3(0.28, 0.34, 0.26), w * 0.6);
        } else if (uMode < 2.5) {
          col = mix(vec3(0.24, 0.34, 0.36), vec3(0.95, 0.82, 0.42), (1.0 - r) * 0.6 + ripple * 0.35);
        } else {
          col = mix(vec3(0.08, 0.09, 0.09), vec3(0.52, 0.78, 0.38), pow(max(0.0, 1.0 - r), 1.8) * (0.6 + 0.4 * ripple));
        }
        gl_FragColor = vec4(col, alpha * (uMode > 2.5 ? 0.96 : 0.86));
      }
    `,
  });
}

/** Ворота-вагоны (старые железнодорожные вагоны по бокам въезда) */
export function WagonGate({ b }: { b: Box }) {
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, metal: 0.55 }), []);
  const paint = useMemo(() => pbr('painted_metal_shutter', 2.5, { proj: true, color: '#7a3c2e', metal: 0.35 }), []);
  const roof = useMemo(() => pbr('roofing_felt', 2, { proj: true, color: '#5c4d42' }), []);   // плоская крыша — рубероид, не профлист
  const dark = useMemo(() => new THREE.MeshBasicMaterial({ color: '#0d0c0b' }), []);
  const iron = useMemo(() => std({ color: '#2b2824', metalness: 0.7, roughness: 0.6 }), []);
  return (
    <group position={[b.x, 0, b.z]}>
      {/* Рама и колёсные тележки */}
      <mesh position-y={0.42} material={iron} castShadow><boxGeometry args={[b.w - 0.2, 0.32, b.d - 0.3]} /></mesh>
      {[-b.w * 0.32, b.w * 0.32].map((wx, i) => (
        <group key={i} position={[wx, 0.28, 0]}>
          {[-0.6, 0.6].map((ox, j) => (
            <mesh key={j} position={[ox, 0, 0]} rotation-x={Math.PI / 2} material={iron}><cylinderGeometry args={[0.28, 0.28, b.d - 0.2, 12]} /></mesh>
          ))}
        </group>
      ))}
      {/* Кузов вагона */}
      <mesh position-y={1.85} material={paint} castShadow receiveShadow><boxGeometry args={[b.w, 2.55, b.d]} /></mesh>
      {/* Светлая облупленная полоса */}
      <mesh position-y={1.42} material={std({ color: '#c4b48e', roughness: 0.9 })}><boxGeometry args={[b.w + 0.03, 0.26, b.d + 0.03]} /></mesh>
      {/* Скруглённая крыша и вентиляторы */}
      <mesh position-y={3.22} material={roof} castShadow><boxGeometry args={[b.w + 0.16, 0.22, b.d + 0.14]} /></mesh>
      {[-2.2, 0, 2.2].map((vx, i) => <mesh key={i} position={[vx, 3.45, 0]} material={rust} castShadow><cylinderGeometry args={[0.24, 0.3, 0.24, 10]} /></mesh>)}
      {/* Тёмные окна по обеим сторонам */}
      {[-2.6, -1.1, 0.4, 1.9].map((ox, i) => (
        <group key={i}>
          <mesh position={[ox, 2.15, b.d / 2 + 0.02]} material={dark}><planeGeometry args={[0.95, 0.72]} /></mesh>
          <mesh position={[ox, 2.15, -b.d / 2 - 0.02]} rotation-y={Math.PI} material={dark}><planeGeometry args={[0.95, 0.72]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** «Изделие № 7» в чаше воронки: наклонённый корпус, стабилизаторы, лючок, звенящие жестянки и лужа */
export function IzdelieBomb() {
  const [bombState, setBombState] = useState<string>(String(net.legends.flags.izdelie_bomb ?? 'sleep'));
  const ver = useRef(-1);
  const puddleMat = useMemo(makeCraterPuddleMat, []);
  const hullTex = useMemo(bombTexture, []);
  const hullMat = useMemo(() => new THREE.MeshStandardMaterial({ map: hullTex, metalness: 0.48, roughness: 0.68 }), [hullTex]);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, metal: 0.6 }), []);
  const darkMetal = useMemo(() => std({ color: '#2b2d2a', metalness: 0.72, roughness: 0.5 }), []);
  const tin = useMemo(() => std({ color: '#8f8778', metalness: 0.65, roughness: 0.5 }), []);
  const rock = useMemo(() => pbr('cracked_concrete_wall', 2, { proj: true, color: '#7a6852' }), []);
  const ledRef = useRef<THREE.MeshStandardMaterial>(null!);
  const bellsRef = useRef<THREE.Group>(null!);
  const beaconRef = useRef<THREE.Mesh>(null!);

  const stakes = useMemo(() => Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    return { a, x: Math.cos(a) * 6.8, z: Math.sin(a) * 6.8 };
  }), []);
  const craterRocks = useMemo(() => Array.from({ length: 18 }, (_, i) => {
    const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.08;
    const r = 5.3 + (i % 3) * 0.48;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r, s: 0.45 + (i % 4) * 0.16, sy: 0.28 + (i % 3) * 0.12, rx: (i % 5) * 0.3, ry: a, rz: (i % 3) * 0.25 };
  }), []);
  const wirePairs = useMemo(() => stakes.map((s, i) => {
    const next = stakes[(i + 1) % stakes.length];
    const mx = (s.x + next.x) / 2, mz = (s.z + next.z) / 2;
    const len = Math.hypot(next.x - s.x, next.z - s.z);
    const yaw = Math.atan2(next.x - s.x, next.z - s.z);
    return { mx, mz, len, yaw };
  }), [stakes]);

  useFrame(({ clock }) => {
    if (net.legendsVersion !== ver.current) {
      ver.current = net.legendsVersion;
      const s = String(net.legends.flags.izdelie_bomb ?? 'sleep');
      setBombState(prev => prev === s ? prev : s);
    }
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    puddleMat.uniforms.uTime.value = t;
    puddleMat.uniforms.uMode.value = (bombState === 'dead' || bombState === 'defused') ? 1 : bombState === 'sun' ? 2 : bombState === 'blown' ? 3 : 0;
    if (ledRef.current) {
      if (bombState === 'sun') { ledRef.current.emissive.set('#ffd46b'); ledRef.current.emissiveIntensity = 3.2; }
      else if (bombState === 'dead' || bombState === 'defused') { ledRef.current.emissive.set('#141414'); ledRef.current.emissiveIntensity = 0; }
      else { ledRef.current.emissive.set('#ff8e2b'); ledRef.current.emissiveIntensity = 0.8 + 0.7 * Math.sin(t * 2.4); }
    }
    if (bellsRef.current) {
      bellsRef.current.children.forEach((c, i) => {
        c.rotation.z = Math.sin(t * 2.1 + i * 1.3) * 0.18;
        c.rotation.x = Math.cos(t * 1.7 + i * 0.9) * 0.10;
      });
    }
    if (beaconRef.current) {
      const m = beaconRef.current.material as THREE.MeshBasicMaterial;
      m.opacity = 0.14 + 0.04 * Math.sin(t * 1.6);
    }
  });

  const [bx, bz] = IZDELIE.bomb;
  const isSun = bombState === 'sun';
  const isBlown = bombState === 'blown';

  return (
    <group position={[bx, 0, bz]}>
      {/* Чаша воронки, земляной вал и камни по краю */}
      <mesh position={[0, -IZDELIE.pit + 0.42, 0]} rotation-x={-Math.PI / 2} material={puddleMat}><planeGeometry args={[9.4, 9.4]} /></mesh>
      {craterRocks.map((rk, i) => (
        <mesh key={i} position={[rk.x, terrainAt(bx + rk.x, bz + rk.z) + rk.sy * 0.4, rk.z]} rotation={[rk.rx, rk.ry, rk.rz]} scale={[rk.s * 1.4, rk.sy, rk.s]} material={rock} receiveShadow castShadow>
          <dodecahedronGeometry args={[0.85, 0]} />
        </mesh>
      ))}

      {/* Корпус «Изделия № 7» (отсутствует, если взорвано — остаётся стеклянная воронка) */}
      {!isBlown ? (
        <group position={[0, BOMB7.y, BOMB7.dz]} rotation={BOMB7.rot}>
          {/* Основной цилиндрический корпус длиной с автобус */}
          <mesh rotation-x={Math.PI / 2} material={hullMat} castShadow receiveShadow>
            <cylinderGeometry args={[1.05, BOMB7.r, BOMB7.len, 24]} />
          </mesh>
          {/* Носовой обтекатель, ушедший в глину и воду */}
          <mesh position={[0, 0, -3.7]} rotation-x={-Math.PI / 2} material={darkMetal} castShadow>
            <coneGeometry args={[BOMB7.noseR, BOMB7.nose, 24]} />
          </mesh>
          {/* Усиленные обручи по корпусу */}
          {[-2.1, -0.4, 1.5, 2.75].map((z, i) => (
            <mesh key={i} position={[0, 0, z]} material={isSun && i === 1 ? std({ color: '#ffe59c', emissive: '#ffbe44', emissiveIntensity: 2.6 }) : rust} castShadow>
              <torusGeometry args={[1.12, 0.07, 10, 24]} />
            </mesh>
          ))}
          {/* Хвостовая юбка и 4 стабилизатора */}
          <mesh position={[0, 0, 3.25]} rotation-x={Math.PI / 2} material={rust} castShadow>
            <cylinderGeometry args={[0.92, 1.1, 0.9, 20]} />
          </mesh>
          {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
            <group key={i} rotation-z={a + Math.PI / 4}>
              <mesh position={[1.38, 0, 2.55]} material={rust} castShadow>
                <boxGeometry args={[0.95, 0.09, 1.65]} />
              </mesh>
              <mesh position={[1.82, 0, 2.7]} material={darkMetal}>
                <boxGeometry args={[0.08, 0.24, 1.35]} />
              </mesh>
            </group>
          ))}
          {/* Технический лючок на хвосте + индикаторная лампа */}
          <mesh position={[0, 0.08, 3.72]} material={darkMetal} castShadow><boxGeometry args={[0.76, 0.64, 0.14]} /></mesh>
          <mesh position={[0.24, 0.2, 3.81]}><sphereGeometry args={[0.065, 10, 8]} /><meshStandardMaterial ref={ledRef} color="#ffaa44" emissive="#ff8e2b" emissiveIntensity={1.2} /></mesh>
        </group>
      ) : (
        /* Стеклянная воронка после взрыва */
        <group>
          <mesh position={[0, -0.75, 0]} material={std({ color: '#1b2824', roughness: 0.18, metalness: 0.6, emissive: '#2e5528', emissiveIntensity: 0.45 })}>
            <torusGeometry args={[4.4, 0.48, 8, 24]} />
          </mesh>
          {[[-2.4, 1.6], [2.6, -1.9], [-1.8, -2.5], [1.7, 2.4]].map(([rx, rz], i) => (
            <mesh key={i} position={[rx, terrainAt(bx + rx, bz + rz) + 0.2, rz]} rotation={[0.4 * i, i, 0.2]} material={darkMetal} castShadow>
              <boxGeometry args={[1.1, 0.3, 0.7]} />
            </mesh>
          ))}
        </group>
      )}

      {/* Колья с проволокой и качающимися жестянками Сторожей Тишины */}
      {!isBlown && (
        <group>
          {stakes.map((s, i) => (
            <mesh key={i} position={[s.x, 0.9, s.z]} rotation={[0.06, s.a, 0.05]} material={rust} castShadow>
              <cylinderGeometry args={[0.04, 0.05, 1.85, 6]} />
            </mesh>
          ))}
          {/* Натянутая проволока между кольями */}
          {wirePairs.map((w, i) => (
            <mesh key={`w${i}`} position={[w.mx, 1.58, w.mz]} rotation={[Math.PI / 2, 0, -w.yaw]} material={darkMetal}>
              <cylinderGeometry args={[0.015, 0.015, w.len, 5]} />
            </mesh>
          ))}
          <group ref={bellsRef}>
            {wirePairs.map((w, i) => (
              <group key={i} position={[w.mx, 1.56, w.mz]}>
                <mesh position={[0, -0.09, 0]} material={darkMetal}><cylinderGeometry args={[0.008, 0.008, 0.18, 4]} /></mesh>
                <mesh position={[0, -0.24, 0]} material={tin} castShadow><cylinderGeometry args={[0.06, 0.08, 0.22, 8]} /></mesh>
              </group>
            ))}
          </group>
        </group>
      )}

      {/* Свет «Солнца-2» — виден с шоссе и моста */}
      {isSun && (
        <group>
          <pointLight position={[0, 5.5, 0]} color="#ffda86" intensity={45} distance={65} decay={1.6} />
          <mesh ref={beaconRef} position={[0, 14, 0]}>
            <cylinderGeometry args={[0.9, 2.8, 26, 16, 1, true]} />
            <meshBasicMaterial color="#ffe29a" transparent opacity={0.16} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Плёночная теплица у школы: дуги, плёнка до земли, торцы, дверь с востока, рассада на грядках; при «Солнце-2» растёт гуще. Размеры и коробки — GREENHOUSE */
function Greenhouse({ sun, glass, rust, planks }: { sun: boolean; glass: THREE.Material; rust: THREE.Material; planks: THREE.Material }) {
  const G = GREENHOUSE, L = G.len / 2, soil = useMemo(() => std({ color: PAL.woodDark, roughness: 1 }), []), leaf = useMemo(() => std({ color: PAL.lawn, roughness: 0.9, side: THREE.DoubleSide }), []);
  const plants = useMemo(() => { const g = new THREE.ConeGeometry(0.11, 0.3, 4, 1, true), n = 2 * 3 * 13, m = new THREE.InstancedMesh(g, leaf, n), o = new THREE.Object3D(); let k = 0;
    for (const s of [-1, 1]) for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) { const v = Math.abs(Math.sin(i * 12.9 + row * 78.2 + s * 3.1) * 43.7) % 1, h = (sun ? 1.7 : 0.6) + v * 0.6; o.position.set(-L + 0.62 + i * 0.41, G.bedH + 0.15 * h, s * G.bed + (row - 1) * 0.28); o.rotation.set(Math.PI, v * 6, (v - 0.5) * 0.2); o.scale.set(sun ? 1.5 : 1, h, sun ? 1.5 : 1); o.updateMatrix(); m.setMatrixAt(k++, o.matrix); }
    m.raycast = () => {}; m.userData.passable = true; m.computeBoundingSphere(); return m; }, [sun, leaf]);
  return <group position={[G.x, 0, G.z]}>
    <mesh position-y={G.side} rotation-z={Math.PI / 2} material={glass}><cylinderGeometry args={[G.r, G.r, G.len, 14, 1, true, 0, Math.PI]} /></mesh>
    {[-1, 1].map(s => <group key={s}>
      <mesh position={[0, G.side / 2 + 0.12, s * G.r]} material={glass}><boxGeometry args={[G.len, G.side - 0.24, 0.02]} /></mesh>
      <mesh position={[0, 0.12, s * G.r]} material={planks} castShadow><boxGeometry args={[G.len, 0.24, 0.08]} /></mesh>
      <mesh position={[0, G.bedH / 2 - 0.02, s * G.bed]} material={planks} receiveShadow castShadow><boxGeometry args={[G.len - 0.8, G.bedH - 0.04, G.bedW]} /></mesh>
      <mesh position={[0, G.bedH / 2, s * G.bed]} material={soil} receiveShadow><boxGeometry args={[G.len - 0.9, G.bedH, G.bedW - 0.1]} /></mesh>
      <mesh position={[L, 1.2, s * 0.62]} material={planks} castShadow><boxGeometry args={[0.1, 2.4, 0.1]} /></mesh>
      <mesh position={[L, 1.2, s * 1.38]} material={glass}><boxGeometry args={[0.02, 2.2, 1.4]} /></mesh>
    </group>)}
    <mesh position={[L, 2.42, 0]} material={planks}><boxGeometry args={[0.1, 0.1, 1.36]} /></mesh>
    <mesh position={[-L, G.side, 0]} rotation-y={-Math.PI / 2} material={glass}><circleGeometry args={[G.r, 20, 0, Math.PI]} /></mesh>
    <mesh position={[-L, G.side / 2 + 0.01, 0]} material={glass}><boxGeometry args={[0.02, G.side, G.r * 2 - 0.1]} /></mesh>
    {[-L, -L / 3, L / 3, L].map(x => <group key={x}>
      <mesh position={[x, G.side, 0]} rotation-y={Math.PI / 2} material={rust} castShadow><torusGeometry args={[G.r + 0.03, 0.04, 6, 16, Math.PI]} /></mesh>
      {[-1, 1].map(s => <mesh key={s} position={[x, G.side / 2, s * (G.r + 0.05)]} material={rust}><boxGeometry args={[0.08, G.side, 0.08]} /></mesh>)}
    </group>)}
    <primitive object={plants} />
  </group>;
}

/** Архитектурные приметы Изделия: арка «МЫ СТРОИМ УТРО», купол радиотелескопа над баром, звонница, люк «Солнце-2», теплица и вывески */
export function IzdelieLandmarks() {
  const [bombState, setBombState] = useState<string>(String(net.legends.flags.izdelie_bomb ?? 'sleep'));
  const ver = useRef(-1);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 2, { proj: true, color: '#9c9484' }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, metal: 0.6 }), []);
  const domeMat = useMemo(() => { const m = pbr('painted_metal_shutter', 3, { proj: true, color: '#7a8a8e', metal: 0.45 }); m.side = THREE.DoubleSide; return m; }, []);
  const planks = useMemo(() => pbr('weathered_planks', 2, { proj: true }), []);
  const glass = useMemo(() => std({ color: '#b4c6be', transparent: true, opacity: 0.36, roughness: 0.35, side: THREE.DoubleSide }), []);
  const bellRef = useRef<THREE.Group>(null!);

  useFrame(({ clock }) => {
    if (net.legendsVersion !== ver.current) {
      ver.current = net.legendsVersion;
      const s = String(net.legends.flags.izdelie_bomb ?? 'sleep');
      setBombState(prev => prev === s ? prev : s);
    }
    if (bellRef.current) bellRef.current.rotation.z = Math.sin(clock.elapsedTime * 1.4) * 0.08;
  });

  const isSun = bombState === 'sun';
  const [ax, az] = IZDELIE.arch;
  const [bellX, bellZ] = IZDELIE.bell;
  const [hx, hz] = IZDELIE.hatch;

  return (
    <group name="izdelie-landmarks">
      {/* Довоенная арка «МЫ СТРОИМ УТРО» над южными воротами */}
      <group position={[ax, 0, az]}>
        {[-4.8, 4.8].map((x, i) => (
          <group key={i} position={[x, 0, 0]}>
            <mesh position-y={2.9} material={concrete} castShadow receiveShadow><boxGeometry args={[0.9, 5.8, 0.9]} /></mesh>
            <mesh position-y={0.4} material={rust}><boxGeometry args={[1.15, 0.8, 1.15]} /></mesh>
          </group>
        ))}
        <mesh position={[0, 5.85, 0]} material={rust} castShadow><boxGeometry args={[11.2, 0.55, 0.8]} /></mesh>
        <Sign text="МЫ СТРОИМ УТРО" sub="посёлок «Изделие» · тихий час в 12:00" pos={[0, 5.1, 0.46]} w={7.6} color="#18323e" bg="#ded3b2" />
        <Sign text="МЫ СТРОИМ УТРО" sub="выход на дорогу" pos={[0, 5.1, -0.46]} rot={Math.PI} w={7.6} color="#18323e" bg="#ded3b2" />
      </group>

      {/* Купол радиотелескопа над баром «Последний звонок» (726, 4) + сплошной потолок/крыша бара */}
      <group position={[726, 3.4, 4]}>
        <mesh position={[0, 0.06, 0]} material={planks} castShadow receiveShadow><boxGeometry args={[12.4, 0.14, 9.4]} /></mesh>
        <mesh position={[0, 0.15, 0]} material={rust} castShadow receiveShadow><boxGeometry args={[12.5, 0.06, 9.5]} /></mesh>
        <mesh material={domeMat} castShadow receiveShadow>
          <sphereGeometry args={[5.4, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
        </mesh>
        {[0, Math.PI / 3, Math.PI * 2 / 3].map((r, i) => (
          <mesh key={i} rotation-y={r} material={rust}>
            <torusGeometry args={[5.42, 0.08, 6, 24, Math.PI]} />
          </mesh>
        ))}
        <mesh position={[0, 5.5, 0]} material={rust}><cylinderGeometry args={[0.07, 0.14, 1.6, 8]} /></mesh>
        <Sign text="БАР «ПОСЛЕДНИЙ ЗВОНОК»" sub="под куполом · Варвара Кнут" pos={[6.38, -0.4, 0]} rot={Math.PI / 2} w={5.2} color="#f5d58c" bg="#2a1d17" />
      </group>

      {/* Звонница Сторожей Тишины у часовни */}
      <group position={[bellX, 0, bellZ]}>
        {[-0.95, 0.95].map((z, i) => (
          <mesh key={i} position={[0, 1.65, z]} material={planks} castShadow><boxGeometry args={[0.16, 3.3, 0.16]} /></mesh>
        ))}
        <mesh position={[0, 3.25, 0]} material={planks} castShadow><boxGeometry args={[0.24, 0.2, 2.4]} /></mesh>
        <mesh position={[0, 3.55, 0]} material={rust} castShadow><boxGeometry args={[1.1, 0.1, 2.6]} /></mesh>
        <group ref={bellRef} position={[0, 3.15, 0]}>
          <mesh position={[0, -0.45, 0]} material={rust}><cylinderGeometry args={[0.03, 0.03, 0.9, 6]} /></mesh>
          <mesh position={[0, -1.05, 0]} material={std({ color: '#8a6c44', metalness: 0.72, roughness: 0.42 })} castShadow>
            <cylinderGeometry args={[0.24, 0.34, 0.65, 14]} />
          </mesh>
        </group>
      </group>

      {/* Технический люк «Солнце-2» */}
      <group position={[hx, 0, hz]}>
        <mesh position-y={0.14} material={concrete} receiveShadow castShadow><cylinderGeometry args={[1.15, 1.3, 0.28, 16]} /></mesh>
        <mesh position-y={0.32} material={rust} castShadow><cylinderGeometry args={[0.92, 0.95, 0.12, 16]} /></mesh>
        <mesh position={[0, 0.46, 0]} rotation-x={Math.PI / 2} material={std({ color: '#9c3222', metalness: 0.5, roughness: 0.5 })}>
          <torusGeometry args={[0.32, 0.045, 8, 16]} />
        </mesh>
      </group>

      <Greenhouse sun={isSun} glass={glass} rust={rust} planks={planks} />

      {/* Вывески основных зданий Изделия */}
      <Sign text="УЧАСТОК ШЕРИФА" sub="шериф Лаптев · закон" pos={[768.7, 2.8, 4]} rot={-Math.PI / 2} w={3.6} color="#e8d8a8" bg="#232c36" />
      <Sign text="ЧАСОВНЯ СТОРОЖЕЙ" sub="вечерний звон в 20:00" pos={[730.8, 2.9, -18]} rot={Math.PI / 2} w={3.8} color="#e5dac0" bg="#332c26" />
      <Sign text="МАСТЕРСКАЯ ЁЛКИ" sub="ремонт · пайка · запчасти" pos={[769.2, 2.8, -18]} rot={-Math.PI / 2} w={3.8} color="#f0d378" bg="#26332c" />
      <Sign text="ПОДЛИННИКИ ПРОШЛОГО" sub="лавка Аристарха Пыля" pos={[728, 2.6, -36.2]} w={4.2} color="#ebd8a0" bg="#3d2d20" />
      <Sign text="ПОЧТА ИЗДЕЛИЯ" sub="письма долины · Нюра" pos={[772, 2.6, -36.2]} w={3.6} color="#e5eef6" bg="#233b54" />

      {/* Уличные фонарные столбы Изделия (загораются тёплым светом при запуске «Солнца-2») */}
      {IZDELIE.lamps.map(([lx, lz], i) => (
        <group key={i} position={[lx, 0, lz]}>
          <mesh position-y={2.15} material={rust} castShadow><cylinderGeometry args={[0.06, 0.09, 4.3, 8]} /></mesh>
          <mesh position={[0.28, 4.2, 0]} material={rust}><boxGeometry args={[0.6, 0.08, 0.08]} /></mesh>
          <mesh position={[0.52, 4.08, 0]} material={rust}><coneGeometry args={[0.24, 0.16, 10]} /></mesh>
          <mesh position={[0.52, 3.96, 0]}>
            <sphereGeometry args={[0.11, 10, 8]} />
            <meshStandardMaterial color={isSun ? '#fff2c2' : '#4a4740'} emissive={isSun ? '#ffd980' : '#000000'} emissiveIntensity={isSun ? 3.0 : 0} />
          </mesh>
          {isSun && <pointLight position={[0.52, 3.8, 0]} color="#ffd988" intensity={14} distance={22} decay={2} />}
        </group>
      ))}
    </group>
  );
}
