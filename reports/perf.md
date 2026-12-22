# Что рисуется в кадре

Сцена клиента без браузера; в круге тумана 520 м, мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: `npm run check:perf`.

## точка (2400, 150)

Всего: **1.63 млн треугольников**, **1000 вызовов** отрисовки (+628 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Plateau.tsx:633 | 661 тыс | 84 | 84 |
| Plateau.tsx:718 (через PlateauKit.tsx) | 373 тыс | 350 | 350 |
| SlumStreet.tsx:168 | 206 тыс | 4 | 4 |
| SlumStreet.tsx:179 | 106 тыс | 12 | 12 |
| Surface.tsx:83 | 97 тыс | 56 | 56 |
| cars.tsx:251 | 60 тыс | 14 | 14 |
| PlateauLife.tsx:83 | 54 тыс | 6 | 6 |
| Plateau.tsx:620 | 30 тыс | 2 | 2 |
| Plateau.tsx:519 | 15 тыс | 4 | 4 |
| SlumStreet.tsx:157 | 11 тыс | 2 | 2 |
| Plateau.tsx:650 | 3 тыс | 8 | 8 |
| Plateau.tsx:531 | 2 тыс | 2 | 2 |
| Plateau.tsx:532 | 2 тыс | 2 | 2 |
| Plateau.tsx:522 | 1 тыс | 10 | 10 |
| PlateauLife.tsx:68 | 864 | 12 | 12 |
| Plateau.tsx:647 | 448 | 8 | 8 |
| Plateau.tsx:648 | 448 | 8 | 8 |
| Plateau.tsx:520 | 432 | 36 | 36 |
| ExpoGate.tsx:26 (через PlateauKit.tsx) | 288 | 14 | 14 |
| Plateau.tsx:527 | 256 | 16 | 16 |
| SlumStreet.tsx:131 | 240 | 10 | 10 |
| PlateauLife.tsx:126 | 196 | 98 | 98 |
| Surface.tsx:144 | 176 | 88 | 88 |
| Surface.tsx:145 | 176 | 88 | 88 |
| Plateau.tsx:523 | 168 | 10 | 10 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Plateau.tsx:718 (через PlateauKit.tsx) | 350 | 373 тыс |
| PlateauLife.tsx:126 | 98 | 196 |
| Surface.tsx:144 | 88 | 176 |
| Surface.tsx:145 | 88 | 176 |
| Plateau.tsx:633 | 84 | 661 тыс |
| Surface.tsx:83 | 56 | 97 тыс |
| Plateau.tsx:520 | 36 | 432 |
| PlateauLife.tsx:69 | 18 | 36 |
| Plateau.tsx:527 | 16 | 256 |
| cars.tsx:251 | 14 | 60 тыс |
| ExpoGate.tsx:26 (через PlateauKit.tsx) | 14 | 288 |
| SlumStreet.tsx:179 | 12 | 106 тыс |
