// Серверная часть баг-трекера (F1): сохраняет скриншоты и описание в bugs/reports/ и ведёт общий список bugs/BUGS.md.
import express, { type Express } from 'express';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_BUGS_DIR = fileURLToPath(new URL('../../../bugs', import.meta.url));

export const BUGS_HEADER = `# Список багов

> **Инструкция для агента:**
> 1. Открытые баги отмечены \`- [ ]\`. Подробное описание и скриншот(ы) каждого открытого бага лежат в \`bugs/reports/\` (ссылки указаны рядом с записью).
> 2. После того как баг исправлен и проверен:
>    - отметь его в этом файле как исправленный: замени \`- [ ]\` на \`- [x]\` (при желании добавь короткую пометку об исправлении — запись остаётся здесь для истории);
>    - **обязательно удали** все его скриншоты (\`bugs/reports/bug-NNN*.png\`) и файл описания (\`bugs/reports/bug-NNN.md\`) с диска;
>    - убери ссылки на удалённые файлы из строки этого бага.
> 3. Важные причины поломок и правила на будущее также стоит заносить в \`docs/bug-notes.md\`.

## Баги
`;

export interface BugMeta {
  screen?: string;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  pitch?: number;
  place?: string;
  hero?: string;
  weapon?: string;
  url?: string;
}

export interface BugEntry {
  id: string;
  fixed: boolean;
  date: string;
  summary: string;
  hasReport: boolean;
  hasScreenshot: boolean;
  screenshotCount: number;
}

const LINE_RE = /^- \[([ xX])\] \*\*#(\d+)\*\*\s*(?:\(([^)]*)\)\s*)?[—-]\s*(.+)$/;

function padId(n: number): string {
  return String(n).padStart(3, '0');
}

function formatNow(d = new Date()): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function screenshotFileName(id: string, index = 1): string {
  return index <= 1 ? `bug-${id}.png` : `bug-${id}-${index}.png`;
}

function listBugScreenshots(reportsDir: string, id: string): string[] {
  if (!existsSync(reportsDir)) return [];
  const files: { idx: number; name: string }[] = [];
  for (const name of readdirSync(reportsDir)) {
    if (name === `bug-${id}.png`) {
      files.push({ idx: 1, name });
    } else {
      const m = new RegExp(`^bug-${id}-(\\d+)\\.png$`).exec(name);
      if (m) files.push({ idx: Number(m[1]), name });
    }
  }
  return files.sort((a, b) => a.idx - b.idx).map(f => f.name);
}

export function ensureBugsFile(dir = DEFAULT_BUGS_DIR): string {
  mkdirSync(join(dir, 'reports'), { recursive: true });
  const file = join(dir, 'BUGS.md');
  if (!existsSync(file)) writeFileSync(file, BUGS_HEADER + '\n', 'utf8');
  return file;
}

function cleanSummary(raw: string): string {
  return raw
    .replace(/\s*·\s*\[описание\]\([^)]+\)/g, '')
    .replace(/\s*·\s*\[скриншот(?:\s*\d+)?\]\([^)]+\)/g, '')
    .trim();
}

export function listBugs(dir = DEFAULT_BUGS_DIR): BugEntry[] {
  const file = ensureBugsFile(dir);
  const reportsDir = join(dir, 'reports');
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  const items: BugEntry[] = [];
  for (const line of lines) {
    const m = LINE_RE.exec(line);
    if (!m) continue;
    const id = m[2];
    const shots = listBugScreenshots(reportsDir, id);
    items.push({
      id,
      fixed: m[1].toLowerCase() === 'x',
      date: (m[3] ?? '').trim(),
      summary: cleanSummary(m[4]),
      hasReport: existsSync(join(reportsDir, `bug-${id}.md`)),
      hasScreenshot: shots.length > 0,
      screenshotCount: shots.length,
    });
  }
  return items;
}

function nextBugNumber(dir: string, existing: BugEntry[]): number {
  let max = 0;
  for (const item of existing) max = Math.max(max, Number(item.id) || 0);
  const reportsDir = join(dir, 'reports');
  if (existsSync(reportsDir)) {
    for (const name of readdirSync(reportsDir)) {
      const m = /^bug-(\d+)(?:-\d+)?\.(md|png)$/i.exec(name);
      if (m) max = Math.max(max, Number(m[1]) || 0);
    }
  }
  return max + 1;
}

export function createBug(
  input: { text: string; screenshot?: string | null; screenshots?: (string | null | undefined)[]; meta?: BugMeta | null },
  dir = DEFAULT_BUGS_DIR,
): BugEntry {
  const text = String(input.text ?? '').trim();
  if (!text) throw new Error('Пустое описание бага');

  const file = ensureBugsFile(dir);
  const reportsDir = join(dir, 'reports');
  const existing = listBugs(dir);
  const id = padId(nextBugNumber(dir, existing));
  const date = formatNow();

  const rawShots: string[] = [];
  if (Array.isArray(input.screenshots)) {
    for (const s of input.screenshots) if (typeof s === 'string' && s) rawShots.push(s);
  } else if (typeof input.screenshot === 'string' && input.screenshot) {
    rawShots.push(input.screenshot);
  }

  const savedShots: string[] = [];
  for (const shot of rawShots.slice(0, 6)) {
    const shotMatch = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(shot);
    if (!shotMatch) continue;
    const buf = Buffer.from(shotMatch[2], 'base64');
    if (buf.length > 0 && buf.length <= 15 * 1024 * 1024) {
      const fname = screenshotFileName(id, savedShots.length + 1);
      writeFileSync(join(reportsDir, fname), buf);
      savedShots.push(fname);
    }
  }

  const meta = input.meta ?? {};
  const metaLines: string[] = [];
  if (meta.screen) metaLines.push(`- Экран: \`${meta.screen}\``);
  if (meta.place) metaLines.push(`- Место: ${meta.place}`);
  if (typeof meta.x === 'number' && typeof meta.y === 'number' && typeof meta.z === 'number') {
    metaLines.push(`- Координаты: \`x=${meta.x.toFixed(2)}, y=${meta.y.toFixed(2)}, z=${meta.z.toFixed(2)}\``);
  }
  if (typeof meta.yaw === 'number' && typeof meta.pitch === 'number') {
    metaLines.push(`- Камера: \`yaw=${meta.yaw.toFixed(2)}, pitch=${meta.pitch.toFixed(2)}\``);
  }
  if (meta.hero) metaLines.push(`- Житель: ${meta.hero}`);
  if (meta.weapon) metaLines.push(`- Оружие: \`${meta.weapon}\``);
  if (meta.url) metaLines.push(`- URL: ${meta.url}`);

  const reportParts = [
    `# Баг #${id}`,
    '',
    `Дата: ${date}`,
    '',
    '## Описание',
    '',
    text,
  ];
  if (metaLines.length) {
    reportParts.push('', '## Контекст', '', ...metaLines);
  }
  if (savedShots.length) {
    reportParts.push('', savedShots.length === 1 ? '## Скриншот' : '## Скриншоты', '');
    savedShots.forEach((fname, i) => {
      const label = savedShots.length === 1 ? `Скриншот бага #${id}` : `Скриншот ${i + 1} бага #${id}`;
      reportParts.push(`![${label}](${fname})`);
    });
  }
  writeFileSync(join(reportsDir, `bug-${id}.md`), reportParts.join('\n') + '\n', 'utf8');

  const summary = text.replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const links = [`[описание](reports/bug-${id}.md)`];
  savedShots.forEach((fname, i) => {
    links.push(`[${savedShots.length === 1 ? 'скриншот' : `скриншот ${i + 1}`}](reports/${fname})`);
  });
  const entryLine = `- [ ] **#${id}** (${date}) — ${summary} · ${links.join(' · ')}`;

  const current = readFileSync(file, 'utf8');
  const sep = current.endsWith('\n') ? '' : '\n';
  writeFileSync(file, `${current}${sep}${entryLine}\n`, 'utf8');

  return {
    id,
    fixed: false,
    date,
    summary,
    hasReport: true,
    hasScreenshot: savedShots.length > 0,
    screenshotCount: savedShots.length,
  };
}

export function toggleBug(id: string, fixed: boolean, dir = DEFAULT_BUGS_DIR, note?: string): BugEntry | null {
  if (!/^\d{1,6}$/.test(id)) return null;
  const file = ensureBugsFile(dir);
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  let found = false;
  const cleanNote = typeof note === 'string' ? note.replace(/\r?\n+/g, ' ').trim() : '';
  const next = lines.map(line => {
    const m = LINE_RE.exec(line);
    if (!m || m[2] !== id) return line;
    found = true;
    let out = line.replace(/^- \[[ xX]\]/, fixed ? '- [x]' : '- [ ]');
    if (fixed && cleanNote && !out.includes(`*(${cleanNote})*`)) {
      out = `${out} *(${cleanNote})*`;
    }
    return out;
  });
  if (!found) return null;
  writeFileSync(file, next.join('\n'), 'utf8');
  return listBugs(dir).find(b => b.id === id) ?? null;
}

export function readBugReport(id: string, dir = DEFAULT_BUGS_DIR): string | null {
  if (!/^\d{1,6}$/.test(id)) return null;
  const file = join(dir, 'reports', `bug-${id}.md`);
  if (!existsSync(file)) return null;
  try { return readFileSync(file, 'utf8'); } catch { return null; }
}

export function serveBugs(app: Express, dir = DEFAULT_BUGS_DIR) {
  ensureBugsFile(dir);

  app.use('/api/bugs', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/bugs', (_req, res) => {
    res.json({ bugs: listBugs(dir), file: 'bugs/BUGS.md' });
  });

  app.get('/api/bugs/:id/screenshot', (req, res) => {
    const id = req.params.id;
    const idx = Math.max(1, Number(req.query.n) || 1);
    if (!/^\d{1,6}$/.test(id) || idx > 10) { res.status(400).end(); return; }
    const img = join(dir, 'reports', screenshotFileName(id, idx));
    if (!existsSync(img)) { res.status(404).end(); return; }
    res.type('image/png').sendFile(img, { dotfiles: 'allow' });
  });

  app.post('/api/bugs', express.json({ type: () => true, limit: '35mb' }), (req, res) => {
    try {
      const bug = createBug({
        text: req.body?.text,
        screenshot: req.body?.screenshot,
        screenshots: req.body?.screenshots,
        meta: req.body?.meta,
      }, dir);
      res.status(201).json({ bug });
    } catch (e: any) {
      res.status(400).json({ error: String(e?.message || e) });
    }
  });

  app.patch('/api/bugs/:id', express.json({ type: () => true, limit: '2kb' }), (req, res) => {
    const id = req.params.id;
    if (typeof req.body?.fixed !== 'boolean') {
      res.status(400).json({ error: 'Ожидается поле fixed: boolean' });
      return;
    }
    const bug = toggleBug(id, req.body.fixed, dir);
    if (!bug) { res.status(404).json({ error: 'Баг не найден' }); return; }
    res.json({ bug });
  });
}
