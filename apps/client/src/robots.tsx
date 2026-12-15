// Машины Купола: турель у гермодвери и робот-уборщик РУ-3 «Пылесос». Свои процедурные модели в стиле уровня
// (готовых CC0-моделей турели и робота в проекте пока нет — см. вопросы в STATUS.md). Позиции — из снимков сервера, как у врагов.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { ES, ENEMIES, floorAt } from '@db/shared';
import { net, lerpAngle } from './net';

const M = {
  body: new THREE.MeshStandardMaterial({ color: '#59636b', metalness: 0.7, roughness: 0.4 }),
  dark: new THREE.MeshStandardMaterial({ color: '#23292e', metalness: 0.8, roughness: 0.4 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 0.2, roughness: 0.6 }),
  shell: new THREE.MeshStandardMaterial({ color: '#d9d2bd', metalness: 0.2, roughness: 0.45 }),
  brush: new THREE.MeshStandardMaterial({ color: '#3d3226', roughness: 1 }),
  postBlue: new THREE.MeshStandardMaterial({ color: '#2e5c8a', metalness: 0.45, roughness: 0.5 }),
  mowerGreen: new THREE.MeshStandardMaterial({ color: '#3d6e3a', metalness: 0.35, roughness: 0.55 }),
  mowerOrange: new THREE.MeshStandardMaterial({ color: '#d66824', metalness: 0.35, roughness: 0.5 }),
  white: new THREE.MeshStandardMaterial({ color: '#e6e2d5', metalness: 0.2, roughness: 0.5 }),
};
const lampMat = () => new THREE.MeshStandardMaterial({ color: '#200', emissive: '#ff3020', emissiveIntensity: 2 });
/** Цвет лампы: свой (взломан) — зелёный, чужой — красный, спит/выключен — тусклый жёлтый */
function lampColor(ally: boolean, active: boolean) { return ally ? '#45ff7a' : active ? '#ff3020' : '#a08a40'; }

export function Robot({ id }: { id: number }) {
  const type = net.enemies.get(id)?.type ?? 'turret';
  if (type === 'turret') return <Turret id={id} />;
  if (type === 'target' || type === 'dummy') return <RangeTarget id={id} bag={type === 'dummy'} />;
  if (type === 'postman') return <Postman id={id} />;
  if (type === 'mower') return <Mower id={id} />;
  if (type === 'traffic_bot') return <TrafficBot id={id} />;
  return <Vacuum id={id} />;
}

function useHp(id: number) {
  const [hp, setHp] = useState(1), [dead, setDead] = useState(false), [ally, setAlly] = useState(false);
  const sync = (v: { hp: number; state: number; aim: boolean }) => {
    if (Math.abs(v.hp - hp) > 0.001) setHp(v.hp);
    if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    if (v.aim !== ally) setAlly(v.aim);
  };
  return { hp, dead, ally, sync };
}
function HpBar({ id, hp, dead, ally, y }: { id: number; hp: number; dead: boolean; ally: boolean; y: number }) {
  const def = ENEMIES[net.enemies.get(id)?.type ?? 'turret'];
  if (dead || hp >= 0.999) return null;
  return <Html position={[0, y, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className={`ehp${ally ? ' ally' : ''}`}>{ally && <b>{def?.name} · свой</b>}<i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>;
}

const TGT = { paper: new THREE.MeshStandardMaterial({ color: '#e4d9bd', roughness: 0.9 }), red: new THREE.MeshStandardMaterial({ color: '#b5301f', roughness: 0.8 }), sack: new THREE.MeshStandardMaterial({ color: '#9a7d52', roughness: 1 }), rope: new THREE.MeshStandardMaterial({ color: '#5b4526', roughness: 1 }) };
/** Тир охраны: фанерная мишень с кругами или мешок-чучело. Качается от попадания, сбитая — ложится */
function RangeTarget({ id, bag }: { id: number; bag: boolean }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), hitAt = useRef(0), st = useHp(id);
  useEffect(() => net.onFx(f => { if (f.k === 'hit' && f.eid === id) hitAt.current = performance.now(); }), [id]);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const t = (performance.now() - hitAt.current) / 1000, swing = t < 0.8 ? Math.sin(t * 22) * 0.22 * (1 - t / 0.8) : 0;
    body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, v.state === ES.Dead ? -1.5 : swing, 1 - Math.exp(-dt * 10));
  });
  return (
    <group ref={g}><group ref={body}>
      <mesh position-y={0.5} material={TGT.rope} castShadow><cylinderGeometry args={[0.035, 0.05, 1, 8]} /></mesh>
      {bag ? <>
        <mesh position-y={1.08} material={TGT.sack} castShadow><capsuleGeometry args={[0.25, 0.42, 6, 14]} /></mesh><mesh position-y={1.6} material={TGT.sack} castShadow><sphereGeometry args={[0.16, 14, 10]} /></mesh>
        {[0.94, 1.22].map(y => <mesh key={y} position-y={y} rotation-x={Math.PI / 2} material={TGT.rope}><torusGeometry args={[0.255, 0.018, 6, 20]} /></mesh>)}
        <mesh position-y={1.28} rotation-z={Math.PI / 2} material={TGT.rope}><cylinderGeometry args={[0.03, 0.03, 0.9, 8]} /></mesh>
      </> : <>
        <mesh position-y={1.15} material={TGT.paper} castShadow><boxGeometry args={[0.66, 0.9, 0.04]} /></mesh><mesh position-y={1.68} material={TGT.paper} castShadow><boxGeometry args={[0.3, 0.26, 0.04]} /></mesh>
        {([[0.27, TGT.red], [0.19, TGT.paper], [0.11, TGT.red]] as const).map(([r, m], i) => <mesh key={i} position={[0, 1.18, 0.024 + i * 0.003]} material={m}><circleGeometry args={[r, 28]} /></mesh>)}
      </>}
    </group><HpBar id={id} hp={st.hp} dead={st.dead} ally={false} y={2.05} /></group>
  );
}

/** Турель: тумба на полу, поворотная голова с двумя стволами, лампа «друг/враг», вспышка на выстреле */
function Turret({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), flash = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), shotAt = useRef(0);
  const st = useHp(id);
  useEffect(() => net.onFx(f => { if (f.k === 'eshot' && f.eid === id) shotAt.current = performance.now(); }), [id]);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v);
    g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead, active = v.state !== ES.Idle;
    head.current.rotation.y = lerpAngle(head.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 12));
    head.current.rotation.x = THREE.MathUtils.lerp(head.current.rotation.x, dead ? 0.55 : 0, 1 - Math.exp(-dt * 4));
    lamp.emissive.set(dead ? '#000' : lampColor(v.aim, active));
    flash.current.visible = performance.now() - shotAt.current < 70;
  });
  return (
    <group ref={g}>
      <mesh position-y={0.4} material={M.dark} castShadow><cylinderGeometry args={[0.32, 0.42, 0.8, 16]} /></mesh>
      <mesh position-y={0.82} material={M.stripe}><cylinderGeometry args={[0.36, 0.36, 0.06, 16]} /></mesh>
      <group ref={head} position-y={1.1}>
        <mesh material={M.body} castShadow><boxGeometry args={[0.62, 0.42, 0.66]} /></mesh>
        <mesh position={[0, 0.22, -0.05]} material={M.stripe}><boxGeometry args={[0.64, 0.05, 0.4]} /></mesh>
        {[-0.13, 0.13].map(x => <mesh key={x} position={[x, -0.02, 0.6]} rotation-x={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.05, 0.05, 0.6, 10]} /></mesh>)}
        <mesh position={[0, 0.08, 0.34]} material={lamp}><sphereGeometry args={[0.07, 12, 8]} /></mesh>
        <mesh ref={flash} position={[0, -0.02, 0.95]} visible={false}><sphereGeometry args={[0.14, 8, 6]} /><meshBasicMaterial color="#ffd27a" /></mesh>
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.75} />
    </group>
  );
}

/** «Пылесос»: низкий круглый корпус с бампером, купол-экран с «лицом», две крутящиеся щётки, антенна с лампой */
function Vacuum({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), brushes = useRef<THREE.Group[]>([]);
  const lamp = useMemo(lampMat, []), face = useMemo(() => new THREE.MeshStandardMaterial({ color: '#081008', emissive: '#59ff7a', emissiveIntensity: 1.2 }), []);
  const last = useRef<{ x: number; z: number } | null>(null), speed = useRef(0), atk = useRef(0);
  const st = useHp(id);
  useEffect(() => net.onFx(f => { if (f.k === 'atk' && f.eid === id) atk.current = performance.now(); }), [id]);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v);
    g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    if (last.current && dt > 0) speed.current = THREE.MathUtils.lerp(speed.current, Math.hypot(v.x - last.current.x, v.z - last.current.z) / dt, 1 - Math.exp(-dt * 8));
    last.current = { x: v.x, z: v.z };
    const dead = v.state === ES.Dead, cleaning = performance.now() - atk.current < 600;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.3 : cleaning ? Math.sin(clock.elapsedTime * 40) * 0.06 : 0, 1 - Math.exp(-dt * 6));
    const spin = dead ? 0 : (speed.current * 6 + (cleaning ? 30 : 0)) * dt;
    brushes.current.forEach((b, i) => { if (b) b.rotation.y += i ? -spin : spin; });
    const moving = speed.current > 0.2 || v.aim;
    lamp.emissive.set(dead ? '#000' : lampColor(v.aim, moving));
    face.emissive.set(dead ? '#000' : v.aim ? '#59ff7a' : moving ? '#ffb040' : '#3a4a3a');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.22} material={M.shell} castShadow><cylinderGeometry args={[0.46, 0.48, 0.3, 24]} /></mesh>
        <mesh position-y={0.1} material={M.dark}><torusGeometry args={[0.48, 0.05, 8, 24]} /></mesh>
        <mesh position-y={0.37} material={M.stripe}><cylinderGeometry args={[0.47, 0.47, 0.04, 24]} /></mesh>
        <mesh position-y={0.42} material={M.body}><sphereGeometry args={[0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
        <mesh position={[0, 0.52, 0.2]} rotation-x={-0.6} material={face}><planeGeometry args={[0.26, 0.12]} /></mesh>
        <mesh position={[0.1, 0.85, -0.1]} material={M.dark}><cylinderGeometry args={[0.012, 0.012, 0.6, 6]} /></mesh>
        <mesh position={[0.1, 1.16, -0.1]} material={lamp}><sphereGeometry args={[0.045, 10, 8]} /></mesh>
        {[-0.28, 0.28].map((x, i) => (
          <group key={x} position={[x, 0.06, 0.38]} ref={el => { if (el) brushes.current[i] = el; }}>
            <mesh material={M.brush}><cylinderGeometry args={[0.13, 0.13, 0.04, 12]} /></mesh>
            {[0, 1, 2].map(k => <mesh key={k} rotation-y={(k * Math.PI) / 3} material={M.brush}><boxGeometry args={[0.32, 0.02, 0.03]} /></mesh>)}
          </group>
        ))}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.3} />
    </group>
  );
}

/** Почтарь (А3): синий почтовый шкаф на колёсиках, жёлтая щель для писем, флажок и маячок */
function Postman({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), flag = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), st = useHp(id);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.25 : 0, 1 - Math.exp(-dt * 6));
    if (flag.current) flag.current.rotation.x = dead ? 0 : Math.sin(clock.elapsedTime * 5) * 0.25;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : '#40b8ff');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.62} material={M.postBlue} castShadow><boxGeometry args={[0.56, 0.84, 0.46]} /></mesh>
        <mesh position={[0, 1.07, 0]} material={M.stripe} castShadow><boxGeometry args={[0.6, 0.08, 0.5]} /></mesh>
        <mesh position={[0, 0.85, 0.24]} material={M.dark}><boxGeometry args={[0.38, 0.06, 0.04]} /></mesh>
        <mesh position={[0, 1.2, 0]} material={M.body} castShadow><cylinderGeometry args={[0.14, 0.16, 0.22, 12]} /></mesh>
        <mesh position={[0, 1.34, 0]} material={lamp}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        <mesh ref={flag} position={[0.32, 0.95, 0]} material={M.stripe}><boxGeometry args={[0.04, 0.26, 0.14]} /></mesh>
        {[-0.26, 0.26].map(x => <mesh key={x} position={[x, 0.14, 0]} rotation-z={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.14, 0.14, 0.1, 12]} /></mesh>)}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.55} />
    </group>
  );
}

/** Газонокос (А3): приземистый зелёно-оранжевый корпус, вращающийся нож снизу, выхлопная труба */
function Mower({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), blade = useRef<THREE.Mesh>(null!);
  const lamp = useMemo(lampMat, []), st = useHp(id);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead, active = v.state !== ES.Idle || v.aim;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 9));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.4 : active ? Math.sin(clock.elapsedTime * 35) * 0.025 : 0, 1 - Math.exp(-dt * 6));
    if (blade.current && !dead && active) blade.current.rotation.y += dt * 24;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : active ? '#ffaa20' : '#4a4a30');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.28} material={M.mowerGreen} castShadow><boxGeometry args={[0.78, 0.28, 0.92]} /></mesh>
        <mesh position={[0, 0.46, -0.08]} material={M.mowerOrange} castShadow><boxGeometry args={[0.56, 0.2, 0.58]} /></mesh>
        <mesh position={[0.24, 0.65, -0.25]} material={M.dark}><cylinderGeometry args={[0.04, 0.05, 0.34, 8]} /></mesh>
        <mesh position={[0, 0.62, 0.12]} material={lamp}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        <mesh ref={blade} position-y={0.08} material={M.body}><boxGeometry args={[0.88, 0.03, 0.1]} /></mesh>
        {[-0.4, 0.4].flatMap(x => [-0.32, 0.32].map(z => <mesh key={`${x}${z}`} position={[x, 0.12, z]} rotation-z={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.12, 0.12, 0.08, 10]} /></mesh>))}
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.1} />
    </group>
  );
}

/** Регулировщик Жезл (А3): полосатая будка на одном колесе с машущей рукой и жезлом */
function TrafficBot({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), body = useRef<THREE.Group>(null!), arm = useRef<THREE.Group>(null!);
  const lamp = useMemo(lampMat, []), st = useHp(id);
  useFrame(({ clock }, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    st.sync(v); g.current.position.set(v.x, floorAt(v.x, v.z), v.z);
    const dead = v.state === ES.Dead;
    body.current.rotation.y = lerpAngle(body.current.rotation.y, v.yaw, 1 - Math.exp(-dt * 8));
    body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, dead ? 1.35 : 0, 1 - Math.exp(-dt * 6));
    if (arm.current && !dead) arm.current.rotation.x = -0.6 + Math.sin(clock.elapsedTime * (v.state === ES.Chase ? 11 : 3.2)) * 0.55;
    lamp.emissive.set(dead ? '#000' : v.aim ? '#45ff7a' : v.state === ES.Chase ? '#ff2020' : '#ffb830');
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh position-y={0.18} rotation-z={Math.PI / 2} material={M.dark} castShadow><cylinderGeometry args={[0.18, 0.18, 0.16, 14]} /></mesh>
        <mesh position-y={0.42} material={M.body} castShadow><cylinderGeometry args={[0.12, 0.18, 0.36, 12]} /></mesh>
        <mesh position-y={0.88} material={M.white} castShadow><cylinderGeometry args={[0.26, 0.22, 0.62, 16]} /></mesh>
        <mesh position-y={0.88} material={M.dark}><cylinderGeometry args={[0.265, 0.245, 0.12, 16]} /></mesh>
        <mesh position-y={1.3} material={M.postBlue} castShadow><sphereGeometry args={[0.22, 14, 10]} /></mesh>
        <mesh position={[0, 1.34, 0.17]} material={M.stripe}><boxGeometry args={[0.26, 0.08, 0.08]} /></mesh>
        <mesh position={[0, 1.54, 0]} material={lamp}><sphereGeometry args={[0.055, 10, 8]} /></mesh>
        <group ref={arm} position={[0.3, 1.05, 0]}>
          <mesh position={[0, -0.18, 0.12]} rotation-x={-0.6} material={M.body}><cylinderGeometry args={[0.04, 0.04, 0.42, 8]} /></mesh>
          {/* полосатый жезл */}
          <mesh position={[0, -0.02, 0.44]} rotation-x={Math.PI / 2} material={M.white}><cylinderGeometry args={[0.03, 0.03, 0.42, 8]} /></mesh>
          <mesh position={[0, -0.02, 0.5]} rotation-x={Math.PI / 2} material={M.dark}><cylinderGeometry args={[0.032, 0.032, 0.12, 8]} /></mesh>
        </group>
      </group>
      <HpBar id={id} hp={st.hp} dead={st.dead} ally={st.ally} y={1.85} />
    </group>
  );
}
