// Проверка мира (tools/world-check) ставит globalThis.__WC_WHERE: тогда сборщики (Build в Vault.tsx, Kit в PlateauKit.tsx)
// помнят, какая строка какой кусок поставила, и слитый меш перестаёт быть одной деталью «Vault.tsx» на всю локацию. В игре не работает.
export const WC_WHERE = () => !!(globalThis as { __WC_WHERE?: boolean }).__WC_WHERE;
/** «Файл:строка ← файл:строка» первых двух кадров стека вне самих сборщиков */
export const whereOf = (st = '') => st.split('\n').slice(2).filter(l => !/at (Build|Local|Kit)\./.test(l)).map(l => l.match(/([\w.]+\.tsx?):(\d+):\d+\)?$/)).filter(Boolean).slice(0, 2).map(m => `${m![1]}:${m![2]}`).join(' ← ');
/** Проверка мира ставит globalThis.__WC_ALL: то, что игра подгружает по расстоянию до игрока (добыча у дорог), рисуется всё сразу,
 *  иначе проверка видит коробки столкновений без вида и пишет их в «невидимые стены». В игре не работает. */
export const WC_ALL = () => !!(globalThis as { __WC_ALL?: boolean }).__WC_ALL;
