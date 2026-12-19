// Роботы казино «Космос»: крупье «Фортуна» за рулеткой и «Очком», бармен «Космонавт» за стойкой «Невесомости».
// Одна сборка на всех: юбка-постамент, бочонок-торс, ДВЕ руки на шарнирах (плечо, локоть, кисть в перчатке), шея-гармошка,
// голова-экран с глазами. Баги #148 (кривые четырёхрукие крупье), #150 (у бара нет бармена). Где стоят — ZavtraHalls.tsx (EXTRA.cosmos).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { M, type Mat } from './Vault';
import { pic } from './Vault163';
import { PAL } from './style/palette';
import { net } from './net';

type V = [number, number, number];
const noRay = () => {};
/** Материалы набора хранят затенение в вершинах; у отдельных деталей его нет — им копия без него */
const plains = new Map<Mat, THREE.MeshStandardMaterial>();
export const plain = (m: Mat) => { let c = plains.get(m); if (!c) { c = (M()[m] as THREE.MeshStandardMaterial).clone(); c.vertexColors = false; plains.set(m, c); } return c; };
const Box = ({ m, p, s, r }: { m: Mat; p: V; s: V; r?: V }) => <mesh position={p} rotation={r} material={plain(m)} castShadow raycast={noRay}><boxGeometry args={s} /></mesh>;
const Cyl = ({ m, p, r1, r2 = r1, h, seg = 18, r }: { m: Mat; p: V; r1: number; r2?: number; h: number; seg?: number; r?: V }) => <mesh position={p} rotation={r} material={plain(m)} castShadow raycast={noRay}><cylinderGeometry args={[r1, r2, h, seg]} /></mesh>;
const Ball = ({ m, p, r }: { m: Mat; p: V; r: number }) => <mesh position={p} material={plain(m)} raycast={noRay}><sphereGeometry args={[r, 14, 10]} /></mesh>;

/** Лицо-экран: два овальных глаза и рот; у бармена — улыбка шире */
function face(kind: Kind) {
  return pic(128, 96, g => {
    g.fillStyle = 'black'; g.fillRect(0, 0, 128, 96); const c = kind === 'bar' ? PAL.neonTeal : PAL.amber; g.fillStyle = c; g.shadowColor = c; g.shadowBlur = 12;
    for (const x of [40, 88]) { g.beginPath(); g.ellipse(x, 38, 11, 15, 0, 0, 7); g.fill(); }
    g.lineWidth = 6; g.strokeStyle = c; g.beginPath(); g.arc(64, kind === 'bar' ? 58 : 64, kind === 'bar' ? 22 : 16, 0.25 * Math.PI, 0.75 * Math.PI); g.stroke();
  });
}
type Kind = 'dealer' | 'bar';
/** Рука: плечевой шарнир, плечо вниз, локоть, предплечье, белая перчатка с тремя пальцами. У бармена в правой — шейкер */
function Arm({ side, at, shaker, pivots }: { side: 1 | -1; at: number; shaker?: boolean; pivots: (s: THREE.Group | null, e: THREE.Group | null) => void }) {
  const s = useRef<THREE.Group>(null), e = useRef<THREE.Group>(null);
  return <group ref={g => { s.current = g; pivots(s.current, e.current); }} position={[side * 0.36, at, 0]}>
    <Ball m="gold" p={[0, 0, 0]} r={0.08} /><Cyl m="steel" p={[0, -0.15, 0]} r1={0.045} h={0.3} seg={10} />
    <group ref={g => { e.current = g; pivots(s.current, e.current); }} position={[0, -0.3, 0]}>
      <Ball m="dark" p={[0, 0, 0]} r={0.058} /><Cyl m="steel" p={[0, -0.14, 0]} r1={0.038} r2={0.032} h={0.26} seg={10} />
      <Box m="white" p={[0, -0.31, 0]} s={[0.09, 0.09, 0.06]} />{[-1, 0, 1].map(i => <Box key={i} m="white" p={[i * 0.03, -0.385, 0.005]} s={[0.022, 0.07, 0.03]} />)}
      {shaker && <group position={[0, -0.42, 0.04]}><Cyl m="steel" p={[0, 0, 0]} r1={0.045} r2={0.038} h={0.2} seg={14} /><Cyl m="steel" p={[0, 0.13, 0]} r1={0.025} r2={0.045} h={0.07} seg={14} /></group>}
    </group>
  </group>;
}
/** Робот казино. x, z — где стоит, yaw — куда смотрит (0 — на юг, к игрокам), kind — крупье или бармен, k — сдвиг анимации.
 *  roam — на сколько метров ходит вдоль своей стойки (вбок), голова поворачивается к ближнему гостю */
export function CasinoBot({ x, z, yaw = 0, kind = 'dealer', k = 0, roam = 0.3 }: { x: number; z: number; yaw?: number; kind?: Kind; k?: number; roam?: number }) {
  const g = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), arms = useRef<[THREE.Group | null, THREE.Group | null][]>([[null, null], [null, null]]);
  const map = useMemo(() => face(kind), [kind]), bar = kind === 'bar', body: Mat = bar ? 'white' : 'navy', trim: Mat = bar ? 'red' : 'gold';
  const look = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime + k * 2.3, slide = Math.sin(t * 0.31) * roam;
    g.current.position.set(x + Math.cos(yaw) * slide, 0, z - Math.sin(yaw) * slide);
    // руки: крупье сдаёт и сгребает фишки, бармен трясёт шейкер правой и держит стакан левой
    const [[ls, le], [rs, re]] = arms.current;
    if (bar) { if (rs && re) { rs.rotation.x = -1.2 + Math.sin(t * 13) * 0.18; re.rotation.x = -1.1 + Math.sin(t * 13 + 1) * 0.25; } if (ls && le) { ls.rotation.x = -0.55; le.rotation.x = -0.9; } }
    else for (const [i, [s, e]] of [[0, [ls, le]], [1, [rs, re]]] as const) if (s && e) { const ph = t * 1.4 + i * Math.PI; s.rotation.x = -0.75 + Math.sin(ph) * 0.3; s.rotation.z = (i ? -1 : 1) * (0.08 + Math.max(0, Math.sin(ph * 0.5)) * 0.25); e.rotation.x = -0.7 + Math.cos(ph) * 0.35; }
    // голова — к ближнему игроку в трёх метрах, иначе на стол
    const me = net.me, dx = me.x - g.current.position.x, dz = me.z - g.current.position.z, near = Math.hypot(dx, dz) < 4;
    const want = near ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)))) : Math.sin(t * 0.4) * 0.3;
    head.current.rotation.y += (want - head.current.rotation.y) * 0.06; look.set(0, 0, 0);
  });
  const pivots = (i: number) => (s: THREE.Group | null, e: THREE.Group | null) => { arms.current[i] = [s, e]; };
  return <group ref={g} position={[x, 0, z]} rotation-y={yaw}>
    {/* юбка-постамент на колёсиках и колонна */}
    <Cyl m="dark" p={[0, 0.07, 0]} r1={0.3} r2={0.38} h={0.14} seg={24} /><Cyl m={trim} p={[0, 0.15, 0]} r1={0.31} h={0.03} seg={24} />
    <Cyl m="steel" p={[0, 0.55, 0]} r1={0.17} r2={0.24} h={0.78} seg={20} />{[0.38, 0.62].map(y => <mesh key={y} position={[0, y, 0]} rotation-x={Math.PI / 2} material={plain('dark')} raycast={noRay}><torusGeometry args={[0.2, 0.02, 6, 20]} /></mesh>)}
    {/* торс-бочонок: жилет, манишка, бабочка, пуговицы */}
    <Cyl m={body} p={[0, 1.22, 0]} r1={0.3} r2={0.24} h={0.62} seg={22} /><Cyl m={trim} p={[0, 0.93, 0]} r1={0.25} h={0.04} seg={22} />
    <Box m="cream" p={[0, 1.27, 0.24]} s={[0.2, 0.42, 0.06]} r={[-0.08, 0, 0]} />{[1.12, 1.24].map(y => <Ball key={y} m={trim} p={[0, y, 0.285]} r={0.02} />)}
    {[-1, 1].map(s => <Box key={s} m={bar ? 'navy' : 'red'} p={[s * 0.05, 1.46, 0.28]} s={[0.08, 0.06, 0.03]} r={[0, 0, s * 0.35]} />)}<Ball m={bar ? 'navy' : 'red'} p={[0, 1.46, 0.29]} r={0.025} />
    <Box m={body} p={[0, 1.55, 0]} s={[0.66, 0.1, 0.32]} />{!bar && <Box m="gold" p={[0.17, 1.34, 0.26]} s={[0.1, 0.03, 0.01]} />}
    <Arm side={-1} at={1.5} pivots={pivots(0)} /><Arm side={1} at={1.5} shaker={bar} pivots={pivots(1)} />
    {/* шея-гармошка и голова-экран */}
    {[1.63, 1.67, 1.71].map(y => <Cyl key={y} m="dark" p={[0, y, 0]} r1={0.07} h={0.03} seg={12} />)}
    <group ref={head} position={[0, 1.88, 0]}>
      <Box m={bar ? 'white' : 'cream'} p={[0, 0, 0]} s={[0.38, 0.3, 0.3]} /><mesh position={[0, 0, 0.158]} raycast={noRay}><planeGeometry args={[0.32, 0.24]} /><meshStandardMaterial map={map} emissiveMap={map} emissive="white" emissiveIntensity={1.4} /></mesh>
      {[-1, 1].map(s => <Cyl key={s} m={trim} p={[s * 0.2, 0, 0]} r1={0.06} h={0.04} r={[0, 0, Math.PI / 2]} />)}
      {bar ? <><mesh position={[0, 0.02, 0]} raycast={noRay}><sphereGeometry args={[0.3, 20, 14]} /><meshStandardMaterial color={PAL.lampCold} transparent opacity={0.22} roughness={0.05} /></mesh><Cyl m="red" p={[0, -0.17, 0]} r1={0.24} h={0.05} seg={20} /></>
        : <><Box m="black" p={[0, 0.12, 0]} s={[0.39, 0.04, 0.31]} /><Box m="emerald" p={[0, 0.12, 0.2]} s={[0.36, 0.015, 0.14]} r={[-0.3, 0, 0]} /></>}
      <Cyl m="steel" p={[0.1, 0.22, -0.05]} r1={0.008} h={0.16} seg={6} /><Ball m={bar ? 'lampR' : 'lampG'} p={[0.1, 0.31, -0.05]} r={0.025} />
    </group>
  </group>;
}
