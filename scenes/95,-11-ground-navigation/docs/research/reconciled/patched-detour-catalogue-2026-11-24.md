# Node · 163 кейса с расширенным Detour WASM

<!-- catalog-performance:begin -->
Run on 2026-11-24 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 with custom WASM (SHA-256 fe2399ef5abb2a8340094baaf1ac527ed3140eccf1aa0db2c29fb8e1f409f418). Measured 163/163 cases, 322 case/backend pairs.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Два этажа с одинаковыми XZ | planner / specified | 104.08 (92.40–109.89) · pass | 23.42 (23.04–24.62) · pass |
| E02 Узкий вертикальный поиск | planner / specified | 117.57 (102.53–119.90) · pass | 32.88 (24.43–38.77) · pass |
| E03 Рампа через многослойный тайл | planner / specified | 49.86 (48.38–55.47) · pass | 19.81 (14.50–21.76) · pass |
| E04 Потолок ровно по высоте агента | planner / specified | 193.51 (182.06–220.61) · pass | 55.85 (47.69–65.33) · pass |
| E05 Размер агента выбирает маршрут | planner / specified | 149.09 (133.43–153.58) · pass | 42.50 (34.81–52.70) · pass |
| E06 Пороги шага и наклона | planner / specified | 57.74 (53.63–66.70) · pass | 19.17 (15.84–20.04) · pass |
| E07 Проход через границу тайла | planner / specified | 64.33 (59.24–65.04) · pass | 23.25 (22.42–29.62) · pass |
| E08 Стена на соседнем тайле | planner / specified | 102.78 (101.91–116.53) · pass | 34.27 (32.46–37.85) · pass |
| E09 Вогнутый контур с двумя отверстиями | planner / specified | 48.97 (43.97–58.90) · pass | 11.88 (11.56–12.06) · pass |
| E10 Вырожденный треугольник на краю | planner / specified | 28.64 (27.12–32.35) · pass | unsupported: recast-navigation 0.44 declares setDetailTris but its WASM binding has no set_detailTris. The malformed detail input cannot be injected through this adapter. |
| E11 Соседние рёбра и ложный переход | planner / specified | 68.41 (57.35–78.70) · pass | 24.59 (18.05–28.94) · pass |
| E12 Несовпадение шага сетки bake и runtime | integration / specified | 13.21 (11.03–15.71) · pass | 7.01 (4.31–7.36) · pass |
| E13 Третий край в одном вокселе | planner / specified | 19.20 (17.96–22.37) · pass | 5.87 (5.46–9.33) · pass |
| E14 Цена области при any-angle | planner / specified | 47.05 (36.96–57.13) · fail | unsupported: Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search. |
| E15 Полигон с внутренней ссылкой 0 | planner / specified | 7.16 (5.01–7.51) · pass | unsupported: Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply. |
| E16 Полный, частичный и ограниченный запросы | planner / specified | 59.30 (50.97–61.03) · pass | 40.83 (39.85–46.94) · pass |
| E17 Односторонний спуск | planner / specified | 168.39 (155.21–179.56) · pass | 72.76 (68.27–93.60) · pass |
| E18 Радиус привязки off-mesh на разных этажах | planner / specified | 72.99 (69.22–89.63) · pass | 21.53 (18.57–24.14) · fail |
| E19 Локальное движение у off-mesh | integration / specified | 0.502 (0.437–0.568) · pass | 0.341 (0.276–0.471) · pass |
| E20 Фильтры регионов и off-mesh | planner / specified | 1.40 (1.27–1.51) · pass | 0.750 (0.706–0.940) · pass |
| E21 Сериализация кэша с переходом | integration / specified | 17.81 (14.56–18.25) · pass | 6.60 (6.40–6.76) · pass |
| E22 Дверь закрылась за один тик до подхода | integration / specified | 40.22 (32.03–45.32) · pass | 10.63 (9.11–11.56) · pass |
| E23 Очередь препятствий под нагрузкой | integration / specified | unsupported: Navcat has no Detour TileCache obstacle request queue or fixed cap of 64. | 94.15 (89.33–117.87) · pass |
| E24 Заменён тайл под сохранённым коридором | integration / specified | 8.37 (8.17–8.76) · pass | 3.56 (3.43–3.90) · pass |
| E25 Выбили агента из коридора | planner / specified | 29.28 (18.19–30.76) · pass | 11.75 (7.67–12.19) · pass |
| E26 Поворот и разъединение острова | integration / specified | 229.77 (212.47–258.07) · pass | 112.75 (97.29–116.55) · pass |
| E27 Разрешённые действия конкретного бота | planner / specified | 148.67 (138.21–168.08) · pass | 77.13 (73.18–89.64) · pass |
| GAME-01 One-way balcony descent | planner / specified | 26.38 (21.78–33.13) · pass | 12.21 (11.69–16.63) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 32.42 (27.31–37.50) · pass | 17.20 (16.48–20.33) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 135.07 (125.61–160.41) · pass | 39.12 (31.52–40.23) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 38.60 (32.50–48.34) · pass | 23.61 (16.97–25.11) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.090 (0.041–0.116) · pass | 0.069 (0.037–0.124) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 18.43 (17.26–21.86) · fail | 7.46 (6.81–10.00) · fail |
| GAME-07 Budgeted search in a hairpin | planner / specified | 81.49 (73.82–115.97) · pass | 24.79 (22.81–28.30) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 28.88 (18.90–32.30) · fail | 9.38 (7.70–13.18) · fail |
| GAME-09 Independently blocked adjacent doors | integration / specified | 62.42 (58.58–70.28) · pass | 30.96 (21.98–31.75) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 43.06 (38.21–46.61) · pass | 16.09 (15.59–19.47) · pass |
| GAME-11 Team-gated connector | planner / specified | 54.18 (47.40–62.50) · pass | 28.60 (23.99–34.06) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 38.31 (32.77–39.64) · pass | 12.62 (8.17–13.91) · pass |
| GAME-13 Moving docking bridge | integration / specified | 96.28 (79.45–99.62) · pass | 30.77 (29.22–38.87) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 1057.51 (1028.42–1286.56) · pass | 1136.93 (955.78–1389.65) · pass |
| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 25.29 (23.10–31.54) · pass | 9.17 (7.54–12.76) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.006 (0.005–0.007) · pass | 0.007 (0.006–0.012) · pass |
| GAME-17 Elevator boarding window | integration / specified | 52.27 (38.91–57.14) · pass | 20.23 (15.93–21.71) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 41.46 (40.75–49.53) · pass | 11.67 (10.58–13.86) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 47.50 (41.60–50.52) · pass | 22.75 (22.25–28.32) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 72.25 (62.83–76.82) · pass | 30.97 (27.63–41.29) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 8.00 (7.76–8.45) · pass | 3.42 (3.09–4.05) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 13.15 (11.65–14.07) · pass | 5.25 (4.86–5.54) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 218.49 (196.10–244.49) · pass | 106.81 (104.28–111.97) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 6.87 (6.29–8.06) · pass | 2.83 (2.69–5.18) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 7.17 (6.44–7.49) · pass | 2.77 (2.58–3.44) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 12.53 (12.02–19.27) · pass | 5.47 (4.67–6.42) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1777.38 (1703.62–1930.93) · pass | 1643.99 (1537.79–2297.31) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 1248.06 (1194.61–1401.42) · pass | 1275.76 (1072.44–1636.88) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 13.37 (9.09–14.07) · pass | 6.40 (5.91–6.77) · pass |
| G01 blocked corner | benchmark / specified | 0.428 (0.394–0.577) · pass | 0.433 (0.304–0.475) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 1466.93 (1409.61–1564.05) · pass | 511.20 (377.92–518.73) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 310.55 (282.81–363.03) · fail | 122.41 (109.38–141.02) · fail |
| G04 deep maze | benchmark / specified | 10658.95 (10306.10–11341.89) · fail | 4894.45 (4104.73–5073.82) · fail |
| G05 obstacle density and disconnected islands | benchmark / specified | 927.31 (870.34–1086.88) · fail | 617.60 (565.79–714.04) · pass |
| G06 organic dungeon regression | benchmark / specified | 646.03 (627.89–735.71) · pass | 279.94 (226.42–363.74) · pass |
| G07 street-junction stress | benchmark / specified | 6712.60 (6250.74–7018.03) · pass | 4257.06 (4200.37–5090.74) · fail |
| P01 shortest path around a hole | benchmark / specified | 33.66 (33.29–47.13) · pass | 9.06 (8.91–9.99) · pass |
| P02 tessellation invariance | benchmark / specified | 194.13 (175.49–201.26) · pass | 55.67 (46.58–62.67) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1497.79 (1414.76–1641.83) · pass | 324.15 (296.68–392.25) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 21.76 (18.28–58.09) · pass | 10.32 (7.80–12.21) · pass |
| P05 stacked, gated directed traversal | planner / specified | 87.48 (76.67–92.93) · pass | 39.26 (33.87–42.20) · pass |
| P06 static many-query scaling | benchmark / specified | 48.33 (45.80–62.01) · pass | 42.45 (34.29–54.51) · pass |
| P07 clutter-speed curves | benchmark / specified | 2343.09 (1952.10–2412.24) · fail | 920.99 (901.20–1035.17) · fail |
| T01 edge changes under an existing path | integration / specified | 116.66 (101.25–168.18) · pass | 33.94 (28.88–36.68) · pass |
| T02 wait for a safe doorway | controller / specified | 0.013 (0.013–0.049) · pass | 0.014 (0.013–0.019) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.017 (0.015–0.054) · pass | 0.017 (0.016–0.022) · pass |
| T04 collision hidden between ticks | controller / specified | 0.015 (0.009–0.022) · pass | 0.014 (0.013–0.024) · pass |
| T05 weights change under load | integration / specified | 190.42 (182.62–206.63) · pass | 100.68 (87.64–104.45) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2244.38 (2043.92–2368.65) · fail | 1123.69 (1004.12–1148.27) · fail |
| M01 passing bay and opposing swap | controller / specified | 0.117 (0.100–0.145) · pass | 0.134 (0.109–0.192) · pass |
| M02 goal residency changes solvability | controller / specified | 0.076 (0.075–0.079) · pass | 0.078 (0.076–0.111) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.026 (0.015–0.028) · pass | 0.026 (0.018–0.075) · pass |
| M04 warehouse aisle scale | benchmark / specified | 780.81 (655.16–841.27) · fail | 517.89 (455.21–543.59) · fail |
| M05 dense antipodal circle and precision | benchmark / specified | 8038.73 (7691.36–8519.50) · fail | 2984.90 (2634.22–3322.66) · fail |
| M06 crossing flows and gate event | benchmark / specified | 1531.26 (1511.47–1585.51) · fail | 501.43 (449.93–513.93) · fail |
| GAME-T01 Разбег из неподходящей позы | integration / specified | 43.61 (32.08–48.86) · pass | 15.85 (11.82–17.46) · pass |
| GAME-T02 Пролёт через область цели без посадки | integration / specified | 2.72 (2.58–3.31) · pass | 1.68 (1.47–2.12) · pass |
| GAME-T03 Выход из приседа вплотную к рву | integration / specified | 13.17 (10.90–14.45) · pass | 4.49 (4.00–7.14) · pass |
| GAME-T04 Касание пусковой платформы по событию | controller / specified | 0.132 (0.117–0.219) · pass | 0.135 (0.118–0.233) · pass |
| GAME-T05 Импульс перескочил промежуточные точки | controller / specified | 0.187 (0.183–0.251) · pass | 0.201 (0.184–0.229) · pass |
| GAME-T06 Боковой сброс и восстановление посадки | integration / specified | 8.32 (7.72–8.46) · pass | 3.91 (3.72–3.99) · pass |
| GAME-T07 Ресурс закончился после поиска | controller / specified | 0.342 (0.322–0.495) · pass | 0.349 (0.280–0.433) · pass |
| GAME-T08 Перелезание за нужную полку | integration / specified | 22.78 (16.20–25.30) · pass | 11.14 (7.23–12.40) · pass |
| GAME-T09 Зацеп есть, но ставить ноги некуда | controller / specified | 0.026 (0.024–0.029) · pass | 0.029 (0.025–0.046) · pass |
| GAME-T10 Перелезание только с вершины прыжка | controller / specified | 0.171 (0.163–0.195) · pass | 0.169 (0.153–0.208) · pass |
| GAME-T11 Перелезть, проскользить и сразу перепрыгнуть | controller / specified | 1.87 (1.63–2.92) · pass | 1.79 (1.73–2.75) · pass |
| GAME-T12 Боковой контакт со стеной и отскок | integration / specified | 14.62 (14.32–16.57) · pass | 7.78 (7.39–9.32) · pass |
| GAME-T13 Лестница доступна только с правильной стороны | integration / specified | 93.76 (80.26–234.53) · pass | 28.22 (24.09–38.85) · pass |
| GAME-T14 Физика подхватила нисходящую лестницу раньше цели | integration / specified | 1.09 (1.03–1.17) · pass | 0.763 (0.599–0.823) · pass |
| GAME-T15 Верх лестницы ещё не конец перехода | integration / specified | 70.44 (58.11–79.60) · pass | 21.03 (16.60–24.05) · pass |
| GAME-T16 Локальное исключение после повторных промахов | integration / specified | 16.62 (16.12–16.87) · pass | 10.01 (8.57–10.90) · pass |
| GAME-T17 Посадка соскользнула, попытка потратила время | controller / specified | 0.844 (0.811–0.908) · pass | 0.833 (0.786–1.92) · pass |
| TALK-T01 Разбег зависит от состояния в точке старта | integration / specified | 18.97 (15.13–26.69) · pass | 7.79 (5.29–8.81) · pass |
| TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения | controller / specified | 0.507 (0.351–0.615) · pass | 0.451 (0.314–0.733) · pass |
| TALK-T03 Короткий прыжок с риском против длинного надёжного | controller / specified | 1.87 (1.77–1.92) · pass | 1.88 (1.78–1.97) · pass |
| TALK-T04 Два корректных прыжка образуют непроходимую цепочку | integration / specified | 9.33 (8.18–11.04) · pass | 3.16 (2.63–4.15) · pass |
| TALK-T05 Ускоритель и двойной прыжок через этаж | controller / specified | 1.44 (1.40–1.60) · pass | 1.41 (1.32–1.50) · pass |
| TALK-T06 Генератор 3D-фикстур с доказательством проходимости | integration / specified | 5.08 (4.76–5.33) · pass | 4.26 (3.77–4.34) · pass |
| TALK-T07 Свободная траектория vault без опоры для руки | integration / specified | 61.49 (56.42–66.19) · pass | 29.49 (28.76–38.89) · pass |
| TALK-T08 Тонкая полка между пробами | controller / specified | 0.044 (0.037–0.057) · pass | 0.052 (0.036–0.070) · pass |
| TALK-T09 Mantle перехватывает уже начатый прыжок | controller / specified | 0.755 (0.603–0.874) · pass | 0.582 (0.565–0.797) · pass |
| TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит | integration / specified | 13.65 (12.72–14.15) · pass | 5.07 (3.55–6.47) · pass |
| TALK-T11 Цепочка «вис → вис» без возврата на пол | integration / specified | 10.69 (7.57–14.48) · pass | 6.27 (3.97–7.84) · pass |
| TALK-T12 Точка входа валидна только вместе с направлением и клипом | controller / specified | 0.088 (0.076–0.118) · pass | 0.099 (0.081–0.126) · pass |
| TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы | controller / specified | 0.515 (0.434–0.639) · pass | 0.516 (0.376–0.587) · pass |
| TALK-T14 Падение после vault сбрасывает переносимый импульс | controller / specified | 0.856 (0.821–1.10) · pass | 0.840 (0.809–0.916) · pass |
| TALK-T15 Поздняя коррекция прыжка за пределом управляемости | controller / specified | 0.605 (0.549–1.16) · pass | 0.659 (0.545–1.30) · pass |
| EXEC-T01 Отмена запроса в двух фазах прыжка | integration / specified | 30.89 (24.55–37.87) · pass | 12.49 (9.77–16.25) · pass |
| EXEC-T02 Позднее завершение отменённого перехода | controller / specified | 0.011 (0.009–0.035) · pass | 0.017 (0.009–0.053) · pass |
| EXEC-T03 Один источник перемещения и возврат в avoidance | controller / specified | 0.246 (0.230–0.337) · pass | 0.302 (0.248–0.324) · pass |
| EXEC-T04 Повторный вход из события waypoint | integration / specified | 11.04 (9.66–11.42) · pass | 7.29 (4.81–8.14) · pass |
| EXEC-T05 Реверсивный переход и локальные координаты | integration / specified | 39.93 (31.24–46.03) · pass | 22.39 (18.80–25.93) · pass |
| EXEC-T06 Широкий переход с несколькими точками приземления | integration / specified | 28.16 (27.72–33.82) · pass | 12.33 (12.12–17.91) · pass |
| EXEC-T07 Встречная очередь на однополосной лестнице | integration / specified | 265.61 (231.73–344.85) · pass | 82.92 (67.29–105.14) · pass |
| EXEC-T08 Лестница свободна, сход занят | integration / specified | 67.31 (50.18–78.81) · pass | 23.66 (15.15–25.48) · pass |
| EXEC-T09 Привязка к движущейся опоре при ожидании | integration / specified | 4.05 (3.47–4.76) · pass | 2.10 (1.80–2.45) · pass |
| EXEC-T10 Прыжок вдоль стены, ложный контакт пола | controller / specified | 0.078 (0.071–0.116) · pass | 0.077 (0.075–0.087) · pass |
| EXEC-T11 Касание кромки при посадке | controller / specified | 0.050 (0.045–0.065) · pass | 0.052 (0.044–0.056) · pass |
| EXEC-T12 Ложный автоподъём вдоль стены | controller / specified | 1.39 (1.07–1.46) · pass | 1.30 (1.02–1.72) · pass |
| EXEC-T13 Ступень подходящей высоты с непригодным верхом | controller / specified | 0.026 (0.024–0.059) · pass | 0.026 (0.023–0.030) · pass |
| EXEC-T14 Исчезнувшая посадочная поверхность после отрыва | integration / specified | 47.85 (38.62–53.83) · pass | 14.29 (13.79–15.47) · pass |
| EXEC-T15 Анимация закончилась, корпус не дошёл | controller / specified | 1.10 (1.09–1.31) · pass | 1.11 (1.08–1.32) · pass |
| EXEC-T16 Два близких перехода, обязательная промежуточная опора | integration / specified | 30.53 (24.27–36.90) · pass | 12.09 (8.17–13.08) · pass |
| SDK-T01 Подтверждение перехвата пришло через тик | integration / adapted | 8.44 (6.54–9.82) · pass | 3.08 (1.99–3.70) · pass |
| SDK-T02 Запечённая точка посадки ещё без коллайдера | integration / adapted | 11.06 (9.66–11.11) · pass | 5.28 (4.86–7.48) · pass |
| SDK-T03 Два игрока на посадке без уникальных ID луча | controller / adapted | 0.017 (0.009–0.023) · pass | 0.019 (0.016–0.051) · pass |
| SDK-T04 Переход между пространствами координат на поручне | integration / adapted | 6.11 (4.73–9.08) · pass | 4.20 (3.38–5.55) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 43.57 (38.86–47.54) · pass | 17.46 (14.47–17.94) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 37.60 (34.44–41.54) · pass | 16.06 (14.98–16.55) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 131.92 (127.45–142.82) · pass | 37.76 (26.63–40.44) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 130.19 (123.64–140.59) · pass | 40.22 (38.54–50.79) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 177.21 (155.66–199.83) · pass | 62.35 (42.51–63.31) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 169.46 (133.73–200.34) · pass | 53.36 (42.78–60.43) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.287 (0.175–0.581) · pass | 0.356 (0.241–2.14) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 153.07 (144.24–192.92) · pass | 43.69 (42.24–51.46) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 59.07 (56.83–64.38) · pass | 24.18 (21.05–28.15) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 44.88 (39.50–48.39) · pass | 15.05 (13.07–19.30) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 62.63 (49.18–111.67) · pass | 19.69 (15.04–28.80) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 26.48 (19.25–32.14) · pass | 8.72 (7.63–10.82) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 11.62 (9.74–13.21) · pass | 6.41 (4.49–6.71) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 68.73 (60.55–77.78) · pass | 29.54 (24.27–37.50) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 4.90 (3.87–5.48) · pass | 4.40 (2.74–4.91) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 8.46 (7.29–8.48) · pass | 5.41 (5.12–6.27) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 25.63 (23.79–30.86) · pass | 6.94 (6.32–9.94) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 55.30 (47.05–56.61) · pass | 20.29 (16.66–20.83) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 3.14 (2.55–3.73) · pass | 2.00 (1.67–2.61) · pass |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 10.21 (7.88–11.79) · pass | 6.62 (5.47–8.25) · pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | integration / specified | 38.36 (34.16–43.75) · pass | 15.94 (12.10–16.76) · pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | integration / specified | 169.65 (159.59–191.48) · pass | 47.32 (42.02–52.19) · pass |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | integration / specified | 138.12 (124.36–151.42) · pass | 42.07 (31.21–49.77) · pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | integration / specified | 83.38 (74.94–89.25) · pass | 26.03 (23.08–27.36) · pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | integration / specified | 57.18 (53.24–68.29) · pass | 16.83 (13.78–21.84) · pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | integration / specified | 171.46 (146.50–182.90) · pass | 46.29 (43.23–48.46) · pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | integration / specified | 27.29 (21.52–32.50) · pass | 10.57 (9.57–15.38) · pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | integration / specified | 27.83 (23.06–32.49) · pass | 23.67 (16.56–27.05) · pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | integration / specified | 18.00 (12.66–20.24) · pass | 7.88 (6.15–9.64) · pass |

</details>

Recipe phase medians use the same measured trials as the end-to-end table. Each cell is bake and setup / query in milliseconds, summed across fixture variants and controls within each trial. A dash marks a phase without a complete sample series.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 40.94 / 0.300 | 14.71 / 0.283 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 34.11 / 0.374 | 12.21 / 0.318 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 131.66 / 0.170 | 37.48 / 0.202 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 128.92 / 0.604 | 38.69 / 0.682 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 175.07 / 0.754 | 60.20 / 0.568 |
| RECIPE-CROUCH Switch NPC height for a low passage | 166.03 / 0.973 | 49.01 / 0.625 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 150.94 / 0.997 | 41.77 / 0.729 |
| RECIPE-CONCEALED Choose a route with continuous cover | 55.62 / 0.687 | 18.09 / 0.598 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 40.49 / 1.18 | 11.20 / 1.04 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 58.73 / 0.525 | 16.42 / 0.533 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 23.89 / 1.40 | 6.39 / 1.54 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 10.65 / 0.362 | 5.28 / 0.393 |
| RECIPE-SPILL Apply a spill to one floor only | 67.55 / 0.596 | 27.99 / 0.809 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 4.40 / 0.245 | 3.77 / 0.347 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 8.07 / 0.157 | 4.87 / 0.221 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 17.99 / <0.001 | 5.54 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 33.37 / <0.001 | 15.41 / <0.001 |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 2.64 / 0.186 | 1.61 / 0.174 |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 9.73 / 0.181 | 5.96 / 0.314 |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | 35.33 / 0.635 | 12.48 / 0.780 |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | 168.93 / 0.476 | 46.82 / 0.347 |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | 137.16 / 0.439 | 40.89 / 0.501 |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | 80.96 / 0.113 | 23.47 / 0.154 |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | 56.58 / 0.219 | 16.31 / 0.149 |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | 169.91 / 0.541 | 45.40 / 0.257 |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | 25.14 / 0.386 | 9.66 / 0.235 |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | 5.72 / 5.28 | 4.15 / 11.16 |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | 14.15 / 3.33 | 4.88 / 2.54 |
<!-- catalog-performance:end -->