// Единая поверхность действий: шторка снизу (телефон), окно по центру (планшет/подтверждения), панель справа (ПК).
import { useEffect, type ReactNode } from 'react';

export type LayoutMode = 'phone' | 'tablet' | 'desktop';

interface Props {
  title: string;
  mode: LayoutMode;
  kind?: 'drawer' | 'modal';
  danger?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function ActionSurface({ title, mode, kind = 'drawer', danger = false, onClose, children }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const cls = mode === 'phone'
    ? 'surface-sheet'
    : mode === 'desktop' && kind === 'drawer'
      ? 'surface-drawer'
      : 'surface-modal';

  return (
    <>
      <div className="dim" onClick={onClose} />
      <div className={`${cls} ${danger ? 'surface-bad' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="surface-hdr">
          <h2>{title}</h2>
          <button type="button" className="btn sm" onClick={onClose}>Закрыть</button>
        </div>
        {children}
      </div>
    </>
  );
}
