// Настройки: цвет люминофора, подключённые устройства, сопряжение нового устройства, выход.
import { useEffect, useState } from 'react';
import type { DeviceInfo } from '@db/shared';
import { createDevicePair, fetchDevices, logout, revokeDevice } from './api';
import { HoldButton } from './HoldButton';

export type ThemeId = 'green' | 'amber' | 'white' | 'cyan';

interface Props {
  theme: ThemeId;
  onTheme: (t: ThemeId) => void;
  onLogout: () => void;
}

const THEMES: { id: ThemeId; label: string }[] = [
  { id: 'green', label: 'Зелёный' },
  { id: 'amber', label: 'Янтарь' },
  { id: 'white', label: 'Белый' },
  { id: 'cyan', label: 'Голубой' },
];

export function SettingsPanel({ theme, onTheme, onLogout }: Props) {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [pairCode, setPairCode] = useState<{ token: string; pin: string; expiresAt: number } | null>(null);

  const load = () => fetchDevices().then(setDevices);
  useEffect(() => { load(); }, []);

  const addDevice = async () => {
    const p = await createDevicePair();
    if (p) setPairCode(p);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="card">
        <h3>Цвет люминофора</h3>
        <div className="chips">
          {THEMES.map(t => (
            <button key={t.id} type="button" className={`chip ${theme === t.id ? 'on' : ''}`} onClick={() => onTheme(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <h3>Устройства ({devices.length})</h3>
        <button type="button" className="btn sm" onClick={addDevice}>Подключить ещё устройство</button>
        {pairCode && (
          <div className="note warn" style={{ marginTop: 4 }}>
            <div>Код из 6 цифр (действует 5 мин): <strong>{pairCode.pin.slice(0, 3)} {pairCode.pin.slice(3)}</strong></div>
            <div style={{ wordBreak: 'break-all', fontSize: 11, marginTop: 4 }}>
              {`${location.origin}/#pair=${pairCode.token}`}
            </div>
          </div>
        )}
        {devices.map(d => (
          <div key={d.id} className="row">
            <div className="grow">
              <strong>{d.name}</strong> {d.current ? <span className="tag ok">(это устройство)</span> : null}
              <span className="sub">IP {d.lastIp} · было {new Date(d.lastSeenAt).toLocaleString('ru-RU')}</span>
            </div>
            {!d.current && (
              <HoldButton
                label="Отключить"
                className="sm"
                onConfirm={async () => {
                  await revokeDevice(d.id);
                  load();
                }}
              />
            )}
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Сессия</h3>
        <button
          type="button"
          className="btn bad sm"
          onClick={async () => {
            await logout();
            onLogout();
          }}
        >
          Выйти на этом устройстве
        </button>
      </div>
    </div>
  );
}
