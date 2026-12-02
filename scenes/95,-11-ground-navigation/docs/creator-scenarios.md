# Choose goals, keep roles stable and verify arrivals

Open **Traversal tests** in Ground Navigation Lab and choose one of the three examples below. Select a variant and press **Run**. All three use synthetic geometry and the same scenario logic as the Node comparison.

All nine variants reached their expected verdict in a local Bevy Headless client on SDK 7.30.1. The run stepped the SDK replay visuals and included the blocked controls. [Explorer acceptance results](../benchmarks/recorded/fixtures/explorer/procedural-glb-and-creator-scenarios.json)

Run the complete comparison from the scene directory.

```sh
pnpm demo:creator-scenarios
pnpm exec vitest run test/creator-scenarios.test.ts
```

The comparison prints JSON. The [recorded run](../benchmarks/recorded/creator-scenarios.json) includes the machine, scenario traces, seeded geometry and failing pairs. The timings are from Node 24.22.1 on Windows x64, Intel Core Ultra 9 275HX. Shelter and role compute times are p95 across 50 runs after ten warm-ups. They include route queries, the simulation and trace collection. Explorer rendering and network costs are outside these measurements.

## Choose a reachable shelter

In the menu, compare **Route checks and reservations** with **Closest hidden point (control)**. The opaque screen hides the candidates from an observer. The closed gate separates one candidate from the starting side. An upper-floor marker deliberately has no transition from the NPCs' floor. On tick 3 in both variants, the west shelter closes. In the queued run the first claimant is approaching and a complete route for the other NPC is ready to consume.

| Policy | NPCs arriving | What happens |
| --- | ---: | --- |
| Closest hidden point | 0/2 | One NPC follows a route toward the gate and stops at the barrier. The other heads to the west shelter and stops when it closes. |
| Reachability checks and reservations | 2/2 | The first claim is revoked, the old route result is discarded and the NPCs arrive at distinct rear and east shelters. |

The queued run took 42 simulation ticks. It made seven candidate route queries, held up to two pending requests, and consumed each result within two 50 ms ticks. The timed scenario, including the control, cost 2.59 ms p95.

The controller rejects a candidate on the wrong floor before querying. It checks visibility at the goal, a complete route and the swept body along its segments. A candidate is reserved only after the result is current and the slot is still free. Release checks ownership of the exact claim. The movement follower checks current colliders again while the NPC advances. For a live game, use your visibility probe, floor identity and collision snapshot. When safety depends on the entire approach remaining hidden, also apply the [continuous-cover route check](recipes.md#recipe-concealed). [Shelter selector and fixture](../src/recipes/authoritative-navigation/shelter.ts)

## Keep group roles stable

Compare **Versioned goal regions** with **Replan on every update**. The observed target jitters within a region, crosses into the next region on tick 16, loses a usable slot on tick 26 and loses a group member on tick 34. Both policies use the same event sequence, the same movement and one shared route queue.

| Policy | Group replans | Route queries | Obsolete ready results | Pending jobs cancelled | Simulation ticks | Compute p95 (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Every observation update | 27 | 27 | 24 | 24 | 93 | 1.03 |
| Versioned regions | 4 | 5 | 0 | 0 | 77 | 0.71 |

The queue peaked at two pending jobs for both policies. The longest wait from a new assignment to an accepted route was two ticks, and the remaining NPC reached the same final slot in both runs. Region boundaries use hysteresis so noise near a boundary leaves a current intent in place. A true region change or an invalid slot can replace an assignment. A roster change preserves valid assignments of surviving members. Cancel queued work on replacement and discard any ready result from the superseded version. Keep those rules around whichever gameplay planner or state machine owns the goal. [Role assignment and fixture](../src/recipes/authoritative-navigation/roles.ts)

## Inspect a seeded route trial

The menu replays pair **30** from the full sweep. Compare the three movement variants around the angled obstacle. The queued repair reaches the original goal and both movement controls stop safely. Try **Nearby goal · long corridor** for pair **29** and **Disconnected goal** for pair **0**. Pair 0 remains blocked.

The batch uses seed `0x6ab94801` and 96 pairs on a flat box level with an L-shaped obstruction and a sealed region. There are 24 pairs across the separator. The angled box is a runtime edit after baking, so all three controllers see it and the original navmesh omits it. The controller checks the swept cylinder against the rotated rectangle in its local frame. Every policy uses the same pairs and body checks. The queued run shares one repair queue per cohort of eight independent NPCs, with no NPC-to-NPC avoidance.

| Mode | Actual arrivals | Blocked | Complete navcat queries | Repairs queued | Query p95 (ms) | Cohort tick p95 / peak (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Checked straight movement | 27 | 69 | — | — | — | 0.024 / 0.492 |
| Navcat and checked movement | 56 | 40 | 72 | — | 0.088 | 0.039 / 0.761 |
| Navcat and queued grid repair | 72 | 24 | 72 | 40 | 0.080 | 0.037 / 10.108 |

All modes rejected all 24 separated pairs. There were zero timeouts and zero false arrivals. Arrival requires reaching the accepted tolerance on the requested floor and a clear standing pose. The tick figures cover movement plus repair dispatch, after a 24-pair warm-up. Measure the peak alongside the typical tick when choosing a shared queue budget. [Fixture and seeded sampler](../src/recipes/authoritative-navigation/route-sweep.ts) · [Repair queue](authoritative-navigation.md#schedule-repairs-across-server-ticks)

In pair 29, the angled box blocks the first leg. The goal is 4.18 m from the stopped NPC in a straight line. The remaining navcat corridor goes around the L-shaped wall and is 8.77 m long. Searching a local window around the goal misses that detour. The repair now rejoins the corridor 5 m along the remaining path and follows the rest with the live body sweep. The regression test requires arrival at the original goal and retains the disconnected control. [Local rejoin implementation](../src/recipes/authoritative-navigation/move-action.ts) · [Regression tests](../test/creator-scenarios.test.ts)
