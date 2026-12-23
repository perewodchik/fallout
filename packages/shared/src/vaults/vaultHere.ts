// Цель места: что делать в Убежищах 156, 163, 174 и 189, пока отряд внутри. Её показывают угол экрана, компас и пауза вместо
// цели с поверхности. Ушли наверх или дела кончились — null, и видна обычная цель. Считается по флагам мира, как quests.ts
import { DWELLERS } from '../places.ts';
import { dwellerPosAt } from '../legends/izdelie.ts';
import { levelAt } from '../world.ts';
import type { SideQuest } from '../quests.ts';
import { V156, V156_INTERACT } from './v156.ts';
import { V163_INTERACT } from './v163.ts';
import { V174, V174_INTERACT, BLOCKS174 } from './v174.ts';
import { V189, V189_INTERACT } from './v189.ts';

type P = [number, number];
type Step = { step: string; goal: string; hint?: string; at?: P[] };
export interface VaultHere { /** флаг мира: миссии, легенд или убежищ */ flag: (k: string) => unknown; worldTime: number; /** окно сна 163: кому помогли, что собрано */ dream?: { inDream?: boolean; helpedGuests?: number[]; fireItems?: string[] } | null }
/** Сколько отдыхающих 163 нужно для прощального костра и сколько вещей */
export const V163_GUESTS_NEED = 8, V163_FIRE_NEED = 5;

const pts = new Map([...V156_INTERACT, ...V163_INTERACT, ...V174_INTERACT, ...V189_INTERACT].map(i => [i.id, [i.x, i.z] as P]));
const pt = (id: string): P => { const p = pts.get(id); if (!p) throw new Error(`цель убежища: нет точки ${id}`); return p; };

/** На другом ярусе метка ведёт к лестнице, а не сквозь потолок */
function route(me: { x: number; z: number }, at: P[], tier: (x: number, z: number) => number, stairs: Record<string, { at: P; to: P }>): P[] {
  const from = tier(me.x, me.z), out = at.map(([x, z]): P => {
    const to = tier(x, z); if (to === from) return [x, z];
    const next = from + Math.sign(to - from), s = Object.values(stairs).find(s => tier(...s.at) === from && tier(...s.to) === next);
    return s ? s.at : [x, z];
  });
  return out.filter((p, i) => out.findIndex(q => q[0] === p[0] && q[1] === p[1]) === i);
}

export function vaultHere(me: { x: number; z: number }, c: VaultHere): SideQuest | null {
  const lv = levelAt(me.x), f = c.flag;
  const npc = (id: string): P => { const d = DWELLERS.find(d => d.id === id); if (!d) throw new Error(`цель убежища: нет жителя ${id}`); const p = dwellerPosAt(d, c.worldTime); return [p.x, p.z]; };
  const make = (vault: string, title: string, s: Step | null, at = s?.at ?? []): SideQuest | null => s && { id: `here${vault}`, title, step: s.step, goal: s.goal, hint: s.hint ?? '', at };
  if (lv === 6) { const s = here156(me, f, npc); return make('156', 'Убежище 156 · Тихий Эфир', s, route(me, s?.at ?? [], x => V156.tier(x), V156.stairs)); }
  if (lv === 7) { const s = here189(f, npc); return make('189', 'Убежище 189 · Чёт-Нечет', s, route(me, s?.at ?? [], (_, z) => V189.tier(z), V189.stairs)); }
  if (lv === 8 || lv === 9) return make('163', 'Убежище 163 · Сладкий Сон', here163(me, f, npc, lv === 9, c.dream));
  if (lv === 11) return make('174', 'Убежище 174 · Долгий Счёт', here174(f, npc));
  return null;
}

function here156(me: { x: number }, f: VaultHere['flag'], npc: (id: string) => P): Step | null {
  if (!f('v156_archive_unlocked') && me.x < 1552.5) return { step: 'portrait', goal: 'Откройте проход за портретом: кнопка под столом архива и выключатель лампы', hint: 'Жать почти разом. Вдвоём проще: каждый берёт своё', at: [pt('vault_156_archive_button'), pt('vault_156_archive_lamp')] };
  if ((f('v156_door') ?? 'closed') === 'closed') {
    if (!f('v156_clue_decree') && !f('v156_clue_2237') && !f('v156_clue_reel')) return { step: 'clues', goal: 'Найдите улики против смотрителя: терминал архива и катушки в радиорубке', at: [pt('vault_156_t_archive'), pt('vault_156_c_reel')] };
    return { step: 'council', goal: 'Созовите совет в атриуме и решите судьбу двери', hint: 'Чем больше улик и друзей в убежище, тем легче разговор', at: [pt('v156c_council')] };
  }
  if (!f('v156_portraits')) return { step: 'portraits', goal: 'Верните имена трёх разведчиков на Доску почёта в атриуме', hint: 'Имя подтверждают значок, медкарта и отчёт из архива', at: [pt('vault_156_board')] };
  if (!f('v156_coffee')) return { step: 'coffee', goal: 'Отнесите Тамаре в кафетерий банку кофе «Утро»', at: [npc('v156_bukina')] };
  if (!f('v156_bullies')) return { step: 'bullies', goal: 'Помогите Тёме Ремизову вернуть рисунок', at: [npc('v156_remizov')] };
  if (!f('v156_soil')) return { step: 'soil', goal: 'Принесите Оле Ким в сад землю из оврага и лампу', at: [npc('v156_kim')] };
  return null;
}

function here174(f: VaultHere['flag'], npc: (id: string) => P): Step | null {
  const exit = pt('vault_174_exit'), door = f('v174_door') ?? 'closed';
  if (!f('v174_open') && (door === 'closed' || door === 'countdown')) {
    if (!f('v174_filter_fixed')) return f('v174_fixing')
      ? { step: 'filter', goal: 'Почините фильтр в водоочистке: один держит вентиль, другой меняет блоки', hint: 'Какой блок следующий, показывает красная лампа', at: [pt('vault_174_valve'), ...[0, 1, 2].filter(i => !f(`v174_block${i}`)).map(i => BLOCKS174[i])] }
      : { step: 'heart', goal: 'Найдите «фильтр-сердце» на Горе Мусора и отнесите Ефиму на остановку', hint: 'Ефим сидит снаружи, у скалы Тишь', at: [exit] };
    if (!f('v174_bell_ok')) return { step: 'ryabova', goal: 'Уговорите смотрительницу Рябову закончить Счёт', at: [npc('v174_ryabova')] };
    return { step: 'bell', goal: 'Позвоните в колокол «Минус день» в Зале Счёта', at: [V174.bell] };
  }
  if (f('v174_open') && !f('v174_mail')) return f('v174_letters_taken')
    ? { step: 'mail', goal: 'Разнесите письма жителей: в Ржавый Брод и на почту Изделия', at: [exit] }
    : { step: 'letters', goal: 'Заберите письма «в мир» из ящика в Зале Счёта', at: [pt('vault_174_mailbox')] };
  if ((f('v174_deck_d') ?? 'hidden') === 'hidden') {
    if (f('v174_know_d')) return { step: 'truth', goal: 'Решите с Рябовой, что делать с правдой о ярусе «Д»', at: [npc('v174_ryabova')] };
    if (f('v174_crack')) return { step: 'deck', goal: 'Обыщите ярус «Д» за проломом', at: [pt('vault_174_c_deck')] };
    return { step: 'nz', goal: 'Осмотрите заднюю стену склада НЗ', hint: 'Летописец «Перо» в архиве что-то недоговаривает', at: [f('v174_nz_open') ? pt('vault_174_crack') : pt('vault_174_nz')] };
  }
  return null;
}

function here189(f: VaultHere['flag'], npc: (id: string) => P): Step | null {
  if ((f('v189_automat') ?? 'rigged_spades') === 'rigged_spades') {
    const n = Number(f('v189_evidence_count') ?? 0);
    if (n) return { step: `expose${n}`, goal: 'Разоблачите Автомат Судьбы в Зале Жребия', hint: n < 4 ? `Улик ${n} из 4. С каждой новой поверят легче` : 'Все четыре улики собраны', at: [pt('v189c_expose')] };
    return { step: 'proof', goal: 'Найдите улики против Автомата: поговорите с Асей, осмотрите шкафчик Фрола и терминал в Зале Жребия', at: [npc('v189_asya'), pt('vault_189_c_frol_locker'), pt('vault_189_t_automat')] };
  }
  if (!f('v189_concrete')) return f('v189_part_held')
    ? { step: 'frol', goal: 'Отдайте Фролу деталь реактора', at: [npc('v189_frol')] }
    : { step: 'concrete', goal: 'Спуститесь на бетонный ярус через трещину за мастерской и найдите деталь реактора', hint: 'Внизу гули и «Техник»', at: [pt('vault_189_part')] };
  return null;
}

function here163(me: { x: number; z: number }, f: VaultHere['flag'], npc: (id: string) => P, asleep: boolean, dream: VaultHere['dream']): Step | null {
  if ((f('v163_outcome') ?? 'none') !== 'none') return null;
  const nodes = [0, 1, 2].filter(i => f(`v163_node${i}`)), pods = [61, 62, 63, 64].map(n => pt(`vault_163_pod${n}`));
  if (!asleep) return f('v163_glitch') ? { step: `nodes${nodes.length}`, goal: 'Почините узлы питания в генераторной', at: nodes.map(i => pt(`vault_163_node${i}`)) }
    : { step: 'pod', goal: f('v163_dreamed') ? 'Вернитесь в лагерь «Утро»: лягте в свободную капсулу' : 'Лягте в свободную капсулу сна', at: pods };
  if (f('v163_glitch')) return { step: 'glitch', goal: 'Сбой питания: дождитесь, пока напарник починит узлы наяву' };
  if (f('v163_lida_water')) return { step: 'lida', goal: 'Спасите Лидию из воды: лодка у пирса', at: [pt('vault_163_d_boat')] };
  if (f('v163_iso_fire')) return { step: 'fire', goal: 'Потушите изолятор вёдрами', at: [pt('vault_163_d_bucket')] };
  if (!f('v163_pass')) return { step: 'pass', goal: 'Возьмите путёвку у медсестры Ады в медпункте', at: [npc('v163_ada')] };
  if (!f('v163_compot')) return { step: 'compot', goal: 'Выпейте компота у тёти Клавы в столовой', at: [npc('v163_klava')] };
  if (!f('v163_met_dudkin')) return { step: 'dudkin', goal: 'Поговорите с баянистом Дудкиным в клубе', at: [npc('v163_dudkin')] };
  if (!f('v163_closing')) return { step: 'how', goal: 'Спросите Дудкина, как закрыть смену', at: [npc('v163_dudkin')] };
  const helped = dream?.helpedGuests ?? [], items = dream?.fireItems?.length ?? 0;
  if (helped.length >= V163_GUESTS_NEED && items >= V163_FIRE_NEED) return { step: 'bonfire', goal: 'Разожгите прощальный костёр', at: [pt('vault_163_d_fire')] };
  if (helped.length >= V163_GUESTS_NEED) return { step: 'items', goal: `Соберите вещи для костра в лагере: ${items} из ${V163_FIRE_NEED}`, hint: 'Список — в путёвке', at: [pt('vault_163_d_fire')] };
  const near = Array.from({ length: 12 }, (_, i) => i + 1).filter(n => !helped.includes(n)).map(n => npc(`v163_g${n}`)).sort((a, b) => Math.hypot(a[0] - me.x, a[1] - me.z) - Math.hypot(b[0] - me.x, b[1] - me.z))[0];
  return { step: 'guests', goal: `Помогите отдыхающим лагеря «Утро»: ${helped.length} из ${V163_GUESTS_NEED}. Вещи для костра: ${items} из ${V163_FIRE_NEED}`, hint: 'Метка — ближайший, кому вы ещё не помогли', at: near && [near] };
}
