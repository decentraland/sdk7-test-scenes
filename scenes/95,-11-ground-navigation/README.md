# Ground navigation for Decentraland SDK7

Give an NPC a route through ramps, stacked floors and changing access rules. Try the same two-floor example with navcat and Detour, then copy the kit that fits your scene.

[Open Ground Navigation Lab in Explorer](https://decentraland.zone/jump/?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=95,-11). Open **Traversal tests** and pick **Two floors · navcat live** or **Two floors · Detour live**. The yellow NPC should reach the upper-floor marker. The isolated platform should report unreachable. The label shows **PASS** when both checks succeed. Switch examples to compare the same route and see the timing for a batch of 64 queries.

## Choose an engine

| Your scene | Start with | What to check |
| --- | --- | --- |
| A few NPCs on baked floors, ramps or patrols | **navcat**. Its JavaScript kit has the smaller download and SDK7 bundle. | Correct floor, endpoint and clearance on the agent's tightest route. |
| An existing Recast/Detour pipeline or a feature specific to Detour | **Detour**. Use the matching bake kit or validate your prepared mesh against its runtime version. | WASM startup on the target client and availability of the exact query API. |
| Frequent route requests | **Both on the same baked surfaces and route list**. | First-open time, query latency and complete routes. See the [measurement guide](docs/performance.md#choose-what-to-measure). |
| Many NPCs meeting at chokepoints | **Both on your workload**. Use the same agent sizes, starting positions and goals. | Arrivals, stalls, spacing and update cost together. See the [crowd comparison](docs/performance.md#crowd-load-comparison). |
| Doors, per-agent permissions or changing walkable geometry | **The engine that passes your change scenario**. | Access filters, rebake and mesh replacement have different costs. Start with the [runtime recipes](docs/recipes.md#runtime-operations). |
| Jumps, climbs or stance changes | **Either planner with a scene movement controller**, once the required link passes. | Entry clearance, interruption recovery and landing support. See [special movement](docs/practices.md#give-special-movement-an-executor). |

The downloadable Detour kit uses the stock WASM. Some advanced lab tests use [an optional custom Detour binding](docs/lab.md#optional-detour-wall-segment-binding). Godot and landmass appear in the [standalone comparison and scene replays](docs/lab.md#recorded-results).

## Choose and copy a navigation kit

| Engine | SDK7 copy kit | Optional offline tools | Clean SDK7 bundle |
| --- | --- | --- | ---: |
| navcat 0.4.1 + mathcat 0.0.12 | [25,592 B](downloads/navcat-sdk7-v1.zip?raw=true) | [Bake and measure · 37,049 B](downloads/navcat-bake-v1.zip?raw=true) | 3,187,784 B |
| Detour via recast-navigation 0.44.0 | [235,886 B](downloads/detour-sdk7-v1.zip?raw=true) | [Bake and measure · 232,470 B](downloads/detour-bake-v1.zip?raw=true) | 5,114,504 B |

The bundle figures include the SDK7 7.30.1 runtime, starter and example mesh. The ZIP figures are the bytes you download. [Archive checksums](downloads/SHA256SUMS)

Copy `src/navmesh` from one SDK7 kit into your existing scene. The kit includes the selected engine and its dependencies. Add the import and call to your existing entry point.

```ts
import { startNavigationExample } from './navmesh/examples/starter'

export function main() {
  startNavigationExample()
}
```

Open your scene in Explorer and check the same upper-floor arrival and unreachable platform. Both kits passed in Desktop Explorer `v0.199.0-alpha-main`. Find timing details in the `[navmesh-two-floors]` log.

To use your own NPC, follow the archive README for opening a prepared mesh once and feeding complete route points to your controller. The matching offline kit bakes indexed collision triangles in scene coordinates and times your own route list. Keep the bundled licence notices with the code and use `SOURCE.json` to check versions.

If you use a coding agent, give it this README and the recipe closest to your mechanic.

> Add the selected navigation kit to my existing SDK7 scene. Copy `src/navmesh` from its ZIP, wire the two-floor starter into the current `main()`, then use the recipe to adapt my NPC. Preserve the current SDK dependencies. Check both an arrival and a route that should fail.

## Procedural floors

In **Traversal tests → Procedural floors**, pick a seed, NPC profile and navigation method. Compare prepared rooms, direct polygons, full bake, Detour TileCache, navcat cached tiles and a cell graph on the same layout. Watch an NPC reroute after a passage changes. **Polyanya and landmass replays** shows the recorded planar and modular references. [Controls and measured comparisons](docs/procedural.md)

**Changing passage width** shows two NPC sizes reacting to a moving obstacle. In this fixture, Detour TileCache updates took 0.20–0.41 ms p95 per size in Node. Full updates took 11–30 ms with Detour and 113–144 ms with navcat. The DotsNav replay shows both sizes on one edited planar triangulation. [All measured cases and reproduction](docs/planar-width.md)

## Creator recipes

| If you need to… | Start here |
| --- | --- |
| Pick the clicked floor, respect collision masks or bake a transformed GLB | [SDK7 authoring](docs/recipes.md#sdk7-authoring) |
| Avoid a wrong-floor shortcut, time a swinging door or change stance under a beam | [Gameplay](docs/recipes.md#gameplay) |
| Apply a spill to one floor, dispatch an off-mesh action or use per-agent access rules | [Navigation APIs](docs/recipes.md#navigation-apis) |
| Swap meshes safely, stream tiles or prioritize replans | [Runtime operations](docs/recipes.md#runtime-operations) |
| Detect stale output when colliders or bake settings change | [Offline bake](docs/recipes.md#offline) |

The [recipe bank](docs/recipes.md#recipe-bank) has 29 recipes with expected outcomes and 28 Explorer menu examples. Use the [machine-readable index](tools/catalog/creator-recipes.json) to find relevant fixtures, runners and source files by symptom or case ID. Use the [SDK7 navigation practices](docs/practices.md) when adapting a recipe to your own geometry, agents and movement controller.

## Per-case performance

In one two-floor Desktop Explorer run, navcat opened the prepared mesh in **6 ms** and ran 64 queries in **6 ms**. Detour took **32 ms** to open, including stock WASM startup, and **4 ms** for the same query batch. The scene uses a millisecond clock. [Run conditions](docs/performance.md#two-floor-menu-example)

Match your case and engine variant in the [164-case Node comparison and 29 recipe phase timings](docs/performance.md#per-case-performance). The Node table measures fixture setup, work and assertions. Use the [Explorer query measurements](docs/performance.md#live-detour-probe) and [crowd load results](docs/performance.md#crowd-load-comparison) to design checks for startup, query batches and update budgets on your target client.

The [lab reference](docs/lab.md) covers local setup, advanced traversal fixtures, reproducing the four-backend comparison and SDK7 integration. See [Rebuild the copy kits](docs/lab.md#rebuild-the-copy-kits) for packaging and independent build checks.
