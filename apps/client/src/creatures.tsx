// Звери и машины пустоши (M5): модели Quaternius (CC0) со своими анимациями. Модель масштабируется под хитбокс врага (рост h),
// окраска приглушается под пустошь и «Купол-Строй». Тип врага → модель — ENEMIES[type].model (packages/shared/src/combat.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ES, ENEMIES, floorAt, type EnemyDef } from '@db/shared';
import { net, lerpAngle } from './net';
import { loadGLTF } from './char/character';

const DIR: Record<string, string> = { wolf: 'creatures', crab: 'creatures', bat: 'creatures', stag: 'creatures', robot_gunner: 'robots', robot_flyer: 'robots', robot_large: 'robots', turret_double: 'robots' };
/** Окраска: материалы моделей по имени → цвет; машины — ещё и металл */
const PAINT: Record<string, Record<string, string>> = {
  wolf: { Main: '#5e5548', Main_Light: '#8a7c62' },                         // облезлый пёс пустоши
  bat: { Main: '#3a2c2a', Belly: '#7a5f45', Nose: '#5a3a36' },
  crab: { Main: '#7a4a30', Main_Dark: '#4f2f22', White: '#c8bfa8' },        // рак-переросток в иле
  robot_gunner: { Main: '#a8873c', Main2: '#7d827a', Edge: '#b9b29a', LightGrey: '#7a7a70', Grey: '#5e5f58' },
  robot_large: { Main: '#a8873c', Main2: '#7d827a', Edge: '#b9b29a' },
  robot_flyer: { 'Material.001': '#a8873c', 'Material.002': '#7d827a', 'Material.004': '#b9b29a' },
  turret_double: { metal: '#7c8088', metalDark: '#5a5e66', metalRed: '#b0402a', dark: '#3a3d42' },
};
/** Какие клипы играть: первый найденный из списка (имя после «Armature|») */
const CLIPS = {
  idle: ['Idle', 'Bat_Flying'], walk: ['Walk', 'Bat_Flying'], run: ['Gallop', 'Run', 'Walk', 'Bat_Flying'],
  attack: ['Attack', 'Bite_Front', 'Bat_Attack', 'Attack_Headbutt'], shoot: ['Shoot'], hit: ['Idle_HitReact_Left', 'HitRecieve', 'Bat_Hit'],
  death: ['Death', 'Dead', 'Bat_Death'], eat: ['Eating'],
};
type ClipKey = keyof typeof CLIPS;

function useModel(def: EnemyDef) {
  const name = def.model!;
  const [m, setM] = useState<{ root: THREE.Object3D; mixer: THREE.AnimationMixer; clips: Partial<Record<ClipKey, THREE.AnimationClip>> } | null>(null);
  useEffect(() => {
    let alive = true;
    loadGLTF(`${DIR[name] ?? 'creatures'}/${name}.glb`).then(g => {
      if (!alive) return;
      const inner = SkeletonUtils.clone(g.scene), paint = PAINT[name] ?? {}, robot = !!def.robot;
      inner.traverse(o => {
        const mm = o as THREE.Mesh; if (!mm.isMesh) return;
        mm.castShadow = true; mm.receiveShadow = true; mm.frustumCulled = false;
        mm.material = ([] as THREE.Material[]).concat(mm.material).map(src => {
          const mat = (src as THREE.MeshStandardMaterial).clone(), c = paint[mat.name];
          if (c) mat.color.set(c);
          if (robot) { mat.metalness = /Eye|^Material$/.test(mat.name) ? 0 : 0.55; mat.roughness = 0.5; }
          else { mat.roughness = 0.9; mat.metalness = 0; }
          if (/Eye|^Material$/.test(mat.name) && robot) { mat.emissive = new THREE.Color('#ff3a1a'); mat.emissiveIntensity = 1.6; }
          return mat;
        });
        if (Array.isArray(mm.material) && mm.material.length === 1) mm.material = mm.material[0];
      });
      const clips: Partial<Record<ClipKey, THREE.AnimationClip>> = {};
      const base = (c: THREE.AnimationClip) => c.name.split('|').pop()!;
      for (const k of Object.keys(CLIPS) as ClipKey[]) for (const n of CLIPS[k]) { const c = g.animations.find(a => base(a) === n); if (c) { clips[k] = c; break; } }
      // масштаб под рост хитбокса: меряем модель в позе покоя (со скиннингом)
      const mixer = new THREE.AnimationMixer(inner);
      if (clips.idle) { mixer.clipAction(clips.idle).play(); mixer.update(0); }
      inner.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(inner, true), size = box.getSize(new THREE.Vector3());
      const h = def.h ?? 1.8, k = size.y > 1e-4 ? h / size.y : 1;
      const c = box.getCenter(new THREE.Vector3());
      inner.scale.setScalar(k); inner.position.set(-c.x * k, -box.min.y * k, -c.z * k);   // по центру хитбокса, ногами на земле
      const root = new THREE.Group(); root.add(inner);
      mixer.stopAllAction();
      setM({ root, mixer, clips });
    }).catch(e => console.error('модель не загрузилась', name, e));
    return () => { alive = false; };
  }, [name, def]);
  return m;
}

export function Creature({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!);
  const type = net.enemies.get(id)?.type ?? 'dog', def = ENEMIES[type];
  const m = useModel(def);
  const st = useRef({ cur: '' as string, action: null as THREE.AnimationAction | null, busyUntil: 0, last: null as { x: number; z: number } | null, speed: 0, eatT: 0, fall: 0 });
  const [hp, setHp] = useState(1), [dead, setDead] = useState(false);
  const play = useMemo(() => (key: ClipKey, o: { once?: boolean; fade?: number; speed?: number } = {}) => {
    if (!m) return; const c = m.clips[key]; if (!c) return;
    const s = st.current, a = m.mixer.clipAction(c);
    if (s.action === a && !o.once) { a.timeScale = o.speed ?? 1; return; }
    a.reset(); a.timeScale = o.speed ?? 1; a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = !!o.once;
    if (s.action && s.action !== a) s.action.crossFadeTo(a, o.fade ?? 0.2, false);
    a.play(); s.action = a; s.cur = key;
  }, [m]);
  useEffect(() => net.onFx(f => {
    const s = st.current, now = performance.now();
    if (f.k === 'atk' && f.eid === id) { play('attack', { once: true, fade: 0.08, speed: 1.2 }); s.busyUntil = now + 700; }
    if (f.k === 'eshot' && f.eid === id && m?.clips.shoot) { play('shoot', { once: true, fade: 0.05, speed: 1.4 }); s.busyUntil = now + 350; }
    if (f.k === 'hit' && f.eid === id && !f.kill && now > s.busyUntil) { play('hit', { once: true, fade: 0.05, speed: 1.5 }); s.busyUntil = now + 350; }
  }), [id, play, m]);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    const s = st.current;
    // летун висит на своей высоте и покачивается; сбитый — падает на землю
    s.fall = v.state === ES.Dead ? Math.min(1, s.fall + dt * 2.5) : 0;
    const fy = def.fly ? (def.fly - (def.h ?? 0.5) / 2 + Math.sin(performance.now() / 260 + id) * 0.08) * (1 - s.fall * s.fall) : 0;
    g.current.position.set(v.x, floorAt(v.x, v.z) + fy, v.z);
    if (s.last && dt > 0) s.speed = THREE.MathUtils.lerp(s.speed, Math.hypot(v.x - s.last.x, v.z - s.last.z) / dt, 1 - Math.exp(-dt * 8));
    s.last = { x: v.x, z: v.z };
    if (Math.abs(v.hp - hp) > 0.001) setHp(v.hp);
    if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    if (!m) return;
    if (v.state === ES.Dead) { if (s.cur !== 'death') play('death', { once: true, fade: 0.1 }); }
    else if (performance.now() > s.busyUntil) {
      const run = s.speed > (def.speed ?? 3) * 0.55, walk = s.speed > 0.3;
      // олень пасётся: стоит — то голову вниз, то оглядывается
      if (!walk && def.prey && m.clips.eat) { s.eatT -= dt; if (s.eatT < -6) s.eatT = 4 + Math.random() * 4; play(s.eatT > 0 ? 'eat' : 'idle', { fade: 0.4 }); }
      else play(run ? 'run' : walk ? 'walk' : 'idle', { speed: run ? THREE.MathUtils.clamp(s.speed / (def.speed * 0.8), 0.7, 1.5) : walk ? THREE.MathUtils.clamp(s.speed / 1.6, 0.6, 1.6) : 1 });
    }
    m.mixer.update(dt);
    if (!def.static || v.state !== ES.Dead) m.root.rotation.y = lerpAngle(m.root.rotation.y, v.yaw, 1 - Math.exp(-dt * (def.static ? 6 : 10)));
  });
  const top = (def.fly ?? 0) ? (def.h ?? 0.5) + 0.3 : (def.h ?? 1.8) + 0.3;
  return (
    <group ref={g}>
      {m ? <primitive object={m.root} /> : null}
      {!dead && hp < 0.999 && (
        <Html position={[0, top, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}>
          <div className="ehp"><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div>
        </Html>
      )}
    </group>
  );
}
