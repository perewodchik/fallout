// Подсказки «впервые»: одна строка с клавишей в миг, когда действие впервые нужно. Каждая — один раз на персонажа (db.hints.<heroId>),
// гаснет, как только сделал. Между ними не меньше 8 с; в бою — только боевые, по одной за бой. Выключаются в настройках.
import { useEffect, useState } from 'react';
import { ES, PS, REVIVE_DIST, WEAPONS, levelAt } from '@db/shared';
import { net } from './net';
import { kb, mouse, onKey } from './input';
import { prefs } from './settings';
import { useHero } from './hero';
import { useUI } from './store';
import { combatUI } from './combat';
import { nearInteract } from './MissionHud';
import { nearCar } from './cars';

interface Hint { id: string; /** боевая: можно в бою */ fight?: boolean; when: () => boolean; text: () => React.ReactNode; done: () => boolean }
const K = ({ c }: { c: string }) => <kbd>{kb(c)}</kbd>;
const pressed = new Set<string>(); let markedAt = 0;
onKey(c => pressed.add(c)); net.onMarks(m => { if (m.some(o => o.by === net.id)) markedAt = performance.now(); });
const foes = (r: number) => [...net.enemies.values()].filter(e => e.view.state !== ES.Dead && !e.view.aim && Math.hypot(e.view.x - net.me.x, e.view.z - net.me.z) < r && levelAt(e.view.x) === levelAt(net.me.x));
const seat = () => net.seatOf(net.id);
const HINTS: Hint[] = [
  { id: 'revive', fight: true, when: () => [...net.remotes.values()].some(r => r.view.state === PS.Down && Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) < REVIVE_DIST + 6), done: () => net.vitals.use > 0.3 || [...net.remotes.values()].some(r => r.view.state === PS.Down && r.view.rv > 0.2), text: () => <>Напарник ранен: подойдите и держите <K c="KeyE" /> — поднять. Дважды <K c="KeyE" /> — взять на плечо</> },
  { id: 'heal', fight: true, when: () => net.vitals.hp < 0.45 && (net.inv.items.stimpak ?? 0) > 0, done: () => net.vitals.hp > 0.6, text: () => <>Мало здоровья: <kbd>3</kbd> — вколоть стимулятор</> },
  { id: 'reload', fight: true, when: () => net.vitals.armed && !!WEAPONS[net.vitals.weapon] && net.vitals.ammo <= WEAPONS[net.vitals.weapon].mag * 0.25, done: () => net.vitals.reloading, text: () => <>Магазин пустеет: <K c="KeyR" /> — перезарядить</> },
  { id: 'aim', fight: true, when: () => net.vitals.armed && foes(45).length > 0 && !net.aim, done: () => net.aim || mouse.aim, text: () => <><kbd>ПКМ</kbd> — прицелиться: точнее и ближе</> },
  { id: 'bench', when: () => { const i = nearInteract(); return !!i?.bench; }, done: () => !!net.panel, text: () => <>Верстак: <K c="KeyE" /> — моды для стволов и сборка вещей</> },
  { id: 'car', when: () => !!nearCar() && !seat(), done: () => !!seat(), text: () => <>Машина: <K c="KeyE" /> — сесть. <K c="KeyF" /> уже внутри — сменить место</> },
  { id: 'mark', when: () => [...net.remotes.values()].some(r => Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) < 60) && levelAt(net.me.x) === 4, done: () => performance.now() - markedAt < 3000, text: () => <><K c="KeyT" /> — показать напарнику, куда смотрите. Дважды — «опасно»</> },
  { id: 'map', when: () => levelAt(net.me.x) === 4 && net.hasPip && !!net.quest, done: () => pressed.has('Tab') || pressed.has('KeyM'), text: () => <><K c="Tab" /> — браслет: карта, задания, вещи</> },
];
const key = () => `db.hints.${useHero.getState().heroId}`;
let seen: Set<string> | null = null, seenKey = '';
const load = () => { if (seenKey !== key()) { seenKey = key(); try { seen = new Set(JSON.parse(localStorage.getItem(seenKey) || '[]')); } catch { seen = new Set(); } } return seen!; };
const forget = (id: string) => { load().add(id); localStorage.setItem(key(), JSON.stringify([...load()])); };
const SHOW = 9000, GAP = 8000, READ = 3500;
export function Hints() {
  const [cur, setCur] = useState<Hint | null>(null);
  useEffect(() => {
    let now: Hint | null = null, since = 0, last = performance.now(), fought = -1e9, inFight = false; const put = (h: Hint | null) => { now = h; since = performance.now(); setCur(h); };
    const t = setInterval(() => {
      const at = performance.now(), s = load();
      if (!prefs.hints || !net.room || combatUI.loading) { if (now) put(null); last = at; return; }
      if (now && (net.dlg.node || net.panel || useUI.getState().pip && now.id !== 'map')) { if (at - since > READ) forget(now.id); put(null); last = at; return; }   // окно открыто — не мешаем; прочесть не успел — придёт ещё раз
      if (now) {   // сделал — гаснет сразу и больше не придёт; не сделал — уйдёт сама, показана один раз
        if (now.done()) { forget(now.id); put(null); last = at; } else if (at - since > SHOW) { forget(now.id); put(null); last = at; } return;
      }
      for (const h of HINTS) if (!s.has(h.id) && h.id !== 'aim' && h.id !== 'map' && h.id !== 'reload' && h.when() && h.done()) forget(h.id);
      if (net.aim) forgetOnce(s, 'aim'); if (net.vitals.reloading) forgetOnce(s, 'reload'); if (useUI.getState().pip) forgetOnce(s, 'map');   // умеет и так
      if (net.vitals.state !== PS.Ok || net.panel || net.dlg.node || useUI.getState().pip || net.myFire() || document.pointerLockElement === null && !(window as any).__forceInput || at - last < GAP) return;
      const fight = foes(40).some(e => e.view.state !== ES.Idle); if (!fight) inFight = false; if (fight && inFight && at - fought < 60000) return;
      const h = HINTS.find(h => !s.has(h.id) && (!fight || h.fight) && h.when() && !h.done()); if (!h) return;
      if (fight) { inFight = true; fought = at; } put(h);
    }, 250);
    return () => clearInterval(t);
  }, []);
  return cur && <div className="firsthint" key={cur.id}>{cur.text()}</div>;
}
const forgetOnce = (s: Set<string>, id: string) => { if (!s.has(id)) forget(id); };
