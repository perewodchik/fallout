// Передача «Помнящие» у вышки «Волна» (L10): поворотная антенна, фургон с тарелкой-глушилкой, луч с крана, помехи на слух и строка «Эфир: 2 из 4».
// Где что — packages/shared/src/legends/efir.ts, ход — apps/server/src/legends/Efir.ts
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { EFIR_ANT, EFIR_NEED, ENEMIES, ES, VOLNA, floorAt, levelAt } from '@db/shared';
import { CarShell } from './cars';
import { net, lerpAngle } from './net';
import { audioGraph } from './sfx';
import { Build, Static } from './Vault';

const H = Math.PI / 2, noRay = () => {};
const efir = () => net.mednogorsk?.l10;

// ——— помехи на слух: шипение у вышки тем громче, чем хуже приём ———
let noise: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
function hiss(level: number) {
  const a = audioGraph(); if (!a || a.ctx.state !== 'running') return;
  if (level <= 0.001) { if (noise) { const n = noise; noise = null; n.gain.gain.setTargetAtTime(0, a.ctx.currentTime, 0.12); n.src.stop(a.ctx.currentTime + 0.8); } return; }
  if (!noise) {
    const b = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate), d = b.getChannelData(0); let p = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; p = p * 0.86 + w * 0.14; d[i] = (w * 0.45 + p * 1.4) * (Math.random() < 0.0006 ? 2.4 : 1); }
    const src = a.ctx.createBufferSource(), gain = a.ctx.createGain(), f = a.ctx.createBiquadFilter(); src.buffer = b; src.loop = true; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.5; gain.gain.value = 0; src.connect(f).connect(gain).connect(a.master); src.start(); noise = { src, gain };
  }
  noise.gain.gain.setTargetAtTime(level, a.ctx.currentTime, 0.15);
}

// ——— антенна у восточной стены: столб с ручкой, наверху «ёлочка» ———
const post = (b: Build) => {
  b.cyl('concrete', 0, 0.1, 0, 0.34, 0.2, undefined, 0.38, 18).cyl('steel', 0, 1.7, 0, 0.055, 3.4).box('green', 0, 1.12, 0.1, 0.34, 0.42, 0.16).box('yellow', 0, 1.42, 0.1, 0.36, 0.05, 0.18);
  for (const s of [-1, 1]) b.box('rust', s * 0.3, 0.5, 0, 0.04, 1.05, 0.04, [0, 0, s * 0.55]); b.box('black', -1.2, 2.9, 0, 2.4, 0.03, 0.03, [0, 0, 0.1]);
};
const yagi = (b: Build) => { b.box('steel', 0, 0, 0, 0.05, 0.05, 2.5); for (let i = 0; i < 7; i++) b.box(i === 1 ? 'red' : 'lime', 0, 0, -1.15 + i * 0.38, 1.5 - i * 0.14, 0.03, 0.03); b.box('dark', 0, -0.12, -0.78, 0.2, 0.2, 0.14); };
const crank = (b: Build) => { b.cyl('steel', 0, 0, 0, 0.11, 0.03, [H, 0, 0], 0.11, 22).box('steel', 0.07, 0, 0.03, 0.14, 0.03, 0.03).cyl('red', 0.14, 0, 0.09, 0.025, 0.12, [H, 0, 0]); };
function Antenna() {
  const top = useRef<THREE.Group>(null!), arm = useRef<THREE.Group>(null!), y = floorAt(EFIR_ANT.x, EFIR_ANT.z), lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#201010', emissive: '#ff4a2a', emissiveIntensity: 1 }), []);
  useFrame((_, dt) => {
    const s = efir(), k = 1 - Math.exp(-dt * 6); if (!s) return; const to = s.ant / EFIR_ANT.steps * Math.PI * 2;
    top.current.rotation.y = lerpAngle(top.current.rotation.y, to, k); arm.current.rotation.z = lerpAngle(arm.current.rotation.z, -to * 3, k);
    const clean = !s.live || s.clean >= 1; lamp.emissive.set(clean ? '#4aff6a' : s.clean > 0.6 ? '#ffc040' : '#ff3a20'); lamp.emissiveIntensity = s.live ? 2.6 : 0.5;
  });
  return <group position={[EFIR_ANT.x, y, EFIR_ANT.z]}>
    <Static make={post} /><group ref={top} position-y={3.45}><Static make={yagi} /></group><group ref={arm} position={[0, 1.12, 0.2]}><Static make={crank} /></group>
    <mesh position={[0, 1.36, 0.19]} material={lamp} raycast={noRay}><sphereGeometry args={[0.035, 14, 10]} /></mesh>
  </group>;
}

/** Луч прожектора с крана Горы: виден, пока едет и стоит фургон, если в эфире голос Шурупа */
function Beam() {
  const g = useRef<THREE.Mesh>(null!), pool = useRef<THREE.Mesh>(null!), a = useMemo(() => new THREE.Vector3(520, 150, 250), []), b = useMemo(() => new THREE.Vector3(), []), d = useMemo(() => new THREE.Vector3(), []), up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  useFrame(() => {
    const s = efir(), v = s?.live && s.slots.includes('live_shurup') && (s.van === 'come' || s.van === 'jam') ? [...net.enemies.values()].find(e => e.type === 'jamvan') : undefined;
    g.current.visible = pool.current.visible = !!v; if (!v) return;
    const y = floorAt(v.view.x, v.view.z); b.set(v.view.x, y, v.view.z); d.copy(a).sub(b); const l = d.length();
    g.current.position.copy(b).addScaledVector(d, 0.5); g.current.scale.set(1, l, 1); g.current.quaternion.setFromUnitVectors(up, d.normalize()); pool.current.position.set(b.x, y + 0.06, b.z);
  });
  return <>
    <mesh ref={g} visible={false} raycast={noRay} renderOrder={3}><cylinderGeometry args={[0.7, 4.2, 1, 28, 1, true]} /><meshBasicMaterial color="#fff0c4" transparent opacity={0.075} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} /></mesh>
    <mesh ref={pool} visible={false} rotation-x={-H} raycast={noRay} renderOrder={3}><circleGeometry args={[4.2, 36]} /><meshBasicMaterial color="#fff0c4" transparent opacity={0.16} depthWrite={false} blending={THREE.AdditiveBlending} /></mesh>
  </>;
}

/** Всё, что передача ставит у вышки (зовёт Volna.tsx) */
export function EfirWorld() {
  useFrame(() => {
    const s = efir(), d = Math.hypot(net.me.x - VOLNA.studio[0], net.me.z - VOLNA.studio[1]), near = levelAt(net.me.x) === 4 ? Math.max(0, 1 - d / 70) : 0;
    hiss(!s?.live ? 0 : near * (s.pause === 'tune' ? 0.05 + (1 - s.clean) * 0.3 : s.pause === 'jam' ? 0.2 : 0.006));
  });
  return <><Antenna /><Beam /></>;
}

// ——— фургон Свидетелей: пикап с фанерной будкой, на крыше тарелка ———
const booth = (b: Build) => {
  b.box('wood', 0, 1.42, 1.28, 1.78, 1.16, 2.1).box('rust', 0, 2.02, 1.28, 1.86, 0.06, 2.2).box('dark', 0, 1.42, 2.34, 0.9, 1, 0.03).box('steel', 0.3, 1.42, 2.37, 0.04, 0.2, 0.04);
  for (const s of [-1, 1]) { b.box('dark', s * 0.91, 1.42, 1.28, 0.03, 0.08, 2.1).box('hazard', s * 0.91, 1.05, 1.28, 0.03, 0.14, 2.08); b.cyl('yellow', s * 0.92, 1.6, 1.28, 0.26, 0.02, [0, 0, H], 0.26, 28).cyl('black', s * 0.93, 1.6, 1.28, 0.08, 0.03, [0, 0, H]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; b.box('black', s * 0.935, 1.6 + Math.sin(a) * 0.16, 1.28 + Math.cos(a) * 0.16, 0.02, 0.1, 0.14, [a, 0, 0]); } }
  b.box('tech', -0.5, 2.2, 1.9, 0.6, 0.34, 0.5).cyl('black', -0.1, 2.14, 1.6, 0.03, 0.9, [H, 0, 0.4]).cyl('steel', 0, 2.3, 1.15, 0.05, 0.6);
};
const dishCap = (() => { const g = new THREE.SphereGeometry(1.15, 34, 12, 0, Math.PI * 2, 0, 0.82); g.translate(0, -1.15, 0); g.rotateX(-H); return g; })();
/** Модель врага «jamvan»: едет по команде сервера; тарелка разбита — висит набок и дымит */
export function JamVan({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), dish = useRef<THREE.Group>(null!), rings = useRef<THREE.Group>(null!), spin = useRef(0), last = useRef<{ x: number; z: number } | null>(null), yaw = useRef<number | null>(null);
  const [hp, setHp] = useState(1), [off, setOff] = useState(false);
  const metal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#8d938c', metalness: 0.65, roughness: 0.45, side: THREE.DoubleSide }), []), tip = useMemo(() => new THREE.MeshStandardMaterial({ color: '#2a0a05', emissive: '#ff4a1a', emissiveIntensity: 2 }), []), wave = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ff8a50', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), []);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return; const t = clock.elapsedTime, broken = !!((v.fl ?? 0) & 4), jam = efir()?.van === 'jam' && !broken;
    g.current.position.set(v.x, floorAt(v.x, v.z), v.z); yaw.current = yaw.current === null ? v.yaw : lerpAngle(yaw.current, v.yaw, 1 - Math.exp(-dt * 10)); g.current.rotation.y = yaw.current + Math.PI;
    if (last.current) spin.current += ((v.x - last.current.x) * Math.sin(yaw.current) + (v.z - last.current.z) * Math.cos(yaw.current)); last.current = { x: v.x, z: v.z };
    if (Math.abs(v.hp - hp) > 0.004) setHp(v.hp); if (broken !== off) setOff(broken);
    const aim = Math.atan2(-(VOLNA.mast[0] - v.x), -(VOLNA.mast[1] - v.z)) - g.current.rotation.y, k = 1 - Math.exp(-dt * 4);
    dish.current.rotation.y = lerpAngle(dish.current.rotation.y, aim, k); dish.current.rotation.z += ((broken ? 1.25 : 0) - dish.current.rotation.z) * k; dish.current.rotation.x += ((broken ? -0.5 : jam ? 0.42 + Math.sin(t * 22) * 0.012 : 0.2) - dish.current.rotation.x) * k;
    tip.emissiveIntensity = jam ? 2.5 + Math.sin(t * 18) * 1.4 : 0.1; rings.current.visible = jam; rings.current.children.forEach((r, i) => { const q = (t * 0.7 + i / 3) % 1; r.position.z = -0.6 - q * 7; r.scale.setScalar(0.4 + q * 2.4); }); wave.opacity = 0.2 + Math.sin(t * 9) * 0.06;
  });
  return <group ref={g} name="jamvan">
    <CarShell type="farmer" a="#6b5a3c" b="#8d8468" spin={spin} /><Static make={booth} />
    <group ref={dish} position={[0, 2.62, 1.15]}>
      <mesh geometry={dishCap} material={metal} castShadow /><mesh material={metal} position={[0, 0, -0.36]} rotation-x={H}><cylinderGeometry args={[0.015, 0.02, 0.7, 10]} /></mesh><mesh material={tip} position={[0, 0, -0.72]}><sphereGeometry args={[0.06, 14, 10]} /></mesh>
      <group ref={rings} visible={false}>{[0, 1, 2].map(i => <mesh key={i} material={wave} raycast={noRay}><torusGeometry args={[0.8, 0.035, 8, 40]} /></mesh>)}</group>
    </group>
    {!off && hp < 0.999 && net.enemies.get(id)?.view.state !== ES.Dead && <Html position={[0, 3.7, 1.1]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className="ehp"><b>{ENEMIES.jamvan.name}</b><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>}
  </group>;
}

const WHY: Record<string, string> = { tune: 'Голос тонет в шипении', jam: 'Голос на паузе: глушат', wait: 'Передача ждёт вас у вышки', mother: 'Голос на паузе: на частоте Мать Атома', wild: 'Слушателям мешают', final: 'Последнее слово за вами' };
/** Строка наверху экрана, пока идёт передача; что делать — в цели слева */
export function EfirBar() {
  const s = efir(); if (!s?.live || levelAt(net.me.x) !== 4) return null; const n = Math.min(EFIR_NEED, s.scene + 1);
  return <div className="efirbar"><b>{s.scene >= EFIR_NEED ? 'Эфир: последнее слово' : `Эфир: ${n} из ${EFIR_NEED}`}</b><span>{WHY[s.pause] ?? 'Голос звучит'}</span>
    {s.pause === 'tune' && <i><u style={{ width: `${Math.round(s.clean * 100)}%` }} /></i>}</div>;
}
