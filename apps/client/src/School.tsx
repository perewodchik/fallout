// Школа-интернат №1 (L08): развалины с классами, мебель, перфокарты на своих местах и Алтын — робот-учитель «Наставник».
// Стены и мебель-столкновения — packages/shared/src/legends/school.ts, правила — server/legends/MednogorskQuests.ts
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SCHOOL, SCHOOL_ROOMS, SCHOOL_SAFE, SCHOOL_WALLS, levelAt } from '@db/shared';
import { ALTYN_POS, ALTYN_SLOTS, PUNCHCARDS, punchcardById, type MsgMednogorsk } from '../../../packages/shared/src/legends/mednogorsk.ts';
import { net } from './net';
import { Build, Static } from './Vault';
import { Inst, Sign } from './Surface';

const H = Math.PI / 2;
const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };

// ——— здание ———
function makeSchool(b: Build) {
  const { x0, x1, z0, z1 } = SCHOOL;
  b.box('slab', SCHOOL.x, 0.02, SCHOOL.z, x1 - x0 + 1.2, 0.05, z1 - z0 + 1.2);
  for (const r of SCHOOL_ROOMS) b.box(r.floor, r.x, 0.05, r.z, r.w - 0.5, 0.03, r.d - 0.5, undefined, r.floor === 'checker' ? 2 : 1.4);
  b.box('wood', 620, 0.05, 230, 13.5, 0.03, 13.5); for (let i = 0; i < 5; i++) b.box('teal', 620, 0.068, 224.6 + i * 2.7, 13.4, 0.006, 0.1);
  // стены: каждая из кусков по метру, верх обломан — комнаты видно сверху, но дом читается
  for (const w of SCHOOL_WALLS) {
    const n = Math.max(1, Math.round(w.len / 1.05)), s = w.len / n, X = w.along === 'x';
    for (let i = 0; i < n; i++) {
      const a = -w.len / 2 + s * (i + 0.5), x = w.x + (X ? a : 0), z = w.z + (X ? 0 : a), k = hash(Math.round(x * 3), Math.round(z * 3)), k2 = hash(Math.round(x / 5), Math.round(z / 5) + 40);
      const low = k2 < 0.28, h = w.outer ? (low ? 1.2 + k * 0.7 : 2.7 + k * 1.1) : (low ? 1 + k * 0.5 : 1.9 + k * 0.9), win = w.outer && !low && i % 3 === 1 && n > 4;
      const B = (m: any, y0: number, y1: number, t: number) => { if (y1 > y0) b.box(m, x, (y0 + y1) / 2, z, X ? s : t, y1 - y0, X ? t : s); };
      if (win) { B('concrete', 0, 0.95, 0.4); B('concrete', 2.35, h, 0.4); B('teal', 0.05, 0.95, 0.44); B('wood', 0.93, 1, 0.56); B('cream', 1.62, 1.68, 0.1); b.box('cream', x, 1.65, z, X ? 0.06 : 0.1, 1.4, X ? 0.1 : 0.06); }
      else { B('concrete', 0, h, 0.4); B('cream', 1.1, Math.min(h - 0.25, 2.6), 0.43); B('teal', 0.05, Math.min(1.1, h), 0.44); if (h > 1.15) B('yellow', 1.1, 1.15, 0.45); }
      if (k > 0.6) b.cyl('rust', x + (X ? 0.15 : 0), h + 0.16, z + (X ? 0 : 0.15), 0.014, 0.5, [0.3 * k, 0, 0.5 - k], 0.014, 5);
      if (low) for (let j = 0; j < 3; j++) { const q = hash(i * 7 + j, w.x + w.z); b.box('concrete', x + (X ? (q - 0.5) * 1.2 : 0.5 + q * 0.5), 0.1, z + (X ? 0.5 + q * 0.5 : (q - 0.5) * 1.2), 0.3 + q * 0.3, 0.2 + q * 0.1, 0.24 + q * 0.2, [q, q * 5, q * 2]); }
    }
  }
  // уцелевшие балки перекрытия и вход
  for (const [x, z, l, X] of [[620, 225, 14, 1], [620, 235.6, 14, 1], [607.5, 219, 11, 1], [632.5, 234, 11, 1]] as const) b.box('concrete', x, 3.35, z, X ? l : 0.35, 0.4, X ? 0.35 : l);
  b.box('concrete', 618, 1.8, 245, 0.5, 3.6, 0.6).box('concrete', 622, 1.8, 245, 0.5, 3.6, 0.6).box('concrete', 620, 3.75, 245, 5.4, 1.2, 0.7); b.box('slab', 620, 0.04, 246.6, 4.6, 0.08, 2.2);
  // лаборатория: столы с колбами, весы, «колыбель Ньютона»
  const lab = (x: number, z: number, w: number) => { b.box('tile', x, 0.92, z, w, 0.06, 0.9).box('cream', x, 0.45, z, w - 0.1, 0.88, 0.8); for (let i = -1; i < 2; i++) b.box('rib', x + i * w / 3.2, 0.62, z + 0.41, 0.2, 0.03, 0.02); };
  lab(604.8, 216.6, 3.4); lab(609.8, 219.4, 2.6);
  for (const [x, m, r] of [[603.6, 'green', 0.09], [604, 'amber', 0.07], [605.7, 'cold', 0.08], [606.1, 'red', 0.06]] as const) { b.sphere(m, x, 0.95 + r, 216.5, r); b.cyl('glass', x, 1.02 + r * 2, 216.5, 0.028, 0.16); }
  b.cyl('dark', 609, 1.2, 219.4, 0.03, 0.5).box('dark', 609, 1.45, 219.4, 0.5, 0.03, 0.03).cyl('copper', 608.8, 1.3, 219.4, 0.1, 0.03).cyl('copper', 609.2, 1.3, 219.4, 0.1, 0.03); for (let i = 0; i < 5; i++) b.sphere('steel', 610.5 + i * 0.09, 1.05, 219.3, 0.045);
  // библиотека: шкафы с книгами, кафедра, читальный стол
  const COVER = ['red', 'teal', 'copper', 'green', 'sand', 'blue'] as const;
  for (let i = 0; i < 5; i++) {
    const x = 616 + i * 2; b.box('wood', x, 1.1, 215.5, 1.96, 2.2, 0.08); for (const s of [-0.97, 0.97]) b.box('wood', x + s, 1.1, 215.7, 0.05, 2.2, 0.5);
    for (let y = 0; y < 5; y++) {
      b.box('wood', x, 0.08 + y * 0.5, 215.7, 1.94, 0.04, 0.5); if (y === 4) continue;
      for (let k = 0; k < 11; k++) { const q = hash(i * 31 + y * 7, k); if (q < 0.24) continue; b.box(COVER[Math.floor(q * 60) % 6], x - 0.84 + k * 0.165, 0.1 + y * 0.5 + 0.17, 215.75, 0.12, 0.28 + q * 0.1, 0.26, [0, 0, q > 0.86 ? 0.25 : 0]); }
    }
  }
  b.box('wood', 617.4, 0.55, 219, 0.6, 1.1, 0.5).box('wood', 617.4, 1.14, 219, 0.76, 0.05, 0.6, [-0.25, 0, 0]);
  b.box('wood', 622.6, 0.78, 219.6, 2.4, 0.06, 1.1); for (const [a, c] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) b.box('dark', 622.6 + a * 1.1, 0.38, 219.6 + c * 0.45, 0.07, 0.76, 0.07);
  for (let i = 0; i < 5; i++) b.box(COVER[i], 623.2 + (i % 2) * 0.05, 0.84 + i * 0.05, 219.7, 0.3, 0.045, 0.22, [0, i * 0.4, 0]);
  // кабинет директора: стол, сейф, бюст, ковёр
  b.box('red', 632, 0.075, 219.4, 4.4, 0.01, 3); b.box('wood', 632, 0.78, 218.6, 2.4, 0.08, 1.1).box('wood', 631.1, 0.38, 218.6, 0.5, 0.74, 0.96).box('wood', 632.9, 0.38, 218.6, 0.5, 0.74, 0.96).box('wood', 632, 0.5, 219.08, 1.4, 0.5, 0.05).box('black', 631.2, 0.87, 218.5, 0.3, 0.1, 0.22).cyl('green', 632.9, 1.1, 218.5, 0.16, 0.1, [0, 0, 0], 0.05).cyl('copper', 632.9, 0.95, 218.5, 0.015, 0.28);
  const s = SCHOOL_SAFE; b.box('green', s.x, 0.6, s.z, 1, 1.2, 0.9).box('dark', s.x, 0.62, s.z + 0.46, 0.84, 1.02, 0.04).box('steel', s.x - 0.36, 0.62, s.z + 0.5, 0.05, 0.8, 0.05).torus('copper', s.x + 0.16, 0.68, s.z + 0.51, 0.13, 0.022).cyl('copper', s.x + 0.16, 0.68, s.z + 0.5, 0.04, 0.06, [H, 0, 0]).box('yellow', s.x, 1.02, s.z + 0.49, 0.5, 0.1, 0.01);
  b.box('slab', 628.5, 0.5, 221.6, 0.6, 1, 0.6).box('slab', 628.5, 1.03, 221.6, 0.7, 0.07, 0.7).cyl('slab', 628.5, 1.14, 221.6, 0.1, 0.18).sphere('slab', 628.5, 1.36, 221.6, 0.17).box('slab', 628.5, 1.16, 221.6, 0.44, 0.14, 0.24);
  // класс: доска, парты, стол учителя с глобусом
  b.box('wood', 612.75, 1.6, 228.7, 0.06, 1.3, 1.9).box('green', 612.71, 1.6, 228.7, 0.05, 1.14, 1.74);
  for (const [x, z] of [[604, 225], [606.6, 225], [604, 228], [606.6, 228]]) b.box('wood', x, 0.74, z, 1.2, 0.05, 0.6).box('teal', x, 0.6, z, 1.1, 0.2, 0.5).box('dark', x - 0.5, 0.3, z, 0.05, 0.6, 0.5).box('dark', x + 0.5, 0.3, z, 0.05, 0.6, 0.5);
  b.box('wood', 611, 0.77, 224.6, 1.5, 0.06, 0.8).box('wood', 611, 0.38, 224.6, 1.3, 0.74, 0.6).box('red', 610.6, 0.84, 224.6, 0.24, 0.06, 0.18).sphere('blue', 611.5, 0.98, 224.5, 0.14).torus('copper', 611.5, 0.98, 224.5, 0.17, 0.01);
  // информатика: ламповая ЭВМ с катушками и лампочками, парта с терминалом
  for (let i = 0; i < 4; i++) {
    const x = 604 + i * 1.34; b.box('tech', x, 1.05, 236.1, 1.28, 2.1, 0.86).box('dark', x, 1.5, 235.65, 1.1, 0.7, 0.03).box('steel', x, 0.86, 235.5, 1.2, 0.05, 0.4).box('rib', x, 0.5, 235.66, 1.1, 0.6, 0.02);
    if (i % 2) for (const k of [-0.27, 0.27]) b.cyl('steel', x + k, 1.55, 235.62, 0.22, 0.04, [H, 0, 0]).cyl('dark', x + k, 1.55, 235.6, 0.07, 0.06, [H, 0, 0]);
    else for (let k = 0; k < 18; k++) b.box(hash(i, k) > 0.5 ? 'amber' : 'dark', x - 0.45 + (k % 6) * 0.18, 1.3 + Math.floor(k / 6) * 0.2, 235.63, 0.07, 0.07, 0.02);
  }
  b.box('wood', 605, 0.77, 232.4, 1.6, 0.06, 0.8).box('teal', 605, 0.38, 232.4, 1.4, 0.74, 0.6).box('cream', 605.5, 0.98, 232.3, 0.5, 0.36, 0.4).box('black', 605.5, 1, 232.52, 0.38, 0.26, 0.02);
  // актовый зал: сцена, пианино, микрофон, занавес, кресла
  b.box('wood', 604, 0.22, 241, 3.4, 0.45, 7).box('red', 602.35, 1.6, 238.6, 0.12, 2.3, 1.6).box('red', 602.35, 1.6, 243.8, 0.12, 2.3, 1.2);
  b.box('wood', 603.2, 1.08, 243.2, 0.66, 1.25, 1.6).box('wood', 603.7, 1.02, 243.2, 0.4, 0.1, 1.5).box('cream', 603.74, 1.08, 243.2, 0.26, 0.03, 1.4); for (let i = 0; i < 12; i++) if (i % 7 !== 2) b.box('black', 603.66, 1.105, 242.56 + i * 0.116, 0.15, 0.03, 0.05);
  b.cyl('dark', 604.9, 0.47, 240, 0.18, 0.03).cyl('steel', 604.9, 1.05, 240, 0.014, 1.15).sphere('steel', 604.9, 1.66, 240, 0.055);
  for (const x of [607.4, 608.6, 609.8]) for (const z of [239.6, 241, 242.4]) if (hash(x, z) > 0.2) b.box('teal', x, 0.46, z, 0.5, 0.05, 0.5).box('teal', x + 0.24, 0.78, z, 0.04, 0.56, 0.5).box('dark', x, 0.22, z, 0.05, 0.44, 0.4);
  // медкабинет: стеклянный шкаф, кушетка, ростомер
  b.box('cream', 635.6, 0.95, 223.9, 2, 1.9, 0.7).box('glass', 635.6, 1.25, 224.27, 1.8, 1, 0.03).box('red', 635.6, 1.82, 224.27, 0.3, 0.08, 0.02).box('red', 635.6, 1.82, 224.27, 0.08, 0.3, 0.02);
  for (let y = 0; y < 3; y++) for (let k = 0; k < 8; k++) if (hash(y, k) > 0.35) b.cyl((['red', 'green', 'amber', 'cream'] as const)[(y + k) % 4], 634.8 + k * 0.23, 0.95 + y * 0.32, 224.28, 0.045, 0.16);
  b.box('cream', 634.4, 0.5, 228.6, 2, 0.16, 0.86).box('steel', 634.4, 0.25, 228.6, 1.8, 0.5, 0.06).box('cream', 633.6, 0.64, 228.6, 0.4, 0.14, 0.7); b.box('wood', 628.2, 1, 229.2, 0.3, 2, 0.06).box('wood', 628.2, 0.04, 229.1, 0.5, 0.08, 0.5);
  // мастерская: токарный станок и щит с инструментом
  b.box('green', 633.4, 0.45, 234.2, 2.2, 0.9, 0.8).box('steel', 633.4, 0.96, 234.2, 2.2, 0.1, 0.4).box('green', 632.6, 1.15, 234.2, 0.6, 0.5, 0.6).cyl('steel', 633, 1.15, 234.2, 0.14, 0.2, [0, 0, H]).cyl('copper', 633.5, 1.15, 234.2, 0.04, 0.8, [0, 0, H]).box('green', 634.2, 1.12, 234.2, 0.34, 0.3, 0.3).cyl('steel', 632.6, 1.5, 234.2, 0.08, 0.12);
  b.box('wood', 637.2, 0.95, 232.6, 0.5, 0.07, 3.4).box('dark', 637.2, 0.46, 232.6, 0.4, 0.9, 3.2).box('sand', 637.66, 1.7, 232.6, 0.05, 1.2, 3.2); for (let i = 0; i < 9; i++) b.box(i % 3 ? 'steel' : 'red', 637.6, 1.75 + (i % 2) * 0.25, 231.2 + i * 0.34, 0.04, 0.36, 0.06 + (i % 4) * 0.03, [i * 0.2, 0, 0]);
  // столовая: раздача с котлами, стол
  b.box('steel', 631.5, 0.98, 243.6, 5, 0.06, 0.8).box('tech', 631.5, 0.48, 243.6, 4.9, 0.94, 0.7).pipe('steel', 629.1, 243.1, 633.9, 243.1, 0.86, 0.025, false); for (const x of [629.8, 633.3]) b.cyl('steel', x, 1.18, 243.7, 0.26, 0.36).cyl('dark', x, 1.365, 243.7, 0.23, 0.02); for (let i = 0; i < 5; i++) b.cyl('cream', 630.7, 1.03 + i * 0.025, 243.6, 0.13, 0.015);
  b.box('cream', 632.6, 0.74, 239.6, 2.2, 0.05, 0.9); for (const x of [631.7, 633.5]) b.box('dark', x, 0.36, 239.6, 0.06, 0.72, 0.7);
  // вестибюль: кадка с подсолнухами, дежурный пост с доской позора
  b.box('crateBox', 614.6, 0.28, 239.2, 1.2, 0.56, 3).box('soil', 614.6, 0.56, 239.2, 1.06, 0.06, 2.86);
  for (const [z, h] of [[238.2, 1.4], [239.2, 2.1], [240.2, 1.1]]) { b.cyl('leaf', 614.5, 0.56 + h / 2, z, 0.025, h); b.cyl('yellow', 614.58, 0.6 + h, z, 0.2, 0.03, [0, 0, H - 0.4]).cyl('soil', 614.6, 0.61 + h, z, 0.1, 0.045, [0, 0, H - 0.4]); for (const y of [0.4, 0.7]) b.box('leaf', 614.6, 0.56 + h * y, z + 0.12, 0.2, 0.01, 0.3, [0.4, y * 3, 0]); }
  b.box('wood', 625.6, 0.98, 243, 1.2, 0.06, 0.5).box('wood', 625.6, 0.48, 243, 1.1, 0.94, 0.4).box('sand', 625.6, 1.65, 244.72, 1.6, 1, 0.04); for (let i = 0; i < 4; i++) b.box('cream', 625.2 + (i % 2) * 0.7, 1.88 - Math.floor(i / 2) * 0.45, 244.68, 0.26, 0.34, 0.02);
  // упавший школьный телескоп
  b.cyl('cream', 616.2, 0.62, 233.8, 0.24, 2, [0.2, 0.7, 1.25], 0.2).cyl('copper', 616.2, 0.62, 233.8, 0.26, 0.2, [0.2, 0.7, 1.25]).cyl('dark', 616.9, 0.3, 234.4, 0.04, 1.2, [0.9, 0.4, 0.3]).cyl('dark', 615.8, 0.3, 234.5, 0.04, 1.2, [1.1, 2, 0.2]);
  b.box('wood', 621.5, 1.75, 223.3, 5.2, 2, 0.1);   // доска за Алтыном
}

const CARD_W = 0.46, CARD_H = 0.27;
/** Лицо перфокарты: срезанный угол, название, столбики пробитых дырочек */
function cardTex(name: string) {
  const c = document.createElement('canvas'); c.width = 368; c.height = 216; const g = c.getContext('2d')!;
  g.fillStyle = '#ead9a8'; g.beginPath(); g.moveTo(34, 0); g.lineTo(368, 0); g.lineTo(368, 216); g.lineTo(0, 216); g.lineTo(0, 34); g.fill();
  g.fillStyle = '#2f5a5c'; g.fillRect(0, 44, 368, 6); g.font = '700 30px Oswald, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText(name.toUpperCase(), 190, 34, 290);
  g.fillStyle = '#171410'; for (let x = 0; x < 26; x++) for (let y = 0; y < 7; y++) if (hash(x * 3 + name.length, y + name.charCodeAt(0)) > 0.66) g.fillRect(16 + x * 13.2, 62 + y * 21, 7, 14);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Перфокарты, которые ещё не забрали: стоят на своих местах, слегка светятся и поворачиваются */
function Cards({ taken }: { taken: string[] }) {
  const g = useRef<THREE.Group>(null!);
  const list = useMemo(() => PUNCHCARDS.filter(c => !c.forbidden).map(c => { const map = cardTex(c.name); return { c, mat: new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.45, side: THREE.DoubleSide, alphaTest: 0.5 }) }; }), []);
  const halo = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), []);
  useFrame(({ clock }) => { const t = clock.elapsedTime; halo.opacity = 0.28 + Math.sin(t * 3) * 0.12; g.current?.children.forEach((o, i) => { o.children[0].rotation.y = t * 0.9 + i; o.children[0].position.y = Math.sin(t * 1.6 + i) * 0.03; }); });
  return <group ref={g}>{list.filter(l => !taken.includes(l.c.id)).map(({ c, mat }) => (
    <group key={c.id} position={[c.x, c.y + CARD_H / 2, c.z]}>
      <mesh material={mat} castShadow><planeGeometry args={[CARD_W, CARD_H]} /></mesh>
      <mesh material={halo} position-y={-CARD_H / 2 - 0.05} rotation-x={-H} raycast={() => null}><ringGeometry args={[0.16, 0.24, 24]} /></mesh>
    </group>))}</group>;
}

// ——— Алтын ———
const rbox = (w: number, h: number, d: number, r = 0.05, s = 4) => new RoundedBoxGeometry(w, h, d, s, r);
const FACE: Record<string, string> = { teacher: '#6dffa0', philosopher: '#6fe6ff', warden: '#ff6a58', rebel: '#ffe066', eccentric: '#ffb0f0' };
/** Экран-лицо: брови, глаза с морганием, рот, который шевелится, когда он читает урок */
function drawFace(g: CanvasRenderingContext2D, t: number, col: string, persona: string | null, talk: boolean) {
  g.shadowBlur = 0; g.fillStyle = '#07110c'; g.fillRect(0, 0, 256, 192);
  const blink = (t % 4.3) < 0.13 ? 0.12 : 1, look = Math.sin(t * 0.7) * 7; g.strokeStyle = g.fillStyle = col; g.lineCap = 'round'; g.lineWidth = 9; g.shadowColor = col; g.shadowBlur = 14;
  for (const s of [-1, 1]) {
    const x = 128 + s * 50, slant = persona === 'warden' ? 12 * s : persona === 'rebel' ? (s > 0 ? -10 : 4) : persona === 'philosopher' ? -8 * s : -3 * s;
    g.beginPath(); g.ellipse(x + look, 82, 17, 22 * blink, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 24, 40 + slant); g.lineTo(x + 24, 40 - slant); g.stroke();
  }
  const m = talk ? Math.abs(Math.sin(t * 9) * Math.sin(t * 3.7)) * 20 : 0;
  g.beginPath(); if (persona === 'warden') { g.moveTo(92, 146); g.lineTo(164, 146); } else { g.moveTo(88, 138); g.quadraticCurveTo(128, 160 + m, 168, 138); } g.stroke();
  if (m > 5) { g.beginPath(); g.ellipse(128, 148, 30, m * 0.6, 0, 0, 7); g.fill(); }
  g.shadowBlur = 0; g.fillStyle = 'rgba(0,0,0,.28)'; for (let y = 0; y < 192; y += 4) g.fillRect(0, y, 256, 1.6);
}
function boardTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 384; const g = c.getContext('2d')!; g.fillStyle = '#1f3a30'; g.fillRect(0, 0, 1024, 384);
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(220,230,220,${0.015 + (i % 5) * 0.008})`; g.fillRect((i * 173) % 1000, (i * 71) % 360, 190, 26); }
  g.fillStyle = '#e9ece0'; g.font = '700 60px "Segoe Print", "Comic Sans MS", cursive'; g.fillText('Тема урока: каким мне быть?', 46, 84, 940); g.font = '34px "Segoe Print", "Comic Sans MS", cursive'; g.fillStyle = '#f3d78a';
  ['1. Карты-черты лежат по классам, всего 21', '2. Вставь мне в грудь от 3 до 8 карт', '3. Первая карта — главная черта'].forEach((s, i) => g.fillText(s, 60, 160 + i * 58, 920)); g.fillStyle = '#b8c9bd'; g.fillText('(ещё 3 запретные — в сейфе директора)', 60, 340, 920);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function Altyn({ l08 }: { l08?: MsgMednogorsk['l08'] }) {
  const body = useRef<THREE.Group>(null!), head = useRef<THREE.Group>(null!), armR = useRef<THREE.Group>(null!), foreR = useRef<THREE.Group>(null!), armL = useRef<THREE.Group>(null!);
  const m = useMemo(() => {
    const std = (color: string, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
    return { cream: std('#ddd2b2', 0.25, 0.42), teal: std('#2c6f70', 0.4, 0.4), brass: std('#c2973f', 0.85, 0.28), dark: std('#1d2123', 0.6, 0.55), rubber: std('#17181a', 0.1, 0.9), steel: std('#8d969a', 0.85, 0.32), red: std('#a8332a', 0.2, 0.5), wood: std('#7a5230', 0.05, 0.7) };
  }, []);
  const geo = useMemo(() => {
    // гусеница — «стадион» с фаской; корпус — точёный, как старый пылесос
    const sh = new THREE.Shape(); sh.absarc(-0.34, 0, 0.19, H, H * 3, false); sh.absarc(0.34, -0.03, 0.16, -H, H, false); sh.closePath();
    const track = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 14 }); track.translate(0, 0, -0.1);
    const lathe = (p: [number, number][]) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 40);
    return {
      track, torso: lathe([[0.001, 0], [0.26, 0], [0.33, 0.05], [0.4, 0.2], [0.44, 0.42], [0.44, 0.62], [0.39, 0.78], [0.27, 0.88], [0.15, 0.91], [0.001, 0.91]]), hips: lathe([[0.001, 0], [0.34, 0], [0.38, 0.04], [0.36, 0.12], [0.22, 0.2], [0.17, 0.22], [0.001, 0.22]]),
      bell: lathe([[0.085, 0], [0.11, 0], [0.1, 0.01], [0.06, 0.06], [0.05, 0.13], [0.03, 0.17], [0.001, 0.17]]), head: rbox(0.66, 0.5, 0.5, 0.12, 6), bezel: rbox(0.56, 0.41, 0.06, 0.028, 4), chest: rbox(0.56, 0.4, 0.1, 0.03),
      limb: new THREE.CapsuleGeometry(0.062, 0.24, 6, 14), fore: new THREE.CapsuleGeometry(0.075, 0.2, 6, 14), finger: new THREE.CapsuleGeometry(0.016, 0.07, 3, 8), joint: new THREE.SphereGeometry(0.092, 18, 14),
    };
  }, []);
  const face = useMemo(() => { const c = document.createElement('canvas'); c.width = 256; c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { g: c.getContext('2d')!, t, mat: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: t, emissiveIntensity: 1.25, roughness: 0.15 }) }; }, []);
  const screen = useMemo(() => { const g = new THREE.PlaneGeometry(0.48, 0.34, 12, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.035 * (1 - (p.getX(i) / 0.26) ** 2) * (1 - (p.getY(i) / 0.19) ** 2)); g.computeVertexNormals(); return g; }, []);
  const board = useMemo(() => new THREE.MeshStandardMaterial({ map: boardTex(), roughness: 0.9 }), []);
  useEffect(() => () => { face.t.dispose(); face.mat.dispose(); }, [face]);
  const last = useRef(0), yaw = useRef(0), persona = l08?.persona ?? null;
  useFrame(({ clock }, dt) => {
    if (levelAt(net.me.x) !== 4 || !body.current) return; const t = clock.elapsedTime, dx = net.me.x - ALTYN_POS.x, dz = net.me.z - ALTYN_POS.z, d = Math.hypot(dx, dz); if (d > 70) return;
    const near = d < 7, k = 1 - Math.exp(-dt * 3), want = near ? Math.atan2(dx, dz) : 0, diff = want - yaw.current; yaw.current += Math.atan2(Math.sin(diff), Math.cos(diff)) * k;
    body.current.rotation.y = yaw.current; body.current.position.y = 0.5 + Math.sin(t * 1.7) * 0.008; head.current.rotation.y = near ? Math.sin(t * 0.6) * 0.08 : Math.sin(t * 0.5) * 0.5; head.current.rotation.z = Math.sin(t * 0.8) * 0.05;
    armR.current.rotation.x = THREE.MathUtils.lerp(armR.current.rotation.x, near ? -0.25 : -1.15 + Math.sin(t * 1.4) * 0.22, k); foreR.current.rotation.x = -0.45 + Math.sin(t * 1.9) * 0.15; armL.current.rotation.x = -0.5 + Math.sin(t * 1.1) * 0.05;
    if (t - last.current > 0.09) { last.current = t; drawFace(face.g, t, FACE[persona ?? ''] ?? '#ffc069', persona, (t % 9) < 5); face.t.needsUpdate = true; }
  });
  return (
    <group position={[ALTYN_POS.x, 0.07, ALTYN_POS.z]}>
      <mesh position={[1.5, 1.68, -6.63]} material={board}><planeGeometry args={[5, 1.82]} /></mesh>
      <group ref={body} position-y={0.5}>
        {/* ходовая: две гусеницы с катками, таз, бампер */}
        {[-1, 1].map(s => <group key={s} position={[s * 0.36, -0.3, 0]}>
          <mesh geometry={geo.track} rotation-y={H} material={m.rubber} castShadow />
          {[[-0.34, 0.12, 0], [0, 0.085, -0.07], [0.34, 0.1, -0.03]].map(([z, r, y], i) => <mesh key={i} position={[s * 0.1, y, -z]} rotation-z={H} material={i === 1 ? m.steel : m.brass}><cylinderGeometry args={[r, r, 0.07, 20]} /></mesh>)}
          {Array.from({ length: 9 }, (_, i) => <mesh key={`t${i}`} position={[0, 0.205, -0.33 + i * 0.084]} material={m.dark}><boxGeometry args={[0.23, 0.02, 0.03]} /></mesh>)}
        </group>)}
        <mesh geometry={geo.hips} position-y={-0.24} material={m.teal} castShadow />
        <mesh position={[0, -0.27, 0.36]} material={m.brass} castShadow><boxGeometry args={[0.46, 0.07, 0.06]} /></mesh>
        {[0, 1, 2, 3].map(i => <mesh key={i} position-y={i * 0.045} rotation-x={H} material={m.dark}><torusGeometry args={[0.2 - (i % 2) * 0.02, 0.03, 8, 28]} /></mesh>)}
        <group position-y={0.15}>
          <mesh geometry={geo.torso} material={m.cream} castShadow receiveShadow />
          {[[0.16, 0.385], [0.72, 0.42]].map(([y, r]) => <mesh key={y} position-y={y} rotation-x={H} material={m.teal}><torusGeometry args={[r, 0.022, 8, 44]} /></mesh>)}
          {/* считыватель: восемь щелей, в каждой — карта и лампочка */}
          <mesh geometry={geo.chest} position={[0, 0.44, 0.41]} material={m.teal} castShadow /><mesh position={[0, 0.44, 0.463]} material={m.dark}><planeGeometry args={[0.5, 0.33]} /></mesh>
          {Array.from({ length: ALTYN_SLOTS }, (_, i) => {
            const s = l08?.slots?.[i], c = s ? punchcardById(s.cardId) : null;
            return <group key={i} position={[-0.18 + (i % 4) * 0.12, 0.52 - Math.floor(i / 4) * 0.16, 0.468]}>
              <mesh material={m.steel}><boxGeometry args={[0.1, 0.012, 0.02]} /></mesh>
              {c && <mesh position={[0, 0.03, 0.012]} rotation-x={-0.25}><planeGeometry args={[0.085, 0.07]} /><meshStandardMaterial color={c.forbidden ? '#e8a08a' : '#f0dfae'} emissive={c.forbidden ? '#ff5a3a' : '#e8c060'} emissiveIntensity={0.5} side={THREE.DoubleSide} /></mesh>}
              <mesh position={[0, -0.03, 0.005]}><sphereGeometry args={[0.011, 8, 6]} /><meshStandardMaterial color="#111" emissive={c ? (c.forbidden ? '#ff5040' : '#5dff90') : '#ffb030'} emissiveIntensity={c ? 2.4 : 0.6} /></mesh>
            </group>;
          })}
          {/* бабочка и шильдик */}
          {[-1, 1].map(s => <mesh key={s} position={[s * 0.07, 0.82, 0.34]} rotation={[0, 0, s * H]} material={m.red}><coneGeometry args={[0.055, 0.12, 4]} /></mesh>)}<mesh position={[0, 0.82, 0.35]} material={m.red}><sphereGeometry args={[0.03, 10, 8]} /></mesh>
          <mesh position={[0, 0.1, 0.385]} rotation-x={0.25} material={m.brass}><boxGeometry args={[0.24, 0.06, 0.012]} /></mesh>
          {/* руки: в правой указка, в левой раскрытый журнал */}
          {[-1, 1].map(s => <group key={s} ref={s > 0 ? armR : armL} position={[s * 0.5, 0.62, 0]} rotation-z={s * 0.12}>
            <mesh geometry={geo.joint} material={m.teal} scale={1.35} castShadow /><mesh geometry={geo.limb} position-y={-0.21} material={m.cream} castShadow />
            {[-0.13, -0.21, -0.29].map(y => <mesh key={y} position-y={y} rotation-x={H} material={m.dark}><torusGeometry args={[0.064, 0.011, 6, 18]} /></mesh>)}
            <group ref={s > 0 ? foreR : undefined} position-y={-0.4} rotation-x={s > 0 ? -0.45 : -0.9}>
              <mesh geometry={geo.joint} material={m.brass} scale={0.85} /><mesh geometry={geo.fore} position-y={-0.2} material={m.teal} castShadow /><mesh position-y={-0.36} material={m.steel}><cylinderGeometry args={[0.05, 0.06, 0.06, 14]} /></mesh>
              {[0, 1, 2].map(i => <group key={i} position-y={-0.4} rotation-y={i * 2.094}><mesh geometry={geo.finger} position={[0, -0.03, 0.045]} rotation-x={-0.35} material={m.steel} /><mesh geometry={geo.finger} position={[0, -0.11, 0.045]} rotation-x={0.45} material={m.steel} /></group>)}
              {s > 0 ? <mesh position={[0, -0.75, 0]} material={m.wood} castShadow><cylinderGeometry args={[0.014, 0.008, 0.8, 8]} /></mesh>
                : <group position={[0, -0.47, 0.06]} rotation-x={1.2}><mesh material={m.red} castShadow><boxGeometry args={[0.3, 0.03, 0.22]} /></mesh><mesh position-y={0.018} material={m.cream}><boxGeometry args={[0.27, 0.02, 0.2]} /></mesh></group>}
            </group></group>)}
          {/* голова-телевизор со школьным звонком */}
          <mesh position-y={0.95} material={m.dark}><cylinderGeometry args={[0.07, 0.09, 0.12, 16]} /></mesh>
          <group ref={head} position-y={1.25}>
            <mesh geometry={geo.head} material={m.cream} castShadow /><mesh geometry={geo.bezel} position-z={0.235} material={m.teal} /><mesh geometry={screen} position-z={0.268} material={face.mat} />
            {[-1, 1].map(s => <group key={s} position={[s * 0.35, 0, 0]} rotation-z={H}><mesh material={m.brass}><cylinderGeometry args={[0.12, 0.12, 0.07, 22]} /></mesh><mesh position-y={-s * 0.045} material={m.dark}><cylinderGeometry args={[0.07, 0.07, 0.02, 18]} /></mesh></group>)}
            <mesh position-y={0.33} material={m.dark}><cylinderGeometry args={[0.012, 0.012, 0.18, 8]} /></mesh><mesh geometry={geo.bell} position-y={0.4} material={m.brass} castShadow /><mesh position-y={0.4} material={m.dark}><sphereGeometry args={[0.025, 10, 8]} /></mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

export function School({ l08 }: { l08?: MsgMednogorsk['l08'] }) {
  return (
    <group>
      <Static make={makeSchool} />
      <Sign text="ШКОЛА-ИНТЕРНАТ №1" sub="Мы строим утро" pos={[620, 3.75, 245.38]} w={5} color="#f0e2b8" bg="#24585a" />
      {/* таблички над дверями комнат — со стороны зала и вестибюля */}
      {SCHOOL_ROOMS.map(r => { const w = r.x < 613, lib = r.id === 'library'; return <Sign key={r.id} text={r.name} pos={lib ? [615.5, 2.3, 223.26] : [w ? 613.26 : 626.74, 2.3, r.z]} rot={lib ? 0 : w ? H : -H} w={1.9} color="#f0e2b8" bg="#24585a" />; })}
      <Inst name="SchoolChair_01" list={[[604, 225.7, Math.PI, 1], [606.5, 225.8, 2.8, 1], [604.1, 228.7, Math.PI, 1], [606.9, 228.8, 2.2, 1], [611.1, 223.9, 0, 1], [605, 231.7, 0.2, 1], [632.1, 217.6, 0, 1], [622.4, 220.7, 3, 1], [631.8, 240.5, 3, 1], [633.3, 238.8, 0.3, 1], [609.4, 235, 1.1, 1]]} />
      <Inst name="potted_plant_02" list={[[614, 224, 0, 1], [626, 236, 1, 1]]} /><Inst name="Television_01" list={[[610.5, 231, 0.6, 1]]} />
      <Cards taken={l08?.taken ?? []} />
      <Altyn l08={l08} />
    </group>
  );
}
