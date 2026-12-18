# Что рисуется в кадре

Сцена клиента без браузера; в круге тумана 520 м, мелочь вдали отсечена как в cull.ts. Направление взгляда не учтено — кадр примерно треть этого. Обновить: `npm run check:perf`.

## точка (2400, 200)

Всего: **1.22 млн треугольников**, **727 вызовов** отрисовки (+405 в тени солнца, если тень у всех).

| Компонент | Треугольники | Вызовы | Сеток |
|---|---:|---:|---:|
| Plateau.tsx:558 | 457 тыс | 69 | 69 |
| Plateau.tsx:643 (через PlateauKit.tsx) | 454 тыс | 290 | 290 |
| SlumStreet.tsx:166 | 126 тыс | 4 | 4 |
| Surface.tsx:80 | 56 тыс | 44 | 44 |
| PlateauLife.tsx:81 | 49 тыс | 4 | 4 |
| Plateau.tsx:545 | 37 тыс | 2 | 2 |
| SlumStreet.tsx:155 | 16 тыс | 2 | 2 |
| Plateau.tsx:444 | 15 тыс | 4 | 4 |
| Plateau.tsx:575 | 3 тыс | 8 | 8 |
| Plateau.tsx:456 | 2 тыс | 2 | 2 |
| Plateau.tsx:457 | 2 тыс | 2 | 2 |
| Plateau.tsx:447 | 1 тыс | 10 | 10 |
| PlateauLife.tsx:67 | 864 | 12 | 12 |
| Plateau.tsx:572 | 448 | 8 | 8 |
| Plateau.tsx:573 | 448 | 8 | 8 |
| Plateau.tsx:445 | 432 | 36 | 36 |
| Plateau.tsx:452 | 256 | 16 | 16 |
| Plateau.tsx:449 | 168 | 10 | 10 |
| Plateau.tsx:588 | 160 | 2 | 2 |
| Surface.tsx:141 | 156 | 78 | 78 |
| Surface.tsx:142 | 156 | 78 | 78 |
| Plateau.tsx:578 | 128 | 8 | 8 |
| Plateau.tsx:448 | 120 | 8 | 8 |
| Plateau.tsx:576 | 96 | 8 | 8 |
| SlumStreet.tsx:131 | 96 | 4 | 4 |

Больше всего вызовов:

| Компонент | Вызовы | Треугольники |
|---|---:|---:|
| Plateau.tsx:643 (через PlateauKit.tsx) | 290 | 454 тыс |
| Surface.tsx:141 | 78 | 156 |
| Surface.tsx:142 | 78 | 156 |
| Plateau.tsx:558 | 69 | 457 тыс |
| Surface.tsx:80 | 44 | 56 тыс |
| Plateau.tsx:445 | 36 | 432 |
| Plateau.tsx:452 | 16 | 256 |
| PlateauLife.tsx:67 | 12 | 864 |
| Plateau.tsx:447 | 10 | 1 тыс |
| Plateau.tsx:449 | 10 | 168 |
| Plateau.tsx:575 | 8 | 3 тыс |
| Plateau.tsx:572 | 8 | 448 |
