// Всплывашки: новое задание и его шаги, выполнено, новый уровень — крупно сверху; опыт за врагов и дела — слева, с полосой до уровня.
import { useEffect, useRef, useState } from 'react';
import { CH1_LAST, JOBS, jobPlaces, xpTotal, sideQuests, levelAt, vaultHere, type SideQuest } from '@db/shared';
import { flagOn, net } from './net';
import { kb } from './input';
import { sfx } from './sfx';
import { modalOpen } from './Pause';
import { useUI } from './store';
import { objectiveNow } from './MissionHud';

export const questsNow = (): SideQuest[] => net.quest.done ? [] : sideQuests({ flags: net.quest.flags, legends: net.legends.flags, l05: net.mednogorsk?.l05, l08: net.mednogorsk?.l08, l09: net.mednogorsk?.l09, union: net.union, money: net.legends.flags.r02_outcome ? String(net.legends.flags.r02_outcome) : undefined, vaults: net.vaults });
/** Выбранное в браслете задание: 'main' — сюжет, id побочного или job:<id> заказа. Только оно справа сверху и на компасе */
const track = { id: localStorage.getItem('db.track') || 'main' };
export const pickQuest = (id: string) => { track.id = id; localStorage.setItem('db.track', id); };
/** Выбранное побочное задание или заказ; null — выбран сюжет (или выбранное уже выполнено) */
export const tracked = (): SideQuest | null => {
  const q = net.quest; if (track.id === 'main' || q.stage <= CH1_LAST) return null;
  if (track.id.startsWith('job:')) { const j = q.jobs?.find(j => `job:${j.id}` === track.id && j.state === 'active'), d = j && JOBS.find(d => d.id === j.id); return d ? { id: track.id, title: d.title, step: 'go', goal: d.text, hint: '', at: jobPlaces([j!]) } : null; }
  return questsNow().find(x => x.id === track.id && !x.done) ?? null;
};

/** Цель места, пока отряд внутри Убежища 156, 163, 174 или 189; снаружи и когда дела кончились — null */
export const hereQuest = (): SideQuest | null => {
  if (net.quest.done || net.quest.stage <= CH1_LAST || levelAt(net.me.x) < 6) return null;
  const v = net.vaults; return vaultHere(net.me, { flag: k => v?.flags?.[k] ?? (flagOn(k) || undefined), worldTime: net.worldTimeNow(), dream: v?.v163 });
};
/** Что показывать справа сверху и на компасе: цель места важнее выбранного в браслете */
export const shownQuest = () => hereQuest() ?? tracked();
(window as any).__quests = questsNow;   // журнал — для ботов автотестов

interface Toast { id: number; kind: 'new' | 'step' | 'done' | 'level'; head: string; title: string; text: string }
interface Xp { id: number; n: number; why: string; at: number }
let seq = 0;
const SHOW = { new: 8000, step: 6000, done: 5500, level: 7000 };
export function Toasts() {
  const [q, setQ] = useState<Toast[]>([]), [xp, setXp] = useState<Xp[]>([]), [, tick] = useState(0);
  const was = useRef<{ goal: string; title: string; side: Map<string, SideQuest>; jobs: Map<string, string> } | null>(null);
  const klod = useRef<boolean | null>(null);
  const push = (t: Omit<Toast, 'id'>) => setQ(l => {   // о деле в очереди только последнее: пока шёл разговор, шаг мог смениться, а то и всё дело кончиться
    const old = l.find(x => x.title === t.title), first = old?.kind === 'new' && t.kind === 'step' ? { kind: old.kind, head: old.head } : {};
    return [...l.filter(x => x !== old), { ...t, ...first, id: ++seq }].slice(-5);
  });
  useEffect(() => {
    const off = net.onFx(f => {
      if (f.k === 'xp') setXp(l => { const n = performance.now(), same = l.find(x => x.why === f.why && n - x.at < 2500); return same ? l.map(x => x === same ? { ...x, n: x.n + f.amount, at: n } : x) : [...l.slice(-3), { id: ++seq, n: f.amount, why: f.why, at: n }]; });
      if (f.k === 'level' && f.id === net.id) { sfx('level'); push({ kind: 'level', head: 'Новый уровень', title: `Уровень ${f.level}`, text: `${f.level % 2 === 0 ? 'Очки навыков и новый перк' : 'Новые очки навыков'} — в браслете, раздел СТАТ [${kb('Tab')}]` }); }
    });
    const t = setInterval(() => {
      tick(n => n + 1); const now = performance.now(); setXp(l => l.some(x => now - x.at > 5000) ? l.filter(x => now - x.at <= 5000) : l);
      if (!net.id || !net.roster.size) return;
      const met = !!net.quest.flags.klodMet; if (met && klod.current === false) push({ kind: 'new', head: 'Клод идёт с вами и отдал записку', title: 'Как говорить с Клодом', text: `Браслет [${kb('Tab')}] → ДАННЫЕ → ЗАПИСИ` }); klod.current = met;
      const o = objectiveNow(), id = o.id + '|' + o.title, side = new Map(questsNow().map(x => [x.id, x])), jobs = new Map((net.quest.jobs ?? []).map(j => [j.id, j.state as string])), w = was.current;
      was.current = { goal: net.quest.done ? '' : id, title: o.title, side, jobs }; if (net.quest.done) return;
      if (!w) { push({ kind: 'new', head: 'Текущее задание', title: o.title, text: o.goal }); return; }   // вошёл в игру: напомнить, чем заняты
      if (w.goal !== id) { const fresh = w.title !== o.title; sfx('quest'); push({ kind: fresh ? 'new' : 'step', head: fresh ? 'Новое задание' : 'Задание обновлено', title: o.title, text: o.goal }); }
      for (const [k, s] of side) {
        const b = w.side.get(k); if (b?.step === s.step) continue;
        if (!b && s.done) continue;
        sfx(s.done ? 'granted' : 'quest'); push({ kind: s.done ? 'done' : b ? 'step' : 'new', head: s.done ? 'Задание выполнено' : b ? 'Задание обновлено' : 'Новое побочное задание', title: s.title, text: b || s.done ? s.goal : `${s.goal}${/[.!?…»]$/.test(s.goal) ? '' : '.'} Выбрать его: браслет [${kb('Tab')}], ЗАДАНИЯ` });
      }
      for (const [k, st] of jobs) { const b = w.jobs.get(k); if (b === st || st === 'open' || b === undefined && st === 'done') continue; const d = JOBS.find(j => j.id === k); if (d) { sfx(st === 'done' ? 'granted' : 'quest'); push({ kind: st === 'done' ? 'done' : 'new', head: st === 'done' ? 'Заказ выполнен' : 'Новый заказ', title: d.title, text: st === 'done' ? `+${d.xp} ОП` : d.text }); } }
    }, 300);
    return () => { off(); clearInterval(t); };
  }, []);
  // открыт разговор, окно или браслет — всплывашка ждёт своей очереди, а не закрывает их
  const pip = useUI(u => u.pip), busy = !!net.dlg.node || !!net.panel || !!pip || modalOpen();
  const cur = q[0]; useEffect(() => { if (!cur || busy) return; const t = setTimeout(() => setQ(l => l.filter(x => x.id !== cur.id)), q.length > 1 ? SHOW[cur.kind] * 0.6 : SHOW[cur.kind]); return () => clearTimeout(t); }, [cur?.id, busy]);
  const me = net.self, lvl = me?.level ?? 1, have = (me?.xp ?? 0) - xpTotal(lvl), need = xpTotal(lvl + 1) - xpTotal(lvl);
  return <>
    {cur && !busy && <div className={`qtoast t-${cur.kind}`   /* с приставкой: просто done ловил чужой полноэкранный .done */} key={cur.id}><em>{cur.head}</em><b>{cur.title}</b><span>{cur.text}</span></div>}
    {xp.length > 0 && <div className="xptoast">{xp.map(x => <div key={x.id}><b>+{x.n} ОП</b> {x.why}</div>)}<i><u style={{ width: `${Math.max(0, Math.min(100, have / need * 100))}%` }} /></i><small>уровень {lvl} · до следующего {Math.max(0, need - have)} ОП</small></div>}
  </>;
}
