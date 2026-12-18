# Ground navigation for Decentraland SDK7

This cookbook helps you choose and implement ground navigation for NPCs in an SDK7 scene. Try a recipe in Ground Navigation Lab, inspect the case that should fail, then take the matching code and bake settings into your own scene.

[Open Ground Navigation Lab in Explorer](https://decentraland.zone/jump/?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=95,-11). Open **Traversal tests** and pick **Two floors · navcat + Box3D** or **Two floors · Detour + Box3D**. The yellow NPC should reach the upper-floor marker. The isolated platform should report unreachable. The label shows **PASS** when both checks succeed. Switch examples to compare the same route and see the timing for a batch of 64 queries.

## Find your recipe

| Your game or symptom | Try this in the lab |
| --- | --- |
| A shooter or dungeon has several floors, stairs and balconies | **Two floors** for baseline movement. **Creator recipes → SDK7 authoring → Click destination on stacked floors** for target selection. [Wrong-floor shortcut and floor targeting](docs/recipes.md#recipe-click-floor) |
| Bots walk through a GLB wall or ignore a ramp | **Creator recipes → SDK7 authoring**. Try **GLB collision masks** and **Mirrored GLB ramp**. [Model and collider recipes](docs/recipes.md#sdk7-authoring) |
| An authoritative server uses box colliders or bots snag in a doorway | [Bake and measure the box blockout](docs/blockout-navigation.md), then [run the server NPC](docs/authoritative-navigation.md) to compare same-goal repairs around a thin wall and see how HTN handles a sealed door. |
| Rooms or walkable geometry change each round | **Procedural floors**. Switch prepared rooms, runtime bake or cell graph on the same layout. [Procedural recipes by edit type](#procedural-floors) |
| The round generator places GLB buildings at new transforms | **Procedural GLB buildings**. The same layout drives SDK colliders and navmesh input. [Steps, source and bake timings](docs/procedural.md#procedural-glb-buildings) |
| Doors, hazards, debris or missing floor change a route in play | **Procedural floors** and **Creator recipes → Gameplay → Door sweeps the waiting point**. [Door checks and recovery](docs/recipes.md#recipe-swing-door) |
| A scout fits somewhere a heavy NPC cannot | **Changing passage width**, then **Stand, crouch, stand** for a height change or **Crowd access policies** for permissions. [Width, stance and access choices](docs/recipes.md#choose-by-game-problem) |
| NPCs jump across gaps, climb, vault or board a lift | Open the traversal fixture directly under **Traversal tests** and try a blocked variant after the default. [Traversal and recovery cookbook](docs/recipes.md#traversal-and-recovery) |
| NPCs patrol, intercept, seek cover or ride a conveyor | **Creator recipes → Gameplay** and **Navigation APIs → Patrol on one floor**. [Patrol and gameplay recipes](docs/recipes.md#gameplay) |
| NPCs compete for a useful goal, churn roles or report arrival too early | **Reachable shelter**, **stable group roles** and **seeded route trials** in **Traversal tests**. [Controls, comparisons and measured results](docs/creator-scenarios.md) |
| Bots meet in a chokepoint or several need a replan at once | **Opposing groups** in the arena, then **Creator recipes → Runtime operations**. [Crowd measurements](docs/performance.md#crowd-load-comparison) · [Shared server repair queue](docs/authoritative-navigation.md#schedule-repairs-across-server-ticks) · [Queue and streaming recipes](docs/recipes.md#runtime-operations) |
| A hitch or a fullscreen UI pause leaves stale movement | **Two turns in one long frame** and **Resume after fullscreen UI**. [Hitches](docs/recipes.md#recipe-long-frame) · [Resume](docs/recipes.md#recipe-scene-resume) |

In **Traversal tests → Creator recipes**, pick a group and the named example. A simulation offers **Run**, variants and **Reset**. Live panels provide their own controls. A pass can mean the NPC arrived, or that it correctly refused unsafe movement. [Menu walkthrough and how to read each result](docs/recipes.md#use-the-scene-to-make-a-choice)

In **Traversal tests**, open **Box3D mover · wall slide** or **Box3D mover · closing door**. The orange Lab NPC and cyan lean NPC receive the same step commands in matching lanes. At the wall, Lab rejects a blocked step and lean continues along the wall. Before each step, the driver reads each door's SDK `Transform` and physical `MeshCollider` and supplies the lean lane snapshot via `setMovingColliders`. Both NPCs stop at the closed door, and two Explorer physics rays verify its position. Select **Restart** to repeat either run. [Mover source](src/character-mover/)

Open **Box3D mover · test gallery** for all 17 SDK7 examples. Use **Previous test**, **Next test**, or **Run all 17**. The gallery runs the shared fixtures through the same mover and shows its final pose and residual overlap. [Scene fixtures](src/character-mover/examples/)

Run `pnpm run probe:prepare --box3d-sdk-colliders` to generate an SDK7 preview in `.comparison/box3d-sdk-colliders-sdk`. Build the preview with `pnpm exec sdk-commands build --skip-install --dir .comparison/box3d-sdk-colliders-sdk`, then open it in Explorer. The `[box3d-sdk-colliders]` probe checks the open, closed, reopened, and removed box, then runs the live closing-door recipe. [Probe source](tools/sdk-detour-probe/box3d-sdk-colliders.ts)

If the closest recipe leaves a gap, start with the part that fails. You can keep the current navigator and add a movement rule, reuse a tile-update pattern from another engine, or compare a different search or geometry model on the same test. [Extend a recipe or compare another approach](docs/recipes.md#extend-or-replace-one-navigation-layer) · [Research candidates and port status](docs/future-work.md#what-runs-today-and-what-to-port)

## Choose an engine

| Your scene | Start with | What to check |
| --- | --- | --- |
| A few NPCs on baked floors, ramps or patrols | **navcat**. Its JavaScript kit has the smaller download and SDK7 bundle. | Correct floor, endpoint and clearance on the agent's tightest route. |
| Ground NPCs on a headless multiplayer server | **navcat** for a JavaScript-only first integration. | First-open time, route queries and the server's swept collision on your own level. [Run the Multiplayer Server and HTN recipe](docs/authoritative-navigation.md) |
| An existing Recast/Detour pipeline or a feature specific to Detour | **Detour**. Use the matching bake kit or validate your prepared mesh against its runtime version. | WASM startup on the target client and availability of the exact query API. |
| Frequent route requests | **Both on the same baked surfaces and route list**. | First-open time, query latency and complete routes. See the [measurement guide](docs/performance.md#choose-what-to-measure). |
| Many NPCs meeting at chokepoints | **Both on your workload**. Use the same agent sizes, starting positions and goals. | Arrivals, stalls, spacing and update cost together. See the [crowd comparison](docs/performance.md#crowd-load-comparison). |
| Doors, per-agent permissions or changing walkable geometry | **The engine that passes your change scenario**. | Access filters, rebake and mesh replacement have different costs. Start with the [runtime recipes](docs/recipes.md#runtime-operations). |
| Jumps, climbs or stance changes | **Either planner with a scene movement controller**, once the required link passes. | Entry clearance, interruption recovery and landing support. See [special movement](docs/practices.md#give-special-movement-an-executor). |

The scene and creator folder use the same patched Detour factory. It exposes [filtered wall and portal segments and sliced search](docs/lab.md#optional-detour-wall-segment-binding). Godot and landmass appear in the [standalone comparison and scene replays](docs/lab.md#recorded-results).

## Choose and copy a navigation kit

| Engine | Copy these files | Bake and measure |
| --- | --- | --- |
| navcat 0.4.1 | [SDK7 runtime and example](creator/navcat/) | [GLB and offline tools](creator/navcat/tools/) |
| Patched Detour, based on recast-navigation 0.44.0 | [SDK7 runtime, WASM and example](creator/detour/) | [GLB and offline tools](creator/detour/tools/) |

Copy `src/navmesh` from one engine folder into your existing SDK7 scene. Both folders include their file manifest and license notices. Add the import and call to your existing entry point.

```ts
import { startNavigationExample } from './navmesh/examples/starter'

export function main() {
  startNavigationExample()
}
```

Open your scene in Explorer and check the same upper-floor arrival and unreachable platform. Find timing details in the `[navmesh-two-floors]` log. See the [lab reference](docs/lab.md#rebuild-the-copy-kits) for current and recorded client checks.

Each folder's README shows how to open a prepared mesh once and feed complete route points to your own controller. Use its offline tools to bake collision triangles in scene coordinates and time your own route list. Keep the bundled licence notices with the code and use `SOURCE.json` to check versions.

### Use your own GLB level

Copy `models/navmesh-example/` along with `src/navmesh/` from the engine folder. Call `startGlbNavigationExample()` from `./navmesh/examples/glb-starter` in your existing `main()`. The starter uses the same follower as the primitive example. Its GLB includes a transformed ramp to the upper deck and an isolated platform that must stay unreachable.

To adapt it, replace the GLB and edit `src/navmesh/examples/glb-layout.ts`. Run `glb-surfaces.mjs` from the matching tools folder to extract the physical meshes, then run `bake.mjs` to regenerate `glb-mesh.ts`. Update `glb-routes.json` and measure both engines on the same endpoints. [Full copy and bake walkthrough](creator/detour/tools/) · [Reading the measurements](docs/performance.md#glb-copy-kit)

If your scene spawns or moves GLBs between rounds or during play, choose how to update navigation from the same layout that places those models. [Runtime GLB placement and updates](docs/procedural.md#spawn-move-or-remove-glbs-at-runtime)

| Capability | Where to get it | Case to try |
| --- | --- | --- |
| Load a prepared mesh, route across floors and reject a disconnected goal | Both creator folders expose `openNavigation`, `route` and `dispose`. Their tools extract and bake GLB colliders. | **GLB two-floor starter**. The upper deck is reachable. The isolated platform is unreachable unless the decorative bridge is deliberately included in the bake. |
| Match physics masks or pick a target on the correct floor | The GLB tool selects named meshes. The SDK raycast and target-selection logic lives in the lab recipes. | [GLB collision masks](docs/recipes.md#recipe-glb-masks) · [Pick the clicked floor](docs/recipes.md#recipe-click-floor) |
| Change obstacles, rebuild tiles, steer crowds or execute jumps and lifts | Copy the source components linked by the recipe. The engine folder provides the prepared-mesh route query. | [Coupled floor edits](docs/procedural.md#coupled-floor-edits) · [Crowd access policies](docs/recipes.md#recipe-crowd-policy) · [Traversal and recovery](docs/recipes.md#traversal-and-recovery) |
| Classify a doorway as a wall for one NPC or bound the iterations of a search | Open the Detour folder's `getPatchedDetour` query and set the NPC's filter. | [Patched query example](creator/detour/#patched-detour-queries) · [Portal as wall](docs/recipes.md#recipe-portal-wall) |
| Plan goals with HTN and execute route and interaction states with HFSM | Compose the lab's behavior and navigation components. | [Helper door delivery](docs/htn-delivery.md) |

If you use a coding agent, give it this README and the recipe closest to your mechanic.

> Add the selected navigation kit to my existing SDK7 scene. Copy `src/navmesh` from the selected folder, wire the two-floor starter into the current `main()`, then use the recipe to adapt my NPC. Preserve the current SDK dependencies. Check both an arrival and a route that should fail.

## Procedural floors

In **Traversal tests → Procedural floors**, pick a three-floor layout, NPC profile and navigation method. **Run round** closes the first stair route while the NPC is moving. **Run connector** shows a scout-only ladder, a lift with a wait, or a one-way drop, depending on the layout. [Controls, source and measured comparisons](docs/procedural.md)

**Procedural GLB buildings** spawns a rotated layout with a removable wall and an upper deck reached by a removable ramp. The fresh routes are ready at p95 in **15.39–19.82 ms with navcat** and **5.30–6.09 ms with patched Detour** across the three phases in Node. [Try the recipe, reproduce the measurements and inspect the raw samples](docs/procedural.md#procedural-glb-buildings)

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
- If you work with a coding agent, share the exact menu path or case name and [the handoff brief](docs/recipes.md#give-your-coding-agent-a-concrete-task). The [machine-readable recipe index](tools/catalog/creator-recipes.json) links recipe symptoms to source and expected results.

## Per-case performance

Start with the [164-case Node comparison and 29 recipe phase timings](benchmarks/recorded/catalog-full-performance.md). It uses the shipped patched Detour and measures fixture setup, work and assertions. The [reproduction guide](docs/reproduce-catalogue.md) explains how to rerun it from this folder. Use the [Explorer query probe](docs/performance.md#live-detour-probe) and [crowd load comparison](docs/performance.md#crowd-load-comparison) to measure startup, query batches and update budgets on your own client.

The [lab reference](docs/lab.md) covers local setup, advanced traversal fixtures, reproducing the four-backend comparison and SDK7 integration. See [Rebuild the copy kits](docs/lab.md#rebuild-the-copy-kits) for packaging and independent build checks.

For new fixtures or navigation backends, see the [research and port backlog](docs/future-work.md). It lists missing scenarios, port candidates and the tests that would justify each approach. Run `pnpm verify:handoff` from the scene folder to check the recipe index, saved report, links and reference fixtures.
