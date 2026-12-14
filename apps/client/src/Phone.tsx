// Браслет на телефоне: страница <адрес хоста>/#pip=<ключ>. Подключается к той же комнате, но не жителем, а «экраном» своего хозяина:
// сервер шлёт те же снимки и инвентарь, а команды с телефона (стимулятор, ствол, передать, слот, слово Клоду) выполняет за хозяина.
import { useEffect, useState } from 'react';
import './settings';
import { ITEMS, PS } from '@db/shared';
import { net } from './net';
import { BUILD, refreshOld } from './join';
import { useHero } from './hero';
import { PipScreen } from './Bracelet';
import { RadioEngine } from './Radio';

export const pipKey = () => { const m = /[#&]pip=([0-9a-f]+)/.exec(location.hash); return m?.[1] ?? ''; };

export function Phone() {
  const [state, setState] = useState<'wait' | 'on' | 'off'>('wait'), [why, setWhy] = useState(''), [toast, setToast] = useState(''), [go, retry] = useState(0);
  useEffect(() => {
    let stop = false, timer = 0; setState('wait');
    const connect = async () => {
      if (stop) return;
      try {
        const h = await net.connect({ pip: pipKey(), build: BUILD }); if (stop) return net.leave();
        if (h.phone) useHero.setState({ profile: h.phone.profile, look: h.phone.look, name: net.self?.name ?? '' }); setState('on'); setWhy('');
      } catch (e: any) { const t = String(e?.message || e); if (refreshOld(t, false)) return; setWhy(/[а-яё]/i.test(t) ? t : 'Игра пока не запущена'); setState('wait'); timer = window.setTimeout(connect, /не найден/.test(t) ? 8000 : 2500); }
    };
    net.onLeave = r => { if (stop) return; if (/другом телефоне/.test(r)) { setWhy('Браслет открыли на другом телефоне'); setState('off'); return; } setState('wait'); setWhy('Связь прервалась, подключаюсь снова'); timer = window.setTimeout(connect, 1200); };
    void connect();
    const ip = setInterval(() => net.interpolate(), 60);
    const wake = () => { if (!document.hidden && net.offline) { clearTimeout(timer); timer = window.setTimeout(connect, 300); } }; document.addEventListener('visibilitychange', wake);
    return () => { stop = true; clearTimeout(timer); clearInterval(ip); document.removeEventListener('visibilitychange', wake); };
  }, [go]);
  useEffect(() => {   // что случилось в игре — строкой сверху и дрожью
    let t = 0; const show = (s: string, buzz: number | number[] = 30) => { setToast(s); navigator.vibrate?.(buzz); clearTimeout(t); t = window.setTimeout(() => setToast(''), 3200); };
    const off = net.onFx(f => {
      const me = net.id; if (f.k === 'got' && f.id === me) show('Получено: ' + Object.entries(f.items).map(([id, n]) => `${ITEMS[id]?.name ?? id}${n > 1 ? ` ×${n}` : ''}`).join(', '));
      if (f.k === 'down') show(f.id === me ? 'Вы ранены!' : `${net.roster.get(f.id)?.name ?? 'Напарник'} ранен — помогите!`, [80, 60, 80]);
      if (f.k === 'level' && f.id === me) show(`Новый уровень: ${f.level}!`, [40, 40, 120]);
      if (f.k === 'say' && f.who === 'Клод') show(`Клод: ${f.text}`);
    });
    return () => { off(); clearTimeout(t); };
  }, []);
  if (state === 'on') return <div className={`phone${net.vitals.state !== PS.Ok ? ' hurt' : ''}`}><PipScreen phone /><RadioEngine />{toast && <div className="ptoast" role="status">{toast}</div>}</div>;
  return <div className="phone"><div className="crt pboot"><h1>ПУЛЬС-3</h1><p>{state === 'off' ? why : why || 'Ищу браслет…'}</p>{state === 'wait' ? <p className="dim">Телефон должен быть в той же сети Wi-Fi, что и компьютер с игрой. Подключусь сам, как только игра ответит.</p> : <button className="pbtn" onClick={() => retry(n => n + 1)}>ОТКРЫТЬ ЗДЕСЬ</button>}</div></div>;
}
