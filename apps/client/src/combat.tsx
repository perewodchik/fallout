// Бой на клиенте: гули (интерполяция со снимков сервера), трассеры, вспышки выстрелов, попадания.
import { bodyDt } from './hitStop';
import { makeBlasts } from './Fire';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { PAL } from './style/palette';
import { combatSharedMats, makeHoleMat, makeMuzzleMat, makeSmokeTrailMat, makeTracerMat } from './style/materials';
import { VOLNA_SPEAKERS, volnaCrowd, bodyBase, bodySize, SHEET, floorAt, ES, ENEMIES, WEAPONS, SKIN_TONES, GRENADE, PULSE, type Look, type WeaponClass, faceFor } from '@db/shared';
import { chime, gunshot, sfx } from './sfx';
import { speak, speaking } from './voice';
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
      {ids.map(id => <Shout key={id} id={id} />)}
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
  if (type === 'orderly') return { sex: id % 2 ? 'f' : 'm', skin: SKIN_TONES[1], hair: id % 2 ? 'Hair_SimpleParted' : 'Hair_Buzzed', hairColor: PAL.cream, beard: false, suit: PAL.lampCold, trim: PAL.danger, num: '12', height: 1.04, build: 0.7, dirt: 0 };   // Убежище 12: одинаковые и чистые
  if (type.startsWith('synd')) return { sex: id % 3 ? 'm' : 'f', skin: SKIN_TONES[(id * 5) % 6], hair: id % 3 ? 'Hair_SimpleParted' : 'Hair_Long', hairColor: PAL.scorch, beard: id % 4 === 1, suit: PAL.navy, trim: PAL.mustard, num: '', height: 1.02, build: 0.7, dirt: 0.1 };   // Синдикат: костюм и золотая кайма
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

/** Возглас врага над головой: насторожился, поднял тревогу, ищет; виден и слышен вблизи (Senses.ts на сервере) */
function Shout({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null);
  const [s, set] = useState<{ mood: string; text: string; at: number } | null>(null), type = net.enemies.get(id)?.type ?? '', def = ENEMIES[type];
  useEffect(() => net.onFx(f => {
    if (f.k !== 'shout' || f.eid !== id) return; const v = net.enemies.get(id)?.view; if (!v) return; const d = Math.hypot(v.x - net.me.x, v.z - net.me.z); if (d > 42) return;
    set({ mood: f.mood, text: f.text, at: performance.now() });
    if (def?.human) { if (d < 30 && !speaking.size && f.text) void speak(def.name, f.text); else if (f.mood === 'fight') sfx('manHit', d, 0, 0.6); }
    else if (def?.robot) { chime(f.mood === 'fight' ? 760 : 520, d, 0, 0.8); if (f.mood === 'fight') setTimeout(() => chime(980, d, 0, 0.8), 110); }
    else sfx(def?.model === 'wolf' ? 'bark' : 'growl', d, 0, f.mood === 'fight' ? 1 : 0.6, f.mood === 'fight' ? 1.1 : 0.85);
  }), [id, def]);
  useEffect(() => { if (!s) return; const t = setTimeout(() => set(null), 2200); return () => clearTimeout(t); }, [s]);
  useFrame(() => { const v = net.enemies.get(id)?.view; if (v && g.current) g.current.position.set(v.x, floorAt(v.x, v.z) + bodyBase(def) + bodySize(def)[0] + 0.45, v.z); });
  if (!s || !def) return null;
  return <group ref={g}><Html center pointerEvents="none" zIndexRange={[35, 0]}><div className={`shout ${s.mood}${s.text ? '' : ' sign'}`}>{s.text || (s.mood === 'fight' ? '!' : s.mood === 'home' ? '…' : '?')}</div></Html></group>;
}

function Enemy({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!);
  const type = net.enemies.get(id)?.type ?? 'ghoul', human = !!ENEMIES[type]?.human;
  const look = useMemo((): Look => human ? { ...humanLook(id, type), ...faceFor(type === 'hvat' ? 'hvat' : id), mood: 'stern', gait: (['plain', 'swagger', 'plain', 'tired', 'swagger'] as const)[id % 5] } : ghoulLook(id), [id, type, human]);
  // люди — со своим стволом в руках (обрез, автомат, винтовка…), стрелки-рейдеры — в противогазе; с дубинкой — без ствола
  const extra = useMemo(() => !human ? GHOUL : type === 'raiderb' || type === 'guardb' || type === 'orderly' ? MELEE : { weapon: ENEMIES[type]?.weapon ?? 'pistol10', mask: !!ENEMIES[type]?.mask, bracelet: false, power: ENEMIES[type]?.power }, [human, type]);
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
    if (f.k === 'eshot' && f.eid === id) { shotAt.current = performance.now(); glintUntil.current = 0; ch.recoil(0.8); }
    if (f.k === 'glint' && f.eid === id) { glintUntil.current = performance.now() + f.t * 1000; shotAt.current = performance.now(); }
    if (f.k === 'hit' && f.eid === id && f.kill) {   // чем убили — так и упадёт: пуля толкает слегка, дробь и взрыв отбрасывают
      const v = net.enemies.get(id)?.view, by = f.by === net.room?.sessionId ? net.me : net.remotes.get(f.by)?.view, bm = boomAt && performance.now() - boomAt.at < 250 ? boomAt : null;
      if (v) { const src = bm ?? by, dx = v.x - (src?.x ?? v.x), dz = v.z - (src?.z ?? v.z + 1), d = Math.hypot(dx, dz) || 1, k = bm ? 7 : f.w ? 3.8 : Math.min(4.8, 1.35 + f.dmg / 20);
        lastHit.current = { x: dx / d * k, y: bm ? 4.5 : f.w ? 1.3 : 0.65, z: dz / d * k, part: f.part, at: performance.now() }; }
    }
    if (f.k === 'hit' && f.eid === id && !f.kill) { const v = net.enemies.get(id)?.view, by = f.by === net.room?.sessionId ? net.me : net.remotes.get(f.by)?.view; if (v) { const headK = f.part === 'голова' ? 1.35 : 1; ch.flinch(v.x - (by?.x ?? v.x), v.z - (by?.z ?? v.z + 1), (def.hp >= 300 ? 0.55 : f.w ? 1.25 : 0.95) * headK); } }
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
      ch.update(bodyDt(id, dt)); glint.visible = false; return;
    }
    {   // удар и вздрагивание — слоями поверх ходьбы
      // люди с оружием: стоят — стойка или прицел (стреляли недавно), идут — шаг/трусца; гули — бег
      const aiming = human && performance.now() - shotAt.current < 1500;
      const move = speed.current > 0.4; ch.gait(move); ch.stance(aiming && move ? 'aim' : '');
      const onAir = !!net.mednogorsk?.l10?.live, rest = !!((v.fl ?? 0) & 8) && !move;   // слушатели передачи сидят на земле
      const song = !human && !move && !rest && net.quest.flags.volna_power && (!onAir || volnaCrowd(net.legends.flags).music === 'pen') && VOLNA_SPEAKERS.some(s => (s.id === volnaCrowd(net.legends.flags).music || s.id === 'pen') && Math.hypot(v.x - s.x, v.z - s.z) < 8);   // у играющего динамика гуль танцует
      const clip = rest ? 'sit' : song ? 'dance' : move ? (human && speed.current < 2 ? 'walk' : 'jog') : human ? ((v.fl ?? 0) & 48 ? 'guard' : type === 'raiderb' || type === 'guardb' || type === 'orderly' ? 'guard' : aiming ? 'aim' : 'pistolIdle') : 'idle';
      if (ch.anim !== clip) ch.play(clip, { fade: 0.2 });
      if (song) ch.speed(0.75 + (id % 5) * 0.07);
      if (clip === 'jog') ch.speed(THREE.MathUtils.clamp(speed.current / 3.4, 0.6, 1.3)); if (clip === 'walk') ch.speed(THREE.MathUtils.clamp(speed.current / 1.5, 0.6, 1.4));
    }
    ch.update(bodyDt(id, dt));
    if ((v.fl ?? 0) & 8 && speed.current <= 0.4) { for (const e of ['l', 'r'] as const) { ch.bend(`calf_${e}`, -1.15); ch.bend(`foot_${e}`, 0.5); } ch.bend('spine_01', -0.1); g.current.position.y -= 0.4; if (ch.head) ch.head.rotation.x += Math.sin(performance.now() / 900 + id) * 0.05; }
    // насторожен — подался вперёд, вслушивается; ищет — озирается
    if ((v.fl ?? 0) & 48 && ch.head) { const wary = !!((v.fl ?? 0) & 16), s = Math.sin(performance.now() / (wary ? 700 : 420) + id); ch.bend('spine_01', wary ? 0.14 : 0.08); ch.head.rotation.y += s * (wary ? 0.35 : 0.75); }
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
/** Кровь по тому, в кого попали: гули и звери — бурая, люди — тёмно-красная, машины — без крови (искры и обломки) */
function enemyAt(at: THREE.Vector3) {
  let best: { blood: string; robot: boolean } | undefined, bd = 1.6;
  for (const [, e] of net.enemies) { const v = e.view; if (!v) continue; const d = Math.hypot(v.x - at.x, v.z - at.z); if (d < bd) { bd = d; const def = ENEMIES[e.type]; best = { blood: bloodFor(e.type), robot: !!def?.robot }; } }
  return best;
}
export function bloodFor(type?: string): string { const def = type ? ENEMIES[type] : undefined; return def?.robot ? PAL.steel : def?.human ? PAL.blood : PAL.ghoulBlood; }
export interface ShotOpt {
  cls?: WeaponClass;
  normal?: THREE.Vector3;
  robot?: boolean;
  eject?: THREE.Vector3;
  right?: THREE.Vector3;
  suppressed?: boolean;
}
interface Shot { from: THREE.Vector3; to: THREE.Vector3; hit: boolean; color: string; flash: boolean; on: 0 | 1 | 2; blood?: string; opt?: ShotOpt }
const queue: Shot[] = [];
/** Поставить выстрел в очередь эффектов (свой — сразу, чужие — по событию сервера) */
export function shotFx(from: THREE.Vector3, to: THREE.Vector3, hit: boolean, color: string = PAL.tracer, flash = true, on: 0 | 1 | 2 = hit ? 1 : 0, blood?: string, opt?: ShotOpt) {
  queue.push({ from, to, hit, color, flash, on, blood, opt });
}

/** Цвет следа: у разрядника «Гроза» — молния */
export const tracerOf = (w?: string) => w === 'tesla' ? PAL.neonTeal : PAL.tracer;

/** Профиль трассера и вспышки по классу ствола (STYLE.md §9) */
const SHOT_PROFILE: Record<WeaponClass, { speed: number; streak: number; width: number; flash: number; light: number; smoke: boolean; shell: 'brass' | 'red' | null }> = {
  pistol:   { speed: 145, streak: 4.4,  width: 0.052, flash: 0.34, light: 9,  smoke: false, shell: 'brass' },
  revolver: { speed: 168, streak: 5.8,  width: 0.072, flash: 0.56, light: 13, smoke: true,  shell: null },
  smg:      { speed: 155, streak: 3.6,  width: 0.046, flash: 0.30, light: 8,  smoke: false, shell: 'brass' },
  shotgun:  { speed: 118, streak: 2.5,  width: 0.040, flash: 0.68, light: 15, smoke: true,  shell: 'red' },
  rifle:    { speed: 215, streak: 7.4,  width: 0.066, flash: 0.48, light: 12, smoke: true,  shell: 'brass' },
  sniper:   { speed: 270, streak: 11.5, width: 0.085, flash: 0.62, light: 14, smoke: true,  shell: 'brass' },
};

/** 3 пересекающиеся плоскости вдоль +Z (от 0 — хвост до 1 — нос пули): объёмный светящийся след под любым углом */
function makeCrossRibbon(len = 1, w = 1, centerOffset = 0.5) {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(w, len);
    // uv.y = 1 наверху (нос) → перевернём, чтобы v=0 (нос в текстуре) был на +Z=len
    p.rotateX(-Math.PI / 2);
    p.translate(0, 0, len * centerOffset);
    p.rotateZ((i * Math.PI) / 3);
    parts.push(p);
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g of parts) {
    const pa = g.attributes.position, ua = g.attributes.uv, ia = g.index!;
    for (let k = 0; k < pa.count; k++) { pos.push(pa.getX(k), pa.getY(k), pa.getZ(k)); uv.push(ua.getX(k), 1 - ua.getY(k)); }
    for (let k = 0; k < ia.count; k++) idx.push(ia.getX(k) + base);
    base += pa.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

/** 3D-лепестки дульной вспышки вдоль +Z (видны сбоку от 3-го лица и спереди от 1-го) */
function makeMuzzleGeo() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(1, 0.72);
    // в flameTex корень у x=0, язык к x=1 → повернём плоскость, чтобы +X стал +Z
    p.translate(0.46, 0, 0);
    p.rotateY(-Math.PI / 2);
    p.rotateZ((i * Math.PI) / 3);
    parts.push(p);
  }
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g of parts) {
    const pa = g.attributes.position, ua = g.attributes.uv, ia = g.index!;
    for (let k = 0; k < pa.count; k++) { pos.push(pa.getX(k), pa.getY(k), pa.getZ(k)); uv.push(ua.getX(k), ua.getY(k)); }
    for (let k = 0; k < ia.count; k++) idx.push(ia.getX(k) + base);
    base += pa.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

const TRACERS = 36, TRAILS = 10, LIGHTS = 2, SHELLS = 44, SPARKS = 96, DEBRIS = 64, HOLES = 48;
const tracerGeo = makeCrossRibbon(1, 1, 0.5);
const muzzleGeo = makeMuzzleGeo();
const shellGeo = new THREE.CylinderGeometry(0.0085, 0.009, 0.032, 6).rotateX(Math.PI / 2);
const sparkStreakGeo = new THREE.BoxGeometry(0.011, 0.011, 0.14);
const debrisGeo = new THREE.BoxGeometry(0.022, 0.016, 0.024);
const holeGeo = new THREE.PlaneGeometry(1, 1);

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
  const puffTex = useMemo(() => fxTexture('puff'), []);
  const pool = useMemo(() => Array.from({ length: 2 }, () => {
    // клубы из мягких пятен: гладкая сфера читалась прозрачным куполом
    const mat = new THREE.SpriteMaterial({ map: puffTex, color: PAL.concreteDark, transparent: true, depthWrite: false, opacity: 0 }), smoke = new THREE.Group();
    for (let i = 0; i < 9; i++) { const s = new THREE.Sprite(mat); s.raycast = () => {}; const a = i * 2.4, q = Math.sqrt(i / 9); s.position.set(Math.cos(a) * q * 0.8, (i % 3) * 0.3, Math.sin(a) * q * 0.8); s.scale.setScalar(0.9 + (i % 4) * 0.22); smoke.add(s); }
    const light = lamp('#ff8a30', 0, 16, 1.6); smoke.visible = false; return { smoke, mat, light, t: 9 };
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
      b.smoke.scale.setScalar(0.4 + Math.min(1, b.t / 1.5) * GRENADE.radius * 0.5); b.smoke.position.y += dt * 0.6; b.mat.opacity = Math.max(0, 0.42 * Math.min(1, b.t * 3) * (1 - b.t / 3));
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
const FLASHES = 8, PUFFS = 48;
interface Puff { s: THREE.Sprite; t: number; life: number; v: THREE.Vector3; grow: number; grav: number; alpha: number }
interface TracerSlot {
  m: THREE.Mesh; mat: THREE.MeshBasicMaterial;
  from: THREE.Vector3; dir: THREE.Vector3; len: number;
  speed: number; streak: number; width: number;
  dist: number; active: boolean;
  // отложенное срабатывание попадания в момент долёта пули (для дальних дистанций)
  impactPending: boolean; to: THREE.Vector3; on: 0 | 1 | 2; blood?: string; robot: boolean; normal: THREE.Vector3; cls: WeaponClass;
}
interface TrailSlot { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number; baseOp: number }
interface MuzzleSlot { g: THREE.Group; mat: THREE.MeshBasicMaterial; star: THREE.Sprite; t: number; life: number; baseScale: number }
interface ShellSlot { alive: boolean; t: number; life: number; p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; rv: THREE.Vector3; bounces: number; red: boolean }
interface SparkSlot { alive: boolean; t: number; life: number; p: THREE.Vector3; v: THREE.Vector3; len: number; grav: number }
interface DebrisSlot { alive: boolean; t: number; life: number; p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; rv: THREE.Vector3; s: number }
interface HoleSlot { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; t: number; life: number }

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _s3 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _col = new THREE.Color();

export function Effects() {
  const shared = useMemo(() => combatSharedMats(), []);
  // летящие объёмные трассеры
  const tracers = useMemo((): TracerSlot[] => Array.from({ length: TRACERS }, () => {
    const mat = makeTracerMat(PAL.tracer);
    const m = new THREE.Mesh(tracerGeo, mat);
    m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 14;
    return { m, mat, from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 0, speed: 150, streak: 4, width: 0.05, dist: 0, active: false, impactPending: false, to: new THREE.Vector3(), on: 0, robot: false, normal: new THREE.Vector3(0, 1, 0), cls: 'pistol' };
  }), []);
  // тонкие дымные следы за тяжёлыми пулями (винтовка/снайперка/револьвер)
  const trails = useMemo((): TrailSlot[] => Array.from({ length: TRAILS }, () => {
    const mat = makeSmokeTrailMat();
    const m = new THREE.Mesh(tracerGeo, mat);
    m.visible = false; m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 12;
    return { m, mat, t: 0, life: 0.5, baseOp: 0.25 };
  }), []);
  const lights = useMemo(() => Array.from({ length: LIGHTS }, () => ({ l: lamp(PAL.flash, 0, 9, 1.7), t: 0, max: 10 })), []);
  // 3D-дульные вспышки (лепестки + фронтальная звезда)
  const flashes = useMemo((): MuzzleSlot[] => {
    const starMap = fxTexture('star');
    return Array.from({ length: FLASHES }, () => {
      const mat = makeMuzzleMat();
      const g = new THREE.Group();
      const petals = new THREE.Mesh(muzzleGeo, mat); petals.raycast = () => {}; petals.renderOrder = 16;
      const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: starMap, color: PAL.tracerCore, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      star.renderOrder = 16; star.position.z = 0.05;
      g.add(petals, star); g.visible = false;
      return { g, mat, star, t: 0, life: 0.05, baseScale: 0.4 };
    });
  }, []);
  const puffs = useMemo((): Puff[] => {
    const map = fxTexture('puff');
    return Array.from({ length: PUFFS }, () => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
      sp.visible = false; sp.renderOrder = 13;
      return { s: sp, t: 0, life: 0, v: new THREE.Vector3(), grow: 0, grav: 0, alpha: 0.85 };
    });
  }, []);
  // гильзы (один InstancedMesh на 44 штуки)
  const shellInst = useMemo(() => {
    const im = new THREE.InstancedMesh(shellGeo, shared.brass, SHELLS);
    im.frustumCulled = false; im.raycast = () => {}; im.count = 0;
    const slots: ShellSlot[] = Array.from({ length: SHELLS }, () => ({ alive: false, t: 0, life: 3, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), rv: new THREE.Vector3(), bounces: 0, red: false }));
    return { im, slots };
  }, [shared]);
  // горячие искры попаданий (один InstancedMesh на 96 штук)
  const sparkInst = useMemo(() => {
    const im = new THREE.InstancedMesh(sparkStreakGeo, shared.spark, SPARKS);
    im.frustumCulled = false; im.raycast = () => {}; im.count = 0; im.renderOrder = 15;
    const slots: SparkSlot[] = Array.from({ length: SPARKS }, () => ({ alive: false, t: 0, life: 0.3, p: new THREE.Vector3(), v: new THREE.Vector3(), len: 1, grav: 11 }));
    return { im, slots };
  }, [shared]);
  // капли крови / щепки / металлические осколки роботов (один InstancedMesh на 64 штуки)
  const debrisInst = useMemo(() => {
    const im = new THREE.InstancedMesh(debrisGeo, shared.debris, DEBRIS);
    im.frustumCulled = false; im.raycast = () => {}; im.count = 0;
    const slots: DebrisSlot[] = Array.from({ length: DEBRIS }, () => ({ alive: false, t: 0, life: 0.6, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), rv: new THREE.Vector3(), s: 1 }));
    return { im, slots };
  }, [shared]);
  // пробоины/подпалины на стенах и земле
  const holes = useMemo((): HoleSlot[] => Array.from({ length: HOLES }, () => {
    const mat = makeHoleMat();
    const m = new THREE.Mesh(holeGeo, mat);
    m.visible = false; m.raycast = () => {}; m.renderOrder = 3;
    return { m, mat, t: 0, life: 18 };
  }), []);

  const idx = useRef({ tr: 0, trail: 0, l: 0, f: 0, p: 0, sh: 0, sp: 0, db: 0, h: 0 });
  const puff = (at: THREE.Vector3, dir: THREE.Vector3, color: string, size: number, life: number, up: number, speed = 0.8, grav = 0, alpha = 0.8) => {
    const p = puffs[idx.current.p++ % PUFFS];
    p.s.position.copy(at).addScaledVector(dir, 0.06);
    const sm = p.s.material as THREE.SpriteMaterial;
    sm.color.set(color); sm.rotation = Math.random() * 6.3; sm.opacity = alpha;
    p.s.scale.setScalar(size); p.grow = size * 2.4; p.t = 0; p.life = life; p.grav = grav; p.alpha = alpha; p.s.visible = true;
    p.v.copy(dir).multiplyScalar(speed * (0.6 + Math.random() * 0.8)).add(_v3.set((Math.random() - 0.5) * 0.6, up, (Math.random() - 0.5) * 0.6));
  };
  const spawnSpark = (at: THREE.Vector3, dir: THREE.Vector3, spread: number, speed: number, color: string, life = 0.28) => {
    const k = idx.current.sp++ % SPARKS, s = sparkInst.slots[k];
    s.alive = true; s.t = 0; s.life = life * (0.7 + Math.random() * 0.6); s.p.copy(at); s.grav = 11; s.len = 0.8 + Math.random() * 0.9;
    s.v.copy(dir).add(_v3.set((Math.random() - 0.5) * spread, (Math.random() - 0.25) * spread, (Math.random() - 0.5) * spread)).normalize().multiplyScalar(speed * (0.55 + Math.random() * 0.75));
    sparkInst.im.setColorAt(k, _col.set(color));
    if (sparkInst.im.instanceColor) sparkInst.im.instanceColor.needsUpdate = true;
  };
  const spawnDebris = (at: THREE.Vector3, dir: THREE.Vector3, spread: number, speed: number, color: string, scale = 1, life = 0.55) => {
    const k = idx.current.db++ % DEBRIS, d = debrisInst.slots[k];
    d.alive = true; d.t = 0; d.life = life * (0.7 + Math.random() * 0.6); d.p.copy(at); d.s = scale * (0.65 + Math.random() * 0.7);
    d.v.copy(dir).add(_v3.set((Math.random() - 0.5) * spread, Math.random() * spread * 0.6, (Math.random() - 0.5) * spread)).normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.8));
    d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    d.rv.set((Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18, (Math.random() - 0.5) * 18);
    debrisInst.im.setColorAt(k, _col.set(color));
    if (debrisInst.im.instanceColor) debrisInst.im.instanceColor.needsUpdate = true;
  };
  const spawnShell = (at: THREE.Vector3, right: THREE.Vector3, forward: THREE.Vector3, red: boolean) => {
    const k = idx.current.sh++ % SHELLS, s = shellInst.slots[k];
    s.alive = true; s.t = 0; s.life = 3.2; s.bounces = 0; s.red = red;
    s.p.copy(at);
    s.v.copy(right).multiplyScalar(1.35 + Math.random() * 0.75).addScaledVector(forward, -0.35 - Math.random() * 0.45);
    s.v.y += 1.15 + Math.random() * 0.65;
    s.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    s.rv.set(14 + Math.random() * 14, (Math.random() - 0.5) * 18, 12 + Math.random() * 14);
    shellInst.im.setColorAt(k, _col.set(red ? PAL.shellRed : PAL.brass));
    if (shellInst.im.instanceColor) shellInst.im.instanceColor.needsUpdate = true;
  };
  const triggerImpact = (to: THREE.Vector3, shotDir: THREE.Vector3, on: 0 | 1 | 2, normal: THREE.Vector3, blood: string | undefined, robot: boolean, cls: WeaponClass) => {
    if (!on) return;
    const back = _v1.copy(shotDir).negate();
    const outN = normal.lengthSq() > 0.2 ? _v2.copy(normal).normalize() : back;
    if (on === 2) {
      if (robot) {
        // робот/турель: яркий сноп искр (горячие + электро) и отлетающие обломки металла
        for (let i = 0; i < 10; i++) spawnSpark(to, outN, 1.6, 5.8, i % 3 === 0 ? PAL.sparkElec : PAL.sparkHot, 0.34);
        for (let i = 0; i < 4; i++) spawnDebris(to, outN, 1.5, 4.2, i % 2 ? PAL.steel : PAL.rust, 1.15, 0.75);
        puff(to, outN, PAL.smokeGun, 0.16, 0.42, 0.45, 0.7, 0, 0.65);
      } else {
        // человек/гуль/зверь: брызги крови навстречу + вылет капель по ходу пули
        const col = blood ?? PAL.blood;
        const heavy = cls === 'shotgun' || cls === 'sniper' || cls === 'revolver' ? 1.35 : 1;
        puff(to, back, col, 0.17 * heavy, 0.36, -0.35, 0.9, -2.5, 0.9);
        puff(to, shotDir, col, 0.13 * heavy, 0.32, -0.25, 1.35, -3.2, 0.8);
        const drops = cls === 'shotgun' ? 3 : 5;
        for (let i = 0; i < drops; i++) spawnDebris(to, i < 2 ? back : shotDir, 1.2, 3.8 * heavy, col, 0.65, 0.42);
      }
    } else {
      // стена, пол, камень, металл: веер горячих искр, пыль/крошка и пробоина на поверхности
      const nSparks = cls === 'shotgun' ? 3 : cls === 'rifle' || cls === 'sniper' ? 8 : 6;
      for (let i = 0; i < nSparks; i++) spawnSpark(to, outN, 1.5, 5.2, i === 0 ? PAL.tracerCore : PAL.sparkHot, 0.28);
      for (let i = 0; i < 3; i++) spawnDebris(to, outN, 1.4, 3.2, i % 2 ? PAL.concrete : PAL.sandDark, 0.75, 0.55);
      puff(to, outN, PAL.sand, 0.16, 0.62, 0.45, 0.9, 0.3, 0.72);
      puff(to, outN, PAL.concrete, 0.11, 0.48, 0.75, 0.6, 0.2, 0.55);
      // след пробоины/подпалины, ориентированный по нормали
      const h = holes[idx.current.h++ % HOLES];
      h.m.position.copy(to).addScaledVector(outN, 0.014);
      h.m.quaternion.setFromUnitVectors(_z, outN);
      h.m.rotateZ(Math.random() * Math.PI * 2);
      const sz = (cls === 'sniper' || cls === 'revolver' ? 0.13 : cls === 'shotgun' ? 0.08 : 0.10) * (0.85 + Math.random() * 0.3);
      h.m.scale.setScalar(sz);
      h.t = 0; h.life = 18; h.mat.opacity = 0.9; h.m.visible = true;
    }
  };

  useEffect(() => net.onFx(f => {
    if (f.k === 'eshot') {
      const cls = enemyShotClass(net.enemies.get(f.eid)?.type);
      const mapped: WeaponClass = cls === 'rifle' || cls === 'sniper' || cls === 'shotgun' || cls === 'smg' || cls === 'revolver' ? cls : 'pistol';
      shotFx(new THREE.Vector3(...f.o), new THREE.Vector3(...f.e), f.hit, PAL.enemyTracer, true, f.hit ? 1 : 0, undefined, { cls: mapped });
      hear(cls, f.o);
      return;
    }
    if (f.k !== 'shot' || f.by === net.id) return;
    const o = new THREE.Vector3(...f.o), e0 = new THREE.Vector3(...f.e), col = tracerOf(f.w);
    const cls = WEAPONS[f.w ?? 'pistol10']?.cls ?? 'pistol';
    const info = f.hit === 2 ? enemyAt(e0) : undefined;
    shotFx(o, e0, f.hit > 0, col, true, f.hit === 2 ? 2 : f.hit ? 1 : 0, info?.blood, { cls, robot: info?.robot });
    for (const e of f.es ?? []) shotFx(o, new THREE.Vector3(...e), false, col, false, 0, undefined, { cls });
    hear(cls, f.o);
  }), []);

  useFrame((_, dt) => {
    dt = Math.min(dt, 0.05);
    while (queue.length) {
      const q = queue.shift()!;
      const cls: WeaponClass = q.opt?.cls ?? 'pistol';
      const prof = SHOT_PROFILE[cls];
      const delta = _v1.subVectors(q.to, q.from);
      const len = Math.max(0.05, delta.length());
      const dir = delta.clone().divideScalar(len);
      // 1. Летящий объёмный трассер
      const tr = tracers[idx.current.tr++ % TRACERS];
      tr.from.copy(q.from); tr.dir.copy(dir); tr.len = len;
      tr.speed = prof.speed; tr.streak = Math.min(len, prof.streak); tr.width = prof.width;
      tr.dist = Math.min(len, Math.max(0.35, prof.streak * 0.35));
      tr.active = true; tr.m.visible = true;
      tr.mat.color.set(q.color); tr.mat.opacity = 1;
      tr.to.copy(q.to); tr.on = q.on; tr.blood = q.blood; tr.robot = !!q.opt?.robot; tr.cls = cls;
      if (q.opt?.normal) tr.normal.copy(q.opt.normal); else tr.normal.copy(dir).negate();
      // на ближней дистанции (< 18 м) попадание показываем сразу в кадр выстрела, на дальней — при долёте трассера
      if (len < 18) { tr.impactPending = false; triggerImpact(q.to, dir, q.on, tr.normal, q.blood, tr.robot, cls); }
      else tr.impactPending = q.on > 0;
      // 2. Дымный след в воздухе для винтовки/снайперки/револьвера/главной дробины
      if (q.flash && prof.smoke && len > 1.2) {
        const tl = trails[idx.current.trail++ % TRAILS];
        tl.m.position.copy(q.from); tl.m.lookAt(q.to);
        const w = cls === 'sniper' ? 0.042 : 0.028;
        tl.m.scale.set(w, w, Math.min(len, 45));
        tl.t = 0; tl.life = cls === 'sniper' ? 0.75 : 0.42; tl.baseOp = cls === 'sniper' ? 0.32 : 0.2;
        tl.mat.opacity = tl.baseOp; tl.m.visible = true;
      }
      // 3. 3D-дульная вспышка + свет + пороховой дымок + гильза
      if (q.flash) {
        const sup = !!q.opt?.suppressed;
        const L = lights[idx.current.l++ % LIGHTS];
        L.l.position.copy(q.from); L.max = sup ? 2.5 : prof.light; L.l.intensity = L.max; L.t = sup ? 0.025 : 0.05;
        const F = flashes[idx.current.f++ % FLASHES];
        F.g.position.copy(q.from); F.g.lookAt(q.to); F.g.rotateZ(Math.random() * Math.PI * 2);
        F.baseScale = (sup ? 0.14 : prof.flash) * (0.85 + Math.random() * 0.3);
        F.g.scale.setScalar(F.baseScale); F.mat.opacity = 1;
        (F.star.material as THREE.SpriteMaterial).opacity = sup ? 0.4 : 1;
        F.star.scale.setScalar(0.55 + Math.random() * 0.25);
        F.t = 0; F.life = sup ? 0.03 : 0.052; F.g.visible = true;
        // короткий пороховой дымок из ствола
        puff(q.from, dir, PAL.smokeGun, sup ? 0.07 : 0.11 + prof.flash * 0.12, 0.48, 0.55, 0.9, 0.35, sup ? 0.25 : 0.42);
        if (cls === 'shotgun' || cls === 'revolver') puff(q.from, dir, PAL.smokeGun, 0.22, 0.65, 0.35, 1.3, 0.25, 0.45);
        // летящая гильза (у револьвера гильзы остаются в барабане)
        if (prof.shell) {
          const right = q.opt?.right ? _v2.copy(q.opt.right) : _v2.crossVectors(dir, _up).normalize();
          if (right.lengthSq() < 0.01) right.set(1, 0, 0);
          const eject = q.opt?.eject ? _v3.copy(q.opt.eject) : _v3.copy(q.from).addScaledVector(dir, -0.22).addScaledVector(right, 0.05);
          spawnShell(eject, right, dir, prof.shell === 'red');
        }
      }
    }

    // обновление летящих трассеров
    for (const tr of tracers) {
      if (!tr.active) continue;
      tr.dist += tr.speed * dt;
      const head = Math.min(tr.len, tr.dist);
      const tail = Math.max(0, tr.dist - tr.streak);
      if (tr.impactPending && tr.dist >= tr.len) {
        tr.impactPending = false;
        triggerImpact(tr.to, tr.dir, tr.on, tr.normal, tr.blood, tr.robot, tr.cls);
      }
      const seg = head - tail;
      if (seg <= 0.02 || tail >= tr.len) { tr.active = false; tr.m.visible = false; continue; }
      tr.m.position.copy(tr.from).addScaledVector(tr.dir, tail);
      tr.m.lookAt(_v1.copy(tr.from).addScaledVector(tr.dir, head));
      const fade = Math.min(1, seg / Math.max(0.4, tr.streak * 0.45));
      tr.m.scale.set(tr.width, tr.width, seg);
      tr.mat.opacity = fade;
    }
    // дымные следы
    for (const tl of trails) {
      if (!tl.m.visible) continue;
      tl.t += dt; const k = tl.t / tl.life;
      if (k >= 1) { tl.m.visible = false; continue; }
      tl.mat.opacity = tl.baseOp * (1 - k) * (1 - k);
      const w = tl.m.scale.x + dt * 0.09;
      tl.m.scale.set(w, w, tl.m.scale.z);
    }
    // 3D-дульные вспышки
    for (const F of flashes) {
      if (!F.g.visible) continue;
      F.t += dt; const k = F.t / F.life;
      if (k >= 1) { F.g.visible = false; continue; }
      const op = 1 - k * k;
      F.mat.opacity = op; (F.star.material as THREE.SpriteMaterial).opacity = op;
      F.g.scale.setScalar(F.baseScale * (1 + k * 0.35));
    }
    // дым и облачка попаданий
    for (const p of puffs) {
      if (!p.s.visible) continue;
      p.t += dt; const k = p.t / p.life;
      if (k >= 1) { p.s.visible = false; continue; }
      p.v.y += p.grav * dt;
      p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 3.8));
      p.s.scale.setScalar(p.grow * (0.4 + 0.6 * Math.sqrt(k)));
      (p.s.material as THREE.SpriteMaterial).opacity = (1 - k) * p.alpha;
    }
    // пробоины на стенах и земле
    for (const h of holes) {
      if (!h.m.visible) continue;
      h.t += dt;
      if (h.t >= h.life) { h.m.visible = false; continue; }
      if (h.t > h.life - 4) h.mat.opacity = 0.9 * (h.life - h.t) / 4;
    }
    // латунные гильзы (InstancedMesh)
    let shCount = 0;
    for (let i = 0; i < SHELLS; i++) {
      const s = shellInst.slots[i];
      if (!s.alive) { _m4.makeScale(0, 0, 0); shellInst.im.setMatrixAt(i, _m4); continue; }
      s.t += dt;
      if (s.t >= s.life) { s.alive = false; _m4.makeScale(0, 0, 0); shellInst.im.setMatrixAt(i, _m4); continue; }
      if (s.bounces < 3) {
        s.v.y -= 9.8 * dt;
        s.p.addScaledVector(s.v, dt);
        s.r.x += s.rv.x * dt; s.r.y += s.rv.y * dt; s.r.z += s.rv.z * dt;
        const fl = floorAt(s.p.x, s.p.z) + 0.012;
        if (s.p.y < fl) {
          s.p.y = fl; s.bounces++;
          s.v.y = Math.abs(s.v.y) * 0.38; s.v.x *= 0.55; s.v.z *= 0.55; s.rv.multiplyScalar(0.5);
          if (s.bounces >= 3 || s.v.y < 0.25) { s.bounces = 3; s.r.x = Math.PI / 2; s.r.z = 0; }
        }
      }
      const fade = s.t > s.life - 0.6 ? Math.max(0.01, (s.life - s.t) / 0.6) : 1;
      const sx = (s.red ? 1.45 : 1) * fade, sz = (s.red ? 1.6 : 1) * fade;
      _q.setFromEuler(s.r); _m4.compose(s.p, _q, _s3.set(sx, sx, sz));
      shellInst.im.setMatrixAt(i, _m4); shCount = i + 1;
    }
    shellInst.im.count = shCount; if (shCount > 0) shellInst.im.instanceMatrix.needsUpdate = true;
    // горячие искры (InstancedMesh, вытянуты вдоль вектора скорости)
    let spCount = 0;
    for (let i = 0; i < SPARKS; i++) {
      const s = sparkInst.slots[i];
      if (!s.alive) { _m4.makeScale(0, 0, 0); sparkInst.im.setMatrixAt(i, _m4); continue; }
      s.t += dt;
      if (s.t >= s.life) { s.alive = false; _m4.makeScale(0, 0, 0); sparkInst.im.setMatrixAt(i, _m4); continue; }
      s.v.y -= s.grav * dt; s.p.addScaledVector(s.v, dt); s.v.multiplyScalar(Math.exp(-dt * 2.5));
      const fl = floorAt(s.p.x, s.p.z) + 0.01;
      if (s.p.y < fl) { s.p.y = fl; s.v.y = Math.abs(s.v.y) * 0.45; s.v.x *= 0.7; s.v.z *= 0.7; }
      const k = 1 - s.t / s.life, spd = s.v.length();
      if (spd > 0.05) _q.setFromUnitVectors(_z, _v1.copy(s.v).divideScalar(spd)); else _q.identity();
      _m4.compose(s.p, _q, _s3.set(k * 0.85, k * 0.85, s.len * k * Math.min(2.2, 0.4 + spd * 0.3)));
      sparkInst.im.setMatrixAt(i, _m4); spCount = i + 1;
    }
    sparkInst.im.count = spCount; if (spCount > 0) sparkInst.im.instanceMatrix.needsUpdate = true;
    // капли крови / щепки / обломки роботов
    let dbCount = 0;
    for (let i = 0; i < DEBRIS; i++) {
      const d = debrisInst.slots[i];
      if (!d.alive) { _m4.makeScale(0, 0, 0); debrisInst.im.setMatrixAt(i, _m4); continue; }
      d.t += dt;
      if (d.t >= d.life) { d.alive = false; _m4.makeScale(0, 0, 0); debrisInst.im.setMatrixAt(i, _m4); continue; }
      d.v.y -= 10.5 * dt; d.p.addScaledVector(d.v, dt);
      d.r.x += d.rv.x * dt; d.r.y += d.rv.y * dt; d.r.z += d.rv.z * dt;
      const fl = floorAt(d.p.x, d.p.z) + 0.01;
      if (d.p.y < fl) { d.p.y = fl; d.v.y = Math.abs(d.v.y) * 0.25; d.v.x *= 0.45; d.v.z *= 0.45; }
      const k = Math.min(1, (d.life - d.t) / 0.18);
      _q.setFromEuler(d.r); _m4.compose(d.p, _q, _s3.setScalar(d.s * k));
      debrisInst.im.setMatrixAt(i, _m4); dbCount = i + 1;
    }
    debrisInst.im.count = dbCount; if (dbCount > 0) debrisInst.im.instanceMatrix.needsUpdate = true;
    // точечные вспышки света
    for (const L of lights) {
      if (L.t > 0) { L.t -= dt; L.l.intensity = L.t > 0 ? L.max * (L.t / 0.05) : 0; }
      else if (L.l.intensity !== 0) L.l.intensity = 0;
    }
  });
  return <>
    {tracers.map((t, i) => <primitive key={`tr${i}`} object={t.m} />)}
    {trails.map((t, i) => <primitive key={`tl${i}`} object={t.m} />)}
    {lights.map((L, i) => <primitive key={`l${i}`} object={L.l} />)}
    {flashes.map((F, i) => <primitive key={`f${i}`} object={F.g} />)}
    {puffs.map((p, i) => <primitive key={`p${i}`} object={p.s} />)}
    {holes.map((h, i) => <primitive key={`h${i}`} object={h.m} />)}
    <primitive object={shellInst.im} /><primitive object={sparkInst.im} /><primitive object={debrisInst.im} />
    <Grenades /><NadeArc /><Booms />
  </>;
}
