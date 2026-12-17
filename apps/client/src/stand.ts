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
import { exec, state, fps, errors, errorsSince, walk } from './debug';

const w = window as any;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let errSeen = 0;   // отметка: какие ошибки уже ушли в отчёт

async function post(body: unknown) {
  try { await fetch('/stand/report', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { /* сервер перезапускается */ }
}
function grab(width = 960): string | null {
  const gl = w.__gl, sc = w.__scene, cam = w.__cam; if (!gl || !sc || !cam) return null;
  gl.render(sc, cam); const src = gl.domElement as HTMLCanvasElement;   // сразу после render буфер ещё цел — preserveDrawingBuffer не нужен
  const h = Math.round(width * src.height / src.width), c = document.createElement('canvas'); c.width = width; c.height = h;
  c.getContext('2d')!.drawImage(src, 0, 0, width, h);
  // интерфейс (HTML поверх холста) в кадр не попадает — его состояние идёт текстом в state
  return c.toDataURL('image/jpeg', 0.72);
}
async function settle(max: number) {
  const t0 = Date.now(); let prev = -1, calm = 0;
  while (Date.now() - t0 < max) { await sleep(500); const f = fps().now; calm = Math.abs(f - prev) <= 3 ? calm + 1 : 0; prev = f; if (calm >= 4) break; }
}
async function shot(run: string, scen: string, name: string, width?: number) {
  const [fresh, seq] = errorsSince(errSeen); errSeen = seq;
  await post({ run, scen, name, frame: grab(width), state: state(), fps: fps(), errors: fresh, ui: uiText() });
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
      } else if (s.hold) { w.__keys.press(s.hold); await sleep(s.ms ?? 1000); w.__keys.release(s.hold); }
    } catch (e: any) { await post({ run, scen, log: `шаг ${JSON.stringify(s)} упал: ${e?.message ?? e}` }); }
  }
}

export async function startStand() {
  // ждём вход в игру и конец экрана загрузки
  const t0 = Date.now();
  while (!(w.__net?.room && w.__ready)) { if (Date.now() - t0 > 240000) { await post({ run: 'boot', log: 'не вошёл в игру за 4 минуты', errors: errors(30) }); break; } await sleep(500); }
  const info = await fetch('/stand/info').then(r => r.json()).catch(() => ({}));
  const run = info.run ?? `run-${Date.now()}`;
  await post({ run, start: true, ua: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], gpu: fps().gpu, commit: info.commit });
  // новая версия: сервер стенда перезапустился — перезагрузить страницу и пройти сценарии заново (и посреди прогона тоже)
  const started = info.started;
  setInterval(async () => { const i = await fetch('/stand/info').then(r => r.json()).catch(() => null); if (i && i.started !== started) location.reload(); }, 10000);
  const list: { name: string; steps: any[] }[] = await fetch('/stand/scenarios').then(r => r.json()).catch(() => []);
  for (const sc of list) { await post({ run, scen: sc.name, log: `— сценарий ${sc.name}` }); await runSteps(run, sc.name, sc.steps); }
  await post({ run, done: true, fps: fps(), errors: errors(60) });
}
