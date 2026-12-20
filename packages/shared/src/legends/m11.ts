// «Всё на зеро» (M11): Регулятор потока ЖИВИЦЫ в городе «Прогресс». Арка → витрина в «Космосе» → цена Скарлетт → машинный зал → выход.
// Ход — apps/server/src/legends/M11.ts, вид — ZavtraHalls.tsx (витрина, сейф, зал). Залы и мебель — halls.ts. Документ — docs/missions/m11-all-on-zero.md
// Флаги миссии: m11_call (позвали), m11_met (Директор встретил), m11_case (витрина пуста), m11_hint (слова Веты), m11_beat (обыграли Скарлетт),
// m11_key (ключ от лифта), m11_947 (разговор о 9:47), m11_rest_ok (санитарный день), m11_adapter (замена готова), m11_wedge (рычаг заклинен), m11_regulator, m11_bye
import { S } from '../stages.ts';
import type { DlgNode, Interactable } from '../mission.ts';
import type { ItemDef } from '../items.ts';
import { HALLS, inHalls, LIFT_CABS, CAB_CALL, cabAt } from './halls.ts';
import { PLATEAU, inPlateau, pw } from './plateau.ts';
import { EXPO_KPP } from './expo.ts';

type P = [number, number];
export const M11_PRICE = 400;
/** Что нужно мастеру Ладыге на переходник */
export const M11_PARTS: [item: string, n: number, name: string][] = [['steel', 6, 'сталь'], ['elec', 2, 'электроника'], ['servo', 2, 'сервоприводы']];
/** Рычаг держит стойку открытой, пока рядом с ним человек */
export const M11_HOLD = 1.9;
export const M11_ITEMS: Record<string, ItemDef> = {
  flow_regulator: { id: 'flow_regulator', name: 'Регулятор потока ЖИВИЦЫ', cat: 'key', w: 0, price: 0, desc: 'Вторая часть установки Галины Лучинской. Двести лет простоял под стеклом и под городом. Вера ждёт его в Убежище 12.' },
};

const c = HALLS.cosmos, s = HALLS.sun, sp = HALLS.spire, ST = [S.hub];
export const M11_AT = {
  case: [c.cx, 5.75] as P, scarlett: [c.cx + 14.6, 8] as P, safe: [c.cx + 18.3, 7.2] as P, lift: cabAt(LIFT_CABS.spireE, CAB_CALL) as P,
  lever: [s.cx - 5.75, 0.5] as P, rack: [s.cx, -5.3] as P, chair: [s.cx - 4.4, 5.7] as P, dir: [s.cx + 5.4, -1] as P,
};
const I = (id: string, name: string, at: P, r: number, hold: number, o: Partial<Interactable> = {}): Interactable => ({ id, name, x: at[0], z: at[1], r, hold, stages: ST, place: true, ...o });
export const M11_INTERACT: Interactable[] = [
  I('m11_case', 'Витрина: экспонат № 1', M11_AT.case, 1.6, 0.6, { needs: 'm11_call', gone: 'm11_case', face: [c.cx, 4.4], work: 'read' }),
  I('m11_safe', 'Сейф Скарлетт: вскрыть', M11_AT.safe, 1.4, 4, { needs: 'm11_case', gone: 'm11_key', skill: ['Взлом', 60], pick: true, face: [c.cx + 19.2, 7.2], work: 'safe' }),
  I('m11_lever', 'Рычаг стойки: держать', M11_AT.lever, 1.5, 0.5, { needs: 'm11_key', gone: 'm11_regulator', face: [s.cx - 6.9, 0.5], work: 'lever' }),
  I('m11_chair', 'Кресло: подпереть им рычаг', M11_AT.chair, 1.5, 1.6, { needs: 'm11_key', gone: 'm11_wedge', face: [s.cx - 4.4, 4.7], work: 'hands' }),
  I('m11_rack', 'Стойка «Солнца-1»: Регулятор потока', M11_AT.rack, 1.7, 0, { needs: 'm11_key', gone: 'm11_regulator', npc: 'm11_rack' }),
  I('m11_dir', 'Переговорная: ответить Директору', M11_AT.dir, 1.6, 0, { needs: 'm11_key', gone: 'm11_regulator', npc: 'zh_director' }),
];

const R = (text: string, options?: DlgNode['options'], end?: string): DlgNode => ({ who: 'Стойка «Солнца-1»', text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
export const M11_DIALOGS: Record<string, Record<string, DlgNode>> = {
  m11_rack: {
    start: R('Стекло поднято. В гнезде сидит Регулятор: латунь, кварц, клеймо «Г. С. Лучинская». От него уходят кабели ко всем огням города.', [
      { text: 'Поставить переходник Ладыги и забрать Регулятор.', needFlag: 'm11_adapter', ok: 'swap' },
      { text: 'Дождаться, пока Директор погасит рекламу, и забрать.', needFlag: 'm11_rest_ok', ok: 'rest' },
      { text: 'Вынуть сразу. Город останется на половине света.', ok: 'dark' },
      { text: 'Пока не трогать.', ok: 'leave' },
    ]),
    swap: R('Переходник встаёт на место Регулятора. Лампы мигают один раз и горят дальше.', undefined, 'm11_take_swapped'),
    rest: R('За окном гаснут вывески, одна за другой. Клиника и ворота светятся. Регулятор выходит из гнезда сам.', undefined, 'm11_take_rest'),
    dark: R('Щелчок. Гул проваливается вниз, и половина города гаснет.', undefined, 'm11_take_dark'),
    leave: R('Регулятор гудит ровно. Он подождёт.', undefined, 'bye'),
  },
};
/** Первая передача: Лёня ловит Директора, Вера узнаёт знак */
export const M11_CALL: [string, string][] = [
  ['Кривой Лёня', 'Погодите. Тут ещё один отозвался. Говорит, директор. Говорит, двести лет ждёт. Включаю!'],
  ['Директор', 'Товарищ главный инженер Сомова! Ваш вызов принят. Экспонат номер один, Регулятор потока, ожидает представителей конструктора. Пропуска с транспортом ждут вас на КПП «Серпантин», вы в гостевом списке. Приезжайте завтра!'],
  ['Вера', 'Выставка? На щите был знак, ладони с солнцем. Я думала, это завод… Он всё это время стоял под стеклом? Заберите его. Без Регулятора воду не запустить.'],
];
export const M11_MEET = 'Представители конструктора! Наконец-то. Экспонат номер один в павильоне «Космос», под ракетой. Руками не трогать. Вам можно.';

/** Какая сейчас цель в городе; null — задание ещё не началось или уже кончилось */
export function m11Goal(f: Record<string, unknown>, w: Record<string, unknown>, x: number, z: number): { id: string; goal: string; hint: string; at: P[] } | null {
  if (!f.m11_call || f.m11_bye) return null;
  const city = inPlateau(x), hall = inHalls(x), [lx, lz] = [x - pw(0, 0)[0], z], inside = city && Math.abs(lx) < PLATEAU.wall.x1 && lz < PLATEAU.wall.z1 - 1;
  const door = (d: { x: number; z: number; d: number }): P => pw(d.x, d.z + d.d / 2 + 2.4);
  const road = (to: P, name: string, inner: P): { at: P[]; way: string } => hall ? { at: [inner], way: '' } : inside ? { at: [to], way: '' } : city ? { at: [pw(0, PLATEAU.wall.z1 + 6.5)], way: 'Вход в город через турникет Арки, по тому же пропуску' } : { at: [[EXPO_KPP.booth[0] - 1, EXPO_KPP.booth[1] + 2]], way: `${name} в городе «Прогресс». Въезд только на машине: КПП «Серпантин» на востоке долины, вы в гостевом списке` };
  if (f.m11_regulator) {
    const r = hall ? null : inside ? pw(0, PLATEAU.wall.z1 - 6.5) : null;
    return { id: 'm11_out', goal: w.m11_sun === 'dark' ? 'Регулятор у вас. Роботы сбоят: пробейтесь к Арке и выйдите из города' : 'Регулятор у вас. Вернитесь к Арке и выйдите из города', hint: 'У выхода вас вызовет Вера', at: r ? [r] : [] };
  }
  if (!f.m11_case) {
    const r = road(door(PLATEAU.cosmos), 'Казино «Космос»', M11_AT.case);
    return { id: 'm11_case', goal: !city && !hall ? 'Вера просит забрать Регулятор потока. Он на Выставке, в городе «Прогресс»' : 'Экспонат № 1 стоит в казино «Космос», под ракетой. Осмотрите витрину', hint: r.way || 'Высокая ракета видна с проспекта', at: r.at };
  }
  if (!f.m11_key) {
    const r = road(door(PLATEAU.cosmos), 'Казино «Космос»', M11_AT.scarlett), paid = Number(w.m11_paid ?? 0);
    return { id: 'm11_price', goal: 'Витрина пуста. Узнайте у Скарлетт, хозяйки «Космоса», где Регулятор', hint: r.way || (paid ? `Отдали ${paid} жетонов из ${M11_PRICE}. Остаток можно донести` : 'Её можно обыграть или уговорить, а можно заплатить. Певица Вета тоже что-то знает'), at: r.at };
  }
  const r = road(door(PLATEAU.spire), 'Шпиль Прогресса', x > s.x0 - 4 ? M11_AT.rack : M11_AT.lift), up = x > s.x0 - 4;
  return up ? { id: 'm11_take', goal: f.m11_wedge ? 'Рычаг подпёрт креслом. Подойдите к стойке и решите, как забрать Регулятор' : 'Один держит рычаг, другой забирает Регулятор из стойки', hint: f.m11_wedge ? 'Можно сначала поговорить с Директором' : 'В одиночку рычаг можно подпереть креслом', at: r.at }
    : { id: 'm11_lift', goal: 'Регулятор держит реактор под городом. Поднимитесь на лифте Шпиля в машинный зал, 45-й этаж', hint: r.way || (f.m11_adapter ? 'Переходник готов, город останется со светом' : 'Чтобы город не погас, спросите мастера Ладыгу в зале автоматов или уговорите Директора'), at: r.at };
}
