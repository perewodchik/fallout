// Визуал и интерфейс 4 убежищ «Купол-Строя» (156, 174, 189, 163; Убежище 67 не затрагивается):
// 1) VaultsSurface3D() — многодетальные процедурные 3D-модели входов на поверхности (оголовок 156 с радиоантенной,
//    скала Тишь 174 с механическим табло-счётчиком и двумя кабинами шлюза, метро-павильон 189 с неоном и Автоматом Судьбы,
//    полуразрушенный купол лагеря «Утро» 163 со стеклянными капсулами сна внутри).
// 2) VaultsHud() — универсальные CRT-окна для терминалов с паролями, сейфов «код или Взлом», панелей шлюза 174,
//    Автомата Судьбы и тараканьих бегов 189, капсулы сна 163 с тёплым фильтром «слайд-плёнки» и переключателем реальность/сон.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { levelAt } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { sfx } from './sfx';
import { Camp163 } from './Camp163';
import { Sign } from './Surface';
import {
  VAULT_THEMES,
  type MsgVaults,
  type SuitId,
  type VaultClientCmd,
  type VaultId,
} from '../../../packages/shared/src/vaults/framework.ts';
import {
  VAULT_156,
  VAULT_163,
  VAULT_174,
  VAULT_189,
  VAULT_CONTAINERS,
  VAULT_ENTRANCES,
  VAULT_QUESTS,
  VAULT_SAFES,
  VAULT_TERMINALS,
  vaultSafeById,
  vaultTerminalById,
} from '../../../packages/shared/src/vaults/vaultsData.ts';

// ——— Локальный мост подписки на сообщения 'vaults' без правки net.ts ———
type VaultListener = (v: MsgVaults) => void;
let cachedVaults: MsgVaults | null = null;
const vaultListeners = new Set<VaultListener>();
let boundRoomRef: unknown = null;

export function setVaultsState(v: MsgVaults) {
  cachedVaults = v;
  for (const fn of vaultListeners) fn(v);
}

const STAFF = { ada: 'Ада', klava: 'тётя Клава', stepan: 'Степан', palych: 'Пал Палыч' };
export function sendVaultCmd(cmd: VaultClientCmd) {
  net.room?.send('vaults', cmd);
}

function ensureRoomSubscription() {
  const room = net.room;
  if (!room || boundRoomRef === room) return;
  boundRoomRef = room;
  room.onMessage('vaults', (m: MsgVaults) => setVaultsState(m));
}

export function useVaultsState(override?: MsgVaults | null): MsgVaults | null {
  const [st, setSt] = useState<MsgVaults | null>(() => override ?? cachedVaults ?? ((net as { vaults?: MsgVaults }).vaults ?? null));
  useEffect(() => {
    if (override !== undefined) { setSt(override); return; }
    ensureRoomSubscription();
    const onUpdate: VaultListener = v => setSt(v);
    vaultListeners.add(onUpdate);
    const poll = setInterval(() => {
      ensureRoomSubscription();
      const fromNet = (net as { vaults?: MsgVaults }).vaults;
      if (fromNet && fromNet !== cachedVaults) setVaultsState(fromNet);
    }, 400);
    return () => { vaultListeners.delete(onUpdate); clearInterval(poll); };
  }, [override]);
  return override ?? st;
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

// ——— Процедурные Canvas-текстуры для 3D-достопримечательностей ———
function makeGearDoorTex(num: string, primary: string, accent: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = primary; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = '#1d2226'; g.lineWidth = 14;
  g.beginPath(); g.arc(256, 256, 224, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = accent; g.lineWidth = 12;
  g.beginPath(); g.arc(256, 256, 184, 0, Math.PI * 2); g.stroke();
  // Заклёпки по кругу
  g.fillStyle = '#c8cfd2';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath(); g.arc(256 + Math.cos(a) * 204, 256 + Math.sin(a) * 204, 5, 0, Math.PI * 2); g.fill();
  }
  // Центральная перекладина и номер убежища
  g.fillStyle = '#181c20'; g.fillRect(92, 186, 328, 140);
  g.strokeStyle = accent; g.lineWidth = 6; g.strokeRect(92, 186, 328, 140);
  g.fillStyle = accent; g.font = '700 112px Oswald, Bahnschrift, Arial Narrow, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(num, 256, 260);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCounterTex(days: number, open: boolean) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 192;
  const g = c.getContext('2d')!;
  g.fillStyle = '#171b1a'; g.fillRect(0, 0, 512, 192);
  g.strokeStyle = '#6f7e77'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 180);
  // Заголовок табло
  g.fillStyle = '#a9bab3'; g.font = '700 22px monospace'; g.textAlign = 'center';
  g.fillText(open ? 'УБЕЖИЩЕ 174 · РЕЖИМ «ЧИСТО»' : 'ДОЛГИЙ СЧЁТ · ДНЕЙ ДО ОТКРЫТИЯ', 256, 34);
  const str = open ? '0000' : String(Math.max(0, Math.min(9999, Math.floor(days)))).padStart(4, '0');
  for (let i = 0; i < 4; i++) {
    const x = 44 + i * 112;
    // Механический барабан-окошко
    g.fillStyle = '#090b0a'; g.fillRect(x, 52, 92, 114);
    g.strokeStyle = '#47524e'; g.lineWidth = 3; g.strokeRect(x, 52, 92, 114);
    // Горизонтальная щель перекидной таблички
    g.fillStyle = open ? '#39f09c' : '#ff3d33';
    g.font = '700 84px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(str[i], x + 46, 112);
    g.strokeStyle = 'rgba(0,0,0,0.65)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + 2, 109); g.lineTo(x + 90, 109); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeNeon189Tex(label: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160;
  const g = c.getContext('2d')!;
  g.fillStyle = '#12241e'; g.fillRect(0, 0, 512, 160);
  g.strokeStyle = '#e8bd4c'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
  g.strokeStyle = '#2de09c'; g.lineWidth = 3; g.strokeRect(18, 18, 476, 124);
  g.fillStyle = '#ffd96b'; g.font = '700 54px Oswald, Bahnschrift, Arial Narrow, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, 256, 68);
  g.fillStyle = '#4ef2b4'; g.font = '700 28px serif';
  g.fillText('♠   ♥   УБЕЖИЩЕ 189   ♦   ♣', 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// =========================================================================
// 1) VaultsSurface3D() — 4 многодетальные 3D-модели входов на поверхности
// =========================================================================
function Vault156Entrance3D({ doorState, liveRadio }: { doorState: string; liveRadio: boolean }) {
  const e = VAULT_ENTRANCES['156'];
  const th = VAULT_THEMES['156'];
  const dishRef = useRef<THREE.Group>(null);
  const beaconRef = useRef<THREE.MeshStandardMaterial>(null);
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#7d8a8e' }), []);
  const tealMetal = useMemo(() => std({ color: th.primary, metalness: 0.45, roughness: 0.55 }), [th.primary]);
  const orangeTrim = useMemo(() => std({ color: th.accent, metalness: 0.3, roughness: 0.45 }), [th.accent]);
  const iron = useMemo(() => std({ color: '#31393d', metalness: 0.72, roughness: 0.5 }), []);
  const rock = useMemo(() => pbr('dry_ground_rocks', 3, { color: '#6b6355' }), []);
  const doorTex = useMemo(() => makeGearDoorTex('156', th.secondary, th.accent), [th.secondary, th.accent]);
  const doorMat = useMemo(() => new THREE.MeshStandardMaterial({ map: doorTex, metalness: 0.5, roughness: 0.48 }), [doorTex]);
  const warmLamp = useMemo(() => std({ color: '#ffd999', emissive: th.glow, emissiveIntensity: 2.2 }), [th.glow]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (dishRef.current) dishRef.current.rotation.y = Math.sin(t * 0.45) * 0.6;
    if (beaconRef.current) beaconRef.current.emissiveIntensity = 1.1 + Math.max(0, Math.sin(t * (liveRadio ? 5.2 : 2.2))) * 2.4;
  });

  const isOpen = doorState === 'open' || doorState === 'ksenia';
  const hatch = e.altEntrance!;

  return (
    <group>
      {/* Основной бетонный оголовок 156 у холма Сухого Ключа */}
      <group position={[e.x, 0, e.z]}>
        {/* Холм-насыпь за бетонным оголовком */}
        <mesh position={[0, 2.1, -3.1]} material={rock} castShadow receiveShadow><boxGeometry args={[10.5, 4.2, 4.4]} /></mesh>
        <mesh position={[-4.4, 1.4, -2.0]} material={rock} castShadow><boxGeometry args={[2.8, 2.8, 4.0]} /></mesh>
        <mesh position={[4.4, 1.4, -2.0]} material={rock} castShadow><boxGeometry args={[2.8, 2.8, 4.0]} /></mesh>
        {/* Бетонный портал с бирюзово-тёплой обводкой */}
        <mesh position={[0, 2.4, -0.7]} geometry={meterBox(7.4, 4.8, 2.6)} material={concrete} castShadow receiveShadow />
        <mesh position={[0, 4.9, -0.5]} material={tealMetal} castShadow><boxGeometry args={[8.0, 0.45, 3.2]} /></mesh>
        <mesh position={[0, 4.6, 0.95]} material={orangeTrim}><boxGeometry args={[7.4, 0.22, 0.24]} /></mesh>
        {/* Боковые пилоны */}
        {[-3.4, 3.4].map((px, i) => (
          <mesh key={i} position={[px, 2.2, 0.85]} material={tealMetal} castShadow><boxGeometry args={[0.75, 4.4, 0.7]} /></mesh>
        ))}
        {/* Гермодверь-шестерёнка 156 */}
        <group position={[isOpen ? 1.5 : 0, 2.05, 0.78]}>
          <mesh rotation-x={Math.PI / 2} material={doorMat} castShadow><cylinderGeometry args={[1.75, 1.75, 0.36, 24]} /></mesh>
          {/* Зубцы шестерёнки по периметру */}
          {Array.from({ length: 12 }, (_, k) => {
            const a = (k / 12) * Math.PI * 2;
            return (
              <mesh key={k} position={[Math.cos(a) * 1.82, Math.sin(a) * 1.82, 0]} rotation-z={a} material={iron}>
                <boxGeometry args={[0.28, 0.32, 0.34]} />
              </mesh>
            );
          })}
        </group>
        {/* Тёплое свечение из проёма, если дверь открыта */}
        {isOpen && <mesh position={[0, 2.0, 0.62]} material={warmLamp}><planeGeometry args={[2.4, 3.1]} /></mesh>}
        {/* Домофон у входа и вентиляционная решётка */}
        <mesh position={[-2.5, 1.45, 1.15]} material={iron}><boxGeometry args={[0.45, 0.65, 0.22]} /></mesh>
        <mesh position={[-2.5, 1.62, 1.28]} material={warmLamp}><boxGeometry args={[0.16, 0.08, 0.05]} /></mesh>
        <mesh position={[2.5, 3.2, 0.92]} material={iron}><boxGeometry args={[1.1, 0.75, 0.2]} /></mesh>
        {/* Радиоантенна-перископ «Голос Поверхности» на крыше */}
        <group position={[1.8, 5.1, -0.4]}>
          <mesh position-y={2.4} material={iron} castShadow><cylinderGeometry args={[0.09, 0.16, 4.8, 10]} /></mesh>
          {[0.9, 2.2, 3.5].map((yy, i) => (
            <mesh key={i} position-y={yy} material={orangeTrim}><boxGeometry args={[1.15 - i * 0.2, 0.08, 0.08]} /></mesh>
          ))}
          <group ref={dishRef} position={[0, 4.1, 0]}>
            <mesh rotation-x={Math.PI / 3} material={tealMetal}><cylinderGeometry args={[0.75, 0.2, 0.28, 16, 1, true]} /></mesh>
            <mesh position={[0, 0.25, 0.35]} material={orangeTrim}><sphereGeometry args={[0.1, 8, 8]} /></mesh>
          </group>
          <mesh position-y={4.95}>
            <sphereGeometry args={[0.14, 10, 10]} />
            <meshStandardMaterial ref={beaconRef} color="#ffaa44" emissive="#ff7b24" emissiveIntensity={2.0} />
          </mesh>
        </group>
        <Sign
          text={isOpen ? 'УБЕЖИЩЕ 156 · ОТКРЫТО' : 'УБЕЖИЩЕ 156 · ТИХИЙ ЭФИР'}
          sub={liveRadio ? 'В ЭФИРЕ: «ВОЛНА ПУСТОШИ»' : 'ДОМОФОН: «ПОВЕРХНОСТЬ ЗАРАЖЕНА»'}
          pos={[0, 5.75, 1.1]}
          w={4.8}
          color={th.accent}
          bg="rgba(16,38,44,0.92)"
        />
      </group>

      {/* Тайный люк смотрителя в овраге (368, 146) с перископом и ящиком обмена */}
      <group position={[hatch.x, 0, hatch.z]}>
        <mesh position-y={0.18} material={iron} castShadow><cylinderGeometry args={[0.85, 0.96, 0.36, 16]} /></mesh>
        <mesh position={[0, 0.39, 0]} material={orangeTrim}><torusGeometry args={[0.42, 0.06, 8, 16]} /></mesh>
        <mesh position={[0.9, 1.1, -0.4]} material={iron}><cylinderGeometry args={[0.06, 0.08, 2.2, 8]} /></mesh>
        <mesh position={[0.9, 2.2, -0.25]} material={tealMetal}><boxGeometry args={[0.2, 0.22, 0.42]} /></mesh>
        <mesh position={[-1.15, 0.35, 0.3]} material={tealMetal} castShadow><boxGeometry args={[0.9, 0.7, 0.65]} /></mesh>
        <Sign text="ЛЮК В ОВРАГЕ" sub="ЗАПИСКА: «КОФЕ — ДВЕ БАНКИ»" pos={[0, 1.65, 0]} w={2.8} color="#ffb35c" />
      </group>
    </group>
  );
}

function Vault174Entrance3D({ daysLeft, open, cabins }: { daysLeft: number; open: boolean; cabins: [string | null, string | null] }) {
  const e = VAULT_ENTRANCES['174'];
  const th = VAULT_THEMES['174'];
  const rock = useMemo(() => pbr('cracked_concrete_wall', 3, { color: '#6b706d' }), []);
  const steel = useMemo(() => std({ color: th.primary, metalness: 0.55, roughness: 0.45 }), [th.primary]);
  const darkSteel = useMemo(() => std({ color: th.secondary, metalness: 0.6, roughness: 0.5 }), [th.secondary]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b7dfd5', transparent: true, opacity: 0.34, metalness: 0.2, roughness: 0.15 }), []);
  const hazard = useMemo(() => std({ color: '#d4a62a', roughness: 0.6 }), []);
  const redLamp = useMemo(() => std({ color: '#ff524a', emissive: '#ff2b20', emissiveIntensity: 2.6 }), []);
  const greenLamp = useMemo(() => std({ color: '#5effa8', emissive: '#22df7e', emissiveIntensity: 2.4 }), []);
  const doorTex = useMemo(() => makeGearDoorTex('174', th.secondary, open ? '#39e08d' : th.accent), [th.secondary, th.accent, open]);
  const doorMat = useMemo(() => new THREE.MeshStandardMaterial({ map: doorTex, metalness: 0.52, roughness: 0.45 }), [doorTex]);
  const counterTex = useMemo(() => makeCounterTex(daysLeft, open), [daysLeft, open]);
  const counterMat = useMemo(() => new THREE.MeshStandardMaterial({
    map: counterTex,
    emissiveMap: counterTex,
    emissive: new THREE.Color(open ? '#2be88a' : '#ff3c30'),
    emissiveIntensity: 0.9,
    roughness: 0.35,
  }), [counterTex, open]);

  return (
    <group position={[e.x, 0, e.z]}>
      {/* Скала Тишь и бетонный козырёк */}
      <mesh position={[0, 3.6, -4.4]} material={rock} castShadow receiveShadow><boxGeometry args={[12.4, 7.2, 4.8]} /></mesh>
      <mesh position={[-5.2, 2.2, -3.2]} material={rock} castShadow><boxGeometry args={[3.4, 4.4, 4.4]} /></mesh>
      <mesh position={[5.2, 2.2, -3.2]} material={rock} castShadow><boxGeometry args={[3.4, 4.4, 4.4]} /></mesh>
      <mesh position={[0, 5.2, -1.2]} material={steel} castShadow><boxGeometry args={[9.2, 0.7, 4.2]} /></mesh>
      {/* Огромное табло-счётчик с механическими цифрами над входом */}
      <group position={[0, 6.45, -0.4]}>
        <mesh material={darkSteel} castShadow><boxGeometry args={[6.4, 2.45, 0.7]} /></mesh>
        <mesh position={[0, 0, 0.37]} material={counterMat}><planeGeometry args={[5.9, 2.15]} /></mesh>
        {/* Красные лампы-маяки по углам табло */}
        {[-3.0, 3.0].map((lx, i) => (
          <mesh key={i} position={[lx, 1.0, 0.36]} material={open ? greenLamp : redLamp}><sphereGeometry args={[0.16, 10, 10]} /></mesh>
        ))}
      </group>
      {/* Гермодверь 174 */}
      <mesh position={[open ? 1.8 : 0, 2.15, -1.85]} rotation-x={Math.PI / 2} material={doorMat} castShadow>
        <cylinderGeometry args={[1.95, 1.95, 0.42, 24]} />
      </mesh>
      {/* Две кабины дезактивации (пара за парой по Уставу!) */}
      {([-4.5, 4.5] as const).map((cx, idx) => {
        const occupied = Boolean(cabins[idx]);
        return (
          <group key={idx} position={[cx, 0, 3.2]}>
            <mesh position-y={0.1} material={hazard} receiveShadow><boxGeometry args={[2.3, 0.2, 2.5]} /></mesh>
            <mesh position-y={2.75} material={steel} castShadow><boxGeometry args={[2.25, 0.34, 2.4]} /></mesh>
            {/* Стойки кабины */}
            {[[-0.95, -1.05], [0.95, -1.05], [-0.95, 1.05], [0.95, 1.05]].map(([px, pz], k) => (
              <mesh key={k} position={[px, 1.4, pz]} material={darkSteel} castShadow><boxGeometry args={[0.18, 2.6, 0.18]} /></mesh>
            ))}
            {/* Прозрачные стенки-двери кабины */}
            <mesh position={[0, 1.4, 1.05]} material={glass}><boxGeometry args={[1.75, 2.3, 0.08]} /></mesh>
            <mesh position={[0, 1.4, -1.05]} material={glass}><boxGeometry args={[1.75, 2.3, 0.08]} /></mesh>
            {/* Душевая насадка внутри */}
            <mesh position={[0, 2.45, 0]} material={darkSteel}><cylinderGeometry args={[0.26, 0.12, 0.22, 12]} /></mesh>
            {/* Индикатор занятости сверху */}
            <mesh position={[0, 3.08, 0.8]} material={occupied ? greenLamp : redLamp}><sphereGeometry args={[0.16, 10, 10]} /></mesh>
            <Sign text={idx === 0 ? 'КАБИНА А' : 'КАБИНА Б'} sub={occupied ? 'ЗАНЯТО' : 'ДЕЗАКТИВАЦИЯ'} pos={[0, 3.45, 0.8]} w={2.2} color={occupied ? '#5effa8' : '#ff6b60'} />
          </group>
        );
      })}
      {/* Остановка «ПОСАДКА ПО СПИСКАМ» */}
      <group position={[0, 0, 6.4]}>
        <mesh position={[0, 1.3, 0]} material={darkSteel}><boxGeometry args={[3.4, 0.12, 1.2]} /></mesh>
        <mesh position={[-1.55, 0.65, 0]} material={darkSteel}><boxGeometry args={[0.12, 1.3, 0.12]} /></mesh>
        <mesh position={[1.55, 0.65, 0]} material={darkSteel}><boxGeometry args={[0.12, 1.3, 0.12]} /></mesh>
        <Sign text="УБЕЖИЩЕ 174" sub="ПОСАДКА ПО СПИСКАМ" pos={[0, 2.15, 0]} w={3.4} color="#a8dfd0" />
      </group>
    </group>
  );
}

function Vault189Entrance3D({ automatState }: { automatState: string }) {
  const e = VAULT_ENTRANCES['189'];
  const th = VAULT_THEMES['189'];
  const drumRef = useRef<THREE.Group>(null);
  const neonRef = useRef<THREE.MeshStandardMaterial>(null);

  const emerald = useMemo(() => std({ color: th.primary, metalness: 0.42, roughness: 0.42 }), [th.primary]);
  const burgundy = useMemo(() => std({ color: th.secondary, metalness: 0.25, roughness: 0.55 }), [th.secondary]);
  const gold = useMemo(() => std({ color: th.accent, metalness: 0.78, roughness: 0.28 }), [th.accent]);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#c4fff0', transparent: true, opacity: 0.32, metalness: 0.1, roughness: 0.1 }), []);
  const diceWhite = useMemo(() => std({ color: '#ece3cd', roughness: 0.45 }), []);
  const diceDot = useMemo(() => std({ color: '#1b1716', roughness: 0.6 }), []);
  const neonLabel = automatState === 'fair' ? 'СЛУЧАЙ — ЧЕСТНЫЙ' : automatState === 'stolen' ? 'СИНДИКАТ «СИЯНИЕ»' : 'ЧЁТ-НЕЧЕТ · 189';
  const neonTex = useMemo(() => makeNeon189Tex(neonLabel), [neonLabel]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (drumRef.current && automatState !== 'stolen') {
      drumRef.current.rotation.z = t * 1.15;
    }
    if (neonRef.current) {
      const flicker = Math.sin(t * 17) > -0.88 ? 1.25 : 0.45;
      neonRef.current.emissiveIntensity = flicker;
    }
  });

  const ballColors = ['#e8c44a', '#2de09c', '#e65555', '#f2f0e6', '#56b5ff', '#d678f5'];

  return (
    <group position={[e.x, 0, e.z]}>
      {/* Метро-павильон «Линия-1 / Ломбард Чёт-Нечет» */}
      <mesh position={[0, 2.3, -3.2]} material={emerald} castShadow receiveShadow><boxGeometry args={[9.4, 4.6, 4.8]} /></mesh>
      <mesh position={[0, 4.75, -2.8]} material={gold} castShadow><boxGeometry args={[10.0, 0.38, 5.6]} /></mesh>
      <mesh position={[0, 0.45, -0.7]} material={burgundy}><boxGeometry args={[9.5, 0.9, 0.35]} /></mesh>
      {/* Золотые ар-деко колонны входа */}
      {[-3.2, -1.8, 1.8, 3.2].map((cx, i) => (
        <mesh key={i} position={[cx, 2.2, -0.65]} material={gold} castShadow><cylinderGeometry args={[0.18, 0.22, 4.4, 12]} /></mesh>
      ))}
      {/* Портал спуска в метро-убежище */}
      <mesh position={[0, 1.75, -0.78]} material={burgundy}><boxGeometry args={[3.2, 3.5, 0.3]} /></mesh>
      {/* Неоновая вывеска «ЧЁТ-НЕЧЕТ» */}
      <group position={[0, 5.65, -0.4]}>
        <mesh material={burgundy} castShadow><boxGeometry args={[6.4, 2.0, 0.45]} /></mesh>
        <mesh position={[0, 0, 0.25]}>
          <planeGeometry args={[6.0, 1.75]} />
          <meshStandardMaterial ref={neonRef} map={neonTex} emissiveMap={neonTex} emissive="#ffda75" emissiveIntensity={1.25} />
        </mesh>
      </group>
      {/* Огромные игральные кости (1 и 6) по бокам входа */}
      {([-2.7, 2.7] as const).map((dx, i) => (
        <group key={i} position={[dx, 0.65, 0.55]} rotation-y={i === 0 ? 0.28 : -0.32}>
          <mesh material={diceWhite} castShadow><boxGeometry args={[1.15, 1.15, 1.15]} /></mesh>
          {i === 0 ? (
            <mesh position={[0, 0, 0.59]} material={diceDot}><sphereGeometry args={[0.14, 10, 10]} /></mesh>
          ) : (
            [[-0.28, 0.32], [0.28, 0.32], [-0.28, 0], [0.28, 0], [-0.28, -0.32], [0.28, -0.32]].map(([px, py], k) => (
              <mesh key={k} position={[px, py, 0.59]} material={diceDot}><sphereGeometry args={[0.09, 8, 8]} /></mesh>
            ))
          )}
        </group>
      ))}
      {/* Автомат Судьбы (шкаф с крутящимся лото-барабаном и рычагом!) */}
      <group position={[4.6, 0, 2.2]} rotation-y={-0.35}>
        <mesh position-y={0.8} material={burgundy} castShadow><boxGeometry args={[1.65, 1.6, 1.25]} /></mesh>
        <mesh position-y={2.45} material={gold} castShadow><boxGeometry args={[1.75, 0.32, 1.32]} /></mesh>
        {/* Витрина лото-барабана */}
        <mesh position={[0, 1.95, 0]} material={glass}><boxGeometry args={[1.45, 0.95, 1.05]} /></mesh>
        {automatState !== 'stolen' && (
          <group ref={drumRef} position={[0, 1.95, 0]}>
            <mesh rotation-x={Math.PI / 2} material={gold}><torusGeometry args={[0.38, 0.035, 8, 20]} /></mesh>
            {ballColors.map((col, idx) => {
              const a = (idx / ballColors.length) * Math.PI * 2;
              return (
                <mesh key={idx} position={[Math.cos(a) * 0.22, Math.sin(a) * 0.22, ((idx % 2) - 0.5) * 0.22]}>
                  <sphereGeometry args={[0.085, 8, 8]} />
                  <meshStandardMaterial color={col} emissive={col} emissiveIntensity={0.45} />
                </mesh>
              );
            })}
          </group>
        )}
        {/* Рычаг «ТЯНУТЬ» */}
        <mesh position={[0.96, 1.45, 0]} rotation-z={-0.3} material={gold}><cylinderGeometry args={[0.04, 0.04, 0.85, 8]} /></mesh>
        <mesh position={[1.1, 1.88, 0]} material={burgundy}><sphereGeometry args={[0.13, 10, 10]} /></mesh>
        <Sign text="АВТОМАТ СУДЬБЫ" sub={automatState === 'stolen' ? 'ПОХИЩЕН' : 'ЖРЕБИЙ ДНЯ 08:00'} pos={[0, 3.05, 0.2]} w={2.6} color="#ffd96b" />
      </group>
    </group>
  );
}

export function VaultsSurface3D({ state }: { state?: MsgVaults | null } = {}) {
  const v = useVaultsState(state);
  const [onSurface, setOnSurface] = useState(() => levelAt(net.me.x) === 4);
  useFrame(() => {
    const s = levelAt(net.me.x) === 4;
    if (s !== onSurface) setOnSurface(s);
  });
  if (!onSurface) return null;

  return (
    <group name="vaults-surface-3d">
      <Vault156Entrance3D doorState={String(v?.flags.v156_door ?? 'closed')} liveRadio={Boolean(v?.v156.liveRadio)} />
      <Vault174Entrance3D
        daysLeft={v?.v174.daysLeft ?? VAULT_174.defaultCountdownDays}
        open={Boolean(v?.flags.v174_open)}
        cabins={v?.v174.cabins ?? [null, null]}
      />
      <Vault189Entrance3D automatState={String(v?.flags.v189_automat ?? 'rigged_spades')} />
      <Camp163
        dreamersCount={v?.v163.dreamers.length ?? 0}
        stress={v?.v163.stress ?? 0}
        outcome={String(v?.flags.v163_outcome ?? 'none')}
      />
    </group>
  );
}

// =========================================================================
// 2) VaultsHud() — CRT-окна терминалов, сейфов, шлюза 174, Автомата 189 и сна 163
// =========================================================================
export function VaultsHud({ state, onCmd }: { state?: MsgVaults | null; onCmd?: (cmd: VaultClientCmd) => void } = {}) {
  const v = useVaultsState(state);
  const cmd = onCmd ?? sendVaultCmd;

  const [pwdInput, setPwdInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [micInput, setMicInput] = useState('');
  const [wallInput, setWallInput] = useState('');
  const [betRunner, setBetRunner] = useState(1);
  const [betChips, setBetChips] = useState(20);
  const [dreamTab, setDreamTab] = useState<'dream' | 'real'>('dream');

  const panel = v?.activePanel ?? null;

  useEffect(() => {
    setPwdInput('');
    setCodeInput('');
  }, [panel?.kind, panel?.targetId]);

  useEffect(() => {
    if (!panel) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') { cmd({ do: 'close_panel' }); sfx('ui'); }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [panel, cmd]);

  const inDream = Boolean(v?.v163.inDream);
  const dreamStress = v?.v163.stress ?? 0;
  const dreamTheme = VAULT_THEMES['163'].dream!;

  // ——— Тёплый оверлей «слайд-плёнки» и «Путёвка» в углу, когда игрок во сне 163 ———
  const dreamOverlay = inDream && v ? (
    <>
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 18,
          background: dreamTheme.vignette,
          backdropFilter: dreamStress >= 2 ? 'saturate(1.45) sepia(0.22) hue-rotate(-14deg)' : dreamTheme.cssFilter,
          mixBlendMode: 'soft-light',
        }}
      />
      <div
        style={{
          position: 'fixed',
          right: 16,
          bottom: 16,
          zIndex: 25,
          width: 280,
          padding: '10px 12px',
          background: 'rgba(244, 232, 206, 0.94)',
          color: '#2c241b',
          border: '2px solid #b5473c',
          borderRadius: 4,
          boxShadow: '0 6px 24px rgba(0,0,0,0.35)',
          fontFamily: 'monospace',
          fontSize: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderBottom: '1px dashed #9d7f5e', paddingBottom: 4, marginBottom: 6 }}>
          <span>ПУТЁВКА · ЛАГЕРЬ «УТРО»</span>
          <span>СМЕНА #{v.v163.shiftNum}</span>
        </div>
        <div><b>Распорядок:</b> {v.v163.scheduleSlot}</div>
        <div><b>Где люди:</b> {v.v163.scheduleWhere}</div>
        <div><b>Повязка «Дежурный»:</b> <span style={{ color: '#b53226', fontWeight: 700 }}>{v.v163.dutyNpcName}</span></div>
        <div><b>Значки смены:</b> {v.v163.helpedGuests.length} / 12 · <b>Стресс:</b> {dreamStress}/3</div>
        <div><b>Тело в капсуле #{v.v163.capsule}:</b> ХП {v.v163.bodyHpPct}%</div>
        {v.v163.micFeed.length > 0 && (
          <div style={{ marginTop: 6, padding: 4, background: 'rgba(181,71,60,0.12)', borderLeft: '3px solid #b5473c' }}>
            {v.v163.micFeed[v.v163.micFeed.length - 1].who}: «{v.v163.micFeed[v.v163.micFeed.length - 1].text}»
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
          <button className="pbtn" onClick={() => { cmd({ do: 'open_dream163' }); sfx('ui'); }}>ПУТЁВКА / ПУЛЬТ</button>
          <button className="pbtn" onClick={() => { cmd({ do: 'v163_exit_dream', reason: 'edge' }); sfx('ui'); }}>ПРОСНУТЬСЯ</button>
        </div>
      </div>
    </>
  ) : null;

  if (!v || !panel) return dreamOverlay;

  const theme = VAULT_THEMES[panel.vault];
  const crtBoxStyle: React.CSSProperties = {
    borderColor: theme.crtColor,
    boxShadow: `0 0 28px ${theme.crtColor}33, inset 0 0 22px rgba(0,0,0,0.65)`,
    maxWidth: 880,
    width: '92vw',
    maxHeight: '86vh',
    overflowY: 'auto',
  };

  // ——— 1) Терминал убежища (записи <= 6 строк + ввод пароля ИЛИ Наука N) ———
  if (panel.kind === 'terminal') {
    const term = panel.targetId ? vaultTerminalById(panel.targetId) : undefined;
    if (!term) return dreamOverlay;
    const unlocked = v.unlockedTerminals.includes(term.id);
    return (
      <>
        {dreamOverlay}
        <div className="hackwrap">
          <div className="legbox" style={crtBoxStyle}>
            <div className="leghead" style={{ borderColor: theme.crtColor, color: theme.crtColor }}>
              <b>{theme.code} · {term.name.toUpperCase()}</b>
              <span>{term.room} · {unlocked ? 'ДОСТУП ОТКРЫТ' : `ЗАБЛОКИРОВАН (НАУКА ${term.scienceReq})`}</span>
            </div>
            <div className="legbody" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {!unlocked ? (
                <>
                  <p className="legsub">Откройте терминал навыком <b>Наука {term.scienceReq}</b> или введите пароль из записок убежища.</p>
                  <p className="legsub" style={{ opacity: 0.85 }}>Подсказка: {term.passwordHint}</p>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      value={pwdInput}
                      onChange={e => setPwdInput(e.target.value)}
                      placeholder="Введите пароль…"
                      style={{ padding: '6px 10px', background: '#0b1011', color: theme.crtColor, border: `1px solid ${theme.crtColor}`, fontFamily: 'monospace', minWidth: 220 }}
                    />
                    <button className="pbtn" onClick={() => { cmd({ do: 'terminal_password', id: term.id, password: pwdInput }); sfx('ui'); }}>ВВЕСТИ ПАРОЛЬ</button>
                    <button className="pbtn" onClick={() => { cmd({ do: 'terminal_hack', id: term.id }); sfx('ui'); }}>ВЗЛОМ · НАУКА {term.scienceReq}</button>
                  </div>
                </>
              ) : (
                <>
                  {term.entries.map(en => (
                    <div key={en.id} style={{ border: `1px solid ${theme.crtColor}55`, padding: 10, background: 'rgba(8,14,15,0.75)' }}>
                      <div style={{ fontWeight: 700, color: theme.crtColor, marginBottom: 4 }}>&gt; {en.title}</div>
                      {en.lines.map((line, i) => (
                        <div key={i} style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 1.45 }}>{line}</div>
                      ))}
                    </div>
                  ))}
                  {term.actions.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {term.actions.map(act => (
                        <button key={act.id} className="pbtn" onClick={() => { cmd({ do: 'terminal_action', id: term.id, actionId: act.id }); sfx('tick'); }}>
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot">
              <button className="pbtn" onClick={() => cmd({ do: 'open_hub', vault: term.vault })}>← К УБЕЖИЩУ {term.vault}</button>
              <button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>ЗАКРЫТЬ · ESC</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ——— 2) Сейф убежища («код из мира ИЛИ Взлом N») ———
  if (panel.kind === 'safe') {
    const safe = panel.targetId ? vaultSafeById(panel.targetId) : undefined;
    if (!safe) return dreamOverlay;
    const opened = v.unlockedSafes.includes(safe.id);
    return (
      <>
        {dreamOverlay}
        <div className="hackwrap">
          <div className="legbox" style={crtBoxStyle}>
            <div className="leghead" style={{ borderColor: theme.crtColor, color: theme.crtColor }}>
              <b>СЕЙФ · {safe.name.toUpperCase()}</b>
              <span>{safe.room} · {opened ? 'ОТКРЫТ' : `ВЗЛОМ ${safe.lockpickReq} ИЛИ КОД`}</span>
            </div>
            <div className="legbody" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p className="legsub"><b>Где найти код в мире:</b> {safe.codeSource}</p>
              {safe.dynamicCode === 'yesterday_ticket' && (
                <p className="legsub">Вчерашний лотерейный билет из корзины Зала Жребия: <b>{v.v189.yesterdayCode}</b></p>
              )}
              {!opened ? (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    value={codeInput}
                    onChange={e => setCodeInput(e.target.value)}
                    placeholder="Введите код сейфа…"
                    style={{ padding: '6px 10px', background: '#0b1011', color: theme.crtColor, border: `1px solid ${theme.crtColor}`, fontFamily: 'monospace', minWidth: 200 }}
                  />
                  <button className="pbtn" onClick={() => { cmd({ do: 'safe_code', id: safe.id, code: codeInput }); sfx('ui'); }}>ВВЕСТИ КОД</button>
                  <button className="pbtn" onClick={() => { cmd({ do: 'safe_pick', id: safe.id }); sfx('ui'); }}>ВЗЛОМ · {safe.lockpickReq}</button>
                </div>
              ) : (
                <div style={{ padding: 10, border: `1px solid ${theme.crtColor}66` }}>
                  <div><b>Сейф вскрыт!</b> Ключевые находки:</div>
                  <ul>
                    {(safe.loreItems ?? []).map((it, i) => <li key={i}>{it}</li>)}
                  </ul>
                </div>
              )}
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot">
              <button className="pbtn" onClick={() => cmd({ do: 'open_hub', vault: safe.vault })}>← К УБЕЖИЩУ {safe.vault}</button>
              <button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>ЗАКРЫТЬ · ESC</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ——— 3) Убежище 174: Парный шлюз дезактивации + Фильтр-сердце + День Счёта + Ярус Д ———
  if (panel.kind === 'airlock174') {
    const a = v.v174;
    return (
      <>
        {dreamOverlay}
        <div className="hackwrap">
          <div className="legbox" style={crtBoxStyle}>
            <div className="leghead" style={{ borderColor: theme.crtColor, color: theme.crtColor }}>
              <b>УБЕЖИЩЕ 174 · КАРАНТИННЫЙ ШЛЮЗ И ФИЛЬТР-СЕРДЦЕ</b>
              <span>ТАБЛО: {v.flags.v174_open ? 'ЧИСТО (0 ДНЕЙ)' : `ОСТАЛОСЬ ${a.daysLeft} ДН.`}</span>
            </div>
            <div className="legbody" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                {([0, 1] as const).map(idx => (
                  <div key={idx} style={{ border: `1px solid ${theme.crtColor}55`, padding: 10 }}>
                    <div style={{ fontWeight: 700 }}>КАБИНА ДЕЗАКТИВАЦИИ {idx === 0 ? 'А' : 'Б'}</div>
                    <div>Статус: <b>{a.cabinNames[idx] ?? 'Свободна'}</b></div>
                    <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button className="pbtn" onClick={() => { cmd({ do: 'v174_airlock_enter', cabin: idx }); sfx('tick'); }}>ЗАЙТИ</button>
                      <button className="pbtn" onClick={() => { cmd({ do: 'v174_airlock_wash' }); sfx('tick'); }}>ЛЕДЯНОЙ ДУШ −РАД</button>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ border: `1px solid ${theme.crtColor}44`, padding: 10 }}>
                <div style={{ fontWeight: 700 }}>ВОДООЧИСТКА «ФИЛЬТР-СЕРДЦЕ» (КООП-РЕМОНТ: {a.filterBlocksDone}/{a.filterBlocksTotal})</div>
                <p className="legsub">Один держит вентиль давления, второй меняет блоки (в соло — доступно напрямую).</p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="pbtn" onClick={() => cmd({ do: 'v174_filter_valve', hold: !a.filterValveHolder })}>
                    {a.filterValveHolder ? 'Отпустить вентиль' : '[ДЕРЖАТЬ ВЕНТИЛЬ]'}
                  </button>
                  <button className="pbtn" onClick={() => cmd({ do: 'v174_filter_block' })}>ЗАМЕНИТЬ БЛОК ФИЛЬТРА</button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button className="pbtn" onClick={() => cmd({ do: 'v174_day_of_count', approach: 'calm' })}>ДЕНЬ СЧЁТА: МИРНО ОТКРЫТЬ</button>
                <button className="pbtn" onClick={() => cmd({ do: 'v174_day_of_count', approach: 'scare' })}>ВЫСТРЕЛ В ВОЗДУХ (+365 ДН.)</button>
                <button className="pbtn" onClick={() => cmd({ do: 'v174_deck_d', outcome: 'truth' })}>ЯРУС Д: ПРАВДА (ВАРЯ)</button>
                <button className="pbtn" onClick={() => cmd({ do: 'v174_deck_d', outcome: 'silent' })}>ЯРУС Д: ПРОМОЛЧАТЬ</button>
                <button className="pbtn" onClick={() => cmd({ do: 'v174_deck_d', outcome: 'blackmail' })}>ЯРУС Д: ШАНТАЖ</button>
              </div>
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot">
              <button className="pbtn" onClick={() => cmd({ do: 'v174_airlock_leave' })}>ВЫЙТИ ИЗ КАБИНЫ</button>
              <button className="pbtn" onClick={() => cmd({ do: 'open_hub', vault: '174' })}>← К УБЕЖИЩУ 174</button>
              <button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>ЗАКРЫТЬ · ESC</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ——— 4) Убежище 189: Автомат Судьбы и споры Крупье дня ———
  if (panel.kind === 'automat189') {
    const m = v.v189;
    return (
      <>
        {dreamOverlay}
        <div className="hackwrap">
          <div className="legbox" style={crtBoxStyle}>
            <div className="leghead" style={{ borderColor: theme.crtColor, color: theme.crtColor }}>
              <b>УБЕЖИЩЕ 189 · АВТОМАТ СУДЬБЫ</b>
              <span>РЕЖИМ: {String(v.flags.v189_automat ?? 'rigged_spades').toUpperCase()}</span>
            </div>
            <div className="legbody" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="pbtn" onClick={() => { cmd({ do: 'v189_pull_automat' }); sfx('ui'); }}>ТЯНУТЬ РЫЧАГ ЖРЕБИЯ</button>
                <button className="pbtn" onClick={() => cmd({ do: 'open_races189' })}>ИППОДРОМ · ТАРАКАНЬИ БЕГА →</button>
              </div>
              {m.lastDraw && (
                <div style={{ padding: 8, border: `1px solid ${theme.crtColor}`, background: 'rgba(20,40,32,0.65)' }}>
                  <b>ЖРЕБИЙ ДНЯ {m.lastDraw.day}:</b> {VAULT_189.suitNames[m.lastDraw.suit]} ({m.lastDraw.winner}) — {m.lastDraw.decree}
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {(['spades', 'hearts', 'diamonds', 'clubs'] as SuitId[]).map(s => (
                  <div key={s} style={{ padding: 6, border: '1px solid #d9ab3f55', textAlign: 'center' }}>
                    <div>{VAULT_189.suitNames[s]}</div>
                    <b>{m.weightsKnown ? `${Math.round(m.weights[s] * 100)}%` : '???'}</b>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: '1px solid #d9ab3f44', paddingTop: 8 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>КРУПЬЕ НА ДЕНЬ ({m.croupierDisputesDone}/3 споров):</div>
                {VAULT_189.disputes.map(d => (
                  <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 6, flexWrap: 'wrap' }}>
                    <span>{d.id}. {d.title} ({d.game})</span>
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button className="pbtn" onClick={() => cmd({ do: 'v189_croupier_dispute', dispute: d.id, mode: 'fair' })}>Честно</button>
                      <button className="pbtn" onClick={() => cmd({ do: 'v189_croupier_dispute', dispute: d.id, mode: 'clubs' })}>За Треф</button>
                      <button className="pbtn" onClick={() => cmd({ do: 'v189_croupier_dispute', dispute: d.id, mode: 'bribe' })}>Взятка Пик</button>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: '1px solid #d9ab3f44', paddingTop: 8 }}>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>СУДЬБА АВТОМАТА («НЕЧЕСТНЫЙ СЛУЧАЙ» — 4 ИСХОДА):</div>
                <div className="legsub" style={{ margin: '0 0 6px' }}>Разоблачить — улики Сёме при всех на Сборе; тихо исправить или подкрутить — сменить кулачок в служебке, пока напарник держит барабан.</div>
                {v.flags.v189_sell_offered && String(v.flags.v189_automat ?? 'rigged_spades') === 'rigged_spades' && <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button className="pbtn" onClick={() => cmd({ do: 'v189_automat_choice', outcome: 'stolen' })}>Продать Синдикату (+1000 кр.)</button>
                </div>}
              </div>
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot">
              <button className="pbtn" onClick={() => cmd({ do: 'open_hub', vault: '189' })}>← К УБЕЖИЩУ 189</button>
              <button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>ЗАКРЫТЬ · ESC</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ——— 5) Убежище 189: Тараканьи бега (ставки и кооп-саботаж) ———
  if (panel.kind === 'races189') {
    const r = v.v189.races;
    return (
      <>
        {dreamOverlay}
        <div className="hackwrap">
          <div className="legbox" style={crtBoxStyle}>
            <div className="leghead" style={{ borderColor: theme.crtColor, color: theme.crtColor }}>
              <b>УБЕЖИЩЕ 189 · ИППОДРОМ «ТАРАКАНЬИ БЕГА»</b>
              <span>КООП: СТАВКИ + САБОТАЖ НА ДОРОЖКЕ</span>
            </div>
            <div className="legbody" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {r.runners.map(run => (
                <div key={run.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 6, border: betRunner === run.id ? `1px solid ${theme.crtColor}` : '1px solid #ffffff22', gap: 6, flexWrap: 'wrap' }}>
                  <span>
                    <b>{run.name}</b> · {run.form} · ×{run.odds}
                    {run.boosted ? ' · подкормлен' : ''}
                    {run.scared ? ' · напуган' : ''}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button className="pbtn" onClick={() => setBetRunner(run.id)}>ВЫБРАТЬ</button>
                    <button className="pbtn" onClick={() => cmd({ do: 'v189_race_sabotage', runnerId: run.id, kind: 'feed' })}>Подкормить</button>
                    <button className="pbtn" onClick={() => cmd({ do: 'v189_race_sabotage', runnerId: run.id, kind: 'scare' })}>Стукнуть по борту</button>
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                <span>Ставка на №{betRunner}:</span>
                <input
                  type="number"
                  min={5}
                  max={200}
                  value={betChips}
                  onChange={e => setBetChips(Number(e.target.value) || 10)}
                  style={{ width: 80, padding: '4px 8px', background: '#0b1011', color: theme.crtColor, border: `1px solid ${theme.crtColor}` }}
                />
                <button className="pbtn" onClick={() => cmd({ do: 'v189_race_bet', runnerId: betRunner, chips: betChips })}>ПОСТАВИТЬ ФИШКИ</button>
                <button className="pbtn" onClick={() => { cmd({ do: 'v189_race_run' }); sfx('ui'); }}>СТАРТ ЗАБЕГА!</button>
              </div>
              {r.lastWinner && (
                <div className="legnote">Победитель последнего забега: <b>{r.lastWinner.name}</b> · Выплата: <b>{r.lastWinner.payout} фишек</b></div>
              )}
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot">
              <button className="pbtn" onClick={() => cmd({ do: 'open_automat189' })}>← К АВТОМАТУ СУДЬБЫ</button>
              <button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>ЗАКРЫТЬ · ESC</button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ——— 6) Убежище 163: Капсула сна, «Путёвка», дуэт Реальность/Сон, Сбой и 5 концовок ———
  if (panel.kind === 'dream163') {
    const d = v.v163, dreamView = dreamTab === 'dream', helped = d.helpedGuests.length;
    const row = (key: string | number, title: string, note: string, done: boolean, acts: ReactNode) => <div key={key} className={`plainrow${done ? ' off' : ''}`}><div><b>{title}</b><small>{note}</small></div>{done ? <em>готово</em> : <span className="two">{acts}</span>}</div>;
    const act = (name: string, msg: Parameters<typeof cmd>[0]) => <button className="pbtn" onClick={() => { cmd(msg); sfx('ui'); }}>{name}</button>;
    return (
      <>
        <div className="hackwrap">
          <div className="legbox plain">
            <div className="leghead"><b>{d.inDream ? 'СОН: ЛАГЕРЬ «УТРО»' : 'УБЕЖИЩЕ 163 · КАПСУЛЫ СНА'}</b><span>помогли {helped} из 12 · стресс {d.stress} из 3</span></div>
            <div className="legbody">
              <p className="lead">{d.inDream ? `Вы спите и видите лагерь. Сейчас: ${d.scheduleSlot}, ${d.scheduleWhere}. Дежурит ${d.dutyNpcName}. Помогите хотя бы восьми отдыхающим: тогда спящих можно будет освободить.`
                : 'Жители убежища спят и думают, что отдыхают в лагере. Ложитесь в капсулу, чтобы попасть к ним в сон. Напарник может остаться у пульта и подсказывать в микрофон.'}</p>
              {d.inDream ? <button className="pbtn main" onClick={() => { cmd({ do: 'v163_exit_dream', reason: 'manual' }); setDreamTab('real'); sfx('ui'); }}>Проснуться</button>
                : <button className="pbtn main" onClick={() => { cmd({ do: 'v163_enter_dream' }); setDreamTab('dream'); sfx('ui'); }}>Лечь в капсулу</button>}
              {d.dreamers.length > 0 && <p className="legsub">Спят: {d.dreamers.map(x => `${x.name}, капсула ${x.capsule}, здоровье ${x.bodyHpPct}%`).join('; ')}</p>}
              <div className="plaintabs"><button className={dreamView ? 'on' : ''} onClick={() => setDreamTab('dream')}>Что сделать во сне</button><button className={dreamView ? '' : 'on'} onClick={() => setDreamTab('real')}>Что сделать у пульта</button></div>
              {dreamView ? <>
                <h4>Помочь отдыхающим: {helped} из 12</h4>
                {VAULT_163.guests12.map(g => row(g.num, g.name, `${g.problem}. ${g.solution}`, d.helpedGuests.includes(g.num), act('Помочь', { do: 'v163_guest_help', guestNum: g.num })))}
                <h4>Собрать костёр закрытия смены: {d.fireItems.length} из 5</h4>
                {VAULT_163.closingFireItems.map(fi => row(fi.id, fi.name, fi.how, d.fireItems.includes(fi.id), act('Принести', { do: 'v163_fire_item', itemId: fi.id })))}
                <h4>Поручения дежурного</h4>
                {VAULT_163.tasksP1toP5.map(t => row(t.num, t.title, t.desc, false, <>
                  {act('Сделать', { do: 'v163_task_choice', task: t.num, mode: 'do' })}{act('Отказать', { do: 'v163_task_choice', task: t.num, mode: 'refuse' })}
                  {(t.num === 3 || t.num === 4) && act('Спасти', { do: 'v163_task_choice', task: t.num, mode: 'save' })}{t.num === 2 && act('Помирить', { do: 'v163_task_choice', task: 2, mode: 'forgive' })}</>))}
                <h4>Увести персонал от изолятора</h4>
                {(['ada', 'klava', 'stepan', 'palych'] as const).map(sid => row(sid, STAFF[sid], 'Пока человек на посту, к изолятору не подойти', d.isolatedStaff.includes(sid), act('Увести', { do: 'v163_isolate_staff', staffId: sid })))}
                <h4>Написать тому, кто у пульта</h4>
                <div className="plainrow"><input className="plaininput" value={wallInput} onChange={e => setWallInput(e.target.value)} placeholder="Строка в стенгазету…" /><button className="pbtn" onClick={() => { cmd({ do: 'v163_wallboard_write', text: wallInput }); setWallInput(''); }}>Написать</button></div>
              </> : <>
                <h4>Сказать в сон</h4>
                <div className="plainrow"><input className="plaininput" value={micInput} onChange={e => setMicInput(e.target.value)} placeholder="Вас услышат из лагерных громкоговорителей…" /><button className="pbtn" onClick={() => { cmd({ do: 'v163_mic_say', text: micInput }); setMicInput(''); }}>Сказать</button></div>
                {d.wallboardFeed.length > 0 && <p className="legnote">Из сна пишут: {d.wallboardFeed.map(m => `${m.who}: «${m.text}»`).join('; ')}</p>}
                <h4>Генератор{d.glitchActive ? ': сбой, чините все три узла' : ''}</h4>
                {['Первый узел', 'Второй узел', 'Третий узел'].map((lbl, idx) => row(lbl, lbl, 'Держит капсулы под током', d.glitchNodes[idx], act('Починить', { do: 'v163_glitch_node', node: idx as 0 | 1 | 2 })))}
                {!d.glitchActive && <div className="plainrow"><div><b>Устроить сбой</b><small>Сон задрожит, и спящие начнут догадываться</small></div>{act('Отключить', { do: 'v163_trigger_glitch' })}</div>}
                <h4>Чем всё закончить</h4>
                {VAULT_163.endings.map(end => row(end.id, end.title, `${end.how}. ${end.worldEffect}`, v.flags.v163_outcome === end.id, act('Выбрать', { do: 'v163_ending', ending: end.id })))}
              </>}
            </div>
            {v.note && <div className="legnote">{v.note}</div>}
            <div className="legfoot"><button className="pbtn" onClick={() => cmd({ do: 'open_hub', vault: '163' })}>Назад к убежищу</button><button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>Закрыть · Esc</button></div>
          </div>
        </div>
      </>
    );
  }

  // ——— 7) Универсальный хаб убежища (vault_hub): быстрый доступ ко всем терминалам, сейфам, контейнерам и заданиям ———
  const vid = panel.vault;
  const entrance = VAULT_ENTRANCES[vid];
  const terms = VAULT_TERMINALS.filter(t => t.vault === vid);
  const safes = VAULT_SAFES.filter(s => s.vault === vid);
  const containers = VAULT_CONTAINERS.filter(c => c.vault === vid);
  const quests = VAULT_QUESTS.filter(q => q.vault === vid);

  const st = (id: string) => v.quests[id]?.status, now = quests.find(q => st(q.id) === 'active') ?? quests.find(q => st(q.id) !== 'done'), later = quests.filter(q => q !== now), inWorld = vid === '156' || vid === '189';
  // замки и ящики — один список: что это, что нужно, чтобы открыть, и готово ли
  const things = inWorld ? [] : [
    ...terms.map(t => ({ id: t.id, name: t.name, need: `нужен пароль или Наука ${t.scienceReq}`, done: v.unlockedTerminals.includes(t.id), verb: v.unlockedTerminals.includes(t.id) ? 'Читать' : 'Включить', go: () => cmd({ do: 'open_terminal', id: t.id }) })),
    ...safes.map(x => ({ id: x.id, name: x.name, need: `нужен код или Взлом ${x.lockpickReq}`, done: v.unlockedSafes.includes(x.id), verb: 'Вскрыть', go: () => cmd({ do: 'open_safe', id: x.id }) })),
    ...containers.map(c => ({ id: c.id, name: c.name, need: `${c.kind === 'stash' ? `тайник: нужно ВОС ${c.perReq}` : 'не заперт'}${c.owner ? ` · хозяин: ${c.owner}` : ''}`, done: v.lootedContainers.includes(c.id), verb: 'Обыскать', go: () => cmd({ do: 'loot_container', id: c.id }) })),
  ];
  const lead = vid === '156' ? `Домофон шипит: «Убежище закрыто. Поверхность заражена. Расходитесь». ${v.flags.v156_found ? 'Люк в овраге за деревней ведёт в трубу под убежищем.' : 'Говорят, у Митрича в Сухом Ключе есть что рассказать про овраг.'}`
    : vid === '163' ? 'Под куполом старого лагеря стоят капсулы. Жители убежища спят в них и видят один общий сон. Во сне нет ни оружия, ни урона, зато можно поговорить со спящими и решить их судьбу.'
    : vid === '189' ? 'Ломбард «Чёт-Нечет» у метро: лестница вниз, касса, рамка досмотра. Автомат Судьбы, бега и сейфы — внутри.' : `${entrance.subtitle}. ${entrance.accessNote}`;

  return (
    <>
      <div className="hackwrap">
        <div className="legbox plain">
          <div className="leghead"><b>{entrance.title.toUpperCase()}</b><span>для уровня {entrance.minLevel}–{entrance.maxLevel}</span></div>
          <div className="legbody">
            <p className="lead">{lead}</p>
            {vid === '174' && <button className="pbtn main" onClick={() => cmd({ do: 'open_airlock174' })}>Подойти к шлюзу</button>}
            {vid === '163' && <button className="pbtn main" onClick={() => cmd({ do: 'open_dream163' })}>Подойти к капсулам сна</button>}
            {now && <><h4>Что делать сейчас</h4>
              <div className="plainrow"><div><b>{now.title}</b><small>{now.summary}</small>{st(now.id) === 'active' && <small>Шаг {Math.min(now.steps.length, v.quests[now.id].stage)} из {now.steps.length}: {now.steps[Math.max(0, Math.min(now.steps.length, v.quests[now.id].stage) - 1)]}</small>}</div>
                {(!inWorld || !v.quests[now.id]) && <button className="pbtn" onClick={() => cmd({ do: st(now.id) === 'active' ? 'quest_advance' : 'quest_start', questId: now.id })}>{st(now.id) === 'active' ? 'Шаг сделан' : 'Взяться'}</button>}</div></>}
            {things.length > 0 && <><h4>Что здесь можно открыть</h4>{things.map(t => <div key={t.id} className={`plainrow${t.done && t.verb !== 'Читать' ? ' off' : ''}`}><div><b>{t.name}</b><small>{t.done ? 'открыто' : t.need}</small></div>{t.done && t.verb !== 'Читать' ? <em>готово</em> : <button className="pbtn" onClick={t.go}>{t.verb}</button>}</div>)}</>}
            {later.length > 0 && <><h4>Другие дела</h4>{later.map(q => <div key={q.id} className={`plainrow${st(q.id) === 'done' ? ' off' : ''}`}><div><b>{q.title}</b><small>{q.summary}</small></div>{st(q.id) === 'done' ? <em>сделано</em> : (!inWorld || !v.quests[q.id]) && <button className="pbtn" onClick={() => cmd({ do: st(q.id) === 'active' ? 'quest_advance' : 'quest_start', questId: q.id })}>{st(q.id) === 'active' ? 'Шаг сделан' : 'Взяться'}</button>}</div>)}</>}
          </div>
          {v.note && <div className="legnote">{v.note}</div>}
          <div className="legfoot"><span /><button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>Закрыть · Esc</button></div>
        </div>
      </div>
    </>
  );
}
