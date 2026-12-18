// Испытательный стенд (?debug=1&stand=1): страница сама проходит сценарии из stand/scenarios.json,
// снимает кадры, FPS, ошибки и состояние и отдаёт их серверу стенда (POST /stand/report). Сервер пишет отчёты в папку,
// а скрипт tools/stand.mjs отправляет её в ветку playtest-reports. Так разработчик в облаке «видит» игру глазами видеокарты хоста.
// Шаги сценария (один ключ на шаг):
//   { "do": "tp hills" }                — команда отладочного пульта (debug.ts)
//   { "wait": 3000 }                     — пауза, мс
//   { "settle": 8000 }                   — ждать, пока FPS не перестанет прыгать (место догрузилось), не дольше мс
//   { "shot": "имя", "w": 960 }          — кадр + состояние + FPS + новые ошибки
//   { "orbit": "имя", "r": 30, "h": 16, "n": 4 } — n кадров свободной камерой вокруг игрока (вид на место сверху-сбоку)
//   { "walk": [x, z], "ms": 30000 }      — дойти ногами (застревания попадут в отчёт)
//   { "hold": "KeyW", "ms": 1500 }       — держать клавишу
//   { "probe": [x, z, tx, tz], "name": "…" } — идти напролом к (tx, tz): прошёл ли сквозь первую нарисованную стенку
//   { "person": "id жителя", "d": 2, "h": 1.3 } — крупно житель: спереди, сзади и сбоку свободной камерой на высоте груди
//                                              (лицо — по yaw из NPCS: смотрит в (sin yaw, cos yaw)); игрок отходит в сторону
import { NPCS } from '@db/shared';
import { exec, state, fps, errors, errorsSince, walk, probe } from './debug';

const w = window as any;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let errSeen = 0;   // отметка: какие ошибки уже ушли в отчёт

async function post(body: unknown) {
  try { await fetch('/stand/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { /* сервер перезапускается */ }
}
function blit(src: HTMLCanvasElement, width: number): HTMLCanvasElement {
  const h = Math.round(width * src.height / src.width), c = document.createElement('canvas'); c.width = width; c.height = h;
  c.getContext('2d')!.drawImage(src, 0, 0, width, h);
  return c;
}
// интерфейс (HTML поверх холста) в кадр не попадает — его состояние идёт текстом в state
const copy = (src: HTMLCanvasElement, width: number) => blit(src, width).toDataURL('image/jpeg', 0.72);
/** Снимок — тот самый кадр, что нарисовала игра (с её отсечением, лимитом ламп и тенями): ловим рендер игры в экран
 *  и копируем буфер сразу после него. Без постобработки это gl.render основной камеры (__cam) в экран.
 *  С постобработкой (игра ставит window.__postfx = true, пока композер включён) основная камера рисует в буфер,
 *  а в экран — последний проход своей камерой: тогда берём ЛЮБОЙ рендер в экран, копию — после каждого,
 *  а отдаём последнюю за кадр (setTimeout 0 срабатывает после всех rAF этого кадра).
 *  Вкладка не рисует (свёрнута) — запасной путь через свой render, кадр помечается via: 'own' (без постобработки). */
function grab(width = 960): Promise<{ img: string | null; via: 'game' | 'own' }> {
  const gl = w.__gl, sc = w.__scene, cam = w.__cam; if (!gl || !sc || !cam) return Promise.resolve({ img: null, via: 'own' });
  return new Promise(done => {
    const orig = gl.render; let over = false, last: HTMLCanvasElement | null = null, tick: any = null;
    const restore = () => { over = true; gl.render = orig; clearTimeout(t); clearTimeout(tick); };
    const t = setTimeout(() => { restore(); try { orig.call(gl, sc, cam); done({ img: copy(gl.domElement, width), via: 'own' }); } catch { done({ img: null, via: 'own' }); } }, 1500);
    gl.render = function (scene: unknown, camera: unknown) {
      orig.call(gl, scene, camera);
      if (over || gl.getRenderTarget() !== null) return;
      if (w.__postfx) {
        try { last = blit(gl.domElement, width); } catch { /* кадр без копии */ }
        if (!tick) tick = setTimeout(() => { restore(); try { done({ img: last ? last.toDataURL('image/jpeg', 0.72) : null, via: 'game' }); } catch { done({ img: null, via: 'game' }); } }, 0);
      } else if (camera === w.__cam) { restore(); try { done({ img: copy(gl.domElement, width), via: 'game' }); } catch { done({ img: null, via: 'game' }); } }
    };
  });
}
/** Счётчики кадра целиком. gl.info.autoReset (по умолчанию) обнуляет счётчик на каждый gl.render, и с композером
 *  после кадра в gl.info остаётся только последний проход. Поэтому стенд оборачивает gl.render и складывает за кадр:
 *  scene — проход основной камеры по сцене (__scene + __cam; сравним с кадрами без постобработки),
 *  frame — все gl.render за кадр (зеркала, карта, проходы постобработки). Работает и при autoReset = false. */
function countFrames() {
  const gl = w.__gl; if (!gl || gl.__standCount) return; gl.__standCount = true;
  const base = gl.render, acc = { calls: 0, tris: 0, sCalls: 0, sTris: 0, passes: 0 };
  gl.render = function (scene: unknown, camera: unknown) {
    const r = gl.info.render, manual = gl.info.autoReset === false, c0 = manual ? r.calls : 0, t0 = manual ? r.triangles : 0;
    base.call(gl, scene, camera);
    const dc = r.calls - c0, dt = r.triangles - t0;
    acc.calls += dc; acc.tris += dt; acc.passes++;
    if (scene === w.__scene && camera === w.__cam) { acc.sCalls += dc; acc.sTris += dt; }
  };
  const loop = () => { if (acc.passes) w.__frameInfo = { ...acc, postfx: !!w.__postfx }; acc.calls = acc.tris = acc.sCalls = acc.sTris = acc.passes = 0; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
async function settle(max: number) {
  const t0 = Date.now(); let prev = -1, calm = 0;
  while (Date.now() - t0 < max) { await sleep(500); const f = fps().now; calm = Math.abs(f - prev) <= 3 ? calm + 1 : 0; prev = f; if (calm >= 4) break; }
}
async function shot(run: string, scen: string, name: string, width?: number) {
  const [fresh, seq] = errorsSince(errSeen); errSeen = seq;
  const g = await grab(width);   // кадр игры; счётчики — из __frameInfo (countFrames)
  await post({ run, scen, name, frame: g.img, via: g.via, state: state(), fps: fps(), errors: fresh, ui: uiText() });
}
/** Текст интерфейса поверх холста: цели, подсказки, тосты — чтобы видеть, что показывает игра */
function uiText() { const root = document.getElementById('root'); return (root?.innerText ?? '').replace(/\n{2,}/g, '\n').slice(0, 1500); }

async function runSteps(run: string, scen: string, steps: any[]) {
  for (const s of steps) {
    try {
      if (s.do) await post({ run, scen, log: `> ${s.do}\n${exec(s.do)}` });
      else if (s.wait) await sleep(s.wait);
      else if (s.settle) await settle(s.settle);
      else if (s.shot) await shot(run, scen, s.shot, s.w);
      else if (s.orbit) {
        const m = w.__net.me, r = s.r ?? 30, h = s.h ?? 16, n = s.n ?? 4;
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + 0.6; exec(`cam ${m.x + Math.sin(a) * r} ${m.y + h} ${m.z + Math.cos(a) * r} ${m.x} ${m.y + 1} ${m.z}`); await sleep(1200); await shot(run, scen, `${s.orbit}-${i + 1}`, s.w); }
        exec('cam off');
      } else if (s.walk) {
        const t0 = Date.now(), [x, z] = s.walk; walk(x, z, s.ms ?? 30000); const m = () => w.__net.me;
        while (Date.now() - t0 < (s.ms ?? 30000) + 500 && Math.hypot(m().x - x, m().z - z) > 0.7) await sleep(250);
        await post({ run, scen, log: `walk → ${x}, ${z}: ${Math.hypot(m().x - x, m().z - z) < 0.8 ? 'дошёл' : `застрял в ${m().x.toFixed(1)}, ${m().z.toFixed(1)}`} за ${Math.round((Date.now() - t0) / 1000)} с` });
        exec('stop');
      } else if (s.probe) {   // { "probe": [x, z, tx, tz], "name": "…" } — проверка столкновений
        const [x, z, tx, tz] = s.probe, r = await probe(x, z, tx, tz);
        await post({ run, scen, log: `сквозь ${s.name ?? ''} (${x}, ${z}) → (${tx}, ${tz}): ${r}` });
        await shot(run, scen, s.name ?? `стенка-${x}-${z}`, s.w);
      } else if (s.person) {
        const n = NPCS.find(q => q.id === s.person);
        if (!n) { await post({ run, scen, log: `житель ${s.person} не найден в NPCS` }); continue; }
        const d = s.d ?? 2, h = s.h ?? 1.3, fx = Math.sin(n.yaw), fz = Math.cos(n.yaw);
        exec(`tp ${n.x - fz * 6} ${n.z + fx * 6}`);   // в шести метрах сбоку — не в кадре
        await sleep(1500); await settle(6000);
        const y = w.__net.me?.y ?? 0, at = `${n.x} ${y + h - 0.05} ${n.z}`;
        await post({ run, scen, log: `житель ${n.id} «${n.name}» в ${n.x}, ${n.z}, yaw ${n.yaw.toFixed(2)}${n.sit ? `, сидит ${n.sit} м` : ''}` });
        for (const [k, a, b] of [['спереди', fx, fz], ['сзади', -fx, -fz], ['сбоку', fx * 0.6 - fz * 0.8, fz * 0.6 + fx * 0.8]] as const) {
          exec(`cam ${n.x + a * d} ${y + h} ${n.z + b * d} ${at}`); await sleep(1200); await shot(run, scen, `${s.name ?? n.id}-${k}`, s.w);
        }
        exec('cam off');
      } else if (s.hold) { w.__keys.press(s.hold); await sleep(s.ms ?? 1000); w.__keys.release(s.hold); }
    } catch (e: any) { await post({ run, scen, log: `шаг ${JSON.stringify(s)} упал: ${e?.message ?? e}` }); }
  }
}

export async function startStand() {
  // окно стенда должно быть одно: два окна идут разом, мешают друг другу и делят видеокарту. Лишнее (новое) уходит на пустую страницу
  if (await anotherStand()) { location.replace('about:blank'); return; }
  // ждём вход в игру и конец экрана загрузки
  const t0 = Date.now();
  while (!(w.__net?.room && w.__ready)) { if (Date.now() - t0 > 240000) { await post({ run: 'boot', log: 'не вошёл в игру за 4 минуты', errors: errors(30) }); break; } await sleep(500); }
  const info = await fetch('/stand/info').then(r => r.json()).catch(() => ({}));
  // второй проход того же коммита без постобработки (?fx=off) — для честного сравнения «с / без» на одной сборке
  const fxOff = FX_OFF.test(location.search);
  const run = (info.run ?? `run-${Date.now()}`) + (fxOff ? '-fxoff' : '');
  countFrames();
  await post({ run, start: true, ua: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], gpu: fps().gpu, commit: info.commit });
  // новая версия: сервер стенда перезапустился — перезагрузить страницу и пройти сценарии заново (и посреди прогона тоже)
  const started = info.started;
  setInterval(async () => { const i = await fetch('/stand/info').then(r => r.json()).catch(() => null); if (i && i.started !== started) location.replace(withFx(true)); }, 10000);
  const list: { name: string; steps: any[] }[] = await fetch('/stand/scenarios').then(r => r.json()).catch(() => []);
  for (const sc of list) {
    // сценарии про саму постобработку (постобработка-цена включает её командой fx) во втором проходе без неё пропускаем: иначе он уже не «без»
    if (fxOff && sc.name.startsWith('постобработка')) { await post({ run, scen: sc.name, log: `— сценарий ${sc.name} пропущен: проход без постобработки` }); continue; }
    await post({ run, scen: sc.name, log: `— сценарий ${sc.name}` }); await runSteps(run, sc.name, sc.steps);
  }
  await post({ run, done: true, fps: fps(), errors: errors(60), postfx: !!w.__postfx });
  // проход с постобработкой закончен — тот же коммит ещё раз без неё (отключить: &fxpair=0 в адресе)
  if (!fxOff && w.__postfx && !/[?&]fxpair=0\b/.test(location.search)) location.replace(withFx(false));
}
const FX_OFF = /[?&]fx=off\b/;
// есть ли уже живое окно стенда в этом Chrome (BroadcastChannel видит все окна одного профиля и адреса)
async function anotherStand() {
  if (typeof BroadcastChannel === 'undefined') return false;
  const bc = new BroadcastChannel('dust-buddies-stand'); let other = false, alive = false;
  bc.onmessage = (e) => { if (e.data === 'who' && alive) bc.postMessage('me'); else if (e.data === 'me') other = true; };
  bc.postMessage('who'); await sleep(1500);
  if (other) { bc.close(); return true; }
  alive = true; return false;   // канал остаётся открытым: отвечаем следующим окнам
}
// адрес страницы с постобработкой (on) или без неё; новая версия сервера всегда начинает с прохода «с постобработкой»
function withFx(on: boolean) {
  const q = new URLSearchParams(location.search); q.delete('fx'); if (!on) q.set('fx', 'off');
  return `${location.pathname}?${q}${location.hash}`;
}
