# Reproduce the navigation catalogue

Run the commands from `scenes/95,-11-ground-navigation` in a checkout containing Ground Navigation Lab. The catalogue compares navcat and Detour across planner, controller, integration and benchmark cases. The four-engine arena has its own runner. [Arena comparison](lab.md#reproduce-the-comparison)

## Run the full catalogue from the scene folder

Use Node 24 and pnpm 10.33.0 as pinned in [package.json](../package.json). Install the lockfile once. The Node catalogue can run with dependency install scripts disabled.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm compare:catalog --full-evidence --verify-only
pnpm verify:coverage .comparison/catalog-full-verification.json docs/evidence/recorded-explorer.json
```

The scene includes the checked Moving AI inputs, [patched JS factory with embedded WASM](../creator/detour/src/navmesh/detour-wasm.mjs) and recorded Explorer evidence. Use a Git checkout or the downloaded scene folder. The runner labels a folder without a checkout as a source snapshot. For timings, omit `--verify-only`, then use `.comparison/catalog-full.json` in the verification command.

To inspect or verify a completed run, use the [recorded table and raw JSON](../benchmarks/recorded/). To check against upstream Detour, maintainers can run `pnpm compare:catalog --stock-smoke` on 157 built-in Node cases. Seven original-map cases are listed as skipped. The upstream module lacks the two patched bindings tested by the lab.

## Full Node catalogue and timings

### Refresh the Moving AI inputs

```sh
pnpm compare:fetch-inputs
```

This maintenance command verifies the 26 files in `benchmarks/moving-ai/` and restores missing files from the official upstream archives. Set `DCL_MAPF_DATA` before both the download and the run to use another directory. The pins include the archive name, output path and SHA-256 for each input. The Dragon Age arena uses the grid format example query. MAPF inputs use the first even or random scenario specified by the case. [Included data and attribution](../benchmarks/moving-ai/) · [Input manifest](../tools/catalog/benchmark-inputs.json)

### Rebuild the patched Detour factory

The measured reference uses recast-navigation-js 0.44.0 and the C++ revision pinned by its build script. The lab patch adds native wall-segment and sliced-search bindings. It also maps paths embedded in C++ assertions to a fixed prefix so changing the checkout directory leaves the WASM hash stable. The following PowerShell commands fetch both revisions and build the single-file factory with the pinned Windows toolchain. [Local patch](../tools/catalog/patched-detour.patch) · [recast-navigation-js source](https://github.com/isaac-mason/recast-navigation-js/tree/8a2ece9f8b4947fcb328e17c7ac76c41744021b3) · [C++ source](https://github.com/isaac-mason/recastnavigation/tree/599fd0f023181c0a484df2a18cf1d75a3553852e) · [Emscripten SDK](https://emscripten.org/docs/getting_started/downloads.html)

```powershell
$work = (New-Item -ItemType Directory (Join-Path ([IO.Path]::GetTempPath()) ('navwasm-' + [guid]::NewGuid().ToString('N').Substring(0, 8)))).FullName
$fork = Join-Path $work 'recast-navigation-js'
git -C $work -c core.longpaths=true clone -c core.longpaths=true --depth 1 --branch 'recast-navigation@0.44.0' https://github.com/isaac-mason/recast-navigation-js.git $fork
# 8a2ece9f8b4947fcb328e17c7ac76c41744021b3 chore: release v0.44.0, consolidate changelogs into a top level CHANGELOG.md
if ((git -C $fork rev-parse HEAD) -ne '8a2ece9f8b4947fcb328e17c7ac76c41744021b3') { throw 'Unexpected wrapper revision' }
git -C $fork apply (Resolve-Path 'tools/catalog/patched-detour.patch').Path
$wasmSource = Join-Path $fork 'packages/recast-navigation-wasm'
$native = (New-Item -ItemType Directory (Join-Path $wasmSource 'recastnavigation')).FullName
git -C $native init -q
# 599fd0f023181c0a484df2a18cf1d75a3553852e Fix out of bounds access in dtMergeCorridorStartMoved and add tests (#635)
git -C $native -c core.longpaths=true fetch --depth 1 https://github.com/isaac-mason/recastnavigation.git 599fd0f023181c0a484df2a18cf1d75a3553852e
git -C $native -c core.longpaths=true checkout --detach FETCH_HEAD

$emsdk = Join-Path $work 'emsdk'
git -C $work clone --depth 1 --branch 4.0.10 https://github.com/emscripten-core/emsdk.git $emsdk
& "$emsdk/emsdk.bat" install 4.0.10
& "$emsdk/emsdk.bat" activate 4.0.10
. "$emsdk/emsdk_env.ps1"
$tools = Join-Path $work 'python-tools'
uv pip install --target $tools cmake==3.31.6 ninja==1.13.0
$env:PATH = "$tools/cmake/data/bin;$tools/bin;$env:PATH"
emcmake cmake -S $wasmSource -B "$wasmSource/build" -G Ninja -DCMAKE_BUILD_TYPE=Release "-DPYTHON=$env:EMSDK_PYTHON" -DCLOSURE=OFF
cmake --build "$wasmSource/build" --target recast-navigation-wasm-compat --parallel 1
$wasm = Join-Path $wasmSource 'build/recast-navigation.wasm-compat.js'
(Get-FileHash -LiteralPath $wasm -Algorithm SHA256).Hash.ToLower()
```

Expected SHA-256 of `recast-navigation.wasm-compat.js` is `6220ab732e1984fcbf728d72384157d6a51512ba9bad3a7d41a5ab2e794610f2`. Keep the build path short on Windows. To update the bundled factory, replace `creator/detour/src/navmesh/detour-wasm.mjs`, update the pin if the built revision changed, then run `pnpm navmesh:bindings` and `pnpm navmesh:pack`. The November 25 measurement table records the earlier factory hash produced before the patch normalized assertion paths. [Binding checks in Node and Explorer](lab.md#optional-detour-wall-segment-binding)

```powershell
pnpm compare:catalog --full-evidence --verify-only
pnpm compare:catalog --full-evidence
```

The first command runs correctness checks once and writes `.comparison/catalog-full-verification.json`. The second writes the full timed report to `.comparison/catalog-full.json` and the Markdown table to `.comparison/catalog-full-performance.md`. Keep the JSON and the generated Markdown together. The JSON records the checkout commit, whether scene files were modified, the Node version, OS and CPU, backend versions, WASM hash and input-manifest hash. The runner checks the original data before starting either run.

Each timed pair has one warm-up and five trials. The case clock includes fixture setup, work and verdict checks. Initial WASM startup is outside that clock. Traversal cases sum their required variants per trial. Per-phase counters, such as a tile rebuild or first query, have their own labels in the report. The saved Unity events are acceptance verdicts. They do not provide a second set of Node timing samples. [Reading measurements](performance.md#choose-what-to-measure)

### Refresh the saved benchmark

Commit the benchmark inputs and implementation, then run `pnpm compare:catalog --full-evidence` from that clean checkout. Verify the generated JSON against the Explorer evidence. Copy `.comparison/catalog-full.json` and `.comparison/catalog-full-performance.md` together into [benchmarks/recorded](../benchmarks/recorded/) and commit them as measurement evidence. Run `pnpm verify:handoff` to check that the saved run and table agree on the measured source revision and match the case manifest and shipped Detour factory.

## Explorer evidence

Use the [local SDK integration probe](lab.md#check-live-sdk7-collisions-and-transforms) for the seven local results. Use [Remote landing pads](lab.md#remote-landing-pads) in a single shared realm with an observer and two guests for the eighth result.

Save the JSON payloads from `[sdk-navigation-integration]` in chronological order as two arrays. Use Explorer's scene log stream and collect each run from its first stage. Store the local array as `.comparison/explorer-local-events.json` and the multiplayer array as `.comparison/explorer-multiplayer-events.json`. The local probe needs its `start`, seven `result` events and `done`. Multiplayer needs `occupy-both`, `participants-ready`, `release-left` and the passing result with both pads initially occupied and only the right pad occupied at the end.

For Unity Desktop Explorer, enable MCP with `--mcp-port 8011` and use the [capture tool](../tools/explorer/README.md). Take the cursor before entering the local probe, which starts on load, or before starting the hosted observation. Collect as soon as the required terminal event appears. Repeat in the hosted session with `$captureKind = 'multiplayer'`.

```powershell
New-Item -ItemType Directory -Force .comparison | Out-Null
$captureKind = 'local'
$cursor = pnpm exec node tools/explorer/capture.mjs --cursor --port 8011
# Run the required probe after taking the cursor.
pnpm exec node tools/explorer/capture.mjs --preset sdk-integration --port 8011 --parcel '95,-11' --since $cursor --payloads --out ".comparison/explorer-$captureKind-events.json"
```

Save the actual capture dates and versions in `.comparison/explorer-provenance.json` using the following shape. Enter build and runtime information only in the `client` and `sdk` fields.

```json
{
  "local": { "capturedOn": "2026-11-23", "client": "Unity Desktop Explorer v0.199.0-alpha-main", "sdk": "7.30.1" },
  "multiplayer": { "capturedOn": "2026-11-25", "client": "Unity Desktop Explorer v0.199.0-alpha-main observer with two Unity Editor guests on .zone", "sdk": "7.30.1" }
}
```

```sh
pnpm prepare:explorer-evidence .comparison/explorer-local-events.json .comparison/explorer-multiplayer-events.json .comparison/explorer-provenance.json .comparison/explorer-coverage.json
pnpm verify:coverage .comparison/catalog-full-verification.json .comparison/explorer-coverage.json
```

A successful capture means the selected rows had no detected issues. Run `prepare:explorer-evidence` to verify that the required stages and outcomes were captured. Archive its output. The exporter also stores SHA-256 of each source event array and retains native zero or absent raycast entity values for the two-guest case. It filters out user names, addresses, account identifiers and raw player logs. A one-guest smoke or the older local-only report cannot stand in for that stage.

## Verify with saved evidence

The checked-in [Explorer evidence](evidence/recorded-explorer.json) uses separate observations from the local Unity Desktop Explorer run on November 23 and the hosted .zone run with the same observer build and two Unity Editor guests on November 25, 2026. It reports SDK 7.30.1 and includes both source event hashes. Use it with a fresh full Node report to verify the current catalogue.

```sh
pnpm verify:coverage .comparison/catalog-full-verification.json docs/evidence/recorded-explorer.json
```

Use the [saved Node measurement](../benchmarks/recorded/) with the recorded Explorer evidence. The [reference fixtures](../benchmarks/recorded/fixtures/README.md#regenerate-the-explorer-verdicts) include the source event arrays and metadata needed to regenerate those verdicts.

```sh
pnpm verify:coverage benchmarks/recorded/catalog-full.json docs/evidence/recorded-explorer.json
```

The current catalogue reports **164/164** covered with this evidence, including one case specific to navcat's internal zero link. A verification pass matches the named cases to the recorded Node and SDK observations. Re-run the affected evidence when a fixture or assertion changes, even if its ID and title stay the same. Run a fresh live probe for a verdict on another Explorer build.
