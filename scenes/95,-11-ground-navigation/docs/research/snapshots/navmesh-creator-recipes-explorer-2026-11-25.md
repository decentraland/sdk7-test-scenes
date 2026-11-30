# Приёмка 28 рецептов в локальном Desktop Explorer

25 ноября 2026. Локальное превью SDK 7.30.1 использует тот же реестр групп и функции запуска, что основное меню. Список 28 live-рецептов сверяется с индексом. Симуляции запускают исходные варианты меню в ускоренном режиме. Источник результата — лог SDK7 через Explorer MCP.

- 26 из 28 прошли. У `RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall` два pointer-луча пропустили видимые панели. Физическая стена попала в правильный луч. Экспорт асимметричной GLB-панели отражал Z. В проверенной геометрии зеркальной рампы тот же импорт Explorer отражает X. Исправлены экспорт и чтение GLB, ассет пересоздан. Фокусный Node-кейс проходит на обоих движках. Повторное подтверждение в Explorer требуется.
- `RECIPE-SCENE-RESUME Resume after fullscreen UI` дошёл до ожидания карты и завершился тайм-аутом. Проверяем временное скрытие той же сцены, ожидание бота и перепланирование после возврата. `/goto-local` переводит игрока к участку или spawn point, что проверяет позицию или загрузку. `openExplorerUiAndWait({ ui: ExplorerUi.EU_MAP })` из текущего SDK может запросить открытие и дождаться закрытия. Подготовлен флаг `--open-map` для локального приёмочного превью. Подтверждение полного перехода требует закрытия карты в Explorer.
- `RECIPE-EXPLORER-REPLAY Record an Explorer navigation replay` сохранил две реальные пробы луча. CLI replay принял bridge, отбросил устаревший underpass, сделал один запрос пути и пришёл в точку [8, 3.05, 11.5].
- Глобальные папки Codex и рабочий репозиторий содержат локальные `dcl-gdd` и `dcl-prototype`. Официальные `sdk-scenes`, `unity-explorer-mcp` и `add-3d-models` в проверенных путях отсутствуют. [Официальный набор](https://github.com/decentraland/sdk-skills)

## Результаты Explorer

| Кейс | Вариант меню | Вердикт |
| --- | --- | --- |

| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | L-shaped parcel bounds | pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | GLB collision masks | fail |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | Click destination on stacked floors | pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | Mirrored GLB ramp | pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | Named patrol markers | pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | Locomotion drives in-place animation | pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | Record an Explorer navigation replay | pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | Navmesh ray on two floors | pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | Door sweeps the waiting point | pass |
| RECIPE-CROUCH Switch NPC height for a low passage | Stand, crouch, stand | pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | Two turns in one long frame | pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | Intercept a patrol upstairs | pass |
| RECIPE-CONCEALED Choose a route with continuous cover | Find a route with cover | pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | Reversible conveyor | pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | Turn a long robot at a station | pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | Patrol on one floor | pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | Area and portal crossings | pass |
| RECIPE-SPILL Apply a spill to one floor only | Spill on the lower floor | pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | Coincident off-mesh actions | pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | Keep the intermediate landing | pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | Portal or wall by NPC | pass |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | Prune islands from two spawns | pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | Crowd velocity override | pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | Crowd access policies | pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | Recover from a failed import | pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | Bound tile streaming | pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | Schedule urgent replans | pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | Resume after fullscreen UI | fail |
