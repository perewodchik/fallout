// Двери домов: створка на петлях сама открывается перед тем, кто подошёл, и закрывается за ним. Прохода не загораживает — это вид и звук,
// столкновений у неё нет. Раздвижные двери форта — Fort.tsx, двери убежищ — Vault*.tsx
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HOUSES, HUTS, halfZ, terrainAt } from '@db/shared';
import { net } from './net';
import { Build, Static, type Mat } from './Vault';
import { sfx } from './sfx';

export interface DoorSpec { x: number; z: number; /** куда смотрит наружу */ out: 'n' | 's' | 'w' | 'e'; w: number; h: number; mat: Mat; iron?: boolean }
const YAW = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
/** Створка шириной w: петли в x = 0 */
const leaf = (d: DoorSpec) => (b: Build) => {
  const { w, h, mat } = d, n = Math.max(3, Math.round(w / 0.28));
  if (d.iron) { b.box(mat, w / 2, h / 2, 0, w, h, 0.07); for (const y of [0.12, h / 2, h - 0.12]) b.box('dark', w / 2, y, 0, w, 0.12, 0.12); b.box('black', w / 2, h * 0.74, 0, w * 0.4, 0.22, 0.1); }
  else { for (let i = 0; i < n; i++) b.box(mat, (i + 0.5) * w / n, h / 2, 0, w / n - 0.012, h, 0.055); for (const s of [-1, 1]) { for (const y of [0.3, h - 0.3]) b.box('wood', w / 2, y, s * 0.04, w - 0.06, 0.15, 0.03); b.box('wood', w / 2, h / 2, s * 0.04, 0.12, Math.hypot(w * 0.8, h - 0.75), 0.028, [0, 0, -Math.atan2(w * 0.8, h - 0.75)]); } }
  for (const y of [0.35, h - 0.35]) b.box('dark', 0.16, y, 0, 0.36, 0.05, 0.13); for (const s of [-1, 1]) b.cyl('copper', w - 0.12, h * 0.47, s * 0.09, 0.035, 0.05, [Math.PI / 2, 0, 0]);
};
export function Door({ d }: { d: DoorSpec }) {
  const g = useRef<THREE.Group>(null!), root = useRef<THREE.Group>(null!), k = useRef(0), side = useRef(1), was = useRef(false), make = useMemo(() => leaf(d), [d]), y = useMemo(() => terrainAt(d.x, d.z), [d]);
  useFrame((_, dt) => {
    const me = net.me, far = Math.hypot(me.x - d.x, me.z - d.z); root.current.visible = far < 90; if (far > 90) return;
    let who: { x: number; z: number } | null = far < 2.3 ? me : null; if (!who) for (const r of net.remotes.values()) if (Math.hypot(r.view.x - d.x, r.view.z - d.z) < 2.3) who = r.view;
    if (!who && far < 40) { const l = net.klod?.view; if (l && Math.hypot(l.x - d.x, l.z - d.z) < 2.3) who = l; }
    const open = !!who; if (open !== was.current) { was.current = open; if (who && k.current < 0.05) { const o = YAW[d.out]; side.current = (who.x - d.x) * Math.sin(o) + (who.z - d.z) * Math.cos(o) > 0 ? -1 : 1; } if (far < 20) sfx(open ? 'open' : 'close', far, 0, 0.5); }
    k.current = THREE.MathUtils.damp(k.current, open ? 1 : 0, 6, dt); g.current.rotation.y = -side.current * k.current * 1.75;   // открывается от себя
  });
  return <group ref={root} position={[d.x, y, d.z]} rotation-y={YAW[d.out]} userData={{ passable: true }}><group position-x={-d.w / 2} ref={g}><Static make={make} /></group></group>;
}
const at = (x: number, z: number, w: number, dd: number, out: DoorSpec['out']) => ({ x: out === 'e' ? x + w / 2 : out === 'w' ? x - w / 2 : x, z: out === 's' ? z + dd / 2 : out === 'n' ? z - dd / 2 : z, out });
const COLORS: Mat[] = ['green', 'red', 'wood', 'blue', 'teal', 'wood'];
/** Где двери не нужны: проём занят своей (форт, гондола, студия) */
const SKIP = /^(f_|z_|v_)/;
export const HOUSE_DOORS: DoorSpec[] = [
  ...HOUSES.map((h, i): DoorSpec => ({ ...at(h.x, h.z, 0, halfZ(h) * 2, h.door), w: 1.74, h: 2.26, mat: COLORS[i % 6] })),
  ...HUTS.filter(h => !SKIP.test(h.id) && h.town !== 'arsenal' && h.town !== 'elevator' && (h.kind === 'hut' || h.kind === 'scrap')).map((h, i): DoorSpec => ({ ...at(h.x, h.z, h.w, h.d, h.door), w: (h.dw ?? 1.8) - 0.06, h: 2.2, mat: h.kind === 'scrap' ? 'rust' : COLORS[(i * 5 + 2) % 6], iron: h.kind === 'scrap' })),
];
export const HouseDoors = () => <>{HOUSE_DOORS.map((d, i) => <Door key={i} d={d} />)}</>;
