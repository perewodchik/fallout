// Глава 2 на сервере: M02 «Первый свет» (дом №17, засада рейдеров) и M04 «Брод по колено» (ворота, расспросы о Вере, услуги).
// Данные — packages/shared/src/chapter2.ts; документы — docs/missions/m02-first-light.md, m04-rustford.md. Машин нет (M6).
import { S, ENEMIES, ES, PS, SURF_SPAWN, RAIDER_SPAWNS, GHOUL_DEN, REWARD_M02, REWARD_M04, REWARD_SERVICE, LEAK, DLG_STARTS, KLOD, HILLS,
  setGateOpen, setRustDoors, RUST_ROOMS, RUST_DOOR, rustDoorAt, type Interactable, VOLNA_TOWER_POS } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { valueOf } from './Mission.ts';

const GATE: [number, number] = [500, -59];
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
    m.say('Лиза', m.lisa ? 'Небо… Оно не кончается. Я думала, потолок просто очень высокий.' : 'Небо. Настоящее.');
    m.say('Радио', 'На браслете поймалась станция — клавиша N.');
  }
  enter(n: number) {
    const r = this.room, [, countK] = r.scale();
    if (n === S.raiders) {
      const k = Math.min(RAIDER_SPAWNS.length, Math.max(3, Math.round(6 * countK)));
      for (const [x, z, id] of RAIDER_SPAWNS.slice(0, k)) { const e = r.spawnAt(ENEMIES[id], x, z); e.tag = 'ambush'; e.state = ES.Chase; e.alert = 30; }
    }
    if (n >= S.gate) setGateOpen(!!this.m.flags.gate);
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
      m.say('Лиза', 'Они… стреляли в нас просто так. Пустошь, да?');
      m.setStage(S.ford);
    }
    if (m.stage === S.hub && !m.flags.volnaSeen && alive.some(p => Math.hypot(p.s.x - VOLNA_TOWER_POS.x, p.s.z - VOLNA_TOWER_POS.z) < 16)) { m.flags.volnaSeen = true; m.sync(); r.giveXp(100, 'Радиовышка «Волна»'); }
    if (m.stage === S.ford && alive.some(p => Math.hypot(p.s.x - GATE[0], p.s.z - GATE[1]) < 14)) {
      m.say('Стражник Брода', 'Эй, в синем! Ближе — и медленно.');
      m.setStage(S.gate);
    }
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
    const r = this.room;
    if (r.players.size === 1) return it.id === 'leak_b';
    const other = it.id === 'leak_a' ? 'leak_b' : 'leak_a';
    return [...r.players.values()].some(o => o !== p && o.use?.id === other);
  }
  method(p: Player, it: Interactable): { hold: number; how: string } | string | null {
    if (!it.id.startsWith('leak')) return null;
    if (this.room.players.size > 1) return { hold: LEAK.coopHold, how: it.id === 'leak_a' ? 'Держит заплату' : 'Варит шов' };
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
      m.setStage(S.raiders);
      return true;
    }
    if (it.id.startsWith('leak')) {
      if (m.flags.mayorDone) return true;
      m.flags.mayorDone = true;
      for (const o of r.players.values()) if (o.use?.id.startsWith('leak')) o.use = null;
      this.service('Мэр Ковыль', 'Не течёт! Первый раз за год. Поднимайтесь ко мне — я обещал рассказать о Вере.');
      return true;
    }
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
  startNode(npc: string): string { if (npc === 'klod' && this.room.players.size > KLOD.maxPlayers) return 'crowd'; for (const [f, node] of DLG_STARTS[npc] ?? []) if (this.m.flags[f]) return node; return 'start'; }
  /** Конец разговора главы 2; true — обработан */
  endDialog(npc: string, node: string, end: string, speaker: Player | undefined): boolean {
    const m = this.m, r = this.room;
    if (node === 'paid' && !m.flags.veraInfo) { this.veraFound(); return true; }
    switch (end) {
      case 'gate': m.flags.gate = true; setGateOpen(true); r.giveXp(50, 'Ворота Брода'); m.setStage(S.ask); return true;
      case 'klod_join': m.flags.klodMet = true; m.sync(); r.giveXp(40, 'Клод в отряде'); r.klod?.meet(speaker); return true;
      case 'sheriff_job': m.flags.sheriffJob = true; this.spawnDen(); m.sync(); return true;
      case 'mayor_job': m.flags.mayorJob = true; m.sync(); return true;
      case 'barman_job': m.flags.barJob = true; m.sync(); return true;
      case 'valet_done':
        m.flags.valetDone = true;
        if (speaker) r.give(speaker, { caps: 30 }, 'Валет');
        this.service('Бармен Сёма', 'Валет отдал всем выигрыш?! Ну вы даёте. Подходите к стойке — поговорим о Вере.');
        return true;
    }
    return npc in DLG_STARTS;
  }
  /** Оплата реплики крышками: у говорящего. false — не хватает */
  pay(p: Player, n: number): boolean { if ((p.inv.caps ?? 0) < n) return false; this.room.take(p, 'caps', n); return true; }

  onEnemyKilled(e: Enemy) {
    const m = this.m;
    if (e.tag === 'den' && !m.flags.sheriffDone && !this.room.enemies.some(o => o.tag === 'den' && o.state !== ES.Dead)) {
      m.flags.sheriffDone = true;
      this.service('Шериф Колт', 'Слышал стрельбу под опорой — тихо стало. Заходите, расскажу про вашу Веру.');
    }
  }
}
