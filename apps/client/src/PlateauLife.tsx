// Жизнь города «Прогресс»: репродукторы Директора, тумбы с афишами, вербовщик Союза, ночная подсветка (прожекторы Шпиля,
// неон ярче к ночи, круги света под фонарями), быт Сто первого (бельё, генераторы, баллоны, дым жаровен),
// Парк Чудес ночью (гирлянды, половина лампочек мертва, роботы-«Петрушки»). Что они говорят — сервер (apps/server/src/Plateau.ts).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { thin } from './style/thin';
import {
  PLATEAU, SPEAKERS, POSTER_POSTS, RECRUITER, PETRUSHKAS, GARLAND_POLES, SLUM_CLUTTER, LAUNDRY, SLUM_SHACKS, FIRE_BARRELS,
  PROSPECT_LAMPS, ALLEY_LAMPS, SLUM_LAMPS, SLUM_LAMPS_N, SLUM_YARD_LINES, ALLEY_LAMP_X, SLUM_LAMP_Z, FIRE_Z, FOLK_PROPS, KVASS, KVASS_CUP, PLATEAU_BOXES, SLUM_BOXES, PLATEAU_X0, randomLook, type Look,
} from '@db/shared';
import { net } from './net';
import { Inst, Sign, type P as InstP } from './Surface';
import { useCharacter } from './char/useCharacter';
import { SKY } from './Sky';
import { PAL } from './style/palette';
import { Kit, Built, MT, rnd, W, noRay } from './PlateauKit';
import { pbr } from './pbr';

const P = PLATEAU;
const dark = () => net.legends.flags.opening_outcome === 'blackout';
/** Регулятор вынули без замены: город на половине света; в санитарный день погашена только реклама */
const half = () => net.legends.flags.m11_sun === 'dark' ? 0.5 : 1;
const noAds = () => net.legends.flags.m11_sun === 'rest' && net.legends.flags.m11_rest_day === net.clock.day;

// ——— афиши: рисуются на холсте, свои тексты и картинки ———
type PosterKind = 'aurora' | 'auto' | 'cosmos' | 'director' | 'rules' | 'union' | 'wheel';
function drawPoster(g: CanvasRenderingContext2D, x: number, w: number, h: number, kind: PosterKind) {
  const C: Record<PosterKind, [string, string, string]> = {   // фон, краска, акцент
    aurora: ['#2a1420', '#ffd0e0', '#ff4fa8'], auto: ['#d9a62c', '#1d2430', '#b5382b'], cosmos: ['#141a36', '#ffe38a', '#ff6fb8'],
    director: ['#e8dfc8', '#2a2a2a', '#b5382b'], rules: ['#0d1520', '#9ff0ff', '#ffe38a'], union: ['#5d7a48', '#f1eee4', '#d9a62c'], wheel: ['#86b8d8', '#1d2430', '#e08aa4'],
  };
  const [bg, ink, acc] = C[kind];
  g.save(); g.translate(x, 0); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = acc; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
  const title = (t: string, y: number, size = 64, c = ink) => { g.fillStyle = c; g.font = `700 ${size}px Oswald, Arial Narrow, sans-serif`; g.textAlign = 'center'; for (const [i, line] of t.split('\n').entries()) g.fillText(line, w / 2, y + i * size * 1.05); };
  const cx = w / 2;
  if (kind === 'aurora') { g.fillStyle = acc; g.beginPath(); g.ellipse(cx - 50, 250, 70, 90, -0.2, 0, 7); g.fill(); g.fillStyle = ink; g.beginPath(); g.ellipse(cx + 50, 260, 70, 90, 0.2, 0, 7); g.fill(); g.fillStyle = bg; for (const s of [-1, 1]) { g.fillRect(cx + s * 50 - 30, 230, 20, 12); g.fillRect(cx + s * 50 + 10, 230, 20, 12); } title('АВРОРА', 470, 86); title('«ЗАВТРА —\nЭТО МЫ»', 560, 52, acc); title('каждый вечер · 20:00', 730, 34); }
  if (kind === 'auto') { g.fillStyle = ink; g.fillRect(cx - 120, 300, 240, 40); g.fillRect(cx - 20, 150, 40, 160); g.beginPath(); g.arc(cx, 150, 44, 0, 7); g.fill(); g.fillRect(cx + 20, 130, 120, 30); g.fillStyle = acc; g.fillRect(cx + 130, 110, 20, 70); title('АВТОМАТИКА —', 470, 58); title('РАБОЧИЕ РУКИ\nБУДУЩЕГО', 545, 54, acc); }
  if (kind === 'cosmos') { g.fillStyle = '#fff'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 53) % 380, 4, 4); g.fillStyle = '#f1eee4'; g.beginPath(); g.moveTo(cx, 80); g.quadraticCurveTo(cx + 60, 200, cx + 45, 360); g.lineTo(cx - 45, 360); g.quadraticCurveTo(cx - 60, 200, cx, 80); g.fill(); g.fillStyle = acc; g.fillRect(cx - 45, 330, 90, 30); g.beginPath(); g.moveTo(cx - 45, 300); g.lineTo(cx - 90, 380); g.lineTo(cx - 45, 360); g.fill(); g.beginPath(); g.moveTo(cx + 45, 300); g.lineTo(cx + 90, 380); g.lineTo(cx + 45, 360); g.fill(); g.fillStyle = '#ffc23d'; g.beginPath(); g.moveTo(cx - 30, 362); g.lineTo(cx, 430); g.lineTo(cx + 30, 362); g.fill(); title('КОСМОС', 520, 90); title('СТАВКИ ДО НЕБЕС', 600, 42, acc); title('рулетка · очко · кости', 700, 32); }
  if (kind === 'director') { g.fillStyle = '#d8b48a'; g.beginPath(); g.arc(cx, 230, 120, 0, 7); g.fill(); g.fillStyle = ink; g.fillRect(cx - 130, 110, 260, 40); g.fillRect(cx - 80, 60, 160, 60); g.fillRect(cx - 50, 205, 26, 14); g.fillRect(cx + 24, 205, 26, 14); g.beginPath(); g.ellipse(cx - 30, 280, 40, 12, 0.2, 0, 7); g.ellipse(cx + 30, 280, 40, 12, -0.2, 0, 7); g.fill(); g.fillStyle = acc; g.fillRect(cx - 60, 360, 120, 30); title('ЗАВТРА', 480, 80); title('НАСТУПИЛО!', 560, 66, acc); title('Ваш Директор', 690, 34); }
  if (kind === 'rules') { title('ПРАВИЛА', 110, 70, acc); title('ВЫСТАВКИ', 180, 54); g.textAlign = 'left'; g.font = '500 32px Roboto Condensed, Arial, sans-serif'; g.fillStyle = ink;
    ['1. Оружие — в камеру хранения', '2. Не драться', '3. Платить жетонами', '4. Не мусорить, не плевать', '5. Закрыто с 23:00 до 9:00'].forEach((t, i) => g.fillText(t, 40, 280 + i * 80)); }
  if (kind === 'union') { g.fillStyle = acc; for (let i = 0; i < 5; i++) { g.save(); g.translate(cx - 80 + i * 40, 360); g.rotate((i - 2) * 0.15); g.fillRect(-4, -200, 8, 200); for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(-12, -190 + k * 24, 12, 7, -0.6, 0, 7); g.ellipse(12, -190 + k * 24, 12, 7, 0.6, 0, 7); g.fill(); } g.restore(); } title('СОЮЗ', 470, 80); title('ЮЖНЫХ ОБЩИН', 540, 46); title('ЗЕМЛЯ · ВОДА · ТРУД', 650, 36, acc); }
  if (kind === 'wheel') { g.strokeStyle = ink; g.lineWidth = 8; g.beginPath(); g.arc(cx, 230, 140, 0, 7); g.stroke(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.moveTo(cx, 230); g.lineTo(cx + Math.cos(a) * 140, 230 + Math.sin(a) * 140); g.stroke(); g.fillStyle = acc; g.fillRect(cx + Math.cos(a) * 140 - 14, 230 + Math.sin(a) * 140, 28, 26); } title('КОЛЕСО', 490, 80); title('ВСЯ ДОЛИНА —\nКАК НА ЛАДОНИ', 570, 44, acc); }
  g.restore();
}
/** Лист из нескольких афиш подряд (для тумбы — по кругу) */
function posterSheet(kinds: PosterKind[], aged = 0) {
  const w = 512, h = 768, c = document.createElement('canvas'); c.width = w * kinds.length; c.height = h; const g = c.getContext('2d')!;
  kinds.forEach((k, i) => drawPoster(g, i * w, w, h, k));
  if (aged) { const r = rnd(kinds.length * 31); g.fillStyle = 'rgba(80,60,40,.35)'; for (let i = 0; i < 60 * aged; i++) g.fillRect(r() * c.width, r() * h, 2 + r() * 30, 2 + r() * 6); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 6 * aged; i++) { g.beginPath(); g.moveTo(r() * c.width, 0); g.lineTo(r() * c.width, r() * 200); g.lineTo(r() * c.width, 0); g.fill(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const SETS: PosterKind[][] = [['aurora', 'rules', 'cosmos'], ['director', 'auto', 'wheel'], ['cosmos', 'aurora', 'auto']];

function Posters() {
  const mats = useMemo(() => SETS.map(k => new THREE.MeshStandardMaterial({ map: posterSheet(k), roughness: 0.75, emissive: '#ffffff', emissiveIntensity: 0.06 })), []);
  const slum = useMemo(() => [['union'], ['director'], ['union'], ['rules']].map(k => new THREE.MeshStandardMaterial({ map: posterSheet(k as PosterKind[], 1), roughness: 0.9, transparent: true, alphaTest: 0.1 })), []);
  const cyl = useMemo(() => new THREE.CylinderGeometry(0.86, 0.86, 2.5, 36, 1, true), []);
  const sheet = useMemo(() => new THREE.PlaneGeometry(1.1, 1.65), []);
  const leaflets = useMemo(() => SLUM_SHACKS.filter((_, i) => i % 3 === 1).map(([x, z, w, d], i) => [x - w / 4 + (i % 2) * w / 2, z + d / 2 + 0.03, i % 4] as [number, number, number]), []);
  const make = useMemo(() => (k: Kit) => {   // заполняет Kit, который даёт Built (раньше возвращал свой — и Built рисовал пустоту)
    for (const [x, z] of POSTER_POSTS) { k.cyl('dark', W(x), 0.25, z, 0.95, 0.5, 0.95, 24); k.cyl('dark', W(x), 3.0, z, 0.95, 0.15, 0.95, 24); k.sphere('gold', W(x), 3.1, z, 0.75, true); k.sphere('lampN', W(x), 3.95, z, 0.18); }
    for (const [x, z, yaw] of SPEAKERS) {   // рупор на фонаре: смотрит на улицу, раструб наружу
      const dx = Math.sin(yaw), dz = Math.cos(yaw); k.box('dark', W(x + dx * 0.25), 5.35, z + dz * 0.25, 0.12, 0.12, 0.5, yaw);
      k.cyl('steel', W(x + dx * 0.6), 5.25, z + dz * 0.6, 0.07, 0.7, 0.36, 14, [Math.PI / 2, yaw, 0], true); k.cyl('dark', W(x + dx * 0.22), 5.25, z + dz * 0.22, 0.14, 0.18, 0.14, 10, [Math.PI / 2, yaw, 0]); }
    }, []);
  return <>
    <Built make={make} />
    {POSTER_POSTS.map(([x, z], i) => <mesh key={i} geometry={cyl} material={mats[i % mats.length]} position={[W(x), 1.7, z]} rotation-y={i * 0.7} raycast={noRay} castShadow />)}
    {leaflets.map(([x, z, k], i) => <mesh key={`l${i}`} geometry={sheet} material={slum[k]} position={[W(x), 1.6, z]} rotation-z={(i % 5 - 2) * 0.05} raycast={noRay} />)}
  </>;
}

/** Вербовщик Союза с плакатом на древке: поворачивается к ближнему игроку */
const RECRUITER_LOOK: Look = { ...randomLook(), num: '', trim: '#5d7a48', dirt: 0.4 };
const NO_EXTRA = { bracelet: false, weapon: false };
function Recruiter() {
  const ch = useCharacter(RECRUITER_LOOK, 'idle', NO_EXTRA);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ map: posterSheet(['union']), roughness: 0.85, side: THREE.DoubleSide }), []);
  const pole = useMemo(() => pbr('weathered_planks', 1, { proj: true, color: '#7a6550' }), []);   // древко: узор по метрам, а не растянут на 3 м
  const g = useRef<THREE.Group>(null!);
  useFrame((_, dt) => { if (!ch) return; const dx = net.me.x - W(RECRUITER.x), dz = net.me.z - RECRUITER.z; if (Math.hypot(dx, dz) < 15) g.current.rotation.y = THREE.MathUtils.lerp(g.current.rotation.y, Math.atan2(dx, dz), Math.min(1, dt * 3)); ch.update(dt); });
  // resident: коробка тела в plateau.ts стоит на его месте — проверка мира знает, что это человек
  return <group ref={g} position={[W(RECRUITER.x), 0, RECRUITER.z]} rotation-y={RECRUITER.yaw} userData={{ resident: true }}>
    {ch && <primitive object={ch.root} />}
    <mesh position={[0.45, 1.6, 0.1]} material={pole} raycast={noRay}><cylinderGeometry args={[0.03, 0.03, 3.2, 6]} /></mesh>
    <mesh position={[0.45, 2.75, 0.14]} material={mat} raycast={noRay} castShadow><planeGeometry args={[0.8, 1.2]} /></mesh>
  </group>;
}

// ——— ночная подсветка ———
const NEON_BASE: [keyof ReturnType<typeof MT>, number][] = [['cyan', 2.4], ['pinkN', 2.4], ['goldN', 2.4], ['redN', 2.8], ['greenN', 2.4], ['lampN', 2]];
const BEAM = new THREE.MeshBasicMaterial({ color: '#fff3c8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
/** Пятно света под фонарём: мягкий спад от середины к краю (#132: ровный диск с резким краем читался наклейкой, а не светом) */
const poolTex = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, a] of [[0, 1], [0.25, 0.8], [0.55, 0.38], [0.8, 0.12], [1, 0]] as const) gr.addColorStop(o, `rgba(255,255,255,${a})`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; };
const POOL = new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, map: poolTex() });
function NightGlow() {
  const beams = useRef<THREE.Group>(null!), pools = useRef<THREE.InstancedMesh>(null!);
  const S = P.spire, top = S.h + S.towerH;
  const beamGeo = useMemo(() => { const g = new THREE.ConeGeometry(16, 360, 24, 1, true); g.translate(0, -180, 0); g.rotateX(Math.PI); return g; }, []);   // вершина в 0, раструб — вверх
  const spots = useMemo(() => { const out: [number, number][] = []; for (const x of PROSPECT_LAMPS) for (const s of [-1, 1]) out.push([x, P.prospect.z + s * P.prospect.lamps]); for (const z of ALLEY_LAMPS) for (const s of [-1, 1]) out.push([s * ALLEY_LAMP_X, z]); for (const x of SLUM_LAMPS) out.push([x, SLUM_LAMP_Z]); for (const x of SLUM_LAMPS_N) out.push([x, FIRE_Z]); return out; }, []);
  const poolMesh = useMemo(() => { const g = new THREE.CircleGeometry(6, 32); g.rotateX(-Math.PI / 2); const m = new THREE.InstancedMesh(g, POOL, spots.length); const o = new THREE.Object3D();
    spots.forEach(([x, z], i) => { o.position.set(W(x), 0.06, z); o.scale.setScalar(z === SLUM_LAMP_Z ? 1.9 : z === FIRE_Z ? 1.5 : 1);   // на Сто первом фонари выше и реже — пятна шире
      o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.raycast = noRay; m.renderOrder = 2; return m; }, [spots]);
  useFrame(({ clock }) => {
    const n = dark() ? 0 : SKY.night * half(), t = clock.elapsedTime, M = MT();
    const all = half() === 1; let i = 0;   // без Регулятора горит каждая вторая вывеска
    for (const [k, base] of NEON_BASE) (M[k] as THREE.MeshStandardMaterial).emissiveIntensity = dark() || noAds() || !all && i++ % 2 ? 0.05 : base * (0.55 + 0.9 * n);
    (M.winHall as THREE.MeshStandardMaterial).emissiveIntensity = (dark() ? 0 : SKY.night) * 0.55;
    (M.winLit as THREE.MeshStandardMaterial).emissiveIntensity = (dark() ? 0 : SKY.night) * 2.6;   // Квартал питается от города: в темноте Открытия гаснет
    (M.winSlum as THREE.MeshStandardMaterial).emissiveIntensity = SKY.night * (1.7 + Math.sin(t * 7.3) * 0.09 + Math.sin(t * 2.1) * 0.11);   // керосинки чуть дрожат
    BEAM.opacity = 0.055 * n; POOL.opacity = 0.42 * n; beams.current.visible = n > 0.05; pools.current.visible = n > 0.05;
    beams.current.children.forEach((b, i) => { b.rotation.set(0.42 + Math.sin(t * 0.21 + i) * 0.12, t * 0.12 + i * Math.PI / 2, 0, 'YXZ'); });
  });
  return <>
    <group ref={beams} position={[W(S.x), top - 18 * S.s, S.z]}>{[0, 1, 2, 3].map(i => <mesh key={i} geometry={beamGeo} material={BEAM} raycast={noRay} frustumCulled={false} />)}</group>
    <primitive ref={pools} object={poolMesh} />
  </>;
}

// ——— Сто первый: бельё, хлам у стен, дым жаровен ———
const CLOTHES = ['#c94f3d', '#e8dfc8', '#5d7a48', '#2f5f90', '#d9a62c', '#9a8a6a', '#e08aa4', '#6a4a5a'].map(c => thin(new THREE.MeshStandardMaterial({ color: c, roughness: 1, side: THREE.DoubleSide }), 0.6));
const LINES = [...LAUNDRY, ...SLUM_YARD_LINES];
function Laundry() {
  const lines = useRef<THREE.Group>(null!);
  const make = useMemo(() => (k: Kit) => {   // заполняет Kit, который даёт Built (раньше возвращал свой — и Built рисовал пустоту)
    for (const [x0, x1, z] of LINES) { for (const x of [x0, x1]) k.cyl('planks', W(x), 1.25, z, 0.05, 2.5, 0.05, 6); k.box('dark', W((x0 + x1) / 2), 2.4, z, x1 - x0, 0.02, 0.02); } }, []);
  const cloth = useMemo(() => { const r = rnd(33), out: { x: number; z: number; w: number; h: number; m: number }[] = []; for (const [x0, x1, z] of LINES) for (let x = x0 + 0.8; x < x1 - 0.6; x += 0.9 + r() * 0.8) if (r() < 0.75) out.push({ x, z, w: 0.5 + r() * 0.5, h: 0.5 + r() * 0.6, m: Math.floor(r() * CLOTHES.length) }); return out; }, []);
  const plane = useMemo(() => new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime; lines.current.children.forEach((c, i) => { c.rotation.x = Math.sin(t * 1.7 + i * 0.9) * 0.18 + 0.1; }); });
  return <>
    <Built make={make} />
    <group ref={lines} userData={{ hangs: true }}>{cloth.map((c, i) => <mesh key={i} geometry={plane} material={CLOTHES[c.m]} position={[W(c.x), 2.4, c.z]} scale={[c.w, c.h, 1]} raycast={noRay} castShadow />)}</group>
  </>;
}
function Clutter() {
  const by = useMemo(() => { const m = new Map<string, InstP[]>(); for (const [x, z, ry, k] of SLUM_CLUTTER) { if (!m.has(k)) m.set(k, []); m.get(k)!.push([W(x), z, ry]); } return [...m]; }, []);
  return <>{by.map(([name, list]) => <Inst key={name} name={name} list={list} />)}</>;
}
/** Дым: мягкие точки поднимаются от жаровен и редких печных труб, ветер сносит их на восток */
const SMOKE_N = 14;
function Smoke() {
  const src = useMemo(() => { const out: [number, number, number][] = FIRE_BARRELS.map(x => [x, FIRE_Z, 1.1]); SLUM_SHACKS.forEach(([x, z, , , h], i) => { if (i % 5 === 2) out.push([x, z, h + 1.2]); }); return out; }, []);
  const pts = useMemo(() => {
    const n = src.length * SMOKE_N, pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const m = new THREE.PointsMaterial({ size: 2.6, map: new THREE.CanvasTexture(c), color: '#8a8378', transparent: true, depthWrite: false, opacity: 0.55 });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.raycast = noRay; return p;
  }, [src]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, a = pts.geometry.attributes.position as THREE.BufferAttribute;
    src.forEach(([x, z, y], s) => { for (let k = 0; k < SMOKE_N; k++) { const f = ((t * 0.18 + k / SMOKE_N + s * 0.37) % 1), i = s * SMOKE_N + k; a.setXYZ(i, W(x) + f * f * 4 + Math.sin(t + k) * 0.3, y + f * 9, z + Math.sin(k * 2.3 + t * 0.5) * f * 1.2); } });
    a.needsUpdate = true;
  });
  return <primitive object={pts} />;
}
/** Фонари главной улицы Сто первого светят по-настоящему: лампа в каждом, ближайшие к игроку выбирает бюджет lights.tsx. Без них ночью на
 *  дороге были только пятна-наклейки, а люди и фасады под фонарём оставались чёрными */
const STREET: [number, number][] = [...SLUM_LAMPS.map((x): [number, number] => [x, SLUM_LAMP_Z]), ...SLUM_LAMPS_N.map((x): [number, number] => [x, FIRE_Z])], BULB_Y = 3.27;
function StreetLamps() {
  const ls = useRef<(THREE.PointLight | null)[]>([]), mat = useMemo(() => new THREE.MeshStandardMaterial({ color: PAL.cream, emissive: PAL.lampWarm, emissiveIntensity: 0, roughness: 0.6 }), []);
  const bulbs = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 10, 8), mat, STREET.length), o = new THREE.Matrix4(); STREET.forEach(([x, z], i) => m.setMatrixAt(i, o.makeTranslation(W(x), BULB_Y, z))); m.raycast = noRay; return m; }, [mat]);
  useFrame(() => { const n = dark() ? 0 : SKY.night * half(); mat.emissiveIntensity = 3.2 * n; for (const l of ls.current) if (l) l.intensity = 30 * n; });
  return <><primitive object={bulbs} userData={{ hangs: true }} />{STREET.map(([x, z], i) => <pointLight key={i} ref={el => { ls.current[i] = el; }} position={[W(x), BULB_Y + 0.5, z + (z === FIRE_Z ? 0.7 : -0.7)]} color={PAL.lampWarm} intensity={0} distance={17} decay={1.5} />)}</>;
}
/** Жаровни мерцают огнём */
function Fires() {
  const ls = useRef<THREE.PointLight[]>([]);
  useFrame(({ clock }) => { const t = clock.elapsedTime; ls.current.forEach((l, i) => { if (l) l.intensity = 9 + Math.sin(t * 9 + i * 3) * 2 + Math.sin(t * 23 + i) * 1.5; }); });
  return <>{FIRE_BARRELS.map((x, i) => <pointLight key={i} ref={el => { if (el) ls.current[i] = el; }} position={[W(x), 1.6, FIRE_Z]} color="#ff8a3a" intensity={9} distance={12} decay={1.6} />)}</>;
}

// ——— Парк Чудес ночью ———
function Garlands() {
  const bulbs = useMemo(() => {
    const segs: [[number, number], [number, number]][] = []; const ring = GARLAND_POLES.slice(0, 8), line = GARLAND_POLES.slice(8);
    ring.forEach((p, i) => segs.push([p, ring[(i + 1) % ring.length]])); line.slice(0, -1).forEach((p, i) => segs.push([p, line[i + 1]]));
    const r = rnd(808), out: { p: THREE.Vector3; c: THREE.Color; alive: boolean; ph: number }[] = []; const COL = ['#ff4f4f', '#ffd23d', '#3dff8a', '#38c8ff', '#ff6fb8'];
    for (const [a, b] of segs) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(L / 0.9); for (let i = 1; i < n; i++) { const f = i / n; out.push({ p: new THREE.Vector3(W(a[0] + (b[0] - a[0]) * f), 4.6 - Math.sin(f * Math.PI) * 1.1, a[1] + (b[1] - a[1]) * f), c: new THREE.Color(COL[i % COL.length]), alive: r() < 0.5 || (i % 7 === 0), ph: r() * 6 }); } }
    return out;
  }, []);
  const im = useMemo(() => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length); const o = new THREE.Object3D();
    bulbs.forEach((b, i) => { o.position.copy(b.p); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, b.c); }); m.raycast = noRay; return m; }, [bulbs]);
  const make = useMemo(() => (k: Kit) => {   // заполняет Kit, который даёт Built (раньше возвращал свой — и Built рисовал пустоту)
    for (const [x, z] of GARLAND_POLES) { k.cyl('dark', W(x), 2.5, z, 0.08, 5, 0.12, 8); k.sphere('gold', W(x), 5.05, z, 0.14); } }, []);
  const off = useMemo(() => new THREE.Color('#2a2622'), []), tmp = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, n = dark() ? 0 : SKY.night, h = half() < 1;
    bulbs.forEach((b, i) => { const k = !b.alive || h && i % 2 ? 0 : (0.25 + 0.75 * n) * (Math.sin(t * 2.2 + b.ph) > -0.6 ? 1 : 0.15); im.setColorAt(i, tmp.copy(off).lerp(b.c, k)); });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  });
  return <><Built make={make} /><primitive object={im} /></>;
}
/** Робот-аниматор «Петрушка»: полосатый бочонок, белое лицо, красный нос, колпак; днём машет, ночью глаза краснеют и голова следит */
function Petrushkas() {
  const M = MT(), refs = useRef<THREE.Group[]>([]);
  const eyeDay = useMemo(() => new THREE.MeshStandardMaterial({ color: '#38e8ff', emissive: '#38e8ff', emissiveIntensity: 1.5 }), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, night = SKY.night > 0.5 && !dark();
    refs.current.forEach((g, i) => { if (!g) return; const [x, z, yaw] = PETRUSHKAS[i], head = g.children[1] as THREE.Group, arms = g.children[2] as THREE.Group;
      const dx = net.me.x - W(x), dz = net.me.z - z, near = Math.hypot(dx, dz) < 18;
      head.rotation.y = night && near ? THREE.MathUtils.lerp(head.rotation.y, Math.atan2(dx, dz) - yaw, 0.08) : Math.sin(t * 0.7 + i) * 0.5;
      head.rotation.z = night ? Math.sin(t * 0.9 + i) * 0.25 : 0;
      arms.children.forEach((a, k) => { a.rotation.z = (k ? -1 : 1) * (night ? 0.4 + Math.sin(t * 1.3 + i) * 0.2 : 1.2 + Math.sin(t * 6 + i + k) * 0.6); });
      (head.children[2] as THREE.Mesh).material = night ? M.redN : eyeDay; (head.children[3] as THREE.Mesh).material = night ? M.redN : eyeDay; });
  });
  return <>{PETRUSHKAS.map(([x, z, yaw], i) => (
    <group key={i} ref={el => { if (el) refs.current[i] = el; }} position={[W(x), 0, z]} rotation-y={yaw}>
      <group>{[0, 1, 2, 3, 4].map(k => <mesh key={k} position-y={0.2 + k * 0.24} material={k % 2 ? M.white : M.red} castShadow raycast={noRay}><cylinderGeometry args={[0.36 - k * 0.02, 0.38 - k * 0.02, 0.24, 16]} /></mesh>)}</group>
      <group position-y={1.6}>
        <mesh material={M.white} castShadow raycast={noRay}><sphereGeometry args={[0.3, 18, 14]} /></mesh>
        <mesh position={[0, 0, 0.29]} material={M.red} raycast={noRay}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
        <mesh position={[-0.1, 0.08, 0.26]} material={eyeDay} raycast={noRay}><sphereGeometry args={[0.04, 8, 6]} /></mesh>
        <mesh position={[0.1, 0.08, 0.26]} material={eyeDay} raycast={noRay}><sphereGeometry args={[0.04, 8, 6]} /></mesh>
        <mesh position-y={0.42} material={M.blue} raycast={noRay}><coneGeometry args={[0.22, 0.5, 14]} /></mesh>
        <mesh position-y={0.7} material={M.mustard} raycast={noRay}><sphereGeometry args={[0.08, 8, 6]} /></mesh>
        <mesh position-y={-0.28} rotation-x={Math.PI / 2} material={M.mustard} raycast={noRay}><torusGeometry args={[0.24, 0.07, 6, 16]} /></mesh>
      </group>
      <group position-y={1.15}>{[-1, 1].map(s => <group key={s} position-x={s * 0.38}><mesh position-y={-0.3} material={M.steel} raycast={noRay}><cylinderGeometry args={[0.05, 0.05, 0.6, 6]} /></mesh><mesh position-y={-0.62} material={M.white} raycast={noRay}><sphereGeometry args={[0.08, 8, 6]} /></mesh></group>)}</group>
    </group>
  ))}</>;
}

// ——— вещи жителей за делом (FOLK_PROPS, plateau.ts; сами жители — PROGRESS_FOLK, progress.ts) ———
/** Тачка садовника с землёй и лейкой, штатив с камерой, шахматный столик и табуреты, лоток газет под тентом, мольберт с недописанным
 *  Шпилем, ларь мороженщицы, тележка дворника с метлой, таз прачки со стиральной доской, ящик и коврик старьёвщика с барахлом,
 *  ящик механика, бочка водоноса на колёсах, ящик чистильщика. Размеры — по коробкам FOLK_BOX, чтобы вид совпадал со столкновением */
function FolkProps() {
  const make = useMemo(() => (k: Kit) => {
    for (const [kind, lx, z0, ry] of FOLK_PROPS) {
      const x0 = W(lx), c = Math.cos(ry), s = Math.sin(ry), at = (u: number, v: number): [number, number] => [x0 + u * c + v * s, z0 - u * s + v * c];
      const bx = (m: Parameters<Kit['box']>[0], u: number, y: number, v: number, w: number, h: number, d: number) => { const [x, z] = at(u, v); k.box(m, x, y, z, w, h, d, ry); };
      const cy = (m: Parameters<Kit['box']>[0], u: number, y: number, v: number, r: number, h: number, rot?: [number, number, number], r2 = r) => { const [x, z] = at(u, v); k.cyl(m, x, y, z, r, h, r2, 12, rot ? [rot[0], rot[1] + ry, rot[2]] : undefined); };
      const leg = (m: Parameters<Kit['box']>[0], u: number, v: number, top: number, tu: number, tv: number) => { const [x, z] = at(u, v), [x1, z1] = at(tu, tv), L = Math.hypot(x1 - x, top, z1 - z);
        const g = new THREE.CylinderGeometry(0.018, 0.022, L, 6); g.rotateX(Math.PI / 2); g.lookAt(new THREE.Vector3(x1 - x, top, z1 - z)); k.add(m, g, (x + x1) / 2, top / 2, (z + z1) / 2); };
      if (kind === 'barrow') { bx('iron', 0, 0.55, -0.05, 0.62, 0.32, 1.0); bx('dirt', 0, 0.72, -0.05, 0.54, 0.04, 0.9); cy('dark', 0, 0.2, 0.62, 0.2, 0.1, [0, 0, Math.PI / 2]);
        for (const u of [-0.28, 0.28]) { bx('steel', u, 0.5, -0.72, 0.04, 0.04, 0.5); bx('steel', u, 0.2, -0.3, 0.04, 0.4, 0.04); }
        cy('mint', 0.6, 0.15, 0.4, 0.12, 0.28); cy('mint', 0.6, 0.3, 0.55, 0.02, 0.3, [Math.PI / 4, 0, 0]); }   // лейка у колеса
      if (kind === 'tripod') { for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; leg('dark', Math.cos(a) * 0.3, Math.sin(a) * 0.3, 1.3, 0, 0); }
        bx('dark', 0, 1.42, 0, 0.26, 0.18, 0.14); cy('steel', 0, 1.43, 0.12, 0.05, 0.1, [Math.PI / 2, 0, 0]); bx('steel', 0, 1.54, -0.02, 0.08, 0.05, 0.06); }
      if (kind === 'chess') { bx('planks', 0, 0.72, 0, 0.72, 0.04, 0.72); cy('steel', 0, 0.36, 0, 0.04, 0.7); bx('dark', 0, 0.025, 0, 0.4, 0.04, 0.4);
        bx('cream', 0, 0.745, 0, 0.44, 0.01, 0.44); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) bx('dark', -0.1925 + i * 0.055, 0.751, -0.1925 + j * 0.055, 0.055, 0.004, 0.055);   // доска 8 × 8
        const r = rnd(47); for (let c = 0; c < 64; c++) { if (r() > 0.2) continue; const h = 0.035 + r() * 0.03; cy(c % 3 ? 'dark' : 'cream', -0.1925 + (c % 8) * 0.055, 0.753 + h / 2, -0.1925 + Math.floor(c / 8) * 0.055, 0.014, h, undefined, 0.019); } }   // фигуры на клетках, ниже и с шире основанием
      if (kind === 'stool') { cy('planks', 0, 0.43, 0, 0.18, 0.04); for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5; leg('steel', Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.42, Math.cos(a) * 0.12, Math.sin(a) * 0.12); } }
      if (kind === 'news') { bx('planks', 0, 0.45, 0, 1.4, 0.9, 0.7); bx('red', 0, 0.6, 0.355, 1.3, 0.3, 0.02);
        const r = rnd(5); for (let i = 0; i < 5; i++) bx('cream', -0.5 + i * 0.25, 0.92 + r() * 0.03, 0.1 * (r() - 0.5), 0.22, 0.03 + r() * 0.04, 0.3);
        for (const u of [-0.66, 0.66]) bx('steel', u, 1.35, -0.3, 0.04, 0.9, 0.04); bx('canvasR', 0, 1.82, 0, 1.6, 0.04, 1.0); }
      if (kind === 'easel') { leg('planks', -0.3, -0.1, 1.75, 0, 0.02); leg('planks', 0.3, -0.1, 1.75, 0, 0.02); leg('planks', 0, 0.35, 1.7, 0, 0.0);
        bx('planks', 0, 0.85, -0.06, 0.66, 0.04, 0.06); bx('cream', 0, 1.2, -0.1, 0.62, 0.68, 0.03);
        bx('planks', 0, 1.555, -0.1, 0.1, 0.05, 0.05);   // верхний зажим подрамника
        { const [x, z] = at(0, -0.127), g = new THREE.PlaneGeometry(0.58, 0.64); k.add('painting', g, x, 1.2, z, [0, ry + Math.PI, 0]); } }   // картина маслом (PlateauKit paintingTex): Шпиль над партером, правая треть — карандаш
      if (kind === 'cooler') { bx('white', 0, 0.42, 0, 0.88, 0.7, 0.58); bx('mint', 0, 0.8, 0, 0.9, 0.06, 0.6); bx('pink', 0, 0.45, 0.295, 0.6, 0.18, 0.01); for (const u of [-0.35, 0.35]) cy('dark', u, 0.07, -0.2, 0.07, 0.06, [0, 0, Math.PI / 2]); }
      if (kind === 'trolley') { bx('teal', 0, 0.5, 0.05, 0.6, 0.8, 0.7); bx('dark', 0, 0.92, 0.05, 0.64, 0.04, 0.74); cy('dark', 0, 0.12, -0.35, 0.12, 0.62, [0, 0, Math.PI / 2]);
        bx('steel', 0, 1.0, -0.45, 0.5, 0.03, 0.03); leg('planks', 0.25, 0.5, 1.3, 0.28, 0.42); bx('mustard', 0.25, 0.08, 0.62, 0.32, 0.14, 0.1); }   // метла прислонена к баку
      if (kind === 'tub') { cy('steel', 0, 0.22, 0, 0.44, 0.44, undefined, 0.38); cy('water', 0, 0.4, 0, 0.42, 0.02); bx('cream', 0.1, 0.43, 0.05, 0.3, 0.04, 0.25);
        bx('planks', -0.3, 0.4, 0.42, 0.36, 0.7, 0.03); }   // доска прислонена к тазу
      if (kind === 'crate') { bx('planks', 0, 0.2, 0, 0.6, 0.4, 0.6); bx('dark', 0, 0.41, 0, 0.62, 0.02, 0.12); }
      if (kind === 'rug') { bx('canvasR', 0, 0.016, 0, 1.6, 0.02, 1.1); const r = rnd(71), M: Parameters<Kit['box']>[0][] = ['rust', 'steel', 'iron', 'mint', 'gold', 'dark'];
        for (let i = 0; i < 9; i++) { const u = (r() - 0.5) * 1.3, v = (r() - 0.5) * 0.8, m = M[i % M.length]; if (i % 3 === 0) cy(m, u, 0.08, v, 0.06, 0.14); else if (i % 3 === 1) bx(m, u, 0.04, v, 0.16 + r() * 0.1, 0.06, 0.1); else k.sphere(m, ...(([x, z]) => [x, 0.07, z] as [number, number, number])(at(u, v)), 0.07); }
        bx('steel', 0.55, 0.03, -0.35, 0.2, 0.01, 0.025); bx('gold', 0.55, 0.035, -0.4, 0.04, 0.01, 0.04); }   // вилка с вензелем «Орбиты»
      if (kind === 'tools') { bx('red', 0, 0.15, 0, 0.58, 0.3, 0.32); bx('steel', 0, 0.33, 0, 0.3, 0.04, 0.04); bx('steel', 0.5, 0.02, 0.1, 0.25, 0.03, 0.04); }
      if (kind === 'water') { cy('rust', 0, 0.85, 0.1, 0.5, 1.1, [Math.PI / 2, 0, 0]); for (const v of [-0.3, 0.5]) cy('dark', 0, 0.85, v, 0.52, 0.06, [Math.PI / 2, 0, 0]);
        for (const u of [-0.68, 0.68]) cy('dark', u, 0.38, 0.1, 0.38, 0.08, [0, 0, Math.PI / 2]); bx('planks', 0, 0.42, 0.1, 1.2, 0.08, 1.3);
        for (const u of [-0.4, 0.4]) bx('planks', u, 0.4, -0.75, 0.06, 0.06, 0.8); bx('steel', 0, 1.42, 0.1, 0.12, 0.08, 0.12); cy('iron', 0.5, 0.15, 0.75, 0.15, 0.3); }   // бочка на оси, оглобли, ведро
      if (kind === 'kvass') { const R: [number, number, number] = [0, 0, Math.PI / 2];   // жёлтая бочка на двух колёсах, дышло на запад, кран и полка с кружками на востоке
        bx('dark', 0.35, 0.46, 0, 2.3, 0.08, 0.86); cy('mustard', 0.35, 1.05, 0, 0.55, 2.2, R); cy('mustard', 1.51, 1.05, 0, 0.55, 0.12, R, 0.42); cy('mustard', -0.81, 1.05, 0, 0.42, 0.12, R, 0.55);
        for (const u of [-0.45, 1.15]) cy('dark', u, 1.05, 0, 0.565, 0.06, R);   // обручи
        for (const v of [-0.5, 0.5]) { cy('dark', 0.35, 0.38, v, 0.38, 0.12, [Math.PI / 2, 0, 0]); cy('steel', 0.35, 0.38, v * 1.18, 0.1, 0.06, [Math.PI / 2, 0, 0]); }
        bx('dark', -1.2, 0.44, 0, 0.9, 0.06, 0.07); bx('dark', -1.58, 0.21, 0, 0.06, 0.42, 0.06); bx('dark', 0.35, 1.62, 0, 0.36, 0.08, 0.36);   // дышло, упор, люк
        cy('steel', 1.1, 0.68, 0.5, 0.03, 0.18, [Math.PI / 2, 0, 0]); cy('steel', 1.1, 0.6, 0.6, 0.025, 0.1);   // кран
        bx('planks', 1.25, 0.98, 0.72, 0.55, 0.03, 0.24); for (const u of [1.07, 1.43]) bx('dark', u, 0.72, 0.72, 0.03, 0.5, 0.03);   // полка
        for (const [u, full] of [[1.08, 1], [1.22, 1], [1.36, 0], [1.48, 0]] as const) { cy('glass', u, 1.06, 0.72, 0.045, 0.13); if (full) cy('rust', u, 1.04, 0.72, 0.04, 0.09); }
        for (const u of [0.05, 0.65]) bx('dark', u, 1.75, 0.08, 0.04, 0.3, 0.04); }   // стойки таблички
      if (kind === 'shine') { bx('planks', 0, 0.12, 0, 0.45, 0.24, 0.36); bx('dark', 0, 0.28, 0.02, 0.3, 0.08, 0.12); bx('mustard', -0.12, 0.27, -0.12, 0.08, 0.05, 0.05); cy('dark', 0.15, 0.28, -0.12, 0.04, 0.06); }
    }
  }, []);
  return <><Built make={make} />
    <Sign text="КВАС" sub={`кружка — ${KVASS_CUP.cost} крышки`} pos={[W(KVASS[0] + 0.35), 2.02, KVASS[1] + 0.11]} w={1.3} color="#c94f3d" bg="#f0e0c0" />
  </>;
}

// ——— мусор Сто первого: город за стеной метут (дворник Мансур), а сюда ветер и мусорщики сносят всё ———
/** Бумага, банки, бутылки, щепа, тряпки, окурки по всей трущобе: гуще у стен лачуг и у Толкучки, реже посреди дороги.
 *  Общий Litter.tsx плато не покрывает (там места пустоши), поэтому здесь свой; в шаге от коробок, не под ногами у стен */
function SlumLitter() {
  const make = useMemo(() => (k: Kit) => {
    const r = rnd(2077), solid = [...PLATEAU_BOXES, ...SLUM_BOXES].filter(b => b.kind !== 'bound' && b.kind !== 'water' && (b.y ?? 0) < 1);
    const free = (x: number, z: number) => !solid.some(b => Math.abs(b.x - PLATEAU_X0 - x) < b.w / 2 + 0.35 && Math.abs(b.z - z) < b.d / 2 + 0.35);
    const nearWall = (x: number, z: number) => solid.some(b => b.h > 1.5 && Math.abs(b.x - PLATEAU_X0 - x) < b.w / 2 + 2.5 && Math.abs(b.z - z) < b.d / 2 + 2.5);
    const E = P.edge; let n = 0;
    for (let tries = 0; n < 900 && tries < 9000; tries++) {
      const x = E.x0 + 3 + r() * (E.x1 - E.x0 - 6), z = P.wall.z1 + 3 + r() * (E.z1 - P.wall.z1 - 6);
      if (!free(x, z) || (!nearWall(x, z) && r() < 0.6)) continue; n++;
      const a = r() * Math.PI * 2, kind = r();
      if (kind < 0.34) k.add('cream', new THREE.BoxGeometry(0.18 + r() * 0.2, 0.005, 0.14 + r() * 0.16), W(x), 0.012, z, [(r() - 0.5) * 0.2, a, (r() - 0.5) * 0.2]);   // бумага, газета «Вечерний Прогресс»
      else if (kind < 0.52) k.cyl('rust', W(x), 0.035, z, 0.033, 0.11, 0.033, 8, [Math.PI / 2, a, 0]);   // банка на боку
      else if (kind < 0.64) k.cyl(r() < 0.5 ? 'canvasG' : 'glass', W(x), 0.035, z, 0.035, 0.24, 0.02, 8, [Math.PI / 2, a, 0]);   // бутылка
      else if (kind < 0.8) k.add('planks', new THREE.BoxGeometry(0.5 + r() * 0.7, 0.03, 0.08 + r() * 0.06), W(x), 0.02, z, [0, a, (r() - 0.5) * 0.1]);   // щепа от ящиков с Выставки
      else if (kind < 0.92) k.add(r() < 0.5 ? 'canvasR' : 'canvasG', new THREE.BoxGeometry(0.35 + r() * 0.3, 0.02, 0.25 + r() * 0.2), W(x), 0.012, z, [0, a, 0]);   // тряпка
      else for (let j = 0; j < 4; j++) k.cyl('cream', W(x + (r() - 0.5) * 0.4), 0.006, z + (r() - 0.5) * 0.4, 0.005, 0.03, 0.005, 5, [Math.PI / 2, r() * 6, 0]);   // окурки у порога
    }
  }, []);
  return <Built make={make} />;
}

export function PlateauLife() {
  return <><Posters /><Recruiter /><NightGlow /><Laundry /><Clutter /><Smoke /><Fires /><StreetLamps /><Garlands /><Petrushkas /><FolkProps /><SlumLitter /></>;
}
