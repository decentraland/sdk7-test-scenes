# Changing passage width

[Ground Navigation Lab](../README.md) · [Procedural floors](procedural.md)

Open **Traversal tests → Changing passage width**. The cyan scout has a radius of 0.30 m. The gold heavy NPC has a radius of 0.55 m. **Start NPCs and narrow** moves both NPCs 2 m along a shared safe approach, narrows the opening and replans from their current positions. Both then follow their routes to the green marker. The next two controls show the routes after a further narrowing and reopening.

| Opening | Scout | Heavy |
| --- | --- | --- |
| 1.50 m at spawn | Shortcut | Shortcut |
| 0.90 m after moving | Shortcut | Go around the island |
| 0.50 m | Go around the island | Go around the island |
| 1.50 m reopened | Shortcut | Shortcut |

An independent check sweeps a disk over every straight segment against the island, leaf and outer bounds. A route that merely avoids a centerline intersection can still fail. For example, one stale shortcut through the 0.90 m opening had 0.15 m of clearance and was unsafe even for the scout. The tests also reject live paths retained after the 0.50 m edit.

## What changes in each method

| Method | Representation and edit |
| --- | --- |
| Authored portal | Uses prepared approach points and the opening width to admit an agent whose diameter fits. The handwritten detour is appropriate to this room. |
| navcat and Detour full bake | Rebuild the walkable parts of the floor per radius. A 5 cm cell size and 0.1-voxel contour simplification tolerance preserve the corners in this fixture. |
| Detour TileCache | Prepares static tiles per radius and carves an inflated temporary box. The edited footprint is padded by the voxel-rounded radius plus one cell. The static contours use two extra cells of erosion in this fixture. |
| DotsNav / LCT | Inserts and removes the leaf on one constrained triangulation. The search takes each agent radius as input. The scene replays native routes. It converts circular turns to a tangent polyline and sweeps the same disk over it. [DotsNav source](https://github.com/dotsnav/dotsnav) · [LCT paper](https://mkallmann.github.io/papers/14-tog-lct.pdf) |

All 40 route checks passed with these settings. With the initial 1.3-voxel contour tolerance and ordinary static erosion, the scout still selected the correct side but the TileCache detour cut a corner with only 0.233 m of clearance. The heavy's detour had 0.536 m in both full bakes and 0.466 m in TileCache. The sweep caught these errors even when the path query reported a complete route.

A local Explorer preview passed all four width states in all five modes. Both NPCs reached the goal after the first narrowing in each mode, including the DotsNav replay.

## Measurements

Preparation or edit / route query, both p95 in milliseconds. Each row uses one warmup and 20 measured trials on Windows, Intel Core Ultra 9 275HX. SDK methods use Node 24.22.1. DotsNav runs in Unity 6000.3.9f1 with Entities 1.4.2 and Collections 2.6.2. The two DotsNav rows per width share the same measured edit. SDK timings are per radius. Treat the two runtimes as separate timing references.

| Opening | NPC | Authored portal | navcat full bake | Detour full bake | Detour TileCache | DotsNav native |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1.50 m initial | Scout | 0.034 / 0.003 | 137.093 / 0.492 | 11.171 / 0.102 | 29.030 / 0.137 | 0.687 / 0.302 |
| 1.50 m initial | Heavy | 0.009 / 0.003 | 120.547 / 0.227 | 30.391 / 0.142 | 15.388 / 0.052 | 0.687 / 0.294 |
| 0.90 m | Scout | 0.001 / 0.003 | 135.050 / 0.550 | 11.100 / 0.162 | 0.412 / 0.067 | 0.297 / 0.307 |
| 0.90 m | Heavy | 0.001 / 0.004 | 112.656 / 0.291 | 27.732 / 0.246 | 0.202 / 0.072 | 0.297 / 0.305 |
| 0.50 m | Scout | 0.001 / 0.011 | 127.232 / 0.450 | 11.490 / 0.149 | 0.350 / 0.104 | 0.321 / 0.283 |
| 0.50 m | Heavy | 0.000 / 0.002 | 120.741 / 0.284 | 29.227 / 0.182 | 0.197 / 0.040 | 0.321 / 0.268 |
| 1.50 m reopened | Scout | 0.001 / 0.004 | 143.903 / 0.370 | 12.660 / 0.161 | 0.408 / 0.062 | 0.289 / 0.268 |
| 1.50 m reopened | Heavy | 0.000 / 0.002 | 118.505 / 0.257 | 29.325 / 0.181 | 0.201 / 0.046 | 0.289 / 0.263 |

The run tests planar circular bodies and edits to one obstacle. DotsNav returns tangent routes that touch the requested clearance. A controller with integration or steering error needs a margin. A future ground-navigation port would also need a separate representation for floors, transitions and moving platforms. The adapted Unity harness reported persistent native allocations on shutdown. The measured paths and timings are suitable for this short probe. Allocation ownership needs investigation before long-running use.

## Reproduce

Run the SDK tests and benchmark from the scene root.

```sh
pnpm test test/planar-width.test.ts
pnpm compare:planar-width
```

For real DotsNav routes, use PowerShell 7 and a licensed Unity 6000.3.9f1 editor. The verified [upstream commit](https://github.com/dotsnav/dotsnav/commit/0987a11c1edd519129f6e048bdb98d72d1aeed35) is Merge pull request #14 from dotsnav/dev. The probe uses the upstream triangulation, update, search and funnel source. It adapts the native list container APIs to Collections 2.6 and drives the algorithm directly from batch-mode C#.

```powershell
New-Item -ItemType Directory -Force .comparison | Out-Null
git -C .comparison clone https://github.com/dotsnav/dotsnav.git dotsnav-src
git -C .comparison/dotsnav-src checkout --detach 0987a11c1edd519129f6e048bdb98d72d1aeed35
pnpm exec tsx scripts/compare-planar-width.ts --fixture | Set-Content -Encoding utf8NoBOM .comparison/width-input.json
./tools/dotsnav/run-width-probe.ps1 -Unity "<path to Unity.exe>" -Upstream .comparison/dotsnav-src -Fixture .comparison/width-input.json -Result .comparison/width-native.json
pnpm exec tsx scripts/compare-planar-width.ts .comparison/width-native.json
```
