// Титры «Живой воды»: открытки, которые складываются из решений игроков. Идут один раз — когда Вера сказала «Полдень»; пропуск — [Esc] или кнопка.
// Что на открытках — credits14 в packages/shared/src/legends/m14.ts. Игра под ними живёт: после последней открытки игроки всё там же, на скамье.
import { useEffect, useRef, useState } from 'react';
import { credits14, type Card14 } from '@db/shared';
import { net } from './net';

const HOLD = 8200;
export function Credits14() {
  const [cards, setCards] = useState<Card14[] | null>(null), [n, setN] = useState(0), was = useRef<boolean | null>(null);
  useEffect(() => {
    const t = setInterval(() => {
      const done = !!net.quest.flags.m14_done; if (was.current === false && done && net.quest.flags.m14_water) { const names = [net.me.name, ...[...net.others.values()].map(o => o.name)].filter(Boolean); setCards(credits14(net.quest.flags, net.legends.flags, names)); setN(0); }
      if (Object.keys(net.quest.flags).length) was.current = done;
    }, 400); return () => clearInterval(t);
  }, []);
  useEffect(() => { if (!cards) return; const t = setTimeout(() => n + 1 < cards.length ? setN(n + 1) : setCards(null), HOLD); const key = (e: KeyboardEvent) => { if (e.code === 'Escape') { e.stopPropagation(); setCards(null); } else if (e.code === 'Space') { e.stopPropagation(); if (n + 1 < cards.length) setN(n + 1); else setCards(null); } }; window.addEventListener('keydown', key, true); return () => { clearTimeout(t); window.removeEventListener('keydown', key, true); }; }, [cards, n]);
  if (!cards) return null; const c = cards[n];
  return <div className="cr14"><div className="cr14card" key={n}><small>{n + 1} / {cards.length}</small><h2>{c.title}</h2>{c.lines.map(l => <p key={l}>{l}</p>)}</div><div className="cr14keys">[Пробел] Дальше · [Esc] Пропустить титры</div></div>;
}
