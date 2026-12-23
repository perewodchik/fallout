// Браслет «Пульс-3» (Tab): СТАТ, ИНВЕНТАРЬ и ДАННЫЕ (задания, карта, радио, записи). Экран в корпусе — как в макете (mockups, экран 5).
// PipScreen — сам экран: он же открывается на телефоне (Phone.tsx), поэтому всё берёт из net и ничего не знает о мыши и 3D.
import { useEffect, useState } from 'react';
import { ITEMS, STATS, SKILLS, m00Goal, STAGES, S, CH1_LAST, BACKGROUNDS, PS, GIVE_RADIUS, JOBS, derived, skillValue, xpTotal, PERKS, perkBlock, rankOf, emptyProg, STAT_KEYS, healAmount, canGive, giveCount, weaponOf, WEAPONS, radEffects, radResist, RAD_MAX, clockLabel, clockPhase, LETTERS, VOICE_TAPES, ZOTOV_JOURNALS, COLLECTIBLE_TAPE_IDS, tapeById, journalById, tapeDisplayText, ACHIEVEMENTS, ACH_GROUPS, COLLECTION_SETS, ATOMCHIK_BOOKS, achRewardText, emptyAchProgress, emptyWorldAch, isCollectionSetComplete, unlockedTitlesOf, type AchGroup, type ItemCat, type KlodTease } from '@db/shared';
import { net } from './net';
import { myProfile, sendProg } from './prog';
import { useHero } from './hero';
import { useUI } from './store';
import { ItemIcon } from './icons';
import { PipMan } from './PipMan';
import { PipMap } from './PipMap';
import { STATIONS, useRadio, radioLine, clean, radioVol, setRadioVol, type Station } from './Radio';
import { kb, keyText, nativeCode } from './input';
import { objectiveNow, roomTasks } from './MissionHud';
import { pickQuest, questsNow, tracked } from './Toasts';
import { canSlot, setSlot, slotOf } from './slots';
import { sfx } from './sfx';

export type Tab = 'stat' | 'inv' | 'data' | 'finds' | 'ach';
const TABS: [Tab, string][] = [['stat', 'СТАТ'], ['inv', 'ИНВ'], ['data', 'ДАННЫЕ'], ['finds', 'НАХОДКИ'], ['ach', 'ЗАСЛУГИ']];
const DATA = ['ЗАДАНИЯ', 'КАРТА', 'РАДИО', 'ЗАПИСИ'] as const;
/** Открыть браслет сразу на карте, заданиях, радио или записях */
export const openData = (sub: (typeof DATA)[number]) => { localStorage.setItem('db.pipTab', 'data'); localStorage.setItem('db.pipData', sub); };
const CATS: ItemCat[] = ['weapon', 'aid', 'ammo', 'key', 'money', 'part', 'junk'];
const GROUPS: [string, ItemCat[]][] = [['ВСЁ', CATS], ['ОРУЖИЕ', ['weapon', 'ammo']], ['ПОМОЩЬ', ['aid']], ['ВАЖНОЕ', ['key', 'money']], ['ХЛАМ', ['junk', 'part']]];

const TEASE: [KlodTease, string][] = [['quiet', 'ТИХО'], ['normal', 'В МЕРУ'], ['roast', 'ЖГИ']];

export function Bracelet() {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (useUI.getState().bug || (e.target as HTMLElement)?.closest?.('input, textarea')) return; if (e.code === 'Escape') useUI.getState().set({ pip: false }); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  return (
    <div className="pipwrap">
      <div className="pip">
        <div className="bezel">
          <PipScreen />
          <div className="knobs"><i /><i /><i /></div>
          <div className="brand">«КУПОЛ-СТРОЙ» · ПУЛЬС-3</div>
        </div>
      </div>
    </div>
  );
}

export function PipScreen({ phone = false }: { phone?: boolean }) {
  const [tab, setTab] = useState<Tab>(() => { const t = localStorage.getItem('db.pipTab') as Tab; return TABS.some(([k]) => k === t) ? t : 'stat'; });
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force(n => n + 1), 200); return () => clearInterval(t); }, []);
  const pick = (t: Tab) => { if (t === tab) return; setTab(t); localStorage.setItem('db.pipTab', t); sfx('key'); };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (useUI.getState().bug || (e.target as HTMLElement)?.closest?.('input, textarea')) return; const c = nativeCode(e); if (c !== 'KeyQ' && c !== 'KeyE') return; const i = TABS.findIndex(t => t[0] === tab); pick(TABS[(i + (c === 'KeyE' ? 1 : TABS.length - 1)) % TABS.length][0]); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const me = net.self, max = me?.maxHp ?? 0, lvl = me?.level ?? 1, xp = (me?.xp ?? 0) - xpTotal(lvl), need = xpTotal(lvl + 1) - xpTotal(lvl), ch2 = net.quest.stage > CH1_LAST;
  return (
    <div className={`crt${net.vitals.rads >= 400 ? ' rad-glitch' : ''}`}>
      <div className="ptabs">{TABS.map(([t, n]) => <span key={t} role="button" className={tab === t ? 'on' : ''} onClick={() => pick(t)}>{n}</span>)}</div>
      <div className="pview" key={tab}>
        {tab === 'stat' && <Stat />}
        {tab === 'inv' && <Inventory />}
        {tab === 'data' && <Data />}
        {tab === 'finds' && <FindsTab />}
        {tab === 'ach' && <AchievementsTab />}
      </div>
      <div className="pfoot">
        <span className={net.vitals.hp < 0.35 ? 'low' : ''}>ХП {Math.round(net.vitals.hp * max)}/{max}</span>
        <span className="pxp">УР. {lvl}<i><b style={{ width: `${Math.max(0, Math.min(100, xp / need * 100))}%` }} /></i></span>
        <span>ОД {Math.round(net.vitals.ap * 100)}%</span>
        <span>{ch2 ? `КРЫШКИ ${net.inv.items.caps ?? 0}` : `ТАЛОНЫ ${net.inv.items.talons ?? 0}`}</span>
        <span>Д{net.clock.day} {clockLabel(net.worldTimeNow())}</span>
        {!phone && <span className="pkeys">{kb('KeyQ')} {kb('KeyE')} раздел · {kb('Tab')} закрыть</span>}
      </div>
    </div>
  );
}

/** Радиация жителя: доза, защита и штрафы */
function radInfo() {
  const p = myProfile(), rads = net.vitals.rads, re = radEffects(rads), has = (id: string) => (net.inv.items[id] ?? 0) > 0;
  const res = Math.round(radResist(p, { shield: net.vitals.radShield, ribbon: has('silence_ribbon'), robe: has('light_robe') }) * 100), pen: string[] = [];
  if (re.maxHpMul < 1) pen.push(`−${Math.round((1 - re.maxHpMul) * 100)}% макс. ХП`);
  for (const [k, v] of Object.entries(re.special)) if (v) pen.push(`${v} ${k}`);
  if (re.sprintCap) pen.push('бег не дольше 3 с');
  return { rads, re, res, pen };
}
const usable = (id: string) => !!(ITEMS[id].heal || ITEMS[id].radShield || ITEMS[id].radCure || id === 'camp_kit');

const Sub = <T extends string>({ list, at, set }: { list: readonly T[]; at: T; set: (t: T) => void }) => <div className="psub">{list.map(n => <span key={n} role="button" className={n === at ? 'on' : ''} onClick={() => { set(n); sfx('tick'); }}>{n}</span>)}</div>;

// ——— СТАТ ———
function Stat() {
  const [sub, setSub] = useState<'СОСТОЯНИЕ' | 'ПРОФИЛЬ' | 'НАВЫКИ' | 'ПЕРКИ'>('СОСТОЯНИЕ');
  return <><Sub list={['СОСТОЯНИЕ', 'ПРОФИЛЬ', 'НАВЫКИ', 'ПЕРКИ'] as const} at={sub} set={setSub} />{sub === 'СОСТОЯНИЕ' ? <Status /> : sub === 'ПРОФИЛЬ' ? <Special /> : sub === 'НАВЫКИ' ? <Skills /> : <Perks />}</>;
}
function Status() {
  const me = net.self, v = net.vitals, max = me?.maxHp ?? 0, w = v.weapon ? weaponOf(v.weapon, net.inv.mods) : null, heavy = net.inv.weight > net.inv.limit;
  const stick = (net.inv.items.baton ?? 0) > 0, med = skillValue(myProfile(), 'Медицина'), rad = radInfo(), prog = net.inv.prog;
  return (
    <div className="pbody status">
      <div className="pcol">
        <div className="pcell"><ItemIcon id={v.weapon || (stick ? 'baton' : '')} size={64} /><div><em>В РУКАХ</em><b>{w ? w.name : stick ? 'Дубинка охраны' : 'Кулаки'}</b>{w && <span>{v.ammo} / {net.inv.items[w.ammo] ?? 0} · урон {w.pellets ? `${w.dmg}×${w.pellets}` : w.dmg}</span>}</div></div>
        <div className="pcell"><ItemIcon id="nade" size={46} /><div><em>ГРАНАТЫ</em><b>{v.nades}</b></div></div>
        <div className="pcell"><ItemIcon id="stim" size={46} /><div><em>СТИМУЛЯТОРЫ</em><b>{net.inv.items.stim ?? 0}</b><span>+{healAmount(ITEMS.stim, med)} ХП каждый</span></div></div>
      </div>
      <PipMan look={me?.look ?? useHero.getState().look} />
      <div className="pcol">
        <Bar name="ЗДОРОВЬЕ" k={v.hp} text={`${Math.round(v.hp * max)} / ${max}`} bad={v.hp < 0.35} />
        <Bar name="ОЧКИ ДЕЙСТВИЯ" k={v.ap} text={`${Math.round(v.ap * 100)}%`} />
        <Bar name="НОША" k={net.inv.weight / Math.max(1, net.inv.limit)} text={`${net.inv.weight} / ${net.inv.limit} кг`} bad={heavy} />
        <Bar name="РАДИАЦИЯ" k={rad.rads / RAD_MAX} text={`${rad.rads} / ${RAD_MAX} · защита ${rad.res}%${v.radShield ? ', Щит' : ''}`} bad={rad.re.tier >= 2} />
        <div className="pnotes">
          {rad.pen.length > 0 && <p className="low">{rad.pen.join(', ')}. Помогут Рад-Вон или фельдшер Бинт.</p>}
          {heavy && <p>Перегруз: идёте шагом. Оставьте лишнее.</p>}
          {v.state === PS.Down && <p>Вы ранены. До потери сознания {Math.ceil(v.timer)} с.</p>}
          {v.carried && <p>Вас несут на плече. Держитесь.</p>}
          {prog && (prog.skillPts > 0 || prog.perkPts > 0) && <p>Новый уровень: {[prog.skillPts > 0 && `очков навыков — ${prog.skillPts} (НАВЫКИ)`, prog.perkPts > 0 && 'можно взять перк (ПЕРКИ)'].filter(Boolean).join(', ')}.</p>}
          {v.hp >= 0.999 && v.state === PS.Ok && !heavy && <p>Вы в полном порядке.</p>}
          {v.hp < 0.999 && v.hp > 0.35 && v.state === PS.Ok && <p>Царапины. До свадьбы заживёт — свадеб в пустоши мало.</p>}
          {v.hp <= 0.35 && v.state === PS.Ok && <p className="low">Тяжёлые раны. Нажмите на человечка — стимулятор.</p>}
        </div>
      </div>
    </div>
  );
}
const Bar = ({ name, k, text, bad }: { name: string; k: number; text: string; bad?: boolean }) => <div className={`pbar${bad ? ' low' : ''}`}><em>{name}</em><span>{text}</span><i><b style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%` }} /></i></div>;

function Special() {
  useHero(s => s.profile); const p = myProfile(), me = net.self, d = derived(p), lvl = me?.level ?? 1, xp = me?.xp ?? 0, { re } = radInfo();
  return (
    <div className="pbody">
      <div className="pinfo scroll">{STATS.map(([k, n]) => <div key={k} className="prow"><span>{n}</span><span className="ppips">{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < p.stats[k] ? 'on' : ''} />)}</span><b>{p.stats[k]}{re.special[k] ? ` (${re.special[k]})` : ''}</b></div>)}</div>
      <div className="pinfo scroll">
        <div className="big">{me?.name ?? ''}</div>
        {me?.title && <p className="ach-cur-title">Титул: «{me.title}»</p>}
        <p>Предыстория: {BACKGROUNDS[p.bg][0]} — {BACKGROUNDS[p.bg][1]}</p>
        <table><tbody>
          <tr><td>Уровень</td><td>{lvl}</td></tr><tr><td>Опыт</td><td>{xp - xpTotal(lvl)} / {xpTotal(lvl + 1) - xpTotal(lvl)}</td></tr>
          <tr><td>Здоровье</td><td>{Math.round(d.hp * re.maxHpMul)}{re.maxHpMul < 1 ? ` / ${d.hp}` : ''}</td></tr><tr><td>Очки действия</td><td>{d.ap}</td></tr><tr><td>Переносимый вес</td><td>{d.carry} кг</td></tr><tr><td>Критический удар</td><td>{d.crit}%</td></tr>
        </tbody></table>
      </div>
    </div>
  );
}
/** Навыки; со свободными очками — кнопка «+» у каждого (Shift — сразу +5) */
function Skills() {
  useHero(s => s.profile); const p = myProfile(), pts = net.inv.prog?.skillPts ?? 0;
  const add = (n: string, e: { shiftKey: boolean }) => { sendProg({ k: 'skill', skill: n, n: e.shiftKey ? 5 : 1 }); sfx('tick'); };
  return (
    <div className="pbody one"><div className="pinfo scroll pskills">
      {pts > 0 && <p className="pfree">Свободных очков навыков: <b>{pts}</b> · нажмите «+» у навыка (с Shift — сразу 5)</p>}
      {SKILLS.map(([n]) => { const v = skillValue(p, n), tag = p.tags.includes(n), up = p.up?.[n] ?? 0;
        return <div key={n} className={`prow${tag ? ' tag' : ''}`}><span>{tag ? '• ' : ''}{n}{up > 0 && <em className="pup"> +{up}</em>}</span><i className="pline"><b style={{ width: `${v}%` }} /></i><b>{v}</b>
          {pts > 0 && <button className="pplus" disabled={v >= 100} onClick={e => add(n, e)}>+</button>}</div>; })}
    </div></div>
  );
}
/** Перки: взятые и доступные; перк — раз в 2 уровня, «Тренированный» спрашивает характеристику */
function Perks() {
  useHero(s => s.profile);
  const base = useHero.getState().profile, prog = net.inv.prog ?? { ...emptyProg(), skillPts: 0, perkPts: 0 }, lvl = net.self?.level ?? 1;
  const [pickStat, setPickStat] = useState(false);
  const take = (id: string, stat?: string) => { sendProg({ k: 'perk', id, ...(stat ? { stat } : {}) }); setPickStat(false); sfx('key'); };
  const mine = PERKS.filter(d => prog.perks.includes(d.id));
  return (
    <div className="pbody one"><div className="pinfo scroll">
      <p className="pfree">{prog.perkPts > 0 ? <>Можно взять перк: <b>{prog.perkPts}</b></> : `Следующий перк — на ${Math.floor(lvl / 2) * 2 + 2}-м уровне`}</p>
      {mine.length > 0 && <>{mine.map(d => <div key={d.id} className="prow perk on"><span><b>{d.name}</b>{rankOf(prog, d.id) > 1 ? ` ×${rankOf(prog, d.id)}` : ''} — {d.text}</span></div>)}<hr /></>}
      {PERKS.filter(d => rankOf(prog, d.id) < (d.ranks ?? 1)).map(d => {
        const why = perkBlock(base, prog, lvl, d.id), req = [`${d.level * (rankOf(prog, d.id) + 1)} ур.`, d.stat && `${d.stat[0]} ${d.stat[1]}`, d.skill && `${d.skill[0]} ${d.skill[1]}`].filter(Boolean).join(' · ');
        return (
          <div key={d.id} className={`prow perk${why ? ' off' : ''}`}>
            <span><b>{d.name}</b> <em>({req})</em> — {d.text}{why && prog.perkPts > 0 ? <em className="pwhy"> {why}.</em> : null}
              {d.pickStat && pickStat && !why && <span className="pstats">{STAT_KEYS.map(k => <button key={k} className="pplus" disabled={myProfile().stats[k] >= 10} onClick={() => take(d.id, k)}>{k}</button>)}</span>}</span>
            {!why && <button className="pbtn" onClick={() => d.pickStat ? setPickStat(!pickStat) : take(d.id)}>{d.pickStat && pickStat ? 'ОТМЕНА' : 'ВЗЯТЬ'}</button>}
          </div>
        );
      })}
    </div></div>
  );
}

// ——— ИНВЕНТАРЬ ———
function Inventory() {
  const inv = net.inv.items, med = skillValue(myProfile(), 'Медицина');
  const [group, setGroup] = useState('ВСЁ'), [sel, setSel] = useState(''), [, upd] = useState(0), [open, setOpen] = useState(false);   // open — карточка предмета на телефоне
  const cats = GROUPS.find(g => g[0] === group)![1];
  const ids = Object.keys(inv).filter(id => ITEMS[id] && inv[id] > 0 && cats.includes(ITEMS[id].cat)).sort((a, b) => cats.indexOf(ITEMS[a].cat) - cats.indexOf(ITEMS[b].cat) || ITEMS[a].name.localeCompare(ITEMS[b].name));
  const cur = ids.includes(sel) ? sel : ids[0], it = ITEMS[cur], ok = net.vitals.state === PS.Ok;
  const apply = (id: string) => { if (usable(id)) net.useItem(id); else if (WEAPONS[id]) net.weapon(id); };
  const slot = (n: number) => { setSlot(slotOf(cur) === n ? 0 : n, cur); sfx('ui'); upd(x => x + 1); };
  useEffect(() => {   // стрелки — выбор и раздел, цифра — быстрый слот, Enter — применить
    const k = (e: KeyboardEvent) => {
      if (useUI.getState().bug || (e.target as HTMLElement)?.closest?.('input, textarea')) return;
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { const i = GROUPS.findIndex(g => g[0] === group); setGroup(GROUPS[(i + (e.code === 'ArrowRight' ? 1 : GROUPS.length - 1)) % GROUPS.length][0]); sfx('tick'); }
      if (!cur) return; const i = ids.indexOf(cur);
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); const n = ids[(i + (e.code === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length]; setSel(n); document.getElementById(`it-${n}`)?.scrollIntoView({ block: 'nearest' }); sfx('tick'); }
      if (e.code === 'Enter') apply(cur);
      const d = /^Digit([1-8])$/.exec(e.code); if (d && canSlot(cur)) slot(+d[1]);
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const w = it && WEAPONS[it.id] ? weaponOf(it.id, net.inv.mods) : null;
  return (
    <>
      <Sub list={GROUPS.map(g => g[0])} at={group} set={setGroup} />
      <div className={`pbody wide${open ? ' open' : ''}`}>
        <div className="plist inv">
          {ids.map(id => (
            <div key={id} id={`it-${id}`} role="button" className={id === cur ? 'sel' : ''} onClick={() => { setSel(id); setOpen(true); }} onDoubleClick={() => apply(id)}>
              <ItemIcon id={id} size={30} /><span className="nm">{ITEMS[id].name}{id === net.vitals.weapon ? ' · в руках' : ''}</span>{slotOf(id) ? <span className="slot">[{slotOf(id)}]</span> : null}<span className="ct">{inv[id]}</span></div>))}
          {!ids.length && <p>Пусто. {group === 'ВСЁ' ? 'Обыщите шкафчики и охрану.' : ''}</p>}
        </div>
        {it && (
          <div className="pinfo scroll pcard">
            <button className="pback" onClick={() => setOpen(false)}>‹ к списку</button>
            <div className="ppic"><ItemIcon id={it.id} size={150} /></div>
            <div className="big">{it.name}</div>
            <p>{keyText(it.desc)}</p>
            <table><tbody>
              <tr><td>Количество</td><td>{inv[it.id]}</td></tr>
              {it.w > 0 && <tr><td>Вес</td><td>{it.w} кг</td></tr>}
              {it.price > 1 && <tr><td>Цена</td><td>{it.price}</td></tr>}
              {w && <>
                <tr><td>Урон</td><td>{w.pellets ? `${w.dmg} × ${w.pellets} дробин` : w.dmg}</td></tr>
                <tr><td>Темп</td><td>{w.rate} выстр./с{w.auto ? ', автомат' : ''}</td></tr>
                <tr><td>Магазин</td><td>{w.mag} · {ITEMS[w.ammo]?.name}</td></tr>
                <tr><td>Дальность</td><td>{w.falloff} м полный урон, до {w.range} м</td></tr>
              </>}
              {it.heal && <tr><td>Лечение</td><td>+{healAmount(it, med)} ХП{it.id === 'stim' ? ` (Медицина ${med})` : ''}</td></tr>}
              {it.rads && <tr><td>Радиация</td><td>+{it.rads} рад</td></tr>}
              {it.radCure && <tr><td>Выводит</td><td>−{it.radCure} рад за {it.radCureTime ?? 10} с</td></tr>}
              {it.radShield && <tr><td>Защита</td><td>+40% от радиации ({Math.round(it.radShield / 60)} мин)</td></tr>}
            </tbody></table>
            {usable(it.id) && <button className="pbtn" disabled={!ok} onClick={() => net.useItem(it.id)}>{it.id === 'camp_kit' ? 'РАЗВЕСТИ КОСТЁР' : 'ИСПОЛЬЗОВАТЬ'}</button>}
            {(it.id === 'radaway' || it.id === 'stim') && <Inject id={it.id} />}
            {w && <button className="pbtn" disabled={!ok || net.vitals.weapon === it.id} onClick={() => net.weapon(it.id)}>{net.vitals.weapon === it.id ? 'УЖЕ В РУКАХ' : 'ВЗЯТЬ В РУКИ'}</button>}
            {it.id === 'nade' && <p>Бросок — удерживать {kb('KeyG')}: видно дугу и круг поражения.</p>}
            {canSlot(it.id) && <div className="pslots"><em>Быстрый слот</em>{[1, 2, 3, 4, 5, 6, 7, 8].map(n => <button key={n} className={slotOf(it.id) === n ? 'on' : ''} onClick={() => slot(n)}>{n}</button>)}</div>}
            {canGive(it.id) && <Give id={it.id} />}
          </div>
        )}
      </div>
    </>
  );
}

// ——— ДАННЫЕ ———
function Data() {
  const [sub, setSub] = useState<(typeof DATA)[number]>(() => { const t = localStorage.getItem('db.pipData') as any; return DATA.includes(t) ? t : 'ЗАДАНИЯ'; });
  return <><Sub list={DATA} at={sub} set={t => { setSub(t); localStorage.setItem('db.pipData', t); }} />{sub === 'ЗАДАНИЯ' ? <Quests /> : sub === 'КАРТА' ? <PipMap /> : sub === 'РАДИО' ? <RadioTab /> : <Records />}</>;
}
/** Задания: слева список (главное, побочные, заказы, выполненные), справа — что делать. Щелчок по незаконченному выбирает его: оно справа сверху и на компасе */
function Quests() {
  const q = net.quest, st = objectiveNow(), ch2 = q.stage > CH1_LAST, side = questsNow(), jobs = (q.jobs ?? []).filter(j => j.state !== 'open').map(j => ({ ...j, d: JOBS.find(d => d.id === j.id)! })).filter(j => j.d);
  const past = STAGES.map((s, i) => ({ s, i })).filter(({ i }) => (ch2 ? i > CH1_LAST : i <= CH1_LAST) && i < q.stage), on = tracked()?.id ?? 'main';
  const [sel, setSel] = useState(on), cur = side.find(x => x.id === sel), job = jobs.find(j => `job:${j.id}` === sel), old = past.find(p => `old:${p.s.id}` === sel);
  const renderRow = (id: string, name: string, off?: boolean) => <div key={id} role="button" className={`${sel === id ? 'sel' : ''}${off ? ' past' : ''}`} onClick={() => { setSel(id); if (!off) pickQuest(id); sfx(off ? 'tick' : 'key'); }}><span>{name}</span><span>{!off && on === id ? 'выбрано' : ''}</span></div>;
  const act = side.filter(x => !x.done), fin = side.filter(x => x.done), jA = jobs.filter(j => j.state === 'active'), jD = jobs.filter(j => j.state !== 'active');
  const mainWays = 'ways' in st ? (st as { ways?: [string, string][] }).ways : undefined;
  return (
    <div className="pbody">
      <div className="pinfo scroll"><div className="plist pquests">
        <div className="grp"><em>Главное</em>{renderRow('main', q.done ? 'Глава пройдена' : st.title)}</div>
        {act.length > 0 && <div className="grp"><em>Побочные</em>{act.map(x => renderRow(x.id, x.title))}</div>}
        {jA.length > 0 && <div className="grp"><em>Заказы</em>{jA.map(j => renderRow(`job:${j.id}`, j.d.title))}</div>}
        {past.length + fin.length + jD.length > 0 && <div className="grp"><em>Выполнено</em>{fin.map(x => renderRow(x.id, x.title, true))}{jD.map(j => renderRow(`job:${j.id}`, j.d.title, true))}{[...past].reverse().map(({ s }) => renderRow(`old:${s.id}`, s.title, true))}</div>}
      </div></div>
      <div className="pinfo scroll pquest">
        {cur ? <><div className="big">{cur.title}</div>{cur.story && <p className="dim">{cur.story}</p>}{cur.log?.map((l, i) => <p key={i} className="pstep ok">✓ {l}</p>)}<p className="pstep">{cur.done ? '✓ ' : '▶ '}{keyText(cur.goal)}</p>{cur.ways?.map((w, i) => <p key={i} className="pway"><b>{w[0]}</b> {keyText(w[1])}</p>)}{cur.hint && <p className="dim">{keyText(cur.hint)}</p>}</>
          : job ? <><div className="big">{job.d.title}</div><p>{job.state === 'active' ? job.d.text : 'Заказ выполнен.'}</p></>
          : old ? <><div className="big">{old.s.title}</div><p>{old.s.goal}</p><p className="dim">Выполнено.</p></>
          : q.done ? <p>Глава пройдена. Впереди — пустошь.</p> : <><div className="big">{st.title}</div><p className="pstep">▶ {keyText(st.goal)}</p>{q.stage === S.rooms && roomTasks().map(t => <p key={t.id}>{t.done ? '✓' : '·'} {t.text}</p>)}{mainWays?.map((w, i) => <p key={i} className="pway"><b>{w[0]}</b> {keyText(w[1])}</p>)}{st.hint && <p className="dim">{keyText(st.hint)}</p>}</>}
      </div>
    </div>
  );
}
/** Всё, что записал браслет: записка Клода, кассеты, письма, улики, плёнки и журнал Зотова — одним списком */
function Records() {
  const q = net.quest, ch2 = q.stage > CH1_LAST, { tapes, cases } = net.legends;
  const notes: [string, string][] = [];
  if (net.inv.items.tape1) notes.push(['Кассета Веры №1', '«Если вы это слышите — смотритель солгал. Дверь можно открыть изнутри. Код у него в офисе. Не верьте Хвату… хотя нет. Хвату — верьте. Он просто боится.»']);
  if (q.flags.code && !ch2) notes.push(['Код гермодвери', '«КУПОЛ-67-ВОСХОД».']);
  if (q.hvat === 'surrender') notes.push(['Офицер Хват', 'Отпустил нас. Сказал, что слышал запись Веры.']);
  if (q.flags.tape2) notes.push(['Кассета Веры №2', '«Я иду в Ржавый Брод. Если вы за мной — спросите обо мне на мосту.»']);
  if (q.flags.hw_job && !q.flags.hw_done) notes.push(['Чистая вода', q.flags.hw_open ? 'Вода пошла чистая. Вернитесь к деду Архипу в Солнечных Холмах.' : q.flags.hw_fixed ? 'Фильтр стоит. Откройте вентиль под водонапорной башней.' : q.flags.hw_got ? 'Фильтр у вас. Поднимитесь по лестнице на водонапорную башню и поставьте его в бак.' : 'Дед Архип просит сменить фильтр в башне. Запасной — в доме №12, под мойкой.']);
  if (q.flags.veraInfo) notes.push(['Вера', 'Была в Ржавом Броде и ушла к радиовышке «Волна». Говорила, что «голос пустоши» поможет найти детали.']);
  if (q.flags.volna_tape) notes.push(['Кассета Веры №4', 'ЖИВИЦА чистит воду и землю, стоит на плотине «Ясное». Не хватает трёх частей: Катализатор у Шиномонтажников, Регулятор в Гранд-Сити, Ядро в Убежище 12. Вера ушла за Ядром.']);
  if (q.flags.volna_reply) notes.push(['Вера на связи', 'Жива. Убежище 12, третий ярус, под присмотром машины по имени Опекун. Просит прийти не одним, а с людьми.']);
  if (q.flags.m13_vera) notes.push(['Кассета Веры №12', '«Двенадцатая. Если Опекун опять предложит чай, соглашайтесь: пока он наливает, он не смотрит. Семь шагов до двери, я считала».']);
  if (q.flags.m13_done) notes.push(['ЖИВИЦА', q.flags.m14_done ? 'Работает. Часы на пульте идут, манометры протирает Вера.' : q.flags.m14_water ? 'Пущена. Вера ждёт на гребне плотины.' : 'Катализатор, Регулятор и Ядро «Сад» у вас. Плотина «Ясное» на востоке, выше по Медянке.']);
  for (const id of net.letters) { const l = LETTERS.find(x => x.id === id); if (l) notes.push([`Письмо · ${l.title}`, l.body]); }
  const tp = VOICE_TAPES.filter(t => tapes.found.includes(t.id)), js = ZOTOV_JOURNALS.filter(j => tapes.journals.includes(j.id)), klod = !!q.flags.klodMet;
  const first = klod ? 'klod' : notes[0] ? `n:${notes[0][0]}` : cases[0] ? `c:${cases[0].id}` : tp[0] ? `t:${tp[0].id}` : js[0] ? `j:${js[0].id}` : '', [pick, setPick] = useState(first), sel = pick || first;
  const renderRecRow = (id: string, name: string, note?: string) => <div key={id} role="button" className={sel === id ? 'sel' : ''} onClick={() => { setPick(id); sfx('tick'); }}><span>{name}</span><span>{note}</span></div>;
  const note = sel.startsWith('n:') ? notes.find(n => n[0] === sel.slice(2)) : undefined, cs = sel.startsWith('c:') ? cases.find(c => c.id === sel.slice(2)) : undefined;
  const KIND: Record<string, string> = { clue: 'улика', witness: 'свидетель', manual: 'схема', note: 'заметка' };
  return (
    <div className="pbody">
      <div className="pinfo scroll"><div className="plist pquests">
        {(klod || notes.length > 0) && <div className="grp"><em>Заметки</em>{klod && renderRecRow('klod', 'Записка от Клода')}{notes.map(([t]) => renderRecRow(`n:${t}`, t))}</div>}
        {cases.length > 0 && <div className="grp"><em>Улики и схемы</em>{cases.map(c => renderRecRow(`c:${c.id}`, c.title, KIND[c.kind] ?? ''))}</div>}
        {tp.length > 0 && <div className="grp"><em>Плёнки · {COLLECTIBLE_TAPE_IDS.filter(id => tapes.found.includes(id)).length} из 12</em>{tp.map(t => renderRecRow(`t:${t.id}`, `${t.num >= 1 && t.num <= 12 ? `№${t.num} ` : ''}${t.title}`, t.damaged && !tapes.repaired.includes(t.id) ? 'порвана' : tapes.listened.includes(t.id) ? '' : 'новая'))}</div>}
        {js.length > 0 && <div className="grp"><em>Журнал Зотова · {js.length} из 5</em>{js.map(j => renderRecRow(`j:${j.id}`, `№${j.num} ${j.title}`))}</div>}
        {!first && <p>Записей пока нет. Сюда попадают кассеты, письма и улики.</p>}
      </div></div>
      <div className="pinfo scroll">{sel === 'klod' ? <KlodNote /> : note ? <><div className="big">{note[0]}</div><p>{note[1]}</p></> : cs ? <><div className="big">{cs.title}</div><p>{cs.body}</p>{cs.meta && <p>{cs.meta}</p>}</> : <Voice id={sel} />}</div>
    </div>
  );
}
/** Записка, которую Клод отдаёт, когда идёт с отрядом: как с ним говорить и что он умеет */
function KlodNote() {
  const t = net.klodState?.tease;
  return <div className="knote">
    <div className="big">Записка от Клода</div>
    <p>«Привет! Я теперь с вами. Написал, как со мной обращаться, — люди обычно теряют инструкцию первой.</p>
    <p><b>Позвать.</b> Enter — написать мне, {kb("KeyY")} — сказать вслух. Обычными словами, начиная с «Клод». Слушаю каждого, по очереди.</p>
    <p><b>Попросить.</b> «Иди за мной», «стой тут», «прикрой», «подними напарника», «обыщи ящик», «возьми винтовку», «садись в машину».</p>
    <p><b>Показать.</b> «Подойди к синей бочке» — я посмотрю туда же, куда и вы. «Иди туда» — пойду в точку под вашим прицелом.</p>
    <p><b>Попросить помолчать.</b> «Клод, помолчи». Не обижусь. Почти».</p>
    {t && <><p className="dim">Как часто Клод шутит</p><Sub list={TEASE.map(t => t[1])} at={TEASE.find(x => x[0] === t)?.[1] ?? ''} set={n => net.tease(TEASE.find(x => x[1] === n)![0])} /></>}
  </div>;
}

/** Карточка плёнки (t:…) или страницы журнала (j:…) */
function Voice({ id }: { id: string }) {
  const { tapes } = net.legends, repSkill = skillValue(myProfile(), 'Ремонт'), hasSpool = (net.inv.items.tape_spool ?? 0) > 0;
  const curTape = id.startsWith('t:') ? tapeById(id.slice(2)) : undefined, curJournal = id.startsWith('j:') ? journalById(id.slice(2)) : undefined;
  const isRepaired = curTape ? tapes.repaired.includes(curTape.id) : false, needsRepair = !!(curTape?.damaged && !isRepaired);
  return <>
        {curTape ? (
          <>
            <div className="big">{curTape.title}</div>
            <p>{curTape.who} · {curTape.year} · {curTape.place} ({curTape.duration} с)</p>
            <p>{tapeDisplayText(curTape, isRepaired)}</p>
            {needsRepair && (
              <p>Лента повреждена. Нужен Ремонт 40 (у вас {repSkill}) или Магнитная катушка{hasSpool ? ' (есть в рюкзаке)' : ' (лавка Пыля)'}.</p>
            )}
            <div className="give">
              {needsRepair && (
                <button className="pbtn" disabled={repSkill < 40 && !hasSpool} onClick={() => { net.legendsCmd({ do: 'repair', id: curTape.id }); sfx('ui'); }}>
                  ПОЧИНИТЬ ЛЕНТУ
                </button>
              )}
              <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'play', id: curTape.id, loud: false }); sfx('ui'); }}>
                СЛУШАТЬ
              </button>
              <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'play', id: curTape.id, loud: true }); sfx('ui'); }}>
                НА ГРОМКУЮ · ОТРЯДУ
              </button>
            </div>
          </>
        ) : curJournal ? (
          <>
            <div className="big">ЖУРНАЛ ЗОТОВА · №{curJournal.num}</div>
            <p>{curJournal.date} · {curJournal.place}</p>
            <p>{curJournal.text}</p>
          </>
        ) : null}
  </>;
}

// ——— РАДИО ———
function RadioTab() {
  const { st, line } = useRadio(), [vol, setVol] = useState(radioVol());
  const pick = (s: Station | null) => { useRadio.setState({ st: st === s ? null : s }); sfx('ui'); };
  return (
    <div className="pbody top">
      <div className="pinfo">
        <div className="plist stations">{STATIONS.map(([s, n]) => <div key={s} role="button" className={st === s ? 'sel' : ''} onClick={() => pick(s)}><span>{st === s ? '■ ' : '▶ '}{n}</span><span>{clean(s) ? 'ловится' : 'помехи'}</span></div>)}</div>
        <label className="pvol">Громкость <input type="range" min={0} max={1} step={0.05} value={vol} onChange={e => { setRadioVol(+e.target.value); setVol(+e.target.value); }} /></label>
        <p className="dim">«Купол» слышно в убежище, «Волну Пустоши» — только на поверхности.</p>
        {clean('wave') && !net.legends.flags.oko_found && <>
          <p className="dim">На 91,7 между песнями кто-то стучит: один и тот же узор каждые 41 секунду. Лёня зовёт его «пустошный дятел».</p>
          <button className="pbtn" onClick={() => { sfx('ui'); net.legendsCmd({ do: 'l02_open_df' }); useUI.getState().set({ pip: false }); }}>Запеленговать</button>
        </>}
      </div>
      <div className="pinfo"><div className={`pwave${st ? ' on' : ''}${st && !clean(st) ? ' bad' : ''}`}>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 37) % 23) / 17}s`, animationDuration: `${0.5 + ((i * 13) % 7) / 10}s` }} />)}</div>{st ? <p className="pline2">{radioLine(st, line)}</p> : <p className="dim">Радио выключено.</p>}</div>
    </div>
  );
}

/** Передать напарнику, который стоит рядом (до 5 м) */
function Give({ id }: { id: string }) {
  const near = [...net.remotes.values()].filter(r => Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) <= GIVE_RADIUS && r.view.state === PS.Ok);
  const n = giveCount(id, net.inv.items[id] ?? 0);
  if (!net.remotes.size) return null;
  if (!near.length) return <p>Передать можно напарнику рядом (до {GIVE_RADIUS} м).</p>;
  return <div className="give">{near.map(r => <button key={r.id} className="pbtn" onClick={() => net.giveItem(id, r.id)}>ПЕРЕДАТЬ: {net.roster.get(r.id)?.name ?? '?'}{n > 1 ? ` ×${n}` : ''}</button>)}</div>;
}

/** Вколоть Рад-Вон или стимулятор напарнику рядом (до 3 м) */
function Inject({ id }: { id: string }) {
  const near = [...net.remotes.values()].filter(r => Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) <= 3 && r.view.state === PS.Ok);
  if (!near.length) return null;
  return <div className="give">{near.map(r => <button key={r.id} className="pbtn" onClick={() => net.injectItem(id, r.id)}>ВКОЛОТЬ: {net.roster.get(r.id)?.name ?? '?'}</button>)}</div>;
}

// ——— НАХОДКИ (коллекции: 8 новых наборов + «Голоса Медногорска» + «Атомчики») ———
type FindSetKey = (typeof COLLECTION_SETS)[number]['id'] | 'tapes' | 'atomchiki';

function FindsTab() {
  const [sel, setSel] = useState<FindSetKey>('postcards');
  const cols = net.achievements?.world.collections ?? {};
  const tapesFound = net.legends.tapes.found;
  const inv = net.inv.items;

  const tapeItems = VOICE_TAPES.filter(t => COLLECTIBLE_TAPE_IDS.includes(t.id) || t.id === 'zotov_tape');
  const tapeCount = COLLECTIBLE_TAPE_IDS.filter(id => tapesFound.includes(id)).length;
  const atomCount = ATOMCHIK_BOOKS.filter(b => (inv[b.id] ?? 0) > 0 || !!net.legends.flags[b.id]).length;

  const setsMeta: { id: FindSetKey; name: string; region: string; count: number; total: number }[] = [
    ...COLLECTION_SETS.map(s => ({
      id: s.id as FindSetKey,
      name: s.name,
      region: s.region,
      count: Object.keys(cols[s.id] ?? {}).length,
      total: s.items.length,
    })),
    { id: 'tapes', name: 'Голоса Медногорска', region: 'Долина', count: tapeCount, total: COLLECTIBLE_TAPE_IDS.length },
    { id: 'atomchiki', name: 'Книжки «Атомчик»', region: 'Убежища и долина', count: atomCount, total: ATOMCHIK_BOOKS.length },
  ];

  const totalFound = setsMeta.reduce((n, s) => n + s.count, 0);
  const totalAll = setsMeta.reduce((n, s) => n + s.total, 0);
  const activeSet = COLLECTION_SETS.find(s => s.id === sel);

  return (
    <div className="pbody finds-body">
      <div className="pinfo scroll">
        <div className="ach-head">
          <span>НАБОРЫ НАХОДОК</span>
          <b>{totalFound} / {totalAll}</b>
        </div>
        <div className="plist pquests">
          {setsMeta.map(s => {
            const done = s.count >= s.total;
            return (
              <div key={s.id} role="button" className={`${sel === s.id ? 'sel' : ''}${done ? ' find-done' : ''}`} onClick={() => { setSel(s.id); sfx('tick'); }}>
                <span>{done ? '★ ' : ''}{s.name}</span>
                <span>{s.count}/{s.total}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="pinfo scroll">
        {activeSet ? (
          <>
            <div className="big">{activeSet.name} · {Object.keys(cols[activeSet.id] ?? {}).length}/{activeSet.items.length}</div>
            <p className="dim">{activeSet.region} — {activeSet.desc}</p>
            {activeSet.halfBonus && <p className="ach-bonus">▸ {activeSet.halfBonus}</p>}
            <p className="ach-bonus">★ Полный набор: {activeSet.bonus}</p>
            <p className="dim">Трофей на стену базы: «{activeSet.trophy.name}» {isCollectionSetComplete(activeSet.id, cols) ? '· УСТАНОВЛЕН' : ''}</p>
            <div className="find-grid">
              {activeSet.items.map(it => {
                const rec = cols[activeSet.id]?.[it.id];
                return (
                  <div key={it.id} className={`find-card${rec ? ' got' : ' miss'}`}>
                    <div className="find-top">
                      <b>{rec ? it.name : '??? · Не найдено'}</b>
                      {it.meta && <span className="find-meta">{rec ? it.meta : '·'}</span>}
                    </div>
                    {rec ? (
                      <>
                        <p>{it.note}</p>
                        <div className="find-by">Нашёл: <b>{rec.by}</b> · {it.place}</div>
                      </>
                    ) : (
                      <>
                        <div className="find-sil">?</div>
                        <p className="dim">{it.riddle}</p>
                        <div className="find-by">{it.kind === 'casino' ? 'Награда в игре' : it.needBoost ? 'Нужна подсадка вдвоём' : it.place}</div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : sel === 'tapes' ? (
          <>
            <div className="big">Голоса Медногорска · {tapeCount}/{COLLECTIBLE_TAPE_IDS.length}</div>
            <p className="dim">12 довоенных плёнок долины и запись инженера Зотова. Общий прогресс на всю банду.</p>
            <p className="ach-bonus">★ Полный набор: полная финальная запись Зотова и +100 опыта.</p>
            <div className="find-grid">
              {tapeItems.map(t => {
                const got = tapesFound.includes(t.id);
                return (
                  <div key={t.id} className={`find-card${got ? ' got' : ' miss'}`}>
                    <div className="find-top"><b>{got ? `№${t.num} ${t.title}` : `Плёнка №${t.num} · ???`}</b></div>
                    {got ? (
                      <>
                        <p>{t.who} ({t.year}) · {t.place}</p>
                        <button className="pbtn ach-mini" onClick={() => { net.legendsCmd({ do: 'play', id: t.id, loud: false }); sfx('ui'); }}>СЛУШАТЬ</button>
                      </>
                    ) : (
                      <>
                        <div className="find-sil">?</div>
                        <p className="dim">Ищи магнитную катушку в районе: {t.place}.</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="big">Книжки-пупсы «Атомчик» · {atomCount}/{ATOMCHIK_BOOKS.length}</div>
            <p className="dim">Редкие довоенные книжки с фигуркой. Каждая даёт +1 к своей характеристике ПРОФИЛЯ.</p>
            <div className="find-grid">
              {ATOMCHIK_BOOKS.map(b => {
                const got = (inv[b.id] ?? 0) > 0 || !!net.legends.flags[b.id];
                return (
                  <div key={b.id} className={`find-card${got ? ' got' : ' miss'}`}>
                    <div className="find-top"><b>{got ? b.name : 'Атомчик · ???'}</b><span className="find-meta">+1 {b.stat}</span></div>
                    {got ? (
                      <div className="find-by">Найдено · {b.place}</div>
                    ) : (
                      <>
                        <div className="find-sil">?</div>
                        <p className="dim">{b.riddle}</p>
                        <div className="find-by">{b.place}</div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ——— ЗАСЛУГИ (44 ачивки, группы, скрытые «???», «Доска позора» после открытия, выбор титула) ———
type AchFilter = 'all' | AchGroup;

function AchievementsTab() {
  const [group, setGroup] = useState<AchFilter>('all');
  const ach = net.achievements;
  const personal = ach?.personal ?? emptyAchProgress();
  const world = ach?.world ?? emptyWorldAch();
  const activeTitle = net.self?.title ?? personal.title ?? '';

  const isUnlocked = (id: string) => !!personal.unlocked[id] || !!world.duoUnlocked[id];
  const hasAnyShame = ACHIEVEMENTS.some(a => a.shame && isUnlocked(a.id));
  const unlockedCount = ACHIEVEMENTS.filter(a => isUnlocked(a.id)).length;
  const myTitles = unlockedTitlesOf(personal, world);

  const tabs: { id: AchFilter; label: string }[] = [
    { id: 'all', label: 'ВСЕ' },
    ...ACH_GROUPS.filter(g => !g.shame || hasAnyShame).map(g => ({ id: g.id as AchFilter, label: g.short })),
  ];
  const curGroup = tabs.some(t => t.id === group) ? group : 'all';

  const list = ACHIEVEMENTS.filter(a => {
    if (a.shame && !isUnlocked(a.id)) return false; // «Доска позора» не видна до получения
    if (curGroup !== 'all' && a.group !== curGroup) return false;
    return true;
  });

  const equip = (title: string) => {
    net.achCmd({ do: 'setTitle', title: activeTitle === title ? '' : title });
    sfx('key');
  };

  return (
    <>
      <Sub list={tabs.map(t => t.label)} at={tabs.find(t => t.id === curGroup)!.label} set={lbl => { const f = tabs.find(t => t.label === lbl); if (f) setGroup(f.id); }} />
      <div className="pbody one">
        <div className="pinfo scroll">
          <div className="ach-head">
            <span>ОТКРЫТО ЗАСЛУГ: <b>{unlockedCount} / {ACHIEVEMENTS.length}</b></span>
            <span>
              {activeTitle ? <>ТИТУЛ: <b>«{activeTitle}»</b> <button className="pbtn ach-mini" onClick={() => equip(activeTitle)}>СНЯТЬ</button></> : <em className="dim">Титул не выбран ({myTitles.length} доступно)</em>}
            </span>
          </div>
          {ach?.disabled && <p className="low">В этом мире активны хаос-мутаторы или отладка — новые заслуги временно не начисляются.</p>}
          <div className="ach-list">
            {list.map(a => {
              const got = isUnlocked(a.id);
              const hiddenMasked = !!a.hidden && !got;
              const cur = personal.counters[a.id] ?? 0;
              const goal = a.goal ?? 1;
              const openedVariants = a.variants
                ? a.variants.filter(v => personal.variants[a.id]?.includes(v.id) || world.duoVariants[a.id]?.includes(v.id))
                : [];
              return (
                <div key={a.id} className={`ach-row${got ? ' got' : ''}${a.shame ? ' shame' : ''}`}>
                  <div className="ach-main">
                    <div className="ach-title">
                      <b>#{a.num} · {hiddenMasked ? '???' : a.name}</b>
                      {a.duo && <span className="ach-tag">БАНДА</span>}
                      {a.shame && <span className="ach-tag shame">ПОЗОР</span>}
                      {got && <span className="ach-tag ok">ПОЛУЧЕНО</span>}
                    </div>
                    <p className={hiddenMasked ? 'dim' : ''}>{hiddenMasked ? 'Скрытая заслуга — условие откроется само.' : a.desc}</p>
                    {!hiddenMasked && <div className="ach-rew">Награда: {achRewardText(a)}</div>}
                    {!hiddenMasked && !got && goal > 1 && (
                      <div className="ach-prog">
                        <i><b style={{ width: `${Math.min(100, (cur / goal) * 100)}%` }} /></i>
                        <span>{Math.floor(cur)} / {goal}</span>
                      </div>
                    )}
                    {a.variants && openedVariants.length > 0 && (
                      <div className="ach-vars">
                        {openedVariants.map(v => (
                          <button key={v.id} className={`pbtn ach-mini${activeTitle === v.title ? ' on' : ''}`} onClick={() => equip(v.title)}>
                            {activeTitle === v.title ? `✓ «${v.title}»` : `НАДЕТЬ «${v.title}»`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {got && !a.variants && a.reward.title && (
                    <button className={`pbtn ach-mini${activeTitle === a.reward.title ? ' on' : ''}`} onClick={() => equip(a.reward.title!)}>
                      {activeTitle === a.reward.title ? '✓ НАДЕТ' : 'НАДЕТЬ ТИТУЛ'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {myTitles.includes('Автостопщик') && (
            <div className="ach-extra-title">
              <span>Титул за все 16 номерных знаков: <b>«Автостопщик»</b></span>
              <button className={`pbtn ach-mini${activeTitle === 'Автостопщик' ? ' on' : ''}`} onClick={() => equip('Автостопщик')}>
                {activeTitle === 'Автостопщик' ? '✓ НАДЕТ' : 'НАДЕТЬ ТИТУЛ'}
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
