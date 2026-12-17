// Вход в комнату с текущим жителем (из лобби или из редактора)
import { useHero } from './hero';
import { useUI } from './store';
import { OLD_PAGE } from '@db/shared';
import { net, serverAddress } from './net';

/** Имя сборки этой страницы — по файлу скрипта; в режиме разработки — dev */
export const BUILD = import.meta.env.DEV ? 'dev' : /assets\/(index-[\w-]+)\.js/.exec(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '')?.[1] ?? 'dev';
/** Сервер новее вкладки: один раз перезагружаем страницу (и сами входим заново). false — уже пробовали, не помогло */
export function refreshOld(message: unknown, enter: boolean): boolean {
  if (!String(message).includes(OLD_PAGE) || sessionStorage.getItem('db.reload') === BUILD) return false;
  sessionStorage.setItem('db.reload', BUILD); if (enter) sessionStorage.setItem('db.enter', '1');
  location.reload(); return true;
}

export async function join() {
  const ui = useUI.getState(); if (ui.connecting) return;
  const { name, look, profile, heroId, made } = useHero.getState();
  if (!made) { ui.set({ screen: 'editor', error: '' }); return; }   // сначала создаём персонажа
  ui.set({ connecting: true, error: '' });
  try { await net.connect({ name: name.trim() || 'Житель', look, profile, heroId, build: BUILD }); sessionStorage.removeItem('db.reload'); useUI.getState().set({ screen: 'game', connecting: false }); }
  catch (e: any) {
    if (refreshOld(e?.message, true)) return;
    useUI.getState().set({ connecting: false, error: `Не удалось подключиться к ${serverAddress()}: ${e?.message || e}` }); }
}
