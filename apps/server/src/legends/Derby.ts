// «Яма» у «Колеса»: дерби на выбивание. Рейдеры ездят по той же физике, что игроки (carStep), и бьют тем же бортом.
// Место, числа и разговор — packages/shared/src/legends/derby.ts
import { BUKSA, CARS, DERBY, DERBY_PAY, ENEMIES, ES, PIT, PS, RIG_SPOTS, SERVER_HZ, carSpeed, carState, carStep, inPit, levelAt, ramDamage, rigCount, type CarState } from '@db/shared';
import type { Mission } from '../Mission.ts';
import type { Enemy, WorldRoom } from '../WorldRoom.ts';
import type { Car } from '../Garage.ts';

const DT = 1 / SERVER_HZ, TAG = 'derby_rig', BU = 'Букса';
interface Rig { e: Enemy; s: CarState; hp: number; /** секунд ещё сдаёт назад */ back: number; /** в какую сторону при этом крутит */ side: number; /** секунд стоит на месте */ stuck: number; /** отъезжает для разгона: куда и сколько секунд */ away: number; to: [number, number]; /** не бить чаще раза в 0,8 с */ hitT: number }
export class Derby {
  private phase: 'off' | 'wait' | 'count' | 'fight' = 'off'; private t = 0; private out = 0; private rigs: Rig[] = []; private said = 0; private day = -1; private slow = 0;
  constructor(private m: Mission, private r: WorldRoom) {}
  private get f() { return this.m.flags; }
  /** Машины отряда в яме: на ходу и с водителем */
  private crew(): Car[] { return this.r.garage.cars.filter(c => !c.gone && !c.fuse && inPit(c.s.x, c.s.z) && c.seats.some(id => { const p = this.r.players.get(id); return p && !p.offline && p.state === PS.Ok; })); }
  private left() { return this.rigs.filter(q => q.e.state !== ES.Dead); }
  private count() { this.r.legends.set('derby_left', this.phase === 'fight' ? this.left().length : 0); this.m.sync(); }
  /** Удары в яме слабее для кузова: иначе машина отряда кончается раньше второго соперника */
  soft(c: Car) { return this.phase === 'fight' && inPit(c.s.x, c.s.z, -2) ? 0.35 : 1; }
  bodies() { return this.rigs.map((q, i) => ({ id: -70 - i, x: q.s.x, y: q.s.y, z: q.s.z, yaw: q.s.yaw, def: CARS.sand, v: Math.hypot(q.s.vx, q.s.vz) })); }

  dialogEnd(end: string) {
    if (end !== 'derby_go' || this.phase !== 'off' || !this.f.wheel_ally || this.f.kingDead) return;
    this.phase = 'wait'; this.t = DERBY.wait; this.f.derby_hail = this.f.derby_on = true; this.count(); this.r.saveAll();
  }
  /** Конец заезда: соперники уезжают, сгоревшие остаются догорать, пока их не уберёт игра */
  private stop(text?: string) {
    this.r.enemies = this.r.enemies.filter(e => e.tag !== TAG || e.state === ES.Dead); this.rigs = []; this.phase = 'off'; delete this.f.derby_on; this.count(); this.r.saveAll(); if (text) this.m.say(BU, text);
  }
  foesLost() { if (this.phase === 'off' && !this.f.derby_on) return; this.rigs = []; this.phase = 'off'; delete this.f.derby_on; this.count(); }

  private begin() {
    const n = rigCount([...this.r.players.values()].filter(p => !p.offline).length);
    this.rigs = RIG_SPOTS.slice(0, n).map(([x, z, yaw], i): Rig => { const e = this.r.spawnAt(ENEMIES.derby_buggy, x, z); e.tag = TAG; e.yaw = yaw + Math.PI; return { e, s: carState(x, z, yaw), hp: e.hp, back: 0, side: i % 2 ? 1 : -1, stuck: 0, away: 0, to: [x, z], hitT: 0 }; });
    this.phase = 'count'; this.t = DERBY.count; this.m.say(BU, 'Въезд закрыт! На счёт «три»… Раз! Два!');
  }
  private win() {
    const first = !this.f.derby_done, paid = first || this.day !== this.r.worldDay; this.day = this.r.worldDay; this.f.derby_done = true;
    if (paid) this.r.reward(first ? DERBY_PAY.first : DERBY_PAY.again, 'Яма'); this.r.giveXp(first ? DERBY_PAY.xp : DERBY_PAY.xpAgain, 'Победа в Яме');
    this.stop(first ? 'Встали все! Все, кроме синих! Деньги каждому, железо тоже. Король велел передать, что он бы вас объехал. Не верьте.' : paid ? 'Опять последние на ходу. Забирайте призовые.' : 'Опять вы. Призовые завтра, слава сразу.');
  }

  update() {
    if (this.phase === 'off') {
      if ((this.slow += DT) < 0.5) return; this.slow = 0; const f = this.f; if (f.derby_on) { delete f.derby_on; this.count(); }   // мир загружен посреди заезда
      if (!f.wheel_ally || f.kingDead || f.derby_hail) return;
      if ([...this.r.players.values()].some(p => p.state === PS.Ok && levelAt(p.s.x) === 4 && Math.hypot(p.s.x - BUKSA[0], p.s.z - BUKSA[1]) < 26)) { f.derby_hail = true; this.m.say(BU, 'Эй, свои! Да, вы, на колёсах или без! Идите сюда, в Яме некомплект.'); this.m.sync(); this.r.saveAll(); }
      return;
    }
    if (this.f.kingDead) { this.stop(); return; }
    this.t -= DT; const crew = this.crew();
    if (this.phase === 'wait') { if (crew.some(c => inPit(c.s.x, c.s.z, 4))) this.begin(); else if (this.t <= 0) this.stop('Полторы минуты прошли. Въезд закрываю, у парней бензин стынет.'); return; }
    if (this.phase === 'count') { if (this.t <= 0) { this.phase = 'fight'; this.t = DERBY.fight; this.out = 0; this.said = this.rigs.length; this.count(); this.m.say(BU, 'Три! Бей их!'); this.r.fx.push({ k: 'ding', n: 'thin' }); } return; }
    for (const q of this.rigs) if (q.e.state !== ES.Dead) this.drive(q, crew);
    const n = this.left().length; if (n !== this.said) { this.said = n; this.count(); if (n) this.m.say(BU, n === 1 ? 'Последний! Дожимайте!' : 'Один встал! Горит красиво!'); }
    if (!n) { this.win(); return; }
    this.out = crew.length ? 0 : this.out + DT;
    if (this.out > DERBY.out) this.stop('Всё, синие встали. Машину на стоянке новую найдёте, а злость приносите с собой.'); else if (this.t <= 0) this.stop('Время! Ничья — это когда все проиграли. Приходите ещё.');
  }

  /** За рулём соперника: разогнаться, ударить, отъехать, снова. Упёрся — сдаёт назад */
  private drive(q: Rig, crew: Car[]) {
    const s = q.s, e = q.e, gone = e.hp < q.hp - 1; q.hitT -= DT; q.away -= DT; q.back -= DT;
    let c: Car | null = null, d = 1e9; for (const o of crew) { const k = Math.hypot(o.s.x - s.x, o.s.z - s.z); if (k < d) { d = k; c = o; } }
    // машину протаранили: её отбрасывает от того, кто бил
    if (gone) { q.hp = e.hp; if (c && d < 6) { const k = Math.min(6, 2 + Math.hypot(c.s.vx, c.s.vz) * 0.5); s.vx += (s.x - c.s.x) / (d || 1) * k; s.vz += (s.z - c.s.z) / (d || 1) * k; } }
    const to: [number, number] = q.away > 0 || !c ? q.to : [c.s.x + c.s.vx * Math.min(0.8, d / 14), c.s.z + c.s.vz * Math.min(0.8, d / 14)];
    const [tx, tz] = [Math.max(PIT.x0 + 4, Math.min(PIT.x1 - 4, to[0])), Math.max(PIT.z0 + 4, Math.min(PIT.z1 - 4, to[1]))];
    let a = Math.atan2(-(tx - s.x), -(tz - s.z)) - s.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
    if (Math.abs(carSpeed(s)) < 1 && q.back <= 0) { if ((q.stuck += DT) > 0.7) { q.stuck = 0; q.back = 1.1; q.side = a > 0 ? 1 : -1; } } else q.stuck = 0;
    const inp = q.back > 0 ? { mx: q.side, mz: 1, jump: false, sprint: false } : { mx: Math.max(-1, Math.min(1, -a * 2.2)), mz: Math.abs(a) > 1.9 && Math.abs(carSpeed(s)) > 7 ? 0.4 : -0.85, jump: false, sprint: false };
    const cars = this.r.garage.cars.filter(o => !o.gone), blobs = [...cars.flatMap(o => this.r.garage.shape(o)), ...this.rigs.filter(o => o !== q).flatMap(o => this.r.garage.shape({ s: o.s, def: CARS.sand }))], hit = { hit: 0, land: 0, blob: 0 };
    let n = s; for (let i = 0; i < 2; i++) n = carStep(n, inp, DT / 2, CARS.sand, blobs, hit); q.s = n;
    if (!inPit(n.x, n.z, 1.2)) { n.x = Math.max(PIT.x0 + 1.2, Math.min(PIT.x1 - 1.2, n.x)); n.z = Math.max(PIT.z0 + 1.2, Math.min(PIT.z1 - 1.2, n.z)); n.vx *= 0.5; n.vz *= 0.5; }   // в проём въезда не выезжает
    if (c && hit.blob > 3 && d < 5.5 && q.hitT <= 0) {
      q.hitT = 0.8; this.r.garage.hurt(c, ramDamage(hit.blob) * 1.1 * this.r.garage.care(c)); c.s.vx += s.vx * 0.45; c.s.vz += s.vz * 0.45; this.r.fx.push({ k: 'car', id: c.id, by: c.driver, what: 'crash', v: Math.round(hit.blob) });
      const far = RIG_SPOTS.map(p => [p[0] + 4, p[1]] as [number, number]).concat([[335, 52], [335, 72]]).sort((u, v) => Math.hypot(v[0] - n.x, v[1] - n.z) - Math.hypot(u[0] - n.x, u[1] - n.z)); q.away = 1.8; q.back = 0.7; q.to = far[Math.floor(Math.random() * 3)];
    }
    e.x = n.x; e.z = n.z; e.yaw = n.yaw + Math.PI; e.state = ES.Chase;
  }
  /** Соперниками правит Derby.update, общий мозг врагов их не трогает */
  step(e: Enemy) { return e.tag === TAG; }
}
