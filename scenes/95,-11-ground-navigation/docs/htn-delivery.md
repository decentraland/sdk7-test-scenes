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
| Wide crate · take ramp | The same doorway has a 0.60 m opening. The compact carrier is 0.48 m across. The wide carrier is 0.68 m across and uses the ramp even with the helper available. Both profiles deliver to the upper pad in their respective runs. |
| Partial route · safe wait | The current reply contains a walkable prefix toward the door. The executor stays at the start and releases the helper. The upper goal remains undelivered. |

## What each layer owns

| Layer | Takes | Returns |
| --- | --- | --- |
| HTN | Reachable alternatives, route costs and helper availability. The door estimate includes the helper's dispatch and approach. | A method and a sequence of primitives. The sibling SDK7 HTN library's `PlanRunner` decomposes the domain. |
| HFSM | The active primitive, movement results, reservations and cancellation. | A nested movement, transfer, recovery or terminal state. It defines when movement and the door reservation can be handed off. |
| Navmesh | Current floor, origin, XYZ target, and the clear or obstructed floor snapshot. | A complete floor route with cost, a partial prefix with its reached length and reason, or an unreachable result with a reason. The authored crossing owns the transition between floors. |

A blocked corridor changes the geometry revision. It invalidates the remaining movement and requests a replacement for the same primitive and goal. Losing the helper changes a planning fact. It invalidates the plan activation, releases the old reservation and lets HTN choose again. In both cases, the follower stays stopped until a current route is accepted.

The route ticket binds the carrier, request serial, plan generation, geometry revision, primitive, goal XYZ and floor. Accept a result only while its state is waiting for that ticket. A complete route must start at the actor and end on the actual requested floor. Once the actor commits to a transition, it keeps movement ownership until safe egress. The door remains open until the committed carrier leaves it. [Route contract](../src/recipes/delivery/map.ts) · [Planner](../src/recipes/delivery/planning.ts) · [Controller](../src/recipes/delivery/run.ts)

The clear, obstructed and upper-floor meshes are baked from the recipe's geometry on startup. The box switches between the two lower-floor snapshots. Route replies use a deterministic delayed inbox so the scene can reproduce obsolete responses on both backends and the headless runner.

The portal's authored opening is shared by the collider jambs, the HTN cost preflight and the HFSM entry guard. The ramp admits both profiles. The two deck navmeshes use the wider carrier's clearance for both profiles, so this comparison isolates the portal restriction. Check the plan trace for `carrier-too-wide-for-door`.

The delivery executor requires a complete route to start moving. The compact carrier's partial-route control supplies a nonempty prefix of the real navmesh path to the normal request inbox and labels it as incomplete. It checks the refusal policy independently of how an engine signals a partial corridor. The scene releases the helper and leaves the crate at the origin. Trace entries record `route: partial`, `goal-not-reached` and the prefix length. An alternative policy that allows movement to a frontier should keep the original delivery pending and obtain a new complete route before claiming arrival.

## Adapt the recipe

Start with the [navmesh creator kits](../README.md#choose-and-copy-a-navigation-kit) and the [HTN copy instructions](https://github.com/decentraland/sdk7-test-scenes/blob/main/scenes/96,-11-htn-planner/src/htn-planner/README.md). Copy the `src/recipes/delivery` folder and mount `helperDeliveryTest` in your own menu, or copy `planning.ts` and `run.ts` and supply your own map and visual adapter. In a standalone project, point the imports in `planning.ts` at your local `src/htn-planner/htn` directory. Keep the planner's license notices with the bundled scene. The lab bundles the pure planner directly from the sibling source in the repository.

To keep the example map and visuals, retain the imported support files. The example uses `src/recipes/types.ts`, `src/navigation.ts`, the navmesh runtime, the Detour baker in `tools/navmesh/bake-detour.ts`, and the slab, clearance and follower helpers in `src/procedural`. To use a map you already have, supply the same floor-local `route` contract and replace the fixture's portal data.

Replace the two floor snapshots, portal waypoints, switch and drop locations in `map.ts`. Keep the floor in the address of each goal. Use the box change as the template for replacing a corridor. Use the helper change as the template for updating an availability fact and replacing a plan. [Changing passages](procedural.md#use-these-recipes-in-your-generator) · [Timed transitions](procedural.md#timed-transfer-between-two-lifts)

## Trace and measurements

```sh
pnpm test test/htn-delivery.test.ts
pnpm compare:htn-delivery
```

Explorer shows the method, HFSM state and revision over the scene. On completion it logs `[ground-delivery]` with the full trace and verdict. Check `motion-resumed` for the old method and unchanged delivery goal at the new revision. Then check `plan` for `ramp-bypass` after `helper-unavailable`. For cancellation during crossing, the order is `cancel`, `crossing-complete`, `helper-released`, `stop`.

The Node runner writes `.comparison/htn-delivery.json`. It records all events, the number of accepted reservations and releases, rejected results, elapsed simulated time, preparation time, HTN decomposition time, and time spent in navigation queries. The plan and query times in the summary sum work over a whole scenario. The peak tick excludes startup and drawing. Resume time includes the scheduled reply delay.

Node 24.22.1, Windows x64, Intel Core Ultra 9 275HX. Each backend prepares its map once, then runs a warmup and 24 measured repetitions per case. Columns list navcat / Detour. Preparation took 331.35 / 130.69 ms in this run.

| Case | Simulated duration, s | HTN p95, ms | Navigation queries p95, ms | Peak tick p95, ms |
| --- | ---: | ---: | ---: | ---: |
| Helper door | 4.25 / 4.25 | 0.338 / 0.177 | 1.404 / 1.189 | 0.257 / 0.528 |
| Corridor repair and helper loss | 6.90 / 6.90 | 0.238 / 0.188 | 0.934 / 2.396 | 0.479 / 0.965 |
| Cancel before crossing | 0.60 / 0.60 | 0.109 / 0.106 | 0.286 / 0.276 | 0.059 / 0.047 |
| Cancel during crossing | 3.30 / 3.30 | 0.095 / 0.068 | 0.190 / 0.482 | 0.117 / 0.053 |
| Lower drop-off | 3.45 / 3.50 | 0.033 / 0.018 | 0.107 / 0.083 | 0.014 / 0.046 |
| Safe wait | 0 / 0 | 0.051 / 0.010 | 0 / 0 | 0 / 0 |
| Wide crate | 6.20 / 6.20 | 0.096 / 0.045 | 0.170 / 0.116 | 0.104 / 0.054 |
| Partial reply | 0.15 / 0.15 | 0.077 / 0.022 | 0.129 / 0.170 | 0.005 / 0.004 |

All 384 runs matched the expected terminal states. Carrier motion resumed on the repaired corridor after 0.15 simulated seconds on both backends. Each helper reservation was released once. The routine case discarded one wrong-floor response. The corridor-repair and pre-entry cancellation cases discarded one obsolete response each. The partial case discarded one nonempty prefix and moved zero metres.

All sixteen menu runs passed in the local Unity-based Desktop Explorer with SDK7 7.30.1. Columns here are navcat / Detour. The corridor resumed after about 146 / 142 ms on the simulated scene clock. The wide carrier delivered after 6.21 / 6.22 s. The partial reply was refused after 141 / 144 ms, with no carrier movement in either run. The longest observed scene callback was 1 ms on each backend, including drawing.
