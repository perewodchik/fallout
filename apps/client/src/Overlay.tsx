// HUD M0: список игроков, подсказка захвата мыши, Tab — пригласить, F3 — сетевая диагностика.
import { useEffect, useState } from 'react';
import { useUI } from './store';
import { net } from './net';
import { locked, onKey } from './input';
import { Invite } from './Invite';
import { INPUT_HZ, SERVER_HZ, SNAP_HZ, INTERP_DELAY_MS } from '@db/shared';

export function Overlay() {
  const { net3, invite, note, set } = useUI();
  const [, force] = useState(0);
  useEffect(() => {
    const off = onKey((c) => {
      if (c === 'F3') set({ net3: !useUI.getState().net3 });
      if (c === 'Tab') { set({ invite: !useUI.getState().invite }); if (document.pointerLockElement) document.exitPointerLock(); }
    });
    const t = setInterval(() => force(n => n + 1), 250);
    return () => { off(); clearInterval(t); };
  }, [set]);
  const s = net.stats, me = net.hello;
  const players = [...net.roster.values()].map(p => ({ ...p, self: p.id === me?.id })).sort((a, b) => Number(b.self) - Number(a.self));
  const q = s.rtt < 30 ? 'ok' : s.rtt < 80 ? 'warn' : 'bad';
  return (
    <div className="hud">
      <div className="panel party">
        <header>ОТРЯД<span className="tag">{players.length}/4</span></header>
        {players.map(p => <div key={p.id} className="member"><i style={{ background: p.color }} />{p.name}<span className="muted">{p.self ? ' · вы' : ''}</span><span className="lvl">ур. {p.level}</span></div>)}
        {players.length === 1 && <div className="muted small pad">Напарника нет — <kbd>Tab</kbd> пригласить</div>}
      </div>
      <div className={`ping ${q}`} title="Задержка до хоста">{Math.round(s.rtt)} мс</div>
      {!locked() && !invite && <div className="capture">Щёлкните по экрану, чтобы управлять · <kbd>Esc</kbd> — отпустить мышь</div>}
      {locked() && <div className="cross" />}
      {invite && <div className="panel invitebox"><header>ПРИГЛАСИТЬ НАПАРНИКА<span className="muted"><kbd>Tab</kbd>закрыть</span></header><div className="body"><Invite urls={me?.urls} code={me?.code} /></div></div>}
      {note && <div className="note">{note}</div>}
      {net3 && (
        <div className="panel net3">
          <header>СЕТЬ · F3</header>
          <table><tbody>
            <tr><td>Пинг (RTT)</td><td>{s.rtt.toFixed(1)} мс</td></tr>
            <tr><td>Джиттер</td><td>{s.jitter.toFixed(1)} мс</td></tr>
            <tr><td>Снимков/с</td><td>{s.snapsPerSec} / {SNAP_HZ}</td></tr>
            <tr><td>Тик сервера</td><td>{s.tick} @ {SERVER_HZ} Гц</td></tr>
            <tr><td>Ввод</td><td>{INPUT_HZ} Гц · ждут ответа {s.pending}</td></tr>
            <tr><td>Поправка</td><td>{(s.corr * 100).toFixed(1)} см (пик {(s.corrMax * 100).toFixed(1)})</td></tr>
            <tr><td>Интерполяция</td><td>{INTERP_DELAY_MS} мс</td></tr>
            <tr><td>Позиция</td><td>{net.me.x.toFixed(2)}, {net.me.y.toFixed(2)}, {net.me.z.toFixed(2)}</td></tr>
            <tr><td>Анимация</td><td>{net.anim}</td></tr>
          </tbody></table>
        </div>
      )}
      <div className="hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>ходьба</span><span><kbd>Shift</kbd>бег</span><span><kbd>Space</kbd>прыжок</span>
        <span><kbd>Ctrl</kbd>присесть</span><span><kbd>V</kbd>вид</span><span><kbd>Tab</kbd>пригласить</span><span><kbd>F3</kbd>сеть</span>
        <button className="leave" onClick={() => { net.leave(); }}>ВЫЙТИ</button></div>
    </div>
  );
}
