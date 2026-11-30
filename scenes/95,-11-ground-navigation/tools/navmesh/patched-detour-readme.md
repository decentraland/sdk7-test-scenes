
## Patched Detour queries

The sibling `src/navmesh/detour-wasm.mjs` contains the patched factory used by this runtime and its baker. Copy it with the runtime.

```ts
import { getPatchedDetour } from './navmesh/runtime.mjs'
import mesh from './navmesh/examples/glb-mesh'

const query = await getPatchedDetour(mesh)
try {
  query.setFlags(0xffff, 0)
  const edges = query.wallSegmentsAt([12.4, 0, 2.6], { includePortals: true })
  const corridor = query.findSlicedCorridor([12.4, 0, 2.6], [8, 3, 11.5], {
    iterationsPerBatch: 8,
    maxIterations: 256,
  })
  console.log(edges?.segments, corridor.complete)
} finally {
  query.dispose()
}
```

Set the flags to match the polygon flags authored for the NPC. A segment with `neighbourRef` zero is a wall for that filter. If the result has `truncated` set, rerun with a larger `maxSegments` before using the whole boundary. `findSlicedCorridor` runs its bounded batches in one call and returns polygon references for a complete corridor. Use `openNavigation().route()` for ordinary SDK scene-local waypoints.
