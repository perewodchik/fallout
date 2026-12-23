// Залы «Прогресса»: афиши и плакаты на стенах, сад за стеклом дома № 7, тетрадь суфлёра. Мебель и потолки — ZavtraHalls.tsx, стены — SpireHalls.tsx
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { HALLS, HALL_FURN, type HallId } from '@db/shared';
import { net, flagOn } from './net';
import { PAL } from './style/palette';
import { pic } from './Vault163';

const noRay = () => {}, Q = Math.PI / 2, PI = Math.PI, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
type Art = 'ring' | 'hand' | 'star' | 'gear' | 'mask' | 'drop';
interface Poster { x: number; y: number; z: number; rot: number; top: string; sub: string; art: Art; bg: string; ink: string; w?: number }
const P = (id: HallId, x: number, y: number, z: number, rot: number, top: string, sub: string, art: Art, bg: string, ink: string, w = 1.3): Poster => ({ x: HALLS[id].cx + x, y, z, rot, top, sub, art, bg, ink, w });
const N = 0, S = PI, W = Q, E = -Q;   // на какой стене висит: северная смотрит на юг и т. д.
const POSTERS: Partial<Record<HallId, Poster[]>> = {
  slots: [P('slots', -13.72, 2.7, 1.6, W, 'ТРИ КОЛЬЦА', 'и вы снова богаты', 'ring', PAL.cream, PAL.coral), P('slots', -13.72, 2.7, -1.6, W, 'ДЁРГАЙ СМЕЛЕЕ', 'рычаг выдержит', 'hand', PAL.mustard, PAL.navy), P('slots', 13.72, 2.7, 1.2, E, 'МЕТЕОР', 'шестая дорожка ждёт', 'star', PAL.teal, PAL.cream), P('slots', 3.5, 2.9, 11.72, S, 'КУБИК НЕ ВРЁТ', 'врёт тот, кто бросал', 'gear', PAL.coral, PAL.cream)],
  aurora: [P('aurora', -5, 3.4, 7.29, N, 'ЛУНА И ШТЕПСЕЛЬ', 'оперетта в трёх замыканиях', 'star', PAL.navy, PAL.mustard, 1.5), P('aurora', 5, 3.4, 7.29, N, 'НАСЛЕДНИКИ', 'водевиль с настоящей люстрой', 'mask', PAL.cream, PAL.coral, 1.5), P('aurora', 19.7, 3.4, 12.7, E, 'КОМИССАР ИДЁТ', 'комедия, вход с паспортом', 'hand', PAL.mustard, PAL.navy, 1.5), P('aurora', -19.7, 3.4, 17.6, W, 'ДУЭТ ВЕЧЕРА', 'публика платит жетонами', 'mask', PAL.teal, PAL.cream, 1.5)],
  clinic: [P('clinic', -11.72, 2.6, 0, W, 'МОЙТЕ РУКИ', 'обе', 'hand', PAL.cream, PAL.teal), P('clinic', -11.72, 2.6, 2.4, W, 'РАДОН БОДРИТ', 'не дольше семи минут', 'drop', PAL.teal, PAL.cream), P('clinic', 11.72, 2.6, 5.4, E, 'НЕ ДЫШИ НА ВРАЧА', 'врач у нас один', 'star', PAL.mustard, PAL.navy), P('clinic', -3.6, 2.8, -11.72, N, 'ТЕРПЕНИЕ', 'выдают в порядке очереди', 'gear', PAL.cream, PAL.coral)],
  tseh: [P('tseh', -16.7, 2.7, 3, W, 'РУКИ НА СТАНОК', 'не под станок', 'gear', PAL.mustard, PAL.navy), P('tseh', 16.7, 2.7, 3, E, 'ДОЛГ КРАСЕН', 'смена длинна', 'hand', PAL.coral, PAL.cream)],
  house7: [P('house7', 11.72, 1.95, -3, E, 'ДОМ ДУМАЕТ САМ', 'вы отдыхайте', 'ring', PAL.teal, PAL.cream, 0.9), P('house7', -11.72, 1.95, -3.4, W, 'УЮТ-76', 'варит, метёт, желает доброй ночи', 'gear', PAL.cream, PAL.navy, 0.9)],
};
const ART: Record<Art, (g: CanvasRenderingContext2D) => void> = {
  ring: g => { for (const [x, y] of [[-70, 30], [70, 30], [0, -60]]) { g.beginPath(); g.arc(x, y, 58, 0, 7); g.lineWidth = 24; g.stroke(); } },
  star: g => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 - Q, r = i % 2 ? 52 : 130; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); for (let i = 0; i < 4; i++) g.fillRect(-190 + i * 18, 70 + i * 26, 110, 8); },
  gear: g => { for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * PI / 4); g.fillRect(-20, -132, 40, 60); g.restore(); } g.beginPath(); g.arc(0, 0, 72, 0, 7); g.lineWidth = 44; g.stroke(); },
  hand: g => { g.fillRect(-64, -10, 128, 120); for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(-64 + i * 33, -120 + Math.abs(i - 1.5) * 14, 28, 130, 14); g.fill(); } g.save(); g.translate(72, 34); g.rotate(0.6); g.beginPath(); g.roundRect(-14, -70, 30, 110, 14); g.fill(); g.restore(); },
  mask: g => { g.beginPath(); g.moveTo(-100, -100); g.quadraticCurveTo(0, -70, 100, -100); g.quadraticCurveTo(110, 70, 0, 130); g.quadraticCurveTo(-110, 70, -100, -100); g.fill(); g.globalCompositeOperation = 'destination-out'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 42, -30, 24, 13, s * 0.3, 0, 7); g.fill(); } g.beginPath(); g.arc(0, 26, 48, 0.25, PI - 0.25); g.fill(); g.globalCompositeOperation = 'source-over'; },
  drop: g => { g.beginPath(); g.moveTo(0, -130); g.bezierCurveTo(30, -50, 95, 0, 80, 60); g.bezierCurveTo(60, 135, -60, 135, -80, 60); g.bezierCurveTo(-95, 0, -30, -50, 0, -130); g.fill(); },
};
function Sheet({ p }: { p: Poster }) {
  const map = useMemo(() => {
    // рисунок собирается на своём холсте: маска вырезает глаза насквозь, до цвета бумаги
    const art = document.createElement('canvas'); art.width = art.height = 400; const a = art.getContext('2d')!; a.fillStyle = a.strokeStyle = p.ink; a.translate(200, 200); ART[p.art](a);
    return pic(512, 720, g => {
      g.fillStyle = p.bg; g.fillRect(0, 0, 512, 720); g.strokeStyle = p.ink; g.lineWidth = 8; g.strokeRect(22, 22, 468, 676); g.drawImage(art, 56, 70);
      const line = (t: string, y: number, px: number, wt: number) => { g.font = `${wt} ${px}px ${FONT}`; const w = g.measureText(t).width; if (w > 430) g.font = `${wt} ${px * 430 / w}px ${FONT}`; g.fillText(t, 256, y); };
      g.fillStyle = p.ink; g.textAlign = 'center'; line(p.top, 565, 84, 700); line(p.sub, 640, 40, 500);
      g.globalAlpha = 0.1; g.fillStyle = PAL.sandDark; for (const y of [240, 480]) g.fillRect(0, y, 512, 4); g.fillRect(255, 0, 3, 720);   // след от сгибов
    });
  }, [p]);
  const w = p.w ?? 1.3, h = w * 720 / 512;
  return <group position={[p.x, p.y, p.z]} rotation-y={p.rot}><mesh position-z={-0.012} raycast={noRay}><boxGeometry args={[w + 0.08, h + 0.08, 0.03]} /><meshStandardMaterial color={PAL.woodDark} roughness={0.7} /></mesh><mesh position-z={0.008} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} roughness={0.85} /></mesh></group>;
}
export const HallPosters = ({ id }: { id: HallId }) => <>{(POSTERS[id] ?? []).map((p, i) => <Sheet key={i} p={p} />)}</>;

/** Сад за стеклом дома № 7: картина за окном в двух видах, день и ночь, яркость идёт по часам мира */
export function GardenGlass() {
  const H = HALLS.house7, mat = useRef<THREE.MeshBasicMaterial>(null!), night = useRef<THREE.MeshBasicMaterial>(null!);
  const draw = (dark: boolean) => (g: CanvasRenderingContext2D) => {
    const r = (i: number) => { const s = Math.sin(i * 12.9898) * 43758.5; return s - Math.floor(s); }, mix = (a: string, b: string, k: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(), D = dark ? 0.78 : 0;
    const sky = g.createLinearGradient(0, 0, 0, 250); sky.addColorStop(0, mix(PAL.lampMoon, PAL.navy, dark ? 0.95 : 0.35)); sky.addColorStop(1, mix(PAL.cream, PAL.navy, dark ? 0.8 : 0)); g.fillStyle = sky; g.fillRect(0, 0, 2048, 440);
    for (let i = 0; i < 9; i++) { const x = i * 240 + r(i) * 60; g.fillStyle = mix(PAL.cream, PAL.navy, dark ? 0.75 : 0.2 + r(i + 9) * 0.15); g.fillRect(x, 120 + r(i + 5) * 40, 150, 170); g.fillStyle = mix(PAL.coral, PAL.navy, dark ? 0.8 : 0.15); g.beginPath(); g.moveTo(x - 14, 124 + r(i + 5) * 40); g.lineTo(x + 75, 72 + r(i + 5) * 40); g.lineTo(x + 164, 124 + r(i + 5) * 40); g.fill(); g.fillStyle = dark ? PAL.lampBulb : mix(PAL.teal, PAL.navy, 0.3); for (const k of [0, 1]) if (!dark || r(i * 3 + k) > 0.4) g.fillRect(x + 26 + k * 62, 170, 34, 44); }
    g.fillStyle = mix(PAL.cream, PAL.navy, dark ? 0.7 : 0.05); for (let x = 0; x < 2048; x += 26) g.fillRect(x, 232, 17, 74); g.fillRect(0, 250, 2048, 8);
    for (let i = 0; i < 700; i++) { const x = r(i) * 2048, a = r(i + 1000); g.fillStyle = mix(a > 0.5 ? PAL.hedge : PAL.leafDark, PAL.navy, D); g.beginPath(); g.arc(x, 300 - a * 46 * (0.6 + 0.4 * Math.sin(x / 90)), 9 + a * 9, 0, 7); g.fill(); }
    g.fillStyle = mix(PAL.lawn, PAL.navy, D); g.fillRect(0, 300, 2048, 140); for (let i = 0; i < 2600; i++) { g.fillStyle = mix(r(i) > 0.5 ? PAL.lawn : PAL.hedge, PAL.navy, D); g.fillRect(r(i + 7) * 2048, 302 + r(i + 77) * 136, 2, 5); }
    g.fillStyle = mix(PAL.concrete, PAL.navy, D); for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(1050 + i * 22, 316 + i * 15, 20 + i * 4, 5 + i, 0, 0, 7); g.fill(); }
  };
  const [day, dark] = useMemo(() => [pic(2048, 440, draw(false)), pic(2048, 440, draw(true))], []);
  useFrame(() => { const h = net.worldTimeNow() / 60, k = THREE.MathUtils.clamp(Math.min(h - 5, 21 - h) / 2, 0, 1); night.current.opacity = 1 - k; mat.current.color.setScalar(0.35 + 0.65 * k); });
  return <group position={[H.cx + 4, 1.55, H.z1 - 0.3]} rotation-y={PI}>
    <mesh raycast={noRay}><planeGeometry args={[14, 3]} /><meshBasicMaterial ref={mat} map={day} /></mesh>
    <mesh position-z={0.012} raycast={noRay}><planeGeometry args={[14, 3]} /><meshBasicMaterial ref={night} map={dark} transparent /></mesh>
  </group>;
}
/** Книга на столе, которую забирают по заданию: флаг встал — предмета нет */
function QuestBook({ flag, pos, rot, color }: { flag: string; pos: [number, number, number]; rot: number; color: string }) {
  const [gone, setGone] = useState(() => !!flagOn(flag));
  useFrame(() => { const v = !!flagOn(flag); if (v !== gone) setGone(v); });
  return gone ? null : <group position={pos} rotation-y={rot}><mesh raycast={noRay}><boxGeometry args={[0.3, 0.03, 0.22]} /><meshStandardMaterial color={color} roughness={0.8} /></mesh><mesh position={[0, 0.02, 0]} raycast={noRay}><boxGeometry args={[0.27, 0.012, 0.2]} /><meshStandardMaterial color={PAL.cream} roughness={0.9} /></mesh></group>;
}
/** Тетрадь со сценарием труппы на полке суфлёрской будки */
export const PrompterBook = () => <QuestBook flag="z07_scripts" pos={[HALLS.aurora.cx + 0.1, 0.405, -14]} rot={0.2} color={PAL.coral} />;
/** Книга заказов на верстаке Ладыги */
export function OrdersBook() { const f = HALL_FURN.slots.find(q => q.t === 'artbench')!; return <QuestBook flag="z08_book" pos={[f.x, f.h + 0.02, f.z]} rot={Q + 0.15} color={PAL.navy} />; }
