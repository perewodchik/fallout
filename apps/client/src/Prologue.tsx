// Пролог M00, сцены 4–6: день рождения в атриуме (браслеты «Пульс-3», подарок по предыстории, шёпот Лизы) и ночь в серверной —
// кассета Веры и тревога, дальше — M01 «Побег». Показывается один раз на жителя после редактора; Enter/Пробел — дальше, Esc — пропустить.
import { useEffect, useState } from 'react';
import { BACKGROUNDS } from '@db/shared';
import { useHero } from './hero';
import { useUI } from './store';
import { join } from './join';

/** Подарок к совершеннолетию по предыстории (индексы BACKGROUNDS) */
const GIFTS = ['ключ-карта техотсека «на всякий случай» от отца', 'кастет, завёрнутый в стенгазету', 'грамота «Лучший по Г.О.С.Т.» и талон на дополнительный паёк', 'три банки «Тушёнки Купол» с кухни', 'нашивка помощника охраны — охрана теперь кивает при встрече', 'клочок бумаги с паролем от терминала — его подложили вам в колыбель'];
interface Card { place: string; who?: string; text: string; hint?: string }
function cards(name: string, bg: number): Card[] {
  return [
    { place: 'Атриум Убежища 67 · день рождения', text: `Сегодня вам — девятнадцать. Весь выпуск в одном атриуме: торт из пищевого концентрата, гирлянда из проводов и оркестр из трёх человек. ${name || 'Житель'}, улыбайтесь — вас снимают для стенгазеты.` },
    { place: 'Атриум · торжественная часть', who: 'Смотритель', text: '«Дорогие выпускники! Купол-Строй дарит вам самое ценное — браслет «Пульс-3». Он будет с вами всю жизнь. Буквально: снять его нельзя.»' },
    { place: 'Браслет «Пульс-3»', text: 'Браслет защёлкнулся на запястье и тихо пискнул.', hint: 'Tab — браслет: СТАТ, ИНВЕНТАРЬ, ДАННЫЕ, ОТРЯД · 3 — стимулятор · Q — Прицел-Пульс (очередь точных выстрелов за ОД)' },
    { place: 'Атриум · подарки', text: `Подарок к совершеннолетию по личному делу («${BACKGROUNDS[bg]?.[0] ?? 'житель'}»): ${GIFTS[bg] ?? 'памятный значок «19 лет под Куполом»'}. Смотритель жмёт руку и смотрит куда-то мимо.` },
    { place: 'Атриум · у торта', who: 'Лиза', text: '(шёпотом) «Отец врёт. Вера жива. Зайдите в серверную ночью — третий уровень, стойка у пульта. Только тихо.»' },
    { place: 'Ночь · серверная «Опекун-узел», уровень 3', text: 'Кассета подписана одним словом: «Вера». Хриплый голос: «Если вы это слышите — смотритель солгал. Наверху можно жить. Дверь можно открыть…» Щелчок. Под потолком загорается красный.' },
    { place: 'Тревога', who: 'Громкоговоритель', text: '«Посторонние в серверной! Охрана — на технический уровень!» Пахнет дымом. Пора бежать.', hint: 'Без оружия: F — пинок (оглушает), Ctrl — присесть, Shift — бег. Оружие — в шкафчике вашей комнаты на жилом уровне' },
  ];
}

export function Prologue() {
  const { name, profile, heroId } = useHero();
  const { connecting, error } = useUI();
  const list = cards(name, profile.bg);
  const [i, setI] = useState(0);
  const last = i >= list.length - 1;
  const finish = async () => { localStorage.setItem(`db.prologue.${heroId}`, '1'); await join(); };
  const next = () => (last ? finish() : setI(i + 1));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); next(); } if (e.code === 'Escape') finish(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const c = list[i];
  return (
    <div className={`prologue${i >= 5 ? ' night' : ''}`} onClick={next}>
      <div className="plcard" key={i}>
        <div className="plplace">{c.place}</div>
        {c.who && <div className="plwho">{c.who}</div>}
        <div className="pltext">{c.text}</div>
        {c.hint && <div className="plhint">{c.hint}</div>}
      </div>
      <div className="plfoot">
        <span>{i + 1} / {list.length}</span>
        {error && <span className="err">{error}</span>}
        <span>{connecting ? 'ПОДКЛЮЧЕНИЕ…' : <><kbd>Enter</kbd>{last ? 'ПОБЕГ' : 'дальше'} · <kbd>Esc</kbd>пропустить</>}</span>
      </div>
    </div>
  );
}
