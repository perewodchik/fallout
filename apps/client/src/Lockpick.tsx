// «Отмычка»: мышь — угол шпильки (−90…90°), D/пробел — проворачивать цилиндр. Рядом с верным углом цилиндр идёт до конца (90° — открыто);
// давить дальше, чем пускает замок, — шпилька гнётся и ломается. Мини-игра локальная, сервер получает итог (open/break/quit).
import { useEffect, useRef, useState } from 'react';
import { INTERACT, PICK, pickMaxTurn, type MsgPick } from '@db/shared';
import { kb, nativeCode } from './input';
import { net } from './net';
import { sfx } from './sfx';

export function Lockpick({ st }: { st: MsgPick }) {
  const svg = useRef<SVGSVGElement>(null);
  const s = useRef({ angle: 0, turn: 0, stress: 0, turning: false, done: false });
  const [, force] = useState(0);
  useEffect(() => {
    s.current = { angle: 0, turn: 0, stress: 0, turning: false, done: false };
    if (document.pointerLockElement) document.exitPointerLock();
    const move = (e: MouseEvent) => {
      const r = svg.current?.getBoundingClientRect(); if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2), dy = (r.top + r.height / 2) - e.clientY;
      s.current.angle = Math.max(-90, Math.min(90, Math.atan2(dx, Math.max(1, dy)) * 180 / Math.PI));
    };
    const key = (e: KeyboardEvent, on: boolean) => {
      if (nativeCode(e) === 'KeyD' || e.code === 'Space') { s.current.turning = on; e.preventDefault(); }
      if (on && e.code === 'Escape') { net.pickResult('quit'); }
    };
    const kd = (e: KeyboardEvent) => key(e, true), ku = (e: KeyboardEvent) => key(e, false);
    const md = (e: MouseEvent) => { if (e.button === 0) s.current.turning = true; }, mu = () => { s.current.turning = false; };
    window.addEventListener('mousemove', move); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu);
    let last = performance.now(), raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const c = s.current; if (c.done) return;
      const max = pickMaxTurn(c.angle, st.sweet!, st.zone!);
      if (c.turning) {
        c.turn = Math.min(max, c.turn + PICK.turnSpeed * dt);
        if (c.turn >= PICK.full - 0.5) { c.done = true; sfx('clank'); net.pickResult('ok'); }
        else if (c.turn >= max - 0.5) { c.stress += dt; if (c.stress >= PICK.breakTime) { c.stress = 0; c.turn = 0; sfx('metalHit'); net.pickResult('break'); } }
      } else { c.turn = Math.max(0, c.turn - PICK.back * dt); c.stress = Math.max(0, c.stress - dt * 2); }
      force(n => n + 1); raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('mousemove', move); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('mousedown', md); window.removeEventListener('mouseup', mu); };
  }, [st.sweet, st.pins]);   // новая шпилька (после поломки) — заново
  const c = s.current, shake = c.stress > 0 ? (Math.random() - 0.5) * c.stress * 6 : 0;
  (window as any).__pick = { ...st, state: c };   // для автотестов
  return (
    <div className="hackwrap">
      <div className="panel pickbox">
        <header>ОТМЫЧКА · {(INTERACT.find(i => i.id === st.id)?.name ?? 'замок').toUpperCase()}<span className="muted">шпилек: {st.pins}</span></header>
        <div className="body">
          <svg ref={svg} viewBox="-120 -120 240 240" className="picksvg">
            <circle r="104" className="lockring" />
            <g transform={`rotate(${c.turn + shake})`}>
              <circle r="78" className="lockcyl" />
              <rect x="-6" y="-50" width="12" height="42" rx="3" className="lockslot" />
              <rect x="-40" y="-6" width="80" height="12" rx="4" className="lockbar" />
            </g>
            <g transform={`rotate(${c.angle + shake * 2})`}>
              <rect x="-2" y="-118" width="4" height="70" className="pin" />
              <circle cy="-118" r="4" className="pin" />
            </g>
            <rect x="60" y="-12" width="56" height="24" rx="4" transform={`rotate(${c.turn})`} className="tension" />
          </svg>
          <div className="pickhelp">
            <div><kbd>Мышь</kbd>угол шпильки</div><div><kbd>{kb('KeyD')}</kbd>/<kbd>ЛКМ</kbd>проворачивать — держать</div>
            <div className="muted small">Цилиндр идёт до конца только у верного угла. Дрожит — отпустите, иначе шпилька сломается.</div>
            <div className="bar"><b style={{ width: `${(c.turn / PICK.full) * 100}%`, background: c.stress > 0.3 ? 'var(--bad)' : undefined }} /></div>
            <div className="muted small"><kbd>Esc</kbd>бросить</div>
          </div>
        </div>
      </div>
    </div>
  );
}
