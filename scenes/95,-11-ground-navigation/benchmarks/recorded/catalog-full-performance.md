<!-- catalog-performance:begin -->
Run on 2026-12-01 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 with custom WASM (SHA-256 6220ab732e1984fcbf728d72384157d6a51512ba9bad3a7d41a5ab2e794610f2). Measured 164/164 cases, 327 case/backend pairs.
Source checkout `c0810e4deb536a6b2d040009f4f8b17252d34714` (clean scene).

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Two floors with identical XZ coordinates | planner / specified | 80.41 (72.60–99.03) · pass | 16.94 (15.98–17.99) · pass |
| E02 Narrow vertical search range | planner / specified | 67.88 (64.36–81.13) · pass | 15.81 (15.71–16.93) · pass |
| E03 Ramp across a multilayer tile | planner / specified | 29.65 (28.87–35.02) · pass | 9.87 (9.15–10.47) · pass |
| E04 Ceiling at exact agent height | planner / specified | 106.37 (101.26–124.02) · pass | 27.02 (26.08–29.14) · pass |
| E05 Agent size determines the route | planner / specified | 93.27 (85.14–97.37) · pass | 22.18 (21.35–24.01) · pass |
| E06 Step height and slope thresholds | planner / specified | 31.29 (26.40–34.39) · pass | 8.72 (8.27–10.79) · pass |
| E07 Passage across a tile border | planner / specified | 41.22 (40.65–47.01) · pass | 15.92 (15.56–21.51) · pass |
| E08 Wall on the neighboring tile | planner / specified | 72.91 (67.09–80.46) · pass | 22.76 (20.60–24.21) · pass |
| E09 Concave outline with two holes | planner / specified | 30.66 (30.09–45.74) · pass | 8.24 (7.70–8.64) · pass |
| E10 Degenerate triangle at the edge | planner / specified | 15.80 (15.13–21.08) · pass | 5.59 (4.97–8.24) · pass |
| E11 Adjacent edges create a false link | planner / specified | 33.11 (31.34–33.71) · pass | 11.13 (10.52–12.62) · pass |
| E12 Bake and runtime grid spacing mismatch | integration / specified | 6.61 (6.35–6.98) · pass | 2.90 (2.68–3.18) · pass |
| E13 Third edge within one voxel | planner / specified | 12.52 (11.31–13.21) · pass | 3.82 (3.48–5.18) · pass |
| E14 Area cost in any-angle search | planner / specified | 23.19 (21.74–25.72) · pass | 8.28 (7.92–8.88) · pass |
| E15 Polygon with internal reference 0 | planner / specified | 3.42 (3.00–4.00) · pass | not-applicable: Reference 0 denotes no polygon in Detour. Invalid and stale references are checked in Invalid reference after tile replacement. |
| E15B Invalid reference after tile replacement | planner / specified | 6.18 (6.01–6.95) · pass | 2.88 (2.37–3.05) · pass |
| E16 Complete, partial, and bounded queries | planner / specified | 32.15 (27.97–34.99) · pass | 22.28 (21.10–25.41) · pass |
| E17 One-way drop | planner / specified | 101.64 (99.69–105.46) · pass | 39.50 (38.84–43.23) · pass |
| E18 Off-mesh link snapping radius on different floors | planner / specified | 59.38 (55.26–68.45) · pass | 15.49 (14.50–16.30) · pass |
| E19 Local movement near an off-mesh link | integration / specified | 0.364 (0.327–0.487) · pass | 0.245 (0.188–0.313) · pass |
| E20 Region and off-mesh link filters | planner / specified | 0.907 (0.820–0.956) · pass | 0.535 (0.469–0.610) · pass |
| E21 Cache serialization with a traversal link | integration / specified | 8.94 (8.82–11.01) · pass | 4.16 (3.70–4.84) · pass |
| E22 Door closes one tick before arrival | integration / specified | 21.93 (21.52–25.16) · pass | 5.00 (4.62–5.38) · pass |
| E23 Obstacle queue under load | integration / specified | 447.47 (435.24–463.41) · pass | 128.31 (112.82–133.28) · pass |
| E24 Tile replacement under a cached corridor | integration / specified | 5.65 (5.49–9.15) · pass | 2.54 (2.19–2.94) · pass |
| E25 Agent knocked out of the corridor | planner / specified | 11.87 (11.80–12.43) · pass | 4.89 (4.52–5.30) · pass |
| E26 Island rotation and disconnection | integration / specified | 138.72 (136.47–140.93) · pass | 63.64 (63.00–65.05) · pass |
| E27 Per-agent allowed actions | planner / specified | 99.06 (96.93–102.01) · pass | 48.30 (47.73–49.52) · pass |
| GAME-01 One-way balcony descent | planner / specified | 14.49 (13.96–17.75) · pass | 7.76 (7.34–8.33) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 18.09 (17.32–21.47) · pass | 10.11 (9.78–11.78) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 82.41 (76.13–86.18) · pass | 19.18 (18.79–21.26) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 20.45 (20.07–22.94) · pass | 11.78 (10.34–11.99) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.037 (0.030–0.091) · pass | 0.075 (0.027–0.094) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 12.41 (11.89–19.20) · pass | 6.10 (4.58–8.14) · pass |
| GAME-07 Budgeted search in a hairpin | planner / specified | 46.53 (43.76–52.07) · pass | 15.42 (14.83–16.97) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 12.83 (12.10–13.76) · pass | 5.31 (4.67–5.62) · pass |
| GAME-09 Independently blocked adjacent doors | integration / specified | 39.32 (34.70–41.12) · pass | 14.47 (14.06–16.38) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 25.95 (24.64–31.63) · pass | 10.88 (10.06–12.13) · pass |
| GAME-11 Team-gated connector | planner / specified | 33.37 (29.15–36.71) · pass | 15.14 (14.97–15.78) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 17.36 (16.77–20.51) · pass | 5.10 (4.69–6.07) · pass |
| GAME-13 Moving docking bridge | integration / specified | 43.89 (42.35–45.54) · pass | 16.03 (14.93–16.37) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 436.30 (415.02–462.87) · pass | 378.12 (361.29–394.91) · pass |
| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 13.58 (13.32–18.24) · pass | 4.68 (4.63–5.07) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.004 (0.003–0.005) · pass | 0.005 (0.004–0.009) · pass |
| GAME-17 Elevator boarding window | integration / specified | 19.18 (18.01–27.45) · pass | 6.78 (6.59–8.81) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 27.22 (25.10–30.21) · pass | 7.17 (6.77–8.29) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 26.28 (26.01–29.51) · pass | 13.89 (13.39–14.28) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 43.35 (39.36–46.66) · pass | 17.82 (17.56–19.13) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 5.79 (5.32–6.12) · pass | 2.25 (2.06–2.66) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 9.03 (8.50–10.30) · pass | 3.65 (3.04–4.21) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 243.21 (139.86–273.73) · pass | 117.05 (64.45–154.68) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 8.89 (7.36–9.89) · pass | 3.44 (3.00–4.36) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 8.23 (7.27–9.99) · pass | 3.12 (2.97–3.50) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 18.52 (17.84–20.80) · pass | 8.24 (7.43–9.42) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1573.12 (1540.45–1622.27) · pass | 1369.47 (1275.25–1441.10) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 841.65 (821.41–946.56) · pass | 764.70 (679.27–780.02) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 11.10 (10.09–13.26) · pass | 6.11 (4.76–6.51) · pass |
| G01 blocked corner | benchmark / specified | 0.344 (0.284–0.438) · pass | 0.310 (0.231–0.351) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 1353.71 (1251.05–1465.67) · pass | 395.93 (375.07–473.96) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 284.41 (257.70–315.08) · pass | 69.39 (63.74–84.53) · pass |
| G04 deep maze | benchmark / specified | 12019.08 (11327.39–12915.95) · pass | 5219.71 (4946.18–5868.80) · pass |
| G05 obstacle density and disconnected islands | benchmark / specified | 1234.06 (1135.57–1299.94) · pass | 752.61 (716.65–880.14) · pass |
| G06 organic dungeon regression | benchmark / specified | 829.77 (788.28–887.51) · pass | 341.61 (333.67–343.36) · pass |
| G07 street-junction stress | benchmark / specified | 7836.25 (7565.30–8639.91) · pass | 5270.79 (4809.33–5776.46) · pass |
| P01 shortest path around a hole | benchmark / specified | 43.16 (41.02–52.51) · pass | 11.79 (10.92–12.90) · pass |
| P02 tessellation invariance | benchmark / specified | 198.40 (186.45–202.18) · pass | 63.44 (58.16–67.57) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1838.67 (1806.05–1893.73) · pass | 446.43 (411.27–464.67) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 25.34 (24.77–26.32) · pass | 10.66 (10.15–11.48) · pass |
| P05 stacked, gated directed traversal | planner / specified | 96.35 (94.08–100.91) · pass | 47.27 (44.15–48.68) · pass |
| P06 static many-query scaling | benchmark / specified | 59.25 (51.63–62.61) · pass | 62.41 (60.85–71.55) · pass |
| P07 clutter-speed curves | benchmark / specified | 2873.60 (2656.76–2881.79) · pass | 1265.06 (1124.56–1304.04) · pass |
| T01 edge changes under an existing path | integration / specified | 117.94 (112.22–132.79) · pass | 36.89 (34.14–39.47) · pass |
| T02 wait for a safe doorway | controller / specified | 0.023 (0.023–0.060) · pass | 0.023 (0.022–0.031) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.019 (0.019–0.087) · pass | 0.021 (0.019–0.029) · pass |
| T04 collision hidden between ticks | controller / specified | 0.024 (0.015–0.026) · pass | 0.024 (0.023–0.043) · pass |
| T05 weights change under load | integration / specified | 193.61 (178.01–197.28) · pass | 97.79 (95.14–110.28) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2545.04 (2435.95–2684.05) · pass | 1195.78 (1033.08–1248.06) · pass |
| M01 passing bay and opposing swap | controller / specified | 0.101 (0.085–0.134) · pass | 0.127 (0.094–0.166) · pass |
| M02 goal residency changes solvability | controller / specified | 0.058 (0.054–0.070) · pass | 0.072 (0.056–0.159) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.015 (0.013–0.019) · pass | 0.019 (0.016–0.074) · pass |
| M04 warehouse aisle scale | benchmark / specified | 3300.00 (2933.50–3396.57) · pass | 1312.36 (1257.10–1362.65) · pass |
| M05 dense antipodal circle and precision | benchmark / specified | 10425.20 (9988.74–10623.56) · pass | 3835.42 (3112.97–3957.65) · pass |
| M06 crossing flows and gate event | benchmark / specified | 1844.24 (1703.59–1929.70) · pass | 725.56 (709.92–745.62) · pass |
| GAME-T01 Run-up from an invalid pose | integration / specified | 18.19 (16.73–23.40) · pass | 6.62 (6.25–8.85) · pass |
| GAME-T02 Passing through the goal area without landing | integration / specified | 2.48 (2.02–2.84) · pass | 1.40 (1.02–2.01) · pass |
| GAME-T03 Standing from a crouch at the edge of a gap | integration / specified | 6.11 (5.36–8.01) · pass | 2.12 (1.99–3.31) · pass |
| GAME-T04 Event-driven launch pad contact | controller / specified | 0.145 (0.083–0.167) · pass | 0.145 (0.087–0.339) · pass |
| GAME-T05 Impulse skips intermediate points | controller / specified | 0.170 (0.136–0.225) · pass | 0.150 (0.136–0.168) · pass |
| GAME-T06 Lateral knock-off and landing recovery | integration / specified | 7.61 (6.48–7.82) · pass | 3.54 (3.18–4.40) · pass |
| GAME-T07 Traversal resource runs out after planning | controller / specified | 0.296 (0.288–0.321) · pass | 0.296 (0.292–0.413) · pass |
| GAME-T08 Mantling past the intended ledge | integration / specified | 9.76 (8.49–11.16) · pass | 4.81 (3.81–5.69) · pass |
| GAME-T09 Valid handhold with no foothold | controller / specified | 0.024 (0.022–0.026) · pass | 0.024 (0.022–0.041) · pass |
| GAME-T10 Mantling only at the jump apex | controller / specified | 0.146 (0.141–0.161) · pass | 0.159 (0.141–0.198) · pass |
| GAME-T11 Mantle, slide, and immediately jump | controller / specified | 1.56 (1.49–1.91) · pass | 1.62 (1.58–1.83) · pass |
| GAME-T12 Side contact with a wall and rebound | integration / specified | 12.20 (10.90–13.42) · pass | 6.96 (5.59–7.96) · pass |
| GAME-T13 Ladder access from the correct side | integration / specified | 42.38 (40.38–50.14) · pass | 12.51 (11.88–14.98) · pass |
| GAME-T14 Early ladder attachment before the planned descent | integration / specified | 0.912 (0.828–1.05) · pass | 0.578 (0.420–0.787) · pass |
| GAME-T15 Reaching the ladder top before traversal ends | integration / specified | 31.97 (26.60–43.64) · pass | 9.90 (8.71–11.35) · pass |
| GAME-T16 Local exclusion after repeated misses | integration / specified | 12.54 (11.82–15.39) · pass | 8.63 (8.00–8.91) · pass |
| GAME-T17 Slip on landing consumes the attempt time | controller / specified | 0.569 (0.558–0.745) · pass | 0.704 (0.552–1.50) · pass |
| TALK-T01 Run-up depends on the state at takeoff | integration / specified | 8.43 (7.93–10.89) · pass | 3.00 (2.80–3.93) · pass |
| TALK-T02 Fast fall changes jump range at the same height | controller / specified | 0.541 (0.376–0.667) · pass | 0.559 (0.382–0.661) · pass |
| TALK-T03 Risky short jump versus reliable long jump | controller / specified | 2.13 (1.94–2.38) · pass | 1.98 (1.86–2.40) · pass |
| TALK-T04 Two valid jumps form an impassable chain | integration / specified | 3.81 (3.71–5.30) · pass | 1.41 (1.31–1.73) · pass |
| TALK-T05 Boost and double jump to the next floor | controller / specified | 1.48 (0.919–2.02) · pass | 1.36 (1.11–1.48) · pass |
| TALK-T06 3D fixture generator with reachability proof | integration / specified | 6.21 (5.66–6.54) · pass | 5.29 (3.74–5.68) · pass |
| TALK-T07 Clear vault trajectory without a hand support | integration / specified | 27.36 (25.86–31.42) · pass | 14.67 (12.89–15.89) · pass |
| TALK-T08 Thin ledge between probes | controller / specified | 0.054 (0.031–0.155) · pass | 0.059 (0.052–0.104) · pass |
| TALK-T09 A mantle takes over an active jump | controller / specified | 0.683 (0.682–0.706) · pass | 0.701 (0.677–0.765) · pass |
| TALK-T10 Search probe detects a hidden room the capsule cannot enter | integration / specified | 4.95 (4.43–6.76) · pass | 1.89 (1.77–2.84) · pass |
| TALK-T11 Hang-to-hang chain without returning to the floor | integration / specified | 5.13 (4.20–5.43) · pass | 2.66 (2.36–3.06) · pass |
| TALK-T12 Entry point requires the right direction and animation clip | controller / specified | 0.054 (0.049–0.079) · pass | 0.056 (0.052–0.066) · pass |
| TALK-T13 Auto-generation preserves required links without bloating the graph | controller / specified | 0.478 (0.446–0.564) · pass | 0.455 (0.437–0.548) · pass |
| TALK-T14 Fall after a vault clears carried momentum | controller / specified | 0.775 (0.701–1.03) · pass | 0.784 (0.710–0.861) · pass |
| TALK-T15 Late jump correction beyond the control limit | controller / specified | 0.417 (0.404–0.943) · pass | 0.687 (0.514–1.12) · pass |
| EXEC-T01 Request cancellation in two jump phases | integration / specified | 15.74 (12.71–17.10) · pass | 6.15 (5.21–6.58) · pass |
| EXEC-T02 Late completion of a canceled traversal | controller / specified | 0.008 (0.006–0.021) · pass | 0.009 (0.006–0.043) · pass |
| EXEC-T03 Single movement owner and return to avoidance | controller / specified | 0.187 (0.153–0.191) · pass | 0.237 (0.206–0.306) · pass |
| EXEC-T04 Re-entry from a waypoint event | integration / specified | 10.43 (10.23–10.85) · pass | 6.96 (6.54–7.17) · pass |
| EXEC-T05 Reversible traversal and local coordinates | integration / specified | 32.13 (29.84–34.68) · pass | 20.41 (19.22–21.36) · pass |
| EXEC-T06 Wide traversal with multiple landing points | integration / specified | 31.87 (26.73–35.35) · pass | 14.72 (12.25–18.18) · pass |
| EXEC-T07 Opposing queues on a single-lane ladder | integration / specified | 129.61 (125.01–160.97) · pass | 38.58 (36.77–50.22) · pass |
| EXEC-T08 Clear ladder with an occupied exit | integration / specified | 30.19 (26.28–40.41) · pass | 9.55 (8.10–12.14) · pass |
| EXEC-T09 Attachment to moving support while waiting | integration / specified | 2.88 (2.79–3.28) · pass | 1.16 (1.13–1.35) · pass |
| EXEC-T10 False floor contact while jumping alongside a wall | controller / specified | 0.083 (0.077–0.126) · pass | 0.089 (0.077–0.174) · pass |
| EXEC-T11 Edge contact on landing | controller / specified | 0.049 (0.047–0.105) · pass | 0.049 (0.047–0.072) · pass |
| EXEC-T12 False auto-step along a wall | controller / specified | 1.41 (1.37–1.66) · pass | 1.43 (1.34–1.53) · pass |
| EXEC-T13 Step at a valid height with an unusable top surface | controller / specified | 0.024 (0.022–0.050) · pass | 0.024 (0.024–0.027) · pass |
| EXEC-T14 Landing surface disappears after takeoff | integration / specified | 22.70 (17.98–26.93) · pass | 6.49 (5.70–7.05) · pass |
| EXEC-T15 Animation ends before the body reaches its destination | controller / specified | 0.844 (0.831–2.75) · pass | 0.895 (0.852–1.13) · pass |
| EXEC-T16 Two nearby traversals require intermediate support | integration / specified | 12.71 (12.30–16.25) · pass | 4.69 (4.22–5.60) · pass |
| SDK-T01 Takeover confirmation arrives one tick later | integration / adapted | 3.62 (2.80–4.47) · pass | 1.15 (1.09–1.32) · pass |
| SDK-T02 Baked landing point has no collider yet | integration / adapted | 9.23 (8.28–11.86) · pass | 7.63 (7.15–7.77) · pass |
| SDK-T03 Two players on landing pads without unique raycast IDs | controller / adapted | 0.017 (0.009–0.023) · pass | 0.019 (0.015–0.050) · pass |
| SDK-T04 Coordinate-space handoff on a rotating handhold | integration / adapted | 3.19 (2.64–4.47) · pass | 1.97 (1.66–2.96) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 46.49 (39.97–52.91) · pass | 17.69 (14.09–18.07) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 36.76 (33.25–40.65) · pass | 14.17 (12.33–17.23) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 142.99 (125.33–183.60) · pass | 32.93 (31.39–42.28) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 138.34 (132.47–175.31) · pass | 39.69 (37.65–45.01) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 176.30 (169.99–181.94) · pass | 55.96 (49.00–60.43) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 154.26 (147.32–160.63) · pass | 51.45 (46.05–55.81) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.251 (0.218–0.348) · pass | 0.244 (0.210–0.385) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 147.62 (130.23–151.71) · pass | 46.04 (42.43–46.77) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 55.69 (47.39–60.00) · pass | 22.10 (15.00–24.18) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 43.18 (40.49–46.65) · pass | 17.80 (13.70–18.53) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 53.85 (49.59–60.02) · pass | 19.66 (18.00–21.19) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 22.02 (21.68–22.54) · pass | 8.74 (8.03–8.99) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 9.71 (8.36–10.64) · pass | 5.19 (3.45–5.26) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 66.51 (63.29–74.87) · pass | 27.11 (24.98–30.29) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 3.64 (3.49–4.74) · pass | 2.89 (2.46–4.16) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 7.40 (6.01–8.56) · pass | 4.54 (3.43–5.44) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 32.97 (29.34–33.37) · pass | 9.88 (9.01–10.38) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 53.29 (43.14–58.19) · pass | 18.32 (15.88–19.68) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 2.38 (2.14–3.14) · pass | 1.68 (1.42–2.53) · pass |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 9.66 (8.29–10.81) · pass | 7.00 (5.86–7.59) · pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | integration / specified | 36.51 (30.22–38.01) · pass | 14.13 (12.92–15.97) · pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | integration / specified | 177.17 (168.38–189.10) · pass | 46.50 (42.80–50.49) · pass |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | integration / specified | 131.88 (126.76–156.36) · pass | 39.12 (37.54–40.95) · pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | integration / specified | 69.66 (69.13–84.27) · pass | 19.63 (19.08–22.04) · pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | integration / specified | 62.65 (56.50–74.26) · pass | 19.27 (17.44–21.34) · pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | integration / specified | 173.30 (146.78–191.31) · pass | 49.06 (48.32–50.90) · pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | integration / specified | 27.05 (24.52–33.32) · pass | 11.69 (10.54–14.18) · pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | integration / specified | 35.16 (29.79–38.75) · pass | 24.77 (19.61–29.48) · pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | integration / specified | 19.47 (14.36–22.20) · pass | 9.25 (6.71–10.56) · pass |

</details>

Recipe phase medians use the same measured trials as the end-to-end table. Each cell is bake and setup / query in milliseconds, summed across fixture variants and controls within each trial. A dash marks a phase without a complete sample series.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 43.97 / 0.283 | 14.40 / 0.300 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 32.90 / 0.396 | 9.96 / 0.325 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 142.62 / 0.207 | 32.60 / 0.161 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 136.94 / 0.674 | 38.09 / 0.702 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 174.12 / 0.693 | 53.81 / 0.501 |
| RECIPE-CROUCH Switch NPC height for a low passage | 151.44 / 0.804 | 48.23 / 0.755 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 145.18 / 0.855 | 43.92 / 0.724 |
| RECIPE-CONCEALED Choose a route with continuous cover | 50.74 / 0.539 | 17.01 / 0.529 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 39.55 / 1.02 | 13.96 / 0.914 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 48.57 / 0.520 | 16.45 / 0.472 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 20.08 / 1.51 | 6.72 / 1.61 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 8.62 / 0.271 | 4.28 / 0.467 |
| RECIPE-SPILL Apply a spill to one floor only | 65.31 / 0.609 | 25.63 / 0.980 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 3.29 / 0.183 | 2.57 / 0.183 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 6.98 / 0.135 | 4.20 / 0.162 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 22.27 / <0.001 | 7.94 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 31.12 / <0.001 | 13.70 / <0.001 |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 2.08 / 0.112 | 1.33 / 0.152 |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 9.03 / 0.223 | 6.50 / 0.311 |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | 33.38 / 0.575 | 11.06 / 0.711 |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | 176.50 / 0.396 | 46.01 / 0.350 |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | 130.89 / 0.404 | 38.30 / 0.437 |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | 67.39 / 0.125 | 17.47 / 0.118 |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | 62.19 / 0.188 | 18.52 / 0.193 |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | 171.93 / 0.569 | 48.00 / 0.328 |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | 23.62 / 0.436 | 10.62 / 0.283 |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | 7.83 / 7.38 | 4.88 / 11.57 |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | 14.86 / 4.08 | 5.34 / 3.29 |
<!-- catalog-performance:end -->
