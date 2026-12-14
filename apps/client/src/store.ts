import { create } from 'zustand';
export type Screen = 'lobby' | 'connecting' | 'game';
interface UI { screen: Screen; error: string; net3: boolean; invite: boolean; set: (p: Partial<UI>) => void }
export const useUI = create<UI>((set) => ({ screen: 'lobby', error: '', net3: false, invite: false, set: (p) => set(p) }));
