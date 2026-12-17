import { useEffect } from 'react';
import './settings';
import { useUI } from './store';
import { Lobby } from './Lobby';
import { Editor } from './Editor';
import { Game } from './Game';
import { Prologue } from './Prologue';
import { BugReport } from './BugReport';
import { net } from './net';

export function App() {
  const screen = useUI(s => s.screen);
  useEffect(() => {
    net.onLeave = (reason) => useUI.getState().set({ screen: 'lobby', error: reason === 'выход' ? '' : `Отключено: ${reason}` });
    net.onNote = (note) => { useUI.getState().set({ note }); setTimeout(() => useUI.getState().set({ note: '' }), 6000); };
  }, []);
  return (
    <>
      {screen === 'game' ? <Game /> : screen === 'editor' ? <Editor /> : screen === 'prologue' ? <Prologue /> : <Lobby />}
      <BugReport />
    </>
  );
}
