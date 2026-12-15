// Блок «Пригласить напарника»: адреса хоста в локальной сети и QR-код (для телефона/ноутбука в той же Wi-Fi).
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { net, serverAddress } from './net';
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

/** Браслет на телефоне: у каждого жителя своя ссылка с ключом. Адресов у ПК бывает несколько — если первый не открылся, выбирают другой */
export function PhoneLink() {
  const urls = net.hello?.urls ?? [], key = net.hello?.pip, [i, setI] = useState(0), [qr, setQr] = useState('');
  // хозяин открыл игру не с этого ПК — его адрес сервера уже рабочий, он и нужен телефону
  const here = /^(localhost|127\.|\[::1\])/.test(serverAddress()) ? '' : `${location.protocol}//${serverAddress()}`, all = here ? [here, ...urls.filter(u => u !== here)] : urls, url = all[i % Math.max(1, all.length)], link = url && key ? `${url}/#pip=${key}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { margin: 2, width: 260, color: { dark: '#04100a', light: '#ffffff' } }).then(setQr); }, [link]);
  if (!link) return <div className="pinfo"><p>Компьютер не подключён к сети: телефону некуда подключаться. Включите Wi-Fi и зайдите в игру заново.</p></div>;
  return (
    <div className="pphone">
      {qr && <img src={qr} alt="QR-код браслета" width={260} height={260} />}
      <div>
        <div className="big">{net.self?.phone ? 'Телефон подключён' : 'Браслет на телефоне'}</div>
        <p>Наведите камеру телефона на код. Откроется ваш браслет: состояние, инвентарь, карта, радио — всё то же, что здесь, и сразу же.</p>
        <p>Телефон — в той же сети Wi-Fi, что и компьютер. Код личный: у напарника на его экране свой.</p>
        <p className="dim">{link.replace('http://', '')}</p>
        {all.length > 1 && <button className="pbtn" onClick={() => setI(i + 1)}>НЕ ОТКРЫВАЕТСЯ? ДРУГОЙ АДРЕС ({i % all.length + 1} из {all.length})</button>}
      </div>
    </div>
  );
}
