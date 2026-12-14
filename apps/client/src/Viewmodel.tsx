// Руки с оружием от 1-го лица: отдельная модель перед камерой (своё тело в этом виде не рисуется, только тень).
// Ствол — тот же, что в руках персонажа; длинные стволы держат двумя руками (левая — под цевьём), в прицеле ствол встаёт по центру.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from '@db/shared';
import { makeWeapon } from './char/character';

/** Состояние, которое двигает руки: включено, ствол, прицел 0–1, отдача, перезарядка, качание при ходьбе; muzzle — дуло в мире (для трассера) */
export const vm = { on: false, weapon: 'pistol10', aim: 0, kick: 0, reload: false, speed: 0, suit: '#2d5fb0', trim: '#e8b83a', muzzle: null as THREE.Vector3 | null };

export function Viewmodel() {
  const { camera, scene } = useThree();
  const root = useMemo(() => new THREE.Group(), []);
  const parts = useMemo(() => {
    const glove = new THREE.MeshStandardMaterial({ color: '#2b2a2a', roughness: 0.75 });
    const suit = new THREE.MeshStandardMaterial({ color: vm.suit, roughness: 0.8 }), trim = new THREE.MeshStandardMaterial({ color: vm.trim, roughness: 0.6 });
    const g = new THREE.Group();
    const handR = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.09, 0.105, 3, 0.025), glove); handR.position.set(0, -0.055, 0.03); handR.rotation.x = 0.25;
    const sleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), suit); sleeveR.position.set(0.04, -0.14, 0.27); sleeveR.rotation.x = 1.25;
    const cuffR = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.035, 12), trim); cuffR.position.set(0.015, -0.085, 0.085); cuffR.rotation.x = 1.25;
    // левая рука: у пистолета — поддерживает снизу, у длинного ствола — под цевьём
    const left = new THREE.Group();
    const handL = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.08, 0.1, 3, 0.025), glove); handL.rotation.set(0.3, 0.2, 0.5);
    const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), suit); sleeveL.position.set(-0.095, -0.1, 0.23); sleeveL.rotation.set(1.2, 0, -0.45);
    left.add(handL, sleeveL);
    const gunSlot = new THREE.Group();
    g.add(handR, sleeveR, cuffR, left, gunSlot);
    g.traverse(o => { o.renderOrder = 10; });
    return { g, suit, trim, left, gunSlot };
  }, []);
  const cur = useRef({ id: '', model: null as THREE.Object3D | null, req: 0 });
  useEffect(() => {
    root.add(parts.g); scene.add(root); root.visible = false;
    return () => { scene.remove(root); };
  }, [root, parts, scene]);
  const off = useMemo(() => new THREE.Vector3(), []), q = useMemo(() => new THREE.Quaternion(), []), e = useMemo(() => new THREE.Euler(), []);
  const mz = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    root.visible = vm.on; if (!vm.on) { vm.muzzle = null; return; }
    // смена ствола: модель грузится один раз (кэш), устаревшая загрузка отбрасывается
    if (vm.weapon && vm.weapon !== cur.current.id) {
      const id = vm.weapon, req = ++cur.current.req; cur.current.id = id;
      void makeWeapon(id).then(m => {
        if (req !== cur.current.req) return;
        cur.current.model?.removeFromParent();
        m.rotation.y = Math.PI / 2; m.position.set(0, 0.01, 0.02); m.scale.setScalar(id === 'pistol10' ? 1.05 : 1);   // ствол модели — по +x
        m.traverse(o => { o.renderOrder = 10; });
        parts.gunSlot.add(m); cur.current.model = m;
      });
    }
    parts.suit.color.set(vm.suit); parts.trim.color.set(vm.trim);
    const w = WEAPONS[vm.weapon] ?? WEAPONS.pistol10, long = w.hands === 2, heavy = w.kick > 0.04;
    parts.left.position.set(long ? -0.012 : -0.055, long ? -0.045 : -0.07, long ? -0.24 : 0.04);
    vm.kick = Math.max(0, vm.kick - dt * (long ? 7 : 9));
    const t = clock.elapsedTime, bob = Math.min(1, vm.speed / 4) * (1 - vm.aim * 0.8);
    const reload = vm.reload ? 1 : 0, a = vm.aim;
    // держим у правого нижнего угла кадра, длинный ствол — дальше от лица; в прицеле — по центру, мушка на линии взгляда.
    // отдача — назад и вверх (у длинных — сильнее назад, в плечо), перезарядка — вниз и вбок
    const kickBack = vm.kick * (long ? 0.09 : 0.05) * (heavy ? 1.6 : 1);
    off.set(THREE.MathUtils.lerp(long ? 0.13 : 0.14, 0, a) + Math.sin(t * 7) * 0.008 * bob,
      THREE.MathUtils.lerp(long ? -0.14 : -0.13, long ? -0.1 : -0.085, a) + Math.abs(Math.cos(t * 7)) * 0.01 * bob - reload * 0.12,
      (long ? -0.42 : -0.36) + kickBack);
    root.position.copy(camera.position).add(off.applyQuaternion(camera.quaternion));
    e.set(vm.kick * (long ? 0.18 : 0.35) * (heavy ? 1.5 : 1) + reload * 0.6, 0, reload * 0.5); q.setFromEuler(e);
    root.quaternion.copy(camera.quaternion).multiply(q);
    if (cur.current.model) { root.updateMatrixWorld(true); vm.muzzle = cur.current.model.localToWorld(mz.set(...w.muzzle)); } else vm.muzzle = null;
  });
  return null;
}
