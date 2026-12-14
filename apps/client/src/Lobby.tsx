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
  useEffect(() => { if (sessionStorage.getItem('db.enter')) { sessionStorage.removeItem('db.enter'); void join(); } }, []);   // страница обновилась сама — сразу обратно в игру
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter') join(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  return (
    <div className="lobby">
      <div className="logo">DUST BUDDIES<small>«Купол-Строй» · единая система допуска · терминал 67</small></div>
      <div className="panel join">
        <header>ВХОД В УБЕЖИЩЕ 67</header>
        <div className="body">
          <div className="herocard" style={{ borderColor: look.trim }}>
            <div className="hname">{name || 'Житель'}<span style={{ color: look.trim }}>№ {look.num || '—'}</span></div>
            <div className="muted small">{BACKGROUNDS[profile.bg][0]} · ХП {d.hp} · {profile.tags.join(', ')}</div>
            <div className="hstats">{STATS.map(([k]) => <span key={k}>{k}<b>{profile.stats[k]}</b></span>)}</div>
          </div>
          <button className="btn primary" disabled={connecting} onClick={join}>{connecting ? 'ПОДКЛЮЧЕНИЕ…' : <><kbd>Enter</kbd>ВОЙТИ</>}</button>
          <button className="btn" onClick={() => set({ screen: 'editor', error: '' })}>РЕДАКТОР ЖИТЕЛЯ</button>
          <div className="row2">
            <button className="btn" onClick={() => useHero.getState().exportFile()} title="Файл с внешностью и ПРОФИЛЕМ — перенести на другой ПК">ЭКСПОРТ</button>
            <label className="btn filebtn" title="Загрузить жителя из файла">ИМПОРТ<input type="file" accept=".json,application/json" onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return; const err = useHero.getState().importFile(await f.text()); set({ error: err }); e.target.value = ''; }} /></label>
          </div>
          <div className="muted small">Опыт и вещи хранятся у хоста — у каждого хоста свой прогресс жителя.</div>
          {error && <div className="err">{error}</div>}
          <div className="muted small">Сервер: {serverAddress()} · до 4 игроков</div>
        </div>
      </div>
      <div className="panel side">
        <header>ПРИГЛАСИТЬ НАПАРНИКА</header>
        <div className="body"><Invite /></div>
      </div>
      <div className="hints"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>ходьба</span><span><kbd>Shift</kbd>бег</span><span><kbd>Space</kbd>прыжок</span>
        <span><kbd>Ctrl</kbd>присесть</span><span><kbd>V</kbd>вид</span><span><kbd>Tab</kbd>браслет (когда найдёте)</span></div>
    </div>
  );
}
