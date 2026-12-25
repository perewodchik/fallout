// HUD миссии: цель стадии, подсказка взаимодействия (удержание E), субтитры, диалог с выбором реплик, экран итогов.
import { OwnWords, talkNow } from './Talk';
import { shownQuest } from './Toasts';
import { HAULS, PIECES, optionOpen, type CampFireSnap } from '@db/shared';
import { useEffect, useRef, useState } from 'react';
import { moveWalkers, VOLNA, levelAt, inVolnaPen, volnaCrowd, floorAt, chapter2Goal, m00Step, m00Goal, INTERACT, STAGES, DIALOGS, DOOR_WAVES, PS, ES, S, CH1_LAST, EVENTS, JOBS, STAT_KEYS, CONTAINERS, ROOM_LOCKERS, ROOM_PIPS, LOOT_RADIUS, HACK_TRIES, skillValue, hackDump, type Interactable, type StatKey }  from '@db/shared';
import { useMemo } from 'react';
import { Lockpick } from './Lockpick';
import { useUI } from './store';
import { CarHud, nearCar } from './cars';
import { speak, hush } from './voice';
import { myProfile } from './prog';
import { net, flagOn } from './net';
import { nearSuit, SuitHud, SuitPrompt } from './Arsenal';
import { useHero } from './hero';
import { BuildHud } from './baseView';
import { build, nearPiece } from './build';
import { onKey, kb, keyText } from './input';
import { sfx } from './sfx';
import { chosen, source, type Cand } from './target';
import { HubPanel } from './Hub';
import { Radio } from './Radio';
import { haul, haulPose, hauling } from './haulView';

/** Скрыть точку, которая уже не нужна (терминал взломан, лестница ещё закрыта…). «Пылесос» ездит — точку ведём по роботу из снимка */
const BOTS: Record<string, string> = { bot_postman: 'postman', bot_mower: 'mower', bot_traffic: 'traffic_bot' };
export function interactHidden(it: Interactable): boolean {
  const f = net.quest.flags;
  // пролог M00: видны только его точки, и только на своём шаге
  if (it.id.startsWith('m00_') ? !f[it.needs!] || f[it.gone!] || (it.id === 'm00_lever' && f.m00_wedge) : f.m00) return true;
  if (it.id === 'door_term' && f.unlocked) return true;
  if (it.id === 'turret_term' && f.turrets) return true;
  if (it.id === 'reactor_term' && f.reactor) return true;
  if (it.gone && !it.place && flagOn(it.gone)) return true;
  if (it.id.startsWith('valve_') && f.cargo) return true;
  // глава 2: тайник уже взят, течь — только по поручению мэра, событие — по снимку квеста
  if (it.id === 'tape2' && f.tape2) return true;
  if (it.id.startsWith('leak_') && (!f.mayorJob || f.mayorDone)) return true;
  if (net.base.piles.includes(it.id)) return true;
  // места пустоши (M6): житель ещё не пришёл (needs), пленник уже свободен (gone), карманы уже пусты
  if (it.place) { if (it.needs && !flagOn(it.needs)) return true; if (it.gone && flagOn(it.gone)) return true; if (it.id.startsWith('pocket_') && net.inv.looted.includes(it.id)) return true; }
  if (it.id === 'event') {
    const ev = net.quest.ev; if (!ev || ev.done || !EVENTS[ev.kind].use) return true;
    it.x = ev.x; it.z = ev.z; it.name = ev.name;
  }
  // груз ограбления: точка едет за ним; кто уже несёт, тому браться не за что, и двоих ему хватает
  const load = HAULS.find(q => q.point === it.id); if (load) { const p = haulPose(load.key), h = haul(load.key); if (!p || !h || h.by.length > 1 || hauling()) return true; [it.x, it.z] = p.grip; it.name = `${load.name}: ${h.car ? 'вытащить из машины' : h.by.length ? 'взяться с другой стороны' : 'взяться'}`; }
  const bot = BOTS[it.id]; if (bot) { const e = [...net.enemies.values()].find(e => e.type === bot && e.view.state !== ES.Dead); if (!e) return true; it.x = e.view.x; it.z = e.view.z; }
  // плёнка и тетрадь уже в браслете — подбирать нечего
  if (it.id.startsWith('tape_') && net.legends.tapes.found.includes(it.id.slice(5)) || it.id.startsWith('journal_') && net.legends.tapes.journals.includes(it.id.slice(8))) return true;
  if (it.id.startsWith('card_') && net.mednogorsk?.l08?.taken?.includes(it.id.slice(5))) return true;
  if (it.id === 'school_safe' && ['pc_doubt', 'pc_war_truth', 'pc_ask_why'].every(c => net.mednogorsk?.l08?.taken?.includes(c))) return true;
  if (it.id.startsWith('union_track_')) { const r = net.union?.r03; return !r?.active || !r.visibleClues.some((c: { id: string; inspected: boolean }) => c.id === it.id.slice(12) && !c.inspected); }
  if (it.id.startsWith('union_stake_')) { const r = net.union?.r04; return !r?.active || r.stakesDone.includes(it.id.slice(12)); }
  if (it.id.startsWith('volna_spk_')) { if (volnaCrowd(net.legends.flags).music === it.id.slice(10) || f.volna_open && !(it.id === 'volna_spk_pen' && f.efir_listen)) return true; }
  if (it.id === 'efir_knob' && net.mednogorsk?.l10?.solo || (it.id === 'efir_knob' || it.id === 'efir_ant') && net.mednogorsk?.l10?.pause !== 'tune') return true;
  if (it.id === 'l10_console' && (net.mednogorsk?.l10?.live ? !f.efir_final : false)) return true;
  if (it.id === 'l10_console') it.name = f.efir_final ? 'Сказать последнее слово' : net.mednogorsk?.l10?.ending ? 'Пульт «Волны»: что услышала долина' : 'Пульт «Волны»: свести передачу';
  // «Всё на зеро»: пока нужен машинный зал, правый лифт Шпиля везёт прямо туда; рычаг уже держат — держать нечего
  if (it.id === 'zh_up_sun' && (!f.m11_key || f.m11_regulator)) return true;
  if (it.id === 'm11_lever' && (f.m11_wedge || net.legends.flags.m11_open)) return true;
  // R02, ограбление казначейства: у лифта и дрезины подпись по шагу (Towns.ts, union_lift / union_drezina)
  { const h = net.union?.heistStep;
    if (it.id === 'union_lift') it.name = h === 'scouted' || h === 'distracted' ? 'Зерновой лифт: заклинить транспортёр (Ремонт 40)' : 'Зерновой лифт: отправить мешок наверх (работа за облигации)';
    if (it.id === 'union_drezina') it.name = h === 'vault_open' ? 'Бронедрезина: загрузить добычу и уходить' : 'Бронедрезина Союза: осмотреть'; }
  if (it.id === 'volna_gate') it.name = net.legends.flags.volna_gate ? 'Открыть ворота танцплощадки' : 'Закрыть ворота танцплощадки';
  if (it.id === 'l09_stash' && net.mednogorsk?.l09?.stashLooted) return true;
  if (it.id === 'l09_cages' && (net.mednogorsk?.l09?.prisonersFreed ?? 0) >= 3) return true;
  if (it.id === 'l09_zhgut' && (net.mednogorsk?.l09?.zhgutEscorted || !net.mednogorsk?.l09?.gateOpened)) return true;
  if (it.id === 'vacuum') {
    const v = [...net.enemies.values()].find(e => e.type === 'vacuum' && e.view.state !== ES.Dead);
    if (!v || v.view.aim || f.vacuumOff) return true;
    it.x = v.view.x; it.z = v.view.z;
  }
  return false;
}
/** Ближайший предмет, с которым можно взаимодействовать сейчас (та же проверка, что на сервере, кроме навыка) */
export const nearInteract = () => chosen<Interactable>('point');
let walkAt = 0;
source('point', () => {
  if (performance.now() - walkAt > 300) { walkAt = performance.now(); moveWalkers(net.worldTimeNow(), id => !!net.dlg.node && net.dlg.npc === id); }   // люди ходят по распорядку, и их «поговорить» — с ними
  const q = net.quest, out: Cand[] = []; if (net.vitals.state !== PS.Ok || q.done || net.sits[net.id]) return out;   // сидя E — только встать
  for (const it of INTERACT) {
    if (!it.stages.includes(q.stage)) continue;
    if (it.id === 'hvat' && q.hvat !== 'idle') continue;
    if (interactHidden(it)) continue;
    if (it.y !== undefined && Math.abs(net.me.y - floorAt(net.me.x, net.me.z) - it.y) > 2) continue;
    const d = Math.hypot(net.me.x - it.x, net.me.z - it.z);
    if (d <= it.r) out.push({ x: it.x, z: it.z, d, v: it });
  }
  return out;
});
/** Ближайший необысканный контейнер или сумка с лутом */
interface LootView { id: string; name: string; own?: boolean; /** чужой шкафчик: где стоит ваш */ alien?: string; x: number; z: number }
export const nearLoot = () => chosen<LootView>('loot');
source('loot', () => {
  const out: Cand[] = [], bd = LOOT_RADIUS; if (net.vitals.state !== PS.Ok) return out;
  const add = (d: number, v: LootView, pen = 0) => out.push({ x: v.x, z: v.z, d, v, pen });
  // свой шкафчик в комнате жилого уровня (чужие — тоже видно, сервер ответит «не ваша комната»)
  for (const l of ROOM_LOCKERS) { if (net.inv.looted.includes(l.id)) continue; const d = Math.hypot(net.me.x - l.x, net.me.z - l.z); if (d < bd) add(d, { x: l.x, z: l.z, id: l.id, name: l.name + (ROOM_LOCKERS[mySlot()]?.id === l.id ? ' (ваш)' : ''), alien: ROOM_LOCKERS[mySlot()]?.id === l.id ? undefined : ROOM_LOCKERS[mySlot()]?.name.split(' ').pop() }); }
  for (const b of ROOM_PIPS) { const own = mySlot() === b.slot; if (own ? net.hasPip : [...net.roster.values()].find(r => r.slot === b.slot)?.pip) continue; const d = Math.hypot(net.me.x - b.x, net.me.z - b.z); if (d < bd) add(d, { x: b.x, z: b.z, id: b.id, name: own ? 'надеть браслет «Пульс-3»' : 'браслет напарника', own }); }
  for (const c of CONTAINERS) {
    if (net.inv.looted.includes(c.id) || (c.needs && !flagOn(c.needs))) continue;
    const d = Math.hypot(net.me.x - c.x, net.me.z - c.z); if (d >= bd || Math.abs(net.me.y - floorAt(net.me.x, net.me.z) - (c.y ?? 0)) > 2) continue;
    // чужое и запертое — видно в подсказке: кража на глазах — розыск, замок — навык или ключ
    const lock = c.lock && !(c.key && (net.inv.items[c.key] ?? 0) > 0) ? ` (заперто: ${c.lock[0]} ${c.lock[1]}${c.key ? ' или ключ' : ''})` : c.key && (net.inv.items[c.key] ?? 0) > 0 ? ' (есть ключ)' : '';
    add(d, { x: c.x, z: c.z, id: c.id, name: c.name + lock + (c.owner ? ' · чужое' : '') });
  }
  for (const [id, x, z] of net.drops) { const d = Math.hypot(net.me.x - x, net.me.z - z); if (d < bd) add(d, { x, z, id: `drop:${id}`, name: 'сумка' }, 1.2); }   // после боя сумки лежат и у решётки, и у рычага: дело важнее
  return out;
});
/** Костёр, к которому можно подсесть */
export const nearFire = () => chosen<CampFireSnap>('fire');
source('fire', () => { const f = net.vitals.state === PS.Ok && !net.vitals.carrying && net.nearFire(); return f ? [{ x: f.x, z: f.z, d: Math.hypot(f.x - net.me.x, f.z - net.me.z), v: f }] : []; });
/** Мой слот (его назначает сервер) — по нему своя комната: 0 — А1, 1 — Б2, 2 — А2, 3 — Б1 */
/** Дела в своей комнате (стадия «Свои комнаты»): браслет — отдельным пунктом, чтобы не пропустить */
export function roomTasks() {
  const s = mySlot(), b = ROOM_PIPS[s], l = ROOM_LOCKERS[s], n = l.name.replace('Шкафчик в комнате ', '');
  return [{ id: b.id, x: b.x, z: b.z, done: net.hasPip, text: `Наденьте браслет «Пульс-3» — на столе в комнате ${n}` }, { id: l.id, x: l.x, z: l.z, done: net.inv.looted.includes(l.id), text: `Заберите снаряжение из шкафчика ${n}` }];
}
export const mySlot = () => (net.self?.slot ?? 0) % 4;
/** Номера реплик, которые видны отряду (реплика Лизы — только если она с вами): клавиши 1–9 идут по ним */
export function visibleOptions(): number[] {
  const d = net.dlg; if (!d.node) return [];
  const node = DIALOGS[d.npc ?? 'hvat'][d.node];
  return (node.options ?? []).flatMap((o, i) => (optionOpen(o, flagOn) ? [i] : []));
}
const myValue = (key: string) => { const p = myProfile(); return (STAT_KEYS as readonly string[]).includes(key) ? p.stats[key as StatKey] : skillValue(p, key); };

interface Line { id: number; who: string; text: string; at: number }
let lineId = 0;

/** Текущая цель (как в блоке «Цель» на экране) — нужна и паузе */
/** Гули у «Волны», которых ещё не увели на танцплощадку */
const volnaLoose = (): [number, number][] => net.quest.flags.volna_power && !net.quest.flags.volna_open ? [...net.enemies.values()].filter(e => e.type === 'ghoul' && e.view.state !== ES.Dead && Math.hypot(e.view.x - VOLNA.mast[0], e.view.z - VOLNA.mast[1]) < 60 && !(volnaCrowd(net.legends.flags).shut && inVolnaPen(e.view.x, e.view.z))).map(e => [e.view.x, e.view.z]) : [];
/** Цель второй главы: одно место для экрана, браслета, паузы, компаса и карты */
export const goal2 = () => chapter2Goal(net.quest.stage, { flags: net.quest.flags, tapes: net.legends.tapes.found, aired: !!net.legends.flags.l10_ending, world: net.legends.flags, crowd: volnaLoose(), efir: net.mednogorsk?.l10, x: net.me.x, z: net.me.z });
export const objectiveNow = () => (net.quest.stage === S.alarm && m00Goal(net.quest.flags)) || goal2() || STAGES[Math.min(net.quest.stage, STAGES.length - 1)];
(window as any).__hud = { near: () => nearInteract()?.id ?? '', goal: objectiveNow, options: () => visibleOptions() };   // для ботов автотестов: что под рукой, какая цель, какие ответы видны
/** Первая буква — строчная, имена внутри не трогаем */
const low = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
export function MissionHud() {
  const [, force] = useState(0);
  const [lines, setLines] = useState<Line[]>([]);
  const [deny, setDeny] = useState<{ text: string; at: number } | null>(null);
  useEffect(() => {
    const off = net.onFx(f => {
      if (f.k === 'say' && f.near && Math.hypot(net.me.x - f.near[0], net.me.z - f.near[1]) > f.near[2]) return;   // далеко — не слышно
      // собеседник из открытого окна разговора озвучивается ниже, ровно тем текстом, что стоит в окне
      const inBox = f.k === 'say' && !!net.dlg.node && DIALOGS[net.dlg.npc ?? 'hvat']?.[net.dlg.node]?.who === f.who;
      if (f.k === 'say' && !inBox && ![...net.roster.values()].some(p => p.name === f.who)) void speak(f.who, f.text);
      if (f.k === 'say') setLines(l => [...l.slice(-2), { id: ++lineId, who: f.who, text: keyText(f.text), at: performance.now() }]);
      if (f.k === 'deny') setDeny({ text: f.text, at: performance.now() });
      if (f.k === 'tally') net.onNote(f.text);
    });
    const offKey = onKey(c => {
      const d = net.dlg; if (!d.node || d.speaker !== net.id) return;
      if (talkNow(d.npc)?.st === 'think') return;
      const bye = !!DIALOGS[d.npc ?? 'hvat'][d.node].end;
      if (bye && (c === 'Digit1' || c === 'KeyE' || c === 'Enter')) { sfx('key'); net.say(0); return; }
      const m = /^Digit([1-9])$/.exec(c); if (m) { const vis = visibleOptions(); const i = vis[+m[1] - 1]; if (i !== undefined) { sfx('key'); net.say(i); } }
    });
    const t = setInterval(() => { force(n => n + 1); setLines(l => l.filter(x => performance.now() - x.at < Math.max(7000, x.text.length * 75))); }, 150);
    return () => { off(); offKey(); clearInterval(t); };
  }, []);
  // реплика собеседника — вслух; разговор закрыт — замолчал
  const line = net.dlg.node ? DIALOGS[net.dlg.npc ?? 'hvat']?.[net.dlg.node] : null, said = useRef<unknown>(null);
  const ownNow = line ? talkNow(net.dlg.npc) : null;
  // вслух — ровно то, что написано в окне: ответ на ваши слова, особый текст узла или сама реплика.
  // Пока NPC думает над свободным вопросом (st === 'think'), НЕ откатываемся на исходную фразу узла!
  const shown = !line ? null : ownNow ? (ownNow.st === 'think' ? null : (ownNow.a ?? null)) : (net.dlg.text ?? line.text);
  useEffect(() => {
    if (line && shown) {
      if (said.current !== shown) { said.current = shown; void speak(line.who, shown); }
    } else if (!line && said.current) {
      said.current = null; hush();
    } else if (ownNow?.st === 'think') {
      hush();
    }
  }, [line, shown, ownNow?.st]);
  const at = net.quest.stage + (net.quest.flags.m00 ? Object.keys(net.quest.flags).filter(k => k.startsWith('m00')).length / 100 : 0);
  const seen = useRef({ key: '', at: 0 }), goalKey = `${at} ${goal2()?.id ?? ''}`; if (seen.current.key !== goalKey) seen.current = { key: goalKey, at: performance.now() };
  const step = net.quest.stage === S.alarm ? m00Step(net.quest.flags) : null;
  const q = net.quest, st = objectiveNow(), side = shownQuest(), now = performance.now();
  const it = nearInteract();
  // диалог: говорящему нужна мышь — отпускаем захват
  const myDialog = (!!net.dlg.node && net.dlg.speaker === net.id) || (net.hack.open && net.hack.hacker === net.id) || (net.pick.open && net.pick.picker === net.id);
  useEffect(() => { if ((myDialog || q.done) && document.pointerLockElement) document.exitPointerLock(); }, [myDialog, q.done]);
  // открыто окно (диалог, взлом, итоги, браслет) — 3D-подписи над головами прячем, чтобы не лезли поверх
  const modal = !!net.panel || !!net.dlg.node || net.hack.open || net.pick.open || !!q.done || useUI.getState().pip;
  useEffect(() => { document.body.classList.toggle('modal', modal); }, [modal]);
  return (
    <>
      {step === 'night' && <div className="m00night"><b>Ночь</b><span>уровень 3 · 02:40</span></div>}
      {!q.done && (
        <div className="objective">
          {side ? <><b className="new" key={side.id}>{side.title.toUpperCase()}</b><span>{keyText(side.goal)}</span>{side.id.startsWith('here') && side.hint && <em>{keyText(side.hint)}</em>}</> : <>
          <b className="new" key={st.id}>{st.title.toUpperCase()}</b>
          <span>{q.stage === S.door && q.flags.unlocked ? keyText('Держите рычаг у двери (E), остальные — прикрывайте') : keyText(st.goal)}</span>
          {q.stage === S.rooms && roomTasks().map(t => <em key={t.id} className={`task${t.done ? ' ok' : ''}`}>{t.done ? '✓' : '·'} {t.text}</em>)}
          {st.hint && now - seen.current.at < 25000 && <em>{keyText(st.hint)}</em>}
          {q.stage === S.door && <div className="doorbar"><b style={{ width: `${net.door * 100}%` }} />{DOOR_WAVES.map(w => <i key={w} style={{ left: `${w * 100}%` }} />)}<span>Гермодверь {Math.round(net.door * 100)}%</span></div>}
          </>}
          {net.reactor != null && <div className={`reactor${net.reactor < 60 ? ' crit' : ''}`}>РЕАКТОР · ДО ВЫБРОСА {Math.floor(net.reactor / 60)}:{String(Math.floor(net.reactor % 60)).padStart(2, '0')}</div>}
        </div>
      )}
      <CarHud /><BuildHud /><SuitHud />
      {!it && !net.dlg.node && <SuitPrompt />}
      {it && !net.seatOf(net.id!) && !net.dlg.node && !net.rides.has(net.id!) && !net.panel && <Prompt it={it} />}
      {!it && !net.dlg.node && !net.seatOf(net.id!) && !nearCar() && nearPiece() && !build.on && !net.panel && <div className="prompt"><kbd>{kb('KeyE')}</kbd> {PIECES[nearPiece()!.t].use}</div>}
      {!it && !net.dlg.node && !net.seatOf(net.id!) && !nearCar() && !nearPiece() && !nearSuit() && (() => { const l = nearLoot(); return l ? l.own ? <div className="prompt"><kbd>{kb('KeyE')}</kbd> {l.name}</div> : l.alien ? <div className="prompt bad">{l.name}<div className="muted small">чужой, ваш — в комнате {l.alien}</div></div> : <LootPrompt name={l.name} /> : null; })()}
      {deny && now - deny.at < 3000 && <div className="flash">{deny.text}</div>}
      <div className="subs">{lines.filter(l => l.who !== 'Цель').map(l => <div key={l.id}><b>{l.who}:</b> {l.text}</div>)}</div>
      {net.dlg.node && <Dialog />}
      {net.pick.open && net.pick.picker === net.id && net.pick.sweet !== undefined && <Lockpick st={net.pick} />}
      {net.pick.open && net.pick.picker !== net.id && <div className="flash">{net.roster.get(net.pick.picker)?.name} вскрывает сейф — прикройте</div>}
      {net.hack.open && (net.hack.hacker === net.id || nearTerminal(net.hack.id)) && <Hack />}
      {q.ev && !q.done && !net.serp.size && !net.dlg.node && levelAt(net.me.x) === 4 && <div className="evlabel">{q.ev.name}<span>{EVENTS[q.ev.kind].hint ?? ''}</span></div>}
      {q.ev?.kind === 'storm' && <div className="storm" />}
      <Radio />
      <HubPanel />
      {q.done && <Done />}
    </>
  );
}

/** Две кнопки у любой добычи: заглянуть и выбрать — или забрать всё сразу */
function LootPrompt({ name }: { name: string }) {
  return <div className="prompt loot"><div className="lootwhat">{name}</div><span><kbd>{kb('KeyE')}</kbd> Обыскать</span><span><kbd>{kb('KeyZ')}</kbd> Взять всё</span></div>;
}
/** Хозяйский сундук или тайник — точка с E, но обыскивается как обычный ящик */
const boxOf = (it: Interactable | null) => !it ? '' : it.id.startsWith('home_box_') ? `home:${it.id.slice(9)}` : it.id.startsWith('home_stash_') ? `stash:${it.id.slice(11)}` : '';
export function lootTarget(): string { const it = nearInteract(); if (it) return boxOf(it); const l = nearLoot(); return l && !l.own ? l.id : ''; }

function Prompt({ it }: { it: Interactable }) {
  if (boxOf(it)) return <LootPrompt name={it.name} />;
  const v = net.vitals;
  let check = '', bad = false, label = it.id === 'builder' ? 'склад базы: материалы для стройки' : it.mirror ? 'зеркало: сменить облик' : it.shop ? `торговать: ${it.name}` : it.board ? 'доска заказов' : it.bench ? 'верстак: моды, химия, припасы' : it.id === 'hermit' ? `поговорить: ${it.name}`
    : it.id === 'event' ? (net.quest.ev?.kind === 'robot' ? `торговать: ${it.name}` : `удерживайте — ${low(it.name)}`) : it.id === 'm11_rack' ? 'осмотреть стойку «Солнца-1»' : it.id === 'm11_dir' ? 'поговорить с Директором' : it.id === 'h1_board' ? 'доска дел: выбрать, как берём караван' : it.npc ? `поговорить: ${it.name}` : it.id === 'vent' ? (net.quest.flags.ladder ? 'залезть по лестнице в вентиляцию' : net.roster.size > 1 ? 'удерживайте — подсадить напарника · или E, пока подсаживают вас' : 'удерживайте — подставить ящик и залезть') : it.to ? (it.hold ? `удерживайте — ${low(it.name)}` : it.name) : it.pick ? `вскрыть: ${low(it.name)} («Отмычка»)` : it.hack ? `взломать: ${low(it.name)} («Подбор слова»)` : it.lever ? 'удерживайте — открывать дверь' : it.hold ? `удерживайте — ${low(it.name)}` : it.id.startsWith('talk_') ? `поговорить: ${it.name}` : it.name;
  if (it.skill) {
    const [sk, req] = it.skill, my = myValue(sk);
    check = `${sk} ${req} · у вас ${my}`;
    if (my < req) { bad = !it.fallback; if (it.fallback) { label = `удерживайте — ${low(it.fallback.label)}`; check += ' — не хватает'; } else check += ' — не хватает, позовите напарника'; }
  }
  if (it.needs && !flagOn(it.needs)) { bad = true; check = ({ code: 'нужен код из офиса смотрителя', unlocked: 'сначала введите код на терминале двери', keycard: 'нужна ключ-карта уровня 1 — у доктора Мирского', cargo: 'обесточен — откройте три вентиля в реакторном зале', mayorJob: 'сначала поговорите с мэром' } as Record<string, string>)[it.needs] ?? ''; }
  if (it.id === 'lift2' && !net.quest.flags.liftAlarm) check = check || 'наверху встретит охрана';
  if (it.id === 'fire') { label = 'удерживайте — потушить огнетушителем'; check = 'дым больше не будет жечь'; } if (it.id === 'guardian_log') { label = 'удерживайте — снять журнал «Опекуна»'; check = 'что на самом деле наверху?'; }
  if (it.id.startsWith('valve_')) { label = `удерживайте — ${low(it.name)}`; check = `открыто ${['valve_w', 'valve_s', 'valve_e'].filter(v => net.quest.flags[v]).length} из 3 — и подъёмник получит ток`; }
  if (it.id === 'post_door') { if (net.me.z < 11.3) { label = 'дверь поста охраны'; bad = true; check = 'заперта изнутри — в пост попадают снизу, грузовым подъёмником'; } else { label = 'удерживайте — снять засов'; check = 'дверь в атриум останется открытой'; } }
  if (it.id === 'm00_panel' && !net.quest.flags.m00_wedge && !net.quest.flags.m00_held) { bad = true; check = net.roster.size > 1 ? 'нет питания — напарник держит рубильник справа, у трубы' : 'нет питания — сначала рубильник на стене напротив'; }
  if (it.id === 'm00_lever') { label = net.roster.size > 1 ? 'удерживайте рубильник, пока напарник вводит код' : 'удерживайте — поднять и заклинить рубильник'; check = 'он даёт ток кодовой панели'; }
  if (it.id === 'cargo3' && !check && !net.quest.flags.keycard) { bad = true; check = 'нужна ключ-карта уровня 1 — у доктора Мирского'; }
  if (it.id === 'vent') check = net.quest.flags.ladder ? 'лестница сброшена: сразу в офис смотрителя' : net.roster.size > 1 ? 'один подсаживает (держит E), второй лезет — сразу в офис' : 'подставить ящик и залезть — сразу в офис';
  if (it.id.startsWith('leak_')) check = net.roster.size > 1 ? 'вдвоём: один держит заплату, второй одновременно варит шов' : net.klod ? 'Клод возьмётся за вторую половину' : 'в одиночку — только шов, Ремонт 30, дольше';
  if (it.id === 'event' && net.quest.ev?.kind === 'doll') { const v = myValue('Взрывчатка'); check = v >= 25 ? `Взрывчатка ${v}: обезвредить` : `Взрывчатка ${v} < 25 — можно только пнуть и отбежать`; }
  return (
    <div className={`prompt${bad ? ' bad' : ''}`}>
      <kbd>{kb('KeyE')}</kbd> {label[0].toUpperCase() + label.slice(1)}{check && <div className="muted small">{check}</div>}
      {v.use > 0 && <div className="bar"><b style={{ width: `${v.use * 100}%` }} /></div>}
    </div>
  );
}

/** Прощание вместо окна, которое закрывается само: человек дослушал — и попрощался */
const BYE = ['До свидания.', 'Бывайте.', 'Ещё увидимся.', 'Мне пора.', 'Счастливо.'];
const byeOf = (npc: string, who: string) => npc === 'hvat' ? 'Хватит разговоров.' : /терминал|запись|журнал|табличк|кассета|громкогов|автомат/i.test(who) ? 'Отойти.' : BYE[[...npc].reduce((a, c) => a + c.charCodeAt(0), 0) % BYE.length];
function Dialog() {
  useEffect(() => { const k = (e: KeyboardEvent) => { const d = net.dlg; const tg = (e.target as HTMLElement)?.tagName; if (e.code === 'Escape' && !e.repeat && d.node && d.speaker === net.id && d.npc !== 'hvat' && tg !== 'INPUT' && tg !== 'TEXTAREA' && !useUI.getState().bug && talkNow(d.npc)?.st !== 'think') net.say(-1); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  const d = net.dlg, node = DIALOGS[d.npc ?? 'hvat'][d.node!], mine = d.speaker === net.id;
  const speaker = net.roster.get(d.speaker)?.name ?? '', own = talkNow(d.npc), thinking = own?.st === 'think';
  return (
    <div className="panel dialog">
      <div className="who"><strong>{node.who}</strong></div>
      {own ? (
        <div className="dlg-qa">
          <div className="dlg-ask"><em>Вы</em><span>{own.q}</span></div>
          {thinking ? (
            <div className="line dlg-ans thinking">{node.who} думает…</div>
          ) : own.st === 'off' ? (
            <>
              <div className="line dlg-ans">{own.a ?? d.text ?? node.text}</div>
              <div className="muted small">Свободный разговор сейчас недоступен (нет входа в Claude или лимит). Готовые ответы ниже работают.</div>
            </>
          ) : (
            <div className="line dlg-ans">{own.a}</div>
          )}
        </div>
      ) : (
        <div className="line">{d.text ?? node.text}</div>
      )}
      {node.options && <div className="opts">{visibleOptions().map((i, n) => {
        const o = node.options![i];
        const c = d.checks.find(c => c.i === i);
        return (
          <button key={i} disabled={!mine || thinking} onClick={() => net.say(i)}>
            <kbd>{n + 1}</kbd>
            {o.check && <span className={`chk ${c?.ok ? 'ok' : 'bad'}`}>[{o.check.skill} {o.check.req} · {c?.who} {c?.value}]</span>}
            {o.pay && <span className={`chk ${(net.inv.items.caps ?? 0) >= o.pay ? 'ok' : 'bad'}`}>[{o.pay} крышек · у {mine ? 'вас' : 'говорящего'}{mine ? ` ${net.inv.items.caps ?? 0}` : ''}]</span>} {o.text}
          </button>);
      })}</div>}
      {node.end && <div className="opts"><button className="bye" disabled={!mine || thinking} onClick={() => net.say(0)}><kbd>1</kbd> {byeOf(d.npc ?? 'hvat', node.who)}</button></div>}
      {mine && <OwnWords npc={d.npc ?? ''} />}
      {!mine && node.options && <div className="muted small">Реплику выбирает {speaker}. Проверки — по лучшему из вас рядом.</div>}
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
          <div className="donetitle">Побег из Убежища 67</div>
          <div className="muted">Гермодверь закрылась за спиной. Впереди — пещера и пустошь. Время: {m}:{String(s).padStart(2, '0')}{net.quest.wipe ? ` · попыток с чекпоинта: ${net.quest.wipe}` : ''}</div>
          <table className="stats"><thead><tr><th>Житель</th><th>Убито</th><th>Поднял</th><th>Падал</th></tr></thead>
            <tbody>{d.stats.map(p => <tr key={p.id}><td style={{ color: net.roster.get(p.id)?.color }}>{p.name}</td><td>{p.kills}</td><td>{p.revives}</td><td>{p.downs}</td></tr>)}</tbody></table>
          <div className="muted small">Дальше — глава 2: пригород Солнечные Холмы, шоссе №7 и Ржавый Брод. Вера оставила там следы.</div>
          <button className="btn primary" onClick={() => net.next()}>В ПУСТОШЬ →</button>
          <button className="btn" onClick={() => net.restart()}>ПРОЙТИ ГЛАВУ 1 ЕЩЁ РАЗ</button>
        </div>
      </div>
    </div>
  );
}

const nearTerminal = (id: string) => { const it = INTERACT.find(i => i.id === id); return !!it && Math.hypot(net.me.x - it.x, net.me.z - it.z) < 6; };

/** «Подбор слова»: память терминала с мусором символов; кликнуть слово — попытка. Напарник видит то же и подсказывает */
function Hack() {
  const h = net.hack, mine = h.hacker === net.id, hacker = net.roster.get(h.hacker)?.name ?? '';
  const rows = useMemo(() => hackDump(h.words, h.seed), [h.words, h.seed]);
  const [hover, setHover] = useState(-1);
  useEffect(() => {
    if (!mine) return;
    const k = (e: KeyboardEvent) => { if (e.code === 'Escape') net.hackQuit(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [mine]);
  const tried = new Set(h.log.map(l => l.w));
  const half = rows.length / 2;
  const col = (from: number) => rows.slice(from, from + half).map((r, i) => (
    <div key={i} className="hrow"><span className="addr">{r.addr}</span>{r.cells.map((c, j) => {
      if (c.word === undefined) return <span key={j}>{c.c}</span>;
      const w = h.words[c.word], dead = h.removed.includes(w) || tried.has(w);
      return <span key={j} data-w={w} className={`hw${hover === c.word ? ' hov' : ''}${dead ? ' dead' : ''}`}
        onMouseEnter={() => { if (mine && !dead && hover !== c.word) sfx('tick'); setHover(c.word!); }} onMouseLeave={() => setHover(-1)} onClick={() => { if (mine && !dead) { sfx('key'); net.guess(w); } }}>{dead ? '.' : c.c}</span>;
    })}</div>));
  return (
    <div className="hackwrap">
      <div className="hack">
        <div className="hhead">ТЕРМИНАЛ «КУПОЛ-СТРОЙ» · ПАРОЛЬ: {h.len} БУКВ · ПОПЫТКИ: {Array.from({ length: HACK_TRIES }, (_, i) => <i key={i} className={i < h.tries ? 'on' : ''} />)}
          <span>{mine ? '[ESC] ОТКЛЮЧИТЬСЯ' : `ВЗЛАМЫВАЕТ: ${hacker.toUpperCase()} — ПОДСКАЗЫВАЙТЕ`}</span></div>
        <div className="hbody">
          <div className="hcol">{col(0)}</div><div className="hcol">{col(half)}</div>
          <div className="hlog">
            {h.log.map(l => <div key={l.w}>&gt;{l.w}<br />&gt;{l.like === h.len ? 'ДОСТУП РАЗРЕШЁН' : `Отказ. Совпадений: ${l.like}/${h.len}`}</div>)}
            {h.removed.length > 0 && <div className="muted">&gt;Наука: отсеяно ложных слов — {h.removed.length}</div>}
            <div>&gt;{hover >= 0 ? h.words[hover] : ''}<b className="cur">▌</b></div>
          </div>
        </div>
        <div className="hfoot">Совпадение — буква на том же месте. Слово с совпадениями сужает круг: пароль совпадёт с ним ровно столько же раз.</div>
      </div>
    </div>
  );
}
