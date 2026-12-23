// Звери и машины пустоши (M5): модели Quaternius (CC0) со своими анимациями. Модель масштабируется под хитбокс врага (рост h),
// окраска приглушается под пустошь и «Купол-Строй». Тип врага → модель — ENEMIES[type].model (packages/shared/src/combat.ts).
import { bodyDt } from './hitStop';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ES, ENEMIES, floorAt, type EnemyDef } from '@db/shared';
import { net, lerpAngle } from './net';
import { loadGLTF } from './char/character';
import { PAL } from './style/palette';

const DIR: Record<string, string> = { wolf: 'creatures', crab: 'creatures', bat: 'creatures', stag: 'creatures', robot_gunner: 'robots', robot_flyer: 'robots', robot_large: 'robots', turret_double: 'robots' };
/** Окраска: материалы моделей по имени → цвет; машины — ещё и металл */
const PAINT: Record<string, Record<string, string>> = {
  wolf: { Main: '#5e5548', Main_Light: '#8a7c62' },                         // облезлый пёс пустоши
  bat: { Main: '#3a2c2a', Belly: '#7a5f45', Nose: '#5a3a36' },
  crab: { Main: PAL.woodDark, Main_Dark: PAL.rustDark, Black: PAL.rust },        // рак-переросток в иле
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

/** Износ машин «Купол-Строя»: у плоско окрашенных моделей не было ни грязи, ни ржавчины — они читались игрушками.
 *  Шум считается в координатах самой модели (узор не плывёт, когда робот идёт): пятна ржавчины с шершавой поверхностью,
 *  мелкая выбоина краски, пыль и копоть снизу к ногам. y0/hh — низ и высота модели в её единицах, perM — единиц на метр. */
const NOISE = `
float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
function weathered(mat: THREE.MeshStandardMaterial, y0: number, hh: number, perM: number, up: 'y' | 'z' = 'y') {
  mat.onBeforeCompile = sh => {
    sh.uniforms.wY0 = { value: y0 }; sh.uniforms.wH = { value: hh }; sh.uniforms.wF = { value: 1 / perM };
    sh.vertexShader = 'varying vec3 wPos;\n' + (up === 'z' ? sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  wPos = position;') : sh.vertexShader.replace('#include <skinning_vertex>', '#include <skinning_vertex>\n  wPos = transformed;'));
    sh.fragmentShader = 'varying vec3 wPos;\nuniform float wY0, wH, wF;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 wm = wPos * wF;                                   // метры
  float wn = wNoise(wm * 3.0) * 0.65 + wNoise(wm * 11.0) * 0.35;
  float rust = smoothstep(0.6, 0.78, wn);
  float chip = step(0.86, wNoise(wm * 23.0));
  float wLow = 1.0 - smoothstep(0.0, 0.4, (wPos.${up} - wY0) / wH);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.16, 0.08) * (0.7 + 0.5 * wNoise(wm * 31.0)), rust * 0.85);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.21, 0.2), chip * (1.0 - rust) * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.35, 0.26) * 0.7, wLow * 0.55);
  float wRust = rust;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, 0.95, max(wRust, wLow * 0.6));')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - wRust * 0.8;');
  };
  mat.customProgramCacheKey = () => 'weathered' + up;
}

/** Общие нормали у вершин, стоящих в одной точке: грани сглаживаются, швы текстуры и кости остаются на месте */
function smooth(src: THREE.BufferGeometry) {
  const g = src.clone(), p = g.attributes.position, idx = g.index, sum = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = idx ? idx.count : p.count, at = (k: number) => idx ? idx.getX(k) : k;
  for (let k = 0; k < n; k += 3) {
    const [i, j, l] = [at(k), at(k + 1), at(k + 2)]; a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, j); c.fromBufferAttribute(p, l);
    const f = b.sub(a).cross(c.sub(a)); for (const v of [i, j, l]) { const s = sum.get(key(v)); if (s) s.add(f); else sum.set(key(v), f.clone()); }
  }
  const out = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)); if (s) a.copy(s).normalize().toArray(out, i * 3); }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
/** Рак-переросток: у модели мультяшная морда (рот с зубами, брови, глаза в треть панциря). Лишнее убираем по связным кускам сетки:
 *  глаза сжимаем в бусины и сдвигаем к поверхности, рот, губы и зубы не рисуем. null — рисовать нечего. Вверх у этой сетки смотрит z, вперёд — −y */
function crabGeo(src: THREE.BufferGeometry, mat: string): THREE.BufferGeometry | null {
  if (mat === 'White') return null;
  const g = src.clone(), p = g.attributes.position = src.attributes.position.clone(), idx = g.index!, n = p.count, par = Array.from({ length: n }, (_, i) => i), at = new Map<string, number>();
  const root = (a: number) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < n; i++) { const k = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`, was = at.get(k); if (was === undefined) at.set(k, i); else par[root(i)] = root(was); }
  for (let t = 0; t < idx.count; t += 3) { par[root(idx.getX(t))] = root(idx.getX(t + 1)); par[root(idx.getX(t + 1))] = root(idx.getX(t + 2)); }
  const parts = new Map<number, THREE.Box3>(), v = new THREE.Vector3(); for (let i = 0; i < n; i++) { const r = root(i); if (!parts.has(r)) parts.set(r, new THREE.Box3()); parts.get(r)!.expandByPoint(v.fromBufferAttribute(p, i)); }
  const drop = new Set<number>(), c = new THREE.Vector3(), all = new THREE.Box3(); for (const b of parts.values()) all.union(b); const w = all.max.x;
  for (const [r, b] of parts) { b.getCenter(c); if (Math.abs(c.x) < w * 0.12 && c.y < 0 && (mat === 'Black' || mat === 'Main' && b.max.z < 0 && b.max.x < w * 0.2)) drop.add(r); if (mat === 'Main_Dark' && Math.abs(c.x) > w * 0.12) drop.add(r); }   // тёмные валики над глазами — брови
  if (mat === 'Black') for (let i = 0; i < n; i++) { const b = parts.get(root(i))!; b.getCenter(c); const e = b.max.x - b.min.x; v.fromBufferAttribute(p, i).sub(c).multiplyScalar(0.36).add(c); p.setXYZ(i, v.x, v.y - e * 0.32, v.z + e * 0.3); }
  // впадина рта в самом панцире: точки спереди выносим на поверхность шара, иначе остаётся разинутая пасть
  if (mat === 'Main') { const body = [...parts].sort((q, e) => e[1].getSize(v).length() - q[1].getSize(new THREE.Vector3()).length()).find(([, b]) => Math.abs(b.getCenter(c).x) < w * 0.05)![0], b = parts.get(body)!, R = b.max.x * 0.98; b.getCenter(c);
    for (let i = 0; i < n; i++) if (root(i) === body) { v.fromBufferAttribute(p, i).sub(c); const l = v.length(); if (v.y < -l * 0.35 && Math.abs(v.x) < l * 0.62 && l < R) { v.multiplyScalar(R / l).add(c); p.setXYZ(i, v.x, v.y, v.z); } }
    g.computeVertexNormals(); }
  const out: number[] = []; for (let t = 0; t < idx.count; t += 3) if (!drop.has(root(idx.getX(t)))) out.push(idx.getX(t), idx.getX(t + 1), idx.getX(t + 2));
  g.setIndex(out); return g;
}
function useModel(def: EnemyDef) {
  const name = def.model!;
  const [m, setM] = useState<{ root: THREE.Object3D; mixer: THREE.AnimationMixer; clips: Partial<Record<ClipKey, THREE.AnimationClip>> } | null>(null);
  useEffect(() => {
    let alive = true;
    loadGLTF(`${DIR[name] ?? 'creatures'}/${name}.glb`).then(g => {
      if (!alive) return;
      const inner = SkeletonUtils.clone(g.scene), paint = PAINT[name] ?? {}, robot = !!def.robot, wear: [THREE.MeshStandardMaterial, THREE.Box3][] = [];
      inner.traverse(o => {
        const mm = o as THREE.Mesh; if (!mm.isMesh) return;
        mm.castShadow = true; mm.receiveShadow = true; mm.frustumCulled = false;
        if (name === 'crab') { const q = crabGeo(mm.geometry, ([] as THREE.Material[]).concat(mm.material)[0].name); if (q) mm.geometry = q; else mm.visible = false; }
        if (name === 'bat') mm.geometry = smooth(mm.geometry);   // гранёный рядом со сглаженными людьми
        mm.material = ([] as THREE.Material[]).concat(mm.material).map(src => {
          const mat = (src as THREE.MeshStandardMaterial).clone(), c = paint[mat.name];
          if (c) mat.color.set(c);
          if (robot) { mat.metalness = /Eye|^Material$/.test(mat.name) ? 0 : 0.55; mat.roughness = 0.5; }
          else { mat.roughness = 0.9; mat.metalness = 0; }
          if (/Eye|^Material$/.test(mat.name) && robot) { mat.emissive = new THREE.Color('#ff3a1a'); mat.emissiveIntensity = 1.6; }
          else if (robot) { mm.geometry.computeBoundingBox(); const bb = mm.geometry.boundingBox!; wear.push([mat, bb]); }
          if (name === 'crab' && mat.name === 'Black') { mat.roughness = 0.25; }   // влажные глаза-бусины
          else if (name === 'crab') { mm.geometry.computeBoundingBox(); const b = mm.geometry.boundingBox!; wear.push([mat, new THREE.Box3(new THREE.Vector3(0, b.min.z, 0), new THREE.Vector3(0, b.max.z, 0))]); }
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
      let low = box.min.y;   // рак в покое подпрыгивает: ставим на землю по верхней точке скачка, иначе он висит на ладонь
      if (name === 'crab' && clips.idle) for (let t = 0; t < 8; t++) { mixer.setTime(clips.idle.duration * t / 8); inner.updateMatrixWorld(true); low = Math.max(low, new THREE.Box3().setFromObject(inner, true).min.y); }
      inner.scale.setScalar(k); if (name === 'crab') inner.scale.multiply(new THREE.Vector3(1.16, 0.74, 1.16));   // приземистый панцирь, а не шар
      inner.position.set(-c.x * k, -low * inner.scale.y, -c.z * k);   // по центру хитбокса, ногами на земле
      // единиц сетки на метр: высота сетки в покое против роста хитбокса (у скелетных моделей сетка в своих единицах)
      for (const [mat, bb] of wear) { const hh = Math.max(1e-4, bb.max.y - bb.min.y); weathered(mat, bb.min.y, hh, hh / h, name === 'crab' ? 'z' : 'y'); }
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
  useFrame((_, frame) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return; const dt = bodyDt(id, frame);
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
