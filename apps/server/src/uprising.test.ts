// Z09 «Сто первый»: мешки, Устав, мирные ворота и бой у турникетов — одному и вдвоём, провал и загрузка
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ES, PLATEAU_X0, UPRISING_DWELLERS } from '@db/shared';
import { at, go, offers, quest, room, run, said, talk, until, use, type O } from './cityTest.ts';

const skill = (p: any, id: string) => { p.profile = { ...p.profile, up: { ...(p.profile.up ?? {}), [id]: 100 } }; };
const heard = (n = 1) => { const o = room(n); talk(o, 'zf_ada', ['Что случилось с хлебом', 'Понятно']); return o; };
const over = (o: O, path: string) => { run(o, 1); assert.ok(o.m.flags.z09_done); assert.equal(o.leg.get('slum_uprising'), path); assert.ok(quest(o, 'z09')?.done); assert.ok(!o.m.flags.z09_walk && !o.m.flags.z09_march && !o.m.flags.z09_fight); assert.ok(UPRISING_DWELLERS.some(d => d.show === `z09_${path}`), 'след в городе'); };
const posts = (o: O) => o.r.enemies.filter((e: any) => e.tag === 'z09_post' && e.state !== ES.Dead);
const beat = (o: O) => { for (const e of posts(o)) o.r.damageEnemy(o.a, e, 9999, 'торс', false); run(o, 0.3); };

for (const n of [1, 2]) test(`Z09: накормить — четыре мешка с заднего двора, ${n === 2 ? 'вдвоём за раз' : 'в два захода'}`, () => {
  const o = heard(n); talk(o, 'zf_water', ['ограбил караван']); skill(o.a, 'Красноречие'); talk(o, 'zf_ilya', ['караванным хлебом', 'Голодный должник']); assert.equal(quest(o, 'z09')?.step, 'sacks');
  use(o, 'zs_flour'); use(o, 'zs_flour'); assert.equal(o.a.inv.union_flour, 2); use(o, 'zs_flour'); assert.equal(o.a.inv.union_flour, 2, 'третий не унести'); assert.ok(!offers(o, 'zf_ada', 'Мука у нас'));
  if (n === 2) { use(o, 'zs_flour', 0.3, o.b); use(o, 'zs_flour', 0.3, o.b); } else { o.a.inv.union_flour = 0; use(o, 'zs_flour'); use(o, 'zs_flour'); talk(o, 'zf_ada', ['Мука у нас']); assert.ok(!o.m.flags.z09_done && (run(o, 1), said(o, 'из 4')), 'потерянные мешки не считаются'); o.a.inv.union_flour = 4; }
  assert.equal(quest(o, 'z09')?.step, 'flour'); talk(o, 'zf_ada', ['Мука у нас']); over(o, 'fed'); assert.ok(!o.a.inv.union_flour); if (n === 2) assert.ok(o.b.inv.caps >= 120);
  o.a.hp = 50; talk(o, 'zs_cook', ['Дайте одну']); assert.ok(o.a.hp > 60);
});
test('Z09: Ада и Устав — Старшина слушает у Арки; две оговорки закрывают разговор до завтра', () => {
  const o = heard(); talk(o, 'zf_ada', ['Как остановить', 'Идём к Старшине']); assert.ok(o.m.flags.z09_walk && !o.m.flags.z09_done);
  talk(o, 'zn_starsh', ['правило шесть', 'Не сорить']); assert.ok(offers(o, 'zn_starsh', 'Устав Выставки')); talk(o, 'zn_starsh', ['Устав Выставки', 'для всех граждан', 'нет денег']); assert.ok(o.m.flags.z09_shut && !offers(o, 'zn_starsh', 'Устав Выставки')); run(o, 1);
  o.r.worldDay++; run(o, 1); talk(o, 'zn_starsh', ['Устав Выставки', 'для всех граждан', 'слово «билет»', 'Днём, с девяти']); over(o, 'leader_ada');
});
for (const n of [1, 2]) test(`Z09: повести — счёт, пулемёт, две линии постовых, игроков: ${n}`, () => {
  const o = heard(n); talk(o, 'zf_gvozd', ['Мы с вами']); assert.ok(o.m.flags.z09_march && !o.m.flags.z09_done); use(o, 'zs_gun', 0.3, o.b ?? o.a); assert.ok(o.m.flags.z09_gun_off);
  talk(o, 'zs_gvozd', ['Начинаем']); assert.equal(quest(o, 'z09')?.step, 'fight'); assert.equal(posts(o).length, 3 + n); assert.ok(posts(o).every((e: any) => e.passive), 'пока считает — не бьют'); at(o.a, PLATEAU_X0, 130); o.a.hp = o.a.maxHp = 1e5; if (o.b) { at(o.b, PLATEAU_X0, 131); o.b.hp = o.b.maxHp = 1e5; }
  run(o, 13); assert.ok(posts(o).some((e: any) => !e.passive)); assert.ok(o.r.enemies.find((e: any) => e.tag === 'z09_gun').passive, 'пулемёт молчит'); beat(o); assert.equal(posts(o).length, 2 + n, 'караул с флангов'); beat(o); over(o, 'leader_gvozd'); assert.ok(o.m.flags.z09_blood);
});
test('Z09: ворота открыли без боя — словом, пока Гвоздь ждёт; отбой возвращает всех', () => {
  const o = heard(); talk(o, 'zf_gvozd', ['Мы с вами']); talk(o, 'zs_gvozd', ['Отбой']); assert.ok(!o.m.flags.z09_march); talk(o, 'zf_gvozd', ['Мы с вами']); skill(o.a, 'Красноречие'); talk(o, 'zn_starsh', ['а вас пятеро', 'двенадцать крышек']); over(o, 'leader_gvozd'); assert.ok(o.m.flags.z09_quiet && !o.m.flags.z09_blood);
});
test('Z09: отряд лёг — бой с начала; мир, загруженный посреди боя, ждёт у Арки', () => {
  const o = heard(); talk(o, 'zf_gvozd', ['Мы с вами']); talk(o, 'zs_gvozd', ['Начинаем']); run(o, 1); o.m.resetStage(); run(o, 1); assert.ok(!o.m.flags.z09_fight && o.m.flags.z09_march && !o.m.flags.z09_done); assert.equal(posts(o).length, 0);
  o.m.flags.z09_fight = true; run(o, 1); assert.ok(!o.m.flags.z09_fight); assert.ok(until(o, 1, () => { go(o.a, 'talk_zs_gvozd'); return true; })); talk(o, 'zs_gvozd', ['Начинаем']); assert.ok(o.m.flags.z09_fight);
});
