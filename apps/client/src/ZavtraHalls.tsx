// Залы города «Прогресс» внутри (уровень 10): «Космос», автоматы, бар «Сто грамм», вестибюль Шпиля, театр «Аврора».
// Стены, мебель и точки E — packages/shared/src/legends/halls.ts; столы открывают окно игры (ZavtraPanel). Рисуется только тот зал, где вы стоите.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BAR_VAULT, HALLS, HALL_BOXES, HALL_DOORS, HALL_DWELLERS, HALL_FURN, HALL_GUESTS, HALL_LIST, NPCS, SEKACH_CHAIR_R, SEKACH_SEATS, SHOW_TIME, hallAt, isBetween, type Hall, type HallFurn, type HallGuest, type HallId } from '@db/shared';
import { net, flagOn } from './net';
import { PAL } from './style/palette';
import { sfx } from './sfx';
import { lampOf } from './lights';
import { Build, M, Static, Stencil, wall, type Mat, type Style } from './Vault';
import { Local, on } from './Points';
import { SNpc, npcLook } from './Surface';
import { pic } from './Vault163';
import { CasePlate, SunHall } from './M11Hall';
import { piano } from './Rustford';
import { CasinoBot } from './CasinoBots';
import { CasinoGames } from './CasinoGames';
import { CosmosShow } from './CosmosShow';
import { LUX_WALLS, LuxWalls, OWN_FURN, OWN_SHELL, SpireRoom } from './SpireHalls';
import { GardenGlass, HallPosters, OrdersBook, PrompterBook } from './HallDressing';
import { createCharacter, type Character } from './char/character';

const noRay = () => {}, Q = Math.PI / 2, PI = Math.PI, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
const hash = (a: number, b: number) => { const s = Math.sin(a * 91.7 + b * 47.3) * 43758.5; return s - Math.floor(s); };
const STYLE: Record<HallId, Style> = {
  cosmos: { h: 8, low: 'navy', up: 'navy', rib: 5, dado: 1.1, door: 3 }, slots: { h: 6, low: 'green', up: 'tech', rib: 4, dado: 1.3, door: 3 }, bar: { h: 7.2, low: 'concrete', up: 'concrete', rib: 4, dado: 1, door: 2.6 },
  spire: { h: 13, low: 'marble', up: 'cream', rib: 6.2, dado: 2.2, door: 4 }, aurora: { h: 9, low: 'velvet', up: 'cream', rib: 5, dado: 1.6, door: 3.2 },
  sun: { h: 7, low: 'steel', up: 'tech', rib: 4, dado: 1.3, door: 3 },
  orbita: { h: 5, low: 'wood', up: 'cream', rib: 4, dado: 1.1, door: 2.6 }, apt58: { h: 3.2, low: 'wood', up: 'cream', rib: 4, dado: 0.9, door: 2.2 },
  clinic: { h: 5, low: 'tile', up: 'white', rib: 4, dado: 1.4, door: 3 }, tseh: { h: 6, low: 'mintOut', up: 'limeOut', rib: 4, dado: 1.2, door: 3 },
  house7: { h: 3.4, low: 'teal', up: 'cream', rib: 4, dado: 1, door: 2.2 }, shack: { h: 2.6, low: 'rust', up: 'woodOut', rib: 3, dado: 0.8, door: 2 },
  podkova: { h: 3.2, low: 'kafelGrime', up: 'crust', rib: 3, dado: 1.2, door: 2.2 },
};
const FLOOR: Record<HallId, [Mat, number]> = { cosmos: ['carpetB', 3], slots: ['checker', 2], bar: ['concrete', 3], spire: ['marble', 2.4], aurora: ['carpetR', 3], sun: ['floorTech', 2],
  orbita: ['carpetR', 3], apt58: ['wood', 2], clinic: ['tile', 2], tseh: ['concrete', 3], house7: ['marble', 2.4], shack: ['woodOut', 2], podkova: ['lino', 2] };
const CEIL: Partial<Record<HallId, Mat>> = { bar: 'concrete', tseh: 'concrete', shack: 'rust', orbita: 'navy', apt58: 'cream', house7: 'cream', podkova: 'crust' };
const show = () => isBetween(net.worldTimeNow(), ...SHOW_TIME);

// ——— мебель ———
const CHIPS: Mat[] = ['red', 'lampB', 'gold', 'green', 'white'];
const chips = (o: Local, x: number, y: number, z: number, k: number) => { for (let i = 0; i < 3; i++) o.cyl(CHIPS[(k + i) % 5], x + i * 0.09, y + 0.02 + hash(k, i) * 0.03, z, 0.036, 0.04 + hash(k, i) * 0.07); };
const cards = (o: Local, x: number, y: number, z: number, n: number) => { for (let i = 0; i < n; i++) o.box('white', x + i * 0.1, y + 0.006 + i * 0.002, z, 0.085, 0.004, 0.13, [0, -0.1 + i * 0.1, 0]); };
const stool = (o: Local, x: number, z: number) => o.cyl('steel', x, 0.36, z, 0.03, 0.7).cyl('steel', x, 0.02, z, 0.2, 0.04).cyl('velvet', x, 0.74, z, 0.2, 0.1).cyl('gold', x, 0.7, z, 0.205, 0.03);
const chair = (o: Local, x: number, z: number, yaw: number) => { const c = Math.cos(yaw), s = Math.sin(yaw), b = (m: Mat, lx: number, y: number, lz: number, w: number, h: number, d: number) => o.box(m, x + lx * c + lz * s, y, z - lx * s + lz * c, w, h, d, [0, yaw, 0]); b('velvet', 0, 0.46, 0, 0.5, 0.1, 0.5); b('velvet', 0, 0.85, -0.23, 0.5, 0.7, 0.07); for (const q of [-0.2, 0.2]) for (const r of [-0.2, 0.2]) b('wood', q, 0.22, r, 0.05, 0.44, 0.05); };
/** «Однорукий бандит»: o смотрит на игрока (z+) */
function slot(o: Local, k: number) {
  const body = (['red', 'navy', 'emerald', 'velvet'] as Mat[])[k % 4];
  o.box('dark', 0, 0.08, 0, 0.82, 0.16, 0.8).box(body, 0, 0.55, 0, 0.8, 0.8, 0.76).box(body, 0, 1.3, -0.12, 0.8, 0.75, 0.52).box('gold', 0, 0.96, 0.2, 0.84, 0.05, 0.42, [0.35, 0, 0]).box(body, 0, 1.83, -0.1, 0.84, 0.32, 0.5).box(k % 2 ? 'lampP' : 'amber', 0, 1.83, 0.16, 0.7, 0.2, 0.02);
  // окно барабанов: рамка; сами барабаны, рычаг и маячок живые — CasinoGames.tsx (SlotReels)
  for (const y of [1.17, 1.51]) o.box('black', 0, y, 0.15, 0.66, 0.05, 0.03); for (const x of [-0.1, 0.1]) o.box('black', x, 1.34, 0.15, 0.025, 0.34, 0.03);
  for (const s of [-1, 1]) o.box('gold', s * 0.315, 1.34, 0.15, 0.03, 0.4, 0.03); o.box('lampB', 0, 0.62, 0.385, 0.6, 0.04, 0.01).box('steel', 0, 0.36, 0.42, 0.5, 0.06, 0.14).cyl('steel', 0.43, 1.02, 0, 0.05, 0.08, [0, 0, Q]);
}
function bottles(o: Local, w: number, y: number, z: number, k: number) { for (let i = 0; i < w / 0.22; i++) { const x = -w / 2 + 0.15 + i * 0.22, m = (['glass', 'green', 'amber', 'copper', 'lampB', 'red'] as Mat[])[Math.floor(hash(i, k) * 6)], h = 0.2 + hash(k, i) * 0.14; o.cyl(m, x, y + h / 2, z, 0.04, h).cyl(m, x, y + h + 0.05, z, 0.016, 0.1); } }
/** Два маяка на ракете: над люком и со стороны входа. Громкое ограбление (cosmos_alarm, ProgressQuests.ts) — полминуты сирены, красный свет ходит по залу */
function HatchAlarm({ x }: { x: number }) {
  const lamps = useRef<(THREE.PointLight | null)[]>([]), heads = useRef<(THREE.Group | null)[]>([]), next = useRef(0), glow = useMemo(() => { const m = plain('red').clone(); m.emissive.set(PAL.neonRed); m.emissiveIntensity = 0.05; return m; }, []);
  useEffect(() => () => glow.dispose(), [glow]);
  useFrame(({ clock }) => {
    const on = !!net.legends.flags.cosmos_alarm, t = clock.elapsedTime, beat = 0.5 + 0.5 * Math.sin(t * 7);
    glow.emissiveIntensity = on ? 0.6 + beat * 2.6 : 0.05; lamps.current.forEach(l => { if (l) l.intensity = on ? 40 + beat * 120 : 0; }); if (on) heads.current.forEach(h => { if (h) h.rotation.y = t * 5; });
    if (on && t > next.current) { next.current = t + 6; sfx('siren', Math.hypot(net.me.x - x, net.me.z), 0, 0.9); }
  });
  return <>{[1, -1].map((s, i) => <group key={s} position={[x + s * 1.3, 2.62, 0]}>
    <mesh position={[-0.08 * s, -0.12, 0]} material={plain('dark')} raycast={noRay}><boxGeometry args={[0.3, 0.05, 0.2]} /></mesh><mesh position={[0, -0.07, 0]} material={plain('steel')} raycast={noRay}><cylinderGeometry args={[0.09, 0.1, 0.06, 16]} /></mesh>
    <mesh position={[0, 0.03, 0]} material={glow} raycast={noRay}><cylinderGeometry args={[0.055, 0.075, 0.14, 16]} /></mesh><group ref={h => { heads.current[i] = h; }}><mesh position={[0.05, 0.03, 0]} material={plain('dark')} raycast={noRay}><boxGeometry args={[0.02, 0.1, 0.1]} /></mesh></group>
    <pointLight ref={l => { lamps.current[i] = l; }} position={[s * 1.7, 0.8, 0]} color={PAL.neonRed} intensity={0} distance={26} decay={1.4} />
  </group>)}</>;
}
/** Z11: люк топливного бака на боку ракеты (к нему ведёт точка zq_tank) и решётка шахты под ним. После ограбления створка распахнута */
function RocketHatch() {
  const [open, setOpen] = useState(() => !!(flagOn('z11_done') || flagOn('z11_loot'))), x = HALLS.cosmos.cx;
  useFrame(() => { const o = !!(flagOn('z11_done') || flagOn('z11_loot')); if (o !== open) setOpen(o); });
  const make = useMemo(() => (b: Build) => {
    const o = new Local(b, x, 0, 0);
    o.ring('gold', 1.16, 1.75, 0, 0.46, 0.05, [0, Q, 0]).cyl('black', 1.13, 1.75, 0, 0.43, 0.08, [0, 0, Q]);
    const d = open ? new Local(b, x + 1.2, 0, -0.46, -1.9) : new Local(b, x + 1.2, 0, -0.46);   // петли слева, за ними створка
    d.cyl('steel', 0, 1.75, 0.46, 0.43, 0.07, [0, 0, Q], 0.43, 28).ring('dark', 0.07, 1.75, 0.46, 0.17, 0.022, [0, Q, 0]).cyl('dark', 0.06, 1.75, 0.46, 0.03, 0.08, [0, 0, Q]);
    for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; d.cyl('gold', 0.04, 1.75 + Math.sin(a) * 0.36, 0.46 + Math.cos(a) * 0.36, 0.022, 0.03, [0, 0, Q]); }
    o.box('dark', 1.17, 1.72, 0.68, 0.08, 0.26, 0.18).box(open ? 'lampG' : 'lampR', 1.22, 1.8, 0.68, 0.02, 0.04, 0.12);
    for (let k = 0; k < 6; k++) o.cyl('steel', 1.23, 1.62 + (k % 2) * 0.05, 0.63 + Math.floor(k / 2) * 0.05, 0.014, 0.02, [0, 0, Q]);
    o.box('dark', 3.1, 0.012, 1, 1.1, 0.02, 1.1); for (let i = -3; i <= 3; i++) o.box('steel', 3.1 + i * 0.16, 0.03, 1, 0.04, 0.03, 1.1);
  }, [open, x]);
  return <><Static key={String(open)} make={make} top={8} /><HatchAlarm x={x} /></>;
}
function draw(b: Build, f: HallFurn, i: number) {
  const o = on(b, f.x, f.z, f.yaw), { w, d, h } = f, L = Math.max(w, d), S = Math.min(w, d);
  switch (f.t) {
    case 'roulette':
      o.box('wood', 0, 0.8, 0, w, 0.22, d).box('felt', 0, 0.92, 0, w - 0.2, 0.02, d - 0.2); for (const x of [-1.3, 1.3]) o.box('wood', x, 0.36, 0, 0.4, 0.7, 0.9).box('gold', x, 0.04, 0, 0.6, 0.06, 1.1);
      o.cyl('wood', -1.15, 0.97, 0, 0.6, 0.12, undefined, 0.56, 32).cyl('dark', -1.15, 1.035, 0, 0.46, 0.02, undefined, 0.46, 32);
      for (let k = 0; k < 36; k++) { const r = Math.floor(k / 12) * 0.28 - 0.28, c = -0.3 + (k % 12) * 0.155; o.box(k % 2 ? 'red' : 'black', c, 0.935, r, 0.14, 0.006, 0.25); }
      for (let k = 0; k < 6; k++) chips(o, -0.2 + hash(i, k) * 1.5, 0.94, -0.3 + hash(k, i) * 0.6, k); break;
    case 'blackjack':
      o.box('wood', 0, 0.82, -0.2, w, 0.14, d - 0.4).cyl('wood', 0, 0.82, 0.3, 0.95, 0.14, undefined, 0.95, 28).box('felt', 0, 0.9, -0.2, w - 0.2, 0.03, d - 0.5).cyl('felt', 0, 0.9, 0.26, 0.9, 0.03, undefined, 0.9, 28).cyl('wood', 0, 0.4, 0, 0.3, 0.75).cyl('gold', 0, 0.04, 0, 0.55, 0.06);
      for (const x of [-0.9, 0, 0.9]) { cards(o, x - 0.05, 0.915, 0.35 - Math.abs(x) * 0.25, 2); chips(o, x + 0.2, 0.915, 0.5 - Math.abs(x) * 0.25, i + Math.round(x * 3)); } cards(o, -0.15, 0.915, -0.45, 3); o.box('dark', 1.05, 0.99, -0.5, 0.3, 0.16, 0.22); break;
    case 'sekach':
      o.cyl('wood', 0, 0.78, 0, 1.05, 0.1, undefined, 1.05, 32).cyl('felt', 0, 0.84, 0, 0.95, 0.02, undefined, 0.95, 32).cyl('wood', 0, 0.38, 0, 0.2, 0.74).cyl('gold', 0, 0.04, 0, 0.5, 0.06);
      SEKACH_SEATS.forEach((a, k) => { chair(o, Math.sin(a) * SEKACH_CHAIR_R, Math.cos(a) * SEKACH_CHAIR_R, a + PI); cards(o, Math.sin(a) * 0.62 - 0.1, 0.852, Math.cos(a) * 0.62, 3); chips(o, Math.sin(a + 0.5) * 0.6, 0.85, Math.cos(a + 0.5) * 0.6, k); }); chips(o, -0.1, 0.85, 0, 2); break;
    case 'dice': { o.box('wood', 0, 0.45, 0, w, 0.9, d).box('felt', 0, 0.91, 0, w - 0.24, 0.02, d - 0.24); for (const s of [-1, 1]) { o.box('wood', s * (w / 2 - 0.05), 1, 0, 0.1, 0.22, d).box('wood', 0, 1, s * (d / 2 - 0.05), w, 0.22, 0.1).box('leather', s * (w / 2 - 0.05), 1.13, 0, 0.16, 0.06, d + 0.06).box('leather', 0, 1.13, s * (d / 2 - 0.05), w + 0.06, 0.06, 0.16); } o.box('gold', 0, 0.08, 0, w + 0.04, 0.16, d + 0.04); break; }   // кубики и разметка — CasinoGames.tsx (DiceTable)
    case 'slot': slot(o, i); break;
    case 'rocket': {   // низ ракеты на пусковом столе: нос уходит сквозь потолок
      o.cyl('concrete', 0, 0.15, 0, 2.5, 0.3, undefined, 2.4, 32).cyl('gold', 0, 0.32, 0, 2.3, 0.05, undefined, 2.3, 32).cyl('dark', 0, 0.75, 0, 0.9, 0.8, undefined, 0.5, 24).cyl('white', 0, 4.7, 0, 1.15, 7.2, undefined, 1.15, 32).cyl('red', 0, 2, 0, 1.17, 0.5, undefined, 1.17, 32).cyl('navy', 0, 5.4, 0, 1.17, 0.9, undefined, 1.17, 32);
      for (let k = 0; k < 4; k++) { const a = k * Q + Q / 2, s = Math.sin(a), c = Math.cos(a); o.box('red', s * 1.5, 1.5, c * 1.5, 0.12, 2.2, 1.1, [0, a, 0]).cyl('steel', s * 1.75, 0.55, c * 1.75, 0.16, 0.9); }
      for (let k = 0; k < 10; k++) { const a = k / 10 * PI * 2; o.ball('lampB', Math.sin(a) * 1.16, 4.2, Math.cos(a) * 1.16, 0.11); o.cyl(k % 2 ? 'lampP' : 'lampB', Math.sin(a) * 2.35, 0.34, Math.cos(a) * 2.35, 0.07, 0.06); } break;
    }
    case 'stage': if (h > 0.8) { o.box('wood', 0, h / 2, 0, w, h, d).box('gold', 0, h - 0.05, d / 2 + 0.02, w, 0.1, 0.04).cyl('wood', 0, h + 0.015, 0.3, 4, 0.03, undefined, 4, 48); for (let k = 0; k < 18; k++) o.ball('lamp', -w / 2 + 0.7 + k * (w - 1.4) / 17, h + 0.06, d / 2 - 0.12, 0.08); }
      else { o.box('navy', 0, h / 2, 0, w, h, d).box('wood', 0, h + 0.01, 0, w - 0.1, 0.03, d - 0.1).box('lampP', 0, h - 0.06, d / 2 + 0.02, w, 0.06, 0.03).cyl('steel', 4.8, h + 0.75, 1.4, 0.02, 1.5).ball('dark', 4.8, h + 1.52, 1.4, 0.06); for (const s of [-1, 1]) o.box('dark', s * 5.6, h + 0.8, 0.6, 0.9, 1.6, 0.7).cyl('black', s * 5.6, h + 1.1, 0.96, 0.3, 0.04, [Q, 0, 0]).cyl('black', s * 5.6, h + 0.45, 0.96, 0.22, 0.04, [Q, 0, 0]); o.box('black', -1.6, h + 0.55, -0.6, 2.2, 1.1, 0.9).box('white', -1.6, h + 0.85, -0.08, 1.9, 0.05, 0.2); } break;
    case 'cash': o.box('wood', 0, h / 2, 0, w, h, d).box('marble', 0, h + 0.03, 0, w + 0.1, 0.06, d + 0.1).box('gold', 0, 2.7, 0.5, w, 0.12, 0.12); for (let k = 0; k <= w / 0.25; k++) o.cyl('gold', -w / 2 + k * 0.25, 1.95, 0.5, 0.012, 1.5); for (const s of [-1, 1]) o.box('wood', s * w / 2, 1.4, 0, 0.16, 2.8, d); break;
    case 'counter': { const c = new Local(b, f.x, 0, f.z, f.yaw); c.box('wood', 0, h / 2, 0, L, h, S - 0.15).box('marble', 0, h + 0.03, 0, L + 0.1, 0.06, S + 0.1).box('lampB', 0, h - 0.12, S / 2 - 0.05, L, 0.04, 0.02).cyl('gold', 0, 0.25, S / 2 + 0.1, 0.03, L, [0, 0, Q]); for (let k = 0; k < 5; k++) c.cyl('glass', -L / 2 + 0.8 + k * (L - 1.6) / 4, h + 0.14, 0.1, 0.05, 0.16); break; }
    case 'shelf': { const c = new Local(b, f.x, 0, f.z, f.yaw); c.box('wood', 0, h / 2, -S / 2 + 0.05, L, h, 0.08); for (const y of [1.1, 1.6, 2.1]) { c.box('wood', 0, y, 0, L, 0.05, S * 0.6).box('lampB', 0, y - 0.04, S * 0.3, L, 0.015, 0.01); bottles(c, L - 0.3, y + 0.03, 0, i + y * 3); } break; }
    case 'sofa': case 'bench': { const c = new Local(b, f.x, 0, f.z, d > w ? f.yaw : f.yaw || (f.z < 0 ? 0 : PI)), m: Mat = f.t === 'sofa' ? 'velvet' : 'wood'; c.box(m, 0, 0.36, 0.05, L, 0.22, S - 0.1).box(m, 0, 0.75, -S / 2 + 0.1, L, 0.7, 0.16); for (const s of [-1, 1]) c.box('gold', s * (L / 2 - 0.15), 0.13, 0, 0.08, 0.26, S - 0.2); break; }
    case 'tub': o.cyl('marble', 0, 0.35, 0, 0.36, 0.7, undefined, 0.48).cyl('soil', 0, 0.7, 0, 0.44, 0.03).cyl('wood', 0, 1.2, 0, 0.05, 1.1); for (let k = 0; k < 11; k++) { const a = k / 11 * PI * 2; o.box('leaf', Math.sin(a) * 0.42, 1.85 - (k % 3) * 0.13, Math.cos(a) * 0.42, 0.17, 0.02, 1, [0.5, a, 0]); } break;
    case 'column': { const r = w * 0.4; o.box('marble', 0, 0.25, 0, w, 0.5, w).cyl(h > 10 ? 'marble' : 'navy', 0, h / 2, 0, r, h - 0.8, undefined, r * 0.92, 24).box('gold', 0, h - 0.3, 0, w + 0.1, 0.5, w + 0.1).ring('gold', 0, 0.56, 0, r + 0.02, 0.05, [Q, 0, 0]); if (h < 10) for (const y of [1.2, 2.2, 3.2]) o.ring(y === 2.2 ? 'lampP' : 'lampB', 0, y, 0, r + 0.03, 0.025, [Q, 0, 0]); break; }
    case 'barstool':   // барный табурет «Невесомости»: хром, бархат, подножка (тросы до потолка убраны — баг #150)
      o.cyl('steel', 0, 0.4, 0, 0.035, 0.76).cyl('steel', 0, 0.02, 0, 0.2, 0.04, undefined, 0.22, 20).ring('gold', 0, 0.3, 0, 0.16, 0.014, [Q, 0, 0]).cyl('velvet', 0, h - 0.02, 0, 0.21, 0.09, undefined, 0.19, 20).cyl('gold', 0, h - 0.07, 0, 0.215, 0.02, undefined, 0.215, 20); break;
    case 'grand': piano(new Local(b, f.x, 0.6, f.z, f.yaw)); break;   // рояль из салуна Ржавого Брода на эстраде (0,6 м) — на нём играют, баг #149
    case 'seat': o.box('crateBox', 0, h / 2, 0, w, h, d).box('dark', 0, h / 2, 0, w + 0.02, 0.06, d + 0.02).box('burlap', 0, h + 0.01, 0, w - 0.06, 0.02, d - 0.06); break;   // ящик-сиденье с мешковиной
    case 'racetrack': racetrack(o, w, d, h); break;
    case 'phone':   // телефон-автомат на стене фойе (Z07: «звонок комиссара Бравиной»)
      o.box('wood', 0, 1.35, 0, 0.66, 1.2, 0.1).box('cream', 0, 1.35, 0.12, 0.32, 0.5, 0.14).box('dark', 0, 1.63, 0.13, 0.34, 0.06, 0.16).box('black', -0.13, 1.42, 0.21, 0.05, 0.26, 0.06)
        .cyl('steel', 0.04, 1.36, 0.195, 0.075, 0.02, [Q, 0, 0]).cyl('black', -0.1, 1.17, 0.2, 0.008, 0.28).box('wood', 0, 0.82, 0.13, 0.6, 0.05, 0.3).box('white', 0.1, 0.86, 0.13, 0.2, 0.03, 0.16);
      for (const q of [-1, 1]) o.box('wood', q * 0.36, 1.45, 0.15, 0.05, 1.3, 0.4); o.box('wood', 0, 2.12, 0.15, 0.78, 0.06, 0.42).box('lamp', 0, 2.07, 0.2, 0.4, 0.04, 0.1); break;   // козырёк-кабинка с лампой: корпус не тонет в панели
    case 'raceboard': o.box('dark', 0, h / 2 + 0.4, 0, w, h - 0.6, d).box('gold', 0, h + 0.12, 0.05, w + 0.2, 0.1, d + 0.1); for (let k = 0; k < 24; k++) o.ball(k % 2 ? 'amber' : 'lampR', -w / 2 + 0.3 + k * (w - 0.6) / 23, h + 0.25, 0.1, 0.07); break;
    case 'desk': o.box('green', 0, h / 2, 0, w, h, d).box('wood', 0, h + 0.03, 0, w + 0.1, 0.06, d + 0.1).box('cream', -1.2, h + 0.2, 0, 0.5, 0.3, 0.4).box('white', 0.4, h + 0.07, 0.1, 0.5, 0.02, 0.3).box('gold', 1.6, h + 0.12, 0, 0.24, 0.16, 0.24); break;
    case 'horse': horseStatue(on(b, f.x, f.z, f.yaw)); break;
    case 'jukebox': jukebox(o); break;
    case 'crate': o.box('crateBox', 0, h / 2, 0, w, h, d).box('dark', 0, h / 2, 0, w + 0.02, 0.08, d + 0.02); break;
    case 'mixer':   // стойка из барабана бетономешалки: жёлтые бока, резьба лопастей
      o.box('concrete', 0, 0.3, 0, w, 0.6, d).cyl('yellow', 0, 0.62, 0.05, 0.5, w - 0.4, [0, 0, Q], 0.5, 24).box('wood', 0, h - 0.03, 0, w, 0.08, d + 0.1); for (let k = 0; k < 9; k++) o.ring('dark', -w / 2 + 0.6 + k * (w - 1.2) / 8, 0.62, 0.05, 0.51, 0.025, [0, Q + 0.25, 0]); for (let k = 0; k < 7; k++) o.cyl('glass', -2.8 + k * 0.9, h + 0.08, 0.15, 0.045, 0.12); o.cyl('rust', 2.9, h + 0.3, -0.2, 0.16, 0.6).cyl('copper', 2.9, h + 0.35, 0.02, 0.02, 0.2, [Q, 0, 0]); break;
    case 'stool': o.cyl('rust', 0, 0.36, 0, 0.17, 0.7).cyl('wood', 0, 0.73, 0, 0.22, 0.06); break;
    case 'table': o.cyl('rust', 0, 0.37, 0, 0.3, 0.74, undefined, 0.3, 16).cyl('wood', 0, 0.76, 0, 0.66, 0.06, undefined, 0.66, 20).cyl('glass', 0.2, 0.85, 0.1, 0.04, 0.12).cyl('green', -0.15, 0.92, -0.1, 0.04, 0.26); cards(o, -0.2, 0.795, 0.3, 3); break;
    case 'barrel': o.cyl('rust', 0, h / 2, 0, w / 2, h, undefined, w / 2, 20).ring('dark', 0, h * 0.3, 0, w / 2, 0.02, [Q, 0, 0]).ring('dark', 0, h * 0.7, 0, w / 2, 0.02, [Q, 0, 0]); break;
    case 'stove': o.cyl('rust', 0, 0.6, 0, 0.42, 1, undefined, 0.42, 20).box('amber', -0.415, 0.5, 0, 0.02, 0.2, 0.3).cyl('dark', 0, 2.7, 0, 0.09, 3.4).cyl('dark', 0, 1.14, 0, 0.46, 0.08); break;
    case 'shine': o.box('wood', 0, 0.2, 0, 1.1, 0.4, 0.9).box('velvet', -0.1, 0.85, -0.1, 0.6, 0.12, 0.6).box('velvet', -0.1, 1.25, -0.38, 0.6, 0.8, 0.1).box('gold', 0.05, 0.5, 0.6, 0.16, 0.2, 0.3); break;
    case 'reception': o.box('marble', 0, h / 2, 0, w, h, d).box('gold', 0, h + 0.03, 0, w + 0.14, 0.07, d + 0.14).box('gold', 0, 0.6, d / 2 + 0.02, w - 1, 0.06, 0.03).cyl('steel', -2, h + 0.2, 0.2, 0.1, 0.06).box('cream', 1.8, h + 0.2, 0, 0.4, 0.3, 0.3); break;
    case 'gate': o.box('gold', 0, h / 2, 0.62, w, h, 0.12).box('steel', -0.62, 1.6, 0.7, 1.2, 3.1, 0.06).box('steel', 0.62, 1.6, 0.7, 1.2, 3.1, 0.06).box('black', 0, 1.6, 0.71, 0.03, 3.1, 0.07).box('amber', 0, 3.5, 0.7, 1.2, 0.3, 0.04).box('lampG', 1.45, 1.4, 0.7, 0.12, 0.2, 0.04); break;
    case 'model': {   // макет Выставки: Шпиль, ракета «Космоса», барабан «Ста граммов», портик «Авроры», колесо, Арка, дома Квартала
      const y = 0.945, B = (m: Mat, x: number, h: number, z: number, bw: number, bd: number, y0 = y) => o.box(m, x, y0 + h / 2, z, bw, h, bd);
      o.cyl('wood', 0, 0.45, 0, 1.5, 0.9, undefined, 1.5, 32).cyl('gold', 0, 0.91, 0, 1.52, 0.04, undefined, 1.52, 32).cyl('green', 0, 0.925, 0, 1.4, 0.04, undefined, 1.4, 32);
      B('cream', 0, 0.006, 0.3, 2.6, 0.2); B('cream', 0, 0.006, 0.55, 0.22, 1.5);   // проспект и аллея
      B('marble', 0, 0.12, -0.12, 0.36, 0.36); o.cyl('steel', 0, 1.6, -0.12, 0.1, 1.1, undefined, 0.025, 12).ball('lamp', 0, 2.17, -0.12, 0.05).ring('gold', 0, 1.45, -0.12, 0.085, 0.012, [Q, 0, 0]);
      B('blue', -0.62, 0.12, -0.05, 0.42, 0.3); o.cyl('white', -0.62, 1.27, -0.05, 0.06, 0.42, undefined, 0.055, 14).cyl('red', -0.62, 1.54, -0.05, 0.055, 0.13, undefined, 0.004, 14).cyl('red', -0.62, 1.2, -0.05, 0.063, 0.05); for (let k = 0; k < 4; k++) o.box('red', -0.62 + Math.cos(k * Q) * 0.08, 1.12, -0.05 + Math.sin(k * Q) * 0.08, 0.07, 0.12, 0.012, [0, -k * Q, 0]);
      B('cream', 0.64, 0.2, -0.05, 0.46, 0.34); for (let k = 0; k < 5; k++) o.cyl('white', 0.46 + k * 0.09, y + 0.09, 0.15, 0.014, 0.18); B('cream', 0.64, 0.03, 0.15, 0.46, 0.07, y + 0.18); o.cyl('velvet', 0.64, y + 0.22, -0.05, 0.17, 0.05, undefined, 0.17, 20).ball('gold', 0.64, y + 0.29, -0.05, 0.03);
      o.ring('lampP', -0.55, 1.22, -0.72, 0.21, 0.013); for (let k = 0; k < 6; k++) o.box('steel', -0.55, 1.22, -0.72, 0.41, 0.008, 0.008, [0, 0, k * PI / 6]).ball((['red', 'teal', 'gold'] as Mat[])[k % 3], -0.55 + Math.cos(k * PI / 3) * 0.21, 1.2 + Math.sin(k * PI / 3) * 0.21, -0.72, 0.022); for (const s of [-1, 1]) o.box('steel', -0.55 + s * 0.06, 1.08, -0.7, 0.012, 0.29, 0.012, [0, 0, s * 0.42]);
      for (const s of [-1, 1]) B('marble', s * 0.2, 0.3, 1.12, 0.1, 0.12); B('marble', 0, 0.07, 1.12, 0.52, 0.13, y + 0.3); B('gold', 0, 0.02, 1.12, 0.54, 0.14, y + 0.37);
      o.cyl('hazard', 0.75, y + 0.12, 0.95, 0.11, 0.28, [0, 0, Q], 0.11, 16).cyl('dark', 0.9, y + 0.12, 0.95, 0.11, 0.04, [0, 0, Q], 0.06, 16);
      for (let k = 0; k < 5; k++) { const a = 2.1 + k * 0.24, hx = Math.sin(a) * 1.08, hz = Math.cos(a) * 1.08; B((['cream', 'mint', 'lime'] as Mat[])[k % 3], hx, 0.1, hz, 0.16, 0.13); o.box('red', hx, y + 0.12, hz, 0.19, 0.04, 0.16); }
      for (let k = 0; k < 9; k++) { const a = 3.7 + k * 0.13, q = 0.9 + (k % 3) * 0.13; o.ball('leaf', Math.sin(a) * q, y + 0.05, Math.cos(a) * q, 0.05); }
      break; }
    case 'ribbon': o.box('wood', 0, 0.45, 0, w, 0.9, d).box('velvet', 0, 0.96, 0, 0.7, 0.12, 0.5).box('steel', 0, 1.05, 0, 0.34, 0.02, 0.05, [0, 0.5, 0]).box('steel', 0, 1.05, 0, 0.34, 0.02, 0.05, [0, -0.5, 0]).ring('gold', 0.16, 1.05, 0.12, 0.06, 0.012, [Q, 0, 0]).ring('gold', 0.16, 1.05, -0.12, 0.06, 0.012, [Q, 0, 0]).box('glass', 0, 1.3, 0, 1.1, 0.7, 0.8); break;
    case 'seats': { const n = Math.floor(w / 0.72); for (let k = 0; k < n; k++) { const x = -w / 2 + 0.4 + k * 0.72; o.box('velvet', x, 0.44, 0.02, 0.6, 0.12, 0.5).box('velvet', x, 0.8, -0.28, 0.6, 0.66, 0.09).box('wood', x + 0.34, 0.5, 0, 0.05, 0.36, 0.5); } break; }
    case 'wing': o.box('cream', 0, h / 2, 0, w, h, d).box('gold', (f.x < HALLS.aurora.cx ? 1 : -1) * (w / 2 - 0.2), h / 2, d / 2 + 0.04, 0.4, h, 0.1).box('gold', 0, 5.2, d / 2 + 0.04, w, 0.2, 0.1).box('velvet', 0, 3.2, d / 2 + 0.03, w - 1.6, 3, 0.06).box('gold', 0, 1.6, d / 2 + 0.06, w - 1.4, 0.14, 0.12); break;
    case 'prompter': {   // суфлёрская будка: козырёк-раковина спиной к залу, ниша и полка смотрят на сцену (−z); тетрадь — PrompterBook
      for (let k = 0; k <= 6; k++) { const a = k / 6 * PI; o.box('wood', Math.cos(a) * 0.72, 0.42 + Math.sin(a) * 0.36, 0.02, 0.08, 0.4, 0.74, [0, 0, a]); }
      o.box('velvet', 0, 0.44, 0.34, 1.36, 0.84, 0.06).box('gold', 0, 0.03, 0.02, 1.62, 0.06, 0.8).box('wood', 0, 0.36, -0.02, 1.3, 0.05, 0.5).box('gold', 0, 0.8, -0.37, 0.5, 0.05, 0.04).box('lamp', 0, 0.68, -0.1, 0.34, 0.04, 0.05); break; }
    case 'loto': o.box('wood', 0, 0.5, 0, w, 1, d).box('gold', 0, 1.03, 0, w + 0.1, 0.06, d + 0.1).cyl('gold', 1.1, 1.2, 0, 0.03, 0.4).cyl('gold', -1.1, 1.2, 0, 0.03, 0.4); break;
    // ——— обстановка клиники, цеха и дома № 7 ———
    case 'medcab': { const X = L, c = new Local(b, f.x, 0, f.z, f.yaw); c.box('white', 0, h / 2, 0, X, h, S).box('steel', 0, h + 0.02, 0, X + 0.04, 0.04, S + 0.04); for (const s of [-1, 1]) c.box('black', s * X / 4, h * 0.68, S / 2 + 0.005, X / 2 - 0.1, h * 0.52, 0.01).box('steel', s * 0.05, h * 0.5, S / 2 + 0.02, 0.02, 0.2, 0.03);
      for (const y of [0.52, 0.7, 0.86]) { c.box('cream', 0, h * y - 0.06, S / 2 + 0.02, X - 0.14, 0.02, 0.05); for (let k = 0; k < 7; k++) c.box((['bronze', 'teal', 'cream', 'red'] as Mat[])[(k + Math.round(y * 10)) % 4], -X / 2 + 0.16 + k * (X - 0.32) / 6, h * y, S / 2 + 0.025, 0.06, 0.1, 0.05); } break; }
    case 'drip': o.cyl('steel', 0, 1, 0, 0.015, 1.9).cyl('steel', 0, 0.03, 0, 0.2, 0.04, undefined, 0.05).box('steel', 0, 1.93, 0, 0.36, 0.02, 0.02).box('cream', 0.15, 1.76, 0, 0.12, 0.24, 0.05).cyl('steel', 0.15, 1.35, 0, 0.005, 0.6); break;
    case 'gurney': { const c = new Local(b, f.x, 0, f.z, f.yaw); c.box('steel', 0, h - 0.12, 0, L, 0.05, S).box('white', 0, h - 0.04, 0, L - 0.1, 0.1, S - 0.08).box('cloth', -L / 2 + 0.28, h + 0.04, 0, 0.34, 0.07, S - 0.2); for (const p of [-1, 1]) for (const q of [-1, 1]) c.cyl('steel', p * (L / 2 - 0.2), h / 2 - 0.06, q * (S / 2 - 0.06), 0.02, h - 0.24).cyl('black', p * (L / 2 - 0.2), 0.07, q * (S / 2 - 0.06), 0.07, 0.04, [Q, 0, 0]); break; }
    case 'press': {   // пресс у ленты: станина, ползун на колоннах, маховик, пульт
      o.box('green', 0, 0.45, 0, w, 0.9, d).box('steel', 0, 0.93, 0, w - 0.1, 0.06, d - 0.1).box('green', 0, h - 0.35, 0, w, 0.7, d).box('hazard', 0, h - 0.74, 0, w + 0.02, 0.08, d + 0.02); for (const p of [-1, 1]) for (const q of [-1, 1]) o.cyl('steel', p * (w / 2 - 0.14), (0.96 + h - 0.7) / 2, q * (d / 2 - 0.14), 0.05, h - 1.66);
      o.box('steel', 0, 1.36, 0, w - 0.5, 0.2, d - 0.4).cyl('steel', 0, 1.62, 0, 0.09, 0.4).cyl('dark', w / 2 + 0.06, h - 0.35, 0, 0.32, 0.08, [0, 0, Q]).box('dark', -w / 2 + 0.3, 0.7, d / 2 + 0.03, 0.4, 0.26, 0.06).box('lampR', -w / 2 + 0.2, 0.74, d / 2 + 0.07, 0.06, 0.06, 0.02).box('lampG', -w / 2 + 0.38, 0.74, d / 2 + 0.07, 0.06, 0.06, 0.02); break; }
    case 'artbench': {   // верстак Ладыги: тиски, лампа, инструмент на щите; под столешницей ящики «запчастей» (книга сверху — OrdersBook)
      const X = L, c = new Local(b, f.x, 0, f.z, f.yaw); c.box('wood', 0, h - 0.04, 0, X, 0.08, S); for (const p of [-1, 1]) for (const q of [-1, 1]) c.box('steel', p * (X / 2 - 0.06), (h - 0.08) / 2, q * (S / 2 - 0.06), 0.07, h - 0.08, 0.07);
      c.box('steel', 0, 0.12, 0, X - 0.12, 0.03, S - 0.12); for (const k of [-1, 0, 1]) c.box('crateBox', k * 0.68, 0.36, 0, 0.6, 0.44, S - 0.24).box('dark', k * 0.68, 0.36, 0, 0.61, 0.05, S - 0.23).box('cream', k * 0.68, 0.46, S / 2 - 0.115, 0.16, 0.08, 0.01);
      c.box('dark', -X / 2 + 0.25, h + 0.08, 0.1, 0.16, 0.16, 0.3).box('steel', -X / 2 + 0.25, h + 0.1, 0.3, 0.2, 0.1, 0.05).cyl('steel', -X / 2 + 0.25, h + 0.06, 0.4, 0.012, 0.26, [0, 0, Q]);
      c.cyl('dark', X / 2 - 0.2, h + 0.2, -0.2, 0.015, 0.4).cyl('green', X / 2 - 0.2, h + 0.42, -0.1, 0.12, 0.1, undefined, 0.04).cyl('lamp', X / 2 - 0.2, h + 0.36, -0.1, 0.09, 0.02);
      c.cyl('rust', 0.55, h + 0.02, 0.15, 0.09, 0.05).cyl('steel', 0.38, h + 0.02, 0.2, 0.06, 0.04).box('steel', -0.4, h + 0.015, 0.18, 0.3, 0.02, 0.04, [0, 0.3, 0]).box('red', -0.6, h + 0.02, 0.2, 0.14, 0.035, 0.05, [0, 0.3, 0]); break; }
    case 'floorlamp': o.cyl('gold', 0, 0.02, 0, 0.17, 0.04).cyl('gold', 0, 0.8, 0, 0.018, 1.6).cyl('lamp', 0, 1.62, 0, 0.17, 0.24, undefined, 0.11, 18); break;
    case 'showcase':   // пустая витрина: на бархате вмятина, света в ней нет
      o.box('wood', 0, 0.42, 0, w, 0.84, d).box('gold', 0, 0.86, 0, w + 0.06, 0.05, d + 0.06).box('velvet', 0, 0.92, 0, 0.9, 0.08, 0.9).cyl('black', 0, 0.962, 0, 0.17, 0.006); for (const s of [-1, 1]) for (const q of [-1, 1]) o.box('gold', s * 0.55, 1.28, q * 0.55, 0.04, 0.8, 0.04); for (const s of [-1, 1]) o.box('gold', 0, 1.68, s * 0.55, 1.14, 0.04, 0.04).box('gold', s * 0.55, 1.68, 0, 0.04, 0.04, 1.14); break;
    case 'msafe': o.box('dark', 0, h / 2, 0, w, h, d).box('steel', 0, h / 2, d / 2 + 0.02, w - 0.14, h - 0.14, 0.05).cyl('gold', 0, 0.82, d / 2 + 0.07, 0.11, 0.05, [Q, 0, 0]).ring('gold', 0.2, 0.5, d / 2 + 0.09, 0.09, 0.018).box('wood', 0, h + 0.03, 0, w + 0.1, 0.06, d + 0.1).cyl('glass', 0.2, h + 0.14, 0, 0.05, 0.16); break;
    case 'reactor':   // основание, колонна и стойка с гнездом впереди; ядро и стекло — M11Hall
      o.box('steel', 0, 0.2, 0, w, 0.4, d).cyl('steel', 0, 1.1, -0.2, 1.7, 1.4, undefined, 1.4, 32).cyl('dark', 0, 5.4, -0.2, 1.4, 1.6, undefined, 1.7, 32).cyl('steel', 0, 6.6, -0.2, 1.75, 0.8, undefined, 1.75, 32); for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; o.cyl('gold', Math.sin(a) * 1.6, 3.2, -0.2 + Math.cos(a) * 1.6, 0.07, 3); }
      o.box('green', 0, 0.75, 1.9, 1.9, 0.7, 0.7).box('green', 0, 2.5, 1.7, 1.9, 0.9, 0.5).box('dark', 0, 1.55, 1.62, 1.5, 1, 0.1); for (const s of [-1, 1]) { o.box('green', s * 0.86, 1.6, 1.9, 0.18, 1, 0.7).cyl('copper', s * 1.25, 0.9, 1.6, 0.09, 1.2).cyl('copper', s * 1.25, 1.5, 1, 0.09, 1.2, [Q, 0, 0]).box('hazard', s * 2.4, 0.42, 1.6, 1.4, 0.06, 0.7).cyl('steel', s * 2.8, 2.6, -0.6, 0.35, 4.4).cyl('copper', s * 2.8, 5, -0.6, 0.38, 0.5); } o.box('amber', -0.5, 2.5, 1.96, 0.3, 0.16, 0.02).box('lampG', 0.5, 2.5, 1.96, 0.3, 0.16, 0.02); break;
    case 'lever': o.box('green', 0, h / 2, 0, L, h, S).box('hazard', 0, h + 0.02, 0, L + 0.04, 0.05, S + 0.04).box('dark', 0, h + 0.05, 0.2, 0.5, 0.03, 0.12); break;
    case 'dirpost': o.box('green', 0, h / 2, 0, L, h, S).box('gold', 0, h + 0.03, 0, L + 0.06, 0.06, S + 0.06).cyl('steel', 0.4, h + 0.25, 0, 0.02, 0.4).ball('dark', 0.4, h + 0.47, 0, 0.06).box('dark', -0.25, h + 0.3, 0, 0.5, 0.5, 0.2).box('amber', -0.25, h + 0.34, 0.11, 0.4, 0.3, 0.01); break;
    case 'evm': { const c = new Local(b, f.x, 0, f.z, f.yaw); c.box('green', 0, h / 2, 0, L, h, S).box('dark', 0, h - 0.5, S / 2 + 0.01, L - 0.3, 0.5, 0.02); for (let k = 0; k < 12; k++) c.box((['lampG', 'amber', 'lampR', 'black'] as Mat[])[Math.floor(hash(i, k) * 4)], -L / 2 + 0.35 + k * (L - 0.7) / 11, h - 0.4 - (k % 2) * 0.2, S / 2 + 0.025, 0.07, 0.07, 0.02); for (const s of [-0.65, 0.65]) c.cyl('black', s, 1.1, S / 2 + 0.02, 0.4, 0.05, [Q, 0, 0]).cyl('steel', s, 1.1, S / 2 + 0.05, 0.12, 0.04, [Q, 0, 0]); break; }
    case 'pkassa': {   // касса «Подковы»: стойка из досок, линолеум сверху, решётка до потолка с окошком посередине
      o.box('wood', 0, h / 2, 0, L, h, S).box('lino', 0, h + 0.02, 0, L + 0.06, 0.04, S + 0.06).box('wood', 0, 2.42, S / 2 - 0.06, L, 0.1, 0.08);
      for (let k = 0; k <= 12; k++) { const bx = -L / 2 + 0.08 + k * (L - 0.16) / 12; if (Math.abs(bx) > 0.3) o.box('steel', bx, 1.76, S / 2 - 0.06, 0.025, 1.28, 0.025); }
      o.box('steel', 0, 1.5, S / 2 - 0.06, 0.66, 0.03, 0.03).box('white', -0.6, h + 0.05, 0, 0.3, 0.02, 0.2).cyl('amber', 0.7, h + 0.08, 0, 0.04, 0.12); break; }
    case 'armchair': break;   // его двигают — M11Hall
    case 'bot': break;   // робот-крупье — CasinoBots.tsx, здесь только место
    case 'teatable': o.cyl('wood', 0, 0.3, 0, 0.05, 0.6).cyl('wood', 0, 0.6, 0, 0.34, 0.04).cyl('glass', 0.05, 0.7, 0.04, 0.045, 0.14).cyl('steel', 0.05, 0.66, 0.04, 0.052, 0.07);
      if (f.x > HALLS.sun.x0 && f.x < HALLS.sun.x1) o.cyl('cream', -0.14, 0.655, 0.1, 0.085, 0.05).cyl('dark', -0.14, 0.683, 0.1, 0.02, 0.01).box('cream', -0.14, 0.45, 0.335, 0.05, 0.36, 0.004); break;   // Z13: рулон перфоленты, конец свисает со стола
    case 'guard': break;   // робот — Guard
    // ——— второй ряд: «Орбита», квартира 58, клиника, цех, дом № 7, лачуга ———
    case 'dtable': {   // стол под скатертью до пола, свеча, ведёрко с шампанским; два стула напротив друг друга
      o.cyl('cloth', 0, h / 2, 0, 0.62, h, undefined, 0.7, 24).cyl('white', 0, h + 0.01, 0, 0.68, 0.02, undefined, 0.68, 24).cyl('gold', 0.18, h + 0.13, 0.05, 0.08, 0.22, undefined, 0.07).cyl('dark', 0.18, h + 0.28, 0.05, 0.03, 0.14)
        .cyl('glass', -0.22, h + 0.08, 0.22, 0.03, 0.14).cyl('glass', 0.22, h + 0.08, -0.25, 0.03, 0.14).cyl('cream', -0.12, h + 0.1, -0.12, 0.02, 0.18).ball('amber', -0.12, h + 0.21, -0.12, 0.022);
      for (const s of [-1, 1]) { o.box('velvet', 0, 0.46, s * 0.95, 0.48, 0.08, 0.48).box('velvet', 0, 0.8, s * 1.17, 0.48, 0.6, 0.06); for (const [lx, lz] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) o.cyl('gold', lx, 0.21, s * 0.95 + lz, 0.02, 0.42); }
      break; }
    case 'piano': o.box('black', 0, 0.85, 0, 1.5, 0.32, 1.7).box('black', 0.1, 1.32, -0.15, 1.3, 0.03, 1.4, [0.55, 0, 0]).box('white', 0, 0.98, 0.9, 1.4, 0.04, 0.2).box('black', 0, 0.98, 0.98, 1.44, 0.06, 0.04); for (const [lx, lz] of [[-0.6, 0.7], [0.6, 0.7], [0, -0.7]]) o.cyl('black', lx, 0.35, lz, 0.05, 0.7); break;
    case 'body': {   // кресло у окна; в нём тот, кто ждал с 23 октября: костюм, кости, шляпа на коленях
      o.box('leather', 0, 0.25, 0, 0.8, 0.5, 0.8).box('leather', 0, 0.75, -0.35, 0.8, 0.7, 0.12); for (const s of [-1, 1]) o.box('leather', s * 0.36, 0.62, 0, 0.1, 0.25, 0.8);
      o.box('navy', 0, 0.82, -0.18, 0.36, 0.5, 0.2).ball('cream', 0, 1.16, -0.2, 0.1).box('cream', 0, 1.02, -0.2, 0.05, 0.08, 0.05);
      for (const s of [-1, 1]) { o.box('navy', s * 0.1, 0.56, 0.12, 0.12, 0.12, 0.5).box('navy', s * 0.1, 0.3, 0.4, 0.1, 0.5, 0.1).box('black', s * 0.1, 0.04, 0.46, 0.1, 0.08, 0.22).box('cream', s * 0.32, 0.77, 0.2, 0.06, 0.03, 0.14); }
      o.cyl('dark', 0, 0.66, 0.16, 0.16, 0.06).cyl('dark', 0, 0.72, 0.16, 0.09, 0.08); break; }
    case 'writing': o.box('wood', 0, h - 0.03, 0, w, 0.06, d); for (const s of [-1, 1]) o.box('wood', s * (w / 2 - 0.25), (h - 0.06) / 2, 0, 0.45, h - 0.06, d - 0.05);
      o.box('white', 0.35, h + 0.005, -0.05, 0.3, 0.01, 0.22).box('white', 0.42, h + 0.012, 0.02, 0.3, 0.01, 0.22, [0, 0.3, 0]).box('cream', 0, h + 0.03, 0.25, 0.22, 0.06, 0.15).box('burlap', 0, h + 0.062, 0.25, 0.23, 0.006, 0.02)
        .cyl('gold', -0.7, h + 0.2, -0.2, 0.02, 0.4).cyl('emerald', -0.7, h + 0.42, -0.15, 0.08, 0.1, undefined, 0.14).cyl('black', 0.7, h + 0.06, -0.2, 0.04, 0.12); break;
    case 'bed': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;
      o.box('wood', 0, 0.2, 0, X, 0.4, Z).box('cloth', 0, 0.47, 0, X - 0.1, 0.14, Z - 0.1).box('wine', 0.25, 0.56, 0, X - 0.6, 0.04, Z - 0.06).box('white', -X / 2 + 0.3, 0.6, 0, 0.4, 0.12, Z - 0.5).box('wood', -X / 2 + 0.03, 0.55, 0, 0.06, 1.1, Z); break; }
    case 'wardrobe': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;
      o.box('wood', 0, h / 2, 0, X, h, Z).box('dark', 0, h / 2, Z / 2 + 0.005, 0.02, h - 0.2, 0.01); for (const s of [-1, 1]) o.cyl('gold', s * 0.08, 1.1, Z / 2 + 0.03, 0.015, 0.12); break; }
    case 'radio': o.box('wood', 0, 0.5, 0, 1, 1, 0.6).box('burlap', 0, 0.62, 0.305, 0.8, 0.4, 0.01).box('cream', 0, 0.94, 0.305, 0.5, 0.08, 0.01).cyl('bronze', -0.3, 0.94, 0.32, 0.04, 0.03, [Q, 0, 0]).cyl('bronze', 0.3, 0.94, 0.32, 0.04, 0.03, [Q, 0, 0]); break;
    case 'bath': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;
      o.box('marble', 0, 0.3, 0, X, 0.6, Z).box('water', 0, 0.61, 0, X - 0.2, 0.01, Z - 0.2); for (const s of [-1, 1]) { o.box('marble', s * (X / 2 - 0.05), 0.66, 0, 0.1, 0.12, Z).box('marble', 0, 0.66, s * (Z / 2 - 0.05), X, 0.12, 0.1); }
      o.cyl('gold', 0, 0.95, -Z / 2 + 0.1, 0.02, 0.5).cyl('gold', 0, 1.18, -Z / 2 + 0.22, 0.02, 0.26, [Q, 0, 0]); break; }
    case 'screen': o.box('cloth', 0, 1.05, 0, 0.04, 1.6, d - 0.1).box('steel', 0, 1.87, 0, 0.06, 0.04, d).box('steel', 0, 0.25, 0, 0.06, 0.04, d); for (const s of [-1, 0, 1]) o.cyl('steel', 0, 0.9, s * (d / 2 - 0.05), 0.02, 1.8); break;
    case 'cot': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d, y = h - 0.15;
      o.box('steel', 0, y, 0, X, 0.05, Z).box('white', 0, y + 0.08, 0, X - 0.1, 0.1, Z - 0.1).box('cloth', -X / 2 + 0.25, y + 0.17, 0, 0.35, 0.08, Z - 0.3); for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.cyl('steel', lx * (X / 2 - 0.05), y / 2, lz * (Z / 2 - 0.05), 0.02, y); break; }
    case 'flift': o.box('dark', 0, h / 2, -0.3, w, h, 0.6).box('grate', 0, h / 2 - 0.1, 0.03, w - 0.5, h - 0.4, 0.04); for (const s of [-1, 1]) o.box('hazard', s * (w / 2 - 0.12), h / 2, 0.08, 0.24, h, 0.24); o.box('hazard', 0, h - 0.1, 0.08, w, 0.2, 0.24).ball('amber', 0, h + 0.15, 0.1, 0.1).box('steel', w / 2 + 0.2, 1.3, 0.1, 0.25, 0.4, 0.1).ball('red', w / 2 + 0.2, 1.36, 0.17, 0.04); break;
    case 'conveyor': o.box('dark', 0, h - 0.05, 0, w, 0.1, d - 0.2); for (const s of [-1, 1]) o.box('steel', 0, h - 0.12, s * (d / 2 - 0.05), w, 0.24, 0.08); for (let k = 0; k <= w / 2; k++) for (const s of [-1, 1]) o.cyl('steel', -w / 2 + k * 2, (h - 0.24) / 2, s * (d / 2 - 0.1), 0.04, h - 0.24);
      for (let k = 0; k < w / 1.4; k++) { const x = -w / 2 + 0.6 + k * 1.4; o.box(k % 3 ? 'copper' : 'tech', x, h + 0.08, (hash(k, 3) - 0.5) * 0.6, 0.3, 0.14, 0.24); } break;
    case 'workbench': o.box('wood', 0, h - 0.03, 0, w, 0.06, d); for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.box('steel', lx * (w / 2 - 0.06), (h - 0.06) / 2, lz * (d / 2 - 0.06), 0.06, h - 0.06, 0.06);
      o.box('steel', -0.8, h + 0.05, 0.1, 0.35, 0.1, 0.2).cyl('copper', 0.2, h + 0.06, -0.1, 0.1, 0.12, [Q, 0, 0]).box('tech', 0.9, h + 0.1, 0, 0.4, 0.2, 0.3).cyl('dark', 0, 2.6, 0, 0.01, 1.6).cyl('green', 0, 1.8, 0, 0.3, 0.16, undefined, 0.1).ball('amber', 0, 1.7, 0, 0.07); break;
    case 'bunk': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;
      for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.cyl('rust', lx * (X / 2 - 0.05), h / 2, lz * (Z / 2 - 0.05), 0.03, h);
      for (const y of [0.35, 1.4]) o.box('rust', 0, y, 0, X, 0.05, Z).box('burlap', 0, y + 0.08, 0, X - 0.12, 0.1, Z - 0.12).box('cloth', 0, y + 0.15, -Z / 2 + 0.3, X - 0.4, 0.06, 0.4); break; }
    case 'breaker': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;
      o.box('green', 0, h / 2, 0, X, h, Z).box('hazard', 0, h + 0.03, 0, X + 0.04, 0.06, Z + 0.04).box('steel', 0, 1.3, Z / 2 + 0.05, 0.06, 0.5, 0.06).ball('red', 0, 1.56, Z / 2 + 0.05, 0.06).box('lampR', -0.3, 1.6, Z / 2 + 0.01, 0.08, 0.08, 0.02); break; }
    case 'foremandesk': o.box('steel', 0, h / 2, 0, w, h, d).box('wood', 0, h + 0.02, 0, w + 0.05, 0.04, d + 0.05).box('wine', 0.4, h + 0.06, 0, 0.32, 0.05, 0.24).box('white', -0.3, h + 0.045, 0.05, 0.24, 0.01, 0.3).cyl('dark', -0.8, h + 0.2, -0.2, 0.02, 0.36).cyl('green', -0.8, h + 0.4, -0.2, 0.1, 0.12, undefined, 0.04); break;
    case 'kitchen': { const X = Math.abs(Math.sin(f.yaw)) > 0.5 ? d : w, Z = Math.abs(Math.sin(f.yaw)) > 0.5 ? w : d;   // кухня-автомат «Уют»: шкафы, плита, рука-манипулятор над плитой
      o.box('cream', 0, h / 2, 0, X, h, Z).box('steel', 0, h + 0.02, 0, X + 0.04, 0.04, Z + 0.04).box('mint', 0, 2.1, -Z / 2 + 0.2, X, 0.7, 0.4).box('dark', -1.4, h + 0.05, 0, 0.8, 0.02, 0.6);
      for (let k = 0; k < 6; k++) o.box('steel', -X / 2 + 0.5 + k * (X - 1) / 5, h / 2, Z / 2 + 0.01, 0.02, h - 0.2, 0.01);
      o.cyl('steel', -1.4, 1.75, -0.1, 0.05, 0.9).box('steel', -1.25, 1.55, 0.1, 0.06, 0.06, 0.45, [0.6, 0, 0]).ball('lampG', -1.4, 2.22, -0.1, 0.06).cyl('dark', -1.25, 1.3, 0.3, 0.04, 0.12); break; }
    case 'tvwall': o.box('wood', 0, h / 2, 0, w, h, d).box('lampB', 0, 1.4, d / 2 + 0.01, 2.6, 1.4, 0.02).box('gold', 0, 1.4, d / 2 + 0.005, 2.8, 1.6, 0.01); for (const s of [-1, 1]) o.box('burlap', s * 2.2, 1.1, d / 2 + 0.01, 0.8, 1.6, 0.02); break;
    case 'pool': o.box('tile', 0, 0.06, 0, w, 0.12, d).box('water', 0, 0.2, 0, w - 0.6, 0.02, d - 0.6); for (const s of [-1, 1]) { o.box('marble', s * (w / 2 - 0.15), 0.18, 0, 0.3, 0.3, d).box('marble', 0, 0.18, s * (d / 2 - 0.15), w, 0.3, 0.3); } o.cyl('steel', w / 2 - 0.45, 0.6, -d / 2 + 0.6, 0.03, 0.9).cyl('steel', w / 2 - 0.45, 0.6, -d / 2 + 1.1, 0.03, 0.9); break;
    case 'doortable': for (const s of [-1, 1]) o.box('crateBox', s * 0.6, 0.33, 0, 0.5, 0.66, 0.6); o.box('doorLeaf', 0, 0.69, 0, 1.9, 0.06, 0.9).cyl('steel', 0.3, 0.78, 0.1, 0.05, 0.12).cyl('steel', -0.2, 0.77, -0.15, 0.06, 0.1).box('white', -0.6, 0.73, 0.2, 0.2, 0.01, 0.15); break;
    default: if (!OWN_FURN.has(f.t)) o.box('tech', 0, h / 2, 0, w, h, d);   // мебель Шпиля рисует SpireHalls.tsx
  }
}
/** Стол-ипподром: шесть дорожек по зелёному сукну, стартовая решётка слева, клетчатый финиш справа, латунные перила. Рысаки — RaceTrack */
function racetrack(o: Local, w: number, d: number, h: number) {
  o.box('wood', 0, h / 2 - 0.05, 0, w, h - 0.1, d).box('felt', 0, h - 0.04, 0, w - 0.24, 0.02, d - 0.24).box('gold', 0, 0.06, 0, w + 0.06, 0.12, d + 0.06);
  for (let k = 1; k < 6; k++) o.box('white', 0, h - 0.025, -d / 2 + 0.12 + k * (d - 0.24) / 6, w - 0.5, 0.004, 0.012);
  for (const s of [-1, 1]) { o.cyl('gold', 0, h + 0.1, s * (d / 2 - 0.05), 0.022, w - 0.1, [0, 0, Q]); for (let k = 0; k <= 8; k++) o.cyl('gold', -w / 2 + 0.05 + k * (w - 0.1) / 8, h + 0.04, s * (d / 2 - 0.05), 0.015, 0.12); }
  for (let k = 0; k < 12; k++) o.box(k % 2 ? 'white' : 'black', w / 2 - 0.7, h - 0.022, -d / 2 + 0.12 + (k + 0.5) * (d - 0.24) / 12, 0.1, 0.005, (d - 0.24) / 12);
  o.box('steel', -w / 2 + 0.55, h + 0.12, 0, 0.06, 0.3, d - 0.2).box('red', -w / 2 + 0.55, h + 0.29, 0, 0.1, 0.05, d - 0.14).cyl('steel', w / 2 - 0.7, h + 0.35, d / 2 - 0.05, 0.02, 0.7).box('red', w / 2 - 0.6, h + 0.6, d / 2 - 0.05, 0.2, 0.14, 0.01);
  for (let k = 0; k < 14; k++) o.ball(k % 2 ? 'amber' : 'lampR', -w / 2 + 0.3 + k * (w - 0.6) / 13, h - 0.25, d / 2 + 0.005, 0.035);
}
/** Чемпион Электроипподрома «Метеор» на постаменте: механический рысак в эмали, голова к дорожке (баг #144 — был непонятный робот) */
function horseStatue(o: Local) {
  const y = 0.45; o.cyl('marble', 0, 0.2, 0, 0.75, 0.4, undefined, 0.85, 28).cyl('gold', 0, 0.42, 0, 0.77, 0.05, undefined, 0.77, 28).box('gold', 0, 0.2, 0.83, 0.7, 0.2, 0.02);
  o.cyl('red', 0, y + 0.98, 0, 0.27, 1.15, [0, 0, Q], 0.27, 18).ball('red', 0.56, y + 1, 0, 0.3).ball('red', -0.56, y + 0.98, 0, 0.29).box('cream', 0, y + 1.0, 0, 0.9, 0.08, 0.56).box('velvet', 0.05, y + 1.27, 0, 0.45, 0.06, 0.5);
  o.box('red', 0.84, y + 1.3, 0, 0.24, 0.55, 0.22, [0, 0, -0.8]).box('red', 1.1, y + 1.5, 0, 0.48, 0.2, 0.19, [0, 0, -0.4]).ball('lampR', 1.08, y + 1.57, 0.1, 0.035).ball('lampR', 1.08, y + 1.57, -0.1, 0.035);
  for (const s of [-1, 1]) o.box('steel', 0.98, y + 1.7, s * 0.07, 0.05, 0.14, 0.04, [0, 0, -0.3]); for (let k = 0; k < 5; k++) o.box('gold', 0.6 + k * 0.08, y + 1.2 + k * 0.085, 0, 0.1, 0.09, 0.03, [0, 0, -0.8]);
  for (const [lx, lz, kick] of [[0.55, 0.15, 0.7], [0.55, -0.15, 0], [-0.55, 0.15, 0], [-0.55, -0.15, -0.35]] as const) {   // передняя правая поднята в рысь, задняя левая отставлена
    const kx = lx + Math.sin(kick) * 0.17, ky = y + 0.72 - Math.cos(kick) * 0.17; o.cyl('steel', (lx + kx) / 2, (y + 0.86 + ky) / 2, lz, 0.05, 0.36, [0, 0, kick]).ball('dark', kx, ky, lz, 0.06);
    const fx = kx + (kick > 0 ? 0.15 : 0), fy = kick > 0 ? ky - 0.22 : y + 0.06; o.cyl('steel', (kx + fx) / 2, (ky + fy) / 2, lz, 0.04, Math.hypot(fx - kx, fy - ky), [0, 0, Math.atan2(fx - kx, ky - fy)]).cyl('dark', fx, fy, lz, 0.06, 0.1, undefined, 0.07);
  }
  o.cyl('steel', -0.95, y + 0.95, 0, 0.02, 0.5, [0, 0, -0.9]).cyl('gold', -1.15, y + 0.78, 0, 0.06, 0.35, [0, 0, -0.5], 0.02);
}
/** Музыкальный автомат «Мелодия»: деревянный корпус с аркой, неоновые трубки, решётка динамика */
function jukebox(o: Local) {
  o.box('wood', 0, 0.6, 0, 1.1, 1.2, 0.6).cyl('wood', 0, 1.2, 0, 0.55, 0.6, [Q, 0, 0], 0.55, 28).cyl('glass', 0, 1.2, 0.31, 0.44, 0.02, [Q, 0, 0], 0.44, 28).ring('lampP', 0, 1.2, 0.33, 0.5, 0.03).ring('amber', 0, 1.2, 0.33, 0.36, 0.02);
  for (const s of [-1, 1]) o.box('lampB', s * 0.48, 0.7, 0.31, 0.06, 1, 0.02).box('gold', s * 0.56, 0.6, 0, 0.03, 1.2, 0.62);
  o.box('grate', 0, 0.38, 0.305, 0.7, 0.4, 0.02).box('cream', 0, 0.82, 0.31, 0.6, 0.18, 0.02).box('gold', 0, 1.0, 0.31, 0.8, 0.05, 0.03).cyl('black', 0, 1.2, 0.32, 0.18, 0.01, [Q, 0, 0], 0.18, 24).cyl('red', 0, 1.2, 0.33, 0.05, 0.01, [Q, 0, 0], 0.05, 12);
}
/** Барабан бетономешалки изнутри (бар «Сто грамм», баг #120): свод из бетонных плит, жёлтые обручи, лопасти над головой, торцы-диски, проём двери */
function barVault(b: Build, H: Hall) {
  const { r, axis } = BAR_VAULT, x = H.cx, L = H.x1 - H.x0, a0 = -Math.asin(axis / r), n = 24, da = (PI - 2 * a0) / n;
  for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) * da, R = r + 0.07; b.box(i < 2 || i > n - 3 ? 'concrete' : 'steelRound', x, axis + R * Math.sin(a), R * Math.cos(a), L + 0.2, 0.14, 2 * R * Math.sin(da / 2) + 0.05, [PI / 2 - a, 0, 0], 3); }   // крашеный лист; схватившийся бетон остался только внизу
  for (let k = 1; k < 6; k++) b.torus('dark', x - L / 2 + k * L / 6, axis, 0, r - 0.005, 0.02, [0, Q, 0]);   // сварные швы
  for (let k = 0; k < 5; k++) b.torus(k % 2 ? 'rib' : 'yellow', x - L / 2 + 0.4 + k * (L - 0.8) / 4, axis, 0, r - 0.04, 0.09, [0, Q, 0]);
  for (let k = 0; k < 30; k++) { const a = 0.35 + ((k * 0.37) % 1) * (PI - 0.7), R = r - 0.14; b.box('rust', x - L / 2 + 0.7 + k * (L - 1.4) / 29, axis + R * Math.sin(a), R * Math.cos(a), 0.05, 0.28, 0.9, [PI / 2 - a, 0, 0]); }   // лопасти по спирали
  for (const s of [-1, 1]) { b.cyl('steelRound', x + s * (L / 2 + 0.06), axis, 0, r + 0.15, 0.12, [0, 0, Q], r + 0.15, 40); for (let q = 0; q < 6; q++) b.box('dark', x + s * (L / 2 - 0.015), axis, 0, 0.02, 2 * r - 0.1, 0.05, [q * PI / 6, 0, 0]); b.torus('rust', x + s * (L / 2 - 0.02), axis, 0, r - 0.1, 0.06, [0, Q, 0]); }
  const z1 = H.z1; b.box('concrete', x, 1.8, z1 + 0.07, 4.4, 3.6, 0.12); for (const s of [-1, 1]) b.box('concrete', x + s * 2.2, 1.8, z1 + 0.62, 0.12, 3.6, 1.24); b.box('concrete', x, 3.62, z1 + 0.62, 4.52, 0.12, 1.24);   // плоская переборка с дверью
}
/** Отделка: ковры, потолки, люстры, провода */
function decor(b: Build, H: Hall) {
  const x = H.cx, P = (m: Mat, X: number, y: number, z: number, w: number, h: number, d: number, r?: [number, number, number]) => b.box(m, x + X, y, z, w, h, d, r);
  // двери на улицу
  if (!OWN_SHELL.has(H.id) && H.id !== 'podkova' && H.id !== 'shack') { P('wood', 0, 1.5, H.z1 - 0.29, 3, 3, 0.1); P('gold', 0, 3.1, H.z1 - 0.3, 3.5, 0.2, 0.16); for (const s of [-1, 1]) { P('gold', s * 1.65, 1.55, H.z1 - 0.3, 0.2, 3.1, 0.16); P('gold', s * 0.16, 1.25, H.z1 - 0.38, 0.05, 0.7, 0.06); } P('black', 0, 1.5, H.z1 - 0.345, 0.03, 3, 0.01); }   // залы Шпиля: свои двери (SpireHalls.tsx)
  if (H.id === 'cosmos') {
    P('carpetR', 0, 0.012, 9.6, 3, 0.024, 13.6); for (const s of [-1, 1]) { P(s < 0 ? 'lampB' : 'lampP', s * 19.6, 4.6, 0, 0.05, 0.08, 33); P('lampB', 0, 5.2, s * 16.6, 39, 0.08, 0.05); P('gold', s * 1.55, 0.02, 9.6, 0.06, 0.03, 13.6); }
    for (const [tx, tz] of [[-10.5, -5], [-10.5, 4], [8.6, -5], [8.6, 4], [14.6, 11]]) { b.cyl('dark', x + tx, 5.9, tz, 0.02, 4.2); b.cyl('gold', x + tx, 3.9, tz, 0.62, 0.26, undefined, 0.2, 24); b.cyl('lamp', x + tx, 3.76, tz, 0.52, 0.03, undefined, 0.52, 24); }
    b.torus('steel', x, 7.9, 0, 4, 0.18, [Q, 0, 0]); b.torus('lampP', x, 7.7, 0, 3.8, 0.05, [Q, 0, 0]); for (let k = 0; k < 8; k++) { const a = k / 8 * PI * 2; P('steel', Math.sin(a) * 2.6, 7.9, Math.cos(a) * 2.6, 0.12, 0.12, 2.8, [0, a, 0]); }
    // живой подвесной планетарий Солнечной системы вокруг ракеты — CosmosShow.tsx (#151); здесь — золотые столбики VIP-дорожки к подиуму
    for (const s of [-1, 1]) for (const pz of [5.8, 8.8, 11.8, 14.8]) { b.cyl('gold', x + s * 1.72, 0.48, pz, 0.035, 0.96); b.sphere('gold', x + s * 1.72, 0.99, pz, 0.055); }
    for (const s of [-1, 1]) b.cyl('velvet', x + s * 1.72, 0.86, 10.3, 0.02, 9.0, [Q, 0, 0]);
  }
  if (H.id === 'slots') {
    for (const s of [-7, 0, 7]) { P('yellow', s, 5.5, 0, 0.5, 0.4, 23.4); for (const z of [0, 4]) { b.cyl('dark', x + s, 4.9, z, 0.02, 1); b.cyl('green', x + s, 4.35, z, 0.5, 0.2, undefined, 0.15, 20); b.cyl('lamp', x + s, 4.24, z, 0.4, 0.03, undefined, 0.4, 20); } P('hazard', s, 0.012, 1.9, 3.4, 0.024, 9); P('floorTech', s, 0.016, 1.9, 3.1, 0.028, 8.7); }
    P('steel', 0, 5.1, 6, 27, 0.25, 0.3); P('yellow', -4, 4.9, 6, 1.2, 0.5, 0.8); b.cyl('dark', x - 4, 4, 6, 0.02, 1.6); b.torus('steel', x - 4, 3.1, 6, 0.16, 0.04); for (const s of [-1, 1]) P('lampG', s * 13.65, 3.4, 0, 0.04, 0.06, 22);
  }
  if (H.id === 'bar') {   // в барабане: гирлянда вдоль оси, «пасть» барабана на западном торце, доска «Дела» на восточном
    barVault(b, H); for (const z of [-1.3, 1.3]) { b.cyl('black', x, 5.9, z, 0.012, 13, [0, 0, Q]); for (let k = 0; k < 9; k++) { const X = -6 + k * 1.5; b.cyl('black', x + X, 5.75, z, 0.006, 0.3); b.sphere('lamp', x + X, 5.56, z, 0.07); } }
    b.torus('yellow', x - 6.92, 3.4, 0, 2.1, 0.12, [0, Q, 0]); b.torus('dark', x - 6.94, 3.4, 0, 1.4, 0.05, [0, Q, 0]); for (let k = 0; k < 6; k++) P('rust', -6.9, 0.6 + k * 0.5, -2.2 + k * 0.15, 0.06, 0.04, 1.6);
    P('wood', 6.92, 1.75, -0.4, 0.08, 1.3, 1.9); for (let k = 0; k < 7; k++) P(k % 3 ? 'white' : 'yellow', 6.86, 1.45 + (k % 3) * 0.32, -1.1 + (k % 4) * 0.45, 0.02, 0.26, 0.34, [(hash(k, 2) - 0.5) * 0.3, 0, 0]);
  }
  if (H.id === 'sun') {
    P('hazard', 0, 0.012, -4.9, 6.4, 0.02, 0.3);   // кабина лифта у южной стены — SpireHalls.tsx
    for (const s of [-1, 1]) { for (const z of [-3, 3]) { P('steel', s * 5, 6.7, z, 1.8, 0.1, 0.4); P('lamp', s * 5, 6.63, z, 1.6, 0.05, 0.24); } b.cyl('copper', x + s * 7.6, 6.5, 0, 0.16, 21, [Q, 0, 0]); }
  }
  if (H.id === 'aurora') {
    b.cyl('gold', x, 8.3, 13, 0.04, 1.4); for (const [r, y] of [[1.9, 7.4], [1.2, 7.8], [0.6, 8.1]]) { b.torus('gold', x, y, 13, r, 0.05, [Q, 0, 0]); for (let k = 0; k < r * 11; k++) { const a = k / (r * 11) * PI * 2; b.sphere('lamp', x + Math.sin(a) * r, y + 0.13, 13 + Math.cos(a) * r, 0.07); b.cyl('glass', x + Math.sin(a) * r, y - 0.16, 13 + Math.cos(a) * r, 0.02, 0.24); } }
    P('gold', 0, 7.9, -14.1, 27, 0.5, 0.4); P('velvet', 0, 7.2, -14.2, 26.6, 1.2, 0.2); for (let k = 0; k < 13; k++) b.sphere('gold', x - 12 + k * 2, 6.6, -14.1, 0.1);
    P('navy', 0, 4.8, -23.6, 26, 7.8, 0.1); b.cyl('lamp', x + 5, 5.8, -23.5, 1, 0.06, [Q, 0, 0], 1, 32); for (let k = 0; k < 40; k++) b.sphere('lamp', x - 12.6 + hash(k, 1) * 25, 3 + hash(k, 2) * 5, -23.5, 0.035); for (const s of [-1, 1]) P('carpetB', s * 10.75, 0.012, -3, 2.2, 0.024, 19);
    for (const [dx, dz, w] of HALL_DOORS) for (const s of [-1, 1]) b.box('gold', dx + s * (w / 2 - 0.05), 1.7, dz, 0.2, 3.4, 0.7);
  }
  if (H.id === 'clinic') { for (const s of [-1, 1]) for (const z of [-6, 0, 6]) P('lamp', s * 6, 4.94, z, 2, 0.04, 0.4); P('emerald', 0, 0.012, 2, 3, 0.024, 18); P('hazard', 6, 0.012, -9.9, 3.8, 0.02, 0.3); }
  if (H.id === 'tseh') {
    for (const sx of [-12, 0, 12]) { b.cyl('dark', x + sx, 5.5, -1, 0.01, 1); b.cyl('green', x + sx, 4.95, -1, 0.35, 0.14, undefined, 0.12); b.sphere('amber', x + sx, 4.85, -1, 0.08); }
    P('hazard', 0, 0.012, -4.1, 24, 0.02, 0.2); P('hazard', 0, 0.012, -1.9, 24, 0.02, 0.2); P('hazard', -9, 0.012, -9.9, 3.8, 0.02, 0.3);
    for (const s of [-1, 1]) b.cyl('copper', x + s * 16.2, 5.2, 0, 0.12, 23, [Q, 0, 0]);
  }
  if (H.id === 'house7') {   // стена в сад: стекло во всю ширину, за ним — газон и забор
    P('glass', 4, 1.6, H.z1 - 0.38, 14, 3, 0.03);   // сад за стеклом — GardenGlass
    for (let k = 0; k <= 4; k++) P('steel', -3 + k * 3.5, 1.6, H.z1 - 0.4, 0.06, 3.2, 0.06);
    P('carpetB', -2, 0.012, -3, 5, 0.024, 4);
  }
  if (H.id === 'podkova') {   // дверь обита дерматином на латунных гвоздях; лампочки на проводах, жестяные абажуры; плакаты, пятна сырости, провода по стенам
    const dz = H.z1 - 0.27; P('wood', 0, 1.2, dz, 1.6, 2.4, 0.06); P('leather', 0, 1.15, dz - 0.04, 1.36, 2.2, 0.04); for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) b.sphere('gold', x - 0.5 + c * 0.33, 0.3 + r * 0.36, dz - 0.07, 0.018);
    P('steel', 0.55, 1.05, dz - 0.09, 0.04, 0.24, 0.05);
    for (const [X, z] of [[-4.5, -1.6], [2.6, -3.6], [3, 2], [-1, 3.6]]) { b.cyl('black', x + X, 3.0, z, 0.008, 0.4); b.cyl('rust', x + X, 2.78, z, 0.06, 0.12, undefined, 0.26, 12); b.sphere('lamp', x + X, 2.68, z, 0.06); }
    b.cyl('black', x - 4.5, 3.13, 0.4, 0.008, 7.2, [Q, 0, 0]); b.cyl('black', x + 6.72, 2.9, 0, 0.01, 11, [Q, 0, 0]);
    for (const [X, y, z, m] of [[-6.73, 1.9, 2.6, 'wine'], [6.73, 2.0, -1.2, 'cloth'], [6.73, 1.7, 0.2, 'burlap']] as [number, number, number, Mat][]) P(m, X, y, z, 0.02, 0.9, 0.62, [(hash(y, z) - 0.5) * 0.12, 0, 0]);
    P('kafelGrime', 1.4, 0.013, 0.4, 3.2, 0.02, 2.4); P('rust', -2.2, 3.12, -5.72, 2.6, 0.06, 0.02);
  }
  if (H.id === 'shack') {   // окно заткнуто тряпкой, лампочка на проводе, бельё на верёвке
    // дверь из досок на трёх перекладинах, тряпичный половик, земля у порога
    for (let k = 0; k < 5; k++) P('woodOut', -0.4 + k * 0.2, 1, H.z1 - 0.29, 0.19, 2, 0.05); for (const y of [0.35, 1.05, 1.75]) P('rust', 0, y, H.z1 - 0.33, 1, 0.09, 0.03); P('rust', 0.36, 1, H.z1 - 0.36, 0.05, 0.18, 0.05);
    for (let k = 0; k < 9; k++) P((['wine', 'burlap', 'teal', 'cloth'] as Mat[])[k % 4], -1 + k * 0.25, 0.012, 1.3, 0.25, 0.024, 1.2); b.stain(x + 0.3, 0.02, H.z1 - 1, 0.9); b.stain(x - 4, 0.021, 2.4, 0.7);
    P('burlap', 3, 1.5, H.z0 + 0.3, 1.2, 0.8, 0.04); b.cyl('black', x, 2.3, -0.5, 0.008, 0.6); b.sphere('amber', x, 2.0, -0.5, 0.05); b.cyl('black', x + 1, 2.45, -4.5, 0.008, 6, [0, 0, Q]);   // бельё над нарами у северной стены — выше головы
    for (let k = 0; k < 4; k++) P((['cloth', 'wine', 'burlap', 'sky'] as Mat[])[k], -1.4 + k * 1.6, 2.15, -4.5, 0.5, 0.55, 0.02);
  }
}
function makeHall(H: Hall) {
  return (b: Build) => {
    const s = STYLE[H.id], cz = (H.z0 + H.z1) / 2, w = H.x1 - H.x0, d = H.z1 - H.z0, [fm, uv] = FLOOR[H.id];
    if (!OWN_SHELL.has(H.id)) for (const q of HALL_BOXES) if (q.kind === 'wall' && q.x > H.x0 - 1 && q.x < H.x1 + 1 && H.id !== 'bar' && !LUX_WALLS.has(H.id)) wall(b, q, s);   // бар — круглый свод (barVault); стены и пол залов Шпиля — SpireHalls.tsx
    if (!OWN_SHELL.has(H.id)) b.box(fm, H.cx, -0.05, cz, w + 0.5, 0.1, d + 0.5, undefined, uv); if (H.id !== 'cosmos' && H.id !== 'bar' && H.id !== 'aurora' && !OWN_SHELL.has(H.id)) b.box(CEIL[H.id] ?? 'ceil', H.cx, H.h + 0.08, cz, w + 0.5, 0.16, d + 0.5);
    HALL_FURN[H.id].forEach((f, i) => draw(b, f, i)); decor(b, H);
  };
}

// ——— живое ———
/** Материалы набора хранят затенение в вершинах; у отдельных деталей его нет — им копия без него */
const plains = new Map<Mat, THREE.MeshStandardMaterial>();
const plain = (m: Mat) => { let c = plains.get(m); if (!c) { c = (M()[m] as THREE.MeshStandardMaterial).clone(); c.vertexColors = false; plains.set(m, c); } return c; };
/** Светящаяся вывеска */
function Neon({ text, pos, rot = 0, w = 4, color = '#7fe0ff' }: { text: string; pos: [number, number, number]; rot?: number; w?: number; color?: string }) {
  const map = useMemo(() => pic(1024, 200, g => { g.fillStyle = '#05070d'; g.fillRect(0, 0, 1024, 200); g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 130; g.font = `700 ${px}px ${FONT}`; const tw = g.measureText(text).width; if (tw > 940) g.font = `700 ${px *= 940 / tw}px ${FONT}`; g.shadowColor = color; g.shadowBlur = 34; g.strokeStyle = color; g.lineWidth = 5; g.strokeText(text, 512, 104); g.shadowBlur = 0; g.fillStyle = color; g.fillText(text, 512, 104); g.globalAlpha = 0.3; g.fillStyle = '#fff'; g.fillText(text, 512, 104); }), [text, color]);   // буквы цвета вывески: залитые белым, все вывески были одинаковы
  return <mesh position={pos} rotation-y={rot} raycast={noRay}><planeGeometry args={[w, w * 200 / 1024]} /><meshStandardMaterial map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={1.4} roughness={0.4} /></mesh>;
}
function Wheel({ x, z }: { x: number; z: number }) {
  const g = useRef<THREE.Group>(null!), ball = useRef<THREE.Mesh>(null!);
  const map = useMemo(() => pic(512, 512, c => { for (let i = 0; i < 37; i++) { c.fillStyle = i ? i % 2 ? '#a8241c' : '#14161a' : '#1f8a4a'; c.beginPath(); c.moveTo(256, 256); c.arc(256, 256, 250, i / 37 * PI * 2, (i + 1) / 37 * PI * 2); c.fill(); c.save(); c.translate(256, 256); c.rotate((i + 0.5) / 37 * PI * 2); c.fillStyle = '#f4ecd8'; c.font = `700 24px ${FONT}`; c.textAlign = 'center'; c.translate(222, 0); c.rotate(Q); c.fillText(String(i * 7 % 37), 0, 8); c.restore(); } c.fillStyle = '#6a3e1e'; c.beginPath(); c.arc(256, 256, 130, 0, 7); c.fill(); }), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime; g.current.rotation.y = t * 0.8; const r = 0.4; ball.current.position.set(x + Math.sin(-t * 1.9) * r, 1.09, z + Math.cos(-t * 1.9) * r); });
  return <><group ref={g} position={[x, 1.05, z]}><mesh rotation-x={-Q}><circleGeometry args={[0.45, 40]} /><meshStandardMaterial map={map} roughness={0.35} /></mesh><mesh position={[0, 0.07, 0]} material={plain('gold')}><cylinderGeometry args={[0.03, 0.06, 0.14, 12]} /></mesh>{[0, 1].map(i => <mesh key={i} position={[0, 0.1, 0]} rotation={[0, i * Q, Q]} material={plain('gold')}><cylinderGeometry args={[0.012, 0.012, 0.3, 8]} /></mesh>)}</group><mesh ref={ball} material={plain('white')}><sphereGeometry args={[0.022, 10, 8]} /></mesh></>;
}
/** Звёздный купол «Космоса» */
function StarCeil() {
  const map = useMemo(() => pic(1024, 1024, g => { const a = g.createRadialGradient(512, 512, 60, 512, 512, 720); a.addColorStop(0, '#27346e'); a.addColorStop(0.5, '#10163a'); a.addColorStop(1, '#070918'); g.fillStyle = a; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 900; i++) { g.fillStyle = `hsla(${200 + hash(i, 1) * 60},80%,${75 + hash(i, 2) * 25}%,${0.3 + hash(i, 3) * 0.7})`; g.beginPath(); g.arc(hash(i, 4) * 1024, hash(i, 5) * 1024, 0.6 + hash(i, 6) ** 4 * 4, 0, 7); g.fill(); } }), []), H = HALLS.cosmos;
  return <mesh position={[H.cx, H.h, 0]} rotation-x={Q} raycast={noRay}><planeGeometry args={[H.x1 - H.x0, H.z1 - H.z0]} /><meshBasicMaterial map={map} toneMapped={false} /></mesh>;
}
/** Мозаика-портрет Лучинского: глаза-прожекторы следят за вами */
function Mosaic() {
  const H = HALLS.spire, eyes = useRef<THREE.Group[]>([]), to = useMemo(() => new THREE.Vector3(), []);
  const map = useMemo(() => pic(960, 780, g => {
    // рисуем портрет крупно, потом собираем из плиток
    const p = document.createElement('canvas'); p.width = 96; p.height = 78; const c = p.getContext('2d')!, e = (x: number, y: number, rx: number, ry: number, col: string, r = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, r, 0, 7); c.fill(); };
    c.fillStyle = '#b5772a'; c.fillRect(0, 0, 96, 78); for (let i = 0; i < 24; i++) { c.save(); c.translate(48, 34); c.rotate(i / 24 * PI * 2); c.fillStyle = i % 2 ? '#e2a63a' : '#c98a2c'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -90); c.lineTo(9, -90); c.fill(); c.restore(); }
    c.fillStyle = '#23406a'; c.beginPath(); c.moveTo(8, 78); c.quadraticCurveTo(14, 58, 38, 54); c.lineTo(58, 54); c.quadraticCurveTo(82, 58, 88, 78); c.fill(); c.fillStyle = '#efe6cf'; c.beginPath(); c.moveTo(38, 54); c.lineTo(48, 74); c.lineTo(58, 54); c.fill(); c.fillStyle = '#a8241c'; c.beginPath(); c.moveTo(45, 58); c.lineTo(51, 58); c.lineTo(53, 78); c.lineTo(43, 78); c.fill();
    e(48, 34, 17, 22, '#dba77c'); e(48, 47, 11, 9, '#cf9568'); e(31, 35, 3, 5, '#cf9568'); e(65, 35, 3, 5, '#cf9568'); c.fillStyle = '#e9dfca'; c.beginPath(); c.moveTo(30, 30); c.quadraticCurveTo(30, 8, 50, 9); c.quadraticCurveTo(70, 9, 66, 30); c.quadraticCurveTo(62, 17, 46, 18); c.quadraticCurveTo(35, 19, 30, 30); c.fill();
    c.fillStyle = '#b9ad94'; c.fillRect(36, 26, 9, 2); c.fillRect(52, 26, 9, 2); e(40.5, 32, 5, 3.4, '#f6efdc'); e(56, 32, 5, 3.4, '#f6efdc'); e(48, 39, 3, 5, '#c98e62'); c.fillStyle = '#e9dfca'; c.beginPath(); c.moveTo(37, 45); c.quadraticCurveTo(48, 40, 59, 45); c.quadraticCurveTo(48, 48, 37, 45); c.fill(); c.strokeStyle = '#7a3524'; c.lineWidth = 1.4; c.beginPath(); c.arc(48, 44, 7, 0.4, PI - 0.4); c.stroke();
    const d = c.getImageData(0, 0, 96, 78).data; g.fillStyle = '#4a3a28'; g.fillRect(0, 0, 960, 780); for (let y = 0; y < 78; y++) for (let x = 0; x < 96; x++) { const i = (y * 96 + x) * 4, k = 0.86 + hash(x, y) * 0.28; g.fillStyle = `rgb(${d[i] * k | 0},${d[i + 1] * k | 0},${d[i + 2] * k | 0})`; g.fillRect(x * 10 + 1, y * 10 + 1, 8.4, 8.4); }
  }), []);
  const beam = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff6df', emissive: '#ffdf9a', emissiveIntensity: 3 }), []);
  useFrame(({ clock }) => { if (hallAt(net.me.x)?.id !== 'spire') return; to.set(net.me.x, 1.5, net.me.z); for (const e of eyes.current) if (e) e.lookAt(to); beam.emissiveIntensity = Math.sin(clock.elapsedTime * 0.7) > 0.985 ? 0.2 : 3; });
  const S = 12.4 / 96, at = (px: number, py: number): [number, number, number] => [H.cx + (px - 48) * S, 11.7 - py * S, -15.5];
  return <><mesh position={[H.cx, 11.7 - 39 * S, -15.6]} raycast={noRay}><planeGeometry args={[96 * S, 78 * S]} /><meshStandardMaterial map={map} roughness={0.35} metalness={0.15} /></mesh>
    {[40.5, 56].map((px, i) => <group key={px} position={at(px, 32)} ref={e => { if (e) eyes.current[i] = e; }}><mesh material={plain('dark')} raycast={noRay}><sphereGeometry args={[0.3, 20, 14]} /></mesh><mesh position={[0, 0, 0.22]} material={beam} raycast={noRay}><sphereGeometry args={[0.16, 16, 12]} /></mesh></group>)}</>;
}
/** Гвардеец Шпиля: высокий парадный робот в кивере — мундир с портупеями и эполетами, белые перчатки, алебарда; голова следит за гостем (баг #155) */
function Guard({ f }: { f: HallFurn }) {
  const head = useRef<THREE.Group>(null!); useFrame(() => { const a = Math.atan2(net.me.x - f.x, net.me.z - f.z) - f.yaw; head.current.rotation.y += (Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(a), Math.cos(a)))) - head.current.rotation.y) * 0.04; });
  const B = ({ m, p, s, r }: { m: Mat; p: [number, number, number]; s: [number, number, number]; r?: [number, number, number] }) => <mesh position={p} rotation={r} material={plain(m)} castShadow raycast={noRay}><boxGeometry args={s} /></mesh>;
  const C = ({ m, p, r, r2 = r, h, rot, seg = 16 }: { m: Mat; p: [number, number, number]; r: number; r2?: number; h: number; rot?: [number, number, number]; seg?: number }) => <mesh position={p} rotation={rot} material={plain(m)} castShadow raycast={noRay}><cylinderGeometry args={[r2, r, h, seg]} /></mesh>;
  const Ball = ({ m, p, r, s }: { m: Mat; p: [number, number, number]; r: number; s?: [number, number, number] }) => <mesh position={p} scale={s} material={plain(m)} castShadow raycast={noRay}><sphereGeometry args={[r, 14, 10]} /></mesh>;
  return <group position={[f.x, 0, f.z]} rotation-y={f.yaw}>
    {[-0.15, 0.15].map(x => <group key={x}><B m="black" p={[x, 0.07, 0.04]} s={[0.17, 0.14, 0.3]} /><Ball m="black" p={[x, 0.08, 0.18]} r={0.085} s={[1, 0.8, 1]} /><C m="black" p={[x, 0.3, 0]} r={0.09} r2={0.085} h={0.34} /><C m="white" p={[x, 0.72, 0]} r={0.085} r2={0.1} h={0.62} /><B m="red" p={[x + (x < 0 ? -0.1 : 0.1), 0.72, 0]} s={[0.015, 0.6, 0.04]} /></group>)}
    <C m="white" p={[0, 1.08, 0]} r={0.21} r2={0.23} h={0.16} /><C m="red" p={[0, 1.42, 0]} r={0.23} r2={0.29} h={0.6} seg={20} /><C m="red" p={[0, 1.08, 0]} r={0.26} r2={0.23} h={0.2} seg={20} />
    <C m="gold" p={[0, 1.15, 0]} r={0.245} h={0.07} seg={20} /><B m="gold" p={[0, 1.15, 0.245]} s={[0.12, 0.09, 0.02]} />{[0, 1, 2, 3, 4].map(i => <Ball key={i} m="gold" p={[0, 1.24 + i * 0.1, 0.265 + i * 0.006]} r={0.018} />)}
    {[-1, 1].flatMap(s => [0.27, -0.27].map(z => <B key={s + ':' + z} m="white" p={[0, 1.44, z]} s={[0.06, 0.74, 0.02]} r={[0, 0, s * 0.6]} />))}
    <C m="gold" p={[0, 1.76, 0]} r={0.13} r2={0.11} h={0.1} /><C m="red" p={[0, 1.79, 0]} r={0.14} h={0.07} />
    {[-1, 1].map(s => <group key={s}>
      <C m="gold" p={[s * 0.33, 1.71, 0]} r={0.11} h={0.05} />{[0, 1, 2, 3, 4, 5].map(i => <C key={i} m="gold" p={[s * 0.33 + Math.cos(i) * 0.1, 1.64, Math.sin(i) * 0.08]} r={0.008} h={0.1} seg={6} />)}
      <C m="red" p={[s * 0.36, 1.42, 0]} r={0.075} r2={0.085} h={0.5} rot={[0, 0, s * 0.08]} /><C m="red" p={[s * 0.39, 1.0, 0.05]} r={0.065} r2={0.075} h={0.38} rot={[-0.2, 0, s * 0.04]} /><C m="gold" p={[s * 0.4, 0.83, 0.08]} r={0.075} h={0.05} />
      <Ball m="white" p={[s * 0.4, 0.75, 0.09]} r={0.075} s={[0.9, 1.1, 1]} /></group>)}
    <C m="steel" p={[0.42, 1.35, 0.13]} r={0.018} h={2.5} /><B m="gold" p={[0.42, 2.66, 0.13]} s={[0.03, 0.26, 0.12]} /><C m="gold" p={[0.42, 2.82, 0.13]} r={0.02} r2={0.002} h={0.18} seg={8} /><C m="gold" p={[0.42, 0.12, 0.13]} r={0.03} h={0.06} />
    <group ref={head} position={[0, 1.98, 0]}>
      <Ball m="steel" p={[0, 0, 0]} r={0.17} s={[0.95, 1.05, 1]} /><B m="black" p={[0, 0.03, 0.135]} s={[0.24, 0.07, 0.05]} /><B m="amber" p={[0, 0.03, 0.162]} s={[0.2, 0.035, 0.01]} /><B m="dark" p={[0, -0.08, 0.15]} s={[0.1, 0.02, 0.02]} />
      <C m="black" p={[0, 0.34, 0]} r={0.19} r2={0.21} h={0.42} seg={20} /><C m="gold" p={[0, 0.14, 0]} r={0.19} h={0.03} seg={20} /><C m="black" p={[0, 0.13, 0.12]} r={0.13} h={0.02} rot={[0.25, 0, 0]} seg={18} />
      <Ball m="gold" p={[0, 0.34, 0.2]} r={0.07} s={[1, 1.15, 0.3]} /><C m="red" p={[0, 0.66, 0]} r={0.045} r2={0.06} h={0.22} seg={10} /><Ball m="white" p={[0, 0.78, 0]} r={0.06} />
      {[-1, 1].map(s => <B key={s} m="gold" p={[s * 0.16, 0.0, 0.05]} s={[0.015, 0.28, 0.02]} r={[0.3, 0, 0]} />)}
    </group>
  </group>;
}
/** Занавес «Авроры»: раздвинут, пока идёт представление; тогда же включается свет сцены и гаснет зал */
function Curtain() {
  const H = HALLS.aurora, g = useRef<THREE.Group[]>([]), k = useRef(show() ? 1 : 0);
  const geo = useMemo(() => { const p = new THREE.PlaneGeometry(13, 5.8, 90, 1), a = p.attributes.position; for (let i = 0; i < a.count; i++) a.setZ(i, Math.sin(a.getX(i) * 5) * 0.14); p.computeVertexNormals(); const c = new Float32Array(a.count * 3).fill(1); p.setAttribute('color', new THREE.BufferAttribute(c, 3)); return p; }, []);
  const mat = useMemo(() => { const m = M().velvet.clone(); m.side = THREE.DoubleSide; return m; }, []);
  useFrame(({ clock }, dt) => {
    const on = show(), t = clock.elapsedTime; k.current += ((on ? 1 : 0) - k.current) * Math.min(1, dt * 0.8); g.current.forEach((c, i) => { if (!c) return; const s = 1 - 0.8 * k.current, side = i ? 1 : -1; c.scale.x = s; c.position.x = H.cx + side * (13 - 6.5 * s); });
    const set = (n: string, v: number) => { const l = lampOf(n); if (l) l.intensity = v; }; set('aurHall', 26 - 20 * k.current); set('aurL', 3 + k.current * (26 + Math.sin(t * 1.3) * 12)); set('aurR', 3 + k.current * (26 + Math.sin(t * 1.3 + PI) * 12)); set('aurC', 4 + k.current * 26);
  });
  return <>{[0, 1].map(i => <group key={i} ref={e => { if (e) g.current[i] = e; }} position={[H.cx + (i ? 6.5 : -6.5), 3.85, -14.75]}><mesh geometry={geo} material={mat} castShadow raycast={noRay} /></group>)}</>;
}
const LOTO_GLASS = new THREE.MeshStandardMaterial({ color: PAL.lampMoon, transparent: true, opacity: 0.3, roughness: 0.12, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide });
/** Барабан «Спортлото» с шарами: стекло в шести латунных прутьях */
function Loto() {
  const g = useRef<THREE.Group>(null!); useFrame(({ clock }) => { g.current.rotation.x = clock.elapsedTime * 0.9; }); const x = HALLS.aurora.cx;
  return <group ref={g} position={[x, 1.75, 9.6]}><mesh rotation-z={Q} material={LOTO_GLASS}><cylinderGeometry args={[0.5, 0.5, 1.7, 24]} /></mesh>{[0, 1, 2, 3, 4, 5].map(i => <mesh key={`p${i}`} position={[0, Math.sin(i * PI / 3) * 0.51, Math.cos(i * PI / 3) * 0.51]} rotation-z={Q} material={plain('gold')}><cylinderGeometry args={[0.014, 0.014, 1.7, 8]} /></mesh>)}{[-0.85, 0.85].map(s => <mesh key={s} position={[s, 0, 0]} rotation={[0, Q, 0]} material={plain('gold')}><torusGeometry args={[0.5, 0.03, 8, 32]} /></mesh>)}{Array.from({ length: 22 }, (_, i) => <mesh key={i} position={[-0.75 + hash(i, 1) * 1.5, Math.sin(i * 2.4) * 0.36, Math.cos(i * 2.4) * 0.36]} material={plain((['red', 'yellow', 'white', 'teal'] as Mat[])[i % 4])}><sphereGeometry args={[0.07, 12, 8]} /></mesh>)}</group>;
}
/** Гость зала: стоит, сидит, танцует. Появляется, когда вы в этом зале; вечерние — только во время представления */
function Guest({ q }: { q: HallGuest }) {
  const g = useRef<THREE.Group>(null!), ch = useRef<Character | null>(null);
  useEffect(() => {
    let dead = false; void createCharacter({ ...npcLook({ id: 'guest', name: '', x: q.x, z: q.z, yaw: q.yaw, look: q.look }), outfit: 'work' as const, bracelet: false, weapon: false, anim: q.anim }).then(c => { if (dead) return c.dispose(); ch.current = c; for (let i = 0; i < 3; i++) c.update(hash(q.x, q.z)); g.current.add(c.root); });
    return () => { dead = true; ch.current?.dispose(); ch.current = null; };
  }, [q]);
  useFrame((_, dt) => { const on = !q.show || show(); g.current.visible = on; if (on) ch.current?.update(dt); });
  return <group ref={g} position={[q.x, q.y ?? 0, q.z]} rotation-y={q.yaw} />;
}

const EXTRA: Record<HallId, () => ReactNode> = {
  cosmos: () => { const x = HALLS.cosmos.cx; return <><StarCeil /><RocketHatch /><CasinoGames hall="cosmos" /><CosmosShow /><CasePlate />{([[-10.5, -6.5, 0], [-10.5, 2.5, 1], [8.6, -6.5, 2], [8.6, 2.5, 3]] as const).map(([a, z, k]) => <CasinoBot key={k} x={x + a} z={z} k={k} />)}<CasinoBot x={x + 17.9} z={-5} yaw={-Q} kind="bar" roam={2.6} /><Wheel x={x - 11.65} z={-5} /><Wheel x={x - 11.65} z={4} />
    <Neon text="КАЗИНО «КОСМОС»" pos={[x, 4.4, -16.6]} w={9} color="#ff5fc0" /><Neon text="НЕВЕСОМОСТЬ" pos={[x + 19.6, 3.6, -5]} rot={-Q} w={4.6} /><Neon text="КАССА" pos={[x - 14.5, 3.2, -15]} w={2.4} color="#ffd35a" /><Neon text="РУЛЕТКА" pos={[x - 10.5, 4.6, -0.5]} w={2.6} color="#ff6a5a" /><Neon text="СПУТНИК" pos={[x - 19.6, 3.3, -2.5]} rot={Q} w={5} /></>; },
  slots: () => { const x = HALLS.slots.cx; return <><CasinoGames hall="slots" /><OrdersBook /><Neon text="КАССА" pos={[x - 11.6, 3.2, -10.2]} w={2.2} color="#ffd35a" /><Neon text="КОСТИ" pos={[x + 13.6, 3, -6.2]} rot={-Q} w={2.4} color="#7dffb0" /><Stencil text="МЕТЕОР · ЧЕМПИОН 2076" pos={[x - 11.66, 0.25, 0]} rot={[0, Q, 0]} w={1.1} h={0.16} color={PAL.navy} /><Neon text="АВТОМАТИКА" pos={[x, 4.2, 11.6]} rot={PI} w={5.6} color="#7dffb0" /></>; },
  bar: () => { const x = HALLS.bar.cx; return <><Neon text="СТО ГРАММ" pos={[x - 6.86, 3.4, 0]} rot={Q} w={3.2} color={PAL.amber} /><Stencil text="ЖЕТОНЫ НЕ БЕРЁМ" pos={[x - 6.86, 2.05, 0.4]} rot={[0, Q, 0]} w={2.2} h={0.34} color={PAL.cream} /><Stencil text="ДЕЛА" pos={[x + 6.86, 2.62, -0.4]} rot={[0, -Q, 0]} w={1.2} h={0.36} color={PAL.cream} /><Stove /></>; },
  sun: () => <><SunHall /><SpireRoom id="sun" /></>,
  orbita: () => <SpireRoom id="orbita" />,
  apt58: () => { const x = HALLS.apt58.cx; return <><SpireRoom id="apt58" /><Stencil text="23 ОКТЯБРЯ" pos={[x + 2.2, 1.95, -7.66]} rot={[0, 0, 0]} w={0.46} h={0.16} color={PAL.rustDark} /></>; },
  clinic: () => { const x = HALLS.clinic.cx; return <><Neon text="ЗДОРОВЬЕ" pos={[x, 3.8, -11.6]} w={4.4} color={PAL.neonTeal} /><Stencil text="ГРУЗОВОЙ · ТОЛЬКО ПЕРСОНАЛ" pos={[x + 6, 3.6, -11.6]} rot={[0, 0, 0]} w={2.6} h={0.3} color={PAL.vaultYellow} /><Stencil text="РАДОНОВЫЕ ВАННЫ · ПО ЗАПИСИ" pos={[x, 3.4, 11.6]} rot={[0, PI, 0]} w={3.6} h={0.4} color={PAL.navy} /><ClinicCandles x={x} /></>; },
  tseh: () => { const x = HALLS.tseh.cx; return <><Stencil text="ЦЕХ № 1 · ПЛАН: МИЛЛИОН ГОСТЕЙ" pos={[x, 4.2, -11.7]} rot={[0, 0, 0]} w={6} h={0.6} color={PAL.vaultYellow} /><Stencil text="ДОЛГ ОТРАБАТЫВАЕТСЯ ЧЕСТНО" pos={[x + 4, 3.2, 11.7]} rot={[0, PI, 0]} w={4.4} h={0.4} color={PAL.cream} /><Stencil text="УСТАВ ВЫСТАВКИ · ПРАВИЛО 12: ОТРАБОТКА НЕ ДОЛЬШЕ ГОДА" pos={[x - 16.7, 2.4, 2]} rot={[0, Q, 0]} w={3.4} h={0.26} color={PAL.concrete} /></>; },
  house7: () => { const x = HALLS.house7.cx; return <><GardenGlass /><SpireRoom id="house7" /><Stencil text="ДОМ-АВТОМАТ «УЮТ»" pos={[x - 8, 2.7, -8.66]} rot={[0, 0, 0]} w={2.4} h={0.3} color={PAL.navy} /></>; },
  podkova: () => { const x = HALLS.podkova.cx; return <><CasinoGames hall="podkova" /><CasinoBot x={x + 4.7} z={-3.6} yaw={-Q} k={7} roam={0.3} />
    <Neon text="ПОДКОВА" pos={[x, 2.55, -5.7]} w={3.2} color={PAL.amber} /><Stencil text="В ДОЛГ НЕ ИГРАЕМ" pos={[x + 6.71, 2.35, 3.4]} rot={[0, -Q, 0]} w={2.4} h={0.32} color={PAL.cream} />
    <Stencil text="КАССА · ЖЕТОНЫ" pos={[x + 4.9, 2.75, 5.68]} rot={[0, PI, 0]} w={1.8} h={0.26} color={PAL.vaultYellow} /><Stencil text="КОСТИ" pos={[x + 2.6, 2.6, -5.72]} rot={[0, 0, 0]} w={1.2} h={0.3} color={PAL.neonTeal} /></>; },
  shack: () => { const x = HALLS.shack.cx; return <Stencil text="НЕ СОРИТЬ. ТУТ ЖИВУТ" pos={[x - 2, 1.7, -4.68]} rot={[0, 0, 0]} w={1.8} h={0.3} color={PAL.cream} />; },
  spire: () => <><Mosaic />{HALL_FURN.spire.filter(f => f.t === 'guard').map(f => <Guard key={f.x + f.z} f={f} />)}<SpireRoom id="spire" /></>,
  aurora: () => { const x = HALLS.aurora.cx; return <><Curtain /><PrompterBook /><CasinoGames hall="aurora" /><Loto /><Neon text="АВРОРА" pos={[x, 5.6, 7.35]} w={6} color="#ff5fa8" /><Neon text="СПОРТЛОТО-2077" pos={[x, 3.4, 7.35]} w={3.6} color="#ffd35a" /><Neon text="СЕГОДНЯ ПРЕДСТАВЛЕНИЕ · 19:00–23:00" pos={[x, 7, 6.65]} rot={PI} w={8} color="#ffd35a" /><Neon text="БУФЕТ" pos={[x - 19.6, 3.2, 13]} rot={Q} w={2.2} /></>; },
};
function Stove() { useFrame(({ clock }) => { const l = lampOf('stoveBar'); if (l) l.intensity = 7 + Math.sin(clock.elapsedTime * 9) * 1.2 + Math.sin(clock.elapsedTime * 23) * 0.8; }); return null; }
/** Свечи в клинике «Здоровье», когда после M11 солнце Выставки выключено (m11_sun === 'dark') */
function ClinicCandles({ x }: { x: number }) {
  const g = useRef<THREE.Group>(null!), lt = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const dark = net.legends.flags.m11_sun === 'dark';
    if (g.current) g.current.visible = dark;
    if (lt.current) lt.current.intensity = dark ? 4.5 + Math.sin(clock.elapsedTime * 11) * 0.6 : 0;
  });
  return (
    <group ref={g} visible={false}>
      <pointLight ref={lt} position={[x, 2.1, -2]} color={PAL.amber} distance={14} intensity={0} />
      {[[-4.2, 1.02, -4.5], [4.2, 1.02, -4.5], [-4.2, 1.02, 2.5], [4.2, 1.02, 2.5]].map(([dx, y, z], i) => (
        <group key={i} position={[x + dx, y, z]}>
          <mesh position={[0, 0.09, 0]} material={plain('cream')}><cylinderGeometry args={[0.032, 0.038, 0.18, 8]} /></mesh>
          <mesh position={[0, 0.21, 0]} material={plain('amber')}><sphereGeometry args={[0.028, 6, 6]} /></mesh>
        </group>
      ))}
    </group>
  );
}
/** Столкновения лучей камеры и выстрелов */
function Colliders() {
  const ms = useMemo(() => {
    const mat = new THREE.MeshBasicMaterial({ visible: false }), add = (x: number, y: number, z: number, w: number, h: number, d: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.updateMatrixWorld(); return m; };
    return [...HALL_BOXES.map(b => add(b.x, b.h / 2, b.z, b.w, b.h, b.d)), ...HALL_LIST.flatMap(h => { const cz = (h.z0 + h.z1) / 2, w = h.x1 - h.x0 + 0.5, d = h.z1 - h.z0 + 0.5; return [add(h.cx, -0.1, cz, w, 0.2, d), add(h.cx, h.h + 0.1, cz, w, 0.2, d)]; }), ...HALL_DOORS.map(([x, z, w]) => add(x, 6.2, z, w, 5.6, 0.5))];
  }, []);
  return <group name="collidersHalls">{ms.map((m, i) => <primitive key={i} object={m} />)}</group>;
}
function OneHall({ H }: { H: Hall }) {
  const g = useRef<THREE.Group>(null!), [here, setHere] = useState(false), make = useMemo(() => makeHall(H), [H]), Extra = EXTRA[H.id];
  const people = useMemo(() => NPCS.filter(n => HALL_DWELLERS.some(d => d.id === n.id) && hallAt(n.x) === H), [H]);
  // кто виден по флагам (Костя в цеху, потом дома): пересчёт, когда флаги меняются, пока вы внутри
  const seen = (n: (typeof people)[number]) => (!n.show || flagOn(n.show)) && (!n.gone || !flagOn(n.gone)), [vis, setVis] = useState(() => people.filter(seen).map(n => n.id).join());
  useFrame(() => { const on = hallAt(net.me.x) === H; g.current.visible = on; if (on !== here) setHere(on); if (on) { const v = people.filter(seen).map(n => n.id).join(); if (v !== vis) setVis(v); } });
  return <group ref={g} name={`hall_${H.id}`}><Static make={make} top={H.h} />{LUX_WALLS.has(H.id) && <LuxWalls id={H.id} />}<HallPosters id={H.id} /><Extra />{here && <>{people.filter(n => vis.split(',').includes(n.id)).map(n => <SNpc key={n.id} n={n} />)}{HALL_GUESTS[H.id].map((q, i) => <Guest key={i} q={q} />)}</>}</group>;
}
export function ZavtraHalls() { return <group name="zavtraHalls"><Colliders />{HALL_LIST.map(H => <OneHall key={H.id} H={H} />)}</group>; }
