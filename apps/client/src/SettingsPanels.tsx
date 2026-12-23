// Настройки и управление — одни и те же на начальном экране и в паузе. Всё хранится на этом ПК (db.*).
import { useEffect, useState } from 'react';
import { KEY_ACTIONS, KEY_GROUPS, RESERVED, keyLabel } from '@db/shared';
import { look, binds, rebindKey, resetKeys, setCapturing, onBinds } from './input';
import { volume, setVolume, sfx } from './sfx';
import { TUBES, tube, setTube, prefs, setPref, FOV_MIN, FOV_MAX } from './settings';
import { QUALITIES, QUALITY, savedQuality, setQuality } from './quality';

function Two({ label, on, a, b, set }: { label: string; on: boolean; a: string; b: string; set: (v: boolean) => void }) {
  return <div className="field"><label>{label}</label><div className="seg"><button className={on ? '' : 'on'} onClick={() => set(false)}>{a}</button><button className={on ? 'on' : ''} onClick={() => set(true)}>{b}</button></div></div>;
}

export function SettingsPanel() {
  const [, force] = useState(0), upd = () => force(n => n + 1);
  const q = savedQuality();
  const pref = <K extends keyof typeof prefs>(k: K) => (v: (typeof prefs)[K]) => { setPref(k, v); sfx('tick'); upd(); };
  return <div className="setlist">
    <h3>Звук и мышь</h3>
    <div className="field"><label>Громкость <b>{Math.round(volume() * 100)}%</b></label><input type="range" min={0} max={1} step={0.05} value={volume()} onChange={e => { setVolume(+e.target.value); sfx('tick'); upd(); }} /></div>
    <div className="field"><label>Чувствительность мыши <b>{(look.sens / 0.0022).toFixed(2)}</b></label><input type="range" min={0.0006} max={0.006} step={0.0002} value={look.sens} onChange={e => { look.sens = +e.target.value; localStorage.setItem('db.sens', e.target.value); upd(); }} /></div>
    <Two label="Мышь по вертикали" on={prefs.invertY} a="Обычно" b="Наоборот" set={pref('invertY')} />
    <Two label="Присесть" on={prefs.crouchToggle} a="Держать" b="Нажал — сидит" set={pref('crouchToggle')} />
    <Two label="Прицел (ПКМ)" on={prefs.aimToggle} a="Держать" b="Нажал — держит" set={pref('aimToggle')} />
    <Two label="Камера в разговоре" on={prefs.talkCam} a="Своя" b="На собеседников" set={pref('talkCam')} />
    <Two label="Подсказки новичку" on={prefs.hints} a="Выключены" b="Включены" set={pref('hints')} />
    <h3>Экран</h3>
    <div className="field"><label>Угол обзора <b>{prefs.fov}°</b></label><input type="range" min={FOV_MIN} max={FOV_MAX} step={1} value={prefs.fov} onChange={e => { setPref('fov', +e.target.value); upd(); }} /></div>
    <div className="field"><label>Цвет интерфейса</label><div className="seg">{TUBES.map(([t, n]) => <button key={t} className={tube() === t ? 'on' : ''} onClick={() => { setTube(t); upd(); }}>{n}</button>)}</div></div>
    <div className="field"><label>Размер интерфейса <b>{prefs.ui}%</b></label><input type="range" min={80} max={130} step={5} value={prefs.ui} onChange={e => { setPref('ui', +e.target.value); upd(); }} /></div>
    <Two label="Полосы кинескопа (меню и браслет)" on={prefs.crt} a="Выключены" b="Включены" set={pref('crt')} />
    <div className="field"><label>Графика (после обновления страницы){q !== QUALITY && <b> · обновите страницу</b>}</label><div className="seg">{QUALITIES.map(([k, n]) => <button key={k} className={q === k ? 'on' : ''} onClick={() => { setQuality(k); sfx('tick'); upd(); }}>{n}</button>)}</div></div>
    <p className="muted small">{q === 'high' ? 'Чёткие мягкие тени, затенение в углах и свечение ламп — для сильной видеокарты.' : q === 'low' ? 'Без теней и постобработки, пониженное разрешение.' : 'Тени и полное освещение; разрешение само подстраивается, чтобы держать кадры.'}</p>
  </div>;
}

/** Клавиши, которые не меняются */
const FIXED: [string, string][] = [['ЛКМ', 'огонь, без ствола — удар'], ['ПКМ', 'прицел'], ['Колесо', 'сменить ствол'], ['Нажать колёсико', 'метка напарнику'], ['1 … 8', 'быстрые слоты, назначаются в браслете'], ['Esc', 'пауза'], ['F3', 'сеть']];

export function ControlsPanel() {
  const [wait, setWait] = useState(''), [note, setNote] = useState(''), [, force] = useState(0);
  useEffect(() => onBinds(() => force(n => n + 1)), []);
  useEffect(() => {
    if (!wait) return;
    setCapturing(true);
    const k = (e: KeyboardEvent) => {   // ловим раньше всех: Enter не должен запустить игру, Esc — закрыть меню
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.code === 'Escape') { setWait(''); setNote(''); return; }
      if (RESERVED.test(e.code)) { setNote(`${keyLabel(e.code)} занята насовсем: Esc — пауза, цифры — быстрые слоты, F3 — сеть`); return; }
      const a = KEY_ACTIONS.find(x => x.id === wait)!, old = binds[wait], other = rebindKey(wait, e.code);
      const o = other && KEY_ACTIONS.find(x => x.id === other);
      setNote(o ? `${keyLabel(e.code)} была у «${o.label}». Поменяли местами: «${o.label}» теперь на ${keyLabel(old)}` : `«${a.label}» — ${keyLabel(e.code)}`);
      sfx('key'); setWait('');
    };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); setCapturing(false); };
  }, [wait]);
  const changed = KEY_ACTIONS.some(a => binds[a.id] !== a.code);
  return <div className="keylist">
    {note && <div className="keynote">{note}</div>}
    {KEY_GROUPS.map(([g, title]) => <section key={g}>
      <h3>{title}</h3>
      {KEY_ACTIONS.filter(a => a.group === g).map(a => <div key={a.id} className="keyrow">
        <span>{a.label}{a.hint && <em> · {a.hint}</em>}</span>
        <button className={`keybtn${wait === a.id ? ' wait' : ''}${binds[a.id] !== a.code ? ' moved' : ''}`} onClick={() => { setNote(''); setWait(wait === a.id ? '' : a.id); }}>
          {wait === a.id ? 'нажмите…' : keyLabel(binds[a.id])}
        </button>
      </div>)}
    </section>)}
    <section><h3>Не меняются</h3>{FIXED.map(([k, d]) => <div key={k} className="keyrow"><span>{d}</span><b className="keyfix">{k}</b></div>)}</section>
    <div className="keyfoot">
      <span className="muted small">Щёлкните по клавише и нажмите новую. Esc — отмена. Занятая клавиша меняется местами.</span>
      <button className="btn" disabled={!changed} onClick={() => { resetKeys(); setNote('Клавиши как были'); }}>Вернуть как было</button>
    </div>
  </div>;
}
