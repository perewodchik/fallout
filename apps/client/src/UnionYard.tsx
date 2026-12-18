// Люди и мелочи линии Союза: очередь у ворот, следы Юрко, теодолит, менялы Горы Мусора и общие детали мебели. Город — Post3.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { floorAt, levelAt, type Look } from '@db/shared';
import { R03_CLUES, R06_TRAVELERS } from '../../../packages/shared/src/legends/union.ts';
import { net } from './net';
import { Build, Static } from './Vault';
import { Sign } from './Surface';
import { Local, on } from './Points';
import { createCharacter } from './char/character';

const H = Math.PI / 2;
/** Бидон избиркома: жестяной, с крышкой и щелью под фасоль */
export const churn = (o: Local, x: number, z: number, y = 0) => o.cyl('pipe', x, y + 0.26, z, 0.19, 0.52).cyl('pipe', x, y + 0.58, z, 0.19, 0.12, undefined, 0.12).cyl('pipe', x, y + 0.67, z, 0.13, 0.08).box('black', x, y + 0.715, z, 0.14, 0.01, 0.03);
export const sack = (o: Local, x: number, y: number, z: number, r = 0) => o.ball('burlap', x - 0.16, y + 0.17, z, 0.2).ball('burlap', x + 0.16, y + 0.17, z, 0.2).box('burlap', x, y + 0.17, z, 0.46, 0.32, 0.36, [0, r, 0]);
export const chair = (o: Local, x: number, z: number, r = 0) => o.box('wood', x, 0.46, z, 0.44, 0.05, 0.44, [0, r, 0]).box('wood', x - Math.sin(r) * 0.2, 0.76, z - Math.cos(r) * 0.2, 0.44, 0.56, 0.05, [0, r, 0]).box('dark', x, 0.22, z, 0.34, 0.44, 0.34, [0, r, 0]);
export const deskOn = (o: Local, w: number, d: number, y = 0.76) => { o.box('wood', 0, y, 0, w, 0.06, d); for (const a of [-1, 1]) for (const b of [-1, 1]) o.box('wood', a * (w / 2 - 0.08), y / 2, b * (d / 2 - 0.08), 0.08, y, 0.08); return o; };

function makeYard(b: Build) {
  // менялы Горы Мусора: будка с двумя окошками
  for (const [x, z, yaw, m] of [[1357.6, 78.5, -H, 'rust']] as const) { const o = on(b, x, z, yaw); o.box(m, 0, 0.5, 0, 2.2, 1, 0.5).box('wood', 0, 1.03, 0.08, 2.3, 0.06, 0.72).box(m, 0, 2.2, 0, 2.3, 0.35, 0.5).box(m, -1.08, 1.55, 0, 0.1, 1.05, 0.5).box(m, 1.08, 1.55, 0, 0.1, 1.05, 0.5).box(m, 0, 1.55, 0.1, 0.1, 1.05, 0.2);
    for (const s of [-0.54, 0.54]) { for (let i = 0; i < 6; i++) o.cyl('copper', s - 0.4 + i * 0.16, 1.55, 0.14, 0.012, 1.02); o.box('steel', s, 1.08, 0.3, 0.34, 0.03, 0.22); } for (let i = 0; i < 5; i++) o.cyl('copper', -0.54, 1.11 + i * 0.016, 0.3, 0.06, 0.014); o.box('yellow', 0.54, 1.12, 0.3, 0.22, 0.05, 0.12, [0, 0.2, 0]).box('lamp', 0, 2.2, 0.26, 1.9, 0.2, 0.01); }
  // теодолит на поле Гречко
  { const o = on(b, 370, 583.2); for (const a of [0, 2.1, 4.2]) o.cyl('wood', Math.sin(a) * 0.3, 0.64, Math.cos(a) * 0.3, 0.028, 1.4, [-Math.cos(a) * 0.43, 0, Math.sin(a) * 0.43]); o.cyl('copper', 0, 1.34, 0, 0.13, 0.06).box('copper', -0.1, 1.5, 0, 0.03, 0.28, 0.1).box('copper', 0.1, 1.5, 0, 0.03, 0.28, 0.1).cyl('dark', 0, 1.56, 0, 0.05, 0.36, [H, 0, 0], 0.04).cyl('cold', 0, 1.56, 0.19, 0.042, 0.01, [H, 0, 0]); }
}

/** Следы Юрко: отпечатки, ветка, кострище. Видны, пока идёт поиск */
function Tracks() {
  const g = useRef<THREE.Group>(null!);
  const make = useMemo(() => (b: Build) => { for (const c of R03_CLUES) { const o = on(b, c.x, c.z, c.order);
    if (c.id === 'c3_decoy') o.cyl('wood', 0, 0.06, 0, 0.035, 1.1, [0, 0, H]).cyl('wood', 0.3, 0.14, 0.12, 0.02, 0.5, [0.9, 0, 0.7]).cyl('leaf', -0.4, 0.1, 0.1, 0.14, 0.1, undefined, 0.02, 7).cyl('cream', 0.56, 0.06, 0, 0.034, 0.02, [0, 0, H]);
    else if (c.id === 'c5_campfire') { for (let i = 0; i < 8; i++) o.ball('concrete', Math.cos(i * 0.785) * 0.42, 0.07, Math.sin(i * 0.785) * 0.42, 0.11); o.cyl('black', 0, 0.03, 0, 0.34, 0.05); for (let i = 0; i < 3; i++) o.cyl('dark', 0, 0.12, 0, 0.04, 0.6, [H, i * 1.05, 0]); for (let i = 0; i < 7; i++) o.box('wood', 0.75 + i * 0.06, 0.03, 0.1, 0.015, 0.03, 0.2); }
    else for (let i = 0; i < 6; i++) o.box('soil', (i % 2 ? 0.14 : -0.14), 0.012, i * 0.42 - 1, 0.13, 0.02, 0.3, [0, i % 2 ? 0.12 : i === 2 ? -0.5 : -0.12, 0]); } }, []);
  useFrame(() => { const r = net.union?.r03; g.current.visible = !!r?.active && !r.done; });
  return <group ref={g} visible={false}><Static make={make} /></group>;
}

export const look = (sex: 'm' | 'f', skin: string, hair: string, hairColor: string, suit: string, trim: string, more: Partial<Look> = {}): Look => ({ sex, skin, hair, hairColor, beard: false, suit, trim, num: '', height: 1, build: 0.4, dirt: 0.5, ...more } as Look);
const QUEUE: Record<string, Look> = {
  tr_settler: look('m', '#c69678', 'Hair_SimpleParted', '#8b8378', '#6e6442', '#d2b458', { beard: true, build: 0.6 }), tr_smuggler: look('m', '#d8a988', 'Hair_SimpleParted', '#2a2018', '#4a2f3a', '#c9a227', { build: 0.2 }),
  tr_boy16: look('m', '#e0bf9f', 'Hair_SimpleParted', '#8a6a3e', '#5d5648', '#8a7e5c', { height: 0.92, build: 0.05 }), tr_expired: look('m', '#c99a7c', 'Hair_Buzzed', '#3a2a20', '#3a332c', '#8a3a24', { beard: true, build: 0.85, height: 1.05 }), tr_breakout: look('f', '#d8b08c', 'Hair_Long', '#6a5a48', '#6f6a5c', '#55503f', { build: 0.5 }),
};
/** Человек на месте. Грузится, когда игрок близко */
export function Folk({ look, x, z, yaw, anim = 'idle' }: { look: Look; x: number; z: number; yaw: number; anim?: string }) {
  const g = useRef<THREE.Group>(null!), ch = useRef<Awaited<ReturnType<typeof createCharacter>> | null>(null), [near, setNear] = useState(false);
  useEffect(() => {
    if (!near) return; let dead = false;
    void createCharacter({ ...look, outfit: 'work' as const, bracelet: false, weapon: false, anim }).then(c => { if (dead) return c.dispose(); ch.current = c; g.current.add(c.root); });
    return () => { dead = true; if (ch.current) { g.current?.remove(ch.current.root); ch.current.dispose(); ch.current = null; } };
  }, [near, look, anim]);
  useFrame((_, dt) => { const n = levelAt(net.me.x) === 4 && Math.hypot(net.me.x - x, net.me.z - z) < 48; if (n !== near) setNear(n); if (n) ch.current?.update(dt); });
  return <group ref={g} position={[x, floorAt(x, z), z]} rotation-y={yaw} />;
}
/** Очередь у шлагбаума: тот, чьи бумаги сейчас на столе, стоит первым со своей телегой; остальные ждут за ним.
 *  Телега стоит всегда (у неё коробка столкновений в post3.ts), и когда очередь разошлась */
function Queue() {
  const [i, setI] = useState(0), cart = useRef<THREE.Group>(null!);
  useFrame(() => { const r = net.union?.r06, n = r ? (r.done ? 9 : r.travelerIndex) : 0; if (n !== i) setI(n); });
  const make = useMemo(() => (b: Build) => { const o = new Local(b, 0, 0, 0); o.box('wood', 0, 0.8, 0, 2.4, 0.1, 1.4).box('wood', 0, 1.1, 0.68, 2.4, 0.5, 0.06).box('wood', 0, 1.1, -0.68, 2.4, 0.5, 0.06).box('wood', -1.2, 1.1, 0, 0.06, 0.5, 1.4).box('wood', 1.9, 0.7, 0.5, 1.5, 0.07, 0.07, [0, 0, -0.12]).box('wood', 1.9, 0.7, -0.5, 1.5, 0.07, 0.07, [0, 0, -0.12]);
    for (const z of [-0.82, 0.82]) { o.ring('wood', -0.2, 0.55, z, 0.5, 0.05).cyl('steel', -0.2, 0.55, z, 0.09, 0.14, [H, 0, 0]); for (let k = 0; k < 4; k++) o.box('wood', -0.2, 0.55, z, 0.96, 0.05, 0.04, [0, 0, k * Math.PI / 4]); } o.box('hay', -0.1, 1.2, 0, 2, 0.6, 1.2).ball('hay', -0.5, 1.5, 0.1, 0.5).ball('hay', 0.4, 1.46, -0.1, 0.46).box('rust', 0.7, 1.55, 0.2, 0.4, 0.3, 0.4, [0, 0.4, 0]); }, []);
  const rest = R06_TRAVELERS.slice(i, i + 3), y = floorAt(736, 346);
  return <>{rest.map((t, k) => <Folk key={t.id + k} look={QUEUE[t.id] ?? QUEUE.tr_settler} x={739 - k * 1.5 - (k ? 4 : 0)} z={345 + (k % 2) * 0.7} yaw={H} anim={k ? 'idle' : 'talk'} />)}
    <group ref={cart} position={[736, y, 346.2]}><Static make={make} /></group></>;
}

export function UnionYard() {
  return <group name="union-yard"><Static make={makeYard} /><Tracks /><Queue />
    <Sign text="МЕНЯЛЫ" pos={[1357.32, 2.2, 78.5]} rot={-H} w={1.6} color="#3a2a18" bg="#e8c890" />
  </group>;
}
