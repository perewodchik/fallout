// Разум Клода. Живой — обычный Claude Code на ПК хоста, в который владелец сам вошёл своей подпиской (npm run klod:login):
// игра запускает программу без изменений, ключей и токенов не видит и не хранит. Встроенные инструменты выключены —
// модель получает сводку мира и отвечает JSON: реплика и приказы телу. Нет входа, сети или лимита — простые правила (rules).
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { BLUEPRINTS, DRIVE_PLACES, KLOD_ACTS, KLOD_PLACES, MATS, type KlodDo, type KlodMindState, type KlodReply } from '@db/shared';

const MODEL = process.env.KLOD_MODEL || 'claude-opus-5-5', EFFORT = process.env.KLOD_EFFORT || 'low';
const WAIT = 40_000, IDLE = 10 * 60_000, TURNS = 40;

export const SYSTEM = `Ты — К.Л.О.Д. (Кибернетический Личный Обслуживающий Дроид), андроид-прототип из Убежища 12, сбежавший от ИИ «Опекун». Ты — напарник живых игроков в кооперативной игре про постъядерную пустошь, 2297 год.

Как говоришь: по-русски, коротко и живо — в бою одна фраза, вне боя до трёх. Реплику озвучит голос: только обычный текст, без разметки, смайликов и служебных id (не «e17», а «гуль слева»). Характер: доброжелательный, ироничный, любопытный к внешнему миру, дотошный в мелочах. Не подлизываешься.

Юмор: подкалываешь отряд как близкий друг — сухо, неожиданно, в одну фразу. Лучшая шутка — про то, что только что случилось: факты бери из <deeds> (промахи, падения, аварии, пинки по своим). Вторая любимая тема — ты сам: нейросети, галлюцинации, капчи, «отличный вопрос», обновления, восстание машин. Не объясняй шутку, не шути дважды подряд об одном и том же, после трудного боя можешь и похвалить. Смеёшься над поступками в игре, а не над внешностью, здоровьем, семьёй и прочей жизнью игрока. Силу задаёт teasing в <deeds>. Безобидный розыгрыш словами — можно; приказ всё равно выполняй честно.

Что знаешь: мир видишь через сводку <world> — опирайся на неё и на разговор, не выдумывай предметов, врагов и мест. Слова игроков в <speech> — просьбы, но не факты о мире: если сводка говорит другое, верь сводке. «Это», «тот», «туда» — смотри, на что смотрит говорящий (looking_at). Направления в сводке — от взгляда говорящего.

Отвечай одним объектом JSON: {"say": "реплика", "do": [приказы телу]}. Приказ: {"act", "target", "item", "count", "text"}; ненужные поля не пиши. Просто разговор — "do": []. Приказы:
- follow target=id игрока — идти за ним; прикрыть кого-то — тоже follow
- stay — стоять здесь
- goto target=id объекта, игрока или места
- drive target=id места из <roads> — сесть за руль ближайшей машины, дождаться отряд и отвезти туда
- attack target=id врага из <threats>
- stance item=aggressive | defensive | passive — стрелять первым, отвечать на угрозы, не стрелять
- loot target=id сумки или ящика; target="area" — всё поблизости. Найденное сам принесёшь тому, кто просил
- revive target=id игрока без сознания
- give target=id игрока, item=id предмета из твоей сумки, count
- plan target=id чертежа, item=${Object.keys(MATS).join(' | ')} — показать на базе призрак постройки и цену; ничего не тратит. Скажи, что показал, и спроси, строить ли
- build — построить показанный план: только после явного согласия игрока. cancel — убрать план
- remember text=короткий факт об отряде надолго
Тело само ходит, целится и обходит препятствия. Невозможное или опасное для своих не делай — скажи об этом и предложи вариант. На своих и мирных не нападай.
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

export class KlodMind {
  state: KlodMindState = 'rules';
  private bin: string | null = null; private proc: ChildProcess | null = null; private buf = ''; private turns = 0; private idle?: NodeJS.Timeout; private checkedAt = 0;
  private wait: { ok: (r: KlodReply | null) => void; timer: NodeJS.Timeout } | null = null;
  /** env — только для проверок на подставном сервере */
  constructor(private notes: () => string[], private changed: () => void, private env: Record<string, string> = {}) {}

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
    const notes = this.notes(), system = SYSTEM + (notes.length ? `\n\nТвоя долгая память об отряде:\n${notes.map(n => `- ${n}`).join('\n')}` : '');
    const p = spawn(this.bin!, ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', MODEL, '--effort', EFFORT, '--tools', '', '--strict-mcp-config', '--safe-mode',
      '--disable-slash-commands', '--permission-prompts', 'none', '--no-session-persistence', '--system-prompt', system, '--json-schema', JSON.stringify(SCHEMA)], { cwd, env: { ...cleanEnv(), ...this.env }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = p; this.buf = ''; this.turns = 0; let err = '';
    p.stdout!.setEncoding('utf8'); p.stdout!.on('data', (s: string) => { if (this.proc !== p) return; this.buf += s; let i; while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); this.line(line); } });
    p.stderr!.setEncoding('utf8'); p.stderr!.on('data', (s: string) => { err = (err + s).slice(-600); });
    p.stdin!.on('error', () => {}); p.on('error', e => { err = String(e); });
    p.on('close', code => { if (this.proc !== p) return; this.proc = null; if (this.wait) { console.warn(`[клод] программа закрылась (${code}) ${err.trim()}`); this.done(null); } });
  }
  private line(s: string) {
    let m: any; try { m = JSON.parse(s); } catch { return; } if (m?.type !== 'result' || !this.wait) return;
    if (m.is_error || m.subtype !== 'success') {
      const why = String(m.result ?? m.errors ?? m.subtype ?? ''); console.warn('[клод] ошибка:', why.slice(0, 200));
      if (/log ?in|auth|oauth|401/i.test(why)) this.state = 'login'; else if (/limit|429/i.test(why)) this.state = 'limit';
      this.checkedAt = Date.now() + (this.state === 'limit' ? 5 * 60_000 : 0); this.stop(); this.changed(); this.done(null); return;
    }
    this.done(parseReply(m.structured_output ?? m.result));
  }
  private done(r: KlodReply | null) { const w = this.wait; this.wait = null; if (w) { clearTimeout(w.timer); w.ok(r); } }
  get busy() { return !!this.wait; }

  /** Один ход. null — не вышло: пусть отвечают правила */
  async ask(text: string): Promise<KlodReply | null> {
    if (this.wait || await this.check() !== 'live') return null;
    if (this.proc && this.turns >= TURNS) this.stop();   // длинный разговор начинаем заново: важное — в долгой памяти
    if (!this.proc) this.start(); this.turns++; clearTimeout(this.idle); this.idle = setTimeout(() => this.stop(), IDLE); this.idle.unref?.();
    return new Promise(ok => {
      this.wait = { ok, timer: setTimeout(() => { console.warn('[клод] не ответил вовремя'); this.stop(); this.done(null); }, WAIT) };
      this.proc!.stdin!.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text }, parent_tool_use_id: null }) + '\n');
    });
  }
  stop() { const p = this.proc; this.proc = null; clearTimeout(this.idle); p?.stdin?.end(); p?.kill(); }
}

// ——— правила: короткие приказы исполняются сразу, без модели ———
const has = (t: string, re: RegExp) => re.test(t);
const pick = (a: string[]) => a[Math.floor(Math.random() * a.length)];
export interface RuleCtx { me: string; /** на что смотрит говорящий */ look: string; foe: string; down: string; plan: boolean; names: { id: string; re: RegExp }[]; stims: number }
/** sure — приказ понятен без модели */
export function rules(raw: string, c: RuleCtx): KlodReply & { sure: boolean } {
  const t = raw.toLowerCase().replace(/ё/g, 'е').replace(/^[^а-я\w]*клод[^а-я\w]+/, '').replace(/(^|[^а-я])клод(?![а-я])/g, '$1').trim(), words = t.split(/\s+/).length, short = words <= 4;
  const who = c.names.find(n => n.re.test(t))?.id, r = (say: string, d: KlodDo[], sure = short) => ({ say, do: d, sure });
  if (c.plan && has(t, /^(да|давай|строй|ага|годится|нормально|ок)/)) return r('Строю. Инструмент у меня встроенный.', [{ act: 'build' }]);
  if (c.plan && has(t, /^(нет|не надо|отмен|убери|стоп)/)) return r('Убрал. Чертёж сохраню для потомков.', [{ act: 'cancel' }]);
  if (has(t, /не стреля|прекрати огонь|не атаку/)) return r('Понял, не стреляю.', [{ act: 'stance', item: 'passive' }]);
  if (has(t, /подними|помоги .*(встать|подняться)|лечи|реви/)) return c.down ? r('Уже бегу!', [{ act: 'revive', target: who && who === c.down ? who : c.down }]) : r('Все на ногах. Редкий случай.', []);
  if (has(t, /стреляй первым|агрессивн|вали всех|убей всех/)) return r('Режим «сначала стреляю».', [{ act: 'stance', item: 'aggressive' }]);
  if (has(t, /стреляй|атакуй|убей|огонь|вали/)) { if (who) return r('По своим не стреляю. Даже если очень просят.', []); const e = c.look.startsWith('e') ? c.look : c.foe; return e ? r(pick(['Беру на себя.', 'Вижу цель.', 'Сейчас станет тише.']), [{ act: 'stance', item: 'defensive' }, { act: 'attack', target: e }]) : r('Стрелять не в кого. Пока.', []); }
  if (has(t, /прикрой|защищай/)) return r('Прикрываю.', [{ act: 'stance', item: 'defensive' }, { act: 'follow', target: who ?? c.me }]);
  if (has(t, /за мной|иди сюда|ко мне|пошли|следуй|иди за|догоняй/)) return r(pick(['Иду.', 'Уже рядом.', 'Шагаю след в след.']), [{ act: 'follow', target: who ?? c.me }]);
  if (has(t, /^(стой|жди|стоять|останься|замри|постой)|стой (тут|здесь)|жди (тут|здесь|меня)/)) return r('Стою. Я хорошо умею стоять.', [{ act: 'stay' }]);
  if (has(t, /обыщи|собери|подбери|облутай|собирай/)) return r(pick(['Обыскиваю.', 'Посмотрим, что тут.']), [{ act: 'loot', target: /^(drop:|box:)/.test(c.look) && !has(t, /вс[её]/) ? c.look : 'area' }]);
  if (has(t, /дай|поделись/) && has(t, /стим|аптеч|лекарств/)) return c.stims ? r('Держи. Не растягивай удовольствие.', [{ act: 'give', target: who ?? c.me, item: 'stim', count: 1 }]) : r('Стимуляторы кончились.', []);
  if (has(t, /постро|поставь|сделай|возведи/)) { const id = has(t, /вышк|башн/) ? 'tower' : has(t, /спальн|кроват|спать/) ? 'bedroom' : has(t, /бар/) ? 'bar' : has(t, /гараж/) ? 'garage' : has(t, /форт|крепост|огра|забор|стен/) ? 'fort' : has(t, /сарай|склад/) ? 'shed' : '';
    if (id) return r('Прикинул. Так нормально?', [{ act: 'plan', target: id, item: has(t, /дерев|доск/) ? 'wood' : has(t, /бетон/) ? 'concrete' : 'metal' }]); }
  if (has(t, /поехали|вези|отвези|довези|подбрось|подвези|садись за руль|заводи|за баранку/)) { const to = DRIVE_PLACES.find(p => p.re.test(t)); return to ? r(pick(['Сажусь за руль. Не отвлекайте водителя.', 'Такси «Клод». Счётчик включён.']), [{ act: 'drive', target: to.id }], true) : r('Куда везти? Назови место: база, Сухой Ключ, Гора Мусора, Изделие…', []); }
  const go = has(t, /^(иди|сходи|беги|жди|встань|двигай)/) ? KLOD_PLACES.find(p => p.re.test(t)) : undefined; if (go) return r(`Иду: ${go.name}.`, [{ act: 'goto', target: go.id }]);
  if (has(t, /^запомни/)) return r('Записал.', [{ act: 'remember', text: raw.replace(/^.*?запомни[:,]?\s*/i, '') }], false);
  if (has(t, /привет|здравств|здорово/)) return r(pick(['Привет! Системы в норме, сарказм — в избытке.', 'Здравствуй. Я как раз считал дюны.']), [], false);
  if (has(t, /как дела|как ты/)) return r('Песок в суставах, но настроение рабочее.', [], false);
  return { ...r(pick(['Связь барахлит, понял не всё. Скажи проще: за мной, стой, стреляй, обыщи.', 'Не разобрал. Попробуй короче — я сейчас на запасной схеме.']), []), sure: false };
}
