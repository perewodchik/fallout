// Компас вверху по центру: стороны света, цель (ромб), напарники (их цвет), враги рядом (риски). Холст — чтобы ход был плавным, без React.
import { useEffect, useRef } from 'react';
import { INTERACT, ES, S, PLACES, levelAt, vaultGoal } from '@db/shared';
import { flagOn, net } from './net';
import { look } from './input';
import { phosphor } from './settings';
import { hereQuest, tracked } from './Toasts';
import { drawMark, markAt } from './Marks';
import { interactHidden, roomTasks, goal2 } from './MissionHud';

const W = 460, H = 46, FOV = Math.PI * 0.95;
const SIDES = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Куда идти сейчас: точки взаимодействия текущей стадии на своём уровне */
export function goals(lv = levelAt(net.me.x)): { x: number; z: number }[] {
  const q = net.quest; if (q.done) return [];
  if (q.stage === S.rooms && lv === 2) return roomTasks().filter(t => !t.done).slice(0, 1);
  if (q.stage === S.exit) return lv === 1 ? [{ x: 0, z: -24 }] : [];
  const g2 = goal2();
  if (g2) {   // на поверхности — только выбранное в браслете задание
    if (lv !== 4) return lv === levelAt(net.me.x) ? (hereQuest()?.at ?? []).map(([x, z]) => ({ x, z })) : [];
    return (tracked()?.at ?? g2.at).map(([x, z]) => ({ x, z }));
  }
  return INTERACT.filter(i => i.stages.includes(q.stage) && levelAt(i.x) === lv && !i.shop && !i.board && !i.bench && (!i.place || i.id === 'order_wreck' && !q.flags.order_core) && i.id !== 'event' && (!i.needs || flagOn(i.needs)) && !interactHidden(i) && vaultGoal(i.id, q.stage, q.flags, lv) !== false);
}

export function Compass() {
  const ref = useRef<HTMLCanvasElement>(null!);
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d')!, k = Math.min(2, devicePixelRatio || 1); c.width = W * k; c.height = H * k;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const col = phosphor(), head = -look.yaw, half = W / 2 - 6;
      const X = (a: number) => W / 2 + wrap(a - head) / (FOV / 2) * half, seen = (a: number) => Math.abs(wrap(a - head)) < FOV / 2;
      const bearing = (x: number, z: number) => Math.atan2(x - net.me.x, -(z - net.me.z));
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, H);
      g.fillStyle = col; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 3;
      g.fillRect(0, 10, W, 2); g.fillRect(0, 4, 2, 14); g.fillRect(W - 2, 4, 2, 14);
      g.textAlign = 'center'; g.textBaseline = 'top'; g.font = '700 14px Iosevka, monospace';
      for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; if (seen(a)) g.fillRect(X(a) - 1, 12, 2, i % 3 ? 4 : 8); }
      SIDES.forEach((n, i) => { const a = i * Math.PI / 4; if (seen(a)) g.fillText(n, X(a), 23); });
      for (const e of net.enemies.values()) {   // враги в 25 м
        const v = e.view; if (v.state === ES.Dead || v.aim || Math.hypot(v.x - net.me.x, v.z - net.me.z) > 25) continue;
        const a = bearing(v.x, v.z); if (seen(a)) { g.fillStyle = '#ff5a3a'; g.fillRect(X(a) - 2, 1, 4, 8); }
      }
      for (const r of net.remotes.values()) { const a = bearing(r.view.x, r.view.z); if (!seen(a)) continue; g.fillStyle = net.roster.get(r.id)?.color ?? col; g.fillRect(X(a) - 3, 2, 6, 6); }
      // места пустоши в 250 м: полый треугольник и первое слово названия
      if (levelAt(net.me.x) === 4) {
        g.font = '600 10px Iosevka, monospace'; g.strokeStyle = col; g.globalAlpha = 0.7; g.lineWidth = 1.5;
        const taken: number[] = [];   // подписи не наезжают: ближнее место важнее
        for (const { p } of PLACES.map(p => ({ p, d: Math.hypot(p.x - net.me.x, p.z - net.me.z) })).filter(o => o.d >= o.p.r && o.d <= 250).sort((a, b) => a.d - b.d)) {
          const a = bearing(p.x, p.z); if (!seen(a)) continue; const x = X(a); if (taken.some(t => Math.abs(t - x) < 70)) continue; taken.push(x);
          g.beginPath(); g.moveTo(x - 4, 2); g.lineTo(x + 4, 2); g.lineTo(x, 9); g.closePath(); g.stroke();
          g.fillStyle = col; g.fillText(p.name.replace(/[«»]/g, '').split(' ')[0].toUpperCase(), x, 34);
        }
        g.globalAlpha = 1; g.font = '700 14px Iosevka, monospace';
      }
      g.fillStyle = col;
      for (const t of goals()) {   // цель за краем обзора — прижата к краю компаса
        const x = Math.max(8, Math.min(W - 8, X(bearing(t.x, t.z))));
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 6, 7); g.lineTo(x, 14); g.lineTo(x - 6, 7); g.closePath(); g.fill();
      }
      for (const m of net.marks) {   // метки отряда: за краем обзора прижаты к краю, как цель
        if (levelAt(m.x) !== levelAt(net.me.x)) continue; const [mx, , mz] = markAt(m); drawMark(g, m, Math.max(9, Math.min(W - 9, X(bearing(mx, mz)))), 11, 8);
      }
    };
    draw(); return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="compass" />;
}
