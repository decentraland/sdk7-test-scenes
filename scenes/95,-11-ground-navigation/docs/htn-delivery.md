# Deliver a crate through a helper-held door

Open **Traversal tests → Helper door delivery**. Choose **navcat** or **detour**, pick a case, then click **Run delivery**. The yellow carrier carries the crate. The turquoise helper walks to the switch beside the violet door. The green ramp is the longer upper-floor route. The two drop-off pads have identical XZ and different heights.

| Case | Expected result |
| --- | --- |
| Deliver through helper door | The carrier waits at the entry until the helper holds the door. It crosses, releases the helper and delivers on the upper deck. A reply reporting the lower pad at the same XZ is rejected before the valid upper route arrives. |
| Reroute, then lose helper | A box blocks the active corridor. The carrier stops and requests a new route to the same entry and keeps the same HTN method. Losing the helper then changes the HTN method to the ramp. The old reply arrives late and is discarded. The upper drop-off still receives the crate. |
| Cancel before crossing | Release the helper, stop on the lower floor and discard the queued reply. |
| Cancel during crossing | Finish the committed crossing under the recovery state, then release the helper. The crate remains with the carrier and is never marked delivered. |
| Use lower drop-off | Both upper connections are unavailable. The domain chooses the lower drop-off and validates arrival on floor 0. |
| No route · safe wait | Both upper connections are unavailable and the lower drop-off is disallowed. The carrier stays on supported ground. |

## What each layer owns

| Layer | Takes | Returns |
| --- | --- | --- |
| HTN | Reachable alternatives, route costs and helper availability. The door estimate includes the helper's dispatch and approach. | A method and a sequence of primitives. The sibling SDK7 HTN library's `PlanRunner` decomposes the domain. |
| HFSM | The active primitive, movement results, reservations and cancellation. | A nested movement, transfer, recovery or terminal state. It defines when movement and the door reservation can be handed off. |
| Navmesh | Current floor, origin, XYZ target, and the clear or obstructed floor snapshot. | A complete checked floor route with cost, or a reason for refusal. The authored crossing owns the transition between floors. |

A blocked corridor changes the geometry revision. It invalidates the remaining movement and requests a replacement for the same primitive and goal. Losing the helper changes a planning fact. It invalidates the plan activation, releases the old reservation and lets HTN choose again. In both cases, the follower stays stopped until a current route is accepted.

The route ticket binds the carrier, request serial, plan generation, geometry revision, primitive, goal XYZ and floor. Accept a result only while its state is waiting for that ticket. A complete route must start at the actor and end on the actual requested floor. Once the actor commits to a transition, it keeps movement ownership until safe egress. The door remains open until the committed carrier leaves it. [Route contract](../src/recipes/delivery/map.ts) · [Planner](../src/recipes/delivery/planning.ts) · [Controller](../src/recipes/delivery/run.ts)

The clear, obstructed and upper-floor meshes are baked from the recipe's geometry on startup. The box switches between the two lower-floor snapshots. Route replies use a deterministic delayed inbox so the scene can reproduce obsolete responses on both backends and the headless runner.

## Adapt the recipe

Start with the [navmesh creator kits](../README.md#choose-and-copy-a-navigation-kit) and the [HTN copy instructions](../../96,-11-htn-planner/src/htn-planner/README.md). Copy the `src/recipes/delivery` folder and mount `helperDeliveryTest` in your own menu, or copy `planning.ts` and `run.ts` and supply your own map and visual adapter. In a standalone project, point the imports in `planning.ts` at your local `src/htn-planner/htn` directory. Keep the planner's license notices with the bundled scene. The lab bundles the pure planner directly from the sibling source in the repository.

To keep the example map and visuals, retain the imported support files. The example uses `src/recipes/types.ts`, `src/navigation.ts`, the navmesh runtime, the Detour baker in `tools/navmesh/bake-detour.ts`, and the slab, clearance and follower helpers in `src/procedural`. To use a map you already have, supply the same floor-local `route` contract and replace the fixture's portal data.

Replace the two floor snapshots, portal waypoints, switch and drop locations in `map.ts`. Keep the floor in the address of each goal. Use the box change as the template for replacing a corridor. Use the helper change as the template for updating an availability fact and replacing a plan. [Changing passages](procedural.md#use-these-recipes-in-your-generator) · [Timed transitions](procedural.md#timed-transfer-between-two-lifts)

## Trace and measurements

```sh
pnpm test test/htn-delivery.test.ts
pnpm compare:htn-delivery
```

Explorer shows the method, HFSM state and revision over the scene. On completion it logs `[ground-delivery]` with the full trace and verdict. Check `motion-resumed` for the old method and unchanged delivery goal at the new revision. Then check `plan` for `ramp-bypass` after `helper-unavailable`. For cancellation during crossing, the order is `cancel`, `crossing-complete`, `helper-released`, `stop`.

The Node runner writes `.comparison/htn-delivery.json`. It records all events, the number of accepted reservations and releases, rejected results, elapsed simulated time, preparation time, HTN decomposition time, and time spent in navigation queries. The plan and query times in the summary sum work over a whole scenario. The peak tick excludes startup and drawing. Resume time includes the scheduled reply delay.

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. Each backend prepares its map once, then runs a warmup and 24 measured repetitions per case. Columns list navcat / Detour. Preparation took 150.18 / 55.33 ms in this run.

| Case | Simulated duration, s | HTN p95, ms | Navigation queries p95, ms | Peak tick p95, ms |
| --- | ---: | ---: | ---: | ---: |
| Helper door | 4.25 / 4.25 | 0.267 / 0.052 | 0.898 / 0.507 | 0.362 / 0.097 |
| Corridor repair and helper loss | 6.90 / 6.90 | 0.072 / 0.159 | 1.375 / 1.923 | 0.256 / 0.314 |
| Cancel before crossing | 0.60 / 0.60 | 0.035 / 0.072 | 0.100 / 0.135 | 0.009 / 0.028 |
| Cancel during crossing | 3.30 / 3.30 | 0.039 / 0.023 | 0.092 / 0.083 | 0.018 / 0.012 |
| Lower drop-off | 3.45 / 3.50 | 0.024 / 0.012 | 0.087 / 0.026 | 0.026 / 0.006 |
| Safe wait | 0 / 0 | 0.031 / 0.004 | 0 / 0 | 0 / 0 |

All 288 runs matched the expected terminal states. Carrier motion resumed on the repaired corridor after 0.15 simulated seconds on both backends. Each helper reservation was released once. The routine case discarded one wrong-floor response. The corridor-repair and pre-entry cancellation cases discarded one obsolete response each.

All twelve menu runs passed in the local Unity-based Desktop Explorer with SDK7 7.30.1. The corridor resumed after about 144 ms for navcat and 145 ms for Detour on the simulated scene clock. The longest observed update callback across these individual runs was 2 ms and 1 ms respectively, including drawing.
