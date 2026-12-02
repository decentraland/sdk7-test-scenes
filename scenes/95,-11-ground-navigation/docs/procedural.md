# Procedural floors

[Ground Navigation Lab](../README.md) · [Performance](performance.md)

In Explorer, open **Traversal tests → Procedural floors**. Pick a seed, navigation method and NPC profile, then choose **Run round**. The yellow NPC starts at the same XZ as the goal two floors above. The marked lower passage closes after the NPC starts moving. The NPC holds while the update drains, follows the other stair and reaches the green marker. A disconnected shelf is the negative control.

**Edit · Remove support** removes the marked collider and surface. **Edit · Place obstacle** places a box on the same route. TileCache runs the obstacle event. The full bake variants exclude the blocked ramp strip to give equivalent passability. Prepared/direct rooms and the cell graph disable the explicit connector. Reachability is comparable here. The geometry each backend updates depends on its method.

**Run connector** starts directly at a service transition. The scout may climb the service ladder. The heavy NPC takes a stair instead. The lift waits and moves along an authored connection. The drop is downward only. The visible NPC follows scripted waypoints for those special movements. This example checks route selection and arrival. For contact, reservation, boarding and interruption checks, see [Traversal tests](lab.md#traversal-tests).

## Layouts and search

The four selectable seeds generate repeatable three-deck layouts using one notched room template. They vary upper stair location, room rotation and available service transitions. For placement, the module looks up the template in its own coordinate frame. The moving actors share a typed inter-floor graph. Each mode computes local legs from its own navigation representation. The full meshes contain every deck and stair surface, and their native queries in this comparison evaluate same-floor legs. The shared graph enforces transition direction, capability and wait costs.

| Method | What changes |
| --- | --- |
| Prepared rooms · navcat | Import one offline-baked local mesh per NPC profile. Transform queries into the room frame and connect the results through directed portal edges. |
| Direct polygons · navcat | Create five connected convex polygons with analytically inset boundaries from the room shape. Compare their first route and distance with the baked room. |
| Full bake · navcat | Bake the entire round at open and rebuild from its surfaces after the edit. |
| Full bake · Detour | Same round inputs, the scene's patched Recast/Detour WASM and a full bake after the edit. |
| Local edits · Detour TileCache | Prepare tiled layers and add a native box obstacle across the tile seam. Apply one TileCache update per SDK tick while the bot holds. Replan once the queue reports ready. |
| Cell graph · ngraph.path | Build a floor-local 25 cm cardinal graph with conservative footprint checks. The shared portal graph supplies direction, profile and floor IDs. |
| Cached tiles · navcat | Cache static heightfields in the columns whose bake borders intersect the passage. Re-rasterize the support and box contributions on a copy of the cached field. Bake one affected column per update, then publish the complete batch. The gap variant leaves the removable support out. |

The cached navcat tiles use the same box dimensions and tile width as TileCache. The engines use their own rasterization and region rules. The late publication step can contribute to the longest callback. A superseding edit discards pending replacements. Portal routing waits until the newest batch is published. The cache rebuilds tile columns and can republish other floor polygons in those columns. The upper-floor control checks reachability after the edit.

The fixture uses four fixed layouts built from one room template and applies one passage edit at a time. The 104 measured combinations cover layouts, NPC sizes, methods and supported edits. For a larger generated level, extend the fixture with layouts that vary room count and topology, edits on more than one floor, and several agents replanning together. For isolated movement and crowd tests, see [Traversal tests](lab.md#traversal-tests) and the [recipe bank](recipes.md#recipe-bank).

## Use these recipes in your generator

1. Generate room instances, world transforms, floor IDs and directed transitions together. Give every transition a stable ID, entry and exit anchors, an allowed profile and an action type. Replay the same seed when comparing two methods. The sample exposes this data as the `Round` type. [Layout contract and example generator](../src/procedural/layout.ts)
2. For each NPC profile, choose a local navigation representation using the table below. Give the floor planner the corridor from its own representation and let the shared portal graph enforce inter-floor transitions. If floor IDs or access rules differ between modes, fix the fixture before comparing runtimes. [Shared room routing and follower](../src/procedural/routes.ts)
3. On a geometry or access update, advance the revision before handing out new paths. Stop at a safe position or hold until the active snapshot is ready. A query from the NPC's current location must clear the edited geometry and reach the goal. Test a simultaneous same-XZ route on an unaffected floor as a separate control. [Update lifecycle in the lab](../src/procedural/navigation.ts)
4. Reproduce one equivalent layout on the target client. Measure round preparation, first valid route, edit-to-route latency and peak work per update separately. Repeat with a route leaving an edited sector, an unreachable destination, and the heavier NPC. [Measurement command and scope](#reproduce-the-measurements)

| Use this approach | Prepare and update | Keep these checks |
| --- | --- | --- |
| Prepared rooms | Bake each reusable room shape per profile. Transform queries into the room's frame and back. Reconnect the directed portal graph when room placement changes. | Rotated room, legal seam across two rooms, rejected transition and reopening. |
| Direct polygons | Author convex walkable polygons and their adjacency. Offset the walkable boundary for the intended footprint. Update the graph when a portal changes. | Notched room, near-edge clearance and correct adjacency after a transform. [Direct navcat mesh](../src/procedural/direct-room.ts) |
| Full bake | Feed the round's current collision surfaces to navcat or Detour using the profile's radius, clearance and climb. Replace the active mesh after validation. | Region preservation, tile or stair seams, unreachable shelf and no stale corridor after replacement. [navcat bake](../src/navigation.ts) · [Detour bake](../src/navmesh/bake-detour.ts) |
| Detour TileCache | Build tiled layers from static surfaces, then queue a supported obstacle update. Drain the update before querying. | Box clears the expected route. Verify queue limits, reopening and route clearance near a tile seam. Use a separate surface update method when a floor disappears. |
| Cached navcat tile columns | Keep static heightfields for columns covering known edits. Rebuild edits from the retained fields and publish the completed column batch together. | A second edit supersedes a pending one. One floor disappears and another stays walkable. Initial cache construction and peak publish cost are both measured. [Retained tile implementation](../src/procedural/retained-tiles.ts) |
| Cell graph | Build passable cells per floor with conservative clearance and explicit transitions. Rebuild connectivity when blocked cells change. | No diagonal corner cuts, valid floor ID and an alternate route through a narrow corridor. [Cell graph and portal routing](../src/procedural/routes.ts) |

## Spawn, move or remove GLBs at runtime

Creating a `GltfContainer` loads a model and its configured colliders in Explorer. The navigation bake gets its geometry from the scene's own input data. Pass updated geometry or obstacle state to navigation when a placement changes where an NPC can walk. For example, a chair at `(10, 0, 10)` needs its blocker at that location. Baking the chair's model-local triangles by themselves places the blocker near the model origin. [SDK7 model and transform components](https://docs.decentraland.org/contributor/scene-runtime/basic-components)

For a round that puts known buildings in different places:

1. Extract the relevant collider triangles once per asset with `glb-surfaces.mjs` from either kit. Keep them as a model-local template in SDK axes. Include floors, stairs and ramps that NPCs should walk on, as well as walls that should block them.
2. Generate one layout containing each asset and its position, rotation and scale. Use it to spawn the SDK entities and to place copies of their navigation templates. Compose the SDK parent and entity transforms into a scene-local matrix. The extractor already applies the transforms inside the GLB and converts to SDK axes. Reverse triangle winding if the additional SDK placement has a negative determinant. [Mirrored ramp check](recipes.md#recipe-mirrored-glb)
3. Combine the placed triangles with static ground and bake once before releasing NPCs. Validate a route between required points, such as a spawn and an objective, and a route to a disconnected control. For reusable room shapes with rigid placement and fixed entrances, pre-bake per NPC profile and build the portal graph from the generated layout. If a placement changes room scale, validate a scale-specific bake or bake the transformed triangles so that NPC clearance stays in scene units.

| What changed | Update to use |
| --- | --- |
| Decorative object | Keep the current mesh when walkable support and clearance are unchanged. |
| Moving actor or transient prop | Use local avoidance or a collision check appropriate to the NPC's footprint. Replan globally when a persistent block invalidates the route. |
| Door at an authored entrance | Open or close its portal or change its routing filter. The follower checks that the physical door is passable before crossing. |
| Box or cylinder blocks existing walkable ground | Queue a Detour TileCache obstacle for its existing layers. Drain the update before routing through the changed area. [Detour TileCache API](https://recastnav.com/classdtTileCache.html) |
| A floor, wall or ramp changes the underlying geometry | Update the triangle inputs and bake again. For local tile rebuilds, include the old and new bounds with the bake border. Hold affected followers at safe positions during the update, publish the complete revision, then replan from their current positions. |

This lab's cached-column example uses lower-level navcat operations to spread a local edit across updates. The `generateTiledNavMesh` preset builds the whole tiled mesh in one call. Measure round preparation and peak update cost on the target client before choosing how much work to schedule per tick. [navcat tiled generator](https://navcat.dev/docs/functions/navcat_blocks.generateTiledNavMesh.html) · [Recorded results](#recorded-results)

For a runtime-only asset, `GltfContainer` does not expose the Explorer collider triangles to scene code. Supply collision proxies or triangle data alongside the asset. A scene that can access the raw asset bytes could supply triangles through its own compatible decoder. The kit's extractor is an offline Node tool. Raycasts can validate an actual wall, support surface or route segment against the loaded colliders. Each ray returns hits along a line. To test clearance, account for the NPC's size. [SDK7 raycasting](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting)

### Procedural GLB buildings

Open **Traversal tests → Procedural GLB buildings**. The yellow NPC detours around a wall and the cyan NPC climbs the ramp. Choose **Remove wall and replan** to open the direct ground route. Choose **Remove ramp and replan** to disconnect the upper deck. The cyan NPC then waits at its start. The deck still supports local routes, and a separate shelf stays unreachable from the ground in every phase. **Next seed** changes the parent translation and rotation and the positions of both the wall and ramp. Two of the four seeds mirror the asymmetric ramp.

The bake step generates the sample GLBs and feeds them through the kit's offline extractor. The layout applies each child placement and its SDK parent to both the rendered model and the extracted surface. In Explorer the recipe waits for loading, then checks the world-space colliders with raycasts before releasing either NPC. Each button runs a fresh route trial from the same start positions so the path changes are visible. For NPCs already moving in your game, hold them on confirmed support during the update and replan from their current positions. [Asset bake and extraction](../scripts/bake-glb-round.ts) · [Layout and mesh inputs](../src/procedural/glb-round-layout.ts) · [SDK recipe](../src/procedural/glb-round-scene.ts) · [Route checks](../src/procedural/glb-round-navigation.ts)

To adapt the recipe to your own models, replace the fixture generation step with extraction from your GLB colliders. Keep each exported template at its model origin. Extend the layout with your own asset IDs, placements and route controls, then feed the placed triangles to the runtime bake. Export collision surfaces for the same floors, walls and ramps that Explorer uses. Try a rotated instance and verify a deliberately isolated surface before testing a large layout.

Run `pnpm compare:glb-rounds` for the Node comparison. It writes one row per seed, phase and backend to `.comparison/procedural-glb.json`. Run `pnpm run bake` then `pnpm test test/procedural-glb.test.ts` for the placement, negative controls and route assertions. The [recorded samples](../benchmarks/recorded/procedural-glb.json) use Node 24.22.1 on Windows, with 25 measured runs per seed and phase after five warmups. Each phase below combines 100 runs across four seeds. Bake includes placing triangles and opening the navigator. Ready time includes five route queries. It excludes GLB loading, collider readiness and NPC movement. The Explorer recipe logs elapsed collider readiness and navigation preparation separately under `[ground-procedural-glb]`.

| Backend | Phase | Bake p95 (ms) | Routes ready p95 (ms) | Peak routes ready (ms) |
| --- | --- | ---: | ---: | ---: |
| navcat | Buildings placed | 19.32 | 19.82 | 23.76 |
| navcat | Wall removed | 18.64 | 18.84 | 25.10 |
| navcat | Ramp removed | 15.23 | 15.39 | 16.93 |
| Patched Detour | Buildings placed | 5.61 | 6.08 | 8.89 |
| Patched Detour | Wall removed | 5.84 | 6.09 | 6.70 |
| Patched Detour | Ramp removed | 5.04 | 5.30 | 5.84 |

Bevy Headless in client mode passed all 24 combinations on SDK 7.30.1. The local preview exercised the recipe's SDK collider raycasts and follower through all three phases for each seed and backend. The capture records these client timings separately from the Node benchmark. [Explorer acceptance results](../benchmarks/recorded/fixtures/explorer/procedural-glb-and-creator-scenarios.json)

## Reproduce the measurements

```sh
pnpm test test/procedural-rounds.test.ts
pnpm compare:procedural
```

The comparison writes `.comparison/procedural-rounds.json` with every seed, profile, backend and supported edit. It records generation, preparation, first request, repeated query p50/p95, edit-to-route delay, route distance, data size when serializable and final outcomes. Each row uses a warm-up and five measured trials with 24 repeated queries per trial. The headless runner drains queued work immediately. Its timings describe Node work and query latency. In Explorer, `[ground-procedural]` records the equivalent end-to-end outcome, update ticks, coarse wall measurements and peak work of the whole scene callback, including drawing the route. TileCache's byte count describes the serialized Detour navmesh and excludes the tile-cache heap.

## Coupled floor edits

Open **Traversal tests → Coupled floor edits**, select **navcat** or **detour**, and choose **Run two-floor edit**. The gold NPC starts toward a lower bridge. One event removes that bridge and opens an upper crossing in the same XZ. Before the staged pair becomes visible to queries, a second edit shifts the upper bridge. The cyan NPC waits for the final snapshot. The green NPC keeps walking along the permanent upper bypass.

| Stage | What to check |
| --- | --- |
| Before the edit | Lower route uses its near bridge. Both upper routes use the bypass. A goal on the other floor at the same XZ is unreachable. |
| Physical edit and staged results | Only the connector colliders change. The swept footprint rejects an old movement step across the removed support. Queries still read revision 0, and the green NPC keeps its safe route. |
| Superseded result and commit | The earlier upper bake is discarded when the second edit starts. A late earlier lower result is rejected and disposed. Both current floor navigators become visible together as revision 2. |
| End | The lower NPC takes the bypass, the cyan NPC uses the shifted bridge and all three reach their destinations. The full-bake reference checks both directions inside each edited bridge span as well as the three destination routes. |

Each result in this example is a real navcat or Detour bake of an affected floor running on the scene thread. The fixture controls when each result is delivered to exercise out-of-order completion. It uses a 0.30 m physical radius and a 0.40 m bake radius, which leaves one cell of clearance at the bridge entrances. Movement checks the swept disc against gaps between rooms and the expected floor height. The scene changes the connector colliders. The runner checks analytic support and compares against a fresh monolithic bake.

```sh
pnpm test test/coupled-topology.test.ts
pnpm compare:coupled-floors
```

The runner writes `.comparison/coupled-floors.json` with both delivery orders for the final revision. It measures preparation, summed work for the edit sequence, the longest individual stage, and a fresh full bake plus reference queries. The edit includes discarded work from the first revision. Explorer records `[ground-recipe]` for `coupled-floor-topology`. Its edit-to-route time also includes the fixture's scheduled delays. [Snapshot implementation](../src/procedural/coupled-topology.ts) · [Deterministic event and movement fixture](../src/procedural/coupled-run.ts)

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. Each row uses a warmup and 20 measured trials. All 80 measured trials published revision 2, rejected one stale result and finished with all three NPCs at their goals.

| Engine and final delivery order | Prepare p95 ms | Edit work p95 ms | Longest stage p95 ms | Full reference bake and queries p95 ms |
| --- | ---: | ---: | ---: | ---: |
| navcat, upper first | 19.63 | 36.63 | 10.35 | 19.31 |
| navcat, lower first | 22.32 | 40.40 | 12.21 | 20.18 |
| Detour, upper first | 6.70 | 12.84 | 3.48 | 6.40 |
| Detour, lower first | 6.63 | 12.77 | 3.81 | 6.14 |

Local Unity-based Desktop Explorer with SDK7 7.30.1 confirmed all three arrivals in both modes. One run per mode gave a longest scene callback of 24 ms for navcat and 5 ms for Detour on the coarse scene clock. Edit-to-route wall time was 1.218 s and 1.216 s respectively, including the scheduler's waiting intervals. The Node edit column sums both revisions. The full-bake column measures only the final reference operation.

### Node worker tile comparison

Use this companion when topology edits touch a few tiles across stacked floors. Four Node worker threads build only the tiles intersecting the previous or new bridge plus the rasterization border. The runner holds one tile per batch before dispatch to exercise both final completion orders and a real late reply from revision 1. Each valid batch is imported into a copy of its floor snapshot. The two active floors switch together when revision 2 is ready. An empty tile removes old walkable polygons. If an import fails, both published floor snapshots stay available and the failed batch can be retried.

```sh
pnpm test test/coupled-worker-floors.test.ts
pnpm compare:coupled-workers
```

The runner writes `.comparison/coupled-workers.json` with individual trials, tile counts and timings. The four replies contain 15, 15, 10 and 15 tiles out of 42 per floor, with the final two in either order. Every run checks the unchanged bypass, three arrivals, and agreement with the full-bake routes and reachability. The initial tiled snapshot and each candidate copy have separate costs from the tile builds.

Edit-to-route includes the forced delivery schedule, worker queue, tile transfer, import and fixture work. The longest main-thread stage measures a single synchronous edit step. The final stage includes the second floor import, publication and replanning. The reference uses a single final full bake at 0.10 m resolution plus reference queries. The worker batches use 0.05 m voxels across two edit revisions.

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. One warmup and 20 measured trials per row. All 80 runs finished with three arrivals and rejected one stale reply.

| Engine and final delivery order | Initial snapshots p95 ms | Edit to route p95 ms | Sum of reply waits p95 ms | Longest main-thread stage p95 ms | Final stage p95 ms | Full reference p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| navcat, upper first | 200.44 | 51.43 | 43.67 | 3.75 | 3.75 | 38.23 |
| navcat, lower first | 191.33 | 42.22 | 36.66 | 2.65 | 2.65 | 36.54 |
| Detour, upper first | 78.36 | 21.72 | 19.05 | 1.00 | 1.00 | 12.15 |
| Detour, lower first | 69.75 | 21.68 | 19.72 | 0.76 | 0.76 | 11.90 |

The SDK menu runs the same publication and movement checks with scene-thread bakes. The worker harness runs in Node tooling. Bevy Web removes `Worker` and `SharedWorker` from the scene sandbox. [Worker fixture](../tools/catalog/coupled-floor-workers.ts) · [Shared publication](../src/procedural/coupled-publication.ts) · [Bevy Web sandbox](https://github.com/decentraland/bevy-explorer/blob/main/deploy/web/engine/sandbox_worker.js#L103-L115)

## Timed transfer between two lifts

Open **Traversal tests → Two timed lifts**. Select **navcat** or **detour**, choose a variant, and click **Run lifts**. The violet and blue platforms are lifts A and B. The amber platform is the transfer landing. Yellow and cyan mark the two riders. In the blocked variants, an orange NPC occupies the landing.

| Variant | What to watch |
| --- | --- |
| Transfer and queue | The first rider takes lift A and waits on the landing for lift B. The second stays in the lower lobby and skips a usable departure because it would arrive at the occupied landing. Both reach the top. |
| Blocked · ramp | Both lifts run scheduled trips, and the occupied landing prevents every connection. The rider walks up the green ramp. |
| Blocked · safe stop | The same landing reservation applies on a map without the ramp. The rider stays on the lower lobby. |

The navmesh covers the static lobby, landing and upper lobby. The ramp is included when available. Use a timed planner for the trips between those surfaces. A trip opens at a known tick, requires time to board before departure and holds at the destination during exit. The surface route determines how many ticks the rider needs to reach the next door. Previewing the complete itinerary before boarding keeps riders out of a cabin that would leave them with nowhere safe to transfer.

The schedule and its reservations use 250 ms ticks. A reservation begins at the first possible entry into a shared resource and ends when the doorway crossing finishes. Each cabin and the landing has one slot. Riders choose the earliest available arrival in fixed request order. The authored schedule gives cabins enough time to unload and return before the next opening. A production scheduler can add cancellation and replanning when a new reservation or trip update invalidates a plan. Keep the cabin motion, reservation clock and ride controller on the same timeline.

The ramp keeps route waypoints at both grade changes. The follower uses the support slope for foot height. Per-frame checks verify sampled body support, distinct actor positions, and cabin and landing capacity. The Node reference expands time tick by tick and allows waiting on fixed support. It checks the selected lift arrival or the absence of a connection. [Schedule planner](../src/procedural/lift-transfer-schedule.ts) · [Fixture and movement](../src/procedural/lift-transfer.ts) · [Reference](../tools/catalog/lift-transfer-oracle.ts)

For background on waiting in time-dependent search, see Phillips and Likhachev. The Dark Mod shows how game AI ties path availability to elevator stop positions. [Safe Interval Path Planning paper](https://publications.ri.cmu.edu/sipp-safe-interval-path-planning-for-dynamic-environments) · [The Dark Mod elevator setup](https://wiki.thedarkmod.com/index.php/Elevators,_multi-floor)

### Measuring timed transfers

```sh
pnpm test test/lift-transfer.test.ts
pnpm compare:lift-transfer
```

The runner writes `.comparison/lift-transfer.json` with the full schedule, reservations, outcomes and measurements. Bake time covers static navigation creation. Plan time includes ground queries, the schedule search, construction of the movement paths and navigation disposal. The frame column reports the p95 across runs of each run's frame p95 for support and capacity checks in Node. The elapsed journey is simulated time. In Explorer, the live recipe logs `[ground-recipe]` for `two-lift-transfer`, including coarse callback time with drawing.

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. One warmup and 20 measured trials per row. All 120 measured trials matched the reference.

| Engine | Variant | Bake p95 ms | Plan p95 ms | Reference p95 ms | Frame p95 ms |
| --- | --- | ---: | ---: | ---: | ---: |
| navcat | Transfer and queue | 14.90 | 0.905 | 0.295 | 0.0148 |
| navcat | Blocked · ramp | 17.53 | 0.787 | 0.087 | 0.0127 |
| navcat | Blocked · safe stop | 4.84 | 0.162 | 0.080 | 0.0066 |
| Detour | Transfer and queue | 2.78 | 0.847 | 0.250 | 0.0121 |
| Detour | Blocked · ramp | 4.18 | 0.697 | 0.077 | 0.0064 |
| Detour | Blocked · safe stop | 1.62 | 0.186 | 0.056 | 0.0059 |

Both backends send the first rider to the goal at 18.25 s after 5.25 s waiting on the landing. The second rider arrives at 25.75 s. The ramp takes 9.50 s. The safe-stop run plays both first lift trips while the rider stays in the lower lobby.

Local Unity-based Desktop Explorer with SDK7 7.30.1 passed all six menu checks and reproduced the same journey times. In one run per variant, the longest whole-scene callback was 12, 1 and 1 ms for navcat in table order and 1 ms in all three Detour variants. These are individual samples from the coarse scene clock. The fixture controls NPC positions and moves the cabin colliders. The support verdict uses the fixture's geometry checks.

## Wide destructible bridge

Open **Traversal tests → Destructible bridge**. Choose **Authored cell graph**, **Vector visibility**, or one of the four navcat and Detour modes. Advance the damage with the second button. Cyan is the 0.25 m scout route. Orange is the 0.55 m heavy route. At the first collapse, the gold pawn drops and the pink pawn approaches the break and stops before the edge.

| Phase | What changes | Expected ground routes |
| --- | --- | --- |
| Intact | The entire 14 × 12 m deck is supported. | Both can cross. |
| Central hole | A 4 × 4 m piece disappears. Two sides remain open. | Both go around the hole. |
| Overlapping damage | An angled fracture overlaps the first hole. | Both still go around the damaged region. |
| Scout-only passage | Damage leaves a 1 m passage through the central band. | The scout fits. The heavy NPC stays on its side. |
| Cross-cut collapse | The last metre of support disappears across the cut. | Both are unreachable. |
| Restore · scattered fractures | Restore the cut and apply 16 angled fractures. The query crosses their row. | Both find a new route around the fractures. |

The floor geometry drives the SDK collider assets and the route validator. Navigation does its own representation work. The authored mode deletes 1 m support cells when a fracture intersects them. Its persistent graph masks affected edges in queries. An authored chunk system can feed the graph its destroyed IDs directly. Fractures that miss an authored seam therefore have a conservative stair-step shape in this mode. The other modes use the polygon outlines. The recipe builds collider GLBs for its six fixture states. To adapt it to a live destruction system, send the same piece IDs or hole contours from that system to both the collider controller and the navigation driver.

The tiled bridge uses deck-local `y = 0`. Use a deck transform for a raised bridge and convert route queries and results across that transform. The raster drivers reject surfaces outside the deck plane.

Publish the support change before letting movers use the next route. At the central collapse, the falling pawn's support is gone and a step along the pink pawn's old route intersects the hole. The controller checks the swept disc immediately and withholds that step. A following tick publishes the new routes. The demo animates the fall and logs a separate SDK raycast diagnostic for the intact and central-hole colliders.

### Choosing an update method

| Method | Keeps | Work after an edit |
| --- | --- | --- |
| Authored cell graph | One persistent graph for both radii. | Update the support mask and check the body radius on graph edges and shortcuts. |
| Vector visibility | Exact hole polygons and a cache of visible edge tests. | Invalidate nearby edge tests. On the next detour query, regenerate outline candidates for the requested radius and search. |
| navcat / Detour dirty | A tiled mesh per radius. | Bin current triangles, rasterize tiles touched by old or new hole bounds plus bake padding, then replace the batch. Unchanged native tiles stay in place. |
| navcat / Detour full | The same bake settings and tile grid. | Rebuild all 42 tiles per radius. This gives the dirty path a fresh comparison at the same resolution. |
| Native DotsNav/LCT | One dynamically updated triangulation for both radii. | Update polygon constraints and query clearance. The harness runs in a separate Unity batch project. |

The SDK vector mode uses a visibility graph. Its sampled boundary candidates can reject feasible routes in tighter geometry. The swept-disc test guards accepted segments. The DotsNav reference uses Local Clearance Triangulation, including its local constraint updates. A creator-side DotsNav port would need an SDK-independent geometry kernel, mesh ownership and allocation outside Unity Collections, and parity on overlapping and removed constraints. [Vector source](../src/procedural/destructible-vector.ts) · [DotsNav source and license](https://github.com/dotsnav/dotsnav) · [Dynamic LCT paper](https://mkallmann.github.io/papers/14-tog-lct.pdf)

### Measuring bridge destruction

```sh
pnpm test test/destructible-bridge.test.ts
pnpm compare:destructible-bridge
```

The Node report `.comparison/destructible-bridge.json` records preparation, edit application, both first route queries, route length, minimum clearance and tile counts for each step. The scene and runners follow the same ordered damage sequence. Edit-to-route is the edit plus the first query for each radius. It excludes drawing, SDK asset load, the guard and the independent route checks. Raster edits include preparing surviving triangles and binning them. The vector edit can defer work to the first query. Tile counts sum the two independent agent profiles.

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. One warmup and 12 measured trials per method. All 864 route checks matched the expected result. Times are in milliseconds, p95.

| Method | Initial preparation | Intact query | Central hole | Overlap | Scout-only | Cross-cut | Scattered |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Authored cell graph | 0.95 | <0.01 | 1.68 | 2.13 | 2.42 | 1.61 | 1.25 |
| Vector visibility | 0.06 | 0.01 | 0.53 | 0.78 | 2.32 | 2.57 | 48.63 |
| navcat dirty | 236.86 | 0.11 | 52.19 | 72.85 | 64.57 | 21.73 | 270.50 |
| Detour dirty | 62.79 | 0.08 | 15.26 | 21.86 | 26.07 | 7.15 | 82.76 |
| navcat full | 215.53 | 0.24 | 201.29 | 203.37 | 193.20 | 187.03 | 279.90 |
| Detour full | 57.68 | 0.10 | 53.00 | 56.50 | 49.51 | 48.30 | 84.18 |

The dirty methods rebuilt 24 of 84 tiles for the central hole, 32 for the overlap, 36 for the narrow passage, 12 for the cut and 72 for scattered fractures. When the scattered repair touches 86% of both tile grids, dirty and full rebuild times converge. In the vector mode that edit itself took 0.33 ms p95. The heavier work appeared when the detour used the revised visibility graph. The authored graph trades boundary detail for simpler updates.

Local Unity-based Desktop Explorer with SDK7 7.30.1 passed all 36 menu states, plus two native collider diagnostics per method. The rays confirmed support at the bank before and after the central collapse and confirmed that the centre lost its collider. The route guard and the falling pawn were checked by the scene controller. These Explorer checks use a single run per mode and a coarse scene clock.

#### Native DotsNav/LCT reference

The native runner updates one LCT for both radii. It records each polygon insertion and removal, the raw timing samples and tangent segments. The validator checks the expanded tangent paths against the same hole and support oracle used for the SDK methods. A full run uses one warmup and 20 trials in Unity batch. All twelve phase and radius combinations passed. The batch exit reported 1,890 outstanding persistent allocations across 21 meshes, so treat the results as an algorithm reference.

| Phase | Shared update p95 ms | Scout query p95 ms | Heavy query p95 ms |
| --- | ---: | ---: | ---: |
| Intact | 0.51 | 0.41 | 0.38 |
| Central hole | 0.39 | 0.49 | 0.56 |
| Overlap | 0.57 | 0.56 | 0.40 |
| Scout-only | 0.99 | 1.68 | 0.27 |
| Cross-cut | 0.35 | 0.39 | 0.39 |
| Scattered fractures | 4.69 | 1.01 | 0.96 |

For the last transition, the native runner removed five old obstacles and added sixteen new ones in one update of the existing triangulation. The two paths cleared the fractures by 0.2501 m and 0.5501 m. The native and SDK code use different engines and timing scopes, so use these figures as separate measurements. [Native runner](../tools/dotsnav/run-width-probe.ps1) · [Bridge input and validator](../tools/dotsnav/destructible-fixture.ts)

```powershell
pnpm exec tsx tools/dotsnav/destructible-fixture.ts | Set-Content -Encoding utf8NoBOM .comparison/destructible-dotsnav-input.json
./tools/dotsnav/run-width-probe.ps1 -Unity $unityExecutable -Upstream .comparison/dotsnav-src -Fixture .comparison/destructible-dotsnav-input.json -Result .comparison/destructible-dotsnav-native.json -ProbeSource ./tools/dotsnav/DestructibleProbe.cs -EntryMethod GroundNavigation.DestructibleProbe.Run
pnpm exec tsx tools/dotsnav/destructible-fixture.ts .comparison/destructible-dotsnav-native.json | Set-Content -Encoding utf8NoBOM .comparison/destructible-dotsnav-verified.json
```

Use the same pinned DotsNav checkout and Unity setup as the [passage-width reference](planar-width.md).

## Random bridge damage

Open **Traversal tests → Random bridge damage**, choose a method, then click **Drop a random hole**. The scene starts with a solid deck and chooses a 32-bit seed when it opens. Each click draws a new position and size from that seed's generator. The sample uses axis-aligned rectangles with off-grid coordinates. It can remove support near either route endpoint and allows overlapping damage.

**Repair last hole** restores the last change. **Replay seed** restarts the current sequence. Repeat the same actions to get the same geometry. **New seed** starts a different sequence. Cycling the method preserves the seed and restarts with a solid deck.

This example constructs the remaining floor out of SDK box renderers and colliders at runtime. The support rectangles and navigation read the same holes. The authored graph mode cuts whole one-metre cells. Other modes use the exact rectangles. A later cut inside an already removed cell may leave that mode's collider shape unchanged.

On an edit, the scene retires the old routes, updates physical support, then queries both profiles. It validates each candidate against the current swept footprint and holds both routes back until native raycasts agree at the changed location and on a surviving floor section. If an endpoint loses support, the scene reports it separately. If a candidate route is unsafe, the scene rejects it.

```sh
pnpm test test/random-bridge.test.ts
pnpm compare:random-bridge
pnpm compare:random-bridge --seed=849769
```

The Node command generates twelve hits and one repair for each seed. It writes the generated coordinates, revisions, routes, outcome counts and measurements to `.comparison/random-bridge.json`. Pass a seed from the live menu to reproduce its geometry in Node. The runner compares safe reachability for dirty and full builds within the same raster backend. Timing includes updating navigation and checking both routes. Scene geometry, collider updates and physics rays are outside the Node timing.

Measured on Node 24.22.1, Windows x64 and Intel Core Ultra 9 275HX. Eight seeds × thirteen edits × six methods produced 1,248 checked route requests. Dirty and full builds agreed on safe reachability for every request. No unsafe candidate was found in this run.

| Method | Edit to checked routes p95 ms | Safe routes | Endpoints lost support |
| --- | ---: | ---: | ---: |
| Authored cell graph | 5.34 | 78 | 126 |
| Vector visibility | 3.12 | 116 | 92 |
| navcat dirty | 77.07 | 116 | 92 |
| Detour dirty | 20.07 | 116 | 92 |
| navcat full | 379.83 | 116 | 92 |
| Detour full | 111.68 | 116 | 92 |

The authored grid also reported four unreachable requests with both endpoints supported. The other rows report outcomes on the exact same rectangular footprints. Scene logs include the seed and patch bounds.

Local Desktop Explorer with SDK7 7.30.1 applied two live cuts and one repair with each of the six methods. The replay reproduced the first hole from seed 2563908742. A new seed, 363028664, generated different bounds. All twenty edit diagnostics confirmed the expected presence or absence of support at the changed location and a solid control section.

## Native route replays

Open **Traversal tests → Polyanya and landmass replays**. **Replay · Polyanya** overlays A* + funnel in cyan, the checked navcat shortcut in pink and Polyanya in gold. All three take the same planar triangles and endpoints. The control checks the centerline against the walkable triangles and compares geometric lengths. The fixtures describe already authored polygons. The radius metadata does not erode them. **Replay · landmass** shows the cyan open route and the gold route after closing the marked transition. A native test instantiates three independently transformed room islands and an unlinked shelf. It removes the lower gate link, removes the middle room and restores it. The recorded slabs and endpoints are kept with both sets of routes.

```sh
pnpm compare:procedural-native
pnpm compare:procedural-native --write-replays
```

The first command runs pinned release binaries and writes inputs and measurements to `.comparison/procedural-native/`. It needs a Rust toolchain. The second also refreshes the scene's replay snapshot. Standard SDK builds load the saved routes. Native Polyanya times the planar path query, while navcat's Node measurement includes endpoint projection. Their route lengths are directly comparable on the fixture. [Polyanya](https://github.com/vleue/polyanya) · [Landmass islands](https://docs.rs/landmass/0.9.3/landmass/struct.Archipelago.html)

### Running the algorithms in a creator scene

Polyanya's upstream WASM demo shows that its Rust algorithm can run on the web. A creator-scene version would need a small JS binding that accepts scene geometry and endpoints and returns path points. The standalone landmass crate is another candidate for a Rust-to-WASM binding. Its island and agent APIs are useful if a game needs the full runtime behaviour tested by landmass. The current SDK7 modular recipe implements a graph of rooms and transitions in TypeScript. [Polyanya WASM demos](https://github.com/vleue/polyanya#polyanya---compromise-free-pathfinding-on-a-navigation-mesh) · [landmass API](https://docs.rs/landmass/0.9.3/landmass/) · [Rust-to-JS bindings](https://rustwasm.github.io/docs/wasm-bindgen/)

DotsNav's implementation uses Unity DOTS. A standalone SDK7 port would need to extract the planar triangulation, obstacle updates and radius-aware search or reimplement them in TypeScript. The native reference and its shared-mesh checks are in [Changing passage width](planar-width.md).

Treat a successful WASM build as the first check. The creator integration also needs to initialize the module and return a route in the target SDK7 runtime. Validate Detour or any new WASM binding separately in Bevy Desktop and Bevy Web. [Desktop scene runtime](https://github.com/decentraland/bevy-explorer/blob/main/crates/dcl_deno/src/js/mod.rs) · [Web scene sandbox](https://github.com/decentraland/bevy-explorer/blob/main/deploy/web/engine/sandbox_worker.js)

<!-- procedural-results:begin -->
## Recorded results

All 104 Node configurations rerouted and reached the upper floor (56 box and 48 gap). v24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. Detour was initialized once before the timings. Each summary cell is the range across the seed/profile rows in milliseconds.

| Event | Method | First usable route p50 | Warm query p95 | Edit to route p50 |
| --- | --- | ---: | ---: | ---: |
| Box | Prepared rooms | 0.30–0.65 | 0.11–0.40 | 0.09–0.17 |
| Box | Direct polygons | 0.26–0.75 | 0.11–0.23 | 0.07–0.10 |
| Box | Full navcat | 14.87–22.84 | 0.11–0.33 | 15.59–21.03 |
| Box | Full Detour | 5.40–6.57 | 0.12–0.42 | 5.41–6.75 |
| Box | Detour TileCache | 9.48–11.90 | 0.12–0.22 | 0.35–0.49 |
| Box | Cell graph | 9.08–12.89 | 0.46–1.38 | 0.34–1.03 |
| Box | Cached navcat tiles | 34.46–48.34 | 0.12–0.20 | 5.21–7.89 |
| Gap | Prepared rooms | 0.26–0.50 | 0.10–0.19 | 0.08–0.12 |
| Gap | Direct polygons | 0.25–0.43 | 0.08–0.13 | 0.07–0.08 |
| Gap | Full navcat | 15.69–19.01 | 0.10–0.19 | 15.07–18.88 |
| Gap | Full Detour | 5.26–6.73 | 0.10–0.25 | 5.54–6.45 |
| Gap | Cell graph | 9.89–13.20 | 0.53–1.64 | 0.32–1.13 |
| Gap | Cached navcat tiles | 34.39–45.80 | 0.11–0.25 | 4.70–7.30 |

<details>
<summary>All 104 Node rows</summary>

| Event | Seed | Profile | Method | First usable p50 | Query p50 / p95 | Edit to route p50 | Peak update work |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| Gap | Stair loop | heavy | Prepared rooms | 0.39 | 0.11 / 0.15 | 0.12 | 0.00 |
| Gap | Stair loop | heavy | Direct polygons | 0.31 | 0.08 / 0.11 | 0.08 | 0.00 |
| Gap | Stair loop | heavy | Full navcat | 16.70 | 0.10 / 0.16 | 17.25 | 18.48 |
| Gap | Stair loop | heavy | Full Detour | 6.10 | 0.11 / 0.25 | 6.16 | 5.85 |
| Gap | Stair loop | heavy | Cell graph | 9.90 | 1.06 / 1.40 | 1.05 | 0.00 |
| Gap | Stair loop | heavy | Cached navcat tiles | 42.20 | 0.10 / 0.17 | 6.55 | 2.00 |
| Gap | Stair loop | scout | Prepared rooms | 0.50 | 0.10 / 0.18 | 0.11 | 0.00 |
| Gap | Stair loop | scout | Direct polygons | 0.43 | 0.08 / 0.13 | 0.08 | 0.00 |
| Gap | Stair loop | scout | Full navcat | 19.01 | 0.10 / 0.19 | 18.88 | 24.24 |
| Gap | Stair loop | scout | Full Detour | 6.57 | 0.10 / 0.17 | 6.45 | 6.07 |
| Gap | Stair loop | scout | Cell graph | 11.68 | 1.03 / 1.64 | 1.13 | 0.00 |
| Gap | Stair loop | scout | Cached navcat tiles | 45.80 | 0.14 / 0.21 | 7.20 | 2.32 |
| Gap | Service ladder | heavy | Prepared rooms | 0.30 | 0.08 / 0.15 | 0.09 | 0.00 |
| Gap | Service ladder | heavy | Direct polygons | 0.33 | 0.07 / 0.08 | 0.08 | 0.00 |
| Gap | Service ladder | heavy | Full navcat | 16.67 | 0.09 / 0.17 | 15.97 | 15.87 |
| Gap | Service ladder | heavy | Full Detour | 5.61 | 0.09 / 0.21 | 5.63 | 5.71 |
| Gap | Service ladder | heavy | Cell graph | 11.74 | 0.46 / 0.63 | 0.47 | 0.00 |
| Gap | Service ladder | heavy | Cached navcat tiles | 37.46 | 0.09 / 0.15 | 5.77 | 2.73 |
| Gap | Service ladder | scout | Prepared rooms | 0.35 | 0.09 / 0.19 | 0.10 | 0.00 |
| Gap | Service ladder | scout | Direct polygons | 0.25 | 0.06 / 0.08 | 0.07 | 0.00 |
| Gap | Service ladder | scout | Full navcat | 17.05 | 0.09 / 0.16 | 17.92 | 19.01 |
| Gap | Service ladder | scout | Full Detour | 6.73 | 0.10 / 0.19 | 6.03 | 6.62 |
| Gap | Service ladder | scout | Cell graph | 13.20 | 0.49 / 0.77 | 0.50 | 0.00 |
| Gap | Service ladder | scout | Cached navcat tiles | 34.39 | 0.10 / 0.25 | 4.70 | 1.92 |
| Gap | Service lift | heavy | Prepared rooms | 0.30 | 0.08 / 0.10 | 0.09 | 0.00 |
| Gap | Service lift | heavy | Direct polygons | 0.26 | 0.07 / 0.08 | 0.07 | 0.00 |
| Gap | Service lift | heavy | Full navcat | 15.69 | 0.09 / 0.10 | 15.07 | 16.01 |
| Gap | Service lift | heavy | Full Detour | 5.63 | 0.10 / 0.16 | 5.62 | 5.36 |
| Gap | Service lift | heavy | Cell graph | 9.89 | 0.33 / 0.60 | 0.32 | 0.00 |
| Gap | Service lift | heavy | Cached navcat tiles | 40.41 | 0.08 / 0.11 | 7.30 | 2.91 |
| Gap | Service lift | scout | Prepared rooms | 0.31 | 0.09 / 0.15 | 0.09 | 0.00 |
| Gap | Service lift | scout | Direct polygons | 0.30 | 0.07 / 0.09 | 0.08 | 0.00 |
| Gap | Service lift | scout | Full navcat | 16.80 | 0.09 / 0.15 | 16.92 | 17.05 |
| Gap | Service lift | scout | Full Detour | 5.26 | 0.09 / 0.10 | 5.54 | 5.67 |
| Gap | Service lift | scout | Cell graph | 12.62 | 0.35 / 0.53 | 0.35 | 0.00 |
| Gap | Service lift | scout | Cached navcat tiles | 35.48 | 0.09 / 0.17 | 6.28 | 1.89 |
| Gap | Rotated rooms | heavy | Prepared rooms | 0.26 | 0.08 / 0.11 | 0.08 | 0.00 |
| Gap | Rotated rooms | heavy | Direct polygons | 0.26 | 0.07 / 0.09 | 0.07 | 0.00 |
| Gap | Rotated rooms | heavy | Full navcat | 16.31 | 0.09 / 0.13 | 16.04 | 16.14 |
| Gap | Rotated rooms | heavy | Full Detour | 5.82 | 0.10 / 0.17 | 5.77 | 6.81 |
| Gap | Rotated rooms | heavy | Cell graph | 10.00 | 0.51 / 0.81 | 0.50 | 0.00 |
| Gap | Rotated rooms | heavy | Cached navcat tiles | 42.53 | 0.09 / 0.14 | 5.64 | 1.89 |
| Gap | Rotated rooms | scout | Prepared rooms | 0.34 | 0.09 / 0.18 | 0.09 | 0.00 |
| Gap | Rotated rooms | scout | Direct polygons | 0.29 | 0.07 / 0.11 | 0.07 | 0.00 |
| Gap | Rotated rooms | scout | Full navcat | 17.06 | 0.09 / 0.15 | 18.54 | 18.58 |
| Gap | Rotated rooms | scout | Full Detour | 5.92 | 0.09 / 0.10 | 5.82 | 5.75 |
| Gap | Rotated rooms | scout | Cell graph | 11.15 | 0.54 / 0.76 | 0.52 | 0.00 |
| Gap | Rotated rooms | scout | Cached navcat tiles | 34.83 | 0.11 / 0.15 | 5.36 | 1.90 |
| Box | Stair loop | heavy | Prepared rooms | 0.42 | 0.12 / 0.19 | 0.11 | 0.00 |
| Box | Stair loop | heavy | Direct polygons | 0.34 | 0.08 / 0.12 | 0.08 | 0.00 |
| Box | Stair loop | heavy | Full navcat | 17.12 | 0.09 / 0.12 | 17.39 | 22.62 |
| Box | Stair loop | heavy | Full Detour | 5.86 | 0.11 / 0.21 | 5.66 | 6.88 |
| Box | Stair loop | heavy | Detour TileCache | 11.49 | 0.11 / 0.22 | 0.44 | 0.10 |
| Box | Stair loop | heavy | Cell graph | 10.08 | 1.00 / 1.38 | 0.93 | 0.00 |
| Box | Stair loop | heavy | Cached navcat tiles | 45.19 | 0.10 / 0.17 | 7.43 | 2.11 |
| Box | Stair loop | scout | Prepared rooms | 0.65 | 0.15 / 0.40 | 0.17 | 0.00 |
| Box | Stair loop | scout | Direct polygons | 0.75 | 0.13 / 0.23 | 0.10 | 0.00 |
| Box | Stair loop | scout | Full navcat | 22.84 | 0.13 / 0.33 | 21.03 | 36.99 |
| Box | Stair loop | scout | Full Detour | 6.57 | 0.12 / 0.42 | 6.75 | 8.54 |
| Box | Stair loop | scout | Detour TileCache | 10.28 | 0.09 / 0.13 | 0.49 | 0.08 |
| Box | Stair loop | scout | Cell graph | 12.08 | 1.00 / 1.38 | 1.03 | 0.00 |
| Box | Stair loop | scout | Cached navcat tiles | 48.34 | 0.11 / 0.19 | 6.87 | 1.87 |
| Box | Service ladder | heavy | Prepared rooms | 0.33 | 0.08 / 0.12 | 0.09 | 0.00 |
| Box | Service ladder | heavy | Direct polygons | 0.30 | 0.07 / 0.15 | 0.07 | 0.00 |
| Box | Service ladder | heavy | Full navcat | 16.28 | 0.09 / 0.13 | 15.75 | 16.03 |
| Box | Service ladder | heavy | Full Detour | 5.40 | 0.09 / 0.26 | 5.55 | 5.47 |
| Box | Service ladder | heavy | Detour TileCache | 11.16 | 0.10 / 0.18 | 0.37 | 0.05 |
| Box | Service ladder | heavy | Cell graph | 12.02 | 0.44 / 0.61 | 0.45 | 0.00 |
| Box | Service ladder | heavy | Cached navcat tiles | 42.21 | 0.10 / 0.20 | 6.04 | 2.50 |
| Box | Service ladder | scout | Prepared rooms | 0.36 | 0.10 / 0.20 | 0.11 | 0.00 |
| Box | Service ladder | scout | Direct polygons | 0.33 | 0.08 / 0.11 | 0.08 | 0.00 |
| Box | Service ladder | scout | Full navcat | 16.18 | 0.09 / 0.15 | 16.12 | 16.87 |
| Box | Service ladder | scout | Full Detour | 5.42 | 0.09 / 0.14 | 5.41 | 5.30 |
| Box | Service ladder | scout | Detour TileCache | 9.48 | 0.09 / 0.19 | 0.35 | 0.05 |
| Box | Service ladder | scout | Cell graph | 12.89 | 0.49 / 0.85 | 0.48 | 0.00 |
| Box | Service ladder | scout | Cached navcat tiles | 34.46 | 0.09 / 0.13 | 5.21 | 1.54 |
| Box | Service lift | heavy | Prepared rooms | 0.43 | 0.13 / 0.17 | 0.13 | 0.00 |
| Box | Service lift | heavy | Direct polygons | 0.30 | 0.07 / 0.12 | 0.07 | 0.00 |
| Box | Service lift | heavy | Full navcat | 14.87 | 0.09 / 0.11 | 15.59 | 18.15 |
| Box | Service lift | heavy | Full Detour | 5.95 | 0.10 / 0.24 | 5.60 | 6.51 |
| Box | Service lift | heavy | Detour TileCache | 11.90 | 0.10 / 0.21 | 0.39 | 0.22 |
| Box | Service lift | heavy | Cell graph | 10.62 | 0.33 / 0.48 | 0.34 | 0.00 |
| Box | Service lift | heavy | Cached navcat tiles | 43.69 | 0.08 / 0.12 | 7.89 | 2.62 |
| Box | Service lift | scout | Prepared rooms | 0.32 | 0.09 / 0.16 | 0.09 | 0.00 |
| Box | Service lift | scout | Direct polygons | 0.31 | 0.07 / 0.12 | 0.08 | 0.00 |
| Box | Service lift | scout | Full navcat | 16.37 | 0.09 / 0.12 | 17.20 | 17.44 |
| Box | Service lift | scout | Full Detour | 5.93 | 0.09 / 0.18 | 5.82 | 5.82 |
| Box | Service lift | scout | Detour TileCache | 10.51 | 0.09 / 0.12 | 0.38 | 0.16 |
| Box | Service lift | scout | Cell graph | 10.96 | 0.34 / 0.46 | 0.36 | 0.00 |
| Box | Service lift | scout | Cached navcat tiles | 36.46 | 0.09 / 0.17 | 6.62 | 1.75 |
| Box | Rotated rooms | heavy | Prepared rooms | 0.30 | 0.09 / 0.11 | 0.09 | 0.00 |
| Box | Rotated rooms | heavy | Direct polygons | 0.26 | 0.07 / 0.11 | 0.08 | 0.00 |
| Box | Rotated rooms | heavy | Full navcat | 15.77 | 0.09 / 0.12 | 15.77 | 16.92 |
| Box | Rotated rooms | heavy | Full Detour | 5.69 | 0.10 / 0.12 | 5.62 | 5.49 |
| Box | Rotated rooms | heavy | Detour TileCache | 11.33 | 0.09 / 0.22 | 0.36 | 0.05 |
| Box | Rotated rooms | heavy | Cell graph | 9.08 | 0.48 / 0.62 | 0.56 | 0.00 |
| Box | Rotated rooms | heavy | Cached navcat tiles | 42.85 | 0.09 / 0.15 | 6.21 | 1.88 |
| Box | Rotated rooms | scout | Prepared rooms | 0.31 | 0.09 / 0.17 | 0.10 | 0.00 |
| Box | Rotated rooms | scout | Direct polygons | 0.30 | 0.07 / 0.12 | 0.08 | 0.00 |
| Box | Rotated rooms | scout | Full navcat | 17.44 | 0.09 / 0.16 | 17.70 | 20.19 |
| Box | Rotated rooms | scout | Full Detour | 5.80 | 0.09 / 0.22 | 5.91 | 5.87 |
| Box | Rotated rooms | scout | Detour TileCache | 9.58 | 0.09 / 0.20 | 0.35 | 0.05 |
| Box | Rotated rooms | scout | Cell graph | 10.25 | 0.51 / 0.73 | 0.51 | 0.00 |
| Box | Rotated rooms | scout | Cached navcat tiles | 35.73 | 0.09 / 0.15 | 5.26 | 1.66 |

</details>

### Local Desktop Explorer

Desktop Explorer v0.200.0-alpha-main, SDK7 7.30.1. One run per row with the scout. Millisecond clock readings can be zero for short spans. Edit time includes the wait between updates. The earlier six-mode smoke and the cached-tile checks ran separately.

| Run | Seed | Method | Event | Open (ms) | Edit to route (ms) | Update ticks |
| --- | --- | --- | --- | ---: | ---: | ---: |
| Earlier smoke | Stair loop | Prepared rooms | Box | 2 | 0 | 1 |
| Earlier smoke | Stair loop | Direct polygons | Box | 4 | 1 | 1 |
| Earlier smoke | Stair loop | Full navcat | Box | 75 | 36 | 1 |
| Earlier smoke | Stair loop | Full Detour | Box | 56 | 7 | 1 |
| Earlier smoke | Stair loop | Detour TileCache | Box | 22 | 22 | 4 |
| Earlier smoke | Stair loop | Cell graph | Box | 18 | 2 | 1 |
| Earlier smoke | Service lift | Prepared rooms | Gap | 2 | 0 | 1 |
| Earlier smoke | Service lift | Prepared rooms | Lift | 3 | — | 0 |
| Cached tiles | Stair loop | Cached navcat tiles | Box | 73 | 28 | 6 |
| Cached tiles | Stair loop | Cached navcat tiles | Gap | 40 | 23 | 6 |

### Native route evidence

Five planar controls passed, including the disconnected platform. Distances below are centerline lengths in metres on the same triangles. The p95 columns describe their separate native and Node query scopes in milliseconds.

| Planar fixture | Funnel / shortcut / Polyanya (m) | Funnel / shortcut / Polyanya p95 (ms) |
| --- | ---: | ---: |
| Across the offset island | 10.40 / 10.40 / 10.00 | 0.174 / 0.126 / 0.006 |
| Same-side shortcut | 7.71 / 7.71 / 7.71 | 0.054 / 0.057 / 0.004 |
| Around the lower corner | 5.50 / 5.50 / 5.50 | 0.013 / 0.036 / 0.003 |
| Across both diagonal bands | 12.13 / 12.13 / 12.13 | 0.026 / 0.040 / 0.009 |
| Disconnected platform | — / — / — | 0.082 / 0.040 / <0.001 |

Landmass rerouted in all eight cases, sampled the unlinked shelf and confirmed it was disconnected and rejected a route after the middle room was removed. Reattaching the room restored the route. Times are single observations from the native lifecycle runner.

| Seed | Profile | Build (ms) | Close to route (ms) |
| --- | --- | ---: | ---: |
| Stair loop | scout | 0.296 | 0.035 |
| Stair loop | heavy | 0.036 | 0.023 |
| Service ladder | scout | 0.029 | 0.021 |
| Service ladder | heavy | 0.033 | 0.020 |
| Service lift | scout | 0.037 | 0.016 |
| Service lift | heavy | 0.025 | 0.014 |
| Rotated rooms | scout | 0.027 | 0.017 |
| Rotated rooms | heavy | 0.024 | 0.016 |

Both stored route views were opened through the SDK menu in Desktop Explorer. Their calculation ran in the native and Node tools.
<!-- procedural-results:end -->
