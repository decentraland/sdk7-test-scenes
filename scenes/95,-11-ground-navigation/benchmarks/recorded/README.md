# Recorded catalogue results

For the source inputs and measurements from other runs, see the [historical experiment reports](history/).

The Node run compares navcat and patched Detour on the same 164 cases. The JSON includes the original per-trial timings, the checkout revision, backend versions and factory hash. [Measurements table](catalog-full-performance.md) · [Raw JSON](catalog-full.json)

The SDK7 evidence combines an earlier local Unity Desktop Explorer run and a hosted run with two Unity Editor guests. The report retains the conditions and outcomes used for coverage. [Recorded Explorer evidence](../../docs/evidence/recorded-explorer.json)

Run from the scene folder.

```sh
pnpm verify:coverage benchmarks/recorded/catalog-full.json docs/evidence/recorded-explorer.json
```
