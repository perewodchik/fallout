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
function copy(src: HTMLCanvasElement, width: number): string {
  const h = Math.round(width * src.height / src.width), c = document.createElement('canvas'); c.width = width; c.height = h;
  c.getContext('2d')!.drawImage(src, 0, 0, width, h);
  // интерфейс (HTML поверх холста) в кадр не попадает — его состояние идёт текстом в state
  return c.toDataURL('image/jpeg', 0.72);
}
/** Снимок — тот самый кадр, что нарисовала игра (с её отсечением, лимитом ламп и тенями): ловим следующий gl.render
 *  основной камеры в экран и копируем буфер сразу после него. Свой render не делаем — иначе и картинка, и gl.info
 *  (calls/tris) считали бы весь мир без отсечения. Вкладка не рисует (свёрнута) — запасной путь через свой render. */
function grab(width = 960): Promise<string | null> {
  const gl = w.__gl, sc = w.__scene, cam = w.__cam; if (!gl || !sc || !cam) return Promise.resolve(null);
  return new Promise(done => {
    const orig = gl.render; let over = false;
    const finish = (v: string | null) => { if (over) return; over = true; gl.render = orig; clearTimeout(t); done(v); };
    const t = setTimeout(() => { gl.render = orig; over = true; try { orig.call(gl, sc, cam); done(copy(gl.domElement, width)); } catch { done(null); } }, 1500);
    gl.render = function (scene: unknown, camera: unknown) {
      orig.call(gl, scene, camera);
      if (!over && camera === w.__cam && gl.getRenderTarget() === null) { try { finish(copy(gl.domElement, width)); } catch { finish(null); } }
    };
  });
}
async function settle(max: number) {
  const t0 = Date.now(); let prev = -1, calm = 0;
  while (Date.now() - t0 < max) { await sleep(500); const f = fps().now; calm = Math.abs(f - prev) <= 3 ? calm + 1 : 0; prev = f; if (calm >= 4) break; }
}
async function shot(run: string, scen: string, name: string, width?: number) {
  const [fresh, seq] = errorsSince(errSeen); errSeen = seq;
  const frame = await grab(width);   // после игрового кадра gl.info — его счётчики, а не всего мира
  await post({ run, scen, name, frame, state: state(), fps: fps(), errors: fresh, ui: uiText() });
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
