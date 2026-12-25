// «Яма» у «Колеса»: дерби на выбивание. Место, соперники, разговор с распорядителем, журнал. Сервер — apps/server/src/legends/Derby.ts,
// вид — apps/client/src/DerbyPit.tsx, описание — docs/locations/the-wheel.md. Стены ямы ставит places.ts (junkWall), как у самого «Колеса».
import type { Box } from '../world.ts';
import type { DlgNode, NpcLook } from '../mission.ts';

type P2 = [number, number];
type F = Record<string, unknown>;
/** Арена к югу от стены «Колеса»; въезд с востока */
export const PIT = { x0: 296, x1: 340, z0: 46, z1: 78, gate: [58, 66] as P2 };
export const inPit = (x: number, z: number, m = 0) => x > PIT.x0 + m && x < PIT.x1 - m && z > PIT.z0 + m && z < PIT.z1 - m;
/** Распорядитель стоит снаружи, у северного столба въезда, лицом к дороге */
export const BUKSA: P2 = [345, 55.6];
/** Откуда выезжают соперники: x, z, поворот машины (носом к середине) */
export const RIG_SPOTS: [number, number, number][] = [[300.5, 52, -Math.PI * 0.75], [300.5, 72, -Math.PI * 0.25], [301, 62, -Math.PI / 2], [312, 74, -0.4]];
/** Соперников на одного больше, чем игроков, но не больше четырёх */
export const rigCount = (players: number) => Math.min(RIG_SPOTS.length, Math.max(1, players) + 1);
/** Секунд: заехать, отсчёт, сама схватка, «все машины отряда выбыли» */
export const DERBY = { wait: 90, count: 3, fight: 150, out: 6 };
/** Призовые: за первую победу и потом раз в день */
export const DERBY_PAY = { first: { caps: 250, steel: 10 }, again: { caps: 60 }, xp: 500, xpAgain: 60 };
/** Трибуна между стеной «Колеса» и ямой: помост и лавка, люди сидят на SEAT */
export const PIT_STAND = { x: 318, z: 42.4, w: 15, d: 1.5, deck: 1.3, seat: 1.72 };
export const PIT_FANS: number[] = [-6.2, -4.7, -3.6, -1.1, 0.6, 2, 4.4, 6];
/** Шесты прожекторов по углам */
export const PIT_POLES: P2[] = [[PIT.x0 - 1.7, PIT.z0 - 1.7], [PIT.x0 - 1.7, PIT.z1 + 1.7], [PIT.x1 + 1.7, PIT.z1 + 1.7]];
export const DERBY_BOXES: Box[] = [
  ...PIT_POLES.map(([x, z]): Box => ({ x, z, w: 0.24, d: 0.24, h: 5.9, kind: 'prop' })),
  { x: PIT_STAND.x + PIT_STAND.w / 2 + 0.55, z: PIT_STAND.z, w: 1.1, d: 0.9, h: 1.2, kind: 'prop' },   // лесенка трибуны
  { x: PIT_STAND.x, z: PIT_STAND.z, w: PIT_STAND.w, d: PIT_STAND.d, h: PIT_STAND.seat, kind: 'prop' },
  ...[PIT.gate[0] - 0.4, PIT.gate[1] + 0.4].map((z): Box => ({ x: PIT.x1 + 1.5, z, w: 0.4, d: 0.4, h: 5, kind: 'prop' })),
];

const BU = 'Букса';
const BUKSA_LOOK: NpcLook = { sex: 'm', skin: 2, hair: 'Hair_Buzzed', hairColor: '#4a3a2a', beard: true, suit: '#7a4a2a', trim: '#c39a3e', height: 0.97, build: 0.95, dirt: 0.85, mood: 'smile' } as NpcLook;
export const DERBY_DWELLERS = [{ id: 'derby_buksa', name: 'Букса, распорядитель Ямы', x: BUKSA[0], z: BUKSA[1], yaw: Math.PI / 2, talk: true as const, show: 'wheel_ally', gone: 'kingDead', look: BUKSA_LOOK }];
export const DERBY_DIALOGS: Record<string, Record<string, DlgNode>> = {
  derby_buksa: {
    start: { who: BU, text: 'Свои на колёсах? Тогда вам в Яму. Заезжаете на своей, наши на своих, кто едет последним, тот и прав.', options: [
      { text: 'Какие правила?', ok: 'rules' }, { text: 'Открывайте въезд.', ok: 'go' }, { text: 'В другой раз.', ok: 'bye' }] },
    rules: { who: BU, text: 'Бить бортом, носом, кормой. Стрелять из кузова можно, пешком по арене нельзя, хоронить некому. Своя машина сгорела — проиграли. Наши все встали — деньги ваши, каждому.', options: [
      { text: 'Как бить, чтобы самим не рассыпаться?', ok: 'tip' }, { text: 'Открывайте въезд.', ok: 'go' }, { text: 'Подумаем.', ok: 'bye' }] },
    tip: { who: BU, text: 'С разгона и в бок. В лоб бьют только новенькие. И не стойте: стоячего бьют втроём, это не подло, это экономно.', options: [{ text: 'Открывайте въезд.', ok: 'go' }, { text: 'Подумаем.', ok: 'bye' }] },
    again: { who: BU, text: 'О, чемпионы. Парни машины перебрали, злые. Призовые раз в день, синяки без ограничений.', options: [{ text: 'Открывайте въезд.', ok: 'go' }, { text: 'Какие правила?', ok: 'rules' }, { text: 'Не сегодня.', ok: 'bye' }] },
    busy: { who: BU, text: 'Въезд открыт! Загоняйте машину в Яму, чего вы ко мне пешком?', end: 'bye' },
    go: { who: BU, text: 'Полторы минуты на заезд! Въезд с этой стороны, мимо меня. Меня не задевать.', end: 'derby_go' },
    bye: { who: BU, text: 'Яма никуда не денется. Она яма.', end: 'bye' },
  },
};
export const derbyStart = (f: F) => f.derby_on ? 'busy' : f.derby_done ? 'again' : 'start';
/** Журнал: Букса окликнул — подойти, въезд открыт — заехать, схватка — добить оставшихся */
export function derbyGoal(f: F, w: F): [string, string, string, P2?] | null {
  if (f.kingDead && !f.derby_done || !f.derby_hail) return null;
  const mid: P2 = [(PIT.x0 + PIT.x1) / 2, (PIT.z0 + PIT.z1) / 2], n = Number(w.derby_left ?? 0);
  if (f.derby_on) return n ? ['fight', `Разбейте машины рейдеров в Яме: осталось ${n}`, 'Бейте с разгона и в бок. Стрелок в кузове тоже считается', mid] : ['enter', 'Заезжайте на своей машине в Яму', 'Въезд с востока, между столбами', [PIT.x1 - 2, 62]];
  return f.derby_done ? ['done', 'В Яме у «Колеса» вы проехали последними', ''] : ['meet', 'Поговорите с Буксой у въезда в Яму', 'Он к югу от ворот «Колеса». Нужна своя машина', BUKSA];
}
