// Интерфейсы и 3D-объекты M6.5 П4–П6:
// — QuestsP46Props3D(): 3D-клумбы с ростом по стадиям (0 земля → 1 ростки → 2 стебли → 3 цветущие подсолнухи/огурцы),
//   вход в бункер «Семенной Ковчег» у Сухого Ключа (315, 130), Бабка Зоя снаружи при ark_alive = true,
//   судебная трибуна в посёлке «Изделие».
// — QuestsP46Hud(): ретро-CRT интерфейсы L03 «Суд в воронке», L04 «Сумка Почтальона» и L06 «Семенной Ковчег».
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { SKIN_TONES, levelAt, type Look } from '@db/shared';
import { net } from './net';
import { pbr } from './pbr';
import { sfx } from './sfx';
import { Sign } from './Surface';
import { useCharacter } from './char/useCharacter';
import { eyesOfNear } from './gaze';
import {
  COURT_TRIBUNE_POS,
  type CaseRole, type MsgCourt,
} from '../../../packages/shared/src/legends/case.ts';
import {
  MAILBAG_CAPACITY, PREWAR_TOTAL, PREWAR_VAN_MILESTONE,
  type MsgMail,
} from '../../../packages/shared/src/legends/letters.ts';
import {
  ARK_BUNKER, ARK_HALLS, GARDEN_SPOTS, L06_ARK, MAX_GROWTH_PLOTS, PLANT_SPECIES, ZOYA_LOOK,
  growthStageAt,
  type GrowthPlot, type GrowthStage, type MsgArk, type PlantSpecies,
} from '../../../packages/shared/src/legends/growth.ts';

// ============================================================================
// Локальное реактивное хранилище сообщений 'court', 'mail', 'ark' (работает без правок net.ts)
// ============================================================================

interface P46Store {
  court: MsgCourt | null;
  mail: MsgMail | null;
  ark: MsgArk | null;
  version: number;
}

const p46: P46Store = { court: null, mail: null, ark: null, version: 0 };
const listeners = new Set<() => void>();
let boundRoom: unknown = null;

function notifyP46() {
  p46.version++;
  for (const fn of listeners) fn();
}

function ensureRoomListeners() {
  const room = net.room;
  if (!room || room === boundRoom) return;
  boundRoom = room;
  room.onMessage('court', (m: MsgCourt) => {
    p46.court = m;
    if (m.open && document.pointerLockElement) document.exitPointerLock();
    notifyP46();
  });
  room.onMessage('mail', (m: MsgMail) => {
    p46.mail = m;
    if (m.open && document.pointerLockElement) document.exitPointerLock();
    notifyP46();
  });
  room.onMessage('ark', (m: MsgArk) => {
    p46.ark = m;
    if (m.open && document.pointerLockElement) document.exitPointerLock();
    notifyP46();
  });
}

function useP46State(): P46Store {
  const [, bump] = useState(0);
  useEffect(() => {
    const fn = () => bump(n => n + 1);
    listeners.add(fn);
    ensureRoomListeners();
    const t = setInterval(() => {
      ensureRoomListeners();
      // Поддержка на случай, если net.ts хранит court/mail/ark напрямую
      const anyNet = net as unknown as Partial<P46Store>;
      if (anyNet.court && anyNet.court !== p46.court) { p46.court = anyNet.court; fn(); }
      if (anyNet.mail && anyNet.mail !== p46.mail) { p46.mail = anyNet.mail; fn(); }
      if (anyNet.ark && anyNet.ark !== p46.ark) { p46.ark = anyNet.ark; fn(); }
    }, 300);
    return () => {
      listeners.delete(fn);
      clearInterval(t);
    };
  }, []);
  return p46;
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

// ============================================================================
// 1. QuestsP46Props3D — 3D-клумбы, бункер Ковчег, Бабка Зоя, трибуна суда
// ============================================================================

/** Одна 3D-клумба: деревянный короб, земля и визуальный рост по стадиям 0..3 */
function GardenBed3D({
  x, z, plot, stage,
}: {
  x: number;
  z: number;
  plot?: GrowthPlot;
  stage: GrowthStage;
}) {
  const plantsRef = useRef<THREE.Group>(null!);
  const beesRef = useRef<THREE.Group>(null!);
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#7a5d42' }), []);
  const soil = useMemo(() => std({ color: plot?.watered ? '#2c1e14' : '#433022', roughness: 0.98 }), [plot?.watered]);
  const info = plot ? PLANT_SPECIES[plot.species] : null;
  const stemMat = useMemo(() => std({ color: info?.stemColor ?? '#4a8a38', roughness: 0.85 }), [info?.stemColor]);
  const leafMat = useMemo(() => std({ color: '#589e42', roughness: 0.8 }), []);
  const petalMat = useMemo(() => std({ color: info?.flowerColor ?? '#f2c12e', emissive: info?.flowerColor ?? '#f2c12e', emissiveIntensity: 0.14, roughness: 0.7 }), [info?.flowerColor]);
  const diskMat = useMemo(() => std({ color: '#3b2412', roughness: 0.92 }), []);
  const cucMat = useMemo(() => std({ color: '#347a28', roughness: 0.55 }), []);
  const beeMat = useMemo(() => std({ color: '#ffd23f', emissive: '#ffaa00', emissiveIntensity: 0.45 }), []);

  const slots = useMemo(() => [
    [-0.7, -0.35], [0, -0.38], [0.7, -0.32],
    [-0.65, 0.34], [0.04, 0.36], [0.68, 0.32],
  ] as [number, number][], []);

  useFrame(({ clock }) => {
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    if (plantsRef.current && stage >= 1) {
      plantsRef.current.rotation.z = Math.sin(t * 1.4 + x * 0.5) * (stage === 1 ? 0.03 : 0.05);
    }
    if (beesRef.current && stage === 3) {
      beesRef.current.children.forEach((b, i) => {
        const a = t * 1.9 + i * 2.1;
        b.position.set(Math.cos(a) * 0.95, 1.35 + Math.sin(t * 3.5 + i) * 0.18, Math.sin(a * 1.2) * 0.55);
      });
    }
  });

  const isSunflower = plot?.species === 'sunflower_ksusha';
  const isCucumber = plot?.species === 'cucumber';

  return (
    <group position={[x, 0, z]}>
      {/* Деревянная рама клумбы */}
      <mesh position={[0, 0.14, -0.68]} material={wood} castShadow receiveShadow><boxGeometry args={[2.3, 0.28, 0.12]} /></mesh>
      <mesh position={[0, 0.14, 0.68]} material={wood} castShadow receiveShadow><boxGeometry args={[2.3, 0.28, 0.12]} /></mesh>
      <mesh position={[-1.12, 0.14, 0]} material={wood} castShadow receiveShadow><boxGeometry args={[0.12, 0.28, 1.48]} /></mesh>
      <mesh position={[1.12, 0.14, 0]} material={wood} castShadow receiveShadow><boxGeometry args={[0.12, 0.28, 1.48]} /></mesh>
      {/* Земля внутри короба */}
      <mesh position={[0, 0.12, 0]} material={soil} receiveShadow><boxGeometry args={[2.12, 0.22, 1.24]} /></mesh>

      {/* Именная табличка «Аллеи Первоклассников» */}
      {plot && (
        <group position={[-1.0, 0, 0.78]}>
          <mesh position={[0, 0.32, 0]} material={wood} castShadow><boxGeometry args={[0.06, 0.64, 0.06]} /></mesh>
          <mesh position={[0, 0.56, 0.03]} material={std({ color: '#d8c89c', roughness: 0.9 })} castShadow><boxGeometry args={[0.42, 0.22, 0.04]} /></mesh>
        </group>
      )}

      {/* Стадия 0: свежие лунки и семена */}
      {plot && stage === 0 && !plot.trampled && (
        <group>
          {slots.map(([sx, sz], i) => (
            <mesh key={i} position={[sx, 0.24, sz]} material={std({ color: '#2b1d12', roughness: 1 })}>
              <sphereGeometry args={[0.1, 7, 5]} />
            </mesh>
          ))}
        </group>
      )}

      {/* Стадии 1..3: растущие растения */}
      {plot && stage >= 1 && !plot.trampled && (
        <group ref={plantsRef}>
          {slots.map(([sx, sz], i) => {
            const h = stage === 1 ? 0.26 : stage === 2 ? 0.72 : (isSunflower ? 1.48 : 0.95);
            const r = stage === 1 ? 0.025 : stage === 2 ? 0.04 : 0.055;
            return (
              <group key={i} position={[sx, 0.22, sz]} rotation-y={(i * 1.1) % Math.PI}>
                {/* Стебель */}
                <mesh position={[0, h / 2, 0]} material={stemMat} castShadow>
                  <cylinderGeometry args={[r * 0.7, r, h, 7]} />
                </mesh>
                {/* Листья */}
                <mesh position={[0.1, h * 0.45, 0]} rotation={[0.2, 0, -0.6]} material={leafMat} castShadow>
                  <boxGeometry args={[stage === 1 ? 0.12 : 0.24, 0.03, stage === 1 ? 0.07 : 0.14]} />
                </mesh>
                <mesh position={[-0.1, h * 0.65, 0.04]} rotation={[-0.15, 0.4, 0.6]} material={leafMat} castShadow>
                  <boxGeometry args={[stage === 1 ? 0.11 : 0.22, 0.03, stage === 1 ? 0.06 : 0.13]} />
                </mesh>

                {/* Стадия 2: бутон */}
                {stage === 2 && (
                  <mesh position={[0, h + 0.05, 0]} material={petalMat}>
                    <dodecahedronGeometry args={[0.08, 0]} />
                  </mesh>
                )}

                {/* Стадия 3: цветущие подсолнухи Ксюши или огурцы/цветы! */}
                {stage === 3 && isSunflower && (
                  <group position={[0, h, 0]} rotation={[0.25, 0.4, 0]}>
                    {/* Тёмная сердцевина подсолнуха */}
                    <mesh rotation-x={Math.PI / 2} material={diskMat} castShadow>
                      <cylinderGeometry args={[0.16, 0.16, 0.06, 12]} />
                    </mesh>
                    {/* Кольцо золотых лепестков */}
                    <mesh material={petalMat} castShadow>
                      <torusGeometry args={[0.21, 0.065, 6, 14]} />
                    </mesh>
                  </group>
                )}

                {stage === 3 && isCucumber && (
                  <group>
                    {/* Жёлтый цветок и зелёные огурцы на плетях */}
                    <mesh position={[0, h + 0.04, 0]} material={petalMat}><octahedronGeometry args={[0.09, 0]} /></mesh>
                    <mesh position={[0.14, h * 0.48, 0.06]} rotation={[0.3, 0, 0.5]} material={cucMat} castShadow>
                      <capsuleGeometry args={[0.045, 0.14, 5, 8]} />
                    </mesh>
                    <mesh position={[-0.12, h * 0.35, -0.05]} rotation={[-0.2, 0.4, -0.4]} material={cucMat} castShadow>
                      <capsuleGeometry args={[0.04, 0.12, 5, 8]} />
                    </mesh>
                  </group>
                )}

                {stage === 3 && !isSunflower && !isCucumber && (
                  <mesh position={[0, h + 0.06, 0]} material={petalMat} castShadow>
                    <dodecahedronGeometry args={[0.14, 0]} />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>
      )}

      {/* Над цветущей клумбой кружат золотые пчёлы с Хутора */}
      {plot && stage === 3 && !plot.trampled && (
        <group ref={beesRef}>
          {[0, 1, 2].map(i => (
            <mesh key={i} material={beeMat}>
              <sphereGeometry args={[0.035, 6, 6]} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** Вход в бункер «Семенной Ковчег» у Сухого Ключа (315, 130) */
function ArkBunkerEntrance({ stabilized, alive }: { stabilized: boolean; alive: boolean }) {
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 2, { color: '#8a8d86' }), []);
  const steel = useMemo(() => pbr('rusty_metal_02', 2, { color: '#4d6066', metal: 0.65 }), []);
  const frost = useMemo(() => std({ color: '#c8f0ff', emissive: '#6ad5ff', emissiveIntensity: stabilized ? 1.4 : 0.35, roughness: 0.3 }), [stabilized]);
  const lampRef = useRef<THREE.MeshStandardMaterial>(null!);

  useFrame(({ clock }) => {
    if (!lampRef.current || levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    if (stabilized || alive) {
      lampRef.current.emissive.set('#6ef0b2');
      lampRef.current.emissiveIntensity = 1.8 + 0.4 * Math.sin(t * 2);
    } else {
      lampRef.current.emissive.set('#ff4e32');
      lampRef.current.emissiveIntensity = 0.7 + 1.2 * Math.abs(Math.sin(t * 3.2));
    }
  });

  const [ax, az] = ARK_BUNKER.entrance;
  return (
    <group position={[ax, 0, az]}>
      {/* Бетонный оголовок спуска */}
      <mesh position={[0, 0.45, 0]} material={concrete} castShadow receiveShadow>
        <boxGeometry args={[3.4, 0.9, 2.8]} />
      </mesh>
      {/* Наклонные стальные створки люка */}
      <mesh position={[-0.72, 0.94, 0.1]} rotation={[0.14, 0, 0]} material={steel} castShadow>
        <boxGeometry args={[1.38, 0.12, 2.1]} />
      </mesh>
      <mesh position={[0.72, 0.94, 0.1]} rotation={[0.14, 0, 0]} material={steel} castShadow>
        <boxGeometry args={[1.38, 0.12, 2.1]} />
      </mesh>
      {/* Заиндевевшая вентиляционная труба холодильника */}
      <mesh position={[1.4, 1.35, -1.0]} material={steel} castShadow><cylinderGeometry args={[0.22, 0.24, 1.8, 12]} /></mesh>
      <mesh position={[1.4, 2.26, -1.0]} material={frost}><torusGeometry args={[0.22, 0.06, 8, 14]} /></mesh>
      {/* Индикаторная лампа холода */}
      <mesh position={[-1.35, 1.28, -1.0]} material={steel} castShadow><cylinderGeometry args={[0.06, 0.07, 1.2, 8]} /></mesh>
      <mesh position={[-1.35, 1.92, -1.0]}>
        <sphereGeometry args={[0.14, 10, 10]} />
        <meshStandardMaterial ref={lampRef} color="#e8fff5" emissive="#ff4e32" emissiveIntensity={1.2} />
      </mesh>
      {/* Вывеска */}
      <Sign
        text="КОВЧЕГ"
        sub={alive ? 'БАНК СЕМЯН · ОЖИЛ' : 'БАНК СЕМЯН · 2063'}
        pos={[0, 1.72, -1.38]}
        rot={0}
        w={2.7}
        color={alive ? '#8ef5a8' : '#9ee6ff'}
      />
    </group>
  );
}

/** Бабка Зоя снаружи у подсолнухов (появляется, когда ark_alive === true) */
const ZOYA_CHAR_LOOK: Look = {
  sex: ZOYA_LOOK.sex ?? 'f',
  skin: SKIN_TONES[ZOYA_LOOK.skin ?? 0] ?? '#d8cfb8',
  hair: ZOYA_LOOK.hair ?? 'Hair_Long',
  hairColor: ZOYA_LOOK.hairColor ?? '#dedad0',
  beard: false,
  suit: ZOYA_LOOK.suit ?? '#e6e2d6',
  trim: ZOYA_LOOK.trim ?? '#6ea858',
  num: '',
  height: ZOYA_LOOK.height ?? 0.92,
  build: ZOYA_LOOK.build ?? 0.3,
  dirt: ZOYA_LOOK.dirt ?? 0.25,
  mood: 'smile',
  gait: 'tired',
};
const ZOYA_EXTRA = { bracelet: false, weapon: false };

function BabkaZoya3D() {
  const ch = useCharacter(ZOYA_CHAR_LOOK, 'idle', ZOYA_EXTRA);
  const near = useRef(false);
  const [show, setShow] = useState(false);
  const straw = useMemo(() => std({ color: '#d8ba68', roughness: 0.92 }), []);
  const ribbon = useMemo(() => std({ color: '#5b8a42', roughness: 0.85 }), []);
  const [zx, zz] = ARK_BUNKER.zoyaOutside;

  useFrame((_, dt) => {
    if (!ch || levelAt(net.me.x) !== 4) return;
    ch.look(eyesOfNear(zx, zz));
    ch.update(dt);
    ch.root.rotation.y = ARK_BUNKER.zoyaYaw;
    const n = Math.hypot(net.me.x - zx, net.me.z - zz) < 10;
    if (n !== near.current) { near.current = n; setShow(n); }
  });

  return (
    <group position={[zx, 0, zz]}>
      {ch && <primitive object={ch.root} />}
      {/* Соломенная шляпа Бабки Зои */}
      <group position={[0, 1.66, 0]}>
        <mesh material={straw} castShadow><cylinderGeometry args={[0.38, 0.42, 0.04, 16]} /></mesh>
        <mesh position={[0, 0.09, 0]} material={straw} castShadow><cylinderGeometry args={[0.17, 0.21, 0.16, 14]} /></mesh>
        <mesh position={[0, 0.04, 0]} material={ribbon}><cylinderGeometry args={[0.215, 0.215, 0.04, 14]} /></mesh>
      </group>
      {show && (
        <Html position={[0, 2.18, 0]} center pointerEvents="none" zIndexRange={[40, 0]}>
          <div className="nametag npc">Бабка Зоя · Ковчег</div>
        </Html>
      )}
    </group>
  );
}

/** Судебная трибуна в Изделии (L03 «Суд в воронке») */
function IzdelieCourtTribune3D() {
  const wood = useMemo(() => pbr('weathered_planks', 2, { color: '#705238' }), []);
  const darkWood = useMemo(() => std({ color: '#3b281a', roughness: 0.85 }), []);
  const brass = useMemo(() => std({ color: '#d8ad42', metalness: 0.72, roughness: 0.35 }), []);
  const clothDef = useMemo(() => std({ color: '#345e7d', roughness: 0.92 }), []);
  const clothPros = useMemo(() => std({ color: '#823328', roughness: 0.92 }), []);
  const lantern = useMemo(() => std({ color: '#ffe5a0', emissive: '#ffb845', emissiveIntensity: 1.8 }), []);

  const [tx, tz] = COURT_TRIBUNE_POS;
  return (
    <group position={[tx, 0, tz]}>
      {/* Деревянный помост судьи (Шерифа Лаптева) */}
      <mesh position={[0, 0.12, 0]} material={wood} castShadow receiveShadow><boxGeometry args={[3.4, 0.24, 2.2]} /></mesh>
      {/* Центральная кафедра судьи */}
      <mesh position={[0, 0.78, 0.25]} material={darkWood} castShadow receiveShadow><boxGeometry args={[1.35, 1.12, 0.72]} /></mesh>
      {/* Судейский молоток и латунная лампа */}
      <mesh position={[0.28, 1.38, 0.25]} rotation={[0, 0.4, Math.PI / 2]} material={brass}><cylinderGeometry args={[0.04, 0.04, 0.26, 8]} /></mesh>
      <mesh position={[0.38, 1.38, 0.25]} material={darkWood}><cylinderGeometry args={[0.06, 0.06, 0.14, 10]} /></mesh>
      <mesh position={[-0.45, 1.52, 0.25]} material={lantern}><cylinderGeometry args={[0.09, 0.1, 0.22, 10]} /></mesh>
      {/* Пюпитр защиты (синее сукно) и пюпитр обвинения (красное сукно) */}
      <group position={[-2.2, 0, 1.6]}>
        <mesh position={[0, 0.58, 0]} material={wood} castShadow><boxGeometry args={[0.9, 1.16, 0.65]} /></mesh>
        <mesh position={[0, 0.68, 0.34]} material={clothDef}><planeGeometry args={[0.76, 0.85]} /></mesh>
      </group>
      <group position={[2.2, 0, 1.6]}>
        <mesh position={[0, 0.58, 0]} material={wood} castShadow><boxGeometry args={[0.9, 1.16, 0.65]} /></mesh>
        <mesh position={[0, 0.68, 0.34]} material={clothPros}><planeGeometry args={[0.76, 0.85]} /></mesh>
      </group>
      {/* Две лавки для 8 присяжных */}
      {[-1.2, 1.2].map((bx, i) => (
        <mesh key={i} position={[bx, 0.28, 3.2]} material={wood} castShadow receiveShadow><boxGeometry args={[2.0, 0.1, 0.46]} /></mesh>
      ))}
      <Sign text="СУД ИЗДЕЛИЯ" sub="ЗАЩИТА · ОБВИНЕНИЕ · ПРИСЯЖНЫЕ" pos={[0, 2.35, -0.55]} rot={0} w={3.1} />
    </group>
  );
}

/** Экспорт 1: 3D-объекты П4–П6 на поверхности (клумбы, вход в Ковчег, Бабка Зоя, трибуна суда) */
export function QuestsP46Props3D() {
  const store = useP46State();
  const [arkAlive, setArkAlive] = useState(!!net.legends.flags.ark_alive);
  const [arkPowerSaved, setArkPowerSaved] = useState(!!net.legends.flags.ark_power_saved);
  const [dayTick, setDayTick] = useState(0);
  const ver = useRef(-1);
  const lastDay = useRef(-1);

  useFrame(() => {
    if (net.legendsVersion !== ver.current) {
      ver.current = net.legendsVersion;
      const alive = !!net.legends.flags.ark_alive;
      const saved = !!net.legends.flags.ark_power_saved;
      setArkAlive(prev => (prev === alive ? prev : alive));
      setArkPowerSaved(prev => (prev === saved ? prev : saved));
    }
    const dayKey = net.clock.day * 24 + Math.floor(net.worldTimeNow() / 60);
    if (dayKey !== lastDay.current) {
      lastDay.current = dayKey;
      setDayTick(dayKey);
    }
  });

  const plotsBySpot = useMemo(() => {
    const map = new Map<string, GrowthPlot>();
    for (const p of store.ark?.plots ?? []) map.set(p.spotId, p);
    return map;
  }, [store.ark, store.version]);

  const curDay = store.ark?.worldDay ?? net.clock.day;
  const curMin = store.ark?.worldTime ?? net.worldTimeNow();
  // dayTick обеспечивает плавный пересчёт стадий по игровому времени между пакетами
  void dayTick;

  return (
    <group>
      {/* Судебная трибуна в Изделии (L03) */}
      <IzdelieCourtTribune3D />

      {/* Вход в бункер «Семенной Ковчег» у (315, 130) */}
      <ArkBunkerEntrance stabilized={arkPowerSaved || !!store.ark?.state.powerStabilized} alive={arkAlive} />

      {/* Бабка Зоя снаружи у подсолнухов, когда ark_alive = true */}
      {arkAlive && <BabkaZoya3D />}

      {/* Растущие 3D-клумбы в Сухом Ключе, Изделии и др. */}
      {GARDEN_SPOTS.map(spot => {
        const plot = plotsBySpot.get(spot.id);
        const stage: GrowthStage = plot ? growthStageAt(plot, curDay, curMin) : 0;
        return <GardenBed3D key={spot.id} x={spot.x} z={spot.z} plot={plot} stage={stage} />;
      })}
    </group>
  );
}

// ============================================================================
// 2. QuestsP46Hud — Ретро-CRT интерфейсы Суда (L03), Почты (L04), Ковчега (L06)
// ============================================================================

const panelStyle = {
  maxHeight: '84vh',
  overflowY: 'auto' as const,
};

const tabBarStyle = {
  display: 'flex',
  gap: '8px',
  marginBottom: '12px',
  flexWrap: 'wrap' as const,
};

const cardStyle = {
  border: '1px solid var(--a45)',
  background: 'rgba(255, 196, 80, 0.04)',
  padding: '8px 10px',
  marginBottom: '8px',
};

const rowStyle = {
  display: 'flex',
  gap: '8px',
  alignItems: 'center',
  flexWrap: 'wrap' as const,
};

/** CRT-интерфейс L03 «Суд в воронке» */
function CourtHud({ data }: { data: MsgCourt }) {
  const [selectedFact, setSelectedFact] = useState<string>('');
  const st = data.state;

  const myRoleLabel = st.roles[net.id] === 'defense'
    ? 'ЗАЩИТА'
    : st.roles[net.id] === 'prosecution'
      ? 'ОБВИНЕНИЕ'
      : st.roles[net.id] === 'observer'
        ? 'ПРИСЯЖНЫЙ-НАБЛЮДАТЕЛЬ (×3)'
        : 'НЕ ВЫБРАНА';

  const curW = data.currentWitness;
  const curStmt = curW?.statements[st.statementIdx];
  const leanPct = Math.round(((st.juryLean + 5) / 10) * 100);

  return (
    <div className="hackwrap">
      <div className="legbox" style={panelStyle}>
        <div className="leghead">
          <b>{data.def.title}</b>
          <span>
            РОЛЬ: {myRoleLabel} · ПРАВДА {st.truthScore}/{data.def.truthThreshold}
            {st.phase === 'investigate' && !st.trampled ? ` · ⏱ ${Math.ceil(st.inspectTimeLeft)} с` : ''}
          </span>
        </div>

        {/* Шкалы доверия и настроения присяжных */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: '10px', marginBottom: '12px' }}>
          <div style={cardStyle}>
            <div style={{ fontSize: '12px', opacity: 0.85 }}>ДОВЕРИЕ К ЗАЩИТЕ: {st.defenseTrust}/{data.def.maxJuryTrust}</div>
            <div className="pwrbar" style={{ marginTop: 4, marginBottom: 0 }}>
              <b style={{ width: `${(st.defenseTrust / data.def.maxJuryTrust) * 100}%` }} />
            </div>
          </div>
          <div style={cardStyle}>
            <div style={{ fontSize: '12px', opacity: 0.85 }}>ДОВЕРИЕ К ОБВИНЕНИЮ: {st.prosecutionTrust}/{data.def.maxJuryTrust}</div>
            <div className="pwrbar" style={{ marginTop: 4, marginBottom: 0 }}>
              <b style={{ width: `${(st.prosecutionTrust / data.def.maxJuryTrust) * 100}%` }} />
            </div>
          </div>
          <div style={cardStyle}>
            <div style={{ fontSize: '12px', opacity: 0.85 }}>ПРИСЯЖНЫЕ (ВИНОВЕН ← {st.juryLean >= 0 ? `+${st.juryLean}` : st.juryLean} → НЕВИНОВЕН)</div>
            <div className="pwrbar" style={{ marginTop: 4, marginBottom: 0 }}>
              <b style={{ width: `${leanPct}%` }} />
            </div>
          </div>
        </div>

        {/* Фаза выбора сторон */}
        {st.phase === 'roles' && (
          <div style={cardStyle}>
            <div className="legtitle">РАСПРЕДЕЛЕНИЕ СТОРОН · ПОДСУДИМЫЙ: {data.def.defendant}</div>
            <p className="legsub">
              В дуэте игроки могут встать по разные стороны (Защита vs Обвинение) или вместе на одну.
              В соло вторую сторону ведёт Варвара Кнут. При 3–4 игроках свободные становятся наблюдателями (голос ×3).
            </p>
            <div style={rowStyle}>
              {(['defense', 'prosecution', 'observer'] as CaseRole[]).map(r => (
                <button
                  key={r}
                  className="pbtn"
                  style={{ marginTop: 0, background: data.myRole === r ? 'var(--amber)' : undefined, color: data.myRole === r ? 'var(--ink)' : undefined }}
                  onClick={() => { net.legendsCmd({ do: 'court_role', role: r }); sfx('ui'); }}
                >
                  [{r === 'defense' ? 'ЗАЩИТА' : r === 'prosecution' ? 'ОБВИНЕНИЕ' : 'НАБЛЮДАТЕЛЬ (×3)'}]
                </button>
              ))}
            </div>
            <div style={{ marginTop: 8, fontSize: '13px' }}>
              {data.players.map(pl => (
                <div key={pl.id}>• {pl.name}: <b>{pl.role ?? 'выбирает…'}</b></div>
              ))}
              {st.npcSide && <div>• Варвара Кнут (NPC): <b>{st.npcSide === 'defense' ? 'Защита' : 'Обвинение'}</b></div>}
            </div>
            <div style={{ ...rowStyle, marginTop: 10 }}>
              <button className="pbtn" style={{ marginTop: 0 }} onClick={() => { net.legendsCmd({ do: 'court_start_investigate' }); sfx('ui'); }}>
                [НАЧАТЬ ОСМОТР ВОРОНКИ (5 МИН)]
              </button>
              <button className="pbtn" style={{ marginTop: 0 }} onClick={() => { net.legendsCmd({ do: 'court_start_trial' }); sfx('ui'); }}>
                [СРАЗУ ОТКРЫТЬ ЗАСЕДАНИЕ]
              </button>
            </div>
          </div>
        )}

        {/* Фазы расследования и заседания */}
        {(st.phase === 'investigate' || st.phase === 'trial' || st.phase === 'verdict') && (
          <div className="legbody split">
            {/* Левая колонка: Улики дела */}
            <div className="legcol">
              <div className="legtitle">УЛИКИ ДЕЛА ({st.foundFacts.length}/{data.facts.length})</div>
              {data.facts.map(f => {
                const found = st.foundFacts.includes(f.id);
                const lost = st.lostFacts.includes(f.id);
                const sel = selectedFact === f.id;
                return (
                  <div
                    key={f.id}
                    style={{
                      ...cardStyle,
                      borderColor: sel ? '#fff2b0' : undefined,
                      background: sel ? 'rgba(255,196,80,0.18)' : cardStyle.background,
                      opacity: lost ? 0.45 : 1,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
                      <b>{f.title}</b>
                      <span>{lost ? 'ПОТЕРЯНА' : found ? 'В ДЕЛЕ' : st.trampled ? 'ЗАТОПТАНА' : 'НЕ ОСМОТРЕНА'}</span>
                    </div>
                    {found && !lost && <div style={{ fontSize: '12px', marginTop: 4 }}>{f.desc}</div>}
                    {st.factExtras[f.id] && <div style={{ fontSize: '12px', color: '#9cf5a2', marginTop: 3 }}>★ {st.factExtras[f.id]}</div>}
                    <div style={{ ...rowStyle, marginTop: 6 }}>
                      {!found && !st.trampled && (
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'court_inspect', factId: f.id }); sfx('tick'); }}>
                          [ОСМОТРЕТЬ УЛИКУ]
                        </button>
                      )}
                      {found && !lost && (
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { setSelectedFact(f.id); sfx('tick'); }}>
                          {sel ? '[ВЫБРАНА ✓]' : '[ВЫБРАТЬ ДЛЯ ПРЕДЪЯВЛЕНИЯ]'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Правая колонка: Свидетели и трибуна */}
            <div className="legcol">
              {st.phase === 'investigate' && (
                <>
                  <div className="legtitle">ПОКАЗАНИЯ СВИДЕТЕЛЕЙ · ПОМЕТЬТЕ ПРОТИВОРЕЧИЯ</div>
                  {data.witnesses.map(w => (
                    <div key={w.id} style={cardStyle}>
                      <b>{w.name}</b> <span style={{ opacity: 0.75, fontSize: 12 }}>({w.roleLabel})</span>
                      {w.statements.map(s => {
                        const marked = st.markedPairs.some(([fi, si]) => si === s.id && (!selectedFact || fi === selectedFact));
                        return (
                          <div key={s.id} style={{ marginTop: 5, fontSize: 12 }}>
                            «{s.text}»
                            <button
                              className="pbtn"
                              style={{ marginTop: 4, fontSize: 11, padding: '2px 8px' }}
                              disabled={!selectedFact}
                              onClick={() => { net.legendsCmd({ do: 'court_mark', factId: selectedFact, statementId: s.id }); sfx('tick'); }}
                            >
                              [{marked ? 'СНЯТЬ ПОМЕТКУ' : 'ПОМЕТИТЬ ПРОТИВОРЕЧИЕ С ВЫБРАННОЙ УЛИКОЙ'}]
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                  <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'court_start_trial' }); sfx('ui'); }}>
                    [ЗАВЕРШИТЬ ОСМОТР → ОТКРЫТЬ СУД]
                  </button>
                </>
              )}

              {st.phase === 'trial' && curW && curStmt && (
                <>
                  <div className="legtitle">НА ТРИБУНЕ: {curW.name} ({st.witnessIdx + 1}/{data.witnesses.length})</div>
                  <div style={cardStyle}>
                    <div style={{ fontSize: 12, opacity: 0.8 }}>{curW.roleLabel}</div>
                    <p style={{ margin: '8px 0', fontSize: 15 }}>«{curStmt.text}»</p>
                    {st.brokenStatements.includes(curStmt.id) && curStmt.brokenText && (
                      <div className="legnote" style={{ marginTop: 6 }}>
                        <b>СВИДЕТЕЛЬ СЛОМАН:</b> «{curStmt.brokenText}»
                      </div>
                    )}
                    <div style={{ ...rowStyle, marginTop: 8 }}>
                      <button
                        className="pbtn"
                        style={{ marginTop: 0 }}
                        disabled={!selectedFact || st.brokenStatements.includes(curStmt.id)}
                        onClick={() => {
                          net.legendsCmd({ do: 'court_present', factId: selectedFact, statementId: curStmt.id });
                          sfx('ui');
                        }}
                      >
                        [ПРЕДЪЯВИТЬ ВЫБРАННУЮ УЛИКУ!]
                      </button>
                      <button className="pbtn" style={{ marginTop: 0 }} onClick={() => { net.legendsCmd({ do: 'court_next' }); sfx('tick'); }}>
                        [ДАЛЕЕ →]
                      </button>
                    </div>
                  </div>

                  {/* Взятка Пыля (300 крышек) */}
                  {data.canBribe && curW.bribe && (
                    <div className="legnote bad" style={{ marginTop: 8 }}>
                      <div><b>ШЁПОТ ПЫЛЯ:</b> {curW.bribe.text}</div>
                      <div style={{ ...rowStyle, marginTop: 6 }}>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'court_bribe', accept: true }); sfx('ui'); }}>
                          [ВЗЯТЬ {curW.bribe.caps} КРЫШЕК И «ПОТЕРЯТЬ» УЛИКУ]
                        </button>
                        <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'court_bribe', accept: false }); sfx('ui'); }}>
                          [ОТКАЗАТЬСЯ ПРИ ВСЕХ!]
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {st.phase === 'verdict' && (
                <div style={cardStyle}>
                  <div className="legtitle">ПРИГОВОР ПРИСЯЖНЫХ (8 ЖИТЕЛЕЙ{Object.keys(st.observerVotes).length ? ' + НАБЛЮДАТЕЛИ' : ''})</div>
                  {data.myRole === 'observer' && (
                    <div style={{ ...rowStyle, marginBottom: 10 }}>
                      <span>Ваш голос (×3):</span>
                      <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => net.legendsCmd({ do: 'court_observer_vote', vote: 'guilty' })}>[ВИНОВЕН]</button>
                      <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => net.legendsCmd({ do: 'court_observer_vote', vote: 'innocent' })}>[НЕВИНОВЕН]</button>
                      <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => net.legendsCmd({ do: 'court_observer_vote', vote: 'truth' })}>[ВИНОВНЫ ПЫЛЬ И КИРИЛЛ]</button>
                    </div>
                  )}
                  <div style={rowStyle}>
                    <button className="pbtn" style={{ marginTop: 0 }} onClick={() => { net.legendsCmd({ do: 'court_verdict', persuadeOrder: false }); sfx('ui'); }}>
                      [ОГЛАСИТЬ ПРИГОВОР]
                    </button>
                    {data.canOrderPersuade && (
                      <button className="pbtn" style={{ marginTop: 0 }} onClick={() => { net.legendsCmd({ do: 'court_verdict', persuadeOrder: true }); sfx('ui'); }}>
                        [КРАСНОРЕЧИЕ {data.def.persuadeSkillReq}: ОТПРАВИТЬ КИРИЛЛА В ОРДЕН]
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Протокол заседания */}
              {st.log.length > 0 && (
                <div style={{ ...cardStyle, marginTop: 10, maxHeight: 150, overflowY: 'auto', fontSize: 12 }}>
                  <div style={{ opacity: 0.75, marginBottom: 4 }}>ПРОТОКОЛ ЗАСЕДАНИЯ:</div>
                  {st.log.slice(-6).map((line, i) => <div key={i} style={{ marginBottom: 3 }}>{line}</div>)}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Итог дела */}
        {st.phase === 'done' && (
          <div className="legnote" style={{ marginTop: 8 }}>
            <div><b>ИСХОД СУДА:</b> {st.outcome}</div>
            <div style={{ marginTop: 4 }}>{st.log[st.log.length - 1]}</div>
            <div style={{ ...rowStyle, marginTop: 8 }}>
              <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'court_reset_board' }); sfx('ui'); }}>
                [ВЗЯТЬ НОВОЕ ДЕЛО С ДОСКИ ЗАКАЗОВ]
              </button>
            </div>
          </div>
        )}

        <div className="legfoot">
          <span>{selectedFact ? `Выбрана улика: ${data.facts.find(f => f.id === selectedFact)?.title}` : 'Выберите улику слева для пометки или предъявления'}</span>
          <button className="pbtn" onClick={() => net.legendsCmd({ do: 'court_close' })}>[ЗАКРЫТЬ · ESC]</button>
        </div>
      </div>
    </div>
  );
}

/** CRT-интерфейс L04 «Сумка Почтальона» */
function MailHud({ data }: { data: MsgMail }) {
  const [tab, setTab] = useState<'bag' | 'nyura' | 'prewar' | 'journal'>('bag');
  const [forgeOpenId, setForgeOpenId] = useState<string | null>(null);
  const st = data.state;
  const teammates = [...net.roster.values()].filter(r => r.id !== net.id);

  return (
    <div className="hackwrap">
      <div className="legbox" style={panelStyle}>
        <div className="leghead">
          <b>L04 · ПОЧТА ПУСТОШИ · СУМКА ПОЧТАЛЬОНА</b>
          <span>
            СУМКА {st.bag.length}/{MAILBAG_CAPACITY} · ЖИВЫХ {st.completedLiving.length}/12 · ДОВОЕННЫХ {st.completedPrewar.length}/{PREWAR_TOTAL}
          </span>
        </div>

        <div style={tabBarStyle}>
          {([
            ['bag', `СУМКА (${st.bag.length}/${MAILBAG_CAPACITY})`],
            ['nyura', `ЖИВЫЕ ПИСЬМА (${data.availableLiving.length})`],
            ['prewar', `ДОВОЕННЫЕ (${st.completedPrewar.length}/${PREWAR_TOTAL})`],
            ['journal', `ЖУРНАЛ ПОСЛЕДСТВИЙ (${st.journal.length})`],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              className="pbtn"
              style={{ marginTop: 0, fontSize: 13, background: tab === k ? 'var(--amber)' : undefined, color: tab === k ? 'var(--ink)' : undefined }}
              onClick={() => { setTab(k); sfx('tick'); }}
            >
              [{label}]
            </button>
          ))}
        </div>

        {tab === 'bag' && (
          <div>
            {data.bagDetails.length === 0 && (
              <p className="legsub">Сумка пуста. Возьмите письма во вкладках «ЖИВЫЕ ПИСЬМА» или «ДОВОЕННЫЕ» у Нюры «Марки».</p>
            )}
            {data.bagDetails.map(item => {
              const e = item.entry;
              const sealLabel = e.forgedIdx !== null
                ? 'ПОДДЕЛКА'
                : e.steamBotched
                  ? 'СЛЕДЫ ПАРА!'
                  : e.steamed
                    ? 'ВСКРЫТО ЧИСТО'
                    : e.sealed
                      ? 'ЗАПЕЧАТАНО'
                      : 'ОТКРЫТО';
              return (
                <div key={e.id} style={cardStyle}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <b>{item.title}</b>
                    <span style={{ fontSize: 12 }}>[{sealLabel}]</span>
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.85, marginTop: 2 }}>
                    От: <b>{item.from}</b> → Кому: <b>{item.to}</b> · Куда: {item.place} ({Math.round(item.x)}, {Math.round(item.z)})
                  </div>
                  {item.text ? (
                    <div style={{ margin: '6px 0', padding: '6px 8px', borderLeft: '2px solid var(--amber)', fontSize: 13 }}>{item.text}</div>
                  ) : (
                    <div style={{ margin: '6px 0', fontSize: 12, opacity: 0.7 }}>Конверт запечатан сургучом. Вскройте над паром у костра (или у Нюры), чтобы прочитать.</div>
                  )}

                  <div style={{ ...rowStyle, marginTop: 6 }}>
                    <button
                      className="pbtn"
                      style={{ marginTop: 0, fontSize: 12 }}
                      onClick={() => { net.legendsCmd({ do: 'mail_deliver', letterId: e.id }); sfx('ui'); }}
                    >
                      [{item.canDeliverHere ? 'ДОСТАВИТЬ СЕЙЧАС ✓' : 'ДОСТАВИТЬ (НУЖНО ПОДОЙТИ)'}]
                    </button>
                    {e.kind === 'living' && e.sealed && !e.steamed && (
                      <button
                        className="pbtn"
                        style={{ marginTop: 0, fontSize: 12 }}
                        onClick={() => { net.legendsCmd({ do: 'mail_steam', letterId: e.id }); sfx('tick'); }}
                      >
                        [{data.nearCampfire ? 'ВСКРЫТЬ НАД ПАРОМ ✓' : 'НАД ПАРОМ (НУЖЕН КОСТЁР)'}]
                      </button>
                    )}
                    {e.kind === 'living' && item.forgedVariants && (
                      <button
                        className="pbtn"
                        style={{ marginTop: 0, fontSize: 12 }}
                        onClick={() => { setForgeOpenId(forgeOpenId === e.id ? null : e.id); sfx('tick'); }}
                      >
                        [ПОДДЕЛАТЬ ({item.forgeReq})]
                      </button>
                    )}
                    <button
                      className="pbtn"
                      style={{ marginTop: 0, fontSize: 12 }}
                      onClick={() => { net.legendsCmd({ do: 'mail_burn', letterId: e.id }); sfx('ui'); }}
                    >
                      [СЖЕЧЬ]
                    </button>
                    {teammates.map(tm => (
                      <button
                        key={tm.id}
                        className="pbtn"
                        style={{ marginTop: 0, fontSize: 11 }}
                        onClick={() => { net.legendsCmd({ do: 'mail_give', letterId: e.id, targetId: tm.id }); sfx('tick'); }}
                      >
                        [ПЕРЕДАТЬ: {tm.name}]
                      </button>
                    ))}
                  </div>

                  {forgeOpenId === e.id && item.forgedVariants && (
                    <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid var(--a45)' }}>
                      <div style={{ fontSize: 12, marginBottom: 4 }}>
                        Выберите вариант подделки ({item.hasSample ? 'образец почерка есть ✓' : 'сначала вскройте письмо над паром для образца'}):
                      </div>
                      {item.forgedVariants.map((v, idx) => (
                        <button
                          key={v.id}
                          className="pbtn"
                          style={{ marginTop: 4, fontSize: 12, width: '100%' }}
                          onClick={() => {
                            net.legendsCmd({ do: 'mail_forge', letterId: e.id, variantIdx: idx });
                            setForgeOpenId(null);
                            sfx('ui');
                          }}
                        >
                          [{idx + 1}] {v.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === 'nyura' && (
          <div>
            <p className="legsub">Стол сортировки Нюры «Марки» в Изделии. Каждое живое письмо меняет долину через 1–3 игровых дня.</p>
            {data.availableLiving.map(l => (
              <div key={l.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <b>{l.from} → {l.to}</b> ({l.subject})
                  <div style={{ fontSize: 12, opacity: 0.8 }}>{l.place}</div>
                </div>
                <button
                  className="pbtn"
                  style={{ marginTop: 0, fontSize: 12 }}
                  disabled={st.bag.length >= MAILBAG_CAPACITY}
                  onClick={() => { net.legendsCmd({ do: 'mail_take', kind: 'living', letterId: l.id }); sfx('tick'); }}
                >
                  [В СУМКУ]
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'prewar' && (
          <div>
            <div style={cardStyle}>
              <div>ВЕХА 50 ПИСЕM: {st.vanUnlocked ? 'ФУРГОН «ПОЧТА» ОТКРЫТ ✓' : `${st.completedPrewar.length}/${PREWAR_VAN_MILESTONE} до фургона «Почта»`}</div>
              <div className="pwrbar" style={{ marginTop: 4 }}>
                <b style={{ width: `${Math.min(100, Math.round((st.completedPrewar.length / PREWAR_VAN_MILESTONE) * 100))}%` }} />
              </div>
              <div>ВЕХА 200 ПИСЕМ: {st.stampUnlocked ? '«ПОЧТОВАЯ МАРКА МЕДНОГОРСКА» ПОЛУЧЕНА ✓' : `${st.completedPrewar.length}/${PREWAR_TOTAL} до коллекционной марки`}</div>
            </div>
            {data.nextPrewarBatch.map(pw => (
              <div key={pw.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <div>
                  <b>№{pw.num} · {pw.oldAddress}</b> → {pw.modernPlace}
                  <div style={{ fontSize: 12, opacity: 0.8 }}>{pw.from} → {pw.to}</div>
                </div>
                <button
                  className="pbtn"
                  style={{ marginTop: 0, fontSize: 12 }}
                  disabled={st.bag.length >= MAILBAG_CAPACITY}
                  onClick={() => { net.legendsCmd({ do: 'mail_take', kind: 'prewar', num: pw.num }); sfx('tick'); }}
                >
                  [В СУМКУ]
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'journal' && (
          <div>
            <p className="legsub">Журнал «Последствия писем»: отслеживает политические, личные и довоенные события долины.</p>
            {st.journal.length === 0 && <div style={cardStyle}>Пока нет записей — доставьте или сожгите первое письмо.</div>}
            {[...st.journal].reverse().map(j => (
              <div key={j.id} style={cardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <b>День {j.day} · {j.title}</b>
                  <span>{j.resolved ? 'СВЕРШИЛОСЬ ✓' : 'В ПУТИ (1–3 ДН.)'}</span>
                </div>
                <div style={{ fontSize: 13, marginTop: 4 }}>{j.text}</div>
              </div>
            ))}
          </div>
        )}

        <div className="legfoot">
          <span>{data.nearCampfire ? 'Котелок рядом: можно вскрывать письма над паром' : 'Подойдите к костру или Нюре для вскрытия над паром'}</span>
          <button className="pbtn" onClick={() => net.legendsCmd({ do: 'mail_close' })}>[ЗАКРЫТЬ · ESC]</button>
        </div>
      </div>
    </div>
  );
}

/** CRT-интерфейс L06 «Семенной Ковчег» и грядок (механика 10) */
function ArkHud({ data }: { data: MsgArk }) {
  const [tab, setTab] = useState<'bunker' | 'garden' | 'choices'>('bunker');
  const [species, setSpecies] = useState<PlantSpecies>('sunflower_ksusha');
  const st = data.state;

  const plotsBySpot = new Map(data.plots.map(p => [p.spotId, p]));

  return (
    <div className="hackwrap">
      <div className="legbox" style={panelStyle}>
        <div className="leghead">
          <b>L06 · СЕМЕННОЙ КОВЧЕГ · СУХОЙ КЛЮЧ ({ARK_BUNKER.entrance[0]}, {ARK_BUNKER.entrance[1]})</b>
          <span>
            КЛУМБ {data.plots.length}/{MAX_GROWTH_PLOTS} · {data.arkAlive ? 'ЗОЯ НА СОЛНЦЕ ✓' : 'В БУНКЕРЕ'} · ДЕНЬ {data.worldDay}
          </span>
        </div>

        <div style={tabBarStyle}>
          {([
            ['bunker', 'БУНКЕР И ХОЛОДИЛЬНИКИ'],
            ['garden', `ГРЯДКИ И РОСТ (${data.plots.length})`],
            ['choices', 'СУДЬБА КОВЧЕГА'],
          ] as const).map(([k, label]) => (
            <button
              key={k}
              className="pbtn"
              style={{ marginTop: 0, fontSize: 13, background: tab === k ? 'var(--amber)' : undefined, color: tab === k ? 'var(--ink)' : undefined }}
              onClick={() => { setTab(k); sfx('tick'); }}
            >
              [{label}]
            </button>
          ))}
        </div>

        {tab === 'bunker' && (
          <div>
            {/* Табло 4 холодильных залов */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
              {ARK_HALLS.map(h => (
                <div key={h.nodeId} style={cardStyle}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{h.name}</div>
                  <div style={{ fontSize: 12, marginTop: 2 }}>
                    Температура: <b>{st.powerStabilized ? `${h.tempOn}°C (НОРМА)` : `${h.tempOff}°C (КРИТ. ${h.critTemp}°C!)`}</b>
                  </div>
                </div>
              ))}
            </div>

            <div style={cardStyle}>
              <div><b>Бабка Зоя (агроном, 247 лет):</b> {!st.entered ? 'В бункере под Сухим Ключом' : !st.zoyaCalm ? 'Прячется с ракетницей — успокойте её!' : data.arkAlive ? 'Вышла наружу и любуется подсолнухами Ксюши!' : 'Ждёт, когда вы спасёте холод и посадите ящик №114 на солнце.'}</div>
              <div style={{ ...rowStyle, marginTop: 8 }}>
                {!st.discovered && (
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_well_coin' }); sfx('tick'); }}>
                    [БРОСИТЬ КРЫШКУ В КОЛОДЕЦ ({st.wellCaps}/{L06_ARK.wellCapsNeeded})]
                  </button>
                )}
                {!st.entered && (
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_descend' }); sfx('ui'); }}>
                    [СПУСТИТЬСЯ В КОВЧЕГ (315, 130)]
                  </button>
                )}
                {st.entered && !st.zoyaCalm && (
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_calm_zoya' }); sfx('ui'); }}>
                    [УСПОКОИТЬ ЗОЮ (КРАСНОРЕЧИЕ {L06_ARK.calmSpeechReq} ИЛИ ПЛЁНКА)]
                  </button>
                )}
                {st.zoyaCalm && !st.powerStabilized && (
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_start_power' }); sfx('ui'); }}>
                    [РАЗВОДКА ПИТАНИЯ ХОЛОДИЛЬНИКОВ (12 кВт)]
                  </button>
                )}
                {st.bugsThreat > 0 && (
                  <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_bug_shoo' }); sfx('ui'); }}>
                    [ОТОГНАТЬ ЖУКОВ ОТ КАБЕЛЕЙ ({st.bugsThreat}%)]
                  </button>
                )}
              </div>
            </div>

            {st.powerStabilized && (
              <div style={cardStyle}>
                <b>ПОСТОЯННОЕ ПИТАНИЕ:</b> {st.permanentPower === 'none' ? 'Временный генератор (нужны 3 электроники/батареи или кабель от «Солнца-2»)' : st.permanentPower === 'sun2_cable' ? 'Кабель от «Солнца-2» подключён ✓' : 'Довоенные батареи установлены ✓'}
                {st.permanentPower === 'none' && (
                  <div style={{ ...rowStyle, marginTop: 6 }}>
                    <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} onClick={() => { net.legendsCmd({ do: 'ark_fuel', method: 'batteries' }); sfx('ui'); }}>
                      [ПОСТАВИТЬ 3 БАТАРЕИ / ЭЛЕКТРОНИКИ]
                    </button>
                    <button className="pbtn" style={{ marginTop: 0, fontSize: 12 }} disabled={!data.sun2Ready} onClick={() => { net.legendsCmd({ do: 'ark_fuel', method: 'sun2_cable' }); sfx('ui'); }}>
                      [КАБЕЛЬ ОТ «СОЛНЦА-2» (РЕМОНТ {L06_ARK.sunCableRepairReq}){data.sun2Ready ? ' ✓' : ' · НУЖЕН L01-В'}]
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'garden' && (
          <div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, marginBottom: 6 }}>ВЫБЕРИТЕ СЕМЕНА ДЛЯ ПОСАДКИ (стадии: 0 дн. → 2 дн. ростки → 5 дн. стебли → 10 дн. цветение):</div>
              <div style={rowStyle}>
                {(Object.keys(PLANT_SPECIES) as PlantSpecies[]).map(sp => (
                  <button
                    key={sp}
                    className="pbtn"
                    style={{ marginTop: 0, fontSize: 12, background: species === sp ? 'var(--amber)' : undefined, color: species === sp ? 'var(--ink)' : undefined }}
                    onClick={() => { setSpecies(sp); sfx('tick'); }}
                  >
                    [{PLANT_SPECIES[sp].name}]
                  </button>
                ))}
              </div>
            </div>

            {GARDEN_SPOTS.map(spot => {
              const plot = plotsBySpot.get(spot.id);
              return (
                <div key={spot.id} style={{ ...cardStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <b>{spot.name}</b> <span style={{ fontSize: 12, opacity: 0.75 }}>({spot.placeLabel})</span>
                    {plot ? (
                      <div style={{ fontSize: 12, marginTop: 2 }}>
                        Стадия {plot.stage}/3 · {plot.label} · {plot.daysElapsed} дн. · Табличка: «{plot.plantedBy}»{plot.watered ? ' · ПОЛИТО' : ''}
                      </div>
                    ) : (
                      <div style={{ fontSize: 12, opacity: 0.7 }}>Пустая грядка — ждёт семян</div>
                    )}
                  </div>
                  <div style={rowStyle}>
                    {(!plot || plot.trampled) && (
                      <button
                        className="pbtn"
                        style={{ marginTop: 0, fontSize: 12 }}
                        disabled={!st.powerStabilized}
                        onClick={() => { net.legendsCmd({ do: 'ark_plant', spotId: spot.id, species }); sfx('ui'); }}
                      >
                        [ПОСАДИТЬ]
                      </button>
                    )}
                    {plot && !plot.trampled && !plot.watered && (
                      <button
                        className="pbtn"
                        style={{ marginTop: 0, fontSize: 12 }}
                        onClick={() => { net.legendsCmd({ do: 'ark_water', plotId: plot.id }); sfx('tick'); }}
                      >
                        [ПОЛИТЬ (+25%)]
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'choices' && (
          <div style={cardStyle}>
            <div className="legtitle">РЕШЕНИЯ ПО «СЕМЕННОМУ КОВЧЕГУ»</div>
            <div className="legacts">
              <button
                className="pbtn"
                disabled={st.agafyaTold}
                onClick={() => { net.legendsCmd({ do: 'ark_choice', choice: 'tell_agafya' }); sfx('ui'); }}
              >
                [{st.agafyaTold ? 'АГАФЬЯ ЗНАЕТ О РОДСТВЕ С ЗОЕЙ ✓' : 'РАССКАЗАТЬ СТАРОСТЕ АГАФЬЕ, ЧТО ЗОЯ — ЕЁ ПРАБАБКА (ЗАЩИТА ДЕРЕВНИ)'}]
              </button>
              <button
                className="pbtn"
                disabled={st.choice !== 'none'}
                onClick={() => { net.legendsCmd({ do: 'ark_choice', choice: 'sell_syndicate' }); sfx('ui'); }}
              >
                [ПРОДАТЬ ЯЩИК СЕМЯН СИНДИКАТУ «СИЯНИЕ» (+{L06_ARK.sellSyndicateCaps} КРЫШЕК, −КАРМА)]
              </button>
              <button
                className="pbtn"
                disabled={st.choice !== 'none'}
                onClick={() => { net.legendsCmd({ do: 'ark_choice', choice: 'give_order' }); sfx('ui'); }}
              >
                [ПЕРЕДАТЬ КОВЧЕГ ОРДЕНУ СТАЛЬНОГО КУПОЛА (БУНКЕР ОПЕЧАТАЮТ)]
              </button>
            </div>
          </div>
        )}

        <div className="legfoot">
          <span>Живые грядки снижают цены на еду в поселении на 10% и привлекают пчёл</span>
          <button className="pbtn" onClick={() => net.legendsCmd({ do: 'ark_close' })}>[ЗАКРЫТЬ · ESC]</button>
        </div>
      </div>
    </div>
  );
}

/** Экспорт 2: Ретро-CRT интерфейсы Суда (L03), Сумки Почтальона (L04) и Ковчега (L06) */
export function QuestsP46Hud() {
  const store = useP46State();
  const courtOpen = !!store.court?.open;
  const mailOpen = !!store.mail?.open;
  const arkOpen = !!store.ark?.open;

  useEffect(() => {
    if (!courtOpen && !mailOpen && !arkOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      if (courtOpen) net.legendsCmd({ do: 'court_close' });
      else if (mailOpen) net.legendsCmd({ do: 'mail_close' });
      else if (arkOpen) net.legendsCmd({ do: 'ark_close' });
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [courtOpen, mailOpen, arkOpen]);

  if (courtOpen && store.court) return <CourtHud data={store.court} />;
  if (mailOpen && store.mail) return <MailHud data={store.mail} />;
  if (arkOpen && store.ark) return <ArkHud data={store.ark} />;
  return null;
}
