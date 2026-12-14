// HUD миссии: цель стадии, подсказка взаимодействия (удержание E), субтитры, диалог с выбором реплик, экран итогов.
import { useEffect, useState } from 'react';
import { INTERACT, STAGES, HVAT_DIALOG, DOOR_WAVES, PS, STAT_KEYS, CONTAINERS, LOOT_RADIUS, skillValue, type Interactable, type StatKey } from '@db/shared';
import { net } from './net';
import { useHero } from './hero';
import { onKey } from './input';

/** Ближайший предмет, с которым можно взаимодействовать сейчас (та же проверка, что на сервере, кроме навыка) */
export function nearInteract(): Interactable | null {
  const q = net.quest; if (net.vitals.state !== PS.Ok || q.done) return null;
  let best: Interactable | null = null, bd = Infinity;
  for (const it of INTERACT) {
    if (!it.stages.includes(q.stage)) continue;
    if (it.id === 'hvat' && q.hvat !== 'idle') continue;
    if (it.id === 'door_term' && q.flags.unlocked) continue;
    const d = Math.hypot(net.me.x - it.x, net.me.z - it.z);
    if (d <= it.r && d < bd) { bd = d; best = it; }
  }
  return best;
}
/** Ближайший необысканный контейнер или сумка с лутом */
export function nearLoot(): { id: string; name: string } | null {
  if (net.vitals.state !== PS.Ok) return null;
  let best: { id: string; name: string } | null = null, bd = LOOT_RADIUS;
  for (const c of CONTAINERS) { if (net.inv.looted.includes(c.id)) continue; const d = Math.hypot(net.me.x - c.x, net.me.z - c.z); if (d < bd) { bd = d; best = { id: c.id, name: c.name }; } }
  for (const [id, x, z] of net.drops) { const d = Math.hypot(net.me.x - x, net.me.z - z); if (d < bd) { bd = d; best = { id: `drop:${id}`, name: 'сумка' }; } }
  return best;
}
const myValue = (key: string) => { const p = useHero.getState().profile; return (STAT_KEYS as readonly string[]).includes(key) ? p.stats[key as StatKey] : skillValue(p, key); };

interface Line { id: number; who: string; text: string; at: number }
let lineId = 0;

export function MissionHud() {
  const [, force] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [deny, setDeny] = useState<{ text: string; at: number } | null>(null);
  useEffect(() => {
    const off = net.onFx(f => {
      if (f.k === 'say') setLines(l => [...l.slice(-2), { id: ++lineId, who: f.who, text: f.text, at: performance.now() }]);
      if (f.k === 'deny') setDeny({ text: f.text, at: performance.now() });
    });
    const offKey = onKey(c => {
      const d = net.dlg; if (!d.node || d.speaker !== net.id) return;
      const m = /^Digit([1-4])$/.exec(c); if (m) net.say(+m[1] - 1);
    });
    const t = setInterval(() => { force(n => n + 1); setLines(l => l.filter(x => performance.now() - x.at < 7000)); }, 150);
    return () => { off(); offKey(); clearInterval(t); };
  }, []);
  const q = net.quest, st = STAGES[Math.min(q.stage, STAGES.length - 1)], now = performance.now();
  const it = nearInteract();
  // диалог: говорящему нужна мышь — отпускаем захват
  const myDialog = !!net.dlg.node && net.dlg.speaker === net.id;
  useEffect(() => { if ((myDialog || q.done) && document.pointerLockElement) document.exitPointerLock(); }, [myDialog, q.done]);
  return (
    <>
      {!q.done && (
        <div className="objective">
          <b>{st.title.toUpperCase()}</b>
          <span>{q.stage === 2 && q.flags.unlocked ? 'Держите рычаг у двери (E), остальные — прикрывайте' : st.goal}</span>
          {st.hint && <em>{st.hint}</em>}
          {q.stage === 2 && <div className="doorbar"><b style={{ width: `${net.door * 100}%` }} />{DOOR_WAVES.map(w => <i key={w} style={{ left: `${w * 100}%` }} />)}<span>Гермодверь {Math.round(net.door * 100)}%</span></div>}
          {q.wipe > 0 && <em>Попыток с чекпоинта: {q.wipe}</em>}
        </div>
      )}
      {it && !net.dlg.node && <Prompt it={it} />}
      {!it && !net.dlg.node && (() => { const l = nearLoot(); return l ? <div className="prompt"><kbd>E</kbd> обыскать: {l.name}</div> : null; })()}
      {deny && now - deny.at < 3000 && <div className="flash">{deny.text}</div>}
      <div className="subs">{lines.map(l => <div key={l.id}><b>{l.who}:</b> {l.text}</div>)}</div>
      {net.dlg.node && <Dialog />}
      {q.done && <Done />}
    </>
  );
}

function Prompt({ it }: { it: Interactable }) {
  const v = net.vitals;
  let check = '', bad = false, label = it.lever ? 'удерживайте — открывать дверь' : it.hold ? `удерживайте — ${it.name.toLowerCase()}` : `поговорить: ${it.name}`;
  if (it.skill) {
    const [sk, req] = it.skill, my = myValue(sk);
    check = `${sk} ${req} · у вас ${my}`;
    if (my < req) { bad = !it.fallback; if (it.fallback) { label = `удерживайте — ${it.fallback.label.toLowerCase()}`; check += ' — не хватает'; } else check += ' — не хватает, позовите напарника'; }
  }
  if (it.needs && !net.quest.flags[it.needs]) { bad = true; check = it.needs === 'code' ? 'нужен код из офиса смотрителя' : 'сначала введите код на терминале двери'; }
  return (
    <div className={`prompt${bad ? ' bad' : ''}`}>
      <kbd>E</kbd> {label}{check && <div className="muted small">{check}</div>}
      {v.use > 0 && <div className="bar"><b style={{ width: `${v.use * 100}%` }} /></div>}
    </div>
  );
}

function Dialog() {
  const d = net.dlg, node = HVAT_DIALOG[d.node!], mine = d.speaker === net.id;
  const speaker = net.roster.get(d.speaker)?.name ?? '';
  return (
    <div className="panel dialog">
      <div className="who"><strong>{node.who}</strong><span>говорит с отрядом · отвечает {mine ? 'вы' : speaker}</span></div>
      {d.result && <div className={`res ${d.result.ok ? 'ok' : 'bad'}`}>{d.result.who}: {d.result.ok ? 'успех' : 'провал'}</div>}
      <div className="line">{node.text}</div>
      {node.options && <div className="opts">{node.options.map((o, i) => {
        const c = d.checks.find(c => c.i === i);
        return (
          <button key={i} disabled={!mine} onClick={() => net.say(i)}>
            <kbd>{i + 1}</kbd>
            {o.check && <span className={`chk ${c?.ok ? 'ok' : 'bad'}`}>[{o.check.skill} {o.check.req} · {c?.who} {c?.value}]</span>} {o.text}
          </button>);
      })}</div>}
      {!mine && node.options && <div className="muted small">Реплику выбирает {speaker}. Проверки — по лучшему из вас рядом с Хватом.</div>}
    </div>
  );
}

function Done() {
  const d = net.quest.done!, m = Math.floor(d.seconds / 60), s = d.seconds % 60;
  return (
    <div className="done">
      <div className="panel donebox">
        <header>ГЛАВА 1 ПРОЙДЕНА<span className="tag warn">+{d.xp} ОП</span></header>
        <div className="body">
          <div className="donetitle">Побег из Убежища 77</div>
          <div className="muted">Гермодверь закрылась за спиной. Впереди — пещера и пустошь. Время: {m}:{String(s).padStart(2, '0')}{net.quest.wipe ? ` · попыток с чекпоинта: ${net.quest.wipe}` : ''}</div>
          <table className="stats"><thead><tr><th>Житель</th><th>Убито</th><th>Поднял</th><th>Падал</th></tr></thead>
            <tbody>{d.stats.map(p => <tr key={p.id}><td style={{ color: net.roster.get(p.id)?.color }}>{p.name}</td><td>{p.kills}</td><td>{p.revives}</td><td>{p.downs}</td></tr>)}</tbody></table>
          <div className="muted small">Дальше — M02 «Первый свет»: пустошь, машины и Ржавый Брод (этап M4).</div>
          <button className="btn primary" onClick={() => net.restart()}>ПРОЙТИ ЕЩЁ РАЗ</button>
        </div>
      </div>
    </div>
  );
}
