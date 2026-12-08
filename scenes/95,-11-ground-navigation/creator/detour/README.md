# Add ground navigation to an SDK7 scene

Copy `src/navmesh` from this folder into your existing scene. The selected engine comes with the files it needs. The project needs its normal SDK7 dependencies. The kit's `tools/README.md` covers baking your own geometry.

To try the example, add the import and call inside your existing entry point.

```ts
import { startNavigationExample } from './navmesh/examples/starter'

export function main() {
  startNavigationExample()
}
```

Open the scene in Explorer. The yellow NPC should reach the marker on the upper floor. The label reports **PASS**, including the unreachable control on the isolated platform. The `[navmesh-two-floors]` log reports import and the timed query batch.

## Use a GLB level

Copy `models/navmesh-example/` into your scene alongside `src/navmesh/`. Swap the import and call in your existing `main()` for `startGlbNavigationExample` from `./navmesh/examples/glb-starter`. The copy kit ships a mesh for this model, so you can run the example immediately.

To swap in your own level, replace the model, update the `model`, `start`, `goal` and `isolated` fields in `src/navmesh/examples/glb-layout.ts`, then use the bake command from the kit's `tools/README.md` to regenerate `src/navmesh/examples/glb-mesh.ts`. The route goal uses the position of the walkable surface under the NPC's feet. Preview both the upper-floor arrival and the unreachable control after each geometry change.

The starter loads `GltfContainer` at scene origin with physics on the invisible `_collider` meshes only. Put level translations, rotations and scales in the GLB hierarchy so the visible model, collision geometry, prepared mesh and NPC all share the same SDK scene frame. If your game already mounts its model with custom physics masks, use that container and connect your NPC to the runtime as shown below. Pass the matching physics node names explicitly when you bake.

## Connect your own NPC

Copy only the runtime files and `types.ts` if you already have your own controller. Open the prepared mesh once, reuse the navigator to query XYZ scene-local coordinates, then dispose it before discarding it.

If a destination near a wall is outside the default projection window, pass an explicit X/Z half-extent in metres, for example `openNavigation(mesh, { snapHorizontal: 0.75 })`. It applies to both endpoints and accepts values from 0 to 16 m. The default is 0.55 m per horizontal axis and vertical validation stays at 0.35 m. Use the final route point as the projected goal and check its clearance in your movement controller.

```ts
import { openNavigation } from './navmesh/runtime.mjs'
import mesh from './navmesh/examples/mesh'

const navigator = await openNavigation(mesh)
const route = navigator.route([12.4, 0, 2.6], [8, 3, 11.5])
if (route.status === 'complete') {
  // Feed route.points to your NPC controller.
}
navigator.dispose()
```

Keep your scene settings and entrypoint. Keep a copy of the notices under `licenses/` with distributed code. `SOURCE.json` records versions and checksums. To update, replace the runtime and declarations as a unit, regenerate your prepared mesh with the matching bake kit and test your routes. Keep game geometry, behaviour and settings outside the copied folder.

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
