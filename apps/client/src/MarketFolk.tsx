// Люди без имён на своих местах: рынок Горы Мусора, мост Ржавого Брода, бар «Шестерёнка», трибуны Ямы в день кубка.
// Кто где стоит, сидит и ходит — MARKET_FOLK, BRIDGE_FOLK, BAR_GUESTS (packages/shared/src/legends/townlife.ts), YAMA_CROWD (legends/plateau.ts)
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BAR_GUESTS, BRIDGE_AT, BRIDGE_FOLK, MARKET_FOLK, MARKET_Z, PLATEAU, PLATEAU_X0, YAMA_BENCH_SIT, YAMA_CROWD, floorAt, isBetween, levelAt, type Shopper } from '@db/shared';
import { flagOn, net } from './net';
import { useCharacter } from './char/useCharacter';
import { makeHands } from './char/work';
import { wastelandLook } from './SlumStreet';
import { crowdTime } from './Plateau';

const EXTRA_CITY = { bracelet: false, weapon: false, outfit: 'city' as const };
const EXTRA = { bracelet: false, weapon: false, outfit: 'work' as const }, CX = 1322, SHOW = 75, SIT_UP = 0.1;   // таз над доской, м — как у жителей (Surface.tsx)
/** Место на круге в секунду t: по часам долины, поэтому у обоих игроков прохожий в одной точке */
function along(q: Shopper, t: number): [number, number, number] {
  const p = q.loop!, seg = p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(b[0] - a[0], b[1] - a[1]); }), len = seg.reduce((a, b) => a + b, 0);
  let s = ((q.x + q.sp! * t) % len + len) % len, i = 0; while (i < p.length - 1 && s > seg[i]) s -= seg[i++];
  const a = p[i], b = p[(i + 1) % p.length], f = s / seg[i], k = Math.sign(q.sp!); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, Math.atan2((b[0] - a[0]) * k, (b[1] - a[1]) * k)];
}
/** cheer — насколько подняты руки, 0..1 (трибуны после удара) */
export function One({ q, i, cheer, look: own, city }: { q: Shopper; i: number; cheer?: () => number; look?: ReturnType<typeof wastelandLook>; city?: boolean }) {
  const [look] = useState(() => own ?? wastelandLook(40 + i)), ch = useCharacter(look, q.loop ? 'walk' : q.anim, city ? EXTRA_CITY : EXTRA), g = useRef<THREE.Group>(null!), yaw = useRef<number | null>(null);
  const hands = useMemo(() => ch && cheer ? makeHands(ch) : null, [ch, cheer]), at = useMemo(() => new THREE.Vector3(), []), first = useRef(true);
  useFrame((_, dt) => {
    if (!ch) return; ch.update(first.current ? i * 0.7 : dt); first.current = false;   // каждый начинает со своего места клипа: иначе весь ряд дышит в такт
    if (q.sit !== undefined) { const pv = ch.root.getObjectByName('pelvis'); ch.root.position.set(0, 0, 0); if (pv) { g.current.updateMatrixWorld(true); g.current.worldToLocal(pv.getWorldPosition(at)); ch.root.position.set(-at.x, q.sit + SIT_UP - at.y, -at.z); } }
    const w = cheer?.() ?? 0; if (hands && w > 0.02) hands.folk('cheer', performance.now() / 1000 + i * 0.37, w);
    if (!q.loop) return;
    const [x, z, want] = along(q, crowdTime()); g.current.position.set(x, floorAt(x, z), z);
    const d = yaw.current === null ? 9 : Math.atan2(Math.sin(want - yaw.current), Math.cos(want - yaw.current)); yaw.current = Math.abs(d) > 4 ? want : yaw.current! + d * Math.min(1, dt * 6); g.current.rotation.y = yaw.current;   // на углу поворачивает, а не щёлкает
  });
  return <group ref={g} position={[q.x, floorAt(q.x, q.z), q.z]} rotation-y={q.yaw} userData={{ passable: true }}>{ch && <primitive object={ch.root} />}</group>;
}
/** Раз в полсекунды: пора ли людям быть здесь (was — уже здесь) */
export function useHere(test: (was: boolean) => boolean) {
  const [on, setOn] = useState(false), next = useRef(0);
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.5; const v = test(on); if (v !== on) setOn(v); });
  return on;
}
/** Люди живут, только пока игрок рядом и рынок открыт (с 7 до 23); бар закрывается в 2 ночи */
export function MarketFolk() {
  const near = () => levelAt(net.me.x) === 4 && Math.hypot(net.me.x - CX, net.me.z - MARKET_Z) < SHOW;
  const day = useHere(() => near() && !isBetween(net.worldTimeNow(), '23:00', '07:00')), bar = useHere(() => near() && !isBetween(net.worldTimeNow(), '02:00', '10:00'));
  return <>{day && MARKET_FOLK.map((q, i) => <One key={i} q={q} i={i} />)}{bar && BAR_GUESTS.map((q, i) => <One key={`b${i}`} q={q} i={i + 11} />)}</>;
}

/** Мост Ржавого Брода: те же часы, что у рынка */
export function BridgeFolk() {
  const on = useHere(() => levelAt(net.me.x) === 4 && Math.hypot(net.me.x - BRIDGE_AT[0], net.me.z - BRIDGE_AT[1]) < SHOW && !isBetween(net.worldTimeNow(), '23:00', '07:00'));
  return on ? <>{BRIDGE_FOLK.map((q, i) => <One key={i} q={q} i={i + 20} />)}</> : null;
}

const Y = PLATEAU.yama, FANS: Shopper[] = YAMA_CROWD.map(([x, z, yaw]) => ({ x: PLATEAU_X0 + x, z, yaw, anim: 'sit', sit: YAMA_BENCH_SIT }));
/** Трибуны Ямы: народ собирается, когда «Метёлка» собрана, вскакивает руками на каждый удар и расходится, когда отряд ушёл из Ямы */
export function YamaCrowd() {
  const on = useHere(was => Math.hypot(net.me.x - PLATEAU_X0 - Y.x, net.me.z - Y.z) < 60 && (was || !!net.legends.flags.ring_fight || !!flagOn('z06_built') && !flagOn('z06_done')));
  const t = useRef(-1), up = useRef(0), cheer = useMemo(() => () => up.current, []);
  useFrame((_, dt) => {
    if (!net.legends.flags.ring_fight) t.current = -1; else t.current = t.current < 0 ? 0 : t.current + dt; const s = t.current;
    up.current = THREE.MathUtils.damp(up.current, s > 5 && s < 6.8 || s > 10 && s < 11.8 || s > 15 && s < 20 ? 1 : 0, 6, dt);   // удары — RingFight.tsx, HITS
  });
  return on ? <>{FANS.map((q, i) => <One key={i} q={q} i={i} cheer={cheer} />)}</> : null;
}
