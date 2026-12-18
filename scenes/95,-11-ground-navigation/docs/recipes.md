# Ground navigation cookbook

[Scene and copy kits](../README.md) · [Procedural floors](procedural.md) · [Navigation practices](practices.md) · [Per-case performance](performance.md#per-case-performance)

Use this cookbook to choose a navigation approach, see its failure controls in the scene and adapt the smallest relevant example to your game. Start with the decision table below. Each recipe gives the menu path, the behavior to reproduce, the assertions and the source files. The [recipe search index](../tools/catalog/creator-recipes.json) describes the same recipes in a format tools can read.

## Choose by game problem

| What you are building or debugging | Open this first | Then inspect |
| --- | --- | --- |
| Baked floors, ramps and standard NPC movement | **Two floors · navcat + Box3D** and **Two floors · Detour + Box3D** | [Copy the kit and route a new NPC](#adapt-a-recipe-to-your-scene) |
| Box colliders on one flat floor, with server-owned NPC movement | [Bake navigation from a box blockout](blockout-navigation.md) | [Test doorway clearance, a low rail, a wall tip and a raised goal](blockout-navigation.md#check-routes-and-movement) |
| Upper and lower targets have the same XZ | [Pick the clicked floor](#recipe-click-floor) | [Reject a shortcut to the wrong floor](#recipe-raycast) and [underpass and isolated targets](lab.md#run-the-scene) |
| NPC crosses imported walls, models moved or a ramp is mirrored | [GLB collision masks](#recipe-glb-masks) | [Mirrored GLB ramp](#recipe-mirrored-glb) and [bake freshness](#recipe-bake-freshness) |
| Layout changes at the start of each round | [Procedural floors](procedural.md) | Compare prepared modules, full bake, direct polygons and a cell graph on the same three floors. |
| Doors, debris, hazards or missing floor mid-round | [Procedural edits](procedural.md#layouts-and-search) | [Swinging door](#recipe-swing-door), [one-floor spill](#recipe-spill), [failed import rollback](#recipe-import-rollback) |
| Heavy and light NPCs need different access | [Changing passage width](planar-width.md) | [Crouching](#recipe-crouch), [crowd access filters](#recipe-crowd-policy), [portal or wall](#recipe-portal-wall) |
| Jump, mantle, climb, ride, or land safely | [Traversal and recovery](#traversal-and-recovery) | [Dispatch off-mesh actions](#recipe-link-dispatch) and [preserve a landing](#recipe-bake-landing) |
| Patrol, intercept, stay under cover or traverse a belt | [Patrol on one floor](#recipe-patrol) | [Intercept](#recipe-intercept), [cover](#recipe-concealed), [conveyor](#recipe-conveyor), [named markers](#recipe-named-markers) |
| Many NPCs meet, get knocked aside or replan at once | **Opposing groups**, then [crowd metrics](performance.md#crowd-load-comparison) | [Temporary velocity](#recipe-crowd-override), [urgent replans](#recipe-urgent-replan), [bounded tile streaming](#recipe-streaming-memory) |
| A hitch or UI pause breaks movement | [Two turns in one long frame](#recipe-long-frame) | [Resume after fullscreen UI](#recipe-scene-resume) and [capture an Explorer trace](#recipe-explorer-replay) |
| Compare a different algorithm before writing an adapter | [Polyanya and landmass](procedural.md#native-route-replays) | [DotsNav/LCT](planar-width.md) and [Godot and landmass on the comparison arena](lab.md#reproduce-the-comparison) |

## Use the scene to make a choice

1. [Open Ground Navigation Lab on .zone](https://decentraland.zone/jump/?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=95,-11), or [run your checkout locally](lab.md#run-the-scene) for the menu and examples in that revision.
2. Open **Traversal tests → Two floors · navcat + Box3D**. Repeat with **Two floors · Detour + Box3D**. Both panels query the backend in the SDK runtime and run the route through Box3D. The NPC should reach the upper-floor marker and the isolated platform should be unreachable.
3. Return with **Choose another test** or **Back to comparison**, as offered by the current panel. In **Traversal tests → Creator recipes**, choose **SDK7 authoring**, **Gameplay**, **Navigation APIs** or **Runtime operations** and open the named recipe. The seven traversal simulations, procedural layouts, width test and native replays are directly under **Traversal tests**. Offline bake freshness runs from the terminal.
4. A simulation offers variants and **Run**, **Pause** and **Reset**. Use the default to learn the expected sequence, then select a blocked, interrupted or otherwise adverse variant when it is available. Live panels expose their own controls. A green result can mean the fixture correctly rejected an unsafe action or inaccessible goal.
5. Capture the exact scenario, variant, backend, input geometry, NPC dimensions and outcome. Run the matching terminal case if you need both backends, the additional variants or repeatable measurements.

The opening arena's **Switch engine** includes saved Detour, Godot and landmass routes beside live navcat. Box3D follows each route and contacts the arena geometry. **Run WASM probe** and **Two floors · Detour + Box3D** execute Detour in the scene. [Arena controls and four-backend comparison](lab.md#run-the-scene)

### What a result proves

| Evidence | How to use it |
| --- | --- |
| Live SDK7 events and queries | Check real ray hits, model transforms, movement or runtime initialization on the client you ran. Look for the panel result and logs such as `[ground-recipe]` or `[ground-procedural]`. A different client or target build needs its own smoke test. |
| Deterministic controller simulation | Follow phases and movement in a controlled fixture. Many simulations also use real planner queries for their walking legs. Confirm physics, animation, timing and multiplayer inputs in your game before relying on the controller. |
| Node catalogue | Run positive and adverse cases for navcat and Detour where supported. Use the JSON report for per-backend status and details. A reported pass is for the fixture and the layer named in the report. |
| Native reference and replay | Inspect the exact paths calculated by the native tools on fixed fixture inputs. The scene displays those recordings. Re-run the original tools when changing their input mesh or benchmarking the algorithm. |

### Test the transition, then the destination

Give each regression a fixture that proves the trigger occurred, then assert the chosen action, when it may start, and what the actor can safely do next. Change one input at a time. Include a case where two different actions can reach the same destination so that an arrival check alone would miss a wrong decision.

| Fixture | What the test asserts |
| --- | --- |
| [Two timed lifts](../test/lift-transfer.test.ts) | A rider one tick late misses the first departure and can still arrive at the same time. With navcat and Detour, the test checks the order of boarding, riding, exiting and transferring, the rider's position at the midpoint of each ride, and which rider waits on the landing. Each sampled frame also checks support and capacity. A blocked landing selects either the ramp or a stationary safe stop. |
| [Random bridge damage](../test/random-bridge.test.ts) | A generated hole cuts an intact route. All six bridge methods must reject their cached route and accept a supported detour for both actor sizes. Seeds that remove support at only the start or goal must skip the query, and repair must allow it again. |

```sh
pnpm test test/lift-transfer.test.ts test/random-bridge.test.ts
```

These Node tests exercise the same frame and route checks used by the scene. The live recipes cover client behavior such as SDK collider updates and raycasts.

## Adapt a recipe to your scene

Start with the closest recipe and decide which part of navigation needs to change. The same game can keep a navmesh for walking, use a portal graph between floors, and use a movement controller for doors, lifts and other actions.

1. **Locate the failing layer.** A valid destination and polygon corridor are the planner's job. Walking the corridor, sweeping the body, reserving a ladder and confirming landing belong to the movement controller. Doors, capabilities and goals are supplied by gameplay. Keep that split when comparing engines.
2. **Start with one actor and one goal.** Copy the SDK7 kit if you need a navigator for prepared geometry. Use its matching offline tool to bake your indexed collision surfaces. Pass scene-local XYZ in metres and use the same radius, height and clearance assumptions at bake, query and movement time.
3. **Port the mechanism.** Follow the recipe's Source links. Reuse the smallest relevant logic and its supporting types, then substitute your colliders, anchors, materials and policies. Recipe fixtures, visual panels and terminal adapters exercise the mechanism. The copy kit supplies the prepared-mesh interface. Advanced runtime examples may need imports from the pinned backend that the minimal interface does not expose.
4. **Retain a failure control.** Test one reachable goal and one case that should fail or route differently. For a moving actor, observe arrival, clearance and interruption, along with whether the planner returned a complete path.
5. **Handle changes before moving.** Attach a goal and mesh revision to a plan when geometry or permissions can change. Recheck at entry to a transition, discard work for superseded revisions and release the old navigator after a successful swap. Pause or use a safe fallback while an update is pending.
6. **Measure the part that matters.** Time startup and first route, steady-state queries, edit-to-new-route latency or full crowd updates as separate scopes. Compare the same input and success criteria. Check arrival and clearance before optimizing a timing. [Measurement checklist and per-case results](performance.md)

The kit accepts a prepared mesh and returns scene-local path points. Keep its navigator alive across queries and call dispose when the scene or mesh is retired. In the [two-floor source example](../src/navmesh/examples/two-floors.ts), the movement controller consumes the points and independently checks the upper-floor arrival.

```ts
import { openNavigation } from './navmesh/runtime.mjs'
import mesh from './navmesh/examples/mesh'
import type { Point } from './navmesh/types'

const navigator = await openNavigation(mesh)
const start: Point = [12.4, 0, 2.6]
const goal: Point = [8, 3, 11.5]
const route = navigator.route(start, goal)
if (route.status === 'complete') {
  // Feed route.points to your movement controller.
}
// Keep navigator for later queries and dispose it when you retire the mesh.
```

### Choose an engine by the failing requirement

- **navcat** is the pure JS starting point for baked walking routes and the lab's live cached-tile and custom geometry examples. Check the actual query options when you need raw polygon refs, shortcut tests or crowd filters.
- **Detour** is useful for an existing Recast pipeline, its native TileCache, or a Detour-specific query. The [creator folder](../creator/detour/) includes the patched WASM and examples for its additional wall-segment and sliced-search queries. Verify the runtime on your target Explorer.
- **Authored paths and cell graphs** are useful when movement already fits lane, room, tile or portal rules. The procedural example combines them with navmesh legs through a graph of transitions.
- **Game actions and controllers** add abilities, animation, body sweeps, timing and reservations to a plan. The same planner can drive different actions for different NPCs.

### Extend or replace one navigation layer

| What the baseline gets wrong | What to keep and what to try |
| --- | --- |
| The path is valid but the NPC snags, boards too early, or mishandles a closed door | Keep the navigator. Extend the [movement and transition recipes](#traversal-and-recovery) with the collider checks, reservations, or failure state your game needs. For a server-owned NPC, use the [same-goal repair example](authoritative-navigation.md#choose-how-to-repair-a-route) to compare a local grid or visibility route after a blocked sweep. |
| One part of the level changes repeatedly | Start with the [local tile update and full-bake baseline](procedural.md#coupled-floor-edits). Extend navcat or Detour using the existing tile and snapshot contract. Study the [layered mesh donors](future-work.md#which-approach-to-investigate) for affected-tile indexing and publication. If multiple NPC radii need to share a frequently edited floor, compare that baseline with the [DotsNav/LCT width probe](planar-width.md#what-changes-in-each-method) before porting its geometry kernel. |
| Routes on a prepared floor are too long, or queries exhaust the frame budget | Keep the collision input, endpoint checks and follower. Compare the [Polyanya reference](procedural.md#native-route-replays) with A* plus funnel on the same planar polygons. For a budget problem, measure the [patched Detour sliced query](lab.md#patched-detour-queries) before building a search that can resume over several ticks. [Static indexes and budgeted search](future-work.md#which-approach-to-investigate) |
| The level is built from rooms, lanes or cells with authored transitions | Keep the door and link rules. Compare the live [prepared-room and cell-graph recipes](procedural.md#layouts-and-search) with one full bake. Use the [landmass reference](procedural.md#native-route-replays) if room and agent lifecycle is the part you need to change. |

Make the smallest new fixture that reproduces the gap. Keep the same start, goal, floor, collider revision and body size for the baseline and the candidate. Verify a successful route and a blocked or interrupted control. For a new backend, check initialization, one real route, actual movement and cleanup in your target Explorer. [Port status and acceptance criteria](future-work.md#what-runs-today-and-what-to-port)

For example, if a new thin wall blocks a server-owned NPC, first reproduce the [thin-wall fixture](authoritative-navigation.md#what-to-check). Keep the original goal and compare the existing local grid search with the vector visibility repair. Check the full swept body before accepting the detour and retain **Both targets blocked** as the safe-stop control. Only move to a mesh rebuild comparison if the game needs subsequent queries to see that topology change. [Server movement and repair source](../src/recipes/authoritative-navigation/move-action.ts)

### Worked example for a three-floor arena

Say each round rearranges familiar rooms. The upper gallery overlaps the lower lane. Scouts can use a service ladder and a shutter can close on the main route.

1. Open **Procedural floors → Service ladder** and run both profiles. Start with **Prepared rooms · navcat** to see how a reused room mesh and a graph of transitions work together. Use **Run connector** to check the capability rule before adding the shutter.
2. Take the three parts separately. Use [room-local routing and the portal graph](../src/procedural/routes.ts) to join rooms, [floor selection](#recipe-click-floor) to retain the gallery's height and [action dispatch](#recipe-link-dispatch) for the ladder. Put the ability check on the link and use your climb controller for the movement itself.
3. Model the shutter as access on that graph if its gameplay effect is to close a whole connector. If it leaves a variable physical gap that one NPC can still cross, compare the [width fixture](planar-width.md) with your radius and approach. Pick the runtime edit recipe according to the geometry that changes. [Procedural edit choices](procedural.md#use-these-recipes-in-your-generator)
4. Re-run from the NPC's actual position just before the shutter changes. Require the scout and heavy to take legal routes and arrive on the requested deck. Try the isolated shelf and an upper-floor route whose footprint is unaffected. Record time to the next usable route and whether the follower enters the changed space before that route is ready.

## Recipe bank

All Explorer paths below start at **Traversal tests → Creator recipes**. Use the recipe's command from the lab directory with Node 24 and pnpm. The [catalogue performance report](performance.md#per-case-performance) lists all recipes by ID, plus timings and status for the available backends.

[SDK7 authoring](#sdk7-authoring) · [Gameplay](#gameplay) · [Navigation APIs](#navigation-apis) · [Runtime operations](#runtime-operations) · [Offline bake](#offline)

### SDK7 authoring

<a id="recipe-glb-masks"></a>
#### RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall

**Try it.** SDK7 authoring → GLB collision masks. Observe actual SDK physics and pointer raycasts.

Export navigation surfaces from the collider mesh selected for NPC movement. Keep a separate selection mask for interactive art. When adapting the example, use your own mesh names and test a point near each end of the wall with the real NPC radius. The fixture deliberately gives the visible and physical meshes different extents.

**Pass check.** Pointer rays hit the visible glass and physics rays hit the separate collider. The bot route clears the full collider footprint. **Failure control.** Swap the mesh classification and detect a route crossing the actual collider. Reject a corner cut even when its endpoints are outside the wall. Closing the bypass makes the goal unreachable.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-GLB-MASKS`. Decode distinct render and physical triangle sets from the supplied GLB. Check wall clearance and compare the direct, detour and disconnected routes.

**Source.** [recipe-authoring-scene.ts](../src/recipes/recipe-authoring-scene.ts) · [recipe-authoring.ts](../tools/catalog/recipe-authoring.ts) · [glass-wall.glb](../models/recipe-authoring/glass-wall.glb)

<a id="recipe-click-floor"></a>
#### RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit

**Try it.** SDK7 authoring → Click destination on stacked floors. Scripted SDK rays simulate pointer selection from fixed camera positions.

Carry the hit entity or zone key and the scene-local XYZ into the destination request. Resolve the zone to a deck and keep the requested height through endpoint projection. Preserve the active goal on a miss or an invalid floor hit. Adapt the zone map to your own clickable geometry.

**Pass check.** Upper and lower hits select different decks at the same XZ. **Failure control.** A hit on a non-target or a miss preserves the previous target. Flattening Y would misclassify the upper hit.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CLICK-FLOOR`. Feed deterministic ray hits into the same destination adapter and check the route's destination floor.

**Source.** [recipe-authoring.ts](../src/recipes/recipe-authoring.ts) · [recipe-authoring-scene.ts](../src/recipes/recipe-authoring-scene.ts) · [recipe-authoring.ts](../tools/catalog/recipe-authoring.ts)

<a id="recipe-mirrored-glb"></a>
#### RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB

**Try it.** SDK7 authoring → Mirrored GLB ramp. Open the synthetic GLB fixture and verify supports with SDK7 raycasts.

Compose node, ancestor and scene-instance transforms in order. Check the determinant of the composed transform before fixing triangle winding. Include one reflected instance and one double reflection in your exporter test, then compare the resulting route height with an explicitly authored ramp.

**Pass check.** Both composed transforms preserve the expected ramp and floor height. **Failure control.** Leave the reflected winding unchanged or flip both instances. The reference detects the lost or incorrectly oriented support.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-MIRRORED-GLB`. Read the fixture GLB and compare transformed geometry and route heights with manually expanded ramps.

**Source.** [recipe-creator-geometry.ts](../src/recipes/recipe-creator-geometry.ts) · [recipe-creator-geometry-scene.ts](../src/recipes/recipe-creator-geometry-scene.ts) · [recipe-creator-geometry.ts](../tools/catalog/recipe-creator-geometry.ts) · [recipe-creator-geometry-model.ts](../scripts/recipe-creator-geometry-model.ts) · [mirrored-ramp.glb](../models/recipe-creator-geometry/mirrored-ramp.glb)

<a id="recipe-named-markers"></a>
#### RECIPE-NAMED-MARKERS Follow the named patrol markers

**Try it.** SDK7 authoring → Named patrol markers. The fixture looks up real named SDK7 entities and composes their scene poses.

Give each marker a stable authoring name and supply an explicit sequence. Resolve the names after entities exist, compose world poses and validate each marker against the intended deck. Decide how your NPC should idle or report an error when a required marker is missing.

**Pass check.** Patrol order, marker identity and floor remain stable under creation-order changes. **Failure control.** Remove an expected name and require a missing-marker error.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-NAMED-MARKERS`. Run the marker fixture with changed creation order and with missing marker input.

**Source.** [recipe-creator-geometry.ts](../src/recipes/recipe-creator-geometry.ts) · [recipe-creator-geometry-scene.ts](../src/recipes/recipe-creator-geometry-scene.ts) · [recipe-creator-geometry.ts](../tools/catalog/recipe-creator-geometry.ts)

<a id="recipe-l-parcels"></a>
#### RECIPE-L-PARCELS Keep navigation inside L-shaped parcels

**Try it.** SDK7 authoring → L-shaped parcel bounds. The lab shows a scaled logical parcel layout within one physical parcel.

Obtain the permitted parcel coordinates and convert them to one scene-local frame. Clip surfaces to the union, retain the shared seams and bake the combined input. Check both a valid seam crossing and a tempting diagonal through the missing quadrant. The lab scales three logical parcels into one visible parcel.

**Pass check.** The NPC stays in the union of the allowed parcels and crosses the valid seams. **Failure control.** A bounding box admits a shortcut through the cutout. Eroding parcels in isolation breaks the valid seams.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-L-PARCELS`. Compare the clipped navigation geometry with a bounding rectangle and a relocated origin.

**Source.** [recipe-creator-geometry.ts](../src/recipes/recipe-creator-geometry.ts) · [recipe-creator-geometry.ts](../tools/catalog/recipe-creator-geometry.ts)

<a id="recipe-animator"></a>
#### RECIPE-ANIMATOR Drive in-place animation from actual locomotion

**Try it.** SDK7 authoring → Locomotion drives in-place animation. Watch the real Animator change between idle and walk as the route follower moves and stops.

Keep the gameplay Transform as the authoritative movement root and attach the Animator to the visual child. Choose idle or walk from actual displacement over the update, including blocked and arrival states. Try the same route with visuals enabled and disabled and compare endpoint and path.

**Pass check.** Animation follows actual motion and the gameplay root follows the same route with animation enabled or disabled. **Failure control.** A clip with root displacement or an animation state inferred from requested speed is detected by its respective check.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-ANIMATOR`. Run the shared locomotion and animation contract with the debug control for displacement.

**Source.** [recipe-creator-behavior-scene.ts](../src/recipes/recipe-creator-behavior-scene.ts) · [recipe-creator-behavior.ts](../src/recipes/recipe-creator-behavior.ts) · [recipe-creator-behavior.ts](../tools/catalog/recipe-creator-behavior.ts) · [recipe-creator-behavior-model.ts](../scripts/recipe-creator-behavior-model.ts) · [recipe-creator-behavior.glb](../models/recipe-creator-behavior.glb)

<a id="recipe-scene-resume"></a>
#### RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes

**Try it.** SDK7 authoring → Resume after fullscreen UI. Click Open Explorer map in the recipe panel, keep it open briefly, then close it.

Track the request ID from `openExplorerUi` and match the opened and closed events. After a pause, revalidate the current door or mesh revision, query from the actual position and cap the first movement step. The lab exercises a scene-requested Explorer map. Confirm this lifecycle on the client and UI flow your game uses.

**Pass check.** The visible NPC resumes toward the same goal with a current route and bounded movement. **Failure control.** Resume along the old route with the accumulated delta and detect it crossing or ignoring the changed door.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-SCENE-RESUME`. Inject a hidden interval, a door update and a long resume delta while native route queries use the new mesh.

**Source.** [recipe-creator-behavior-scene.ts](../src/recipes/recipe-creator-behavior-scene.ts) · [recipe-creator-behavior.ts](../src/recipes/recipe-creator-behavior.ts) · [recipe-creator-behavior.ts](../tools/catalog/recipe-creator-behavior.ts)

<a id="recipe-explorer-replay"></a>
#### RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node

**Try it.** SDK7 authoring → Record an Explorer navigation replay. Choose the recording example and copy its tagged trace from the Explorer scene log.

Capture accepted destination, query, result and world-change events with a stable actor key, ordered ticks and a geometry fingerprint. Keep one failing trace and one passing trace alongside your fixture. Generate runtime entity IDs afresh when replaying. The replay restores the recorded navigation inputs and reruns their checks.

**Pass check.** Headless replay reproduces the same relevant events despite changed runtime entity IDs. **Failure control.** Reject traces with a stale geometry fingerprint, unsupported format or invalid event order.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-EXPLORER-REPLAY`. Run pnpm exec tsx scripts/recipe-creator-behavior-replay.ts <trace-or-log-path> with a captured JSON file or Explorer log.

**Source.** [recipe-creator-behavior-scene.ts](../src/recipes/recipe-creator-behavior-scene.ts) · [recipe-creator-behavior-replay.ts](../src/recipes/recipe-creator-behavior-replay.ts) · [recipe-creator-behavior-replay.ts](../scripts/recipe-creator-behavior-replay.ts) · [recipe-creator-behavior.ts](../tools/catalog/recipe-creator-behavior.ts)

### Gameplay

<a id="recipe-raycast"></a>
#### RECIPE-RAYCAST Reject a navmesh shortcut to another floor

**Try it.** Gameplay → Navmesh ray on two floors, with live navcat queries and deterministic follower playback.

Project the target on the requested floor, retain its polygon reference and check where the ray ends. Accept an unobstructed shortcut only if it reaches that reference. Send cross-floor or blocked cases to the normal corridor search. Test a same-floor wall in addition to the stacked-floor false positive.

**Pass check.** Reject the horizontal shortcut to the upper polygon and use the ramp. Accept the lower shortcut when unblocked. **Failure control.** A wall blocks the same-floor shortcut even when the target polygon is on the correct deck.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-RAYCAST`. Run the upper, lower and wall variants of the catalogue case.

**Source.** [recipe-runtime.ts](../src/recipes/recipe-runtime.ts) · [recipe-runtime-support.ts](../src/recipes/recipe-runtime-support.ts) · [recipe-runtime.ts](../tools/catalog/recipe-runtime.ts)

<a id="recipe-swing-door"></a>
#### RECIPE-SWING-DOOR Wait outside a swinging door's arc

**Try it.** Gameplay → Door sweeps the waiting point, with live navcat queries and an analytic controller.

Mark a waiting pocket outside the swept door leaf, expanded by the NPC footprint. Check the entire swing and verify the pocket is still reachable on the current mesh. If the pocket disappears or becomes isolated, query the alternate lane from the NPC's current position.

**Pass check.** A reachable pocket stays clear during the swing. If removing its floor disconnects it, the native route search chooses the alternate lane. **Failure control.** Checking only the open and closed angles leaves a location inside the swept leaf. Remove the pocket floor to exercise real route fallback.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-SWING-DOOR`. Run the safe pocket, physically disconnected pocket and unsafe endpoints variants.

**Source.** [recipe-runtime.ts](../src/recipes/recipe-runtime.ts) · [recipe-runtime.ts](../tools/catalog/recipe-runtime.ts)

<a id="recipe-crouch"></a>
#### RECIPE-CROUCH Switch NPC height for a low passage

**Try it.** Gameplay → Stand, crouch, stand, with live navcat queries and an analytic controller.

Prepare standing and crouching profiles, mark the entrance and exit of the low section, and switch shape before entering. Stay crouched until the rear of the body clears the beam. Recheck the next stance against support and headroom. Keep a standing bypass for NPCs without this ability.

**Pass check.** Crouch before reaching the beam, clear it with the whole body, then stand. Return to the standing profile at the goal. **Failure control.** Disable crouch, lower the roof below crouching height or inject a route with a roof waypoint. The controller detects invalid support or clearance and takes the standing bypass.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CROUCH`. Run enabled, disabled, too-low and wrong-floor variants with both engines. Check the observed capsule movement in three dimensions.

**Source.** [recipe-runtime.ts](../src/recipes/recipe-runtime.ts) · [recipe-runtime.ts](../tools/catalog/recipe-runtime.ts)

<a id="recipe-long-frame"></a>
#### RECIPE-LONG-FRAME Preserve two turns in a long frame

**Try it.** Gameplay → Two turns in one long frame. Scripted movement and swept geometry checks.

Track the next waypoint and consume a movement budget segment by segment. Sweep each piece in sequence when a single large frame crosses several waypoints. Compare the result with short fixed steps and cap catch-up work where your game has rapidly changing obstacles.

**Pass check.** Both updates traverse the two bends in order without crossing the wall. **Failure control.** Advance directly along the chord between endpoints. The swept check detects the cut.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-LONG-FRAME`. Compare one long update with equivalent short updates against the same swept-capsule oracle.

**Source.** [recipe-gameplay.ts](../src/recipes/recipe-gameplay.ts) · [recipe-gameplay-motion.ts](../src/recipes/recipe-gameplay-motion.ts) · [recipe-gameplay.ts](../tools/catalog/recipe-gameplay.ts)

<a id="recipe-intercept"></a>
#### RECIPE-INTERCEPT Intercept a patrol on the upper gallery

**Try it.** Gameplay → Intercept a patrol upstairs. Routes use navcat where applicable. The scene shows the authored controller and its checks.

Forecast a small set of future patrol points with floor IDs. Estimate route travel time to each point and choose an intercept that can arrive before the target. Refresh the forecast when the patrol is interrupted. Leave direct pursuit as a control and test both stationary and moving targets.

**Pass check.** Take the nearer ascent and reach the upper meeting point by the time limit. **Failure control.** Chase the current position and miss the moving target. A stationary target should stay a lower-floor goal.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-INTERCEPT`. Compare predictive, reactive and stationary variants using native navmesh routes.

**Source.** [recipe-gameplay.ts](../src/recipes/recipe-gameplay.ts) · [recipe-gameplay-routes.ts](../src/recipes/recipe-gameplay-routes.ts) · [recipe-gameplay.ts](../tools/catalog/recipe-gameplay.ts)

<a id="recipe-concealed"></a>
#### RECIPE-CONCEALED Choose a route with continuous cover

**Try it.** Gameplay → Find a route with cover. Routes use navcat where applicable. The scene shows the authored controller and its checks.

Use the planner to propose walkable alternatives, then apply an exposure rule along each route. Sample the line of sight along the segments at a resolution appropriate to the cover geometry or use a continuous test. Keep the no-observer case so the shorter route remains available when concealment is irrelevant.

**Pass check.** Choose the covered route when required. Choose the shorter route when the observer is absent. **Failure control.** Remove the screen while keeping the observer. Reject both routes when each has an exposed segment.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CONCEALED`. Compare covered, unobserved and no-cover variants. The controller evaluates geometric visibility along the candidate paths.

For choosing the destination itself, run **Choose a reachable shelter** under **Traversal tests**. It compares nearest-point selection with complete-route checks, exclusive claims and revalidation after a shelter closes. [Shelter walkthrough and measurements](creator-scenarios.md#choose-a-reachable-shelter)

**Source.** [recipe-gameplay.ts](../src/recipes/recipe-gameplay.ts) · [recipe-gameplay-routes.ts](../src/recipes/recipe-gameplay-routes.ts) · [recipe-gameplay.ts](../tools/catalog/recipe-gameplay.ts)

<a id="recipe-conveyor"></a>
#### RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs

**Try it.** Gameplay → Reversible conveyor. Routes use navcat where applicable. The scene shows the authored controller and its checks.

Treat the belt as a directed transition with a speed budget. Compare the NPC's attainable speed with belt speed, update access when the belt reverses and keep a normal bypass. A belt where progress is impossible in one direction should remain blocked in that direction even if its navmesh is connected.

**Pass check.** Switch the viable direction when the belt reverses. Take the bypass if the belt cannot be overcome. **Failure control.** Without a bypass, report the opposing direction as unreachable. Stopping the conveyor restores both directions.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CONVEYOR`. Compare forward, reversed, stopped and no-bypass variants.

**Source.** [recipe-gameplay.ts](../src/recipes/recipe-gameplay.ts) · [recipe-gameplay-routes.ts](../src/recipes/recipe-gameplay-routes.ts) · [recipe-gameplay.ts](../tools/catalog/recipe-gameplay.ts)

<a id="recipe-robot-turn"></a>
#### RECIPE-ROBOT-TURN Test a long robot's turn at a station

**Try it.** Gameplay → Turn a long robot at a station. Routes use navcat where applicable. The scene shows the authored controller and its checks.

Use ground routing to reach candidate stations and sweep the rectangular footprint through the requested rotation before selecting one. Validate the whole turn and final heading. For arbitrary shapes or unrestricted turning, build a separate footprint-aware motion check and use this case to test it.

**Pass check.** Use a station with enough space for the full turn and reach the requested heading. **Failure control.** Both axis-aligned poses fit the narrow bay but the rectangular rotation collides. A small circular footprint fits.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-ROBOT-TURN`. Compare the wider station, narrow-only fixture and circular footprint control.

**Source.** [recipe-gameplay.ts](../src/recipes/recipe-gameplay.ts) · [recipe-gameplay-motion.ts](../src/recipes/recipe-gameplay-motion.ts) · [recipe-gameplay.ts](../tools/catalog/recipe-gameplay.ts)

### Navigation APIs

<a id="recipe-patrol"></a>
#### RECIPE-PATROL Patrol within a radius on the intended floor

**Try it.** Navigation APIs → Patrol on one floor. Native navcat query or crowd simulation with visualization of its result.

Sample candidates around the resolved start polygon, then apply an exact world-distance check, the floor rule and a complete path query. Set a bounded number of retries and define an idle result when no candidate survives. Carry the random seed when reproducing a patrol bug.

**Pass check.** Every accepted point stays within the circle, on the chosen layer and reachable. Reusing the seed reproduces the series. **Failure control.** A long eligible polygon can produce a raw sample outside the radius. Excluding the final distance check exposes it.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-PATROL`. Sample using the nearest start ref and validate distance, layer and reachable route for accepted points.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-query.ts](../src/recipes/recipe-engine-query.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-area-waypoints"></a>
#### RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings

**Try it.** Navigation APIs → Area and portal crossings. Native navcat query or crowd simulation with visualization of its result.

Use the straight-path option that matches the event you need. Area crossings suit terrain or gameplay changes. All crossings retain same-area portal changes. Check the final endpoint and truncation status after extracting the points, especially when your buffers limit path size.

**Pass check.** Area mode reports transitions between areas. All-crossings adds a same-area portal. Only a path reaching the endpoint is complete. **Failure control.** A short output buffer retains a full corridor but loses the endpoint.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-AREA-WAYPOINTS`. Compare plain, area-crossing, all-crossing and capped straight-path extraction with named options.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-query.ts](../src/recipes/recipe-engine-query.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-spill"></a>
#### RECIPE-SPILL Apply a spill to one floor only

**Try it.** Navigation APIs → Spill on the lower floor. Native navcat query or crowd simulation with visualization of its result.

Find candidate polygons with a narrow vertical query, check floor identity and footprint overlap, then apply the cost or flag only to the accepted polygons. Invalidate routes that used the old policy. Query both the edited deck and an overlapping deck after the change.

**Pass check.** Only the lower covered polygons change. The lower NPC uses an alternative and the upper route stays unchanged. **Failure control.** Widen the query vertically without checking layers. This change incorrectly reaches upper polygons.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-SPILL`. Query candidate polygons and exact-filter the intended layer before applying a cost change.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-query.ts](../src/recipes/recipe-engine-query.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-link-dispatch"></a>
#### RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links

**Try it.** Navigation APIs → Coincident off-mesh actions. Native navcat query or crowd simulation with visualization of its result.

Register stable action keys with link refs or your own mapping. Store the selected link in the plan and dispatch the corresponding executor when the NPC reaches its entry. Use current permissions and geometry before starting, particularly when a jump and a lift share endpoints.

**Pass check.** The same endpoints produce different action keys according to the NPC profile, including after registration order changes. **Failure control.** Dispatching by nearest coordinates picks the same action for both profiles.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-LINK-DISPATCH`. Query from each profile and resolve the traversed link identity instead of inferring it from coordinates.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-topology.ts](../src/recipes/recipe-engine-topology.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-bake-landing"></a>
#### RECIPE-BAKE-LANDING Preserve an intermediate landing during bake

**Try it.** Navigation APIs → Keep the intermediate landing. Native navcat query or crowd simulation with visualization of its result.

Bake your small platform with several region thresholds at the same cell size. Check first that the landing polygon exists and then that both transition links attach to it. A geometry fix and a link fix solve different failures. Keep a fixture with the links disabled to separate them.

**Pass check.** The lower threshold preserves the intermediate polygon and enables the two-hop route. **Failure control.** Increasing the threshold removes the intermediate surface. Removing just the links preserves it but leaves the route disconnected.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-BAKE-LANDING`. Bake below and above a region threshold and test the refs and route separately.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-topology.ts](../src/recipes/recipe-engine-topology.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-crowd-override"></a>
#### RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd

**Try it.** Navigation APIs → Crowd velocity override. Native navcat query or crowd simulation with visualization of its result.

Keep the crowd alive while changing control mode. Issue the temporary velocity, reset target intent, explicitly hold zero velocity and assign the replacement target once the hold completes. On the pinned navcat version the reset-only variant can drift. Recreate the stop window when upgrading.

**Pass check.** The agent moves through the pocket, holds position after reset and a zero-velocity command, and reaches the replacement goal. **Failure control.** Compare no lateral override, no reset, and reset without the zero-velocity hold. Record drift during the stop window.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CROWD-OVERRIDE`. Use native target, velocity, reset and explicit zero-velocity hold in a persistent crowd.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-crowd.ts](../src/recipes/recipe-engine-crowd.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-crowd-policy"></a>
#### RECIPE-CROWD-POLICY Route one crowd with per-agent access policies

**Try it.** Navigation APIs → Crowd access policies. Native navcat query or crowd simulation with visualization of its result.

Assign a filter per agent or capability class, including during start and destination projection. Apply a filter change before replanning those agents and keep their current positions. Verify both routes in one crowd and swap permissions without swapping start positions.

**Pass check.** Each agent takes only its allowed lane, and the paths swap when permissions swap. **Failure control.** Sharing one filter incorrectly sends both agents down the same allowed lane.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-CROWD-POLICY`. Compare two policies in one crowd, then swap them. Use engine-specific filter and projection adapters.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-crowd.ts](../src/recipes/recipe-engine-crowd.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-portal-wall"></a>
#### RECIPE-PORTAL-WALL Classify a portal as a wall per NPC

**Try it.** Navigation APIs → Portal or wall by NPC. Native navcat query or crowd simulation with visualization of its result.

Classify the same edge with the same filter used to steer and plan that NPC. For live creator code, the navcat example supplies the query. The Detour comparison uses the optional wall-segment binding. Keep a permissive filter as a negative control for an agent with restricted access.

**Pass check.** The same edge is a wall or a portal depending on the NPC filter. **Failure control.** A shared permissive filter reports the doorway as open for both agents.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-PORTAL-WALL` runs navcat and the included patched Detour on the same fixture.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-topology.ts](../src/recipes/recipe-engine-topology.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

<a id="recipe-prune-islands"></a>
#### RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns

**Try it.** Navigation APIs → Prune islands from two spawns. Native navcat query or crowd simulation with visualization of its result.

Seed reachability from every legitimate spawn and follow only enabled directed links. Keep the landing of a reachable one-way transition. Validate normal nearest-poly searches after pruning so an ignored decorative island cannot still attract an agent.

**Pass check.** Keep both legal spawns and the reachable landing. Ignore decorative polygons unreachable from either seed. **Failure control.** Omitting a legal seed loses its valid region. Treating links as bidirectional keeps an unreachable island.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-PRUNE-ISLANDS`. Run native directed reachability or pruning and validate nearest-poly candidates under the normal query filter.

**Source.** [recipe-engine.ts](../src/recipes/recipe-engine.ts) · [recipe-engine-topology.ts](../src/recipes/recipe-engine-topology.ts) · [recipe-engine-navcat.ts](../src/recipes/recipe-engine-navcat.ts) · [recipe-engine.ts](../tools/catalog/recipe-engine.ts) · [recipe-engine-detour.ts](../tools/catalog/recipe-engine-detour.ts)

### Runtime operations

<a id="recipe-import-rollback"></a>
#### RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import

**Try it.** Runtime operations → Recover from a failed import. Inspect the navcat snapshot used after a failed import and after the repaired retry.

Stage all candidate tiles and links, open test routes on the staged snapshot and switch the active revision only after the full batch validates. Dispose failed candidates and preserve the current mesh and route revision. In your game, log the rejected tile and the first valid route after retry.

**Pass check.** A failed candidate preserves the active revision and usable route. The repaired candidate publishes together. **Failure control.** Expose partial staged state and observe a route assembled from inconsistent revisions.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-IMPORT-ROLLBACK`. Import genuine tile artifacts into a separate candidate and record import/setup and queries.

**Source.** [recipe-creator-ops.ts](../src/recipes/recipe-creator-ops.ts) · [recipe-creator-ops-tiles.ts](../src/recipes/recipe-creator-ops-tiles.ts) · [recipe-creator-ops.ts](../tools/catalog/recipe-creator-ops.ts) · [recipe-creator-ops-detour.ts](../tools/catalog/recipe-creator-ops-detour.ts)

<a id="recipe-streaming-memory"></a>
#### RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits

**Try it.** Runtime operations → Bound tile streaming. The native navcat fixture tracks tile residency as the window moves. Process memory counters are available in Node.

Define a tile residency window and a lifetime for references to evicted tiles. Project or replan any route that refers to an old revision. Repeat the same loading loop more than once and track resident tiles and stale refs. Use Node heap counters for fixture diagnostics and the target client's profiler for its memory budget.

**Pass check.** Resident tile count is bounded and retired route references become invalid. **Failure control.** Disable eviction or retain obsolete ownership. The independent residency or reference check detects the growth.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-STREAMING-MEMORY`. Record tile count, stale references, phase durations and process memory counters. Treat memory samples as diagnostics.

**Source.** [recipe-creator-ops.ts](../src/recipes/recipe-creator-ops.ts) · [recipe-creator-ops-tiles.ts](../src/recipes/recipe-creator-ops-tiles.ts) · [recipe-creator-ops.ts](../tools/catalog/recipe-creator-ops.ts) · [recipe-creator-ops-detour.ts](../tools/catalog/recipe-creator-ops-detour.ts)

<a id="recipe-urgent-replan"></a>
#### RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work

**Try it.** Runtime operations → Schedule urgent replans. Watch the urgent and background work advance with navcat routes in the same scene.

Tag queued work with goal and mesh revisions, give urgent requests a bounded quota and reserve some processing for background work. Reject stale completions at publication even when their query succeeded. Measure latency in ticks and elapsed time under representative NPC counts.

**Pass check.** The urgent route completes promptly, stale results are discarded and background work also advances. **Failure control.** FIFO misses the urgent latency target. The priority variant must also show background completion while urgent work is queued.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-URGENT-REPLAN`. Compare FIFO and bounded priority scheduling while native queries perform the work.

**Source.** [recipe-creator-ops.ts](../src/recipes/recipe-creator-ops.ts) · [recipe-creator-ops.ts](../tools/catalog/recipe-creator-ops.ts)

### Offline

#### Bake navigation from a box blockout

Start with the copy kit's synthetic floor, doorway, rail and thin wall. Bake the same boxes your controller uses and check the routes with the kit CLI. Run the Multiplayer Server recipe to see a swept NPC body reject a closing door and report the failure to HTN. [Box blockout](blockout-navigation.md) · [Multiplayer Server recipe](authoritative-navigation.md)

<a id="recipe-bake-freshness"></a>
#### RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place

**Try it.** Run the Node catalogue. The fixture exercises an in-memory cache keyed by the physical geometry and bake settings.

Put a fingerprint of transformed collision triangles, parcel clipping and bake settings beside each saved mesh. Use the same canonical inputs during lookup and generation, and publish the new artifact only after running the route check. Persistent caching and deployment invalidation belong in your asset pipeline. This fixture implements an in-memory cache.

**Pass check.** Cosmetic edit keeps the bake. Geometry and effective transform changes invalidate it and refresh the route. **Failure control.** Cache by file path alone and observe the stale route. Hash raw asset bytes and observe the needless rebuild on repaint.

**Reproduce.** `pnpm compare:catalog --case=RECIPE-BAKE-FRESHNESS`. Run the catalogue. Compare a material-only edit, a collider edit and a moved instance under the same asset name.

**Source.** [recipe-authoring.ts](../tools/catalog/recipe-authoring.ts) · [recipe-authoring-model.ts](../scripts/recipe-authoring-model.ts)

## Traversal and recovery

Open these fixtures directly under **Traversal tests**. Start with the successful variant, then run the interruption or blocked variant. Check the transition phase and the final state. An NPC that safely waits, retreats or declines a jump may correctly pass. For the terminal comparison use the same controllers and assertions with reference, navcat and Detour approaches. The runner covers 36 variants and records native link checks separately in `.comparison/traversal-node.json`. [Traversal comparison and SDK preview](lab.md#compare-traversal-planners)

| Scene example | Variant to try | Pattern to take into a game |
| --- | --- | --- |
| **Run-up and crouch jump** | **Build speed from rest**, then **Run-up obstructed** or **Beam blocks standing**. | Pick an approach that can deliver the required launch velocity and stance. Recheck the lip, overhead clearance and space to accelerate before committing. [Jump fixture](../src/traversal/fixtures/jumps.ts) |
| **Chained jumps** | **Room to brake**, then **Landing too short**. Compare the close waypoints at 30 and 60 Hz. | Confirm support and braking distance after the first landing before queuing the next jump. Keep a safe stop when there is insufficient approach space for jump two. [Jump fixture](../src/traversal/fixtures/jumps.ts) |
| **Ledges and vault clearance** | **Clear vault**, **Target ledge blocked**, then the opening-height variants. | Check intended grip, capsule clearance and landing independently. Recheck the grip if the geometry changes after planning. [Mantle fixture](../src/traversal/fixtures/mantles.ts) |
| **Contested ladder** | **Two per end**, reverse update order, then **Timeout and retreat**. | Reserve exclusive use at the entrance, test approach direction and dismount space, and release reservations on completion, timeout or cancellation. [Ladder fixture](../src/traversal/fixtures/ladder.ts) |
| **Elevator and empty shaft** | **Cabin is docked now**, **Wait for the arriving cabin**, then **Service stops during the wait**. | Treat entry, ride, exit and fallback as separate phases. Board only when the cabin is present. Invalidate a waiting plan when service changes and query the stairs. [Elevator fixture](../src/traversal/fixtures/elevator.ts) |
| **Interrupted jump** | Compare **Cancel before takeoff** and **Cancel in the air**. Also try **Landing disappears** and **Delayed landing probe**. | Before takeoff, cancel or replan on the floor. After takeoff, keep a recovery owner until support returns. Accept a probe only for the active action and revision. [Recovery fixture](../src/traversal/fixtures/recovery.ts) |
| **Grip transfer across a shaft** | **Two connected grips**, then **Transfer link disabled** and **Rotating grip and release**. | Track intermediate grips and their poses on moving geometry. Preserve the release pose and validate the receiving grip before resuming normal ground movement. [Grip transfer fixture](../src/traversal/fixtures/mantles.ts) |
| **Remote landing pads** | Two guests occupy separate pads while the observer runs native queries. Move only the guest on the left. | Inspect hit position and collision mask when two remote avatars share an ID sentinel or omit the ID. Keep the occupied pad excluded after the other is freed. [Exact realm steps and one-guest smoke](lab.md#remote-landing-pads) |

Combine these actions with the [off-mesh recipe](#recipe-link-dispatch). The planner reports which action to take. The executor owns the approach, valid entry conditions, physical movement and recovery. Competing actions should share a reservation or priority rule wherever they use the same contact or landing zone.

## Find more cases beyond the menu

The [full case manifest](../tools/catalog/manifest.json) names 164 cases. It includes the 29 cookbook recipes, one of which is offline. The 104 procedural runs and the planar-width comparison are separate reports. Use the manifest to look for a narrower regression when a menu recipe is similar to your game but its assertion is too broad. The [complete results table](performance.md#per-case-performance) maps each case to its tested layer, backends and recorded verdict.

| Problem family | What the catalogue goes deeper on | Where to look |
| --- | --- | --- |
| Geometry and navmesh queries | Wrong storey, projection limits, narrow clearances, portals at seams, holes, degenerate triangles, per-area cost, incomplete paths and invalidated references | [Ground fixtures](../tools/catalog/ground.ts), [native regressions](../tools/catalog/native-regressions.ts), [topology](../tools/catalog/topology.ts) |
| Doors, moving access and tile changes | A late closure, two adjacent doors, a moving docking bridge, debris across tile borders, obstacle queue limits and stale work | [Door timing](../tools/catalog/ground-door.ts), [independent doors](../tools/catalog/ground-door-pair.ts), [live obstacles](../tools/catalog/live-obstacles.ts), [revision cases](../tools/catalog/revisions.ts) |
| Grid search, time and groups | Blocked corners, waiting and scheduled access, opposite traffic, passing bays, cyclic movement and goal occupancy | [Grid cases](../tools/catalog/grid.ts), [time and crowd fixtures](../tools/catalog/time-crowd.ts), [crowd load report](performance.md#crowd-load-comparison) |
| Off-mesh execution and recovery | State at launch, braking, interruption before or after launch, stale completion, blocked exits, transfer and fall recovery | [Traversal controllers](../src/traversal/registry.ts), [advanced action cases](../tools/catalog/advanced-actions.ts), [execution cases](../tools/catalog/execution.ts) |
| Engine integration and asset events | Raycast completion and stale poses, GLTF loading, parent transforms, SDK collision masks and remote occupancy | [SDK collision and transform preview](lab.md#check-live-sdk7-collisions-and-transforms), [remote landing pads](lab.md#remote-landing-pads), [SDK7 authoring](#sdk7-authoring) |

### Search and reproduce

From the lab directory, search the recipe index and the full manifest for the symptom. Open the surrounding entry to get its title and source paths. A result in the performance table may refer to an engine-specific variant or a custom WASM build, so check the setup above the table.

```sh
rg -in 'wrong floor|identical XZ' tools/catalog/creator-recipes.json tools/catalog/manifest.json
# E01 Two floors with identical XZ coordinates
pnpm compare:catalog --case=E01
# RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit
pnpm compare:catalog --case=RECIPE-CLICK-FLOOR --verify-only
pnpm compare:traversal
```

A measured single-case run writes a JSON and Markdown report under `.comparison/catalog-<case>` with the respective extensions. The verify-only mode runs the checks without measured trials and writes `.comparison/catalog-verification-<case>.json`. Compare expected and adverse outcomes. A passing adverse case means its invalid input or unsafe movement was detected. An unsupported result flags an API or binding gap. A not-applicable result records a backend-specific assumption and its reason. [Case timing methodology](performance.md#per-case-performance)

### If your combination is missing

1. Reduce it to one geometry change or movement constraint. Record start and goal XYZ, floor IDs, NPC dimensions, active link, mesh revision and event order. For a physics or multiplayer discrepancy, also include the client build and an actual ray or event trace.
2. Find the closest recipe for each layer. For example, a procedural shooter with a narrow vent and a door that changes mid-round can start with prepared rooms, use the crouch controller for the vent and use the door recipe to decide whether the change updates a portal or physical geometry.
3. Keep the pieces isolated long enough to locate the first failure. Check that the planner selects a valid deck and link, then check that the controller can complete the movement with the current geometry. Add a forbidden endpoint, failed update or interrupted traversal to the same fixture.
4. Replay the recorded event order under both relevant backends where their APIs permit it. Vary one dimension at a time such as radius, cell size, timestep, door timing or agent count. After the small reproduction is stable, re-run it inside your game and on the target Explorer.
5. If both backends fail the same check, identify whether the gap is in the search, movement controller or game rules. For example, missed lift departures point to scheduling, while slow repairs for several NPC radii point to the geometry update. Follow the [capability guide](future-work.md#which-approach-to-investigate) to the closest baseline and alternative.

The procedural demo uses four three-floor layouts and one changing passage. Larger generated layouts with many simultaneous edits and agents need their own combined stress test. The bank contains separate fixtures for several of those ingredients. Flight and swimming need their own movement models. [Procedural fixtures and measured limits](procedural.md#layouts-and-search)

The [new fixture list](future-work.md#new-gameplay-and-stress-fixtures) gives starting cases and pass criteria for combinations the lab has yet to exercise. The [port matrix](future-work.md#what-runs-today-and-what-to-port) explains what you can run in SDK7, which references you can replay, and which live bindings still need work. Check [current coverage](coverage-audit.md) before treating a comparison as a result on your client.

### Give your coding agent a concrete task

Share the live menu path or exact case name, the Source links in that recipe, your collider settings, NPC profile and target runtime. Include what should happen when the route is impossible. Here is a starting brief you can adapt.

> Add ground navigation to my SDK7 scene. Start with the cookbook recipe for the symptom below. Use the recipe's linked source and identify which logic belongs to the query, the movement controller and the game rules. Ask me only for missing inputs that change the solution. Verify the supplied start and goal on the intended floor, then run the negative control. Report the backend, case name, target client, route outcome and remaining gap. If no recipe matches, use the future-work guide to choose the closest baseline and make a small reproducible fixture for the difference before proposing a port.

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

SDK7 logs `[ground-recipe]` for live recipe panels, with ray counts and timing where applicable. The movement simulations log `[ground-traversal]` with case IDs, ticks and coarse script compute time. Short ticks can round to zero. Use batched work or the Explorer profiler to measure a target client.
