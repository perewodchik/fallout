// Система «Заслуги» (44 ачивки по 6 группам) и «Находки» (8 новых наборов + интеграция с плёнками и «Атомчиками»).
// Документ: docs/systems/achievements-collections.md
import { STATION, bySt } from './anchors.ts';
import { PLATEAU_X0 } from './legends/plateau.ts';
import { IZDELIE } from './legends/izdelie.ts';
import { SCHOOL } from './legends/school.ts';
import { VOLNA } from './legends/volna.ts';

export type AchGroup = 'duo' | 'shame' | 'v156' | 'progress' | 'wasteland' | 'collections';

export interface AchGroupDef {
  id: AchGroup;
  name: string;
  short: string;
  sub: string;
  shame?: boolean;
}

export const ACH_GROUPS: AchGroupDef[] = [
  { id: 'duo', name: 'Дуэт и банда', short: 'ДУЭТ', sub: 'Все заслуги — бандовые, засчитываются всем рядом' },
  { id: 'shame', name: 'Доска позора', short: 'ПОЗОР', sub: 'Шуточные титулы, видны только после получения', shame: true },
  { id: 'v156', name: 'Убежище 156 «Тихий Эфир»', short: 'УБ. 156', sub: 'Тайный люк, эфир и исход совета' },
  { id: 'progress', name: 'Город «Прогресс»', short: 'ПРОГРЕСС', sub: 'Выставка-2077, казино и Сто первый' },
  { id: 'wasteland', name: 'Пустошь', short: 'ПУСТОШЬ', sub: 'Дороги долины, река и ночные вылазки' },
  { id: 'collections', name: 'Находки', short: 'НАХОДКИ', sub: 'Мета-заслуги за коллекции долины' },
];

export interface AchReward {
  title?: string;
  patch?: string;
  emote?: string;
  trophy?: string;
  xp?: number;
  perk?: string;
}

export interface AchVariant {
  id: string;
  name: string;
  desc: string;
  title: string;
}

export interface AchievementDef {
  num: number;
  id: string;
  name: string;
  desc: string;
  group: AchGroup;
  duo?: boolean;
  hidden?: boolean;
  shame?: boolean;
  joke?: boolean;
  goal?: number;
  reward: AchReward;
  /** Короткая реплика браслета «Пульс-3» */
  line: string;
  /** Подварианты (для №24 «Три исхода совета» и №36 «Открытие») */
  variants?: AchVariant[];
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // ——— Дуэт (1–10, все бандовые) ———
  {
    num: 1, id: 'potato_sack', name: 'Мешок картошки',
    desc: 'Пронести напарника на плече 100 м за один раз.',
    group: 'duo', duo: true, goal: 100,
    reward: { emote: 'Похлопать по спине' },
    line: 'Спина цела, напарник доехал. Засчитано!',
  },
  {
    num: 2, id: 'homing_pigeon', name: 'Почтовый голубь',
    desc: '10 раз перебросить друга через забор или на крышу.',
    group: 'duo', duo: true, goal: 10,
    reward: { title: 'Голубятник' },
    line: 'Лётная школа имени вашего плеча открыта.',
  },
  {
    num: 3, id: 'friend_ladder', name: 'Лестница из друзей',
    desc: 'Подсадить напарника на уступ, где лежит коллекционная находка.',
    group: 'duo', duo: true,
    reward: { patch: 'Ступенька' },
    line: 'Одна голова хорошо, а две — на полтора метра выше.',
  },
  {
    num: 4, id: 'medic_of_year', name: 'Санитар года',
    desc: 'Поднять напарника из нокдауна 25 раз.',
    group: 'duo', duo: true, goal: 25,
    reward: { title: 'Санитар', xp: 100 },
    line: 'Двадцать пять подъёмов! Можно выписывать диплом фельдшера.',
  },
  {
    num: 5, id: 'back_to_back', name: 'Спина к спине',
    desc: 'Выиграть бой, когда у обоих меньше 10% здоровья.',
    group: 'duo', duo: true,
    reward: { patch: 'Два сердца', xp: 150 },
    line: 'На честном слове и одном перевязочном пакете.',
  },
  {
    num: 6, id: 'no_scratch', name: 'Ни царапины',
    desc: 'Пройти задание, ни разу никому не упав.',
    group: 'duo', duo: true,
    reward: { xp: 200 },
    line: 'Чистая работа: даже бинты не распечатали.',
  },
  {
    num: 7, id: 'two_handles', name: 'Две ручки',
    desc: 'С первой попытки выполнить одновременные действия на двоих (рычаг и панель в M00, архив и кнопка в Убежище 156).',
    group: 'duo', duo: true,
    reward: { trophy: 'Сломанный секундомер' },
    line: 'Синхронность как у часов на вокзале.',
  },
  {
    num: 8, id: 'navigator', name: 'Штурман',
    desc: 'Пассажир убивает 20 врагов из машины, пока водитель ведёт без аварий.',
    group: 'duo', duo: true, goal: 20,
    reward: { emote: 'Показать дорогу' },
    line: 'Ни одного помятого крыла и двадцать точных выстрелов.',
  },
  {
    num: 9, id: 'dangerous_pair', name: 'Опасная пара',
    desc: '10 убийств приёмом «один держит, второй стреляет».',
    group: 'duo', duo: true, goal: 10,
    reward: { patch: 'Подпорка' },
    line: 'Командная связка отточена до блеска.',
  },
  {
    num: 10, id: 'full_gang', name: 'Вся банда в сборе',
    desc: '4 игрока в одной локации завершают задание.',
    group: 'duo', duo: true,
    reward: { perk: 'Золотая бахрома на флаге банды', trophy: 'Знамя с золотой бахромой' },
    line: 'Полный состав — и полный порядок.',
  },

  // ——— Доска позора (11–18, скрытые, шуточные; награда — только титул) ———
  {
    num: 11, id: 'self_sapper', name: 'Сам себе сапёр',
    desc: 'Погибнуть от своей гранаты 3 раза.',
    group: 'shame', hidden: true, shame: true, joke: true, goal: 3,
    reward: { title: 'Сапёр-самоучка' },
    line: 'Чеку выдёргивают ДО броска, а бросают ОТ себя.',
  },
  {
    num: 12, id: 'friendly_fire', name: 'Дружеский огонь',
    desc: 'За один бой нанести напарнику больше урона, чем врагам.',
    group: 'shame', hidden: true, shame: true, joke: true,
    reward: { title: 'Косой' },
    line: 'С таким прикрытием враги могут просто посидеть в сторонке.',
  },
  {
    num: 13, id: 'roller_driver', name: 'Водитель катка',
    desc: 'Сбить напарника машиной 5 раз.',
    group: 'shame', hidden: true, shame: true, joke: true, goal: 5,
    reward: { title: 'Каток' },
    line: 'Клод записал это в блокнот. Пешеход — не кегля!',
  },
  {
    num: 14, id: 'ragdoll_fan', name: 'Обмякший',
    desc: '5 минут в сумме добровольного рэгдолла (Ctrl+K) при свидетелях.',
    group: 'shame', hidden: true, shame: true, joke: true, goal: 300,
    reward: { title: 'Тряпочка' },
    line: 'Гравитация победила по очкам.',
  },
  {
    num: 15, id: 'fountain_swim', name: 'Купание в фонтане',
    desc: 'Бросить друга в фонтан «Дружба Республик» и получить штраф «Метёлки».',
    group: 'shame', hidden: true, shame: true, joke: true,
    reward: { title: 'Хулиган Выставки' },
    line: 'Вода освежает, штраф отрезвляет.',
  },
  {
    num: 16, id: 'all_on_red', name: 'Всё на красное',
    desc: 'Проиграть в «Прогрессе» все крышки за одну ночь.',
    group: 'shame', hidden: true, shame: true, joke: true,
    reward: { title: 'Банкрот' },
    line: 'Карманы пусты, зато звёзды над Выставкой бесплатные.',
  },
  {
    num: 17, id: 'nine_lives', name: 'Девять жизней',
    desc: '9 падений с высоты больше 4 м за сессию.',
    group: 'shame', hidden: true, shame: true, joke: true, goal: 9,
    reward: { title: 'Кот' },
    line: 'Сапоги крепкие, колени жалуются.',
  },
  {
    num: 18, id: 'lost_cargo', name: 'Гонец без письма',
    desc: '3 раза потерять груз доставки с Доски заказов.',
    group: 'shame', hidden: true, shame: true, joke: true, goal: 3,
    reward: { title: 'Растеряша' },
    line: 'Почта Пустоши просит больше так не шутить.',
  },

  // ——— Убежище 156 «Тихий Эфир» (19–24) ———
  {
    num: 19, id: 'ravine_voices', name: 'Голоса из оврага',
    desc: 'Найти люк с перископом без подсказки Деда Митрича.',
    group: 'v156',
    reward: { patch: 'Наушники Атомчика', xp: 100 },
    line: 'Собственный слух лучше любых сплетен.',
  },
  {
    num: 20, id: 'on_air', name: 'В эфире!',
    desc: 'В «Вечере новостей» подменить бобину, не попавшись Юре.',
    group: 'v156',
    reward: { patch: 'Микрофон', perk: 'DJ Лёня называет банду по имени в эфире' },
    line: 'Чистая подмена! Весь купол услышал правду.',
  },
  {
    num: 21, id: 'names_on_board', name: 'Имена на доске',
    desc: 'Вписать трёх разведчиков 2237 года на Доску почёта.',
    group: 'v156',
    reward: { title: 'Летописец' },
    line: 'Лапина, Ветров и Гаранин вернулись на стену памяти.',
  },
  {
    num: 22, id: 'no_snitch', name: 'Ни одного доноса',
    desc: 'Пройти Убежище 156 так, чтобы в ящике «Сигнал смотрителю» не было записки про банду.',
    group: 'v156',
    reward: { emote: 'Палец к губам' },
    line: 'Ящик доносов пуст — жильцы на вашей стороне.',
  },
  {
    num: 23, id: 'pie_and_truth', name: 'Пирог и правда',
    desc: 'Выполнить «Кофе для Тамары» и «Живая земля» до совета.',
    group: 'v156',
    reward: { trophy: 'Пирог Купольный' },
    line: 'На запах пирога и правды сбежался весь атриум.',
  },
  {
    num: 24, id: 'v156_council_outcomes', name: 'Три исхода совета',
    desc: 'Решить судьбу ворот Убежища 156 на совете (скрытые исходы).',
    group: 'v156', hidden: true, goal: 1,
    reward: { title: 'Сквозняк' },
    line: 'Совет вынес решение — Убежище 156 уже не будет прежним.',
    variants: [
      { id: 'open', name: 'Сквозняк', desc: 'Открыть ворота Убежища 156 наружу.', title: 'Сквозняк' },
      { id: 'ksenia', name: 'Смена караула', desc: 'Передать управление совету с Ксенией во главе.', title: 'Смена караула' },
      { id: 'secret', name: 'Торговец у люка', desc: 'Сохранить тайну и наладить обмен через люк.', title: 'Торговец у люка' },
    ],
  },

  // ——— Город «Прогресс» (25–36) ———
  {
    num: 25, id: 'stowaway', name: 'Безбилетник',
    desc: 'Трижды войти в «Прогресс» без билета, каждый раз новым способом из Z01.',
    group: 'progress', goal: 3,
    reward: { title: 'Заяц' },
    line: 'Турникеты Выставки вам явно не указ.',
  },
  {
    num: 26, id: 'lap_of_honor', name: 'Круг почёта',
    desc: 'Проехать полный круг на крыше трамвайчика без падения.',
    group: 'progress', duo: true,
    reward: { emote: 'Руки в стороны' },
    line: 'Ветер в лицо, Проспект внизу — билет не спрашивали.',
  },
  {
    num: 27, id: 'high_climber', name: 'Высотник',
    desc: 'Подняться на Шпиль снаружи по монтажным кронштейнам.',
    group: 'progress',
    reward: { title: 'Верхолаз', xp: 200 },
    line: 'Вид со Шпиля стоит дрожащих коленок.',
  },
  {
    num: 28, id: 'wheel_night', name: 'Наверху и без денег',
    desc: 'Оказаться в верхней кабинке Колеса обозрения, когда его остановили на ночь.',
    group: 'progress', joke: true,
    reward: { title: 'Должник с видом' },
    line: 'Зато звёзды видно лучше, чем из люкса.',
  },
  {
    num: 29, id: 'intermission', name: 'Антракт',
    desc: 'Один в «Живых картинах» на сцене «Авроры», второй тем временем чистит гримёрки.',
    group: 'progress', duo: true,
    reward: { emote: 'Поклон' },
    line: 'Публика аплодирует, реквизит переехал в ваш рюкзак.',
  },
  {
    num: 30, id: 'bring_your_own', name: 'Со своим',
    desc: 'Пронести оружие через рамку досмотра Выставки незамеченным.',
    group: 'progress',
    reward: { patch: 'Латунный номерок' },
    line: 'Рамка промолчала, а у вас всё при себе.',
  },
  {
    num: 31, id: 'beer_festival', name: 'Пивной праздник',
    desc: 'Сломать «Пивной автомат» — бесплатное пиво всему проспекту.',
    group: 'progress',
    reward: { title: 'Народный герой' },
    line: 'Проспект пьёт за ваше здоровье!',
  },
  {
    num: 32, id: 'clean_boots', name: 'Чистые ботинки',
    desc: 'Провести игровую неделю в «Прогрессе» без штрафа «Метёлки».',
    group: 'progress', goal: 7,
    reward: { xp: 150 },
    line: 'Образцовые гости Выставки — ни одного протокола.',
  },
  {
    num: 33, id: 'pyataki_pupil', name: 'Ученик Пятаков',
    desc: 'Пройти урок в «Школе Пятаков» и обчистить карман постового.',
    group: 'progress',
    reward: { patch: 'Пятак' },
    line: 'Ловкость рук и никакого шума.',
  },
  {
    num: 34, id: 'house_in_red', name: 'Касса в минусе',
    desc: 'Чистый выигрыш 10 000 жетонов за вечер в казино «Прогресса».',
    group: 'progress', goal: 10000,
    reward: { title: 'Везунчик Выставки' },
    line: 'Крупье сменил колоду три раза — не помогло.',
  },
  {
    num: 35, id: 'own_robot', name: 'Свой робот',
    desc: 'Три победы подряд на Железном ринге роботом из Z06.',
    group: 'progress', goal: 3,
    reward: { trophy: 'Шестерёнка чемпиона' },
    line: 'Ринг ваш, мастер Ладыга снимает кепку.',
  },
  {
    num: 36, id: 'grand_opening', name: 'Открытие',
    desc: 'Завершить «Торжественное открытие» (Z14) любым из 6 финалов.',
    group: 'progress', hidden: true, goal: 1,
    reward: { title: 'Друг Директора' },
    line: 'Ленточка перерезана — история «Прогресса» переписана.',
    variants: [
      { id: 'director', name: 'Торжество Директора', desc: 'Финал Z14 на стороне Директора.', title: 'Друг Директора' },
      { id: 'revolution', name: 'Зажёгший солнце', desc: 'Починка «Солнца-1» и перелом на плато.', title: 'Зажёгший солнце' },
      { id: 'free', name: 'Свободный «Прогресс»', desc: 'Плёнка Лучинского открывает ворота всем.', title: 'Народный билет' },
      { id: 'families', name: 'Сделка семей', desc: 'Власть переходит к Синдикату семей.', title: 'Человек Синдиката' },
      { id: 'union', name: 'Хартия Союза', desc: 'Выставка подписала Хартию с Союзом.', title: 'Гражданин Хартии' },
      { id: 'blackout', name: 'Чёрная Выставка', desc: 'Остановка реактора и санитарный день плато.', title: 'Санитарный день' },
    ],
  },

  // ——— Пустошь (37–41) ———
  {
    num: 37, id: 'evsey_map', name: 'Карта Евсея',
    desc: 'Открыть 20 булавок и сведений на карте картографа Евсея.',
    group: 'wasteland', goal: 20,
    reward: { title: 'Картограф', perk: 'Евсей платит за открытия +10%' },
    line: 'Вся Медная долина теперь как на ладони.',
  },
  {
    num: 38, id: 'dont_look_back', name: 'Не оглядывайся',
    desc: 'Проехать на «Стреле» от Изделия до станции «Выставка», не выходя из вагона.',
    group: 'wasteland',
    reward: { trophy: 'Билет машиниста' },
    line: 'От Изделия до плато без единой пересадки.',
  },
  {
    num: 39, id: 'night_ford', name: 'Ночной брод',
    desc: 'Переплыть Медянку ночью у моста Ржавого Брода.',
    group: 'wasteland',
    reward: { xp: 100 },
    line: 'Вода ледяная, течение злое, а вы на том берегу.',
  },
  {
    num: 40, id: 'firefly_lungs', name: 'Лёгкие светлячка',
    desc: 'Набрать 600 рад и выжить без Рад-Вона.',
    group: 'wasteland', joke: true,
    reward: { title: 'Светится сам' },
    line: 'Фонарик теперь можно не включать.',
  },
  {
    num: 41, id: 'quiet_hour', name: 'Тихий час',
    desc: 'Провести игровые сутки в Пустоши без единого выстрела.',
    group: 'wasteland', duo: true, goal: 1440,
    reward: { emote: 'Спать на ходу' },
    line: 'Целые сутки тишины — даже гильзы не звякнули.',
  },

  // ——— Находки (мета, 42–44) ———
  {
    num: 42, id: 'first_find', name: 'Первая находка',
    desc: 'Найти первый предмет любого коллекционного набора.',
    group: 'collections',
    reward: { xp: 50, perk: 'Открывает вкладку «НАХОДКИ» в браслете' },
    line: 'Вкладка «НАХОДКИ» активирована. Поехали собирать!',
  },
  {
    num: 43, id: 'full_set', name: 'Полный набор',
    desc: 'Собрать целиком любой коллекционный набор.',
    group: 'collections', duo: true,
    reward: { xp: 300, trophy: 'Трофей полного набора на стене базы' },
    line: 'Полный комплект! Трофей уже занял место на стене базы.',
  },
  {
    num: 44, id: 'keeper_of_valley', name: 'Хранитель долины',
    desc: 'Собрать все наборы находок, старые и новые.',
    group: 'collections',
    reward: { title: 'Хранитель', trophy: 'Витрина Головы Гайки' },
    line: 'Голова Гайка прислала стеклянную витрину — вся долина собрана!',
  },
  {
    num: 45, id: 'noon', name: 'Полдень',
    desc: 'Пустить ЖИВИЦУ на плотине «Ясное» и посидеть на гребне.',
    group: 'wasteland',
    reward: { title: 'Водяной' },
    line: 'Часы пошли. Двести лет спустя, но пошли.',
  },
];

export const ACH_BY_ID: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map(a => [a.id, a]));
export const achById = (id: string): AchievementDef | undefined => ACH_BY_ID[id];

// ——— Новые наборы находок (8 наборов) ———
export type CollectionSetId =
  | 'postcards'
  | 'badges'
  | 'chips'
  | 'tapes_dir'
  | 'pyataki'
  | 'ark_seeds'
  | 'plates'
  | 'great_deck';

export type CollectibleVisual = 'postcard' | 'badge' | 'chip' | 'punchtape' | 'stash' | 'seedpack' | 'plate' | 'card';

export interface CollectionItemDef {
  id: string;
  setId: CollectionSetId;
  name: string;
  riddle: string;
  note: string;
  place: string;
  kind: 'world' | 'casino';
  visual: CollectibleVisual;
  /** Мировые координаты физической находки (y = floorAt(x, z) + yOff) */
  at?: { x: number; z: number; yOff: number };
  /** Требует подсадки напарника / уступ (для №3 «Лестница из друзей») */
  needBoost?: boolean;
  /** Для кладов Пятаков — видна меловая метка при ВОС >= needPer или уроке Пятаков */
  needPer?: number;
  /** Пояснение (игра, масть, код региона и т.п.) */
  meta?: string;
}

export interface CollectionSetDef {
  id: CollectionSetId;
  name: string;
  region: string;
  desc: string;
  bonus: string;
  halfBonus?: string;
  halfAt?: number;
  xpEach: number;
  trophy: { id: string; name: string; desc: string };
  completeTitle?: string;
  completeXp?: number;
  items: CollectionItemDef[];
}

const pAt = (lx: number, lz: number, yOff = 0.04) => ({ x: PLATEAU_X0 + lx, z: lz, yOff });

export const COLLECTION_SETS: CollectionSetDef[] = [
  // 1. Открытки с поверхности (8 шт., Убежище 156 + поверхность у люка)
  {
    id: 'postcards',
    name: 'Открытки с поверхности',
    region: 'Убежище 156',
    desc: 'Довоенные открытки «Привет из Медной долины», отобранные смотрителем у жителей по доносам.',
    bonus: 'Открытки вешаются на Доску почёта перед советом — проверка Красноречия легче на 10.',
    xpEach: 25,
    trophy: { id: 'trophy_postcards', name: 'Альбом «Привет из долины»', desc: 'Все 8 довоенных открыток под стеклом.' },
    items: [
      { id: 'pc_izdelie', setId: 'postcards', name: 'Открытка «Изделие №7»', riddle: 'Ищи среди изъятых папок на столе архива Убежища 156.', note: '«Мирный атом согревает долину!» Снимок 2074 года.', place: 'Убежище 156 · Архив', kind: 'world', visual: 'postcard', at: { x: 1546.5, z: 3.1, yOff: 0.82 } },
      { id: 'pc_bridge', setId: 'postcards', name: 'Открытка «Мост через Медянку»', riddle: 'Лежит под сукном на письменном столе смотрителя.', note: 'Двухполосный мост без барж и ржавчины, внизу синяя вода.', place: 'Убежище 156 · Кабинет', kind: 'world', visual: 'postcard', at: { x: 1559.1, z: -2.1, yOff: 0.87 } },
      { id: 'pc_monorail', setId: 'postcards', name: 'Открытка «Экспресс „Стрела“»', riddle: 'Спрятана в комнате А4 у Деда Захара, рядом с коробкой значков.', note: 'Серебристый состав летит над соснами к Восточному плато.', place: 'Убежище 156 · А4 Дед Захар', kind: 'world', visual: 'postcard', at: { x: 1667.0, z: -8.4, yOff: 0.77 } },
      { id: 'pc_spire', setId: 'postcards', name: 'Открытка «Шпиль Выставки»', riddle: 'Припрятана поваром Тамарой на столике в блоке В1.', note: 'Вечерняя подсветка Шпиля и надпись: «Утро 2077 года».', place: 'Убежище 156 · В1 Тамара', kind: 'world', visual: 'postcard', at: { x: 1669.3, z: -4.0, yOff: 0.77 } },
      { id: 'pc_hills', setId: 'postcards', name: 'Открытка «Солнечные Холмы»', riddle: 'В детском альбоме Тёмы в комнате Б4 Пестовых.', note: 'Аккуратные домики, политые газоны и жёлтый школьный автобус.', place: 'Убежище 156 · Б4 Пестовы', kind: 'world', visual: 'postcard', at: { x: 1653.3, z: 4.0, yOff: 0.77 } },
      { id: 'pc_volna', setId: 'postcards', name: 'Открытка «Радиовышка „Волна“»', riddle: 'На маленьком столике в радиорубке за стеной магнитофонов.', note: '«Голос Медногорска слышен за двести вёрст!»', place: 'Убежище 156 · Радиорубка', kind: 'world', visual: 'postcard', at: { x: 1562.5, z: 10.1, yOff: 0.82 } },
      { id: 'pc_dam', setId: 'postcards', name: 'Открытка «Плотина „Ясное“»', riddle: 'В личных покоях смотрителя на втором ярусе.', note: 'На обороте карандашом: «Если вода уйдёт — чистить некому».', place: 'Убежище 156 · Покои смотрителя', kind: 'world', visual: 'postcard', at: { x: 1694.2, z: 8.2, yOff: 0.82 } },
      { id: 'pc_ravine', setId: 'postcards', name: 'Открытка «Овраг за Сухим Ключом»', riddle: 'Снаружи, в тайнике обмена у люка Убежища 156.', note: 'Выцветшая карточка в клеёнке: «Живём наверху. Стучите трижды».', place: 'Овраг у люка Убежища 156', kind: 'world', visual: 'postcard', at: { x: 370.4, z: 716.8, yOff: 0.04 } },
    ],
  },

  // 2. Значки павильонов Выставки (15 шт., «Прогресс»)
  {
    id: 'badges',
    name: 'Значки павильонов Выставки',
    region: 'Город «Прогресс»',
    desc: 'Довоенные эмалевые значки всех главных павильонов и самодельный значок Сто первого.',
    halfAt: 8,
    halfBonus: '8 из 15: Гид-7 рассказывает скрытые факты о павильонах.',
    bonus: '«Ленточка почётного посетителя» — постовые пропускают банду без очереди.',
    xpEach: 25,
    trophy: { id: 'trophy_badges', name: 'Планшет значков Выставки', desc: 'Все 15 эмалевых значков на сукне.' },
    items: [
      { id: 'badge_arch', setId: 'badges', name: 'Значок «Арка Выставки»', riddle: 'У западного пилона главного входа Выставки.', note: 'Латунная арка с голубой эмалью «Добро пожаловать!».', place: 'Прогресс · Арка', kind: 'world', visual: 'badge', at: pAt(-13, 105) },
      { id: 'badge_spire', setId: 'badges', name: 'Значок «Шпиль»', riddle: 'У восточного края парадных ступеней Шпиля.', note: 'Тонкая игла Шпиля с золотым шаром на макушке.', place: 'Прогресс · Шпиль', kind: 'world', visual: 'badge', at: pAt(11, 32) },
      { id: 'badge_cosmos', setId: 'badges', name: 'Значок «Космос»', riddle: 'У фермы ракеты за павильоном «Космос».', note: 'Серебристая ракета со звездой на красном круге.', place: 'Прогресс · «Космос»', kind: 'world', visual: 'badge', at: pAt(-30, 4), needBoost: true },
      { id: 'badge_aurora', setId: 'badges', name: 'Значок «Аврора»', riddle: 'На площади перед фасадом кинотеатра «Аврора».', note: 'Кинолента и прожектор: «Премьера каждый вечер».', place: 'Прогресс · «Аврора»', kind: 'world', visual: 'badge', at: pAt(33.5, 31) },
      { id: 'badge_wheel', setId: 'badges', name: 'Значок «Колесо обозрения»', riddle: 'На площадке рядом с кассой Колеса.', note: 'Двенадцать кабинок по кругу, белая и алая эмаль.', place: 'Прогресс · Колесо', kind: 'world', visual: 'badge', at: pAt(38, 72) },
      { id: 'badge_automatics', setId: 'badges', name: 'Значок «Автоматика»', riddle: 'У входа в павильон «Автоматика» со стороны проспекта.', note: 'Две сцепленные шестерёнки и искра в центре.', place: 'Прогресс · «Автоматика»', kind: 'world', visual: 'badge', at: pAt(-42, 68) },
      { id: 'badge_izobilie', setId: 'badges', name: 'Значок «Изобилие»', riddle: 'Перед колоннадой павильона «Изобилие».', note: 'Сноп пшеницы и рог изобилия с позолотой.', place: 'Прогресс · «Изобилие»', kind: 'world', visual: 'badge', at: pAt(-62.5, 31) },
      { id: 'badge_health', setId: 'badges', name: 'Значок «Здоровье»', riddle: 'У бортика фонтана «Дружба Республик» — осторожно, постовые!', note: 'Белый щит с зелёным листом, выловлен из фонтанной воды.', place: 'Прогресс · Фонтан «Дружба»', kind: 'world', visual: 'badge', at: pAt(8.5, 86) },
      { id: 'badge_park', setId: 'badges', name: 'Значок «Парк Чудес»', riddle: 'У основания старой горки «Комета» в Парке Чудес.', note: 'Вагончик с хвостом кометы и надписью «Выше облаков».', place: 'Прогресс · Парк Чудес', kind: 'world', visual: 'badge', at: pAt(47, 73), needBoost: true },
      { id: 'badge_electrodrome', setId: 'badges', name: 'Значок «Электроипподром»', riddle: 'У западного угла павильона Электроипподрома.', note: 'Механический конь на синем щите с молнией.', place: 'Прогресс · Электроипподром', kind: 'world', visual: 'badge', at: pAt(45, 97) },
      { id: 'badge_tram', setId: 'badges', name: 'Значок «Трамвайчик»', riddle: 'На южной остановке трамвая на Проспекте Республик.', note: 'Весёлый двухцветный вагончик маршрута «Кольцо Выставки».', place: 'Прогресс · Остановка трамвая', kind: 'world', visual: 'badge', at: pAt(-24, 59) },
      { id: 'badge_quarter', setId: 'badges', name: 'Значок «Квартал Будущего»', riddle: 'На прогулочной дорожке между домами Квартала Будущего.', note: 'Домик с плоской крышей и антенной: «Быт завтрашнего дня».', place: 'Прогресс · Квартал Будущего', kind: 'world', visual: 'badge', at: pAt(25, -19) },
      { id: 'badge_depot', setId: 'badges', name: 'Значок «Депо роботов»', riddle: 'У сервисной площадки перед Депо роботов.', note: 'Силуэт «Метёлки» и гаечный ключ на тёмно-синем фоне.', place: 'Прогресс · Депо роботов', kind: 'world', visual: 'badge', at: pAt(-38, -19) },
      { id: 'badge_station', setId: 'badges', name: 'Значок «Станция „Выставка“»', riddle: 'На пассажирской платформе монорельса «Стрела».', note: 'Крылатое колесо и надпись «Конечная — Выставка».', place: 'Сто первый · Станция «Выставка»', kind: 'world', visual: 'badge', at: pAt(-115, 151.5) },
      { id: 'badge_101', setId: 'badges', name: 'Значок «Сто первый»', riddle: 'Вырезан из консервной банки — ищи среди рядов Толкучки.', note: 'Самодельная жестянкa с нацарапанным «101 — тоже люди».', place: 'Сто первый · Толкучка', kind: 'world', visual: 'badge', at: pAt(-30, 158) },
    ],
  },

  // 3. Памятные фишки (9 шт., награды за успехи в азартных играх)
  {
    id: 'chips',
    name: 'Памятные фишки',
    region: 'Казино «Прогресса» и Брода',
    desc: 'Коллекционные фишки за особые удачи в каждой азартной игре. Не валюта и не меняются.',
    bonus: 'Трофей «Шкатулка игрока» на базу и одна бесплатная пересдача за вечер в любой игре.',
    xpEach: 35,
    trophy: { id: 'trophy_chips', name: 'Шкатулка игрока', desc: 'Бархатный футляр со всеми 9 памятными фишками.' },
    items: [
      { id: 'chip_orbita', setId: 'chips', name: 'Фишка «Зеро Орбиты»', riddle: 'Выиграй в рулетке «Орбита» ставкой на зеро.', note: 'Зелёная эмаль с латунным кольцом — «Ноль решает всё».', place: 'Рулетка «Орбита»', kind: 'casino', visual: 'chip', meta: 'Рулетка «Орбита»' },
      { id: 'chip_sekach', setId: 'chips', name: 'Фишка «Каменное лицо»', riddle: 'Обыграй стол «Секача», разгадав повадку соперника.', note: 'Тяжёлая фишка из чёрного бакелита с гравировкой перстня.', place: 'Стол «Секача»', kind: 'casino', visual: 'chip', meta: '«Секач»' },
      { id: 'chip_wheel', setId: 'chips', name: 'Фишка «Честный оборот»', riddle: 'Выиграй на Колесе Фортуны после разоблачения магнита.', note: 'На ребре выбито: «Без провода под столом».', place: 'Колесо Фортуны', kind: 'casino', visual: 'chip', meta: 'Колесо Фортуны' },
      { id: 'chip_ochko', setId: 'chips', name: 'Фишка «Три карты — 21»', riddle: 'Собери ровно 21 тремя картами в «Очко».', note: 'Три семёрки в золотом венке.', place: 'Стол «Очко» (21)', kind: 'casino', visual: 'chip', meta: 'Очко (21)' },
      { id: 'chip_zariki', setId: 'chips', name: 'Фишка «Двенадцать дважды»', riddle: 'Выбрось две шестёрки дважды подряд в «Зариках».', note: 'Фишка с двумя залитыми в пластик мини-кубиками.', place: 'Кости «Зарики»', kind: 'casino', visual: 'chip', meta: 'Кости «Зарики»' },
      { id: 'chip_races', setId: 'chips', name: 'Фишка «Тёмная лошадка»', riddle: 'Выиграй на Электроипподроме ставкой на аутсайдера.', note: 'Подкова с тремя искрами — за верность аутсайдеру.', place: 'Электроипподром', kind: 'casino', visual: 'chip', meta: 'Электроипподром' },
      { id: 'chip_ring', setId: 'chips', name: 'Фишка «Нокаут за полминуты»', riddle: 'Одержи победу на Железном ринге за 30 секунд.', note: 'Вырублена из обломка редуктора поверженного робота.', place: 'Железный ринг', kind: 'casino', visual: 'chip', meta: 'Железный ринг' },
      { id: 'chip_loto', setId: 'chips', name: 'Фишка «Четыре из пяти»', riddle: 'Угадай 4 числа в тираже «Спортлото-2077».', note: 'Юбилейный жетон тиражной комиссии.', place: '«Спортлото-2077»', kind: 'casino', visual: 'chip', meta: 'Спортлото-2077' },
      { id: 'chip_nine', setId: 'chips', name: 'Фишка «Натуральная девятка»', riddle: 'Собери натуральную девятку со «Сговором» в «Ржавом Якоре».', note: 'Потёртый жетон салуна с якорем и цифрой IX.', place: '«Ржавый Якорь» · Девятка', kind: 'casino', visual: 'chip', meta: '«Девятка»' },
    ],
  },

  // 4. Перфоленты Распорядителя (10 шт., «Прогресс»)
  {
    id: 'tapes_dir',
    name: 'Перфоленты Распорядителя',
    region: 'Город «Прогресс»',
    desc: 'Личные записи инженера Лучинского 2070-х годов на бумажных перфолентах.',
    bonus: 'Директор узнаёт банду: один раз отменяет бан или розыск, лишняя реплика в Z14, 300 опыта.',
    xpEach: 25,
    completeXp: 300,
    trophy: { id: 'trophy_tapes_dir', name: 'Катушка Лучинского', desc: 'Все 10 расшифрованных перфолент в футляре.' },
    items: [
      { id: 'pt_01', setId: 'tapes_dir', name: 'Перфолента №1 «Проект 2077»', riddle: 'У западного угла ступеней Шпиля, возле старой тумбы.', note: '«Хотим построить город, куда люди приезжают не по приказу, а с улыбкой».', place: 'Прогресс · У Шпиля', kind: 'world', visual: 'punchtape', at: pAt(-13, 30) },
      { id: 'pt_02', setId: 'tapes_dir', name: 'Перфолента №2 «Счётчик гостей»', riddle: 'Рядом со станцией пневмопочты у северного края Проспекта.', note: '«ЭВМ спросила: что делать, если миллионный гость не придёт? Я отшутился».', place: 'Прогресс · Проспект (север)', kind: 'world', visual: 'punchtape', at: pAt(-10, 38) },
      { id: 'pt_03', setId: 'tapes_dir', name: 'Перфолента №3 «Магнит»', riddle: 'У стены павильона «Автоматика», где возятся механики.', note: '«Казино добавили в смету в последний месяц. Я просил хотя бы без жульничества».', place: 'Прогресс · «Автоматика»', kind: 'world', visual: 'punchtape', at: pAt(-30, 68) },
      { id: 'pt_04', setId: 'tapes_dir', name: 'Перфолента №4 «Солнце-1»', riddle: 'За павильоном «Космос», у кабельного колодца.', note: '«Реактор рассчитан на 20 лет, потом замена стержней. Записал в инструкцию».', place: 'Прогресс · За «Космосом»', kind: 'world', visual: 'punchtape', at: pAt(-48, 4) },
      { id: 'pt_05', setId: 'tapes_dir', name: 'Перфолента №5 «Голос для ЭВМ»', riddle: 'У служебной двери за «Авророй».', note: '«Записал свой голос для автоответчика Дирекции. Надеюсь, машина не станет строже меня».', place: 'Прогресс · За «Авророй»', kind: 'world', visual: 'punchtape', at: pAt(48, 17) },
      { id: 'pt_06', setId: 'tapes_dir', name: 'Перфолента №6 «Метёлки»', riddle: 'У северной стены Депо роботов.', note: '«Задал роботам-уборщикам правило: не трогать детей и не штрафовать за смех».', place: 'Прогресс · Депо роботов', kind: 'world', visual: 'punchtape', at: pAt(-22, -22) },
      { id: 'pt_07', setId: 'tapes_dir', name: 'Перфолента №7 «Квартира 58»', riddle: 'На скамейке между домами Квартала Будущего.', note: '«Снял комнату наверху, чтобы видеть всю долину до самого горизонта».', place: 'Прогресс · Квартал Будущего', kind: 'world', visual: 'punchtape', at: pAt(40, -19) },
      { id: 'pt_08', setId: 'tapes_dir', name: 'Перфолента №8 «Ворота»', riddle: 'У восточного края площади перед Аркой Выставки.', note: '«Стену ставили от ветра и песка, а не от соседей из долины».', place: 'Прогресс · Площадь Арки', kind: 'world', visual: 'punchtape', at: pAt(20, 122) },
      { id: 'pt_09', setId: 'tapes_dir', name: 'Перфолента №9 «Ломбард»', riddle: 'У бара «Сто грамм» в Сто первом — кто-то сдал ленту за крышки.', note: '«Октябрь 2077-го. Связь с центром пропала. Закрываю серверную до весны».', place: 'Сто первый · У бара «Сто грамм»', kind: 'world', visual: 'punchtape', at: pAt(-53.5, 196) },
      { id: 'pt_10', setId: 'tapes_dir', name: 'Перфолента №10 «Последний приказ»', riddle: 'У будки верхнего поста на выезде к Серпантину.', note: '«Если люди придут сами — открой ворота и выключи счётчик. Подпись: Лучинский».', place: 'Сто первый · Верхний пост', kind: 'world', visual: 'punchtape', at: pAt(-150, 131) },
    ],
  },

  // 5. Клады Пятаков (12 шт., «Прогресс»)
  {
    id: 'pyataki',
    name: 'Клады Пятаков',
    region: 'Город «Прогресс»',
    desc: 'Тайники детей-карманников, помеченные мелом: круг с точкой. Видны после урока Пятаков или с ВОС 7.',
    bonus: 'Банда — «почётные пятаки»: карманники не трогают, дети приносят слухи бесплатно.',
    xpEach: 20,
    trophy: { id: 'trophy_pyataki', name: 'Меловая табличка Пятаков', desc: 'Круг с точкой — знак почётного друга двора.' },
    items: [
      { id: 'py_01', setId: 'pyataki', name: 'Клад у западной скамьи', riddle: 'Меловой круг под скамейкой на западном конце Проспекта.', note: 'Кошелёк с талоном в буфет и запиской: «Верни — угощу лимонадом».', place: 'Прогресс · Запад Проспекта', kind: 'world', visual: 'stash', at: pAt(-55, 62), needPer: 7 },
      { id: 'py_02', setId: 'pyataki', name: 'Клад у фонтанной трубы', riddle: 'Возле западной чаши фонтана на Проспекте.', note: 'Мокрый кисет с тремя довоенными значками и ключом от шкафчика.', place: 'Прогресс · Фонтан Проспекта', kind: 'world', visual: 'stash', at: pAt(-46, 55.5), needPer: 7 },
      { id: 'py_03', setId: 'pyataki', name: 'Клад на остановке трамвая', riddle: 'За столбом северной остановки трамвайчика.', note: 'Жестяная коробочка из-под леденцов с пачкой жетонов.', place: 'Прогресс · Остановка трамвая', kind: 'world', visual: 'stash', at: pAt(24, 41), needPer: 7, needBoost: true },
      { id: 'py_04', setId: 'pyataki', name: 'Клад у «Изобилия»', riddle: 'В проходе за павильоном «Изобилие» (высокий карниз).', note: 'Пачка купонов на бесплатную газировку 2077 года.', place: 'Прогресс · За «Изобилием»', kind: 'world', visual: 'stash', at: pAt(-68, 5), needPer: 7, needBoost: true },
      { id: 'py_05', setId: 'pyataki', name: 'Клад у фонтана «Дружба»', riddle: 'Под кустом на аллее между Аркой и фонтаном.', note: 'Портсигар инженера с выгравированным номером кабинки.', place: 'Прогресс · Аллея Арки', kind: 'world', visual: 'stash', at: pAt(-8.5, 92), needPer: 7 },
      { id: 'py_06', setId: 'pyataki', name: 'Клад Парка Чудес', riddle: 'За павильоном тира в Парке Чудес.', note: 'Призовые талоны тира и рогатка с синей изолентой.', place: 'Прогресс · У тира', kind: 'world', visual: 'stash', at: pAt(38, 105), needPer: 7, needBoost: true },
      { id: 'py_07', setId: 'pyataki', name: 'Клад у карусели', riddle: 'Рядом с оградой старой карусели.', note: 'Медная свистулька и список смен постовых на неделю.', place: 'Прогресс · Карусель', kind: 'world', visual: 'stash', at: pAt(26, 86), needPer: 7 },
      { id: 'py_08', setId: 'pyataki', name: 'Клад у Колеса', riddle: 'Под настилом у входа на Колесо обозрения.', note: 'Пропуск техника с нарисованными усами поверх фото.', place: 'Прогресс · У Колеса', kind: 'world', visual: 'stash', at: pAt(46, 84), needPer: 7, needBoost: true },
      { id: 'py_09', setId: 'pyataki', name: 'Клад Толкучки', riddle: 'В дальнем углу торговых рядов Толкучки.', note: 'Мешочек с крышками и запиской «Отдал Васька за долг».', place: 'Сто первый · Толкучка', kind: 'world', visual: 'stash', at: pAt(-46, 178), needPer: 7 },
      { id: 'py_10', setId: 'pyataki', name: 'Клад у Котлована', riddle: 'У края трубы возле Котлована Сто первого.', note: 'Связанные шпагатом довоенные часы без стрелок.', place: 'Сто первый · Котлован', kind: 'world', visual: 'stash', at: pAt(54, 175), needPer: 7, needBoost: true },
      { id: 'py_11', setId: 'pyataki', name: 'Клад у часовни', riddle: 'За северной стеной часовни в Сто первом.', note: 'Красная свистящая фишка и письмо без адреса.', place: 'Сто первый · Часовня', kind: 'world', visual: 'stash', at: pAt(-102, 205), needPer: 7 },
      { id: 'py_12', setId: 'pyataki', name: 'Клад у клиники Ады', riddle: 'За углом клиники в южном переулке Сто первого.', note: 'Кошелёк с адресом хозяйки и двумя запасными шпильками.', place: 'Сто первый · Клиника', kind: 'world', visual: 'stash', at: pAt(-14, 209), needPer: 7, needBoost: true },
    ],
  },

  // 6. Потерянные пакеты «Ковчега» (10 шт., долина)
  {
    id: 'ark_seeds',
    name: 'Потерянные пакеты «Ковчега»',
    region: 'Медная долина',
    desc: 'Десять фольгированных пакетов семян агронома Зои, которые разнесло по всей долине.',
    bonus: '«Сад Ковчега» на базе — свежие культуры и бесплатная еда каждый день.',
    xpEach: 25,
    trophy: { id: 'trophy_ark_seeds', name: 'Ящик семян «Ковчега»', desc: 'Все 10 культур долины с заметками Бабки Зои.' },
    items: [
      { id: 'seed_apple', setId: 'ark_seeds', name: 'Семена яблони «Медовая»', riddle: 'У торговой площади Горы Мусора, среди пустых ящиков.', note: 'Бабка Зоя: «Из этих яблонь в долине целый сад рос вдоль дороги».', place: 'Гора Мусора', kind: 'world', visual: 'seedpack', at: { x: 1322, z: 54, yOff: 0.04 } },
      { id: 'seed_sunflower', setId: 'ark_seeds', name: 'Семена подсолнуха', riddle: 'На Аллее Первоклассников перед старой Школой №1.', note: 'Те самые подсолнухи, про которые вспоминают на плёнке №1.', place: 'Школа №1', kind: 'world', visual: 'seedpack', at: { x: SCHOOL.x0 - 3, z: (SCHOOL.z0 + SCHOOL.z1) / 2, yOff: 0.04 } },
      { id: 'seed_cucumber', setId: 'ark_seeds', name: 'Семена огурца «Хруст»', riddle: 'У рейдерского ящика возле ворот «Колеса».', note: 'Рейдеры приняли пакет за порошок и бросили под колесо.', place: 'У ворот «Колеса»', kind: 'world', visual: 'seedpack', at: { x: 356, z: 6, yOff: 0.04 } },
      { id: 'seed_clover', setId: 'ark_seeds', name: 'Семена клевера', riddle: 'Рядом с гондолой рухнувшего дирижабля «Буревестник».', note: 'Клевер держит почву от ветра и кормит пчёл.', place: 'Обломки «Буревестника»', kind: 'world', visual: 'seedpack', at: { x: 1264, z: 317, yOff: 0.04 } },
      { id: 'seed_buckwheat', setId: 'ark_seeds', name: 'Семена гречихи', riddle: 'У пасеки на Хуторе Пасечника.', note: 'Ефим говорит: лучший мёд — с гречихи, без неё пчела скучает.', place: 'Хутор Пасечника', kind: 'world', visual: 'seedpack', at: { x: 1286, z: 594, yOff: 0.04 } },
      { id: 'seed_raspberry', setId: 'ark_seeds', name: 'Семена малины', riddle: 'У старого колодца в деревне Сухой Ключ.', note: '«Если вода вернётся, малина первой зацветёт у забора».', place: 'Сухой Ключ', kind: 'world', visual: 'seedpack', at: { x: 330, z: 550, yOff: 0.04 } },
      { id: 'seed_pumpkin', setId: 'ark_seeds', name: 'Семена тыквы', riddle: 'На окраине Солнечных Холмов, рядом с домом №14.', note: 'Крупная кормовая тыква — растёт даже на сухом песке.', place: 'Солнечные Холмы', kind: 'world', visual: 'seedpack', at: { x: 450, z: 92, yOff: 0.04 } },
      { id: 'seed_mint', setId: 'ark_seeds', name: 'Семена мяты', riddle: 'Между трейлерами Тихой Гавани.', note: 'Отвар из мяты снимает усталость после долгого перехода.', place: 'Тихая Гавань', kind: 'world', visual: 'seedpack', at: { x: 1006, z: 242, yOff: 0.04 } },
      { id: 'seed_rye', setId: 'ark_seeds', name: 'Семена ржи «Степная»', riddle: 'У южной окраины посёлка «Изделие».', note: 'Устойчивый к засухе сорт 2069 года, выведенный для Медногорска.', place: 'Посёлок «Изделие»', kind: 'world', visual: 'seedpack', at: { x: IZDELIE.cx - 12, z: IZDELIE.cz + 14, yOff: 0.04 } },
      { id: 'seed_cherry', setId: 'ark_seeds', name: 'Семена вишни', riddle: 'У ограды радиовышки «Волна».', note: 'Пакет завернут в старую афишу танцплощадки.', place: 'Радиовышка «Волна»', kind: 'world', visual: 'seedpack', at: { x: VOLNA.mast[0] + 6, z: VOLNA.mast[1] + 8, yOff: 0.04 } },
    ],
  },

  // 7. Номерные знаки (16 шт., остовы машин по долине и Сто первому)
  {
    id: 'plates',
    name: 'Номерные знаки',
    region: 'Шоссе №7, долина и Сто первый',
    desc: 'Довоенные автомобильные номера из 16 областей Республики — снимаются с остовов машин.',
    halfAt: 8,
    halfBonus: '8 из 16: открывается редактор своего номера для машины.',
    bonus: 'Раскраска «Довоенное такси» для любой машины и титул «Автостопщик».',
    completeTitle: 'Автостопщик',
    xpEach: 20,
    trophy: { id: 'trophy_plates', name: 'Коллекция номеров Республики', desc: 'Все 16 жестяных знаков на стене гаража.' },
    items: [
      { id: 'pl_01', setId: 'plates', name: 'Номер МД-01 (Медногорская)', riddle: 'На обочине у заправки «Атом-Ойл».', note: 'Родной номер Медной долины, краска выгорела до песочной.', place: 'У «Атом-Ойла»', kind: 'world', visual: 'plate', meta: 'МД-01', at: { x: STATION.x - 10, z: STATION.z + 10, yOff: 0.04 } },
      { id: 'pl_02', setId: 'plates', name: 'Номер СВ-04 (Северный Берег)', riddle: 'На обочине Шоссе №7 севернее «Атом-Ойла».', note: 'Бирюзовая полоса с волной — приморский округ.', place: 'Шоссе №7 (430)', kind: 'world', visual: 'plate', meta: 'СВ-04', at: { x: 564, z: 425, yOff: 0.04 } },
      { id: 'pl_03', setId: 'plates', name: 'Номер КР-07 (Красная Балка)', riddle: 'У Шоссе №7 на подходе к Солнечным Холмам.', note: 'Пробит одной пулей ровно по середине тире.', place: 'Шоссе №7 (205)', kind: 'world', visual: 'plate', meta: 'КР-07', at: { x: 542, z: 205, yOff: 0.04 } },
      { id: 'pl_04', setId: 'plates', name: 'Номер ЮЖ-12 (Южностепная)', riddle: 'Вдоль южного участка Шоссе №7 ближе к выходу из Убежища 67.', note: 'Сухой степной номер, без капли ржавчины на углах.', place: 'Шоссе №7 (700)', kind: 'world', visual: 'plate', meta: 'ЮЖ-12', at: { x: 650, z: 700, yOff: 0.04 } },
      { id: 'pl_05', setId: 'plates', name: 'Номер ЗР-15 (Заречная)', riddle: 'На южном берегу перед мостом Ржавого Брода.', note: 'Сорван с бампера, но все цифры читаются чисто.', place: 'Перед Ржавым Бродом', kind: 'world', visual: 'plate', meta: 'ЗР-15', at: { x: 492, z: -245, yOff: 0.04 } },
      { id: 'pl_06', setId: 'plates', name: 'Номер ПЛ-18 (Платовская)', riddle: 'Перед нижним КПП «Серпантин» на Выставочном шоссе.', note: 'Спецсерия для транспорта Выставки-2077.', place: 'У КПП «Серпантин»', kind: 'world', visual: 'plate', meta: 'ПЛ-18', at: { x: 1428, z: 344, yOff: 0.04 } },
      { id: 'pl_07', setId: 'plates', name: 'Номер ОР-21 (Ореховая)', riddle: 'У восточного шоссе возле Заставы Хмыря.', note: 'Висел на остове у шлагбаума как мишень.', place: 'Застава Хмыря', kind: 'world', visual: 'plate', meta: 'ОР-21', at: { x: 1056, z: 38, yOff: 0.04 } },
      { id: 'pl_08', setId: 'plates', name: 'Номер ВТ-24 (Ветровая)', riddle: 'На северной обочине у баррикады «Колеса».', note: 'Рейдеры прикручивали такие на щиты.', place: 'У «Колеса»', kind: 'world', visual: 'plate', meta: 'ВТ-24', at: { x: 360.2, z: -12, yOff: 0.04 } },
      { id: 'pl_09', setId: 'plates', name: 'Номер ГР-29 (Горнорудная)', riddle: 'У западного въезда в Гору Мусора.', note: 'Тяжёлый штампованный номер с карьерного самосвала.', place: 'Въезд в Гору Мусора', kind: 'world', visual: 'plate', meta: 'ГР-29', at: { x: 1272, z: 54, yOff: 0.04 } },
      { id: 'pl_10', setId: 'plates', name: 'Номер ЛГ-33 (Луговая)', riddle: 'У развилки Шоссе №7 и Западной дороги к Сухому Ключу.', note: 'На обороте мелом написан расход бензина.', place: 'Развилка у Шоссе №7', kind: 'world', visual: 'plate', meta: 'ЛГ-33', at: { x: 548, z: 298, yOff: 0.04 } },
      { id: 'pl_11', setId: 'plates', name: 'Номер КМ-37 (Каменная)', riddle: 'Вдоль дороги к Тихой Гавани.', note: 'Загнут уголком — явно использовали как совок.', place: 'Дорога к Тихой Гавани', kind: 'world', visual: 'plate', meta: 'КМ-37', at: { x: 984, z: 218, yOff: 0.04 } },
      { id: 'pl_12', setId: 'plates', name: 'Номер СЛ-41 (Солонцовая)', riddle: 'На Южной дороге по пути к Хутору Пасечника.', note: 'Белый налёт соли до сих пор держится по краям.', place: 'Южная дорога', kind: 'world', visual: 'plate', meta: 'СЛ-41', at: { x: 900, z: 632, yOff: 0.04 } },
      { id: 'pl_13', setId: 'plates', name: 'Номер ЯС-44 (Ясная)', riddle: 'На обочине Шоссе №7 у поворота к «Изделию».', note: 'Серия плотины «Ясное», редкий жёлтый шрифт.', place: 'Шоссе №7 (40)', kind: 'world', visual: 'plate', meta: 'ЯС-44', at: { x: 518, z: 38, yOff: 0.04 } },
      { id: 'pl_14', setId: 'plates', name: 'Номер ТР-52 (Тростниковая)', riddle: 'На обочине дороги к Сухому Ключу.', note: 'Выловлен из оврага и просушен на солнце.', place: 'Западная дорога', kind: 'world', visual: 'plate', meta: 'ТР-52', at: { x: 416, z: 472, yOff: 0.04 } },
      { id: 'pl_15', setId: 'plates', name: 'Номер БР-63 (Бродовая)', riddle: 'На северной обочине главной улицы Сто первого километра.', note: 'Доехал до плато в 2077-м, да так и остался наверху.', place: 'Сто первый · Главная улица', kind: 'world', visual: 'plate', meta: 'БР-63', at: pAt(-86, 134) },
      { id: 'pl_16', setId: 'plates', name: 'Номер СТ-101 (Сто первый)', riddle: 'У восточного края улицы Сто первого, рядом с переулком.', note: 'Последний номер серии — местные прикрутили поверх заводского.', place: 'Сто первый · Восточный край', kind: 'world', visual: 'plate', meta: 'СТ-101', at: pAt(40, 148) },
    ],
  },

  // 8. Колода Великой партии (12 карт в Убежище 189 — до Гранд-Сити набор из 12 карт без Джокера)
  {
    id: 'great_deck',
    name: 'Колода Великой партии',
    region: 'Убежище 189',
    desc: '12 карт, подписанных игроками Великой партии 2240 года. (Джокер появится вместе с Гранд-Сити.)',
    bonus: 'Открывает путь к тайнику победителей и разгадку слуха о казино на Неоновой аллее.',
    xpEach: 30,
    trophy: { id: 'trophy_great_deck', name: 'Рамка Великой партии', desc: 'Все 12 подписанных карт 2240 года на зелёном сукне.' },
    items: [
      { id: 'card_spade_a', setId: 'great_deck', name: 'Туз Пик (подпись И.К.)', riddle: 'В крыле Пик, на столике мадам Изольды.', note: 'На рубашке: «Мы уходим наверх не за крышками, а за воздухом».', place: 'Убежище 189 · Пики', kind: 'world', visual: 'card', meta: '♠ Туз', at: { x: 1811.6, z: -10.2, yOff: 0.92 } },
      { id: 'card_spade_k', setId: 'great_deck', name: 'Король Пик (подпись В.С.)', riddle: 'На тумбочке в Номере 1 гостиницы.', note: '«Ставлю на то, что наверху ещё ходят поезда».', place: 'Убежище 189 · Номер 1', kind: 'world', visual: 'card', meta: '♠ Король', at: { x: 1831.0, z: -57.5, yOff: 0.77 } },
      { id: 'card_spade_q', setId: 'great_deck', name: 'Дама Пик (подпись Н.М.)', riddle: 'На столике в гостиной Пик (ярус 2).', note: '«Если проиграем — хотя бы увидим настоящее небо».', place: 'Убежище 189 · Гостиная Пик', kind: 'world', visual: 'card', meta: '♠ Дама', at: { x: 1819.0, z: -7.2, yOff: 0.77 } },
      { id: 'card_heart_a', setId: 'great_deck', name: 'Туз Червей (подпись Р.Л.)', riddle: 'В комнате Червей у тёти Розы.', note: 'Пахнет ванилью: «Тёте Розе — на память о лучшем пироге».', place: 'Убежище 189 · Черви', kind: 'world', visual: 'card', meta: '♥ Туз', at: { x: 1828.0, z: -6.0, yOff: 0.04 } },
      { id: 'card_heart_k', setId: 'great_deck', name: 'Король Червей (подпись А.П.)', riddle: 'На тумбочке в Номере 2 гостиницы.', note: '«Увидимся на Неоновой аллее, если она ещё горит».', place: 'Убежище 189 · Номер 2', kind: 'world', visual: 'card', meta: '♥ Король', at: { x: 1831.0, z: -38.5, yOff: 0.77 } },
      { id: 'card_heart_q', setId: 'great_deck', name: 'Дама Червей (подпись Е.Г.)', riddle: 'На столике в баре «Последняя ставка».', note: 'След от стакана: «За честную раздачу без шулеров».', place: 'Убежище 189 · Бар', kind: 'world', visual: 'card', meta: '♥ Дама', at: { x: 1813.0, z: -45.6, yOff: 0.82 } },
      { id: 'card_diam_a', setId: 'great_deck', name: 'Туз Бубен (подпись С.Б.)', riddle: 'На ящике «на продажу» в комнате Бубен Сёмы.', note: '«Делить джекпот будем ровно на двенадцать».', place: 'Убежище 189 · Бубны', kind: 'world', visual: 'card', meta: '♦ Туз', at: { x: 1838.6, z: -8.7, yOff: 0.62 } },
      { id: 'card_diam_k', setId: 'great_deck', name: 'Король Бубен (подпись Г.О.)', riddle: 'На тумбочке в Номере 3 гостиницы.', note: '«Автомат Судьбы сломан с самого дня пуска, проверяйте кулачок».', place: 'Убежище 189 · Номер 3', kind: 'world', visual: 'card', meta: '♦ Король', at: { x: 1839.0, z: -57.5, yOff: 0.77 } },
      { id: 'card_diam_q', setId: 'great_deck', name: 'Дама Бубен (подпись Т.Д.)', riddle: 'На тумбочке в Номере 4 гостиницы.', note: '«Двенадцать билетов в один конец — и ни капли страха».', place: 'Убежище 189 · Номер 4', kind: 'world', visual: 'card', meta: '♦ Дама', at: { x: 1839.0, z: -38.5, yOff: 0.77 } },
      { id: 'card_club_a', setId: 'great_deck', name: 'Туз Треф (подпись Ф.Т.)', riddle: 'На тумбочке в крыле Треф у Трефиловых.', note: '«Трефы всегда тащат на себе свет и трубы — и в партии тоже».', place: 'Убежище 189 · Трефы', kind: 'world', visual: 'card', meta: '♣ Туз', at: { x: 1846.4, z: -10.4, yOff: 0.72 } },
      { id: 'card_club_k', setId: 'great_deck', name: 'Король Треф (подпись М.В.)', riddle: 'На столе в Архиве ставок (ярус 2).', note: '«Ключ от тайника — в сумме всех двенадцати подписей».', place: 'Убежище 189 · Архив ставок', kind: 'world', visual: 'card', meta: '♣ Король', at: { x: 1878.0, z: -6.6, yOff: 0.82 } },
      { id: 'card_club_q', setId: 'great_deck', name: 'Дама Треф (подпись Л.Р.)', riddle: 'На тумбочке в Номере 5 гостиницы.', note: '«Кто соберёт колоду — доиграет партию за нас».', place: 'Убежище 189 · Номер 5', kind: 'world', visual: 'card', meta: '♣ Дама', at: { x: 1849.0, z: -57.5, yOff: 0.77 } },
    ],
  },
];

export const COLLECTION_BY_ID: Record<CollectionSetId, CollectionSetDef> = Object.fromEntries(
  COLLECTION_SETS.map(s => [s.id, s]),
) as Record<CollectionSetId, CollectionSetDef>;

export const COLLECTION_ITEMS: CollectionItemDef[] = COLLECTION_SETS.flatMap(s => s.items);
export const COLLECTION_ITEM_BY_ID: Record<string, CollectionItemDef> = Object.fromEntries(
  COLLECTION_ITEMS.map(it => [it.id, it]),
);
export const WORLD_COLLECTIBLES: CollectionItemDef[] = COLLECTION_ITEMS.filter(it => it.kind === 'world' && !!it.at);

export const collectionSetById = (id: string): CollectionSetDef | undefined =>
  (COLLECTION_BY_ID as Record<string, CollectionSetDef | undefined>)[id];
export const collectionItemById = (id: string): CollectionItemDef | undefined => COLLECTION_ITEM_BY_ID[id];

/** Семь довоенных книжек-пупсов «Атомчик» (отображаются в единой вкладке «НАХОДКИ» рядом с новыми наборами) */
export interface AtomchikBookDef {
  id: string;
  stat: string;
  name: string;
  riddle: string;
  place: string;
}

export const ATOMCHIK_BOOKS: AtomchikBookDef[] = [
  { id: 'atomchik_str', stat: 'СИЛ', name: '«Атомчик и гиря»', riddle: 'В спортзале или мастерской убежища.', place: 'Убежище 67 / Техярус' },
  { id: 'atomchik_per', stat: 'ВОС', name: '«Атомчик смотрит в перископ»', riddle: 'В радиорубке или у наблюдательного поста.', place: 'Убежище 156' },
  { id: 'atomchik_end', stat: 'ВЫН', name: '«Атомчик бежит кросс»', riddle: 'На стадионе или у плотины.', place: 'Пустошь' },
  { id: 'atomchik_cha', stat: 'ХАР', name: '«Атомчик держит речь»', riddle: 'На сцене «Авроры» или в зале совета.', place: 'Город «Прогресс»' },
  { id: 'atomchik_int', stat: 'ИНТ', name: '«Атомчик чинит ЭВМ»', riddle: 'В архиве или серверной.', place: 'Убежище 174' },
  { id: 'atomchik_agi', stat: 'ЛОВ', name: '«Атомчик прыгает через забор»', riddle: 'В лагере отдыха «Утро».', place: 'Убежище 163' },
  { id: 'atomchik_lck', stat: 'УДЧ', name: '«Атомчик тянет туза»', riddle: 'В Зале Жребия или гостинице.', place: 'Убежище 189' },
];

/** Позиции «Стены трофеев» и стенгазеты «Доска позора» на базе «Атом-Ойл» (бетонная площадка заправки, лицом к базе) */
export const BASE_TROPHY_WALL: { x: number; z: number; r: number; name: string } = {
  x: bySt(4.4, -2.6)[0], z: bySt(4.4, -2.6)[1], r: 2.6, name: 'Стена трофеев',
};
export const BASE_SHAME_BOARD: { x: number; z: number; r: number; name: string } = {
  x: bySt(4.4, 0.4)[0], z: bySt(4.4, 0.4)[1], r: 2.6, name: 'Доска позора',
};

/** Все допустимые титулы из заслуг, их подвариантов и полных наборов находок */
export const ALL_ACH_TITLES: string[] = Array.from(new Set([
  ...ACHIEVEMENTS.flatMap(a => [
    ...(a.reward.title ? [a.reward.title] : []),
    ...(a.variants ? a.variants.map(v => v.title) : []),
  ]),
  ...COLLECTION_SETS.flatMap(s => (s.completeTitle ? [s.completeTitle] : [])),
]));

/** Короткая подпись награды заслуги для всплывашки и карточки браслета */
export function achRewardText(a: AchievementDef, variantId?: string): string {
  const parts: string[] = [];
  const v = variantId && a.variants ? a.variants.find(x => x.id === variantId) : undefined;
  const title = v?.title ?? a.reward.title;
  if (title) parts.push(`титул «${title}»`);
  if (a.reward.patch) parts.push(`нашивка «${a.reward.patch}»`);
  if (a.reward.emote) parts.push(`эмоция «${a.reward.emote}»`);
  if (a.reward.trophy) parts.push(`трофей «${a.reward.trophy}»`);
  if (a.reward.perk) parts.push(a.reward.perk);
  if (a.reward.xp) parts.push(`+${a.reward.xp} опыта`);
  return parts.join(' · ');
}

// ——— Формат сохранений и сети ———
export interface AchProgressSave {
  /** id заслуги → unix ms получения */
  unlocked: Record<string, number>;
  /** id заслуги (№24, №36) → список открытых вариантов */
  variants: Record<string, string[]>;
  /** счётчики прогресса: id заслуги → текущее значение */
  counters: Record<string, number>;
  /** выбранный игроком активный титул */
  title?: string;
}

export interface CollectionFindRecord {
  by: string;
  byId?: string;
  at: number;
}

export interface ShameBoardEntry {
  name: string;
  titles: string[];
  count: number;
}

export interface WorldAchSave {
  /** бандовые заслуги (общие на мир) */
  duoUnlocked: Record<string, number>;
  duoVariants: Record<string, string[]>;
  /** набор → предмет → кто и когда нашёл */
  collections: Record<string, Record<string, CollectionFindRecord>>;
  /** heroId → статистика по Доске позора */
  shameBoard: Record<string, ShameBoardEntry>;
  /** Хаос-мутаторы отключили заслуги в этом мире */
  chaosDisabled?: boolean;
}

export interface ShameLeader {
  heroId: string;
  name: string;
  count: number;
  titles: string[];
}

export interface MsgAchievements {
  personal: AchProgressSave;
  world: WorldAchSave;
  disabled: boolean;
  trophies: string[];
  shameLeaders: ShameLeader[];
}

export const emptyAchProgress = (): AchProgressSave => ({ unlocked: {}, variants: {}, counters: {} });

export const emptyWorldAch = (): WorldAchSave => ({
  duoUnlocked: {},
  duoVariants: {},
  collections: {},
  shameBoard: {},
});

/** Все титулы, открытые игроку с учётом личных, бандовых заслуг и собранных наборов */
export function unlockedTitlesOf(personal: AchProgressSave, world: WorldAchSave): string[] {
  const out = new Set<string>();
  const has = (id: string) => !!personal.unlocked[id] || !!world.duoUnlocked[id];
  for (const a of ACHIEVEMENTS) {
    if (a.variants) {
      const vs = new Set([...(personal.variants[a.id] ?? []), ...(world.duoVariants[a.id] ?? [])]);
      for (const v of a.variants) if (vs.has(v.id)) out.add(v.title);
    } else if (has(a.id) && a.reward.title) {
      out.add(a.reward.title);
    }
  }
  for (const s of COLLECTION_SETS) {
    if (s.completeTitle && isCollectionSetComplete(s.id, world.collections)) out.add(s.completeTitle);
  }
  return [...out];
}

export function isCollectionSetComplete(
  setId: CollectionSetId,
  collections: Record<string, Record<string, CollectionFindRecord>>,
): boolean {
  const def = COLLECTION_BY_ID[setId];
  if (!def) return false;
  const found = collections[setId] ?? {};
  return def.items.every(it => !!found[it.id]);
}

export function sanitizeAchProgress(raw: unknown, titleOverride?: unknown): AchProgressSave {
  const out = emptyAchProgress();
  if (!raw || typeof raw !== 'object') {
    if (typeof titleOverride === 'string' && ALL_ACH_TITLES.includes(titleOverride)) out.title = titleOverride;
    return out;
  }
  const r = raw as Record<string, unknown>;
  if (r.unlocked && typeof r.unlocked === 'object') {
    for (const [k, v] of Object.entries(r.unlocked as Record<string, unknown>)) {
      if (ACH_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) out.unlocked[k] = v;
    }
  }
  if (r.variants && typeof r.variants === 'object') {
    for (const [k, arr] of Object.entries(r.variants as Record<string, unknown>)) {
      const def = ACH_BY_ID[k];
      if (!def?.variants || !Array.isArray(arr)) continue;
      const valid = arr.map(String).filter(id => def.variants!.some(v => v.id === id));
      if (valid.length) out.variants[k] = [...new Set(valid)];
    }
  }
  if (r.counters && typeof r.counters === 'object') {
    for (const [k, v] of Object.entries(r.counters as Record<string, unknown>)) {
      if (ACH_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v >= 0) out.counters[k] = Math.min(1_000_000, v);
    }
  }
  const t = typeof titleOverride === 'string' ? titleOverride : typeof r.title === 'string' ? r.title : '';
  if (t && ALL_ACH_TITLES.includes(t)) out.title = t;
  return out;
}

export function sanitizeWorldAch(raw: unknown, rawCols?: unknown): WorldAchSave {
  const out = emptyWorldAch();
  if (raw && typeof raw === 'object') {
    const r = raw as Record<string, unknown>;
    if (r.duoUnlocked && typeof r.duoUnlocked === 'object') {
      for (const [k, v] of Object.entries(r.duoUnlocked as Record<string, unknown>)) {
        if (ACH_BY_ID[k] && typeof v === 'number' && Number.isFinite(v) && v > 0) out.duoUnlocked[k] = v;
      }
    }
    if (r.duoVariants && typeof r.duoVariants === 'object') {
      for (const [k, arr] of Object.entries(r.duoVariants as Record<string, unknown>)) {
        const def = ACH_BY_ID[k];
        if (!def?.variants || !Array.isArray(arr)) continue;
        const valid = arr.map(String).filter(id => def.variants!.some(v => v.id === id));
        if (valid.length) out.duoVariants[k] = [...new Set(valid)];
      }
    }
    if (r.shameBoard && typeof r.shameBoard === 'object') {
      for (const [hid, entry] of Object.entries(r.shameBoard as Record<string, unknown>)) {
        if (!entry || typeof entry !== 'object') continue;
        const e = entry as Record<string, unknown>;
        const titles = Array.isArray(e.titles) ? [...new Set(e.titles.map(String).filter(t => ALL_ACH_TITLES.includes(t)))] : [];
        if (titles.length) out.shameBoard[hid] = { name: String(e.name || 'Житель').slice(0, 24), titles, count: titles.length };
      }
    }
    if (r.chaosDisabled === true) out.chaosDisabled = true;
  }
  const colSource = (rawCols && typeof rawCols === 'object' ? rawCols : (raw as Record<string, unknown> | null)?.collections) as Record<string, unknown> | undefined;
  if (colSource && typeof colSource === 'object') {
    for (const [sid, items] of Object.entries(colSource)) {
      const sdef = collectionSetById(sid);
      if (!sdef || !items || typeof items !== 'object') continue;
      const bucket: Record<string, CollectionFindRecord> = {};
      for (const [iid, rec] of Object.entries(items as Record<string, unknown>)) {
        if (!sdef.items.some(x => x.id === iid) || !rec || typeof rec !== 'object') continue;
        const rv = rec as Record<string, unknown>;
        bucket[iid] = {
          by: String(rv.by || 'Банда').slice(0, 24),
          ...(typeof rv.byId === 'string' && rv.byId ? { byId: rv.byId } : {}),
          at: typeof rv.at === 'number' && Number.isFinite(rv.at) ? rv.at : Date.now(),
        };
      }
      if (Object.keys(bucket).length) out.collections[sid] = bucket;
    }
  }
  return out;
}
