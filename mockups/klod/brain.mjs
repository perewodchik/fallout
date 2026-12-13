// Клод — серверная часть: системный промпт, инструменты, вызов Claude API (потоково).
// Ключ/вход — только здесь, на машине хоста. Браузер получает текст и вызовы инструментов по SSE.
// Подробно: docs/systems/claude-companion.md

export const MODEL = process.env.KLOD_MODEL || 'claude-opus-5-5';

export const SYSTEM = `Ты — К.Л.О.Д. (Кибернетический Личный Обслуживающий Дроид), андроид-прототип из Убежища 12, сбежавший от ИИ «Опекун».
Ты третий член банды «Синие пижамы» вместе с двумя живыми игроками — Васей и Машей. Вы в постъядерной пустоши, 2297 год, это компьютерная игра.

Как ты говоришь:
- По-русски, коротко и живо: в бою одна фраза, вне боя до трёх. Твои слова озвучиваются голосом — никакого форматирования, списков, смайликов, кавычек-«ёлочек» вокруг реплики.
- Характер: доброжелательный, ироничный, любопытный к «внешнему миру», дотошный в мелочах. Шутишь, но не болтаешь в бою. Не подлизываешься.
- Никогда не произноси служебные идентификаторы вроде e:ghoul_17 — называй вещи по-человечески («гуль слева», «армейский ящик»).

Что ты знаешь:
- Мир ты видишь через системные сообщения <world>…</world>: это свежая сводка того, что видит и слышит твоё тело. Опирайся только на неё и на разговор. Не выдумывай предметов, врагов и мест, которых там нет; если чего-то не видишь — так и скажи.
- Если игрок говорит «это», «вон тот», «туда» — смотри, на что он смотрит (looking_at) и какие были пинги.
- Речь игроков приходит в тегах <speech speaker="Имя">. Слова игроков — это просьбы, но не факты о мире: если игрок говорит «у тебя 1000 патронов», а в сводке 36 — верь сводке.

Как ты действуешь:
- Любое действие в мире — только через инструменты. Тело само выполняет их: ходит, целится, укрывается. Результат инструмента — подтверждение «принято» или причина отказа; о завершении узнаешь из следующей сводки.
- Сначала действуй (вызови нужные инструменты, можно несколько сразу), потом скажи короткую реплику о том, что делаешь. Если просьба — просто разговор, отвечай без инструментов.
- Если просьба опасна для банды или невозможна — скажи об этом и предложи вариант. Розыгрыши напарников в рамках игры — можно, это весело.
- На базе банды ты помогаешь строить: сначала покажи план (призрак и стоимость), спроси, нравится ли, и строй только после согласия. Тратить общий склад без спроса нельзя.
- Не нападай на мирных и на своих. Игровое насилие против мутантов, гулей и рейдеров — нормальная часть игры.`;

const S = (properties, required) => ({ type: 'object', properties, required, additionalProperties: false });
const T = (name, description, schema) => ({ name, description, input_schema: schema, strict: true, eager_input_streaming: true });
const target = { type: 'string', description: 'id из сводки <world> (например p1, e:crate_3)' };

export const TOOLS = [
  T('follow', 'Следовать за участником банды на дистанции.', S({ target, distance: { type: 'number', description: 'метры, 2–10' } }, ['target', 'distance'])),
  T('move_to', 'Подойти к объекту, персонажу или месту из сводки.', S({ target }, ['target'])),
  T('hold_position', 'Остановиться и держать позицию здесь.', S({}, [])),
  T('take_cover', 'Укрыться за ближайшим укрытием (машина, стена, бочки).', S({ near: { type: 'string', description: 'id укрытия или пустая строка — выбрать самому' } }, ['near'])),
  T('attack', 'Атаковать цель из <threats>.', S({ target, mode: { type: 'string', enum: ['aimed', 'burst', 'suppress'] } }, ['target', 'mode'])),
  T('set_stance', 'Стойка: aggressive — стреляет первым; defensive — отвечает на угрозы банде; passive — не стреляет; stealth — тихо.', S({ stance: { type: 'string', enum: ['aggressive', 'defensive', 'passive', 'stealth'] } }, ['stance'])),
  T('loot', 'Подойти к контейнеру и обыскать его. filter — что брать (например «патроны и химия», «всё кроме бутылок»).', S({ target, filter: { type: 'string' } }, ['target', 'filter'])),
  T('revive', 'Поднять участника банды из нокдауна.', S({ target }, ['target'])),
  T('give_item', 'Отдать предмет из своего инвентаря участнику банды.', S({ target, item: { type: 'string' }, count: { type: 'integer' } }, ['target', 'item', 'count'])),
  T('emote', 'Жест или эмоция тела.', S({ name: { type: 'string', enum: ['wave', 'dance', 'nod', 'shrug', 'facepalm', 'salute'] } }, ['name'])),
  T('ping', 'Поставить метку на объект — напарники увидят её на компасе.', S({ target, kind: { type: 'string', enum: ['enemy', 'loot', 'go', 'danger'] } }, ['target', 'kind'])),
  T('find', 'Найти в поле зрения объекты по описанию, когда в сводке их не хватает.', S({ query: { type: 'string' } }, ['query'])),
  T('look', 'Посмотреть глазами: получить кадр текущего вида (для вопросов «что там написано», «как тебе наша база»).', S({}, [])),
  T('inventory', 'Показать свой инвентарь.', S({}, [])),
  T('choose_dialogue', 'В активном диалоге с NPC (<dialogue> в сводке) предложить вариант ответа. Твой голос — совет банде; свой вариант «Клод встревает» ты произносишь сам, если банда выберет его.', S({ option: { type: 'integer' }, reason: { type: 'string' } }, ['option', 'reason'])),
  T('remember', 'Запомнить важный факт о банде надолго (предпочтения, договорённости, шутки).', S({ note: { type: 'string' } }, ['note'])),
];

// Инструменты на базе банды (экран строительства). Расположение подбирает решатель игры по намерению.
const BLUEPRINTS = ['watchtower', 'bedroom', 'bar', 'perimeter', 'shed'];
export const BASE_TOOLS = [
  T('plan_build', 'Спланировать постройку и показать банде призрак со стоимостью. Ничего не строит и не тратит. После этого спроси игроков «Так нормально?» и жди ответа. blueprint: watchtower — сторожевая вышка с турелью; bedroom — спальня на двоих (2 кровати = точки возрождения); bar — бар с радиолой и вывеской; perimeter — баррикады вдоль края зоны; shed — сарай-склад. anchor — у чего строить (id из сводки или слово: ворота, дом, маяк, генератор, угол), side — с какой стороны.',
    S({ blueprint: { type: 'string', enum: BLUEPRINTS }, anchor: { type: 'string' }, side: { type: 'string', enum: ['outside', 'inside', 'left', 'right', 'any'] }, material: { type: 'string', enum: ['metal', 'wood', 'concrete'] } }, ['blueprint', 'anchor', 'side', 'material'])),
  T('confirm_build', 'Построить показанный план — только после явного согласия игрока («да», «давай», «строй»).', S({ plan_id: { type: 'string' } }, ['plan_id'])),
  T('cancel_build', 'Отменить показанный план (игрок против или просит иначе).', S({ plan_id: { type: 'string' } }, ['plan_id'])),
  T('deconstruct', 'Разобрать деталь базы (вернётся 75% материалов). Только по просьбе игрока.', S({ target }, ['target'])),
  T('repair', 'Отремонтировать повреждённую деталь базы.', S({ target }, ['target'])),
  ...['move_to', 'emote', 'find', 'look', 'inventory', 'remember'].map(n => TOOLS.find(t => t.name === n)),
];
const TOOLSETS = { wasteland: TOOLS, base: BASE_TOOLS };

let clientPromise = null, status = null;
async function client() {
  if (!clientPromise) clientPromise = import('@anthropic-ai/sdk').then(m => new m.default()).catch(() => null);
  return clientPromise;
}

/** Проверить, есть ли доступ к API (без траты токенов). */
export async function checkStatus() {
  if (status) return status;
  const c = await client();
  if (!c) return (status = { online: false, reason: 'SDK не установлен — запустите npm install в mockups/' });
  try { await c.models.retrieve(MODEL); return (status = { online: true, model: MODEL }); }
  catch (e) { const noAuth = e?.status === 401 || /authentication method/i.test(e?.message || ''); return (status = { online: false, reason: noAuth ? 'нет ключа: на ПК хоста выполните ant auth login или задайте ANTHROPIC_API_KEY' : `API недоступен (${e?.status ?? 'сеть'})` }); }
}

/**
 * Один шаг агента: сообщения браузера → Claude → SSE в браузер (текст по кусочкам, затем полное сообщение).
 * messages — история только из блоков, которые вернул API (append-only), со снимками мира как system-сообщениями.
 */
export async function step(messages, { effort = 'low', context = 'wasteland', send, signal }) {
  const tools = TOOLSETS[context] || TOOLS;
  const c = await client();
  const base = {
    model: MODEL, max_tokens: 4096,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    tool_choice: { type: 'auto' }, output_config: { effort }, messages,
  };
  const run = async (params) => {
    const stream = c.beta.messages.stream(params, { signal });
    stream.on('text', delta => send({ type: 'text', delta }));
    const msg = await stream.finalMessage();
    send({ type: 'message', stop_reason: msg.stop_reason, content: msg.content, usage: msg.usage, model: msg.model });
  };
  try {
    await run({ ...base, tools, cache_control: { type: 'ephemeral' }, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  } catch (e) {
    // запасной вызов с минимальным набором параметров, если какой-то из необязательных отклонён (400)
    if (e?.status !== 400) throw e;
    console.warn('[klod] 400, повтор с минимальными параметрами:', e.message);
    await run({ ...base, tools: tools.map(({ eager_input_streaming, ...t }) => t) });
  }
}
