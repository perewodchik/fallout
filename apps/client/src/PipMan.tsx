// Человечек на экране «Состояние»: идёт на месте, лицо и бинты — по здоровью. Нажали — применяется стимулятор.
import { useEffect, useState } from 'react';
import { PS, type Look } from '@db/shared';
import { net } from './net';
import { sfx } from './sfx';

export function PipMan({ look }: { look?: Look }) {
  const [shot, setShot] = useState(0), [say, setSay] = useState('');
  useEffect(() => net.onFx(f => { if (f.k === 'heal' && f.id === net.id) { setShot(performance.now()); setSay(''); } }), []);
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(''), 2200); return () => clearTimeout(t); }, [say]);
  const hp = net.vitals.hp, st = net.vitals.state, stims = net.inv.items.stim ?? 0, down = st !== PS.Ok, mood = down ? 3 : hp > 0.7 ? 0 : hp > 0.35 ? 1 : 2, fem = look?.sex === 'f';
  const heal = () => {
    if (down) setSay(st === PS.Down ? 'Вы ранены: ждите напарника' : 'Сначала придите в себя'); else if (!stims) setSay('Стимуляторов нет'); else if (hp >= 0.999) setSay('Вы и так здоровы');
    else { net.useItem('stim'); sfx('pickup'); navigator.vibrate?.(40); return; }
    sfx('deny'); navigator.vibrate?.([20, 40, 20]);
  };
  const healing = performance.now() - shot < 2000, S = { fill: 'none', stroke: 'currentColor', strokeWidth: 3.2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const, body = { ...S, fill: 'currentColor', fillOpacity: 0.16 }, dark = { ...S, fill: '#03140c' };
  return (
    <button className={`pman m${mood}${healing ? ' heal' : ''}`} onClick={heal} title="Применить стимулятор">
      <svg viewBox="0 0 200 300" aria-label="Состояние жителя">
        <ellipse cx="100" cy="288" rx="52" ry="6" fill="currentColor" opacity=".18" />
        <g className="all">
          {/* задние рука и нога */}
          <g className="armB" style={{ transformOrigin: '128px 128px' }}><path {...body} d="M122 122c14 6 24 26 30 44l-12 7c-8-14-16-26-26-32z" /><circle {...dark} cx="148" cy="177" r="9" /></g>
          <g className="legB" style={{ transformOrigin: '112px 202px' }}><path {...body} d="M100 198h26c2 22 0 42-2 62h-18c-2-20-6-40-6-62z" /><path {...dark} d="M102 260h24c10 4 16 10 16 18h-40z" /></g>
          {/* туловище: комбинезон, молния, пояс, номер */}
          <path {...body} style={{ fill: '#0a2417', fillOpacity: 1 }} d="M72 118c16-9 40-9 56 0 6 26 5 56 1 86H71c-4-30-5-60 1-86z" /><path {...body} d="M72 118c16-9 40-9 56 0 6 26 5 56 1 86H71c-4-30-5-60 1-86z" />
          <path {...S} d="M100 113v82M86 114l14 14 14-14" /><path d="M70 190h60v11H70z" fill="currentColor" opacity=".85" /><rect x="93" y="188" width="14" height="15" fill="#03140c" stroke="currentColor" strokeWidth="2.4" />
          <text x="84" y="158" fontSize="17" fontWeight="700" fill="currentColor" textAnchor="middle" fontFamily="Oswald, sans-serif">{look?.num || '67'}</text>
          {mood >= 2 && <path {...S} d="M74 150l52 18M73 164l50 17" strokeWidth={6} opacity=".7" />}
          <g className="legA" style={{ transformOrigin: '88px 202px' }}><path {...body} style={{ fill: '#0a2417', fillOpacity: 1 }} d="M72 198h28c2 22 0 42-2 62H80c-2-20-8-40-8-62z" /><path {...dark} d="M76 260h24c10 4 16 10 16 18H76z" />{mood >= 1 && <path {...S} d="M76 226l24 4M77 235l22 3" strokeWidth={4} />}</g>
          {/* передняя рука: браслет и большой палец вверх */}
          <g className="armA" style={{ transformOrigin: '76px 128px' }}><path {...body} style={{ fill: '#0a2417', fillOpacity: 1 }} d="M68 120c-16 8-26 26-32 42l20 14c6-10 14-20 22-26z" /><path {...body} d="M38 160l20 14 14-26-16-10z" /><g transform="rotate(34 48 158)"><rect x="36" y="146" width="24" height="18" rx="3" fill="#03140c" stroke="currentColor" strokeWidth="3" /><path d="M39 156h5l2-5 4 8 2-3h5" fill="none" stroke="currentColor" strokeWidth="2" /></g>
            {mood === 0 ? <path {...dark} d="M34 174c-8 2-12 8-10 16 4 6 14 6 20 2 4-4 4-12 0-16l-2-10c-1-5-8-4-8 1z" /> : <circle {...dark} cx="36" cy="181" r="10" />}</g>
          {/* голова */}
          <g className="head" style={{ transformOrigin: '100px 108px' }}>
            <path {...dark} d="M90 98h20v16c-6 5-14 5-20 0z" /><path {...dark} d="M54 62c0-30 18-46 46-46s46 16 46 46-18 44-46 44-46-14-46-44z" /><path {...dark} d="M54 64c-9-3-12 12-2 18M146 64c9-3 12 12 2 18" />
            {fem ? <path d="M50 84C40 40 60 8 102 10c40 0 60 34 48 74 2-20-6-34-16-42-20 10-46 8-62-2-12 8-20 24-22 44z" fill="currentColor" opacity=".92" /> : <path d="M52 58C48 24 74 6 104 9c10-8 22-5 24 2 16 8 24 26 20 48-4-12-10-20-18-25-18 9-44 8-56 0-10 6-18 12-22 24z" fill="currentColor" opacity=".92" />}
            {mood === 3 ? <path {...S} d="M74 58l12 12M86 58L74 70M114 58l12 12M126 58l-12 12" /> : mood === 2 ? <path {...S} d="M74 68c4-5 10-5 13 0M113 68c4-5 10-5 13 0" /> : <g className="blink" style={{ transformOrigin: '100px 64px' }}><ellipse cx="81" cy="64" rx="5" ry="7.500" fill="currentColor" /><ellipse cx="119" cy="64" rx="5" ry="7.500" fill="currentColor" /></g>}
            <path {...S} d={mood === 0 ? 'M72 50c4-4 10-5 15-2M113 48c5-3 11-2 15 2' : mood === 1 ? 'M72 50l15-1M113 49l15 1' : 'M72 54l14-6M114 48l14 6'} strokeWidth={2.600} /><path {...S} d="M100 66c5 5 5 9-1 10" strokeWidth={2.600} />
            {mood === 0 ? <><path d="M76 82c10 5 38 5 48 0-3 14-14 18-24 18s-21-4-24-18z" fill="currentColor" /><path d="M82 86c10 3 26 3 36 0" stroke="#03140c" strokeWidth="2.500" fill="none" /></> : mood === 1 ? <path {...S} d="M84 90c10 2 20 1 30-2" /> : <path {...S} d="M82 95c9-8 27-8 36 0" />}
            {mood >= 1 && <g transform="rotate(-18 128 84)"><rect x="118" y="79" width="20" height="9" rx="3" fill="currentColor" /><path d="M125 80v7M131 80v7" stroke="#03140c" strokeWidth="1.500" /></g>}
            {mood >= 2 && <path {...S} d="M54 46c28-12 64-12 92 0" strokeWidth={9} opacity=".8" />}
          </g>
        </g>
        {down && <g className="stars" fill="currentColor" fontSize="24" fontWeight="700"><text x="50" y="20">✶</text><text x="132" y="14">✶</text></g>}
        {healing && <g className="plus" fill="currentColor" fontSize="34" fontWeight="700"><text x="20" y="120">+</text><text x="160" y="90">+</text><text x="150" y="190">+</text></g>}
      </svg>
      <span className="pmancap">{say || (down ? (st === PS.Down ? 'РАНЕН' : 'БЕЗ СОЗНАНИЯ') : healing ? 'Стимулятор действует' : stims ? `Нажмите — стимулятор · есть ${stims}` : 'Стимуляторов нет')}</span>
    </button>
  );
}
