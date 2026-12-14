// Настройки этого ПК: цвет трубки интерфейса (люминофор). Громкость, чувствительность и качество — в тех же ключах db.*
export type Tube = 'green' | 'amber' | 'white' | 'blue';
export const TUBES: [Tube, string][] = [['green', 'Зелёный'], ['amber', 'Янтарный'], ['white', 'Белый'], ['blue', 'Голубой']];
const HEX: Record<Tube, string> = { green: '#35ff8a', amber: '#ffb52e', white: '#dfeee6', blue: '#58d0ff' };
export const tube = (): Tube => { const t = localStorage.getItem('db.tube') as Tube; return HEX[t] ? t : 'green'; };
/** Цвет люминофора для холста (компас); для CSS — data-tube на <html>, см. style.css */
export const phosphor = () => HEX[tube()];
export function setTube(t: Tube) { localStorage.setItem('db.tube', t); document.documentElement.dataset.tube = t; }
setTube(tube());
