// Редактор жителя: медотсек, персонаж на подиуме, одно окно слева: имя с предупреждением, вкладки, кнопки. См. docs/systems/character-creator.md
import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SKIN_TONES, FACES, MARKS, MOODS, GAITS, VOICES, HAIR_COLORS, TRIM_COLORS, SUITS as BASE_SUITS, GOLD_SUIT, HAIRSTYLES, STATS, SKILLS, BACKGROUNDS, STAT_MIN, STAT_MAX, TAGS, ROLES, roleOf,
  freePoints, skillValue, derived, randomLook, GOST, GOST_TEACHER, gostResult, gostVerdict, type Look, type Profile } from '@db/shared';
import { useHero } from './hero';
import { useUI } from './store';
import { useCharacter } from './char/useCharacter';
import { join } from './join';
import { flagOn } from './net';
import { grunt } from './voice';
import { Poster, Screen, Static, Stencil, type Build } from './Vault';
import { Inst } from './Surface';
import { makePortal, makePlug } from './VaultDoor';

/** Два шага: как выглядит и кем был. Внутри первого — четыре вкладки внешности */
type Part = 'body' | 'hair' | 'suit' | 'manner';
type Step = 'look' | 'role';
const PARTS: [Part, string][] = [['body', 'Тело'], ['hair', 'Лицо'], ['suit', 'Костюм'], ['manner', 'Характер']];
/** Камера медотсека: мышь только поворачивает жителя; ближе и дальше — сама, по вкладке «Лицо» */
const FAR = 4.4, NEAR = 1.45, edCam = { yaw: 0.35, dist: FAR };
/** Пролог M00: редактор — это «воспоминания» выпускника. Сцена и реплика наставника для каждой вкладки */
const SCENES: Record<Part | 'role' | 'stats' | 'gost', [string, string, string]> = {
  body: ['медотсек · осмотр', 'Доктор Мирский', 'Ну-с, проверим, как вы выросли. Повернитесь. Ещё. Прекрасно — девятнадцать лет под землёй вам к лицу.'],
  manner: ['медотсек · осмотр', 'Доктор Мирский', 'Улыбнитесь. Нет, не так. Пройдитесь до двери и обратно: по походке я узнаю о вас больше, чем по анализам.'],
  hair: ['медотсек · осмотр', 'Доктор Мирский', 'Причёска — единственное, что в убежище можно выбрать без заявления в трёх экземплярах.'],
  suit: ['медотсек · осмотр', 'Доктор Мирский', 'Комбинезон по размеру? Цвет окантовки — ваш: по нему вас найдут… в списках, разумеется.'],
  stats: ['спортзал · ПРОФИЛЬ', 'Тренер Кузьма', 'Семь тренажёров — семь характеристик! Гиря — сила, бинокль — восприятие, эспандер — ловкость. Очки не оставлять!'],
  gost: ['класс · тест Г.О.С.Т.', GOST_TEACHER, 'Гражданский Оценочный Стандартный Тест. Шесть ситуаций, честные ответы. Списывать у соседа бесполезно — у него другой вариант.'],
  role: ['атриум · личное дело', 'Смотритель', 'Ваше личное дело. Я лично прочитал каждое. Ну, почти каждое.'],
};
const PROLOGUE_KEY = (id: string) => `db.prologue.${id}`;

const suits = () => flagOn('h4_gold') ? [...BASE_SUITS, GOLD_SUIT] : BASE_SUITS;
export function Editor() {
  const [step, setStepRaw] = useState<Step>('look'), [part, setPartRaw] = useState<Part>('body'), [mode, setMode] = useState<'roles' | 'own' | 'gost'>('roles');
  const setPart = (t: Part) => { setPartRaw(t); setPose('idle'); edCam.dist = t === 'hair' ? NEAR + 0.1 : FAR; edCam.yaw = t === 'hair' ? 0.15 : 0.35; };
  const setStep = (t: Step) => { setStepRaw(t); setPose('idle'); edCam.dist = FAR; if (t === 'role') setMode(m => m === 'gost' ? 'roles' : m); };
  const [pose, setPose] = useState('idle');
  const { look, profile, name, setLook, setProfile, setName, save, made, setMade, heroId } = useHero(), [chosen, setChosen] = useState(made);   // chosen — роль выбрана или собрана самим
  const { connecting, error, set } = useUI();
  const free = freePoints(profile), tagsOk = profile.tags.length === TAGS;
  const problem = !name.trim() ? 'Впишите имя' : !chosen ? 'Выберите, кем вы были в убежище' : free > 0 ? `Распределите очки ПРОФИЛЯ: осталось ${free}` : free < 0 ? `Перерасход очков ПРОФИЛЯ: ${-free}` : !tagsOk ? `Выберите ${TAGS} профильных навыка (сейчас ${profile.tags.length})` : '';
  // первый раз — сцена дня рождения и ночь в серверной (пролог M00), потом побег; повторно — сразу в игру
  const [sheet, setSheet] = useState<'stats' | 'skills'>('stats');
  const [nudge, setNudge] = useState(0);   // нажали «Создать», а чего-то не хватает — предупреждение мигает
  const go = async () => {
    if (problem) setNudge(n => n + 1);
    if (!name.trim()) { nameRef.current?.focus(); return; }
    if (problem) { setStep('role'); if (chosen) { setMode('own'); setSheet(free ? 'stats' : 'skills'); } return; }
    setMade(true);
    if (!localStorage.getItem(PROLOGUE_KEY(heroId))) { set({ screen: 'prologue' }); return; }
    await join();
  };
  const nameRef = useRef<HTMLInputElement>(null), noName = nudge > 0 && !name.trim();
  const next = () => { if (!name.trim()) { setNudge(n => n + 1); nameRef.current?.focus(); } else { setNudge(0); setStep('role'); } };
  const role = roleOf(profile), scene = SCENES[step === 'look' ? part : mode === 'roles' ? 'role' : mode === 'own' ? 'stats' : 'gost'];
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = (e.target as HTMLElement).tagName; if (t === 'INPUT' || t === 'TEXTAREA') return;
      if (e.code === 'KeyQ') edCam.yaw -= 0.5; if (e.code === 'KeyE') edCam.yaw += 0.5;
      if (e.code === 'Enter' && t !== 'BUTTON') { if (step === 'look') next(); else go(); }   // Enter на кнопке — это нажатие кнопки
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  });
  return (
    <div className="editor" onClick={e => { const a = document.activeElement as HTMLElement | null; if (e.detail && a?.tagName === 'BUTTON') a.blur(); }}>{/* щёлкнул мышью — Enter снова ведёт дальше */}
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        onCreated={({ gl, camera, scene }) => Object.assign(window, { __gl: gl, __cam: camera, __scene: scene })}>
        <Medbay look={look} pose={pose} />
      </Canvas>
      <div className="edtitle">ЖИТЕЛЬ УБЕЖИЩА 67<small>{scene[0]}</small></div>
      <div className="npcline"><b>{scene[1]}:</b> {scene[2]}</div>
      <div className="edwrap">
        <div className="panel edpanel">
          <div className="edhead">
            <label className={`edname${noName ? ' bad' : ''}`}>Имя<input ref={nameRef} className="txt" maxLength={20} value={name} placeholder="Как вас зовут" onChange={e => setName(e.target.value)} /></label>
            {noName && <div className="edwarn">Впишите имя — под ним вас увидят остальные</div>}
          </div>
          {step === 'look' && <nav className="edparts">{PARTS.map(([t, n]) => <button key={t} className={part === t ? 'on' : ''} onClick={() => setPart(t)}>{n}</button>)}</nav>}
          {step === 'role' && mode === 'own' && <nav className="edparts">{([['stats', 'Характеристики', free !== 0], ['skills', `Навыки ${profile.tags.length}/${TAGS}`, !tagsOk]] as const).map(([t, n, bad]) => <button key={t} className={`${sheet === t ? 'on' : ''}${bad ? ' bad' : ''}`} onClick={() => setSheet(t)}>{n}</button>)}</nav>}
          <div className="edbody" key={step + part + mode + sheet}>
          {step === 'look' && <>
            <LookFields tab={part} look={look} setLook={setLook} setPose={setPose} split />
          </>}
          {step === 'role' && mode === 'roles' && <>
            <h3>КЕМ ВЫ БЫЛИ В УБЕЖИЩЕ</h3>
            <div className="roles">{ROLES.map((r, i) => <button key={r.name} className={chosen && role === i ? 'on' : ''} onClick={() => { setProfile(structuredClone(r.profile)); setChosen(true); }}><b>{r.name}</b><span>{r.about}</span></button>)}</div>
            <h3>ПРЕДЫСТОРИЯ</h3>
            <div className="field edbg"><div className="chips">{BACKGROUNDS.map(([n], i) => <button key={n} className={profile.bg === i ? 'on' : ''} onClick={() => setProfile({ ...profile, bg: i })}>{n}</button>)}</div></div>
            <div className="statdesc">{BACKGROUNDS[profile.bg]?.[1]}</div>
            <div className="row2 pad edown"><button className={`btn${role < 0 && chosen ? ' on' : ''}`} onClick={() => { setMode('own'); setChosen(true); }}>Настроить самому</button><button className="btn" onClick={() => setMode('gost')}>Пройти тест</button></div>
          </>}
          {step === 'role' && mode === 'own' && (sheet === 'stats' ? <><Stats profile={profile} onChange={setProfile} /><div className="pad"><Derived profile={profile} /></div></> : <Skills profile={profile} onChange={setProfile} />)}
          {step === 'role' && mode === 'gost' && <Gost profile={profile} onApply={tags => { setProfile({ ...profile, tags }); setMode('own'); setChosen(true); }} />}
          </div>
          <div className="edfoot">
            {error && <div className="edwarn">{error}</div>}
            {step === 'role' && nudge > 0 && problem && name.trim() && <div className="edwarn">{problem}</div>}
            {step === 'look' ? <div className="row2">
              <button className="btn" onClick={() => setLook(randomLook())}>Случайный</button>
              <button className="btn primary big" onClick={next}><span>Дальше</span><kbd>Enter</kbd></button>
            </div> : <div className="row2">
              <button className="btn" onClick={() => (mode === 'roles' ? setStep('look') : setMode('roles'))}>← Назад</button>
              <button className="btn primary big" disabled={connecting} onClick={go}><span>{connecting ? 'Подключение…' : made ? 'В убежище' : 'Начать'}</span><kbd>Enter</kbd></button>
            </div>}
            {made && <button className="btn" onClick={() => { save(); set({ screen: 'lobby', error: '' }); }}>Сохранить и выйти в меню</button>}
          </div>
        </div>
      </div>
      <div className="hints"><span>Мышью — повернуть жителя</span></div>
    </div>
  );
}

// ——— элементы панели ———
/** Вкладки внешности: редактор жителя и зеркало в игре */
export function LookFields({ tab, look, setLook, setPose, split }: { tab: string; look: Look; setLook: (p: Partial<Look>) => void; setPose?: (p: string) => void; split?: boolean }) {
  const manner = tab === 'manner' || (tab === 'body' && !split);   // в редакторе характер — отдельный шаг «Манеры», в зеркале — вместе с телом
  return <>
          {tab === 'body' && <>
            <h3>ТЕЛО</h3>
            <Seg label="Тип фигуры" value={look.sex} opts={[['m', 'Мужской'], ['f', 'Женский']]} onPick={v => setLook({ sex: v, hair: HAIRSTYLES[v][0][0], beard: v === 'f' ? false : look.beard, mark: v === 'f' && look.mark === 'stubble' ? 'none' : look.mark })} />
            <Slider label="Рост" value={look.height} min={0.92} max={1.08} step={0.01} fmt={v => `${Math.round(v * 178)} см`} onChange={v => setLook({ height: v })} />
            <Slider label="Телосложение" value={look.build} min={0} max={1} step={0.01} fmt={v => v < 0.33 ? 'худощавое' : v < 0.66 ? 'среднее' : 'крепкое'} onChange={v => setLook({ build: v })} />
            <Swatches label="Тон кожи" value={look.skin} list={SKIN_TONES} onPick={v => setLook({ skin: v })} />
          </>}
          {manner && <>
            <h3>ХАРАКТЕР</h3>
            <Seg label="Выражение лица" value={look.mood ?? 'calm'} opts={MOODS.map(m => [m[0], m[1]])} onPick={v => setLook({ mood: v })} wrap />
            <Seg label="Походка" value={look.gait ?? 'plain'} opts={GAITS.map(m => [m[0], m[1]])} onPick={v => { setLook({ gait: v }); setPose?.('walk'); }} wrap />
            <Seg label="Голос" value={look.voice ?? 'mid'} opts={VOICES.map(m => [m[0], m[1]])} onPick={v => { setLook({ voice: v }); grunt({ ...look, voice: v }); }} wrap />

          </>}
          {tab === 'hair' && <>
            <h3>ЛИЦО</h3>
            <Seg label="Форма" value={look.face ?? 'base'} opts={FACES.map(m => [m[0], m[1]])} onPick={v => setLook({ face: v })} wrap />
            <Seg label="Приметы" value={look.mark ?? 'none'} opts={MARKS.filter(m => look.sex === 'm' || m[0] !== 'stubble').map(m => [m[0], m[1]])} onPick={v => setLook({ mark: v })} wrap />
            <h3>ВОЛОСЫ</h3>
            <Seg label="Причёска" value={look.hair} opts={HAIRSTYLES[look.sex]} onPick={v => setLook({ hair: v })} wrap />
            <Swatches label="Цвет" value={look.hairColor} list={HAIR_COLORS} onPick={v => setLook({ hairColor: v })} />
            {look.sex === 'm' && <Seg label="Борода" value={look.beard} opts={[[false, 'Нет'], [true, 'Есть']]} onPick={v => setLook({ beard: v })} />}
          </>}
          {tab === 'suit' && <>
            <h3>КОМБИНЕЗОН</h3>
            <Swatches label="Ткань" value={look.suit} list={suits().map(s => s[0])} titles={suits().map(s => s[1])} onPick={v => setLook({ suit: v })} />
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
    <div className="statdesc">Выберите {TAGS} профильных навыка: каждый сразу на 15 выше. В разговорах проверяется лучший из тех, кто рядом, так что договоритесь о ролях.</div>
    <div className="skills2">{SKILLS.map(([n, a]) => { const on = profile.tags.includes(n); return (
      <div key={n} className={`skill${on ? ' tag2' : ''}`} onClick={() => toggle(n)}><span>{on ? '• ' : ''}{n}<em>{a}</em></span><span>{skillValue(profile, n)}</span></div>); })}</div>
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
    <div className="statdesc">Тест только советует: профильные навыки можно поменять потом.</div>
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
  useEffect(() => { edCam.dist = FAR; edCam.yaw = 0.35; }, []);
  return <Canvas className="stage3d" shadows="percentage" dpr={[1, 1.5]} camera={{ fov: 30, near: 0.1, far: 60 }} gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
    onCreated={({ gl, camera, scene }) => Object.assign(window, { __gl: gl, __cam: camera, __scene: scene })}>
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
/** Медотсек: стена с приборами, смотровое окно в атриум, рентген, капсула, шкафы и койка за ширмой. Житель стоит у сканера */
const BACK = -3.7;
function makeMedRoom(b: Build) {
  const z = BACK, F = -0.16;
  b.box('tile', 0, F - 0.02, -2, 16, 0.04, 12);
  // стена: панели, цоколь, рёбра; в середине — проём окна 3.6 × 1.5
  for (const s of [-1, 1]) { b.box('cream', s * 4.9, 1.9, z, 6.2, 4.2, 0.2); b.box('green', s * 4.9, 0.45, z + 0.12, 6.2, 1.2, 0.05); b.box('yellow', s * 4.9, 1.08, z + 0.15, 6.2, 0.05, 0.03); }
  b.box('cream', 0, 0.5, z, 3.6, 1.4, 0.2); b.box('green', 0, 0.45, z + 0.12, 3.6, 1.2, 0.05); b.box('yellow', 0, 1.08, z + 0.15, 3.6, 0.05, 0.03); b.box('cream', 0, 3.4, z, 3.6, 1.2, 0.2);
  for (const x of [-7, -4.6, -1.95, 1.95, 4.6, 7]) b.box('rib', x, 1.9, z + 0.16, 0.2, 4.2, 0.16);
  b.box('rib', 0, 1.24, z + 0.16, 3.8, 0.12, 0.24); b.box('rib', 0, 2.78, z + 0.16, 3.8, 0.12, 0.24); b.box('rib', 0, 2, z + 0.1, 0.07, 1.5, 0.1);
  b.box('ceil', 0, 3.95, -2, 16, 0.1, 12); for (const x of [-3.2, 0, 3.2]) { b.box('dark', x, 3.84, -2, 0.5, 0.12, 2.6); b.box('cold', x, 3.77, -2, 0.32, 0.03, 2.4); }
  for (const [y, m, r] of [[3.35, 'pipe', 0.09], [3.55, 'copper', 0.05]] as const) b.cyl(m, 4.6, y, z + 0.28, r, 5.2, [0, 0, Math.PI / 2]);
  // за окном — атриум: ярусы, перила, тёплые окна кают
  b.box('dark', 0, 2, z - 7, 14, 7, 0.2); for (const y of [0.9, 2.5, 4.1]) { b.box('slab', 0, y, z - 5.6, 13, 0.16, 2.4); b.box('rail', 0, y + 0.9, z - 4.45, 13, 0.05, 0.05); for (let x = -6; x <= 6; x += 1) b.box('rail', x, y + 0.48, z - 4.45, 0.03, 0.8, 0.03); for (let x = -5; x <= 5; x += 2) { b.box('teal', x, y + 0.85, z - 6.7, 0.9, 1.45, 0.1); b.box((x + y * 10) % 3 > 1 ? 'lamp' : 'amber', x + 0.8, y + 1, z - 6.7, 0.5, 0.36, 0.06); } }
  // рентген-сканер позади жителя: арка и рельс
  for (const s of [-1, 1]) { b.box('tech', s * 1.35, 1.15, -1.9, 0.26, 2.62, 0.5); b.box('cold', s * 1.21, 1.25, -1.66, 0.03, 2.1, 0.05); b.box('hazard', s * 1.35, 0.02, -1.62, 0.28, 0.34, 0.03); b.box('dark', s * 1.35, 1.7, -1.63, 0.18, 0.5, 0.03); b.box('amber', s * 1.35, 2.15, -1.62, 0.1, 0.05, 0.02); }
  b.box('tech', 0, 2.56, -1.9, 2.96, 0.3, 0.56); b.box('cold', 0, 2.4, -1.9, 2.2, 0.03, 0.12); b.box('dark', 0, 2.57, -1.6, 1.5, 0.2, 0.03);
  // справа: световой экран со снимком, стол с инструментом, шкаф с банками
  b.box('rib', 3.25, 2.05, z + 0.16, 1.5, 1.05, 0.08);
  b.box('steel', 3.3, 0.72, z + 0.55, 2, 0.05, 0.7); for (const x of [2.36, 4.24]) for (const q of [0.28, 0.82]) b.box('steel', x, 0.28, z + q, 0.05, 0.86, 0.05); b.box('tech', 3.3, 0.3, z + 0.55, 1.7, 0.05, 0.6);
  for (const [x, h, m] of [[2.6, 0.2, 'glass'], [2.78, 0.14, 'copper'], [3, 0.24, 'glass'], [3.9, 0.12, 'red'], [4.05, 0.18, 'cream']] as const) b.cyl(m, x, 0.745 + h / 2, z + 0.5, 0.05, h); b.box('dark', 3.45, 0.86, z + 0.5, 0.46, 0.24, 0.3);
  b.box('cream', 5.5, 0.9, z + 0.4, 1.1, 2.1, 0.55); b.box('glass', 5.5, 1.35, z + 0.69, 0.96, 1, 0.02); b.box('red', 5.5, 0.5, z + 0.69, 0.36, 0.11, 0.02); b.box('red', 5.5, 0.5, z + 0.69, 0.11, 0.36, 0.02);
  // слева: койка за ширмой
  b.box('steel', -3.4, 0.42, -2.5, 0.95, 0.07, 2.1); b.box('cream', -3.4, 0.53, -2.5, 0.88, 0.15, 2); b.box('mint', -3.4, 0.64, -3.2, 0.6, 0.12, 0.4); for (const x of [-3.8, -3]) for (const q of [-3.4, -1.6]) b.box('steel', x, 0.12, q, 0.05, 0.56, 0.05);
  b.cyl('steel', -2.6, 0.9, -3.1, 0.02, 2.1); b.cyl('steel', -2.6, -0.12, -3.1, 0.2, 0.05); b.box('steel', -2.6, 1.94, -3.1, 0.34, 0.02, 0.02); b.box('glass', -2.74, 1.74, -3.1, 0.14, 0.24, 0.05);
  b.box('yellow', 0, F + 0.004, 1.3, 2.4, 0.006, 0.08); for (const s of [-1, 1]) b.box('yellow', s * 1.2, F + 0.004, 0, 0.08, 0.006, 2.6);
}
/** Снимок рентгена: рёбра, позвоночник и значок «Пульс-3» на руке */
const xray = () => { const c = document.createElement('canvas'); c.width = 384; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#0a2a38'; g.fillRect(0, 0, 384, 256); g.strokeStyle = '#bfeaff'; g.lineCap = 'round'; g.shadowColor = '#7fd8ff'; g.shadowBlur = 8;
  g.lineWidth = 9; g.globalAlpha = 0.8; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(120, 34 + i * 23); g.lineTo(120, 44 + i * 23); g.stroke(); } g.lineWidth = 4; g.globalAlpha = 0.55; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(120, 54 + i * 21); g.quadraticCurveTo(120 + s * 62, 44 + i * 21, 120 + s * 56, 84 + i * 20); g.stroke(); }
  g.globalAlpha = 0.8; g.lineWidth = 7; for (const k of [0, 1, 2, 3]) { g.beginPath(); g.moveTo(268 + k * 18, 110 - Math.abs(k - 1.4) * 8); g.lineTo(262 + k * 22, 46 + Math.abs(k - 1.4) * 12); g.stroke(); } g.lineWidth = 12; g.beginPath(); g.moveTo(284, 130); g.lineTo(280, 236); g.moveTo(308, 130); g.lineTo(310, 236); g.stroke(); g.globalAlpha = 1; g.fillStyle = '#e8fbff'; g.fillRect(262, 168, 66, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
function MedRoom() {
  const film = useMemo(xray, []), beam = useRef<THREE.Mesh>(null!); useEffect(() => () => film.dispose(), [film]);
  useFrame(({ clock }) => { const k = (clock.elapsedTime / 5) % 1; beam.current.position.y = 0.1 + 2.2 * (k < 0.5 ? k * 2 : 2 - k * 2); });
  return <>
    <Static make={makeMedRoom} />
    <mesh position={[3.25, 2.05, BACK + 0.22]}><planeGeometry args={[1.38, 0.92]} /><meshBasicMaterial map={film} toneMapped={false} /></mesh>
    <mesh ref={beam} position={[0, 1, -1.9]}><boxGeometry args={[2.4, 0.015, 0.02]} /><meshBasicMaterial color="#6fe8ff" toneMapped={false} transparent opacity={0.75} /></mesh>
    <mesh position={[0, 2, BACK + 0.02]}><planeGeometry args={[3.6, 1.5]} /><meshStandardMaterial color="#7fa8b4" transparent opacity={0.12} roughness={0.05} metalness={0.3} depthWrite={false} /></mesh>
    <Poster pos={[4.35 - 0.02, 2.0, BACK + 0.14]} kind={0} /><Poster pos={[-2.9, 2.1, BACK + 0.14]} kind={1} />
    <Screen pos={[3.45, 0.87, BACK + 0.66]} w={0.4} h={0.2} kind={1} /><Stencil text="МЕДОТСЕК" pos={[0, 3.2, BACK + 0.13]} rot={[0, 0, 0]} w={2.2} h={0.42} color="#2f5a4c" />
    <Inst name="potted_plant_02" list={[[2.1, BACK + 0.6, 0.4, 1, -0.16]]} /><Inst name="medical_box" list={[[4.1, BACK + 0.6, -0.3, 1, 0.75]]} />
    <pointLight position={[0, 3.4, -1.2]} intensity={10} color="#dff1ff" distance={9} /><pointLight position={[3.3, 2.2, -2.6]} intensity={5} color="#9fe0ff" distance={5} /><pointLight position={[-3.2, 2.6, -2.2]} intensity={6} color="#ffd9a0" distance={6} />
    <pointLight position={[0, 3.2, BACK - 4]} intensity={30} color="#ffc98a" distance={14} />
  </>;
}
/** «Пульс-3» жителю вручат утром: пока его не создали, рука пустая */
const BARE = { bracelet: false }, WORN = {};
function Medbay({ look, pose, gate }: { look: Look; pose: string; gate?: boolean }) {
  const { gl, scene, camera } = useThree();
  const made = useHero(s => s.made), ch = useCharacter(look, pose, made ? WORN : BARE);
  const yaw = useRef(edCam.yaw), drag = useRef<number | null>(null);
  useEffect(() => { ch?.play(pose); }, [ch, pose]);
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl); const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = gate ? 0.16 : 0.24; scene.background = new THREE.Color('#0d1114'); scene.fog = gate ? new THREE.Fog('#070b0c', 9, 24) : new THREE.Fog('#0b1114', 9, 26);
    const el = gl.domElement;
    const down = (e: PointerEvent) => { drag.current = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (drag.current !== null) { edCam.yaw += (e.clientX - drag.current) * 0.01; yaw.current = edCam.yaw; drag.current = e.clientX; } };
    const up = () => { drag.current = null; };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
    return () => { env.dispose(); pm.dispose(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); };
  }, [gl, scene]);
  const look3 = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    if (!ch) return;
    ch.update(dt);
    yaw.current += (edCam.yaw - yaw.current) * (1 - Math.exp(-dt * 8));   // кнопки и Q/E поворачивают плавно
    ch.root.rotation.y = yaw.current; ch.look(camera.position);
    // камера: персонаж чуть правее центра (слева панель); чем ближе, тем выше — к лицу
    const h = THREE.MathUtils.lerp(1.62, 0.9, THREE.MathUtils.smoothstep(edCam.dist, NEAR, FAR - 0.4)) * look.height;
    const d = edCam.dist;
    const target = look3.set(gate ? -0.18 * d / 4.4 - 0.05 : -0.165 * d, h, 0);   // в редакторе панель только слева: житель — посередине свободного места
    camera.position.lerp(new THREE.Vector3(target.x, h + 0.08, d), 1 - Math.exp(-dt * 6));
    camera.lookAt(target.x, THREE.MathUtils.lerp(h, camera.position.y - 0.08, 0.5), 0);
  });
  return (
    <>
      <hemisphereLight args={['#cfe0ee', '#2a2418', gate ? 0.2 : 0.3]} />
      <spotLight position={[2.5, 5, 3]} angle={0.5} penumbra={0.6} intensity={60} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0002} />
      <pointLight position={[-2.5, 2.2, -1.5]} intensity={8} color="#58d4ff" />
      <pointLight position={[2.5, 1.6, -2]} intensity={6} color="#ffb000" />
      {ch && <primitive object={ch.root} />}
      <mesh position-y={-0.08} receiveShadow><cylinderGeometry args={[0.9, 1, 0.16, 48]} /><meshStandardMaterial color="#3d464d" metalness={0.7} roughness={0.35} /></mesh>
      <mesh position-y={0.002} rotation-x={-Math.PI / 2}><ringGeometry args={[0.82, 0.88, 48]} /><meshStandardMaterial color="#e8b83a" emissive="#e8b83a" emissiveIntensity={0.6} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.16} receiveShadow><circleGeometry args={[12, 48]} /><meshStandardMaterial color="#22292e" metalness={0.4} roughness={0.7} /></mesh>
      {gate ? <Gate /> : <>
      <MedRoom />
      </>}
      {!ch && <mesh position-y={1}><capsuleGeometry args={[0.25, 1, 4, 12]} /><meshStandardMaterial color="#3d6fb0" transparent opacity={0.25} /></mesh>}
    </>
  );
}
