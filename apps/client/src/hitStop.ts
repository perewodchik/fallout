// Короткая остановка на убийстве (STYLE.md, раздел 9): у того, кто убил, тело цели замирает на 80 мс, потом падает.
// Только картинка: время мира, сеть и остальные тела идут как шли.
const stop = { id: -1, until: 0 };
export const freeze = (id: number, ms = 80) => { stop.id = id; stop.until = performance.now() + ms; };
/** Шаг времени для тела врага: ноль, пока держится остановка */
export const bodyDt = (id: number, dt: number) => id === stop.id && performance.now() < stop.until ? 0 : dt;
