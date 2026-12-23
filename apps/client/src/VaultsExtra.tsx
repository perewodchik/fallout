// Визуал и интерфейс 4 убежищ «Купол-Строя» (156, 174, 189, 163; Убежище 67 не затрагивается):
// 1) VaultsSurface3D() — многодетальные процедурные 3D-модели входов на поверхности (оголовок 156 с радиоантенной,
//    скала Тишь 174 с механическим табло-счётчиком и двумя кабинами шлюза, метро-павильон 189 с неоном и Автоматом Судьбы,
//    полуразрушенный купол лагеря «Утро» 163 со стеклянными капсулами сна внутри).
// 2) VaultsHud() — универсальные CRT-окна для терминалов с паролями, сейфов «код или Взлом», панелей шлюза 174,
//    Автомата Судьбы и тараканьих бегов 189, капсулы сна 163 с тёплым фильтром «слайд-плёнки» и переключателем реальность/сон.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { levelAt, terrainAt } from '@db/shared';
import { net } from './net';
import { meterBox, pbr } from './pbr';
import { sfx } from './sfx';
import { useUI } from './store';
import { Camp163 } from './Camp163';
import { Inst, Sign } from './Surface';
import { MP } from './Vault';
import { PAL } from './style/palette';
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

/** Как настроен Автомат Судьбы — словами, а не кодом из данных */
const V189_RULE: Record<string, string> = { rigged_spades: 'ПИКИ В ПОЧЁТЕ', fair: 'ПО-ЧЕСТНОМУ', fair_quiet: 'ПО-ЧЕСТНОМУ', rigged_band: 'ДРУЗЬЯ ДОМА', stolen: 'АВТОМАТ УВЕЗЁН' };
export function setVaultsState(v: MsgVaults) {
  cachedVaults = v;
  for (const fn of vaultListeners) fn(v);
}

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
  const concrete = useMemo(() => pbr('cracked_concrete_wall', 3, { proj: true, color: PAL.concrete, soft: 0.45 }), []);
  const tealMetal = useMemo(() => std({ color: th.primary, metalness: 0.45, roughness: 0.55 }), [th.primary]);
  const orangeTrim = useMemo(() => std({ color: th.accent, metalness: 0.3, roughness: 0.45 }), [th.accent]);
  const iron = useMemo(() => std({ color: '#31393d', metalness: 0.72, roughness: 0.5 }), []);
  const rock = useMemo(() => pbr('gravelly_sand', 3, { proj: true, color: PAL.sand }), []);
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
      {/* Насыпь за оголовком: земля поверх коробок столкновения (первые две — холм и его плечи) */}
      <EarthBank boxes={e.boxes.slice(0, 2)} mat={rock} />
      <Inst name="shrub_02" list={BANK156} /><Inst name="namaqualand_boulder_02" list={STONES156} />
      {/* Основной бетонный оголовок 156 у холма Сухого Ключа */}
      <group position={[e.x, 0, e.z]}>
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

      {/* Тайный люк смотрителя: утоплен в промоину под кустами, вывески нет — его ищут по следам. Кабель, окурки, банка из-под кофе, ящик обмена */}
      <EarthBank boxes={HATCH_BERM} mat={rock} soft />
      <group position={[hatch.x, terrainAt(hatch.x, hatch.z), hatch.z]}>
        <mesh position-y={0.05} material={iron} receiveShadow><cylinderGeometry args={[0.72, 0.78, 0.14, 20]} /></mesh>
        <mesh position-y={0.14} rotation-x={Math.PI / 2} material={M156.rust}><torusGeometry args={[0.6, 0.035, 8, 24]} /></mesh>
        <mesh position={[0.24, 0.17, 0]} rotation-x={Math.PI / 2} material={M156.rust}><torusGeometry args={[0.13, 0.025, 8, 16]} /></mesh>
        <mesh position={[-0.98, 0.5, -0.86]} material={iron}><cylinderGeometry args={[0.045, 0.055, 1, 8]} /></mesh>
        <mesh position={[-0.98, 1.02, -0.8]} material={iron}><boxGeometry args={[0.13, 0.13, 0.24]} /></mesh>
        {[0, 1, 2, 3, 4].map(i => <mesh key={i} position={[-0.6 + i * 1.02, 0.03, -1.2 - i * 1.18]} rotation={[Math.PI / 2, 0, -0.71 + (i % 2 ? 0.2 : -0.16)]} material={M156.black}><cylinderGeometry args={[0.022, 0.022, 1.66, 6]} /></mesh>)}
        {[[1.02, 0.5], [1.12, 0.38], [0.94, 0.66], [1.2, 0.56], [1.05, 0.24]].map(([x, z], i) => <mesh key={i} position={[x, 0.03, z]} rotation={[Math.PI / 2, 0, i * 1.3]} material={M156.cream}><cylinderGeometry args={[0.012, 0.012, 0.06, 6]} /></mesh>)}
        <mesh position={[1.3, 0.07, 0.3]} material={M156.bronze} castShadow><cylinderGeometry args={[0.06, 0.06, 0.13, 12]} /></mesh>
      </group>
      <Inst name="old_military_crate" list={CRATE156} /><Inst name="shrub_02" list={HATCH_BUSH} /><Inst name="wild_rooibos_bush" list={HATCH_ROOI} />
    </group>
  );
}
/** Мелочи у входов; списки стоят вне компонентов — Inst строит инстансы заново при каждом новом массиве */
const M156 = { get rust() { return MP().rust; }, get black() { return MP().black; }, get cream() { return MP().cream; }, get bronze() { return MP().bronze; } };
const BANK156: InstAt[] = [[367.6, 703.2, 0.4, 1], [380.6, 704, 2, 1.1], [371.6, 701.9, 1.3, 0.9], [377, 701.7, 3.1, 1.15], [381, 707.2, 4.2, 0.8]];
const STONES156: InstAt[] = [[367.7, 706.8, 0.8, 0.5], [380.7, 705.6, 2.2, 0.55], [374.4, 701.8, 4, 0.6]];
const HATCH = VAULT_ENTRANCES['156'].altEntrance!, HATCH_BERM = [{ x: HATCH.x - 0.4, z: HATCH.z - 2, w: 4.4, d: 1, h: 0.5 }, { x: HATCH.x - 2, z: HATCH.z - 0.2, w: 1, d: 3.6, h: 0.42 }];
const HATCH_BUSH: InstAt[] = [[HATCH.x - 1.7, HATCH.z + 1.1, 0.3, 1.8], [HATCH.x - 1.6, HATCH.z - 1.4, 1.9, 2], [HATCH.x + 0.3, HATCH.z - 1.7, 3, 1.9], [HATCH.x + 1.8, HATCH.z - 1.3, 4.4, 1.7]], HATCH_ROOI: InstAt[] = [[HATCH.x - 0.4, HATCH.z + 1.6, 0.9, 1.5], [HATCH.x - 2, HATCH.z - 0.2, 2.4, 1.7], [HATCH.x + 1.1, HATCH.z - 1.9, 1.4, 1.6], [HATCH.x + 1.9, HATCH.z - 0.5, 5, 1.3]];
const CRATE156: InstAt[] = [[HATCH.x - 1.35, HATCH.z + 0.1, 1.45, 0.8]];
// скала — внутри своих коробок столкновения, но за дверью отступает: откос не должен закрыть портал, плечи встают по бокам
const [CORE174, ARMS174] = VAULT_ENTRANCES['174'].boxes, ROCK174 = [{ ...CORE174, z: CORE174.z - 0.4, d: CORE174.d - 0.8 }, ...[-1, 1].map(k => ({ ...ARMS174, x: ARMS174.x + k * (ARMS174.w / 2 - 1.9), w: 3.6 }))];
const CLIFF174: InstAt[] = [[549, 797.6, 0.6, 0.8], [561.2, 797.4, 2.4, 0.75], [547.6, 794.6, 1.4, 1]];
const LANE189 = Array.from({ length: 9 }, (_, i) => [1112 + Math.sin(i * 0.9) * 0.22, 880.2 + i * 1.15, Math.sin(i * 2.3) * 0.12, 1.5 - (i % 3) * 0.14] as const);
const BIN189: InstAt[] = [[1108.4, 879.6, 0.4, 1]], CRATES189: InstAt[] = [[1107.2, 878.7, 0.2, 0.9], [1107.3, 877.6, 1.7, 0.8]], TYRE189: InstAt[] = [[1117.8, 877.9, 0.3, 1]], PLANT189: InstAt[] = [[1110.5, 879.15, 0, 0.8], [1113.5, 879.15, 2, 0.8]];
type InstAt = [number, number, number?, number?, number?];
/** Земляной вал или скала поверх коробок столкновения: высота в каждой точке — от самих коробок, поэтому вид с ними не расходится.
 *  Откос начинается у самого края коробки и набирает высоту внутри неё; soft — низкий бугор без коробки, через него перешагивают */
export function EarthBank({ boxes, mat, soft = false }: { boxes: { x: number; z: number; w: number; d: number; h: number }[]; mat: THREE.Material; soft?: boolean }) {
  const geo = useMemo(() => {
    const m = 1.4, x0 = Math.min(...boxes.map(b => b.x - b.w / 2)) - m, x1 = Math.max(...boxes.map(b => b.x + b.w / 2)) + m, z0 = Math.min(...boxes.map(b => b.z - b.d / 2)) - m, z1 = Math.max(...boxes.map(b => b.z + b.d / 2)) + m;
    const nx = Math.ceil((x1 - x0) / 0.3), nz = Math.ceil((z1 - z0) / 0.3), pos: number[] = [], idx: number[] = [], lump = (x: number, z: number) => Math.sin(x * 1.7 + z * 0.6) * 0.5 + Math.sin(z * 2.3 - x * 0.9) * 0.3 + Math.sin(x * 4.1 + z * 3.7) * 0.2;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, n = lump(x, z); let y = 0;
      for (const b of boxes) { const inn = Math.min(b.w / 2 - Math.abs(x - b.x), b.d / 2 - Math.abs(z - b.z)); y = Math.max(y, b.h * THREE.MathUtils.smoothstep(inn + n * (soft ? 0.22 : 0.08), soft ? -0.7 : -0.18, soft ? 0.5 : 0.75) * (0.93 + n * 0.09)); }
      pos.push(x, terrainAt(x, z) - 0.12 + y, z); if (i < nx && j < nz) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(pos.flatMap((_, i) => i % 3 ? [] : [pos[i] / 3, pos[i + 2] / 3]), 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }, [boxes, soft]);
  return <mesh geometry={geo} material={mat} castShadow receiveShadow />;
}

function Vault174Entrance3D({ daysLeft, open, cabins }: { daysLeft: number; open: boolean; cabins: [string | null, string | null] }) {
  const e = VAULT_ENTRANCES['174'];
  const th = VAULT_THEMES['174'];
  const rock = useMemo(() => pbr('rock_boulder_dry', 3, { proj: true, color: PAL.concrete }), []);
  const mp = MP();
  const steel = mp.teal, darkSteel = mp.rib, glass = mp.glass, hazard = mp.hazard, redLamp = mp.lampR, greenLamp = mp.lampG;
  const doorTex = useMemo(() => makeGearDoorTex('174', th.secondary, open ? PAL.neonTeal : th.accent), [th.secondary, th.accent, open]);
  const counterTex = useMemo(() => makeCounterTex(daysLeft, open), [daysLeft, open]);

  return (
    <group position={[e.x, 0, e.z]}>
      {/* Скала Тишь и бетонный козырёк */}
      <group position={[-e.x, 0, -e.z]}><EarthBank boxes={ROCK174} mat={rock} /><Inst name="namaqualand_boulder_05" list={CLIFF174} /></group>
      <mesh position={[0, 2.6, -1.98]} material={mp.slab} castShadow receiveShadow><boxGeometry args={[6.6, 5.2, 0.4]} /></mesh>
      <mesh position={[0, 5.2, -1.2]} material={steel} castShadow><boxGeometry args={[9.2, 0.7, 4.2]} /></mesh>
      {/* Огромное табло-счётчик с механическими цифрами над входом */}
      <group position={[0, 6.45, -0.4]}>
        <mesh material={darkSteel} castShadow><boxGeometry args={[6.4, 2.45, 0.7]} /></mesh>
        <mesh position={[0, 0, 0.37]}>
          <planeGeometry args={[5.9, 2.15]} />
          <meshStandardMaterial map={counterTex} emissiveMap={counterTex} emissive={open ? PAL.neonTeal : PAL.danger} emissiveIntensity={0.9} roughness={0.35} />
        </mesh>
        {/* Красные лампы-маяки по углам табло */}
        {[-3.0, 3.0].map((lx, i) => (
          <mesh key={i} position={[lx, 1.0, 0.36]} material={open ? greenLamp : redLamp}><sphereGeometry args={[0.16, 10, 10]} /></mesh>
        ))}
      </group>
      {/* Гермодверь 174 */}
      <mesh position={[open ? 1.8 : 0, 2.15, -1.85]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[1.95, 1.95, 0.42, 24]} />
        <meshStandardMaterial map={doorTex} metalness={0.52} roughness={0.45} />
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
            <Sign text={idx === 0 ? 'КАБИНА А' : 'КАБИНА Б'} sub={occupied ? 'ЗАНЯТО' : 'ДЕЗАКТИВАЦИЯ'} pos={[0, 3.45, 0.8]} w={2.2} color={occupied ? PAL.neonTeal : PAL.neonRed} />
          </group>
        );
      })}
      {/* Остановка «ПОСАДКА ПО СПИСКАМ»: навес со скамьёй и опорами в землю */}
      <group position={[-8.6, 0, 6.4]}>
        <mesh position={[0, 2.25, 0]} material={steel} castShadow><boxGeometry args={[3.6, 0.14, 1.5]} /></mesh>
        <mesh position={[0, 1.15, -0.68]} material={darkSteel}><boxGeometry args={[3.4, 2.1, 0.08]} /></mesh>
        <mesh position={[0, 0.5, -0.25]} material={mp.wood}><boxGeometry args={[2.8, 0.08, 0.44]} /></mesh>
        {[-1.2, 1.2].map(bx => <mesh key={bx} position={[bx, 0.25, -0.25]} material={darkSteel}><boxGeometry args={[0.08, 0.5, 0.36]} /></mesh>)}
        {[-1.65, 1.65].map(px => <mesh key={px} position={[px, 1.12, 0.56]} material={darkSteel}><boxGeometry args={[0.12, 2.24, 0.12]} /></mesh>)}
        <Sign text="УБЕЖИЩЕ 174" sub="ПОСАДКА ПО СПИСКАМ" pos={[0, 2.64, 0.2]} w={3.4} color={PAL.lampPool} />
      </group>
    </group>
  );
}

function Vault189Entrance3D({ automatState }: { automatState: string }) {
  const e = VAULT_ENTRANCES['189'];
  const drumRef = useRef<THREE.Group>(null);
  const neonRef = useRef<THREE.MeshStandardMaterial>(null);

  const mp = MP();
  const emerald = mp.emerald, burgundy = mp.wine, gold = mp.gold, glass = mp.glass, diceWhite = mp.cream, diceDot = mp.black;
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

  const slab = useMemo(() => pbr('concrete_panel', 2, { proj: true, color: PAL.concrete }), []);
  const ballMats = [mp.gold, mp.lampG, mp.red, mp.cream, mp.lampB, mp.amber];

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
      {/* двойная дверь ломбарда: рама, створки со стеклом и ручками, крыльцо, лампа под козырьком */}
      {[-1.02, 1.02].map(x => <mesh key={x} position={[x, 1.32, -0.6]} material={gold}><boxGeometry args={[0.14, 2.64, 0.12]} /></mesh>)}
      <mesh position={[0, 2.62, -0.6]} material={gold}><boxGeometry args={[2.18, 0.14, 0.12]} /></mesh>
      {[-1, 1].map(s => <group key={s} position={[s * 0.48, 1.34, -0.6]}>
        <mesh material={emerald}><boxGeometry args={[0.93, 2.36, 0.07]} /></mesh>
        <mesh position={[0, 0.42, 0.045]} material={diceDot}><boxGeometry args={[0.62, 1.1, 0.02]} /></mesh>
        <mesh position={[0, 0.42, 0.06]} material={gold}><boxGeometry args={[0.66, 0.05, 0.02]} /></mesh>
        <mesh position={[-s * 0.36, -0.22, 0.09]} material={gold}><boxGeometry args={[0.05, 0.42, 0.06]} /></mesh>
      </group>)}
      <mesh position={[0, 0.07, 0.15]} material={mp.rib} receiveShadow><boxGeometry args={[3.4, 0.14, 1.5]} /></mesh>
      <mesh position={[0, 3.1, -0.42]} material={mp.amber}><sphereGeometry args={[0.13, 12, 8]} /></mesh>
      {/* дорожка из плит к порогу, урна, ящики с пустой тарой, кадки: сюда ходят */}
      <group position={[-e.x, 0, -e.z]}>
        {LANE189.map(([x, z, yaw, w], i) => <mesh key={i} position={[x, terrainAt(x, z) + 0.012, z]} rotation-y={yaw} material={slab} receiveShadow><boxGeometry args={[w, 0.07, 0.98]} /></mesh>)}
        <Inst name="metal_trash_can" list={BIN189} /><Inst name="old_military_crate" list={CRATES189} /><Inst name="old_tyre" list={TYRE189} /><Inst name="potted_plant_02" list={PLANT189} />
      </group>
      {/* Неоновая вывеска «ЧЁТ-НЕЧЕТ» */}
      <group position={[0, 5.65, -0.4]}>
        <mesh material={burgundy} castShadow><boxGeometry args={[6.4, 2.0, 0.45]} /></mesh>
        <mesh position={[0, 0, 0.25]}>
          <planeGeometry args={[6.0, 1.75]} />
          <meshStandardMaterial ref={neonRef} map={neonTex} emissiveMap={neonTex} emissive={PAL.vaultYellow} emissiveIntensity={1.25} />
        </mesh>
      </group>
      {/* Огромные игральные кости (1 и 6) по бокам входа */}
      {([-2.7, 2.7] as const).map((dx, i) => (
        <group key={i} position={[dx, 0.58, 0.55]} rotation-y={i === 0 ? 0.28 : -0.32}>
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
      {/* Автомат Судьбы (ар-деко киоск с цоколем, колоннами, крутящимся лото-барабаном, лотком и рычагом) */}
      <group position={[4.6, 0, 2.2]} rotation-y={-0.35}>
        <mesh position-y={0.09} material={mp.dark} receiveShadow><boxGeometry args={[1.92, 0.18, 1.48]} /></mesh>
        <mesh position-y={0.86} material={burgundy} castShadow><boxGeometry args={[1.65, 1.42, 1.24]} /></mesh>
        {/* латунные угловые стойки и лоток выдачи жетонов */}
        {[[-0.78, -0.58], [0.78, -0.58], [-0.78, 0.58], [0.78, 0.58]].map(([px, pz], k) => (
          <mesh key={k} position={[px, 1.26, pz]} material={gold}><cylinderGeometry args={[0.06, 0.07, 2.32, 8]} /></mesh>
        ))}
        <mesh position={[0, 0.52, 0.66]} material={mp.steel}><boxGeometry args={[0.92, 0.22, 0.18]} /></mesh>
        <mesh position={[0, 0.55, 0.72]} material={mp.black}><boxGeometry args={[0.78, 0.12, 0.1]} /></mesh>
        {/* ступенчатая ар-деко корона */}
        <mesh position-y={2.48} material={gold} castShadow><boxGeometry args={[1.82, 0.22, 1.38]} /></mesh>
        <mesh position-y={2.7} material={emerald} castShadow><boxGeometry args={[1.36, 0.22, 1.02]} /></mesh>
        <mesh position-y={2.86} material={gold}><cylinderGeometry args={[0.1, 0.22, 0.14, 10]} /></mesh>
        {/* Витрина лото-барабана */}
        <mesh position={[0, 1.98, 0]} material={glass}><boxGeometry args={[1.42, 0.88, 1.04]} /></mesh>
        {automatState !== 'stolen' && (
          <group ref={drumRef} position={[0, 1.98, 0]}>
            <mesh rotation-x={Math.PI / 2} material={gold}><torusGeometry args={[0.36, 0.032, 8, 18]} /></mesh>
            <mesh rotation-y={Math.PI / 2} material={gold}><torusGeometry args={[0.36, 0.025, 8, 18]} /></mesh>
            <mesh rotation-z={Math.PI / 2} material={mp.bronze}><cylinderGeometry args={[0.04, 0.04, 0.86, 8]} /></mesh>
            {ballMats.map((bm, idx) => {
              const a = (idx / ballMats.length) * Math.PI * 2;
              return (
                <mesh key={idx} position={[Math.cos(a) * 0.21, Math.sin(a) * 0.21, ((idx % 2) - 0.5) * 0.2]} material={bm}>
                  <sphereGeometry args={[0.08, 8, 8]} />
                </mesh>
              );
            })}
          </group>
        )}
        {/* Рычаг «ТЯНУТЬ» */}
        <mesh position={[0.88, 1.15, 0]} rotation-z={Math.PI / 2} material={gold}><cylinderGeometry args={[0.09, 0.09, 0.14, 10]} /></mesh>
        <mesh position={[1.0, 1.55, 0]} rotation-z={-0.28} material={mp.steel}><cylinderGeometry args={[0.038, 0.038, 0.88, 8]} /></mesh>
        <mesh position={[1.14, 1.98, 0]} material={mp.red}><sphereGeometry args={[0.125, 10, 10]} /></mesh>
        <Sign text="АВТОМАТ СУДЬБЫ" sub={automatState === 'stolen' ? 'ПОХИЩЕН' : 'ЖРЕБИЙ ДНЯ 08:00'} pos={[0, 3.25, 0.2]} w={2.6} color={PAL.vaultYellow} />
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
/** Уровень, на котором игрок (перерисовка только при смене) */
function useLevel() { const [l, set] = useState(() => levelAt(net.me.x)); useEffect(() => { const t = setInterval(() => set(levelAt(net.me.x)), 300); return () => clearInterval(t); }, []); return l; }
export function VaultsHud({ state, onCmd }: { state?: MsgVaults | null; onCmd?: (cmd: VaultClientCmd) => void } = {}) {
  const v = useVaultsState(state);
  const cmd = onCmd ?? sendVaultCmd;

  const [pwdInput, setPwdInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [micInput, setMicInput] = useState('');
  const [wallInput, setWallInput] = useState('');
  const [betRunner, setBetRunner] = useState(1);
  const [betChips, setBetChips] = useState(20);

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

  // слова убежища без открытого окна: строка внизу экрана, как у браслета
  const lastNote = useRef(''), note = v?.note ?? '', bare = !panel;
  useEffect(() => {
    if (!note || note === lastNote.current) { if (!note) lastNote.current = ''; return; } lastNote.current = note; if (!bare) return;
    useUI.getState().set({ note }); const t = setTimeout(() => { if (useUI.getState().note === note) useUI.getState().set({ note: '' }); }, 6000); return () => clearTimeout(t);
  }, [note, bare]);
  // Убежище 163: «Путёвка» — что делать дальше. Видна и во сне, и в самом убежище
  const lv = useLevel(), d163 = v?.v163, dreamOverlay = v && d163 && (lv === 8 || lv === 9) ? <>
    {lv === 9 && <div className={`dreamtint${d163.stress >= 2 ? ' bad' : ''}`} />}
    <div className={`ticket${lv === 9 ? '' : ' real'}`}>
      <b>{lv === 9 ? 'Путёвка. Лагерь «Утро»' : 'Убежище 163'}</b>
      <small>{lv === 9 ? `15 июня, ${d163.scheduleSlot.toLowerCase()}. ${d163.dutyName ? `Дежурит ${d163.dutyName}` : 'Дежурного нет'}` : d163.dreamers.length ? `Спят: ${d163.dreamers.map(x => x.name).join(', ')}` : 'Чтобы попасть в лагерь, лягте в свободную капсулу: дальний правый ряд'}</small>
      <ul>{d163.todo.map(t => <li key={t}>{t}</li>)}</ul>
    </div>
  </> : null;

  if (!v || !panel) return dreamOverlay;

  const theme = VAULT_THEMES[panel.vault];
  const crtBoxStyle: React.CSSProperties = {
    borderColor: theme.crtColor,
    boxShadow: `0 0 28px ${theme.crtColor}33, inset 0 0 22px rgba(0,0,0,0.65)`,
    maxWidth: 880,
    width: 'calc(92vw / var(--ui, 1))',
    maxHeight: 'calc(86vh / var(--ui, 1))',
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
              <b>УБЕЖИЩЕ 174 · КАРАНТИННЫЙ ШЛЮЗ</b>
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
              <p className="lead">{a.airlockCleared ? 'Допуск получен. Закройте окно и нажмите E у гермодвери: она пустит внутрь.' : 'Пара за парой: вдвоём встаньте в обе кабины, одному хватит любой. Если фон выше 50 рад, включите ледяной душ и зайдите ещё раз.'}</p>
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
              <span>РЕЖИМ: {V189_RULE[String(v.flags.v189_automat ?? 'rigged_spades')] ?? 'НЕИЗВЕСТЕН'}</span>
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

  // ——— 6) Убежище 163: пульт (наяву) и стенгазета (во сне) — две стороны одной связи ———
  if (panel.kind === 'dream163') {
    const d = v.v163, send = () => { const text = (d.inDream ? wallInput : micInput).trim(); if (!text) return; cmd({ do: d.inDream ? 'v163_wallboard_write' : 'v163_mic_say', text }); if (d.inDream) setWallInput(''); else setMicInput(''); sfx('ui'); };
    const feed = d.inDream ? d.micFeed : d.wallboardFeed;
    return (
      <div className="hackwrap">
        <div className="legbox plain">
          <div className="leghead"><b>{d.inDream ? 'СТЕНГАЗЕТА «НАША СМЕНА»' : 'ПУЛЬТ ЛАГЕРЯ «УТРО»'}</b><span>помогли {d.helpedGuests.length} из 12</span></div>
          <div className="legbody">
            <p className="lead">{d.inDream ? 'Всё, что вы напишете мелом, увидит на мониторах тот, кто стоит у пульта.' : 'Микрофон включён в лагерные громкоговорители. Вас услышат те, кто сейчас спит.'}</p>
            <div className="plainrow"><input className="plaininput" autoFocus value={d.inDream ? wallInput : micInput} onChange={e => (d.inDream ? setWallInput : setMicInput)(e.target.value)} onKeyDown={e => { e.stopPropagation(); if (e.key === 'Enter') send(); if (e.key === 'Escape') cmd({ do: 'close_panel' }); }} placeholder={d.inDream ? 'Строка в стенгазету' : 'Что сказать в лагерь'} /><button className="pbtn main" onClick={send}>{d.inDream ? 'Написать' : 'Сказать'}</button></div>
            <h4>{d.inDream ? 'Слышно из громкоговорителя' : 'На мониторе стенгазеты'}</h4>
            {feed.length ? feed.map((m, i) => <p key={i} className="legsub">{m.who}: «{m.text}»</p>) : <p className="legsub">Пока тихо.</p>}
            {!d.inDream && <><h4>Что видно на мониторах</h4><p className="legsub">Смена номер {d.shiftNum}, 15 июня. {d.dreamers.length ? `В лагере ваши: ${d.dreamers.map(x => x.name).join(', ')}.` : 'Ваших в лагере нет.'} {d.dutyName ? `Красная повязка сейчас: ${d.dutyName}.` : 'Красной повязки ни на ком нет.'}</p></>}
            <h4>Что дальше</h4>{d.todo.map(t => <p key={t} className="legsub">{t}</p>)}
          </div>
          <div className="legfoot"><span /><button className="pbtn" onClick={() => cmd({ do: 'close_panel' })}>Закрыть · Esc</button></div>
        </div>
      </div>
    );
  }

  // ——— 7) Универсальный хаб убежища (vault_hub): быстрый доступ ко всем терминалам, сейфам, контейнерам и заданиям ———
  const vid = panel.vault;
  const entrance = VAULT_ENTRANCES[vid];
  const terms = VAULT_TERMINALS.filter(t => t.vault === vid);
  const safes = VAULT_SAFES.filter(s => s.vault === vid);
  const containers = VAULT_CONTAINERS.filter(c => c.vault === vid);
  const quests = VAULT_QUESTS.filter(q => q.vault === vid);

  const st = (id: string) => v.quests[id]?.status, now = quests.find(q => st(q.id) === 'active') ?? quests.find(q => st(q.id) !== 'done'), later = quests.filter(q => q !== now), inWorld = true;
  // замки и ящики — один список: что это, что нужно, чтобы открыть, и готово ли
  const things = inWorld ? [] : [
    ...terms.map(t => ({ id: t.id, name: t.name, need: `нужен пароль или Наука ${t.scienceReq}`, done: v.unlockedTerminals.includes(t.id), verb: v.unlockedTerminals.includes(t.id) ? 'Читать' : 'Включить', go: () => cmd({ do: 'open_terminal', id: t.id }) })),
    ...safes.map(x => ({ id: x.id, name: x.name, need: `нужен код или Взлом ${x.lockpickReq}`, done: v.unlockedSafes.includes(x.id), verb: 'Вскрыть', go: () => cmd({ do: 'open_safe', id: x.id }) })),
    ...containers.map(c => ({ id: c.id, name: c.name, need: `${c.kind === 'stash' ? `тайник: нужно ВОС ${c.perReq}` : 'не заперт'}${c.owner ? ` · хозяин: ${c.owner}` : ''}`, done: v.lootedContainers.includes(c.id), verb: 'Обыскать', go: () => cmd({ do: 'loot_container', id: c.id }) })),
  ];
  const lead = vid === '156' ? `Домофон шипит: «Убежище закрыто. Поверхность заражена. Расходитесь». ${v.flags.v156_found ? 'Люк в овраге за деревней ведёт в трубу под убежищем.' : 'Говорят, у Митрича в Сухом Ключе есть что рассказать про овраг.'}`
    : vid === '174' ? (v.flags.v174_open ? 'Табло мигает «ЧИСТО». Пройдите кабины, и дверь впустит.' : v.flags.v174_hodok !== 'missing' ? 'Решётка шипит голосом доктора Сыча: «Пара за парой, в кабины. Потом поговорим».' : `Табло над дверью: ${v.v174.daysLeft} дн. Решётка шипит: «Счёт не окончен. Никого не впускаем». На остановке у двери сидит их ходок, Ефим.`)
    : vid === '189' ? 'Ломбард «Чёт-Нечет» у метро: лестница вниз, касса, рамка досмотра. Автомат Судьбы, бега и сейфы — внутри.' : `${entrance.subtitle}. ${entrance.accessNote}`;

  return (
    <>
      <div className="hackwrap">
        <div className="legbox plain">
          <div className="leghead"><b>{entrance.title.toUpperCase()}</b><span>для уровня {entrance.minLevel}–{entrance.maxLevel}</span></div>
          <div className="legbody">
            <p className="lead">{lead}</p>
            {vid === '174' && v.flags.v174_hodok !== 'missing' && <button className="pbtn main" onClick={() => cmd({ do: 'open_airlock174' })}>Подойти к шлюзу</button>}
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
