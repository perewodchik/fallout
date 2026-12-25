// Окно игрового стола в городе «Прогресс»: очко, «Секач», спортлото, рулетка. Касса, экскурсия, задания и Шпиль — люди и точки в мире.
// Вид как у лавки: слева список, справа — выбранное с пояснением и одной главной кнопкой. Правила и выплаты считает сервер (legends/Zavtra.ts).
import { useEffect, useState, type ReactNode } from 'react';
import {
  CASINOS, SEKACH_NPCS, SLOT_STAKES, SLOT_SYMBOLS,
  type CasinoId, type DiceBetKind, type DuetSignal21, type RaceBetKind,
} from '../../../packages/shared/src/legends/casino.ts';
import {
  type MsgZavtraView,
} from '../../../packages/shared/src/legends/zavtra.ts';
import { tableOf } from '../../../packages/shared/src/legends/halls.ts';
import { net } from './net';
import { sfx } from './sfx';
import { RouletteTable } from './Roulette';
import { CasinoPlaque } from './CasinoPlaques';

type Msg = Record<string, unknown>;
type Game = 'roulette' | 'blackjack' | 'slots' | 'sekach' | 'dice' | 'race' | 'sportloto';
/** Окно открывают только игровые столы (zavtra_t_*): касса, экскурсия, дела и лифт стали людьми и точками в мире (решение Р2, docs/locations/progress-v2.md) */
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
    useEffect(() => { const t = setInterval(() => tick(n => n + 1), 300); return () => clearInterval(t); }, []);
  if (!open) return null;
  const v = net.zavtra as MsgZavtraView | null, send = (m: Msg) => { sfx('ui'); net.legendsCmd({ do: 'zavtra', ...m }); };
  if (!v) return <div className="hubwrap"><div className="panel hub shop"><header>ГОРОД «ПРОГРЕСС»</header><p className="muted zpad">Загрузка…</p></div></div>;
  const table = tableOf(at); if (!table) return null;   // сели за стол — окно только этой игры
  // автомат, кости и ипподром играются в мире: окно — только маленькая плашка ставки (баги #141–#143, CasinoPlaques.tsx)
  if (table.game === 'slots' || table.game === 'dice' || table.game === 'race') return <CasinoPlaque key={at} at={at} game={table.game} cid={table.casino as CasinoId} v={v} send={send} />;
  if (table.game === 'roulette') { const cid = table.casino as CasinoId; return <RouletteTable key={at + cid} v={v} cid={cid} closed={closedIn(v, cid)} send={send} />; }
  const note = v.blackoutLeftSec > 0 ? 'В городе погас свет.' : v.z14.sun1MeltdownDay !== null && !v.z14.sun1Fixed && !v.z14.sun1Melted ? `Реактор «Солнце-1» перегреется на ${v.z14.sun1MeltdownDay}-й день. Закройте вентили в машинном зале Шпиля.` : v.activeEvent ? `${v.activeEvent.title}. ${v.activeEvent.text}` : '';
  return (
    <div className="hubwrap"><div className="panel hub shop zavtra">
      <header>{CASINOS[table.casino as CasinoId].name.toUpperCase()}<span className="purses">{v.wantedLevel > 0 && <span className="bad">розыск <b>{v.wantedLevel} из 3</b></span>}{v.debtBargu > 0 && <span className="bad">долг <b>{num(v.debtBargu)}</b></span>}<span>жетоны <b>{num(v.chips)}</b></span><span>крышки <b>{num(v.caps)}</b></span></span></header>
      {note && <p className="znote">{note}</p>}
      <Games key={at} v={v} send={send} table={table} />
      <footer><span className="muted">{v.directorLine}</span><span className="muted"><kbd>Esc</kbd>закрыть</span></footer>
    </div></div>
  );
}
const closedIn = (v: MsgZavtraView, cid: CasinoId) => { const rec = v.casinoRecords[cid]; return rec?.lifetimeBan ? 'Вас сюда больше не пускают.' : (rec?.bannedUntilDay ?? 0) > v.worldDay ? `Вас не пустят до ${rec.bannedUntilDay}-го дня.` : ''; };
interface P { v: MsgZavtraView; send: (m: Msg) => void }

function Games({ v, send, table }: P & { table: { casino: string; game: string } }) {
  const cid = table.casino as CasinoId, g = table.game as Game, def = CASINOS[cid], rec = v.casinoRecords[cid], [name, how] = GAME[g];
  const bets = [5, 10, 25, 50, 100, 250, 500].filter(b => b >= def.minBet && b <= def.maxBet), [want, setWant] = useState(25), bet = bets.includes(want) ? want : bets[0];
  const closed = closedIn(v, cid);
  return <>
    <div className="shopcols">
      <div className="hublist zlist">
        <div className="shoprow on"><span>{name}</span></div>
        <div className="zside"><p>{def.subtitle}</p><p>Хозяин: {def.ownerName}</p>
          <Meter name="Подозрение" v={rec?.suspicion ?? 0} bad /><p className="muted small">Растёт, если жульничать или много выигрывать.</p>
          <p>Выиграно сегодня: {num(rec?.dailyWon ?? 0)} из {num(def.dailyLimit)}</p>
          {g !== 'sportloto' && <Row name="Отвлечь крупье" note="Пока он смотрит на вас, напарнику проще жульничать" label="Отвлечь" go={() => send({ act: 'distract', casino: cid })} />}</div>
      </div>
      <div className="shopcard"><div className="shophead"><div><h3>{name}</h3><span>{def.name}</span></div></div><p>{how}</p>
        {closed ? <p className="bad">{closed}</p> : <GameBody key={cid + g} g={g} cid={cid} v={v} send={send} bet={bet} bets={bets} setBet={setWant} />}
      </div>
    </div>
  </>;
}
function GameBody({ g, cid, v, send, bet, bets, setBet }: P & { g: Game; cid: CasinoId; bet: number; bets: number[]; setBet: (n: number) => void }) {
  const [stake, setStake] = useState<number>(SLOT_STAKES[1]), [dice, setDice] = useState<DiceBetKind>('over7'), [stone, setStone] = useState(false), [marked, setMarked] = useState(false);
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
    const final = foe === 'scarlett' && !!net.quest.flags.z04_seat && !net.quest.flags.z04_done, bag = net.inv.items, on = s && s.phase !== 'done';
    const tricks = <>{(bag.stone_face_tonic ?? 0) > 0 && !on && <Row name="Тоник «Каменное лицо»" note="Соперник не прочтёт вашу руку" label={stone ? 'Выпьете перед раздачей' : 'Выпить'} go={() => setStone(!stone)} />}{(bag.scarlett_deck ?? 0) > 0 && !on && <Row name="Меченая колода" note="Карты соперника видны. Поймают — больше не пустят" label={marked ? 'Подменена' : 'Подменить'} go={() => setMarked(!marked)} />}</>, extra = { ...(stone ? { stoneFace: true } : {}), ...(marked ? { markedDeck: true } : {}) };
    const purse = s?.stacks && <p>Фишки: у вас {num(s.stacks[0])}, у соперника {num(s.stacks[1])}.</p>;
    if (!s || s.phase === 'done') return <>{s && <><h4>{s.npcName}</h4>{s.npcHand && <Cards cards={s.npcHand} />}<h4>Вы</h4><Cards cards={s.playerHand} /><p className="zres">{s.log.at(-1)}{s.payout > 0 && !s.stacks ? ` Выплата: ${s.payout}.` : ''}</p>{purse}</>}
      {foes.length > 1 && <Pick title="Соперник" of={foes.map(q => [q.id as string, q.name])} value={foe} set={setFoe} />}{foes.length === 1 && <p>Соперник: {foes[0].name}</p>}{tricks}{final ? <><p>Финал турнира: фишки у каждого свои, взнос растёт с каждой раздачей. Проиграет тот, у кого они кончатся.</p>{main(s?.stacks && s.stacks[0] > 0 && s.stacks[1] > 0 ? 'Следующая раздача' : 'Сесть за стол', 0, { act: 'sekach_start', npcId: foe, ...extra })}</> : <>{Bet}{main('Сесть за стол', bet, { act: 'sekach_start', npcId: foe, ante: bet, ...extra })}</>}</>;
    const up = s.stacks ? Math.min(s.pot, ...s.stacks) : bet;
    return <><p>{s.npcName}. Круг {s.round} из 3, в банке {s.pot}.</p>{purse}<p className="zres">{s.npcTellHint}</p>{s.spotterSign && <p>{s.spotterSign.from} подаёт знак: рука соперника — {s.spotterSign.revealedStrength}</p>}
      <Cards cards={s.playerHand} pick={s.phase === 'swap' ? i => act('swap', { cardIndex: i }) : undefined} />
      {s.phase === 'swap' ? <><p>Нажмите на карту, чтобы сменить её.</p><button className="deal" onClick={() => act('swap', { cardIndex: null })}>Оставить все</button></>
        : <div className="zacts"><button className="deal" onClick={() => act('call')}>Поддержать</button>{up > 0 && <button className="deal" onClick={() => act('raise', { amount: up })}>Повысить на {up}</button>}<button onClick={() => act('fold')}>Сбросить карты</button></div>}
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
