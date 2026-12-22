// Пресет качества графики — одно место для всего, что меняет цену кадра: тени, плотность пикселей, лампы, постобработка.
// Выбирается в настройках (db.quality) или адресом ?q=low|mid|high, применяется после обновления страницы.
//   low  — слабые ПК и автотесты без видеокарты: без теней и постобработки, плотность 0.75;
//   mid  — по умолчанию (Мак M2 владельца): тень солнца 2048, плотность сама подстраивается под ~50 кадров и не выше 1.5;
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
  /** тень рисуется каждый N-й кадр. Только 1: через кадр тень героя отстаёт от тела на шаг, и на бегу он то в своей тени, то нет */ shadowEvery: 1,
  /** плотность пикселей: старт, потолок, пол и сколько кадров держать (AutoRes) */
  dprStart: QUALITY === 'low' ? 0.75 : Math.min(dev, QUALITY === 'high' ? 2 : 1.5), dprMax: QUALITY === 'low' ? 0.75 : Math.min(dev, QUALITY === 'high' ? 2 : 1.5),
  dprMin: 1,   // ниже 1 браузер растягивает кадр на дробное число пикселей: мыло и рябь на мелком узоре
  fpsLow: QUALITY === 'high' ? 48 : 38, fpsHigh: 55,   // ниже частоты обычного экрана (60): с порогом 68 плотность падала и уже никогда не возвращалась — картинка оставалась мыльной
  /** точечных ламп в шейдере сразу (lights.tsx): каждая лишняя считается на каждом пикселе */ lamps: QUALITY === 'high' ? 16 : 8,
  /** постобработка по умолчанию (?fx= и db.fx перекрывают) */ postfx: QUALITY === 'high',
};
