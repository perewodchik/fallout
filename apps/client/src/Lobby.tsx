// Начальный экран: житель на подиуме, «Продолжить» с главой и уровнем, кто сейчас в игре, настройки до входа, приглашение.
import { useEffect, useRef, useState } from 'react';
import { BACKGROUNDS } from '@db/shared';
import { useUI } from './store';
import { useHero } from './hero';
import { serverAddress } from './net';
import { Invite } from './Invite';
import { join } from './join';
import { HeroStage } from './Editor';
import { resetTips } from './hints';
import { SettingsPanel, ControlsPanel } from './SettingsPanels';

interface Info { urls: string[]; code: string; players?: { name: string; color: string; level: number }[]; chapter?: number; stage?: string; level?: number; /** страница открыта на ПК хоста */ host?: boolean; /** у хоста уже есть сохранённый мир */ world?: boolean }

/** Забыть на этом ПК всё, что относится к прохождению: сцену пролога, быстрые слоты, показанные подсказки */
const forget = (heroId: string) => { useHero.getState().setMade(false); localStorage.removeItem(`db.prologue.${heroId}`); localStorage.removeItem('db.slots'); resetTips(); };

/** «Начать заново?» — что пропадёт и что останется; подтверждение только мышью или Tab, Enter сразу не срабатывает */
function StartOver({ info, name, heroId, close }: { info: Info; name: string; heroId: string; close: () => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Escape' && !busy) close(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [busy, close]);
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const r = await fetch(`${location.protocol}//${serverAddress()}/api/restart`, { method: 'POST', body: JSON.stringify({ hero: heroId }) }), j = await r.json() as { error?: string };
      if (j.error) { setErr(j.error); setBusy(false); return; }
      forget(heroId); useUI.getState().set({ screen: 'editor', error: '' });
    } catch { setErr('Сервер не ответил. Проверьте, что игра запущена.'); setBusy(false); }
  };
  return <div className="askwrap" onMouseDown={e => { if (e.target === e.currentTarget && !busy) close(); }}>
    <div className="panel ask" role="dialog" aria-modal="true" aria-labelledby="askt">
      <header id="askt">НАЧАТЬ ЗАНОВО?</header>
      <div className="body">
        <p><b>{name || 'Житель'}</b>{info.level ? ` потеряет уровень ${info.level}, опыт и все вещи.` : ' начнёт с нуля.'}</p>
        {info.host ? <p>Сюжет, база, машины и задания начнутся с самого начала, с дня рождения в убежище. Напарники сохранят свой уровень и вещи, но мир у вас общий.</p>
          : <p>Мир принадлежит хосту, поэтому сюжет останется на том же месте. Начать его сначала можно только на ПК хоста.</p>}
        <p className="muted">Внешность и имя останутся, их можно поменять перед стартом. Прежнее сохранение уйдёт в папку «архив» рядом с сохранениями хоста.</p>
        {err && <div className="err">{err}</div>}
        <div className="row2"><button className="btn" autoFocus disabled={busy} onClick={close}>Отмена</button><button className="btn danger" disabled={busy} onClick={() => void go()}>{busy ? 'Начинаю…' : 'Начать заново'}</button></div>
      </div>
    </div>
  </div>;
}

export function Lobby() {
  const { connecting, error, set } = useUI();
  const { name, look, profile, heroId, made } = useHero();
  const [info, setInfo] = useState<Info | null>(null);
  const [side, setSide] = useState<'invite' | 'set' | 'keys'>('invite');
  const [more, setMore] = useState(false), [ask, setAsk] = useState(false);
  // новый житель, который пролога ещё не видел, начинает со дня рождения — как из редактора
  const enter = useRef(() => {}); enter.current = () => { if (ask) return; if (!made) { set({ screen: 'editor', error: '' }); return; } if (info && !info.level && info.players && !localStorage.getItem(`db.prologue.${heroId}`)) set({ screen: 'prologue', error: '' }); else void join(); };
  useEffect(() => { if (sessionStorage.getItem('db.enter')) { sessionStorage.removeItem('db.enter'); void join(); } }, []);   // страница обновилась сама — сразу обратно в игру
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const t = (e.target as HTMLElement)?.tagName; if (e.code === 'Enter' && t !== 'BUTTON' && t !== 'INPUT') enter.current(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  // кто в игре и где сюжет: спрашиваем хоста раз в 5 секунд
  useEffect(() => {
    let live = true;
    const poll = () => fetch(`${location.protocol}//${serverAddress()}/api/info?hero=${encodeURIComponent(heroId)}`).then(r => r.json()).then((i: Info) => { if (live) setInfo(i); }).catch(() => { if (live) setInfo({ urls: [], code: '' }); /* хост выключился: не показываем старый список */ });
    void poll(); const t = setInterval(poll, 5000); return () => { live = false; clearInterval(t); };
  }, [heroId]);
  useEffect(() => { if (info?.level && !made) useHero.getState().setMade(true); }, [info?.level, made]);   // житель из старой версии, который уже играл у этого хоста, создан давно
  const lvl = info?.level ?? 0, others = info?.players ?? [];
  return (
    <div className="lobby">
      <HeroStage look={look} />
      <div className="logo">DUST BUDDIES<small>«Купол-Строй» · единая система допуска · терминал 67</small></div>
      <div className="panel join">
        <header>ВХОД В УБЕЖИЩЕ 67</header>
        <div className="body">
          <div className="herocard" style={{ borderColor: look.trim }}>
            <div className="hname">{name || 'Житель'}<span style={{ color: look.trim }}>№ {look.num || '—'}</span></div>
            <div className="muted small">{BACKGROUNDS[profile.bg][0]}{lvl ? ` · уровень ${lvl} у этого хоста` : ' · новый житель у этого хоста'}</div>
          </div>
          <button className="btn primary big" disabled={connecting} onClick={() => enter.current()}>
            {connecting ? 'ПОДКЛЮЧЕНИЕ…' : <><span>{!made ? 'СОЗДАТЬ ПЕРСОНАЖА' : lvl ? 'ПРОДОЛЖИТЬ' : 'ВОЙТИ'}{made && info?.chapter ? <small>Глава {info.chapter}{info.stage ? ` · ${info.stage}` : ''}</small> : null}</span><kbd>Enter</kbd></>}
          </button>
          <div className="online">{!info ? 'Ищу сервер хоста…' : !info.urls.length && !info.players ? 'Сервер не найден. На ПК хоста: npm run host'
            : others.length ? <>Сейчас в игре: {others.map((p, i) => <span key={i}><i style={{ background: p.color }} />{p.name} · ур. {p.level}</span>)}</> : 'Сейчас в игре никого — вы будете первым'}</div>
          {made && <button className="btn" onClick={() => set({ screen: 'editor', error: '' })}>Изменить персонажа</button>}
          {!!info && (!!lvl || (info.host && info.world)) && <button className="btn danger" disabled={connecting} onClick={() => setAsk(true)}>Начать заново</button>}
          <button className={`btn${side !== 'invite' ? ' on' : ''}`} onClick={() => setSide(side === 'invite' ? 'set' : 'invite')}>Настройки и управление</button>
          <button className="btn" onClick={() => setMore(!more)}>{more ? 'Скрыть' : 'Ещё: перенести жителя'}</button>
          {more && <>
            <div className="row2">
              <button className="btn" onClick={() => useHero.getState().exportFile()} title="Файл с внешностью и ПРОФИЛЕМ — перенести на другой ПК">Экспорт</button>
              <label className="btn filebtn" title="Загрузить жителя из файла">Импорт<input type="file" accept=".json,application/json" onChange={async e => {
                const f = e.target.files?.[0]; if (!f) return; const err = useHero.getState().importFile(await f.text()); set({ error: err }); e.target.value = ''; }} /></label>
            </div>
            <div className="muted small">Опыт и вещи хранятся у хоста — у каждого хоста свой прогресс жителя. Сервер: {serverAddress()} · до 4 игроков</div>
          </>}
          {error && <div className="err">{error}</div>}
        </div>
      </div>
      {ask && info && <StartOver info={info} name={name} heroId={heroId} close={() => setAsk(false)} />}
      <div className="panel side">
        {side === 'invite' ? <><header>ПРИГЛАСИТЬ НАПАРНИКА</header><div className="body">{info ? <Invite urls={info.urls} code={info.code} /> : <div className="invite muted">Ищу сервер хоста…</div>}</div></>
          : <><header className="tabs"><button className={side === 'set' ? 'on' : ''} onClick={() => setSide('set')}>НАСТРОЙКИ</button><button className={side === 'keys' ? 'on' : ''} onClick={() => setSide('keys')}>УПРАВЛЕНИЕ</button><button onClick={() => setSide('invite')}>×</button></header>
            <div className="scroll">{side === 'set' ? <SettingsPanel /> : <ControlsPanel />}</div></>}
      </div>
    </div>
  );
}
