// Награда за задание — каждому игроку в сети (docs/STYLE.md, раздел 11). Одно правило — WorldRoom.reward().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { WorldRoom } from './WorldRoom.ts';
import { CHIP_ITEM_ID, DEFAULT_LOOK, DEFAULT_PROFILE, S } from '@db/shared';

function room(names = ['A', 'B']) {
  WorldRoom.saveDir = null; WorldRoom.noEnemies = true; WorldRoom.arena = false; WorldRoom.startStage = S.hub;
  const r = new WorldRoom() as any;
  r.broadcast = () => {}; r.setSimulationInterval = () => {}; r.setPatchRate = () => {}; r.onMessage = () => {}; r.onCreate();
  const ps = names.map(id => { r.onJoin({ sessionId: id, send: () => {} }, { name: id, look: DEFAULT_LOOK, profile: DEFAULT_PROFILE, heroId: '' }); const p = r.players.get(id); p.inv = {}; return p; });
  return { r, ps, m: r.mission };
}
const end = (m: any, npc: string, e: string, sp: any) => { if (!m.ch2.endDialog(npc, '', e, sp)) m.towns.endDialog(npc, e, sp); };

test('награда за разговорное задание приходит обоим, а не тому, кто говорил', () => {
  const cases: [string, string, string, number][] = [
    ['agafya', 'senka_reward', 'caps', 120], ['gayka', 'king_bounty', 'caps', 200], ['ulka', 'hutor_send_honey', 'caps', 50],
    ['agafya', 'hutor_deliver', 'caps', 80], ['voron', 'order_join', 'caps', 80], ['sheriff', 'ford_thanks', 'caps', 60],
    ['x', 'z10_paid', 'caps', 40], ['x', 'z03_law', CHIP_ITEM_ID, 300], ['x', 'z05_nina', CHIP_ITEM_ID, 400],
    ['x', 'z07_done_con', CHIP_ITEM_ID, 750], ['x', 'z08_closed', CHIP_ITEM_ID, 300],
  ];
  for (const [npc, e, item, n] of cases) {
    const { m, ps: [a, b] } = room(); end(m, npc, e, a);
    assert.equal(a.inv[item], n, `${e}: говоривший`); assert.equal(b.inv[item], n, `${e}: напарник`);
    end(m, npc, e, b);
    assert.equal(a.inv[item], n, `${e}: второй раз не платят`); assert.equal(b.inv[item], n, `${e}: второй раз не платят`);
  }
});

test('ключ не двоится: крышки деда Архипа обоим, ключ — тому, кто говорил; один — всё ему', () => {
  const { m, ps: [a, b] } = room(); end(m, 'ded', 'water_done', b);
  assert.deepEqual([a.inv.caps, a.inv.ded_key, b.inv.caps, b.inv.ded_key], [40, undefined, 40, 1]);
  const solo = room(['A']); end(solo.m, 'ded', 'water_done', solo.ps[0]);
  assert.deepEqual([solo.ps[0].inv.caps, solo.ps[0].inv.ded_key], [40, 1]);
});

test('говоривший вышел — награда всё равно приходит, вещь в одном экземпляре у оставшегося', () => {
  const { r, ps: [a, b] } = room(); r.players.delete('A'); r.reward({ caps: 10 }, 'тест', a, { ded_key: 1 });
  assert.deepEqual([b.inv.caps, b.inv.ded_key, a.inv.caps], [10, 1, undefined]);
});

test('деньги одному игроку — только торговля, добыча, ставки, взятки и подённая работа', () => {
  // Новая строка здесь — повод спросить себя: это награда за задание? Тогда reward().
  const PERSONAL = ['def.name', "'путник'", "'колодец'", "'связной Ордена'", 'Пыль (взятка)', "'Картограф Евсей'", ', who)', "'Ося Каплун'", 'Сейф склада призов',
    'Теплица: полив', 'Зерновой лифт', 'Менялы Горы Мусора', 'Подпольный печатный станок', 'Взятка на КПП', '}, from)', 'Меняла на Толкучке', 'Взятка крыла Пик', 'Прежняя ставка снята', 'Ипподром 189', 'Чёт-Нечет', 'Однорукий бандит', 'чёт-нечет', 'Выигрыш по ставке'];
  const dir = new URL('.', import.meta.url), bad: string[] = [];
  for (const sub of ['', 'legends/', 'vaults/']) for (const f of readdirSync(new URL(sub || '.', dir)).filter(x => x.endsWith('.ts') && !x.includes('.test.')))
    readFileSync(new URL(sub + f, dir), 'utf8').split('\n').forEach((l, i) => {
      if (/\b(give|giveItems|giveVaultItems)\(\w+, \{[^}]*(caps|CHIP_ITEM_ID|union_bond|v189_chips)/.test(l) && !PERSONAL.some(w => l.includes(w))) bad.push(`${sub}${f}:${i + 1}`);
    });
  assert.deepEqual(bad, []);
});
