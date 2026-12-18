// Голоса. Все персонажи (Клод, NPC, живые диалоги, плёнки, радио, роботы) озвучиваются вживую на сервере хоста
// по /voice/say (Silero v5_ru + контекстные эффекты). Если серверный синтез отключён — откат на записи в «озвучка» или голос браузера.
import { voiceKey, type Look, type Sex, type Voice } from '@db/shared';
import type { Face } from './char/face';
import { playBuffer, playPcmStream, sfx, volume } from './sfx';

const BASE = '/voice/';
let list: Promise<Record<string, string>> | null = null, listAt = 0;
const index = () => { if (!list || performance.now() - listAt > 60_000) { listAt = performance.now(); const was = list; list = fetch(`${BASE}index.json`).then(r => r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : {}).catch(() => was ?? {}); } return list; };
const cache = new Map<string, Promise<ArrayBuffer>>();
export interface Speech { who: string; until: number; level?: () => number }
/** Кто сейчас говорит — по нему двигаются губы */
export const speaking = new Map<string, Speech>();

let stopLast: (() => void) | null = null;
let lastAbort: AbortController | null = null;
let klodStop: (() => void) | null = null;
let klodAbort: AbortController | null = null;

/** Прочитать вслух вживую через сервер хоста. Время речи до прихода аудио — по длине текста */
export async function speak(who: string, text: string) {
  if (!text.trim()) return;
  const isKlod = who === 'Клод';
  if (isKlod) hushKlod();
  else { lastAbort?.abort(); lastAbort = null; stopLast?.(); stopLast = null; }

  const sp: Speech = { who, until: performance.now() + Math.min(12, 1.2 + text.length / 13) * 1000 };
  speaking.set(who, sp);

  const ac = new AbortController();
  if (isKlod) klodAbort = ac; else lastAbort = ac;

  try {
    const r = await fetch(`${BASE}stream?who=${encodeURIComponent(who)}&t=${encodeURIComponent(text)}`, { signal: ac.signal });
    if (!r.ok) throw new Error(`live tts ${r.status}`);
    if (r.headers.get('x-voice-stream') === 'pcm16-24k' && r.body) {
      if (ac.signal.aborted || speaking.get(who) !== sp) { void r.body.cancel().catch(() => {}); return; }
      const p = playPcmStream(r.body, 24000, (until) => { if (speaking.get(who) === sp) sp.until = until; });
      if (!p) return;
      sp.level = p.level;
      if (isKlod) klodStop = p.stop; else stopLast = p.stop;
    } else {
      const data = await r.arrayBuffer();
      if (ac.signal.aborted || speaking.get(who) !== sp) return;
      // Контекстный фильтр (радио/плёнка/робот/броня/синт из динамика) уже наложен на сервере
      const p = await playBuffer(`live:${who}:${text}`, data, false); if (!p) return;
      if (ac.signal.aborted || speaking.get(who) !== sp) { p.stop(); return; }
      sp.until = performance.now() + p.sec * 1000; sp.level = p.level;
      if (isKlod) klodStop = p.stop; else stopLast = p.stop;
    }
  } catch (e) {
    if (ac.signal.aborted || speaking.get(who) !== sp) return;
    // Запасной путь, если на сервере хоста не установлена нейромодель
    if (isKlod) { sayAloud(text, sp, who); return; }
    const key = (await index())[voiceKey(who, text)];
    if (!key) {
      if (speaking.get(who) === sp && /радио|эфир|волна|вышка|лёня|вера|громкоговор/i.test(who)) sayAloud(text, sp, who);
      return;
    }
    if (speaking.get(who) !== sp) return;
    try {
      if (!cache.has(key)) cache.set(key, fetch(BASE + key).then(r => { if (!r.ok) throw new Error(`запись ${key}: ${r.status}`); return r.arrayBuffer(); }));
      const radio = /радио|эфир|волна|вышка|терминал|громкоговор|кассета|пылесос|реактор/i.test(who);
      const p = await playBuffer(key, await cache.get(key)!, radio); if (!p) return;
      if (speaking.get(who) !== sp) { p.stop(); return; }
      sp.until = performance.now() + p.sec * 1000; sp.level = p.level; stopLast = p.stop;
    } catch (err) { cache.delete(key); console.warn('голос не проигрался', who, e, err); }
  }
}

/** Запасной голос браузера, если на сервере хоста не установлена локальная модель */
function sayAloud(text: string, sp: Speech, who = 'Клод') {
  const tts = window.speechSynthesis; if (!tts) return; tts.cancel(); const ru = tts.getVoices().filter(v => /^ru/i.test(v.lang)); if (!ru.length && tts.getVoices().length) return;
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU';
  const fem = /вера|мирра|агафь|нина|оля|лиза|мать/i.test(who);
  const v = ru.find(v => fem ? /irina|svetlana|milena|female|ирина|светлана/i.test(v.name) : /dmitr|pavel|male|дмитр|павел/i.test(v.name)) ?? ru[0];
  if (v) u.voice = v; u.rate = who === 'Клод' ? 1.12 : 1.04; u.pitch = who === 'Клод' ? 0.8 : fem ? 1.05 : 0.95; u.volume = Math.min(1, volume() * 1.25);
  u.onstart = () => { sp.until = performance.now() + 20_000; }; u.onend = u.onerror = () => { sp.until = Math.min(sp.until, performance.now()); }; tts.speak(u);
}

export function hushKlod() { klodAbort?.abort(); klodAbort = null; klodStop?.(); klodStop = null; window.speechSynthesis?.cancel(); }
window.speechSynthesis?.getVoices();

/** Замолчать (разговор закрыт) */
export function hush() { lastAbort?.abort(); lastAbort = null; stopLast?.(); stopLast = null; hushKlod(); speaking.clear(); }
export const isTalking = (who: string) => { const s = speaking.get(who); return s && performance.now() < s.until ? s : null; };

/** Губы персонажа — за его голосом. Вызывать каждый кадр; names — как его подписывают в репликах */
export function moveLips(face: Face, ...names: string[]) {
  for (const n of names) { const s = isTalking(n); if (!s) continue; const m = marks.get(face); if (!m || m.s !== s || m.l !== s.level) { marks.set(face, { s, l: s.level }); face.talk((s.until - performance.now()) / 1000, s.level); } return true; }
  if (face.talking && marks.has(face)) { face.hush(); marks.delete(face); } return false;
}
const marks = new WeakMap<Face, { s: Speech; l?: () => number }>();

const RATE: Record<Voice, number> = { low: 0.86, mid: 1, high: 1.14 };
export const voiceRate = (sex: Sex = 'm', v: Voice = 'mid') => (sex === 'f' ? 1.32 : 1) * RATE[v];
/** Вскрик своим голосом: боль, усилие */
export const grunt = (l: Pick<Look, 'sex' | 'voice'> | undefined, dist = 0, pan = 0, vol = 1) => sfx('hurt', dist, pan, vol, voiceRate(l?.sex, l?.voice));
