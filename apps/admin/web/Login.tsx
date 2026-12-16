// Экран входа: сопряжение по ссылке #pair=<токен> или по 6 цифрам из терминала.
import { useEffect, useState } from 'react';
import { pairDevice } from './api';

interface Props {
  onAuthed: (device: { id: string; name: string; role: string }) => void;
}

function guessDeviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Телефон Android' : 'Планшет Android';
  if (/Windows/i.test(ua)) return 'ПК Windows';
  if (/Mac/i.test(ua)) return 'Mac';
  return 'Браузер';
}

export function Login({ onAuthed }: Props) {
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState(guessDeviceName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Авто-вход по #pair=<код> (QR-код или --open на ПК хоста)
  useEffect(() => {
    const m = /^#pair=([a-f0-9]{16,64})$/i.exec(location.hash);
    if (!m) return;
    const token = m[1];
    history.replaceState(null, '', location.pathname);
    setBusy(true);
    pairDevice(token, guessDeviceName()).then(res => {
      setBusy(false);
      if (res.ok && res.device) onAuthed(res.device);
      else setError(res.error || 'Код сопряжения недействителен или уже использован.');
    });
  }, [onAuthed]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || busy) return;
    setBusy(true);
    setError('');
    const res = await pairDevice(code.trim(), deviceName.trim() || 'Устройство');
    setBusy(false);
    if (res.ok && res.device) onAuthed(res.device);
    else setError(res.error || 'Неверный код');
  };

  const isHttpLan = location.protocol === 'http:' && location.hostname !== '127.0.0.1' && location.hostname !== 'localhost';

  return (
    <div className="login-wrap">
      <form className="login-box" onSubmit={submit}>
        <h1>Админка DUST BUDDIES</h1>
        <div className="note">
          Откройте ссылку с QR-кодом из терминала <code>npm run admin</code> или введите 6 цифр оттуда.
        </div>
        {isHttpLan && (
          <div className="note warn">
            Подключение по HTTP в локальной сети. Используйте только в своей домашней Wi-Fi.
          </div>
        )}
        <label>
          <div className="lbl"><span>Код из 6 цифр (или токен)</span></div>
          <input
            className="inp"
            value={code}
            onChange={e => setCode(e.target.value)}
            placeholder="123 456"
            autoComplete="one-time-code"
            inputMode="numeric"
            autoFocus
          />
        </label>
        <label>
          <div className="lbl"><span>Имя этого устройства</span></div>
          <input
            className="inp"
            value={deviceName}
            onChange={e => setDeviceName(e.target.value)}
            maxLength={40}
          />
        </label>
        {error && <div className="note bad">{error}</div>}
        <button type="submit" className="btn pri" disabled={busy || !code.trim()}>
          {busy ? 'Подключение…' : 'Войти'}
        </button>
      </form>
    </div>
  );
}
