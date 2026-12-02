# Bake walkable surfaces

Use Node 24. The optional bake tool only runs while preparing assets. Copy the resulting TypeScript data file to your scene and pass it to the SDK7 kit for the same backend.

## Start with a box blockout

Run these commands from this kit's `tools/` folder. Keep `src/` beside `tools/` so the checker can open the matching runtime.

```sh
node blockout-surfaces.mjs blockout.json blockout-surfaces.json
node bake.mjs blockout-surfaces.json blockout-mesh.ts
node measure.mjs ../src/navmesh/runtime.mjs blockout-mesh.ts blockout-routes.json
```

Use `floor.min` and `floor.max` for the two `[x, z]` corners of one flat rectangle and `floor.y` for its height. Each box gives `min` and `max` corners as `[x, y, z]`. All coordinates are scene-local metres. Included boxes must stand on the floor plane and contribute blocked footprints on that plane. Use indexed surfaces or a GLB for ramps, stacked floors, rotated obstacles or walkable box tops.

`ignoreBelow` omits boxes whose height above the floor is strictly below the threshold. A box at the threshold stays in the bake. Set it only when the NPC's collision and movement controller explicitly allow crossing those boxes. `settings` passes through to the baker so you can set values such as `radius`, `cellSize`, `height` and `climb`.

The route list checks a doorway and low rail, a detour around a thin wall tip and rejection of a raised target. Match those checks to your own actor and layout after you replace the sample. `measure.mjs` verifies query status. Check the swept body and final arrival in your movement controller.

## Start with a GLB

Run these commands from the selected engine's `tools/` folder. Keep it beside the engine folder's `src/` and `models/` directories to run the sample. To bake your scene, change the model and output paths.

```sh
node glb-surfaces.mjs ../models/navmesh-example/two-floors.glb glb-surfaces.json
node bake.mjs glb-surfaces.json ../src/navmesh/examples/glb-mesh.ts
node measure.mjs ../src/navmesh/runtime.mjs ../src/navmesh/examples/glb-mesh.ts glb-routes.json
```

The starter GLB has a translated parent, a mirrored ramp, an upper deck and an isolated upper platform. A decorative bridge touches the island but carries no physics, so the default bake must reject that route. Mount `startGlbNavigationExample()` from the SDK7 kit. Then replace the GLB, change the route points in `glb-layout.ts` and `glb-routes.json`, and rerun the commands.

Use the `_collider` suffix on each collision object. The extractor walks the GLB's default scene and checks the node, its mesh and its parent for `_collider`, ignoring case. For custom SDK masks or authored collision mask overrides, pass all of your physics nodes by exact name after the output path. An explicit list replaces automatic selection. This only controls the bake. Use the same geometry in your scene's own collision setup. Include the blocking geometry as well as floors and ramps. Use simplified collision meshes if the visible geometry is detailed.

```sh
node glb-surfaces.mjs level.glb surfaces.json Ground_collider Vault_collider Wall_collider
```

The exported vertices are SDK7 scene-local `[x, y, z]` in metres with Y up. The sample's `GltfContainer` uses an identity SDK transform. Leave it at the origin and put placement in the GLB node hierarchy. The tool applies parent and child matrices or translation, rotation and scale, reflects glTF X for the SDK frame and reverses triangle winding if the combined transform reflects the mesh. Author the original floor and ramp triangles with their fronts facing up. A mirrored ramp still needs the same front-facing side as an unmirrored one. [glTF transforms and winding](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#transformations) · [Decentraland collider naming](https://docs.decentraland.org/creator/3d-modeling-and-animations/colliders)

Export the collider geometry as static, uncompressed GLB 2.0 triangles with embedded buffers and Float32 positions. Apply animation and deformation before exporting. The extractor reports unsupported selected geometry such as skinned, compressed or sparse meshes. It reads the default scene's rest transforms.

## Start with indexed surfaces

```sh
node bake.mjs surfaces.json mesh.ts
```

The input uses SDK7 scene-local coordinate triples `[x, y, z]` and indexed triangles for each surface. Wind each surface so the normals face up in SDK7 coordinates. The sample contains the two-floor layout used by the starter. Export your walkable collision triangles into the same shape. Include obstacles or carve gaps in the authored surfaces as appropriate.

The optional top-level `settings` object overrides the baker defaults. For example, `{ "radius": 0.3, "height": 1.6, "climb": 0.3 }` describes an agent in metres. Rebuild when colliders, their transforms or effective bake settings change. Add your own tests for reachable and unreachable endpoints.

`../SOURCE.json` records versions and checksums. The Detour baker reads the same patched factory as its SDK7 runtime from `../src/navmesh/detour-wasm.mjs`.

Copy `measure.mjs` separately when you want Node timings for your prepared mesh. Give it the matching SDK7 runtime, mesh and a route list. The sample `routes.json` records expected outcomes for the supplied surfaces.

```sh
node measure.mjs path/to/src/navmesh/runtime.mjs mesh.ts routes.json
```

The report records initial open time and five timed query batches per route. Run the same route list against both engines. Profile update and crowd costs in your game separately.
