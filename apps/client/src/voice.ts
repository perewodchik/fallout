// Голоса. Реплики персонажей — записи public/assets/voice/<ключ>.ogg (делает apps/client/tools/voice; нет записи — остаются субтитры),
// вскрики жителя — записанные выкрики с высотой под выбранный голос. Пока голос звучит, рот персонажа двигается по его громкости.
import { voiceKey, type Look, type Sex, type Voice } from '@db/shared';
import type { Face } from './char/face';
import { playBuffer, sfx, volume } from './sfx';

const BASE = `${import.meta.env.BASE_URL}assets/voice/`;
let list: Promise<Set<string>> | null = null;
/** Какие реплики озвучены: список лежит рядом с записями */
const index = () => list ??= fetch(`${BASE}index.json`).then(r => r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : []).then((a: string[]) => new Set(a), () => new Set<string>());
const cache = new Map<string, Promise<ArrayBuffer>>();
export interface Speech { who: string; until: number; level?: () => number }
/** Кто сейчас говорит — по нему двигаются губы */
export const speaking = new Map<string, Speech>();
let stopLast: (() => void) | null = null;
/** Прочитать вслух. Время речи без записи — по длине текста */
export async function speak(who: string, text: string) {
  stopLast?.(); stopLast = null;
  const sp: Speech = { who, until: performance.now() + Math.min(7, 0.8 + text.length / 15) * 1000 }; speaking.set(who, sp);
  if (who === 'Клод') { sayAloud(text, sp); return; }
  const key = voiceKey(who, text); if (!(await index()).has(key)) return;
  try {
    if (!cache.has(key)) cache.set(key, fetch(`${BASE}${key}.ogg`).then(r => r.arrayBuffer()));
    const radio = /радио|терминал|громкоговор|кассета|пылесос|реактор/i.test(who);
    const p = await playBuffer(key, await cache.get(key)!, radio); if (!p) return;
    if (speaking.get(who) !== sp) { p.stop(); return; }
    sp.until = performance.now() + p.sec * 1000; sp.level = p.level; stopLast = p.stop;
  } catch (e) { console.warn('голос не проигрался', who, e); }
}
/** Клод говорит что угодно, записей для него нет: читает голос Windows через браузер */
function sayAloud(text: string, sp: Speech) {
  const tts = window.speechSynthesis; if (!tts) return; tts.cancel(); const ru = tts.getVoices().filter(v => /^ru/i.test(v.lang)); if (!ru.length && tts.getVoices().length) return;   // русского голоса нет — только субтитры
  const u = new SpeechSynthesisUtterance(text); u.lang = 'ru-RU'; const v = ru.find(v => /dmitr|pavel|male|дмитр|павел/i.test(v.name)) ?? ru[0]; if (v) u.voice = v; u.rate = 1.12; u.pitch = 0.8; u.volume = volume();
  u.onstart = () => { sp.until = performance.now() + 20_000; }; u.onend = u.onerror = () => { sp.until = Math.min(sp.until, performance.now()); }; tts.speak(u);
}
export const hushKlod = () => window.speechSynthesis?.cancel();
window.speechSynthesis?.getVoices();
/** Замолчать (разговор закрыт) */
export function hush() { stopLast?.(); stopLast = null; speaking.clear(); }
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
