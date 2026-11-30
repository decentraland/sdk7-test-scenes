# Ground navigation for Decentraland SDK7

This cookbook helps you choose and implement ground navigation for NPCs in an SDK7 scene. Try a recipe in Ground Navigation Lab, inspect the case that should fail, then take the matching code and bake settings into your own scene.

[Open Ground Navigation Lab in Explorer](https://decentraland.zone/jump/?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=95,-11). Open **Traversal tests** and pick **Two floors · navcat live** or **Two floors · Detour live**. The yellow NPC should reach the upper-floor marker. The isolated platform should report unreachable. The label shows **PASS** when both checks succeed. Switch examples to compare the same route and see the timing for a batch of 64 queries.

## Find your recipe

| Your game or symptom | Try this in the lab |
| --- | --- |
| A shooter or dungeon has several floors, stairs and balconies | **Two floors** for baseline movement. **Creator recipes → SDK7 authoring → Click destination on stacked floors** for target selection. [Wrong-floor shortcut and floor targeting](docs/recipes.md#recipe-click-floor) |
| Bots walk through a GLB wall or ignore a ramp | **Creator recipes → SDK7 authoring**. Try **GLB collision masks** and **Mirrored GLB ramp**. [Model and collider recipes](docs/recipes.md#sdk7-authoring) |
| Rooms or walkable geometry change each round | **Procedural floors**. Switch prepared rooms, runtime bake or cell graph on the same layout. [Procedural recipes by edit type](#procedural-floors) |
| Doors, hazards, debris or missing floor change a route in play | **Procedural floors** and **Creator recipes → Gameplay → Door sweeps the waiting point**. [Door checks and recovery](docs/recipes.md#recipe-swing-door) |
| A scout fits somewhere a heavy NPC cannot | **Changing passage width**, then **Stand, crouch, stand** for a height change or **Crowd access policies** for permissions. [Width, stance and access choices](docs/recipes.md#choose-by-game-problem) |
| NPCs jump across gaps, climb, vault or board a lift | Open the traversal fixture directly under **Traversal tests** and try a blocked variant after the default. [Traversal and recovery cookbook](docs/recipes.md#traversal-and-recovery) |
| NPCs patrol, intercept, seek cover or ride a conveyor | **Creator recipes → Gameplay** and **Navigation APIs → Patrol on one floor**. [Patrol and gameplay recipes](docs/recipes.md#gameplay) |
| Bots meet in a chokepoint or several need a replan at once | **Opposing groups** in the arena, then **Creator recipes → Runtime operations**. [Crowd measurements](docs/performance.md#crowd-load-comparison) · [Queue and streaming recipes](docs/recipes.md#runtime-operations) |
| A hitch or a fullscreen UI pause leaves stale movement | **Two turns in one long frame** and **Resume after fullscreen UI**. [Hitches](docs/recipes.md#recipe-long-frame) · [Resume](docs/recipes.md#recipe-scene-resume) |

In **Traversal tests → Creator recipes**, pick a group and the named example. A simulation offers **Run**, variants and **Reset**. Live panels provide their own controls. A pass can mean the NPC arrived, or that it correctly refused unsafe movement. [Menu walkthrough and how to read each result](docs/recipes.md#use-the-scene-to-make-a-choice)

## Choose an engine

| Your scene | Start with | What to check |
| --- | --- | --- |
| A few NPCs on baked floors, ramps or patrols | **navcat**. Its JavaScript kit has the smaller download and SDK7 bundle. | Correct floor, endpoint and clearance on the agent's tightest route. |
| An existing Recast/Detour pipeline or a feature specific to Detour | **Detour**. Use the matching bake kit or validate your prepared mesh against its runtime version. | WASM startup on the target client and availability of the exact query API. |
| Frequent route requests | **Both on the same baked surfaces and route list**. | First-open time, query latency and complete routes. See the [measurement guide](docs/performance.md#choose-what-to-measure). |
| Many NPCs meeting at chokepoints | **Both on your workload**. Use the same agent sizes, starting positions and goals. | Arrivals, stalls, spacing and update cost together. See the [crowd comparison](docs/performance.md#crowd-load-comparison). |
| Doors, per-agent permissions or changing walkable geometry | **The engine that passes your change scenario**. | Access filters, rebake and mesh replacement have different costs. Start with the [runtime recipes](docs/recipes.md#runtime-operations). |
| Jumps, climbs or stance changes | **Either planner with a scene movement controller**, once the required link passes. | Entry clearance, interruption recovery and landing support. See [special movement](docs/practices.md#give-special-movement-an-executor). |

The downloadable Detour kit uses the stock WASM. Some advanced lab tests use [an optional custom Detour binding](docs/lab.md#optional-detour-wall-segment-binding). Godot and landmass appear in the [standalone comparison and scene replays](docs/lab.md#recorded-results).

## Choose and copy a navigation kit

| Engine | SDK7 copy kit | Optional offline tools | Clean SDK7 bundle |
| --- | --- | --- | ---: |
| navcat 0.4.1 + mathcat 0.0.12 | [32,291 B](downloads/navcat-sdk7-v1.zip?raw=true) | [GLB, bake and measure · 41,404 B](downloads/navcat-bake-v1.zip?raw=true) | 3,179,690 B |
| Detour via recast-navigation 0.44.0 | [241,063 B](downloads/detour-sdk7-v1.zip?raw=true) | [GLB, bake and measure · 236,825 B](downloads/detour-bake-v1.zip?raw=true) | 5,113,990 B |

The bundle figures include the SDK7 7.30.1 runtime, GLB starter script and prepared mesh. The GLB asset is loaded separately. [Archive checksums](downloads/SHA256SUMS)

Copy `src/navmesh` from one SDK7 kit into your existing scene. The kit includes the selected engine and its dependencies. Add the import and call to your existing entry point.

```ts
import { startNavigationExample } from './navmesh/examples/starter'

export function main() {
  startNavigationExample()
}
```

Open your scene in Explorer and check the same upper-floor arrival and unreachable platform. Both kits passed in Desktop Explorer `v0.199.0-alpha-main`. Find timing details in the `[navmesh-two-floors]` log.

To use your own NPC, follow the archive README for opening a prepared mesh once and feeding complete route points to your controller. The matching offline kit bakes indexed collision triangles in scene coordinates and times your own route list. Keep the bundled licence notices with the code and use `SOURCE.json` to check versions.

### Use your own GLB level

Copy `models/navmesh-example/` along with `src/navmesh/` from either SDK7 ZIP. Call `startGlbNavigationExample()` from `./navmesh/examples/glb-starter` in your existing `main()`. The starter uses the same follower as the primitive example. Its GLB includes a transformed ramp to the upper deck and an isolated platform that must stay unreachable.

To adapt it, replace the GLB and edit `src/navmesh/examples/glb-layout.ts`. Run `glb-surfaces.mjs` from the matching offline ZIP to extract the physical meshes, then run `bake.mjs` to regenerate `glb-mesh.ts`. Update `glb-routes.json` and measure both engines on the same endpoints. [Full copy and bake walkthrough](tools/navmesh/bake-readme.md) · [Reading the measurements](docs/performance.md#glb-copy-kit)

On this GLB fixture in Node, median batches of 128 upper-floor queries took **10.41 ms** in navcat and **7.95 ms** in Detour. For the unreachable platform, batches took **3.66 ms** and **1.37 ms**, respectively. The first open took **0.16 ms** in navcat and **58.14 ms** in Detour including WASM startup. [Method and ranges](docs/performance.md#glb-copy-kit)

| Capability | Where to get it | Case to try |
| --- | --- | --- |
| Load a prepared mesh, route across floors and reject a disconnected goal | Both SDK7 ZIPs expose `openNavigation`, `route` and `dispose`. The offline ZIPs extract and bake GLB colliders. | **GLB two-floor starter**. The upper deck is reachable. The isolated platform is unreachable unless the decorative bridge is deliberately included in the bake. |
| Match physics masks or pick a target on the correct floor | The GLB tool selects named meshes. The SDK raycast and target-selection logic lives in the lab recipes. | [GLB collision masks](docs/recipes.md#recipe-glb-masks) · [Pick the clicked floor](docs/recipes.md#recipe-click-floor) |
| Change obstacles, rebuild tiles, steer crowds or execute jumps and lifts | Copy the matching lab components for the game mechanic. The prepared-mesh ZIP provides the route query. | [Coupled floor edits](docs/procedural.md#coupled-floor-edits) · [Crowd access policies](docs/recipes.md#recipe-crowd-policy) · [Traversal and recovery](docs/recipes.md#traversal-and-recovery) |
| Classify a doorway as a wall for one NPC or time-slice a search | Lab recipes can use the optional patched Detour WASM. The Detour copy ZIP uses stock WASM. | [Portal as wall](docs/recipes.md#recipe-portal-wall) · [Sliced Detour query](docs/lab.md#optional-detour-wall-segment-binding) |
| Plan goals with HTN and execute route and interaction states with HFSM | Compose the lab's behavior and navigation components. | [Helper door delivery](docs/htn-delivery.md) |

If you use a coding agent, give it this README and the recipe closest to your mechanic.

> Add the selected navigation kit to my existing SDK7 scene. Copy `src/navmesh` from its ZIP, wire the two-floor starter into the current `main()`, then use the recipe to adapt my NPC. Preserve the current SDK dependencies. Check both an arrival and a route that should fail.

## Procedural floors

In **Traversal tests → Procedural floors**, pick a three-floor layout, NPC profile and navigation method. **Run round** closes the first stair route while the NPC is moving. **Run connector** shows a scout-only ladder, a lift with a wait, or a one-way drop, depending on the layout. [Controls, source and measured comparisons](docs/procedural.md)

**Coupled floor edits** shows what happens when a lower bridge disappears while an upper bridge opens at the same XZ, and a second change overtakes an unfinished bake. [Scene walkthrough](docs/procedural.md#coupled-floor-edits) · [Dirty-tile worker comparison in Node](docs/procedural.md#node-worker-tile-comparison)

**Two timed lifts** covers queued boarding, a single-occupancy transfer landing, and a ramp or safe stop when the transfer is blocked. [Scene walkthrough and measurements](docs/procedural.md#timed-transfer-between-two-lifts)

**Destructible bridge** shows when a widening hole needs a graph update, a polygon edit or a tile rebuild. [Scenario, methods and measurements](docs/procedural.md#wide-destructible-bridge)

**Random bridge damage** generates holes and rebuilds their SDK colliders during play. [Runtime recipe and seed replay](docs/procedural.md#random-bridge-damage)

**Helper door delivery** combines HTN decisions, HFSM execution and navmesh routes in one delivery job. [Walkthrough, adapter and trace](docs/htn-delivery.md)

| What changes in your game | Live scene recipe |
| --- | --- |
| The next round rearranges known rooms | Use prepared navcat meshes and a graph of stairs, ladders and other transitions. The direct-polygon mode works with authored convex room shapes. |
| The round starts with new walkable geometry | Bake the round with navcat or Detour before releasing NPCs. |
| A door or box changes access mid-round | Disable an authored portal, update a Detour TileCache obstacle or rebuild the affected navcat tile columns. |
| A floor segment disappears | Rebuild from the remaining surfaces or update the cached navcat columns. |
| The level already lives on a grid | Use the `ngraph.path` cell graph with per-floor clearance. |
| NPCs of different sizes share a changing passage | Open **Changing passage width**. Its live modes check each route against the agent's swept body. Detour TileCache edits took 0.20–0.41 ms p95 per size in Node on this fixture. |

These are lab source examples. The [copy kits above](#choose-and-copy-a-navigation-kit) provide the prepared-mesh API and two-floor starter.

<details>
<summary>Reference algorithms and how to rerun them</summary>

- **Polyanya and landmass replays** shows native Polyanya paths on shared planar geometry and landmass routes after a room connection changes. Run `pnpm compare:procedural-native` with Rust. [Fixtures, commands and results](docs/procedural.md#native-route-replays)
- **Changing passage width → DotsNav / LCT replay** shows two radii querying one triangulation after obstacle edits. Run the supplied Unity batch probe to regenerate the native paths. [Live modes, timings and exact commands](docs/planar-width.md)
- Run `pnpm compare:procedural` for the seven live SDK7 modes in Node. [Measurement scope and SDK7 observations](docs/procedural.md#reproduce-the-measurements)

</details>

## Creator recipes

The [full cookbook](docs/recipes.md) covers 29 recipes, including 28 Explorer menu examples and one offline bake check. Each entry gives the tested behavior, the failure control, the code to adapt and a command to run that case on its own.

- If you already have a scene, follow [the adaptation workflow](docs/recipes.md#adapt-a-recipe-to-your-scene) to connect your geometry, planner and movement controller.
- If a menu example falls short, search [the 164-case catalogue](docs/recipes.md#find-more-cases-beyond-the-menu) for a smaller regression and build on its inputs and assertions. See [how to extend coverage](docs/recipes.md#if-your-combination-is-missing).
- If you work with a coding agent, share the exact menu path or case name and [the handoff brief](docs/recipes.md#give-your-coding-agent-a-concrete-task). The [machine-readable English and Russian index](tools/catalog/creator-recipes.json) links recipe symptoms to source and expected results.

## Per-case performance

In one two-floor Desktop Explorer run, navcat opened the prepared mesh in **6 ms** and ran 64 queries in **6 ms**. Detour took **32 ms** to open, including stock WASM startup, and **4 ms** for the same query batch. The scene uses a millisecond clock. [Run conditions](docs/performance.md#two-floor-menu-example)

Run the stock Node smoke from a clean checkout, or reproduce all 164 catalogue cases with the original maps, pinned Detour and saved or fresh Explorer verdicts. [Reproduction guide](docs/reproduce-catalogue.md)

Match your case and engine variant in the [164-case Node comparison and 29 recipe phase timings](docs/performance.md#per-case-performance). The Node table measures fixture setup, work and assertions. Use the [Explorer query measurements](docs/performance.md#live-detour-probe) and [crowd load results](docs/performance.md#crowd-load-comparison) to design checks for startup, query batches and update budgets on your target client.

The [lab reference](docs/lab.md) covers local setup, advanced traversal fixtures, reproducing the four-backend comparison and SDK7 integration. See [Rebuild the copy kits](docs/lab.md#rebuild-the-copy-kits) for packaging and independent build checks.
