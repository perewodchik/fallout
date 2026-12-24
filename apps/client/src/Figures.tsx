// Фигуры из готовых моделей: робот-помощник (Quaternius, CC0) — «Нянька» 163-го и банкомёты 189-го, и бронзовый человек памятника.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { net } from './net';
import { createCharacter, loadGLTF } from './char/character';
import { Build } from './Vault';
import { PAL } from './style/palette';

const noRay = () => {};
export interface HelperLook { /** рост без шапки, м */ h: number; main: string; joints: string; eyes: string; /** детали на голове (0 — темя, лицо в +z, метры) и на груди (0 — середина груди спереди) */ hat: (b: Build) => void; chest: (b: Build) => void }
type Helper = { o: THREE.Object3D; mix: THREE.AnimationMixer; acts: Record<'Idle' | 'Walking', THREE.AnimationAction>; head: THREE.Object3D };

/** Навесить сборку на кость так, чтобы в нынешней позе она стояла в точке at мира модели */
function pin(root: THREE.Object3D, bone: THREE.Object3D, make: (b: Build) => void, at: THREE.Vector3) {
  const g = new THREE.Group(), b = new Build(); make(b); g.add(...b.meshes()); g.traverse(q => { q.userData.hangs = true; }); root.updateMatrixWorld(true);   // держится за кость: проверка мира скелета не видит
  new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(at)).decompose(g.position, g.quaternion, g.scale); bone.add(g);
}
async function makeHelper(l: HelperLook): Promise<Helper> {
  const g = await loadGLTF('robots/robot_helper.glb'), m = SkeletonUtils.clone(g.scene), o = new THREE.Group(), mix = new THREE.AnimationMixer(m); o.add(m);
  const act = (n: string) => mix.clipAction(g.animations.find(a => a.name === n)!), acts = { Idle: act('Idle'), Walking: act('Walking') };
  acts.Idle.play(); mix.update(0); m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m, true), k = l.h / (box.max.y - box.min.y); m.scale.multiplyScalar(k); m.position.y = -box.min.y * k; m.updateMatrixWorld(true);
  const tint: Record<string, string> = { Main: l.main, Grey: l.joints, Black: l.eyes }, mats = new Map<string, THREE.MeshStandardMaterial>(), headBox = new THREE.Box3();
  let head!: THREE.Object3D, torso!: THREE.Object3D; m.traverse(q => { if (/^Head(_\d)?$/.test(q.name)) head ??= q; if (/^Torso(_\d)?$/.test(q.name)) torso ??= q; });   // первым встречается узел скелета, внутри него — одноимённая сетка
  m.traverse(q => { const e = q as THREE.Mesh; if (!e.isMesh) return; e.castShadow = e.receiveShadow = true; e.frustumCulled = false; e.raycast = noRay;
    const src = e.material as THREE.MeshStandardMaterial; let c = mats.get(src.name); if (!c) { c = src.clone(); c.color.set(tint[src.name] ?? PAL.steel); c.roughness = 0.62; c.metalness = src.name === 'Grey' ? 0.5 : 0.1; if (src.name === 'Black') { c.emissive.set(l.eyes); c.emissiveIntensity = 0.35; } mats.set(src.name, c); } e.material = c;
    for (let p: THREE.Object3D | null = e; p; p = p.parent) { if (p === head) { headBox.expandByObject(e, true); break; } } });
  pin(m, head, l.hat, new THREE.Vector3((headBox.min.x + headBox.max.x) / 2, headBox.max.y, (headBox.min.z + headBox.max.z) / 2));
  pin(m, torso, l.chest, new THREE.Vector3(0, headBox.min.y - 0.2 * l.h / 1.75, 0));
  return { o, mix, acts, head };
}
const Q = new THREE.Quaternion(), P = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
/** Робот-помощник: дышит и шагает своей анимацией; watch — поворачивает голову к игроку ближе 9 м. walk.current — идёт ли сейчас */
export function HelperBot({ look, watch, walk }: { look: HelperLook; watch?: boolean; walk?: RefObject<boolean> }) {
  const [r, set] = useState<Helper | null>(null), root = useRef<THREE.Group>(null!), s = useRef({ yaw: 0, walk: 0 });
  useEffect(() => { let off = false; void makeHelper(look).then(h => { if (!off) { h.mix.setTime(Math.random() * 3); set(h); } }); return () => { off = true; }; }, [look]);
  useFrame((_, dt) => {
    if (!r) return; root.current.getWorldPosition(V); const dx = net.me.x - V.x, dz = net.me.z - V.z, d = Math.hypot(dx, dz); if (d > 60) return;
    const w = s.current.walk = THREE.MathUtils.damp(s.current.walk, walk?.current ? 1 : 0, 8, dt); r.acts.Idle.setEffectiveWeight(1 - w); r.acts.Walking.play().setEffectiveWeight(w).setEffectiveTimeScale(0.6); r.mix.update(dt);
    if (!watch) return;
    root.current.getWorldQuaternion(Q); V.set(dx, 0, dz).applyQuaternion(Q.invert()); let a = d < 9 ? Math.atan2(V.x, V.z) : 0; if (Math.abs(a) > 2.2) a = 0;
    s.current.yaw = THREE.MathUtils.damp(s.current.yaw, THREE.MathUtils.clamp(a, -1.2, 1.2), 5, dt);
    r.head.parent!.getWorldQuaternion(P); root.current.getWorldQuaternion(Q); P.premultiply(Q.invert());   // поворот вокруг вертикали робота, а не оси кости
    r.head.quaternion.premultiply(Q.setFromAxisAngle(UP, s.current.yaw).multiply(P)).premultiply(P.invert());
  });
  return <group ref={root}>{r && <primitive object={r.o} />}</group>;
}

/** Бронзовый человек: тело жителя в костюме, застывшее в позе; правая рука поднимает вещь (hold), левая у груди. Стоит на y = 0, лицом в +z */
export function BronzeMan({ h = 1.2, hold }: { h?: number; hold: (b: Build) => void }) {
  const [o, set] = useState<THREE.Object3D | null>(null);
  useEffect(() => { let off = false; void createCharacter({ sex: 'm', skin: '#f3d0b6', hair: 'Hair_SimpleParted', hairColor: PAL.bronze, beard: true, suit: PAL.bronze, trim: PAL.bronze, num: '', height: h, build: 0, dirt: 0, outfit: 'city', bracelet: false }).then(ch => {
    if (off) return; const root = ch.root; ch.update(0.01); root.updateMatrixWorld(true);
    const bone = (n: string) => root.getObjectByName(n)!, aim = (a: string, b: string, dir: [number, number, number]) => { const A = bone(a), from = bone(b).getWorldPosition(new THREE.Vector3()).sub(A.getWorldPosition(new THREE.Vector3())).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(...dir).normalize()), p = A.parent!.getWorldQuaternion(new THREE.Quaternion()); A.quaternion.premultiply(p.clone().invert().multiply(q).multiply(p)); root.updateMatrixWorld(true); };
    aim('upperarm_r', 'lowerarm_r', [-0.55, 0.75, 0.35]); aim('lowerarm_r', 'hand_r', [-0.1, 1, 0.15]); aim('hand_r', 'middle_01_r', [-0.05, 1, 0.1]);
    aim('upperarm_l', 'lowerarm_l', [0.35, -0.9, 0.1]); aim('lowerarm_l', 'hand_l', [-0.45, 0.25, 0.85]);
    const flat: THREE.Object3D[] = []; root.traverse(q => { if ((q as THREE.Mesh).geometry?.type === 'PlaneGeometry') flat.push(q); }); flat.forEach(q => q.removeFromParent());   // пятно тени под жителем статуе не нужно
    root.traverse(q => { const e = q as THREE.Mesh; if (!e.isMesh) return; const src = ([] as THREE.Material[]).concat(e.material)[0] as THREE.MeshStandardMaterial;
      e.material = new THREE.MeshStandardMaterial({ color: PAL.bronze, metalness: 0.75, roughness: 0.42, normalMap: src.normalMap ?? null }); e.raycast = noRay; e.castShadow = e.receiveShadow = true; });
    const hand = bone('hand_r'); pin(root, hand, hold, hand.getWorldPosition(new THREE.Vector3())); set(root); }); return () => { off = true; }; }, [h, hold]);
  return o ? <primitive object={o} /> : null;
}
