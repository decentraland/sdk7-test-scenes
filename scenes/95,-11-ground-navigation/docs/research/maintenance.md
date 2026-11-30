# Navigation maintenance and preservation

## Reproduce a failure at the right layer

Start with the relevant case from the [manifest](../../tools/catalog/manifest.json) and use `pnpm compare:catalog --verify-only --case=CASE`. Use the [lab reference](../lab.md#maintain-a-recipe-or-benchmark) to determine whether you also need a native adapter or a live Explorer client. The early [failure analysis](snapshots/navmesh-catalog-correctness-fixes-2026-11-24.md) and [unsupported analysis](snapshots/navmesh-unsupported-api-retrospective-2026-11-24.md) explain how to isolate the planner, the JavaScript wrapper and the movement contract.

Run these retained API diagnostic probes from the scene directory. Each emits intermediate observations to help explain a regression.

| Probe | What to inspect |
| --- | --- |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-detour-detail-triangle.mts` | Keep Detour polygons in place and degenerate only their detail triangles. Compare the raw height response at the seam against the known floor height. |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-any-angle-corridor.mts` | Set two area costs and inspect whether the extracted navcat corridor contains the goal, whether straight-path output reaches it, and whether the expensive region changes the route. |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-offmesh-height.mts` | Independently change projection of both Detour link anchors and check reachability of stacked pads after removing the intended floor. |

The [regression catalogue](../recipes.md#find-more-cases-beyond-the-menu) provides the current verdicts. A diagnostic probe can demonstrate a bad intermediate state that the scene adapter is designed to reject.

## Capture Explorer evidence

Use the documented [local and hosted event capture](../reproduce-catalogue.md#explorer-evidence). Record the client flavor, version, SDK, factory digest, fixture, scenario variant, revision and run date with accepted and failed results. Capture structured scene events before rotating the log. Preserve actor and reservation relationships using stable labels. Store client logs and authentication state separately from shareable evidence.

The [Unity renderer triage](snapshots/navmesh-explorer-smoke-and-failure-triage-2026-11-24.md) documents successful windowed checks after headless tests missed startup or stopped in the renderer. Distinguish early renderer failures from failed navigation assertions. When comparing another client, collect a separate verdict on that client.

Use a hosted shared realm for independently authenticated guests. Multiple processes and skip-auth flags alone did not give the previous run separate authenticated identities. See the [failed attempt](snapshots/navmesh-multiplayer-explorer-attempt-2026-11-25.md) and [passing hosted setup](snapshots/navmesh-multiplayer-zone-pass-2026-11-25.md). A published result needs the deployed entity or revision, client and scenario alongside the CI run. See the [deployment verification](snapshots/navmesh-zone-deployment-2026-11-25.md).

The unpublished Detour worktree diff matches the retained sliced-search patch by stable Git patch ID. See the [upstream handoff](README.md#detour-upstream-handoff) for its relationship to the shipping patch.

## Remaining material

The [research source inventory](source-inventory.json), [discussion inventory](discussions/source-inventory.json), [temporary tool inventory](tool-snapshots/source-inventory.json) and [historical report manifests](../../benchmarks/recorded/history/) state which sources have been transferred. Before retiring an external source, check its technical sections and attachments against files in a standalone export. Record an explicit disposition for duplicate and superseded material.

The [Explorer capture snapshots](tool-snapshots/explorer-capture/) and [Node and native snapshots](tool-snapshots/node-and-native/) preserve earlier tool source in text form. Historical paths are placeholders. Use these records to recover variants, ports, scene-event selectors and expected sequences before parameterizing a runner. The live guest method above supersedes the old authentication helper.

- Promote the useful historical captures to parameterized runners, especially the GLB kit renderer modes, bridge and delivery captures, and procedural replay retries. Pass executable paths and realms as inputs and record the deployed entity with the result.
- Review tracker-only progress, source claims, follow-up acceptance and any referenced original inputs beyond the four retained discussion histories. Keep public source links where available. Distinguish an unavailable original from a fixture that can generate a new equivalent.
- Recheck report provenance for every input and method. Some older outputs lack per-file revision or client metadata. Use supporting experiment notes to establish the provenance and label undocumented fields explicitly.
