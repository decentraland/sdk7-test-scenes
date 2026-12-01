# Navigation research and porting

Start with the [cookbook](../recipes.md) to choose a working pattern. Use the [coverage audit](../coverage-audit.md) to see which behavior the lab has checked. The [measured catalogue](../../benchmarks/recorded/) and [reference fixtures](../../benchmarks/recorded/fixtures/) contain the current measurements and inputs for verifying a rerun.

## Candidates for a new port

The [future-work guide](../future-work.md) maps missing capabilities to fixtures and candidate algorithms. It also gives the [status and acceptance criteria for each native port](../future-work.md#what-runs-today-and-what-to-port).

## Detour build

The [shipped Detour factory](../../creator/detour/src/navmesh/detour-wasm.mjs) can be rebuilt with the [combined patch](../../tools/catalog/patched-detour.patch) and the [pinned build procedure](../reproduce-catalogue.md#rebuild-the-patched-detour-factory).

For debugging, use the [production practices](../practices.md) and [maintainer runbook](maintenance.md). Keep a tested version, input, failure control and reproduction command with each new result.

## Historical revision

The [complete published research and evidence snapshot](https://github.com/decentraland/sdk7-test-scenes/tree/9dd37e68737735a36ad54fd2432ed52349186e3c/scenes/95%2C-11-ground-navigation) preserves the original discussions, donor surveys, early timing matrices, launch scripts and 116 full raw reports. The current source keeps the runnable workflows and a measured catalogue for the shipped factory.
