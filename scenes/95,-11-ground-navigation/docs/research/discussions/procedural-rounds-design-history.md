# Procedural rounds design and first implementation

This is a dated record of the experiment. See the current [coverage audit](../../coverage-audit.md) and [reproduction guide](../../reproduce-catalogue.md) for what is implemented and how to rerun it.

Source notes from Kata **hetk EPIC: Сравнить подходы к навигации на процедурных и меняющихся SDK7-картах**.

## Какие подходы показать в Ground Navigation Lab

Постановка 27 ноября 2026. Показывать разные способы решить один игровой случай. Одна компактная площадка с двумя этажами, верхним и нижним путями, дверью, сменным фрагментом моста, узким проходом и тем же seed. Один вход из меню. Параметры «сценарий», «подход» и «движок» показывают допустимые сочетания. Вместо дублирования сцены переиспользовать геометрию, траектории ввода и исполнителя, если они эквивалентны. Режим и измерения явно подписывать: SDK7 live, Node/native reference, записанный replay.

## Карта на новый раунд

- Сравнить готовые сетки комнат + граф порталов (landmass Archipelago как нативный референс), полный bake обеими библиотеками и граф клеток ngraph.path на сопоставимом seed. Измерить время готовности, размер данных, корректный этаж и фактическое прибытие.
- Добавить четвёртое представление из ресёрча: «генератор сразу выдаёт walkable-полигоны». Для регулярных процедурных комнат navcat допускает сборку из внешних полигонов без voxel bake. Самостоятельно проверить корректные соседи, зазор, поддержку поверхности, стыки, поворот модулей и переходы. Размер и время подготовки считать наравне с другими.
- Для известных заранее состояний (мост убран или поднят) показать переключение подготовленного снимка. Уже есть pre-baked open/closed gate и Node-рецепт отката импорта.

## Изменение во время движения

- Одна закрытая дверь, разные смыслы. Заперта для конкретного NPC — filter/флаг доступа. Проход остаётся доступен, но нежелателен — стоимость зоны. Физически перекрытый проход — obstacle update. Показывать отдельно, какое состояние меняется и какие NPC пересчитывают маршрут. Использовать существующие рецепты фильтра, spill и валидатора прохода.
- Для одного события «появился ящик» сравнить Detour TileCache, локальный rebuild navcat и полный bake как контроль. Геометрия, профиль, старт и поза в момент события одинаковые.
- Для «пропал сегмент пола или моста» сравнить отключение размеченного link, если карта действительно моделирует этот участок как link, переключение заранее подготовленного снимка и перестройку тайлов произвольной геометрии. TileCache показать только в тех вариантах, в которых формы и семантика подходят. Нативный recast4j / DotRecast — донор отдельного динамического слоя, если нужен произвольный rebuild. Проверить очередь, сохранение второго этажа, остановку на безопасном участке, сброс старого маршрута и время до первого нового ответа.

## Поиск и совместное движение

- A* + funnel и Polyanya на одинаковой плоской полигональной карте, где геометрия пути расходится. Сравнить завершённость, длину, зазор и стоимость запроса. Нативный оригинал может отдавать реплей, пока не проверен live-порт.
- Клеточный A*/NBA* из ngraph.path и отдельный Lazy Theta* для допустимых any-angle сегментов. Для повтора закрытий на том же графе сравнить обычный повторный A* и D* Lite/LPA* с учётом стоимости поддержания индекса/состояния. Слои, поддержка ног и зазор проверяются одинаково.
- Узкий двухсторонний проход. Показать native crowd avoidance и явную очередь/резервацию. SIPP добавить нативным контролем там, где несколько связанных окон меняют доступность; одно ограничение достаточно показать очередью. Сравнивать прибытия, ожидающих, застревания и зазор, отдельно измерять update и readback. Flow field добавляет самостоятельный рецепт для общей цели множества NPC.
- DotsNav/LCT даёт дополнительный пример изменяемых препятствий и разных радиусов на плоском слое. Стартовать с нативного контроля, перенос оценивать по выигрышу на одном и том же узком проходе.
- HTN + HFSM + navmesh — интерактивный пример исполнения перехода, ожидания, обхода и смены плана, когда цель через обычный путь недостижима. Отладочная трасса показывает источник решения.

Главные отличия, которые стоит довести до живых SDK7-рецептов после базы: прямые полигоны от генератора, одинаковое физическое препятствие в TileCache и локальном rebuild, политика против изменения физической карты и узкий проход с резервацией. Для остальных показывать доступный способ запуска и используемый профилировщик. Критерии, ссылки на реализацию и результаты — из одной карточки сценария. Node и native timings сохранять рядом с их режимом. Сравнивать p95 и worst frame в одном SDK7 окружении.

Источники: [внешние полигоны navcat](https://github.com/isaac-mason/navcat#using-externally-created-navigation-meshes), [landmass](https://docs.rs/landmass/0.9.3/landmass/struct.Archipelago.html), [TileCache](https://recastnav.com/classdtTileCache.html), [Rust Polyanya](https://github.com/vleue/polyanya), [D* Lite](https://idm-lab.org/bib/abstracts/papers/aaai02b.pdf), [DotsNav](https://github.com/dotsnav/dotsnav), [SIPP](https://github.com/whoenig/libMultiRobotPlanning).

## Многоэтажные процедурные раунды и гибриды для Ground Navigation Lab

27 ноября 2026. Три независимые линзы: поиск и качество маршрута, перестройка геометрии, генерация и сборка этажей. Сопоставлены исследования **yp9x RESEARCH: Pathfinding для Decentraland SDK — библиотеки и JS/TS-порты** и **44s3 RESEARCH: Pathfinding для Decentraland SDK — второй проход по open-source портам** с кодом лаборатории и первичными источниками. Здесь предложения для сравнения. Новых запусков и замеров не было.

## Сценарий

Сделать один режим лаборатории **Procedural floors**. На одном участке три частично перекрывающихся этажа, компактный набор комнат и четыре воспроизводимых seed. Сначала генератор создаёт ориентированный граф доступности, затем расставляет и поворачивает шаблоны комнат по нему. Меняются связи и расстояния, высоты и форма переходов. Статичные обязательные маршруты должны быть достижимы для нужного профиля, а недоступные боковые маршруты остаются отрицательными контролями.

| Seed | Схема | Проверка |
| --- | --- | --- |
| Петля | Два разных лестничных маршрута между этажами и боковая галерея. | После закрытия лестницы маршрут идёт через другой этаж. Точка на нижнем этаже с тем же XZ не засчитывается. |
| Односторонний короткий путь | Обычная лестница, служебная лестница только для лёгкого NPC и односторонний спуск. | Лёгкий NPC использует короткий путь, тяжёлый выбирает обход. Обратное направление запрещено независимо от близости точек. |
| Обрыв и ожидание | Мост теряет сегмент после начала движения, лифт работает по окнам, лестница остаётся длинным обходом. | Путь с прошлой ревизии отклоняется. NPC ждёт на опоре или меняет путь. Отдельно проверяется отмена во время самого перехода с реальным восстановлением. |
| Поворот и ложный шов | Поворот комнаты совмещает одну пару порталов, другой узкий край выглядит близким к соседнему этажу. | Настоящий шов работает, ложный и слишком узкий закрыты. При смене seed ответы старого раунда не используются. |

Из seed нужен единый вход: коллизионные треугольники, проходимые полигоны там, где они заданы явно, occupancy для клеточного представления и типизированные переходы. Переход несёт стабильный ID, этажи входа/выхода, направление, размеры и способности NPC, стоимость/ожидание и исполнителя. Все варианты получают одинаковые цели и события. Сопоставимость сложных скатов и криволинейной геометрии нужно отмечать отдельно. Подход «граф перед раскладкой шаблонов» показан у Edgar для 2D. Здесь добавляется явная вертикальная топология. [Edgar .NET](https://github.com/OndrejNepozitek/Edgar-DotNet)

## Что поставить рядом в меню

| Слой | Контроль | Что добавляем от себя |
| --- | --- | --- |
| Генерация карты | Полный bake navcat и Detour, импорт готовых комнат, grid через ngraph.path. | Предзапечённые интерьеры + направленный граф порталов + достройка соединителей. Кэш локальных стоимостей между входами в духе HPA*. Второй вариант — генератор сразу отдаёт walkable-полигоны navcat. Landmass Islands/Archipelago служит нативным контролем сборки модулей. |
| Поиск | Upstream A* по коридору + funnel, те же полигоны и профиль агента. | Наш стоимостный raycast-shortcut navcat; Polyanya как контроль длины на общем плоском меше; Lazy Theta* на той же occupancy для клеточного сравнения; D* Lite для повторных правок стабильного графа. |
| Перестройка | Полный bake на изменённой геометрии, Detour TileCache для временных box/cylinder-препятствий. | Кэш heightfield/voxel-слоёв и грязные тайлы по примеру recast4j / DotRecast. Слой публикации хранит ревизии, безопасные зоны и очередь. Неактуальные пути отклоняются, затронутым NPC маршруты возвращаются после проверки швов. |
| Управление движением | Одинаковое следование маршруту и нативный crowd в их собственных режимах. | Политики доступа, очередь/резервация на лестнице, исполнитель перехода на HFSM и смена действия через HTN. Отдельно смотреть переход, планирование и фактическое прибытие. |

[Внешние полигоны navcat](https://github.com/isaac-mason/navcat#using-externally-created-navigation-meshes) · [HPA*](https://webdocs.cs.ualberta.ca/~jonathan/PREVIOUS/Grad/Papers/jogd.pdf) · [Landmass Archipelago](https://docs.rs/landmass/0.9.3/landmass/struct.Archipelago.html) · [Polyanya](https://github.com/vleue/polyanya) · [D* Lite](https://idm-lab.org/bib/abstracts/papers/aaai02b.pdf) · [Detour TileCache](https://recastnav.com/classdtTileCache.html)

## Наши версии

Проверяем три способа поставки одной функции: закреплённый upstream для контроля, адаптер на текущем API, затем точечный патч/форк. Для navcat уже есть local-cost shortcut, который восстанавливает последовательность пересечённых полигонов, проверяет целевой полигон и сравнивает стоимость с коридором. Для Detour уже есть дополнительный JS/WASM binding к sliced-поиску и wall segments. Экспорт native API и наша новая реализация в таблице маркируются отдельно. Обе версии сравниваются на одинаковой карте и шагах NPC.

Следующий реальный кандидат для локальной модификации — navcat с повторным использованием компактной геометрии тайла и дешёвой публикацией патча. На Detour сначала сравнить синхронный и sliced-планировщики на кадре. Патч native-слоя рассматривать, если меряется выигрыш от доступа к недоступным данным или от меньшего числа JS/WASM вызовов. Граф порталов, повторное планирование, семантика дверей и многие варианты поиска отдельно работают как SDK7-адаптеры.

## Приёмка и измерения

- Для каждого варианта указывать режим: live SDK7, Node/native reference или replay. Реплей может показать форму и исход пути. Его время не выдавать за время SDK.
- Раздельно измерять размещение модулей, загрузку кэша, bake/patch, первый пригодный путь после запуска и после события, p50/p95 запроса и худший кадр. При повторах с очередью проверять отмену и отсутствие голодания. Фиксировать память/бандл, длину и стоимость, профиль, этаж, физический зазор и прибытие.
- Кандидат на улучшение проверяется на той же модели, seed, целях, geometry transforms и исполнительном контроле. Сохранить случаи, где прямой/новый путь оказался хуже, ошибся этажом или опоздал. Нативный эталон вычисляет геометрию на той же модели, где возможна эквивалентность.
- Один пункт меню. Управление seed, профилем и способом. Отладочный слой показывает граф переходов, что поменялось, вычисленный путь и момент его принятия. Существующие fixtures для двери, лифта, перепада этажей и устаревших ответов дают основу.

## Линза 1. Геометрия маршрута и поиск

- Упакованный базовый navcat и Detour проецируют endpoints, получают коридор и используют `ALL_CROSSINGS`, чтобы учитывать детали высоты. Публичный ZIP возвращает complete/unreachable. Внутри нового сравнительного интерфейса полезно различать partial, исчерпанный budget, отмену и старую ревизию. Исполнитель считает достижение только на верном этаже и по фактической позе. [Исходник navcat/Detour в сцене](../../../src/navmesh)
- В **E14 Цена области при any-angle** сравниваются штатный navcat, стоимостный SDK-адаптер и patched Detour. Проверяются равномерная и существенно более дорогая зона. Стоимостный shortcut использует список полигонов с raycast, проверяет итоговый полигон, признак конца и стоимость после funnel. Этот адаптер живёт в сравнении. Его можно поднять до переключаемого варианта и проверить на заданном seed. Для анализа plain upstream остаётся контроль. [Адаптер shortcut](../../../src/navigation-any-angle.ts) · [Дополнительный binding Detour](../../lab.md#optional-detour-wall-segment-binding)
- **Polyanya** сначала нативным Rust-прогоном. Контроли: асимметричный обход острова, эквивалентная тесселяция и поворот, узкий и широкий проходы на одинаковом inset под радиус. Проверить, что путь валиден и на плоской равномерной карте не длиннее сопоставимого базового в пределах допуска. Раздельно проверять дорогую зону, склон, несвязанные этажи с общим XZ, односторонность и off-mesh действия. В Rust есть многослойность, условные связи и стоимости. Теорема из статьи относится к плоской геометрической длине, сравнение времени и скатов имеет свою модель. [Статья Polyanya](https://www.ijcai.org/proceedings/2017/0070.pdf) · [Rust upstream](https://github.com/vleue/polyanya)
- Следующий тест для Detour и navcat — **реальная очередь поиска по кадрам**. Существующий sliced probe обрабатывает партии синхронно до конца вызова. Сравнить одну полную операцию с ограниченным количеством итераций на update, отменой после смены цели и освобождением запроса. На активный native query требуется владелец состояния/фильтра. Метрики: максимальная работа за кадр, p95 от submit до ответа, стоимость всего запроса, прогресс остальных запросов и отсутствие ложного завершения. [Detour query API](https://recastnav.com/classdtNavMeshQuery.html) · [Текущий sliced probe](../../../tools/sdk-detour-probe/detour-sliced-path.ts)
- **D* Lite** сравнивать с A*/Dijkstra на одинаковых направленных рёбрах при повторных изменениях нескольких проходов, движущемся старте и стабильной цели. При полной смене seed контроль — свежий поиск. Планирование по времени лифта, ожиданию места или быстрым связям требует доказанной нижней оценки либо Dijkstra: эвристика геометрической длины с таким временем может завышать цену. [D* Lite](https://idm-lab.org/bib/abstracts/papers/aaai02b.pdf) · [Detour query filter](https://recastnav.com/classdtQueryFilter.html)
- **Lazy Theta*** — floor-local контроль на той же сетке, что A*/NBA* из ngraph.path. Проверять диагональный срез, всю ширину, опору и ложный прямой проход между этажами. Пользователь видит и длину, и долю успешно достигнутых целей, и время построения представления. [Lazy Theta*](https://idm-lab.org/bib/abstracts/papers/socs10a.pdf) · [ngraph.path](https://github.com/anvaka/ngraph.path)

## Линза 2. Динамическая геометрия и доноры реализации

- Лаборатория уже имеет Node-пару: navcat safety update на кэшированном heightfield против Detour TileCache на двери через стык тайлов. Есть публикация staged patch и отказ из-за устаревшей ревизии. Существующий snapshot-код клонирует целый navmesh и использует Node workers. Участки замены в этой фикстуре идут в слое 0. Это исходник контракта и тестов. Runtime-настройки кадров и несколько этажей требуют отдельной проверки. [Сравнение двери](../../../tools/catalog/ground-door.ts) · [Обновления ревизий](../../../tools/catalog/revisions.ts) · [Снимки](../../../tools/catalog/revision-snapshot.ts)
- recast4j / DotRecast предоставляют индекс затронутых тайлов, сохранённые voxel checkpoints и пересчёт изменившегося набора коллайдеров. В донорах выборочная растеризация сочетается с публикацией нового NavMesh и вставкой всех тайлов. Снять отдельно стоимость растеризации и публикации. При удалении коллайдера checkpoint инвалидируется. Если съёмный мост записан в неизменяемый voxel base, удаление динамического коллайдера его не убирает. Для такого события либо явно выделять съёмный вклад, либо пересобирать затронутые тайлы из новой геометрии. DotRecast в dynamic builder задаёт нулевое число off-mesh connections, поэтому лестницы и лифты держать в реестре и привязывать их к новому полигону по стабильному ID перехода. [recast4j DynamicNavMesh](https://github.com/recast4j/recast4j/blob/master/detour-dynamic/src/main/java/org/recast4j/dynamic/DynamicNavMesh.java) · [DotRecast DtDynamicTile](https://github.com/ikpil/DotRecast/blob/main/src/DotRecast.Detour.Dynamic/DtDynamicTile.cs)
- На одном seed дать последовательность разных событий: запрет портала, добавление ящика, удаление опоры, появление нового наклонного соединителя. Для коробки сопоставить Detour TileCache, navcat retained-heightfield и полный rebuild. Один вызов TileCache update обрабатывает максимум один тайл из очереди. До готовности новую физическую границу можно наложить сразу, а пересекающий её маршрут на время удержать. Для удаления и появления опоры сопоставить полный rebuild, dirty geometry и retained voxels, если адаптер может выразить семантику. Если NPC уже над потерянной опорой, падение или восстановление исполняет игровой контроллер. Альтернативы: предзапечённые варианты, явные link/filters, DotsNav LCT как одноэтажный референс на несколько радиусов. [Detour TileCache source](https://github.com/recastnavigation/recastnavigation/blob/main/DetourTileCache/Source/DetourTileCache.cpp#L502-L610) · [DotsNav](https://github.com/dotsnav/dotsnav)
- Сначала тест задержки до безопасного поведения, затем до публикации сетки и до фактически пригодного маршрута. Включить неподвижный этаж с тем же XZ, узкий переход на границе тайлов, повтор правок до завершения и удаление опоры до входа и во время перехода. Размер halo, footprints, физические настройки и события совпадают. В работах по SDK упорядочить обработку по update budget и измерять худший единичный тайл. `await` внутри SDK callback само по себе не создаёт параллелизм. [SDK Runtime Execution](https://docs.decentraland.org/contributor/scene-runtime/execution#onupdate)

## Линза 3. Стыки готовых модулей и процедурная топология

- В текущем Rust-адаптере landmass весь экспорт — один остров с единичным трансформом. Для полезного референса сделать несколько независимых островов, повороты, операции добавления/удаления и проверку нежелательных стыков между этажами. Помечать ограничения author-defined переходов и фактической связи островов. [Текущий native runner](../../../tools/landmass/src/main.rs) · [Landmass Island](https://docs.rs/landmass/0.9.3/landmass/struct.Island.html)
- При произвольном трансформе комнаты надёжный старт — локальная система координат для её навмеша и явные мировые endpoints порталов. Для физического слияния тайлов Detour нужно заново учесть координаты тайлов, layer и мировые границы. Прямые полигоны требуют общих индексированных вершин, валидного соседства, clearance и высотной опоры. [Detour tile format](https://github.com/recastnavigation/recastnavigation/blob/main/Detour/Include/DetourNavMeshBuilder.h) · [Внешние полигоны navcat](https://github.com/isaac-mason/navcat#using-externally-created-navigation-meshes)
- Кэшировать переходы **между порталами** по шаблону, профилю, параметрам и варианту геометрии. Замерить потерю качества из-за абстракции на сравнении с полной сеткой. Глобальный поиск видит стоимость локального отрезка и ожидание/время действия. При правке инвалидируются затронутые записи, соседние швы и зависящие маршруты. [HPA*](https://webdocs.cs.ualberta.ca/~jonathan/PREVIOUS/Grad/Papers/jogd.pdf)

## Первый рабочий срез Procedural floors — 27 ноября 2026

Подписанный локальный коммит **bf53c66 feat: compare procedural floor navigation in SDK7**. Ветка `feat/sdk7-navmesh-port`. Один опциональный пункт меню **Traversal tests → Procedural floors**.

Три этажа, четыре детерминированных пресета, два профиля, общий граф направленных переходов. Есть подготовленные комнаты с кэшем локальных путей, непосредственный импорт выпуклых полигонов navcat, полный navcat, полный Detour, Detour TileCache с обработкой по тику и клеточный `ngraph.path`. Из сравниваемых событий сцена показывает ящик, снятие опоры и отдельный запуск служебного соединителя. Полные бэкенды запекают всю геометрию. Локальные запросы строят участки одного этажа. Общий исполнитель использует размеченные лестницы, лифт и односторонний спуск. Срабатывания событий и переходов пишутся под `[ground-procedural]`.

## Доказательства

- `pnpm test` — 124/124. 56 тестов процедурной навигации, в том числе 48 сочетаний четырёх seed, двух профилей и шести методов, уровень цели, недостижимая полка, точки вне сетки, сохранение верхнего этажа, стык TileCache, закрытие и повторное открытие. Отдельно проверены доступ к лестнице, лифт, запрет обратного спуска и клеточные срезы.
- `pnpm build --skip-install` — bundle SDK 7.30.1 и typecheck PASS. `pnpm navmesh:pack --verify` — все четыре опубликованных ZIP воспроизводятся.
- `pnpm compare:procedural` — 48/48 с одним прогревом, пятью повторами и 24 тёплыми запросами на повтор. Полная матрица и агрегаты размещены в `scenes/95,-11-ground-navigation/docs/procedural.md`. Сырые результаты `.comparison/procedural-rounds.json`.
- Локальный Desktop Explorer `v0.200.0-alpha-main` проверен через Unity MCP, участок `95,-11`. По одному сценарию закрытия на каждом из шести методов, затем снятие опоры и отдельная поездка на лифте. Все восемь прошли. На scout и seed Stair loop полный Detour выдал маршрут после правки за 7 мс, TileCache за 22 мс и четыре update, полный navcat за 36 мс. Это одиночные наблюдения. В Node отдельно видно время работы без ожидания кадров. Сырые Explorer-результаты `.comparison/procedural-local-results.json`, подход запуска и байты указаны в справочнике.
- Два независимых ревью. Исправлены CLI на чистом checkout, нулевая длина на неверной карте, освобождение WASM-ресурсов и работа кнопок. Геометрический тест поймал пересечение встречных наклонных поверхностей, которое съедало headroom. Пролёты в одном коридоре теперь сохраняют вертикальный зазор.

## Границы этого среза

В текущей сцене четыре воспроизводимых пресета вместо произвольной генерации графа. Специальное движение следует авторским точкам, а полноценные проверки контакта, очереди посадки и прерывания остаются в существующих traversal fixtures. Ящик TileCache и исключение перекрытой полосы при полном bake сопоставимы по доступности, их способы изменения геометрии описаны отдельно. В Explorer проверены восемь сценариев, расширенная матрица выполнена в Node. Открыты исходные подзадачи, сравнения Polyanya / landmass и retained-voxel варианта, дополнительные стресс-тесты и игровой рецепт HTN + HFSM.

## Локальная перестройка и нативные реплеи — 27 ноября 2026

Подписанный коммит **b254288 feat: add cached navcat tiles and native navigation replays**. В `Procedural floors` добавлен седьмой режим. Он хранит статические heightfields, держит съёмный пролёт отдельным вкладом, перестраивает по одной затронутой колонке за update и публикует готовый пакет. Удаление опоры, добавление ящика и отмена незавершённой правки проверены. В SDK7 TileCache обрабатывает временный ящик, cached navcat умеет также убирать опору. Ревизия и граф порталов остаются общими.

- 137 тестов Vitest, SDK 7.30.1 build/typecheck и четыре потребительских ZIP прошли. Старый формат запуска landmass по общей арене дал прежние четыре complete и два unreachable.
- 104 headless-сочетаний, в том числе 56 для ящика и 48 для снятия опоры. Опубликованы все p50/p95 и работа update. В Node box edit-to-route p50 был 5,21–7,89 мс у cached navcat, 15,59–21,03 мс у полного navcat и 0,35–0,49 мс у Detour TileCache. Это ranges по восьми строкам seed/profile с прогретым WASM, без ожидания кадра. Gap для cached navcat 4,70–7,30 мс против 15,07–18,88 мс у полного navcat.
- Через Unity MCP в Desktop Explorer v0.200.0-alpha-main обе правки прошли на Stair loop/scout. При ящике 28 мс, при снятии опоры 23 мс, шесть update в обоих случаях, 6 из 26 тайлов. Оба новых вида реплея открылись. Первый запуск Explorer прервался в SkyboxToCubemapRendererFeature до загрузки сцены, повтор с явным оконным разрешением завершился.
- Polyanya 0.18.0 сравнивается с A* + funnel и стоимостным shortcut navcat на одних планарных треугольниках. Пять контролей прошли. В одном случае 10,00 м против 10,40 м у обоих navcat, в трёх положительных остальных длины совпали. Тест центра пути, радиус не выводится из него. Rust p95 без проекции нельзя сопоставлять напрямую с Node p95 navcat с проекцией.
- Landmass 0.9.3 использует три трансформированных острова и отдельно навигационно валидную, но отсоединённую площадку. Восемь сценариев закрывают gate link, удаляют и возвращают средний остров и проверяют назначение. Снимки слоёв, позиций и путей зафиксированы вместе. В SDK7 показывается воспроизводимый реплей нативного расчёта.

Сырые свидетельства: `.comparison/procedural-rounds.json`, `.comparison/procedural-native/report.json`, `.comparison/procedural-retained-references-results.json`. Саб-ревью проверили настоящий несвязанный остров, канонические трансформы и соответствие записанной карты реплею. Сводка ниже содержит все замеры из справочника. Эпик остаётся открыт для следующих сравнений.

# Procedural floors

[Ground Navigation Lab](../README.md) · [Performance](../../performance.md)

In Explorer, open **Traversal tests → Procedural floors**. Pick a seed, navigation method and NPC profile, then choose **Run round**. The yellow NPC starts at the same XZ as the goal two floors above. The marked lower passage closes after the NPC starts moving. The NPC holds while the update drains, follows the other stair and reaches the green marker. A disconnected shelf is the negative control.

**Edit · Remove support** removes the marked collider and surface. **Edit · Place obstacle** places a box on the same route. TileCache runs the obstacle event. The full bake variants exclude the blocked ramp strip to give equivalent passability. Prepared/direct rooms and the cell graph disable the explicit connector. Reachability is comparable here. The geometry each backend updates depends on its method.

**Run connector** starts directly at a service transition. The scout may climb the service ladder. The heavy NPC takes a stair instead. The lift waits and moves along an authored connection. The drop is downward only. The visible NPC follows scripted waypoints for those special movements. This example checks route selection and arrival. For contact, reservation, boarding and interruption checks, see [Traversal tests](../../lab.md#traversal-tests).

## Layouts and search

The four selectable seeds generate repeatable three-deck layouts using one notched room template. They vary upper stair location, room rotation and available service transitions. For placement, the module looks up the template in its own coordinate frame. The moving actors share a typed inter-floor graph. Each mode computes local legs from its own navigation representation. The full meshes contain every deck and stair surface, and their native queries in this comparison evaluate same-floor legs. The shared graph enforces transition direction, capability and wait costs.

| Method | What changes |
| --- | --- |
| Prepared rooms · navcat | Import one offline-baked local mesh per NPC profile. Transform queries into the room frame and connect the results through directed portal edges. |
| Direct polygons · navcat | Create five connected convex polygons with analytically inset boundaries from the room shape. Compare their first route and distance with the baked room. |
| Full bake · navcat | Bake the entire round at open and rebuild from its surfaces after the edit. |
| Full bake · Detour | Same round inputs, stock Recast/Detour WASM and a full bake after the edit. |
| Local edits · Detour TileCache | Prepare tiled layers and add a native box obstacle across the tile seam. Apply one TileCache update per SDK tick while the bot holds. Replan once the queue reports ready. |
| Cell graph · ngraph.path | Build a floor-local 25 cm cardinal graph with conservative footprint checks. The shared portal graph supplies direction, profile and floor IDs. |
| Cached tiles · navcat | Cache static heightfields in the columns whose bake borders intersect the passage. Re-rasterize the support and box contributions on a copy of the cached field. Bake one affected column per update, then publish the complete batch. The gap variant leaves the removable support out. |

The cached navcat tiles use the same box dimensions and tile width as TileCache. The engines use their own rasterization and region rules. The late publication step can contribute to the longest callback. A superseding edit discards pending replacements. Portal routing waits until the newest batch is published. The cache rebuilds tile columns and can republish other floor polygons in those columns. The upper-floor control checks reachability after the edit.

## Reproduce the measurements

```sh
pnpm test test/procedural-rounds.test.ts
pnpm compare:procedural
```

The comparison writes `.comparison/procedural-rounds.json` with every seed, profile, backend and supported edit. It records generation, preparation, first request, repeated query p50/p95, edit-to-route delay, route distance, data size when serializable and final outcomes. Each row uses a warm-up and five measured trials with 24 repeated queries per trial. The headless runner drains queued work immediately. Its timings describe Node work and query latency. In Explorer, `[ground-procedural]` records the equivalent end-to-end outcome, update ticks, coarse wall measurements and peak work of the whole scene callback, including drawing the route. TileCache's byte count describes the serialized Detour navmesh and excludes the tile-cache heap.

## Native route replays

Open **Traversal tests → Polyanya and landmass replays**. **Replay · Polyanya** overlays A* + funnel in cyan, the checked navcat shortcut in pink and Polyanya in gold. All three take the same planar triangles and endpoints. The control checks the centerline against the walkable triangles and compares geometric lengths. The fixtures describe already authored polygons. The radius metadata does not erode them. **Replay · landmass** shows the cyan open route and the gold route after closing the marked transition. A native test instantiates three independently transformed room islands and an unlinked shelf. It removes the lower gate link, removes the middle room and restores it. The recorded slabs and endpoints are kept with both sets of routes.

```sh
pnpm compare:procedural-native
pnpm compare:procedural-native --write-replays
```

The first command runs pinned release binaries and writes inputs and measurements to `.comparison/procedural-native/`. It needs a Rust toolchain. The second also refreshes the scene's replay snapshot. Standard SDK builds load the saved routes. Native Polyanya times the planar path query, while navcat's Node measurement includes endpoint projection. Their route lengths are directly comparable on the fixture. [Polyanya](https://github.com/vleue/polyanya) · [Landmass islands](https://docs.rs/landmass/0.9.3/landmass/struct.Archipelago.html)

<!-- procedural-results:begin -->
## Recorded results

All 104 Node configurations rerouted and reached the upper floor (56 box and 48 gap). v24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. Detour was initialized once before the timings. Each summary cell is the range across the seed/profile rows in milliseconds.

| Event | Method | First usable route p50 | Warm query p95 | Edit to route p50 |
| --- | --- | ---: | ---: | ---: |
| Box | Prepared rooms | 0.30–0.65 | 0.11–0.40 | 0.09–0.17 |
| Box | Direct polygons | 0.26–0.75 | 0.11–0.23 | 0.07–0.10 |
| Box | Full navcat | 14.87–22.84 | 0.11–0.33 | 15.59–21.03 |
| Box | Full Detour | 5.40–6.57 | 0.12–0.42 | 5.41–6.75 |
| Box | Detour TileCache | 9.48–11.90 | 0.12–0.22 | 0.35–0.49 |
| Box | Cell graph | 9.08–12.89 | 0.46–1.38 | 0.34–1.03 |
| Box | Cached navcat tiles | 34.46–48.34 | 0.12–0.20 | 5.21–7.89 |
| Gap | Prepared rooms | 0.26–0.50 | 0.10–0.19 | 0.08–0.12 |
| Gap | Direct polygons | 0.25–0.43 | 0.08–0.13 | 0.07–0.08 |
| Gap | Full navcat | 15.69–19.01 | 0.10–0.19 | 15.07–18.88 |
| Gap | Full Detour | 5.26–6.73 | 0.10–0.25 | 5.54–6.45 |
| Gap | Cell graph | 9.89–13.20 | 0.53–1.64 | 0.32–1.13 |
| Gap | Cached navcat tiles | 34.39–45.80 | 0.11–0.25 | 4.70–7.30 |

<details>
<summary>All 104 Node rows</summary>

| Event | Seed | Profile | Method | First usable p50 | Query p50 / p95 | Edit to route p50 | Peak update work |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| Gap | Stair loop | heavy | Prepared rooms | 0.39 | 0.11 / 0.15 | 0.12 | 0.00 |
| Gap | Stair loop | heavy | Direct polygons | 0.31 | 0.08 / 0.11 | 0.08 | 0.00 |
| Gap | Stair loop | heavy | Full navcat | 16.70 | 0.10 / 0.16 | 17.25 | 18.48 |
| Gap | Stair loop | heavy | Full Detour | 6.10 | 0.11 / 0.25 | 6.16 | 5.85 |
| Gap | Stair loop | heavy | Cell graph | 9.90 | 1.06 / 1.40 | 1.05 | 0.00 |
| Gap | Stair loop | heavy | Cached navcat tiles | 42.20 | 0.10 / 0.17 | 6.55 | 2.00 |
| Gap | Stair loop | scout | Prepared rooms | 0.50 | 0.10 / 0.18 | 0.11 | 0.00 |
| Gap | Stair loop | scout | Direct polygons | 0.43 | 0.08 / 0.13 | 0.08 | 0.00 |
| Gap | Stair loop | scout | Full navcat | 19.01 | 0.10 / 0.19 | 18.88 | 24.24 |
| Gap | Stair loop | scout | Full Detour | 6.57 | 0.10 / 0.17 | 6.45 | 6.07 |
| Gap | Stair loop | scout | Cell graph | 11.68 | 1.03 / 1.64 | 1.13 | 0.00 |
| Gap | Stair loop | scout | Cached navcat tiles | 45.80 | 0.14 / 0.21 | 7.20 | 2.32 |
| Gap | Service ladder | heavy | Prepared rooms | 0.30 | 0.08 / 0.15 | 0.09 | 0.00 |
| Gap | Service ladder | heavy | Direct polygons | 0.33 | 0.07 / 0.08 | 0.08 | 0.00 |
| Gap | Service ladder | heavy | Full navcat | 16.67 | 0.09 / 0.17 | 15.97 | 15.87 |
| Gap | Service ladder | heavy | Full Detour | 5.61 | 0.09 / 0.21 | 5.63 | 5.71 |
| Gap | Service ladder | heavy | Cell graph | 11.74 | 0.46 / 0.63 | 0.47 | 0.00 |
| Gap | Service ladder | heavy | Cached navcat tiles | 37.46 | 0.09 / 0.15 | 5.77 | 2.73 |
| Gap | Service ladder | scout | Prepared rooms | 0.35 | 0.09 / 0.19 | 0.10 | 0.00 |
| Gap | Service ladder | scout | Direct polygons | 0.25 | 0.06 / 0.08 | 0.07 | 0.00 |
| Gap | Service ladder | scout | Full navcat | 17.05 | 0.09 / 0.16 | 17.92 | 19.01 |
| Gap | Service ladder | scout | Full Detour | 6.73 | 0.10 / 0.19 | 6.03 | 6.62 |
| Gap | Service ladder | scout | Cell graph | 13.20 | 0.49 / 0.77 | 0.50 | 0.00 |
| Gap | Service ladder | scout | Cached navcat tiles | 34.39 | 0.10 / 0.25 | 4.70 | 1.92 |
| Gap | Service lift | heavy | Prepared rooms | 0.30 | 0.08 / 0.10 | 0.09 | 0.00 |
| Gap | Service lift | heavy | Direct polygons | 0.26 | 0.07 / 0.08 | 0.07 | 0.00 |
| Gap | Service lift | heavy | Full navcat | 15.69 | 0.09 / 0.10 | 15.07 | 16.01 |
| Gap | Service lift | heavy | Full Detour | 5.63 | 0.10 / 0.16 | 5.62 | 5.36 |
| Gap | Service lift | heavy | Cell graph | 9.89 | 0.33 / 0.60 | 0.32 | 0.00 |
| Gap | Service lift | heavy | Cached navcat tiles | 40.41 | 0.08 / 0.11 | 7.30 | 2.91 |
| Gap | Service lift | scout | Prepared rooms | 0.31 | 0.09 / 0.15 | 0.09 | 0.00 |
| Gap | Service lift | scout | Direct polygons | 0.30 | 0.07 / 0.09 | 0.08 | 0.00 |
| Gap | Service lift | scout | Full navcat | 16.80 | 0.09 / 0.15 | 16.92 | 17.05 |
| Gap | Service lift | scout | Full Detour | 5.26 | 0.09 / 0.10 | 5.54 | 5.67 |
| Gap | Service lift | scout | Cell graph | 12.62 | 0.35 / 0.53 | 0.35 | 0.00 |
| Gap | Service lift | scout | Cached navcat tiles | 35.48 | 0.09 / 0.17 | 6.28 | 1.89 |
| Gap | Rotated rooms | heavy | Prepared rooms | 0.26 | 0.08 / 0.11 | 0.08 | 0.00 |
| Gap | Rotated rooms | heavy | Direct polygons | 0.26 | 0.07 / 0.09 | 0.07 | 0.00 |
| Gap | Rotated rooms | heavy | Full navcat | 16.31 | 0.09 / 0.13 | 16.04 | 16.14 |
| Gap | Rotated rooms | heavy | Full Detour | 5.82 | 0.10 / 0.17 | 5.77 | 6.81 |
| Gap | Rotated rooms | heavy | Cell graph | 10.00 | 0.51 / 0.81 | 0.50 | 0.00 |
| Gap | Rotated rooms | heavy | Cached navcat tiles | 42.53 | 0.09 / 0.14 | 5.64 | 1.89 |
| Gap | Rotated rooms | scout | Prepared rooms | 0.34 | 0.09 / 0.18 | 0.09 | 0.00 |
| Gap | Rotated rooms | scout | Direct polygons | 0.29 | 0.07 / 0.11 | 0.07 | 0.00 |
| Gap | Rotated rooms | scout | Full navcat | 17.06 | 0.09 / 0.15 | 18.54 | 18.58 |
| Gap | Rotated rooms | scout | Full Detour | 5.92 | 0.09 / 0.10 | 5.82 | 5.75 |
| Gap | Rotated rooms | scout | Cell graph | 11.15 | 0.54 / 0.76 | 0.52 | 0.00 |
| Gap | Rotated rooms | scout | Cached navcat tiles | 34.83 | 0.11 / 0.15 | 5.36 | 1.90 |
| Box | Stair loop | heavy | Prepared rooms | 0.42 | 0.12 / 0.19 | 0.11 | 0.00 |
| Box | Stair loop | heavy | Direct polygons | 0.34 | 0.08 / 0.12 | 0.08 | 0.00 |
| Box | Stair loop | heavy | Full navcat | 17.12 | 0.09 / 0.12 | 17.39 | 22.62 |
| Box | Stair loop | heavy | Full Detour | 5.86 | 0.11 / 0.21 | 5.66 | 6.88 |
| Box | Stair loop | heavy | Detour TileCache | 11.49 | 0.11 / 0.22 | 0.44 | 0.10 |
| Box | Stair loop | heavy | Cell graph | 10.08 | 1.00 / 1.38 | 0.93 | 0.00 |
| Box | Stair loop | heavy | Cached navcat tiles | 45.19 | 0.10 / 0.17 | 7.43 | 2.11 |
| Box | Stair loop | scout | Prepared rooms | 0.65 | 0.15 / 0.40 | 0.17 | 0.00 |
| Box | Stair loop | scout | Direct polygons | 0.75 | 0.13 / 0.23 | 0.10 | 0.00 |
| Box | Stair loop | scout | Full navcat | 22.84 | 0.13 / 0.33 | 21.03 | 36.99 |
| Box | Stair loop | scout | Full Detour | 6.57 | 0.12 / 0.42 | 6.75 | 8.54 |
| Box | Stair loop | scout | Detour TileCache | 10.28 | 0.09 / 0.13 | 0.49 | 0.08 |
| Box | Stair loop | scout | Cell graph | 12.08 | 1.00 / 1.38 | 1.03 | 0.00 |
| Box | Stair loop | scout | Cached navcat tiles | 48.34 | 0.11 / 0.19 | 6.87 | 1.87 |
| Box | Service ladder | heavy | Prepared rooms | 0.33 | 0.08 / 0.12 | 0.09 | 0.00 |
| Box | Service ladder | heavy | Direct polygons | 0.30 | 0.07 / 0.15 | 0.07 | 0.00 |
| Box | Service ladder | heavy | Full navcat | 16.28 | 0.09 / 0.13 | 15.75 | 16.03 |
| Box | Service ladder | heavy | Full Detour | 5.40 | 0.09 / 0.26 | 5.55 | 5.47 |
| Box | Service ladder | heavy | Detour TileCache | 11.16 | 0.10 / 0.18 | 0.37 | 0.05 |
| Box | Service ladder | heavy | Cell graph | 12.02 | 0.44 / 0.61 | 0.45 | 0.00 |
| Box | Service ladder | heavy | Cached navcat tiles | 42.21 | 0.10 / 0.20 | 6.04 | 2.50 |
| Box | Service ladder | scout | Prepared rooms | 0.36 | 0.10 / 0.20 | 0.11 | 0.00 |
| Box | Service ladder | scout | Direct polygons | 0.33 | 0.08 / 0.11 | 0.08 | 0.00 |
| Box | Service ladder | scout | Full navcat | 16.18 | 0.09 / 0.15 | 16.12 | 16.87 |
| Box | Service ladder | scout | Full Detour | 5.42 | 0.09 / 0.14 | 5.41 | 5.30 |
| Box | Service ladder | scout | Detour TileCache | 9.48 | 0.09 / 0.19 | 0.35 | 0.05 |
| Box | Service ladder | scout | Cell graph | 12.89 | 0.49 / 0.85 | 0.48 | 0.00 |
| Box | Service ladder | scout | Cached navcat tiles | 34.46 | 0.09 / 0.13 | 5.21 | 1.54 |
| Box | Service lift | heavy | Prepared rooms | 0.43 | 0.13 / 0.17 | 0.13 | 0.00 |
| Box | Service lift | heavy | Direct polygons | 0.30 | 0.07 / 0.12 | 0.07 | 0.00 |
| Box | Service lift | heavy | Full navcat | 14.87 | 0.09 / 0.11 | 15.59 | 18.15 |
| Box | Service lift | heavy | Full Detour | 5.95 | 0.10 / 0.24 | 5.60 | 6.51 |
| Box | Service lift | heavy | Detour TileCache | 11.90 | 0.10 / 0.21 | 0.39 | 0.22 |
| Box | Service lift | heavy | Cell graph | 10.62 | 0.33 / 0.48 | 0.34 | 0.00 |
| Box | Service lift | heavy | Cached navcat tiles | 43.69 | 0.08 / 0.12 | 7.89 | 2.62 |
| Box | Service lift | scout | Prepared rooms | 0.32 | 0.09 / 0.16 | 0.09 | 0.00 |
| Box | Service lift | scout | Direct polygons | 0.31 | 0.07 / 0.12 | 0.08 | 0.00 |
| Box | Service lift | scout | Full navcat | 16.37 | 0.09 / 0.12 | 17.20 | 17.44 |
| Box | Service lift | scout | Full Detour | 5.93 | 0.09 / 0.18 | 5.82 | 5.82 |
| Box | Service lift | scout | Detour TileCache | 10.51 | 0.09 / 0.12 | 0.38 | 0.16 |
| Box | Service lift | scout | Cell graph | 10.96 | 0.34 / 0.46 | 0.36 | 0.00 |
| Box | Service lift | scout | Cached navcat tiles | 36.46 | 0.09 / 0.17 | 6.62 | 1.75 |
| Box | Rotated rooms | heavy | Prepared rooms | 0.30 | 0.09 / 0.11 | 0.09 | 0.00 |
| Box | Rotated rooms | heavy | Direct polygons | 0.26 | 0.07 / 0.11 | 0.08 | 0.00 |
| Box | Rotated rooms | heavy | Full navcat | 15.77 | 0.09 / 0.12 | 15.77 | 16.92 |
| Box | Rotated rooms | heavy | Full Detour | 5.69 | 0.10 / 0.12 | 5.62 | 5.49 |
| Box | Rotated rooms | heavy | Detour TileCache | 11.33 | 0.09 / 0.22 | 0.36 | 0.05 |
| Box | Rotated rooms | heavy | Cell graph | 9.08 | 0.48 / 0.62 | 0.56 | 0.00 |
| Box | Rotated rooms | heavy | Cached navcat tiles | 42.85 | 0.09 / 0.15 | 6.21 | 1.88 |
| Box | Rotated rooms | scout | Prepared rooms | 0.31 | 0.09 / 0.17 | 0.10 | 0.00 |
| Box | Rotated rooms | scout | Direct polygons | 0.30 | 0.07 / 0.12 | 0.08 | 0.00 |
| Box | Rotated rooms | scout | Full navcat | 17.44 | 0.09 / 0.16 | 17.70 | 20.19 |
| Box | Rotated rooms | scout | Full Detour | 5.80 | 0.09 / 0.22 | 5.91 | 5.87 |
| Box | Rotated rooms | scout | Detour TileCache | 9.58 | 0.09 / 0.20 | 0.35 | 0.05 |
| Box | Rotated rooms | scout | Cell graph | 10.25 | 0.51 / 0.73 | 0.51 | 0.00 |
| Box | Rotated rooms | scout | Cached navcat tiles | 35.73 | 0.09 / 0.15 | 5.26 | 1.66 |

</details>

### Local Desktop Explorer

Desktop Explorer v0.200.0-alpha-main, SDK7 7.30.1. One run per row with the scout. Millisecond clock readings can be zero for short spans. Edit time includes the wait between updates. The earlier six-mode smoke and the cached-tile checks ran separately.

| Run | Seed | Method | Event | Open (ms) | Edit to route (ms) | Update ticks |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Earlier smoke | Stair loop | Prepared rooms | Box | 2 | 0 | 1 |
| Earlier smoke | Stair loop | Direct polygons | Box | 4 | 1 | 1 |
| Earlier smoke | Stair loop | Full navcat | Box | 75 | 36 | 1 |
| Earlier smoke | Stair loop | Full Detour | Box | 56 | 7 | 1 |
| Earlier smoke | Stair loop | Detour TileCache | Box | 22 | 22 | 4 |
| Earlier smoke | Stair loop | Cell graph | Box | 18 | 2 | 1 |
| Earlier smoke | Service lift | Prepared rooms | Gap | 2 | 0 | 1 |
| Earlier smoke | Service lift | Prepared rooms | Lift | 3 | — | 0 |
| Cached tiles | Stair loop | Cached navcat tiles | Box | 73 | 28 | 6 |
| Cached tiles | Stair loop | Cached navcat tiles | Gap | 40 | 23 | 6 |

### Native route evidence

Five planar controls passed, including the disconnected platform. Distances below are centerline lengths in metres on the same triangles. The p95 columns describe their separate native and Node query scopes in milliseconds.

| Planar fixture | Funnel / shortcut / Polyanya (m) | Funnel / shortcut / Polyanya p95 (ms) |
| --- | ---: | ---: |
| Across the offset island | 10.40 / 10.40 / 10.00 | 0.174 / 0.126 / 0.006 |
| Same-side shortcut | 7.71 / 7.71 / 7.71 | 0.054 / 0.057 / 0.004 |
| Around the lower corner | 5.50 / 5.50 / 5.50 | 0.013 / 0.036 / 0.003 |
| Across both diagonal bands | 12.13 / 12.13 / 12.13 | 0.026 / 0.040 / 0.009 |
| Disconnected platform | — / — / — | 0.082 / 0.040 / <0.001 |

Landmass rerouted in all eight cases, sampled the unlinked shelf and confirmed it was disconnected and rejected a route after the middle room was removed. Reattaching the room restored the route. Times are single observations from the native lifecycle runner.

| Seed | Profile | Build (ms) | Close to route (ms) |
| --- | --- | ---: | ---: |
| Stair loop | scout | 0.296 | 0.035 |
| Stair loop | heavy | 0.036 | 0.023 |
| Service ladder | scout | 0.029 | 0.021 |
| Service ladder | heavy | 0.033 | 0.020 |
| Service lift | scout | 0.037 | 0.016 |
| Service lift | heavy | 0.025 | 0.014 |
| Rotated rooms | scout | 0.027 | 0.017 |
| Rotated rooms | heavy | 0.024 | 0.016 |

Both stored route views were opened through the SDK menu in Desktop Explorer. Their calculation ran in the native and Node tools.
<!-- procedural-results:end -->
