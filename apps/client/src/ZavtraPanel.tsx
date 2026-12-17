// Окно города «Прогресс»: игры казино, касса, экскурсия Гида-7, дела города и Шпиль.
// Вид как у лавки: слева список, справа — выбранное с пояснением и одной главной кнопкой. Правила и выплаты считает сервер (legends/Zavtra.ts).
import { useEffect, useState, type ReactNode } from 'react';
import {
  CASINOS, CASINO_IDS, CHIP_RATES, SEKACH_NPCS, SLOT_STAKES, SLOT_SYMBOLS,
  type CasinoId, type DiceBetKind, type DuetSignal21, type RaceBetKind,
} from '../../../packages/shared/src/legends/casino.ts';
import {
  ARKASHA_RUMORS, COSMOS_HEIST_BOARD, GUIDE7_TOUR_STOPS, GUIDE7_UPGRADES, SPIRE_FLOORS, ZAVTRA, ZAVTRA_ENDINGS, ZAVTRA_RULES,
  type HeistStageId, type MsgZavtraView,
} from '../../../packages/shared/src/legends/zavtra.ts';
import { tableOf } from '../../../packages/shared/src/legends/halls.ts';
import { net } from './net';
import { sfx } from './sfx';
import { RouletteTable } from './Roulette';

type Msg = Record<string, unknown>;
type Tab = 'games' | 'cash' | 'guide' | 'deals' | 'spire';
type Game = 'roulette' | 'blackjack' | 'slots' | 'sekach' | 'dice' | 'race' | 'sportloto';
const TABS: [Tab, string][] = [['games', 'Игры'], ['cash', 'Касса и вход'], ['guide', 'Экскурсия'], ['deals', 'Дела города'], ['spire', 'Шпиль']];
/** У какой точки стоят — та вкладка и открывается */
const START: Record<string, Tab> = { zavtra_gate: 'cash', zavtra_station: 'cash', zavtra_sewer: 'deals', zavtra_guide7: 'guide', zavtra_casino: 'games', zavtra_spire: 'spire',
  zavtra_p_guide7: 'guide', zavtra_p_sber: 'cash', zavtra_h_cash_cosmos: 'cash', zavtra_h_cash_slots: 'cash', zavtra_h_lift_1: 'spire', zavtra_h_lift_2: 'spire', zavtra_h_deals: 'deals', zavtra_p_station: 'cash', zavtra_p_tolk: 'deals' };
const GAME: Record<Game, [name: string, how: string]> = {
  roulette: ['Рулетка', 'Ставьте фишки прямо на сукно: на число, цвет, дюжину или линию между числами. Число платит 35 к 1, дюжина 2 к 1, цвет 1 к 1.'],
  blackjack: ['Очко', 'Наберите больше очков, чем крупье, но не больше 21.'],
  slots: ['Автомат «Спутник»', 'Три одинаковых символа дают выигрыш. Три семёрки забирают общий джекпот.'],
  sekach: ['Секач', 'Три карты, три круга ставок. Следите за повадками соперника: они выдают, блефует он или нет.'],
  dice: ['Кости', 'Бросают два кубика. Угадайте сумму.'],
  race: ['Электроипподром', 'Поставьте на рысака и дайте старт. Осмотр покажет, насколько он изношен.'],
  sportloto: ['Спортлото', 'Билет на шесть чисел: 7, 14, 23, 31, 42, 47. Чем больше совпало, тем больше выигрыш.'],
};
const SIGNALS: [DuetSignal21, string][] = [['hot', 'Бери'], ['cold', 'Пусто'], ['hold', 'Стой'], ['stand_down', 'Охрана']];
const signalName = (s: string) => SIGNALS.find(q => q[0] === s)?.[1] ?? s;
const CROWD: Record<string, string> = { fed: 'Сто первый накормлен', stormed: 'толпа взяла Арку', crushed: 'бунт подавлен', leader_gvozd: 'людей ведёт Гвоздь', leader_ada: 'людей ведёт доктор Ада' };
const num = (n: number) => n.toLocaleString('ru-RU');

/** Строка «что это — кнопка» */
function Row({ name, note, label, go, off, done }: { name: ReactNode; note?: ReactNode; label: string; go: () => void; off?: boolean; done?: boolean }) {
  return <div className="plainrow"><div><b>{name}</b>{note && <small>{note}</small>}</div>{done ? <em className="zdone">сделано</em> : <button disabled={off} onClick={go}>{label}</button>}</div>;
}
/** Ряд вариантов, из которых выбран один */
function Pick<T extends string | number>({ title, of, value, set }: { title: string; of: [T, string][]; value: T; set: (v: T) => void }) {
  return <div className="zpick"><span>{title}</span><div>{of.map(([v, l]) => <button key={v} className={v === value ? 'on' : ''} onClick={() => set(v)}>{l}</button>)}</div></div>;
}
function Meter({ name, v, bad }: { name: string; v: number; bad?: boolean }) {
  return <div className="zmeter"><span>{name}</span><i><b className={bad && v > 60 ? 'bad' : ''} style={{ width: `${Math.max(0, Math.min(100, v))}%` }} /></i><em>{Math.round(v)}%</em></div>;
}
const Cards = ({ cards, hidden, pick }: { cards: { rank: string; suit: string }[]; hidden?: boolean; pick?: (i: number) => void }) => <div className="zcards">
  {cards.map((c, i) => <button key={i} disabled={!pick} className={c.suit === '♥' || c.suit === '♦' ? 'red' : ''} onClick={() => pick?.(i)}>{c.rank}{c.suit}</button>)}{hidden && <button disabled>?</button>}</div>;

export function ZavtraHud() {
  const [, tick] = useState(0), open = net.panel?.kind === 'zavtra', at = open ? net.panel!.id : '';
  const [tab, setTab] = useState<Tab>('games'), [wheel, setWheel] = useState('');
  useEffect(() => { const t = setInterval(() => tick(n => n + 1), 300); return () => clearInterval(t); }, []);
  useEffect(() => { setWheel(''); if (at) setTab(START[at] ?? 'games'); }, [at]);
  if (!open) return null;
  const v = net.zavtra as MsgZavtraView | null, send = (m: Msg) => { sfx('ui'); net.legendsCmd({ do: 'zavtra', ...m }); };
  if (!v) return <div className="hubwrap"><div className="panel hub shop"><header>ГОРОД «ПРОГРЕСС»</header><p className="muted zpad">Загрузка…</p></div></div>;
  const table = tableOf(at);   // сели за стол — окно только этой игры
  const sit = (table?.game === 'roulette' ? table.casino : wheel) as CasinoId | '';
  if (sit) return <RouletteTable key={at + sit} v={v} cid={sit} closed={closedIn(v, sit)} send={send} back={table ? undefined : () => setWheel('')} />;
  const note = v.blackoutLeftSec > 0 ? 'В городе погас свет.' : v.z14.sun1MeltdownDay !== null && !v.z14.sun1Fixed && !v.z14.sun1Melted ? `Реактор «Солнце-1» перегреется на ${v.z14.sun1MeltdownDay}-й день. Почините его во вкладке «Шпиль».` : v.activeEvent ? `${v.activeEvent.title}. ${v.activeEvent.text}` : '';
  return (
    <div className="hubwrap"><div className="panel hub shop zavtra">
      <header>{table ? CASINOS[table.casino as CasinoId].name.toUpperCase() : 'ГОРОД «ПРОГРЕСС»'}<span className="purses">{v.wantedLevel > 0 && <span className="bad">розыск <b>{v.wantedLevel} из 3</b></span>}{v.debtBargu > 0 && <span className="bad">долг <b>{num(v.debtBargu)}</b></span>}<span>жетоны <b>{num(v.chips)}</b></span><span>крышки <b>{num(v.caps)}</b></span></span></header>
      {!table && <div className="shopbar">{TABS.map(([t, n]) => <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>{n}</button>)}</div>}
      {note && <p className="znote">{note}</p>}
      {tab === 'games' && <Games key={at} v={v} send={send} table={table} sit={setWheel} />}
      {tab === 'cash' && <Cash v={v} send={send} />}
      {tab === 'guide' && <Guide v={v} send={send} />}
      {tab === 'deals' && <Deals v={v} send={send} start={at === 'zavtra_sewer' ? 'z09' : ''} />}
      {tab === 'spire' && <Spire v={v} send={send} />}
      <footer><span className="muted">{v.directorLine}</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div></div>
  );
}
const closedIn = (v: MsgZavtraView, cid: CasinoId) => { const rec = v.casinoRecords[cid]; return rec?.lifetimeBan ? 'Вас сюда больше не пускают.' : (rec?.bannedUntilDay ?? 0) > v.worldDay ? `Вас не пустят до ${rec.bannedUntilDay}-го дня.` : ''; };
interface P { v: MsgZavtraView; send: (m: Msg) => void }

function Games({ v, send, table, sit }: P & { table: { casino: string; game: string } | null; sit: (c: CasinoId) => void }) {
  const [cid, setCid] = useState((table?.casino ?? 'cosmos') as CasinoId), [pick, setPick] = useState((table?.game ?? 'roulette') as Game), def = CASINOS[cid], rec = v.casinoRecords[cid];
  const games = def.games as readonly string[] as Game[], g = games.includes(pick) ? pick : games[0], [name, how] = GAME[g];
  const bets = [5, 10, 25, 50, 100, 250, 500].filter(b => b >= def.minBet && b <= def.maxBet), [want, setWant] = useState(25), bet = bets.includes(want) ? want : bets[0];
  const closed = closedIn(v, cid);
  return <>
    {!table && <div className="zcas">{CASINO_IDS.map(c => <button key={c} className={c === cid ? 'on' : ''} onClick={() => setCid(c)}>{CASINOS[c].name.replace(/^(Казино|Театр-казино) /, '')}</button>)}</div>}
    <div className="shopcols">
      <div className="hublist zlist">
        {(table ? [g] : games).map(q => <div key={q} className={`shoprow${q === g ? ' on' : ''}`} onClick={() => setPick(q)}><span>{GAME[q][0]}</span><em>{q === 'slots' ? `джекпот ${num(v.slotJackpot)}` : q === 'race' && v.race.running ? 'идёт забег' : ''}</em></div>)}
        <div className="zside"><p>{def.subtitle}</p><p>Хозяин: {def.ownerName}</p>
          <Meter name="Подозрение" v={rec?.suspicion ?? 0} bad /><p className="muted small">Растёт, если жульничать или много выигрывать.</p>
          <p>Выиграно сегодня: {num(rec?.dailyWon ?? 0)} из {num(def.dailyLimit)}</p>
          {g !== 'sportloto' && <Row name="Отвлечь крупье" note="Пока он смотрит на вас, напарнику проще жульничать" label="Отвлечь" go={() => send({ act: 'distract', casino: cid })} />}</div>
      </div>
      <div className="shopcard"><div className="shophead"><div><h3>{name}</h3><span>{def.name}</span></div></div><p>{how}</p>
        {closed ? <p className="bad">{closed}</p> : g === 'roulette' ? <button className="deal" onClick={() => sit(cid)}>Сесть за стол</button> : <GameBody key={cid + g} g={g} cid={cid} v={v} send={send} bet={bet} bets={bets} setBet={setWant} />}
      </div>
    </div>
  </>;
}
function GameBody({ g, cid, v, send, bet, bets, setBet }: P & { g: Game; cid: CasinoId; bet: number; bets: number[]; setBet: (n: number) => void }) {
  const [stake, setStake] = useState<number>(SLOT_STAKES[1]), [dice, setDice] = useState<DiceBetKind>('over7');
  const foes = Object.values(SEKACH_NPCS).filter(q => q.casino === cid), [foe, setFoe] = useState<string>(foes[0]?.id ?? 'erast'), [horse, setHorse] = useState(v.race.odds[0]?.id ?? ''), [rk, setRk] = useState<RaceBetKind>('win');
  const Bet = <Pick title="Ставка" of={bets.map(b => [b, `${b}`])} value={bet} set={setBet} />, poor = (q: number) => v.chips < q;
  const main = (label: string, q: number, m: Msg, off = false) => <button className="deal" disabled={off || poor(q)} onClick={() => send(m)}>{poor(q) ? `Нужно ${q} жетонов: купите в кассе` : label}</button>;
  if (g === 'blackjack') {
    const b = v.blackjack, live = b?.phase === 'playing', act = (move: string) => send({ act: 'bj_act', move });
    return <>{b && <><h4>Крупье</h4><Cards cards={b.dealer} hidden={b.dealerHidden} />{b.hands.map((h, i) => <div key={i}><h4>{b.hands.length > 1 ? `Рука ${i + 1}${live && i === b.activeHand ? ', ваш ход' : ''}` : 'Вы'}</h4><Cards cards={h} /></div>)}
      <p className="zres">{b.resultText}{b.phase === 'done' ? ` Выплата: ${b.payout}.` : ''}</p></>}
      {b?.partnerSignal && <p>{b.partnerSignal.from} подаёт знак: «{signalName(b.partnerSignal.signal)}»</p>}
      {b && b.trueCount !== null && <p className="muted small">Счёт карт: {b.trueCount > 0 ? '+' : ''}{b.trueCount}. {b.trueCount > 0 ? 'В колоде много крупных, можно ставить больше.' : 'Крупных карт мало, ставьте меньше.'}</p>}
      {live ? <div className="zacts"><button className="deal" onClick={() => act('hit')}>Ещё карту</button><button className="deal" onClick={() => act('stand')}>Хватит</button><button onClick={() => act('double')}>Удвоить ставку</button><button onClick={() => act('split')}>Разделить пару</button></div>
        : <>{Bet}{main(b ? 'Раздать ещё раз' : 'Раздать карты', bet, { act: 'bj_deal', casino: cid, amount: bet })}</>}
      {net.roster.size > 1 && <div className="zpick"><span>Знак другу</span><div>{SIGNALS.map(([s, l]) => <button key={s} onClick={() => send({ act: 'bj_signal', signal: s })}>{l}</button>)}</div></div>}</>;
  }
  if (g === 'slots') return <>
    <div className="zreels">{(v.lastSlots?.reels ?? ['rocket', 'spire', 'seven']).map((q, i) => { const d = SLOT_SYMBOLS.find(s => s.id === q); return <div key={i}><b>{d?.icon ?? '?'}</b><span>{d?.name ?? q}</span></div>; })}</div>
    {v.lastSlots && <p className="zres">{v.lastSlots.shout}{v.lastSlots.payout > 0 ? ` Выплата: ${v.lastSlots.payout}.` : ''}</p>}
    <Pick title="Ставка" of={SLOT_STAKES.map(s => [s as number, `${s}`])} value={stake} set={setStake} />{main('Дёрнуть рычаг', stake, { act: 'slots_spin', casino: cid, stake })}
    <Row name="Подкова на автомат" note={v.slotHackedSpins > 0 ? `Работает ещё ${v.slotHackedSpins} вращений` : 'Нужна Наука 60. Несколько вращений будут удачнее'} label="Поставить" go={() => send({ act: 'slots_hack' })} />
    <Row name="Пнуть автомат" note="Нужна Сила 6" label="Пнуть" go={() => send({ act: 'slots_kick' })} /></>;
  if (g === 'sekach') {
    const s = v.sekach, act = (kind: string, more: Msg = {}) => send({ act: 'sekach_act', kind, ...more });
    if (!s || s.phase === 'done') return <>{s && <><h4>{s.npcName}</h4>{s.npcHand && <Cards cards={s.npcHand} />}<h4>Вы</h4><Cards cards={s.playerHand} /><p className="zres">{s.log.at(-1)}{s.payout > 0 ? ` Выплата: ${s.payout}.` : ''}</p></>}
      {foes.length > 1 && <Pick title="Соперник" of={foes.map(q => [q.id as string, q.name])} value={foe} set={setFoe} />}{foes.length === 1 && <p>Соперник: {foes[0].name}</p>}{Bet}{main('Сесть за стол', bet, { act: 'sekach_start', npcId: foe, ante: bet })}</>;
    return <><p>{s.npcName}. Круг {s.round} из 3, в банке {s.pot}.</p><p className="zres">{s.npcTellHint}</p>{s.spotterSign && <p>{s.spotterSign.from} подаёт знак: рука соперника — {s.spotterSign.revealedStrength}</p>}
      <Cards cards={s.playerHand} pick={s.phase === 'swap' ? i => act('swap', { cardIndex: i }) : undefined} />
      {s.phase === 'swap' ? <><p>Нажмите на карту, чтобы сменить её.</p><button className="deal" onClick={() => act('swap', { cardIndex: null })}>Оставить все</button></>
        : <div className="zacts"><button className="deal" onClick={() => act('call')}>Поддержать</button><button className="deal" onClick={() => act('raise', { amount: bet })}>Повысить на {bet}</button><button onClick={() => act('fold')}>Сбросить карты</button></div>}
      {net.roster.size > 1 && <button onClick={() => send({ act: 'sekach_spot', gesture: 'почесал нос' })}>Подсказать напарнику руку соперника</button>}</>;
  }
  if (g === 'dice') return <>{Bet}<Pick title="Сумма" value={dice} set={setDice} of={[['under7', 'Меньше 7'], ['over7', 'Больше 7'], ['exact7', 'Ровно 7 · 4 к 1'], ['double', 'Дубль · 5 к 1']]} />
    {v.lastDice && <p className="zres">Выпало {v.lastDice.d1} и {v.lastDice.d2}, всего {v.lastDice.sum}. {v.lastDice.payout > 0 ? `Выплата: ${v.lastDice.payout}.` : 'Ставка проиграна.'}</p>}
    {main('Бросить кости', bet, { act: 'dice_play', casino: cid, kind: dice, amount: bet })}<Row name="Подменить кости" note="С грузом внутри: шанс выше, подозрение тоже" label="Бросить свои" off={poor(bet)} go={() => send({ act: 'dice_play', casino: cid, kind: dice, amount: bet, loadedDice: true })} /></>;
  if (g === 'race') {
    const r = v.race, h = r.odds.find(q => q.id === horse) ?? r.odds[0];
    return <><div className="ztrack">{r.odds.map(q => <div key={q.id} className={q.id === h?.id ? 'on' : ''} onClick={() => setHorse(q.id)}><span>{q.lane}. {q.name}</span><i><b style={{ width: `${r.positions[q.id] ?? 4}%`, background: q.color }} /></i><em>{q.winOdds} к 1</em></div>)}</div>
      {h && <p>{h.name}: «{h.osyaPitch}» {h.inspectedWear !== undefined ? `Износ ${h.inspectedWear}%.` : ''}</p>}{r.lastSummary.length > 0 && <p className="zres">{r.lastSummary.at(-1)}</p>}
      {Bet}<Pick title="Придёт" value={rk} set={setRk} of={[['win', 'Первым'], ['place', 'В тройке'], ['buran_upset', '«Буран» 30 к 1']]} />
      <div className="zacts">{main('Поставить', bet, { act: 'race_bet', kind: rk, targetId: h?.id, amount: bet }, r.running)}<button className="deal" disabled={r.running} onClick={() => send({ act: 'race_start' })}>{r.running ? 'Забег идёт' : 'Дать старт'}</button></div>
      {r.myBets.length > 0 && <p className="muted small">Ваши ставки: {r.myBets.map(b => `${r.odds.find(q => q.id === b.targetId)?.name ?? b.targetId}, ${b.amount}`).join('; ')}</p>}
      <Row name="Осмотреть рысака" note="Нужен Ремонт 30" label="Осмотреть" off={r.running} go={() => send({ act: 'race_inspect', racerId: h?.id })} />
      <Row name="Подпортить подшипник" note="Нужен Ремонт 40" label="Испортить" off={r.running} go={() => send({ act: 'race_sabotage', mode: 'bearing', racerId: h?.id })} />
      <Row name="Подлить «смазку» Ладыги" label="Подлить" off={r.running} go={() => send({ act: 'race_sabotage', mode: 'lube', racerId: h?.id })} /></>;
  }
  return <>{v.lastSportloto && <p className="zres">Выпали {v.lastSportloto.drawn.join(', ')}. Совпало: {v.lastSportloto.matches}. {v.lastSportloto.payout > 0 ? `Выигрыш ${v.lastSportloto.payout}.` : ''}</p>}{main('Купить билет за 2 жетона', 2, { act: 'sportloto_play', numbers: [7, 14, 23, 31, 42, 47] })}</>;
}

function Cash({ v, send }: P) {
  const [sell, setSell] = useState(false), rate = sell ? CHIP_RATES.sberkassaSell : CHIP_RATES.sberkassaBuy, max = sell ? v.chips : Math.floor(v.caps / rate), [want, setWant] = useState(25), n = Math.max(1, Math.min(want, Math.max(1, max)));
  const enter = (route: string) => () => send({ act: 'z01_enter', route });
  return <div className="shopcols">
    <div className="shopcard"><div className="shophead"><div><h3>Обмен жетонов</h3><span>один жетон стоит {rate} крышки</span></div></div><p>В казино играют только на жетоны. Обратно их меняют по тому же курсу.</p>
      <Pick title="Обмен" value={sell ? 1 : 0} set={q => setSell(!!q)} of={[[0, 'Купить жетоны'], [1, 'Сдать жетоны']]} />
      <div className="shopqty"><button disabled={n <= 1} onClick={() => setWant(n - 1)}>−</button><input type="range" min={1} max={Math.max(1, max)} value={n} disabled={max < 2} onChange={e => setWant(+e.target.value)} /><button disabled={n >= max} onClick={() => setWant(n + 1)}>+</button><b>{n} шт.</b></div>
      <button className="deal" disabled={max < 1} onClick={() => send({ act: 'exchange', dir: sell ? 'sell' : 'buy', place: 'sberkassa', amount: n })}>{max < 1 ? (sell ? 'Жетонов нет' : 'Не хватает крышек') : sell ? `Сдать за ${n * rate} кр.` : `Купить за ${n * rate} кр.`}</button>
      {v.finesDue > 0 && <Row name="Штраф" note="За нарушение правил города" label={`Заплатить ${v.finesDue}`} off={v.chips < v.finesDue} go={() => send({ act: 'fine_pay' })} />}
      <Row name="Слух от Аркаши" note={`Подскажет, где что лежит. Куплено ${v.rumors.length} из ${ARKASHA_RUMORS.length}`} label="Купить за 5" off={v.chips < 5} done={v.rumors.length >= ARKASHA_RUMORS.length} go={() => send({ act: 'rumor_buy' })} />
      {v.rumors.length > 0 && <p className="zres">{ARKASHA_RUMORS.find(r => r.id === v.rumors.at(-1))?.text ?? v.rumors.at(-1)}</p>}</div>
    <div className="shopcard">{!v.entered ? <><div className="shophead"><div><h3>Как войти в город</h3><span>хватит одного способа</span></div></div>
      <Row name="Купить билет" note={`${ZAVTRA.ticketCaps} крышек или ${ZAVTRA.ticketChips} жетонов`} label="Войти" off={v.caps < ZAVTRA.ticketCaps && v.chips < ZAVTRA.ticketChips} go={enter('ticket')} />
      <Row name="Пропуск прессы" note="Поддельный, зато без досмотра" label="Показать" go={enter('press')} /><Row name="Пронести оружие по частям" note="Разобрать ствол и собрать за Аркой" label="Пронести" go={enter('parts')} />
      <Row name="Через дыру в стене" note="Со стороны Котлована" label="Пролезть" go={enter('wall')} /><Row name="По приглашению" note="От Скарлетт или Союза" label="Войти" go={enter('invite')} /></>
      : <><div className="shophead"><div><h3>Правила города</h3><span>что грозит за нарушение</span></div></div>{ZAVTRA_RULES.map(r => <div key={r.id} className="zrule"><b>{r.title}</b><small>{r.penalty}</small></div>)}</>}</div>
  </div>;
}

function Guide({ v, send }: P) {
  const g = v.guide7, total = GUIDE7_TOUR_STOPS.length, stop = GUIDE7_TOUR_STOPS[Math.max(0, Math.min(total, g.currentStop || 1) - 1)], begun = g.currentStop > 0, answered = g.completedStops.includes(stop.num);
  return <div className="shopcols">
    <div className="shopcard"><div className="shophead"><div><h3>{!begun ? 'Экскурсия Гида-7' : stop.title}</h3><span>{begun ? `остановка ${stop.num} из ${total}` : `${total} остановки за один день`}</span></div></div>
      {begun ? <><p>Гид-7 говорит: «{stop.quote2077}»</p><p>На деле: {stop.reality}</p></> : <p>Робот покажет весь город. Если группе понравится, он пойдёт с вами.</p>}
      {begun && stop.scene && !answered ? <><p className="zres">{stop.scene.prompt}</p>{stop.scene.choices.map(c => <Row key={c.id} name={c.label} label="Выбрать" go={() => send({ act: 'guide_choice', stop: stop.num, choiceId: c.id })} />)}</> : null}
      {g.recruited && g.completedStops.length >= total ? <p>Экскурсия пройдена.</p> : <button className="deal" onClick={() => send({ act: 'guide_next' })}>{begun ? (g.currentStop >= total ? 'Закончить экскурсию' : 'Дальше по маршруту') : 'Начать экскурсию'}</button>}</div>
    <div className="shopcard"><div className="shophead"><div><h3>Гид-7</h3><span>{g.recruited ? 'идёт с вами' : 'пока просто экскурсовод'}</span></div></div>
      <Meter name="Пройдено" v={g.completedStops.length / total * 100} /><Meter name="Довольны" v={g.groupScore} />
      <Row name="Задать вопрос" note="Он ждал этого двести лет. Группа станет довольнее" label="Спросить" go={() => send({ act: 'guide_question' })} />
      {g.recruited && <Row name="Отвлечь постовых" note="«У меня экскурсия!»" label="Отвлечь" go={() => send({ act: 'guide_distract' })} />}
      <h4>Починить у Ладыги</h4>{GUIDE7_UPGRADES.map(u => <Row key={u.id} name={u.name} note={u.desc.replace(/ \(ключ к Z13\)/, '')} label={`${u.costChips} жетонов`} off={v.chips < u.costChips} done={g.upgrades.includes(u.id)} go={() => send({ act: 'guide_upgrade', id: u.id })} />)}</div>
  </div>;
}

interface Deal { id: string; name: string; state: string; text: string; body: ReactNode }
function Deals({ v, send, start }: P & { start: string }) {
  const [sel, setSel] = useState(start), f = net.legends.flags, val = (id: keyof MsgZavtraView['quests']) => v.quests[id]?.done;
  const end = (act: string, key: string, list: [id: string, name: string, note: string][]) => list.map(([id, n, t]) => <Row key={id} name={n} note={t} label="Решить так" go={() => send({ act, [key]: id })} />);
  const closed = <p>Дело закрыто. Город запомнил ваш выбор.</p>, h = v.heist, c = v.crowd, r = v.ringRobot, con = v.conZ07, ringDone = r.wonCup || f.ring_robot_built === 'thrown';
  const all: Deal[] = [
    { id: 'z03', name: 'Колесо Обозрения', state: f.z03_outcome ? 'закрыто' : v.debtBargu > 0 ? `долг ${num(v.debtBargu)}` : 'не начато', text: 'Баргузины сажают людей в долг на подкрученном колесе. Долг растёт на десятую часть в день.',
      body: f.z03_outcome ? closed : v.debtBargu <= 0 ? <button className="deal" onClick={() => send({ act: 'z03_debt_start' })}>Сыграть и очнуться с долгом 2000</button> : end('z03_resolve', 'path', [['pay', 'Заплатить', 'Отдать весь долг жетонами'], ['win_magnet', 'Отыграться', 'Перехватить их же магнит'], ['expose', 'Разоблачить', 'Снять магнит и показать Старшине'], ['burn_ledger', 'Сжечь книгу должников', 'Из особняка Баргузиных'], ['forge_proof', 'Доказать подделку', 'Подпись проверит труппа Эраста']]) },
    { id: 'z05', name: 'Подставной забег', state: val('Z05') ? 'закрыто' : 'ждёт решения', text: 'Букмекер Ося подстроил победу «Бурана», на которого ставят тридцать к одному, и просит не выдавать его.',
      body: val('Z05') ? closed : end('z05_resolve', 'path', [['ally', 'Помочь Осе', '600 жетонов и доход от его будки'], ['betray_nina', 'Сдать Нине Баргузиной', '400 жетонов. Осю отправят в Цех'], ['report_law', 'Сдать Старшине', '500 жетонов. Мошенников выгонят'], ['own_racer', 'Выставить своего рысака', '1200 жетонов']]) },
    { id: 'z06', name: 'Железный ринг', state: ringDone ? 'закрыто' : r.built ? `мощь ${r.power}` : 'нужен робот', text: 'Соберите робота и выйдите против «Молота» мастера Ладыги. Гвоздь просит поддаться: он поставил против вас ради оружия для Котлована.',
      body: ringDone ? closed : <><Row name="Собрать робота «Акробат»" note="Корпус охранника, салютная пушка, мозг Гида-3" label="Собрать" done={r.built} go={() => send({ act: 'z06_build', chassis: 'guard', weapon: 'salute', core: 'guide3', card: 'acrobat' })} /><Row name="Драться с «Молотом»" note="Победа даст Кубок Ладыги" label="В бой" off={!r.built} go={() => send({ act: 'z06_fight', throwForGvozd: false })} /><Row name="Поддаться" note="Котлован получит оружие" label="Проиграть" off={!r.built} go={() => send({ act: 'z06_fight', throwForGvozd: true })} /></> },
    { id: 'z07', name: 'Карнавальная ночь', state: con.outcome ? 'закрыто' : `сцена ${con.scene} из 4`, text: 'Эраст разыгрывает перед атташе Союза Прядко «наследника с юга», чтобы выманить казну. Вы в спектакле.',
      body: con.outcome ? closed : <><Meter name="Подозрение" v={con.suspicion} bad />{con.scene < 4 && <button className="deal" onClick={() => send({ act: 'z07_scene' })}>Сыграть сцену {con.scene + 1}</button>}{end('z07_resolve', 'path', [['done', 'Довести аферу', '750 жетонов'], ['foiled', 'Предупредить Прядко', '500 жетонов и дружба Союза'], ['outplay', 'Обмануть Эраста', '1000 жетонов: договор на ваше имя'], ['bravina', 'Сообщить Бравиной', 'Прядко отзовут домой']])}</> },
    { id: 'z08', name: 'Оружейная палата', state: val('Z08') ? 'закрыто' : 'ждёт решения', text: 'Артель Ладыги тайно делает оружие сразу для трёх враждующих сторон. Вам решать, кому уйдут ящики.',
      body: val('Z08') ? closed : end('z08_resolve', 'side', [['nobody', 'Никому', '600 жетонов. Мастерская начнёт делать роботов-пахарей'], ['union', 'Союзу', '600 жетонов'], ['order', 'Ордену', '600 жетонов'], ['raiders', 'Рейдерам Колеса', '600 жетонов'], ['everyone', 'Всем троим', '1200 жетонов, в долине станет жарче']]) },
    { id: 'z09', name: 'Сто первый', state: c.outcome ? 'закрыто' : `злость ${Math.round(c.anger)}%`, text: 'В Котловане голодают те, кого не пустили в город. Если злость перевалит за 80, начнётся бунт.',
      body: <><Meter name="Злость" v={c.anger} bad /><Meter name="Голод" v={c.hunger} bad /><Meter name="Страх" v={c.fear} /><Meter name="Надежда" v={c.hope} />{c.outcome ? <p>Чем кончилось: {CROWD[c.outcome] ?? 'дело закрыто'}.</p> : <><Row name="Раздать хлеб" note="80 жетонов" label="Раздать" off={v.chips < 80} go={() => send({ act: 'z09_action', kind: 'feed' })} /><Row name="Сказать речь у костра" label="Говорить" go={() => send({ act: 'z09_action', kind: 'speech' })} /><Row name="Успокоить людей" label="Успокоить" go={() => send({ act: 'z09_action', kind: 'calm' })} />
        <h4>Чем закончить</h4>{end('z09_resolve', 'path', [['leader_ada', 'Поддержать доктора Аду', 'Откроет служебные ворота по Уставу'], ['leader_gvozd', 'Поддержать Гвоздя', 'Люди пойдут с оружием'], ['fed', 'Накормить всех', 'Без драки'], ['stormed', 'Вести на штурм Арки', 'С боем'], ['crushed', 'Подавить бунт', 'На стороне Директора']])}</>}</> },
    { id: 'z10', name: 'Подземный цех', state: f.z10_outcome ? 'закрыто' : 'ждёт решения', text: 'Под павильоном «Здоровье» шестьдесят должников работают без выходных.',
      body: f.z10_outcome ? closed : end('z10_resolve', 'path', [['charter', 'Показать Старшине правило 12', 'Труд посетителей запрещён. Розыск снимут'], ['escape', 'Вывести через вентиляцию', 'Потом вас будут искать'], ['revolt', 'Поднять бунт', 'Потом вас будут искать'], ['deal', 'Договориться с Директором', 'Люди останутся внизу, посетителей станет больше']]) },
    { id: 'z11', name: 'Ограбление «Космоса»', state: h.outcome ? 'закрыто' : `план ${h.preparedCount} из 6`, text: 'Скарлетт хранит казну в топливном баке ракеты. Выберите по одному способу на шаг, начать можно с трёх.',
      body: h.outcome ? <p>Бак пуст. В нём нашёлся и отчёт о реакторе «Солнце-1».</p> : <><Meter name="Без шума" v={h.stealthChance} />{(Object.keys(COSMOS_HEIST_BOARD) as HeistStageId[]).map(st => { const d = COSMOS_HEIST_BOARD[st], o = d.options.find(q => q.id === h.selected[st]); return <div key={st} className="zstage"><label>{d.title}<select value={o?.id ?? ''} onChange={e => e.target.value && send({ act: 'z11_board', stage: st, optionId: e.target.value })}><option value="">выбрать</option>{d.options.map(q => <option key={q.id} value={q.id}>{q.label.replace(/ \(Z13\)/, '')}{q.costChips > 0 ? ` · ${q.costChips} жетонов` : ''}</option>)}</select></label>{o && <small>{o.desc}</small>}</div>; })}
        <button className="deal" disabled={h.preparedCount < 3} onClick={() => send({ act: 'z11_launch' })}>{h.preparedCount < 3 ? `Подготовьте ещё ${3 - h.preparedCount}` : `Начать. Добыча около ${num(h.estimatedLoot)}`}</button></> },
  ];
  // побочная линия города открывается после Регулятора; уже начатое в старых сохранениях видно и раньше
  const deals = net.quest.flags.m11_regulator ? all : all.filter(q => !/^(не начато|ждёт решения|нужен робот|сцена [01] из|план 0 |злость)/.test(q.state));
  if (!deals.length) return <p className="muted zpad">Сначала заберите Регулятор потока. После этого городу найдётся, что вам поручить.</p>;
  const d = deals.find(q => q.id === sel) ?? deals.find(q => q.state !== 'закрыто') ?? deals[0];
  return <div className="shopcols"><div className="hublist zlist">{deals.map(q => <div key={q.id} className={`shoprow${q === d ? ' on' : ''}${q.state === 'закрыто' ? ' poor' : ''}`} onClick={() => setSel(q.id)}><span>{q.name}</span><em>{q.state}</em></div>)}</div>
    <div key={d.id} className="shopcard"><div className="shophead"><div><h3>{d.name}</h3><span>{d.state}</span></div></div><p>{d.text}</p>{d.body}</div></div>;
}

const TAPE: [string, string, string][] = [['guide7', 'Память Гида-7', 'Запись репетиции накануне войны'], ['erast', 'Плёнка прадеда Эраста', 'Семейная запись'], ['machine_hall', 'Перфолента из машинного зала', 'Рабочие записи Лучинского'], ['veta', 'Куплет певицы Веты', 'Последний куплет гимна «Утро»']];
const FLOORS: Record<string, string> = { vestibule: 'visitors', directorate: 'council', hotel_orbita: '', machine_halls: 'sun', apt_58: 'tape', orb_60: 'opening' };
const VOTES: [string, string, string][] = [['free', 'За свободный город', 'Вход без билетов'], ['union', 'За Союз', 'Станет доступен финал, где город отходит Союзу'], ['families', 'За семьи', 'Всё останется у хозяев казино'], ['revolution', 'За Сто первый', 'Город тем, кого не пускали'], ['director', 'За Директора', 'Всё будет, как он задумал']];
function Spire({ v, send }: P) {
  const fl = SPIRE_FLOORS.find(q => q.id === v.spireFloor) ?? SPIRE_FLOORS[0], what = FLOORS[fl.id], z = v.z14, shut = (q: typeof fl) => !!q.needFlag && !net.inv.items.gen_pass_1 && !net.legends.flags.gen_pass_1 && !net.legends.flags[q.needFlag], boost = (kind: string) => () => send({ act: 'z12_boost', kind });
  return <div className="shopcols"><div className="hublist zlist">{[...SPIRE_FLOORS].reverse().map(q => <div key={q.id} className={`shoprow${q === fl ? ' on' : ''}`} onClick={() => send({ act: 'spire_floor', floor: q.id })}><span>{q.name}</span><em>{shut(q) ? 'закрыто' : `${q.floors} этаж`}</em></div>)}<div className="zside"><p className="muted small">Нажмите на этаж, и лифт поедет туда. Закрытые этажи откроются по ходу дел города.</p></div></div>
    <div key={fl.id} className="shopcard"><div className="shophead"><div><h3>{fl.name}</h3><span>{fl.floors} этаж</span></div></div><p>{fl.desc}</p>
      {what === 'visitors' && <><h4>Счётчик посетителей</h4><p>{num(v.visitorsCount)} из {num(v.targetVisitors)}. На миллионном Директор объявит открытие.</p><Meter name="До миллиона" v={(v.visitorsCount - ZAVTRA.startVisitors) / (v.targetVisitors - ZAVTRA.startVisitors) * 100} />
        <Row name="Позвать караван Союза" note="+4500 человек" label="Позвать" go={boost('caravan_union')} /><Row name="Позвать Гору Мусора" note="+3500 человек" label="Позвать" go={boost('caravan_gora')} /><Row name="Реклама у Кривого Лёни" note="+3000 человек" label="В эфир" go={boost('radio')} />
        <Row name="Впустить Сто первый" note="+5200 человек" label="Открыть" go={boost('open_101')} /><Row name="Подкрутить турникет" note="+4000. Нужен Ремонт 50, на третий раз Директор обидится" label="Подкрутить" go={boost('turnstile_cheat')} /></>}
      {what === 'council' && <><h4>Ваш голос в Совете</h4>{VOTES.map(([id, n, t]) => z.councilChoice === id ? <div key={id} className="plainrow"><div><b>{n}</b><small>{t}</small></div><em className="zdone">ваш голос</em></div> : <Row key={id} name={n} note={t} label="Голосовать" go={() => send({ act: 'z14_council', choice: id })} />)}</>}
      {what === 'sun' && <><Row name="Починить «Солнце-1»" note="Нужны Наука или Ремонт 65, либо детали «Солнца-2». Без ремонта после открытия может случиться авария" label="Починить" done={z.sun1Fixed} go={() => send({ act: 'z14_fix_sun1' })} /><Row name="Достать ядро памяти «9:47»" note="Лежит в сейфе зала. Им можно выключить Директора" label="Достать" done={v.z13.core947Found} go={() => send({ act: 'z13_core947' })} /></>}
      {what === 'tape' && (!v.z13.apt58Open ? <button className="deal" onClick={() => send({ act: 'z13_climb' })}>Вскрыть дверь</button> : <><h4>Последняя плёнка Лучинского: {v.z13.fragments.length} из 4</h4>{TAPE.map(([id, n, t]) => <Row key={id} name={n} note={t} label="Вставить" done={v.z13.fragments.includes(id)} go={() => send({ act: 'z13_fragment', fragment: id })} />)}{v.z13.tapeRestored && <p>Плёнка собрана. На открытии её можно включить на весь город.</p>}</>)}
      {what === 'opening' && (z.outcome ? <p className="zres"><b>{ZAVTRA_ENDINGS[z.outcome].title}.</b> {ZAVTRA_ENDINGS[z.outcome].epilogue}</p> : <><h4>Кому отдать город</h4><p>Ленточку режут один раз, переиграть нельзя.{net.roster.size > 1 ? ' Нужны двое: пусть напарник выберет то же.' : ''}</p>{z.availableEndings.map(e => <Row key={e.id} name={ZAVTRA_ENDINGS[e.id].title} note={e.reason.replace(/ \((?:Z\d+(?:-[А-Я])?)\)/g, '')} label="Разрезать" off={!e.unlocked} go={() => send({ act: 'z14_open', ending: e.id })} />)}</>)}
    </div></div>;
}
