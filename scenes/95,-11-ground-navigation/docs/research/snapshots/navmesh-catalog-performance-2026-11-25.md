# Полный замер каталога наземной навигации после исправлений

25 ноября 2026. Node 24.22.1 на Windows x64, Intel Core Ultra 9 275HX. navcat 0.4.1 и Detour через recast-navigation-js 0.44.0 с локальным WASM, который добавляет wall segments и sliced search. SHA-256 и параметры прогона указаны в README сцены.

Замерены 164 из 164 сценариев, 327 пар сценарий/движок. Один прогрев, пять измерений на пару. navcat дал 164 pass. Detour дал 163 pass и одно not-applicable для `E15 Полигон с внутренней ссылкой 0`, поскольку его ref 0 означает отсутствие полигона. Парный тест `E15B Недействительная ссылка после замены тайла` проходит на обоих. Fail, missing, unsupported и error равны нулю.

README содержит медиану, диапазон и вердикт каждой пары, а также отдельно bake/setup и query для всех 29 рецептов, где доступны полные данные. Измерение включает подготовку, работу и проверку результата. Один и тот же контроллер в обеих колонках измеряет общий код. Время требует повторной проверки на целевом Explorer для сценария конкретной игры.

Воспроизведение с закреплённым локальным артефактом из папки сцены:

```powershell
pnpm compare:catalog --update-readme "--detour-wasm=$wasm"
```

`$wasm` — путь к собранному `recast-navigation.wasm-compat.js` с дополнительными биндингами. Сырые данные записаны в `.comparison/catalog-comparison.json`. Сводка по каждому кейсу включена в README PR #133 feat: add SDK7 ground navigation comparison scene (open) — https://github.com/decentraland/sdk7-test-scenes/pull/133
