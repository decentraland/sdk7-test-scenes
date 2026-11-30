# Original navigation experiment reports

Use the [current catalogue](../) for the supported navcat and Detour matrix. Use this directory to inspect original observations and test inputs, including different setups and failed controls. The individual JSON files retain their original bytes and may describe earlier versions of a fixture, engine or client.

| Source | Content | Integrity |
| --- | --- | --- |
| [Initial archive](initial/) | Procedural layouts; Polyanya and landmass inputs and results; arena; traversal; older catalogue; planar width. | The recovered archive had 16 JSON files. The original archive SHA-256 is `3b715800d23962ef34552669db2f8046555013a659d2745139f173c44fd6130e`. |
| [Supplemental archive](supplemental/) | Crowd batches; original arena input and native outputs; copied-kit checks; live Detour; creator recipe, map pause and SDK integration checks. | The recovered archive had 25 JSON files and an incremental Git bundle. The original archive SHA-256 is `1f1ca9adb8524666b8d0f5f57f3ad62e8f51a28a017b212fb58265f33cee19d1`. Historical code belongs in Git. |
| [Subsequent experiments](experiments/) | Atomic floor edits and workers; transfer lifts; authored and random bridge destruction; a failed DotsNav pass and its verified rerun; HTN/HFSM delivery; GLB and patched kit checks; stock versus patched Detour. | [Local report manifest](local-reports.json) records the original filename, retained path, byte size, SHA-256 and unresolved selections. |

The [archive manifest](source-archives.json) lists the SHA-256 and size of each of the 41 extracted JSON files. The archive hashes above identify the historical source sets. All retained reports are available individually in this directory.

Use the [performance guide](../../../docs/performance.md#reproduce-and-retain-measurements) for runner commands and metrics. Use the [procedural guide](../../../docs/procedural.md) for scenario seeds and edit conventions, [delivery trace](../../../docs/htn-delivery.md#trace-and-measurements) for actor events, and [lab reference](../../../docs/lab.md#reproduce-the-comparison) for the arena and native adapters.

Check what a result measures before reusing it. Files named `headless` use compiled SDK7 code with a mocked GLB renderer. Live Explorer verdicts use an actual client. Earlier stock-Detour, unpatched, windowed, no-graphics and multiplayer attempts establish different acceptance boundaries. Compare route status, clearance, arrival and update cost separately.

## Stock and patched Detour startup and queries

The [original stock-versus-patched report](experiments/detour-ab/detour-runtime-ab.json) used an identical [prepared mesh](experiments/detour-ab/detour-runtime-ab-mesh.json) and matched the full upper-floor routes and unreachable verdict. It used Node 24.22.1 on Windows, four fresh processes per factory, a warm-up of 15,000 queries per process and seven batches of 5,000 queries for each of the two targets. The report records the factory digests. Initialization timing begins after the JavaScript module import.

To repeat on your machine, run the [Node probe](../../../scripts/compare-detour-runtime-ab.ts) from the scene directory in eight separate processes. Pass the variant and path to the single-file factory on each run. The original order was stock, patched, patched, stock, stock, patched, patched, stock. The probe defaults to the saved mesh. Compare the route arrays, timing samples and factory hashes across runs. The current creator factory is at `creator/detour/src/navmesh/detour-wasm.mjs`.
