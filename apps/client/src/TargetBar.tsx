// Имя и здоровье врага под перекрестием — сверху по центру, одно на экран (над головами остаются только шкалы)
import { useEffect, useRef, useState } from 'react';
import { ENEMIES, ES, WORLD, rayBox } from '@db/shared';
import { net } from './net';

/** Видно ли врага: луч на высоте глаз не упирается в стены и ящики (как los на сервере) */
function clear(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz); if (d < 0.01) return true;
  const o = { x: ax, y: 1.4, z: az }, dir = { x: dx / d, y: 0, z: dz / d };
  return !WORLD.boxes.some(b => rayBox(o, dir, b) < d - 0.4);
}

export function TargetBar() {
  const [t, setT] = useState<{ name: string; hp: number; calm: boolean } | null>(null), keep = useRef({ id: -1, until: 0 });
  useEffect(() => {
    const iv = setInterval(() => {
      const cam = (window as any).__cam; if (!cam) return;
      const now = performance.now(), yaw = cam.rotation.y; let best = -1, bd = 1;
      for (const [id, e] of net.enemies) {
        const v = e.view, dx = v.x - cam.position.x, dz = v.z - cam.position.z, d = Math.hypot(dx, dz);
        if (v.state === ES.Dead || v.aim && ENEMIES[e.type]?.robot || d > 45) continue;
        const a = Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - yaw), Math.cos(Math.atan2(-dx, -dz) - yaw))) * d;   // промах по ширине, м
        if (a < 0.7 && Math.cos(Math.atan2(-dx, -dz) - yaw) > 0 && a + d * 0.02 < bd && clear(net.me.x, net.me.z, v.x, v.z)) { bd = a + d * 0.02; best = id; }
      }
      if (best >= 0) keep.current = { id: best, until: now + 900 };
      const e = now < keep.current.until ? net.enemies.get(keep.current.id) : undefined;
      // спокойный и целый — только имя: стражник у ворот не мишень
      const calm = !!e && e.view.hp > 0.995 && e.view.state !== ES.Chase && e.view.state !== ES.Attack;
      setT(p => !e ? null : p && p.hp === e.view.hp && p.calm === calm && p.name === ENEMIES[e.type]?.name ? p : { name: ENEMIES[e.type]?.name ?? '', hp: e.view.hp, calm });
    }, 90);
    return () => clearInterval(iv);
  }, []);
  if (!t) return null;
  return <div className="target">{!t.calm && <div className="gauge"><b style={{ width: `${Math.max(0, t.hp) * 100}%` }} /></div>}<span>{t.name}</span></div>;
}
