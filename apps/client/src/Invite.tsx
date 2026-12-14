// Блок «Пригласить напарника»: адреса хоста в локальной сети и QR-код (для телефона/ноутбука в той же Wi-Fi).
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { serverAddress } from './net';
import { phosphor } from './settings';

export function Invite({ urls: given, code }: { urls?: string[]; code?: string }) {
  const [info, setInfo] = useState<{ urls: string[]; code: string } | null>(given ? { urls: given, code: code || '' } : null);
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => {
    if (given) return;
    fetch(`${location.protocol}//${serverAddress()}/api/info`).then(r => r.json()).then(setInfo).catch(() => setInfo({ urls: [], code: '' }));
  }, [given]);
  const url = info?.urls[0];
  useEffect(() => { if (url) QRCode.toDataURL(url, { margin: 1, width: 164, color: { dark: '#04100a', light: phosphor() } }).then(setQr); }, [url]);
  if (!info) return <div className="invite muted">Ищу сервер хоста…</div>;
  if (!info.urls.length) return <div className="invite muted">Сервер не найден. На ПК хоста: <code>npm run host</code></div>;
  const copy = (u: string) => { navigator.clipboard?.writeText(u).then(() => { setCopied(u); setTimeout(() => setCopied(''), 1200); }); };
  return (
    <div className="invite">
      {qr && <img src={qr} alt="QR-код ссылки" width={164} height={164} />}
      <div>
        <div className="muted small">Напарник в той же Wi-Fi открывает в браузере:</div>
        {info.urls.map(u => <button key={u} className="url" onClick={() => copy(u)} title="Скопировать">{u}<span>{copied === u ? 'скопировано' : 'копировать'}</span></button>)}
        {info.code && <div className="muted small">Код комнаты: <b className="code">{info.code}</b></div>}
      </div>
    </div>
  );
}
