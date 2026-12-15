// Облик Клода — андроид: хромированная кожа, голубые глаза, старый комбинезон Убежища 12. Один и тот же дома и в отряде.
import { LISA, SKIN_TONES, type Look } from '@db/shared';
export const KLOD_LOOK = { ...LISA.look, sex: 'm', voice: 'mid', hair: '', num: '12', suit: '#b9b2a2', trim: '#2f6f86', skin: SKIN_TONES[0], beard: false, dirt: 0.5, height: 1.03 } as Look;
