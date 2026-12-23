// Куда идти в главе 2 прямо сейчас: одна понятная цель и точка на карте. Считается по стадии и флагам, поэтому одинаково
// видно на экране, в браслете, в меню паузы, на компасе и на карте.
import { S } from './stages.ts';
import { STAGES2, GHOUL_DEN } from './chapter2.ts';
import { JOBS, type JobState } from './economy.ts';
import { VOICE_TAPES } from './legends/tapes.ts';
import { EFIR_NEED, efirStep, efirVoices, type EfirView } from './legends/efir.ts';
import { TOWN_FOLK, VERA_VOICES } from './legends/townlife.ts';
import { m11Goal } from './legends/m11.ts';
import { TAPS14, m14Goal } from './legends/m14.ts';
import { m12Goal } from './legends/m12.ts';
import { m10Goal } from './legends/m10.ts';
import { m09Goal } from './legends/m09.ts';
import { m13Goal, tapesLeft } from './legends/m13.ts';
import { VOLNA, VOLNA_PEN, VOLNA_SPEAKERS, volnaCrowd } from './legends/volna.ts';
import { WHEEL_RZHAVY } from './places.ts';

export interface Goal2 { id: string; title: string; goal: string; hint: string; at: [number, number][]; ways?: [string, string][] }
export interface Goal2Ctx { flags: Record<string, boolean>; /** найденные плёнки */ tapes: string[]; /** эфир с вышки уже был */ aired: boolean; /** флаги долины */ world?: Record<string, unknown>; /** гули у вышки, которых ещё не увели: последних показывает компас */ crowd?: [number, number][]; /** передача «Помнящие» идёт */ efir?: EfirView | null; /** где игрок: ближайшая плёнка ищется от него */ x: number; z: number }

const SHERIFF: [number, number] = [486.4, -308.6], MAYOR: [number, number] = [515.2, -306], BARMAN: [number, number] = [500, -342], VALET: [number, number] = [496, -334.4], LEAK_AT: [number, number] = [518, -321];
const TOWER: [number, number] = [VOLNA.studio[0], VOLNA.studio[1] + 5.4];
const AT: Record<number, [number, number][]> = { [S.light]: [[485, 111]], [S.ford]: [[500, -259]], [S.gate]: [[500, -259]] };

/** Цель главы 2; null — стадия не из второй главы */
export function chapter2Goal(stage: number, c: Goal2Ctx): Goal2 | null {
  const s = STAGES2[stage - S.light]; if (!s) return null;
  const f = c.flags, g = (id: string, title: string, goal: string, hint: string, at: [number, number][], ways?: [string, string][]): Goal2 => ({ id: `${s.id}_${id}`, title, goal, hint, at, ...(ways?.length ? { ways } : {}) });
  if (stage === S.gate) {
    return g('gate', s.title, s.goal, s.hint ?? '', AT[stage] ?? [], [
      ['Мирно.', 'Уберите оружие [X], поговорите со стражей у ворот и заплатите пошлину или уговорите пропустить.'],
      ['Помочь страже.', 'Спросите о проблемах у ворот или предъявите заслуги перед Бродом.'],
    ]);
  }
  if (stage === S.ask) {
    const askWays: [string, string][] = [
      [`Шериф Колт (западная баржа)${f.sheriffDone ? ' — выполнено' : f.sheriffJob ? ' — в работе' : ''}.`, f.sheriffDone ? 'Гули перебиты — вернитесь к шерифу за ответом о Вере.' : 'Перебить гулей под южной опорой моста, и шериф расскажет, куда ушла Вера.'],
      [`Мэр Ковыль (восточная баржа)${f.mayorDone ? ' — выполнено' : f.mayorJob ? ' — в работе' : ''}.`, f.mayorDone ? 'Течь заварена — вернитесь к мэру за ответом о Вере.' : 'Заварить течь на корме восточной баржи, и мэр расскажет, куда ушла Вера.'],
      [`Бармен Сёма (салун «Ржавый якорь»)${f.valetDone ? ' — выполнено' : f.barJob ? ' — в работе' : ''}.`, f.valetDone ? 'С Валетом разобрались — вернитесь к Сёме за ответом о Вере.' : 'Обыграть или поймать шулера Валета в салуне, и Сёма расскажет, куда ушла Вера.'],
    ];
    const done: [boolean, string, [number, number]][] = [[f.sheriffDone, 'шерифу Колту на западную баржу', SHERIFF], [f.mayorDone, 'мэру Ковылю на восточную баржу', MAYOR], [f.valetDone, 'бармену Сёме в салун', BARMAN]];
    const back = done.find(([ok]) => ok);
    if (back) return g('back', s.title, `Дело сделано. Вернитесь к ${back[1]}: там расскажут, куда ушла Вера`, 'Ещё раз поговорите с тем, кто просил о помощи', [back[2]], askWays);
    const doing: string[] = [], at: [number, number][] = [];
    if (f.sheriffJob) { doing.push('перебейте гулей под южной опорой моста'); at.push(GHOUL_DEN[0]); }
    if (f.mayorJob) { doing.push('заварите течь на корме восточной баржи'); at.push(LEAK_AT); }
    if (f.barJob) { doing.push('обыграйте или поймайте Валета в салуне'); at.push(VALET); }
    if (doing.length) return g(`job${doing.length}`, s.title, `Помогите Броду: ${doing.join(' или ')}`, 'Хватит одного любого дела из трёх', at, askWays);
    return g('ask', s.title, 'Кто-то в Броде знает, куда ушла Вера. Поговорите с шерифом, мэром или барменом', 'Хватит одного любого дела из трёх', [SHERIFF, MAYOR, BARMAN], askWays);
  }
  if (stage === S.hub) {
    const voices = efirVoices(c.tapes, f).length;
    if (c.efir?.live) { const s = efirStep(c.efir); return g(`efir${c.efir.scene}${c.efir.pause}`, 'Эфир', s.goal, s.hint, s.at); }
    if (f.volnaSeen && !f.volna_tape) {   // глава «Голос Пустоши»: студия, генератор, мачта, кассета
      if (!f.volna_asked) return g('window', 'Голос Пустоши', 'В студии кто-то есть. Подойдите к окну слева от двери и поговорите', 'Вокруг вышки бродят гули, сначала разберитесь с ними', [TOWER]);
      if (!f.volna_power && !f.volna_can) return g('fuel', 'Голос Пустоши', 'Нужен ток. Слейте солярку из брошенной машины к юго-востоку от вышки', 'Канистра лежит там же, у бака', [[VOLNA.truck[0] - 2, VOLNA.truck[1]]]);
      if (!f.volna_power) return g('gen', 'Голос Пустоши', 'Залейте солярку в генератор. Он в железном сарае западнее мачты', 'Вместе с током оживут уличные динамики, и гули пойдут на музыку', [[VOLNA.gen[0], VOLNA.gen[1] + 3.4]]);
      if (!f.volna_open) {
        const w = volnaCrowd(c.world ?? {}), last = w.total && w.left <= 3 && c.crowd?.length ? c.crowd : null, sw = (id: string): [number, number][] => [VOLNA_SPEAKERS.find(s => s.id === id)!.sw];
        const [step, at]: [string, [number, number][]] = w.music === 'pen' ? w.shut ? ['Ворота закрыты. Откройте их рычагом, чтобы зашли остальные', [VOLNA_PEN.lever]] : ['Когда гули зайдут на танцплощадку, закройте ворота рычагом у сетки', [VOLNA_PEN.lever]]
          : w.music === 'mast' ? ['Теперь включите динамик на танцплощадке. Рубильник снаружи, у сетки', sw('pen')] : ['Гули идут туда, где играет музыка. Включите динамик у мачты', sw('mast')];
        return g('hold', 'Голос Пустоши', `Уведите гулей музыкой на танцплощадку или перебейте. Гулей у вышки: ${w.left}`, step + (f.volna_lamp ? '' : '. Лампу для мачты Лёня даст через окно'), last ?? at);
      }
      if (!f.volna_lamp) return g('lamp', 'Голос Пустоши', 'Возьмите у Лёни лампу для передатчика', '', [TOWER]);
      if (!f.volna_air) return g('mast', 'Голос Пустоши', 'Поднимитесь на мачту и смените лампу', 'Лестница с восточной стороны мачты. Лампа — в зелёном шкафу на площадке', [[VOLNA.mast[0] + 3.6, VOLNA.mast[1]]]);
      return g('rec', 'Голос Пустоши', 'Включите в студии кассету Веры № 4', 'Магнитофон стоит справа от пульта', [TOWER]);
    }
    if (c.aired && f.volnaSeen && !f.volna_reply) return g('reply', 'Ответ', 'На передачу кто-то ответил. Вернитесь в студию «Волны» и включите приёмник', 'Приёмник стоит рядом с магнитофоном', [TOWER]);
    const zero = m11Goal(f, c.world ?? {}, c.x, c.z); if (zero) return g(zero.id, 'Всё на зеро', zero.goal, zero.hint, zero.at);
    // дом зовёт раньше, чем открыта дверь Убежища 12; в сохранениях, где она уже открыта, M09 — побочное дело в журнале (quests.ts)
    const home = f.m13_door || f.m13_done ? null : m09Goal(f, c.world ?? {}, c.x); if (home) return g(home.id, 'Дом, милый дом', home.goal, home.hint, home.at);
    const hotel = f.m13_door || f.m13_done ? null : m10Goal(f, c.world ?? {}, c.x); if (hotel) return g(hotel.id, 'Постояльцы «Зенита»', hotel.goal, hotel.hint, hotel.at);
    const tower = f.m13_door || f.m13_done ? null : m12Goal(f, c.x); if (tower) return g(tower.id, 'Стрекоза', tower.goal, tower.hint, tower.at);
    const keeper = f.m07_done ? m13Goal(f, c.world ?? {}, c.x) : null; if (keeper) return g(keeper.id, 'Опекун', keeper.goal, keeper.hint, keeper.at);
    const dam = m14Goal(f, c.world ?? {}, c.x); if (dam) return g(dam.id, 'Живая вода', dam.goal, dam.hint, dam.at);
    if (f.m14_done) return g('after', 'Долина после полудня', 'Вода идёт. Загляните к тем, кому обещали', 'У колонок в Броде и на Горе Мусора теперь чистая вода', TAPS14.map(t => [t.x, t.z] as [number, number]));
    if (f.m11_bye) return f.m07_done
      ? g(`tapes${tapesLeft(f).length}`, 'Кассеты Веры', `Регулятор потока и Катализатор у вас. Ядро в Убежище 12, а его код на кассетах Веры. Осталось найти: ${tapesLeft(f).length}`, tapesLeft(f)[0] ? `Ближайшая по порядку: ${tapesLeft(f)[0].place}` : '', tapesLeft(f).map(t => t.at))
      : g('free', 'Король Покрышек', 'Регулятор у вас. Остался Катализатор ЖИВИЦЫ — он на базе «Колесо» у Короля Покрышек', 'Поговорите с Ржавым у ворот «Колеса» или найдите грузовик с «самогонным аппаратом» во дворе', [[WHEEL_RZHAVY[0], WHEEL_RZHAVY[1]]]);
    if (c.aired) return g('free', 'Долина услышала', 'Передача прозвучала. Сейчас вас вызовут по радио', 'Доска заказов в Броде даёт работу и крышки', []);
    if (!f.volnaSeen) return g('tower', 'Вышка «Волна»', 'Вера ушла к радиовышке «Волна». Идите туда', 'Вышка стоит к западу от Солнечных Холмов, к ней ведёт старая тропа. Перед дорогой запаситесь в Броде', [TOWER]);
    if (voices < EFIR_NEED) {
      const next = nextVoice(c.tapes, f, c.x, c.z);
      return g('tapes', 'Голоса для эфира', `Пусть Вера услышит долину. Голоса для эфира: ${voices} из ${EFIR_NEED}`, next ? `Ближайший голос: ${next.name}` : 'Картограф Евсей в Броде знает, где искать', next ? [next.at] : []);
    }
    return g('air', 'Выйти в эфир', 'Голосов хватает. Вернитесь к вышке «Волна», поставьте четыре голоса на пульт и включите передачу', 'Передачу нельзя сорвать, но гости будут. Возьмите патроны и пару бинтов', [TOWER]);
  }
  return { id: s.id, title: s.title, goal: s.goal, hint: s.hint ?? '', at: AT[stage] ?? [] };
}

/** Ближайший голос для эфира: старая плёнка или человек, который скажет Вере пару слов */
export function nextVoice(tapes: string[], flags: Record<string, unknown>, x: number, z: number): { name: string; at: [number, number] } | null {
  const list = [
    ...VOICE_TAPES.filter(t => t.id.startsWith('voice_') && !tapes.includes(t.id) && t.x !== undefined).map(t => ({ name: `плёнка, ${t.place}`, at: [t.x!, t.z!] as [number, number] })),
    ...TOWN_FOLK.filter(p => VERA_VOICES.includes(p.id) && !flags[`volna_voice_${p.id}`]).map(p => ({ name: `${p.name}, попросите пару слов для Веры`, at: [p.x, p.z] as [number, number] })),
  ];
  return list.sort((a, b) => Math.hypot(a.at[0] - x, a.at[1] - z) - Math.hypot(b.at[0] - x, b.at[1] - z))[0] ?? null;
}

/** Где выполнять взятые заказы с доски */
export function jobPlaces(jobs: JobState[]): [number, number][] {
  return jobs.filter(j => j.state === 'active').flatMap((j): [number, number][] => { const d = JOBS.find(x => x.id === j.id); return d?.spawn ? [[d.spawn[0][1], d.spawn[0][2]]] : d?.kind === 'deliver' ? [[418, 140]] : []; });
}
