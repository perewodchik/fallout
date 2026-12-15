// Клиентский модуль M6.5 П7–П12 (Медногорская линия: L02, L08, L09, L05, L07, L10).
// Экспортирует:
// 1) Mednogorsk3D() — многодетальные процедурные 3D-модели:
//    — 60-метровая тарелка радиотелескопа «Око» с вращающейся чашей, фермами, бункером и лебёдками (вопрос #5)
//    — кружащая стая птиц-трещоток с анимированными крыльями (вопрос #6)
//    — робот-учитель Алтын с 8-слотовым перфокарточным экраном и школьной доской (вопрос #3)
//    — силовая броня «Витязь» (Пост-14) с наплечниками, визором и реактивным ранцем (вопрос #2)
//    — бетонные опоры, станции с мозаиками и обтекаемый вагон монорельса «Стрела-3» по расписанию (вопрос #4)
//    — радиовышка «Волна» с импульсами финального эфира (L10)
// 2) MednogorskHud() — компактные ретро-CRT панели всех 6 заданий и 9 механик.
// 3) mednogorskStore — лёгкий стор для подключения сообщения Colyseus 'mednogorsk'.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { levelAt, VOICE_TAPES } from '@db/shared';
import {
  ALTYN_POS, ALTYN_SLOTS, L09_GATE_PASS, L09_OVERLOOK_POS, L09_PRISONERS_TOTAL, L09_SYCH_POS,
  L10_ENDINGS, L10_TAPE_SLOTS, OKO_BUNKER_POS, OKO_FREQ, OKO_INIT_AZ, OKO_INIT_EL, OKO_POS,
  OKO_WINCH_AZ_POS, OKO_WINCH_EL_POS, PUNCHCARDS, STRELA_PYLONS, STRELA_SPLINE, STRELA_STATIONS,
  VITYAZ_PROOFS, VITYAZ_ROUTE, VOLNA_TOWER_POS, punchcardById, strelaScheduleAt,
  type L10FinaleChoice, type MsgMednogorsk, type OkoReplyKind, type StrelaMural, type StrelaOwner,
} from '../../../packages/shared/src/legends/mednogorsk.ts';
import { net } from './net';
import { pbr } from './pbr';
import { sfx } from './sfx';

// ============================================================================
// ЛЁГКИЙ СТОР СОСТОЯНИЯ (для простой 1-строчной интеграции в net.ts)
// ============================================================================

type Listener = () => void;

class MednogorskStore {
  state: MsgMednogorsk | null = null;
  version = 0;
  private listeners = new Set<Listener>();

  update(next: MsgMednogorsk) {
    this.state = next;
    this.version++;
    for (const l of this.listeners) l();
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }
}

export const mednogorskStore = new MednogorskStore();

function useMednogorskState(propState?: MsgMednogorsk): MsgMednogorsk | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const unsub = mednogorskStore.subscribe(() => bump(n => n + 1));
    const t = setInterval(() => bump(n => n + 1), 250);
    return () => { unsub(); clearInterval(t); };
  }, []);
  return propState ?? mednogorskStore.state ?? ((net as any).mednogorsk as MsgMednogorsk | undefined) ?? null;
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

// ============================================================================
// ПРОЦЕДУРНЫЕ CANVAS-ТЕКСТУРЫ (ТРАФАРЕТЫ, МОЗАИКИ, ЭКРАНЫ)
// ============================================================================

function makeDishTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#c8c3b4'; g.fillRect(0, 0, 512, 512);
  // Концентрические швы листов отражателя и потёки ржавчины
  g.strokeStyle = '#5c584e'; g.lineWidth = 3;
  for (let y = 32; y < 512; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  for (let x = 0; x < 512; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = i % 2 === 0 ? 'rgba(130,68,36,0.22)' : 'rgba(42,46,44,0.14)';
    g.fillRect((i * 83) % 512, (i * 53) % 512, 26 + (i % 5) * 10, 12 + (i % 4) * 14);
  }
  g.fillStyle = '#9e2e24'; g.fillRect(0, 210, 512, 26);
  g.fillStyle = '#f2ead4'; g.font = '700 22px monospace'; g.textAlign = 'center';
  g.fillText('ОКО-1 · 91,7 МГц · МЕДНОГОРСК-7', 256, 229);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeStrelaLiveryTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256;
  const g = c.getContext('2d')!;
  // Советский ретрофутуризм: кремовый верх, карминно-красный низ, хромовая полоса «молния»
  g.fillStyle = '#e5dcc2'; g.fillRect(0, 0, 1024, 130);
  g.fillStyle = '#a83328'; g.fillRect(0, 130, 1024, 126);
  g.fillStyle = '#d4a63a'; g.fillRect(0, 124, 1024, 12);
  g.fillStyle = '#5e5a50';
  for (let i = 0; i < 65; i++) g.fillRect((i * 97) % 1024, (i * 37) % 256, 18, 6);
  g.fillStyle = '#f5eed6'; g.font = '700 40px sans-serif'; g.textAlign = 'center';
  g.fillText('СТРЕЛА-3  ·  14 МИНУТ ДО ЗВЁЗД', 512, 200);
  g.fillStyle = '#383028'; g.font = '700 22px monospace';
  g.fillText('МЕДНОГОРСК-7 — ГРАНД-СИТИ', 512, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeMosaicTexture(stationName: string, mural: StrelaMural | null) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  // Мозаика: синее довоенное небо, золотое солнце в ладонях
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e4268'); grad.addColorStop(1, '#3b6a7c');
  g.fillStyle = grad; g.fillRect(0, 0, 512, 256);
  // Плиточная сетка мозаики
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1;
  for (let x = 0; x < 512; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  for (let y = 0; y < 256; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
  // Золотое солнце в центре и лучи
  g.fillStyle = '#f2b830'; g.beginPath(); g.arc(256, 118, 46, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffd966'; g.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath(); g.moveTo(256 + Math.cos(a) * 54, 118 + Math.sin(a) * 54);
    g.lineTo(256 + Math.cos(a) * 84, 118 + Math.sin(a) * 84); g.stroke();
  }
  // Две стилизованные ладони под солнцем
  g.fillStyle = '#d99a6c';
  g.beginPath(); g.moveTo(155, 195); g.lineTo(240, 165); g.lineTo(248, 185); g.lineTo(168, 215); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(357, 195); g.lineTo(272, 165); g.lineTo(264, 185); g.lineTo(344, 215); g.closePath(); g.fill();
  // Подпись станции
  g.fillStyle = '#fff5d6'; g.font = '700 22px sans-serif'; g.textAlign = 'center';
  g.fillText(stationName.toUpperCase(), 256, 36);
  if (mural) {
    const tag: Record<StrelaMural, string> = { yolka: '+ ЁЛКА · ИНЖЕНЕР', mirra: '+ СЕСТРА МИРРА', king: '+ КОРОЛЬ ПОКРЫШЕК', gang: '+ ГЕРОИ ДОЛИНЫ' };
    g.fillStyle = '#ffd15c'; g.font = '700 18px monospace';
    g.fillText(tag[mural], 256, 240);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeChalkboardTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1f3628'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#6c4b2c'; g.lineWidth = 14; g.strokeRect(7, 7, 498, 242);
  g.fillStyle = 'rgba(236,242,226,0.88)'; g.font = '600 22px monospace';
  g.fillText('23 ОКТЯБРЯ 2077 · ШКОЛА №1', 30, 52);
  g.font = '700 28px sans-serif';
  g.fillText('ТЕМА УРОКА: МЫ СТРОИМ УТРО', 30, 102);
  g.font = 'italic 18px serif';
  g.fillStyle = 'rgba(255,226,130,0.82)';
  g.fillText('Ксюша Ремез, 2 «Б» — мой подсолнух!', 30, 155);
  // Меловой рисунок подсолнуха
  g.strokeStyle = '#9be07a'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(420, 225); g.lineTo(420, 150); g.stroke();
  g.fillStyle = '#f2c849'; g.beginPath(); g.arc(420, 140, 20, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#47331a'; g.beginPath(); g.arc(420, 140, 9, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ============================================================================
// 1. РАДИОТЕЛЕСКОП «ОКО» (L02, 60-метровый класс, вращающаяся чаша + фермы + бункер)
// ============================================================================

function OkoTelescope({ l02 }: { l02?: MsgMednogorsk['l02'] }) {
  const azRef = useRef<THREE.Group>(null!);
  const elRef = useRef<THREE.Group>(null!);
  const beaconMat = useRef<THREE.MeshStandardMaterial>(null!);
  const dishTex = useMemo(makeDishTexture, []);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#7d7a72' }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2.5, { metal: 0.65 }), []);
  const steel = useMemo(() => std({ color: '#4c5458', metalness: 0.72, roughness: 0.48 }), []);
  const redSteel = useMemo(() => std({ color: '#8f3024', metalness: 0.45, roughness: 0.6 }), []);
  const dishMat = useMemo(() => new THREE.MeshStandardMaterial({ map: dishTex, metalness: 0.45, roughness: 0.55, side: THREE.DoubleSide }), [dishTex]);
  const dark = useMemo(() => std({ color: '#1b1f1e', metalness: 0.75, roughness: 0.5 }), []);
  const pineLeaf = useMemo(() => std({ color: '#2b4528', roughness: 0.92 }), []);
  const bark = useMemo(() => std({ color: '#453222', roughness: 0.96 }), []);

  // Параболическая чаша (LatheGeometry) радиусом 11.5 м
  const dishGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const r = 0.4 + f * 11.2;
      const y = f * f * 3.8;
      pts.push(new THREE.Vector2(r, y));
    }
    return new THREE.LatheGeometry(pts, 32);
  }, []);

  const ribs = useMemo(() => Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2), []);
  const pines = useMemo(() => [
    [-14, -12, 1.15], [15, -10, 1.3], [13, 12, 0.95], [-16, 10, 1.2], [6, -15, 1.05], [-7, 15, 1.1],
  ] as [number, number, number][], []);

  useFrame(({ clock }, dt) => {
    if (levelAt(net.me.x) !== 4) return;
    const azDeg = l02?.az ?? OKO_INIT_AZ;
    const elDeg = l02?.el ?? OKO_INIT_EL;
    const targetAzRad = -(azDeg * Math.PI) / 180;
    const targetTiltRad = ((90 - elDeg) * Math.PI) / 180;
    if (azRef.current) azRef.current.rotation.y = THREE.MathUtils.lerp(azRef.current.rotation.y, targetAzRad, 1 - Math.exp(-dt * 4));
    if (elRef.current) elRef.current.rotation.x = THREE.MathUtils.lerp(elRef.current.rotation.x, targetTiltRad, 1 - Math.exp(-dt * 4));
    if (beaconMat.current) {
      const t = clock.elapsedTime;
      const stage = l02?.signalStage ?? 1;
      const pulse = 0.6 + 2.2 * Math.pow(Math.max(0, Math.sin(t * (stage >= 2 ? 3.2 : 1.7))), 4);
      beaconMat.current.emissive.set(stage >= 3 ? '#66f0ff' : stage === 2 ? '#59ff88' : l02?.locked ? '#ffd452' : '#ff5533');
      beaconMat.current.emissiveIntensity = pulse;
    }
  });

  const bx = OKO_BUNKER_POS.x - OKO_POS.x;
  const bz = OKO_BUNKER_POS.z - OKO_POS.z;

  return (
    <group position={[OKO_POS.x, 0, OKO_POS.z]}>
      {/* Восьмиугольный бетонный фундамент и контрфорсы */}
      <mesh position-y={1.6} material={concrete} castShadow receiveShadow><cylinderGeometry args={[6.2, 7.6, 3.2, 8]} /></mesh>
      <mesh position-y={3.35} material={dark}><cylinderGeometry args={[6.5, 6.5, 0.32, 24]} /></mesh>
      <mesh position-y={3.55} rotation-x={Math.PI / 2} material={rust}><torusGeometry args={[5.9, 0.24, 10, 32]} /></mesh>
      {[0, 1, 2, 3, 4, 5, 6, 7].map(i => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 6.8, 1.3, Math.sin(a) * 6.8]} rotation-y={-a} material={concrete} castShadow>
            <boxGeometry args={[1.6, 2.6, 1.1]} />
          </mesh>
        );
      })}

      {/* Поворотная азимутальная платформа и фермы */}
      <group ref={azRef} position-y={3.7}>
        <mesh position-y={0.65} material={steel} castShadow><cylinderGeometry args={[5.4, 5.7, 1.3, 16]} /></mesh>
        {/* Две А-образные опорные фермы */}
        {[-3.4, 3.4].map((sx, idx) => (
          <group key={idx} position={[sx, 0, 0]}>
            <mesh position={[0, 4.2, -1.6]} rotation-x={0.26} material={rust} castShadow><boxGeometry args={[0.7, 8.8, 0.7]} /></mesh>
            <mesh position={[0, 4.2, 1.6]} rotation-x={-0.26} material={rust} castShadow><boxGeometry args={[0.7, 8.8, 0.7]} /></mesh>
            <mesh position={[0, 3.8, 0]} material={redSteel}><boxGeometry args={[0.45, 0.45, 3.6]} /></mesh>
            <mesh position={[0, 6.4, 0]} material={redSteel}><boxGeometry args={[0.45, 0.45, 2.2]} /></mesh>
            <mesh position={[0, 8.4, 0]} rotation-z={Math.PI / 2} material={dark}><cylinderGeometry args={[0.75, 0.75, 1.1, 14]} /></mesh>
          </group>
        ))}
        {/* Поперечная ось и зубчатый сектор угла места */}
        <mesh position-y={8.4} rotation-z={Math.PI / 2} material={steel} castShadow><cylinderGeometry args={[0.42, 0.42, 8.4, 14]} /></mesh>
        <mesh position={[0, 7.6, -1.4]} rotation-y={Math.PI / 2} material={redSteel}><torusGeometry args={[2.6, 0.22, 8, 20, Math.PI]} /></mesh>

        {/* Поворотная по углу места чаша 60-метрового класса */}
        <group ref={elRef} position-y={8.4}>
          {/* Тыловая силовая ступица */}
          <mesh position-y={0.5} material={steel} castShadow><cylinderGeometry args={[2.6, 3.2, 1.2, 16]} /></mesh>
          {/* Отражатель (парабола) */}
          <mesh geometry={dishGeo} position-y={0.9} material={dishMat} castShadow receiveShadow />
          {/* Обод чаши */}
          <mesh position-y={4.7} rotation-x={Math.PI / 2} material={redSteel}><torusGeometry args={[11.6, 0.26, 10, 36]} /></mesh>
          {/* 12 силовых рёбер жёсткости на тыльной стороне */}
          {ribs.map((a, i) => (
            <mesh key={i} position={[Math.cos(a) * 5.8, 2.4, Math.sin(a) * 5.8]} rotation={[0, -a, 0.34]} material={rust}>
              <boxGeometry args={[10.8, 0.24, 0.28]} />
            </mesh>
          ))}
          {/* Четырёхногая пирамида облучателя (квадрипод) + приёмный рупор */}
          {[0, 1, 2, 3].map(i => {
            const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
            return (
              <mesh key={i} position={[Math.cos(a) * 3.8, 6.2, Math.sin(a) * 3.8]} rotation={[Math.sin(a) * 0.42, 0, -Math.cos(a) * 0.42]} material={redSteel} castShadow>
                <cylinderGeometry args={[0.14, 0.22, 9.2, 8]} />
              </mesh>
            );
          })}
          {/* Облучатель и сигнальный маяк 91,7 МГц */}
          <group position-y={10.3}>
            <mesh material={steel} castShadow><cylinderGeometry args={[0.9, 1.35, 1.4, 14]} /></mesh>
            <mesh position-y={-0.95} material={dark}><coneGeometry args={[0.85, 0.8, 12]} /></mesh>
            <mesh position-y={1.1}><sphereGeometry args={[0.45, 14, 10]} /><meshStandardMaterial ref={beaconMat} color="#281610" emissive="#ff5533" emissiveIntensity={2} /></mesh>
          </group>
        </group>
      </group>

      {/* Бункер управления Зотова */}
      <group position={[bx, 0, bz]}>
        <mesh position-y={1.8} material={concrete} castShadow receiveShadow><boxGeometry args={[8.4, 3.6, 6.4]} /></mesh>
        <mesh position-y={3.75} material={rust} castShadow><boxGeometry args={[8.8, 0.35, 6.8]} /></mesh>
        {/* Гермодверь */}
        <mesh position={[l02?.bunkerOpen ? 1.8 : 0, 1.3, 3.28]} material={steel} castShadow><boxGeometry args={[2.1, 2.5, 0.24]} /></mesh>
        <mesh position={[0, 2.75, 3.26]}><boxGeometry args={[0.5, 0.22, 0.12]} /><meshStandardMaterial color="#111" emissive={l02?.bunkerOpen ? '#45ff7a' : '#ff4d2e'} emissiveIntensity={2.2} /></mesh>
        {/* Антенная мачта бункера */}
        <mesh position={[2.8, 6.0, -1.8]} material={steel}><cylinderGeometry args={[0.08, 0.14, 4.4, 8]} /></mesh>
      </group>

      {/* Две лебёдки (Азимут и Угол места) */}
      {[
        { x: OKO_WINCH_AZ_POS.x - OKO_POS.x, z: OKO_WINCH_AZ_POS.z - OKO_POS.z, col: '#e2a830' },
        { x: OKO_WINCH_EL_POS.x - OKO_POS.x, z: OKO_WINCH_EL_POS.z - OKO_POS.z, col: '#45d4ff' },
      ].map((w, idx) => (
        <group key={idx} position={[w.x, 0, w.z]}>
          <mesh position-y={0.65} material={steel} castShadow><boxGeometry args={[1.3, 1.3, 1.1]} /></mesh>
          <mesh position={[0, 1.15, 0.65]} rotation-x={Math.PI / 2} material={redSteel}><torusGeometry args={[0.45, 0.06, 8, 16]} /></mesh>
          <mesh position={[0, 1.48, 0]}><sphereGeometry args={[0.14, 10, 8]} /><meshStandardMaterial color="#111" emissive={w.col} emissiveIntensity={1.8} /></mesh>
        </group>
      ))}

      {/* Северные сосны, проросшие вокруг опор «Ока» */}
      {pines.map(([px, pz, s], i) => (
        <group key={i} position={[px, 0, pz]} scale={s}>
          <mesh position-y={2.4} material={bark} castShadow><cylinderGeometry args={[0.2, 0.34, 4.8, 8]} /></mesh>
          <mesh position-y={4.4} material={pineLeaf} castShadow><coneGeometry args={[2.1, 3.2, 9]} /></mesh>
          <mesh position-y={6.2} material={pineLeaf} castShadow><coneGeometry args={[1.55, 2.8, 9]} /></mesh>
          <mesh position-y={7.7} material={pineLeaf} castShadow><coneGeometry args={[0.95, 2.2, 8]} /></mesh>
        </group>
      ))}
    </group>
  );
}

// ============================================================================
// 2. СТАЯ ПТИЦ-ТРЕЩОТОК (L02 / L07 — вопрос #6)
// ============================================================================

function RattlebirdFlock({ agitated }: { agitated: boolean }) {
  const birdsRef = useRef<(THREE.Group | null)[]>([]);
  const lWingRef = useRef<(THREE.Group | null)[]>([]);
  const rWingRef = useRef<(THREE.Group | null)[]>([]);
  const bodyMat = useMemo(() => std({ color: '#2b2824', metalness: 0.35, roughness: 0.6 }), []);
  const wingMat = useMemo(() => std({ color: '#423b32', metalness: 0.25, roughness: 0.7 }), []);
  const beakMat = useMemo(() => std({ color: '#b59448', metalness: 0.55, roughness: 0.4 }), []);
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#111', emissive: '#b4ff38', emissiveIntensity: 2.2 }), []);

  const specs = useMemo(() => Array.from({ length: 7 }, (_, i) => ({
    r: 14 + (i % 3) * 5.5,
    h: 13 + (i % 4) * 2.6,
    speed: 0.42 + (i % 3) * 0.14,
    phase: (i / 7) * Math.PI * 2,
    flap: 7.5 + (i % 3) * 1.4,
  })), []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    const boost = agitated ? 1.8 : 1;
    specs.forEach((sp, i) => {
      const g = birdsRef.current[i];
      if (!g) return;
      const a = t * sp.speed * boost + sp.phase;
      const rad = agitated ? sp.r * 0.72 : sp.r;
      const x = OKO_POS.x + Math.cos(a) * rad;
      const z = OKO_POS.z + Math.sin(a) * rad;
      const y = sp.h + Math.sin(t * 2.1 + sp.phase) * 1.8 - (agitated ? 4.2 : 0);
      g.position.set(x, y, z);
      g.rotation.y = -a;
      g.rotation.z = agitated ? 0.38 : 0.2;
      const flapAngle = Math.sin(t * sp.flap * boost + sp.phase) * 0.75;
      if (lWingRef.current[i]) lWingRef.current[i]!.rotation.z = flapAngle;
      if (rWingRef.current[i]) rWingRef.current[i]!.rotation.z = -flapAngle;
    });
  });

  return (
    <group>
      {specs.map((_, i) => (
        <group key={i} ref={el => { birdsRef.current[i] = el; }}>
          {/* Тело, шея, клюв, гребень, хвост-трещотка */}
          <mesh rotation-x={Math.PI / 2} material={bodyMat} castShadow><coneGeometry args={[0.26, 0.95, 8]} /></mesh>
          <mesh position={[0, 0.08, 0.5]} material={bodyMat}><sphereGeometry args={[0.16, 10, 8]} /></mesh>
          <mesh position={[0, 0.04, 0.74]} rotation-x={Math.PI / 2} material={beakMat}><coneGeometry args={[0.07, 0.36, 6]} /></mesh>
          <mesh position={[0, 0.24, 0.44]} rotation-x={-0.4} material={beakMat}><boxGeometry args={[0.04, 0.18, 0.22]} /></mesh>
          <mesh position={[-0.09, 0.12, 0.58]} material={eyeMat}><sphereGeometry args={[0.035, 6, 6]} /></mesh>
          <mesh position={[0.09, 0.12, 0.58]} material={eyeMat}><sphereGeometry args={[0.035, 6, 6]} /></mesh>
          <mesh position={[0, 0.02, -0.58]} rotation-x={0.18} material={beakMat}><boxGeometry args={[0.42, 0.03, 0.34]} /></mesh>
          {/* Левое и правое сочленённые крылья */}
          <group ref={el => { lWingRef.current[i] = el; }} position={[-0.18, 0.05, 0.05]}>
            <mesh position={[-0.45, 0, 0]} material={wingMat} castShadow><boxGeometry args={[0.88, 0.04, 0.38]} /></mesh>
            <mesh position={[-1.02, -0.02, -0.08]} rotation-y={0.22} material={bodyMat}><boxGeometry args={[0.48, 0.03, 0.26]} /></mesh>
          </group>
          <group ref={el => { rWingRef.current[i] = el; }} position={[0.18, 0.05, 0.05]}>
            <mesh position={[0.45, 0, 0]} material={wingMat} castShadow><boxGeometry args={[0.88, 0.04, 0.38]} /></mesh>
            <mesh position={[1.02, -0.02, -0.08]} rotation-y={-0.22} material={bodyMat}><boxGeometry args={[0.48, 0.03, 0.26]} /></mesh>
          </group>
        </group>
      ))}
    </group>
  );
}

// ============================================================================
// 3. РОБОТ-УЧИТЕЛЬ АЛТЫН И РУИНЫ ШКОЛЫ №1 (L08 — вопрос #3)
// ============================================================================

function AltynTeacherBot({ l08 }: { l08?: MsgMednogorsk['l08'] }) {
  const headRef = useRef<THREE.Group>(null!);
  const armRef = useRef<THREE.Group>(null!);
  const cream = useMemo(() => std({ color: '#d8ceb0', metalness: 0.32, roughness: 0.52 }), []);
  const teal = useMemo(() => std({ color: '#2f6a6b', metalness: 0.42, roughness: 0.48 }), []);
  const brass = useMemo(() => std({ color: '#b58d3e', metalness: 0.72, roughness: 0.35 }), []);
  const dark = useMemo(() => std({ color: '#222628', metalness: 0.7, roughness: 0.5 }), []);
  const wallMat = useMemo(() => pbr('cracked_concrete_wall', 2.5, { color: '#8f8474' }), []);
  const chalkTex = useMemo(makeChalkboardTexture, []);
  const chalkMat = useMemo(() => new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.85 }), [chalkTex]);

  const faceColor = l08?.persona === 'teacher' ? '#4cff88'
    : l08?.persona === 'philosopher' ? '#58e1ff'
    : l08?.persona === 'warden' ? '#ff4a3a'
    : l08?.persona === 'rebel' ? '#ffe066'
    : '#ffb845';

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    if (headRef.current) headRef.current.rotation.y = Math.sin(t * 0.9) * 0.28;
    if (armRef.current) armRef.current.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.16;
  });

  return (
    <group position={[ALTYN_POS.x, 0, ALTYN_POS.z]}>
      {/* Угол руин Школы-интерната №1 + классная доска и сейф директора */}
      <mesh position={[0, 2.1, -3.4]} material={wallMat} castShadow receiveShadow><boxGeometry args={[9.6, 4.2, 0.45]} /></mesh>
      <mesh position={[-4.6, 1.8, -0.4]} material={wallMat} castShadow receiveShadow><boxGeometry args={[0.45, 3.6, 6.2]} /></mesh>
      <mesh position={[0, 2.15, -3.12]} material={chalkMat}><planeGeometry args={[4.4, 2.2]} /></mesh>
      {/* Сейф директора */}
      <mesh position={[0, 0.65, -2.5]} material={dark} castShadow><boxGeometry args={[1.1, 1.3, 0.9]} /></mesh>
      <mesh position={[0, 0.72, -2.02]} material={brass}><torusGeometry args={[0.16, 0.03, 8, 14]} /></mesh>

      {/* Робот-учитель Алтын (модель «Наставник») */}
      <group position={[0, 0, 0]}>
        {/* Гусенично-колёсная тележка с латунным бампером */}
        <mesh position-y={0.28} material={dark} castShadow><boxGeometry args={[1.05, 0.36, 0.95]} /></mesh>
        {[-0.48, 0.48].map((wx, i) => (
          <mesh key={i} position={[wx, 0.24, 0]} rotation-z={Math.PI / 2} material={brass}><cylinderGeometry args={[0.24, 0.24, 0.16, 14]} /></mesh>
        ))}
        <mesh position-y={0.62} material={teal} castShadow><cylinderGeometry args={[0.22, 0.32, 0.44, 14]} /></mesh>

        {/* Корпус с отсеком перфокарт (8 слотов со светодиодами!) */}
        <mesh position-y={1.32} material={cream} castShadow><boxGeometry args={[0.92, 1.04, 0.68]} /></mesh>
        <mesh position={[0, 1.86, 0]} material={teal}><boxGeometry args={[0.98, 0.1, 0.74]} /></mesh>
        {/* Рамка перфокарточного считывателя */}
        <mesh position={[0, 1.32, 0.36]} material={dark}><boxGeometry args={[0.74, 0.56, 0.06]} /></mesh>
        {Array.from({ length: ALTYN_SLOTS }, (_, i) => {
          const slot = l08?.slots?.[i];
          const card = slot ? punchcardById(slot.cardId) : null;
          const col = !slot ? '#262926' : card?.forbidden ? '#ff4a4a' : '#4dff88';
          const row = Math.floor(i / 4), colIdx = i % 4;
          return (
            <mesh key={i} position={[-0.24 + colIdx * 0.16, 1.44 - row * 0.22, 0.40]}>
              <boxGeometry args={[0.11, 0.14, 0.03]} />
              <meshStandardMaterial color="#151515" emissive={col} emissiveIntensity={slot ? 1.9 : 0.2} />
            </mesh>
          );
        })}

        {/* Левая и правая гофрированные руки; в правой — указка */}
        <group position={[-0.58, 1.52, 0]}>
          <mesh position-y={-0.25} material={teal} castShadow><cylinderGeometry args={[0.1, 0.09, 0.62, 10]} /></mesh>
          <mesh position={[0, -0.58, 0.14]} material={brass}><sphereGeometry args={[0.11, 10, 8]} /></mesh>
        </group>
        <group ref={armRef} position={[0.58, 1.52, 0]}>
          <mesh position-y={-0.25} material={teal} castShadow><cylinderGeometry args={[0.1, 0.09, 0.62, 10]} /></mesh>
          <mesh position={[0, -0.52, 0.42]} rotation-x={Math.PI / 2} material={brass}><cylinderGeometry args={[0.025, 0.015, 0.85, 8]} /></mesh>
        </group>

        {/* Поворотная голова-телевизор с CRT-лицом и школьным звонком-антенной */}
        <group ref={headRef} position-y={2.2}>
          <mesh material={cream} castShadow><boxGeometry args={[0.68, 0.52, 0.56]} /></mesh>
          <mesh position={[0, 0, 0.29]}><planeGeometry args={[0.52, 0.36]} /><meshStandardMaterial color="#0b140d" emissive={faceColor} emissiveIntensity={1.5} /></mesh>
          {/* Наушники-динамики */}
          {[-0.38, 0.38].map((ex, i) => <mesh key={i} position={[ex, 0, 0]} rotation-z={Math.PI / 2} material={brass}><cylinderGeometry args={[0.14, 0.14, 0.08, 12]} /></mesh>)}
          {/* Антенна и колокольчик */}
          <mesh position-y={0.44} material={dark}><cylinderGeometry args={[0.02, 0.02, 0.38, 6]} /></mesh>
          <mesh position-y={0.66} material={brass}><coneGeometry args={[0.11, 0.15, 12]} /></mesh>
        </group>
      </group>
    </group>
  );
}

// ============================================================================
// 4. СИЛОВАЯ БРОНЯ «ВИТЯЗЬ» / ПОСТ-14 (L05 — вопрос #2)
// ============================================================================

function VityazPowerArmor({ l05 }: { l05?: MsgMednogorsk['l05'] }) {
  const rootRef = useRef<THREE.Group>(null!);
  const lLegRef = useRef<THREE.Group>(null!);
  const rLegRef = useRef<THREE.Group>(null!);
  const torsoRef = useRef<THREE.Group>(null!);

  const olive = useMemo(() => std({ color: '#4c5945', metalness: 0.68, roughness: 0.44 }), []);
  const steel = useMemo(() => std({ color: '#585e62', metalness: 0.78, roughness: 0.38 }), []);
  const dark = useMemo(() => std({ color: '#222628', metalness: 0.82, roughness: 0.46 }), []);
  const starRed = useMemo(() => std({ color: '#a82c24', metalness: 0.35, roughness: 0.55 }), []);
  const hazard = useMemo(() => std({ color: '#d8a428', metalness: 0.25, roughness: 0.6 }), []);
  const visorMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#1a0a04', emissive: '#ffaa2b', emissiveIntensity: 2.6 }), []);
  const coreMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#0d1a26', emissive: '#48c8ff', emissiveIntensity: 2.2 }), []);

  useFrame(({ clock }, dt) => {
    if (levelAt(net.me.x) !== 4 || !rootRef.current) return;
    const tx = l05?.x ?? VITYAZ_ROUTE[0][0];
    const tz = l05?.z ?? VITYAZ_ROUTE[0][1];
    const tyaw = l05?.yaw ?? 0;
    const lerpK = 1 - Math.exp(-dt * 6);
    rootRef.current.position.x = THREE.MathUtils.lerp(rootRef.current.position.x, tx, lerpK);
    rootRef.current.position.z = THREE.MathUtils.lerp(rootRef.current.position.z, tz, lerpK);
    rootRef.current.rotation.y = tyaw;

    const marching = l05?.stage === 'patrol';
    const hostile = l05?.stage === 'hostile';
    visorMat.emissive.set(hostile ? '#ff2b2b' : l05?.outcome === 'guard_izdelie' ? '#58ff8a' : '#ffaa2b');
    const t = clock.elapsedTime;
    const stride = marching ? Math.sin(t * 5.2) * 0.42 : 0;
    if (lLegRef.current) lLegRef.current.rotation.x = stride;
    if (rLegRef.current) rLegRef.current.rotation.x = -stride;
    if (torsoRef.current) torsoRef.current.position.y = 1.48 + (marching ? Math.abs(Math.sin(t * 5.2)) * 0.08 : Math.sin(t * 1.4) * 0.02);
  });

  const gone = l05?.outcome === 'join_gang' || l05?.outcome === 'sold_order';
  if (gone) return null;

  return (
    <group ref={rootRef} position={[VITYAZ_ROUTE[0][0], 0, VITYAZ_ROUTE[0][1]]}>
      {/* Левая и правая мощные бронированные ноги с гидроприводами */}
      {[[-0.27, lLegRef], [0.27, rLegRef]].map(([lx, ref], idx) => (
        <group key={idx} ref={ref as any} position={[lx as number, 1.05, 0]}>
          <mesh position-y={-0.28} material={olive} castShadow><boxGeometry args={[0.34, 0.56, 0.38]} /></mesh>
          <mesh position={[0, -0.58, 0.14]} material={steel}><boxGeometry args={[0.3, 0.22, 0.2]} /></mesh>
          <mesh position-y={-0.82} material={steel} castShadow><cylinderGeometry args={[0.17, 0.21, 0.52, 10]} /></mesh>
          <mesh position={[0, -1.0, 0.08]} material={dark} castShadow><boxGeometry args={[0.36, 0.18, 0.54]} /></mesh>
        </group>
      ))}

      {/* Верхняя часть корпуса */}
      <group ref={torsoRef} position-y={1.48}>
        {/* Кираса, пояс и бронепластины */}
        <mesh material={olive} castShadow><boxGeometry args={[0.92, 0.88, 0.58]} /></mesh>
        <mesh position={[0, 0.1, 0.31]} material={steel} castShadow><boxGeometry args={[0.76, 0.56, 0.12]} /></mesh>
        <mesh position={[0, 0.16, 0.39]} material={starRed}><boxGeometry args={[0.22, 0.22, 0.04]} /></mesh>
        <mesh position={[0, -0.34, 0]} material={hazard}><boxGeometry args={[0.96, 0.12, 0.62]} /></mesh>

        {/* Массивные купольные наплечники «Витязя» */}
        {[-0.66, 0.66].map((sx, idx) => (
          <group key={idx} position={[sx, 0.34, 0]}>
            <mesh material={olive} castShadow><sphereGeometry args={[0.34, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68]} /></mesh>
            <mesh position-y={-0.06} material={hazard}><cylinderGeometry args={[0.35, 0.36, 0.08, 14]} /></mesh>
            {/* Бронированная рука + перчатка */}
            <mesh position={[idx ? 0.06 : -0.06, -0.44, 0.08]} rotation-x={-0.3} material={steel} castShadow><cylinderGeometry args={[0.14, 0.13, 0.68, 10]} /></mesh>
            <mesh position={[idx ? 0.04 : -0.04, -0.78, 0.28]} material={dark} castShadow><boxGeometry args={[0.24, 0.24, 0.3]} /></mesh>
          </group>
        ))}

        {/* Караульная винтовка поперёк груди */}
        <mesh position={[0.12, -0.18, 0.52]} rotation={[0, 0.2, 0.14]} material={dark} castShadow><boxGeometry args={[1.18, 0.14, 0.14]} /></mesh>

        {/* Шлем с узким светящимся визором, респиратором и радиоантенной */}
        <group position-y={0.68}>
          <mesh material={olive} castShadow><sphereGeometry args={[0.29, 14, 12]} /></mesh>
          <mesh position={[0, -0.08, 0.12]} material={steel}><boxGeometry args={[0.42, 0.26, 0.34]} /></mesh>
          <mesh position={[0, 0.03, 0.30]} material={visorMat}><boxGeometry args={[0.34, 0.085, 0.05]} /></mesh>
          <mesh position={[0.26, 0.14, 0.06]} material={hazard}><cylinderGeometry args={[0.06, 0.06, 0.12, 8]} /></mesh>
          <mesh position={[-0.26, 0.45, -0.1]} material={dark}><cylinderGeometry args={[0.015, 0.02, 0.72, 6]} /></mesh>
        </group>

        {/* Реактивный ранец и термоядерный блок за спиной */}
        <group position={[0, 0.1, -0.46]}>
          <mesh material={steel} castShadow><boxGeometry args={[0.72, 0.78, 0.38]} /></mesh>
          <mesh position-y={0.08} material={coreMat}><cylinderGeometry args={[0.16, 0.16, 0.46, 12]} /></mesh>
          {[-0.24, 0.24].map((tx, i) => (
            <group key={i} position={[tx, -0.22, -0.16]} rotation-x={0.25}>
              <mesh material={dark} castShadow><cylinderGeometry args={[0.11, 0.15, 0.42, 10]} /></mesh>
              <mesh position-y={-0.22} material={coreMat}><cylinderGeometry args={[0.1, 0.08, 0.08, 10]} /></mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}

// ============================================================================
// 5. МОНОРЕЛЬС «СТРЕЛА»: ОПОРЫ, СТАНЦИИ С МОЗАИКАМИ И ВАГОН «СТРЕЛА-3» (L07 — вопрос #4)
// ============================================================================

function StrelaMonorail({ l07 }: { l07?: MsgMednogorsk['l07'] }) {
  const trainRef = useRef<THREE.Group>(null!);
  const fireRef = useRef<THREE.PointLight>(null!);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#8a867e' }), []);
  const steel = useMemo(() => std({ color: '#4f5559', metalness: 0.7, roughness: 0.45 }), []);
  const dark = useMemo(() => std({ color: '#1c1f22', metalness: 0.75, roughness: 0.5 }), []);
  const liveryTex = useMemo(makeStrelaLiveryTexture, []);
  const liveryMat = useMemo(() => new THREE.MeshStandardMaterial({ map: liveryTex, metalness: 0.38, roughness: 0.42 }), [liveryTex]);
  const windowMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#241c12', emissive: '#ffcf78', emissiveIntensity: 1.4 }), []);
  const lampMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff2be', emissiveIntensity: 3.2 }), []);

  const mosaicMats = useMemo(() => STRELA_STATIONS.map(st =>
    new THREE.MeshStandardMaterial({ map: makeMosaicTexture(st.name, l07?.mural ?? null), roughness: 0.65 }),
  ), [l07?.mural]);

  // Сегменты балки пути по сплайну
  const beams = useMemo(() => {
    const out: { mx: number; mz: number; len: number; yaw: number }[] = [];
    for (let i = 0; i < STRELA_SPLINE.length - 1; i++) {
      const [ax, az] = STRELA_SPLINE[i], [bx, bz] = STRELA_SPLINE[i + 1];
      out.push({ mx: (ax + bx) / 2, mz: (az + bz) / 2, len: Math.hypot(bx - ax, bz - az), yaw: Math.atan2(bx - ax, bz - az) });
    }
    return out;
  }, []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4 || !trainRef.current) return;
    const isRunning = !!(l07?.running || net.legends.flags.strela_running);
    if (l07?.rideActive) {
      trainRef.current.position.set(l07.trainX, 5.4, l07.trainZ);
      trainRef.current.rotation.set(0, l07.trainYaw, (l07.rideTilt ?? 0) * 0.25);
    } else if (isRunning) {
      const powerMode = (l07?.powerMode ?? (net.legends.flags.izdelie_bomb === 'sun' ? 'sun2' : 'generators')) as 'sun2' | 'generators';
      const sch = strelaScheduleAt(net.worldTimeNow(), powerMode);
      trainRef.current.position.set(sch.x, 5.4, sch.z);
      trainRef.current.rotation.set(0, sch.yaw, 0);
    } else {
      // Стоит в депо станции «Изделие»
      trainRef.current.position.set(STRELA_STATIONS[1].x, 5.4, STRELA_STATIONS[1].z);
      trainRef.current.rotation.set(0, 1.1, 0);
    }
    if (fireRef.current) {
      const fl = l07?.fireLevel ?? 0;
      fireRef.current.intensity = fl > 0 ? (fl / 100) * (4 + Math.sin(clock.elapsedTime * 18) * 1.5) : 0;
    }
  });

  return (
    <group>
      {/* Эстакада монорельса: железобетонные балки и Т-образные опоры */}
      {beams.map((b, i) => (
        <mesh key={i} position={[b.mx, 4.9, b.mz]} rotation-y={b.yaw} material={concrete} castShadow receiveShadow>
          <boxGeometry args={[1.15, 0.95, b.len]} />
        </mesh>
      ))}
      {STRELA_SPLINE.map(([px, pz], i) => (
        <group key={i} position={[px, 0, pz]}>
          <mesh position-y={2.4} material={concrete} castShadow><boxGeometry args={[1.35, 4.8, 1.35]} /></mesh>
          <mesh position-y={4.55} material={concrete} castShadow><boxGeometry args={[2.8, 0.55, 1.6]} /></mesh>
        </group>
      ))}

      {/* 3 ремонтируемые опоры (видимое состояние: broken / lifted / leveled / welded) */}
      {STRELA_PYLONS.map(p => {
        const st = l07?.pylons?.[p.id];
        const welded = st?.stage === 'welded' || !!net.legends.flags.strela_running;
        const liftY = welded ? 0 : -0.8 + ((st?.lift ?? 0) / 100) * 0.8;
        const tiltZ = welded ? 0 : ((st?.levelOffset ?? 22) * Math.PI) / 180 * 0.45;
        return (
          <group key={p.id} position={[p.x, 0, p.z]}>
            <mesh position={[0, 2.3 + liftY, 0]} rotation-z={tiltZ} material={concrete} castShadow><boxGeometry args={[1.55, 4.6, 1.55]} /></mesh>
            {/* Гидравлический домкрат и сигнальный маяк опоры */}
            {!welded && <mesh position={[1.15, 1.1, 0]} material={std({ color: '#c43b28', metalness: 0.55, roughness: 0.45 })}><cylinderGeometry args={[0.24, 0.3, 2.2, 10]} /></mesh>}
            <mesh position={[0, 5.65, 0]}><sphereGeometry args={[0.22, 10, 8]} /><meshStandardMaterial color="#111" emissive={welded ? '#45ff7a' : '#ff5530'} emissiveIntensity={2.2} /></mesh>
          </group>
        );
      })}

      {/* 3 станции с мозаиками «Солнце в ладонях» */}
      {STRELA_STATIONS.map((st, idx) => (
        <group key={st.id} position={[st.x, 0, st.z + 5.2]}>
          <mesh position-y={0.4} material={concrete} castShadow receiveShadow><boxGeometry args={[11, 0.8, 4.2]} /></mesh>
          <mesh position={[0, 3.8, -1.6]} material={concrete} castShadow><boxGeometry args={[11, 0.35, 4.6]} /></mesh>
          {[-4.8, 4.8].map((cx, j) => <mesh key={j} position={[cx, 2.2, -1.6]} material={steel} castShadow><cylinderGeometry args={[0.18, 0.22, 3.2, 8]} /></mesh>)}
          <mesh position={[0, 2.25, -3.55]} material={mosaicMats[idx]}><planeGeometry args={[7.4, 2.7]} /></mesh>
        </group>
      ))}

      {/* Обтекаемый вагон монорельса «Стрела-3» */}
      <group ref={trainRef} position={[STRELA_STATIONS[1].x, 5.4, STRELA_STATIONS[1].z]}>
        {/* Охватывающая тележка-юбка на балке */}
        <mesh position-y={0.15} material={dark} castShadow><boxGeometry args={[2.1, 0.9, 10.6]} /></mesh>
        {/* Главный кузов вагона */}
        <mesh position-y={1.65} material={liveryMat} castShadow receiveShadow><boxGeometry args={[2.75, 2.35, 11.2]} /></mesh>
        {/* Скруглённая крыша и блоки кондиционирования */}
        <mesh position-y={2.95} material={steel} castShadow><boxGeometry args={[2.4, 0.36, 10.6]} /></mesh>
        {[-3.2, 0, 3.2].map((oz, i) => <mesh key={i} position={[0, 3.24, oz]} material={dark}><boxGeometry args={[1.35, 0.26, 1.5]} /></mesh>)}
        {/* Аэродинамические обтекатели носа и хвоста + прожекторы */}
        {[-1, 1].map((dir, i) => (
          <group key={i} position={[0, 1.6, dir * 5.95]}>
            <mesh rotation-x={(dir * Math.PI) / 2} material={liveryMat} castShadow><cylinderGeometry args={[0.85, 1.38, 1.35, 12]} /></mesh>
            <mesh position={[0, 0.35, dir * 0.58]} material={windowMat}><boxGeometry args={[1.65, 0.65, 0.24]} /></mesh>
            <mesh position={[0, -0.35, dir * 0.72]} material={lampMat}><sphereGeometry args={[0.24, 10, 8]} /></mesh>
          </group>
        ))}
        {/* Панорамные окна по обоим бортам */}
        {[-4, -2, 0, 2, 4].map((wz, i) => (
          <group key={i}>
            <mesh position={[1.4, 1.9, wz]} rotation-y={Math.PI / 2} material={windowMat}><planeGeometry args={[1.55, 0.92]} /></mesh>
            <mesh position={[-1.4, 1.9, wz]} rotation-y={-Math.PI / 2} material={windowMat}><planeGeometry args={[1.55, 0.92]} /></mesh>
          </group>
        ))}
        <pointLight ref={fireRef} position={[0, 2.2, 1.5]} color="#ff6a18" distance={14} intensity={0} />
      </group>
    </group>
  );
}

// ============================================================================
// 6. РАДИОВЫШКА «ВОЛНА» (L10) + ОРИЕНТИРЫ L09
// ============================================================================

function VolnaRadioTower({ l10 }: { l10?: MsgMednogorsk['l10'] }) {
  const ringRef = useRef<THREE.Mesh>(null!);
  const beaconRef = useRef<THREE.MeshStandardMaterial>(null!);
  const red = useMemo(() => std({ color: '#b53428', metalness: 0.55, roughness: 0.45 }), []);
  const white = useMemo(() => std({ color: '#dcd7c8', metalness: 0.45, roughness: 0.5 }), []);
  const steel = useMemo(() => std({ color: '#464d52', metalness: 0.72, roughness: 0.48 }), []);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 2.5, { color: '#78746c' }), []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    if (beaconRef.current) {
      beaconRef.current.emissiveIntensity = l10?.live ? 3.5 : 1 + Math.sin(t * 3) * 0.8;
      beaconRef.current.emissive.set(l10?.ending === 'remembering' ? '#58ff96' : l10?.live ? '#ffd452' : '#ff3a28');
    }
    if (ringRef.current) {
      ringRef.current.visible = !!l10?.live;
      if (l10?.live) {
        const s = 1 + ((t * 1.4) % 4) * 5.5;
        ringRef.current.scale.set(s, s, 1);
      }
    }
  });

  return (
    <group>
      {/* Радиовышка «Волна» */}
      <group position={[VOLNA_TOWER_POS.x, 0, VOLNA_TOWER_POS.z]}>
        {/* Аппаратная будка DJ Лёни */}
        <mesh position={[3.6, 1.5, 0]} material={concrete} castShadow receiveShadow><boxGeometry args={[4.4, 3.0, 4.0]} /></mesh>
        {/* Красно-белая ферменная мачта (5 ярусов) */}
        {[0, 1, 2, 3, 4].map(tier => {
          const y = 2.4 + tier * 4.6;
          const r1 = 2.2 - tier * 0.34, r2 = Math.max(0.35, r1 - 0.34);
          return (
            <group key={tier} position-y={y}>
              <mesh material={tier % 2 === 0 ? red : white} castShadow><cylinderGeometry args={[r2, r1, 4.4, 4, 1, true]} /></mesh>
              <mesh position-y={2.1} material={steel}><boxGeometry args={[r2 * 2.1, 0.16, r2 * 2.1]} /></mesh>
            </group>
          );
        })}
        {/* Релейные тарелки и маяк на вершине */}
        <mesh position={[0.9, 17, 0]} rotation-z={-Math.PI / 2} material={white}><coneGeometry args={[0.9, 0.55, 14]} /></mesh>
        <mesh position={[-0.9, 19.5, 0]} rotation-z={Math.PI / 2} material={white}><coneGeometry args={[0.75, 0.45, 14]} /></mesh>
        <mesh position-y={24.2}><sphereGeometry args={[0.42, 12, 10]} /><meshStandardMaterial ref={beaconRef} color="#200" emissive="#ff3a28" emissiveIntensity={2} /></mesh>
        {/* Расходящееся кольцо эфира при live-трансляции */}
        <mesh ref={ringRef} position-y={24.2} rotation-x={Math.PI / 2} visible={false}>
          <ringGeometry args={[0.9, 1.15, 32]} />
          <meshBasicMaterial color="#ffd86b" transparent opacity={0.55} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Ориентиры L09: сумка Сыча у шоссе и тренога с биноклем на холме */}
      <group position={[L09_SYCH_POS.x, 0, L09_SYCH_POS.z]}>
        <mesh position-y={0.35} material={std({ color: '#4d3624', roughness: 0.9 })} castShadow><boxGeometry args={[1.1, 0.5, 0.65]} /></mesh>
        <mesh position={[0.7, 0.2, 0.3]} material={std({ color: '#2b2d2a', metalness: 0.6 })}><cylinderGeometry args={[0.32, 0.32, 0.18, 12]} /></mesh>
      </group>
      <group position={[L09_OVERLOOK_POS.x, 0, L09_OVERLOOK_POS.z]}>
        <mesh position-y={0.85} material={steel}><cylinderGeometry args={[0.04, 0.36, 1.7, 3]} /></mesh>
        <mesh position={[0, 1.72, 0]} rotation-y={-2.2} material={std({ color: '#2b3033', metalness: 0.7 })}><boxGeometry args={[0.32, 0.16, 0.42]} /></mesh>
      </group>
    </group>
  );
}

/** Главный 3D-компонент Медногорской линии для сцены Surface.tsx */
export function Mednogorsk3D({ state: propState }: { state?: MsgMednogorsk }) {
  const st = useMednogorskState(propState);
  const agitated = !!(st?.l02.desyncWarn || (st?.l02.birdsActive ?? 0) > 0);
  return (
    <group name="mednogorsk-world">
      <OkoTelescope l02={st?.l02} />
      <RattlebirdFlock agitated={agitated} />
      <AltynTeacherBot l08={st?.l08} />
      <VityazPowerArmor l05={st?.l05} />
      <StrelaMonorail l07={st?.l07} />
      <VolnaRadioTower l10={st?.l10} />
    </group>
  );
}

// ============================================================================
// РЕТРО-CRT HUD ДЛЯ ВСЕХ 6 КВЕСТОВ (L02, L08, L09, L05, L07, L10)
// ============================================================================

const barStyle = (pct: number, col = 'var(--amber)'): React.CSSProperties => ({
  width: `${Math.max(0, Math.min(100, pct))}%`,
  height: '100%',
  background: col,
  transition: 'width .15s',
});

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '6px 8px', background: 'rgba(0,0,0,0.65)',
  border: '1px solid var(--amber)', color: 'var(--amber)', font: '14px var(--m)', outline: 'none',
};

export function MednogorskHud({
  state: propState,
  onCmd,
}: {
  state?: MsgMednogorsk;
  onCmd?: (msg: Record<string, unknown>) => void;
}) {
  const st = useMednogorskState(propState);
  const [replyText, setReplyText] = useState('');
  const [passInput, setPassInput] = useState('');
  const [l10Speech, setL10Speech] = useState('');
  const [selSlot, setSelSlot] = useState(0);

  const send = (msg: Record<string, unknown>) => {
    sfx('ui');
    if (onCmd) onCmd(msg);
    else net.legendsCmd(msg);
  };

  useEffect(() => {
    if (!st) return;
    const anyOpen = st.l02.openPanel !== 'none' || st.l08.openPanel || st.l09.openPanel || st.l05.openPanel || st.l07.openPanel !== 'none' || st.l10.openPanel;
    if (!anyOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (st.l02.openPanel !== 'none') send({ do: 'l02_close' });
      else if (st.l08.openPanel) send({ do: 'l08_close' });
      else if (st.l09.openPanel) send({ do: 'l09_close' });
      else if (st.l05.openPanel) send({ do: 'l05_close' });
      else if (st.l07.openPanel !== 'none') send({ do: 'l07_close' });
      else if (st.l10.openPanel) send({ do: 'l10_close' });
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [st]);

  if (!st) return null;

  // — 1. L02: Пеленгатор (91,7 МГц) и двух-осевое наведение тарелки «Око» —
  if (st.l02.openPanel === 'df') {
    const { readings, tri } = st.l02;
    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead"><b>ПЕЛЕНГАТОР «ПУЛЬС-3» · {OKO_FREQ}</b><span>L02 · ПОСЛЕДНИЙ СЕАНС ЗОТОВА</span></div>
          <p className="legsub">Снимайте пеленги с двух точек (дуэт ≥ 150 м, соло ≥ 90 м). Каждый новый замер уменьшает шум.</p>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 10 }}>
            <svg width={104} height={104} viewBox="0 0 104 104" style={{ border: '1px solid var(--amber)', background: 'rgba(0,0,0,0.5)', flex: 'none' }}>
              <circle cx={52} cy={52} r={44} fill="none" stroke="rgba(255,196,80,0.3)" />
              <text x={52} y={13} fill="#ffc450" fontSize={10} textAnchor="middle">С</text>
              {readings.map(r => {
                const rad = (r.bearingDeg * Math.PI) / 180;
                return <line key={r.id} x1={52} y1={52} x2={52 + Math.sin(rad) * 42} y2={52 - Math.cos(rad) * 42} stroke="#59ff88" strokeWidth={2} />;
              })}
              <circle cx={52} cy={52} r={3} fill="#ffc450" />
            </svg>
            <div style={{ flex: 1, fontSize: 13 }}>
              <div className={tri.ok ? 'legnote' : 'legsub'}>{tri.hint}</div>
              <div>Замеров: {readings.length} · База: {tri.maxBaseline} м</div>
              {readings.slice(-3).map(r => (
                <div key={r.id} style={{ opacity: 0.85 }}>{r.byName}: {r.bearingDeg}° (±{r.noiseDeg}°) из ({r.x}, {r.z})</div>
              ))}
            </div>
          </div>
          <div className="legfoot">
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="pbtn" onClick={() => send({ do: 'l02_df_measure' })}>[СНЯТЬ ПЕЛЕНГ]</button>
              <button className="pbtn" onClick={() => send({ do: 'l02_df_clear' })}>[СБРОС]</button>
            </div>
            <button className="pbtn" onClick={() => send({ do: 'l02_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  if (st.l02.openPanel === 'dish') {
    const { az, el, signal, locked, desyncWarn, answered, signalStage } = st.l02;
    const pct = Math.round(signal * 100);
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>ПУЛЬТ РАДИОТЕЛЕСКОПА «ОКО» · {OKO_FREQ}</b>
            <span>СИГНАЛ {pct}% · ТОН #{signalStage}</span>
          </div>
          <div className="pwrbar"><b style={barStyle(pct, locked ? '#58ff8a' : 'var(--amber)')} /></div>
          {!locked ? (
            <>
              <p className="legsub">Две ручки: крутите АЗИМУТ и УГОЛ МЕСТА синхронно, чтобы поймать пик сигнала (рассинхрон будит стаю трещоток!).</p>
              <div className="legbody split">
                <div className="legcol">
                  <div className="legtitle">ОСЬ 1 · АЗИМУТ: {az}°</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'az', delta: -12 })}>[◀ −12°]</button>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'az', delta: 4 })}>[+4° ▶]</button>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'az', delta: 12 })}>[+12° ▶▶]</button>
                  </div>
                </div>
                <div className="legcol">
                  <div className="legtitle">ОСЬ 2 · УГОЛ МЕСТА: {el}°</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'el', delta: -8 })}>[▼ −8°]</button>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'el', delta: 4 })}>[+4° ▲]</button>
                    <button className="pbtn" onClick={() => send({ do: 'l02_dish_turn', axis: 'el', delta: 8 })}>[+8° ▲▲]</button>
                  </div>
                </div>
              </div>
              {desyncWarn && <div className="legnote bad">РАССИНХРОН ЛЕБЁДОК! Скрип редуктора поднял стаю птиц-трещоток!</div>}
            </>
          ) : !answered ? (
            <div className="legacts">
              <div className="legnote">ТАРЕЛКА НАВЕДЕНА! Выберите, что отправить в небо на частоте {OKO_FREQ}:</div>
              <button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'zotov_tape' as OkoReplyKind })}>[1. ОТПРАВИТЬ ПЛЁНКУ ГОРДЕЯ ЗОТОВА]</button>
              <button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'voices' as OkoReplyKind })}>[2. ОТПРАВИТЬ «ГОЛОСА МЕДНОГОРСКА» (≥ 6 ПЛЁНОК)]</button>
              <div style={{ display: 'flex', gap: 8 }}>
                <input style={inputStyle} value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Своё послание в небо…" />
                <button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'custom' as OkoReplyKind, text: replyText })}>[3. ОТПРАВИТЬ]</button>
              </div>
            </div>
          ) : (
            <div className="legnote">Ответ отправлен в небо. «Око» открыто для быстрого перемещения. Через 7 игровых дней проверьте {OKO_FREQ} снова…</div>
          )}
          <div className="legfoot">
            <span>Бункер: {st.l02.bunkerOpen ? 'ОТКРЫТ' : 'ЗАПЕРТ'}</span>
            <button className="pbtn" onClick={() => send({ do: 'l02_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // — 2. L08: Сборщик перфокарт Алтына + Первый урок —
  if (st.l08.openPanel) {
    const { myCards, slots, locked, reflashable, personaTitle, quizQuestion, quizDone } = {
      ...st.l08,
      reflashable: st.l08.reflashesLeft > 0,
    };
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>РОБОТ-УЧИТЕЛЬ АЛТЫН · ПЕРФОКАРТЫ</b>
            <span>{personaTitle ?? `НАЙДЕНО ${st.l08.totalFound}/${PUNCHCARDS.length}`}</span>
          </div>
          {locked && quizQuestion ? (
            <div className="legacts">
              <div className="legtitle">ПЕРВЫЙ УРОК · ВОПРОС {st.l08.quizIdx + 1}</div>
              <div className="legmanual">{quizQuestion.q}</div>
              {quizQuestion.options.map((opt, idx) => (
                <button key={idx} className="pbtn" onClick={() => send({ do: 'l08_quiz_answer', choice: idx })}>
                  [{idx + 1}] {opt}
                </button>
              ))}
            </div>
          ) : (
            <div className="legbody split">
              <div className="legcol">
                <div className="legtitle">СЛОТЫ В ГРУДИ АЛТЫНА (1 = ГЛАВНАЯ ЧЕРТА)</div>
                <div className="pwrgrid">
                  {slots.map((s, i) => {
                    const card = s ? punchcardById(s.cardId) : null;
                    return (
                      <button
                        key={i}
                        className={`pwrnode${s ? ' on' : ''}`}
                        style={{ outline: selSlot === i ? '2px solid #59ff88' : 'none' }}
                        onClick={() => {
                          if (!locked && s && s.ownerId === net.id) send({ do: 'l08_slot_clear', slot: i });
                          else setSelSlot(i);
                        }}
                      >
                        <span>#{i + 1} {card ? card.name : '— пусто —'}</span>
                        <b>{s ? `${s.ownerName}${card?.forbidden ? ' · 2076' : ''}` : 'выбрать слот'}</b>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="legcol">
                <div className="legtitle">ВАШИ ПЕРФОКАРТЫ ({myCards.length}) → В СЛОТ #{selSlot + 1}</div>
                <p className="legsub">Каждый игрок вставляет только свои найденные карты. Узнаваемые сочетания: Учитель, Философ, Страж, Бунтарь.</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 185, overflowY: 'auto' }}>
                  {myCards.map(id => {
                    const c = punchcardById(id);
                    if (!c) return null;
                    return (
                      <button key={id} className="pbtn" disabled={locked} onClick={() => send({ do: 'l08_slot_set', slot: selSlot, cardId: id })}>
                        {c.forbidden ? '★ ' : ''}{c.name}
                      </button>
                    );
                  })}
                  {myCards.length === 0 && <span className="legsub">Соберите перфокарты в классах школы-интерната №1!</span>}
                </div>
              </div>
            </div>
          )}
          {st.l08.speech && <div className="legnote">{st.l08.speech}</div>}
          <div className="legfoot">
            <div style={{ display: 'flex', gap: 8 }}>
              {!locked && <button className="pbtn" onClick={() => send({ do: 'l08_commit' })}>[ЗАПУСТИТЬ АЛТЫНА]</button>}
              {locked && reflashable && <button className="pbtn" onClick={() => send({ do: 'l08_reflash' })}>[ПЕРЕПРОШИТЬ (ОСТАЛОСЬ {st.l08.reflashesLeft})]</button>}
              {quizDone && <span>Урок пройден ({st.l08.quizScore} верных)</span>}
            </div>
            <button className="pbtn" onClick={() => send({ do: 'l08_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // — 3. L09: Прикрытие на «Колесе» и порванный дневник Сыча —
  if (st.l09.openPanel) {
    const s = st.l09;
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>ПРИКРЫТИЕ «СЫЧ» · БАЗА «КОЛЕСО»</b>
            <span style={{ color: s.suspicion >= 70 ? '#ff6a4a' : 'var(--amber)' }}>ПОДОЗРЕНИЕ {s.suspicion}/100 {s.blown ? '· ПРОВАЛ!' : ''}</span>
          </div>
          <div className="pwrbar"><b style={barStyle(s.suspicion, s.suspicion >= 70 ? '#ff5538' : '#e2b838')} /></div>
          <div className="legbody split">
            <div className="legcol">
              <div className="legtitle">ЦЕЛИ ВНУТРИ И ПРИКРЫТИЕ</div>
              <div className="legsub">
                Маска: <b>{s.wearingMask ? 'НАДЕТА' : 'СНЯТА!'}</b> · Ворота: <b>{s.gateOpened ? 'ОТКРЫТЫ' : `пароль «${L09_GATE_PASS}»`}</b>
              </div>
              <div className="legsub">
                Общак: {s.stashLooted ? '✓' : '—'} · Пленные: {s.prisonersFreed}/{L09_PRISONERS_TOTAL} · Жгут: {s.zhgutEscorted ? '✓' : '—'} · Топливо: {s.fuelSabotaged ? '✓' : '—'}
              </div>
              {s.activeCheck ? (
                <div className="legacts">
                  <div className="legmanual"><b>{s.activeCheck.asker}:</b> {s.activeCheck.question} <i>(ответ в половине {s.activeCheck.diaryHalf}!)</i></div>
                  {s.activeCheck.options.map((o, i) => (
                    <button key={i} className="pbtn" onClick={() => send({ do: 'l09_answer_check', choice: i })}>[{i + 1}] {o}</button>
                  ))}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button className="pbtn" onClick={() => send({ do: 'l09_toggle_mask' })}>[МАСКА]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l09_camp_action', kind: 'drink' })}>[ВЫПИТЬ −12]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l09_camp_action', kind: 'pit' })}>[РИНГ −18]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l09_camp_action', kind: 'curse_order' })}>[РУГАТЬ ОРДЕН −10]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l09_trigger_check' })}>[ПРОВЕРКА РЕЙДЕРА]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l09_escape' })}>[УЙТИ С БАЗЫ]</button>
                </div>
              )}
            </div>
            <div className="legcol">
              <div className="legtitle">ПОРВАННЫЙ ДНЕВНИК СЫЧА · ВАША ПОЛОВИНА: {s.diaryHalf === 'both' ? 'А + Б (СОЛО)' : s.diaryHalf}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 205, overflowY: 'auto' }}>
                {s.diaryPages.map(pg => (
                  <div key={pg.id} className="legmanual" style={{ padding: '7px 10px', fontSize: 12 }}>
                    <b>{pg.title}</b><div>{pg.body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="legfoot">
            <span>Подсказывайте напарнику по рации — половины дневника разные!</span>
            <button className="pbtn" onClick={() => send({ do: 'l09_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // — 4. L05: Последний патруль «Витязя» (Пост-14) и пароль —
  if (st.l05.openPanel) {
    const s = st.l05;
    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead">
            <b>ПОСТ-14 · СИЛОВАЯ БРОНЯ «ВИТЯЗЬ»</b>
            <span>МАРШРУТ {s.waypoint + 1}/{VITYAZ_ROUTE.length} · НЕВИННЫХ ПОТЕРЬ: {s.innocentsKilled}</span>
          </div>
          {s.stage === 'challenge' && (
            <div className="legacts">
              <div className="legmanual">{s.currentChallenge}</div>
              <div className="legsub">Попыток осталось: {s.triesLeft}/3. Можно ответить в общий чат (засчитывается ближайшему к броне!) или здесь:</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <input style={inputStyle} value={passInput} onChange={e => setPassInput(e.target.value)} placeholder="Введите довоенный отзыв…" />
                <button className="pbtn" onClick={() => { send({ do: 'l05_pass', text: passInput }); setPassInput(''); }}>[НАЗВАТЬ]</button>
              </div>
            </div>
          )}
          {s.stage === 'patrol' && (
            <div className="legacts">
              <p className="legsub">«Витязь» идёт по шоссе сам. Расчищайте дорогу впереди, чтобы он не расстрелял мирных!</p>
              {s.activeEncounter ? (
                <div className="legnote bad">
                  <b>В ОПАСНОСТИ: {s.activeEncounter.name}</b> — {s.activeEncounter.desc}
                  <div style={{ marginTop: 6 }}>
                    <button className="pbtn" onClick={() => send({ do: 'l05_clear_encounter', id: s.activeEncounter!.id })}>[УВЕСТИ МИРНЫХ С ПУТИ]</button>
                  </div>
                </div>
              ) : (
                <div className="legnote">Путь перед патрулём чист. Сопровождайте «Витязь» к Изделию…</div>
              )}
            </div>
          )}
          {s.stage === 'izdelie' && (
            <div className="legacts">
              <div className="legmanual">«Город на месте?» — Предъявите 3 доказательства окончания войны ({s.proofsShown.length}/3):</div>
              {VITYAZ_PROOFS.map(pr => (
                <button key={pr.id} className="pbtn" disabled={s.proofsShown.includes(pr.id)} onClick={() => send({ do: 'l05_show_proof', proofId: pr.id })}>
                  {s.proofsShown.includes(pr.id) ? '✓ ' : '[ПРЕДЪЯВИТЬ] '}{pr.name}
                </button>
              ))}
              {s.proofsShown.length >= 3 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  <button className="pbtn" onClick={() => send({ do: 'l05_decide', outcome: 'guard_izdelie' })}>[«ДА» — ОХРАНЯТЬ ИЗДЕЛИЕ]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l05_decide', outcome: 'join_gang' })}>[«НЕТ, ЕЩЁ НЕТ» — БРОНЯ «ВИТЯЗЬ» БАНДЕ]</button>
                  <button className="pbtn" onClick={() => send({ do: 'l05_decide', outcome: 'sold_order' })}>[ПРОДАТЬ ОРДЕНУ · 2000 КРЫШЕК]</button>
                </div>
              )}
            </div>
          )}
          {s.stage === 'done' && <div className="legnote">Смена Пост-14 завершена ({s.outcome}). Невинных потерь: {s.innocentsKilled}.</div>}
          <div className="legfoot">
            <span>Паролей открыто: {s.passwordsSolved}/3 · Найдено записей: {s.cluesFound.length}/3</span>
            <button className="pbtn" onClick={() => send({ do: 'l05_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // — 5. L07: Монорельс «Стрела» (ремонт опор вдвоём, рейс-оборона, расписание) —
  if (st.l07.openPanel === 'pylon') {
    const pid = st.l07.activePylonId ?? STRELA_PYLONS[0].id;
    const def = STRELA_PYLONS.find(p => p.id === pid) ?? STRELA_PYLONS[0];
    const py = st.l07.pylons[pid] ?? { stage: 'broken', lift: 0, levelOffset: 24, lifterId: null };
    return (
      <div className="hackwrap">
        <div className="legbox narrow">
          <div className="leghead"><b>РЕМОНТ ОПОРЫ · {def.name.toUpperCase()}</b><span>СТАДИЯ: {py.stage.toUpperCase()}</span></div>
          <p className="legsub">Цепочка: 1) Домкрат (≥85%) → 2) Нивелир (0 ± 4°) → 3) Сварка. Вдвоём быстрее и без отката!</p>
          <div className="legtitle">ДОМКРАТ: {Math.round(py.lift)}%</div>
          <div className="pwrbar"><b style={barStyle(py.lift, py.lift >= 85 ? '#58ff8a' : 'var(--amber)')} /></div>
          <div className="legtitle">НИВЕЛИР (ПЕРЕКОС): {py.levelOffset > 0 ? `+${py.levelOffset}°` : `${py.levelOffset}°`}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <button className="pbtn" disabled={py.stage === 'welded'} onClick={() => send({ do: 'l07_pylon_jack', pylonId: pid })}>[КАЧАТЬ ДОМКРАТ]</button>
            <button className="pbtn" disabled={py.lift < 85 || py.stage === 'welded'} onClick={() => send({ do: 'l07_pylon_level', pylonId: pid, delta: -6 })}>[НИВЕЛИР −6°]</button>
            <button className="pbtn" disabled={py.lift < 85 || py.stage === 'welded'} onClick={() => send({ do: 'l07_pylon_level', pylonId: pid, delta: 6 })}>[НИВЕЛИР +6°]</button>
            <button className="pbtn" disabled={py.stage !== 'leveled'} onClick={() => send({ do: 'l07_pylon_weld', pylonId: pid })}>[ЗАКРЕПИТЬ СВАРКОЙ]</button>
          </div>
          <div className="legfoot">
            <span>{def.hazardDesc}</span>
            <button className="pbtn" onClick={() => send({ do: 'l07_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  if (st.l07.openPanel === 'ride' || st.l07.openPanel === 'schedule') {
    const s = st.l07;
    const weldedCount = Object.values(s.pylons).filter(p => p.stage === 'welded').length;
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>МОНОРЕЛЬС «СТРЕЛА-3»</b>
            <span>{s.running ? 'ЛИНИЯ РАБОТАЕТ' : s.rideActive ? `РЕЙС ${Math.round(s.rideT * 100)}% · ХП ${s.wagonHp}%` : `ОПОР: ${weldedCount}/${STRELA_PYLONS.length}`}</span>
          </div>
          {s.rideActive ? (
            <div className="legacts">
              <div className="pwrbar"><b style={barStyle(s.rideT * 100, '#58ff8a')} /></div>
              <div className="legsub">
                Скорость: <b>{Math.round(s.rideSpeed * 100)}%</b> · Крен: <b style={{ color: s.rideTilt > 0.55 ? '#ff5a3a' : 'inherit' }}>{Math.round(s.rideTilt * 100)}%</b> · Огонь щитка: <b>{s.fireLevel}%</b> · Угроз: <b>{s.threatsLeft}</b>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="pbtn" onClick={() => send({ do: 'l07_speed', speed: Math.max(0.2, s.rideSpeed - 0.2) })}>[МАШИНИСТ: СБАВИТЬ]</button>
                <button className="pbtn" onClick={() => send({ do: 'l07_speed', speed: Math.min(1, s.rideSpeed + 0.2) })}>[МАШИНИСТ: ГАЗ]</button>
                <button className="pbtn" disabled={s.threatsLeft <= 0} onClick={() => send({ do: 'l07_shoot_threat' })}>[СТРЕЛОК: ОТБИТЬ НАЛЁТ ({s.threatsLeft})]</button>
                <button className="pbtn" disabled={s.fireLevel <= 0} onClick={() => send({ do: 'l07_extinguish' })}>[ПОЖАРНЫЙ: ТУШИТЬ ЩИТОК]</button>
              </div>
            </div>
          ) : s.running ? (
            <div className="legacts">
              <div className="legnote">{s.scheduleText}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button className="pbtn" onClick={() => send({ do: 'l07_travel', station: 'brod' })}>[ЕХАТЬ: РЖАВЫЙ БРОД]</button>
                <button className="pbtn" onClick={() => send({ do: 'l07_travel', station: 'izdelie' })}>[ЕХАТЬ: ИЗДЕЛИЕ]</button>
                <button className="pbtn" onClick={() => send({ do: 'l07_travel', station: 'gora' })}>[ЕХАТЬ: ГОРА МУСОРА]</button>
              </div>
              {!s.owner && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                  {(['scavengers', 'izdelie', 'syndicate'] as StrelaOwner[]).map(o => (
                    <button key={o} className="pbtn" onClick={() => send({ do: 'l07_choose_owner', owner: o })}>
                      [ОТДАТЬ: {o === 'scavengers' ? 'СБОРЩИКАМ (10%)' : o === 'izdelie' ? 'ИЗДЕЛИЮ (БЕСПЛАТНО)' : 'СИНДИКАТУ (900 КР)'}]
                    </button>
                  ))}
                </div>
              )}
              {!s.mural && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {(['yolka', 'mirra', 'king', 'gang'] as StrelaMural[]).map(m => (
                    <button key={m} className="pbtn" onClick={() => send({ do: 'l07_paint_mural', mural: m })}>
                      [МОЗАИКА: {m === 'yolka' ? 'ЁЛКА' : m === 'mirra' ? 'МИРРА' : m === 'king' ? 'КОРОЛЬ' : 'БАНДА'}]
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="legacts">
              <p className="legsub">Вагон «Стрела-3» в депо Изделия: {s.depoRepaired ? 'ПОЧИНЕН' : 'НУЖЕН РЕМОНТ 40'} · Починено опор: {weldedCount}/{STRELA_PYLONS.length}.</p>
              <div style={{ display: 'flex', gap: 8 }}>
                {!s.depoRepaired && <button className="pbtn" onClick={() => send({ do: 'l07_repair_depo' })}>[ПОЧИНИТЬ ВАГОН (РЕМОНТ 40)]</button>}
                <button className="pbtn" disabled={!s.depoRepaired || weldedCount < STRELA_PYLONS.length} onClick={() => send({ do: 'l07_start_ride' })}>[ЗАПУСТИТЬ ПЕРВЫЙ РЕЙС-ОБОРОНУ!]</button>
              </div>
            </div>
          )}
          <div className="legfoot">
            <span>Питание: {s.powerMode === 'sun2' ? '«Солнце-2»' : 'генераторы'}</span>
            <button className="pbtn" onClick={() => send({ do: 'l07_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  // — 6. L10: Пульт финального эфира «Помнящие» —
  if (st.l10.openPanel) {
    const s = st.l10;
    const foundTapes = VOICE_TAPES.filter(t => net.legends.tapes.found.includes(t.id));
    return (
      <div className="hackwrap">
        <div className="legbox">
          <div className="leghead">
            <b>РАДИОВЫШКА «ВОЛНА» · L10 «ПОМНЯЩИЕ»</b>
            <span>{s.live ? `В ЭФИРЕ ${s.progressPct}% · ВЫШКА ${s.towerHp}%` : s.ending ? L10_ENDINGS[s.ending].title.toUpperCase() : 'МОНТАЖ ПЕРЕДАЧИ'}</span>
          </div>
          {s.live ? (
            <div className="legacts">
              <div className="pwrbar"><b style={barStyle(s.progressPct, '#58ff8a')} /></div>
              <div className="legsub">Целостность вышки: {s.towerHp}% · Глушителей Свидетелей: {s.jammersActive}</div>
              {s.jammersActive > 0 && (
                <button className="pbtn" onClick={() => send({ do: 'l10_clear_jammer' })}>[СБИТЬ ГЛУШИТЕЛЬ СВИДЕТЕЛЕЙ ({s.jammersActive})]</button>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 165, overflowY: 'auto' }}>
                {s.reactions.map((r, i) => (
                  <div key={i} className="legnote"><b>{r.place} · {r.who}:</b> {r.text}</div>
                ))}
              </div>
            </div>
          ) : s.ending ? (
            <div className="legmanual">
              <b>{L10_ENDINGS[s.ending].title}</b>
              <p>{L10_ENDINGS[s.ending].epilogue}</p>
              {s.customSpeech && <p><i>«{s.customSpeech}»</i></p>}
            </div>
          ) : (
            <div className="legacts">
              {!s.ready && <div className="legnote">Рекомендуется: {s.missing.join(' · ')}</div>}
              <div className="legtitle">МОНТАЖНАЯ ДОРОЖКА ({L10_TAPE_SLOTS} СЛОТА «ГОЛОСОВ МЕДНОГОРСКА»)</div>
              <div className="pwrgrid">
                {s.slots.map((tid, idx) => {
                  const t = VOICE_TAPES.find(x => x.id === tid);
                  return (
                    <div key={idx} className="pwrnode on" style={{ cursor: 'default' }}>
                      <span>СЛОТ #{idx + 1}: {t ? t.title : '— пусто —'}</span>
                      <select
                        style={{ ...inputStyle, fontSize: 12, marginTop: 4 }}
                        value={tid ?? ''}
                        onChange={e => send({ do: 'l10_slot', slot: idx, tapeId: e.target.value || null })}
                      >
                        <option value="">— выбрать плёнку —</option>
                        {foundTapes.map(ft => <option key={ft.id} value={ft.id}>{ft.title} ({ft.who})</option>)}
                      </select>
                    </div>
                  );
                })}
              </div>
              <div className="legtitle" style={{ marginTop: 8 }}>ФИНАЛЬНЫЙ СЛОТ (КОНЦОВКА ДОЛИНЫ):</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(['zotov', 'own_word', 'silence'] as L10FinaleChoice[]).map(f => (
                  <button key={f} className="pbtn" style={{ outline: s.finale === f ? '2px solid #58ff8a' : 'none' }} onClick={() => send({ do: 'l10_finale', finale: f, speech: l10Speech })}>
                    [{f === 'zotov' ? 'ГОЛОС ЗОТОВА (ПОМНЯЩИЕ)' : f === 'own_word' ? 'СВОЁ СЛОВО' : 'ТИШИНА'}]
                  </button>
                ))}
              </div>
              {s.finale === 'own_word' && (
                <input
                  style={inputStyle}
                  value={l10Speech}
                  onChange={e => { setL10Speech(e.target.value); send({ do: 'l10_finale', finale: 'own_word', speech: e.target.value }); }}
                  placeholder="Ваши слова для эпилога Медной Долины…"
                />
              )}
              <button className="pbtn" onClick={() => send({ do: 'l10_start' })}>[ПУСТИТЬ ЭФИР НА ВСЮ ДОЛИНУ!]</button>
            </div>
          )}
          <div className="legfoot">
            <span>Найдено плёнок: {foundTapes.length}</span>
            <button className="pbtn" onClick={() => send({ do: 'l10_close' })}>[ЗАКРЫТЬ · ESC]</button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
