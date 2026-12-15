// Экраны Поста № 3 «Элеватор». Правило одно: у каждого места свой экран и одно дело на нём.
// Сверху — что это и зачем, ниже — что делать сейчас, у каждой кнопки сразу видно, чего она стоит и почему закрыта.
// Обзор всех дел — доска у ворот (вкладка 'board'). Логика на сервере: apps/server/src/legends/Union.ts
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { clockLabel, skillValue, type Look } from '@db/shared';
import {
  ELEVATOR, UNION_CASES, UNION_LAWS, YURKO_HIDEOUT, GRECHKO_HOMESTEAD,
  R01_CANDIDATES, R01_CONCERNS, R01_CONFIG, R01_DECREES, R01_GROUPS, R02_CONFIG, R02_HEIST_ROLES, R02_RUMORS,
  R04_STAKES, R05_CONFIG, R06_CONFIG, R06_TRAVELERS, R07_CLAUSES, R07_DELEGATIONS,
  convertBondsToCaps, convertCapsToBonds,
  type R01CandidateId, type R01Concern, type R01VoterGroup, type UnionTab, type UnionView,
} from '../../../packages/shared/src/legends/union.ts';
import { net } from './net';
import { sfx } from './sfx';
import { useHero } from './hero';
import { useCharacter } from './char/useCharacter';

type Cmd = (m: Record<string, unknown>) => void;
interface P { v: UnionView; cmd: Cmd; go: (t: UnionTab) => void }

// ——— общие детали ———
const have = (id: string) => net.inv.items[id] ?? 0;
const skill = (n: Parameters<typeof skillValue>[1]) => skillValue(useHero.getState().profile, n);
const distTo = (x: number, z: number) => Math.hypot(net.me.x - x, net.me.z - z);
/** «120 м на северо-восток»: север — это −z */
function way(x: number, z: number) {
  const d = distTo(x, z); if (d < 6) return 'вы на месте';
  const a = Math.round(Math.atan2(x - net.me.x, -(z - net.me.z)) / (Math.PI / 4));
  return `${Math.round(d)} м на ${['север', 'северо-восток', 'восток', 'юго-восток', 'юг', 'юго-запад', 'запад', 'северо-запад'][(a + 8) % 8]}`;
}
/** Кнопка действия: что сделать, чем обернётся и, если нельзя, — почему */
export function Act({ t, sub, no, on, main, warn }: { t: string; sub?: ReactNode; no?: string | false | null; on: () => void; main?: boolean; warn?: boolean }) {
  return <button className={`unact${main ? ' main' : ''}${warn ? ' warn' : ''}`} disabled={!!no} onClick={on}><b>{t}</b>{(no || sub) && <span>{no || sub}</span>}</button>;
}
export const Intro = ({ children }: { children: ReactNode }) => <p className="unintro">{children}</p>;
export const Card = ({ t, right, children }: { t?: string; right?: ReactNode; children: ReactNode }) => <section className="uncard">{t && <h4>{t}{right && <em>{right}</em>}</h4>}{children}</section>;
const Bar = ({ v, max = 100 }: { v: number; max?: number }) => <i className="unbar"><i style={{ width: `${Math.max(0, Math.min(100, v / max * 100))}%` }} /></i>;

// ——— доска дел ———
function Board({ v, go }: P) {
  const st: Partial<Record<UnionTab, [string, string]>> = {
    kpp: v.r06.done ? ['finished', 'Закончено'] : v.r06.active ? ['on', `Путник ${v.r06.travelerIndex + 1} из ${R06_TRAVELERS.length}`] : ['', 'Можно начать'],
    elections: v.r01.done ? ['finished', 'Закончено'] : v.r01.active ? ['on', `Осталось дней: ${v.r01.daysLeft}`] : ['', 'Можно начать'],
    exchange: net.legends.flags.r02_outcome ? ['finished', 'Закончено'] : ['', `1 облигация = ${v.bondRate.toFixed(2)} крышки`],
    walker: v.r03.done ? ['finished', 'Закончено'] : v.r03.active ? ['on', `Следов найдено: ${v.r03.inspectedCount} из 3`] : ['', 'Можно начать'],
    boundary: v.r04.done ? ['finished', 'Закончено'] : v.r04.active ? ['on', `Столбов: ${v.r04.stakesDone.length} из ${R04_STAKES.length}`] : ['', 'Можно начать'],
    diary: v.r05.done ? ['finished', 'Закончено'] : ['', `Расшифровано: ${v.r05.decoded.solvedCount} из ${v.r05.decoded.total}`],
    treaty: v.r07.done ? ['finished', 'Закончено'] : v.r07.active ? ['on', `Осталось дней: ${v.r07.daysLeft}`] : ['', 'Можно начать'],
  };
  return <>
    <Intro>Пост № 3 — город в старом зернохранилище. Здесь правит Союз Южных Общин: он кормит людей хлебом, а взамен хочет воду долины. Чем это кончится, решают семь дел. Начать можно с любого.</Intro>
    <div className="uncases">{UNION_CASES.map(c => {
      const s = st[c.tab] ?? ['', ''], here = distTo(c.at[0], c.at[1]) < 8;
      return <div key={c.tab} className={`uncase ${s[0]}`}>
        <h4>{c.title}<em>{s[1]}</em></h4><p>{c.why}</p>
        <dl><dt>Куда</dt><dd>{c.who}: {way(c.at[0], c.at[1])}</dd><dt>Что даст</dt><dd>{c.gain}</dd></dl>
        {here && <Act t="Открыть" on={() => go(c.tab)} />}
      </div>;
    })}</div>
    <Card t="Что ещё есть в городе"><ul className="unlist">
      <li><b>Фотобудка</b> у ворот: бесплатный пропуск и снимок на память.</li>
      <li><b>Зерновой лифт</b> у пятой башни: 15 облигаций за мешок, четыре мешка в день.</li>
      <li><b>Рынок «Две цены»</b>: берут и крышки, и облигации. В башнях — только облигации.</li>
      <li><b>Хранилище казначейства</b>: закрыто. Официально.</li>
    </ul></Card>
  </>;
}

// ——— ворота ———
const until = (d: number) => d <= 0 ? 'до вчерашнего дня' : d >= 99 ? 'бессрочный' : `до дня ${d}`;
/** Фото в паспорте: лицо рисуется по приметам путника */
function Mug({ id, sex, age }: { id: string; sex: 'm' | 'f'; age: number }) {
  const h = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) >>> 0, skin = ['#d8b08c', '#c69678', '#e0bf9f', '#b5835f'][h % 4], hair = age > 45 ? '#b9b2a4' : ['#3a2a20', '#6a4526', '#241d18', '#8a6a3e'][(h >> 3) % 4], kid = age < 18;
  return <svg className="unmug" viewBox="0 0 60 72"><rect width="60" height="72" fill="#8f9a8c" /><path d={`M6 72c2-16 12-20 24-20s22 4 24 20z`} fill={['#5b5344', '#4d5a4c', '#6a4f3c'][h % 3]} /><rect x="25" y="42" width="10" height="12" fill={skin} />
    {sex === 'f' && <path d="M14 30c0-20 32-20 32 0l2 22H12z" fill={hair} />}<ellipse cx="30" cy={kid ? 34 : 32} rx={kid ? 12 : 13} ry={kid ? 14 : 16} fill={skin} /><path d={sex === 'f' ? 'M16 30c2-16 26-16 28 0-8-8-20-8-28 0z' : 'M16 28c0-16 28-16 28 0-6-6-22-6-28 0z'} fill={hair} />
    <g fill="#2b2420"><circle cx="25" cy="33" r="1.6" /><circle cx="35" cy="33" r="1.6" /></g>{sex === 'm' && age > 30 && <path d="M20 38c2 12 18 12 20 0-3 5-17 5-20 0z" fill={hair} />}<path d="M26 42q4 2 8 0" stroke="#7a4636" strokeWidth="1.4" fill="none" /></svg>;
}
function Kpp({ v, cmd }: P) {
  const r = v.r06, t = r.traveler, guide = r.myRole === 'guide', inspector = !guide;
  if (r.done) return <><Intro>Смена закончена.</Intro>{r.last && <Verdict v={v} />}<Card t={r.outcome === 'draft_sabotaged' ? 'Призыв сорван' : r.outcome === 'draft_cancelled' ? 'Призыв отменён указом' : 'Призыв прошёл'}>
    <p>{r.outcome === 'draft_sabotaged' ? `На волю ушло человек: ${r.escapedRefugees}. Гарнизон ослаблен, беженцы вас не забудут.` : r.outcome === 'draft_cancelled' ? 'Новый комендант отменил призыв. Очередь у ворот разошлась сама.' : 'Капитан Гуменюк доволен: 300 облигаций и пропуск офицера уже у вас.'}</p><p>Верных решений: {r.score}. Выговоров: {r.warnings}.</p></Card></>;
  if (!r.active || !t) return <>
    <Intro>У ворот очередь из пяти путников. Вы сидите за столом и решаете, кто войдёт в город.</Intro>
    <Card t="Как это работает"><ol className="unlist"><li>Сверьте бумаги путника с указом дня.</li><li>Если сомневаетесь, осмотрите телегу: в ней бывает тайник.</li><li>Скажите «Проходи» или «Стоять».</li></ol>
      <p>За каждое верное решение — {R06_CONFIG.inspectorPayPerCase} облигаций. Но среди путников есть те, кого по уставу надо задержать, а по совести пропустить. Чем кончится призыв, зависит от вас.</p></Card>
    <div className="unacts"><Act main t="Сесть за стол" sub="Вы инспектор: проверяете и решаете" on={() => cmd({ do: 'r06_start', role: 'inspector' })} />
      {net.roster.size > 1 && <Act t="Встать на сторону беженцев" sub="Вы проводник: готовите бумаги и отвлекаете постового, пока напарник сидит за столом" on={() => cmd({ do: 'r06_start', role: 'guide' })} />}</div>
  </>;
  const rule = r.rule, day = net.clock.day, canForge = have('commissar_stamp') > 0 || Math.max(skill('Наука'), skill('Ремонт')) >= 45;
  return <>
    <div className="unsteps">{R06_TRAVELERS.map((x, i) => <i key={x.id} className={i < r.travelerIndex ? 'finished' : i === r.travelerIndex ? 'on' : ''}>{i + 1}</i>)}<span>Верно: {r.score} · Выговоров: {r.warnings}</span></div>
    {r.last && <Verdict v={v} />}
    <div className="unkpp">
      <div className="unpass"><header>СОЮЗ ЮЖНЫХ ОБЩИН<b>{t.docType}</b></header>
        <Mug id={t.id} sex={t.sex} age={t.age} />
        <dl><dt>Имя</dt><dd>{t.name}</dd><dt>Пол, возраст</dt><dd>{t.sex === 'm' ? 'мужчина' : 'женщина'}, {t.age}</dd><dt>Откуда</dt><dd>{t.origin}</dd><dt>Действует</dt><dd>{r.forgedCurrent ? 'бессрочный' : until(t.expiryDay)}</dd><dt>Везёт</dt><dd>{t.cargo}</dd></dl>
        <div className={`unstamp ${r.forgedCurrent ? 'valid' : t.stampQuality}`}>{r.forgedCurrent || t.stampQuality !== 'missing' ? <>СЮО<small>КОМИССАРИАТ</small></> : 'печати нет'}</div>
        <q>{t.story}</q>
      </div>
      <div>
        <Card t={rule.title} right={`сегодня день ${day}`}><p>Путника надо остановить, если есть хоть одно:</p><ul className="unlist">
          {rule.requireStamp && <li>печати нет или она смазана</li>}{rule.checkExpiry && <li>срок бумаги вышел</li>}
          {rule.draftMenAge && <li>мужчина {rule.draftMenAge[0]}–{rule.draftMenAge[1]} лет: его ждёт призыв</li>}{rule.forbidContraband && <li>в телеге тайник</li>}</ul></Card>
        <Card t="Телега"><p>{!r.hiddenSearched ? 'Ещё не осмотрена.' : t.hiddenCargo && !r.distracted ? <b className="bad">Найдено: {t.hiddenCargo.toLowerCase()}.</b> : 'Ничего подозрительного.'}</p>
          {inspector && !r.hiddenSearched && <Act t="Осмотреть телегу" on={() => cmd({ do: 'r06_inspect', act: 'search_cart' })} />}</Card>
      </div>
    </div>
    {inspector && <div className="unacts two"><Act main t="Проходи" sub="Поднять шлагбаум" on={() => cmd({ do: 'r06_inspect', act: 'approve' })} /><Act main warn t="Стоять" sub="Задержать" on={() => cmd({ do: 'r06_inspect', act: 'detain' })} />
      {t.bribeBonds && <Act t={`Взять ${t.bribeBonds} облигаций и пропустить`} sub="Деньги сразу, но в деле будет выговор" on={() => cmd({ do: 'r06_inspect', act: 'bribe' })} />}</div>}
    {(guide || r.myRole === 'solo') && (t.isDraftTarget || t.isBreakout || guide) && <Card t="Помочь тайком"><div className="unacts two">
      <Act t="Подделать бумаги" sub={r.forgedCurrent ? 'Готово: печать чистая' : 'Печать и срок станут верными'} no={r.forgedCurrent ? 'Готово: печать чистая, срок верный' : !canForge && 'Нужна печать комиссариата или Наука/Ремонт 45'} on={() => cmd({ do: 'r06_guide', act: 'forge' })} />
      <Act t="Отвлечь постового" no={r.distracted && 'Готово: досмотр ничего не найдёт'} sub="Досмотр телеги ничего не найдёт" on={() => cmd({ do: 'r06_guide', act: 'distract' })} /></div></Card>}
  </>;
}
function Verdict({ v }: { v: UnionView }) {
  const l = v.r06.last!; return <div className={`unverdict${l.ok ? '' : ' bad'}`}><b>{l.name}: {l.ok ? 'верно' : 'выговор'}{l.pay ? ` · +${l.pay} облигаций` : ''}</b><span>{l.text}</span></div>;
}

// ——— обменник ———
function Exchange({ v, cmd, go }: P) {
  const [buy, setBuy] = useState(true), [n, setN] = useState(50), [more, setMore] = useState(false);
  const gora = distTo(ELEVATOR.cx, ELEVATOR.cz) > ELEVATOR.r + 10, rate = gora ? v.goraBondRate : v.bondRate, other = gora ? v.bondRate : v.goraBondRate;
  const caps = have('caps'), bonds = have('union_bond'), max = buy ? caps : bonds, qty = Math.max(0, Math.min(n, max)), disc = have('union_citizen_card') || v.rep >= 35 ? 0.95 : 1;
  const c = buy ? convertCapsToBonds(qty, rate * disc) : null, b = buy ? null : convertBondsToCaps(qty, rate), give = c ? c.spentCaps : b!.spentBonds, get = c ? c.bonds : b!.caps, over = net.legends.flags.r02_outcome;
  return <>
    <Intro>{gora ? 'Менялы Горы Мусора узнают новости часов на восемь позже, чем на Посту. Если там курс уже другой, здесь можно заработать.' : 'В башнях принимают только облигации, в остальной долине — крышки. Здесь меняют одно на другое.'}</Intro>
    <div className="unrate"><div><small>Курс здесь</small><b>1 облигация = {rate.toFixed(2)} крышки</b></div><div><small>{gora ? 'Пост № 3' : 'Гора Мусора'}</small>{other.toFixed(2)}{Math.abs(other - rate) > 0.03 && <em>{other > rate ? 'там дороже: купить здесь, продать там' : 'там дешевле: купить там, продать здесь'}</em>}</div></div>
    <div className="unswap">
      <div className="unseg"><button className={buy ? 'on' : ''} onClick={() => setBuy(true)}>Купить облигации</button><button className={buy ? '' : 'on'} onClick={() => setBuy(false)}>Продать облигации</button></div>
      <div className="unrow"><label>Отдаёте<b>{give} {buy ? 'крышек' : 'облигаций'}</b><small>у вас {max}</small></label><span>→</span><label>Получаете<b>{get} {buy ? 'облигаций' : 'крышек'}</b><small>у вас {buy ? bonds : caps}</small></label></div>
      <input type="range" min={0} max={Math.max(1, max)} value={qty} disabled={!max} onChange={e => setN(+e.target.value)} />
      <div className="unseg small">{[10, 50, 100, 250].map(x => <button key={x} disabled={x > max} onClick={() => setN(x)}>{x}</button>)}<button disabled={!max} onClick={() => setN(max)}>Всё</button></div>
      <Act main t="Обменять" no={!max ? (buy ? 'У вас нет крышек' : 'У вас нет облигаций') : !get && 'Слишком мало для обмена'} on={() => cmd({ do: 'r02_exchange', dir: buy ? 'caps_to_bonds' : 'bonds_to_caps', amount: give, where: gora ? 'gora' : 'elevator' })} />
      {disc < 1 && buy && <small>Гражданам Союза облигации дешевле на 5%.</small>}
    </div>
    <Card t="Пустить слух" right="курс сдвинется завтра"><div className="unacts two">{R02_RUMORS.map(r => <Act key={r.id} t={r.title} no={caps < r.costCaps && `Нужно ${r.costCaps} крышек`} sub={<>{r.costCaps} крышек · облигация {r.rateDelta > 0 ? 'подорожает' : 'подешевеет'} на {Math.abs(r.rateDelta).toFixed(2)}</>} on={() => cmd({ do: 'r02_rumor', id: r.id })} />)}</div></Card>
    {over ? <Card t="Спор о деньгах решён"><p>{({ ruin_caps: 'Облигации победили: запас крышек Горы Мусора утоплен.', bonds_crash: 'Облигации рухнули: вся долина узнала, сколько их напечатано.', counterfeit: 'По долине ходят ваши облигации. Они почти как настоящие.', heist: 'Хранилище казначейства пусто.' } as Record<string, string>)[String(over)] ?? ''}</p></Card>
      : <Card t="Чьи деньги победят" right={<button className="unlink" onClick={() => setMore(!more)}>{more ? 'свернуть' : 'показать'}</button>}>{more ? <><p>Выбрать можно один раз, и назад пути нет.</p><div className="unacts">
        <Act t="За Союз: утопить крышки Горы Мусора" no={caps < R02_CONFIG.ruinCapsCost && `Нужно ${R02_CONFIG.ruinCapsCost} крышек, у вас ${caps}`} sub={`${R02_CONFIG.ruinCapsCost} крышек → 1500 облигаций, Союз благодарен`} on={() => cmd({ do: 'r02_ruin_caps' })} />
        <Act t="За Гору Мусора: огласить книгу эмиссии" no={!have('union_emission_book') && 'Нужна настоящая книга эмиссии: она в хранилище казначейства'} sub="+1500 крышек, облигации обесценятся, Союз в ярости" on={() => cmd({ do: 'r02_crash_bonds' })} />
        <Act t="За себя: печатать облигации самим" no={!have('union_print_plate') && 'Нужна печатная форма: она в столе казначея Шпака'} sub={`+${R02_CONFIG.counterfeitBatchBonds} облигаций за раз, курс падает, подозрение ${v.counterfeitHeat}%`} on={() => cmd({ do: 'r02_counterfeit' })} />
        <Act t="Или просто забрать всё" sub="Осмотреть хранилище казначейства" on={() => go('heist')} /></div></> : <p>Союз печатает бумагу, Гора Мусора держится за крышки. Одну из сторон можно победить.</p>}</Card>}
    {!!over && have('union_print_plate') > 0 && <Act t="Отпечатать ещё облигаций" sub={`+${R02_CONFIG.counterfeitBatchBonds}, подозрение ${v.counterfeitHeat}%`} on={() => cmd({ do: 'r02_counterfeit' })} />}
  </>;
}

// ——— хранилище ———
const VAULT_AT: [number, number] = [694, 330], LIFT_AT = ELEVATOR.grainLift, DREZINA_AT = ELEVATOR.drezina;
function Heist({ v, cmd }: P) {
  const s = v.heistStep, order = ['idle', 'scouted', 'distracted', 'lift_jammed', 'vault_open', 'escaped'], i = order.indexOf(s);
  const at = (p: readonly [number, number], m = 9) => distTo(p[0], p[1]) > m && `Это делают на месте: ${way(p[0], p[1])}`;
  const steps: { t: string; sub: string; step: string; no: string | false; extra?: object }[] = [
    { t: 'Осмотреться', sub: 'Запомнить смены кассиров', step: 'scout', no: at(VAULT_AT) },
    { t: 'Отвлечь кассиров', sub: 'Устроить спор в очереди', step: 'distract', no: at(VAULT_AT) || (skill('Красноречие') < 35 && `Нужно Красноречие 35, у вас ${skill('Красноречие')}`) },
    { t: 'Заклинить зерновой лифт', sub: 'Охрана сверху не успеет спуститься', step: 'jam_lift', no: at(LIFT_AT) || (skill('Ремонт') < 40 && `Нужен Ремонт 40, у вас ${skill('Ремонт')}`) },
    { t: 'Открыть хранилище', sub: 'Кодом Шпака или отмычкой', step: 'crack_vault', no: at(VAULT_AT) || (!have('shpak_abacus_code') && skill('Взлом') < 80 && 'Нужен код со счётов Шпака (карман или стол казначея) или Взлом 80') },
    { t: 'Уехать на бронедрезине', sub: 'Три слитка, 2500 облигаций, книга эмиссии — и розыск', step: 'loot_escape', no: at(DREZINA_AT), extra: { takeGold: true, takeBonds: true } },
  ];
  return <>
    <Intro>В башне № 2 лежат деньги всего Союза. Унести их можно за пять шагов. После этого на Посту вас будут искать, а дружба с Союзом закончится.</Intro>
    {s === 'escaped' ? <Card t="Хранилище пусто"><p>Книга эмиссии у вас. Обратно в город лучше идти с повинной или ночью не идти вовсе.</p></Card>
      : <div className="unline">{steps.map((x, k) => <div key={x.step} className={k < i ? 'finished' : k === i ? 'on' : ''}><i>{k < i ? '✓' : k + 1}</i>{k === i || (k === 2 && i === 1) || (k === 3 && i === 2) ? <Act main={k === i} t={x.t} sub={x.sub} no={x.no} on={() => cmd({ do: 'r02_heist', step: x.step, ...x.extra })} /> : <p><b>{x.t}</b>{x.sub}</p>}</div>)}</div>}
    {net.roster.size > 1 && s !== 'escaped' && <Card t="Кто что делает"><div className="unacts two">{R02_HEIST_ROLES.map(r => <Act key={r.id} t={r.name} sub={<>{r.desc} {v.heistRoles[r.id] && <b>{net.roster.get(v.heistRoles[r.id])?.name}</b>}</>} on={() => cmd({ do: 'r02_heist', step: 'claim_role', role: r.id })} />)}</div></Card>}
  </>;
}

// ——— выборы ———
const SHORT: Record<R01CandidateId, string> = { bravina: 'Бравина', gumenyuk: 'Гуменюк', gang: 'Вы сами' };
function Elections({ v, cmd }: P) {
  const r = v.r01, [grp, setGrp] = useState<R01VoterGroup['id']>('refugees'), [th, setTh] = useState<R01Concern[]>([]), [act, setAct] = useState<'speech' | null>(null);
  const votes = (c: R01CandidateId) => Math.round(R01_GROUPS.reduce((s, g) => s + r.scores[c][g.id] * g.size, 0) / R01_GROUPS.reduce((s, g) => s + g.size, 0)), ids = ['bravina', 'gumenyuk', 'gang'] as R01CandidateId[];
  const lead = ids.slice().sort((a, b) => votes(b) - votes(a))[0], left = 3 - r.actionsToday, full = left <= 0 && 'На сегодня всё: три дела в день. Приходите завтра';
  if (r.done) return <><Intro>{r.winner === 'cancelled' ? 'Выборы отменены: бидоны подменили и попались. Городом командует капитан Гуменюк.' : `Комендант Поста № 3 — ${r.winner === 'gang' ? 'вы' : R01_CANDIDATES[r.winner as R01CandidateId]?.name ?? '—'}.`}</Intro>
    {r.winner === 'gang' && <Card t="Указы коменданта"><div className="unacts">{R01_DECREES.map(d => <Act key={d.id} t={d.name} sub={d.desc} no={r.activeDecree === d.id && 'Подписан'} on={() => cmd({ do: 'r01_act', kind: 'decree', id: d.id })} />)}</div></Card>}</>;
  if (!r.active) return <><Intro>Город выбирает коменданта. Голосуют фасолью: каждый житель бросает зерно в бидон. У вас будет пять дней и по три дела в день, чтобы ваш кандидат победил.</Intro>
    <div className="uncases three">{ids.map(c => <div key={c} className="uncase"><h4>{R01_CANDIDATES[c].name}</h4><p>«{R01_CANDIDATES[c].slogan}»</p><p>Сейчас за него: {votes(c)}%</p><Act main t={c === 'gang' ? 'Выдвинуть себя' : 'Поддержать'} on={() => cmd({ do: 'r01_start', candidate: c })} /></div>)}</div></>;
  const me = r.myCandidate ?? 'gang', g0 = R01_GROUPS.find(g => g.id === grp)!;
  const need: Record<string, string | false> = { soldiers: skill('Ремонт') < 30 && have('steel') < 2 && 'Нужен Ремонт 30 или 2 стали', settlers: !have('bandage') && !have('stim') && 'Нужен бинт или стимулятор', refugees: skill('Красноречие') < 35 && have('union_bond') < 25 && 'Нужно Красноречие 35 или 25 облигаций' };
  return <>
    <Intro>Вы за кандидата: <b>{R01_CANDIDATES[me].name}</b>. {lead === me ? 'Пока вы впереди.' : `Впереди ${SHORT[lead]}.`} Дел на сегодня: {Math.max(0, left)} из 3, до подсчёта дней: {r.daysLeft}.</Intro>
    <Card t="За кого город">{ids.map(c => <div key={c} className={`unvote${c === me ? ' on' : ''}`}><span>{SHORT[c]}</span><Bar v={votes(c)} /><b>{votes(c)}%</b></div>)}
      <table className="untable"><thead><tr><th />{ids.map(c => <th key={c}>{SHORT[c]}</th>)}</tr></thead><tbody>{R01_GROUPS.map(g => <tr key={g.id}><td>{g.name}, {g.size} чел.</td>{ids.map(c => <td key={c}>{r.scores[c][g.id]}%</td>)}</tr>)}</tbody></table></Card>
    {act === 'speech' ? <Card t="Речь на площади" right={<button className="unlink" onClick={() => setAct(null)}>назад</button>}>
      <p>Перед кем выступаете?</p><div className="unseg">{R01_GROUPS.map(g => <button key={g.id} className={g.id === grp ? 'on' : ''} onClick={() => setGrp(g.id)}>{g.name}</button>)}</div>
      <p>Выберите три обещания. Угадаете, что волнует этих людей, — получите голоса, промахнётесь — потеряете. Подсказку даст {g0.leaderName}.</p>
      <div className="unchips">{(Object.keys(R01_CONCERNS) as R01Concern[]).map(c => <button key={c} className={th.includes(c) ? 'on' : ''} disabled={th.length >= 3 && !th.includes(c)} onClick={() => setTh(th.includes(c) ? th.filter(x => x !== c) : [...th, c])}>{R01_CONCERNS[c]}</button>)}</div>
      <Act main t="Выступить" no={full || (th.length < 3 && `Выбрано обещаний: ${th.length} из 3`)} on={() => { cmd({ do: 'r01_act', kind: 'speech', group: grp, theses: th }); setAct(null); setTh([]); }} /></Card>
      : <Card t="Что сделать сегодня"><div className="unacts two">
        <Act main t="Выступить с речью" sub="Одна группа, много голосов, если угадать обещания" no={full} on={() => setAct('speech')} />
        <Act t="Заказать плакаты у Зинаиды" sub={`${R01_CONFIG.posterCost} облигаций или крышек · +10% у всех`} no={full || (have('union_bond') < R01_CONFIG.posterCost && have('caps') < R01_CONFIG.posterCost && `Нужно ${R01_CONFIG.posterCost} облигаций или крышек`)} on={() => cmd({ do: 'r01_act', kind: 'posters', professional: true })} />
        <Act t="Нарисовать плакаты самим" sub="Бесплатно · +4% у всех" no={full} on={() => cmd({ do: 'r01_act', kind: 'posters', professional: false })} />
        {R01_GROUPS.map(g => <Act key={g.id} t={`Помочь: ${g.leaderName}`} sub={`${g.favorDesc} · +18% у группы`} no={r.favorsDone.includes(g.id) ? 'Уже помогли' : full || need[g.id]} on={() => cmd({ do: 'r01_act', kind: 'canvass', group: g.id })} />)}
        <Act t="Выйти на дебаты" sub="Один раз за кампанию · до +14% у всех с Красноречием 40" no={r.debateDone ? 'Дебаты уже были' : full} on={() => cmd({ do: 'r01_act', kind: 'debate' })} />
        {net.roster.size > 1 && <Act t="Разогреть толпу" sub="Следующая речь напарника подействует сильнее" on={() => cmd({ do: 'r01_act', kind: 'claque' })} />}</div></Card>}
    <Card t="Грязные приёмы"><div className="unacts two">
      {me !== 'gumenyuk' && <Act t="Разоблачить Гуменюка" sub="−24% у всех групп" no={full || (!have('union_assault_plan') && 'Нужен план штурма из его стола у башни № 1')} on={() => cmd({ do: 'r01_act', kind: 'dirt', target: 'gumenyuk' })} />}
      {me !== 'bravina' && <Act t="Разоблачить Бравину" sub="−24% у всех групп" no={full || (!have('union_secret_order') && 'Нужен секретный приказ из её сейфа у башни № 3')} on={() => cmd({ do: 'r01_act', kind: 'dirt', target: 'bravina' })} />}
      <Act warn t="Подменить бидоны" sub="+28% · без Проворства 30 можно попасться, и выборы отменят" no={full || (skill('Взлом') < R01_CONFIG.rigLockSkill && have('union_bond') < 120 && `Нужен Взлом ${R01_CONFIG.rigLockSkill} или 120 облигаций`)} on={() => cmd({ do: 'r01_act', kind: 'rig' })} /></div></Card>
    <Act t="Закончить кампанию и считать фасоль сейчас" sub="Остаток дней сгорит" on={() => cmd({ do: 'r01_act', kind: 'tally' })} />
  </>;
}

// ——— архив ———
function Diary({ v, cmd }: P) {
  const d = v.r05.decoded, need = !d.canDecide && `Нужно расшифровать ${R05_CONFIG.minTokensToDecide} слов, есть ${d.solvedCount}`;
  return <>
    <Intro>Аня Зотова основала этот город. Последнюю страницу дневника она зашифровала голосом отца: каждое число ведёт к плёнке «Голоса Медногорска». Найдёте плёнку в долине — прочтёте слово.</Intro>
    <blockquote className="unpage">{d.text}</blockquote>
    {!v.r05.active && !v.r05.done ? <Act main t="Попросить дневник у архивариуса" sub="Нужен допуск: гражданство, победа на выборах или Красноречие 50" on={() => cmd({ do: 'r05_start' })} />
      : !v.r05.done && <Card t="Слова" right={`${d.solvedCount} из ${d.total}`}><div className="unacts two">{d.tokens.filter(t => !t.solved).map(t => <Act key={t.id} t={`Число ${t.code}`} sub={`Послушать плёнку № ${t.tapeNum} «${t.tapeTitle}»`} no={!t.canDecode && (t.needsRepair ? `Плёнка № ${t.tapeNum} порвана: почините её в браслете` : `Найдите плёнку № ${t.tapeNum} «${t.tapeTitle}»`)} on={() => cmd({ do: 'r05_decode', tokenId: t.id })} />)}</div></Card>}
    {v.r05.done ? <Card t="Судьба дневника решена"><p>{({ bravina: 'Бравина зачитала завещание на площади.', radio: 'Завещание прозвучало на всю долину.', gumenyuk: 'Гуменюк сжёг страницу.', syndicate: 'Страница у Синдиката.' } as Record<string, string>)[String(v.r05.outcome)]}</p></Card>
      : <Card t="Кому отдать страницу"><div className="unacts two">
        <Act t="Комиссару Бравиной" sub="Прочтёт на площади, штурма не будет" no={need} on={() => cmd({ do: 'r05_decide', choice: 'bravina' })} /><Act t="В эфир, всей долине" sub="Услышат все общины" no={need} on={() => cmd({ do: 'r05_decide', choice: 'radio' })} />
        <Act t="Капитану Гуменюку" sub="Он её сожжёт" no={need} on={() => cmd({ do: 'r05_decide', choice: 'gumenyuk' })} /><Act warn t="Продать Синдикату" sub="+800 крышек, текст подделают" no={need} on={() => cmd({ do: 'r05_decide', choice: 'syndicate' })} /></div></Card>}
  </>;
}

// ——— след ———
function Walker({ v, cmd }: P) {
  const r = v.r03, next = r.visibleClues.filter(c => !c.inspected).sort((a, b) => a.order - b.order);
  if (r.done) return <><Intro>Судьба Юрко решена.</Intro><Card><p>{({ release: 'Юрко ушёл на юг. Полынь теперь с вами.', bravina: 'Юрко дал показания комиссару Бравиной.', return: 'Юрко вернули в казарму. Полынь с вами больше не говорит.', betray_polyn: 'Полынь арестована.' } as Record<string, string>)[String(r.outcome)]}</p></Card></>;
  if (!r.active) return <><Intro>Рядовой Юрко ушёл из гарнизона. Капитан хочет его вернуть, следопыт Полынь почему-то не торопится. Найдите три следа, и станет ясно, где он прячется.</Intro><Act main t="Выйти на след" sub="Следы появятся в долине, первый — сразу за воротами" on={() => cmd({ do: 'r03_start' })} /></>;
  return <>
    <Intro>{r.highwayReady ? 'Юрко прячется в пещере у реки. Поговорите с ним и решите, что дальше.' : 'Идите по следам и осматривайте их на месте. Каждый игрок видит свою часть следов.'}</Intro>
    <Card t="Следы" right={`осмотрено ${r.inspectedCount}`}><ul className="unlist">{r.visibleClues.map(c => <li key={c.id} className={c.inspected ? 'finished' : ''}><b>{c.title}</b> — {c.inspected ? c.trait : <>{way(c.x, c.z)}{c.id === next[0]?.id && ' · ближе всего по времени'}</>}</li>)}</ul>{r.polynSuspected && <p className="bad">Полынь сама заметает следы: она помогает ему бежать.</p>}</Card>
    {r.highwayReady && <Card t="Что делать с Юрко" right={way(YURKO_HIDEOUT.x, YURKO_HIDEOUT.z)}><div className="unacts two">
      <Act t="Вывести его на юг" sub="Полынь станет вашей спутницей" on={() => cmd({ do: 'r03_resolve', choice: 'release' })} /><Act t="Отвести к Бравиной" sub="Он свидетель: 150 облигаций, ночной пропуск, раскол в гарнизоне" on={() => cmd({ do: 'r03_resolve', choice: 'bravina' })} />
      <Act t="Вернуть капитану" sub="200 облигаций и пропуск офицера" on={() => cmd({ do: 'r03_resolve', choice: 'return' })} /><Act warn t="Выдать капитану и Полынь" sub="350 облигаций, следопыты уйдут из города" no={!r.polynSuspected && !have('polyn_deserter_list') && 'Нет доказательств против Полыни'} on={() => cmd({ do: 'r03_resolve', choice: 'betray_polyn' })} /></div></Card>}
  </>;
}

// ——— межа ———
function Boundary({ v, cmd }: P) {
  const r = v.r04, near = R04_STAKES.find(s => distTo(s.x, s.z) < 4), theo = r.myRole === 'theodolite';
  if (r.done) return <><Intro>Граница проведена.</Intro><Card><p>{({ fair: 'Честно: колодец у деревни, поле поделено.', klyuch: 'В пользу деревни: семья Гречко уезжает.', grechko: 'В пользу Гречко: деревня осталась без колодца.', refused: 'Вы отказались. Патруль решил всё за вас.' } as Record<string, string>)[String(r.outcome)]}</p></Card></>;
  if (!r.active) return <><Intro>Семья Гречко получила от Союза поле № 117. Деревня Сухой Ключ говорит, что колодец на нём всегда был их. Обойдите шесть старых столбов и измерьте границу: честно или с поправкой в чью-то пользу.</Intro>
    <div className="unacts two"><Act main t={net.roster.size > 1 ? 'Взять рейку' : 'Начать обход'} sub={net.roster.size > 1 ? 'Ставите рейку на столбы. Можно незаметно сдвинуть' : 'Столбы красные, стоят вокруг поля'} on={() => cmd({ do: 'r04_start', role: 'rod' })} />{net.roster.size > 1 && <Act t="Встать за теодолит" sub="Снимаете отсчёт и можете заметить обман" on={() => cmd({ do: 'r04_start', role: 'theodolite' })} />}</div></>;
  const all = r.stakesDone.length >= R04_STAKES.length;
  return <>
    <Intro>{all ? 'Все столбы измерены. Осталось подписать карту.' : near && !r.stakesDone.includes(near.id) ? 'Вы у столба. Как поставить рейку?' : 'Подойдите к столбу и измерьте его.'}</Intro>
    {near && !r.stakesDone.includes(near.id) && <Card t={near.name}><p>{near.landmark}.</p><div className="unacts">{theo ? <Act main t="Снять отсчёт" sub="После того как напарник поставит рейку" on={() => cmd({ do: 'r04_sight', stakeId: near.id })} /> : <>
      <Act main t="Ровно на столб" sub="Честная граница" on={() => cmd({ do: 'r04_rod', stakeId: near.id, bias: 0 })} /><Act t="Сдвинуть в пользу деревни" sub="Сухому Ключу достанется больше" on={() => cmd({ do: 'r04_rod', stakeId: near.id, bias: -1 })} /><Act t="Сдвинуть в пользу Гречко" sub="Семье достанется больше" on={() => cmd({ do: 'r04_rod', stakeId: near.id, bias: 1 })} /></>}</div></Card>}
    <Card t="Столбы" right={`${r.stakesDone.length} из ${R04_STAKES.length}`}><ul className="unlist">{R04_STAKES.map(s => <li key={s.id} className={r.stakesDone.includes(s.id) ? 'finished' : ''}><b>{s.name.replace(/^.*· /, '')}</b> — {r.stakesDone.includes(s.id) ? `измерен${r.myBiases?.[s.id] ? (r.myBiases[s.id] < 0 ? ', сдвинут к деревне' : ', сдвинут к Гречко') : ''}` : way(s.x, s.z)}</li>)}</ul>{r.detectedCheat && <p className="bad">Рейка стояла не на столбе: кто-то сдвинул границу.</p>}</Card>
    <div className="unacts two"><Act main t="Подписать карту" no={!all && 'Сначала измерьте все столбы'} on={() => cmd({ do: 'r04_finish', refuse: false })} /><Act t="Отказаться от спора" sub="Поле отдадут Гречко силой" on={() => cmd({ do: 'r04_finish', refuse: true })} /></div>
    <small>Поле № 117: {way(GRECHKO_HOMESTEAD.fieldCenter[0], GRECHKO_HOMESTEAD.fieldCenter[1])}.</small>
  </>;
}

// ——— договор ———
function Treaty({ v, cmd }: P) {
  const r = v.r07, e = r.evaluation, STANCE = { absent: ['', 'не приехали'], agree: ['good', 'согласны'], think: ['warn', 'думают'], walkout: ['bad', 'уходят из-за стола'] } as const;
  const name = (id: string) => R07_CLAUSES.find(c => c.id === id)?.title ?? id;
  if (r.done) return <><Intro>Вопрос о воде решён.</Intro><Card><p>Запись об этом есть в браслете, в разделе заданий. Теперь с этим жить всей долине.</p></Card></>;
  if (!r.active) return <><Intro>Воды в долине одна плотина, а общин шесть. Соберите договор минимум из {e.minClauses} пунктов, под которым подпишутся все. Не успеете — капитан Гуменюк возьмёт плотину силой.</Intro><Act main t="Созвать общины за стол" sub="С этого дня пойдёт отсчёт до штурма" on={() => cmd({ do: 'r07_start' })} /></>;
  return <>
    <Intro>{e.assaultBlocked ? 'Штурма не будет: у вас есть время.' : r.assaultStarted ? 'Штурм начался. Решайте, на чьей вы стороне.' : `До штурма плотины дней: ${r.daysLeft}.`} Пунктов в договоре: {e.selectedCount}, нужно {e.minClauses}. Согласны: {e.agreeCount} из {e.presentCount}.</Intro>
    <div className="ungrid">
      <Card t="Договор" right="нажмите, чтобы внести пункт"><div className="unchecks">{R07_CLAUSES.map(c => { const on = r.selectedClauses.includes(c.id); return <button key={c.id} className={on ? 'on' : ''} onClick={() => cmd({ do: 'r07_toggle', clauseId: c.id })}><i>{on ? '✓' : ''}</i><span><b>{c.title}</b>{c.desc}</span></button>; })}</div></Card>
      <Card t="Кто за столом">{R07_DELEGATIONS.map(d => { const s = e.delegations[d.id], known = r.revealedRedLines.includes(d.id) || r.lobbied[d.id];
        return <div key={d.id} className="undel"><h5>{d.name}<em className={STANCE[s.stance][0]}>{STANCE[s.stance][1]}</em></h5><small>{d.leader}</small>
          {s.present && <>{known ? <p>Хотят: {d.wants.map(name).join('; ')}.<br /><b className="bad">Не подпишут: {d.redLines.map(name).join('; ')}.</b></p> : <p>Учтено пожеланий: {s.wantsMet} из {d.wants.length}. {s.hitRedLine && <b className="bad">Какой-то пункт их возмущает.</b>}</p>}
            <div className="unacts two">{!known && <Act t="Расспросить" sub="Узнать, чего хотят" on={() => cmd({ do: 'r07_lobby', delId: d.id })} />}<Act t={d.favorTitle} sub={`${d.favorCostCaps} крышек · станут сговорчивее`} no={r.favors[d.id] ? 'Сделано' : have('caps') < d.favorCostCaps && `Нужно ${d.favorCostCaps} крышек`} on={() => cmd({ do: 'r07_favor', delId: d.id })} /></div></>}</div>; })}</Card>
    </div>
    {e.modifiers.length > 0 && <Card t="Ваши прошлые решения за этим столом"><ul className="unlist">{e.modifiers.map((m, i) => <li key={i}><b>{m.valueLabel}</b>: <span className={m.tone}>{m.effect}</span></li>)}</ul></Card>}
    <Card t="Подписать"><div className="unacts two"><Act main t="Подписать со всеми" no={!e.canSignFull && (e.selectedCount < e.minClauses ? `Пунктов ${e.selectedCount} из ${e.minClauses}` : 'Не все согласны')} on={() => cmd({ do: 'r07_sign', partial: false })} /><Act t="Подписать с теми, кто согласен" sub="Остальные останутся без воды" no={!e.canSignPartial && 'Согласных пока мало'} on={() => cmd({ do: 'r07_sign', partial: true })} /></div></Card>
    <Card t="Не договором"><div className="unacts two"><Act t="Раскрыть план штурма" sub="Нужны бумаги Гуменюка или Бравиной" no={!have('union_assault_plan') && !have('union_secret_order') && 'Нужен план штурма или секретный приказ Совета'} on={() => cmd({ do: 'r07_expose' })} />
      <Act t="Остановить штурм изнутри" sub="Солдаты откажутся стрелять" no={!have('union_assault_plan') && !['release', 'bravina'].includes(String(net.legends.flags.r03_outcome)) && 'Нужен план штурма, Полынь в спутницах или показания Юрко'} on={() => cmd({ do: 'r07_assault', choice: 'mutiny' })} /><Act t="Защищать плотину с долиной" on={() => cmd({ do: 'r07_assault', choice: 'defend_dam' })} />
      <Act warn t="Помочь Союзу взять плотину" on={() => cmd({ do: 'r07_assault', choice: 'aid_union' })} /><Act t="Заставить Союз уйти" sub="Без денег армия не воюет" no={net.legends.flags.r02_outcome !== 'bonds_crash' && 'Сначала обрушьте облигации в обменнике'} on={() => cmd({ do: 'r07_assault', choice: 'force_withdraw' })} /></div></Card>
  </>;
}

// ——— патруль ———
function Laws({ v, cmd }: P) {
  return <>
    <Intro>{v.jailLeftSec > 0 ? `Отбываете срок: ещё ${v.jailLeftSec} с.` : v.wanted ? 'Вас ищут на Посту № 3. Крышками тут не откупиться.' : 'В городе четыре правила. Пока вы их соблюдаете, патруль вас не тронет.'}</Intro>
    {v.wanted && !v.jailLeftSec && <div className="unacts two"><Act main t="Явиться с повинной" sub="Одна минута под замком, и розыск снят" on={() => cmd({ do: 'union_surrender' })} /><Act t="Попросить поручиться за вас" sub="Снимает розыск сразу" no={v.rep < 35 && !have('union_citizen_card') && skill('Красноречие') < 55 && 'Нужно гражданство Союза или Красноречие 55'} on={() => cmd({ do: 'union_vouch' })} /></div>}
    {UNION_LAWS.map(l => <Card key={l.id} t={l.title}><p>{l.desc}</p></Card>)}
  </>;
}

// ——— фотобудка ———
function Poser({ look, x, anim }: { look: Look; x: number; anim: string }) {
  const ch = useCharacter(look, anim, { bracelet: true, weapon: false });
  useFrame((_, dt) => ch?.update(Math.min(dt, 0.05)));
  return <group position={[x, 0, 0]} rotation-y={-x * 0.18}>{ch && <primitive object={ch.root} />}</group>;
}
function Photo({ cmd }: P) {
  const [n, setN] = useState(0), [flash, setFlash] = useState(true), box = useRef<HTMLDivElement>(null!), hero = useHero(s => s.look);
  useEffect(() => { setFlash(true); sfx('tick'); const t = setTimeout(() => setFlash(false), 450); return () => clearTimeout(t); }, [n]);
  const folk = [{ id: net.id!, look: hero }, ...[...net.roster.entries()].filter(([id]) => id !== net.id!).map(([id, p]) => ({ id, look: (p as { look?: Look }).look ?? hero }))].slice(0, 4), poses = ['idle', 'talk', 'dance'];
  const save = () => { const c = box.current.querySelector('canvas'); if (!c) return; const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = 'фото-пост-3.png'; a.click(); };
  return <>
    <Intro>Снимок готов. Пропуск временного жителя лежит в рюкзаке: с ним пускают в башни.</Intro>
    <div className="unphoto" ref={box}>
      <Canvas dpr={[1, 2]} camera={{ fov: 28, position: [0, 1.35, 4.6], near: 0.1, far: 30 }} gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping }} onCreated={({ camera }) => camera.lookAt(0, 1.05, 0)}>
        <color attach="background" args={['#b9a477']} /><hemisphereLight args={['#fff4dc', '#6a5a40', 1.7]} /><directionalLight position={[1.5, 3, 4]} intensity={2.4} />
        <mesh position={[0, 1.6, -1.1]}><planeGeometry args={[7, 4]} /><meshStandardMaterial color="#a8443a" roughness={0.95} /></mesh><mesh rotation-x={-Math.PI / 2}><planeGeometry args={[7, 5]} /><meshStandardMaterial color="#5f5140" roughness={1} /></mesh>
        {folk.map((f, i) => <Poser key={`${f.id}${n}`} look={f.look} x={(i - (folk.length - 1) / 2) * 0.85} anim={poses[(n + i) % 3]} />)}
      </Canvas>
      <footer>ПОСТ № 3 «ЭЛЕВАТОР» · ДЕНЬ {net.clock.day}</footer>{flash && <div className="unflash" />}
    </div>
    <div className="unacts two"><Act main t="Ещё раз" sub="Другая поза" on={() => { setN(n + 1); cmd({ do: 'union_photo' }); }} /><Act t="Сохранить снимок" sub="Файлом на компьютер" on={save} /></div>
  </>;
}

const SCREENS: Record<UnionTab, [string, (p: P) => ReactNode]> = {
  board: ['Доска дел Поста № 3', p => <Board {...p} />], kpp: ['Ворота: проверка документов', p => <Kpp {...p} />], exchange: ['Обменник', p => <Exchange {...p} />], heist: ['Хранилище казначейства', p => <Heist {...p} />],
  elections: ['Выборы коменданта', p => <Elections {...p} />], diary: ['Архив Хартии', p => <Diary {...p} />], walker: ['Ходок: поиск Юрко', p => <Walker {...p} />], boundary: ['Межа надела № 117', p => <Boundary {...p} />],
  treaty: ['Водный договор', p => <Treaty {...p} />], laws: ['Дежурный патруль', p => <Laws {...p} />], photo: ['Фотобудка', p => <Photo {...p} />],
};

/** Экран места на Посту № 3: открывается сервером по точке или реплике, закрывается по Esc */
export function UnionHud() {
  const [v, setV] = useState<UnionView | null>(null), [tab, setTab] = useState<UnionTab | null>(null), [, bump] = useState(0);
  useEffect(() => {
    const t = setInterval(() => bump(n => n + 1), 500);
    const off = net.room?.onMessage('union', (m: UnionView) => { net.union = m; setV(m); setTab(m.openTab); if (m.openTab && document.pointerLockElement) document.exitPointerLock(); });
    return () => { clearInterval(t); if (typeof off === 'function') off(); };
  }, [net.room]);
  const cmd: Cmd = m => { net.legendsCmd(m); sfx('ui'); };
  const close = () => { setTab(null); cmd({ do: 'union_close' }); };
  useEffect(() => {
    if (!tab) return; const k = (e: KeyboardEvent) => { if (e.code === 'Escape') close(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [tab]);
  if (!tab || !v) return null;
  const [title, body] = SCREENS[tab];
  return <div className="hackwrap"><div className={`unbox un-${tab}`}>
    <header><h3>{title}</h3><div className="unpurse"><span>Крышки <b>{have('caps')}</b></span><span>Облигации <b>{have('union_bond')}</b></span><span>{v.repTier}, {v.rep > 0 ? '+' : ''}{v.rep}</span><span>{clockLabel(net.worldTimeNow())}</span></div></header>
    {v.wanted && tab !== 'laws' && <div className="unverdict bad"><b>Вас ищут на Посту № 3</b><span>Снять розыск можно у дежурного патруля на площади.</span></div>}
    <main>{body({ v, cmd, go: t => cmd({ do: 'union_open', tab: t }) })}</main>
    <footer><button className="unlink" onClick={close}>Закрыть <kbd>Esc</kbd></button></footer>
  </div></div>;
}
