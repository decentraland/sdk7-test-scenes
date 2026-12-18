# Move an NPC on the Multiplayer Server

Use this recipe when the server owns an NPC and its planner needs to know whether a navigation action actually succeeded. The example uses the copied **navcat** runtime, a pre-baked box blockout and the vendored HTN planner. The movement action can repair a route to the same goal using the current collision geometry before asking HTN for a new goal. An isolated SDK7 project runs the same movement code as the deterministic Node replay.

## Run it

From the Ground Navigation Lab folder, install its dependencies and run the headless replay. Node 24 was used for the replay and the preview.

```sh
pnpm install --frozen-lockfile
pnpm demo:authoritative
```

The replay bakes the included layout with the kit CLI, opens the prepared mesh once and emits the HTN trace, final position, query and repair counts, tick count and timings. It runs the same thin-wall event with repair off, grid A* and vector visibility.

To try the same example with the Decentraland Multiplayer Server, prepare the independent local SDK7 project. The generated folder contains the code, prepared mesh, fixture and third-party notices. Its package pins the Multiplayer Server SDK, runtime and CLI. The main Lab keeps its existing SDK.

```sh
pnpm preview:prepare-authoritative
pnpm --dir .comparison/auth-nav install
pnpm --dir .comparison/auth-nav run build
pnpm --dir .comparison/auth-nav start
```

The preview opens Explorer at parcel `0,0`. Watch the cyan NPC and the case, repair mode and status above it. Red boxes mark the blockers added while it moves. The server cycles through eight runs and prints `[navigation-demo]` transitions. For a terminal-only run, use `pnpm --dir .comparison/auth-nav start --no-client --no-watch`. See [Decentraland's Multiplayer Server setup](https://github.com/decentraland/sdk-skills/blob/main/authoritative-server/SKILL.md) for SDK requirements and local preview behavior.

If the server reports `room name length exceeds limits`, pass a short absolute output folder to `pnpm preview:prepare-authoritative` and use that path in the remaining commands. Local room IDs encode the project path. For a quiet Bevy console, set `RUST_LOG=warn,scene_runner=info` before starting the preview.

The preview's pnpm override keeps the legacy local `mini-comms` relay on the protocol version used by the Lab lockfile. With a newer version the relay can terminate on client traffic with `message.recipients is not iterable`. The override applies only to the generated preview.

## What to check

| Scenario | Expected trace | What the check proves |
| --- | --- | --- |
| Doorway | Start primary → arrive at primary | A 0.45 m radius body fits and reaches the target through the 1.2 m opening. |
| Door closes | Start primary → queue repair → `unsafe-step` → start fallback → arrive at fallback | A route baked while the doorway was open can become unsafe during execution. HTN chooses a separate goal after the repair fails. |
| Target upstairs | Start primary → `goal-floor` → start fallback → arrive at fallback | The floor check rejects a target on top of a raised box before querying the flat mesh. |
| Both targets blocked | Start primary → queue repair → `unsafe-step` → start fallback → queue repair → `unsafe-step` → safe stop | The NPC keeps its last accepted position and stops asking for the same routes. |
| Thin wall, repair off | Start primary → `unsafe-step` → start fallback | The new 0.15 m wall invalidates a complete cached route and HTN gives up the primary goal. |
| Thin wall, grid or vector | Start primary → queue repair → repair primary → arrive at primary | Both solvers go around a wall tip and preserve the original HTN primitive. |
| No progress | Start primary → queue repair after `no-progress` → direct repair → arrive at primary | The body driver initially declines safe movement. After the simulated pause ends, the checked route completes. |

The tests also cover a sweep with clear endpoints on opposite sides of a wall, an opening lost at a 0.20 m bake resolution, rejection of partial and excessively snapped routes, a local rejoin on a long leg and a permanent stall. Run `pnpm exec vitest run test/authoritative-navigation.test.ts test/vector-authoritative-repair.test.ts`.

The local Bevy Multiplayer Server ran all eight variants, and a separate headless Bevy client received these terminal states and positions.

| Case | Client result | Client feet position in metres |
| --- | --- | --- |
| Doorway | Arrived at primary | `7.50, 0.00, 9.00` |
| Door closes | Arrived at fallback | `5.40, 0.00, 5.85` |
| Target upstairs | Arrived at fallback | `5.40, 0.00, 5.85` |
| Both targets blocked | Safe stop | `6.06, 0.00, 6.04` |
| Thin wall, repair off | Arrived at fallback | `5.40, 0.00, 5.85` |
| Thin wall, grid | Arrived at primary | `9.40, 0.00, 9.10` |
| Thin wall, vector | Arrived at primary | `9.40, 0.00, 9.10` |
| No progress | Arrived at primary | `9.40, 0.00, 9.10` |

These checks covered local script execution and network replication. Use the graphical Explorer preview to inspect rendering and run a deployment check in your target realm.

## What it costs in the Node replay

The sample opened the prepared navcat mesh once in 0.31 ms. Each row uses 200 runs after 20 warm-ups in Node 24.22.1 on Windows x64, Intel Core Ultra 9 275HX. Repair time sums the checked direct attempt and any local search done during the run, including failed attempts. Total time includes HTN, route queries, repairs and sweeps. It excludes baking, rendering and networking. [Recorded environment, traces and p50/p95 values](../benchmarks/recorded/authoritative-navigation.json)

| Case and repair policy | 50 ms ticks | Navcat calls | Repairs attempted | Repair p95 (ms) | Total p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Doorway | 46 | 1 | 0 | — | 1.09 |
| Door closes | 46 | 2 | 1 | 7.77 | 8.69 |
| Target upstairs | 30 | 1 | 0 | — | 0.35 |
| Both targets blocked | 44 | 2 | 2 | 8.82 | 9.43 |
| Thin wall, repair off | 37 | 2 | 0 | — | 0.61 |
| Thin wall, grid | 27 | 1 | 1 | 5.54 | 5.91 |
| Thin wall, vector | 25 | 1 | 1 | 0.65 | 1.04 |
| No progress | 30 | 1 | 1 | 0.01 | 0.29 |

Both searches preserved the original goal on the thin-wall fixture. Vector visibility was faster on this layout. A blocked search can dominate the tick cost, as the closed-door grid run shows.

### Watchdog checks and simultaneous repairs

`pnpm demo:authoritative` also isolates the actual progress check in Node. The loop includes looking up each NPC's precomputed position and counting timeout signals. Each sample averages 120 simulated ticks, with 50 ms passed as the tick duration. The table shows the p95 of 100 sample averages after 20 warm-ups. The check excludes collision, HTN, search and replication.

| NPCs | Moving p95 (ms/tick) | Stationary p95 (ms/tick) |
| ---: | ---: | ---: |
| 100 | 0.0043 | 0.0045 |
| 500 | 0.0214 | 0.0152 |
| 1,000 | 0.0413 | 0.0305 |

The burst probe runs 1, 8 or 16 repairs around the same thin wall, first as an immediate batch and then through the queue used by the movement action. Each repair includes the failed direct sweep and successful detour search. The queued measurement checks that every NPC arrives at the original goal. The bots share a repair budget and have independent movement, with no crowd interactions. The table shows p95 over 40 runs after 10 warm-ups.

| Repairs | Method | Immediate batch p95 (ms) | Peak queued dispatch p95 (ms) | Last result ready p95 (50 ms ticks) |
| ---: | --- | ---: | ---: | ---: |
| 1 | Grid | 5.41 | 5.40 | 1 |
| 8 | Grid | 41.52 | 10.04 | 4 |
| 16 | Grid | 75.74 | 11.19 | 8 |
| 1 | Vector | 0.51 | 0.50 | 1 |
| 8 | Vector | 4.78 | 1.48 | 4 |
| 16 | Vector | 6.52 | 1.34 | 8 |

The 16-grid burst exceeded one 50 ms simulation step. The queue reduced peak dispatch work to 11.19 ms p95 and the last NPC consumed its result eight ticks after enqueue, or 400 ms of simulated time. The 6 ms soft limit controls the start of the next synchronous search. The reported peak can include the last search finishing after that limit.

## Adapt it to a game

1. Bake your server's collision geometry ahead of time, then open the prepared mesh once per loaded level. The [blockout walkthrough](blockout-navigation.md) shows how the example turns floor-standing boxes into bake input. It applies the same step-over threshold during baking and movement.
2. Keep the requested floor and raw goal when HTN emits `!move_to`. In [the movement code](../src/recipes/authoritative-navigation/movement.ts), `requestRoute()` requires a complete route that ends within 0.15 m horizontally of the goal. The flat fixture normalizes voxel height offsets to the known floor. In a multi-floor game, check support on the intended floor throughout the move and preserve the route's height.
3. Execute the current waypoint with a bounded server tick. The reference checks the full swept footprint of a vertical cylinder against current boxes and keeps its feet within the floor's support rectangle. Use your server's own capsule sweep, body height, ledge tests and obstacle snapshot if your geometry is richer. Mark a failed route blocked before considering another action.
4. Hand the outcome back to gameplay. [The HTN demo](../src/recipes/authoritative-navigation/demo.ts) completes the primitive on arrival and removes the failed goal fact before replanning on `blocked`. Its alternatives are primary, fallback and stop. [The movement action](../src/recipes/authoritative-navigation/move-action.ts) can make one local repair before reporting failure. If a level can reopen a route, re-enable a goal on a relevant world-state change or a bounded retry chosen by your game.
5. Replicate accepted state to clients. [The SDK adapter](../tools/authoritative-navigation/preview/src/index.ts) awaits the engine's server role before starting the planner and sweeps. It protects the bot's Transform and state with server-only write checks and synchronizes them to renderers.

The closing door updates the collision snapshot during a run. It is intentionally absent from the baked mesh. This demonstrates safe movement and bounded recovery with a stale route. Use [the runtime door and mesh update recipes](recipes.md#runtime-operations) when the changed topology also needs to affect subsequent route searches.

## Schedule repairs across server ticks

**Decision for the reference recipe.** Run each active NPC's watchdog on every movement tick. Give all NPCs in the server update one shared FIFO for repairs. Holding in `waiting-repair` suspends the progress timer. HTN keeps the current `!move_to` and the controller keeps the last accepted position until the result is available.

Create one [repair queue](../src/recipes/authoritative-navigation/repair-queue.ts) per server simulation and pass it to every [movement action](../src/recipes/authoritative-navigation/move-action.ts). Advance all actions against the current collider snapshot, then drain the queue once. The sample [SDK adapter](../tools/authoritative-navigation/preview/src/index.ts) drains once per server update even when it processes several catch-up movement ticks.

```ts
const repairs = createRepairQueue()
const moves = agents.map(({ start, goal }) =>
  createMoveAction(navigation, blockout, start, goal, repair, repairs))

function updateMovement(dt: number, currentBoxes: readonly Box[]) {
  const steps = moves.map((move) => move.advance(dt, currentBoxes))
  if (repairs.pending) repairs.drain()
  return steps
}
```

| Default | Server behavior |
| --- | --- |
| Two repairs and 6 ms per dispatch | The count is a hard limit on new synchronous searches. After the elapsed budget is reached, the remaining jobs wait. A running search can overrun the soft time budget. |
| 64 pending jobs | A full queue returns `repair-queue-full`. HTN can hold or choose an alternative. |
| 16 dispatch updates to start a repair | An expired job returns `repair-timeout`. A solver exception returns `repair-error` and other jobs can still dispatch. |
| One job per move | Call `move.cancel()` when the NPC despawns, teleports or replaces its goal. Waiting moves issue no new movement commands. |

Queued searches read the latest collider snapshot supplied by the movement update before dispatch. The follower checks subsequent steps against current colliders again. An invalid goal floor bypasses the queue. Tune the queue from your measured peak dispatch time and acceptable time spent waiting. Log both values alongside arrivals, expired jobs and overloads.

## Choose how to repair a route

The action can try once after a failed route or endpoint projection, a blocked sweep or 0.5 s without 3 cm of accepted displacement. The clock starts again after a repair. An invalid goal floor immediately goes back to HTN. Use accepted displacement from the game controller for the watchdog. A deliberate wait for a door or lift belongs in that action's own state. The demo simulates a stuck body by declining otherwise safe steps.

| Method | Pick it when | Limits |
| --- | --- | --- |
| Checked direct segment | The raw destination or rejoin point is on the same supported floor and the entire sweep is clear. | The endpoint and full segment must pass. Check again against live colliders while moving. |
| [Grid A* with checked smoothing](../src/recipes/authoritative-navigation/grid-repair.ts) | You want a predictable lattice on a flat floor and can control its resolution. This uses the same ngraph packages as the Lab cell graph. | 0.25 m grid, 8 m endpoint separation, a 1.5 m margin and up to 24 local blocking boxes. An opening may fall between samples. |
| [Vector visibility](../src/recipes/authoritative-navigation/vector-repair.ts) | A small number of current box outlines describe the floor obstacles and thin walls are important. | 8 m endpoint separation, a 2 m margin, 12 boxes and 1,024 graph-edge checks. The corner samples can miss a feasible detour. |

For a long remaining route, the action measures 5 m along the route from the current feet position and rejoins there. Remaining corridor length determines whether the original goal is local. A goal across a wall can be close in a straight line and still require a long detour. The follower keeps the rest of the route and checks it against current colliders while moving. If the repair reaches its limits, report the reason and keep the last safe position. For stacked floors and authored links, constrain each recovery to a single supported leg and preserve its access rules and explicit transitions. [Nearby goal across a long corridor](creator-scenarios.md#inspect-a-seeded-route-trial)

To copy just one solver, use [the movement action](../src/recipes/authoritative-navigation/move-action.ts), [the repair queue](../src/recipes/authoritative-navigation/repair-queue.ts), [the follower and collision policy](../src/recipes/authoritative-navigation/movement.ts), the shared navmesh `Point` types, [the Box3D mover](../src/character-mover/index.ts) and [the clearance helper](../src/procedural/clearance.ts). Pass your chosen search to `createRepairPlanner`. The vector search uses those files directly. The grid search also needs the two ngraph packages pinned in the [preview manifest](../tools/authoritative-navigation/preview/package.json).
