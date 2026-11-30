# Navigation research and porting

Start with the [cookbook](../recipes.md) to choose a working pattern. Use [coverage and next cases](../coverage-audit.md) to see which behavior the lab actually checks and what a new port would need to prove. The [measured catalogue](../../benchmarks/recorded/) and [reference fixtures](../../benchmarks/recorded/fixtures/) contain the current measurement and inputs for verifying a rerun.

## Candidates for a new port

| Problem | Starting point | Useful next control |
| --- | --- | --- |
| Shorter continuous routes on a flat mesh | Reuse the lab's funnel and checked navcat shortcut. Compare with [Polyanya](https://github.com/vleue/polyanya) on the same triangles. | Judge length and swept containment separately. For weighted paths, compare total area cost after smoothing. [Native route replay](../procedural.md#native-route-replays) |
| Procedural rooms with transformed islands | Compose pre-baked rooms through the lab's portal graph or use [landmass](https://github.com/andriyDev/landmass) as the native reference. | Remove and restore an entire island. Reject stale references without disrupting routes on unchanged floors. [Procedural floors](../procedural.md) |
| Narrow, moving passages shared by different radii | Use the same obstacle edits and clearance controls for navcat and Detour. [DotsNav/LCT](https://github.com/dotsnav/dotsnav) is a native reference for querying several radii directly. | Match the sweep oracle around tangent corners. Check ownership and allocation behavior before porting from Unity. [Width comparison](../planar-width.md) |
| Sparse updates to irregular geometry | Try dirty tile rebuilds. For compact voxel edits, inspect [recast4j](https://github.com/recast4j/recast4j) or [DotRecast](https://github.com/ikpil/DotRecast). | Compare full rebuild with incremental edits on the same sequence. Measure obsolete work, publication latency and the first valid route. [Coupled-floor examples](../procedural.md#coupled-floor-edits) |
| Multi-agent job scheduling | Route individual agents on the mesh. Reserve timed resources using the lift or HTN/HFSM controller. [Safe Interval Path Planning](https://publications.ri.cmu.edu/sipp-safe-interval-path-planning-for-dynamic-environments) is a candidate for larger schedules. | Report deadlock and starvation as well as collisions. Retain the blocked-lift, failed-reservation and partial-route controls. [Timed lifts](../procedural.md#timed-transfer-between-two-lifts) · [Helper delivery](../htn-delivery.md) |
| Regular grids or any-angle paths | Start with the cell-graph control in [procedural floors](../procedural.md). Compare with [Lazy Theta*](https://ojs.aaai.org/index.php/AAAI/article/download/7566/7427) for shortcut costs. | Sweep clearance and support between endpoints. Explicitly model floor transitions and avoid equating line of sight with walkability. |

## Detour upstream handoff

The [wall-segment patch](../../tools/catalog/upstream-patches/detour-wall-segments-upstream.patch) and [sliced-search patch](../../tools/catalog/upstream-patches/detour-sdk7-sliced-query-upstream.patch) contain upstream regression tests. The scene uses the [combined shipping patch](../../tools/catalog/patched-detour.patch) and the [pinned build procedure](../reproduce-catalogue.md#rebuild-the-patched-detour-factory).

For debugging, use the [production practices](../practices.md) and [maintainer runbook](maintenance.md). Keep a tested version, input, failure control and reproduction command with each new result.

## Historical revision

The [complete published research and evidence snapshot](https://github.com/decentraland/sdk7-test-scenes/tree/9dd37e68737735a36ad54fd2432ed52349186e3c/scenes/95%2C-11-ground-navigation) preserves the original discussions, donor surveys, early timing matrices, launch scripts and 116 full raw reports. The current source keeps the runnable workflows and a measured catalogue for the shipped factory.
