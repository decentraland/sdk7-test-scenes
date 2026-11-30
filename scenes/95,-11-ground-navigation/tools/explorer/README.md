# Capture Explorer navigation evidence

Use Node 24 from the scene directory. The helper reads Unity Explorer MCP on loopback or filters a saved console log. It records only the structured navigation events selected by the preset. Use the original Explorer controls to run the scenario and capture after each short sequence.

## Record a run

Enable MCP in your existing Unity Explorer with `--mcp-port 8123` and load your scene. Take a cursor before exercising the relevant case. This PowerShell example collects the Detour GLB result from the lab parcel. Supply your actual build, SDK and renderer labels.

```powershell
New-Item -ItemType Directory -Force .comparison | Out-Null
$cursor = pnpm exec node tools/explorer/capture.mjs --cursor --port 8123
# In Explorer, run the Detour GLB kit until its verdict appears.
pnpm exec node tools/explorer/capture.mjs --preset glb-kits --port 8123 --parcel '95,-11' --since $cursor --select backend=detour --expect-count 1 --client 'your Unity Explorer build' --sdk 7.30.1 --renderer 'your renderer mode' --out .comparison/explorer-glb-detour.json
```

Use a new cursor after switching Explorer processes. With `--since`, the report flags gaps in the retained MCP window and returns a failure exit code. Collect more often if you approach the 500-entry limit. `--parcel` checks readiness at the expected tile before reading logs and records the observed SDK version and scene entity if the client reports them. `--deployment` can also record a known deployment entity or source revision. The current parcel does not establish the origin of earlier log rows, so use the cursor before the action.

Add `--select PATH=VALUE` to narrow the selection. Repeated selectors are combined with AND. Use paths such as `backend`, `variant`, `run`, `revision`, `metrics.phase` or `marker`. For a ray and its matching edit, choose a shared field such as `run` instead of a field found in only one event. The output records the selection and the SHA-256 of the source text or archive. The export time describes this capture, while the optional build and variant labels describe the experiment as reported by the operator.

Reports preserve failed checks and return a nonzero exit code for them, sequence problems, no selected samples or an unmet `--expect-count`. Exit code zero means the capture found no issues in the selected rows. Compare the expected method and variant matrix when a test requires multiple distinct results. For SDK integration, `pnpm prepare:explorer-evidence` checks the complete sequence. The helper protects existing output files. Review selected payloads before sharing and remove any account or environment identifiers. The tool rejects common private-looking fields and values rather than writing them.

## Select a preset and run the scene

| Preset | Scene action and evidence |
| --- | --- |
| `glb-kits` | Run the GLB starter in each copied kit. Capture one variant per windowed, D3D12 or other tested renderer run. Record the renderer explicitly. The verdict includes the upper-floor arrival and isolated-target refusal. |
| `procedural` | Run a round edit on the selected seed, profile and navigation method. For retained tiles, exercise the obstacle and the gap. For native replays, visit both **Across the offset island** and **Stair loop** to collect the replay verdicts. |
| `coupled-floors`, `lift-transfer`, `planar-width` | Collect recipe results per backend and phase. For timed lifts, exercise **transfer / transfer**, **ramp** and **safe stop**. |
| `destructible-bridge` | Run phases 0–5 per method. Collect phase rows and collider checks for the intact bridge and first break. The first break includes the stale-route stop and fall control. |
| `random-bridge` | Capture each start, break and repair together with both ray checks. Repeat the same seed for replay; use a new seed to exercise a distinct patch. The report keeps run, seed and revision so these controls can be compared. |
| `delivery` | Collect **Helper door delivery** per backend and variant. This includes the normal correct-floor guard, loss-of-helper reroute and replan, bulky-carrier ramp and partial-route refusal. |
| `creator-recipes`, `traversal`, `crowd-load`, `detour-queries` | Collect the respective acceptance probes, including Creator Recipes map pause and saved replay trace, traversal lifecycle, crowd results and patched Detour wall/sliced checks. |
| `sdk-integration` | Use a separate capture for the local probe and for the hosted two-guest probe. Add `--payloads` to produce the event array consumed by `pnpm prepare:explorer-evidence`. Save the corresponding client/SDK/date metadata using the existing catalogue procedure. |

See the [lab scenarios](../../docs/lab.md), [procedural commands and recorded results](../../docs/procedural.md), [delivery trace](../../docs/htn-delivery.md#trace-and-measurements) and [catalogue acceptance format](../../docs/reproduce-catalogue.md#explorer-evidence). The helper only calls `get_scene_logs` and, with `--parcel`, `get_scene_state`. Launch, authentication, scene input, renderer selection and browser/Bevy diagnostics use their own workflows.

## Check archived evidence without Explorer

Use `--archive` with a known structured report, or `--logs` with a saved UTF-8 console log that still contains the original bracketed markers. Archive replay records source kind and digest without assigning live capture metadata. Grouped historical bridge reports retain each original array's ordering when imported. They carry no asserted cross-array chronology.

```powershell
pnpm exec node tools/explorer/capture.mjs --preset random-bridge --archive benchmarks/recorded/history/experiments/bridge/random-bridge-explorer-results.json --expect-count 48 --out .comparison/explorer-random-bridge-archive.json
pnpm exec node --test tools/explorer/capture.node-test.mjs
```

The independent test suite checks the Unity response formats, cursor gaps, private-field handling and original archives, including the early Creator Recipes rerun that contains a failed result. The [historical report catalogue](../../benchmarks/recorded/history/) links the underlying inputs and provenance.
