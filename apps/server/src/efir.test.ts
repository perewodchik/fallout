// Передача «Помнящие» (L10): четыре голоса — четыре сцены и последнее слово. Доходит до конца без выстрела, соло и вдвоём, после смерти и после загрузки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, SERVER_HZ, S, ES, PS, WORLD, INTERACT, DIALOGS, EFIR_INTERACT, EFIR_NEED, EFIR_SCENES, EFIR_SEATS, EFIR_CULT, EFIR_VAN, VOLNA, chapter2Goal, efirVoices, nextVoice, sentences } from '@db/shared';

const OPEN = { volnaSeen: true, volna_asked: true, volna_can: true, volna_power: true, volna_open: true, volna_lamp: true, volna_air: true, volna_tape: true, tape4: true };
const PLAIN = ['voice_01', 'voice_02', 'voice_05', 'voice_11'];
function room(names = ['A']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const join = (id: string) => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); const p = r.players.get(id); stay(p); return p; };
  const ps = names.map(join); Object.assign(r.mission.flags, OPEN); r.legends.set('volna_crowd', 0); return { r, ps, p: ps[0], join, efir: r.legends.mednogorsk.efir };
}
const put = (p: any, x: number, z: number, y = 0) => { p.s = { ...p.s, x, z, y, vx: 0, vz: 0 }; };
const stay = (p: any) => put(p, 354 + (p.id === 'A' ? 0 : 1), 262.5);
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const until = (r: any, what: string, ok: () => boolean, max = 240) => { for (let i = 0; i < max * 5; i++) { if (ok()) return; for (let k = 0; k < SERVER_HZ / 5; k++) r.update(); } assert.fail(`не дождались: ${what}`); };
const tag = (r: any, t: string) => r.enemies.filter((e: any) => e.tag === `efir_${t}` && e.state !== ES.Dead);
const use = (r: any, p: any, id: string) => { const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); r.mission.startUse(p, id); run(r, it.hold + (it.stand ? 2.8 : 0.2)); stay(p); };
const say = (r: any, p: any, id: string, npc: string, picks: string[]) => {
  const it = INTERACT.find(i => i.id === id)!; put(p, it.x, it.z); r.mission.startUse(p, id); assert.equal(r.mission.dlg?.npc, npc, `${id}: разговор не открылся`);
  for (const t of picks) { const i = DIALOGS[npc][r.mission.dlg.node].options!.findIndex(o => o.text.includes(t)); assert.ok(i >= 0, t); r.mission.choose(p, i); } run(r, 6); stay(p);
};
function air(voices = PLAIN, names = ['A']) {
  const o = room(names); for (const v of voices) if (v.startsWith('live_')) o.r.mission.flags[`volna_voice_${v.slice(5)}`] = true; else o.r.legends.tapes.found.push(v);
  voices.slice(0, 4).forEach((v, i) => assert.equal(o.efir.setSlot(i, v), '')); assert.equal(o.efir.start(), ''); return o;
}
const tune = ({ r, p, ps, efir }: any) => { run(r, 1); for (let i = 0; i < 8 && efir.ant !== efir.antTo; i++) use(r, p, 'efir_ant'); for (let i = 0; ps[1] && i < 5 && efir.clean() < 1; i++) use(r, ps[1], 'efir_knob'); assert.equal(efir.clean(), 1, 'приём чистый'); until(r, 'вторая сцена', () => efir.scene === 1); };
const pay = ({ r, p, efir }: any) => { until(r, 'фургон', () => efir.van === 'jam'); p.inv.caps = 100; say(r, p, 'efir_van', 'efir_driver', ['Сорок крышек']); until(r, 'третья сцена', () => efir.scene === 2); };
const song = ({ r, p, efir }: any) => { until(r, 'дикие', () => efir.wild === 'out'); use(r, p, 'volna_spk_pen'); until(r, 'четвёртая сцена', () => efir.scene === 3); };
const peace = ({ r, p, efir }: any) => { until(r, 'Мать Атома', () => r.mission.flags.efir_answer); say(r, p, 'efir_mic', 'efir_mother', ['Это люди', 'ждёт под землёй']); until(r, 'финал', () => efir.scene === 4); };
const word = ({ r, p, efir }: any, kind: string, text = '') => { until(r, 'последнее слово', () => r.mission.flags.efir_final); assert.equal(efir.finish(p, kind, text), ''); until(r, 'конец', () => !efir.live, 90); };

test('передача идёт до конца без единого выстрела: соло и вдвоём', () => {
  for (const names of [['A'], ['A', 'B']]) {
    const o = air(PLAIN, names), { r, efir } = o; let shots = 0; const was = r.damageEnemy.bind(r); r.damageEnemy = (...a: any[]) => { shots++; return was(...a); };
    tune(o); pay(o); song(o); assert.equal(tag(r, 'sit').length, EFIR_SEATS.length, 'слушатели дослушали'); peace(o); word(o, 'own_word', 'Мы вас слышим');
    assert.equal(efir.ending, 'own_voice'); assert.equal(r.legends.flags.l10_ending, 'own_voice'); assert.equal(shots, 0); assert.ok(o.ps.every((p: any) => p.state === PS.Ok));
    run(r, 60); assert.equal(r.enemies.filter((e: any) => /^efir_(van|wild|cult|sit)$/.test(e.tag) && e.state !== ES.Dead).length, 0, 'гости разошлись'); assert.ok(!EFIR_SCENES.some(s => r.mission.flags[`efir_${s}`]), 'точки сцен убраны');
  }
});
test('сколько ни тяни, эфир не срывается: голос ждёт на паузе', () => {
  const o = air(), { r, efir } = o; run(r, 120); assert.equal(efir.scene, 0); assert.ok(efir.live);
  tune(o); until(r, 'фургон', () => efir.van === 'jam'); run(r, 180); assert.equal(efir.scene, 1); assert.ok(efir.live); const li = efir.li; assert.ok(li < efir.lines.length);
  put(o.p, 500, 100); run(r, 60); assert.equal(efir.li, li, 'все ушли — голос ждёт'); assert.ok(efir.live); stay(o.p); pay(o);
});
test('фургон: разбить, подорвать, пчёлы Ульки, стрелки Колта', () => {
  const at = (voices: string[]) => { const o = air(voices); tune(o); until(o.r, 'фургон', () => o.efir.van === 'jam'); return o; };
  const a = at(PLAIN), v = tag(a.r, 'van')[0]; for (let i = 0; i < 20 && a.efir.van === 'jam'; i++) a.r.damageEnemy(a.p, v, 25, 'торс', false); assert.equal(a.efir.van, 'gone'); assert.ok(v.state !== ES.Dead && v.leaving, 'фургон уезжает, а не умирает'); until(a.r, 'дальше', () => a.efir.scene === 2);
  const b = at(PLAIN), w = tag(b.r, 'van')[0]; b.r.explode?.(w.x, 1, w.z, 4, 400, b.p); if (b.efir.van === 'jam') b.r.damageEnemy(b.p, w, 999, 'торс', false); until(b.r, 'дальше', () => b.efir.scene === 2);
  const c = at(['live_ulka', ...PLAIN]); until(c.r, 'пчёлы', () => c.efir.scene === 2, 120);
  const d = at(['voice_08', ...PLAIN]); until(d.r, 'стрелки', () => d.efir.scene === 2, 120);
});
test('слушатели: подстрелил — разбежались, а эфир идёт; диких можно застрелить, дети Шуры их уводят', () => {
  const o = air(); tune(o); pay(o); until(o.r, 'дикие', () => o.efir.wild === 'out'); o.r.damageEnemy(o.p, tag(o.r, 'sit')[0], 5, 'торс', false); assert.equal(tag(o.r, 'sit').length, 0);
  for (const e of tag(o.r, 'wild')) o.r.damageEnemy(o.p, e, 999, 'торс', false); until(o.r, 'четвёртая сцена', () => o.efir.scene === 3);
  const s = air(['live_shura', ...PLAIN]); tune(s); pay(s); until(s.r, 'дети увели диких', () => s.efir.scene === 3, 180);
  const t = air(); tune(t); pay(t); until(t.r, 'Лёня сам включил площадку', () => t.efir.scene === 3 || t.p.state !== PS.Ok, 400);
});
test('Мать Атома: Аня, бой, и три последних слова', () => {
  const a = air(['voice_12', ...PLAIN]); tune(a); pay(a); song(a); until(a.r, 'ответ', () => a.r.mission.flags.efir_answer); say(a.r, a.p, 'efir_mic', 'efir_mother', ['Аня Зотова']); until(a.r, 'финал', () => a.efir.scene === 4);
  until(a.r, 'слово', () => a.r.mission.flags.efir_final); assert.match(a.efir.finish(a.p, 'zotov', ''), /Нужна|нужна/); word(a, 'silence'); assert.equal(a.efir.ending, 'silence');
  const b = air(); b.r.legends.tapes.found.push('zotov_tape'); tune(b); pay(b); song(b); until(b.r, 'ответ', () => b.r.mission.flags.efir_answer); say(b.r, b.p, 'efir_mic', 'efir_mother', ['Уводите своих']); assert.ok(b.efir.view().fight);
  for (const e of tag(b.r, 'cult')) b.r.damageEnemy(b.p, e, 999, 'торс', false); b.p.hp = b.p.maxHp; until(b.r, 'финал', () => b.efir.scene === 4); word(b, 'zotov'); assert.equal(b.efir.ending, 'remembering');
});
test('загрузка на каждой сцене: передача продолжается с неё, а не сначала', () => {
  const steps = [tune, pay, song, peace];
  for (let n = 0; n <= 4; n++) {
    const a = air(); for (let i = 0; i < n; i++) steps[i](a); run(a.r, 2); const save = JSON.parse(JSON.stringify(a.efir.save())), b = room(); b.r.legends.tapes.found = [...PLAIN]; Object.assign(b.r.mission.flags, JSON.parse(JSON.stringify(a.r.mission.flags))); b.efir.restore(save);
    run(b.r, 1); assert.equal(b.efir.scene, n); for (let i = n; i < 4; i++) steps[i](b); word(b, 'silence'); assert.equal(b.efir.ending, 'silence', `сцена ${n}`);
  }
});
test('погиб во время передачи — встаёт в студии, эфир на месте; второй вошёл посреди сцены', () => {
  const o = air(); tune(o); until(o.r, 'фургон', () => o.efir.van === 'jam'); o.r.damagePlayer?.(o.p, 9999); o.r.mission.wipeT = 0; until(o.r, 'встал', () => o.p.state === PS.Ok && o.p.hp > 0, 90);
  assert.ok(Math.hypot(o.p.s.x - VOLNA.studio[0], o.p.s.z - VOLNA.studio[1]) < 12, `в студии: ${o.p.s.x},${o.p.s.z}`); assert.equal(o.efir.scene, 1); assert.ok(o.efir.live); o.ps.push(o.join('B')); pay(o); song(o); peace(o); word(o, 'own_word', 'Да');
});
test('пульт: четыре разных голоса, живые считаются, цель ведёт к одному ближайшему и по каждой сцене', () => {
  const o = room(), f = o.r.mission.flags, goal = (tapes: string[]) => chapter2Goal(S.hub, { flags: f, world: o.r.legends.flags, tapes, aired: false, efir: o.efir.view(), x: 355, z: 262 } as any)!;
  assert.match(o.efir.start(), /нужно голосов/); f.volna_voice_ulka = true; assert.match(goal(['voice_01']).goal, /2 из 4/); assert.equal(goal([]).at!.length, 1);
  o.r.legends.tapes.found = ['voice_01', 'voice_02', 'voice_05']; assert.equal(efirVoices(o.r.legends.tapes.found, f).length, EFIR_NEED); assert.equal(o.efir.setSlot(0, 'voice_09') !== '', true); assert.equal(o.efir.setSlot(0, 'voice_01'), ''); assert.ok(o.efir.setSlot(1, 'voice_01')); assert.ok(o.efir.start(), 'пустые гнёзда');
  ['voice_01', 'voice_02', 'voice_05', 'live_ulka'].forEach((v, i) => o.efir.setSlot(i, v)); assert.equal(o.efir.start(), ''); run(o.r, 1); assert.match(goal([]).goal, /антенну/);
  assert.ok(nextVoice([], {}, 355, 262)); for (const v of efirVoices(['voice_03', 'voice_10'], f)) assert.ok(sentences(v.text).length >= 2, v.id);
});
test('точки, места гостей и дорога фургона свободны', () => {
  const hit = (x: number, z: number, pad: number) => WORLD.boxes.find(b => !b.slab && (b.y ?? 0) < 1.2 && b.h > 0.4 && Math.abs(x - b.x) < b.w / 2 + pad && Math.abs(z - b.z) < b.d / 2 + pad);
  for (const i of EFIR_INTERACT) assert.ok([...Array(16)].some((_, k) => [0.1, 0.6, 1.1].some(q => q < i.r && !hit(i.x + Math.sin(k / 2.55) * q, i.z + Math.cos(k / 2.55) * q, 0.3))), `не подойти: ${i.id}`);
  for (const [x, z] of [...EFIR_SEATS, ...EFIR_CULT]) assert.ok(!hit(x, z, 0.35), `занято: ${x},${z}`);
  for (let i = 1; i < EFIR_VAN.road.length; i++) for (let k = 0; k <= 10; k++) { const [a, b] = [EFIR_VAN.road[i - 1], EFIR_VAN.road[i]], x = a[0] + (b[0] - a[0]) * k / 10, z = a[1] + (b[1] - a[1]) * k / 10, c = hit(x, z, 1.1); assert.ok(!c, `фургон задевает ${c?.kind} у ${x.toFixed(1)},${z.toFixed(1)}`); }
});
