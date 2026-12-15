// Интерьеры 11 домов персонажей (M6.5 П14) и карта Евсея в Ржавом Броде (П13):
// 1) HomesInteriors3D() — скрываемые полные крыши, внутренние перегородки и лестницы, пропы Poly Haven (Inst) +
//    ретро-атомные PBR-пропы 50-х (холодильник с круглыми углами, ламповый приёмник, проигрыватель, автомат газировки,
//    кровати, шкафы, колокольчики, самовар из гильзы, кресло-трон), интерактивные тайники по Восприятию и
//    живая карта Евсея на стене Брода с цветными булавками открытых флагов мира!
// 2) HomesHud() — компактные CRT-окна осмотра карты Евсея (вся долина по флагам + открытия/слухи) и
//    обыска хозяйских сундуков/тайников, плюс ненавязчивый индикатор при входе в дом.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ITEMS, levelAt } from '@db/shared';
import {
  CHARACTER_HOMES,
  EVSEY_DISCOVERIES,
  EVSEY_RUMORS,
  HOMES_ITEMS,
  OWNER_CONTAINERS,
  buildEvseyMap,
  containerById,
  homeAt,
  type CharacterHome,
  type EvseyMapPinView,
  type HomeProp,
  type MsgHomesView,
  type OwnerContainer,
} from '../../../packages/shared/src/legends/homes.ts';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { Inst, Sign, type P } from './Surface';
import { sfx } from './sfx';
import { useHero } from './hero';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

// ——— Локальный мост между HomesInteriors3D, HomesHud и сервером ———

const homesStore = {
  view: null as MsgHomesView | null,
  localPanel: null as MsgHomesView['openPanel'],
  version: 0,
  boundRoom: null as unknown,
};

function notifyHomes() {
  homesStore.version++;
  window.dispatchEvent(new Event('db:homes-update'));
}

/** Программно открыть CRT-окно карты Евсея или конкретного хозяйского сундука */
export function openHomesPanel(panel: MsgHomesView['openPanel']) {
  homesStore.localPanel = panel;
  if (panel?.kind === 'map') net.legendsCmd({ do: 'homes_open_map' });
  else if (panel?.kind === 'container') net.legendsCmd({ do: 'homes_open_box', id: panel.containerId });
  else net.legendsCmd({ do: 'homes_close' });
  if (panel && document.pointerLockElement) document.exitPointerLock();
  notifyHomes();
}

function bindHomesRoomListener() {
  const room = net.room;
  if (!room || homesStore.boundRoom === room) return;
  homesStore.boundRoom = room;
  room.onMessage('homes', (m: MsgHomesView) => {
    homesStore.view = m;
    homesStore.localPanel = m.openPanel;
    if (m.openPanel && document.pointerLockElement) document.exitPointerLock();
    notifyHomes();
  });
}

// ============================================================================
// 1. ПРОЦЕДУРНЫЕ ТЕКСТУРЫ И РЕТРО-АТОМНЫЕ 50-Х PBR-ПРОПЫ
// ============================================================================

function makeWantedTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#4e3c2a';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#291d14';
  g.lineWidth = 10;
  g.strokeRect(5, 5, 502, 310);
  g.fillStyle = '#e6d8b5';
  g.font = '700 32px Oswald, Arial Narrow, sans-serif';
  g.textAlign = 'center';
  g.fillText('РАЗЫСКИВАЮТСЯ · ИЗДЕЛИЕ', 256, 44);
  const posters = [
    [40, 68, 'КОРОЛЬ ПОКРЫШЕК', '300 КР'],
    [192, 68, 'ХМЫРЬ', '150 КР'],
    [344, 68, 'НОЧНОЙ ВОР', '120 КР'],
  ] as const;
  for (const [x, y, name, bounty] of posters) {
    g.fillStyle = '#d9caa0';
    g.fillRect(x, y, 128, 210);
    g.strokeStyle = '#3a2c1e';
    g.lineWidth = 2;
    g.strokeRect(x + 8, y + 32, 112, 112);
    g.fillStyle = '#4a3d2e';
    g.beginPath();
    g.arc(x + 64, y + 76, 24, 0, Math.PI * 2);
    g.fill();
    g.fillRect(x + 36, y + 104, 56, 36);
    g.fillStyle = '#211912';
    g.font = '700 13px monospace';
    g.fillText(name, x + 64, y + 168);
    g.fillStyle = '#8b2419';
    g.font = '700 16px monospace';
    g.fillText(bounty, x + 64, y + 194);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePostWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#34475a';
  g.fillRect(0, 0, 512, 320);
  g.fillStyle = '#d9caa0';
  g.font = '700 22px Oswald, sans-serif';
  g.textAlign = 'center';
  g.fillText('ПОЧТА МЕДНОГОРСК-7 · ДО ВОСТРЕБОВАНИЯ (200)', 256, 26);
  const cols = 16;
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = 14 + col * 30;
      const y = 42 + r * 33;
      g.fillStyle = (r + col) % 5 === 0 ? '#5c5240' : '#232c35';
      g.fillRect(x, y, 25, 27);
      g.strokeStyle = '#9aa8b4';
      g.lineWidth = 1;
      g.strokeRect(x, y, 25, 27);
      g.fillStyle = '#d4b45c';
      g.fillRect(x + 18, y + 11, 4, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSchoolBoardTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#23382c';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#6c4d32';
  g.lineWidth = 12;
  g.strokeRect(6, 6, 500, 244);
  g.fillStyle = 'rgba(235, 240, 226, 0.85)';
  g.font = '600 22px monospace';
  g.fillText('МЕДНОГОРСК-7 · 23.10.2077', 28, 48);
  g.font = '18px monospace';
  g.fillText('«СОЛНЦЕ-2» — 400 В · ПЛЁНКИ ЗОТОВА (12)', 28, 86);
  g.fillText('41 СЕКУНДА · «НЕ БОЙТЕСЬ ЕГО»', 28, 122);
  g.strokeStyle = 'rgba(230, 224, 180, 0.65)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(385, 165, 48, 0, Math.PI * 2);
  g.stroke();
  g.fillText('ЧАША', 358, 171);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEvseyMapTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const g = c.getContext('2d')!;
  // Состаренная бумага ватмана
  g.fillStyle = '#cbb78d';
  g.fillRect(0, 0, 1024, 640);
  // Сетка координат
  g.strokeStyle = 'rgba(65, 52, 34, 0.22)';
  g.lineWidth = 1;
  for (let x = 64; x < 1024; x += 64) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 640); g.stroke();
  }
  for (let y = 64; y < 640; y += 64) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke();
  }
  // Река Медянка
  g.fillStyle = 'rgba(66, 118, 134, 0.45)';
  g.fillRect(0, 88, 1024, 62);
  g.fillStyle = '#2f4b54';
  g.font = 'italic 22px serif';
  g.fillText('р. МЕДЯНКА', 640, 126);
  // Шоссе №7 и дороги
  g.strokeStyle = '#5a432b';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(450, 620); g.lineTo(455, 380); g.lineTo(450, 110);
  g.stroke();
  g.setLineDash([12, 8]);
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(450, 480); g.lineTo(145, 520); g.lineTo(145, 320);
  g.moveTo(455, 380); g.lineTo(595, 285); g.lineTo(840, 420);
  g.stroke();
  g.setLineDash([]);
  // Заголовок Евсея
  g.fillStyle = '#2d2114';
  g.font = '700 32px Oswald, sans-serif';
  g.fillText('КАРТА ДОЛИНЫ ЕВСЕЯ · СТАРЫЕ И НОВЫЕ ИМЕНА', 34, 48);
  g.strokeStyle = '#3b2b1a';
  g.lineWidth = 8;
  g.strokeRect(10, 10, 1004, 620);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Довоенный холодильник 50-х с закруглёнными углами (вопрос владельцу #8 — многодетальный PBR) */
function RetroFridge50s({ x, z, y = 0, rot = 0 }: { x: number; z: number; y?: number; rot?: number }) {
  const enamel = useMemo(() => pbr('painted_metal_shutter', 2, { color: '#cbe0d4', metal: 0.25, rough: 0.35 }), []);
  const chrome = useMemo(() => std({ color: '#d4dcd8', metalness: 0.9, roughness: 0.2 }), []);
  const dark = useMemo(() => std({ color: '#222624', roughness: 0.9 }), []);
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      {/* Основной корпус */}
      <mesh position={[0, 0.84, 0]} material={enamel} castShadow receiveShadow><boxGeometry args={[0.78, 1.56, 0.68]} /></mesh>
      {/* Закруглённый верх (купол 50-х) */}
      <mesh position={[0, 1.62, 0]} rotation-z={Math.PI / 2} material={enamel} castShadow><cylinderGeometry args={[0.34, 0.34, 0.78, 16, 1, false, 0, Math.PI]} /></mesh>
      {/* Ножки */}
      {[[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.25], [0.3, 0.25]].map(([nx, nz], i) => (
        <mesh key={i} position={[nx, 0.04, nz]} material={dark}><boxGeometry args={[0.08, 0.08, 0.08]} /></mesh>
      ))}
      {/* Хромированная горизонтальная вставка и массивная ручка 50-х */}
      <mesh position={[0, 1.38, 0.35]} material={chrome}><boxGeometry args={[0.62, 0.04, 0.03]} /></mesh>
      <mesh position={[-0.28, 1.02, 0.37]} material={chrome}><boxGeometry args={[0.04, 0.34, 0.05]} /></mesh>
      <mesh position={[0, 0.18, 0.345]} material={dark}><boxGeometry args={[0.62, 0.14, 0.02]} /></mesh>
    </group>
  );
}

/** Пузатый ламповый радиоприёмник 50-х с янтарной шкалой */
function TubeRadio50s({ x, z, y = 0, rot = 0 }: { x: number; z: number; y?: number; rot?: number }) {
  const wood = useMemo(() => pbr('weathered_planks', 1, { color: '#7a4a2a' }), []);
  const dial = useMemo(() => std({ color: '#ffdf8c', emissive: '#ff9d2b', emissiveIntensity: 1.4 }), []);
  const cloth = useMemo(() => std({ color: '#a89674', roughness: 0.95 }), []);
  const knob = useMemo(() => std({ color: '#1b1612', roughness: 0.4 }), []);
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position={[0, 0.16, 0]} material={wood} castShadow><boxGeometry args={[0.46, 0.3, 0.24]} /></mesh>
      <mesh position={[0, 0.22, 0.125]} material={dial}><planeGeometry args={[0.34, 0.07]} /></mesh>
      <mesh position={[0, 0.11, 0.124]} material={cloth}><planeGeometry args={[0.34, 0.1]} /></mesh>
      {[-0.14, 0.14].map((kx, i) => (
        <mesh key={i} position={[kx, 0.05, 0.13]} rotation-x={Math.PI / 2} material={knob}><cylinderGeometry args={[0.025, 0.025, 0.03, 10]} /></mesh>
      ))}
    </group>
  );
}

/** Довоенный проигрыватель с вращающейся пластинкой */
function Turntable50s({ x, z, y = 0, rot = 0 }: { x: number; z: number; y?: number; rot?: number }) {
  const wood = useMemo(() => pbr('weathered_planks', 1, { color: '#5c3820' }), []);
  const vinyl = useMemo(() => std({ color: '#121212', metalness: 0.25, roughness: 0.25 }), []);
  const label = useMemo(() => std({ color: '#c8422a', roughness: 0.6 }), []);
  const chrome = useMemo(() => std({ color: '#cfd4d0', metalness: 0.85, roughness: 0.25 }), []);
  const discRef = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (discRef.current) discRef.current.rotation.y += dt * 1.8;
  });
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position={[0, 0.07, 0]} material={wood} castShadow><boxGeometry args={[0.48, 0.14, 0.4]} /></mesh>
      <group ref={discRef} position={[-0.03, 0.15, 0]}>
        <mesh material={vinyl}><cylinderGeometry args={[0.16, 0.16, 0.012, 24]} /></mesh>
        <mesh position={[0, 0.008, 0]} material={label}><cylinderGeometry args={[0.055, 0.055, 0.005, 16]} /></mesh>
      </group>
      {/* Тонарм */}
      <mesh position={[0.17, 0.17, -0.1]} material={chrome}><cylinderGeometry args={[0.022, 0.025, 0.05, 10]} /></mesh>
      <mesh position={[0.1, 0.19, -0.02]} rotation={[0, 0.45, Math.PI / 2]} material={chrome}><cylinderGeometry args={[0.006, 0.006, 0.22, 6]} /></mesh>
    </group>
  );
}

/** Автомат Ядер-Колы 50-х (сломанный, в баре Варвары и на Колесе) */
function ColaMachine50s({ x, z, y = 0, rot = 0 }: { x: number; z: number; y?: number; rot?: number }) {
  const red = useMemo(() => pbr('painted_metal_shutter', 2, { color: '#a82c22', metal: 0.35 }), []);
  const cream = useMemo(() => pbr('painted_metal_shutter', 2, { color: '#dfd3b5', metal: 0.2 }), []);
  const glow = useMemo(() => std({ color: '#ffecd0', emissive: '#ff7034', emissiveIntensity: 0.9 }), []);
  const dark = useMemo(() => std({ color: '#141210', roughness: 0.9 }), []);
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position={[0, 0.92, 0]} material={red} castShadow receiveShadow><boxGeometry args={[0.92, 1.84, 0.72]} /></mesh>
      <mesh position={[0, 1.86, 0]} rotation-z={Math.PI / 2} material={red} castShadow><cylinderGeometry args={[0.36, 0.36, 0.92, 14, 1, false, 0, Math.PI]} /></mesh>
      <mesh position={[0, 1.48, 0.365]} material={glow}><planeGeometry args={[0.72, 0.34]} /></mesh>
      <mesh position={[-0.18, 0.78, 0.365]} material={cream}><boxGeometry args={[0.38, 0.74, 0.02]} /></mesh>
      <mesh position={[0.24, 0.56, 0.365]} material={dark}><boxGeometry args={[0.28, 0.32, 0.04]} /></mesh>
    </group>
  );
}

/** Кровать с металлической спинкой, матрасом и одеялом */
function IronBed50s({ x, z, y = 0, rot = 0, scale = 1 }: { x: number; z: number; y?: number; rot?: number; scale?: number }) {
  const metal = useMemo(() => pbr('rusty_metal_02', 2, { metal: 0.6 }), []);
  const blanket = useMemo(() => std({ color: '#5c6652', roughness: 0.95 }), []);
  const pillow = useMemo(() => std({ color: '#d8ceb4', roughness: 0.95 }), []);
  return (
    <group position={[x, y, z]} rotation-y={rot} scale={scale}>
      <mesh position={[0, 0.36, 0]} material={metal} castShadow><boxGeometry args={[1.05, 0.1, 2.02]} /></mesh>
      <mesh position={[0, 0.52, 0]} material={blanket} castShadow receiveShadow><boxGeometry args={[0.98, 0.24, 1.92]} /></mesh>
      <mesh position={[0, 0.68, -0.7]} material={pillow} castShadow><boxGeometry args={[0.72, 0.14, 0.36]} /></mesh>
      <mesh position={[0, 0.58, -1.0]} material={metal} castShadow><boxGeometry args={[1.06, 1.15, 0.06]} /></mesh>
      <mesh position={[0, 0.42, 1.0]} material={metal} castShadow><boxGeometry args={[1.06, 0.84, 0.06]} /></mesh>
    </group>
  );
}

/** Шкаф 50-х с дверцами */
function Wardrobe50s({ x, z, y = 0, rot = 0 }: { x: number; z: number; y?: number; rot?: number }) {
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#705238' }), []);
  const brass = useMemo(() => std({ color: '#c9a227', metalness: 0.8, roughness: 0.3 }), []);
  return (
    <group position={[x, y, z]} rotation-y={rot}>
      <mesh position={[0, 1.0, 0]} material={wood} castShadow receiveShadow><boxGeometry args={[1.18, 2.0, 0.56]} /></mesh>
      <mesh position={[-0.08, 1.02, 0.29]} material={brass}><boxGeometry args={[0.03, 0.16, 0.03]} /></mesh>
      <mesh position={[0.08, 1.02, 0.29]} material={brass}><boxGeometry args={[0.03, 0.16, 0.03]} /></mesh>
    </group>
  );
}

/** Печка-буржуйка с тлеющей дверцей */
function WoodStove({ x, z, y = 0 }: { x: number; z: number; y?: number }) {
  const iron = useMemo(() => pbr('rusty_metal_02', 2, { color: '#3b3732', metal: 0.7 }), []);
  const ember = useMemo(() => std({ color: '#ff7028', emissive: '#ff4810', emissiveIntensity: 1.5 }), []);
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.52, 0]} material={iron} castShadow><cylinderGeometry args={[0.28, 0.3, 0.82, 14]} /></mesh>
      <mesh position={[0, 1.65, 0]} material={iron} castShadow><cylinderGeometry args={[0.08, 0.08, 1.7, 10]} /></mesh>
      <mesh position={[0, 0.45, 0.28]} material={ember}><planeGeometry args={[0.18, 0.14]} /></mesh>
    </group>
  );
}

/** Стена жестяных колокольчиков Сторожей Тишины (инстансы/группа, качаются на ветру) */
function BellsWall({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  const tin = useMemo(() => std({ color: '#9c9484', metalness: 0.7, roughness: 0.4 }), []);
  const wood = useMemo(() => pbr('weathered_planks', 2), []);
  const grp = useRef<THREE.Group>(null!);
  useFrame(({ clock }) => {
    if (!grp.current) return;
    const t = clock.elapsedTime;
    grp.current.children.forEach((c, i) => {
      c.rotation.z = Math.sin(t * 2.2 + i * 0.9) * 0.14;
    });
  });
  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      <mesh position={[0, 1.8, 0]} material={wood}><boxGeometry args={[2.8, 0.08, 0.08]} /></mesh>
      <group ref={grp}>
        {Array.from({ length: 12 }, (_, i) => {
          const ox = -1.2 + (i % 6) * 0.48;
          const oy = i < 6 ? 1.55 : 1.18;
          return (
            <mesh key={i} position={[ox, oy, 0.05]} material={tin} castShadow>
              <cylinderGeometry args={[0.03, 0.065, 0.14, 8]} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

/** Алтарь со свечами в банках (мерцающий свет) */
function CandlesAltar({ x, z }: { x: number; z: number }) {
  const stone = useMemo(() => pbr('cracked_concrete_wall', 2), []);
  const wax = useMemo(() => std({ color: '#ebe2ca', roughness: 0.85 }), []);
  const flame = useMemo(() => std({ color: '#fff0b8', emissive: '#ffaa30', emissiveIntensity: 2.6 }), []);
  const pts = [[-0.45, -0.15], [-0.2, 0.12], [0, 0], [0.22, -0.1], [0.42, 0.1], [-0.1, -0.18]] as const;
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.35, 0]} material={stone} castShadow receiveShadow><boxGeometry args={[1.2, 0.7, 0.6]} /></mesh>
      {pts.map(([cx, cz], i) => (
        <group key={i} position={[cx, 0.7, cz]}>
          <mesh position={[0, 0.08 + (i % 3) * 0.04, 0]} material={wax}><cylinderGeometry args={[0.035, 0.038, 0.16 + (i % 3) * 0.08, 8]} /></mesh>
          <mesh position={[0, 0.19 + (i % 3) * 0.08, 0]} material={flame}><coneGeometry args={[0.02, 0.06, 6]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Живая настенная карта Евсея в Ржавом Броде: цветные булавки обновляются по флагам мира! */
function EvseyWallMap({ x, z, rot = 0 }: { x: number; z: number; rot?: number }) {
  const mapTex = useMemo(makeEvseyMapTexture, []);
  const frameMat = useMemo(() => pbr('weathered_planks', 2, { color: '#5c422a' }), []);
  const [, force] = useState(0);
  const ver = useRef(-1);

  useFrame(() => {
    const v = net.legendsVersion + net.questVersion + homesStore.version;
    if (v !== ver.current) {
      ver.current = v;
      force((n) => n + 1);
    }
  });

  const pins = buildEvseyMap(net.legends.flags, net.quest.flags);
  const W = 2.8;
  const H = 1.75;

  return (
    <group position={[x, 0, z]} rotation-y={rot}>
      {/* Стойки и рама щита */}
      <mesh position={[-W / 2 - 0.06, 1.3, 0]} material={frameMat} castShadow><boxGeometry args={[0.1, 2.6, 0.1]} /></mesh>
      <mesh position={[W / 2 + 0.06, 1.3, 0]} material={frameMat} castShadow><boxGeometry args={[0.1, 2.6, 0.1]} /></mesh>
      <mesh position={[0, 1.55, 0]} material={frameMat} castShadow><boxGeometry args={[W + 0.14, H + 0.14, 0.07]} /></mesh>
      {/* Полотно карты */}
      <mesh position={[0, 1.55, 0.045]}>
        <planeGeometry args={[W, H]} />
        <meshStandardMaterial map={mapTex} roughness={0.85} />
      </mesh>
      {/* Цветные 3D булавки-флажки по флагам мира */}
      {pins.map((p) => {
        const px = (p.mx - 0.5) * (W - 0.24);
        const py = 1.55 + (0.5 - p.mz) * (H - 0.24);
        return (
          <group key={p.id} position={[px, py, 0.07]}>
            <mesh rotation-x={Math.PI / 2}>
              <cylinderGeometry args={[0.008, 0.008, 0.08, 6]} />
              <meshStandardMaterial color="#d4d4d4" metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0, 0.045]}>
              <sphereGeometry args={[p.active ? 0.045 : 0.03, 10, 8]} />
              <meshStandardMaterial
                color={p.color}
                emissive={p.color}
                emissiveIntensity={p.active ? 1.8 : 0.25}
                roughness={0.35}
              />
            </mesh>
          </group>
        );
      })}
      <Sign text="КАРТА ЕВСЕЯ" sub="открытия · слухи · флаги долины" pos={[0, 2.62, 0.05]} w={2.4} color="#281d10" bg="#d9c698" />
    </group>
  );
}

/** Отрисовка отдельного процедурного пропа 50-х */
function ProceduralProp({ prop }: { prop: HomeProp }) {
  const y = prop.y ?? 0;
  const rot = prop.rot ?? 0;
  const scale = prop.scale ?? 1;
  const wantedTex = useMemo(() => (prop.model === 'wanted_board' ? makeWantedTexture() : null), [prop.model]);
  const postTex = useMemo(() => (prop.model === 'post_wall' ? makePostWallTexture() : null), [prop.model]);
  const schoolTex = useMemo(() => (prop.model === 'school_board' ? makeSchoolBoardTexture() : null), [prop.model]);
  const wood = useMemo(() => pbr('weathered_planks', 2), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2, { metal: 0.65 }), []);
  const brass = useMemo(() => std({ color: '#d4a63a', metalness: 0.82, roughness: 0.28 }), []);
  const leather = useMemo(() => std({ color: '#6b3622', roughness: 0.8 }), []);

  switch (prop.model) {
    case 'retro_fridge':
      return <RetroFridge50s x={prop.x} z={prop.z} y={y} rot={rot} />;
    case 'tube_radio_50s':
      return <TubeRadio50s x={prop.x} z={prop.z} y={y} rot={rot} />;
    case 'turntable':
      return <Turntable50s x={prop.x} z={prop.z} y={y} rot={rot} />;
    case 'cola_machine':
      return <ColaMachine50s x={prop.x} z={prop.z} y={y} rot={rot} />;
    case 'iron_bed':
      return <IronBed50s x={prop.x} z={prop.z} y={y} rot={rot} scale={scale} />;
    case 'wardrobe_50s':
      return <Wardrobe50s x={prop.x} z={prop.z} y={y} rot={rot} />;
    case 'wood_stove':
      return <WoodStove x={prop.x} z={prop.z} y={y} />;
    case 'bells_wall':
      return <BellsWall x={prop.x} z={prop.z} rot={rot} />;
    case 'candles_altar':
      return <CandlesAltar x={prop.x} z={prop.z} />;
    case 'evsey_map_wall':
      return <EvseyWallMap x={prop.x} z={prop.z} rot={rot} />;
    case 'wanted_board':
      return (
        <mesh position={[prop.x, 1.65, prop.z]} rotation-y={rot} castShadow>
          <boxGeometry args={[1.9, 1.15, 0.06]} />
          <meshStandardMaterial map={wantedTex!} roughness={0.85} />
        </mesh>
      );
    case 'post_wall':
      return (
        <mesh position={[prop.x, 1.45, prop.z]} rotation-y={rot} castShadow>
          <boxGeometry args={[3.4, 2.1, 0.22]} />
          <meshStandardMaterial map={postTex!} roughness={0.75} />
        </mesh>
      );
    case 'school_board':
      return (
        <mesh position={[prop.x, 1.5, prop.z]} rotation-y={rot} castShadow>
          <boxGeometry args={[2.5, 1.25, 0.07]} />
          <meshStandardMaterial map={schoolTex!} roughness={0.85} />
        </mesh>
      );
    case 'hammock':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh rotation-z={0.04} castShadow><boxGeometry args={[2.1, 0.08, 0.85]} /><meshStandardMaterial color="#8c7a5a" roughness={0.95} /></mesh>
        </group>
      );
    case 'strela_model':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh material={rust} castShadow><boxGeometry args={[1.2, 0.28, 0.34]} /></mesh>
          <mesh position={[0, 0.3, 0]} material={brass}><cylinderGeometry args={[0.01, 0.01, 0.6, 6]} /></mesh>
        </group>
      );
    case 'primus_kettle':
      return (
        <group position={[prop.x, y, prop.z]}>
          <mesh position={[0, 0.08, 0]} material={brass}><cylinderGeometry args={[0.1, 0.12, 0.14, 12]} /></mesh>
          <mesh position={[0, 0.24, 0]} material={rust}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
        </group>
      );
    case 'samovar_shell':
      return (
        <group position={[prop.x, y, prop.z]}>
          <mesh position={[0, 0.24, 0]} material={brass} castShadow><cylinderGeometry args={[0.11, 0.14, 0.46, 14]} /></mesh>
          <mesh position={[0, 0.5, 0]} material={brass}><cylinderGeometry args={[0.06, 0.11, 0.08, 12]} /></mesh>
        </group>
      );
    case 'rocket_icon':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh material={wood}><boxGeometry args={[0.45, 0.62, 0.05]} /></mesh>
          <mesh position={[0, 0.02, 0.04]} material={brass}><coneGeometry args={[0.1, 0.36, 8]} /></mesh>
        </group>
      );
    case 'car_throne':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh position={[0, 0.32, 0]} material={rust} castShadow><boxGeometry args={[1.0, 0.4, 0.85]} /></mesh>
          <mesh position={[0, 0.58, 0.02]} material={leather} castShadow><boxGeometry args={[0.82, 0.22, 0.72]} /></mesh>
          <mesh position={[0, 1.05, -0.3]} rotation-x={-0.14} material={leather} castShadow><boxGeometry args={[0.82, 0.88, 0.18]} /></mesh>
        </group>
      );
    case 'scrap_showcase':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh position={[0, 0.9, 0]} material={rust} castShadow><boxGeometry args={[1.6, 1.8, 0.55]} /></mesh>
          <mesh position={[-0.35, 1.25, 0.05]} material={brass}><torusGeometry args={[0.16, 0.04, 8, 16]} /></mesh>
          <mesh position={[0.35, 1.25, 0.05]} material={std({ color: '#45d483', emissive: '#2da860', emissiveIntensity: 0.7 })}><cylinderGeometry args={[0.08, 0.08, 0.28, 10]} /></mesh>
        </group>
      );
    case 'hubcap_trophies':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh position={[0, 0.75, 0]} material={wood} castShadow><boxGeometry args={[2.0, 1.5, 0.38]} /></mesh>
          {[-0.6, 0, 0.6].map((cx, i) => (
            <mesh key={i} position={[cx, 1.25, 0.22]} rotation-x={Math.PI / 2} material={brass}>
              <cylinderGeometry args={[0.18, 0.14, 0.08, 14]} />
            </mesh>
          ))}
        </group>
      );
    case 'theodolite_globe':
      return (
        <group position={[prop.x, y, prop.z]} rotation-y={rot}>
          <mesh position={[0, 0.55, 0]} material={wood} castShadow><cylinderGeometry args={[0.04, 0.24, 1.1, 6]} /></mesh>
          <mesh position={[0, 1.22, 0]} material={brass} castShadow><sphereGeometry args={[0.2, 14, 12]} /></mesh>
          <mesh position={[0, 1.22, 0]} rotation-z={0.4} material={rust}><torusGeometry args={[0.24, 0.015, 6, 20]} /></mesh>
        </group>
      );
    default:
      return null;
  }
}

// ============================================================================
// 2. СКРЫВАЕМЫЕ КРЫШИ, ПЕРЕГОРОДКИ, ТАЙНИКИ ПО ВОСПРИЯТИЮ И HOMESINTERIORS3D
// ============================================================================

/** Полные крыши 11 домов, скрывающиеся, когда игрок внутри дома */
function DynamicRoofs() {
  const [insideId, setInsideId] = useState<string>('');
  const last = useRef('');
  const roofIron = useMemo(() => pbr('rusty_corrugated_iron', 2, { color: '#7a5d4e', metal: 0.45 }), []);
  const roofWood = useMemo(() => pbr('weathered_planks', 2, { color: '#6b553f' }), []);

  useFrame(() => {
    if (levelAt(net.me.x) !== 4) return;
    const h = homeAt(net.me.x, net.me.z);
    const id = h?.id ?? '';
    if (id !== last.current) {
      last.current = id;
      setInsideId(id);
    }
  });

  return (
    <group name="homes-dynamic-roofs">
      {CHARACTER_HOMES.filter((h) => h.hideRoofInside && h.hutId !== 'iz_bar').map((h) => {
        const b = h.bounds;
        const hidden = insideId === h.id;
        return (
          <mesh
            key={h.id}
            visible={!hidden}
            position={[b.x, b.h + 0.14, b.z]}
            material={b.kind === 'scrap' ? roofIron : roofWood}
            castShadow
            receiveShadow
          >
            <boxGeometry args={[b.w + 0.5, 0.12, b.d + 0.5]} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Внутренние перегородки, решётка камеры и лестницы */
function HomePartitions() {
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#7a634c' }), []);
  const scrap = useMemo(() => pbr('rusty_corrugated_iron', 2, { metal: 0.5 }), []);
  const bars = useMemo(() => std({ color: '#3b322b', metalness: 0.75, roughness: 0.5 }), []);

  return (
    <group name="homes-partitions">
      {CHARACTER_HOMES.flatMap((h) =>
        h.partitions.map((p, idx) => {
          const key = `${h.id}_part_${idx}`;
          if (p.kind === 'bars') {
            const count = Math.max(4, Math.round(Math.max(p.w, p.d) / 0.32));
            return (
              <group key={key} position={[p.x, 0, p.z]}>
                {Array.from({ length: count }, (_, i) => {
                  const f = i / Math.max(1, count - 1) - 0.5;
                  return (
                    <mesh key={i} position={[p.w > p.d ? f * p.w : 0, p.h / 2, p.w > p.d ? 0 : f * p.d]} material={bars} castShadow>
                      <cylinderGeometry args={[0.025, 0.025, p.h, 6]} />
                    </mesh>
                  );
                })}
                <mesh position={[0, p.h, 0]} material={bars}><boxGeometry args={[p.w, 0.08, p.d]} /></mesh>
              </group>
            );
          }
          if (p.kind === 'stairs') {
            const steps = 6;
            return (
              <group key={key} position={[p.x, 0, p.z]}>
                {Array.from({ length: steps }, (_, s) => (
                  <mesh
                    key={s}
                    position={[0, ((s + 0.5) / steps) * p.h, -p.d / 2 + ((s + 0.5) / steps) * p.d]}
                    material={wood}
                    castShadow
                    receiveShadow
                  >
                    <boxGeometry args={[p.w, p.h / steps, p.d / steps]} />
                  </mesh>
                ))}
              </group>
            );
          }
          return (
            <mesh
              key={key}
              position={[p.x, p.h / 2, p.z]}
              geometry={meterBox(p.w, p.h, p.d)}
              material={p.kind === 'scrap' ? scrap : wood}
              castShadow
              receiveShadow
            />
          );
        }),
      )}
    </group>
  );
}

/** Интерактивные тайники: подсвечиваются янтарным ореолом, только если ВОС игрока >= perReq или тайник раскрыт слухом */
function PerceptionStashes() {
  const [tick, setTick] = useState(0);
  const ringRefs = useRef<Record<string, THREE.Mesh | null>>({});

  useEffect(() => {
    const onUpd = () => setTick((n) => n + 1);
    window.addEventListener('db:homes-update', onUpd);
    return () => window.removeEventListener('db:homes-update', onUpd);
  }, []);

  const playerPer = homesStore.view?.playerPer ?? useHero.getState().profile.stats['ВОС'] ?? 5;
  const visibleSet = new Set(homesStore.view?.visibleStashes ?? []);
  const lootedSet = new Set(homesStore.view?.lootedStashes ?? []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    for (const m of Object.values(ringRefs.current)) {
      if (!m) continue;
      const s = 0.9 + Math.sin(t * 3.4) * 0.14;
      m.scale.set(s, s, 1);
      (m.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(t * 3.4) * 0.25;
    }
  });

  const activeStashes = OWNER_CONTAINERS.filter((c) => {
    if (!c.stash) return false;
    if (lootedSet.has(c.id)) return false;
    return playerPer >= c.stash.perReq || visibleSet.has(c.id);
  });

  void tick;

  return (
    <group name="homes-perception-stashes">
      {activeStashes.map((c) => {
        const st = c.stash!;
        return (
          <group key={c.id} position={[st.x, st.y ?? 0.2, st.z]}>
            <mesh
              ref={(el) => { ringRefs.current[c.id] = el; }}
              rotation-x={-Math.PI / 2}
            >
              <ringGeometry args={[0.2, 0.34, 20]} />
              <meshBasicMaterial color="#ffd447" transparent opacity={0.65} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.18, 0]}>
              <octahedronGeometry args={[0.09, 0]} />
              <meshStandardMaterial color="#ffe47a" emissive="#ffae2a" emissiveIntensity={2.0} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

/** Главный 3D-компонент интерьеров 11 домов, тайников по Восприятию и карты Евсея на стене Брода */
export function HomesInteriors3D() {
  useEffect(() => {
    bindHomesRoomListener();
  }, []);

  const { polyGroups, proceduralProps } = useMemo(() => {
    const groups = new Map<string, P[]>();
    const proc: (HomeProp & { key: string })[] = [];
    for (const home of CHARACTER_HOMES) {
      home.props.forEach((p, idx) => {
        if (p.model.startsWith('poly:')) {
          const name = p.model.slice(5);
          const list = groups.get(name) ?? [];
          list.push([p.x, p.z, p.rot ?? 0, p.scale ?? 1, p.y ?? 0]);
          groups.set(name, list);
        } else {
          proc.push({ ...p, key: `${home.id}_p_${idx}` });
        }
      });
    }
    return { polyGroups: [...groups.entries()], proceduralProps: proc };
  }, []);

  return (
    <group name="homes-interiors-3d">
      <DynamicRoofs />
      <HomePartitions />
      {polyGroups.map(([name, list]) => (
        <Inst key={name} name={name} list={list} />
      ))}
      {proceduralProps.map((p) => (
        <ProceduralProp key={p.key} prop={p} />
      ))}
      <PerceptionStashes />
    </group>
  );
}

// ============================================================================
// 3. CRT-ИНТЕРФЕЙС: КАРТА ЕВСЕЯ, ОБЫСК ХОЗЯЙСКИХ СУНДУКОВ И ТАЙНИКОВ (HomesHud)
// ============================================================================

const itemLabel = (id: string) => ITEMS[id]?.name ?? HOMES_ITEMS[id]?.name ?? id;

export function HomesHud() {
  const [, force] = useState(0);
  const [selectedPinId, setSelectedPinId] = useState<string>('pin_izdelie');
  const [mapTab, setMapTab] = useState<'map' | 'discoveries' | 'rumors'>('map');

  useEffect(() => {
    bindHomesRoomListener();
    const onUpd = () => force((n) => n + 1);
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent).detail as MsgHomesView['openPanel'];
      openHomesPanel(detail ?? null);
    };
    window.addEventListener('db:homes-update', onUpd);
    window.addEventListener('db:homes-panel', onCustom);
    const t = setInterval(() => {
      bindHomesRoomListener();
      force((n) => n + 1);
    }, 250);
    return () => {
      window.removeEventListener('db:homes-update', onUpd);
      window.removeEventListener('db:homes-panel', onCustom);
      clearInterval(t);
    };
  }, []);

  const panel = homesStore.localPanel ?? homesStore.view?.openPanel ?? null;

  useEffect(() => {
    if (!panel) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') openHomesPanel(null);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [panel]);

  const playerPer = homesStore.view?.playerPer ?? useHero.getState().profile.stats['ВОС'] ?? 5;
  const view = homesStore.view;
  const mapPins: EvseyMapPinView[] = view?.mapPins ?? buildEvseyMap(net.legends.flags, net.quest.flags);

  // ——— 1) Окно осмотра карты Евсея (вся долина по флагам мира!) ———
  if (panel?.kind === 'map') {
    const selectedPin = mapPins.find((p) => p.id === selectedPinId) ?? mapPins[0];
    const activeCount = mapPins.filter((p) => p.active).length;
    const sold = new Set(view?.soldDiscoveries ?? []);
    const bought = new Set(view?.boughtRumors ?? []);
    const rumors = view?.rumors ?? [];

    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>КАРТА ДОЛИНЫ ЕВСЕЯ · РЖАВЫЙ БРОД</b>
            <span>ОТКРЫТО ФЛАГОВ: {activeCount} / {mapPins.length} · ВОС {playerPer}</span>
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
            <button className="pbtn" style={{ marginTop: 0, opacity: mapTab === 'map' ? 1 : 0.6 }} onClick={() => { setMapTab('map'); sfx('ui'); }}>
              [КАРТА ДОЛИНЫ]
            </button>
            <button className="pbtn" style={{ marginTop: 0, opacity: mapTab === 'discoveries' ? 1 : 0.6 }} onClick={() => { setMapTab('discoveries'); sfx('ui'); }}>
              [ПРОДАТЬ ОТКРЫТИЯ ({sold.size}/{EVSEY_DISCOVERIES.length})]
            </button>
            <button className="pbtn" style={{ marginTop: 0, opacity: mapTab === 'rumors' ? 1 : 0.6 }} onClick={() => { setMapTab('rumors'); sfx('ui'); }}>
              [СЛУХИ И НАВОДКИ ({rumors.length + bought.size})]
            </button>
          </div>

          {mapTab === 'map' && (
            <div className="legbody split">
              <div className="legcol">
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: 260,
                    border: '1px solid var(--a45)',
                    background: 'radial-gradient(circle at 50% 45%, rgba(53,255,138,0.08), rgba(0,0,0,0.65))',
                    overflow: 'hidden',
                  }}
                >
                  {/* Река Медянка на CRT-схеме */}
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      right: 0,
                      top: '14%',
                      height: '10%',
                      background: 'rgba(88, 208, 255, 0.16)',
                      borderTop: '1px dashed rgba(88, 208, 255, 0.35)',
                      borderBottom: '1px dashed rgba(88, 208, 255, 0.35)',
                    }}
                  />
                  {mapPins.map((p) => {
                    const isSel = selectedPin?.id === p.id;
                    return (
                      <button
                        key={p.id}
                        title={`${p.modernName} (${p.prewarName})`}
                        onClick={() => { setSelectedPinId(p.id); sfx('tick'); }}
                        style={{
                          position: 'absolute',
                          left: `${Math.round(p.mx * 100)}%`,
                          top: `${Math.round(p.mz * 100)}%`,
                          transform: 'translate(-50%, -50%)',
                          width: isSel ? 18 : p.active ? 14 : 10,
                          height: isSel ? 18 : p.active ? 14 : 10,
                          borderRadius: '50%',
                          background: p.color,
                          border: isSel ? '2px solid #fff' : '1px solid #000',
                          boxShadow: p.active ? `0 0 10px ${p.color}` : 'none',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      />
                    );
                  })}
                </div>
                <p className="legsub" style={{ marginTop: 8 }}>
                  «Оба названия правильные. Оба — неправда.» — выберите булавку, чтобы прочесть заметки Евсея.
                </p>
              </div>

              <div className="legcol">
                {selectedPin && (
                  <>
                    <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>{selectedPin.modernName}</div>
                    <div className="legsub" style={{ marginBottom: 8 }}>
                      Довоенное имя: <b>{selectedPin.prewarName}</b>
                    </div>
                    <div className="legnote" style={{ borderLeftColor: selectedPin.color }}>
                      <div><b>СТАТУС:</b> {selectedPin.label}</div>
                      <div style={{ marginTop: 4 }}>{selectedPin.summary}</div>
                    </div>
                    <div style={{ marginTop: 10, fontSize: 12, opacity: 0.8 }}>
                      Координаты: X {selectedPin.x} · Z {selectedPin.z} · Флаг: <code>{selectedPin.flag}</code>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {mapTab === 'discoveries' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 290, overflowY: 'auto' }}>
              {EVSEY_DISCOVERIES.map((d) => {
                const isSold = sold.has(d.id);
                return (
                  <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '6px 8px', border: '1px solid var(--a22)' }}>
                    <div>
                      <b>{d.title}</b> <span style={{ opacity: 0.75 }}>({d.rewardCaps} кр · +{d.rewardXp} XP)</span>
                      <div style={{ fontSize: 12, opacity: 0.8 }}>{d.note}</div>
                    </div>
                    <button
                      className="pbtn"
                      style={{ marginTop: 0, whiteSpace: 'nowrap' }}
                      disabled={isSold}
                      onClick={() => { net.legendsCmd({ do: 'homes_sell_discovery', id: d.id }); sfx('ui'); }}
                    >
                      {isSold ? '[СДАНО]' : '[ПРОДАТЬ]'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {mapTab === 'rumors' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 290, overflowY: 'auto' }}>
              <div style={{ fontSize: 12, opacity: 0.85 }}>НАВОДКИ ЕВСЕЯ НА ТАЙНИКИ ДОМОВ:</div>
              {EVSEY_RUMORS.map((r) => {
                const isBought = bought.has(r.id);
                return (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '6px 8px', border: '1px solid var(--a22)' }}>
                    <div>
                      <b>{r.title}</b>
                      <div style={{ fontSize: 12, opacity: 0.82 }}>
                        {isBought ? r.text : `Цена наводки: ${r.price} крышек (раскрывает скрытый тайник).`}
                      </div>
                    </div>
                    <button
                      className="pbtn"
                      style={{ marginTop: 0, whiteSpace: 'nowrap' }}
                      disabled={isBought}
                      onClick={() => { net.legendsCmd({ do: 'homes_buy_rumor', id: r.id }); sfx('ui'); }}
                    >
                      {isBought ? '[КУПЛЕНО]' : `[${r.price} КР]`}
                    </button>
                  </div>
                );
              })}
              {rumors.length > 0 && (
                <>
                  <div style={{ fontSize: 12, opacity: 0.85, marginTop: 6 }}>СВЕЖИЕ СЛУХИ ИЗ БАРОВ (О ПРОПАЖАХ):</div>
                  {rumors.map((r) => (
                    <div key={r.id} className="legnote">
                      <b>День {r.day} · {r.who}:</b> {r.text}
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          <div className="legfoot">
            <span>Обновляется в реальном времени по флагам мира M6.5</span>
            <button className="pbtn" onClick={() => openHomesPanel(null)}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // ——— 2) Окно обыска хозяйского сундука и тайника по Восприятию ———
  if (panel?.kind === 'container') {
    const c: OwnerContainer | undefined = containerById(panel.containerId);
    if (!c) return null;
    const isLooted = (view?.lootedContainers ?? []).includes(c.id);
    const isStashLooted = (view?.lootedStashes ?? []).includes(c.id);
    const canSeeStash = !!c.stash && (playerPer >= c.stash.perReq || (view?.visibleStashes ?? []).includes(c.id));

    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead">
            <b>{c.name.toUpperCase()}</b>
            <span>ХОЗЯИН: {c.ownerName.toUpperCase()}</span>
          </div>

          <p className="legsub">
            {c.lock
              ? `Замок: ${c.lock[0]} ${c.lock[1]}${c.key ? ` или ключ (${itemLabel(c.key)})` : ''}${c.alarmOnFail ? ' · ОСТОРОЖНО: самодельный звонок!' : ''}`
              : 'Замка нет — но вещи принадлежат хозяину дома.'}
          </p>

          <div style={{ border: '1px solid var(--a22)', padding: '8px 10px', marginBottom: 10 }}>
            <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 6 }}>СОДЕРЖИМОЕ КОНТЕЙНЕРА:</div>
            {isLooted ? (
              <div style={{ opacity: 0.65 }}>Контейнер уже пуст.</div>
            ) : (
              Object.entries(c.fixed).map(([id, qty]) => {
                const isLore = c.loreItems.includes(id);
                return (
                  <div key={id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                    <span>{itemLabel(id)} ×{qty}</span>
                    {isLore && <b style={{ color: '#ffd447' }}>★ ЛОР-ПРЕДМЕТ</b>}
                  </div>
                );
              })
            )}
            {c.loreItems.length > 0 && !isLooted && (
              <div className="legnote bad" style={{ marginTop: 8 }}>
                Внимание: хозяин заметит пропажу личной вещи на следующий игровой день — слух пойдёт по барам!
              </div>
            )}
            <button
              className="pbtn"
              disabled={isLooted}
              onClick={() => { net.legendsCmd({ do: 'homes_loot', id: c.id, stash: false }); sfx('ui'); }}
            >
              {isLooted ? '[ПУСТО]' : '[ЗАБРАТЬ СОДЕРЖИМОЕ]'}
            </button>
          </div>

          {c.stash && (
            <div style={{ border: '1px solid var(--a45)', padding: '8px 10px' }}>
              <div style={{ fontSize: 12, color: canSeeStash ? '#ffd447' : 'var(--mut)', marginBottom: 4 }}>
                {canSeeStash
                  ? `✦ ОБНАРУЖЕН ТАЙНИК (ВОС ${playerPer} / ТРЕБ. ${c.stash.perReq})`
                  : `Скрытый осмотр (нужно ВОС ${c.stash.perReq} или наводка Евсея; у вас ВОС ${playerPer})`}
              </div>
              {canSeeStash ? (
                <>
                  <div className="legsub">{c.stash.hint}</div>
                  {isStashLooted ? (
                    <div style={{ opacity: 0.65 }}>Тайник уже обчищен.</div>
                  ) : (
                    <>
                      {Object.entries(c.stash.items).map(([id, qty]) => (
                        <div key={id} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                          <span>{itemLabel(id)} ×{qty}</span>
                          {c.stash!.loreItems.includes(id) && <b style={{ color: '#ffd447' }}>★ ТАЙНА</b>}
                        </div>
                      ))}
                      <button
                        className="pbtn"
                        onClick={() => { net.legendsCmd({ do: 'homes_loot', id: c.id, stash: true }); sfx('ui'); }}
                      >
                        [ОБЫСКАТЬ ТАЙНИК]
                      </button>
                    </>
                  )}
                </>
              ) : (
                <div style={{ fontSize: 12, opacity: 0.7 }}>
                  Ничего необычного не бросается в глаза. Повысьте Восприятие или купите слух у Евсея в Ржавом Броде.
                </div>
              )}
            </div>
          )}

          <div className="legfoot">
            <span>{c.town ? 'Поселение с законом: не попадайтесь на глаза свидетелям' : 'Дикая зона'}</span>
            <button className="pbtn" onClick={() => openHomesPanel(null)}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // ——— 3) Компактная плашка при нахождении внутри одного из 11 домов ———
  if (levelAt(net.me.x) !== 4) return null;
  const curHome: CharacterHome | null = homeAt(net.me.x, net.me.z);
  const nearEvseyMap = Math.hypot(net.me.x - 493.8, net.me.z - -84) < 3.2;
  if (!curHome && !nearEvseyMap) return null;

  const homeContainers = curHome
    ? OWNER_CONTAINERS.filter((c) => c.homeId === curHome.id)
    : [];
  const nearBox = homeContainers.find(
    (c) => Math.hypot(net.me.x - c.x, net.me.z - c.z) < 2.6 || (c.stash && Math.hypot(net.me.x - c.stash.x, net.me.z - c.stash.z) < 2.4),
  );
  const hasSpottedStash = homeContainers.some(
    (c) => c.stash && !(view?.lootedStashes ?? []).includes(c.id) && (playerPer >= c.stash.perReq || (view?.visibleStashes ?? []).includes(c.id)),
  );

  return (
    <div
      style={{
        position: 'fixed',
        left: '50%',
        top: 66,
        transform: 'translateX(-50%)',
        padding: '6px 14px',
        background: 'rgba(6, 10, 8, 0.86)',
        border: '1px solid var(--a45)',
        borderTop: '2px solid var(--acc)',
        fontSize: 12,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        pointerEvents: 'auto',
        zIndex: 110,
      }}
    >
      <div>
        <b>{curHome ? curHome.title : 'Карта долины Евсея'}</b>
        {curHome && <span style={{ opacity: 0.8 }}> · {curHome.layers.look}</span>}
        {hasSpottedStash && <span style={{ color: '#ffd447', marginLeft: 8 }}>✦ ЧУВСТВУЕТСЯ ТАЙНИК (ВОС {playerPer})</span>}
      </div>
      {nearEvseyMap && (
        <button className="pbtn" style={{ marginTop: 0, fontSize: 12, padding: '2px 8px' }} onClick={() => openHomesPanel({ kind: 'map' })}>
          [КАРТА ЕВСЕЯ]
        </button>
      )}
      {nearBox && (
        <button className="pbtn" style={{ marginTop: 0, fontSize: 12, padding: '2px 8px' }} onClick={() => openHomesPanel({ kind: 'container', containerId: nearBox.id })}>
          [ОБЫСКАТЬ: {nearBox.name}]
        </button>
      )}
    </div>
  );
}
