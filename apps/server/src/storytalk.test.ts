// Разговоры идут за сюжетом: о Вере, ЖИВИЦЕ и чужих тайнах не говорят раньше, чем отряд о них узнал; ветки Ржавого Брода
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { SONG, TREE, TREE_INTERACT, DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, S, WORLD, VOLNA_SIGN, levelAt, optionOpen } from '@db/shared';

function room(stage: number) {
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = stage; r.onCreate();
  r.onJoin({ sessionId: 'A', send: () => {} }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, p: r.players.get('A'), m: r.mission, f: r.mission.flags };
}
/** Всё, что можно услышать от жителя прямо сейчас (и вопросы, которые видны) */
const heard = (m: any, npc: string) => { const tree = DIALOGS[npc], seen = new Set<string>(), q = [m.nodeFor(npc)], out: string[] = []; while (q.length) { const k = q.shift()!; if (seen.has(k)) continue; seen.add(k); const n = tree[k]; assert.ok(n, `${npc}.${k}`); out.push(n.text); for (const o of n.options ?? []) if (optionOpen(o, m.knows)) { out.push(o.text); q.push(o.ok); if (o.fail) q.push(o.fail); } } return out.join('\n'); };
const TOWN = ['leonya', 'praskovya', 'egorka', 'shurup', 'musya', 'ulka', 'lampochkin', 'shura', 'agafya', 'mitrich', 'gaika', 'laptev', 'mirra', 'varvara', 'yolka', 'evsey', 'zhgut', 'bravina', 'gumenyuk', 'polyn', 'shpak', 'voron', 'tigel'];

test('до дома №17 никто в пустоши не говорит о Вере и ЖИВИЦЕ, до Брода Лёня не даёт генератор', () => {
  const { r, p, m, f } = room(S.light); for (const n of TOWN) assert.ok(!/(^|[^А-Яа-яё])Вер[ауые]([^А-Яа-яё]|$)|ЖИВИЦ/.test(heard(m, n)), n);
  assert.equal(m.nodeFor('leonya'), 'early'); assert.ok(m.towns.volna.use(p, { id: 'volna_fuel', hold: 1 } as never)); assert.ok(!f.volna_can);
  f.tape2 = true; assert.match(heard(m, 'praskovya'), /Вера\?/); assert.ok(!/ЖИВИЦ/.test(heard(m, 'shurup'))); f.volna_tape = true; assert.match(heard(m, 'shurup'), /ЖИВИЦ/);
  f.volna_tape = false; m.stage = S.hub; assert.equal(m.nodeFor('leonya'), 'start'); assert.match(heard(m, 'leonya'), /Мы ищем Веру/); assert.equal(m.towns.volna.use(p, { id: 'volna_fuel', hold: 1, name: '' } as never), '');
});
test('на каждой реплике всегда есть что ответить', () => {
  for (const [npc, tree] of Object.entries(DIALOGS)) for (const [k, n] of Object.entries(tree)) if (n.options?.length && !/^v\d/.test(npc)) assert.ok(n.options.some(o => optionOpen(o, () => false)), `${npc}.${k}`);
});
test('услышали у одного — можно спросить другого', () => {
  const { m, p } = room(S.hub); assert.ok(!/штурмовать Ясное/.test(heard(m, 'gumenyuk'))); m.openDialog(p, 'bravina'); m.dlg.node = 'intro'; m.choose(p, 0); assert.ok(m.flags.u_dam); assert.match(heard(m, 'gumenyuk'), /штурмовать Ясное/);
  assert.ok(!/Лаптев/.test(heard(m, 'zhgut'))); m.openDialog(p, 'laptev'); assert.ok(m.flags.met_laptev);
});
test('Ржавый Брод: о Вере рассказывает первый, остальные дела платят крышками', () => {
  const { r, p, m, f } = room(S.ask), end = (npc: string, node: string) => m.ch2.endDialog(npc, node, DIALOGS[npc][node].end!, p);
  assert.equal(m.nodeFor('sheriff'), 'start'); f.sheriffJob = f.sheriffDone = f.mayorJob = true; assert.equal(m.nodeFor('sheriff'), 'paid'); end('sheriff', 'paid'); assert.ok(f.veraInfo); assert.equal(m.stage, S.hub); assert.equal(m.nodeFor('sheriff'), 'after');
  assert.equal(m.nodeFor('mayor'), 'wait', 'взятое дело не забыто'); f.mayorDone = true; assert.equal(m.nodeFor('mayor'), 'thanks'); const c = p.inv.caps ?? 0; end('mayor', 'thanks'); assert.equal((p.inv.caps ?? 0) - c, 60); assert.equal(m.nodeFor('mayor'), 'after');
  assert.equal(m.nodeFor('barman'), 'offer'); assert.ok(!/расскаж|поговорим/i.test(DIALOGS.barman.offer.text)); void r;
});
test('щит у мачты не пускает к лестнице, пока Лёня не дал лампу', () => {
  const { r, f } = room(S.hub); const has = () => WORLD.boxes.includes(VOLNA_SIGN); for (let i = 0; i < 3; i++) r.update(); assert.ok(has()); f.volna_lamp = true; r.update(); assert.ok(!has()); assert.equal(levelAt(VOLNA_SIGN.x), 4); f.volna_lamp = false; r.update();
});
test('Сухой Ключ: песня на бутылках возвращает воду, сбились — сначала', () => {
  const { p, m, f } = room(S.hub), T = m.towns, hit = (n: string) => T.complete(p, TREE_INTERACT.find(i => i.id === `kl_b_${n}`)!, ''); p.s.x = TREE.x; p.s.z = TREE.z - 3;
  assert.match(heard(m, 'mitrich'), /Бей так/); m.openDialog(p, 'mitrich'); m.dlg.node = 'tree'; m.choose(p, 0); assert.ok(f.kl_song, 'задание взято');
  for (const n of ['blue', 'thin', 'green', 'amber', 'blue']) hit(n); assert.ok(!f.kl_water, 'не тот порядок'); for (const n of SONG.slice(1)) hit(n); assert.ok(f.kl_water); assert.equal(m.nodeFor('mitrich'), 'water'); assert.ok((p.inv.water ?? 0) >= 2);
});
