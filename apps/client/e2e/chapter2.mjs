// E2E главы 2: пещера → дом №17 → засада рейдеров → шоссе → ворота → три услуги хаба (течь, Валет, гули) → ответ о Вере → торговля, верстак, доска.
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=light npm run start.  node apps/client/e2e/chapter2.mjs [--shots dir]
import { player, VASYA, MASHA, walk, until, shot, stage, tap, hold, fight, say, finish, errors, pages } from './bots.mjs';
const t0 = Date.now(), sec = () => `${Math.round((Date.now() - t0) / 1000)} с`;
const flag = (p, f) => p.evaluate(f => !!window.__net.quest.flags[f], f);
const waitFlag = (p, f, ms = 15000) => until(p, f => !!window.__net.quest.flags[f], ms, f);
try {
  const a = await player(VASYA), b = await player(MASHA);
  await until(a, () => window.__net.roster.size === 2);
  if (await stage(a) !== 8) throw new Error(`сервер должен стартовать с «Первого света» (START_STAGE=light), а стадия ${await stage(a)}`);
  await a.waitForTimeout(800); await shot(a, 'c2-light');
  // 1. дом №17: тайник (удерживать E)
  await Promise.all([walk(a, [[500, 146], [498, 126], [498, 102], [490, 102.5], [490, 107], [491.6, 107.6]]), walk(b, [[502, 146], [500, 126], [499, 101], [492, 102]])]);
  await shot(a, 'c2-house'); await hold(a, 'KeyE'); await waitFlag(a, 'tape2'); await hold(a, 'KeyE', false);
  console.log(sec(), 'тайник найден, засада'); await until(a, () => window.__net.quest.stage === 9, 10000);
  // 2. засада: оба стреляют
  await a.waitForTimeout(500);
  const won = () => window.__net.quest.stage > 9; const shots2 = setTimeout(() => void shot(b, 'c2-ambush'), 4000);
  const r = await Promise.all([fight(a, won, 120000), fight(b, won, 120000)]); clearTimeout(shots2);
  console.log(sec(), `засада отбита за ${r[0]} с`);
  // 3. шоссе на север — к воротам
  await Promise.all([walk(a, [[490, 102], [503, 98], [510, 60], [505, 0], [501, -40], [500, -57.4]]), walk(b, [[492, 101], [504, 97], [511, 60], [506, 0], [502.5, -40], [502, -54]])]);
  await until(a, () => window.__net.quest.stage === 11, 10000); await tap(a, 'KeyE'); await say(a, 'Вер');
  await waitFlag(a, 'gate'); console.log(sec(), 'ворота открыты'); await until(a, () => window.__net.quest.stage === 12, 10000); await shot(a, 'c2-gate');
  // 4. мэр и течь в барже: один держит заплату, второй варит
  await Promise.all([walk(a, [[500, -66], [501, -100], [501, -112], [513.4, -112], [514, -106.4]]), walk(b, [[501.5, -66], [502, -100], [502, -112], [513.5, -112.5], [515, -120.6]])]);
  await tap(a, 'KeyE'); await say(a, 'Заварим'); await waitFlag(a, 'mayorJob'); await walk(a, [[516, -113], [521, -120.6]]);
  await Promise.all([hold(a, 'KeyE'), hold(b, 'KeyE')]); await waitFlag(a, 'mayorDone', 20000); await shot(a, 'c2-leak');
  await Promise.all([hold(a, 'KeyE', false), hold(b, 'KeyE', false)]); console.log(sec(), 'течь заварена');
  // 5. салун: Валет шулерит
  await walk(a, [[516, -113], [501, -112], [500, -128], [500, -134.5], [500, -141.2]]); await tap(a, 'KeyE'); await say(a, 'Валет'); await waitFlag(a, 'barJob'); await shot(a, 'c2-saloon');
  await Promise.all([walk(a, [[498.4, -133.4], [497.4, -132.8]]), walk(b, [[516, -113], [501, -112], [500, -128], [498, -134.2], [496.8, -134]])]);
  await tap(b, 'KeyE'); await say(b, 'Следить за руками'); await waitFlag(b, 'valetDone'); console.log(sec(), 'Валет пойман за руку');   // проверка — по лучшему из тех, кто рядом (у Маши ВОС 6)
  // 6. шериф и гули под опорой
  await Promise.all([walk(b, [[500, -134], [500, -128], [500, -110], [487, -110], [487, -108.4]]), walk(a, [[500, -134], [500, -128], [501, -100], [500, -58]])]);
  await tap(b, 'KeyE'); await say(b, 'Берёмся'); await waitFlag(b, 'sheriffJob');
  await walk(b, [[487.4, -110], [500, -110], [500, -57]]); await Promise.all([walk(a, [[488, -48]]), walk(b, [[490, -46]])]);
  const den = () => !!window.__net.quest.flags.sheriffDone; await shot(a, 'c2-den');
  await Promise.all([fight(a, den, 90000), fight(b, den, 90000)]); console.log(sec(), 'гули под опорой зачищены');
  // 7. ответ о Вере — у шерифа
  await walk(b, [[490, -50], [500, -55], [500, -100], [500, -110], [487.4, -110], [487, -108.4]]); await tap(b, 'KeyE'); await until(b, () => window.__net.quest.stage === 13, 10000);
  console.log(sec(), 'Вера: ответ получен, хаб открыт');
  // 8. хаб: купить патроны, открыть верстак и доску
  const open = async (kind, pts, name) => { await walk(b, pts); await tap(b, 'KeyE'); await until(b, () => !!window.__net.panel, 5000); await b.waitForTimeout(500); await shot(b, name); await b.keyboard.press('Escape'); await b.waitForTimeout(300); if (await b.evaluate(() => !!window.__net.panel)) errors.push(`${kind}: окно не закрылось по Escape`); };
  await open('верстак', [[487.4, -110], [501, -110], [504.4, -104]], 'c2-bench'); await open('торговец', [[501, -90], [496.4, -76]], 'c2-shop'); await open('доска', [[501, -72], [504.4, -69]], 'c2-board');
  const stuck = await Promise.all([a, b].map(p => p.evaluate(() => window.__stuck ?? []))); console.log('упирались в', JSON.stringify(stuck.flat()));
  console.log(`Глава 2 пройдена за ${sec()}`);
} catch (e) { for (const p of pages) console.log('состояние', JSON.stringify(await p.evaluate(() => { const n = window.__net; return { x: +n.me.x.toFixed(1), z: +n.me.z.toFixed(1), стадия: n.quest.stage, флаги: Object.keys(n.quest.flags).join(' '), узел: n.dlg.node, подсказки: [...document.querySelectorAll('.prompt, .use, .objective')].map(x => x.textContent) }; }).catch(() => null)));
  errors.push(String(e?.stack || e).split('\n').slice(0, 3).join(' ')); }
await finish('Глава 2');
