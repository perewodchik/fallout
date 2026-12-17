// «Помнящие» (L10): передача с вышки «Волна». Четыре голоса — четыре сцены вокруг вышки и последнее слово. Сорвать эфир нельзя, можно только задержать.
// Ход — apps/server/src/legends/Efir.ts, вид — apps/client/src/Efir.tsx. Документ — docs/missions/l10-the-remembering.md
import { S } from '../stages.ts';
import type { DlgNode, Interactable } from '../mission.ts';
import { VOICE_TAPES } from './tapes.ts';
import { TOWN_DIALOGS, TOWN_FOLK, VERA_VOICES } from './townlife.ts';
import { VOLNA, VOLNA_PEN, VOLNA_SPEAKERS } from './volna.ts';

type P = [number, number];
/** Сколько голосов нужно для передачи: подходят и старые плёнки, и живые записи */
export const EFIR_NEED = 4;
export interface EfirVoice { id: string; title: string; who: string; text: string; garbled?: string; /** кто откликнется, если поставить этот голос */ echo?: string }
const ECHO: Record<string, string> = {
  live_shurup: 'Шуруп посветит на фургон прожектором с крана',
  live_praskovya: 'Караван из Сухого Ключа привезёт воду и бинты',
  live_ulka: 'Пчёлы с хутора прогонят фургон',
  live_shura: 'Дети Изделия споют, и дикие гули уйдут',
  voice_03: 'Мастер Ёлка поправит антенну',
  voice_08: 'Шериф Колт пришлёт двух стрелков',
  voice_12: 'Мать Атома замолчит: у неё тоже была дочь',
};
const LIVE_TITLE: Record<string, string> = { praskovya: 'Простыни и насос', shurup: 'Слово с крана', ulka: 'Голос улья', shura: 'Приходи прыгать' };
const ALL: EfirVoice[] = [
  ...VOICE_TAPES.filter(t => t.num >= 1 && t.num <= 12).map(t => ({ id: t.id, title: t.title, who: t.who, text: t.text, garbled: t.garbled, echo: ECHO[t.id] })),
  ...VERA_VOICES.map(v => ({ id: `live_${v}`, title: LIVE_TITLE[v], who: TOWN_FOLK.find(f => f.id === v)!.name, text: TOWN_DIALOGS[v].voice.text, echo: ECHO[`live_${v}`] })),
];
export const efirVoice = (id: string) => ALL.find(v => v.id === id);
/** Какие голоса уже есть у отряда: живые первыми, как обещал Лёня */
export const efirVoices = (tapes: string[], flags: Record<string, unknown>): EfirVoice[] => [...ALL.filter(v => v.id.startsWith('live_') && flags[`volna_voice_${v.id.slice(5)}`]), ...ALL.filter(v => tapes.includes(v.id))];
/** Речь по предложениям: помеха ставит голос на паузу, и он продолжается с того же места */
export function sentences(text: string): string[] {
  const list = text.replace(/[«»]/g, '').match(/[^.!?…]*[.!?…]+["\]]?\s*|[^.!?…]+$/g)?.map(s => s.trim()).filter(Boolean) ?? [text], out: string[] = [];
  for (const s of list) if (out.length && out[out.length - 1].length < 40) out[out.length - 1] += ` ${s}`; else out.push(s);
  if (out.length === 1 && out[0].includes(', ')) { const i = out[0].indexOf(', ', out[0].length * 0.4); if (i > 0) return [out[0].slice(0, i + 1), out[0].slice(i + 2)]; }
  return out;
}

export type EfirScene = 'tune' | 'van' | 'listen' | 'mother' | 'final';
export const EFIR_SCENES: EfirScene[] = ['tune', 'van', 'listen', 'mother', 'final'];
/** Флаг миссии сцены: по нему видны её точки */
export const efirFlag = (s: EfirScene) => `efir_${s}`;

/** Поворотная антенна у восточной стены студии: восемь положений ручкой */
export const EFIR_ANT = { x: 362.4, z: 261, steps: 8 };
/** Фургон с глушилкой: дорога с востока, где встаёт, куда уезжает */
export const EFIR_VAN = { road: [[424, 297], [394, 297], [380, 295.6], [366, 290.5], [360.5, 286.5], [356.5, 283]] as P[], speed: 6.5 };
const [VA, VB] = EFIR_VAN.road.slice(-2), VL = Math.hypot(VB[0] - VA[0], VB[1] - VA[1]), VF: P = [(VB[0] - VA[0]) / VL, (VB[1] - VA[1]) / VL];
/** Окно водителя: слева от кабины */
export const EFIR_DRIVER: P = [VB[0] + VF[1] * 1.75 + VF[0] * 0.3, VB[1] - VF[0] * 1.75 + VF[1] * 0.3];
/** Где садятся слушатели и где ходят двое диких */
export const EFIR_SEATS: P[] = [[351.6, 270.4], [353.2, 272], [355.2, 270.6], [357.2, 272], [358.8, 270.4]];
export const EFIR_WILD: P[] = [[362.5, 277.5], [347.5, 283.5]];
/** Люди Матери Атома: стоят поодаль и смотрят на студию */
export const EFIR_CULT: P[] = [[351, 285], [354.2, 286.4], [357.6, 286.4], [361, 285]];
export const EFIR_COLT: P[] = [[348.4, 279.2], [350.2, 278.6]];
/** Откуда приходят и куда уходят все пешие */
export const EFIR_FROM: P[] = [[374, 290], [351, 300], [368, 299]];

/** Снимок эфира для пульта, строки наверху экрана и цели */
export interface EfirView {
  openPanel: boolean; ready: boolean; have: number; slots: (string | null)[]; live: boolean; /** 0–3 — голоса, 4 — последнее слово */ scene: number
  /** голос стоит: помехи, глушилка, никого рядом, ждут ответа */ pause: '' | 'tune' | 'jam' | 'wait' | 'mother' | 'wild' | 'final'
  /** чистота приёма 0–1, положение антенны и ручки */ clean: number; ant: number; knob: number; solo: boolean
  /** как стоит фургон */ van: '' | 'come' | 'jam' | 'gone'; fight: boolean; customSpeech: string; zotov: boolean
}
export interface EfirStep { goal: string; hint: string; at: P[] }
const STUDIO: P = [VOLNA.studio[0], VOLNA.studio[1] + 5.4], CONSOLE: P = [355, 260.2];
/** Что делать прямо сейчас: одна строка для цели, меню и компаса */
export function efirStep(v: EfirView): EfirStep {
  const s = EFIR_SCENES[v.scene];
  if (s === 'tune') return { goal: 'Голос тонет в шипении. Поверните антенну у восточной стены студии, пока не станет чисто', hint: v.solo ? 'Ручку на пульте держит Лёня' : 'Второй в это время крутит ручку частоты на пульте', at: [[EFIR_ANT.x, EFIR_ANT.z]] };
  if (s === 'van') return v.van === 'jam' ? { goal: 'Фургон с тарелкой глушит передачу. Разбейте тарелку или договоритесь с водителем', hint: 'Ещё его можно подорвать или толкнуть машиной. Голос стоит на паузе и никуда не денется', at: [EFIR_VAN.road[5]] }
    : v.van === 'come' ? { goal: 'К вышке едет фургон с тарелкой. Встретьте его', hint: 'Он остановится южнее студии', at: [EFIR_VAN.road[5]] } : { goal: 'Голос звучит. Осмотритесь вокруг вышки', hint: '', at: [STUDIO] };
  if (s === 'listen') return v.pause === 'wild' ? { goal: 'Гули пришли послушать. Уведите от них двух диких: включите динамик на танцплощадке', hint: 'Слушателей не трогайте. Диких можно и застрелить', at: [VOLNA_SPEAKERS[2].sw] } : { goal: 'Гули садятся у студии и слушают. Не стреляйте в них', hint: 'Следом идут двое диких', at: [STUDIO] };
  if (s === 'mother') return v.fight ? { goal: 'Люди Матери Атома напали. Отбейте вышку', hint: 'Голос подождёт', at: EFIR_CULT.slice(1, 2) } : v.pause === 'mother' ? { goal: 'Мать Атома вышла на частоту. Ответьте ей в микрофон на пульте', hint: 'Её люди стоят у вышки, но первыми не стреляют', at: [CONSOLE] } : { goal: 'Голос звучит. Осталось последнее слово', hint: '', at: [STUDIO] };
  return { goal: v.pause === 'final' ? 'Последнее слово за вами. Подойдите к пульту и выберите, чем закончить' : 'Последнее слово в эфире', hint: 'Бой кончился, долина слушает', at: [CONSOLE] };
}

const ST = [S.hub], I = (id: string, name: string, x: number, z: number, r: number, hold: number, o: Partial<Interactable>): Interactable => ({ id, name, x, z, r, hold, stages: ST, place: true, ...o });
export const EFIR_INTERACT: Interactable[] = [
  I('efir_ant', 'Повернуть антенну', EFIR_ANT.x, EFIR_ANT.z + 0.75, 1.5, 0.5, { needs: 'efir_tune', stand: [EFIR_ANT.x, EFIR_ANT.z + 0.75], face: [EFIR_ANT.x, EFIR_ANT.z], work: 'lever' }),
  I('efir_knob', 'Подкрутить частоту', 356.2, 259.9, 1.2, 0.4, { needs: 'efir_tune', face: [356.2, 258.8], work: 'lever' }),
  I('efir_van', 'Поговорить с водителем', EFIR_DRIVER[0], EFIR_DRIVER[1], 1.6, 0, { needs: 'efir_jam', npc: 'efir_driver' }),
  I('efir_mic', 'Ответить в микрофон', CONSOLE[0], CONSOLE[1], 1.5, 0, { needs: 'efir_answer', npc: 'efir_mother' }),
];

const D = (text: string, options?: DlgNode['options'], end?: string): DlgNode => ({ who: 'Водитель фургона', text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const M = (text: string, options?: DlgNode['options'], end?: string): DlgNode => ({ who: 'Мать Атома', text, ...(options ? { options } : {}), ...(end ? { end } : {}) });
const ANSWERS: DlgNode['options'] = [
  { text: 'Аня Зотова обещала вернуться. Вы слышали её?', ok: 'anya', needFlag: 'efir_anya' },
  { text: 'Вы боитесь не памяти. Вы боитесь вспомнить.', ok: 'won', fail: 'doubt', check: { skill: 'Красноречие', req: 40 } },
  { text: 'Это не бог говорит. Это люди. Послушайте их.', ok: 'doubt' },
  { text: 'Уводите своих, или мы выгоним их сами.', ok: 'war' },
];
export const EFIR_DIALOGS: Record<string, Record<string, DlgNode>> = {
  efir_driver: {
    start: D('Отойди от машины! У меня приказ Матери: глушить, пока не замолчите. Я сам не слушаю, у меня вата в ушах.', [
      { text: 'Вытащите вату на минуту. Потом решайте.', ok: 'heard', fail: 'no', check: { skill: 'Красноречие', req: 35 } },
      { text: 'Сорок крышек, и у вас сломалась тарелка.', ok: 'paid', pay: 40 },
      { text: 'Тогда отойдите от тарелки.', ok: 'bye' },
    ]),
    no: D('Хитрый какой. Вата останется.', [{ text: 'Сорок крышек, и у вас сломалась тарелка.', ok: 'paid', pay: 40 }, { text: 'Тогда отойдите от тарелки.', ok: 'bye' }]),
    broke: D('Это не сорок. Я хоть и в вате, а считать умею.', undefined, 'bye'),
    heard: D('…Это что, мальчик? Настоящий? …У меня бабка так говорила, один в один. Скажу Матери, что кабель перетёрся. Только вы погромче сделайте.', undefined, 'efir_van_go'),
    paid: D('Ох, беда какая. Сломалась. Прямо на глазах. Поеду чинить, это надолго.', undefined, 'efir_van_go'),
    bye: D('Вот и стойте. А я поглушу.', undefined, 'bye'),
  },
  efir_mother: {
    start: M('Замолчите. Вы стучите в дверь её спальни. Двести лет она спит, и двести лет мы живы. Она проснётся!', ANSWERS),
    start2: M('Замолчите. Вы тронули то, что нельзя трогать, а теперь будите мёртвых. Память — это искра. Одна такая уже сожгла мир.', ANSWERS),
    anya: M('…Поставьте ещё раз. Где она говорит про отца. …Моей было одиннадцать. Я ей тоже обещала. Братья, снимите капюшоны. Мы послушаем до конца.', undefined, 'efir_mother_ok'),
    won: M('…Я помню. В том и беда, что помню. Хорошо. Пусть договорят. Но если долина после этого не уснёт, это будет на вас.', undefined, 'efir_mother_ok'),
    doubt: M('Людей я слышала. Они кричали, а потом стало тихо. С тех пор я берегу тишину. Зачем вам их голоса?', [
      { text: 'Чтобы кто-нибудь ответил. Одна из наших ждёт под землёй и слушает.', ok: 'won' }, { text: 'Чтобы вас перекричать.', ok: 'war' },
    ]),
    war: M('Тогда тишину принесут мои дети. Братья, к вышке!', undefined, 'efir_mother_war'),
  },
};
/** Отклики долины под последнее слово */
export const EFIR_REPLIES: [string, string][] = [
  ['Ржавый Брод · Шериф Колт', 'Говорит Брод. Мост стоит, все на палубе. Слышим вас. Не выключайте.'],
  ['Изделие · Мастер Ёлка', 'Изделие на связи! У нас вся площадь у одного приёмника. Старики плачут, дети спрашивают, кто такая Ксюша Ремез.'],
  ['Сухой Ключ · Староста Агафья', 'Это Агафья. Бабка Зоя слушает и кивает. Говорит, у голосов выговор правильный, медногорский.'],
];
export const EFIR_SILENCE = 12;
/** Стоит ли точка в загоне: диких уводит музыка оттуда */
export const EFIR_PEN: P = [(VOLNA_PEN.x0 + VOLNA_PEN.x1) / 2 + 1, (VOLNA_PEN.z0 + VOLNA_PEN.z1) / 2];
