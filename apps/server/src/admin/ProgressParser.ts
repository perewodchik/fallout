// Парсер docs/progress.md для вкладки «Готовность» в админке: места, задания, сюжетные линии и общие проценты.
import { SPOTS_OF } from './places.ts';

export interface PlaceProgress {
  group: string;
  name: string;
  done: string;
  pct: number | null;
  content: string;
  interest: string;
  checked: string;
  todo: string;
  spots: string[];
}

export interface QuestProgress {
  group: string;
  name: string;
  done: string;
  pct: number | null;
  interest: string;
  checked: string;
  test: string;
  todo: string;
}

export interface GroupSummary {
  kind: 'places' | 'quests';
  group: string;
  avgPct: number;
  count: number;
  checkedCount: number;
}

export interface GameProgress {
  updated: string;
  places: PlaceProgress[];
  paper: string[];
  quests: QuestProgress[];
  firstCheck: string[];
  summary: {
    overallPct: number;
    placesPct: number;
    placesCount: number;
    placesChecked: number;
    paperCount: number;
    questsPct: number;
    questsCount: number;
    questsChecked: number;
    questsTested: number;
    byGroup: GroupSummary[];
  };
}

function parsePct(raw: string): number | null {
  const m = /(\d+)\s*%/.exec(raw);
  return m ? Math.max(0, Math.min(100, Number(m[1]))) : null;
}

const isChecked = (s: string) => /^да\b/i.test(s.trim());
const avg = (nums: number[]) => (nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : 0);

export function readGameProgress(md: string): GameProgress {
  const text = md.replace(/\r/g, '');
  const updated = /Обновлено\s+([^\n.]+)/.exec(text)?.[1]?.trim() ?? '';

  // 1. Места
  const placesPart = text.split('\n## Места\n')[1]?.split('\n## ')[0] ?? '';
  const places: PlaceProgress[] = [];
  let paper: string[] = [];
  let group = 'Долина';
  let head: string[] = [];
  for (const line of placesPart.split('\n')) {
    if (line.startsWith('### ')) { group = line.slice(4).trim(); head = []; continue; }
    if (group.startsWith('Только на бумаге')) {
      if (line.trim()) paper = line.trim().replace(/\.$/, '').split(/,\s*/).filter(Boolean);
      continue;
    }
    if (!line.startsWith('|')) continue;
    const c = line.split('|').slice(1, -1).map(s => s.trim());
    if (/^-+$/.test(c[0])) continue;
    if (!head.length) { head = c; continue; }
    const at = (n: string) => { const i = head.indexOf(n); return i >= 0 ? (c[i] ?? '') : ''; };
    const done = at('Готово');
    places.push({
      group,
      name: c[0],
      done,
      pct: parsePct(done),
      content: at('Наполнение') || (at('Тайников') ? `тайников: ${at('Тайников')}` : ''),
      interest: at('Интерес'),
      checked: at('Проверял владелец') || 'нет',
      todo: at('Чего не хватает'),
      spots: (SPOTS_OF[c[0]] ?? []).map(s => s.name),
    });
  }

  // 2. Задания
  const questsPart = text.split('\n## Задания\n')[1]?.split('\n## ')[0] ?? '';
  const quests: QuestProgress[] = [];
  group = 'Главный сюжет';
  head = [];
  for (const line of questsPart.split('\n')) {
    if (line.startsWith('### ')) { group = line.slice(4).trim(); head = []; continue; }
    if (!line.startsWith('|')) continue;
    const c = line.split('|').slice(1, -1).map(s => s.trim());
    if (/^-+$/.test(c[0])) continue;
    if (!head.length) { head = c; continue; }
    const at = (n: string) => { const i = head.indexOf(n); return i >= 0 ? (c[i] ?? '') : ''; };
    const done = at('Готово');
    quests.push({
      group,
      name: c[0],
      done,
      pct: parsePct(done),
      interest: at('Интерес'),
      checked: at('Проверял владелец') || 'нет',
      test: at('Тест') || '—',
      todo: at('Чего не хватает') || at('Как сделано сейчас'),
    });
  }

  // 3. Что проверить первым
  const firstPart = text.split('\n## Что проверить первым\n')[1]?.split('\n## ')[0] ?? '';
  const firstCheck = firstPart
    .split('\n')
    .map(l => l.trim())
    .filter(l => /^\d+\.\s+/.test(l))
    .map(l => l.replace(/^\d+\.\s+/, '').replace(/\*\*/g, ''));

  // 4. Сводка по группам и общая
  const byGroup: GroupSummary[] = [];
  const pGroups = new Map<string, PlaceProgress[]>();
  for (const p of places) { const list = pGroups.get(p.group) ?? []; list.push(p); pGroups.set(p.group, list); }
  for (const [g, list] of pGroups) {
    const pcts = list.map(x => x.pct).filter((v): v is number => v !== null);
    byGroup.push({ kind: 'places', group: g, avgPct: avg(pcts), count: list.length, checkedCount: list.filter(x => isChecked(x.checked)).length });
  }
  if (paper.length) {
    byGroup.push({ kind: 'places', group: 'Только на бумаге', avgPct: 0, count: paper.length, checkedCount: 0 });
  }

  const qGroups = new Map<string, QuestProgress[]>();
  for (const q of quests) { const list = qGroups.get(q.group) ?? []; list.push(q); qGroups.set(q.group, list); }
  for (const [g, list] of qGroups) {
    const pcts = list.map(x => x.pct).filter((v): v is number => v !== null);
    byGroup.push({ kind: 'quests', group: g, avgPct: avg(pcts), count: list.length, checkedCount: list.filter(x => isChecked(x.checked)).length });
  }

  const placePcts = [...places.map(x => x.pct).filter((v): v is number => v !== null), ...paper.map(() => 0)];
  const questPcts = quests.map(x => x.pct).filter((v): v is number => v !== null);
  const placesPct = avg(placePcts);
  const questsPct = avg(questPcts);
  const overallPct = avg([...placePcts, ...questPcts]);

  return {
    updated,
    places,
    paper,
    quests,
    firstCheck,
    summary: {
      overallPct,
      placesPct,
      placesCount: places.length + paper.length,
      placesChecked: places.filter(x => isChecked(x.checked)).length,
      paperCount: paper.length,
      questsPct,
      questsCount: quests.length,
      questsChecked: quests.filter(x => isChecked(x.checked)).length,
      questsTested: quests.filter(x => /^есть/i.test(x.test)).length,
      byGroup,
    },
  };
}

export interface ProgressPatch {
  kind: 'places' | 'quests';
  name: string;
  done?: string;
  checked?: string;
  todo?: string;
}

const cleanCell = (v: string) => v.replace(/[\r\n|]+/g, ' ').trim();

function todayRu(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** Обновляет одну строку в таблице docs/progress.md (Готово / Проверял владелец / Чего не хватает), не трогая остальной документ */
export function updateGameProgress(md: string, patch: ProgressPatch): { ok: boolean; md?: string; error?: string } {
  const name = patch.name.trim();
  if (!name) return { ok: false, error: 'Не указано название объекта' };
  const targetSection = patch.kind === 'places' ? '## Места' : '## Задания';
  const eol = md.includes('\r\n') ? '\r\n' : '\n';
  const lines = md.split(/\r?\n/);

  let inSection = false;
  let head: string[] = [];
  let updatedRow = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('## ')) {
      inSection = line.trim() === targetSection;
      head = [];
      continue;
    }
    if (!inSection) continue;
    if (line.startsWith('### ')) { head = []; continue; }
    if (!line.startsWith('|')) continue;

    const cells = line.split('|').slice(1, -1).map(s => s.trim());
    if (!cells.length || /^-+$/.test(cells[0])) continue;
    if (!head.length) { head = cells; continue; }

    if (cells[0] !== name) continue;

    const setCol = (colName: string, val: string) => {
      const idx = head.indexOf(colName);
      if (idx >= 0) cells[idx] = cleanCell(val);
    };

    if (patch.done !== undefined) setCol('Готово', patch.done);
    if (patch.checked !== undefined) setCol('Проверял владелец', patch.checked);
    if (patch.todo !== undefined) {
      if (head.includes('Чего не хватает')) setCol('Чего не хватает', patch.todo);
      else if (head.includes('Как сделано сейчас')) setCol('Как сделано сейчас', patch.todo);
    }

    lines[i] = `| ${cells.join(' | ')} |`;
    updatedRow = true;
    break;
  }

  if (!updatedRow) return { ok: false, error: `Строка «${name}» не найдена в docs/progress.md` };

  // Обновляем дату «Обновлено ...» в шапке
  for (let i = 0; i < Math.min(10, lines.length); i++) {
    if (lines[i].startsWith('Обновлено ')) {
      lines[i] = lines[i].replace(/^Обновлено\s+[^.]+/, `Обновлено ${todayRu()}`);
      break;
    }
  }

  return { ok: true, md: lines.join(eol) };
}
