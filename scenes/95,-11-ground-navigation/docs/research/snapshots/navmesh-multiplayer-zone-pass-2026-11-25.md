# Две удалённые посадки прошли в Explorer на .zone

25 ноября 2026. Пройден **SDK-T03 Два игрока на посадке без уникальных ID луча**. Realm `sdk7testscenes.dcl.eth`, окружение `zone`, участок `95,-11`, SDK 7.30.1. Наблюдатель — Desktop Explorer `v0.199.0-alpha-main`. Два разных игрока подключены через Unity Editor. Их позиции заданы именованными точками сцены.

Первый прогон увидел двух участников и вернул fail на проверке лучей. Unity допускает удалённый коллайдер по маске `CL_PLAYER` и оставляет optional `entityId` незаполненным. В его отсутствие SDK7 7.30.1 декодирует `undefined`. Фикстура ожидала явный ноль. Исправление нормализует отсутствующее поле к тому же диагностическому sentinel и по-прежнему различает площадки по позиции попадания. [Документация по маске аватаров](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting#collide-with-the-player)

В повторе CI опубликовал коммит **052e7d0 fix: accept remote avatar rays without an entity ID** из открытого PR #133 feat: add SDK7 ground navigation comparison scene — https://github.com/decentraland/sdk7-test-scenes/pull/133

События наблюдателя через MCP:

- Подключились два различных удалённых игрока.
- Оба нативных попадания заняли две разные площадки. Оба `entityId` отсутствовали в сообщении. Контроль `CL_PHYSICS` подтвердил обе платформы и пропустил аватаров.
- Занятость перешла из `[true, true]` в `[false, true]`. Маркер выбрал левую площадку. Фикстура вернула `pass`.

События сохранены в `.comparison/zone-avatar-three-way-v2-events.json`. Проверка `pnpm verify:coverage .comparison/catalog-verification.json .comparison/sdk-integration-acceptance-complete.json` объединяет этот hosted результат с остальными сохранёнными SDK-прогонами и Node-каталогом. [Деплой исправления](https://github.com/decentraland/sdk7-test-scenes/actions/runs/45628880988/job/139256474689)
