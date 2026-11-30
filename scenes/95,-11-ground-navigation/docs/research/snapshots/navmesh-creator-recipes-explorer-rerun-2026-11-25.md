# Повторная приёмка рецептов наземной навигации в Explorer

25 ноября 2026. Локальный Desktop Explorer `v0.199.0-alpha-main`, SDK `7.30.1`, участок `95,-11`. Превью запускает рецепты из того же меню, что основная сцена. Вердикты получены через Explorer MCP.

## Полный прогон

27 из 28 рецептов прошли. У `RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall` все 8 лучей дали ожидаемый результат после исправления отражения оси X при подготовке GLB. Стекло ловит pointer-лучи, скрытый коллайдер ловит physics-луч. Прямой проход сохранил Z=3, обход стены дошёл до Z=4,7. Остальные 26 ранее подтверждённых рецептов прошли повторно.

`RECIPE-SCENE-RESUME Resume after fullscreen UI` дошёл до ожидания карты. Автоматический вызов `openExplorerUiAndWait` из системного тика вернул `REJECTED_NO_USER_GESTURE` (код 5). Для ручной проверки добавлен запуск одного рецепта.

## Фокусный прогон карты

После загрузки сцены проба зафиксировала `map-visible`. Владелец вручную открыл карту, повторил открытие после запуска рецепта и закрыл её. В логе SDK7 отсутствовал переход `map-hidden`. Проба истекла по тайм-ауту, затем раннер штатно закрыл своё окно. Лог Unity содержит вызов `ExitUtils` и завершение запущенного процесса. Тот же контроллер проходит в Node с поданным переходом видимости. Реальный переход с картой остаётся неподтверждённым.

Документация SDK описывает `EngineInfo.sceneHidden` для карты, рюкзака и настроек. В проверенном исходнике Unity Explorer `ECSWorldFactory` передаёт `LoadingStatus.IsLoadingScreenOn` в `WriteEngineInfoSystem`, который записывает это значение в `sceneHidden`. Наблюдение согласуется с реализацией, привязанной к экрану загрузки. Для живой приёмки нужен клиент, который выдаёт переход для полноэкранной карты. [Документация EngineInfo](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/runtime-data#the-engineinfo-component). PR #9861 feat: engine-info loading-screen visible (merged) — https://github.com/decentraland/unity-explorer/pull/9861

## Повтор

Из папки сцены:

```sh
pnpm probe:prepare --creator-recipes --recipe-case=RECIPE-SCENE-RESUME
pnpm exec sdk-commands build --skip-install --dir .comparison/creator-recipes-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 8000 --dir .comparison/creator-recipes-sdk
```

Открыть карту в локальном Explorer после запуска рецепта, дождаться `map-hidden` и закрыть её. Ожидаются `map-visible`, удержание NPC во время скрытия, перепланирование вокруг закрывшейся стены и достижение цели. Шаг восстановления ограничен 100 мс при поданном длинном кадре 500 мс.

Артефакты локального запуска находятся в `.comparison/creator-recipes-explorer-rerun.json` и `.comparison/creator-recipes-explorer-resume.json`. Фокусный прогон проверяет только UI и не заменяет сравнительные замеры.
