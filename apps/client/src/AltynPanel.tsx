// Экран школьного робота Алтына (L08). Три состояния: собрать характер → пройти урок → готово.
// Видно, какие карты к какому характеру ведут, где лежат недостающие и кем робот станет прямо сейчас.
// Правила — evaluateAltynPersona в mednogorsk.ts, логика — l08* в apps/server/src/legends/MednogorskQuests.ts
import type { ReactNode } from 'react';
import { PUNCHCARDS, ALTYN_SLOTS, evaluateAltynPersona, punchcardById, type AltynPersona } from '../../../packages/shared/src/legends/mednogorsk.ts';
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
  const taken = new Set(s.taken ?? s.myCards), filled = s.slots.map((x, i) => ({ x, i })).filter(f => f.x), ids = filled.map(f => f.x!.cardId), inSlot = (id: string) => s.slots.findIndex(x => x?.cardId === id);
  const ev = ids.length ? evaluateAltynPersona(ids) : null, hand = s.myCards.filter(id => inSlot(id) < 0), free = s.slots.findIndex(x => !x), left = PUNCHCARDS.filter(c => !taken.has(c.id)), open = left.filter(c => !c.forbidden);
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
    <Intro>У Алтына стёрта память. Вставьте в него перфокарты с чертами характера и включите: какие черты вставите, таким учителем он и станет.</Intro>
    <Card t="Вставлено в Алтына" right={`${filled.length} из ${ALTYN_SLOTS}, нужно хотя бы 3`}>
      {filled.length ? <div className="unchips cards">{filled.map(({ x, i }, n) => { const own = x!.ownerId === net.id; return <span key={i} className={n ? '' : 'on'}>
        <b>{name(x!.cardId)}</b><small>{n ? own ? '' : x!.ownerName : 'главная черта'}</small>
        {own && n > 0 && s.slots[0]?.ownerId === net.id && <button className="unlink" onClick={() => lead(x!.cardId)}>сделать главной</button>}{own && <button className="unlink" onClick={() => send({ do: 'l08_slot_clear', slot: i })}>вынуть</button>}
      </span>; })}</div> : <p><small>Пока пусто.</small></p>}
      {ev && ids.length >= 3 && <p className="good">Сейчас получится: <b>{KINDS.find(k => k.id === ev.persona)?.name ?? 'Чудак'}</b>. {gain}.</p>}
      <Act main t="Включить Алтына" no={ids.length < 3 ? `Вставьте ещё ${3 - ids.length}` : null} sub="Начнётся первый урок" on={() => send({ do: 'l08_commit' })} />
    </Card>
    <Card t="Ваши карты" right="нажмите, чтобы вставить">
      {hand.length ? <div className="unchips">{hand.map(id => <button key={id} disabled={free < 0} onClick={() => put(id)}>{name(id)}</button>)}</div> : <p><small>{s.myCards.length ? 'Все ваши карты уже вставлены.' : 'Карт нет. Они лежат в классах школы: над каждой виден огонёк.'}</small></p>}
    </Card>
    <Card t="Каким он может стать"><div className="uncases">{KINDS.map(k => <div key={k.id} className={`uncase${ids.length >= 3 && ev?.persona === k.id ? ' on' : ''}`}>
      <h4>{k.name}</h4><p>{k.gain}</p><ul className="unlist">{k.need.map((g, i) => {
        const got = g.find(id => inSlot(id) >= 0) ?? g.find(id => taken.has(id)), first = punchcardById(g[0])!;
        return <li key={i} className={got ? 'finished' : ''}>{got ? name(got) : g.map(name).join(' или ')}{!got && <small> — {g.length > 1 ? g.map(id => place(punchcardById(id)!.room).split(':')[0]).filter((r, j, a) => a.indexOf(r) === j).join(', ') : place(first.room)}</small>}</li>;
      })}</ul>{k.id === 'rebel' && <small>Хватит двух из трёх. Сейф откроет Взлом 50.</small>}
    </div>)}</div><p><small>Любая другая смесь даст чудака: +3% опыта.</small></p></Card>
    {open.length > 0 && <Card t="Где лежат остальные карты" right={`найдено ${s.totalFound} из ${PUNCHCARDS.length}`}><ul className="unlist two">{open.map(c => <li key={c.id}><b>{c.name}</b> <small>{place(c.room)}</small></li>)}</ul></Card>}
  </>;
  return <div className="hackwrap"><div className="unbox">
    <header><h3>Алтын, школьный робот</h3><div className="unpurse"><span>Карт найдено <b>{s.totalFound} из {PUNCHCARDS.length}</b></span></div></header>
    <main>{body}</main>
    <footer><button className="unlink" onClick={() => send({ do: 'l08_close' })}>Закрыть <kbd>Esc</kbd></button></footer>
  </div></div>;
}
