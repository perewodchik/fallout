// Глава «Голос Пустоши» у радиовышки «Волна»: канистра → генератор → три волны гулей → лампа на мачте → кассета Веры № 4 → (после эфира L10) её ответ.
// Всё состояние — флаги миссии volna_*, поэтому глава продолжается после загрузки; текущая оборона при загрузке начинается заново.
import { ENEMIES, ES, PS, S, VERA_VOICES, VOLNA, levelAt, setVolna, type Interactable } from '@db/shared';
import type { Mission } from '../Mission.ts';
import type { Player, WorldRoom } from '../WorldRoom.ts';

const DT = 1 / 30, TAG = 'volna_wave';
export class Volna {
  /** секунд с начала обороны; −1 — не идёт */ private t = -1; private wave = 0; private slow = 0;
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  private set(k: string) { this.f[k] = true; this.m.sync(); this.r.saveAll(); }

  use(p: Player, it: Interactable): string {
    const f = this.f;
    if (this.early && (it.id === 'volna_gen' || it.id === 'volna_fuel')) return 'Чужое хозяйство. Сначала узнайте в Ржавом Броде, зачем вам эта вышка';
    if (it.id === 'volna_gen' && !f.volna_can) return 'Бак сухой. Солярка есть в брошенной машине к юго-востоку от вышки';
    if (it.id === 'volna_ladder' || it.id === 'volna_down') { this.m.travel(p, it); return ''; }
    p.use = { id: it.id, t: 0, hold: it.hold, how: it.name }; return '';
  }
  complete(p: Player, id: string) {
    const f = this.f;
    if (id === 'volna_fuel' && !f.volna_can) { this.m.say(p.name, 'Полная канистра. Пахнет старым миром.'); this.set('volna_can'); }
    if (id === 'volna_gen' && !f.volna_power) { f.volna_asked = true; this.m.say('Кривой Лёня', 'Заревел! Родной мой! Так… всё, услышали. К мешкам, быстро!'); this.set('volna_power'); this.start(); }
    if (id === 'volna_bulb') this.lamp(p);
    if (id === 'volna_bed') this.m.say(p.name, 'Сложенный плед, кружка с присохшим чаем. На стене карандашом по дням: четырнадцать чёрточек и стрелка на север.');
  }
  private start() { this.t = 0; this.wave = 0; }
  private spawn(n: number, k: number) {
    const [, scale] = this.r.scale(), count = Math.max(2, Math.round(n * scale));
    for (let i = 0; i < count; i++) { const [x, z] = VOLNA.from[(i + k * 2) % VOLNA.from.length]; const e = this.r.spawnAt(ENEMIES.ghoul, x + (i % 3) * 1.6, z + (i % 2) * 1.6); e.tag = TAG; e.state = ES.Chase; e.alert = 60; }
  }
  update() {
    const f = this.f; setVolna(!!f.volna_open, !!f.volna_lamp);
    if ((this.slow += DT) >= 1) {
      this.slow = 0;
      if (f.volna_tape && !f.volna_answer && this.r.legends.get('l10_ending')) { this.set('volna_answer'); this.m.say('Кривой Лёня', 'Ребята, бросайте всё и возвращайтесь в студию. Нам ответили.'); }
    }
    if (!f.volna_power || f.volna_open || this.m.stage !== S.hub) return;
    const near = [...this.r.players.values()].some(p => p.state !== PS.Dead && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - VOLNA.mast[0], p.s.z - VOLNA.mast[1]) < 60);
    if (this.t < 0) { if (near) this.start(); return; }
    if (!near) return;   // ушли — орда ждёт возвращения
    this.t += DT; const w = VOLNA.waves[this.wave];
    if (w && this.t >= w.at) { this.spawn(w.n, this.wave); this.m.say('Кривой Лёня', ['Идут с юга и с запада! Вижу, как трава качается!', 'Вторая волна! Эти бегают, предупреждаю!', 'Последние! И самые музыкальные!'][this.wave]); this.wave++; }
    if (this.wave < VOLNA.waves.length || this.t < VOLNA.waves[2].at + 3) return;
    if (this.r.enemies.some(e => e.tag === TAG && e.state !== ES.Dead)) return;
    this.t = -1; this.r.giveXp(200, 'Вышка отбита'); this.m.say('Кривой Лёня', 'Тихо… Тихо! Вы их всех! Заходите, я разбираю баррикаду.'); this.set('volna_open'); setVolna(true);
  }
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
    if (f.volna_tape) return 'tape';
    if (f.volna_air) return 'air';
    if (f.volna_lamp) return 'climb';
    if (f.volna_open) return 'lamp';
    if (f.volna_power) return 'fight';
    return f.volna_can && f.volna_asked ? 'fuel' : 'start';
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
