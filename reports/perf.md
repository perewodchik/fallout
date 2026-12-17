# Что рисуется в кадре

Сцена клиента без браузера; в круге тумана 520 м, мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: `npm run check:perf`.

## Солнечные Холмы (461, 96)

Всего: **2.56 млн треугольников**, **1395 вызовов** отрисовки (+1031 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Surface.tsx:80 | 872 тыс | 155 | 155 |
| Post3.tsx:227 (через Vault.tsx) | 315 тыс | 94 | 94 |
| Fort.tsx:128 (через Vault.tsx) | 314 тыс | 78 | 78 |
| Wasteland.tsx:160 | 301 тыс | 133 | 133 |
| Hills.tsx:407 | 111 тыс | 24 | 24 |
| Wasteland.tsx:195 | 104 тыс | 28 | 28 |
| Surface.tsx:655 (через Vault.tsx) | 97 тыс | 28 | 28 |
| Wasteland.tsx:307 | 82 тыс | 3 | 3 |
| School.tsx:282 (через Vault.tsx) | 65 тыс | 29 | 29 |
| Wasteland.tsx:209 | 58 тыс | 47 | 47 |
| Salvage.tsx:70 | 53 тыс | 2 | 2 |
| Places.tsx:122 | 45 тыс | 4 | 4 |
| Surface.tsx:209 | 32 тыс | 5 | 5 |
| Hills.tsx:406 (через Vault.tsx) | 28 тыс | 28 | 28 |
| Points.tsx:220 (через Vault.tsx) | 14 тыс | 32 | 32 |
| MednogorskWorld.tsx:601 | 13 тыс | 1 | 1 |
| Wasteland.tsx:380 | 11 тыс | 5 | 5 |
| Wasteland.tsx:275 | 9 тыс | 3 | 3 |
| Wasteland.tsx:225 | 9 тыс | 14 | 14 |
| Salvage.tsx:79 (через Vault.tsx) | 4 тыс | 19 | 19 |
| Wasteland.tsx:351 | 3 тыс | 3 | 3 |
| doors.tsx:29 (через Vault.tsx) | 3 тыс | 23 | 23 |
| Level.tsx:135 | 3 тыс | 2 | 2 |
| Wasteland.tsx:322 | 2 тыс | 10 | 10 |
| Izdelie.tsx:348 | 864 | 3 | 3 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Surface.tsx:80 | 155 | 872 тыс |
| Wasteland.tsx:160 | 133 | 301 тыс |
| Post3.tsx:227 (через Vault.tsx) | 94 | 315 тыс |
| Fort.tsx:128 (через Vault.tsx) | 78 | 314 тыс |
| Wasteland.tsx:281 | 57 | 684 |
| Surface.tsx:181 | 50 | 600 |
| UnionElevator.tsx:172 | 48 | 576 |
| Wasteland.tsx:209 | 47 | 58 тыс |
| Surface.tsx:183 | 36 | 432 |
| Places.tsx:200 | 36 | 432 |
| Points.tsx:220 (через Vault.tsx) | 32 | 14 тыс |
| School.tsx:282 (через Vault.tsx) | 29 | 65 тыс |

## Сухой Ключ (330, 554)

Всего: **1.32 млн треугольников**, **742 вызовов** отрисовки (+586 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Fort.tsx:128 (через Vault.tsx) | 314 тыс | 82 | 82 |
| Wasteland.tsx:160 | 234 тыс | 96 | 96 |
| Wasteland.tsx:195 | 180 тыс | 34 | 34 |
| BottleTree.tsx:98 | 149 тыс | 3 | 3 |
| Wasteland.tsx:307 | 141 тыс | 5 | 5 |
| Wasteland.tsx:209 | 69 тыс | 49 | 49 |
| Surface.tsx:80 | 66 тыс | 24 | 24 |
| School.tsx:282 (через Vault.tsx) | 65 тыс | 27 | 27 |
| Hills.tsx:406 (через Vault.tsx) | 25 тыс | 13 | 13 |
| Hills.tsx:407 | 22 тыс | 15 | 15 |
| Points.tsx:220 (через Vault.tsx) | 14 тыс | 20 | 20 |
| Wasteland.tsx:275 | 9 тыс | 3 | 3 |
| Wasteland.tsx:380 | 7 тыс | 3 | 3 |
| VaultGate.tsx:79 | 6 тыс | 1 | 1 |
| Wasteland.tsx:225 | 5 тыс | 9 | 9 |
| doors.tsx:29 (через Vault.tsx) | 3 тыс | 25 | 25 |
| Places.tsx:401 | 2 тыс | 2 | 2 |
| Wasteland.tsx:322 | 2 тыс | 10 | 10 |
| Wasteland.tsx:351 | 1 тыс | 1 | 1 |
| BottleTree.tsx:99 | 896 | 4 | 4 |
| UnionYard.tsx:67 (через Vault.tsx) | 800 | 2 | 2 |
| Places.tsx:247 | 780 | 65 | 65 |
| UnionElevator.tsx:165 | 576 | 6 | 6 |
| Fort.tsx:117 (через Vault.tsx) | 504 | 4 | 4 |
| UnionElevator.tsx:172 | 504 | 42 | 42 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Wasteland.tsx:160 | 96 | 234 тыс |
| Fort.tsx:128 (через Vault.tsx) | 82 | 314 тыс |
| Places.tsx:247 | 65 | 780 |
| Wasteland.tsx:209 | 49 | 69 тыс |
| UnionElevator.tsx:172 | 42 | 504 |
| Wasteland.tsx:195 | 34 | 180 тыс |
| School.tsx:282 (через Vault.tsx) | 27 | 65 тыс |
| doors.tsx:29 (через Vault.tsx) | 25 | 3 тыс |
| Surface.tsx:80 | 24 | 66 тыс |
| Points.tsx:220 (через Vault.tsx) | 20 | 14 тыс |
| Wasteland.tsx:281 | 18 | 216 |
| Hills.tsx:407 | 15 | 22 тыс |

## Гора Мусора (1330, 60)

Всего: **847 тыс треугольников**, **691 вызовов** отрисовки (+316 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Surface.tsx:80 | 318 тыс | 44 | 44 |
| Wasteland.tsx:160 | 288 тыс | 117 | 117 |
| Wasteland.tsx:195 | 125 тыс | 29 | 29 |
| Wasteland.tsx:209 | 53 тыс | 38 | 38 |
| Points.tsx:220 (через Vault.tsx) | 14 тыс | 19 | 19 |
| Wasteland.tsx:380 | 7 тыс | 3 | 3 |
| Places.tsx:148 | 6 тыс | 2 | 2 |
| Wasteland.tsx:275 | 6 тыс | 3 | 3 |
| River.tsx:63 | 5 тыс | 4 | 4 |
| Places.tsx:175 | 3 тыс | 8 | 8 |
| Wasteland.tsx:351 | 2 тыс | 2 | 2 |
| Wasteland.tsx:225 | 2 тыс | 4 | 4 |
| Places.tsx:173 | 2 тыс | 1 | 1 |
| Salvage.tsx:79 (через Vault.tsx) | 2 тыс | 6 | 6 |
| ZavtraCity.tsx:286 | 1 тыс | 10 | 10 |
| ZavtraCity.tsx:332 | 1 тыс | 1 | 1 |
| ZavtraCity.tsx:346 | 1 тыс | 1 | 1 |
| Plateau.tsx:416 (через Vault.tsx) | 1 тыс | 5 | 5 |
| ZavtraCity.tsx:423 | 960 | 1 | 1 |
| UnionYard.tsx:67 (через Vault.tsx) | 896 | 5 | 5 |
| ZavtraCity.tsx:376 | 648 | 1 | 1 |
| ZavtraCity.tsx:158 | 640 | 1 | 1 |
| ZavtraCity.tsx:474 | 594 | 1 | 1 |
| ZavtraCity.tsx:379 | 576 | 1 | 1 |
| ZavtraCity.tsx:427 | 576 | 1 | 1 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Wasteland.tsx:160 | 117 | 288 тыс |
| Surface.tsx:80 | 44 | 318 тыс |
| Places.tsx:201 | 44 | 528 |
| Places.tsx:200 | 41 | 492 |
| Wasteland.tsx:209 | 38 | 53 тыс |
| Places.tsx:202 | 38 | 456 |
| Wasteland.tsx:195 | 29 | 125 тыс |
| Places.tsx:205 | 22 | 264 |
| Places.tsx:206 | 22 | 264 |
| Points.tsx:220 (через Vault.tsx) | 19 | 14 тыс |
| ZavtraCity.tsx:434 | 18 | 216 |
| ZavtraCity.tsx:438 | 18 | 216 |

## Врата «Завтра» (1446, 350)

Всего: **607 тыс треугольников**, **497 вызовов** отрисовки (+216 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Wasteland.tsx:160 | 263 тыс | 108 | 108 |
| Wasteland.tsx:195 | 83 тыс | 27 | 27 |
| Wasteland.tsx:307 | 82 тыс | 3 | 3 |
| Wasteland.tsx:209 | 68 тыс | 41 | 41 |
| Surface.tsx:80 | 49 тыс | 35 | 35 |
| Points.tsx:220 (через Vault.tsx) | 14 тыс | 20 | 20 |
| Wasteland.tsx:275 | 12 тыс | 3 | 3 |
| Wasteland.tsx:380 | 9 тыс | 4 | 4 |
| Places.tsx:175 | 3 тыс | 9 | 9 |
| Wasteland.tsx:351 | 2 тыс | 2 | 2 |
| Places.tsx:173 | 2 тыс | 1 | 1 |
| Wasteland.tsx:225 | 2 тыс | 4 | 4 |
| Salvage.tsx:79 (через Vault.tsx) | 1 тыс | 5 | 5 |
| ZavtraCity.tsx:332 | 1 тыс | 1 | 1 |
| ZavtraCity.tsx:346 | 1 тыс | 1 | 1 |
| ZavtraCity.tsx:423 | 960 | 1 | 1 |
| MednogorskWorld.tsx:245 | 896 | 1 | 1 |
| Wasteland.tsx:322 | 860 | 5 | 5 |
| UnionYard.tsx:67 (через Vault.tsx) | 812 | 3 | 3 |
| ZavtraCity.tsx:197 | 748 | 1 | 1 |
| MednogorskWorld.tsx:247 | 720 | 1 | 1 |
| ZavtraCity.tsx:376 | 648 | 1 | 1 |
| ZavtraCity.tsx:158 | 640 | 1 | 1 |
| ZavtraCity.tsx:474 | 594 | 1 | 1 |
| ZavtraCity.tsx:379 | 576 | 1 | 1 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Wasteland.tsx:160 | 108 | 263 тыс |
| Wasteland.tsx:209 | 41 | 68 тыс |
| Surface.tsx:80 | 35 | 49 тыс |
| Places.tsx:200 | 32 | 384 |
| Wasteland.tsx:195 | 27 | 83 тыс |
| Points.tsx:220 (через Vault.tsx) | 20 | 14 тыс |
| ZavtraCity.tsx:434 | 18 | 216 |
| ZavtraCity.tsx:438 | 18 | 216 |
| Places.tsx:205 | 12 | 144 |
| Places.tsx:206 | 10 | 120 |
| Places.tsx:175 | 9 | 3 тыс |
| Places.tsx:202 | 6 | 72 |

## Медногорск (960, 40)

Всего: **1.44 млн треугольников**, **915 вызовов** отрисовки (+599 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Wasteland.tsx:160 | 373 тыс | 139 | 139 |
| Post3.tsx:227 (через Vault.tsx) | 315 тыс | 96 | 96 |
| Wasteland.tsx:195 | 209 тыс | 38 | 38 |
| Surface.tsx:655 (через Vault.tsx) | 97 тыс | 26 | 26 |
| Surface.tsx:80 | 96 тыс | 33 | 33 |
| Salvage.tsx:70 | 82 тыс | 3 | 3 |
| Wasteland.tsx:209 | 67 тыс | 51 | 51 |
| School.tsx:282 (через Vault.tsx) | 65 тыс | 27 | 27 |
| Hills.tsx:406 (через Vault.tsx) | 25 тыс | 13 | 13 |
| Hills.tsx:407 | 22 тыс | 15 | 15 |
| Wasteland.tsx:275 | 18 тыс | 3 | 3 |
| Points.tsx:220 (через Vault.tsx) | 14 тыс | 20 | 20 |
| Wasteland.tsx:380 | 11 тыс | 5 | 5 |
| UnionElevator.tsx:179 | 10 тыс | 25 | 25 |
| River.tsx:63 | 8 тыс | 3 | 3 |
| Places.tsx:122 | 6 тыс | 2 | 2 |
| Wasteland.tsx:225 | 5 тыс | 10 | 10 |
| Salvage.tsx:79 (через Vault.tsx) | 4 тыс | 21 | 21 |
| Wasteland.tsx:351 | 2 тыс | 2 | 2 |
| Places.tsx:209 | 2 тыс | 5 | 5 |
| Places.tsx:173 | 2 тыс | 1 | 1 |
| MednogorskWorld.tsx:245 | 896 | 1 | 1 |
| Izdelie.tsx:348 | 864 | 3 | 3 |
| UnionYard.tsx:67 (через Vault.tsx) | 800 | 2 | 2 |
| Izdelie.tsx:386 | 768 | 4 | 4 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Wasteland.tsx:160 | 139 | 373 тыс |
| Post3.tsx:227 (через Vault.tsx) | 96 | 315 тыс |
| Places.tsx:200 | 55 | 660 |
| Wasteland.tsx:209 | 51 | 67 тыс |
| UnionElevator.tsx:172 | 48 | 576 |
| Wasteland.tsx:195 | 38 | 209 тыс |
| Surface.tsx:80 | 33 | 96 тыс |
| School.tsx:282 (через Vault.tsx) | 27 | 65 тыс |
| Surface.tsx:655 (через Vault.tsx) | 26 | 97 тыс |
| UnionElevator.tsx:179 | 25 | 10 тыс |
| Places.tsx:202 | 23 | 276 |
| Salvage.tsx:79 (через Vault.tsx) | 21 | 4 тыс |

## Плато (2400, 0)

Всего: **779 тыс треугольников**, **354 вызовов** отрисовки (+230 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Surface.tsx:80 | 486 тыс | 72 | 72 |
| Plateau.tsx:405 (через PlateauKit.tsx) | 199 тыс | 150 | 150 |
| PlateauLife.tsx:81 | 54 тыс | 6 | 6 |
| Plateau.tsx:324 | 16 тыс | 2 | 2 |
| Plateau.tsx:225 | 15 тыс | 4 | 4 |
| Plateau.tsx:237 | 2 тыс | 2 | 2 |
| Plateau.tsx:238 | 2 тыс | 2 | 2 |
| PlateauLife.tsx:67 | 2 тыс | 22 | 22 |
| Plateau.tsx:228 | 1 тыс | 10 | 10 |
| Plateau.tsx:233 | 320 | 20 | 20 |
| Plateau.tsx:230 | 168 | 10 | 10 |
| Plateau.tsx:367 | 160 | 2 | 2 |
| Plateau.tsx:229 | 120 | 8 | 8 |
| Surface.tsx:152 | 68 | 34 | 34 |
| Plateau.tsx:240 | 64 | 2 | 2 |
| Plateau.tsx:365 | 48 | 4 | 4 |
| PlateauLife.tsx:82 | 48 | 2 | 2 |
| PlateauLife.tsx:83 | 4 | 2 | 2 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Plateau.tsx:405 (через PlateauKit.tsx) | 150 | 199 тыс |
| Surface.tsx:80 | 72 | 486 тыс |
| Surface.tsx:152 | 34 | 68 |
| PlateauLife.tsx:67 | 22 | 2 тыс |
| Plateau.tsx:233 | 20 | 320 |
| Plateau.tsx:228 | 10 | 1 тыс |
| Plateau.tsx:230 | 10 | 168 |
| Plateau.tsx:229 | 8 | 120 |
| PlateauLife.tsx:81 | 6 | 54 тыс |
| Plateau.tsx:225 | 4 | 15 тыс |
| Plateau.tsx:365 | 4 | 48 |
| Plateau.tsx:324 | 2 | 16 тыс |
