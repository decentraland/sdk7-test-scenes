# HTN Planner как образец копируемого navmesh-модуля SDK7

25 ноября 2026. Разобраны исходники Decentraland из `scenes/96,-11-htn-planner`. Эта версия модуля вошла в `origin/main` коммитом `122a3ff` feat: add HTN planner module and SDK7 demonstration scene (#116). [Исходники этой ревизии][scene]

**Вывод для P0.** Копируемая папка каждого движка должна содержать замкнутый рантайм с типами и лицензиями. Навигационные данные и подключение к существующему `main()` принадлежат игре. Готовый bake разместить отдельно, по модели подготовленного компилятора HTN. Подтверждать «без новых установок» в чистой SDK7-сцене с обычными зависимостями SDK и с одним выбранным движком. [Руководство HTN][module] · [Проверка потребителя][install-tests]

## Что получает сцена от HTN

| Вариант | Что появляется | Что остаётся у креатора |
| --- | --- | --- |
| Ручное копирование по README | Весь `src/htn-planner/`, подготовленный `tools/htn-authoring/`, пример из `src/examples/guard/` в `src/npc/guard/`. | Добавить или объединить конфиг, команды и исключения, записать ревизию источника, создать notices и встроить вызов в свой `main()`. |
| Установщик без флагов | Две папки модуля и инструментов, `SOURCE.json`, скрипты в `package.json`, точечные исключения в `.dclignore`, корневой `htn-notices.txt`. Старые прокладки для compile/notices копируются только при наличии ссылок на них в существующих скриптах. | Подключить свой домен и хост. Без `htn.config.json` добавляются только hooks генерации notices для build/deploy. Генерация домена запускается отдельной командой. |
| `--starter` | Три игровых файла `guard.domain`, `guard_kit.domain`, `guard.htn.ts`. Создаёт или расширяет `htn.config.json`, сохраняет совместимое существующее сопоставление и экспорт, включает генерацию перед start/build/deploy. | Встроить capsule recipe в существующий `main()`, выбрать маршрут, управлять жизненным циклом отряда. Капсула создаётся SDK и работает без моделей, звука и UI лаборатории. |
| `--reference` | Снимок `src/assets/tools/scripts/test/benchmarks/docs` как отдельных деревьев внутри `reference/htn/`, плюс руководство демо и метаданные. | Читать и копировать выбранные примеры в папки своей игры. Снимок удаляется целиком без изменения импортов или состава публикации. |
| `--testing` | `htn:check`, нужные исходники компилятора HTN, манифесты, headless-хост и руководство. | Написать свои домены, снимки мира и ожидаемые результаты, запустить проверку. |
| `--benchmark` | `htn:measure`, общая часть с testing, измерения/сравнение, готовый отдельный пример. | Настроить свои случаи и нагрузку. Node-замер характеризует работу хоста в Node. Кадровое время измеряется в выбранном Explorer. |

[Ручная установка][module] · [Код установщика][installer] · [Минимальная интеграция][howto] · [Testing][testing] · [Benchmark][benchmark]

Вход установщика — существующая отдельная сцена с `runtimeVersion: "7"` и `package.json`. Он сохраняет пользовательские ассеты, entrypoint, настройки сцены и зависимости. Скрипты lifecycle дополняются с сохранением исходных команд. При конфликте конкретных скриптов, путей или неполном стартере предварительная проверка останавливает запись. После неё установщик последовательно записывает файлы и генерирует notices. Сбой записи или генератора может оставить частичную установку. [Код установщика][installer] · [Проверки конфликтов и обновления][install-tests]

Готовый `compiler.cjs` включён в копию и работает на Node 22+ с локальными файлами сцены. esbuild нужен сопровождающему для подготовки компилятора. Опции testing/benchmark используют другой запускатель, который импортирует `esbuild` как пакет из проекта креатора. SDK или поднятый пакет в `node_modules` может дать этот импорт. На его доступность при строгой раскладке pnpm нельзя полагаться без отдельной проверки. Для сборки SDK7 и проверки публикации нужны штатные зависимости сцены. [Подготовленный компилятор][authoring] · [Запускатель потребительских CLI][run-bundled] · [Проверка notices][notices]

Локальная перепроверка на Node 24.22.1. Установщик с `--starter --reference --benchmark` в отдельной временной сцене сохранил `src/index.ts` и список зависимостей. `node tools/htn-authoring/generate.mjs` сработал до появления `node_modules` и сообщил `READY` для одного домена. `htn:measure` в той же сцене завершился ошибкой разрешения `esbuild`. `SOURCE.json` указал точный ref чистого checkout.

После копирования уже установленных зависимостей SDK7 7.30.1 и esbuild в ту же сцену пример benchmark и production build с капсульным guard прошли. В список SDK вошли `bin/index.js` (400 216 Б), `main.crdt`, `scene.json`, `htn-notices.txt` и игровой `assets/game.txt`. Metafile подтвердил отсутствие helper/reference в бандле. После выноса `reference/htn/` список публикации совпал, а `--update` сохранил правку домена, entrypoint и игровой ассет. Проверка закончилась на SDK build и инвентаре. Удаление временной папки после успешных проверок завершилось `EPERM` в песочнице Windows.

Команды upstream используют `pnpm htn:generate` и `pnpm htn:notices -- --check`. Эквиваленты для ручного запуска — `pnpm run htn:generate` и `pnpm run htn:notices --check`. При запуске из Creator Hub или напрямую через SDK автоматические lifecycle hooks проекта пропускаются, поэтому генерацию и проверку запускают явно. При ошибке генерации открытый Preview может показывать последний успешный результат. [Генерация и Creator Hub][generation]

## Происхождение, обновление и публикация

- Установщик создаёт `SOURCE.json` с URL, полным Git ref, `pinned` и `localChanges`. Для ZIP или постороннего родительского checkout он записывает `pinned: false` и ссылку на ветку. При ручном копировании точный ref и локальные изменения записывает креатор. Версия порта `1.0.0` и версия upstream HTN `2.4.0` дополняют сведения о ревизиях. [Метаданные установщика][installer] · [Руководство по версиям][version]
- `--update` перезаписывает файлы модуля и выбранных инструментов. Он сохраняет игровые файлы полного стартера, конфиг, настройки сцены и ассеты. Старые лишние файлы остаются на диске, поэтому их сверяют с перечнями версий. После обновления заново генерируют домены и проверяют поведение. [Обновление][update] · [Тесты установки][install-tests]
- У HTN два отдельных MIT-уведомления для порта и upstream. Корневой генератор собирает их в `htn-notices.txt`, а `--check` сверяет содержание и проверяет, что SDK публикует файл. Из примера, перенесённого в игру, применимые кредиты переносят вручную. [Лицензии HTN][licenses] · [Код notices][notices]
- SDK кладёт импортированный код в `bin/index.js`. `.dclignore` управляет сырыми файлами, которые попадут в публикацию. В тестах HTN проверяются обе границы. Metafile исключает инструменты, примеры и reference из графа бандла, а список SDK исключает их сырые файлы и сохраняет notices. Тесты создают отдельные папки сцены и дают им зависимости исходной сцены через junction, поэтому покрывают интеграцию, сохранение файлов и SDK build, но не воспроизводят чистое разрешение пакетов. [Тесты установки][install-tests] · [Тесты опций][consumer-tests] · [Документация SDK][sdk-scene-files]

## Как перенести схему в P0 navmesh

| Поставка | Граница P0 |
| --- | --- |
| Любой выбранный рантайм | Скопировать одну папку движка целиком. Дать относительный импорт для чтения сетки, запроса и следования, типы и короткий SDK7-рецепт. Скопировать/использовать готовую сетку игры и вызвать API из своего `main()`. Для проверочного примера можно включить готовые данные. Выбранный путь должен работать в сцене, где уже установлен SDK7, без правок зависимостей и lockfile. |
| navcat | Зафиксировать `navcat 0.4.1` вместе с `mathcat 0.0.12`. У опубликованного `dist/index.js` остаётся импорт `mathcat`; у `blocks.js` также импорт `navcat`. Подготовить bundle с замкнутым графом и типами, либо локальные файлы с исправленными относительными импортами. Развести экспорт запросов/следования и bake. Включать только выбранные `blocks` при реальной потребности, `three` не нужен этому варианту. |
| Detour | Поставить совместимые JS-привязки, типы и одну готовую WASM-фабрику. В `wasm-compat` байты встроены в JS. Отдельный WASM потребовал бы путь внутри сцены и проверку публикации. Все операции ждут общий Promise инициализации. В `init` 0.44.0 есть резервный импорт штатного WASM и ранний выход, если уже задан `Raw.Module`. При сборке с патчем проверить, что в граф вошла ровно одна фабрика, а нужные методы доступны в рантайме. |
| Опциональный Node bake | Отдельная целая папка, которую сопровождающий собирает из закреплённых исходников. Для P0 предпочтителен готовый CLI с закрытыми импортами, включая нужный парсер геометрии, если включён GLB. Игровой профиль агента, сцепление переходов, исходная геометрия и результат bake лежат в папках игры. Креатор запускает bake только при изменениях данных; обычная сборка использует готовый результат. |
| Attribution и обновление | К каждой папке приложить перечень содержимого, происхождение, версию формата baked data, SHA-256 подготовленных файлов и notices. К Detour также приложить исходный ref Recast/Detour, рецепт сборки и патчи. Сохранить MIT для JS-кода, соответствующие лицензии транзитивных зависимостей и Zlib для исходников Recast/Detour. Подготовить замену папки выбранного движка с сохранением файлов игры. |

[Манифест navcat][navcat] · [mathcat][mathcat] · [Закреплённые зависимости лаборатории][lab-lock] · [Опубликованный JS navcat][navcat-entry] · [Опубликованный JS blocks][navcat-blocks] · [Подключение navcat в лаборатории][lab-navcat] · [Инициализация Detour][detour-raw] · [CMake WASM][detour-cmake] · [Форматы лаборатории][lab-bake] · [Уведомления лаборатории][lab-notices] · [Zlib upstream][detour-license]

**Разрыв с лабораторией.** Сейчас `package.json` лаборатории ставит оба движка, команды запуска/сборки вызывают `tsx scripts/bake.ts`, а bake использует геометрию арены и тестовую обвязку. Detour probe получает путь `--detour-wasm`, переносит фабрику в `.comparison`, делает junction на лабораторный `node_modules` и импортирует файлы из родительского дерева. Это годится для проверки API. Для копии потребителя требуются перенос подготовленных файлов внутрь сцены и независимые графы импортов. [Манифест лаборатории][lab-package] · [Bake][lab-bake] · [Подготовка SDK7-пробы][lab-probe]

**Критерий готовности.** Две чистые сцены с одними штатными зависимостями SDK. В каждую скопировать только один движок, notices и готовую сетку, подключить её из своего `main()`. Без сети и установки пакетов проверить штатную production-сборку, граф импортов, размер и список публикации. Убедиться, что сохранились игровые файлы, а в публикации есть требуемые данные и notices. В целевом Explorer пройти минимальный маршрут с переходом между этажами и проверить отказ для недостижимой цели. Если включать Node bake, отдельно перепечь свой вход, собрать обновлённые данные и повторить Preview. [Проверки установки HTN][install-tests] · [Граница публикации SDK][sdk-scene-files]

[scene]: https://github.com/decentraland/sdk7-test-scenes/tree/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner
[module]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/README.md#L6
[installer]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/scripts/htn-install.mjs#L30
[howto]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/HOW-TO.md#L7
[testing]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/docs/consumer-testing.md
[benchmark]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/docs/consumer-benchmark.md
[authoring]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/tools/htn-authoring/README.md
[run-bundled]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/scripts/run-bundled.mjs#L3
[generation]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/README.md#L100
[update]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/README.md#L162
[version]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/README.md#L177
[licenses]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/src/htn-planner/README.md#L210
[notices]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/tools/htn-authoring/notices.mjs#L13
[install-tests]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/test/tools/install.test.ts#L68
[consumer-tests]: https://github.com/decentraland/sdk7-test-scenes/blob/122a3ff2e87b7e89a6c6ea415eb140dd51716125/scenes/96,-11-htn-planner/test/tools/consumer-check.test.ts#L22
[sdk-scene-files]: https://docs.decentraland.org/creator/scenes-sdk7/kinds-of-projects/scene-files#the-dclignore-file
[navcat]: https://github.com/isaac-mason/navcat/blob/main/package.json
[mathcat]: https://github.com/isaac-mason/mathcat
[navcat-entry]: https://cdn.jsdelivr.net/npm/navcat@0.4.1/dist/index.js
[navcat-blocks]: https://cdn.jsdelivr.net/npm/navcat@0.4.1/dist/blocks.js
[lab-navcat]: ../../../src/recipes/recipe-engine-navcat.ts
[detour-raw]: https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-core/src/raw.ts
[detour-cmake]: https://github.com/isaac-mason/recast-navigation-js/blob/8a2ece9f8b4947fcb328e17c7ac76c41744021b3/packages/recast-navigation-wasm/CMakeLists.txt
[detour-license]: https://github.com/recastnavigation/recastnavigation/blob/main/License.txt
[lab-probe]: ../../../scripts/prepare-detour-sdk-probe.ts
[lab-bake]: ../../../scripts/bake.ts
[lab-package]: ../../../package.json
[lab-lock]: ../../../pnpm-lock.yaml
[lab-notices]: ../../../third-party-notices.txt
