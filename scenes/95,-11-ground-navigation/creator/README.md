# Copy ground navigation into your SDK7 scene

Choose [navcat](navcat/) or [patched Detour](detour/). Copy that folder's `src/navmesh/` into your SDK7 project. Copy `models/navmesh-example/` if you want to run the sample GLB. Each engine folder includes its offline tools, notices and a file manifest.

Start with the [case cookbook](../docs/recipes.md#choose-by-game-problem) to choose a mechanic. Each recipe points to the relevant files in the lab. Use the [recorded benchmark tables](../benchmarks/recorded/) to compare the same case and the [reproduction guide](../docs/reproduce-catalogue.md) to repeat it.

Both kits include a model extractor and a blockout converter. The box example includes a low rail, a narrow doorway and a thin wall tip. [Bake box geometry and tune clearance](../docs/blockout-navigation.md)
