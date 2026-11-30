# Early creator recipe timing tables

This is a dated record of the experiment. See the current [coverage audit](../../coverage-audit.md) and [reproduction guide](../../reproduce-catalogue.md) for what is implemented and how to rerun it.

Source notes from Kata **3jt7 TASK: Собрать библиотеку рецептов наземной навигации SDK7 для креаторов**.

# Node · замеры всего каталога SDK7

<!-- catalog-performance:begin -->
Run on 2026-11-24 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 in WASM. Measured 140/140 cases, 276 case/backend pairs.

The floor raycast recipe was rerun separately with the corrected Detour adapter and the same sampling policy.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Два этажа с одинаковыми XZ | planner / specified | 114.48 (98.18–126.64) · pass | 29.30 (26.37–38.83) · pass |
| E02 Узкий вертикальный поиск | planner / specified | 101.23 (100.54–119.72) · pass | 25.81 (23.18–26.65) · pass |
| E03 Рампа через многослойный тайл | planner / specified | 47.63 (46.16–49.32) · pass | 14.95 (13.99–16.40) · pass |
| E04 Потолок ровно по высоте агента | planner / specified | 159.70 (154.45–190.18) · pass | 40.66 (38.37–42.48) · pass |
| E05 Размер агента выбирает маршрут | planner / specified | 129.64 (121.55–135.65) · pass | 34.31 (33.03–36.50) · pass |
| E06 Пороги шага и наклона | planner / specified | 46.21 (42.42–54.85) · pass | 14.09 (13.41–14.70) · pass |
| E07 Проход через границу тайла | planner / specified | 64.90 (61.01–66.44) · pass | 23.32 (22.00–24.96) · pass |
| E08 Стена на соседнем тайле | planner / specified | 107.61 (106.30–109.79) · pass | 35.34 (33.85–36.62) · pass |
| E09 Вогнутый контур с двумя отверстиями | planner / specified | 44.51 (42.10–46.44) · pass | 12.42 (11.64–14.21) · pass |
| E10 Вырожденный треугольник на краю | planner / specified | 21.79 (21.68–25.40) · pass | unsupported: recast-navigation 0.44 declares setDetailTris but its WASM binding has no set_detailTris. The malformed detail input cannot be injected through this adapter. |
| E11 Соседние рёбра и ложный переход | planner / specified | 51.50 (49.51–53.78) · pass | 18.05 (17.38–23.90) · pass |
| E12 Несовпадение шага сетки bake и runtime | integration / specified | 10.01 (9.67–10.46) · pass | 4.54 (4.39–5.54) · pass |
| E13 Третий край в одном вокселе | planner / specified | 18.99 (16.32–19.78) · pass | 6.10 (5.13–6.25) · pass |
| E14 Цена области при any-angle | planner / specified | 36.41 (35.15–41.09) · fail | unsupported: Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search. |
| E15 Полигон с внутренней ссылкой 0 | planner / specified | 5.11 (4.99–5.69) · pass | unsupported: Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply. |
| E16 Полный, частичный и ограниченный запросы | planner / specified | 47.42 (45.68–50.80) · pass | 34.45 (32.43–35.29) · pass |
| E17 Односторонний спуск | planner / specified | 152.39 (147.81–195.85) · pass | 65.31 (63.83–66.97) · pass |
| E18 Радиус привязки off-mesh на разных этажах | planner / specified | 76.14 (71.06–89.06) · pass | 20.89 (19.86–29.25) · fail |
| E19 Локальное движение у off-mesh | integration / specified | 0.611 (0.474–0.794) · pass | 0.397 (0.321–0.572) · pass |
| E20 Фильтры регионов и off-mesh | planner / specified | 1.50 (1.35–1.63) · pass | 1.18 (0.774–1.28) · pass |
| E21 Сериализация кэша с переходом | integration / specified | 16.95 (16.34–26.53) · pass | 6.93 (5.69–9.95) · pass |
| E22 Дверь закрылась за один тик до подхода | integration / specified | 40.62 (35.33–44.12) · pass | 8.32 (7.76–8.74) · pass |
| E23 Очередь препятствий под нагрузкой | integration / specified | unsupported: Navcat has no Detour TileCache obstacle request queue or fixed cap of 64. | 140.55 (133.70–145.81) · pass |
| E24 Заменён тайл под сохранённым коридором | integration / specified | 13.10 (12.49–14.19) · pass | 6.35 (6.16–6.70) · pass |
| E25 Выбили агента из коридора | planner / specified | 26.25 (22.08–29.84) · pass | 11.61 (9.10–13.02) · pass |
| E26 Поворот и разъединение острова | integration / specified | 232.82 (223.73–242.22) · pass | 112.93 (108.71–137.63) · pass |
| E27 Разрешённые действия конкретного бота | planner / specified | 162.07 (157.91–170.15) · pass | 80.59 (79.36–82.17) · pass |
| GAME-01 One-way balcony descent | planner / specified | 22.61 (20.50–28.84) · pass | 12.23 (11.95–14.29) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 28.88 (27.38–32.04) · pass | 17.18 (16.37–17.63) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 126.70 (116.86–153.98) · pass | 38.53 (31.21–48.91) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 33.42 (32.63–35.31) · pass | 18.94 (18.31–19.56) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.105 (0.058–0.253) · pass | 0.109 (0.068–0.130) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 21.36 (19.56–25.88) · fail | 8.08 (7.07–9.00) · fail |
| GAME-07 Budgeted search in a hairpin | planner / specified | 75.55 (71.11–83.86) · pass | 27.24 (26.23–28.38) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 20.35 (18.84–21.31) · fail | 8.45 (7.70–8.78) · fail |
| GAME-09 Independently blocked adjacent doors | integration / specified | 72.13 (56.75–77.69) · pass | 25.47 (23.39–27.66) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 41.89 (40.37–47.01) · pass | 17.31 (16.86–18.09) · pass |
| GAME-11 Team-gated connector | planner / specified | 48.18 (46.11–53.56) · pass | 24.98 (23.86–25.50) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 26.42 (25.99–31.15) · pass | 7.92 (7.67–9.78) · pass |
| GAME-13 Moving docking bridge | integration / specified | 73.51 (68.70–78.53) · pass | 25.03 (24.89–26.47) · pass |

| GAME-14 Batched debris edits across tile seams | integration / specified | 983.43 (965.67–1028.41) · pass | 861.09 (855.82–902.76) · pass |
| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 27.46 (26.40–29.72) · pass | 9.42 (9.29–12.85) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.005 (0.005–0.007) · pass | 0.006 (0.005–0.011) · pass |
| GAME-17 Elevator boarding window | integration / specified | 38.86 (37.76–42.61) · pass | 14.20 (12.82–16.98) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 48.43 (44.06–51.69) · pass | 11.76 (11.55–12.58) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 46.90 (45.15–50.44) · pass | 24.64 (23.78–25.74) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 69.70 (66.64–71.84) · pass | 30.67 (29.58–32.62) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 9.62 (8.89–10.29) · pass | 4.27 (3.76–4.63) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 13.77 (13.23–15.48) · pass | 5.78 (5.52–8.22) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 217.95 (210.80–237.47) · pass | 111.87 (110.06–130.99) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 6.85 (5.98–10.10) · pass | 3.26 (2.58–4.68) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 7.07 (6.54–7.20) · pass | 2.91 (2.71–3.20) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 12.74 (11.96–13.81) · pass | 4.89 (4.78–5.47) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1679.01 (1535.96–1752.31) · pass | 1391.89 (1356.65–1415.17) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 1040.51 (908.98–1095.02) · pass | 1035.53 (847.93–1086.90) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 10.47 (9.59–13.26) · pass | 5.75 (4.62–6.16) · pass |
| G01 blocked corner | benchmark / specified | 0.339 (0.289–0.478) · pass | 0.274 (0.214–0.480) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 1203.74 (1128.15–1244.80) · pass | 352.96 (343.35–387.02) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 247.93 (242.28–285.79) · fail | 114.12 (105.26–121.12) · fail |
| G04 deep maze | benchmark / specified | 9403.87 (8767.58–9737.70) · fail | 4275.81 (4032.52–4524.73) · fail |
| G05 obstacle density and disconnected islands | benchmark / specified | 858.88 (851.80–880.23) · fail | 563.87 (548.33–600.68) · pass |
| G06 organic dungeon regression | benchmark / specified | 596.69 (594.73–634.17) · pass | 237.62 (230.84–297.78) · pass |
| G07 street-junction stress | benchmark / specified | 6090.86 (5656.41–7006.09) · pass | 3919.53 (3794.88–4372.40) · fail |
| P01 shortest path around a hole | benchmark / specified | 41.11 (34.70–45.15) · pass | 11.86 (10.32–13.15) · pass |
| P02 tessellation invariance | benchmark / specified | 149.86 (77.43–175.48) · pass | 48.24 (32.36–63.68) · pass |
| P03 clearance straddles threshold | benchmark / specified | 887.03 (838.46–1205.62) · pass | 176.79 (163.07–233.74) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 18.04 (17.07–24.55) · pass | 9.23 (7.01–10.95) · pass |
| P05 stacked, gated directed traversal | planner / specified | 73.53 (70.72–88.06) · pass | 33.25 (31.39–37.70) · pass |
| P06 static many-query scaling | benchmark / specified | 39.86 (38.05–42.07) · pass | 40.11 (29.75–41.44) · pass |
| P07 clutter-speed curves | benchmark / specified | 1989.12 (1879.71–2054.60) · fail | 857.98 (401.29–914.26) · fail |
| T01 edge changes under an existing path | integration / specified | 85.15 (77.23–88.31) · pass | 23.35 (22.98–25.81) · pass |
| T02 wait for a safe doorway | controller / specified | 0.014 (0.013–0.033) · pass | 0.015 (0.013–0.017) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.013 (0.013–0.056) · pass | 0.014 (0.013–0.019) · pass |
| T04 collision hidden between ticks | controller / specified | 0.017 (0.015–0.018) · pass | 0.016 (0.015–0.040) · pass |
| T05 weights change under load | integration / specified | 137.85 (137.00–140.98) · pass | 73.82 (68.53–78.84) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2252.57 (1889.67–2401.04) · fail | 926.71 (856.05–1118.22) · fail |
| M01 passing bay and opposing swap | controller / specified | 0.101 (0.065–0.103) · pass | 0.109 (0.089–0.134) · pass |
| M02 goal residency changes solvability | controller / specified | 0.054 (0.048–0.084) · pass | 0.053 (0.048–0.089) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.016 (0.011–0.055) · pass | 0.016 (0.011–0.017) · pass |
| M04 warehouse aisle scale | benchmark / specified | 669.09 (590.37–723.14) · fail | 407.36 (375.13–499.05) · fail |
| M05 dense antipodal circle and precision | benchmark / specified | 7451.09 (6552.64–7989.22) · fail | 2627.14 (2534.17–3075.77) · fail |
| M06 crossing flows and gate event | benchmark / specified | 1053.86 (1027.32–1070.03) · fail | 361.66 (350.21–377.58) · fail |
| GAME-T01 Разбег из неподходящей позы | integration / specified | 34.68 (32.16–48.80) · pass | 12.98 (11.85–18.41) · pass |
| GAME-T02 Пролёт через область цели без посадки | integration / specified | 1.60 (1.46–1.83) · pass | 0.934 (0.782–1.16) · pass |
| GAME-T03 Выход из приседа вплотную к рву | integration / specified | 11.49 (10.99–14.87) · pass | 4.10 (4.00–6.94) · pass |
| GAME-T04 Касание пусковой платформы по событию | controller / specified | 0.077 (0.076–0.141) · pass | 0.076 (0.075–0.209) · pass |
| GAME-T05 Импульс перескочил промежуточные точки | controller / specified | 0.119 (0.105–0.137) · pass | 0.111 (0.106–0.135) · pass |
| GAME-T06 Боковой сброс и восстановление посадки | integration / specified | 5.01 (4.64–6.29) · pass | 2.17 (1.96–2.43) · pass |
| GAME-T07 Ресурс закончился после поиска | controller / specified | 0.200 (0.189–0.210) · pass | 0.209 (0.194–0.984) · pass |
| GAME-T08 Перелезание за нужную полку | integration / specified | 17.19 (16.00–21.78) · pass | 7.40 (6.87–10.52) · pass |
| GAME-T09 Зацеп есть, но ставить ноги некуда | controller / specified | 0.014 (0.013–0.016) · pass | 0.015 (0.013–0.035) · pass |

| GAME-T10 Перелезание только с вершины прыжка | controller / specified | 0.090 (0.087–0.105) · pass | 0.093 (0.089–0.117) · pass |
| GAME-T11 Перелезть, проскользить и сразу перепрыгнуть | controller / specified | 1.20 (1.06–1.27) · pass | 1.09 (1.07–1.22) · pass |
| GAME-T12 Боковой контакт со стеной и отскок | integration / specified | 8.76 (8.64–8.88) · pass | 5.13 (4.52–6.04) · pass |
| GAME-T13 Лестница доступна только с правильной стороны | integration / specified | 81.11 (74.03–82.43) · pass | 23.14 (22.80–24.73) · pass |
| GAME-T14 Физика подхватила нисходящую лестницу раньше цели | integration / specified | 0.682 (0.608–0.844) · pass | 0.397 (0.332–0.653) · pass |
| GAME-T15 Верх лестницы ещё не конец перехода | integration / specified | 54.83 (51.80–65.14) · pass | 16.83 (16.54–19.31) · pass |
| GAME-T16 Локальное исключение после повторных промахов | integration / specified | 10.46 (9.92–11.66) · pass | 6.43 (5.89–7.56) · pass |
| GAME-T17 Посадка соскользнула, попытка потратила время | controller / specified | 0.534 (0.506–0.544) · pass | 0.507 (0.487–0.699) · pass |
| TALK-T01 Разбег зависит от состояния в точке старта | integration / specified | 17.11 (15.85–25.53) · pass | 6.00 (5.80–8.89) · pass |
| TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения | controller / specified | 0.307 (0.265–0.647) · pass | 0.394 (0.265–0.495) · pass |
| TALK-T03 Короткий прыжок с риском против длинного надёжного | controller / specified | 1.76 (1.61–1.99) · pass | 1.73 (1.56–3.34) · pass |
| TALK-T04 Два корректных прыжка образуют непроходимую цепочку | integration / specified | 7.87 (7.59–11.11) · pass | 2.98 (2.66–4.66) · pass |
| TALK-T05 Ускоритель и двойной прыжок через этаж | controller / specified | 1.27 (0.793–1.33) · pass | 1.15 (0.797–1.23) · pass |
| TALK-T06 Генератор 3D-фикстур с доказательством проходимости | integration / specified | 4.55 (4.28–5.39) · pass | 3.59 (3.39–4.01) · pass |
| TALK-T07 Свободная траектория vault без опоры для руки | integration / specified | 47.24 (43.28–63.89) · pass | 24.35 (22.25–36.41) · pass |
| TALK-T08 Тонкая полка между пробами | controller / specified | 0.043 (0.031–0.091) · pass | 0.058 (0.032–0.138) · pass |
| TALK-T09 Mantle перехватывает уже начатый прыжок | controller / specified | 0.456 (0.447–0.538) · pass | 0.454 (0.451–0.508) · pass |
| TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит | integration / specified | 9.35 (8.86–12.96) · pass | 3.80 (3.35–5.95) · pass |
| TALK-T11 Цепочка «вис → вис» без возврата на пол | integration / specified | 8.13 (7.80–8.99) · pass | 4.32 (4.09–5.44) · pass |
| TALK-T12 Точка входа валидна только вместе с направлением и клипом | controller / specified | 0.048 (0.044–0.064) · pass | 0.051 (0.046–0.067) · pass |
| TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы | controller / specified | 0.319 (0.278–0.371) · pass | 0.297 (0.274–0.987) · pass |
| TALK-T14 Падение после vault сбрасывает переносимый импульс | controller / specified | 0.556 (0.536–0.635) · pass | 0.553 (0.543–0.582) · pass |
| TALK-T15 Поздняя коррекция прыжка за пределом управляемости | controller / specified | 0.418 (0.362–0.650) · pass | 0.441 (0.398–0.816) · pass |
| EXEC-T01 Отмена запроса в двух фазах прыжка | integration / specified | 25.89 (23.63–30.34) · pass | 9.54 (8.92–10.47) · pass |
| EXEC-T02 Позднее завершение отменённого перехода | controller / specified | 0.006 (0.005–0.018) · pass | 0.007 (0.005–0.032) · pass |
| EXEC-T03 Один источник перемещения и возврат в avoidance | controller / specified | 0.144 (0.134–0.213) · pass | 0.160 (0.136–0.182) · pass |
| EXEC-T04 Повторный вход из события waypoint | integration / specified | 8.39 (6.26–9.21) · pass | 6.51 (3.88–7.06) · pass |
| EXEC-T05 Реверсивный переход и локальные координаты | integration / specified | 26.65 (26.16–29.00) · pass | 14.48 (14.41–15.64) · pass |
| EXEC-T06 Широкий переход с несколькими точками приземления | integration / specified | 23.53 (22.59–26.37) · pass | 11.09 (10.91–11.42) · pass |
| EXEC-T07 Встречная очередь на однополосной лестнице | integration / specified | 239.74 (234.69–269.31) · pass | 73.53 (71.33–91.50) · pass |
| EXEC-T08 Лестница свободна, сход занят | integration / specified | 54.22 (50.93–72.54) · pass | 16.72 (16.03–23.61) · pass |
| EXEC-T09 Привязка к движущейся опоре при ожидании | integration / specified | 2.63 (2.48–2.70) · pass | 1.14 (1.06–1.54) · pass |
| EXEC-T10 Прыжок вдоль стены, ложный контакт пола | controller / specified | 0.074 (0.073–0.109) · pass | 0.079 (0.073–0.084) · pass |
| EXEC-T11 Касание кромки при посадке | controller / specified | 0.050 (0.050–0.123) · pass | 0.052 (0.050–0.069) · pass |
| EXEC-T12 Ложный автоподъём вдоль стены | controller / specified | 1.03 (1.00–1.34) · pass | 1.10 (1.01–1.29) · pass |
| EXEC-T13 Ступень подходящей высоты с непригодным верхом | controller / specified | 0.016 (0.016–0.028) · pass | 0.018 (0.016–0.120) · pass |
| EXEC-T14 Исчезнувшая посадочная поверхность после отрыва | integration / specified | 37.59 (35.17–44.10) · pass | 10.83 (10.78–10.99) · pass |
| EXEC-T15 Анимация закончилась, корпус не дошёл | controller / specified | 0.787 (0.740–0.853) · pass | 0.744 (0.704–0.816) · pass |
| EXEC-T16 Два близких перехода, обязательная промежуточная опора | integration / specified | 25.01 (24.35–33.77) · pass | 8.83 (8.35–13.87) · pass |

| SDK-T01 Подтверждение перехвата пришло через тик | integration / adapted | 5.63 (5.56–5.93) · pass | 2.03 (1.91–2.97) · pass |
| SDK-T02 Запечённая точка посадки ещё без коллайдера | integration / adapted | 7.01 (6.63–9.99) · pass | 4.47 (4.25–4.83) · pass |
| SDK-T03 Два игрока на посадке без уникальных ID луча | controller / adapted | 0.014 (0.008–0.044) · pass | 0.012 (0.008–0.146) · pass |
| SDK-T04 Переход между пространствами координат на поручне | integration / adapted | 4.92 (4.65–7.37) · pass | 2.94 (2.81–3.98) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 30.55 (29.57–32.79) · pass | 11.31 (9.99–11.89) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 29.32 (26.03–30.58) · pass | 10.30 (9.68–11.65) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 97.81 (93.11–109.29) · pass | 26.34 (24.79–39.30) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 107.43 (101.48–144.31) · pass | 30.00 (28.38–31.29) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 123.66 (121.55–134.47) · pass | 40.34 (38.78–43.19) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 85.35 (81.26–88.73) · pass | 27.50 (26.09–28.03) · pass |

</details>

Recipe phase totals below use the first measured or failed trial in the JSON report. Each cell is bake / query in milliseconds across the fixture variants and controls. The end-to-end table above uses all measured trials.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 26.58 / 0.193 | 8.32 / 0.102 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 25.61 / 0.219 | 7.37 / 0.150 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 97.36 / 0.136 | 25.75 / 0.126 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 141.69 / 1.94 | 29.70 / 0.856 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 119.99 / 0.522 | 38.75 / 0.337 |
| RECIPE-CROUCH Switch NPC height for a low passage | 80.19 / 0.520 | 25.16 / 0.369 |
<!-- catalog-performance:end -->

# Node · замеры 154 кейсов наземной навигации SDK7

<!-- catalog-performance:begin -->
Run on 2026-11-24 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 in WASM. Measured 154/154 cases, 303 case/backend pairs.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Два этажа с одинаковыми XZ | planner / specified | 56.51 (45.92–92.74) · pass | 13.22 (12.44–19.82) · pass |
| E02 Узкий вертикальный поиск | planner / specified | 58.20 (54.83–63.82) · pass | 15.40 (13.17–15.77) · pass |
| E03 Рампа через многослойный тайл | planner / specified | 26.47 (24.37–33.71) · pass | 7.58 (6.81–7.75) · pass |
| E04 Потолок ровно по высоте агента | planner / specified | 78.16 (73.89–92.82) · pass | 19.58 (18.72–19.87) · pass |
| E05 Размер агента выбирает маршрут | planner / specified | 64.78 (60.41–68.92) · pass | 16.97 (16.36–19.03) · pass |
| E06 Пороги шага и наклона | planner / specified | 20.91 (19.94–21.42) · pass | 6.69 (5.98–7.01) · pass |
| E07 Проход через границу тайла | planner / specified | 30.31 (29.90–32.70) · pass | 10.95 (10.50–12.17) · pass |
| E08 Стена на соседнем тайле | planner / specified | 53.85 (51.42–59.72) · pass | 16.91 (15.94–17.56) · pass |
| E09 Вогнутый контур с двумя отверстиями | planner / specified | 22.64 (22.52–24.45) · pass | 6.37 (6.19–6.54) · pass |
| E10 Вырожденный треугольник на краю | planner / specified | 11.75 (11.21–13.55) · pass | unsupported: recast-navigation 0.44 declares setDetailTris but its WASM binding has no set_detailTris. The malformed detail input cannot be injected through this adapter. |
| E11 Соседние рёбра и ложный переход | planner / specified | 28.02 (25.89–36.86) · pass | 9.51 (9.15–10.90) · pass |
| E12 Несовпадение шага сетки bake и runtime | integration / specified | 5.58 (5.39–5.83) · pass | 2.46 (2.26–2.74) · pass |
| E13 Третий край в одном вокселе | planner / specified | 13.57 (9.53–16.03) · pass | 3.27 (2.98–3.66) · pass |
| E14 Цена области при any-angle | planner / specified | 21.17 (20.18–23.45) · fail | unsupported: Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search. |
| E15 Полигон с внутренней ссылкой 0 | planner / specified | 2.95 (2.78–3.05) · pass | unsupported: Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply. |
| E16 Полный, частичный и ограниченный запросы | planner / specified | 26.36 (25.06–27.78) · pass | 19.87 (19.01–20.29) · pass |
| E17 Односторонний спуск | planner / specified | 86.91 (81.63–87.49) · pass | 36.28 (35.96–37.70) · pass |
| E18 Радиус привязки off-mesh на разных этажах | planner / specified | 40.03 (38.26–42.20) · pass | 10.73 (10.40–10.85) · fail |
| E19 Локальное движение у off-mesh | integration / specified | 0.299 (0.277–0.448) · pass | 0.205 (0.172–0.269) · pass |
| E20 Фильтры регионов и off-mesh | planner / specified | 0.787 (0.761–0.929) · pass | 0.470 (0.419–0.620) · pass |
| E21 Сериализация кэша с переходом | integration / specified | 8.61 (8.02–11.01) · pass | 3.80 (3.23–4.33) · pass |
| E22 Дверь закрылась за один тик до подхода | integration / specified | 18.21 (17.73–21.25) · pass | 4.24 (3.85–4.63) · pass |
| E23 Очередь препятствий под нагрузкой | integration / specified | unsupported: Navcat has no Detour TileCache obstacle request queue or fixed cap of 64. | 54.47 (53.61–55.46) · pass |
| E24 Заменён тайл под сохранённым коридором | integration / specified | 5.28 (4.78–5.73) · pass | 2.41 (2.15–3.05) · pass |
| E25 Выбили агента из коридора | planner / specified | 11.28 (10.98–12.42) · pass | 4.68 (4.40–4.86) · pass |
| E26 Поворот и разъединение острова | integration / specified | 120.09 (114.98–132.58) · pass | 56.70 (54.44–57.98) · pass |
| E27 Разрешённые действия конкретного бота | planner / specified | 95.11 (81.72–117.87) · pass | 42.62 (41.27–65.24) · pass |
| GAME-01 One-way balcony descent | planner / specified | 17.92 (17.49–21.43) · pass | 9.89 (9.39–10.24) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 19.21 (17.51–25.16) · pass | 11.74 (10.41–13.78) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 61.61 (59.39–73.02) · pass | 16.29 (15.38–16.71) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 17.19 (17.02–19.13) · pass | 9.79 (9.44–11.39) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.047 (0.040–0.186) · pass | 0.043 (0.042–0.069) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 8.90 (8.52–9.81) · fail | 3.54 (3.27–3.72) · fail |
| GAME-07 Budgeted search in a hairpin | planner / specified | 46.20 (42.28–58.29) · pass | 16.34 (13.26–19.32) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 12.34 (9.81–15.40) · fail | 5.15 (3.78–6.69) · fail |
| GAME-09 Independently blocked adjacent doors | integration / specified | 27.28 (24.10–28.33) · pass | 9.94 (9.33–10.82) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 21.80 (21.30–24.00) · pass | 8.68 (8.22–9.43) · pass |
| GAME-11 Team-gated connector | planner / specified | 29.66 (26.95–38.52) · pass | 16.04 (13.16–17.03) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 28.59 (21.99–41.36) · pass | 11.74 (3.96–12.82) · pass |
| GAME-13 Moving docking bridge | integration / specified | 74.54 (72.90–90.15) · pass | 26.61 (25.81–29.37) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 1084.87 (944.35–1267.64) · pass | 927.76 (775.82–1091.12) · pass |

| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 26.24 (22.29–30.33) · pass | 8.28 (7.61–11.99) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.006 (0.005–0.006) · pass | 0.006 (0.005–0.011) · pass |
| GAME-17 Elevator boarding window | integration / specified | 21.30 (17.41–27.77) · pass | 6.95 (5.71–9.31) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 43.24 (40.24–52.39) · pass | 11.34 (10.78–11.45) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 43.13 (42.44–49.97) · pass | 22.36 (21.62–24.77) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 72.44 (66.10–100.86) · pass | 34.41 (30.81–47.02) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 8.34 (8.18–8.67) · pass | 3.71 (3.19–4.12) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 12.59 (11.87–13.85) · pass | 5.45 (4.91–6.86) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 211.75 (202.06–223.24) · pass | 108.09 (106.26–112.23) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 6.21 (6.06–6.42) · pass | 2.64 (2.40–3.07) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 6.61 (6.11–7.49) · pass | 3.02 (2.47–4.19) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 11.85 (11.43–15.05) · pass | 4.78 (4.47–5.38) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1526.53 (1472.22–1580.60) · pass | 1266.61 (1248.00–1287.98) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 875.40 (854.07–960.64) · pass | 808.42 (786.22–830.31) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 8.96 (8.10–9.38) · pass | 3.91 (3.50–4.35) · pass |
| G01 blocked corner | benchmark / specified | 0.238 (0.217–0.286) · pass | 0.222 (0.175–0.228) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 1174.05 (1069.27–1179.96) · pass | 331.16 (309.74–339.47) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 233.77 (227.80–235.26) · fail | 101.95 (96.82–111.96) · fail |
| G04 deep maze | benchmark / specified | 8823.73 (8717.54–10083.65) · fail | 3787.41 (3747.49–4210.26) · fail |
| G05 obstacle density and disconnected islands | benchmark / specified | 858.31 (809.95–888.87) · fail | 531.01 (525.84–578.79) · pass |
| G06 organic dungeon regression | benchmark / specified | 701.73 (683.75–775.62) · pass | 308.35 (252.94–320.59) · pass |
| G07 street-junction stress | benchmark / specified | 7126.41 (5693.96–7643.04) · pass | 3775.57 (3749.34–3983.21) · fail |
| P01 shortest path around a hole | benchmark / specified | 39.31 (37.14–54.51) · pass | 11.13 (9.59–13.53) · pass |
| P02 tessellation invariance | benchmark / specified | 181.07 (162.72–200.93) · pass | 51.30 (49.26–57.24) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1622.00 (1447.79–1640.81) · pass | 326.04 (289.07–361.68) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 16.20 (15.69–17.50) · pass | 6.42 (6.02–6.71) · pass |
| P05 stacked, gated directed traversal | planner / specified | 70.53 (64.38–73.98) · pass | 30.00 (29.18–31.64) · pass |
| P06 static many-query scaling | benchmark / specified | 39.55 (36.76–47.51) · pass | 46.98 (32.78–48.95) · pass |
| P07 clutter-speed curves | benchmark / specified | 2353.13 (1934.05–2639.94) · fail | 955.19 (813.18–1021.86) · fail |
| T01 edge changes under an existing path | integration / specified | 124.92 (104.37–127.10) · pass | 39.15 (28.58–40.41) · pass |
| T02 wait for a safe doorway | controller / specified | 0.022 (0.021–0.043) · pass | 0.023 (0.022–0.030) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.020 (0.018–0.073) · pass | 0.022 (0.020–0.027) · pass |
| T04 collision hidden between ticks | controller / specified | 0.020 (0.017–0.024) · pass | 0.023 (0.018–0.041) · pass |
| T05 weights change under load | integration / specified | 152.22 (144.90–179.06) · pass | 78.94 (74.04–81.96) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2273.00 (2145.52–2524.30) · fail | 1111.67 (958.59–1241.36) · fail |
| M01 passing bay and opposing swap | controller / specified | 0.061 (0.055–0.139) · pass | 0.081 (0.065–0.120) · pass |
| M02 goal residency changes solvability | controller / specified | 0.042 (0.040–0.043) · pass | 0.042 (0.041–0.049) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.014 (0.013–0.015) · pass | 0.014 (0.014–0.017) · pass |
| M04 warehouse aisle scale | benchmark / specified | 744.20 (652.11–861.18) · fail | 446.23 (442.91–465.25) · fail |
| M05 dense antipodal circle and precision | benchmark / specified | 7104.40 (6546.11–7295.66) · fail | 2770.86 (2578.61–2918.74) · fail |
| M06 crossing flows and gate event | benchmark / specified | 1123.79 (1009.98–1198.91) · fail | 367.68 (352.81–427.93) · fail |
| GAME-T01 Разбег из неподходящей позы | integration / specified | 21.82 (15.53–23.88) · pass | 6.77 (5.44–9.04) · pass |
| GAME-T02 Пролёт через область цели без посадки | integration / specified | 2.25 (1.78–2.47) · pass | 1.26 (0.900–1.32) · pass |
| GAME-T03 Выход из приседа вплотную к рву | integration / specified | 6.00 (5.00–8.43) · pass | 2.36 (1.77–3.29) · pass |
| GAME-T04 Касание пусковой платформы по событию | controller / specified | 0.141 (0.064–0.164) · pass | 0.109 (0.079–0.220) · pass |
| GAME-T05 Импульс перескочил промежуточные точки | controller / specified | 0.194 (0.150–0.235) · pass | 0.174 (0.171–0.216) · pass |
| GAME-T06 Боковой сброс и восстановление посадки | integration / specified | 6.94 (6.02–7.60) · pass | 2.87 (2.69–3.26) · pass |
| GAME-T07 Ресурс закончился после поиска | controller / specified | 0.241 (0.213–0.379) · pass | 0.303 (0.208–0.326) · pass |
| GAME-T08 Перелезание за нужную полку | integration / specified | 9.16 (7.34–15.12) · pass | 4.70 (3.02–6.10) · pass |
| GAME-T09 Зацеп есть, но ставить ноги некуда | controller / specified | 0.024 (0.022–0.026) · pass | 0.024 (0.022–0.041) · pass |
| GAME-T10 Перелезание только с вершины прыжка | controller / specified | 0.149 (0.145–0.172) · pass | 0.162 (0.147–0.189) · pass |

| GAME-T11 Перелезть, проскользить и сразу перепрыгнуть | controller / specified | 1.16 (1.12–1.78) · pass | 1.18 (1.14–1.80) · pass |
| GAME-T12 Боковой контакт со стеной и отскок | integration / specified | 9.21 (9.14–9.57) · pass | 5.04 (4.70–5.66) · pass |
| GAME-T13 Лестница доступна только с правильной стороны | integration / specified | 39.20 (37.07–58.90) · pass | 11.68 (9.70–17.06) · pass |
| GAME-T14 Физика подхватила нисходящую лестницу раньше цели | integration / specified | 0.661 (0.640–0.716) · pass | 0.406 (0.344–0.495) · pass |
| GAME-T15 Верх лестницы ещё не конец перехода | integration / specified | 27.52 (23.34–37.47) · pass | 8.99 (8.06–10.49) · pass |
| GAME-T16 Локальное исключение после повторных промахов | integration / specified | 14.53 (10.80–15.09) · pass | 8.88 (6.97–10.22) · pass |
| GAME-T17 Посадка соскользнула, попытка потратила время | controller / specified | 0.749 (0.553–1.45) · pass | 0.566 (0.407–0.893) · pass |
| TALK-T01 Разбег зависит от состояния в точке старта | integration / specified | 9.10 (8.06–11.80) · pass | 2.96 (2.57–4.13) · pass |
| TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения | controller / specified | 0.394 (0.290–0.465) · pass | 0.489 (0.265–0.546) · pass |
| TALK-T03 Короткий прыжок с риском против длинного надёжного | controller / specified | 1.77 (1.71–1.88) · pass | 1.73 (1.66–1.80) · pass |
| TALK-T04 Два корректных прыжка образуют непроходимую цепочку | integration / specified | 4.02 (3.27–5.94) · pass | 1.46 (1.07–2.44) · pass |
| TALK-T05 Ускоритель и двойной прыжок через этаж | controller / specified | 1.25 (1.13–1.42) · pass | 1.25 (1.19–1.28) · pass |
| TALK-T06 Генератор 3D-фикстур с доказательством проходимости | integration / specified | 4.82 (4.72–6.76) · pass | 4.43 (3.72–5.12) · pass |
| TALK-T07 Свободная траектория vault без опоры для руки | integration / specified | 25.04 (18.13–37.48) · pass | 12.30 (9.30–19.79) · pass |
| TALK-T08 Тонкая полка между пробами | controller / specified | 0.034 (0.032–0.048) · pass | 0.050 (0.033–0.067) · pass |
| TALK-T09 Mantle перехватывает уже начатый прыжок | controller / specified | 0.514 (0.486–0.736) · pass | 0.691 (0.635–0.823) · pass |
| TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит | integration / specified | 4.80 (3.81–7.73) · pass | 1.85 (1.51–2.83) · pass |
| TALK-T11 Цепочка «вис → вис» без возврата на пол | integration / specified | 4.09 (3.62–8.37) · pass | 2.75 (1.91–4.61) · pass |
| TALK-T12 Точка входа валидна только вместе с направлением и клипом | controller / specified | 0.051 (0.047–0.075) · pass | 0.052 (0.048–0.058) · pass |
| TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы | controller / specified | 0.363 (0.303–0.629) · pass | 0.339 (0.297–0.507) · pass |
| TALK-T14 Падение после vault сбрасывает переносимый импульс | controller / specified | 0.593 (0.511–0.727) · pass | 0.639 (0.548–0.855) · pass |
| TALK-T15 Поздняя коррекция прыжка за пределом управляемости | controller / specified | 0.399 (0.370–0.958) · pass | 0.517 (0.436–1.04) · pass |
| EXEC-T01 Отмена запроса в двух фазах прыжка | integration / specified | 15.67 (12.03–21.92) · pass | 5.86 (4.32–9.27) · pass |
| EXEC-T02 Позднее завершение отменённого перехода | controller / specified | 0.006 (0.005–0.019) · pass | 0.007 (0.005–0.049) · pass |
| EXEC-T03 Один источник перемещения и возврат в avoidance | controller / specified | 0.146 (0.141–0.184) · pass | 0.196 (0.149–0.202) · pass |
| EXEC-T04 Повторный вход из события waypoint | integration / specified | 7.56 (7.37–8.83) · pass | 5.02 (4.84–6.19) · pass |
| EXEC-T05 Реверсивный переход и локальные координаты | integration / specified | 28.35 (27.48–29.87) · pass | 16.28 (14.65–17.47) · pass |
| EXEC-T06 Широкий переход с несколькими точками приземления | integration / specified | 24.41 (23.72–30.33) · pass | 11.45 (11.19–12.17) · pass |
| EXEC-T07 Встречная очередь на однополосной лестнице | integration / specified | 118.96 (98.68–192.39) · pass | 39.17 (29.95–58.44) · pass |
| EXEC-T08 Лестница свободна, сход занят | integration / specified | 28.98 (23.38–42.84) · pass | 8.14 (6.65–11.38) · pass |
| EXEC-T09 Привязка к движущейся опоре при ожидании | integration / specified | 2.79 (2.57–2.80) · pass | 1.17 (1.12–1.22) · pass |
| EXEC-T10 Прыжок вдоль стены, ложный контакт пола | controller / specified | 0.090 (0.073–0.133) · pass | 0.074 (0.074–0.084) · pass |
| EXEC-T11 Касание кромки при посадке | controller / specified | 0.047 (0.045–0.048) · pass | 0.047 (0.046–0.050) · pass |
| EXEC-T12 Ложный автоподъём вдоль стены | controller / specified | 0.998 (0.916–1.11) · pass | 1.000 (0.981–1.16) · pass |
| EXEC-T13 Ступень подходящей высоты с непригодным верхом | controller / specified | 0.015 (0.014–0.056) · pass | 0.016 (0.015–0.018) · pass |
| EXEC-T14 Исчезнувшая посадочная поверхность после отрыва | integration / specified | 20.15 (15.99–37.01) · pass | 5.36 (4.60–9.24) · pass |
| EXEC-T15 Анимация закончилась, корпус не дошёл | controller / specified | 0.836 (0.718–2.72) · pass | 0.792 (0.766–1.05) · pass |
| EXEC-T16 Два близких перехода, обязательная промежуточная опора | integration / specified | 12.64 (10.43–20.37) · pass | 4.72 (3.38–7.10) · pass |
| SDK-T01 Подтверждение перехвата пришло через тик | integration / adapted | 2.96 (2.66–5.04) · pass | 1.14 (0.878–1.77) · pass |

| SDK-T02 Запечённая точка посадки ещё без коллайдера | integration / adapted | 8.03 (7.52–8.52) · pass | 5.16 (4.43–5.73) · pass |
| SDK-T03 Два игрока на посадке без уникальных ID луча | controller / adapted | 0.010 (0.005–0.015) · pass | 0.012 (0.009–0.030) · pass |
| SDK-T04 Переход между пространствами координат на поручне | integration / adapted | 2.60 (2.34–5.33) · pass | 2.66 (1.75–3.20) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 32.35 (31.50–35.81) · pass | 11.07 (10.94–12.52) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 28.35 (27.28–31.61) · pass | 10.34 (9.95–12.23) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 102.51 (86.61–105.40) · pass | 26.50 (23.60–35.27) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 111.70 (99.78–115.62) · pass | 32.58 (30.05–46.23) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 138.52 (128.63–160.96) · pass | 42.23 (40.66–45.29) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 91.04 (85.38–92.78) · pass | 29.94 (27.49–35.75) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.188 (0.182–0.500) · pass | 0.196 (0.187–0.686) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 117.01 (114.63–139.85) · pass | 34.06 (32.78–46.08) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 39.69 (38.36–44.15) · pass | 15.74 (13.36–17.74) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 32.21 (31.83–34.48) · pass | 12.57 (12.51–12.64) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 45.21 (42.33–52.17) · pass | 15.57 (15.08–19.43) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 14.95 (14.73–15.58) · pass | 5.43 (4.92–5.70) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 6.34 (5.88–9.00) · pass | 3.69 (3.17–4.16) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 46.03 (45.04–50.79) · pass | 17.97 (17.40–19.26) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 3.24 (3.05–3.54) · pass | 2.75 (2.19–2.98) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 5.23 (5.16–5.77) · pass | 3.37 (3.00–3.51) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 26.58 (21.79–27.76) · pass | 7.86 (5.75–8.97) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 45.93 (39.98–46.34) · pass | 16.83 (14.12–19.88) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 2.39 (2.28–3.03) · pass | unsupported: Detour C++ has getPolyWallSegments, which is absent from recast-navigation-js 0.44.0 bindings. |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 8.06 (7.18–10.59) · pass | 6.23 (5.62–7.07) · pass |

</details>

Recipe phase totals below use the first measured or failed trial in the JSON report. Each cell is bake / query in milliseconds across the fixture variants and controls. The end-to-end table above uses all measured trials.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 33.85 / 0.147 | 10.13 / 0.178 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 25.05 / 0.191 | 7.70 / 0.250 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 102.32 / 0.122 | 26.33 / 0.107 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 110.56 / 0.567 | 44.13 / 0.924 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 136.75 / 0.568 | 39.93 / 0.374 |
| RECIPE-CROUCH Switch NPC height for a low passage | 88.64 / 0.559 | 27.69 / 0.487 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 115.09 / 0.822 | 31.63 / 0.593 |
| RECIPE-CONCEALED Choose a route with continuous cover | 40.64 / 0.617 | 13.64 / 0.392 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 28.96 / 0.739 | 10.09 / 0.580 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 40.69 / 0.497 | 12.44 / 0.311 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 14.02 / 1.14 | 4.08 / 1.09 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 8.40 / 0.215 | 3.17 / 0.224 |
| RECIPE-SPILL Apply a spill to one floor only | 46.41 / 0.513 | 17.97 / 0.597 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 2.99 / 0.125 | 2.07 / 0.131 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 4.98 / 0.081 | 3.02 / 0.129 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 17.20 / <0.001 | 6.65 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 27.44 / <0.001 | 13.55 / <0.001 |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 2.10 / 0.112 | — |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 9.70 / 0.209 | 6.31 / 0.319 |
<!-- catalog-performance:end -->

# Node · замеры 163 кейсов наземной навигации SDK7

<!-- catalog-performance:begin -->
Run on 2026-11-24 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 in WASM. Measured 163/163 cases, 321 case/backend pairs.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Два этажа с одинаковыми XZ | planner / specified | 111.03 (99.35–128.02) · pass | 26.31 (24.52–39.12) · pass |
| E02 Узкий вертикальный поиск | planner / specified | 119.68 (90.30–123.33) · pass | 29.36 (27.26–35.23) · pass |
| E03 Рампа через многослойный тайл | planner / specified | 45.70 (43.06–46.97) · pass | 14.48 (14.18–14.82) · pass |
| E04 Потолок ровно по высоте агента | planner / specified | 153.48 (151.94–166.45) · pass | 40.03 (36.83–47.52) · pass |
| E05 Размер агента выбирает маршрут | planner / specified | 127.74 (126.26–133.58) · pass | 35.51 (33.98–39.04) · pass |
| E06 Пороги шага и наклона | planner / specified | 44.55 (41.75–45.68) · pass | 15.39 (13.61–18.08) · pass |
| E07 Проход через границу тайла | planner / specified | 62.15 (60.67–63.20) · pass | 22.88 (22.12–24.53) · pass |
| E08 Стена на соседнем тайле | planner / specified | 111.34 (108.10–134.75) · pass | 48.12 (34.03–53.51) · pass |
| E09 Вогнутый контур с двумя отверстиями | planner / specified | 47.36 (45.54–50.09) · pass | 12.80 (12.64–13.05) · pass |
| E10 Вырожденный треугольник на краю | planner / specified | 24.53 (23.43–30.87) · pass | unsupported: recast-navigation 0.44 declares setDetailTris but its WASM binding has no set_detailTris. The malformed detail input cannot be injected through this adapter. |
| E11 Соседние рёбра и ложный переход | planner / specified | 52.79 (50.50–69.03) · pass | 18.60 (16.85–23.77) · pass |
| E12 Несовпадение шага сетки bake и runtime | integration / specified | 9.90 (9.83–10.71) · pass | 4.55 (4.07–6.48) · pass |
| E13 Третий край в одном вокселе | planner / specified | 18.67 (17.93–19.12) · pass | 5.98 (5.77–6.77) · pass |
| E14 Цена области при any-angle | planner / specified | 35.66 (34.41–40.75) · fail | unsupported: Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search. |
| E15 Полигон с внутренней ссылкой 0 | planner / specified | 5.11 (4.68–6.08) · pass | unsupported: Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply. |
| E16 Полный, частичный и ограниченный запросы | planner / specified | 46.27 (44.23–47.87) · pass | 32.55 (29.89–34.80) · pass |
| E17 Односторонний спуск | planner / specified | 151.18 (143.71–164.64) · pass | 67.67 (65.65–68.97) · pass |
| E18 Радиус привязки off-mesh на разных этажах | planner / specified | 71.43 (66.97–76.82) · pass | 19.82 (19.02–20.09) · fail |
| E19 Локальное движение у off-mesh | integration / specified | 0.502 (0.457–0.619) · pass | 0.330 (0.271–0.400) · pass |
| E20 Фильтры регионов и off-mesh | planner / specified | 1.29 (1.12–1.56) · pass | 0.768 (0.686–0.810) · pass |
| E21 Сериализация кэша с переходом | integration / specified | 14.65 (13.95–15.45) · pass | 6.39 (6.10–6.94) · pass |
| E22 Дверь закрылась за один тик до подхода | integration / specified | 40.16 (33.93–49.38) · pass | 7.59 (7.26–7.87) · pass |
| E23 Очередь препятствий под нагрузкой | integration / specified | unsupported: Navcat has no Detour TileCache obstacle request queue or fixed cap of 64. | 94.44 (91.20–98.87) · pass |
| E24 Заменён тайл под сохранённым коридором | integration / specified | 8.93 (8.85–9.31) · pass | 4.17 (3.71–4.95) · pass |
| E25 Выбили агента из коридора | planner / specified | 20.07 (19.17–22.44) · pass | 8.23 (7.27–10.14) · pass |
| E26 Поворот и разъединение острова | integration / specified | 220.70 (219.03–226.73) · pass | 104.24 (97.06–134.46) · pass |
| E27 Разрешённые действия конкретного бота | planner / specified | 153.62 (150.34–175.58) · pass | 80.14 (76.36–109.42) · pass |
| GAME-01 One-way balcony descent | planner / specified | 23.14 (21.91–23.74) · pass | 12.37 (11.96–13.63) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 28.73 (27.91–31.27) · pass | 17.61 (16.87–20.13) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 123.10 (116.84–127.69) · pass | 31.26 (30.63–32.37) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 34.36 (32.85–42.18) · pass | 19.33 (17.55–20.09) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.077 (0.064–0.116) · pass | 0.072 (0.063–0.154) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 19.75 (19.26–21.62) · fail | 8.22 (8.20–8.79) · fail |
| GAME-07 Budgeted search in a hairpin | planner / specified | 74.45 (73.90–80.12) · pass | 26.19 (25.42–28.13) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 20.31 (19.65–20.63) · fail | 8.45 (7.94–9.39) · fail |
| GAME-09 Independently blocked adjacent doors | integration / specified | 60.05 (57.71–65.80) · pass | 24.20 (23.20–32.08) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 46.30 (38.62–50.97) · pass | 17.22 (17.01–25.70) · pass |
| GAME-11 Team-gated connector | planner / specified | 64.67 (49.85–66.88) · pass | 27.45 (24.98–37.74) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 39.76 (30.39–45.03) · pass | 12.67 (10.73–13.05) · pass |
| GAME-13 Moving docking bridge | integration / specified | 84.67 (74.39–102.42) · pass | 32.59 (25.28–34.79) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 954.85 (879.89–1042.64) · pass | 900.24 (760.75–932.72) · pass |

| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 27.08 (24.82–30.22) · pass | 8.95 (8.18–11.78) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.006 (0.005–0.007) · pass | 0.006 (0.006–0.011) · pass |
| GAME-17 Elevator boarding window | integration / specified | 38.49 (37.92–40.19) · pass | 13.47 (12.78–14.37) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 47.61 (43.47–52.93) · pass | 11.88 (11.03–11.96) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 44.34 (40.88–60.16) · pass | 24.28 (22.65–31.79) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 67.46 (65.31–71.85) · pass | 29.89 (29.15–32.57) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 8.59 (8.35–10.99) · pass | 3.69 (3.46–4.17) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 12.50 (11.67–13.59) · pass | 5.79 (5.07–6.41) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 211.90 (207.76–220.07) · pass | 112.84 (110.58–131.55) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 7.34 (7.23–13.10) · pass | 3.26 (2.96–3.48) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 7.41 (7.20–7.54) · pass | 3.41 (3.23–3.52) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 13.70 (12.67–15.63) · pass | 5.95 (5.40–6.36) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1575.61 (1536.04–1641.89) · pass | 1320.05 (1289.75–1403.27) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 951.19 (888.31–978.68) · pass | 811.40 (772.71–873.29) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 10.41 (8.67–11.94) · pass | 3.95 (3.81–5.34) · pass |
| G01 blocked corner | benchmark / specified | 0.383 (0.271–0.568) · pass | 0.323 (0.206–0.573) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 1162.00 (1096.01–1176.65) · pass | 350.00 (348.59–379.10) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 277.07 (239.89–368.09) · fail | 139.48 (103.42–148.65) · fail |
| G04 deep maze | benchmark / specified | 9110.66 (8919.23–9366.10) · fail | 3938.27 (3762.68–4261.23) · fail |
| G05 obstacle density and disconnected islands | benchmark / specified | 973.62 (842.89–1025.77) · fail | 709.57 (527.02–762.48) · pass |
| G06 organic dungeon regression | benchmark / specified | 575.93 (558.60–584.54) · pass | 231.41 (218.39–234.08) · pass |
| G07 street-junction stress | benchmark / specified | 7492.60 (5912.49–7750.90) · pass | 4814.39 (3609.65–5335.55) · fail |
| P01 shortest path around a hole | benchmark / specified | 38.92 (31.21–43.70) · pass | 11.44 (8.99–12.91) · pass |
| P02 tessellation invariance | benchmark / specified | 173.81 (170.12–180.15) · pass | 53.53 (49.10–57.89) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1357.24 (799.29–1686.41) · pass | 353.61 (144.78–413.60) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 10.26 (9.82–32.12) · pass | 4.41 (3.85–4.62) · pass |
| P05 stacked, gated directed traversal | planner / specified | 37.91 (35.14–40.22) · pass | 17.31 (15.61–18.58) · pass |
| P06 static many-query scaling | benchmark / specified | 22.99 (21.43–25.01) · pass | 21.48 (18.27–23.73) · pass |
| P07 clutter-speed curves | benchmark / specified | 2451.67 (2332.12–2649.84) · fail | 1058.79 (990.78–1252.11) · fail |
| T01 edge changes under an existing path | integration / specified | 111.28 (98.49–117.07) · pass | 31.80 (29.79–34.68) · pass |
| T02 wait for a safe doorway | controller / specified | 0.016 (0.015–0.037) · pass | 0.017 (0.015–0.021) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.020 (0.016–0.077) · pass | 0.020 (0.019–0.028) · pass |
| T04 collision hidden between ticks | controller / specified | 0.017 (0.010–0.017) · pass | 0.019 (0.016–0.033) · pass |
| T05 weights change under load | integration / specified | 199.33 (184.53–200.85) · pass | 99.92 (84.09–106.05) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2443.32 (2177.72–2572.22) · fail | 1083.92 (966.70–1167.54) · fail |
| M01 passing bay and opposing swap | controller / specified | 0.072 (0.062–0.083) · pass | 0.075 (0.064–0.111) · pass |
| M02 goal residency changes solvability | controller / specified | 0.046 (0.044–0.063) · pass | 0.045 (0.044–0.050) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.016 (0.015–0.019) · pass | 0.015 (0.015–0.018) · pass |
| M04 warehouse aisle scale | benchmark / specified | 721.51 (697.88–774.74) · fail | 487.64 (445.48–544.82) · fail |
| M05 dense antipodal circle and precision | benchmark / specified | 8150.69 (7863.00–8565.73) · fail | 3070.22 (3030.84–3248.02) · fail |
| M06 crossing flows and gate event | benchmark / specified | 1210.94 (1137.84–1347.66) · fail | 402.26 (379.98–428.92) · fail |
| GAME-T01 Разбег из неподходящей позы | integration / specified | 34.51 (33.65–36.56) · pass | 13.20 (12.86–17.07) · pass |
| GAME-T02 Пролёт через область цели без посадки | integration / specified | 2.40 (1.71–3.16) · pass | 1.26 (0.897–2.00) · pass |
| GAME-T03 Выход из приседа вплотную к рву | integration / specified | 12.37 (11.38–13.99) · pass | 4.16 (3.94–5.92) · pass |
| GAME-T04 Касание пусковой платформы по событию | controller / specified | 0.114 (0.111–0.217) · pass | 0.113 (0.111–0.203) · pass |
| GAME-T05 Импульс перескочил промежуточные точки | controller / specified | 0.174 (0.160–0.324) · pass | 0.172 (0.168–0.246) · pass |
| GAME-T06 Боковой сброс и восстановление посадки | integration / specified | 5.44 (5.37–7.84) · pass | 2.89 (2.39–3.40) · pass |
| GAME-T07 Ресурс закончился после поиска | controller / specified | 0.226 (0.222–0.354) · pass | 0.223 (0.207–0.298) · pass |
| GAME-T08 Перелезание за нужную полку | integration / specified | 17.46 (17.14–19.10) · pass | 7.94 (7.37–8.70) · pass |
| GAME-T09 Зацеп есть, но ставить ноги некуда | controller / specified | 0.015 (0.011–0.070) · pass | 0.012 (0.011–0.021) · pass |
| GAME-T10 Перелезание только с вершины прыжка | controller / specified | 0.132 (0.095–0.211) · pass | 0.125 (0.107–0.181) · pass |

| GAME-T11 Перелезть, проскользить и сразу перепрыгнуть | controller / specified | 1.24 (1.11–1.66) · pass | 1.13 (1.10–1.39) · pass |
| GAME-T12 Боковой контакт со стеной и отскок | integration / specified | 10.58 (9.75–10.79) · pass | 6.53 (5.54–7.39) · pass |
| GAME-T13 Лестница доступна только с правильной стороны | integration / specified | 91.26 (78.90–105.89) · pass | 27.16 (22.62–47.02) · pass |
| GAME-T14 Физика подхватила нисходящую лестницу раньше цели | integration / specified | 0.887 (0.750–0.981) · pass | 0.638 (0.442–0.709) · pass |
| GAME-T15 Верх лестницы ещё не конец перехода | integration / specified | 56.26 (51.60–62.19) · pass | 17.25 (16.10–17.62) · pass |
| GAME-T16 Локальное исключение после повторных промахов | integration / specified | 11.23 (10.50–11.60) · pass | 6.84 (6.52–7.24) · pass |
| GAME-T17 Посадка соскользнула, попытка потратила время | controller / specified | 0.542 (0.529–0.585) · pass | 0.546 (0.476–0.707) · pass |
| TALK-T01 Разбег зависит от состояния в точке старта | integration / specified | 16.82 (16.37–17.87) · pass | 6.26 (5.83–6.46) · pass |
| TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения | controller / specified | 0.405 (0.323–1.20) · pass | 0.374 (0.306–0.486) · pass |
| TALK-T03 Короткий прыжок с риском против длинного надёжного | controller / specified | 2.31 (1.74–2.94) · pass | 2.38 (1.79–2.51) · pass |
| TALK-T04 Два корректных прыжка образуют непроходимую цепочку | integration / specified | 7.98 (7.56–12.25) · pass | 2.74 (2.37–2.88) · pass |
| TALK-T05 Ускоритель и двойной прыжок через этаж | controller / specified | 1.40 (1.16–1.92) · pass | 1.20 (1.13–2.17) · pass |
| TALK-T06 Генератор 3D-фикстур с доказательством проходимости | integration / specified | 5.74 (5.15–6.33) · pass | 4.41 (3.97–5.11) · pass |
| TALK-T07 Свободная траектория vault без опоры для руки | integration / specified | 48.57 (45.32–54.92) · pass | 24.85 (22.97–26.44) · pass |
| TALK-T08 Тонкая полка между пробами | controller / specified | 0.035 (0.027–0.062) · pass | 0.045 (0.026–0.065) · pass |
| TALK-T09 Mantle перехватывает уже начатый прыжок | controller / specified | 0.577 (0.536–0.724) · pass | 0.527 (0.502–0.681) · pass |
| TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит | integration / specified | 10.06 (8.65–12.61) · pass | 3.79 (3.26–4.50) · pass |
| TALK-T11 Цепочка «вис → вис» без возврата на пол | integration / specified | 7.89 (7.38–11.22) · pass | 4.21 (3.77–4.61) · pass |
| TALK-T12 Точка входа валидна только вместе с направлением и клипом | controller / specified | 0.053 (0.052–0.076) · pass | 0.052 (0.050–0.070) · pass |
| TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы | controller / specified | 0.335 (0.293–0.568) · pass | 0.368 (0.304–0.508) · pass |
| TALK-T14 Падение после vault сбрасывает переносимый импульс | controller / specified | 0.668 (0.644–0.730) · pass | 0.606 (0.567–0.620) · pass |
| TALK-T15 Поздняя коррекция прыжка за пределом управляемости | controller / specified | 0.551 (0.432–0.958) · pass | 0.547 (0.431–0.935) · pass |
| EXEC-T01 Отмена запроса в двух фазах прыжка | integration / specified | 27.72 (23.82–31.43) · pass | 10.67 (9.05–11.66) · pass |
| EXEC-T02 Позднее завершение отменённого перехода | controller / specified | 0.010 (0.009–0.028) · pass | 0.017 (0.009–0.053) · pass |
| EXEC-T03 Один источник перемещения и возврат в avoidance | controller / specified | 0.176 (0.139–0.254) · pass | 0.266 (0.141–0.303) · pass |
| EXEC-T04 Повторный вход из события waypoint | integration / specified | 8.49 (7.15–9.97) · pass | 4.87 (4.66–5.93) · pass |
| EXEC-T05 Реверсивный переход и локальные координаты | integration / specified | 28.08 (27.75–30.10) · pass | 15.39 (15.10–16.89) · pass |
| EXEC-T06 Широкий переход с несколькими точками приземления | integration / specified | 26.44 (24.92–37.11) · pass | 12.08 (11.79–17.59) · pass |
| EXEC-T07 Встречная очередь на однополосной лестнице | integration / specified | 261.73 (232.31–273.24) · pass | 76.94 (69.65–89.44) · pass |
| EXEC-T08 Лестница свободна, сход занят | integration / specified | 58.17 (51.24–65.98) · pass | 16.33 (16.02–18.80) · pass |
| EXEC-T09 Привязка к движущейся опоре при ожидании | integration / specified | 2.64 (2.47–2.81) · pass | 1.20 (1.02–1.44) · pass |
| EXEC-T10 Прыжок вдоль стены, ложный контакт пола | controller / specified | 0.090 (0.076–0.124) · pass | 0.081 (0.076–0.094) · pass |
| EXEC-T11 Касание кромки при посадке | controller / specified | 0.050 (0.045–0.066) · pass | 0.049 (0.046–0.054) · pass |
| EXEC-T12 Ложный автоподъём вдоль стены | controller / specified | 1.02 (1.00–1.50) · pass | 1.01 (1.01–1.22) · pass |
| EXEC-T13 Ступень подходящей высоты с непригодным верхом | controller / specified | 0.018 (0.015–0.033) · pass | 0.019 (0.018–0.019) · pass |
| EXEC-T14 Исчезнувшая посадочная поверхность после отрыва | integration / specified | 37.12 (33.76–38.07) · pass | 11.07 (10.71–12.93) · pass |
| EXEC-T15 Анимация закончилась, корпус не дошёл | controller / specified | 0.896 (0.836–2.23) · pass | 0.804 (0.755–0.878) · pass |
| EXEC-T16 Два близких перехода, обязательная промежуточная опора | integration / specified | 25.42 (24.02–31.27) · pass | 8.85 (7.94–9.81) · pass |
| SDK-T01 Подтверждение перехвата пришло через тик | integration / adapted | 5.62 (5.39–6.09) · pass | 2.04 (1.91–2.30) · pass |

| SDK-T02 Запечённая точка посадки ещё без коллайдера | integration / adapted | 7.86 (7.64–8.52) · pass | 5.30 (5.03–6.97) · pass |
| SDK-T03 Два игрока на посадке без уникальных ID луча | controller / adapted | 0.010 (0.006–0.014) · pass | 0.014 (0.009–0.030) · pass |
| SDK-T04 Переход между пространствами координат на поручне | integration / adapted | 4.96 (4.57–7.07) · pass | 3.06 (2.79–3.18) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 40.65 (38.27–47.34) · pass | 15.61 (14.24–17.87) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 30.34 (28.28–40.42) · pass | 11.83 (9.39–12.02) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 112.66 (102.66–118.74) · pass | 26.89 (25.98–32.72) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 103.44 (99.76–112.42) · pass | 32.32 (31.68–37.70) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 136.26 (128.61–154.02) · pass | 42.23 (41.83–43.22) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 131.76 (124.81–138.25) · pass | 40.96 (39.99–49.96) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.214 (0.181–0.310) · pass | 0.224 (0.191–0.376) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 113.64 (109.06–126.81) · pass | 35.79 (32.10–41.27) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 42.66 (38.75–45.29) · pass | 16.02 (15.43–17.20) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 33.23 (30.25–35.50) · pass | 12.37 (11.00–12.78) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 45.51 (41.10–54.39) · pass | 15.53 (14.81–20.92) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 20.84 (17.40–22.32) · pass | 7.90 (5.14–9.57) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 6.14 (5.82–6.80) · pass | 3.77 (3.31–6.18) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 49.20 (47.58–50.36) · pass | 21.20 (19.18–24.86) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 3.29 (3.21–3.44) · pass | 2.77 (2.35–3.81) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 5.66 (5.41–5.89) · pass | 3.59 (3.43–4.74) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 20.74 (20.40–23.05) · pass | 7.02 (5.65–7.28) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 40.06 (36.86–42.81) · pass | 14.72 (13.12–16.69) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 2.23 (2.03–2.92) · pass | unsupported: Detour C++ has getPolyWallSegments, which is absent from recast-navigation-js 0.44.0 bindings. |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 8.57 (7.38–12.03) · pass | 7.28 (5.48–7.90) · pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | integration / specified | 29.01 (27.13–30.43) · pass | 10.87 (9.99–11.41) · pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | integration / specified | 149.51 (134.75–162.31) · pass | 34.23 (32.37–50.09) · pass |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | integration / specified | 107.29 (98.80–114.70) · pass | 29.00 (26.53–35.42) · pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | integration / specified | 72.42 (69.06–105.71) · pass | 20.13 (19.16–25.38) · pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | integration / specified | 57.43 (53.80–76.24) · pass | 16.95 (15.01–18.09) · pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | integration / specified | 156.54 (142.36–157.80) · pass | 40.33 (36.86–44.71) · pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | integration / specified | 28.80 (24.46–34.14) · pass | 13.70 (12.13–15.75) · pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | integration / specified | 24.48 (21.99–30.88) · pass | 18.66 (14.24–22.44) · pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | integration / specified | 13.39 (12.97–14.15) · pass | 6.56 (5.55–8.14) · pass |

</details>

Recipe phase medians use the same measured trials as the end-to-end table. Each cell is bake and setup / query in milliseconds, summed across fixture variants and controls within each trial. A dash marks a phase without a complete sample series.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 38.13 / 0.283 | 12.83 / 0.210 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 27.93 / 0.232 | 8.56 / 0.174 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 112.47 / 0.146 | 26.66 / 0.149 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 102.30 / 0.566 | 31.14 / 0.515 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 134.28 / 0.662 | 40.63 / 0.399 |
| RECIPE-CROUCH Switch NPC height for a low passage | 129.11 / 0.774 | 38.79 / 0.537 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 111.76 / 0.599 | 34.20 / 0.534 |
| RECIPE-CONCEALED Choose a route with continuous cover | 38.03 / 0.447 | 12.38 / 0.365 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 30.49 / 0.775 | 9.98 / 0.602 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 42.66 / 0.471 | 12.75 / 0.344 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 19.08 / 1.44 | 6.39 / 1.37 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 5.69 / 0.158 | 3.08 / 0.285 |
| RECIPE-SPILL Apply a spill to one floor only | 48.46 / 0.436 | 19.71 / 0.627 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 2.97 / 0.139 | 2.44 / 0.196 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 5.36 / 0.106 | 3.25 / 0.126 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 15.03 / <0.001 | 5.40 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 24.20 / <0.001 | 11.06 / <0.001 |

| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 1.92 / 0.096 | — |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 8.21 / 0.205 | 6.70 / 0.356 |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | 26.53 / 0.457 | 8.00 / 0.460 |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | 149.01 / 0.465 | 33.79 / 0.264 |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | 106.60 / 0.305 | 28.31 / 0.322 |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | 69.97 / 0.124 | 17.15 / 0.136 |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | 56.75 / 0.208 | 16.24 / 0.167 |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | 155.42 / 0.413 | 39.01 / 0.330 |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | 26.74 / 0.545 | 12.69 / 0.348 |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | 5.88 / 4.25 | 3.35 / 8.24 |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | 10.48 / 2.49 | 4.22 / 2.08 |
<!-- catalog-performance:end -->
