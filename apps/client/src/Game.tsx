// Игровой экран M0: атриум Убежища 77, свой персонаж (предсказание), напарники (интерполяция), камера от третьего лица.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { WORLD, PS, WEAPONS, LISA, SKIN_TONES, levelAt, ceilAt, gunWith, GRENADE, skillValue, spreadFor, nadeLaunch, nadeStep, type Anim, type Box, type RosterEntry, type Look } from '@db/shared';
import { net, lerpAngle } from './net';
import { bindInput, look, readSample, onKey, mouse, held } from './input';
import { useHero } from './hero';
import { Enemies, Effects, shotFx, combatUI, pickPulseTarget } from './combat';

/** Пистолет с модами верстака (M5): темп, разброс, магазин, дальность */
const gunNow = () => gunWith(net.inv.mods);
/** ?q=low — без теней и с пониженным разрешением (слабые ПК, автотесты без GPU) */
export const LOW = (new URLSearchParams(location.search).get('q') || localStorage.getItem('db.quality')) === 'low';
import { useCharacter } from './char/useCharacter';
import { Overlay } from './Overlay';
import { Level } from './Level';
import { SurfaceSky } from './Surface';
import { nearInteract, nearLoot } from './MissionHud';
import { useUI } from './store';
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
      <SunFollow />
      <LevelLights />
      <Level />
      <SurfaceSky />
      <LocalPlayer />
      <Remotes />
      <Enemies />
      <Effects />
      <Viewmodel />
      <Drops />
    </>
  );
}


/** Свет — только уровня, где стоит игрок: 18 точечных источников сразу слишком тяжелы для слабых ПК */
function LevelLights() {
  const [lv, setLv] = useState(1);
  useFrame(() => { const l = levelAt(net.me.x); if (l !== lv) setLv(l); });
  return (
    <>
      <group visible={lv === 1}>
      {[[-9, -5], [9, -5], [-9, 5], [9, 5]].map(([x, z], i) => <pointLight key={i} position={[x, 6.2, z]} intensity={16} distance={17} decay={1.6} color="#dfe9ff" />)}
      <pointLight position={[0, 4.5, -9]} intensity={10} distance={10} color="#ffb000" />
      {/* южные помещения: пост (холодный), коридор, офис (тёплый) */}
      <pointLight position={[-11, 5, 15.4]} intensity={9} distance={11} color="#cfe0ff" />
      <pointLight position={[0, 5, 15.4]} intensity={6} distance={9} color="#dfe9ff" />
      <pointLight position={[11, 5, 15.4]} intensity={9} distance={11} color="#ffd9a0" />
      {/* пещера: дневной свет из выхода */}
      <pointLight position={[0, 4, -24]} intensity={22} distance={18} decay={1.4} color="#fff0d0" />
      </group>
      <group visible={lv === 3}>
      <pointLight position={[76, 3.6, 9]} intensity={8} distance={14} color="#9fd8ff" />
      <pointLight position={[95, 3.6, 10]} intensity={6} distance={14} color="#ffcf8a" />
      </group>
      <group visible={lv === 2}>
      <pointLight position={[150, 3.2, 2]} intensity={9} distance={16} color="#ffe2b0" />
      <pointLight position={[170, 3.2, 3]} intensity={9} distance={16} color="#e6f4ff" />
      <pointLight position={[160, 3.2, -7]} intensity={7} distance={14} color="#ffe2b0" />
      </group>
    </>
  );
}

/** Направленный свет (тени) ходит за игроком: уровни разнесены по карте, одна тень на всё — слишком мутная */
function SunFollow() {
  const l = useRef<THREE.DirectionalLight>(null!);
  useFrame(() => {
    const x = net.me.x, z = net.me.z, out = levelAt(x) === 4, L = l.current;
    // на поверхности — низкое жаркое солнце пустоши и тень пошире; в убежище — «технический» верхний свет
    if (out) { L.position.set(x - 30, 42, z + 24); L.intensity = 2.4; L.color.set('#ffe2b8'); } else { L.position.set(x + 6, 14, z + 4); L.intensity = 1.1; L.color.set('#ffffff'); }
    const sc = L.shadow.camera, half = out ? 40 : 22;
    if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.far = out ? 120 : 60; sc.updateProjectionMatrix(); }
    L.target.position.set(x, 0, z); L.target.updateMatrixWorld();
  });
  return <directionalLight ref={l} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
    shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} />;
}

// ——— персонажи ———
/** Движение для анимации: передаётся через ref, чтобы не перерисовывать React каждый кадр */
export interface Motion { anim: Anim; speed: number; facing: number; fp: boolean; state: number; aim: boolean; act?: string; actUntil?: number; carried?: boolean; armed?: boolean }

export function pickClip(m: Motion): [string, number, boolean?] {
  if (m.state !== PS.Ok) return ['death', 1, true];                       // лежит (нокдаун) — поза падения
  if (m.act && performance.now() < (m.actUntil ?? 0)) return [m.act, 1.4, true];   // пинок, бросок гранаты
  if (m.anim === 'jump') return ['jump', 1];
  if (m.anim === 'crouch') return m.speed > 0.3 ? ['crouchWalk', m.speed / 1.5] : ['crouch', 1];
  if (m.speed > 4.6) return ['sprint', m.speed / 6.2];
  if (m.speed > 2.1) return ['jog', m.speed / 3.6];
  if (m.speed > 0.3) return ['walk', m.speed / 1.5];
  return [m.armed === false ? 'idle' : m.aim ? 'aim' : 'pistolIdle', 1];
}

function Avatar({ entry, motion, self, armed = true }: { entry: RosterEntry; motion: React.MutableRefObject<Motion>; self?: boolean; armed?: boolean }) {
  const ch = useCharacter(entry.look, 'pistolIdle', armed ? WEAPON : UNARMED);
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
      {!self && <Html position={[0, 2.1 * entry.look.height, 0]} center distanceFactor={10} pointerEvents="none" zIndexRange={[40, 0]}><div className="nametag" style={{ borderColor: entry.color }}>{entry.name}</div></Html>}
    </>
  );
}
const WEAPON = { weapon: true }, UNARMED = { weapon: false };
const pw = new THREE.Vector3(), gw = new THREE.Vector3();

const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), headPos = new THREE.Vector3(), fwd = new THREE.Vector3(), muzzle = new THREE.Vector3();

function useRoster() {
  const [v, setV] = useState(0);
  useFrame(() => { if (net.rosterVersion !== v) setV(net.rosterVersion); });
  return net.roster;
}

function LocalPlayer() {
  const [armed, setArmed] = useState(net.vitals.armed);
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: look.yaw + Math.PI, fp: localStorage.getItem('db.view') === 'fp', state: PS.Ok, aim: false });
  const camDist = useRef(3.6), zoom = useRef(0), nextShot = useRef(0), lastShot = useRef(-9), bloom = useRef(0);
  const { camera, scene } = useThree();
  const roster = useRoster();
  const me = roster.get(net.room?.sessionId);
  const gunSkill = useMemo(() => skillValue(useHero.getState().profile, WEAPONS.pistol10.skill), []);
  useEffect(() => { net.onFirstSnap = (s) => { look.yaw = s.yaw; motion.current.facing = s.yaw + Math.PI; }; }, []);
  const act = (name: string, ms: number) => { motion.current.act = name; motion.current.actUntil = performance.now() + ms; };
  const nadeHold = useRef(-1), lastE = useRef(0), using = useRef('');
  useEffect(() => onKey(c => {
    if (useUI.getState().pip || net.panel) return;          // открыт браслет или окно хаба — игровые клавиши не действуют
    const ok = net.vitals.state === PS.Ok;
    if (c === 'Digit3' && ok && !net.dlg.node) { if (net.inv.items.stim) net.useItem('stim'); else combatUI.flash = { text: 'Нет стимуляторов', at: performance.now() }; }
    if (c === 'KeyE') {   // двойное E — взять раненого на плечо / положить; рядом с предметом миссии — взаимодействие
      const t = performance.now(); if (t - lastE.current < 320) { net.carry(); lastE.current = 0; } else lastE.current = t;
      const it = nearInteract(), downedNear = [...net.remotes.values(), ...(net.lisa ? [net.lisa] : [])].some(r => r.view.state === PS.Down && Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) < 1.8);
      if (it && !downedNear && !using.current) { net.use(it.id, true); using.current = it.id; }
      else if (!it && !downedNear) { const l = nearLoot(); if (l) net.loot(l.id); }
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
    if (c === 'KeyR' && net.vitals.state === PS.Ok && !net.vitals.reloading && net.vitals.ammo < gunNow().mag) net.reload();
  }), []);
  useFrame(({ clock }, dt) => {
    net.interpolate();
    const pistol = gunNow();
    const ok = net.vitals.state === PS.Ok;
    if (using.current && (!held('KeyE') || !ok)) { net.use(using.current, false); using.current = ''; }
    net.aim = ok && mouse.aim; net.reviveHeld = ok && held('KeyE') && !using.current;
    const alpha = net.update(dt, readSample());
    const a = net.prev, b = net.me, o = net.offset, m = motion.current, now = clock.elapsedTime;
    const x = a.x + (b.x - a.x) * alpha + o.x, y = a.y + (b.y - a.y) * alpha + o.y, z = a.z + (b.z - a.z) * alpha + o.z;
    g.current.position.set(x, y, z);
    m.anim = net.anim; m.speed = Math.hypot(b.vx, b.vz); m.state = net.vitals.state; m.armed = net.vitals.armed;
    if (armed !== net.vitals.armed) setArmed(net.vitals.armed);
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
    vm.on = m.fp && m.state === PS.Ok && net.vitals.armed; vm.speed = m.speed; vm.reload = net.vitals.reloading; if (me) { vm.suit = me.look.suit; vm.trim = me.look.trim; }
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
        for (let i = 0; i < 60 && n.t < GRENADE.fuse; i++) { pts.push(n.x, n.y, n.z); nadeStep(n, 1 / 30, WORLD.boxes, ceilAt(n.x)); }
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
    if (mouse.fire && ok && v.armed && !v.reloading && !v.pulse && nadeHold.current < 0 && now >= nextShot.current) {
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
  return <group ref={g}>{me && <Avatar entry={me} motion={motion} self armed={armed} />}</group>;
}
const r3 = (v: number) => Math.round(v * 1000) / 1000;

function Remotes() {
  const [ids, setIds] = useState<string[]>([]);
  useFrame(() => {
    const now = [...net.remotes.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  const [lisa, setLisa] = useState(false);
  useFrame(() => { if (!!net.lisa !== lisa) setLisa(!!net.lisa); });
  return <>{ids.map(id => <RemotePlayer key={id} id={id} />)}{lisa && <Companion />}</>;
}

/** Лиза-компаньон: тот же аватар, что у игроков (поза ранения, на плече у несущего), позиция — из снимков сервера */
const LISA_ENTRY: RosterEntry = { id: 'lisa', name: 'Лиза', color: '#f2f2f2', level: 1, xp: 0, maxHp: LISA.hp,
  look: { ...LISA.look, skin: SKIN_TONES[0], beard: false, dirt: 0.05 } as Look };
function Companion() {
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: 0, fp: false, state: PS.Ok, aim: false, armed: false });
  useFrame((_, dt) => {
    const v = net.lisa?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, v.y, v.z);
    const m = motion.current, sp = v.anim === 'run' ? 5 : v.anim === 'walk' ? 2.5 : 0;
    m.anim = v.anim; m.state = v.state; m.speed = THREE.MathUtils.lerp(m.speed, sp, 1 - Math.exp(-dt * 10));
    m.carried = v.y > 0.9 && v.state === PS.Down;
    m.facing = m.carried ? v.yaw + Math.PI / 2 : v.yaw + Math.PI;
  });
  return <group ref={g}><Avatar entry={LISA_ENTRY} motion={motion} armed={false} /></group>;
}

function RemotePlayer({ id }: { id: string }) {
  const [armed, setArmed] = useState(true);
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
    if (!!v.armed !== armed) setArmed(!!v.armed);
    const m = motion.current; m.anim = v.anim; m.state = v.state; m.armed = !!v.armed; m.aim = v.aim || performance.now() / 1000 - lastShot.current < 0.8;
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
  return <group ref={g}><Avatar entry={entry} motion={motion} armed={armed} /></group>;
}

/** Сумки с лутом на полу (с убитых врагов) */
const bagGeo = new THREE.BoxGeometry(0.45, 0.22, 0.3), bagMat = new THREE.MeshStandardMaterial({ color: '#5a4a2e', roughness: 0.9 });
function Drops() {
  const [v, setV] = useState(0);
  useFrame(() => { if (net.questVersion !== v) setV(net.questVersion); });
  return <>{net.drops.map(([id, x, z]) => <mesh key={id} geometry={bagGeo} material={bagMat} position={[x, 0.11, z]} rotation-y={id} castShadow />)}</>;
}
