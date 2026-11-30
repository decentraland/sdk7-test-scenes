# Original navigation experiment reports

Use the [current catalogue](../) for the supported navcat and Detour matrix. This directory preserves earlier runs, their associated fixtures, and failed controls. JSON captures retain their original bytes. The targeted correctness streams were converted from JSONL to JSON arrays in their original event order. Their manifest entries retain both digests.

| Source | Content | Integrity |
| --- | --- | --- |
| [Initial archive](initial/) | Procedural layouts; Polyanya and landmass inputs and results; arena; traversal; older catalogue; planar width. | The recovered archive had 16 JSON files. The original archive SHA-256 is `3b715800d23962ef34552669db2f8046555013a659d2745139f173c44fd6130e`. |
| [Supplemental archive](supplemental/) | Crowd batches; original arena input and native outputs; copied-kit checks; live Detour; creator recipe, map pause and SDK integration checks. | The recovered archive had 25 JSON files and an incremental Git bundle. The original archive SHA-256 is `1f1ca9adb8524666b8d0f5f57f3ad62e8f51a28a017b212fb58265f33cee19d1`. Historical code belongs in Git. |
| [Subsequent experiments](experiments/) | Atomic floor edits and workers, transfer lifts, bridge destruction, DotsNav reruns, three HTN/HFSM Node runs, copy kits, Detour A/B, and focused catalogue and Explorer runs. | The [local report manifest](local-reports.json) records the source filename, retained path, byte size, SHA-256, and any source encoding. |

The [archive manifest](source-archives.json) lists the 41 extracted JSON files. The [local report manifest](local-reports.json) lists 75 later extracts and captures. The [provenance index](provenance.json) identifies the method, tool or client versions, inputs, capture date, and source revision for each report. A `null` value marks unknown historical metadata. A method with `exactCommand: false` gives either a current reproduction command or links to the procedure. Reproduction guide links, archived source inputs, and relative paths in the index resolve from this directory. A revision marked `dirty: true` identifies the recorded base of the measured worktree. Where the staged patch matched a later commit by stable patch ID, the report notes name that commit.

## Evidence retained with the reports

- [Catalogue reruns](experiments/catalogue-reruns/) include full correctness and stock smoke runs, targeted regression verdicts and focused timings. The [correctness history](experiments/correctness-history/) preserves before-fix results and targeted radius, crowd, gate, voxel, and area-cost controls.
- [Original HTN delivery](experiments/delivery/htn-delivery-original-node.json) and [profiled delivery](experiments/delivery/htn-delivery-profile-node.json) restore the distinct 288- and 384-trial reports. The [local repeat](experiments/delivery/htn-delivery.json) is a third measurement. The same directory keeps separate Desktop Explorer outcomes.
- [Explorer integration](experiments/explorer-integration/) retains source stages from the local trials and both hosted multiplayer runs. The [final hosted event array](experiments/explorer-integration/zone-avatar-three-way-v2-events.json), [local acceptance events](supplemental/sdk-integration-acceptance.json) and [capture metadata](experiments/explorer-integration/explorer-provenance.json) supply the inputs to the normalized historical outcome.
- The [SDK7 reproducibility archive extracts](experiments/reproducibility-archive/) preserve the original stock smoke, normalized Explorer output, and toolchain check. The source ZIP had SHA-256 `164deb1c2f545f146292c168f2908f5fbc61a0da6f3954d2041c17c509ebbf09`. Its timed full report and generated Markdown already match the tracked [JSON](../catalog-full.json) and [table](../catalog-full-performance.md) byte for byte.

Archives store each byte-distinct report once. Structured events carry fixture-local wire IDs and stage outcomes. Account details, credentials, raw player logs, packaging copies, and self-referential preservation outputs are omitted. Original archival inventories are superseded by the two manifests here.

Use the [performance guide](../../../docs/performance.md#reproduce-and-retain-measurements) for runner commands and metrics. Use the [procedural guide](../../../docs/procedural.md) for scenario seeds and edit conventions, [delivery trace](../../../docs/htn-delivery.md#trace-and-measurements) for actor events, and [lab reference](../../../docs/lab.md#reproduce-the-comparison) for the arena and native adapters.

Check what a result measures before reusing it. Files named `headless` use compiled SDK7 code with a mocked GLB renderer. Live Explorer verdicts use an actual client. Earlier stock-Detour, unpatched, windowed, no-graphics and multiplayer attempts establish different acceptance boundaries. Compare route status, clearance, arrival and update cost separately.

Run `pnpm verify:handoff` from the scene root to check report digests and traceability. The [capture runbook](../../../tools/explorer/README.md) describes how to produce new Explorer event evidence. The archived reports and their validation can be inspected from a plain export of the scene.

To validate the measured catalogue against both historical Explorer captures, run these from the scene root:

```sh
pnpm prepare:explorer-evidence benchmarks/recorded/history/supplemental/sdk-integration-acceptance.json benchmarks/recorded/history/experiments/explorer-integration/zone-avatar-three-way-v2-events.json benchmarks/recorded/history/experiments/explorer-integration/explorer-provenance.json explorer-coverage.json
pnpm verify:coverage benchmarks/recorded/catalog-full.json explorer-coverage.json
```

The regenerated evidence matches the archived normalization field for field and preserves the recorded capture dates and source digests. The verifier accepts all 164 catalogue cases with these saved inputs.

## Stock and patched Detour startup and queries

The [original stock-versus-patched report](experiments/detour-ab/detour-runtime-ab.json) used an identical [prepared mesh](experiments/detour-ab/detour-runtime-ab-mesh.json) and matched the full upper-floor routes and unreachable verdict. It used Node 24.22.1 on Windows, four fresh processes per factory, a warm-up of 15,000 queries per process and seven batches of 5,000 queries for each of the two targets. The report records the factory digests. Initialization timing begins after the JavaScript module import.

To repeat on your machine, run the [Node probe](../../../scripts/compare-detour-runtime-ab.ts) from the scene directory in eight separate processes. Pass the variant and path to the single-file factory on each run. The original order was stock, patched, patched, stock, stock, patched, patched, stock. The probe defaults to the saved mesh. Compare the route arrays, timing samples and factory hashes across runs. The current creator factory is at `creator/detour/src/navmesh/detour-wasm.mjs`.
