// Куда идти в главе 2 прямо сейчас: одна понятная цель и точка на карте. Считается по стадии и флагам, поэтому одинаково
// видно на экране, в браслете, в меню паузы, на компасе и на карте.
import { S } from './stages.ts';
import { STAGES2, GHOUL_DEN } from './chapter2.ts';
import { JOBS, type JobState } from './economy.ts';
import { VOICE_TAPES } from './legends/tapes.ts';
import { L10_MIN_TAPES } from './legends/mednogorsk.ts';
import { VOLNA } from './legends/volna.ts';

export interface Goal2 { id: string; title: string; goal: string; hint: string; at: [number, number][] }
export interface Goal2Ctx { flags: Record<string, boolean>; /** найденные плёнки */ tapes: string[]; /** эфир с вышки уже был */ aired: boolean; /** где игрок: ближайшая плёнка ищется от него */ x: number; z: number }

const SHERIFF: [number, number] = [486.4, -108.6], MAYOR: [number, number] = [515.2, -106], BARMAN: [number, number] = [500, -142], VALET: [number, number] = [496, -134.4], LEAK_AT: [number, number] = [518, -121];
const TOWER: [number, number] = [VOLNA.studio[0], VOLNA.studio[1] + 5.4];
const AT: Record<number, [number, number][]> = { [S.light]: [[492.6, 107.4]], [S.ford]: [[500, -59]], [S.gate]: [[500, -59]] };

/** Цель главы 2; null — стадия не из второй главы */
export function chapter2Goal(stage: number, c: Goal2Ctx): Goal2 | null {
  const s = STAGES2[stage - S.light]; if (!s) return null;
  const f = c.flags, g = (id: string, title: string, goal: string, hint: string, at: [number, number][]): Goal2 => ({ id: `${s.id}_${id}`, title, goal, hint, at });
  if (stage === S.ask) {
    const done: [boolean, string, [number, number]][] = [[f.sheriffDone, 'шерифу Колту на западную баржу', SHERIFF], [f.mayorDone, 'мэру Ковылю на восточную баржу', MAYOR], [f.valetDone, 'бармену Сёме в салун', BARMAN]];
    const back = done.find(([ok]) => ok);
    if (back) return g('back', s.title, `Дело сделано. Вернитесь к ${back[1]}: там расскажут, куда ушла Вера`, 'Ещё раз поговорите с тем, кто просил о помощи', [back[2]]);
    const doing: string[] = [], at: [number, number][] = [];
    if (f.sheriffJob) { doing.push('перебейте гулей под южной опорой моста'); at.push(GHOUL_DEN[0]); }
    if (f.mayorJob) { doing.push('заварите течь на корме восточной баржи'); at.push(LEAK_AT); }
    if (f.barJob) { doing.push('обыграйте или поймайте Валета в салуне'); at.push(VALET); }
    if (doing.length) return g(`job${doing.length}`, s.title, `Помогите Броду: ${doing.join(' или ')}`, 'Хватит одного дела. После него вернитесь за ответом о Вере', at);
    return g('ask', s.title, 'Кто-то в Броде знает, куда ушла Вера. Поговорите с шерифом, мэром или барменом', 'Шериф — на западной барже, мэр — на восточной, бармен — в салуне на севере моста. Каждый попросит об одной услуге, хватит любой', [SHERIFF, MAYOR, BARMAN]);
  }
  if (stage === S.hub) {
    const voices = c.tapes.filter(id => id.startsWith('voice_')).length;
    if (f.volnaSeen && !f.volna_tape) {   // глава «Голос Пустоши»: студия, генератор, мачта, кассета
      if (!f.volna_asked) return g('window', 'Голос Пустоши', 'В студии кто-то есть. Подойдите к окну слева от двери и поговорите', 'Вокруг вышки бродят гули, сначала разберитесь с ними', [TOWER]);
      if (!f.volna_power && !f.volna_can) return g('fuel', 'Голос Пустоши', 'Нужен ток. Слейте солярку из брошенной машины к юго-востоку от вышки', 'Канистра лежит там же, у бака', [[VOLNA.truck[0] - 2, VOLNA.truck[1]]]);
      if (!f.volna_power) return g('gen', 'Голос Пустоши', 'Залейте солярку в генератор. Он в железном сарае западнее мачты', 'На шум сбегутся гули. Заранее займите место за мешками с песком', [[VOLNA.gen[0], VOLNA.gen[1] + 3.4]]);
      if (!f.volna_open) return g('hold', 'Голос Пустоши', 'Отбейте гулей от вышки', 'Придут три волны с разных сторон', [[VOLNA.mast[0], VOLNA.mast[1] + 6]]);
      if (!f.volna_lamp) return g('lamp', 'Голос Пустоши', 'Дверь студии открыта. Возьмите у Лёни лампу для передатчика', '', [TOWER]);
      if (!f.volna_air) return g('mast', 'Голос Пустоши', 'Поднимитесь на мачту и смените лампу', 'Лестница с восточной стороны мачты. Лампа — в зелёном шкафу на площадке', [[VOLNA.mast[0] + 3.6, VOLNA.mast[1]]]);
      return g('rec', 'Голос Пустоши', 'Включите в студии кассету Веры № 4', 'Магнитофон стоит справа от пульта', [TOWER]);
    }
    if (c.aired && f.volnaSeen && !f.volna_reply) return g('reply', 'Ответ', 'На передачу кто-то ответил. Вернитесь в студию «Волны» и включите приёмник', 'Приёмник стоит рядом с магнитофоном', [TOWER]);
    if (c.aired) return g('free', 'Долина услышала', 'Передача прозвучала. Дальше долина открыта: заказы, убежища и чужие истории', 'Доска заказов в Броде даёт работу и крышки', []);
    if (!f.volnaSeen) return g('tower', 'Вышка «Волна»', 'Вера ушла к радиовышке «Волна». Идите туда', 'Вышка стоит к западу от Солнечных Холмов, к ней ведёт старая тропа. Перед дорогой запаситесь в Броде', [TOWER]);
    if (voices < L10_MIN_TAPES) {
      const next = VOICE_TAPES.filter(t => t.id.startsWith('voice_') && !c.tapes.includes(t.id) && t.x !== undefined).sort((a, b) => Math.hypot(a.x! - c.x, a.z! - c.z) - Math.hypot(b.x! - c.x, b.z! - c.z))[0];
      return g('tapes', 'Голоса для эфира', `Пусть Вера услышит долину. Найдите для эфира плёнки «Голоса Медногорска»: ${voices} из ${L10_MIN_TAPES}`, next ? `Ближайшая плёнка: ${next.place}` : 'Картограф Евсей в Броде знает, где искать', next ? [[next.x!, next.z!]] : []);
    }
    return g('air', 'Выйти в эфир', 'Плёнок хватает. Вернитесь к вышке «Волна», поставьте их на пульт и включите передачу', 'Во время эфира вышку будут глушить: готовьтесь обороняться', [TOWER]);
  }
  return { id: s.id, title: s.title, goal: s.goal, hint: s.hint ?? '', at: AT[stage] ?? [] };
}

/** Где выполнять взятые заказы с доски */
export function jobPlaces(jobs: JobState[]): [number, number][] {
  return jobs.filter(j => j.state === 'active').flatMap((j): [number, number][] => { const d = JOBS.find(x => x.id === j.id); return d?.spawn ? [[d.spawn[0][1], d.spawn[0][2]]] : d?.kind === 'deliver' ? [[418, 140]] : []; });
}
