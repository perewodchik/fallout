// Город «Прогресс» без окон (решение Р2): кассиры и меняла меняют жетоны разговором, окон города не открывается, разговоры без тупиков
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WorldRoom } from './WorldRoom.ts';
import { DEFAULT_LOOK, DEFAULT_PROFILE, DIALOGS, EXPO_DIALOGS, INTERACT, PROGRESS_DIALOGS, PROGRESS_FOLK, S, SERVER_HZ, hallAt, optionOpen, sideQuests } from '@db/shared';

function room() {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any, own: any[] = []; r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  r.onJoin({ sessionId: 'A', send: (t: string, m: any) => own.push([t, m]) }, { name: 'A', look: DEFAULT_LOOK, profile: DEFAULT_PROFILE });
  return { r, a: r.players.get('A'), m: r.mission, own };
}
const talk = (o: ReturnType<typeof room>, npc: string, picks: string[]) => {
  const it = INTERACT.find(i => i.id === `talk_${npc}`)!; assert.ok(it, npc); o.a.s = { ...o.a.s, x: it.x, z: it.z }; o.m.startUse(o.a, it.id); assert.ok(o.m.dlg, `не говорит ${npc}`);
  for (const t of picks) { const l = DIALOGS[npc][o.m.dlg.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, `${o.m.dlg.node}: ${t}`); o.m.choose(o.a, i); }
  if (DIALOGS[npc][o.m.dlg.node].end) o.m.endDialog(); else o.m.dropDialog();
};

test('кассы «Прогресса»: жетоны покупают и сдают разговором, меняла дороже, без крышек — отказ; окно не открывается', () => {
  const o = room(), a = o.a;
  a.inv.caps = 500; talk(o, 'zh_cash_cosmos', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 25); assert.equal(a.inv.caps, 400);
  talk(o, 'zp_sber', ['100 жетонов']); assert.equal(a.inv.zavtra_chip, 125); assert.equal(a.inv.caps ?? 0, 0);
  talk(o, 'zh_cash_slots', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 125, 'без крышек не продают'); assert.equal(o.m.dlg, null);
  talk(o, 'zp_menyala', ['Сдать все']); assert.ok(!a.inv.zavtra_chip); assert.equal(a.inv.caps, 125 * 3, 'меняла берёт по три');
  talk(o, 'zp_menyala', ['25 жетонов']); assert.equal(a.inv.zavtra_chip, 25); assert.equal(a.inv.caps, 375 - 125, 'и продаёт по пять');
  assert.ok(!o.own.some(([t]) => t === 'panel'), 'ни одного окна');
});

test('разговоры КПП и города: у каждой реплики есть выход, все переходы ведут в существующие узлы', () => {
  for (const [id, tree] of Object.entries({ ...EXPO_DIALOGS, ...PROGRESS_DIALOGS })) for (const [k, n] of Object.entries(tree)) {
    assert.ok(n.end || n.options?.length, `${id}.${k}: тупик`);
    for (const q of n.options ?? []) { assert.ok(tree[q.ok], `${id}.${k}→${q.ok}`); if (q.pay) assert.ok(tree.broke, `${id}: платят, а на «нет денег» ответа нет`); }
    if (k !== 'start' && n.options?.length) assert.ok(n.options.some(q => !q.needFlag), `${id}.${k}: выход только по флагу`);
  }
});

const run = (o: ReturnType<typeof room>, sec: number) => { for (let i = 0; i < sec * SERVER_HZ; i++) o.r.update(); };
const use = (o: ReturnType<typeof room>, id: string, sec = 4) => { const it = INTERACT.find(i => i.id === id)!; assert.ok(it, id); o.a.s = { ...o.a.s, x: it.x, z: it.z, vx: 0, vz: 0 }; o.m.startUse(o.a, id); run(o, sec); };
const quest = (o: ReturnType<typeof room>, id: string) => sideQuests({ flags: o.m.flags }).find(q => q.id === id);
const toKostya = (o: ReturnType<typeof room>) => { talk(o, 'zh_lida', ['Что у вас', 'Мы найдём']); assert.ok(o.m.flags.z10_job); assert.equal(quest(o, 'z10')?.step, 'clinic'); };

test('Z10 «Подземный цех»: Лида → доктор → лифт → старшина по Правилу 12 → снова Лида; без дела лифт закрыт', () => {
  const o = room();
  use(o, 'zavtra_p_clinic'); assert.equal(hallAt(o.a.s.x)?.id, 'clinic');
  use(o, 'zh_flift_down'); assert.equal(hallAt(o.a.s.x)?.id, 'clinic', 'без дела грузовой лифт не едет');
  toKostya(o);
  talk(o, 'zh_smolina', ['Лида Воронец ищет']); assert.ok(o.m.flags.z10_rule12); assert.equal(quest(o, 'z10')?.step, 'tseh'); assert.equal(quest(o, 'z10')?.ways?.length, 3);
  use(o, 'zh_flift_down'); assert.equal(hallAt(o.a.s.x)?.id, 'tseh');
  talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Правило двенадцать']); assert.ok(o.m.flags.z10_rule && o.m.flags.z10_home); assert.equal(quest(o, 'z10')?.step, 'back');
  const caps = o.a.inv.caps ?? 0; talk(o, 'zh_lida', ['Костя свободен']); assert.equal(o.a.inv.caps, caps + 40); assert.ok(quest(o, 'z10')?.done);
});

test('Z10: выкуп за 300 крышек (без денег — отказ) и рубильник', () => {
  const o = room(); toKostya(o); o.a.inv.caps = 100;
  talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Отдать триста']); assert.ok(!o.m.flags.z10_home, 'за сто не отпускают');
  o.a.inv.caps = 300; talk(o, 'zh_gluhar', ['Нам нужен Костя', 'Отдать триста']); assert.ok(o.m.flags.z10_buy && o.m.flags.z10_home); assert.ok(!o.a.inv.caps);
  const b = room(); toKostya(b); use(b, 'zq_breaker'); assert.ok(b.m.flags.z10_riot && b.m.flags.z10_home); assert.match(quest(b, 'z10')!.goal, /Лиде/);
});

test('Z13 «Голос настоящего Лучинского»: лестница по коду 9:47, квартира, диктофон, письма Галине — у всех в квартире', () => {
  const o = room();
  assert.equal(quest(o, 'z13'), undefined, 'до признания Директора задания нет');
  o.m.flags.m11_key = true; use(o, 'zh_up_sun'); assert.equal(hallAt(o.a.s.x)?.id, 'sun');
  use(o, 'zh_up_58'); assert.equal(hallAt(o.a.s.x)?.id, 'sun', 'без кода дверь закрыта');
  o.m.flags.m11_947 = true; assert.equal(quest(o, 'z13')?.step, 'stairs');
  use(o, 'zh_up_58'); assert.equal(hallAt(o.a.s.x)?.id, 'apt58'); run(o, 1); assert.ok(o.m.flags.z13_in);
  use(o, 'zq_recorder', 25); assert.ok(o.m.flags.z13_heard);
  use(o, 'zq_letters'); assert.equal(o.a.inv.galina_letters, 1); assert.ok(quest(o, 'z13')?.done);
  // Директор узнаёт почерк: строка появляется только с письмами, после разговора — флаг и запись в журнале
  const d = INTERACT.find(i => i.id === 'zh_director')!; o.a.s = { ...o.a.s, x: d.x, z: d.z }; o.m.startUse(o.a, d.id); assert.ok(o.m.dlg, 'Директор не говорит');
  for (const t of ['письма Галине', 'держите слово']) { const l = DIALOGS.zh_director[o.m.dlg.node].options!, i = l.findIndex(q => q.text.includes(t)); assert.ok(i >= 0, t); o.m.choose(o.a, i); }
  o.m.endDialog(); assert.ok(o.m.flags.z13_dir); assert.ok(quest(o, 'z13')?.log?.some((l: string) => l.includes('почерк')));
  use(o, 'zh_out_58'); assert.equal(hallAt(o.a.s.x)?.id, 'sun');
});

test('Р11: прачка Люба говорит о Лиде Воронец только пока идёт Z10; у жителей разговоры без тупиков и со своим именем', () => {
  const o = PROGRESS_DIALOGS.zf_laundress.start.options!.find(q => q.ok === 'lida')!, has = (...f: string[]) => (x: string) => f.includes(x);
  assert.ok(!optionOpen(o, has()), 'до Z10 о Лиде не спрашивают');
  assert.ok(optionOpen(o, has('z10_job')), 'Лида попросила найти Костю — прачка расскажет');
  assert.ok(!optionOpen(o, has('z10_job', 'z10_home')), 'Костя дома — вопроса нет');
  for (const f of PROGRESS_FOLK) {
    const d = PROGRESS_DIALOGS[f.id]; assert.ok(d?.start, f.id);
    for (const [k, n] of Object.entries(d)) { assert.equal(n.who, f.name, `${f.id}.${k}`); assert.ok(n.end || n.options?.some(q => !q.needFlag), `${f.id}.${k} без выхода`); }
  }
});
