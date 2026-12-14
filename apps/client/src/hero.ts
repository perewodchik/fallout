// Свой житель: внешность, ПРОФИЛЬ, имя. Хранится в localStorage — при следующем запуске сразу «Войти».
import { create } from 'zustand';
import { DEFAULT_LOOK, DEFAULT_PROFILE, sanitizeLook, validateProfile, type Look, type Profile } from '@db/shared';

interface Hero { name: string; look: Look; profile: Profile; saved: boolean
  setLook: (p: Partial<Look>) => void; setProfile: (p: Profile) => void; setName: (n: string) => void; save: () => void }

const KEY = 'db.hero.v1';
const stored = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } })();

export const useHero = create<Hero>((set, get) => ({
  name: stored?.name || localStorage.getItem('db.name') || '',
  look: stored ? sanitizeLook(stored.look) : { ...DEFAULT_LOOK },
  profile: (stored && validateProfile(stored.profile)) || structuredClone(DEFAULT_PROFILE),
  saved: !!stored,
  setLook: (p) => set({ look: { ...get().look, ...p } }),
  setProfile: (profile) => set({ profile }),
  setName: (name) => set({ name }),
  save: () => { const { name, look, profile } = get(); localStorage.setItem(KEY, JSON.stringify({ name, look, profile })); set({ saved: true }); },
}));
