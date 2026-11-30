# Публикация Ground Navigation Lab на .zone

25 ноября 2026. Открытый PR #133 feat: add SDK7 ground navigation comparison scene — https://github.com/decentraland/sdk7-test-scenes/pull/133

Коммит 36ebb74 feat: add ground navigation recipes and remote landing probe прошёл проверку подписи локально и на GitHub. GitHub Actions успешно собрал и опубликовал сцену. На контент-сервере проверены Ground Navigation Lab, участок `95,-11`, опубликованный JavaScript с меню **Remote landing pads** и три именованные точки спавна. [Успешный deploy](https://github.com/decentraland/sdk7-test-scenes/actions/runs/45610446830/job/139192421881)

Для Unity Editor использовать окружение `zone` и начальный realm `sdk7testscenes.dcl.eth`. Цепочка SEPOLIA. [Открыть участок в Explorer](https://decentraland.zone/jump/?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=95,-11)

Сцена запускает navcat live и хранит маршруты для Detour, Godot и landmass как replay. **Run WASM probe** запускает встроенный Detour 0.44.0 для контрольных маршрутов и толпы. Патч WASM с дополнительными биндингами использован для Node-замеров и отдельного локального превью. Hosted smoke в Explorer и живой сценарий с двумя игроками остаются к проверке.

Для сетевого теста все трое открывают **Traversal tests → Remote landing pads**. Гости занимают `/goto-local landing-left` и `/goto-local landing-right`. Наблюдатель нажимает **Start observation**. По сигналу левый гость переходит в `/goto-local landing-clear`, правый остаётся на месте. Ожидается **PASS** у наблюдателя.
