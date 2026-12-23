// Имена над головами не лезут друг на друга: из наложившихся видно ближнее. drei сам ставит ближнему больший z-index.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

export function TagDeclutter() {
  const at = useRef(0);
  useFrame(({ clock }) => {
    if (clock.elapsedTime - at.current < 0.12) return; at.current = clock.elapsedTime;
    const tags = [...document.querySelectorAll<HTMLElement>('.nametag.npc')]; if (!tags.length) return;
    const list = tags.map(el => ({ el, r: el.getBoundingClientRect(), z: +(el.parentElement?.parentElement?.style.zIndex || el.parentElement?.style.zIndex || 0) })).sort((a, b) => b.z - a.z), kept: DOMRect[] = [];
    for (const { el, r } of list) {
      const hit = kept.some(k => r.left < k.right + 6 && r.right > k.left - 6 && r.top < k.bottom + 2 && r.bottom > k.top - 2), o = hit ? '0' : '';
      if (el.style.opacity !== o) el.style.opacity = o; if (!hit) kept.push(r);
    }
  });
  return null;
}
