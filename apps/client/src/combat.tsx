// Бой на клиенте: гули (интерполяция со снимков сервера), трассеры, вспышки выстрелов, попадания.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { ES, ENEMIES, SKIN_TONES, type Look } from '@db/shared';
import { net, lerpAngle } from './net';
import { useCharacter } from './char/useCharacter';

// ——— враги ———
export function Enemies() {
  const [ids, setIds] = useState<number[]>([]);
  useFrame(() => {
    const now = [...net.enemies.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  return (
    <>
      {ids.map(id => <Enemy key={id} id={id} />)}
      <group name="enemies">{ids.map(id => <HitBox key={id} id={id} />)}</group>
    </>
  );
}

/** Невидимая капсула для своего луча (трассер до гуля) — дешевле, чем проверять скиннинг */
const hitGeo = new THREE.CapsuleGeometry(0.32, 1.2, 2, 8);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function HitBox({ id }: { id: number }) {
  const m = useRef<THREE.Mesh>(null!);
  useFrame(() => { const v = net.enemies.get(id)?.view; if (v && m.current) { m.current.position.set(v.x, 0.92, v.z); m.current.visible = v.state !== ES.Dead; } });
  return <mesh ref={m} geometry={hitGeo} material={hitMat} />;
}

/** Внешность гуля — по номеру, чтобы у всех игроков один и тот же гуль выглядел одинаково */
function ghoulLook(id: number): Look {
  return { sex: id % 3 === 0 ? 'f' : 'm', skin: SKIN_TONES[4 + (id % 3)], hair: '', hairColor: '#4a463a', beard: false, suit: '#3b3a2e', trim: '#3b3a2e', num: '', height: 0.94 + (id % 5) * 0.025, build: (id % 4) / 4, dirt: 1 };
}
const GHOUL = { ghoul: true, bracelet: false };

function Enemy({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!);
  const look = useMemo(() => ghoulLook(id), [id]);
  const ch = useCharacter(look, 'idle', GHOUL);
  const last = useRef<{ x: number; z: number } | null>(null), speed = useRef(0);
  const [hp, setHp] = useState(1), [dead, setDead] = useState(false);
  const def = ENEMIES[net.enemies.get(id)?.type ?? 'ghoul'];
  const punchUntil = useRef(0);
  useEffect(() => net.onFx(f => { if (f.k === 'atk' && f.eid === id && ch) { ch.play('punch', { once: true, fade: 0.1, speed: 1.3 }); punchUntil.current = performance.now() + 750; } }), [ch, id]);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, 0, v.z);
    if (last.current && dt > 0) speed.current = THREE.MathUtils.lerp(speed.current, Math.hypot(v.x - last.current.x, v.z - last.current.z) / dt, 1 - Math.exp(-dt * 8));
    last.current = { x: v.x, z: v.z };
    if (Math.abs(v.hp - hp) > 0.001) setHp(v.hp);
    if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    if (!ch) return;
    if (v.state === ES.Dead) { if (ch.anim !== 'death') ch.play('death', { once: true, fade: 0.1 }); }
    else if (performance.now() > punchUntil.current) {   // удар доигрывается до конца
      const clip = speed.current > 0.4 ? 'jog' : 'idle';
      if (ch.anim !== clip) ch.play(clip, { fade: 0.2 });
      if (clip === 'jog') ch.speed(THREE.MathUtils.clamp(speed.current / 3.4, 0.6, 1.3));
    }
    ch.update(dt);
    ch.root.rotation.y = lerpAngle(ch.root.rotation.y, v.yaw, 1 - Math.exp(-dt * 10));
  });
  return (
    <group ref={g}>
      {ch ? <primitive object={ch.root} /> : <mesh position-y={0.9}><capsuleGeometry args={[0.3, 1, 4, 12]} /><meshStandardMaterial color="#4a5030" /></mesh>}
      {!dead && hp < 0.999 && (
        <Html position={[0, 2.05, 0]} center distanceFactor={9} pointerEvents="none">
          <div className="ehp"><b>{def?.name}</b><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div>
        </Html>
      )}
    </group>
  );
}

// ——— эффекты выстрелов ———
interface Shot { from: THREE.Vector3; to: THREE.Vector3; hit: boolean; color: string }
const queue: Shot[] = [];
/** Поставить трассер в очередь (свой выстрел — сразу, чужие — по событию сервера) */
export function shotFx(from: THREE.Vector3, to: THREE.Vector3, hit: boolean, color = '#ffd27a') { queue.push({ from, to, hit, color }); }

const TRACERS = 24, LIGHTS = 2;
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const sparkGeo = new THREE.SphereGeometry(0.06, 8, 6);

export function Effects() {
  // пулы объектов: число источников света не меняется — без перекомпиляции шейдеров
  const tracers = useMemo(() => Array.from({ length: TRACERS }, () => {
    const m = new THREE.Mesh(unitCyl, new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const s = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = s.visible = false; m.frustumCulled = false;
    return { m, s, t: 0, life: 0 };
  }), []);
  const lights = useMemo(() => Array.from({ length: LIGHTS }, () => ({ l: new THREE.PointLight('#ffb35a', 0, 7, 1.8), t: 0 })), []);
  const next = useRef(0), nextL = useRef(0);
  useEffect(() => net.onFx(f => {
    if (f.k !== 'shot' || f.by === net.id) return;
    shotFx(new THREE.Vector3(...f.o), new THREE.Vector3(...f.e), f.hit > 0, net.roster.get(f.by)?.color);
  }), []);
  useFrame((_, dt) => {
    while (queue.length) {
      const q = queue.shift()!;
      const tr = tracers[next.current++ % TRACERS];
      const len = q.from.distanceTo(q.to);
      tr.m.position.copy(q.from); tr.m.lookAt(q.to); tr.m.scale.set(0.012, 0.012, len);
      (tr.m.material as THREE.MeshBasicMaterial).color.set(q.color).lerp(new THREE.Color('#fff2c8'), 0.6);
      tr.m.visible = true; tr.t = 0; tr.life = 0.09;
      tr.s.position.copy(q.to); tr.s.visible = q.hit;
      const L = lights[nextL.current++ % LIGHTS]; L.l.position.copy(q.from); L.l.intensity = 6; L.t = 0.06;
    }
    for (const tr of tracers) {
      if (!tr.m.visible && !tr.s.visible) continue;
      tr.t += dt; const k = 1 - tr.t / tr.life;
      (tr.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, k);
      (tr.s.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - tr.t / 0.15); tr.s.scale.setScalar(1 + tr.t * 8);
      if (tr.t > tr.life) tr.m.visible = false;
      if (tr.t > 0.15) tr.s.visible = false;
    }
    for (const L of lights) { L.t -= dt; if (L.t <= 0) L.l.intensity = 0; }
  });
  return <>{tracers.map((t, i) => <group key={i}><primitive object={t.m} /><primitive object={t.s} /></group>)}{lights.map((L, i) => <primitive key={i} object={L.l} />)}</>;
}
