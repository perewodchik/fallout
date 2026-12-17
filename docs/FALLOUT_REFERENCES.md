# Карта отсылок на Fallout (для будущего переименования)

Этот файл собирает **все явные смысловые, лорные, сюжетные, архитектурные и механические параллели с серией Fallout**, которые сейчас носят оригинальные названия в **DUST BUDDIES**. Удобный реестр на случай, если владелец захочет переименовать, усилить оригинальность или наоборот вернуть отсылки.

## 1. Общие системы, предметы и термины
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Убежище 67** | **Vault 101** (убежище детства, смотритель, побег в прологе, никогда не должно открываться) | `packages/shared/src/world.ts`, `mission.ts`, `docs/locations/vault-67.md` |
| **«Купол-Строй»** | **Vault-Tec** (корпорация-строитель убежищ с жёлто-синей эстетикой и социальными опытами) | `packages/shared/src/mission.ts`, `apps/client/src/Surface.tsx`, `Radio.tsx` |
| **Браслет «Пульс-3»** | **Pip-Boy 3000** (наручный CRT-компьютер со СТАТ/ИНВЕНТАРЬ/ДАННЫЕ/радио + мод «Антенна Ока» ≈ ED-E *Enhanced Sensors*) | `apps/client/src/Bracelet.tsx`, `packages/shared/src/legends/mednogorsk.ts` |
| **ПРОФИЛЬ** (СИЛ/ВОС/ВЫН/ИНТ/ХАР/ЛОВ/УДЧ) | **S.P.E.C.I.A.L.** (7 базовых характеристик) | `packages/shared/src/profile.ts` |
| **Тест Г.О.С.Т.** | **G.O.A.T.** (экзамен в школе убежища для выбора 3 профильных навыков) | `packages/shared/src/gost.ts`, `show.ts` |
| **Прицел-Пульс (`Q`)** | **V.A.T.S.** (прицеливание по частям тела за ОД с процентами попадания) | `packages/shared/src/combat.ts`, `apps/server/src/WorldRoom.ts` |
| **Фигурки «Атомчик» (+1 к характеристике)** | **Vault-Tec Bobbleheads / Vault Boy** (коллекционные пупсы убежищ) | `packages/shared/src/vaults/vaultsData.ts` |
| **Крышки** | **Bottle Caps** (валюта пустоши) | `packages/shared/src/items.ts`, `economy.ts` |
| **Стимулятор / Рад-Щит / Рад-Вон / Ядер-Кола** | **Stimpak / Rad-X / RadAway / Nuka-Cola (Ice Cold)** | `packages/shared/src/items.ts`, `rad.ts`, `homes.ts` |
| **Гули-бродяги / Радтараканы** | **Feral Ghouls / Radroaches** | `packages/shared/src/combat.ts`, `show.ts` |
| **Силовая броня «Витязь» (Пост-14)** | **Power Armor (T-45d / T-51b)** + **Y-17 Trauma Override Harness / Mr. Gutsy** (пустая/автономная довоенная броня, 220 лет требующая пароль) | `packages/shared/src/legends/mednogorsk.ts`, `apps/client/src/MednogorskWorld.tsx` |
| **Кабриолет «Метеор-77» на атом-ячейке** | **Chryslus Highwayman / Corvega** (довоенный атомный ретрофутуристичный автомобиль) | `packages/shared/src/legends/show.ts`, `apps/client/src/LuckyShow.tsx` |
| **Великий Распад (23 октября 2077, 09:47)** | **The Great War (October 23, 2077, 9:47 AM)** — каноничная дата и минута падения бомб (везде: часы 9:47, эфир шоу, почтовый штемпель Нюры, Шпиль «Прогресса», пароли L05) | `routine.ts`, `show.ts`, `letters.ts`, `homes.ts`, `mednogorsk.ts`, `zavtra.ts` |
| **Радио «Волна Пустоши» / DJ Кривой Лёня** | **Galaxy News Radio / Three Dog / Mr. New Vegas** (реакции радиоведущего на поступки отряда) | `apps/client/src/Radio.tsx`, `legends/reactions.ts` |
| **Клод (андроид-напарник)** | **Codsworth / Nick Valentine** (довоенный робот-помощник) | `apps/server/src/Klod.ts`, `packages/shared/src/klod.ts` |

## 2. Локации и фракции Медной Долины
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Посёлок «Изделие» + «Изделие № 7»** | **Megaton (Мегатонна)** — город в воронке вокруг неразорвавшейся атомной бомбы с выбором «обезвредить / взорвать» | `packages/shared/src/legends/izdelie.ts`, `quests/l01.ts`, `apps/client/src/Izdelie.tsx` |
| **Сторожа Тишины / Свидетели Воронки / Мать Атома / Брат Фитиль** | **Церковь Детей Атома (Children of Atom)** + **Мистер Бёрк** (подстрекатель ко взрыву Мегатонны) | `izdelie.ts`, `L01.ts`, `homes.ts` |
| **Шериф Лаптев / Варвара Кнут / Ёлка и Аристарх Пыль** | **Лукас Симмс / Moriarty's Saloon / Craterside Supply (Мойра Браун)** | `izdelie.ts`, `homes.ts` |
| **Орден Стального Купола / Командор Ворон** | **Братство Стали (Brotherhood of Steel)** — закрытый технологический орден, изымающий и опечатывающий довоенные технологии (в L03, L04, L06) | `case.ts`, `letters.ts`, `growth.ts` |
| **Солнечные Холмы / Заправка «Атом-Ойл»** | **Springvale / Sanctuary Hills** и **Red Rocket Truck Stop** (база игрока у дороги) | `surface.ts`, `building.ts` |
| **Дирижабль «Буревестник»** | **Prydwen (Придвен)** (рухнувший дирижабль) | `places.ts`, `Places.tsx` |
| **Павильон «Медь-ТВ» / Лев Улыбин / зал манекенов** | Замершие довоенные промо-шоу с роботами-ведущими (**General Atomics Galleria / Whitespring**) | `show.ts`, `Show.ts`, `LuckyShow.tsx` |
| **Семенной «Ковчег» и Бабка Зоя (гуль 247 лет)** | **Vault 22** (подземный банк растений) + **Oasis / Harold** (возрождение зелени) | `growth.ts`, `CourtMailArk.ts`, `QuestsP46.tsx` |
| **Почта Пустоши / Нюра «Марка» / мёртвый курьер Сыч (L09)** | **Курьер (Courier)** из *Fallout: New Vegas* + механика **фракционной маскировки (Faction Disguises)** на базе «Колесо» | `letters.ts`, `mednogorsk.ts`, `homes.ts` |
| **Робот-учитель Алтын (перфокарты личности, L08)** | **Miss Edna** (Diamond City) + сменные модули личности роботов (**Yes Man / FISTO / Sink** из *FNV: Old World Blues*) | `mednogorsk.ts`, `MednogorskWorld.tsx` |
| **Радиотелескоп «Око» (91,7 МГц) и вышка «Волна» (L02, L10)** | **Distress Signals / Mothership Zeta** + **Galaxy News Radio / Radio Freedom** + финальные **эпилог-слайды** | `mednogorsk.ts`, `MednogorskQuests.ts`, `MednogorskWorld.tsx` |
| **Монорельс «Стрела» (L07)** | **NCR Monorail (Маккарран — Стрип)**, квест *I Put a Spell on You* | `mednogorsk.ts`, `MednogorskWorld.tsx` |

## 3. Союз Южных Общин и Пост «Элеватор» (`П15–П17`, `R01–R07`)
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Союз Южных Общин (СЮО)** | **НКР (NCR — New California Republic)** — демократическая республика с юга: выборы, налоги, бюрократия («три печати»), армия срочников, расширение ради воды | `packages/shared/src/legends/union.ts`, `apps/server/src/legends/Union.ts`, `docs/locations/elevator.md` |
| **Основательница Аня Зотова («Мать Хартии»)** | **Президент Танди (Tandi)** — основательница республики, чей портрет напечатан на купюрах | `union.ts`, `tapes.ts` |
| **Облигации Союза (`union_bond`) vs Крышки, золотой запас Шпака (R02)** | **Доллары НКР vs Крышки (*FNV*)** — бумажная валюта с плавающим курсом и уязвимым золотым запасом | `union.ts`, `Union.ts`, `UnionElevator.tsx` |
| **Пост № 3 «Элеватор» (КПП, беженцы, проверка пропусков R06)** | **Mojave Outpost (Аванпост Мохаве)** и КПП Стрипа (*FNV*) | `union.ts`, `UnionElevator.tsx` |
| **Степные ходоки и Полынь** | **Рейнджеры НКР (NCR Rangers)** и **шеф Хэнлон (Chief Hanlon)** | `union.ts`, `Union.ts` |
| **Комиссар Бравина vs Капитан Гуменюк** | **Посол Крокер / президент Кимбол vs генерал Ли Оливер / полковник Мур** (*FNV*) | `union.ts`, `Union.ts` |
| **Водохранилище «Ясное» и Водный договор (R07)** | **Дамба Гувера (Hoover Dam, *FNV*)** + **Проект «Чистота» (*Fallout 3*)** | `union.ts`, `Union.ts` |
| **Ошибка с расстрелом каравана и дезертир Юрко (R03)** | **Резня в Биттер-Спрингс (Bitter Springs, *FNV*)** | `union.ts`, `Union.ts` |
| **Переселенцы Гречко и спор за межу (R04)** | **Фермы издольщиков НКР (NCR Sharecropper Farms)** и конфликт с Вестсайдом (*FNV*) | `union.ts`, `Union.ts` |

## 4. Город-казино «Прогресс» на Восточном плато (`П18–П23`, `Z01–Z14`)
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Город «Прогресс» / Проспект Республик / рамка входа (2000 крышек)** | **New Vegas & The Strip (*FNV*)** (сияющий неоновый оазис, проверка 2 000 крышек и поддельный пропуск у ворот) | `zavtra.ts`, `Zavtra.ts`, `ZavtraCity.tsx` |
| **Сто первый километр / клиника Ады Кесс / Лёха «Гвоздь»** | **Freeside (Фрисайд)**, **Followers of the Apocalypse (Старый мормонский форт)** и **The Kings** | `zavtra.ts`, `Zavtra.ts` |
| **Шпиль Прогресса (60 этажей, «Орбита», квартира 58, шар 09:47)** | **Lucky 38 (Лаки 38, *FNV*)** — башня-игла, коктейль-лаунж, закрытый 220 лет пентхаус | `zavtra.ts`, `ZavtraCity.tsx` |
| **Директор (ЭВМ «Распорядитель» / Аркадий Лучинский)** | **Mr. House (Мистер Хаус, *FNV*)** — гений-визионер в башне с хрупкой реальностью в закрытом отсеке | `zavtra.ts`, `Zavtra.ts` |
| **Постовые ПС-4, Гвардейцы Шпиля и 300 спящих роботов в депо** | **Securitrons (Секьюритроны)** и спящая армия в форте (*FNV*) | `zavtra.ts`, `Zavtra.ts` |
| **Гид-7 (левитирующий робот-шар, путь независимого финала)** | **Yes Man (Йес-Мен) + ED-E / Victor (*FNV*)** | `zavtra.ts`, `Zavtra.ts`, `ZavtraCity.tsx` |
| **4 казино: «Космос» (Синдикат «Сияние»/Скарлетт), «Аврора» (Эраст), «Колесо Обозрения» (Баргузины), «Автоматика» (Оружейная палата / Железный ринг)** | **The Tops (Бенни), Ultra-Luxe, Gomorrah / Atomic Wrangler, Gun Runners / Silver Rush / The Thorn** + механика срыва банка и бана в казино (*FNV*) | `casino.ts`, `zavtra.ts`, `ZavtraCity.tsx` |
| **Ограбление топливного бака ракеты «Космос» (Z11, вес золота)** | ***FNV: Dead Money* — ограбление хранилища Сьерра-Мадре** (дилемма веса золотых слитков) | `zavtra.ts`, `Zavtra.ts` |
| **Финал Z14 «Торжественное открытие» (6 концовок + «Солнце-1»)** | **Битва за дамбу Гувера (*FNV*)**: House / Yes Man / NCR / Independent / Power Grid | `zavtra.ts`, `Zavtra.ts` |

## 5. Новые убежища (`В0–В4`, `docs/vaults/`)
| Текущее название в игре | Явная отсылка / оригинал Fallout | Где в коде / доках |
|---|---|---|
| **Убежище 156 «Тихий Эфир»** | **Vault 101 (*Fallout 3*)** — девиз «Под куполом родились…», тайный ход смотрителя, дочь смотрителя Ксения ≈ Амата, задиры Пестовы ≈ Туннельные Змеи, подкрученный школьный тест | `packages/shared/src/vaults/vaultsData.ts`, `VaultsController.ts`, `VaultsExtra.tsx` |
| **Убежище 174 «Долгий Счёт»** | **Vault 13 (*Fallout 1*) + Control Vault** — поломка «фильтра-сердца» (≈ Water Chip), первый «ходок» Ефим Лунёв и его изгнание со словами «Ты принёс наружу в себе» (≈ финал Fallout 1) | `vaultsData.ts`, `VaultsController.ts`, `VaultsExtra.tsx` |
| **Убежище 189 «Чёт-Нечет»** | **Vault 21 (*FNV*)** — все споры решаются азартными играми и жребием (Автомат Судьбы), верхний ярус переделан в гостиницу, нижний **залит бетоном** | `vaultsData.ts`, `VaultsController.ts`, `VaultsExtra.tsx` |
| **Убежище 163 «Сладкий Сон»** | **Vault 112 — Tranquility Lane (*Fallout 3*)** — жители в капсулах сна, идиллическая пастельная симуляция «слайд-плёнка», садист-учёный профессор Кречет (≈ д-р Станислав Браун), тайный выход «Закрытие смены» (≈ Fail-safe) | `vaultsData.ts`, `VaultsController.ts`, `VaultsExtra.tsx` |
