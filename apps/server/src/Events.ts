// Случайные события пустоши (M4): раз в 2–4 минуты, пока отряд на поверхности и вне Брода, где-то у шоссе впереди что-то происходит.
// Пешком (машины — M6). Документ — docs/systems/world-events.md
import { ENEMIES, ES, PS, ROAD, PATHS, RIVER, SURF, inHub, sheltered, placeAt, levelAt, terrainAt, INTERACT, S, EVENTS, type EventKind, type MsgEvent } from '@db/shared';

/** Дороги пустоши: шоссе и дороги к местам — по отрезкам */
const SEGS = [ROAD, ...PATHS].flatMap(path => path.slice(1).map((b, i) => [path[i], b] as [[number, number], [number, number]]));
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { valueOf } from './Mission.ts';

const DT = 1 / 30;
const GAP: [number, number] = [120, 240];
const LIFE = 150;                 // с — событие, до которого никто не дошёл, исчезает
const STORM = 60;

export class Events {
  ev: MsgEvent | null = null;
  next = 90;                      // первое событие — через полторы минуты на поверхности
  /** Порядок событий: перемешанная колода, без повторов подряд */
  deck: EventKind[] = [];
  constructor(private m: Mission, private room: WorldRoom) {}

  surfacePlayers() { return [...this.room.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4 && !inHub(p.s.x, p.s.z)); }
  near(p: Player, kind: EventKind) { const e = this.ev; return !!e && e.kind === kind && Math.hypot(p.s.x - e.x, p.s.z - e.z) < 3.2; }

  /** Точка у дороги в 25–55 м от игрока: не в реке, не в Броде и не в поселении */
  place(p: Player): [number, number] | null {
    for (let tries = 0; tries < 40; tries++) {
      const [[ax, az], [bx, bz]] = SEGS[Math.floor(Math.random() * SEGS.length)], t = Math.random();
      const x = ax + (bx - ax) * t + (Math.random() - 0.5) * 10, z = az + (bz - az) * t;
      const d = Math.hypot(x - p.s.x, z - p.s.z);
      if (d < 25 || d > 55 || z < RIVER.z1 + 8 || z > SURF.z1 - 20 || x < SURF.x0 + 6 || x > SURF.x1 - 6 || inHub(x, z) || sheltered(x, z) || placeAt(x, z)) continue;
      return [x, z];
    }
    return null;
  }
  /** Что будет следующим (для прогноза метеостанции) */
  peek(): EventKind { const k = this.draw(); this.deck.unshift(k); return k; }
  draw(): EventKind {
    if (!this.deck.length) { this.deck = (Object.keys(EVENTS) as EventKind[]).sort(() => Math.random() - 0.5); if (this.deck[0] === this.ev?.kind) this.deck.push(this.deck.shift()!); }
    return this.deck.shift()!;
  }
  start(kind: EventKind = this.draw(), at?: [number, number]) {
    const ps = this.surfacePlayers(); if (!ps.length && !at) return;
    const pt = at ?? this.place(ps[Math.floor(Math.random() * ps.length)]); if (!pt) return;
    const def = EVENTS[kind], [x, z] = pt;
    this.ev = { kind, name: def.name, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, t: kind === 'storm' ? STORM : LIFE };
    const r = this.room, [, countK] = r.scale();
    const ring = (n: number, rad: number) => Array.from({ length: n }, (_, i) => [x + Math.cos(i * 2.4) * rad, z + Math.sin(i * 2.4) * rad] as [number, number]);
    const mob = (types: string[], n: number, rad: number) => ring(n, rad).forEach(([ex, ez], i) => { const e = r.spawnAt(ENEMIES[types[i % types.length]], ex, ez); e.tag = 'ev'; });
    if (kind === 'caravan') mob(['raider', 'raider_shot', 'raider_smg'], Math.max(2, Math.round(3 * countK)), 6);   // налётчики с разным оружием
    if (kind === 'dogs') mob(['dog'], Math.max(3, Math.round(4 * countK)), 3);
    if (kind === 'drones') mob(['drone', 'drone', 'sentry'], Math.max(2, Math.round(3 * countK)), 5);
    if (kind === 'convoy') this.m.towns.spawnConvoy(x, z);   // обоз на привале: мирный, пока не тронуть
    if (kind === 'pack') for (const [ex, ez] of ring(Math.max(3, Math.round(4 * countK)), 4)) { const e = r.spawnAt(ENEMIES.ghoul, ex, ez); e.tag = 'ev'; }
    const it = INTERACT.find(i => i.id === 'event')!; it.x = this.ev.x; it.z = this.ev.z; it.name = def.name;
    this.m.say('Радио', def.radio);
    this.m.sync();
  }
  end(text?: string, who = 'Пустошь') { if (text) this.m.say(who, text); this.ev = null; const it = INTERACT.find(i => i.id === 'event')!; it.x = it.z = -9999; this.next = GAP[0] + Math.random() * (GAP[1] - GAP[0]); this.m.sync(); }

  update() {
    const m = this.m;
    if (m.stage < S.ford || m.done) return;
    const e = this.ev;
    if (!e) {
      if (this.surfacePlayers().length && !this.room.legends?.mednogorsk.efir.live && (this.next -= DT) <= 0) this.start();
      else if (this.next <= 40 && this.next + DT > 40 && this.peek() === 'storm') m.towns.tales.forecast();
      return;
    }
    e.t -= DT;
    if (e.kind === 'storm') {   // радиобуря: вне укрытия начисляет радиацию (WorldRoom.updateRads, 4 рад/с)
      if (e.t <= 0) this.end('Буря ушла за холмы. Счётчик на браслете затих.', 'Браслет');
      return;
    }
    if (e.kind === 'prophet' && e.done) {
      if (e.t < 6) e.x = Math.round((e.x + 1.5 * DT) * 100) / 100;
      if (e.t <= 0) this.end();
      return;
    }
    if (e.t <= 0) { this.room.enemies = this.room.enemies.filter(x => x.tag !== 'ev'); this.end(); }
  }
  /** Подошли и нажали E у события */
  use(p: Player): { hold: number; how: string } | string {
    const e = this.ev; if (!e || e.done) return 'сейчас не нужно';
    const def = EVENTS[e.kind];
    if (!def.use) return def.hint ?? 'сейчас не нужно';
    if (e.kind === 'caravan' && this.room.enemies.some(x => x.tag === 'ev' && x.state !== ES.Dead)) return 'Сначала отбейте караван';
    if (e.kind === 'doll') { const v = valueOf(p, 'Взрывчатка'); return v >= 25 ? { hold: 3, how: `Взрывчатка ${v}: обезвредить` } : { hold: 1.2, how: 'Взять куклу (без навыка)' }; }
    return { hold: 1.2, how: '' };
  }
  complete(p: Player, how: string) {
    const e = this.ev, r = this.room; if (!e) return;
    switch (e.kind) {
      case 'caravan':
        this.m.flags.caravan = true;
        r.reward({ caps: 40 }, 'караван');
        r.giveXp(60, 'Спасли караван');
        this.end('Спасибо, синие! В Броде скажу всем — у торговцев вам скидка.', 'Караванщица Дуся'); return;
      case 'doll':
        if (how.startsWith('Взрывчатка')) { r.give(p, { chem: 2, steel: 1, elec: 1 }, 'кукла-мина'); r.giveXp(40, 'Обезвредили мину'); this.end('Внутри куклы — самодельный заряд. Был.', p.name); return; }
        r.fx.push({ k: 'boom', x: e.x, y: terrainAt(e.x, e.z) + 0.3, z: e.z, by: p.id, hits: 0 });
        for (const o of r.players.values()) { const d = Math.hypot(o.s.x - e.x, o.s.z - e.z); if (d < 5) r.hurt(o, 35 * (1 - d / 5) + 5, -1); }
        this.end('Кукла щёлкнула. Рейдерский юмор.', p.name); return;
      case 'corpse':
        r.give(p, { caps: 25, ammo10: 12, stim: 1 }, 'путник');
        this.end('В кармане — записка: «Не ходите к вышке ночью». Подпись размыта.', p.name); return;
      case 'robot': return;   // торгобот: открывается торговля (клиент — по событию)
      case 'picnic':
        r.give(p, { stew: 2, cola: 1, water: 1 }, 'пикник');
        this.end('Тут кто-то собирался поесть. Не дождался.', p.name); return;
      case 'prophet':
        if (e.done) return;
        e.done = true;
        e.t = 9;
        r.giveXp(30, 'Выслушали проповедника');
        this.m.say('Проповедник Ржавчины', '«Ржавчина — это время, которое ест железо. Не бойтесь её — она честнее людей».');
        { const it = INTERACT.find(i => i.id === 'event')!; it.x = it.z = -9999; }
        this.m.sync(); return;
    }
  }
  onEnemyKilled(e: Enemy) {
    if (e.tag !== 'ev' || !this.ev) return;
    if (this.room.enemies.some(o => o.tag === 'ev' && o.state !== ES.Dead)) return;
    const kind = this.ev.kind;   // end() обнуляет событие: дальше смотрим на запомненный вид
    if (kind === 'pack') { this.room.giveXp(40, 'Стая гулей'); this.end('Стая гулей разогнана.'); }
    if (kind === 'dogs') { this.room.giveXp(40, 'Стая псов'); this.end('Псы разбежались. Кого они гнали — уже не узнать.'); }
    if (kind === 'drones') { this.room.reward({ servo: 1 }, 'патруль'); this.room.giveXp(60, 'Патруль «Купол-Строй»'); this.end('Патруль замолчал. В обломках — целые сервоприводы.'); }
    if (kind === 'caravan') this.m.say('Караванщица Дуся', 'Ушли! Подойдите, синие, — с меня причитается.');
  }
}
