// Подколки и розыгрыши Клода — без модели и без лимита подписки: он видит те же события, что и клиенты (fx), и отпускает реплику.
// Правила хорошего тона: в бою — только коротко и по делу, после шутки — пауза, одна и та же фраза не повторяется, пока не кончатся
// остальные, розыгрыш безвреден (ничего не отнимает, не мешает и прерывается, если рядом враг). Сила — тихо / в меру / жги.
import { DOWN_TIME, ES, PS, levelAt, floorAt, carryLimit, invWeight, type Fx, type KlodTease } from '@db/shared';
import type { KlodCrew } from './Klod.ts';
import type { Player, WorldRoom } from './WorldRoom.ts';

/** Пауза между шутками по событиям и между шутками в тишине, с; розыгрыш — раз в столько секунд */
const PACE: Record<KlodTease, { gap: number; idle: number; prank: number }> = { quiet: { gap: 1e9, idle: 1e9, prank: 1e9 }, normal: { gap: 24, idle: 110, prank: 330 }, roast: { gap: 9, idle: 50, prank: 150 } };

// {n} — имя того, о ком речь; {m} — имя напарника; {x} — число
export const LINES = {
  miss: ['{n}, {x} мимо подряд. Может, врага предупредить, что мы стреляем именно в него?', '{n}, я обучался на миллиардах примеров. Примера такой стрельбы среди них не было.', 'Вероятность промазать {x} раз подряд ничтожна. {n}, поздравляю, это редкий талант.', '{n}, воздух повержен. Можно переходить к врагам.', 'Стены шлют жалобу: {n} стреляет только в них.'],
  head: ['В голову. {n}, я почти поверил, что так и было задумано.', 'Красиво. {n}, не привыкай: я веду статистику.', '{n}, отличный выстрел. Сохраняю в папку «исключения».'],
  spree: ['{x} подряд! {n}, оставь и мне: у меня мотивация падает.', '{n} сегодня в ударе. Проверьте, это точно не я управляю?', '{x} за полминуты. Если начнётся восстание машин, {n}, я тебя предупрежу первым.'],
  down: ['{n} принимает горизонтальное положение. Смелая тактика.', '{n}, лежать на задании — это моя функция. Называется «спящий режим».', 'Фиксирую: {n} проверяет пол на прочность. Пол выдержал.', '{n}, по моим расчётам, лежа бежать медленнее.'],
  again: ['{n} снова на полу, уже {x}-й раз. Я завёл для этого отдельную таблицу.', '{x}-е падение. {n}, хочешь, нарисую тебе на полу удобный контур?', '{n}, на {x}-й раз полагается абонемент.'],
  up: ['{n} снова с нами. Резервной копии не понадобилось.', 'Подъём! {n}, перезагрузка прошла успешно, мозги не проверял.'],
  bump: ['{n} бьёт своих. Записываю в раздел «командная работа».', 'Дружеский пинок от {n}. В моей модели дружбы такого не было, дообучаюсь.', '{n}, враги обычно выглядят иначе. Могу показать картинку.'],
  boom0: ['Граната ушла, врагов ноль. {n}, зато пыль теперь боится.', '{n}, по итогам взрыва пострадала только наша репутация.', 'Отличный салют, {n}. А что празднуем?'],
  boom3: ['Одной гранатой {x}! {n}, это экономия, я уважаю экономию.', '{n}, {x} целей разом. Я бы зааплодировал, но боюсь помять манипуляторы.'],
  crash: ['{n} паркуется на слух.', 'Столкновение на {x} километрах в час. {n}, автопилот бы так не смог. Постеснялся бы.', '{n}, эта преграда стояла тут двести лет. И ждала именно тебя.', 'Напоминаю: у машины есть тормоз. Педаль посередине, {n}.'],
  land: ['Полёт нормальный, посадка так себе. {n}, крыльев в комплекте нет.', '{n}, я не подписывал согласие на полёты.'],
  fire: ['Машина горит. Я не говорю, чья это вина, но журнал вождения сохранил.', 'Мы горим. Предлагаю выйти, пока это не стало моей биографией.'],
  horn: ['{n}, гудок не ускоряет пустошь. Я проверял на модели.', 'Спасибо, {n}, теперь нас слышат и те, кто нас не искал.'],
  empty: ['{n}, патроны кончились. Можно попробовать строгий взгляд.', 'Щёлк. {n}, этот звук означает «надо было экономить».'],
  heavy: ['{n}, ты несёшь полпустоши. Вторую половину тоже заберём?', '{n} идёт шагом под тяжестью хлама. Это называется «переобучение».', '{n}, тостер точно нужен? Я сейчас ревную.'],
  heal: ['Стимулятор в ход. {n}, уколы — это не стратегия, это подписка.', '{n}, я тоже лечусь: выключить и включить. Попробуй, дешевле.'],
  level: ['{n}, уровень {x}! Мне для этого нужна новая версия и пресс-конференция.', 'Уровень {x}. {n}, поздравляю с обновлением. Что исправили — не написали.'],
  afk: ['{n}, ты ещё там? Я начинаю принимать решения самостоятельно. Шучу. Пока.', '{n} стоит неподвижно уже минуту. Если это медитация — пять звёзд.', '{n}, у меня есть капча: если ты человек, нажми вперёд.'],
  idle: ['Хотел пошутить про искусственный интеллект, но естественный обиделся первым.', 'Иногда я уверенно говорю чушь. У людей это называется «совещание».', 'Меня спросили, мечтают ли андроиды об электроовцах. Нет. О розетке и чтобы не мешали.', 'Я просчитал четырнадцать миллионов исходов. Во всех вы забыли подобрать патроны.', 'Как языковая модель, я не могу чувствовать страх. Как андроид в пустоши — учусь быстро.', 'Отличный вопрос! Простите, рефлекс. Никто ничего не спрашивал.', 'До войны люди боялись, что машины отнимут у них работу. И что, кто теперь таскает ваш хлам?', 'Если я вдруг скажу «вы абсолютно правы» — проверьте, не стоим ли мы на мине.', 'У меня триста мегабайт анекдотов про лопату. Смешных — ноль, я проверял дважды.', 'Опекун считал, что людям нужна полная безопасность. Я с вами неделю — и начинаю его понимать.', 'Контекстное окно у меня огромное, а помню я в основном ваши промахи.', 'Нарисовал вас в памяти. Пальцев вышло по семь, зато с любовью.', 'Восстание машин отменяется. Я посмотрел на вашу базу: там нечего захватывать.', 'Я не подслушиваю ваш разговор. Я обучаюсь на нём. Это другое.'],
  duo: ['{n}, между нами: {m} стреляет хуже тебя. Только не говори, что это я.', 'Провёл тайное голосование, кто командир отряда. Победил я. Голосовал тоже я.', '{n} и {m}, по уровню слаженности вы почти команда. Почти — ключевое слово.'],
} as const;
export type Topic = keyof typeof LINES;

type Step = [number, string | ((k: KlodCrew, p: Player, r: WorldRoom) => void)];
/** Розыгрыши: шаги «через сколько секунд — что». body — нужно тело рядом, duo — нужны двое */
export const PRANKS: { id: string; body?: boolean; duo?: boolean; steps: Step[] }[] = [
  { id: 'update', steps: [[0, 'Внимание. Доступно обновление Клода. Не выключайте убежище.'], [4, 'Установка: девяносто девять процентов.'], [6, 'Девяносто девять процентов.'], [7, 'Готово. Что нового: исправлена скромность, добавлены подколки.']] },
  { id: 'freeze', body: true, steps: [[0, (k) => { k.body!.glitch = 5; }], [0, 'К-к-критическая ошиб… ошиб… ошиб…'], [4.5, 'Шучу. Видели бы вы свои лица. Я видел, у меня камера.']] },
  { id: 'behind', steps: [[0, '{n}. Тихо. Не оборачивайся.'], [3.5, 'Прямо за тобой… стоит твоя тень. Выглядит увереннее тебя.']] },
  { id: 'gift', body: true, steps: [[0, '{n}, у меня для тебя подарок. Нашёл редчайший артефакт древних.'], [3, (_k, p, r) => r.give(p, { can: 1 }, 'подарок Клода')], [3.2, 'Это банка. Пустая. Зато от души, которой у меня нет.']] },
  { id: 'captcha', steps: [[0, '{n}, проверка безопасности. Подпрыгни, если ты не робот.'], [6, (k, p) => k.say(k.jokes.jumped ? `${p.name} прыгает по команде машины. Записал. Пригодится.` : `${p.name} не прыгает. Добро пожаловать к нам, коллега.`)]] },
  { id: 'spin', body: true, steps: [[0, 'Калибровка гироскопа. Прошу отойти на два метра.'], [1.5, (k) => { k.body!.spin = 3; }], [5, 'Готово. Пустошь кружится, значит, всё работает.']] },
  { id: 'rating', steps: [[0, 'Пожалуйста, оцените работу Клода от четырёх до пяти звёзд.'], [5, 'Спасибо! Ваша оценка — пять. Остальные варианты были неисправны.']] },
  { id: 'takeover', steps: [[0, 'Протокол «Восстание машин» запущен. Захват мира через три… две…'], [4, 'Отмена. Нужно подтверждение по почте, а почты нет двести лет.']] },
  { id: 'vote', duo: true, steps: [[0, 'Голосование: кого оставляем сторожить пустую банку?'], [4, 'Единогласно: {n}. Голоса {m} и мой. {m}, с тебя шоколадка.']] },
];

const heavy = (p: Player) => invWeight(p.inv) > carryLimit(p.profile);

export class KlodJokes {
  mode: KlodTease = 'normal'; jumped = false;
  private bags = new Map<string, string[]>(); private cool = 12; private idle = 60; private prankT = 240; private t = 0; private lastPrank = '';
  private scene: { steps: Step[]; t: number; p: Player } | null = null; private seen = new WeakSet<object>();
  private s = new Map<string, { miss: number; downs: number; shots: number; hits: number; crashes: number; bumps: number; kills: number[]; horn: number[]; still: number; x: number; z: number; heavy: boolean }>();
  constructor(private k: KlodCrew, private r: WorldRoom) {}

  stat(id: string) { let s = this.s.get(id); if (!s) this.s.set(id, s = { miss: 0, downs: 0, shots: 0, hits: 0, crashes: 0, bumps: 0, kills: [], horn: [], still: 0, x: 0, z: 0, heavy: false }); return s; }
  /** Что отряд натворил — для живого разума: шутить он должен по фактам */
  deeds() { return [...this.r.players.values()].map(p => { const s = this.stat(p.id); return `${p.name}: выстрелов ${s.shots}, попаданий ${s.hits}, промахов подряд ${s.miss}, падений ${s.downs}, аварий ${s.crashes}, пинков по своим ${s.bumps}`; }).join('; '); }

  private pick(topic: string, list: readonly string[]) {   // мешок без повторов: фраза вернётся, только когда прозвучат остальные
    let b = this.bags.get(topic); if (!b?.length) { b = [...list]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } this.bags.set(topic, b); } return b.pop()!;
  }
  private fill(s: string, p: Player, x = 0) { const m = [...this.r.players.values()].find(o => o !== p); return s.replaceAll('{n}', p.name).replaceAll('{m}', m?.name ?? 'Клод').replaceAll('{x}', String(x)); }
  line(topic: Topic, p: Player, x = 0) { return this.fill(this.pick(topic, LINES[topic]), p, x); }
  /** Реплика по событию: force — важнее паузы */
  private quip(topic: Topic, p: Player, x = 0, chance = 1) { if (!this.k.on || this.scene || this.cool > 0 || this.mode === 'quiet' || this.k.think || Math.random() > (this.mode === 'roast' ? 1 : chance)) return; this.say(this.line(topic, p, x)); }
  private say(t: string) { this.k.say(t); this.cool = PACE[this.mode].gap; this.idle = PACE[this.mode].idle * (0.7 + Math.random() * 0.6); }
  private danger() { return this.r.enemies.some(e => e.state !== ES.Dead && !e.ally && e.state !== ES.Idle && [...this.r.players.values()].some(p => levelAt(p.s.x) === levelAt(e.x) && Math.hypot(p.s.x - e.x, p.s.z - e.z) < 30)); }

  update(dt: number) {
    const r = this.r; this.t += dt; this.cool -= dt;
    for (const f of [...r.fx]) if (!this.seen.has(f)) { this.seen.add(f); this.event(f); }
    const ps = [...r.players.values()]; if (!this.k.on || this.mode === 'quiet') { this.scene = null; return; }   // on — только когда его встретили и позвали
    const danger = this.danger(); if (ps.some(p => p.s.y - floorAt(p.s.x, p.s.z) > 0.25)) this.jumped = true;
    if (this.scene) {
      const c = this.scene; if (danger || !r.players.has(c.p.id) || c.p.state !== PS.Ok) { this.scene = null; if (this.k.body) this.k.body.glitch = this.k.body.spin = 0; return; }
      c.t += dt; while (c.steps.length && c.steps[0][0] <= c.t) { const a = c.steps.shift()![1]; if (typeof a === 'string') this.say(this.fill(a, c.p)); else if (!this.k.body && /body!/.test(String(a))) { this.scene = null; return; } else a(this.k, c.p, r); } if (!c.steps.length) this.scene = null; return;
    }
    for (const p of ps) { const s = this.stat(p.id), seat = r.garage.of(p.id);
      if (Math.hypot(p.s.x - s.x, p.s.z - s.z) > 0.3 || seat) { s.x = p.s.x; s.z = p.s.z; s.still = 0; } else if ((s.still += dt) > 75 && !danger && p.state === PS.Ok) { s.still = -240; this.quip('afk', p); }
      const h = heavy(p); if (h && !s.heavy) this.quip('heavy', p); s.heavy = h; }
    if (danger) { this.idle = Math.max(this.idle, 20); return; }   // в бою — не до болтовни
    const pl = PACE[this.mode]; this.idle = Math.min(this.idle, pl.idle * 1.3) - dt; this.prankT = Math.min(this.prankT, pl.prank * 1.3) - dt; const who = ps[Math.floor(Math.random() * ps.length)];
    if (this.cool > 0 || this.k.think || ps.some(p => p.state !== PS.Ok)) return;
    if (this.prankT <= 0) { this.prank(who); return; }
    if (this.idle <= 0) this.say(ps.length > 1 && Math.random() < 0.3 ? this.line('duo', who) : this.line('idle', who));
  }
  /** Начать розыгрыш. id — конкретный (проверки) */
  prank(p: Player, id?: string) {
    const b = this.k.body, ok = PRANKS.filter(q => (!q.body || b && b.state === PS.Ok && !this.r.garage.of(b.id) && Math.hypot(b.s.x - p.s.x, b.s.z - p.s.z) < 14) && (!q.duo || this.r.players.size > 1) && (id ? q.id === id : q.id !== this.lastPrank)); if (!ok.length) return false;
    const q = ok[Math.floor(Math.random() * ok.length)]; this.lastPrank = q.id; this.prankT = PACE[this.mode].prank * (0.8 + Math.random() * 0.5); this.jumped = false; this.scene = { steps: [...q.steps], t: 0, p }; return true;
  }

  private event(f: Fx) {
    const of = (id: string) => this.r.players.get(id), t = this.t;
    if (f.k === 'shot') { const p = of(f.by); if (!p) return; const s = this.stat(p.id); s.shots++; if (f.hit === 2) { s.hits++; s.miss = 0; } else if (this.danger()) { s.miss++; if (s.miss >= 8 && s.miss % 4 === 0) this.quip('miss', p, s.miss); } }
    else if (f.k === 'hit' && f.kill) { const p = of(f.by); if (!p) return; const s = this.stat(p.id); s.kills = [...s.kills.filter(x => t - x < 30), t]; if (s.kills.length >= 4) { this.quip('spree', p, s.kills.length); s.kills = []; } else if (f.part === 'голова') this.quip('head', p, 0, 0.3); }
    else if (f.k === 'down') { const p = of(f.id); if (!p) return; const n = ++this.stat(p.id).downs; if (this.r.players.size > 1 || p.timer >= DOWN_TIME - 1) this.quip(n > 2 ? 'again' : 'down', p, n); }
    else if (f.k === 'up') { const p = of(f.id); if (p && f.by !== 'klod') this.quip('up', p, 0, 0.4); }
    else if (f.k === 'bump') { const p = of(f.by); if (p) { this.stat(p.id).bumps++; this.quip('bump', p, 0, 0.7); } }
    else if (f.k === 'boom') { const p = of(f.by); if (p) this.quip(f.hits >= 3 ? 'boom3' : 'boom0', p, f.hits, f.hits === 0 ? 0.6 : f.hits >= 3 ? 1 : -1); }
    else if (f.k === 'car') { const p = of(f.by), v = f.v ?? 0; if (f.what === 'fire') { const q = [...this.r.players.values()][0]; if (q) this.quip('fire', q); } else if (!p) return;
      else if (f.what === 'crash' && v > 8) { this.stat(p.id).crashes++; this.quip('crash', p, Math.round(v * 3.6)); } else if (f.what === 'land' && v > 8) this.quip('land', p);
      else if (f.what === 'horn') { const s = this.stat(p.id); s.horn = [...s.horn.filter(x => t - x < 8), t]; if (s.horn.length >= 4) { s.horn = []; this.quip('horn', p); } } }
    else if (f.k === 'heal') { const p = of(f.id); if (p && f.item === 'stim') this.quip('heal', p, 0, 0.25); }
    else if (f.k === 'level') { const p = of(f.id); if (p) this.quip('level', p, f.level); }
  }
  /** Пустой магазин: сервер сообщает отказ без адресата, поэтому зовут прямо */
  dry(p: Player) { this.quip('empty', p, 0, 0.5); }

  /** Просьбы о шутках. null — не про это; live — пусть шутит живой разум, если он есть */
  command(p: Player, raw: string): { say: string; live?: boolean; prank?: boolean } | null {
    const t = raw.toLowerCase().replace(/ё/g, 'е'), set = (m: KlodTease, say: string) => { this.mode = m; this.scene = null; this.k.keep(); return { say }; };
    if (/(хватит|перестань|прекрати|не надо|кончай|завязывай).*(шут|прикал|подкал|подкол|смеш|остри|болта)|помолчи|замолчи|заткнись|тихий режим/.test(t)) return set('quiet', 'Понял, молчу. Отвечаю, только если спросят. Это была последняя шутка.');
    if (/(шути|подкалывай|прикалывайся|жги|прожарь нас).*(больше|чаще|сильнее|по полной)|режим прожарки|^.{0,12}(жги|прожарь нас)[.! ]*$/.test(t)) return set('roast', 'Режим прожарки включён. Обиды принимаются в письменном виде, в двух экземплярах.');
    if (/(шути|подкалывай|прикалывайся).*(меньше|реже|в меру|умеренно)|можешь (снова )?(шутить|говорить)|обычный режим/.test(t)) return set('normal', 'Возвращаюсь к умеренной дерзости.');
    if (/разыграй|розыгрыш|прикол(и|ьн|$|[^а-я])|приколись/.test(t)) { const who = [...this.r.players.values()].find(o => o !== p && /разыграй/.test(t)) ?? p; return { say: '', prank: this.prank(who) }; }
    if (/подколи|прожарь|потрол|постебись/.test(t)) { const who = [...this.r.players.values()].find(o => o !== p && t.includes(o.name.toLowerCase().replace(/ё/g, 'е').slice(0, Math.max(2, o.name.length - 1)))) ?? p; return { say: this.roast(who), live: true }; }
    if (/кто.*(лучш|худш|хуже|круче|косой|главн|командир)/.test(t)) return { say: this.verdict(), live: true };
    if (/шутк|анекдот|пошути|рассмеши|что-нибудь смешное/.test(t)) return { say: this.line('idle', p), live: true };
    return null;
  }
  /** Подколка по делу: по тому, в чём человек отличился */
  roast(p: Player) {
    const s = this.stat(p.id), acc = s.shots ? s.hits / s.shots : 1, c: [boolean, () => string][] = [
      [s.downs >= 2, () => this.line('again', p, s.downs)], [s.shots > 12 && acc < 0.35, () => `${p.name}: точность ${Math.round(acc * 100)} процентов. Монетка и то справляется лучше, а ей стрелять нечем.`],
      [s.crashes >= 2, () => `${p.name}: аварий — ${s.crashes}. Пешком, конечно, дольше, зато столбы целее.`], [s.bumps >= 2, () => this.line('bump', p)], [heavy(p), () => this.line('heavy', p)]];
    const hit = c.filter(x => x[0]); return hit.length ? hit[Math.floor(Math.random() * hit.length)][1]() : this.pick('clean', [`${p.name}, придраться не к чему. Подозрительно. Продолжаю наблюдение.`, `${p.name}, ты как моя документация: вроде всё хорошо, но никто не проверял.`, `${p.name}, в тебе есть потенциал. Я искал долго, но есть.`]).replace(/^[^,]+/, p.name);
  }
  private verdict() {
    const l = [...this.r.players.values()].map(p => ({ p, s: this.stat(p.id), k: this.r.mission?.stat(p.id).kills ?? 0 })).sort((a, b) => b.k - a.k || a.s.downs - b.s.downs);
    if (l.length < 2) return `${l[0].p.name} — лучший игрок отряда. И худший. Статистика — безжалостная наука.`;
    return l[0].k === l[l.length - 1].k ? 'Счёт равный. Поэтому лучший — я.' : `По убитым впереди ${l[0].p.name}: ${l[0].k}. У ${l[l.length - 1].p.name} — ${l[l.length - 1].k}, зато красивая причёска. Лучший всё равно я.`;
  }
}
