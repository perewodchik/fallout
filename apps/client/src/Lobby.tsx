import { useState } from 'react';
import { useUI } from './store';
import { net, serverAddress } from './net';
import { Invite } from './Invite';

export function Lobby() {
  const { screen, error, set } = useUI();
  const [name, setName] = useState(localStorage.getItem('db.name') || '');
  const join = async () => {
    const n = name.trim() || 'Житель';
    localStorage.setItem('db.name', n);
    set({ screen: 'connecting', error: '' });
    try { await net.connect(n); set({ screen: 'game' }); }
    catch (e: any) { set({ screen: 'lobby', error: `Не удалось подключиться к ${serverAddress()}: ${e?.message || e}` }); }
  };
  return (
    <div className="lobby">
      <div className="logo"><span className="atom" />DUST BUDDIES<small>кооператив на пустоши</small></div>
      <form className="panel join" onSubmit={(e) => { e.preventDefault(); join(); }}>
        <header>ВХОД В УБЕЖИЩЕ 77<span className="tag warn">M0 · каркас</span></header>
        <div className="body">
          <label>Имя жителя
            <input autoFocus maxLength={20} value={name} placeholder="Житель" onChange={e => setName(e.target.value)} />
          </label>
          <button className="btn primary" disabled={screen === 'connecting'}>{screen === 'connecting' ? 'ПОДКЛЮЧЕНИЕ…' : <><kbd>Enter</kbd>ВОЙТИ</>}</button>
          {error && <div className="err">{error}</div>}
          <div className="muted small">Сервер: {serverAddress()} · дуэт — эталон, максимум 4 игрока</div>
        </div>
      </form>
      <div className="panel side">
        <header>ПРИГЛАСИТЬ НАПАРНИКА</header>
        <div className="body"><Invite /></div>
      </div>
      <div className="hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>ходьба</span><span><kbd>Shift</kbd>бег</span><span><kbd>Space</kbd>прыжок</span>
        <span><kbd>Ctrl</kbd>присесть</span><span><kbd>Tab</kbd>пригласить</span><span><kbd>F3</kbd>сеть</span><span className="ver">v0.1 · M0</span></div>
    </div>
  );
}
