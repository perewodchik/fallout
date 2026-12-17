// Дерево жажды в Сухом Ключе: мёртвый великан над колодцем, на нём сотни бутылок — по одной за каждое лето без воды.
// Четыре большие бутылки звенят по-разному. Сыграть песню деда Митрича — и ключ снова бьёт (флаг kl_water).
// Вид и звон — apps/client/src/BottleTree.tsx, счёт нот — apps/server/src/Towns.ts
import type { Box } from '../world.ts';
import type { DlgNode, Interactable } from '../mission.ts';
import { S } from '../stages.ts';

export const TREE = { x: 324.2, z: 558.2, well: [325, 553] as [number, number] };
export type Note = 'blue' | 'green' | 'amber' | 'thin';
/** Большие бутылки на нижней ветке: где висит, высота тона (Гц), цвет, толщина */
export const NOTES: { id: Note; name: string; x: number; z: number; hz: number; color: string; r: number }[] = [
  { id: 'blue', name: 'Звякнуть: толстая синяя бутылка', x: 321.5, z: 556.3, hz: 262, color: '#2f63d8', r: 0.17 }, { id: 'green', name: 'Звякнуть: зелёная бутылка', x: 323.4, z: 555.4, hz: 330, color: '#2fa35a', r: 0.13 },
  { id: 'amber', name: 'Звякнуть: рыжая бутылка', x: 325.6, z: 555.6, hz: 392, color: '#d9822b', r: 0.13 }, { id: 'thin', name: 'Звякнуть: тонкая бутылка', x: 327.4, z: 556.7, hz: 523, color: '#d8ece6', r: 0.085 },
];
/** Песня для колодца: толстая, тонкая, рыжая, зелёная и снова толстая */
export const SONG: Note[] = ['blue', 'thin', 'amber', 'green', 'blue'];
const ST = [S.light, S.raiders, S.ford, S.gate, S.ask, S.hub];
export const TREE_INTERACT: Interactable[] = NOTES.map(n => ({ id: `kl_b_${n.id}`, name: n.name, x: n.x, z: n.z, r: 1.25, hold: 0.25, stages: ST, place: true, gone: 'kl_water', stand: [n.x, n.z - 0.6], face: [n.x, n.z], hand: [n.x, 1.5, n.z], work: 'button' }));
export const TREE_BOXES: Box[] = [{ x: TREE.x, z: TREE.z, w: 1.3, d: 1.3, h: 5, kind: 'prop' }];

const M = (text: string, options?: DlgNode['options'], o: Partial<DlgNode> = {}): DlgNode => ({ who: 'Дед Митрич', text, ...(options ? { options } : { end: 'bye' }), ...o });
export const TREE_MITRICH: Record<string, DlgNode> = {
  tree: M('Дерево жажды. Мы на него бутылки вешаем: прошло лето без воды — повесили одну. Считать я бросил на третьей сотне. Зато в ветер оно поёт.', [{ text: 'А большие, внизу?', ok: 'song' }, { text: 'Красиво.', ok: 'bye' }]),
  song: M('Их ещё бабка моя вешала. Говорила: вода песню забыла, вот и ушла. Надо ей напомнить. Бей так: толстая, тонкая, рыжая, зелёная и снова толстая. Я-то не достаю. Спина.', [{ text: 'Попробуем.', ok: 'try' }, { text: 'Повтори порядок.', ok: 'song' }], { mark: 'kl_song' }),
  try: M('Не спешите. Сбились — начинайте с толстой. Вода ждала двести лет, подождёт ещё минутку.'),
  water: M('Слышите? Это же она. Вода! А я думал, бабка выдумывала… Дайте я вас обниму. Нет, сперва попью.', [{ text: 'Пей, дед.', ok: 'drink' }], { mark: 'kl_thanks' }),
  wet: M('А, это вы! Колодец полный, деревня пьяная от воды. Теперь спорим, как называться: Сухим Ключом уже неприлично.', [{ text: 'Что слышно в округе?', ok: 'rumors' }, { text: 'Бывай, дед.', ok: 'bye' }]),
  drink: M('Холодная! Аж зубы заныли. Оба.'),
};
