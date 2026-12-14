/** Ключ записи реплики: короткий хеш «кто|текст» (FNV-1a). Поменялся текст — нужна новая запись */
export function voiceKey(who: string, text: string): string {
  let h1 = 0x811c9dc5, h2 = 0x1b873593; const s = `${who}|${text}`;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0; h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0; }
  return h1.toString(36).padStart(7, '0') + h2.toString(36).padStart(7, '0');
}
