// Пауза (Esc или мышь отпущена): продолжить, настройки экрана и звука, управление, выход. Мир не останавливается — игра сетевая.
import { useEffect, useState } from 'react';
import { PS } from '@db/shared';
import { medOpen, net } from './net';
import { useUI } from './store';
import { look } from './input';
import { volume, setVolume, sfx } from './sfx';
import { TUBES, tube, setTube } from './settings';

/** Открыто другое окно (диалог, взлом, торговля, итоги, мини-игры M6.5, убежища) — пауза не нужна */
export const modalOpen = () => !!net.panel || (!!net.dlg.node && net.dlg.speaker === net.id) || (net.hack.open && net.hack.hacker === net.id) || (net.pick.open && net.pick.picker === net.id) || net.defuse.open || net.power.open || net.blowVote.open || !!net.court?.open || !!net.mail?.open || !!net.ark?.open || !!net.homes?.openPanel || !!net.union?.openTab || medOpen(net.mednogorsk) || !!net.vaults?.panel || !!net.quest.done;

const KEYS: [string, string][] = [
  ['W A S D', 'ходьба; Shift — бег, Space — прыжок, Ctrl или C — присесть'], ['ЛКМ', 'огонь, без ствола — удар'], ['ПКМ', 'прицел'], ['F', 'пинок: отбрасывает и оглушает'], ['X', 'убрать или достать ствол'],
  ['E', 'действие, обыскать; держать — поднять раненого'], ['Z', 'взять всё из ящика, не открывая'], ['J', 'выйти из силовой брони'], ['E E', 'взять раненого на плечо, положить'], ['Q', 'Прицел-Пульс'], ['G', 'граната: держать — дальше'], ['R', 'перезарядка'],
  ['1 … 8', 'быстрые слоты, назначаются в браслете'], ['Колесо', 'сменить ствол'], ['Tab', 'браслет «Пульс-3»'], ['V', 'вид от 1-го или 3-го лица'], ['N', 'радио'], ['F3', 'сеть'], ['Enter', 'написать отряду или Клоду: «за мной», «стой», «стреляй», «обыщи», «поставь вышку» — и просто поговорить'], ['Y', 'держать — сказать Клоду голосом (Chrome, Edge)'],
];

let entered = false;   // первый вход: мышь захватывается сама, а если браузер не дал — экран «Начать», а не «Пауза»
export function Pause() {
  const resume = () => { void ((document.querySelector('canvas[data-engine]') as HTMLCanvasElement | null)?.requestPointerLock?.() as Promise<void> | undefined)?.catch?.(() => {}); };
  const [first] = useState(!entered);
  useEffect(() => { if (first) { entered = true; resume(); } }, []);
  const [page, setPage] = useState<'' | 'set' | 'keys'>('');
  const [, force] = useState(0), upd = () => force(n => n + 1);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Enter') resume(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const low = localStorage.getItem('db.quality') === 'low';
  return (
    <div className="pause" onClick={e => { if (e.target === e.currentTarget) resume(); }}>
      <nav className="pmenu">
        <h1>{first ? 'УБЕЖИЩЕ 67' : 'ПАУЗА'}</h1>
        <button className="btn primary" onClick={resume}>{first ? 'Начать' : 'Продолжить'}</button>
        <button className="btn" onClick={() => useUI.getState().set({ pip: true })} disabled={net.vitals.state === PS.Dead || !net.hasPip}>Браслет «Пульс-3»</button>
        <button className="btn" onClick={() => setPage(page === 'set' ? '' : 'set')}>Настройки</button>
        <button className="btn" onClick={() => setPage(page === 'keys' ? '' : 'keys')}>Управление</button>
        <button className="btn" onClick={() => net.leave()}>Выйти</button>
      </nav>
      {page === 'set' && <div className="panel pside">
        <div className="field"><label>Громкость <b>{Math.round(volume() * 100)}%</b></label><input type="range" min={0} max={1} step={0.05} value={volume()} onChange={e => { setVolume(+e.target.value); sfx('tick'); upd(); }} /></div>
        <div className="field"><label>Чувствительность мыши <b>{(look.sens / 0.0022).toFixed(2)}</b></label><input type="range" min={0.0006} max={0.006} step={0.0002} value={look.sens} onChange={e => { look.sens = +e.target.value; localStorage.setItem('db.sens', e.target.value); upd(); }} /></div>
        <div className="field"><label>Экран</label><div className="seg">{TUBES.map(([t, n]) => <button key={t} className={tube() === t ? 'on' : ''} onClick={() => { setTube(t); upd(); }}>{n}</button>)}</div></div>
        <div className="field"><label>Графика (после обновления страницы)</label><div className="seg"><button className={low ? '' : 'on'} onClick={() => { localStorage.removeItem('db.quality'); upd(); }}>Обычная</button><button className={low ? 'on' : ''} onClick={() => { localStorage.setItem('db.quality', 'low'); upd(); }}>Для слабого ПК</button></div></div>
      </div>}
      {page === 'keys' && <div className="panel pside"><table><tbody>{KEYS.map(([k, d]) => <tr key={k}><td>{k}</td><td>{d}</td></tr>)}</tbody></table></div>}
    </div>
  );
}
