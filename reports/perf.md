# Что рисуется в кадре

Сцена клиента без браузера; в круге тумана (520 м на поверхности, 48 м под землёй), мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: `npm run check:perf`.

## точка (1244, -160)

Всего: **738 тыс треугольников**, **354 вызовов** отрисовки (+239 в тени солнца, если тень у всех).

Проход тени солнца (±46 м): **47 вызовов**, 175 тыс треугольников; из них мелочь радиусом < 0.12 м — 0 вызовов, 0 треуг.

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Wasteland.tsx:273 | 365 тыс | 85 | 85 |
| Wasteland.tsx:309 | 123 тыс | 14 | 14 |
| Wasteland.tsx:323 | 48 тыс | 20 | 20 |
| ZavtraCity.tsx:510 (через PlateauKit.tsx) | 36 тыс | 10 | 10 |
| Surface.tsx:85 | 30 тыс | 6 | 6 |
| Salvage.tsx:71 | 29 тыс | 1 | 1 |
| Places.tsx:174 | 19 тыс | 3 | 3 |
| Wasteland.tsx:395 | 14 тыс | 3 | 3 |
| Wasteland.tsx:546 | 11 тыс | 5 | 5 |
| Hills.tsx:512 | 9 тыс | 4 | 4 |
| Dam.tsx:119 (через Vault.tsx) | 9 тыс | 29 | 29 |
| Points.tsx:238 (через Vault.tsx) | 7 тыс | 21 | 21 |
| VaultsExtra.tsx:278 | 7 тыс | 1 | 1 |
| Plateau.tsx:844 (через Vault.tsx) | 6 тыс | 9 | 9 |
| River.tsx:67 | 6 тыс | 4 | 4 |
| Places.tsx:324 | 3 тыс | 47 | 47 |
| Places.tsx:252 | 3 тыс | 1 | 1 |
| Dam.tsx:86 | 3 тыс | 1 | 1 |
| Wasteland.tsx:517 | 2 тыс | 2 | 2 |
| ZavtraCity.tsx:514 | 2 тыс | 1 | 1 |
| Salvage.tsx:80 (через Vault.tsx) | 780 | 15 | 15 |
| Wasteland.tsx:345 | 760 | 1 | 1 |
| Vault12.tsx:316 (через Vault.tsx) | 736 | 3 | 3 |
| Places.tsx:599 (через Vault.tsx) | 630 | 11 | 11 |
| ZavtraCity.tsx:433 | 312 | 3 | 3 |

Больше всего треугольников в тени солнца:

| Компонент | Треугольники в тени |
|---|---:|
| Wasteland.tsx:309 | 92 тыс |
| Surface.tsx:85 | 28 тыс |
| Wasteland.tsx:323 | 18 тыс |
| Wasteland.tsx:273 | 12 тыс |
| VaultsExtra.tsx:278 | 7 тыс |
| Points.tsx:238 (через Vault.tsx) | 7 тыс |
| Plateau.tsx:844 (через Vault.tsx) | 6 тыс |
| Wasteland.tsx:395 | 3 тыс |
| Wasteland.tsx:546 | 2 тыс |
| Vault12.tsx:316 (через Vault.tsx) | 736 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Wasteland.tsx:273 | 85 | 365 тыс |
| Places.tsx:324 | 47 | 3 тыс |
| Dam.tsx:119 (через Vault.tsx) | 29 | 9 тыс |
| Points.tsx:238 (через Vault.tsx) | 21 | 7 тыс |
| Wasteland.tsx:323 | 20 | 48 тыс |
| Salvage.tsx:80 (через Vault.tsx) | 15 | 780 |
| Wasteland.tsx:309 | 14 | 123 тыс |
| Places.tsx:599 (через Vault.tsx) | 11 | 630 |
| ZavtraCity.tsx:510 (через PlateauKit.tsx) | 10 | 36 тыс |
| Plateau.tsx:844 (через Vault.tsx) | 9 | 6 тыс |
| Wasteland.tsx:401 | 7 | 84 |
| Surface.tsx:85 | 6 | 30 тыс |
