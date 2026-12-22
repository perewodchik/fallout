// «Изюминка» «Космоса» (баг #151): ракета в центре зала оживает.
//  • Каждые три игровых часа (три реальных минуты) — «Пуск»: на табло у пускового стола обратный отсчёт, сирена, из-под стола
//    бьёт пар и пламя, огни по кругу бегут, табло кричит «ПОЕХАЛИ!». Время пуска — по игровым часам, у обоих игроков одно.
//  • Сорвал кто-то общий джекпот «Спутника» — внеочередной пуск в его честь.
//  • По звёздному куполу медленно плывёт спутник с антеннами и мигает.
//  • Вечером (SHOW_TIME) Вету у эстрады высвечивает прожектор, перед ней — микрофон на стойке.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALLS, SHOW_TIME, hallAt, isBetween } from '@db/shared';
import type { MsgZavtraView } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { sfx, chime } from './sfx';
import { PAL } from './style/palette';
import { plain } from './CasinoBots';

const noRay = () => {}, PI = Math.PI, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
/** Пуск: каждые 180 игровых минут, 14 минут на всё (1 игровая минута = 1 с) */
export const LAUNCH_EVERY = 180, LAUNCH_LEN = 14;
/** Где пуск сейчас: 0..LAUNCH_LEN — идёт (0–5 отсчёт, 5–12 старт, 12–14 гаснет), иначе −1 */
export const launchPhase = (worldMin: number) => { const m = worldMin % LAUNCH_EVERY; return m < LAUNCH_LEN ? m : -1; };

export function CosmosShow() {
  const H = HALLS.cosmos, x = H.cx, smoke = useRef<THREE.Mesh[]>([]), flames = useRef<THREE.Mesh[]>([]), sat = useRef<THREE.Group>(null!), satLamp = useRef<THREE.MeshStandardMaterial>(null!);
  const st = useRef({ last: -1, said: -1, jack: 0, jackAt: -1e9 });
  const fog = useMemo(() => { const m = plain('white').clone(); m.transparent = true; m.opacity = 0.35; m.depthWrite = false; return m; }, []);
  const fire = useMemo(() => { const m = plain('amber').clone(); m.emissive.set(PAL.lampFire); m.emissiveIntensity = 3; m.transparent = true; m.opacity = 0.85; return m; }, []);
  const lamps = useMemo(() => { const m = plain('red').clone(); m.emissive.set(PAL.neonRed); return m; }, []);
  const beam = useMemo(() => { const m = plain('white').clone(); m.emissive.set(PAL.lampStage); m.emissiveIntensity = 1.2; m.transparent = true; m.opacity = 0.12; m.depthWrite = false; m.side = THREE.DoubleSide; return m; }, []), spot = useRef<THREE.Group>(null!);
  const board = useMemo(() => { const e = document.createElement('canvas'); e.width = 512; e.height = 128; const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return { g: e.getContext('2d')!, t, text: '' }; }, []);
  useFrame(({ clock }) => {
    if (hallAt(net.me.x)?.id !== 'cosmos') return;
    const now = clock.elapsedTime, s = st.current, v = net.zavtra as MsgZavtraView | null;
    // внеочередной пуск: кто-то сорвал джекпот на автомате «Космоса»
    const jack = Object.entries(v?.tables ?? {}).filter(([id, t]) => id.startsWith('zavtra_t_cosmos_slots') && t.jackpot).reduce((a, [, t]) => a + t.n, 0);
    if (jack !== s.jack) { if (s.jack !== 0 || jack > 0) s.jackAt = now + 3; s.jack = jack; }
    const world = launchPhase(net.worldTimeNow()), extra = now - s.jackAt, p = extra >= 0 && extra < LAUNCH_LEN ? extra : world, d = Math.hypot(net.me.x - x, net.me.z);
    // звук по фазам: сирена на отсчёте, пар и аккорд на «Поехали»
    const k = p < 0 ? -1 : p < 5 ? 0 : p < 12 ? 1 : 2; if (k !== s.said) { s.said = k; if (k === 0) sfx('siren', d, 0, 0.6); if (k === 1) { sfx('steam', d); [392, 523, 659, 784].forEach((hz, i) => setTimeout(() => chime(hz, d), i * 140)); } }
    const go = p >= 5 && p < 12 ? Math.min(1, (p - 5) / 0.8) * Math.min(1, (12 - p) / 1.5) : 0;
    smoke.current.forEach((m, i) => { if (!m) return; const a = i / smoke.current.length * PI * 2 + now * 0.2, r = 2.4 + go * (1.2 + (i % 3) * 0.6) + Math.sin(now * 2 + i) * 0.15; m.visible = go > 0.02; m.position.set(x + Math.sin(a) * r, 0.5 + go * (0.4 + (i % 4) * 0.25), Math.cos(a) * r); m.scale.setScalar(0.5 + go * (1.2 + (i % 2) * 0.5)); });
    flames.current.forEach((m, i) => { if (!m) return; m.visible = go > 0.05; m.scale.set(1, go * (0.8 + Math.sin(now * 30 + i * 2) * 0.25), 1); });
    lamps.emissiveIntensity = p < 0 ? 1.2 : p < 5 ? (Math.sin(now * 8) > 0 ? 4 : 0.3) : 2 + Math.sin(now * 20) * 1.5;
    // табло: отсчёт, «ПОЕХАЛИ!», а между пусками — сколько ждать
    const left = p < 0 ? LAUNCH_EVERY - (net.worldTimeNow() % LAUNCH_EVERY) : 0, text = p < 0 ? `ПУСК ЧЕРЕЗ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : p < 5 ? `${Math.ceil(5 - p)}…` : p < 12 ? (extra >= 0 && extra < LAUNCH_LEN ? 'ДЖЕКПОТ! ПОЕХАЛИ!' : 'ПОЕХАЛИ!') : 'СТАРТ ПРОШЁЛ';
    if (text !== board.text) { const g = board.g; board.text = text; g.fillStyle = 'black'; g.fillRect(0, 0, 512, 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${text.length > 12 ? 58 : 80}px ${FONT}`; g.fillStyle = p >= 0 && p < 12 ? PAL.neonRed : PAL.amber; g.shadowColor = g.fillStyle; g.shadowBlur = 18; g.fillText(text, 256, 68); board.t.needsUpdate = true; }
    spot.current.visible = isBetween(net.worldTimeNow(), ...SHOW_TIME); beam.opacity = 0.1 + Math.sin(now * 1.3) * 0.02;
    // спутник по куполу: круг за минуту, мигает
    const a = now * PI * 2 / 60; sat.current.position.set(x + Math.sin(a) * 13, 7.2, Math.cos(a) * 11); sat.current.rotation.y = -a; satLamp.current.emissiveIntensity = Math.sin(now * 6) > 0.7 ? 5 : 0.2;
  });
  return <group>
    {Array.from({ length: 14 }, (_, i) => <mesh key={i} ref={m => { if (m) smoke.current[i] = m; }} material={fog} visible={false} raycast={noRay}><sphereGeometry args={[0.6, 12, 8]} /></mesh>)}
    {Array.from({ length: 4 }, (_, i) => { const a = i * PI / 2 + PI / 4; return <mesh key={i} ref={m => { if (m) flames.current[i] = m; }} position={[x + Math.sin(a) * 1.75, 0.12, Math.cos(a) * 1.75]} material={fire} visible={false} raycast={noRay}><coneGeometry args={[0.22, 1.2, 10]} /></mesh>; })}
    {Array.from({ length: 16 }, (_, i) => { const a = i / 16 * PI * 2; return <mesh key={i} position={[x + Math.sin(a) * 2.42, 0.33, Math.cos(a) * 2.42]} material={lamps} raycast={noRay}><sphereGeometry args={[0.07, 8, 6]} /></mesh>; })}
    {/* табло пуска на стойке у края пускового стола, вполоборота к входу — ракету не закрывает */}
    <group position={[x - 1.95, 2.3, 1.25]} rotation-y={0.2}><mesh position={[0, -1.0, -0.05]} material={plain('steel')} raycast={noRay}><boxGeometry args={[0.08, 1.7, 0.08]} /></mesh><mesh material={plain('dark')} raycast={noRay}><boxGeometry args={[1.3, 0.38, 0.08]} /></mesh>
      <mesh position={[0, 0, 0.045]} raycast={noRay}><planeGeometry args={[1.22, 0.32]} /><meshStandardMaterial map={board.t} emissiveMap={board.t} emissive="white" emissiveIntensity={1.4} /></mesh></group>
    {/* вечерний номер Веты: микрофон на стойке и луч прожектора с купола */}
    <group position={[x + 4.95, 0, -10.15]}><mesh position={[0, 0.02, 0]} material={plain('dark')} raycast={noRay}><cylinderGeometry args={[0.14, 0.16, 0.04, 14]} /></mesh><mesh position={[0, 0.75, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.012, 0.012, 1.5, 6]} /></mesh>
      <mesh position={[0, 1.52, -0.04]} rotation-x={0.6} material={plain('black')} raycast={noRay}><capsuleGeometry args={[0.025, 0.07, 4, 8]} /></mesh></group>
    <group ref={spot} position={[x + 4.8, 0, -10.8]} visible={false}><mesh position={[0, 3.9, 0]} material={beam} raycast={noRay}><coneGeometry args={[0.9, 7.8, 24, 1, true]} /></mesh>
      <mesh position={[0, 0.02, 0]} rotation-x={-PI / 2} material={beam} raycast={noRay}><circleGeometry args={[0.9, 24]} /></mesh></group>
    <group ref={sat}>
      <mesh material={plain('steel')} raycast={noRay}><sphereGeometry args={[0.28, 16, 12]} /></mesh>
      {[0, 1, 2, 3].map(i => <mesh key={i} position={[-0.25, (i % 2 ? 1 : -1) * 0.1, (i > 1 ? 1 : -1) * 0.1]} rotation={[0, 0, PI / 2 + (i % 2 ? -0.25 : 0.25)]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.008, 0.008, 1.3, 4]} /></mesh>)}
      <mesh position={[0, 0.3, 0]} raycast={noRay}><sphereGeometry args={[0.05, 8, 6]} /><meshStandardMaterial ref={satLamp} color={PAL.neonRed} emissive={PAL.neonRed} /></mesh>
    </group>
  </group>;
}
