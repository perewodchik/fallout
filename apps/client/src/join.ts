// Вход в комнату с текущим жителем (из лобби или из редактора)
import { useHero } from './hero';
import { useUI } from './store';
import { net, serverAddress } from './net';

export async function join() {
  const ui = useUI.getState(); if (ui.connecting) return;
  const { name, look, profile, heroId } = useHero.getState();
  ui.set({ connecting: true, error: '' });
  try { await net.connect({ name: name.trim() || 'Житель', look, profile, heroId }); useUI.getState().set({ screen: 'game', connecting: false }); }
  catch (e: any) { useUI.getState().set({ connecting: false, error: `Не удалось подключиться к ${serverAddress()}: ${e?.message || e}` }); }
}
