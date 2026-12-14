import { useEffect } from 'react';
import { BACKGROUNDS, STATS, derived } from '@db/shared';
import { useUI } from './store';
import { useHero } from './hero';
import { serverAddress } from './net';
import { Invite } from './Invite';
import { join } from './join';

export function Lobby() {
  const { connecting, error, set } = useUI();
  const { name, look, profile } = useHero();
  const d = derived(profile);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter') join(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div className="lobby">
      <div className="logo"><span className="atom" />DUST BUDDIES<small>кооператив на пустоши</small></div>
      <div className="panel join">
        <header>ВХОД В УБЕЖИЩЕ 77<span className="tag warn">M1 · персонаж</span></header>
        <div className="body">
          <div className="herocard" style={{ borderColor: look.trim }}>
            <div className="hname">{name || 'Житель'}<span style={{ color: look.trim }}>№ {look.num || '—'}</span></div>
            <div className="muted small">{BACKGROUNDS[profile.bg][0]} · ХП {d.hp} · {profile.tags.join(', ')}</div>
            <div className="hstats">{STATS.map(([k]) => <span key={k}>{k}<b>{profile.stats[k]}</b></span>)}</div>
          </div>
          <button className="btn primary" disabled={connecting} onClick={join}>{connecting ? 'ПОДКЛЮЧЕНИЕ…' : <><kbd>Enter</kbd>ВОЙТИ</>}</button>
          <button className="btn" onClick={() => set({ screen: 'editor', error: '' })}>РЕДАКТОР ЖИТЕЛЯ</button>
          {error && <div className="err">{error}</div>}
          <div className="muted small">Сервер: {serverAddress()} · дуэт — эталон, максимум 4 игрока</div>
        </div>
      </div>
      <div className="panel side">
        <header>ПРИГЛАСИТЬ НАПАРНИКА</header>
        <div className="body"><Invite /></div>
      </div>
      <div className="hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>ходьба</span><span><kbd>Shift</kbd>бег</span><span><kbd>Space</kbd>прыжок</span>
        <span><kbd>Ctrl</kbd>присесть</span><span><kbd>V</kbd>вид</span><span><kbd>Tab</kbd>пригласить</span><span><kbd>F3</kbd>сеть</span><span className="ver">v0.2 · M1</span></div>
    </div>
  );
}
