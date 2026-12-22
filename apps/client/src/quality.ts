// Пресет качества графики — одно место для всего, что меняет цену кадра: тени, плотность пикселей, лампы, постобработка.
// Выбирается в настройках (db.quality) или адресом ?q=low|mid|high, применяется после обновления страницы.
//   low  — слабые ПК и автотесты без видеокарты: без теней и постобработки, плотность 0.75;
//   mid  — по умолчанию (Мак M2 владельца): тень солнца 2048 через кадр, плотность сама подстраивается под ~50 кадров и не выше 1.5;
//   high — сильная видеокарта (RTX 4070 и т. п.): тень 4096 каждый кадр, плотность до родной, постобработка (затенение N8AO, свечение).
export type Quality = 'low' | 'mid' | 'high';
const raw = new URLSearchParams(location.search).get('q') || localStorage.getItem('db.quality') || '';
export const QUALITY: Quality = raw === 'low' ? 'low' : raw === 'high' ? 'high' : 'mid';
export const QUALITIES: [Quality, string][] = [['low', 'Для слабого ПК'], ['mid', 'Обычная'], ['high', 'Высокая']];
export const setQuality = (q: Quality) => { if (q === 'mid') localStorage.removeItem('db.quality'); else localStorage.setItem('db.quality', q); };
export const savedQuality = (): Quality => { const s = localStorage.getItem('db.quality'); return s === 'low' || s === 'high' ? s : 'mid'; };

const dev = Math.max(1, window.devicePixelRatio || 1);
export const Q = {
  /** тень солнца */ shadows: QUALITY !== 'low', shadowSize: QUALITY === 'high' ? 4096 : 2048,
  /** тень рисуется каждый N-й кадр (солнце и игрок двигаются медленно — через кадр глаз не видит) */ shadowEvery: QUALITY === 'high' ? 1 : 2,
  /** плотность пикселей: старт, потолок, пол и сколько кадров держать (AutoRes) */
  dprStart: QUALITY === 'low' ? 0.75 : Math.min(dev, QUALITY === 'high' ? 2 : 1.25), dprMax: QUALITY === 'low' ? 0.75 : Math.min(dev, QUALITY === 'high' ? 2 : 1.5),
  dprMin: QUALITY === 'high' ? 1 : 0.75, fpsLow: QUALITY === 'high' ? 50 : 45, fpsHigh: QUALITY === 'high' ? 70 : 58,
  /** точечных ламп в шейдере сразу (lights.tsx): каждая лишняя считается на каждом пикселе */ lamps: QUALITY === 'high' ? 12 : 8,
  /** постобработка по умолчанию (?fx= и db.fx перекрывают) */ postfx: QUALITY === 'high',
};
