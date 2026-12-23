// npm run check:quests — проверка разговоров и флагов без запуска игры.
// Ищет то, из-за чего задания «ломаются» или запускаются не там:
//  · переход реплики в узел, которого нет;
//  · узел, до которого не дойти ни из одного начала разговора;
//  · тупик: у узла нет ни ответов, ни исхода;
//  · реплика открывается флагом, который никто никогда не ставит (её не увидеть);
//  · исход разговора (end), который сервер не обрабатывает;
//  · флаг, который читает список заданий, но никто не ставит.
// Отчёт — reports/quest-check.md. Код выхода 1, если нашлись переходы в пустоту.
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DIALOGS } from '../packages/shared/src/mission.ts';

const ROOTS = ['apps/server/src', 'packages/shared/src', 'apps/client/src'];
const files: string[] = [];
const walk = (d: string) => { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|mts)$/.test(n) && !/\.test\.ts$/.test(n)) files.push(p); } };
ROOTS.forEach(walk);
const src = files.map(f => [f, readFileSync(f, 'utf8')] as const);
const all = src.map(([, s]) => s).join('\n');

// чтения флага в репликах — не запись; убираем их, остальное считаем возможной записью
const noReads = all.replace(/(needFlag|hideFlag)\s*:\s*(\[[^\]]*\]|'[^']*'|"[^"]*")/g, '');
// имя, собранное в коде шаблоном: `v163_can_${s}`, `case_${t}`, `duty${n}`
const templ = (name: string, text: string) => { for (let i = name.length - 1; i > 2; i--) if (/[_\d]/.test(name[i]) && !/\d/.test(name[i - 1] ?? '') && text.includes('`' + name.slice(0, name[i] === '_' ? i + 1 : i) + '${')) return true; return false; };
const writes = (k: string) => {
  if (templ(k, noReads) || noReads.includes('`' + k.replace(/_[^_]*$/, '_') + '${')) return true;
  // конец разговора, который сервер сам записывает флагом: case 'x': … flag(end)
  if (new RegExp(`case '${k}':[^\\n]*flag\\(end\\)`).test(noReads) || new RegExp(`case '${k}':(?:[^\\n]*\\n){1,2}[^\\n]*flag\\(end\\)`).test(noReads)) return true;
  const e = k.replace(/[$]/g, '\\$');
  return new RegExp(`(mark\\s*:\\s*['"]${e}['"])|(\\b${e}\\s*=[^=])|(\\[['"]${e}['"]\\]\\s*=[^=])|(['"]${e}['"]\\s*[,)}])|(\\b${e}\\s*:\\s*(?!\\{|[A-Za-z_]+\\s*\\(|['"\\[]|\\d))`).test(noReads);
};

type Row = [string, string];
const bad: Row[] = [], orphan: Row[] = [], dead: Row[] = [], hidden: Row[] = [], ends: Row[] = [];
const endsSeen = new Map<string, string>();
for (const [npc, g] of Object.entries(DIALOGS)) {
  const ids = Object.keys(g); if (!ids.length) continue;
  const into = new Set<string>();
  for (const [id, n] of Object.entries(g)) {
    if (!n.end && !n.options?.length) dead.push([`${npc}.${id}`, n.text.slice(0, 70)]);
    if (n.end) endsSeen.set(`${npc}:${n.end}`, `${npc}.${id}`);
    for (const o of n.options ?? []) {
      for (const t of [o.ok, o.fail].filter(Boolean) as string[]) { into.add(t); if (!g[t]) bad.push([`${npc}.${id}`, `«${o.text.slice(0, 40)}» → ${t}`]); }
      for (const k of [o.needFlag ?? []].flat()) if (!writes(k)) hidden.push([`${npc}.${id}`, `«${o.text.slice(0, 40)}» ждёт флаг ${k}`]);
    }
  }
  // начала разговора: start и узлы, имена которых упоминаются в коде строкой (сервер открывает их сам)
  for (const id of ids) if (id !== 'start' && !into.has(id) && !templ(id, all) && !new RegExp(`['"\`]${id}['"\`]`).test(all.replace(new RegExp(`\\b${id}\\s*:`, 'g'), ''))) orphan.push([`${npc}.${id}`, g[id].text.slice(0, 70)]);
}
// исходы: строка end должна встречаться в коде сервера ещё где-то, кроме самих разговоров
const server = src.filter(([f]) => f.replace(/\\/g, '/').startsWith('apps/server')).map(([, s]) => s).join('\n');
// bye — обычное «до свидания»; volna_voice_ulka, v163_task_3 и z02_next1 разбираются по началу строки
const handled = (end: string) => { if (end === 'bye') return true; if (new RegExp(`['"]${end}['"]`).test(server)) return true;
  if (/\d+$/.test(end) && new RegExp(`['"\`^]${end.replace(/\d+$/, '')}`).test(server)) return true;
  for (let i = end.lastIndexOf('_'); i > 3; i = end.lastIndexOf('_', i - 1)) if (new RegExp(`['"\`^]${end.slice(0, i + 1)}`).test(server)) return true; return false; };
for (const [key, where] of endsSeen) { const end = key.split(':')[1]; if (!handled(end)) ends.push([where, `исход ${end}`]); }

// флаги, которые читает список заданий
const quests = readFileSync('packages/shared/src/quests.ts', 'utf8');
const qreads = new Set([...quests.matchAll(/\bf\.([a-z][a-z0-9_]+)/g)].map(m => m[1]));
const qdead: Row[] = [...qreads].filter(k => !writes(k)).map(k => ['quests.ts', `флаг ${k}`]);
// реакции жителей на флаги мира: строку не услышать, если флаг никто не ставит
const { NPC_REACTIONS } = await import('../packages/shared/src/legends/reactions.ts');
const noReact = noReads.replace(/\{\s*npc:\s*'[^']*',\s*flag:\s*'[^']*'/g, '');
const rdead: Row[] = [...new Set(NPC_REACTIONS.map(x => x.flag))].filter(k => { const e = k.replace(/[$]/g, '\\$'); return !new RegExp(`(\\b${e}\\s*[:=][^=])|(\\[['"]${e}['"]\\]\\s*=[^=])|(['"]${e}['"]\\s*[,)])`).test(noReact); })
  .map(k => ['реакции', `флаг ${k}: ${NPC_REACTIONS.filter(x => x.flag === k).map(x => x.npc).join(', ')}`]);

const table = (title: string, why: string, rows: Row[]) => rows.length ? ['', `## ${title}: ${rows.length}`, '', why, '', '| где | что |', '|---|---|', ...rows.map(([a, b]) => `| ${a} | ${b.replace(/\|/g, '/')} |`)] : [];
const md = ['# Проверка разговоров и заданий', '', `Разговоров: ${Object.keys(DIALOGS).length}, узлов: ${Object.values(DIALOGS).reduce((n, g) => n + Object.keys(g).length, 0)}.`,
  ...table('Переход в пустоту', 'Ответ ведёт в узел, которого нет: разговор оборвётся.', bad),
  ...table('Исход без обработки', 'Сервер не знает этот исход: разговор кончится ничем.', ends),
  ...table('Тупик', 'У узла нет ни ответов, ни исхода.', dead),
  ...table('Ответ, который не открыть', 'Ответ ждёт флаг, который нигде не ставится.', hidden),
  ...table('Флаг заданий без записи', 'Список заданий читает флаг, который никто не ставит.', qdead),
  ...table('Реакция, которую не услышать', 'Жители отвечают на флаг, который никто не ставит.', rdead),
  ...table('Недостижимый узел', 'В узел не ведёт ни один ответ, и код не открывает его по имени.', orphan)].join('\n');
mkdirSync('reports', { recursive: true }); writeFileSync('reports/quest-check.md', md + '\n');
console.log(`reports/quest-check.md: пустота ${bad.length}, исходы ${ends.length}, тупики ${dead.length}, не открыть ${hidden.length}, флаги заданий ${qdead.length}, реакции ${rdead.length}, недостижимо ${orphan.length}`);
process.exit(bad.length ? 1 : 0);
