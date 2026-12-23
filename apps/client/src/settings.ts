// Настройки этого ПК: цвет трубки интерфейса (люминофор) и удобство (db.prefs). Громкость, чувствительность и качество — в своих ключах db.*
export type Tube = 'green' | 'amber' | 'white' | 'blue';
export const TUBES: [Tube, string][] = [['green', 'Зелёный'], ['amber', 'Янтарный'], ['white', 'Белый'], ['blue', 'Голубой']];
const HEX: Record<Tube, string> = { green: '#35ff8a', amber: '#ffb52e', white: '#dfeee6', blue: '#58d0ff' };
export const tube = (): Tube => { const t = localStorage.getItem('db.tube') as Tube; return HEX[t] ? t : 'green'; };
/** Цвет люминофора для холста (компас); для CSS — data-tube на <html>, см. style.css */
export const phosphor = () => HEX[tube()];
export function setTube(t: Tube) { localStorage.setItem('db.tube', t); document.documentElement.dataset.tube = t; }
setTube(tube());

/** Удобство на этом ПК: инверсия мыши, угол обзора, присед и прицел «нажал — держит», полосы кинескопа, подсказки */
export interface Prefs { invertY: boolean; fov: number; crouchToggle: boolean; aimToggle: boolean; crt: boolean; /** камера в разговоре */ talkCam: boolean; /** подсказки «впервые» */ hints: boolean; /** размер интерфейса, % */ ui: number }
const PDEF: Prefs = { invertY: false, fov: 70, crouchToggle: false, aimToggle: false, crt: true, talkCam: true, hints: true, ui: 100 };
export const FOV_MIN = 60, FOV_MAX = 95;
function loadPrefs(): Prefs {
  let raw: Partial<Prefs> = {}; try { raw = JSON.parse(localStorage.getItem('db.prefs') || '{}'); } catch { /* испорчено — по умолчанию */ }
  const p = { ...PDEF };
  for (const k of Object.keys(PDEF) as (keyof Prefs)[]) if (typeof raw[k] === typeof PDEF[k]) (p as any)[k] = raw[k];
  p.fov = Math.min(FOV_MAX, Math.max(FOV_MIN, Math.round(p.fov)));
  p.ui = Math.min(130, Math.max(80, Math.round(p.ui)));
  return p;
}
export const prefs: Prefs = loadPrefs();
const applyPrefs = () => { document.documentElement.dataset.crt = prefs.crt ? 'on' : 'off'; };
export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) { prefs[k] = v; localStorage.setItem('db.prefs', JSON.stringify(prefs)); applyPrefs(); applyScale(); }
applyPrefs();
/** Масштаб окон и показателей: 1 при высоте 720, 1,35 при 1080, не больше 2 — и поправка из настроек. Применяет style.css (--uis) */
export const uiScale = () => Math.min(2, Math.max(1, 1 + (innerHeight - 720) / 360 * 0.35)) * prefs.ui / 100;
const applyScale = () => document.documentElement.style.setProperty?.('--uis', uiScale().toFixed(3));
if (typeof window !== 'undefined') { applyScale(); window.addEventListener('resize', applyScale); }
