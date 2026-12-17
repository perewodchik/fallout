import { create } from 'zustand';
import { useHero } from './hero';
export type Screen = 'lobby' | 'editor' | 'prologue' | 'game';
interface UI { screen: Screen; connecting: boolean; error: string; net3: boolean; pip: boolean; bug: boolean; note: string; set: (p: Partial<UI>) => void }
// первый запуск или персонаж не доделан — сразу редактор
export const useUI = create<UI>((set) => ({ screen: useHero.getState().saved ? 'lobby' : 'editor', connecting: false, error: '', net3: false, pip: false, bug: false, note: '', set: (p) => set(p) }));
