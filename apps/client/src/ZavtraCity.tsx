// Город-казино «Завтра» на Восточном плато (M6.5 П18–П23):
// 1) ZavtraHorizon3D() — 3D-ансамбль города «Завтра» на восточном плато/горизонте и у врат (866, 20):
//    Шпиль Прогресса со светящимся шаром (часы 09:47) и неоновым кольцом, Арка-ладони «Завтра»,
//    ракета «Космоса» на ферме, вращающееся Колесо Обозрения, павильоны с куполами, Проспект Республик,
//    левитирующий робот Гид-7 и уличные столы/автомат «Спутник» у станции «Выставка».
// 2) ZavtraHud() — неоново-золотой CRT-интерфейс 4 казино (Рулетка, Очко 21 со счётом карт и дуэтом,
//    Автомат «Спутник», Секач с повадками, Кости, Электроипподром), касса жетонов, 8 Правил,
//    путеводитель Гида-7 (23 точки), доска ограбления «Космоса» (Z11), шкалы бунта (Z09) и терминал Шпиля (Z12–Z14).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  CASINOS, CASINO_IDS, CHIP_RATES, RACERS, SEKACH_NPCS, SLOT_STAKES, SLOT_SYMBOLS,
  type CasinoId, type DiceBetKind, type DuetSignal21, type RaceBetKind, type RouletteBetKind,
} from '../../../packages/shared/src/legends/casino.ts';
import {
  ARKASHA_RUMORS, COSMOS_HEIST_BOARD, GUIDE7_TOUR_STOPS, GUIDE7_UPGRADES, SPIRE_FLOORS, ZAVTRA,
  ZAVTRA_ENDINGS, ZAVTRA_NPCS, ZAVTRA_QUESTS, ZAVTRA_RULES,
  type HeistStageId, type MsgZavtraView, type SpireFloorId, type ZavtraEndingId,
} from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { pbr } from './pbr';
import { Sign } from './Surface';
import { sfx } from './sfx';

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

  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#c8bfa8' }), []);
  const steel = useMemo(() => pbr('metal_plate', 2, { color: '#9aa7b8', metal: 0.72, rough: 0.35 }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { color: '#9e4a38', metal: 0.55 }), []);
  const darkMetal = useMemo(() => std({ color: '#1d2430', metalness: 0.75, roughness: 0.42 }), []);
  const goldMat = useMemo(() => std({ color: '#e8b83a', metalness: 0.78, roughness: 0.25, emissive: '#6e4a08', emissiveIntensity: 0.35 }), []);
  const glassDome = useMemo(() => std({ color: '#38bdf8', transparent: true, opacity: 0.34, roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide }), []);
  const clockTex = useMemo(() => makeClockTexture(), []);
  const counterTex = useMemo(() => makeCounterTexture(visitors), [visitors]);

  const wheelCabins = useMemo(() => Array.from({ length: 18 }, (_, i) => (i / 18) * Math.PI * 2), []);
  const prospektLamps = useMemo(() => [1066, 1082, 1098, 1114, 1130], []);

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
        <mesh position={[1128, -0.25, 146]} material={std({ color: '#2b2a29', roughness: 0.92 })} receiveShadow>
          <boxGeometry args={[145, 0.5, 150]} />
        </mesh>
        {/* Светящаяся ось Проспекта Республик */}
        <mesh position={[1098, 0.04, 146]}>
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
        <group position={[1102, 0, 146]}>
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

// ——— 2. НЕОНОВО-ЗОЛОТОЙ CRT-ИНТЕРФЕЙС ГОРОДА «ЗАВТРА» И 4 КАЗИНО ———

const ZAVTRA_CRT_CSS = `
.zav-wrap{position:fixed;inset:0;z-index:62;display:flex;align-items:center;justify-content:center;background:rgba(6,10,16,.78);backdrop-filter:blur(3px);font-family:Iosevka,ui-monospace,monospace;color:#f8ebd0}
.zav-box{width:min(1080px,96vw);max-height:92vh;display:flex;flex-direction:column;background:linear-gradient(180deg,#111824 0%,#0b1018 100%);border:2px solid #e8b83a;box-shadow:0 0 36px rgba(232,184,58,.28),inset 0 0 28px rgba(56,232,255,.08);border-radius:6px;overflow:hidden}
.zav-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:linear-gradient(90deg,#1c2536,#141d2b);border-bottom:1px solid #d4a028}
.zav-title{font-family:Oswald,sans-serif;letter-spacing:1.4px;font-size:20px;color:#ffe28a;text-shadow:0 0 12px rgba(245,184,46,.5)}
.zav-sub{font-size:12px;color:#6ce6ff}
.zav-stats{display:flex;gap:12px;align-items:center;font-size:12px;flex-wrap:wrap}
.zav-pill{padding:3px 9px;border:1px solid rgba(232,184,58,.55);background:rgba(232,184,58,.1);border-radius:3px;color:#ffe28a}
.zav-pill.cyan{border-color:rgba(56,232,255,.55);background:rgba(56,232,255,.1);color:#7ef2ff}
.zav-pill.red{border-color:rgba(239,68,68,.7);background:rgba(239,68,68,.18);color:#fca5a5}
.zav-tabs{display:flex;gap:4px;padding:8px 12px 0;background:#0e141f;border-bottom:1px solid rgba(232,184,58,.35);flex-wrap:wrap}
.zav-tab{padding:7px 12px;border:1px solid rgba(232,184,58,.3);border-bottom:none;background:#131b29;color:#cbbd9e;cursor:pointer;font:600 12px Iosevka,monospace;border-radius:4px 4px 0 0}
.zav-tab.on{background:#1f2a3e;color:#ffe28a;border-color:#e8b83a;box-shadow:0 -2px 12px rgba(232,184,58,.2)}
.zav-body{padding:14px 16px;overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:12px}
.zav-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px}
.zav-card{background:rgba(18,26,40,.92);border:1px solid rgba(232,184,58,.32);border-radius:4px;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
.zav-card.active{border-color:#38e8ff;box-shadow:0 0 14px rgba(56,232,255,.18)}
.zav-h{font-family:Oswald,sans-serif;font-size:15px;color:#ffd978;letter-spacing:.7px;text-transform:uppercase;display:flex;justify-content:space-between;align-items:center}
.zav-btn{padding:6px 10px;border:1px solid #d4a028;background:rgba(232,184,58,.14);color:#ffe8a6;cursor:pointer;font:600 12px Iosevka,monospace;border-radius:3px}
.zav-btn:hover:not(:disabled){background:rgba(232,184,58,.3)}
.zav-btn:disabled{opacity:.42;cursor:not-allowed}
.zav-btn.cyan{border-color:#38e8ff;background:rgba(56,232,255,.14);color:#9df5ff}
.zav-btn.red{border-color:#ef4444;background:rgba(239,68,68,.18);color:#fecaca}
.zav-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.zav-bar{height:10px;background:#1a2232;border:1px solid rgba(232,184,58,.35);border-radius:2px;overflow:hidden}
.zav-bar>i{display:block;height:100%;background:linear-gradient(90deg,#e8b83a,#38e8ff)}
.zav-bar.danger>i{background:linear-gradient(90deg,#f59e0b,#ef4444)}
.zav-cards{display:flex;gap:6px;flex-wrap:wrap}
.zav-playcard{min-width:44px;padding:8px 6px;text-align:center;border:1px solid #e8b83a;background:#192232;border-radius:4px;font-weight:700;font-size:16px}
.zav-playcard.red{color:#fb7185}
.zav-reels{display:flex;gap:10px;justify-content:center;padding:10px;background:#0a0f18;border:1px solid #38e8ff;border-radius:4px}
.zav-reel{width:76px;height:68px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#162032;border:1px solid #e8b83a;border-radius:4px;font-size:24px}
.zav-note{padding:8px 10px;background:rgba(56,232,255,.08);border-left:3px solid #38e8ff;font-size:12px;color:#cdefff}
.zav-note.warn{background:rgba(239,68,68,.12);border-left-color:#ef4444;color:#fecaca}
.zav-track{display:flex;flex-direction:column;gap:5px}
.zav-lane{display:grid;grid-template-columns:110px 1fr 56px;gap:8px;align-items:center;font-size:12px}
.zav-foot{padding:8px 14px;background:#0e141f;border-top:1px solid rgba(232,184,58,.3);display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#9eb0c8}
`;

export interface ZavtraHudProps {
  view?: MsgZavtraView | null;
  open?: boolean;
  onClose?: () => void;
  onSend?: (msg: Record<string, unknown>) => void;
}

type HudTab = 'casino' | 'cashier' | 'guide7' | 'heist' | 'slum' | 'spire';
type CasinoSub = 'roulette' | 'blackjack' | 'slots' | 'sekach' | 'dice' | 'race' | 'seeds';

function fallbackView(): MsgZavtraView {
  const f = net.legends.flags;
  const quests = {} as MsgZavtraView['quests'];
  for (const q of ZAVTRA_QUESTS) {
    const v = f[q.flag];
    quests[q.id] = { done: v !== undefined && v !== false && v !== 0, value: v ?? null };
  }
  return {
    entered: !!f.zavtra_entered,
    entryMethod: typeof f.zavtra_entry_route === 'string' ? f.zavtra_entry_route : null,
    visitorsCount: Number(f.visitors_count ?? ZAVTRA.startVisitors),
    targetVisitors: ZAVTRA.targetVisitors,
    worldDay: net.clock.day,
    worldTime: net.worldTimeNow(),
    scheduleSlot: 'Выставка «Завтра-2077» · пробный режим',
    activeEvent: null,
    blackoutLeftSec: 0,
    directorLine: 'Товарищи посетители! Будущее открыто с девяти до двадцати трёх.',
    spireFloor: 'vestibule',
    wantedLevel: (Number(f.zavtra_wanted ?? 0) as 0 | 1 | 2 | 3),
    finesDue: 0,
    litterCount: 0,
    debtBargu: Number(f.debt_bargu ?? 0),
    debtDays: 0,
    chips: net.inv.items.zavtra_chip ?? 0,
    caps: net.inv.items.caps ?? 0,
    slotJackpot: 1250,
    slotHackedSpins: 0,
    casinoRecords: {
      cosmos: { dailyWon: 0, dailyLimit: 5000, suspicion: 0, limitHits: 0, bannedUntilDay: 0, lifetimeBan: false, loyaltyDiscount: false },
      aurora: { dailyWon: 0, dailyLimit: 3000, suspicion: 0, limitHits: 0, bannedUntilDay: 0, lifetimeBan: false, loyaltyDiscount: false },
      wheel: { dailyWon: 0, dailyLimit: 4000, suspicion: 0, limitHits: 0, bannedUntilDay: 0, lifetimeBan: false, loyaltyDiscount: false },
      automatics: { dailyWon: 0, dailyLimit: 3500, suspicion: 0, limitHits: 0, bannedUntilDay: 0, lifetimeBan: false, loyaltyDiscount: false },
    },
    lastRoulette: null, lastSlots: null, lastDice: null, lastSportloto: null,
    blackjack: null, sekach: null,
    race: {
      running: false, progress: 0,
      odds: RACERS.slice(0, 6).map(r => ({ id: r.id, name: r.name, lane: r.lane, color: r.color, winOdds: r.id === 'buran' ? 30 : 3.2, placeOdds: 1.5, osyaPitch: r.osyaPitch })),
      positions: {}, sabotage: {}, myBets: [], lastSummary: ['Ожидается забег Электроипподрома.'],
    },
    guide7: { recruited: !!f.guide7_companion, tourActive: false, currentStop: 1, completedStops: [], groupScore: 50, upgrades: [], guide3Rescued: !!f.guide3_rescued },
    crowd: { anger: 38, hunger: 52, fear: 25, hope: 30, outcome: typeof f.slum_uprising === 'string' ? f.slum_uprising : null },
    heist: { selected: {}, preparedCount: 0, stealthChance: 15, estimatedLoot: 8000, outcome: typeof f.cosmos_robbed === 'string' ? f.cosmos_robbed : null },
    ringRobot: { chassis: 'metelka', weapon: 'saw', core: 'std', card: 'balanced', power: 45, built: !!f.ring_robot_built, wonCup: f.ring_robot_built === true },
    conZ07: { scene: 0, suspicion: 0, outcome: typeof f.con_attache === 'string' ? f.con_attache : null },
    z13: { apt58Open: !!f.z13_apt58_open, fragments: [], tapeRestored: !!f.luchinsky_tape, core947Found: !!f.core_947_found, memoryShocked: false },
    z14: {
      ready: !!f.z14_ready, sun1Fixed: !!f.sun1_fixed, sun1MeltdownDay: null, sun1Melted: !!f.sun1_meltdown,
      councilChoice: null, ribbonReadyBy: [],
      outcome: typeof f.opening_outcome === 'string' ? (f.opening_outcome as ZavtraEndingId) : null,
      availableEndings: (Object.keys(ZAVTRA_ENDINGS) as ZavtraEndingId[]).map(id => ({ id, unlocked: id === 'director' || id === 'families', reason: ZAVTRA_ENDINGS[id].requirements })),
    },
    quests,
    seedLog: [],
    rumors: [],
  };
}

export function ZavtraHud({ view: propView, open: propOpen, onClose, onSend }: ZavtraHudProps = {}) {
  const [liveView, setLiveView] = useState<MsgZavtraView | null>(null);
  const [tab, setTab] = useState<HudTab>('casino');
  const [casino, setCasino] = useState<CasinoId>('cosmos');
  const [game, setGame] = useState<CasinoSub>('roulette');
  const [betAmt, setBetAmt] = useState(25);
  const [rouletteKind, setRouletteKind] = useState<RouletteBetKind>('red');
  const [rouletteNum, setRouletteNum] = useState(7);
  const [rouletteCheat, setRouletteCheat] = useState('');
  const [slotStake, setSlotStake] = useState<number>(5);
  const [diceKind, setDiceKind] = useState<DiceBetKind>('over7');
  const [sekachNpc, setSekachNpc] = useState('scarlett');
  const [raceTarget, setRaceTarget] = useState('buran');
  const [raceBetKind, setRaceBetKind] = useState<RaceBetKind>('win');
  const [exchangeAmt, setExchangeAmt] = useState(25);
  const [, tick] = useState(0);

  // Подписка на серверные снимки 'zavtra', если комната подключена
  useEffect(() => {
    const room = net.room as unknown as { onMessage?: (t: string, cb: (m: MsgZavtraView) => void) => () => void } | undefined;
    const unsub = room?.onMessage?.('zavtra', (m) => setLiveView(m));
    const timer = setInterval(() => tick(n => n + 1), 400);
    return () => { unsub?.(); clearInterval(timer); };
  }, []);

  const panelOpen = propOpen ?? ((net.panel as unknown as { kind?: string } | null)?.kind === 'zavtra');
  const close = () => {
    if (onClose) onClose();
    else { net.panel = null; net.questVersion++; }
  };

  useEffect(() => {
    if (!panelOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen]);

  if (!panelOpen) return null;

  const v = propView ?? liveView ?? fallbackView();
  const send = (msg: Record<string, unknown>) => {
    sfx('ui');
    if (onSend) onSend(msg);
    else net.legendsCmd({ do: 'zavtra', ...msg });
  };

  const rec = v.casinoRecords[casino];
  const casinoDef = CASINOS[casino];
  const activeStop = GUIDE7_TOUR_STOPS[Math.max(0, Math.min(GUIDE7_TOUR_STOPS.length - 1, (v.guide7.currentStop || 1) - 1))];

  return (
    <div className="zav-wrap">
      <style>{ZAVTRA_CRT_CSS}</style>
      <div className="zav-box">
        {/* Заголовок CRT-терминала Выставки */}
        <div className="zav-head">
          <div>
            <div className="zav-title">ГОРОД-КАЗИНО «ЗАВТРА-2077» · ВОСТОЧНОЕ ПЛАТО</div>
            <div className="zav-sub">{v.scheduleSlot} · {v.directorLine}</div>
          </div>
          <div className="zav-stats">
            <span className="zav-pill">ЖЕТОНЫ: <b>{v.chips}</b></span>
            <span className="zav-pill">КРЫШКИ: <b>{v.caps}</b></span>
            <span className="zav-pill cyan">ТАБЛО: <b>{v.visitorsCount.toLocaleString('ru-RU')}</b> / 1 000 000</span>
            {v.wantedLevel > 0 && <span className="zav-pill red">РОЗЫСК: {v.wantedLevel}/3</span>}
            {v.debtBargu > 0 && <span className="zav-pill red">ДОЛГ: {v.debtBargu}</span>}
            <button className="zav-btn" onClick={close}>[✕ ESC]</button>
          </div>
        </div>

        {/* Главные вкладки */}
        <div className="zav-tabs">
          {([
            ['casino', '4 КАЗИНО И ИГРЫ'],
            ['cashier', 'КАССА · 8 ПРАВИЛ · Z01/Z03'],
            ['guide7', `ГИД-7 (${v.guide7.completedStops.length}/23)`],
            ['heist', `ДОСКА «КОСМОСА» (${v.heist.preparedCount}/6)`],
            ['slum', 'СТО ПЕРВЫЙ (Z09) И ДЕЛА'],
            ['spire', 'ШПИЛЬ И ОТКРЫТИЕ (Z12–Z14)'],
          ] as [HudTab, string][]).map(([id, label]) => (
            <button key={id} className={`zav-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        <div className="zav-body">
          {v.activeEvent && (
            <div className="zav-note"><b>СОБЫТИЕ ГОРОДА · {v.activeEvent.title}:</b> {v.activeEvent.text}</div>
          )}
          {v.z14.sun1MeltdownDay !== null && !v.z14.sun1Fixed && !v.z14.sun1Melted && (
            <div className="zav-note warn"><b>ТРЕВОГА «СОЛНЦА-1»:</b> Реактор перегреется на {v.z14.sun1MeltdownDay}-й день! Почините пульт на 45-м этаже Шпиля!</div>
          )}

          {/* === ВКЛАДКА 1: 4 КАЗИНО И ВСЕ АЗАРТНЫЕ ИГРЫ === */}
          {tab === 'casino' && (
            <>
              <div className="zav-grid">
                {CASINO_IDS.map((cid) => {
                  const d = CASINOS[cid];
                  const r = v.casinoRecords[cid];
                  return (
                    <div key={cid} className={`zav-card${casino === cid ? ' active' : ''}`} onClick={() => setCasino(cid)} style={{ cursor: 'pointer' }}>
                      <div className="zav-h">
                        <span style={{ color: d.themeColor }}>{d.name}</span>
                        <span style={{ fontSize: 11 }}>{d.family}</span>
                      </div>
                      <div style={{ fontSize: 11, color: '#b4c2d4' }}>{d.subtitle}</div>
                      <div style={{ fontSize: 11 }}>
                        Выиграно: <b>{r?.dailyWon ?? 0}</b>/{d.dailyLimit} · Подозрение: <b>{r?.suspicion ?? 0}%</b>
                        {r?.lifetimeBan && <b style={{ color: '#f87171' }}> · БАН НАВСЕГДА</b>}
                      </div>
                      <div className={`zav-bar${(r?.suspicion ?? 0) > 60 ? ' danger' : ''}`}>
                        <i style={{ width: `${r?.suspicion ?? 0}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="zav-row">
                {([
                  ['roulette', 'РУЛЕТКА'],
                  ['blackjack', 'ОЧКО (21) · ДУЭТ'],
                  ['slots', `АВТОМАТ «СПУТНИК» (ДЖЕКПОТ ${v.slotJackpot})`],
                  ['sekach', '«СЕКАЧ» С ПОВАДКАМИ'],
                  ['dice', 'КОСТИ «ЗАРИКИ»'],
                  ['race', 'ЭЛЕКТРОИППОДРОМ'],
                  ['seeds', `ЖУРНАЛ СИДОВ (${v.seedLog.length})`],
                ] as [CasinoSub, string][]).map(([gid, label]) => (
                  <button key={gid} className={`zav-btn${game === gid ? ' cyan' : ''}`} onClick={() => setGame(gid)}>{label}</button>
                ))}
                <button className="zav-btn" onClick={() => send({ act: 'distract', casino })}>[ДУЭТ: ОТВЛЕЧЬ КРУПЬЕ]</button>
              </div>

              {/* РУЛЕТКА */}
              {game === 'roulette' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>РУЛЕТКА · {casinoDef.name} (перевес 2,7% · лимит {casinoDef.minBet}–{casinoDef.maxBet})</span>
                    <span>Подозрение: {rec?.suspicion ?? 0}%</span>
                  </div>
                  <div className="zav-row">
                    <span>Ставка:</span>
                    {[10, 25, 50, 100, 250].map(a => (
                      <button key={a} className={`zav-btn${betAmt === a ? ' cyan' : ''}`} onClick={() => setBetAmt(a)}>{a}</button>
                    ))}
                    <span>Сектор:</span>
                    {([['red', 'КРАСНОЕ (1:1)'], ['black', 'ЧЁРНОЕ (1:1)'], ['even', 'ЧЁТ'], ['odd', 'НЕЧЕТ'], ['dozen', '1-я ДЮЖИНА (2:1)'], ['straight', `ЧИСЛО ${rouletteNum} (35:1)`], ['zero', 'ВСЁ НА ЗЕРО! (35:1)']] as [RouletteBetKind, string][]).map(([k, l]) => (
                      <button key={k} className={`zav-btn${rouletteKind === k ? ' cyan' : ''}`} onClick={() => setRouletteKind(k)}>{l}</button>
                    ))}
                    {rouletteKind === 'straight' && (
                      <input type="number" min={0} max={36} value={rouletteNum} onChange={e => setRouletteNum(Number(e.target.value))} style={{ width: 56, background: '#0e1522', color: '#ffe28a', border: '1px solid #d4a028', padding: 4 }} />
                    )}
                  </div>
                  <div className="zav-row">
                    <span>Жульничество:</span>
                    {[['', 'Честно'], ['magnet', 'Перехват магнита (Наука 50)'], ['postbet', 'Пост-ставка (Проворство 40)'], ['orbita', 'Шар-«Орбита»']].map(([c, l]) => (
                      <button key={c} className={`zav-btn${rouletteCheat === c ? ' red' : ''}`} onClick={() => setRouletteCheat(c)}>{l}</button>
                    ))}
                    <button className="zav-btn cyan" onClick={() => send({ act: 'roulette_play', casino, kind: rouletteKind, amount: betAmt, target: rouletteKind === 'dozen' ? 1 : rouletteNum, cheat: rouletteCheat })}>
                      [КРУТИТЬ КОЛЕСО]
                    </button>
                    {casinoDef.creditAllowed && (
                      <button className="zav-btn red" onClick={() => send({ act: 'roulette_play', casino, kind: rouletteKind, amount: betAmt, target: rouletteNum, credit: true })}>
                        [В КРЕДИТ БАРГУЗИНЫХ]
                      </button>
                    )}
                  </div>
                  {v.lastRoulette && (
                    <div className="zav-note">
                      <b>ВЫПАЛО {v.lastRoulette.number} ({v.lastRoulette.color.toUpperCase()})</b> · Выплата: {v.lastRoulette.payout} ({v.lastRoulette.net >= 0 ? `+${v.lastRoulette.net}` : v.lastRoulette.net}) · Сид #{v.lastRoulette.seed} · {v.lastRoulette.note}
                    </div>
                  )}
                </div>
              )}

              {/* ОЧКО (21) С ПОДСЧЁТОМ КАРТ И ЗНАКАМИ НАПАРНИКУ */}
              {game === 'blackjack' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>ОЧКО (21) · 4 КОЛОДЫ В БАШМАКЕ</span>
                    <span>
                      {v.blackjack?.trueCount !== null && v.blackjack?.trueCount !== undefined
                        ? `СЧЁТ Hi-Lo: ${v.blackjack.runningCount} (Правдивый: ${v.blackjack.trueCount > 0 ? `+${v.blackjack.trueCount}` : v.blackjack.trueCount}) · Осталось карт: ${v.blackjack.cardsLeft}`
                        : 'Перк «Счетовод» (ИНТ ≥ 7) или знак напарника откроет счёт карт'}
                    </span>
                  </div>
                  <div className="zav-row">
                    {[10, 25, 50, 100, 200].map(a => (
                      <button key={a} className={`zav-btn${betAmt === a ? ' cyan' : ''}`} onClick={() => setBetAmt(a)}>{a}</button>
                    ))}
                    <button className="zav-btn cyan" onClick={() => send({ act: 'bj_deal', casino, amount: betAmt })}>[НОВАЯ РАЗДАЧА]</button>
                    <span style={{ fontSize: 11, color: '#7ef2ff' }}>Знак напарнику (дуэт):</span>
                    {([['hot', 'Горячая (+)'], ['cold', 'Пустая (−)'], ['hold', 'Стой'], ['stand_down', 'Охрана!']] as [DuetSignal21, string][]).map(([s, l]) => (
                      <button key={s} className="zav-btn" onClick={() => send({ act: 'bj_signal', signal: s })}>{l}</button>
                    ))}
                  </div>
                  {v.blackjack && (
                    <>
                      {v.blackjack.partnerSignal && (
                        <div className="zav-note"><b>ЗНАК ОТ {v.blackjack.partnerSignal.from}:</b> {v.blackjack.partnerSignal.signal.toUpperCase()}</div>
                      )}
                      <div>Крупье «Фортуна»:</div>
                      <div className="zav-cards">
                        {v.blackjack.dealer.map((c, i) => (
                          <div key={i} className={`zav-playcard${c.suit === '♥' || c.suit === '♦' ? ' red' : ''}`}>{c.rank}{c.suit}</div>
                        ))}
                        {v.blackjack.dealerHidden && <div className="zav-playcard">??</div>}
                      </div>
                      {v.blackjack.hands.map((hand, hi) => (
                        <div key={hi}>
                          <div>Ваша рука {v.blackjack!.hands.length > 1 ? `#${hi + 1}` : ''}:</div>
                          <div className="zav-cards">
                            {hand.map((c, ci) => (
                              <div key={ci} className={`zav-playcard${c.suit === '♥' || c.suit === '♦' ? ' red' : ''}`}>{c.rank}{c.suit}</div>
                            ))}
                          </div>
                        </div>
                      ))}
                      {v.blackjack.phase === 'playing' && (
                        <div className="zav-row">
                          <button className="zav-btn cyan" onClick={() => send({ act: 'bj_act', move: 'hit' })}>[ВЗЯТЬ]</button>
                          <button className="zav-btn" onClick={() => send({ act: 'bj_act', move: 'stand' })}>[ХВАТИТ]</button>
                          <button className="zav-btn" onClick={() => send({ act: 'bj_act', move: 'double' })}>[УДВОИТЬ]</button>
                          <button className="zav-btn" onClick={() => send({ act: 'bj_act', move: 'split' })}>[РАЗДЕЛИТЬ ПАРУ]</button>
                        </div>
                      )}
                      <div className="zav-note">{v.blackjack.resultText} {v.blackjack.phase === 'done' ? `· Выплата: ${v.blackjack.payout}` : ''}</div>
                    </>
                  )}
                </div>
              )}

              {/* ОДНОРУКИЙ БАНДИТ «СПУТНИК» */}
              {game === 'slots' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>АВТОМАТ «СПУТНИК» · ОБЩИЙ ДЖЕКПОТ: {v.slotJackpot} ЖЕТОНОВ</span>
                    <span>{v.slotHackedSpins > 0 ? `ПОДКОВА АКТИВНА (${v.slotHackedSpins} сп.)` : 'Перевес ~8%'}</span>
                  </div>
                  <div className="zav-reels">
                    {(v.lastSlots?.reels ?? ['rocket', 'spire', 'seven']).map((sym, i) => {
                      const d = SLOT_SYMBOLS.find(s => s.id === sym);
                      return (
                        <div key={i} className="zav-reel">
                          <span>{d?.icon ?? '?'}</span>
                          <span style={{ fontSize: 10, color: '#9eb0c8' }}>{d?.name ?? sym}</span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="zav-row">
                    <span>Ставка:</span>
                    {SLOT_STAKES.map(s => (
                      <button key={s} className={`zav-btn${slotStake === s ? ' cyan' : ''}`} onClick={() => setSlotStake(s)}>{s} ж.</button>
                    ))}
                    <button className="zav-btn cyan" onClick={() => send({ act: 'slots_spin', casino, stake: slotStake })}>[ДЁРНУТЬ РЫЧАГ]</button>
                    <button className="zav-btn" onClick={() => send({ act: 'slots_hack' })}>[ПОСТАВИТЬ «ПОДКОВУ» · Наука 60]</button>
                    <button className="zav-btn red" onClick={() => send({ act: 'slots_kick' })}>[ПНУТЬ · СИЛ 6]</button>
                  </div>
                  {v.lastSlots && <div className="zav-note">{v.lastSlots.shout} · Сид #{v.lastSlots.seed}</div>}
                </div>
              )}

              {/* «СЕКАЧ» С ПОВАДКАМИ (МЕХАНИКА 24) */}
              {game === 'sekach' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>«СЕКАЧ» С ПОВАДКАМИ (ТУРНИР Z04 И «АВРОРА»)</span>
                    <span>Банк: {v.sekach?.pot ?? 0}</span>
                  </div>
                  <div className="zav-row">
                    <span>Соперник:</span>
                    {Object.values(SEKACH_NPCS).map(n => (
                      <button key={n.id} className={`zav-btn${sekachNpc === n.id ? ' cyan' : ''}`} onClick={() => setSekachNpc(n.id)}>{n.name}</button>
                    ))}
                    <button className="zav-btn cyan" onClick={() => send({ act: 'sekach_start', npcId: sekachNpc, ante: betAmt })}>[СЕСТЬ ЗА СТОЛ ({betAmt} ж.)]</button>
                    <button className="zav-btn" onClick={() => send({ act: 'sekach_spot', gesture: 'почесал нос' })}>[ДУЭТ: ПОДАТЬ ЗНАК ИЗ-ЗА СПИНЫ]</button>
                  </div>
                  {v.sekach && (
                    <>
                      <div className="zav-note"><b>ПОВАДКА СОПЕРНИКА:</b> {v.sekach.npcTellHint}</div>
                      {v.sekach.spotterSign && (
                        <div className="zav-note"><b>ЗНАК НАПАРНИКА ({v.sekach.spotterSign.from}):</b> «{v.sekach.spotterSign.gesture}» → рука соперника: {v.sekach.spotterSign.revealedStrength}</div>
                      )}
                      <div>Ваши 3 карты (круг {v.sekach.round}/3):</div>
                      <div className="zav-cards">
                        {v.sekach.playerHand.map((c, i) => (
                          <button key={i} className={`zav-playcard${c.suit === '♥' || c.suit === '♦' ? ' red' : ''}`}
                            disabled={v.sekach!.phase !== 'swap'}
                            onClick={() => send({ act: 'sekach_act', kind: 'swap', cardIndex: i })}
                            title={v.sekach!.phase === 'swap' ? 'Нажмите, чтобы сменить эту карту' : ''}>
                            {c.rank}{c.suit}
                          </button>
                        ))}
                      </div>
                      {v.sekach.phase === 'bet' && (
                        <div className="zav-row">
                          <button className="zav-btn cyan" onClick={() => send({ act: 'sekach_act', kind: 'call' })}>[ПОДДЕРЖАТЬ]</button>
                          <button className="zav-btn" onClick={() => send({ act: 'sekach_act', kind: 'raise', amount: betAmt })}>[ПОВЫСИТЬ +{betAmt}]</button>
                          <button className="zav-btn red" onClick={() => send({ act: 'sekach_act', kind: 'fold' })}>[ПАС]</button>
                        </div>
                      )}
                      {v.sekach.phase === 'swap' && (
                        <div className="zav-row">
                          <span style={{ fontSize: 12 }}>Нажмите на карту выше для обмена или:</span>
                          <button className="zav-btn cyan" onClick={() => send({ act: 'sekach_act', kind: 'swap', cardIndex: null })}>[ОСТАВИТЬ ВСЕ КАРТЫ]</button>
                        </div>
                      )}
                      <div style={{ fontSize: 11, color: '#a8bbd4' }}>{v.sekach.log.join(' · ')}</div>
                    </>
                  )}
                </div>
              )}

              {/* КОСТИ «ЗАРИКИ» */}
              {game === 'dice' && (
                <div className="zav-card">
                  <div className="zav-h"><span>КОСТИ «ЗАРИКИ» (2d6 ПРОТИВ ЗАВЕДЕНИЯ)</span></div>
                  <div className="zav-row">
                    {([['over7', 'БОЛЬШЕ 7 (1:1)'], ['under7', 'МЕНЬШЕ 7 (1:1)'], ['exact7', 'РОВНО 7 (4:1)'], ['double', 'ДУБЛЬ (5:1)']] as [DiceBetKind, string][]).map(([k, l]) => (
                      <button key={k} className={`zav-btn${diceKind === k ? ' cyan' : ''}`} onClick={() => setDiceKind(k)}>{l}</button>
                    ))}
                    <button className="zav-btn cyan" onClick={() => send({ act: 'dice_play', casino, kind: diceKind, amount: betAmt })}>[БРОСИТЬ ({betAmt} ж.)]</button>
                    <button className="zav-btn red" onClick={() => send({ act: 'dice_play', casino, kind: diceKind, amount: betAmt, loadedDice: true })}>[ГРУЖЁНЫЕ КОСТИ]</button>
                  </div>
                  {v.lastDice && <div className="zav-note"><b>[{v.lastDice.d1}] + [{v.lastDice.d2}] = {v.lastDice.sum}</b> · Выплата: {v.lastDice.payout} · Сид #{v.lastDice.seed} · {v.lastDice.note}</div>}
                </div>
              )}

              {/* ЭЛЕКТРОИППОДРОМ (МЕХАНИКА 25, Z05) */}
              {game === 'race' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>ЭЛЕКТРОИППОДРОМ · ПАРК ЧУДЕС (маржа 10%, саботаж Z05)</span>
                    <span>{v.race.running ? `ЗАБЕГ ИДЁТ (${Math.round(v.race.progress * 100)}%)` : 'СТАВКИ ОТКРЫТЫ'}</span>
                  </div>
                  <div className="zav-track">
                    {v.race.odds.map(r => (
                      <div key={r.id} className="zav-lane">
                        <span style={{ color: r.color, fontWeight: 700 }}>{r.lane}. {r.name} ({r.winOdds}:1)</span>
                        <div className="zav-bar"><i style={{ width: `${v.race.positions[r.id] ?? 4}%`, background: r.color }} /></div>
                        <span style={{ fontSize: 11 }}>{r.inspectedWear !== undefined ? `изн.${r.inspectedWear}%` : '???'}</span>
                      </div>
                    ))}
                  </div>
                  <div className="zav-row">
                    <span>Рысак:</span>
                    {v.race.odds.map(r => (
                      <button key={r.id} className={`zav-btn${raceTarget === r.id ? ' cyan' : ''}`} onClick={() => setRaceTarget(r.id)}>{r.name}</button>
                    ))}
                  </div>
                  <div className="zav-row">
                    {([['win', 'Победа'], ['place', 'В тройке (1–3)'], ['buran_upset', 'На «Бурана» 30:1!']] as [RaceBetKind, string][]).map(([k, l]) => (
                      <button key={k} className={`zav-btn${raceBetKind === k ? ' cyan' : ''}`} onClick={() => setRaceBetKind(k)}>{l}</button>
                    ))}
                    <button className="zav-btn cyan" disabled={v.race.running} onClick={() => send({ act: 'race_bet', kind: raceBetKind, targetId: raceTarget, amount: betAmt })}>[СТАВКА {betAmt} ж.]</button>
                    <button className="zav-btn" onClick={() => send({ act: 'race_inspect', racerId: raceTarget })}>[ОСМОТР · Ремонт 30]</button>
                    <button className="zav-btn red" onClick={() => send({ act: 'race_sabotage', mode: 'bearing', racerId: raceTarget })}>[ПОДШИПНИК · Ремонт 40]</button>
                    <button className="zav-btn red" onClick={() => send({ act: 'race_sabotage', mode: 'lube', racerId: raceTarget })}>[«СМАЗКА» ЛАДЫГИ]</button>
                    <button className="zav-btn cyan" disabled={v.race.running} onClick={() => send({ act: 'race_start' })}>[ДАТЬ СТАРТ ЗАБЕГУ!]</button>
                  </div>
                  <div className="zav-row">
                    <span style={{ fontSize: 11 }}>Итог Z05:</span>
                    <button className="zav-btn" onClick={() => send({ act: 'z05_resolve', path: 'ally' })}>[Помочь Осе]</button>
                    <button className="zav-btn" onClick={() => send({ act: 'z05_resolve', path: 'betray_nina' })}>[Сдать Нине]</button>
                    <button className="zav-btn" onClick={() => send({ act: 'z05_resolve', path: 'own_racer' })}>[Свой рысак]</button>
                  </div>
                  <div className="zav-note">{v.race.lastSummary.slice(-2).join(' · ')}</div>
                </div>
              )}

              {/* ЖУРНАЛ СИДОВ И СПОРТЛОТО-2077 */}
              {game === 'seeds' && (
                <div className="zav-card">
                  <div className="zav-h">
                    <span>ЖУРНАЛ СИДОВ (ПРОВЕРКА ЧЕСТНОСТИ ГСЧ) И «СПОРТЛОТО-2077»</span>
                    <button className="zav-btn cyan" onClick={() => send({ act: 'sportloto_play', numbers: [7, 14, 23, 31, 42, 47] })}>[КУПИТЬ БИЛЕТ СПОРТЛОТО · 2 ж.]</button>
                  </div>
                  {v.lastSportloto && <div className="zav-note">Спортлото: шары [{v.lastSportloto.drawn.join(', ')}] · совпадений: {v.lastSportloto.matches} · выигрыш: {v.lastSportloto.payout} ж.</div>}
                  <div style={{ fontSize: 11, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {v.seedLog.length === 0 && <span>Сыграйте любую партию — её детерминированный сид запишется сюда.</span>}
                    {v.seedLog.map(e => (
                      <div key={e.id}>#{e.id} · [{e.casino}] {e.summary} · ставка {e.bet} → {e.payout} · <code>seed={e.seed}</code></div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* === ВКЛАДКА 2: КАССА ЖЕТОНОВ, Z01, Z03, 8 ПРАВИЛ И АРКАША === */}
          {tab === 'cashier' && (
            <div className="zav-grid">
              <div className="zav-card">
                <div className="zav-h"><span>СБЕРКАССА ВЫСТАВКИ (1 ж. = {CHIP_RATES.sberkassaBuy} крышки)</span></div>
                <div className="zav-row">
                  {[10, 25, 100, 250].map(n => (
                    <button key={n} className={`zav-btn${exchangeAmt === n ? ' cyan' : ''}`} onClick={() => setExchangeAmt(n)}>{n} ж.</button>
                  ))}
                </div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'exchange', dir: 'buy', place: 'sberkassa', amount: exchangeAmt })}>[КУПИТЬ {exchangeAmt} ЖЕТОНОВ ({exchangeAmt * 4} кр.)]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'exchange', dir: 'sell', place: 'sberkassa', amount: exchangeAmt })}>[ОБМЕНЯТЬ В КРЫШКИ]</button>
                </div>
                <div className="zav-h" style={{ marginTop: 6 }}><span>Z01 · ВХОД ЧЕРЕЗ АРКУ ({v.entered ? `ВОШЛИ: ${v.entryMethod}` : 'НЕ ВЫПОЛНЕНО'})</span></div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z01_enter', route: 'ticket' })}>[А. Билет 100 кр.]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z01_enter', route: 'press' })}>[Б. Пропуск прессы]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z01_enter', route: 'parts' })}>[В. Ствол по частям]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z01_enter', route: 'wall' })}>[Г. Через стену]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z01_enter', route: 'invite' })}>[Д. Приглашение]</button>
                </div>
              </div>

              <div className="zav-card">
                <div className="zav-h"><span>Z03 · ДОЛГ БАРГУЗИНЫМ ({v.debtBargu} ж., +10%/день)</span></div>
                <div className="zav-row">
                  <button className="zav-btn red" onClick={() => send({ act: 'z03_debt_start' })}>[Проснуться в кабинке Колеса (2000 ж.)]</button>
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z03_resolve', path: 'expose' })}>[В. Разоблачить магнит (+1000 ж.)]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z03_resolve', path: 'burn_ledger' })}>[Г. Сжечь Книгу должников]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z03_resolve', path: 'forge_proof' })}>[Д. Поддельная подпись]</button>
                </div>
                <div className="zav-h" style={{ marginTop: 6 }}><span>АРКАША · СЛУХИ У ФОНТАНА (5 ж.)</span></div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'rumor_buy' })}>[КУПИТЬ СЛУХ ({v.rumors.length}/{ARKASHA_RUMORS.length})]</button>
                  {v.finesDue > 0 && <button className="zav-btn red" onClick={() => send({ act: 'fine_pay' })}>[ОПЛАТИТЬ ШТРАФ {v.finesDue} ж.]</button>}
                </div>
              </div>

              <div className="zav-card" style={{ gridColumn: '1 / -1' }}>
                <div className="zav-h"><span>8 ПРАВИЛ ПОСЕЩЕНИЯ ВЫСТАВКИ «ЗАВТРА-2077» (Старшина ПС-4)</span></div>
                <div className="zav-grid">
                  {ZAVTRA_RULES.map(r => (
                    <div key={r.id} style={{ fontSize: 11, borderLeft: '2px solid #d4a028', paddingLeft: 8 }}>
                      <b>№{r.num}. {r.title}</b>
                      <div style={{ color: '#9eb0c8' }}>{r.penalty} · Обход: {r.bypass}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* === ВКЛАДКА 3: ПУТЕВОДИТЕЛЬ ГИДА-7 (23 ТОЧКИ, Z02) === */}
          {tab === 'guide7' && (
            <div className="zav-card">
              <div className="zav-h">
                <span>ГИД-7 · ЭКСКУРСИЯ «ВЫСТАВКА ЗА ОДИН ДЕНЬ» (ТОЧКА {v.guide7.currentStop || 1}/23)</span>
                <span>Оценка группы: {v.guide7.groupScore}/100 · {v.guide7.recruited ? '★ В БАНДЕ' : 'Не завербован'}</span>
              </div>
              <div className="zav-bar"><i style={{ width: `${Math.round((v.guide7.completedStops.length / 23) * 100)}%` }} /></div>
              <div className="zav-note">
                <b>Точка #{activeStop.num} · {activeStop.title}</b>
                <div><i>Запись 2077:</i> «{activeStop.quote2077}»</div>
                <div><i>Сейчас:</i> {activeStop.reality}</div>
              </div>
              {activeStop.scene && (
                <div className="zav-row">
                  <span style={{ fontSize: 12, color: '#ffe28a' }}>{activeStop.scene.prompt}</span>
                  {activeStop.scene.choices.map(c => (
                    <button key={c.id} className="zav-btn cyan" onClick={() => send({ act: 'guide_choice', stop: activeStop.num, choiceId: c.id })}>[{c.label}]</button>
                  ))}
                </div>
              )}
              <div className="zav-row">
                <button className="zav-btn cyan" onClick={() => send({ act: 'guide_next' })}>[СЛЕДУЮЩАЯ ТОЧКА МАРШРУТА →]</button>
                <button className="zav-btn" onClick={() => send({ act: 'guide_question' })}>[ЗАДАТЬ ВОПРОС ГИДУ-7 (+6)]</button>
                {v.guide7.recruited && <button className="zav-btn" onClick={() => send({ act: 'guide_distract' })}>[ОТВЛЕЧЬ ПОСТОВЫХ («У МЕНЯ ЭКСКУРСИЯ!»)]</button>}
              </div>
              <div className="zav-h" style={{ marginTop: 6 }}><span>РЕМОНТ И АПГРЕЙДЫ ГИДА-7 У ЛАДЫГИ</span></div>
              <div className="zav-row">
                {GUIDE7_UPGRADES.map(u => {
                  const done = v.guide7.upgrades.includes(u.id);
                  return (
                    <button key={u.id} className={`zav-btn${done ? ' cyan' : ''}`} disabled={done} onClick={() => send({ act: 'guide_upgrade', id: u.id })}>
                      [{done ? '✓ ' : ''}{u.name} · {u.costChips} ж.]
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* === ВКЛАДКА 4: ДОСКА ОГРАБЛЕНИЯ «КОСМОСА» (Z11) === */}
          {tab === 'heist' && (
            <div className="zav-card">
              <div className="zav-h">
                <span>ДОСКА ПЛАНИРОВАНИЯ · ОГРАБЛЕНИЕ ТОПЛИВНОГО БАКА «КОСМОСА» (Z11)</span>
                <span>Этапов: {v.heist.preparedCount}/6 · Скрытность: {v.heist.stealthChance}% · Вынос: ~{v.heist.estimatedLoot} ж.</span>
              </div>
              {v.heist.outcome && <div className="zav-note"><b>ОГРАБЛЕНИЕ ЗАВЕРШЕНО ({v.heist.outcome.toUpperCase()})!</b> Отчёт о «Солнце-1» («Пусть горит») и шар «Орбита» у вас!</div>}
              <div className="zav-grid">
                {(Object.keys(COSMOS_HEIST_BOARD) as HeistStageId[]).map(st => {
                  const def = COSMOS_HEIST_BOARD[st];
                  const sel = v.heist.selected[st];
                  return (
                    <div key={st} className="zav-card">
                      <div className="zav-h"><span>{def.title}</span></div>
                      {def.options.map(o => (
                        <button key={o.id} className={`zav-btn${sel === o.id ? ' cyan' : ''}`}
                          onClick={() => send({ act: 'z11_board', stage: st, optionId: o.id })}
                          style={{ textAlign: 'left' }}>
                          {sel === o.id ? '★ ' : ''}{o.label} {o.costChips > 0 ? `(${o.costChips} ж.)` : ''}
                        </button>
                      ))}
                    </div>
                  );
                })}
              </div>
              <div className="zav-row">
                <button className="zav-btn red" disabled={!!v.heist.outcome || v.heist.preparedCount < 3} onClick={() => send({ act: 'z11_launch' })}>
                  [НАЧАТЬ ОГРАБЛЕНИЕ ТОПЛИВНОГО БАКА «КОСМОСА»!]
                </button>
              </div>
            </div>
          )}

          {/* === ВКЛАДКА 5: СТО ПЕРВЫЙ (Z09) И ОСТАЛЬНЫЕ ДЕЛА ГОРОДА (Z06–Z10) === */}
          {tab === 'slum' && (
            <div className="zav-grid">
              <div className="zav-card">
                <div className="zav-h"><span>Z09 · НАСТРОЕНИЕ ТОЛПЫ СТО ПЕРВОГО ({v.crowd.outcome ?? 'НАРАСТАЕТ'})</span></div>
                {([['Злость (бунт > 80)', v.crowd.anger, true], ['Голод', v.crowd.hunger, true], ['Страх', v.crowd.fear, false], ['Надежда', v.crowd.hope, false]] as [string, number, boolean][]).map(([l, val, dng]) => (
                  <div key={l} style={{ fontSize: 12 }}>
                    <div>{l}: <b>{val}%</b></div>
                    <div className={`zav-bar${dng && val > 70 ? ' danger' : ''}`}><i style={{ width: `${val}%` }} /></div>
                  </div>
                ))}
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z09_action', kind: 'feed' })}>[Раздать хлеб · 80 ж.]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z09_action', kind: 'speech' })}>[Речь у костра]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z09_action', kind: 'calm' })}>[Успокоить толпу]</button>
                </div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z09_resolve', path: 'leader_ada' })}>[Лидер: Ада (Устав)]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z09_resolve', path: 'stormed' })}>[Штурм Арки (Гвоздь)]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z09_resolve', path: 'fed' })}>[Накормить]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z09_resolve', path: 'crushed' })}>[Сдержать]</button>
                </div>
              </div>

              <div className="zav-card">
                <div className="zav-h"><span>Z06 · ЖЕЛЕЗНЫЙ РИНГ (мощь робота: {v.ringRobot.power})</span></div>
                <div className="zav-row">
                  <button className="zav-btn" onClick={() => send({ act: 'z06_build', chassis: 'guard', weapon: 'salute', core: 'guide3', card: 'acrobat' })}>[Собрать топ-робота «Акробат»]</button>
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z06_fight', throwForGvozd: false })}>[Бой против «Молота»]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z06_fight', throwForGvozd: true })}>[Поддаться ради ставки Гвоздя]</button>
                </div>

                <div className="zav-h" style={{ marginTop: 6 }}><span>Z07 · АФЕРА «КАРНАВАЛЬНАЯ НОЧЬ» (сцена {v.conZ07.scene}/4, подозр. {v.conZ07.suspicion}%)</span></div>
                <div className="zav-row">
                  <button className="zav-btn" onClick={() => send({ act: 'z07_scene' })}>[Сыграть сцену]</button>
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z07_resolve', path: 'outplay' })}>[Переиграть Эраста]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z07_resolve', path: 'foiled' })}>[Спасти Прядко (Союз)]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z07_resolve', path: 'done' })}>[Довести аферу]</button>
                </div>

                <div className="zav-h" style={{ marginTop: 6 }}><span>Z08 · ОРУЖЕЙНАЯ ПАЛАТА И Z10 · ПОДЗЕМНЫЙ ЦЕХ</span></div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z08_resolve', side: 'nobody' })}>[Z08: «Пахарь-1»]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z08_resolve', side: 'union' })}>[Z08: Союзу]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z08_resolve', side: 'order' })}>[Z08: Ордену]</button>
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z10_resolve', path: 'charter' })}>[Z10: Правило 12 (Старшина!)]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z10_resolve', path: 'revolt' })}>[Z10: Бунт в Цехе]</button>
                </div>
              </div>
            </div>
          )}

          {/* === ВКЛАДКА 6: ШПИЛЬ, КВАРТИРА 58 (Z13) И ТОРЖЕСТВЕННОЕ ОТКРЫТИЕ (Z14) === */}
          {tab === 'spire' && (
            <div className="zav-grid">
              <div className="zav-card">
                <div className="zav-h"><span>ЛИФТ ШПИЛЯ ПРОГРЕССА · ЭТАЖ: {v.spireFloor.toUpperCase()}</span></div>
                <div className="zav-row">
                  {SPIRE_FLOORS.map(f => (
                    <button key={f.id} className={`zav-btn${v.spireFloor === f.id ? ' cyan' : ''}`} onClick={() => send({ act: 'spire_floor', floor: f.id })}>
                      {f.floors}: {f.name}
                    </button>
                  ))}
                </div>
                <div className="zav-h" style={{ marginTop: 6 }}><span>Z12 · СЧЁТЧИК ПОСЕТИТЕЛЕЙ ({v.visitorsCount.toLocaleString('ru-RU')} / 1 000 000)</span></div>
                <div className="zav-bar"><i style={{ width: `${Math.min(100, Math.max(2, ((v.visitorsCount - 980000) / 20000) * 100))}%` }} /></div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z12_boost', kind: 'caravan_union' })}>[Караван Союза +4500]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z12_boost', kind: 'radio' })}>[Эфир DJ Лёни +3000]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z12_boost', kind: 'open_101' })}>[Открыть Сто первому +5200]</button>
                  <button className="zav-btn red" onClick={() => send({ act: 'z12_boost', kind: 'turnstile_cheat' })}>[Подкрутить турникет]</button>
                </div>
                <div className="zav-h" style={{ marginTop: 6 }}><span>Z13 · КВАРТИРА 58 И ПЛЁНКА ЛУЧИНСКОГО ({v.z13.fragments.length}/4)</span></div>
                <div className="zav-row">
                  <button className="zav-btn cyan" onClick={() => send({ act: 'z13_climb' })}>[Подняться в кв. 58]</button>
                  {(['guide7', 'erast', 'machine_hall', 'veta'] as const).map(fr => (
                    <button key={fr} className={`zav-btn${v.z13.fragments.includes(fr) ? ' cyan' : ''}`} onClick={() => send({ act: 'z13_fragment', fragment: fr })}>
                      [{v.z13.fragments.includes(fr) ? '✓ ' : ''}{fr}]
                    </button>
                  ))}
                  <button className="zav-btn red" onClick={() => send({ act: 'z13_core947' })}>[Ядро памяти «9:47»]</button>
                </div>
              </div>

              <div className="zav-card">
                <div className="zav-h">
                  <span>Z14 · ТОРЖЕСТВЕННОЕ ОТКРЫТИЕ (6 ФИНАЛОВ)</span>
                  <span>«Солнце-1»: {v.z14.sun1Fixed ? '✓ ПОЧИНЕНО' : '⚠ ПЕРЕГРЕВ!'}</span>
                </div>
                <div className="zav-row">
                  <button className="zav-btn cyan" disabled={v.z14.sun1Fixed} onClick={() => send({ act: 'z14_fix_sun1' })}>
                    [ПОЧИНИТЬ «СОЛНЦЕ-1» (45-й эт.)]
                  </button>
                  <button className="zav-btn" onClick={() => send({ act: 'z14_council', choice: 'union' })}>[Голос Совета → Союз]</button>
                  <button className="zav-btn" onClick={() => send({ act: 'z14_council', choice: 'free' })}>[Голос Совета → Свобода]</button>
                </div>
                {v.z14.outcome && (
                  <div className="zav-note"><b>ФИНАЛ ГОРОДА: {ZAVTRA_ENDINGS[v.z14.outcome].title}</b> — {ZAVTRA_ENDINGS[v.z14.outcome].epilogue}</div>
                )}
                {v.z14.availableEndings.map(e => {
                  const def = ZAVTRA_ENDINGS[e.id];
                  return (
                    <div key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '5px 0', borderBottom: '1px solid rgba(232,184,58,.18)' }}>
                      <div style={{ fontSize: 11 }}>
                        <b style={{ color: e.unlocked ? '#ffe28a' : '#8090a8' }}>{def.title}</b>
                        <div style={{ color: '#9eb0c8' }}>{e.reason}</div>
                      </div>
                      <button className={`zav-btn${e.id === 'free' ? ' cyan' : e.id === 'blackout' ? ' red' : ''}`}
                        disabled={!e.unlocked || !!v.z14.outcome}
                        onClick={() => send({ act: 'z14_open', ending: e.id })}>
                        [ПЕРЕРЕЗАТЬ]
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="zav-foot">
          <span>Жителей с расписанием: {ZAVTRA_NPCS.length} · Заданий выполнено: {Object.values(v.quests).filter(q => q.done).length}/14</span>
          <span>Часы Шпиля: {ZAVTRA.frozenClock} · День {v.worldDay} · ESC — закрыть</span>
        </div>
      </div>
    </div>
  );
}
