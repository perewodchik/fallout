// Эмоции: шесть сразу, шесть — за заслуги (achievements.ts, reward.emote). Проверяет и гасит сервер (apps/server/src/Emotes.ts),
// колесо на удержании H — apps/client/src/Emotes.tsx, позы — apps/client/src/char/work.ts.
export interface EmoteDef { id: string; name: string; /** секунд; 0 — пока не пошёл */ time: number; /** заслуга, которая открывает */ ach?: string }
export const EMOTES: EmoteDef[] = [
  { id: 'wave', name: 'Помахать', time: 2.6 },
  { id: 'point', name: 'Показать рукой', time: 3 },
  { id: 'dance', name: 'Танец', time: 0 },
  { id: 'sit', name: 'Сесть', time: 0 },
  { id: 'bow', name: 'Поклон', time: 2.1 },
  { id: 'five', name: '«Пять!»', time: 7 },
  { id: 'pat', name: 'Похлопать по спине', time: 2.4, ach: 'potato_sack' },
  { id: 'way', name: 'Показать дорогу', time: 3, ach: 'navigator' },
  { id: 'hush', name: 'Палец к губам', time: 2.8, ach: 'no_snitch' },
  { id: 'wings', name: 'Руки в стороны', time: 0, ach: 'lap_of_honor' },
  { id: 'curtain', name: 'Поклон со сцены', time: 4.2, ach: 'intermission' },
  { id: 'doze', name: 'Спать на ходу', time: 0, ach: 'quiet_hour' },
];
export const emoteById = (id: unknown) => EMOTES.find(e => e.id === id);
/** «Пять»: на каком расстоянии ответить, как близко встают, сколько длится хлопок и когда в нём сходятся ладони */
export const FIVE = { reach: 2.6, gap: 1.0, clap: 1.1, hitAt: 0.3 };
/** Клиент → сервер 'emote': id эмоции; '' — хватит */
export interface MsgEmote { e: string }
/** Сервер → клиенты 'emotes': кто что показывает, t — сколько уже секунд, yaw — куда повёрнут (как yaw игрока). 'clap' — хлопок ладонями */
export interface MsgEmotes { m: Record<string, { e: string; t: number; yaw: number }> }
