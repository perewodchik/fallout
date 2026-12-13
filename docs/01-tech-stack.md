# 01. Технологический стек: движки и библиотеки

## Вывод сразу
**Рекомендация:** Three.js + **React Three Fiber** (R3F) + **drei** + **@react-three/rapier** (физика) +
**@react-three/postprocessing** + **Colyseus** (сервер комнат по WebSocket в локалке) + Vite + TypeScript.
Модели — Blender → glTF/GLB, анимации — Mixamo/свои, текстуры — KTX2.

Почему не «голый three.js»: R3F даёт компонентную сцену (как в Unity-префабах), drei — сотни готовых
штук (камеры, LOD, инстансинг, загрузка, окружение, тени), rapier — нормальная физика машин и рэгдолла,
postprocessing — та самая «картинка» (bloom, цветокоррекция, SSAO, плёночное зерно).

## Сравнение движков

| Вариант | Плюсы | Минусы | Для нас |
|---|---|---|---|
| **Three.js + R3F экосистема** | Самая большая экосистема, гибкость, many примеров, легко делать UI на React, WebGPU-рендерер появился в three | Движок «собираешь сам»: сеть, ECS, сохранения пишем сами | ✅ **Выбор** |
| **Babylon.js** | «Батарейки в комплекте»: Havok-физика, GUI, инспектор, NodeMaterial, хорошая производительность | Меньше community-ассетов, свой UI-подход, меньше готовых R3F-подобных удобств | 🟡 Сильная альтернатива, если команда не любит React |
| **PlayCanvas** | Визуальный онлайн-редактор, отличная производительность, движок MIT | Редактор облачный, основной workflow через их сервис; сеть всё равно своя | 🟡 Если нужен редактор уровней для не-программистов |
| **Needle Engine** | Делать сцены в Unity/Blender и экспортировать в three.js | Лицензирование, ещё одна прослойка | ⚪ Можно для пайплайна уровней |
| **Unity WebGL / Godot Web** | Полноценные редакторы | Тяжёлые билды, долгий старт, сеть в браузере ограничена | ❌ |

Источники сравнений: [utsubo — Three.js vs Babylon.js vs PlayCanvas 2026](https://www.utsubo.com/blog/threejs-vs-babylonjs-vs-playcanvas-comparison),
[cinevva — Web game engines 2026](https://app.cinevva.com/blog/2026-06-09-web-game-engines-2026-comparison) (их собственный движок на three.js — делать поправку).

## Конкретные библиотеки

### Рендер и сцена
| Библиотека | Для чего |
|---|---|
| `three` | рендер (WebGL2; позже `WebGPURenderer`) |
| `@react-three/fiber` | React-рендерер для three |
| `@react-three/drei` | камеры, `useGLTF`, `Instances`, `Detailed` (LOD), `Environment`, `Sky`, `Text`, `KeyboardControls`, `PointerLockControls`, `BakeShadows`, `Html` |
| `@react-three/postprocessing` / `postprocessing` | Bloom, Vignette, Noise (зерно), ToneMapping, SMAA, N8AO (SSAO), ChromaticAberration для радиации |
| `three-mesh-bvh` | быстрые рейкасты (стрельба, видимость ИИ) |
| `three-stdlib` | загрузчики, утилиты |
| `@pmndrs/assets` / Poly Haven HDRI | окружение |
| `maath` | сглаживание, easing |
| `three-custom-shader-material` | свои шейдеры поверх стандартных (ржавчина, радиационное свечение) |
| `@takram/three-clouds` / `@takram/three-atmosphere` | небо/облака (опционально, проверить производительность) |

### Физика
| Вариант | Почему |
|---|---|
| **Rapier** (`@react-three/rapier` / `@dimforge/rapier3d-compat`) ✅ | WASM, быстрый, детерминированный, есть **Raycast Vehicle Controller** и character controller, joints для рэгдолла. Работает и в Node (сервер). |
| Jolt (`jolt-physics` WASM) | ещё мощнее для машин, но меньше обвязки |
| cannon-es | проще, медленнее — не берём |

### Анимация персонажей
- Скелет Mixamo-совместимый, один риг на всех гуманоидов → общие анимации.
- `AnimationMixer` + свой слой: нижняя часть тела (ходьба) и верх (прицел) раздельно (additive/masked).
- IK для прицеливания и ног: `three/examples/jsm/animation/CCDIKSolver` или своя двухкостная IK.
- Рэгдолл: Rapier joints по костям.

### Сеть
| Библиотека | Для чего | Решение |
|---|---|---|
| **Colyseus** | авторитетные комнаты, синхронизация схемы состояния (дельты), Node.js | ✅ основа: в LAN WebSocket даёт 1–5 мс, этого хватает |
| geckos.io | «UDP» поверх WebRTC DataChannel, неупорядоченная доставка | 🟡 позже для позиций, если будут проблемы с head-of-line |
| PeerJS / simple-peer | P2P без сервера | ❌ нужен сигналинг, нет авторитета |
| `msgpackr` | компактная сериализация своих сообщений | ✅ |
| `bonjour-service` (mDNS) | авто-поиск хоста в локалке | ✅ |

Источники: [geckos.io](https://github.com/geckosio/geckos.io), [cinevva — How to make a multiplayer browser game](https://app.cinevva.com/guides/multiplayer-browser-game),
[обсуждение geckos vs colyseus](https://phaser.discourse.group/t/geckos-vs-colyseus/10383).

**Почему не чистый браузер без сервера?** Браузер не может слушать порт. Поэтому хост запускает маленькое
Node-приложение (или упакованный `.exe` через **Electron/Tauri+sidecar**), которое: раздаёт клиент по `http://192.168.x.x:7777`
и держит игровую комнату. Друг (или 2–3 друга, максимум 4 игрока) просто открывает ссылку/QR-код. См. [03-networking.md](03-networking.md).

### Логика и данные
| Библиотека | Для чего |
|---|---|
| `bitecs` или `koota` (pmndrs) | ECS для сущностей мира (NPC, пули, лут) на сервере и клиенте |
| `zustand` | состояние UI на клиенте |
| `zod` | валидация данных (предметы, квесты) и сетевых сообщений |
| `yuka` | ИИ: steering, навигационный граф, FSM, восприятие |
| `recast-navigation` (WASM) | навмеши (генерация из уровня, поиск пути толпы) |
| `inkjs` (Ink) или `yarn-bound` | диалоги и ветвления |
| `howler.js` или WebAudio через three `PositionalAudio` | звук |
| `idb-keyval` | сохранения у хоста в IndexedDB; на Node — файлы JSON |

### UI
- React + CSS-модули/Tailwind, шрифты VT323 / Share Tech Mono (OFL) для ламповых экранов.
- Экран браслета — отдельный React-компонент, рендерится и в 2D-оверлей, и в текстуру на модели руки (`drei <Html transform>` или RenderTexture).
- `leva` — дебаг-панель для подбора параметров.

### Инструменты контента
- **Blender** (модели, раскладка уровней) → экспорт GLB, `gltf-transform` (сжатие Draco/Meshopt, KTX2).
- **Triplex** / **R3F editor** — визуальная правка R3F-сцен (опционально).
- Ассеты-основа (CC0): **Quaternius** (люди, анимации, машины, оружие), **Poly Haven** (реальные PBR-модели, текстуры, HDRI), **Kenney**, **ambientCG**. Список и пайплайн — [09-assets.md](09-assets.md).
- Персонажи: Quaternius Universal Base Characters + Universal Animation Library (один скелет), комбинезон — шейдером (см. [06-art-direction.md](06-art-direction.md)).
- Генерация 3D из картинки (Meshy/Tripo и т. п.) — для пропсов, с ручной чисткой.

### Сборка
- Vite + TypeScript, pnpm-монорепозиторий (`client`, `server`, `shared`).
- Vitest для логики, Playwright для smoke-тестов клиента.

## Итоговая схема
```
[Браузер игрока]  React UI ─ R3F сцена ─ Rapier(клиент, предсказание) ─ colyseus.js
        ▲   ws://192.168.1.10:7777
        ▼
[ПК хоста: Node]  Colyseus Room ─ Rapier(авторитет) ─ ECS ─ ИИ (yuka+recast) ─ Сохранения JSON
                  + раздача статики клиента (express) + mDNS-объявление
```
