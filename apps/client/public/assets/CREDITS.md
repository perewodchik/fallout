# Ассеты игры — авторы и лицензии

Все ассеты — **CC0 1.0 (общественное достояние)**: https://creativecommons.org/publicdomain/zero/1.0/
Источник и пайплайн — `mockups/assets/` и [docs/09-assets.md](../../../../docs/09-assets.md); новые ассеты записывать сюда.

## Quaternius — https://quaternius.com
- `chars/Superhero_Male_FullBody.glb`, `chars/Superhero_Female_FullBody.glb`, `chars/Hair_*.glb` — Universal Base Characters (Standard)
- `chars/anims.glb` — Universal Animation Library (Standard)
- `weapons/revolver44.glb`, `sawnoff.glb`, `shotgun.glb`, `smg.glb`, `rifle.glb`, `hunting.glb` — Ultimate Gun Pack (получен из npm-пакета `@idutta2007/guns`, нормализован)
- `creatures/wolf.glb`, `crab.glb`, `bat.glb`, `stag.glb`, `robots/robot_gunner.glb`, `robot_flyer.glb`, `robot_large.glb` — животные и роботы Quaternius (страницы Poly Pizza; получены из npm-пакета `@netforge/asset-library-files`)

## Kenney — https://kenney.nl
- `robots/robot_helper.glb` — RobotExpressive, Tomás Laulhé (Quaternius), выражения лица — Don McCurdy; CC0 1.0 (https://github.com/mrdoob/three.js/tree/dev/examples/models/gltf/RobotExpressive); перекрашен, шапки и детали свои: «Нянька» 163-го, банкомёты 189-го
- `robots/turret_double.glb` — турель (Poly Pizza; из npm-пакета `@netforge/asset-library-files`)

## Poly Haven — https://polyhaven.com
- `props/old_gas_mask.glb` — Old Gas Mask (противогазы рейдеров)
- `props/service_pistol.glb` — Service Pistol (модель оружия «Пистолет охраны 10мм»)
- `props/*.glb` поверхности (M4): Barrel 01, Barrel 03, Shelf 01, Television 01, Wooden Table 03, Caged Hanging Light, Concrete Road Barrier, Dead Tree Trunk 02, Dry Branches Medium 01, Fire Hydrant, Metal Jerrycan, Metal Tool Chest, Namaqualand Boulder 02 и 05, Old Military Crate, Old Tyre, Portable Generator, Propane Tank, Rusted Wheel Rim 01, Street Lamp 01, Tool Cart, Utility Box 01, Vintage Radio Transceiver, Wild Rooibos Bush, Wooden Military Crate, Wooden Picnic Table, Worn Metal Rack
- `tex/*` (Diffuse, ARM, нормали GL; пересжаты в WebP): Dry Ground Rocks, Sand 01, Road Damaged, Rusty Corrugated Iron, Cracked Concrete Wall, Weathered Planks, Rusty Metal 02, Painted Metal Shutter, Metal Plate
- `props/*.glb` города «Прогресс» (19.12.2026; из glTF 1k упакованы в GLB с WebP 512 своим упаковщиком, лишние варианты из файлов убраны): Metal Trash Can (чистый вариант без крышки), Outdoor Table Chair Set 01, Mid Century Lounge Chair, Shrub 02 (вариант b), Flower Gazania (варианты a–d), Planter Box 01
- `tex/*` города «Прогресс» (19.12.2026, Diffuse, ARM, нормали GL; WebP 1k): White Stucco 02, Yellow Plaster, Terrazzo Tiles, Herringbone Brick, Clay Roof Tiles 02, Large Red Bricks
- Шпиль «Прогресса» (20.12.2026; модели — glTF 1k упакованы в GLB с WebP 512 и упрощены, фактуры — Diffuse, ARM, нормали GL в WebP): `props/*.glb` Ceramic Vase 01, Coffee Table Round 01, Dining Chair 02, Old Bed Frame, Side Table 01, Standing Picture Frame 01, Vintage Grandfather Clock 01, Wooden Bookshelf Worn; `tex/*` Black Walnut Veneer 01, Herringbone Parquet, Marble 01, Velour Velvet
- `tex/*` города «Прогресс» (19.12.2026, Diffuse, ARM, нормали GL; WebP 1k): White Stucco 02, Yellow Plaster, Terrazzo Tiles, Herringbone Brick, Clay Roof Tiles 02, Large Red Bricks, Sandstone Blocks 08 (облицовка и цоколь Арки)
- `tex/gravelly_sand_*` (19.12.2026, Diffuse, ARM, нормали GL; WebP 1k) — Gravelly Sand (Dario Barresi): песок с камешками снаружи стены «Прогресса» (wasteGround.ts)
- `tex/rock_boulder_dry_*` (19.12.2026, Diffuse, ARM, нормали GL; WebP 1k) — Rock Boulder Dry (Dimitrios Savva, Rico Cilliers): валуны пустоши (rockMat в Wasteland.tsx)
- `tex/cobblestone_floor_13_*` (20.12.2026, Diffuse, ARM, нормали GL; WebP 1k) — Cobblestone Floor 13 (Rob Tuytel): брусчатка посёлков долины — улица Сухого Ключа, круг у костра Холмов, улица Горы Мусора (groundMaterial в Wasteland.tsx)
- `tex/asphalt_02_*` (20.12.2026, Diffuse, ARM, нормали GL; WebP 1k) — Asphalt 02 (Rob Tuytel): выгоревший асфальт дорог пустоши (groundMaterial в Wasteland.tsx)
- `tex/rocky_trail_02_*` (20.12.2026, Diffuse, ARM, нормали GL; WebP 1k) — Rocky Trail 02 (Amal Kumar): утоптанная земля дворов посёлков (groundMaterial в Wasteland.tsx)
- `hdri/wasteland_clouds_puresky_2k.hdr` — Wasteland Clouds (Pure Sky), небо поверхности

- `props/*.glb` убежища: Arm Chair 01, Cardboard Box 01, Desk Lamp Arm 01, Drawer Cabinet, Fire Alarm, Hand Truck, Industrial Storage Cart, Industrial Wall Lamp, Korean Fire Extinguisher 01, Medical Box, Metal Office Desk, Metal Stool 01, Metal Toolbox, Potted Plant 02, Power Box 01, School Chair 01, Security Camera 01, Sofa 02, Steel Frame Shelves 03, Vintage Telephone Wall Clock, Wall Clock, Wheelchair 01 (упрощены, текстуры пересжаты в WebP; на крышке Medical Box английская надпись заменена на «АПТЕЧКА», на Korean Fire Extinguisher 01 — «ОГНЕТУШИТЕЛЬ» и своя бирка проверки, на Fire Alarm — «ТЯНИ ВНИЗ», буквы нарисованы шрифтом DejaVu Sans Bold, свободная лицензия Bitstream Vera)

## Звуки — https://opengameart.org (`sfx/*.ogg`: вырезаны из наборов, приведены к одной громкости)
- The Free Firearm Sound Library — выстрелы
- rubberduck: 80 CC0 creature SFX, 100 CC0 metal and wood SFX, 100 CC0 SFX, 100 CC0 SFX #2, 75 CC0 breaking / falling / hit SFX, 30 CC0 SFX loops, 80 CC0 RPG SFX, 25 CC0 bang / firework SFX — удары, механизмы, фон, твари
- Monster Sound Effects Pack; Zombies Sound Pack — гули и звери
- Fantozzi's Footsteps — шаги
- 37 hits/punches (independent.nu); Impact (qubodup); Swish — bamboo stick weapon swhoshes — удары и замахи
- Male Grunt/Yelling sounds (две лицензии, CC0 или OGA-BY — берём по CC0); RPG Sound Pack (artisticdude); 50 RPG sound effects (Kenney)
- Gun reload sounds; wind1; Heartbeat sounds
- Моторы машин — свои, синтезированы скриптом `apps/client/tools/engine/make.py`

## Свои текстуры (CC0, нарисованы скриптом из шума, без чужих картинок)
- `tex/*` (Diffuse, ARM, нормали GL; WebP 1k) — скрипт `apps/client/tools/tex/make.py`, 18.12.2026: шифер (slate_corrugated), профлист под краску (corrugated_painted), силикатный кирпич (silicate_brick), старый асфальт (asphalt_cracked), бетонная панель (concrete_panel), облезлая штукатурка (plaster_peeling), крашеный металл со сколами (paint_chipped_metal), оцинковка (galvanized_sheet), фанера (plywood), брезент (tarp_canvas), кафель (tile_ceramic), линолеум (linoleum_worn), рубероид (roofing_felt), щебень (gravel_fine), брусчатка (cobblestone), пересохшая глина (cracked_mud), доски под облезлой краской (wood_painted_peeling); 22.12.2026: песок пустоши с рябью и галькой (wasteland_sand), каменистый суглинок пустоши (wasteland_loam)

## Шрифты (SIL Open Font License 1.1 — единственное исключение из CC0)
- Iosevka — Belleve Invis (npm `@fontsource/iosevka`)
- Oswald — The Oswald Project Authors (npm `@fontsource/oswald`)

## kazuma — https://poly.pizza/u/kazuma
- `vehicles/strekoza.glb` — Helicopter (CC0 1.0, https://poly.pizza/m/EQJ2MECUbx), перекрашен в игре, винт крутится отдельно

## CreativeTrio — https://poly.pizza/u/CreativeTrio
- `props/safe.glb` — Safe (CC0 1.0, https://poly.pizza/m/N4egHD2Vms): сейф каравана «Золотой Телец» (Heists.tsx), перекрашен в игре

## hat_my_guy — https://poly.pizza/u/hat_my_guy
- `props/gold.glb` — Gold Bars (CC0 1.0, https://poly.pizza/m/O8IbRMytLf): слитки в ящиках банка «Первый Атомный» (Bank.tsx), цвет ставит игра
