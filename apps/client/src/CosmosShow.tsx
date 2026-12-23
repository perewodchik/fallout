// «Изюминка» «Космоса» (баг #151): ракета в центре зала оживает.
//  • Каждые три игровых часа (три реальных минуты) — «Пуск»: на табло у пускового стола обратный отсчёт, сирена, из-под стола
//    бьёт пар и пламя, огни по кругу бегут, табло кричит «ПОЕХАЛИ!», с купола сыпется дождь золотых жетонов-конфетти и крутятся лучи!
//  • Сорвал кто-то общий джекпот «Спутника» — внеочередной пуск и конфетти-салют в его честь.
//  • Под звёздным куполом вокруг ракеты медленно вращается подвесная модель Солнечной системы (планетарий 50-х) и пролетает спутник.
//  • У ракеты — VIP-фотозона с аркой звёзд и шлемом космонавта; на стойке «Невесомости» светится фирменный коктейль.
//  • Вечером (SHOW_TIME) Вету у эстрады высвечивает прожектор, перед ней — микрофон на стойке.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALLS, SHOW_TIME, hallAt, isBetween } from '@db/shared';
import type { MsgZavtraView } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { sfx, chime } from './sfx';
import { PAL } from './style/palette';
import { plain } from './CasinoBots';
import { puff } from './Hills';

const noRay = () => {}, PI = Math.PI, TAU = PI * 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
/** Пуск: каждые 180 игровых минут, 14 минут на всё (1 игровая минута = 1 с) */
export const LAUNCH_EVERY = 180, LAUNCH_LEN = 14;
/** Где пуск сейчас: 0..LAUNCH_LEN — идёт (0–5 отсчёт, 5–12 старт, 12–14 гаснет), иначе −1 */
export const launchPhase = (worldMin: number) => { const m = worldMin % LAUNCH_EVERY; return m < LAUNCH_LEN ? m : -1; };

/** Планеты подвесного планетария под куполом вокруг ракеты: радиус орбиты, высота, размер, угловая скорость, цвет из палитры, кольцо */
const PLANETS: { r: number; y: number; size: number; speed: number; phase: number; color: string; ring?: boolean }[] = [
  { r: 5.2, y: 6.45, size: 0.24, speed: 0.42, phase: 0.3, color: PAL.sand },
  { r: 6.6, y: 6.7, size: 0.36, speed: 0.3, phase: 1.7, color: PAL.mustard },
  { r: 8.1, y: 6.55, size: 0.4, speed: 0.22, phase: 3.1, color: PAL.teal },
  { r: 9.6, y: 6.8, size: 0.32, speed: 0.17, phase: 4.5, color: PAL.coral },
  { r: 11.4, y: 6.6, size: 0.62, speed: 0.12, phase: 0.9, color: PAL.amber, ring: true },
  { r: 13.0, y: 6.85, size: 0.48, speed: 0.085, phase: 2.5, color: PAL.vaultBlue, ring: true },
];
const CONFETTI_N = 84;

export function CosmosShow() {
  const H = HALLS.cosmos, x = H.cx, smoke = useRef<THREE.Sprite[]>([]), flames = useRef<THREE.Mesh[]>([]), sat = useRef<THREE.Group>(null!), satLamp = useRef<THREE.MeshStandardMaterial>(null!);
  const planets = useRef<(THREE.Group | null)[]>([]), rays = useRef<THREE.Group>(null!), confetti = useRef<THREE.InstancedMesh>(null!);
  const st = useRef({ last: -1, said: -1, jack: 0, jackAt: -1e9 });
  const fog = useMemo(() => { return new THREE.SpriteMaterial({ map: puff(), color: PAL.cream, transparent: true, opacity: 0.5, depthWrite: false }); }, []);
  const fire = useMemo(() => { const m = plain('amber').clone(); m.emissive.set(PAL.lampFire); m.emissiveIntensity = 3; m.transparent = true; m.opacity = 0.85; return m; }, []);
  const lamps = useMemo(() => { const m = plain('red').clone(); m.emissive.set(PAL.neonRed); return m; }, []);
  const beam = useMemo(() => { const m = plain('white').clone(); m.emissive.set(PAL.lampStage); m.emissiveIntensity = 1.2; m.transparent = true; m.opacity = 0.12; m.depthWrite = false; m.side = THREE.DoubleSide; return m; }, []), spot = useRef<THREE.Group>(null!);
  const orbitMat = useMemo(() => { const m = plain('gold').clone(); m.emissive.set(PAL.amber); m.emissiveIntensity = 0.45; return m; }, []);
  const planetMats = useMemo(() => PLANETS.map(pl => { const m = plain('white').clone(); m.color.set(pl.color); m.emissive.set(pl.color); m.emissiveIntensity = 0.25; m.roughness = 0.45; return m; }), []);
  const cocktailMat = useMemo(() => { const m = plain('white').clone(); m.color.set(PAL.neonTeal); m.emissive.set(PAL.neonTeal); m.emissiveIntensity = 1.4; m.transparent = true; m.opacity = 0.82; m.roughness = 0.1; return m; }, []);
  const confettiData = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.085, 0.085, 0.014, 12);
    const m = plain('gold').clone(); m.emissive.set(PAL.amber); m.emissiveIntensity = 0.85; m.metalness = 0.85; m.roughness = 0.2;
    const seeds = Array.from({ length: CONFETTI_N }, (_, i) => ({
      a: (i * 2.39996) % TAU, r: 1.8 + ((i * 37) % 100) / 100 * 5.4, sp: 1.1 + ((i * 53) % 100) / 100 * 1.4, ph: ((i * 19) % 100) / 100,
    }));
    return { g, m, seeds, m4: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1) };
  }, []);
  const photoSign = useMemo(() => {
    const e = document.createElement('canvas'); e.width = 512; e.height = 128; const g = e.getContext('2d')!;
    g.fillStyle = PAL.navy; g.fillRect(0, 0, 512, 128); g.strokeStyle = PAL.vaultYellow; g.lineWidth = 6; g.strokeRect(8, 8, 496, 112);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = PAL.vaultYellow; g.font = `700 44px ${FONT}`; g.fillText('★ Я ПОКОРИЛ «КОСМОС» ★', 256, 48);
    g.fillStyle = PAL.neonTeal; g.font = `600 24px ${FONT}`; g.fillText('VIP-ПОДИУМ У РАКЕТЫ · ФОТО НА ПАМЯТЬ', 256, 92);
    const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  const board = useMemo(() => { const e = document.createElement('canvas'); e.width = 512; e.height = 128; const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return { g: e.getContext('2d')!, t, text: '' }; }, []);
  useEffect(() => () => { confettiData.g.dispose(); confettiData.m.dispose(); orbitMat.dispose(); cocktailMat.dispose(); planetMats.forEach(m => m.dispose()); photoSign.dispose(); }, [confettiData, orbitMat, cocktailMat, planetMats, photoSign]);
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
    smoke.current.forEach((m, i) => { if (!m) return; const a = i / smoke.current.length * PI * 2 + now * 0.2, r = 2.4 + go * (1.2 + (i % 3) * 0.6) + Math.sin(now * 2 + i) * 0.15; m.visible = go > 0.02; m.position.set(x + Math.sin(a) * r, 0.5 + go * (0.4 + (i % 4) * 0.25), Math.cos(a) * r); m.scale.setScalar(1.2 + go * (2 + (i % 2) * 0.8)); });
    flames.current.forEach((m, i) => { if (!m) return; m.visible = go > 0.05; m.scale.set(1, go * (0.8 + Math.sin(now * 30 + i * 2) * 0.25), 1); });
    lamps.emissiveIntensity = p < 0 ? 1.2 : p < 5 ? (Math.sin(now * 8) > 0 ? 4 : 0.3) : 2 + Math.sin(now * 20) * 1.5;
    // дождь из золотых жетонов-конфетти с купола и вращающиеся лучи прожекторов при пуске/джекпоте (#151)
    const cf = confetti.current;
    if (cf) {
      cf.visible = go > 0.03;
      if (cf.visible) {
        const { seeds, m4, q, e, v: vec, s: sc } = confettiData;
        for (let i = 0; i < CONFETTI_N; i++) {
          const sd = seeds[i], fall = (now * 0.22 * sd.sp + sd.ph) % 1;
          const yy = 7.6 - fall * 7.3, ang = sd.a + now * 0.55;
          vec.set(x + Math.cos(ang) * (sd.r + Math.sin(now * 2 + i) * 0.35), yy, Math.sin(ang) * (sd.r + Math.cos(now * 2 + i) * 0.35));
          q.setFromEuler(e.set(now * 5 + i, now * 3.5 + i * 0.7, now * 2.5));
          sc.setScalar(0.8 + go * 0.4);
          cf.setMatrixAt(i, m4.compose(vec, q, sc));
        }
        cf.instanceMatrix.needsUpdate = true;
      }
    }
    if (rays.current) { rays.current.visible = go > 0.05; rays.current.rotation.y = now * 1.35; }
    // табло: отсчёт, «ПОЕХАЛИ!», а между пусками — сколько ждать
    const left = p < 0 ? LAUNCH_EVERY - (net.worldTimeNow() % LAUNCH_EVERY) : 0, text = p < 0 ? `ПУСК ЧЕРЕЗ ${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}` : p < 5 ? `${Math.ceil(5 - p)}…` : p < 12 ? (extra >= 0 && extra < LAUNCH_LEN ? 'ДЖЕКПОТ! ПОЕХАЛИ!' : 'ПОЕХАЛИ!') : 'СТАРТ ПРОШЁЛ';
    if (text !== board.text) { const g = board.g; board.text = text; g.fillStyle = PAL.rustDark; g.fillRect(0, 0, 512, 128); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${text.length > 12 ? 58 : 80}px ${FONT}`; g.fillStyle = p >= 0 && p < 12 ? PAL.neonRed : PAL.amber; g.shadowColor = g.fillStyle; g.shadowBlur = 18; g.fillText(text, 256, 68); board.t.needsUpdate = true; }
    spot.current.visible = isBetween(net.worldTimeNow(), ...SHOW_TIME); beam.opacity = 0.1 + Math.sin(now * 1.3) * 0.02;
    // подвесной планетарий Солнечной системы: планеты плавно вращаются вокруг ракеты на своих орбитах (#151)
    PLANETS.forEach((pl, i) => {
      const grp = planets.current[i]; if (!grp) return;
      const ang = now * pl.speed + pl.phase;
      grp.position.set(x + Math.cos(ang) * pl.r, pl.y + Math.sin(now * 0.9 + i) * 0.08, Math.sin(ang) * pl.r);
      grp.rotation.y = now * 0.6 + i;
    });
    // спутник по куполу: круг за минуту, мигает
    const a = now * TAU / 60; sat.current.position.set(x + Math.sin(a) * 13, 7.2, Math.cos(a) * 11); sat.current.rotation.y = -a; satLamp.current.emissiveIntensity = Math.sin(now * 6) > 0.7 ? 5 : 0.2;
  });
  return <group>
    {Array.from({ length: 14 }, (_, i) => <sprite key={i} ref={m => { if (m) smoke.current[i] = m; }} material={fog} visible={false} raycast={noRay} />)}
    {Array.from({ length: 4 }, (_, i) => { const a = i * PI / 2 + PI / 4; return <mesh key={i} ref={m => { if (m) flames.current[i] = m; }} position={[x + Math.sin(a) * 1.75, 0.12, Math.cos(a) * 1.75]} material={fire} visible={false} raycast={noRay}><coneGeometry args={[0.22, 1.2, 10]} /></mesh>; })}
    {Array.from({ length: 16 }, (_, i) => { const a = i / 16 * TAU; return <mesh key={i} position={[x + Math.sin(a) * 2.42, 0.33, Math.cos(a) * 2.42]} material={lamps} raycast={noRay}><sphereGeometry args={[0.07, 8, 6]} /></mesh>; })}
    {/* дождь из золотых жетонов-конфетти и вращающиеся лучи прожекторов при пуске/джекпоте (#151) */}
    <instancedMesh ref={confetti} args={[confettiData.g, confettiData.m, CONFETTI_N]} visible={false} raycast={noRay} frustumCulled={false} />
    <group ref={rays} position={[x, 0.35, 0]} visible={false}>
      {[-1, 1].map(s => <mesh key={s} position={[s * 2.4, 3.8, 0]} rotation-z={s * 0.38} material={beam} raycast={noRay}><coneGeometry args={[1.35, 8.2, 20, 1, true]} /></mesh>)}
    </group>
    {/* подвесной планетарий Солнечной системы под звёздным куполом (#151) */}
    {PLANETS.map((pl, i) => (
      <group key={`orb${i}`}>
        <mesh position={[x, pl.y, 0]} rotation-x={PI / 2} material={orbitMat} raycast={noRay}><torusGeometry args={[pl.r, 0.018, 6, 64]} /></mesh>
        <group ref={g => { planets.current[i] = g; }} position={[x + pl.r, pl.y, 0]}>
          <mesh position={[0, (7.95 - pl.y) / 2, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.008, 0.008, Math.max(0.2, 7.95 - pl.y), 6]} /></mesh>
          <mesh material={planetMats[i]} raycast={noRay}><sphereGeometry args={[pl.size, 18, 14]} /></mesh>
          {pl.ring && <mesh rotation={[PI / 2 + 0.35, 0.2, 0]} material={orbitMat} raycast={noRay}><torusGeometry args={[pl.size * 1.68, 0.045, 6, 28]} /></mesh>}
        </group>
      </group>
    ))}
    {/* VIP-фотозона у ракеты: золотая звёздная дуга и памятная табличка (справа от пускового стола, симметрично табло) */}
    <group position={[x + 2.05, 0, 1.35]} rotation-y={-0.28}>
      <mesh position={[0, 1.05, -0.05]} material={plain('gold')} raycast={noRay}><cylinderGeometry args={[0.04, 0.05, 2.1, 10]} /></mesh>
      <mesh position={[0, 0.04, -0.05]} material={plain('marble')} raycast={noRay}><cylinderGeometry args={[0.22, 0.26, 0.08, 14]} /></mesh>
      <mesh position={[0, 2.25, 0]} material={plain('dark')} raycast={noRay}><boxGeometry args={[1.45, 0.4, 0.07]} /></mesh>
      {/* надпись с обеих сторон: вокруг ракеты ходят */}
      {[0, PI].map(q => <mesh key={q} position={[0, 2.25, (q ? -1 : 1) * 0.04]} rotation-y={q} raycast={noRay}><planeGeometry args={[1.38, 0.34]} /><meshStandardMaterial map={photoSign} emissiveMap={photoSign} emissive={PAL.cream} emissiveIntensity={1.15} /></mesh>)}
      {/* сувенирный шлем космонавта на подставке у подиума */}
      <mesh position={[0.42, 0.55, 0.12]} material={plain('marble')} raycast={noRay}><cylinderGeometry args={[0.2, 0.24, 1.1, 14]} /></mesh>
      <mesh position={[0.42, 1.24, 0.12]} material={plain('white')} raycast={noRay}><sphereGeometry args={[0.19, 16, 12]} /></mesh>
      <mesh position={[0.42, 1.25, 0.25]} material={plain('gold')} raycast={noRay}><sphereGeometry args={[0.12, 12, 10]} /></mesh>
    </group>
    {/* фирменный светящийся коктейль «Невесомость» на стойке бара у бармена «Космонавта» (#151) */}
    <group position={[x + 16.05, 1.18, -4.6]}>
      <mesh position={[0, 0.01, 0]} material={plain('gold')} raycast={noRay}><cylinderGeometry args={[0.16, 0.16, 0.02, 16]} /></mesh>
      <mesh position={[0, 0.09, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.012, 0.045, 0.14, 10]} /></mesh>
      <mesh position={[0, 0.2, 0]} rotation-x={PI} material={cocktailMat} raycast={noRay}><coneGeometry args={[0.09, 0.13, 14]} /></mesh>
      <mesh position={[0.02, 0.27, 0]} material={plain('red')} raycast={noRay}><sphereGeometry args={[0.022, 8, 6]} /></mesh>
    </group>
    {/* табло пуска на стойке у края пускового стола, вполоборота к входу — ракету не закрывает */}
    <group position={[x - 1.95, 2.3, 1.25]} rotation-y={0.2}><mesh position={[0, -1.0, -0.05]} material={plain('steel')} raycast={noRay}><boxGeometry args={[0.08, 1.7, 0.08]} /></mesh><mesh material={plain('dark')} raycast={noRay}><boxGeometry args={[1.3, 0.38, 0.08]} /></mesh>
      {/* надпись с обеих сторон: вокруг ракеты ходят */}
      {[0, PI].map(q => <mesh key={q} position={[0, 0, (q ? -1 : 1) * 0.045]} rotation-y={q} raycast={noRay}><planeGeometry args={[1.22, 0.32]} /><meshStandardMaterial map={board.t} emissiveMap={board.t} emissive={PAL.cream} emissiveIntensity={1.4} /></mesh>)}</group>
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
