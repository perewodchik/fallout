// npm run lint:style — проверка стиля по docs/STYLE.md. Считает нарушения и не даёт им расти (храповик):
// цвета #hex мимо палитры, материалы мимо библиотеки, слова-пустышки и чужие имена в текстах игры.
// npm run lint:style -- --update — записать текущие числа как новую планку (только когда их стало меньше).
// npm run lint:style -- --list hex|mat|words|names — показать места.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
// пути всегда с прямой чертой: на Windows URL.pathname давал «/C:/…», а join — обратные черты, и фильтры /apps/client/ не срабатывали
const { join, relative } = posix;

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replace(/\\/g, '/');
const BASE = join(ROOT, 'tools/lint-style.baseline.json');
const files = (dir) => readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.(tsx?|mts)$/.test(f) && !/\.test\./.test(f) ? [p] : []; });
const SRC = [...files(join(ROOT, 'apps/client/src')), ...files(join(ROOT, 'apps/server/src')), ...files(join(ROOT, 'packages/shared/src'))];
const CLIENT = SRC.filter(f => f.includes('/apps/client/'));
const STYLE_LIB = /\/style\/(palette|materials|grade|kit)\.ts$|\/pbr\.ts$/;

// слова-пустышки (корни, чтобы ловить формы) — docs/STYLE.md, раздел 10
const EMPTY = ['таинствен', 'загадочн', 'древн', 'невероятн', 'эпичн', 'окутан', 'погрузит', 'откройте для себя', 'полный опасност', 'хранит много тайн', 'не просто '];
// узнаваемое из чужих игр — в нашем мире своё
const FOREIGN = ['fallout', 'vault-tec', 'vault tec', 'pip-boy', 'pipboy', 'nuka', 'нюка', 'пип-бой', 'волт-тек', 'brotherhood of steel', 'братство стали', 'анклав', 'enclave', 'супермутант', 'super mutant', 'когти смерти', 'коготь смерти', 'deathclaw', 'ядер-кол', 'ядер кол'];

const strings = (src) => [...src.matchAll(/(['"`])((?:\\.|(?!\1)[^\\])*?)\1/g)].map(m => [m[2], src.slice(0, m.index).split('\n').length]);
const found = { hex: [], mat: [], words: [], names: [], eaten: [] };
// код, съеденный комментарием: правка потеряла перевод строки, и вызовы после «// пояснение» перестали работать (так пропали дверь лачуги и скамьи «Автоматики»)
const EATEN = /(?<![:'"`/])\/\/(?!\/)\s*[^\s].*?[а-яё)\]»—].*?\s(?:for \((?:const|let) |(?:[A-Za-z]\w*\.)?[A-Za-z]\w*\((?:'[\w]+', )?[^а-яё()]*(?:\([^()]*\)[^а-яё()]*)*\)[;,]\s*(?:$|[A-Za-z]))/;
for (const f of SRC) {
  const src = readFileSync(f, 'utf8'), rel = relative(ROOT, f), lines = src.split('\n');
  lines.forEach((l, i) => { const m = l.match(EATEN); if (m && !/^\s*\/\//.test(l)) found.eaten.push(`${rel}:${i + 1} ${m[0].slice(0, 120)}`); });
  if (CLIENT.includes(f) && !STYLE_LIB.test(f)) {
    lines.forEach((l, i) => {
      if (/^\s*\/\//.test(l)) return;
      for (const m of l.matchAll(/['"`]#[0-9a-fA-F]{3,8}\b|0x[0-9a-fA-F]{6}\b/g)) found.hex.push(`${rel}:${i + 1} ${m[0]}`);
      for (const m of l.matchAll(/new THREE\.Mesh(Standard|Physical|Lambert|Phong|Basic)Material\(/g)) found.mat.push(`${rel}:${i + 1} ${m[0]}`);
    });
  }
  for (const [s, line] of strings(src)) {
    if (!/[а-яё]/i.test(s)) continue; const low = s.toLowerCase();
    for (const w of EMPTY) if (low.includes(w)) found.words.push(`${rel}:${line} «${w.trim()}» в «${s.slice(0, 70)}»`);
  }
  const low = src.toLowerCase();
  for (const w of FOREIGN) { let i = -1; while ((i = low.indexOf(w, i + 1)) >= 0) if (!/[a-zа-яё]/.test(low[i - 1] ?? ' ')) found.names.push(`${rel}:${low.slice(0, i).split('\n').length} «${w}»`); }
}
const now = Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.length]));
const base = existsSync(BASE) ? JSON.parse(readFileSync(BASE, 'utf8')) : now;
const TITLE = { hex: 'цвета #hex мимо палитры', mat: 'материалы мимо библиотеки', words: 'слова-пустышки в текстах', names: 'чужие имена', eaten: 'код внутри комментария' };
const li = process.argv.indexOf('--list'); if (li > 0) { const k = process.argv[li + 1]; console.log((found[k] ?? []).join('\n')); process.exit(0); }
let bad = false;
for (const k of Object.keys(found)) {
  const d = now[k] - (base[k] ?? 0), mark = d > 0 ? '✗ выросло' : d < 0 ? '✓ меньше' : '·';
  console.log(`${mark} ${TITLE[k]}: ${now[k]} (планка ${base[k] ?? 0})`); if (d > 0) { bad = true; console.log('   новые места: npm run lint:style -- --list ' + k); }
}
if (process.argv.includes('--update') || !existsSync(BASE)) { writeFileSync(BASE, JSON.stringify(now, null, 1) + '\n'); console.log('планка записана: tools/lint-style.baseline.json'); }
process.exit(bad ? 1 : 0);
