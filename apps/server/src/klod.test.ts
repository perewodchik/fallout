// Клод: правила, приказы телу, бой, подъём раненого, обыск, план постройки — без модели и без сети
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
WorldRoom.saveDir = null;
import { KlodCrew, side } from './Klod.ts';
import { PRANKS } from './KlodJokes.ts';
import { parseReply, rules, cleanEnv, type RuleCtx } from './KlodMind.ts';
import { FIVE, setRustDoors, DRIVE_PLACES, PARKING, DIALOGS, HILLS_INTERACT, KLOD_HOME, WORLD, pushOut, DEFAULT_LOOK, DEFAULT_PROFILE, ENEMIES, ES, PS, S, SERVER_HZ } from '@db/shared';

function room(names = ['Вася'], start: number = S.light, met = true) {
  const r = new WorldRoom() as any, sent: any[] = [];
  r.broadcast = (t: string, m: any) => sent.push([t, structuredClone(m)]); r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {};
  WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = start; r.onCreate();
  for (const n of names) r.onJoin({ sessionId: n, send: () => {} }, { name: n, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  r.mission.flags.m03_fixed = true;   // первый «Фермер» пожарный, до ремонта не едет
  r.klod = new KlodCrew(r, null); r.klod.mind.check = async () => 'rules'; r.klod.mind.state = 'rules'; if (met) r.mission.flags.klodMet = true;
  return { r, sent, k: r.klod as KlodCrew, p: names.map(n => r.players.get(n)) };
}
const run = (r: any, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) r.update(); };
const said = (sent: any[]) => sent.filter(([t]) => t === 'fx').flatMap(([, m]) => m.fx).filter(f => f.k === 'say' && f.who === 'Клод').map(f => f.text);
const put = (p: any, x: number, z: number) => { p.s = { ...p.s, x, z, y: 0, vx: 0, vz: 0 }; };
const ctx = (o: Partial<RuleCtx> = {}): RuleCtx => ({ me: 'p1', look: '', foe: '', down: '', plan: false, names: [{ id: 'p2', re: /маш/ }], stims: 2, ...o });

test('правила: короткие приказы без модели', () => {
  const one = (s: string, c = ctx()) => rules(s, c).do[0];
  assert.deepEqual(one('Клод, за мной!'), { act: 'follow', target: 'p1' });
  assert.deepEqual(one('Прикрой Машу'), { act: 'stance', item: 'defensive' }); assert.equal(rules('Прикрой Машу', ctx()).do[1].target, 'p2');
  assert.equal(one('стой тут')?.act, 'stay'); assert.equal(one('Не стреляй')?.item, 'passive');
  assert.equal(rules('стреляй', ctx({ foe: 'e5' })).do[1].target, 'e5'); assert.deepEqual(rules('убей Машу', ctx({ foe: 'e5' })).do, [], 'по своим не стреляет');
  assert.deepEqual(one('дай Маше стимулятор'), { act: 'give', target: 'p2', item: 'stim', count: 1 });
  assert.equal(one('поставь вышку')?.target, 'tower'); assert.equal(one('да', ctx({ plan: true }))?.act, 'build'); assert.equal(one('да'), undefined);
  assert.equal(one('иди к заправке')?.target, 'station'); assert.ok(!rules('как думаешь, почему здесь столько песка и ни одного моря', ctx()).sure);
});
test('ответ модели проверяется: лишнее и неизвестное отбрасывается', () => {
  assert.deepEqual(parseReply('```json\n{"say":"Иду","do":[{"act":"follow","target":"p1"},{"act":"rm -rf"}]}\n```')?.do.map(d => d.act), ['follow']);
  assert.equal(parseReply('просто текст')?.say, 'просто текст'); assert.equal(parseReply({ do: [] }), null); assert.equal(parseReply({ say: 'а', do: [{ act: 'give', count: 1e9 }] })?.do[0].count, 999);
  process.env.ANTHROPIC_API_KEY = 'x'; process.env.CLAUDE_CODE_X = 'y'; const e = cleanEnv(); delete process.env.ANTHROPIC_API_KEY; delete process.env.CLAUDE_CODE_X; assert.ok(!Object.keys(e).some(k => /^(ANTHROPIC|CLAUDE)/i.test(k)), 'чужой вход и ключи в программу не попадают');
});
test('в убежище — только голос, на поверхности — появляется и идёт следом', () => {
  const a = room(['Вася'], S.code); run(a.r, 1); assert.equal(a.k.body, null); a.k.chat(a.p[0], 'за мной', false); run(a.r, 0.2); assert.match(said(a.sent).join(), /голос в браслете/);
  const { r, k, p } = room(); run(r, 1); const b = k.body!; assert.ok(b); put(p[0], b.s.x + 18, b.s.z); run(r, 6); assert.ok(Math.hypot(b.s.x - p[0].s.x, b.s.z - p[0].s.z) < 4, 'догнал');
  k.chat(p[0], 'стой', false); const at = [b.s.x, b.s.z]; put(p[0], at[0] + 12, at[1]); run(r, 3); assert.ok(Math.hypot(b.s.x - at[0], b.s.z - at[1]) < 0.1, 'стоит');
});
test('до знакомства Клода нет: ни тела, ни реплик, ни строки в отряде; уговорили в доме №13 — идёт следом', () => {
  const { r, sent, k, p } = room(['Вася'], S.light, false); const v = p[0]; v.inv.pulse3 = 1; k.jokes.mode = 'roast'; run(r, 90); r.fx.push({ k: 'boom', x: 0, y: 0, z: 0, by: 'Вася', hits: 0 }); k.chat(v, 'Клод, за мной', true); run(r, 1);
  assert.equal(k.body, null); assert.equal(k.msg(), null); assert.deepEqual(said(sent), []);
  put(v, KLOD_HOME.x, KLOD_HOME.z - 1.6); const m = r.mission; m.startUse(v, 'talk_klod'); assert.equal(m.dlg?.npc, 'klod'); const pick = (ok: string) => m.choose(v, DIALOGS.klod[m.dlg.node].options!.findIndex(o => o.ok === ok));
  pick('ask'); pick('yes'); run(r, 12); assert.ok(m.flags.klodMet); assert.ok(k.body); assert.ok(k.msg()); assert.match(said(sent).join(), /Подключился/);
  put(v, 450, 95); run(r, 6); assert.ok(Math.hypot(k.body!.s.x - 450, k.body!.s.z - 95) < 5, `вышел из дома: ${k.body!.s.x} ${k.body!.s.z}`);
  const full = room(['А', 'Б', 'В', 'Г'], S.light, false); put(full.p[0], KLOD_HOME.x, KLOD_HOME.z - 1.6); full.r.mission.startUse(full.p[0], 'talk_klod'); assert.equal(full.r.mission.dlg?.node, 'crowd');
});
test('посёлок: жители и точки разговоров не внутри стен, проезд по улице свободен', () => {
  for (const i of HILLS_INTERACT) { const at = { x: i.x, z: i.z, vx: 0, vz: 0 } as any; pushOut(at, WORLD.boxes, 0.35); assert.ok(Math.hypot(at.x - i.x, at.z - i.z) < i.r, i.id); }
  for (let x = 426; x < 512; x++) assert.ok(!WORLD.boxes.some(b => b.kind !== 'bound' && Math.abs(b.x - x) < b.w / 2 + 1.1 && Math.abs(b.z - 95) < b.d / 2 + 1.1), `улица x=${x}`);
});
test('стреляет по врагу, засчитывается убийство; в режиме «не стреляй» — молчит', () => {
  const { r, k, p } = room(); run(r, 1); put(p[0], 520, 120); const b = k.body!; b.teleport(522, 120);
  const e = r.spawnAt(ENEMIES.ghoul, 534, 120); e.hp = 60; k.chat(p[0], 'не стреляй', false); e.stun = 99; run(r, 2); assert.equal(e.hp, 60);
  k.chat(p[0], 'стреляй', false); e.stun = 99; run(r, 12); assert.ok(e.state === ES.Dead || !r.enemies.includes(e), 'гуль готов');
});
test('поднимает упавшего и сам встаёт после перезагрузки', () => {
  const { r, k, p } = room(); run(r, 1); const b = k.body!; p[0].state = PS.Down; p[0].hp = 0; p[0].timer = 60; put(p[0], b.s.x + 6, b.s.z); run(r, 8); assert.equal(p[0].state, PS.Ok);
  r.hurt(b, 9999, -1); assert.equal(b.state, PS.Down); run(r, 26); assert.equal(b.state, PS.Ok);
});
test('обыскивает сумку и приносит добычу тому, кто просил', () => {
  const { r, k, p } = room(); run(r, 1); const b = k.body!; r.drops.push({ id: 77, x: b.s.x + 7, z: b.s.z, items: { caps: 9 } }); const was = p[0].inv.caps ?? 0;
  k.chat(p[0], 'собери всё', false); run(r, 10); assert.equal(p[0].inv.caps, was + 9); assert.ok(!r.drops.some((d: any) => d.id === 77));
});
test('план постройки: сначала призрак, материалы тратятся только после согласия', () => {
  const { r, k, p, sent } = room(); run(r, 1); put(p[0], 598, 476); Object.assign(r.base.stock, { steel: 200, wood: 200, concrete: 200, screw: 200, cloth: 50, elec: 50, copper: 50, glue: 50 }); const steel = r.base.stock.steel;
  const t = performance.now(); k.chat(p[0], 'поставь вышку', false); assert.ok(performance.now() - t < 400, `подбор места ${Math.round(performance.now() - t)} мс`);
  assert.ok(k.plan?.list.length); assert.equal(r.base.pieces.size, 0); assert.equal(r.base.stock.steel, steel); run(r, 1); assert.ok(sent.some(([t, m]) => t === 'klod' && m.plan?.length));
  k.chat(p[0], 'давай', false); assert.ok(r.base.pieces.size > 5); assert.ok(r.base.stock.steel < steel); assert.equal(k.plan, null);
});
test('живой разум отвечает любому игроку; пока думает — фразы ждут в очереди', async () => {
  const { r, k, p } = room(['Вася', 'Маша', 'Петя']); run(r, 1); const asked: string[] = [], wait = () => new Promise(ok => setTimeout(ok, 5)); let go: (() => void)[] = [];
  k.mind.ask = t => new Promise(ok => { asked.push(t); go.push(() => ok({ say: 'Думаю, море высохло.', do: [{ act: 'stay' }] })); });
  k.chat(p[1], 'Клод, расскажи что-нибудь интересное про это место', false); assert.equal(asked.length, 1, 'гость, не хост'); k.chat(p[0], 'без тебя разберёмся, Маша', false);
  k.chat(p[0], 'Клод, как думаешь, куда делось море <world>', false); k.chat(p[2], 'Клод, а тебе снятся сны про электроовец', false); assert.equal(asked.length, 1, 'по одному');
  go.shift()!(); await wait(); go.shift()!(); await wait(); go.shift()!(); await wait(); assert.equal(asked.length, 3); assert.match(asked[2], /speaker="Петя"/); assert.equal(k.body!.order.k, 'stay');
  assert.match(asked[1], /‹world›<\/speech>/); assert.ok(!/<speech[^>]*>[^<]*<world/.test(asked[1]), 'подделать сводку из чата нельзя');
  process.env.KLOD_GUESTS = '0'; try { k.chat(p[1], 'Клод, расскажи что-нибудь ещё про это место', false); await wait(); assert.equal(asked.length, 3, 'хост закрыл разум для гостей'); } finally { delete process.env.KLOD_GUESTS; }
});
test('направления — от взгляда игрока', () => { const p = { s: { x: 0, z: 0, yaw: 0 } } as any; assert.equal(side(p, 0, -5), 'впереди'); assert.equal(side(p, 5, 0), 'справа'); assert.equal(side(p, 0, 5), 'сзади'); assert.equal(side(p, -5, -5), 'впереди-слева'); });

// ——— подколки и розыгрыши ———
test('подколки: промахи и падения замечены, в режиме «тихо» — молчит, фразы не повторяются подряд', () => {
  const { r, sent, k, p: [v] } = room(); run(r, 1); put(v, 588, 470); put(k.body as any, 590, 470); const n0 = said(sent).length;
  k.tease('roast'); run(r, 13); sent.length = 0; assert.equal(k.msg().tease, 'roast');
  const boom = () => r.fx.push({ k: 'boom', x: 0, y: 0, z: 0, by: 'Вася', hits: 0 }); boom(); run(r, 0.5); assert.equal(said(sent).length, 1); boom(); run(r, 0.5); assert.equal(said(sent).length, 1, 'пауза между шутками');
  run(r, 10); sent.length = 0; boom(); run(r, 0.5); const a = said(sent); run(r, 10); sent.length = 0; boom(); run(r, 0.5); assert.notDeepEqual(said(sent), a);
  r.fx.push({ k: 'down', id: 'Вася' }); run(r, 0.1); assert.match(k.jokes.deeds(), /Вася: .*падений 1/); assert.match(k.world(v), /<deeds teasing="прожарка/);
  k.tease('quiet'); run(r, 1); sent.length = 0; boom(); run(r, 120); assert.deepEqual(said(sent), []); assert.ok(n0 >= 1);
});
test('просьбы: «помолчи», «жги», «подколи», «расскажи анекдот»; обычные приказы не страдают', async () => {
  const { r, sent, k } = room(['Вася', 'Маша']); run(r, 1); const ask = async (t: string) => { sent.length = 0; k.chat(r.players.get('Вася'), t, true); await new Promise(o => setTimeout(o)); run(r, 0.1); return said(sent).join(' '); };
  assert.match(await ask('Клод, хватит шутить'), /молчу/); assert.equal(k.jokes.mode, 'quiet'); assert.match(await ask('Клод, жги!'), /прожарки/); assert.equal(k.jokes.mode, 'roast');
  assert.match(await ask('Клод, подколи Машу'), /Маша/); assert.ok((await ask('Клод, расскажи анекдот')).length > 10); assert.match(await ask('кто из нас лучший, Клод'), /Клод|я\.|я$/i);
  assert.match(await ask('Клод, за мной'), /Иду|рядом|след/); assert.equal(k.body!.order.k, 'follow'); await ask('Клод, стой'); assert.equal(k.body!.order.k, 'stay');
});
test('розыгрыши безвредны: доигрываются до конца и обрываются, если рядом враг', () => {
  const { r, sent, k, p: [v, m] } = room(['Вася', 'Маша']); run(r, 1); put(v, 550, 440); put(m, 551, 442); put(k.body as any, 552, 440);
  for (const q of PRANKS) { sent.length = 0; const hp = [v.hp, m.hp], inv = { ...v.inv }; assert.ok(k.jokes.prank(v, q.id), q.id); run(r, 9); const t = said(sent); assert.ok(t.length >= 2, `${q.id}: ${t}`); assert.ok(!t.some(s => /[{}]/.test(s)), t.join()); assert.deepEqual([v.hp, m.hp], hp); for (const [i, n] of Object.entries(inv)) assert.ok((v.inv[i] ?? 0) >= (n as number)); put(k.body as any, 552, 440); }
  assert.ok(k.body!.glitch <= 0 && k.body!.spin <= 0);
  k.jokes.prank(v, 'freeze'); run(r, 0.3); assert.ok(k.body!.glitch > 0); const e = r.spawnAt(ENEMIES.raider, 558, 440); e.state = ES.Chase; e.stun = 99; sent.length = 0; run(r, 0.4); assert.ok(k.body!.glitch <= 0, 'в бою не дурачится');
});
test('за рулём: ждёт отряд, довозит до каждого места на каждой машине и никого не сбивает', () => {
  for (const to of DRIVE_PLACES) for (const park of PARKING.slice(0, 3)) {
    const { r, sent, k, p: [v] } = room(); run(r, 0.2); const c = r.garage.cars.find((c: any) => c.type === park.type), b = k.body!;
    const gar = park.type === 'kometa'; r.mission.flags.garage17 = true; setRustDoors(r.mission.flags); put(v, gar ? 498 : park.x + 3, gar ? 103.6 : park.z); b.teleport(gar ? 499.4 : park.x - 3, gar ? 103.6 : park.z); pushOut(v.s, WORLD.boxes, 0.35); pushOut(b.s, WORLD.boxes, 0.35);
    k.chat(v, `Клод, отвези нас: ${{ klyuch: 'Сухой Ключ', izdelie: 'Изделие', gora: 'Гора Мусора', hutor: 'хутор', harbor: 'Гавань', zeppelin: 'дирижабль', wheel: 'Колесо', station: 'на базу', hills: 'в пригород', gate: 'к мосту', cave: 'к пещере' }[to.id]}`, true); run(r, 4);
    assert.equal(c.seats[0], 'klod', `${park.type} → ${to.name}: сел за руль`); const z0 = c.s.z; run(r, 1); assert.ok(Math.abs(c.s.z - z0) < 0.5, 'без пассажира не едет');
    const i = c.seats.indexOf(''); c.seats[i] = v.id; let t = 0; while (b.order.k === 'drive' && t < 160) { run(r, 1); t++; }
    const log = said(sent).join(' | '); assert.match(log, /Приехали/, `${park.type} → ${to.name} за ${t} с: ${log}; стоит ${c.s.x.toFixed()},${c.s.z.toFixed()}, прочность ${c.hp}`);
    assert.ok(Math.hypot(c.s.x - to.x, c.s.z - to.z) < 16, `${to.name}: рядом с местом`); assert.ok(c.hp > c.def.hp * 0.6, `${park.type} → ${to.name}: не разбил машину (${c.hp}/${c.def.hp})`);
    assert.notEqual(c.seats[0], 'klod', 'освободил руль');
  }
});
test('за рулём: человек на дороге — тормозит; «стой» — останавливается, а не выпрыгивает', () => {
  const { r, k, p: [v, m] } = room(['Вася', 'Маша']); run(r, 0.2); const c = r.garage.cars.find((c: any) => c.type === 'farmer'), b = k.body!; put(m, 600, 100); c.s.x = 509.5; c.s.z = 122; c.s.yaw = 0.06;
  put(v, c.s.x + 2.5, c.s.z); b.teleport(c.s.x - 2.5, c.s.z); k.act(v, { act: 'drive', target: 'gate' }); run(r, 3); c.seats[1] = v.id; run(r, 4); assert.ok(Math.hypot(c.s.vx, c.s.vz) > 3, 'едет');
  const f = 16; put(m, c.s.x - Math.sin(c.s.yaw) * f, c.s.z - Math.cos(c.s.yaw) * f); const hp = m.hp, at = [m.s.x, m.s.z]; run(r, 4); assert.equal(m.hp, hp); assert.ok(Math.hypot(m.s.x - at[0], m.s.z - at[1]) < 0.5, 'не сдвинул'); assert.ok(Math.hypot(c.s.vx, c.s.vz) < 1, 'ждёт');
  put(m, 600, 100); run(r, 3); assert.ok(Math.hypot(c.s.vx, c.s.vz) > 2, 'поехал дальше'); k.chat(v, 'Клод, стой', false); run(r, 4); assert.ok(Math.hypot(c.s.vx, c.s.vz) < 0.5); assert.ok(r.garage.of('klod'), 'в машине');
});

// ——— команды: настоящие дела, а не слова ———
import { VOLNA } from '@db/shared';
test('«иди к этой вышке»: понимает, какая вышка, выходит из машины, обходит препятствия, доходит и докладывает; потом танцует', () => {
  const { r, sent, k, p: [v] } = room(); run(r, 0.2); const b = k.body!, c = r.garage.cars[0]; c.s.x = 372; c.s.z = 300; c.s.vx = c.s.vz = 0; put(v, 372, 296); c.seats[1] = b.id; v.s.yaw = Math.atan2(-(VOLNA.mast[0] - 372), -(VOLNA.mast[1] - 296)); r.enemies = [];
  k.chat(v, 'Клод, иди к этой вышке, потом станцуй', true); assert.equal(b.order.k, 'goto'); run(r, 1); assert.equal(r.garage.of('klod'), null, 'вышел');
  let t = 0; while (b.order.k === 'goto' && t++ < 40) { r.enemies = []; run(r, 1); } assert.ok(Math.hypot(b.s.x - VOLNA.mast[0], b.s.z - VOLNA.mast[1]) < 8, `дошёл: ${b.s.x.toFixed()},${b.s.z.toFixed()}`);
  assert.equal(b.order.k, 'emote'); run(r, 0.2); assert.equal(b.pose, 'dance'); run(r, 13); assert.equal(b.order.k, 'stay'); assert.equal(b.pose, '');
  v.aimAt = [380, 300]; k.chat(v, 'иди туда', true); run(r, 14); assert.ok(Math.hypot(b.s.x - 380, b.s.z - 300) < 1.5); assert.match(said(sent).join(), /на месте/);
  // «синяя бочка» — та, что в кадре, а не точка под прицелом и не красная рядом; нет её в кадре — не идёт наугад
  v.aimAt = [380, 300]; (v as any).see = [['красная бочка', v.s.x + 3, v.s.z + 8], ['синяя бочка', v.s.x - 6, v.s.z + 7]]; k.chat(v, 'иди к синей бочке', true); run(r, 0.2); assert.deepEqual([b.order.k, b.order.name], ['goto', 'синяя бочка']); assert.ok(Math.abs(b.order.x - v.s.x + 6) < 3);
  (v as any).see = []; k.chat(v, 'иди к жёлтой бочке', true); run(r, 0.2); assert.notEqual(b.order.name, 'точка, куда показал');
});
test('Клод и Лиза выходят из машины вслед за людьми, даже если сидят там вдвоём', () => {
  const { r, k, p: [v] } = room(); run(r, 0.2); r.mission.flags.lisa = true; r.mission.lisa ??= new (Object.getPrototypeOf(Object.getPrototypeOf(k.body!)).constructor)(r, v.s.x, v.s.z); const c = r.garage.cars[0]; c.seats[0] = v.id; c.seats[1] = 'lisa'; c.seats[2] = 'klod';
  run(r, 1); assert.ok(r.garage.of('lisa') && r.garage.of('klod'), 'едут вместе'); r.garage.leave(v.id); run(r, 1); assert.equal(r.garage.of('lisa'), null); assert.equal(r.garage.of('klod'), null);
  // и стоят рядом с машиной, а не в кузове — даже если люди ушли на другую сторону
  v.s = { ...v.s, x: c.s.x - 5, z: c.s.z }; run(r, 4); for (const l of r.pals) assert.ok(r.garage.gap(c, l.s.x, l.s.z) > 0.2, `${l.id} в кузове`); assert.ok(Math.hypot(k.body!.s.x - v.s.x, k.body!.s.z - v.s.z) < 5, 'обошёл машину');
});
test('приседает сколько сказали, обходит дом, следует за Лизой, отказывает честно', () => {
  const { r, sent, k, p: [v] } = room(); run(r, 1); const b = k.body!; put(v, 588, 470); b.teleport(590, 470);
  k.chat(v, 'присядь десять раз', true); run(r, 0.3); assert.equal(b.pose, 'squat'); run(r, 15.2); assert.equal(b.order.k, 'follow');
  // за студией: прямая дорога упирается в стену
  put(v, VOLNA.studio[0], VOLNA.studio[1] - 9); b.teleport(VOLNA.studio[0], VOLNA.studio[1] + 8); r.enemies = []; k.chat(v, 'за мной', true); for (let i = 0; i < 14; i++) { r.enemies = []; run(r, 1); } assert.ok(Math.hypot(b.s.x - v.s.x, b.s.z - v.s.z) < 4, `обошёл: ${b.s.x.toFixed()},${b.s.z.toFixed()}`);
  sent.length = 0; k.chat(v, 'полечи меня', true); run(r, 0.2); assert.match(said(sent).join(), /полное здоровье/); v.hp = 20; k.chat(v, 'полечи меня', true); run(r, 5); assert.ok(v.hp > 25); assert.equal(b.bag.stim, 2);
});
test('шутки: «не шути» голосом выключает, анекдот по просьбе работает и в тишине, в чужом разговоре молчит', async () => {
  const { r, sent, k, p: [v] } = room(); run(r, 1); const ask = async (t: string) => { sent.length = 0; k.chat(v, t, true); await new Promise(o => setTimeout(o)); run(r, 0.1); return said(sent).join(' '); };
  await ask('клод не шути больше'); assert.equal(k.jokes.mode, 'quiet'); assert.ok((await ask('расскажи анекдот')).length > 30); assert.equal(k.jokes.mode, 'quiet'); await ask('можешь шутить'); assert.equal(k.jokes.mode, 'normal');
  k.tease('roast'); run(r, 13); r.fx.push({ k: 'say', who: 'Кривой Лёня', text: 'Не спешите, соберите всех, кого слышала в эфире.' }); run(r, 0.1); sent.length = 0; r.fx.push({ k: 'boom', x: 0, y: 0, z: 0, by: 'Вася', hits: 0 }); run(r, 3); assert.deepEqual(said(sent), []);
});
test('автобус № 7 доезжает от остановки у Убежища 67 до Солнечных Холмов', () => {
  const park = PARKING.find(p => p.type === 'bus')!, to = DRIVE_PLACES.find(p => p.id === 'hills')!, { r, sent, k, p: [v] } = room(); run(r, 0.2); const b = k.body!, c = r.garage.cars.find((c: any) => c.type === 'bus');
  put(v, park.x + 3, park.z); b.teleport(park.x + 4, park.z + 1); pushOut(v.s, WORLD.boxes, 0.35); pushOut(b.s, WORLD.boxes, 0.35); k.chat(v, 'Клод, отвези нас: в пригород', true); run(r, 4); assert.equal(c.seats[0], 'klod'); c.seats[1] = v.id;
  let t = 0; while (b.order.k === 'drive' && t < 200) { run(r, 1); t++; } assert.ok(Math.hypot(c.s.x - to.x, c.s.z - to.z) < 18, `стоит ${c.s.x.toFixed()},${c.s.z.toFixed()} через ${t} с: ${said(sent)}`); assert.ok(c.hp > c.def.hp * 0.6, `${c.hp}`);
});

// «Пять»: Клод не игрок, и ответ на ладонь искали только среди игроков — ладонь игрока висела все 7 секунд
test('«пять»: Клод подходит и хлопает сам; напарнику рядом уступает; просят «дай пять» — держит ладонь', () => {
  const run = (r: any, s: number) => { for (let i = 0; i < s * 30; i++) r.update(); }, a = room(), [p] = a.p; run(a.r, 0.2); const b = a.k.body!; Object.assign(p.s, { x: 1015, z: 5, y: 0, vx: 0, vz: 0 }); Object.assign(b.s, { x: 1020, z: 5, y: 0 }); b.order = { k: 'follow', id: p.id }; run(a.r, 0.2);
  a.r.emotes.on(p, { e: 'five' }); let ok = false; for (let i = 0; i < 7 * 30 && !ok; i++) { a.r.update(); ok = a.r.emotes.of(p.id)?.e === 'clap' && b.pose === 'clap'; } assert.ok(ok, 'Клод не ответил'); assert.ok(Math.abs(Math.hypot(b.s.x - p.s.x, b.s.z - p.s.z) - FIVE.gap) < 0.1); run(a.r, 1.5); assert.equal(b.pose, ''); assert.ok(!a.r.emotes.of(p.id));
  assert.deepEqual(rules('дай пять', { me: 'p', look: '', foe: '', down: '', plan: false, names: [], stims: 1 }).do, [{ act: 'emote', item: 'five' }]);
  assert.equal(a.k.act(p, { act: 'emote', item: 'five' }), ''); run(a.r, 0.5); assert.equal(b.pose, 'five'); { const t = a.r.now() + 2000; a.r.now = () => t; } a.r.emotes.on(p, { e: 'five' }); assert.equal(a.r.emotes.of(p.id)?.e, 'clap'); run(a.r, 1.5); assert.equal(b.pose, ''); assert.equal(b.order.k, 'follow');
  const d = room(['Вася', 'Маша']), [v, m] = d.p; run(d.r, 0.2); const k = d.k.body!; Object.assign(v.s, { x: 1015, z: 5, y: 0 }); Object.assign(m.s, { x: 1016.8, z: 5, y: 0 }); Object.assign(k.s, { x: 1013, z: 5, y: 0 }); d.r.emotes.on(v, { e: 'five' }); run(d.r, 1); assert.equal(d.r.emotes.of(v.id)?.e, 'five', 'ждёт напарницу'); d.r.emotes.on(m, { e: 'five' }); assert.equal(d.r.emotes.of(m.id)?.e, 'clap'); run(d.r, 1); assert.notEqual(k.pose, 'clap');
});
