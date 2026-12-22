// Игры казино в мире (решение Р2: игра — за настоящим столом, вдвоём оба видят одно; сервер авторитетный — legends/Zavtra.ts):
//  • автоматы «Спутник»: рычаг опускается, три барабана крутятся и встают по очереди на символы с сервера, на выигрыш — свет и звон (баг #141);
//  • кости «Зарики»: два кубика летят, бьются о борт, катятся и ложатся гранями, которые выпали на сервере (баг #143);
//  • Электроипподром: шесть механических рысаков на столе-дорожке бегут по кривым забега с сервера, табло показывает ход и ставки отряда (баг #142).
// Окно ставки — маленькая плашка (CasinoPlaques.tsx). Что видно у стола, сервер шлёт в MsgZavtraView.tables[точка] и race.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALL_FURN, HALLS, INTERACT, SLOT_MACHINES, hallAt, tableOf, type HallFurn, type HallId } from '@db/shared';
import { DICE_ROLL_SEC, SLOT_SPIN_SEC, SLOT_SYMBOLS } from '../../../packages/shared/src/legends/casino.ts';
import type { MsgZavtraView, TableShow } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';
import { sfx, chime } from './sfx';
import { pic } from './Vault163';
import { PAL } from './style/palette';
import { plain, CasinoBot } from './CasinoBots';

const noRay = () => {}, PI = Math.PI, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const view = () => net.zavtra as MsgZavtraView | null;
const here = (h: HallId) => hallAt(net.me.x)?.id === h;
/** Звук у стола: громкость по расстоянию, только тем, кто в этом зале */
const near = (x: number, z: number) => Math.hypot(net.me.x - x, net.me.z - z);
/** Показ у стола: новый номер — новая анимация с начала. Если окно открыли посреди показа — догоняем по left */
function useShow(id: string, dur: number) {
  const s = useRef({ n: -1, t0: -1e9, show: null as TableShow | null, fresh: false });
  return (now: number) => {
    const t = view()?.tables?.[id], c = s.current; c.fresh = false;
    if (t && t.n !== c.n) { const first = c.n < 0; c.n = t.n; c.show = t; c.t0 = first && t.left <= 0 ? now - dur - 10 : now - Math.max(0, dur - t.left); c.fresh = !first || t.left > 0; }
    return c;
  };
}

// ——— автоматы «Спутник» ———
/** Символы на барабане: семь клеток по окружности. Рисуем повёрнутыми: вдоль окружности (u) — вверх по экрану, вдоль оси (v) — вправо */
const REEL_N = SLOT_SYMBOLS.length;
function drawSymbol(g: CanvasRenderingContext2D, id: string) {
  const star = (r: number, fill: string) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, q = i % 2 ? r * 0.42 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = fill; g.fill(); };
  g.lineJoin = 'round'; g.lineCap = 'round';
  switch (id) {
    case 'carnation': g.strokeStyle = PAL.hedge; g.lineWidth = 6; g.beginPath(); g.moveTo(0, 46); g.quadraticCurveTo(-6, 20, 0, 0); g.stroke(); g.fillStyle = PAL.neonRed; for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; g.beginPath(); g.arc(Math.cos(a) * 14, -14 + Math.sin(a) * 10, 13, 0, 7); g.fill(); } g.fillStyle = PAL.danger; g.beginPath(); g.arc(0, -14, 10, 0, 7); g.fill(); break;
    case 'sickle': g.strokeStyle = PAL.vaultYellow; g.lineWidth = 9; g.beginPath(); g.arc(4, -4, 30, PI * 0.95, PI * 2.35); g.stroke(); g.lineWidth = 8; g.strokeStyle = PAL.woodDark; g.beginPath(); g.moveTo(-22, 22); g.lineTo(-38, 42); g.stroke(); g.fillStyle = PAL.mustard; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(-4 + i * 7, 30 - i * 13, 5, 9, 0.5, 0, 7); g.fill(); } break;
    case 'star': star(44, PAL.vaultYellow); star(36, PAL.neonRed); break;
    case 'atom': g.strokeStyle = PAL.vaultBlue; g.lineWidth = 5; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(0, 0, 42, 15, i * PI / 3, 0, 7); g.stroke(); } g.fillStyle = PAL.neonRed; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); break;
    case 'rocket': g.fillStyle = PAL.amber; g.beginPath(); g.moveTo(-9, 30); g.lineTo(0, 50); g.lineTo(9, 30); g.fill(); g.fillStyle = PAL.neonRed; g.beginPath(); g.moveTo(-14, 6); g.lineTo(-26, 32); g.lineTo(-10, 28); g.moveTo(14, 6); g.lineTo(26, 32); g.lineTo(10, 28); g.fill();
      g.fillStyle = PAL.cream; g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(18, -20, 14, 30); g.lineTo(-14, 30); g.quadraticCurveTo(-18, -20, 0, -46); g.fill(); g.fillStyle = PAL.vaultBlue; g.beginPath(); g.arc(0, -6, 7, 0, 7); g.fill(); break;
    case 'spire': g.fillStyle = PAL.mustard; g.beginPath(); g.moveTo(0, -34); g.lineTo(16, 44); g.lineTo(-16, 44); g.fill(); g.fillStyle = PAL.cream; g.fillRect(-26, 36, 52, 10); star(13, PAL.neonRed); g.translate(0, -36); star(12, PAL.neonRed); g.translate(0, 36); break;
    default: g.font = `700 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 8; g.strokeStyle = PAL.vaultYellow; g.strokeText('7', 0, 4); g.fillStyle = PAL.danger; g.fillText('7', 0, 4);
  }
}
let reelMat: THREE.MeshStandardMaterial | null = null;
const withMap = (t: THREE.Texture) => { const m = plain('white').clone(); m.map = t; m.color.set('white'); m.roughness = 0.45; return m; };
const reelMaterial = () => reelMat ??= withMap(pic(REEL_N * 128, 128, g => {
  for (let i = 0; i < REEL_N; i++) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = i % 2 ? PAL.cream : PAL.lampSoft; g.fillRect(i * 128, 0, 128, 128); g.fillStyle = PAL.concreteDark; g.fillRect(i * 128, 0, 3, 128);
    g.setTransform(0, 1, -1, 0, (i + 0.5) * 128, 64); g.scale(0.92, 0.92); drawSymbol(g, SLOT_SYMBOLS[i].id);
  }
}));
const symAngle = (id: string) => (Math.max(0, SLOT_SYMBOLS.findIndex(s => s.id === id)) + 0.5) / REEL_N * PI * 2;
const reelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.17, 28, 1, true).rotateZ(PI / 2);
/** Когда встаёт k-й барабан, с: 1,4 · 2,1 · 2,8 — третий ровно к выплате на сервере */
const stopAt = (k: number) => SLOT_SPIN_SEC * (0.5 + k * 0.25);

function SlotReels({ id, f, idx }: { id: string; f: HallFurn; idx: number }) {
  const reels = useRef<THREE.Mesh[]>([]), lever = useRef<THREE.Group>(null!), glow = useRef<THREE.MeshStandardMaterial>(null!), beacon = useRef<THREE.MeshStandardMaterial>(null!);
  const show = useShow(id, SLOT_SPIN_SEC), st = useRef({ n: -1, from: [0, 0, 0], to: [0, 0, 0], stopped: [true, true, true], won: false });
  const start = useMemo(() => [0, 1, 2].map(k => symAngle(SLOT_SYMBOLS[(idx * 3 + k * 2) % REEL_N].id)), [idx]);
  useFrame(() => {
    const now = performance.now() / 1000, c = show(now), s = st.current, t = now - c.t0, d = near(f.x, f.z), loud = here(hallAt(f.x)!.id) && d < 14;
    if (c.n !== s.n && c.show?.reels) {
      s.n = c.n;
      if (c.fresh) {   // новый спин: барабаны разгоняются с того места, где стояли, и встают на символы с сервера
        s.from = reels.current.map((r, k) => r?.rotation.x ?? start[k]); s.to = c.show.reels.map((q, k) => { const a = symAngle(q); return a + PI * 2 * Math.ceil((s.from[k] - a) / (PI * 2) + 3 + k); }); s.stopped = [false, false, false]; s.won = false;
        if (loud) sfx('clank', d);
      } else { s.from = s.to = c.show.reels.map(symAngle); s.stopped = [true, true, true]; s.won = true; }   // зашли в зал после спина: просто стоят
    }
    reels.current.forEach((r, k) => {
      if (!r) return; const T = stopAt(k);
      if (!c.show?.reels || c.n < 0) { r.rotation.x = start[k]; return; }
      if (t >= T) { const after = t - T; r.rotation.x = s.to[k] + Math.sin(after * 26) * 0.09 * Math.exp(-after * 9); if (!s.stopped[k]) { s.stopped[k] = true; if (loud && t < T + 0.3) sfx('tick', d, 0, 0.8, 0.8 + k * 0.1); } }
      else { const q = Math.min(1, t / T), e = 1 - (1 - q) ** 3; r.rotation.x = s.from[k] + (s.to[k] - s.from[k]) * e; }
    });
    // рычаг: вниз за 0,2 с, назад за 0,6
    const lt = t; lever.current.rotation.x = lt < 0.2 ? lt / 0.2 * 1.05 : lt < 0.8 ? 1.05 * (1 - (lt - 0.2) / 0.6) : 0;
    // выигрыш: топ мигает, маячок крутится цветом; джекпот — дольше и ярче, с сиреной
    const win = (c.show?.payout ?? 0) > 0 && s.stopped.every(Boolean), wt = t - SLOT_SPIN_SEC, jack = !!c.show?.jackpot;
    if (win && !s.won) { s.won = true; if (loud && wt < 1) { (jack ? [523, 659, 784, 1047, 784, 1047, 1319] : [659, 784, 1047]).forEach((hz, i) => setTimeout(() => chime(hz, d), i * 120)); if (jack) sfx('siren', d); } }
    const on = win && wt < (jack ? 9 : 3.5);
    glow.current.emissiveIntensity = on ? (Math.sin(now * (jack ? 22 : 14)) > 0 ? 3.2 : 0.6) : 1.1;
    beacon.current.emissiveIntensity = on ? 4 : t < SLOT_SPIN_SEC ? 1.6 + Math.sin(now * 18) : 0.5;
  });
  const top = (['amber', 'lampP'] as const)[idx % 2];
  return <group position={[f.x, 0, f.z]} rotation-y={f.yaw}>
    {[-0.2, 0, 0.2].map((x, k) => <mesh key={k} ref={m => { if (m) reels.current[k] = m; }} geometry={reelGeo} material={reelMaterial()} position={[x, 1.34, -0.085]} rotation-x={start[k]} raycast={noRay} />)}
    <group ref={lever} position={[0.45, 1.02, 0]}><mesh position={[0, 0.25, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.022, 0.022, 0.5, 8]} /></mesh><mesh position={[0, 0.52, 0]} material={plain('red')} raycast={noRay}><sphereGeometry args={[0.06, 12, 8]} /></mesh></group>
    <mesh position={[0, 1.83, 0.172]} raycast={noRay}><planeGeometry args={[0.7, 0.2]} /><meshStandardMaterial ref={glow} color={PAL[top === 'amber' ? 'amber' : 'neonRed']} emissive={PAL[top === 'amber' ? 'amber' : 'neonRed']} emissiveIntensity={1.1} /></mesh>
    <mesh position={[0, 2.05, -0.1]} raycast={noRay}><cylinderGeometry args={[0.06, 0.06, 0.12, 12]} /><meshStandardMaterial ref={beacon} color={PAL.neonRed} emissive={PAL.neonRed} emissiveIntensity={0.5} /></mesh>
  </group>;
}
function SlotMachines({ hall }: { hall: HallId }) {
  const list = useMemo(() => SLOT_MACHINES.filter(m => m.hall === hall), [hall]);
  return <>{list.map((m, i) => <SlotReels key={m.id} id={m.id} f={m.f} idx={i} />)}</>;
}

// ——— кости «Зарики» ———
/** Грани кубика по порядку BoxGeometry (+x, −x, +y, −y, +z, −z): 1, 6, 2, 5, 3, 4 — противоположные дают 7 */
const FACE = [1, 6, 2, 5, 3, 4];
let dieMats: THREE.MeshStandardMaterial[] | null = null;
const dieMaterials = () => dieMats ??= FACE.map(n => withMap(pic(64, 64, g => {
  g.fillStyle = PAL.cream; g.fillRect(0, 0, 64, 64); g.fillStyle = n === 1 ? PAL.danger : PAL.rustDark;
  const P: Record<number, [number, number][]> = { 1: [[32, 32]], 2: [[18, 18], [46, 46]], 3: [[16, 16], [32, 32], [48, 48]], 4: [[18, 18], [46, 18], [18, 46], [46, 46]], 5: [[16, 16], [48, 16], [32, 32], [16, 48], [48, 48]], 6: [[18, 14], [46, 14], [18, 32], [46, 32], [18, 50], [46, 50]] };
  for (const [x, y] of P[n]) { g.beginPath(); g.arc(x, y, n === 1 ? 9 : 6, 0, 7); g.fill(); }
})));
/** Поворот, при котором грань v смотрит вверх */
const UP: Record<number, THREE.Euler> = { 1: new THREE.Euler(0, 0, PI / 2), 6: new THREE.Euler(0, 0, -PI / 2), 2: new THREE.Euler(0, 0, 0), 5: new THREE.Euler(PI, 0, 0), 3: new THREE.Euler(-PI / 2, 0, 0), 4: new THREE.Euler(PI / 2, 0, 0) };
const dieGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
const rnd = (a: number, b: number) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
/** Разметка сукна: что на что ставят — как в плашке */
const layoutTex = (along: number, across: number) => pic(Math.round(along * 200), Math.round(across * 200), g => {
  const W = g.canvas.width, H = g.canvas.height; g.fillStyle = PAL.hedge; g.fillRect(0, 0, W, H); g.strokeStyle = PAL.cream; g.lineWidth = 4; g.strokeRect(12, 12, W - 24, H - 24);
  // canvas: по ширине — поперёк стола, по высоте — вдоль (верх — дальний борт). Повёрнуто, чтобы игрок читал
  const cells: [string, string][] = [['МЕНЬШЕ 7', '1 к 1'], ['РОВНО 7', '4 к 1'], ['БОЛЬШЕ 7', '1 к 1'], ['ДУБЛЬ', '5 к 1']];
  const cw = (W - 24) / cells.length; g.textAlign = 'center';
  cells.forEach(([a, b], i) => { const x = 12 + i * cw; g.strokeRect(x, H * 0.55, cw, H * 0.45 - 12); g.fillStyle = i === 1 ? PAL.vaultYellow : PAL.cream; g.font = `700 ${Math.round(cw * 0.16)}px ${FONT}`; g.fillText(a, x + cw / 2, H * 0.74); g.font = `500 ${Math.round(cw * 0.12)}px ${FONT}`; g.fillText(b, x + cw / 2, H * 0.88); });
  g.fillStyle = PAL.cream; g.font = `700 ${Math.round(H * 0.12)}px ${FONT}`; g.fillText('«ЗАРИКИ»', W / 2, H * 0.3); g.font = `500 ${Math.round(H * 0.06)}px ${FONT}`; g.fillText('БРОСАТЬ ДО ДАЛЬНЕГО БОРТА', W / 2, H * 0.42);
});
/** Стол костей: f — мебель, id — точка стола, at — где стоит игрок. Кубики летят от игрока к дальнему борту */
function DiceTable({ f, id, at }: { f: HallFurn; id: string; at: [number, number] }) {
  const show = useShow(id, DICE_ROLL_SEC), dice = useRef<THREE.Mesh[]>([]), knock = useRef(-1);
  const dx = f.x - at[0], dz = f.z - at[1], yaw = Math.atan2(-dx, -dz), along = Math.abs(dx) > Math.abs(dz) ? f.w : f.d, across = Math.abs(dx) > Math.abs(dz) ? f.d : f.w;
  const tex = useMemo(() => layoutTex(along - 0.3, across - 0.3), [along, across]), q = useMemo(() => new THREE.Quaternion(), []), spin = useMemo(() => new THREE.Quaternion(), []), ax = useMemo(() => new THREE.Vector3(), []);
  const back = -along / 2 + 0.2, near0 = along / 2 - 0.35, felt = f.h - 0.03;   // сукно стола (ZavtraHalls, 'dice') — на 3 см ниже верха бортов
  useFrame(() => {
    const now = performance.now() / 1000, c = show(now), t = now - c.t0, s = c.show;
    dice.current.forEach((m, k) => {
      if (!m) return;
      if (!s?.dice) { m.position.set((k - 0.5) * 0.2, felt + 0.05, back + 0.5); m.quaternion.setFromEuler(UP[k ? 5 : 3]); return; }
      // место броска — общее на пару, кости ложатся по сторонам от него: порознь они в каждом восьмом броске ложились друг в друга
      const v = s.dice[k], seed = s.n * 7 + k, fx = (k - 0.5) * 0.26 + (rnd(s.n * 7, 1) - 0.5) * across * 0.4 + (rnd(seed, 1) - 0.5) * 0.1, fz = back + 0.35 + rnd(seed, 2) * 0.5, sx = (k - 0.5) * 0.16 + (rnd(seed, 3) - 0.5) * 0.1;
      const T = DICE_ROLL_SEC - 0.25, hit = 0.75, u = Math.min(1, t / T);
      let x: number, z: number, y: number;
      if (t < hit) { const p = t / hit; x = sx + (fx * 0.5 - sx) * p; z = near0 + (back - near0) * p; y = felt + 0.05 + Math.sin(p * PI) * 0.45 + 0.04; }   // летят дугой к борту
      else { const p = Math.min(1, (t - hit) / (T - hit)), e = 1 - (1 - p) ** 2.5; x = fx * 0.5 + (fx - fx * 0.5) * e; z = back + (fz - back) * e; y = felt + 0.05 + Math.abs(Math.sin(p * PI * 3)) * 0.12 * (1 - p) ** 2; }   // отскок, прыжки, качение
      m.position.set(x, y, z);
      ax.set(rnd(seed, 4) - 0.5, 0.3, rnd(seed, 5) - 0.5).normalize(); const turns = (1 - (1 - u) ** 2) * (8 + k * 3) * PI, left = (8 + k * 3) * PI - turns;
      q.setFromEuler(UP[v]); spin.setFromAxisAngle(ax, left); m.quaternion.copy(q).premultiply(spin).premultiply(new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rnd(seed, 6) * 2));
    });
    if (s?.dice && c.n !== knock.current && t > 0.75) { knock.current = c.n; const d = near(f.x, f.z); if (here(hallAt(f.x)!.id) && d < 14 && t < 1.2) { sfx('key', d); setTimeout(() => sfx('tick', d, 0, 0.7), 260); setTimeout(() => sfx('tick', d, 0, 0.5), 520); } }
  });
  return <group position={[f.x, 0, f.z]} rotation-y={yaw}>
    <mesh position={[0, felt + 0.004, 0]} rotation-x={-PI / 2} raycast={noRay}><planeGeometry args={[across - 0.3, along - 0.3]} /><meshStandardMaterial map={tex} roughness={0.9} /></mesh>
    {/* дальний борт с резиновыми «пирамидками»: о него бьются кубики */}
    <mesh position={[0, felt + 0.08, -along / 2 + 0.13]} material={plain('dark')} raycast={noRay}><boxGeometry args={[across - 0.26, 0.16, 0.03]} /></mesh>
    {Array.from({ length: 10 }, (_, i) => <mesh key={i} position={[-across / 2 + 0.25 + i * (across - 0.5) / 9, felt + 0.06, -along / 2 + 0.15]} rotation={[PI / 4, 0, PI / 4]} material={plain('black')} raycast={noRay}><boxGeometry args={[0.05, 0.05, 0.05]} /></mesh>)}
    {[0, 1].map(k => <mesh key={k} ref={m => { if (m) dice.current[k] = m; }} geometry={dieGeo} material={dieMaterials()} castShadow raycast={noRay} />)}
  </group>;
}
/** Все столы костей зала: точка стола ↔ ближайший стол-мебель */
function DiceTables({ hall }: { hall: HallId }) {
  const list = useMemo(() => INTERACT.filter(i => tableOf(i.id)?.game === 'dice' && hallAt(i.x)?.id === hall).map(i => ({ id: i.id, at: [i.x, i.z] as [number, number], f: HALL_FURN[hall].filter(q => q.t === 'dice').sort((a, b) => Math.hypot(a.x - i.x, a.z - i.z) - Math.hypot(b.x - i.x, b.z - i.z))[0] })).filter(q => q.f), [hall]);
  return <>{list.map(q => <DiceTable key={q.id} {...q} />)}</>;
}

// ——— Электроипподром ———
/** Ход забега на клиенте: номер забега, когда начался (по часам клиента), сколько длится. Для табло и рысаков — одно */
const race = { n: -1, t0: -1e9, dur: 12, fin: -1e9 };
function raceClock(now: number) {
  const r = view()?.race; if (!r) return null;
  if (r.n !== race.n) { const first = race.n < 0; race.n = r.n; race.dur = r.duration || 12; race.t0 = r.running ? now - (r.elapsed ?? 0) : first ? now - race.dur - 30 : now - race.dur; if (r.running && !first) { const d = near(HALLS.slots.cx, -6); if (here('slots') && d < 24) { sfx('siren', d, 0, 0.5); chime(392, d); } } }
  return r;
}
/** Позиция рысака 0..100 в момент t (с): гладкая кривая по 11 отсечкам + рывки, которые к финишу гаснут */
export function horseAt(curve: number[] | undefined, t: number, dur: number, k: number) {
  if (!curve?.length) return 0; const f = Math.max(0, Math.min(1, t / dur)) * (curve.length - 1), i = Math.min(curve.length - 2, Math.floor(f)), u = f - i;
  const p0 = curve[Math.max(0, i - 1)], p1 = curve[i], p2 = curve[i + 1], p3 = curve[Math.min(curve.length - 1, i + 2)];
  const cr = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  const j = t < dur ? Math.sin(t * (2.3 + k * 0.37) + k) * 1.6 * Math.min(1, t / 2) * (1 - t / dur) : 0;
  return Math.max(0, Math.min(curve[curve.length - 1], cr + j));
}
/** Механический рысак размером с кошку: эмалированный корпус цвета дорожки, жокей-болванчик, ноги в рысь */
function MiniHorse({ color, legs }: { color: string; legs: (g: THREE.Group | null, i: number) => void }) {
  const m = useMemo(() => { const q = plain('red').clone(); q.color.set(color); q.roughness = 0.35; return q; }, [color]);
  return <group>
    <mesh position={[0, 0.2, 0]} rotation-z={PI / 2} material={m} castShadow raycast={noRay}><capsuleGeometry args={[0.06, 0.22, 4, 10]} /></mesh>
    <mesh position={[0.2, 0.28, 0]} rotation-z={-0.7} material={m} raycast={noRay}><boxGeometry args={[0.06, 0.14, 0.06]} /></mesh>
    <mesh position={[0.26, 0.33, 0]} rotation-z={-0.35} material={m} raycast={noRay}><boxGeometry args={[0.13, 0.055, 0.055]} /></mesh>
    <mesh position={[-0.2, 0.23, 0]} rotation-z={0.8} material={plain('gold')} raycast={noRay}><cylinderGeometry args={[0.008, 0.02, 0.12, 6]} /></mesh>
    {/* жокей */}
    <mesh position={[0.02, 0.32, 0]} material={plain('cream')} raycast={noRay}><boxGeometry args={[0.07, 0.1, 0.07]} /></mesh>
    <mesh position={[0.04, 0.4, 0]} material={m} raycast={noRay}><sphereGeometry args={[0.035, 10, 8]} /></mesh>
    {[[0.12, 0.04], [0.12, -0.04], [-0.12, 0.04], [-0.12, -0.04]].map(([x, z], i) => <group key={i} ref={g => legs(g, i)} position={[x, 0.17, z]}><mesh position={[0, -0.07, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.012, 0.01, 0.14, 6]} /></mesh></group>)}
  </group>;
}
function RaceTrack() {
  const f = useMemo(() => HALL_FURN.slots.find(q => q.t === 'racetrack')!, []), horses = useRef<THREE.Group[]>([]), legs = useRef<THREE.Group[][]>([]), smoke = useRef<THREE.Mesh[]>([]);
  const [odds, setOdds] = useState(() => view()?.race.odds ?? []), x0 = -f.w / 2 + 0.75, x1 = f.w / 2 - 0.7, lane = (l: number) => -f.d / 2 + 0.12 + (l - 0.5) * (f.d - 0.24) / 6;
  useFrame(() => {
    const now = performance.now() / 1000, r = raceClock(now); if (!r || !here('slots')) return;
    if (r.odds.map(o => o.id + o.lane).join() !== odds.map(o => o.id + o.lane).join()) { setOdds(r.odds); return; }
    const t = now - race.t0, back = !r.running && t > race.dur + 12;   // после забега рысаки сами возвращаются к старту
    odds.forEach((o, i) => {
      const g = horses.current[i]; if (!g) return; const run = r.running || t < race.dur + 12, p = run && !back ? horseAt(r.curves[o.id], t, race.dur, i) : 0, boom = r.exploded.includes(o.id) && t > race.dur * 0.8;
      const tx = x0 + (x1 - x0) * p / 100; g.position.x += (tx - g.position.x) * (back ? 0.03 : 0.5); g.position.z = lane(o.lane);
      const going = r.running && t < race.dur, ph = now * (18 + i), bob = going ? Math.abs(Math.sin(ph)) * 0.025 : 0; g.position.y = f.h - 0.03 + bob; g.rotation.z = boom ? -0.6 : going ? Math.sin(ph) * 0.06 : 0;
      (legs.current[i] ?? []).forEach((l, k) => { if (l) l.rotation.z = going ? Math.sin(ph + (k % 2 ? PI : 0) + (k > 1 ? PI / 2 : 0)) * 0.7 : 0; });
      const s = smoke.current[i]; if (s) { s.visible = boom && t < race.dur + 8; s.position.set(g.position.x, f.h + 0.25 + (now % 1) * 0.2, g.position.z); s.scale.setScalar(0.6 + (now % 1)); }
    });
  });
  return <group position={[f.x, 0, f.z]}>
    {odds.map((o, i) => <group key={o.id} ref={g => { if (g) horses.current[i] = g; }} position={[x0, f.h - 0.03, lane(o.lane)]}><MiniHorse color={o.color} legs={(g, k) => { (legs.current[i] ??= [])[k] = g!; }} /></group>)}
    {odds.map((o, i) => <mesh key={o.id} ref={m => { if (m) smoke.current[i] = m; }} visible={false} material={plain('dark')} raycast={noRay}><sphereGeometry args={[0.12, 10, 8]} /></mesh>)}
  </group>;
}
/** Табло Электроипподрома: до забега — коэффициенты и ставки отряда, во время — дорожки с рысаками, после — тройка призёров */
function RaceBoard() {
  const H = HALLS.slots, next = useRef(0), cry = useMemo(() => ({ lead: '', text: '', at: -1e9, photo: -1 }), []), c = useMemo(() => { const e = document.createElement('canvas'); e.width = 1024; e.height = 288; const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; return { g: e.getContext('2d')!, t }; }, []);
  useFrame(() => {
    const now = performance.now() / 1000; if (now < next.current || !here('slots')) return; next.current = now + 0.08; const r = raceClock(now), g = c.g; if (!r) return;
    const t = now - race.t0, live = r.running || t < race.dur + 0.5, odds = [...r.odds].sort((a, b) => a.lane - b.lane);
    g.fillStyle = 'black'; g.fillRect(0, 0, 1024, 288); g.font = `700 34px ${FONT}`; g.fillStyle = PAL.vaultYellow; g.textAlign = 'left'; g.fillText('ЭЛЕКТРОИППОДРОМ', 24, 38); g.textAlign = 'right';
    // азарт: кто вышел вперёд, фотофиниш — строкой табло и коротким звоном
    if (live && t < race.dur) { const ps = odds.map((o, i) => [o, horseAt(r.curves[o.id], t, race.dur, i)] as const).sort((a, b) => b[1] - a[1]), lead = ps[0][0].id;
      if (lead !== cry.lead) { if (cry.lead && t > 1.2) { cry.text = `«${ps[0][0].name}» ВЫХОДИТ ВПЕРЁД!`; cry.at = now; const d = near(H.cx, -6); if (d < 24) chime(587, d, 0, 0.5); } cry.lead = lead; }
      if (t > race.dur - 2 && ps[0][1] - ps[1][1] < 3 && cry.photo !== r.n) { cry.photo = r.n; cry.text = 'НОЗДРЯ В НОЗДРЮ — ФОТОФИНИШ!'; cry.at = now; } }
    else cry.lead = '';
    g.fillText(live && now - cry.at < 2 ? cry.text : live ? `ЗАБЕГ № ${r.n} · ${Math.max(0, race.dur - t).toFixed(1)} с` : r.bets.length ? `СТАВОК: ${r.bets.length} · ДАЙТЕ СТАРТ` : 'СТАВКИ ПРИНИМАЮТСЯ', 1000, 38);
    odds.forEach((o, i) => {
      const y = 70 + i * 36; g.fillStyle = i % 2 ? 'rgb(12,36,24)' : 'rgb(10,28,20)'; g.fillRect(20, y - 16, 984, 32); g.textAlign = 'left'; g.font = `600 22px ${FONT}`; g.fillStyle = o.color; g.fillText(`${o.lane}. ${o.name}`, 30, y + 8);
      if (live) { const p = horseAt(r.curves[o.id], t, race.dur, odds.indexOf(o)), x = 230 + p / 100 * 720; g.fillStyle = PAL.cream; g.fillRect(950, y - 16, 4, 32); g.fillStyle = o.color; g.fillRect(x - 30, y - 8, 30, 14); g.fillRect(x - 4, y - 15, 8, 10); }
      else { const place = r.order.indexOf(o.id), mine = r.bets.filter(b => b.targetId === o.id); g.fillStyle = PAL.cream; g.fillText(`${o.winOdds} к 1`, 240, y + 8); g.fillText(mine.map(b => `${b.byName} ${b.amount}`).join(' · ').slice(0, 52), 380, y + 8); if (place >= 0 && place < 3 && t < race.dur + 60) { g.textAlign = 'right'; g.fillStyle = [PAL.vaultYellow, PAL.cream, PAL.mustard][place]; g.font = `700 26px ${FONT}`; g.fillText(`${place + 1}-е место`, 1000, y + 9); } }
    });
    c.t.needsUpdate = true;
  });
  return <mesh position={[H.cx, 2.75, -11.32]} raycast={noRay}><planeGeometry args={[13.4, 3.77]} /><meshStandardMaterial map={c.t} emissiveMap={c.t} emissive="white" emissiveIntensity={1.3} roughness={0.3} /></mesh>;
}

/** Игры зала: автоматы, кости, ипподром. Рисуются, только пока вы в этом зале (ZavtraHalls → EXTRA) */
export function CasinoGames({ hall }: { hall: HallId }) {
  return <>{SLOT_MACHINES.some(m => m.hall === hall) && <SlotMachines hall={hall} />}<DiceTables hall={hall} />
    {hall === 'slots' && <><RaceTrack /><RaceBoard /><CasinoBot x={HALLS.slots.cx + 13.1} z={-6.2} yaw={-PI / 2} k={5} roam={0.5} /></>}</>;
}
