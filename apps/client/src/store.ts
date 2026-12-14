import { create } from 'zustand';
import { useHero } from './hero';
export type Screen = 'lobby' | 'editor' | 'game';
interface UI { screen: Screen; connecting: boolean; error: string; net3: boolean; invite: boolean; note: string; set: (p: Partial<UI>) => void }
// первый запуск — сразу редактор жителя
export const useUI = create<UI>((set) => ({ screen: useHero.getState().saved ? 'lobby' : 'editor', connecting: false, error: '', net3: false, invite: false, note: '', set: (p) => set(p) }));
