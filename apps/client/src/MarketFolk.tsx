// Покупатели и прохожие рынка Горы Мусора и моста Ржавого Брода. Кто где стоит и ходит — MARKET_FOLK, BRIDGE_FOLK (packages/shared/src/legends/townlife.ts)
import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRIDGE_AT, BRIDGE_FOLK, MARKET_FOLK, MARKET_Z, floorAt, isBetween, levelAt, type Shopper } from '@db/shared';
import { net } from './net';
import { useCharacter } from './char/useCharacter';
import { wastelandLook } from './SlumStreet';
import { crowdTime } from './Plateau';

const EXTRA = { bracelet: false, weapon: false, outfit: 'work' as const }, MARKET_AT = [1322, MARKET_Z] as const, SHOW = 75;
/** Место на круге в секунду t: по часам долины, поэтому у обоих игроков прохожий в одной точке */
function along(q: Shopper, t: number): [number, number, number] {
  const p = q.loop!, seg = p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }), len = seg.reduce((a, b) => a + b, 0);
  let s = ((q.x + q.sp! * t) % len + len) % len, i = 0; while (i < p.length - 1 && s > seg[i]) s -= seg[i++];
  const a = p[i], b = p[(i + 1) % p.length], f = s / seg[i], k = Math.sign(q.sp!); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2((b[0] - a[0]) * k, (b[1] - a[1]) * k)];
}
function One({ q, i, seed }: { q: Shopper; i: number; seed: number }) {
  const [look] = useState(() => wastelandLook(seed + i)), ch = useCharacter(look, q.loop ? 'walk' : q.anim, EXTRA), g = useRef<THREE.Group>(null!), yaw = useRef<number | null>(null);
  useFrame((_, dt) => {
    if (!ch) return; ch.update(dt); if (!q.loop) return;
    const [x, z, want] = along(q, crowdTime()); g.current.position.set(x, floorAt(x, z), z);
    const d = yaw.current === null ? 9 : Math.atan2(Math.sin(want - yaw.current), Math.cos(want - yaw.current)); yaw.current = Math.abs(d) > 4 ? want : yaw.current! + d * Math.min(1, dt * 6); g.current.rotation.y = yaw.current;   // на углу поворачивает, а не щёлкает
  });
  return <group ref={g} position={[q.x, floorAt(q.x, q.z), q.z]} rotation-y={q.yaw} userData={{ passable: true }}>{ch && <primitive object={ch.root} />}</group>;
}
/** Люди живут, только пока игрок рядом и лавки открыты (с 7 до 23) */
function Crowd({ list, at, seed }: { list: Shopper[]; at: readonly [number, number]; seed: number }) {
  const [on, setOn] = useState(false), next = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.5; const v = levelAt(net.me.x) === 4 && Math.hypot(net.me.x - at[0], net.me.z - at[1]) < SHOW && !isBetween(net.worldTimeNow(), '23:00', '07:00'); if (v !== on) setOn(v); });
  return on ? <>{list.map((q, i) => <One key={i} q={q} i={i} seed={seed} />)}</> : null;
}
export const MarketFolk = () => <Crowd list={MARKET_FOLK} at={MARKET_AT} seed={40} />;
export const BridgeFolk = () => <Crowd list={BRIDGE_FOLK} at={BRIDGE_AT} seed={60} />;
