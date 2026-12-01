<!-- catalog-performance:begin -->
Run on 2026-11-30 UTC with Node 24.22.1, win32 10.0.26300 x64, Intel(R) Core(TM) Ultra 9 275HX. navcat 0.4.1, recast-navigation-js 0.44.0 with custom WASM (SHA-256 6220ab732e1984fcbf728d72384157d6a51512ba9bad3a7d41a5ab2e794610f2). Measured 164/164 cases, 327 case/backend pairs.

Each cell shows median wall time in milliseconds (min–max), then the verdict. One warm-up and 5 measured runs per pair. Timing includes case fixture setup, work and verdict checks, and excludes one-time WASM initialization. Traversal rows sum the required variants within each trial. A published Explorer run, an isolated path query, and a complete test harness have different costs.

<details>
<summary>Per-case timings and verdicts</summary>

| Case | Layer / coverage | navcat (Node) | Detour (Node WASM) |
| --- | --- | ---: | ---: |
| E01 Two floors with identical XZ coordinates | planner / specified | 126.47 (108.41–133.92) · pass | 28.34 (25.87–37.03) · pass |
| E02 Narrow vertical search range | planner / specified | 142.53 (130.36–209.82) · pass | 36.71 (33.51–70.33) · pass |
| E03 Ramp across a multilayer tile | planner / specified | 55.10 (46.75–75.44) · pass | 17.52 (15.94–18.27) · pass |
| E04 Ceiling at exact agent height | planner / specified | 177.17 (172.16–188.14) · pass | 46.77 (41.70–47.02) · pass |
| E05 Agent size determines the route | planner / specified | 145.72 (138.23–165.83) · pass | 44.76 (36.40–49.80) · pass |
| E06 Step height and slope thresholds | planner / specified | 47.83 (43.50–63.27) · pass | 15.83 (12.98–21.23) · pass |
| E07 Passage across a tile border | planner / specified | 72.13 (66.84–93.78) · pass | 29.67 (22.49–38.03) · pass |
| E08 Wall on the neighboring tile | planner / specified | 130.04 (114.86–140.38) · pass | 40.62 (38.86–41.73) · pass |
| E09 Concave outline with two holes | planner / specified | 49.57 (46.89–55.32) · pass | 13.09 (11.84–14.19) · pass |
| E10 Degenerate triangle at the edge | planner / specified | 25.46 (23.84–30.83) · pass | 10.14 (8.48–14.60) · pass |
| E11 Adjacent edges create a false link | planner / specified | 73.93 (54.30–78.96) · pass | 24.87 (18.47–27.74) · pass |
| E12 Bake and runtime grid spacing mismatch | integration / specified | 11.78 (11.53–12.88) · pass | 5.15 (4.68–5.31) · pass |
| E13 Third edge within one voxel | planner / specified | 21.54 (18.77–22.81) · pass | 7.04 (5.85–7.63) · pass |
| E14 Area cost in any-angle search | planner / specified | 45.26 (39.50–50.20) · pass | 18.74 (15.01–21.34) · pass |
| E15 Polygon with internal reference 0 | planner / specified | 7.52 (6.83–8.14) · pass | not-applicable: Reference 0 denotes no polygon in Detour. Invalid and stale references are checked in Invalid reference after tile replacement. |
| E15B Invalid reference after tile replacement | planner / specified | 13.69 (13.28–15.47) · pass | 6.15 (4.66–6.50) · pass |
| E16 Complete, partial, and bounded queries | planner / specified | 55.56 (53.78–57.58) · pass | 38.18 (32.90–42.72) · pass |
| E17 One-way drop | planner / specified | 186.93 (178.09–199.48) · pass | 81.84 (69.56–97.47) · pass |
| E18 Off-mesh link snapping radius on different floors | planner / specified | 103.33 (97.27–131.92) · pass | 26.62 (26.07–31.00) · pass |
| E19 Local movement near an off-mesh link | integration / specified | 0.572 (0.538–0.636) · pass | 0.440 (0.366–0.539) · pass |
| E20 Region and off-mesh link filters | planner / specified | 1.74 (1.54–2.26) · pass | 1.22 (0.918–1.40) · pass |
| E21 Cache serialization with a traversal link | integration / specified | 17.28 (15.18–20.43) · pass | 7.69 (6.71–8.35) · pass |
| E22 Door closes one tick before arrival | integration / specified | 34.87 (32.98–39.80) · pass | 7.99 (6.73–8.26) · pass |
| E23 Obstacle queue under load | integration / specified | 797.40 (741.59–863.58) · pass | 229.53 (222.08–269.31) · pass |
| E24 Tile replacement under a cached corridor | integration / specified | 11.57 (9.30–13.86) · pass | 5.91 (4.23–6.95) · pass |
| E25 Agent knocked out of the corridor | planner / specified | 25.53 (20.48–31.17) · pass | 11.26 (9.87–13.84) · pass |
| E26 Island rotation and disconnection | integration / specified | 250.68 (224.33–258.16) · pass | 111.62 (109.51–119.08) · pass |
| E27 Per-agent allowed actions | planner / specified | 170.64 (157.04–182.93) · pass | 88.48 (84.03–96.51) · pass |
| GAME-01 One-way balcony descent | planner / specified | 23.52 (22.43–23.72) · pass | 13.63 (13.00–14.02) · pass |
| GAME-02 Off-mesh anchor near stacked floors | planner / specified | 29.90 (29.36–34.75) · pass | 18.41 (16.64–22.41) · pass |
| GAME-03 Low vent versus stairs by profile | planner / specified | 138.01 (125.57–166.61) · pass | 34.15 (33.63–49.32) · pass |
| GAME-04 Independent step and drop thresholds | planner / specified | 49.10 (46.61–49.96) · pass | 27.57 (25.32–28.77) · pass |
| GAME-05 Head strike while stepping up | controller / specified | 0.088 (0.040–0.127) · pass | 0.074 (0.039–0.138) · pass |
| GAME-06 Slow terrain versus short route | planner / specified | 20.86 (19.15–26.51) · pass | 9.92 (8.04–10.73) · pass |
| GAME-07 Budgeted search in a hairpin | planner / specified | 86.24 (73.21–95.24) · pass | 31.03 (29.51–34.94) · pass |
| GAME-08 Clearance preference across two valid lanes | planner / specified | 26.58 (25.50–28.38) · pass | 9.98 (8.61–12.80) · pass |
| GAME-09 Independently blocked adjacent doors | integration / specified | 66.18 (62.19–84.73) · pass | 31.76 (27.70–32.99) · pass |
| GAME-10 Door opening is a traversal action | integration / specified | 54.64 (46.70–65.67) · pass | 26.72 (18.48–30.87) · pass |
| GAME-11 Team-gated connector | planner / specified | 55.77 (51.69–65.09) · pass | 27.42 (27.04–30.13) · pass |
| GAME-12 Temporary actor versus static blockage | integration / specified | 32.64 (30.56–43.23) · pass | 12.22 (11.10–13.97) · pass |
| GAME-13 Moving docking bridge | integration / specified | 94.96 (79.95–103.69) · pass | 35.55 (27.24–41.69) · pass |
| GAME-14 Batched debris edits across tile seams | integration / specified | 954.48 (896.92–986.46) · pass | 843.50 (785.98–860.91) · pass |
| GAME-15 Escaping a newly inaccessible starting point | integration / specified | 26.29 (25.23–29.53) · pass | 9.41 (9.03–9.77) · pass |
| GAME-16 Multiple occupancy slots | controller / specified | 0.007 (0.005–0.007) · pass | 0.007 (0.006–0.014) · pass |
| GAME-17 Elevator boarding window | integration / specified | 44.23 (40.56–47.11) · pass | 15.22 (14.36–16.90) · pass |
| GAME-18 Reach an approach point for an object outside navmesh | planner / specified | 52.67 (47.39–60.94) · pass | 14.49 (12.56–17.62) · pass |
| GAME-19 Cheapest of multiple approach goals | planner / specified | 54.60 (49.80–68.77) · pass | 27.80 (24.51–32.90) · pass |
| GAME-20 Out-of-order result when target changes floor | planner / specified | 93.45 (79.40–99.58) · pass | 44.59 (40.62–48.22) · pass |
| GAME-21 Unloaded nav tile and streaming frontier | integration / specified | 13.02 (9.81–13.99) · pass | 5.65 (4.47–6.05) · pass |
| GAME-22 Hazard cost changes with identical geometry | planner / specified | 19.65 (19.07–22.88) · pass | 8.23 (7.44–8.81) · pass |
| GAME-23 Shared target and cache invalidation under load | planner / specified | 255.23 (237.13–263.64) · pass | 135.84 (123.71–151.89) · pass |
| GAME-24 Partial route next to a sealed goal | integration / specified | 10.38 (10.04–10.47) · pass | 4.59 (4.36–4.95) · pass |
| GAME-25 Goal tolerance widens accepted endpoints | integration / specified | 10.72 (7.70–10.97) · pass | 4.42 (3.73–5.05) · pass |
| GAME-26 Route around an avoid-only surface | planner / specified | 14.66 (13.40–20.12) · pass | 6.10 (5.56–7.35) · pass |
| GAME-27 Query against repeated updates | integration / specified | 1761.09 (1693.94–1844.97) · pass | 1559.60 (1455.96–1607.72) · pass |
| GAME-28 Rebuild completion fence | integration / specified | 505.16 (467.66–956.83) · pass | 531.97 (467.60–867.09) · pass |
| GAME-29 Navigation tile eviction and repopulation | integration / specified | 5.05 (4.88–5.27) · pass | 2.24 (2.14–2.46) · pass |
| G01 blocked corner | benchmark / specified | 0.137 (0.134–0.174) · pass | 0.143 (0.103–0.146) · pass |
| G02 row/axis and diagonal sanity | benchmark / specified | 717.05 (707.82–794.89) · pass | 210.21 (198.60–228.65) · pass |
| G03 rooms and deceptively close goals | benchmark / specified | 166.68 (160.43–179.76) · pass | 40.04 (38.51–46.32) · pass |
| G04 deep maze | benchmark / specified | 9915.56 (5722.16–13561.09) · pass | 2529.33 (2461.21–6103.41) · pass |
| G05 obstacle density and disconnected islands | benchmark / specified | 1356.41 (1338.41–1414.72) · pass | 877.32 (853.62–924.19) · pass |
| G06 organic dungeon regression | benchmark / specified | 947.68 (926.54–991.42) · pass | 375.64 (362.99–447.72) · pass |
| G07 street-junction stress | benchmark / specified | 9285.79 (8969.27–10408.89) · pass | 6279.43 (6217.53–6356.78) · pass |
| P01 shortest path around a hole | benchmark / specified | 50.09 (46.44–52.29) · pass | 13.87 (11.29–14.36) · pass |
| P02 tessellation invariance | benchmark / specified | 215.33 (204.35–233.33) · pass | 68.88 (62.14–70.43) · pass |
| P03 clearance straddles threshold | benchmark / specified | 1856.10 (1240.02–2077.26) · pass | 431.72 (179.54–453.08) · pass |
| P04 short expensive vs long cheap surfaces | planner / specified | 23.67 (21.51–69.52) · pass | 10.34 (8.38–13.80) · pass |
| P05 stacked, gated directed traversal | planner / specified | 96.64 (91.21–107.87) · pass | 44.51 (41.56–48.98) · pass |
| P06 static many-query scaling | benchmark / specified | 57.75 (54.62–70.30) · pass | 62.64 (51.96–75.74) · pass |
| P07 clutter-speed curves | benchmark / specified | 3263.19 (2897.07–3352.76) · pass | 1293.18 (1217.65–1589.40) · pass |
| T01 edge changes under an existing path | integration / specified | 134.19 (127.09–161.95) · pass | 39.89 (36.81–46.98) · pass |
| T02 wait for a safe doorway | controller / specified | 0.019 (0.018–0.039) · pass | 0.019 (0.019–0.026) · pass |
| T03 stopping distance under scheduled closure | controller / specified | 0.020 (0.018–0.071) · pass | 0.019 (0.018–0.026) · pass |
| T04 collision hidden between ticks | controller / specified | 0.022 (0.013–0.040) · pass | 0.026 (0.019–0.123) · pass |
| T05 weights change under load | integration / specified | 229.73 (227.88–250.76) · pass | 109.60 (104.49–114.99) · pass |
| T06 recurring moving obstacle through clutter | integration / specified | 2929.28 (2870.80–2992.68) · pass | 1282.23 (1244.48–1295.72) · pass |
| M01 passing bay and opposing swap | controller / specified | 0.101 (0.094–0.138) · pass | 0.145 (0.110–0.169) · pass |
| M02 goal residency changes solvability | controller / specified | 0.075 (0.054–0.076) · pass | 0.084 (0.057–0.191) · pass |
| M03 cyclic traffic vs swaps | controller / specified | 0.014 (0.012–0.018) · pass | 0.013 (0.012–0.020) · pass |
| M04 warehouse aisle scale | benchmark / specified | 3703.76 (3651.00–3816.38) · pass | 1469.34 (1405.21–1513.50) · pass |
| M05 dense antipodal circle and precision | benchmark / specified | 12127.26 (10688.79–13670.59) · pass | 4189.77 (3844.94–4272.67) · pass |
| M06 crossing flows and gate event | benchmark / specified | 2095.43 (2047.08–2830.53) · pass | 785.10 (762.84–869.59) · pass |
| GAME-T01 Run-up from an invalid pose | integration / specified | 37.29 (35.38–43.09) · pass | 15.92 (13.70–17.80) · pass |
| GAME-T02 Passing through the goal area without landing | integration / specified | 2.92 (2.54–4.04) · pass | 2.08 (1.51–2.99) · pass |
| GAME-T03 Standing from a crouch at the edge of a gap | integration / specified | 13.75 (11.84–14.80) · pass | 5.00 (4.68–5.33) · pass |
| GAME-T04 Event-driven launch pad contact | controller / specified | 0.122 (0.103–0.197) · pass | 0.323 (0.122–0.479) · pass |
| GAME-T05 Impulse skips intermediate points | controller / specified | 0.129 (0.111–2.37) · pass | 0.138 (0.133–0.182) · pass |
| GAME-T06 Lateral knock-off and landing recovery | integration / specified | 9.60 (8.46–10.81) · pass | 4.13 (3.92–7.39) · pass |
| GAME-T07 Traversal resource runs out after planning | controller / specified | 0.276 (0.196–0.588) · pass | 0.309 (0.233–0.419) · pass |
| GAME-T08 Mantling past the intended ledge | integration / specified | 21.18 (19.17–26.07) · pass | 9.06 (8.32–9.84) · pass |
| GAME-T09 Valid handhold with no foothold | controller / specified | 0.025 (0.023–0.028) · pass | 0.025 (0.023–0.045) · pass |
| GAME-T10 Mantling only at the jump apex | controller / specified | 0.163 (0.112–0.460) · pass | 0.151 (0.100–0.387) · pass |
| GAME-T11 Mantle, slide, and immediately jump | controller / specified | 1.90 (1.29–2.90) · pass | 1.42 (1.34–1.58) · pass |
| GAME-T12 Side contact with a wall and rebound | integration / specified | 13.91 (13.20–17.26) · pass | 7.00 (6.94–8.66) · pass |
| GAME-T13 Ladder access from the correct side | integration / specified | 93.28 (78.83–106.51) · pass | 27.23 (25.63–32.88) · pass |
| GAME-T14 Early ladder attachment before the planned descent | integration / specified | 1.20 (0.825–1.81) · pass | 0.746 (0.654–1.10) · pass |
| GAME-T15 Reaching the ladder top before traversal ends | integration / specified | 62.87 (58.47–80.10) · pass | 19.70 (19.31–21.54) · pass |
| GAME-T16 Local exclusion after repeated misses | integration / specified | 16.37 (15.91–18.73) · pass | 9.98 (9.51–10.91) · pass |
| GAME-T17 Slip on landing consumes the attempt time | controller / specified | 0.708 (0.666–2.40) · pass | 0.800 (0.670–1.14) · pass |
| TALK-T01 Run-up depends on the state at takeoff | integration / specified | 18.20 (17.31–21.79) · pass | 7.16 (6.37–7.63) · pass |
| TALK-T02 Fast fall changes jump range at the same height | controller / specified | 0.599 (0.324–0.718) · pass | 0.891 (0.471–1.11) · pass |
| TALK-T03 Risky short jump versus reliable long jump | controller / specified | 2.26 (1.78–2.79) · pass | 2.05 (1.71–2.45) · pass |
| TALK-T04 Two valid jumps form an impassable chain | integration / specified | 9.07 (7.99–9.53) · pass | 3.25 (2.78–3.78) · pass |
| TALK-T05 Boost and double jump to the next floor | controller / specified | 1.80 (1.32–2.00) · pass | 1.51 (1.31–2.13) · pass |
| TALK-T06 3D fixture generator with reachability proof | integration / specified | 7.81 (6.21–9.37) · pass | 5.80 (4.32–6.71) · pass |
| TALK-T07 Clear vault trajectory without a hand support | integration / specified | 56.11 (50.23–67.84) · pass | 29.44 (24.11–36.61) · pass |
| TALK-T08 Thin ledge between probes | controller / specified | 0.045 (0.029–0.057) · pass | 0.133 (0.041–0.375) · pass |
| TALK-T09 A mantle takes over an active jump | controller / specified | 0.734 (0.503–1.02) · pass | 0.671 (0.538–0.943) · pass |
| TALK-T10 Search probe detects a hidden room the capsule cannot enter | integration / specified | 9.88 (9.24–10.58) · pass | 3.84 (3.69–4.28) · pass |
| TALK-T11 Hang-to-hang chain without returning to the floor | integration / specified | 11.16 (8.79–12.51) · pass | 5.69 (4.88–8.61) · pass |
| TALK-T12 Entry point requires the right direction and animation clip | controller / specified | 0.049 (0.043–0.084) · pass | 0.053 (0.044–0.100) · pass |
| TALK-T13 Auto-generation preserves required links without bloating the graph | controller / specified | 0.559 (0.372–1.23) · pass | 0.435 (0.303–0.704) · pass |
| TALK-T14 Fall after a vault clears carried momentum | controller / specified | 0.893 (0.670–1.12) · pass | 0.692 (0.570–0.962) · pass |
| TALK-T15 Late jump correction beyond the control limit | controller / specified | 0.835 (0.507–1.44) · pass | 0.901 (0.431–1.11) · pass |
| EXEC-T01 Request cancellation in two jump phases | integration / specified | 29.68 (28.36–37.28) · pass | 11.91 (10.52–16.68) · pass |
| EXEC-T02 Late completion of a canceled traversal | controller / specified | 0.007 (0.005–0.019) · pass | 0.008 (0.005–0.047) · pass |
| EXEC-T03 Single movement owner and return to avoidance | controller / specified | 0.200 (0.127–0.273) · pass | 0.323 (0.150–0.637) · pass |
| EXEC-T04 Re-entry from a waypoint event | integration / specified | 10.32 (8.42–12.62) · pass | 5.91 (5.07–7.53) · pass |
| EXEC-T05 Reversible traversal and local coordinates | integration / specified | 41.79 (38.09–52.17) · pass | 20.28 (19.41–22.48) · pass |
| EXEC-T06 Wide traversal with multiple landing points | integration / specified | 37.40 (34.46–38.69) · pass | 17.35 (15.33–21.23) · pass |
| EXEC-T07 Opposing queues on a single-lane ladder | integration / specified | 276.48 (257.50–321.93) · pass | 97.00 (80.31–100.67) · pass |
| EXEC-T08 Clear ladder with an occupied exit | integration / specified | 65.97 (60.82–78.80) · pass | 21.72 (17.51–22.77) · pass |
| EXEC-T09 Attachment to moving support while waiting | integration / specified | 4.09 (3.61–4.29) · pass | 1.94 (1.86–2.20) · pass |
| EXEC-T10 False floor contact while jumping alongside a wall | controller / specified | 0.108 (0.102–0.131) · pass | 0.105 (0.104–0.186) · pass |
| EXEC-T11 Edge contact on landing | controller / specified | 0.068 (0.063–0.130) · pass | 0.066 (0.063–0.073) · pass |
| EXEC-T12 False auto-step along a wall | controller / specified | 1.58 (0.959–1.63) · pass | 1.45 (0.839–1.65) · pass |
| EXEC-T13 Step at a valid height with an unusable top surface | controller / specified | 0.012 (0.010–0.035) · pass | 0.012 (0.011–0.016) · pass |
| EXEC-T14 Landing surface disappears after takeoff | integration / specified | 40.03 (38.61–53.25) · pass | 12.20 (11.55–19.12) · pass |
| EXEC-T15 Animation ends before the body reaches its destination | controller / specified | 1.12 (1.08–1.25) · pass | 1.12 (1.08–1.17) · pass |
| EXEC-T16 Two nearby traversals require intermediate support | integration / specified | 30.48 (26.68–33.48) · pass | 10.80 (8.90–12.57) · pass |
| SDK-T01 Takeover confirmation arrives one tick later | integration / adapted | 8.00 (6.26–9.29) · pass | 2.90 (2.24–4.00) · pass |
| SDK-T02 Baked landing point has no collider yet | integration / adapted | 10.40 (9.39–10.58) · pass | 7.30 (6.86–7.84) · pass |
| SDK-T03 Two players on landing pads without unique raycast IDs | controller / adapted | 0.013 (0.007–0.018) · pass | 0.015 (0.011–0.038) · pass |
| SDK-T04 Coordinate-space handoff on a rotating handhold | integration / adapted | 6.57 (5.42–8.81) · pass | 3.71 (3.22–4.58) · pass |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | integration / specified | 44.24 (40.93–47.40) · pass | 17.17 (15.82–22.61) · pass |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | integration / specified | 38.36 (35.61–56.00) · pass | 16.90 (16.32–18.49) · pass |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | integration / specified | 163.92 (139.39–197.29) · pass | 38.56 (29.52–43.50) · pass |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | integration / specified | 224.50 (134.06–265.96) · pass | 65.41 (43.28–91.24) · pass |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | integration / specified | 201.66 (196.30–243.99) · pass | 64.85 (60.64–79.42) · pass |
| RECIPE-CROUCH Switch NPC height for a low passage | integration / specified | 178.78 (171.43–208.20) · pass | 54.39 (53.03–56.34) · pass |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | controller / specified | 0.287 (0.192–0.907) · pass | 0.246 (0.203–1.01) · pass |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | integration / specified | 178.13 (168.96–199.44) · pass | 43.95 (40.51–52.37) · pass |
| RECIPE-CONCEALED Choose a route with continuous cover | integration / specified | 63.52 (56.30–83.29) · pass | 21.94 (20.46–31.23) · pass |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | integration / specified | 47.28 (40.46–48.59) · pass | 18.55 (16.25–31.09) · pass |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | integration / specified | 69.14 (59.07–79.72) · pass | 19.55 (17.50–21.50) · pass |
| RECIPE-PATROL Patrol within a radius on the intended floor | integration / specified | 25.62 (24.40–30.62) · pass | 9.46 (8.08–9.99) · pass |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | integration / specified | 9.67 (8.56–10.65) · pass | 7.54 (6.96–14.27) · pass |
| RECIPE-SPILL Apply a spill to one floor only | integration / specified | 77.35 (69.30–78.24) · pass | 32.86 (26.68–37.60) · pass |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | integration / specified | 5.65 (4.85–7.56) · pass | 4.54 (3.89–6.02) · pass |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | integration / specified | 8.56 (7.72–10.08) · pass | 5.18 (4.16–10.33) · pass |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | integration / specified | 31.69 (30.72–34.44) · pass | 10.23 (8.71–13.32) · pass |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | integration / specified | 60.13 (52.84–61.45) · pass | 22.16 (20.02–23.81) · pass |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | integration / specified | 3.91 (3.59–4.37) · pass | 2.24 (1.95–3.46) · pass |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | integration / specified | 10.59 (9.95–11.14) · pass | 9.15 (8.81–10.66) · pass |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | integration / specified | 43.03 (38.85–46.41) · pass | 15.15 (13.74–16.54) · pass |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | integration / specified | 195.27 (186.39–378.41) · pass | 46.69 (43.05–92.95) · pass |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | integration / specified | 195.41 (132.19–245.88) · pass | 42.98 (34.48–92.79) · pass |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | integration / specified | 114.52 (90.71–193.62) · pass | 29.17 (24.74–52.28) · pass |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | integration / specified | 75.54 (73.29–86.43) · pass | 21.89 (17.71–24.06) · pass |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | integration / specified | 198.20 (189.84–205.80) · pass | 47.86 (41.50–51.94) · pass |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | integration / specified | 38.15 (36.91–61.02) · pass | 16.16 (16.11–37.12) · pass |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | integration / specified | 41.05 (39.00–43.53) · pass | 26.76 (26.12–29.43) · pass |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | integration / specified | 21.60 (18.63–26.94) · pass | 9.43 (8.77–11.61) · pass |

</details>

Recipe phase medians use the same measured trials as the end-to-end table. Each cell is bake and setup / query in milliseconds, summed across fixture variants and controls within each trial. A dash marks a phase without a complete sample series.

| Recipe | navcat bake / query (ms) | Detour bake / query (ms) |
| --- | ---: | ---: |
| RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall | 40.65 / 0.257 | 14.33 / 0.332 |
| RECIPE-BAKE-FRESHNESS Refresh a bake after editing a GLB in place | 34.55 / 0.405 | 12.44 / 0.430 |
| RECIPE-CLICK-FLOOR Pick the clicked floor from a ray hit | 163.66 / 0.273 | 38.20 / 0.213 |
| RECIPE-RAYCAST Reject a navmesh shortcut to another floor | 221.20 / 0.826 | 57.70 / 1.17 |
| RECIPE-SWING-DOOR Wait outside a swinging door's arc | 198.41 / 0.804 | 62.45 / 0.646 |
| RECIPE-CROUCH Switch NPC height for a low passage | 174.85 / 1.08 | 51.13 / 1.14 |
| RECIPE-LONG-FRAME Preserve two turns in a long frame | — / — | — / — |
| RECIPE-INTERCEPT Intercept a patrol on the upper gallery | 175.44 / 1.56 | 41.46 / 0.944 |
| RECIPE-CONCEALED Choose a route with continuous cover | 58.32 / 0.845 | 16.99 / 0.780 |
| RECIPE-CONVEYOR Reverse a conveyor without trapping NPCs | 41.41 / 1.24 | 13.63 / 1.33 |
| RECIPE-ROBOT-TURN Test a long robot's turn at a station | 61.58 / 0.967 | 15.30 / 0.622 |
| RECIPE-PATROL Patrol within a radius on the intended floor | 23.86 / 1.73 | 6.88 / 1.98 |
| RECIPE-AREA-WAYPOINTS Distinguish area crossings from portal crossings | 8.83 / 0.405 | 5.83 / 0.981 |
| RECIPE-SPILL Apply a spill to one floor only | 75.90 / 0.755 | 28.57 / 1.27 |
| RECIPE-LINK-DISPATCH Dispatch distinct actions with coincident off-mesh links | 4.79 / 0.321 | 3.88 / 0.424 |
| RECIPE-BAKE-LANDING Preserve an intermediate landing during bake | 7.98 / 0.250 | 4.65 / 0.280 |
| RECIPE-CROWD-OVERRIDE Override and reset velocity in an active crowd | 21.04 / <0.001 | 7.90 / <0.001 |
| RECIPE-CROWD-POLICY Route one crowd with per-agent access policies | 34.88 / <0.001 | 16.54 / <0.001 |
| RECIPE-PORTAL-WALL Classify a portal as a wall per NPC | 3.27 / 0.217 | 1.71 / 0.240 |
| RECIPE-PRUNE-ISLANDS Prune unreachable islands from multiple spawns | 10.14 / 0.236 | 8.15 / 0.554 |
| RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB | 38.62 / 0.660 | 11.08 / 0.966 |
| RECIPE-NAMED-MARKERS Follow the named patrol markers | 194.62 / 0.409 | 46.01 / 0.432 |
| RECIPE-L-PARCELS Keep navigation inside L-shaped parcels | 193.56 / 0.655 | 41.39 / 0.573 |
| RECIPE-ANIMATOR Drive in-place animation from actual locomotion | 97.97 / 0.107 | 25.26 / 0.142 |
| RECIPE-SCENE-RESUME Resume navigation after the fullscreen UI closes | 74.72 / 0.216 | 21.19 / 0.256 |
| RECIPE-EXPLORER-REPLAY Replay Explorer navigation events in Node | 195.62 / 0.472 | 46.73 / 0.306 |
| RECIPE-IMPORT-ROLLBACK Keep the previous mesh after a failed import | 34.17 / 0.684 | 14.55 / 0.407 |
| RECIPE-STREAMING-MEMORY Bound tile residency over repeated visits | 8.10 / 8.64 | 5.65 / 11.80 |
| RECIPE-URGENT-REPLAN Schedule an urgent route without starving background work | 16.26 / 4.58 | 5.84 / 2.85 |
<!-- catalog-performance:end -->
