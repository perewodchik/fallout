// Заглушки браузера для разбора сцены в Node: окно, документ, холст, звук, картинки, загрузчики. Рисовать нечего —
// нам нужен только граф сцены (меши, их место и размер), поэтому всё «рисующее» превращается в пустышки.
const noop = () => {};
/** Универсальная пустышка: любое свойство и вызов возвращают её же */
export const stub = (name = 'stub') => {
  const f = function () {}; f.toString = () => `[${name}]`;
  return new Proxy(f, {
    get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : k === 'length' ? 0 : k in t ? t[k] : (t[k] = stub(`${name}.${String(k)}`)),
    set: (t, k, v) => { t[k] = v; return true; }, apply: () => stub(`${name}()`), construct: () => stub(`new ${name}`),
  });
};
const ctx2d = () => new Proxy({ canvas: null, measureText: () => ({ width: 10, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
  createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), createLinearGradient: () => ({ addColorStop: noop }), createRadialGradient: () => ({ addColorStop: noop }), createPattern: () => ({}) },
  { get: (t, k) => k in t ? t[k] : noop, set: (t, k, v) => { t[k] = v; return true; } });
class Canvas { constructor() { this.width = 300; this.height = 150; this.style = {}; } getContext() { const c = ctx2d(); c.canvas = this; return c; } addEventListener() {} removeEventListener() {} toDataURL() { return 'data:,'; } getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; } }
class El { constructor(tag) { this.tagName = String(tag).toUpperCase(); this.style = {}; this.children = []; this.dataset = {}; this.classList = { add: noop, remove: noop, toggle: noop, contains: () => false }; }
  appendChild(c) { this.children.push(c); return c; } removeChild() {} remove() {} setAttribute() {} getAttribute() { return null; } addEventListener() {} removeEventListener() {} querySelector() { return null; } querySelectorAll() { return []; } getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; } focus() {} blur() {} }
const doc = { createElement: t => String(t).toLowerCase() === 'canvas' ? new Canvas() : new El(t), createElementNS: (_, t) => String(t).toLowerCase() === 'canvas' ? new Canvas() : new El(t),
  body: new El('body'), head: new El('head'), documentElement: new El('html'), addEventListener: noop, removeEventListener: noop, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, fonts: { load: async () => [], ready: Promise.resolve() }, hidden: false, visibilityState: 'visible', pointerLockElement: null, exitPointerLock: noop };
const store = new Map();
const win = globalThis;
Object.assign(win, {
  window: win, self: win, document: doc, HTMLCanvasElement: Canvas, HTMLElement: El, Element: El, OffscreenCanvas: Canvas,
  localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), clear: () => store.clear() },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  location: { href: 'http://localhost:7777/', search: '', hash: '', host: 'localhost:7777', hostname: 'localhost', protocol: 'http:', origin: 'http://localhost:7777', pathname: '/', reload: noop },
  addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }), getComputedStyle: () => ({ getPropertyValue: () => '' }),
  AudioContext: function () { return stub('audio'); }, webkitAudioContext: function () { return stub('audio'); }, Audio: function () { return stub('audioEl'); },
  Image: class { constructor() { this.width = 1; this.height = 1; } addEventListener() {} removeEventListener() {} set src(v) { this._src = v; } get src() { return this._src; } },
  speechSynthesis: stub('speech'), SpeechSynthesisUtterance: function () { return stub('utter'); },
  ResizeObserver: class { observe() {} unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
  WebSocket: class { constructor() {} send() {} close() {} addEventListener() {} },
  fetch: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0), blob: async () => ({}) }),
  createImageBitmap: async () => ({ width: 1, height: 1, close: noop }),
});
try { Object.defineProperty(win, 'navigator', { value: { userAgent: 'node', language: 'ru', languages: ['ru'], getGamepads: () => [], mediaDevices: stub('media'), clipboard: stub('clip'), hardwareConcurrency: 4, platform: 'Linux' }, configurable: true }); } catch {}

// three FileLoader делает new Request('/assets/...') — в Node относительный адрес недопустим.
const NativeRequest = globalThis.Request;
globalThis.Request = class extends NativeRequest {
  constructor(input, init) { super(typeof input === 'string' && input.startsWith('/') ? 'http://localhost' + input : input, init); }
};
// Загрузка моделей в проверке не нужна: тихо глотаем отказы.
process.on('unhandledRejection', () => {});
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
