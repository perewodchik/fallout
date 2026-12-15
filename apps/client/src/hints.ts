// Подсказки «впервые»: одна строка под прицелом, каждая — один раз на этом ПК (db.hints.seen). Выключаются в настройках.
import { prefs } from './settings';

const KEY = 'db.hints.seen';
const seen = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]') as string[]; } catch { return []; } })());
let cur: { text: string; until: number } | null = null, quietUntil = 0;
const SHOW = 9000, GAP = 5000;

/** Кандидаты: [id, условие сейчас, текст]. Вернёт текст подсказки, которую показывать сейчас, или ''. */
export function tipNow(cands: [string, boolean, () => string][]): string {
  if (!prefs.hints) return '';
  const t = performance.now();
  if (cur && t < cur.until) return cur.text;
  if (cur) { cur = null; quietUntil = t + GAP; }
  if (t < quietUntil) return '';
  const c = cands.find(([id, ok]) => ok && !seen.has(id));
  if (!c) return '';
  seen.add(c[0]); localStorage.setItem(KEY, JSON.stringify([...seen]));
  cur = { text: c[2](), until: t + SHOW }; return cur.text;
}
/** Показать все подсказки заново */
export const resetTips = () => { seen.clear(); localStorage.removeItem(KEY); };
/** Не подсказывать первые секунды после входа: игрок осматривается */
export const holdTips = (ms: number) => { quietUntil = Math.max(quietUntil, performance.now() + ms); };
