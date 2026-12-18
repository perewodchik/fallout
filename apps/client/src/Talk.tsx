// Разговор с жителем своими словами (текстом или голосом в окне диалога E).
// Отвечает модель на ПК хоста — apps/server/src/NpcTalk.ts. Готовые варианты диалога работают как раньше.
import { useEffect, useRef, useState } from 'react';
import { DIALOGS, NPCS, TALK_NEAR, dwellerPosAt, levelAt, type Npc } from '@db/shared';
import { net, flagOn } from './net';
import { sfx } from './sfx';
import { hush } from './voice';
import { kb, nativeCode } from './input';
import { useUI } from './store';

const SR: any = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
const canHear = !!SR && window.isSecureContext;

/** Диалог, который открывает житель (стражники говорят одним голосом) */
export const DLG_OF: Record<string, string> = { guard_l: 'gate', guard_r: 'gate' };
const here = (n: Npc) => !(n.stages && !n.stages.includes(net.quest.stage) || n.show && !flagOn(n.show) || n.gone && flagOn(n.gone));
/** Житель, к которому обращаются: собеседник из окна разговора или тот, перед кем стоишь */
export function talkTo(): Npc | null {
  const me = net.me, lv = levelAt(me.x), dlg = net.dlg.node ? net.dlg.npc : null; let best: Npc | null = null, b = Infinity;
  for (const n of NPCS) {
    if (n.id === 'klod' || levelAt(n.x) !== lv || Math.abs(n.x - me.x) > 70 || Math.abs(n.z - me.z) > 70 || !here(n)) continue;
    const at = dwellerPosAt(n, net.worldTimeNow()), dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz), mine = !!dlg && (DLG_OF[n.id] ?? n.id) === dlg;
    if (d > TALK_NEAR + (mine ? 2.5 : 0) || !mine && d > 1.2 && (-dx * Math.sin(me.yaw) - dz * Math.cos(me.yaw)) / d < 0.6) continue;
    const k = d - (mine ? 100 : 0); if (k < b) { b = k; best = n; }
  }
  return best;
}
/** Последняя фраза и ответ — в окне разговора (не протухает, пока окно диалога с этим жителем открыто) */
export const talkNow = (npc?: string | null) => {
  const t = net.talk;
  if (!t || !npc || (DLG_OF[t.npc] ?? t.npc) !== npc) return null;
  if (net.dlg.node && net.dlg.npc === npc) return t;
  return performance.now() - net.talkAt < 60_000 ? t : null;
};

/** Строка «своими словами» под вариантами ответа (текст + голос по кнопке или клавише Y) */
export function OwnWords({ npc }: { npc: string }) {
  const [text, setText] = useState(''), [heard, setHeard] = useState<string | null>(null), [err, setErr] = useState('');
  const box = useRef<HTMLInputElement>(null), rec = useRef<any>(null), heldY = useRef(false);
  const n = talkTo(), t = talkNow(npc);
  const enabled = !!n && npc !== 'klod' && npc !== 'hvat' && !DIALOGS[npc]?.[net.dlg.node!]?.end;
  const thinking = t?.st === 'think', listening = heard !== null;

  const stopVoice = () => { try { rec.current?.stop(); } catch {} };
  const startVoice = () => {
    if (!enabled || !n || thinking || rec.current) return;
    if (!canHear) { setErr('Голосом — только в Chrome или Edge на ПК хоста'); setTimeout(() => setErr(''), 3500); return; }
    const npcId = n.id;
    const r = new SR(); r.lang = 'ru-RU'; r.interimResults = true; r.continuous = true;
    let said = ''; rec.current = r; hush(); sfx('key'); setErr(''); setHeard('');
    r.onresult = (e: any) => { said = [...e.results].map((x: any) => x[0].transcript).join(' '); setHeard(said); };
    r.onerror = (e: any) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setErr(e.error === 'not-allowed' ? 'Браузер не дал доступ к микрофону' : `Микрофон: ${e.error}`);
        setTimeout(() => setErr(''), 3500);
      }
    };
    r.onend = () => {
      if (rec.current === r) rec.current = null;
      heldY.current = false;
      setHeard(null);
      if (said.trim()) { net.chat(said.trim(), false, npcId); sfx('ui'); }
    };
    try { r.start(); } catch { rec.current = null; setHeard(null); }
  };

  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      if (useUI.getState().bug) return;
      const tg = (e.target as HTMLElement)?.tagName;
      if (tg === 'INPUT' || tg === 'TEXTAREA') return;
      if (!e.repeat && nativeCode(e) === 'KeyY' && !rec.current) {
        e.preventDefault(); heldY.current = true; startVoice();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (heldY.current && nativeCode(e) === 'KeyY') { heldY.current = false; stopVoice(); }
    };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  });

  useEffect(() => () => { try { rec.current?.abort(); } catch {} rec.current = null; }, [npc]);

  if (!enabled || !n) return null;
  const send = () => { const s = text.trim(); if (!s || thinking || listening) return; net.chat(s, false, n.id); sfx('ui'); setText(''); };
  return (
    <>
      <form className={`ownwords${thinking ? ' thinking' : ''}${listening ? ' listening' : ''}`} onSubmit={e => { e.preventDefault(); send(); }}>
        <div className="ownbox">
          <input ref={box} value={thinking ? '' : listening ? heard : text} disabled={thinking || listening} maxLength={300}
            placeholder={thinking ? `${n.name} думает над ответом…` : listening ? 'Слушаю… говорите' : 'Или спросите своими словами — о чём угодно'}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); box.current?.blur(); } }} />
          {thinking && <span className="ownspin" aria-hidden="true" />}
          {listening && <span className="ownrec" aria-hidden="true" />}
        </div>
        <button type="button" className={`ownmic${listening ? ' on' : ''}`} disabled={thinking}
          title={listening ? 'Остановить запись и отправить' : `Сказать голосом (или держите ${kb('KeyY')})`}
          onClick={() => listening ? stopVoice() : startVoice()}>
          {listening ? 'Стоп' : `Голос [${kb('KeyY')}]`}
        </button>
        <button type="submit" disabled={!text.trim() || thinking || listening}>{thinking ? 'Ждём…' : 'Сказать'}</button>
      </form>
      {err && <div className="muted small" style={{ marginTop: 4 }}>{err}</div>}
    </>);
}
