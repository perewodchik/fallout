// Ограбления: вид. Контора Марты Копейки у «Атом-Ойла», дозор Синдиката, шипы, пикап-приманка, караван «Золотой Телец», сейф.
// Места, столкновения и ход — packages/shared/src/legends/h1.ts, haul.ts; apps/server/src/legends/H1.ts
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { CARS, ENEMIES, ES, H1_AT, H1_BOXES, MARTA, SKIN_TONES, TRAILER1, floorAt, type Look } from '@db/shared';
import { flagOn, lerpAngle, net } from './net';
import { loadGLTF } from './char/character';
import { useCharacter } from './char/useCharacter';
import { CarShell, MAT } from './cars';

import { carModel } from './carModels';
import { Inst, SIT_UP, Sign, type P } from './Surface';
import { Fire } from './Fire';
import { Static, type Build } from './Vault';
import { pic } from './Vault163';
import { PAL } from './style/palette';
import { haulPose } from './haulView';
import { Bank, bankChalk } from './Bank';
import { SiloTop, siloChalk } from './Silo';

const H = Math.PI / 2, noRay = () => {};

// ——— контора Марты: навес, стол, доска, поддон ———
const [MX, MZ] = MARTA.at, [TX, TZ] = MARTA.table, [BX, BZ] = MARTA.board, [DX, DZ] = MARTA.drop, CR = H1_BOXES[2];
const G = (x: number, z: number) => floorAt(x, z);
const DESK: P[] = [[TX, TZ, H, 1.2]], STOOL: P[] = [[MX - 0.9, MZ + 1.1, 0.4]], CAB: P[] = [[MX - 1.4, MZ - 1.35, H]], CRATE: P[] = [[CR.x, CR.z, 0.1, 1.15]], PHONE: P[] = [[TX, TZ - 0.55, H, 1, 0.8]], LAMP: P[] = [[TX - 0.12, TZ + 0.7, -H, 1, 0.8]], CART: P[] = [[DX + 2.4, DZ + 0.6, 0.7]];
const office = (b: Build) => {
  b.dusty = true; const g = G(MX, MZ);
  for (const s of [-1, 1]) for (const t of [-1, 1]) { b.box('wood', MX + s * 1.9, g + 1.15, MZ + t * 1.9, 0.12, 2.7 - (s > 0 ? 0 : 0.35), 0.12); b.cyl('concrete', MX + s * 1.9, g + 0.05, MZ + t * 1.9, 0.2, 0.22); }
  const a = Math.atan2(0.35, 3.8); for (const t of [-1, 1]) b.box('wood', MX, g + 2.34, MZ + t * 1.9, 4.5, 0.1, 0.1, [0, 0, a]); for (const s of [-1, 0, 1]) b.box('wood', MX + s * 1.9, g + 2.42 + s * 0.175, MZ, 0.08, 0.08, 4.5);
  b.box('roofB', MX, g + 2.49, MZ, 4.7, 0.05, 4.7, [0, 0, a]); b.box('wood', MX - 1.96, g + 0.9, MZ, 0.05, 1.5, 3.9);   // задняя стенка от ветра
  b.box('homeLime', TX, g + 0.955, TZ + 0.15, 0.3, 0.02, 0.42, [0, 0.2, 0]).box('homeLime', TX + 0.1, g + 0.975, TZ + 0.12, 0.28, 0.02, 0.4, [0, -0.15, 0]);
  // доска дел на двух ногах
  const q = G(BX, BZ); for (const t of [-1, 1]) { b.box('wood', BX - 0.05, q + 1, BZ + t * 1.05, 0.1, 2.3, 0.1); b.box('wood', BX - 0.42, q + 0.55, BZ + t * 1.05, 0.07, 1.5, 0.07, [0, 0, -0.52]); }
  b.box('wood', BX, q + 1.42, BZ, 0.05, 1.3, 2.2); for (const y of [0.76, 2.08]) b.box('wood', BX + 0.03, q + y, BZ, 0.06, 0.07, 2.28);
  // поддон под сейф
  const d = G(DX, DZ); for (const t of [-0.7, 0, 0.7]) b.box('wood', DX, d + 0.06, DZ + t, 1.7, 0.12, 0.12); for (let i = 0; i < 6; i++) b.box('wood', DX - 0.75 + i * 0.3, d + 0.145, DZ, 0.24, 0.05, 1.7);
};
/** Мел: маршрут каравана и три способа */
function Chalk({ bank, silo }: { bank: boolean; silo: boolean }) {
  const map = useMemo(() => pic(1024, 600, g => {
    if (silo) { siloChalk(g); return; } if (bank) { bankChalk(g); return; }
    g.fillStyle = PAL.chalkboard; g.fillRect(0, 0, 1024, 600); g.strokeStyle = g.fillStyle = PAL.cream; g.lineCap = 'round'; const F = (s: number) => { g.font = `700 ${s}px Oswald, Bahnschrift, sans-serif`; };
    F(58); g.fillText('ЗОЛОТОЙ ТЕЛЕЦ', 40, 78); F(26); g.fillText('касса города, раз в неделю, на запад', 42, 116);
    g.lineWidth = 7; g.beginPath(); g.moveTo(960, 250); g.bezierCurveTo(760, 225, 520, 270, 60, 245); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(610, 250); g.lineTo(585, 370); g.stroke();
    for (const [x, y, t] of [[900, 210, 'Застава'], [560, 408, 'к Гавани'], [70, 212, 'к Броду']] as const) { F(26); g.fillText(t, x, y); }
    g.strokeStyle = g.fillStyle = PAL.mustard; for (const [x, y, n] of [[330, 256, '1'], [470, 258, '2'], [592, 335, '3']] as const) { g.lineWidth = 5; g.beginPath(); g.arc(x, y, 22, 0, 7); g.stroke(); F(30); g.fillText(n, x - 7, y + 11); }
    g.fillStyle = PAL.cream; F(32); ['1  Громко: шипы, бой', '2  Тихо: форма, болтать', '3  Хитро: шашка, позывной'].forEach((t, i) => g.fillText(t, 40, 468 + i * 46)); F(28); g.fillText('Поддон там →', 760, 560); g.fillText('Две вещи из трёх!', 700, 470);
    g.fillStyle = 'rgba(217,204,174,.05)'; for (let i = 0; i < 60; i++) g.fillRect(Math.random() * 1000, Math.random() * 580, 60 + Math.random() * 160, 3 + Math.random() * 10);
  }), [bank, silo]);
  return <mesh position={[BX + 0.032, G(BX, BZ) + 1.42, BZ]} rotation-y={H}><planeGeometry args={[2.1, 1.22]} /><meshStandardMaterial map={map} roughness={0.95} /></mesh>;
}
function Office({ bank, silo }: { bank: boolean; silo: boolean }) {
  return <group name="h1:office"><Static make={office} /><Chalk bank={bank} silo={silo} />
    <Inst name="metal_office_desk" list={DESK} /><Inst name="metal_stool_01" list={STOOL} /><Inst name="drawer_cabinet" list={CAB} /><Inst name="wooden_military_crate" list={CRATE} /><Inst name="desk_lamp_arm_01" list={LAMP} /><Inst name="hand_truck" list={CART} />
    <Sign text="КОПЕЙКА" sub="счета, расчёты, просчёты" pos={[MX + 2.12, G(MX, MZ) + 2.36, MZ]} rot={H} w={2.4} />
  </group>;
}

// ——— дозор на Выставочном шоссе ———
const [, , , , , , , BL1, BL2, TB, TK] = H1_BOXES;
const BLOCKS: P[] = [BL1, BL2].flatMap(b => [-1.45, 0, 1.45].map((d, i): P => [b.x + d, b.z, (i - 1) * 0.04, 0.93])), PCRATE: P[] = [[TB.x, TB.z, 0.05, 1.1]], TRUNK: P[] = [[TK.x, TK.z, H, 1]], PCHAIR: P[] = [[1436.9, 197.2, -2.2]], PBARREL: P[] = [[1437.2, 203.4, 0.4]];
const post = (b: Build) => {
  b.dusty = true; const g = G(1435.4, 198.8); for (const [x, z] of [[1433.8, 198.6], [1437.9, 198.6], [1433.8, 202.4], [1437.9, 202.4]]) b.cyl('steel', x, g + 1.15, z, 0.04, 2.5);
  b.soft = true; b.box('cloth', 1435.85, g + 2.42, 200.5, 4.5, 0.03, 4.2, [0.05, 0, 0]); b.soft = false;
  b.box('yellow', 1431.2, G(1431.2, 194.4) + 0.95, 194.4, 0.1, 0.12, 3.1).box('dark', 1431.2, G(1431.2, 193.1) + 0.5, 193.1, 0.16, 1, 0.16);
};
function Post() { return <group name="h1:post"><Static make={post} /><Inst name="concrete_road_barrier" list={BLOCKS} /><Inst name="old_military_crate" list={PCRATE} /><Inst name="metal_tool_chest" list={TRUNK} /><Inst name="SchoolChair_01" list={PCHAIR} /><Inst name="barrel_03" list={PBARREL} /><Sign text="ДОЗОР «СИЯНИЕ»" sub="обочина платная" pos={[1433.7, G(1433.7, 198.6) + 2.1, 200.5]} rot={-H} w={2.8} /></group>; }

const WAIT: P[] = [[464.4, -249.6, 0.5, 1.1]], BOXES: P[] = [[463.4, -248.6, 0.2, 1], [463.6, -250.7, 1.1, 0.8]];

// ——— шипы, пикап-приманка ———
const spikes = (b: Build) => {
  const [x, z] = H1_AT.spikeRoad; for (let i = 0; i < 26; i++) { const q = z - 4.6 + i * 0.37, g = G(x, q); b.box('dark', x, g + 0.02, q, 0.34, 0.03, 0.34); for (const s of [-1, 1]) b.cyl('steelRound', x + s * 0.09, g + 0.1, q + s * 0.07, 0.026, 0.15, [0, 0, s * 0.3], 0.003, 6); }
};
const SPIKEBOX: P[] = [[H1_AT.spikes[0] + 0.5, H1_AT.spikes[1], H, 0.9]];
const FLAT = { current: 0 };
function Wreck() {
  const [x, z] = H1_AT.wreck, [bx, bz] = H1_AT.beacon, y = G(x, z), gone = !flagOn('h1_go') || flagOn('h1_loose');
  const smoke = useMemo((): [number, number, number, number, number][] => [[bx - 0.9, G(bx - 0.9, bz - 1.2), bz - 1.2, 0.3, 0.5]], [bx, bz]);
  return <group name="h1:wreck"><group position={[x, y - 0.1, z]} rotation={[0.02, 0.12, -0.05]}><CarShell type="farmer" a={PAL.rust} b={PAL.concreteDark} spin={FLAT} /></group>{!gone && plan('trick') && <Fire at={smoke} level={() => 0.6} />}</group>;
}
const plan = (p: string) => flagOn(`h1_plan_${p}`);

// ——— сейф ———
let SAFE: Promise<THREE.Group> | null = null;
/** Сейф из файла, приведён к высоте 0,95 м, низ на нуле */
const safeModel = () => SAFE ??= loadGLTF('props/safe.glb').then(gl => {
  const o = gl.scene.clone(true), w = new THREE.Group(); o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o, true), s = bb.getSize(new THREE.Vector3()), k = 0.95 / s.y, c = bb.getCenter(new THREE.Vector3());
  o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.raycast = noRay; const t = (m.material as THREE.MeshStandardMaterial).clone(); t.color.set(PAL.concrete); t.roughness = 0.6; t.metalness = 0.35; m.material = t; });
  const h = new THREE.Group(); h.add(o); h.scale.setScalar(k); h.position.set(-c.x * k, -bb.min.y * k, -c.z * k); w.add(h); return w;
});
export function SafeBox({ rot = 0 }: { rot?: number }) {
  const [o, set] = useState<THREE.Group | null>(null); useEffect(() => { let on = true; void safeModel().then(m => { if (on) set(m.clone(true)); }).catch(() => {}); return () => { on = false; }; }, []);
  return o ? <group rotation-y={rot}><primitive object={o} /></group> : null;
}
/** Снятый сейф: в руках, в кузове или на земле; потом на поддоне у Марты */
function Loot() {
  const g = useRef<THREE.Group>(null!), yaw = useRef(0);
  useFrame((_, dt) => {
    if (flagOn('h1_home') && flagOn('h2_met')) { g.current.visible = false; return; }   // на поддон теперь встанет золото
    if (flagOn('h1_home')) { g.current.visible = true; g.current.position.set(DX, G(DX, DZ) + 0.17, DZ); g.current.rotation.y = 0.15; return; }
    const p = haulPose('h1_haul'); g.current.visible = !!p; if (!p) return; yaw.current = lerpAngle(yaw.current, p.yaw, Math.min(1, dt * 14)); g.current.position.set(p.x, p.y, p.z); g.current.rotation.y = yaw.current;
  });
  return <group ref={g} name="h1:safe" userData={{ passable: true }}><SafeBox /></group>;
}

// ——— караван ———
const look = (i: number): Look => ({ sex: i % 3 ? 'm' : 'f', skin: SKIN_TONES[(i * 5) % 6], hair: i % 3 ? 'Hair_Buzzed' : 'Hair_BuzzedFemale', hairColor: PAL.scorch, beard: i % 2 === 1, suit: PAL.navy, trim: PAL.mustard, num: '', height: 1, build: 0.6, dirt: 0.3, mood: 'stern' });
const RIDER = { bracelet: false, weapon: false };
/** Человек на сиденье машины: таз — туда, где сиденье (как у пассажиров отряда) */
export function Rider({ i, seat, at, face = 0 }: { i: number; seat: [number, number, number]; at: 'drive' | 'sit'; face?: number }) {
  const [l] = useState(() => look(i)), ch = useCharacter(l, at, RIDER), g = useRef<THREE.Group>(null!), v = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => { if (!ch) return; ch.update(dt); const pv = ch.root.getObjectByName('pelvis'); ch.root.position.set(0, 0, 0); if (pv) { g.current.updateMatrixWorld(true); g.current.worldToLocal(pv.getWorldPosition(v)); ch.root.position.set(-v.x, SIT_UP - v.y, -v.z); } });
  return <group ref={g} position={[seat[0], seat[1] - SIT_UP, seat[2]]} rotation-y={Math.PI + face}>{ch && <primitive object={ch.root} />}</group>;
}
/** Поставить машину сцены по снимку врага; колёса крутятся от пройденного пути */
export function useRoll(id: number, g: RefObject<THREE.Group>, spin: { current: number }) {
  const last = useRef<{ x: number; z: number } | null>(null), yaw = useRef<number | null>(null);
  return (dt: number) => {
    const v = net.enemies.get(id)?.view; if (!v || !g.current) return null; yaw.current = yaw.current === null ? v.yaw : lerpAngle(yaw.current, v.yaw, 1 - Math.exp(-dt * 10));
    const s = Math.sin(yaw.current), c = Math.cos(yaw.current), a = floorAt(v.x + s * 1.4, v.z + c * 1.4), b = floorAt(v.x - s * 1.4, v.z - c * 1.4);
    g.current.position.set(v.x, (a + b) / 2, v.z); g.current.rotation.set(Math.atan2(a - b, 2.8), yaw.current + Math.PI, 0, 'YXZ');
    if (last.current) spin.current += (v.x - last.current.x) * s + (v.z - last.current.z) * c; last.current = { x: v.x, z: v.z }; return v;
  };
}
const RIFLE_AT = new THREE.Vector3(0, 1.62, -0.35);
export function SyndBuggy({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), gun = useRef<THREE.Group>(null!), spin = useRef(0), roll = useRoll(id, g, spin), [hp, setHp] = useState(1), [dead, setDead] = useState(false), [rifle, setRifle] = useState<THREE.Object3D | null>(null);
  useEffect(() => { let on = true; void loadGLTF('weapons/rifle.glb').then(m => { if (!on) return; const o = m.scene.clone(true), w = new THREE.Group(), b = new THREE.Box3().setFromObject(o, true), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = 1.25 / Math.max(s.x, s.y, s.z); o.position.sub(c); const t = new THREE.Group(); t.add(o); t.scale.setScalar(k); if (s.x > s.z) t.rotation.y = H; w.add(t); w.traverse(q => { q.raycast = noRay; }); setRifle(w); }); return () => { on = false; }; }, []);
  useFrame((_, dt) => {
    const v = roll(dt); if (!v) return; if (Math.abs(v.hp - hp) > 0.004) setHp(v.hp); if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead);
    const want = v.state === ES.Chase ? Math.atan2(-(net.me.x - v.x), -(net.me.z - v.z)) - g.current.rotation.y : 0; gun.current.rotation.y = lerpAngle(gun.current.rotation.y, want, Math.min(1, dt * 5)); gun.current.rotation.x = dead ? 0.6 : 0;
  });
  const S = CARS.sand.seats;
  return <group ref={g} name="syndbuggy"><CarShell type="sand" a={PAL.navy} b={PAL.mustard} spin={spin} />
    {!dead && <><Rider i={id} seat={[S[0].x, S[0].hip[0], -S[0].hip[1]]} at="drive" /><Rider i={id + 1} seat={[S[2].x, S[2].hip[0], -S[2].hip[1]]} at="sit" /></>}
    <group ref={gun} position={RIFLE_AT}>{rifle && <primitive object={rifle} />}<mesh material={MAT.rim} position-y={-0.12} raycast={noRay}><cylinderGeometry args={[0.03, 0.04, 0.24, 10]} /></mesh></group>
    {dead && <Fire at={BURN} level={() => 1} />}
    {!dead && hp < 0.999 && <Html position={[0, 2.5, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className="ehp"><b>{ENEMIES.synd_buggy.name}</b><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>}
  </group>;
}
export const BURN: [number, number, number, number, number][] = [[0, 0.7, 0.6, 0.6, 1]];
/** Броня тягача: щиты на окнах, таран, запаска. Оси машины: вперёд — −z */
const armour = (b: Build) => {
  const d = CARS.bus; for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) b.box('rust', s * (d.hw + 0.035), 1.95, -1.7 + i * 1.35, 0.05, 1.02, 1.24).box('dark', s * (d.hw + 0.07), 2.05, -1.7 + i * 1.35, 0.02, 0.1, 0.7); b.box('hazard', s * (d.hw + 0.03), 0.72, 0.3, 0.03, 0.16, 5.6); }
  b.box('steel', 0, 0.75, -d.hl - 0.16, 2.3, 0.5, 0.12); for (const x of [-0.85, 0, 0.85]) b.box('dark', x, 0.8, -d.hl - 0.26, 0.12, 0.72, 0.1); b.box('steel', 0, 0.42, d.hl + 0.25, 0.16, 0.12, 0.6);
};
const trailer = (b: Build) => {   // от середины прицепа; сцепка — к тягачу (−z)
  for (const s of [-1, 1]) { b.box('steel', s * 0.62, 0.62, 0.1, 0.12, 0.16, 3.9).box('steel', s * 0.32, 0.52, -2.45, 0.09, 0.1, 1.45, [0, s * 0.42, 0]); b.box('wood', s * 1.04, 1.08, 0.1, 0.05, 0.3, 3.7).box('dark', s * 1.04, 0.92, -1.6, 0.07, 0.5, 0.08).box('dark', s * 1.04, 0.92, 0.1, 0.07, 0.5, 0.08).box('dark', s * 1.04, 0.92, 1.8, 0.07, 0.5, 0.08); b.box('rust', s * 1.04, 0.62, 0.35, 0.34, 0.05, 1.05); b.sphere('red', s * 0.85, 0.62, 2.06, 0.05); }
  for (let i = 0; i < 13; i++) b.box('wood', 0, 0.74, -1.66 + i * 0.295, 2.1, 0.06, 0.27); b.box('steel', 0, 0.45, -3.12, 0.16, 0.12, 0.3); b.box('dark', 0, 0.36, 0.35, 1.9, 0.08, 0.08);
};
/** Ремни на сейфе, пока он на прицепе */
const straps = (b: Build) => {
  for (const z of [-0.62, 0.62]) b.box('black', 0, 0.97, z * 0.6, 1.02, 0.02, 0.06).box('black', -0.51, 0.49, z * 0.6, 0.02, 0.98, 0.06).box('black', 0.51, 0.49, z * 0.6, 0.02, 0.98, 0.06);
};
export function SyndTruck({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), t = useRef<THREE.Group>(null!), box = useRef<THREE.Group>(null!), spin = useRef(0), roll = useRoll(id, g, spin), axle = useRef<[number, number] | null>(null), wheels = useRef<(THREE.Group | null)[]>([]), W = useMemo(() => carModel('bus').wheel, []);
  useFrame((_, dt) => {
    const v = roll(dt); if (!v) return; const y = g.current.rotation.y + Math.PI, s = Math.sin(y), c = Math.cos(y), hx = v.x - s * 4.25, hz = v.z - c * 4.25, L = TRAILER1.mid - 4.25;
    const a = axle.current ??= [hx - s * L, hz - c * L], dx = hx - a[0], dz = hz - a[1], d = Math.hypot(dx, dz) || 1; a[0] = hx - dx / d * L; a[1] = hz - dz / d * L;
    t.current.position.set(a[0], floorAt(a[0], a[1]), a[1]); t.current.rotation.y = Math.atan2(dx, dz) + Math.PI; box.current.visible = !flagOn('h1_loose'); for (const w of wheels.current) if (w) w.rotation.x = -spin.current / 0.36;
  });
  return <><group ref={g} name="syndtruck"><CarShell type="bus" a={PAL.navy} b={PAL.steel} spin={spin} /><Static make={armour} /><Rider i={2} seat={[CARS.bus.seats[0].x, CARS.bus.seats[0].hip[0], -CARS.bus.seats[0].hip[1]]} at="drive" /></group>
    <group ref={t} name="syndtrailer"><Static make={trailer} /><group ref={box} position={[0, 0.77, 0]}><SafeBox rot={Math.PI} /><Static make={straps} /></group>
      {[-1, 1].map((s, i) => <group key={s} position={[s * 1.04, 0.36, 0.35]} scale={[0.8, 0.8, 0.8]} ref={q => { wheels.current[i] = q; }}><group rotation-y={s < 0 ? Math.PI : 0}><mesh geometry={W.tyre} material={MAT.tyre} castShadow /><mesh geometry={W.metal} material={MAT.rim} /></group></group>)}
    </group></>;
}

/** Всё, что ограбления ставят на поверхности (Level.tsx) */
export function Heists() {
  const [k, setK] = useState(''); const next = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.3; const v = ['h1_unlocked', 'h1_met', 'h1_spikes', 'h1_go', 'h1_loose', 'h1_plan_loud', 'h1_plan_trick', 'h2_met', 'h3_met'].map(f => +flagOn(f)).join(''); if (v !== k) setK(v); });
  const loud = flagOn('h1_plan_loud') && flagOn('h1_go');
  return <><Office bank={flagOn('h2_met')} silo={flagOn('h3_met')} /><Bank /><SiloTop /><Post /><Inst name="wooden_military_crate" list={WAIT} /><Inst name="cardboard_box_01" list={BOXES} /><Wreck /><Loot />{!flagOn('h1_spikes') && <Inst name="metal_toolbox" list={SPIKEBOX} />}{loud && <Static make={spikes} />}</>;
}

