// Чат отряда и связь с Клодом. Enter — строка ввода, Y (держать) — сказать голосом (распознаёт браузер, Chrome и Edge).
// Мышь остаётся захваченной: строка ловит только клавиши. Сервер — apps/server/src/Klod.ts
import { useEffect, useRef, useState } from 'react';
import { PS } from '@db/shared';
import { net } from './net';
import { held, locked, onKey } from './input';
import { modalOpen } from './Pause';
import { nearInteract } from './MissionHud';
import { useUI } from './store';
import { sfx } from './sfx';
import { hushKlod, isTalking } from './voice';
import { talkTo } from './Talk';

const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
/** Голос доступен только на localhost и https: так устроены браузеры */
const canHear = !!SR && window.isSecureContext;
const free = () => (locked() || !!(window as any).__forceInput) && !modalOpen() && !useUI.getState().pip;

net.listener = () => talkTo()?.id;
export function Chat() {
  const [who, setWho] = useState<string | null>(null);
  useEffect(() => { const t = setInterval(() => setWho(free() ? talkTo()?.name ?? null : null), 250); return () => clearInterval(t); }, []);
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [heard, setHeard] = useState<string | null>(null), [err, setErr] = useState('');
  const [to, setTo] = useState('');
  const rec = useRef<any>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const listen = () => {
      if (!canHear) { setErr('Голосом — только в Chrome или Edge на ПК хоста. Напишите: Enter'); setTimeout(() => setErr(''), 3500); return; }
      const r = new SR(); r.lang = 'ru-RU'; r.interimResults = true; r.continuous = true; let said = ''; rec.current = r; hushKlod(); sfx('key'); setHeard('');
      r.onresult = (e: any) => { said = [...e.results].map((x: any) => x[0].transcript).join(' '); setHeard(said); };
      r.onerror = (e: any) => { setErr(e.error === 'not-allowed' ? 'Браузер не дал доступ к микрофону' : e.error === 'no-speech' ? '' : `Микрофон: ${e.error}`); setTimeout(() => setErr(''), 3500); };
      r.onend = () => { if (rec.current === r) rec.current = null; setHeard(null); if (said.trim()) net.chat(said.trim(), true); };
      try { r.start(); } catch { rec.current = null; setHeard(null); }
    };
    const off = onKey(c => { if (!free()) return; if (c === 'Enter') { setText(''); setTo(talkTo()?.name ?? ''); setOpen(true); } if (c === 'KeyY' && !rec.current) listen(); });
    const t = setInterval(() => { if (rec.current && !held('KeyY')) rec.current.stop(); }, 60);
    return () => { off(); clearInterval(t); rec.current?.abort(); };
  }, []);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  const close = () => { setOpen(false); input.current?.blur(); };
  const key = (e: React.KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === 'Enter') { if (text.trim()) { net.chat(text.trim()); sfx('ui'); } close(); }
    if (e.key === 'Escape') close();
  };
  if (open) return <div className="chat"><span>&gt;</span><input ref={input} value={text} maxLength={300} placeholder={to ? `${to} — о чём угодно` : net.klodState ? (net.roster.size > 1 ? 'отряду; Клоду — начните с «Клод, …»' : 'Клоду') : 'отряду'} onChange={e => setText(e.target.value)} onKeyDown={key} onBlur={() => setOpen(false)} /></div>;
  if (heard !== null) return <div className="chat rec"><i />{heard || 'говорите…'}</div>;
  if (err) return <div className="chat"><em>{err}</em></div>;
  const t = net.talk && performance.now() - net.talkAt < 25_000 && net.talk.st === 'think' ? net.talk : null;
  if (t) return <div className="chat tip">{t.name} думает…</div>;
  return who && !net.dlg.node && !net.panel && !nearInteract()?.npc ? <div className="chat tip"><kbd>Enter</kbd> поговорить: {who}</div> : null;
}

/** Строка Клода в списке отряда: лампа «слушает / думает / говорит», чем занят, на чём работает разум */
export function KlodRow() {
  const st = net.klodState, v = net.klod?.view; if (!st || net.roster.size > 3) return null;
  const talk = isTalking('Клод'), mode = talk ? 'говорит' : st.think ? 'думает' : st.doing;
  return (
    <div className={`member klod${v && v.state !== PS.Ok ? ' down' : ''}`}>
      <i className={talk ? 'talk' : st.think ? 'think' : ''} />
      <div className="mname">Клод<span className="lvl">{st.mind === 'live' ? 'андроид' : st.mind === 'limit' ? 'лимит подписки' : 'простой режим'}</span>
        {v && <div className="mhp"><b style={{ width: `${v.hp * 100}%` }} /></div>}
        <div className="kdo">{mode}</div>
        {v?.state === PS.Down && <div className="mstate">{v.y > 0.9 ? 'НА ПЛЕЧЕ' : 'ПЕРЕЗАГРУЗКА'}</div>}
      </div>
    </div>);
}
