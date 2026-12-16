// Карточка игрока и шторки/панели действий с ним (лечить, телепорт, выдать, опыт, радиация, бог, пауза, кик/бан).
import { useEffect, useMemo, useState } from 'react';
import { ITEMS, PLACES, type PlayerDetail, type PlayerRow, type RpcResponse } from '@db/shared';
import { rpc } from './api';
import { ActionSurface, type LayoutMode } from './ActionSurface';
import { HoldButton } from './HoldButton';

type ActionModal = null | 'give' | 'teleport' | 'xp' | 'rads' | 'msg' | 'kick';

interface Props {
  pid: string;
  players: PlayerRow[];
  mode: LayoutMode;
  onBack?: () => void;
  onExec: (method: string, params: Record<string, unknown>) => Promise<RpcResponse>;
}

const CAT_LABELS: Record<string, string> = {
  all: 'Все',
  aid: 'Медицина',
  ammo: 'Патроны',
  weapon: 'Оружие',
  key: 'Ключи',
  part: 'Детали',
  money: 'Деньги',
  junk: 'Хлам',
};

const PRESETS: { label: string; items: Record<string, number> }[] = [
  { label: 'Аптечка', items: { stim: 3, radaway: 2 } },
  { label: 'Патроны 10мм ×60', items: { ammo10: 60 } },
  { label: 'Крышки +500', items: { caps: 500 } },
];

export function PlayerCard({ pid, players, mode, onBack, onExec }: Props) {
  const [detail, setDetail] = useState<PlayerDetail | null>(null);
  const [modal, setModal] = useState<ActionModal>(null);

  // Give state
  const [itemQ, setItemQ] = useState('');
  const [itemCat, setItemCat] = useState('all');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [qty, setQty] = useState(1);

  // Teleport state
  const [tpX, setTpX] = useState('0');
  const [tpZ, setTpZ] = useState('0');

  // XP state
  const [targetLv, setTargetLv] = useState(1);

  // Rads state
  const [radsVal, setRadsVal] = useState(0);

  // Message state
  const [msgText, setMsgText] = useState('');

  // Kick/Ban state
  const [kickReason, setKickReason] = useState('Отключён хостом');
  const [kickMins, setKickMins] = useState(0);
  const [banMode, setBanMode] = useState(false);

  const row = players.find(p => p.pid === pid);

  const refresh = async () => {
    const r = await rpc<PlayerDetail>('players.get', { pid });
    if (r.ok && r.result.data) {
      setDetail(r.result.data);
      setTargetLv(r.result.data.level);
      setRadsVal(r.result.data.rads);
    }
  };

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 1500);
    return () => clearInterval(t);
  }, [pid]);

  const allItems = useMemo(() => Object.values(ITEMS), []);
  const filteredItems = useMemo(() => {
    const q = itemQ.trim().toLowerCase();
    return allItems.filter(it => {
      if (itemCat !== 'all' && it.cat !== itemCat) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allItems, itemCat, itemQ]);

  const run = async (method: string, params: Record<string, unknown>, closeModal = false) => {
    const res = await onExec(method, params);
    if (res.ok && closeModal) setModal(null);
    await refresh();
    return res;
  };

  if (!row && !detail) {
    return (
      <div className="card">
        <h3>Игрок не найден</h3>
        <div className="mut">Возможно, житель уже вышел из игры.</div>
        {onBack && <button type="button" className="btn sm" onClick={onBack}>Назад</button>}
      </div>
    );
  }

  const d = detail;
  const name = d?.name ?? row?.name ?? pid;
  const color = d?.color ?? row?.color ?? 'var(--p)';
  const hp = d?.hp ?? row?.hp ?? 0;
  const maxHp = d?.maxHp ?? row?.maxHp ?? 100;
  const state = d?.state ?? row?.state ?? 'ok';
  const rads = d?.rads ?? row?.rads ?? 0;
  const level = d?.level ?? row?.level ?? 1;
  const god = d?.god ?? row?.god ?? false;
  const frozen = d?.frozen ?? row?.frozen ?? false;

  const invEntries = Object.entries(d?.inv ?? {}).sort((a, b) => (ITEMS[a[0]]?.name ?? a[0]).localeCompare(ITEMS[b[0]]?.name ?? b[0], 'ru'));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {onBack && (
        <div>
          <button type="button" className="btn sm" onClick={onBack}>Назад к списку</button>
        </div>
      )}

      <div className={`card ${state !== 'ok' ? 'bad' : ''}`}>
        <div className="row" style={{ padding: 0 }}>
          <span className="dot" style={{ background: color }} />
          <div className="grow">
            <strong style={{ fontSize: 16 }}>{name}</strong>
            <span className="sub">
              Ур. {level} · {d?.place ?? row?.place ?? '—'} ({d?.x ?? row?.x}, {d?.z ?? row?.z})
              {d?.heroTag ? ` · #${d.heroTag}` : ' · гость'}
              {d?.host ? ' · хост' : ''}
              {d?.pingMs !== undefined ? ` · ${d.pingMs} мс` : ''}
            </span>
          </div>
          <span className={`tag ${state !== 'ok' ? 'bad' : 'ok'}`}>
            {state === 'down' ? `Лежит ${d?.downLeftSec ?? 0}с` : state === 'dead' ? 'Погиб' : d?.offlineLeftSec !== undefined ? `Нет связи ${d.offlineLeftSec}с` : 'В строю'}
          </span>
        </div>

        <div className="lbl"><span>Здоровье</span><span>{hp} / {maxHp}</span></div>
        <div className={`meter ${hp < maxHp * 0.35 ? 'low' : ''}`}><i style={{ width: `${Math.min(100, (hp / Math.max(1, maxHp)) * 100)}%` }} /></div>

        <div className="lbl"><span>Радиация</span><span>{rads} / 1000</span></div>
        <div className="meter rad"><i style={{ width: `${Math.min(100, (rads / 1000) * 100)}%` }} /></div>

        {d && (
          <div className="kv" style={{ marginTop: 4 }}>
            <div>Крышки<b>{d.caps}</b></div>
            <div>Ноша<b>{d.weight} / {d.carryLimit}</b></div>
            <div>Оружие<b>{d.weapon ? `${ITEMS[d.weapon]?.name ?? d.weapon} (${d.ammo ?? 0})` : 'Без оружия'}</b></div>
            <div>Опыт<b>{d.xp} / {d.nextLevelXp}</b></div>
          </div>
        )}
      </div>

      {/* Быстрые действия */}
      <div className="card">
        <h3>Действия</h3>
        <div className={mode === 'phone' ? 'btns' : 'btns four'}>
          <button type="button" className="btn pri sm" onClick={() => run('player.heal', { pid, rads: true })}>
            {state === 'ok' ? 'Вылечить' : 'Поднять'}
          </button>
          <button type="button" className="btn sm" onClick={() => run('player.unstick', { pid })}>Вытащить</button>
          <button type="button" className="btn sm" onClick={() => setModal('teleport')}>Телепорт</button>
          <button type="button" className="btn sm" onClick={() => { setCart({}); setModal('give'); }}>Выдать</button>
          <button type="button" className="btn sm" onClick={() => setModal('xp')}>Опыт / Ур.</button>
          <button type="button" className="btn sm" onClick={() => setModal('rads')}>Радиация</button>
          <button type="button" className={`btn sm ${god ? 'pri' : ''}`} onClick={() => run('player.god', { pid, on: !god })}>
            {god ? 'Бог: ВКЛ' : 'Бог: ВЫКЛ'}
          </button>
          <button type="button" className={`btn sm ${frozen ? 'pri' : ''}`} onClick={() => run('player.freeze', { pid, on: !frozen })}>
            {frozen ? 'Пауза: ВКЛ' : 'Пауза'}
          </button>
          <button type="button" className="btn sm" onClick={() => setModal('msg')}>Сообщение</button>
          <button type="button" className="btn sm" onClick={() => run('player.respawn', { pid })}>На спавн</button>
          <button type="button" className="btn sm" onClick={() => run('player.gather', { to: pid })}>Собрать сюда</button>
          <button type="button" className="btn bad sm" onClick={() => { setBanMode(false); setModal('kick'); }}>Кик / Бан</button>
        </div>
      </div>

      {/* Прокачка и статистика */}
      {d && (
        <div className="card">
          <h3>
            Прокачка и статистика
            <span>Очков: {d.prog.freeSkillPoints}, перков: {d.prog.freePerks}</span>
          </h3>
          <div className="mut" style={{ fontSize: 12 }}>
            Убийств: {d.stats.kills} · Подъёмов: {d.stats.revives} · Падений: {d.stats.downs}
            {d.suit ? ` · Броня: ${d.suit.kind} (${d.suit.hp}% / заряд ${d.suit.cell}%)` : ''}
          </div>
          {d.prog.perks.length > 0 && (
            <div className="mut" style={{ fontSize: 12 }}>Перки: {d.prog.perks.join(', ')}</div>
          )}
          <div>
            <HoldButton
              label="Сбросить прокачку"
              danger={false}
              className="sm"
              onConfirm={() => { run('player.resetProg', { pid }); }}
            />
          </div>
        </div>
      )}

      {/* Инвентарь */}
      {d && (
        <div className="card">
          <h3>Инвентарь <span>{invEntries.length} поз.</span></h3>
          {invEntries.length === 0 ? (
            <div className="mut">Пусто</div>
          ) : (
            <div>
              {invEntries.map(([id, n]) => (
                <div key={id} className="row" style={{ padding: '6px 0' }}>
                  <div className="grow">
                    {ITEMS[id]?.name ?? id}
                    <span className="sub">{id} · {CAT_LABELS[ITEMS[id]?.cat ?? ''] ?? ''}</span>
                  </div>
                  <strong style={{ minWidth: 44, textAlign: 'right' }}>×{n}</strong>
                  <button type="button" className="btn sm" onClick={() => run('player.take', { pid, items: { [id]: 1 } })}>-1</button>
                  {n > 1 && (
                    <button type="button" className="btn bad sm" onClick={() => run('player.take', { pid, items: { [id]: n } })}>Всё</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Шторки / модалки действий */}
      {modal === 'give' && (
        <ActionSurface title={`Выдать: ${name}`} mode={mode} onClose={() => setModal(null)}>
          <div className="chips">
            {PRESETS.map(pr => (
              <button key={pr.label} type="button" className="chip" onClick={() => run('player.give', { pid, items: pr.items }, true)}>
                {pr.label}
              </button>
            ))}
          </div>
          <input className="inp" placeholder="Поиск предмета…" value={itemQ} onChange={e => setItemQ(e.target.value)} />
          <div className="chips">
            {Object.entries(CAT_LABELS).map(([k, lbl]) => (
              <button key={k} type="button" className={`chip ${itemCat === k ? 'on' : ''}`} onClick={() => setItemCat(k)}>{lbl}</button>
            ))}
          </div>
          <div className="row" style={{ padding: 0 }}>
            <span className="mut">Кол-во:</span>
            {[1, 5, 10, 50, 100].map(v => (
              <button key={v} type="button" className={`chip ${qty === v ? 'on' : ''}`} onClick={() => setQty(v)}>{v}</button>
            ))}
            <input className="inp" style={{ width: 84 }} type="number" min={1} max={999999} value={qty} onChange={e => setQty(Math.max(1, Number(e.target.value) || 1))} />
          </div>

          {Object.keys(cart).length > 0 && (
            <div className="card">
              <h3>Корзина <span>{Object.keys(cart).length}</span></h3>
              {Object.entries(cart).map(([id, n]) => (
                <div key={id} className="row" style={{ padding: '4px 0' }}>
                  <span className="grow">{ITEMS[id]?.name ?? id} ×{n}</span>
                  <button type="button" className="btn sm bad" onClick={() => setCart(c => { const next = { ...c }; delete next[id]; return next; })}>Убрать</button>
                </div>
              ))}
              <button type="button" className="btn pri" onClick={() => run('player.give', { pid, items: cart }, true)}>
                Выдать всё из корзины
              </button>
            </div>
          )}

          <div style={{ maxHeight: 280, overflowY: 'auto' }}>
            {filteredItems.slice(0, 60).map(it => (
              <div key={it.id} className="row" style={{ padding: '6px 0' }}>
                <div className="grow">
                  {it.name}
                  <span className="sub">{it.id} · вес {it.w}</span>
                </div>
                <button type="button" className="btn sm" onClick={() => setCart(c => ({ ...c, [it.id]: (c[it.id] ?? 0) + qty }))}>+В корзину</button>
                <button type="button" className="btn pri sm" onClick={() => run('player.give', { pid, items: { [it.id]: qty } }, true)}>Выдать</button>
              </div>
            ))}
          </div>
        </ActionSurface>
      )}

      {modal === 'teleport' && (
        <ActionSurface title={`Телепорт: ${name}`} mode={mode} onClose={() => setModal(null)}>
          {d?.canUndoTp && (
            <button type="button" className="btn pri" onClick={() => run('player.teleport', { pid, to: { back: true }, force: true }, true)}>
              Вернуть назад (откуда перенесли)
            </button>
          )}
          <div className="card">
            <h3>К игроку</h3>
            <div className="btns">
              {players.filter(o => o.pid !== pid).map(o => (
                <button key={o.pid} type="button" className="btn sm" onClick={() => run('player.teleport', { pid, to: { player: o.pid } }, true)}>
                  К {o.name}
                </button>
              ))}
              {players.length <= 1 && <div className="mut">Других игроков нет</div>}
            </div>
          </div>
          <div className="card">
            <h3>Координаты</h3>
            <div className="btns">
              <input className="inp" placeholder="X" value={tpX} onChange={e => setTpX(e.target.value)} />
              <input className="inp" placeholder="Z" value={tpZ} onChange={e => setTpZ(e.target.value)} />
            </div>
            <button type="button" className="btn sm" onClick={() => run('player.teleport', { pid, to: { point: { x: Number(tpX), z: Number(tpZ) } } }, true)}>
              Перенести в (X, Z)
            </button>
          </div>
          <div className="card">
            <h3>Места Пустоши</h3>
            <div style={{ maxHeight: 240, overflowY: 'auto' }}>
              {PLACES.map(pl => (
                <div key={pl.id} className="row" style={{ padding: '6px 0' }}>
                  <span className="grow">{pl.name}</span>
                  <button type="button" className="btn sm" onClick={() => run('player.teleport', { pid, to: { place: pl.id } }, true)}>Туда</button>
                </div>
              ))}
            </div>
          </div>
        </ActionSurface>
      )}

      {modal === 'xp' && (
        <ActionSurface title={`Опыт и уровень: ${name}`} mode={mode} kind="modal" onClose={() => setModal(null)}>
          <div className="note">Опыт от админки выдаётся точно, без бонусов ИНТ и перков.</div>
          <div className="btns three">
            <button type="button" className="btn sm" onClick={() => run('player.xp', { pid, add: 100 })}>+100 ОП</button>
            <button type="button" className="btn sm" onClick={() => run('player.xp', { pid, add: 500 })}>+500 ОП</button>
            <button type="button" className="btn sm" onClick={() => run('player.xp', { pid, add: 1000 })}>+1000 ОП</button>
          </div>
          <div className="lbl"><span>Поставить уровень (1–40)</span><span>сейчас {level}</span></div>
          <input className="inp" type="number" min={1} max={40} value={targetLv} onChange={e => setTargetLv(Math.max(1, Math.min(40, Number(e.target.value) || 1)))} />
          {targetLv < level ? (
            <>
              <div className="note bad">Понижение уровня сбросит лишние очки навыков и перки.</div>
              <HoldButton label={`Понизить до ур. ${targetLv}`} onConfirm={() => { run('player.xp', { pid, setLevel: targetLv }, true); }} />
            </>
          ) : (
            <button type="button" className="btn pri" onClick={() => run('player.xp', { pid, setLevel: targetLv }, true)}>
              Установить уровень {targetLv}
            </button>
          )}
        </ActionSurface>
      )}

      {modal === 'rads' && (
        <ActionSurface title={`Радиация: ${name}`} mode={mode} kind="modal" onClose={() => setModal(null)}>
          <div className="lbl"><span>Доза (0–1000 рад)</span><span>{radsVal} рад</span></div>
          <input type="range" min={0} max={1000} step={10} value={radsVal} onChange={e => setRadsVal(Number(e.target.value))} />
          <div className="btns">
            <button type="button" className="btn pri" onClick={() => run('player.setRads', { pid, value: 0 }, true)}>Вывести (0)</button>
            <button type="button" className="btn" onClick={() => run('player.setRads', { pid, value: radsVal }, true)}>Поставить {radsVal}</button>
          </div>
        </ActionSurface>
      )}

      {modal === 'msg' && (
        <ActionSurface title={`Сообщение: ${name}`} mode={mode} kind="modal" onClose={() => setModal(null)}>
          <input className="inp" maxLength={200} placeholder="Текст баннера на экране игрока…" value={msgText} onChange={e => setMsgText(e.target.value)} />
          <div className="btns">
            <button type="button" className="btn pri" disabled={!msgText.trim()} onClick={() => run('player.message', { pid, text: msgText.trim(), style: 'info' }, true)}>
              Отправить
            </button>
            <button type="button" className="btn bad" disabled={!msgText.trim()} onClick={() => run('player.message', { pid, text: msgText.trim(), style: 'warn' }, true)}>
              Предупреждение
            </button>
          </div>
        </ActionSurface>
      )}

      {modal === 'kick' && (
        <ActionSurface title={`${banMode ? 'Бан' : 'Кик'}: ${name}`} mode={mode} kind="modal" danger onClose={() => setModal(null)}>
          {d?.host && <div className="note warn">Это ПК хоста — он сможет сразу зайти обратно.</div>}
          <div className="tabs">
            <button type="button" className={!banMode ? 'on' : ''} onClick={() => setBanMode(false)}>Кик</button>
            <button type="button" className={banMode ? 'on' : ''} onClick={() => setBanMode(true)}>Бан</button>
          </div>
          <label>
            <div className="lbl"><span>Причина (видна игроку)</span></div>
            <input className="inp" value={kickReason} onChange={e => setKickReason(e.target.value)} maxLength={200} />
          </label>
          <div className="chips">
            {[
              { m: 0, l: banMode ? 'Навсегда' : 'Без паузы' },
              { m: 5, l: '5 мин' },
              { m: 60, l: '1 час' },
              { m: 1440, l: '24 ч' },
            ].map(o => (
              <button key={o.m} type="button" className={`chip ${kickMins === o.m ? 'on' : ''}`} onClick={() => setKickMins(o.m)}>{o.l}</button>
            ))}
          </div>
          <HoldButton
            label={banMode ? `Забанить ${name}` : `Кикнуть ${name}`}
            onConfirm={() => {
              if (banMode) run('bans.add', { pid, reason: kickReason, minutes: kickMins }, true);
              else run('player.kick', { pid, reason: kickReason, banMinutes: kickMins }, true);
            }}
          />
        </ActionSurface>
      )}
    </div>
  );
}
