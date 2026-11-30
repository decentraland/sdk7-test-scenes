# Reference fixtures

Use the [full measured catalogue](../catalog-full-performance.md) to compare the shipped engines. These small fixtures preserve inputs and expected observations used by the reproduction tools.

| Fixture | Use |
| --- | --- |
| [Explorer captures](explorer/) | Replay the SDK integration events, test the capture reader, inspect expected observations for dynamic geometry, route recovery and kit loading. `creator-recipes-control.json` deliberately includes a failed result. |
| [Native reference outputs](native/) | Inspect the [four-backend arena](../../../docs/lab.md#recorded-results), [procedural route comparison](../../../docs/procedural.md#native-route-replays), [DotsNav width control](../../../docs/planar-width.md#reproduce) or native [destructible-bridge control](../../../docs/procedural.md#wide-destructible-bridge). Follow those guides to rerun the corresponding adapter. |
| [Detour factory A/B](detour-ab/) | Compare both factories on the same prepared two-floor mesh and the reachable and isolated goals. The original report records the inputs, timings and factory hashes. Run `pnpm exec tsx scripts/compare-detour-runtime-ab.ts <stock\|patched> <factory-path>` in separate processes to repeat the query and startup measurement. |

[Checksums and byte lengths](manifest.json) are checked by `pnpm verify:handoff`. The [historical revision](../../../docs/research/README.md#historical-revision) retains the full experiment record.

## Regenerate the Explorer verdicts

Run from the scene directory. The captures use the client builds and dates recorded in the accompanying provenance file.

```sh
pnpm prepare:explorer-evidence benchmarks/recorded/fixtures/explorer/sdk-integration-local.json benchmarks/recorded/fixtures/explorer/sdk-integration-hosted.json benchmarks/recorded/fixtures/explorer/sdk-integration-provenance.json .comparison/explorer-coverage.json
pnpm verify:coverage benchmarks/recorded/catalog-full.json .comparison/explorer-coverage.json
```

Use the [Explorer capture workflow](../../../tools/explorer/README.md) to obtain new verdicts for another client or scene.
