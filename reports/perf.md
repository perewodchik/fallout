# Что рисуется в кадре

Сцена клиента без браузера; в круге тумана (520 м на поверхности, 48 м под землёй), мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: `npm run check:perf`.

## точка (462, 96)

Всего: **2.08 млн треугольников**, **1260 вызовов** отрисовки (+944 в тени солнца, если тень у всех).

Проход тени солнца (±46 м): **358 вызовов**, 583 тыс треугольников; из них мелочь радиусом < 0.12 м — 0 вызовов, 0 треуг.

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Wasteland.tsx:265 | 364 тыс | 88 | 88 |
| Surface.tsx:85 | 297 тыс | 148 | 148 |
| Fort.tsx:157 (через Vault.tsx) | 275 тыс | 43 | 43 |
| Post3.tsx:254 (через Vault.tsx) | 264 тыс | 98 | 98 |
| Wasteland.tsx:301 | 157 тыс | 18 | 18 |
| Hills.tsx:506 | 119 тыс | 28 | 28 |
| Salvage.tsx:71 | 111 тыс | 4 | 4 |
| Surface.tsx:615 (через Vault.tsx) | 97 тыс | 29 | 29 |
| Wasteland.tsx:465 | 82 тыс | 3 | 3 |
| Wasteland.tsx:315 | 65 тыс | 24 | 24 |
| School.tsx:283 (через Vault.tsx) | 64 тыс | 30 | 30 |
| Places.tsx:135 | 45 тыс | 4 | 4 |
| Surface.tsx:187 | 32 тыс | 5 | 5 |
| Hills.tsx:505 (через Vault.tsx) | 28 тыс | 30 | 30 |
| Points.tsx:238 (через Vault.tsx) | 15 тыс | 33 | 33 |
| Wasteland.tsx:337 | 10 тыс | 8 | 8 |
| Wasteland.tsx:387 | 10 тыс | 3 | 3 |
| Wasteland.tsx:538 | 9 тыс | 4 | 4 |
| Salvage.tsx:80 (через Vault.tsx) | 8 тыс | 30 | 30 |
| Wasteland.tsx:509 | 3 тыс | 3 | 3 |
| Places.tsx:313 | 3 тыс | 32 | 32 |
| doors.tsx:29 (через Vault.tsx) | 3 тыс | 23 | 23 |
| FordGate.tsx:51 (через PlateauKit.tsx) | 3 тыс | 8 | 8 |
| Level.tsx:136 | 3 тыс | 2 | 2 |
| Wasteland.tsx:480 | 2 тыс | 10 | 10 |
| Izdelie.tsx:348 | 864 | 3 | 3 |
| Wasteland.tsx:393 | 828 | 69 | 69 |
| UnionYard.tsx:68 (через Vault.tsx) | 800 | 2 | 2 |
| Wasteland.tsx:500 | 768 | 4 | 4 |
| UnionElevator.tsx:176 | 576 | 6 | 6 |
| UnionElevator.tsx:181 | 576 | 48 | 48 |
| Rustford.tsx:201 (через Vault.tsx) | 528 | 8 | 8 |
| Salvage.tsx:71 (через Vault.tsx) | 524 | 5 | 5 |
| Izdelie.tsx:203 | 512 | 1 | 1 |
| Surface.tsx:159 | 492 | 41 | 41 |
| HillHomes.tsx:124 (через Vault.tsx) | 480 | 20 | 20 |
| Izdelie.tsx:344 | 460 | 1 | 1 |
| Surface.tsx:161 | 432 | 36 | 36 |
| Hills.tsx:507 | 168 | 1 | 1 |
| baseView.tsx:165 | 160 | 1 | 1 |

Больше всего треугольников в тени солнца:

| Компонент | Треугольники в тени |
|---|---:|
| Surface.tsx:85 | 293 тыс |
| Hills.tsx:506 | 113 тыс |
| Wasteland.tsx:301 | 83 тыс |
| Hills.tsx:505 (через Vault.tsx) | 28 тыс |
| Surface.tsx:187 | 19 тыс |
| Points.tsx:238 (через Vault.tsx) | 14 тыс |
| Wasteland.tsx:265 | 12 тыс |
| Wasteland.tsx:315 | 11 тыс |
| doors.tsx:29 (через Vault.tsx) | 3 тыс |
| Wasteland.tsx:337 | 3 тыс |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Surface.tsx:85 | 148 | 297 тыс |
| Post3.tsx:254 (через Vault.tsx) | 98 | 264 тыс |
| Wasteland.tsx:265 | 88 | 364 тыс |
| Wasteland.tsx:393 | 69 | 828 |
| UnionElevator.tsx:181 | 48 | 576 |
| Fort.tsx:157 (через Vault.tsx) | 43 | 275 тыс |
| Surface.tsx:159 | 41 | 492 |
| Surface.tsx:161 | 36 | 432 |
| Points.tsx:238 (через Vault.tsx) | 33 | 15 тыс |
| Places.tsx:313 | 32 | 3 тыс |
| School.tsx:283 (через Vault.tsx) | 30 | 64 тыс |
| Hills.tsx:505 (через Vault.tsx) | 30 | 28 тыс |
