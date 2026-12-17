// Разговор с жителем своими словами: кого слышно, строка ввода в окне разговора, подсказка рядом с жителем.
// Отвечает модель на ПК хоста — apps/server/src/NpcTalk.ts. Готовые варианты диалога работают как раньше.
import { useRef, useState } from 'react';
import { DIALOGS, NPCS, TALK_NEAR, dwellerPosAt, levelAt, type Npc } from '@db/shared';
import { net } from './net';
import { sfx } from './sfx';

/** Диалог, который открывает житель (стражники говорят одним голосом) */
export const DLG_OF: Record<string, string> = { guard_l: 'gate', guard_r: 'gate' };
const here = (n: Npc) => { const f = net.quest.flags; return !(n.stages && !n.stages.includes(net.quest.stage) || n.show && !f[n.show] || n.gone && f[n.gone]); };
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
/** Последняя фраза и ответ — в окне разговора */
export const talkNow = (npc?: string | null) => { const t = net.talk; return t && npc && (DLG_OF[t.npc] ?? t.npc) === npc && performance.now() - net.talkAt < 60_000 ? t : null; };

/** Строка «своими словами» под вариантами ответа */
export function OwnWords({ npc }: { npc: string }) {
  const [text, setText] = useState(''), box = useRef<HTMLInputElement>(null), n = talkTo(), t = talkNow(npc);
  if (!n || npc === 'klod' || npc === 'hvat' || DIALOGS[npc]?.[net.dlg.node!]?.end) return null;
  const send = () => { const s = text.trim(); if (!s || t?.st === 'think') return; net.chat(s); sfx('ui'); setText(''); };
  return (
    <form className="ownwords" onSubmit={e => { e.preventDefault(); send(); }}>
      <input ref={box} value={text} maxLength={300} placeholder="Или спросите своими словами — о чём угодно" onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); box.current?.blur(); } }} />
      <button type="submit" disabled={!text.trim() || t?.st === 'think'}>{t?.st === 'think' ? 'думает…' : 'Сказать'}</button>
    </form>);
}
