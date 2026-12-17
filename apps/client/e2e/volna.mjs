// E2E вышки: увести гулей музыкой, новые места плёнок, передача от пульта до последнего слова; снимки глазами игрока
// Сервер: NO_SAVE=1 GOD_MODE=1 START_STAGE=hub DEBUG_CMDS=1 npm run start.  CHANNEL=chrome GPU=1 node apps/client/e2e/volna.mjs [--shots dir]
import { player, VASYA, shot, finish, errors, until } from './bots.mjs';
try {
  const a = await player(VASYA); await a.waitForTimeout(1500);
  const dbg = m => a.evaluate(m => window.__net.room.send('dbg', m), m), wait = ms => a.waitForTimeout(ms), cmd = m => a.evaluate(m => window.__net.legendsCmd(m), m);
  const face = (x, z, pitch = -0.15) => a.evaluate(([x, z, p]) => { const n = window.__net, k = window.__keys; k.look.yaw = Math.atan2(-(x - n.me.x), -(z - n.me.z)); k.look.pitch = p; }, [x, z, pitch]);
  const go = async (x, z, lx, lz, name, pitch) => { await dbg({ at: [x, z] }); await wait(1300); await face(lx, lz, pitch); await wait(700); if (name) await shot(a, name); };
  const flag = (f, ms = 20000) => until(a, f => window.__net.quest.flags[f], ms, f).catch(() => { throw new Error(`нет флага ${f}`); }), E = id => a.evaluate(id => window.__net.room.send('use', { on: true, id }), id);
  const say = async t => { await until(a, t => [...document.querySelectorAll('button')].some(b => b.textContent.includes(t)), 12000, t); await wait(400); await a.evaluate(t => [...document.querySelectorAll('button')].filter(b => b.textContent.includes(t)).at(-1).click(), t); await wait(700); };
  const l10 = (src, ms = 120000) => until(a, src => eval(src)(window.__net.mednogorsk?.l10), ms, src).catch(async () => { throw new Error(`не дождались ${src}: ${JSON.stringify(await a.evaluate(() => window.__net.mednogorsk?.l10))}`); });
  await dbg({ time: 18 * 60 }); await dbg({ at: [747.75, -42] }); await wait(6000);
  // плёнки на новых местах
  for (const [id, x, z, lx, lz] of [['voice_01', 747.75, -42, 747.75, -41], ['voice_02', 0, 0, 0, 0], ['voice_04', 759.2, -16.5, 760.2, -16.5], ['voice_05', 724, 4.6, 724, 5.5], ['voice_06', 0, 0, 0, 0], ['voice_10', 1260.65, 312, 1259.65, 312], ['zotov_tape', 746.6, -13.5, 746.6, -12.5], ['voice_11', 448.05, 82.8, 447.2, 82.8]]) {
    if (!x) { const t = await a.evaluate(id => window.__tapes?.[id] ?? null, id); if (!t) continue; }
    await go(x, z, lx, lz, `t-${id}`, -0.35); await E(`tape_${id}`); await until(a, id => window.__net.legends.tapes.found.includes(id), 9000, id).catch(() => errors.push(`не взял ${id}`)); if (id === 'voice_10') await shot(a, 't-taken');
  }
  // вышка
  await dbg({ flags: ['volnaSeen', 'volna_asked', 'volna_can'] }); await go(337, 265, 337, 262, '01-gen'); await dbg({ at: [337, 262.6] }); await wait(800); await E('volna_gen'); await flag('volna_power'); await wait(2500);
  await go(340, 272, 352, 270, '02-crowd'); await wait(14000); await shot(a, '03-dance'); const sw = async (id, x, z) => { await dbg({ at: [x, z] }); await wait(700); await E(`volna_spk_${id}`); await wait(900); };
  await sw('mast', 349, 277.7); await go(340, 272, 349, 277); await wait(18000); await shot(a, '04-mast'); await sw('pen', 336.2, 273.7); await go(340, 271, 334, 279);
  for (let i = 0; i < 30 && await a.evaluate(() => [...window.__net.enemies.values()].some(e => e.view.state !== 3 && e.view.x > 341 && Math.hypot(e.view.x - 345, e.view.z - 275) < 30)); i++) await wait(2000);
  await shot(a, '05-pen'); await dbg({ at: [await a.evaluate(() => 338.5), 273.7] }); await wait(500); await E('volna_gate'); await wait(700); if (!await a.evaluate(() => window.__net.quest.flags.volna_open)) { await dbg({ at: [341, 273.6] }); await wait(500); await E('volna_gate'); }
  await flag('volna_open', 25000).catch(e => errors.push(e.message)); await shot(a, '06-open');
  // передача
  await dbg({ flags: ['volna_open', 'volna_lamp', 'volna_air', 'volna_tape', 'tape4'] }); await go(355, 261.2, 355, 259, '10-desk'); await E('l10_console'); await wait(1500);
  for (const [i, v] of ['voice_01', 'voice_05', 'voice_04', 'voice_11'].entries()) { await cmd({ do: 'l10_slot', slot: i, tapeId: v }); await wait(400); } await shot(a, '11-panel'); await cmd({ do: 'l10_start' }); await cmd({ do: 'l10_close' }); await a.keyboard.press('Escape'); await l10('s => s.live'); await wait(2500); await shot(a, '12-tune');
  for (let i = 0; i < 12 && await a.evaluate(() => window.__net.quest.flags.efir_tune); i++) { await dbg({ at: [362.4, 261.8] }); await wait(400); await E('efir_ant'); await wait(1600); if (i === 1) await shot(a, '13-antenna'); }
  await go(355, 266, 358, 280); await flag('efir_jam', 120000); await wait(500); await go(359, 279, 356, 283, '14-van'); await dbg({ give: { caps: 100 } }); await dbg({ at: [355.121843927818, 284.1194578333765] }); await wait(900); await E('efir_van'); await wait(1200); const d = await a.evaluate(() => window.__net.dlg?.node); if (!d) errors.push('водитель не говорит');
  await shot(a, '15-driver'); await say('Сорок крышек'); await wait(800); await a.keyboard.press('Escape'); await flag('efir_listen', 120000); await wait(9000); await go(349, 266, 355, 271, '16-listeners'); await wait(15000); await dbg({ at: [336.2, 273.7] }); await wait(700); await E('volna_spk_pen');
  await go(355, 262.5, 355, 259); await flag('efir_answer', 180000); await E('efir_mic'); await wait(1400); await shot(a, '17-mother'); await say('Это люди'); await say('ждёт под землёй'); await a.keyboard.press('Escape'); await flag('efir_final', 180000); await dbg({ at: [355, 261.2] }); await wait(700); await E('l10_console'); await wait(1200); await shot(a, '18-final');
  await cmd({ do: 'l10_finale', finale: 'own_word', speech: 'Вера, мы вас слышим' }); await l10('s => s.ending', 120000); await wait(2000); await shot(a, '19-end');
} catch (e) { errors.push(e.message.slice(0, 900)); }
await finish('Вышка и эфир');
