// Клиентский модуль M6.5 П7–П12 (Медногорская линия: L02, L08, L09, L05, L07, L10).
// Экспортирует:
// 1) Mednogorsk3D() — многодетальные процедурные 3D-модели:
//    — 60-метровая тарелка радиотелескопа «Око» с вращающейся чашей, фермами, бункером и лебёдками (вопрос #5)
//    — кружащая стая птиц-трещоток с анимированными крыльями (вопрос #6)
//    — школа и робот-учитель Алтын — School.tsx; силовая броня «Витязь» — та же, что у игрока (char/power.ts)
//    — бетонные опоры, станции с мозаиками и обтекаемый вагон монорельса «Стрела-3» по расписанию (вопрос #4)
//    — радиовышка «Волна» с импульсами финального эфира (L10)
// 2) MednogorskHud() — компактные ретро-CRT панели всех 6 заданий и 9 механик.
// 3) mednogorskStore — лёгкий стор для подключения сообщения Colyseus 'mednogorsk'.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { levelAt, SKIN_TONES, terrainAt, VOICE_TAPES,
  dishSignalQuality, type Look,
} from '@db/shared';
import {
  ALTYN_POS, ALTYN_SLOTS, L09_GATE_PASS, L09_POST_POS, L09_OVERLOOK_POS, L09_PRISONERS_TOTAL, L09_SYCH_POS, L09_ZHGUT_POS,
  L10_ENDINGS, OKO_BUNKER_POS, OKO_FREQ, OKO_INIT_AZ, OKO_INIT_EL, OKO_POS,
  OKO_WINCH_AZ_POS, OKO_WINCH_EL_POS, PUNCHCARDS, STRELA_PYLONS, STRELA_SPLINE, STRELA_STATIONS,
  VITYAZ_PROOFS, VITYAZ_ROUTE, VOLNA_TOWER_POS, punchcardById, strelaScheduleAt,
  type L10FinaleChoice, type MsgMednogorsk, type OkoReplyKind, type StrelaMural, type StrelaOwner, type VityazOutcome,
} from '../../../packages/shared/src/legends/mednogorsk.ts';
import { EFIR_NEED, efirVoice, efirVoices } from '@db/shared';
import { EfirBar } from './Efir';
import { net } from './net';
import { pbr } from './pbr';
import { sfx } from './sfx';
import { AltynPanel } from './AltynPanel';
import { School } from './School';
import { Sign } from './Surface';
import { createCharacter } from './char/character';
import { useCharacter } from './char/useCharacter';
import { isTalking, moveLips } from './voice';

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

// ============================================================================
// 1. РАДИОТЕЛЕСКОП «ОКО» (L02, 60-метровый класс, вращающаяся чаша + фермы + бункер)
// ============================================================================

function OkoTelescope({ l02 }: { l02?: MsgMednogorsk['l02'] }) {
  const azRef = useRef<THREE.Group>(null!);
  const elRef = useRef<THREE.Group>(null!);
  const beaconMat = useRef<THREE.MeshStandardMaterial>(null!);
  const dishTex = useMemo(makeDishTexture, []);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { proj: true, color: '#7d7a72' }), []);
  const rust = useMemo(() => pbr('rusty_metal_02', 2.5, { proj: true, metal: 0.65 }), []);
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
// 4. СИЛОВАЯ БРОНЯ «ВИТЯЗЬ» / ПОСТ-14 (L05): та же броня, что носит игрок, — идёт, стоит и целится обычными движениями
// ============================================================================

function VityazPowerArmor({ l05 }: { l05?: MsgMednogorsk['l05'] }) {
  const root = useRef<THREE.Group>(null!), ch = useRef<Awaited<ReturnType<typeof createCharacter>> | null>(null), last = useRef({ x: 0, z: 0, v: 0 });
  const gone = l05?.outcome === 'join_gang' || l05?.outcome === 'sold_order' || l05?.outcome === 'destroyed';
  useEffect(() => {
    if (gone) return; let dead = false;
    void createCharacter({ sex: 'm', skin: '#3a3a38', hair: '', hairColor: '#111', beard: false, suit: '#22252a', trim: '#22252a', num: '', height: 1.04, build: 0.8, dirt: 0.6, power: 'vityaz', bracelet: false, weapon: 'rifle' }).then(c => { if (dead) return c.dispose(); ch.current = c; c.powerLight(true); root.current.add(c.root); });
    return () => { dead = true; ch.current?.dispose(); ch.current = null; };
  }, [gone]);
  useFrame((_, dt) => {
    const c = ch.current, g = root.current; if (levelAt(net.me.x) !== 4 || !g || !c) return;
    const tx = l05?.x ?? VITYAZ_ROUTE[0][0], tz = l05?.z ?? VITYAZ_ROUTE[0][1], k = 1 - Math.exp(-dt * 6), p = g.position, far = Math.hypot(tx - p.x, tz - p.z) > 25;
    p.x = far ? tx : THREE.MathUtils.lerp(p.x, tx, k); p.z = far ? tz : THREE.MathUtils.lerp(p.z, tz, k); p.y = terrainAt(p.x, p.z);
    let d = (l05?.yaw ?? 0) - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * k;
    const v = Math.hypot(p.x - last.current.x, p.z - last.current.z) / Math.max(dt, 0.001); last.current = { x: p.x, z: p.z, v: THREE.MathUtils.lerp(last.current.v, far ? 0 : v, 1 - Math.exp(-dt * 5)) };
    const clip = last.current.v > 0.4 ? 'walk' : l05?.stage === 'hostile' ? 'aim' : 'idle'; if (c.anim !== clip) c.play(clip, { fade: 0.25 }); c.update(dt);
  });
  return gone ? null : <group ref={root} position={[VITYAZ_ROUTE[0][0], 0, VITYAZ_ROUTE[0][1]]} />;
}

// ============================================================================
// 5. МОНОРЕЛЬС «СТРЕЛА»: ОПОРЫ, СТАНЦИИ С МОЗАИКАМИ И ВАГОН «СТРЕЛА-3» (L07 — вопрос #4)
// ============================================================================

function StrelaMonorail({ l07 }: { l07?: MsgMednogorsk['l07'] }) {
  const trainRef = useRef<THREE.Group>(null!);
  const fireRef = useRef<THREE.PointLight>(null!);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { proj: true, color: '#8a867e' }), []);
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
      {STRELA_SPLINE.map(([px, pz], i) => !STRELA_PYLONS.some(p => Math.hypot(p.x - px, p.z - pz) < 7) && (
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
        <mesh position-y={37}><sphereGeometry args={[0.42, 12, 10]} /><meshStandardMaterial ref={beaconRef} color="#200" emissive="#ff3a28" emissiveIntensity={2} /></mesh>
        {/* Расходящееся кольцо эфира при live-трансляции */}
        <mesh ref={ringRef} position-y={37} rotation-x={Math.PI / 2} visible={false}>
          <ringGeometry args={[0.9, 1.15, 32]} />
          <meshBasicMaterial color="#ffd86b" transparent opacity={0.55} side={THREE.DoubleSide} />
        </mesh>
      </group>

    </group>
  );
}

// ============================================================================
// 7. СБОРКА
// ============================================================================

const ZHGUT_LOOK: Look = { sex: 'm', skin: SKIN_TONES[2], hair: '', hairColor: '#1c1410', beard: false, suit: '#5a3228', trim: '#d8a642', num: '', height: 0.99, build: 0.48, dirt: 0.72, mood: 'worried' };
const ZHGUT_EXTRA = { bracelet: false, weapon: false };

/** L09: поэт Жгут в лагере «Колесо» — видимый NPC, не пропадает при разговоре */
function ZhgutAtWheel({ l09 }: { l09?: MsgMednogorsk['l09'] }) {
  const ch = useCharacter(ZHGUT_LOOK, 'idle', ZHGUT_EXTRA);
  const gRef = useRef<THREE.Group>(null!);
  const [near, setNear] = useState(false);
  const nearRef = useRef(false);
  const yawRef = useRef(Math.PI * 0.25);

  useFrame((_, dt) => {
    if (!ch || !gRef.current || l09?.completed) return;
    if (levelAt(net.me.x) !== 4) return;
    const x = L09_ZHGUT_POS.x, z = L09_ZHGUT_POS.z;
    gRef.current.position.set(x, terrainAt(x, z), z);
    const d = Math.hypot(net.me.x - x, net.me.z - z);
    const n = d < 9;
    if (n !== nearRef.current) { nearRef.current = n; setNear(n); }
    const speaking = !!isTalking('Жгут');
    const clip = speaking ? 'talk' : 'idle';
    if (ch.anim !== clip) ch.play(clip, { fade: 0.3 });
    if (d < 8) {
      const to = Math.atan2(net.me.x - x, net.me.z - z);
      const diff = Math.atan2(Math.sin(to - yawRef.current), Math.cos(to - yawRef.current));
      yawRef.current += diff * (1 - Math.exp(-dt * 5));
    }
    moveLips(ch.face, 'Жгут');
    ch.update(dt);
    ch.root.rotation.y = yawRef.current;
  });

  if (l09?.completed) return null;
  return (
    <group ref={gRef} position={[L09_ZHGUT_POS.x, terrainAt(L09_ZHGUT_POS.x, L09_ZHGUT_POS.z), L09_ZHGUT_POS.z]}>
      {ch && <primitive object={ch.root} />}
      {near && <Html position={[0, 2.1, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="nametag npc">Жгут</div></Html>}
    </group>
  );
}

/** L09: стол/ящик КПП у ворот «Колеса» с журналом пропусков и записями о прикрытии Сыча */
/** Будка привратника у ворот «Колеса»: навес из гофры на четырёх столбах, дощатая задняя стенка, стол на ножках
 *  с журналом пропусков, табурет, фонарь под навесом (горит зелёным, когда Сыча пропустили). Надписей нет —
 *  что здесь лежит, говорит подсказка [E], а не табличка над столом. */
function WheelGatePost({ l09 }: { l09?: MsgMednogorsk['l09'] }) {
  const gx = L09_POST_POS.x, gz = L09_POST_POS.z, gy = terrainAt(gx, gz);
  const sx = L09_SYCH_POS.x, sz = L09_SYCH_POS.z, sy = terrainAt(sx, sz);
  const m = useMemo(() => ({
    wood: pbr('weathered_planks', 1.5, { proj: true }), dark: pbr('weathered_planks', 1.5, { proj: true, color: '#7a6a58' }),
    roof: pbr('rusty_corrugated_iron', 1.2, { proj: true, color: '#8a6a5a', metal: 0.4 }), rust: pbr('rusty_metal_02', 1.5, { proj: true, metal: 0.6 }),
  }), []);
  const posts: [number, number, number][] = [[-0.85, -0.6, 2.35], [0.85, -0.6, 2.35], [-0.85, 0.55, 2.05], [0.85, 0.55, 2.05]];
  const lamp = l09?.gateOpened ? '#58ff96' : '#ffaa38';
  return (
    <group>
      {/* local +z смотрит наружу, на дорогу; спиной будка к покрышкам стены */}
      <group position={[gx, gy, gz]} rotation-y={Math.PI * 0.5}>
        {posts.map(([x, z, h]) => <mesh key={`${x}${z}`} position={[x, h / 2, z]} material={m.dark} castShadow><boxGeometry args={[0.1, h, 0.1]} /></mesh>)}
        {/* навес: лист гофры с уклоном к дороге и прибитая поперёк рейка */}
        <mesh position={[0, 2.26, -0.02]} rotation-x={0.26} material={m.roof} castShadow receiveShadow><boxGeometry args={[2.1, 0.04, 1.6]} /></mesh>
        <mesh position={[0, 2.2, 0.55]} material={m.dark} castShadow><boxGeometry args={[1.9, 0.08, 0.08]} /></mesh>
        {/* задняя стенка из досок до пояса и щит над ней */}
        {[0.25, 0.55, 0.85].map(y => <mesh key={y} position={[0, y, -0.62]} rotation-z={(y - 0.55) * 0.04} material={m.wood} castShadow receiveShadow><boxGeometry args={[1.75, 0.26, 0.04]} /></mesh>)}
        <mesh position={[0.2, 1.45, -0.63]} rotation-z={0.03} material={m.rust} castShadow><boxGeometry args={[1.1, 0.7, 0.03]} /></mesh>
        {/* стол: столешница из досок на четырёх ножках */}
        <mesh position={[0, 0.86, 0.12]} material={m.wood} castShadow receiveShadow><boxGeometry args={[1.25, 0.05, 0.62]} /></mesh>
        {[[-0.55, -0.15], [0.55, -0.15], [-0.55, 0.38], [0.55, 0.38]].map(([x, z]) => <mesh key={`l${x}${z}`} position={[x, 0.42, z]} material={m.dark}><boxGeometry args={[0.06, 0.84, 0.06]} /></mesh>)}
        <mesh position={[0, 0.3, 0.12]} material={m.dark}><boxGeometry args={[1.1, 0.03, 0.5]} /></mesh>
        {/* раскрытый журнал пропусков, огрызок карандаша, кружка */}
        <mesh position={[-0.12, 0.895, 0.16]} rotation-y={0.18} castShadow><boxGeometry args={[0.38, 0.02, 0.28]} /><meshStandardMaterial color="#d9ceb0" roughness={0.95} /></mesh>
        <mesh position={[-0.12, 0.907, 0.16]} rotation-y={0.18}><boxGeometry args={[0.012, 0.006, 0.28]} /><meshStandardMaterial color="#4a3828" roughness={0.9} /></mesh>
        <mesh position={[0.08, 0.9, 0.22]} rotation={[Math.PI / 2, 0, 0.7]}><cylinderGeometry args={[0.006, 0.006, 0.12, 6]} /><meshStandardMaterial color="#b0762a" roughness={0.8} /></mesh>
        <mesh position={[0.4, 0.94, 0.02]} castShadow><cylinderGeometry args={[0.045, 0.04, 0.1, 10]} /><meshStandardMaterial color="#3c464a" metalness={0.5} roughness={0.55} /></mesh>
        {/* табурет за столом */}
        <group position={[0.15, 0, -0.32]}>
          <mesh position={[0, 0.46, 0]} material={m.wood} castShadow><boxGeometry args={[0.36, 0.04, 0.36]} /></mesh>
          {[[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]].map(([x, z]) => <mesh key={`s${x}${z}`} position={[x, 0.22, z]} material={m.dark}><boxGeometry args={[0.04, 0.44, 0.04]} /></mesh>)}
        </group>
        {/* фонарь на крюке под навесом */}
        <mesh position={[0.62, 2.0, 0.3]} material={m.rust}><cylinderGeometry args={[0.006, 0.006, 0.2, 4]} /></mesh>
        <mesh position={[0.62, 1.82, 0.3]} material={m.rust} castShadow><cylinderGeometry args={[0.07, 0.08, 0.04, 8]} /></mesh>
        <mesh position={[0.62, 1.72, 0.3]}><cylinderGeometry args={[0.055, 0.055, 0.16, 8]} /><meshStandardMaterial color="#fff0c8" emissive={lamp} emissiveIntensity={1.8} transparent opacity={0.85} /></mesh>
        <pointLight position={[0.62, 1.6, 0.4]} color={lamp} intensity={2.2} distance={6} decay={2} />
      </group>
      {/* Рюкзак курьера Сыча у тела на дороге к «Колесу» */}
      <group position={[sx, sy, sz]}>
        <mesh position={[0.9, 0.2, -0.5]} rotation={[0.1, 0.4, 0.25]} castShadow><boxGeometry args={[0.5, 0.4, 0.3]} /><meshStandardMaterial color="#4e3d2d" roughness={0.92} /></mesh>
        <mesh position={[1.25, 0.02, -0.1]} rotation-y={-0.3} castShadow><boxGeometry args={[0.22, 0.03, 0.16]} /><meshStandardMaterial color="#d8cca8" roughness={0.95} /></mesh>
      </group>
    </group>
  );
}

export function Mednogorsk3D({ state: propState }: { state?: MsgMednogorsk }) {
  const st = useMednogorskState(propState);
  const agitated = !!(st?.l02.desyncWarn || (st?.l02.birdsActive ?? 0) > 0);
  return (
    <group name="mednogorsk-world">
      <OkoTelescope l02={st?.l02} />
      <RattlebirdFlock agitated={agitated} />
      <School l08={st?.l08} />
      <VityazPowerArmor l05={st?.l05} />
      <VolnaRadioTower l10={st?.l10} />
      <WheelGatePost l09={st?.l09} />
      <ZhgutAtWheel l09={st?.l09} />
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

/** Пульт тарелки «Око»: два ползунка по одному градусу и шкала сигнала, которая отвечает сразу */
function DishPanel({ s, send }: { s: MsgMednogorsk['l02']; send: (msg: Record<string, unknown>) => void }) {
  const [drag, setDrag] = useState<{ az?: number; el?: number }>({}), [text, setText] = useState(''), sent = useRef(0);
  const az = drag.az ?? Math.round(s.az), el = drag.el ?? Math.round(s.el), pct = Math.round((s.locked ? 1 : dishSignalQuality(az, el)) * 100);
  const move = (axis: 'az' | 'el', value: number) => {
    setDrag(d => ({ ...d, [axis]: value }));
    if (performance.now() - sent.current > 120) { sent.current = performance.now(); net.legendsCmd({ do: 'l02_dish_set', axis, value }); }   // тарелка на улице едет за ползунком
  };
  const drop = (axis: 'az' | 'el', value: number) => { send({ do: 'l02_dish_set', axis, value, done: true }); setTimeout(() => setDrag(d => ({ ...d, [axis]: undefined })), 400); };
  const knob = (axis: 'az' | 'el', name: string, note: string, v: number, lo: number, hi: number) => {
    const step = (d: number) => { const n = Math.max(lo, Math.min(hi, v + d)); setDrag(q => ({ ...q, [axis]: n })); drop(axis, n); };
    return (
      <div className="dishknob">
        <div><b>{name}</b><small>{note}</small><strong>{v}°</strong></div>
        <button className="pbtn" onClick={() => step(-1)}>−1°</button>
        <input type="range" min={lo} max={hi} step={1} value={v} aria-label={name} onChange={e => move(axis, +e.target.value)} onPointerUp={e => drop(axis, +e.currentTarget.value)} onKeyUp={e => { if (e.code.startsWith('Arrow')) drop(axis, +e.currentTarget.value); }} />
        <button className="pbtn" onClick={() => step(1)}>+1°</button>
      </div>
    );
  };
  return (
    <div className="hackwrap">
      <div className="legbox plain">
        <div className="leghead"><b>ТЕЛЕСКОП «ОКО»</b><span>{OKO_FREQ}</span></div>
        <div className="legbody">
          <p className="lead">{s.answered ? `Ответ ушёл в небо. Загляните сюда через неделю: на ${OKO_FREQ} может прийти новый сигнал.` : s.locked ? 'Тарелка поймала сигнал. Решите, что отправить в ответ.' : 'Наведите тарелку на сигнал: двигайте ползунки, пока шкала не заполнится. Сначала один, потом другой.'}</p>
          <div className="dishsig"><span>Сигнал</span><div className="pwrbar"><b style={barStyle(pct, s.locked ? '#58ff8a' : 'var(--amber)')} /></div><strong>{pct}%</strong></div>
          {!s.locked && <>{knob('az', 'Поворот', 'по сторонам света', az, 0, 359)}{knob('el', 'Наклон', 'над горизонтом', el, 5, 85)}</>}
          {s.desyncWarn && <div className="legnote bad">Лебёдки на улице крутили вразнобой: скрип поднял стаю птиц. С пульта навести тише.</div>}
          {s.locked && !s.answered && <>
            <div className="plainrow"><div><b>Плёнка Гордея Зотова</b><small>Последнее письмо дочери</small></div><button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'zotov_tape' as OkoReplyKind })}>Отправить</button></div>
            <div className="plainrow"><div><b>Голоса Медногорска</b><small>Нужно не меньше 6 плёнок</small></div><button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'voices' as OkoReplyKind })}>Отправить</button></div>
            <div className="plainrow"><input style={inputStyle} value={text} onChange={e => setText(e.target.value)} placeholder="Своими словами…" /><button className="pbtn" onClick={() => send({ do: 'l02_reply', kind: 'custom' as OkoReplyKind, text })}>Отправить</button></div>
          </>}
        </div>
        <div className="legfoot"><span /><button className="pbtn" onClick={() => send({ do: 'l02_close' })}>Закрыть · Esc</button></div>
      </div>
    </div>
  );
}

/** Строка «что это — кнопка» для окон «Стрелы» */
function LegRow({ name, note, label, go, off, done }: { name: string; note?: string; label: string; go: () => void; off?: boolean; done?: boolean }) {
  return <div className="plainrow"><div><b>{name}</b>{note && <small>{note}</small>}</div>{done ? <span>готово</span> : <button className="pbtn" disabled={off} onClick={go}>{label}</button>}</div>;
}
type StrelaProps = { s: MsgMednogorsk['l07']; send: (msg: Record<string, unknown>) => void };
/** Ремонт опоры: три шага по порядку, активен только нужный */
function PylonPanel({ s, send }: StrelaProps) {
  const pid = s.activePylonId ?? STRELA_PYLONS[0].id, def = STRELA_PYLONS.find(p => p.id === pid) ?? STRELA_PYLONS[0];
  const py = s.pylons[pid] ?? { stage: 'broken', lift: 0, levelOffset: 24, lifterId: null }, step = py.stage === 'welded' ? 3 : py.stage === 'leveled' ? 2 : py.lift >= 85 ? 1 : 0, off = py.levelOffset;
  return (
    <div className="hackwrap">
      <div className="legbox plain">
        <div className="leghead"><b>РЕМОНТ ОПОРЫ</b><span>{def.name.replace(/^Опора №(\d) \((.*)\)$/, 'опора $1, $2').toLowerCase()}</span></div>
        <div className="legbody">
          <p className="lead">{['Пролёт просел. Качайте домкрат, пока он не поднимется.', 'Теперь выровняйте пролёт: полоса должна встать посередине.', 'Ровно. Осталось закрепить сваркой.', 'Опора стоит крепко. Можно идти к следующей или в депо.'][step]}</p>
          <div className={`strstep${step === 0 ? ' now' : ''}`}><b>1. Поднять</b><div className="pwrbar"><b style={barStyle(py.lift, step > 0 ? '#58ff8a' : 'var(--amber)')} /></div>{step === 0 ? <button className="pbtn" onClick={() => send({ do: 'l07_pylon_jack', pylonId: pid })}>Качнуть</button> : <span>готово</span>}</div>
          <div className={`strstep${step === 1 ? ' now' : ''}`}><b>2. Выровнять</b><div className="strlevel"><i /><b style={{ left: `${50 + off / 30 * 46}%`, background: step > 1 ? '#58ff8a' : undefined }} /></div>{step === 1 ? <span className="two"><button className="pbtn" onClick={() => send({ do: 'l07_pylon_level', pylonId: pid, delta: -6 })}>Влево</button><button className="pbtn" onClick={() => send({ do: 'l07_pylon_level', pylonId: pid, delta: 6 })}>Вправо</button></span> : <span>{step > 1 ? 'готово' : 'потом'}</span>}</div>
          <div className={`strstep${step === 2 ? ' now' : ''}`}><b>3. Закрепить</b><small>Сварка держит намертво, переделывать не придётся</small>{step === 2 ? <button className="pbtn" onClick={() => send({ do: 'l07_pylon_weld', pylonId: pid })}>Заварить</button> : <span>{step > 2 ? 'готово' : 'потом'}</span>}</div>
          {step < 3 && <div className="legnote">Осторожно: {def.hazardDesc[0].toLowerCase() + def.hazardDesc.slice(1)}. Вдвоём опора чинится быстрее.</div>}
        </div>
        <div className="legfoot"><span>Починено опор: {Object.values(s.pylons).filter(p => p.stage === 'welded').length} из {STRELA_PYLONS.length}</span><button className="pbtn" onClick={() => send({ do: 'l07_close' })}>Закрыть · Esc</button></div>
      </div>
    </div>
  );
}
const STATIONS: ['brod' | 'izdelie' | 'gora', string, string][] = [['brod', 'Ржавый Брод', 'Лавка, верстак и доска заказов'], ['izdelie', 'Изделие', 'Город вокруг бомбы'], ['gora', 'Гора Мусора', 'Сборщики и свалка']];
const OWNERS: [StrelaOwner, string, string][] = [['izdelie', 'Городу Изделие', 'Проезд для всех бесплатный'], ['scavengers', 'Сборщикам', 'Вам десятая часть выручки'], ['syndicate', 'Синдикату', 'Сразу 900 крышек']];
const MURALS: [StrelaMural, string][] = [['yolka', 'Мастер Ёлка'], ['mirra', 'Мирра'], ['king', 'Король'], ['gang', 'Ваша банда']];
/** Монорельс: подготовка, первый рейс, потом поездки */
function StrelaPanel({ s, send }: StrelaProps) {
  const welded = Object.values(s.pylons).filter(p => p.stage === 'welded').length, all = STRELA_PYLONS.length;
  const gauge = (name: string, v: number, bad: boolean) => <div className="dishsig"><span>{name}</span><div className="pwrbar"><b style={barStyle(v, bad ? '#ff5538' : 'var(--amber)')} /></div><strong>{Math.round(v)}%</strong></div>;
  return (
    <div className="hackwrap">
      <div className="legbox plain">
        <div className="leghead"><b>МОНОРЕЛЬС «СТРЕЛА»</b><span>{s.rideActive ? 'первый рейс' : s.running ? 'линия работает' : 'линия стоит'}</span></div>
        <div className="legbody">
          {s.rideActive ? <>
            <p className="lead">{s.fireLevel > 30 ? 'Щиток горит! Тушите, пока не выгорел вагон.' : s.threatsLeft > 0 ? 'На вагон напали. Отбейтесь.' : s.rideTilt > 0.55 ? 'Вагон кренится. Сбавьте ход.' : 'Довезите вагон целым до конца линии.'}</p>
            {gauge('Путь', s.rideT * 100, false)}{gauge('Вагон цел', s.wagonHp, s.wagonHp < 35)}{gauge('Крен', s.rideTilt * 100, s.rideTilt > 0.55)}{gauge('Огонь', s.fireLevel, s.fireLevel > 30)}
            <div className="plainrow"><div><b>Скорость {Math.round(s.rideSpeed * 100)}%</b><small>Быстрее едете — сильнее кренит</small></div><span className="two"><button className="pbtn" onClick={() => send({ do: 'l07_speed', speed: Math.max(0.2, s.rideSpeed - 0.2) })}>Сбавить</button><button className="pbtn" onClick={() => send({ do: 'l07_speed', speed: Math.min(1, s.rideSpeed + 0.2) })}>Прибавить</button></span></div>
            <LegRow name="Нападение" note={s.threatsLeft > 0 ? `Врагов: ${s.threatsLeft}` : 'Пока тихо'} label="Отстреляться" off={s.threatsLeft <= 0} go={() => send({ do: 'l07_shoot_threat' })} />
            <LegRow name="Щиток" note={s.fireLevel > 0 ? 'Искрит и горит' : 'В порядке'} label="Тушить" off={s.fireLevel <= 0} go={() => send({ do: 'l07_extinguish' })} />
          </> : s.running ? <>
            <p className="lead">Куда едем?</p>
            {STATIONS.map(([id, n, t]) => <LegRow key={id} name={n} note={t} label="Ехать" go={() => send({ do: 'l07_travel', station: id })} />)}
            <p className="legsub" style={{ marginTop: 10 }}>{s.scheduleText}</p>
            {!s.owner && <><h4>Кому отдать линию</h4>{OWNERS.map(([id, n, t]) => <LegRow key={id} name={n} note={t} label="Отдать" go={() => send({ do: 'l07_choose_owner', owner: id })} />)}</>}
            {!s.mural && <><h4>Чей портрет выложить на вагоне</h4><div className="strrow">{MURALS.map(([id, n]) => <button key={id} className="pbtn" onClick={() => send({ do: 'l07_paint_mural', mural: id })}>{n}</button>)}</div></>}
          </> : <>
            <p className="lead">{!s.depoRepaired ? 'Почините вагон, потом опоры на линии. После этого можно ехать.' : welded < all ? 'Вагон на ходу. Осталось починить опоры: они отмечены на карте.' : 'Всё готово. В первом рейсе на вагон нападут, берите патроны.'}</p>
            <LegRow name="Вагон" note="Нужен Ремонт 40" label="Починить" done={s.depoRepaired} go={() => send({ do: 'l07_repair_depo' })} />
            {STRELA_PYLONS.map(p => <div key={p.id} className="plainrow"><div><b>{p.name.replace(/^Опора №(\d) \((.*)\)$/, 'Опора $1. $2')}</b><small>{p.hazardDesc}</small></div><span>{s.pylons[p.id]?.stage === 'welded' ? 'готово' : 'чинить на месте'}</span></div>)}
            <button className="pbtn main" style={{ marginTop: 14 }} disabled={!s.depoRepaired || welded < all} onClick={() => send({ do: 'l07_start_ride' })}>Отправиться в первый рейс</button>
          </>}
        </div>
        <div className="legfoot"><span>Питание: {s.powerMode === 'sun2' ? '«Солнце-2», круглые сутки' : 'генераторы'}</span><button className="pbtn" onClick={() => send({ do: 'l07_close' })}>Закрыть · Esc</button></div>
      </div>
    </div>
  );
}

type Send = (msg: Record<string, unknown>) => void;
/** Общая рамка окна: заголовок, содержимое, строка снизу и «Закрыть» */
function Plain({ title, sub, foot, close, children }: { title: string; sub?: string; foot?: React.ReactNode; close: () => void; children: React.ReactNode }) {
  return (
    <div className="hackwrap">
      <div className="legbox plain">
        <div className="leghead"><b>{title}</b><span>{sub}</span></div>
        <div className="legbody">{children}</div>
        <div className="legfoot"><span>{foot}</span><button className="pbtn" onClick={close}>Закрыть · Esc</button></div>
      </div>
    </div>
  );
}
const Meter = ({ name, v, bad, good }: { name: string; v: number; bad?: boolean; good?: boolean }) => <div className="dishsig"><span>{name}</span><div className="pwrbar"><b style={barStyle(v, bad ? '#ff5538' : good ? '#58ff8a' : 'var(--amber)')} /></div><strong>{Math.round(v)}%</strong></div>;

/** Пеленгатор: замер с двух точек, стрелки на компасе */
function FinderPanel({ s: { readings, tri }, send }: { s: MsgMednogorsk['l02']; send: Send }) {
  return (
    <Plain title="ПЕЛЕНГАТОР «ПУЛЬС-3»" sub={OKO_FREQ} foot={`Замеров: ${readings.length}, между точками ${Math.round(tri.maxBaseline)} м`} close={() => send({ do: 'l02_close' })}>
      <p className="lead">Снимите пеленг здесь, отойдите подальше и снимите ещё раз. Источник там, где линии пересекутся. Вдвоём точки должны быть в 150 м друг от друга, одному хватит 90 м.</p>
      <div className="dfrow">
        <svg width={132} height={132} viewBox="0 0 104 104">
          <circle cx={52} cy={52} r={44} fill="none" stroke="var(--a45)" /><text x={52} y={17} fill="currentColor" fontSize={10} textAnchor="middle">С</text>
          {readings.map(r => { const a = r.bearingDeg * Math.PI / 180; return <line key={r.id} x1={52} y1={52} x2={52 + Math.sin(a) * 42} y2={52 - Math.cos(a) * 42} stroke="#59ff88" strokeWidth={2} />; })}
          <circle cx={52} cy={52} r={3} fill="currentColor" />
        </svg>
        <div>
          <div className="legnote" style={{ marginTop: 0 }}>{tri.hint}</div>
          {readings.slice(-3).map(r => <div key={r.id} className="plainrow"><div><b>{r.byName}</b></div><span>{Math.round(r.bearingDeg)}°, точность ±{r.noiseDeg}°</span></div>)}
        </div>
      </div>
      <div className="strrow" style={{ marginTop: 14 }}><button className="pbtn main" onClick={() => send({ do: 'l02_df_measure' })}>Снять пеленг</button>{readings.length > 0 && <button className="pbtn" onClick={() => send({ do: 'l02_df_clear' })}>Начать заново</button>}</div>
    </Plain>
  );
}

/** L09: прикрытие на «Колесе» — что сделать, как успокоить рейдеров, и дневник Сыча на отдельной вкладке */
function CoverPanel({ s, send }: { s: MsgMednogorsk['l09']; send: Send }) {
  const [tab, setTab] = useState<'job' | 'diary'>('job'), act = (kind: string) => send({ do: 'l09_camp_action', kind }), hot = s.suspicion >= 70, half = { A: 'верхняя половина', B: 'нижняя половина', both: 'обе половины' }[s.diaryHalf], inside = s.active && !s.blown;
  const diary = s.diaryPages.map(pg => <div key={pg.id} className="diarypage"><b>{pg.title}</b><p>{pg.body}</p></div>);
  return (
    <Plain title="БАЗА «КОЛЕСО»" sub={s.completed ? 'дело закрыто' : s.blown ? 'вас раскрыли' : s.hasDisguise ? 'вы — курьер Сыч' : 'без маскировки'} foot={s.diaryHalf === 'both' ? 'Ответы на проверки ищите в дневнике' : `У вас ${half} дневника, вторая у напарника. Подсказывайте друг другу`} close={() => send({ do: 'l09_close' })}>
      <Meter name="Подозрение" v={s.suspicion} bad={hot} />
      {s.activeCheck ? <>
        <p className="lead"><b>{s.activeCheck.asker}:</b> {s.activeCheck.question}</p>
        {s.activeCheck.options.map((o, i) => <button key={i} className="pbtn answer" onClick={() => send({ do: 'l09_answer_check', choice: i })}>{o}</button>)}
        <div className="legnote">{s.diaryHalf === 'both' || s.diaryHalf === s.activeCheck.diaryHalf ? 'Ответ есть в дневнике ниже. Ошибётесь — подозрение вырастет.' : 'Ответ в половине дневника у напарника. Спросите его.'}</div>
        <h4>Дневник Сыча</h4>{diary}
      </> : <>
        <div className="plaintabs"><button className={tab === 'job' ? 'on' : ''} onClick={() => setTab('job')}>Что делать</button><button className={tab === 'diary' ? 'on' : ''} onClick={() => setTab('diary')}>Дневник Сыча</button></div>
        {tab === 'diary' ? (diary.length ? diary : <p className="lead">Дневника нет. Он был у курьера Сыча.</p>) : <>
          <p className="lead">{s.completed ? 'Вы ушли с «Колеса». Возвращаться в маске Сыча больше незачем.' : s.blown ? 'Маска не помогла, лагерь поднял тревогу. Отбивайтесь и уходите.' : !s.hasDisguise ? 'Запись в журнале КПП: «Пропускать только своих и курьера Сыча по паролю». В своей одежде вас не пустят — найдите вещи курьера Сыча на дороге к югу от ворот (куртка, маска и порванный дневник).' : !s.gateOpened ? `У ворот поговорите с привратником Ржавым. Он спросит пароль («${L09_GATE_PASS}») и кличку пса Сыча: она в дневнике.` : 'Вы внутри. Сделайте, что нужно, и уходите, пока подозрение ниже 70%.'}</p>
          {s.hasDisguise && !s.completed && <LegRow name={s.wearingMask ? 'Маска надета' : 'Маска снята'} note="Без маски вас узнают" label={s.wearingMask ? 'Снять' : 'Надеть'} go={() => send({ do: 'l09_toggle_mask' })} />}
          {s.gateOpened && <><h4>Дела на базе</h4>
            {([['Общак Короля', 'Под троном. Нужен Взлом 60 или ключ', s.stashLooted ? 'забрали' : ''], ['Пленные', 'В клетках', `${s.prisonersFreed} из ${L09_PRISONERS_TOTAL}`], ['Поэт Жгут', 'Поговорите с ним и уведите', s.zhgutEscorted ? 'ушёл с вами' : s.zhgutTalked ? 'согласен' : ''], ['Топливо в гараже', 'Песок в цистернах', s.fuelSabotaged ? 'испорчено' : '']] as const).map(([n, t, d]) => <div key={n} className="plainrow"><div><b>{n}</b><small>{t}</small></div><span>{d || 'не сделано'}</span></div>)}</>}
          {inside && <><h4>Успокоить рейдеров</h4>
            <LegRow name="Выпить с ними" note="Подозрение −12" label="Выпить" go={() => act('drink')} />
            <LegRow name="Поддержать драку на ринге" note="Подозрение −18" label="Поддержать" go={() => act('pit')} />
            <LegRow name="Обругать Орден" note="Подозрение −10" label="Обругать" go={() => act('curse_order')} />
            <LegRow name="Ответить на проверку" note="Верный ответ −15, ошибка +25" label="Пусть спросят" go={() => send({ do: 'l09_trigger_check' })} /></>}
          {s.active && !s.completed && <><h4>Уйти</h4><LegRow name="Уйти с базы" note={hot || s.blown ? 'За вами поедет погоня. Вернуться уже не выйдет' : 'Уйдёте тихо. Вернуться уже не выйдет'} label="Уйти" go={() => send({ do: 'l09_escape' })} /></>}
        </>}
      </>}
    </Plain>
  );
}

const VITYAZ_ENDS: [VityazOutcome, string, string, string][] = [
  ['guard_izdelie', 'Да. Охраняй Изделие', '«Витязь» останется на посту у города', 'Оставить'],
  ['join_gang', 'Нет, ещё нет. Иди с нами', 'Вы получите силовую броню «Витязь»', 'Позвать'],
  ['sold_order', 'Продать Ордену', 'Орден заплатит каждому 2000 крышек', 'Продать'],
];
/** L05: «Витязь» — пароль, патруль, три доказательства, решение */
function VityazPanel({ s, send }: { s: MsgMednogorsk['l05']; send: Send }) {
  const left = 3 - s.proofsShown.length, end = VITYAZ_ENDS.find(e => e[0] === s.outcome);
  return (
    <Plain title="«ВИТЯЗЬ», ПОСТ-14" sub={{ idle: 'ждёт', challenge: 'требует отзыв', patrol: `патруль, точка ${s.waypoint + 1} из ${VITYAZ_ROUTE.length}`, izdelie: 'дошёл до Изделия', done: 'смена окончена', hostile: 'считает вас врагами' }[s.stage]} foot={s.innocentsKilled ? `Погибло мирных: ${s.innocentsKilled}` : 'Мирные целы'} close={() => send({ do: 'l05_close' })}>
      {s.stage === 'patrol' && <>
        <p className="lead">Броня идёт по шоссе сама и стреляет в тех, кого не узнаёт. Идите впереди и уводите людей с дороги.</p>
        {s.activeEncounter ? <LegRow name={s.activeEncounter.name} note={s.activeEncounter.desc} label="Увести с дороги" go={() => send({ do: 'l05_clear_encounter', id: s.activeEncounter!.id })} /> : <div className="legnote">Дорога впереди пуста.</div>}
      </>}
      {s.stage === 'izdelie' && left > 0 && <>
        <p className="lead">«Город на месте?» Покажите броне, что война кончилась. Осталось доказательств: {left}.</p>
        {VITYAZ_PROOFS.map(pr => { const [, n, w] = pr.name.match(/^(.*?) \((.*)\)$/) ?? [0, pr.name, '']; return <LegRow key={pr.id} name={n as string} note={(w as string).replace(/ ?L\d\d/, '')} label="Показать" done={s.proofsShown.includes(pr.id)} go={() => send({ do: 'l05_show_proof', proofId: pr.id })} />; })}
      </>}
      {s.stage === 'izdelie' && left <= 0 && <>
        <p className="lead">Броня поверила, что война кончилась. Теперь она спрашивает, свободна ли смена. Решение одно и навсегда.</p>
        {VITYAZ_ENDS.map(([id, n, t, b]) => <LegRow key={id} name={n} note={t} label={b} go={() => send({ do: 'l05_decide', outcome: id })} />)}
      </>}
      {s.stage === 'done' && <p className="lead">{end ? `${end[1]}. ${end[2]}.` : 'От «Витязя» остались обломки.'}</p>}
      {s.stage === 'hostile' && <div className="legnote bad">Отзыв неверный. «Витязь» открыл огонь.</div>}
      {s.stage === 'idle' && <p className="lead">Подойдите к броне вплотную, и она спросит отзыв.</p>}
    </Plain>
  );
}

const FINALES: [L10FinaleChoice, string, string][] = [['zotov', 'Голос Зотова', 'Долина узнает его имя, в Изделии поставят памятник'], ['own_word', 'Своё слово', 'Лёня прочтёт то, что вы напишете'], ['silence', 'Тишина', 'Минута молчания за всех, кого слышали']];
/** L10: пульт «Волны» — четыре голоса и порядок; последнее слово выбирают уже в эфире */
function VolnaPanel({ s, send }: { s: MsgMednogorsk['l10']; send: Send }) {
  const [speech, setSpeech] = useState(s.customSpeech ?? ''), [pick, setPick] = useState<L10FinaleChoice>(s.zotov ? 'zotov' : 'own_word');
  const voices = efirVoices(net.legends.tapes.found, net.quest.flags), full = s.slots.every(Boolean), left = EFIR_NEED - voices.length;
  const sub = s.ending ? 'эфир прошёл' : s.live ? 'последнее слово' : 'сводим передачу', ok = pick === 'own_word' ? !!speech.trim() : pick !== 'zotov' || s.zotov;
  return (
    <Plain title="РАДИОВЫШКА «ВОЛНА»" sub={sub} foot={s.live || s.ending ? 'Долина слушает' : `Голосов у вас: ${voices.length}`} close={() => send({ do: 'l10_close' })}>
      {s.ending ? <>
        <h4>{L10_ENDINGS[s.ending].title}</h4><p className="lead">{L10_ENDINGS[s.ending].epilogue}</p>{s.ending === 'own_voice' && s.customSpeech && <div className="legnote">«{s.customSpeech}»</div>}
      </> : s.live ? <>
        <p className="lead">Бой кончился, у приёмников вся долина. Чем закончить?</p>
        {FINALES.map(([id, n, t]) => <label key={id} className="plainrow pick" style={id === 'zotov' && !s.zotov ? { opacity: 0.55 } : undefined}><input type="radio" name="finale" disabled={id === 'zotov' && !s.zotov} checked={pick === id} onChange={() => setPick(id)} /><div><b>{n}</b><small>{id === 'zotov' && !s.zotov ? 'Нужна плёнка Зотова, она осталась у воронки в Изделии' : t}</small></div></label>)}
        {pick === 'own_word' && <input className="plaininput" autoFocus maxLength={220} value={speech} onChange={e => setSpeech(e.target.value)} onKeyDown={e => { if (e.code !== 'Escape') e.stopPropagation(); }} placeholder="Ваши слова для всей долины" />}
        <button className="pbtn main" style={{ marginTop: 14 }} disabled={!ok} onClick={() => send({ do: 'l10_finale', finale: pick, speech })}>Сказать долине</button>
      </> : <>
        <p className="lead">{left > 0 ? `Нужно четыре голоса, не хватает: ${left}. Ближайший покажет браслет.` : 'Поставьте четыре голоса и решите порядок. Каждый принесёт к вышке своё событие.'}</p>
        {voices.length > 0 && s.slots.map((id, i) => { const v = id ? efirVoice(id) : undefined; return <div key={i} className="plainrow tape"><b>{i + 1}.</b><div>
          <select className="plaininput" value={id ?? ''} onChange={e => send({ do: 'l10_slot', slot: i, tapeId: e.target.value || null })}><option value="">пусто</option>{voices.filter(o => o.id === id || !s.slots.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.title} ({o.who})</option>)}</select>
          {v && <small>{v.echo ?? 'Прозвучит сам, без помощников'}</small>}</div></div>; })}
        {voices.length > 0 && <button className="pbtn main" style={{ marginTop: 14 }} disabled={!full || left > 0} onClick={() => send({ do: 'l10_start' })}>{left > 0 ? 'Не хватает голосов' : full ? 'Включить передачу' : 'Заполните четыре гнезда'}</button>}
      </>}
    </Plain>
  );
}

export function MednogorskHud({
  state: propState,
  onCmd,
}: {
  state?: MsgMednogorsk;
  onCmd?: (msg: Record<string, unknown>) => void;
}) {
  const st = useMednogorskState(propState);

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

  // — 1. L02: пеленгатор (91,7 МГц) и наведение тарелки «Око» —
  if (st.l02.openPanel === 'df') return <FinderPanel s={st.l02} send={send} />;
  if (st.l02.openPanel === 'dish') return <DishPanel s={st.l02} send={send} />;

  // — 2. L08: Сборщик перфокарт Алтына + Первый урок —
  if (st.l08.openPanel) return <AltynPanel s={st.l08} send={send} />;

  // — 3. L09: прикрытие на «Колесе»; 4. L05: последний патруль «Витязя» —
  if (st.l09.openPanel) return <CoverPanel s={st.l09} send={send} />;
  if (st.l05.openPanel) return <VityazPanel s={st.l05} send={send} />;

  // — 5. L07: Монорельс «Стрела» —
  if (st.l07.openPanel === 'pylon') return <PylonPanel s={st.l07} send={send} />;
  if (st.l07.openPanel === 'ride' || st.l07.openPanel === 'schedule') return <StrelaPanel s={st.l07} send={send} />;

  // — 6. L10: пульт эфира «Волны» —
  if (st.l10.openPanel) return <VolnaPanel s={st.l10} send={send} />;

  if (st.l10.live) return <EfirBar />;

  return null;
}
