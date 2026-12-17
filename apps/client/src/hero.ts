// Свой житель: внешность, ПРОФИЛЬ, имя и ключ сохранения. Хранится в localStorage — при следующем запуске сразу «Войти».
// Опыт, уровень и инвентарь хранит хост (apps/server/saves) по ключу heroId. Экспорт/импорт файлом — перенести жителя на другой ПК.
import { create } from 'zustand';
import { DEFAULT_LOOK, DEFAULT_PROFILE, sanitizeLook, validateProfile, type Look, type Profile } from '@db/shared';

interface Hero { name: string; look: Look; profile: Profile; heroId: string; saved: boolean; /** персонаж создан: оба шага редактора пройдены. Без этого в игру не пускаем (join.ts) */ made: boolean
  setLook: (p: Partial<Look>) => void; setProfile: (p: Profile) => void; setName: (n: string) => void; save: () => void; setMade: (v: boolean) => void
  exportFile: () => void; importFile: (text: string) => string }

const KEY = 'db.hero.v1';
const stored = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();
// убежище переименовано из 77 в 67: старый номер по умолчанию меняется один раз (дальше игрок волен вписать любой)
const renum = !!stored?.look && !stored.v; if (renum && stored.look.num === '77') stored.look.num = '67';
/** crypto.randomUUID есть только в «безопасном контексте» (https/localhost) — по LAN-адресу http его нет */
const newId = () => 'h-' + Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('-');

export const useHero = create<Hero>((set, get) => ({
  name: stored?.name || localStorage.getItem('db.name') || '',
  look: stored ? sanitizeLook(stored.look) : { ...DEFAULT_LOOK },
  profile: (stored && validateProfile(stored.profile)) || structuredClone(DEFAULT_PROFILE),
  heroId: typeof stored?.heroId === 'string' ? stored.heroId : newId(),
  saved: !!stored, made: !!stored?.made,
  setLook: (p) => set({ look: { ...get().look, ...p } }),
  setProfile: (profile) => set({ profile }),
  setName: (name) => set({ name }),
  save: () => { const { name, look, profile, heroId, made } = get(); localStorage.setItem(KEY, JSON.stringify({ v: 2, name, look, profile, heroId, made })); set({ saved: true }); },
  setMade: (made) => { set({ made }); get().save(); },
  exportFile: () => {
    const { name, look, profile, heroId } = get();
    const blob = new Blob([JSON.stringify({ game: 'dust-buddies', v: 1, name, look, profile, heroId }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `житель-${name || 'без-имени'}.json`; a.click(); URL.revokeObjectURL(a.href);
  },
  importFile: (text) => {
    try {
      const d = JSON.parse(text); if (d?.game !== 'dust-buddies') return 'Это не файл жителя DUST BUDDIES';
      const profile = validateProfile(d.profile); if (!profile) return 'ПРОФИЛЬ в файле повреждён';
      set({ name: String(d.name ?? '').slice(0, 20), look: sanitizeLook(d.look), profile, heroId: typeof d.heroId === 'string' ? d.heroId : newId(), made: true });
      get().save(); return '';
    } catch { return 'Файл не читается'; }
  },
}));
if (stored && (!stored.heroId || renum)) useHero.getState().save();   // старый сейв без ключа — закрепить ключ сразу
