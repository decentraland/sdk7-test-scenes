# Bake navigation from a box blockout

[Ground navigation cookbook](recipes.md) · [navcat copy kit](../creator/navcat/) · [Detour copy kit](../creator/detour/)

Use this recipe when an NPC walks on one flat floor among axis-aligned props and walls. Start by baking the supplied synthetic blockout. Then tune for your smallest intended opening, check movement with the real body and move the route query into the server that owns the NPC.

## Bake the sample

Run from the selected kit's `tools/` directory with Node 24. Keep the matching `src/` directory beside `tools/`.

```sh
node blockout-surfaces.mjs blockout.json blockout-surfaces.json
node bake.mjs blockout-surfaces.json blockout-mesh.ts
node measure.mjs ../src/navmesh/runtime.mjs blockout-mesh.ts blockout-routes.json
```

`blockout-surfaces.mjs` turns the flat floor and boxes into the indexed-surface JSON accepted by either baker. Keep the prepared mesh and runtime from the same kit. Copy the baked `blockout-mesh.ts` into your game with that runtime.

Replace the sample input with your scene's collision layout and keep all coordinates in scene-local metres, Y up. For example, this is a small floor and one wall.

```json
{
  "floor": { "min": [0, 0], "max": [8, 8], "y": 0 },
  "boxes": [{ "min": [3, 0, 2], "max": [3.2, 2, 6] }],
  "ignoreBelow": 0.16,
  "settings": { "radius": 0.45, "cellSize": 0.15 }
}
```

`floor` describes one horizontal rectangle with `[x, z]` corners. `boxes` contains floor-standing obstacles with `[x, y, z]` corners. Each retained box contributes a downward-wound footprint at floor height. Upward-wound floor triangles define the only walkable surface. Use GLB or indexed collision surfaces for elevated walkable surfaces, slopes, overhead geometry or rotated obstacles. [Kit bake guide](../creator/navcat/tools/README.md)

An optional `ignoreBelow` omits a box only when its top is strictly below `floor.y + ignoreBelow`. A box exactly at the threshold stays in the bake. For instance, `0.16` omits a 0.15 m rail. Use the same explicit policy for NPC collision and movement. A controller that collides with the rail must be able to step over it with continuous support and clearance, or the rail must stay in the bake. Set `height` and `climb` in `settings` when your actor's profile differs from the kit defaults.

## Tune the bake around the smallest opening

Start with a body radius of **0.35 m** and a bake radius of **0.45 m** in this example. The extra 0.10 m is a chosen movement margin. Both bakers round erosion up to an integer number of horizontal cells. The nominal erosion on each side is `ceil(radius / cellSize) × cellSize`.

| Cell size | Cells at 0.45 m bake radius | Nominal erosion per side |
| --- | ---: | ---: |
| 0.20 m | 3 | 0.60 m |
| 0.15 m | 3 | 0.45 m |
| 0.10 m | 5 | 0.50 m |

At 0.20 m, the two 0.60 m margins can use up a 1.2 m doorway before any other rasterization effects. At 0.15 m, the nominal remaining width for the body's centre is 0.30 m. A 0.10 m grid can preserve finer wall and corner detail, but its rounded radius is 0.50 m and it increases the number of cells processed. The converter reserves cells touched by blocker footprints. Their alignment with the grid and contour simplification also affect the corridor. Re-bake with each candidate and measure the actual opening and route.

## Check routes and movement

Run the sample first, then use the same controls on your geometry. Compare raw route status and points, the body's swept clearance on every leg, and arrival on the intended floor. The kit checker asserts query status. The server or scene test must establish clearance and arrival.

| Synthetic case | Expected behavior | Failure control |
| --- | --- | --- |
| `cross-door-and-low-rail` Cross the 1.2 m doorway and 0.15 m rail | With the sample policy, the floor route crosses the opening and the controller reaches the far side. | Keep the rail in the bake when the actor cannot cross it. Try a coarser cell size and check whether erosion closes the doorway. |
| `go-around-thin-wall-tip` Route around the thin wall tip | The routed body goes around the tip with clearance. | Sweep the tempting direct segment. A centre line or two clear endpoints can miss an overlap between the wall tip and the moving body. |
| `raised-goal` Reject a target off the floor | Accept an eligible goal on the floor and reject a sufficiently raised target at the same XZ. | Keep the requested Y and floor identity through validation. Try flattening Y to expose a false arrival on the floor below. |

Use the controller's real cylinder or capsule for segment sweeps, including any shortcut or final approach. A route can finish at a projected point inside the navmesh's snap tolerance. Check that the projected endpoint still satisfies the requested floor and your arrival tolerance. A wall tip, unsupported gap or invalid destination can make a direct move unsafe even when the planner reports `unreachable`. Treat a direct fallback as a separate movement action whose endpoint, full sweep and support all pass your own checks. If those checks fail, hold position or replan from the current feet position.

From the lab directory, `pnpm compare:blockout` runs the lab's synthetic comparison. From a copied kit, use the three commands above.

## Measured kit results

The copied kits ran the same five queries on Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX on December 2, 2026. A query value is the median of five batches of 128 queries divided by 128. Bake is the median of five offline CLI runs, including Node startup and mesh file output. Open is one sample in a fresh process for each configuration, with WASM initialization included for Detour. These figures measure the synthetic fixture in Node. [Raw inputs, source revision and samples](../benchmarks/recorded/blockout.json)

| Route control | Verdict on both engines | navcat ms/query | Detour ms/query |
| --- | --- | ---: | ---: |
| Cross the doorway and low rail | Complete | 0.050 | 0.048 |
| Route around the thin wall tip | Complete | 0.035 | 0.024 |
| Ask for the raised goal | Unreachable | 0.004 | 0.004 |
| Re-bake the doorway with 0.20 m cells | Unreachable | 0.033 | 0.031 |
| Keep the low rail as blocking geometry | Unreachable | 0.036 | 0.038 |

| Configuration | navcat bake / first open (ms) | Detour bake / first open (ms) |
| --- | ---: | ---: |
| Sample with 0.15 m cells | 303.2 / 0.19 | 298.2 / 62.20 |
| Coarser cells close the doorway | 272.0 / 0.87 | 311.6 / 58.33 |
| Solid rail cuts the floor | 313.8 / 0.27 | 296.9 / 64.11 |

## Use the mesh on the authoritative server

1. Bake during asset preparation. Load the prepared mesh with `openNavigation(mesh)` on the server when the level initializes, then reuse the navigator. Dispose it when the level ends or the mesh is replaced.
2. Resolve a target to its intended floor and use scene-local feet positions for `navigator.route(start, goal)`. On `complete`, give the returned points to the server's movement controller. Keep the goal and collision revision with the plan. On `unreachable`, enter the server's blocked or idle state and replan as appropriate.
3. Advance the authoritative NPC with the same collider rules used during the bake. Sweep each movement step, check floor support, and confirm the intended arrival before reporting success. Discard a route if the goal or geometry changes. Replicate the accepted position and state to clients.
4. Log raw start and goal XYZ, route status and final waypoint, the blocking reason or floor match, and actual arrival. Replay the doorway, rail, wall-tip and raised-goal controls in the server with the real controller before repeating them on the target Explorer build.

The [runnable Multiplayer Server recipe](authoritative-navigation.md) uses this synthetic blockout to connect `!move_to`, the navcat kit, a swept body and HTN recovery. Adapt the sweep to your game's controller and verify synchronization on the target Explorer build.

If a bot stalls at a corner, record the colliding segment, requested and projected goal, and how far the body actually moved. The server recipe shows when to try a checked same-goal segment or a local detour, and how to bound retries if the body keeps stalling. [Choose a repair method](authoritative-navigation.md#choose-how-to-repair-a-route)
