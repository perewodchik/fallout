// Руки с оружием от 1-го лица: отдельная модель перед камерой (своё тело в этом виде не рисуется, только тень).
// Ствол — тот же, что в руках персонажа; длинные стволы держат двумя руками (левая — под цевьём), в прицеле ствол встаёт по центру.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WEAPONS } from '@db/shared';
import { makeWeapon } from './char/character';

/** Состояние, которое двигает руки: включено, ствол, прицел 0–1, отдача, перезарядка, качание при ходьбе; muzzle — дуло в мире (для трассера) */
export const vm = { on: false, weapon: 'pistol10', aim: 0, kick: 0, reload: false, speed: 0, suit: '#2d5fb0', trim: '#e8b83a', muzzle: null as THREE.Vector3 | null,
  /** Ближний бой: удар (1 → 0), какая рука, дубинка в руке; нога — пинок (1 → 0) */ punch: 0, side: 0, baton: false, leg: 0 };

export function Viewmodel() {
  const { camera, scene } = useThree();
  const root = useMemo(() => new THREE.Group(), []);
  const parts = useMemo(() => {
    const glove = new THREE.MeshStandardMaterial({ color: '#2b2a2a', roughness: 0.75 });
    const knuckle = new THREE.MeshStandardMaterial({ color: '#3a3836', roughness: 0.65 });
    const suit = new THREE.MeshStandardMaterial({ color: vm.suit, roughness: 0.8 }), trim = new THREE.MeshStandardMaterial({ color: vm.trim, roughness: 0.6 });
    const g = new THREE.Group();
    // кулак: ладонь, четыре согнутых пальца и большой поверх
    const fist = (s: number) => {
      const f = new THREE.Group(); f.add(new THREE.Mesh(new RoundedBoxGeometry(0.076, 0.066, 0.078, 3, 0.02), glove));
      for (let i = 0; i < 4; i++) {
        const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.034, 4, 10), knuckle); k.position.set((i - 1.5) * 0.0185, 0.002 - Math.abs(i - 1.3) * 0.004, -0.044); f.add(k);
      }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.0125, 0.036, 4, 10), knuckle); th.position.set(-s * 0.028, -0.026, -0.04); th.rotation.z = Math.PI / 2 - s * 0.35; f.add(th);
      return f;
    };
    const handR = fist(1); handR.position.set(0, -0.055, 0.03); handR.rotation.x = 0.25;
    // предплечье: от запястья назад и вниз, за край кадра — срез рукава никогда не виден
    const arm = (s: number) => {
      const a = new THREE.Group(), dir = new THREE.Vector3(s * 0.2, -0.42, 1).normalize(), up = new THREE.Vector3(0, 1, 0);
      const part = (r0: number, r1: number, len: number, at: number, m: THREE.Material) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 28), m); c.quaternion.setFromUnitVectors(up, dir); c.position.copy(dir).multiplyScalar(at + len / 2); a.add(c); };
      part(0.034, 0.036, 0.04, 0.02, glove); part(0.043, 0.043, 0.028, 0.05, trim); part(0.041, 0.062, 0.9, 0.07, suit); return a;
    };
    const sleeveR = arm(1); sleeveR.position.set(0, -0.055, 0.03);
    // левая рука: у пистолета — поддерживает снизу, у длинного ствола — под цевьём
    const left = new THREE.Group();
    const handL = fist(-1); handL.rotation.set(0.3, 0.2, 0.5);
    const sleeveL = arm(-1);
    left.add(handL, sleeveL);
    const gunSlot = new THREE.Group();
    const right = new THREE.Group(); right.add(handR, sleeveR, gunSlot);
    g.add(right, left);
    // нога для пинка: голень комбинезона и ботинок, вылетает снизу
    const leg = new THREE.Group(), boot = new THREE.MeshStandardMaterial({ color: '#2c1e14', roughness: 0.55 });
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.62, 14), suit); shin.rotation.x = Math.PI / 2; shin.position.z = 0.3;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.16, 14), boot); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.04;
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.27, 0.09, 4, 0.035), boot); foot.position.set(0, 0.08, -0.13); foot.rotation.x = -0.12;
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.106, 0.28, 0.025, 2, 0.01), glove); sole.position.set(0, 0.085, -0.18); sole.rotation.x = -0.12;
    leg.add(shin, cuff, foot, sole); leg.visible = false;
    g.traverse(o => { o.renderOrder = 10; });
    return { g, suit, trim, left, right, gunSlot, leg };
  }, []);
  const cur = useRef({ id: '', model: null as THREE.Object3D | null, req: 0 });
  useEffect(() => {
    root.add(parts.g); scene.add(root); scene.add(parts.leg); root.visible = false;
    return () => { scene.remove(root); scene.remove(parts.leg); };
  }, [root, parts, scene]);
  const off = useMemo(() => new THREE.Vector3(), []), q = useMemo(() => new THREE.Quaternion(), []), e = useMemo(() => new THREE.Euler(), []);
  const mz = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }, dt) => {
    root.visible = vm.on;
    vm.leg = Math.max(0, vm.leg - dt / 0.5); vm.punch = Math.max(0, vm.punch - dt / 0.38);
    parts.leg.visible = vm.on && vm.leg > 0;
    if (parts.leg.visible) {   // замах снизу → удар вперёд → назад
      const k = Math.sin(Math.min(1, (1 - vm.leg) * 1.15) * Math.PI);
      parts.leg.position.copy(camera.position).add(off.set(0.1, -0.95 + k * 0.6, 0.1 - k * 0.75).applyQuaternion(camera.quaternion));
      parts.leg.quaternion.copy(camera.quaternion).multiply(q.setFromEuler(e.set(-0.75 + k * 0.6, 0, 0)));
    }
    if (!vm.on) { vm.muzzle = null; return; }
    const item = vm.weapon || (vm.baton ? 'baton' : '');
    if (!item && cur.current.id) { cur.current.id = ''; cur.current.req++; cur.current.model?.removeFromParent(); cur.current.model = null; }
    // смена ствола: модель грузится один раз (кэш), устаревшая загрузка отбрасывается
    if (item && item !== cur.current.id) {
      const id = item, req = ++cur.current.req; cur.current.id = id;
      void makeWeapon(id).then(m => {
        if (req !== cur.current.req) return;
        cur.current.model?.removeFromParent();
        m.rotation.y = Math.PI / 2; m.position.set(0, 0.01, 0.02); m.scale.setScalar(id === 'pistol10' ? 1.05 : id === 'baton' ? 0.72 : 1);   // ствол модели — по +x
        m.traverse(o => { o.renderOrder = 10; });
        parts.gunSlot.add(m); cur.current.model = m;
      });
    }
    parts.suit.color.set(vm.suit); parts.trim.color.set(vm.trim);
    if (!vm.weapon) {   // кулаки или дубинка: руки разведены в стойке, бьющая выстреливает вперёд к центру кадра
      vm.kick = 0; vm.muzzle = null;
      const t = clock.elapsedTime, bob = Math.min(1, vm.speed / 4), hit = Math.sin(Math.min(1, 1 - vm.punch) ** 0.6 * Math.PI) * (vm.punch > 0 ? 1 : 0);
      const r = vm.baton || !vm.side ? hit : 0, l = vm.baton ? 0 : vm.side ? hit : 0;
      parts.right.position.set(0.17 - r * 0.13, r * 0.08, -r * 0.3); parts.right.rotation.set(vm.baton ? 0.1 - r * 0.2 : 0, 0, 0);
      parts.gunSlot.rotation.set(vm.baton ? 0.1 - r * 1.25 : 0, 0, vm.baton ? -0.25 + r * 0.55 : 0);   // дубинку ведёт кисть
      parts.left.position.set(-0.17 + l * 0.13, -0.055 + l * 0.08, 0.0 - l * 0.3);
      off.set(Math.sin(t * 7) * 0.01 * bob, -0.13 + Math.abs(Math.cos(t * 7)) * 0.012 * bob + Math.sin(t * 1.6) * 0.004, -0.4);
      root.position.copy(camera.position).add(off.applyQuaternion(camera.quaternion)); root.quaternion.copy(camera.quaternion);
      return;
    }
    parts.right.position.set(0, 0, 0); parts.right.rotation.set(0, 0, 0); parts.gunSlot.rotation.set(0, 0, 0);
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
