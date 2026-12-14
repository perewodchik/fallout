// Мини-игра «Подбор слова» (терминалы, навык Наука): среди слов-кандидатов в «мусоре» символов найти пароль.
// После неверной попытки терминал сообщает, сколько букв совпало по позициям. 4 попытки; навык убирает часть ложных слов. docs/systems/ui-hud.md
export const HACK_WORDS: Record<number, string[]> = {
  5: ['ВЕТЕР', 'ГРОЗА', 'ДВЕРЬ', 'ЗАМОК', 'КУПОЛ', 'ЛАМПА', 'ПУЛЬТ', 'РЫЧАГ', 'ТРУБА', 'СТЕНА', 'ПОРОГ', 'ГАЙКА', 'КАСКА', 'МЕТРО', 'ФАКЕЛ', 'ШАХТА', 'БАШНЯ', 'ПЕСОК', 'ПЕПЕЛ', 'ПОЕЗД'],
  6: ['ВОСХОД', 'ЗАЩИТА', 'КАРТОН', 'ПРИКАЗ', 'СИГНАЛ', 'ФИЛЬТР', 'ЭКРАНЫ', 'ШЛАНГИ', 'НАСОСЫ', 'СИРЕНА', 'ПРИВОД', 'КОНВОЙ', 'ПАРОЛЬ', 'МАЯЧОК', 'ОТСЕКИ', 'ЗАСЛОН', 'КАМЕРА', 'ДАТЧИК', 'РЕЗЕРВ', 'КАБИНА'],
  7: ['УБЕЖИЩЕ', 'МОНИТОР', 'ПРОВОДА', 'КАЗАРМЫ', 'ВЕНТИЛЬ', 'РЕАКТОР', 'КОРИДОР', 'ЗАПИСКА', 'СЕКРЕТЫ', 'ПРИБОРЫ', 'СИГНАЛЫ', 'ФИЛЬТРЫ', 'ЗАТВОРЫ', 'ПАТРУЛЬ', 'ДЕЖУРКА', 'СТОРОЖА', 'ПОДВАЛЫ', 'ПРОПУСК', 'ПРИКАЗЫ', 'БАТАРЕЯ'],
};
export const HACK_TRIES = 4, HACK_LOCKOUT = 15;

export const likeness = (a: string, b: string) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] === b[i]) n++; return n; };

export interface HackPuzzle { words: string[]; password: string; len: number }
/** Головоломка по сложности терминала (req навыка): длиннее слова и больше кандидатов у сложных; рнд — для тестов */
export function makePuzzle(req: number, rnd = Math.random): HackPuzzle {
  const len = req >= 50 ? 7 : req >= 25 ? 6 : 5;
  const pool = [...HACK_WORDS[len]].sort(() => rnd() - 0.5);
  const password = pool[0];
  // хотя бы пара слов, похожих на пароль, — иначе подсказки «совпало 0» бесполезны
  const rest = pool.slice(1).sort((a, b) => likeness(b, password) - likeness(a, password));
  const n = req >= 50 ? 12 : 10;
  const words = [password, ...rest.slice(0, 3), ...rest.slice(3).sort(() => rnd() - 0.5).slice(0, n - 4)].sort(() => rnd() - 0.5);
  return { words, password, len };
}
/** Сколько ложных слов убрать заранее: навык сверх требования — по слову за каждые 15 очков (до 3) */
export const hackDuds = (skill: number, req: number) => Math.max(0, Math.min(3, Math.floor((skill - req) / 15)));

/** Строки «памяти терминала»: слова вперемешку с мусором символов (клиент рисует, сервер не нужен) */
export function hackDump(words: string[], seed: number, cols = 2, rowsPer = 12, width = 16) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const junk = '!@#$%^&*()-_=+[]{};:,.<>/?|\\~';
  const total = cols * rowsPer * width;
  const chars: { c: string; word?: number }[] = Array.from({ length: total }, () => ({ c: junk[Math.floor(rnd() * junk.length)] }));
  const slots = words.map((_, i) => Math.floor((i + rnd() * 0.6) * total / words.length));
  words.forEach((w, i) => { const at = Math.min(slots[i], total - w.length); for (let k = 0; k < w.length; k++) chars[at + k] = { c: w[k], word: i }; });
  const rows: { addr: string; cells: typeof chars }[] = [];
  for (let r = 0; r < cols * rowsPer; r++) rows.push({ addr: '0x' + (0xF4A0 + r * width).toString(16).toUpperCase(), cells: chars.slice(r * width, (r + 1) * width) });
  return rows;
}

// ——— «Отмычка» (сейфы и замки, навык Взлом) ———
/** Верный угол шпильки скрыт (−80…80°). Цилиндр поворачивается тем дальше, чем ближе угол; давить дальше — шпилька гнётся и ломается.
 *  Ширина «верной зоны» растёт с навыком сверх требования. Дальше 90° цилиндр — замок открыт. */
export const PICK = { full: 90, breakTime: 1.1, turnSpeed: 160, back: 260 };
export const pickZone = (skill: number, req: number) => Math.min(24, 5 + Math.max(0, skill - req) * 0.35);
/** Насколько можно повернуть цилиндр при данном угле шпильки: в зоне — до конца, дальше — линейно меньше */
export function pickMaxTurn(angle: number, sweet: number, zone: number) {
  const d = Math.abs(angle - sweet);
  if (d <= zone) return PICK.full;
  return Math.max(0, PICK.full * (1 - (d - zone) / 45));
}
