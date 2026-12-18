# Ground Navigation Lab reference

[Creator quick start](../README.md) · [Recipe bank](recipes.md) · [Performance](performance.md) · [Research and maintenance](research/)

Run the commands in this guide from the Ground Navigation Lab directory with Node 24.

## Maintain a recipe or benchmark

Use the check for the layer you changed. Preserve the manifest entry, an expected success and an adverse control. Use the same input and expectations when comparing backends.

| Change | Start in the source | Verify and keep |
| --- | --- | --- |
| New catalogue case or creator recipe | Register the case in the [manifest](../tools/catalog/manifest.json) and its Node implementation. Follow the [worked example](#trace-the-clicked-floor-recipe) for the recipe index, menu and expectation. | Run `pnpm compare:catalog --case=<case-id> --verify-only` for correctness. Run a measured comparison and update the records before invoking `pnpm verify:handoff`. Capture the menu verdict for an Explorer recipe. |
| Traversal action or movement controller | Find the fixture in the [traversal registry](../src/traversal/registry.ts) and its [catalogue coverage mapping](../src/traversal/catalog-coverage.ts). | Run `pnpm test test/traversal.test.ts` and `pnpm compare:traversal`. Use `[ground-traversal]` for scene phases and `[traversal-compare]` for the dedicated SDK preview. |
| Creator kit or prepared mesh | Change the [runtime adapter](../src/navmesh) or the [kit generator](../scripts/package-navmesh.mjs) and review the offline bake inputs. | Run `pnpm navmesh:pack --verify` and `pnpm navmesh:check-kits`. Run both copied starters on the target client when the runtime changes. Save the `[navmesh-two-floors]` verdict and timings. |
| Procedural or native backend experiment | Start with the [procedural documentation](procedural.md#reproduce-the-measurements) or [planar-width probe](planar-width.md#reproduce). | Keep the input geometry, runtime version, raw results and replay snapshot together. Capture `[ground-procedural]` for the live procedural scene and record the tested SDK client. |
| SDK-only physics, input or multiplayer | Use the [SDK integration probe](#check-live-sdk7-collisions-and-transforms) or [remote landing recipe](#remote-landing-pads). | Capture the local and two-guest runs separately. Keep the log prefix, revision and run identity with the verdict. See [choose live evidence](#choose-live-evidence). |
| Published performance table | Start with the [existing measurement recipe](performance.md#reproduce-and-retain-measurements). | Keep raw timing alongside its fixture, variant, engine and client versions. Separate unsupported or inapplicable entries from measured passes. |

For stock smoke and the complete navcat/Detour catalogue, use the [catalogue reproduction guide](reproduce-catalogue.md). Preserve structured, shareable test inputs and outputs with the corresponding report. Keep temporary client logs used for local diagnosis outside the report.

### Trace the clicked-floor recipe

Use **RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit** as a complete example of how an entry reaches both the comparison and the scene. The case checks two destinations at the same XZ. They must route to different Y coordinates.

1. **Name and discovery.** The [manifest](../tools/catalog/manifest.json) owns the stable ID, title and suite. The [recipe index](../tools/catalog/creator-recipes.json) owns search terms, prerequisites and links to implementation. The [cookbook entry](recipes.md#recipe-click-floor) explains how to use the example.
2. **Behavior and registration.** `pickFloorDestination` in the [shared implementation](../src/recipes/recipe-authoring.ts) filters the hits. The [Node fixture](../tools/catalog/recipe-authoring.ts) registers the assertions in `authoringRecipeCases`. The [catalogue runner](../scripts/compare-catalog.ts) imports that list. In Explorer, [the authoring registration](../src/recipes/recipe-authoring-scene.ts) mounts the live SDK raycast. The [scene entry point](../src/index.ts) puts it under **Creator recipes → SDK7 authoring → Click destination on stacked floors**.
3. **Adverse control.** A hit on decoration or a hit with inconsistent elevation keeps the current goal. The Node fixture also flattens the upper goal to Y=0 and proves a planner can return a complete route to the wrong floor. Run the correctness check below. Both engines should pass, with no missing, unsupported or error verdicts. The fixture diagnostics show both selected targets and the wrong-floor endpoint.
4. **Measurement and live evidence.** Run the same command without `--verify-only` to capture samples. Inspect the recipe row in the [per-case table](performance.md#per-case-performance) and the [recorded report](../benchmarks/recorded/catalog-full.json). Node supplies deterministic hit data. To establish a real SDK verdict, open the live menu on the target Explorer, compare the upper and lower cases, and preserve the `[ground-recipe]` record for the named case.

```sh
pnpm compare:catalog --case=RECIPE-CLICK-FLOOR --verify-only
pnpm verify:handoff
```

The handoff check runs without an SDK build or Git metadata. It checks the recipe index, cookbook, saved measurement, fixture digests and local links. If a fixture changes the expected result, retain the previous measurement in Git and add fresh correctness and timing evidence for the changed behavior. [Refresh and verify the saved benchmark](reproduce-catalogue.md#refresh-the-saved-benchmark)

### Choose live evidence

| What the test depends on | Where to run it | What to retain |
| --- | --- | --- |
| Real SDK raycasts, collision assets, traversal and controller events | Run the [local SDK probe](#check-live-sdk7-collisions-and-transforms) or local preview with the target Explorer. Use its actual runtime and renderer. | `[sdk-navigation-integration]`, `[ground-traversal]` or `[ground-recipe]` events as appropriate. Include the client, SDK, scenario, captured revision and verdict. |
| More than one authenticated actor or content resolution on a published realm | Follow [remote landing pads](#remote-landing-pads) or run the recipe on the deployed realm. Check the deploy job for the exact revision. Verify that the world resolves the active scene at the expected parcel and that its entity or content digest matches the test target. | Save the Git revision, deploy job URL, realm, parcel, active entity or digest, client version and verdict. |

The [Explorer evidence guide](reproduce-catalogue.md#explorer-evidence) shows the required event sequence and coverage command. The [Explorer capture tool](../tools/explorer/README.md) documents the capture profiles and offline verification. See [maintenance and preservation](research/maintenance.md#capture-explorer-evidence) for startup and authentication failure modes.

## Run the scene

The exported navigation folder contains the full SDK build, tests and HTN delivery recipe. Install dependencies with `pnpm install --frozen-lockfile` from that folder. Run `pnpm test`, `pnpm run test:capture` and `pnpm run build` for the same checks as CI. [Node catalogue](reproduce-catalogue.md#run-the-full-catalogue-from-the-scene-folder)

With Node 24, run the following commands.

```sh
pnpm install
pnpm test
pnpm types
pnpm start --mcp
```

- **Switch engine** cycles navcat live and the Detour, Godot and landmass route replays. Box3D moves the NPC against the authored floor and the current SDK7 gate collider for all four.
- **Upper deck** starts a route to the bridge. **Toggle gate** switches ramps. With navcat live, try closing the gate while the bot is climbing: it replans from its current position. If the gate closes while the bot occupies its footprint, the demo restarts from the scenario start. The reference modes replay the corresponding open or closed run from the same scripted start.
- **Underpass** keeps the bot on the lower floor. **Isolated platform** displays a failed route. The bright line is the route, the yellow sphere is the bot and the small cube marks its target.
- **Opposing groups** runs navcat avoidance and resolves NPC contacts with Box3D. Three bots from each end of the upper deck swap sides. The board shows arrivals and steps with overlap.
- **Run WASM probe** initializes Detour in the current Explorer and runs six route checks and the opposing-groups case in the background. The panel shows initialization and Detour's results. The scene log also records navcat results and timing.

The arena logs the final mover pose and verdict under `[ground-navigation-movement]`. **Two floors · navcat + Box3D** and **Two floors · Detour + Box3D** take live queries through the same follower. Procedural floors, Delivery and Coupled floor edits check movement against the current support or obstacles. The lift fixtures also use Box3D to carry riders. [Mover verification](coverage-audit.md#box3d-movement)

## Traversal tests

Open **Traversal tests**, choose a fixture and select a variant. The scene spawns its geometry and bots in place of the comparison arena. **Run** steps the fixture at 30 fixed simulation ticks per second. **Pause** keeps the current state visible, **Reset** returns to the start of the variant, and **Back to comparison** restores the main arena. Start from the front of the parcel to watch the course.

| Fixture | Checks |
| --- | --- |
| Run-up and crouch jump | Launch speed, approach obstruction and clearance to stand |
| Chained jumps | Braking distance and confirmed support between jumps |
| Mantle clearance | Correct ledge, grip, capsule fit and landing support |
| Contested ladder | Approach direction, exclusive use and blocked dismount |
| Elevator boarding | Boarding window, closed shaft, ride, exit and in-flight fallback to stairs |
| Interrupted jump | Cancellation before or after takeoff, lost support and stale probes |
| Ledge transfer | Consecutive grips and world pose continuity on a moving support |

Each variant shows **PASS** when its expected outcome holds, including safely declining or recovering from a traversal. **FAIL** includes the failing state. The scene also writes a `[ground-traversal]` result with the scenario, variant, case IDs, simulation ticks and verdict.

The registry loads pure TypeScript fixtures from `src/traversal/fixtures`. The visual adapter renders their geometry and state. The on-screen traversal menu uses the reference approach. The comparison runner uses the same controllers and verdicts with navcat and Detour approaches.

### Remote landing pads

For **SDK-T03 Two players on landing pads without unique raycast IDs**, join the same realm with three distinct players at parcel `95,-11`. Each player opens **Traversal tests → Remote landing pads** to display the same pads.

1. The two guests enter `/goto-local landing-left` and `/goto-local landing-right` respectively. The pad centres are local XZ `(5, 8)` and `(11, 8)`.
2. The third player stays off the pads and clicks **Start observation**. Wait until the scene asks the left guest to move.
3. The left guest enters `/goto-local landing-clear`. The right guest stays in place. Expect **PASS** on the observer and a marker on the freed left pad. The observer records native raycast results under `[sdk-navigation-integration]`.

For the PR preview in Unity Editor, use environment `zone` and initial realm `sdk7testscenes.dcl.eth`.

With one guest, open the same test on both clients and start observation. The guest enters `/goto-local landing-left`, waits for the observer's cue, then enters `/goto-local landing-right`. The observer reports **One-guest smoke PASS** after native rays detect the move and the physics-only mask sees both platforms. The full two-guest verdict checks simultaneous hits that share the same remote entity ID.

The hosted run with Desktop Explorer `v0.199.0-alpha-main` and two Unity Editor guests passed. Both native hits omitted the optional `entityId` field. The check accepts that representation and the explicit zero sentinel. It identifies each landing by hit position.

## Compare traversal planners

`pnpm compare:traversal` runs 48 variants with the reference approach, navcat and Detour. It writes route probes, ticks, the matched research cases and final verdicts to `.comparison/traversal-node.json`. Both engines bake the same walkable tops and blocked areas from each fixture. The runner records separate native link checks for six fixtures, with authored and projected endpoints, and tests direction and reachability when a link is removed.

The shared controllers own jumping, climbing, contacts, cancellation and recovery. The shaft fixture presents the two consecutive hangs as one link between walkable floors in the native link check. The planner approaches and the native link checks run separately, so the report does not treat finding an off-mesh link as proof of executing it.

```sh
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --traversal-compare
pnpm exec sdk-commands build --skip-install --dir .comparison/traversal-compare-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 8185 --dir .comparison/traversal-compare-sdk
```

Open the preview in Desktop Explorer. The isolated scene runs automatically and logs `[traversal-compare]` results. Repeated small bakes exercise integration and are outside the crowd performance comparison.

## Check live SDK7 collisions and transforms

```sh
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --sdk-integration
pnpm exec sdk-commands build --skip-install --dir .comparison/sdk-integration-sdk
pnpm exec sdk-commands start --skip-build --no-watch --no-client --port 18485 --dir .comparison/sdk-integration-sdk
```

Open `http://127.0.0.1:18485` as the realm for parcel `95,-11` in a regular Desktop Explorer window. The scene runs automatically and prints named verdicts as `[sdk-navigation-integration]`. Navcat and Detour run the same door update, opening action, partial-route fixture and corridor recovery as Node. Other probes exercise SDK raycasts against a platform moved while a result is pending, three GLTF loading outcomes, and physical collider pose before and after reparenting.

For the two-avatar variant, prepare with `--sdk-avatars` and rebuild. Use a multiplayer realm supported by the target Explorer. Have two separate guests stand on the indicated pads while the observer stays off them. On the second prompt, the left guest leaves and the right guest stays. The observer checks both physics-only and player raycast masks and then selects the freed pad. The Node catalogue also runs a deterministic variant that feeds duplicate remote-avatar IDs into the landing check.

## Reproduce the comparison

Use pinned Rust dependencies and Godot 4.7.2 stable. Set `GODOT_BIN` to the absolute path of the Godot console binary on Windows, or put Godot on PATH. Run Cargo with a native Windows toolchain, or the equivalent native toolchain for the host OS.

```sh
pnpm compare
pnpm compare --node-only
pnpm compare --write-replays
```

The full run writes per-case data to `.comparison/results.json`. The last command also refreshes the reference paths bundled in the scene. `pnpm compare:fixtures` exports the geometry and cases without running the native adapters. Detour runs through WASM in Node, Godot runs headless and landmass runs as a release Rust executable. The Node suite and scene build need neither Godot nor Cargo.

The route check independently validates walkable support and the agent's footprint along each segment. A failed check gives the command a non-zero exit code after it writes the report.

The [arena layout](../src/navmesh/examples/layout.ts) defines the geometry. Navcat and Detour each bake the same input surfaces and agent settings. Godot and landmass query the same exported convex Recast polygons. Their paths use that export without Detour's separate detail mesh. The two gate states are baked ahead. The mid-route check starts on the east ramp after closing the gate.

Each route timing is p95 of 500 calls after 100 warmups and includes endpoint selection and path extraction. The six-bot test uses a radius of 0.30 m, 30 steps/s and 15 simulated seconds. An agent counts as arrived after reaching within 0.35 m of its goal. An overlap step means some pair was closer than 0.58 m horizontally. Each backend uses its own avoidance. Navcat and Detour integrate movement directly. The Godot and landmass adapters integrate the velocity supplied by their solver and project onto the navmesh. Godot's update runs in the engine physics loop and the adapter does not report isolated avoidance CPU time.

## Recorded results

Windows x64, Node 24.22.1, Godot 4.7.2, landmass 0.9.3. One full comparison. Timings describe these adapters on this machine.

| Backend | Route checks | Closed-gate route | Group arrived | Group overlap steps | Group update p95 |
|---|---:|---:|---:|---:|---:|
| navcat 0.4.1, Node | 6/6 | 18.51 m | 6/6 | 0 | 0.232 ms |
| Detour 0.44.0, WASM in Node | 6/6 | 18.36 m | 6/6 | 0 | 0.023 ms |
| Godot NavigationServer3D, native | 6/6 | 18.36 m | 6/6 | 0 | — |
| landmass, native | 6/6 | 18.32 m | 0/6 | 0 | 0.041 ms |

Detour was faster than navcat on all six Node route queries in this run, with similar paths. It also used less time on the same Node host for the group. Landmass preserved separation but stalled head-on in the symmetric formation. Godot reached all six with a minimum centre distance of about 0.590 m on this run, above the test's 0.58 m overlap threshold. Native and Node measurements have different runtime and adapter costs. SDK7 execution was checked separately in the Explorer. More cases and larger groups are tracked separately.

Explorer smoke check on SDK 7.30.1: switched through the three reference modes and watched each bot reach the upper deck. The live navcat opposing groups reached 6/6 with zero overlap steps.

## SDK7 integration

`pnpm bake` produces the open- and closed-gate maps for navcat and Detour. The build, start and deploy scripts generate them automatically. The deployment workflow installs this scene's locked dependencies and uses `pnpm run build` and `pnpm run deploy`.

The main scene bundles [navcat](https://github.com/isaac-mason/navcat) and mathcat (MIT), plus [Recast/Detour](https://github.com/recastnavigation/recastnavigation) (Zlib) through [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) (MIT). [Godot](https://github.com/godotengine/godot) (MIT) and [landmass](https://github.com/andriyDev/landmass) (MIT OR Apache-2.0) are used by the standalone comparison. A live Godot port would need to extract its query and avoidance code from the engine. A live landmass port would need a Rust-to-JS boundary or a TS port and a movement adapter.

### Rebuild the copy kits

Run `pnpm navmesh:bindings --verify` to verify the local Detour JS bindings and `pnpm navmesh:pack --verify` to check the [creator folders](../creator/). `pnpm navmesh:pack` refreshes the generated example files. `pnpm navmesh:check-kits` copies each folder into a clean SDK7 project, checks the offline bakes, runs both route sets and exercises the Detour extensions. Add `--primitive` to build the original primitive starter. The script prints the preview folders and the raw Node timings.

<a id="optional-detour-wall-segment-binding"></a>

## Patched Detour queries

`RECIPE-PORTAL-WALL` **Classify a portal as a wall per NPC** uses the bundled binding for `dtNavMeshQuery::getPolyWallSegments`. The check uses the same Detour mesh and changes the query filter for each NPC. The [creator folder](../creator/detour/) exposes the same binding through `getPatchedDetour`.

The same patched module exposes `initSlicedFindPath`, `updateSlicedFindPath` and `finalizeSlicedFindPath`. Use `pnpm compare:catalog --verify-only --case=E14` for **Area cost in any-angle search**. The test checks the route after smoothing, one-iteration updates, a truncated buffer, a total iteration budget, an invalid reference and a disconnected upper floor. The local SDK7 probe logs this result as `[detour-sliced-search]`.

```sh
pnpm exec tsx scripts/check-detour-wall-segments.ts creator/detour/src/navmesh/detour-wasm.mjs
pnpm compare:catalog --case=RECIPE-PORTAL-WALL
pnpm exec tsx scripts/prepare-detour-sdk-probe.ts --wall-segments
pnpm exec sdk-commands build --skip-install --dir .comparison/wall-segments-sdk
```

The Node check verifies both access filters, a partially connected tile seam, walls-only mode, short output, invalid refs and repeated allocation and cleanup. The prepared SDK7 probe embeds the scene's module and prints `[detour-wall-segments]` with the allowed and denied variants for each backend. It uses the coarse scene clock. Catalogue reports identify the module by SHA-256. The [reproduction guide](reproduce-catalogue.md#rebuild-the-patched-detour-factory) lists the source revisions and build recipe.
