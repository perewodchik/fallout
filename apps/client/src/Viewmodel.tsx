// Руки с оружием от 1-го лица: отдельная модель перед камерой (своё тело в этом виде не рисуется, только тень).
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { makePistol } from './char/character';

/** Состояние, которое двигает руки: включено, отдача, перезарядка, качание при ходьбе */
export const vm = { on: false, kick: 0, reload: false, speed: 0, suit: '#2d5fb0', trim: '#e8b83a' };

export function Viewmodel() {
  const { camera, scene } = useThree();
  const root = useMemo(() => new THREE.Group(), []);
  const parts = useMemo(() => {
    const glove = new THREE.MeshStandardMaterial({ color: '#2b2a2a', roughness: 0.75 });
    const suit = new THREE.MeshStandardMaterial({ color: vm.suit, roughness: 0.8 }), trim = new THREE.MeshStandardMaterial({ color: vm.trim, roughness: 0.6 });
    const g = new THREE.Group();
    const handR = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.09, 0.105, 3, 0.025), glove); handR.position.set(0, -0.055, 0.03); handR.rotation.x = 0.25;
    const handL = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.08, 0.1, 3, 0.025), glove); handL.position.set(-0.055, -0.07, 0.04); handL.rotation.set(0.3, 0.2, 0.5);
    const sleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), suit); sleeveR.position.set(0.04, -0.14, 0.27); sleeveR.rotation.x = 1.25;
    const cuffR = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.035, 12), trim); cuffR.position.set(0.015, -0.085, 0.085); cuffR.rotation.x = 1.25;
    const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 12), suit); sleeveL.position.set(-0.15, -0.17, 0.27); sleeveL.rotation.set(1.2, 0, -0.45);
    g.add(handR, handL, sleeveR, cuffR, sleeveL);
    g.traverse(o => { o.renderOrder = 10; });
    return { g, suit, trim };
  }, []);
  useEffect(() => {
    root.add(parts.g);
    let alive = true;
    makePistol().then(p => { if (!alive) return; p.rotation.y = Math.PI / 2; p.position.set(0.0, 0.01, 0.02); /* ствол модели — по +x */ p.scale.setScalar(1.05); parts.g.add(p); });
    scene.add(root); root.visible = false;
    return () => { alive = false; scene.remove(root); };
  }, [root, parts, scene]);
  const off = useMemo(() => new THREE.Vector3(), []), q = useMemo(() => new THREE.Quaternion(), []), e = useMemo(() => new THREE.Euler(), []);
  useFrame(({ clock }, dt) => {
    root.visible = vm.on; if (!vm.on) return;
    parts.suit.color.set(vm.suit); parts.trim.color.set(vm.trim);
    vm.kick = Math.max(0, vm.kick - dt * 9);
    const t = clock.elapsedTime, bob = Math.min(1, vm.speed / 4);
    const reload = vm.reload ? 1 : 0;
    // держим у правого нижнего угла кадра; отдача — назад и вверх, перезарядка — вниз и вбок
    off.set(0.14 + Math.sin(t * 7) * 0.008 * bob, -0.13 + Math.abs(Math.cos(t * 7)) * 0.01 * bob - reload * 0.12, -0.36 + vm.kick * 0.05);
    root.position.copy(camera.position).add(off.applyQuaternion(camera.quaternion));
    e.set(vm.kick * 0.35 + reload * 0.6, 0, reload * 0.5); q.setFromEuler(e);
    root.quaternion.copy(camera.quaternion).multiply(q);
  });
  return null;
}
