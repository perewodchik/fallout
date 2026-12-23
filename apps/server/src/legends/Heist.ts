// Z11 «Ограбление „Космоса“»: охрана ходит вокруг ракеты, люк вскрывают в три приёма, Вета уводит всех к сцене, потом надо уйти с добычей.
// Числа и маршрут — packages/shared/src/legends/capers.ts. Награда и последствия — ProgressQuests.loot
import { ENEMIES, ES, HALLS, HEIST, HEIST_HATCH, HEIST_ROUTE, HEIST_STAGE, PS, hallAt, skillValue, type Interactable } from '@db/shared';
import type { Enemy, Player, WorldRoom } from '../WorldRoom.ts';
import type { Mission } from '../Mission.ts';

const DT = 1 / 30, CX = HALLS.cosmos.cx, HALL: [number, number, number] = [CX, 0, 30], TAG = 'z11_guard', GUARD = 'Охрана «Сияния»', VETA = 'Вета Звонарёва';
interface Watch { i: number; dir: 1 | -1; stop: number; chat: number; tired: number }
export class Heist {
  constructor(private m: Mission, private room: WorldRoom, private done: (clean: boolean) => void) {}
  private get f() { return this.m.flags; }
  private queue: [number, string, string][] = []; private watch = new Map<number, Watch>();
  private susp = 0; private songEnd = 0; private lootAt = 0; private loud = false; private hint = 0; private said = 0;
  private flag(...ids: string[]) { let n = 0; for (const id of ids) if (!this.f[id]) { this.f[id] = true; n++; } if (n) this.m.sync(); return n > 0; }
  private unflag(...ids: string[]) { let n = 0; for (const id of ids) if (this.f[id]) { this.f[id] = false; n++; } if (n) this.m.sync(); }
  private later(dt: number, who: string, text: string) { this.queue.push([this.m.t + dt, who, text]); }
  private say(who: string, text: string) { this.room.fx.push({ k: 'say', who, text, near: HALL }); }
  private guards() { return this.room.enemies.filter(e => e.tag === TAG && e.state !== ES.Dead); }
  private inside() { return [...this.room.players.values()].filter(p => p.state !== PS.Dead && !p.ride && hallAt(p.s.x)?.id === 'cosmos'); }
  get ringing() { return this.loud; }
  get stage() { return [1, 2].filter(i => this.f[`z11_crack${i}`]).length; }
  /** Видит ли охранник человека у люка: дальность, угол и ракета между ними */
  private sees(e: Enemy, p: Player): boolean {
    const dx = p.s.x - e.x, dz = p.s.z - e.z, d = Math.hypot(dx, dz); if (d > (p.crouch ? HEIST.hide : HEIST.see)) return false;
    if ((dx * Math.sin(e.yaw) + dz * Math.cos(e.yaw)) / Math.max(0.1, d) < HEIST.cone) return false;
    const u = Math.max(0, Math.min(1, ((CX - e.x) * dx + (0 - e.z) * dz) / Math.max(0.01, d * d))); return Math.hypot(e.x + dx * u - CX, e.z + dz * u) > 2.35;
  }

  update() {
    const t = this.m.t, f = this.f;
    for (let i = this.queue.length - 1; i >= 0; i--) { const [at, who, text] = this.queue[i]; if (t < at) continue; this.queue.splice(i, 1); this.say(who, text); }
    if (!f.z11_heard || f.z11_done) { if (this.watch.size) this.clear(); return; }
    const all = this.inside();
    if (f.z11_loot && !this.lootAt) { this.unflag('z11_loot', 'z11_crack1', 'z11_crack2'); return; }   // мир загружен посреди ухода: люк снова закрыт
    if (f.z11_loot) {
      const left = ![...this.room.players.values()].some(p => hallAt(p.s.x)?.id === 'cosmos' && p.state !== PS.Dead && (!p.ride || !p.ride.done));
      if (left) { const clean = !this.loud; this.clear(); this.unflag('z11_loot'); this.lootAt = 0; this.done(clean); return; }
      if (!this.loud && t - this.lootAt > HEIST.quiet) { this.say(GUARD, 'Люк! Люк открыт! Перекрыть двери!'); this.alarm(); }
      else if (!this.loud && this.said < 1 && t - this.lootAt > HEIST.quiet - 25) { this.said = 1; this.say(GUARD, 'Слышь, пойду гляну ракету. Что-то сквозит.'); }
    }
    if (!all.length) { if (this.watch.size && !f.z11_loot) this.clear(); return; }
    if (!this.watch.size && !this.guards().length) for (const k of [0, 1]) { const [x, z] = HEIST_ROUTE[k * 2], e = this.room.spawnAt({ ...ENEMIES.guard, name: GUARD }, CX + x, z, { passive: true }); e.tag = TAG; this.watch.set(e.id, { i: k * 2, dir: k ? -1 : 1, stop: 0, chat: 0, tired: 0 }); }
    if (this.loud) return;
    // взгляд: подозрителен тот, кто возится у люка или уходит с добычей мимо охраны вплотную
    let seen = false; const song = t < this.songEnd;   // под куплет все смотрят на сцену
    for (const e of this.guards()) { if (e.hp < e.maxHp) { this.alarm(); return; } if (song) continue; if ((this.watch.get(e.id)?.chat ?? 0) > 0) continue;
      for (const p of all) if (Math.hypot(p.s.x - CX - HEIST_HATCH[0], p.s.z - HEIST_HATCH[1]) < HEIST.near && (p.use?.id === 'zq_tank' || p.crouch || f.z11_loot || this.stage > 0) && this.sees(e, p)) { seen = true; const w = this.watch.get(e.id); if (w) w.stop = 0.6; e.yaw = Math.atan2(p.s.x - e.x, p.s.z - e.z); } }
    const was = this.susp; this.susp = Math.max(0, Math.min(1, this.susp + (seen ? DT * 0.5 : -DT * 0.22)));
    if (was < 0.3 && this.susp >= 0.3 && t > this.hint) { this.hint = t + 6; this.say(GUARD, ['Эй, у ракеты! Экспонат руками не трогать!', 'Показалось? Там кто-то есть.', 'Гражданин, отойдите от люка.'][Math.floor(t) % 3]); this.room.fx.push({ k: 'deny', id: 'zq_tank', text: 'Охранник смотрит на вас. Уйдите за ракету или отвлеките его' }); }
    if (this.susp >= 1) { this.say(GUARD, 'Стоять! Бак вскрывают!'); this.alarm(); }
  }
  /** Ход охранника (WorldRoom.updateEnemies). true — сцена ведёт его сама */
  step(e: Enemy): boolean {
    const w = this.watch.get(e.id); if (!w || this.loud || this.f.z11_done) return false;
    e.passive = true; const t = this.m.t, all = this.inside();
    if (w.tired > 0) w.tired -= DT; if (w.stop > 0) { w.stop -= DT; e.state = ES.Idle; return true; }
    if (t < this.songEnd) { const [x, z] = HEIST_STAGE[w.dir > 0 ? 0 : 1]; if (this.walk(e, CX + x, z, 1.5)) { e.state = ES.Idle; e.yaw = Math.PI; } return true; }
    // напарник заговорил с охранником: встал перед ним, сам у люка не возится
    if (w.chat > 0) { w.chat -= DT; const p = all.find(q => Math.hypot(q.s.x - e.x, q.s.z - e.z) < 2.6); if (!p || w.chat <= 0) { w.chat = 0; w.tired = 14; } else { e.yaw = Math.atan2(p.s.x - e.x, p.s.z - e.z); e.state = ES.Idle; } return true; }
    if (w.tired <= 0) { const p = all.find(q => q.use?.id !== 'zq_tank' && !q.crouch && Math.hypot(q.s.x - e.x, q.s.z - e.z) < 1.9 && Math.hypot(q.s.vx, q.s.vz) < 0.6);
      if (p) { w.chat = HEIST.chat; this.say(p.name, ['Не подскажете, где тут меняют крышки?', 'А ракета настоящая? А летала?', 'Мне сказали, вы тут самый главный.'][Math.floor(t) % 3]); this.later(1.6, GUARD, ['Касса у входа, гражданин. Вон там. Нет, левее.', 'Настоящая. Не летала. Проходите.', 'Кто сказал? …Ну, в эту смену да.'][Math.floor(t) % 3]); return true; } }
    const [x, z] = HEIST_ROUTE[w.i]; if (this.walk(e, CX + x, z, HEIST.speed)) { w.i = (w.i + w.dir + HEIST_ROUTE.length) % HEIST_ROUTE.length; w.stop = 1.2; } return true;
  }
  private walk(e: Enemy, x: number, z: number, v: number): boolean {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < 0.25) return true;
    const s = Math.min(d, v * DT); e.x += dx / d * s; e.z += dz / d * s; e.state = ES.Chase; let a = Math.atan2(dx, dz) - e.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); e.yaw += Math.max(-4 * DT, Math.min(4 * DT, a)); return false;
  }
  private alarm() {
    if (this.loud) return; this.loud = true; this.room.legends.set('cosmos_alarm', true); this.songEnd = 0;
    for (const e of this.guards()) { e.passive = false; e.alert = 90; }
    const n = 1 + this.room.players.size; for (let i = 0; i < n; i++) { const e = this.room.spawnAt({ ...ENEMIES.guard, name: GUARD }, CX - 2 + i * 1.8, 13); e.tag = TAG; e.alert = 90; }
    this.later(1.5, 'Скарлетт «Сияние»', this.f.z11_loot ? 'Моя казна! Кто принесёт их обратно, тому неделя за счёт заведения!' : 'К ракете! Живо! Кто пропустит, завтра моет автоматы!');
  }
  private clear() { this.room.enemies = this.room.enemies.filter(e => e.tag !== TAG || e.state === ES.Dead); this.watch.clear(); this.susp = 0; this.songEnd = 0; if (this.loud) { this.loud = false; this.room.legends.set('cosmos_alarm', ''); } this.said = 0; }
  /** Отряд лёг: добыча осталась в зале, замок сменили — люк вскрывать заново */
  foesLost() { this.clear(); if (this.lootAt || this.f.z11_loot || this.stage) { this.lootAt = 0; this.unflag('z11_loot', 'z11_crack1', 'z11_crack2'); } }

  use(p: Player, it: Interactable): boolean {
    const f = this.f; if (f.z11_done) return true;
    if (f.z11_loot) { this.room.fx.push({ k: 'deny', id: it.id, text: 'Бак пуст. Уходите: шахта, боковая дверь или парадный вход' }); return true; }
    if (!f.z11_key && !f.z11_pit) { this.later(0.5, 'Клод', 'Посреди зала к люку не подойти: охрана Синдиката смотрит на ракету. Нужен свой вход — боковая дверь или шахта снизу.'); return true; }
    const sci = skillValue(p.profile, 'Наука') >= 80 || [...this.room.players.values()].some(q => skillValue(q.profile, 'Наука') >= 80 && Math.hypot(q.s.x - p.s.x, q.s.z - p.s.z) < 5), cut = (p.inv.ladyga_cutter ?? 0) > 0;
    if (!sci && !cut) { this.later(0.5, 'Клод', 'Кодовый замок, старый, довоенный. Без Науки 80 не вскрыть. Или резать.'); return true; }
    if (f.z11_song && !f.z11_sung && !this.loud) { this.flag('z11_sung'); this.songEnd = this.m.t + HEIST.song; this.say(VETA, 'Последний куплет «Утра». Для тех, кто не дождался Открытия.'); this.later(3, GUARD, 'Тише. Она двадцать лет его не пела.'); }
    p.use = { id: it.id, t: 0, hold: sci ? HEIST.sci : HEIST.cut, how: sci ? 'Подобрать код' : 'Резать' }; return true;
  }
  complete(p: Player, how: string) {
    const f = this.f; if (f.z11_loot || f.z11_done) return; const cut = how === 'Резать', t = this.m.t;
    // резак слышно на весь зал, если его не заглушает песня
    if (cut && t > this.songEnd && !this.loud) { this.susp = Math.min(1, this.susp + 0.45); this.say(GUARD, 'Это что, трамвай?'); if (this.susp >= 1) this.alarm(); }
    const n = this.stage + 1;
    if (n < HEIST.stages) { this.flag(`z11_crack${n}`); this.say(p.name, cut ? ['Первая петля.', 'Вторая. Ещё чуть-чуть.'][n - 1] : ['Первая цифра девять. Ну конечно.', 'Девять, сорок… догадайтесь с одного раза.'][n - 1]); return; }
    if (cut) { const q = p.inv.ladyga_cutter ? p : [...this.room.players.values()].find(x => x.inv.ladyga_cutter); if (q) this.room.take(q, 'ladyga_cutter', 1); }
    this.flag('z11_loot'); this.lootAt = t; this.said = 0; this.later(1, 'Клод', this.loud ? 'Мешки у нас! Теперь ноги! Шахта у ракеты, дверь у бара!' : 'Стеллажи, золото, жетоны. Берём и уходим шагом. Бегом уходят только виноватые.');
  }
}
