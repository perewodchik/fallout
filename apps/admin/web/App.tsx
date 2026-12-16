// Главное приложение «Админки»: одна адаптивная страница для телефона (<600), планшета (600-1199) и ПК (>=1200).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FeedEvent, GameLinkState, LogLine, MapView, PlayerRow, RpcResponse, StatusView } from '@db/shared';
import { AdminStream, getSession, rpc, type ToastState } from './api';
import { Login } from './Login';
import type { LayoutMode } from './ActionSurface';
import { MapPanel } from './MapPanel';
import { PlayerCard } from './PlayerCard';
import { WorldPanel } from './WorldPanel';
import { FeedPanel, LogsPanel } from './FeedLogs';
import { SettingsPanel, type ThemeId } from './SettingsPanel';

type Tab = 'overview' | 'players' | 'world' | 'map' | 'feed' | 'logs' | 'settings';

function getLayoutMode(w: number): LayoutMode {
  if (w < 600) return 'phone';
  if (w < 1200) return 'tablet';
  return 'desktop';
}

function fmtClock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const m = Math.floor(minutes % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function App() {
  const [checked, setChecked] = useState(false);
  const [device, setDevice] = useState<{ id: string; name: string; role: string } | null>(null);
  const [mode, setMode] = useState<LayoutMode>(() => getLayoutMode(window.innerWidth));
  const [theme, setTheme] = useState<ThemeId>(() => (localStorage.getItem('db.admin.theme') as ThemeId) || 'green');
  const [tab, setTab] = useState<Tab>('overview');
  const [selectedPid, setSelectedPid] = useState<string | null>(null);

  const [wsOpen, setWsOpen] = useState(false);
  const [game, setGame] = useState<GameLinkState>({ state: 'down' });
  const [status, setStatus] = useState<StatusView | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [events, setEvents] = useState<FeedEvent[]>([]);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [mapLevel, setMapLevel] = useState(4);
  const [mapData, setMapData] = useState<MapView | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const streamRef = useRef<AdminStream | null>(null);

  // Тема
  useEffect(() => {
    document.documentElement.dataset.theme = theme === 'green' ? '' : theme;
    localStorage.setItem('db.admin.theme', theme);
  }, [theme]);

  // Перестройка раскладки на лету без потери состояния
  useEffect(() => {
    const onResize = () => setMode(getLayoutMode(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Проверка сессии
  useEffect(() => {
    getSession().then(s => {
      if (s.authed && s.device) setDevice(s.device);
      setGame(s.game);
      setChecked(true);
    });
  }, []);

  // WebSocket поток
  useEffect(() => {
    if (!device) return;
    const stream = new AdminStream({
      onWsState: setWsOpen,
      onGame: setGame,
      onStatus: setStatus,
      onPlayers: setPlayers,
      onEvent: ev => setEvents(prev => (prev.some(x => x.seq === ev.seq) ? prev : [...prev.slice(-499), ev])),
      onLog: l => setLogs(prev => (prev.some(x => x.seq === l.seq) ? prev : [...prev.slice(-999), l])),
      onMap: setMapData,
    });
    streamRef.current = stream;
    stream.start();
    // Подгружаем начальные логи и события
    rpc<FeedEvent[]>('events.since', { seq: 0, limit: 150 }).then(r => {
      if (r.ok && Array.isArray(r.result.data)) setEvents(r.result.data);
    });
    rpc<LogLine[]>('logs.tail', { n: 200 }).then(r => {
      if (r.ok && Array.isArray(r.result.data)) setLogs(r.result.data);
    });
    return () => { stream.stop(); streamRef.current = null; };
  }, [device]);

  // Подписки на потоки (карта и логи — только когда открыты, или на ПК в диспетчерской)
  useEffect(() => {
    const s = streamRef.current;
    if (!s) return;
    const topics: string[] = [];
    if (tab === 'logs' || (mode === 'desktop' && tab === 'overview')) topics.push('logs');
    if (tab === 'map' || (mode === 'desktop' && tab === 'overview')) topics.push(`map:${mapLevel}`);
    s.setTopics(topics);
  }, [tab, mode, mapLevel, wsOpen]);

  const showToast = useCallback((t: ToastState) => {
    setToast(t);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), t.undo ? 10_000 : 5000);
  }, []);

  const exec = useCallback(async (method: string, params: Record<string, unknown> = {}): Promise<RpcResponse> => {
    const res = await rpc(method, params);
    if (res.ok) {
      showToast({ text: res.result.summary, warnings: res.result.warnings, undo: res.result.undo });
    } else {
      showToast({ text: res.error.message, bad: true });
    }
    return res;
  }, [showToast]);

  // Сортировка игроков: сначала требующие внимания (лежит/погиб/нет связи)
  const sortedPlayers = useMemo(() => {
    const score = (p: PlayerRow) => (p.state !== 'ok' ? 0 : p.offlineLeftSec !== undefined ? 1 : 2);
    return [...players].sort((a, b) => score(a) - score(b) || a.slot - b.slot);
  }, [players]);

  // Горячие клавиши на ПК (безопасные навигация и Ctrl+S)
  useEffect(() => {
    if (!device) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exec('world.save', {});
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [device, exec]);

  if (!checked) return <div className="login-wrap"><div className="mut">Загрузка…</div></div>;
  if (!device) return <Login onAuthed={d => setDevice(d)} />;

  const gameLabel = !wsOpen
    ? 'Нет связи с админкой'
    : game.state === 'up'
      ? 'В эфире'
      : game.state === 'sleep'
        ? 'Мир спит (никого нет)'
        : game.state === 'reloading'
          ? game.reason || 'Перезагрузка…'
          : game.reason || 'Игровой сервер не отвечает';

  const gameBad = !wsOpen || game.state === 'down';

  const navItems: { id: Tab; label: string; kbd?: string }[] = [
    { id: 'overview', label: 'Обзор', kbd: '1' },
    { id: 'players', label: 'Игроки', kbd: '2' },
    { id: 'world', label: 'Мир', kbd: '3' },
    { id: 'map', label: 'Карта', kbd: '4' },
    { id: 'feed', label: 'События', kbd: '5' },
    { id: 'logs', label: 'Логи', kbd: '6' },
    { id: 'settings', label: 'Настройки', kbd: '7' },
  ];

  // Тревоги для верхней части Обзора
  const alerts: string[] = [];
  if (status?.save.lastError) alerts.push(`Ошибка сохранения: ${status.save.lastError}`);
  if (game.state === 'up' && status && status.tps > 0 && status.tps < 25) alerts.push(`Низкий TPS: ${status.tps}/30 (макс. тик ${status.tickMaxMs} мс)`);
  for (const p of sortedPlayers) {
    if (p.state === 'down') alerts.push(`${p.name} лежит (${p.downLeftSec ?? 0} с)`);
    else if (p.state === 'dead') alerts.push(`${p.name} погиб`);
  }

  const SummaryCards = (
    <>
      {alerts.length > 0 && (
        <div className="card bad">
          <h3>Требует внимания</h3>
          {alerts.map((a, i) => <div key={i} className="badc" style={{ fontSize: 12.5 }}>{a}</div>)}
        </div>
      )}

      <div className="card">
        <h3>Состояние мира <span>Код: {status?.code ?? '—'}</span></h3>
        <div className="big">
          <div><b>{status?.players ?? 0}/4</b>Игроков</div>
          <div><b className={status && status.tps > 0 && status.tps < 25 ? 'badc' : ''}>{status?.tps ?? 0}</b>Тиков/с</div>
          <div><b>{status?.enemies ?? 0}</b>Врагов</div>
        </div>
        <div className="kv">
          <div>Сюжет<b>Гл.{status?.stage.chapter ?? 1}: {status?.stage.title ?? '—'}</b></div>
          <div>Время<b>День {status?.clock.day ?? 1}, {status ? fmtClock(status.clock.minutes) : '—'}{status?.clock.paused ? ' (пауза)' : ''}</b></div>
          <div>Событие<b>{status?.event ? `${status.event.title} (${status.event.leftSec}с)` : 'Нет'}</b></div>
          <div>Снимков<b>{status?.save.snapshots ?? 0} · ОЗУ {status?.memMb ?? 0} МБ</b></div>
        </div>
        <div className="btns">
          <button type="button" className="btn pri sm" disabled={status?.save.disabled || game.state !== 'up'} onClick={() => exec('world.save', {})}>
            Сохранить
          </button>
          <button type="button" className="btn sm" disabled={status?.save.disabled} onClick={() => exec('snapshot.create', {})}>
            Снимок
          </button>
        </div>
      </div>

      {/* Быстрый рантайм-конфиг */}
      <div className="card">
        <h3>Быстрый рантайм</h3>
        <div className="btns">
          <button
            type="button"
            className={`btn sm ${status?.runtime.godAll ? 'pri' : ''}`}
            onClick={() => exec('world.runtime', { godAll: !status?.runtime.godAll })}
          >
            {status?.runtime.godAll ? 'GOD всех: ВКЛ' : 'GOD всех: ВЫКЛ'}
          </button>
          <button
            type="button"
            className={`btn sm ${status?.runtime.noEnemies ? 'pri' : ''}`}
            onClick={() => exec('world.runtime', { noEnemies: !status?.runtime.noEnemies })}
          >
            {status?.runtime.noEnemies ? 'Враги: ВЫКЛ' : 'Враги: ВКЛ'}
          </button>
          <button
            type="button"
            className={`btn sm ${status?.clock.paused ? 'pri' : ''}`}
            onClick={() => exec('world.time', { paused: !status?.clock.paused })}
          >
            {status?.clock.paused ? 'Часы: ПАУЗА' : 'Часы: ИДУТ'}
          </button>
          <button
            type="button"
            className="btn sm"
            disabled={!players.length}
            onClick={() => exec('players.bulk', { pids: players.map(p => p.pid), op: 'heal', params: { rads: true } })}
          >
            Вылечить всех
          </button>
        </div>
        {status && status.flags.length > 0 && (
          <div className="mut" style={{ fontSize: 11 }}>Флаги запуска: {status.flags.join(' · ')}</div>
        )}
      </div>
    </>
  );

  const PlayersList = (
    <div className="card">
      <h3>
        Отряд ({sortedPlayers.length})
        <span>
          {sortedPlayers.length > 0 && (
            <button type="button" className="btn sm" onClick={() => exec('players.bulk', { pids: sortedPlayers.map(p => p.pid), op: 'heal', params: { rads: true } })}>
              Вылечить всех
            </button>
          )}
        </span>
      </h3>
      {sortedPlayers.length === 0 ? (
        <div className="mut">В игре никого нет.</div>
      ) : (
        sortedPlayers.map(p => (
          <div
            key={p.pid}
            className={`row click ${selectedPid === p.pid ? 'sel' : ''}`}
            onClick={() => { setSelectedPid(p.pid); if (tab === 'overview' && mode !== 'desktop') setTab('players'); }}
          >
            <span className="dot" style={{ background: p.color }} />
            <div className="grow">
              <strong>{p.name}</strong> <span className="mut">ур.{p.level}</span>
              <span className="sub">
                ХП {p.hp}/{p.maxHp} · {p.place ?? '—'}
                {p.god ? ' · БОГ' : ''}
                {p.frozen ? ' · ПАУЗА' : ''}
                {p.pingMs !== undefined ? ` · ${p.pingMs} мс` : ''}
              </span>
            </div>
            <span className={`tag ${p.state !== 'ok' || p.offlineLeftSec !== undefined ? 'bad' : 'ok'}`}>
              {p.state === 'down' ? `Лежит ${p.downLeftSec ?? 0}с` : p.state === 'dead' ? 'Погиб' : p.offlineLeftSec !== undefined ? `Офлайн ${p.offlineLeftSec}с` : 'OK'}
            </span>
          </div>
        ))
      )}
    </div>
  );

  const renderContent = () => {
    if (game.state === 'down' && tab !== 'settings' && tab !== 'logs') {
      return (
        <div className="scr">
          <div className="card bad">
            <h3>Игровой сервер не отвечает</h3>
            <div className="mut">{game.reason || 'Запустите игру командой npm run host. Админка подключится автоматически.'}</div>
            <div className="btns">
              <button type="button" className="btn sm" onClick={() => setTab('logs')}>Логи и аудит</button>
              <button type="button" className="btn sm" onClick={() => setTab('settings')}>Настройки</button>
            </div>
          </div>
        </div>
      );
    }

    if (tab === 'overview') {
      if (mode === 'desktop') {
        return (
          <div className="desk-grid">
            <div className="desk-col">{SummaryCards}</div>
            <div className="desk-col">
              <div className="card" style={{ flex: 1, minHeight: 280 }}>
                <h3>Карта</h3>
                <MapPanel
                  level={mapLevel}
                  onLevel={setMapLevel}
                  map={mapData}
                  selectedPid={selectedPid}
                  onSelectPlayer={pid => { setSelectedPid(pid); setTab('players'); }}
                  onTeleportPoint={selectedPid ? (x, z) => exec('player.teleport', { pid: selectedPid, to: { point: { x, z } } }) : undefined}
                />
              </div>
              {PlayersList}
            </div>
            <div className="desk-col">
              <FeedPanel events={events} />
              <div className="card" style={{ maxHeight: 240 }}>
                <h3>Последние логи</h3>
                <div className="logbox" style={{ minHeight: 120 }}>
                  {logs.slice(-25).map(l => (
                    <div key={l.seq} className={l.level === 'error' ? 'e' : l.level === 'warn' ? 'w' : ''}>{l.text}</div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      }
      return <div className="scr">{SummaryCards}{PlayersList}</div>;
    }

    if (tab === 'players') {
      if (mode === 'phone') {
        return (
          <div className="scr">
            {selectedPid ? (
              <PlayerCard pid={selectedPid} players={sortedPlayers} mode={mode} onBack={() => setSelectedPid(null)} onExec={exec} />
            ) : (
              PlayersList
            )}
          </div>
        );
      }
      const activePid = selectedPid && sortedPlayers.some(p => p.pid === selectedPid) ? selectedPid : sortedPlayers[0]?.pid ?? null;
      return (
        <div className="split">
          <div className="pane">{PlayersList}</div>
          <div className="pane">
            {activePid ? (
              <PlayerCard pid={activePid} players={sortedPlayers} mode={mode} onExec={exec} />
            ) : (
              <div className="card"><div className="mut">Выберите игрока из списка.</div></div>
            )}
          </div>
        </div>
      );
    }

    if (tab === 'world') {
      return <div className="scr"><WorldPanel status={status} players={sortedPlayers} mode={mode} onExec={exec} /></div>;
    }

    if (tab === 'map') {
      return (
        <div className="scr">
          <MapPanel
            level={mapLevel}
            onLevel={setMapLevel}
            map={mapData}
            selectedPid={selectedPid}
            onSelectPlayer={pid => { setSelectedPid(pid); setTab('players'); }}
            onTeleportPoint={selectedPid ? (x, z) => exec('player.teleport', { pid: selectedPid, to: { point: { x, z } } }) : undefined}
          />
        </div>
      );
    }

    if (tab === 'feed') return <div className="scr"><FeedPanel events={events} /></div>;
    if (tab === 'logs') return <div className="scr"><LogsPanel logs={logs} /></div>;
    return <div className="scr"><SettingsPanel theme={theme} onTheme={setTheme} onLogout={() => setDevice(null)} /></div>;
  };

  return (
    <div className="app">
      <div className="lay">
        {mode === 'desktop' && (
          <aside className="side">
            <div className="brand">
              Админка
              <small>{device.name}</small>
            </div>
            {navItems.map(n => (
              <button key={n.id} type="button" className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => setTab(n.id)}>
                <span>{n.label}</span>
                {n.kbd && <kbd>{n.kbd}</kbd>}
              </button>
            ))}
            <div className="sp" />
            <div className="foot">
              <div className={`live ${gameBad ? 'off' : 'ok'}`}>{gameLabel}</div>
              <div>Сборка: {status?.build ?? '—'}</div>
            </div>
          </aside>
        )}

        {mode === 'tablet' && (
          <aside className="rail">
            {navItems.map(n => (
              <button key={n.id} type="button" className={`nav-item ${tab === n.id ? 'on' : ''}`} onClick={() => setTab(n.id)}>
                {n.label}
              </button>
            ))}
          </aside>
        )}

        <div className="main">
          <header className="hdr">
            <div className="t">
              {navItems.find(n => n.id === tab)?.label ?? 'Админка'}
              {mode === 'phone' && <small>{device.name}</small>}
            </div>
            <div className="grow" />
            <span className={`live ${gameBad ? 'off' : 'ok'}`}>{gameLabel}</span>
            {mode === 'phone' && (
              <button type="button" className="btn sm" onClick={() => setTab('settings')}>Настройки</button>
            )}
          </header>

          {renderContent()}

          {mode === 'phone' && (
            <nav className="bnav" aria-label="Разделы">
              {(['overview', 'players', 'world', 'map', 'logs'] as Tab[]).map(id => (
                <button key={id} type="button" className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                  {navItems.find(n => n.id === id)?.label}
                </button>
              ))}
            </nav>
          )}
        </div>
      </div>

      {toast && (
        <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status">
          <div className="grow">
            <div>{toast.text}</div>
            {toast.warnings?.map((w, i) => <div key={i} className="mut" style={{ fontSize: 11 }}>{w}</div>)}
          </div>
          {toast.undo && (
            <button
              type="button"
              className="btn sm"
              onClick={() => {
                const u = toast.undo!;
                setToast(null);
                exec(u.method, u.params);
              }}
            >
              Отменить
            </button>
          )}
          <button type="button" className="btn sm" onClick={() => setToast(null)}>Ок</button>
        </div>
      )}
    </div>
  );
}
