# Ground navigation performance and evidence

[Creator quick start](../README.md) · [Recipe bank](recipes.md) · [Lab and native reference results](lab.md#recorded-results)

Use a case with similar geometry, agent size and traffic. Check which runtime and backend passed before comparing timings. Find the [creator folders](../creator/) and [recorded catalogue results](../benchmarks/recorded/). Runtime measurements below use elapsed time.

## Choose what to measure

| Question | Record |
| --- | --- |
| How soon can an NPC move after loading? | WASM startup, mesh import and first valid route. Record archive, script and baked asset bytes separately. |
| What does pathfinding cost once the scene is ready? | Queries on identical surfaces, profiles and destinations. Include reachable, partial and unreachable controls. Report batch size and a latency range. |
| Can agents move through a crowded doorway? | Crowd updates and pose readback, arrival, sustained stalls and clearance. Keep inputs and deadlines the same. |
| How fast does a closed route recover? | Edit accepted, queue wait, bake or tile replacement, snapshot publication, revalidation and first usable route. |

## Reproduce and retain measurements

Run each comparison from the scene root. Keep the raw JSON and the revision and runtime that produced it. A replay is useful for inspecting a route. Use the benchmark that produced it to repeat a timing or vary the input.

| Evidence | Command or procedure | Raw report |
| --- | --- | --- |
| Per-case ground catalogue and recipe phases | Follow the [catalogue reproduction guide](reproduce-catalogue.md). Use `--stock-smoke` for built-in correctness checks or `--full-evidence` for measured coverage with the patched WASM. | `.comparison/catalog-stock-smoke.json`, `.comparison/catalog-full.json` and `.comparison/catalog-full-performance.md` |
| Four-backend arena | `pnpm compare` with native adapters. See [fixture and toolchain setup](lab.md#reproduce-the-comparison). | `.comparison/results.json` |
| Traversal controller and link variants | `pnpm compare:traversal`. The [live SDK preview](lab.md#compare-traversal-planners) records its own verdicts. | `.comparison/traversal-node.json` and the structured SDK verdicts |
| Crowd load | `pnpm compare:crowd-load` and the [Explorer crowd probe](#crowd-load-comparison). | `.comparison/crowd-load-node.json` and the structured Explorer crowd result |
| Authoritative navigation and repair bursts | `pnpm demo:authoritative`. [Scenario timings, watchdog cost and simultaneous repairs](authoritative-navigation.md#what-it-costs-in-the-node-replay) | JSON on stdout and the [recorded run](../benchmarks/recorded/authoritative-navigation.json) |
| Reachable shelter, role stability and seeded arrivals | `pnpm demo:creator-scenarios`. [Scenario controls and results](creator-scenarios.md) | JSON on stdout and the [recorded run](../benchmarks/recorded/creator-scenarios.json) |
| Procedural rounds | `pnpm compare:procedural` for layouts, profiles and edits. | `.comparison/procedural-rounds.json` |
| Coupled floor edits | `pnpm compare:coupled-floors` compares per-floor publication against a monolithic reference. | `.comparison/coupled-floors.json` and the Explorer `coupled-floor-topology` verdict |
| Coupled floor worker tiles | `pnpm compare:coupled-workers` measures real dirty-tile builds and atomic publication in Node. [Method and results](procedural.md#node-worker-tile-comparison) | `.comparison/coupled-workers.json` |
| Timed lift transfers | `pnpm compare:lift-transfer` measures both backends on a queued transfer, ramp fallback and safe stop. [Fixture and measurements](procedural.md#measuring-timed-transfers) | `.comparison/lift-transfer.json` and the Explorer `two-lift-transfer` verdict |
| Wide destructible bridge | `pnpm compare:destructible-bridge` compares authored support, vector visibility and dirty or full raster updates. [Methods and results](procedural.md#measuring-bridge-destruction) | `.comparison/destructible-bridge.json` plus the separate native DotsNav report |
| Random bridge damage | `pnpm compare:random-bridge` generates geometry as damage is applied, then validates both radius profiles. [Recipe and seeded replay](procedural.md#random-bridge-damage) | `.comparison/random-bridge.json` |
| Helper door delivery | `pnpm compare:htn-delivery` exercises plan changes, route replacement, cancellation and reservation cleanup on both backends. [Scenario and measurements](htn-delivery.md#trace-and-measurements) | `.comparison/htn-delivery.json` and the Explorer `[ground-delivery]` verdict |
| Polyanya and landmass | `pnpm compare:procedural-native` with the pinned Rust adapters. | `.comparison/procedural-native/report.json` and its fixture and result JSON |
| Passage width and DotsNav/LCT | `pnpm compare:planar-width` for the SDK backends. Generate native paths with the [Unity batch harness](planar-width.md#reproduce) and pass its JSON to the comparison. | The comparison JSON written to standard output, native probe JSON and structured Explorer results |
| Clean creator-kit and live SDK acceptance | Use the [copy-kit](lab.md#rebuild-the-copy-kits) and [SDK integration](lab.md#check-live-sdk7-collisions-and-transforms) procedures. | `[navmesh-two-floors]` and `[sdk-navigation-integration]` event JSON |

For catalogue coverage across runtimes, pass the full Node report and an Explorer evidence report to `pnpm verify:coverage <full-node-catalogue.json> <explorer-evidence.json>`. The Explorer report preserves separate local and two-guest stages. Capture the exact commit, SDK and client version, backend build, seed, agent dimensions and whether the observed time is startup, query, update or movement. [Saved evidence and commands](reproduce-catalogue.md#verify-with-saved-evidence) · [Coverage and client boundaries](coverage-audit.md#what-the-lab-proves)

The Node runner measures repeatable CPU work. Check target Explorer frame and queue costs with SDK7 performance tools. Batch small queries when only `Date.now` is available and check the timer resolution. Each creator folder's `tools/measure.mjs` records initial open and timed route batches for your own input data. [Bake and measurement commands](../creator/detour/tools/) · [SDK7 performance tools](https://docs.decentraland.org/creator/scenes-sdk7/optimizing/performance-optimization)

## Two-floor menu example

Open **Traversal tests → Two floors** and compare the navcat and Detour live modes on the target Explorer. For each engine record first open and the same 64-query batch. Check that the upper floor is reached and the isolated platform rejected before comparing times. The label uses the scene's millisecond clock. Use the [isolated probe](#live-detour-probe) for repeated batches.

## GLB copy kit

Both kits provide a GLB with a transformed ramp and a disconnected platform. Extract the physical surfaces and bake each engine separately. The decorative bridge is an adverse control. Including it in the bake incorrectly makes the isolated platform reachable.

Run the included `measure.mjs` against the matching `glb-mesh.ts` and `glb-routes.json`. Record first open and repeated batches on the same geometry. For Detour, first open includes WASM initialization. Use the tool folder from the engine you will ship. [GLB bake and measurement instructions](../creator/detour/tools/README.md)

## Per-case performance

The [saved catalogue table](../benchmarks/recorded/catalog-full-performance.md) has both end-to-end timings for 164 cases and bake/query medians for the 29 recipes. The [raw JSON](../benchmarks/recorded/catalog-full.json) records the trials and the shipped patched Detour hash. Each timing includes fixture setup, work and verdict checks. WASM startup and live-client costs are separate measurements.

[Repeat the catalogue or refresh the saved measurement](reproduce-catalogue.md#run-the-full-catalogue-from-the-scene-folder) · [Verify the Node and SDK verdicts](reproduce-catalogue.md#verify-with-saved-evidence)

## Research catalogue comparison

`pnpm compare:catalog` runs the case manifest in Node using the same navcat and Detour versions as the scene. The detailed results go to `.comparison/catalog-comparison.json`. Each entry includes the source case ID and title, tested layer, coverage and a verdict per backend. An adapted case tests only the mechanism described in its result. Controller results use shared logic and should be read independently of engine results. The runner distinguishes unavailable engine features from missing required inputs or variants. A failed or missing check gives the command a non-zero exit code after it writes the report.

`specified` is the default label for a registered test. It does not certify that the test exercises every condition in the research recipe. The full catalogue run covers the two Node backends. Explorer playback and the standalone Godot and landmass comparisons cover separate fixture sets.

Use `pnpm compare:catalog --verify-only` for a single correctness pass and `--case` to select one scenario. The verifier writes `.comparison/catalog-verification.json` or a per-case file with the same prefix. The runner loads the shipped patched Detour WASM by default. `--detour-wasm` selects a different factory for a maintainer comparison.

The weighted-route cases compare two native routes after smoothing and record the native area-weighted choice separately. The navcat any-angle case uses the visited polygons from a cost-aware ray as a shortcut candidate and reports the upstream result alongside it. Clutter tests require endpoint snaps to stay in their authored cells.

The original zero-reference case is `not-applicable` on Detour because its reference 0 means no polygon. The companion fixture checks each backend's invalid sentinel, a missing projection and replacement of a tile with a fresh polygon reference. The obstacle-queue case runs the same 65 commands, drain, retry and removal on both backends, with eight commands per batch. The Detour result also includes a separate check of its native TileCache's internal 64-request limit.

The dense-ring test keeps the 0.3 m body and gives native steering 0.06 m of extra radius. The verdict checks spacing. Arrival and stalls are reported separately. The crossing test uses the same starting poses, goals, gate events and deadline for both the controlled and native-crowd runs. The controlled run phases entry, checks every swept move, and stages parking within the original goal discs. Its verdict covers safety and arrival. The JSON also records the native-crowd verdict.

## Live Detour probe

For isolated timings, build the same probe as a separate local SDK7 scene in the ignored `.comparison/detour-sdk` directory. From this scene's directory:

```sh
pnpm probe:prepare
pnpm exec sdk-commands build --skip-install --dir .comparison/detour-sdk
pnpm exec sdk-commands start --skip-build --no-watch --dir .comparison/detour-sdk --port 8145 --mcp --mcp-port 8146
```

Read `[detour-sdk-probe]` in Explorer's scene logs. The probe loads the shipped patched WASM and uses maps baked from the same authored surfaces for both engines. Check all six route verdicts and the six-agent crossing. Read initialization, mesh imports, batched query times, crowd updates, arrivals and spacing separately. Batch short queries because the scene clock has millisecond resolution. On a published scene, use **Run WASM probe** on the target Explorer.

## Crowd load comparison

`pnpm compare:crowd-load` runs the 32- and 64-agent bottleneck cases in Node and writes `.comparison/crowd-load-node.json`. To run the same trials in Desktop Explorer:

```sh
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --crowd-load
pnpm exec sdk-commands build --skip-install --dir .comparison/crowd-load-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 8175 --dir .comparison/crowd-load-sdk
```

Open that preview in Explorer. The scene runs automatically and writes `[crowd-load]` results. Each configuration runs three times for 45 simulated seconds at 30 steps per second. Two opposing groups share a 3 m corridor and an alternative path. In the closing case, both backends switch to a pre-baked closed map after two simulated seconds, preserve the agents' positions and recreate their crowd with the original goals and zero initial velocity. The switch measures crowd allocation and target reissue. A separate set of queries checks that routes use the alternative corridor. Mesh building is outside these timings.

The timed batches include crowd updates and reading back agent positions. Geometry checks and pairwise overlap counting run outside the timed interval. Arrival means an agent entered the 0.35 m goal radius at least once. An overlap step means at least one pair of centres was closer than 0.58 m. The scene advances several fixed simulation steps per rendered frame. Its results measure crowd work rather than interactive frame times.
