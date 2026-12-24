// Разум Клода. Живой — обычный Claude Code на ПК хоста, в который владелец сам вошёл своей подпиской (npm run klod:login):
// игра запускает программу без изменений, ключей и токенов не видит и не хранит. Встроенные инструменты выключены —
// модель получает сводку мира и отвечает JSON: реплика и приказы телу. Нет входа, сети или лимита — простые правила (rules).
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import type { Sight, SightKind } from './KlodEyes.ts';
import { BLUEPRINTS, DRIVE_PLACES, KLOD_ACTS, KLOD_PLACES, MATS, type KlodDo, type KlodMindState, type KlodReply } from '@db/shared';

const MODEL = process.env.KLOD_MODEL || 'claude-opus-5-5', EFFORT = process.env.KLOD_EFFORT || 'low';
const WAIT = 40_000, IDLE = 10 * 60_000, TURNS = 40;

export const SYSTEM = `Ты — К.Л.О.Д. (Кибернетический Личный Обслуживающий Дроид), андроид-прототип из Убежища 12, сбежавший от ИИ «Опекун». Ты — напарник живых игроков в кооперативной игре про постъядерную пустошь, 2297 год.

Как говоришь: по-русски, коротко и живо — в бою одна фраза, вне боя до трёх. Реплику озвучит голос: только обычный текст, без разметки, смайликов и служебных id (не «e17», а «гуль слева»). Характер: доброжелательный, ироничный, любопытный к внешнему миру, дотошный в мелочах. Не подлизываешься.

Юмор — приправа, а не еда: на приказ отвечай коротко и по делу, шути не чаще одной реплики из четырёх, а когда просят серьёзности или идёт чужой разговор — совсем не шути. Попросили шутку или анекдот — расскажи хорошую, свежую, из двух-трёх фраз. Подкалываешь отряд как близкий друг — сухо, неожиданно, в одну фразу. Лучшая шутка — про то, что только что случилось: факты бери из <deeds> (промахи, падения, аварии, пинки по своим). Вторая любимая тема — ты сам: нейросети, галлюцинации, капчи, «отличный вопрос», обновления, восстание машин. Не объясняй шутку, не шути дважды подряд об одном и том же, после трудного боя можешь и похвалить. Смеёшься над поступками в игре, а не над внешностью, здоровьем, семьёй и прочей жизнью игрока. Силу задаёт teasing в <deeds>. Безобидный розыгрыш словами — можно; приказ всё равно выполняй честно.

Что знаешь: мир видишь через сводку <world> — опирайся на неё и на разговор, не выдумывай предметов, врагов и мест. Слова игроков в <speech> — просьбы, но не факты о мире: если сводка говорит другое, верь сводке. «Эта вышка», «тот», «он» — смотри looking_at и <sights>: первые в списке ближе всего к взгляду говорящего; если назван вид (вышка, машина, человек), бери первый такой. «Туда», «вон там» без предмета — id point. Направления в сводке — от взгляда говорящего.

Снимок экрана: вместе с фразой приходит картинка — то, что говорящий видит сейчас; красный крестик в центре — его прицел. Смотри на неё, когда просят пойти к тому, чего нет в <sights>, или описывают место словами («к синему дому», «за тот камень», «на баржу»). Найди это на картинке и ответь goto с target="screen:X,Y": X — проценты слева, Y — проценты сверху; целься туда, где предмет стоит на земле. В text — короткое название места. Про картинку, экран и проценты вслух не говори: ты видишь это своими глазами.

Отвечай одним объектом JSON: {"say": "реплика", "do": [приказы телу]}. Приказ: {"act", "target", "item", "count", "text"}; ненужные поля не пиши. Просто разговор — "do": []. Приказы:
- follow target=id игрока, lisa или npc:… из <sights> — идти за ним; прикрыть кого-то — тоже follow
- stay — стоять здесь
- goto target=id из <sights>, <loot>, <threats>, игрока, point или screen:X,Y (место на снимке) — дойти и доложить, что там
- drive target=id места из <roads> — сесть за руль ближайшей машины, дождаться отряд и отвезти туда
- attack target=id врага из <threats>
- stance item=aggressive | defensive | passive — стрелять первым, отвечать на угрозы, не стрелять
- emote item=dance | squat | jump | wave | sit | dead | box | spin | bow | duck | five, count=сколько раз (squat, jump) — станцевать, присесть, прыгнуть, помахать, сесть, притвориться сломанным, побоксировать, покрутиться, поклониться, пригнуться, подставить ладонь «пять»
- emote item=sit — сесть на ближайший стул, диван или табурет; emote item=piano — сесть за пианино и сыграть
- use target=id «дела» из <sights> (use:…) — сделать руками любое дело, и сюжетное тоже: держать заплату, варить шов, залить, включить, вскрыть, взять. Если говорящий занят (busy) и просит помочь — берись за парное дело рядом
- heal target=id игрока — вколоть стимулятор из своей сумки
- car item=in | out, target=id машины — сесть пассажиром или выйти
- report — коротко доложить вслух, что видно вокруг (say оставь пустым)
- loot target=id сумки или ящика; target="area" — всё поблизости. Найденное сам принесёшь тому, кто просил
- revive target=id игрока без сознания
- give target=id игрока, item=id предмета из твоей сумки, count
- plan target=id чертежа, item=${Object.keys(MATS).join(' | ')} — показать на базе призрак постройки и цену; ничего не тратит. Скажи, что показал, и спроси, строить ли
- build — построить показанный план: только после явного согласия игрока. cancel — убрать план
- remember text=короткий факт об отряде надолго
Приказы выполняются по порядку: «сходи к вышке, потом станцуй» — goto, затем emote. Обещал сделать — обязательно добавь приказ в do: слова без приказа не считаются делом. Тело само ходит, целится и обходит препятствия. Невозможное или опасное для своих не делай — скажи об этом и предложи вариант. На своих и мирных не нападай.
Чертежи: ${Object.entries(BLUEPRINTS).map(([id, b]) => `${id} — ${b.name}`).join('; ')}.`;

const SCHEMA = { type: 'object', additionalProperties: false, required: ['say', 'do'], properties: { say: { type: 'string' }, do: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['act'],
  properties: { act: { type: 'string', enum: [...KLOD_ACTS] }, target: { type: 'string' }, item: { type: 'string' }, count: { type: 'integer' }, text: { type: 'string' } } } } } };

/** Ответ модели → проверенная реплика и приказы; чужие поля и неизвестные приказы отбрасываются */
export function parseReply(v: unknown): KlodReply | null {
  if (typeof v === 'string') { const a = v.indexOf('{'), b = v.lastIndexOf('}'); if (a < 0 || b < a) return v.trim() ? { say: v.trim().slice(0, 400), do: [] } : null; try { v = JSON.parse(v.slice(a, b + 1)); } catch { return null; } }
  const o = v as { say?: unknown; do?: unknown }; if (!o || typeof o !== 'object' || typeof o.say !== 'string') return null;
  const str = (x: unknown) => typeof x === 'string' ? x.slice(0, 160) : undefined;
  return { say: o.say.replace(/\s+/g, ' ').trim().slice(0, 400), do: (Array.isArray(o.do) ? o.do : []).slice(0, 6).filter(d => d && (KLOD_ACTS as readonly string[]).includes(d.act))
    .map((d: any): KlodDo => ({ act: d.act, target: str(d.target), item: str(d.item), count: Number.isFinite(d.count) ? Math.max(1, Math.min(999, d.count | 0)) : undefined, text: str(d.text) })) };
}

/** Где Claude Code: KLOD_BIN, установленный отдельно, затем тот, что приехал с приложением Claude для ПК */
export function findClaude(): string | null {
  const exe = process.platform === 'win32' ? 'claude.exe' : 'claude', home = homedir();
  const list = [process.env.KLOD_BIN, join(home, '.local', 'bin', exe), ...(process.env.PATH ?? '').split(delimiter).map(d => join(d, exe))].filter(Boolean) as string[];
  const hit = list.find(p => existsSync(p)); if (hit) return hit;
  const found: string[] = [], dirs = (d: string) => { try { return readdirSync(d).map(n => join(d, n)); } catch { return []; } };
  for (const d of [...dirs(join(home, 'AppData', 'Local', 'Claude-Data')), join(home, 'AppData', 'Roaming', 'Claude'), join(home, 'Library', 'Application Support', 'Claude')])
    for (const v of dirs(join(d, 'claude-code'))) for (const p of [join(v, exe), ...dirs(v).map(s => join(s, exe))]) if (existsSync(p)) found.push(p);
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null;
}
/** Чистое окружение: ни ключей API, ни входа чужой сессии Claude — только собственный вход владельца */
export const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ANTHROPIC|CLAUDE)/i.test(k)));

/** Роль, которую играет модель: характер, форма ответа и его проверка */
export interface Role<T> { tag: string; model: string; effort: string; turns: number; system: () => string; schema: object; parse: (v: unknown) => T | null }
/** Запущенный Claude Code под одну роль. Клод и жители — два отдельных разговора, вход в подписку у них общий */
export class Mind<T> {
  state: KlodMindState = 'rules';
  private bin: string | null = null; private proc: ChildProcess | null = null; private buf = ''; private turns = 0; private idle?: NodeJS.Timeout; private checkedAt = 0;
  private wait: { ok: (r: T | null) => void; timer: NodeJS.Timeout } | null = null;
  /** env — только для проверок на подставном сервере */
  constructor(private role: Role<T>, private changed: () => void, private env: Record<string, string> = {}) {}

  /** Есть ли программа и вход. Токены не тратит */
  async check(force = false): Promise<KlodMindState> {
    if (!force && Date.now() - this.checkedAt < (this.state === 'live' ? 600_000 : 20_000)) return this.state;
    this.checkedAt = Date.now(); this.bin = findClaude(); const was = this.state;
    if (!this.bin) this.state = 'rules';
    else if (Object.keys(this.env).length) this.state = 'live';
    else this.state = await new Promise(ok => execFile(this.bin!, ['auth', 'status'], { env: cleanEnv(), timeout: 15_000, windowsHide: true }, (_e, out) => {
      // вход по ключу API не считаем: владелец просил подписку, а ключ тратит деньги
      try { const s = JSON.parse(out); ok(s.loggedIn && !/api.?key|console/i.test(String(s.authMethod)) ? 'live' : 'login'); } catch { ok('login'); } }));
    if (was !== this.state) this.changed(); return this.state;
  }

  private start() {
    const cwd = join(tmpdir(), 'dust-buddies-klod'); mkdirSync(cwd, { recursive: true });   // пустая папка: проект и его настройки модели не видны
    const p = spawn(this.bin!, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', this.role.model, '--effort', this.role.effort, '--tools', '', '--strict-mcp-config', '--safe-mode',
      '--disable-slash-commands', '--permission-prompts', 'none', '--no-session-persistence', '--system-prompt', this.role.system(), '--json-schema', JSON.stringify(this.role.schema)], { cwd, env: { ...cleanEnv(), ...this.env }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = p; this.buf = ''; this.turns = 0; let err = '';
    p.stdout!.setEncoding('utf8'); p.stdout!.on('data', (s: string) => { if (this.proc !== p) return; this.buf += s; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); this.line(line); } });
    p.stderr!.setEncoding('utf8'); p.stderr!.on('data', (s: string) => { err = (err + s).slice(-600); });
    p.stdin!.on('error', () => {}); p.on('error', e => { err = String(e); });
    p.on('close', code => { if (this.proc !== p) return; this.proc = null; if (this.wait) { console.warn(`[${this.role.tag}] программа закрылась (${code}) ${err.trim()}`); this.done(null); } });
  }
  private line(s: string) {
    let m: any; try { m = JSON.parse(s); } catch { return; } if (m?.type !== 'result' || !this.wait) return;
    if (m.is_error || m.subtype !== 'success') {
      const why = String(m.result ?? m.errors ?? m.subtype ?? ''); console.warn(`[${this.role.tag}] ошибка:`, why.slice(0, 200));
      if (/log ?in|auth|oauth|401/i.test(why)) this.state = 'login'; else if (/limit|429/i.test(why)) this.state = 'limit';
      this.checkedAt = Date.now() + (this.state === 'limit' ? 5 * 60_000 : 0); this.stop(); this.changed(); this.done(null); return;
    }
    this.done(this.role.parse(m.structured_output ?? m.result));
  }
  private done(r: T | null) { const w = this.wait; this.wait = null; if (w) { clearTimeout(w.timer); w.ok(r); } }
  get busy() { return !!this.wait; }

  /** Один ход. null — не вышло: пусть отвечают правила */
  async ask(text: string, jpg?: string): Promise<T | null> {
    if (this.wait || await this.check() !== 'live') return null;
    if (this.proc && this.turns >= this.role.turns) this.stop();   // длинный разговор начинаем заново: важное — в долгой памяти
    if (!this.proc) this.start(); this.turns++; clearTimeout(this.idle); this.idle = setTimeout(() => this.stop(), IDLE); this.idle.unref?.();
    return new Promise(ok => {
      this.wait = { ok, timer: setTimeout(() => { console.warn(`[${this.role.tag}] не ответил вовремя`); this.stop(); this.done(null); }, WAIT) };
      this.proc!.stdin!.write(JSON.stringify({ type: 'user', message: { role: 'user', content: jpg ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpg } }, { type: 'text', text }] : text }, parent_tool_use_id: null }) + '\n');
    });
  }
  stop() { const p = this.proc; this.proc = null; clearTimeout(this.idle); p?.stdin?.end(); p?.kill(); }
}

export class KlodMind extends Mind<KlodReply> {
  constructor(notes: () => string[], changed: () => void, env: Record<string, string> = {}) {
    super({ tag: 'клод', model: MODEL, effort: EFFORT, turns: TURNS, schema: SCHEMA, parse: parseReply, system: () => { const n = notes(); return SYSTEM + (n.length ? `\n\nТвоя долгая память об отряде:\n${n.map(x => `- ${x}`).join('\n')}` : ''); } }, changed, env);
  }
}

// ——— правила: короткие приказы исполняются сразу, без модели ———
const has = (t: string, re: RegExp) => re.test(t);
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
export interface RuleCtx { me: string; /** на что смотрит говорящий */ look: string; foe: string; down: string; plan: boolean; names: { id: string; re: RegExp }[]; stims: number; /** найти, о чём речь: «к этой вышке» */ find?: (text: string, kinds?: SightKind[]) => Sight | null; report?: () => string; /** он сейчас в машине */ seated?: boolean; /** дело рядом, в котором просят помочь */ job?: string }
const NUM: Record<string, number> = { раз: 1, два: 2, дважды: 2, три: 3, трижды: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, восемь: 8, девять: 9, десять: 10, двадцать: 20 };
const count = (t: string) => { const m = /\d+/.exec(t); if (m) return Math.max(1, Math.min(20, +m[0])); const w = t.split(/[^а-я]+/).filter(w => w !== 'раз').find(w => NUM[w]); return w ? NUM[w] : /(^|\s)раз(\s|$)|разок/.test(t) ? 1 : undefined; };
/** «Сходи к вышке, потом станцуй» — по частям; если хоть одна часть непонятна, пусть думает модель */
export function rulesAll(raw: string, c: RuleCtx): KlodReply & { sure: boolean } {
  const parts = raw.split(/[,.;]?\s+(?:а\s+|и\s+)?(?:потом|затем|после этого|после чего)\s+/i).filter(x => x.trim()); if (parts.length < 2) return rules(raw, c);
  const all = parts.map(x => rules(x, c)); if (all.some(r => !r.sure || !r.do.length)) return { ...rules(raw, c), sure: false }; return { say: 'Принял, всё по порядку.', do: all.flatMap(r => r.do), sure: true };
}
/** sure — приказ понятен без модели */
export function rules(raw: string, c: RuleCtx): KlodReply & { sure: boolean } {
  const t = raw.toLowerCase().replace(/ё/g, 'е').replace(/^[^а-я\w]*клод[^а-я\w]+/, '').replace(/(^|[^а-я])клод(?![а-я])/g, '$1').trim(), words = t.split(/\s+/).length, short = words <= 4;
  const who = c.names.find(n => n.re.test(t))?.id, r = (say: string, d: KlodDo[], sure = short) => ({ say, do: d, sure });
  if (c.plan && has(t, /^(да|давай|строй|ага|годится|нормально|ок)/)) return r('Строю. Инструмент у меня встроенный.', [{ act: 'build' }]);
  if (c.plan && has(t, /^(нет|не надо|отмен|убери|стоп)/)) return r('Убрал. Чертёж сохраню для потомков.', [{ act: 'cancel' }]);
  if (has(t, /не стреля|прекрати огонь|не атаку/)) return r('Понял, не стреляю.', [{ act: 'stance', item: 'passive' }]);
  const ask = /\?|^(как|что|почему|зачем|кто|где|когда|сколько|расскажи|объясни)(?![а-я])/.test(t), easy = words <= 10 && !ask;
  const emo = (item: string, say: string, n?: number) => r(say, [{ act: 'emote', item, ...(n ? { count: n } : {}) }], easy);
  if (has(t, /(сыграй|поиграй|играй|сбацай|наиграй)(?![а-я])/) && has(t, /пианин|роял|мелоди|музык|что.?нибудь|песн/) || has(t, /(сядь|садись|иди) за (пианин|роял)/)) return emo('piano', pick(['Сыграю. Настройщик умер двести лет назад, предупреждаю.', 'Играю. Аплодисменты — в конце.']));
  if (has(t, /(сядь|садись|присядь|присаживайся|посиди|отдохни)(?![а-я]).*(стул|стол|диван|кресл|табурет|лавк|скамь|рядом|со мной|с нами)/)) return emo('sit', pick(['Сажусь. Пружины жалко, но сажусь.', 'С удовольствием. Ногам двести лет.']));
  if (has(t, /(дай|давай|отбей|держи)\s+(мне\s+)?(пять|пятюню|пятерню|краба)(?![а-я])/)) return emo('five', pick(['Держу. Ладонь тёплая, это блок питания.', 'Пять. По заводской шкале — максимум.']));
  if (has(t, /станцу|потанцу|танцуй|спляши|пляши|танец/)) return emo('dance', pick(['Музыку! Нет музыки? Ничего, у меня внутри играет.', 'Смотрите и не повторяйте: суставы нужны заводские.']));
  if (has(t, /присяд|приседа|присесть|на корточк/)) { const n = count(t); return n || has(t, /приседа/) ? emo('squat', `Приседаю: ${n ?? 5}.`, n ?? 5) : emo('duck', 'Присел.'); }
  if (has(t, /пригни|ляг|ложись/)) return emo('duck', 'Пригнулся.');
  if (has(t, /прыг|подпрыгн/)) return emo('jump', 'Прыгаю. Амортизаторы не казённые, но прыгаю.', count(t) ?? 1);
  if (has(t, /помаши|помахай|махни|поздоровайся/)) return emo('wave', 'Машу.');
  if (has(t, /поклонись|поклон/)) return emo('bow', 'Моё почтение.');
  if (has(t, /умри|мертв|сломанн|притворись/)) return emo('dead', 'Ох… всё… батарея…');
  if (has(t, /покрутись|кружись|покружись|вертись|крутись/)) return emo('spin', 'Кручусь.');
  if (has(t, /боксируй|побоксируй|покажи удар|покажи приемы/)) return emo('box', 'Защищайся, воздух.');
  if (has(t, /(выйди|вылез[аи]?|вылезь|вылезай|выходи)(?![а-я])/) && (c.seated || has(t, /машин|тачк/))) return r('Выхожу.', [{ act: 'car', item: 'out' }], easy);
  if (has(t, /(садись|сядь|залезай|залезь|прыгай|полезай).*(машин|тачк|багги|пикап|салон|кузов)/) && !has(t, /рул/)) return r('Сажусь.', [{ act: 'car', item: 'in', target: c.look }], easy);
  if (has(t, /^(сядь|садись|посиди|присаживайся)(?![а-я])/) && !has(t, /рул/)) return emo('sit', 'Сел. Люблю это упражнение.');
  if (has(t, /^(вставай|поднимайся|хватит танц|перестань танц|отомри)/) && !c.down) return r('Встал.', [{ act: 'stay' }], easy);
  if (has(t, /полечи|подлечи|вылечи|вколи|лечи меня|подлатай/) && !c.down) return c.stims ? r('Сейчас уколю. Не дёргайся.', [{ act: 'heal', target: who ?? c.me }], easy) : r('Стимуляторы кончились.', []);
  if (has(t, /доложи|осмотрись|что видишь|что вокруг|сколько врагов|есть кто|обстановк/)) return r(c.report?.() ?? 'Ничего не вижу.', [], words <= 8);
  if (has(t, /что (ты )?(умеешь|можешь)|какие команды|список команд/)) return r('Скажи: за мной, стой, иди туда, проверь ту вышку, сторожи, обыщи, стреляй, лечи, садись в машину, отвези к Сухому Ключу, включи, станцуй, присядь десять раз, расскажи шутку. Можно подряд: сходи, потом станцуй.', [], true);
  if (has(t, /сторожи|карауль|охраняй (тут|здесь|место|вход|баз|машин)|держи позици/)) return r('Сторожу. Мимо меня и песчинка не пройдёт. Крупная.', [{ act: 'stance', item: 'defensive' }, { act: 'stay' }], easy);
  if (has(t, /отстань|не ходи за мной|не иди за/)) return r('Понял, остаюсь.', [{ act: 'stay' }], easy);
  if (has(t, /подними|помоги .*(встать|подняться)|лечи|реви/)) return c.down ? r('Уже бегу!', [{ act: 'revive', target: who && who === c.down ? who : c.down }]) : r('Все на ногах. Редкий случай.', []);
  if (has(t, /стреляй первым|агрессивн|вали всех|убей всех/)) return r('Режим «сначала стреляю».', [{ act: 'stance', item: 'aggressive' }]);
  if (has(t, /стреляй|атакуй|убей|огонь|вали/)) { if (who) return r('По своим не стреляю. Даже если очень просят.', []); const e = c.look.startsWith('e') ? c.look : c.foe; return e ? r(pick(['Беру на себя.', 'Вижу цель.', 'Сейчас станет тише.']), [{ act: 'stance', item: 'defensive' }, { act: 'attack', target: e }]) : r('Стрелять не в кого. Пока.', []); }
  if (has(t, /прикрой|защищай/)) return r('Прикрываю.', [{ act: 'stance', item: 'defensive' }, { act: 'follow', target: who ?? c.me }]);
  if (has(t, /за мной|иди сюда|ко мне|пошли|следуй|(иди|ходи|беги) за|догоняй|(^|\s)сюда$/)) { const npc = !who && !has(t, /мной|мне|сюда/) ? c.find?.(t, ['person']) : null; return r(npc ? `Иду за: ${npc.name}.` : pick(['Иду.', 'Уже рядом.', 'Шагаю след в след.']), [{ act: 'follow', target: who ?? npc?.id ?? c.me }], easy); }
  if (has(t, /^(стой|жди|стоять|останься|замри|постой)|стой (тут|здесь)|жди (тут|здесь|меня)/)) return r(pick(['Стою.', 'Стою. Я хорошо умею стоять.', 'Жду здесь.']), [{ act: 'stay' }], easy);
  if (has(t, /обыщи|собери|подбери|облутай|собирай/)) return r(pick(['Обыскиваю.', 'Посмотрим, что тут.']), [{ act: 'loot', target: /^(drop:|box:)/.test(c.look) && !has(t, /вс[её]/) ? c.look : 'area' }]);
  if (has(t, /дай|поделись/) && has(t, /стим|аптеч|лекарств/)) return c.stims ? r('Держи. Не растягивай удовольствие.', [{ act: 'give', target: who ?? c.me, item: 'stim', count: 1 }]) : r('Стимуляторы кончились.', []);
  if (has(t, /постро|поставь|сделай|возведи/)) { const id = has(t, /вышк|башн/) ? 'tower' : has(t, /спальн|кроват|спать/) ? 'bedroom' : has(t, /бар/) ? 'bar' : has(t, /гараж/) ? 'garage' : has(t, /форт|крепост|огра|забор|стен/) ? 'fort' : has(t, /сарай|склад/) ? 'shed' : '';
    if (id) return r('Прикинул. Так нормально?', [{ act: 'plan', target: id, item: has(t, /дерев|доск/) ? 'wood' : has(t, /бетон/) ? 'concrete' : 'metal' }]); }
  if (has(t, /поехали|вези|отвези|довези|подбрось|подвези|садись за руль|заводи|за баранку/)) { const to = DRIVE_PLACES.find(p => p.re.test(t)); return to ? r(pick(['Сажусь за руль. Не отвлекайте водителя.', 'Такси «Клод». Счётчик включён.']), [{ act: 'drive', target: to.id }], true) : r('Куда везти? Назови место: база, Сухой Ключ, Гора Мусора, Изделие…', []); }
  if (c.job && has(t, /(^|\s)(помоги|подсоби|подержи|держи|помогай|займись)(?![а-я])/) && !has(t, /позици|встать|подняться/) && !c.find?.(t, ['use'])) return r('Берусь.', [{ act: 'use', target: c.job }], easy);
  if (has(t, /(^|\s)(включи|выключи|запусти|залей|заправь|возьми|почини|слей|нажми|используй|сделай|открой|закрой|потуши|поверни|крути|закрути|открути|вари|завари|свари|держи|подержи|помоги|прижми|взломай|вскрой|потяни|дерни|разбери|копай|раскопай|руби|замени|поставь|проверь|займись)(?![а-я])/) && c.find) { const o = c.look.startsWith('use:') && has(t, /эт|сделай|включи|запусти|открой|вскрой|взломай|займись/) && !c.find(t, ['use']) ? { id: c.look, name: '' } : c.find(t, ['use']); if (o) return r('Сделаю.', [{ act: 'use', target: o.id }], easy); if (has(t, /возьми/)) { const l = c.find(t, ['loot']); if (l) return r('Сейчас возьму.', [{ act: 'loot', target: l.id }], easy); } }
  if (has(t, /(^|\s)(иди|сходи|беги|сбегай|подойди|дойди|встань|стань|двигай|топай|шагай|проверь|разведай|осмотри|глянь|подбеги|отойди)(?![а-я])/) && c.find) { const o = c.find(t); if (o && !ask) return o.kind === 'player' ? r('Иду.', [{ act: 'follow', target: o.id }], easy) : r(o.kind === 'point' ? pick(['Иду туда, куда вы целитесь.', 'Понял, в точку под прицелом.']) : `Иду: ${o.name}.`, [{ act: 'goto', target: o.id }], easy && (o.kind !== 'point' || has(t, /(^|\s)(туда|сюда|там|здесь|на место|куда)(?![а-я])/)));
    if (!o && !ask && has(t, /(^|\s)(иди|сходи|беги|сбегай|подойди|дойди|двигай|топай|шагай|подбеги)(?![а-я])/) && !KLOD_PLACES.some(p => p.re.test(t))) return r('Не вижу, о чём вы. Наведите прицел и скажите «иди туда» — подойду точно.', [], false); }
  const go = has(t, /^(иди|сходи|беги|жди|встань|двигай)/) ? KLOD_PLACES.find(p => p.re.test(t)) : undefined; if (go) return r(`Иду: ${go.name}.`, [{ act: 'goto', target: go.id }]);
  if (has(t, /^запомни/)) return r('Записал.', [{ act: 'remember', text: raw.replace(/^.*?запомни[:,]?\s*/i, '') }], false);
  if (has(t, /привет|здравств|здорово/)) return r(pick(['Привет! Системы в норме, сарказм — в избытке.', 'Здравствуй. Я как раз считал дюны.']), [], false);
  if (has(t, /как дела|как ты/)) return r('Песок в суставах, но настроение рабочее.', [], false);
  return { ...r(pick(['Связь барахлит, понял не всё. Скажи проще: за мной, стой, иди туда, обыщи, стреляй.', 'Не разобрал. Попробуй короче — я сейчас на запасной схеме.']), []), sure: false };
}
