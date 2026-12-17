// Глава «Голос Пустоши» у радиовышки «Волна»: канистра → генератор → гули идут на музыку, их уводят на танцплощадку (или убивают)
// → лампа на мачте → кассета Веры № 4 → (после эфира L10) её ответ. Ход главы — флаги миссии volna_*, счёт гулей — флаги долины
// volna_total/penned/killed, volna_music, volna_gate. Поэтому после загрузки толпа ровно та, что осталась.
import { EFIR_NEED, nextVoice, ENEMIES, ES, PS, S, VERA_VOICES, VOLNA, VOLNA_HEAR, VOLNA_PEN, VOLNA_SPEAKERS, efirVoices, inVolnaPen, levelAt, setVolna, volnaCrowd, type Interactable } from '@db/shared';
import type { Mission } from '../Mission.ts';
import type { Enemy, Player, Target, WorldRoom } from '../WorldRoom.ts';

const DT = 1 / 30, CROWD = 'volna_crowd', FANS = 'volna_fans';
/** Ближе этого танцующий гуль всё-таки бросится; застрявший столько секунд — вернётся к динамику */
const NOTICE = 2.2, STUCK = 20;
export interface Step { x: number; z: number; still: number; side: number; sideT: number }
export class Volna {
  private slow = 0; private steps = new Map<number, Step>(); private from = 0;
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  private set(k: string) { this.f[k] = true; this.m.sync(); this.r.saveAll(); }
  get crowd() { return volnaCrowd(this.r.legends.flags); }
  private alive(tag: string) { return this.r.enemies.filter(e => e.tag === tag && e.state !== ES.Dead); }

  use(p: Player, it: Interactable): string {
    const f = this.f;
    if (this.early && (it.id === 'volna_gen' || it.id === 'volna_fuel')) return 'Чужое хозяйство. Сначала узнайте в Ржавом Броде, зачем вам эта вышка';
    if (it.id === 'volna_gen' && !f.volna_can) return 'Бак сухой. Солярка есть в брошенной машине к юго-востоку от вышки';
    if (it.id.startsWith('volna_spk_') && it.id.slice(10) === this.crowd.music) return 'Этот динамик уже играет';
    if (it.id === 'volna_ladder' || it.id === 'volna_down') { this.m.travel(p, it); return ''; }
    p.use = { id: it.id, t: 0, hold: it.hold, how: it.name }; return '';
  }
  complete(p: Player, id: string) {
    const f = this.f;
    if (id === 'volna_fuel' && !f.volna_can) { this.m.say(p.name, 'Полная канистра. Пахнет старым миром.'); this.set('volna_can'); }
    if (id === 'volna_gen' && !f.volna_power) { f.volna_asked = true; this.m.say('Кривой Лёня', 'Заревел! Родной мой! Динамик у студии играет, и они уже топчутся. Подойдите к окну, дам лампу для мачты.'); this.set('volna_power'); this.start(); }
    if (id.startsWith('volna_spk_') && f.volna_power) this.music(id.slice(10));
    if (id === 'volna_gate' && f.volna_power) this.gate(p);
    if (id === 'volna_bulb') this.lamp(p);
    if (id === 'volna_bed') this.m.say(p.name, 'Сложенный плед, кружка с присохшим чаем. На стене карандашом по дням: четырнадцать чёрточек и стрелка на север.');
  }

  // ——— гули и музыка ———
  /** Ток пошёл: кто бродил у вышки, тот и танцует, остальные выходят из-за холмов */
  private start() {
    const total = Math.max(5, Math.min(14, Math.round(VOLNA.crowd * this.r.scale()[1])));
    for (const e of this.alive('wild:volna').slice(0, total)) e.tag = CROWD;
    this.r.legends.setMany({ volna_total: total, volna_penned: 0, volna_killed: 0, volna_music: 'road', volna_gate: false });
  }
  private music(id: string) {
    const s = VOLNA_SPEAKERS.find(o => o.id === id); if (!s || this.crowd.music === id) return;
    this.r.legends.set('volna_music', id);
    if (this.f.volna_open) return;
    const far = this.alive(CROWD).filter(e => Math.hypot(e.x - s.x, e.z - s.z) > VOLNA_HEAR).length;
    this.m.say('Кривой Лёня', far && id === 'pen' ? 'Не все слышат, далековато! Сначала соберите их у мачты, средним динамиком.' : id === 'mast' ? 'Играет у мачты! Пошли, пошли… Теперь танцплощадка, рубильник у сетки.' : id === 'pen' ? 'Площадка играет! Отойдите от ворот, пусть заходят. Потом рычаг.' : 'Опять у студии? Ладно, я не против публики.');
  }
  private gate(p: Player) {
    const shut = !this.crowd.shut, [gx, gz] = VOLNA_PEN.gate;
    if (shut && [...this.r.players.values()].some(o => Math.abs(o.s.x - gx) < 0.7 && Math.abs(o.s.z - gz) < VOLNA_PEN.gw / 2 + 0.4)) { this.r.fx.push({ k: 'deny', id: 'volna_gate', text: 'Кто-то стоит в воротах' }); return; }
    this.r.legends.set('volna_gate', shut); this.walls();
    if (!shut || this.f.volna_open) return;
    const c = this.crowd, inside = this.alive(CROWD).filter(e => inVolnaPen(e.x, e.z) || Math.hypot(e.x - gx, e.z - gz) < 1);
    if (!inside.length) { this.m.say(p.name, 'Закрыл. Только внутри никого.'); return; }
    for (const e of inside) { e.tag = FANS; e.state = ES.Idle; e.target = ''; e.alert = 0; if (e.x > VOLNA_PEN.x1 - 0.6) e.x = VOLNA_PEN.x1 - 0.8; }
    this.r.legends.set('volna_penned', c.penned + inside.length); this.r.giveXp(40 * inside.length, 'Публика на танцплощадке');
    const left = this.crowd.left; if (left) this.m.say('Кривой Лёня', `Есть, закрыли! Осталось снаружи: ${left}. Откроете ворота — эти не уйдут, у них любимая песня.`);
  }
  onKilled(e: Enemy) {
    this.steps.delete(e.id); const c = this.crowd;
    if (e.tag === CROWD) this.r.legends.set('volna_killed', c.killed + 1);
    if (e.tag === FANS) this.r.legends.setMany({ volna_penned: Math.max(0, c.penned - 1), volna_killed: c.killed + 1 });
  }
  /** Ход гуля у вышки; false — дерётся как обычный гуль */
  dance(e: Enemy, targets: Target[]): boolean {
    const fan = e.tag === FANS, s = VOLNA_SPEAKERS.find(o => o.id === (fan ? 'pen' : this.crowd.music))!;
    if (!fan && e.alert > 0) { this.steps.delete(e.id); return false; }
    if (!fan && targets.some(t => Math.hypot(t.s.x - e.x, t.s.z - e.z) < NOTICE && Math.abs(t.s.y) < 1.2)) { e.alert = 4; return false; }
    // каждому своё место перед динамиком; на площадке — в стороне от сетки
    const a = e.id * 2.4, d = 1.5 + (e.id % 4) * 0.7; let tx = s.x + Math.sin(a) * d, tz = s.z + Math.cos(a) * d;
    if (s.id === 'pen') { tx = s.x + 1.2 + (e.id * 1.7) % 5.2; tz = VOLNA_PEN.z0 + 1 + (e.id * 2.3) % 7; }
    if (Math.hypot(s.x - e.x, s.z - e.z) > VOLNA_HEAR && !fan) { if (e.wp) [tx, tz] = e.wp; } else e.wp = [tx, tz];
    const left = Math.hypot(tx - e.x, tz - e.z); e.target = '';
    let st = this.steps.get(e.id); if (!st) this.steps.set(e.id, st = { x: e.x, z: e.z, still: 0, side: e.id % 2 ? 1 : -1, sideT: 0 });
    if (left < 0.7) { e.state = ES.Idle; e.yaw = Math.atan2(s.x - e.x, s.z - e.z); st.still = 0; return true; }
    if (Math.hypot(e.x - st.x, e.z - st.z) > 0.5) { st.x = e.x; st.z = e.z; st.still = 0; } else st.still += DT;
    const wait = s.id === 'pen' && this.crowd.shut && !fan;   // у закрытых ворот ждут, это не «застрял»
    if (st.still > STUCK && !wait) { [e.x, e.z] = e.wp = [tx, tz]; st.still = 0; e.hist = []; return true; }
    if (wait && Math.hypot(e.x - VOLNA_PEN.gate[0], e.z - VOLNA_PEN.gate[1]) < 2.5) { e.state = ES.Idle; return true; }
    this.stride(e, st, tx, tz, 0.75); return true;
  }
  /** Шаг к точке; упёрся — обходит боком */
  stride(e: Enemy, st: Step, tx: number, tz: number, k: number) {
    if (st.sideT > 0) st.sideT -= DT; else if (st.still > 0.6) { st.sideT = 1.1; st.side = -st.side; }
    const [wx, wz] = this.r.waypoint(e, tx, tz), dx = wx - e.x, dz = wz - e.z, l = Math.hypot(dx, dz) || 1;
    const gx = st.sideT > 0 ? e.x + (dx * 0.3 - dz * st.side) / l * 2 : wx, gz = st.sideT > 0 ? e.z + (dz * 0.3 + dx * st.side) / l * 2 : wz;
    this.r.moveEnemy(e, gx, gz, e.def.speed * k); e.yaw = Math.atan2(gx - e.x, gz - e.z); e.state = ES.Chase;
  }
  private walls() { setVolna(!!this.f.volna_open, !!this.f.volna_lamp, !!this.r.legends.flags.volna_gate); }

  update() {
    const f = this.f; this.walls();
    if ((this.slow += DT) < 1) return; this.slow = 0;
    if (f.volna_tape && !f.volna_answer && this.r.legends.get('l10_ending')) { this.set('volna_answer'); this.m.say('Кривой Лёня', 'Ребята, бросайте всё и возвращайтесь в студию. Нам ответили.'); }
    if (!f.volna_power || this.m.stage !== S.hub) return;
    if (!f.volna_open && !this.crowd.total) this.start();   // старое сохранение посреди обороны: сразу толпа
    const near = [...this.r.players.values()].some(p => p.state !== PS.Dead && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - VOLNA.mast[0], p.s.z - VOLNA.mast[1]) < 60); if (!near) return;
    const c = this.crowd, fans = this.alive(FANS).length, loose = this.alive(CROWD).length;
    for (let i = fans; i < c.penned; i++) this.put(FANS, VOLNA_PEN.x0 + 1.6 + (i * 1.9) % 6.4, VOLNA_PEN.z0 + 1.2 + (i * 2.3) % 6.8);
    if (f.volna_open) return;
    for (let i = loose; i < c.left; i++) { const n = this.from++, [x, z] = VOLNA.from[n % VOLNA.from.length]; this.put(CROWD, x + (n % 3) * 1.4, z + (n % 2) * 1.4); }
    if (c.left > 0) return;
    this.r.giveXp(200, 'Вышка свободна');
    if (!c.killed) { this.r.giveXp(150, 'Никто не пострадал'); this.set('volna_twist'); this.m.say('Кривой Лёня', 'Все целы, и вы, и они! Моя аудитория. Учитесь танцевать «Гулий твист»: клавиша H, ноги сами вспомнят.'); }
    else this.m.say('Кривой Лёня', c.penned ? 'Под окнами пусто! Кто остался, тот танцует. Заходите, я разбираю баррикаду.' : 'Тихо… Тихо! Вы их всех. Заходите, я разбираю баррикаду.');
    this.set('volna_open'); this.walls();
  }
  private put(tag: string, x: number, z: number) { const e = this.r.spawnAt(ENEMIES.ghoul, x, z); e.tag = tag; e.state = ES.Chase; const s = VOLNA_SPEAKERS.find(o => o.id === (tag === FANS ? 'pen' : this.crowd.music))!; e.wp = [s.x + (e.id % 3) - 1 + (s.id === 'pen' ? 3 : 1.5), s.z + (e.id % 5) * 0.6 - 1.2]; }

  /** Наверху мачты: старую лампу — вон, новую — в гнездо */
  private lamp(p: Player) {
    if (this.f.volna_air) return;
    this.r.giveXp(100, 'Передатчик «Волны»'); this.m.say(p.name, 'Лампа встала на место. Отсюда видно и Брод, и Холмы, и купол далеко на юге.'); this.m.say('Кривой Лёня', 'Говорит Волна Пустоши! Слышите меня, Элеватор? Гора? Кто-нибудь?.. Есть! Есть сигнал!'); this.set('volna_air');
  }
  /** О вышке ещё не узнали в Ржавом Броде: глава не началась */
  private get early() { return this.m.stage < S.hub && !this.f.volna_power; }
  startNode() {
    const f = this.f; if (this.early) return 'early';
    if (f.volna_answer && !f.volna_reply) return 'answer';
    if (f.volna_reply) return 'after';
    if (f.volna_tape) {
      const found = efirVoices(this.r.legends.tapes.found, f).length;
      if (this.r.legends.mednogorsk.efir.live) return 'onair';
      if (found >= EFIR_NEED) return 'tapes_ready';
      if (found > 0) return 'tapes_some';
      return 'tape';
    }
    if (f.volna_power && !f.volna_lamp) return 'lamp';   // лампу отдаёт через окно сразу, как пошёл ток
    if (f.volna_power && !f.volna_open) return 'fight';
    if (f.volna_air) return 'air';
    if (f.volna_open) return 'open';
    return f.volna_can && f.volna_asked ? 'fuel' : 'start';
  }
  /** Реплики, где Лёня считает голоса: кто уже записан и где ближайший */
  textOf(node: string): string | undefined {
    if (node !== 'tapes_some' && node !== 'where') return undefined;
    const have = efirVoices(this.r.legends.tapes.found, this.f), n = nextVoice(this.r.legends.tapes.found, this.f, VOLNA.studio[0], VOLNA.studio[1]);
    const near = n ? ` Ближе всего: ${n.name}.` : '';
    if (node === 'where') return `Плёнка лежит там, где её хозяин жил или работал: в столе, в шкафчике, в магнитофоне.${near} Четырёх голосов хватит.`;
    return `Дело идёт! Уже есть: ${have.map(v => v.who.split(',')[0]).join(', ')}. Наберём четыре, и можно сводить.${near}`;
  }
  dialogEnd(end: string) {
    const f = this.f, all = [...this.r.players.values()];
    if (end === 'volna_job' && !f.volna_asked) this.set('volna_asked');
    if (end === 'volna_lamp' && !f.volna_lamp) this.set('volna_lamp');
    if (end === 'volna_tape' && !f.volna_tape) {
      for (const p of all) this.r.give(p, { tape4: 1, vinyl_twist: 1, caps: 250 }, 'студия «Волны»');
      this.r.giveXp(600, 'Голос Пустоши'); this.set('volna_tape');
    }
    if (end.startsWith('volna_voice_') && !f[end]) {   // живые голоса для Веры
      this.r.giveXp(60, 'Голос для эфира'); this.set(end); const n = VERA_VOICES.filter(v => f[`volna_voice_${v}`]).length;
      if (n < VERA_VOICES.length) this.m.say('Кривой Лёня', `Записал! Живых голосов: ${n} из ${VERA_VOICES.length}.`);
      else { for (const p of all) this.r.give(p, { caps: 200, honey: 1, stim: 1 }, 'от всей долины'); this.r.giveXp(300, 'Хор долины'); this.m.say('Кривой Лёня', 'Все четверо! Я послушал подряд и сижу, молчу. А я, между прочим, диджей.'); }
    }
    if (end === 'volna_reply' && !f.volna_reply) { this.r.giveXp(400, 'Вера жива'); this.m.say('Кривой Лёня', 'Слышали? «Долина, я вас слышу». Я это теперь вместо заставки ставить буду.'); this.set('volna_reply'); }
  }
}
