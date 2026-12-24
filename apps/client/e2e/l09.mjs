// L09 «Чужое лицо» вдвоём: вещи Сыча, один под маской внутри «Колеса», второй на холме с биноклем; пленные, Жгут, топливо, уход.
// Запуск: OUT=папка bash tools/e2e.sh l09 7822 START_STAGE=hub
import { duo, go, use, talk, until, shot, wait, dbg, paid, errors, log, run } from './storylib.mjs';

const l09 = p => p.evaluate(() => window.__net.mednogorsk?.l09);
const press = async (p, t) => { await until(p, t => [...document.querySelectorAll('button')].some(b => !b.disabled && b.textContent.trim() === t), 6000, t).catch(() => { throw new Error(`нет кнопки «${t}»`); }); await p.evaluate(t => [...document.querySelectorAll('button')].find(b => !b.disabled && b.textContent.trim() === t).click(), t); await wait(400); };
const row = (p, name) => p.evaluate(name => { const r = [...document.querySelectorAll('.plainrow, .legrow')].find(r => r.textContent.includes(name)); const b = r?.querySelector('button'); b?.click(); return !!b; }, name).then(async ok => { if (!ok) throw new Error(`нет строки «${name}»`); await wait(500); });
const esc = async p => { await p.keyboard.press('Escape'); await wait(500); };

await run('L09 «Чужое лицо» вдвоём', async () => {
  const [a, b] = await duo({ time: 12 * 60 });
  await use(a, 'l09_sych'); await until(b, () => window.__net.mednogorsk?.l09?.hasDisguise, 8000); await shot(a, 'l09-1-sych'); await esc(a); await esc(b);
  const [ha, hb] = [(await l09(a)).diaryHalf, (await l09(b)).diaryHalf]; log('половины дневника', ha, hb); if (ha === hb) errors.push('L09: у обоих одна и та же половина дневника');
  await use(b, 'l09_overlook'); await shot(b, 'l09-2-overlook'); await esc(b);
  await talk(a, 'talk_wheel_rzhavy', ['Шина спит', 'Протектор'], { shot: 'l09-3-gate' }); await until(b, () => window.__net.mednogorsk?.l09?.gateOpened, 8000); await shot(a, 'l09-4-inside'); await esc(a);
  for (let i = 1; i <= 3; i++) { await use(a, 'l09_cages'); await until(b, n => window.__net.mednogorsk?.l09?.prisonersFreed >= n, 5000, i); } await shot(a, 'l09-5-cages');
  await use(a, 'l09_zhgut'); await until(b, () => window.__net.mednogorsk?.l09?.zhgutEscorted, 5000); await shot(a, 'l09-6-zhgut');
  await use(a, 'l09_fuel'); await until(b, () => window.__net.mednogorsk?.l09?.fuelSabotaged, 5000); await shot(a, 'l09-7-fuel');
  await go(a, 311, 6); await shot(a, 'l09-8-throne'); log('подозрение', (await l09(a)).suspicion);
  await use(a, 'l09_gate'); await wait(500); await shot(a, 'l09-9-panel'); await esc(a);
  await paid([a, b], async () => { await go(a, 366, -6); await use(a, 'l09_gate').catch(() => {}); if (!(await l09(a)).completed) await row(a, 'Уйти с базы'); await until(b, () => window.__net.mednogorsk?.l09?.completed, 8000); });
  await shot(b, 'l09-10-end'); await esc(a); log('исход', await b.evaluate(() => window.__net.legends.flags.l09_outcome));
});
