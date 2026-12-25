// Тяжёлая добыча ограблений: один предмет в мире, который несут руками или везут в кузове. Общее для сервера и клиента.
// Где он сейчас — строка в флагах легенд: «x|z|кто несёт|второй|машина». Меняется, когда взяли, поставили или погрузили.
// Ход — apps/server/src/legends/Haul.ts, вид — apps/client/src/Heists.tsx
/** Player.carrying несущего: не напарник на плече, а груз */
export const HAUL = 'haul';
/** Все грузы: ключ строки, с какого флага груз в мире, его точка [E], имя для подсказок */
export const HAULS: { key: string; on: string; point: string; name: string; acc: string }[] = [{ key: 'h1_haul', on: 'h1_loose', point: 'h1_safe', name: 'Сейф', acc: 'сейф' },
  ...['h2_g1', 'h2_g2', 'h2_g3'].map(k => ({ key: k, on: 'h2_open', point: k, name: 'Ящик золота', acc: 'ящик золота' })),
  ...['h3_c1', 'h3_c2', 'h3_c3'].map(k => ({ key: k, on: 'h3_go', point: k, name: 'Ящик Ордена', acc: 'ящик Ордена' }))];
export interface HaulAt { x: number; z: number; by: string[]; car: number }
export const haulCode = (h: HaulAt) => [Math.round(h.x * 100) / 100, Math.round(h.z * 100) / 100, h.by[0] ?? '', h.by[1] ?? '', h.car || ''].join('|');
export function haulParse(v: unknown): HaulAt | null { if (typeof v !== 'string' || !v) return null; const [x, z, a, b, c] = v.split('|'); return { x: +x, z: +z, by: [a, b].filter(Boolean), car: +(c || 0) }; }
/** Скорость с грузом: один еле тащит, вдвоём — почти шагом */
export const haulMul = (h: HaulAt | null) => h && h.by.length > 1 ? 0.95 : 0.55;
/** Дальше друг от друга двое груз не удержат, м */
export const HAUL_APART = 3.2;
/** Где браться за груз в кузове: у заднего борта */
export const haulRear = (c: { x: number; z: number; yaw: number }, hl: number): [number, number] => [c.x + Math.sin(c.yaw) * (hl + 0.6), c.z + Math.cos(c.yaw) * (hl + 0.6)];
