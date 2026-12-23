// Z09 «Сто первый» в мире: голодная толпа у Арки, мешки за домом № 7, пулемёт и его щиток, а потом то, чем всё кончилось:
// полевая кухня, открытые служебные ворота или погнутые турникеты. Данные — packages/shared/src/legends/uprising.ts, ход — сервер (Uprising.ts)
import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { FLOUR_AT, GUN_BOX, HUNGRY, KITCHEN_AT, PLATEAU, inPlateau, type Shopper } from '@db/shared';
import { flagOn, net } from './net';
import { Built, W, type Kit } from './PlateauKit';
import { One } from './MarketFolk';
import { Sign } from './Surface';
import { PAL } from './style/palette';

const Z1 = PLATEAU.wall.z1, still = (x: number, z: number, yaw: number, anim: Shopper['anim'] = 'idle'): Shopper => ({ x: W(x), z, yaw, anim });
const FLAGS = ['z09_heard', 'z09_done', 'z09_angry', 'z09_fight', 'z09_flour', 'z09_flour_out', 'z09_sack1', 'z09_sack2', 'z09_sack3', 'z09_fed', 'z09_leader_ada', 'z09_blood', 'z09_gun_off'] as const;
type F = Partial<Record<typeof FLAGS[number], boolean>>;
/** Мешок: пузатый, с перехватом; печать Союза на боку */
const sack = (k: Kit, x: number, y: number, z: number, r = 0) => { k.cyl('cream', x, y + 0.25, z, 0.25, 0.78, 0.23, 14, [Math.PI / 2, 0, Math.PI / 2 + r]); k.cyl('cream', x + Math.cos(r) * 0.44, y + 0.27, z - Math.sin(r) * 0.44, 0.07, 0.14, 0.12, 10, [Math.PI / 2, 0, Math.PI / 2 + r]); k.box('red', x, y + 0.505, z, 0.2, 0.02, 0.2, r); };
const makeSacks = (n: number) => (k: Kit) => { const [x, z] = FLOUR_AT, X = W(x); k.box('planks', X, 0.06, z, 2.3, 0.12, 1.1); [[-0.55, 0.1, 0.05], [0.45, 0.1, -0.1], [-0.05, 0.56, 0.1], [0.95, 0.1, 0.5]].slice(0, n).forEach(([a, y, r]) => sack(k, X + a, y, z, r)); };
/** Щиток на устое: коробка, дверца, пробки */
const makeBox = (off: boolean) => (k: Kit) => { const X = W(GUN_BOX[0]), b = Z1 + 1.62; for (const s of [-1, 1]) k.box('dark', X + s * 0.24, 0.48, b, 0.07, 1, 0.12); k.box('steel', X, 1.35, b, 0.62, 0.8, 0.2); k.box('mustard', X, 1.82, b + 0.02, 0.66, 0.06, 0.24); if (off) k.box('steel', X - 0.5, 1.35, b + 0.24, 0.05, 0.76, 0.5, 0.3); else k.box('dark', X, 1.35, b + 0.11, 0.5, 0.68, 0.02); for (let i = 0; i < 3; i++) k.cyl(off ? 'dark' : 'white', X - 0.16 + i * 0.16, 1.4, b + 0.13, 0.045, 0.08, 0.045, 10, [Math.PI / 2, 0, 0]); };
/** Полевая кухня: котёл на колёсах, труба, стол с лепёшками, лавка */
function makeKitchen(k: Kit) {
  const [x, z] = KITCHEN_AT, X = W(x); k.cyl('steel', X, 0.95, z, 0.62, 0.9, 0.55, 24); k.cyl('dark', X, 1.42, z, 0.64, 0.06, 0.64, 24); k.cyl('dark', X + 0.45, 2.1, z - 0.3, 0.09, 1.6, 0.09, 12); k.box('dark', X, 0.42, z, 1.5, 0.12, 1);
  for (const s of [-1, 1]) { k.cyl('dark', X + s * 0.8, 0.42, z, 0.42, 0.1, 0.42, 20, [0, 0, Math.PI / 2]); k.cyl('steel', X + s * 0.86, 0.42, z, 0.12, 0.06, 0.12, 12, [0, 0, Math.PI / 2]); }
  k.box('planks', X + 2.2, 0.76, z, 1.8, 0.06, 0.8); for (const s of [-1, 1]) k.box('planks', X + 2.2 + s * 0.75, 0.37, z, 0.08, 0.74, 0.7); for (let i = 0; i < 7; i++) k.cyl('mustard', X + 1.55 + (i % 4) * 0.4, 0.81 + (i > 3 ? 0.05 : 0), z + (i > 3 ? 0.1 : -0.12), 0.15, 0.045, 0.15, 14);
  sack(k, X - 1.7, 0, z - 0.3, 0.4); sack(k, X - 1.75, 0, z + 0.5, -0.3); k.box('planks', X + 2.2, 0.42, z + 1.3, 1.8, 0.06, 0.34); for (const s of [-1, 1]) k.box('planks', X + 2.2 + s * 0.7, 0.2, z + 1.3, 0.08, 0.4, 0.3);
}
/** После штурма: погнутый турникет, баррикада из ящиков, сгоревшая будка тревоги */
function makeStorm(k: Kit) { const z = Z1 + 5; for (const [x, dz, r] of [[-11, 0.4, 0.3], [-12.2, 1.2, -0.2], [10.8, 0.9, 0.5]] as const) { k.box('planks', W(x), 0.4, z + dz, 0.9, 0.8, 0.8, r); k.box('rust', W(x) + 0.6, 0.2, z + dz + 0.9, 1.3, 0.06, 0.2, r + 0.6); } for (let i = 0; i < 9; i++) k.box(i % 2 ? 'steel' : 'dark', W(-8 + i * 2.1), 0.03, z - 1 + (i * 37 % 10) / 5, 0.34, 0.05, 0.14, i * 1.7); for (const x of [-7, 8]) k.cyl('black', W(x), 0.012, z + 1.5, 1.1, 0.012, 1.1, 20); }
const EATERS: Shopper[] = [still(-12.4, 128.6, Math.PI, 'talk'), still(-10.9, 129.2, Math.PI, 'idle'), still(-11.6, 130.6, Math.PI, 'idle'), still(-9.4, 125.4, -Math.PI / 2, 'talk')];
const WALKERS: Shopper[] = [still(-8.4, 88.6, 0.6, 'talk'), still(7.6, 91, -1.2, 'idle'), still(8.8, 89.8, -0.8, 'talk')];

export function UprisingScene() {
  const [f, setF] = useState<F & { near?: boolean }>({}), next = useRef(0), sig = useRef('');
  useFrame(({ clock }) => {
    if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.35;
    const w: F & { near?: boolean } = { near: inPlateau(net.me.x) && Math.hypot(net.me.x - W(0), net.me.z - 116) < 85 }; for (const k of FLAGS) w[k] = !!flagOn(k); const s = JSON.stringify(w); if (s !== sig.current) { sig.current = s; setF(w); }
  });
  const left = !f.z09_flour ? 4 : f.z09_flour_out ? 0 : 4 - [f.z09_sack1, f.z09_sack2, f.z09_sack3].filter(Boolean).length, hungry = f.near && f.z09_heard && !f.z09_done;
  return <group name="uprising">
    <Built key={`g${f.z09_gun_off}`} make={makeBox(!!f.z09_gun_off)} />{f.z09_heard && !f.z09_done && left > 0 && <Built key={`s${left}`} make={makeSacks(left)} />}
    {hungry && HUNGRY.map(([x, z, angry], i) => (!angry || f.z09_angry || f.z09_fight) && <One key={i} i={i + 140} q={still(x, f.z09_fight ? z + 5 : z, Math.PI + Math.atan2(-x, 14) * -0.6, i % 3 ? 'talk' : 'idle')} city={false} />)}
    {hungry && <Sign text="ХЛЕБА" sub="Сто первый километр, восьмой день" pos={[W(-6), 1.5, 120.3]} rot={Math.PI} w={2} color={PAL.danger} bg={PAL.cream} />}
    {f.z09_fed && <><Built make={makeKitchen} /><Sign text="ХЛЕБ ДАРОМ" sub="мука Союза · печёт Клава" pos={[W(KITCHEN_AT[0] + 2.2), 1.9, KITCHEN_AT[1] - 0.6]} w={1.7} color={PAL.cream} bg={PAL.coral} /><pointLight position={[W(KITCHEN_AT[0]), 1.2, KITCHEN_AT[1] + 0.9]} color={PAL.lampFire} intensity={6} distance={9} decay={1.7} />{f.near && EATERS.map((q, i) => <One key={`e${i}`} i={i + 160} q={q} />)}</>}
    {f.z09_leader_ada && <><Sign text="ВХОД ДЛЯ ВСЕХ ГРАЖДАН" sub="правило шесть · с девяти до шести" pos={[W(-13.4), 3.4, Z1 + 1.7]} w={3.2} color={PAL.vaultYellow} bg={PAL.navy} />{f.near && WALKERS.map((q, i) => <One key={`w${i}`} i={i + 166} q={q} />)}</>}
    {f.z09_blood && <Built make={makeStorm} />}
  </group>;
}
