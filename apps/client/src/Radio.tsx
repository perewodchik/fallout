// Радио браслета (клавиша N): «Купол» — пропаганда убежищ, «Волна Пустоши» — DJ Кривой Лёня с новостями о делах отряда
// (шаблоны по флагам квеста). Музыка — своя, процедурная (WebAudio: свинг-аккорды, бас, щёточки, треск пластинки), без чужих треков.
// В убежище «Волна» ловится помехами, на поверхности «Купол» глушится. Документ — docs/07-audio-radio.md
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { CH1_LAST, levelAt, JOBS, EVENTS, npcReactions } from '@db/shared';
import { net } from './net';
import { onKey, kb } from './input';
import { speak, speaking } from './voice';
import { END14, type End14 } from '@db/shared';

export type Station = 'dome' | 'wave';
/** Что играет: общее для клавиши N и вкладки «Радио» браслета */
export const useRadio = create<{ st: Station | null; line: number }>(() => ({ st: null, line: 0 }));
export const radioVol = () => Number(localStorage.getItem('db.radioVol') || 0.6);
export function setRadioVol(v: number) { localStorage.setItem('db.radioVol', String(v)); if (out) out.gain.value = v; }
export const STATIONS: [Station, string][] = [['dome', 'РАДИО «КУПОЛ» · 67,7'], ['wave', 'ВОЛНА ПУСТОШИ · 91,7']];

const DOME = [
  '«Купол-Строй» напоминает: дверь убежища — ваш лучший друг. Не открывайте её без смотрителя.',
  'Минутка бодрости! Три приседания — и вы на шаг ближе к счастливому завтра под куполом.',
  'Радиация не страшна тому, кто слушается старших. Смотритель всегда старше.',
  'Сегодня в кафетерии — паста «Восход». Помните: всё, что не съедено, вернётся завтра.',
  'Внимание жителям: слухи о «внешнем мире» сильно преувеличены. Мир — это мы.',
];
/** Новости Лёни: что отряд сделал (флаги) — свежие сверху; остальное — болтовня */
function waveLines(): string[] {
  const q = net.quest, f = q.flags, done = (id: string) => q.jobs?.some(j => j.id === id && j.state === 'done');
  const news: string[] = [];
  if (q.stage > CH1_LAST) news.push('Говорят, из Убежища 67 вышли какие-то ребята в синих пижамах. Синие пижамы, люди! В пустоши! Держите им дверь, если что.');
  if (f.tape2) news.push('В Солнечных Холмах снова пальба. Рейдеры пришли за лёгкой добычей, а добыча оказалась не лёгкой. Синие пижамы — один, рейдеры — ноль.');
  if (f.gate) news.push('Стража Брода пустила чужаков. Сёма из салуна уже ставит им отдельный стакан. Не разбейте, он у него один.');
  if (f.veraInfo) news.push('Кто-то в Броде расспрашивает про девушку с магнитофоном. Её видели у радиовышки «Волна». Да-да, у моей вышки. Привет, Вера, если слышишь!');
  if (f.sheriffDone) news.push('Гули под мостом больше не воют. Шериф Колт улыбнулся. Записываю дату: такое бывает раз в год.');
  if (f.mayorDone) news.push('Баржа мэра больше не тонет. Мэр Ковыль говорит — его заслуга. Мэр Ковыль всегда так говорит.');
  if (f.valetDone) news.push('Валет проиграл в «Девятку». Валет! Проиграл! Кто-то из новеньких считает карты лучше него.');
  if (f.caravan) news.push('Караван у шоссе отбился — помогли проходящие. Торговцы Брода теперь делают им скидку. Мне бы так.');
  if (f.radGlow) news.push('Говорят, в долине видели синих пижам, которые светятся в темноте. Без фонариков! Фельдшер Бинт на Горе Мусора передаёт: Рад-Вон ещё есть.');
  if (done('spiky')) news.push('Шипастого больше нет. Рейдеры на востоке долины ищут нового главаря. Кандидатов мало — желающих жить больше.');
  if (done('roadpost')) news.push('Пошлины на шоссе №7 отменены. Не мэром — пулями. Ездите спокойно.');
  if (done('watertower')) news.push('Водокачка снова наша. Пейте воду, ребята. Только кипятите. И не спрашивайте, что там плавало.');
  if (q.ev) news.push(`Срочно с дороги: ${EVENTS[q.ev.kind].name.toLowerCase()}. ${EVENTS[q.ev.kind].radio}`);
  for (const r of npcReactions('dj', net.legends.flags, f)) news.push(r.line);
  const chat = [
    'Это Кривой Лёня, Волна Пустоши. Если вы меня слышите — вы живы. Поздравляю, это уже немало.',
    'Сирена отвыла — значит, мы ещё живы. Пора снова в путь.',
    'Совет дня: не пейте из реки Медянки. Совет дня номер два: не ешьте то, что пьёт из реки Медянки.',
    `На доске заказов Брода — работа: ${JOBS.map(j => j.title.split(':').pop()!.trim().toLowerCase()).slice(0, 3).join(', ')}. Крышки сами себя не заработают.`,
    'А сейчас — музыка. Её написал мой сосед. Сосед — это я.',
  ];
  const w = net.legends.flags;
  if (f.m09_call && !f.m09_done) news.push('Убежище 67 просит помощи. Да, то самое, где двести лет не отвечали. Ребята в синем, это ведь ваши?');
  if (f.m09_done) news.push(f.m09_open ? 'Убежище 67 открыло дверь и продаёт таблетки по накладной. Подпись в трёх местах, зато улыбаются.' : f.m09_close ? 'Убежище 67 снова закрыто. Теперь по собственному желанию, и это, говорят, совсем другое чувство.' : 'Убежище 67 работает на новых хозяев. Я их знаю. Думал, что знаю.');
  if (f.m10_call && !f.m10_done) news.push('Отель «Зенит» ищет гостей с крепкими нервами и сварочным аппаратом. Завтрака нет с семьдесят седьмого.');
  if (f.m10_done) news.push('В «Зените» дали воду. Постояльцы двести лет ждали душа. Очередь интеллигентная, по алфавиту.');
  if (f.h1_done) news.push(w.h1_end === 'clean' ? 'Синдикат «Сияние» потерял сейф. Не ограбили, именно потерял. Охрана уверяет, что утром он был.' : 'На Восточном шоссе остановили кассу Синдиката. Никого не осуждаю. У меня в эфире вообще никого не осуждают, кроме погоды.');
  if (f.h2_done) news.push(w.h2_zav === 'work' ? 'Банк «Первый Атомный» открылся после двухсотлетнего обеда. Золота нет, зато управляющий вежливый.' : 'Банк «Первый Атомный» ограбили. Вкладчики не пострадали: последний вкладчик умер двести лет назад.');
  if (f.h3_done) news.push(w.h3_end === 'clean' ? 'В форте «Арсенал-9» пересчитали ящики. Потом пересчитали ещё раз. Кладовщица говорит, что с наукой не спорят.' : 'Орден ищет людей, которые вынесли его шахту. Приметы: двое, руки заняты.');
  if (f.m12_done) news.push('Над долиной замечен вертолёт. Не прячьтесь, это наши. Машут рукой — помашите в ответ.');
  if (f.m13_door && !f.m13_done) news.push('Белый портал на востоке открылся. Кто-то помыл его даже изнутри. Мне одному от этого не по себе?');
  if (w.m13_end === 'off') news.push('Из Убежища 12 вышли люди. Стояли под небом и ждали, когда оно кончится. Дайте им шляпы, у них сгорят носы.');
  if (w.m13_end === 'reform') news.push('На моей частоте теперь каждый вечер кто-то читает имена. Двести двенадцать. Я не глушу. Я выключаю музыку.');
  if (w.m13_end === 'deal') news.push('Убежище 12 приглашает гостей. Чисто, вежливо, кормят. Я спросил, отпускают ли. Сказали: «Конечно, после ужина».');
  if (f.m14_done) news.push(END14[w.m14_ending as End14]?.radio.replace('Говорит «Волна». ', '') ?? 'Вода пошла.', 'Говорят, у плотины «Ясное» девушка пьёт чай и пишет в журнал слово «чисто». Каждый день. Вера, привет.');
  return [...news.reverse().slice(0, 3), ...(f.m14_done ? chat.filter(l => !l.includes('не пейте из реки')) : chat)];
}

// ——— процедурная музыка ———
let ctx: AudioContext | null = null, out: GainNode | null = null, timer = 0, beat = 0;
const PROG = [[0, 4, 7, 11], [5, 9, 12, 16], [2, 5, 9, 12], [7, 11, 14, 17]];   // Imaj7–IVmaj7–ii7–V7
function note(f: number, t: number, len: number, type: OscillatorType, vol: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  o.connect(g).connect(out!); o.start(t); o.stop(t + len + 0.05);
}
function noise(t: number, len: number, vol: number, hp = 4000) {
  const b = ctx!.createBuffer(1, Math.max(1, Math.floor(ctx!.sampleRate * len)), ctx!.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
  f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(out!); s.start(t);
}
function schedule(st: Station, clean: boolean) {
  if (!ctx || !out) return;
  const bpm = st === 'dome' ? 96 : 132, spb = 60 / bpm, root = st === 'dome' ? 261.6 : 220, t0 = ctx.currentTime + 0.05;
  for (let i = 0; i < 4; i++) {
    const b = beat++, t = t0 + i * spb, chord = PROG[Math.floor(b / 8) % 4], hz = (s: number) => root * Math.pow(2, s / 12);
    const swing = b % 2 ? spb * 0.16 : 0;
    if (clean) {
      if (b % 2 === 0) chord.forEach(s => note(hz(s), t, spb * 1.6, st === 'dome' ? 'sine' : 'triangle', 0.035));                        // аккорд
      note(hz(chord[(b >> 1) % 4] - 24), t, spb * 0.9, 'triangle', 0.09);                                                              // шагающий бас
      if (st === 'wave' && Math.random() < 0.55) note(hz(chord[Math.floor(Math.random() * 4)] + 12 + (Math.random() < 0.3 ? 2 : 0)), t + swing, spb * 0.6, 'square', 0.018);   // мелодия
      noise(t + swing, 0.06, 0.05);                                                                                                     // щёточки
    }
    if (Math.random() < (clean ? 0.25 : 1)) noise(t + Math.random() * spb, clean ? 0.01 : spb, clean ? 0.04 : 0.06, clean ? 2000 : 300);   // треск / помехи
  }
}
function start(st: Station, clean: () => boolean) {
  stop();
  ctx ??= new AudioContext(); void ctx.resume();
  out = ctx.createGain(); out.gain.value = radioVol();
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;     // «транзисторный» звук
  out.connect(lp).connect(ctx.destination);
  const spb = 60 / (st === 'dome' ? 96 : 132);
  schedule(st, clean()); timer = window.setInterval(() => schedule(st, clean()), spb * 4000);
}
function stop() { clearInterval(timer); if (out) { const o = out; o.gain.setTargetAtTime(0, ctx!.currentTime, 0.05); setTimeout(() => o.disconnect(), 300); out = null; } }

const surface = () => levelAt(net.me.x) === 4;
/** Приём: «Купол» — только под землёй, «Волна» — только на поверхности; иначе помехи */
export const clean = (st: Station) => st === 'dome' ? !surface() : surface();
/** Что сейчас говорят на станции */
export function radioLine(st: Station, line: number) {
  const ok = clean(st), lines = st === 'dome' ? (net.routine.siren ? ['Это проверка системы оповещения. Это только проверка. Оставайтесь на местах.'] : DOME) : waveLines();
  return ok ? (st === 'wave' ? 'Кривой Лёня: ' : '') + lines[line % lines.length] : st === 'dome' ? 'Ш-ш-ш… «Купол-Строй» напоми… ш-ш… (сюда сигнал убежища не достаёт)' : 'Ш-ш-ш… (под землёй ловятся только помехи — «Волна» слышна на поверхности)';
}
const talking = () => { const s = speaking.get('Кривой Лёня'); return !!s && performance.now() < s.until; };
/** Играет выбранную станцию и листает реплики: одна на экран — в игре или на телефоне */
export function RadioEngine() {
  const st = useRadio(s => s.st);
  useEffect(() => { if (st) start(st, () => clean(st)); else stop(); return () => stop(); }, [st]);
  useEffect(() => { if (!st) return; const t = setInterval(() => { if (!talking()) useRadio.setState(s => ({ line: s.line + 1 })); }, 11000); return () => clearInterval(t); }, [st]);
  // Лёню слышно, а не только видно: читает вслух, если приём чистый и никто рядом не говорит
  const line = useRadio(s => s.line);
  useEffect(() => {
    if (st !== 'wave' || !clean('wave') || net.mednogorsk?.l10?.live || [...speaking.values()].some(s => performance.now() < s.until)) return;
    void speak('Кривой Лёня', radioLine('wave', line).replace(/^Кривой Лёня: /, ''));
  }, [st, line]);
  return null;
}
export function Radio() {
  const { st, line } = useRadio();
  useEffect(() => onKey(c => { if (c === 'KeyN' && net.hasPip) useRadio.setState(s => ({ st: s.st === null ? 'dome' : s.st === 'dome' ? 'wave' : null })); }), []);
  return <><RadioEngine />{st && <div className="panel radio">
    <b>{STATIONS.find(s => s[0] === st)![1]}</b> <span className="muted">· <kbd>{kb('KeyN')}</kbd>{st === 'dome' ? 'след. станция' : 'выключить'}</span>
    <div>{radioLine(st, line)}</div>
  </div>}</>;
}
