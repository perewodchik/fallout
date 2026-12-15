// npm run voice — собирает все реплики игры в озвучка/СЦЕНАРИЙ.md и озвучка/реплики.json и показывает, что уже записано.
// Коды постоянные: у старых реплик не меняются, новые получают следующий номер. Изменился текст — будет новый код
import ts from 'typescript';
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as shared from '@db/shared';
import { voiceKey } from '@db/shared';
import { VOICE_DIR, readLines, scanVoice, type VoiceLine } from '../src/Voice.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), SRC = join(ROOT, 'apps/server/src'), LEG = join(ROOT, 'packages/shared/src/legends');
const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.ts$/.test(f) && !/\.test\./.test(f) ? [p] : []; });
const pool: Record<string, any> = { ...shared };
for (const f of files(LEG)) Object.assign(pool, await import('file://' + f.replace(/\\/g, '/')));

// ——— сбор реплик ———
interface Raw { who: string; text: string; alias: string[]; dialog: boolean }
const all = new Map<string, Raw>();
const add = (who: unknown, text: unknown, dialog = false, alias: string[] = []) => {
  if (typeof who !== 'string' || typeof text !== 'string' || !/[а-яё]{2}/i.test(text) || who === 'Клод') return;   // Клода читает голос браузера
  const k = voiceKey(who, text), was = all.get(k); if (was) { was.dialog ||= dialog; return; } all.set(k, { who, text, dialog, alias });
};
for (const npc of Object.values(shared.DIALOGS as Record<string, Record<string, { who: string; text: string }>>)) for (const n of Object.values(npc)) add(n.who, n.text, true);
// плёнки: повреждённая версия играет ту же запись
for (const t of pool.VOICE_TAPES) add(`${t.who} (${t.year})`, t.text, true, t.garbled ? [voiceKey(`${t.who} (${t.year})`, t.garbled)] : []);

/** Значения выражения: строка, выбор из двух, элемент списка, поле общей таблицы. Строки с подставленными именами и числами записать нельзя */
function values(e: ts.Expression): unknown[] {
  if (ts.isStringLiteralLike(e)) return [e.text];
  if (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e)) return values(e.expression);
  if (ts.isConditionalExpression(e)) return [...values(e.whenTrue), ...values(e.whenFalse)];
  if (ts.isArrayLiteralExpression(e)) return [e.elements.flatMap(values)];
  if (ts.isIdentifier(e)) return e.text in pool ? [pool[e.text]] : [];
  if (ts.isPropertyAccessExpression(e)) return values(e.expression).flatMap((v: any) => v && typeof v === 'object' && e.name.text in v ? [v[e.name.text]] : []);
  if (ts.isElementAccessExpression(e)) return values(e.expression).flatMap((v: any) => Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
  return [];
}
let cut = 0;
for (const f of files(SRC)) {
  const s = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n) && /(\.|^)say$/.test(n.expression.getText()) && n.arguments.length >= 2) { const who = values(n.arguments[0]), text = values(n.arguments[1]); if (!text.length) cut++; for (const w of who) for (const t of text) add(w, t); }
    ts.forEachChild(n, visit);
  };
  visit(s);
}

// ——— коды ———
const LAT: Record<string, string> = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const slug = (who: string) => who.replace(/\(.*?\)/g, '').replace(/[«»"]/g, '').toLowerCase().split('').map(c => LAT[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').slice(0, 3).join('-') || 'golos';
const old = readLines(), byKey = new Map(Object.entries(old).flatMap(([c, l]) => l.keys.map(k => [k, c] as const))), next = new Map<string, number>(), lines: Record<string, VoiceLine> = {};
for (const c of Object.keys(old)) { const m = /^(.*)-(\d{3})$/.exec(c)!; next.set(m[1], Math.max(next.get(m[1]) ?? 0, +m[2])); }
const whoSlug = new Map<string, string>(), taken = new Map<string, string>(); for (const [c, l] of Object.entries(old)) { const b = c.replace(/-\d{3}$/, ''); whoSlug.set(l.who, b); taken.set(b, l.who); }
const base = (who: string) => { let b = whoSlug.get(who); if (b) return b; b = slug(who); let i = 2; const b0 = b; while (taken.has(b)) b = `${b0}${i++}`; whoSlug.set(who, b); taken.set(b, who); return b; };
const people = new Map<string, { codes: string[]; dialog: boolean }>();
for (const [k, r] of all) {
  let code = byKey.get(k); if (!code) { const b = base(r.who), n = (next.get(b) ?? 0) + 1; next.set(b, n); code = `${b}-${String(n).padStart(3, '0')}`; }
  lines[code] = { who: r.who, text: r.text, keys: [k, ...r.alias] };
  const p = people.get(r.who) ?? { codes: [], dialog: false }; p.codes.push(code); p.dialog ||= r.dialog; people.set(r.who, p);
}

// ——— документ ———
mkdirSync(VOICE_DIR, { recursive: true });
const { files: rec, odd } = scanVoice(), done = (c: string) => rec.has(c), sec = (t: string) => Math.max(1, Math.round(t.length / 14)), mins = (cs: string[]) => cs.reduce((s, c) => s + sec(lines[c].text), 0) / 60;
const npc = new Map<string, any>([...(shared.NPCS as any[]), ...((shared as any).DWELLERS ?? [])].map(n => [n.name, n]));
const DEV = /радио|терминал|громкоговор|кассета|пылесос|реактор/i, THING = /радио|терминал|громкоговор|кассета|пылесос|реактор|табло|автомат|робот|телевизор|динамик|сирена|панель|система|доска|лифт|теодолит|компьютер|пульт|будка|обменник|диктофон/i;
const age = (l: any) => /^#([b-f])\w([b-f])\w/i.test(l?.hairColor ?? '') ? ', в возрасте' : '';
const hint = (who: string) => { const n = npc.get(who), tape = /\((20\d\d)\)/.exec(who); return [n?.title, n?.look && (n.look.sex === 'f' ? 'женский голос' : 'мужской голос') + age(n.look), tape && `старая плёнка ${tape[1]} года`, DEV.test(who) && 'игра сама наложит эффект динамика, записывайте чистый голос', /(робот|алтын|почтарь|жезл|гид-7|пылесос)/i.test(who) && 'робот'].filter(Boolean).join('; '); };
const parts: [string, string, (w: string) => boolean][] = [
  ['Часть 1. Разговоры и плёнки', 'Эти реплики игрок слышит лицом к лицу или с магнитофона. Если времени мало, запишите только их.', w => people.get(w)!.dialog],
  ['Часть 2. Реплики по ходу событий', 'Выкрики, объявления, короткие ответы.', w => !people.get(w)!.dialog && people.get(w)!.codes.length >= 2],
  ['Часть 3. По одной фразе', 'Голоса, которые звучат один раз. Можно отдать рассказчику.', w => !people.get(w)!.dialog && people.get(w)!.codes.length < 2],
];
const total = Object.keys(lines).length, ready = Object.keys(lines).filter(done).length, anchor = (w: string) => `g-${base(w)}`;
let md = `# Сценарий озвучки

Записано ${ready} из ${total}. Всего голосов: ${people.size}, примерно ${Math.round(mins(Object.keys(lines)))} минут чистой речи.

## Как записать, чтобы файл сам попал в игру

1. Найдите реплику ниже. Слева стоит её код, например \`${people.get('Казначей Эммануил Шпак')?.codes[0] ?? Object.keys(lines)[0]}\`.
2. Запишите голос и назовите файл этим кодом: \`${people.get('Казначей Эммануил Шпак')?.codes[0] ?? Object.keys(lines)[0]}.mp3\`.
3. Положите файл в эту папку, \`озвучка\`. Можно в любую подпапку, например \`озвучка/Шпак/\`.

Больше ничего делать не надо. Игра подхватит файл в течение минуты, перезапускать сервер и собирать игру не нужно. Перезаписали реплику — положите новый файл с тем же кодом.

- **Форматы:** mp3, wav, ogg, m4a, flac. Лучше всего mp3 или wav, моно.
- **Громкость** игра выравнивает сама. Тишину в начале и в конце лучше обрезать.
- **Несколько дублей** (\`код (2).mp3\`, \`код_тихо.mp3\`) можно держать рядом: играет самый новый.
- **Нет записи** — игра показывает субтитры, как сейчас. Записывать можно по одной фразе.
- **Проверить себя:** \`npm run voice\`. Команда отметит записанное здесь галочками и покажет файлы с неузнанным именем.
- **Текст реплики в игре поменялся** — у неё будет новый код, старая запись играть перестанет.

Время рядом с репликой примерное. Реплики Клода озвучивает голос Windows. Фразы, в которые игра подставляет имена и числа, остаются субтитрами.

`;
for (const [title, note, is] of parts) {
  const who = [...people.keys()].filter(is).sort((a, b) => people.get(b)!.codes.length - people.get(a)!.codes.length || a.localeCompare(b, 'ru')); if (!who.length) continue;
  const cs = who.flatMap(w => people.get(w)!.codes);
  md += `## ${title}\n\n${note} Реплик: ${cs.length}, записано ${cs.filter(done).length}, около ${Math.max(1, Math.round(mins(cs)))} мин.\n\n`;
  if (cs.length > who.length) md += `| Голос | Реплик | Записано | Минут |\n|---|---|---|---|\n` + who.map(w => { const c = people.get(w)!.codes; return `| [${w}](#${anchor(w)}) | ${c.length} | ${c.filter(done).length} | ${mins(c).toFixed(1)} |`; }).join('\n') + '\n\n';
  for (const w of who) { const h = hint(w); md += `<a id="${anchor(w)}"></a>\n\n### ${w}\n\n${h ? h[0].toUpperCase() + h.slice(1) + '.\n\n' : ''}| Код | Реплика | Сек |\n|---|---|---|\n` + people.get(w)!.codes.sort().map(c => `| ${done(c) ? '✔ ' : ''}\`${c}\` | ${lines[c].text.replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ')} | ${sec(lines[c].text)} |`).join('\n') + '\n\n'; }
}
writeFileSync(join(VOICE_DIR, 'СЦЕНАРИЙ.md'), md); writeFileSync(join(VOICE_DIR, 'реплики.json'), JSON.stringify(Object.fromEntries(Object.entries(lines).sort(([a], [b]) => a < b ? -1 : 1)), null, 1) + '\n');
console.log(`Реплик: ${total}, голосов: ${people.size}, записано: ${ready}. Со вставками имён и чисел (остаются субтитрами): ${cut} мест.`);
const lost = [...rec.keys()].filter(c => !lines[c]);
if (lost.length) console.log(`Нет таких реплик в игре (текст поменялся или опечатка в коде): ${lost.join(', ')}`);
if (odd.length) console.log(`Не понял имя файла:\n  ${odd.join('\n  ')}`);
