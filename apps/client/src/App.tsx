import { useEffect } from 'react';
import './settings';
import { useUI } from './store';
import { Lobby } from './Lobby';
import { Editor } from './Editor';
import { Game } from './Game';
import { Prologue } from './Prologue';
import { ADMIN_CLOSE } from '@db/shared';
import { net } from './net';

export function App() {
  const screen = useUI(s => s.screen);
  useEffect(() => {
    net.onLeave = (reason, code) => {
      if (code === ADMIN_CLOSE.RELOAD) {
        useUI.getState().set({ screen: 'lobby', error: `${reason || 'Мир перезагружается…'} — входим снова через 3 с` });
        sessionStorage.setItem('db.enter', '1');
        setTimeout(() => location.reload(), 3000);
        return;
      }
      if (code === ADMIN_CLOSE.KICK) {
        useUI.getState().set({ screen: 'lobby', error: `Хост отключил вас: ${reason}` });
        return;
      }
      if (code === ADMIN_CLOSE.BAN) {
        useUI.getState().set({ screen: 'lobby', error: `Вход закрыт: ${reason}` });
        return;
      }
      if (code === ADMIN_CLOSE.MAINTENANCE) {
        useUI.getState().set({ screen: 'lobby', error: `Техработы: ${reason}` });
        return;
      }
      useUI.getState().set({ screen: 'lobby', error: reason === 'выход' ? '' : `Отключено: ${reason}` });
    };
    net.onNote = (note) => { useUI.getState().set({ note }); setTimeout(() => useUI.getState().set({ note: '' }), 6000); };
  }, []);
  return screen === 'game' ? <Game /> : screen === 'editor' ? <Editor /> : screen === 'prologue' ? <Prologue /> : <Lobby />;
}
