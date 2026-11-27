# Procedural floors

[Ground Navigation Lab](../README.md) · [Performance](performance.md)

In Explorer, open **Traversal tests → Procedural floors**. Pick a seed, navigation method and NPC profile, then choose **Run round**. The yellow NPC starts at the same XZ as the goal two floors above. The marked lower passage closes after the NPC starts moving. The NPC holds while the update drains, follows the other stair and reaches the green marker. A disconnected shelf is the negative control.

**Edit · Remove support** removes the marked collider and surface. **Edit · Place obstacle** places a box on the same route. TileCache runs the obstacle event. The full bake variants exclude the blocked ramp strip to give equivalent passability. Prepared/direct rooms and the cell graph disable the explicit connector. Reachability is comparable here. The geometry each backend updates depends on its method.

**Run connector** starts directly at a service transition. The scout may climb the service ladder. The heavy NPC takes a stair instead. The lift waits and moves along an authored connection. The drop is downward only. The visible NPC follows scripted waypoints for those special movements. This example checks route selection and arrival. For contact, reservation, boarding and interruption checks, see [Traversal tests](lab.md#traversal-tests).

## Layouts and search

The four selectable seeds generate repeatable three-deck layouts using one notched room template. They vary upper stair location, room rotation and available service transitions. For placement, the module looks up the template in its own coordinate frame. The moving actors share a typed inter-floor graph. Each mode computes local legs from its own navigation representation. The full meshes contain every deck and stair surface, and their native queries in this comparison evaluate same-floor legs. The shared graph enforces transition direction, capability and wait costs.

| Method | What changes |
| --- | --- |
| Prepared rooms · navcat | Import one offline-baked local mesh per NPC profile. Transform queries into the room frame and connect the results through directed portal edges. |
| Direct polygons · navcat | Create five connected convex polygons with analytically inset boundaries from the room shape. Compare their first route and distance with the baked room. |
| Full bake · navcat | Bake the entire round at open and rebuild from its surfaces after the edit. |
| Full bake · Detour | Same round inputs, stock Recast/Detour WASM and a full bake after the edit. |
| Local edits · Detour TileCache | Prepare tiled layers and add a native box obstacle across the tile seam. Apply one TileCache update per SDK tick while the bot holds. Replan once the queue reports ready. |
| Cell graph · ngraph.path | Build a floor-local 25 cm cardinal graph with conservative footprint checks. The shared portal graph supplies direction, profile and floor IDs. |

## Reproduce the measurements

```sh
pnpm test test/procedural-rounds.test.ts
pnpm compare:procedural
```

The comparison writes `.comparison/procedural-rounds.json` with every seed, profile and backend. It records generation, preparation, first request, repeated query p50/p95, edit-to-route delay, route distance, data size when serializable and final outcomes. Each row uses a warm-up and five measured trials with 24 repeated queries per trial. The headless runner drains queued work immediately. Its timings describe Node work and query latency. In Explorer, `[ground-procedural]` records the equivalent end-to-end outcome, update ticks, coarse wall measurements and peak work of the whole scene callback, including drawing the route. TileCache's byte count describes the serialized Detour navmesh and excludes the tile-cache heap.

<!-- procedural-results:begin -->
## Recorded results

All 48 Node configurations rerouted after the obstacle and reached the upper floor. v24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. The runner initialized Detour once before these timings. Tables show elapsed milliseconds.

| Method | First usable route p50 across rows | Warm query p95 across rows | Close-to-route p50 across rows |
| --- | ---: | ---: | ---: |
| Prepared rooms | 0.36–0.94 | 0.13–0.59 | 0.09–0.17 |
| Direct polygons | 0.29–0.71 | 0.12–0.24 | 0.07–0.17 |
| Full navcat | 16.61–23.22 | 0.16–0.41 | 16.16–20.97 |
| Full Detour | 5.79–9.47 | 0.14–0.61 | 5.81–8.41 |
| Detour TileCache | 10.19–16.67 | 0.13–0.27 | 0.39–0.65 |
| Cell graph | 10.59–16.21 | 0.53–2.13 | 0.42–1.30 |

<details>
<summary>All 48 Node rows</summary>

| Seed | Profile | Method | First usable p50 | Query p50 / p95 | Close-to-route p50 | Peak update work |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| Stair loop | heavy | Prepared rooms | 0.39 | 0.10 / 0.19 | 0.13 | 0.00 |
| Stair loop | heavy | Direct polygons | 0.49 | 0.12 / 0.22 | 0.12 | 0.00 |
| Stair loop | heavy | Full navcat | 18.15 | 0.10 / 0.20 | 18.81 | 19.29 |
| Stair loop | heavy | Full Detour | 6.48 | 0.11 / 0.33 | 6.36 | 6.02 |
| Stair loop | heavy | Detour TileCache | 16.67 | 0.15 / 0.23 | 0.61 | 0.11 |
| Stair loop | heavy | Cell graph | 12.12 | 1.12 / 1.73 | 1.04 | 0.00 |
| Stair loop | scout | Prepared rooms | 0.94 | 0.18 / 0.59 | 0.17 | 0.00 |
| Stair loop | scout | Direct polygons | 0.71 | 0.12 / 0.24 | 0.17 | 0.00 |
| Stair loop | scout | Full navcat | 23.22 | 0.16 / 0.41 | 20.16 | 33.62 |
| Stair loop | scout | Full Detour | 9.47 | 0.15 / 0.61 | 8.41 | 9.47 |
| Stair loop | scout | Detour TileCache | 12.32 | 0.10 / 0.13 | 0.50 | 0.12 |
| Stair loop | scout | Cell graph | 14.00 | 1.23 / 2.13 | 1.30 | 0.00 |
| Service ladder | heavy | Prepared rooms | 0.36 | 0.11 / 0.15 | 0.10 | 0.00 |
| Service ladder | heavy | Direct polygons | 0.45 | 0.08 / 0.19 | 0.08 | 0.00 |
| Service ladder | heavy | Full navcat | 22.36 | 0.14 / 0.19 | 20.97 | 22.41 |
| Service ladder | heavy | Full Detour | 6.29 | 0.11 / 0.16 | 6.17 | 6.52 |
| Service ladder | heavy | Detour TileCache | 11.81 | 0.11 / 0.27 | 0.41 | 0.06 |
| Service ladder | heavy | Cell graph | 13.74 | 0.60 / 1.05 | 0.59 | 0.00 |
| Service ladder | scout | Prepared rooms | 0.39 | 0.10 / 0.14 | 0.10 | 0.00 |
| Service ladder | scout | Direct polygons | 0.40 | 0.08 / 0.13 | 0.08 | 0.00 |
| Service ladder | scout | Full navcat | 18.57 | 0.10 / 0.26 | 16.98 | 19.37 |
| Service ladder | scout | Full Detour | 6.17 | 0.11 / 0.19 | 6.41 | 7.86 |
| Service ladder | scout | Detour TileCache | 14.65 | 0.16 / 0.23 | 0.65 | 0.07 |
| Service ladder | scout | Cell graph | 16.21 | 0.58 / 1.18 | 0.55 | 0.00 |
| Service lift | heavy | Prepared rooms | 0.37 | 0.11 / 0.20 | 0.11 | 0.00 |
| Service lift | heavy | Direct polygons | 0.31 | 0.07 / 0.14 | 0.07 | 0.00 |
| Service lift | heavy | Full navcat | 16.61 | 0.09 / 0.20 | 16.16 | 21.42 |
| Service lift | heavy | Full Detour | 5.79 | 0.10 / 0.14 | 5.81 | 5.51 |
| Service lift | heavy | Detour TileCache | 11.26 | 0.09 / 0.21 | 0.41 | 0.09 |
| Service lift | heavy | Cell graph | 11.17 | 0.43 / 0.64 | 0.51 | 0.00 |
| Service lift | scout | Prepared rooms | 0.38 | 0.09 / 0.13 | 0.10 | 0.00 |
| Service lift | scout | Direct polygons | 0.31 | 0.08 / 0.12 | 0.08 | 0.00 |
| Service lift | scout | Full navcat | 18.79 | 0.13 / 0.16 | 18.07 | 22.76 |
| Service lift | scout | Full Detour | 6.19 | 0.10 / 0.18 | 6.63 | 6.47 |
| Service lift | scout | Detour TileCache | 10.19 | 0.10 / 0.21 | 0.45 | 0.06 |
| Service lift | scout | Cell graph | 13.23 | 0.40 / 0.53 | 0.42 | 0.00 |
| Rotated rooms | heavy | Prepared rooms | 0.46 | 0.13 / 0.20 | 0.15 | 0.00 |
| Rotated rooms | heavy | Direct polygons | 0.45 | 0.11 / 0.15 | 0.12 | 0.00 |
| Rotated rooms | heavy | Full navcat | 18.69 | 0.11 / 0.24 | 16.57 | 21.33 |
| Rotated rooms | heavy | Full Detour | 6.46 | 0.11 / 0.19 | 6.96 | 8.40 |
| Rotated rooms | heavy | Detour TileCache | 14.58 | 0.10 / 0.19 | 0.39 | 0.05 |
| Rotated rooms | heavy | Cell graph | 10.59 | 0.66 / 1.02 | 0.73 | 0.00 |
| Rotated rooms | scout | Prepared rooms | 0.50 | 0.10 / 0.20 | 0.09 | 0.00 |
| Rotated rooms | scout | Direct polygons | 0.29 | 0.09 / 0.17 | 0.09 | 0.00 |
| Rotated rooms | scout | Full navcat | 18.96 | 0.10 / 0.16 | 18.09 | 19.33 |
| Rotated rooms | scout | Full Detour | 6.16 | 0.10 / 0.20 | 6.33 | 6.26 |
| Rotated rooms | scout | Detour TileCache | 10.27 | 0.09 / 0.19 | 0.39 | 0.05 |
| Rotated rooms | scout | Cell graph | 12.60 | 0.62 / 0.83 | 0.61 | 0.00 |

</details>

Desktop Explorer v0.200.0-alpha-main, SDK7 7.30.1, local scene. One run per row using the scout. The first full Detour row includes WASM initialization within this test order. The millisecond clock can report zero for short spans. Explorer edit time includes the wait between updates and differs from Node update work.

| Seed | Method | Event | Open | Edit to route | Update ticks |
| --- | --- | --- | ---: | ---: | ---: |
| Stair loop | Prepared rooms | Box | 2 | 0 | 1 |
| Stair loop | Direct polygons | Box | 4 | 1 | 1 |
| Stair loop | Full navcat | Box | 75 | 36 | 1 |
| Stair loop | Full Detour | Box | 56 | 7 | 1 |
| Stair loop | Detour TileCache | Box | 22 | 22 | 4 |
| Stair loop | Cell graph | Box | 18 | 2 | 1 |
| Service lift | Prepared rooms | Support removed | 2 | 0 | 1 |
| Service lift | Prepared rooms | Lift | 3 | — | 0 |
<!-- procedural-results:end -->
