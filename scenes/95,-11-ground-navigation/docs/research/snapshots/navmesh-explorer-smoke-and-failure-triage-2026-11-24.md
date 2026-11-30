# SDK7 Explorer и разбор отказов каталога

24 ноября 2026. Проверялась корректность. Сравнительные замеры производительности и таблица README остались на предыдущем полном снимке.

## Explorer и модуль Detour

Проверено подготовленное превью SDK 7.30.1 `.comparison/wall-segments-sdk` с JS-фабрикой WASM, встроенной сборщиком в bundle. Один Explorer, локальный realm `127.0.0.1:8000`, parcel `95,-11`. Скрипт `.comparison/run-wall-segments-live.ps1` запустил три режима по очереди, дождался `[detour-wall-segments]` из `get_scene_logs` и завершил только собственные процессы.

- `-batchmode -nographics` выбрал `NullGfxDevice`. В пределах 48 с клиент не выдал ни одного результата сцены. Это зафиксированный тайм-аут проверки для этой сборки.
- `-batchmode` с GPU дал `NullReferenceException` в `SkyboxToCubemapRendererFeature.Create` до результата сцены.
- Обычное окно 960×540 дало четыре из четырёх `pass` в `RECIPE-PORTAL-WALL Classify a portal as a wall per NPC`.

| Движок | Фильтр | Видимых порталов | Сегментов | Закрытый портал является стеной | Вердикт |
| --- | --- | ---: | ---: | --- | --- |
| navcat | allowed | 1 | 4 | да | pass |
| Detour WASM с патчем | allowed | 1 | 4 | да | pass |
| navcat | denied | 0 | 4 | да | pass |
| Detour WASM с патчем | denied | 0 | 4 | да | pass |

Все необработанные записи с координатами сегментов находятся в `.comparison/wall-segments-live-windowed.json`. Журналы для трёх режимов находятся в `.comparison/wall-segments-live-*-player.log`. Это отдельное локальное превью. Для основного меню и остальных рецептов эта сессия Explorer результатов не даёт. [Аргументы запуска Unity Player](https://docs.unity.cn/6000.0/Documentation/Manual/PlayerCommandLineArguments.html)

## Многоэтажные off-mesh ссылки

В `E18 Радиус привязки off-mesh на разных этажах` Detour давал unreachable для всех четырёх условий. Изменение только Y приземления ничего не поменяло. В незалинкованном меше полигоны оказались на Y≈0,05 и 3,05 м при входных 0 и 3 м. Изменение только высоты точки старта на высоту её полигона восстановило оба положительных исхода. У Detour допуск по Y при привязке берётся из `walkableClimb`, отдельно от горизонтального радиуса ссылки. Для отрицательных проверок координаты приземления намеренно остаются исходными, включая вариант, где нужный этаж удалён. [Код привязки Detour](https://github.com/isaac-mason/recastnavigation/blob/599fd0f023181c0a484df2a18cf1d75a3553852e/Detour/Source/DetourNavMesh.cpp#L454-L611)

Поправлен `tools/catalog/topology.ts`. Тест `.comparison/verify-offmesh-radius.mts` на navcat и Detour теперь даёт `inside: complete/unreachable`, `outside: unreachable/unreachable`, `floorRemoved: unreachable/unreachable`, `intentionalUpper: unreachable/complete`. Проверены штатный и патченный WASM. `pnpm test` дал 68/68. Полная матрица после исправления не пересчитывалась.

## Оставшиеся 12 из исходного снимка

- `E14 Цена области при any-angle`. В navcat 0.4.1 сравнили обычный A*, `findNodePath` с `raycastDistance=30` и sliced any-angle с тем же радиусом (`.comparison/probe-any-angle-corridor.mts`). При весах 1 и 20 оба режима raycast вернули коридор из двух полигонов с ref цели, но straight path до цели не дошёл. Обычный A* дошёл и выбрал обход при ×20. Код обычного режима переносит указатель родителя через raycast, затем восстанавливает путь по указателям. Сначала исправить восстановление соседних полигонов, проверить каждый переход и достижение цели, затем отдельно проверить выбор по весу. В Detour JS 0.44.0 sliced any-angle остаётся отдельным расширением биндинга.
- `GAME-06 Slow terrain versus short route` и `GAME-08 Clearance preference across two valid lanes`. Тест требует меньшее время или меньшую стоимость фактически пройденного пути. Нативный поиск оптимизирует оценку по переходам полигонов. Сравнить оценку и интеграл по готовому пути на обоих допустимых коридорах. Если расхождение подтвердится, выбирать по реальной стоимости из нескольких путей на уровне приложения или менять модель поиска, сохранив нативную проверку отдельно.
- `G03 rooms and deceptively close goals`, `G04 deep maze`, `G05 obstacle density and disconnected islands`, `G07 street-junction stress`, `P07 clutter-speed curves`, `T06 recurring moving obstacle through clutter`, `M04 warehouse aisle scale`. Сохранить первую пару старт/цель, сетку, первый нарушенный сегмент, координаты snap, настройки bake и отдельно статус лимитов Detour. Для `G04 deep maze` тот же набор на `walls` уже проходит, хотя `cells` даёт отказы. Для `G07 street-junction stress` увеличение лимитов помогло 9 маршрутам Detour, один всё ещё расходится с эталоном. Эти причины нужно различить до изменения параметров или эталона.
- `M05 dense antipodal circle and precision`, `M06 crossing flows and gate event`. В последнем тайлы перестраиваются и запросы маршрута проходят, но физические контакты и пробки остаются. Для сохранения требований к зазору и прогрессу проверить допуск агентов к конфликтной зоне, очередь, фазы или резервирование. Измерять базовый crowd и crowd с диспетчером при одинаковой схеме движения.

Предыдущий полный снимок всех 13 отказов хранится в `navmesh-sdk7-self-contained-and-baseline-failures-2026-11-24.md`.
