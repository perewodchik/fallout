// Руки с оружием от 1-го лица: настоящие руки персонажа (char/fpArms.ts) перед камерой; своё тело в этом виде не рисуется, только тень.
// Ствол лежит в кисти так же, как у персонажа со стороны; длинные держат второй рукой под цевьё, в прицеле мушка встаёт на линию взгляда.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { net } from './net';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { WEAPONS, type Look } from '@db/shared';
import { rebuildKey } from './char/character';
import { FOREND } from './char/arms';
import { createFpArms, type FpArms } from './char/fpArms';

/** Состояние, которое двигает руки: включено, ствол, прицел 0–1, отдача, перезарядка, качание при ходьбе; muzzle — дуло в мире (для трассера) */
export const vm = { on: false, weapon: 'pistol10', aim: 0, kick: 0, kickAt: 0, reload: false, speed: 0, look: null as Look | null, muzzle: null as THREE.Vector3 | null,
  /** Ближний бой: удар (1 → 0), какая рука, дубинка в руке; нога — пинок (1 → 0) */ punch: 0, side: 0, baton: false, leg: 0 };

/** Характер пружины отдачи от 1-го лица по классу ствола: откат Z, подброс Pitch, крен Roll, жёсткость K, демпфирование D */
const RECOIL_SPRING: Record<string, { back: number; pitch: number; roll: number; K: number; D: number }> = {
  pistol:   { back: 0.95, pitch: 1.15, roll: 0.7,  K: 340, D: 0.56 },
  revolver: { back: 1.35, pitch: 2.0,  roll: 1.1,  K: 210, D: 0.50 },
  smg:      { back: 0.75, pitch: 0.65, roll: 0.95, K: 420, D: 0.62 },
  rifle:    { back: 1.15, pitch: 0.95, roll: 0.65, K: 310, D: 0.58 },
  shotgun:  { back: 1.85, pitch: 1.75, roll: 1.25, K: 185, D: 0.48 },
  sniper:   { back: 1.95, pitch: 1.65, roll: 0.9,  K: 170, D: 0.50 },
};

/** Как держать: где ствол в кадре от бедра [x, y, z], в прицеле [y, z] (мушка — по центру кадра) */
const HOLD: Record<string, { hip: [number, number, number]; ads: [number, number] }> = {
  pistol10: { hip: [0.115, -0.135, -0.42], ads: [-0.092, -0.4] }, revolver44: { hip: [0.12, -0.15, -0.43], ads: [-0.125, -0.42] },
  smg: { hip: [0.13, -0.16, -0.32], ads: [-0.125, -0.32] }, rifle: { hip: [0.12, -0.16, -0.28], ads: [-0.125, -0.3] },
  tesla: { hip: [0.13, -0.18, -0.32], ads: [-0.14, -0.32] },
  hunting: { hip: [0.12, -0.18, -0.28], ads: [-0.14, -0.3] }, sawnoff: { hip: [0.13, -0.17, -0.37], ads: [-0.14, -0.34] }, shotgun: { hip: [0.12, -0.17, -0.28], ads: [-0.13, -0.3] },
};
const damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;

export function Viewmodel() {
  const { camera, scene } = useThree();
  const root = useMemo(() => new THREE.Group(), []);
  const leg = useMemo(() => {   // нога для пинка: голень комбинезона и ботинок, вылетает снизу
    const g = new THREE.Group(), boot = new THREE.MeshStandardMaterial({ color: '#2c1e14', roughness: 0.55 }), suit = new THREE.MeshStandardMaterial({ color: '#2d5fb0', roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: '#2b2a2a', roughness: 0.75 });
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 0.62, 14), suit); shin.rotation.x = Math.PI / 2; shin.position.z = 0.3;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.07, 0.16, 14), boot); cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.04;
    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.27, 0.09, 4, 0.035), boot); foot.position.set(0, 0.08, -0.13); foot.rotation.x = -0.12;
    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.106, 0.28, 0.025, 2, 0.01), dark); sole.position.set(0, 0.085, -0.18); sole.rotation.x = -0.12;
    g.add(shin, cuff, foot, sole); g.visible = false; return { g, suit };
  }, []);
  const arms = useRef<FpArms | null>(null), key = useRef('');
  useEffect(() => { root.visible = false; scene.add(root); scene.add(leg.g); return () => { scene.remove(root); scene.remove(leg.g); arms.current?.dispose(); arms.current = null; key.current = ''; }; }, [root, leg, scene]);
  const t = useMemo(() => ({ off: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), gun: new THREE.Matrix4(), one: new THREE.Vector3(1, 1, 1), mz: new THREE.Vector3(), /** перед камерой руки короче, чем кажется: за цевьё берёмся чуть ближе */ fore: (f?: [number, number]): [number, number] | null => f ? [Math.min(f[0], 0.25), f[1]] : null, turn: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2) }), []);
  const st = useRef({ yaw: 0, pitch: 0, sx: 0, sy: 0, run: 0, step: 0, re: 0, up: 0, last: '', clip: '', pip: undefined as THREE.Object3D | null | undefined,
    // пружина отдачи (STYLE.md §9): откат Z, подброс Pitch, крен Roll и откат затвора пистолета
    kickSeen: 0, rz: 0, rzv: 0, rp: 0, rpv: 0, rr: 0, rrv: 0, slide: 0 });
  useFrame(({ clock }, dt) => {
    const look = vm.look, s = st.current;
    if (look && key.current !== rebuildKey(look)) {   // внешность сменилась (зеркало) — новые руки
      const k = key.current = rebuildKey(look); void createFpArms(look).then(a => { if (key.current !== k) return a.dispose(); arms.current?.dispose(); arms.current = a; root.add(a.root); s.last = ''; s.pip = undefined; });
    }
    const a = arms.current; root.visible = vm.on && !!a; const pip = a && (s.pip ??= a.root.getObjectByName('bracelet') ?? null); if (pip) pip.visible = net.hasPip && !net.suitOf(net.id!); a?.ch.setPower(net.suitOf(net.id!)?.kind ?? '', true);
    vm.leg = Math.max(0, vm.leg - dt / 0.5); vm.kick = Math.max(0, vm.kick - dt * 7); leg.g.visible = vm.on && vm.leg > 0;
    if (leg.g.visible) {   // замах снизу → удар вперёд → назад
      const k = Math.sin(Math.min(1, (1 - vm.leg) * 1.15) * Math.PI); if (look) leg.suit.color.set(look.suit);
      leg.g.position.copy(camera.position).add(t.off.set(0.1, -0.95 + k * 0.6, 0.1 - k * 0.75).applyQuaternion(camera.quaternion)); leg.g.quaternion.copy(camera.quaternion).multiply(t.q.setFromEuler(t.e.set(-0.75 + k * 0.6, 0, 0)));
    }
    if (!vm.on || !a) { vm.muzzle = null; s.yaw = camera.rotation.y; s.pitch = camera.rotation.x; vm.punch = 0; return; }
    if (look) a.ch.set({ suit: look.suit, trim: look.trim, skin: look.skin });
    const item = vm.weapon || (vm.baton ? 'baton' : ''); if (item !== s.last) { s.last = item; s.up = 0; void a.ch.setWeapon(item).then(() => a.gun()?.traverse(o => { o.renderOrder = 10; (o as THREE.Mesh).castShadow = false; })); }
    s.up = Math.min(1, s.up + dt / 0.35);   // достаёт ствол снизу
    // руки чуть отстают от поворота головы
    const dy = Math.atan2(Math.sin(camera.rotation.y - s.yaw), Math.cos(camera.rotation.y - s.yaw)), dp = camera.rotation.x - s.pitch; s.yaw = camera.rotation.y; s.pitch = camera.rotation.x;
    const cl = THREE.MathUtils.clamp, sp = Math.max(dt, 1 / 120); s.sx = damp(s.sx, cl(dy / sp * 0.012, -0.05, 0.05), 10, dt); s.sy = damp(s.sy, cl(dp / sp * 0.012, -0.04, 0.04), 10, dt);
    const aim = vm.aim, calm = 1 - aim * 0.85; s.run = damp(s.run, vm.speed > 4.6 && aim < 0.1 && vm.kick <= 0 ? 1 : 0, 9, dt); s.step += dt * Math.min(vm.speed, 6.5) * 1.75;
    const bob = Math.min(1, vm.speed / 3.4) * calm, T = clock.elapsedTime, bx = Math.sin(s.step) * 0.011 * bob * (1 + s.run), by = -Math.abs(Math.cos(s.step)) * 0.012 * bob * (1 + s.run) + Math.sin(T * 1.5) * 0.0025 * calm, low = (1 - ss(s.up, 0, 1)) * 0.28;
    root.position.copy(camera.position); root.quaternion.copy(camera.quaternion);
    if (!vm.weapon) {   // кулаки и дубинка: та же анимация удара, что видят напарники
      vm.muzzle = null; const k = 1 - vm.punch, on = vm.punch > 0, hit = !on ? 0 : vm.baton ? (k < 0.3 ? k / 0.3 * 0.5 : k < 0.5 ? 0.5 + ss(k, 0.3, 0.5) * 0.5 : 1 - ss(k, 0.5, 1)) : k < 0.35 ? ss(k, 0, 0.35) : 1 - ss(k, 0.4, 1);
      vm.punch = Math.max(0, vm.punch - dt / (vm.baton ? 0.5 : 0.36)); if (s.clip !== 'aim') { s.clip = 'aim'; a.ch.play('aim', { fade: 0 }); }
      a.ch.update(dt); root.position.add(t.off.set(bx - s.sx, by + s.sy, 0).applyQuaternion(camera.quaternion)); root.updateMatrixWorld(true); a.guard(vm.baton, vm.side && !vm.baton ? 0 : hit, vm.side && !vm.baton ? hit : 0, -low); return;
    }
    if (s.clip !== 'aim') { s.clip = 'aim'; a.ch.play('aim', { fade: 0 }); }
    const w = WEAPONS[vm.weapon] ?? WEAPONS.pistol10, H = HOLD[w.id] ?? HOLD.pistol10, long = w.hands === 2;
    const rpDef = RECOIL_SPRING[w.cls] ?? RECOIL_SPRING.pistol;
    if (vm.kickAt !== s.kickSeen) {
      s.kickSeen = vm.kickAt;
      const adsK = 1 - aim * 0.38;
      s.rzv += 19 * rpDef.back * (0.85 + Math.random() * 0.3) * adsK;
      s.rpv += 17 * rpDef.pitch * (0.85 + Math.random() * 0.3) * adsK;
      s.rrv += (Math.random() < 0.5 ? -1 : 1) * 12 * rpDef.roll * adsK;
      s.slide = 1;
    }
    const h = Math.min(dt, 1 / 30), C = 2 * Math.sqrt(rpDef.K) * rpDef.D;
    s.rzv += (-rpDef.K * s.rz - C * s.rzv) * h; s.rz = cl(s.rz + s.rzv * h, -0.35, 1.8);
    s.rpv += (-rpDef.K * 0.85 * s.rp - C * 0.92 * s.rpv) * h; s.rp = cl(s.rp + s.rpv * h, -0.35, 2.0);
    s.rrv += (-rpDef.K * 1.1 * s.rr - C * s.rrv) * h; s.rr = cl(s.rr + s.rrv * h, -1.2, 1.2);
    s.slide = Math.max(0, s.slide - dt * 15);
    // перезарядка: ствол к груди и набок, левая уходит за магазином и возвращается — по кругу, пока сервер не закончит
    s.re = vm.reload ? s.re + dt / (w.perRound ? w.reload : Math.max(0.8, w.reload)) : 0; const rp = s.re % 1, re = vm.reload ? w.perRound ? ss(s.re, 0, 0.3) : ss(rp, 0, 0.15) * (1 - ss(rp, 0.85, 1)) : 0, away = vm.reload ? ss(rp, 0.12, 0.36) * (1 - ss(rp, 0.5, 0.74)) : 0;
    const x = lerp(H.hip[0], 0, aim) - s.run * 0.05 + s.rr * 0.004;
    const y = lerp(H.hip[1], H.ads[0], aim) - s.run * 0.05 - re * 0.03 + s.rp * (long ? 0.014 : 0.018);
    const z = lerp(H.hip[2], H.ads[1], aim) + s.rz * (long ? 0.052 : 0.042) + s.run * 0.05 + re * 0.06;
    t.e.set(s.rp * (long ? 0.12 : 0.24) - s.run * 0.42 + re * 0.35 - s.sy * 0.8 - low, s.run * (long ? 0.75 : 0.35) + s.sx * 1.2 + lerp(0.045, 0, aim) + s.rr * 0.03, re * 0.45 + s.run * 0.15 - s.sx * 1.5 + s.rr * 0.09, 'YXZ');
    t.gun.compose(t.off.set(x + bx - s.sx, y + by + s.sy - low, z), t.q.setFromEuler(t.e).multiply(t.turn), t.one);
    a.ch.update(dt); root.updateMatrixWorld(true); a.hold(t.gun, t.fore(FOREND[w.id]), away);
    const g = a.gun();
    // откат затвора на пистолете охраны 10мм
    const slideMesh = g?.getObjectByName('service_pistol_slide_a');
    if (slideMesh) { if (slideMesh.userData.baseX === undefined) slideMesh.userData.baseX = slideMesh.position.x; slideMesh.position.x = slideMesh.userData.baseX - s.slide * 0.032; }
    vm.muzzle = g && g.userData.id === vm.weapon ? g.children[0].localToWorld(t.mz.set(...w.muzzle)) : null;
  });
  return null;
}
