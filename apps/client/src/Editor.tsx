// Редактор жителя: медотсек, персонаж на подиуме, вкладки слева, имя и итог справа. См. docs/systems/character-creator.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SKIN_TONES, MOODS, GAITS, VOICES, HAIR_COLORS, TRIM_COLORS, SUITS, HAIRSTYLES, STATS, SKILLS, BACKGROUNDS, STAT_MIN, STAT_MAX, TAGS,
  freePoints, skillValue, derived, randomLook, randomProfile, GOST, GOST_TEACHER, gostResult, gostVerdict, type Look, type Profile } from '@db/shared';
import { useHero } from './hero';
import { useUI } from './store';
import { useCharacter } from './char/useCharacter';
import { join } from './join';
import { grunt } from './voice';
import { Static, Stencil, type Build } from './Vault';
import { makePortal, makePlug } from './VaultDoor';

type Tab = 'body' | 'hair' | 'suit' | 'manner' | 'stats' | 'gost' | 'skills' | 'bg';
/** Шаги по порядку, сгруппированы: внешность → личность → личное дело */
const GROUPS: [string, [Tab, string][]][] = [
  ['ВНЕШНОСТЬ', [['body', 'Тело'], ['hair', 'Волосы'], ['suit', 'Комбинезон'], ['manner', 'Манеры']]],
  ['ЛИЧНОСТЬ', [['stats', 'Профиль'], ['gost', 'Тест Г.О.С.Т.'], ['skills', 'Навыки']]],
  ['ЛИЧНОЕ ДЕЛО', [['bg', 'Предыстория']]],
];
const TABS: [Tab, string][] = GROUPS.flatMap(g => g[1]);
/** Камера медотсека: кнопки «Лицо / Рост / Спина», Q и E поворачивают, мышь тянет */
const edCam = { yaw: 0.35, dist: 4.4, focus: 'body' as 'face' | 'body' };
/** Пролог M00: редактор — это «воспоминания» выпускника. Сцена и реплика наставника для каждой вкладки */
const SCENES: Record<Tab, [string, string, string]> = {
  body: ['медотсек · осмотр', 'Доктор Мирский', 'Ну-с, проверим, как вы выросли. Повернитесь. Ещё. Прекрасно — девятнадцать лет под землёй вам к лицу.'],
  manner: ['медотсек · осмотр', 'Доктор Мирский', 'Улыбнитесь. Нет, не так. Пройдитесь до двери и обратно: по походке я узнаю о вас больше, чем по анализам.'],
  hair: ['медотсек · осмотр', 'Доктор Мирский', 'Причёска — единственное, что в убежище можно выбрать без заявления в трёх экземплярах.'],
  suit: ['медотсек · осмотр', 'Доктор Мирский', 'Комбинезон по размеру? Цвет окантовки — ваш: по нему вас найдут… в списках, разумеется.'],
  stats: ['спортзал · ПРОФИЛЬ', 'Тренер Кузьма', 'Семь тренажёров — семь характеристик! Гиря — сила, бинокль — восприятие, эспандер — ловкость. Очки не оставлять!'],
  gost: ['класс · тест Г.О.С.Т.', GOST_TEACHER, 'Гражданский Оценочный Стандартный Тест. Шесть ситуаций, честные ответы. Списывать у соседа бесполезно — у него другой вариант.'],
  skills: ['класс · профильные навыки', GOST_TEACHER, 'Тест подсказал, кем вам быть. Купол-Строй разрешает не согласиться. Один раз.'],
  bg: ['атриум · личное дело', 'Смотритель', 'Ваше личное дело. Я лично прочитал каждое. Ну, почти каждое.'],
};
const PROLOGUE_KEY = (id: string) => `db.prologue.${id}`;
const POSES: [string, string][] = [['idle', 'Стоит'], ['pistolIdle', 'Стойка'], ['dance', 'Танец'], ['talk', 'Болтает']];

export function Editor() {
  const [tab, setTabRaw] = useState<Tab>('body');
  const [seen, setSeen] = useState<Set<Tab>>(() => new Set(useHero.getState().saved ? TABS.map(t => t[0]) : ['body']));
  const [view, setView] = useState<'face' | 'body' | 'back'>('body');
  const setTab = (t: Tab) => { setTabRaw(t); setSeen(v => new Set(v).add(t)); camTo(t === 'hair' ? 'face' : t === 'suit' && view === 'back' ? 'back' : 'body'); };
  const camTo = (v: 'face' | 'body' | 'back') => { setView(v); edCam.focus = v === 'face' ? 'face' : 'body'; edCam.dist = v === 'face' ? 1.5 : 4.4; edCam.yaw = v === 'back' ? Math.PI + 0.35 : v === 'face' ? 0.15 : 0.35; };
  const [pose, setPose] = useState('idle');
  useEffect(() => { camTo('body'); }, []);
  const { look, profile, name, setLook, setProfile, setName, save, saved, heroId } = useHero();
  const { connecting, error, set } = useUI();
  const free = freePoints(profile), tagsOk = profile.tags.length === TAGS;
  const problem = free > 0 ? `Распределите очки ПРОФИЛЯ: осталось ${free}` : free < 0 ? `Перерасход очков ПРОФИЛЯ: ${-free}` : !tagsOk ? `Выберите ${TAGS} профильных навыка (сейчас ${profile.tags.length})` : '';
  // первый раз — сцена дня рождения и ночь в серверной (пролог M00), потом побег; повторно — сразу в игру
  const go = async () => {
    if (problem) { setTab(free ? 'stats' : 'skills'); return; }
    save();
    if (!localStorage.getItem(PROLOGUE_KEY(heroId))) { set({ screen: 'prologue' }); return; }
    await join();
  };
  // отмена: Ctrl+Z возвращает прошлую внешность, ПРОФИЛЬ и имя (подряд идущие движения ползунка — один шаг)
  const hist = useRef<{ look: Look; profile: Profile; name: string }[]>([]), last = useRef({ look, profile, name, at: 0 }), undoing = useRef(false);
  const [, bumpHist] = useState(0);
  useEffect(() => {
    const p = last.current; if (p.look === look && p.profile === profile && p.name === name) return;
    if (undoing.current) undoing.current = false;
    else if (performance.now() - p.at > 500) { hist.current = [...hist.current.slice(-49), { look: p.look, profile: p.profile, name: p.name }]; bumpHist(n => n + 1); }
    last.current = { look, profile, name, at: performance.now() };
  }, [look, profile, name]);
  const undo = () => { const h = hist.current.pop(); if (!h) return; undoing.current = true; setLook(h.look); setProfile(h.profile); setName(h.name); bumpHist(n => n + 1); };
  const idx = TABS.findIndex(t => t[0] === tab), step = (d: number) => setTab(TABS[Math.max(0, Math.min(TABS.length - 1, idx + d))][0]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement).tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
      if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo(); return; }
      if (e.code === 'KeyQ') edCam.yaw -= 0.5; if (e.code === 'KeyE') edCam.yaw += 0.5;
      if (e.code === 'Enter' && t !== 'BUTTON') go();   // Enter на кнопке — это нажатие кнопки, а не «в убежище»
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  const mark = (t: Tab) => (t === 'stats' && free !== 0) || (t === 'skills' && !tagsOk) ? 'bad' : seen.has(t) ? 'ok' : '';
  return (
    <div className="editor">
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
        <Medbay look={look} pose={pose} />
      </Canvas>
      <div className="edtitle">ЖИТЕЛЬ УБЕЖИЩА 67<small>{SCENES[tab][0]}</small></div>
      <div className="npcline"><b>{SCENES[tab][1]}:</b> {SCENES[tab][2]}</div>
      <div className="edwrap">
        <nav className="panel edrail">{GROUPS.map(([g, list]) => <div key={g} className="edgroup"><small>{g}</small>
          {list.map(([t, n]) => <button key={t} className={`${tab === t ? 'on' : ''} ${mark(t)}`} onClick={() => setTab(t)}><i className="mk">{mark(t) === 'bad' ? '!' : mark(t) === 'ok' ? '✓' : '○'}</i>{n}</button>)}</div>)}</nav>
        <div className="panel edpanel">
          <LookFields tab={tab} look={look} setLook={setLook} pose={pose} setPose={setPose} split />
          {tab === 'stats' && <Stats profile={profile} onChange={setProfile} />}
          {tab === 'gost' && <Gost profile={profile} onApply={tags => { setProfile({ ...profile, tags }); setTab('skills'); }} />}
          {tab === 'skills' && <Skills profile={profile} onChange={setProfile} />}
          {tab === 'bg' && <>
            <h3>ПРЕДЫСТОРИЯ</h3>
            {BACKGROUNDS.map(([n, d], i) => <div key={n} className={`bgcard${profile.bg === i ? ' on' : ''}`} onClick={() => setProfile({ ...profile, bg: i })}><b>{n}</b><div>{d}</div></div>)}
          </>}
          <div className="edsteps">
            <button className="btn" disabled={idx === 0} onClick={() => step(-1)}>← Назад</button>
            <span>шаг {idx + 1} из {TABS.length}</span>
            {idx < TABS.length - 1 ? <button className="btn" onClick={() => step(1)}>Далее →</button> : <button className="btn primary" disabled={connecting} onClick={go}>В убежище</button>}
          </div>
        </div>
      </div>
      <div className="panel edside">
        <header>ЖИТЕЛЬ</header>
        <div className="body">
          <label className="lbl">Имя<input className="txt" maxLength={20} value={name} placeholder="Житель" onChange={e => setName(e.target.value)} /></label>
          <Derived profile={profile} />
          <div className="row2">
            <button className="btn" disabled={!hist.current.length} onClick={undo} title="Ctrl+Z">ОТМЕНИТЬ</button>
            <button className="btn" onClick={() => setLook(randomLook())} title="Правдоподобная внешность">СЛУЧАЙНО</button>
            <button className="btn" onClick={() => { setLook(randomLook(true)); setProfile(randomProfile()); }} title="Крайние значения ради смеха">ХАОС</button>
          </div>
          {problem && <div className="warn">{problem}</div>}
          {error && <div className="err">{error}</div>}
          <button className="btn primary" disabled={connecting} onClick={go}>{connecting ? 'ПОДКЛЮЧЕНИЕ…' : <><kbd>Enter</kbd>В УБЕЖИЩЕ</>}</button>
          {saved && <button className="btn" onClick={() => { save(); set({ screen: 'lobby', error: '' }); }}>СОХРАНИТЬ И НАЗАД</button>}
        </div>
      </div>
      <div className="edcam">{([['face', 'Лицо'], ['body', 'Рост'], ['back', 'Спина']] as const).map(([v, n]) => <button key={v} className={view === v ? 'on' : ''} onClick={() => camTo(v)}>{n}</button>)}<span><kbd>Q</kbd><kbd>E</kbd> повернуть · колесо — ближе</span></div>
      <div className="hints"><span>Перетаскивание — повернуть</span><span><kbd>Ctrl</kbd><kbd>Z</kbd>отменить</span><span><kbd>Enter</kbd>в убежище</span></div>
    </div>
  );
}

// ——— элементы панели ———
/** Вкладки внешности: редактор жителя и зеркало в игре */
export function LookFields({ tab, look, setLook, pose, setPose, split }: { tab: string; look: Look; setLook: (p: Partial<Look>) => void; pose?: string; setPose?: (p: string) => void; split?: boolean }) {
  const manner = tab === 'manner' || (tab === 'body' && !split);   // в редакторе характер — отдельный шаг «Манеры», в зеркале — вместе с телом
  return <>
          {tab === 'body' && <>
            <h3>ТЕЛО</h3>
            <Seg label="Тип фигуры" value={look.sex} opts={[['m', 'Мужской'], ['f', 'Женский']]} onPick={v => setLook({ sex: v, hair: HAIRSTYLES[v][0][0], beard: v === 'f' ? false : look.beard })} />
            <Slider label="Рост" value={look.height} min={0.92} max={1.08} step={0.01} fmt={v => `${Math.round(v * 178)} см`} onChange={v => setLook({ height: v })} />
            <Slider label="Телосложение" value={look.build} min={0} max={1} step={0.01} fmt={v => v < 0.33 ? 'худощавое' : v < 0.66 ? 'среднее' : 'крепкое'} onChange={v => setLook({ build: v })} />
            <Swatches label="Тон кожи" value={look.skin} list={SKIN_TONES} onPick={v => setLook({ skin: v })} />
          </>}
          {manner && <>
            <h3>ХАРАКТЕР</h3>
            <Seg label="Выражение лица" value={look.mood ?? 'calm'} opts={MOODS.map(m => [m[0], m[1]])} onPick={v => setLook({ mood: v })} wrap />
            <Seg label="Походка" value={look.gait ?? 'plain'} opts={GAITS.map(m => [m[0], m[1]])} onPick={v => { setLook({ gait: v }); setPose?.('walk'); }} wrap />
            <Seg label="Голос" value={look.voice ?? 'mid'} opts={VOICES.map(m => [m[0], m[1]])} onPick={v => { setLook({ voice: v }); grunt({ ...look, voice: v }); }} wrap />
            {setPose && <><h3>ПОЗА НА ПОДИУМЕ</h3>
            <Seg label="" value={pose ?? 'idle'} opts={POSES} onPick={setPose} /></>}
          </>}
          {tab === 'hair' && <>
            <h3>ВОЛОСЫ</h3>
            <Seg label="Причёска" value={look.hair} opts={HAIRSTYLES[look.sex]} onPick={v => setLook({ hair: v })} wrap />
            <Swatches label="Цвет" value={look.hairColor} list={HAIR_COLORS} onPick={v => setLook({ hairColor: v })} />
            {look.sex === 'm' && <Seg label="Борода" value={look.beard} opts={[[false, 'Нет'], [true, 'Есть']]} onPick={v => setLook({ beard: v })} />}
          </>}
          {tab === 'suit' && <>
            <h3>КОМБИНЕЗОН</h3>
            <Swatches label="Ткань" value={look.suit} list={SUITS.map(s => s[0])} titles={SUITS.map(s => s[1])} onPick={v => setLook({ suit: v })} />
            <Swatches label="Окантовка — ваш цвет в игре" value={look.trim} list={TRIM_COLORS} onPick={v => setLook({ trim: v })} />
            <div className="field"><label>Номер на спине</label><input className="txt" maxLength={3} value={look.num} onChange={e => setLook({ num: e.target.value.replace(/[^0-9A-Za-zА-Яа-яЁё]/g, '') })} /></div>
            <Slider label="Потёртость" value={look.dirt} min={0} max={1} step={0.01} fmt={v => `${Math.round(v * 100)}%`} onChange={v => setLook({ dirt: v })} />
            <div className="statdesc">Цвет окантовки — ваш цвет на компасе и в чате. Если напарник уже выбрал такой, сервер выдаст свободный.</div>
          </>}
  </>;
}
function Seg<T extends string | boolean>({ label, value, opts, onPick, wrap }: { label: string; value: T; opts: [T, string][]; onPick: (v: T) => void; wrap?: boolean }) {
  return <div className="field">{label && <label>{label}</label>}<div className={wrap ? 'chips' : 'seg'}>{opts.map(([v, t]) => <button key={String(v)} className={v === value ? 'on' : ''} onClick={() => onPick(v)}>{t}</button>)}</div></div>;
}
function Slider({ label, value, min, max, step, fmt, onChange }: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void }) {
  return <div className="field"><label>{label} <b>{fmt(value)}</b></label><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} /></div>;
}
function Swatches({ label, value, list, titles, onPick }: { label: string; value: string; list: string[]; titles?: string[]; onPick: (v: string) => void }) {
  return <div className="field"><label>{label}</label><div className="swatches">{list.map((c, i) => <i key={c} title={titles?.[i]} className={c === value ? 'on' : ''} style={{ background: c }} onClick={() => onPick(c)} />)}</div></div>;
}
function Stats({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const [hover, setHover] = useState(0);
  const free = freePoints(profile);
  const bump = (k: typeof STATS[number][0], d: number) => {
    setHover(STATS.findIndex(x => x[0] === k));
    const v = profile.stats[k] + d; if (v < STAT_MIN || v > STAT_MAX || (d > 0 && free <= 0)) return;
    onChange({ ...profile, stats: { ...profile.stats, [k]: v } });
  };
  return <>
    <h3>ПРОФИЛЬ</h3>
    <div className={`pool${free ? ' left' : ''}`}>Свободные очки: <b>{free}</b></div>
    {STATS.map(([k, n], i) => (
      <div key={k} className="statrow" onMouseEnter={() => setHover(i)}>
        <b title={n}>{k}</b>
        <div className="pips">{Array.from({ length: 10 }, (_, j) => <i key={j} className={j < profile.stats[k] ? 'on' : ''} />)}</div>
        <button onClick={() => bump(k, -1)} disabled={profile.stats[k] <= STAT_MIN}>−</button><span>{profile.stats[k]}</span><button onClick={() => bump(k, 1)} disabled={free <= 0 || profile.stats[k] >= STAT_MAX}>+</button>
      </div>))}
    <div className="statdesc"><b>{STATS[hover][1]}.</b> {STATS[hover][2]}</div>
  </>;
}
function Skills({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const toggle = (n: string) => {
    const has = profile.tags.includes(n);
    if (!has && profile.tags.length >= TAGS) return;
    onChange({ ...profile, tags: has ? profile.tags.filter(t => t !== n) : [...profile.tags, n] });
  };
  return <>
    <h3>НАВЫКИ · профильные {profile.tags.length}/{TAGS}</h3>
    {SKILLS.map(([n, a]) => { const on = profile.tags.includes(n); return (
      <div key={n} className={`skill${on ? ' tag2' : ''}`} onClick={() => toggle(n)}><span>{on ? '• ' : ''}{n}<em>{a}</em></span><span>{skillValue(profile, n)}</span></div>); })}
    <div className="statdesc">Профильный навык +15. Проверки в диалогах берутся у лучшего из вас двоих рядом — договоритесь о ролях.</div>
  </>;
}
/** Тест Г.О.С.Т.: 6 ситуаций, клавиши 1–4; итог — 3 рекомендованных профильных навыка (принять или выбрать самому) */
function Gost({ profile, onApply }: { profile: Profile; onApply: (tags: string[]) => void }) {
  const [ans, setAns] = useState<number[]>([]);
  const i = ans.length, done = i >= GOST.length, rec = done ? gostResult(ans, profile) : [];
  useEffect(() => {
    const k = (e: KeyboardEvent) => { const m = /^Digit([1-4])$/.exec(e.code); if (m && !done && (e.target as HTMLElement).tagName !== 'INPUT') setAns(a => [...a, +m[1] - 1]); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [done]);
  if (done) return <>
    <h3>РЕЗУЛЬТАТ Г.О.С.Т.</h3>
    {rec.map((n, k) => <div key={n} className="skill tag2"><span>{n}<em>{k === 0 ? 'ведущий' : 'рекомендован'}</em></span><span>{skillValue({ ...profile, tags: rec }, n)}</span></div>)}
    <div className="statdesc"><b>{GOST_TEACHER}:</b> «{gostVerdict(rec[0])}»</div>
    <div className="row2 pad"><button className="btn primary" onClick={() => onApply(rec)}>ПРИНЯТЬ НАВЫКИ</button><button className="btn" onClick={() => setAns([])}>ЗАНОВО</button></div>
  </>;
  const q = GOST[i];
  return <>
    <h3>ВОПРОС {i + 1} ИЗ {GOST.length}</h3>
    <div className="gostq">{q.q}</div>
    {q.a.map((a, k) => <div key={k} className="bgcard" onClick={() => setAns([...ans, k])}><b><kbd>{k + 1}</kbd> {a.text}</b></div>)}
    <div className="statdesc">Тест только советует: профильные навыки можно поменять во вкладке «Навыки».</div>
  </>;
}
function Derived({ profile }: { profile: Profile }) {
  const d = derived(profile);
  const rows = [['ХП', d.hp], ['ОД', d.ap], ['Вес', d.carry, ' кг'], ['Навыки/ур.', d.skillPts], ['Крит', d.crit, '%'], ['Сопр. рад.', d.radRes, '%']] as [string, number, string?][];
  // что изменилось от последнего щелчка — подсвечивается на пару секунд со стрелкой
  const prev = useRef(new Map<string, number>()), [moved, setMoved] = useState<Record<string, number>>({});
  useEffect(() => {
    const ch: Record<string, number> = {};
    for (const [k, v] of rows) { const p = prev.current.get(k); if (p !== undefined && p !== v) ch[k] = v - p; prev.current.set(k, v); }
    if (Object.keys(ch).length) { setMoved(ch); const t = setTimeout(() => setMoved({}), 1800); return () => clearTimeout(t); }
  }, [d.hp, d.ap, d.carry, d.skillPts, d.crit, d.radRes]);
  return <div className="derived">{rows.map(([k, v, u]) => <span key={k} className={moved[k] ? (moved[k] > 0 ? 'up' : 'down') : ''}>{k}<b>{moved[k] ? (moved[k] > 0 ? '▲ ' : '▼ ') : ''}{v}{u ?? ''}</b></span>)}</div>;
}

// ——— 3D: медотсек с подиумом ———
/** Житель на подиуме — для начального экрана: тот же медотсек, без панелей */
export function HeroStage({ look }: { look: Look }) {
  useEffect(() => { edCam.focus = 'body'; edCam.dist = 4.4; edCam.yaw = 0.35; }, []);
  return <Canvas className="stage3d" shadows="percentage" dpr={[1, 1.5]} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}>
    <Medbay look={look} pose="idle" gate />
  </Canvas>;
}
/** Задник начального экрана: гермодверь 67 за спиной жителя, рёбра зала, трубы и мигалки */
const GATE_Z = 2.4;
function makeGateHall(b: Build) {
  for (const s of [-1, 1]) {
    b.box('slab', s * 9.4, 3.2, -11.25, 10.9, 8, 0.62); b.box('rib', s * 4.15, 3.2, -10.8, 0.5, 8, 0.4); b.box('teal', s * 9.4, 0.7, -10.92, 10.8, 1.4, 0.06); b.box('yellow', s * 9.4, 1.45, -10.9, 10.8, 0.08, 0.06);
    for (const x of [6.4, 8.8, 11.2]) b.box('rib', s * x, 3.2, -10.84, 0.22, 8, 0.2);
    for (const [y, m, r] of [[4.7, 'pipe', 0.13], [5.1, 'copper', 0.07], [5.4, 'pipe', 0.09]] as const) b.cyl(m, s * 9.2, y, -10.6, r, 10, [0, 0, Math.PI / 2]);
    // шкаф пульта, бочки и ящики по бокам
    b.box('tech', s * 5.3, 0.95, -10.4, 1.3, 1.9, 0.7); b.box('black', s * 5.3, 1.45, -10.03, 1, 0.5, 0.03); b.box('amber', s * 5.45, 1.5, -10, 0.5, 0.12, 0.02); b.box('steel', s * 5.3, 1.02, -9.95, 1.1, 0.06, 0.34, [0.3, 0, 0]);
    b.box('wood', s * 7.4, 0.5, -9.9, 1, 1, 1, [0, s * 0.2, 0]); b.cyl('yellow', s * 8.7, 0.55, -9.8, 0.36, 1.1); b.cyl('rust', s * 9.5, 0.55, -10.1, 0.36, 1.1);
  }
  b.box('steel', 0, -0.02, -6, 26, 0.04, 12); b.box('hazard', 0, 0.012, -9.6, 8, 0.02, 0.3); for (const s of [-1, 1]) b.box('steel', s * 1.5, 0.03, -6.2, 0.14, 0.06, 7);
}
function Gate() {
  const lamp = useMemo(() => new THREE.MeshStandardMaterial({ color: '#301008', emissive: '#ff2a12', emissiveIntensity: 2 }), []), glow = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => { const k = 0.55 + 0.45 * Math.sin(clock.elapsedTime * 1.7); lamp.emissiveIntensity = 0.4 + k * 2.6; glow.current.intensity = 5 + k * 16; });
  return <group position={[0.44, -0.16, GATE_Z]}>
    <Static make={makeGateHall} /><Static make={makePortal} top={7} />
    <group position={[0, 2.75, -11.3]}><Static make={makePlug} /><Stencil text="6  7" pos={[0, 0, 0.42]} rot={[0, 0, 0]} w={2.6} h={1.5} color="#1b1404" /></group>
    {[-1, 1].map(s => <mesh key={s} position={[s * 3.35, 5.9, -10.6]} material={lamp}><sphereGeometry args={[0.16, 16, 12]} /></mesh>)}
    <pointLight ref={glow} position={[0, 6.2, -9.6]} color="#ff5a2a" distance={14} /><pointLight position={[0, 1.2, -7.4]} intensity={9} color="#ffc98a" distance={12} />
    <pointLight position={[-5, 5.5, -6]} intensity={14} color="#9fc4d8" distance={14} /><pointLight position={[5, 5.5, -6]} intensity={14} color="#9fc4d8" distance={14} />
  </group>;
}
function Medbay({ look, pose, gate }: { look: Look; pose: string; gate?: boolean }) {
  const { gl, scene, camera } = useThree();
  const ch = useCharacter(look, pose);
  const yaw = useRef(edCam.yaw), drag = useRef<number | null>(null);
  useEffect(() => { ch?.play(pose); }, [ch, pose]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = gate ? 0.16 : 0.45; scene.background = new THREE.Color('#0d1114'); scene.fog = gate ? new THREE.Fog('#070b0c', 9, 24) : new THREE.Fog('#0d1114', 8, 20);
    const el = gl.domElement;
    const down = (e: PointerEvent) => { drag.current = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (drag.current !== null) { edCam.yaw += (e.clientX - drag.current) * 0.01; yaw.current = edCam.yaw; drag.current = e.clientX; } };
    const up = () => { drag.current = null; };
    const wheel = (e: WheelEvent) => { edCam.dist = THREE.MathUtils.clamp(edCam.dist + e.deltaY * 0.002, 1.2, 5.5); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('wheel', wheel, { passive: true });
    return () => { env.dispose(); pm.dispose(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('wheel', wheel); };
  }, [gl, scene]);
  const look3 = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (!ch) return;
    ch.update(dt);
    yaw.current += (edCam.yaw - yaw.current) * (1 - Math.exp(-dt * 8));   // кнопки и Q/E поворачивают плавно
    ch.root.rotation.y = yaw.current; ch.look(camera.position);
    const focus = edCam.focus;
    // камера: персонаж чуть правее центра (слева панель), высота — по фокусу
    const h = (focus === 'face' ? 1.62 : 1.0) * look.height;
    const d = edCam.dist;
    const target = look3.set(-0.18 * d / 4.4 - 0.05, h, 0);
    camera.position.lerp(new THREE.Vector3(target.x, h + 0.08, d), 1 - Math.exp(-dt * 6));
    camera.lookAt(target.x, THREE.MathUtils.lerp(h, camera.position.y - 0.08, 0.5), 0);
  });
  return (
    <>
      <hemisphereLight args={['#cfe0ee', '#2a2418', gate ? 0.2 : 0.5]} />
      <spotLight position={[2.5, 5, 3]} angle={0.5} penumbra={0.6} intensity={60} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0002} />
      <pointLight position={[-2.5, 2.2, -1.5]} intensity={8} color="#58d4ff" />
      <pointLight position={[2.5, 1.6, -2]} intensity={6} color="#ffb000" />
      {ch && <primitive object={ch.root} />}
      <mesh position-y={-0.08} receiveShadow><cylinderGeometry args={[0.9, 1, 0.16, 48]} /><meshStandardMaterial color="#3d464d" metalness={0.7} roughness={0.35} /></mesh>
      <mesh position-y={0.002} rotation-x={-Math.PI / 2}><ringGeometry args={[0.82, 0.88, 48]} /><meshStandardMaterial color="#e8b83a" emissive="#e8b83a" emissiveIntensity={0.6} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.16} receiveShadow><circleGeometry args={[12, 48]} /><meshStandardMaterial color="#22292e" metalness={0.4} roughness={0.7} /></mesh>
      {gate ? <Gate /> : <>
      <mesh position={[0, 2.5, -4]}><boxGeometry args={[12, 5.5, 0.2]} /><meshStandardMaterial color="#4b5760" metalness={0.5} roughness={0.6} /></mesh>
      <mesh position={[0, 0.25, -3.88]}><boxGeometry args={[12, 0.1, 0.05]} /><meshStandardMaterial color="#9a7a2a" /></mesh>
      </>}
      {!ch && <mesh position-y={1}><capsuleGeometry args={[0.25, 1, 4, 12]} /><meshStandardMaterial color="#3d6fb0" transparent opacity={0.25} /></mesh>}
    </>
  );
}
