// Места пустоши (M6.5): кражи и розыск в поселениях, карманы, замки, клетки на Колесе, колодец желаний, задания старост,
// торговый обоз на дороге. Данные — packages/shared/src/places.ts; документы — docs/systems/crime.md, docs/locations/*.md
import { derbyStart, taleStart, SONG, TREE, type Note, FORT, POST, inPost, setFort, setPost3, ENEMIES, ES, PS, DWELLERS, TOWNS, POCKETS, PLACE_DIALOGS, PLACE_WILD, WHEEL_GROUPS, WHEEL, WHEEL_RZHAVY, HMYR_BOSS_POS, HMYR_ZONE, SHOPS, CONVOY_PACK, WITNESS, ITEMS, INTERACT, wantedFlag, pocketChance, dwellerOf, levelAt,
  dwellerPosAt, IZDELIE_BELL_WINDOW, moveWalkers, v174Start, m09Start, m10Start, m12Start, h1Start, h2Start, h3Start, h4Start, m13Start, m14Start, isBetween,
  type Town, type Interactable, type Container } from '@db/shared';
import type { WorldRoom, Player, Enemy } from './WorldRoom.ts';
import type { Mission } from './Mission.ts';
import { Volna } from './legends/Volna.ts';
import { SpotTales } from './legends/SpotTales.ts';
import { VOLNA } from '@db/shared';
import { M11 } from './legends/M11.ts';
import { M09Quest } from './legends/M09.ts';
import { H1Quest } from './legends/H1.ts';
import { H2Quest } from './legends/H2.ts'; import { H3Quest } from './legends/H3.ts';
import { H4Quest } from './legends/H4.ts';
import { Derby } from './legends/Derby.ts';
import { M12Quest } from './legends/M12.ts';
import { M10Quest } from './legends/M10.ts';
import { M13 } from './legends/M13.ts';
import { M14 } from './legends/M14.ts';
import { StoryMissions } from './legends/StoryMissions.ts';
import { valueOf } from './Mission.ts';

const DT = 1 / 30;
const HOME_FAR = 40;     // м — ополчение без нарушителя ближе этого возвращается на пост
const FLEE_GONE = 40;    // м — сбежавший обоз исчезает, когда от всех игроков дальше этого
const TOWN_OF_TAG = new Map(PLACE_WILD.filter(g => g.town).map(g => [`wild:${g.id}`, g.town!]));

export class Towns {
  /** Обоз, который отдал груз и уходит: id врагов */
  fleeing = new Set<number>();
  /** Сколько раз трогали «Изделие № 7» без допуска шерифа */
  bombWarn = 0;
  /** Кто и когда (t миссии) ударил в вечерний колокол Сторожей Тишины */
  bellRings = new Map<string, number>();
  readonly volna: Volna; readonly tales: SpotTales;
  readonly m11: M11;
  readonly m09: M09Quest;
  readonly m10: M10Quest;
  readonly m12: M12Quest;
  readonly h1: H1Quest;
  readonly h2: H2Quest;
  readonly h3: H3Quest; readonly h4: H4Quest; readonly derby: Derby;
  /** Груз ограбления, который несёт игрок */
  haulOf(id: string) { return [this.h1.haul, ...this.h2.gold, ...this.h3.cases].find(h => h.at?.by.includes(id)); }
  readonly m13: M13;
  readonly m14: M14;
  readonly story: StoryMissions;
  constructor(private m: Mission, private room: WorldRoom) { this.volna = new Volna(m, room); this.tales = new SpotTales(m, room); this.m11 = new M11(m, room); this.m09 = new M09Quest(m, room); this.m10 = new M10Quest(m, room); this.m12 = new M12Quest(m, room); this.h1 = new H1Quest(m, room); this.h2 = new H2Quest(m, room); this.h3 = new H3Quest(m, room); this.h4 = new H4Quest(m, room); this.derby = new Derby(m, room); this.m13 = new M13(m, room); this.m14 = new M14(m, room); this.story = new StoryMissions(m, room); }

  wanted(t: Town | undefined) { return !!t && !!this.m.flags[wantedFlag(t)]; }
  /** Жители, которых сейчас видно (пленники ушли, Сенька дома — только с флагом) */
  present(d: { show?: string; gone?: string }) { return (!d.show || this.m.knows(d.show)) && !(d.gone && this.m.knows(d.gone)); }
  guards(t: Town) { return this.room.enemies.filter(e => TOWN_OF_TAG.get(e.tag) === t && e.state !== ES.Dead); }

  // ——— форт Ордена: без пропуска не войти ———
  /** Сколько секунд ещё длится тревога; в форте чужих нет — стихает */
  fortAlarm = 0; private inFort = new Map<string, number>(); private hailT = 0;
  fortPass() { const f = this.m.flags; return !!(f.order_pass || f.order_trial || f.order_core || f.order_in || this.h3.pass()); }
  private fortHostile(t: Town) { return this.wanted(t) || t === 'arsenal' && (this.fortAlarm > 0 || this.h3.hostile() && !this.h3.bait()); }
  private fort(ps: Player[]) {
    setFort(!!this.m.flags.order_in); const f = this.m.flags; this.hailT = Math.max(0, this.hailT - DT);
    if (this.fortPass()) { if (this.fortAlarm) { this.fortAlarm = 0; this.calm('arsenal'); } return; }
    let near = false;
    for (const p of ps) {
      const { x0, x1, z0, z1, gate } = FORT, out = Math.max(x0 - p.s.x, p.s.x - (x1 - 2), z0 - p.s.z, p.s.z - z1), was = this.inFort.get(p.id); if (out < 35) near = true;
      if (out > 0) {   // снаружи: у ворот окликают, и начинается задание «Стальной Купол»
        this.inFort.set(p.id, 0);
        if (Math.abs(p.s.x - gate.x - 7) < 8 && Math.abs(p.s.z - gate.z) < 11 && !this.hailT && !this.fortAlarm) { this.hailT = 45; this.m.say('Паладин Рубеж', 'Стоять! Без пропуска ни шагу за ворота. Сначала ко мне.'); if (!f.order_seen) { f.order_seen = true; this.m.sync(); } }
        continue;
      }
      // внутри: вошёл своими ногами — тревога сразу; игра загрузилась уже внутри — даём уйти
      const t = was === undefined ? -25 : was < 0 ? Math.min(-1e-6, was + DT) : 1; this.inFort.set(p.id, t);
      if (was === undefined) this.m.say('Паладин Рубеж', 'Чужие на территории! Уходите за ворота, даю двадцать секунд.');
      if (t > -0.01) { if (!this.fortAlarm) { this.m.say('Паладин Рубеж', 'Тревога! Чужие в форте! Огонь!'); this.room.fx.push({ k: 'deny', id: 'fort', text: 'Вы вошли в форт без пропуска. Охрана стреляет, уходите' }); for (const e of this.guards('arsenal')) { e.passive = false; e.alert = Math.max(e.alert, 12); } f.order_seen = true; this.m.sync(); } this.fortAlarm = 8; }
    }
    if (this.fortAlarm > 0 && !near && (this.fortAlarm -= DT) <= 0) { this.fortAlarm = 0; this.calm('arsenal'); }
  }
  // ——— Жгут: тетрадь — Лёне в эфир, жестяная звезда — отцу. Отдаётся, когда подходишь с вещью ———
  private zhgut(ps: Player[]) {
    const r = this.room, L = r.legends;
    for (const p of ps) {
      if (p.inv.zhgut_poems && !L.get('zhgut_poems_aired') && this.m.flags.volna_open && Math.hypot(p.s.x - VOLNA.studio[0], p.s.z - VOLNA.studio[1]) < 9) {
        r.take(p, 'zhgut_poems', 1); L.set('zhgut_poems_aired', true); r.giveXp(80, 'Стихи Жгута в эфире');
        this.m.say('Кривой Лёня', 'Тетрадь с шоссе? «Покрышка горит — значит, кто-то жил»… Это же надо читать вслух. Сегодня вечером, сразу после прогноза.');
      }
      const lap = INTERACT.find(i => i.id === 'talk_laptev');
      if (p.inv.zhgut_tin_star && !L.get('zhgut_star_back') && lap && Math.hypot(p.s.x - lap.x, p.s.z - lap.z) < 4) {
        r.take(p, 'zhgut_tin_star', 1); L.set('zhgut_star_back', true); r.giveXp(120, 'Звезда вернулась к шерифу');
        this.m.say('Шериф Лаптев', L.get('knows_zhgut_is_laptev_son')
          ? 'Это я вырезал. Из таблички с вокзала, ему было шесть… Значит, жив. Скажите ему, что вторая кружка ждёт.'
          : 'Откуда это у вас? Я такую делал сыну, давно. Его нет с той резни на дороге… Спасибо. Положу на подоконник.');
      }
    }
  }
  // ——— Пост № 3: без пропуска ворота закрыты, но не стреляют ———
  private postHail = 0;
  /** до какого времени Груша молчит: отказ у ворот не повторяется на каждый шаг */
  private postNo = 0;
  private post(ps: Player[]) {
    const f = this.m.flags; setPost3(!!f.post3_pass); if (f.post3_pass) return; const r = this.room; this.postHail = Math.max(0, this.postHail - DT);
    // миры, начатые до появления ворот: пропуск уже в рюкзаке
    if (ps.some(p => p.inv.union_pass_temp || p.inv.union_citizen_card || p.inv.union_pass_officer)) { f.post3_job = f.post3_photo = f.post3_pass = true; setPost3(true); this.m.sync(); return; }
    for (const p of ps) {
      if (inPost(p.s.x, p.s.z, -0.5)) { p.s.x = POST.gate.x - 6; p.s.z = POST.gate.z; if (this.room.now() > this.postNo) { this.postNo = this.room.now() + 20_000; this.m.say('Сержант Груша', 'Без пропуска внутрь нельзя. Фотобудка снаружи, я тоже.'); } this.startPost(); continue; }
      if (!this.postHail && Math.hypot(p.s.x - POST.gate.x + 8, p.s.z - POST.gate.z) < 13) { this.postHail = 90; if (!f.post3_photo) this.m.say('Сержант Груша', 'Добрый день! Ворота закрыты, пока нет пропуска. Подойдите ко мне, это быстро.'); this.startPost(); }
    }
  }
  private startPost() { if (this.m.flags.post3_job) return; this.m.flags.post3_job = true; this.m.sync(); }
  private calm(t: Town) { if (!this.wanted(t)) for (const e of this.guards(t)) { e.passive = true; e.alert = 0; e.target = ''; e.state = ES.Idle; } }

  /** Кто видит игрока в поселении (кроме жертвы): житель — лицом к нему, ополченец — кругом; присевшего — вдвое ближе */
  witness(p: Player, t: Town, except = ''): string | null {
    const r = this.room, c = p.crouch;
    for (const d of DWELLERS) {
      if (d.town !== t || d.id === except || !this.present(d)) continue;
      const pos = dwellerPosAt(d, r.worldTime);
      const dx = p.s.x - pos.x, dz = p.s.z - pos.z, dist = Math.hypot(dx, dz);
      if (dist > (c ? WITNESS.npcCrouch : WITNESS.npc) || dist < 1e-3) continue;
      if ((Math.sin(pos.yaw) * dx + Math.cos(pos.yaw) * dz) / dist < 0.35) continue;   // за спиной — не видит
      if (r.los(pos.x, pos.z, p.s.x, p.s.z)) return d.name;
    }
    for (const e of this.guards(t)) {
      if (!e.passive) continue;
      const dist = Math.hypot(p.s.x - e.x, p.s.z - e.z);
      if (dist <= (c ? WITNESS.guardCrouch : WITNESS.guard) && r.los(e.x, e.z, p.s.x, p.s.z)) return e.def.name;
    }
    return null;
  }
  /** Розыск: ополчение поселения берётся за оружие; снять — штраф или уговор у старосты */
  setWanted(t: Town, who: string) {
    const f = wantedFlag(t);
    for (const e of this.guards(t)) { e.passive = false; e.alert = Math.max(e.alert, 10); }
    if (this.m.flags[f]) return;
    this.m.flags[f] = true;
    this.m.say(who, ['Вор! Держи вора!', 'Ах вы ж… Ополчение, сюда!', 'Руки прочь! Караул!'][Math.floor(Math.random() * 3)]);
    this.room.fx.push({ k: 'deny', id: 'crime', text: `Розыск: ${TOWNS[t].name}. ${t === 'elevator' ? 'Патруль стреляет. Явиться с повинной — к дежурному в караульной' : 'Ополчение стреляет. Штраф — у старосты'}` });
    this.m.sync();
  }
  clearWanted(t: Town) {
    delete this.m.flags[wantedFlag(t)];
    for (const e of this.guards(t)) { e.passive = true; e.alert = 0; e.target = ''; e.state = ES.Idle; }
    this.m.sync();
  }

  // ——— контейнеры: чужое, запертое, тайное ———
  /** Можно ли открыть контейнер. Строка — отказ; '' — можно (и кража засчитана, если видели) */
  container(p: Player, c: Container): string {
    const why = this.lockOf(p, c);
    if (!why) {
      this.stealFrom(p, c);
      if (c.id === 'h_keeper_stash' && !this.m.flags.harbor_stash_done) {
        this.m.flags.harbor_stash_done = true;
        this.room.giveXp(60, 'Тайник смотрителя Тихой Гавани');
        this.m.sync();
      }
    }
    return why;
  }
  /** Почему ящик не открыть: нечего искать, замок без ключа и навыка; '' — открывается */
  lockOf(p: Player, c: Container): string {
    if (c.needs && !this.m.knows(c.needs)) return 'нечего искать';
    if (c.lock && !(c.key && p.inv[c.key])) {
      const [sk, req] = c.lock, v = valueOf(p, sk);
      if (v < req) return `Заперто: нужно ${sk} ${req}${c.key ? ` или ${ITEMS[c.key]?.name ?? 'ключ'}` : ''} (у ${p.name} — ${v})`;
    }
    return '';
  }
  /** Взял чужое на глазах — розыск */
  stealFrom(p: Player, c: Container) { if (c.owner) { const w = this.witness(p, c.owner); if (w) this.setWanted(c.owner, w); } }

  // ——— взаимодействия мест ———
  /** Перехват E у точек мест: true — обработано здесь */
  use(p: Player, it: Interactable): boolean {
    if (!it.place) return false;
    const r = this.room, deny = (text: string) => { r.fx.push({ k: 'deny', id: it.id, text }); return true; };
    if (it.shop) {
      const shop = SHOPS[it.shop];
      if (!this.wanted(shop?.town)) return false;
      const d = dwellerOf(it.id);
      if (d && d.id === TOWNS[shop.town!].elder) { this.m.openDialog(p, d.id); return true; }   // староста-торговец (Ефим) — сразу о штрафе
      return deny(`Воров не обслуживаем. Штраф — старосте: ${TOWNS[shop.town!].name}`);
    }
    if (/^pl_[a-z]/.test(it.id)) { const why = this.tales.use(p, it); return why === null ? false : why ? deny(why) : true; }   // истории малых мест
    if (it.id.startsWith('volna_') && !it.npc) { const why = this.volna.use(p, it); return why ? deny(why) : true; }
    if (it.id.startsWith('m09_')) { const why = this.m09.use(p, it); return why === null ? false : why ? deny(why) : true; }   // возвращение в Убежище 67
    if (it.id.startsWith('m12_')) { const why = this.m12.use(p, it); return why === null ? false : why ? deny(why) : true; }   // башня и «Стрекоза»
    if (it.id.startsWith('h4_') && !it.npc) { const why = this.h4.use(p, it); return why === null ? false : why ? deny(why) : true; }   // хранилище Смотрителей
    if (it.id.startsWith('h3_')) { const why = this.h3.use(p, it); return why === null ? false : why ? deny(why) : true; }   // ограбление «Арсенал-9»
    if (it.id.startsWith('h2_')) { const why = this.h2.use(p, it); return why === null ? false : why ? deny(why) : true; }   // ограбление «Первый Атомный»
    if (it.id.startsWith('h1_')) { const why = this.h1.use(p, it); return why === null ? false : why ? deny(why) : true; }   // ограбление «Золотой Телец»
    if (it.id.startsWith('m10_')) { const why = this.m10.use(p, it); return why === null ? false : why ? deny(why) : true; }   // отель «Зенит»
    if (it.id.startsWith('m14_')) { const why = this.m14.use(p, it); return why === null ? false : why ? deny(why) : true; }   // плотина «Ясное»
    if (/^(m13|v12)_/.test(it.id)) { const why = this.m13.use(p, it); return why === null ? false : why ? deny(why) : true; }   // Убежище 12
    if (it.id.startsWith('m11_')) { const why = this.m11.use(p, it); return why === null ? false : why ? deny(why) : true; }
    if (/^m0[3678]_/.test(it.id) && !it.npc) { const why = this.story.use(p, it); return why === null ? false : why ? deny(why) : true; }
    if (it.id.startsWith('efir_') && !it.npc) { const why = r.legends.mednogorsk.efir.use(p, it); return why ? deny(why) : true; }
    if (it.id.startsWith('pocket_')) {
      if (p.looted.has(it.id)) return deny('Карманы уже пусты');
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Обчистить карманы' }; return true;
    }
    if (it.id.startsWith('cage_')) {
      const m = this.m.method(p, it)!;
      p.use = { id: it.id, t: 0, hold: m.hold, how: m.how };
      if (m.alarm) this.alarmWheel(p);
      return true;
    }
    if (it.id === 'wish_well') {
      if ((p.inv.caps ?? 0) < 1) return deny('Нет даже крышки');
      p.use = { id: it.id, t: 0, hold: it.hold, how: '' }; return true;
    }
    if (it.id.startsWith('kl_b_')) { p.use = { id: it.id, t: 0, hold: it.hold, how: '' }; return true; }
    if (it.id.startsWith('puddle_')) {
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Набрать воды' }; return true;
    }
    if (it.id.startsWith('harbor_note_')) {
      p.use = { id: it.id, t: 0, hold: it.hold, how: 'Прочитать записку' }; return true;
    }
    if (it.id === 'bomb_izdelie' || it.id.startsWith('order_') || it.id === 'iz_bell' || it.id === 'iz_hatch' || it.id.startsWith('tape_') || it.id.startsWith('journal_') || it.id.startsWith('show_') || it.id.startsWith('l03_') || it.id.startsWith('l04_') || it.id.startsWith('l06_') || it.id.startsWith('oko_') || it.id.startsWith('altyn_') || it.id.startsWith('l09_') || it.id.startsWith('vityaz_') || it.id.startsWith('home_') || it.id === 'evsey_map_board' || it.id === 'nyura_post_wall' || it.id.startsWith('union_') || it.id.startsWith('zavtra_') || it.id.startsWith('vault_')) {
      if (it.hold <= 0) { this.complete(p, it, ''); return true; }
      p.use = { id: it.id, t: 0, hold: it.hold, how: '' }; return true;
    }
    if (this.room.routine.use(p, it)) return true;
    return false;
  }
  // ——— ворота «Колеса»: сперва окрик и разговор с привратником, стрельба — только если лезть дальше ———
  private wheelHail = 0; private inWheel = new Map<string, number>();
  /** Сколько даётся, чтобы выйти за ворота после окрика, с */
  static WHEEL_GRACE = 5;
  /** Игрок только что зашёл на «Колесо» без спроса: пока идёт отсчёт, рейдеры не стреляют */
  wheelGrace(id: string) { const t = this.inWheel.get(id); return t !== undefined && t < Towns.WHEEL_GRACE; }
  private wheelAlert() { return this.room.enemies.some(e => e.tag.startsWith('wild:wheel') && e.state !== ES.Dead && e.alert > 0); }
  private wheelWar() {
    for (const e of this.room.enemies) if (e.tag.startsWith('wild:wheel') && e.state !== ES.Dead) { e.passive = false; e.alert = Math.max(e.alert, 12); }
  }
  private wheel(ps: Player[]) {
    const md = this.room.legends.mednogorsk; this.wheelHail = Math.max(0, this.wheelHail - DT);
    if (this.m.flags.kingDead || this.m.flags.wheel_ally || this.m.flags.m07_race_active || md.isL09Blown() || md.isL09Undercover()) { this.inWheel.clear(); return; }
    const war = this.wheelAlert(), [gx, gz] = WHEEL_RZHAVY;
    for (const p of ps) {
      const inside = p.s.x > WHEEL.x0 - 0.5 && p.s.x < WHEEL.x1 + 0.5 && p.s.z > WHEEL.z0 - 0.5 && p.s.z < WHEEL.z1 + 0.5;
      if (!inside) {
        this.inWheel.delete(p.id);
        if (!war && !this.wheelHail && Math.hypot(p.s.x - gx, p.s.z - gz) < 16) { this.wheelHail = 45; this.m.say('Ржавый', 'Эй, стой! Сперва ко мне. Мимо меня в ворота не ходят.'); }
        continue;
      }
      const was = this.inWheel.get(p.id), t = (was ?? -DT) + DT; this.inWheel.set(p.id, t);
      if (war) continue;
      if (was === undefined) this.m.say('Ржавый', `Куда прёшь, ${p.name}?! Назад за ворота, считаю до пяти!`);
      else if (was < Towns.WHEEL_GRACE && t >= Towns.WHEEL_GRACE) { this.m.say('Ржавый', 'Сам напросился. Огонь!'); this.room.fx.push({ k: 'deny', id: 'wheel', text: 'Вы зашли на «Колесо» без спроса. Рейдеры стреляют' }); this.wheelWar(); }
    }
  }
  // ——— Застава Хмыря: сперва окрик и разговор у шлагбаума, стрельба — только при прорыве или отказе ———
  private hmyrHail = 0; private inHmyr = new Map<string, number>();
  static HMYR_GRACE = 5;
  hmyrGrace(id: string) { const t = this.inHmyr.get(id); return t !== undefined && t < Towns.HMYR_GRACE; }
  private hmyrAlert() { return !!this.m.flags.hmyr_hostile || this.room.enemies.some(e => e.tag.startsWith('wild:hmyr') && e.state !== ES.Dead && e.alert > 0); }
  private hmyrWar() {
    this.m.flags.hmyr_hostile = true;
    delete this.m.flags.hmyr_pass;
    for (const e of this.room.enemies) if (e.tag.startsWith('wild:hmyr') && e.state !== ES.Dead) { e.passive = false; e.alert = Math.max(e.alert, 14); }
    this.m.sync();
  }
  private hmyr(ps: Player[]) {
    this.hmyrHail = Math.max(0, this.hmyrHail - DT);
    const f = this.m.flags;
    if (f.hmyr_pass || f.hmyr_hostile) { this.inHmyr.clear(); return; }
    const war = this.hmyrAlert(), [bx, bz] = HMYR_BOSS_POS;
    for (const p of ps) {
      const inside = p.s.x > HMYR_ZONE.x0 && p.s.x < HMYR_ZONE.x1 && p.s.z > HMYR_ZONE.z0 && p.s.z < HMYR_ZONE.z1;
      if (!inside) {
        this.inHmyr.delete(p.id);
        if (!war && !this.hmyrHail && Math.hypot(p.s.x - bx, p.s.z - bz) < 16) {
          this.hmyrHail = 45;
          this.m.say('Хмырь', 'Эй, стоять! Застава Хмыря — сперва ко мне к шлагбауму.');
        }
        continue;
      }
      const was = this.inHmyr.get(p.id), t = (was ?? -DT) + DT; this.inHmyr.set(p.id, t);
      if (war) continue;
      if (was === undefined) this.m.say('Хмырь', `Куда полез без оплаты, ${p.name}?! Назад за шлагбаум, считаю до пяти!`);
      else if (was < Towns.HMYR_GRACE && t >= Towns.HMYR_GRACE) {
        this.m.say('Хмырь', 'Зайцы на заставе! Огонь!');
        this.room.fx.push({ k: 'deny', id: 'hmyr', text: 'Вы прорвались через Заставу Хмыря без уговора. Гарнизон стреляет' });
        this.hmyrWar();
      }
    }
  }
  /** Бьют замок клетки — на шум сбегается всё Колесо */
  alarmWheel(p: Player) {
    for (const e of this.room.enemies) if (WHEEL_GROUPS.some(g => e.tag === `wild:${g}`) && e.state !== ES.Dead) { e.passive = false; e.alert = Math.max(e.alert, 12); }
    this.m.say(p.name, 'Звон на всё Колесо. Сейчас набегут!');
  }
  /** Сколько нот песни сыграно верно (общий счёт отряда) */
  private notes = 0;
  /** Дерево жажды: отряд звенит бутылками; вся песня подряд — в колодец возвращается вода */
  private bottle(p: Player, n: Note) {
    const r = this.room, f = this.m.flags; r.fx.push({ k: 'ding', n }); if (f.kl_water) return; const was = this.notes; this.notes = n === SONG[was] ? was + 1 : n === SONG[0] ? 1 : 0;
    if (this.notes === 3) this.m.say(p.name, 'В колодце что-то булькнуло. Продолжаем.'); else if (was > 1 && this.notes < was) this.m.say(p.name, 'Сбились. Внизу опять тихо. Сначала.');
    if (this.notes < SONG.length) return; this.notes = 0; f.kl_song = f.kl_water = true; r.giveXp(150, 'В Сухом Ключе снова вода');
    for (const q of r.players.values()) if (Math.hypot(q.s.x - TREE.x, q.s.z - TREE.z) < 30) r.give(q, { water: 2 }, 'колодец'); this.m.say('Дед Митрич', 'Бьёт! Ключ бьёт! Люди, сюда! Несите всё, во что можно налить!'); this.m.sync();
  }
  complete(p: Player, it: Interactable, how: string): boolean {
    if (!it.place) return false;
    const r = this.room, f = this.m.flags;
    if (/^pl_[a-z]/.test(it.id) && !it.to) { this.tales.complete(p, it.id); return true; }
    if (it.id.startsWith('volna_')) { this.volna.complete(p, it.id); return true; }
    if (it.id === 'zq_tank') { this.m.plateau.quests.tank.complete(p, how); return true; }   // люк бака (Z11)
    if (it.id.startsWith('zr_')) { this.m.plateau.quests.armory.complete(p, it); return true; }   // двойное дно (Z08)
    if (it.id.startsWith('zs_')) { this.m.plateau.quests.uprising.complete(p, it.id); return true; }   // мешки и щиток пулемёта (Z09)
    if (it.id.startsWith('zn_')) { this.m.plateau.entry.complete(p, it.id); return true; }   // бочка с двойным дном (Z01)
    if (it.id.startsWith('zo_')) { this.m.plateau.opening.complete(p, it.id); return true; }   // счётный пост и помост Открытия
    if (it.id.startsWith('m11_')) { this.m11.complete(p, it.id); return true; }
    if (it.id.startsWith('m09_')) { this.m09.complete(p, it.id); return true; }
    if (it.id.startsWith('m12_')) { this.m12.complete(p, it.id); return true; }
    if (it.id.startsWith('h4_')) { this.h4.complete(p, it.id); return true; }
    if (it.id.startsWith('h3_')) { this.h3.complete(p, it.id); return true; }
    if (it.id.startsWith('h2_')) { this.h2.complete(p, it.id); return true; }
    if (it.id.startsWith('h1_')) { this.h1.complete(p, it.id); return true; }
    if (it.id.startsWith('m10_')) { this.m10.complete(p, it.id); return true; }
    if (it.id.startsWith('m14_')) { this.m14.complete(p, it.id); return true; }
    if (/^(m13|v12)_/.test(it.id)) { this.m13.complete(p, it.id); return true; }
    if (/^m0[3678]_/.test(it.id) && this.story.complete(p, it.id)) return true;
    if (it.id.startsWith('efir_')) { r.legends.mednogorsk.efir.complete(it.id); return true; }
    if (it.id.startsWith('pocket_')) {
      const d = dwellerOf(it.id)!;
      if (Math.random() < pocketChance(valueOf(p, 'Проворство'), p.crouch)) {
        p.looted.add(it.id); r.give(p, { ...POCKETS[it.id] }, d.name); r.giveXp(10, 'Карманная кража');
        if (d.town) { const w = this.witness(p, d.town, d.id); if (w) this.setWanted(d.town, w); }
      } else {
        r.fx.push({ k: 'deny', id: it.id, text: `${d.name} заметил руку в кармане` });
        if (d.town) this.setWanted(d.town, d.name);
      }
      return true;
    }
    if (it.id === 'cage_senka' || it.id === 'cage_rita') {
      const who = it.id === 'cage_senka' ? 'senka' : 'rita';
      if (f[`freed_${who}`]) return true;
      f[`freed_${who}`] = true;
      r.giveXp(50, who === 'senka' ? 'Освободили Сеньку' : 'Освободили Риту');
      this.m.say(who === 'senka' ? 'Сенька' : 'Торговка Рита', who === 'senka'
        ? 'Свобода! Бегу к бабушке в Сухой Ключ — заходите, она отблагодарит!'
        : 'Ну наконец-то. Открою лавку на Горе Мусора — для вас скидок не обещаю, но товар будет. А в Тихой Гавани, у дальнего трейлера, моя заначка. Берите, заслужили.');
      this.m.sync(); return true;
    }
    if (it.id.startsWith('kl_b_')) { this.bottle(p, it.id.slice(5) as Note); return true; }
    if (it.id === 'wish_well') {
      r.take(p, 'caps', 1);
      r.legends.p46.ark.on(p, { do: 'ark_well_coin' });
      const x = Math.random();
      if (x < 0.04) { r.give(p, { caps: 30 }, 'колодец'); this.m.say(p.name, 'Из колодца со звоном вылетела горсть крышек. Колодец вернул долг!'); }
      else if (x < 0.12) { r.give(p, { ammo10: 10 }, 'колодец'); this.m.say(p.name, 'Со дна поднялась ржавая банка с патронами. Странный колодец.'); }
      else this.m.say(p.name, ['Плюх. Тишина. Желание принято.', 'Крышка звякнула о сухое дно.', 'Где-то внизу кто-то сказал «спасибо». Наверное, эхо.'][Math.floor(Math.random() * 3)]);
      return true;
    }
    if (it.id.startsWith('puddle_')) {
      r.give(p, { dirty_water: 1 }, 'лужа');
      return true;
    }
    if (it.id.startsWith('harbor_note_')) {
      const NOTES_TEXT: Record<string, string> = {
        harbor_note_1: 'Страница 1 (14 октября): «В Тихой Гавани договорились не запирать калитки. Вода в бочке пока чистая, фонари жжём по очереди. Кто придёт с дороги — стучи, не входи.»',
        harbor_note_2: 'Страница 2 (3 ноября): «Нас осталось шестеро. У Савелия кожа пошла пятнами, но он всё ещё чинит крышу у третьего трейлера. Решили не уходить — здесь наш дом.»',
        harbor_note_3: 'Страница 3 (19 декабря): «Голоса охрипли, пальцы не слушаются. Я сложил револьвер, лекарства и общую кассу в сейф у восточной водонапорной бочки. Живому человеку пригодится.»',
        harbor_note_4: 'Страница 4 (схема): «Стальной сейф спрятан прямо у южной опоры водонапорной бочки. Замок не заперт — просто проверни ручку.»',
      };
      f[it.id] = true;
      const count = ['harbor_note_1', 'harbor_note_2', 'harbor_note_3', 'harbor_note_4'].filter(k => f[k]).length;
      if (it.id === 'harbor_note_3' || it.id === 'harbor_note_4' || count >= 3) f.harbor_stash_open = true;
      this.m.say('Дневник смотрителя', NOTES_TEXT[it.id] ?? '');
      if (count >= 4 && !f.harbor_notes_xp) {
        f.harbor_notes_xp = true;
        r.giveXp(80, 'Собраны все страницы дневника Тихой Гавани');
      }
      this.m.sync();
      return true;
    }
    if (it.id === 'bomb_izdelie') {
      const state = r.legends.get('izdelie_bomb');
      if (state === 'dead' || state === 'defused') { this.m.say(p.name, '«Изделие № 7» молчит. Провода обесточены.'); return true; }
      if (state === 'sun') { this.m.say(p.name, 'Корпус тёплый, внутри ровно гудит «Солнце-2».'); return true; }
      if (state === 'blown') { this.m.say(p.name, 'Стеклянная воронка всё ещё дымится.'); return true; }
      // Если игрок поговорил с Фитилём или имеет допуск шерифа — открываем панель выбора действий у лючка бомбы
      if (r.legends.get('izdelie_permit') || r.legends.get('fitil_offer')) {
        p.client?.send('panel', { kind: 'bomb', id: 'l01' });
        return true;
      }
      this.bombWarn++;
      if (this.bombWarn === 1) {
        this.m.say('Шериф Лаптев', 'Руки прочь от «Изделия № 7»! Ещё раз тронете без допуска — пойдёте под замок.');
        r.fx.push({ k: 'deny', id: it.id, text: 'Предупреждение: не трогать бомбу без допуска шерифа Лаптева' });
      } else {
        this.setWanted('izdelie', 'Шериф Лаптев');
      }
      return true;
    }
    if (it.id === 'order_bench') { r.power.service(p); return true; }
    if (it.id === 'order_tag') { if (!f.order_tag) { f.order_tag = true; r.give(p, { caps: 18, ammo10: 12 }, 'связной Ордена'); this.m.say(p.name, 'Планшет связного Ордена. На корпусе номер и имя: Лис.'); this.m.sync(); } return true; }
    if (it.id === 'order_wreck') {
      if (f.order_core) return true; f.order_core = true; r.give(p, { power_cell: 1 }, 'дозор Ордена'); r.giveXp(60, 'Ячейка дозора');
      this.m.say(p.name, 'Ячейка тёплая. На внутренней стороне нагрудника выцарапано: «Кремень. Если нашли — отнесите Ворону».'); this.m.sync(); return true;
    }
    if (it.id === 'iz_bell') {
      if (!isBetween(r.worldTime, IZDELIE_BELL_WINDOW.from, IZDELIE_BELL_WINDOW.to)) {
        this.m.say('Колокол Сторожей', 'Тонкий жестяной звон разнёсся над воронкой. Вечерний звон собирают в 20:00 (с 19:30 до 21:00).');
        return true;
      }
      this.bellRings.set(p.id, this.m.t);
      const recent = [...this.bellRings.entries()].filter(([, t]) => this.m.t - t <= 8).map(([id]) => id);
      const duo = recent.length >= 2;
      const targets = duo ? recent.map(id => r.players.get(id)).filter((x): x is Player => !!x) : [p];
      for (const pl of targets) {
        if (!(pl.inv.silence_ribbon > 0)) r.give(pl, { silence_ribbon: 1 }, 'Сестра Мирра');
      }
      r.giveXp(duo ? 30 : 15, duo ? 'Вечерний звон вдвоём' : 'Вечерний звон');
      this.m.say('Сестра Мирра', duo
        ? 'Два удара — один ритм. Примите Ленты Тишины; пусть берегут вас от фона.'
        : 'Колокол услышан. Возьмите Ленту Тишины — она смягчит фон пустоши.');
      return true;
    }
    if (it.id === 'iz_hatch') {
      r.legends.l01.ensureTimer(); r.legends.l01.startSunPower(p);
      return true;
    }
    if (it.id.startsWith('tape_')) {
      r.legends.findTape(p, it.id.slice(5));
      return true;
    }
    if (it.id.startsWith('journal_')) {
      r.legends.findJournal(p, it.id.slice(8));
      return true;
    }
    // Шоу «Счастливый билет» (Ш2–Ш4)
    if (it.id === 'show_kiosk') { r.legends.show.on(p, { do: 'open', panel: 'kiosk' }); return true; }
    if (it.id === 'show_bets') { r.legends.show.on(p, { do: 'open', panel: 'bets' }); return true; }
    if (it.id === 'show_stage') { r.legends.show.on(p, { do: 'open', panel: 'stage' }); return true; }
    if (it.id === 'show_log') { r.legends.show.on(p, { do: 'read_log' }); return true; }
    if (it.id === 'show_safe') { r.legends.show.on(p, { do: 'steal_safe' }); return true; }
    if (it.id === 'show_bar_tv') { r.legends.show.on(p, { do: r.legends.get('show_tv_fixed') ? 'open' : 'fix_tv', panel: 'tv' }); return true; }
    if (it.id === 'show_bar_board') { r.legends.show.on(p, { do: 'open', panel: 'board' }); return true; }
    if (it.id === 'show_meteor') { r.legends.show.on(p, { do: 'open', panel: 'stage' }); return true; }
    // П4–П6 (Суд, Почта, Ковчег)
    if (it.id === 'l03_tribune') { r.legends.p46.court.on(p, { do: 'court_open' }); return true; }
    if (it.id.startsWith('l03_fact_')) { r.legends.p46.court.inspectFact(p, it.id.slice(4)); return true; }
    if (it.id === 'l04_nyura_post') { r.legends.p46.mail.on(p, { do: 'mail_open' }); return true; }
    if (it.id === 'l06_ark_hatch') { r.legends.p46.ark.on(p, { do: 'ark_descend' }); return true; }
    if (it.id === 'l06_zoya_outside' || it.id.startsWith('l06_bed_')) { r.legends.p46.ark.on(p, { do: 'ark_open' }); return true; }
    // П7–П12 (Медногорск: Око, Алтын, Чужое лицо, Витязь, Стрела, Помнящие)
    if (r.legends.mednogorsk.interact(p, it.id)) return true;
    // П13–П14 (Карта Евсея, дома и тайники)
    if (r.legends.homes.useInteract(p, it.id)) return true;
    // П15–П17 (Союз Южных Общин / Пост «Элеватор»)
    if (it.id.startsWith('union_')) {
      const tabMap: Record<string, string> = {
        union_kpp: 'r06', union_exchange: 'r02', union_elections: 'r01', union_archive: 'r05',
        union_treaty_table: 'r07', union_boundary_post: 'r04', union_surrender_post: 'laws',
        union_board: 'board', union_vault: 'heist', union_drezina: 'heist', union_gora: 'r02',
      };
      const un = r.legends.union;
      if (it.id.startsWith('union_track_')) { un.r03InspectClue(p, it.id.slice(12)); return true; }
      if (it.id.startsWith('union_stake_')) { un.on(p, { do: 'union_open', tab: 'r04' }); return true; }
      if (it.id === 'union_lift' && !['scouted', 'distracted'].includes(un.heistStep)) { un.loadSack(p); return true; }
      // R02, ограбление в мире: каждый шаг делается у своего предмета, окно — только для ролей и плана
      if (it.id === 'union_lift') { un.r02HeistAction(p, 'jam_lift'); return true; }
      if (it.id === 'union_cashier') { un.r02HeistAction(p, 'distract'); return true; }
      if (it.id === 'union_vault_lock') { un.r02HeistAction(p, 'crack_vault'); return true; }
      if (it.id === 'union_drezina' && un.heistStep === 'vault_open') { un.r02HeistAction(p, 'loot_escape'); return true; }
      if (it.id === 'union_water') { un.waterBeds(p); return true; }
      if (it.id === 'union_photobooth') r.legends.union.on(p, { do: 'union_photo' });
      else r.legends.union.on(p, { do: 'union_open', tab: tabMap[it.id] ?? 'r02' });
      return true;
    }
    // П18–П23 (Город-казино «Прогресс»)
    if (it.id.startsWith('zavtra_')) {
      r.legends.zavtra.sendView(p);
      p.client?.send('panel', { kind: 'zavtra', id: it.id });
      return true;
    }
    // Убежища 156 / 174 / 189 / 163 (В0–В4)
    if (r.vaults.onInteract(p, it.id)) return true;
    if (this.room.routine.complete(p, it, how)) return true;
    return false;
  }

  // ——— диалоги ———
  /** С какой реплики начать разговор с жителем (розыск, награды); undefined — не житель мест */
  startNode(npc: string): string | undefined {
    const tree = PLACE_DIALOGS[npc]; if (!tree) return undefined;
    const dream = this.room.vaults.dream.startNode(npc); if (dream) return dream;   // сон Убежища 163
    if (npc.startsWith('v174_')) { this.room.vaults.count.mirror(); return v174Start(npc, this.m.flags) ?? 'start'; }   // Убежище 174
    if (npc.startsWith('m09_')) return m09Start(npc, this.m.flags) ?? 'start';
    if (npc.startsWith('m12_')) return m12Start(npc, this.m.flags) ?? 'start';
    if (/^h[1234]_/.test(npc)) return h4Start(npc, this.m.flags) ?? h3Start(npc, this.m.flags) ?? h2Start(npc, this.m.flags) ?? h1Start(npc, this.m.flags) ?? 'start';
    if (npc.startsWith('m10_')) return m10Start(npc, this.m.flags) ?? 'start';
    if (npc.startsWith('m14_')) return m14Start(npc, this.m.flags) ?? 'start';
    if (/^(m13|v12)_/.test(npc)) return m13Start(npc, this.m.flags) ?? 'start';   // Убежище 12
    if (npc === 'derby_buksa') return derbyStart(this.m.flags);
    const tale = taleStart(npc, this.m.flags); if (tale) return tale;
    if (npc === 'leonya') return this.volna.startNode();
    if (npc === 'efir_mother') return this.room.legends.mednogorsk.efir.motherNode();
    const storyNode = this.story.startNode(npc); if (storyNode) return storyNode;
    const f = this.m.flags, town = (Object.keys(TOWNS) as Town[]).find(t => TOWNS[t].elder === npc);
    if (town && f[wantedFlag(town)] && tree.wanted) return 'wanted';
    if (npc === 'wheel_rzhavy') { const g = this.room.legends.mednogorsk.l09Gate(); return g.blown ? 'blown' : g.opened && g.mask ? 'inside' : g.disguise && g.tries < 2 ? (!g.mask ? 'face' : g.tries ? 'again' : 'sych') : 'start'; }
    if (npc === 'hmyr_boss') return f.hmyr_pass ? 'pass' : 'start';
    if (npc === 'rubezh') return f[wantedFlag('arsenal')] ? 'crime' : this.fortPass() ? 'start' : 'stop';
    if (npc === 'u_sergeant') return f.post3_pass ? 'start' : f.post3_photo ? 'photo' : f.post3_talk ? 'again' : 'stop';
    if (npc === 'bravina' && f.post3_pass && !f.post3_met) return 'intro';
    if (npc === 'voron') return f.order_in ? 'in' : f.order_core ? 'back' : f.order_trial ? 'wait' : 'start';
    if (npc === 'agafya' && f.freed_senka && !f.senka_paid) return 'senka_back';
    if (npc === 'mitrich' && f.kl_water) return f.kl_thanks ? 'wet' : 'water';
    if (npc === 'gaika' && f.kingDead && !f.king_paid) return 'bounty';
    return 'start';
  }
  endDialog(npc: string, end: string, sp: Player | undefined) {
    const r = this.room, f = this.m.flags;
    if (npc === 'bravina' && f.post3_pass && !f.post3_met) { f.post3_met = true; r.giveXp(40, 'Комиссар Бравина'); this.m.sync(); }
    if (end.startsWith('pl_')) { this.tales.dialogEnd(end, sp); return; }
    if (end.startsWith('volna_')) { this.volna.dialogEnd(end); return; }
    if (end.startsWith('m11_')) { this.m11.dialogEnd(end, sp); return; }
    if (end.startsWith('m09_')) { this.m09.dialogEnd(end, sp); return; }
    if (end.startsWith('m12_')) { this.m12.dialogEnd(end, sp); return; }
    if (end.startsWith('h4_')) { this.h4.dialogEnd(end); return; }
    if (end.startsWith('h3_')) { this.h3.dialogEnd(end, sp); return; }
    if (end.startsWith('h2_')) { this.h2.dialogEnd(end, sp); return; }
    if (end.startsWith('derby_')) { this.derby.dialogEnd(end); return; }
    if (end.startsWith('h1_')) { this.h1.dialogEnd(end, sp); return; }
    if (end.startsWith('m10_')) { this.m10.dialogEnd(end, sp); return; }
    if (end.startsWith('m14_')) { this.m14.dialogEnd(end, sp); return; }
    if (/^(m13|v12)_/.test(end)) { this.m13.dialogEnd(end, sp); return; }
    if (/^m0[3678]_/.test(end) && this.story.dialogEnd(end, sp)) return;
    if (end.startsWith('expo_') && this.m.plateau.expo.dialogEnd(end, sp)) return;   // КПП «Серпантин»: пропуска и грузовик
    if (end.startsWith('zcash_') && this.m.plateau.city.dialogEnd(npc, end, sp)) return;   // кассы и меняла «Прогресса»
    if (end.startsWith('z01_') && this.m.plateau.entry.dialogEnd(end, sp)) return;   // пять входов в город
    if (/^z1[24]_/.test(end) && this.m.plateau.opening.dialogEnd(end, sp)) return;   // миллионный посетитель и Открытие
    if (/^z(02|03|04|05|06|07|08|09|10|11|13)_/.test(end) && this.m.plateau.quests.dialogEnd(end, sp)) return;   // задания «Прогресса»: экскурсия, Книга, Секач, ипподром, ринг, афера, цех, квартира 58
    if (end.startsWith('efir_')) { r.legends.mednogorsk.efir.dialogEnd(end); return; }
    if (end.startsWith('v156_')) { r.vaults.v156DialogEnd(end, sp); return; }   // Убежище 156: исходы разговоров и совета
    if (end.startsWith('v189_')) { r.vaults.v189DialogEnd(end, sp); return; }   // Убежище 189: исходы разговоров, собрание у Автомата
    if (end.startsWith('v174_')) { r.vaults.count.dialogEnd(end, sp); return; }   // Убежище 174: ходок, День Счёта, ярус «Д»
    if (end.startsWith('v163_')) { r.vaults.dream.dialogEnd(end); return; }   // Убежище 163: сон
    switch (end) {
      case 'fine': { const t = (Object.keys(TOWNS) as Town[]).find(t => TOWNS[t].elder === npc); if (t) this.clearWanted(t); r.giveXp(10, 'Уладили дело со старостой'); return; }
      case 'l09_gate': if (sp) r.legends.mednogorsk.l09PassGate(sp, 0); return;
      case 'l09_gate_doubt': if (sp) r.legends.mednogorsk.l09PassGate(sp, 35); return;
      case 'l09_gate_again': if (sp) r.legends.mednogorsk.l09PassGate(sp, 50); return;
      case 'l09_gate_blown': r.legends.mednogorsk.l09GateBlown(); return;
      case 'wheel_fight': this.wheelWar(); return;
      case 'wheel_turn': this.wheelHail = 60; return;
      case 'hmyr_pay':
      case 'hmyr_talk':
      case 'hmyr_fix': {
        if (!f.hmyr_pass) {
          f.hmyr_pass = true;
          delete f.hmyr_hostile;
          for (const e of r.enemies) if (e.tag.startsWith('wild:hmyr') && e.state !== ES.Dead) { e.passive = true; e.alert = 0; e.target = ''; e.state = ES.Idle; }
          r.giveXp(end === 'hmyr_fix' ? 60 : end === 'hmyr_talk' ? 50 : 30, 'Проезд через Заставу Хмыря');
          this.m.sync();
        }
        return;
      }
      case 'hmyr_fight': this.hmyrWar(); return;
      case 'hmyr_turn': this.hmyrHail = 60; return;
      case 'hutor_start': {
        if (!f.hutor_job) {
          f.hutor_job = true;
          this.hutorPests();
          this.m.sync();
        }
        return;
      }
      case 'hutor_send_honey': {
        if (!f.hutor_honey_sent) {
          f.hutor_honey_sent = true;
          r.reward({ caps: 50, honey: 2 }, 'Улька');
          r.giveXp(50, 'Защита пасеки');
          this.m.sync();
        }
        return;
      }
      case 'hutor_deliver': {
        if (!f.hutor_done) {
          f.hutor_done = true;
          if (sp && (sp.inv.honey ?? 0) > 0) r.take(sp, 'honey', 1);
          r.reward({ caps: 80, stim: 2 }, 'Староста Агафья');
          r.giveXp(100, 'Мёд доставлен в Сухой Ключ');
          this.m.sync();
        }
        return;
      }
      case 'order_seen': f.order_seen = true; this.m.sync(); return;
      case 'order_pass': if (f.order_pass) return; f.order_pass = true; r.giveXp(40, 'Пропуск в форт'); this.m.sync(); return;
      case 'order_fine': this.clearWanted('arsenal'); return;
      case 'order_trial': f.order_trial = true; this.m.sync(); return;
      case 'order_join': if (f.order_in) return; f.order_in = true; r.reward({ caps: 80 }, 'Командор Ворон'); r.giveXp(150, 'Послушники Ордена'); this.m.sync(); return;
      case 'senka_job': f.senka_job = true; this.m.sync(); return;
      case 'king_job': f.king_job = true; this.m.sync(); return;
      case 'senka_reward': if (f.senka_paid) return; f.senka_paid = true; r.reward({ caps: 120, stim: 1 }, 'Староста Агафья'); r.giveXp(100, 'Сенька дома'); this.m.sync(); return;
      case 'king_bounty': if (f.king_paid) return; f.king_paid = true; r.reward({ caps: 200 }, 'Голова Гайка'); r.giveXp(100, 'Награда за Короля'); this.m.sync(); return;
      case 'convoy_trade': if (sp && this.convoyHere()) { sp.client?.send('panel', { kind: 'shop', id: 'convoy' }); this.m.eco.sendShop(sp, 'convoy'); } return;
      case 'convoy_yield': this.convoyYield(); return;
      case 'convoy_fight': this.convoyFight(); return;
      // Жгут: обещали отнести тетрадь на вышку; узнали, что он сын шерифа
      case 'zhgut_poems_hint': r.legends.set('zhgut_poems_hint', true); return;
      case 'zhgut_secret_known': r.legends.setMany({ zhgut_secret_known: true, knows_zhgut_is_laptev_son: true }); return;
      case 'iz_permit': r.legends.set('izdelie_permit', true); r.giveXp(25, 'Допуск к «Изделию № 7»'); return;
      case 'iz_yolka_board': if (sp && !sp.inv.yolka_board) { r.give(sp, { yolka_board: 1 }, 'Мастер Ёлка'); r.legends.set('izdelie_board', true); r.giveXp(25, 'Плата Ёлки'); } return;
      case 'iz_penance': this.clearWanted('izdelie'); r.giveXp(10, 'Покаяние в часовне'); return;
      case 'pyl_hush': if (!f.pyl_busted) { f.pyl_busted = true; r.reward({ caps: 20 }, 'Аристарх Пыль'); r.giveXp(20, 'Раскусили подделку Пыля'); this.m.sync(); } return;
      case 'fitil_talk': r.legends.set('fitil_offer', true); return;
      case 'evsey_open_map': if (sp) r.legends.homes.on(sp, { do: 'homes_open_map' }); return;
      case 'post3_start': f.post3_job = f.post3_talk = true; this.m.sync(); return;
      case 'post3_pass': r.legends.union.issuePass(); return;
      case 'union_open_rumors': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'rumors' }); return;
      case 'union_open_money': f.r02_job = true; this.m.sync(); if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'money' }); return;
      case 'union_open_board': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'board' }); return;
      case 'union_open_r01': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r01' }); return;
      case 'union_open_r02': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r02' }); return;
      case 'union_open_r03': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r03' }); return;
      case 'union_open_r04': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r04' }); return;
      case 'union_open_r05': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r05' }); return;
      case 'union_open_r06': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r06' }); return;
      case 'union_open_r07': if (sp) r.legends.union.on(sp, { do: 'union_open', tab: 'r07' }); return;
    }
  }

  /** Выстрел в посёлке «Изделие» во время полуденной сирены («тихий час») → немедленный розыск */
  onQuietHourShot(p: Player) {
    this.m.say('Шериф Лаптев', `В тихий час — ни выстрела, ${p.name}! Ополчение, задержать!`);
    this.setWanted('izdelie', 'Шериф Лаптев');
  }

  // ——— торговый обоз (событие 'convoy') ———
  convoyHere() { return this.m.events.ev?.kind === 'convoy' && this.convoy().length > 0; }
  convoy() { return this.room.enemies.filter(e => e.tag === 'ev' && e.state !== ES.Dead && !this.fleeing.has(e.id)); }
  convoyPos(): [number, number] | null {
    const t = this.room.enemies.find(e => e.tag === 'ev' && e.def.id === 'convoy_trader' && e.state !== ES.Dead), ev = this.m.events.ev;
    return t ? [t.x, t.z] : ev ? [ev.x, ev.z] : null;
  }
  /** Обоз на привале: обозник и охрана — мирные, пока их не тронуть */
  spawnConvoy(x: number, z: number) {
    const r = this.room, [, k] = r.scale();
    const add = (type: string, ex: number, ez: number) => { const e = r.spawnAt(ENEMIES[type], ex, ez, { passive: true }); e.tag = 'ev'; };
    add('convoy_trader', x + 1.6, z);
    for (let i = 0; i < Math.max(2, Math.round(2 * k)); i++) add('convoy_guard', x - 1.5 + Math.cos(i * 2.3) * 3, z + Math.sin(i * 2.3) * 3);
  }
  /** Отдали груз без боя: тюк на землю, обоз уходит */
  convoyYield() {
    const r = this.room, ev = this.m.events.ev; if (!ev || ev.kind !== 'convoy') return;
    r.drops.push({ id: r.nextDropId++, x: ev.x, z: ev.z, items: { ...CONVOY_PACK } }); r.sendDrops();
    for (const e of this.convoy()) { this.fleeing.add(e.id); e.passive = true; }
    r.giveXp(50, 'Обоз отдал груз');
    this.m.events.end('Тюк на земле, обоз — к горизонту. Савва оглядывается и плюёт.', 'Пустошь');
  }
  convoyFight() {
    for (const e of this.convoy()) { e.passive = false; e.alert = Math.max(e.alert, 10); }
    this.m.say('Обозник Савва', 'Ну, синие, сами напросились!');
  }

  // ——— события боя ———
  onEnemyHurt(e: Enemy) {
    if (e.tag.startsWith('h1_')) { this.h1.onHurt(e); return; }
    if (e.tag.startsWith('h3_')) { this.h3.onHurt(e); return; }
    if (e.tag.startsWith('h2_')) { this.h2.onHurt(e); return; }
    if (e.tag.startsWith('efir_')) this.room.legends.mednogorsk.efir.onHurt(e);
    this.story.onEnemyHurt(e); this.tales.onHurt(e);
    if (e.tag.startsWith('wild:hmyr') && !this.m.flags.hmyr_hostile) { this.hmyrWar(); return; }
    if (!e.passive) return;
    const t = TOWN_OF_TAG.get(e.tag);
    if (t) { this.setWanted(t, e.def.name); return; }
    if (e.tag === 'ev' && this.m.events.ev?.kind === 'convoy' && !this.fleeing.has(e.id)) this.convoyFight();
  }
  /** Псы у ульев, пока не прогнаны. Зовётся и из update: после гибели отряда или перезапуска псы возвращаются */
  private hutorPests() {
    if (this.room.enemies.some(e => e.tag === 'hutor_pest' && e.state !== ES.Dead)) return;
    for (const [x, z] of [[1265, 622], [1269, 625], [1273, 623]]) this.room.spawnAt(ENEMIES.dog, x, z).tag = 'hutor_pest';
  }
  onEnemyKilled(e: Enemy) {
    this.fleeing.delete(e.id); this.volna.onKilled(e); if (e.tag.startsWith('h1_')) this.h1.onKilled(e); if (e.tag.startsWith('h2_')) this.h2.onKilled(e); if (e.tag.startsWith('h3_')) this.h3.onKilled(e); this.story.onEnemyKilled(e);
    this.room.legends.mednogorsk.onEnemyKilled(e);
    if (e.tag === 'hutor_pest' && !this.m.flags.hutor_pests_done && !this.room.enemies.some(o => o.tag === 'hutor_pest' && o.state !== ES.Dead && o.id !== e.id)) {
      this.m.flags.hutor_pests_done = true;
      this.room.giveXp(60, 'Дикие псы у пасеки прогнаны');
      this.m.say('Улька', 'Получилось! Псы убрались прочь, ульи целы. Подойдите ко мне!');
      this.m.sync();
    }
    if (e.def.id === 'tireking' && !this.m.flags.kingDead) {
      this.m.flags.kingDead = true;
      this.m.say('Король Покрышек', 'Моё… Колесо…');
      this.room.giveXp(150, 'Король Покрышек повержен'); this.m.sync();
    }
    if (e.tag === 'ev' && this.m.events.ev?.kind === 'convoy' && !this.convoy().length) {
      this.room.giveXp(40, 'Разграбили обоз');
      this.m.events.end('Обоз «Медный путь» больше никуда не едет.', 'Пустошь');
    }
  }

  private walkT = 0;
  update() {
    this.tales.update(); this.volna.update(); this.m11.update(); this.m09.update(); this.m10.update(); this.m12.update(); this.h1.update(); this.h2.update(); this.h3.update(); this.h4.update(); this.derby.update(); this.m13.update(); this.m14.update(); this.story.update();
    const r = this.room, ps = [...r.players.values()].filter(p => p.state === PS.Ok && levelAt(p.s.x) === 4); this.fort(ps); this.post(ps); this.wheel(ps); this.hmyr(ps); this.zhgut(ps);
    // Сдвигаем точки взаимодействия жителей с распорядком (Изделие) по часам долины
    if (!this.walkT && this.m.flags.hutor_job && !this.m.flags.hutor_pests_done && ps.some(p => Math.hypot(p.s.x - 1269, p.s.z - 623) < 70)) this.hutorPests();
    if (--this.walkT < 0) { this.walkT = 9; moveWalkers(r.worldTime, id => [...this.m.talks.values()].some(t => t.npc === id)); }
    const nearest = (x: number, z: number) => Math.min(Infinity, ...ps.map(p => Math.hypot(p.s.x - x, p.s.z - z)));
    // ополчение: никого рядом — назад на пост; розыск снят — снова мирные
    for (const e of r.enemies) {
      const t = TOWN_OF_TAG.get(e.tag); if (!t || e.state === ES.Dead) continue;
      const hostile = this.fortHostile(t); if (!hostile && !e.passive) { e.passive = true; e.alert = 0; } if (hostile && e.passive && (t === 'arsenal' || t === 'elevator')) { e.passive = false; e.alert = 12; } if (e.def.static) continue;
      const [hx, hz] = e.home, away = Math.hypot(e.x - hx, e.z - hz);
      if ((e.passive || nearest(e.x, e.z) > HOME_FAR) && away > 0.8) {
        const [wx, wz] = r.waypoint(e, hx, hz); r.moveEnemy(e, wx, wz, e.def.speed * 0.6); e.yaw = Math.atan2(wx - e.x, wz - e.z); e.state = ES.Chase;
      }
    }
    // обоз уходит прочь от отряда и пропадает за горизонтом
    for (const e of r.enemies) {
      if (!this.fleeing.has(e.id) || e.state === ES.Dead) continue;
      const near = ps.reduce<Player | null>((b, p) => !b || Math.hypot(p.s.x - e.x, p.s.z - e.z) < Math.hypot(b.s.x - e.x, b.s.z - e.z) ? p : b, null);
      if (!near || Math.hypot(near.s.x - e.x, near.s.z - e.z) > FLEE_GONE) { r.enemies = r.enemies.filter(o => o !== e); this.fleeing.delete(e.id); continue; }
      let dx = e.x - near.s.x, dz = e.z - near.s.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      r.moveEnemy(e, e.x + dx * 3, e.z + dz * 3, e.def.speed * 0.8); e.yaw = Math.atan2(dx, dz); e.state = ES.Chase;
    }
  }
}
