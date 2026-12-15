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
// 2) UnionHud() — ретро-CRT панели обменника (R02), избиркома (R01), пульта КПП (R06),
//    дешифратора шифра Ани (R05), стола Водного договора (R07) с видимой таблицей флагов мира,
//    плюс вкладки Следопыта (R03), Теодолита (R04) и Законов Поста / Явки.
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
  const rings = useMemo(() => [3.2, 8.2, 13.2, 18.2, silo.h - 1.2], [silo.h]);
  const embrasures = useMemo(() => [4.5, 9.5, 14.5], []);

  return (
    <group position={[silo.x, 0, silo.z]}>
      {/* Бетонный фундаментный цоколь */}
      <mesh position-y={0.6} material={concrete} castShadow receiveShadow>
        <cylinderGeometry args={[silo.r + 0.35, silo.r + 0.55, 1.2, 20]} />
      </mesh>
      {/* Основной бетонный цилиндр силоса */}
      <mesh position-y={silo.h / 2} material={concrete} castShadow receiveShadow>
        <cylinderGeometry args={[silo.r, silo.r + 0.12, silo.h, 24]} />
      </mesh>
      {/* Вертикальные контрфорсы / ребра жёсткости (8 по кругу) */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * (silo.r + 0.04), silo.h / 2, Math.sin(a) * (silo.r + 0.04)]} rotation-y={-a} material={rust} castShadow>
            <boxGeometry args={[0.26, silo.h - 0.8, 0.34]} />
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
        <mesh position={[0, silo.h * 0.42, -0.32]} material={metal}><boxGeometry args={[0.08, silo.h * 0.84, 0.08]} /></mesh>
        <mesh position={[0, silo.h * 0.42, 0.32]} material={metal}><boxGeometry args={[0.08, silo.h * 0.84, 0.08]} /></mesh>
        {Array.from({ length: 14 }, (_, k) => (
          <mesh key={k} position={[0, 1.4 + k * 1.35, 0]} material={metal}><boxGeometry args={[0.06, 0.06, 0.68]} /></mesh>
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
      {/* Входная арка-тамбур у подножия */}
      <mesh position={[0, 1.45, silo.z < 133 ? silo.r + 0.45 : -silo.r - 0.45]} material={metal} castShadow>
        <boxGeometry args={[2.2, 2.9, 1.1]} />
      </mesh>
      <mesh position={[0, 1.35, silo.z < 133 ? silo.r + 1.02 : -silo.r - 1.02]} material={dark}>
        <boxGeometry args={[1.5, 2.4, 0.08]} />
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
    <group position={[lx, 0, lz]}>
      {/* Каркас шахты ковшового лифта */}
      <mesh position={[-0.75, 10, 0]} material={metal} castShadow><boxGeometry args={[0.16, 20, 0.16]} /></mesh>
      <mesh position={[0.75, 10, 0]} material={metal} castShadow><boxGeometry args={[0.16, 20, 0.16]} /></mesh>
      <mesh position={[0, 10, -0.35]} material={rust}><boxGeometry args={[1.3, 19.6, 0.14]} /></mesh>
      {/* Верхний редуктор с жёлтой полосой */}
      <mesh position={[0, 20.4, 0]} material={rust} castShadow><boxGeometry args={[2.1, 1.6, 1.7]} /></mesh>
      <mesh position={[0, 20.4, 0.88]} material={yellow}><boxGeometry args={[1.9, 0.35, 0.06]} /></mesh>
      {/* Посадочная площадка */}
      <mesh position={[0, 0.25, 1.1]} material={metal} receiveShadow><boxGeometry args={[2.4, 0.5, 2.0]} /></mesh>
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
      {/* Асфальто-бетонная площадка Поста «Элеватор» */}
      <mesh position={[ELEVATOR.cx, 0.02, ELEVATOR.cz]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[68, 64]} />
        <meshStandardMaterial color="#6e675a" roughness={0.95} />
      </mesh>

      {/* 6 бетонных силосных башен */}
      {ELEVATOR.silos.map(s => (
        <SiloTower key={s.id} silo={s} concrete={concrete} rust={rust} metal={metal} dark={dark} windowGlow={windowGlow} />
      ))}

      {/* Верхняя галерея «Проспект Хартии» (на высоте 18 м, соединяет все 6 башен) */}
      <group position={[586, 18.2, 133]}>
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

      {/* КПП «Ворота»: будка, шлагбаум, мешки с песком, флаги и фотобудка */}
      <group position={[gx, 0, gz]}>
        {/* Будка КПП */}
        <mesh position={[1.5, 1.5, -3.5]} material={concrete} castShadow receiveShadow><boxGeometry args={[4.2, 3.0, 3.2]} /></mesh>
        <mesh position={[1.5, 3.12, -3.5]} material={iron} castShadow><boxGeometry args={[4.8, 0.24, 3.8]} /></mesh>
        <mesh position={[-0.62, 1.75, -3.5]} rotation-y={-Math.PI / 2} material={windowGlow}><planeGeometry args={[1.8, 0.9]} /></mesh>
        <Sign text="КПП «ВОРОТА»" sub="ПРЕДЪЯВИТЕ ПРОПУСК · ОРУЖИЕ В КОБУРУ" pos={[-0.66, 2.7, -3.5]} rot={-Math.PI / 2} w={3.6} color="#ffd466" bg="rgba(26,34,42,0.95)" />
        {/* Тумба и полосатый шлагбаум */}
        <mesh position={[0.2, 0.65, -1.6]} material={yellow} castShadow><boxGeometry args={[0.55, 1.3, 0.55]} /></mesh>
        <group ref={barrierRef} position={[0.2, 1.15, -1.6]} rotation-y={-Math.PI / 2}>
          {Array.from({ length: 8 }, (_, i) => (
            <mesh key={i} position={[0.38 + i * 0.68, 0, 0]} material={i % 2 === 0 ? red : white} castShadow>
              <boxGeometry args={[0.68, 0.14, 0.14]} />
            </mesh>
          ))}
        </group>
        {/* Парапет из мешков с песком */}
        <mesh position={[-0.8, 0.55, 4.2]} material={canvasMat} castShadow receiveShadow><boxGeometry args={[1.4, 1.1, 4.0]} /></mesh>
        {/* Флаг Союза у въезда */}
        <mesh position={[-0.8, 3.4, -5.4]} material={metal}><cylinderGeometry args={[0.05, 0.06, 6.8, 8]} /></mesh>
        <mesh position={[-0.8, 5.7, -4.1]} rotation-y={Math.PI / 2} material={flagMat}><planeGeometry args={[2.5, 1.55]} /></mesh>
      </group>

      {/* Довоенная Фотобудка «МОМЕНТАЛЬНОЕ ФОТО» у КПП */}
      <group position={[px, 0, pz]}>
        <mesh position-y={1.2} material={blue} castShadow><boxGeometry args={[1.45, 2.4, 1.45]} /></mesh>
        <mesh position={[0, 1.1, 0.74]} material={red}><planeGeometry args={[0.85, 1.9]} /></mesh>
        <mesh position={[0, 2.12, 0.75]} material={windowGlow}><planeGeometry args={[1.25, 0.34]} /></mesh>
        <Sign text="ФОТОБУДКА" sub="ПРОПУСК БЕСПЛАТНО" pos={[0, 2.68, 0.76]} w={1.9} color="#ffffff" bg="rgba(36,82,122,0.95)" />
      </group>

      {/* Рынок «Две цены»: прилавки с навесами, мешки с зерном и меловая доска курса */}
      <group position={[mx, 0, mz]}>
        {[-3.8, 3.2].map((ox, i) => (
          <group key={i} position={[ox, 0, -2]}>
            <mesh position-y={0.55} material={wood} castShadow receiveShadow><boxGeometry args={[3.4, 1.1, 1.2]} /></mesh>
            {/* Стойки и полосатый навес */}
            {[-1.55, 1.55].map((sx2, j) => (
              <mesh key={j} position={[sx2, 1.55, 0]} material={metal}><boxGeometry args={[0.1, 2.9, 0.1]} /></mesh>
            ))}
            <mesh position={[0, 2.85, 0.1]} rotation-x={0.22} material={i === 0 ? yellow : blue} castShadow>
              <boxGeometry args={[3.8, 0.12, 2.1]} />
            </mesh>
            {/* Мешки с зерном на прилавке */}
            <mesh position={[-0.8, 1.35, 0]} material={canvasMat} castShadow><sphereGeometry args={[0.42, 10, 8]} /></mesh>
            <mesh position={[0.4, 1.32, 0.1]} material={canvasMat} castShadow><sphereGeometry args={[0.38, 10, 8]} /></mesh>
          </group>
        ))}
        {/* Меловая доска курса облигаций */}
        <group position={[-0.5, 0, 2.2]}>
          <mesh position={[-1.1, 1.2, 0]} material={wood}><boxGeometry args={[0.12, 2.4, 0.12]} /></mesh>
          <mesh position={[1.1, 1.2, 0]} material={wood}><boxGeometry args={[0.12, 2.4, 0.12]} /></mesh>
          <mesh position={[0, 1.55, 0]} material={std({ map: marketTex, roughness: 0.85 })} castShadow>
            <boxGeometry args={[2.5, 1.85, 0.12]} />
          </mesh>
        </group>
      </group>

      {/* Лагерь беженцев: 3 палатки, костёр, бочки и стенд плакатов Зинаиды */}
      <group position={[rx, 0, rz]}>
        {[[-5, -2, 0.2], [3, 3, -0.4], [-5, 6, 0.5]].map(([tx, tz, ry], i) => (
          <group key={i} position={[tx, 0, tz]} rotation-y={ry}>
            <mesh position-y={1.05} material={canvasMat} castShadow receiveShadow>
              <coneGeometry args={[2.3, 2.2, 4]} />
            </mesh>
            <mesh position={[0, 0.7, 1.2]} material={dark}><boxGeometry args={[0.9, 1.4, 0.2]} /></mesh>
          </group>
        ))}
        {/* Костёр беженцев */}
        <group position={[0, 0, 2]}>
          <mesh position-y={0.14} rotation-x={Math.PI / 2} material={std({ color: '#4d473e', roughness: 0.95 })}>
            <torusGeometry args={[0.65, 0.16, 6, 12]} />
          </mesh>
          <mesh ref={fireRef} position-y={0.5} material={fireGlow}>
            <coneGeometry args={[0.38, 0.95, 7]} />
          </mesh>
          <pointLight position={[0, 1.2, 0]} color="#ff9238" intensity={3.2} distance={10} decay={2} />
        </group>
        {/* Щит с плакатами Зинаиды */}
        <group position={[4.5, 0, -3.5]} rotation-y={-0.35}>
          <mesh position-y={1.35} material={wood} castShadow><boxGeometry args={[3.4, 2.3, 0.14]} /></mesh>
          <mesh position={[-0.82, 1.4, 0.09]} material={std({ map: poster1, roughness: 0.8 })}><planeGeometry args={[1.2, 1.8]} /></mesh>
          <mesh position={[0.82, 1.4, 0.09]} material={std({ map: poster2, roughness: 0.8 })}><planeGeometry args={[1.2, 1.8]} /></mesh>
        </group>
      </group>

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
        <mesh position-y={1.5} material={wood} castShadow receiveShadow><boxGeometry args={[6.8, 3.0, 5.8]} /></mesh>
        <mesh position-y={3.6} rotation-y={Math.PI / 4} material={iron} castShadow><coneGeometry args={[5.4, 1.8, 4]} /></mesh>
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

// ============================================================================
// 2. РЕТРО-CRT ИНТЕРФЕЙС СОЮЗА (UnionHud)
// ============================================================================

const S_TABS: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12, borderBottom: '1px solid rgba(255,196,80,.35)', paddingBottom: 8 };
const S_CARD: CSSProperties = { border: '1px solid rgba(255,196,80,.35)', background: 'rgba(255,196,80,.05)', padding: '8px 10px', marginBottom: 8 };
const S_ROW: CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' };
const S_GRID2: CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 8 };
const S_BAR_BG: CSSProperties = { height: 8, background: 'rgba(0,0,0,.55)', border: '1px solid rgba(255,196,80,.4)', marginTop: 4 };
const S_TAG = (tone: 'good' | 'warn' | 'bad'): CSSProperties => ({
  padding: '2px 7px',
  fontSize: 11,
  border: `1px solid ${tone === 'good' ? '#7cdb4a' : tone === 'bad' ? '#ff6a4a' : '#ffc23a'}`,
  color: tone === 'good' ? '#a6f07a' : tone === 'bad' ? '#ff967a' : '#ffd86b',
  background: tone === 'good' ? 'rgba(90,180,50,.14)' : tone === 'bad' ? 'rgba(220,60,40,.15)' : 'rgba(255,196,60,.12)',
});

function buildFallbackView(): UnionView {
  const flags = net.legends.flags;
  const rep = Number(flags.union_rep ?? 0);
  const rate = calcBondRate(flags);
  const defaultClauses: R07ClauseId[] = ['shared_yasnoe', 'bonds_legal_tender', 'zhivitsa_joint_vote'];
  return {
    openTab: null,
    rep,
    repTier: unionRepTier(rep).name,
    wanted: !!flags.wanted_elevator,
    inCurfew: isUnionCurfew(net.worldTimeNow()),
    jailLeftSec: 0,
    loudspeaker: unionBroadcastLine(flags, 0),
    bondRate: rate,
    goraBondRate: rate,
    counterfeitHeat: 0,
    heistStep: 'idle',
    heistRoles: {},
    r01: {
      active: false, done: !!flags.r01_winner, winner: (flags.r01_winner as R01CandidateId) ?? null,
      daysLeft: 5, dayIndex: 1, myCandidate: null,
      scores: {
        bravina: { ...R01_CANDIDATES.bravina.baseSupport },
        gumenyuk: { ...R01_CANDIDATES.gumenyuk.baseSupport },
        gang: { ...R01_CANDIDATES.gang.baseSupport },
      },
      actionsToday: 0, postersUp: [], favorsDone: [], debateDone: false, activeDecree: null,
    },
    r03: {
      active: !!flags.r03_started, done: !!flags.r03_outcome, outcome: (flags.r03_outcome as string) ?? null,
      visibleClues: [], inspectedCount: 0, polynSuspected: false, highwayReady: false, polynCompanion: !!flags.polyn_companion,
    },
    r04: { active: false, done: !!flags.r04_border, outcome: (flags.r04_border as string) ?? null, myRole: null, stakesDone: [], currentStake: 0, detectedCheat: false },
    r05: { active: false, done: !!flags.r05_diary, outcome: (flags.r05_diary as string) ?? null, decoded: decodeAnyaPage(net.legends.tapes.found, net.legends.tapes.repaired, []) },
    r06: {
      active: false, done: !!flags.r06_outcome, outcome: (flags.r06_outcome as string) ?? null,
      myRole: null, shiftDay: 1, rule: R06_DAILY_RULES[0], travelerIndex: 0, traveler: null,
      forgedCurrent: false, hiddenSearched: false, distracted: false, score: 0, warnings: 0, escapedRefugees: 0,
    },
    r07: {
      active: false, done: !!flags.union_treaty, outcome: (flags.union_treaty as string) ?? null,
      daysLeft: 7, selectedClauses: defaultClauses, revealedRedLines: [], favors: {}, lobbied: {},
      evaluation: evaluateTreaty(defaultClauses, flags), assaultStarted: false,
    },
  };
}

export interface UnionHudProps {
  /** Необязательное состояние (если передано снаружи); иначе слушает событие 'union' комнаты */
  view?: UnionView | null;
  /** Принудительно открыть конкретную вкладку (например, при нажатии E на доске/КПП) */
  forceTab?: UnionTab | null;
  onClose?: () => void;
}

const TAB_LIST: { id: UnionTab; label: string }[] = [
  { id: 'exchange', label: 'ОБМЕННИК · R02' },
  { id: 'elections', label: 'ИЗБИРКОМ · R01' },
  { id: 'kpp', label: 'ПУЛЬТ КПП · R06' },
  { id: 'diary', label: 'ШИФР АНИ · R05' },
  { id: 'treaty', label: 'ДОГОВОР · R07' },
  { id: 'walker', label: 'ХОДОК · R03' },
  { id: 'boundary', label: 'МЕЖА · R04' },
  { id: 'laws', label: 'ЗАКОНЫ ПОСТА' },
];

export function UnionHud({ view: extView, forceTab = null, onClose }: UnionHudProps = {}) {
  const [srvView, setSrvView] = useState<UnionView | null>(null);
  const [localTab, setLocalTab] = useState<UnionTab | null>(forceTab);
  const [r01Group, setR01Group] = useState<R01VoterGroup['id']>('refugees');
  const [r01Theses, setR01Theses] = useState<R01Concern[]>(['bread', 'law', 'peace']);
  const [exWhere, setExWhere] = useState<'elevator' | 'gora'>('elevator');
  const [, bump] = useState(0);

  // Подписка на серверный пакет 'union' и периодическое обновление часов/инвентаря
  useEffect(() => {
    const t = setInterval(() => bump(n => n + 1), 300);
    let unsub: (() => void) | undefined;
    if (net.room && typeof net.room.onMessage === 'function') {
      unsub = net.room.onMessage('union', (m: UnionView) => {
        setSrvView(m);
        if (m.openTab) {
          setLocalTab(m.openTab);
          if (document.pointerLockElement) document.exitPointerLock();
        }
      });
    }
    return () => {
      clearInterval(t);
      if (typeof unsub === 'function') unsub();
    };
  }, [net.room]);

  useEffect(() => {
    if (forceTab) setLocalTab(forceTab);
  }, [forceTab]);

  const v = extView ?? srvView ?? buildFallbackView();
  const activeTab = forceTab ?? localTab ?? v.openTab;

  const cmd = (payload: Record<string, unknown>) => {
    net.legendsCmd(payload);
    sfx('ui');
  };

  const close = () => {
    setLocalTab(null);
    cmd({ do: 'union_close' });
    onClose?.();
  };

  useEffect(() => {
    if (!activeTab) return;
    const onEsc = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [activeTab]);

  if (!activeTab) return null;

  const caps = net.inv.items.caps ?? 0;
  const bonds = net.inv.items.union_bond ?? 0;
  const toggleThesis = (c: R01Concern) => {
    setR01Theses(prev => prev.includes(c) ? prev.filter(x => x !== c) : prev.length < 3 ? [...prev, c] : [...prev.slice(1), c]);
  };

  return (
    <div className="hackwrap">
      <div className="legbox" style={{ maxHeight: '88vh', overflowY: 'auto' }}>
        {/* Заголовок CRT-терминала Союза */}
        <div className="leghead">
          <b>ПОСТ № 3 «ЭЛЕВАТОР» · ТЕРМИНАЛ СОЮЗА ЮЖНЫХ ОБЩИН</b>
          <span>
            РЕПУТАЦИЯ: {v.rep} ({v.repTier.toUpperCase()}) · КРЫШКИ: {caps} · ОБЛИГАЦИИ: {bonds} · {clockLabel(net.worldTimeNow())}
          </span>
        </div>

        {/* Бегущая строка громкоговорителя / статус розыска */}
        <div className={`legnote${v.wanted ? ' bad' : ''}`} style={{ marginTop: 0, marginBottom: 10 }}>
          {v.wanted
            ? `РОЗЫСК НА ЭЛЕВАТОРЕ! ${v.jailLeftSec > 0 ? `Отбывание явки: ${v.jailLeftSec} с…` : 'Штраф крышками не принимается — оформите явку с повинной во вкладке «ЗАКОНЫ ПОСТА».'}`
            : `ГРОМКОГОВОРИТЕЛЬ: ${v.loudspeaker}`}
        </div>

        {/* Вкладки */}
        <div style={S_TABS}>
          {TAB_LIST.map(t => (
            <button
              key={t.id}
              className="pbtn"
              style={{
                marginTop: 0, padding: '4px 9px', fontSize: 12,
                background: activeTab === t.id ? 'rgba(255,196,80,.24)' : 'transparent',
                borderColor: activeTab === t.id ? 'var(--amber)' : 'rgba(255,196,80,.35)',
              }}
              onClick={() => { setLocalTab(t.id); sfx('tick'); }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* ==================== R02: ОБМЕННИК, КУРС И ОГРАБЛЕНИЕ БАНКА ==================== */}
        {activeTab === 'exchange' && (
          <div>
            <div style={S_GRID2}>
              <div style={S_CARD}>
                <div className="legtitle">БИРЖА «ДВЕ ЦЕНЫ» (КУРС 1 ОБЛИГАЦИИ)</div>
                <div style={S_ROW}>
                  <span>Элеватор (Казначейство): <b>{v.bondRate.toFixed(2)} кр.</b></span>
                  <span>Гора Мусора (с лагом): <b>{v.goraBondRate.toFixed(2)} кр.</b></span>
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12, opacity: exWhere === 'elevator' ? 1 : 0.6 }} onClick={() => setExWhere('elevator')}>[ЭЛЕВАТОР]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12, opacity: exWhere === 'gora' ? 1 : 0.6 }} onClick={() => setExWhere('gora')}>[ГОРА МУСОРА · АРБИТРАЖ]</button>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                  {[50, 100, 250].map(amt => (
                    <button key={`c${amt}`} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_exchange', dir: 'caps_to_bonds', amount: amt, where: exWhere })}>
                      [{amt} КР → ОБЛ]
                    </button>
                  ))}
                  {[50, 100, 250].map(amt => (
                    <button key={`b${amt}`} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_exchange', dir: 'bonds_to_caps', amount: amt, where: exWhere })}>
                      [{amt} ОБЛ → КР]
                    </button>
                  ))}
                </div>
              </div>

              <div style={S_CARD}>
                <div className="legtitle">СЛУХИ В БАРАХ (ДВИГАЮТ КУРС ЧЕРЕЗ 1 ДЕНЬ)</div>
                {R02_RUMORS.map(r => (
                  <div key={r.id} style={{ ...S_ROW, marginBottom: 6, fontSize: 12 }}>
                    <span><b>{r.title}</b> ({r.bar})</span>
                    <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 8px' }} onClick={() => cmd({ do: 'r02_rumor', id: r.id })}>
                      [{r.costCaps} КР]
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div style={S_GRID2}>
              <div style={S_CARD}>
                <div className="legtitle">ПУТИ ВАЛЮТНОЙ ВОЙНЫ (А · Б · В)</div>
                <div className="legacts">
                  <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r02_ruin_caps' })}>
                    [ПУТЬ А: ЗА ШПАКА — СКУПИТЬ И УТОПИТЬ 600 КРЫШЕК ГАЙКИ (+1500 ОБЛ)]
                  </button>
                  <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r02_crash_bonds' })}>
                    [ПУТЬ Б: ЗА ГАЙКУ — ОГЛАСИТЬ КНИГУ ЭМИССИИ (+1500 КР, КУРС → 0)]
                  </button>
                  <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r02_counterfeit' })}>
                    [ПУТЬ В: ПЕЧАТАТЬ ФАЛЬШИВЫЕ ОБЛИГАЦИИ (+250 ОБЛ · РОЗЫСК {v.counterfeitHeat}%)]
                  </button>
                </div>
              </div>

              <div style={S_CARD}>
                <div className="legtitle">ПУТЬ Г: ОГРАБЛЕНИЕ КАЗНАЧЕЙСТВА (ЭТАП: {v.heistStep.toUpperCase()})</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 8 }}>
                  {R02_HEIST_ROLES.map(rl => (
                    <button key={rl.id} className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 7px' }} onClick={() => cmd({ do: 'r02_heist', step: 'claim_role', role: rl.id })}>
                      {rl.name}: {v.heistRoles[rl.id] ? (net.roster.get(v.heistRoles[rl.id])?.name ?? 'ЗАНЯТ') : 'СВОБОДНО'}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_heist', step: 'scout' })}>[1. РАЗВЕДКА]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_heist', step: 'distract' })}>[2. ОТВЛЕЧЬ КАССУ]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_heist', step: 'jam_lift' })}>[3. ГЛУШИТЬ ЛИФТ]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_heist', step: 'crack_vault' })}>[4. ВСКРЫТЬ СИЛОС]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r02_heist', step: 'loot_escape', takeGold: true, takeBonds: true })}>[5. ВЫНЕСТИ ЗОЛОТО И УЙТИ НА ДРЕЗИНЕ]</button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== R01: ИЗБИРКОМ «ФАСОЛЬ В БИДОНЕ» ==================== */}
        {activeTab === 'elections' && (
          <div>
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>ВЫБОРЫ КОМЕНДАНТА · ДЕНЬ {v.r01.dayIndex} / 5 (ОСТАЛОСЬ {v.r01.daysLeft} ДН.)</b>
                <span>ДЕЙСТВИЙ СЕГОДНЯ: {v.r01.actionsToday} / 3 {v.r01.winner ? `· ПОБЕДИТЕЛЬ: ${v.r01.winner.toUpperCase()}` : ''}</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                {(['bravina', 'gumenyuk', 'gang'] as R01CandidateId[]).map(cid => (
                  <button key={cid} className="pbtn" style={{ marginTop: 0, fontSize: 12, borderColor: v.r01.myCandidate === cid ? '#7cdb4a' : undefined }} onClick={() => cmd({ do: 'r01_start', candidate: cid })}>
                    [ЗА: {R01_CANDIDATES[cid].name.toUpperCase()}]
                  </button>
                ))}
              </div>
            </div>

            <div style={S_GRID2}>
              <div style={S_CARD}>
                <div className="legtitle">ОПРОС ПО ГРУППАМ ИЗБИРАТЕЛЕЙ (120 ФАСОЛИН)</div>
                {R01_GROUPS.map(g => (
                  <div key={g.id} style={{ marginBottom: 8 }}>
                    <div style={{ ...S_ROW, fontSize: 12 }}>
                      <b>{g.name} ({g.size} чел.)</b>
                      <span>Бравина {v.r01.scores.bravina[g.id]}% · Гуменюк {v.r01.scores.gumenyuk[g.id]}% · Банда {v.r01.scores.gang[g.id]}%</span>
                    </div>
                    <div style={S_BAR_BG}>
                      <div style={{ width: `${v.r01.scores[v.r01.myCandidate ?? 'gang'][g.id]}%`, height: '100%', background: 'var(--amber)' }} />
                    </div>
                  </div>
                ))}
              </div>

              <div style={S_CARD}>
                <div className="legtitle">РЕЧЬ НА ПРОСПЕКТЕ ХАРТИИ (ВЫБЕРИТЕ 3 ТЕЗИСА)</div>
                <div style={{ display: 'flex', gap: 5, marginBottom: 6 }}>
                  {R01_GROUPS.map(g => (
                    <button key={g.id} className="pbtn" style={{ marginTop: 0, fontSize: 11, opacity: r01Group === g.id ? 1 : 0.6 }} onClick={() => setR01Group(g.id)}>
                      {g.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
                  {(Object.keys(R01_CONCERNS) as R01Concern[]).map(c => (
                    <button key={c} className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 6px', background: r01Theses.includes(c) ? 'rgba(255,196,80,.25)' : 'transparent' }} onClick={() => toggleThesis(c)}>
                      {r01Theses.includes(c) ? '✓ ' : ''}{R01_CONCERNS[c]}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'speech', group: r01Group, theses: r01Theses })}>[ВЫСТУПИТЬ С РЕЧЬЮ]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'claque' })}>[КООП: КЛАКЁР/ЛИСТОВКИ]</button>
                </div>
              </div>
            </div>

            <div style={S_CARD}>
              <div className="legtitle">ДЕЙСТВИЯ КАМПАНИИ · ДЕБАТЫ · ПОДСЧЁТ БИДОНОВ</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'posters', professional: true })}>[ПЛАКАТЫ ЗИНАИДЫ · 60]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'posters', professional: false })}>[НАРИСОВАТЬ САМИМ]</button>
                {R01_GROUPS.map(g => (
                  <button key={g.id} disabled={v.r01.favorsDone.includes(g.id)} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'canvass', group: g.id })}>
                    [ОБХОД: {g.leaderName.split(' ')[0].toUpperCase()}]
                  </button>
                ))}
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'dirt', target: 'gumenyuk' })}>[ГРЯЗЬ НА ГУМЕНЮКА]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'dirt', target: 'bravina' })}>[ГРЯЗЬ НА БРАВИНУ]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'debate' })}>[ДЕБАТЫ ДНЯ 4]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r01_act', kind: 'rig' })}>[ПОДМЕНИТЬ БИДОНЫ]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12, borderColor: '#7cdb4a' }} onClick={() => cmd({ do: 'r01_act', kind: 'tally' })}>[ПОДСЧИТАТЬ ФАСОЛЬ СЕЙЧАС]</button>
              </div>
            </div>

            {v.r01.winner === 'gang' && (
              <div style={S_CARD}>
                <div className="legtitle">УКАЗЫ КОМЕНДАНТА (БАНДА ВОЗГЛАВИЛА ЭЛЕВАТОР)</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {R01_DECREES.map(d => (
                    <button key={d.id} className="pbtn" style={{ marginTop: 0, fontSize: 12, background: v.r01.activeDecree === d.id ? 'rgba(124,219,74,.2)' : undefined }} onClick={() => cmd({ do: 'r01_act', kind: 'decree', id: d.id })}>
                      [{d.name}]
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== R06: ПУЛЬТ КПП «ВОРОТА» И ПРИЗЫВ ==================== */}
        {activeTab === 'kpp' && (
          <div>
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>СМЕНА КПП · ДЕНЬ {v.r06.shiftDay} · РОЛЬ: {(v.r06.myRole ?? 'НЕ ВЫБРАНА').toUpperCase()}</b>
                <span>ВЕРНО: {v.r06.score} · ВЫГОВОРЫ: {v.r06.warnings} · СПАСЕНО БЕЖЕНЦЕВ: {v.r06.escapedRefugees}</span>
              </div>
              <p className="legsub" style={{ marginTop: 6, marginBottom: 6 }}>
                <b>{v.r06.rule.title}:</b> {v.r06.rule.desc}
              </p>
              {!v.r06.active && !v.r06.done && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="pbtn" style={{ marginTop: 0 }} onClick={() => cmd({ do: 'r06_start', role: 'inspector' })}>[ВСТАТЬ ИНСПЕКТОРОМ КПП]</button>
                  <button className="pbtn" style={{ marginTop: 0 }} onClick={() => cmd({ do: 'r06_start', role: 'guide' })}>[СТАТЬ ПРОВОДНИКОМ БЕЖЕНЦЕВ]</button>
                </div>
              )}
            </div>

            {v.r06.traveler ? (
              <div style={S_GRID2}>
                <div style={S_CARD}>
                  <div className="legtitle">ДОСЬЕ ПУТНИКА У ШЛАГБАУМА ({v.r06.travelerIndex + 1} / 5)</div>
                  <div style={{ fontSize: 13, lineHeight: 1.55 }}>
                    <div><b>Имя:</b> {v.r06.traveler.name} ({v.r06.traveler.sex === 'm' ? 'М' : 'Ж'}, {v.r06.traveler.age} лет)</div>
                    <div><b>Откуда:</b> {v.r06.traveler.origin}</div>
                    <div><b>Документ:</b> {v.r06.traveler.docType} (до дня {v.r06.traveler.expiryDay})</div>
                    <div><b>Печать:</b> {v.r06.forgedCurrent ? 'ЧИСТАЯ (ПОДДЕЛКА ПРОВОДНИКА)' : v.r06.traveler.stampQuality === 'valid' ? 'Круглая печать СЮО' : v.r06.traveler.stampQuality === 'smudged' ? 'СМАЗАННАЯ / ПОДОЗРИТЕЛЬНАЯ' : 'ОТСУТСТВУЕТ'}</div>
                    <div><b>Груз:</b> {v.r06.traveler.cargo}</div>
                    {v.r06.traveler.hiddenCargo && <div style={{ color: '#ff967a' }}><b>ТАЙНИК:</b> {v.r06.traveler.hiddenCargo}</div>}
                    <p className="legnote">«{v.r06.traveler.story}»</p>
                  </div>
                </div>

                <div style={S_CARD}>
                  <div className="legtitle">ДЕЙСТВИЯ ИНСПЕКТОРА И ПРОВОДНИКА</div>
                  <div className="legacts">
                    <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r06_inspect', act: 'search_cart' })}>[ИНСПЕКТОР: ДОСМОТРЕТЬ ТЕЛЕГУ]</button>
                    <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r06_inspect', act: 'approve' })}>[ИНСПЕКТОР: ПОДНЯТЬ ШЛАГБАУМ — ПРОПУСТИТЬ]</button>
                    <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r06_inspect', act: 'detain' })}>[ИНСПЕКТОР: ЗАДЕРЖАТЬ / В ПРИЗЫВ]</button>
                    {v.r06.traveler.bribeBonds && (
                      <button className="pbtn" style={{ fontSize: 12 }} onClick={() => cmd({ do: 'r06_inspect', act: 'bribe' })}>[ВЗЯТЬ ВЗЯТКУ (+{v.r06.traveler.bribeBonds} ОБЛ) И ПРОПУСТИТЬ]</button>
                    )}
                    <button className="pbtn" style={{ fontSize: 12, borderColor: '#58d4ff' }} onClick={() => cmd({ do: 'r06_guide', act: 'forge' })}>[ПРОВОДНИК: ПОДДЕЛАТЬ БУМАГИ С ПЕЧАТЬЮ]</button>
                    <button className="pbtn" style={{ fontSize: 12, borderColor: '#58d4ff' }} onClick={() => cmd({ do: 'r06_guide', act: 'distract' })}>[ПРОВОДНИК: ОТВЛЕЧЬ ПОСТОВОГО]</button>
                  </div>
                </div>
              </div>
            ) : (
              <div style={S_CARD}>
                {v.r06.done ? `Смена R06 завершена. Итог: ${v.r06.outcome === 'draft_sabotaged' ? 'Призыв сорван, беженцы выведены!' : 'Призыв выполнен по уставу.'}` : 'Начните смену выше, чтобы открыть шлагбаум КПП «Ворота».'}
              </div>
            )}
          </div>
        )}

        {/* ==================== R05: ДЕШИФРАТОР ДНЕВНИКА АНИ ЗОТОВОЙ ==================== */}
        {activeTab === 'diary' && (
          <div>
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>ПОСЛЕДНЯЯ СТРАНИЦА ДНЕВНИКА АНИ ЗОТОВОЙ (КЛЮЧ: ПЛЁНКИ «ГОЛОСА МЕДНОГОРСКА»)</b>
                <span>РАСШИФРОВАНО: {v.r05.decoded.solvedCount} / {v.r05.decoded.total}</span>
              </div>
              <p className="legmanual" style={{ marginTop: 8, marginBottom: 8 }}>{v.r05.decoded.text}</p>
              {!v.r05.active && !v.r05.done && (
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r05_start' })}>[ЗАПРОСИТЬ ДОПУСК В АРХИВ ХАРТИИ]</button>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 6, marginBottom: 10 }}>
              {v.r05.decoded.tokens.map(tk => (
                <div key={tk.id} style={S_CARD}>
                  <div style={{ ...S_ROW, fontSize: 12 }}>
                    <b>ШИФР {tk.code}</b>
                    <span style={S_TAG(tk.solved ? 'good' : tk.canDecode ? 'warn' : 'bad')}>
                      {tk.solved ? 'ГОТОВО' : tk.canDecode ? 'ПЛЁНКА ЕСТЬ' : tk.needsRepair ? 'НУЖЕН РЕМОНТ' : `НЕТ ПЛЁНКИ №${tk.tapeNum}`}
                    </span>
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4 }}>{tk.tapeTitle}</div>
                  {!tk.solved && (
                    <button disabled={!tk.canDecode} className="pbtn" style={{ marginTop: 6, fontSize: 11, padding: '2px 8px' }} onClick={() => cmd({ do: 'r05_decode', tokenId: tk.id })}>
                      [СВЕРИТЬ ГОЛОС]
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div style={S_CARD}>
              <div className="legtitle">ЧТО СДЕЛАТЬ С ЗАВЕЩАНИЕМ МАТЕРИ ХАРТИИ (НУЖНО ≥ 6 ФРАГМЕНТОВ)</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button disabled={!v.r05.decoded.canDecide || v.r05.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r05_decide', choice: 'bravina' })}>[ОТДАТЬ БРАВИНОЙ И ЕФИМУ · ОТМЕНИТЬ ШТУРМ]</button>
                <button disabled={!v.r05.decoded.canDecide || v.r05.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r05_decide', choice: 'radio' })}>[ПУСТИТЬ В ЭФИР DJ ЛЁНИ]</button>
                <button disabled={!v.r05.decoded.canDecide || v.r05.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r05_decide', choice: 'gumenyuk' })}>[ОТДАТЬ ГУМЕНЮКУ · СЖЕЧЬ]</button>
                <button disabled={!v.r05.decoded.canDecide || v.r05.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r05_decide', choice: 'syndicate' })}>[ПРОДАТЬ СИНДИКАТУ · +800 КР]</button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== R07: СТОЛ ПЕРЕГОВОРОВ ПО ВОДНОМУ ДОГОВОРУ ==================== */}
        {activeTab === 'treaty' && (
          <div>
            {/* Шапка и таймер штурма Гуменюка */}
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>ВОДНЫЙ ДОГОВОР ДОЛИНЫ (ПУНКТОВ: {v.r07.evaluation.selectedCount} / {v.r07.evaluation.minClauses} · СОГЛАСНЫ: {v.r07.evaluation.agreeCount}/{v.r07.evaluation.presentCount})</b>
                <span style={S_TAG(v.r07.evaluation.assaultBlocked ? 'good' : v.r07.daysLeft <= 2 ? 'bad' : 'warn')}>
                  {v.r07.evaluation.assaultBlocked
                    ? 'ШТУРМ ГУМЕНЮКА ЗАБЛОКИРОВАН'
                    : v.r07.assaultStarted
                      ? 'ШТУРМ «ЯСНОГО» НАЧАЛСЯ!'
                      : `ДО ШТУРМА «ЯСНОГО»: ${v.r07.daysLeft} ДН.`}
                </span>
              </div>
              {!v.r07.active && !v.r07.done && (
                <button className="pbtn" style={{ marginTop: 8, fontSize: 12 }} onClick={() => cmd({ do: 'r07_start' })}>[СОЗВАТЬ ВОДНЫЙ КОНГРЕСС НА БАРЖЕ]</button>
              )}
            </div>

            {/* ВИДИМАЯ ТАБЛИЦА ВЛИЯНИЯ ФЛАГОВ МИРА */}
            <div style={S_CARD}>
              <div className="legtitle">ВЛИЯНИЕ ФЛАГОВ ДОЛИНЫ НА СТОЛ ПЕРЕГОВОРОВ</div>
              {v.r07.evaluation.modifiers.length === 0 ? (
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  Активных мировых модификаторов пока нет. Учитываются флаги: <code>izdelie_bomb</code>, <code>ark_alive</code>, <code>strela_running</code>, <code>r01_winner</code>, <code>r04_border</code>, <code>r05_diary</code>, <code>r02_outcome</code>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {v.r07.evaluation.modifiers.map((m, i) => (
                    <div key={i} style={{ ...S_ROW, fontSize: 12, padding: '3px 6px', borderLeft: '2px solid var(--amber)' }}>
                      <span><code>{m.flag}</code> · <b>{m.valueLabel}</b></span>
                      <span style={S_TAG(m.tone)}>{m.effect}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={S_GRID2}>
              {/* 12 пунктов-карт договора */}
              <div style={S_CARD}>
                <div className="legtitle">12 ПУНКТОВ ДОГОВОРА (ВЫБЕРИТЕ ≥ 9)</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {R07_CLAUSES.map(cl => {
                    const on = v.r07.selectedClauses.includes(cl.id);
                    return (
                      <button
                        key={cl.id}
                        className={`pwrnode${on ? ' on' : ''}`}
                        style={{ padding: '5px 8px' }}
                        onClick={() => cmd({ do: 'r07_toggle', clauseId: cl.id })}
                      >
                        <span>{on ? '☑ ' : '☐ '}<b>{cl.title}</b></span>
                        <span style={{ fontSize: 11, opacity: 0.8 }}>{cl.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6 делегаций за столом */}
              <div style={S_CARD}>
                <div className="legtitle">ДЕЛЕГАЦИИ ЗА СТОЛОМ</div>
                {R07_DELEGATIONS.map(d => {
                  const st = v.r07.evaluation.delegations[d.id];
                  const tone = st.stance === 'agree' ? 'good' : st.stance === 'walkout' ? 'bad' : 'warn';
                  const revealed = v.r07.revealedRedLines.includes(d.id);
                  return (
                    <div key={d.id} style={{ ...S_CARD, marginBottom: 6 }}>
                      <div style={S_ROW}>
                        <b>{d.name}</b>
                        <span style={S_TAG(tone)}>
                          {st.stance === 'absent' ? 'ОТСУТСТВУЕТ' : st.stance === 'agree' ? 'СОГЛАСНЫ' : st.stance === 'walkout' ? 'ВСТАЮТ ИЗ-ЗА СТОЛА' : 'ДУМАЮТ'}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, opacity: 0.8, marginTop: 2 }}>{d.leader} · выполнено желаний: {st.wantsMet}/{d.wants.length}</div>
                      {revealed && (
                        <div style={{ fontSize: 11, color: '#ff9a7a', marginTop: 3 }}>
                          Красная линия: {d.redLines.map(id => R07_CLAUSES.find(c => c.id === id)?.title ?? id).join(', ')}
                        </div>
                      )}
                      {st.present && (
                        <div style={{ display: 'flex', gap: 5, marginTop: 6 }}>
                          <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 7px' }} onClick={() => cmd({ do: 'r07_lobby', delId: d.id })}>[УЗНАТЬ ЛИНИИ]</button>
                          <button disabled={!!v.r07.favors[d.id]} className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 7px' }} onClick={() => cmd({ do: 'r07_favor', delId: d.id })}>
                            [УСЛУГА · {d.favorCostCaps}]
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Подписание договора или разрешение штурма */}
            <div style={S_CARD}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                <button disabled={!v.r07.evaluation.canSignFull || v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12, borderColor: '#7cdb4a' }} onClick={() => cmd({ do: 'r07_sign', partial: false })}>
                  [ПОДПИСАТЬ ОБЩИЙ ВОДНЫЙ ДОГОВОР]
                </button>
                <button disabled={!v.r07.evaluation.canSignPartial || v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_sign', partial: true })}>
                  [ПОДПИСАТЬ ЧАСТИЧНЫЙ ДОГОВОР]
                </button>
                <button disabled={v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_expose' })}>
                  [РАСКРЫТЬ ПРИКАЗ СОВЕТА / ПЛАН ШТУРМА]
                </button>
                <button disabled={v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_assault', choice: 'mutiny' })}>
                  [ОСТАНОВИТЬ ШТУРМ ИЗНУТРИ (ПОЛЫНЬ/ЮРКО)]
                </button>
                <button disabled={v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_assault', choice: 'defend_dam' })}>
                  [ОТБИТЬ ШТУРМ С ДОЛИНОЙ]
                </button>
                <button disabled={v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_assault', choice: 'aid_union' })}>
                  [ПОМОЧЬ СОЮЗУ ВЗЯТЬ ПЛОТИНУ]
                </button>
                <button disabled={v.r07.done} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r07_assault', choice: 'force_withdraw' })}>
                  [ВЫНУДИТЬ СОЮЗ УЙТИ (КРАХ R02)]
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== R03: СЛЕДОПЫТ И ПОГОНЯ ПО ШОССЕ ==================== */}
        {activeTab === 'walker' && (
          <div>
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>R03 «ХОДОК» · ПОГОНЯ ЗА ДЕЗЕРТИРОМ ЮРКО</b>
                <span>ИЗУЧЕНО СЛЕДОВ: {v.r03.inspectedCount} · {v.r03.polynSuspected ? 'ПОЛЫНЬ РАСКРЫТА!' : 'СЛЕД ВЕДЁТ К ШОССЕ № 7'}</span>
              </div>
              {!v.r03.active && !v.r03.done && (
                <button className="pbtn" style={{ marginTop: 8, fontSize: 12 }} onClick={() => cmd({ do: 'r03_start' })}>[ВЫЙТИ НА СЛЕД С ПОЛЫНЬЮ]</button>
              )}
            </div>
            <div style={S_GRID2}>
              {v.r03.visibleClues.map(c => (
                <div key={c.id} style={S_CARD}>
                  <div style={S_ROW}>
                    <b>{c.title}</b>
                    <span style={S_TAG(c.inspected ? 'good' : c.stale ? 'bad' : 'warn')}>{c.inspected ? 'ИЗУЧЕН' : c.stale ? 'СТЁРЛОСЬ' : 'СВЕЖИЙ'}</span>
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>{c.inspected ? c.trait : `Координаты: (${c.x}, ${c.z})`}</div>
                  {!c.inspected && (
                    <button className="pbtn" style={{ marginTop: 6, fontSize: 11 }} onClick={() => cmd({ do: 'r03_clue', id: c.id })}>[ОСМОТРЕТЬ ПРИЗНАК]</button>
                  )}
                </div>
              ))}
            </div>
            {v.r03.highwayReady && !v.r03.done && (
              <div style={S_CARD}>
                <div className="legtitle">РАЗВЯЗКА НА ШОССЕ № 7 И У ПЕЩЕРЫ ЮРКО</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r03_resolve', choice: 'release' })}>[ПРОВЕСТИ ЮРКО НА ЮГ (ПОЛЫНЬ — СПУТНИЦА)]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r03_resolve', choice: 'bravina' })}>[ДОСТАВИТЬ ЮРКО К БРАВИНОЙ СВИДЕТЕЛЕМ]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r03_resolve', choice: 'return' })}>[ВЕРНУТЬ ЮРКО ГУМЕНЮКУ (+ПРОПУСК ОФИЦЕРА)]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r03_resolve', choice: 'betray_polyn' })}>[СДАТЬ ПОЛЫНЬ ГУМЕНЮКУ]</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== R04: МЕЖЕВАНИЕ ВДВОЁМ «МЕЖА» ==================== */}
        {activeTab === 'boundary' && (
          <div>
            <div style={S_CARD}>
              <div style={S_ROW}>
                <b>R04 «МЕЖА» · НАДЕЛ № 117 У СУХОГО КЛЮЧА</b>
                <span>РОЛЬ: {(v.r04.myRole ?? 'НЕ ВЫБРАНА').toUpperCase()} · ТОЧЕК: {v.r04.stakesDone.length} / {R04_STAKES.length}</span>
              </div>
              {!v.r04.active && !v.r04.done && (
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r04_start', role: 'rod' })}>[ВЗЯТЬ РЕЙКУ]</button>
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r04_start', role: 'theodolite' })}>[ВСТАТЬ ЗА ТЕОДОЛИТ]</button>
                </div>
              )}
            </div>
            <div style={S_GRID2}>
              {R04_STAKES.map(st => {
                const done = v.r04.stakesDone.includes(st.id);
                return (
                  <div key={st.id} style={S_CARD}>
                    <div style={S_ROW}>
                      <b>{st.name}</b>
                      <span style={S_TAG(done ? 'good' : 'warn')}>{done ? 'СНЯТО' : `${st.trueAngle}° / ${st.trueDist}м`}</span>
                    </div>
                    <div style={{ fontSize: 11, opacity: 0.8 }}>{st.landmark}</div>
                    {!done && v.r04.active && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 6px' }} onClick={() => cmd({ do: 'r04_rod', stakeId: st.id, bias: -1 })}>[СДВИГ: СУХОЙ КЛЮЧ]</button>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 6px' }} onClick={() => cmd({ do: 'r04_rod', stakeId: st.id, bias: 0 })}>[ЧЕСТНО]</button>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 6px' }} onClick={() => cmd({ do: 'r04_rod', stakeId: st.id, bias: 1 })}>[СДВИГ: ГРЕЧКО]</button>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 11, padding: '2px 6px' }} onClick={() => cmd({ do: 'r04_sight', stakeId: st.id })}>[СНЯТЬ ОТСЧЁТ]</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {v.r04.active && (
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r04_finish', refuse: false })}>[ПОДПИСАТЬ ИТОГОВУЮ КАРТУ МЕЖИ]</button>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'r04_finish', refuse: true })}>[ОТКАЗАТЬСЯ ОТ СПОРА]</button>
              </div>
            )}
          </div>
        )}

        {/* ==================== ЗАКОНЫ ПОСТА, ФОТОБУДКА И ЯВКА ==================== */}
        {activeTab === 'laws' && (
          <div>
            <div style={S_GRID2}>
              {UNION_LAWS.map(law => (
                <div key={law.id} style={S_CARD}>
                  <div className="legtitle">{law.title.toUpperCase()}</div>
                  <div style={{ fontSize: 12, opacity: 0.9 }}>{law.desc}</div>
                </div>
              ))}
            </div>
            <div style={S_CARD}>
              <div className="legtitle">СЛУЖБЫ ПОСТА «ЭЛЕВАТОР»</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'union_photo' })}>[ФОТОБУДКА: ПРОПУСК ВРЕМЕННОГО ЖИТЕЛЯ И ФОТО]</button>
                <button disabled={!v.wanted} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'union_surrender' })}>[ЯВКА С ПОВИННОЙ (ОТСИДЕТЬ 60 С ВМЕСТО ШТРАФА)]</button>
                <button disabled={!v.wanted} className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => cmd({ do: 'union_vouch' })}>[ПОРУЧИТЕЛЬСТВО ГРАЖДАНИНА / КРАСНОРЕЧИЕ 55]</button>
              </div>
            </div>
          </div>
        )}

        {/* Нижняя строка */}
        <div className="legfoot">
          <span>ХАРТИЯ СЮО: «ВОДА — ОБЩАЯ. ГОЛОС — У КАЖДОГО» · {v.inCurfew ? 'КОМЕНДАНТСКИЙ ЧАС 22:00–06:00' : 'ДНЕВНОЙ РЕЖИМ'}</span>
          <button className="pbtn" onClick={close}>[ЗАКРЫТЬ · ESC]</button>
        </div>
      </div>
    </div>
  );
}
