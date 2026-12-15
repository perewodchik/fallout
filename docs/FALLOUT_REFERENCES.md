# Карта отсылок на Fallout (для будущего переименования)

Этот файл собирает все явные смысловые, лорные, сюжетные и механические параллели с серией Fallout, которые сейчас носят оригинальные названия в **DUST BUDDIES**. Используется как справочник, если/когда владелец решит вернуть каноничные или новые имена.

## Общие системы и термины
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Убежище 67** | **Vault 101** (убежище детства, смотритель, побег в прологе, никогда не должно открываться) | `packages/shared/src/world.ts`, `mission.ts`, `docs/locations/vault-67.md` |
| **«Купол-Строй»** | **Vault-Tec** (корпорация-строитель убежищ с жёлто-синей эстетикой и экспериментами) | `packages/shared/src/mission.ts`, `apps/client/src/Surface.tsx`, `Radio.tsx` |
| **Браслет «Пульс-3»** | **Pip-Boy 3000** (наручный CRT-компьютер со СТАТ/ИНВЕНТАРЬ/ДАННЫЕ/радио) | `apps/client/src/Bracelet.tsx` |
| **ПРОФИЛЬ** (СИЛ/ВОС/ВЫН/ИНТ/ХАР/ЛОВ/УДЧ) | **S.P.E.C.I.A.L.** (7 базовых характеристик) | `packages/shared/src/profile.ts` |
| **Тест Г.О.С.Т.** | **G.O.A.T.** (экзамен в школе убежища для выбора 3 профильных навыков) | `packages/shared/src/gost.ts` |
| **Прицел-Пульс (`Q`)** | **V.A.T.S.** (прицеливание по частям тела за ОД с процентами попадания) | `packages/shared/src/combat.ts`, `apps/server/src/WorldRoom.ts` |
| **Крышки** | **Bottle Caps** (валюта пустоши) | `packages/shared/src/items.ts`, `economy.ts` |
| **Стимулятор / Рад-Щит / Рад-Вон** | **Stimpak / Rad-X / RadAway** | `packages/shared/src/items.ts`, `rad.ts` |
| **Гули-бродяги** | **Feral Ghouls** | `packages/shared/src/combat.ts` |
| **Силовая броня «Витязь»** | **Power Armor (T-45 / T-51)** | `docs/missions/l05-last-patrol.md`, `packages/shared/src/legends/patrol.ts` |
| **Великий Распад (23 октября 2077, 9:47)** | **The Great War (October 23, 2077, 9:47 AM)** | `docs/lore/before-the-fall.md`, `packages/shared/src/routine.ts` |
| **Радио «Волна Пустоши» / DJ Кривой Лёня** | **Galaxy News Radio / Three Dog** (новости о поступках игрока под свинг) | `apps/client/src/Radio.tsx` |
| **Клод (андроид-напарник)** | **Codsworth / Nick Valentine** (довоенный робот-помощник) | `apps/server/src/Klod.ts`, `packages/shared/src/klod.ts` |

## Локации и фракции
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Посёлок «Изделие»** | **Megaton (Мегатонна)** — город в воронке вокруг неразорвавшейся бомбы, с шерифом, баром, культом и выбором «обезвредить / взорвать» | `packages/shared/src/legends/izdelie.ts`, `apps/client/src/Izdelie.tsx`, `docs/locations/izdelie.md` |
| **«Изделие № 7»** | **Атомная бомба в центре Мегатонны** | `packages/shared/src/legends/quests/l01.ts`, `apps/client/src/Izdelie.tsx` |
| **Сторожа Тишины / Свидетели Воронки / Мать Атома / Брат Фитиль** | **Церковь Детей Атома (Children of Atom)** + **Мистер Бёрк** (подстрекатель ко взрыву Мегатонны) | `packages/shared/src/legends/izdelie.ts`, `apps/server/src/legends/L01.ts` |
| **Шериф Лаптев** | **Шериф Лукас Симмс** (шериф Мегатонны) | `packages/shared/src/legends/izdelie.ts` |
| **Бар «Последний звонок» / Варвара Кнут** | **Moriarty's Saloon** | `packages/shared/src/legends/izdelie.ts` |
| **Мастерская Ёлки / Аристарх Пыль** | **Craterside Supply (Мойра Браун)** | `packages/shared/src/legends/izdelie.ts` |
| **Солнечные Холмы** | **Springvale / Sanctuary Hills** (разрушенный пригород у выхода из стартового убежища) | `packages/shared/src/surface.ts` |
| **Заправка «Атом-Ойл»** | **Red Rocket Truck Stop** (база игрока у дороги) | `packages/shared/src/surface.ts`, `building.ts` |
| **Дирижабль «Буревестник»** | **Prydwen (Придвен)** (рухнувший дирижабль) | `packages/shared/src/places.ts`, `apps/client/src/Places.tsx` |
| **Союз Южных Общин / Пост «Элеватор» / Облигации** | **НКР (NCR — New California Republic)**, **Mojave Outpost**, **NCR Dollars** (демократическая республика с юга, армия, выборы, бумажные деньги, призыв, спор за воду/энергию) | `docs/locations/elevator.md`, `docs/content/union-characters.md` |
| **Город-казино «Завтра» (Восточное плато)** | **New Vegas Strip (Нью-Вегас)** — огороженный город огней, казино-семьи, роботы-секьюритроны, трущоба «Сто первый километр» ≈ **Freeside (Фрисайд)** | `docs/locations/zavtra.md`, `docs/content/zavtra-characters.md` |
| **Шпиль / Директор / квартира 58** | **Lucky 38 / Mr. House (Мистер Хаус)** — бессмертный создатель города в башне, 200 лет управляющий роботами | `docs/locations/zavtra.md`, `docs/missions/z14-grand-opening.md` |
| **Гвардия Выставки (роботы на одном колесе / в мундире) и Гид-7** | **Securitrons (Секьюритроны)** и **Yes Man / Victor** | `docs/locations/zavtra.md` |
| **Казино «Космос», «Аврора», «Колесо Обозрения», «Автоматика»** | **The Tops, Gomorrah, Ultra-Luxe, Atomic Wrangler** | `docs/locations/zavtra.md`, `docs/systems/casino-games.md` |
| **Монорельс «Стрела»** | **NCR Monorail (Монорельс Маккарран — Стрип)** | `docs/missions/l07-monorail-strela.md` |
| **Семенной «Ковчег» (под Сухим Ключом)** | **Vault 22 / Oasis** (подземный банк растений и возрождение зелени) | `docs/missions/l06-seed-ark.md` |

## Новые убежища (`docs/vaults/`)
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Убежище 156 «Тихий Эфир»** | Социальный эксперимент с информационной изоляцией / закрытым радиовещанием (отголосок **Vault 101** + **Vault 81**) | `docs/vaults/vault-156.md`, `packages/shared/src/vaults/v156.ts` |
| **Убежище 174 «Долгий Счёт»** | **Vault 11** (убежище, где жители вынуждены регулярно «жертвовать» / изгонять одного человека ради выживания остальных, с тайной в конце) | `docs/vaults/vault-174.md`, `packages/shared/src/vaults/v174.ts` |
| **Убежище 163 «Сладкий Сон»** | **Vault 112 — Tranquility Lane** (виртуальная реальность в капсулах сна под управлением безумного администратора, идиллический мир прошлого и реальные руины с роботами-няньками) | `docs/vaults/vault-163.md`, `docs/vaults/vault-163-dream.md`, `packages/shared/src/vaults/v163.ts` |
| **Убежище 189 «Чёт-Нечет»** | **Vault 21** (убежище азартных игр, где все споры и судьбы решает жребий/рулетка, бетонированный нижний ярус и гостиница) | `docs/vaults/vault-189.md`, `packages/shared/src/vaults/v189.ts` |
