// Кнопка с удержанием 1,5 с (мышь, касание, Enter/Пробел) — защита от случайных опасных действий.
import { useEffect, useRef, useState } from 'react';

interface Props {
  label: string;
  onConfirm: () => void;
  danger?: boolean;
  disabled?: boolean;
  durationMs?: number;
  className?: string;
}

export function HoldButton({ label, onConfirm, danger = true, disabled = false, durationMs = 1500, className = '' }: Props) {
  const [pct, setPct] = useState(0);
  const raf = useRef<number | null>(null);
  const startAt = useRef<number>(0);
  const holding = useRef(false);

  const stop = () => {
    holding.current = false;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    setPct(0);
  };

  const begin = () => {
    if (disabled || holding.current) return;
    holding.current = true;
    startAt.current = performance.now();
    const tick = (now: number) => {
      if (!holding.current) return;
      const p = Math.min(100, ((now - startAt.current) / durationMs) * 100);
      setPct(p);
      if (p >= 100) {
        stop();
        if (navigator.vibrate) try { navigator.vibrate(40); } catch {}
        onConfirm();
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => { if (raf.current !== null) cancelAnimationFrame(raf.current); }, []);

  return (
    <button
      type="button"
      disabled={disabled}
      className={`btn hold ${danger ? 'bad' : 'ok-hold'} ${className}`}
      onPointerDown={e => { if (e.button === 0 || e.pointerType !== 'mouse') begin(); }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); begin(); } }}
      onKeyUp={e => { if (e.key === 'Enter' || e.key === ' ') stop(); }}
      onBlur={stop}
      aria-label={`${label} (удерживайте 1,5 секунды)`}
    >
      <span className="fill" style={{ width: `${pct}%` }} />
      <span>{pct > 0 ? `Удерживайте… ${Math.ceil(((100 - pct) / 100) * (durationMs / 1000) * 10) / 10} с` : `${label} (держать)`}</span>
    </button>
  );
}
