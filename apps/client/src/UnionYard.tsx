// Двор Поста № 3: предметы и люди у каждой точки города — стол проверки и очередь у ворот, фотобудка, обменник,
// избирком, хранилище, полевая кухня, архив, вещи жителей, теодолит и следы Юрко. Башни — UnionElevator.tsx, экраны — UnionPanel.tsx
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { floorAt, levelAt, type Look } from '@db/shared';
import { ELEVATOR, R03_CLUES, R06_TRAVELERS } from '../../../packages/shared/src/legends/union.ts';
import { net } from './net';
import { Build, Static } from './Vault';
import { Sign } from './Surface';
import { Local, on } from './Points';
import { createCharacter } from './char/character';

const H = Math.PI / 2;
/** Бидон избиркома: жестяной, с крышкой и щелью под фасоль */
const churn = (o: Local, x: number, z: number, y = 0) => o.cyl('steel', x, y + 0.26, z, 0.19, 0.52).cyl('steel', x, y + 0.58, z, 0.19, 0.12, undefined, 0.12).cyl('steel', x, y + 0.67, z, 0.13, 0.08).box('black', x, y + 0.715, z, 0.14, 0.01, 0.03);
const sack = (o: Local, x: number, y: number, z: number, r = 0) => o.ball('burlap', x - 0.16, y + 0.17, z, 0.2).ball('burlap', x + 0.16, y + 0.17, z, 0.2).box('burlap', x, y + 0.17, z, 0.46, 0.32, 0.36, [0, r, 0]);
const chair = (o: Local, x: number, z: number, r = 0) => o.box('wood', x, 0.46, z, 0.44, 0.05, 0.44, [0, r, 0]).box('wood', x - Math.sin(r) * 0.2, 0.76, z - Math.cos(r) * 0.2, 0.44, 0.56, 0.05, [0, r, 0]).box('dark', x, 0.22, z, 0.34, 0.44, 0.34, [0, r, 0]);
const table = (o: Local, w: number, d: number, y = 0.76) => { o.box('wood', 0, y, 0, w, 0.06, d); for (const a of [-1, 1]) for (const b of [-1, 1]) o.box('wood', a * (w / 2 - 0.08), y / 2, b * (d / 2 - 0.08), 0.08, y, 0.08); return o; };

function makeYard(b: Build) {
  // ворота: стол проверки у будки, лампа, папки, картотека
  { const o = table(on(b, 745.4, 339.1), 1.9, 0.8); o.box('cream', -0.3, 0.805, 0.1, 0.3, 0.03, 0.22, [0, 0.2, 0]).box('teal', 0.15, 0.82, -0.1, 0.32, 0.06, 0.24).box('red', 0.15, 0.87, -0.1, 0.3, 0.04, 0.23, [0, 0.1, 0]).cyl('wood', 0.6, 0.87, 0.14, 0.035, 0.14).cyl('red', 0.6, 0.81, 0.14, 0.06, 0.03)
    .cyl('copper', -0.75, 0.82, -0.15, 0.09, 0.04).cyl('copper', -0.75, 1, -0.15, 0.014, 0.36).cyl('green', -0.72, 1.2, -0.08, 0.14, 0.14, [0.5, 0, 0], 0.05).cyl('amber', -0.72, 1.15, -0.04, 0.1, 0.02, [0.5, 0, 0]); chair(o, 0, -0.5); }
  // доска дел
  { const o = on(b, 751.6, 343.6, -H); for (const x of [-1.25, 1.25]) o.box('wood', x, 1.25, 0, 0.12, 2.5, 0.12); o.box('wood', 0, 1.5, 0, 2.5, 1.5, 0.08).box('rust', 0, 2.42, 0.1, 2.9, 0.06, 0.6, [0.3, 0, 0]);
    for (let i = 0; i < 7; i++) { const x = -0.9 + (i % 4) * 0.6 + (i > 3 ? 0.28 : 0), y = i > 3 ? 1.12 : 1.78; o.box(i % 3 === 1 ? 'yellow' : 'cream', x, y, 0.055, 0.42, 0.52, 0.01, [0, 0, (i % 2 ? 1 : -1) * 0.04]).box('red', x, y + 0.23, 0.07, 0.05, 0.05, 0.02).box('dark', x, y + 0.1, 0.062, 0.3, 0.03, 0.004); } }
  // фотобудка лицом к дороге: корпус, лампы, шторка, табурет, окошко для карточек
  { const [x, z] = ELEVATOR.photobooth, o = on(b, x, z, H); o.box('blue', 0, 1.15, -0.62, 2.1, 2.3, 0.08).box('blue', -1.01, 1.15, 0, 0.08, 2.3, 1.3).box('blue', 1.01, 1.15, 0, 0.08, 2.3, 1.3).box('blue', 0, 2.34, 0, 2.2, 0.1, 1.42).box('blue', 0.62, 1.15, 0.62, 0.82, 2.3, 0.07).box('dark', 0, 0.03, 0, 2.1, 0.06, 1.3)
    .box('yellow', 0, 2.2, 0.68, 2.14, 0.06, 0.04).box('yellow', 0, 2.48, 0.4, 2, 0.3, 0.5).box('lamp', 0, 2.48, 0.66, 1.9, 0.22, 0.02).cyl('steel', -0.4, 0.28, 0, 0.04, 0.5).cyl('red', -0.4, 0.56, 0, 0.2, 0.08).box('black', 0.5, 1.4, 0, 0.5, 0.9, 1).box('cold', 0.24, 1.5, 0, 0.02, 0.3, 0.3)
    .box('steel', 0.62, 0.95, 0.67, 0.3, 0.4, 0.03).box('black', 0.62, 0.95, 0.69, 0.18, 0.28, 0.02); for (let i = 0; i < 6; i++) o.box('red', -0.92 + i * 0.1, 1.55, 0.62, 0.1, 1.25, i % 2 ? 0.03 : 0.08); for (let i = 0; i < 4; i++) o.box('cream', 0.62, 1.5 + i * 0.14, 0.665, 0.16, 0.12, 0.01).box('dark', 0.62, 1.5 + i * 0.14, 0.672, 0.12, 0.08, 0.005); }
  // обменник: будка кассы с двумя окошками; на Горе Мусора — её бедная родственница
  for (const [x, z, yaw, m] of [[754.6, 324.9, 0, 'teal'], [1357.6, 78.5, -H, 'rust']] as const) { const o = on(b, x, z, yaw); o.box(m, 0, 0.5, 0, 2.2, 1, 0.5).box('wood', 0, 1.03, 0.08, 2.3, 0.06, 0.72).box(m, 0, 2.2, 0, 2.3, 0.35, 0.5).box(m, -1.08, 1.55, 0, 0.1, 1.05, 0.5).box(m, 1.08, 1.55, 0, 0.1, 1.05, 0.5).box(m, 0, 1.55, 0.1, 0.1, 1.05, 0.2);
    for (const s of [-0.54, 0.54]) { for (let i = 0; i < 6; i++) o.cyl('copper', s - 0.4 + i * 0.16, 1.55, 0.14, 0.012, 1.02); o.box('steel', s, 1.08, 0.3, 0.34, 0.03, 0.22); } for (let i = 0; i < 5; i++) o.cyl('copper', -0.54, 1.11 + i * 0.016, 0.3, 0.06, 0.014); o.box('yellow', 0.54, 1.12, 0.3, 0.22, 0.05, 0.12, [0, 0.2, 0]).box('lamp', 0, 2.2, 0.26, 1.9, 0.2, 0.01); }
  // избирком: стол с красной скатертью и три бидона
  { const o = table(on(b, 794, 338.6), 2.6, 0.9); o.box('red', 0, 0.8, 0, 2.7, 0.03, 1).box('red', 0, 0.55, 0.5, 2.7, 0.5, 0.02); for (const x of [-0.85, 0, 0.85]) churn(o, x, 0, 0.81); for (const [x, m] of [[-0.85, 'blue'], [0, 'green'], [0.85, 'yellow']] as const) o.box(m, x, 1.1, 0.195, 0.2, 0.16, 0.01); }
  // хранилище казначейства: круглая дверь в стене башни
  { const o = on(b, 783.5, 337.75, -0.6); o.box('concrete', 0, 1.3, -0.1, 2.5, 2.6, 0.5).cyl('dark', 0, 1.3, 0.16, 1.06, 0.12, [H, 0, 0], 1.06, 32).cyl('steel', 0, 1.3, 0.28, 0.94, 0.22, [H, 0, 0], 0.9, 32).ring('copper', 0, 1.3, 0.4, 0.66, 0.035).ring('steel', 0, 1.3, 0.5, 0.3, 0.035).cyl('steel', 0, 1.3, 0.44, 0.08, 0.18, [H, 0, 0]);
    for (let i = 0; i < 3; i++) o.box('steel', 0, 1.3, 0.5, 0.6, 0.045, 0.045, [0, 0, i * Math.PI / 3]); for (let i = 0; i < 12; i++) o.cyl('copper', Math.cos(i * Math.PI / 6) * 0.82, 1.3 + Math.sin(i * Math.PI / 6) * 0.82, 0.4, 0.04, 0.06, [H, 0, 0]); o.box('hazard', 0, 0.04, 0.6, 2.4, 0.02, 0.5); }
  // зерновой лифт: мешки на поддоне
  { const o = on(b, 788.4, 343.4); o.box('wood', 0, 0.07, 0, 1.5, 0.14, 1.1); for (const [x, y, z, r] of [[-0.42, 0.14, -0.25, 0], [0.34, 0.14, -0.22, 0.3], [-0.3, 0.14, 0.28, -0.2], [0.42, 0.14, 0.28, 0.1], [0, 0.46, 0, 0.5]]) sack(o, x, y, z, r); }
  // полевая кухня: котёл на колёсах, труба, миски на столе
  { const o = on(b, 772.2, 347.9, -0.9); o.cyl('green', 0, 0.85, 0, 0.5, 0.75, undefined, 0.55, 24).cyl('steel', 0, 1.25, 0, 0.56, 0.06, undefined, 0.5, 24).box('green', 0, 0.45, 0, 1.4, 0.2, 0.9).cyl('dark', 0.55, 1.5, -0.2, 0.08, 1.5).box('lamp', 0, 0.62, 0.5, 0.3, 0.16, 0.02); for (const x of [-0.75, 0.75]) o.ring('dark', x, 0.36, 0, 0.32, 0.06, [0, H, 0]).cyl('steel', x, 0.36, 0, 0.07, 0.12, [0, 0, H]); }
  { const o = table(on(b, 768.6, 347.4, 0.2), 2, 0.7); for (const x of [-0.7, -0.2, 0.35, 0.8]) o.cyl('steel', x, 0.82, 0.05, 0.1, 0.06, undefined, 0.13); o.box('wood', 0, 0.44, 0.7, 2, 0.06, 0.3).box('wood', -0.8, 0.22, 0.7, 0.08, 0.44, 0.26).box('wood', 0.8, 0.22, 0.7, 0.08, 0.44, 0.26); }
  // стулья делегаций и графин на столе переговоров
  { const o = on(b, 792, 343); for (const x of [-0.9, 0, 0.9]) { chair(o, x, -1.15); chair(o, x, 1.15, Math.PI); } o.box('wood', 0, 0.98, 0, 2.8, 0.07, 1.4).box('wood', -1.1, 0.48, 0, 0.12, 0.96, 1).box('wood', 1.1, 0.48, 0, 0.12, 0.96, 1).box('blue', 0, 1.03, 0, 2.9, 0.03, 1.5).cyl('cold', 0, 1.18, 0, 0.07, 0.26, undefined, 0.04); for (const x of [-0.9, 0, 0.9]) o.box('cream', x, 1.05, 0.4, 0.26, 0.01, 0.36).box('cream', x, 1.05, -0.4, 0.26, 0.01, 0.36); }
  // архив: пюпитр с дневником и стеллаж с делами
  { const o = on(b, 800, 356.4); o.box('wood', 0, 0.55, 0, 0.5, 1.1, 0.4).box('wood', 0, 1.16, 0.05, 0.8, 0.05, 0.56, [0.35, 0, 0]).box('red', 0, 1.2, 0.06, 0.5, 0.03, 0.36, [0.35, 0, 0]).box('cream', 0, 1.225, 0.06, 0.46, 0.03, 0.32, [0.35, 0, 0]); }
  { const o = on(b, 793.4, 356.8); for (const x of [-0.8, 0.8]) o.box('wood', x, 1, 0, 0.06, 2, 0.4); for (let i = 0; i < 5; i++) o.box('wood', 0, 0.1 + i * 0.46, 0, 1.6, 0.04, 0.4); for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) o.box((['cream', 'teal', 'rust', 'sand'] as const)[(i * 5 + j * 3) % 4], -0.68 + j * 0.17, 0.3 + i * 0.46, 0.02, 0.13, 0.34, 0.3, [0, 0, (i + j) % 5 ? 0 : 0.1]); }
  // вещи жителей: сейф, стол капитана, сундук, тайник, стол казначея, мольберт, витрина
  { const o = on(b, 800.8, 338.7); o.box('green', 0, 0.5, 0, 0.8, 1, 0.7).box('dark', 0, 0.5, 0.36, 0.66, 0.86, 0.02).ring('steel', 0.1, 0.55, 0.4, 0.1, 0.018).box('copper', -0.2, 0.55, 0.39, 0.05, 0.2, 0.04); }
  { const o = table(on(b, 771.6, 338.9), 1.5, 0.7); o.box('green', 0.5, 0.4, 0, 0.42, 0.7, 0.62).box('copper', 0.5, 0.5, 0.32, 0.12, 0.03, 0.02).box('cream', -0.3, 0.8, 0, 0.6, 0.01, 0.44, [0, 0.15, 0]).cyl('dark', 0.1, 0.83, -0.2, 0.09, 0.08); }
  { const o = on(b, 769.4, 336.9); o.box('green', 0, 0.25, 0, 1, 0.5, 0.5).box('green', 0, 0.54, 0, 1.04, 0.1, 0.54).box('steel', 0, 0.46, 0.28, 0.12, 0.14, 0.03); }
  { const o = on(b, 804.4, 354.1); o.cyl('rust', 0, 0.45, 0, 0.32, 0.9).ring('dark', 0, 0.3, 0, 0.325, 0.015, [H, 0, 0]).ring('dark', 0, 0.62, 0, 0.325, 0.015, [H, 0, 0]).cyl('wood', 0.06, 0.92, 0.04, 0.34, 0.04, [0.05, 0, 0.08]); }
  { const o = table(on(b, 789.6, 338.7), 1.5, 0.7); o.box('wood', -0.48, 0.4, 0, 0.42, 0.7, 0.62).box('copper', -0.48, 0.5, 0.32, 0.12, 0.03, 0.02).box('dark', 0.2, 0.83, 0, 0.56, 0.06, 0.32); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) o.ball(j === 2 ? 'dark' : 'copper', 0 + i * 0.08, 0.875, -0.1 + j * 0.06 + (i % 2) * 0.02, 0.022); o.box('yellow', -0.4, 0.82, 0, 0.24, 0.08, 0.14); }
  { const o = on(b, 771.4, 356.9, 0.3); for (const x of [-0.35, 0.35]) o.box('wood', x, 0.85, 0.05, 0.05, 1.8, 0.05, [-0.14, 0, x * -0.25]); o.box('wood', 0, 0.8, -0.3, 0.05, 1.7, 0.05, [0.3, 0, 0]).box('cream', 0, 1.2, 0.08, 0.9, 1.1, 0.03, [-0.14, 0, 0]).box('sand', 0, 1.36, 0.11, 0.96, 0.86, 0.03, [-0.14, 0, 0.03]).cyl('red', 0.6, 0.1, 0.3, 0.09, 0.2).cyl('blue', 0.82, 0.1, 0.2, 0.09, 0.2).cyl('yellow', 0.7, 0.1, 0.52, 0.09, 0.2); }
  { const o = on(b, 795.8, 356.9); o.box('wood', 0, 0.42, 0, 0.9, 0.84, 0.55).box('glass', 0, 1.05, 0, 0.84, 0.4, 0.5).box('red', 0, 0.88, 0, 0.6, 0.04, 0.36).box('cream', 0, 0.92, 0, 0.3, 0.05, 0.22); for (const x of [-0.42, 0.42]) for (const z of [-0.25, 0.25]) o.box('copper', x, 1.05, z, 0.025, 0.4, 0.025); }
  // теодолит на поле Гречко
  { const o = on(b, 370, 583.2); for (const a of [0, 2.1, 4.2]) o.cyl('wood', Math.sin(a) * 0.3, 0.64, Math.cos(a) * 0.3, 0.028, 1.4, [-Math.cos(a) * 0.43, 0, Math.sin(a) * 0.43]); o.cyl('copper', 0, 1.34, 0, 0.13, 0.06).box('copper', -0.1, 1.5, 0, 0.03, 0.28, 0.1).box('copper', 0.1, 1.5, 0, 0.03, 0.28, 0.1).cyl('dark', 0, 1.56, 0, 0.05, 0.36, [H, 0, 0], 0.04).cyl('cold', 0, 1.56, 0.19, 0.042, 0.01, [H, 0, 0]); }
  // скамьи площади
  for (const [x, z, r] of [[778, 346.6, 0], [780.5, 339.6, Math.PI], [766.4, 343, H]]) { const o = on(b, x, z, r); o.box('wood', 0, 0.46, 0, 1.8, 0.06, 0.42).box('wood', 0, 0.8, -0.2, 1.8, 0.3, 0.05).box('concrete', -0.7, 0.22, 0, 0.14, 0.44, 0.4).box('concrete', 0.7, 0.22, 0, 0.14, 0.44, 0.4); }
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

const L = (sex: 'm' | 'f', skin: string, hair: string, hairColor: string, suit: string, trim: string, more: Partial<Look> = {}): Look => ({ sex, skin, hair, hairColor, beard: false, suit, trim, num: '', height: 1, build: 0.4, dirt: 0.5, ...more } as Look);
const QUEUE: Record<string, Look> = {
  tr_settler: L('m', '#c69678', 'Hair_SimpleParted', '#8b8378', '#6e6442', '#d2b458', { beard: true, build: 0.6 }), tr_smuggler: L('m', '#d8a988', 'Hair_SimpleParted', '#2a2018', '#4a2f3a', '#c9a227', { build: 0.2 }),
  tr_boy16: L('m', '#e0bf9f', 'Hair_SimpleParted', '#8a6a3e', '#5d5648', '#8a7e5c', { height: 0.92, build: 0.05 }), tr_expired: L('m', '#c99a7c', 'Hair_Buzzed', '#3a2a20', '#3a332c', '#8a3a24', { beard: true, build: 0.85, height: 1.05 }), tr_breakout: L('f', '#d8b08c', 'Hair_Long', '#6a5a48', '#6f6a5c', '#55503f', { build: 0.5 }),
};
/** Человек на месте. Грузится, когда игрок близко */
function Folk({ look, x, z, yaw, anim = 'idle' }: { look: Look; x: number; z: number; yaw: number; anim?: string }) {
  const g = useRef<THREE.Group>(null!), ch = useRef<Awaited<ReturnType<typeof createCharacter>> | null>(null), [near, setNear] = useState(false);
  useEffect(() => {
    if (!near) return; let dead = false;
    void createCharacter({ ...look, bracelet: false, weapon: false, anim }).then(c => { if (dead) return c.dispose(); ch.current = c; g.current.add(c.root); });
    return () => { dead = true; if (ch.current) { g.current?.remove(ch.current.root); ch.current.dispose(); ch.current = null; } };
  }, [near, look, anim]);
  useFrame((_, dt) => { const n = levelAt(net.me.x) === 4 && Math.hypot(net.me.x - x, net.me.z - z) < 48; if (n !== near) setNear(n); if (n) ch.current?.update(dt); });
  return <group ref={g} position={[x, floorAt(x, z), z]} rotation-y={yaw} />;
}
/** Очередь у шлагбаума: тот, чьи бумаги сейчас на столе, стоит первым со своей телегой; остальные ждут за ним */
function Queue() {
  const [i, setI] = useState(0), cart = useRef<THREE.Group>(null!);
  useFrame(() => { const r = net.union?.r06, n = r ? (r.done ? 9 : r.travelerIndex) : 0; if (n !== i) setI(n); });
  const make = useMemo(() => (b: Build) => { const o = new Local(b, 0, 0, 0); o.box('wood', 0, 0.8, 0, 2.4, 0.1, 1.4).box('wood', 0, 1.1, 0.68, 2.4, 0.5, 0.06).box('wood', 0, 1.1, -0.68, 2.4, 0.5, 0.06).box('wood', -1.2, 1.1, 0, 0.06, 0.5, 1.4).box('wood', 1.9, 0.7, 0.5, 1.5, 0.07, 0.07, [0, 0, -0.12]).box('wood', 1.9, 0.7, -0.5, 1.5, 0.07, 0.07, [0, 0, -0.12]);
    for (const z of [-0.82, 0.82]) { o.ring('wood', -0.2, 0.55, z, 0.5, 0.05).cyl('steel', -0.2, 0.55, z, 0.09, 0.14, [H, 0, 0]); for (let k = 0; k < 4; k++) o.box('wood', -0.2, 0.55, z, 0.96, 0.05, 0.04, [0, 0, k * Math.PI / 4]); } o.box('hay', -0.1, 1.2, 0, 2, 0.6, 1.2).ball('hay', -0.5, 1.5, 0.1, 0.5).ball('hay', 0.4, 1.46, -0.1, 0.46).box('rust', 0.7, 1.55, 0.2, 0.4, 0.3, 0.4, [0, 0.4, 0]); }, []);
  const rest = R06_TRAVELERS.slice(i, i + 3), y = floorAt(738.6, 341.6);
  return <>{rest.map((t, k) => <Folk key={t.id + k} look={QUEUE[t.id] ?? QUEUE.tr_settler} x={742 - k * 1.5 - (k ? 4 : 0)} z={340.9 + (k % 2) * 0.9} yaw={H} anim={k ? 'idle' : 'talk'} />)}
    {rest.length > 0 && <group ref={cart} position={[739, y, 341.8]}><Static make={make} /></group>}</>;
}

const CROWD: [Look, number, number, number, string][] = [
  [L('m', '#c69678', 'Hair_Buzzed', '#33261c', '#635c46', '#c9a227', { build: 0.6 }), 768.2, 349, Math.PI, 'idle'], [L('m', '#e0bf9f', 'Hair_Buzzed', '#6a4526', '#635c46', '#c9a227'), 769.2, 349.1, Math.PI * 0.9, 'talk'],
  [L('f', '#d8b08c', 'Hair_Long', '#6a4526', '#5d5648', '#8a7e5c', { dirt: 0.8 }), 752.6, 364.8, 1.2, 'idle'], [L('m', '#b5835f', '', '#555', '#4d4a40', '#6f6a5c', { beard: true, dirt: 0.9 }), 755.4, 365.2, -1.4, 'talk'],
  [L('f', '#c99a7c', 'Hair_Long', '#241d18', '#4d6558', '#e2b548'), 761, 323.2, Math.PI, 'talk'], [L('m', '#d8b08c', 'Hair_SimpleParted', '#8b8378', '#24527a', '#d8b43c', { beard: true }), 778.6, 345.2, 2.6, 'talk'], [L('f', '#e0bf9f', 'Hair_Long', '#8a6a3e', '#7a3320', '#e2b548'), 779.4, 344.2, -0.6, 'idle'],
];
export function UnionYard() {
  return <group name="union-yard"><Static make={makeYard} /><Tracks /><Queue />
    {CROWD.map(([look, x, z, yaw, anim], i) => <Folk key={i} look={look} x={x} z={z} yaw={yaw} anim={anim} />)}
    <Sign text="ДОСКА ДЕЛ" pos={[751.53, 2.14, 343.6]} rot={-H} w={1.3} /><Sign text="ФОТО · ПРОПУСК" pos={[ELEVATOR.photobooth[0] + 0.69, 2.48, ELEVATOR.photobooth[1]]} rot={H} w={1.8} color="#24384a" bg="#f3e3b0" />
    <Sign text="ОБМЕН" pos={[754.6, 2.2, 325.18]} w={1.6} color="#24384a" bg="#f3e3b0" /><Sign text="МЕНЯЛЫ" pos={[1357.32, 2.2, 78.5]} rot={-H} w={1.6} color="#3a2a18" bg="#e8c890" />
    <Sign text="ИЗБИРКОМ" sub="одна фасолина — один голос" pos={[794, 0.55, 339.12]} w={1.9} color="#fff2d0" bg="#8c2f2a" /><Sign text="ПОЛЕВАЯ КУХНЯ" pos={[768.6, 0.5, 347.77]} rot={0.2} w={1.3} />
  </group>;
}
