// Клавиатура и мышь (pointer lock). Раскладка — STATUS.md «Клавиши»; e.code не зависит от русской/английской раскладки.
// Игрок может переназначить клавиши (keymap в @db/shared): физический код переводится в «родной», и остальной код видит KeyE, KeyF… как раньше.
import type { Sample } from './net';
import { cleanBinds, rebind as rebindPure, remapTable, remapCode, keyLabel, defaultBinds, KEY_ACTIONS, type Binds } from '@db/shared';
import { prefs } from './settings';

/** Свои клавиши игрока (db.keys) и таблица перевода */
function loadBinds(): Binds { try { return cleanBinds(JSON.parse(localStorage.getItem('db.keys') || 'null')); } catch { return defaultBinds(); } }
export let binds = loadBinds();
let table = remapTable(binds);
const keyListeners: (() => void)[] = [];
/** Подписаться на смену клавиш (подсказки перерисовываются) */
export const onBinds = (fn: () => void) => { keyListeners.push(fn); return () => { keyListeners.splice(keyListeners.indexOf(fn), 1); }; };
function setBinds(b: Binds) { binds = b; table = remapTable(b); localStorage.setItem('db.keys', JSON.stringify(b)); keys.clear(); keyListeners.forEach(f => f()); }
/** Повесить действие на клавишу; занятая клавиша меняется местами — вернёт, с каким действием */
export function rebindKey(id: string, code: string): string | null { const r = rebindPure(binds, id, code); setBinds(r.binds); return r.swapped; }
export const resetKeys = () => setBinds(defaultBinds());
/** Родной код нажатой клавиши — для окон, которые слушают клавиатуру сами (обыск, браслет, взлом) */
export const nativeCode = (e: KeyboardEvent) => remapCode(table, e.code);
/** Подпись клавиши действия по родному коду (KeyE → то, что игрок назначил на «Действие») */
/** Клавиши, написанные буквой в текстах заданий, вещей и реплик («уберите ствол (X)»): игрок переназначил — показываем его клавишу */
export const keyText = (text: string) => text.replace(/(?<![\p{L}\d-])([A-Z]|Tab)(?![\p{L}\d-])/gu, (m) => { const code = m === 'Tab' ? m : 'Key' + m; return KEY_ACTIONS.some(a => a.code === code && binds[a.id] !== code) ? kb(code) : m; });
export const kb = (nativeCode: string) => { const a = KEY_ACTIONS.find(x => x.code === nativeCode); return keyLabel(a ? binds[a.id] : nativeCode); };

/** Почему мышь отпущена: panel — игра сама открыла окно (вернём захват, когда окно закроется), esc — игрок нажал Esc, away — ушли из окна */
/** modalAt — когда в последний раз было открыто окно: Esc, которым его закрыли, не должен открывать паузу */
export const release = { reason: 'esc' as 'esc' | 'panel' | 'away', modalAt: -1e9 };
/** Esc ещё зажат. Захватить мышь в этот момент нельзя: браузер снимет захват на отпускании той же клавиши, и игра решит, что игрок вызвал паузу */
let escUp: Promise<void> = Promise.resolve(), escFree = () => {}, escHeld = false;
window.addEventListener('keydown', e => { if (e.code === 'Escape' && !escHeld) { escHeld = true; escUp = new Promise(r => { escFree = r; setTimeout(r, 1500); }); } }, true);
window.addEventListener('keyup', e => { if (e.code === 'Escape') { escHeld = false; setTimeout(escFree, 60); } }, true);
window.addEventListener('blur', () => { escHeld = false; escFree(); });
let byGame = false;
const exitLock = document.exitPointerLock?.bind(document);
if (exitLock) document.exitPointerLock = () => { if (document.pointerLockElement) byGame = true; exitLock(); };
/** Окно открыто из меню паузы — после него вернуться в игру, а не в паузу */
export const markPanel = () => { release.reason = 'panel'; };
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement) return;
  mouse.fire = mouse.aim = false;   // иначе «нажал — держит» оставляет прицел включённым после окна
  release.reason = byGame ? 'panel' : document.hasFocus() && document.visibilityState === 'visible' ? performance.now() - release.modalAt < 1200 ? 'panel' : 'esc' : 'away';
  byGame = false;
});
/** Захватить мышь снова. Браузер может отказать (нужен щелчок) — тогда игрок увидит плашку «Щёлкните, чтобы продолжить». */
export async function relock(): Promise<boolean> {
  if (escHeld) await escUp;
  if (document.pointerLockElement) return true;
  const c = canvas ?? document.querySelector('canvas[data-engine]') as HTMLElement | null;
  if (!c?.requestPointerLock) return false;
  try { const r = c.requestPointerLock() as unknown as Promise<void> | undefined; return r && typeof r.then === 'function' ? r.then(() => true, () => false) : true; }
  catch { return false; }
}

const keys = new Set<string>();
let crouchOn = false;
export const look = { yaw: 0, pitch: -0.18, sens: Number(localStorage.getItem('db.sens') || 0.0022) };
export const sample: Sample = { mx: 0, mz: 0, yaw: 0, jump: false, sprint: false, crouch: false };
/** Мышь: ЛКМ — огонь (автомат — удержание, остальное — каждый выстрел новым нажатием, clicks — счётчик нажатий), ПКМ — прицел */
export const mouse = { fire: false, aim: false, clicks: 0 };
export const held = (code: string) => keys.has(code) && (locked() || !!(window as any).__forceInput);
let canvas: HTMLElement | null = null;
const listeners: ((code: string) => void)[] = [];
export const onKey = (fn: (code: string) => void) => { listeners.push(fn); return () => { listeners.splice(listeners.indexOf(fn), 1); }; };

/** Кто забрал мышь себе (колесо эмоций): взгляд стоит */
export const steal: { move: ((dx: number, dy: number) => void) | null } = { move: null };
export const locked = () => !!canvas && document.pointerLockElement === canvas;
export function bindInput(el: HTMLElement) {
  canvas = el;
  const down = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA' || capturing) return;
    const c = remapCode(table, e.code);
    if (['Space', 'Tab', 'F1', 'F3'].includes(e.code) || ['Space', 'Tab'].includes(c) || (e.ctrlKey && locked())) e.preventDefault();
    if (!c) return;   // действие этой клавиши переехало на другую
    if (c === 'Space' && !keys.has('Space')) sample.jump = true;
    if (!e.repeat && (c === 'KeyC' || c === 'ControlLeft') && prefs.crouchToggle && (locked() || (window as any).__forceInput)) crouchOn = !crouchOn;
    keys.add(c); if (!e.repeat) listeners.forEach(f => f(c));   // автоповтор — не новое нажатие
  };
  const up = (e: KeyboardEvent) => keys.delete(remapCode(table, e.code));
  const move = (e: MouseEvent) => {
    if (!locked()) return; if (steal.move) { steal.move(e.movementX, e.movementY); return; }
    look.yaw -= e.movementX * look.sens;
    look.pitch = Math.max(-1.2, Math.min(0.9, look.pitch - e.movementY * look.sens * (prefs.invertY ? -1 : 1)));
  };
  const click = () => { if (!locked()) el.requestPointerLock?.(); };
  const mdown = (e: MouseEvent) => { if (!locked()) return; if (e.button === 0) { mouse.fire = true; mouse.clicks++; } if (e.button === 1) { e.preventDefault(); listeners.forEach(f => f('Mark')); } if (e.button === 2) mouse.aim = prefs.aimToggle ? !mouse.aim : true; };
  const mup = (e: MouseEvent) => { if (e.button === 0) mouse.fire = false; if (e.button === 2 && !prefs.aimToggle) mouse.aim = false; };
  const ctx = (e: Event) => e.preventDefault();
  // колесо — смена ствола: слушатели получают WheelUp / WheelDown
  const wheel = (e: WheelEvent) => { if (!locked() || !e.deltaY) return; listeners.forEach(f => f(e.deltaY > 0 ? 'WheelDown' : 'WheelUp')); };
  window.addEventListener('wheel', wheel);
  window.addEventListener('mousedown', mdown); window.addEventListener('mouseup', mup); el.addEventListener('contextmenu', ctx);
  const blur = () => { keys.clear(); mouse.fire = mouse.aim = false; crouchOn = false; };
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
  sample.crouch = prefs.crouchToggle ? !!on && crouchOn : !!k('ControlLeft') || !!k('KeyC');
  if (prefs.crouchToggle && sample.sprint && sample.mz < 0) crouchOn = false;   // рванул вперёд бегом — встал
  if (!on) sample.jump = false;
  sample.yaw = look.yaw;
  return sample;
}
/** Окно «Управление» ждёт новую клавишу: игра в это время ничего не слышит */
let capturing = false;
export const setCapturing = (on: boolean) => { capturing = on; if (on) keys.clear(); };
/** Для автотестов: нажать/отпустить клавишу без настоящей клавиатуры */
(window as any).__keys = { press: (c: string) => { if (c === 'Space') sample.jump = true; keys.add(c); listeners.forEach(f => f(c)); }, release: (c: string) => keys.delete(c), look, mouse, move: (x: number, y: number) => steal.move?.(x, y) };
