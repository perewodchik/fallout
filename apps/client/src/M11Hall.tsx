// «Всё на зеро» (M11) в залах «Прогресса»: пустая витрина и сейф в «Космосе», машинный зал 45-го этажа.
// Неподвижная мебель — draw() в ZavtraHalls.tsx; здесь то, что меняется: стекло стойки, рычаг, кресло, Регулятор, окна города, свет.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALLS, hallAt } from '@db/shared';
import { net } from './net';
import { lampOf } from './lights';
import { MP, Stencil, type Mat } from './Vault';
import { pic } from './Vault163';

type V3 = [number, number, number];
const noRay = () => {}, Q = Math.PI / 2, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const Bx = ({ m, p, s, r }: { m: Mat; p: V3; s: V3; r?: V3 }) => <mesh position={p} rotation={r} material={MP()[m]} castShadow raycast={noRay}><boxGeometry args={s} /></mesh>;
const Cy = ({ m, p, r, h, rot }: { m: Mat; p: V3; r: number; h: number; rot?: V3 }) => <mesh position={p} rotation={rot} material={MP()[m]} castShadow raycast={noRay}><cylinderGeometry args={[r, r, h, 20]} /></mesh>;

/** Табличка под стеклом: её читают через точку E и просто глазами */
export function CasePlate() {
  const c = HALLS.cosmos, map = useMemo(() => pic(768, 288, g => {
    g.fillStyle = '#c79a3c'; g.fillRect(0, 0, 768, 288); g.strokeStyle = '#5b3d10'; g.lineWidth = 6; g.strokeRect(12, 12, 744, 264); g.fillStyle = '#2e1d06'; g.textAlign = 'center';
    g.font = `700 60px ${FONT}`; g.fillText('ЭКСПОНАТ № 1', 384, 84); g.font = `500 36px ${FONT}`; g.fillText('Регулятор потока установки ЖИВИЦА', 384, 144); g.fillText('Конструктор Г. С. Лучинская', 384, 192); g.font = `700 36px ${FONT}`; g.fillText('НАСТОЯЩИЙ', 384, 244);
  }), []);
  return <mesh position={[c.cx, 0.62, 4.4 + 0.615]} raycast={noRay}><planeGeometry args={[0.96, 0.36]} /><meshStandardMaterial map={map} metalness={0.4} roughness={0.45} /></mesh>;
}

/** Вид с 45-го этажа: огни города гаснут вместе с ним */
function CityWindow({ x, rot, seed }: { x: number; rot: number; seed: number }) {
  const maps = useMemo(() => [0, 1].map(dim => pic(1024, 448, g => {
    const rnd = (i: number) => { const s = Math.sin(i * 12.9898 + seed * 78.2) * 43758.5; return s - Math.floor(s); };
    const a = g.createLinearGradient(0, 0, 0, 448); a.addColorStop(0, '#070b1c'); a.addColorStop(0.62, '#1c2448'); a.addColorStop(1, '#0a0c16'); g.fillStyle = a; g.fillRect(0, 0, 1024, 448);
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(220,230,255,${0.2 + rnd(i) * 0.6})`; g.fillRect(rnd(i + 99) * 1024, rnd(i + 199) * 190, 2, 2); }
    for (let i = 0; i < 46; i++) {
      const X = rnd(i + 300) * 1024, w = 30 + rnd(i + 400) * 60, h = 40 + rnd(i + 500) * 130, y = 448 - h, lit = !dim || i % 2 === 0; g.fillStyle = '#0b0e1a'; g.fillRect(X, y, w, h);
      if (lit) for (let k = 0; k < h / 12; k++) for (let j = 0; j < w / 10 - 1; j++) if (rnd(i * 31 + k * 7 + j) > 0.45) { g.fillStyle = rnd(i + k) > 0.3 ? '#ffd690' : '#ffeec8'; g.fillRect(X + 5 + j * 10, y + 6 + k * 12, 5, 6); }
      if (lit && i % 3 === 0) { g.shadowColor = g.fillStyle = ['#ff5fc0', '#52d0ff', '#ffcf5c'][i % 9 / 3 | 0]; g.shadowBlur = 16; g.fillRect(X, y - 5, w, 6); g.shadowBlur = 0; }
    }
  })), [seed]);
  const mat = useRef<THREE.MeshBasicMaterial>(null!); useFrame(() => { const m = maps[net.legends.flags.m11_sun === 'dark' ? 1 : 0]; if (mat.current.map !== m) { mat.current.map = m; mat.current.needsUpdate = true; } });
  return <group position={[x, 2.75, -1]} rotation-y={rot}>
    <mesh raycast={noRay}><planeGeometry args={[5, 2.2]} /><meshBasicMaterial ref={mat} map={maps[0]} /></mesh>
    {[-1.15, 1.15].map(y => <Bx key={y} m="steel" p={[0, y, 0.05]} s={[5.3, 0.14, 0.14]} />)}{[-2.6, -0.85, 0.85, 2.6].map(q => <Bx key={q} m="steel" p={[q, 0, 0.05]} s={[0.12, 2.3, 0.12]} />)}
  </group>;
}

/** Регулятор: латунный корпус, кварцевая трубка, два вентиля */
function Regulator() {
  return <group><Cy m="gold" p={[0, 0, 0]} r={0.17} h={0.34} /><Cy m="lampB" p={[0, 0.26, 0]} r={0.085} h={0.2} /><Cy m="gold" p={[0, 0.38, 0]} r={0.12} h={0.05} />{[-1, 1].map(s => <group key={s}><Cy m="copper" p={[s * 0.24, 0, 0]} r={0.05} h={0.18} rot={[0, 0, Q]} /><Cy m="gold" p={[s * 0.34, 0, 0]} r={0.1} h={0.03} rot={[0, 0, Q]} /></group>)}</group>;
}

export function SunHall() {
  const s = HALLS.sun, x = s.cx, glass = useRef<THREE.Group>(null!), arm = useRef<THREE.Group>(null!), chair = useRef<THREE.Group>(null!), reg = useRef<THREE.Group>(null!), spare = useRef<THREE.Group>(null!), core = useRef<THREE.MeshStandardMaterial>(null!), rings = useRef<THREE.Group>(null!);
  useFrame(({ clock }, dt) => {
    if (hallAt(net.me.x)?.id !== 'sun') return;
    const w = net.legends.flags, f = net.quest.flags, t = clock.elapsedTime, k = Math.min(1, dt * 5), open = !!(w.m11_open || f.m11_wedge || f.m11_regulator), dark = w.m11_sun === 'dark';
    glass.current.position.y += ((open ? 2.55 : 1.55) - glass.current.position.y) * k; arm.current.rotation.x += ((open ? 0.75 : -0.75) - arm.current.rotation.x) * k;
    const to: V3 = f.m11_wedge ? [x - 6.05, 0, 0.95] : [x - 4.4, 0, 4.7]; chair.current.position.x += (to[0] - chair.current.position.x) * k; chair.current.position.z += (to[2] - chair.current.position.z) * k; chair.current.rotation.y = f.m11_wedge ? Q : 0;
    reg.current.visible = !f.m11_regulator; spare.current.visible = w.m11_sun === 'swapped';
    const hum = 0.9 + Math.sin(t * 2.1) * 0.1, p = dark ? 0.25 + (Math.sin(t * 13) > 0.6 ? 0.2 : 0) : 1; core.current.emissiveIntensity = 2.4 * p * hum; rings.current.rotation.y = t * (dark ? 0.1 : 0.5);
    for (const [n, v] of [['sunCore', 26], ['sunA', 15], ['sunB', 15]] as const) { const l = lampOf(n); if (l) l.intensity = v * (n === 'sunCore' ? p * hum : dark ? 0.35 : 1); }
  });
  return <>
    {/* ядро «Солнца-1» в стеклянной колонне */}
    <mesh position={[x, 3.4, -8.4]} raycast={noRay}><sphereGeometry args={[0.95, 32, 24]} /><meshStandardMaterial ref={core} color="#fff0c8" emissive="#ffb13a" emissiveIntensity={2.4} /></mesh>
    <group ref={rings} position={[x, 3.4, -8.4]}>{[0, 1, 2].map(i => <mesh key={i} rotation={[Q + (i - 1) * 0.5, i, 0]} material={MP().gold} raycast={noRay}><torusGeometry args={[1.25 + i * 0.16, 0.035, 8, 48]} /></mesh>)}</group>
    {/* гнездо в стойке: Регулятор, а потом переходник или пустота */}
    <group ref={reg} position={[x, 1.42, -6]}><Regulator /></group>
    <group ref={spare} position={[x, 1.4, -6]}><Bx m="steel" p={[0, 0, 0]} s={[0.46, 0.34, 0.22]} /><Bx m="yellow" p={[0, 0.02, 0.115]} s={[0.3, 0.08, 0.01]} />{[-1, 1].map(q => <Cy key={q} m="copper" p={[q * 0.3, 0, 0]} r={0.05} h={0.16} rot={[0, 0, Q]} />)}<Bx m="lampG" p={[0.14, 0.12, 0.115]} s={[0.05, 0.05, 0.01]} /></group>
    <group ref={glass} position={[x, 1.55, -5.72]}><mesh raycast={noRay}><planeGeometry args={[1.5, 0.98]} /><meshStandardMaterial color="#bfe6f4" transparent opacity={0.28} roughness={0.08} metalness={0.2} side={THREE.DoubleSide} /></mesh>{[-0.49, 0.49].map(y => <Bx key={y} m="gold" p={[0, y, 0]} s={[1.56, 0.05, 0.05]} />)}</group>
    {/* рычаг на пульте у западной стены */}
    <group ref={arm} position={[x - 6.7, 1.1, 0.5]} rotation-x={-0.75}><Cy m="steel" p={[0, 0.34, 0]} r={0.035} h={0.7} /><Cy m="red" p={[0, 0.72, 0]} r={0.055} h={0.24} rot={[Q, 0, 0]} /></group>
    {/* кресло генерального директора */}
    <group ref={chair} position={[x - 4.4, 0, 4.7]}><Bx m="velvet" p={[0, 0.44, 0.02]} s={[0.6, 0.16, 0.6]} /><Bx m="velvet" p={[0, 0.94, -0.3]} s={[0.64, 0.95, 0.12]} /><Bx m="gold" p={[0, 1.45, -0.3]} s={[0.68, 0.07, 0.15]} />{[-1, 1].map(q => <group key={q}><Bx m="wood" p={[q * 0.36, 0.64, 0]} s={[0.08, 0.07, 0.6]} /><Bx m="wood" p={[q * 0.3, 0.18, 0.26]} s={[0.07, 0.36, 0.07]} /><Bx m="wood" p={[q * 0.3, 0.18, -0.28]} s={[0.07, 0.36, 0.07]} /><Bx m="wood" p={[q * 0.36, 0.5, 0.26]} s={[0.07, 0.26, 0.07]} /></group>)}</group>
    <CityWindow x={s.x1 - 0.5} rot={-Q} seed={1} /><CityWindow x={s.x0 + 0.5} rot={Q} seed={2} />
    <Stencil text="СОЛНЦЕ-1" pos={[x, 6, -6.15]} rot={[0, 0, 0]} w={3.4} h={0.6} color="#ffcf5c" /><Stencil text="ДЕРЖАТЬ" pos={[x - 6.38, 0.66, 0.5]} rot={[0, Q, 0]} w={1.4} h={0.34} /><Stencil text="ДИРЕКТОР НА СВЯЗИ" pos={[x + 6.08, 0.66, -1]} rot={[0, -Q, 0]} w={1.6} h={0.3} />
  </>;
}
