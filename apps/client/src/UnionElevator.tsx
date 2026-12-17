// Пост № 3 «Элеватор» и интерфейс линии Союза Южных Общин (M6.5 П15–П17):
// 1) UnionElevator3D() — многодетальная процедурная 3D-модель:
//    — 6 бетонных силосных башен с рёбрами, кольцами, бойницами, номерами и винтовыми лестницами
//    — верхняя галерея «Проспект Хартии» с фермами, окнами, плакатами и вывеской
//    — анимированный ковшовый зерновой лифт у башни 5
//    — крыша: вышка Степных ходоков, вращающийся прожектор и процедурный флаг СЮО (колос + капля)
//    — КПП «Ворота» с полосатым шлагбаумом, будкой, мешками с песком и фотобудкой
//    — рынок «Две цены» с меловой доской курса облигаций, мешками зерна и навесами
//    — лагерь беженцев с палатками, горящим костром, бочками и стендом плакатов Зинаиды
//    — бронедрезина Союза на уложенной ж/д ветке (бронекорпус, колёсные пары, поворотная башня с пулемётом)
//    — сруб семьи Гречко и 6 межевых столбов у Сухого Ключа (R04)
// 2) предметы двора и люди — UnionYard.tsx, экраны мест — UnionPanel.tsx
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clockLabel, levelAt } from '@db/shared';
import {
  ELEVATOR, GRECHKO_HOMESTEAD, UNION_LAWS,
  R01_CANDIDATES, R01_CONCERNS, R01_DECREES, R01_GROUPS,
  R02_HEIST_ROLES, R02_RUMORS,
  R04_STAKES,
  R06_DAILY_RULES,
  R07_CLAUSES, R07_DELEGATIONS,
  calcBondRate, decodeAnyaPage, evaluateTreaty, isUnionCurfew, unionBroadcastLine, unionRepTier,
  type R01CandidateId, type R01Concern, type R01VoterGroup, type R07ClauseId,
  type UnionTab, type UnionView,
} from '../../../packages/shared/src/legends/union.ts';
import { net } from './net';
import { pbr } from './pbr';
import { sfx } from './sfx';
import { Sign } from './Surface';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

// ============================================================================
// ПРОЦЕДУРНЫЕ ТЕКСТУРЫ СОЮЗА (Флаг, Меловая доска «Две цены», Плакат Зинаиды)
// ============================================================================

function makeUnionFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 320;
  const g = c.getContext('2d')!;
  // Жёлтое поле (хлебное) + синяя полоса снизу (оросительный канал)
  g.fillStyle = '#d6a62c'; g.fillRect(0, 0, 512, 232);
  g.fillStyle = '#24527a'; g.fillRect(0, 232, 512, 88);
  g.fillStyle = '#e7cf7a'; g.fillRect(0, 224, 512, 8);
  // Лёгкая тканевая фактура и потёртость
  for (let i = 0; i < 64; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(20,14,8,0.06)';
    g.fillRect(0, i * 5, 512, 2);
  }
  // Центральная эмблема: колос, перечёркнутый каплей воды
  g.save();
  g.translate(256, 118);
  // Колос (стебель + зёрна)
  g.strokeStyle = '#3f2e12'; g.lineWidth = 6;
  g.beginPath(); g.moveTo(0, 72); g.lineTo(0, -68); g.stroke();
  g.fillStyle = '#fff2be'; g.strokeStyle = '#4a3614'; g.lineWidth = 3;
  for (let y = -52; y <= 36; y += 18) {
    for (const dir of [-1, 1]) {
      g.beginPath();
      g.ellipse(dir * 14, y, 13, 6, dir * -0.55, 0, Math.PI * 2);
      g.fill(); g.stroke();
    }
  }
  // Капля воды поперёк колоса
  g.fillStyle = '#2d7fb8'; g.strokeStyle = '#e6f5ff'; g.lineWidth = 4;
  g.beginPath();
  g.moveTo(0, -34);
  g.bezierCurveTo(28, 2, 28, 34, 0, 40);
  g.bezierCurveTo(-28, 34, -28, 2, 0, -34);
  g.closePath();
  g.fill(); g.stroke();
  g.restore();

  g.fillStyle = '#e8dfc2'; g.font = '700 28px Oswald, Arial Narrow, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('СОЮЗ ЮЖНЫХ ОБЩИН · ХАРТИЯ', 256, 276);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMarketBoardTexture(rateText: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1b241f'; g.fillRect(0, 0, 512, 384);
  g.strokeStyle = '#9a7a42'; g.lineWidth = 14; g.strokeRect(7, 7, 498, 370);
  g.fillStyle = '#f0dfa6'; g.font = '700 40px Oswald, Arial Narrow, sans-serif';
  g.textAlign = 'center';
  g.fillText('РЫНОК «ДВЕ ЦЕНЫ»', 256, 62);
  g.strokeStyle = 'rgba(240,223,166,0.45)'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(40, 86); g.lineTo(472, 86); g.stroke();
  g.fillStyle = '#e6ece4'; g.font = '600 32px monospace';
  g.fillText(rateText, 256, 152);
  g.fillStyle = '#c8d8cc'; g.font = '500 24px monospace';
  g.fillText('ХЛЕБ · ВОДА · МЕДПАКЕТЫ', 256, 218);
  g.fillStyle = '#f2c152'; g.font = '600 24px Oswald, sans-serif';
  g.fillText('В БАШНЯХ — ТОЛЬКО ОБЛИГАЦИИ СЮО!', 256, 286);
  g.fillStyle = '#89b4cc'; g.font = '500 20px monospace';
  g.fillText('ПОРТРЕТ МАТЕРИ ХАРТИИ · ГАРАНТИЯ ХЛЕБА', 256, 336);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePosterTexture(line1: string, line2: string, accent = '#b83c2a'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 384;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e4d5b0'; g.fillRect(0, 0, 256, 384);
  g.fillStyle = accent; g.fillRect(14, 14, 228, 124);
  g.fillStyle = '#24527a'; g.fillRect(14, 270, 228, 100);
  g.fillStyle = '#f4ebd0'; g.font = '700 34px Oswald, sans-serif'; g.textAlign = 'center';
  g.fillText(line1, 128, 86);
  g.fillStyle = '#211c16'; g.font = '700 26px Oswald, sans-serif';
  g.fillText(line2, 128, 212);
  g.fillStyle = '#f0dfa6'; g.font = '600 20px monospace';
  g.fillText('ПОСТ «ЭЛЕВАТОР»', 128, 326);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSiloNumberTexture(num: number, label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4c4940'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#d6a62c'; g.lineWidth = 10; g.strokeRect(10, 10, 236, 236);
  g.fillStyle = '#f2e4bc'; g.font = '700 120px Oswald, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(num), 128, 108);
  g.fillStyle = '#d6a62c'; g.font = '700 26px Oswald, sans-serif';
  g.fillText(label, 128, 206);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ============================================================================
// 1. 3D-МОДЕЛЬ ПОСТА «ЭЛЕВАТОР» (UnionElevator3D)
// ============================================================================

const BASE_Y = 4.4;
const SILO_SHORT = ['КАЗАРМА', 'КАЗНАЧЕЙСТВО', 'КОМИССАРИАТ', 'ШКОЛА', 'ЛАЗАРЕТ', 'АРХИВ'];

function SiloTower({ silo, concrete, rust, metal, dark, windowGlow }: {
  silo: (typeof ELEVATOR.silos)[number];
  concrete: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
}) {
  const numTex = useMemo(() => makeSiloNumberTexture(silo.num, SILO_SHORT[silo.num - 1]), [silo.num]);
  const rings = useMemo(() => [4.9, 8.2, 13.2, 18.2, silo.h - 1.2], [silo.h]);
  const embrasures = useMemo(() => [6.4, 10, 14.5], []);

  return (
    <group position={[silo.x, 0, silo.z]}>
      {/* Цилиндр силоса: начинается над крышей нижнего этажа (Post3.tsx) */}
      <mesh position-y={(silo.h + BASE_Y) / 2} material={concrete} castShadow receiveShadow>
        <cylinderGeometry args={[silo.r, silo.r + 0.12, silo.h - BASE_Y, 24]} />
      </mesh>
      {/* Вертикальные контрфорсы / ребра жёсткости (8 по кругу) */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * (silo.r + 0.04), (silo.h + BASE_Y) / 2, Math.sin(a) * (silo.r + 0.04)]} rotation-y={-a} material={rust} castShadow>
            <boxGeometry args={[0.26, silo.h - BASE_Y - 0.4, 0.34]} />
          </mesh>
        );
      })}
      {/* Усиленные стальные обручи-кольца */}
      {rings.map((y, i) => (
        <mesh key={i} position-y={y} rotation-x={Math.PI / 2} material={metal} castShadow>
          <torusGeometry args={[silo.r + 0.08, 0.14, 8, 24]} />
        </mesh>
      ))}
      {/* Окна-бойницы жилых колец с тёплым светом */}
      {embrasures.map((y, idx) => (
        <group key={idx} position-y={y}>
          {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((a, j) => (
            <mesh key={j} position={[Math.cos(a) * (silo.r + 0.09), 0, Math.sin(a) * (silo.r + 0.09)]} rotation-y={-a + Math.PI / 2} material={j % 2 === 0 ? windowGlow : dark}>
              <boxGeometry args={[0.95, 0.42, 0.12]} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Наружная металлическая лестница на верхние кольца */}
      <group position={[-silo.r - 0.35, 0, 0]}>
        <mesh position={[0, silo.h * 0.42 + 2.2, -0.32]} material={metal}><boxGeometry args={[0.08, silo.h * 0.84 - 4.4, 0.08]} /></mesh>
        <mesh position={[0, silo.h * 0.42 + 2.2, 0.32]} material={metal}><boxGeometry args={[0.08, silo.h * 0.84 - 4.4, 0.08]} /></mesh>
        {Array.from({ length: 12 }, (_, k) => (
          <mesh key={k} position={[0, 4.9 + k * 1.25, 0]} material={metal}><boxGeometry args={[0.06, 0.06, 0.68]} /></mesh>
        ))}
      </group>
      {/* Трафаретная табличка с номером башни */}
      <mesh position={[0, 11.2, silo.r + 0.14]} material={std({ map: numTex, roughness: 0.85 })}>
        <planeGeometry args={[2.5, 2.5]} />
      </mesh>
      <mesh position={[0, 11.2, -silo.r - 0.14]} rotation-y={Math.PI} material={std({ map: numTex, roughness: 0.85 })}>
        <planeGeometry args={[2.5, 2.5]} />
      </mesh>
      {/* Конический бетонный купол и люк наверху */}
      <mesh position-y={silo.h + 1.0} material={concrete} castShadow>
        <cylinderGeometry args={[silo.r * 0.72, silo.r + 0.25, 2.0, 20]} />
      </mesh>
      <mesh position-y={silo.h + 2.25} material={rust} castShadow>
        <cylinderGeometry args={[1.1, 1.3, 0.6, 12]} />
      </mesh>
    </group>
  );
}

/** Анимированный ковшовый зерновой лифт (башня 5) */
function GrainBucketElevator({ rust, metal, yellow }: {
  rust: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
}) {
  const bucketsRef = useRef<THREE.Group>(null!);
  const [lx, lz] = ELEVATOR.grainLift;

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4 || !bucketsRef.current) return;
    const t = clock.elapsedTime * 0.65;
    bucketsRef.current.children.forEach((child, i) => {
      const phase = ((t + i / 7) % 1);
      child.position.y = 1.4 + phase * 17.5;
    });
  });

  return (
    <group position={[lx, 0, lz]} rotation-y={Math.PI}>
      {/* Каркас шахты ковшового лифта */}
      <mesh position={[-0.75, 10, 0]} material={metal} castShadow><boxGeometry args={[0.16, 20, 0.16]} /></mesh>
      <mesh position={[0.75, 10, 0]} material={metal} castShadow><boxGeometry args={[0.16, 20, 0.16]} /></mesh>
      <mesh position={[0, 10, -0.35]} material={rust}><boxGeometry args={[1.3, 19.6, 0.14]} /></mesh>
      {/* Верхний редуктор с жёлтой полосой */}
      <mesh position={[0, 20.4, 0]} material={rust} castShadow><boxGeometry args={[2.1, 1.6, 1.7]} /></mesh>
      <mesh position={[0, 20.4, 0.88]} material={yellow}><boxGeometry args={[1.9, 0.35, 0.06]} /></mesh>
      {/* Посадочная площадка */}
      <mesh position={[0, 0.05, 1.1]} material={metal} receiveShadow><boxGeometry args={[2.4, 0.1, 2.0]} /></mesh>
      {/* Движущиеся ковши */}
      <group ref={bucketsRef}>
        {Array.from({ length: 7 }, (_, i) => (
          <group key={i} position={[0, 1.4 + i * 2.5, 0.32]}>
            <mesh material={yellow} castShadow><boxGeometry args={[1.1, 0.55, 0.72]} /></mesh>
            <mesh position={[0, 0.26, 0]} material={metal}><boxGeometry args={[1.18, 0.08, 0.78]} /></mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

/** Бронедрезина Союза на ж/д ветке (южный край Элеватора) */
function UnionArmoredDrezina({ metal, rust, yellow, blue, dark }: {
  metal: THREE.MeshStandardMaterial;
  rust: THREE.MeshStandardMaterial;
  yellow: THREE.MeshStandardMaterial;
  blue: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
}) {
  const turretRef = useRef<THREE.Group>(null!);
  const [dx, dz] = ELEVATOR.drezina;
  const [[rx0], [rx1]] = ELEVATOR.railTrack;
  const trackLen = rx1 - rx0;
  const trackMid = (rx0 + rx1) / 2;
  const sleepers = useMemo(() => Array.from({ length: 42 }, (_, i) => rx0 + 1 + (i / 41) * (trackLen - 2)), [rx0, trackLen]);
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#5c4b39' }), []);
  const armor = useMemo(() => pbr('painted_metal_shutter', 2, { color: '#596150', metal: 0.55 }), []);
  const lampGlow = useMemo(() => std({ color: '#ffdf88', emissive: '#ffbb44', emissiveIntensity: 2.2 }), []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4 || !turretRef.current) return;
    turretRef.current.rotation.y = Math.sin(clock.elapsedTime * 0.45) * 0.65;
  });

  return (
    <group>
      {/* Железнодорожное полотно: насыпь, шпалы и два рельса */}
      <mesh position={[trackMid, 0.04, dz]} material={std({ color: '#4f483e', roughness: 0.96 })} receiveShadow>
        <boxGeometry args={[trackLen, 0.08, 3.2]} />
      </mesh>
      {sleepers.map((sx, i) => (
        <mesh key={i} position={[sx, 0.1, dz]} material={wood} receiveShadow>
          <boxGeometry args={[0.26, 0.12, 2.3]} />
        </mesh>
      ))}
      {[-0.78, 0.78].map((oz, i) => (
        <mesh key={i} position={[trackMid, 0.2, dz + oz]} material={metal} castShadow>
          <boxGeometry args={[trackLen, 0.14, 0.12]} />
        </mesh>
      ))}

      {/* Бронедрезина Союза */}
      <group position={[dx, 0.28, dz]}>
        {/* Тяжёлая рама и буфера */}
        <mesh position-y={0.48} material={metal} castShadow><boxGeometry args={[7.8, 0.34, 2.55]} /></mesh>
        {[-4.05, 4.05].map((bx, i) => (
          <group key={i} position={[bx, 0.48, 0]}>
            <mesh position={[0, 0, -0.75]} rotation-z={Math.PI / 2} material={rust}><cylinderGeometry args={[0.16, 0.16, 0.35, 10]} /></mesh>
            <mesh position={[0, 0, 0.75]} rotation-z={Math.PI / 2} material={rust}><cylinderGeometry args={[0.16, 0.16, 0.35, 10]} /></mesh>
          </group>
        ))}
        {/* Четыре ребордных стальных колеса */}
        {[-2.5, 2.5].map((wx, i) => (
          <group key={i} position={[wx, 0.22, 0]}>
            <mesh rotation-x={Math.PI / 2} material={metal} castShadow><cylinderGeometry args={[0.38, 0.38, 1.85, 16]} /></mesh>
            {[-0.86, 0.86].map((wz, j) => (
              <mesh key={j} position={[0, 0, wz]} rotation-x={Math.PI / 2} material={rust}><cylinderGeometry args={[0.45, 0.45, 0.1, 16]} /></mesh>
            ))}
          </group>
        ))}
        {/* Нижний бронекорпус с наклонными листами */}
        <mesh position-y={1.32} material={armor} castShadow receiveShadow><boxGeometry args={[7.1, 1.35, 2.65]} /></mesh>
        {/* Носовой и кормовой бронещиты */}
        <mesh position={[-3.68, 1.15, 0]} rotation-z={0.3} material={armor} castShadow><boxGeometry args={[0.5, 1.3, 2.55]} /></mesh>
        <mesh position={[3.68, 1.15, 0]} rotation-z={-0.3} material={armor} castShadow><boxGeometry args={[0.5, 1.3, 2.55]} /></mesh>
        {/* Жёлто-синяя полоса Союза Южных Общин по бортам */}
        <mesh position={[0, 1.12, 1.35]} material={yellow}><boxGeometry args={[6.4, 0.24, 0.04]} /></mesh>
        <mesh position={[0, 0.92, 1.35]} material={blue}><boxGeometry args={[6.4, 0.16, 0.04]} /></mesh>
        <mesh position={[0, 1.12, -1.35]} material={yellow}><boxGeometry args={[6.4, 0.24, 0.04]} /></mesh>
        <mesh position={[0, 0.92, -1.35]} material={blue}><boxGeometry args={[6.4, 0.16, 0.04]} /></mesh>
        {/* Боевые смотровые щели */}
        {[-2.0, 0, 2.0].map((sx, i) => (
          <group key={i}>
            <mesh position={[sx, 1.56, 1.35]} material={dark}><boxGeometry args={[0.82, 0.18, 0.06]} /></mesh>
            <mesh position={[sx, 1.56, -1.35]} material={dark}><boxGeometry args={[0.82, 0.18, 0.06]} /></mesh>
          </group>
        ))}
        {/* Надстройка рубки и выхлопная труба */}
        <mesh position={[0, 2.15, 0]} material={armor} castShadow><boxGeometry args={[4.8, 0.55, 2.2]} /></mesh>
        <mesh position={[2.6, 2.55, -0.55]} material={rust} castShadow><cylinderGeometry args={[0.14, 0.18, 1.25, 10]} /></mesh>
        {/* Фара на носу */}
        <mesh position={[-3.82, 1.58, 0]} rotation-z={Math.PI / 2} material={metal}><cylinderGeometry args={[0.24, 0.28, 0.25, 12]} /></mesh>
        <mesh position={[-3.95, 1.58, 0]} rotation-y={-Math.PI / 2} material={lampGlow}><circleGeometry args={[0.2, 12]} /></mesh>
        {/* Поворотная пулемётная башня */}
        <group ref={turretRef} position={[-0.4, 2.45, 0]}>
          <mesh position-y={0.35} material={metal} castShadow><cylinderGeometry args={[0.85, 0.98, 0.72, 16]} /></mesh>
          <mesh position-y={0.75} material={rust}><cylinderGeometry args={[0.42, 0.46, 0.14, 12]} /></mesh>
          {/* Сдвоенные стволы пулемёта */}
          <mesh position={[-1.35, 0.38, -0.11]} rotation-z={Math.PI / 2} material={dark} castShadow><cylinderGeometry args={[0.045, 0.055, 1.65, 8]} /></mesh>
          <mesh position={[-1.35, 0.38, 0.11]} rotation-z={Math.PI / 2} material={dark} castShadow><cylinderGeometry args={[0.045, 0.055, 1.65, 8]} /></mesh>
        </group>
      </group>
    </group>
  );
}

/** Главная 3D-сцена Поста «Элеватор» и сруба семьи Гречко */
export function UnionElevator3D() {
  const [rateText, setRateText] = useState('1 ОБЛ. = 1.00 КР.');
  const ver = useRef(-1);

  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#a89f90' }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { metal: 0.55 }), []);
  const iron = useMemo(() => pbr('rusty_corrugated_iron', 2.5, { color: '#6b655a', metal: 0.45 }), []);
  const metal = useMemo(() => std({ color: '#3b3e3d', metalness: 0.72, roughness: 0.52 }), []);
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#7a6348' }), []);
  const dark = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141513', roughness: 0.9 }), []);
  const yellow = useMemo(() => std({ color: '#d8a62c', roughness: 0.65 }), []);
  const blue = useMemo(() => std({ color: '#24527a', roughness: 0.65 }), []);
  const red = useMemo(() => std({ color: '#b83226', roughness: 0.6 }), []);
  const white = useMemo(() => std({ color: '#e4dec8', roughness: 0.75 }), []);
  const canvasMat = useMemo(() => std({ color: '#7d7358', roughness: 0.92 }), []);
  const windowGlow = useMemo(() => std({ color: '#ffe5a6', emissive: '#ffae38', emissiveIntensity: 1.5 }), []);
  const fireGlow = useMemo(() => std({ color: '#ff9632', emissive: '#ff5e12', emissiveIntensity: 2.8 }), []);

  const flagTex = useMemo(makeUnionFlagTexture, []);
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ map: flagTex, side: THREE.DoubleSide, roughness: 0.75 }), [flagTex]);
  const marketTex = useMemo(() => makeMarketBoardTexture(rateText), [rateText]);
  const poster1 = useMemo(() => makePosterTexture('ХЛЕБ ПРИШЁЛ!', 'ЗАПИШИСЬ В СОЮЗ', '#b83c2a'), []);
  const poster2 = useMemo(() => makePosterTexture('ВОДА — ОБЩАЯ!', 'ЧИТАЙ ХАРТИЮ', '#24527a'), []);

  const flagRef = useRef<THREE.Mesh>(null!);
  const barrierRef = useRef<THREE.Group>(null!);
  const searchlightRef = useRef<THREE.Group>(null!);
  const fireRef = useRef<THREE.Mesh>(null!);
  const speakerLedRef = useRef<THREE.MeshStandardMaterial>(null!);

  useFrame(({ clock }) => {
    if (net.legendsVersion !== ver.current) {
      ver.current = net.legendsVersion;
      const r = calcBondRate(net.legends.flags);
      const label = `1 ОБЛ. = ${r.toFixed(2)} КР.`;
      setRateText(prev => (prev === label ? prev : label));
    }
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    // Колыхание флага на ветру
    if (flagRef.current) {
      flagRef.current.rotation.y = Math.sin(t * 1.9) * 0.14;
      flagRef.current.rotation.z = Math.cos(t * 1.3) * 0.04;
    }
    // Вращение прожектора ходоков на крыше башни 6
    if (searchlightRef.current) {
      searchlightRef.current.rotation.y = Math.sin(t * 0.35) * 1.15 - Math.PI * 0.6;
    }
    // Шлагбаум КПП: опущен при комендантском часе или розыске, поднят днём
    if (barrierRef.current) {
      const closed = isUnionCurfew(net.worldTimeNow()) || !!net.legends.flags.wanted_elevator;
      const target = closed ? 0 : 1.15;
      barrierRef.current.rotation.z += (target - barrierRef.current.rotation.z) * 0.06;
    }
    // Костёр в лагере беженцев
    if (fireRef.current) {
      const s = 0.88 + 0.18 * Math.sin(t * 7.5) + 0.08 * Math.cos(t * 13);
      fireRef.current.scale.set(s, 0.9 + 0.25 * Math.sin(t * 9), s);
    }
    if (speakerLedRef.current) {
      speakerLedRef.current.emissiveIntensity = 0.6 + 1.4 * Math.abs(Math.sin(t * 2.2));
    }
  });

  const [gx, gz] = ELEVATOR.gate;
  const [px, pz] = ELEVATOR.photobooth;
  const [mx, mz] = ELEVATOR.market;
  const [rx, rz] = ELEVATOR.refugeeCamp;
  const [sx, sz] = ELEVATOR.loudspeaker;
  const silo6 = ELEVATOR.silos[5];

  return (
    <group>
      {/* 6 бетонных силосных башен */}
      {ELEVATOR.silos.map(s => (
        <SiloTower key={s.id} silo={s} concrete={concrete} rust={rust} metal={metal} dark={dark} windowGlow={windowGlow} />
      ))}

      {/* Верхняя галерея «Проспект Хартии» (на высоте 18 м, соединяет все 6 башен) */}
      <group position={[786, 18.2, 343]}>
        {/* Северный и южный коридоры вдоль рядов башен */}
        {[-9, 9].map((oz, i) => (
          <group key={i} position={[0, 0, oz]}>
            <mesh material={iron} castShadow receiveShadow><boxGeometry args={[32.5, 3.2, 3.4]} /></mesh>
            <mesh position-y={1.75} material={rust} castShadow><boxGeometry args={[33.2, 0.3, 3.9]} /></mesh>
            {/* Панорамные окна галереи */}
            {[-12, -6, 0, 6, 12].map((wx, j) => (
              <group key={j}>
                <mesh position={[wx, 0.15, 1.74]} material={windowGlow}><planeGeometry args={[3.2, 1.3]} /></mesh>
                <mesh position={[wx, 0.15, -1.74]} rotation-y={Math.PI} material={windowGlow}><planeGeometry args={[3.2, 1.3]} /></mesh>
              </group>
            ))}
          </group>
        ))}
        {/* Два поперечных моста-перехода между рядами башен */}
        {[-6, 6].map((ox, i) => (
          <mesh key={i} position={[ox, 0, 0]} material={metal} castShadow><boxGeometry args={[3.2, 2.8, 15.2]} /></mesh>
        ))}
        {/* Главная вывеска Поста «Элеватор» лицом на запад (к шоссе) */}
        <Sign text="ПОСТ №3 «ЭЛЕВАТОР»" sub="СОЮЗ ЮЖНЫХ ОБЩИН · ВОДА — ОБЩАЯ" pos={[-16.4, 0.3, 0]} rot={-Math.PI / 2} w={11.5} color="#f2cf66" bg="rgba(22,36,48,0.95)" />
        <Sign text="ПОСТ №3 «ЭЛЕВАТОР»" sub="СОЮЗ ЮЖНЫХ ОБЩИН · ВОДА — ОБЩАЯ" pos={[-16.2, 0.3, 0]} rot={Math.PI / 2} w={11.5} color="#f2cf66" bg="rgba(22,36,48,0.95)" />
        {/* Подвесные знамёна Союза под галереей */}
        {[-12, 0, 12].map((bx, i) => (
          <mesh key={i} position={[bx, -3.6, -10.8]} material={flagMat}><planeGeometry args={[2.6, 1.7]} /></mesh>
        ))}
      </group>

      {/* Ковшовый зерновой лифт у башни 5 */}
      <GrainBucketElevator rust={rust} metal={metal} yellow={yellow} />

      {/* Вышка Степных ходоков на крыше башни 6 + Флаг СЮО + Прожектор */}
      <group position={[silo6.x, silo6.h + 2.5, silo6.z]}>
        {/* Деревянная будка ходоков */}
        <mesh position-y={1.25} material={wood} castShadow><boxGeometry args={[3.4, 2.5, 3.2]} /></mesh>
        <mesh position-y={2.65} material={iron} castShadow><boxGeometry args={[3.9, 0.25, 3.7]} /></mesh>
        <mesh position={[-1.72, 1.45, 0]} rotation-y={-Math.PI / 2} material={windowGlow}><planeGeometry args={[1.4, 0.7]} /></mesh>
        {/* Флагшток и развивающийся флаг СЮО */}
        <mesh position={[1.4, 4.6, 1.2]} material={metal} castShadow><cylinderGeometry args={[0.07, 0.1, 6.8, 8]} /></mesh>
        <mesh ref={flagRef} position={[3.35, 6.8, 1.2]} material={flagMat} castShadow><planeGeometry args={[3.8, 2.4]} /></mesh>
        {/* Прожектор ходоков с вращающимся лучом */}
        <group ref={searchlightRef} position={[-1.2, 3.1, -1.0]}>
          <mesh material={metal} castShadow><boxGeometry args={[0.7, 0.65, 0.9]} /></mesh>
          <mesh position={[0, -2.5, 8.5]} rotation-x={Math.PI / 2 + 0.28}>
            <coneGeometry args={[3.2, 18, 16, 1, true]} />
            <meshBasicMaterial color="#fff0b8" transparent opacity={0.11} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        </group>
      </group>

      {/* Меловая доска курса у рынка */}
      <mesh position={[766.9, 1.6, 321]} rotation-y={-Math.PI / 2} material={std({ map: marketTex, roughness: 0.85 })}><boxGeometry args={[2.3, 1.4, 0.06]} /></mesh>
      {/* Флаги у ворот */}
      {[329, 351].map(z => <mesh key={z} position={[741.6, 6.9, z + 1.3]} rotation-y={Math.PI / 2} material={flagMat}><planeGeometry args={[2.5, 1.55]} /></mesh>)}
      {/* Щит с плакатами Зинаиды у въезда в город */}
      {[poster1, poster2].map((t, i) => <mesh key={i} position={[743.36, 1.9, 345.4 + i * 1.6]} rotation-y={Math.PI / 2} material={std({ map: t, roughness: 0.8 })}><planeGeometry args={[1.2, 1.8]} /></mesh>)}

      {/* Мачта громкоговорителя Союза на площади */}
      <group position={[sx, 0, sz]}>
        <mesh position-y={4.2} material={metal} castShadow><cylinderGeometry args={[0.12, 0.18, 8.4, 10]} /></mesh>
        {[-1, 1].map((dir, i) => (
          <mesh key={i} position={[dir * 0.55, 7.9, 0]} rotation-z={dir * -1.2} material={rust} castShadow>
            <coneGeometry args={[0.42, 0.85, 12]} />
          </mesh>
        ))}
        <mesh position={[0, 8.5, 0]}>
          <sphereGeometry args={[0.14, 10, 8]} />
          <meshStandardMaterial ref={speakerLedRef} color="#ffbe44" emissive="#ff9820" emissiveIntensity={1.2} />
        </mesh>
      </group>

      {/* Бронедрезина Союза на ж/д ветке */}
      <UnionArmoredDrezina metal={metal} rust={rust} yellow={yellow} blue={blue} dark={dark} />

      {/* Сруб семьи Гречко у Сухого Ключа + 6 межевых столбов (R04) */}
      <group position={[GRECHKO_HOMESTEAD.x, 0, GRECHKO_HOMESTEAD.z]}>
        <mesh position={[0, 4.9, 0]} material={metal}><cylinderGeometry args={[0.04, 0.05, 2.2, 6]} /></mesh>
        <mesh position={[0.7, 5.5, 0]} material={flagMat}><planeGeometry args={[1.4, 0.9]} /></mesh>
        <Sign text="НАДЕЛ № 117" sub="СЕМЬЯ ГРЕЧКО · СЮО" pos={[-3.45, 2.1, 0]} rot={-Math.PI / 2} w={2.6} color="#f0dfa6" />
      </group>
      {R04_STAKES.map(st => (
        <group key={st.id} position={[st.x, 0, st.z]}>
          <mesh position-y={0.65} material={red} castShadow><cylinderGeometry args={[0.07, 0.08, 1.3, 8]} /></mesh>
          <mesh position-y={1.05} material={white}><cylinderGeometry args={[0.085, 0.085, 0.25, 8]} /></mesh>
        </group>
      ))}
    </group>
  );
}
