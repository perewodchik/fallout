// Маленькие плашки ставок у живых столов (баги #141–#143): автомат, кости, Электроипподром. Сама игра идёт в мире —
// барабаны, кубики и рысаки в CasinoGames.tsx; плашка только выбирает ставку и жмёт рычаг. Пробел — главное действие.
// Правила и выплаты — сервер (apps/server/src/legends/Zavtra.ts). Открывает ZavtraHud (ZavtraPanel.tsx), когда E нажали у такого стола.
import { useEffect, useRef, useState } from 'react';
import { CASINOS, DICE_ROLL_SEC, SLOT_SPIN_SEC, SLOT_STAKES, SLOT_SYMBOLS, type CasinoId, type DiceBetKind, type RaceBetKind } from '../../../packages/shared/src/legends/casino.ts';
import type { MsgZavtraView } from '../../../packages/shared/src/legends/zavtra.ts';
import { net } from './net';

type Msg = Record<string, unknown>;
interface Props { at: string; game: string; cid: CasinoId; v: MsgZavtraView; send: (m: Msg) => void }
const num = (n: number) => n.toLocaleString('ru-RU');
const symName = (id: string) => SLOT_SYMBOLS.find(s => s.id === id)?.name ?? id;
const DICE: [DiceBetKind, string][] = [['under7', 'Меньше 7'], ['exact7', 'Ровно 7 · 4 к 1'], ['over7', 'Больше 7'], ['double', 'Дубль · 5 к 1']];
const SUM = ['', '', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять', 'десять', 'одиннадцать', 'двенадцать'];

/** Когда у стола начался последний показ (по часам клиента): результат пишем, только когда барабаны встали или кубики легли */
function useShowClock(v: MsgZavtraView, at: string, dur: number) {
  const r = useRef({ n: -1, t0: -1e9 }), t = v.tables?.[at], now = performance.now() / 1000;
  if (t && t.n !== r.current.n) r.current = { n: t.n, t0: r.current.n < 0 && t.left <= 0 ? -1e9 : now - Math.max(0, dur - t.left) };
  return { t, busy: !!t && now - r.current.t0 < dur, done: !!t && now - r.current.t0 >= dur };
}
/** Пробел или Enter — главное действие плашки */
function useKey(go: () => void) {
  const f = useRef(go); f.current = go;
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); f.current(); } }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, []);
}
function Pick<T extends string | number>({ of, value, set }: { of: [T, string][]; value: T; set: (v: T) => void }) {
  return <div className="zpk">{of.map(([q, l]) => <button key={q} className={q === value ? 'on' : ''} onClick={() => set(q)}>{l}</button>)}</div>;
}

function Slots({ at, cid, v, send }: Props) {
  const [stake, setStake] = useState<number>(SLOT_STAKES[1]), [more, setMore] = useState(false), { t, busy, done } = useShowClock(v, at, SLOT_SPIN_SEC);
  const mine = t?.by === net.id, other = busy && !mine, poor = v.chips < stake;
  const pull = () => { if (!busy && !poor) send({ act: 'slots_spin', casino: cid, stake, at }); };
  useKey(pull);
  return <>
    <div className="zpline"><span>Ставка</span><Pick of={SLOT_STAKES.map(s => [s as number, `${s}`])} value={stake} set={setStake} /></div>
    <button className="deal zlever" disabled={busy || poor} onClick={pull}>{poor ? `Нужно ${stake} жетонов: касса у Арки` : other ? `Играет ${t!.byName}` : busy ? 'Барабаны крутятся…' : 'Дёрнуть рычаг'}<kbd>Пробел</kbd></button>
    {t && done && <p className="zres">{mine ? '' : `${t.byName}: `}{t.reels!.map(symName).join(' · ')}. {t.payout > 0 ? `${t.jackpot ? 'ДЖЕКПОТ! ' : ''}Выигрыш ${num(t.payout)}.` : 'Мимо.'}</p>}
    <button className="zmore" onClick={() => setMore(!more)}>{more ? 'Скрыть хитрости' : 'Хитрости…'}</button>
    {more && <div className="zpline small"><button onClick={() => send({ act: 'slots_hack' })}>Подкова (Наука 60){v.slotHackedSpins > 0 ? ` · ещё ${v.slotHackedSpins}` : ''}</button><button onClick={() => send({ act: 'slots_kick' })}>Пнуть (Сила 6)</button></div>}
  </>;
}

function Dice({ at, cid, v, send }: Props) {
  const def = CASINOS[cid], bets = [5, 10, 25, 50, 100, 250].filter(b => b >= Math.max(5, def.minBet) && b <= Math.min(300, def.maxBet));
  const [bet, setBet] = useState(bets[1] ?? bets[0] ?? 10), [kind, setKind] = useState<DiceBetKind>('over7'), [loaded, setLoaded] = useState(false), { t, busy, done } = useShowClock(v, at, DICE_ROLL_SEC);
  const poor = v.chips < bet, mine = t?.by === net.id;
  const roll = () => { if (!busy && !poor) send({ act: 'dice_play', casino: cid, kind, amount: bet, at, ...(loaded ? { loadedDice: true } : {}) }); };
  useKey(roll);
  const [a, b] = t?.dice ?? [0, 0];
  return <>
    <div className="zpline"><span>Ставка</span><Pick of={bets.map(q => [q, `${q}`])} value={bet} set={setBet} /></div>
    <div className="zpline"><span>На что</span><Pick of={DICE} value={kind} set={setKind} /></div>
    <button className="deal zlever" disabled={busy || poor} onClick={roll}>{poor ? `Нужно ${bet} жетонов: касса у Арки` : busy ? (mine ? 'Кубики катятся…' : `Бросает ${t!.byName}`) : 'Бросить кости'}<kbd>Пробел</kbd></button>
    {t && done && <p className="zres">{mine ? '' : `${t.byName}: `}выпало {a} и {b} — {SUM[a + b]}{a === b ? ', дубль' : ''}. {t.payout > 0 ? `Выигрыш ${num(t.payout)}.` : 'Ставка проиграна.'}{t.note && !/^Выпало/.test(t.note) ? ` ${t.note}` : ''}</p>}
    <label className="zmore"><input type="checkbox" checked={loaded} onChange={e => setLoaded(e.target.checked)} /> Бросить свои, с грузом (шанс выше, подозрение тоже)</label>
  </>;
}

function Race({ v, send }: Props) {
  const r = v.race, [horse, setHorse] = useState(r.odds[0]?.id ?? ''), [kind, setKind] = useState<RaceBetKind>('win'), [bet, setBet] = useState(25), [stalls, setStalls] = useState(false);
  const h = r.odds.find(q => q.id === horse) ?? r.odds[0], poor = v.chips < bet, mine = r.bets.filter(b => b.by === net.id);
  const go = () => { if (r.running) return; if (!mine.length && !poor) send({ act: 'race_bet', kind, targetId: h?.id, amount: bet }); else send({ act: 'race_start' }); };
  useKey(go);
  const lead = r.running ? Object.entries(r.positions).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id]) => r.odds.find(o => o.id === id)?.name ?? id) : [];
  return <>
    <div className="zhorses">{[...r.odds].sort((a, b) => a.lane - b.lane).map(o => <button key={o.id} className={o.id === h?.id ? 'on' : ''} disabled={r.running} onClick={() => setHorse(o.id)}>
      <i style={{ background: o.color }} /><b>{o.lane}. {o.name}</b><em>{o.winOdds} к 1</em>{o.inspectedWear !== undefined && <small>износ {o.inspectedWear}%</small>}
      {r.bets.filter(b => b.targetId === o.id).map((b, k) => <small key={k} className="zteam">{b.by === net.id ? 'вы' : b.byName} · {b.amount}</small>)}</button>)}</div>
    {r.running ? <p className="zres">Забег идёт — смотрите на дорожку и табло. Впереди: {lead.join(', ')}.</p> : <>
      <div className="zpline"><span>Ставка</span><Pick of={[10, 25, 50, 100, 250].map(q => [q, `${q}`])} value={bet} set={setBet} /></div>
      <div className="zpline"><span>Придёт</span><Pick of={[['win', 'Первым'], ['place', 'В тройке'], ['buran_upset', '«Буран» 30 к 1']] as [RaceBetKind, string][]} value={kind} set={setKind} /></div>
      <div className="zacts"><button className="deal" disabled={poor} onClick={() => send({ act: 'race_bet', kind, targetId: h?.id, amount: bet })}>{poor ? `Нужно ${bet} жетонов` : `Поставить ${bet} на «${kind === 'buran_upset' ? 'Буран' : h?.name}»`}</button>
        <button className="deal" disabled={!r.bets.length} onClick={() => send({ act: 'race_start' })}>{r.bets.length ? 'Дать старт' : 'Сначала ставка'}</button></div>
      {net.roster.size > 1 && <p className="muted small">Напарники видят ваши ставки на табло. Старт даёт любой — бегут все рысаки, считаются ставки всего отряда.</p>}
      {r.lastSummary.length > 0 && <p className="zres">{r.lastSummary.at(-1)}</p>}</>}
    <button className="zmore" onClick={() => setStalls(!stalls)}>{stalls ? 'Скрыть стойла' : 'Стойла: осмотр и хитрости…'}</button>
    {stalls && <div className="zpline small"><button disabled={r.running} onClick={() => send({ act: 'race_inspect', racerId: h?.id })}>Осмотреть «{h?.name}» (Ремонт 30)</button>
      <button disabled={r.running} onClick={() => send({ act: 'race_sabotage', mode: 'bearing', racerId: h?.id })}>Подкрутить подшипник (Ремонт 40)</button>
      <button disabled={r.running} onClick={() => send({ act: 'race_sabotage', mode: 'lube', racerId: h?.id })}>Подлить «смазку» Ладыги</button></div>}
  </>;
}

const TITLE: Record<string, string> = { slots: 'Автомат «Спутник»', dice: 'Кости «Зарики»', race: 'Электроипподром' };
/** Плашка у стола: внизу экрана, мир за ней виден */
export function CasinoPlaque(p: Props) {
  const Body = p.game === 'slots' ? Slots : p.game === 'dice' ? Dice : Race;
  return <div className="hubwrap zplaquewrap"><div className="panel zplaque">
    <header>{TITLE[p.game] ?? p.game}<span className="purses">{p.game === 'slots' && <span>джекпот <b>{num(p.v.slotJackpot)}</b></span>}<span>жетоны <b>{num(p.v.chips)}</b></span></span></header>
    <div className="body"><Body {...p} /></div>
    <footer><span className="muted">{CASINOS[p.cid].name}</span><span className="muted"><kbd>Esc</kbd>отойти</span></footer>
  </div></div>;
}
