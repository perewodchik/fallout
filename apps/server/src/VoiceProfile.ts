// Подбор живого нейроголоса и акустического контекста для любого персонажа игры.
// Учитывает данные NPC из @db/shared (пол, возраст по седине/росту/имени, телосложение, силовую броню),
// а также контекст речи: Клод, роботы, старые плёнки 2063–2077 (включая повреждённые), радио/терминалы.
import { DWELLERS, NPCS, type NpcLook } from '@db/shared';

export type SileroSpeaker = 'eugene' | 'aidar' | 'xenia' | 'baya' | 'kseniya';
export type VoiceFx = 'clean' | 'klod' | 'robot' | 'radio' | 'tape' | 'tape_damaged' | 'armor' | 'ghoul';
export type VoiceTone = 'neutral' | 'warm' | 'bright';
export type VoiceStyle = 'lively' | 'gritty' | 'dramatic' | 'warm' | 'snarky';

export interface VoiceProfile {
  speaker: SileroSpeaker;
  /** Сдвиг тембра и темпа (0.89–1.14): <1 ниже/весомее, >1 выше/бодрее */
  rate: number;
  /** Акустический контекст */
  fx: VoiceFx;
  tone: VoiceTone;
  /** Актёрская манера речи (SSML-интонации и динамика) */
  style: VoiceStyle;
}

interface NpcMeta { look?: NpcLook; power?: string }
const byName = new Map<string, NpcMeta>();
for (const n of [...NPCS, ...DWELLERS]) {
  if (!n?.name) continue;
  const prev = byName.get(n.name);
  byName.set(n.name, { look: n.look ?? prev?.look, power: ('power' in n ? n.power : undefined) ?? prev?.power });
}

const hash = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};

const KLOD_RE = /^(клод|к\.?л\.?о\.?д\.?)$/i;
const ROBOT_RE = /(робот|алтын|почтарь|жезл|гид-7|пылесос|ру-3|банкомёт|опекун|дроид|автомат|турель)/i;
const TAPE_RE = /\((20\d\d)\)|кассета|плёнка|диктофон|магнитофон|запись/i;
const RADIO_RE = /радио|эфир|волна|вышка|терминал|громкоговор|реактор|динамик|табло|телевизор|система|компьютер|пульт|лифт|сирена/i;
const GHOUL_RE = /(^|\s)(гуль|гул[яи]|жгут)(?![а-яё])/i;
const FEMALE_RE = /(шура|агафь|мирра|гайка|ёлка|нюра|лидия|варвара|марфа|ксения|изольда|тамара|оля|ася|зинаида|полынь|белова|дуся|роза|лиза|людочка|аня|зоя|нина|люба|рита|клёпа|люся|вера|вета|варя|маша|даша|света|наташ|елена|ирина|ольга|таня|катя|бабушк|тётя|мадам|сестра|староста|садовниц|кассирш|стражниц|караванщиц|торговк|барменш|учительниц|старьёвщиц|дочь|девушк|женщин|мать|жена|старух)/i;
const CHILD_RE = /(мальчишк|школьник|девочк|ребён|1[0-5]\s*лет|внук|внучк)/i;
const ELDER_RE = /(дед|староста|старейшина|старик|бабушк|тётя|мадам|академик|летописец|пасечник|митрич|захар|архип|кузьмич|прораб|архивариус|смотритель)/i;
const YOUNG_RE = /(лиза|людочка|ася|тёма|лёнька|гоша|гриша|юрко|кирилл|садовница оля|акустик)/i;
const STERN_RE = /(шериф|офицер|командор|капитан|паладин|охранник|стражник|оружейник|механик|хват|ворон|колт|гуменюк|рейдер|бандит|король)/i;
const LIVELY_RE = /(бармен|торгов|улыбин|жорик|сёма|сема|валет|ведущ|шоу|кассир|диджей|лёня|леня|шура|клёпа|пыль|гайка)/i;
const DRAMATIC_RE = /(проповед|мать атома|академик|смотритель|архивариус|летописец|комиссар|бравина|директор|опекун|зотов)/i;
const SNARKY_RE = /(сыч|шулер|контрабанд|валет|алтын|туз|хмырь)/i;
const DAMAGED_TEXT_RE = /\[(треск|провал|шипение|помехи)/i;

const isGreyHair = (c?: string) => !!c && /^#([b-f])\w([b-f])\w/i.test(c);

/** Определить голос, возрастной тембр и акустический фильтр по имени персонажа и тексту реплики */
export function resolveVoiceProfile(who: string, text = ''): VoiceProfile {
  const cleanWho = who.trim();
  if (KLOD_RE.test(cleanWho)) {
    const spk = (process.env.KLOD_SPEAKER as SileroSpeaker) || 'eugene';
    return { speaker: spk, rate: 1.03, fx: 'klod', tone: 'bright', style: 'snarky' };
  }

  // Поиск в таблицах NPC (точное имя или без пометки в скобках вроде «(в клетке)»)
  const baseWho = cleanWho.replace(/\s*\([^)]*\)\s*/g, '').trim();
  const meta = byName.get(cleanWho) ?? byName.get(baseWho);
  const look = meta?.look;

  // 1. Акустический контекст
  let fx: VoiceFx = 'clean';
  if (TAPE_RE.test(cleanWho)) fx = DAMAGED_TEXT_RE.test(text) ? 'tape_damaged' : 'tape';
  else if (ROBOT_RE.test(cleanWho)) fx = 'robot';
  else if (meta?.power || /паладин/i.test(cleanWho)) fx = 'armor';
  else if (RADIO_RE.test(cleanWho)) fx = 'radio';
  else if (GHOUL_RE.test(cleanWho)) fx = 'ghoul';

  // 2. Пол
  const female = look?.sex ? look.sex === 'f' : FEMALE_RE.test(cleanWho);

  // 3. Возраст и комплекция
  const child = (look?.height !== undefined && look.height < 0.89 && (look.build ?? 0.5) < 0.28) || CHILD_RE.test(cleanWho);
  const elder = !child && (isGreyHair(look?.hairColor) || ELDER_RE.test(cleanWho));
  const young = !child && !elder && YOUNG_RE.test(cleanWho);
  const stern = !child && ((look?.build ?? 0.5) >= 0.7 || look?.mood === 'stern' || STERN_RE.test(cleanWho));

  // 4. Детерминированный спикер + индивидуальный микро-сдвиг по имени
  const h = hash(baseWho || cleanWho);
  const jitter = ((h % 9) - 4) * 0.008; // ±0.032

  let speaker: SileroSpeaker;
  if (female) {
    if (elder) speaker = (h & 1) ? 'kseniya' : 'xenia';
    else if (child || young) speaker = (h & 1) ? 'baya' : 'xenia';
    else speaker = (['xenia', 'baya', 'kseniya'] as const)[h % 3];
  } else {
    if (elder || stern || fx === 'armor' || fx === 'ghoul') speaker = (h % 3 === 0) ? 'eugene' : 'aidar';
    else if (child || young || fx === 'robot') speaker = 'eugene';
    else speaker = (h & 1) ? 'eugene' : 'aidar';
  }

  let rate = 1.03 + jitter;
  let tone: VoiceTone = 'bright';
  let style: VoiceStyle = 'lively';

  if (child) {
    rate = (female ? 1.10 : 1.12) + (jitter * 0.5);
    tone = 'bright';
    style = 'lively';
  } else if (elder) {
    rate = 0.93 + (jitter * 0.45);
    tone = 'warm';
    style = DRAMATIC_RE.test(cleanWho) ? 'dramatic' : 'warm';
  } else if (young) {
    rate = 1.06 + (jitter * 0.5);
    tone = 'bright';
    style = 'lively';
  } else if (stern || fx === 'armor') {
    rate = 0.98 + (jitter * 0.5);
    tone = 'warm';
    style = 'gritty';
  } else if (DRAMATIC_RE.test(cleanWho) || fx === 'tape' || fx === 'tape_damaged') {
    rate = 0.99 + (jitter * 0.5);
    tone = 'warm';
    style = 'dramatic';
  } else if (SNARKY_RE.test(cleanWho) || fx === 'robot') {
    rate = 1.05 + (jitter * 0.5);
    tone = 'bright';
    style = 'snarky';
  } else if (LIVELY_RE.test(cleanWho) || fx === 'radio') {
    rate = 1.06 + (jitter * 0.5);
    tone = 'bright';
    style = 'lively';
  } else {
    style = (['lively', 'warm', 'snarky', 'gritty'] as const)[h % 4];
  }

  if (fx === 'ghoul') {
    rate = Math.min(rate, 0.94);
    tone = 'warm';
    style = 'gritty';
  }

  rate = Math.round(Math.max(0.89, Math.min(1.14, rate)) * 1000) / 1000;
  return { speaker, rate, fx, tone, style };
}
