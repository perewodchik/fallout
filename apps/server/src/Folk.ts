// Жители замечают, что вокруг: выстрел рядом, ствол в лицо, толкнули, враг у ворот, отбились, кто-то упал, ночь, буря, раны,
// радиация, пустая болтовня при встрече. Реплика — только тем, кто рядом; поза — у всех (fx folk, SNpc в Surface.tsx).
import { ES, KLOD, NPCS, PS, dwellerPosAt, levelAt, type FolkMood, type Npc } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';

const DT = 1 / 30, pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const armed = (id: string) => /^guard|sheriff|laptev|h_guard|patrol|paladin/.test(id);
const L = {
  shot: ['Не стреляйте!', 'Ложись!', 'Вы что творите?!', 'Мама…', 'Патроны девать некуда?!', 'Я в домике, я в домике!'],
  shotGuard: ['Ствол убрал! Здесь люди.', 'Ещё выстрел — и разговор будет другой.', 'Эй! Стрельбище за воротами.'],
  aim: ['Тише, тише! Руки — вот они.', 'Крышки в левом кармане. Только не надо.', 'Опустите, пожалуйста. Оно же стреляет.', 'Я вас чем-то обидел?.. Не надо отвечать.', 'Ладно, ладно! Вы правы. Во всём.'],
  aimGuard: ['Опусти ствол. Медленно.', 'У меня такой же. И я не промахиваюсь.', 'Не советую.'],
  bump: ['Осторожнее!', 'Куда несёшься?', 'Я тут стою вообще-то.', 'Ноги! Мои ноги!', 'Ничего, ничего. Вторая нога здоровая.'],
  foe: ['Вон они! Справа!', 'Сделайте что-нибудь!', 'Они уже здесь!', 'Прячьтесь! Кто может — стреляйте!'],
  won: ['Живы! Вот это я понимаю.', 'Спасибо. Чай за мной.', 'Чисто сработано.', 'А я уже завещание сочинял.', 'Надо вас почаще звать.'],
  down: ['Человеку плохо! Поднимите его!', 'Ваш товарищ лежит! Это нормально?', 'Бинт! У кого есть бинт?!'],
  storm: ['Буря идёт. Под крышу бы вам.', 'Пыль столбом. Закройте рот и зайдите в дом.'],
  hurt: ['Вы в крови. Чужая или ваша?', 'Присядьте, на вас лица нет.', 'Перевяжитесь, смотреть больно.'],
  rads: ['Вы… светитесь. Немного. Отойдите на шаг.', 'От вас счётчик щёлкает. Выпейте что-нибудь от этого.'],
  suit: ['Ого, железо! Не наступите на грядку.', 'Внутри кто-то есть? Здравствуйте, железный человек.'],
  carry: ['Он хоть дышит?', 'Тяжёлый? Несите в тень.'],
  gun: ['Вы бы убрали оружие. Дети смотрят.', 'С пушкой в руках у нас только охрана ходит.', 'Ствол в кобуру — и поговорим.'],
  night: ['Не спится? Мне тоже.', 'Ночью тихо. Даже слишком.', 'Поздно уже. Ходите по свету.', 'Фонарь далеко не прячьте.'],
  dawn: ['Рано вы. Или ещё не ложились?', 'Доброе утро. Насколько оно бывает добрым.'],
  klod: ['Это ваш робот? Он на меня смотрит.', 'Клод, здравствуйте. Вчерашний анекдот я так и не понял.', 'Говорящий холодильник с вами? Завидую.'],
  dance: ['Он… танцует. Я такое видел только на ярмарке.', 'Ещё! Ещё! Давай, железный!'],
  lisa: ['Смотрю, вас теперь больше. Это хорошо.', 'Вдвоём-то дорога короче.'],
  hi: ['День добрый.', 'А, снова вы.', 'Осторожнее на шоссе, там неспокойно.', 'Хорошая погода. Не светится.', 'Если что — я тут. Я всегда тут.', 'Говорят, у дороги лагерь видели. С костром.', 'Вам бы поесть. Всем бы поесть.'],
};
/** В убежищах своя жизнь: там не были на шоссе, а в 156 верят, что наверху всё заражено */
const HOME = ['О, вы с поверхности. Ноги вытерли?', 'Воздух сегодня почти свежий. Фильтр поменяли.', 'Как там наверху? Нет, не рассказывайте, я потом не усну.', 'У нас всё по распорядку. Кроме самого распорядка.'];
const UNDER: Record<number, string[]> = {
  1: HOME, 2: HOME, 3: HOME,
  12: ['Здравствуйте. Вы гости? Гостям полагается карточка.', 'Не бегайте, пожалуйста. У нас не бегают.', 'Скоро отбой. Вам уже показали, где спать?'],
  6: ['Говорите тише, эфир идёт.', 'Вы к нам с какой рубки? Не припомню.', 'Утро начинается с дяди Паши. Остальное — потом.', 'От двери подальше держитесь. Там зараза.', 'Чай по талонам, разговоры бесплатно.'],
  7: ['Чёт или нечет? Да просто так спросил.', 'Сегодня точно повезёт. Вчера тоже так говорил.', 'На сукно не облокачивайтесь, Крупье сердится.', 'Фишек не одолжите? Нет? Ну и правильно.'],
  9: ['Доброе утро, сосед!', 'Чудесный день. Прямо как вчера.', 'Газон сам себя не польёт.'],
  10: ['Добрый день.', 'Вы по пропуску или так?', 'Обувь вытирайте, тут моют.'],
  8: ['Тише. Они спят.', 'Капсулы руками не трогайте.'],
  11: ['Руки мыли? Покажите.', 'Не дышите на меня, пожалуйста.', 'Вас уже посчитали? Встаньте в список.', 'По белой линии ходите, по белой.'],
};
export class Folk {
  private t = 0; private clock = 0; private quiet = new Map<string, number>(); private aimed = new Map<string, number>(); private seen = new Map<string, number>(); private last = 0;
  constructor(private m: Mission, private r: WorldRoom) {}
  /** Кто сейчас стоит на виду: [житель, x, z] */
  private list(x: number, z: number, rad: number): [Npc, number, number][] {
    const out: [Npc, number, number, number][] = [], lv = levelAt(x);
    for (const n of NPCS) {
      if (!n.look || levelAt(n.x) !== lv || Math.abs(n.x - x) > rad + 60 || Math.abs(n.z - z) > rad + 60 || n.stages && !n.stages.includes(this.m.stage) || n.show && !this.m.knows(n.show) || n.gone && this.m.knows(n.gone)) continue;
      const p = dwellerPosAt(n, this.r.worldTime), d = Math.hypot(p.x - x, p.z - z); if (d < rad) out.push([n, p.x, p.z, d]);
    }
    return out.sort((a, b) => a[3] - b[3]).map(([n, a, b]) => [n, a, b]);
  }
  private free(key: string, cd: number) { if ((this.quiet.get(key) ?? 0) > this.clock) return false; this.quiet.set(key, this.clock + cd); return true; }
  private pose(n: Npc, mood: FolkMood, t: number, by: { x: number; z: number }) { this.r.fx.push({ k: 'folk', id: n.id, mood, t, x: Math.round(by.x * 10) / 10, z: Math.round(by.z * 10) / 10 }); }
  /** Реплика: не чаще раза в gap секунд на всех и не поверх разговора */
  private say(n: Npc, x: number, z: number, text: string, gap = 5) { if ([...this.m.talks.values()].some(d => { const s = this.r.players.get(d.speaker)?.s; return s && Math.hypot(s.x - x, s.z - z) < 20; }) || this.clock - this.last < gap) return false; this.last = this.clock; this.r.fx.push({ k: 'say', who: n.name, text, near: [x, z, 14] }); return true; }
  /** Выстрел или взрыв рядом */
  noise(p: { s: { x: number; z: number } }, rad = 20) {
    const near = this.list(p.s.x, p.s.z, rad); let said = false;
    for (const [n, x, z] of near) { const g = armed(n.id); if (this.free(`shot:${n.id}`, 2)) this.pose(n, g ? 'alert' : 'scared', g ? 3 : 5, p.s); if (!said && this.free('shotline', 14)) said = this.say(n, x, z, pick(g ? L.shotGuard : L.shot), 2); }
  }
  killed(e: Enemy) { if (e.def.prey || e.def.civil) return; this.won = this.clock + 2.5; this.wonAt = [e.x, e.z]; }
  private won = 0; private wonAt: [number, number] = [0, 0];
  private greeting(p: Player, n: Npc): string {
    const r = this.r, h = r.worldTime / 60, k = r.klod?.body, close = (s?: { x: number; z: number } | null) => !!s && Math.hypot(s.x - p.s.x, s.z - p.s.z) < 8;
    const c: string[][] = []; if (this.m.events.ev?.kind === 'storm') c.push(L.storm); if (p.hp < p.maxHp * 0.4) c.push(L.hurt); if (p.rads > 300) c.push(L.rads); if (r.power.of(p.id)) c.push(L.suit); if (p.carrying) c.push(L.carry);
    if (c.length) return pick(c[0]);
    if (p.weapon && !p.holstered && !armed(n.id) && Math.random() < 0.5) return pick(L.gun);
    if (k && close(k.s) && Math.random() < 0.35) return pick(L.klod); if (close(this.m.lisa?.s) && Math.random() < 0.2) return pick(L.lisa);
    return pick(UNDER[levelAt(p.s.x)] ?? (levelAt(p.s.x) !== 4 ? ['Добрый день.', 'Тише, тут эхо.'] : h >= 22 || h < 5 ? L.night : h < 8 ? L.dawn : L.hi));
  }
  update() {
    this.clock += DT; if ((this.t += DT) < 0.25) return; const dt = this.t; this.t = 0; const r = this.r;
    if (this.won && this.clock > this.won) {
      this.won = 0; const [x, z] = this.wonAt; if (!r.enemies.some(e => e.state !== ES.Dead && !e.passive && !e.ally && e.target && Math.hypot(e.x - x, e.z - z) < 35)) { const near = this.list(x, z, 26); near.slice(0, 5).forEach(([n]) => { if (!armed(n.id)) this.pose(n, 'cheer', 3.5, { x, z }); }); if (near.length && this.free('won', 45)) this.say(near[0][0], near[0][1], near[0][2], pick(L.won), 2); }
    }
    for (const p of r.players.values()) {
      const near = this.list(p.s.x, p.s.z, 9); if (!near.length) continue;
      if (p.state === PS.Down) { const [n, x, z] = near[0]; if (this.free('down', 25)) { this.pose(n, 'alert', 3, p.s); this.say(n, x, z, pick(L.down), 1); } continue; } if (p.state !== PS.Ok) continue;
      const foe = r.enemies.find(e => e.state !== ES.Dead && !e.ally && !e.passive && !e.def.prey && e.target && Math.hypot(e.x - near[0][1], e.z - near[0][2]) < 16);
      if (foe) { for (const [n] of near.slice(0, 6)) if (!armed(n.id) && this.free(`foe:${n.id}`, 3)) this.pose(n, 'scared', 4, foe); if (this.free('foe', 22)) this.say(near[0][0], near[0][1], near[0][2], pick(L.foe), 2); continue; }
      const sp = Math.hypot(p.s.vx, p.s.vz), fx = -Math.sin(p.s.yaw), fz = -Math.cos(p.s.yaw);
      for (const [n, x, z] of near) {
        const dx = x - p.s.x, dz = z - p.s.z, d = Math.hypot(dx, dz), key = p.id + n.id, g = armed(n.id);
        if (p.aim && p.weapon && !p.holstered && d < 7 && (dx * fx + dz * fz) / Math.max(0.1, d) > 0.985) {
          const t = (this.aimed.get(key) ?? 0) + dt; this.aimed.set(key, t); if (t > 0.6) { this.pose(n, g ? 'alert' : 'hands', 1.6, p.s); if (this.free(`aim:${n.id}`, 14)) this.say(n, x, z, pick(g ? L.aimGuard : L.aim), 1.5); } this.seen.set(key, this.clock); break;
        }
        this.aimed.delete(key);
        if (d < 0.85 && sp > 2.5) { if (this.free(`bump:${n.id}`, 2)) this.pose(n, 'bump', 0.9, p.s); if (this.free('bump', 9)) this.say(n, x, z, pick(L.bump), 2); this.seen.set(key, this.clock); continue; }
        if (d < 5) { const was = this.seen.get(key); this.seen.set(key, this.clock); if ((was === undefined || this.clock - was > 150) && sp < 5) { this.pose(n, 'greet', 2.4, p.s); const dance = r.klod?.body?.pose === 'dance'; if (this.free('hi', 14)) this.say(n, x, z, dance ? pick(L.dance) : this.greeting(p, n), 7); } }
      }
    }
  }
}
