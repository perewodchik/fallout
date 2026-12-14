import { useEffect } from 'react';
import { useUI } from './store';
import { Lobby } from './Lobby';
import { Game } from './Game';
import { net } from './net';

export function App() {
  const screen = useUI(s => s.screen);
  useEffect(() => { net.onLeave = (reason) => useUI.getState().set({ screen: 'lobby', error: `Отключено: ${reason}` }); }, []);
  return screen === 'game' ? <Game /> : <Lobby />;
}
