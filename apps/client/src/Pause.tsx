// Мышь отпущена. Три случая (input.ts → release):
//  • игра сама открыла окно (браслет, диалог, костёр) и оно закрылось — захват возвращается сам, без паузы;
//  • браузер не дал захватить снова или игрок ушёл из окна — маленькая плашка «Щёлкните, чтобы продолжить», интерфейс на месте;
//  • игрок нажал Esc — меню паузы: что вокруг, цель, отряд; настройки и управление. Мир не останавливается — игра сетевая.
import { useEffect, useState } from 'react';
import { PS, ES } from '@db/shared';
import { medOpen, net } from './net';
import { useUI } from './store';
import { release, relock, markPanel, kb, keyText } from './input';
import { Invite, PhoneLink } from './Invite';
import { objectiveNow } from './MissionHud';
import { hereQuest } from './Toasts';
import { SettingsPanel, ControlsPanel } from './SettingsPanels';

/** Открыто другое окно (диалог, взлом, торговля, итоги, мини-игры M6.5, убежища) — пауза не нужна */
export const modalOpen = () => useUI.getState().bug || !!net.sits[net.id]?.[5] || !!net.panel || (!!net.dlg.node && net.dlg.speaker === net.id) || (net.hack.open && net.hack.hacker === net.id) || (net.pick.open && net.pick.picker === net.id) || net.defuse.open || net.power.open || net.blowVote.open || !!net.court?.open || !!net.mail?.open || !!net.ark?.open || !!net.homes?.openPanel || !!net.union?.openTab || medOpen(net.mednogorsk) || !!net.vaults?.activePanel || !!document.querySelector('.hackwrap') || !!net.quest.done;

/** Открыто окно — мышь свободна, кто бы ни захватил её секундой раньше. Новое окно достаточно добавить в modalOpen (или дать ему класс hackwrap) */
export const freeMouse = () => { if (document.pointerLockElement && modalOpen()) document.exitPointerLock(); };
document.addEventListener('pointerlockchange', freeMouse);

let entered = false;   // первый вход: мышь захватывается сама, а если браузер не дал — экран «Начать», а не «Пауза»

export function Pause() {
  const [first] = useState(!entered);
  const [menu, setMenu] = useState(first || release.reason === 'esc');
  useEffect(() => {
    if (first) { entered = true; void relock(); }
    else if (release.reason === 'panel' && !modalOpen()) void relock().then(ok => { if (ok && modalOpen()) freeMouse(); });   // окно закрылось — сразу обратно в игру; не вышло — останется плашка
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter' && !(e.target as HTMLElement)?.closest?.('input, textarea, button')) void relock();   // Enter на кнопке — это нажатие кнопки
      if (e.code === 'Escape' && !menu && !e.repeat && performance.now() - release.modalAt > 400) setMenu(true); };   // этим же нажатием закрыли окно — не пауза
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [menu]);
  if (!menu) return (
    <div className="resume" onClick={() => void relock()}>
      <div><b>Щёлкните, чтобы продолжить</b><span><kbd>Esc</kbd> меню</span></div>
    </div>);
  return <PauseMenu first={first} />;
}

function PauseMenu({ first }: { first: boolean }) {
  const [page, setPage] = useState<'' | 'set' | 'keys' | 'join'>('');
  const [bye, setBye] = useState(false);
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force(n => n + 1), 500); return () => clearInterval(t); }, []);
  return (
    <div className="pause" onClick={e => { if (e.target === e.currentTarget) void relock(); }}>
      <nav className="pmenu">
        <h1>{first ? 'УБЕЖИЩЕ 67' : 'ПАУЗА'}</h1>
        <button className="btn primary" onClick={() => void relock()}>{first ? 'Начать' : 'Продолжить'}<kbd>Enter</kbd></button>
        <button className="btn" onClick={() => { markPanel(); useUI.getState().set({ pip: true }); }} disabled={net.vitals.state === PS.Dead || !net.hasPip}>Браслет «Пульс-3»<kbd>{kb('Tab')}</kbd></button>
        <button className={`btn${page === 'join' ? ' on' : ''}`} onClick={() => setPage(page === 'join' ? '' : 'join')}>Позвать друзей</button>
        <button className={`btn${page === 'set' ? ' on' : ''}`} onClick={() => setPage(page === 'set' ? '' : 'set')}>Настройки</button>
        <button className={`btn${page === 'keys' ? ' on' : ''}`} onClick={() => setPage(page === 'keys' ? '' : 'keys')}>Управление</button>
        {!bye ? <button className="btn" onClick={() => setBye(true)}>Выйти в меню</button>
          : <div className="bye">
            <div>Выйти из игры? Опыт и вещи хранятся у хоста.</div>
            <div className="row2"><button className="btn danger" onClick={() => net.leave()}>Выйти</button><button className="btn" onClick={() => setBye(false)}>Остаться</button></div>
          </div>}
        <p className="pnote">Мир не на паузе — игра сетевая.</p>
      </nav>
      <div className="panel pside">
        {page === 'set' ? <SettingsPanel /> : page === 'keys' ? <ControlsPanel /> : page === 'join' ? <div className="pjoin"><section><h3>Напарник за другим компьютером</h3><Invite urls={net.hello?.urls} code={net.hello?.code} /></section><section><h3>Ваш браслет на телефоне</h3><PhoneLink /></section></div> : <Around />}
      </div>
    </div>
  );
}

/** Что сейчас вокруг: враги рядом, цель, отряд — чтобы пауза не прятала опасность */
function Around() {
  const near = [...net.enemies.values()].filter(e => e.view.state !== ES.Dead && Math.hypot(e.view.x - net.me.x, e.view.z - net.me.z) < 25).length;
  const st = net.quest.done ? null : hereQuest() ?? objectiveNow();
  const squad: { name: string; hp: number; state: number; color: string }[] = [...net.roster.values()].map(p => {
    const self = p.id === net.id, r = net.remotes.get(p.id)?.view;
    return { name: self ? `${p.name} (вы)` : p.name, hp: self ? net.vitals.hp : r?.hp ?? 1, state: self ? net.vitals.state : r?.state ?? PS.Ok, color: p.color };
  });
  if (net.lisa) squad.push({ name: 'Лиза', hp: net.lisa.view.hp, state: net.lisa.view.state, color: '#f2f2f2' });
  if (net.klod) squad.push({ name: 'Клод', hp: net.klod.view.hp, state: net.klod.view.state, color: '#b9c2c9' });
  return <div className="around">
    <div className={`danger${near ? ' on' : ''}`}>{near ? `Враги рядом: ${near}` : 'Рядом тихо'}</div>
    {st && <section><h3>Цель</h3><b>{st.title}</b><p>{keyText(st.goal)}</p></section>}
    <section><h3>Отряд</h3>{squad.map(m => <div key={m.name} className="sq">
      <i style={{ background: m.color }} /><span>{m.name}</span>
      <div className="mhp"><b style={{ width: `${Math.max(0, Math.min(1, m.hp)) * 100}%` }} /></div>
      <em>{m.state === PS.Down ? 'ранен' : m.state === PS.Dead ? 'выбыл' : `${Math.round(m.hp * 100)}%`}</em>
    </div>)}</section>
  </div>;
}
