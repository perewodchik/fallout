// Глава 2 на сервере: M02 «Первый свет» (дом №17, засада рейдеров) и M04 «Брод по колено» (ворота, расспросы о Вере, услуги).
// Данные — packages/shared/src/chapter2.ts; документы — docs/missions/m02-first-light.md, m04-rustford.md. Машин нет (M6).
import { S, ENEMIES, ES, PS, SURF_SPAWN, RAIDER_SPAWNS, GHOUL_DEN, REWARD_M02, REWARD_M04, REWARD_SERVICE, LEAK, DLG_STARTS, KLOD, HILLS,
  setGateOpen, fordGateOpen, FORD_GATE_IN, setRustDoors, RUST_ROOMS, RUST_DOOR, rustDoorAt, type Interactable, VOLNA_TOWER_POS } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { valueOf } from './Mission.ts';

const GATE: [number, number] = [500, -259];
export class Chapter2 {
  constructor(private m: Mission, private room: WorldRoom) {}

  /** Отряд выходит из пещеры: финал главы 1 → поверхность (кнопка «В ПУСТОШЬ» на экране итогов) */
  start() {
    const m = this.m, r = this.room;
    m.done = undefined; r.enemies = []; r.nades = []; r.drops = []; r.sendDrops();
    m.setStage(S.light);
    r.garage.reset();
    for (const p of r.players.values()) { m.teleport(p, SURF_SPAWN[p.slot % 4]); r.respawn(p); }
    if (m.lisa) m.lisa.reset(SURF_SPAWN[3][0] + 1.5, SURF_SPAWN[3][1]);
    if (m.lisa) m.say('Лиза', 'Небо… Оно не кончается. Я думала, потолок просто очень высокий.');
    m.say('Радио', 'На браслете поймалась станция — клавиша N.');
  }
  enter(n: number) {
    const r = this.room, [, countK] = r.scale();
    if (n === S.raiders) {
      const k = Math.min(RAIDER_SPAWNS.length, Math.max(3, Math.round(6 * countK)));
      for (const [x, z, id] of RAIDER_SPAWNS.slice(0, k)) { const e = r.spawnAt(ENEMIES[id], x, z); e.tag = 'ambush'; e.state = ES.Chase; e.alert = 30; }
    }
    if (n >= S.gate) setGateOpen(fordGateOpen(n, this.m.flags));
    if (this.m.flags.sheriffJob && !this.m.flags.sheriffDone && n >= S.ask) this.spawnDen();
  }
  spawnDen() {
    const r = this.room; if (r.enemies.some(e => e.tag === 'den' && e.state !== ES.Dead)) return;
    const [, countK] = r.scale();
    for (const [x, z] of GHOUL_DEN.slice(0, Math.max(3, Math.round(4 * countK)))) { const e = r.spawnAt(ENEMIES.ghoul, x, z); e.tag = 'den'; }
  }

  update() {
    const m = this.m, r = this.room;
    const alive = [...r.players.values()].filter(p => p.state === PS.Ok);
    if (!m.flags.hills && alive.some(p => Math.hypot(p.s.x - HILLS.gate[0], p.s.z - HILLS.gate[1]) < 9)) {
      m.flags.hills = true; m.say('Кузьмич', m.flags.klodMet ? 'Свои! Проходите.' : 'Стой! А, синие… Проходите. Марфа у костра, лавка напротив. В тринадцатый не стучите: там железный мыслитель, заговорит до смерти.'); m.sync();
    }
    if (m.stage === S.raiders && m.stageT > 2 && !r.enemies.some(e => e.tag === 'ambush' && e.state !== ES.Dead)) {
      for (const p of r.players.values()) r.give(p, { caps: REWARD_M02.caps }, 'рейдеры');
      r.giveXp(REWARD_M02.xp, 'Первый свет');
      if (m.lisa) m.say('Лиза', 'Они… стреляли в нас просто так. Пустошь, да?');
      m.setStage(S.ford);
    }
    if (m.stage === S.hub && !m.flags.volnaSeen && alive.some(p => Math.hypot(p.s.x - VOLNA_TOWER_POS.x, p.s.z - VOLNA_TOWER_POS.z) < 16)) { m.flags.volnaSeen = true; m.sync(); r.giveXp(100, 'Радиовышка «Волна»'); }
    if (m.stage === S.ford && alive.some(p => Math.hypot(p.s.x - GATE[0], p.s.z - GATE[1]) < 14)) {
      m.say('Стражник Брода', 'Эй, в синем! Ближе — и медленно.');
      m.setStage(S.gate);
    }
  }

  /** Ворота Брода по клавише действия. Изнутри открываются всегда — из хаба не запереться (баг #102);
   *  снаружи — только если стража уже пускала, иначе разговор со стражником. Закрыть — если в проёме никого */
  gate(p: Player, id: string) {
    const m = this.m, r = this.room, open = fordGateOpen(m.stage, m.flags), inside = id === 'fordgate_in';
    if (!open) {
      if (!inside && !m.flags.gate) { m.say('Стражник Брода', 'Ворота не трогать! Сначала поговори со мной.'); return; }
      if (!m.flags.gate) { m.flags.gate = true; if (m.stage >= S.ford && m.stage < S.ask) m.setStage(S.ask); }
      m.flags.gate_shut = false;
    } else {
      const near = (s: { x: number; z: number }) => Math.abs(s.x - FORD_GATE_IN[0]) < 6.4 && s.z > -264 && s.z < -261.2;
      if ([...r.players.values()].some(o => near(o.s)) || r.enemies.some(e => near(e))) { r.fx.push({ k: 'deny', id, text: 'Кто-то стоит в воротах' }); return; }
      m.flags.gate_shut = true;
    }
    setGateOpen(fordGateOpen(m.stage, m.flags)); r.fx.push({ k: 'used', id, by: p.id, how: '' }); m.sync();
  }
  /** Дверь каюты на барже: открыть, а закрыть — если в проёме никого */
  door(p: Player, id: string) {
    const d = RUST_ROOMS.find(o => o.id === id); if (!d) return; const m = this.m, r = this.room, k = `rd_${id}`, [x, z] = rustDoorAt(d), gap = RUST_DOOR.w / 2 + 0.4;
    const near = (s: { x: number; z: number }) => Math.abs(s.x - x) < gap && Math.abs(s.z - z) < gap;
    if (m.flags[k] && ([...r.players.values()].some(o => near(o.s)) || r.enemies.some(e => near(e)))) { r.fx.push({ k: 'deny', id: `rustdoor_${id}`, text: 'Кто-то стоит в проёме' }); return; }
    m.flags[k] = !m.flags[k]; setRustDoors(m.flags); r.fx.push({ k: 'used', id: `rustdoor_${id}`, by: p.id, how: '' }); m.sync();
  }
  /** Удержание E на точках главы 2: течь в барже — особые правила */
  holdOk(p: Player, it: Interactable): boolean {
    if (!it.id.startsWith('leak')) return true;
    const r = this.room, other = it.id === 'leak_a' ? 'leak_b' : 'leak_a'; if (r.klod?.body?.holds(other)) return true;
    if (r.players.size === 1) return it.id === 'leak_b' && !this.mate(p);
    return [...r.players.values()].some(o => o !== p && o.use?.id === other);
  }
  /** Клод рядом и может взяться за вторую половину работы */
  private mate(p: Player) { const b = this.room.klod?.body; return b && b.state === PS.Ok && Math.hypot(b.s.x - p.s.x, b.s.z - p.s.z) < 60 ? b : null; }
  method(p: Player, it: Interactable): { hold: number; how: string } | string | null {
    if (!it.id.startsWith('leak')) return null;
    const k = this.room.players.size === 1 ? this.mate(p) : null; if (k) k.help(p, it.id === 'leak_a' ? 'leak_b' : 'leak_a');
    if (this.room.players.size > 1 || k) return { hold: LEAK.coopHold, how: it.id === 'leak_a' ? 'Держит заплату' : 'Варит шов' };
    if (it.id === 'leak_a') return 'Одному заплату не удержать — варите шов (Ремонт 30)';
    const v = valueOf(p, 'Ремонт');
    return v >= LEAK.soloSkill ? { hold: LEAK.soloHold, how: `Ремонт ${v}: держит коленом и варит` } : `Одному: нужно Ремонт ${LEAK.soloSkill} (у ${p.name} — ${v})`;
  }
  complete(p: Player, it: Interactable): boolean {
    const m = this.m, r = this.room;
    if (it.id === 'tape2') {
      if (m.flags.tape2) return true;
      m.flags.tape2 = true;
      for (const o of r.players.values()) r.give(o, { tape2: 1 }, 'тайник Веры');
      m.say('Вера (кассета)', 'Если вы это слушаете — вы выбрались. Я иду в Ржавый Брод, на мост через Медянку. Если вы за мной — спросите обо мне на мосту. И… осторожнее с рейдерами, они слышат всё.');
      r.giveXp(60, 'Тайник Веры');
      m.towns.story.checkM08();
      m.setStage(S.raiders);
      return true;
    }
    if (it.id.startsWith('leak')) {
      if (m.flags.mayorDone) return true;
      m.flags.mayorDone = true;
      for (const o of r.players.values()) if (o.use?.id.startsWith('leak')) o.use = null;
      this.service('Мэр Ковыль', m.flags.veraInfo ? 'Не течёт! Первый раз за год. Поднимайтесь ко мне за крышками.' : 'Не течёт! Первый раз за год. Поднимайтесь ко мне — я обещал рассказать о Вере.');
      return true;
    }
    if (it.id === 'h17_gate') { m.say(p.name, 'Заперто изнутри. Провода от ворот уходят в дом — рубильник где-то там.'); return true; }
    if (it.id === 'h17_lever') { if (!m.flags.garage17) { m.flags.garage17 = true; setRustDoors(m.flags); m.say(p.name, 'За стеной загудело. Ворота гаража поднимаются.'); m.sync(); } return true; }
    if (it.id === 'hw_filter') { if (!m.flags.hw_got) { m.flags.hw_got = true; r.give(p, { water_filter: 1 }, 'под мойкой'); m.sync(); } return true; }
    if (it.id === 'hw_tank') { if (!m.flags.hw_fixed) { m.flags.hw_fixed = true; for (const o of r.players.values()) if (o.inv.water_filter) r.take(o, 'water_filter', 1); m.say(p.name, 'Фильтр встал. Осталось открыть вентиль внизу.'); m.sync(); } return true; }
    if (it.id === 'hw_valve') { if (!m.flags.hw_open) { m.flags.hw_open = true; m.say(p.name, 'Вода пошла. Прозрачная. Надо сказать деду Архипу.'); m.sync(); } return true; }
    if (it.id === 'hermit') { m.eco.hermit(p); return true; }
    return false;
  }
  /** Услуга выполнена — опыт отряду; за ответом о Вере — к тому, кто поручил */
  service(who: string, line: string) { this.room.giveXp(REWARD_SERVICE.xp, 'Услуга Броду'); this.m.say(who, line); this.m.sync(); }
  /** Ответ о Вере получен (любым путём): награда M04, хаб открыт */
  veraFound() {
    const m = this.m, r = this.room;
    if (m.flags.veraInfo) return;
    m.flags.veraInfo = true;
    for (const p of r.players.values()) r.give(p, { caps: REWARD_M04.caps }, 'Брод по колено');
    r.giveXp(REWARD_M04.xp, 'Брод по колено');
    m.setStage(S.hub);
  }
  /** С какого узла начинать разговор */
  startNode(npc: string): string { if (npc === 'klod' && this.room.players.size > KLOD.maxPlayers) return 'crowd'; for (const [f, node] of DLG_STARTS[npc] ?? []) if (this.m.flags[f]) return node === 'paid' && this.m.flags.veraInfo ? 'thanks' : node; return 'start'; }
  /** Конец разговора главы 2; true — обработан */
  endDialog(npc: string, node: string, end: string, speaker: Player | undefined): boolean {
    const m = this.m, r = this.room;
    // первым рассказал о Вере — это и была плата; сделали дело позже — платит крышками
    const paid = ({ sheriff: 'sheriffPaid', mayor: 'mayorPaid', barman: 'barPaid' } as Record<string, string>)[npc];
    if (node === 'paid' && paid) { m.flags[paid] = true; if (!m.flags.veraInfo) this.veraFound(); else m.sync(); return true; }
    if (end === 'ford_thanks' && paid) { if (!m.flags[paid]) { m.flags[paid] = true; if (speaker) r.give(speaker, { caps: 60 }, 'Дело для Брода'); m.sync(); } return true; }
    switch (end) {
      case 'gate': m.flags.gate = true; setGateOpen(true); r.giveXp(50, 'Ворота Брода'); m.setStage(S.ask); return true;
      case 'klod_join': m.flags.klodMet = true; m.sync(); r.giveXp(40, 'Клод в отряде'); r.klod?.meet(speaker); return true;
      case 'sheriff_job': m.flags.sheriffJob = true; this.spawnDen(); m.sync(); return true;
      case 'water_job': m.flags.hw_job = true; m.sync(); return true;
      case 'water_done': if (!m.flags.hw_done) { m.flags.hw_done = true; if (speaker) r.give(speaker, { ded_key: 1, caps: 40 }, 'Дед Архип'); r.giveXp(80, 'Чистая вода'); m.sync(); } return true;
      case 'mayor_job': m.flags.mayorJob = true; m.sync(); return true;
      case 'm06_start': m.towns.story.startM06(); return true;
      case 'barman_job': m.flags.barJob = true; m.sync(); return true;
      case 'valet_done':
        m.flags.valetDone = true;
        if (speaker) r.give(speaker, { caps: 30 }, 'Валет');
        this.service('Бармен Сёма', m.flags.veraInfo ? 'Валет отдал всем выигрыш?! Ну вы даёте. Подходите к стойке, рассчитаемся.' : 'Валет отдал всем выигрыш?! Ну вы даёте. Подходите к стойке — поговорим о Вере.');
        return true;
    }
    return npc in DLG_STARTS;
  }
  /** Оплата реплики крышками: у говорящего. false — не хватает */
  pay(p: Player, n: number): boolean { if ((p.inv.caps ?? 0) < n) return false; this.room.take(p, 'caps', n); return true; }

  onEnemyKilled(e: Enemy) {
    const m = this.m;
    const denLeft = e.tag === 'den' ? this.room.enemies.filter(o => o.tag === 'den' && o.state !== ES.Dead).length : 0;
    if (e.tag === 'den' && !m.flags.sheriffDone && denLeft) this.room.fx.push({ k: 'tally', text: `Логово под опорой: гулей осталось ${denLeft}` });
    if (e.tag === 'den' && !m.flags.sheriffDone && !denLeft) {
      m.flags.sheriffDone = true;
      this.service('Шериф Колт', m.flags.veraInfo ? 'Слышал стрельбу под опорой — тихо стало. Заходите за наградой.' : 'Слышал стрельбу под опорой — тихо стало. Заходите, расскажу про вашу Веру.');
    }
  }
}
