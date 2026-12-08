# Navigation practices for SDK7

[Creator quick start](../README.md) · [Recipe bank](recipes.md) · [Performance](performance.md)

## Bake what the NPC can use

Start with an offline bake of the walkable collision triangles in SDK7 scene coordinates. Choose physical surfaces explicitly. Apply instance transforms and check triangle winding after a reflection. Use actual collider footprints for obstacles and links. To reproduce a bake after reauthoring, fingerprint the transformed physical geometry, link definitions, agent profile and effective bake settings. [SDK7 collider masks](https://docs.decentraland.org/creator/scenes-sdk7/3d-content-essentials/colliders) · [glTF transforms](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#transformations)

Set radius, height, maximum step and slope against your tightest intended passes. Test clearances just inside and outside the threshold. In a port, compare effective voxel settings and verify that narrow landings survive erosion. Consider tiles when you need localized edits or streaming. Check seams, stacked floors and cross-tile links after changes. [Recast settings](https://recastnav.com/structrcConfig.html) · [navcat tiled meshes](https://github.com/isaac-mason/navcat#tiled-navmesh)

Start with [SDK7 authoring](recipes.md#sdk7-authoring) for collision layers, transformed ramps and parcel bounds, or [offline bake freshness](recipes.md#offline).

## Keep the floor and destination through the whole query

Carry the intended floor from target selection through nearest-polygon projection, corridor search, path extraction and movement. Set a snap tolerance for your scale and reject other floors. Check that the corridor reached the destination polygon, the path buffer includes the endpoint, and the follower reached that point within tolerance. Treat partial corridors as their own outcome.

A horizontal shortcut under an upstairs goal can look clear. **RECIPE-RAYCAST Reject a navmesh shortcut to another floor** checks arrival beyond the horizontal ray. The Detour 0.44.0 wrapper supplies no visited-polygon buffer on that raycast, so its recipe checks surface movement as well. [Gameplay recipes](recipes.md#gameplay) · [Detour query contract](https://recastnav.com/classdtNavMeshQuery.html) · [JS query wrapper](https://github.com/isaac-mason/recast-navigation-js/blob/main/packages/recast-navigation-core/src/nav-mesh-query.ts)

## Respond to the change you observed

| What changed | Start with | Verify in your scene |
| --- | --- | --- |
| An avatar or NPC crossed the route | Local avoidance and progress checks | Clearance, sustained stalls and how many agents arrive |
| Several NPCs need route repair at once | Check progress each movement tick and dispatch repairs from one shared queue | Peak dispatch time, time spent waiting, expirations and arrival on the original floor. [Server reference and budget defaults](authoritative-navigation.md#schedule-repairs-across-server-ticks) |
| A door changed state | An access filter or an authored door action | Per-agent permissions, the latest state at entry and the full door sweep |
| A planned geometry state changed | Swap a prepared mesh with a new revision | First usable route, invalidated old corridors and cost of holding both meshes |
| Walkable surfaces changed independently | Replace affected tiles or use a supported TileCache configuration | Valid seams, retained links and queue-to-route delay |

Use filters to express access and costs to express preference. Activate a mesh revision only once the whole replacement is ready. Keep the previous mesh on a failed import, discard stale query results and revalidate any active corridor affected by the edit. Measure queue wait and time until the NPC has a new route alongside rebuild CPU time. [Runtime operations recipes](recipes.md#runtime-operations) · [Detour TileCache](https://recastnav.com/classdtTileCache.html)

## Give special movement an executor

Name off-mesh actions and give each one a direction, entry conditions and a recovery path. The controller owns jumping, climbing, crouching, reservations and support checks before returning to ordinary movement. Verify the full capsule clearance, the moving door's whole sweep and the landing after any change during the action. Test reservations and arrival at single-lane chokepoints alongside avoidance. [Navigation API recipes](recipes.md#navigation-apis) · [Traversal fixtures](lab.md#traversal-tests) · [SDK7 asynchronous raycasts](https://docs.decentraland.org/creator/scenes-sdk7/interactivity/raycasting)

## Debug the first incorrect result

| Symptom | First evidence to collect | Start with |
| --- | --- | --- |
| NPC walks toward the wrong floor | Requested and projected XYZ, floor IDs, destination polygon and endpoint status | [Floor selection and shortcut recipes](recipes.md#recipe-bank) |
| A door closes and the NPC keeps moving through it | Door state, mesh revision, active corridor and the first replan tick | [Gameplay](recipes.md#gameplay) and [Runtime operations](recipes.md#runtime-operations) |
| A jump reaches an invalid landing | Link identity, takeoff and landing conditions, ray request and result ticks | [Traversal checks](lab.md#check-live-sdk7-collisions-and-transforms) |
| More agents lower the arrival rate | Frame budget, queue age, arrivals, stalls and clearance on identical starts | [Crowd load comparison](performance.md#crowd-load-comparison) |

Reduce failures to a minimal fixture with a known seed and timed events. Log the mesh revision, agent profile, projected refs, exact query status and next controller action. For an SDK7 ray, record request and result ticks, mask and hit location. Keep the failure control alongside the positive case. A recorded replay with stable scene keys helps reproduce a hit on a different checkout. [SDK7 authoring and replay](recipes.md#sdk7-authoring)
