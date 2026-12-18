// Переезд с затемнением (эффект 'transit' с сервера): Серпантин «Прогресса» на машине и служебный грузовик вниз.
// Экран темнеет только у тех, кто едет; подпись — куда. Сервер переставляет машину на середине (apps/server/src/legends/Expo.ts)
import { useEffect, useState } from 'react';
import { net } from './net';

export function Transit() {
  const [run, setRun] = useState<{ label: string; at: number; t: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => net.onFx(f => { if (f.k === 'transit' && f.ids.includes(net.id)) setRun({ label: f.label, at: performance.now(), t: f.t * 1000 }); }), []);
  useEffect(() => { if (!run) return; let id = 0; const step = () => { tick(n => n + 1); if (performance.now() - run.at < run.t) id = requestAnimationFrame(step); else setRun(null); }; id = requestAnimationFrame(step); return () => cancelAnimationFrame(id); }, [run]);
  if (!run) return null;
  // темнеет за 0,6 с, держит, светлеет последние 0,8 с
  const e = performance.now() - run.at, a = Math.min(1, e / 600, (run.t - e) / 800);
  return <><div className="ridefade" style={{ opacity: Math.max(0, a) }} /><div className="ridelabel">{run.label}</div></>;
}
