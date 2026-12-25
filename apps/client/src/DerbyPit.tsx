// «Яма» у «Колеса»: арка въезда, трибуна со зрителями, прожекторы, багги рейдеров. Место и ход — packages/shared/src/legends/derby.ts
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import { CARS, ENEMIES, ES, PIT, PIT_FANS, PIT_POLES, PIT_STAND, floorAt, levelAt, type Shopper } from '@db/shared';
import { flagOn, net } from './net';
import { CarShell } from './cars';
import { BURN, Rider, useRoll } from './Heists';
import { Fire } from './Fire';
import { One, useHere } from './MarketFolk';
import { SKY } from './Sky';
import { Sign } from './Surface';
import { Static, type Build } from './Vault';
import { PAL } from './style/palette';

const H = Math.PI / 2, CX = (PIT.x0 + PIT.x1) / 2, CZ = (PIT.z0 + PIT.z1) / 2, GX = PIT.x1 + 1.5, [G0, G1] = [PIT.gate[0] - 0.4, PIT.gate[1] + 0.4], GM = (G0 + G1) / 2;
const S = PIT_STAND, back = S.z - S.d / 2;
const pit = (b: Build) => {
  b.dusty = true;
  // арка въезда: два столба, балка, раскосы, покрышки у ног
  for (const z of [G0, G1]) { const g = floorAt(GX, z); b.box('rust', GX, g + 2.5, z, 0.34, 5.2, 0.34).box('hazard', GX, g + 0.9, z, 0.36, 0.5, 0.36); b.box('rust', GX, 4.55, z + (z < GM ? 0.55 : -0.55), 0.16, 1.5, 0.16, [z < GM ? 0.8 : -0.8, 0, 0]); }
  b.box('rust', GX, 5.15, GM, 0.34, 0.3, G1 - G0 + 1.2);
  // трибуна: стойки, помост, лавка, спинка, лесенка сбоку
  const g = Math.min(floorAt(S.x - S.w / 2, S.z), floorAt(S.x + S.w / 2, S.z)) - 0.2;
  for (let i = 0; i <= 5; i++) { const x = S.x - S.w / 2 + 0.15 + i * (S.w - 0.3) / 5; for (const z of [back + 0.12, S.z + S.d / 2 - 0.12]) b.box('wood', x, (g + S.deck) / 2, z, 0.14, S.deck - g, 0.14); if (i < 5) b.box('wood', x + (S.w - 0.3) / 10, S.deck * 0.55, S.z + S.d / 2 - 0.1, 0.08, 3.1, 0.06, [0, 0, i % 2 ? 1.18 : -1.18]); b.box('wood', x, S.deck + 0.45, back + 0.12, 0.1, 0.9, 0.1); }
  for (let i = 0; i < 5; i++) b.box('wood', S.x, S.deck - 0.03, back + 0.17 + i * 0.29, S.w, 0.06, 0.26);
  b.box('wood', S.x, S.seat - 0.03, back + 0.42, S.w - 0.3, 0.06, 0.4); for (let i = 0; i < 6; i++) b.box('wood', S.x - S.w / 2 + 0.6 + i * (S.w - 1.2) / 5, (S.deck + S.seat) / 2, back + 0.42, 0.08, S.seat - S.deck, 0.34);
  for (const y of [0.55, 0.85]) b.box('wood', S.x, S.deck + y, back + 0.08, S.w, 0.14, 0.05);
  for (let i = 0; i < 4; i++) b.box('wood', S.x + S.w / 2 + 0.95 - i * 0.24, 0.28 * (i + 1) + g + 0.1, S.z, 0.3, 0.06, 0.8);
  for (const s of [-0.38, 0.38]) b.box('wood', S.x + S.w / 2 + 0.55, S.deck / 2 + g / 2, S.z + s, 1.75, 0.12, 0.06, [0, 0, -0.86]);
  for (const [x, z] of PIT_POLES) { const y = floorAt(x, z), a = Math.atan2(CX - x, CZ - z); b.box('wood', x, y + 2.9, z, 0.18, 6, 0.18).cyl('steel', x + Math.sin(a) * 0.2, y + 5.7, z + Math.cos(a) * 0.2, 0.3, 0.36, [H - 0.45, a, 0], 0.18, 16).cyl('lamp', x + Math.sin(a) * 0.38, y + 5.62, z + Math.cos(a) * 0.38, 0.26, 0.04, [H - 0.45, a, 0], 0.26, 16); }
};
/** Свет прожекторов: ночью, а во время заезда и в сумерки */
function Flood() {
  const l = useRef<THREE.PointLight>(null!);
  useFrame(() => { l.current.intensity = SKY.night * (flagOn('derby_on') ? 60 : 26); });
  return <pointLight ref={l} position={[CX, 7, CZ]} color={PAL.lampStage} intensity={0} distance={46} decay={1.5} />;
}
const FANS: Shopper[] = PIT_FANS.map(x => ({ x: S.x + x, z: back + 0.5, yaw: 0, anim: 'sit', sit: 0 }));
/** Зрители: приходят, когда банда вас признала; руки вверх, когда машина встала */
function Fans() {
  const on = useHere(() => levelAt(net.me.x) === 4 && flagOn('wheel_ally') && !flagOn('kingDead') && Math.hypot(net.me.x - CX, net.me.z - CZ) < 80), up = useRef(0), t = useRef(0), was = useRef(0), cheer = useMemo(() => () => up.current, []);
  useFrame((_, dt) => { const n = Number(net.legends.flags.derby_left ?? 0); if (n !== was.current) { t.current = 2.6; was.current = n; } t.current -= dt; up.current = THREE.MathUtils.damp(up.current, t.current > 0 ? 1 : 0, 6, dt); });
  return on ? <>{FANS.map((q, i) => <group key={i} position-y={S.seat - floorAt(q.x, q.z)}><One q={q} i={i + 60} cheer={cheer} /></group>)}</> : null;
}
export function DerbyPit() {
  return <><Static make={pit} /><Sign text="ЯМА" sub="заехал последним — уехал первым" pos={[GX + 0.24, 4.35, GM]} rot={H} w={4.2} color={PAL.mustard} bg="rgba(20,10,6,.95)" /><Flood /><Fans /></>;
}
const PAINT = [[PAL.coral, PAL.rustDark], [PAL.mustard, PAL.rust], [PAL.teal, PAL.rustDark], [PAL.rust, PAL.cream]];
/** Багги рейдера в Яме */
export function DerbyBuggy({ id }: { id: number }) {
  const g = useRef<THREE.Group>(null!), spin = useRef(0), roll = useRoll(id, g, spin), [hp, setHp] = useState(1), [dead, setDead] = useState(false), seat = CARS.sand.seats[0], [a, b] = PAINT[id % PAINT.length];
  useEffect(() => { spin.current = id; }, [id]);
  useFrame((_, dt) => { const v = roll(dt); if (!v) return; if (Math.abs(v.hp - hp) > 0.004) setHp(v.hp); if ((v.state === ES.Dead) !== dead) setDead(v.state === ES.Dead); });
  return <group ref={g} name="derbybuggy"><CarShell type="sand" a={a} b={b} spin={spin} />{!dead && <Rider i={id} seat={[seat.x, seat.hip[0], -seat.hip[1]]} at="drive" />}{dead && <Fire at={BURN} level={() => 1} />}
    {!dead && hp < 0.999 && <Html position={[0, 2.3, 0]} center distanceFactor={9} pointerEvents="none" zIndexRange={[40, 0]}><div className="ehp"><b>{ENEMIES.derby_buggy.name}</b><i style={{ width: `${Math.max(0, hp) * 100}%` }} /></div></Html>}</group>;
}
