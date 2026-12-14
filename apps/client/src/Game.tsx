// Игровой экран M0: атриум Убежища 77, свой персонаж (предсказание), напарники (интерполяция), камера от третьего лица.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WORLD, PS, WEAPONS, GRENADE, skillValue, spreadFor, nadeLaunch, nadeStep, type Anim, type Box, type RosterEntry } from '@db/shared';
import { net, lerpAngle } from './net';
import { bindInput, look, readSample, onKey, mouse, held } from './input';
import { useHero } from './hero';
import { Enemies, Effects, shotFx, combatUI, pickPulseTarget } from './combat';

const pistol = WEAPONS.pistol10;
/** ?q=low — без теней и с пониженным разрешением (слабые ПК, автотесты без GPU) */
export const LOW = (new URLSearchParams(location.search).get('q') || localStorage.getItem('db.quality')) === 'low';
import { useCharacter } from './char/useCharacter';
import { Overlay } from './Overlay';
import { Viewmodel, vm } from './Viewmodel';

export function Game() {
  return (
    <>
      <Canvas shadows={!LOW} dpr={LOW ? 0.75 : [1, 2]} camera={{ fov: 70, near: 0.1, far: 120 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        onCreated={({ gl, camera }) => { (window as any).__gl = gl; (window as any).__cam = camera; }}>
        <Scene />
      </Canvas>
      <Overlay />
    </>
  );
}

function Scene() {
  const { gl, scene } = useThree();
  useEffect(() => bindInput(gl.domElement), [gl]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.35; scene.background = new THREE.Color('#0b0f13'); scene.fog = new THREE.Fog('#0b0f13', 18, 48);
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return (
    <>
      <hemisphereLight args={['#c9d8e6', '#2a2418', 0.55]} />
      <directionalLight position={[6, 14, 8]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={13} shadow-camera-bottom={-13} />
      {[[-9, -5], [9, -5], [-9, 5], [9, 5], [0, 0]].map(([x, z], i) => <pointLight key={i} position={[x, 6.2, z]} intensity={14} distance={16} decay={1.6} color={i === 4 ? '#ffd38a' : '#dfe9ff'} />)}
      <pointLight position={[0, 4.5, -9]} intensity={10} distance={10} color="#ffb000" />
      <Atrium />
      <LocalPlayer />
      <Remotes />
      <Enemies />
      <Effects />
      <Viewmodel />
    </>
  );
}

// ——— уровень ———
const MAT = {
  wall: new THREE.MeshStandardMaterial({ color: '#56626c', metalness: 0.55, roughness: 0.55 }),
  trim: new THREE.MeshStandardMaterial({ color: '#2f3840', metalness: 0.7, roughness: 0.4 }),
  pillar: new THREE.MeshStandardMaterial({ color: '#6b7680', metalness: 0.6, roughness: 0.45 }),
  crate: new THREE.MeshStandardMaterial({ color: '#7a5a36', metalness: 0.05, roughness: 0.85 }),
  console: new THREE.MeshStandardMaterial({ color: '#3a4249', metalness: 0.6, roughness: 0.5 }),
  door: new THREE.MeshStandardMaterial({ color: '#6f746e', metalness: 0.8, roughness: 0.35 }),
  stripe: new THREE.MeshStandardMaterial({ color: '#e8b83a', metalness: 0.2, roughness: 0.6 }),
  lamp: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#fff0c8', emissiveIntensity: 2.2 }),
  screen: new THREE.MeshStandardMaterial({ color: '#0a1a0a', emissive: '#59ff7a', emissiveIntensity: 1.2 }),
};

function floorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#3a3f43'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.05})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = '#25292c'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1; g.strokeRect(5, 5, 246, 246);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(18, 11); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

function Atrium() {
  const floor = useMemo(floorTexture, []);
  const { halfW, halfD } = WORLD;
  return (
    <group name="level">
      <mesh rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[halfW * 2, halfD * 2]} /><meshStandardMaterial map={floor} metalness={0.3} roughness={0.7} /></mesh>
      {/* жёлтая разметка безопасности перед гермодверью */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, -8.3]}><ringGeometry args={[3.4, 3.7, 48, 1, 0, Math.PI]} /><primitive object={MAT.stripe} attach="material" /></mesh>
      <mesh rotation-x={Math.PI / 2} position={[0, 7, 0]}><planeGeometry args={[halfW * 2, halfD * 2]} /><meshStandardMaterial color="#20262b" metalness={0.5} roughness={0.7} side={THREE.DoubleSide} /></mesh>
      {WORLD.boxes.map((b, i) => <BoxView key={i} b={b} />)}
      {/* светильники */}
      {[-12, -6, 0, 6, 12].map(x => [-6, 0, 6].map(z => <mesh key={`${x}${z}`} position={[x, 6.95, z]}><boxGeometry args={[2.2, 0.06, 0.35]} /><primitive object={MAT.lamp} attach="material" /></mesh>))}
      <VaultDoor />
      <Sign />
    </group>
  );
}

function BoxView({ b }: { b: Box }) {
  if (b.kind === 'door') return null;                         // рисуется отдельно — круглая гермодверь
  const mat = MAT[b.kind as keyof typeof MAT] ?? MAT.wall;
  return (
    <group position={[b.x, 0, b.z]}>
      <mesh position-y={b.h / 2} castShadow receiveShadow material={mat}><boxGeometry args={[b.w, b.h, b.d]} /></mesh>
      {b.kind === 'wall' && <mesh position-y={1.0} material={MAT.trim}><boxGeometry args={[b.w + 0.02, 0.12, b.d + 0.04]} /></mesh>}
      {b.kind === 'wall' && <mesh position-y={0.1} material={MAT.stripe}><boxGeometry args={[b.w + 0.02, 0.2, b.d + 0.04]} /></mesh>}
      {b.kind === 'pillar' && <mesh position-y={1.3} material={MAT.stripe}><boxGeometry args={[b.w + 0.04, 0.16, b.d + 0.04]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0, b.h + 0.18, -0.12]} rotation-x={-0.5} material={MAT.screen}><boxGeometry args={[0.8, 0.45, 0.05]} /></mesh>}
      {b.kind === 'console' && <mesh position={[0.35, b.h + 0.2, 0.15]} rotation-x={0.5} material={MAT.stripe}><cylinderGeometry args={[0.04, 0.04, 0.4]} /></mesh>}
      {b.kind === 'crate' && <mesh position-y={b.h + 0.001} rotation-x={-Math.PI / 2} material={MAT.trim}><planeGeometry args={[b.w * 0.9, b.d * 0.9]} /></mesh>}
    </group>
  );
}

function VaultDoor() {
  // гермодверь-шестерня Ø 6,4 м, утоплена в северную стену
  const teeth = 14;
  return (
    <group position={[0, 3.3, -10.95]}>
      <mesh rotation-x={Math.PI / 2} material={MAT.trim}><cylinderGeometry args={[3.55, 3.55, 0.3, 48]} /></mesh>
      <mesh rotation-x={Math.PI / 2} position-z={0.25} material={MAT.door} castShadow><cylinderGeometry args={[3.2, 3.2, 0.5, 48]} /></mesh>
      {Array.from({ length: teeth }, (_, i) => { const a = (i / teeth) * Math.PI * 2; return (
        <mesh key={i} position={[Math.cos(a) * 3.2, Math.sin(a) * 3.2, 0.25]} rotation-z={a} material={MAT.door}><boxGeometry args={[0.5, 0.55, 0.5]} /></mesh>); })}
      <mesh rotation-x={Math.PI / 2} position-z={0.52} material={MAT.stripe}><cylinderGeometry args={[1.25, 1.25, 0.06, 40]} /></mesh>
      <mesh position-z={0.56}><planeGeometry args={[2.2, 2.2]} /><meshStandardMaterial map={useMemo(() => textTexture(['77'], 256, 256, { font: '700 150px Oswald, Bahnschrift, Arial Narrow, sans-serif', color: '#1b1404' }), [])} transparent metalness={0.3} roughness={0.6} /></mesh>
    </group>
  );
}

function Sign() {
  const map = useMemo(() => textTexture(['УБЕЖИЩЕ 77 · АТРИУМ', '«Купол-Строй» — безопасность прежде всего'], 1024, 200,
    { font: '700 72px Oswald, Bahnschrift, Arial Narrow, sans-serif', small: '500 30px Roboto Condensed, Segoe UI, sans-serif', color: '#e8b83a', bg: 'rgba(10,12,14,.85)', frame: true }), []);
  return <mesh position={[-9, 4.6, -10.98]}><planeGeometry args={[5.6, 1.1]} /><meshStandardMaterial map={map} emissive="#ffffff" emissiveMap={map} emissiveIntensity={0.35} transparent /></mesh>;
}

/** Надписи на стенах — текстурой на плоскости: перекрываются персонажами и не «висят» поверх 3D, как DOM-подписи. */
function textTexture(lines: string[], w: number, h: number, o: { font: string; small?: string; color: string; bg?: string; frame?: boolean }) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!;
  if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, w, h); }
  if (o.frame) { g.strokeStyle = o.color; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = o.color; g.font = o.font;
  g.fillText(lines[0], w / 2, lines[1] ? h * 0.4 : h / 2);
  if (lines[1]) { g.font = o.small || o.font; g.fillStyle = '#cfc8b8'; g.fillText(lines[1], w / 2, h * 0.76); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ——— персонажи ———
/** Движение для анимации: передаётся через ref, чтобы не перерисовывать React каждый кадр */
export interface Motion { anim: Anim; speed: number; facing: number; fp: boolean; state: number; aim: boolean; act?: string; actUntil?: number; carried?: boolean }

export function pickClip(m: Motion): [string, number, boolean?] {
  if (m.state !== PS.Ok) return ['death', 1, true];                       // лежит (нокдаун) — поза падения
  if (m.act && performance.now() < (m.actUntil ?? 0)) return [m.act, 1.4, true];   // пинок, бросок гранаты
  if (m.anim === 'jump') return ['jump', 1];
  if (m.anim === 'crouch') return m.speed > 0.3 ? ['crouchWalk', m.speed / 1.5] : ['crouch', 1];
  if (m.speed > 4.6) return ['sprint', m.speed / 6.2];
  if (m.speed > 2.1) return ['jog', m.speed / 3.6];
  if (m.speed > 0.3) return ['walk', m.speed / 1.5];
  return [m.aim ? 'aim' : 'pistolIdle', 1];
}

function Avatar({ entry, motion, self }: { entry: RosterEntry; motion: React.MutableRefObject<Motion>; self?: boolean }) {
  const ch = useCharacter(entry.look, 'pistolIdle', WEAPON);
  useEffect(() => { if (ch && self) (window as any).__me = ch; }, [ch, self]);
  useFrame((_, dt) => {
    if (!ch) return;
    const m = motion.current;
    const [clip, ts, once] = pickClip(m);
    if (ch.anim !== clip) ch.play(clip, { fade: clip === 'jump' ? 0.12 : 0.22, once }); else if (!once) ch.speed(THREE.MathUtils.clamp(ts, 0.6, 1.5));
    ch.update(dt);
    ch.root.rotation.y = lerpAngle(ch.root.rotation.y, m.facing, 1 - Math.exp(-dt * (m.fp || m.aim ? 30 : 12)));
    ch.firstPerson(m.fp);
    // на плече: поза падения уводит таз на метр в сторону — возвращаем его к точке над плечом несущего
    ch.root.position.set(0, 0, 0);
    if (m.carried) {
      const pelvis = ch.root.getObjectByName('pelvis');
      if (pelvis) { ch.root.parent?.updateMatrixWorld(true); pelvis.getWorldPosition(pw); ch.root.parent!.getWorldPosition(gw); ch.root.position.set(gw.x - pw.x, 0.25 - (pw.y - gw.y), gw.z - pw.z); }
    }
  });
  return (
    <>
      {ch ? <primitive object={ch.root} /> : <mesh position-y={0.9}><capsuleGeometry args={[0.3, 1, 4, 12]} /><meshStandardMaterial color={entry.color} transparent opacity={0.35} /></mesh>}
      {!self && <Html position={[0, 2.1 * entry.look.height, 0]} center distanceFactor={10} pointerEvents="none"><div className="nametag" style={{ borderColor: entry.color }}>{entry.name}</div></Html>}
    </>
  );
}
const WEAPON = { weapon: true };
const pw = new THREE.Vector3(), gw = new THREE.Vector3();

const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), headPos = new THREE.Vector3(), fwd = new THREE.Vector3(), muzzle = new THREE.Vector3();

function useRoster() {
  const [v, setV] = useState(0);
  useFrame(() => { if (net.rosterVersion !== v) setV(net.rosterVersion); });
  return net.roster;
}

function LocalPlayer() {
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: look.yaw + Math.PI, fp: localStorage.getItem('db.view') === 'fp', state: PS.Ok, aim: false });
  const camDist = useRef(3.6), zoom = useRef(0), nextShot = useRef(0), lastShot = useRef(-9), bloom = useRef(0);
  const { camera, scene } = useThree();
  const roster = useRoster();
  const me = roster.get(net.room?.sessionId);
  const gunSkill = useMemo(() => skillValue(useHero.getState().profile, pistol.skill), []);
  useEffect(() => { net.onFirstSnap = (s) => { look.yaw = s.yaw; motion.current.facing = s.yaw + Math.PI; }; }, []);
  const act = (name: string, ms: number) => { motion.current.act = name; motion.current.actUntil = performance.now() + ms; };
  const nadeHold = useRef(-1), lastE = useRef(0);
  useEffect(() => onKey(c => {
    const ok = net.vitals.state === PS.Ok;
    if (c === 'KeyE') {   // двойное E — взять раненого на плечо / положить
      const t = performance.now(); if (t - lastE.current < 320) { net.carry(); lastE.current = 0; } else lastE.current = t;
    }
    if (c === 'KeyF' && ok) { net.kick(look.yaw); act('punch', 550); motion.current.facing = look.yaw + Math.PI; }
    if (c === 'KeyG' && ok && net.vitals.nades > 0 && nadeHold.current < 0) nadeHold.current = performance.now();
    if (c === 'KeyQ' && ok && !net.vitals.pulse && (net.vitals.ammo <= 0 || net.vitals.reloading)) {
      combatUI.flash = { text: 'Прицел-Пульс: нужен заряженный магазин', at: performance.now() }; if (!net.vitals.reloading) net.reload();
    } else if (c === 'KeyQ' && ok && !net.vitals.pulse) {
      const t = pickPulseTarget(camera as THREE.PerspectiveCamera);
      if (t) { net.pulse(t.id); combatUI.pulseTarget = t.id; combatUI.pulseUntil = performance.now() + 1500; combatUI.chance = 0; }
      else combatUI.flash = { text: 'Прицел-Пульс: нет цели в прицеле', at: performance.now() };
    }
    if (c === 'KeyV') { motion.current.fp = !motion.current.fp; localStorage.setItem('db.view', motion.current.fp ? 'fp' : 'tp'); }
    if (c === 'KeyR' && net.vitals.state === PS.Ok && !net.vitals.reloading && net.vitals.ammo < pistol.mag) net.reload();
  }), []);
  useFrame(({ clock }, dt) => {
    net.interpolate();
    const ok = net.vitals.state === PS.Ok;
    net.aim = ok && mouse.aim; net.reviveHeld = ok && held('KeyE');
    const alpha = net.update(dt, readSample());
    const a = net.prev, b = net.me, o = net.offset, m = motion.current, now = clock.elapsedTime;
    const x = a.x + (b.x - a.x) * alpha + o.x, y = a.y + (b.y - a.y) * alpha + o.y, z = a.z + (b.z - a.z) * alpha + o.z;
    g.current.position.set(x, y, z);
    m.anim = net.anim; m.speed = Math.hypot(b.vx, b.vz); m.state = net.vitals.state;
    m.aim = net.aim || now - lastShot.current < 0.8;
    // от 3-го лица тело разворачивается по ходу движения (как в экшенах); при прицеле, стрельбе и от 1-го лица — по взгляду
    m.carried = net.vitals.carried;
    if (m.carried) m.facing = b.yaw + Math.PI / 2;            // лежит поперёк плеч несущего
    else if (m.fp || m.aim) m.facing = look.yaw + Math.PI; else if (m.speed > 0.5) m.facing = Math.atan2(b.vx, b.vz);
    if (!b.ground) m.anim = 'jump';
    zoom.current = THREE.MathUtils.lerp(zoom.current, net.aim ? 1 : 0, 1 - Math.exp(-dt * 12));
    const cam = camera as THREE.PerspectiveCamera;
    const fov = 70 - 18 * zoom.current; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    const height = me?.look.height ?? 1;
    vm.on = m.fp && m.state === PS.Ok; vm.speed = m.speed; vm.reload = net.vitals.reloading; if (me) { vm.suit = me.look.suit; vm.trim = me.look.trim; }
    if (m.fp) {
      const head = g.current.getObjectByName('Head');
      g.current.updateMatrixWorld(true);
      if (head) head.getWorldPosition(headPos); else headPos.set(x, y + 1.6 * height, z);
      camera.position.copy(headPos).add(dir.set(0, 0.06, -0.12).applyEuler(camera.rotation));
    } else {
      // от 3-го лица: за правым плечом (в прицеле — ближе), камера не проходит сквозь стены
      const crouch = m.anim === 'crouch' ? 0.45 : m.state !== PS.Ok ? 1.1 : 0;
      const pivot = tmp.set(x, y + 1.6 * height - crouch, z);
      const back = dir.set(0.45 + 0.1 * zoom.current, 0.15 - 0.05 * zoom.current, 1).applyEuler(camera.rotation).normalize();
      const level = scene.getObjectByName('level');
      let want = 3.6 - 2.0 * zoom.current;
      if (level) { ray.set(pivot, back); ray.far = want; const hit = ray.intersectObject(level, true)[0]; if (hit) want = Math.max(0.6, hit.distance - 0.25); }
      camDist.current = want < camDist.current ? want : THREE.MathUtils.lerp(camDist.current, want, 1 - Math.exp(-dt * 6));
      camera.position.copy(pivot).addScaledVector(back, camDist.current);
    }
    // граната: удержание G — дуга броска (дольше держишь — дальше), отпустил — бросок
    combatUI.arc = null;
    if (nadeHold.current >= 0) {
      const power = Math.min(1, 0.4 + (performance.now() - nadeHold.current) / 900);
      camera.getWorldDirection(fwd);
      const start = { x: x + Math.cos(look.yaw) * 0.3, y: y + 1.55 * height, z: z - Math.sin(look.yaw) * 0.3 };
      if (!ok) nadeHold.current = -1;
      else if (!held('KeyG')) { net.nade([r3(fwd.x), r3(fwd.y), r3(fwd.z)], power); nadeHold.current = -1; act('interact', 500); }
      else {
        const n = nadeLaunch(start, fwd, power), pts: number[] = [];
        for (let i = 0; i < 60 && n.t < GRENADE.fuse; i++) { pts.push(n.x, n.y, n.z); nadeStep(n, 1 / 30, WORLD.boxes); }
        combatUI.arc = pts; combatUI.arcEnd = [n.x, n.y, n.z];
      }
    }
    // Прицел-Пульс: камера сама наводится на цель, пока сервер ведёт очередь
    const pt = combatUI.pulseTarget >= 0 && performance.now() < combatUI.pulseUntil ? net.enemies.get(combatUI.pulseTarget)?.view : undefined;
    if (pt && pt.state !== 3) {
      const dx = pt.x - camera.position.x, dy = 1.2 - camera.position.y, dz = pt.z - camera.position.z;
      const k = 1 - Math.exp(-dt * 10);
      look.yaw = lerpAngle(look.yaw, Math.atan2(-dx, -dz), k); look.pitch = THREE.MathUtils.lerp(look.pitch, Math.atan2(dy, Math.hypot(dx, dz)), k);
      m.aim = true; m.facing = look.yaw + Math.PI;
    } else if (performance.now() > combatUI.pulseUntil) combatUI.pulseTarget = -1;
    // тряска камеры от близких взрывов
    if (combatUI.shake > 0) { camera.rotation.x += (Math.random() - 0.5) * combatUI.shake * 0.05; camera.rotation.y += (Math.random() - 0.5) * combatUI.shake * 0.05; combatUI.shake = Math.max(0, combatUI.shake - dt * 2.5); }
    // стрельба: удержание ЛКМ — огонь с темпом оружия; разброс зависит от навыка, прицела и движения
    bloom.current = Math.max(0, bloom.current - dt * 2.5);
    const v = net.vitals;
    if (mouse.fire && ok && !v.reloading && !v.pulse && nadeHold.current < 0 && now >= nextShot.current) {
      if (v.ammo <= 0) { net.reload(); nextShot.current = now + 0.4; }
      else {
        nextShot.current = now + 1 / pistol.rate; lastShot.current = now;
        const spread = spreadFor(pistol, gunSkill) * (net.aim ? 0.5 : 1) * (m.speed > 0.5 ? 1.6 : 1) * (1 + bloom.current);
        camera.getWorldDirection(fwd);
        fwd.x += (Math.random() - 0.5) * 2 * spread; fwd.y += (Math.random() - 0.5) * 2 * spread; fwd.z += (Math.random() - 0.5) * 2 * spread; fwd.normalize();
        const p = camera.position;
        net.fire([r3(p.x), r3(p.y), r3(p.z)], [r3(fwd.x), r3(fwd.y), r3(fwd.z)]);
        net.vitals.ammo--;                                   // предсказание счётчика; сервер поправит следующим снимком
        // свой трассер — сразу (не ждём сервер): от ствола до первой преграды по лучу камеры
        vm.kick = 1;
        const gun = g.current.getObjectByName('hand_r'); if (m.fp) muzzle.copy(camera.position).add(dir.set(0.17, -0.12, -0.7).applyQuaternion(camera.quaternion)); else if (gun) gun.getWorldPosition(muzzle); else muzzle.set(x, y + 1.4, z);
        ray.set(p, fwd); ray.far = pistol.range;
        const hits = ray.intersectObjects([scene.getObjectByName('level')!, scene.getObjectByName('enemies')!].filter(Boolean), true);
        const end = hits[0]?.point ?? p.clone().addScaledVector(fwd, pistol.range);
        shotFx(muzzle.clone(), end.clone(), !!hits[0], me?.color ?? '#ffd27a');
        bloom.current = Math.min(1.5, bloom.current + 0.35);
        look.pitch = Math.min(0.9, look.pitch + 0.012 * (net.aim ? 0.6 : 1)); look.yaw += (Math.random() - 0.5) * 0.006;   // отдача
      }
    }
  });
  return <group ref={g}>{me && <Avatar entry={me} motion={motion} self />}</group>;
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function Remotes() {
  const [ids, setIds] = useState<string[]>([]);
  useFrame(() => {
    const now = [...net.remotes.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  return <>{ids.map(id => <RemotePlayer key={id} id={id} />)}</>;
}

function RemotePlayer({ id }: { id: string }) {
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: 0, fp: false, state: PS.Ok, aim: false });
  const last = useRef<{ x: number; z: number } | null>(null), lastShot = useRef(-9);
  const roster = useRoster();
  const entry = roster.get(id);
  useEffect(() => net.onFx(f => {
    if (f.k === 'shot' && f.by === id) lastShot.current = performance.now() / 1000;
    if (f.k === 'kick' && f.by === id) { motion.current.act = 'punch'; motion.current.actUntil = performance.now() + 550; }
  }), [id]);
  useFrame((_, dt) => {
    const v = net.remotes.get(id)?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, v.y, v.z);
    const m = motion.current; m.anim = v.anim; m.state = v.state; m.aim = v.aim || performance.now() / 1000 - lastShot.current < 0.8;
    // скорость и направление — по интерполированному пути (снимок несёт только позицию и взгляд)
    if (last.current && dt > 0) {
      const dx = v.x - last.current.x, dz = v.z - last.current.z, sp = Math.hypot(dx, dz) / dt;
      m.speed = THREE.MathUtils.lerp(m.speed, sp, 1 - Math.exp(-dt * 10));
      m.carried = v.y > 0.9 && v.state === PS.Down;
      if (m.carried) m.facing = v.yaw + Math.PI / 2;   // его несут на плече
      else if (m.aim) m.facing = v.yaw + Math.PI; else if (sp > 0.5) m.facing = Math.atan2(dx, dz);
    } else m.facing = v.yaw + Math.PI;
    last.current = { x: v.x, z: v.z };
  });
  if (!entry) return null;
  return <group ref={g}><Avatar entry={entry} motion={motion} /></group>;
}
