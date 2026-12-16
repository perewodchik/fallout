// Браслет «Пульс-3» (Tab): СТАТ, ИНВЕНТАРЬ, ДАННЫЕ, КАРТА, РАДИО, СВЯЗЬ. Экран в корпусе — как в макете (mockups, экран 5).
// PipScreen — сам экран: он же открывается на телефоне (Phone.tsx), поэтому всё берёт из net и ничего не знает о мыши и 3D.
import { useEffect, useState } from 'react';
import { ITEMS, STATS, SKILLS, m00Goal, STAGES, S, CH1_LAST, BACKGROUNDS, PS, GIVE_RADIUS, JOBS, derived, skillValue, xpTotal, PERKS, perkBlock, rankOf, emptyProg, STAT_KEYS, healAmount, canGive, giveCount, weaponOf, WEAPONS, radEffects, radResist, RAD_MAX, clockLabel, clockPhase, LETTERS, VOICE_TAPES, ZOTOV_JOURNALS, COLLECTIBLE_TAPE_IDS, tapeById, journalById, tapeDisplayText, type ItemCat, type KlodTease } from '@db/shared';
import { net } from './net';
import { myProfile, sendProg } from './prog';
import { useHero } from './hero';
import { useUI } from './store';
import { Invite, PhoneLink } from './Invite';
import { ItemIcon } from './icons';
import { PipMan } from './PipMan';
import { PipMap } from './PipMap';
import { STATIONS, useRadio, radioLine, clean, radioVol, setRadioVol, type Station } from './Radio';
import { kb, nativeCode } from './input';
import { objectiveNow, roomTasks } from './MissionHud';
import { canSlot, setSlot, slotOf } from './slots';
import { sfx } from './sfx';

export type Tab = 'stat' | 'inv' | 'data' | 'map' | 'radio' | 'squad';
const TABS: [Tab, string][] = [['stat', 'СТАТ'], ['inv', 'ИНВ'], ['data', 'ДАННЫЕ'], ['map', 'КАРТА'], ['radio', 'РАДИО'], ['squad', 'СВЯЗЬ']];
const CATS: ItemCat[] = ['weapon', 'aid', 'ammo', 'key', 'money', 'part', 'junk'];
const GROUPS: [string, ItemCat[]][] = [['ВСЁ', CATS], ['ОРУЖИЕ', ['weapon', 'ammo']], ['ПОМОЩЬ', ['aid']], ['ВАЖНОЕ', ['key', 'money']], ['ХЛАМ', ['junk', 'part']]];

const TEASE: [KlodTease, string][] = [['quiet', 'ТИХО'], ['normal', 'В МЕРУ'], ['roast', 'ЖГИ']];

export function Bracelet() {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.code === 'Escape') useUI.getState().set({ pip: false }); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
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
    const k = (e: KeyboardEvent) => { const c = nativeCode(e); if (c !== 'KeyQ' && c !== 'KeyE') return; const i = TABS.findIndex(t => t[0] === tab); pick(TABS[(i + (c === 'KeyE' ? 1 : TABS.length - 1)) % TABS.length][0]); };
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
        {tab === 'map' && <PipMap />}
        {tab === 'radio' && <RadioTab />}
        {tab === 'squad' && <Squad phone={phone} />}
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
            <p>{it.desc}</p>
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
            {it.id === 'nade' && <p>Бросок — удерживать G: видно дугу и круг поражения.</p>}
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
  const [sub, setSub] = useState<'ЗАДАНИЯ' | 'ЗАПИСИ' | 'ГОЛОСА' | 'ДЕЛО'>('ЗАДАНИЯ');
  const q = net.quest, st = objectiveNow(), ch2 = q.stage > CH1_LAST, jobs = (q.jobs ?? []).filter(j => j.state !== 'open');
  // глава 1 — стадии 0…CH1_LAST, глава 2 (M02 «Первый свет» и M04 «Ржавый Брод») — остальные
  const list = STAGES.map((s, i) => ({ s, i })).filter(({ i }) => (ch2 ? i > CH1_LAST : i <= CH1_LAST) && i <= q.stage);
  const notes: [string, string][] = [];
  if (net.inv.items.tape1) notes.push(['Кассета Веры №1', '«Если вы это слышите — смотритель солгал. Дверь можно открыть изнутри. Код у него в офисе. Не верьте Хвату… хотя нет. Хвату — верьте. Он просто боится.»']);
  if (q.flags.code && !ch2) notes.push(['Код гермодвери', '«КУПОЛ-67-ВОСХОД».']);
  if (q.hvat === 'surrender') notes.push(['Офицер Хват', 'Отпустил нас. Сказал, что слышал запись Веры.']);
  if (q.flags.tape2) notes.push(['Кассета Веры №2', '«Я иду в Ржавый Брод. Если вы за мной — спросите обо мне на мосту.»']);
  if (q.flags.veraInfo) notes.push(['Вера', 'Была в Ржавом Броде и ушла к радиовышке «Волна». Говорила, что «голос пустоши» поможет найти детали.']);
  if (q.flags.volna_tape) notes.push(['Кассета Веры №4', 'ЖИВИЦА чистит воду и землю, стоит на плотине «Ясное». Не хватает трёх частей: Катализатор у Шиномонтажников, Регулятор в Гранд-Сити, Ядро в Убежище 12. Вера ушла за Ядром.']);
  if (q.flags.volna_reply) notes.push(['Вера на связи', 'Жива. Убежище 12, третий ярус, под присмотром машины по имени Опекун. Просит прийти не одним, а с людьми.']);
  for (const id of net.letters) { const l = LETTERS.find(x => x.id === id); if (l) notes.push([`Письмо · ${l.title}`, l.body]); }
  return (
    <>
      <Sub list={['ЗАДАНИЯ', 'ЗАПИСИ', 'ГОЛОСА', 'ДЕЛО'] as const} at={sub} set={setSub} />
      {sub === 'ГОЛОСА' ? <Voices /> : sub === 'ДЕЛО' ? <CaseFile /> : sub === 'ЗАДАНИЯ' ? <div className="pbody">
        <div className="pinfo scroll">
          <div className="big">{ch2 ? 'Глава 2 · Первый свет' : 'Глава 1 · Побег из Убежища 67'}</div>
          <div className="plist quests">{[...list].reverse().map(({ s, i }) => <div key={s.id} className={i === q.stage && !q.done ? 'sel' : 'past'}><span>{i < q.stage || q.done ? '✓' : '▶'} {s.title}</span></div>)}</div>
        </div>
        <div className="pinfo scroll">
          {q.done ? <p>Глава пройдена. Впереди — пустошь.</p> : <><div className="big">{st.title}</div><p>{st.goal}</p>{q.stage === S.rooms && roomTasks().map(t => <p key={t.id}>{t.done ? '✓' : '·'} {t.text}</p>)}{st.hint && <p className="dim">{st.hint}</p>}</>}
          {jobs.length > 0 && <><div className="big">Заказы</div>{jobs.map(j => { const d = JOBS.find(d => d.id === j.id); return d && <p key={j.id}>{j.state === 'done' ? '✓' : '▶'} <b>{d.title}</b>{j.state === 'active' && <><br />{d.text}</>}</p>; })}</>}
        </div>
      </div> : <div className="pbody one"><div className="pinfo scroll"><p className="dim">День {net.clock.day}, {clockLabel(net.worldTimeNow())} ({clockPhase(net.worldTimeNow())})</p>{!notes.length && <p>Записей пока нет.</p>}{notes.map(([t, x]) => <div key={t} className="pnote"><div className="big">{t}</div><p>{x}</p></div>)}</div></div>}
    </>
  );
}

function Voices() {
  const { tapes } = net.legends;
  const repSkill = skillValue(myProfile(), 'Ремонт');
  const hasSpool = (net.inv.items.tape_spool ?? 0) > 0;
  const foundTapes = VOICE_TAPES.filter(t => tapes.found.includes(t.id));
  const foundJournals = ZOTOV_JOURNALS.filter(j => tapes.journals.includes(j.id));
  const colCount = COLLECTIBLE_TAPE_IDS.filter(id => tapes.found.includes(id)).length;
  const defaultSel = foundTapes[0] ? `t:${foundTapes[0].id}` : foundJournals[0] ? `j:${foundJournals[0].id}` : '';
  const [sel, setSel] = useState(defaultSel);
  const activeSel = (sel.startsWith('t:') && tapes.found.includes(sel.slice(2))) || (sel.startsWith('j:') && tapes.journals.includes(sel.slice(2))) ? sel : defaultSel;
  const curTape = activeSel.startsWith('t:') ? tapeById(activeSel.slice(2)) : undefined;
  const curJournal = activeSel.startsWith('j:') ? journalById(activeSel.slice(2)) : undefined;
  const isRepaired = curTape ? tapes.repaired.includes(curTape.id) : false;
  const needsRepair = !!(curTape?.damaged && !isRepaired);

  return (
    <div className="pbody">
      <div className="pinfo scroll">
        <div className="big">ГОЛОСА МЕДНОГОРСКА · {colCount} / 12</div>
        {!foundTapes.length && !foundJournals.length && (
          <p>Плёнок пока нет. Ищите довоенные кассеты и записи журнала Зотова по долине и в посёлке «Изделие».</p>
        )}
        <div className="plist">
          {foundTapes.length > 0 && (
            <div className="grp">
              <em>МАГНИТНЫЕ ПЛЁНКИ</em>
              {foundTapes.map(t => {
                const dmg = t.damaged && !tapes.repaired.includes(t.id);
                const heard = tapes.listened.includes(t.id);
                return (
                  <div key={t.id} className={activeSel === `t:${t.id}` ? 'sel' : ''} onClick={() => { setSel(`t:${t.id}`); sfx('tick'); }}>
                    <span>{dmg ? '! ' : heard ? '▶ ' : '● '}{t.num >= 1 && t.num <= 12 ? `№${t.num} ` : ''}{t.title}</span>
                    <span>{t.year}</span>
                  </div>
                );
              })}
            </div>
          )}
          {foundJournals.length > 0 && (
            <div className="grp">
              <em>ЖУРНАЛ ГОРДЕЯ ЗОТОВА ({foundJournals.length}/5)</em>
              {foundJournals.map(j => (
                <div key={j.id} className={activeSel === `j:${j.id}` ? 'sel' : ''} onClick={() => { setSel(`j:${j.id}`); sfx('tick'); }}>
                  <span>№{j.num} · {j.title}</span>
                  <span>{j.date.split(' ')[0]}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="pinfo scroll">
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
        ) : (
          <>
            <div className="big">ПРОИГРЫВАТЕЛЬ</div>
            <p>Соберите все 12 голосов Медногорска, чтобы услышать полную финальную запись Гордея Зотова.</p>
          </>
        )}
      </div>
    </div>
  );
}

function CaseFile() {
  const cases = net.legends.cases;
  const [sel, setSel] = useState(cases[0]?.id ?? '');
  const cur = cases.find(c => c.id === sel) ?? cases[0];
  const KIND: Record<string, string> = { clue: 'УЛИКА', witness: 'СВИДЕТЕЛЬ', manual: 'СХЕМА', note: 'ЗАМЕТКА' };
  return (
    <div className="pbody">
      <div className="pinfo scroll">
        <div className="big">ДЕЛО</div>
        {!cases.length && <p>Активных дел и инструкций нет. Улики, показания и технические схемы появятся здесь по ходу заданий.</p>}
        {cases.length > 0 && (
          <div className="plist">
            {cases.map(c => (
              <div key={c.id} className={cur?.id === c.id ? 'sel' : ''} onClick={() => setSel(c.id)}>
                <span>{c.title}</span><span>{KIND[c.kind] ?? 'ЗАПИСЬ'}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="pinfo scroll">
        <div className="big">{cur ? cur.title : 'МАТЕРИАЛЫ'}</div>
        {cur ? (<><p>{cur.body}</p>{cur.meta && <p>{cur.meta}</p>}</>) : <p>В дуэте схемы и показания иногда делятся между напарниками — сверяйтесь голосом или в чате.</p>}
      </div>
    </div>
  );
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
      </div>
      <div className="pinfo"><div className={`pwave${st ? ' on' : ''}${st && !clean(st) ? ' bad' : ''}`}>{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ animationDelay: `${-((i * 37) % 23) / 17}s`, animationDuration: `${0.5 + ((i * 13) % 7) / 10}s` }} />)}</div>{st ? <p className="pline2">{radioLine(st, line)}</p> : <p className="dim">Радио выключено.</p>}</div>
    </div>
  );
}

// ——— СВЯЗЬ: отряд, телефон, приглашение, разговор с Клодом ———
function Squad({ phone }: { phone: boolean }) {
  const [sub, setSub] = useState<'ОТРЯД' | 'ТЕЛЕФОН' | 'ПРИГЛАСИТЬ'>('ОТРЯД'), [text, setText] = useState(''), [sent, setSent] = useState('');
  const say = () => { const t = text.trim(); if (!t) return; net.chat(t, true); setText(''); setSent(t); setTimeout(() => setSent(''), 2500); };
  return (
    <>
      <Sub list={phone ? ['ОТРЯД', 'ПРИГЛАСИТЬ'] as const : ['ОТРЯД', 'ТЕЛЕФОН', 'ПРИГЛАСИТЬ'] as const} at={sub} set={setSub as (t: string) => void} />
      {sub === 'ТЕЛЕФОН' ? <div className="pbody one"><PhoneLink /></div> : sub === 'ПРИГЛАСИТЬ' ? <div className="pbody one"><div className="pinfo"><div className="pinvite"><Invite urls={net.hello?.urls} code={net.hello?.code} /></div></div></div> :
        <div className="pbody">
          <div className="pinfo scroll">{[...net.roster.values()].map(p => {
            const self = p.id === net.id, v = self ? net.vitals : net.remotes.get(p.id)?.view, hp = v?.hp ?? 1, st = v?.state ?? 0;
            return <Bar key={p.id} name={`${p.name}${self ? ' (вы)' : ''} · ур. ${p.level}${p.phone ? ' · телефон' : ''}`} k={hp} text={st === PS.Ok ? `${Math.round(hp * 100)}%` : st === PS.Down ? 'РАНЕН' : 'ВЫБЫЛ'} bad={st !== PS.Ok || hp < 0.35} />;
          })}<p className="dim">Проверки в диалогах берутся у лучшего из вас рядом: разные навыки выгоднее одинаковых.</p></div>
          <div className="pinfo">
            <div className="big">{net.klodState ? 'Клод на связи' : 'Слово отряду'}</div>
            <p className="dim">{net.klodState ? 'Напишите ему — ответит голосом в игре.' : 'Сообщение увидят все, кто в отряде.'}</p>
            <form className="psay" onSubmit={e => { e.preventDefault(); say(); }}><input value={text} maxLength={160} placeholder={net.klodState ? 'Клод, прикрой меня' : 'Встречаемся у лифта'} aria-label="Сообщение" onChange={e => setText(e.target.value)} onKeyDown={e => e.stopPropagation()} /><button className="pbtn">СКАЗАТЬ</button></form>
            {sent && <p>Отправлено: «{sent}»</p>}
            {net.klodState && <><div className="big">Подколки</div><Sub list={TEASE.map(t => t[1])} at={TEASE.find(t => t[0] === net.klodState!.tease)?.[1] ?? ''} set={n => net.tease(TEASE.find(t => t[1] === n)![0])} /><p className="dim">Можно и словами: «Клод, помолчи», «жги», «подколи напарника», «разыграй», «расскажи анекдот».</p></>}
          </div>
        </div>}
    </>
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
