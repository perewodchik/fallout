// Работа руками: что герой делает, пока держит E. По виду работы клиент ставит позу и вещь в руках (apps/client/src/char/work.ts),
// а сервер ждёт, пока герой подойдёт к рабочему месту (stand), и только потом ведёт отсчёт.
import type { Interactable } from './mission.ts';

/** pour — льёт из канистры, siphon — сливает через шланг, fix — чинит на колене, dig — роется в куче, hands — пульт и рычажки, wheel — крутит вентиль, chop — рубит, pick — подбирает, bulb — меняет лампу, strike — бьёт в колокол */
export type Work = 'pour' | 'siphon' | 'fix' | 'dig' | 'hands' | 'wheel' | 'chop' | 'pick' | 'bulb' | 'strike';
const BY_ID: [RegExp, Work][] = [
  [/^valve_|_valve$|cap12_off|_d_bolt$/, 'wheel'], [/_d_tree|_d_fake/, 'chop'], [/^iz_bell|_bell$/, 'strike'], [/^fire$|_d_bucket|_d_pot$/, 'pour'],
  [/^pile|filter_src|_soil$|l06_bed|_d_flowers|_d_mug|_d_leaf|_d_berry|l09_sych|_part$|^puddle|salvage_|^tape2$|l09_stash|_d_bed$|volna_bed|union_track|union_stake|l03_fact/, 'dig'],
  [/^leak_|^bot_|^vacuum|_block\d|_node\d|order_wreck|^cage|l09_cages|l09_fuel|_grate$|_hatch|oko_bunker|_vent$|sewer|_crack/, 'fix'],
  [/^tape_|^journal_|^card_|^mailbox|wish_well|l05_clue|_mail/, 'pick'],
];
export const workOf = (it: Pick<Interactable, 'id' | 'work'>): Work => it.work ?? BY_ID.find(([re]) => re.test(it.id))?.[1] ?? 'hands';
/** Ближе этого к рабочему месту — можно начинать, м */
export const STAND = 0.4;
