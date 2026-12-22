// Номер игрока (p.id) — это номер соединения: при каждом входе он новый. А задания помнят по нему роли, найденные карты,
// письма, голоса. Одно правило на всех: вошёл знакомый герой — его прежний номер заменяется новым во всём состоянии заданий.
// Номера случайные, с обычными строками не совпадают, поэтому меняем точные совпадения: ключи и значения.
/** Обходит объекты, массивы, Map и Set внутри root; всё из skip (комната, игроки, связь) не трогает */
export function renameId(root: unknown, from: string, to: string, skip: Iterable<object> = []) {
  if (!from || from === to) return;
  const seen = new Set<object>(skip), queue: unknown[] = [root];
  const next = (v: unknown) => { if (v && typeof v === 'object') queue.push(v); };
  while (queue.length) {
    const o = queue.pop() as any; if (!o || typeof o !== 'object' || seen.has(o) || ArrayBuffer.isView(o) || Object.isFrozen(o)) continue; seen.add(o);
    if (o instanceof Map) {
      if (o.has(from)) { const v = o.get(from); o.delete(from); if (!o.has(to)) o.set(to, v); }
      for (const [k, v] of o) if (v === from) o.set(k, to); else next(v);
    } else if (o instanceof Set) { if (o.delete(from)) o.add(to); for (const v of o) next(v); }
    else for (const k of Object.keys(o)) {
      const v = o[k]; if (v === from) o[k] = to; else next(v);
      if (k === from) { if (!(to in o)) o[to] = o[k]; delete o[k]; }
    }
  }
}
