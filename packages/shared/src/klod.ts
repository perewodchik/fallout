// К.Л.О.Д. — напарник с живым умом: числа тела, приказы, места. Тело и разум — apps/server/src/Klod.ts и KlodMind.ts,
// документ — docs/systems/claude-companion.md.
import { GATE67, STATION } from './anchors.ts';
import type { NewPiece } from './building.ts';
import { PLACES } from './places.ts';

export const KLOD = { id: 'klod', name: 'Клод', hp: 160, walk: 2.4, run: 5.4, keep: 2.6, /** с какого расстояния идёт отвечать на «пять» */ five: 9,
  /** бой: дальность, выстрелов в секунду, урон */ range: 34, rate: 2.2, dmg: 13, weapon: 'pistol10',
  /** сам встаёт после перезагрузки, с */ reboot: 25, healTime: 4,
  /** в отряде из 4 игроков его нет — баланс */ maxPlayers: 3 } as const;

export const KLOD_ACTS = ['follow', 'stay', 'goto', 'drive', 'attack', 'stance', 'loot', 'revive', 'give', 'plan', 'build', 'cancel', 'remember', 'emote', 'use', 'heal', 'car', 'report'] as const;
/** Что он умеет показать телом: длительность по умолчанию, с (приседы и прыжки — за один раз) */
export const KLOD_EMOTES: Record<string, { name: string; time: number; each?: boolean }> = {
  dance: { name: 'танцует', time: 12 }, squat: { name: 'приседает', time: 1.5, each: true }, jump: { name: 'прыгает', time: 0.8, each: true }, wave: { name: 'машет рукой', time: 2.6 }, sit: { name: 'сидит', time: 3600 }, piano: { name: 'играет на пианино', time: 60 },
  dead: { name: 'притворяется сломанным', time: 6 }, box: { name: 'боксирует с тенью', time: 5 }, spin: { name: 'кружится', time: 3 }, bow: { name: 'кланяется', time: 2 }, five: { name: 'держит ладонь', time: 7 }, duck: { name: 'пригнулся', time: 3600 } };
export type KlodAct = (typeof KLOD_ACTS)[number];
/** Приказ телу. target — id из сводки; item — предмет, материал или стойка; text — заметка */
export interface KlodDo { act: KlodAct; target?: string; item?: string; count?: number; text?: string }
export interface KlodReply { say: string; do: KlodDo[] }
export type Stance = 'aggressive' | 'defensive' | 'passive';

/** Разум: live — Claude по подписке хоста, login — программа есть, но вход не выполнен, rules — по правилам, limit — лимит подписки */
export type KlodMindState = 'live' | 'login' | 'rules' | 'limit';
/** Насколько он язвит: тихо — только отвечает, в меру, жги — режим прожарки. Меняют словами («помолчи», «жги») или в браслете */
export const KLOD_TEASE = ['quiet', 'normal', 'roast'] as const;
export type KlodTease = (typeof KLOD_TEASE)[number];
/** Сервер → клиенты 'klod': чем занят разум и план постройки (голубой призрак) */
export interface MsgKlod { mind: KlodMindState; think: boolean; plan: NewPiece[] | null; doing: string; tease: KlodTease }

/** Места поверхности, куда его можно послать */
export const KLOD_PLACES: { id: string; name: string; x: number; z: number; re: RegExp }[] = [
  { id: 'station', name: 'база у заправки «Атом-Ойл»', x: STATION.x + 4, z: STATION.z + 1, re: /заправк|баз[аеуы]|атом/i },
  { id: 'hills', name: 'пригород Солнечные Холмы', x: 478, z: 96, re: /пригород|холм|дом[ауе]?(?![а-я])/i },
  { id: 'gate', name: 'ворота Моста', x: 500, z: -258, re: /ворот|мост/i },
  { id: 'cave', name: 'пещера у выхода из убежища', x: GATE67.x, z: GATE67.z - 9.4, re: /пещер|выход/i },
];

/** Куда он отвезёт на машине: места рядом плюс поселения долины */
export const DRIVE_PLACES: { id: string; name: string; x: number; z: number; re: RegExp }[] = [
  ...([['klyuch', /ключ/i], ['izdelie', /издели|воронк/i], ['gora', /гор[аеуы](?![а-я])|мусор/i], ['hutor', /хутор|пасечник/i], ['harbor', /гаван|трейлер/i], ['zeppelin', /дирижабл|буревестник/i], ['wheel', /колес[оау](?![а-я])/i]] as [string, RegExp][])
    .map(([id, re]) => { const p = PLACES.find(p => p.id === id)!; return { id, name: p.name, x: p.x, z: p.z, re }; }),
  ...KLOD_PLACES,
];
