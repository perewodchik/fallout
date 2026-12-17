// Работа руками: что герой делает, пока держит E. По виду работы клиент ставит позу и вещь в руках (apps/client/src/char/work.ts),
// а сервер ждёт, пока герой подойдёт к рабочему месту (stand), и только потом ведёт отсчёт.
import type { Interactable } from './mission.ts';
import { WORLD } from './world.ts';

/** pour — льёт из канистры, siphon — сливает через шланг, fix — чинит на колене, dig — роется в куче, hands — пульт и рычажки, wheel — крутит вентиль, chop — рубит, pick — подбирает, bulb — меняет лампу, strike — бьёт в колокол,
 *  lever — тянет рычаг, keypad — набирает код, type — печатает на пульте, button — жмёт кнопку, safe — на корточках крутит лимб, pry — ломом, extinguish — тушит, read — листает, take — берёт с полки, sick — хватается за живот */
export type Work = 'pour' | 'siphon' | 'fix' | 'dig' | 'hands' | 'wheel' | 'chop' | 'pick' | 'bulb' | 'strike' | 'lever' | 'keypad' | 'type' | 'button' | 'safe' | 'pry' | 'extinguish' | 'read' | 'take' | 'sick';
const BY_ID: [RegExp, Work][] = [
  [/^valve_|_valve$|cap12_off|_d_bolt$/, 'wheel'], [/_d_tree|_d_fake/, 'chop'], [/^iz_bell|_bell$/, 'strike'], [/_d_bucket|_d_pot$/, 'pour'],
  [/^pile|filter_src|_soil$|l06_bed|_d_flowers|_d_mug|_d_leaf|_d_berry|l09_sych|_part$|^puddle|salvage_|^tape2$|l09_stash|_d_bed$|volna_bed|union_track|union_stake|l03_fact/, 'dig'],
  [/^leak_|^bot_|^vacuum|_block\d|_node\d|order_wreck|^cage|l09_cages|l09_fuel|_grate$|_hatch|oko_bunker|_vent$|sewer|_crack/, 'fix'],
  [/^tape_|^journal_|^card_|^mailbox|wish_well|l05_clue|_mail/, 'pick'],
];
/** Не нашли по id — смотрим на название */
const BY_NAME: [RegExp, Work][] = [
  [/сейф|выдвижн|замок/i, 'safe'], [/рычаг|рубильник|лебёдк|тумблер/i, 'lever'], [/кодов/i, 'keypad'], [/пульт|терминал|консол|автомат|аппаратн|телевизор|касса/i, 'type'], [/кнопк|звонок|лифт|подъёмник/i, 'button'],
  [/журнал|книг|записк|дневник|карта |доска|тетрад|письм|расписани/i, 'read'], [/вентил/i, 'wheel'], [/шкаф|ящик|сундук|холодильник|тумбочк|стол|полк|мешк|сумк|ячейк/i, 'take'], [/карман/i, 'dig'],
];
export const workOf = (it: Pick<Interactable, 'id' | 'work'> & { name?: string }): Work => it.work ?? BY_ID.find(([re]) => re.test(it.id))?.[1] ?? (it.name ? BY_NAME.find(([re]) => re.test(it.name!))?.[1] : undefined) ?? 'hands';

export interface WorkSpot { /** куда встать */ stand?: [number, number]; /** на что смотреть */ face?: [number, number]; /** где руки касаются предмета (мир) */ hand?: [number, number, number] }
const NOT_THING = new Set(['bound', 'wall', 'rock', 'ruin', 'water', 'build', 'frame', 'door', 'rug', 'pool']), spots = new Map<string, WorkSpot>();
/** Рабочее место у предмета: то, что записано у него самого, иначе — лицом к ближайшей мебели, в шаге от неё. Вещи на земле берут оттуда, где стоят */
export function spotOf(it: Interactable): WorkSpot {
  if (it.stand) return { stand: it.stand, face: it.face, hand: it.hand };
  let s = spots.get(it.id); if (s) return s; s = { face: it.face, hand: it.hand };
  if (!it.face && !it.y && !it.npc && !it.to && !['dig', 'fix', 'pick', 'chop'].includes(workOf(it))) {
    let bd = 1.3, best: [number, number] | null = null;
    for (const b of WORLD.boxes) {
      if (NOT_THING.has(b.kind) || b.h < 0.3 || (b.y ?? 0) > 1.6 || Math.abs(b.x - it.x) > 12 || Math.abs(b.z - it.z) > 12) continue;
      const cx = Math.max(b.x - b.w / 2, Math.min(it.x, b.x + b.w / 2)), cz = Math.max(b.z - b.d / 2, Math.min(it.z, b.z + b.d / 2)), d = Math.hypot(it.x - cx, it.z - cz);
      if (d < 0.02) { best = null; break; } if (d < bd) { bd = d; best = [cx, cz]; }
    }
    if (best) { const nx = (it.x - best[0]) / bd, nz = (it.z - best[1]) / bd; s.face = [best[0] - nx * 0.4, best[1] - nz * 0.4]; }
  }
  spots.set(it.id, s); return s;
}
/** Ближе этого к рабочему месту — можно начинать, м */
export const STAND = 0.25;
