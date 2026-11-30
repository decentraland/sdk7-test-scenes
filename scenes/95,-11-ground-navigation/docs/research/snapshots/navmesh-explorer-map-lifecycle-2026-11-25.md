# Карта Explorer через SDK7 и возобновление навигации NPC

25 ноября 2026. Приёмка в том же Desktop Explorer `v0.199.0-alpha-main`, SDK `7.30.1`, участок `95,-11`. Подтверждён `RECIPE-SCENE-RESUME Resume after fullscreen UI`. Вместе с 27 ранее пройденными рецептами проверены все 28 пунктов меню в Explorer. Офлайн-рецепт проверен в Node. Этот прогон проверял поведение при возвращении из карты.

## Контракт

- `OPENED` означает, что вызов открыл сессию панели. В `ExplorerUiEventsResult` сцена получает `opened` и `closed`. Они содержат тип панели и `requestId` вызова.
- `WAS_ALREADY_OPEN` означает занятый слот. У карты, Places и Events общий Explore slot. Такой запрос даёт возможность повторить попытку после освобождения слота. События с его `requestId` не придут. В SDK-хелпере это `notOpened`.
- Explorer требует нажатие игрока в активной сцене. Сцена получает события для запроса, который сделала сама. Открытие из глобального меню не создаёт запроса от сцены.
- `openExplorerUiAndWait` подходит, когда нужен итог сессии. Рецепт читает raw-ответ и коррелированные события, чтобы начать паузу сразу на `opened` и отдельно увидеть `closed`.

[Ответы OpenExplorerUi](https://js-sdk-toolchain.pages.dev/enums/js_runtime_apis.__system_RestrictedActions_.OpenExplorerUiResult) · [Хелпер Explorer UI](https://js-sdk-toolchain.pages.dev/modules/sdk_src_explorer_ui)

## Подтверждение в клиенте

1. Владелец нажал **Open Explorer map** из панели рецепта. MCP записал `OPENED` и `opened` с `requestId=1`, тик 865.
2. Изменение геометрии закрыло прямой проход. NPC оставался на месте все 1 966 тиков, пока карта была открыта.
3. Ручное закрытие карты дало `closed` c тем же `requestId`, тик 2 831. NPC учёл новую ревизию сетки, ограничил первый шаг 100 мс при тестовом кадре 500 мс и дошёл до исходной цели по обходу. Максимальный Z на обходе составил 7,25.
4. Приёмка вернула `pass` и раннер штатно закрыл локальный Explorer. В этом прогоне слот был свободен. Семантика занятого слота сверена с `ExplorerUiActions` и его тестами в исходниках Unity Explorer.

Воспроизведение описано в README сцены. Фокусный запуск использует `pnpm probe:prepare --creator-recipes --recipe-case=RECIPE-SCENE-RESUME`. Логи в `.comparison/creator-recipes-explorer-map-api.json` и `.comparison/creator-recipes-explorer-map-api-resume-metrics.json`.
