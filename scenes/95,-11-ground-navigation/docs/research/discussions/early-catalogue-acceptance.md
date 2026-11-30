# Early catalogue acceptance record

This is a dated record of the experiment. See the current [coverage audit](../../coverage-audit.md) and [reproduction guide](../../reproduce-catalogue.md) for what is implemented and how to rerun it.

Source notes from Kata **keet TASK: Создать широкое сценарное покрытие наземной навигации в SDK7**.

## Прогон обоих каталогов

134 записи (82 наземные, 49 сложных, 3 варианта), все зарегистрированы. 74 проверены по спецификациям, 60 адаптированы. 37 относятся к модели контроллера, по ним выбор движка не оценивается. Это полный Node-прогон, для прежних 30 сложных вариантов также есть проверка в Desktop Explorer.

Navcat: 125 pass, 8 fail, 1 unsupported. Detour: 124 pass, 8 fail, 2 unsupported. На импортированных картах увеличенные лимиты Detour убрали два провала на разных классах карт. Полный набор использует оригинальные входы Moving AI из локальной папки. Команда pnpm compare:catalog сохраняет .comparison/catalog-comparison.json, а исходный прогон со стандартными буферами сохранён в .comparison/catalog-default-limits.json. Типы и 45 регрессионных тестов прошли. Изменения локальные.

## Результаты 1–22

- **E01 Два этажа с одинаковыми XZ** (planner, specified)
  - navcat **pass**. Three coincident XZ pairs with height noise and a real ramp: complete, complete, complete
  - Detour **pass**. Three coincident XZ pairs with height noise and a real ramp: complete, complete, complete
- **E02 Узкий вертикальный поиск** (planner, specified)
  - navcat **pass**. A vertical miss between decks returns no points after a successful query.
  - Detour **pass**. A vertical miss between decks returns no points after a successful query.
- **E03 Рампа через многослойный тайл** (planner, specified)
  - navcat **pass**. Solo and 2 m tiles both connect the sloped decks and isolate the floor beneath.
  - Detour **pass**. Solo and 2 m tiles both connect the sloped decks and isolate the floor beneath.
- **E04 Потолок ровно по высоте агента** (planner, adapted)
  - navcat **pass**. Ground clearance cuts at H−1, H, H+1: unreachable, complete, complete
  - Detour **pass**. Ground clearance cuts at H−1, H, H+1: unreachable, complete, complete
- **E05 Размер агента выбирает маршрут** (planner, specified)
  - navcat **pass**. Small agent uses the 0.6 m shortcut, larger agent is routed away from it at two voxel offsets.
  - Detour **pass**. Small agent uses the 0.6 m shortcut, larger agent is routed away from it at two voxel offsets.
- **E06 Пороги шага и наклона** (planner, specified)
  - navcat **pass**. Slope limit and steps: slopes complete, complete, unreachable; steps complete, complete, unreachable
  - Detour **pass**. Slope limit and steps: slopes complete, complete, unreachable; steps complete, complete, unreachable
- **E07 Проход через границу тайла** (planner, specified)
  - navcat **pass**. S corridor across tile edges, one-cell offset and reflected negative coordinates.
  - Detour **pass**. S corridor across tile edges, one-cell offset and reflected negative coordinates.
- **E08 Стена на соседнем тайле** (planner, specified)
  - navcat **pass**. Both radii and both rebuilds keep the route out of the wall immediately across a tile boundary.
  - Detour **pass**. Both radii and both rebuilds keep the route out of the wall immediately across a tile boundary.
- **E09 Вогнутый контур с двумя отверстиями** (planner, specified)
  - navcat **pass**. Three approaches retain connectivity without clipping either hole.
  - Detour **pass**. Three approaches retain connectivity without clipping either hole.
- **E10 Вырожденный треугольник на краю** (planner, specified)
  - navcat **pass**. Three edge queries stay finite and on the authored deck.
  - Detour **pass**. Three edge queries stay finite and on the authored deck.
- **E11 Соседние рёбра и ложный переход** (planner, specified)
  - navcat **pass**. Parallel corridors connect only through the remote portal.
  - Detour **pass**. Parallel corridors connect only through the remote portal.
- **E12 Несовпадение шага сетки bake и runtime** (integration, adapted)
  - navcat **pass**. SDK import guard rejects incompatible voxel size using the native tile metadata, then routes through the only door when restored.
  - Detour **pass**. SDK import guard rejects incompatible voxel size using the native tile metadata, then routes through the only door when restored.
- **E13 Третий край в одном вокселе** (planner, adapted)
  - navcat **pass**. A third coplanar edge yields a finite valid route or a safe refusal; the clean mesh connects.
  - Detour **pass**. A third coplanar edge yields a finite valid route or a safe refusal; the clean mesh connects.
- **E14 Цена области при any-angle** (planner, specified)
  - navcat **fail**. Standard search at 20x: {"directCost":86,"chosenCost":11.501528015004489,"reachesGoal":true,"outside":true}. Any-angle at equal and 20x cost: {"directCost":10,"chosenCost":10.008650232234663,"reachesGoal":false,"outside":false} / {"directCost":86,"chosenCost":86.01598012567891,"reachesGoal":false,"outside":false}.
  - Detour **unsupported**. Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search.
- **E15 Полигон с внутренней ссылкой 0** (planner, specified)
  - navcat **pass**. Raycast, one-iteration sliced search and smooth path agree before and after re-inserting the node that originally had reference zero.
  - Detour **unsupported**. Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply.
- **E16 Полный, частичный и ограниченный запросы** (planner, adapted)
  - navcat **pass**. A truncated corridor is never promoted to a complete route by the SDK7 adapter.
  - Detour **pass**. A truncated corridor is never promoted to a complete route by the SDK7 adapter.
- **E17 Односторонний спуск** (planner, specified)
  - navcat **pass**. Native downward drop is directional until its bidirectional flag is enabled.
  - Detour **pass**. Native downward drop is directional until its bidirectional flag is enabled.
- **E18 Радиус привязки off-mesh на разных этажах** (planner, specified)
  - navcat **pass**. Raw anchor is accepted within horizontal reach, and a nearby upstairs polygon cannot replace the intended floor.
  - Detour **fail**. Raw anchor is accepted within horizontal reach, and a nearby upstairs polygon cannot replace the intended floor.
- **E19 Локальное движение у off-mesh** (planner, adapted)
  - navcat **pass**. Native local surface movement stops on the launch deck. An authored off-mesh action has a complete route across the gap.
  - Detour **pass**. Native local surface movement stops on the launch deck. An authored off-mesh action has a complete route across the gap.
- **E20 Фильтры регионов и off-mesh** (planner, adapted)
  - navcat **pass**. The allowed link survives the mask, the excluded link blocks B, and isolated C stays unreachable.
  - Detour **pass**. The allowed link survives the mask, the excluded link blocks B, and isolated C stays unreachable.
- **E21 Сериализация кэша с переходом** (planner, adapted)
  - navcat **pass**. Directional link survives export/import and rebuilding geometry beside the link.
  - Detour **pass**. Directional link survives export/import and rebuilding geometry beside the link.
- **E22 Дверь закрылась за один тик до подхода** (planner, adapted)
  - navcat **pass**. Closing changes the active corridor to a longer route; reopening restores the original route.
  - Detour **pass**. Closing changes the active corridor to a longer route; reopening restores the original route.

## Результаты 23–44

- **E23 Очередь препятствий под нагрузкой** (integration, specified)
  - navcat **unsupported**. Navcat has no Detour TileCache obstacle request queue or fixed cap of 64.
  - Detour **pass**. Native TileCache rejected the 65th request. After draining and retry, all centres were blocked and a long path matched the 8-request batching control.
- **E24 Заменён тайл под сохранённым коридором** (integration, specified)
  - navcat **pass**. Saved centre reference expires after eviction. Replacing the same native tile with a cut in its floor forces the new corridor through the bypass.
  - Detour **pass**. Saved centre reference expires after eviction. Replacing the same native tile with a cut in its floor forces the new corridor through the bypass.
- **E25 Выбили агента из коридора** (planner, adapted)
  - navcat **pass**. Recovery from a measured on-surface pose uses the L bend, and a distant displacement needs reprojection.
  - Detour **pass**. Recovery from a measured on-surface pose uses the L bend, and a distant displacement needs reprojection.
- **E26 Поворот и разъединение острова** (planner, adapted)
  - navcat **pass**. Fresh navmesh topology for 0°, 45°, 90°: 10 → 00 → 01 (expected A–island, neither, B–island)
  - Detour **pass**. Fresh navmesh topology for 0°, 45°, 90°: 10 → 00 → 01 (expected A–island, neither, B–island)
- **E27 Разрешённые действия конкретного бота** (planner, adapted)
  - navcat **pass**. Revoking the short action capability on the same endpoints selects the alternate link.
  - Detour **pass**. Revoking the short action capability on the same endpoints selects the alternate link.
- **GAME-01 One-way balcony descent** (planner, specified)
  - navcat **pass**. Same-XZ balconies 4 m apart cannot shortcut the authored far-edge drop.
  - Detour **pass**. Same-XZ balconies 4 m apart cannot shortcut the authored far-edge drop.
- **GAME-02 Off-mesh anchor near stacked floors** (planner, specified)
  - navcat **pass**. Deleting the intended landing never attaches a lower endpoint to the upstairs polygon.
  - Detour **pass**. Deleting the intended landing never attaches a lower endpoint to the upstairs polygon.
- **GAME-03 Low vent versus stairs by profile** (planner, specified)
  - navcat **pass**. Standing, crouching and narrow profiles select three different legal passages.
  - Detour **pass**. Standing, crouching and narrow profiles select three different legal passages.
- **GAME-04 Independent step and drop thresholds** (planner, adapted)
  - navcat **pass**. Four authored step/drop heights enforce separate directional thresholds.
  - Detour **pass**. Four authored step/drop heights enforce separate directional thresholds.
- **GAME-05 Head strike while stepping up** (controller, specified)
  - navcat **pass**. Both standing poses have headroom; only the low beam clips the moving capsule.
  - Detour **pass**. Both standing poses have headroom; only the low beam clips the moving capsule.
- **GAME-06 Slow terrain versus short route** (planner, adapted)
  - navcat **pass**. The slow-terrain profile selects the longer route at the higher traversal cost.
  - Detour **pass**. The slow-terrain profile selects the longer route at the higher traversal cost.
- **GAME-07 Budgeted search in a hairpin** (planner, adapted)
  - navcat **pass**. The cropped search cannot shortcut the hairpin; the full envelope goes around the wall.
  - Detour **pass**. The cropped search cannot shortcut the hairpin; the full envelope goes around the wall.
- **GAME-08 Clearance preference across two valid lanes** (planner, adapted)
  - navcat **pass**. An explicit near-wall cost switches the preferred branch while both routes remain legal.
  - Detour **pass**. An explicit near-wall cost switches the preferred branch while both routes remain legal.
- **GAME-09 Independently blocked adjacent doors** (planner, adapted)
  - navcat **pass**. All four door states keep the middle navigable and affect only the corresponding branch.
  - Detour **pass**. All four door states keep the middle navigable and affect only the corresponding branch.
- **GAME-10 Door opening is a traversal action** (planner, adapted)
  - navcat **pass**. OpenDoor capability permits the actionable link, and a late lock selects the detour.
  - Detour **pass**. OpenDoor capability permits the actionable link, and a late lock selects the detour.
- **GAME-11 Team-gated connector** (planner, adapted)
  - navcat **pass**. Team access switches when ownership changes without changing geometry.
  - Detour **pass**. Team access switches when ownership changes without changing geometry.
- **GAME-12 Temporary actor versus static blockage** (integration, adapted)
  - navcat **pass**. Authored stair is reachable with link and unreachable after fixed blockage; transient occupancy waits until release
  - Detour **pass**. Authored stair is reachable with link and unreachable after fixed blockage; transient occupancy waits until release
- **GAME-13 Moving docking bridge** (integration, adapted)
  - navcat **pass**. Separate, overlapping, latched and released states gave false/false/true/false; queued transfer resolves to the original bank
  - Detour **pass**. Separate, overlapping, latched and released states gave false/false/true/false; queued transfer resolves to the original bank
- **GAME-14 Batched debris edits across tile seams** (integration, adapted)
  - navcat **pass**. Three of four edits cannot publish a mixed map. All four publish together, and removing the debris restores direct passage.
  - Detour **pass**. Three of four edits cannot publish a mixed map. All four publish together, and removing the debris restores direct passage.
- **GAME-15 Escaping a newly inaccessible starting point** (planner, adapted)
  - navcat **pass**. One-way escape from an invalidated region does not re-enter it or project onto the floor beneath.
  - Detour **pass**. One-way escape from an invalidated region does not re-enter it or project onto the floor beneath.
- **GAME-16 Multiple occupancy slots** (controller, specified)
  - navcat **pass**. Capsule occupancy reserves one lane, rejects a full cell or wide mover, then resumes through the released slot
  - Detour **pass**. Capsule occupancy reserves one lane, rejects a full cell or wide mover, then resumes through the released slot
- **GAME-17 Elevator boarding window** (controller, specified)
  - navcat **pass**. Cabin contacts permit board→ride→exit only during actual service; just missed and disabled calls choose stairs
  - Detour **pass**. Cabin contacts permit board→ride→exit only during actual service; just missed and disabled calls choose stairs

## Результаты 45–66

- **GAME-18 Reach an approach point for an object outside navmesh** (planner, specified)
  - navcat **pass**. Visibility filtering selects the clear approach or refuses it when only the occluded pose remains.
  - Detour **pass**. Visibility filtering selects the clear approach or refuses it when only the occluded pose remains.
- **GAME-19 Cheapest of multiple approach goals** (planner, specified)
  - navcat **pass**. The farther ground candidate beats an isolated candidate and an upstairs detour in either order.
  - Detour **pass**. The farther ground candidate beats an isolated candidate and an upstairs detour in either order.
- **GAME-20 Out-of-order result when target changes floor** (planner, specified)
  - navcat **pass**. An actual floor-change route survives old-query and old-map results injected out of order.
  - Detour **pass**. An actual floor-change route survives old-query and old-map results injected out of order.
- **GAME-21 Unloaded nav tile and streaming frontier** (integration, adapted)
  - navcat **pass**. A missing native tile exposes a usable partial prefix and pending state. A loaded disconnected tile is blocked, reopening completes, and eviction stops the path again.
  - Detour **pass**. A missing native tile exposes a usable partial prefix and pending state. A loaded disconnected tile is blocked, reopening completes, and eviction stops the path again.
- **GAME-22 Hazard cost changes with identical geometry** (planner, adapted)
  - navcat **pass**. Changing only the area cost selects the safe branch for the risk-sensitive profile.
  - Detour **pass**. Changing only the area cost selects the safe branch for the risk-sensitive profile.
- **GAME-23 Shared target and cache invalidation under load** (planner, adapted)
  - navcat **pass**. 1/8/32 agents, shared target, changed floor and portal closed; 96 cached searches; cold p95 0.093 ms.
  - Detour **pass**. 1/8/32 agents, shared target, changed floor and portal closed; 96 cached searches; cold p95 0.095 ms.
- **GAME-24 Partial route next to a sealed goal** (planner, adapted)
  - navcat **pass**. No complete route is reported across the sealed gap; the safe reachable endpoint still works.
  - Detour **pass**. No complete route is reported across the sealed gap; the safe reachable endpoint still works.
- **GAME-25 Goal tolerance widens accepted endpoints** (planner, specified)
  - navcat **pass**. 0.7 m refuses the endpoint while 0.9 m accepts the measured safe candidate.
  - Detour **pass**. 0.7 m refuses the endpoint while 0.9 m accepts the measured safe candidate.
- **GAME-26 Route around an avoid-only surface** (planner, adapted)
  - navcat **pass**. Filtering an avoid tag with no physical collision forces the alternate path.
  - Detour **pass**. Filtering an avoid tag with no physical collision forces the alternate path.
- **GAME-27 Query against repeated updates** (integration, adapted)
  - navcat **pass**. 300 calls against 100 seeded obstacles and five scheduled revisions, invalid results 0.
  - Detour **pass**. 300 calls against 100 seeded obstacles and five scheduled revisions, invalid results 0.
- **GAME-28 Rebuild completion fence** (integration, adapted)
  - navcat **pass**. A required-revision fence stays pending until the last tile result and then exposes only the updated route.
  - Detour **pass**. A required-revision fence stays pending until the last tile result and then exposes only the updated route.
- **GAME-29 Navigation tile eviction and repopulation** (integration, specified)
  - navcat **pass**. Leaving the streaming radius removes the native tile from lookup and route search. Returning recreates the route with a fresh reference.
  - Detour **pass**. Leaving the streaming radius removes the native tile from lookup and route search. Returning recreates the route with a fresh reference.
- **G01 blocked corner** (benchmark, specified)
  - navcat **pass**. Neither the grid nor the surface permits corner cutting.
  - Detour **pass**. Neither the grid nor the surface permits corner cutting.
- **G02 row/axis and diagonal sanity** (benchmark, adapted)
  - navcat **pass**. Octile baseline and row-to-world transform agree on the published coordinate pair.
  - Detour **pass**. Octile baseline and row-to-world transform agree on the published coordinate pair.
- **G03 rooms and deceptively close goals** (benchmark, adapted)
  - navcat **fail**. room-32-32-4: grid oracle 40/40, legal paths at default 39/40, default query p95 1.092 ms, full run 141.1 ms
  - Detour **fail**. room-32-32-4: grid oracle 40/40, legal paths at default 38/40, expanded limits 38/40, default query p95 0.298 ms, full run 105.7 ms
- **G04 deep maze** (benchmark, adapted)
  - navcat **fail**. maze-32-32-2: grid oracle 10/10, legal paths at default 10/10, default query p95 0.512 ms, full run 85.5 ms | maze-128-128-1: grid oracle 10/10, legal paths at default 4/10, default query p95 21.502 ms, full run 1434.1 ms
  - Detour **fail**. maze-32-32-2: grid oracle 10/10, legal paths at default 6/10, expanded limits 6/10, default query p95 0.214 ms, full run 65.2 ms | maze-128-128-1: grid oracle 10/10, legal paths at default 0/10, expanded limits 10/10, default query p95 0.774 ms, full run 1031.5 ms
- **G05 obstacle density and disconnected islands** (benchmark, adapted)
  - navcat **pass**. random-32-32-10: grid oracle 32/32, legal paths at default 32/32, default query p95 0.392 ms, full run 149.4 ms | random-32-32-20: grid oracle 32/32, legal paths at default 32/32, default query p95 1.024 ms, full run 144.3 ms | random-64-64-20: grid oracle 32/32, legal paths at default 32/32, default query p95 3.126 ms, full run 597.9 ms
  - Detour **pass**. random-32-32-10: grid oracle 32/32, legal paths at default 32/32, default query p95 0.140 ms, full run 53.6 ms | random-32-32-20: grid oracle 32/32, legal paths at default 32/32, default query p95 0.278 ms, full run 58.8 ms | random-64-64-20: grid oracle 32/32, legal paths at default 29/32, expanded limits 32/32, default query p95 0.601 ms, full run 434.4 ms
- **G06 organic dungeon regression** (benchmark, adapted)
  - navcat **pass**. den312d: grid oracle 20/20, legal paths at default 20/20, default query p95 0.899 ms, full run 315.0 ms
  - Detour **pass**. den312d: grid oracle 20/20, legal paths at default 20/20, default query p95 0.366 ms, full run 111.4 ms
- **G07 street-junction stress** (benchmark, adapted)
  - navcat **pass**. Berlin_1_256: grid oracle 64/64, legal paths at default 64/64, default query p95 7.101 ms, full run 6028.5 ms
  - Detour **pass**. Berlin_1_256: grid oracle 64/64, legal paths at default 54/64, expanded limits 64/64, default query p95 0.916 ms, full run 4029.5 ms
- **P01 shortest path around a hole** (benchmark, specified)
  - navcat **pass**. All segments avoid the hole; stretch 1.008 and 1.008.
  - Detour **pass**. All segments avoid the hole; stretch 1.008 and 1.008.
- **P02 tessellation invariance** (benchmark, specified)
  - navcat **pass**. Four tessellations: lengths 8.391, 8.391, 8.391, 8.391
  - Detour **pass**. Four tessellations: lengths 8.391, 8.357, 8.391, 8.357
- **P03 clearance straddles threshold** (benchmark, adapted)
  - navcat **fail**. Clearance .56/.64 m with and without .04 margin; observed unreachable, unreachable, unreachable, unreachable
  - Detour **fail**. Clearance .56/.64 m with and without .04 margin; observed unreachable, unreachable, unreachable, unreachable

## Результаты 67–88

- **P04 short expensive vs long cheap surfaces** (planner, adapted)
  - navcat **pass**. Native area weights switch between short and cheap branches.
  - Detour **pass**. Native area weights switch between short and cheap branches.
- **P05 stacked, gated directed traversal** (planner, specified)
  - navcat **pass**. Stacked floors, gated edge and authored return remain distinct.
  - Detour **pass**. Stacked floors, gated edge and authored return remain distinct.
- **P06 static many-query scaling** (benchmark, adapted)
  - navcat **pass**. Open-floor oracle 3000/3000. p50/p95/p99 ms per workload: 0.0050/0.0081/0.0122; 0.0048/0.0085/0.0138; 0.0073/0.0098/0.0151
  - Detour **pass**. Open-floor oracle 3000/3000. p50/p95/p99 ms per workload: 0.0106/0.0164/0.0277; 0.0095/0.0140/0.0197; 0.0096/0.0140/0.0187
- **P07 clutter-speed curves** (benchmark, adapted)
  - navcat **fail**. 60 seeded 5 m maps. Arrival, conservative swept clearance and path-time proxy: [{"fraction":0.1,"reachable":19,"arrived":19,"collisions":1,"timeRatio":0.9551979529573792},{"fraction":0.2,"reachable":20,"arrived":20,"collisions":0,"timeRatio":0.9438121949502178},{"fraction":0.3,"reachable":18,"arrived":18,"collisions":0,"timeRatio":0.9058712031868966}]
  - Detour **fail**. 60 seeded 5 m maps. Arrival, conservative swept clearance and path-time proxy: [{"fraction":0.1,"reachable":19,"arrived":19,"collisions":1,"timeRatio":0.9551979549703299},{"fraction":0.2,"reachable":20,"arrived":20,"collisions":0,"timeRatio":0.9438122018982833},{"fraction":0.3,"reachable":18,"arrived":18,"collisions":0,"timeRatio":0.9058711971768437}]
- **T01 edge changes under an existing path** (planner, adapted)
  - navcat **pass**. 200 queries at start and current position matched short, bypass, reopened and unreachable cost classes; prebuilt topology snapshots
  - Detour **pass**. 200 queries at start and current position matched short, bypass, reopened and unreachable cost classes; prebuilt topology snapshots
- **T02 wait for a safe doorway** (controller, specified)
  - navcat **pass**. Time-expanded controller: waits two ticks, arrives at tick 4; no-wait and permanent blockage rejected
  - Detour **pass**. Time-expanded controller: waits two ticks, arrives at tick 4; no-wait and permanent blockage rejected
- **T03 stopping distance under scheduled closure** (controller, specified)
  - navcat **pass**. Integrated braking at ≤0.05 s stops after 2.00 m; predictive policy rejects 1 m approach
  - Detour **pass**. Integrated braking at ≤0.05 s stops after 2.00 m; predictive policy rejects 1 m approach
- **T04 collision hidden between ticks** (controller, specified)
  - navcat **pass**. Continuous sweep finds collision at t=0.5 s missed by endpoint samples; delayed departure clears both traces
  - Detour **pass**. Continuous sweep finds collision at t=0.5 s missed by endpoint samples; delayed departure clears both traces
- **T05 weights change under load** (controller, adapted)
  - navcat **pass**. 101 live-position queries matched fresh Dijkstra; isolated weight updates left branch ordering unchanged (controller cost layer)
  - Detour **pass**. 101 live-position queries matched fresh Dijkstra; isolated weight updates left branch ordering unchanged (controller cost layer)
- **T06 recurring moving obstacle through clutter** (integration, adapted)
  - navcat **pass**. Native ground routes, shared wait/swept-contact controller in 60 synthetic layouts. 10%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 20%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 30%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean
  - Detour **pass**. Native ground routes, shared wait/swept-contact controller in 60 synthetic layouts. 10%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 20%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 30%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean
- **M01 passing bay and opposing swap** (controller, specified)
  - navcat **pass**. Joint-state BFS rejects two-node swap and solves passing-bay swap in 4 ticks
  - Detour **pass**. Joint-state BFS rejects two-node swap and solves passing-bay swap in 4 ticks
- **M02 goal residency changes solvability** (controller, specified)
  - navcat **pass**. Resident prevents transit, disappearance clears it in 2 ticks, explicit parking moves both agents to their goals
  - Detour **pass**. Resident prevents transit, disappearance clears it in 2 ticks, explicit parking moves both agents to their goals
- **M03 cyclic traffic vs swaps** (controller, specified)
  - navcat **pass**. Joint-state rules permit one-tick three-agent rotation and reject a head-on edge swap
  - Detour **pass**. Joint-state rules permit one-tick three-agent rotation and reject a head-on edge swap
- **M04 warehouse aisle scale** (benchmark, specified)
  - navcat **fail**. Native queries with valid assigned endpoints and walked cells 159/384; original Moving AI 4-neighbour coordination with goal residency (done/requested:makespan/sum), path bounds and conflicts independently verified. warehouse-10-20-10-2-1/even 4/4:159/446 8/8:174/742 16/16:174/1581 31/32:181/2836 57/64:194/5744; warehouse-10-20-10-2-1/random 4/4:174/341 8/8:174/489 16/16:174/1112 30/32:174/2384 60/64:174/5427; room-64-64-16/even 4/4:178/497 6/8:178/624 14/16:189/1554 30/32:192/3173 60/64:193/6101; room-64-64-16/random 4/4:97/234 8/8:97/403 15/16:97/727 31/32:169/2234 61/64:169/3933; empty-32-32/even 4/4:29/79 8/8:35/182 16/16:35/337 32/32:40/736 64/64:45/1461; empty-32-32/random 4/4:29/59 8/8:43/177 16/16:43/367 32/32:43/698 64/64:43/1421
  - Detour **fail**. Native queries with valid assigned endpoints and walked cells 159/384; original Moving AI 4-neighbour coordination with goal residency (done/requested:makespan/sum), path bounds and conflicts independently verified. warehouse-10-20-10-2-1/even 4/4:159/446 8/8:174/742 16/16:174/1581 31/32:181/2836 57/64:194/5744; warehouse-10-20-10-2-1/random 4/4:174/341 8/8:174/489 16/16:174/1112 30/32:174/2384 60/64:174/5427; room-64-64-16/even 4/4:178/497 6/8:178/624 14/16:189/1554 30/32:192/3173 60/64:193/6101; room-64-64-16/random 4/4:97/234 8/8:97/403 15/16:97/727 31/32:169/2234 61/64:169/3933; empty-32-32/even 4/4:29/79 8/8:35/182 16/16:35/337 32/32:40/736 64/64:45/1461; empty-32-32/random 4/4:29/59 8/8:43/177 16/16:43/367 32/32:43/698 64/64:43/1421
- **M05 dense antipodal circle and precision** (benchmark, specified)
  - navcat **fail**. 48 native sweeps; completed fraction 0.00–1.00; unsafe sweeps 10; min gap 0.4942 m; max stall 10.73 s; max p95 0.0413 ms/agent
  - Detour **fail**. 48 native sweeps; completed fraction 0.00–1.00; unsafe sweeps 16; min gap 0.5051 m; max stall 5.67 s; max p95 0.0126 ms/agent
- **M06 crossing flows and gate event** (benchmark, adapted)
  - navcat **fail**. Four arms; narrowed true; finished 1/6/3/2; swept contact ticks 171; min gap 0.408 m; wait/arm 42.6/25.9/25.1/31.4 s; backlog 32; post-open progress 6.80 s
  - Detour **fail**. Four arms; narrowed true; finished 5/2/3/3; swept contact ticks 263; min gap 0.359 m; wait/arm 26.6/32.1/31.4/23.3 s; backlog 32; post-open progress 4.27 s
- **GAME-T01 Разбег из неподходящей позы** (integration, adapted)
  - navcat **pass**. 6/6 variants in the original traversal fixture
  - Detour **pass**. 6/6 variants in the original traversal fixture
- **GAME-T02 Пролёт через область цели без посадки** (integration, specified)
  - navcat **pass**. Only descending foot contact completed the jump. Replan started at the measured lower support.
  - Detour **pass**. Only descending foot contact completed the jump. Replan started at the measured lower support.
- **GAME-T03 Выход из приседа вплотную к рву** (integration, adapted)
  - navcat **pass**. 6/6 variants in the original traversal fixture
  - Detour **pass**. 6/6 variants in the original traversal fixture
- **GAME-T04 Касание пусковой платформы по событию** (controller, specified)
  - navcat **pass**. A 10 cm miss did not fire. The matching physical pad fired once even with repeated events.
  - Detour **pass**. A 10 cm miss did not fire. The matching physical pad fired once even with repeated events.
- **GAME-T05 Импульс перескочил промежуточные точки** (controller, specified)
  - navcat **pass**. Physical arrival can consume the second pad past waypoints. It cannot consume a skipped switch or replay the first pad.
  - Detour **pass**. Physical arrival can consume the second pad past waypoints. It cannot consume a skipped switch or replay the first pad.
- **GAME-T06 Боковой сброс и восстановление посадки** (integration, specified)
  - navcat **pass**. Touchdowns and routes around the gap: left/target/right, complete:13/complete:13
  - Detour **pass**. Touchdowns and routes around the gap: left/target/right, complete:13/complete:13

## Результаты 89–110

- **GAME-T07 Ресурс закончился после поиска** (controller, specified)
  - navcat **pass**. Sprint spent the planned stamina. The takeoff guard rejected, waited on the ledge, or consumed exactly one jump.
  - Detour **pass**. Sprint spent the planned stamina. The takeoff guard rejected, waited on the ledge, or consumed exactly one jump.
- **GAME-T08 Перелезание за нужную полку** (integration, adapted)
  - navcat **pass**. 9/9 variants in the original traversal fixture
  - Detour **pass**. 9/9 variants in the original traversal fixture
- **GAME-T09 Зацеп есть, но ставить ноги некуда** (controller, specified)
  - navcat **pass**. The hand pose reached all three profiles. Foot placement corrected onto the narrow flat shelf, then rejected the slope and rear wall.
  - Detour **pass**. The hand pose reached all three profiles. Foot placement corrected onto the narrow flat shelf, then rejected the slope and rear wall.
- **GAME-T10 Перелезание только с вершины прыжка** (controller, specified)
  - navcat **pass**. The low barrier accepted a running grab. The high grab was in range at the apex, outside range two 30 Hz ticks earlier/later.
  - Detour **pass**. The low barrier accepted a running grab. The high grab was in range at the apex, outside range two 30 Hz ticks earlier/later.
- **GAME-T11 Перелезть, проскользить и сразу перепрыгнуть** (controller, specified)
  - navcat **pass**. The low beam delays standing. A late brake preserves standing clearance but leaves too little momentum for the final gap.
  - Detour **pass**. The low beam delays standing. A late brake preserves standing clearance but leaves too little momentum for the final gap.
- **GAME-T12 Боковой контакт со стеной и отскок** (integration, specified)
  - navcat **pass**. Only an airborne oblique contact on a continuous wall reached the deck. With the shortcut rejected, the planner found the walkaround.
  - Detour **pass**. Only an airborne oblique contact on a continuous wall reached the deck. With the shortcut rejected, the planner found the walkaround.
- **GAME-T13 Лестница доступна только с правильной стороны** (integration, adapted)
  - navcat **pass**. 4/4 variants in the original traversal fixture
  - Detour **pass**. 4/4 variants in the original traversal fixture
- **GAME-T14 Физика подхватила нисходящую лестницу раньше цели** (integration, specified)
  - navcat **pass**. Early attachment took over only the matching descending route. A wrong ladder resolved to its own reachable exit.
  - Detour **pass**. Early attachment took over only the matching descending route. A wrong ladder resolved to its own reachable exit.
- **GAME-T15 Верх лестницы ещё не конец перехода** (integration, adapted)
  - navcat **pass**. 4/4 variants in the original traversal fixture
  - Detour **pass**. 4/4 variants in the original traversal fixture
- **GAME-T16 Локальное исключение после повторных промахов** (controller, specified)
  - navcat **pass**. Three measured misses vetoed the link for that bot only. Another bot, a new mesh revision and expired cooldown retained access.
  - Detour **pass**. Three measured misses vetoed the link for that bot only. Another bot, a new mesh revision and expired cooldown retained access.
- **GAME-T17 Посадка соскользнула, попытка потратила время** (controller, specified)
  - navcat **pass**. A forced slip consumed movement time on the original support. A finite retry budget forced the verified side passage.
  - Detour **pass**. A forced slip consumed movement time on the original support. A finite retry budget forced the verified side passage.
- **TALK-T01 Разбег зависит от состояния в точке старта** (integration, adapted)
  - navcat **pass**. 6/6 variants in the original traversal fixture
  - Detour **pass**. 6/6 variants in the original traversal fixture
- **TALK-T02 Та же высота прыжка, разная дальность из-за быстрого падения** (controller, specified)
  - navcat **pass**. The same one-metre apex gave different landing distances. The profile change bypassed the cached connection for the same mesh revision.
  - Detour **pass**. The same one-metre apex gave different landing distances. The profile change bypassed the cached connection for the same mesh revision.
- **TALK-T03 Короткий прыжок с риском против длинного надёжного** (controller, specified)
  - navcat **pass**. Deterministic replay yielded three of five short landings and five of five long landings. Attempts outside takeoff support counted as failures.
  - Detour **pass**. Deterministic replay yielded three of five short landings and five of five long landings. Attempts outside takeoff support counted as failures.
- **TALK-T04 Два корректных прыжка образуют непроходимую цепочку** (integration, adapted)
  - navcat **pass**. 3/3 variants in the original traversal fixture
  - Detour **pass**. 3/3 variants in the original traversal fixture
- **TALK-T05 Ускоритель и двойной прыжок через этаж** (controller, specified)
  - navcat **pass**. Only the boost and one available midair impulse reached the roof near 1.283 seconds. Ground contact restored the spent action.
  - Detour **pass**. Only the boost and one available midair impulse reached the roof near 1.283 seconds. Ground contact restored the spent action.
- **TALK-T06 Генератор 3D-фикстур с доказательством проходимости** (integration, specified)
  - navcat **pass**. The fixed-seed waypoint sequence replayed two grounded launches, including movement back along X. Removing the only middle support broke the first landing and native reachability.
  - Detour **pass**. The fixed-seed waypoint sequence replayed two grounded launches, including movement back along X. Removing the only middle support broke the first landing and native reachability.
- **TALK-T07 Свободная траектория vault без опоры для руки** (integration, adapted)
  - navcat **pass**. 9/9 variants in the original traversal fixture
  - Detour **pass**. 9/9 variants in the original traversal fixture
- **TALK-T08 Тонкая полка между пробами** (controller, specified)
  - navcat **pass**. The swept approach found the first fitting centre across eight shelf phases. Fixed probes missed some valid phases, and narrow supports were rejected.
  - Detour **pass**. The swept approach found the first fitting centre across eight shelf phases. Fixed probes missed some valid phases, and narrow supports were rejected.
- **TALK-T09 Mantle перехватывает уже начатый прыжок** (controller, specified)
  - navcat **pass**. The same reachable hand pose preserved an ascending jump and allowed a requested grab on descent.
  - Detour **pass**. The same reachable hand pose preserved an ascending jump and allowed a requested grab on descent.
- **TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит** (integration, adapted)
  - navcat **pass**. 9/9 variants in the original traversal fixture
  - Detour **pass**. 9/9 variants in the original traversal fixture
- **TALK-T11 Цепочка «вис → вис» без возврата на пол** (integration, adapted)
  - navcat **pass**. 3/3 variants in the original traversal fixture
  - Detour **pass**. 3/3 variants in the original traversal fixture

## Результаты 111–132

- **TALK-T12 Точка входа валидна только вместе с направлением и клипом** (controller, specified)
  - navcat **pass**. Overlapping zones resolved by the valid pose and clip. A 14° correction fit, a 16° correction failed, and turning toward the nearer zone hit the wall.
  - Detour **pass**. Overlapping zones resolved by the valid pose and clip. A 14° correction fit, a 16° correction failed, and turning toward the nearer zone hit the wall.
- **TALK-T13 Автогенерация не раздувает граф и сохраняет необходимые переходы** (controller, specified)
  - navcat **pass**. Twenty-four redundant links were pruned with a cost bound. The gap and conditional-door backup remained necessary and reachable.
  - Detour **pass**. Twenty-four redundant links were pruned with a cost bound. The gap and conditional-door backup remained necessary and reachable.
- **TALK-T14 Падение после vault сбрасывает переносимый импульс** (controller, specified)
  - navcat **pass**. The measured landing drop retained horizontal motion on the shallow vault and reset it on the deep vault, changing the next jump outcome.
  - Detour **pass**. The measured landing drop retained horizontal motion on the shallow vault and reset it on the deep vault, changing the next jump outcome.
- **TALK-T15 Поздняя коррекция прыжка за пределом управляемости** (controller, specified)
  - navcat **pass**. Early observation corrected the target approach. The later observation remained outside the landing interval and landed below without teleportation.
  - Detour **pass**. Early observation corrected the target approach. The later observation remained outside the landing interval and landed below without teleportation.
- **EXEC-T01 Отмена запроса в двух фазах прыжка** (integration, adapted)
  - navcat **pass**. 5/5 variants in the original traversal fixture
  - Detour **pass**. 5/5 variants in the original traversal fixture
- **EXEC-T02 Позднее завершение отменённого перехода** (controller, specified)
  - navcat **pass**. Generation and attempt survive ID reuse and teleport. Terminal outcomes are abort, abort, finish.
  - Detour **pass**. Generation and attempt survive ID reuse and teleport. Terminal outcomes are abort, abort, finish.
- **EXEC-T03 Один источник перемещения и возврат в avoidance** (controller, specified)
  - navcat **pass**. The jump owns motion across 30 ticks, including when the nearby follower steers. Walk resumes with the previous avoidance setting on both exits.
  - Detour **pass**. The jump owns motion across 30 ticks, including when the nearby follower steers. Walk resumes with the previous avoidance setting on both exits.
- **EXEC-T04 Повторный вход из события waypoint** (controller, specified)
  - navcat **pass**. Repeated and reentrant waypoint signals produced one start and one query after the event committed.
  - Detour **pass**. Repeated and reentrant waypoint signals produced one start and one query after the event committed.
- **EXEC-T05 Реверсивный переход и локальные координаты** (planner, specified)
  - navcat **pass**. One rotated bidirectional link reports world endpoints in opposite order on ascending and descending routes.
  - Detour **pass**. One rotated bidirectional link reports world endpoints in opposite order on ascending and descending routes.
- **EXEC-T06 Широкий переход с несколькими точками приземления** (planner, specified)
  - navcat **pass**. Segment transition adapter samples matched lanes, rejects the blocked middle and the full-width closure. Native point links provide the two routes.
  - Detour **pass**. Segment transition adapter samples matched lanes, rejects the blocked middle and the full-width closure. Native point links provide the two routes.
- **EXEC-T07 Встречная очередь на однополосной лестнице** (integration, adapted)
  - navcat **pass**. 4/4 variants in the original traversal fixture
  - Detour **pass**. 4/4 variants in the original traversal fixture
- **EXEC-T08 Лестница свободна, сход занят** (integration, adapted)
  - navcat **pass**. 4/4 variants in the original traversal fixture
  - Detour **pass**. 4/4 variants in the original traversal fixture
- **EXEC-T09 Привязка к движущейся опоре при ожидании** (controller, specified)
  - navcat **pass**. The local foot anchor keeps its one-metre radius for 15 ticks and the replan starts at the rotated world position.
  - Detour **pass**. The local foot anchor keeps its one-metre radius for 15 ticks and the replan starts at the rotated world position.
- **EXEC-T10 Прыжок вдоль стены, ложный контакт пола** (controller, specified)
  - navcat **pass**. A lateral obstruction removed horizontal pressure without changing the ascent, resetting the jump or counting a landing.
  - Detour **pass**. A lateral obstruction removed horizontal pressure without changing the ascent, resetting the jump or counting a landing.
- **EXEC-T11 Касание кромки при посадке** (controller, specified)
  - navcat **pass**. The edge is inside waypoint tolerance and touches the capsule, but only a complete foot contact ends the jump on the upper deck.
  - Detour **pass**. The edge is inside waypoint tolerance and touches the capsule, but only a complete foot contact ends the jump on the upper deck.
- **EXEC-T12 Ложный автоподъём вдоль стены** (controller, specified)
  - navcat **pass**. At 30, 60 and 120 Hz, persistent side contact preserves 5 m of tangential displacement and never starts an autostep.
  - Detour **pass**. At 30, 60 and 120 Hz, persistent side contact preserves 5 m of tangential displacement and never starts an autostep.
- **EXEC-T13 Ступень подходящей высоты с непригодным верхом** (controller, specified)
  - navcat **pass**. Identical step heights. The short top refuses atomically; moving the barrier back admits a supported autostep.
  - Detour **pass**. Identical step heights. The short top refuses atomically; moving the barrier back admits a supported autostep.
- **EXEC-T14 Исчезнувшая посадочная поверхность после отрыва** (integration, adapted)
  - navcat **pass**. 5/5 variants in the original traversal fixture
  - Detour **pass**. 5/5 variants in the original traversal fixture
- **EXEC-T15 Анимация закончилась, корпус не дошёл** (controller, specified)
  - navcat **pass**. Early/late clips cannot settle a mantle before position, facing and support match. A post-grab obstruction returns to safe ground without a snap.
  - Detour **pass**. Early/late clips cannot settle a mantle before position, facing and support match. A post-grab obstruction returns to safe ground without a snap.
- **EXEC-T16 Два близких перехода, обязательная промежуточная опора** (integration, adapted)
  - navcat **pass**. 3/3 variants in the original traversal fixture
  - Detour **pass**. 3/3 variants in the original traversal fixture
- **SDK-T01 Подтверждение перехвата пришло через тик** (integration, adapted)
  - navcat **pass**. 5/5 variants in the original traversal fixture
  - Detour **pass**. 5/5 variants in the original traversal fixture
- **SDK-T02 Запечённая точка посадки ещё без коллайдера** (integration, specified)
  - navcat **pass**. A real pre-baked route exists. Synthetic SDK asset and collider signals independently gate launch; Explorer asset loading is outside this test.
  - Detour **pass**. A real pre-baked route exists. Synthetic SDK asset and collider signals independently gate launch; Explorer asset loading is outside this test.

## Результаты 133–134

- **SDK-T03 Два игрока на посадке без уникальных ID луча** (controller, specified)
  - navcat **pass**. Synthetic ray results use sample position and current sequence: duplicate remote-avatar ID 0 does not release the wrong landing zone.
  - Detour **pass**. Synthetic ray results use sample position and current sequence: duplicate remote-avatar ID 0 does not release the wrong landing zone.
- **SDK-T04 Переход между пространствами координат на поручне** (integration, adapted)
  - navcat **pass**. 3/3 variants in the original traversal fixture
  - Detour **pass**. 3/3 variants in the original traversal fixture

## Аудит каталога наземной навигации SDK7

23 ноября 2026. Сверены два каталога сценариев, три черновика авторов и два обзора движков. Сценарии проверены по манифесту, отчёту Node и коду тестов. Для полного аудита реализации каждого критерия нужна дальнейшая сверка строк, которые раннер по умолчанию помечает `specified`.

Подписанный коммит ae8ac73 test: verify partial routes and stale navigation revisions содержит исправления по результатам аудита. Подпись проверена локально.

## Что подтверждено

- Все 82 наземных сценария, 49 сложных сценариев и 3 варианта представлены в манифесте. Все 48 ID из трёх черновиков присутствуют. Отчёт совпадает с манифестом по 134 уникальным ID, заголовкам и категории. Списки из ранних обзоров дополнительно сверены по темам.
- Node, navcat: 125 pass, 8 fail, 1 unsupported. Node, Detour: 124 pass, 8 fail, 2 unsupported. 65 строк помечены `adapted`; 11 имеют хотя бы один fail или unsupported. Объединение этих наборов составляет 71 строку. Сигнал в 37 строках даёт общий контроллер, поэтому его нельзя использовать для ранжирования движков.
- E16 Полный, частичный и ограниченный запросы. Проверены нативные статусы и безопасный конец частичного коридора у обоих движков. Detour дополнительно различает исчерпание пула и обрезку буфера. Navcat не раскрывает лимит пула.
- GAME-20 Out-of-order result when target changes floor. Поздний ответ на нижнюю цель не заменяет принятый маршрут наверх. После исключения подъёма ответ старой ревизии отвергается даже при совпадающем ID запроса. Используются реальные запросы маршрута и контролируемый порядок доставки.

## Что требуется для полного покрытия

- **Двери и топология.** В GAME-10 Door opening is a traversal action нужен прогон капсулы с запросом открытия, ожиданием подтверждения и сменой на обход при блокировке после выдачи маршрута. В E22 Дверь закрылась за один тик до подхода нужны обновление двух нативных тайлов на ходу, проверка движения при ожидающем обновлении и замер задержки. GAME-14 Batched debris edits across tile seams, GAME-27 Query against repeated updates и GAME-28 Rebuild completion fence проверяют логику публикации на управляемых барьерах. Для полной проверки требуются результаты реальных задач перестройки, интерливинг и ограждение по ревизии.
- **Геометрия и частичные пути.** E10 Вырожденный треугольник на краю требует мутации уже запечённого detail mesh, текущий дефект подаётся на вход bake. E11 Соседние рёбра и ложный переход требует проверки списка порталов и негативного прогона с увеличенным допуском. В GAME-24 Partial route next to a sealed goal нужен исполняемый частичный путь и остановка капсулы перед границей цели. E16 Полный, частичный и ограниченный запросы даёт сырые нативные статусы для этого кейса.
- **Прыжки и лестницы.** Для 21 помеченного `adapted` сложных сценариев в таблице ниже нужно воспроизвести недостающие условия исходных рецептов. В частности для EXEC-T05 Реверсивный переход и локальные координаты нужны события входа и выхода и повторное использование одного ID. Для EXEC-T06 Широкий переход с несколькими точками приземления нужны один переход «сегмент → сегмент», выбор доступных интервалов и замер зазора между движущимися агентами.
- **SDK7 в Explorer.** Нужны фактические задержанные лучи, загрузка GLTF и коллайдера, два сетевых аватара и смена родителя Transform. В SDK-T03 Два игрока на посадке без уникальных ID луча синтетический тест выполняет предусмотренный источником автоматический вариант, для которого парный прогон Explorer остаётся отдельной проверкой.
- **Импортированные карты и независимые оракулы.** Для G03 rooms and deceptively close goals нужна также синтетическая U-ловушка, для G04 deep maze — версия с объёмными стенами и пик очереди поиска, для G05 obstacle density and disconnected islands — явный заблокированный goal и две изолированные области, для G06 organic dungeon regression — сравнение до и после упрощения, для G07 street-junction stress — замер резидентной памяти. В P03 clearance straddles threshold точный геометрический оракул должен отделить недостаток растра от неправильного ответа о проходимости. В P06 static many-query scaling нужны память, GC и контроль кэша, в P07 clutter-speed curves — движение капсулы по фиксированным шагам и раздельные метрики контакта и прибытия.
- **Несоответствия движков.** E15 Полигон с внутренней ссылкой 0 и E23 Очередь препятствий под нагрузкой специфичны для navcat и Detour соответственно. Их успешный нативный прогон подтверждён. Для E14 Цена области при any-angle нужно воспроизвести причину отказа navcat и решить вопрос о доступном вызове Detour. Для E18 Радиус привязки off-mesh на разных этажах Detour по-прежнему проваливает проверку. В M04 warehouse aisle scale, M05 dense antipodal circle and precision и M06 crossing flows and gate event результаты обоих двигателей показывают проблемы движения, включая застревание, контакты и неполное прибытие.
- **Сопоставимость.** Полная матрица есть только для navcat и Detour в Node. Godot и landmass получили отдельный набор простых маршрутов. В Explorer воспроизводились базовые маршруты, 30 вариантов переходов и отдельный crowd-профиль 32/64. Полный прогон по четырём адаптерам, выбор и спавн всех сцен в UI и сравнение в Explorer остаются открыты. Ранний протокол нагрузки 1/20/100 NPC с памятью, p50/p95/p99, перестройкой tiles и invalidation также остаётся открытым.
- **Другие кандидаты.** Polyanya/GT-EHL, LCT и дополнительные grid/MAPF движки относятся к самостоятельным сравнениям алгоритмов из обзоров. Полёт и плавание остаются вне наземного этапа.

## Воспроизведение

`pnpm compare:catalog` из папки сцены пишет `.comparison/catalog-comparison.json` с результатом каждого движка. Fail даёт ненулевой выход после записи отчёта. В этом аудите использованы уже установленные локальные инструменты, поскольку pnpm через Corepack попытался скачать версию менеджера, а DNS к registry.npmjs.org был недоступен.

## Критерии для сверки, записи 1–9 из 71

- **E04 Потолок ровно по высоте агента** (adapted, navcat pass, Detour pass). Три одинаковых коридора, доступная высота в вокселях `H-1`, `H`, `H+1`, плоская геометрия совпадает с границами вокселей. При входном `walkableHeight = H` фильтр отсеивает только первый вариант. Движение капсулы проверяется отдельно с согласованным допуском. Регрессия. **Текущая проверка.** Ground clearance cuts at H−1, H, H+1: unreachable, complete, complete
- **E10 Вырожденный треугольник на краю** (adapted, navcat pass, Detour pass). Отдельно подать корректной detail-сетке треугольник почти нулевой площади и пару почти совпадающих вершин. Сэмплировать y на шве и с небольшим смещением. Конечные числа либо явный отказ. Возвращаемая высота остаётся на ожидаемом этаже, без скачков дальше допуска. Проектный критерий с опорой на fallback Detour. **Текущая проверка.** Three edge queries stay finite and on the authored deck.
- **E11 Соседние рёбра и ложный переход** (adapted, navcat pass, Detour pass). Два параллельных коридора разделены щелью или разными уровнями, легальный переход расположен далеко. Отдельный вариант с увеличенным допуском соединения. Проверить по списку порталов, что валидный путь использует единственный проход между коридорами. При опасной настройке оракул выявляет ложный переход. Адаптация 2D-репорта для 3D. **Текущая проверка.** Parallel corridors connect only through the remote portal.
- **E12 Несовпадение шага сетки bake и runtime** (adapted, navcat pass, Detour pass). Импортировать комнату с узкой дверью через два региона. Поменять `cell_size` runtime, сохранив исходный bake, затем восстановить. Несовпадение диагностируется. После согласования параметров цель за дверью достижима, маршрут пересекает единственный портал. Регрессия конфигурации. **Текущая проверка.** SDK import guard rejects incompatible voxel size using the native tile metadata, then routes through the only door when restored.
- **E13 Третий край в одном вокселе** (adapted, navcat pass, Detour pass). Два региона с корректным общим ребром. Подмешать дубликат кромки или тонкий клин, чьи рёбра квантуются в ту же ячейку. Появляется диагностика конфликтующей геометрии. После удаления дубликата проход снова полон. У невалидного входа отсутствие ложных переходов важнее достижения цели. Регрессия конфигурации. **Текущая проверка.** A third coplanar edge yields a finite valid route or a safe refusal; the clean mesh connects.
- **E14 Цена области при any-angle** (specified, navcat fail, Detour unsupported). Короткая прямая линия проходит через дорогую зону; длинный безопасный обход. Стоимость подбирается так, чтобы оптимум определялся однозначно. При включённом any-angle стоимость снова соответствует цене пересечённых зон. Смена цены на равную базовой переключает выбор на короткий путь. Регрессия. **Текущая проверка.** Navcat — Standard search at 20x: {"directCost":86,"chosenCost":11.501528015004489,"reachesGoal":true,"outside":true}. Any-angle at equal and 20x cost: {"directCost":10,"chosenCost":10.008650232234663,"reachesGoal":false,"outside":false} / {"directCost":86,"chosenCost":86.01598012567891,"reachesGoal":false,"outside":false}. Detour — Pinned Detour JS bindings expose a cost-aware raycast but no sliced any-angle search.
- **E15 Полигон с внутренней ссылкой 0** (specified, navcat pass, Detour unsupported). Минимальный navcat-тайл, стартовый или промежуточный полигон получает числовую ссылку 0. Выполнить raycast, sliced search и smooth path. Ссылка 0 проходит в родительской цепочке и в луче, результаты совпадают с переупорядоченной версией, где ссылки ненулевые. Регрессия, внутренний тест адаптера navcat. **Текущая проверка.** Navcat — Raycast, one-iteration sliced search and smooth path agree before and after re-inserting the node that originally had reference zero. Detour — Reference 0 denotes no polygon in Detour, so the navcat numeric-zero regression does not apply.
- **E18 Радиус привязки off-mesh на разных этажах** (specified, navcat pass, Detour fail). Конец перехода сдвинуть на `r-ε` и `r+ε` от нужной кромки. Вариант с похожей кромкой другого этажа в том же XZ. Валидная точка цепляется к нужному этажу, вне радиуса переход недоступен. Точка другого этажа за вертикальным пределом не может подменить цель. Проектный критерий на основе привязки Detour. **Текущая проверка.** Raw anchor is accepted within horizontal reach, and a nearby upstairs polygon cannot replace the intended floor.
- **E19 Локальное движение у off-mesh** (adapted, navcat pass, Detour pass). Агент на площадке, курсор движения за пропастью, off-mesh путь существует. Сначала выполнить `moveAlongSurface`, затем специальный traversal. Локальный шаг остаётся на исходной площадке. Пересечение происходит после отдельного traversal. Регрессия navcat и проверка разделения в SDK7. **Текущая проверка.** Native local surface movement stops on the launch deck. An authored off-mesh action has a complete route across the gap.

## Критерии для сверки, записи 10–18 из 71

- **E20 Фильтры регионов и off-mesh** (adapted, navcat pass, Detour pass). Три площадки: связь A–B и изолированная C. Проверить обычный режим, исключить C, разрешить только A и B, исключить B. Первые три режима достигают B, последний прекращает путь перед запрещённым регионом. Критерий 3D выведен из 2D-репорта. Закрытие репорта не подтверждает исправление. **Текущая проверка.** The allowed link survives the mask, the excluded link blocks B, and isolated C stays unreachable.
- **E21 Сериализация кэша с переходом** (adapted, navcat pass, Detour pass). Сохранить tiled navmesh и метаданные одностороннего перехода, загрузить в свежий runtime, затем перестроить тайл из-за бокового препятствия. Достижимость и направление одинаковы до выгрузки, после загрузки и обновления. При необходимости SDK7 хранит метаданные переходов отдельно. Проектный критерий из открытого репорта. **Текущая проверка.** Directional link survives export/import and rebuilding geometry beside the link.
- **E22 Дверь закрылась за один тик до подхода** (adapted, navcat pass, Detour pass). Короткий путь через дверь и длинный незаблокированный обход. Дверь перекрывает два тайла. Воспроизвести open → queued close → updated → reopened. В закрытом состоянии капсула не пересекает дверь. После применения обновления маршрут использует обход, после открытия короткий путь возвращается. Записать задержку до применения и число перестроенных тайлов. Проектный критерий на основе примеров динамических препятствий. **Текущая проверка.** Closing changes the active corridor to a longer route; reopening restores the original route.
- **E23 Очередь препятствий под нагрузкой** (specified, navcat unsupported, Detour pass). Разместить 65 компактных препятствий в разных тайлах просторной сетки без `update` между добавлениями. Сравнить с порциями меньшего размера. Выставить запас по `maxObstacles`. В Detour выявляется переполнение очереди, пропущенная операция повторяется после применения накопленных обновлений. Итоговая связность совпадает с последовательным обновлением. Предел 64 документирован для обвязки, тест восстановления относится к SDK7. **Текущая проверка.** Navcat — Navcat has no Detour TileCache obstacle request queue or fixed cap of 64. Detour — Native TileCache rejected the 65th request. After draining and retry, all centres were blocked and a long path matched the 8-request batching control.
- **E25 Выбили агента из коридора** (adapted, navcat pass, Detour pass). Посередине L-образного прохода сдвинуть позицию агента поперёк маршрута и повторить с большим смещением за область локального поиска. Ближний сдвиг чинит corridor в достижимой области. Дальний запускает повторное проецирование или запрос. Ни один из вариантов не пробивает стену и не пропускает обязательный портал. Проектный критерий на основе контракта DetourCrowd. **Текущая проверка.** Recovery from a measured on-surface pose uses the L bend, and a distant displacement needs reprojection.
- **E26 Поворот и разъединение острова** (adapted, navcat pass, Detour pass). Прямоугольная поворотная платформа с навмешем. В первом положении стыкуется с A, после поворота с B, в промежуточном положении между краями зазор больше порога. Учитывается преобразование острова, карта переключает пары связности, старый портал инвалидируется. События прохода соответствуют положению платформы. Проектный критерий на основе API Landmass. **Текущая проверка.** Fresh navmesh topology for 0°, 45°, 90°: 10 → 00 → 01 (expected A–island, neither, B–island)
- **E27 Разрешённые действия конкретного бота** (adapted, navcat pass, Detour pass). На верхнюю площадку ведёт короткий анимационный переход и длинная рампа. Бот с разрешённым переходом и бот без него получают одинаковую цель. Изменить разрешение первого во время движения. Первый сначала использует анимационный переход, второй всегда идёт по рампе. После отзыва разрешения первый перестраивает путь перед началом действия. Проектный критерий. **Текущая проверка.** Revoking the short action capability on the same endpoints selects the alternate link.
- **GAME-04 Independent step and drop thresholds** (adapted, navcat pass, Detour pass). Set max climb to 0.4 m and max drop to 0.8 m. Try isolated ledges of 0.39, 0.41, 0.79 and 0.81 m in both directions. Assert independent up/down reachability at the configured thresholds. **Текущая проверка.** Four authored step/drop heights enforce separate directional thresholds.
- **GAME-06 Slow terrain versus short route** (adapted, navcat pass, Detour pass). Fork into 10 m difficult terrain and 16 m normal terrain. A profile with 0.5× speed on difficult terrain takes the 16 m path. A profile with normal speed takes 10 m. Log geometric length and travel-time estimate separately. **Текущая проверка.** The slow-terrain profile selects the longer route at the higher traversal cost.

## Критерии для сверки, записи 19–27 из 71

- **GAME-07 Budgeted search in a hairpin** (adapted, navcat pass, Detour pass). Start and goal sit 1 m apart across a wall that extends 20 m. A deliberately narrow search envelope yields a bounded/incomplete result and safe movement. Expanded envelope finds the detour. Define the status in the SDK7 adapter. **Текущая проверка.** The cropped search cannot shortcut the hairpin; the full envelope goes around the wall.
- **GAME-08 Clearance preference across two valid lanes** (adapted, navcat pass, Detour pass). Two valid lanes. One runs next to walls for 10 m, the wider lane is 2 m longer. The short route wins with zero proximity cost, the wider route wins above the computed crossover. Both routes remain traversable. **Текущая проверка.** An explicit near-wall cost switches the preferred branch while both routes remain legal.
- **GAME-09 Independently blocked adjacent doors** (adapted, navcat pass, Detour pass). Two actuated doors and a free mid-section lie in one coarse tile. Run all four combinations of door states. Only the relevant branch is blocked and the middle stays reachable. **Текущая проверка.** All four door states keep the middle navigable and affect only the corresponding branch.
- **GAME-10 Door opening is a traversal action** (adapted, navcat pass, Detour pass). Closed unlocked door on short route, open detour. Opener requests interaction and waits for passage. Non-opener detours. Lock it after route selection and assert replanning before entering. **Текущая проверка.** OpenDoor capability permits the actionable link, and a late lock selects the detour.
- **GAME-11 Team-gated connector** (adapted, navcat pass, Detour pass). Give teams A and B the same start/goal and a short gate passable only by its owner. Transfer ownership from A to B without changing geometry. Reachability swaps and pre-change cache entries stay isolated. **Текущая проверка.** Team access switches when ownership changes without changing geometry.
- **GAME-12 Temporary actor versus static blockage** (adapted, navcat pass, Detour pass). One-person stair blocked either by a fixed obstacle or an actor that clears after 1 s. Actor can be waited out within a budget. Fixed obstruction forces alternate route or unreachable. Log wait, replans, and collision count. **Текущая проверка.** Authored stair is reachable with link and unreachable after fixed blockage; transient occupancy waits until release
- **GAME-13 Moving docking bridge** (adapted, navcat pass, Detour pass). Platforms approach and overlap in XZ, then latch. No cross-platform route before latch, then route appears and invalidates on unlatch or transform change. A bot already on the connector resolves to an explicitly safe endpoint. **Текущая проверка.** Separate, overlapping, latched and released states gave false/false/true/false; queued transfer resolves to the original bank
- **GAME-14 Batched debris edits across tile seams** (adapted, navcat pass, Detour pass). Remove a wall and add debris over four tile corners in one batch. Query before, during, and after publication. Assert snapshot consistency, no ghost opening at seams, survival of unaffected routes, and passage restoration after debris removal. **Текущая проверка.** Three of four edits cannot publish a mixed map. All four publish together, and removing the debris restores direct passage.
- **GAME-15 Escaping a newly inaccessible starting point** (adapted, navcat pass, Detour pass). Invalidate a floor region around a bot and preserve one adjacent exit. A→B can escape and B→A cannot enter. Add a second walkable floor underneath to catch incorrect projection during recovery. **Текущая проверка.** One-way escape from an invalidated region does not re-enter it or project onto the floor beneath.

## Критерии для сверки, записи 28–36 из 71

- **GAME-21 Unloaded nav tile and streaming frontier** (adapted, navcat pass, Detour pass). One unloaded tile disconnects two loaded patches. Assert pending/partial at the boundary, success on load, and safe replan on removal mid-route. Treat a missing tile as unknown and distinguish it from a known blocked tile. **Текущая проверка.** A missing native tile exposes a usable partial prefix and pending state. A loaded disconnected tile is blocked, reopening completes, and eviction stops the path again.
- **GAME-22 Hazard cost changes with identical geometry** (adapted, navcat pass, Detour pass). Short lane 8 m, safe detour 12 m. Toggle penalty on short lane between 0 and +6 m-equivalent. Risk-sensitive bot swaps lanes as configured, unaffected profile keeps the short route. Check the mesh revision stays fixed and no replan fires when the cost is unchanged. **Текущая проверка.** Changing only the area cost selects the safe branch for the risk-sensitive profile.
- **GAME-23 Shared target and cache invalidation under load** (adapted, navcat pass, Detour pass). Seed groups of 1, 8, and 32 agents across three floors. Compare stable targets, a target changing floor, and a mid-run portal closure. Record cold/warm p50/p95/p99 latency, queries per tick and stale route count. A separately queued single request must complete within a stated budget. **Текущая проверка.** Navcat — 1/8/32 agents, shared target, changed floor and portal closed; 96 cached searches; cold p95 0.063 ms. Detour — 1/8/32 agents, shared target, changed floor and portal closed; 96 cached searches; cold p95 0.060 ms.
- **GAME-24 Partial route next to a sealed goal** (adapted, navcat pass, Detour pass). On a heightfield place the goal just within a large blocked box. The result has a nonempty safe path ending before the boundary and an explicit partial status. The follower reaches that boundary and never claims goal completion. **Текущая проверка.** No complete route is reported across the sealed gap; the safe reachable endpoint still works.
- **GAME-26 Route around an avoid-only surface** (adapted, navcat pass, Detour pass). On one heightfield add a surface tagged avoid without adding a solid collider, and request a route with avoid excluded. With a detour available the route goes around. Reissue with the area enabled for the same start/goal. **Текущая проверка.** Filtering an avoid tag with no physical collision forces the alternate path.
- **GAME-27 Query against repeated updates** (adapted, navcat pass, Detour pass). Generate 100 seeded boxes on a terrain tile set. Move selected boxes while interleaving a large batch of queries, then settle the scene and query again. Every result uses a single committed topology revision and all settled paths avoid live blockers. Use asynchronous dispatch where supported to cover races. **Текущая проверка.** 300 calls against 100 seeded obstacles and five scheduled revisions, invalid results 0.
- **GAME-28 Rebuild completion fence** (adapted, navcat pass, Detour pass). Hold one affected tile update behind a deterministic barrier. Query via a “required tiles ready” operation before release and again after release. The former remains pending, the latter observes the rebuilt topology. A second query never treats the obsolete tile as ready for the new revision. **Текущая проверка.** A required-revision fence stays pending until the last tile result and then exposes only the updated route.
- **G02 row/axis and diagonal sanity** (adapted, navcat pass, Detour pass). Use published `arena.map` format example S cell `(1,13)`, G cell `(4,12)`. Map cells have upper-left origin. Scene transform `x=col+.5`, `z=row+.5`. Octile reference `2+sqrt(2)`, tolerance 1e-5 for the rounded file value. The mesh run starts and ends in the declared columns and rows and stays inside walkable geometry. Only use the reference value for the matching grid movement model. **Текущая проверка.** Octile baseline and row-to-world transform agree on the published coordinate pair.
- **G03 rooms and deceptively close goals** (adapted, navcat fail, Detour fail). Use `room-32-32-4.map` with its first even scenario file. Select shortest and longest distance deciles in stable file-row order, plus 20 biggest ratios of path length to direct distance. Include generated U-shaped room with a route that initially moves away from G. All curated grid rows match independent Dijkstra and their published costs when movement rules match. Mesh reproduces connectedness and the path exits the U through its opening. Record route stretch and expanded nodes separately. **Текущая проверка.** Navcat — room-32-32-4: grid oracle 40/40, legal paths at default 39/40, default query p95 0.695 ms, full run 84.3 ms Detour — room-32-32-4: grid oracle 40/40, legal paths at default 38/40, expanded limits 38/40, default query p95 0.152 ms, full run 56.0 ms

## Критерии для сверки, записи 37–45 из 71

- **G04 deep maze** (adapted, navcat fail, Detour fail). `maze-32-32-2.map` and `maze-128-128-1.map`, first even file, ten longest rows each. Retain raw cell-square geometry plus a second fixture extruded with solid wall boxes. Every accepted segment stays on the connected walkable component and does not cross walls. Grid/Dijkstra cost agrees. Log longest route, peak open set, waypoints, query latency and build time separately for each size/representation. **Текущая проверка.** Navcat — maze-32-32-2: grid oracle 10/10, legal paths at default 10/10, default query p95 0.213 ms, full run 48.2 ms | maze-128-128-1: grid oracle 10/10, legal paths at default 4/10, default query p95 16.899 ms, full run 826.6 ms Detour — maze-32-32-2: grid oracle 10/10, legal paths at default 6/10, expanded limits 6/10, default query p95 0.188 ms, full run 40.6 ms | maze-128-128-1: grid oracle 10/10, legal paths at default 0/10, expanded limits 10/10, default query p95 0.403 ms, full run 571.2 ms
- **G05 obstacle density and disconnected islands** (adapted, navcat pass, Detour pass). `random-32-32-10.map`, `random-32-32-20.map`, `random-64-64-20.map`. Replay first 32 listed rows per family. Add two synthetic islands and a blocked goal cell to each suite. Loaded rows match reference connectedness. S/G on different islands yields unreachable. A goal inside an obstacle is invalid before query under strict projection; any nearest-point policy must be an explicit variant with snap distance recorded. **Текущая проверка.** Navcat — random-32-32-10: grid oracle 32/32, legal paths at default 32/32, default query p95 0.213 ms, full run 74.6 ms | random-32-32-20: grid oracle 32/32, legal paths at default 32/32, default query p95 0.495 ms, full run 80.6 ms | random-64-64-20: grid oracle 32/32, legal paths at default 32/32, default query p95 2.032 ms, full run 383.2 ms Detour — random-32-32-10: grid oracle 32/32, legal paths at default 32/32, default query p95 0.074 ms, full run 29.4 ms | random-32-32-20: grid oracle 32/32, legal paths at default 32/32, default query p95 0.132 ms, full run 33.3 ms | random-64-64-20: grid oracle 32/32, legal paths at default 29/32, expanded limits 32/32, default query p95 0.376 ms, full run 247.6 ms
- **G06 organic dungeon regression** (adapted, navcat pass, Detour pass). Opt-in `den312d.map`, select ten short and ten long queries from the first even file by distance then row. Run the same geometry with and without boundary simplification. Baseline grid paths match the data reference. Reachability disagreements and corner escapes invalidate simplified geometry. Record stretch, memory and vertices removed. No copied game data in the scene. **Текущая проверка.** Navcat — den312d: grid oracle 20/20, legal paths at default 20/20, default query p95 0.502 ms, full run 166.8 ms Detour — den312d: grid oracle 20/20, legal paths at default 20/20, default query p95 0.177 ms, full run 63.9 ms
- **G07 street-junction stress** (adapted, navcat pass, Detour pass). Opt-in `Berlin_1_256.map`, use the first random file's first 64 query pairs, optionally lift all walkable geometry as ground surfaces. Every loaded query agrees with Dijkstra for connectedness on 2D import. Check path segments against footprints. Record load time, resident memory and p99 query duration. Keep data local until exact redistribution terms are confirmed. **Текущая проверка.** Navcat — Berlin_1_256: grid oracle 64/64, legal paths at default 64/64, default query p95 3.800 ms, full run 3605.8 ms Detour — Berlin_1_256: grid oracle 64/64, legal paths at default 54/64, expanded limits 64/64, default query p95 0.616 ms, full run 2416.1 ms
- **P03 clearance straddles threshold** (adapted, navcat fail, Detour fail). Rectangular room–corridor–room with corridor widths .56 and .64 for an agent with radius .30 and no additional margin. Add one pass with .04 margin each side. Ensure bake error <.01 or use exact offset geometry as preflight. .56 fails, .64 passes without the additional margin, both fail with the margin. On accepted runs, swept disc remains at least .30 from hard boundaries within tolerance. Check source geometry and generated mesh separately to locate any failure. [Local Clearance Triangulations](https://mkallmann.github.io/papers/14-tog-lct.pdf) **Текущая проверка.** Clearance .56/.64 m with and without .04 margin; observed unreachable, unreachable, unreachable, unreachable
- **P04 short expensive vs long cheap surfaces** (adapted, navcat pass, Detour pass). Two legal branches between the same endpoints, costs 6 m×3 and 10 m×1. Use custom area metadata on the short branch, with connectors identical. Then set both area multipliers to 1. G cost difference is 8 weighted metre-units when area tags are on and the chosen route is the 10 m branch. With neutral weights the 6 m branch wins. Confirm actual route uses the intended area IDs. [Guards weighted-grid benchmarks](https://www.sciencedirect.com/science/article/pii/S0957417424005852) **Текущая проверка.** Native area weights switch between short and cheap branches.
- **P06 static many-query scaling** (adapted, navcat pass, Detour pass). On a map with at least 100 distinct valid starts/goals, query 1,000 deterministic pairs with fixed seed. Compare uniform ordered pairs, pairs biased toward 5 goal cells, and 1,000 repeats of one pair. Measure 30 untimed warm-up queries first. Every sampled pair matches reference connectedness and has valid route geometry. Report cold first query, warm p50/p95/p99, peak memory, build/load cost, GC and cache separately. Check for speedups from equal-answer caching independently of general pathfinding. [GT-EHL](https://github.com/goldi1027/GT-EHL), [GPPC](https://pathfinding.ai/projects/gppc/) **Текущая проверка.** Navcat — Open-floor oracle 3000/3000. p50/p95/p99 ms per workload: 0.0030/0.0048/0.0060; 0.0028/0.0047/0.0058; 0.0045/0.0055/0.0133 Detour — Open-floor oracle 3000/3000. p50/p95/p99 ms per workload: 0.0069/0.0081/0.0112; 0.0067/0.0081/0.0112; 0.0071/0.0083/0.0106
- **P07 clutter-speed curves** (adapted, navcat fail, Detour fail). Generate 20 maps per difficulty tier on a 5×5 m floor with 0.25 m box units, varying obstruction fraction across 10/20/30%. Fix seed, S/G and box placement algorithm. Curate maps using the same independently computed clearance threshold for each backend, and retain rejected/unreachable fixtures as separate tests. Reject overlap while turning and assert arrival tolerance .25 m separately from time-to-goal. Report difficulty-stratified completion and success-weighted traversal time normalized against an independent reference route at the agent's max speed. [BARN methodology](https://www.cs.utexas.edu/~xiao/BARN_Challenge/report.pdf) **Текущая проверка.** Navcat — 60 seeded 5 m maps. Arrival, conservative swept clearance and path-time proxy: [{"fraction":0.1,"reachable":19,"arrived":19,"collisions":1,"timeRatio":0.9551979529573792},{"fraction":0.2,"reachable":20,"arrived":20,"collisions":0,"timeRatio":0.9438121949502178},{"fraction":0.3,"reachable":18,"arrived":18,"collisions":0,"timeRatio":0.9058712031868966}] Detour — 60 seeded 5 m maps. Arrival, conservative swept clearance and path-time proxy: [{"fraction":0.1,"reachable":19,"arrived":19,"collisions":1,"timeRatio":0.9551979549703299},{"fraction":0.2,"reachable":20,"arrived":20,"collisions":0,"timeRatio":0.9438122018982833},{"fraction":0.3,"reachable":18,"arrived":18,"collisions":0,"timeRatio":0.9058711971768437}]
- **T01 edge changes under an existing path** (adapted, navcat pass, Detour pass). Ground graph has S–A–G of cost 2 and S–B–G of cost 5. Close A–G while following the prior route, reopen it, then close both incoming edges to G. Compare 100 deterministic toggles with fresh Dijkstra. Requeries from S return costs 2,5,2,unreachable. Agent from its live position never enters the closed link. Separate obstacle update acknowledgment, invalidation, requery latency and recovery time. [D* Lite](https://idm-lab.org/bib/abstracts/papers/aaai02b.pdf) **Текущая проверка.** 200 queries at start and current position matched short, bypass, reopened and unreachable cost classes; prebuilt topology snapshots

## Критерии для сверки, записи 46–54 из 71

- **T05 weights change under load** (adapted, navcat pass, Detour pass). Use the `P04` branches with a repeated golden event stream. Change the short branch multiplier 1→3→1 every 20 advances, once adjacent to the current route and once on a remote disconnected branch. Keep the actual agent position as the next query's start. At branch point, route changes on adjacent updates exactly when oracle cost ordering reverses. At all other positions compare against a fresh shortest-path reference with the same edge weights. Remote isolated updates never change reachability or path cost. Log first path points ready and full query recovery separately. [GPPC dynamic track](https://movingai.com/GPPC/cfp-dynamic.html) **Текущая проверка.** 101 live-position queries matched fresh Dijkstra; isolated weight updates left branch ordering unchanged (controller cost layer)
- **T06 recurring moving obstacle through clutter** (adapted, navcat pass, Detour pass). Start with the same generated maps as `P07`. Add a disc obstacle moving on a specified closed piecewise-linear trajectory every six seconds. Vary its phase `[0,1.5,3,4.5]` s and speed ±25%. Replay identical trajectories per backend. Course geometry stays fixed and trajectories are sampled by simulation time. Sweep all bodies and verify contact-free arrival within .25 m before a declared deadline, else classify obstacle contact, wall contact, stall or timeout. Tiny instances can be checked against time-expanded search; report completion by phase for the larger family. [DynaBARN](https://www.cs.utexas.edu/~xiao/papers/dynabarn.pdf) **Текущая проверка.** Native ground routes, shared wait/swept-contact controller in 60 synthetic layouts. 10%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 20%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean; 30%: 240/240 arrivals, 0 wall exits, 0 timeouts, 2.83 s mean
- **M04 warehouse aisle scale** (specified, navcat fail, Detour fail). `warehouse-10-20-10-2-1.map`, `room-64-64-16.map`, `empty-32-32.map`. For each, use file 1 in both even and random pools, taking first K rows for K=4,8,16,32,64. In a 3D adaptation use thick shelves and target occupancy explicitly. Validate each completed route, pairwise conflicts, and agent assignment. Under matched problem rules any sum of costs is bounded below by individual shortest-distance sum, makespan by maximum. Report success fraction, makespan, sum, and timeouts; independent single-agent feasibility does not guarantee a joint solution. [Moving AI MAPF data](https://movingai.com/benchmarks/mapf/index.html) **Текущая проверка.** Native queries with valid assigned endpoints and walked cells 159/384; original Moving AI 4-neighbour coordination with goal residency (done/requested:makespan/sum), path bounds and conflicts independently verified. warehouse-10-20-10-2-1/even 4/4:159/446 8/8:174/742 16/16:174/1581 31/32:181/2836 57/64:194/5744; warehouse-10-20-10-2-1/random 4/4:174/341 8/8:174/489 16/16:174/1112 30/32:174/2384 60/64:174/5427; room-64-64-16/even 4/4:178/497 6/8:178/624 14/16:189/1554 30/32:192/3173 60/64:193/6101; room-64-64-16/random 4/4:97/234 8/8:97/403 15/16:97/727 31/32:169/2234 61/64:169/3933; empty-32-32/even 4/4:29/79 8/8:35/182 16/16:35/337 32/32:40/736 64/64:45/1461; empty-32-32/random 4/4:29/59 8/8:43/177 16/16:43/367 32/32:43/698 64/64:43/1421
- **M05 dense antipodal circle and precision** (specified, navcat fail, Detour fail). Place K=8,16,32 agents with radius .3 on R=4,8 rings, each heading to the antipode. Run exact symmetry and a deterministic ±.02 m offset. Repeat at dt=1/30 and 1/60 and rotate fixture 30°. Check continuous swept pairwise clearance and final arrival within .25 m. Report stall time, completion rate, minimum gap and p95 update cost per agent. Compare outcome under resolution/rotation and flag coordinate or ordering sensitivity. Treat completion rate as a measured result for symmetry-heavy cases. [ORCA demos](https://gamma-web.iacs.umd.edu/ORCA/) **Текущая проверка.** Navcat — 48 native sweeps; completed fraction 0.00–1.00; unsafe sweeps 10; min gap 0.4942 m; max stall 10.73 s; max p95 0.0220 ms/agent Detour — 48 native sweeps; completed fraction 0.00–1.00; unsafe sweeps 16; min gap 0.5051 m; max stall 5.67 s; max p95 0.0071 ms/agent
- **M06 crossing flows and gate event** (adapted, navcat fail, Detour fail). 4 arms (length 8, width 2), 8 agents per arm, radius .25, heading to opposite arms with staggered release .2 s. Insert obstacle after the first wave to reduce bridge crossing width to .8 m and remove after 10 seconds. Use continuous overlap checks. If the planner reports a finished route, match it to the originally assigned goal. Track approaches completed per arm, per-arm waits, deadlock, backlog, side bias and recovery time. Mark safety separately from progress. [RVO2 source and examples](https://github.com/snape/RVO2) **Текущая проверка.** Navcat — Four arms; narrowed true; finished 1/6/3/2; swept contact ticks 171; min gap 0.408 m; wait/arm 42.6/25.9/25.1/31.4 s; backlog 32; post-open progress 6.80 s Detour — Four arms; narrowed true; finished 5/2/3/3; swept contact ticks 263; min gap 0.359 m; wait/arm 26.6/32.1/31.4/23.3 s; backlog 32; post-open progress 4.27 s
- **GAME-T01 Разбег из неподходящей позы** (adapted, navcat pass, Detour pass). Две площадки и ров по ширине чуть меньше дальности прыжка с разбега. Бот стартует у кромки боком, уже разогнанным в нужную сторону или за углом. Свободный разбег: при боковом старте отойти и выровняться, при подходящей скорости прыгнуть сразу. Перекрытый разбег: обход. Смещение начального положения на ±0,1 м не даёт зациклиться на переступании через точку старта. По реализации. [Quake III `BotTravel_Jump`, точка разбега и фаза отрыва](https://github.com/id-Software/Quake-III-Arena/blob/dbe4ddb10315479fc00086f08e25d968b4b43c49/code/botlib/be_ai_move.c#L1889-L1951) **Текущая проверка.** 6/6 variants in the original traversal fixture
- **GAME-T03 Выход из приседа вплотную к рву** (adapted, navcat pass, Detour pass). Низкая балка заканчивается за полметра до точки отрыва. Профиль требует высоты стойки для прыжка. Проверить перенос балки на один тик перед вставанием. Событие прыжка идёт после успешной смены капсулы и до выхода за кромку. При отсутствии места для стойки — остановка или обход. По реализации. [Valve NextBot `PathFollower::GapJumping`, фактическая стойка и проверка рва под ногами](https://github.com/ValveSoftware/source-sdk-2013/blob/3e957b70b167929f120360115d359d1ecb4c1699/src/game/server/NextBot/Path/NextBotPathFollow.cpp#L1737-L1815) **Текущая проверка.** 6/6 variants in the original traversal fixture
- **GAME-T08 Перелезание за нужную полку** (adapted, navcat pass, Detour pass). У стены две подходящие полки на разных высотах. Ближняя ниже целевой и уводит на тупиковый балкон. Переставить низкую полку и перекрыть верхнюю. Бот выполняет `climb(targetLedgeId)` только к указанной полке. При её блокировке выбирает запасной путь, запрещён самовольный зацеп за низкую. По реализации. [Valve NextBot, проверка высоты запланированного climb и нижней ложной полки](https://github.com/ValveSoftware/source-sdk-2013/blob/3e957b70b167929f120360115d359d1ecb4c1699/src/game/server/NextBot/Path/NextBotPathFollow.cpp#L1504-L1606) **Текущая проверка.** 9/9 variants in the original traversal fixture
- **GAME-T13 Лестница доступна только с правильной стороны** (adapted, navcat pass, Detour pass). Две лестницы на противоположных сторонах стены, низкие бортики у основания. Подойти с передней стороны, боком и с обратной стороны. При старте с обратной стороны пройти вокруг бортика к доступной зоне крепления. Начинать подъём только после подтверждения контакта и ориентации. Привязка по близости не цепляется за лестницу за стеной. По реализации. [Valve NextBot `LadderUpdate`, проверка стороны, нормали и подведение к основанию](https://github.com/ValveSoftware/source-sdk-2013/blob/3e957b70b167929f120360115d359d1ecb4c1699/src/game/server/NextBot/Path/NextBotPathFollow.cpp#L330-L407) **Текущая проверка.** 4/4 variants in the original traversal fixture

## Критерии для сверки, записи 55–63 из 71

- **GAME-T15 Верх лестницы ещё не конец перехода** (adapted, navcat pass, Detour pass). Верх лестницы упирается в балку. Сойти можно сбоку на площадку высотой на 0,1 м ниже верхней перекладины. Один вариант закрывает выход, другой открывает спустя 1 с. Условие завершения включает `detached`, `grounded` и правильную площадку. Достичь координаты верхушки, всё ещё вися на лестнице, недостаточно. По реализации. [Valve NextBot, завершение подъёма после выхода с лестницы](https://github.com/ValveSoftware/source-sdk-2013/blob/3e957b70b167929f120360115d359d1ecb4c1699/src/game/server/NextBot/Path/NextBotPathFollow.cpp#L330-L347) **Текущая проверка.** 4/4 variants in the original traversal fixture
- **TALK-T01 Разбег зависит от состояния в точке старта** (adapted, navcat pass, Detour pass). Две площадки на одной высоте. Отрыв из `x=0`, `g=10`, `vY=4`, время до посадки 0,8 с. Допустимая область центра на приземлении `x∈[2,65;2,95]`. При `vX=3,5` координата 2,8 и переход допустим, при `vX=1` это 0,8 и переход недопустим. Бот без скорости сначала набирает её при наличии разбега или выбирает обход. Сравнить одинаковую позицию с разными скоростями, проверить отсутствие искусственного импульса. [Автор Surfacer, Calculating jump trajectories, раздел про начальную скорость](https://devlog.levi.dev/2021/09/building-platformer-ai-part-3.html), [Path-First Platformer Generation, §3.1](https://dmgregory.github.io/path-first.html) **Текущая проверка.** 6/6 variants in the original traversal fixture
- **TALK-T04 Два корректных прыжка образуют непроходимую цепочку** (adapted, navcat pass, Detour pass). Первый прыжок заканчивается на короткой площадке со скоростью 3,5 м/с, следующий требует старта с нулевой продольной скоростью. До края 0,5 м, максимальное торможение 4 м/с², остановка требует 1,53 м. Проверить запрет цепочки при узкой площадке и разрешение после удлинения запаса до 1,7 м. Отдельные переходы проверяются из допустимых входных состояний. Сборка маршрута сверяет конечное состояние первого действия с входным второго. [Liu et al., Terrain Runner, статья и материалы авторов, §5 Composition](https://www.cs.ubc.ca/~van/papers/2012-TOG-TerrainRunner/index.html), [демо автора](https://www.youtube.com/watch?v=rd03xOukcsw) **Текущая проверка.** 3/3 variants in the original traversal fixture
- **TALK-T07 Свободная траектория vault без опоры для руки** (adapted, navcat pass, Detour pass). Один парапет и одна зона приземления. Варьировать независимо наличие поручня в зоне контакта ладони, объём для прохождения корпуса и доступную ширину опоры после перелезания. Из восьми сочетаний валиден только экземпляр с тремя выполненными условиями. При исчезновении одной панели поручня генератор пересматривает затронутые кандидаты, а действительный свободный прыжок может оставаться отдельным ребром. [Ben Sunshine-Hill, Automatic Traversal Analysis, GDC 2014](https://gdcvault.com/play/1020571), [авторские слайды Havok, Traversal Analysis](https://www.havok.com/wp-content/uploads/2026/03/bensgdc26presentation.pdf?download=true) **Текущая проверка.** 9/9 variants in the original traversal fixture
- **TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит** (adapted, navcat pass, Detour pass). За стеной есть полноценная поверхность, видимая через отверстие высотой 1,2 м. Ширина окна 1 м, высота NPC 1,8 м и радиус 0,25 м. Во втором варианте отверстие 2 м, остальное совпадает, безопасный коридор от входа до опоры открыт. Узкий зонд обнаруживает обе цели, swept-капсула запрещает переход только в первом случае. Проверяется отсутствие рывка/телепорта к опоре соседней комнаты. Это адаптация настоящей ошибки из доклада. [Joel Nilsson, Obstacle Traversal in the Organic World of Pandora, слайд 71](https://media.gdcvault.com/gdc2024/Slides/GDC%2Bslide%2Bpresentations/GDC_Joel_Nilsson_Obstacle_Traversal.pdf#page=71), [запись доклада](https://gdcvault.com/play/1034304/Obstacle-Traversal-in-the-Organic) **Текущая проверка.** 9/9 variants in the original traversal fixture
- **TALK-T11 Цепочка «вис → вис» без возврата на пол** (adapted, navcat pass, Detour pass). Между стартом и выходом две точки захвата на разных стенах над шахтой. Отметить `floor A → hang 1 → hang 2 → floor B`, обе точки захвата вне ходового меша. С отключённым средним переходом прямой маршрут исчезает, с включённым бот проходит, не объявляя себя grounded в промежуточных состояниях. Подложенный этаж с теми же XZ не подменяет захват и не превращает его в шаг. [Goksu Ugur, Preparing AI Systems for God of War Ragnarök, Context Actions и direct transitions](https://media.gdcvault.com/gdc2023/Slides/PreparingForRagnarokWithNotes.pdf) **Текущая проверка.** 3/3 variants in the original traversal fixture
- **EXEC-T01 Отмена запроса в двух фазах прыжка** (adapted, navcat pass, Detour pass). Два острова с коротким прыжком и обходом. HTN меняет цель за тик до отрыва либо в верхней точке дуги. До отрыва бот остаётся на первом острове. После отрыва контроллер доводит движение до физически допустимого контакта и запускает новый поиск со своей реальной позиции. Сброс пути сам по себе не засчитывает переход и не переносит бота на соседний остров. **Текущая проверка.** 5/5 variants in the original traversal fixture
- **EXEC-T05 Реверсивный переход и локальные координаты** (adapted, navcat pass, Detour pass). Одна наклонная приставная лестница в повёрнутом и сдвинутом родителе. Бот использует один и тот же ID линка вверх и вниз. Траектория входа расположена возле обратного конца в XZ. Событие каждый раз отдаёт фактические entry/exit в мировых координатах. Подъём и спуск имеют симметричные концы в обратном порядке. Состояние, запомненное после подъёма, не блокирует спуск. **Текущая проверка.** One rotated bidirectional link reports world endpoints in opposite order on ascending and descending routes.
- **EXEC-T06 Широкий переход с несколькими точками приземления** (adapted, navcat pass, Detour pass). Две параллельные кромки по 4 м. На ближней стороне два агента с разных краёв, на дальней стороне временный блок в центре. Геометрия оставляет два доступных боковых интервала. Оба маршрута пересекают один переход, но в разных боковых интервалах. Вход и выход линейно согласованы по доле длины сегментов. После блокировки целой дальней кромки переход недоступен целиком. Записывать использование полос и минимальный зазор между капсулами. **Текущая проверка.** Segment transition adapter samples matched lanes, rejects the blocked middle and the full-width closure. Native point links provide the two routes.

## Критерии для сверки, записи 64–71 из 71

- **EXEC-T07 Встречная очередь на однополосной лестнице** (adapted, navcat pass, Detour pass). Два агента с каждой стороны одной лестницы с местами ожидания. Сначала одновременные запросы, затем отмена резерва одного бота до входа. Порядок обновления массива агентов перевернуть. Проходимость для одиночного агента не меняется. Среди конкурирующих маршрутов в объёме лестницы одновременно ≤1 капсулы, ожидающие не заступают на площадку выхода. Отменённый резерв недоступен старому владельцу. Для выбранного FIFO стабильный победитель при равном тике и конечное время ожидания при конечной очереди. **Текущая проверка.** 4/4 variants in the original traversal fixture
- **EXEC-T08 Лестница свободна, сход занят** (adapted, navcat pass, Detour pass). Один бот поднимается. Перед верхним сходом движущийся ящик закрывает горизонтальный выход на 800 мс, при этом ось лестницы свободна. В контрольном варианте закрывает до таймаута. Бот удерживает допустимую позицию на оси лестницы и оставляет следующее звено маршрута заблокированным. Возобновляет ход только после проверки свободного объёма капсулы. По таймауту выполняет безопасный спуск и освобождает ресурс после выхода из его объёма. **Текущая проверка.** 4/4 variants in the original traversal fixture
- **EXEC-T14 Исчезнувшая посадочная поверхность после отрыва** (adapted, navcat pass, Detour pass). Над нижним полом выдвижная панель — единственный выход прыжка. Убрать панель после отрыва, пока путь формально указывает на прежний тайл. Ссылка на панель не подтверждает посадку. Бот остаётся физически в воздухе до контакта с нижним полом, завершение помечается отказом и перепланирует от фактической опоры. Зависимость снимается после выхода из объёма. **Текущая проверка.** 5/5 variants in the original traversal fixture
- **EXEC-T16 Два близких перехода, обязательная промежуточная опора** (adapted, navcat pass, Detour pass). Два прыжка связаны площадкой. Первая точка выхода и вторая точка старта расположены ближе выбранного общего `path_desired_distance`. Выполнить при шагах 1/30 и 1/60 с. Строгий порядок: первый старт → посадка на площадку → второй старт → посадка. Вторая попытка никогда не начинается в воздухе из-за допуска для обычных waypoint. Двойное продвижение индекса за один тик выявляется отдельно. **Текущая проверка.** 3/3 variants in the original traversal fixture
- **SDK-T01 Подтверждение перехвата пришло через тик** (adapted, navcat pass, Detour pass). В конце перелезания запросить луч проверки верхней площадки. Между отправкой и ответом опустить площадку, поднять её обратно, повторно запросить луч для другой точки. Инъекция задержки в тестовый адаптер. Ответ связан с номером пробы, фазой перехода и ревизией препятствий. Успех старой пробы не разрешает приземление. Контроллер остаётся на устойчивой точке или переходит к явно заданному восстановлению, пока новая проба не подтвердит поддержку. `GAME-20` проверял задержку целого маршрута, здесь меняется физический оракул прямо на переходе. [Результат raycast на следующем тике](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting#raycasts-via-a-system) **Текущая проверка.** 5/5 variants in the original traversal fixture
- **SDK-T02 Запечённая точка посадки ещё без коллайдера** (adapted, navcat pass, Detour pass). Площадка для прыжка есть в навмеше заранее. Модель подгружается позже, в вариантах успешно, с ошибкой и с декоративной моделью без коллайдера. Старт и обход из примитивов доступны сразу. Пока платформа не подтвердила наличие коллайдера и подходящую высоту, бот выбирает обход или ждёт на старте. После подтверждения прыжок доступен. Режим загрузки модели сам по себе не засчитывает опору. Это барьер готовности рендера/коллизии, поверх уже загруженного тайла навмеша. [Состояние загрузки и коллайдеры модели](https://docs.decentraland.org/creator/scenes-sdk7/3d-content-essentials/shape-components#loading-state) **Текущая проверка.** A real pre-baked route exists. Synthetic SDK asset and collider signals independently gate launch; Explorer asset loading is outside this test.
- **SDK-T03 Два игрока на посадке без уникальных ID луча** (adapted, navcat pass, Detour pass). Две безопасные площадки на одном этаже. У каждой стоит удалённый аватар. Обе проверки дают попадания с `entityId=0`. Один аватар покидает площадку перед отрывом. Подменить две позиции синтетическими хитами для автоматического теста. Занятость вычисляется для каждой посадочной зоны по позициям и актуальным пробам. Освобождение A не разблокирует занятую B, бот может выбрать A. Маска только геометрии пропускает аватаров. Вариант для Explorer с поддержкой `CL_PLAYER`. [Маски аватаров и идентификатор удалённого игрока](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting#collide-with-the-player) **Текущая проверка.** Synthetic ray results use sample position and current sequence: duplicate remote-avatar ID 0 does not release the wrong landing zone.
- **SDK-T04 Переход между пространствами координат на поручне** (adapted, navcat pass, Detour pass). Бот держится за выступ на поворотной платформе с дочерним визуалом. Повернуть платформу на 90° относительно смещённого центра. На следующем тике отцепить бота и вернуть ему корневого родителя сцены, сохранив цель уступа. В момент смены родителя мировое положение капсулы и ориентация непрерывны с точностью 2 см и 1°. Контактная точка следует за платформой до отпускания, затем перестаёт наследовать движение. Проверка локальной и мировой позы отдельно от связи островов `E26`. [Родительские `Transform`](https://docs.decentraland.org/creator/scenes-sdk7/architecture/entities-components#nested-entities) **Текущая проверка.** 3/3 variants in the original traversal fixture

## Повторный прогон 23 ноября 2026

Коммит ae8ac73 test: verify partial routes and stale navigation revisions.

- Базовая сцена. У navcat, Detour, Godot и landmass 6/6 маршрутов. Во встречной группе navcat, Detour и Godot довели 6/6 без пересечений, landmass 0/6 без пересечений.
- Полная матрица Node. Navcat 125 pass, 8 fail, 1 unsupported. Detour 124 pass, 8 fail, 2 unsupported. Оба теста, уточнённые в последнем коммите, проходят на обоих движках.
- Переходы Node. 90/90 вариантов с эталонным подходом, navcat и Detour. 12/12 проверок нативных ссылок. Вердикты и число тиков совпали с сохранённым прогоном Explorer.
- Нагрузка Node. Все 24 исхода по прибытиям, пересечениям и остальным контрольным метрикам совпали с сохранённым результатом Explorer. При 64 ботах и открытой двери Detour довёл 54, navcat 25. При закрытии двери Detour 48, navcat 39, при этом Detour дал 414 тиков наложения капсул против 166 у navcat. Среднее время шага с чтением позиций, медиана трёх прогонов, для закрывающейся двери 0.71 мс у Detour и 2.10 мс у navcat.
- Desktop Explorer. Оба SDK7-превью собраны и прошли проверку типов. Новый локальный запуск клиента упал до выполнения сцены с NullReferenceException в SkyboxToCubemapRendererFeature.Create. Повтор на свободных портах с D3D12 и попытка на v0.198.0-alpha дали тот же сбой. Свежий результат Explorer не получен. Файлы Player.log сохранены отдельно от предыдущих отчётов.

Полный сопоставимый прогон четырёх движков по исследовательскому каталогу остаётся открытым.

## Свежий прогон Desktop Explorer 23 ноября 2026

Локальные превью SDK 7.30.1 успешно запустились в обычном окне штатного Explorer. Ошибка SkyboxToCubemapRendererFeature.Create, наблюдавшаяся при скрытом запуске, не повторилась.

- 90/90 вариантов переходов, по 30 для эталона, navcat и Detour. 12/12 нативных проверок ссылок. Вердикты и число тиков по всем вариантам совпали с Node.
- Все 24 замера нагрузки завершились. Контрольные показатели в 24 из 24 замеров совпали с Node. Среднее измерялось по пачкам шагов с чтением позиций. Ниже медиана трёх повторов. Часы клиента — Date.now.

| Движок | Боты | Дверь | Прибыло | Тики наложения | мс на шаг |
| --- | ---: | --- | ---: | ---: | ---: |
| detour | 32 | closes | 31 | 105 | 0.155 |
| detour | 32 | open | 29 | 62 | 0.156 |
| detour | 64 | closes | 48 | 414 | 0.428 |
| detour | 64 | open | 54 | 243 | 0.353 |
| navcat | 32 | closes | 29 | 14 | 0.416 |
| navcat | 32 | open | 26 | 31 | 0.498 |
| navcat | 64 | closes | 39 | 166 | 1.474 |
| navcat | 64 | open | 25 | 297 | 1.792 |

Отчёты сохранены локально в .comparison/traversal-compare-explorer-retry.json и .comparison/crowd-load-explorer-retry.json.

## Ревью качества и полноты переноса

Проверена ветка feat/sdk7-navmesh-port на коммите ae8ac73 test: verify partial routes and stale navigation revisions. Состояние задачи открыто. Последний прогон Explorer подтвердил 30 вариантов с каждым из трёх подходов, 12 проверок нативных ссылок и 24 замера толпы. Шесть фикстур переходов ссылаются на 17 уникальных записей каталога. Индекс Node содержит все 134 записи, 65 помечены adapted. Ревью нашло недостающие обязательные проверки также среди specified.

### Качество тестов

- [P1] Обязательная привязка критерия к варианту. scripts/compare-catalog.ts:28–38 приписывает каждый запуск всем ID семейства. Удаление варианта moving-beam оставляет GAME-T03 Выход из приседа вплотную к рву с pass, хотя проверка смещения балки исчезает. Зафиксировать набор обязательных вариантов для каждой записи и проверять потерю варианта.
- [P1] Опора по всему сегменту базового маршрута. scripts/compare.ts:82–104 проверяет концы и пересечение нужной стороны на высоте 1,5 м. Путь [12.4,0,2.6] → [12.4,3,6.6] → [8,3,11.5] проходит это условие при gate-open, хотя часть пути висит в воздухе. Добавить отрицательный контроль, независимую проверку опоры и зазора до записи реплея.
- [P2] Приёмка требует строгого результата. scripts/compare-catalog.ts:79 возвращает успех для missing при отсутствии fail. scripts/compare.ts:147–151 отклоняет неверный вердикт только при экспорте реплея. Проверять пропуск обязательного сценария и отсутствие обязательного входа после записи отчёта. Обоснованную неприменимость конкретного механизма у движка фиксировать отдельно.

### Полнота сценариев

- [P1] E05 Размер агента выбирает маршрут пропускает unreachable у крупного бота. tools/catalog/ground.ts:137–145. Проверить прибытие через широкий обход и допустимый зазор капсулы. Для E06 Пороги шага и наклона также сделать обязательным результат нетривиальной разрешённой ступеньки.
- [P1] GAME-17 Elevator boarding window проверяет последовательность событий расписания. tools/catalog/time-crowd.ts:338–362. Нужны кабина, физическое движение и отрицательный контроль входа в пустую шахту.
- [P1] E22 Дверь закрылась за один тик до подхода проверяет запечённые состояния. tools/catalog/topology.ts:83. Нужны постановка обновления в очередь во время движения, обновление двух тайлов, замер задержки и sweep через дверной проём. GAME-10 Door opening is a traversal action требует запроса, ожидания подтверждения и перепланирования при поздней блокировке.
- [P1] Общая матрица на четырёх адаптерах для сопоставимых функций и ключевые воспроизведения SDK7 остаются открытыми. scripts/compare-catalog.ts:16. Прогоны переходов в Explorer используют общие TypeScript-контроллеры. Проверки загрузки модели и коллайдера, задержанных raycast и смены родителя требуют фактических событий SDK7 в Explorer.

Перед закрытием сверить исходные критерии с обязательными вариантами и оракулами, включая specified. Достоверный fail движка считать результатом сравнения. Синтетические фикстуры — собственные примитивы, входы Moving AI остаются локальными и исключены из деплоя. Ревью выполнено по коду и сохранённым отчётам.

## Итоги реализации и приёмки

Подписанный локальный коммит 92962e8 test: strengthen SDK7 navigation scenario coverage. Scope — полнота сценариев, оракулы и воспроизведение ключевых кейсов на navcat, Detour и в Explorer. Общая матрица четырёх движков ведётся отдельно.

- Типизация, сборка сцены и 56 Vitest прошли. В базовом Node-сценарии у обоих движков 6/6.
- Node, 134 уникальных записи, 0 пропусков. Navcat 124 pass, 9 fail, 1 unsupported. Detour 122 pass, 9 fail, 3 unsupported. Меток adapted стало 28 вместо 65. Три метки дополнены нативным подтверждением SDK7.
- Desktop Explorer, SDK 7.30.1. Прошли 108/108 запусков переходов, 12/12 нативных проверок ссылок и 7/7 отдельных сценариев. Пробы GLTF подтвердили ожидание фактического коллайдера при существующем маршруте и разное поведение при декоре и ошибке загрузки.
- Привязка к обязательным вариантам больше не допускает ложный PASS при удалении варианта. Независимая проверка сегментов отвергает маршруты без опоры. Пропуск обязательного входа возвращает missing и завершает приёмочный прогон ненулевым кодом.
- SDK-T03 Два игрока на посадке без уникальных ID луча проходит с синтетическими ответами. В свежем прогоне два тестовых гостя вошли в локальную ws-room, штатный Explorer туда не присоединился. Для живой проверки нужна realm с совместимым мультиплеером.

### Результаты с подтверждённым FAIL движка
- E14 Цена области при any-angle. Navcat fail, Detour unsupported.
- E18 Радиус привязки off-mesh на разных этажах. Navcat pass, Detour fail.
- GAME-06 Slow terrain versus short route. Navcat fail, Detour fail.
- G03 rooms and deceptively close goals. Navcat fail, Detour fail.
- G04 deep maze. Navcat fail, Detour fail.
- P07 clutter-speed curves. Navcat fail, Detour fail.
- T06 recurring moving obstacle through clutter. Navcat fail, Detour fail.
- M04 warehouse aisle scale. Navcat fail, Detour fail.
- M05 dense antipodal circle and precision. Navcat fail, Detour fail.
- M06 crossing flows and gate event. Navcat fail, Detour fail.

В P07 clutter-speed curves и T06 recurring moving obstacle through clutter оба движка заявили ложную достижимость на одной из 60 общих карт. В GAME-06 Slow terrain versus short route оба выбрали маршрут за 20 с при обходе примерно за 15,93 с. Это результаты сравнения. Список недостающих проверок сохранён ниже.

Локальные отчёты .comparison/catalog-comparison.json, .comparison/sdk-integration-acceptance.json и .comparison/traversal-compare-acceptance.json.

## Остаток по наземным сценариям

- E11 Соседние рёбра и ложный переход. Искусственный ложный портал отклоняется. Нет прогона с завышенным нативным допуском склейки.
- GAME-07 Budgeted search in a hairpin. Нужны реальный лимит поиска и признак частичного результата в длинной шпильке. Сейчас ограничение воспроизводит обрезанное окно.
- GAME-08 Clearance preference across two valid lanes. Нужны нативная стоимость всей ходовой поверхности и независимый замер зазора для двух допустимых коридоров.
- GAME-09 Independently blocked adjacent doors. Четыре комбинации рёбер есть. Требуется исполнение у двух независимо меняющихся физических дверей.
- GAME-14 Batched debris edits across tile seams. Атомарная публикация готовой нативной тайловой карты проверена. Остались отдельные работы по перестройке четырёх тайлов.
- GAME-15 Escaping a newly inaccessible starting point. Остались инвалидизация занятого полигона и физический выход агента с изменившейся позиции.
- GAME-23 Shared target and cache invalidation under load. Кэш проверен при общей цели, смене этажа и закрытии портала. Остались порядок очереди и метрики восстановления под нагрузкой.
- GAME-27 Query against repeated updates. 300 запросов/backend проверяют согласованность нативных снимков. Требуется пересечение во времени задач нативной перестройки и запросов.
- GAME-28 Rebuild completion fence. Устаревший кандидат отбрасывается. Осталась синхронизация отдельных асинхронных результатов тайлов.
- G03 rooms and deceptively close goals. Есть импорт и U-ловушка. Нужны нативные счётчики расширения поиска.
- G04 deep maze. Есть плоские и объёмные варианты. Нужен пик нативной очереди поиска.
- P04 short expensive vs long cheap surfaces. Тест сравнивает рёбра. Нужны взвешенные поверхности, порог переключения и независимая проверка стоимости после сглаживания.
- M06 crossing flows and gate event. Толпа переключает готовую карту. Осталась нативная перестройка во время непрерывного движения.

## Остаток и подтверждения по сложным переходам

- GAME-T01 Разбег из неподходящей позы. Проверить смещение старта ±0,1 м и отсутствие зацикливания у точки отрыва.
- GAME-T08 Перелезание за нужную полку. Уточнить перенос нижней полки и блокировку верхней с выбором запасного маршрута.
- GAME-T13 Лестница доступна только с правильной стороны. Нужны противоположные лестницы, подход вокруг бортика и подтверждение направления контакта.
- TALK-T07 Свободная траектория vault без опоры для руки. Есть восемь сочетаний. Остались снятие панели, пересчёт затронутого ребра и сохранение независимого прыжка.
- TALK-T10 Поисковый зонд видит скрытую комнату, капсула не проходит. Нужны точные размеры двух окон и общий пробный луч, независимый от swept-проверки.
- TALK-T11 Цепочка «вис → вис» без возврата на пол. Захваты есть в исполнителе. Нативное ребро агрегирует цепочку. Осталась модель промежуточных узлов.
- EXEC-T01 Отмена запроса в двух фазах прыжка. Нужен контроль нового маршрута с фактической точки контакта, включая доступный обход.
- EXEC-T07 Встречная очередь на однополосной лестнице. Остались обратный порядок обновления агентов и отдельный контроль стабильности FIFO.
- EXEC-T08 Лестница свободна, сход занят. Остался вариант препятствия на 800 мс и проверка полного объёма капсулы при возобновлении.
- EXEC-T14 Исчезнувшая посадочная поверхность после отрыва. Связать снятие зависимости off-mesh и перепланирование с фактической опорой после падения.
- SDK-T01 Подтверждение перехвата пришло через тик. Дополнен Explorer. Отброшены два поздних нативных ответа, затем принят результат для новой точки.
- SDK-T02 Запечённая точка посадки ещё без коллайдера. Дополнен Explorer. Нативный маршрут прыжка готов заранее, до реального коллайдера бот ждёт. Декор и отсутствующая модель остаются заблокированными.
- SDK-T03 Два игрока на посадке без уникальных ID луча. Node проходит с одинаковыми ID. Для живого варианта нужна комната, поддерживаемая Explorer.
- SDK-T04 Переход между пространствами координат на поручне. Дополнен Explorer. Коллайдеры следуют за опорой до смены родителя и сохраняют позу после.

## Проверка двух удалённых аватаров на площадках в Explorer

25 ноября 2026. Попытка живой проверки `SDK-T03 Два игрока на посадке без уникальных ID луча`. Запущены три процесса Desktop Explorer `v0.199.0-alpha-main` с `--multi-instance`, один локальный SDK7 preview и отдельный LiveKit на loopback. Финального результата кейса нет.

## Наблюдения

- Правый клиент загрузил участок `95,-11`. Локальный gatekeeper выдал ему токен, LiveKit зарегистрировал активного участника комнаты.
- В левом клиенте вход как гость дошёл до ThirdWeb. Затем Explorer записал `TimeoutException: Self profile request timed out after 10s`.
- Наблюдатель остался на экране авторизации, затем завершился с кодом 0. Раннер штатно закрыл оставшиеся свои окна и локальные сервисы. Владелец видел, как callback входа открывал другой Explorer.

`--multi-instance` разрешает отдельные процессы Unity Explorer. Исходник `RealUserInAppInitializationFlow` разрешает `--skip-auth-screen` для действующего кэша идентификации и снова показывает вход при отсутствии действительной сессии. Launcher отдельно обрабатывает `--open-deeplink-in-new-instance`. Параметры запуска нескольких окон сами по себе не дают трём окнам три успешно вошедшие сессии.

## Условия завершения

Кейс запускает код и нативные `CL_PLAYER`-лучи только в наблюдателе. Два других участника могут быть на обычном совместимом Explorer. Наблюдатель должен видеть их как разных удалённых аватаров в одном realm и одной комнате. Наблюдателю нужен целевой клиент с поддержкой `CL_PLAYER` и тестовая сцена. Для гостей с других компьютеров нужен общий адрес, достижимый ими и наблюдателем.

В меню сцены есть **Traversal tests → Remote landing pads**. Имена спавнов `landing-left`, `landing-right` и `landing-clear` доступны через `/goto-local`. Локальный runner `pnpm probe:prepare --sdk-avatars` использует тот же сценарий. Сначала два аватара занимают разные площадки. После сигнала наблюдателя левый аватар уходит, правый остаётся. Ожидаются два нативных попадания с `entityId=0`, отсутствие аватаров в луче с маской только геометрии и выбор именно освободившейся левой площадки. Синтетический вариант в Node уже даёт pass, живой остаётся открытым.

Артефакты запуска `.comparison/sdk-integration-avatar-live-*-player.log`. [SDK7 raycast и аватары](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting#collide-with-the-player)

## Попытка на .zone

Открытый PR #133 feat: add SDK7 ground navigation comparison scene — https://github.com/decentraland/sdk7-test-scenes/pull/133

Коммит 67b028c test: add one-guest avatar raycast smoke добавил отдельную проверку нативными лучами с одним гостем. CI опубликовал обновление, сборка и 68 тестов прошли. Наблюдатель вошёл в `sdk7testscenes.dcl.eth` на участок `95,-11), открыл **Remote landing pads** и запустил наблюдение через MCP. Владелец сообщил о сбое при попытке второго входа на .zone через Unity Editor. По его указанию прогон остановлен. У проверки одного гостя и полноценного кейса с двумя гостями живых вердиктов нет. [Успешный deploy](https://github.com/decentraland/sdk7-test-scenes/actions/runs/45621066069/job/139229167438)
