// Игровой экран M0: атриум Убежища 67, свой персонаж (предсказание), напарники (интерполяция), камера от третьего лица.
import { seenProps } from './seen';
import { SIT_UP } from './Surface';
import { nearChair, sitDown, standUp } from './Chairs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import type { CharOpts } from './char/character';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND, CARS, ENEMIES, REGIONS, SURFACE_REGIONS, HUTS, HOUSES, SALOON, halfX, halfZ, RUST_ROOMS, H17, H17_LIDS, nearBoxes, floorAt, terrainAt, RIDES, cabState, WORLD, PS, WEAPONS, LISA, KLOD, SKIN_TONES, levelAt, ceilAt, weaponOf, WEAPON_IDS, GRENADE, skillValue, spreadNow, nadeLaunch, nadeStep, ITEMS, MELEE, KICK, meleeKind, meleeTarget, radEffects, RAD_GLOW_TIER, type Anim, type Box, type RosterEntry, type Look, INTERACT, rayBox, rayTerrain, workOf, spotOf, type Interactable, type Work } from '@db/shared';
import { build, buildKey, nearPiece, placeNow, topCamera } from './build';
import { KLOD_LOOK } from './klodLook';
import { Spark } from './Spark';
import { myProfile } from './prog';
import { net, lerpAngle } from './net';
import { bindInput, look, readSample, onKey, mouse, held } from './input';
import { useHero } from './hero';
import { Enemies, Effects, shotFx, tracerOf, combatUI, pickPulseTarget, bloodFor } from './combat';

/** Ствол в руках (у пистолета — с модами верстака M5): темп, разброс, магазин, дальность, отдача */
const gunNow = () => weaponOf(net.vitals.weapon || 'pistol10', net.inv.mods, net.inv.prog?.perks);
import { gunshot, click, sfx } from './sfx';
/** Стволы в инвентаре — по порядку кольца выбора */
const owned = () => WEAPON_IDS.filter(w => (net.inv.items[w] ?? 0) > 0);
/** ?q=low — без теней и с пониженным разрешением (слабые ПК, автотесты без GPU) */
export const LOW = QUALITY === 'low';
import { moveLips } from './voice';
import { eyesOfNear } from './gaze';
import { useCharacter } from './char/useCharacter';
import type { Strike } from './char/character';
import { Overlay } from './Overlay';
import { Level } from './Level';
import { SKY, SurfaceSky } from './Sky';
import { nearBaseBoard, nearCollectible } from './Collectibles';
import { tableShot } from './tableCam';
import { nearSuit } from './Arsenal';
import { view } from './target';
import { interactHidden, lootTarget, nearFire, nearInteract, nearLoot } from './MissionHud';
import { EMOTE_CLIP, WORK_CLIP, jobsNow, makeHands } from './char/work';
import { pressEmote } from './Emotes';
import { talkBoxes, talkCamera, talkFace, talkHeld } from './talkCam';
import { MarkProjector, pressMark } from './Marks';
import { useUI } from './store';
import { POSTFX } from './postfx';
import { SUN } from './style/air';
import { Q, QUALITY } from './quality';
import { Viewmodel, vm } from './Viewmodel';
import { getSlots } from './slots';
import { Soundscape } from './Soundscape';
import { Cars, boarding, nearCar, riding, updateCarPoses, type Step } from './cars';
import { mirrorUI, Mirrors } from './Mirror';
import { nearby } from './cull';
import { LevelLights, REST, Warmup, useLamps, outdoors, paintFrame } from './lights';
import { prefs } from './settings';
import { PAL } from './style/palette';
import { WEAR_OUT } from './style/wear';
import { clampCameraSafe, keepAboveGround, nearHeaders, resolveThirdPersonCamera, sweepBoxes } from './cameraCollide';

/** Перекрытия тонкие, а луч камеры идёт полого: край кадра пролезал сквозь потолок и показывал соседний этаж.
 *  Камера остаётся на том же этаже, что и голова: не ближе 0,34 м к плите сверху (ниже балок) и снизу */
const LID = 0.34;
/** Точка на поверхности (а не в убежище, где земли нет) */
const onLand = (x: number, z: number) => x > GROUND.x0 && z > GROUND.z0 && x < GROUND.x0 + GROUND.nx - 1 && z < GROUND.z0 + GROUND.nz - 1;
function underSlab(c: THREE.Vector3, pivot: THREE.Vector3) {
  const head = pivot.y;
  const clampCeil = (low: number, pad = LID) => { if (head < low && c.y > low - pad) c.y = Math.max(head - 0.6, low - pad); };
  const hold = (b: Box) => {
    if (Math.abs(c.x - b.x) > b.w / 2 + LID || Math.abs(c.z - b.z) > b.d / 2 + LID) return; const low = b.y ?? b.h - 0.2;
    if (head < low && c.y > low - LID) c.y = Math.max(head - 0.6, low - LID); else if (head > b.h && c.y < b.h + LID) c.y = b.h + LID;
  };
  for (const b of nearBoxes(WORLD.boxes, c.x, c.z)) if (b.slab && b.y) hold(b);
  if (Math.abs(c.x - H17.x) < H17.hx + 1 && Math.abs(c.z - H17.z) < H17.hz + 1) for (const b of H17_LIDS) hold(b);
  const lv = levelAt(c.x);
  if (lv !== 4) { clampCeil(ceilAt(c.x, c.z)); return; }
  const inRect = (x0: number, x1: number, z0: number, z1: number) =>
    (c.x > x0 - 0.35 && c.x < x1 + 0.35 && c.z > z0 - 0.35 && c.z < z1 + 0.35) ||
    (pivot.x > x0 - 0.2 && pivot.x < x1 + 0.2 && pivot.z > z0 - 0.2 && pivot.z < z1 + 0.2);
  for (const h of HUTS) {
    if (Math.abs(pivot.x - h.x) > h.w / 2 + 5 || Math.abs(pivot.z - h.z) > h.d / 2 + 5) continue;
    if (inRect(h.x - h.w / 2, h.x + h.w / 2, h.z - h.d / 2, h.z + h.d / 2)) clampCeil(terrainAt(h.x, h.z) + h.h, 0.32);
  }
  for (const h of HOUSES) {
    const hx = halfX(h), hz = halfZ(h);
    if (Math.abs(pivot.x - h.x) > hx + 5 || Math.abs(pivot.z - h.z) > hz + 5) continue;
    if (inRect(h.x - hx, h.x + hx, h.z - hz, h.z + hz)) clampCeil(terrainAt(h.x, h.z) + (h.h ?? 3.6), 0.32);
  }
  if (inRect(SALOON.x0, SALOON.x1, SALOON.z0, SALOON.z1)) clampCeil(terrainAt(500, -338) + 3.8, 0.32);
  for (const r of RUST_ROOMS) {
    if (Math.abs(pivot.x - r.x) > r.w / 2 + 5 || Math.abs(pivot.z - r.z) > r.d / 2 + 5) continue;
    if (inRect(r.x - r.w / 2, r.x + r.w / 2, r.z - r.d / 2, r.z + r.d / 2)) clampCeil(floorAt(r.x, r.z) + r.h, 0.32);
  }
}
/** Камера снаружи не заглядывает в дом через дверь или угол: на какой доле отрезка pivot → камера начинается чужое помещение (1 — не начинается) */
function roomEdge(p: THREE.Vector3, c: THREE.Vector3): number {
  let k = 1; const dx = c.x - p.x, dz = c.z - p.z;
  for (const r of SURFACE_REGIONS) {
    if (r.open || p.x < r.x0 - 8 || p.x > r.x1 + 8 || p.z < r.z0 - 8 || p.z > r.z1 + 8) continue;
    if (p.x > r.x0 - 0.3 && p.x < r.x1 + 0.3 && p.z > r.z0 - 0.3 && p.z < r.z1 + 0.3) continue;   // мы внутри или в дверях
    const e = 0.28, t = (a: number, d: number, lo: number, hi: number): [number, number] => Math.abs(d) < 1e-6 ? a > lo && a < hi ? [-1e9, 1e9] : [1, -1] : d > 0 ? [(lo - a) / d, (hi - a) / d] : [(hi - a) / d, (lo - a) / d];
    const [a0, a1] = t(p.x, dx, r.x0 - e, r.x1 + e), [b0, b1] = t(p.z, dz, r.z0 - e, r.z1 + e), near = Math.max(a0, b0), far = Math.min(a1, b1); if (near <= far && near > 0 && near < k) k = near;
  }
  return k;
}
export function Game() {
  return (
    <>
      <Canvas shadows={Q.shadows ? 'percentage' : false} dpr={Q.dprStart} camera={{ fov: 70, near: 0.1, far: 120 }} gl={{ antialias: !POSTFX, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
        onCreated={({ gl, camera, scene }) => Object.assign(window, { __THREE: THREE, __gl: gl, __cam: camera, __scene: scene })}>
        <Scene />
        {!LOW && <AutoRes />}
      </Canvas>
      <Overlay />
    </>
  );
}

/** Разрешение под видеокарту. На ретине dpr 2 — вчетверо больше пикселей, чем dpr 1, и с тенями, лампами и туманом кадр упирается в заливку,
 *  а не в число треугольников (в убежище на стенде — 27 кадров при 60 тыс. треугольников). Держим ~50 кадров, снижая плотность ступенями по ¼;
 *  есть запас — поднимаем обратно до потолка пресета (quality.ts). Работает всегда, не только с постобработкой: без неё Мак с ретиной
 *  рисовал в плотности 2 со сглаживанием MSAA — 5 млн пикселей на кадр, отсюда 7–19 кадров в убежище и пустоши (стенд 19.12.2026). */
function AutoRes() {
  const setDpr = useThree(s => s.setDpr), k = useRef({ dpr: Q.dprStart, t: 0, n: 0, cool: 0, low: 0, up: 0, hold: 0 });
  useEffect(() => { setDpr(k.current.dpr); }, [setDpr]);
  useFrame((_, dt) => {
    const s = k.current, pin = (window as any).__dprPin as number | null | undefined;   // пульт: dpr <n> — закрепить для замеров
    if (pin) { if (s.dpr !== pin) { s.dpr = pin; setDpr(pin); } return; }
    s.t += dt; s.n++; if (s.t < 1.5) return;
    const fps = s.n / s.t; s.t = 0; s.n = 0; if (combatUI.loading || document.hidden || (s.cool -= 1.5) > 0) return;   // загрузка, фон и только что сменили — не судим
    // смена плотности видна глазом (вся картинка на миг мылится), поэтому — только если просело или есть запас несколько замеров подряд;
    // подняли и тут же просели — минуту не пробуем снова: иначе качели
    s.low = fps < Q.fpsLow ? s.low + 1 : 0; s.up = fps > Q.fpsHigh ? s.up + 1 : 0; s.hold = Math.max(0, s.hold - 1);
    const d = s.low >= 2 ? Math.max(Q.dprMin, s.dpr - 0.25) : s.up >= 4 && !s.hold ? Math.min(Q.dprMax, s.dpr + 0.25) : s.dpr;
    if (d !== s.dpr) { if (d < s.dpr) s.hold = 40; s.cool = 3; s.low = s.up = 0; s.dpr = d; setDpr(d); }
  });
  return null;
}

function Scene() {
  useLamps();
  const { gl, scene } = useThree();
  useEffect(() => bindInput(gl.domElement), [gl]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04, 0.1, 100, { size: 512 }).texture;   // размер как у неба (hdr 2k / 4): иначе при каждом первом спуске под землю пересобираются все шейдеры — 10 с стоп-кадра
    scene.environment = env; scene.environmentIntensity = 0.35; scene.background = new THREE.Color('#0b0f13'); scene.fog = new THREE.Fog('#0b0f13', 18, 48);
    return () => { env.dispose(); pm.dispose(); };
  }, [gl, scene]);
  return (
    <>
      <SunFollow />
      <LevelLights /><Warmup />
      <Level />
      <SurfaceSky /><Mirrors />
      <LocalPlayer /><MarkProjector />
      <Remotes />
      <Enemies />
      <Effects />
      <Viewmodel />
      <Drops />
      <Cars />
      <Soundscape />
    </>
  );
}


/** Свет снизу (полусфера): днём — отражённое от песка солнце, тёплое и цвета света (под навесами, карнизами и на нижних гранях
 *  был почти чёрный провал — мир выглядел вырезанным из картона); ночью — тёмно-синее; под землёй — как было */
const BOUNCE = new THREE.Color(PAL.sandDark), BOUNCE_NIGHT = new THREE.Color(PAL.navy).multiplyScalar(0.3), BOUNCE_IN = new THREE.Color('#2a2418');
const SF = new THREE.Vector3(), SR = new THREE.Vector3(), SU = new THREE.Vector3(), SO = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** Направленный свет (тени) ходит за игроком: уровни разнесены по карте, одна тень на всё — слишком мутная */
function SunFollow() {
  const scene = useThree(s => s.scene), l = useRef<THREE.DirectionalLight>(null!), hemi = useRef<THREE.HemisphereLight>(null!);
  useFrame(() => {
    const x = net.me.x, z = net.me.z, out = outdoors(x), L = l.current; SUN.light = L;
    // на поверхности — солнце или луна по часам долины (Sky.tsx) и тень пошире; в убежище — «технический» верхний свет
    const y = out ? net.me.y : 0; WEAR_OUT.value = out ? 1 : 0; hemi.current.intensity = out ? SKY.hemi : 0.55 * (1 - 0.5 * REST.k); if (out) { hemi.current.color.lerpColors(SKY.zenith, SKY.horizon, 0.65); hemi.current.groundColor.copy(BOUNCE).multiply(SKY.light).lerp(BOUNCE_NIGHT, SKY.night); } else { hemi.current.color.set('#c9d8e6'); hemi.current.groundColor.copy(BOUNCE_IN); } if (out) { L.position.set(x + SKY.dir.x * 70, y + SKY.dir.y * 70, z + SKY.dir.z * 70); L.intensity = SKY.power; L.color.copy(SKY.light); } else { L.position.set(x + 6, 14, z + 4); L.intensity = 1.1 * (1 - 0.65 * REST.k); scene.environmentIntensity = 0.35 * (1 - 0.65 * REST.k); L.color.set('#ffffff'); }
    const sc = L.shadow.camera, half = out ? 46 : 22;
    if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.far = out ? 160 : 60; sc.updateProjectionMatrix(); }
    // Тень привязана к сетке своих текселей: камера тени ездит за игроком, и без привязки края теней «кипят» при каждом шаге.
    // Сдвигаем свет и цель поперёк луча на долю текселя — направление то же, картинка тени стоит на месте
    const tx = (2 * half) / Q.shadowSize; SF.set(L.position.x - x, L.position.y - y, L.position.z - z).normalize(); SR.crossVectors(UP, SF).normalize(); SU.crossVectors(SF, SR);
    const a = x * SR.x + y * SR.y + z * SR.z, b = x * SU.x + y * SU.y + z * SU.z, da = Math.round(a / tx) * tx - a, db = Math.round(b / tx) * tx - b;
    SO.copy(SR).multiplyScalar(da).addScaledVector(SU, db); L.position.add(SO);
    L.target.position.set(x, y, z).add(SO); L.target.updateMatrixWorld();
  });
  return <><hemisphereLight ref={hemi} args={['#c9d8e6', '#2a2418', 0.55]} /><directionalLight ref={l} intensity={1.1} castShadow shadow-mapSize={[Q.shadowSize, Q.shadowSize]} shadow-bias={-0.0003} shadow-normalBias={Q.shadowSize > 2048 ? 0.035 : 0.055} shadow-radius={Q.shadowSize > 2048 ? 3.0 : 2.2}
    shadow-camera-left={-22} shadow-camera-right={22} shadow-camera-top={22} shadow-camera-bottom={-22} /></>;
}

// ——— персонажи ———
/** Движение для анимации: передаётся через ref, чтобы не перерисовывать React каждый кадр */
export interface Motion { /** руки заняты делом и доля сделанного */ work?: { kind: Work; k: number; at?: [number, number, number] }; /** жест (Клод, эмоции) */ pose?: string; /** когда начат жест игрока */ poseAt?: number; /** высота на лестнице */ climbY?: number; /** место в машине: куда сдвинуть таз и насколько (0–1 — ещё садится) */ hip?: THREE.Vector3; hipK?: number; /** камера вплотную к спине: тело не рисуем */ near?: boolean; anim: Anim; speed: number; facing: number; fp: boolean; state: number; aim: boolean; act?: string; actUntil?: number; actAt?: number; kickAt?: number; /** выстрел: когда и сила отдачи */ shotAt?: number; shotK?: number; strike?: Strike; strikeAt?: number; landAt?: number; landK?: number; moveYaw?: number; pitch?: number; ride?: string; /** в машине: за рулём, сидит, стоит в кузове */ sit?: 'drive' | 'sit' | 'stand'; carried?: boolean; armed?: boolean; /** куда смотрит (точка мира) */ gaze?: THREE.Vector3 | null; /** сила зелёного свечения радиации 0–1 (при 600+ рад) */ radGlow?: number }

export function pickClip(m: Motion): [string, number, boolean?] {
  if (m.state !== PS.Ok) return ['death', 1, true];                       // лежит (нокдаун) — поза падения
  if (m.sit === 'drive' || m.sit === 'sit') return [m.sit, 1];
  if (m.pose && EMOTE_CLIP[m.pose]) return EMOTE_CLIP[m.pose];
  if (m.work) return WORK_CLIP[m.work.kind as Work];
  if (m.ride) return m.ride === 'climb' ? ['idle', 1] : m.ride === 'crawl' ? ['crouchWalk', 1.2] : m.ride === 'drop' ? ['idle', 1] : m.ride === 'walk' ? ['walk', 1.25] : ['idle', 1];   // переход между уровнями
  if (m.act && performance.now() < (m.actUntil ?? 0)) return [m.act, 1.4, true];   // пинок, бросок гранаты
  if (m.anim === 'jump') return [m.armed === false ? 'idle' : 'pistolIdle', 1];   // позу прыжка добавляет ch.air
  if (m.anim === 'crouch') return m.speed > 0.3 ? ['crouchWalk', m.speed / 1.5] : ['crouch', 1];
  if (m.speed > 4.6) return ['sprint', m.speed / 6.2];
  if (m.speed > 3.3) return ['jog', m.speed / 4];
  if (m.speed > 0.3) return ['walk', m.speed / 1.8];
  return [m.armed === false ? 'idle' : m.aim ? 'aim' : 'pistolIdle', 1];
}

/** В куртке и противогазе Сыча (L09): пока маска надета и дело не кончено */
const inCover = (id: string) => { const c = net.mednogorsk?.l09; return !!c && c.hasDisguise && c.wearingMask && c.insider === id && !c.force && !c.completed && !net.legends.flags.l09_done; };
function Avatar({ entry, motion, self, weapon = '', extra = UNARMED }: { extra?: Partial<CharOpts>; entry: RosterEntry; motion: React.MutableRefObject<Motion>; self?: boolean; weapon?: string }) {
  const [cover, setCover] = useState(false); useFrame(() => { const c = inCover(entry.id); if (c !== cover) setCover(c); });
  const worn = useMemo<Partial<CharOpts>>(() => cover ? { ...extra, mask: true, outfit: 'work' } : extra, [extra, cover]), look = useMemo(() => cover ? { ...entry.look, suit: PAL.woodDark, trim: PAL.rust, num: '' } : entry.look, [entry.look, cover]), ch = useCharacter(look, 'pistolIdle', worn);
  const busy = useMemo(() => ch ? makeHands(ch) : null, [ch]), clock = useRef(0);
  const kicked = useRef(0), shot = useRef(0), acted = useRef(0), struck = useRef(0), landed = useRef(0), flying = useRef(false);
  useEffect(() => { if (ch && self) (window as any).__me = ch; }, [ch, self]);
  // лицо: боль от удара, напряжение в прицеле, радость от метко убитого врага; губы — за голосом (у Лизы)
  useEffect(() => net.onFx(f => { if (!ch) return; if (f.k === 'hurt' && f.id === entry.id) ch.face.flash('pain', 0.7); if (f.k === 'hit' && f.by === entry.id && f.kill) setTimeout(() => ch.face.flash(f.crit ? 'joy' : 'effort', 0.9), 250); if (f.k === 'down' && f.id === entry.id) ch.face.flash('pain', 2.5); }), [ch, entry.id]);
  useEffect(() => { void ch?.setWeapon(weapon); }, [ch, weapon]);   // ствол в руке меняется без пересборки персонажа
  useFrame((_, dt) => {
    if (!ch) return;
    const m = motion.current;
    const em = net.emotes.get(entry.id);   // жест: руки пусты, стоит лицом, куда смотрел в начале; «пять» — друг к другу
    if (em && m.state === PS.Ok && !m.ride && !m.sit && !m.work) { m.pose = em.e; m.poseAt = em.at; m.facing = em.yaw + Math.PI; m.aim = false; m.gaze = undefined; m.speed = 0; } else if (m.poseAt) { m.pose = undefined; m.poseAt = undefined; }
    if (m.kickAt && m.kickAt !== kicked.current) { kicked.current = m.kickAt; ch.kick(); }
    if (m.shotAt && m.shotAt !== shot.current) { shot.current = m.shotAt; ch.recoil(m.shotK ?? 1); }
    if (m.strikeAt && m.strikeAt !== struck.current) { struck.current = m.strikeAt; ch.strike(m.strike!, m.strike === 'baton' ? MELEE.baton.hitAt : MELEE.fists.hitAt); }
    if (m.landAt && m.landAt !== landed.current) { landed.current = m.landAt; ch.land(m.landK); }
    // с поднятым стволом корпус держит цель, а ноги идут по ходу движения; пятится — шаг наоборот
    const ok = m.state === PS.Ok && !m.carried, move = ok && m.speed > 0.4, armedAim = ok && m.aim && m.armed !== false;
    let legs = 0, back = false;
    if (move && m.aim && m.anim !== 'jump' && m.moveYaw !== undefined) { legs = Math.atan2(Math.sin(m.moveYaw - m.facing), Math.cos(m.moveYaw - m.facing)); if (Math.abs(legs) > 1.75) { back = true; legs -= Math.sign(legs) * Math.PI; } }
    ch.gait(move || m.anim === 'jump', legs, armedAim ? m.pitch ?? 0 : 0); ch.stance(armedAim && (move || m.anim === 'jump' || m.anim === 'crouch' || m.sit === 'sit') ? 'aim' : ok && m.anim === 'crouch' && m.armed !== false && !m.work && !m.pose ? 'pistolIdle' : '');
    ch.face.mood = !ok ? 'worried' : m.aim ? 'stern' : entry.look.mood ?? 'calm'; moveLips(ch.face, entry.name); ch.look(ok && !m.ride ? m.gaze ?? null : null);
    const up = m.state === PS.Ok && !m.carried && !m.sit && (m.ride === 'drop' || (!m.ride && m.anim === 'jump')); if (!up && flying.current && !self) ch.land(0.4); flying.current = up; ch.air(up);
    const [clip, ts, once] = pickClip(m);
    const again = once && m.actAt && m.actAt !== acted.current; if (again) acted.current = m.actAt!;   // серия одинаковых ударов — клип с начала
    if (again) ch.play(clip, { fade: 0.08, once: true, restart: true, speed: 1.7 }); else if (ch.anim !== clip) ch.play(clip, { fade: 0.18, once }); else if (!once && clip !== 'jump') ch.speed(m.work || m.pose ? ts : THREE.MathUtils.clamp(ts, 0.6, 1.5) * (back ? -1 : 1));
    ch.update(dt);
    ch.setRad(m.radGlow ?? 0); const suit = net.suitOf(entry.id); ch.setPower(suit?.kind ?? ''); if (suit) ch.powerLight(suit.cell > 0);
    ch.root.rotation.y = lerpAngle(ch.root.rotation.y, m.facing, 1 - Math.exp(-dt * (m.fp || m.aim ? 30 : 12)));
    ch.firstPerson(m.fp || !!m.near); const pip = ch.root.getObjectByName('bracelet'); if (pip) pip.visible = self ? net.hasPip : net.roster.get(entry.id)?.pip !== false;
    // на плече: поза падения уводит таз на метр в сторону — возвращаем его к точке над плечом несущего
    ch.root.position.set(0, 0, 0);
    if (m.sit && m.hip) {   // сидящий: клип уводит таз назад на полметра — возвращаем на подушку
      const pelvis = ch.root.getObjectByName('pelvis'), seat = ch.root.parent;
      if (pelvis && seat) { seat.updateMatrixWorld(true); seat.worldToLocal(pelvis.getWorldPosition(pw)); ch.root.position.copy(m.hip).sub(pw).multiplyScalar(m.hipK ?? 1); }
    }
    // руки заняты: ствол убран, кисти — на деле (канистра, вентиль, скобы), жесты Клода
    const full = !!(m.work || m.pose || m.ride === 'climb'), gun = ch.root.userData.gun as THREE.Object3D | undefined; clock.current += dt; if (gun) gun.visible = !full && !m.fp;
    if (busy) { if (m.pose) ch.root.position.y += busy.emote(m.pose, clock.current, dt, m.poseAt ? (performance.now() - m.poseAt) / 1000 : undefined); else if (m.work) busy.work(m.work.kind, m.work.k, clock.current, m.work.at); else if (m.ride === 'climb') { ch.root.updateMatrixWorld(true); busy.climb(m.climbY ?? 0); } else busy.clear(); }
    if (m.carried) {
      const pelvis = ch.root.getObjectByName('pelvis');
      if (pelvis) { ch.root.parent?.updateMatrixWorld(true); pelvis.getWorldPosition(pw); ch.root.parent!.getWorldPosition(gw); ch.root.position.set(gw.x - pw.x, 0.25 - (pw.y - gw.y), gw.z - pw.z); }
    }
  });
  return (
    <>
      {ch && <primitive object={ch.root} />}
      {!self && <Html position={[0, 2.1 * entry.look.height, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="nametag" style={{ borderColor: entry.color }}>{entry.name}</div></Html>}
    </>
  );
}
const UNARMED = { weapon: false };
const pw = new THREE.Vector3(), gw = new THREE.Vector3();

/** Куда повёрнут сидящий: водитель и пассажир — по ходу, стрелок — за прицелом (сидя — не дальше плеч) */
function seatFacing(carYaw: number, m: Motion, lookYaw: number, face = 0) {
  if (m.sit === 'stand') return lookYaw + Math.PI;
  if (m.sit === 'drive' || !m.aim) return carYaw + face + Math.PI;
  const d = Math.atan2(Math.sin(lookYaw - carYaw), Math.cos(lookYaw - carYaw)); return carYaw + Math.PI + THREE.MathUtils.clamp(d, -1.5, 1.5);
}
/** Поза кадра посадки: идёт, лезет через борт или уже садится */
function stepPose(m: Motion, s: Step) { if (s.clip) { m.sit = undefined; m.ride = s.clip; m.aim = false; } if (s.facing !== undefined) m.facing = s.facing; }
const carAt = new THREE.Vector3(), seatAt = new THREE.Vector3();
const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), dir = new THREE.Vector3(), headPos = new THREE.Vector3(), fwd = new THREE.Vector3(), muzzle = new THREE.Vector3(), camRight = new THREE.Vector3(), camUp = new THREE.Vector3(), hitNormal = new THREE.Vector3(), nMat3 = new THREE.Matrix3();

function useRoster() {
  const [v, setV] = useState(0);
  useFrame(() => { if (net.rosterVersion !== v) setV(net.rosterVersion); });
  return net.roster;
}

function LocalPlayer() {
  const [weapon, setWeapon] = useState(net.vitals.weapon), [stick, setStick] = useState(false);
  const g = useRef<THREE.Group>(null!);
  const usedClicks = useRef(0), queued = useRef(-9), recoil = useRef(0), wasReloading = useRef(false);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: look.yaw + Math.PI, fp: localStorage.getItem('db.view') === 'fp', state: PS.Ok, aim: false });
  /** Камера машины: сглаженная высота (null — не в машине), сколько секунд едем назад, добавка к углу обзора */
  const carCam = useRef({ y: null as number | null, back: 0, fov: 0, turned: false });
  const lastLook = useRef(0), lookIdle = useRef(9), gazeAt = useRef(new THREE.Vector3()), camDist = useRef(3.6), camTurn = useRef(0), camSide = useRef(0.62), camBack = useRef(3.1), camFull = useRef(3.1), zoom = useRef(0), nextShot = useRef(0), lastShot = useRef(-9), bloom = useRef(0);
  const { camera, scene, gl } = useThree();
  const roster = useRoster();
  const me = roster.get(net.room?.sessionId);
  /** Сменить ствол: сервер подтвердит снимком; предыдущий — для клавиши 1 */
  const prevWeapon = useRef('');
  const switchTo = (id: string) => { const cur = net.vitals.weapon; if (!id || id === cur || net.vitals.pulse) return; prevWeapon.current = cur; net.weapon(id); sfx('holster'); combatUI.flash = { text: WEAPONS[id].name, at: performance.now() }; };
  useEffect(() => { net.onFirstSnap = (s) => { look.yaw = s.yaw; motion.current.facing = s.yaw + Math.PI; }; }, []);
  const act = (name: string, ms: number) => { motion.current.act = name; motion.current.actAt = performance.now(); motion.current.actUntil = performance.now() + ms; };
  /** Развернуться к тому, кого достанет удар: иначе в беге боком персонаж бьёт мимо, хотя урон проходит */
  const faceFoe = (reach: number) => {
    const t = meleeTarget(net.me.x, net.me.z, look.yaw, reach + 0.5, 0, [...net.enemies.values()].filter(e => e.view.state !== 3).map(e => e.view));
    strikeYaw.current = t ? Math.atan2(t.x - net.me.x, t.z - net.me.z) : look.yaw + Math.PI; strikeUntil.current = performance.now() + 420;
  };
  /** Повернуться к вещи и протянуть руку: то, что срабатывает сразу, тоже делают руками */
  const touch = (x: number, z: number) => { if (Math.hypot(x - net.me.x, z - net.me.z) > 0.15) { strikeYaw.current = Math.atan2(x - net.me.x, z - net.me.z); strikeUntil.current = performance.now() + 800; } act('interact', 700); };
  const strikeYaw = useRef(0), strikeUntil = useRef(0), fall = useRef(0), air = useRef(false);
  const lastKick = useRef(-9999), eyeY = useRef(0), lastMelee = useRef(-9), side = useRef(0);
  // точка под прицелом — для слов Клоду: «иди туда», «что это за вышка»
  useEffect(() => { net.shot = () => { try {   // кадр рисуем заново: браузер не хранит прошлый
    paintFrame(gl, scene, camera); const c = document.createElement('canvas'), k = gl.domElement.width / gl.domElement.height; c.width = 768; c.height = Math.round(768 / k); const g = c.getContext('2d')!; g.drawImage(gl.domElement, 0, 0, c.width, c.height); const mx = c.width / 2, my = c.height / 2;
    g.strokeStyle = '#ff2a2a'; g.lineWidth = 2; g.beginPath(); g.moveTo(mx - 12, my); g.lineTo(mx - 4, my); g.moveTo(mx + 4, my); g.lineTo(mx + 12, my); g.moveTo(mx, my - 12); g.lineTo(mx, my - 4); g.moveTo(mx, my + 4); g.lineTo(mx, my + 12); g.stroke();
    const p = camera.position, q = camera.quaternion; return { shot: c.toDataURL('image/jpeg', 0.6).split(',')[1], cam: [p.x, p.y, p.z, q.x, q.y, q.z, q.w, (camera as THREE.PerspectiveCamera).fov, k].map(v => Math.round(v * 1e4) / 1e4) }; } catch { return undefined; } }; return () => { net.shot = null; }; }, [camera, scene, gl]);
  useEffect(() => { net.aimPoint = () => { const o = camera.position, d = camera.getWorldDirection(new THREE.Vector3()); let t = levelAt(net.me.x) === 4 ? rayTerrain(o, d, 400) : 400; for (const b of WORLD.boxes) { if (b.kind === 'bound') continue; const k = rayBox(o, d, b); if (k > 1.5 && k < t) t = k; } t = Math.min(400, t); return [Math.round((o.x + d.x * t) * 10) / 10, Math.round((o.z + d.z * t) * 10) / 10]; }; net.seen = () => seenProps(camera as THREE.PerspectiveCamera); return () => { net.aimPoint = null; net.seen = null; }; }, [camera]);
  const nadeHold = useRef(-1), lastE = useRef(0), using = useRef(''), jobT = useRef(0), autoAt = useRef(new Set<string>()), fpBack = useRef(false);
  useEffect(() => onKey(c => {
    if ((c === 'KeyT' || c === 'Mark') && !build.on && !useUI.getState().pip && !net.panel && !net.dlg.node) { pressMark(); return; }   // метка напарнику: пешком, за рулём, раненым
    const seat = useUI.getState().pip || net.panel ? null : net.seatOf(net.id);
    if (seat) {   // в машине: выйти, пересесть, гудок, ремонт; водителю — только руль
      if (c === 'KeyE') { net.car('door'); return; }
      if (c === 'KeyF') { net.car('swap'); return; }
      if (c === 'KeyH' && seat[1] === 0) { net.car('horn'); return; }
      if (seat[1] === 0 && c !== 'KeyV') { if (c === 'KeyR') {   // коротко — ремонт, держать секунду — вернуть застрявшую машину на дорогу
        const t0 = performance.now(), iv = setInterval(() => { const down = held('KeyR'), long = performance.now() - t0 > 1000; if (down && !long) return; clearInterval(iv); net.car(long ? 'unstick' : 'fix'); }, 50);
      } return; }
      if (c === 'KeyX') return;
    }
    if (!seat && !useUI.getState().pip && !net.panel && !net.dlg.node && buildKey(c)) return;   // режим стройки: свои клавиши
    if (useUI.getState().pip || net.panel) return;          // открыт браслет или окно хаба — игровые клавиши не действуют
    const ok = net.vitals.state === PS.Ok;
    const dig = /^Digit([1-8])$/.exec(c), slot = dig ? getSlots()[+dig[1]] : '';
    if (slot && ok && !net.dlg.node) {   // быстрый слот: ствол — в руки, дубинка — убрать ствол, химия — применить
      if (!net.inv.items[slot]) combatUI.flash = { text: `Нет: ${ITEMS[slot]?.name ?? slot}`, at: performance.now() };
      else if (WEAPONS[slot]) switchTo(slot); else if (slot === 'baton') { if (net.vitals.armed) net.holster(); } else net.useItem(slot);
    }
    if (c === 'KeyE') {   // двойное E — взять раненого на плечо / положить; рядом с предметом миссии — взаимодействие
      const t = performance.now(); if (t - lastE.current < 320) { net.carry(); lastE.current = 0; } else lastE.current = t;
      const mf = net.myFire();
      if (mf) { net.campCmd({ do: 'stand' }); return; }
      if (net.sits[net.id]) { standUp(); return; }
      const it = nearInteract(), car = nearCar(), downedNear = [...net.remotes.values(), ...(net.lisa ? [net.lisa] : [])].some(r => r.view.state === PS.Down && Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) < 1.8);
      if (it && !downedNear && !using.current) { net.use(it.id, true); using.current = it.id; if (!it.hold && !it.lever && !it.npc && !it.to && it.id !== 'm00_lever') touch(...(spotOf(it).face ?? [it.x, it.z])); }
      else if (!it && !downedNear && nearSuit()) net.powerSuit('enter', nearSuit()!.id);
      else if (!it && !downedNear && car) net.car('door');
      else if (!it && !downedNear && nearFire()) { net.campCmd({ do: 'sit', id: nearFire()!.id }); if (document.pointerLockElement) document.exitPointerLock(); }
      else if (!it && !downedNear && nearPiece()) { net.build({ do: 'use', id: nearPiece()!.id }); sfx('pickup'); }
      else if (!it && !downedNear) { const l = nearLoot(); if (l) { if (l.x !== undefined) touch(l.x, l.z!); if (l.own) net.loot(l.id); else net.look(l.id); } else { const c = nearCollectible() || nearBaseBoard() ? null : nearChair(); if (c) { sitDown(c); sfx('ui'); } } }
    }
    if (c === 'KeyJ' && net.suitOf(net.id!)) net.powerSuit('exit');
    if (c === 'KeyZ' && ok && !net.dlg.node) { const id = lootTarget(); if (id) { net.loot(id); sfx('pickup'); } }   // взять всё, не открывая
    if (c === 'KeyH' && ok) {
      const mf = net.myFire();
      if (mf) net.campCmd({ do: 'harmonica', id: mf.id }); else pressEmote();
    }
    if (c === 'KeyF' && ok) { { if (performance.now() - lastKick.current < 900) return; lastKick.current = performance.now(); } net.kick(look.yaw); vm.leg = 1; motion.current.kickAt = performance.now(); sfx('whooshBig'); faceFoe(KICK.reach); }
    if (c === 'KeyG' && ok && net.vitals.nades > 0 && nadeHold.current < 0) nadeHold.current = performance.now();
    if (c === 'KeyQ' && ok && !net.vitals.pulse && (net.vitals.ammo <= 0 || net.vitals.reloading)) {
      combatUI.flash = { text: 'Прицел-Пульс: нужен заряженный магазин', at: performance.now() }; if (!net.vitals.reloading) net.reload();
    } else if (c === 'KeyQ' && ok && !net.vitals.pulse) {
      const t = pickPulseTarget(camera as THREE.PerspectiveCamera);
      if (t) { net.pulse(t.id); combatUI.pulseTarget = t.id; combatUI.pulseUntil = performance.now() + 1500; combatUI.chance = 0; }
      else combatUI.flash = { text: 'Прицел-Пульс: нет цели в прицеле', at: performance.now() };
    }
    if ((c === 'WheelUp' || c === 'WheelDown') && ok) {   // колесо — следующий / предыдущий ствол из имеющихся
      const list = owned(); if (list.length > 1) { const i = list.indexOf(net.vitals.weapon); switchTo(list[(i + (c === 'WheelDown' ? 1 : -1) + list.length) % list.length]); }
    }
    if (c === 'Digit1' && ok && !slot && !net.dlg.node) { const p = prevWeapon.current; if (p && net.inv.items[p]) switchTo(p); else { const o = owned().find(w => w !== net.vitals.weapon); if (o) switchTo(o); } }
    if (c === 'KeyX' && ok) { net.holster(); sfx('holster'); }
    if (c === 'KeyV') { motion.current.fp = !motion.current.fp; localStorage.setItem('db.view', motion.current.fp ? 'fp' : 'tp'); }
    if (c === 'KeyR' && net.vitals.state === PS.Ok && !net.vitals.reloading && net.vitals.ammo < gunNow().mag) net.reload();
  }), []);
  useFrame(({ clock }, dt) => {
    net.interpolate();
    const pistol = gunNow();
    const ride = net.vitals.state === PS.Ok ? net.ride(net.room?.sessionId) : null, ok = net.vitals.state === PS.Ok && !ride;
    if (using.current && (!held('KeyE') || !ok)) { net.use(using.current, false); using.current = ''; }
    const inCar = net.seatOf(net.room?.sessionId), drv = inCar?.[1] === 0;
    net.aim = ok && !drv && !build.on && mouse.aim; net.reviveHeld = ok && !inCar && held('KeyE') && !using.current;
    const smp = readSample(); if (drv) smp.jump = held('Space');
    // дело на удержании: сам подходит к рабочему месту и поворачивается; WASD — бросить
    const mine = net.id, lockId = net.pick.open && net.pick.picker === mine ? net.pick.id : net.hack.open && net.hack.hacker === mine ? net.hack.id : '', found = lockId || using.current ? INTERACT.find(i => i.id === (lockId || using.current)) : undefined;   // окно замка или терминала открыто — герой стоит у них и работает
    // верх лестницы: дошёл ногами — дальше само, без клавиши
    for (const it of AUTO) { const [ax, az, ar] = it.auto!, near = Math.hypot(net.me.x - ax, net.me.z - az) < ar; if (!near) autoAt.current.delete(it.id); else if (!autoAt.current.has(it.id) && net.vitals.state === PS.Ok && !net.rides.size && !net.quest.flags.m00 && it.stages.includes(net.quest.stage)) { autoAt.current.add(it.id); net.use(it.id, true); } }
    const job = found && (lockId || found.hold || found.lever || found.id === 'm00_lever') ? found : undefined, spot = job && spotOf(job); jobT.current = job ? jobT.current + dt : 0;
    if (job && !lockId && jobT.current > 0.25 && (smp.mx || smp.mz)) { net.use(using.current, false); using.current = ''; }
    else if (spot?.stand) { const dx = spot.stand[0] - net.me.x, dz = spot.stand[1] - net.me.z, d = Math.hypot(dx, dz), c = Math.cos(smp.yaw), sn = Math.sin(smp.yaw), v = d > 0.07 ? Math.min(0.75, d * 1.6) / d : 0; smp.mx = (dx * c - dz * sn) * v; smp.mz = (dx * sn + dz * c) * v; smp.sprint = smp.jump = false; }
    const working = job && (lockId ? !spot?.stand || Math.hypot(spot.stand[0] - net.me.x, spot.stand[1] - net.me.z) < 0.4 : net.vitals.use > 0) ? job : undefined;
    const alpha = net.update(dt, smp); updateCarPoses(dt); const car = riding(net.room?.sessionId, carAt, net.aim || clock.elapsedTime - lastShot.current < 0.8);
    const a = net.prev, b = net.me, o = net.offset, m = motion.current, now = clock.elapsedTime;
    let x = car ? carAt.x : ride ? ride.x : a.x + (b.x - a.x) * alpha + o.x, y = car ? carAt.y : ride ? ride.y : a.y + (b.y - a.y) * alpha + o.y, z = car ? carAt.z : ride ? ride.z : a.z + (b.z - a.z) * alpha + o.z;
    const trip = boarding(net.id!, car, seatAt.set(x, y, z)); if (trip) { x = seatAt.x; y = seatAt.y; z = seatAt.z; }
    g.current.position.set(x, y, z); if (car) g.current.quaternion.identity().slerp(car.pose.tilt, trip ? trip.k : 1); else lieOn(g.current, x, z, net.vitals.state === PS.Down && !net.vitals.carried);
    const myFire = net.myFire(), seat = car ? undefined : net.sits[net.id]; if (seat) { x = seat[0]; y = seat[1]; z = seat[2]; g.current.position.set(x, y, z); }
    m.hip = car ? (m.hip ?? new THREE.Vector3()).copy(car.hip) : undefined; m.hipK = trip ? trip.k : 1; if (seat) m.hip = (m.hip ?? new THREE.Vector3()).set(0, seat[3] + SIT_UP, 0); m.sit = car?.sit ?? (myFire || seat ? 'sit' : undefined); m.anim = car || myFire || seat ? 'idle' : net.anim; m.speed = car || myFire || seat ? 0 : Math.hypot(b.vx, b.vz); m.state = net.vitals.state; m.armed = myFire || seat ? false : net.vitals.armed;
    m.radGlow = net.vitals.rads >= RAD_GLOW_TIER ? Math.min(1, 0.5 + (net.vitals.rads - RAD_GLOW_TIER) / 400) : 0;
    if (weapon !== net.vitals.weapon) setWeapon(net.vitals.weapon);
    const hasStick = (net.inv.items.baton ?? 0) > 0; if (hasStick !== stick) setStick(hasStick);
    if (net.vitals.reloading !== wasReloading.current) { wasReloading.current = net.vitals.reloading; if (net.vitals.reloading) click(pistol.perRound ? 'shell' : 'mag'); else click(pistol.perRound ? 'bolt' : 'mag'); }
    m.aim = net.aim || now - lastShot.current < 0.8;
    // от 3-го лица тело разворачивается по ходу движения (как в экшенах); при прицеле, стрельбе и от 1-го лица — по взгляду
    m.carried = net.vitals.carried;
    if (m.carried) m.facing = b.yaw + Math.PI / 2;            // лежит поперёк плеч несущего
    else if (myFire) m.facing = Math.atan2(myFire.x - x, myFire.z - z);
    else if (seat) m.facing = seat[4];
    else if (performance.now() < strikeUntil.current) m.facing = strikeYaw.current;
    else if (m.fp || m.aim) m.facing = look.yaw + Math.PI; else if (m.speed > 0.5) m.facing = Math.atan2(b.vx, b.vz);
    if (car) {   // сидим по ходу машины; в кузове — лицом, куда смотрим; взгляд поворачивается вместе с машиной
      m.facing = seatFacing(car.pose.yaw, m, look.yaw, car.face); lookIdle.current = Math.abs(look.yaw - lastLook.current) < 0.002 ? lookIdle.current + dt : 0;
      if (!drv || m.fp) look.yaw += car.pose.dYaw;
      const cc = carCam.current, v = car.pose.speed; cc.back = v < -2 ? cc.back + dt : v > 1 ? 0 : v > -1.2 ? Math.max(0, Math.min(cc.back, 1.2) - dt) : cc.back;   // встали — через полсекунды снова вперёд
      const rear = cc.back > 0.7;   // едем назад — смотрим назад
      if (drv && !m.fp && lookIdle.current > 0.6 && (v > 2 || rear && v < -2 || cc.turned && !rear)) {   // сама обернулась назад — сама и вернётся, даже если машина стоит
        cc.turned = rear || cc.turned && Math.abs(lerpAngle(0, look.yaw - car.pose.yaw, 1)) > 0.06;
        look.yaw = lerpAngle(look.yaw, car.pose.yaw + (rear ? Math.PI : 0), 1 - Math.exp(-dt * 5.5)); look.pitch = THREE.MathUtils.lerp(look.pitch, -0.17, 1 - Math.exp(-dt * 1.5)); }
      lastLook.current = look.yaw;
    }
    m.ride = ride?.pose; if (trip) stepPose(m, trip);
    if (ride) {   // сцена перехода: модель и взгляд — по пути; в темноте посередине камера сразу встаёт как надо на новом месте
      if (ride.facing !== undefined) { m.facing = ride.facing; const yaw = ride.facing + Math.PI; if (!RIDES[ride.id].open) look.yaw = ride.second && ride.left > -0.2 ? yaw : lerpAngle(look.yaw, yaw, 1 - Math.exp(-dt * 5)); else if (ride.t < 0.8) look.yaw = lerpAngle(look.yaw, yaw, 1 - Math.exp(-dt * 5)); }
      if (!RIDES[ride.id].open) look.pitch = THREE.MathUtils.lerp(look.pitch, ride.pose === 'climb' && !ride.second ? 0.35 : -0.08, 1 - Math.exp(-dt * 4)); m.aim = false; m.speed = 0;
    }
    m.work = working ? { kind: working.pick && !lockId ? 'pry' : workOf(working), k: lockId ? 0.5 : net.vitals.use, at: spot?.hand } : undefined; if (working) jobsNow.set(working.id, { k: net.vitals.use, at: performance.now() }); m.climbY = y - floorAt(x, z);
    if (!m.work && ok && net.panel?.kind === 'loot' && net.lootBox) { const up = /шкаф|полк|стелл|холодил|аптеч|витрин|автомат/i.test(net.lootBox.name ?? ''); m.work = { kind: up ? 'take' : 'dig', k: (now % 1.7) / 1.7 }; m.aim = false; }   // окно обыска открыто — роется, а не стоит столбом
    if (working) { const f = spot?.face ?? [working.x, working.z]; if (Math.hypot(f[0] - x, f[1] - z) > 0.15) m.facing = Math.atan2(f[0] - x, f[1] - z); m.aim = false; }
    if (working?.id === 'union_photobooth' && spot?.stand && Math.hypot(spot.stand[0] - x, spot.stand[1] - z) < 0.35) { x = spot.stand[0]; z = spot.stand[1]; g.current.position.set(x, y, z); m.sit = 'sit'; m.hip = (m.hip ?? new THREE.Vector3()).set(0, 0.58 + SIT_UP, 0); m.work = undefined; m.speed = 0; m.armed = false; }
    // разговор: герой лицом к собеседнику, камера сбоку (talkCam.ts)
    const face = ok && !car && !ride && !seat && !working && m.speed < 0.6 && !net.vitals.pulse ? talkFace(x, z) : null;
    if (face) { m.facing = Math.atan2(face.x - x, face.z - z); m.aim = false; }
    // за делом и на лестнице — вид со стороны, потом как было
    const show = !!working || net.emotes.has(net.id) || !!face || talkHeld() || ride?.pose === 'climb' && !!RIDES[ride.id].open; if (show && m.fp) { m.fp = false; fpBack.current = true; } else if (!show && fpBack.current) { fpBack.current = false; m.fp = true; }
    if (working && spot?.hand) m.gaze = gazeAt.current.set(...spot.hand); else if (face) m.gaze = gazeAt.current.copy(face); else m.gaze = gazeAt.current.set(x - Math.sin(look.yaw) * 8, y + 1.6 + Math.tan(look.pitch) * 8, z - Math.cos(look.yaw) * 8);
    combatUI.fade = ride && !RIDES[ride.id].open && !RIDES[ride.id].cab ? THREE.MathUtils.clamp(ride.second ? 1 - (-ride.left - 0.18) / 0.45 : 1 - (ride.left - 0.08) / 0.4, 0, 1) : 0; combatUI.ride = ride && !RIDES[ride.id].open && !RIDES[ride.id].cab ? RIDES[ride.id].label : '';
    m.moveYaw = Math.atan2(b.vx, b.vz); m.pitch = look.pitch;
    // прыжок: ящик в 10 см не считается полётом; при касании пола — присед по силе падения
    if (ride || car) { air.current = false; fall.current = 0; }
    else if (!b.ground) { fall.current = Math.min(fall.current, b.vy); if (b.vy > 1 || fall.current < -2) air.current = true; if (air.current) m.anim = 'jump'; }
    else { if (air.current) { m.landAt = performance.now(); m.landK = THREE.MathUtils.clamp(-fall.current / 14, 0.2, 0.75) * (m.speed > 1 ? 0.6 : 1); } air.current = false; fall.current = 0; }
    zoom.current = THREE.MathUtils.lerp(zoom.current, net.aim ? 1 : 0, 1 - Math.exp(-dt * 12));
    const cam = camera as THREE.PerspectiveCamera;
    carCam.current.fov = THREE.MathUtils.damp(carCam.current.fov, drv ? Math.min(12, Math.max(0, Math.abs(car?.pose.speed ?? 0) - 8) * 0.6) : 0, 4, dt);
    if (!car) { carCam.current.y = null; carCam.current.back = 0; } else { const c = carCam.current, y1 = car.pose.y; c.y = c.y === null || Math.abs(c.y - y1) > 2 ? y1 : THREE.MathUtils.damp(c.y, y1, 12, dt); }   // земля идёт изломами по метру — камера их не повторяет
    const fov = carCam.current.fov + prefs.fov - (prefs.fov - (net.vitals.armed ? pistol.zoom : 52)) * zoom.current;   // угол обзора — в настройках
    // оптика: в прицеле видно, как дышит стрелок; пригнулся — ствол спокойнее
    combatUI.scope = !!pistol.scope && net.vitals.armed && zoom.current > 0.85 && ok; if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }
    camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
    const cab = ride && cabState(ride.id, ride.t); if (cab?.move != null) { const e = Math.sin(cab.move * Math.PI) ** 0.6; camera.rotation.x += (Math.sin(now * 31) * 0.0022 + Math.sin(now * 13.7) * 0.0016) * e; camera.rotation.z += Math.sin(now * 17.3) * 0.0012 * e; }   // кабина лифта едет: мелкая дрожь
    if (combatUI.scope) { const k = m.anim === 'crouch' ? 0.4 : 1; camera.rotation.x += Math.sin(now * 1.1) * 0.004 * k; camera.rotation.y += Math.sin(now * 0.7 + 1) * 0.003 * k; }
    if (radEffects(net.vitals.rads).sway && ok) { camera.rotation.x += Math.sin(now * 1.6) * 0.0045; camera.rotation.y += Math.cos(now * 1.1) * 0.0035; }
    const height = me?.look.height ?? 1;
    vm.on = !drv && !seat && (m.fp || !!m.near) && m.state === PS.Ok && !combatUI.scope; vm.baton = stick; vm.weapon = net.vitals.weapon; vm.aim = zoom.current; vm.speed = m.speed; vm.reload = net.vitals.reloading; vm.look = me?.look ?? null;
    if (net.panel?.kind === 'mirror') {   // перед зеркалом камера смотрит на своё лицо (колесо — не нужно: вкладка решает, лицо или весь рост)
      m.near = false; m.gaze = camera.position; m.aim = false; const full = mirrorUI.full, f = m.facing, d = full ? 2.9 : 1.0, h = (full ? 0.95 : 1.58) * height;
      tmp.set(x + Math.sin(f + 0.22) * d, y + h + 0.05, z + Math.cos(f + 0.22) * d); camera.position.lerp(tmp, 1 - Math.exp(-dt * 8)); camera.lookAt(x, y + h, z);
      if (!cam.view?.enabled) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * 0.2, 0, innerWidth, innerHeight);   // персонаж — справа от панели
      vm.on = false; if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix(); } return;
    }
    const shotAt = net.panel?.kind === 'zavtra' ? tableShot(net.panel.id) : null;
    if (shotAt) {   // плашка ставки справа, игра — в левых двух третях кадра; героя перед камерой не видно
      m.near = true; vm.on = false; tmp.set(...shotAt.eye); camera.position.lerp(tmp, 1 - Math.exp(-dt * 8)); camera.lookAt(...shotAt.to);
      if (!cam.view?.enabled) cam.setViewOffset(innerWidth, innerHeight, innerWidth * 0.14, 0, innerWidth, innerHeight);
      if (cam.fov !== shotAt.fov) { cam.fov = shotAt.fov; cam.updateProjectionMatrix(); } return;
    }
    if (myFire && myFire.phase !== 'idle') {   // привал у костра: камера медленно облетает костёр на высоте 2 м
      m.near = false; vm.on = false;
      const ang = now * 0.14;
      tmp.set(myFire.x + Math.sin(ang) * 4.2, terrainAt(myFire.x, myFire.z) + 2.05, myFire.z + Math.cos(ang) * 4.2);
      camera.position.lerp(tmp, 1 - Math.exp(-dt * 3.5));
      camera.lookAt(myFire.x, terrainAt(myFire.x, myFire.z) + 0.7, myFire.z);
      return;
    }
    if (cam.view?.enabled) cam.clearViewOffset();
    if (topCamera(camera)) { m.near = false; vm.on = false; } else
    if (m.fp) {
      const head = g.current.getObjectByName('Head');
      g.current.updateMatrixWorld(true);
      // глаза — над точкой, где стоит игрок; от головы модели берём только высоту и сглаживаем её: иначе на бегу картинку трясёт
      const eye = head ? head.getWorldPosition(headPos).y - y + 0.1 : 1.62 * height; eyeY.current = eyeY.current ? THREE.MathUtils.damp(eyeY.current, m.anim === 'crouch' || m.state !== PS.Ok ? eye : Math.max(eye, 1.55 * height), 9, dt) : eye;
      headPos.set(x, y + eyeY.current, z);
      dir.set(0, 0, -1).applyEuler(camera.rotation).normalize();
      const fpBoxes = [...nearBoxes(WORLD.boxes, x, z), ...nearHeaders(x, z, 6)];
      const fpFwd = sweepBoxes(headPos, dir, 0.12, fpBoxes, 0.14);
      camera.position.copy(headPos).addScaledVector(dir, fpFwd);
    } else {
      // от 3-го лица: за правым плечом (в прицеле — ближе); каждый кадр проверяем объёмный sweep по коробкам мира + перемычкам + 5 лучей по мешам (#170, #171)
      const crouch = seat ? 0.95 - seat[3] : m.anim === 'crouch' ? 0.45 : m.state !== PS.Ok ? 1.1 : 0;
      const big = !!car && CARS[car.car.type].h > 2.4, carUp = big ? 2.9 : 1.95, carBack = big ? 9 : 6.2;   // автобус выше и длиннее: смотрим над крышей
      const pivot = !car ? tmp.set(x, y + 1.6 * height - crouch, z) : drv ? tmp.set(car.pose.x, (carCam.current.y ?? car.pose.y) + carUp, car.pose.z) : tmp.set(car.pose.x, (carCam.current.y ?? car.pose.y) + carUp, car.pose.z).lerp(dir.set(x, y + (car.sit === 'sit' ? 1.75 : 1.65), z), zoom.current);
      if (car && trip) pivot.lerp(dir.set(x, y + 1.6 * height, z), 1 - trip.k);
      const level = scene.getObjectByName('level');
      const rayTargets = nearby.length ? nearby : level ? [level] : [];
      const rayMesh = rayTargets.length ? (o: { x: number; y: number; z: number }, d: { x: number; y: number; z: number }, far: number) => {
        ray.ray.origin.set(o.x, o.y, o.z); ray.ray.direction.set(d.x, d.y, d.z); ray.near = 0; ray.far = far + 0.24; ray.camera = camera;
        const hit = ray.intersectObjects(rayTargets, true).find(h => !((h.object as THREE.Mesh).material as THREE.Material)?.transparent && !(car && ((h.object as THREE.Mesh).geometry?.boundingSphere?.radius ?? 9) < 0.5));   // за рулём мелочь на дороге камеру не дёргает
        return hit ? Math.max(0, hit.distance - 0.24) : far;
      } : undefined;
      camRight.set(1, 0, 0).applyEuler(camera.rotation).normalize();
      camUp.set(0, 1, 0).applyEuler(camera.rotation).normalize();
      const back = dir.set(0, 0.12 - 0.06 * zoom.current, 1).applyEuler(camera.rotation).normalize();
      const full = drv ? carBack : car ? carBack - (carBack - 1.8) * zoom.current : 3.1 - 1.7 * zoom.current;
      const wantSide = drv ? 0 : car ? 0.62 * zoom.current : 0.62;
      const camBoxes = [...nearBoxes(WORLD.boxes, pivot.x, pivot.z), ...nearHeaders(pivot.x, pivot.z, 10)];
      const useRegions = levelAt(pivot.x) !== 4 || pivot.y - terrainAt(pivot.x, pivot.z) < 2.6;
      const res = resolveThirdPersonCamera({ head: pivot, right: camRight, up: camUp, back, wantSide, wantBack: full, boxes: camBoxes, regions: useRegions ? REGIONS : undefined, rayMesh, margin: 0.24 });
      camSide.current = res.side; camBack.current = res.dist; camFull.current = full;
      const want = Math.min(full, res.dist);
      camDist.current = want < camDist.current ? want : THREE.MathUtils.lerp(camDist.current, want, 1 - Math.exp(-dt * 8));
      camera.position.set(res.pivot.x + back.x * camDist.current, res.pivot.y + back.y * camDist.current, res.pivot.z + back.z * camDist.current);
      if (levelAt(pivot.x) === 4 && pivot.y - terrainAt(pivot.x, pivot.z) < 2.6) {
        const k = roomEdge(pivot, camera.position);
        if (k < 1) { camDist.current = Math.max(0.25, camDist.current * k); camera.position.set(res.pivot.x + back.x * camDist.current, res.pivot.y + back.y * camDist.current, res.pivot.z + back.z * camDist.current); }
      }
      // земля — не коробка и в список мешей рядом с игроком попадает не всегда: держим камеру над ней по той же сетке высот, что у сервера
      if (onLand(pivot.x, pivot.z)) keepAboveGround(camera.position, pivot, terrainAt, rayTerrain);
      if (!car) {
        underSlab(camera.position, pivot);
        // страховка после underSlab: сдвиг вниз от потолка не может вдавить камеру в дверную перемычку или стену (#170)
        const safe = clampCameraSafe(camera.position, pivot, camBoxes, 0.21);
        camera.position.set(safe.x, safe.y, safe.z);
        camDist.current = Math.min(camDist.current, Math.hypot(safe.x - res.pivot.x, safe.y - res.pivot.y, safe.z - res.pivot.z));
      }
      // прижаты к стене — камере нет места: временно смотрим из глаз, с руками в кадре (гистерезис, чтобы не мигало)
      const headClear = Math.hypot(camera.position.x - pivot.x, camera.position.y - pivot.y, camera.position.z - pivot.z);
      m.near = !car && m.state === PS.Ok && Math.min(want, headClear) < (m.near ? 0.85 : 0.56);
      if (m.near) {
        headPos.set(x, y + 1.62 * height - crouch, z);
        fwd.set(0, 0, -1).applyEuler(camera.rotation).normalize();
        const safeFwd = sweepBoxes(headPos, fwd, 0.08, camBoxes, 0.14);
        camera.position.copy(headPos).addScaledVector(fwd, safeFwd);
      }
    }
    talkCamera(cam, dt, face, x, y, z, height, () => ({ boxes: talkBoxes(x, y, z, nearBoxes), mesh: nearby.length ? nearby : [scene.getObjectByName('level')!].filter(Boolean) }));
    view.me.x = net.me.x; view.me.y = net.me.y; view.me.z = net.me.z; view.eye.x = camera.position.x; view.eye.z = camera.position.z; view.yaw = look.yaw;   // клавиша E выбирает по взгляду (target.ts)
    const free = (window as any).__free as number[] | null; if (free) { camera.position.set(free[0], free[1], free[2]); camera.lookAt(free[3], free[4], free[5]); }   // снимки мест: e2e/look-at.mjs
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
        for (let i = 0; i < 60 && n.t < GRENADE.fuse; i++) { pts.push(n.x, n.y, n.z); nadeStep(n, 1 / 30, WORLD.boxes, ceilAt(n.x, n.z)); }
        combatUI.arc = pts; combatUI.arcEnd = [n.x, n.y, n.z];
      }
    }
    // Прицел-Пульс: камера сама наводится на цель, пока сервер ведёт очередь
    const pt = combatUI.pulseTarget >= 0 && performance.now() < combatUI.pulseUntil ? net.enemies.get(combatUI.pulseTarget)?.view : undefined;
    if (pt && pt.state !== 3) {
      const dx = pt.x - camera.position.x, dy = floorAt(pt.x, pt.z) + 1.2 - camera.position.y, dz = pt.z - camera.position.z;
      const k = 1 - Math.exp(-dt * 10);
      look.yaw = lerpAngle(look.yaw, Math.atan2(-dx, -dz), k); look.pitch = THREE.MathUtils.lerp(look.pitch, Math.atan2(dy, Math.hypot(dx, dz)), k);
      m.aim = true; m.facing = look.yaw + Math.PI;
    } else if (performance.now() > combatUI.pulseUntil) combatUI.pulseTarget = -1;
    // тряска камеры от близких взрывов
    if (combatUI.shake > 0) { camera.rotation.x += (Math.random() - 0.5) * combatUI.shake * 0.05; camera.rotation.y += (Math.random() - 0.5) * combatUI.shake * 0.05; combatUI.shake = Math.max(0, combatUI.shake - dt * 2.5); }
    // стрельба (docs/systems/combat.md): автомат — пока зажата ЛКМ, остальное — по нажатию (нажатие чуть раньше готовности запоминается).
    // Разброс — навык, прицел, стойка, бег, прыжок и «нагрев» очереди; дробь — облако дробин вокруг точки прицела; отдача подбрасывает ствол, он сам возвращается на ~60%
    const v = net.vitals, w = pistol;
    if (now - lastShot.current > 0.12) bloom.current = Math.max(0, bloom.current - dt * 2.5);   // очередь «греет» разброс, в паузе он спадает
    if (mouse.clicks !== usedClicks.current) { usedClicks.current = mouse.clicks; if (build.on && !net.panel) placeNow(); else queued.current = now; }
    const rec = Math.min(recoil.current, dt * (4 * recoil.current + 0.02)); recoil.current -= rec; look.pitch -= rec;
    const want = build.on ? false : w.auto ? mouse.fire : now - queued.current < 0.25;
    {   // перекрестье раскрывается по текущему разбросу (как он будет при выстреле)
      const sp = spreadNow(w, skillValue(myProfile(), w.skill), { aim: net.aim, crouch: m.anim === 'crouch', speed: m.speed, air: !b.ground, bloom: bloom.current });
      combatUI.gap = THREE.MathUtils.clamp(sp * innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), 3, 60);
    }
    // без ствола ЛКМ — удар: кулаки (левой-правой) или дубинка; зажата — серия
    if (ok && !inCar && !build.on && !v.armed && !v.carrying && nadeHold.current < 0 && (mouse.fire || now - queued.current < 0.25)) {
      const kind = meleeKind(net.inv.items), M = MELEE[kind];
      if (now - lastMelee.current >= M.cooldown) {
        lastMelee.current = now; queued.current = -9; side.current ^= 1;
        net.melee(look.yaw); m.strike = kind === 'baton' ? 'baton' : side.current ? 'jab' : 'punch'; m.strikeAt = performance.now(); faceFoe(M.reach);
        vm.punch = 1; vm.side = side.current; sfx('whoosh');
      }
    }
    if (want && ok && !drv && v.armed && !v.reloading && !v.pulse && nadeHold.current < 0 && now >= nextShot.current) {
      queued.current = -9;
      if (v.ammo <= 0) { click('dry'); net.reload(); nextShot.current = now + 0.4; }
      else {
        nextShot.current = now + 1 / w.rate; lastShot.current = now;
        const crouch = m.anim === 'crouch';
        const spread = spreadNow(w, skillValue(myProfile(), w.skill), { aim: net.aim, crouch, speed: m.speed, air: !b.ground, bloom: bloom.current });
        camera.getWorldDirection(fwd);
        const center = jitter(fwd.clone(), w.pellets ? spread * 0.5 : spread);   // дробь: ошибка прицела сдвигает всё облако
        const dirs = w.pellets ? Array.from({ length: w.pellets }, () => jitter(center.clone(), w.spread)) : [center];
        const p = camera.position, R = (d: THREE.Vector3): [number, number, number] => [r5(d.x), r5(d.y), r5(d.z)], seen: ([number, number] | 0)[] = [];
        net.vitals.ammo--;                                   // предсказание счётчика; сервер поправит следующим снимком
        vm.kick = 1; vm.kickAt = performance.now(); m.shotAt = performance.now(); m.shotK = recoilK(w.kick);
        // дуло: от 1-го лица — у модели в руках перед камерой, от 3-го — у ствола в руке персонажа
        if ((m.fp || m.near) && vm.muzzle) muzzle.copy(vm.muzzle);
        else { let gun: THREE.Object3D | null = null; g.current.traverse(o => { if (o.userData.id === v.weapon) gun = o; });
          if (gun) (gun as THREE.Object3D).children[0].localToWorld(muzzle.set(...w.muzzle)); else muzzle.set(x, y + 1.4, z); }
        camRight.set(1, 0, 0).applyEuler(camera.rotation).normalize();
        const suppressed = w.noise < 15;
        // свои трассеры — сразу (не ждём сервер): от ствола до первой преграды
        const targets = [scene.getObjectByName('level')!, scene.getObjectByName('enemies')!].filter(Boolean);
        dirs.forEach((d, i) => {
          // всё, что между камерой и стрелком, пуле не мешает; в кого попали на экране — говорим серверу
          ray.set(p, d); ray.near = Math.max(0, tmp.set(x, y + 1.6, z).sub(p).dot(d) - 0.3); ray.far = ray.near + w.range;
          const hit = ray.intersectObjects(targets, true)[0], eid = hit?.object.userData.eid; ray.near = 0; seen.push(eid !== undefined ? [eid, r3(hit.point.y)] : 0);
          const end = hit?.point ?? p.clone().addScaledVector(d, w.range);
          let nVec: THREE.Vector3 | undefined;
          if (hit?.face) { nVec = hitNormal.copy(hit.face.normal).applyMatrix3(nMat3.getNormalMatrix(hit.object.matrixWorld)).normalize().clone(); if (nVec.dot(d) > 0) nVec.negate(); }
          const foe = eid !== undefined ? net.enemies.get(eid) : undefined;
          const isBot = foe ? !!ENEMIES[foe.type]?.robot : false;
          if (i < 5 || hit) shotFx(muzzle.clone(), end.clone(), !!hit, tracerOf(w.id), i === 0, eid !== undefined ? 2 : hit ? 1 : 0, eid !== undefined ? bloodFor(foe?.type) : undefined, { cls: w.cls, normal: nVec, robot: isBot, right: camRight.clone(), suppressed });
        });
        net.fire([r3(p.x), r3(p.y), r3(p.z)], R(dirs[0]), dirs.slice(1).map(R), v.weapon, seen);
        gunshot(w.cls);
        bloom.current = Math.min(2, bloom.current + w.bloom);
        const kick = w.kick * (net.aim ? 0.75 : 1) * (crouch ? 0.8 : 1);
        look.pitch = Math.min(0.9, look.pitch + kick); recoil.current += kick * 0.6;
        look.yaw += (Math.random() - 0.5) * 2 * w.sway;
        combatUI.shake = Math.max(combatUI.shake, w.cls === 'sniper' || w.cls === 'shotgun' || w.cls === 'revolver' ? 0.16 : 0.045);
      }
    }
  });
  return <group ref={g}>{me && <Avatar entry={me} motion={motion} self weapon={weapon || (stick ? 'baton' : '')} />}</group>;
}
/** Сила отдачи в руках персонажа по «пинку» ствола: пистолет ≈ 0,8, ПП ≈ 0,7, дробовик ≈ 1,5 */
const recoilK = (kick: number) => 0.35 + Math.sqrt(kick / 0.012) * 0.45;
const r3 = (v: number) => Math.round(v * 1000) / 1000, r5 = (v: number) => Math.round(v * 1e5) / 1e5;
/** Отклонить направление на случайный угол в круге радиуса a (рад) */
const ju = new THREE.Vector3(), jv = new THREE.Vector3();
function jitter(d: THREE.Vector3, a: number) {
  if (a <= 0) return d;
  ju.set(0, 1, 0).cross(d); if (ju.lengthSq() < 1e-6) ju.set(1, 0, 0); ju.normalize(); jv.copy(d).cross(ju).normalize();
  const r = a * Math.sqrt(Math.random()), t = Math.random() * Math.PI * 2;
  return d.addScaledVector(ju, Math.cos(t) * r).addScaledVector(jv, Math.sin(t) * r).normalize();
}

function Remotes() {
  const [ids, setIds] = useState<string[]>([]);
  useFrame(() => {
    const now = [...net.remotes.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  const [lisa, setLisa] = useState(false);
  const [klod, setKlod] = useState(false);
  useFrame(() => { if (!!net.lisa !== lisa) setLisa(!!net.lisa); if (!!net.klod !== klod) setKlod(!!net.klod); });
  return <>{ids.map(id => <RemotePlayer key={id} id={id} />)}{lisa && <Companion who="lisa" entry={LISA_ENTRY} />}{klod && <Companion who="klod" entry={KLOD_ENTRY} extra={ANDROID} weapon={KLOD.weapon} />}</>;
}

/** Клод — андроид: хромированная кожа, голубые глаза, старый комбинезон Убежища 12 */
const KLOD_ENTRY: RosterEntry = { id: KLOD.id, name: KLOD.name, color: '#58e1ff', slot: -1, level: 1, xp: 0, maxHp: KLOD.hp,
  look: KLOD_LOOK };
const ANDROID: Partial<CharOpts> = { weapon: false, android: true };
/** Компаньоны — Лиза и Клод: тот же аватар, что у игроков (поза ранения, на плече у несущего), позиция — из снимков сервера */
const LISA_ENTRY: RosterEntry = { id: 'lisa', name: 'Лиза', color: '#f2f2f2', slot: -1, level: 1, xp: 0, maxHp: LISA.hp,
  look: { ...LISA.look, skin: SKIN_TONES[0], beard: false, dirt: 0.05 } as Look };
/** Переходы, которые срабатывают сами, когда дошёл до конца лестницы */
const AUTO = INTERACT.filter(i => i.auto);
/** За что взялся напарник: сервер шлёт только ход дела — берём ближайшее */
const jobNear = (x: number, z: number, y: number) => { let best: Interactable | undefined, bd = 3; for (const i of INTERACT) { if (!i.hold && !i.lever && i.id !== 'm00_lever' || interactHidden(i) || (i.y ?? 0) > 2 !== y - floorAt(x, z) > 2 || !i.stages.includes(net.quest.stage)) continue; const d = Math.hypot(i.x - x, i.z - z); if (d < Math.min(bd, i.r + 1)) { bd = d; best = i; } } return best; };
/** Раненый лежит по склону: тело наклоняется вместе с землёй, а не уходит в бугор */
const lieUp = new THREE.Vector3(), LIE_Y = new THREE.Vector3(0, 1, 0);
function lieOn(g: THREE.Group, x: number, z: number, lying: boolean) {
  g.quaternion.identity(); if (!lying) return; const e = 0.7;
  lieUp.set(floorAt(x - e, z) - floorAt(x + e, z), 2 * e, floorAt(x, z - e) - floorAt(x, z + e)).normalize();
  if (lieUp.y > 0.75) g.quaternion.setFromUnitVectors(LIE_Y, lieUp);   // круче — это край пола, а не склон
}
function Companion({ who, entry, extra, weapon }: { who: 'lisa' | 'klod'; entry: RosterEntry; extra?: Partial<CharOpts>; weapon?: string }) {
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: 0, fp: false, state: PS.Ok, aim: false, armed: !!weapon });
  useFrame((_, dt) => {
    const v = net[who]?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, v.y, v.z);
    const m = motion.current, sp = v.anim === 'run' ? 5 : v.anim === 'walk' ? 2.5 : 0;
    m.aim = v.aim; m.anim = v.anim; m.state = v.state; m.pose = who === 'klod' && v.state === PS.Ok && net.klodPose ? net.klodPose : undefined; m.speed = THREE.MathUtils.lerp(m.speed, sp, 1 - Math.exp(-dt * 10));
    const car = riding(who, seatAt, m.aim), at = car ? seatAt : seatAt.set(v.x, v.y, v.z), trip = boarding(who, car, at); m.hip = car ? (m.hip ?? new THREE.Vector3()).copy(car.hip) : undefined; m.hipK = trip ? trip.k : 1; m.sit = car?.sit; m.ride = undefined; g.current.position.copy(at);
    if (car) { g.current.quaternion.identity().slerp(car.pose.tilt, trip ? trip.k : 1); m.facing = seatFacing(car.pose.yaw, m, v.yaw, car.face); m.speed = 0; m.gaze = eyesOfNear(at.x, at.z); m.carried = false; if (trip) stepPose(m, trip); return; }
    m.carried = v.y - floorAt(v.x, v.z) > 0.9 && v.state === PS.Down; lieOn(g.current, v.x, v.z, v.state === PS.Down && !m.carried); m.gaze = m.speed < 1 ? eyesOfNear(v.x, v.z) : null;
    m.facing = m.carried ? v.yaw + Math.PI / 2 : v.yaw + Math.PI; if (trip) stepPose(m, trip);
    const seat = net.sits[who], busy = /^job:(.+):([\d.]+)$/.exec(m.pose ?? ''); m.work = undefined;
    if (seat) { g.current.position.set(seat[0], seat[1], seat[2]); m.hip = (m.hip ?? new THREE.Vector3()).set(0, seat[3] + SIT_UP, 0); m.sit = 'sit'; m.speed = 0; m.anim = 'idle'; m.pose = undefined; m.facing = seat[4]; }
    else if (busy) { const it = INTERACT.find(i => i.id === busy[1]), k = +busy[2]; m.pose = undefined; if (it) { const sp = spotOf(it), f = sp.face ?? [it.x, it.z]; m.work = { kind: workOf(it), k, at: sp.hand }; m.facing = Math.atan2(f[0] - v.x, f[1] - v.z); m.speed = 0; jobsNow.set(it.id, { k, at: performance.now() }); } }
  });
  return <group ref={g}><Avatar entry={entry} motion={motion} extra={extra} weapon={weapon} />{who === 'klod' && <group position-y={2.25}><Spark size={0.13} on={thinking} /></group>}</group>;
}
const thinking = () => !!net.klodState?.think;

function RemotePlayer({ id }: { id: string }) {
  const [weapon, setWeapon] = useState(''), [baton, setBaton] = useState(false);
  const g = useRef<THREE.Group>(null!);
  const motion = useRef<Motion>({ anim: 'idle', speed: 0, facing: 0, fp: false, state: PS.Ok, aim: false });
  const last = useRef<{ x: number; z: number } | null>(null), lastShot = useRef(-9), gazeAt = useRef(new THREE.Vector3());
  const roster = useRoster();
  const entry = roster.get(id);
  useEffect(() => net.onFx(f => {
    if (f.k === 'shot' && f.by === id) { lastShot.current = performance.now() / 1000; motion.current.shotAt = performance.now(); motion.current.shotK = recoilK((f.w && WEAPONS[f.w]?.kick) || 0.012); }
    if (f.k === 'kick' && f.by === id) motion.current.kickAt = performance.now();
    if (f.k === 'melee' && f.by === id) { const m = motion.current; m.strike = f.w === 'baton' ? 'baton' : m.strike === 'jab' ? 'punch' : 'jab'; m.strikeAt = performance.now(); if (f.w === 'baton') setBaton(true); }
  }), [id]);
  useFrame((_, dt) => {
    const v = net.remotes.get(id)?.view; if (!v || !g.current) return;
    const ride = v.state === PS.Ok ? net.ride(id) : null;
    g.current.position.set(ride ? ride.x : v.x, ride ? ride.y : v.y, ride ? ride.z : v.z);
    if ((v.weapon ?? '') !== weapon) setWeapon(v.weapon ?? '');
    const m = motion.current; m.anim = v.anim; m.state = v.state; m.armed = !!v.armed; m.aim = v.aim || performance.now() / 1000 - lastShot.current < 0.8;
    const rr = v.rads ?? 0; m.radGlow = rr >= RAD_GLOW_TIER ? Math.min(1, 0.5 + (rr - RAD_GLOW_TIER) / 400) : 0;
    // скорость и направление — по интерполированному пути (снимок несёт только позицию и взгляд)
    if (last.current && dt > 0) {
      const dx = v.x - last.current.x, dz = v.z - last.current.z, sp = Math.hypot(dx, dz) / dt;
      m.speed = THREE.MathUtils.lerp(m.speed, sp, 1 - Math.exp(-dt * 10)); if (sp > 0.3) m.moveYaw = Math.atan2(dx, dz);
      m.carried = v.y - floorAt(v.x, v.z) > 0.9 && v.state === PS.Down;
      if (m.carried) m.facing = v.yaw + Math.PI / 2;   // его несут на плече
      else if (m.aim) m.facing = v.yaw + Math.PI; else if (sp > 0.5) m.facing = Math.atan2(dx, dz);
    } else m.facing = v.yaw + Math.PI;
    last.current = { x: v.x, z: v.z };
    m.gaze = gazeAt.current.set(v.x - Math.sin(v.yaw) * 8, v.y + 1.6, v.z - Math.cos(v.yaw) * 8);
    const rFire = net.camp.fires.find(f => f.seated.includes(id)), car = riding(id, seatAt, m.aim), at = car ? seatAt : seatAt.copy(g.current.position), trip = boarding(id, car, at); m.hip = car ? (m.hip ?? new THREE.Vector3()).copy(car.hip) : undefined; m.hipK = trip ? trip.k : 1; const seat = car ? undefined : net.sits[id]; if (seat) { at.set(seat[0], seat[1], seat[2]); m.hip = (m.hip ?? new THREE.Vector3()).set(0, seat[3] + SIT_UP, 0); } m.sit = car?.sit ?? (rFire || seat ? 'sit' : undefined); g.current.position.copy(at);
    if (car) { g.current.quaternion.identity().slerp(car.pose.tilt, trip ? trip.k : 1); m.speed = 0; m.anim = 'idle'; m.carried = false; m.facing = seatFacing(car.pose.yaw, m, v.yaw, car.face); }
    else if (rFire) { g.current.quaternion.identity(); m.speed = 0; m.anim = 'idle'; m.armed = false; m.facing = Math.atan2(rFire.x - v.x, rFire.z - v.z); }
    else if (seat) { g.current.quaternion.identity(); m.speed = 0; m.anim = 'idle'; m.armed = false; m.facing = seat[4]; }
    else lieOn(g.current, v.x, v.z, v.state === PS.Down && !m.carried);
    const lock = net.pick.open && net.pick.picker === id ? net.pick.id : net.hack.open && net.hack.hacker === id ? net.hack.id : '', job = lock ? INTERACT.find(i => i.id === lock) : v.use ? jobNear(v.x, v.z, v.y) : undefined, sp2 = job && spotOf(job), k2 = lock ? 0.5 : v.use ?? 0; m.work = job ? { kind: job.pick && !lock ? 'pry' : workOf(job), k: k2, at: sp2!.hand } : undefined; if (job) { jobsNow.set(job.id, { k: k2, at: performance.now() }); const f = sp2!.face ?? [job.x, job.z]; m.facing = Math.atan2(f[0] - v.x, f[1] - v.z); }
    m.climbY = ride ? ride.y - floorAt(ride.x, ride.z) : 0; m.ride = ride?.pose; if (trip) stepPose(m, trip); if (ride) { m.speed = 0; m.aim = false; if (ride.facing !== undefined) m.facing = ride.facing; }
  });
  if (!entry) return null;
  return <group ref={g}><Avatar entry={entry} motion={motion} weapon={weapon || (baton ? 'baton' : '')} /></group>;
}

/** Сумки с лутом на полу (с убитых врагов) */
// выпавшая сумка — завязанный мешок, а не коробка: на кадре стенда 22-44 коробка у тела читалась как плоская картонка
const bagGeo = (() => {
  const body = new THREE.SphereGeometry(0.22, 14, 10).scale(1, 0.55, 0.78).translate(0, 0.02, 0);
  const neck = new THREE.CylinderGeometry(0.035, 0.07, 0.12, 10).rotateZ(-1.2).translate(0.2, 0.08, 0);
  const tuft = new THREE.ConeGeometry(0.06, 0.1, 8).rotateZ(-1.9).translate(0.28, 0.1, 0);
  return mergeGeometries([body, neck, tuft].map(g => g.toNonIndexed()))!;
})(), bagMat = new THREE.MeshStandardMaterial({ color: '#8a7148', roughness: 0.95 })   // мешковина светлее асфальта: тёмный мешок на стенде 23-27 сливался с тенью тела;
function Drops() {
  const [v, setV] = useState(0);
  useFrame(() => { if (net.questVersion !== v) setV(net.questVersion); });
  return <>{net.drops.map(([id, x, z]) => <Bag key={id} id={id} x={x} z={z} />)}</>;
}
/** Сумка появляется, когда тело уже упало: иначе возникает под ногами у ещё стоящего */
function Bag({ id, x, z }: { id: number; x: number; z: number }) {
  const m = useRef<THREE.Mesh>(null!), t = useRef(0);
  useFrame((_, dt) => { t.current += dt; const k = THREE.MathUtils.smoothstep(t.current, 0.7, 1); m.current.visible = k > 0; m.current.scale.setScalar(Math.max(0.01, 0.85 * k)); });
  return <mesh ref={m} geometry={bagGeo} material={bagMat} position={[x + Math.cos(id * 2.4) * 0.35, floorAt(x, z) + 0.1, z + Math.sin(id * 2.4) * 0.35]} rotation-y={id} castShadow visible={false} />;
}
