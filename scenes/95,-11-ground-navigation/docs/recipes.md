# Ground navigation recipe bank

[Creator quick start](../README.md) · [Navigation practices](practices.md) · [Per-case performance](performance.md#per-case-performance)

The [machine-readable index](../tools/catalog/creator-recipes.json) matches English and Russian symptoms, goals and constraints. Each record includes inputs, commands, expected behavior, a failure control and direct paths to the relevant implementation. Use the case ID to find the measured workload and the verdict for each engine in the [performance report](performance.md#per-case-performance).

Run this command from the lab checkout to verify **RECIPE-RAYCAST Reject a navmesh shortcut to another floor**.

```sh
pnpm compare:catalog --case=RECIPE-RAYCAST
```

The case report is written under `.comparison/`. In Explorer the menu uses real SDK7 events for some recipes and authored controller playback for others. The index describes each mode.

## Recipe bank

All Explorer paths start at **Traversal tests → Creator recipes**. Select a group and the named example. Every recipe also has a Node case.

### SDK7 authoring

| Recipe | Explorer example | What to check |
| --- | --- | --- |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | GLB collision masks | Pointer rays hit the visible glass and physics rays hit the separate collider. The bot route clears the full collider footprint. |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | Click destination on stacked floors | Upper and lower hits select different decks at the same XZ. |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | Mirrored GLB ramp | Both composed transforms preserve the expected ramp and floor height. |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | Named patrol markers | Patrol order, marker identity and floor remain stable under creation-order changes. |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | L-shaped parcel bounds | The NPC stays in the union of the allowed parcels and crosses the valid seams. |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | Locomotion drives in-place animation | Animation follows actual motion and the gameplay root follows the same route with animation enabled or disabled. |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | Resume after fullscreen UI | The visible NPC resumes toward the same goal with a current route and bounded movement. |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | Record an Explorer navigation replay | Headless replay reproduces the same relevant events despite changed runtime entity IDs. |

### Gameplay

| Recipe | Explorer example | What to check |
| --- | --- | --- |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | Navmesh ray on two floors | Reject the horizontal shortcut to the upper polygon and use the ramp. Accept the lower shortcut when unblocked. |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | Door sweeps the waiting point | A reachable pocket stays clear during the swing. If removing its floor disconnects it, the native route search chooses the alternate lane. |
| RECIPE-CROUCH Switch NPC height for a low passage | Stand, crouch, stand | Crouch before reaching the beam, clear it with the whole body, then stand. Return to the standing profile at the goal. |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | Two turns in one long frame | Both updates traverse the two bends in order without crossing the wall. |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | Intercept a patrol upstairs | Take the nearer ascent and reach the upper meeting point by the time limit. |
| RECIPE-CONCEALED Choose a route with continuous cover | Find a route with cover | Choose the covered route when required. Choose the shorter route when the observer is absent. |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | Reversible conveyor | Switch the viable direction when the belt reverses. Take the bypass if the belt cannot be overcome. |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | Turn a long robot at a station | Use a station with enough space for the full turn and reach the requested heading. |

### Navigation APIs

| Recipe | Explorer example | What to check |
| --- | --- | --- |
| RECIPE-PATROL Patrol within a radius on the intended floor | Patrol on one floor | Every accepted point stays within the circle, on the chosen layer and reachable. Reusing the seed reproduces the series. |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | Area and portal crossings | Area mode reports transitions between areas. All-crossings adds a same-area portal. Only a path reaching the endpoint is complete. |
| RECIPE-SPILL Apply a spill to one floor only | Spill on the lower floor | Only the lower covered polygons change. The lower NPC uses an alternative and the upper route stays unchanged. |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | Coincident off-mesh actions | The same endpoints produce different action keys according to the NPC profile, including after registration order changes. |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | Keep the intermediate landing | The lower threshold preserves the intermediate polygon and enables the two-hop route. |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | Crowd velocity override | The agent moves through the pocket, holds position after reset and a zero-velocity command, and reaches the replacement goal. |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | Crowd access policies | Each agent takes only its allowed lane, and the paths swap when permissions swap. |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | Portal or wall by NPC | The same edge is a wall or a portal depending on the NPC filter. |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | Prune islands from two spawns | Keep both legal spawns and the reachable landing. Ignore decorative polygons unreachable from either seed. |

### Runtime operations

| Recipe | Explorer example | What to check |
| --- | --- | --- |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | Recover from a failed import | A failed candidate preserves the active revision and usable route. The repaired candidate publishes together. |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | Bound tile streaming | Resident tile count is bounded and retired route references become invalid. |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | Schedule urgent replans | The urgent route completes promptly, stale results are discarded and background work also advances. |

### Offline

| Recipe | Where to run | What to check |
| --- | --- | --- |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | Node | Cosmetic edit keeps the bake. Geometry and effective transform changes invalidate it and refresh the route. |

## Local acceptance and implementation notes

To verify every menu entry in Desktop Explorer, prepare and build the local acceptance preview.

```powershell
pnpm probe:prepare --creator-recipes
pnpm exec sdk-commands build --skip-install --dir .comparison/creator-recipes-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 8000 --dir .comparison/creator-recipes-sdk
```

Open the local realm `http://127.0.0.1:8000` at parcel `95,-11`. The preview uses the scene's recipe groups and launch logic and records a `[creator-recipe-acceptance]` verdict per entry. It runs the default variant for simulation fixtures at accelerated playback. The Node catalogue runs the remaining variants and the offline bake-freshness example.

For **Resume after fullscreen UI**, click **Open Explorer map** in the recipe panel. Keep the map open briefly, then close it. To run only this recipe, add `--recipe-case=RECIPE-SCENE-RESUME` to the prepare command.

The click requests the map with `openExplorerUi`. The recipe holds a local NPC after the matching `opened` event, then replans and caps the first step after the matching `closed` event. Both events come from `ExplorerUiEventsResult` and carry the request ID. `WAS_ALREADY_OPEN` means the shared Explore slot is occupied. The recipe offers a retry because that call starts no panel session. A map opened from the Explorer's own navigation has no scene request to track. [SDK open responses](https://js-sdk-toolchain.pages.dev/enums/js_runtime_apis.__system_RestrictedActions_.OpenExplorerUiResult)

Local Desktop Explorer `v0.199.0-alpha-main` verified all 28 menu recipes across the full run and the focused map rerun. The offline bake-freshness recipe runs in Node.

**SDK7 authoring** covers asset transforms and collision masks, named markers, parcel bounds, Animator, resuming from fullscreen UI, and capturing a navigation replay. The GLB mask check uses real SDK7 rays and matching authored navigation surfaces in the scene. The Node fixture decodes the GLB and checks collider clearance against the imported triangles. Regenerate that controlled asset with `pnpm exec tsx scripts/recipe-authoring-model.ts`. The bake-freshness example demonstrates an offline in-memory cache.

The L-shaped parcel fixture scales three logical parcels into the lab parcel. For **Record an Explorer navigation replay**, save the `[ground-nav-replay]` line from the scene log and run `pnpm exec tsx scripts/recipe-creator-behavior-replay.ts <trace-or-log-path>`. The recipe index gives the expected results and failure controls.

**Gameplay** includes a long update across two bends, interception on an upper gallery, routing under cover, a reversing conveyor and turning a rectangular robot at a station, alongside the three original movement recipes in the table. The ground controller, patrol forecast, line-of-sight check, belt velocity and swept footprint are scene code. The navmesh provides spatial routes where applicable. The long-update example receives authored waypoints, so its timings describe the shared controller in both columns.

**Navigation APIs** includes bounded patrol sampling, area and portal events, a one-floor area edit, coincident traversal actions, landing-region thresholds, crowd velocity override, per-agent access in one crowd, filter-specific wall segments and island pruning. The scene visualizes navcat query and crowd results. The Node runner compares pinned navcat and Detour APIs where both are available. To compare the portal-or-wall recipe on Detour, use the [optional wall-segment binding](lab.md#optional-detour-wall-segment-binding).

In the crowd override recipe, `resetMoveTarget` can leave an agent steering toward its old goal on navcat 0.4.1. The stop phase explicitly requests zero velocity until the next goal. The reset-only variant records drift. Crowd examples render measured simulation traces at 2× speed. Off-mesh examples visualize link identity and route selection.

**Runtime operations** covers atomic navigation snapshot replacement, bounded tile streaming and urgent replanning with background progress. The Node catalogue reports memory counters alongside deterministic residency and stale-reference checks. Memory counters help diagnose a run and depend on the runtime and collector. The queue budget counts work units. Profile frame time on the target client before setting a production budget.

SDK7 logs `[ground-recipe]` for the authoring examples, with ray counts and timing where applicable. The movement examples log `[ground-traversal]` with ticks and coarse script compute time. Millisecond clock readings over a short script tick are useful as diagnostics. Use batched work and the Explorer profiler for a measured SDK7 comparison.
