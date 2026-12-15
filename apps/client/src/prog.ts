// Свой житель с прокачкой: ПРОФИЛЬ из редактора + вложенные очки и перки, которые прислал хост (net.inv.prog).
// Всё, что показывает или предсказывает навыки (браслет, разброс, цены), берёт ПРОФИЛЬ отсюда, а не из useHero напрямую.
import { applyProg, type Profile } from '@db/shared';
import { net } from './net';
import { useHero } from './hero';

export const myProfile = (): Profile => applyProg(useHero.getState().profile, net.inv.prog);
/** Отправить на хост: вложить очки в навык или взять перк */
export const sendProg = (m: { k: 'skill'; skill: string; n: number } | { k: 'perk'; id: string; stat?: string }) => net.room?.send('prog', m);
