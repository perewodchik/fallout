// Возвращение в Убежище 67 (M09): что изменилось дома — объявления, пустые канистры, водоочистка, потоп, рынок или замок. Стены и мебель — Vault.tsx.
// Точки, люди и разговоры — packages/shared/src/legends/m09.ts, ход дела — legends/M09.ts на сервере. Здесь только вид.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GATE67, M09, M09_DWELLERS, NPCS, RULE67, type Npc, type Rule67 } from '@db/shared';
import { flagOn, net } from './net';
import { basicMat, stdMat } from './style/materials';
import { PAL } from './style/palette';
import { Inst, SNpc, type P } from './Surface';
import { OnLevel } from './Vault';
import { VaultSign } from './VaultSign';
import { pic } from './Vault163';

const PI = Math.PI, H = PI / 2, noRay = () => {}, flag = (k: string) => !!net.quest.flags[k], IDS = new Set(M09_DWELLERS.map(d => d.id));
const seen = (n: Npc) => (!n.show || flagOn(n.show)) && (!n.gone || !flagOn(n.gone));
/** Перерисовать, когда меняются флаги задания */
function useFlags() { const v = useRef(-1), [, set] = useState(0); useFrame(() => { if (net.questVersion !== v.current) { v.current = net.questVersion; set(n => n + 1); } }); }
function Person({ n }: { n: Npc }) { const [on, set] = useState(false); useFrame(() => { const v = seen(n); if (v !== on) set(v); }); return on ? <SNpc n={n} /> : null; }

const CANS: P[] = [[-6.2, 8.5, 0.3, 1], [-5.4, 8.7, 1.2, 1], [-4.3, 8.6, -0.4, 1], [-3.1, 8.5, 0.8, 1], [-7.7, 8.7, 2, 1]];
const GOODS: P[] = [[9.4, 5, 0.2, 1, 0.8], [10.1, 4.95, -0.3, 1, 0.8]], KIT: P[] = [[10.7, 5, 0.1, 1, 0.8]], PLANTS: P[] = [[-2.9, -9.6, 0, 1], [7.4, 3.6, 1, 1]], BOXES: P[] = [[11.7, 6.4, 0.3, 1], [12.4, 7, -0.2, 1]];

/** Стеклянная колба малой ЖИВИЦЫ на пульте водоочистки: сухая, пока не открыты оба вентиля */
function Purifier() {
  const [x, z] = [88.3, 18.6], m = useMemo(() => ({ glass: stdMat({ color: PAL.lampCold, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }), water: stdMat({ color: PAL.teal, emissive: PAL.teal, emissiveIntensity: 0.5, transparent: true, opacity: 0.75, roughness: 0.2 }), cap: stdMat({ color: PAL.steel, metalness: 0.6, roughness: 0.5 }), lamp: stdMat({ color: PAL.rustDark, emissive: PAL.danger, emissiveIntensity: 2 }), drop: basicMat({ color: PAL.cream, transparent: true, opacity: 0.6 }) }), []);
  useEffect(() => () => Object.values(m).forEach(q => q.dispose()), [m]);
  const water = useRef<THREE.Mesh>(null!), drops = useRef<THREE.Group>(null!), k = useRef(flag('m09_water') ? 1 : 0);
  useFrame(({ clock }, dt) => {
    k.current = Math.max(0, Math.min(1, k.current + (flag('m09_water') ? dt / 5 : -dt))); const v = Math.max(0.02, k.current); water.current.scale.y = v; water.current.position.y = 1.18 + 0.6 * v; water.current.visible = k.current > 0.01;
    m.lamp.emissive.set(flag('m09_water') ? PAL.radGreen : flag('m09_node_off') ? PAL.amber : PAL.danger); drops.current.visible = k.current > 0.9;
    drops.current.children.forEach((c, i) => { c.position.y = 1.2 + ((clock.elapsedTime * 0.5 + i / 7) % 1) * 1.15; });
  });
  return <group position={[x, 0, z]}><mesh position-y={1.14} material={m.cap} raycast={noRay}><cylinderGeometry args={[0.34, 0.38, 0.1, 28]} /></mesh><mesh position-y={2.44} material={m.cap} raycast={noRay}><cylinderGeometry args={[0.36, 0.3, 0.14, 28]} /></mesh>
    <mesh ref={water} material={m.water} raycast={noRay}><cylinderGeometry args={[0.25, 0.25, 1.2, 24]} /></mesh><mesh position-y={1.79} material={m.glass} raycast={noRay}><cylinderGeometry args={[0.3, 0.3, 1.2, 28, 1, true]} /></mesh>
    <group ref={drops}>{Array.from({ length: 7 }, (_, i) => <mesh key={i} position={[Math.cos(i * 2.4) * 0.13, 0, Math.sin(i * 2.4) * 0.13]} material={m.drop} raycast={noRay}><sphereGeometry args={[0.03 + (i % 3) * 0.01, 10, 8]} /></mesh>)}</group>
    <mesh position={[0, 2.6, 0]} material={m.lamp} raycast={noRay}><sphereGeometry args={[0.08, 16, 12]} /></mesh></group>;
}
/** После перегрузки реактора нижний зал и тоннель затоплены; насосы откачают воду за минуту */
function Flood() {
  const g = useRef<THREE.Group>(null!), y = useRef(flag('m09_water') ? 0 : 0.26), mat = useMemo(() => {
    const map = pic(512, 512, c => { c.fillStyle = PAL.leafDark; c.fillRect(0, 0, 512, 512); c.lineCap = 'round'; for (let i = 0; i < 150; i++) { const a = i * 2.4, x = (i * 137) % 512, y0 = (i * 211) % 512, r = 14 + (i % 7) * 7; c.strokeStyle = i % 3 ? PAL.navy : PAL.teal; c.globalAlpha = 0.18 + (i % 5) * 0.08; c.lineWidth = 2 + (i % 4); for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { c.beginPath(); c.arc(x + dx, y0 + dy, r, a, a + 1.7); c.stroke(); } } });
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(5, 5); return stdMat({ map, emissive: PAL.radGreen, emissiveMap: map, emissiveIntensity: 0.12, transparent: true, opacity: 0.8, roughness: 0.08, metalness: 0.15, depthWrite: false });
  }, []); useEffect(() => () => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  useFrame(({ clock }, dt) => { const dry = !flag('m09_r_chaos') || flag('m09_water'); y.current = dry ? Math.max(0, y.current - dt * 0.26 / 60) : 0.26; g.current.visible = flag('m09_r_chaos') && y.current > 0.01; g.current.position.y = y.current + Math.sin(clock.elapsedTime * 0.8) * 0.008; mat.map!.offset.set(Math.sin(clock.elapsedTime * 0.12) * 0.2, clock.elapsedTime * 0.012); });
  return <group ref={g}>{[[94, 29.25, 28, 23.5], [94, 14.5, 12, 6], [94, 10, 20, 3]].map(([x, z, w, d], i) => <mesh key={i} position={[x, 0, z]} rotation-x={-H} material={mat} raycast={noRay}><planeGeometry args={[w, d]} /></mesh>)}</group>;
}

export function Home67() {
  useFlags(); const people = useMemo(() => NPCS.filter(n => IDS.has(n.id) && n.x < 250), []); if (!flag('m09_call')) return null;
  const rule = (Object.keys(RULE67) as Rule67[]).find(r => flag(`m09_r_${r}`)) ?? 'gluh', wet = flag('m09_water'), open = flag('m09_open'), close = flag('m09_close'), take = flag('m09_take');
  return <group name="home67">
    <OnLevel n={1}>{people.map(n => <Person key={n.id} n={n} />)}
      <VaultSign text={open ? 'РЫНОК 67. ВХОД СВОБОДНЫЙ' : take ? 'ДОЛЯ ХОЗЯЕВ — КАЖДОЕ УТРО, 8:00' : close ? 'МЫ ЗАКРЫЛИ ЕЁ САМИ' : RULE67[rule].order} pos={[-5.5, 4.3, 10.98]} rot={PI} w={5} h={0.5} edge={take ? PAL.danger : PAL.mustard} />
      <VaultSign text={wet ? 'ВОДА ЕСТЬ. ПЕЙТЕ МЕДЛЕННО' : 'ВОДА: 2 КРУЖКИ В ДЕНЬ'} pos={[5.5, 4.3, 10.98]} rot={PI} w={4} h={0.44} />
      {!open && <Inst name="metal_jerrycan" list={CANS} />}{open && <><Inst name="cardboard_box_01" list={GOODS} /><Inst name="medical_box" list={KIT} /><Inst name="wooden_military_crate" list={BOXES} /><Inst name="potted_plant_02" list={PLANTS} /></>}
    </OnLevel>
    <OnLevel n={3}><VaultSign text="ВОДООЧИСТКА · МАЛАЯ ЖИВИЦА" pos={[86.8, 4.3, 17.8]} w={3.2} h={0.4} /><Purifier /><Flood /></OnLevel>
  </group>;
}
/** Что видно в открытую дверь: свод пещеры, лампы цепочкой и светлый атриум в глубине */
export function Behind67() {
  const map = useMemo(() => pic(512, 512, g => {
    g.fillStyle = PAL.rustDark; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9; i++) { const r = 250 - i * 23; g.fillStyle = i % 2 ? PAL.woodDark : PAL.sandDark; g.globalAlpha = 0.3 + i * 0.05; g.beginPath(); g.ellipse(256, 290 - i * 2, r, r * 0.86, 0, 0, PI * 2); g.fill(); }
    g.globalAlpha = 1; const l = g.createRadialGradient(256, 285, 8, 256, 285, 74); l.addColorStop(0, PAL.lampSoft); l.addColorStop(0.6, PAL.lampWarm); l.addColorStop(1, PAL.sandDark); g.fillStyle = l; g.beginPath(); g.ellipse(256, 285, 66, 58, 0, 0, PI * 2); g.fill();
    g.fillStyle = PAL.navy; for (const x of [226, 280]) g.fillRect(x, 262, 9, 62); g.fillStyle = PAL.sandDark; g.beginPath(); g.moveTo(206, 322); g.lineTo(306, 322); g.lineTo(440, 512); g.lineTo(72, 512); g.fill();
    g.fillStyle = PAL.lampSoft; for (let i = 0; i < 5; i++) { const k = 1 - i * 0.17; g.beginPath(); g.arc(256, 285 - 190 * k, 9 * k, 0, PI * 2); g.fill(); }
  }), []); useEffect(() => () => map.dispose(), [map]);
  return <mesh position={[0, 2.75, 11.9]} rotation-y={PI} raycast={noRay}><circleGeometry args={[3.2, 48]} /><meshStandardMaterial map={map} emissive={PAL.cream} emissiveMap={map} emissiveIntensity={0.55} roughness={1} /></mesh>;
}
/** Ручной привод снаружи и ящик у переговорного устройства */
export function Gate67Props() {
  useFlags(); const w = useRef<THREE.Group>(null!), m = useMemo(() => stdMat({ color: PAL.danger, roughness: 0.6, metalness: 0.3 }), []), box = useMemo((): P[] => [[M09.com[0] + 0.55, M09.com[1] - 0.9, -H, 1]], []); useEffect(() => () => m.dispose(), [m]);
  useFrame((_, dt) => { if (net.vitals.use && Math.hypot(net.me.x - M09.crank[0], net.me.z - M09.crank[1]) < 1.8) w.current.rotation.x += dt * 2; });
  return <><group ref={w} position={[GATE67.x - 3.55, 1.25, M09.crank[1]]}><mesh rotation-y={H} material={m} raycast={noRay}><torusGeometry args={[0.36, 0.045, 14, 36]} /></mesh>{[0, H].map(a => <mesh key={a} rotation-x={a} material={m} raycast={noRay}><boxGeometry args={[0.05, 0.7, 0.06]} /></mesh>)}</group>{flag('m09_close') && <Inst name="medical_box" list={box} />}</>;
}
