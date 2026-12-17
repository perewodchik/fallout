// Экран школьного робота Алтына (L08). Три состояния: собрать характер → пройти урок → готово.
// Восемь гнёзд, карты в руке и четыре характера одной строкой: чего не хватает, видно сразу; где лежит карта — в подсказке.
// Правила — evaluateAltynPersona в mednogorsk.ts, логика — l08* в apps/server/src/legends/MednogorskQuests.ts
import type { ReactNode } from 'react';
import { PUNCHCARDS, evaluateAltynPersona, punchcardById, type AltynPersona } from '../../../packages/shared/src/legends/mednogorsk.ts';
import { net } from './net';
import { Act, Card, Intro } from './UnionPanel';

/** Характеры и что для них нужно: каждая группа — «одна из» */
const KINDS: { id: AltynPersona; name: string; gain: string; need: string[][] }[] = [
  { id: 'teacher', name: 'Добрый учитель', gain: '+5% опыта всей банде', need: [['pc_patience'], ['pc_curiosity'], ['pc_history', 'pc_kindness']] },
  { id: 'philosopher', name: 'Философ', gain: '2 стимулятора и 2 химии после урока', need: [['pc_philosophy'], ['pc_astronomy', 'pc_poetry', 'pc_ethics', 'pc_humor_1', 'pc_humor_2']] },
  { id: 'warden', name: 'Страж', gain: 'Скидка 20% на складе Ордена в «Арсенале-9»', need: [['pc_strictness'], ['pc_obedience'], ['pc_fear', 'pc_discipline']] },
  { id: 'rebel', name: 'Бунтарь', gain: 'Все ненайденные плёнки и дневники появятся на карте', need: [['pc_doubt'], ['pc_war_truth'], ['pc_ask_why']] },
];
const place = (room: string) => room.replace(' · ', ': ').toLowerCase().replace('«а»', '«А»').replace('эвм', 'ЭВМ');

/** Часть сообщения 'mednogorsk' про Алтына */
export interface AltynView { myCards: string[]; taken?: string[]; totalFound: number; slots: ({ cardId: string; ownerId: string; ownerName: string } | null)[]; locked: boolean; reflashesLeft: number; personaTitle?: string; quizIdx: number; quizScore: number; quizQuestion?: { q: string; options: string[] } | null }

export function AltynPanel({ s, send }: { s: AltynView; send: (m: Record<string, unknown>) => void }) {
  const filled = s.slots.map((x, i) => ({ x, i })).filter(f => f.x), ids = filled.map(f => f.x!.cardId), inSlot = (id: string) => s.slots.findIndex(x => x?.cardId === id);
  const ev = ids.length ? evaluateAltynPersona(ids) : null, hand = s.myCards.filter(id => inSlot(id) < 0), free = s.slots.findIndex(x => !x);
  const name = (id: string) => punchcardById(id)?.name ?? id, gain = ev && (KINDS.find(k => k.id === ev.persona)?.gain ?? '+3% опыта всей банде');
  const put = (id: string) => { if (free >= 0) send({ do: 'l08_slot_set', slot: free, cardId: id }); };
  /** Сделать главной: карта встаёт первой, прежняя первая уходит на её место */
  const lead = (id: string) => { const at = inSlot(id), was = s.slots[0]; send({ do: 'l08_slot_set', slot: 0, cardId: id }); if (was) send({ do: 'l08_slot_set', slot: at, cardId: was.cardId }); };
  let body: ReactNode;
  if (s.locked && s.quizQuestion) body = <>
    <Intro>Алтын включился и ведёт первый урок. За верный ответ — 60 опыта, после последнего вопроса — награда.</Intro>
    <Card t={`Вопрос ${s.quizIdx + 1}`} right={`верных ответов: ${s.quizScore}`}><p className="unintro">{s.quizQuestion.q}</p></Card>
    <div className="unacts">{s.quizQuestion.options.map((o, i) => <Act key={i} t={o} on={() => send({ do: 'l08_quiz_answer', choice: i })} />)}</div>
  </>;
  else if (s.locked) body = <>
    <Intro>Алтын работает, первый урок закончен. Верных ответов: {s.quizScore}.</Intro>
    <Card t={ev?.title ?? s.personaTitle ?? 'Алтын'}><p>{ev?.summary}</p><p className="good">Награда действует: {gain}.</p></Card>
    <Act t="Вынуть карты и собрать другой характер" warn sub="Это можно сделать один раз: ленты изнашиваются. Новая награда заменит нынешнюю" no={s.reflashesLeft > 0 ? null : 'Ленты стёрлись, характер останется таким'} on={() => send({ do: 'l08_reflash' })} />
  </>;
  else body = <>
    <Intro>Вставьте от трёх до восьми перфокарт и включите. Каким учителем он станет, решают черты на картах.</Intro>
    <div className="alslots">{s.slots.map((x, i) => {
      if (!x) return <span key={i} className="empty">{i === 0 ? 'главная' : ''}</span>;
      const own = x.ownerId === net.id;
      return <span key={i} className={i ? '' : 'on'} title={own ? '' : `карта ${x.ownerName}`}><b>{name(x.cardId)}</b>
        {own && <i>{i > 0 && s.slots[0]?.ownerId === net.id && <button title="Сделать главной" onClick={() => lead(x.cardId)}>★</button>}<button title="Вынуть" onClick={() => send({ do: 'l08_slot_clear', slot: i })}>×</button></i>}</span>;
    })}</div>
    {hand.length > 0 && <div className="unchips">{hand.map(id => <button key={id} disabled={free < 0} onClick={() => put(id)}>+ {name(id)}</button>)}</div>}
    {!s.myCards.length && <p><small>Карты лежат в классах школы, над каждой горит огонёк.</small></p>}
    <div className="alkinds">{KINDS.map(k => {
      const lack = k.need.filter(g => !g.some(id => inSlot(id) >= 0)), miss = k.id === 'rebel' && lack.length < 2 ? [] : lack, now = ev?.persona === k.id && ids.length >= 3;
      return <div key={k.id} className={now ? 'on' : ''}><b>{k.name}</b><span>{k.gain}</span>
        <small title={(k.id === 'rebel' ? 'Хватит двух из трёх; сейф директора открывается Взломом 50.\n' : '') + miss.map(g => g.map(id => `${name(id)}: ${place(punchcardById(id)!.room)}`).join('; ')).join('\n')}>{miss.length ? `${k.id === 'rebel' ? 'две из: ' : 'не хватает: '}${miss.map(g => g.map(name).join(' или ')).join(', ')}` : 'всё вставлено'}</small></div>;
    })}</div>
    <Act main t={ev && ids.length >= 3 ? `Включить: ${KINDS.find(k => k.id === ev.persona)?.name ?? 'Чудак'}` : 'Включить Алтына'} no={ids.length < 3 ? `Вставьте ещё ${3 - ids.length}` : null} sub={ev && ids.length >= 3 ? gain : undefined} on={() => send({ do: 'l08_commit' })} />
  </>;
  return <div className="hackwrap"><div className="unbox">
    <header><h3>Алтын, школьный робот</h3><div className="unpurse"><span>Карт найдено <b>{s.totalFound} из {PUNCHCARDS.length}</b></span></div></header>
    <main>{body}</main>
    <footer><button className="unlink" onClick={() => send({ do: 'l08_close' })}>Закрыть <kbd>Esc</kbd></button></footer>
  </div></div>;
}
