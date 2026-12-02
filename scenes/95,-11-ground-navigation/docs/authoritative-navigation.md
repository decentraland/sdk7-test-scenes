# Move an NPC on the Multiplayer Server

Use this recipe when the server owns an NPC and its planner needs to know whether a navigation action actually succeeded. The example uses the copied **navcat** runtime, a pre-baked box blockout and the vendored HTN planner. An isolated SDK7 project runs the same movement code as the deterministic Node replay.

## Run it

From the Ground Navigation Lab folder, install its dependencies and run the headless replay. Node 24 was used for the replay and the preview.

```sh
pnpm install --frozen-lockfile
pnpm demo:authoritative
```

The replay bakes the included layout with the kit CLI, opens the prepared mesh once and emits the HTN trace, final position, query count, tick count and timings for all four scenarios.

To try the same example with the Decentraland Multiplayer Server, prepare the independent local SDK7 project. The generated folder contains the code, prepared mesh, fixture and third-party notices. Its package pins the Multiplayer Server SDK, runtime and CLI. The main Lab keeps its existing SDK.

```sh
pnpm preview:prepare-authoritative
pnpm --dir .comparison/auth-nav install
pnpm --dir .comparison/auth-nav run build
pnpm --dir .comparison/auth-nav start
```

The preview opens Explorer at parcel `0,0`. Watch the cyan NPC and the status above it. The red blocker appears when the door closes. The server cycles through the four scenarios and prints `[navigation-demo]` transitions. For a terminal-only run, use `pnpm --dir .comparison/auth-nav start --no-client --no-watch`. See [Decentraland's Multiplayer Server setup](https://github.com/decentraland/sdk-skills/blob/main/authoritative-server/SKILL.md) for SDK requirements and local preview behavior.

If the server reports `room name length exceeds limits`, pass a short absolute output folder to `pnpm preview:prepare-authoritative` and use that path in the remaining commands. Local room IDs encode the project path. For a quiet Bevy console, set `RUST_LOG=warn,scene_runner=info` before starting the preview.

The preview's pnpm override keeps the legacy local `mini-comms` relay on the protocol version used by the Lab lockfile. With a newer version the relay can terminate on client traffic with `message.recipients is not iterable`. The override applies only to the generated preview.

## What to check

| Scenario | Expected trace | What the check proves |
| --- | --- | --- |
| Doorway | Start primary → arrive at primary | A 0.45 m radius body fits and reaches the target through the 1.2 m opening. |
| Door closes | Start primary → `unsafe-step` → start fallback → arrive at fallback | A route baked while the doorway was open can become unsafe during execution. HTN chooses a separate goal on the safe side. |
| Target upstairs | Start primary → `goal-floor` → start fallback → arrive at fallback | The floor check rejects a target on top of a raised box before querying the flat mesh. |
| Both targets blocked | Start primary → `unsafe-step` → start fallback → `unsafe-step` → safe stop | The NPC keeps its last accepted position and stops asking for the same routes. |

Two added tests cover a sweep with clear endpoints on opposite sides of a wall and rejection of partial or excessively snapped routes. Run them with the four scenario assertions using `pnpm exec vitest run test/authoritative-navigation.test.ts`.

The local Bevy Multiplayer Server ran all four cases, and a separate headless Bevy client received these terminal states and positions.

| Case | Client result | Client feet position in metres |
| --- | --- | --- |
| Doorway | Arrived at primary | `7.50, 0.00, 9.00` |
| Door closes | Arrived at fallback | `5.40, 0.00, 5.85` |
| Target upstairs | Arrived at fallback | `5.40, 0.00, 5.85` |
| Both targets blocked | Safe stop | `6.06, 0.00, 6.04` |

These checks covered local script execution and network replication. Use the graphical Explorer preview to inspect rendering and run a deployment check in your target realm.

## What it costs in the Node replay

The sample opened the prepared navcat mesh once in 0.30 ms. Each row uses 200 runs after 20 warm-ups in Node 24.22.1 on Windows x64, Intel Core Ultra 9 275HX. Query time is the sum of route calls in a run. Total time includes HTN, route queries and movement sweeps for the whole case. It excludes baking, rendering and networking. [Recorded environment, traces and percentiles](../benchmarks/recorded/authoritative-navigation.json)

| Case | Simulated 50 ms ticks | Route queries | Query p50 / p95 (ms) | Total p50 / p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| Doorway | 46 | 1 | 0.07 / 0.24 | 0.43 / 0.98 |
| Door closes | 45 | 2 | 0.08 / 0.18 | 0.44 / 0.96 |
| Target upstairs | 30 | 1 | 0.02 / 0.05 | 0.18 / 0.44 |
| Both targets blocked | 42 | 2 | 0.05 / 0.11 | 0.34 / 0.64 |

## Adapt it to a game

1. Bake your server's collision geometry ahead of time, then open the prepared mesh once per loaded level. The [blockout walkthrough](blockout-navigation.md) shows how the example turns floor-standing boxes into bake input. It applies the same step-over threshold during baking and movement.
2. Keep the requested floor and raw goal when HTN emits `!move_to`. In [the movement code](../src/recipes/authoritative-navigation/movement.ts), `requestRoute()` requires a complete route that ends within 0.15 m horizontally of the goal. The flat fixture normalizes voxel height offsets to the known floor. In a multi-floor game, check support on the intended floor throughout the move and preserve the route's height.
3. Execute the current waypoint with a bounded server tick. The reference checks the full swept footprint of a vertical cylinder against current boxes and keeps its feet within the floor's support rectangle. Use your server's own capsule sweep, body height, ledge tests and obstacle snapshot if your geometry is richer. Mark a failed route blocked before considering another action.
4. Hand the outcome back to gameplay. [The HTN demo](../src/recipes/authoritative-navigation/demo.ts) completes the primitive on arrival and removes the failed goal fact before replanning on `blocked`. Its alternatives are primary, fallback and stop. If a level can reopen a route, re-enable a goal on a relevant world-state change or a bounded retry chosen by your game.
5. Replicate accepted state to clients. [The SDK adapter](../tools/authoritative-navigation/preview/src/index.ts) awaits the engine's server role before starting the planner and sweeps. It protects the bot's Transform and state with server-only write checks and synchronizes them to renderers.

The closing door updates the collision snapshot during a run. It is intentionally absent from the baked mesh. This demonstrates safe movement and bounded recovery with a stale route. Use [the runtime door and mesh update recipes](recipes.md#runtime-operations) when the changed topology also needs to affect subsequent route searches.
