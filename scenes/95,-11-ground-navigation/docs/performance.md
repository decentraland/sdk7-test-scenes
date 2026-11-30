# Ground navigation performance and evidence

[Creator quick start](../README.md) · [Recipe bank](recipes.md) · [Lab and native reference results](lab.md#recorded-results)

Use a case with similar geometry, agent size and traffic. Check which runtime and backend passed before comparing timings. The download table in the [README](../README.md#choose-and-copy-a-navigation-kit) reports ZIP and SDK7 bundle bytes. Runtime measurements below use elapsed time.

## Choose what to measure

| Question | Record |
| --- | --- |
| How soon can an NPC move after loading? | WASM startup, mesh import and first valid route. Record archive, script and baked asset bytes separately. |
| What does pathfinding cost once the scene is ready? | Queries on identical surfaces, profiles and destinations. Include reachable, partial and unreachable controls. Report batch size and a latency range. |
| Can agents move through a crowded doorway? | Crowd updates and pose readback, arrival, sustained stalls and clearance. Keep inputs and deadlines the same. |
| How fast does a closed route recover? | Edit accepted, queue wait, bake or tile replacement, snapshot publication, revalidation and first usable route. |

## Reproduce and retain measurements

Run each comparison from the scene root. Keep the raw JSON and the revision and runtime that produced it. A replay is useful for inspecting a route. Use the benchmark that produced it to repeat a timing or vary the input.

| Evidence | Command or procedure | Raw report |
| --- | --- | --- |
| Per-case ground catalogue and recipe phases | `pnpm compare:catalog` or a single case with `--case=<case-id>`. Record stock versus custom Detour WASM. | `.comparison/catalog-comparison.json` or `.comparison/catalog-<case-id>.json` |
| Four-backend arena | `pnpm compare` with native adapters. See [fixture and toolchain setup](lab.md#reproduce-the-comparison). | `.comparison/results.json` |
| Traversal controller and link variants | `pnpm compare:traversal`. The [live SDK preview](lab.md#compare-traversal-planners) records its own verdicts. | `.comparison/traversal-node.json` and the structured SDK verdicts |
| Crowd load | `pnpm compare:crowd-load` and the [Explorer crowd probe](#crowd-load-comparison). | `.comparison/crowd-load-node.json` and the structured Explorer crowd result |
| Procedural rounds | `pnpm compare:procedural` for layouts, profiles and edits. | `.comparison/procedural-rounds.json` |
| Coupled floor edits | `pnpm compare:coupled-floors` compares per-floor publication against a monolithic reference. | `.comparison/coupled-floors.json` and the Explorer `coupled-floor-topology` verdict |
| Coupled floor worker tiles | `pnpm compare:coupled-workers` measures real dirty-tile builds and atomic publication in Node. [Method and results](procedural.md#node-worker-tile-comparison) | `.comparison/coupled-workers.json` |
| Timed lift transfers | `pnpm compare:lift-transfer` measures both backends on a queued transfer, ramp fallback and safe stop. [Fixture and measurements](procedural.md#measuring-timed-transfers) | `.comparison/lift-transfer.json` and the Explorer `two-lift-transfer` verdict |
| Wide destructible bridge | `pnpm compare:destructible-bridge` compares authored support, vector visibility and dirty or full raster updates. [Methods and results](procedural.md#measuring-bridge-destruction) | `.comparison/destructible-bridge.json` plus the separate native DotsNav report |
| Random bridge damage | `pnpm compare:random-bridge` generates geometry as damage is applied, then validates both radius profiles. [Recipe and seeded replay](procedural.md#random-bridge-damage) | `.comparison/random-bridge.json` |
| Helper door delivery | `pnpm compare:htn-delivery` exercises plan changes, route replacement, cancellation and reservation cleanup on both backends. [Scenario and measurements](htn-delivery.md#trace-and-measurements) | `.comparison/htn-delivery.json` and the Explorer `[ground-delivery]` verdict |
| Polyanya and landmass | `pnpm compare:procedural-native` with the pinned Rust adapters. | `.comparison/procedural-native/report.json` and its fixture and result JSON |
| Passage width and DotsNav/LCT | `pnpm compare:planar-width` for the SDK backends. Generate native paths with the [Unity batch harness](planar-width.md#reproduce) and pass its JSON to the comparison. | The comparison JSON written to standard output, native probe JSON and structured Explorer results |
| Clean creator-kit and live SDK acceptance | Use the [copy-kit](lab.md#rebuild-the-copy-kits) and [SDK integration](lab.md#check-live-sdk7-collisions-and-transforms) procedures. | `[navmesh-two-floors]` and `[sdk-navigation-integration]` event JSON |

For catalogue coverage across runtimes, pass both preserved inputs to `pnpm verify:coverage <catalogue-json> <combined-explorer-json>`. The combined Explorer input includes the live remote-avatar result. Capture the exact commit, SDK and client version, backend build, seed, agent dimensions and whether the observed time is startup, query, update or movement. [Coverage and client boundaries](coverage-audit.md#what-the-lab-proves)

The Node runner measures repeatable CPU work. Check target Explorer frame and queue costs with [SDK7 performance tools](https://docs.decentraland.org/creator/scenes-sdk7/optimizing/performance-optimization). Batch small queries when only `Date.now` is available and check the timer resolution. The optional `measure.mjs` from either offline ZIP records initial open and timed route batches for your own input data. Its archive README gives the command and sample inputs.

## Two-floor menu example

| Published Desktop Explorer run | Open prepared mesh | 64 queries | Outcome |
| --- | ---: | ---: | --- |
| navcat 0.4.1 | 6 ms | 6 ms | Upper floor reached, isolated target rejected |
| Detour 0.44.0 stock WASM | 32 ms | 4 ms | Upper floor reached, isolated target rejected |

One run on Desktop Explorer `v0.199.0-alpha-main`, SDK 7.30.1, on November 25, 2026. The first Detour open includes WASM initialization. The scene uses `Date.now` and these small batches are a smoke comparison.

## GLB copy kit

The offline kits extracted and baked the same two-floor GLB separately. Both reached the upper deck and rejected the isolated platform. Adding the decorative bridge as a bake surface made the isolated platform reachable in both engines.

| Backend | First open | Upper deck, 128 queries | Isolated platform, 128 queries |
| --- | ---: | ---: | ---: |
| navcat 0.4.1 | 0.16 ms | 10.41 ms (5.91–23.25) | 3.66 ms (2.40–10.18) |
| Detour 0.44.0 stock WASM | 58.14 ms | 7.95 ms (4.18–13.07) | 1.37 ms (1.09–2.36) |

One Windows Node 24.22.1 run per engine on November 30, 2026. Each engine opened once in a fresh process and checked each route before recording five consecutive 128-query batches. The table shows batch medians and min–max ranges, including early batches. Detour's first open includes WASM initialization. Reproduce with the offline kit's `measure.mjs` and `glb-routes.json`. [Walkthrough](../tools/navmesh/bake-readme.md#start-with-a-glb)

## Per-case performance

Use `pnpm compare:catalog --update-report` from the lab checkout to refresh this section. The existing `--update-readme` flag refreshes the same table. The runner writes raw results to `.comparison/catalog-comparison.json` and the generated block to `.comparison/catalog-performance.md`. To reproduce the patched Detour coverage in the snapshot, pass `--detour-wasm=<path-to-wasm-compat.js>` as described in [Optional Detour wall-segment binding](lab.md#optional-detour-wall-segment-binding).

To check coverage across runtimes, run `pnpm verify:coverage <catalogue-json> <explorer-acceptance-json>`. The Explorer input needs the four live SDK7 verdicts, including the two-guest result from [Remote landing pads](lab.md#remote-landing-pads). The saved complete report combines the hosted two-guest test with the other live checks.

<!-- catalog-performance:begin -->
Run on 2026-11-25 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 with custom WASM (SHA-256 732e42f54be51d9f48110e8dd15ea4391fb639f2b357494ef824bdf9c2cb73da). Measured 164/164 cases, 327 case/backend pairs.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Два этажа с одинаковыми XZ | planner / specified | 65.08 (51.71–86.61) · pass | 12.98 (12.67–15.82) · pass |
| E02 Узкий вертикальный поиск | planner / specified | 51.79 (46.63–58.71) · pass | 11.91 (11.07–14.76) · pass |
| E03 Рампа через многослойный тайл | planner / specified | 24.87 (22.67–28.35) · pass | 7.07 (6.87–7.64) · pass |
| E04 Потолок ровно по высоте агента | planner / specified | 85.67 (75.69–102.71) · pass | 19.20 (18.89–20.26) · pass |
| E05 Размер агента выбирает маршрут | planner / specified | 74.48 (71.56–79.63) · pass | 18.33 (17.62–18.86) · pass |
| E06 Пороги шага и наклона | planner / specified | 23.40 (22.75–24.26) · pass | 7.09 (6.68–7.59) · pass |
| E07 Проход через границу тайла | planner / specified | 32.50 (31.95–40.57) · pass | 12.66 (11.86–18.27) · pass |
| E08 Стена на соседнем тайле | planner / specified | 65.23 (59.37–66.21) · pass | 20.43 (18.61–24.61) · pass |
| E09 Вогнутый контур с двумя отверстиями | planner / specified | 27.46 (26.38–31.78) · pass | 7.18 (6.99–7.21) · pass |
| E10 Вырожденный треугольник на краю | planner / specified | 13.84 (13.01–17.92) · pass | 4.97 (4.89–7.79) · pass |
| E11 Соседние рёбра и ложный переход | planner / specified | 30.27 (29.55–31.39) · pass | 10.86 (10.26–12.31) · pass |
| E12 Несовпадение шага сетки bake и runtime | integration / specified | 5.92 (5.81–6.27) · pass | 2.74 (2.45–2.94) · pass |
| E13 Третий край в одном вокселе | planner / specified | 10.41 (10.08–11.35) · pass | 3.48 (3.17–4.45) · pass |
| E14 Цена области при any-angle | planner / specified | 20.82 (20.65–21.46) · pass | 7.53 (7.32–8.42) · pass |
| E15 Полигон с внутренней ссылкой 0 | planner / specified | 2.81 (2.74–3.25) · pass | not-applicable: Reference 0 denotes no polygon in Detour. Invalid and stale references are checked in Недействительная ссылка после замены тайла. |
| E15B Недействительная ссылка после замены тайла | planner / specified | 5.14 (5.00–5.43) · pass | 2.31 (2.06–2.93) · pass |
| E16 Полный, частичный и ограниченный запросы | planner / specified | 27.40 (26.61–29.74) · pass | 19.71 (18.19–21.08) · pass |
| E17 Односторонний спуск | planner / specified | 89.01 (88.23–91.41) · pass | 38.57 (38.05–39.97) · pass |
| E18 Радиус привязки off-mesh на разных этажах | planner / specified | 55.44 (52.56–57.59) · pass | 14.65 (13.83–15.72) · pass |
| E19 Локальное движение у off-mesh | integration / specified | 0.284 (0.261–0.320) · pass | 0.217 (0.172–0.241) · pass |
| E20 Фильтры регионов и off-mesh | planner / specified | 0.793 (0.756–0.889) · pass | 0.514 (0.437–0.573) · pass |
| E21 Сериализация кэша с переходом | integration / specified | 8.81 (8.37–9.37) · pass | 3.82 (3.53–4.95) · pass |
| E22 Дверь закрылась за один тик до подхода | integration / specified | 19.61 (19.35–20.54) · pass | 4.37 (4.26–4.57) · pass |
| E23 Очередь препятствий под нагрузкой | integration / specified | 431.34 (417.53–461.10) · pass | 119.05 (114.29–143.09) · pass |
| E24 Заменён тайл под сохранённым коридором | integration / specified | 6.04 (5.61–6.44) · pass | 3.40 (2.43–5.83) · pass |
| E25 Выбили агента из коридора | planner / specified | 13.64 (12.43–14.48) · pass | 6.70 (4.91–7.59) · pass |
| E26 Поворот и разъединение острова | integration / specified | 149.34 (127.30–171.04) · pass | 75.03 (60.03–80.28) · pass |
| E27 Разрешённые действия конкретного бота | planner / specified | 119.38 (114.85–123.18) · pass | 62.93 (57.85–64.20) · pass |
| GAME-01 One-way balcony descent | planner / specified | 17.22 (16.83–18.30) · pass | 9.80 (9.67–10.19) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 22.19 (21.05–25.27) · pass | 13.64 (12.61–13.83) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 96.59 (68.08–104.00) · pass | 20.88 (18.93–23.85) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 25.51 (24.89–29.00) · pass | 14.19 (13.36–15.33) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.043 (0.032–0.216) · pass | 0.043 (0.031–0.104) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 14.70 (14.44–16.52) · pass | 6.39 (5.48–7.22) · pass |
| GAME-07 Budgeted search in a hairpin | planner / specified | 55.79 (55.56–64.14) · pass | 20.13 (19.52–21.06) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 14.83 (14.51–15.07) · pass | 6.70 (5.68–6.98) · pass |
| GAME-09 Independently blocked adjacent doors | integration / specified | 35.05 (26.52–40.64) · pass | 15.13 (11.57–16.36) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 30.79 (27.53–33.83) · pass | 13.19 (11.21–13.49) · pass |
| GAME-11 Team-gated connector | planner / specified | 35.38 (23.83–37.88) · pass | 16.44 (11.23–18.90) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 21.51 (21.26–24.77) · pass | 7.00 (6.00–7.20) · pass |
| GAME-13 Moving docking bridge | integration / specified | 56.84 (48.49–60.52) · pass | 19.96 (17.31–20.85) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 480.82 (453.58–549.26) · pass | 416.73 (393.69–461.00) · pass |
| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 12.52 (12.17–13.53) · pass | 4.37 (4.29–4.94) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.004 (0.003–0.004) · pass | 0.003 (0.003–0.007) · pass |
| GAME-17 Elevator boarding window | integration / specified | 21.35 (18.68–27.39) · pass | 8.04 (6.73–9.65) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 26.54 (23.41–30.96) · pass | 6.98 (6.19–8.55) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 35.69 (33.56–38.32) · pass | 17.94 (17.11–17.98) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 46.56 (40.12–53.33) · pass | 20.95 (17.07–23.93) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 5.66 (5.15–6.54) · pass | 2.39 (1.98–3.32) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 9.65 (8.31–10.62) · pass | 3.76 (3.66–4.41) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 164.24 (127.45–171.37) · pass | 82.33 (55.58–85.22) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 5.15 (5.02–5.39) · pass | 2.35 (2.03–2.49) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 5.34 (5.15–5.59) · pass | 2.41 (2.02–2.51) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 9.79 (9.48–11.08) · pass | 4.19 (3.79–4.45) · pass |
| GAME-27 Query against repeated updates | integration / specified | 891.41 (749.96–965.74) · pass | 756.78 (660.71–931.34) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 582.43 (496.57–755.67) · pass | 453.26 (435.67–763.62) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 4.57 (4.47–4.66) · pass | 1.96 (1.81–2.09) · pass |
| G01 blocked corner | benchmark / specified | 0.126 (0.117–0.152) · pass | 0.117 (0.089–0.132) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 652.27 (618.42–687.45) · pass | 194.61 (174.26–202.39) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 141.68 (136.94–151.65) · pass | 34.17 (30.78–42.70) · pass |
| G04 deep maze | benchmark / specified | 5225.95 (4800.62–5746.11) · pass | 2125.99 (2098.32–2661.27) · pass |
| G05 obstacle density and disconnected islands | benchmark / specified | 553.79 (442.87–601.59) · pass | 312.19 (285.61–380.96) · pass |
| G06 organic dungeon regression | benchmark / specified | 311.19 (307.90–337.74) · pass | 122.06 (109.97–130.03) · pass |
| G07 street-junction stress | benchmark / specified | 7143.14 (6452.17–7362.75) · pass | 4323.90 (4179.87–4530.81) · pass |
| P01 shortest path around a hole | benchmark / specified | 45.65 (31.69–52.40) · pass | 9.51 (8.34–12.26) · pass |
| P02 tessellation invariance | benchmark / specified | 142.08 (138.74–155.77) · pass | 41.78 (40.35–50.82) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1541.45 (1463.44–1614.58) · pass | 358.24 (305.64–398.60) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 25.13 (23.58–38.29) · pass | 9.48 (8.32–10.54) · pass |
| P05 stacked, gated directed traversal | planner / specified | 83.73 (81.08–99.80) · pass | 37.64 (32.35–46.74) · pass |
| P06 static many-query scaling | benchmark / specified | 45.49 (42.60–57.80) · pass | 42.94 (33.31–49.36) · pass |
| P07 clutter-speed curves | benchmark / specified | 2015.97 (1972.82–2161.67) · pass | 918.44 (890.50–989.91) · pass |
| T01 edge changes under an existing path | integration / specified | 77.04 (40.39–104.96) · pass | 31.72 (14.12–40.30) · pass |
| T02 wait for a safe doorway | controller / specified | 0.007 (0.007–0.016) · pass | 0.007 (0.007–0.009) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.007 (0.006–0.030) · pass | 0.007 (0.007–0.009) · pass |
| T04 collision hidden between ticks | controller / specified | 0.008 (0.005–0.013) · pass | 0.008 (0.007–0.012) · pass |
| T05 weights change under load | integration / specified | 112.57 (63.45–130.97) · pass | 59.27 (29.65–60.39) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 1983.35 (1505.73–2197.06) · pass | 971.23 (922.51–1136.23) · pass |
| M01 passing bay and opposing swap | controller / specified | 0.066 (0.057–0.082) · pass | 0.063 (0.057–0.095) · pass |
| M02 goal residency changes solvability | controller / specified | 0.043 (0.042–0.044) · pass | 0.044 (0.042–0.047) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.014 (0.012–0.016) · pass | 0.018 (0.013–0.120) · pass |
| M04 warehouse aisle scale | benchmark / specified | 2459.69 (2357.14–2489.09) · pass | 981.45 (956.35–1108.03) · pass |
| M05 dense antipodal circle and precision | benchmark / specified | 7039.70 (6856.43–7193.37) · pass | 2793.63 (2713.54–3010.18) · pass |
| M06 crossing flows and gate event | benchmark / specified | 1310.22 (1232.93–1360.71) · pass | 526.97 (484.02–537.90) · pass |
| GAME-T01 Разбег из неподходящей позы | integration / specified | 19.37 (18.08–20.83) · pass | 7.22 (6.89–8.35) · pass |
| GAME-T02 Пролёт через область цели без посадки | integration / specified | 1.59 (1.43–3.37) · pass | 0.902 (0.769–1.19) · pass |
| GAME-T03 Выход из приседа вплотную к рву | integration / specified | 6.88 (6.29–7.57) · pass | 2.47 (2.29–3.02) · pass |
| GAME-T04 Касание пусковой платформы по событию | controller / specified | 0.071 (0.066–0.151) · pass | 0.069 (0.067–0.257) · pass |
| GAME-T05 Импульс перескочил промежуточные точки | controller / specified | 0.107 (0.104–0.145) · pass | 0.114 (0.105–0.156) · pass |
| GAME-T06 Боковой сброс и восстановление посадки | integration / specified | 4.83 (4.68–6.30) · pass | 2.04 (1.99–2.39) · pass |
| GAME-T07 Ресурс закончился после поиска | controller / specified | 0.200 (0.196–0.209) · pass | 0.198 (0.196–0.225) · pass |
| GAME-T08 Перелезание за нужную полку | integration / specified | 10.17 (9.94–12.57) · pass | 4.29 (3.88–5.42) · pass |
| GAME-T09 Зацеп есть, но ставить ноги некуда | controller / specified | 0.017 (0.014–0.024) · pass | 0.017 (0.015–0.026) · pass |
| GAME-T10 Перелезание только с вершины прыжка | controller / specified | 0.094 (0.092–0.105) · pass | 0.103 (0.093–0.119) · pass |
| GAME-T11 Перелезть, проскользить и сразу перепрыгнуть | controller / specified | 1.17 (1.02–1.20) · pass | 1.04 (0.994–1.14) · pass |
| GAME-T12 Боковой контакт со стеной и отскок | integration / specified | 8.54 (8.15–8.77) · pass | 4.59 (4.17–5.35) · pass |
| GAME-T13 Лестница доступна только с правильной стороны | integration / specified | 44.53 (36.50–63.13) · pass | 15.12 (11.20–17.99) · pass |
| GAME-T14 Физика подхватила нисходящую лестницу раньше цели | integration / specified | 0.626 (0.580–0.686) · pass | 0.373 (0.306–0.436) · pass |
| GAME-T15 Верх лестницы ещё не конец перехода | integration / specified | 34.39 (28.55–48.58) · pass | 11.55 (8.32–13.56) · pass |
| GAME-T16 Локальное исключение после повторных промахов | integration / specified | 9.65 (9.36–10.07) · pass | 5.48 (5.45–6.20) · pass |
| GAME-T17 Посадка соскользнула, попытка потратила время | controller / specified | 0.483 (0.444–0.505) · pass | 0.462 (0.440–0.549) · pass |
| TALK-T01 Разбег зависит от состояния в точке старта | integration / specified | 9.77 (7.92–10.99) · pass | 3.46 (2.82–4.61) · pass |
| TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения | controller / specified | 0.385 (0.253–0.425) · pass | 0.427 (0.252–1.65) · pass |
| TALK-T03 Короткий прыжок с риском против длинного надёжного | controller / specified | 1.54 (1.46–2.31) · pass | 1.90 (1.47–3.00) · pass |
| TALK-T04 Два корректных прыжка образуют непроходимую цепочку | integration / specified | 4.66 (4.08–7.00) · pass | 1.54 (1.42–2.31) · pass |
| TALK-T05 Ускоритель и двойной прыжок через этаж | controller / specified | 1.35 (1.04–1.51) · pass | 1.08 (1.05–1.13) · pass |
| TALK-T06 Генератор 3D-фикстур с доказательством проходимости | integration / specified | 4.08 (3.89–5.39) · pass | 3.22 (3.07–3.53) · pass |
| TALK-T07 Свободная траектория vault без опоры для руки | integration / specified | 25.11 (24.47–29.98) · pass | 13.24 (12.20–17.78) · pass |
| TALK-T08 Тонкая полка между пробами | controller / specified | 0.037 (0.029–0.042) · pass | 0.035 (0.029–0.055) · pass |
| TALK-T09 Mantle перехватывает уже начатый прыжок | controller / specified | 0.436 (0.422–0.448) · pass | 0.434 (0.431–0.462) · pass |
| TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит | integration / specified | 5.92 (4.69–6.65) · pass | 1.80 (1.78–2.64) · pass |
| TALK-T11 Цепочка «вис → вис» без возврата на пол | integration / specified | 5.06 (4.06–7.60) · pass | 2.49 (2.22–3.86) · pass |
| TALK-T12 Точка входа валидна только вместе с направлением и клипом | controller / specified | 0.045 (0.040–0.066) · pass | 0.054 (0.043–0.096) · pass |
| TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы | controller / specified | 0.289 (0.269–0.405) · pass | 0.274 (0.265–0.411) · pass |
| TALK-T14 Падение после vault сбрасывает переносимый импульс | controller / specified | 0.492 (0.482–0.574) · pass | 0.505 (0.501–0.509) · pass |
| TALK-T15 Поздняя коррекция прыжка за пределом управляемости | controller / specified | 0.361 (0.328–0.751) · pass | 0.378 (0.349–0.665) · pass |
| EXEC-T01 Отмена запроса в двух фазах прыжка | integration / specified | 19.13 (13.09–19.35) · pass | 6.69 (4.73–7.92) · pass |
| EXEC-T02 Позднее завершение отменённого перехода | controller / specified | 0.006 (0.004–0.016) · pass | 0.006 (0.005–0.030) · pass |
| EXEC-T03 Один источник перемещения и возврат в avoidance | controller / specified | 0.130 (0.122–0.166) · pass | 0.149 (0.123–0.168) · pass |
| EXEC-T04 Повторный вход из события waypoint | integration / specified | 6.57 (6.18–7.59) · pass | 3.99 (3.81–4.07) · pass |
| EXEC-T05 Реверсивный переход и локальные координаты | integration / specified | 24.80 (24.30–28.25) · pass | 13.71 (13.53–14.02) · pass |
| EXEC-T06 Широкий переход с несколькими точками приземления | integration / specified | 25.92 (22.58–38.23) · pass | 11.24 (10.03–13.76) · pass |
| EXEC-T07 Встречная очередь на однополосной лестнице | integration / specified | 139.92 (116.64–179.32) · pass | 41.71 (34.56–54.54) · pass |
| EXEC-T08 Лестница свободна, сход занят | integration / specified | 29.10 (26.53–41.94) · pass | 8.98 (7.70–13.06) · pass |
| EXEC-T09 Привязка к движущейся опоре при ожидании | integration / specified | 3.83 (3.82–3.92) · pass | 1.81 (1.67–2.09) · pass |
| EXEC-T10 Прыжок вдоль стены, ложный контакт пола | controller / specified | 0.116 (0.107–0.162) · pass | 0.113 (0.108–0.146) · pass |
| EXEC-T11 Касание кромки при посадке | controller / specified | 0.068 (0.064–0.081) · pass | 0.067 (0.065–0.074) · pass |
| EXEC-T12 Ложный автоподъём вдоль стены | controller / specified | 0.948 (0.915–1.09) · pass | 0.942 (0.923–1.09) · pass |
| EXEC-T13 Ступень подходящей высоты с непригодным верхом | controller / specified | 0.015 (0.014–0.027) · pass | 0.015 (0.015–0.017) · pass |
| EXEC-T14 Исчезнувшая посадочная поверхность после отрыва | integration / specified | 22.16 (17.43–28.89) · pass | 5.90 (5.13–8.15) · pass |
| EXEC-T15 Анимация закончилась, корпус не дошёл | controller / specified | 0.742 (0.699–2.40) · pass | 0.731 (0.709–0.972) · pass |
| EXEC-T16 Два близких перехода, обязательная промежуточная опора | integration / specified | 15.94 (13.42–18.20) · pass | 4.93 (4.51–6.17) · pass |
| SDK-T01 Подтверждение перехвата пришло через тик | integration / adapted | 3.67 (2.76–4.87) · pass | 1.15 (0.970–1.74) · pass |
| SDK-T02 Запечённая точка посадки ещё без коллайдера | integration / adapted | 6.66 (6.61–6.81) · pass | 4.08 (4.03–4.32) · pass |
| SDK-T03 Два игрока на посадке без уникальных ID луча | controller / adapted | 0.009 (0.005–0.013) · pass | 0.011 (0.008–0.034) · pass |
| SDK-T04 Переход между пространствами координат на поручне | integration / adapted | 3.86 (2.46–4.19) · pass | 2.35 (1.61–2.52) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 29.74 (28.30–42.43) · pass | 10.00 (9.34–11.24) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 25.78 (23.41–27.25) · pass | 8.97 (8.44–14.27) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 100.16 (91.08–108.04) · pass | 25.35 (22.98–30.15) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 91.81 (89.34–99.27) · pass | 28.08 (26.59–31.33) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 121.96 (119.89–125.78) · pass | 38.32 (36.53–44.73) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 121.94 (109.98–124.83) · pass | 37.83 (35.29–39.92) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.192 (0.185–0.410) · pass | 0.224 (0.193–0.323) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 110.37 (102.93–119.48) · pass | 28.42 (27.43–30.33) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 39.15 (38.06–41.03) · pass | 14.16 (13.69–15.25) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 29.32 (28.60–34.22) · pass | 12.44 (11.20–14.62) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 37.82 (35.76–40.61) · pass | 13.39 (12.95–13.84) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 13.48 (12.90–15.54) · pass | 4.92 (4.46–8.49) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 5.64 (5.50–5.79) · pass | 3.05 (2.87–3.39) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 58.63 (46.99–66.16) · pass | 16.93 (15.93–26.07) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 2.93 (2.87–3.30) · pass | 2.21 (2.07–2.44) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 4.61 (4.56–7.66) · pass | 3.13 (2.76–4.96) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 19.38 (18.65–21.08) · pass | 5.46 (5.05–5.70) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 34.71 (32.39–35.40) · pass | 12.80 (11.79–13.21) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 1.83 (1.67–2.02) · pass | 1.16 (1.04–1.32) · pass |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 6.63 (6.44–7.18) · pass | 4.73 (4.62–5.22) · pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | integration / specified | 23.69 (22.90–24.41) · pass | 8.50 (7.99–8.67) · pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | integration / specified | 127.24 (115.39–142.11) · pass | 35.40 (30.45–41.33) · pass |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | integration / specified | 101.31 (87.39–111.54) · pass | 24.90 (23.80–35.17) · pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | integration / specified | 55.84 (52.11–60.77) · pass | 15.14 (14.98–15.99) · pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | integration / specified | 48.38 (43.15–50.57) · pass | 12.42 (11.92–13.78) · pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | integration / specified | 125.00 (122.80–162.55) · pass | 31.24 (31.02–31.97) · pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | integration / specified | 20.97 (19.86–23.53) · pass | 8.96 (8.61–10.23) · pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | integration / specified | 20.64 (18.94–21.47) · pass | 14.13 (12.66–16.83) · pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | integration / specified | 12.97 (11.53–13.69) · pass | 5.43 (4.80–7.20) · pass |

</details>

Recipe phase medians use the same measured trials as the end-to-end table. Each cell is bake and setup / query in milliseconds, summed across fixture variants and controls within each trial. A dash marks a phase without a complete sample series.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 28.77 / 0.097 | 8.90 / 0.107 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 23.84 / 0.152 | 7.45 / 0.153 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 100.00 / 0.126 | 25.16 / 0.111 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 90.76 / 0.427 | 26.98 / 0.374 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 120.55 / 0.449 | 36.83 / 0.318 |
| RECIPE-CROUCH Switch NPC height for a low passage | 119.69 / 0.604 | 35.11 / 0.425 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 108.71 / 0.575 | 27.31 / 0.408 |
| RECIPE-CONCEALED Choose a route with continuous cover | 35.60 / 0.477 | 11.03 / 0.313 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 27.14 / 0.620 | 9.69 / 0.563 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 34.51 / 0.322 | 11.19 / 0.241 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 12.60 / 0.725 | 3.93 / 0.851 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 5.28 / 0.127 | 2.63 / 0.209 |
| RECIPE-SPILL Apply a spill to one floor only | 57.50 / 0.515 | 15.74 / 0.676 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 2.68 / 0.118 | 1.89 / 0.130 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 4.47 / 0.065 | 2.94 / 0.098 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 14.18 / <0.001 | 4.47 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 20.38 / <0.001 | 9.40 / <0.001 |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 1.61 / 0.077 | 0.891 / 0.092 |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 6.44 / 0.103 | 4.41 / 0.183 |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | 22.52 / 0.349 | 7.34 / 0.367 |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | 126.81 / 0.299 | 35.01 / 0.217 |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | 100.86 / 0.242 | 24.35 / 0.205 |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | 55.07 / 0.068 | 14.30 / 0.074 |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | 47.99 / 0.139 | 12.12 / 0.101 |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | 124.20 / 0.316 | 30.49 / 0.185 |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | 19.48 / 0.297 | 8.31 / 0.163 |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | 4.96 / 3.75 | 3.00 / 6.27 |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | 10.37 / 2.33 | 3.44 / 1.74 |
<!-- catalog-performance:end -->

## Research catalogue comparison

`pnpm compare:catalog` runs the case manifest in Node using the same navcat and Detour versions as the scene. The detailed results go to `.comparison/catalog-comparison.json`. Each entry includes the source case ID and title, tested layer, coverage and a verdict per backend. An adapted case tests only the mechanism described in its result. Controller results use shared logic and should be read independently of engine results. The runner distinguishes unavailable engine features from missing required inputs or variants. A failed or missing check gives the command a non-zero exit code after it writes the report.

`specified` is the default label for a registered test. It does not certify that the test exercises every condition in the research recipe. The full catalogue run covers the two Node backends. Explorer playback and the standalone Godot and landmass comparisons cover separate fixture sets.

Use `pnpm compare:catalog --verify-only` for a single correctness pass and `--case` to select one scenario. The verifier writes `.comparison/catalog-verification.json` or a per-case file with the same prefix. Pass the custom WASM with `--detour-wasm` to verify the Detour portal-filter and sliced-search bindings.

The November 25, 2026 correctness run with custom WASM covered 164 scenarios. Navcat passed 164 and Detour passed 163. The original valid-zero-reference case is not applicable to Detour. Every applicable case passed. The standalone SDK7 probe also verified the four portal/filter variants and Detour sliced any-angle in Desktop Explorer.

The weighted-route cases compare two native routes after smoothing and record the native area-weighted choice separately. The navcat any-angle case uses the visited polygons from a cost-aware ray as a shortcut candidate and reports the upstream result alongside it. Clutter tests require endpoint snaps to stay in their authored cells.

The original zero-reference case is `not-applicable` on Detour because its reference 0 means no polygon. The companion fixture checks each backend's invalid sentinel, a missing projection and replacement of a tile with a fresh polygon reference. The obstacle-queue case runs the same 65 commands, drain, retry and removal on both backends, with eight commands per batch. The Detour result also includes a separate check of its native TileCache's internal 64-request limit.

The dense-ring test keeps the 0.3 m body and gives native steering 0.06 m of extra radius. The verdict checks spacing. Arrival and stalls are reported separately. The crossing test uses the same starting poses, goals, gate events and deadline for both the controlled and native-crowd runs. The controlled run phases entry, checks every swept move, and stages parking within the original goal discs. Its verdict covers safety and arrival. The JSON also records the native-crowd verdict.

## Live Detour probe

For isolated timings, build the same probe as a separate local SDK7 scene in the ignored `.comparison/detour-sdk` directory. From this scene's directory:

```sh
pnpm probe:prepare
pnpm exec sdk-commands build --skip-install --dir .comparison/detour-sdk
pnpm exec sdk-commands start --skip-build --no-watch --dir .comparison/detour-sdk --port 8145 --mcp --mcp-port 8146
```

Read `[detour-sdk-probe]` in Explorer's scene logs. The probe uses the stock embedded WASM build in `recast-navigation@0.44.0` and imports precomputed Detour maps. There is no remote request for the maps, special client build or host plugin. Both decks and gate states come from the same authored surfaces and bake parameters, using each engine's own baker. This probe measures queries and crowd updates without rendering agents or rebaking.

The local Desktop Explorer run on SDK 7.30.1 on November 23, 2026 initialized Detour in 59 ms. The imports and setup of two query meshes and a crowd took 3 ms. Both backends returned the expected verdict on all six live route scenarios. Detour's measured query mean was lower on three scenarios and navcat's was lower on the other three. On six opposing agents both backends reached 6/6 with zero overlap steps. The mean over 450 updates was 0.244 ms for navcat and 0.067 ms for Detour. The scene exposed `Date.now`, so individual sub-millisecond timings and p95 from that clock are unreliable. Query means come from batches of 32, with alternating engine order on each step. Crowd means describe this one probe run.

This local run verified live search and crowd execution on Desktop. To check a hosted deployment, open the published lab and use **Run WASM probe** on the target Explorer. The probe uses baked maps and tests execution on the Explorer that runs it.

## Crowd load comparison

`pnpm compare:crowd-load` runs the 32- and 64-agent bottleneck cases in Node and writes `.comparison/crowd-load-node.json`. To run the same trials in Desktop Explorer:

```sh
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --crowd-load
pnpm exec sdk-commands build --skip-install --dir .comparison/crowd-load-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 8175 --dir .comparison/crowd-load-sdk
```

Open that preview in Explorer. The scene runs automatically and writes `[crowd-load]` results. Each configuration runs three times for 45 simulated seconds at 30 steps per second. Two opposing groups share a 3 m corridor and an alternative path. In the closing case, both backends switch to a pre-baked closed map after two simulated seconds, preserve the agents' positions and recreate their crowd with the original goals and zero initial velocity. The switch measures crowd allocation and target reissue. A separate set of queries checks that routes use the alternative corridor. Mesh building is outside these timings.

The timed batches include crowd updates and reading back agent positions. Geometry checks and pairwise overlap counting run outside the timed interval. Arrival means an agent entered the 0.35 m goal radius at least once. An overlap step means at least one pair of centres was closer than 0.58 m. The scene advances several fixed simulation steps per rendered frame. Its results measure crowd work rather than interactive frame times.
