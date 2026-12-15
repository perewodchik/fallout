// Браслет «Пульс-3» (Tab): СТАТ, ИНВЕНТАРЬ, ДАННЫЕ, ОТРЯД. Янтарный ЭЛТ-экран в корпусе — как в макете (mockups, экран 5).
import { useEffect, useState } from 'react';
import { ITEMS, CAT_NAMES, STATS, SKILLS, STAGES, CH1_LAST, BACKGROUNDS, PS, GIVE_RADIUS, derived, skillValue, xpTotal, healAmount, canGive, giveCount, WEAPONS, radEffects, radResist, RAD_MAX, clockLabel, clockPhase, LETTERS, VOICE_TAPES, ZOTOV_JOURNALS, COLLECTIBLE_TAPE_IDS, tapeById, journalById, tapeDisplayText, type ItemCat } from '@db/shared';
import { net } from './net';
import { useHero } from './hero';
import { useUI } from './store';
import { Invite } from './Invite';
import { canSlot, setSlot, slotOf } from './slots';
import { sfx } from './sfx';

type Tab = 'stat' | 'inv' | 'data' | 'voices' | 'case' | 'squad';
const TABS: [Tab, string][] = [['stat', 'СТАТ'], ['inv', 'ИНВЕНТАРЬ'], ['data', 'ДАННЫЕ'], ['voices', 'ГОЛОСА'], ['case', 'ДЕЛО'], ['squad', 'ОТРЯД']];
const CATS: ItemCat[] = ['weapon', 'aid', 'ammo', 'key', 'money', 'part', 'junk'];

export function Bracelet() {
  const [tab, setTab] = useState<Tab>((localStorage.getItem('db.pipTab') as Tab) || 'inv');
  const [, force] = useState(0);
  useEffect(() => { const t = setInterval(() => force(n => n + 1), 200); return () => clearInterval(t); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.code === 'KeyQ' || e.code === 'KeyE') { const i = TABS.findIndex(t => t[0] === tab), j = (i + (e.code === 'KeyE' ? 1 : TABS.length - 1)) % TABS.length; pick(TABS[j][0]); }
      if (e.code === 'Escape') useUI.getState().set({ pip: false });
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const pick = (t: Tab) => { setTab(t); localStorage.setItem('db.pipTab', t); };
  const me = net.self, glitch = net.vitals.rads >= 400;
  return (
    <div className="pipwrap">
      <div className="pip">
        <div className="bezel">
          <div className={`crt${glitch ? ' rad-glitch' : ''}`}>
            <div className="ptabs">{TABS.map(([t, n]) => <span key={t} className={tab === t ? 'on' : ''} onClick={() => pick(t)}>{n}</span>)}</div>
            {tab === 'stat' && <Stat />}
            {tab === 'inv' && <Inventory />}
            {tab === 'data' && <Data />}
            {tab === 'voices' && <Voices />}
            {tab === 'case' && <CaseFile />}
            {tab === 'squad' && <Squad />}
            <div className="pfoot"><span>{me?.name ?? ''} · УР. {me?.level ?? 1}</span><span>ХП {Math.round(net.vitals.hp * (me?.maxHp ?? 0))}/{me?.maxHp}</span>
              <span>ВЕС {net.inv.weight}/{net.inv.limit} КГ</span><span>{net.quest.stage > CH1_LAST ? `КРЫШКИ ${net.inv.items.caps ?? 0}` : `ТАЛОНЫ ${net.inv.items.talons ?? 0}`}</span><span>Д{net.clock.day} {clockLabel(net.worldTimeNow())}</span><span>[Q] [E] РАЗДЕЛ  [TAB] ЗАКРЫТЬ</span></div>
          </div>
          <div className="knobs"><i /><i /><i /></div>
          <div className="brand">«КУПОЛ-СТРОЙ» · ПУЛЬС-3</div>
        </div>
      </div>
    </div>
  );
}

function Stat() {
  const p = useHero(s => s.profile), me = net.self, d = derived(p);
  const lvl = me?.level ?? 1, xp = me?.xp ?? 0;
  const rads = net.vitals.rads, re = radEffects(rads), res = Math.round(radResist(p, { shield: net.vitals.radShield, ribbon: (net.inv.items.silence_ribbon ?? 0) > 0, robe: (net.inv.items.light_robe ?? 0) > 0 }) * 100);
  const pen: string[] = [];
  if (re.maxHpMul < 1) pen.push(`−${Math.round((1 - re.maxHpMul) * 100)}% макс. ХП`);
  for (const [k, v] of Object.entries(re.special)) if (v) pen.push(`${v} ${k}`);
  if (re.sprintCap) pen.push('бег не дольше 3 с');
  return (
    <div className="pbody">
      <div className="pinfo">
        <div className="big">ПРОФИЛЬ</div>
        <table><tbody>{STATS.map(([k, n]) => <tr key={k}><td>{k} · {n}</td><td>{p.stats[k]}{re.special[k] ? ` (${re.special[k]})` : ''}</td></tr>)}</tbody></table>
        <p>Уровень {lvl} · опыт {xp - xpTotal(lvl)} / {xpTotal(lvl + 1) - xpTotal(lvl)}</p>
        <table><tbody>
          <tr><td>Здоровье</td><td>{Math.round(d.hp * re.maxHpMul)}{re.maxHpMul < 1 ? ` / ${d.hp}` : ''}</td></tr><tr><td>Очки действия (Пульс)</td><td>{d.ap}</td></tr>
          <tr><td>Переносимый вес</td><td>{d.carry} кг</td></tr><tr><td>Крит</td><td>{d.crit}%</td></tr>
          <tr><td>Радиация</td><td>{rads} / {RAD_MAX} (защита {res}%{net.vitals.radShield ? ', Щит' : ''})</td></tr>
        </tbody></table>
        {pen.length > 0 && <p>☢ Штрафы: {pen.join(', ')} (Рад-Вон / Бинт)</p>}
      </div>
      <div className="pinfo">
        <div className="big">НАВЫКИ</div>
        <div className="plist">{SKILLS.map(([n]) => <div key={n} className={p.tags.includes(n) ? 'tag' : ''}><span>{p.tags.includes(n) ? '★ ' : ''}{n}</span><span>{skillValue(p, n)}</span></div>)}</div>
        <p>Предыстория: {BACKGROUNDS[p.bg][0]} — {BACKGROUNDS[p.bg][1]}</p>
      </div>
    </div>
  );
}

function Inventory() {
  const inv = net.inv.items, med = skillValue(useHero.getState().profile, 'Медицина');
  const ids = Object.keys(inv).filter(id => ITEMS[id] && inv[id] > 0).sort((a, b) => CATS.indexOf(ITEMS[a].cat) - CATS.indexOf(ITEMS[b].cat) || ITEMS[a].name.localeCompare(ITEMS[b].name));
  const [sel, setSel] = useState(ids[0] ?? '');
  const it = ITEMS[sel] && inv[sel] ? ITEMS[sel] : ITEMS[ids[0]];
  const ok = net.vitals.state === PS.Ok;
  const [, upd] = useState(0);
  useEffect(() => {   // стрелки — выбор, цифра — быстрый слот, Enter — применить
    const k = (e: KeyboardEvent) => {
      const cur = ids.includes(sel) ? sel : ids[0], i = ids.indexOf(cur); if (!cur) return;
      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { e.preventDefault(); setSel(ids[(i + (e.code === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length]); sfx('tick'); }
      if (e.code === 'Enter') { if (ITEMS[cur].heal || ITEMS[cur].radShield || ITEMS[cur].radCure || cur === 'camp_kit') net.useItem(cur); else if (WEAPONS[cur]) net.weapon(cur); }
      const d = /^Digit([1-8])$/.exec(e.code); if (d && canSlot(cur)) { setSlot(+d[1], cur); sfx('ui'); upd(n => n + 1); }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="pbody wide">
      <div className="plist inv">
        {CATS.map(c => { const list = ids.filter(id => ITEMS[id].cat === c); if (!list.length) return null; return (
          <div key={c} className="grp"><em>{CAT_NAMES[c]}</em>{list.map(id => (
            <div key={id} className={it?.id === id ? 'sel' : ''} onClick={() => setSel(id)} onDoubleClick={() => (ITEMS[id].heal || ITEMS[id].radShield || ITEMS[id].radCure || id === 'camp_kit') ? net.useItem(id) : WEAPONS[id] && net.weapon(id)}>
              <span>{ITEMS[id].name}{id === net.vitals.weapon ? ' (в руках)' : ''}{slotOf(id) ? <span className="slot">[{slotOf(id)}]</span> : null}</span><span>{inv[id]}</span></div>))}</div>); })}
        {!ids.length && <div>Пусто. Обыщите шкафчики и охрану.</div>}
      </div>
      {it && (
        <div className="pinfo">
          <div className="big">{it.name}</div>
          <p>{it.desc}</p>
          <table><tbody>
            <tr><td>Количество</td><td>{inv[it.id]}</td></tr>
            <tr><td>Вес</td><td>{it.w ? `${it.w} кг` : '—'}</td></tr>
            <tr><td>Цена</td><td>{it.price || '—'}</td></tr>
            {WEAPONS[it.id] && (() => { const w = WEAPONS[it.id]; return <>
              <tr><td>Урон</td><td>{w.pellets ? `${w.dmg} × ${w.pellets} дробин` : w.dmg}</td></tr>
              <tr><td>Темп</td><td>{w.rate} выстр./с{w.auto ? ', автомат' : ''}</td></tr>
              <tr><td>Магазин</td><td>{w.mag} · {ITEMS[w.ammo]?.name}</td></tr>
              <tr><td>Дальность</td><td>{w.falloff} м полный урон, до {w.range} м</td></tr>
            </>; })()}
            {it.heal && <tr><td>Лечение</td><td>+{healAmount(it, med)} ХП{it.id === 'stim' ? ` (Медицина ${med})` : ''}</td></tr>}
            {it.rads && <tr><td>Радиация</td><td>+{it.rads} рад</td></tr>}
            {it.radCure && <tr><td>Выводит</td><td>−{it.radCure} рад за {it.radCureTime ?? 10} с</td></tr>}
            {it.radShield && <tr><td>Защита</td><td>+40% от радиации ({Math.round(it.radShield / 60)} мин)</td></tr>}
          </tbody></table>
          {(it.heal || it.radShield || it.radCure || it.id === 'camp_kit') && <button className="pbtn" disabled={!ok} onClick={() => net.useItem(it.id)}>[{it.id === 'camp_kit' ? 'РАЗВЕСТИ КОСТЁР' : 'ИСПОЛЬЗОВАТЬ'}]</button>}
          {(it.id === 'radaway' || it.id === 'stim') && <Inject id={it.id} />}
          {WEAPONS[it.id] && <button className="pbtn" disabled={!ok || net.vitals.weapon === it.id} onClick={() => net.weapon(it.id)}>[ВЗЯТЬ В РУКИ]</button>}
          {it.id === 'nade' && <p>Бросок — удерживать G (дуга и круг поражения).</p>}
          {canSlot(it.id) && <p>Быстрый слот: нажмите цифру 1–8.</p>}
          {canGive(it.id) && <Give id={it.id} />}
        </div>
      )}
    </div>
  );
}

function Data() {
  const q = net.quest, st = STAGES[Math.min(q.stage, STAGES.length - 1)], ch2 = q.stage > CH1_LAST;
  // глава 1 — стадии 0…CH1_LAST, глава 2 (M02 «Первый свет» и M04 «Ржавый Брод») — остальные
  const list = STAGES.map((s, i) => ({ s, i })).filter(({ i }) => ch2 ? i > CH1_LAST : i <= CH1_LAST);
  return (
    <div className="pbody">
      <div className="pinfo">
        <div className="big">{ch2 ? 'ГЛАВА 2 · ПЕРВЫЙ СВЕТ · РЖАВЫЙ БРОД' : 'M01 · ПОБЕГ ИЗ УБЕЖИЩА 67'}</div>
        <div className="plist">{list.map(({ s, i }) => <div key={s.id} className={i === q.stage ? 'sel' : ''}><span>{i < q.stage || q.done ? '☑' : i === q.stage ? '▶' : '☐'} {s.title}</span></div>)}</div>
        {!q.done && <p>{st.goal}</p>}
        {!q.done && st.hint && <p>{st.hint}</p>}
        {q.done && <p>Глава пройдена. Впереди — пустошь.</p>}
      </div>
      <div className="pinfo">
        <div className="big">ЗАПИСИ · ДЕНЬ {net.clock.day}, {clockLabel(net.worldTimeNow())} ({clockPhase(net.worldTimeNow())})</div>
        {!net.inv.items.tape1 && !q.flags.tape2 && !net.letters.length && <p>Нет записей.</p>}
        {!!net.inv.items.tape1 && <p>КАССЕТА ВЕРЫ №1: «Если вы это слышите — смотритель солгал. Дверь можно открыть изнутри. Код у него в офисе. Не верьте Хвату… хотя нет. Хвату — верьте. Он просто боится.»</p>}
        {q.flags.code && !ch2 && <p>КОД ГЕРМОДВЕРИ: «КУПОЛ-67-ВОСХОД».</p>}
        {q.hvat === 'surrender' && <p>ХВАТ: отпустил нас. Сказал, что слышал запись Веры.</p>}
        {q.flags.tape2 && <p>КАССЕТА ВЕРЫ №2: «Я иду в Ржавый Брод. Если вы за мной — спросите обо мне на мосту.»</p>}
        {q.flags.veraInfo && <p>ВЕРА: была в Ржавом Броде и ушла к радиовышке «Волна». Шериф, мэр и бармен знают больше — им нужна помощь.</p>}
        {net.letters.map(id => { const l = LETTERS.find(x => x.id === id); return l ? <p key={id}>ПИСЬМО · {l.title.toUpperCase()}: {l.body}</p> : null; })}
      </div>
    </div>
  );
}

function Voices() {
  const { tapes } = net.legends;
  const repSkill = skillValue(useHero.getState().profile, 'Ремонт');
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
      <div className="pinfo">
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
                    <span>{dmg ? '⚠ ' : heard ? '▶ ' : '● '}{t.num >= 1 && t.num <= 12 ? `№${t.num} ` : ''}{t.title}</span>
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
      <div className="pinfo">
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
                  [ПОЧИНИТЬ ЛЕНТУ]
                </button>
              )}
              <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'play', id: curTape.id, loud: false }); sfx('ui'); }}>
                [СЛУШАТЬ]
              </button>
              <button className="pbtn" onClick={() => { net.legendsCmd({ do: 'play', id: curTape.id, loud: true }); sfx('ui'); }}>
                [НА ГРОМКУЮ · ОТРЯДУ]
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
      <div className="pinfo">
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
      <div className="pinfo">
        <div className="big">{cur ? cur.title : 'МАТЕРИАЛЫ'}</div>
        {cur ? (<><p>{cur.body}</p>{cur.meta && <p>{cur.meta}</p>}</>) : <p>В дуэте схемы и показания иногда делятся между напарниками — сверяйтесь голосом или в чате.</p>}
      </div>
    </div>
  );
}

function Squad() {
  return (
    <div className="pbody">
      <div className="pinfo">
        <div className="big">ОТРЯД</div>
        <table><tbody>{[...net.roster.values()].map(p => {
          const self = p.id === net.id, v = self ? net.vitals : net.remotes.get(p.id)?.view;
          const state = self ? net.vitals.state : (v as any)?.state ?? 0;
          return <tr key={p.id}><td>{p.name}{self ? ' (вы)' : ''} · ур. {p.level}</td><td>{state === PS.Ok ? `ХП ${Math.round(((v as any)?.hp ?? 1) * 100)}%` : state === PS.Down ? 'РАНЕН' : 'ВЫБЫЛ'}</td></tr>;
        })}</tbody></table>
        <p>Проверки в диалогах берутся у лучшего из вас рядом — разные навыки выгоднее одинаковых.</p>
      </div>
      <div className="pinfo">
        <div className="big">ПРИГЛАСИТЬ</div>
        <div className="pinvite"><Invite urls={net.hello?.urls} code={net.hello?.code} /></div>
      </div>
    </div>
  );
}

/** Передать напарнику, который стоит рядом (до 5 м) */
function Give({ id }: { id: string }) {
  const near = [...net.remotes.values()].filter(r => Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) <= GIVE_RADIUS && r.view.state === PS.Ok);
  const n = giveCount(id, net.inv.items[id] ?? 0);
  if (!net.remotes.size) return null;
  if (!near.length) return <p>Передать можно напарнику рядом (до {GIVE_RADIUS} м).</p>;
  return <div className="give">{near.map(r => <button key={r.id} className="pbtn" onClick={() => net.giveItem(id, r.id)}>[ПЕРЕДАТЬ: {net.roster.get(r.id)?.name ?? '?'}{n > 1 ? ` ×${n}` : ''}]</button>)}</div>;
}
/** Вколоть Рад-Вон или стимулятор напарнику рядом (до 3 м) */
function Inject({ id }: { id: string }) {
  const near = [...net.remotes.values()].filter(r => Math.hypot(r.view.x - net.me.x, r.view.z - net.me.z) <= 3 && r.view.state === PS.Ok);
  if (!near.length) return null;
  return <div className="give">{near.map(r => <button key={r.id} className="pbtn" onClick={() => net.injectItem(id, r.id)}>[ВКОЛОТЬ: {net.roster.get(r.id)?.name ?? '?'}]</button>)}</div>;
}
