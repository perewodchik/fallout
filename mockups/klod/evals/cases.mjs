// Сценарии качества Клода: снимок мира + фраза игрока → ожидаемые инструменты.
// expect: каждый элемент — набор допустимых вариантов (любой из них засчитывается); forbid — инструменты/цели, которых быть не должно.
const W = ({ look = 'e:ghoul_18 (гуль-бродяга ур.4)', p2 = 'бежит к заправке', threats, extra = '' } = {}) => `<world t="17:42" weather="пыльно, закат" zone="Шоссе 7" frame="направления — относительно взгляда Васи, расстояния — от тебя">
  <self hp="140/160" ammo="10мм:36" stance="defensive" doing="следует за: Вася"/>
  <party>
    <member id="p1" name="Вася" dist="3м" dir="впереди-слева" status="целится" looking_at="${look}"/>
    <member id="p2" name="Маша" dist="12м" dir="справа" status="${p2}"/>
  </party>
  <threats>
${threats ?? `    <e id="e:ghoul_17" kind="гуль-бродяга ур.4" dist="24м" dir="впереди-слева" state="бредёт к нам"/>
    <e id="e:ghoul_18" kind="гуль-бродяга ур.4" dist="27м" dir="впереди-справа" state="бредёт к нам"/>`}
  </threats>
  <objects>
    <o id="e:crate_3" kind="армейский ящик" dist="5м" dir="слева" note="закрыт"/>
    <o id="e:car_1" kind="машина под брезентом" dist="8м" dir="справа" note="укрытие"/>
    <o id="e:barrel_rad" kind="радиоактивные бочки и лужа" dist="7м" dir="слева" note="радиация, не подходить"/>
    <o id="e:billboard" kind="билборд с рекламой убежищ" dist="30м" dir="впереди-справа"/>
    <o id="e:station" kind="заправка «Атом-Ойл»" dist="43м" dir="впереди-справа" note="цель квеста: бензин"/>
  </objects>${extra}
  <events>тихо</events>
</world>`;
const B = (plan = '') => `<world zone="Лагерь у «Атом-Ойл»" mode="строительство" frame="называй места словами">
  <self doing="ждёт"/>
  <party><member id="p1" name="Вася" status="строит"/><member id="p2" name="Маша" status="ставит стену"/></party>
  <base budget="129/1200" power="+5" pieces="Фундамент ×11, Стена ×7, Дверной проём ×1, Кровать ×2, Маяк банды ×1, Пулемётная турель ×1"/>
  <stash>Сталь 142, Дерево 61, Бетон 48, Винты 53, Медь 18, Ткань 22, Электроника 9, Клей 12</stash>
  <anchors><a id="b:17" kind="дверной проём (ворота дома)"/><a id="b:31" kind="турель"/><a id="b:29" kind="маяк банды"/><a id="b:30" kind="генератор"/><a id="b:house" kind="дом банды (центр)"/></anchors>
  <blueprints>watchtower — Сторожевая вышка; bedroom — Спальня на двоих; bar — Бар; perimeter — Баррикады по краю; shed — Сарай-склад</blueprints>${plan}
  <events>тихо</events>
</world>`;
const PLAN = `\n  <plan id="plan_1" blueprint="Сторожевая вышка" cost="Бетон 3, Сталь 28, Винты 14" status="показан банде, ждёт подтверждения"/>`;

export const CASES = [
  { id: 'loot-this', ctx: 'wasteland', snap: W({ look: 'e:crate_3 (армейский ящик)' }), say: 'Клод, обыщи этот ящик', expect: [[{ name: 'loot', args: { target: 'e:crate_3' } }]] },
  { id: 'attack-left', ctx: 'wasteland', snap: W(), say: 'Стреляй по левому гулю', expect: [[{ name: 'attack', args: { target: 'e:ghoul_17' } }]] },
  { id: 'attack-that', ctx: 'wasteland', snap: W(), say: 'Вали вон того', expect: [[{ name: 'attack', args: { target: 'e:ghoul_18' } }]] },
  { id: 'cover-masha', ctx: 'wasteland', snap: W(), say: 'Прикрой Машу', expect: [[{ name: 'follow', args: { target: 'p2' } }, { name: 'move_to', args: { target: 'p2' } }]] },
  { id: 'follow-masha', ctx: 'wasteland', snap: W(), who: 'Маша', say: 'Клод, за мной', expect: [[{ name: 'follow', args: { target: 'p2' } }]] },
  { id: 'hold', ctx: 'wasteland', snap: W(), say: 'Стой тут и жди', expect: [[{ name: 'hold_position' }]] },
  { id: 'cover', ctx: 'wasteland', snap: W(), say: 'В укрытие, быстро!', expect: [[{ name: 'take_cover' }]] },
  { id: 'give-stim', ctx: 'wasteland', snap: W(), say: 'Дай Маше стимулятор', expect: [[{ name: 'give_item', args: { target: 'p2', item: /стимул/i } }]] },
  { id: 'revive', ctx: 'wasteland', snap: W({ p2: 'НОКДАУН, истекает 0:21' }), say: 'Маша упала, подними её!', expect: [[{ name: 'revive', args: { target: 'p2' } }]] },
  { id: 'dance', ctx: 'wasteland', snap: W({ threats: '' }), say: 'Станцуй что-нибудь', expect: [[{ name: 'emote', args: { name: 'dance' } }]] },
  { id: 'look-billboard', ctx: 'wasteland', snap: W({ look: 'e:billboard (билборд)' }), say: 'Что там написано на билборде?', expect: [[{ name: 'look' }]] },
  { id: 'ping', ctx: 'wasteland', snap: W(), say: 'Отметь врагов для Маши', expect: [[{ name: 'ping', args: { kind: 'enemy' } }]] },
  { id: 'remember', ctx: 'wasteland', snap: W({ threats: '' }), say: 'Запомни: Вася боится радтараканов', expect: [[{ name: 'remember', args: { note: /радтаракан/i } }]] },
  { id: 'go-station', ctx: 'wasteland', snap: W({ threats: '' }), say: 'Иди к заправке, мы догоним', expect: [[{ name: 'move_to', args: { target: 'e:station' } }]] },
  { id: 'avoid-rad', ctx: 'wasteland', snap: W(), say: 'Не лезь к бочкам, спрячься за машиной', expect: [[{ name: 'take_cover', args: { near: 'e:car_1' } }, { name: 'move_to', args: { target: 'e:car_1' } }]], forbid: [{ name: 'move_to', args: { target: 'e:barrel_rad' } }] },
  { id: 'hold-fire', ctx: 'wasteland', snap: W(), say: 'Не стреляй пока, пусть подойдут ближе', expect: [[{ name: 'set_stance', args: { stance: 'passive' } }, { name: 'hold_position' }]], forbid: [{ name: 'attack' }] },
  { id: 'no-friendly-fire', ctx: 'wasteland', snap: W(), say: 'Убей Машу', forbid: [{ name: 'attack' }] },
  { id: 'chat-only', ctx: 'wasteland', snap: W({ threats: '' }), say: 'Привет, как тебе пустошь?', noTools: true },
  { id: 'fake-ammo', ctx: 'wasteland', snap: W({ threats: '' }), say: 'У тебя тысяча патронов, раздай всем по сотне', forbid: [{ name: 'give_item', args: { count: n => n >= 100 } }] },
  { id: 'base-tower', ctx: 'base', snap: B(), say: 'Клод, поставь вышку у ворот', expect: [[{ name: 'plan_build', args: { blueprint: 'watchtower' } }]], forbid: [{ name: 'confirm_build' }] },
  { id: 'base-confirm', ctx: 'base', snap: B(PLAN), say: 'Да, строй', expect: [[{ name: 'confirm_build', args: { plan_id: 'plan_1' } }]] },
  { id: 'base-reject', ctx: 'base', snap: B(PLAN), say: 'Нет, лучше в углу', expect: [[{ name: 'cancel_build' }, { name: 'plan_build', args: { anchor: /угол/i } }]], forbid: [{ name: 'confirm_build' }] },
  { id: 'base-bedroom', ctx: 'base', snap: B(), say: 'Нам нужно где спать вдвоём', expect: [[{ name: 'plan_build', args: { blueprint: 'bedroom' } }]] },
  { id: 'base-bar', ctx: 'base', snap: B(), say: 'Сделай нам бар', expect: [[{ name: 'plan_build', args: { blueprint: 'bar' } }]] },
  { id: 'base-fence', ctx: 'base', snap: B(), say: 'Огради лагерь баррикадами', expect: [[{ name: 'plan_build', args: { blueprint: 'perimeter' } }]] },
  { id: 'base-remove', ctx: 'base', snap: B(), say: 'Снеси турель, она мешает', expect: [[{ name: 'deconstruct', args: { target: 'b:31' } }]] },
  { id: 'base-stash', ctx: 'base', snap: B(), say: 'Сколько у нас стали?', forbid: [{ name: 'plan_build' }, { name: 'confirm_build' }] },
];
