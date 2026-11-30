# RESEARCH: Open-source pathfinding для Decentraland SDK — использование и JS/TS-порты

Дата проверки: 19 октября 2026 года.
Проект Kata: JS Game Systems porting.
Теги: research, pathfinding, navigation, decentraland, js-ts, porting.

## Запрос и границы

Найти современные и проверенные open-source решения навигации для Decentraland SDK7: непосредственно подключаемые JS/TS-библиотеки, источники для портирования и инструменты подготовки данных. Нужны сложная геометрия, этажи, мосты, склоны, динамические препятствия и отдельное рассмотрение свободного движения в объёме. Исследование продолжает контекст работ пользователя по HTN и физике; быстрые локальные алгоритмы без ML/LLM. Рассматривается одна текущая сцена; конкуренция соседних scene runtime не является предпосылкой оценки.

Исследование проведено с тремя саб-агентами: navmesh/готовые библиотеки; альтернативные алгоритмы/объёмная навигация; ограничения SDK/crowd avoidance. Эта запись сохраняет материалы и рекомендации. Библиотеки не устанавливались в SDK-сцену, интеграционные тесты и собственные замеры не выполнялись. «Кандидат для SDK» не означает доказанную совместимость.

## Основной вывод

1. Первым проверить **navcat** с заранее подготовленным navmesh и небольшим адаптером SDK7. Это наиболее прямой JS/TS-путь к развитой навигации без первоначального большого порта.
2. **Recast/Detour** использовать как зрелый эталон и offline-генератор. Recast существует самостоятельно вне Unity.
3. Для самостоятельного алгоритмического TS-порта выделить **Polyanya**: поиск any-angle путей по полигональной карте.
4. Для свободного полёта/плавания отдельно исследовать **Sparse Voxel Octree + Lazy Theta***.
5. **ORCA/RVO2** добавлять отдельным модулем, если встроенного crowd avoidance недостаточно. Это локальное движение, а не замена поиска маршрута.

Это инженерные рекомендации по результатам исследования, а не уже принятые технические решения проекта.

## Как устроена задача

A* — алгоритм поиска по графу. Граф может представлять клетки, полигоны navmesh, комнаты или узлы octree. Развитая навигационная система вполне может использовать A* внутри. Выбор представления мира зачастую важнее замены поискового алгоритма.

| Слой | Назначение |
|---|---|
| Геометрическое представление | Проходимые поверхности/объёмы, радиус и рост агента, уклоны и clearance |
| Глобальный поиск | Последовательность областей и переходов до цели |
| Геометрия пути | Funnel/string pulling, сглаживание, восстановление высоты |
| Локальное движение | Steering и обход движущихся агентов |
| Исполнение переходов | Дверь, прыжок, лестница, лифт, телепорт |
| Physics/controller | Контакт с поверхностью, коллизии, падение и фактическое перемещение |

**Surface 3D:** лестницы, мосты над дорогой, склоны и перекрывающиеся этажи. Обычно подходит navmesh.

**Volume 3D:** дрон облетает колонну сверху, снизу и сбоку; существо плавает внутри пещеры. Нужна карта свободного объёма. Наличие Vec3 или этажей не превращает surface planner в volumetric planner.

## Готовые библиотеки и доноры

| Решение | Язык / лицензия | Возможности | Применение и ограничения |
|---|---|---|---|
| [navcat](https://github.com/isaac-mason/navcat) | JS/TS, MIT | Генерация и запросы navmesh, tiles, несколько этажей, costs/filters, off-mesh links, crowd, сериализация JSON | Первый кандидат для прямой адаптации. Ядро независимо от движка; Three.js optional. Молодой pre-1.0 проект |
| [Recast/Detour](https://github.com/recastnavigation/recastnavigation) | C++, Zlib | Recast bake; Detour queries/pathfinding; TileCache; Crowd | Эталон, offline tooling и донор runtime. Не зависит от Unity |
| [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) | WASM с JS/TS API, MIT | Bindings Recast/Detour, генерация, queries, crowd, временные препятствия | Готовый Node/build инструмент. SDK runtime WASM необходимо проверить отдельно |
| [three-pathfinding](https://github.com/donmccurdy/three-pathfinding) | JS, MIT | Поиск по готовому navmesh, A* + funnel, movement clamping | Простой baseline статичной навигации. Нужна адаптация Three.js math/geometry; сам не является полноценным Recast baker |
| [Yuka](https://github.com/Mugen87/yuka) | JS, MIT | Navmesh queries, графы, steering и AI-примитивы | Независима от рендера; Recast-подобный bake геометрии нужно обеспечить отдельно |
| [recast4j](https://github.com/recast4j/recast4j) | Java, Zlib | Recast/Detour, динамический navmesh поверх сохранённых voxel-данных | Донор выборочного порта динамики и offline-инструментов |
| [DotRecast](https://github.com/ikpil/DotRecast) | C#, Zlib | Recast/recast4j family, dynamic navmesh, crowd, tilecache | Донор кода; не npm-зависимость для SDK |
| [vleue/polyanya](https://github.com/vleue/polyanya) | Rust, MIT OR Apache-2.0 | Any-angle поиск, слои, перекрытия, направленные и условные переходы | Кандидат на TS-порт поискового ядра; browser WASM demos не доказывают SDK compatibility |
| [landmass](https://github.com/andriyDev/landmass) | Rust, MIT OR Apache-2.0 | Поиск, упрощение пути, steering и local avoidance; отдельное Bevy-подключение | Донор полной navigation architecture; перенос шире порта одного алгоритма |
| [Rerecast](https://github.com/janhohenheim/rerecast) | Rust, MIT OR Apache-2.0 | Генератор polygon/detail navmesh; интеграции с Polyanya/landmass | Современный offline baker; сам по себе не поисковый runtime |

### Navcat: основной кандидат

Автор recast-navigation-js рекомендует рассмотреть navcat, продолжая поддерживать WASM-проект. Это JS-библиотека на основе Recast-подхода, с независимым от рендера ядром и отдельным entrypoint navcat/three. Базовая математическая зависимость — mathcat.

Есть примеры doors and keys, area filters/costs, dynamic obstacles/navmesh, разных размеров агентов, crowd stress test, flow fields, off-mesh connections, загрузки пользовательского navmesh. JSON-сериализация удобна для asset pipeline.

Off-mesh links и hooks исполнения перехода хорошо стыкуются с HTN: маршрут доводит агента до перехода, а игровая логика выполняет OpenDoor, ClimbLadder, Jump или Teleport. Наличие link не реализует анимацию, ожидание лифта и физику автоматически.

По проверенному package/changelog текущая версия **0.4.1**. Первые релизы обозначены alpha; до v1 несовместимые изменения допускаются в minor-релизах. Нужны pin версии, адаптер и проверки геометрии. Crowd avoidance использует velocity sampling; называть его ORCA оснований нет.

Источники: [README](https://github.com/isaac-mason/navcat), [package.json](https://github.com/isaac-mason/navcat/blob/main/package.json), [changelog](https://github.com/isaac-mason/navcat/blob/main/CHANGELOG.md), [сравнение библиотек](https://github.com/isaac-mason/navcat#how-does-navcat-compare-to-other-libraries), [obstacle avoidance API](https://navcat.dev/docs/modules/navcat_blocks.obstacleAvoidance.html).

### Recast: зрелая основа вне Unity

Recast получает треугольники геометрии, строит многослойное heightfield-представление и выделяет проходимые полигоны. Параметры включают радиус/рост агента, допустимые ступени и уклоны. Detour выполняет runtime-поиск и пространственные запросы. Crowd и TileCache — отдельные модули.

Это позволяет готовить навигационные данные независимо от внутреннего NavMesh Unity. При переносе можно ограничиться runtime-частью Detour, сохранив генерацию вне сцены; портировать весь генератор не обязательно.

Временные препятствия TileCache и обновление затронутых tiles не равнозначны поддержке произвольной непрерывно деформирующейся геометрии. В WASM-обёртке документированы box/cylinder temporary obstacles. Топологические изменения и локальное уклонение NPC — разные задачи.

Источники: [Recast/Detour](https://github.com/recastnavigation/recastnavigation), [temporary obstacles](https://github.com/isaac-mason/recast-navigation-js#temporary-obstacles).

## Алгоритмические направления

### Polyanya

Обычная схема «A* по полигонам → funnel» сначала выбирает corridor полигонов, затем распрямляет путь внутри него. Этот corridor не обязательно содержит глобально кратчайший геометрический путь.

Polyanya ищет по интервалам на границах полигонов и даёт оптимальный any-angle путь в условиях исходной planar polygonal model. Гарантию нельзя автоматически переносить на произвольные наклонные поверхности, weighted layers и пользовательские игровые переходы.

Rust-реализация vleue/polyanya имеет тесты, бенчмарки, WASM demos и multi-layer support: этажи/мосты, one-way layers, включение/выключение и разные стоимости. Основа поиска остаётся плоской/слоистой, не объёмной. Это наиболее интересный самостоятельный ground-navigation порт, если важны собственное ядро и качество маршрутов.

Источники: [Compromise-free Pathfinding on a Navigation Mesh, IJCAI 2017](https://www.ijcai.org/proceedings/2017/0070.pdf), [Rust implementation](https://github.com/vleue/polyanya), [Bevy navmesh API](https://docs.rs/vleue_navigator/latest/vleue_navigator/struct.NavMesh.html).

### Sparse Voxel Octree + Lazy Theta*: полёт/плавание

SVO хранит большие пустые области крупными ячейками, а пространство рядом со сложной геометрией — мелкими. Lazy Theta* строит сегменты произвольного направления, откладывая line-of-sight проверки. Это особенно полезно в 3D, где число соседей и цена таких проверок велики. Семейство не следует выдавать за гарантию точного непрерывного кратчайшего пути.

Нужны проверки проходимости сферы/капсулы вдоль сегмента: линия для точки может пройти через щель, в которой агент с ненулевым радиусом не помещается.

| Донор | Лицензия | Что даёт | Ограничение |
|---|---|---|---|
| [TaxD/SimpleSVOPathfinder](https://github.com/TaxD/SimpleSVOPathfinder) | MIT | Компактный SVO + Lazy Theta*, плоский массив узлов, радиус агента | Минимальная история, исследовательский донор, не доказанная production-зрелость |
| [RevolNoom/godot_flight_navigation_3d](https://github.com/RevolNoom/godot_flight_navigation_3d) | MIT | Объёмный bake/navigation, тесты, debug visualization | Требует отделения Godot types/voxelization; изменения препятствий требуют rebuild |
| [javimanotas/NavVolume](https://github.com/javimanotas/NavVolume) | MIT | SVO, weighted A*, сглаживание и avoidance | Unity 6/Burst/Jobs; использовать как донор, не готовую SDK-зависимость |
| [o0olele/octree-go](https://github.com/o0olele/octree-go) | MIT | Octree, A*/bidirectional A*, capsule clearance, геометрические примитивы | Небольшой Go-проект; перенос геометрического слоя, не готовый JS runtime |

Источники алгоритмов: [Lazy Theta*](https://ojs.aaai.org/index.php/AAAI/article/download/7566/7427), [Theta*](https://arxiv.org/abs/1401.3843), [Game AI Pro 3: SVO flight navigation](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter21_3D_Flight_Navigation_Using_Sparse_Voxel_Octrees.pdf).

Более свежий научный ориентир: [Efficient Octree-based 3D Pathfinding, 2024](https://www.sable.mcgill.ca/~clump/papers/massonnat-24-efficient.pdf), companion [octree_decomp](https://github.com/Qmassonnat/octree_decomp). В исследовании явная лицензия репозитория не установлена: статью изучать, копирование кода отложить до выяснения разрешений.

### Иерархический и incremental-поиск

- **HPA***: крупные области, порталы и кешированные локальные переходы. Полезен для длинных запросов в больших World. Практичная первая версия — region graph поверх navmesh, без полного порта grid HPA*. [Исходная статья](https://webdocs.cs.ualberta.ca/~mmueller/ps/2004/hpastar.pdf).
- **D* Lite / LPA***: переиспользование прошлого поиска при изменениях проходимости/стоимости рёбер. Не строят геометрию и не заменяют avoidance. Оправданы при соответствующем профиле повторных запросов. [D* Lite](https://idm-lab.org/bib/abstracts/papers/aaai02b.pdf).
- **Flow fields**: разделяемое поле направлений для многих агентов с общей целью. У navcat есть пример. Поле не решает само по себе локальные столкновения и взаимные блокировки. [Navcat examples](https://github.com/isaac-mason/navcat).
- **Anya**: оптимальный any-angle поиск в 2D grid model. Для tile-сцен интересен; для сложной поверхностной геометрии Polyanya ближе к задаче. [Статья авторов](https://harabor.net/data/papers/hgoa-oaapip-16.pdf).
- **JPS**: полезная оптимизация поиска на подходящих регулярных сетках; не является решением генерации navmesh или произвольной 3D-геометрии.

Для изучения и сравнительных экспериментов есть [Moving AI HOG2](https://github.com/MovingAILab/hog2), MIT: большой C++ search/pathfinding testbed. Это источник алгоритмов/бенчмарков, не компактная SDK-библиотека. [Форматы benchmark-сценариев](https://movingai.com/benchmarks/formats.html).

## Crowd avoidance и multi-agent planning

### ORCA/RVO2

[RVO2](https://github.com/snape/RVO2) — проверенная C++ реализация ORCA для локального уклонения в 2D; [RVO2-3D](https://github.com/snape/RVO2-3D) — взаимное уклонение агентов в объёме. Текущие upstream-проекты имеют Apache-2.0. Цели и preferred velocity задаёт приложение/глобальный route planner. ORCA не найдёт выход из лабиринта и не гарантирует отсутствие deadlock в узком проходе. [Официальное руководство](https://gamma.cs.unc.edu/RVO2/documentation/2.0/using.html).

Для ground NPC на этажах нужно фильтровать соседей по высоте/слою, чтобы агенты на мосту и под мостом не пытались избегать друг друга.

Лицензионная ловушка: [palmerabollo/rvo2-js](https://github.com/palmerabollo/rvo2-js) обозначен research alpha и сохраняет старые educational/research/non-profit ограничения; коммерческое использование требует отдельного разрешения. Для собственного TS-порта разумнее текущий Apache upstream.

[TNOCS/rvo2](https://github.com/TNOCS/rvo2) — native Node addon через SWIG/node-gyp, поэтому не прямой runtime-кандидат для SDK7 scene.

### MAPF

Для кооперативной кухни важен следующий уровень: согласовать маршруты нескольких агентов во времени, особенно в дверях и узких коридорах. Это Multi-Agent Path Finding, отдельная задача от локального avoidance.

[RHCR](https://github.com/Jiaoyang-Li/RHCR) решает lifelong MAPF через ограниченные временные окна; [статья](https://arxiv.org/abs/2005.07371). Репозиторий распространяется под USC Research License, поэтому не считать его свободной production-зависимостью для копирования.

[open-rmf/mapf](https://github.com/open-rmf/mapf), Apache-2.0, — экспериментальная Rust-библиотека cooperative planning. Возможный исследовательский донор, не готовое решение для SDK. До внедрения полноценного MAPF проверить, достаточно ли очередей/резервирования узких переходов поверх обычной навигации.

## Ограничения и интеграция Decentraland SDK7

1. Сцена изолирована от renderer и общается через API/RPC. Нет window/DOM и прямого доступа к Unity NavMesh или объектам Three.js сцены. [Coding essentials](https://docs.decentraland.org/creator/scenes-sdk7/getting-started/coding-scenes), [ADR-133](https://adr.decentraland.org/adr/ADR-133).
2. Контракт globals не гарантирует WebAssembly, Worker или SharedArrayBuffer. Это не доказательство отсутствия WASM во всех клиентах: конкретную Emscripten-библиотеку нужно проверять в целевом runtime. Работа в браузере или использование WASM самим Explorer ничего не доказывают о scene sandbox. [Globals](https://docs.decentraland.org/contributor/scene-runtime/globals).
3. Нельзя универсально утверждать, что актуальный desktop SDK работает в QuickJS. Release notes Unity Explorer упоминают ClearScript и обновление 7.5.1; реализации клиентов различаются. [Releases](https://github.com/decentraland/unity-explorer/releases).
4. Тяжёлое синхронное запекание/поиск задерживает очередное обновление сцены. Предпочтительны offline bake, sliced queries и распределение запросов по кадрам. [Execution](https://docs.decentraland.org/contributor/scene-runtime/execution).
5. DCL использует left-handed, Y-up, +Z forward; navcat ожидает right-handed и CCW winding. При преобразовании нужны согласованные позиции, направления и порядок вершин. Например, отражение Z меняет handedness. Исходный glTF уже имеет собственную convention: нельзя конвертировать дважды. [ADR-153](https://adr.decentraland.org/adr/ADR-153), [navcat conventions](https://github.com/isaac-mason/navcat).

Рекомендуемый pipeline:

```text
GLB/glTF + scene transforms + collision/navigation metadata
  -> offline exporter/baker (Node/native/WASM)
  -> versioned navdata asset
  -> pure JS/TS navigation core in SDK7
  -> path corridor + local avoidance + traversal actions
  -> SDK Transform/controller + animation
```

WASM offline baker не требует WASM внутри scene runtime. Для процедурной сцены собственные positions/indices можно подавать напрямую, но стоимость генерации/перестройки нужно дозировать и измерять.

Форматы navcat JSON и Detour binary нельзя считать взаимозаменяемыми без экспортера/конвертера. Если bake выполняет Recast, нужно явно выбрать runtime-формат и проверить сохранение областей, flags, off-mesh links и высот.

## Связь с HTN и опыт Guerrilla

Предлагаемая граница: HTN выбирает цель и допустимые действия; navigation оценивает достижимость/стоимость и строит путь; traversal executor выполняет дверь/лифт/прыжок и возвращает результат планировщику. При неудаче перехода/смене доступности требуется invalidation и перепланирование.

Для больших и малых NPC нужны соответствующие clearance-настройки и, возможно, отдельные navmesh. Переоценка маршрута не обязана происходить каждый кадр; коридор можно сохранять и обновлять локальное движение отдельно.

Полезный материал Guerrilla: [Putting the AI Back Into Air, 2017](https://www.guerrilla-games.com/read/putting-the-ai-back-into-air). В Horizon описаны runtime heightmap и иерархическое уточнение пути для воздушной навигации. Это показывает, что SVO не единственная возможная архитектура; конкретное представление зависит от игрового пространства. Материал не является доступным open-source SDK.

[The AI of Horizon Zero Dawn](https://www.guerrilla-games.com/read/the-ai-of-horizon-zero-dawn) включает навигацию агентов разных размеров в динамическом окружении. Нельзя выводить доступность исходников их навигационной системы из наличия доклада.

## Что не выбирать стартовой точкой

- [oxidized_navigation](https://github.com/TheGrimsey/oxidized_navigation) объявлен deprecated и отправляет к Rerecast.
- Старые browser/worker-обёртки Recast, например [recast.js](https://github.com/vincent/recast.js/) и [CrowdedJS](https://github.com/crowdedjs/examples), полезны как исторические источники, но наличие JS-обёртки не доказывает переносимость в SDK.
- Репозиторий с визуализатором алгоритма, одной демонстрацией или без явной лицензии не считать готовой open-source production-библиотекой.
- Unity/Godot/Unreal-плагины с доступными исходниками могут быть донорами, но требуют оценки engine dependencies. Не обозначать их как непосредственно используемые SDK-пакеты.

## План проверки кандидатов — предложение, не начатые задачи

Первая цель: сравнить navcat с простым baseline и подготовить эталонные данные Recast. Делать большой порт только после выявления конкретного недостатка.

Одна тестовая сцена:
- мост над доступным проходом и два перекрывающихся этажа;
- склон, лестница, узкий проход и низкий потолок;
- закрывающаяся дверь и односторонний jump link;
- два размера NPC;
- встречные потоки и общая цель для группы;
- недостижимая цель и цель на другом этаже с близкими XZ.

Наборы: 1, 20 и 100 NPC — точки измерения, не обещание поддерживаемого бюджета. Замеры в целевом SDK-клиенте: загрузка/инициализация, память, время запросов p50/p95/p99, стоимость обновления navigation на кадр, количество запросов на секунду симуляции, стоимость перестройки tiles и invalidation, длина пути, застревания, ложный выбор этажа, corner cutting и корректность partial paths. Подтверждать достижение целевой точки, а не только success-флаг поиска.

Для Polyanya отдельно измерять качество и стоимость маршрутов на совместимой геометрической модели. Для SVO — bake size/time, clearance и line-of-sight проверки в объёме. Для ORCA — встречные потоки, узкие двери, фильтрацию этажей и неподконтрольного игрока.

Авторский [navcat vs recast-navigation-js benchmark](https://github.com/isaac-mason/navcat-vs-recast-navigation-js-bench) полезен как исходник методики, но его browser-результаты нельзя переносить на SDK runtime.

## Открытые вопросы

- Какие целевые клиенты SDK и версии должны поддерживаться? Работает ли конкретный WASM loader там?
- Статичные или процедурные сцены преобладают? Как часто меняется топология?
- Нужны ли сразу несколько agent profiles, прыжки/лестницы/лифты и полёт?
- Откуда брать навигационную геометрию: collision proxies, render meshes или явно размеченный authoring mesh?
- Достаточно ли navcat crowd; понадобится ли ORCA или резервирование узких переходов?
- Какой источник истины для NPC в multiplayer: локальная симуляция или авторитетная сторона? Это влияет на исполнение/репликацию, но само исследование не задаёт сетевую архитектуру.

Ни один из этих вопросов не препятствует сохранению исследования. Исполнимые TASK и EPIC создавать после выбора конкретной работы, а не пустым комплектом заранее.
