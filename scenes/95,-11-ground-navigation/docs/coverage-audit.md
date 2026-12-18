# Ground navigation coverage audit

[Cookbook](recipes.md) · [Performance and evidence](performance.md) · [Extend Ground Navigation Lab](future-work.md)

Three independent research passes checked gameplay, algorithms and behavior integration against the source, catalogue, reproducible fixtures and recorded results. The audit covers walking actors and authored transitions.

## What the lab proves

| Area | Evidence and boundary |
| --- | --- |
| General ground navigation | The saved Node catalogue has 164 cases. It records 164 passes for navcat and 163 passes for patched Detour. Detour marks the polygon-reference-zero convention as inapplicable because zero is its invalid sentinel. The catalogue tests planners, controllers and integration at different layers. [Per-case results](performance.md#per-case-performance) |
| Engine and creator examples | The two-floor starter runs navcat and Detour live in the SDK. Twenty-eight menu recipes were verified in Desktop Explorer and one recipe exercises bake freshness offline. Seven traversal fixtures provide 48 selectable test variants in the comparison, with native link checks reported separately. Godot and landmass also have a native arena comparison with a distinct workload. [Cookbook](recipes.md) · [Traversal comparison](lab.md#compare-traversal-planners) · [Four-backend comparison](lab.md#recorded-results) |
| Round generation and edits | 104 Node configurations cover seven methods, two sizes, four deterministic three-floor layouts and the supported edits. The layouts use one room template and one changing passage at a time. Desktop Explorer observations cover a subset of that matrix. [Procedural measurements](procedural.md#recorded-results) |
| Changing passage width | Forty route checks cover five approaches at four phases for two radii. The DotsNav harness contributes eight native queries on one edited mesh and the scene reproduces those paths. Desktop Explorer exercised all 20 menu states and both NPCs followed their revised routes after the first narrowing. [Width case and regeneration](planar-width.md) |
| Client support | The recorded SDK7 smoke and acceptance runs use Unity-based Desktop Explorer. Bevy Desktop and Bevy Web require a fresh target-client check for each live backend, including the shipped Detour WASM. [WASM integration notes](procedural.md#running-the-algorithms-in-a-creator-scene) |

These results support selecting a ground-navigation recipe for a specific workload. A production scene still needs its own geometry and movement checks. Independently passing mechanics can interact through state, resource occupancy and route revisions.

## Box3D movement

| Scene entry | Movement exercised |
| --- | --- |
| Arena and Two floors | Follow open-gate, closed-gate and underpass routes. Reject the isolated floor and stop a stale route at the newly closed gate. Resolve contacts for six opposing NPCs. |
| Traversal | Run all 48 variants with Box3D queries. Includes standing and crouch clearance, landing, moving lift support, ladder exit and interrupted traversal. |
| Changing geometry | Check live door and passage clearance, stop at lost support, check rebuilt GLB paths, hold on a removed connector and resume after both floors publish. |
| Delivery and lifts | Verify movement against current corridor and door geometry. Carry riders between reserved landings and check support under the ramp alternative. |
| Creator movement | Check both turns of a long frame, reject the blocked chord, apply the current revision after resume, follow named patrol markers, and move NPCs through intercept, concealment and conveyor routes. |

`pnpm test` exercises the scene's movement functions. `pnpm compare:traversal` runs each traversal variant with both planners. `pnpm compare:procedural --verify-only` runs all 104 seed, profile, method and passage edit combinations through the scene's Box3D movement checks. `pnpm compare:catalog --full-evidence --verify-only` also covers planner and scheduler cases, including path queries, tile builds and capacity decisions. Remote landing pads use native avatar raycasts. The long robot's turn uses its rectangular footprint.

## Reproduce or resume a port

The [port matrix](future-work.md#what-runs-today-and-what-to-port) gives the runtime status, rerun instructions and next acceptance checks for each implementation. The [reference fixtures](../benchmarks/recorded/fixtures/) include representative native and SDK outputs for validating a rerun.

## Implemented follow-up cases

The [future fixture list](future-work.md#new-gameplay-and-stress-fixtures) records open cases and their acceptance criteria. These earlier proposals now have runnable examples.

| Implemented scenario | What the lab runs | Acceptance |
| --- | --- | --- |
| Coupled topology update across two floors | **Coupled floor edits** stages real floor bakes in the SDK scene. The companion Node runner builds dirty tiles with worker threads for navcat and Detour. | A moving NPC stops before the deleted support. Both floors publish together, an obsolete reply is discarded, and the unaffected bypass stays open. The Node tests check both result orders and an import failure followed by retry. [Scene reproduction](procedural.md#coupled-floor-edits) · [Node worker measurements](procedural.md#node-worker-tile-comparison) |
| Two-NPC delivery with a helper-held door | **Helper door delivery** combines cost-based HTN selection, nested movement and recovery states, and live navcat and Detour routes. | Corridor edits keep the same goal and method. Helper loss or an incompatible carrier profile selects the ramp. Partial, late and wrong-floor replies are rejected. Cancellation preserves the crossing reservation until safe egress. [Walkthrough and measurements](htn-delivery.md) |
| Two timed lifts and a finite transfer landing | **Two timed lifts** runs both navmeshes with a shared scheduler, one-slot cabins and one-slot landing. | The second rider skips an unsafe departure. When the landing is blocked, the rider takes a ramp or stops in the lobby. A time-expanded reference checks lift arrival and reachability. [Scene walkthrough and measurements](procedural.md#timed-transfer-between-two-lifts) |
| Arbitrary planar support destruction | **Destructible bridge** covers an interior hole, overlapping skewed fractures, a radius-dependent throat, a disconnect and scattered damage after restoration. | A stale step is rejected before route publication. The fixture compares a persistent cell mask, vector visibility, dirty and full tiled raster repair, and the native DotsNav reference. [Scenario and measurements](procedural.md#wide-destructible-bridge) |
| Unscripted planar damage | **Random bridge damage** generates hole positions and sizes from the current seed on each edit and replaces SDK box colliders during play. | The same seed replays the coordinates. Native rays check removed or restored support and a surviving section. The Node runner compares dirty and full reachability. [Runtime recipe](procedural.md#random-bridge-damage) |

## HTN and HFSM integration

The lab's **Helper door delivery** recipe uses the bundled HTN runtime to choose a method and goal. The HFSM owns approaching, claiming, waiting, crossing, releasing and recovering. An action activation can consume one complete route for its current goal and snapshot. The delivery checks goal XYZ and deck at arrival. [Delivery controller](htn-delivery.md) · [HTN examples](https://github.com/decentraland/sdk7-test-scenes/blob/main/scenes/96,-11-htn-planner/docs/htn-examples-catalog.md)

See [HTN and HFSM extensions](future-work.md#htn-and-hfsm-extensions) for extra controls for safe resumption, stale results and claim cleanup. [HTN host lifecycle](https://github.com/decentraland/sdk7-test-scenes/blob/main/scenes/96,-11-htn-planner/src/htn-planner/npc/README.md)
