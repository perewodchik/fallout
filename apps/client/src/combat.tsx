// Бой на клиенте: гули (интерполяция со снимков сервера), трассеры, вспышки выстрелов, попадания.
import { makeBlasts } from './Fire';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { PAL } from './style/palette';
import { VOLNA_SPEAKERS, volnaCrowd, bodyBase, bodySize, SHEET, floorAt, ES, ENEMIES, WEAPONS, SKIN_TONES, GRENADE, PULSE, type Look, faceFor } from '@db/shared';
import { gunshot } from './sfx';
import { net, lerpAngle } from './net';
import { useCharacter } from './char/useCharacter';
import type { Impulse } from './char/ragdoll';
import { Robot } from './robots';
import { Creature } from './creatures';
import { lamp } from './lights';

/** Состояние боевого интерфейса, общее для сцены и HUD (без перерисовок React) */
export const combatUI = {
  pulseTarget: -1, pulseUntil: 0, chance: 0, syncAt: 0,
  arc: null as number[] | null, arcEnd: [0, 0, 0] as [number, number, number],
  /** переход между уровнями: затемнение 0…1 и подпись */ fade: 0, ride: '', /** первый вход: картинка ещё собирается */ loading: true,
  shake: 0, flash: null as { text: string; at: number } | null,
  /** Оптика в прицеле (затемнение вокруг круга); gap — раскрытие перекрестья по текущему разбросу, пикс. */
  scope: false, gap: 5,
};
/** Последний взрыв: убитые им отлетают от него, а не от бросившего */
let boomAt: { x: number; z: number; at: number } | null = null;
net.onFx(f => {
  if (f.k === 'boom') boomAt = { x: f.x, z: f.z, at: performance.now() };
  if (f.k === 'pulse' && f.by === net.id) { combatUI.chance = f.chance; combatUI.pulseUntil = performance.now() + f.shots * PULSE.interval * 1000 + 500; }
  if (f.k === 'sync' && f.by.includes(net.id)) combatUI.syncAt = performance.now();
  if (f.k === 'boom') { const d = Math.hypot(f.x - net.me.x, f.z - net.me.z); combatUI.shake = Math.max(combatUI.shake, Math.max(0, 1 - d / 18)); }
});
(window as any).__combatUI = combatUI;
const proj = new THREE.Vector3();
/** Цель Пульса — живой враг ближе всего к перекрестью (в пределах ~20° и дальности) */
export function pickPulseTarget(cam: THREE.PerspectiveCamera) {
  let best: { id: number; d: number } | null = null;
  for (const e of net.enemies.values()) {
    const v = e.view; if (v.state === ES.Dead || v.aim || Math.hypot(v.x - net.me.x, v.z - net.me.z) > PULSE.range) continue;
    proj.set(v.x, 1.2, v.z).project(cam); if (proj.z > 1) continue;
    const d = Math.hypot(proj.x * cam.aspect, proj.y);
    if (d < 0.45 && (!best || d < best.d)) best = { id: e.id, d };
  }
  if (best) return best;
  // у перекрестья никого — ближайший враг впереди (до 15 м, в пределах ±60° от взгляда): вплотную камера из-за плеча «теряет» цель
  const fx = -Math.sin(cam.rotation.y), fz = -Math.cos(cam.rotation.y);
  let near: { id: number; d: number } | null = null;
  for (const e of net.enemies.values()) {
    const v = e.view; if (v.state === ES.Dead || v.aim) continue;
    const dx = v.x - net.me.x, dz = v.z - net.me.z, d = Math.hypot(dx, dz);
    if (d < 15 && d > 0.01 && (dx * fx + dz * fz) / d > 0.5 && (!near || d < near.d)) near = { id: e.id, d };
  }
  return near;
}

// ——— враги ———
export function Enemies() {
  const [ids, setIds] = useState<number[]>([]);
  useFrame(() => {
    const now = [...net.enemies.keys()];
    if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now);
  });
  return (
    <>
      {ids.map(id => { const d = ENEMIES[net.enemies.get(id)?.type ?? 'ghoul']; return d?.model ? <Creature key={id} id={id} /> : d?.robot ? <Robot key={id} id={id} /> : <Enemy key={id} id={id} />; })}
      <group name="enemies">{ids.map(id => <HitBox key={id} id={id} />)}</group>
    </>
  );
}

/** Невидимая капсула для своего луча (трассер до гуля) — дешевле, чем проверять скиннинг */
const hitGeo = new THREE.CapsuleGeometry(0.32, 1.2, 2, 8);
const hitMat = new THREE.MeshBasicMaterial({ visible: false });
function HitBox({ id }: { id: number }) {
  const m = useRef<THREE.Mesh>(null!);
  // взломанные машины (aim у врага — «на нашей стороне») лучу не мешают — сервер их тоже пропускает
  // размер — по хитбоксу врага на сервере (рост, радиус, высота полёта): псы ниже, грузчик выше, дрон в воздухе
  const def = ENEMIES[net.enemies.get(id)?.type ?? 'ghoul'], [h, r] = bodySize(def), base = def ? bodyBase(def) : 0;
  useEffect(() => { m.current?.scale.set(r / 0.32, h / 1.84, r / 0.32); }, [h, r]);
  useFrame(() => { const v = net.enemies.get(id)?.view; if (v && m.current) { m.current.position.set(v.x, floorAt(v.x, v.z) + (def?.id === 'target' ? SHEET.y : base + h / 2), v.z); m.current.userData.eid = id; m.current.visible = v.state !== ES.Dead && !v.aim; } });
  // мишень — лист бумаги, а не человек: пуля мимо листа летит дальше
  if (def?.id === 'target') return <mesh ref={m} material={hitMat}><boxGeometry args={[SHEET.hw * 2 * 0.32 / r, SHEET.hh * 2 * 1.84 / h, 0.06]} /></mesh>;
  return <mesh ref={m} geometry={hitGeo} material={hitMat} />;
}

/** Блик оптики: четырёхлучевая звезда, размер на экране не зависит от расстояния */
const glintMat = new THREE.SpriteMaterial({ sizeAttenuation: false, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff6d8',
  map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, '#fff'); r.addColorStop(0.15, 'rgba(255,240,200,.9)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(30, 0, 4, 64); g.fillRect(0, 30, 64, 4); return new THREE.CanvasTexture(c); })() });
/** Внешность гуля — по номеру, чтобы у всех игроков один и тот же гуль выглядел одинаково */
function ghoulLook(id: number): Look {
  return { sex: id % 3 === 0 ? 'f' : 'm', skin: SKIN_TONES[4 + (id % 3)], hair: '', hairColor: '#4a463a', beard: false, suit: '#3b3a2e', trim: '#3b3a2e', num: '', height: 0.94 + (id % 5) * 0.025, build: (id % 4) / 4, dirt: 1 };
}
const GHOUL = { ghoul: true, bracelet: false };
const MELEE = { weapon: 'baton', bracelet: false };
/** Охрана: тёмная форма с красной окантовкой; Хват — крупный, с бородой и ёжиком */
function humanLook(id: number, type: string): Look {
  if (type === 'hvat') return { sex: 'm', skin: SKIN_TONES[2], hair: 'Hair_Buzzed', hairColor: '#3b2416', beard: true, suit: '#2a3340', trim: '#c9a227', num: '01', height: 1.06, build: 1, dirt: 0.2 };
  // рейдеры пустоши (M4): рваная кожа и ржавчина, без номера убежища; Шипастый — громила с бородой
  if (type === 'spiky') return { sex: 'm', skin: SKIN_TONES[3], hair: 'Hair_Long', hairColor: '#1a1008', beard: true, suit: '#3a2418', trim: '#8a8a8a', num: '', height: 1.1, build: 1, dirt: 0.9 };
  // ополчение поселений: латаные куртки, повязка цвета поселения; Король Покрышек — громила; обоз — торговец и охрана
  if (type === 'militia') return { sex: id % 3 === 1 ? 'f' : 'm', skin: SKIN_TONES[(id * 3) % 7], hair: id % 3 === 1 ? 'Hair_BuzzedFemale' : ['Hair_SimpleParted', 'Hair_Buzzed'][id % 2], hairColor: ['#3a2a1a', '#6a4a2a', '#1c1410'][id % 3],
    beard: id % 4 === 0, suit: ['#5a5a3a', '#4a5a4a', '#6a5a3a'][id % 3], trim: '#c9a227', num: '', height: 0.97 + (id % 4) * 0.02, build: 0.5 + (id % 3) * 0.15, dirt: 0.5 };
  if (type === 'tireking') return { sex: 'm', skin: SKIN_TONES[4], hair: '', hairColor: '#1a1008', beard: true, suit: '#1a1816', trim: '#d8a624', num: '', height: 1.14, build: 1, dirt: 0.8 };
  if (type === 'convoy_trader') return { sex: 'm', skin: SKIN_TONES[1], hair: 'Hair_Long', hairColor: '#8a7a6a', beard: true, suit: '#7a5a3a', trim: '#4a8a8a', num: '', height: 1, build: 0.7, dirt: 0.5 };
  if (type === 'convoy_guard') return { sex: id % 2 ? 'f' : 'm', skin: SKIN_TONES[(id * 5) % 7], hair: id % 2 ? 'Hair_BuzzedFemale' : 'Hair_Buzzed', hairColor: '#2a1a10', beard: false, suit: '#3a4a5a', trim: '#4a8a8a', num: '', height: 1, build: 0.7, dirt: 0.4 };
  if (type.startsWith('raider')) return { sex: id % 3 === 0 ? 'f' : 'm', skin: SKIN_TONES[(id * 5) % 7], hair: ['Hair_Long', id % 3 === 0 ? 'Hair_BuzzedFemale' : 'Hair_Buzzed', ''][id % 3], hairColor: ['#1c1410', '#8a3a1a', '#d8c08a'][id % 3],
    beard: id % 3 !== 0 && id % 2 === 0, suit: ['#4a3424', '#3a3a2a', '#5a2a1a'][id % 3], trim: ['#7a6a4a', '#a83a20', '#2a2a2a'][(id + 1) % 3], num: '', height: 0.96 + (id % 5) * 0.02, build: 0.3 + (id % 4) * 0.2, dirt: 0.75 };
  return { sex: id % 4 === 0 ? 'f' : 'm', skin: SKIN_TONES[(id * 3) % 6], hair: id % 4 === 0 ? 'Hair_BuzzedFemale' : 'Hair_Buzzed', hairColor: '#1c1410', beard: false,
    suit: '#2f3a4a', trim: '#b8322a', num: String(10 + (id % 80)), height: 0.97 + (id % 4) * 0.02, build: 0.4 + (id % 3) * 0.2, dirt: 0.1 };
}

function Enemy({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!);
  const type = net.enemies.get(id)?.type ?? 'ghoul', human = !!ENEMIES[type]?.human;
  const look = useMemo((): Look => human ? { ...humanLook(id, type), ...faceFor(type === 'hvat' ? 'hvat' : id), mood: 'stern', gait: (['plain', 'swagger', 'plain', 'tired', 'swagger'] as const)[id % 5] } : ghoulLook(id), [id, type, human]);
  // люди — со своим стволом в руках (обрез, автомат, винтовка…), стрелки-рейдеры — в противогазе; с дубинкой — без ствола
  const extra = useMemo(() => !human ? GHOUL : type === 'raiderb' || type === 'guardb' ? MELEE : { weapon: ENEMIES[type]?.weapon ?? 'pistol10', mask: !!ENEMIES[type]?.mask, bracelet: false, power: ENEMIES[type]?.power }, [human, type]);
  const ch = useCharacter(look, 'idle', extra);
  const shotAt = useRef(0), lastHit = useRef<(Impulse & { at: number }) | null>(null), vel = useRef<[number, number]>([0, 0]);
  const last = useRef<{ x: number; z: number } | null>(null), speed = useRef(0);
  const [hp, setHp] = useState(1), [dead, setDead] = useState(false);
  const def = ENEMIES[net.enemies.get(id)?.type ?? 'ghoul'];
  const glintUntil = useRef(0);
  const glint = useMemo(() => { const s = new THREE.Sprite(glintMat); s.scale.setScalar(0.035); s.position.set(0, 1.62, 0.25); s.visible = false; s.renderOrder = 20; return s; }, []);
  useEffect(() => net.onFx(f => {
    if (!ch) return;
    if (f.k === 'atk' && f.eid === id) { ch.strike(type === 'raiderb' || type === 'guardb' ? 'baton' : id % 2 ? 'punch' : 'jab', def.windup); }
    if (f.k === 'eshot' && f.eid === id) { shotAt.current = performance.now(); glintUntil.current = 0; }
    if (f.k === 'glint' && f.eid === id) { glintUntil.current = performance.now() + f.t * 1000; shotAt.current = performance.now(); }
    if (f.k === 'hit' && f.eid === id && f.kill) {   // чем убили — так и упадёт: пуля толкает слегка, дробь и взрыв отбрасывают
      const v = net.enemies.get(id)?.view, by = f.by === net.room?.sessionId ? net.me : net.remotes.get(f.by)?.view, bm = boomAt && performance.now() - boomAt.at < 250 ? boomAt : null;
      if (v) { const src = bm ?? by, dx = v.x - (src?.x ?? v.x), dz = v.z - (src?.z ?? v.z + 1), d = Math.hypot(dx, dz) || 1, k = bm ? 7 : f.w ? 3.6 : Math.min(4.5, 1.2 + f.dmg / 22);
        lastHit.current = { x: dx / d * k, y: bm ? 4.5 : f.w ? 1.2 : 0.5, z: dz / d * k, part: f.part, at: performance.now() }; }
    }
    if (f.k === 'hit' && f.eid === id && !f.kill) { const v = net.enemies.get(id)?.view, by = f.by === net.room?.sessionId ? net.me : net.remotes.get(f.by)?.view; if (v) ch.flinch(v.x - (by?.x ?? v.x), v.z - (by?.z ?? v.z + 1), def.hp >= 300 ? 0.45 : f.w ? 1.15 : 0.8); }
  }), [ch, id]);
  const [targeted, setTargeted] = useState(false);
  useFrame((_, dt) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return;
    g.current.position.set(v.x, floorAt(v.x, v.z) + (human ? def?.fly ?? 0 : 0), v.z);
    if (last.current && dt > 0) speed.current = THREE.MathUtils.lerp(speed.current, Math.hypot(v.x - last.current.x, v.z - last.current.z) / dt, 1 - Math.exp(-dt * 8));
    if (last.current && dt > 0 && v.state !== ES.Dead) { const k = 1 - Math.exp(-dt * 10); vel.current[0] += ((v.x - last.current.x) / dt - vel.current[0]) * k; vel.current[1] += ((v.z - last.current.z) / dt - vel.current[1]) * k; }
    last.current = { x: v.x, z: v.z };
    if (Math.abs(v.hp - hp) > 0.001) setHp(v.hp);
    const tg = combatUI.pulseTarget === id && performance.now() < combatUI.pulseUntil; if (tg !== targeted) setTargeted(tg);
    if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    if (!ch) return;
    if (v.state === ES.Dead) {
      if (!ch.rag) { const h = lastHit.current && performance.now() - lastHit.current.at < 1500 ? lastHit.current : { x: 0, y: 0, z: 0 }; g.current.updateWorldMatrix(true, true); ch.ragdoll({ ...h, vx: vel.current[0], vz: vel.current[1] }); }
      ch.update(dt); glint.visible = false; return;
    }
    {   // удар и вздрагивание — слоями поверх ходьбы
      // люди с оружием: стоят — стойка или прицел (стреляли недавно), идут — шаг/трусца; гули — бег
      const aiming = human && performance.now() - shotAt.current < 1500;
      const move = speed.current > 0.4; ch.gait(move); ch.stance(aiming && move ? 'aim' : '');
      const onAir = !!net.mednogorsk?.l10?.live, rest = !!((v.fl ?? 0) & 8) && !move;   // слушатели передачи сидят на земле
      const song = !human && !move && !rest && net.quest.flags.volna_power && (!onAir || volnaCrowd(net.legends.flags).music === 'pen') && VOLNA_SPEAKERS.some(s => (s.id === volnaCrowd(net.legends.flags).music || s.id === 'pen') && Math.hypot(v.x - s.x, v.z - s.z) < 8);   // у играющего динамика гуль танцует
      const clip = rest ? 'sit' : song ? 'dance' : move ? (human && speed.current < 2 ? 'walk' : 'jog') : human ? (type === 'raiderb' || type === 'guardb' ? 'guard' : aiming ? 'aim' : 'pistolIdle') : 'idle';
      if (ch.anim !== clip) ch.play(clip, { fade: 0.2 });
      if (song) ch.speed(0.75 + (id % 5) * 0.07);
      if (clip === 'jog') ch.speed(THREE.MathUtils.clamp(speed.current / 3.4, 0.6, 1.3)); if (clip === 'walk') ch.speed(THREE.MathUtils.clamp(speed.current / 1.5, 0.6, 1.4));
    }
    ch.update(dt);
    if ((v.fl ?? 0) & 8 && speed.current <= 0.4) { for (const e of ['l', 'r'] as const) { ch.bend(`calf_${e}`, -1.15); ch.bend(`foot_${e}`, 0.5); } ch.bend('spine_01', -0.1); g.current.position.y -= 0.4; if (ch.head) ch.head.rotation.x += Math.sin(performance.now() / 900 + id) * 0.05; }
    if (v.frozen && ch.head) ch.head.rotation.x -= 0.55;   // сирена в полдень: гули замирают и смотрят в небо
    ch.root.rotation.y = lerpAngle(ch.root.rotation.y, v.yaw, 1 - Math.exp(-dt * 10));
    // блик прицела снайпера: мигает, пока он целится — время уйти за укрытие
    const gl = performance.now() < glintUntil.current && v.state !== ES.Dead; glint.visible = gl;
    if (gl) { glint.rotation.y = 0; glint.position.set(Math.sin(v.yaw) * 0.3, 1.6, Math.cos(v.yaw) * 0.3); glint.material.rotation += dt * 2; glint.scale.setScalar(0.03 + Math.abs(Math.sin(performance.now() / 90)) * 0.025); }
  });
  return (
    <group ref={g}>
      {ch && <primitive object={ch.root} />}
      <primitive object={glint} />
      {targeted && !dead && <Html position={[0, 1.0, 0]} center pointerEvents="none" zIndexRange={[40, 0]}><div className="pulsebox"><i /><i /><i /><i /><b>{combatUI.chance ? `${Math.round(combatUI.chance * 100)}%` : ''}</b></div></Html>}
      {!dead && hp < 0.999 && (
        <Html position={[0, 2.05, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}>
          <div className="ehp"><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div>
        </Html>
      )}
    </group>
  );
}

// ——— эффекты выстрелов ———
/** Звук чужого выстрела: громкость по расстоянию, сторона — по направлению от взгляда */
function hear(cls: Parameters<typeof gunshot>[0], o: [number, number, number]) {
  const dx = o[0] - net.me.x, dz = o[2] - net.me.z, d = Math.hypot(dx, dz); if (d > 140) return;
  const cam = (window as any).__cam as THREE.Camera | undefined;
  let pan = 0; if (cam && d > 0.5) { const yaw = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y; pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d; }
  gunshot(cls, d, pan);
}
/** Чем стреляет враг: по оружию в руках, у машин — свой звук */
function enemyShotClass(type?: string): Parameters<typeof gunshot>[0] {
  const def = type ? ENEMIES[type] : undefined;
  if (!def) return 'pistol';
  if (def.robot) return def.static ? 'turret' : 'robot';
  return WEAPONS[def.weapon ?? 'pistol10']?.cls ?? 'pistol';
}
/** on: во что попала пуля — 0 мимо, 1 стена или земля, 2 живое (тело) */
/** Кровь по тому, в кого попали: гули и звери — бурая, люди — тёмно-красная, машины — без крови (искры и пыль) */
function bloodOf(at: THREE.Vector3): string | undefined {
  let best: string | undefined, bd = 1.6;   // ближайший враг к точке попадания
  for (const [, e] of net.enemies) { const v = e.view; if (!v) continue; const d = Math.hypot(v.x - at.x, v.z - at.z); if (d < bd) { bd = d; best = bloodFor(e.type); } }
  return best;
}
export function bloodFor(type?: string): string { const def = type ? ENEMIES[type] : undefined; return def?.robot ? PAL.steel : def?.human ? PAL.blood : PAL.ghoulBlood; }
interface Shot { from: THREE.Vector3; to: THREE.Vector3; hit: boolean; color: string; flash: boolean; on: 0 | 1 | 2; blood?: string }
const queue: Shot[] = [];
/** Поставить трассер в очередь (свой выстрел — сразу, чужие — по событию сервера) */
export function shotFx(from: THREE.Vector3, to: THREE.Vector3, hit: boolean, color = '#ffd27a', flash = true, on: 0 | 1 | 2 = hit ? 1 : 0, blood?: string) { queue.push({ from, to, hit, color, flash, on, blood }); }

const TRACERS = 24, LIGHTS = 2;
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);
const sparkGeo = new THREE.SphereGeometry(0.06, 8, 6);

function Grenades() {
  const [ids, setIds] = useState<number[]>([]);
  useFrame(() => { const now = [...net.nades.keys()]; if (now.length !== ids.length || now.some((id, i) => id !== ids[i])) setIds(now); });
  return <>{ids.map(id => <Grenade key={id} id={id} />)}</>;
}
const nadeGeo = new THREE.SphereGeometry(GRENADE.r * 1.2, 12, 8), nadeMat = new THREE.MeshStandardMaterial({ color: '#3d4a2a', metalness: 0.6, roughness: 0.5 });
function Grenade({ id }: { id: number }) {
  const m = useRef<THREE.Mesh>(null!);
  useFrame(({ clock }) => { const v = net.nades.get(id)?.view; if (v && m.current) { m.current.position.set(v.x, v.y, v.z); m.current.rotation.x = clock.elapsedTime * 9; } });
  return <mesh ref={m} geometry={nadeGeo} material={nadeMat} castShadow />;
}

/** Дуга броска при удержании G и место падения */
function NadeArc() {
  const line = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(180), 3));
    const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: '#ffcf5c', dashSize: 0.25, gapSize: 0.15, transparent: true, opacity: 0.9 })); l.frustumCulled = false; return l; }, []);
  const ring = useRef<THREE.Mesh>(null!);
  useFrame(() => {
    const a = combatUI.arc; line.visible = !!a; ring.current.visible = !!a; if (!a) return;
    const pos = line.geometry.attributes.position as THREE.BufferAttribute; (pos.array as Float32Array).set(a.slice(0, 180));
    pos.needsUpdate = true; line.geometry.setDrawRange(0, a.length / 3); line.computeLineDistances();
    ring.current.position.set(combatUI.arcEnd[0], Math.max(0, combatUI.arcEnd[1] - 0.04), combatUI.arcEnd[2]);
  });
  return <><primitive object={line} /><mesh ref={ring} rotation-x={-Math.PI / 2}><ringGeometry args={[GRENADE.radius - 0.12, GRENADE.radius, 48]} /><meshBasicMaterial color="#e0503a" transparent opacity={0.5} /></mesh></>;
}

/** Взрывы: клубящийся огненный шар с искрами и обломками, дым, вспышка света */
function Booms() {
  const blasts = useMemo(() => makeBlasts(3), []);
  const pool = useMemo(() => Array.from({ length: 2 }, () => {
    const smoke = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), new THREE.MeshStandardMaterial({ color: '#2a2622', transparent: true, depthWrite: false, roughness: 1 })); smoke.raycast = () => {};
    const light = lamp('#ff8a30', 0, 16, 1.6); smoke.visible = false; return { smoke, light, t: 9 };
  }), []);
  const next = useRef(0);
  useEffect(() => net.onFx(f => {
    if (f.k !== 'boom') return;
    const b = pool[next.current++ % pool.length], fl = floorAt(f.x, f.z), y = Math.max(fl + 0.4, f.y); b.t = 0; for (const o of [b.smoke, b.light]) o.position.set(f.x, y, f.z); b.smoke.visible = true; blasts.go(f.x, y, f.z, GRENADE.radius * 0.5, fl);
  }), [pool, blasts]);
  useFrame((_, dt) => {
    blasts.update(dt);
    for (const b of pool) {
      if (b.t > 3) continue; b.t += dt;
      b.smoke.scale.setScalar(0.4 + Math.min(1, b.t / 1.5) * GRENADE.radius * 0.5); b.smoke.position.y += dt * 0.6; (b.smoke.material as THREE.MeshStandardMaterial).opacity = Math.max(0, 0.5 * Math.min(1, b.t * 3) * (1 - b.t / 3));
      b.light.intensity = Math.max(0, 70 * (1 - b.t / 0.5)); if (b.t > 3) b.smoke.visible = false;
    }
  });
  return <><primitive object={blasts.root} />{pool.map((b, i) => <group key={i}><primitive object={b.smoke} /><primitive object={b.light} /></group>)}</>;
}

/** Текстура на холсте: звезда вспышки (лучи) или мягкое пятно (пыль, кровь) — без файлов */
function fxTexture(kind: 'star' | 'puff') {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); if (!x) return null;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(kind === 'star' ? 0.25 : 0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(32, 32, 32, 0, Math.PI * 2); x.fill();
  if (kind === 'star') { x.globalCompositeOperation = 'lighter'; x.strokeStyle = 'rgba(255,255,255,0.8)'; x.lineCap = 'round'; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3, r = i % 2 ? 22 : 30; x.lineWidth = i % 2 ? 3 : 5; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const FLASHES = 6, PUFFS = 32;
interface Puff { s: THREE.Sprite; t: number; life: number; v: THREE.Vector3; grow: number }

export function Effects() {
  // пулы объектов: число источников света не меняется — без перекомпиляции шейдеров
  const tracers = useMemo(() => Array.from({ length: TRACERS }, () => {
    const m = new THREE.Mesh(unitCyl, new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    const s = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.visible = s.visible = false; m.frustumCulled = false;
    return { m, s, t: 0, life: 0 };
  }), []);
  const lights = useMemo(() => Array.from({ length: LIGHTS }, () => ({ l: lamp('#ffb35a', 0, 7, 1.8), t: 0 })), []);
  // вспышка у дула — видна и днём (свет лампы днём не заметен); облачка от попадания: кровь из тела, пыль от стены и земли
  const flashes = useMemo(() => { const map = fxTexture('star'); return Array.from({ length: FLASHES }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: PAL.flash, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); sp.visible = false; sp.renderOrder = 15; return { s: sp, t: 0 }; }); }, []);
  const puffs = useMemo((): Puff[] => { const map = fxTexture('puff'); return Array.from({ length: PUFFS }, () => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); sp.visible = false; return { s: sp, t: 0, life: 0, v: new THREE.Vector3(), grow: 0 }; }); }, []);
  const nextF = useRef(0), nextP = useRef(0);
  const puff = (at: THREE.Vector3, back: THREE.Vector3, color: string, size: number, life: number, up: number) => {
    const p = puffs[nextP.current++ % PUFFS]; p.s.position.copy(at).addScaledVector(back, 0.08); (p.s.material as THREE.SpriteMaterial).color.set(color); (p.s.material as THREE.SpriteMaterial).rotation = Math.random() * 6.3;
    p.s.scale.setScalar(size); p.grow = size * 2.2; p.t = 0; p.life = life; p.s.visible = true;
    p.v.copy(back).multiplyScalar(0.6 + Math.random() * 0.8).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, up, (Math.random() - 0.5) * 0.5));
  };
  const next = useRef(0), nextL = useRef(0);
  useEffect(() => net.onFx(f => {
    if (f.k === 'eshot') { shotFx(new THREE.Vector3(...f.o), new THREE.Vector3(...f.e), f.hit, '#ff6a4a'); hear(enemyShotClass(net.enemies.get(f.eid)?.type), f.o); return; }
    if (f.k !== 'shot' || f.by === net.id) return;
    const o = new THREE.Vector3(...f.o), col = net.roster.get(f.by)?.color;
    const eb = f.hit === 2 ? bloodOf(new THREE.Vector3(...f.e)) : undefined;
    shotFx(o, new THREE.Vector3(...f.e), f.hit > 0, col, true, f.hit === 2 ? 2 : f.hit ? 1 : 0, eb);
    for (const e of f.es ?? []) shotFx(o, new THREE.Vector3(...e), false, col, false);   // остальные дробины
    hear(WEAPONS[f.w ?? 'pistol10']?.cls ?? 'pistol', f.o);
  }), []);
  useFrame((_, dt) => {
    while (queue.length) {
      const q = queue.shift()!;
      const tr = tracers[next.current++ % TRACERS];
      const len = q.from.distanceTo(q.to);
      tr.m.position.copy(q.from); tr.m.lookAt(q.to); tr.m.scale.set(0.012, 0.012, len);
      (tr.m.material as THREE.MeshBasicMaterial).color.set(q.color).lerp(new THREE.Color('#fff2c8'), 0.6);
      tr.m.visible = true; tr.t = 0; tr.life = 0.09;
      tr.s.position.copy(q.to); tr.s.visible = q.hit && q.on !== 2;   // искра — от металла и камня; в тело попадание показывает кровь, а не белый шар на плече
      if (q.flash) { const L = lights[nextL.current++ % LIGHTS]; L.l.position.copy(q.from); L.l.intensity = 6; L.t = 0.06;
        const F = flashes[nextF.current++ % FLASHES]; F.s.position.copy(q.from); F.s.scale.setScalar(0.28 + Math.random() * 0.18); (F.s.material as THREE.SpriteMaterial).rotation = Math.random() * 6.3; (F.s.material as THREE.SpriteMaterial).opacity = 1; F.s.visible = true; F.t = 0; }
      if (q.on) {   // облачко навстречу стрелку: из тела — тёмная кровь (и чуть падает), от стены и земли — пыль (поднимается)
        const back = q.from.clone().sub(q.to).normalize();
        if (q.on === 2) { puff(q.to, back, q.blood ?? PAL.blood, 0.16, 0.35, -0.4); puff(q.to, back, q.blood ?? PAL.blood, 0.1, 0.25, 0.1); }
        else { puff(q.to, back, PAL.sand, 0.14, 0.6, 0.5); if (Math.random() < 0.5) puff(q.to, back, PAL.concrete, 0.09, 0.45, 0.8); }
      }
    }
    for (const F of flashes) if (F.s.visible) { F.t += dt; (F.s.material as THREE.SpriteMaterial).opacity = Math.max(0, 1 - F.t / 0.05); if (F.t > 0.05) F.s.visible = false; }
    for (const p of puffs) if (p.s.visible) {
      p.t += dt; const k = p.t / p.life; if (k >= 1) { p.s.visible = false; continue; }
      p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 4)); p.s.scale.setScalar(p.grow * (0.45 + 0.55 * Math.sqrt(k)));
      (p.s.material as THREE.SpriteMaterial).opacity = (1 - k) * 0.85;
    }
    for (const tr of tracers) {
      if (!tr.m.visible && !tr.s.visible) continue;
      tr.t += dt; const k = 1 - tr.t / tr.life;
      (tr.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, k);
      (tr.s.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - tr.t / 0.15); tr.s.scale.setScalar(1 + tr.t * 3);
      if (tr.t > tr.life) tr.m.visible = false;
      if (tr.t > 0.15) tr.s.visible = false;
    }
    for (const L of lights) { L.t -= dt; if (L.t <= 0) L.l.intensity = 0; }
  });
  return <>{tracers.map((t, i) => <group key={i}><primitive object={t.m} /><primitive object={t.s} /></group>)}{lights.map((L, i) => <primitive key={i} object={L.l} />)}
    {flashes.map((F, i) => <primitive key={`f${i}`} object={F.s} />)}{puffs.map((p, i) => <primitive key={`p${i}`} object={p.s} />)}
    <Grenades /><NadeArc /><Booms /></>;
}
