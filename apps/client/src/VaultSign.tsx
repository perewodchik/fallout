// Табличка на стене убежища: щиток перед рёбрами и рамой двери, буквы подогнаны под его ширину.
// Трафарет прямо по стене (Stencil) режут рёбра и стойки проёма, а жёлтое по бежевому не читается — по стенам пишем только так; Stencil остаётся для пола.
import { useMemo } from 'react';
import { MP, type V3 } from './Vault';
import { pic } from './Vault163';
import { PAL } from './style/palette';

const noRay = () => {}, FONT = 'Oswald, Bahnschrift, Arial Narrow, sans-serif';
/** Щиток выходит от стены на столько: рёбра — 8 см, стойки и притолока двери — 12 см */
const OUT = 0.15;
/** pos — точка на стене (у самой штукатурки), rot — куда смотрит стена; neon — буквы светятся (лампу рядом ставит lights.tsx) */
export function VaultSign({ text, pos, rot = 0, w = 2.2, h = 0.36, bg = PAL.leafDark, ink = PAL.lampSoft, edge = PAL.mustard, neon }: { text: string; pos: V3; rot?: number; w?: number; h?: number; bg?: string; ink?: string; edge?: string; neon?: string }) {
  const map = useMemo(() => {
    const W = 1024, H = Math.max(64, Math.round(W * h / w));
    return pic(W, H, g => {
      const m = H * 0.07; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = edge; g.lineWidth = Math.max(3, H * 0.035); g.strokeRect(m, m, W - 2 * m, H - 2 * m);
      g.textAlign = 'center'; g.textBaseline = 'middle'; let px = H * 0.62; g.font = `700 ${px}px ${FONT}`; const tw = g.measureText(text).width, room = W - H * 0.5; if (tw > room) g.font = `700 ${px *= room / tw}px ${FONT}`;
      if (neon) { g.shadowColor = neon; g.shadowBlur = H * 0.12; }
      g.fillStyle = neon ?? ink; g.fillText(text, W / 2, H * 0.53); g.shadowBlur = 0;
    });
  }, [text, w, h, bg, ink, edge, neon]);
  return <group position={pos} rotation-y={rot}>
    <mesh position-z={OUT / 2 - 0.02} material={MP().rib} raycast={noRay}><boxGeometry args={[w + 0.06, h + 0.06, OUT]} /></mesh>
    <mesh position-z={OUT - 0.008} raycast={noRay}><planeGeometry args={[w, h]} /><meshStandardMaterial map={map} emissive={PAL.cream} emissiveMap={map} emissiveIntensity={neon ? 1.7 : 0.22} roughness={0.75} /></mesh>
  </group>;
}
