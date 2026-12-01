# Recorded catalogue results

The Node run compares navcat and patched Detour on the same 164 cases. The JSON includes the original per-trial timings, the checkout revision, backend versions and factory hash. [Measurements table](catalog-full-performance.md) · [Raw JSON](catalog-full.json)

The SDK7 evidence combines a local Unity Desktop Explorer run and a hosted run with two Unity Editor guests. The [reference fixtures](fixtures/) include the events to regenerate the verdicts and native outputs for checking replays. [Recorded Explorer evidence](../../docs/evidence/recorded-explorer.json)

Case titles and descriptive labels in the recorded reports and Explorer event fixtures use English. The measurements, verdicts and capture provenance come from the original runs.

Run from the scene folder.

```sh
pnpm verify:coverage benchmarks/recorded/catalog-full.json docs/evidence/recorded-explorer.json
```
