# Detour getPolyWallSegments в SDK7

Расширение для **ns0j TASK: Открыть getPolyWallSegments в Detour JS/WASM для SDK7**. Рецепт **RECIPE-PORTAL-WALL Classify a portal as a wall per NPC** использует один и тот же навмеш и два фильтра доступа. Разрешённый сегмент содержит ссылку соседа. При запрете тот же край возвращается как стена. Режим walls-only запрашивает у C++ только стены. Статус сохраняет признак обрезки при заполнении буфера.

Патч включает C++ wrapper, WebIDL, реализованный на типизированном JS вызов и тест API. Это экспорт готовой функции Detour. SDK7 лаборатория может подменять фабрику WASM через `init(factory)` и пользоваться своим текущим JS-пакетом 0.44.0. Так запрос, mesh и filter используют один модуль. Репозиторий сцены оставляет обычную зависимость установленной из реестра. [Контракт Detour](https://recastnav.com/classdtNavMeshQuery.html) · [Сборка upstream](https://github.com/isaac-mason/recast-navigation-js/blob/main/DEVELOPMENT.md)

## Версии

- `recast-navigation@0.44.0` на коммите `8a2ece9` chore: release v0.44.0, consolidate changelogs into a top level CHANGELOG.md. Обёртка под MIT.
- Закреплённый в upstream `build.sh` C++ Detour на коммите `599fd0f` Fix out of bounds access in dtMergeCorridorStartMoved and add tests (#635). Recast/Detour под Zlib.
- Emscripten 4.0.10, CMake 3.31.6, Ninja 1.13.0 и генератор WebIDL 1.12.0. Release, Closure выключен. Все инструменты сборки установлены в рабочую папку.

## Воспроизведение на Windows

В PowerShell `$workspace` указывает на директорию, в которой есть `research/detour-wall-segments-upstream.patch`.

```powershell
$fork = Join-Path $workspace 'recast-navigation-js-wall-segments'
git -C $workspace clone --depth 1 --branch 'recast-navigation@0.44.0' https://github.com/isaac-mason/recast-navigation-js.git recast-navigation-js-wall-segments
git -C $fork apply (Join-Path $workspace 'research/detour-wall-segments-upstream.patch')
$wasmSource = Join-Path $fork 'packages/recast-navigation-wasm'
$native = New-Item -ItemType Directory -Path (Join-Path $wasmSource 'recastnavigation')
git -C $native.FullName init
# Native pin from build.sh: Fix out of bounds access in dtMergeCorridorStartMoved and add tests (#635)
git -C $native.FullName fetch --depth 1 https://github.com/isaac-mason/recastnavigation.git 599fd0f023181c0a484df2a18cf1d75a3553852e
git -C $native.FullName checkout --detach FETCH_HEAD
```

```powershell
$emsdk = Join-Path $workspace '.emsdk-4.0.10'
git -C $workspace clone --depth 1 --branch 4.0.10 https://github.com/emscripten-core/emsdk.git .emsdk-4.0.10
& "$emsdk/emsdk.bat" install 4.0.10
& "$emsdk/emsdk.bat" activate 4.0.10
. "$emsdk/emsdk_env.ps1"
$tools = Join-Path $workspace '.wasm-tools/python'
uv pip install --target $tools cmake==3.31.6 ninja==1.13.0
$env:PATH="$tools/cmake/data/bin;$tools/bin;$env:PATH"
emcmake cmake -S $wasmSource -B "$wasmSource/build" -G Ninja -DCMAKE_BUILD_TYPE=Release "-DPYTHON=$env:EMSDK_PYTHON" -DCLOSURE=OFF
cmake --build "$wasmSource/build" --parallel 4
New-Item -ItemType Directory -Path "$wasmSource/dist" -Force | Out-Null
Get-ChildItem -LiteralPath "$wasmSource/build" -Filter 'recast-navigation.wasm*' -File | Copy-Item -Destination "$wasmSource/dist"
pnpm --dir $wasmSource dlx webidl-dts-gen@1.12.0 -e -d -i recast-navigation.idl -o dist/recast-navigation.d.ts -n Recast
```

В каталоге сцены установить `$wasm` на `$wasmSource/dist/recast-navigation.wasm-compat.js`.

```powershell
pnpm exec tsx scripts/check-detour-wall-segments.ts $wasm
pnpm compare:catalog --case=RECIPE-PORTAL-WALL "--detour-wasm=$wasm"
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --wall-segments "--detour-wasm=$wasm"
pnpm exec sdk-commands build --skip-install --dir .comparison/wall-segments-sdk
```

## Проверки

Два фильтра и режим walls-only прошли на общей геометрии. Тест заменяет соседний тайл более узким, проверяет открытый отрезок шва и оставшийся отрезок стены у того же полигона. Буфер на один сегмент возвращает `DT_BUFFER_TOO_SMALL`, нулевой ref возвращает `DT_INVALID_PARAM` и пустой список. После прогрева серия из 12 000 вызовов сохранила ёмкость линейной памяти 64 MiB. Базовый модуль 0.44.0 показывает `unsupported`. Отдельная проверка использует публичный TS-метод из исходников патча с тем же экземпляром WASM.

Локальное превью SDK 7.30.1 из `.comparison/wall-segments-sdk` собрано. Сборщик предупредил об `import.meta` в Emscripten glue. Сцена с встроенным модулем должна дать четыре записи `[detour-wall-segments]` в целевом Explorer. Запуск в Explorer отслеживается отдельно от сборки и Node.
