// Город-казино «Завтра» на Восточном плато (M6.5 П18–П23):
// 1) ZavtraHorizon3D() — 3D-ансамбль города «Завтра» на восточном плато/горизонте и у врат (866, 20):
//    Шпиль Прогресса со светящимся шаром (часы 09:47) и неоновым кольцом, Арка-ладони «Завтра»,
//    ракета «Космоса» на ферме, вращающееся Колесо Обозрения, павильоны с куполами, Проспект Республик,
//    левитирующий робот Гид-7 и уличные столы/автомат «Спутник» у станции «Выставка».
// Окно города — в ZavtraPanel.tsx.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ZAVTRA } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { pbr } from './pbr';
import { Sign } from './Surface';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

function makeClockTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#141a24';
  g.beginPath(); g.arc(256, 256, 248, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#f5c451'; g.lineWidth = 14;
  g.beginPath(); g.arc(256, 256, 232, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#38e8ff'; g.lineWidth = 4;
  g.beginPath(); g.arc(256, 256, 210, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.strokeStyle = i % 3 === 0 ? '#ffd870' : '#7dd3fc';
    g.lineWidth = i % 3 === 0 ? 10 : 5;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 165, 256 + Math.sin(a) * 165);
    g.lineTo(256 + Math.cos(a) * 204, 256 + Math.sin(a) * 204);
    g.stroke();
  }
  // Стрелки остановлены навсегда на 09:47
  const hAngle = ((9 + 47 / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  const mAngle = (47 / 60) * Math.PI * 2 - Math.PI / 2;
  g.strokeStyle = '#fff3c4'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(hAngle) * 115, 256 + Math.sin(hAngle) * 115); g.stroke();
  g.strokeStyle = '#38e8ff'; g.lineWidth = 9;
  g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(mAngle) * 172, 256 + Math.sin(mAngle) * 172); g.stroke();
  g.fillStyle = '#f5c451'; g.beginPath(); g.arc(256, 256, 16, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffd97a'; g.font = '700 44px monospace'; g.textAlign = 'center';
  g.fillText('09:47', 256, 378);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCounterTexture(visitors: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#12151c'; g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#e8b83a'; g.lineWidth = 10; g.strokeRect(8, 8, 1008, 240);
  g.fillStyle = '#4be3ff'; g.font = '700 38px Oswald, sans-serif'; g.textAlign = 'center';
  g.fillText('ВСЕСОЮЗНАЯ ВЫСТАВКА «ЗАВТРА-2077» · НАС УЖЕ:', 512, 62);
  const digits = String(Math.max(0, Math.floor(visitors))).padStart(7, '0');
  for (let i = 0; i < digits.length; i++) {
    const x = 142 + i * 108;
    g.fillStyle = '#1e2430'; g.fillRect(x, 88, 92, 128);
    g.strokeStyle = '#d4a028'; g.lineWidth = 3; g.strokeRect(x, 88, 92, 128);
    g.fillStyle = '#ffe58f'; g.font = '700 84px monospace';
    g.fillText(digits[i], x + 46, 180);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ——— 1. 3D-АНСАМБЛЬ ГОРОДА «ЗАВТРА» НА ВОСТОЧНОМ ГОРИЗОНТЕ И У ВРАТ (866, 20) ———

export function ZavtraHorizon3D() {
  const wheelRef = useRef<THREE.Group>(null!);
  const guideRef = useRef<THREE.Group>(null!);
  const ringRef = useRef<THREE.Mesh>(null!);
  const beamsRef = useRef<THREE.Group>(null!);
  const rouletteDiscRef = useRef<THREE.Mesh>(null!);
  const verRef = useRef(-1);

  const [visitors, setVisitors] = useState<number>(Number(net.legends.flags.visitors_count ?? ZAVTRA.startVisitors));
  const [blackout, setBlackout] = useState<boolean>(net.legends.flags.opening_outcome === 'blackout');

  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { proj: true, color: '#c8bfa8' }), []);
  const steel = useMemo(() => pbr('metal_plate', 2, { proj: true, color: '#9aa7b8', metal: 0.72, rough: 0.35 }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, color: '#9e4a38', metal: 0.55 }), []);
  const darkMetal = useMemo(() => std({ color: '#1d2430', metalness: 0.75, roughness: 0.42 }), []);
  const goldMat = useMemo(() => std({ color: '#e8b83a', metalness: 0.78, roughness: 0.25, emissive: '#6e4a08', emissiveIntensity: 0.35 }), []);
  const glassDome = useMemo(() => std({ color: '#38bdf8', transparent: true, opacity: 0.34, roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide }), []);
  const clockTex = useMemo(() => makeClockTexture(), []);
  const counterTex = useMemo(() => makeCounterTexture(visitors), [visitors]);

  const wheelCabins = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);
  const prospektLamps = useMemo(() => [1456, 1472, 1488, 1504, 1520], []);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime;
    if (net.legendsVersion !== verRef.current) {
      verRef.current = net.legendsVersion;
      const v = Number(net.legends.flags.visitors_count ?? ZAVTRA.startVisitors);
      if (v !== visitors) setVisitors(v);
      const b = net.legends.flags.opening_outcome === 'blackout';
      if (b !== blackout) setBlackout(b);
    }
    if (wheelRef.current && !blackout) wheelRef.current.rotation.z += delta * 0.14;
    if (ringRef.current && !blackout) ringRef.current.rotation.z = t * 0.45;
    if (beamsRef.current && !blackout) beamsRef.current.rotation.y = t * 0.22;
    if (rouletteDiscRef.current && !blackout) rouletteDiscRef.current.rotation.y += delta * 1.4;
    if (guideRef.current) {
      guideRef.current.position.y = 1.65 + Math.sin(t * 2.6) * 0.16;
      guideRef.current.rotation.y = Math.sin(t * 0.8) * 0.55 - Math.PI / 2;
    }
  });

  const glow = blackout ? 0.05 : 1;
  const [gx, gz] = ZAVTRA.gate;
  const [sx, sz] = ZAVTRA.spire;
  const [rx, rz] = ZAVTRA.cosmosRocket;
  const [wx, wz] = ZAVTRA.ferrisWheel;
  const [ax, az] = ZAVTRA.auroraTheater;
  const [hx, hz] = ZAVTRA.automaticsHall;
  const [ix, iz] = ZAVTRA.izobilieDome;
  const [bx, bz] = ZAVTRA.guideBooth;
  const [px, pz] = ZAVTRA.plazaCasino;

  return (
    <group name="zavtra-eastern-plateau">
      {/* === 1. АРКА «ЗАВТРА» (ДВЕ БЕТОННЫЕ ЛАДОНИ С СОЛНЦЕМ) И ВРАТА НА (866, 20) === */}
      <group position={[gx, 0, gz]} rotation-y={Math.PI / 2}>
        {/* Постамент и стена периметра по бокам врат */}
        {[-16, 16].map((x, i) => (
          <mesh key={i} position={[x, 3.2, 0]} material={concrete} castShadow receiveShadow>
            <boxGeometry args={[18, 6.4, 1.4]} />
          </mesh>
        ))}
        {/* Левая и правая бетонные «ладони», изогнутые к солнцу */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 5.8, 0, 0]}>
            <mesh position={[0, 4.4, 0]} rotation-z={side * 0.12} material={concrete} castShadow receiveShadow>
              <boxGeometry args={[1.6, 9.2, 2.0]} />
            </mesh>
            <mesh position={[-side * 1.6, 10.6, 0]} rotation-z={side * 0.48} material={concrete} castShadow>
              <boxGeometry args={[1.4, 5.2, 1.8]} />
            </mesh>
            {/* Золотые декоративные рёбра-пальцы */}
            <mesh position={[-side * 2.2, 12.6, 0]} rotation-z={side * 0.72} material={goldMat}>
              <boxGeometry args={[0.45, 3.2, 1.9]} />
            </mesh>
          </group>
        ))}
        {/* Сияющий диск Солнца в ладонях Арки */}
        <group position={[0, 12.2, 0]}>
          <mesh>
            <cylinderGeometry args={[2.25, 2.25, 0.55, 28]} />
            <meshStandardMaterial color="#ffe48f" emissive="#ffb703" emissiveIntensity={2.4 * glow} roughness={0.2} metalness={0.5} />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[2.7, 0.14, 10, 32]} />
            <meshStandardMaterial color="#38e8ff" emissive="#00d4ff" emissiveIntensity={2.6 * glow} />
          </mesh>
          {!blackout && <pointLight color="#ffd166" intensity={42} distance={38} decay={1.7} />}
        </group>
        {/* Перемычка, девиз и табло-счётчик 981 406 */}
        <mesh position={[0, 8.6, 0]} material={darkMetal} castShadow>
          <boxGeometry args={[12.8, 1.0, 1.3]} />
        </mesh>
        <Sign text="ЗАВТРА НАСТУПИЛО!" sub="ДОБРО ПОЖАЛОВАТЬ НА ВЫСТАВКУ · БИЛЕТ 100 КРЫШЕК" pos={[0, 8.5, -0.78]} rot={Math.PI} w={11.4} color="#ffe38a" bg="#141a26" />
        <mesh position={[0, 6.6, -0.75]} rotation-y={Math.PI}>
          <planeGeometry args={[7.4, 1.85]} />
          <meshStandardMaterial map={counterTex} emissive="#ffcb47" emissiveMap={counterTex} emissiveIntensity={0.65 * glow} roughness={0.3} />
        </mesh>
        {/* Кассы-будки и 3 турникета */}
        {[-4.0, 4.0].map((x, i) => (
          <group key={i} position={[x, 0, -1.6]}>
            <mesh position-y={1.45} material={steel} castShadow><cylinderGeometry args={[1.05, 1.15, 2.9, 14]} /></mesh>
            <mesh position-y={3.05} material={goldMat}><cylinderGeometry args={[1.25, 1.25, 0.28, 14]} /></mesh>
          </group>
        ))}
        {[-1.5, 0, 1.5].map((x, i) => (
          <mesh key={i} position={[x, 0.75, 0]} material={goldMat} castShadow>
            <boxGeometry args={[0.25, 1.5, 1.2]} />
          </mesh>
        ))}
      </group>

      {/* === 2. РОБОТ ГИД-7 У СПРАВОЧНОГО БЮРО (863.5, 17.5) === */}
      <group position={[bx, 0, bz]}>
        {/* Зарядная площадка с бирюзовым свечением */}
        <mesh position-y={0.08} material={darkMetal} receiveShadow><cylinderGeometry args={[1.1, 1.25, 0.16, 18]} /></mesh>
        <mesh position-y={0.18} rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.72, 0.96, 24]} />
          <meshBasicMaterial color="#38f2ff" transparent opacity={0.75 * glow} side={THREE.DoubleSide} />
        </mesh>
        {/* Левитирующий латунно-бирюзовый шар Гида-7 */}
        <group ref={guideRef} position={[0, 1.65, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.56, 22, 18]} />
            <meshStandardMaterial color="#d8a738" metalness={0.72} roughness={0.28} />
          </mesh>
          {/* Бирюзовый экваториальный пояс */}
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.57, 0.065, 10, 28]} />
            <meshStandardMaterial color="#14b8a6" emissive="#2dd4bf" emissiveIntensity={1.6 * glow} metalness={0.4} roughness={0.25} />
          </mesh>
          {/* Мигающий глаз-лампа */}
          <mesh position={[0, 0.12, 0.52]}>
            <sphereGeometry args={[0.14, 14, 12]} />
            <meshStandardMaterial color="#fff7cc" emissive="#ffcf40" emissiveIntensity={2.8 * glow} />
          </mesh>
          {/* Репродуктор-рот */}
          <mesh position={[0, -0.18, 0.48]} rotation-x={Math.PI / 2} material={darkMetal}>
            <cylinderGeometry args={[0.16, 0.12, 0.12, 12]} />
          </mesh>
          {/* Указка-антенна экскурсовода */}
          <mesh position={[0.35, 0.48, 0.12]} rotation-z={-0.42} material={goldMat}>
            <cylinderGeometry args={[0.02, 0.035, 0.9, 8]} />
          </mesh>
          <mesh position={[0.55, 0.9, 0.12]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <meshStandardMaterial color="#38f2ff" emissive="#38f2ff" emissiveIntensity={2.4 * glow} />
          </mesh>
          {/* Кольцо воздушной подушки снизу */}
          <mesh position={[0, -0.68, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.38, 0.04, 8, 20]} />
            <meshBasicMaterial color="#38f2ff" transparent opacity={0.85 * glow} />
          </mesh>
          {!blackout && <pointLight color="#38f2ff" intensity={6} distance={9} decay={2} />}
        </group>
        <Sign text="ГИД-7 · ЭКСКУРСИЯ" sub="23 точки Выставки · Спроси меня!" pos={[0, 3.1, 0]} rot={-Math.PI / 2} w={2.8} color="#7cf7ff" bg="#0f232c" />
      </group>

      {/* === 3. УЛИЧНЫЕ СТОЛЫ И ИГРОВОЙ АВТОМАТ «СПУТНИК» У СТАНЦИИ (862.5, 22.5) === */}
      <group position={[px, 0, pz]}>
        {/* Автомат «Спутник» */}
        <group position={[0, 0, -1.2]} rotation-y={-Math.PI / 2}>
          <mesh position-y={1.05} material={std({ color: '#1b314f', metalness: 0.6, roughness: 0.35 })} castShadow>
            <boxGeometry args={[0.92, 2.1, 0.72]} />
          </mesh>
          <mesh position={[0, 1.38, 0.37]}>
            <planeGeometry args={[0.72, 0.38]} />
            <meshStandardMaterial color="#fff4c4" emissive="#f59e0b" emissiveIntensity={1.6 * glow} />
          </mesh>
          {/* Рычаг «однорукого бандита» */}
          <mesh position={[0.54, 1.25, 0]} rotation-z={-0.35} material={goldMat}>
            <cylinderGeometry args={[0.03, 0.03, 0.65, 8]} />
          </mesh>
          <mesh position={[0.66, 1.56, 0]}>
            <sphereGeometry args={[0.09, 10, 8]} />
            <meshStandardMaterial color="#ef4444" emissive="#dc2626" emissiveIntensity={1.2 * glow} />
          </mesh>
        </group>
        {/* Выставочный стол рулетки под тентом */}
        <group position={[0.4, 0, 1.4]}>
          <mesh position-y={0.5} material={darkMetal} castShadow><cylinderGeometry args={[0.55, 0.72, 1.0, 14]} /></mesh>
          <mesh position-y={1.04} material={std({ color: '#134e35', roughness: 0.85 })} castShadow receiveShadow>
            <cylinderGeometry args={[1.32, 1.35, 0.14, 24]} />
          </mesh>
          <mesh position-y={1.12} rotation-x={Math.PI / 2} material={goldMat}>
            <torusGeometry args={[1.32, 0.06, 8, 28]} />
          </mesh>
          <mesh ref={rouletteDiscRef} position-y={1.16} material={goldMat}>
            <cylinderGeometry args={[0.52, 0.56, 0.1, 20]} />
          </mesh>
          {!blackout && <pointLight position={[0, 2.2, 0]} color="#ffcb5c" intensity={10} distance={12} decay={2} />}
        </group>
      </group>

      {/* === 4. ПЛАТО И СВЕТЯЩИЙСЯ ПРОСПЕКТ РЕСПУБЛИК === */}
      <group>
        {/* Поверхность Восточного плато под ансамблем */}
        <mesh position={[1518, -0.25, 346]} material={std({ color: '#2b2a29', roughness: 0.92 })} receiveShadow>
          <boxGeometry args={[145, 0.5, 150]} />
        </mesh>
        {/* Светящаяся ось Проспекта Республик */}
        <mesh position={[1488, 0.04, 346]}>
          <boxGeometry args={[86, 0.08, 12]} />
          <meshStandardMaterial color="#1b2638" emissive="#0ea5e9" emissiveIntensity={0.28 * glow} roughness={0.6} />
        </mesh>
        {/* Неоновые фонари вдоль Проспекта */}
        {prospektLamps.map((lx, i) => (
          <group key={i} position={[lx, 0, 16]}>
            {[-7.2, 7.2].map((oz, j) => (
              <group key={j} position={[0, 0, oz]}>
                <mesh position-y={3.8} material={steel}><cylinderGeometry args={[0.12, 0.18, 7.6, 8]} /></mesh>
                <mesh position-y={7.7}>
                  <sphereGeometry args={[0.42, 10, 8]} />
                  <meshStandardMaterial color="#fff2b8" emissive={j === 0 ? '#f5b82e' : '#38e8ff'} emissiveIntensity={2.5 * glow} />
                </mesh>
              </group>
            ))}
          </group>
        ))}
        {/* Фонтан «Дружба Республик» на проспекте */}
        <group position={[1492, 0, 346]}>
          <mesh position-y={0.6} material={concrete}><cylinderGeometry args={[5.4, 6.0, 1.2, 24]} /></mesh>
          <mesh position-y={1.25}>
            <cylinderGeometry args={[4.8, 4.8, 0.15, 24]} />
            <meshStandardMaterial color="#38bdf8" emissive="#0ea5e9" emissiveIntensity={1.2 * glow} transparent opacity={0.82} />
          </mesh>
          <mesh position-y={3.8}>
            <coneGeometry args={[1.6, 5.2, 14, 1, true]} />
            <meshBasicMaterial color="#7dd3fc" transparent opacity={0.32 * glow} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>

      {/* === 5. ШПИЛЬ ПРОГРЕССА — ГЛАВНЫЙ ОРИЕНТИР ВСЕЙ ДОЛИНЫ (945, 16) === */}
      <group position={[sx, 0, sz]}>
        {/* Ступенчатый стилобат и вестибюль */}
        <mesh position-y={4} material={concrete} castShadow><cylinderGeometry args={[15, 18, 8, 16]} /></mesh>
        <mesh position-y={14} material={darkMetal} castShadow><cylinderGeometry args={[10.5, 13.5, 14, 16]} /></mesh>
        {/* Игла башни (высотой 160 м в игровом масштабе) */}
        <mesh position-y={74} material={steel} castShadow>
          <cylinderGeometry args={[3.4, 8.8, 112, 16]} />
        </mesh>
        {/* Светящиеся вертикальные ребра неона по стволу Шпиля */}
        {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 5.6, 74, Math.sin(a) * 5.6]}>
            <boxGeometry args={[0.55, 108, 0.55]} />
            <meshStandardMaterial color="#38f2ff" emissive="#00e1ff" emissiveIntensity={2.2 * glow} />
          </mesh>
        ))}
        {/* Панорамный ресторан «Орбита» (40-й этаж) */}
        <mesh position-y={104} material={darkMetal}><cylinderGeometry args={[10.5, 7.2, 5.5, 20]} /></mesh>
        <mesh position-y={104.5}>
          <cylinderGeometry args={[10.7, 10.7, 2.2, 24, 1, true]} />
          <meshStandardMaterial color="#ffe49e" emissive="#f59e0b" emissiveIntensity={1.9 * glow} side={THREE.DoubleSide} />
        </mesh>
        {/* 60-й этаж — Светящийся Шар Директора с часами 09:47 и неоновым кольцом */}
        <group position={[0, 138, 0]}>
          <mesh>
            <sphereGeometry args={[10.5, 28, 22]} />
            <meshStandardMaterial color="#ffdf8a" emissive="#f59e0b" emissiveIntensity={1.6 * glow} metalness={0.35} roughness={0.22} />
          </mesh>
          {/* Циферблаты часов (застыли на 09:47), обращённые на запад (в долину) и юг */}
          <mesh position={[-10.65, 0, 0]} rotation-y={-Math.PI / 2}>
            <circleGeometry args={[7.4, 28]} />
            <meshStandardMaterial map={clockTex} emissive="#ffe599" emissiveMap={clockTex} emissiveIntensity={1.0 * glow} />
          </mesh>
          <mesh position={[0, 0, 10.65]}>
            <circleGeometry args={[7.4, 28]} />
            <meshStandardMaterial map={clockTex} emissive="#ffe599" emissiveMap={clockTex} emissiveIntensity={1.0 * glow} />
          </mesh>
          {/* Вращающееся бирюзово-золотое неоновое кольцо Шпиля */}
          <mesh ref={ringRef} rotation-x={Math.PI / 2.35}>
            <torusGeometry args={[15.2, 0.65, 12, 48]} />
            <meshStandardMaterial color="#38f2ff" emissive="#00e5ff" emissiveIntensity={2.8 * glow} />
          </mesh>
          {/* Верхняя игла-антенна с маяком */}
          <mesh position-y={21} material={goldMat}><cylinderGeometry args={[0.25, 1.3, 24, 10]} /></mesh>
          <mesh position-y={33.5}>
            <sphereGeometry args={[1.35, 12, 10]} />
            <meshStandardMaterial color="#fff8d6" emissive="#ff4d4d" emissiveIntensity={3.5 * glow} />
          </mesh>
          {/* Объёмные прожекторы Шпиля в небо (видны из Ржавого Брода!) */}
          {!blackout && (
            <group ref={beamsRef}>
              <mesh position={[0, 42, 0]}>
                <cylinderGeometry args={[1.8, 7.5, 95, 16, 1, true]} />
                <meshBasicMaterial color="#ffe29a" transparent opacity={0.14} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
              <mesh position={[12, 34, 0]} rotation-z={-0.32}>
                <cylinderGeometry args={[0.8, 3.6, 82, 12, 1, true]} />
                <meshBasicMaterial color="#38e8ff" transparent opacity={0.12} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
              <pointLight color="#ffd370" intensity={120} distance={180} decay={1.5} />
            </group>
          )}
        </group>
      </group>

      {/* === 6. КАЗИНО «КОСМОС» — 70-МЕТРОВАЯ РАКЕТА НА ФЕРМЕ ПОД КУПОЛОМ (922, -6) === */}
      <group position={[rx, 0, rz]}>
        {/* Стеклянный купол зала «Космос» */}
        <mesh position-y={0.5} material={glassDome}>
          <sphereGeometry args={[18, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48]} />
        </mesh>
        <mesh position-y={1.2} rotation-x={Math.PI / 2}>
          <torusGeometry args={[18.1, 0.45, 8, 36]} />
          <meshStandardMaterial color="#38bdf8" emissive="#0284c7" emissiveIntensity={2.4 * glow} />
        </mesh>
        {/* Красная стартовая ферма */}
        {[-4.2, 4.2].map((ox, i) => (
          <mesh key={i} position={[ox, 22, -4.2]} material={rust}>
            <boxGeometry args={[0.7, 44, 0.7]} />
          </mesh>
        ))}
        {[12, 24, 36].map((h, i) => (
          <mesh key={i} position={[0, h, -4.2]} material={rust}><boxGeometry args={[9.2, 0.6, 0.8]} /></mesh>
        ))}
        {/* Сама 70-метровая серебристая ракета (топливный бак — цель Z11!) */}
        <mesh position-y={26} material={std({ color: '#e2e8f0', metalness: 0.78, roughness: 0.22 })} castShadow>
          <cylinderGeometry args={[2.2, 3.6, 46, 20]} />
        </mesh>
        <mesh position-y={56} material={std({ color: '#f8fafc', metalness: 0.7, roughness: 0.2 })}>
          <coneGeometry args={[2.2, 14, 20]} />
        </mesh>
        {/* Стабилизаторы ракеты */}
        {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, i) => (
          <mesh key={i} position={[Math.cos(a) * 4.0, 9.5, Math.sin(a) * 4.0]} rotation-y={-a} material={rust}>
            <boxGeometry args={[3.4, 9.5, 0.55]} />
          </mesh>
        ))}
        {/* VIP-иллюминаторы кабины Скарлетт на вершине */}
        <mesh position-y={46}>
          <cylinderGeometry args={[2.38, 2.38, 2.2, 20, 1, true]} />
          <meshStandardMaterial color="#38f2ff" emissive="#0ea5e9" emissiveIntensity={2.6 * glow} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* === 7. ВРАЩАЮЩЕЕСЯ «КОЛЕСО ОБОЗРЕНИЯ» БАРГУЗИНЫХ (936, 48) === */}
      <group position={[wx, 0, wz]} rotation-y={-0.35}>
        {/* Опоры А-образной рамы */}
        {[-1, 1].map((side) => (
          <group key={side} position={[0, 0, side * 3.8]}>
            <mesh position={[-7.5, 18, 0]} rotation-z={-0.34} material={darkMetal}><boxGeometry args={[1.1, 39, 1.1]} /></mesh>
            <mesh position={[7.5, 18, 0]} rotation-z={0.34} material={darkMetal}><boxGeometry args={[1.1, 39, 1.1]} /></mesh>
          </group>
        ))}
        {/* Вращающийся обод с 18 светящимися кабинками-столами */}
        <group ref={wheelRef} position={[0, 35, 0]}>
          <mesh>
            <torusGeometry args={[26, 0.75, 10, 48]} />
            <meshStandardMaterial color="#f97316" emissive="#fb923c" emissiveIntensity={1.8 * glow} metalness={0.5} />
          </mesh>
          <mesh>
            <torusGeometry args={[17, 0.4, 8, 36]} />
            <meshStandardMaterial color="#ffd166" emissive="#f59e0b" emissiveIntensity={1.4 * glow} />
          </mesh>
          {wheelCabins.map((a, i) => (
            <group key={i}>
              {/* Спица */}
              <mesh rotation-z={a} material={steel}>
                <boxGeometry args={[52, 0.28, 0.28]} />
              </mesh>
              {/* Светящаяся кабинка */}
              <mesh position={[Math.cos(a) * 26, Math.sin(a) * 26, 0]}>
                <boxGeometry args={[2.5, 2.8, 3.2]} />
                <meshStandardMaterial color="#fde68a" emissive={i % 2 === 0 ? '#f59e0b' : '#ef4444'} emissiveIntensity={1.5 * glow} />
              </mesh>
            </group>
          ))}
        </group>
      </group>

      {/* === 8. ПАВИЛЬОНЫ С КУПОЛАМИ: «АВРОРА», «АВТОМАТИКА», «ИЗОБИЛИЕ» === */}
      {/* Театр-казино «Аврора» */}
      <group position={[ax, 0, az]}>
        <mesh position-y={7.5} material={concrete} castShadow><boxGeometry args={[22, 15, 18]} /></mesh>
        <mesh position-y={15} material={std({ color: '#7f1d1d', metalness: 0.4, roughness: 0.45 })}>
          <sphereGeometry args={[10.2, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
        </mesh>
        <mesh position={[-11.2, 11.5, 0]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[14, 2.4]} />
          <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={2.0 * glow} />
        </mesh>
      </group>

      {/* Павильон «Автоматика» (Железный ринг) */}
      <group position={[hx, 0, hz]}>
        <mesh position-y={6} rotation-z={Math.PI / 2} material={std({ color: '#334155', metalness: 0.6, roughness: 0.4 })}>
          <cylinderGeometry args={[9.5, 9.5, 24, 16, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh position-y={15.6}>
          <boxGeometry args={[22, 0.6, 0.6]} />
          <meshStandardMaterial color="#4ade80" emissive="#22c55e" emissiveIntensity={2.2 * glow} />
        </mesh>
      </group>

      {/* Павильон «Изобилие» (золотой купол-колос) */}
      <group position={[ix, 0, iz]}>
        <mesh position-y={6} material={concrete}><cylinderGeometry args={[13.5, 14.5, 12, 20]} /></mesh>
        <mesh position-y={12} material={goldMat}>
          <sphereGeometry args={[13.6, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52]} />
        </mesh>
      </group>
    </group>
  );
}
