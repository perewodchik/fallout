// Быстрые слоты 1–8: ствол, дубинка или химия. Назначаются в браслете (ИНВЕНТАРЬ: выбрать предмет и нажать цифру), хранятся на этом ПК.
import { ITEMS, WEAPONS } from '@db/shared';
export type Slots = Record<number, string>;
export const getSlots = (): Slots => { try { return { 3: 'stim', ...JSON.parse(localStorage.getItem('db.slots') || '{}') }; } catch { return { 3: 'stim' }; } };
export const canSlot = (id: string) => !!WEAPONS[id] || id === 'baton' || id === 'camp_kit' || !!ITEMS[id]?.heal || !!ITEMS[id]?.radShield || !!ITEMS[id]?.radCure;
export const slotOf = (id: string) => Number(Object.entries(getSlots()).find(([, v]) => v === id)?.[0] ?? 0);
export function setSlot(n: number, id: string) {
  const s = getSlots(); for (const k of Object.keys(s)) if (s[+k] === id) s[+k] = '';
  s[n] = id; putSlots(s); tell.forEach(f => f(s));
}
/** Слоты пришли с другого экрана (телефон ↔ ПК) */
export const putSlots = (s: Slots) => localStorage.setItem('db.slots', JSON.stringify(s));
const tell: ((s: Slots) => void)[] = [];
export const onSlots = (f: (s: Slots) => void) => { tell.push(f); };
