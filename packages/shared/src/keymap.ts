// Переназначение клавиш. Игра везде слушает «родные» коды (KeyE — действие, KeyF — пинок…),
// а игрок может повесить действие на другую физическую клавишу. Ввод переводит физический код в родной,
// поэтому остальной код ничего не знает о раскладке игрока. Esc, цифры и мышь не переназначаются.

export type KeyGroup = 'move' | 'fight' | 'act' | 'pip';
export interface KeyAction { id: string; group: KeyGroup; code: string; label: string; hint?: string }

export const KEY_GROUPS: [KeyGroup, string][] = [['move', 'Движение'], ['fight', 'Бой'], ['act', 'Действия'], ['pip', 'Браслет и связь']];

export const KEY_ACTIONS: KeyAction[] = [
  { id: 'fwd', group: 'move', code: 'KeyW', label: 'Вперёд' },
  { id: 'back', group: 'move', code: 'KeyS', label: 'Назад' },
  { id: 'left', group: 'move', code: 'KeyA', label: 'Влево' },
  { id: 'right', group: 'move', code: 'KeyD', label: 'Вправо' },
  { id: 'jump', group: 'move', code: 'Space', label: 'Прыжок' },
  { id: 'sprint', group: 'move', code: 'ShiftLeft', label: 'Бег' },
  { id: 'crouch', group: 'move', code: 'KeyC', label: 'Присесть', hint: 'Ctrl тоже работает' },
  { id: 'kick', group: 'fight', code: 'KeyF', label: 'Пинок', hint: 'в машине — сменить место' },
  { id: 'holster', group: 'fight', code: 'KeyX', label: 'Убрать или достать ствол' },
  { id: 'pulse', group: 'fight', code: 'KeyQ', label: 'Прицел-Пульс' },
  { id: 'nade', group: 'fight', code: 'KeyG', label: 'Граната', hint: 'держать — дальше' },
  { id: 'reload', group: 'fight', code: 'KeyR', label: 'Перезарядка' },
  { id: 'use', group: 'act', code: 'KeyE', label: 'Действие, обыскать', hint: 'держать — поднять раненого, E E — на плечо' },
  { id: 'emote', group: 'act', code: 'KeyH', label: 'Эмоции, гудок, гармошка', hint: 'держать — колесо эмоций, коротко — повторить или ответить на «пять»' },
  { id: 'lootall', group: 'act', code: 'KeyZ', label: 'Взять всё из ящика', hint: 'не открывая; в стройке — отменить' },
  { id: 'suitout', group: 'act', code: 'KeyJ', label: 'Выйти из силовой брони' },
  { id: 'build', group: 'act', code: 'KeyB', label: 'Стройка на базе' },
  { id: 'mat', group: 'act', code: 'KeyT', label: 'Метка напарнику', hint: 'дважды — «опасно»; колёсико мыши — тоже метка; в стройке — материал' },
  { id: 'view', group: 'act', code: 'KeyV', label: 'Вид от 1-го или 3-го лица' },
  { id: 'pip', group: 'pip', code: 'Tab', label: 'Браслет «Пульс-3»' },
  { id: 'radio', group: 'pip', code: 'KeyN', label: 'Радио' },
  { id: 'chat', group: 'pip', code: 'Enter', label: 'Написать отряду и Клоду' },
  { id: 'voice', group: 'pip', code: 'KeyY', label: 'Сказать Клоду или жителю голосом', hint: 'держать' },
];

export type Binds = Record<string, string>;
const DEF: Binds = Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a.code]));
export const defaultBinds = (): Binds => ({ ...DEF });

/** Эти клавиши заняты насовсем: Esc — пауза, цифры — быстрые слоты, F1 — баг-репорт, F3 — сеть, системные клавиши */
export const RESERVED = /^(Escape|Digit[0-9]|F1|F3|F5|F11|F12|Meta(Left|Right)|OSLeft|OSRight|ContextMenu)$/;

/** Сохранённые клавиши → полный набор: чужие и повторы отбрасываются, недостающие — по умолчанию */
export function cleanBinds(raw: unknown): Binds {
  const b = defaultBinds();
  const src = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  for (const a of KEY_ACTIONS) { const c = src[a.id]; if (typeof c === 'string' && c && !RESERVED.test(c)) b[a.id] = c; }
  // действие без сохранённой клавиши (появилось в новой версии), а его родную уже заняли: берёт родную клавишу занявшего.
  // Иначе каждое новое действие в игре сбрасывало бы все клавиши игрока
  for (const a of KEY_ACTIONS) {
    if (typeof src[a.id] === 'string') continue;
    for (let i = 0; i < KEY_ACTIONS.length; i++) { const o = KEY_ACTIONS.find(x => x.id !== a.id && b[x.id] === b[a.id]); if (!o) break; b[a.id] = o.code; }
  }
  const seen = new Set<string>(); for (const a of KEY_ACTIONS) { if (seen.has(b[a.id])) return defaultBinds(); seen.add(b[a.id]); }
  return b;
}

/** Повесить действие на клавишу. Если клавиша уже занята — два действия меняются местами. */
export function rebind(binds: Binds, id: string, code: string): { binds: Binds; swapped: string | null } {
  if (!(id in DEF) || RESERVED.test(code)) return { binds, swapped: null };
  const next = { ...binds }, old = next[id], other = KEY_ACTIONS.find(a => a.id !== id && next[a.id] === code)?.id ?? null;
  next[id] = code; if (other) next[other] = old;
  return { binds: next, swapped: other };
}

/** Таблица перевода: физический код → родной. '' — клавиша сейчас ничего не делает (её действие переехало). */
export function remapTable(binds: Binds): Map<string, string> {
  const m = new Map<string, string>();
  for (const a of KEY_ACTIONS) if (binds[a.id] !== a.code) m.set(binds[a.id], a.code);
  const bound = new Set(Object.values(binds));
  for (const a of KEY_ACTIONS) if (!bound.has(a.code) && !m.has(a.code)) m.set(a.code, '');
  return m;
}
export const remapCode = (t: Map<string, string>, code: string) => t.has(code) ? t.get(code)! : code;

const NAMES: Record<string, string> = {
  Space: 'Пробел', ShiftLeft: 'Shift', ShiftRight: 'Правый Shift', ControlLeft: 'Ctrl', ControlRight: 'Правый Ctrl', AltLeft: 'Alt', AltRight: 'Правый Alt',
  Tab: 'Tab', Enter: 'Enter', Backspace: 'Bksp', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Escape: 'Esc', Delete: 'Del', Insert: 'Ins', Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
};
/** Подпись клавиши для подсказок: KeyE → E, Digit1 → 1, Numpad4 → Num 4 */
export function keyLabel(code: string): string {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code];
  let m = /^Key([A-Z])$/.exec(code); if (m) return m[1];
  m = /^Digit(\d)$/.exec(code); if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code); if (m) return 'Num ' + m[1];
  return code;
}
