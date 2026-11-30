# Ground Navigation Lab README outline

Lead with the outcome for SDK7 creators. Route an NPC to the intended floor, around a closed gate, or through shared space. State that navcat and stock Detour are copyable SDK7 runtime kits. Identify the standalone Godot and landmass comparisons and explain that their routes are replayed in the lab. Use one visual of the two-floor example and two early links, **Try the lab** and **Add it to your scene**.

## What to borrow from the SDK7 examples

| Layer | What the references do | Application to Ground Navigation Lab |
| --- | --- | --- |
| Opening | Scene Feedback shows the player interaction and creator output first. HTN opens with NPC tasks and states the client authority and library boundaries. [Scene Feedback, lines 3–29][feedback-opening] · [HTN, lines 3–26][htn-opening] | Show the upper-floor arrival and isolated-platform failure, with the two SDK7 kits named in the opening. |
| First use | Both offer an agent prompt pointing to the canonical guides and a numbered manual path ending in a visible check. [Scene Feedback, lines 40–69, 116–158][feedback-setup] · [HTN, lines 28–93][htn-setup] | Use **Choose → Copy → Connect → Verify**. Give an agent the same workflow and point it to the matching recipe and target-Explorer check. |
| Selection and examples | Scene Feedback routes readers by intended behavior. HTN links to an example catalogue, with a separate demo guide and optional verification tools. [Scene Feedback, lines 160–169][feedback-selection] · [HTN, lines 151–197][htn-examples] | Put a small workload-based engine decision before downloads. After the starter, link common symptoms to the indexed implementation and the relevant Node or Explorer check. |
| Benchmarks | HTN keeps compact results after reference links and records versions, units, baselines, excluded work and reproduction. [HTN, lines 199–249][htn-measurements] | Give a short SDK7-focused evidence summary. Keep the standalone comparison, headless catalogue, probe methodology and full timings deeper. |

## Proposed section order

1. **What it does / Try the lab.** Give the fast path through **Traversal tests → Two floors · navcat live / Detour live**. Expect the upper-floor arrival and unreachable island, with `[navmesh-two-floors]` for the verdict. Link detailed controls, fixtures and the remote landing procedure lower down. [Lab, lines 3–24][lab-opening] · [Lab, lines 41–71][lab-fixtures]
2. **Choose a backend / Add it to your scene.** Put the existing workload guidance alongside the two kit downloads. Start with navcat for an offline-baked static scene with a few NPCs. Compare both kits for heavier queries, edits or crowds using the same inputs. Copy one `src/navmesh` into the existing SDK7 project and call `startNavigationExample()` from the existing entry point. Verify in Explorer. Link the snippets for `openNavigation`, complete routes in scene-local XYZ and disposal. Keep the matching offline bake and measurement downloads, archive provenance, notices and update guidance within reach. [Lab, lines 22–39][lab-kits] · [Lab, lines 130–140][lab-choice] · [Archive README, lines 3–31][kit]
3. **Adapt it to your scene.** Lead with clicked-floor selection, collider/bake freshness, swinging doors and low passages. Keep the bilingual recipe index and one command for a single case. Link the detailed acceptance commands and the longer authoring and debugging guidance. State that geometry and queries supply routes and the scene controller executes movement and links, including recovery and confirmation of landing. [Lab, lines 73–89][lab-recipes] · [Lab, lines 121–146][lab-practices]
4. **Measured behavior / Lab reference.** Surface Desktop Explorer verification, stock WASM startup, measured query batches and crowd completion. Identify the SDK/Explorer versions and clarify that archive bytes and full built bytes measure different artifacts. Leave native comparison and custom WASM, crowd and traversal runners, remote-avatar checks, and the full catalogue under linked reference subsections. [Lab, lines 28–39][lab-kits] · [Lab, lines 168–221][lab-measurements] · [Lab, lines 223–281][lab-catalogue]

Keep stock Detour and the custom wall-segment and sliced-search build distinct. Compare in the runtime and phase that matters. Node full-case medians include setup and assertions, exclude one-time WASM initialization, and often reflect bake time. Explorer's `Date.now` supports batched comparisons, with limited resolution for individual sub-millisecond work. Shared controller cases and native replays cover separate work. The catalogue command updates both generated tables in the scene README between markers. Keep that block low in the README, or update the writer and links together if it moves. [Lab, lines 217–227][lab-probe] · [Lab, lines 254–281][lab-catalogue] · [Report writer, line 181][writer] · [Report generator, lines 45–78][generator]

[feedback-opening]: <../sdk7-test-scenes-navigation/scenes/0,-1-scene-feedback/README.md#L3-L29>
[feedback-setup]: <../sdk7-test-scenes-navigation/scenes/0,-1-scene-feedback/README.md#L40-L158>
[feedback-selection]: <../sdk7-test-scenes-navigation/scenes/0,-1-scene-feedback/README.md#L160-L169>
[htn-opening]: <../sdk7-test-scenes-navigation/scenes/96,-11-htn-planner/README.md#L3-L26>
[htn-setup]: <../sdk7-test-scenes-navigation/scenes/96,-11-htn-planner/README.md#L28-L93>
[htn-examples]: <../sdk7-test-scenes-navigation/scenes/96,-11-htn-planner/README.md#L151-L197>
[htn-measurements]: <../sdk7-test-scenes-navigation/scenes/96,-11-htn-planner/README.md#L199-L249>
[lab-opening]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L3-L24>
[lab-kits]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L22-L39>
[lab-fixtures]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L41-L71>
[lab-recipes]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L73-L89>
[lab-practices]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L121-L146>
[lab-choice]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L130-L140>
[lab-measurements]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L168-L221>
[lab-probe]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L217-L227>
[lab-catalogue]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/README.md#L223-L281>
[kit]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/tools/navmesh/consumer-readme.md#L3-L31>
[writer]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/scripts/compare-catalog.ts#L181-L182>
[generator]: <../sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation/tools/catalog/performance-report.ts#L45-L78>
