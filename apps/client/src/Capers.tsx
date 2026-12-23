// Z08 и Z11 в мире: завал на дороге, где ждёт засада, боковая дверь «Космоса» снаружи, ящики Артели у того, кто их получил,
// и опечатанная мастерская. Данные — packages/shared/src/legends/capers.ts, ход — сервер (Armory.ts, Heist.ts)
import { useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AMBUSH_AT, ARCH_BOOTHS, CARAVANS, inPlateau, type Shopper } from '@db/shared';
import { One } from './MarketFolk';
import { flagOn, net } from './net';
import { Built, W, type Kit } from './PlateauKit';
import { Sign } from './Surface';
import { PAL } from './style/palette';

const FLAGS = ['z08_ambush', 'z08_raiders_end', 'z08_union_end', 'z08_order_end', 'z08_everyone_end', 'z02_truth'] as const;
/** Z02: люди, которые слушают Ларису без бумажки: дугой у окошка справочной */
const LISTEN: Shopper[] = [[-2.6, 3.2], [-1.2, 4.1], [0.6, 4.4], [2, 3.5], [-2, 5.2], [1.4, 5.6]].map(([x, z], i) => ({ x: W(ARCH_BOOTHS[0][0] + x), z: ARCH_BOOTHS[0][1] + z, yaw: Math.PI + Math.atan2(x, z), anim: i % 3 ? 'idle' : 'talk' }) as Shopper);
/** Служебная дверь в восточной стене «Космоса»: коробка, полотно, козырёк с лампой, коврик */
function makeSide(k: Kit) {
  const X = W(-22.47), z = 11.4; k.box('dark', X, 1.1, z, 0.1, 2.24, 1.24); k.box('steel', X + 0.06, 1.05, z, 0.06, 2.1, 1.02); k.box('gold', X + 0.1, 1.05, z + 0.36, 0.05, 0.16, 0.05); k.box('dark', X + 0.4, 2.42, z, 0.9, 0.07, 1.5); k.box('lampN', X + 0.12, 2.28, z, 0.08, 0.1, 0.5);
  k.box('dark', X + 0.5, 0.012, z, 0.7, 0.02, 1); k.box('red', X + 0.1, 1.62, z - 0.12, 0.02, 0.14, 0.5);
}
const crate = (k: Kit, x: number, y: number, z: number, r = 0) => { k.box('planks', x, y + 0.24, z, 0.9, 0.48, 0.52, r); k.box('steel', x, y + 0.24, z, 0.92, 0.06, 0.54, r); k.box('mustard', x, y + 0.49, z, 0.24, 0.012, 0.18, r); };
/** Завал: бревно на козлах и тачка поперёк улицы */
function makeBlock(k: Kit) { const X = W(AMBUSH_AT[0]) - 1.7, z = AMBUSH_AT[1]; k.cyl('planks', X, 0.72, z, 0.13, 4.4, 0.15, 12, [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) for (const a of [-1, 1]) k.box('planks', X + a * 0.24, 0.36, z + s * 1.7, 0.08, 0.86, 0.1, 0); k.cyl('dark', X - 0.9, 0.4, z + 2.9, 0.4, 0.12, 0.4, 20, [0, 0, Math.PI / 2]); k.box('rust', X - 0.6, 0.62, z + 2.9, 1.5, 0.4, 0.8, 0.4); }
const makePile = (i: number, n: number) => (k: Kit) => { const [x, z] = CARAVANS[i], X = W(x) + 2.1, Z = z + 2.4; for (let j = 0; j < n; j++) crate(k, X + (j % 2) * 0.98, Math.floor(j / 4) * 0.49, Z + (Math.floor(j / 2) % 2) * 0.6, j % 3 ? 0.05 : -0.07); };
export function CapersScene() {
  const [f, setF] = useState<Record<string, boolean>>({}), next = useRef(0), sig = useRef('');
  useFrame(({ clock }) => { if (clock.elapsedTime < next.current) return; next.current = clock.elapsedTime + 0.4; if (!inPlateau(net.me.x)) return; const w: Record<string, boolean> = Object.fromEntries(FLAGS.map(k => [k, !!flagOn(k)])); w.near = Math.hypot(net.me.x - W(ARCH_BOOTHS[0][0]), net.me.z - ARCH_BOOTHS[0][1]) < 60; const s = JSON.stringify(w); if (s !== sig.current) { sig.current = s; setF(w); } });
  const all = f.z08_everyone_end;
  return <group name="capers">
    <Built make={makeSide} /><Sign text="СЛУЖЕБНЫЙ ВХОД" pos={[W(-22.4), 2.72, 11.4]} rot={Math.PI / 2} w={1.3} color={PAL.cream} bg={PAL.navy} />
    {f.z02_truth && f.near && LISTEN.map((q, i) => <One key={`l${i}`} i={i + 180} q={q} />)}
    {f.z08_ambush && <Built make={makeBlock} />}
    {(['z08_raiders_end', 'z08_union_end', 'z08_order_end'] as const).map((k, i) => (f[k] || all) && <Built key={`${k}${all}`} make={makePile(i, all ? 4 : 8)} />)}
  </group>;
}
