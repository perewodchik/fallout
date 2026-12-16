// Раздел «Мир»: рантайм-конфиг, сохранения/снимки, время, события, враги, машины, компаньоны, сюжет, розыск, флаги.
import { useEffect, useState } from 'react';
import {
  EVENTS, STAGES, type BanEntry, type FlagEntry, type PlayerRow, type RpcResponse,
  type SnapshotDiff, type SnapshotMeta, type StatusView,
} from '@db/shared';
import { rpc } from './api';
import { ActionSurface, type LayoutMode } from './ActionSurface';
import { HoldButton } from './HoldButton';

interface Props {
  status: StatusView | null;
  players: PlayerRow[];
  mode: LayoutMode;
  onExec: (method: string, params: Record<string, unknown>) => Promise<RpcResponse>;
}

function fmtBytes(b: number): string {
  if (b < 1024) return `${b} Б`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} КБ`;
  return `${(b / (1024 * 1024)).toFixed(1)} МБ`;
}

export function WorldPanel({ status, players, mode, onExec }: Props) {
  const [subTab, setSubTab] = useState<'runtime' | 'saves' | 'story' | 'bans'>('runtime');
  const [snaps, setSnaps] = useState<SnapshotMeta[]>([]);
  const [snapLabel, setSnapLabel] = useState('');
  const [loadDiff, setLoadDiff] = useState<SnapshotDiff | null>(null);
  const [newGameModal, setNewGameModal] = useState(false);
  const [newGameWord, setNewGameWord] = useState('');
  const [keepHeroes, setKeepHeroes] = useState(true);

  const [bcastText, setBcastText] = useState('');
  const [bcastRadio, setBcastRadio] = useState(false);
  const [selStage, setSelStage] = useState(status?.stage.id ?? 0);
  const [selEvent, setSelEvent] = useState<string>(Object.keys(EVENTS)[0] ?? 'caravan');
  const [nearPid, setNearPid] = useState<string>('');

  const [flags, setFlags] = useState<FlagEntry[]>([]);
  const [flagQ, setFlagQ] = useState('');
  const [bans, setBans] = useState<BanEntry[]>([]);

  useEffect(() => {
    if (status) setSelStage(status.stage.id);
  }, [status?.stage.id]);

  const loadSnaps = async () => {
    const r = await rpc<{ list: SnapshotMeta[]; totalBytes: number }>('snapshot.list');
    if (r.ok && r.result.data) setSnaps(r.result.data.list);
  };

  const loadFlags = async () => {
    const r = await rpc<FlagEntry[]>('flags.list');
    if (r.ok && Array.isArray(r.result.data)) setFlags(r.result.data);
  };

  const loadBans = async () => {
    const r = await rpc<BanEntry[]>('bans.list');
    if (r.ok && Array.isArray(r.result.data)) setBans(r.result.data);
  };

  useEffect(() => {
    if (subTab === 'saves') loadSnaps();
    if (subTab === 'story') loadFlags();
    if (subTab === 'bans') loadBans();
  }, [subTab]);

  const openLoadDiff = async (id: string) => {
    const r = await rpc<SnapshotDiff>('snapshot.diff', { id });
    if (r.ok && r.result.data) setLoadDiff(r.result.data);
  };

  const rt = status?.runtime;
  const saveDisabled = !!status?.save.disabled;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="tabs">
        <button type="button" className={subTab === 'runtime' ? 'on' : ''} onClick={() => setSubTab('runtime')}>Рантайм и мир</button>
        <button type="button" className={subTab === 'saves' ? 'on' : ''} onClick={() => setSubTab('saves')}>Снимки</button>
        <button type="button" className={subTab === 'story' ? 'on' : ''} onClick={() => setSubTab('story')}>Сюжет и флаги</button>
        <button type="button" className={subTab === 'bans' ? 'on' : ''} onClick={() => setSubTab('bans')}>Баны</button>
      </div>

      {subTab === 'runtime' && (
        <>
          {/* Рантайм-конфиг */}
          <div className="card">
            <h3>Рантайм-конфиг сервера</h3>
            <div className="row">
              <div className="grow">Неуязвимость всех игроков и Лизы (GOD)<span className="sub">Мгновенно, без перезапуска сервера</span></div>
              <button
                type="button"
                className={`sw ${rt?.godAll ? 'on' : ''}`}
                aria-label="Неуязвимость всех"
                onClick={() => onExec('world.runtime', { godAll: !rt?.godAll })}
              />
            </div>
            <div className="row">
              <div className="grow">Отключить спавн врагов (NO_ENEMIES)<span className="sub">Новые враги не появляются</span></div>
              <button
                type="button"
                className={`sw ${rt?.noEnemies ? 'on' : ''}`}
                aria-label="Отключить спавн врагов"
                onClick={() => onExec('world.runtime', { noEnemies: !rt?.noEnemies })}
              />
            </div>
            <div className="row">
              <div className="grow">Пауза часов долины<span className="sub">Остановить смену дня и ночи</span></div>
              <button
                type="button"
                className={`sw ${status?.clock.paused ? 'on' : ''}`}
                aria-label="Пауза часов"
                onClick={() => onExec('world.time', { paused: !status?.clock.paused })}
              />
            </div>
            <div className="row">
              <div className="grow">Режим техработ<span className="sub">Не пускать новых игроков (кроме ПК хоста)</span></div>
              <button
                type="button"
                className={`sw ${rt?.maintenance ? 'on' : ''}`}
                aria-label="Режим техработ"
                onClick={() => onExec('world.maintenance', { on: !rt?.maintenance })}
              />
            </div>
          </div>

          {/* Сообщение всем */}
          <div className="card">
            <h3>Сообщение всем игрокам</h3>
            <input className="inp" maxLength={200} placeholder="Например: через минуту перезапуск мира…" value={bcastText} onChange={e => setBcastText(e.target.value)} />
            <div className="row" style={{ padding: 0 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                <input type="checkbox" checked={bcastRadio} onChange={e => setBcastRadio(e.target.checked)} />
                Субтитром радио (mission.say)
              </label>
              <span className="grow" />
              <button
                type="button"
                className="btn pri sm"
                disabled={!bcastText.trim()}
                onClick={async () => {
                  const r = await onExec('broadcast', { text: bcastText.trim(), style: 'info', radio: bcastRadio });
                  if (r.ok) setBcastText('');
                }}
              >
                Отправить
              </button>
            </div>
          </div>

          {/* Время долины */}
          <div className="card">
            <h3>
              Время долины
              <span>День {status?.clock.day ?? 1}, {status ? `${String(Math.floor(status.clock.minutes / 60)).padStart(2, '0')}:${String(Math.floor(status.clock.minutes % 60)).padStart(2, '0')}` : '—'}</span>
            </h3>
            <div className="btns four">
              <button type="button" className="btn sm" onClick={() => onExec('world.time', { minutes: 8 * 60 })}>Утро 08:00</button>
              <button type="button" className="btn sm" onClick={() => onExec('world.time', { minutes: 12 * 60 })}>Полдень</button>
              <button type="button" className="btn sm" onClick={() => onExec('world.time', { minutes: 19 * 60 })}>Вечер 19:00</button>
              <button type="button" className="btn sm" onClick={() => onExec('world.time', { minutes: 0 })}>Ночь 00:00</button>
            </div>
          </div>

          {/* Враги и события */}
          <div className="card">
            <h3>Враги и события пустоши <span>Живых врагов: {status?.enemies ?? 0}</span></h3>
            <div className="btns">
              <HoldButton label="Убрать всех врагов" className="sm" onConfirm={() => { onExec('world.enemies.clear', {}); }} />
              {players[0] && (
                <button type="button" className="btn sm" onClick={() => onExec('world.enemies.clear', { near: nearPid || players[0].pid, radius: 50 })}>
                  Убрать рядом (50 м)
                </button>
              )}
            </div>
            <div className="row" style={{ padding: '4px 0' }}>
              <select className="sel-inp" value={selEvent} onChange={e => setSelEvent(e.target.value)}>
                {Object.entries(EVENTS).map(([k, ev]) => <option key={k} value={k}>{ev.name}</option>)}
              </select>
              <button type="button" className="btn sm" onClick={() => onExec('world.event.start', { kind: selEvent, near: nearPid || players[0]?.pid })}>Запустить</button>
              {status?.event && (
                <button type="button" className="btn bad sm" onClick={() => onExec('world.event.end', {})}>Закончить</button>
              )}
            </div>
          </div>

          {/* Машины и компаньоны */}
          <div className="card">
            <h3>Машины и компаньоны</h3>
            {players.length > 0 && (
              <div className="row" style={{ padding: '0 0 6px' }}>
                <span className="mut" style={{ fontSize: 12 }}>Целевой игрок:</span>
                <select className="sel-inp" value={nearPid || players[0].pid} onChange={e => setNearPid(e.target.value)}>
                  {players.map(p => <option key={p.pid} value={p.pid}>{p.name}</option>)}
                </select>
              </div>
            )}
            <div className="btns">
              <button type="button" className="btn sm" onClick={() => onExec('world.cars.fix', {})}>Починить все машины</button>
              <button type="button" className="btn sm" onClick={() => onExec('world.cars.reset', {})}>Все на стоянку</button>
            </div>
            {(status?.cars ?? []).map(c => (
              <div key={c.id} className="row" style={{ padding: '6px 0' }}>
                <div className="grow">
                  {c.name}
                  <span className="sub">ХП {c.hp}/{c.maxHp}{c.driver ? ` · за рулём ${c.driver}` : ''}{c.fire ? ' · ГОРИТ' : ''}</span>
                </div>
                <button type="button" className="btn sm" onClick={() => onExec('world.cars.fix', { id: c.id })}>Починить</button>
                {players.length > 0 && (
                  <button type="button" className="btn sm" onClick={() => onExec('world.cars.bring', { id: c.id, to: nearPid || players[0].pid })}>Подогнать</button>
                )}
              </div>
            ))}
            <div className="btns three" style={{ marginTop: 6 }}>
              <button type="button" className="btn sm" onClick={() => onExec('pals.revive', { id: 'lisa' })}>Поднять Лизу</button>
              <button type="button" className="btn sm" onClick={() => onExec('pals.revive', { id: 'klod' })}>Поднять Клода</button>
              <button type="button" className="btn sm" onClick={() => onExec('klod.restart', {})}>Сброс мозга Клода</button>
            </div>
            {players.length > 0 && (
              <div className="btns">
                <button type="button" className="btn sm" onClick={() => onExec('pals.bring', { id: 'lisa', to: nearPid || players[0].pid })}>Лизу к игроку</button>
                <button type="button" className="btn sm" onClick={() => onExec('pals.bring', { id: 'klod', to: nearPid || players[0].pid })}>Клода к игроку</button>
              </div>
            )}
          </div>
        </>
      )}

      {subTab === 'saves' && (
        <>
          {saveDisabled && <div className="note bad">Сохранения выключены флагом запуска NO_SAVE=1.</div>}
          <div className="card">
            <h3>Сохранение и перезагрузка мира</h3>
            <div className="btns">
              <button type="button" className="btn pri" disabled={saveDisabled} onClick={() => onExec('world.save', {})}>Сохранить сейчас</button>
              <HoldButton label="Перезагрузить мир" disabled={saveDisabled} onConfirm={() => { onExec('world.reload', { countdown: 3 }); }} />
            </div>
            <div className="row" style={{ padding: '4px 0 0' }}>
              <input className="inp" placeholder="Подпись снимка (например: перед боссом)" value={snapLabel} onChange={e => setSnapLabel(e.target.value)} />
              <button
                type="button"
                className="btn sm"
                disabled={saveDisabled}
                onClick={async () => {
                  const r = await onExec('snapshot.create', { label: snapLabel || undefined });
                  if (r.ok) { setSnapLabel(''); loadSnaps(); }
                }}
              >
                Создать снимок
              </button>
            </div>
          </div>

          <div className="card">
            <h3>Снимки ({snaps.length}) <span>{fmtBytes(status?.save.bytes ?? 0)}</span></h3>
            {snaps.length === 0 ? (
              <div className="mut">Снимков пока нет.</div>
            ) : (
              snaps.map(s => (
                <div key={s.id} className="row">
                  <div className="grow">
                    <strong>{s.label}</strong>
                    <span className="sub">
                      {new Date(s.at).toLocaleString('ru-RU')} · Гл.{s.chapter} «{s.stageTitle}» · жит. {s.heroes.length} · {fmtBytes(s.bytes)}
                    </span>
                  </div>
                  <button type="button" className="btn sm" onClick={() => openLoadDiff(s.id)}>Загрузить</button>
                  <HoldButton
                    label="Удалить"
                    className="sm"
                    onConfirm={async () => {
                      const r = await onExec('snapshot.delete', { id: s.id });
                      if (r.ok) loadSnaps();
                    }}
                  />
                </div>
              ))
            )}
          </div>

          <div className="card bad">
            <h3>Новая игра</h3>
            <div className="mut" style={{ fontSize: 12 }}>Старое сохранение автоматически уйдёт в снимок «Перед новой игрой».</div>
            <button type="button" className="btn bad sm" disabled={saveDisabled} onClick={() => { setNewGameWord(''); setNewGameModal(true); }}>
              Начать новую игру…
            </button>
          </div>
        </>
      )}

      {subTab === 'story' && (
        <>
          <div className="card">
            <h3>Сюжет <span>Гл. {status?.stage.chapter ?? 1}: {status?.stage.title ?? '—'}</span></h3>
            <select className="sel-inp" value={selStage} onChange={e => setSelStage(Number(e.target.value))}>
              {STAGES.map((st, idx) => (
                <option key={idx} value={idx}>{idx}. {st.title}</option>
              ))}
            </select>
            <div className="btns three">
              <HoldButton label="Сменить стадию" danger={false} className="sm" onConfirm={() => { onExec('mission.setStage', { stage: selStage }); }} />
              <HoldButton label="Этап заново" danger={false} className="sm" onConfirm={() => { onExec('mission.resetStage', {}); }} />
              <HoldButton label="Главу заново" className="sm" onConfirm={() => { onExec('mission.restartChapter', {}); }} />
            </div>
          </div>

          <div className="card">
            <h3>Розыск в поселениях</h3>
            {(status?.wanted ?? []).length === 0 ? (
              <div className="mut">Отряд нигде не в розыске.</div>
            ) : (
              (status?.wanted ?? []).map(w => (
                <div key={w.id} className="row">
                  <div className="grow">{w.name}<span className="sub">Штраф {w.fine} крышек</span></div>
                  <button type="button" className="btn sm" onClick={() => onExec('towns.clearWanted', { town: w.id })}>Снять розыск</button>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h3>Флаги мира ({flags.length})</h3>
            <div className="row" style={{ padding: 0 }}>
              <input className="inp" placeholder="Фильтр флагов…" value={flagQ} onChange={e => setFlagQ(e.target.value)} />
              <button type="button" className="btn sm" onClick={loadFlags}>Обновить</button>
            </div>
            <div style={{ maxHeight: 340, overflowY: 'auto' }}>
              {flags
                .filter(f => !flagQ.trim() || `${f.scope}.${f.key}`.toLowerCase().includes(flagQ.trim().toLowerCase()))
                .slice(0, 80)
                .map(f => (
                  <div key={`${f.scope}:${f.key}`} className="row" style={{ padding: '6px 0' }}>
                    <div className="grow">
                      <code>{f.scope}.{f.key}</code>
                      <span className="sub">{String(f.value)}</span>
                    </div>
                    {typeof f.value === 'boolean' ? (
                      <button
                        type="button"
                        className={`sw ${f.value ? 'on' : ''}`}
                        onClick={async () => {
                          const r = await onExec('flags.set', { scope: f.scope, key: f.key, value: !f.value });
                          if (r.ok) loadFlags();
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        className="btn sm"
                        onClick={async () => {
                          const next = prompt(`Новое значение для ${f.scope}.${f.key}:`, String(f.value));
                          if (next === null) return;
                          const val = typeof f.value === 'number' ? Number(next) : next;
                          const r = await onExec('flags.set', { scope: f.scope, key: f.key, value: val });
                          if (r.ok) loadFlags();
                        }}
                      >
                        Править
                      </button>
                    )}
                  </div>
                ))}
            </div>
          </div>
        </>
      )}

      {subTab === 'bans' && (
        <div className="card">
          <h3>Активные баны ({bans.length})</h3>
          {bans.length === 0 ? (
            <div className="mut">Забаненных нет.</div>
          ) : (
            bans.map(b => (
              <div key={b.id} className="row">
                <div className="grow">
                  <strong>{b.name || b.ip || b.heroTag || b.id}</strong>
                  <span className="sub">
                    {b.reason} · {b.until ? `до ${new Date(b.until).toLocaleString('ru-RU')}` : 'навсегда'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={async () => {
                    const r = await onExec('bans.remove', { id: b.id });
                    if (r.ok) loadBans();
                  }}
                >
                  Снять
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {loadDiff && (
        <ActionSurface title="Загрузить снимок" mode={mode} kind="modal" danger onClose={() => setLoadDiff(null)}>
          <div className="note warn">
            Перед загрузкой будет автоматически создан снимок текущего мира. Все игроки перезайдут сами через 3 с.
          </div>
          <div className="kv">
            <div>Стадия сейчас<b>{loadDiff.currentStage.title}</b></div>
            <div>Станет<b>{loadDiff.snapshot.stageTitle}</b></div>
          </div>
          {loadDiff.heroes.length > 0 && (
            <div className="card">
              <h3>Изменения у жителей</h3>
              {loadDiff.heroes.map(h => (
                <div key={h.heroTag} className="row" style={{ padding: '4px 0' }}>
                  <span className="grow">{h.name}</span>
                  <span className="mut">
                    {h.onlyInCurrent ? 'останется как есть' : `ур. ${h.wasLevel} → ${h.toLevel}, крышки ${h.wasCaps} → ${h.toCaps}`}
                  </span>
                </div>
              ))}
            </div>
          )}
          <HoldButton
            label={`Загрузить «${loadDiff.snapshot.label}»`}
            onConfirm={async () => {
              const id = loadDiff.snapshot.id;
              setLoadDiff(null);
              await onExec('world.load', { snapshotId: id });
              loadSnaps();
            }}
          />
        </ActionSurface>
      )}

      {newGameModal && (
        <ActionSurface title="Новая игра" mode={mode} kind="modal" danger onClose={() => setNewGameModal(false)}>
          <div className="note bad">Мир начнётся с пролога. Текущее состояние сохранится в снимок «Перед новой игрой».</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={keepHeroes} onChange={e => setKeepHeroes(e.target.checked)} />
            Оставить жителей (их опыт и вещи)
          </label>
          <label>
            <div className="lbl"><span>Введите слово ЗАНОВО для подтверждения</span></div>
            <input className="inp" value={newGameWord} onChange={e => setNewGameWord(e.target.value)} placeholder="ЗАНОВО" />
          </label>
          <HoldButton
            label="Начать новую игру"
            disabled={newGameWord.trim().toUpperCase() !== 'ЗАНОВО'}
            onConfirm={async () => {
              setNewGameModal(false);
              await onExec('world.new', { keepHeroes });
            }}
          />
        </ActionSurface>
      )}
    </div>
  );
}
