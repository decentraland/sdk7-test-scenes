# Navigation maintenance

Start with the relevant entry in the [case manifest](../../tools/catalog/manifest.json) and run `pnpm compare:catalog --verify-only --case=CASE`. The [worked registration example](../lab.md#trace-the-clicked-floor-recipe) traces a case from the source and failure control to its menu and timing. For new evidence, record the case, input, backend and version. Keep live SDK outcomes separate from Node or native timings.

## Diagnose the failure

| Command | What it isolates |
| --- | --- |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-detour-detail-triangle.mts` | Degenerate detail triangles and verify Detour's native height result at the seam. |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-any-angle-corridor.mts` | Compare weighted navcat corridors, check arrival after smoothing and separate native results from the shortcut control. |
| `pnpm exec tsx scripts/navigation-diagnostics/probe-offmesh-height.mts` | Move link anchors and remove the intended landing floor. Check that the snapped destination stays on the correct deck. |

Keep arrival, clearance and schedule guarantees separate. Reject partial routes and invalid snaps. On an edit, reject responses from retired mesh revisions before replacing the current corridor. Crowds can satisfy clearance while nobody arrives. Measure arrival and stalls alongside overlap. [Navigation practices](../practices.md) · [Coverage audit](../coverage-audit.md) · [Future work](../future-work.md)

## Capture Explorer evidence

Use the [capture tool](../../tools/explorer/README.md) with the matching preset and the [catalogue acceptance workflow](../reproduce-catalogue.md#explorer-evidence). Preserve the scene revision, client, SDK, factory, fixture, variant and result. Save structured, shareable events with labels for actors and reservations.

For failures before the scene starts, verify the client and renderer first. A windowed Unity run can establish scene behavior when a headless client stops in renderer initialization. On a shared realm, use separately authenticated guests. Record the deployed entity or revision with the CI run and check that the correct parcel resolves before running the probe.

Run `pnpm verify:handoff` from the scene folder to check the saved measurement, fixture checksums and links. See the [archived research](README.md#historical-revision) for earlier failures and launcher details.
