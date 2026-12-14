// React-обёртка: персонаж по внешности. Пол/причёска/борода — пересоздание; цвета, номер, рост — вживую через set().
import { useEffect, useRef, useState } from 'react';
import type { Look } from '@db/shared';
import { createCharacter, rebuildKey, type Character, type CharOpts } from './character';

export function useCharacter(look: Look | undefined, anim = 'idle', extra: Partial<CharOpts> = {}) {
  const [ch, setCh] = useState<Character | null>(null);
  const key = look ? rebuildKey(look) + JSON.stringify(extra) : '';
  const ref = useRef({ look, extra }); ref.current = { look, extra };
  useEffect(() => {
    if (!ref.current.look) return;
    let alive = true, made: Character | null = null;
    createCharacter({ ...ref.current.look, ...ref.current.extra, anim }).then(c => { if (alive) { made = c; setCh(c); } else c.dispose(); })
      .catch(e => console.error('персонаж не загрузился', e));
    return () => { alive = false; made?.dispose(); setCh(null); };
  }, [key]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ch && look) ch.set(look); }, [ch, look]);
  return ch;
}
