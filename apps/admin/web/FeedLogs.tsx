// Лента событий, логи сервера и журнал действий админки (audit.jsonl).
import { useEffect, useState } from 'react';
import type { AuditEntry, FeedEvent, LogLine } from '@db/shared';
import { fetchAudit } from './api';

interface FeedProps {
  events: FeedEvent[];
}

export function FeedPanel({ events }: FeedProps) {
  const [filter, setFilter] = useState<'all' | 'admin' | 'combat' | 'save'>('all');
  const shown = events.filter(e => {
    if (filter === 'all') return true;
    if (filter === 'admin') return e.kind === 'admin';
    if (filter === 'combat') return ['down', 'up', 'dead', 'respawn', 'level', 'perk'].includes(e.kind);
    if (filter === 'save') return ['save', 'saveError', 'warn', 'stage', 'event'].includes(e.kind);
    return true;
  });

  return (
    <div className="card" style={{ flex: 1, minHeight: 0 }}>
      <h3>Журнал событий <span>{shown.length}</span></h3>
      <div className="chips">
        {([
          ['all', 'Все'],
          ['admin', 'Админка'],
          ['combat', 'Бой и уровни'],
          ['save', 'Мир и сейвы'],
        ] as const).map(([k, lbl]) => (
          <button key={k} type="button" className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{lbl}</button>
        ))}
      </div>
      <div style={{ flex: 1, overflowY: 'auto' }}>
        {shown.length === 0 ? (
          <div className="mut">Событий пока нет.</div>
        ) : (
          [...shown].reverse().map(ev => (
            <div key={ev.seq} className="row" style={{ alignItems: 'flex-start', padding: '6px 0' }}>
              <span className="mut" style={{ fontSize: 11, width: 52, flex: 'none' }}>
                {new Date(ev.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span className={`grow ${ev.kind === 'saveError' || ev.kind === 'down' || ev.kind === 'warn' ? 'badc' : ''}`}>
                {ev.text}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

interface LogsProps {
  logs: LogLine[];
}

export function LogsPanel({ logs }: LogsProps) {
  const [tab, setTab] = useState<'server' | 'audit'>('server');
  const [onlyWarn, setOnlyWarn] = useState(false);
  const [paused, setPaused] = useState(false);
  const [frozenLogs, setFrozenLogs] = useState<LogLine[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (tab === 'audit') fetchAudit(200).then(setAudit);
  }, [tab]);

  const list = paused ? frozenLogs : logs;
  const shown = onlyWarn ? list.filter(l => l.level === 'warn' || l.level === 'error') : list;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
      <div className="tabs">
        <button type="button" className={tab === 'server' ? 'on' : ''} onClick={() => setTab('server')}>Логи сервера</button>
        <button type="button" className={tab === 'audit' ? 'on' : ''} onClick={() => setTab('audit')}>Действия админки</button>
      </div>

      {tab === 'server' ? (
        <>
          <div className="chips">
            <button type="button" className={`chip ${onlyWarn ? 'on' : ''}`} onClick={() => setOnlyWarn(v => !v)}>Только ошибки/предупр.</button>
            <button
              type="button"
              className={`chip ${paused ? 'on' : ''}`}
              onClick={() => {
                if (!paused) setFrozenLogs(logs);
                setPaused(p => !p);
              }}
            >
              {paused ? 'Пауза (ВКЛ)' : 'Пауза'}
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => {
                const txt = shown.map(l => `${new Date(l.at).toLocaleTimeString('ru-RU')} [${l.level}] ${l.text}`).join('\n');
                navigator.clipboard?.writeText(txt);
              }}
            >
              Копировать
            </button>
            <a className="chip" href="/api/logs.txt" style={{ textDecoration: 'none' }}>Скачать .txt</a>
          </div>
          <div className="logbox">
            {shown.length === 0 ? (
              <span className="m">Логов пока нет.</span>
            ) : (
              shown.map(l => (
                <div key={l.seq} className={l.level === 'error' ? 'e' : l.level === 'warn' ? 'w' : ''}>
                  <span className="m">{new Date(l.at).toLocaleTimeString('ru-RU')} </span>
                  {l.text}
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <div className="card" style={{ flex: 1, minHeight: 0 }}>
          <h3>Журнал действий ({audit.length})</h3>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {[...audit].reverse().map((a, idx) => (
              <div key={idx} className="row" style={{ alignItems: 'flex-start', padding: '6px 0' }}>
                <span className="mut" style={{ fontSize: 11, width: 54, flex: 'none' }}>
                  {new Date(a.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
                <div className="grow">
                  <strong className={a.ok ? '' : 'badc'}>{a.method}</strong> · {a.device}
                  <span className="sub">{a.summary} ({a.ms} мс)</span>
                </div>
              </div>
            ))}
            {audit.length === 0 && <div className="mut">Действий пока не было.</div>}
          </div>
        </div>
      )}
    </div>
  );
}
