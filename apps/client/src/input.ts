// Клавиатура и мышь (pointer lock). Раскладка — STATUS.md «Клавиши»; e.code не зависит от русской/английской раскладки.
import type { Sample } from './net';

const keys = new Set<string>();
export const look = { yaw: 0, pitch: -0.18, sens: Number(localStorage.getItem('db.sens') || 0.0022) };
export const sample: Sample = { mx: 0, mz: 0, yaw: 0, jump: false, sprint: false, crouch: false };
/** Мышь: ЛКМ — огонь (автомат — удержание, остальное — каждый выстрел новым нажатием, clicks — счётчик нажатий), ПКМ — прицел */
export const mouse = { fire: false, aim: false, clicks: 0 };
export const held = (code: string) => keys.has(code) && (locked() || !!(window as any).__forceInput);
let canvas: HTMLElement | null = null;
const listeners: ((code: string) => void)[] = [];
export const onKey = (fn: (code: string) => void) => { listeners.push(fn); return () => { listeners.splice(listeners.indexOf(fn), 1); }; };

export const locked = () => !!canvas && document.pointerLockElement === canvas;
export function bindInput(el: HTMLElement) {
  canvas = el;
  const down = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
    if (e.code === 'Space' && !keys.has('Space')) sample.jump = true;
    if (['Space', 'Tab', 'F3'].includes(e.code) || (e.ctrlKey && locked())) e.preventDefault();
    keys.add(e.code); if (!e.repeat) listeners.forEach(f => f(e.code));   // автоповтор — не новое нажатие
  };
  const up = (e: KeyboardEvent) => keys.delete(e.code);
  const move = (e: MouseEvent) => {
    if (!locked()) return;
    look.yaw -= e.movementX * look.sens;
    look.pitch = Math.max(-1.2, Math.min(0.9, look.pitch - e.movementY * look.sens));
  };
  const click = () => { if (!locked()) el.requestPointerLock?.(); };
  const mdown = (e: MouseEvent) => { if (!locked()) return; if (e.button === 0) { mouse.fire = true; mouse.clicks++; } if (e.button === 2) mouse.aim = true; };
  const mup = (e: MouseEvent) => { if (e.button === 0) mouse.fire = false; if (e.button === 2) mouse.aim = false; };
  const ctx = (e: Event) => e.preventDefault();
  // колесо — смена ствола: слушатели получают WheelUp / WheelDown
  const wheel = (e: WheelEvent) => { if (!locked() || !e.deltaY) return; listeners.forEach(f => f(e.deltaY > 0 ? 'WheelDown' : 'WheelUp')); };
  window.addEventListener('wheel', wheel);
  window.addEventListener('mousedown', mdown); window.addEventListener('mouseup', mup); el.addEventListener('contextmenu', ctx);
  const blur = () => { keys.clear(); mouse.fire = mouse.aim = false; };
  window.addEventListener('keydown', down); window.addEventListener('keyup', up);
  window.addEventListener('mousemove', move); window.addEventListener('blur', blur); el.addEventListener('click', click);
  return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
    window.removeEventListener('mousemove', move); window.removeEventListener('blur', blur); el.removeEventListener('click', click);
    window.removeEventListener('mousedown', mdown); window.removeEventListener('mouseup', mup); el.removeEventListener('contextmenu', ctx); window.removeEventListener('wheel', wheel); canvas = null; };
}

/** Снять оси движения с клавиш. Без захвата мыши персонаж стоит (иначе ввод «утекает» в чат и меню). */
export function readSample(): Sample {
  const on = locked() || (window as any).__forceInput;
  const k = (c: string) => (on && keys.has(c) ? 1 : 0);
  sample.mx = k('KeyD') - k('KeyA');
  sample.mz = k('KeyS') - k('KeyW');
  sample.sprint = !!k('ShiftLeft') || !!k('ShiftRight');
  sample.crouch = !!k('ControlLeft') || !!k('KeyC');
  if (!on) sample.jump = false;
  sample.yaw = look.yaw;
  return sample;
}
/** Для автотестов: нажать/отпустить клавишу без настоящей клавиатуры */
(window as any).__keys = { press: (c: string) => { if (c === 'Space') sample.jump = true; keys.add(c); listeners.forEach(f => f(c)); }, release: (c: string) => keys.delete(c), look, mouse };
