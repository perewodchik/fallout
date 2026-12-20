// Ворота Ржавого Брода (баги #102, #103): два автобуса-заслона, распашные створки между ними и будка стражи.
// Автобусы — с окнами в рамах, заколоченными стёклами, дверями, фарами и колёсными арками, а не коробки с чёрной полосой;
// створки — рама из уголка, профлист, раскосы и пики поверху; будка — каркас, доски, окно с откинутым щитом, навес, фонарь.
// Столкновения — packages/shared/src/surface.ts (автобусы, GATE_BOX) и rustford.ts (будка); открыты ли — fordGateOpen.
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { fordGateOpen, type Box } from '@db/shared';
import { net } from './net';
import { pbr } from './pbr';
import { Built, type Kit } from './PlateauKit';
import { Sign } from './Surface';
import { PAL } from './style/palette';

const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return s - Math.floor(s); };

/** Автобус-заслон: кузов в выгоревшей эмали, окна в рамах (часть заколочена), двери на южном борту, торцы с фарами */
export function Bus({ b }: { b: Box }) {
  const paint = useMemo(() => pbr('painted_metal_shutter', 2.5, { proj: true, color: b.x < 500 ? PAL.mustard : PAL.teal }), [b.x]);
  const make = useMemo(() => (k: Kit) => {
    const { x, z, w, d } = b, L = w / 2, D = d / 2, seed = x;
    // окна: стойки между стёклами, часть стёкол выбита и забита досками; низ — ржавый пояс, колёсные арки
    for (const s of [-1, 1]) {
      const fz = z + s * (D + 0.005);
      for (let i = 0; i < 7; i++) {
        const cx = x - L + 0.9 + i * ((w - 1.8) / 6.5), board = hash(seed + i, s) < 0.3;
        k.box(board ? 'planks' : 'glass', cx + 0.55, 2.1, fz, 1.0, 0.82, 0.02);
        if (board) for (const dy of [-0.22, 0.12]) k.box('planks', cx + 0.55, 2.1 + dy, fz + s * 0.02, 1.1, 0.16, 0.03, 0);
      }
      for (let i = 0; i <= 7; i++) k.box('rust', x - L + 0.85 + i * ((w - 1.8) / 6.5), 2.1, fz + s * 0.01, 0.09, 0.95, 0.03);
      k.box('rust', x, 0.72, fz + s * 0.01, w - 0.2, 0.3, 0.02);
      for (const ax of [x - L + 1.6, x + L - 1.6]) k.box('dark', ax, 0.62, fz + s * 0.015, 1.25, 0.5, 0.02);
    }
    // двери на южном (внешнем) борту: две створки гармошкой
    for (const dx of [-0.32, 0.32]) k.box('dark', x - L + 2.6 + dx, 1.55, z + D + 0.012, 0.6, 2.0, 0.02);
    k.box('rust', x - L + 2.6, 1.55, z + D + 0.02, 0.05, 2.0, 0.02);
    // торцы: лобовое стекло, фары, бампер
    for (const s of [-1, 1]) {
      const fx = x + s * (L + 0.005);
      k.box('glass', fx, 2.15, z, 0.02, 0.95, d - 0.5); k.box('rust', fx + s * 0.01, 2.15, z, 0.02, 0.06, d - 0.4);
      for (const dz of [-0.85, 0.85]) { k.cyl('dark', fx + s * 0.03, 0.95, z + dz, 0.16, 0.06, 0.16, 12, [0, 0, Math.PI / 2]); k.cyl('cream', fx + s * 0.06, 0.95, z + dz, 0.12, 0.02, 0.12, 12, [0, 0, Math.PI / 2]); }
      k.box('rust', fx + s * 0.08, 0.6, z, 0.14, 0.22, d + 0.1);
    }
    // ржавые потёки и заплаты по кузову, люк на крыше
    for (let i = 0; i < 6; i++) { const px = x - L + 0.8 + hash(seed, i) * (w - 1.6), s = hash(i, seed) < 0.5 ? -1 : 1; k.box('rust', px, 1.1 + hash(seed + 3, i) * 0.4, z + s * (D + 0.02), 0.4 + hash(i, 7) * 0.6, 0.3 + hash(i, 9) * 0.4, 0.01); }
    k.box('rust', x + 1.2, 3.22, z, 0.9, 0.08, 0.8);
    // колёса со спущенными шинами в арках
    for (const wx of [x - L + 1.6, x + L - 1.6]) for (const s of [-1, 1]) { k.cyl('dark', wx, 0.42, z + s * (D - 0.1), 0.45, 0.3, 0.45, 16, [Math.PI / 2, 0, 0]); k.cyl('rust', wx, 0.42, z + s * (D + 0.06), 0.22, 0.04, 0.22, 12, [Math.PI / 2, 0, 0]); }
  }, [b]);
  return (
    <group>
      <mesh position={[b.x, 1.75, b.z]} material={paint} castShadow receiveShadow><boxGeometry args={[b.w, 2.6, b.d]} /></mesh>
      <mesh position={[b.x, 3.07, b.z]} rotation-z={Math.PI / 2} scale={[0.12, 1, 1]} material={paint} castShadow><cylinderGeometry args={[b.d / 2, b.d / 2, b.w - 0.1, 18, 1, false, 0, Math.PI]} /></mesh>
      <Built make={make} />
    </group>
  );
}

/** Створка ворот (6 м): рама из уголка, профлист, раскосы крест-накрест, пики поверху. Строится от петли вдоль +x */
const leaf = (k: Kit) => {
  const L = 6, H = 2.6;
  k.box('iron', L / 2, H / 2 + 0.15, 0, L - 0.2, H - 0.3, 0.04);
  for (const y of [0.15, H / 2, H]) k.box('rust', L / 2, y, 0.04, L, 0.1, 0.06);
  for (const x of [0.05, L / 2, L - 0.05]) k.box('rust', x, H / 2 + 0.05, 0.04, 0.1, H + 0.1, 0.06);
  for (const [a, b] of [[0.1, L / 2 - 0.1], [L / 2 + 0.1, L - 0.1]]) { const len = Math.hypot(b - a, H - 0.4), ang = Math.atan2(H - 0.4, b - a); k.add('rust', new THREE.BoxGeometry(len, 0.08, 0.05), (a + b) / 2, H / 2 + 0.1, 0.07, [0, 0, ang]); }
  for (let x = 0.2; x < L; x += 0.4) k.cyl('rust', x, H + 0.2, 0, 0.02, 0.32, 0.005, 6);
};
export function FordGate() {
  const l = useRef<THREE.Group>(null!), r = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    const open = fordGateOpen(net.quest.stage, net.quest.flags) ? 1 : 0, k = l.current.userData.k ?? 0, n = k + (open - k) * Math.min(1, dt * 2);
    l.current.userData.k = n; l.current.rotation.y = n * 1.6; r.current.rotation.y = -n * 1.6;
  });
  return <>
    <group ref={l} position={[494, 0, -262.6]}><Built make={leaf} /></group>
    <group ref={r} position={[506, 0, -262.6]}><group position={[-6, 0, 0]}><Built make={leaf} /></group></group>
    <Sign text="ВОРОТА" sub="открывает стража · изнутри — сами [E]" pos={[497, 1.7, -262.52]} w={1.6} color={PAL.cream} bg={PAL.rustDark} />
  </>;
}

/** Будка стражи у ворот: каркас, стены из досок, окно к настилу с откинутым щитом, навес из профлиста, фонарь, мешки */
export function makeFordBooth(k: Kit) {
  const x = 494.4, z = -269.6, w = 2, d = 1.8, h = 2.4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('rust', x + sx * (w / 2 - 0.05), h / 2, z + sz * (d / 2 - 0.05), 0.1, h, 0.1);
  k.box('planks', x - w / 2 + 0.06, h / 2, z, 0.04, h - 0.1, d - 0.1); k.box('planks', x, h / 2, z - d / 2 + 0.06, w - 0.1, h - 0.1, 0.04);
  k.box('planks', x, h / 2, z + d / 2 - 0.06, w - 0.1, h - 0.1, 0.04);
  k.box('planks', x - 0.45, 1.0, z + d / 2 - 0.02, 0.72, 1.9, 0.03); k.box('rust', x - 0.18, 1.0, z + d / 2 + 0.0, 0.05, 0.14, 0.04);   // дверь к воротам
  k.box('planks', x + w / 2 - 0.06, 0.55, z, 0.04, 1.1, d - 0.1); k.box('planks', x + w / 2 - 0.06, 2.2, z, 0.04, 0.4, d - 0.1);
  for (const dz of [-0.6, 0.6]) k.box('planks', x + w / 2 - 0.06, 1.55, z + dz, 0.04, 0.9, 0.5);
  k.box('dark', x + w / 2 - 0.08, 1.55, z, 0.02, 0.9, 0.7); k.box('rust', x + w / 2 - 0.02, 1.08, z, 0.08, 0.06, 0.9);   // окно и подоконник
  k.add('iron', new THREE.BoxGeometry(0.04, 0.75, 1.0), x + w / 2 + 0.3, 2.12, z, [0, 0, 0.9]);   // щит над окном откинут навесом
  k.add('iron', new THREE.BoxGeometry(w + 0.7, 0.05, d + 0.6), x + 0.05, h + 0.12, z, [0, 0, 0.08]);
  k.box('dark', x + w / 2 + 0.2, h - 0.1, z + d / 2 + 0.15, 0.16, 0.24, 0.16); k.box('lampN', x + w / 2 + 0.2, h - 0.12, z + d / 2 + 0.15, 0.1, 0.16, 0.1);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2 - (i % 2); j++) k.box('sand', x - 0.7 + i * 0.5, 0.15 + j * 0.28, z + d / 2 + 0.35, 0.5, 0.26, 0.35, (i - 1.5) * 0.08);
}
