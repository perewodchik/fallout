// Шоу «Счастливый билет» (Ш2–Ш4):
// 1) LuckyShow3D() — 3D-павильон «Медь-ТВ» на западной стороне Изделия (x=595, z=-29):
//    вывеска с бегущими лампочками, мачта с красным маяком, сцена с 6 софитами, зал с манекенами,
//    робот-ведущий Лев Улыбин («Конферансье-3») с микрофоном и мигающим экраном-улыбкой,
//    3 пронумерованные двери супер-игры, вращающееся 12-секторное колесо мутаторов,
//    гараж с «Метеором-77», а также телевизор и Доска славы/позора в баре «Последний звонок»!
// 2) LuckyShowHud() — ретро-телевизионный CRT-интерфейс в стиле «телеэфир 2077» для всех 4 раундов,
//    кассы Пыля, ставок Варвары, горячей картошки, колеса, трёх дверей Монти Холла и конверта Зотова.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clockLabel, levelAt } from '@db/shared';
import {
  EMPTY_SHOW_MSG,
  SHOW_BET_META,
  SHOW_HOST,
  SHOW_MAX_BET,
  SHOW_PAVILION,
  WHEEL_SECTORS,
  isShowBeaconLit,
  type MsgShow,
  type ShowBetKind,
  type ShowCmd,
} from '../../../packages/shared/src/legends/show.ts';
import { net } from './net';
import { pbr } from './pbr';
import { sfx } from './sfx';
import { Sign } from './Surface';

// ══════════════════════════════════════════════════════════════════════════════
// КЛИЕНТСКАЯ ШИНА СОСТОЯНИЯ ШОУ (подключается к net.room автоматически)
// ══════════════════════════════════════════════════════════════════════════════

let showStore: MsgShow = EMPTY_SHOW_MSG;
const showListeners = new Set<() => void>();
const attachedRooms = new WeakSet<object>();

function emitShow(next: MsgShow) {
  showStore = next;
  for (const fn of showListeners) fn();
}

function attachShowListener() {
  const room = net.room;
  if (room && !attachedRooms.has(room)) {
    attachedRooms.add(room);
    room.onMessage('show', (m: MsgShow) => {
      const wasOpen = showStore.open;
      emitShow(m);
      if (m.open && !wasOpen && document.pointerLockElement) {
        document.exitPointerLock();
      }
    });
  }
  const external = (net as unknown as { show?: MsgShow }).show;
  if (external && external !== showStore) {
    emitShow(external);
  }
}

export function sendShowCmd(cmd: ShowCmd) {
  attachShowListener();
  if (net.room) net.room.send('show', cmd);
}

export function useShowState(): MsgShow {
  const [snap, setSnap] = useState<MsgShow>(showStore);
  useEffect(() => {
    const sync = () => setSnap(showStore);
    showListeners.add(sync);
    attachShowListener();
    const t = window.setInterval(() => {
      attachShowListener();
      setSnap(showStore);
    }, 250);
    return () => {
      showListeners.delete(sync);
      window.clearInterval(t);
    };
  }, []);
  return snap;
}

// ══════════════════════════════════════════════════════════════════════════════
// 1. 3D-СЦЕНА ПАВИЛЬОНА «МЕДЬ-ТВ» И БАРА «ПОСЛЕДНИЙ ЗВОНОК» (LuckyShow3D)
// ══════════════════════════════════════════════════════════════════════════════

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

function makeWheelTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;
  const cx = 256, cy = 256, r = 246;
  const step = (Math.PI * 2) / WHEEL_SECTORS.length;

  WHEEL_SECTORS.forEach((sec, i) => {
    const a0 = i * step - Math.PI / 2;
    const a1 = a0 + step;
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, r, a0, a1);
    g.closePath();
    g.fillStyle = sec.color;
    g.fill();
    g.strokeStyle = '#e7d5a1';
    g.lineWidth = 4;
    g.stroke();

    g.save();
    g.translate(cx, cy);
    g.rotate(a0 + step / 2);
    g.fillStyle = '#fff5d6';
    g.font = '700 22px Oswald, Arial Narrow, sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillText(sec.short, r - 18, 0);
    g.restore();
  });

  // Центр колеса
  g.beginPath();
  g.arc(cx, cy, 42, 0, Math.PI * 2);
  g.fillStyle = '#25211c';
  g.fill();
  g.strokeStyle = '#f2c95c';
  g.lineWidth = 6;
  g.stroke();
  g.fillStyle = '#f2c95c';
  g.font = '700 20px monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('7-ТВ', cx, cy);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmileTexture(mode: 'smile' | 'laugh' | 'solemn'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = mode === 'solemn' ? '#120e08' : '#16281c';
  g.fillRect(0, 0, 256, 160);
  // Строки развёртки CRT
  g.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < 160; y += 4) g.fillRect(0, y, 256, 2);

  g.strokeStyle = mode === 'solemn' ? '#e8b65a' : '#7ef59b';
  g.fillStyle = mode === 'solemn' ? '#e8b65a' : '#7ef59b';
  g.lineWidth = 8;
  g.lineCap = 'round';
  // Глаза
  g.beginPath();
  g.arc(82, 54, 12, 0, Math.PI * 2);
  g.arc(174, 54, 12, 0, Math.PI * 2);
  g.fill();
  // Улыбка
  g.beginPath();
  if (mode === 'solemn') {
    g.moveTo(86, 114);
    g.lineTo(170, 114);
  } else if (mode === 'laugh') {
    g.arc(128, 86, 46, 0.1 * Math.PI, 0.9 * Math.PI);
    g.closePath();
    g.fill();
  } else {
    g.arc(128, 82, 44, 0.15 * Math.PI, 0.85 * Math.PI);
  }
  g.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeDoorNumberTexture(num: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#241a12';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#f2c14e';
  g.lineWidth = 8;
  g.strokeRect(8, 8, 112, 112);
  g.fillStyle = '#ffdf78';
  g.font = '700 84px Oswald, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(String(num), 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBarBoardTexture(hall: MsgShow['hallOfFame'], shame: MsgShow['shamePhoto']): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const g = c.getContext('2d')!;
  g.fillStyle = '#261d16';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = '#b48a4e';
  g.lineWidth = 10;
  g.strokeRect(8, 8, 496, 304);

  if (shame) {
    g.fillStyle = '#8b2f24';
    g.fillRect(24, 24, 464, 52);
    g.fillStyle = '#f7e5bc';
    g.font = '700 30px Oswald, sans-serif';
    g.textAlign = 'center';
    g.fillText('ДОСКА ПОЗОРА · ЯМА УНЫНИЯ', 256, 60);
    // Смешной «мокрый» силуэт на фотокарточке
    g.fillStyle = '#c8bea6';
    g.fillRect(156, 94, 200, 130);
    g.fillStyle = '#334d44';
    g.fillRect(168, 106, 176, 94);
    g.fillStyle = '#7db8a2';
    g.fillRect(168, 168, 176, 32);
    g.fillStyle = '#201812';
    g.font = '700 20px monospace';
    g.fillText(`${shame.names.join(' и ')}`, 256, 255);
    g.fillStyle = '#e8b95b';
    g.font = '600 18px monospace';
    g.fillText(`Выпуск №${shame.episode} · ${shame.score} баллов (мокрые!)`, 256, 286);
  } else {
    g.fillStyle = '#2d4438';
    g.fillRect(24, 24, 464, 52);
    g.fillStyle = '#ffe082';
    g.font = '700 30px Oswald, sans-serif';
    g.textAlign = 'center';
    g.fillText('ДОСКА СЛАВЫ «СЧАСТЛИВОГО БИЛЕТА»', 256, 60);
    g.textAlign = 'left';
    g.font = '600 20px monospace';
    if (!hall.length) {
      g.fillStyle = '#cfc3a5';
      g.fillText('1977–2077: билет №0947-23 не востребован', 36, 135);
      g.fillStyle = '#9e9278';
      g.fillText('Наберите 600+ баллов на «Медь-ТВ»,', 36, 178);
      g.fillText('чтобы попасть на доску в «Последнем звонке»!', 36, 210);
    } else {
      hall.slice(0, 5).forEach((entry, i) => {
        g.fillStyle = i === 0 ? '#ffe082' : '#ded3b5';
        g.fillText(`${i + 1}. ${entry.names.join(', ')} — ${entry.score} б. (${entry.season})`, 34, 118 + i * 38);
      });
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBarTvTexture(tvFixed: boolean, phase: MsgShow['phase'], score: number, seasonYear: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const g = c.getContext('2d')!;
  if (!tvFixed) {
    // Белый шум сломанного кинескопа
    for (let y = 0; y < 192; y += 4) {
      for (let x = 0; x < 256; x += 4) {
        const v = 25 + Math.floor(((x * 37 + y * 17) % 97) * 1.4);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x, y, 4, 4);
      }
    }
    g.fillStyle = 'rgba(0,0,0,0.65)';
    g.fillRect(28, 72, 200, 46);
    g.fillStyle = '#d4c39c';
    g.font = '700 18px monospace';
    g.textAlign = 'center';
    g.fillText('НЕТ КИНЕСКОПА', 128, 100);
  } else {
    g.fillStyle = phase === 'final_2077' ? '#120d08' : '#12291e';
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = '#c83428';
    g.fillRect(12, 12, 84, 24);
    g.fillStyle = '#fff';
    g.font = '700 13px monospace';
    g.textAlign = 'center';
    g.fillText(phase === 'idle' ? 'МЕДЬ-ТВ 7' : '● В ЭФИРЕ', 54, 29);

    g.fillStyle = '#ffe082';
    g.font = '700 20px Oswald, sans-serif';
    g.fillText('СЧАСТЛИВЫЙ БИЛЕТ', 128, 78);
    g.fillStyle = '#8ef0a8';
    g.font = '600 16px monospace';
    g.fillText(phase === 'idle' ? `СЕЗОН ${seasonYear} · ОЖИДАНИЕ` : `ТАБЛО: ${score} БАЛЛОВ`, 128, 118);
    g.fillStyle = '#d4c8a6';
    g.font = '500 13px monospace';
    g.fillText(phase === 'idle' ? 'Эфир в 21:00 (каждый 3-й день)' : `ФАЗА: ${phase.toUpperCase()}`, 128, 152);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 3D-декорации павильона «Медь-ТВ» и телевизора/доски в баре «Последний звонок» */
export function LuckyShow3D() {
  const show = useShowState();
  const [, setLegVer] = useState(0);
  const legVerRef = useRef(-1);

  const rust = useMemo(() => pbr('rusty_metal_02', 2, { proj: true, metal: 0.6 }), []);
  const wood = useMemo(() => pbr('weathered_planks', 2, { proj: true, color: '#6b533e' }), []);
  const stageMat = useMemo(() => std({ color: '#422526', roughness: 0.62, metalness: 0.15 }), []);
  const goldMat = useMemo(() => std({ color: '#d4a63a', metalness: 0.78, roughness: 0.3 }), []);
  const darkMetal = useMemo(() => std({ color: '#242320', metalness: 0.72, roughness: 0.48 }), []);
  const velvetMat = useMemo(() => std({ color: '#7a2028', roughness: 0.85 }), []);
  const glassMat = useMemo(() => std({ color: '#9cc2c8', transparent: true, opacity: 0.34, roughness: 0.25 }), []);
  const wheelTex = useMemo(makeWheelTexture, []);
  const smileOk = useMemo(() => makeSmileTexture('smile'), []);
  const smileLaugh = useMemo(() => makeSmileTexture('laugh'), []);
  const smileSolemn = useMemo(() => makeSmileTexture('solemn'), []);
  const doorTex = useMemo(() => [1, 2, 3].map(makeDoorNumberTexture), []);

  const tvFixed = show.tvFixed || !!net.legends.flags.show_tv_fixed;
  const done2077 = show.done2077 || !!net.legends.flags.show_2077_done;
  const hasBell = !!net.legends.flags.meteor77_bell;

  const boardTex = useMemo(
    () => makeBarBoardTexture(show.hallOfFame, show.shamePhoto),
    [show.hallOfFame, show.shamePhoto],
  );
  const tvTex = useMemo(
    () => makeBarTvTexture(tvFixed, show.phase, show.score, show.seasonYear),
    [tvFixed, show.phase, show.score, show.seasonYear],
  );

  // Рефы анимации
  const beaconMatRef = useRef<THREE.MeshStandardMaterial>(null!);
  const bulbsRef = useRef<THREE.Group>(null!);
  const wheelMeshRef = useRef<THREE.Mesh>(null!);
  const hostGroupRef = useRef<THREE.Group>(null!);
  const hostArmRef = useRef<THREE.Group>(null!);
  const spot1Ref = useRef<THREE.Mesh>(null!);
  const spot2Ref = useRef<THREE.Mesh>(null!);
  const boxerRef = useRef<THREE.Group>(null!);
  const doorRefs = useRef<(THREE.Group | null)[]>([null, null, null]);
  const wheelCur = useRef(0);

  // 18 сидящих манекенов в зале (3 ряда × 6 кресел, 1-е место в 1-м ряду свободно для Зотова!)
  const mannequins = useMemo(() => {
    const outfits = ['#8f3a34', '#395a78', '#7d6938', '#4d6b47', '#6c3f68', '#965c36'];
    const list: { x: number; z: number; col: string; empty?: boolean }[] = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const x = 721.4 + row * 1.45;
        const z = -32.4 + col * 1.36;
        // Пустое кресло в первом ряду для Гордея Зотова!
        const empty = row === 0 && col === 2;
        list.push({ x, z, col: outfits[(row * 5 + col) % outfits.length], empty });
      }
    }
    return list;
  }, []);

  // Шарики в «Яме уныния»
  const pitBalls = useMemo(
    () => [
      [-0.4, -0.5, '#d9483b'], [0.25, -0.35, '#e2b838'], [-0.15, 0.2, '#3d82d6'],
      [0.45, 0.35, '#54b862'], [-0.5, 0.45, '#e2b838'], [0.05, -0.1, '#d9483b'],
    ] as [number, number, string][],
    [],
  );

  const marqueeBulbs = useMemo(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i < 10; i++) pts.push([-2.7 + i * 0.6, 0.62]);
    for (let i = 0; i < 10; i++) pts.push([-2.7 + i * 0.6, -0.62]);
    return pts;
  }, []);

  useFrame(({ clock }, delta) => {
    if (net.legendsVersion !== legVerRef.current) {
      legVerRef.current = net.legendsVersion;
      setLegVer(v => v + 1);
    }
    if (levelAt(net.me.x) !== 4) return;
    const t = clock.elapsedTime;
    const live = show.phase !== 'idle';
    const blackout = show.phase === 'final_2077';
    const beacon = show.beaconLit || isShowBeaconLit(net.clock.day, net.worldTimeNow(), live);

    // Красный маяк на крышной мачте «Медь-ТВ»
    if (beaconMatRef.current) {
      const pulse = beacon ? 1.4 + 1.8 * (0.5 + 0.5 * Math.sin(t * 4.2)) : 0.05;
      beaconMatRef.current.emissiveIntensity = pulse;
    }

    // Бегущие лампочки вывески
    if (bulbsRef.current) {
      bulbsRef.current.children.forEach((child, idx) => {
        const mesh = child as THREE.Mesh;
        const m = mesh.material as THREE.MeshStandardMaterial;
        const lit = !blackout && ((Math.floor(t * 5) + idx) % 3 !== 0);
        m.emissiveIntensity = lit ? (live ? 2.8 : 1.5) : 0.1;
      });
    }

    // Плавное вращение колеса мутаторов
    if (wheelMeshRef.current) {
      const targetRad = -(show.wheelAngle * Math.PI) / 180;
      wheelCur.current += (targetRad - wheelCur.current) * Math.min(1, delta * 3.8);
      wheelMeshRef.current.rotation.z = wheelCur.current;
    }

    // Ведущий Лев Улыбин: покачивание корпуса и взмах микрофоном
    if (hostGroupRef.current) {
      hostGroupRef.current.rotation.y = Math.PI / 2 + Math.sin(t * (live ? 1.8 : 0.7)) * 0.24;
    }
    if (hostArmRef.current) {
      hostArmRef.current.rotation.x = -0.35 + Math.sin(t * (live ? 4.5 : 1.2)) * (blackout ? 0.03 : 0.22);
    }

    // Два движущихся софита
    if (spot1Ref.current) spot1Ref.current.rotation.z = Math.sin(t * 0.9) * 0.35;
    if (spot2Ref.current) spot2Ref.current.rotation.z = Math.cos(t * 0.75) * 0.35;

    // Качающийся манекен-боксёр полосы «Горячая картошка»
    if (boxerRef.current) {
      boxerRef.current.rotation.z = Math.sin(t * 3.1) * 0.38;
    }

    // Открытие 3 дверей супер-игры
    doorRefs.current.forEach((grp, idx) => {
      if (!grp) return;
      const open = show.revealedDoor === idx || show.finalDoor === idx;
      const target = open ? Math.PI * 0.58 : 0;
      grp.rotation.y += (target - grp.rotation.y) * Math.min(1, delta * 5);
    });
  });

  const px = SHOW_PAVILION.x;
  const pz = SHOW_PAVILION.z;
  const blackout = show.phase === 'final_2077';
  const live = show.phase !== 'idle';
  const smileTex = blackout ? smileSolemn : show.crowdFx === 'laugh' ? smileLaugh : smileOk;

  return (
    <group name="lucky-show-world">
      {/* ── ПАВИЛЬОН «МЕДЬ-ТВ» (x=595, z=-29) ─────────────────────────────── */}
      <group position={[px, 0, pz]}>
        {/* Крышная ферма и высокая мачта «МЕДЬ-ТВ · 7 КАНАЛ» */}
        <group position={[0, 4.4, 0]}>
          <mesh position={[0, 4.5, 0]} material={rust} castShadow>
            <cylinderGeometry args={[0.12, 0.24, 9.0, 8]} />
          </mesh>
          {[2.2, 4.6, 7.0].map((y, i) => (
            <mesh key={i} position={[0, y, 0]} material={rust}>
              <boxGeometry args={[1.9 - i * 0.35, 0.1, 0.1]} />
            </mesh>
          ))}
          {/* Мигающая красная лампа на вершине мачты */}
          <mesh position={[0, 9.15, 0]}>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial ref={beaconMatRef} color="#ff3b2a" emissive="#ff2414" emissiveIntensity={1.6} />
          </mesh>
          <Sign text="МЕДЬ-ТВ · 7 КАНАЛ" sub="шоу «Счастливый билет»" pos={[0, 1.3, 0]} rot={Math.PI / 2} w={5.6} color="#ffdf7a" bg="#381918" />
        </group>

        {/* Фасадная вывеска с бегущими лампочками над восточным входом */}
        <group position={[7.24, 3.62, 0]} rotation-y={Math.PI / 2}>
          <mesh material={std({ color: '#3b1c18', roughness: 0.65 })} castShadow>
            <boxGeometry args={[6.1, 1.5, 0.24]} />
          </mesh>
          <Sign text="СЧАСТЛИВЫЙ БИЛЕТ" sub="прямой эфир · касса и ставки" pos={[0, 0, 0.14]} w={5.4} color="#ffe48c" bg="#2a1412" />
          <group ref={bulbsRef} position={[0, 0, 0.15]}>
            {marqueeBulbs.map(([bx, by], i) => (
              <mesh key={i} position={[bx, by, 0]}>
                <sphereGeometry args={[0.07, 8, 6]} />
                <meshStandardMaterial color="#fff0b8" emissive="#ffb830" emissiveIntensity={1.8} />
              </mesh>
            ))}
          </group>
        </group>

        {/* Вывески кассы Пыля и окна ставок Варвары в фойе */}
        <Sign text="КАССА БИЛЕТОВ" sub="Пыль · 60 крышек" pos={[5.6, 2.35, -3.2]} rot={-Math.PI / 2} w={2.4} color="#f5dc93" bg="#2e241b" />
        <Sign text="ОКНО СТАВОК" sub="Варвара · до 200 кр." pos={[5.6, 2.35, 3.2]} rot={-Math.PI / 2} w={2.4} color="#ffd080" bg="#331d19" />

        {/* Сцена (западная часть павильона) */}
        <mesh position={[-3.6, 0.18, 0]} material={stageMat} receiveShadow castShadow>
          <boxGeometry args={[5.8, 0.36, 9.0]} />
        </mesh>
        <mesh position={[-0.68, 0.2, 0]} material={goldMat}>
          <boxGeometry args={[0.12, 0.38, 9.02]} />
        </mesh>

        {/* Верхняя балка с 6 студийными софитами (2 подвижных конуса света) */}
        <group position={[-2.6, 3.95, 0]}>
          <mesh material={darkMetal}><boxGeometry args={[0.16, 0.16, 8.6]} /></mesh>
          {[-3.4, -2.0, -0.7, 0.7, 2.0, 3.4].map((lz, i) => (
            <group key={i} position={[0, -0.22, lz]}>
              <mesh rotation-z={0.35} material={darkMetal}><cylinderGeometry args={[0.14, 0.2, 0.36, 10]} /></mesh>
              <mesh position={[0.1, -0.14, 0]}>
                <sphereGeometry args={[0.11, 8, 6]} />
                <meshStandardMaterial color="#fff3c8" emissive="#ffd878" emissiveIntensity={blackout ? 0.05 : live ? 3.2 : 1.4} />
              </mesh>
            </group>
          ))}
          {!blackout && (
            <>
              <mesh ref={spot1Ref} position={[0, -1.9, -1.6]}>
                <coneGeometry args={[1.45, 3.8, 14, 1, true]} />
                <meshBasicMaterial color="#ffe299" transparent opacity={live ? 0.14 : 0.06} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
              <mesh ref={spot2Ref} position={[0, -1.9, 1.6]}>
                <coneGeometry args={[1.45, 3.8, 14, 1, true]} />
                <meshBasicMaterial color="#9ad6ff" transparent opacity={live ? 0.12 : 0.05} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} />
              </mesh>
            </>
          )}
        </group>
        {/* Освещение сцены (приглушается в финале 2077) */}
        <pointLight position={[-2.4, 3.5, 0]} color={blackout ? '#ff8b3d' : '#ffe3a6'} intensity={blackout ? 4 : live ? 26 : 12} distance={16} decay={1.8} />

        {/* Кабины участников А и Б + «Яма уныния» с шариками под сценой */}
        {[-3.0, 3.0].map((cz, i) => (
          <group key={i} position={[-3.0, 0.36, cz]}>
            <mesh position={[0, 1.1, 0]} material={glassMat}><boxGeometry args={[1.35, 2.2, 1.35]} /></mesh>
            <mesh position={[0, 2.22, 0]} material={goldMat}><boxGeometry args={[1.45, 0.1, 1.45]} /></mesh>
            {/* стеклянную кабину держат четыре латунные стойки по углам: крышка на них, а не на стекле */}
            {[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => <mesh key={`${sx}${sz}`} position={[sx * 0.665, 1.1, sz * 0.665]} material={goldMat}><boxGeometry args={[0.06, 2.2, 0.06]} /></mesh>)}
            {/* Люк в Яму уныния */}
            <mesh position={[0, 0.03, 0]} material={darkMetal}><boxGeometry args={[1.05, 0.04, 1.05]} /></mesh>
          </group>
        ))}
        {/* «Яма уныния» по центру перед сценой */}
        <group position={[-1.9, 0.37, 0]}>
          <mesh material={std({ color: '#274036', roughness: 0.35, emissive: '#14261c', emissiveIntensity: 0.4 })}>
            <boxGeometry args={[1.5, 0.05, 1.8]} />
          </mesh>
          {pitBalls.map(([bx, bz, col], i) => (
            <mesh key={i} position={[bx, 0.08, bz]} material={std({ color: col, roughness: 0.4 })}>
              <sphereGeometry args={[0.1, 8, 6]} />
            </mesh>
          ))}
        </group>

        {/* Манекен-боксёр полосы «Горячая картошка» */}
        <group ref={boxerRef} position={[-1.9, 1.2, -1.7]}>
          <mesh material={wood}><cylinderGeometry args={[0.07, 0.07, 1.1, 8]} /></mesh>
          <mesh position={[0, 0.45, 0]} material={std({ color: '#a8362a', roughness: 0.7 })}><sphereGeometry args={[0.2, 10, 8]} /></mesh>
          <mesh position={[0.26, 0.22, 0]} material={std({ color: '#c43228', roughness: 0.6 })}><sphereGeometry args={[0.14, 8, 6]} /></mesh>
        </group>

        {/* РОБОТ-ВЕДУЩИЙ ЛЕВ УЛЫБИН («Конферансье-3») */}
        <group ref={hostGroupRef} position={[-2.0, 0.36, 0]}>
          {/* Пьедестал-ноги */}
          <mesh position={[-0.14, 0.45, 0]} material={darkMetal} castShadow><cylinderGeometry args={[0.08, 0.09, 0.9, 8]} /></mesh>
          <mesh position={[0.14, 0.45, 0]} material={darkMetal} castShadow><cylinderGeometry args={[0.08, 0.09, 0.9, 8]} /></mesh>
          {/* Пиджак в блёстках (бордово-золотой с металлическим переливом) */}
          <mesh position={[0, 1.22, 0]} material={std({ color: '#8f2238', metalness: 0.65, roughness: 0.28 })} castShadow>
            <boxGeometry args={[0.56, 0.74, 0.34]} />
          </mesh>
          {/* Красная бабочка и экран-улыбка на груди */}
          <mesh position={[0, 1.52, 0.19]} material={std({ color: '#e6322a', roughness: 0.4 })}><boxGeometry args={[0.2, 0.09, 0.04]} /></mesh>
          <mesh position={[0, 1.24, 0.18]}>
            <planeGeometry args={[0.38, 0.24]} />
            <meshBasicMaterial map={smileTex} />
          </mesh>
          {/* Голова: фаянсовая маска со сколотой левой половиной и светящейся оптикой */}
          <group position={[0, 1.78, 0]}>
            <mesh material={darkMetal} castShadow><boxGeometry args={[0.34, 0.34, 0.32]} /></mesh>
            {/* Уцелевшая правая часть фаянсовой маски */}
            <mesh position={[0.08, 0, 0.165]} material={std({ color: '#efe5cf', roughness: 0.32 })}>
              <boxGeometry args={[0.18, 0.32, 0.03]} />
            </mesh>
            {/* Оголённая оптика слева */}
            <mesh position={[-0.08, 0.04, 0.17]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              <meshStandardMaterial color="#ffbe44" emissive="#ff9624" emissiveIntensity={2.6} />
            </mesh>
          </group>
          {/* Правая рука с приваренным ретро-микрофоном */}
          <group ref={hostArmRef} position={[0.35, 1.46, 0]}>
            <mesh position={[0, -0.22, 0.1]} rotation-x={-0.6} material={goldMat}><cylinderGeometry args={[0.06, 0.06, 0.5, 8]} /></mesh>
            <mesh position={[0, -0.1, 0.36]} material={darkMetal}><cylinderGeometry args={[0.025, 0.025, 0.24, 8]} /></mesh>
            <mesh position={[0, 0.04, 0.36]} material={std({ color: '#c8c4b8', metalness: 0.85, roughness: 0.2 })}><sphereGeometry args={[0.08, 10, 8]} /></mesh>
          </group>
        </group>

        {/* ВРАЩАЮЩЕЕСЯ 12-СЕКТОРНОЕ КОЛЕСО МУТАТОРОВ */}
        <group position={[-4.6, 0.36, 0]}>
          <mesh position={[0, 0.98, -0.16]} material={darkMetal} castShadow><boxGeometry args={[0.24, 1.8, 0.24]} /></mesh>
          <mesh position={[0, 0.08, 0]} material={rust}><boxGeometry args={[0.9, 0.16, 0.8]} /></mesh>
          <mesh ref={wheelMeshRef} position={[0.12, 1.65, 0]} rotation-y={Math.PI / 2} castShadow>
            <cylinderGeometry args={[1.18, 1.18, 0.12, 24]} />
            <meshStandardMaterial map={wheelTex} roughness={0.45} metalness={0.2} />
          </mesh>
          {/* Стрелка-указатель сверху колеса */}
          <mesh position={[0.16, 2.92, 0]} rotation-z={Math.PI} material={goldMat}>
            <coneGeometry args={[0.12, 0.28, 4]} />
          </mesh>
        </group>

        {/* 3 ПРОНУМЕРОВАННЫЕ ДВЕРИ СУПЕР-ИГРЫ [1] [2] [3] */}
        {[-2.8, 0, 2.8].map((dz, idx) => (
          <group key={idx} position={[-6.2, 0.36, dz]}>
            {/* Рама и светящийся номер */}
            <mesh position={[0, 1.25, -0.78]} material={goldMat}><boxGeometry args={[0.16, 2.5, 0.14]} /></mesh>
            <mesh position={[0, 1.25, 0.78]} material={goldMat}><boxGeometry args={[0.16, 2.5, 0.14]} /></mesh>
            <mesh position={[0, 2.52, 0]} material={goldMat}><boxGeometry args={[0.22, 0.18, 1.72]} /></mesh>
            <mesh position={[0.14, 2.95, 0]} rotation-y={Math.PI / 2}>
              <planeGeometry args={[0.72, 0.72]} />
              <meshBasicMaterial map={doorTex[idx]} />
            </mesh>
            {/* Поворотное полотно двери */}
            <group
              ref={el => { doorRefs.current[idx] = el; }}
              position={[0.04, 0, -0.7]}
            >
              <mesh position={[0, 1.22, 0.7]} material={velvetMat} castShadow>
                <boxGeometry args={[0.1, 2.42, 1.4]} />
              </mesh>
            </group>
          </group>
        ))}

        {/* ЗАЛ С МАНЕКЕНАМИ (17 манекенов + 1 пустое кресло Гордея Зотова) */}
        {mannequins.map((m, idx) => (
          <group key={idx} position={[m.x - px, 0, m.z - pz]}>
            {/* Театральное кресло */}
            <mesh position={[0, 0.32, 0]} material={velvetMat}><boxGeometry args={[0.52, 0.12, 0.56]} /></mesh>
            <mesh position={[0.24, 0.65, 0]} material={velvetMat}><boxGeometry args={[0.1, 0.72, 0.56]} /></mesh>
            {!m.empty && (
              <group position={[0.02, 0.38, 0]}>
                <mesh position={[0, 0.34, 0]} material={std({ color: m.col, roughness: 0.85 })} castShadow>
                  <boxGeometry args={[0.32, 0.56, 0.38]} />
                </mesh>
                {/* Шляпная болванка вместо головы */}
                <mesh position={[0, 0.76, 0]} material={std({ color: '#d8ccb2', roughness: 0.75 })}>
                  <sphereGeometry args={[0.14, 8, 8]} />
                </mesh>
              </group>
            )}
          </group>
        ))}
      </group>

      {/* ── ГАРАЖ ПАВИЛЬОНА И «МЕТЕОР-77» (x=605.8, z=-29) ───────────────── */}
      <group position={[SHOW_PAVILION.garageSpot[0], 0, SHOW_PAVILION.garageSpot[1]]}>
        {!done2077 ? (
          /* Под пыльным брезентом до финала 2077 */
          <group>
            <mesh position={[0, 0.78, 0]} material={std({ color: '#6b6a56', roughness: 0.96 })} castShadow receiveShadow>
              <boxGeometry args={[4.8, 1.25, 2.15]} />
            </mesh>
            <Sign text="ПРИЗ СЕЗОНА 2077" sub="гараж заварен до супер-игры" pos={[0, 1.85, 1.15]} w={3.4} color="#e5d5a6" bg="#2a2822" />
          </group>
        ) : (
          /* Открытый довоенный кабриолет «Метеор-77» с хромированной ракетой на капоте! */
          <group>
            <mesh position={[0, 0.58, 0]} material={std({ color: '#2b8f9e', metalness: 0.55, roughness: 0.25 })} castShadow receiveShadow>
              <boxGeometry args={[4.6, 0.68, 1.92]} />
            </mesh>
            {/* Салон и лобовое стекло */}
            <mesh position={[-0.2, 0.96, 0]} material={std({ color: '#7a2a24', roughness: 0.75 })}><boxGeometry args={[1.6, 0.24, 1.56]} /></mesh>
            <mesh position={[0.75, 1.16, 0]} rotation-z={-0.38} material={glassMat}><boxGeometry args={[0.08, 0.56, 1.66]} /></mesh>
            {/* Хромированная «ракета» на капоте и задние плавники */}
            <mesh position={[2.0, 1.02, 0]} rotation-z={-Math.PI / 2} material={std({ color: '#e6edf2', metalness: 0.92, roughness: 0.14 })}>
              <coneGeometry args={[0.1, 0.52, 10]} />
            </mesh>
            {[-0.86, 0.86].map((fz, i) => (
              <mesh key={i} position={[-1.85, 1.02, fz]} material={std({ color: '#2b8f9e', metalness: 0.6, roughness: 0.24 })}>
                <boxGeometry args={[0.95, 0.36, 0.1]} />
              </mesh>
            ))}
            {/* Колёса с белыми ободками */}
            {[[-1.45, -0.96], [-1.45, 0.96], [1.45, -0.96], [1.45, 0.96]].map(([wx, wz], i) => (
              <mesh key={i} position={[wx, 0.34, wz]} rotation-x={Math.PI / 2} material={darkMetal}>
                <cylinderGeometry args={[0.34, 0.34, 0.24, 14]} />
              </mesh>
            ))}
            {/* Колокольчик Сторожей от Сестры Мирры (после L10) */}
            {hasBell && (
              <mesh position={[0.72, 1.24, 0]} material={goldMat}>
                <coneGeometry args={[0.07, 0.14, 10]} />
              </mesh>
            )}
            <pointLight position={[0, 2.5, 0]} color="#ffe29a" intensity={12} distance={10} decay={2} />
            <Sign text="МЕТЕОР-77" sub="билет №0947-23 · Г. Зотов" pos={[0, 2.0, 1.2]} w={3.0} color="#ffe794" bg="#18323a" />
          </group>
        )}
      </group>

      {/* ── ТЕЛЕВИЗОР И ДОСКА СЛАВЫ В БАРЕ «ПОСЛЕДНИЙ ЗВОНОК» (x=600, z=4) ── */}
      <group position={[SHOW_PAVILION.barTv[0], 1.38, SHOW_PAVILION.barTv[1]]} rotation-y={Math.PI}>
        <mesh material={wood} castShadow><boxGeometry args={[1.05, 0.82, 0.62]} /></mesh>
        <mesh position={[0, 0.02, 0.32]}>
          <planeGeometry args={[0.78, 0.58]} />
          <meshBasicMaterial map={tvTex} />
        </mesh>
        {/* Рогатая антенна */}
        <mesh position={[-0.14, 0.62, 0]} rotation-z={0.35} material={darkMetal}><cylinderGeometry args={[0.012, 0.012, 0.55, 6]} /></mesh>
        <mesh position={[0.14, 0.62, 0]} rotation-z={-0.35} material={darkMetal}><cylinderGeometry args={[0.012, 0.012, 0.55, 6]} /></mesh>
        {tvFixed && <pointLight position={[0, 0.05, 0.7]} color="#88f0a4" intensity={4} distance={6} decay={2} />}
      </group>

      <group position={[SHOW_PAVILION.barBoard[0], 1.85, SHOW_PAVILION.barBoard[1]]} rotation-y={Math.PI}>
        <mesh material={wood} castShadow><boxGeometry args={[2.1, 1.35, 0.08]} /></mesh>
        <mesh position={[0, 0, 0.05]}>
          <planeGeometry args={[1.95, 1.22]} />
          <meshBasicMaterial map={boardTex} />
        </mesh>
      </group>
    </group>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
// 2. РЕТРО-ТЕЛЕВИЗИОННЫЙ CRT-ИНТЕРФЕЙС «ТЕЛЕЭФИР 2077» (LuckyShowHud)
// ══════════════════════════════════════════════════════════════════════════════

const CAMERAS = ['ОБЩИЙ ПЛАН', 'СЦЕНА · УЛЫБИН', 'КАБИНЫ / КОЛЕСО', 'СВОЯ КАМЕРА'] as const;

export function LuckyShowHud() {
  const show = useShowState();
  const [camIdx, setCamIdx] = useState(0);
  const [betKind, setBetKind] = useState<ShowBetKind>('reach_final');
  const [betAmount, setBetAmount] = useState(50);
  const [betTarget, setBetTarget] = useState('');
  const [spinHold, setSpinHold] = useState(0);
  const spinStartRef = useRef<number | null>(null);

  // Горячие клавиши: Tab — смена студийной камеры, Escape — закрыть неактивную панель
  useEffect(() => {
    if (!show.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab') {
        e.preventDefault();
        setCamIdx(i => (i + 1) % CAMERAS.length);
        sfx('tick');
      } else if (e.code === 'Escape' && (show.phase === 'idle' || show.phase === 'prizes' || show.panel === 'tv' || show.panel === 'board' || show.panel === 'log')) {
        sendShowCmd({ do: 'close' });
        sfx('close');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show.open, show.phase, show.panel]);

  // Анимация полоски силы вращения колеса при удержании
  useEffect(() => {
    if (spinStartRef.current === null) return;
    const t = window.setInterval(() => {
      if (spinStartRef.current === null) return;
      setSpinHold(Math.min(3, (performance.now() - spinStartRef.current) / 1000));
    }, 40);
    return () => window.clearInterval(t);
  }, [spinHold]);

  if (!show.open) return null;

  const myId = net.id;
  const mePart = show.participants.find(u => u.id === myId);
  const isParticipant = !!mePart;
  const isBlackout = show.phase === 'final_2077';
  const hasRealTicket = (net.inv.items.lucky_ticket ?? 0) > 0;
  const hasFakeTicket = (net.inv.items.lucky_ticket_fake ?? 0) > 0;
  const hasKinescope = (net.inv.items.kinescope_tube ?? 0) > 0;
  const caps = net.inv.items.caps ?? 0;

  const startSpinCharge = () => {
    if (show.wheelSpinning || !mePart || mePart.spinsLeft <= 0) return;
    spinStartRef.current = performance.now();
    setSpinHold(0.05);
    sfx('tick');
  };

  const releaseSpinCharge = () => {
    if (spinStartRef.current === null) return;
    const held = Math.max(0.2, Math.min(3.0, (performance.now() - spinStartRef.current) / 1000));
    spinStartRef.current = null;
    setSpinHold(0);
    sendShowCmd({ do: 'r3_spin', holdSec: held });
    sfx('ui');
  };

  const crowdBadge =
    show.crowdFx === 'applause' ? 'АПЛОДИСМЕНТЫ ЗАЛА' :
    show.crowdFx === 'laugh' ? 'ФОНОГРАММА СМЕХА' :
    show.crowdFx === 'gasp' ? 'ЗАЛ ЗАМЕР' :
    show.crowdFx === 'silence' ? '… ТИШИНА В СТУДИИ …' : '';

  return (
    <div className={`lshow-wrap${isBlackout ? ' blackout' : ''}`}>
      <style>{SHOW_CSS}</style>
      <div className="lshow-crt">
        <div className="lshow-scanlines" />

        {/* Верхняя телевизионная плашка 7-го канала */}
        <div className="lshow-topbar">
          <div className="lshow-live">
            <span className={`lshow-dot${show.phase === 'idle' ? ' idle' : ''}`} />
            <b>{show.phase === 'idle' ? 'МЕДЬ-ТВ · 7 КАНАЛ' : 'В ЭФИРЕ · МЕДЬ-ТВ 7'}</b>
            <span className="lshow-season">СЕЗОН {show.seasonYear} · ВЫП. №{show.episode}</span>
          </div>
          <div className="lshow-scoreboard">
            <span>ТАБЛО: <b>{show.score}</b> БАЛЛОВ</span>
            {show.timeLeft > 0 && <span className="lshow-timer">{show.timeLeft} с</span>}
            <button
              className="lshow-cam"
              onClick={() => { setCamIdx(i => (i + 1) % CAMERAS.length); sfx('tick'); }}
            >
              [TAB] {CAMERAS[camIdx]}
            </button>
          </div>
        </div>

        {/* Индикаторы эффектов: заглушка чата, смена ролей, мутаторы, мокрый/сажа */}
        {(show.chatMuted || show.roleSwapped || show.mutators.length > 0 || mePart?.wet || mePart?.soot) && (
          <div className="lshow-badges">
            {show.chatMuted && <span className="lshow-pill warn">КАБИНЫ ИЗОЛИРОВАНЫ (ЧАТ ЗАГЛУШЁН)</span>}
            {show.roleSwapped && <span className="lshow-pill">СМЕНА РОЛЕЙ: ВЕДУЩИЙ ПУТАЕТ ИМЕНА</span>}
            {mePart?.wet && <span className="lshow-pill info">МОКРЫЙ (ИЗ ЯМЫ УНЫНИЯ)</span>}
            {mePart?.soot && <span className="lshow-pill warn">САЖА НА ЛИЦЕ (КОНФЕТТИ!)</span>}
            {show.mutators.map(m => (
              <span key={m.kind} className="lshow-pill mut">
                МУТАТОР: {m.kind === 'bighead' ? 'БОЛЬШИЕ ГОЛОВЫ' : m.kind === 'lowgrav' ? 'НИЗКАЯ ГРАВИТАЦИЯ' : 'РЭГДОЛЛ'} ({Math.ceil(m.timeLeft / 60)} м)
              </span>
            ))}
          </div>
        )}

        {/* Субтитры ведущего Льва Улыбина */}
        <div className="lshow-host">
          <div className="lshow-host-head">
            <b>ЛЕВ УЛЫБИН · «КОНФЕРАНСЬЕ-3»</b>
            {crowdBadge && <span className="lshow-fx">{crowdBadge}</span>}
          </div>
          <p className="lshow-host-line">«{show.hostLine}»</p>
        </div>

        {/* ── ОСНОВНОЙ КОНТЕНТ ПО ФАЗЕ / ПАНЕЛИ ───────────────────────────── */}
        <div className="lshow-body">
          {/* ПАНЕЛЬ ЖУРНАЛА АППАРАТНОЙ */}
          {show.panel === 'log' && show.phase === 'idle' && (
            <div className="lshow-card">
              <h3>АППАРАТНАЯ «МЕДЬ-ТВ» · ЖУРНАЛ КОНФЕРАНСЬЕ-3</h3>
              <p className="lshow-mono">{SHOW_HOST.logText}</p>
              <p className="lshow-note">Зацепка добавлена в браслет «Пульс-3» (ДАННЫЕ → ЗАПИСИ).</p>
            </div>
          )}

          {/* ПАНЕЛЬ ДОСКИ СЛАВЫ И ПОЗОРА В БАРЕ */}
          {show.panel === 'board' && show.phase === 'idle' && (
            <div className="lshow-card">
              <h3>ДОСКА СЛАВЫ И ПОЗОРА · БАР «ПОСЛЕДНИЙ ЗВОНОК»</h3>
              {show.shamePhoto && (
                <div className="lshow-shame">
                  <b>ФОТО ПОЗОРА (МЕНЬШЕ 200 БАЛЛОВ):</b> {show.shamePhoto.names.join(' и ')} — мокрыми из Ямы уныния ({show.shamePhoto.score} б., вып. №{show.shamePhoto.episode}).
                </div>
              )}
              {show.hallOfFame.length ? (
                <div className="lshow-list">
                  {show.hallOfFame.map((h, i) => (
                    <div key={i} className="lshow-row">
                      <span>#{i + 1} · {h.names.join(', ')} (Сезон {h.season}, День {h.day})</span>
                      <b>{h.score} б. · {h.grandPrize}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="lshow-sub">На доске пока только выцветшие фото 2060–2077 годов. Станьте первыми звёздами нового эфира!</p>
              )}
            </div>
          )}

          {/* ПАНЕЛЬ ТЕЛЕВИЗОРА В БАРЕ */}
          {show.panel === 'tv' && show.phase === 'idle' && (
            <div className="lshow-card">
              <h3>ТЕЛЕВИЗОР В БАРЕ «ПОСЛЕДНИЙ ЗВОНОК»</h3>
              {!show.tvFixed ? (
                <>
                  <p className="lshow-sub">Экран шипит белым шумом. Мастер Ёлка починит его, если принести лампу-кинескоп «Радуга-7» из подвалов «Солнца-2».</p>
                  <button
                    className="lshow-btn primary"
                    disabled={!hasKinescope}
                    onClick={() => { sendShowCmd({ do: 'fix_tv' }); sfx('granted'); }}
                  >
                    {hasKinescope ? 'Установить лампу-кинескоп' : '[НУЖНА ЛАМПА-КИНЕСКОП ИЗ «СОЛНЦА-2»]'}
                  </button>
                </>
              ) : (
                <p className="lshow-ok">Телевизор работает! Во время любого эфира «Счастливого билета» трансляция автоматически идёт на этом экране.</p>
              )}
            </div>
          )}

          {/* IDLE / LOBBY: КАССА ПЫЛЯ, «Я УЧАСТНИК» И СТАВКИ ВАРВАРЫ */}
          {(show.phase === 'idle' || show.phase === 'lobby') &&
            show.panel !== 'log' && show.panel !== 'board' && show.panel !== 'tv' && (
              <div className="lshow-grid">
                {/* Левая колонка — Касса и запись */}
                <div className="lshow-card">
                  <h3>КАССА БИЛЕТОВ · АРИСТАРХ ПЫЛЬ</h3>
                  <p className="lshow-sub">
                    {show.scheduleLabel} · Часы долины: <b>{clockLabel(net.worldTimeNow())}</b> (День {net.clock.day})
                  </p>
                  {show.banned ? (
                    <div className="lshow-alert bad">БАНДА ДИСКВАЛИФИЦИРОВАНА ПОЖИЗНЕННО! Эфиры закрыты, репутация Изделия −30.</div>
                  ) : show.quietHour ? (
                    <div className="lshow-alert">В полдень тихий час (профилактика по договору с Сестрой Миррой).</div>
                  ) : (
                    <>
                      <div className="lshow-row">
                        <span>Ваши крышки: <b>{caps}</b></span>
                        <span>Билеты: <b>{net.inv.items.lucky_ticket ?? 0}</b> наст.{hasFakeTicket ? ` + ${net.inv.items.lucky_ticket_fake} сомнит.` : ''}</span>
                      </div>
                      {show.fameActive && <div className="lshow-ok">Знаменитость Изделия! Билеты у Пыля дешевле на {show.pylDiscountPct}%.</div>}

                      {show.pylOffer ? (
                        <div className="lshow-offer">
                          {show.pylOffer.spottedFake ? (
                            <>
                              <p className="lshow-warn">[НАУКА 30] Штрихкод нарисован тушью! Это подделка Пыля!</p>
                              <button className="lshow-btn primary" onClick={() => { sendShowCmd({ do: 'buy_ticket', demandReal: true }); sfx('granted'); }}>
                                ПОТРЕБОВАТЬ НАСТОЯЩИЙ ЗА {show.pylOffer.price} КР.
                              </button>
                            </>
                          ) : (
                            <>
                              <p className="lshow-sub">Пыль протягивает потёртый билет 2077 года за {show.pylOffer.price} крышек.</p>
                              <button className="lshow-btn" onClick={() => { sendShowCmd({ do: 'buy_ticket' }); sfx('ui'); }}>
                                КУПИТЬ БИЛЕТ ({show.pylOffer.price} КР.)
                              </button>
                            </>
                          )}
                        </div>
                      ) : (
                        <button className="lshow-btn" onClick={() => { sendShowCmd({ do: 'inspect_pyl' }); sfx('ui'); }}>
                          ОСМОТРЕТЬ БИЛЕТ У ПЫЛЯ (60 КР.)
                        </button>
                      )}

                      <div className="lshow-actions">
                        <button
                          className="lshow-btn primary"
                          disabled={isParticipant || (!hasRealTicket && !hasFakeTicket)}
                          onClick={() => { sendShowCmd({ do: 'join' }); sfx('granted'); }}
                        >
                          {isParticipant ? '✓ ВЫ НА СЦЕНЕ' : '[Я УЧАСТНИК! (ПОКАЗАТЬ БИЛЕТ)]'}
                        </button>
                        {show.phase === 'lobby' && isParticipant && (
                          <button className="lshow-btn gold" onClick={() => { sendShowCmd({ do: 'start_now' }); sfx('quest'); }}>
                            НАЧАТЬ ЭФИР СЕЙЧАС!
                          </button>
                        )}
                      </div>

                      {show.participants.length > 0 && (
                        <div className="lshow-list">
                          <b>УЧАСТНИКИ ВЫПУСКА ({show.participants.length}):</b>
                          {show.participants.map(u => (
                            <div key={u.id} className="lshow-row">
                              <span>{u.name}</span>
                              <b>ПАРА {u.pair + 1}</b>
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* Правая колонка — Окно ставок Варвары */}
                <div className="lshow-card">
                  <h3>ОКНО СТАВОК · ВАРВАРА КНУТ</h3>
                  <p className="lshow-sub">Ставьте на исход выпуска (до {SHOW_MAX_BET} крышек). Коэффициент зависит от прошлых выступлений!</p>
                  <div className="lshow-bet-kinds">
                    {(['reach_final', 'first_pit', 'pick_turrets'] as ShowBetKind[]).map(k => (
                      <button
                        key={k}
                        className={`lshow-btn${betKind === k ? ' active' : ''}`}
                        onClick={() => { setBetKind(k); sfx('tick'); }}
                      >
                        {SHOW_BET_META[k].title} · <b>×{show.betOdds[k]}</b>
                      </button>
                    ))}
                  </div>
                  {betKind === 'first_pit' && show.participants.length > 0 && (
                    <div className="lshow-row">
                      <span>Кто упадёт первым:</span>
                      <select className="lshow-select" value={betTarget || show.participants[0].id} onChange={e => setBetTarget(e.target.value)}>
                        {show.participants.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="lshow-row">
                    <span>Сумма: <b>{betAmount} кр.</b> (выигрыш: ~{Math.round(betAmount * show.betOdds[betKind])})</span>
                    <input type="range" min={10} max={SHOW_MAX_BET} step={10} value={betAmount} onChange={e => setBetAmount(Number(e.target.value))} />
                  </div>
                  <button
                    className="lshow-btn gold"
                    disabled={show.banned || caps < betAmount}
                    onClick={() => { sendShowCmd({ do: 'bet', kind: betKind, amount: betAmount, targetId: betTarget || undefined }); sfx('ui'); }}
                  >
                    [СДЕЛАТЬ СТАВКУ ({betAmount} КР.)]
                  </button>
                  {show.bets.length > 0 && (
                    <div className="lshow-list">
                      <b>МЕЛОМ НА ДОСКЕ ВАРВАРЫ:</b>
                      {show.bets.map((b, i) => (
                        <div key={i} className="lshow-row">
                          <span>{b.playerName}: {SHOW_BET_META[b.kind].title}</span>
                          <b>{b.amount} × {b.odds}</b>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

          {/* РАУНД 1: «ЗНАЕШЬ ЛИ ТЫ НАПАРНИКА?» */}
          {show.phase === 'r1' && show.r1 && (
            <div className="lshow-card">
              <div className="lshow-rhead">
                <h3>РАУНД 1 · «ЗНАЕШЬ ЛИ ТЫ НАПАРНИКА?»</h3>
                <span>ВОПРОС {show.r1.index + 1} / {show.r1.total}</span>
              </div>
              <p className="lshow-question">{show.r1.prompt}</p>
              <div className="lshow-row">
                <span>Отвечает: <b>{show.r1.askerName}</b> {show.r1.askerDone ? '✓' : '…'}</span>
                <span>О себе: <b>{show.r1.targetName}</b> {show.r1.targetDone ? '✓' : '…'}</span>
              </div>

              {mePart && mePart.pitSec > 0 ? (
                <div className="lshow-alert bad">ВЫ В ЯМЕ УНЫНИЯ! Подъём по лестнице: {mePart.pitSec} с…</div>
              ) : (
                <div className="lshow-opts">
                  {show.r1.options.map((opt, idx) => {
                    const rev = show.r1!.revealed;
                    const chosen = show.r1!.myChoice === idx;
                    const isCorrect = rev && rev.correctIndex === idx;
                    const canAnswer = !rev && show.r1!.myChoice === null && (myId === show.r1!.askerId || myId === show.r1!.targetId);
                    return (
                      <button
                        key={idx}
                        disabled={!canAnswer}
                        className={`lshow-opt${chosen ? ' chosen' : ''}${isCorrect ? ' correct' : ''}`}
                        onClick={() => { sendShowCmd({ do: 'r1_answer', choice: idx }); sfx('ui'); }}
                      >
                        <b>{idx + 1}.</b> {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {show.r1.revealed && (
                <div className={`lshow-alert ${show.r1.revealed.matched ? 'ok' : 'bad'}`}>
                  {show.r1.revealed.matched
                    ? `✓ СОВПАДЕНИЕ! +100 баллов! Статистика: ${show.r1.revealed.statSummary}`
                    : `МИМО! Люк кабины открыт — падение в Яму уныния! Правда: ${show.r1.revealed.statSummary}`}
                </div>
              )}
            </div>
          )}

          {/* РАУНД 2: «ГОРЯЧАЯ КАРТОШКА» */}
          {show.phase === 'r2' && show.r2 && (
            <div className="lshow-card">
              <div className="lshow-rhead">
                <h3>РАУНД 2 · «ГОРЯЧАЯ КАРТОШКА»</h3>
                <span>ДОСТАВЛЕНО В КАСТРЮЛЮ: <b>{show.r2.delivered}</b> (+150 ЗА КАЖДУЮ)</span>
              </div>
              <div className="lshow-row">
                <span>В руках у: <b>{show.r2.holderName}</b></span>
                <span>Участок: <b>{show.r2.obstacle === 'conveyor' ? 'Лента транспортёра' : show.r2.obstacle === 'boxers' ? 'Манекены-боксёры' : 'Складные ступени'}</b></span>
              </div>

              <div className="lshow-meter">
                <label>ПУТЬ ДО КАСТРЮЛИ: {Math.round(show.r2.progress)}%</label>
                <div className="lshow-bar"><b className="prog" style={{ width: `${Math.min(100, show.r2.progress)}%` }} /></div>
              </div>
              <div className="lshow-grid-2">
                <div className="lshow-meter">
                  <label>ТАЙМЕР ГРАНАТЫ: {show.r2.fuse.toFixed(1)} с (ПАС СБРАСЫВАЕТ!)</label>
                  <div className="lshow-bar"><b className="fuse" style={{ width: `${Math.max(0, (show.r2.fuse / 10) * 100)}%` }} /></div>
                </div>
                <div className="lshow-meter">
                  <label>ЖЖЁТ РУКУ: {show.r2.holdT.toFixed(1)} / 4.0 с</label>
                  <div className="lshow-bar"><b className="burn" style={{ width: `${Math.min(100, (show.r2.holdT / 4) * 100)}%` }} /></div>
                </div>
              </div>
              {show.r2.event && <p className="lshow-note">{show.r2.event}</p>}

              <div className="lshow-actions">
                <button
                  className="lshow-btn primary"
                  disabled={!isParticipant}
                  onClick={() => { sendShowCmd({ do: 'r2_move' }); sfx('tick'); }}
                >
                  [БЕЖАТЬ ПО ПОЛОСЕ]
                </button>
                <button
                  className="lshow-btn gold"
                  disabled={!isParticipant}
                  onClick={() => { sendShowCmd({ do: 'r2_pass' }); sfx('whoosh'); }}
                >
                  [БРОСИТЬ НАПАРНИКУ (СБРОС 10 с)]
                </button>
                <button
                  className="lshow-btn ok"
                  disabled={!isParticipant || show.r2.progress < 100}
                  onClick={() => { sendShowCmd({ do: 'r2_deliver' }); sfx('granted'); }}
                >
                  [КИНУТЬ В КАСТРЮЛЮ (+150)]
                </button>
              </div>
            </div>
          )}

          {/* РАУНД 3: «КОЛЕСО МУТАТОРОВ» */}
          {show.phase === 'r3' && (
            <div className="lshow-grid">
              <div className="lshow-card lshow-wheel-box">
                <h3>КОЛЕСО МУТАТОРОВ · 12 СЕКТОРОВ</h3>
                <div className="lshow-wheel-wrap">
                  <div className="lshow-pointer">▼</div>
                  <svg
                    viewBox="-110 -110 220 220"
                    className="lshow-wheel-svg"
                    style={{ transform: `rotate(${-show.wheelAngle}deg)` }}
                  >
                    {WHEEL_SECTORS.map((sec, i) => {
                      const a0 = (i * 30 - 90) * (Math.PI / 180);
                      const a1 = ((i + 1) * 30 - 90) * (Math.PI / 180);
                      const x0 = Math.cos(a0) * 102, y0 = Math.sin(a0) * 102;
                      const x1 = Math.cos(a1) * 102, y1 = Math.sin(a1) * 102;
                      const mid = i * 30 + 15;
                      return (
                        <g key={sec.id}>
                          <path d={`M0,0 L${x0},${y0} A102,102 0 0,1 ${x1},${y1} Z`} fill={sec.color} stroke="#f0d998" strokeWidth="1.6" />
                          <text
                            transform={`rotate(${mid - 90}) translate(64, 4)`}
                            fill="#fff6da"
                            fontSize="8.5"
                            fontWeight="700"
                            textAnchor="middle"
                          >
                            {sec.short}
                          </text>
                        </g>
                      );
                    })}
                    <circle r="19" fill="#231f1b" stroke="#f5c953" strokeWidth="3" />
                    <text y="4" fill="#f5c953" fontSize="9" fontWeight="700" textAnchor="middle">7-ТВ</text>
                  </svg>
                </div>
              </div>
              <div className="lshow-card">
                <h3>ВАШ БРОСОК</h3>
                <p className="lshow-sub">Зажмите кнопку (сила вращения зависит от удержания) и отпустите!</p>
                <div className="lshow-meter">
                  <label>СИЛА БРОСКА: {Math.round((spinHold / 3) * 100)}%</label>
                  <div className="lshow-bar"><b className="prog" style={{ width: `${Math.min(100, (spinHold / 3) * 100)}%` }} /></div>
                </div>
                <button
                  className="lshow-btn gold"
                  disabled={show.wheelSpinning || !mePart || mePart.spinsLeft <= 0}
                  onMouseDown={startSpinCharge}
                  onMouseUp={releaseSpinCharge}
                  onMouseLeave={releaseSpinCharge}
                  onTouchStart={startSpinCharge}
                  onTouchEnd={releaseSpinCharge}
                >
                  {show.wheelSpinning
                    ? 'КРУТИТСЯ…'
                    : mePart && mePart.spinsLeft > 0
                      ? `[ЗАЖАТЬ И ОТПУСТИТЬ · ОСТАЛОСЬ ${mePart.spinsLeft}]`
                      : 'Вы уже крутили'}
                </button>
                {show.wheelLastSector && (
                  <div className="lshow-alert ok">
                    <b>{show.wheelLastSector.by} → «{show.wheelLastSector.label}»</b>: {show.wheelLastSector.desc}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* РАУНД 4: СУПЕР-ИГРА «ТРИ ДВЕРИ» (МОНТИ ХОЛЛ) И ТУРЕЛИ */}
          {(show.phase === 'final_pick' || show.phase === 'final_switch' || show.phase === 'final_turrets') && (
            <div className="lshow-card">
              <h3>СУПЕР-ИГРА · «ТРИ ДВЕРИ»</h3>
              <div className="lshow-doors">
                {[0, 1, 2].map(d => {
                  const pickers = show.participants.filter(u => show.doorPicks[u.id] === d).map(u => u.name);
                  const isRevealed = show.revealedDoor === d;
                  const isAgreed = show.agreedDoor === d;
                  return (
                    <button
                      key={d}
                      disabled={show.phase !== 'final_pick' || !isParticipant}
                      className={`lshow-door${isAgreed ? ' agreed' : ''}${isRevealed ? ' revealed' : ''}`}
                      onClick={() => { sendShowCmd({ do: 'r4_pick', door: d }); sfx('doorOpen'); }}
                    >
                      <span className="lshow-door-num">{d + 1}</span>
                      <span className="lshow-door-st">
                        {isRevealed
                          ? (show.revealedContent === 'turrets' ? 'ТУРЕЛИ (ОТКРЫТА)' : 'ФАЯНСОВЫЙ КОТ (ОТКРЫТА)')
                          : isAgreed
                            ? 'ВАШ ВЫБОР'
                            : 'ЗАКРЫТА'}
                      </span>
                      {pickers.length > 0 && <small>{pickers.join(', ')}</small>}
                    </button>
                  );
                })}
              </div>

              {show.phase === 'final_switch' && show.agreedDoor !== null && show.revealedDoor !== null && (
                <>
                  <div className="lshow-shouts">
                    {show.crowdShouts.map((s, i) => (
                      <span key={i} className="lshow-pill">{s.who}: «{s.text}»</span>
                    ))}
                  </div>
                  <div className="lshow-actions">
                    <button className="lshow-btn" onClick={() => { sendShowCmd({ do: 'r4_decide', switchDoor: false }); sfx('ui'); }}>
                      ОСТАВИТЬ ДВЕРЬ №{show.agreedDoor + 1}
                    </button>
                    <button className="lshow-btn gold" onClick={() => { sendShowCmd({ do: 'r4_decide', switchDoor: true }); sfx('granted'); }}>
                      ПОМЕНЯТЬ НА ДВЕРЬ №{[0, 1, 2].find(i => i !== show.agreedDoor && i !== show.revealedDoor)! + 1}
                    </button>
                    {!isParticipant && (
                      <>
                        <button className="lshow-btn" onClick={() => sendShowCmd({ do: 'r4_shout', shout: 'Меняй!' })}>КРИКНУТЬ «МЕНЯЙ!»</button>
                        <button className="lshow-btn" onClick={() => sendShowCmd({ do: 'r4_shout', shout: 'Не меняй!' })}>КРИКНУТЬ «НЕ МЕНЯЙ!»</button>
                      </>
                    )}
                  </div>
                </>
              )}

              {show.phase === 'final_turrets' && (
                <div className="lshow-alert bad">
                  «ПУТЁВКА В ВЕЧНОСТЬ»! На сцене активированы 2 студийные турели под конфетти! Выживите {show.timeLeft} с или уничтожьте их, чтобы получить приз за храбрость!
                </div>
              )}
            </div>
          )}

          {/* ФИНАЛ 2077: КОНВЕРТ ГОРДЕЯ ЗОТОВА */}
          {show.phase === 'final_2077' && (
            <div className="lshow-card lshow-envelope">
              <div className="lshow-env-seal">23 ОКТЯБРЯ 2077 · 09:46</div>
              <h3>ПОЖЕЛТЕВШИЙ КОНВЕРТ СЕЗОНА 2077</h3>
              <div className="lshow-ticket-num">БИЛЕТ № 0947-23 · ГОРДЕЙ ИЛЬИЧ ЗОТОВ</div>
              <p className="lshow-sub">
                {show.finale2077Step === 0
                  ? 'Свет в студии гаснет. Фонограмма смеха обрывается на полуслове. Ведущий медленно вскрывает конверт…'
                  : show.finale2077Step === 1
                    ? 'Камеры поворачиваются к пустому креслу в первом ряду. Никто не поднимается на сцену. Десять секунд тишины…'
                    : 'Ворота гаража под павильоном открываются — довоенный кабриолет «Метеор-77» передаётся финалистам выпуска!'}
              </p>
            </div>
          )}

          {/* ИТОГИ И ПРИЗЫ */}
          {show.phase === 'prizes' && show.prizes && (
            <div className="lshow-card">
              <h3>ИТОГИ ВЫПУСКА · НАГРАДЫ</h3>
              <p className="lshow-ok">{show.prizes.summary}</p>
              <div className="lshow-list">
                <b>ПОЛУЧЕНО:</b>
                {show.prizes.items.map((it, i) => <div key={i} className="lshow-row"><span>{it}</span></div>)}
              </div>
              {show.prizes.betResults.length > 0 && (
                <div className="lshow-list">
                  <b>РАСЧЁТ СТАВОК ВАРВАРЫ:</b>
                  {show.prizes.betResults.map((b, i) => (
                    <div key={i} className="lshow-row">
                      <span>{b.playerName} · {SHOW_BET_META[b.kind].title}</span>
                      <b>{b.won ? `+${b.payout} кр.` : `−${b.amount} кр.`}</b>
                    </div>
                  ))}
                </div>
              )}
              <button className="lshow-btn primary" onClick={() => { sendShowCmd({ do: 'finish_prizes' }); sfx('close'); }}>
                ЗАВЕРШИТЬ ЭФИР
              </button>
            </div>
          )}
        </div>

        {/* Нижняя строка */}
        <div className="lshow-foot">
          <span>Репутация Изделия (шоу): {show.izdelieRep >= 0 ? `+${show.izdelieRep}` : show.izdelieRep}</span>
          {(show.phase === 'idle' || show.panel === 'tv' || show.panel === 'board' || show.panel === 'log') && (
            <button className="lshow-btn" onClick={() => { sendShowCmd({ do: 'close' }); sfx('close'); }}>
              ЗАКРЫТЬ · ESC
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const SHOW_CSS = `
.lshow-wrap{position:fixed;inset:0;z-index:48;display:flex;align-items:center;justify-content:center;background:rgba(8,10,9,.72);padding:16px;font-family:'Iosevka',monospace;color:#f3e7c8}
.lshow-wrap.blackout{background:rgba(4,3,2,.92)}
.lshow-crt{position:relative;width:min(920px,96vw);max-height:90vh;overflow:auto;background:radial-gradient(circle at 50% 25%,#1b2d23 0%,#0f1914 70%,#080d0a 100%);border:3px solid #d4a648;border-radius:14px;box-shadow:0 0 42px rgba(212,166,72,.28),inset 0 0 54px rgba(0,0,0,.78);padding:14px 16px}
.lshow-wrap.blackout .lshow-crt{background:radial-gradient(circle at 50% 30%,#24190d 0%,#0b0805 78%);border-color:#9e7838}
.lshow-scanlines{pointer-events:none;position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.18) 0,rgba(0,0,0,.18) 1px,transparent 1px,transparent 3px);border-radius:12px}
.lshow-topbar{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid rgba(212,166,72,.4);padding-bottom:10px;margin-bottom:10px}
.lshow-live{display:flex;align-items:center;gap:8px;font-size:13px}
.lshow-dot{width:10px;height:10px;border-radius:50%;background:#ff3528;box-shadow:0 0 10px #ff3528;animation:lshowPulse 1.1s infinite}
.lshow-dot.idle{background:#d4a648;box-shadow:none;animation:none}
@keyframes lshowPulse{0%,100%{opacity:1}50%{opacity:.25}}
.lshow-season{background:rgba(212,166,72,.16);border:1px solid rgba(212,166,72,.45);padding:2px 7px;border-radius:4px;font-size:11px;color:#ffe08b}
.lshow-scoreboard{display:flex;align-items:center;gap:10px;font-size:13px}
.lshow-scoreboard b{color:#ffe082;font-size:16px}
.lshow-timer{color:#8ff0a4;font-weight:700}
.lshow-cam{background:rgba(255,255,255,.07);border:1px solid rgba(212,166,72,.4);color:#e8d8b0;padding:3px 8px;border-radius:4px;cursor:pointer;font:inherit;font-size:11px}
.lshow-badges{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.lshow-pill{background:rgba(212,166,72,.18);border:1px solid rgba(212,166,72,.4);padding:2px 8px;border-radius:99px;font-size:11px}
.lshow-pill.warn{background:rgba(196,64,46,.26);border-color:#e06a56;color:#ffd0c8}
.lshow-pill.info{background:rgba(58,136,184,.26);border-color:#68b8e8;color:#c8ecff}
.lshow-pill.mut{background:rgba(128,76,176,.28);border-color:#b884eb;color:#ead4ff}
.lshow-host{background:rgba(0,0,0,.38);border-left:4px solid #f0c052;padding:8px 12px;border-radius:6px;margin-bottom:12px}
.lshow-host-head{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#f0c052;margin-bottom:4px}
.lshow-fx{background:rgba(240,192,82,.18);padding:2px 7px;border-radius:4px}
.lshow-host-line{margin:0;font-size:14px;line-height:1.4;color:#fff5dc}
.lshow-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}
.lshow-grid-2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.lshow-card{background:rgba(12,19,15,.72);border:1px solid rgba(212,166,72,.32);border-radius:8px;padding:12px}
.lshow-card h3{margin:0 0 8px;font-family:'Oswald',sans-serif;letter-spacing:.5px;color:#ffe082;font-size:17px}
.lshow-rhead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.lshow-sub{margin:0 0 10px;font-size:12px;color:#c7bba0;line-height:1.45}
.lshow-mono{font-size:13px;line-height:1.5;color:#9cf2b2;background:rgba(0,0,0,.4);padding:10px;border-radius:6px}
.lshow-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;padding:4px 0}
.lshow-list{margin-top:10px;padding-top:8px;border-top:1px dashed rgba(212,166,72,.3);font-size:12px}
.lshow-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.lshow-btn{background:rgba(245,220,150,.1);border:1px solid rgba(212,166,72,.55);color:#f5e6c0;padding:7px 11px;border-radius:6px;cursor:pointer;font:inherit;font-size:12px;transition:background .15s}
.lshow-btn:hover:not(:disabled){background:rgba(245,220,150,.24)}
.lshow-btn:disabled{opacity:.42;cursor:not-allowed}
.lshow-btn.primary{background:rgba(56,142,88,.34);border-color:#7be09b;color:#eafff0}
.lshow-btn.gold{background:rgba(212,158,42,.32);border-color:#ffd766;color:#fff6d6}
.lshow-btn.ok{background:rgba(46,138,118,.36);border-color:#74f0cf}
.lshow-btn.active{background:rgba(212,166,72,.32);border-color:#ffe082}
.lshow-bet-kinds{display:flex;flex-direction:column;gap:6px;margin-bottom:8px}
.lshow-select{background:#121b16;color:#f3e7c8;border:1px solid #d4a648;border-radius:4px;padding:3px 6px;font:inherit}
.lshow-question{font-size:16px;font-weight:700;color:#fff5d6;margin:6px 0 10px}
.lshow-opts{display:flex;flex-direction:column;gap:8px;margin-top:10px}
.lshow-opt{text-align:left;background:rgba(255,255,255,.06);border:1px solid rgba(212,166,72,.45);color:#f4e9cc;padding:10px 12px;border-radius:6px;cursor:pointer;font:inherit;font-size:13px}
.lshow-opt:hover:not(:disabled){background:rgba(212,166,72,.22)}
.lshow-opt.chosen{border-color:#78d2ff;background:rgba(58,136,184,.28)}
.lshow-opt.correct{border-color:#6cf096;background:rgba(46,142,80,.35)}
.lshow-alert{margin-top:10px;padding:9px 11px;border-radius:6px;font-size:12px;background:rgba(212,166,72,.16);border:1px solid rgba(212,166,72,.45)}
.lshow-alert.ok,.lshow-ok{color:#9cf5b4;background:rgba(44,128,74,.22);border:1px solid #68d88a;padding:8px 10px;border-radius:6px;font-size:12px;margin:6px 0}
.lshow-alert.bad,.lshow-shame{color:#ffd0c8;background:rgba(168,44,34,.28);border:1px solid #e66858;padding:8px 10px;border-radius:6px;font-size:12px;margin:6px 0}
.lshow-warn{color:#ffd678;font-size:12px;margin:4px 0 8px}
.lshow-note{font-size:12px;color:#d6caaa;margin:8px 0 0}
.lshow-offer{background:rgba(0,0,0,.35);padding:8px;border-radius:6px;margin:8px 0}
.lshow-meter{margin:8px 0;font-size:11px}
.lshow-bar{height:12px;background:rgba(0,0,0,.5);border:1px solid rgba(212,166,72,.4);border-radius:6px;overflow:hidden;margin-top:4px}
.lshow-bar b{display:block;height:100%;transition:width .12s}
.lshow-bar b.prog{background:linear-gradient(90deg,#3d9e64,#f2c84b)}
.lshow-bar b.fuse{background:linear-gradient(90deg,#e04838,#f2b838)}
.lshow-bar b.burn{background:linear-gradient(90deg,#e69428,#ff3222)}
.lshow-wheel-box{display:flex;flex-direction:column;align-items:center}
.lshow-wheel-wrap{position:relative;width:236px;height:236px;margin:6px auto}
.lshow-pointer{position:absolute;top:-8px;left:50%;transform:translateX(-50%);color:#ffe078;font-size:22px;z-index:2;text-shadow:0 2px 6px #000}
.lshow-wheel-svg{width:236px;height:236px;transition:transform 2.4s cubic-bezier(.16,.84,.24,1)}
.lshow-doors{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:10px 0}
.lshow-door{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;min-height:132px;background:linear-gradient(180deg,#5c1e24,#331014);border:2px solid #d4a648;border-radius:8px;color:#ffe69e;cursor:pointer;padding:10px;font:inherit}
.lshow-door:hover:not(:disabled){background:linear-gradient(180deg,#7a262e,#44151a)}
.lshow-door.agreed{border-color:#72f09a;box-shadow:0 0 18px rgba(114,240,154,.35)}
.lshow-door.revealed{background:#1c211d;border-color:#888;color:#b8b8a8}
.lshow-door-num{font-family:'Oswald',sans-serif;font-size:38px;line-height:1}
.lshow-door-st{font-size:11px;text-align:center}
.lshow-shouts{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.lshow-envelope{text-align:center;padding:24px 18px;border-color:#e0b254;background:rgba(28,20,10,.88)}
.lshow-env-seal{display:inline-block;background:#8c2a22;color:#f9e8bc;padding:3px 10px;border-radius:99px;font-size:11px;margin-bottom:8px}
.lshow-ticket-num{font-family:'Oswald',sans-serif;font-size:26px;color:#ffe494;letter-spacing:1.2px;margin:10px 0}
.lshow-foot{display:flex;justify-content:space-between;align-items:center;margin-top:12px;padding-top:8px;border-top:1px solid rgba(212,166,72,.35);font-size:11px;color:#b8ac90}
`;
