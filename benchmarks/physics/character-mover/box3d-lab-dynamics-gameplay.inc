static b3ShapeId lab_dynamics_slab(b3WorldId world, b3BodyType type, float x0, float z0, float x1, float z1,
                                   float top, float thickness)
{
    b3Vec3 center = {(x0 + x1) / 2, top - thickness / 2, (z0 + z1) / 2};
    b3Vec3 half = {(x1 - x0) / 2, thickness / 2, (z1 - z0) / 2};
    return box_new(world, type, center, half);
}

static void lab_interrupted_jump(void)
{
    // EXEC-T14, Lab src/traversal/fixtures/recovery.ts: deck layout, launch and deletion time.
    const b3Capsule jumper = {{0, 0.24f, 0}, {0, 0.56f, 0}, 0.24f};
    const b3Vec3 takeoff = {5, 2, 6.25f};
    const b3Vec3 launch = {5, 4.6f, 0};
    const b3Vec3 landing_probe = {10.25f, 2.02f, 6.25f};
    const float fall_acceleration = 10;
    const float edit_time = 0.36f;
    for (int remove = 0; remove < 2; ++remove) {
        b3WorldId world = world_new();
        b3ShapeId lower = lab_dynamics_slab(world, b3_staticBody, 2, 4, 14, 9.5f, 0.15f, 0.15f);
        b3ShapeId takeoff_deck = lab_dynamics_slab(world, b3_staticBody, 2.15f, 4.9f, 5.35f, 7.6f, 2, 0.2f);
        b3ShapeId upper = lab_dynamics_slab(world, b3_staticBody, 8.7f, 4.9f, 11.8f, 7.6f, 2, 0.2f);
        b3ShapeId expected = remove ? lower : upper;
        check(B3_ID_EQUALS(support_below(world, &jumper, takeoff, ground_snap, b3_nullShapeId).shape, takeoff_deck),
              "Interrupted jump must begin on the authored takeoff deck");

        float elapsed = 0;
        bool edit_sampled = false;
        float peak_penetration = 0;
        b3Vec3 feet = takeoff;
        Support arrived = {0};
        for (int tick = 0; tick < 85 && !arrived.walkable; ++tick) {
            float dt = tick_seconds;
            if (!edit_sampled && elapsed + dt >= edit_time) {
                dt = edit_time - elapsed;
            }
            float dy = (launch.y - fall_acceleration * (elapsed + dt * 0.5f)) * dt;
            Move step = move(world, &jumper, feet, (b3Vec3){launch.x * dt, dy, 0}, b3_nullShapeId);
            feet = step.feet;
            elapsed += dt;
            peak_penetration = b3MaxFloat(peak_penetration, step.penetration);
            if (!edit_sampled && elapsed >= edit_time - motion_tolerance) {
                Support old = support_below(world, &jumper, landing_probe, ground_snap, b3_nullShapeId);
                check(feet.y > 2.9f && B3_ID_EQUALS(old.shape, upper), "Landing must be supported immediately before the airborne edit");
                if (remove) {
                    b3DestroyBody(b3Shape_GetBody(upper));
                }
                Support revised = support_below(world, &jumper, landing_probe, ground_snap, b3_nullShapeId);
                check(remove ? !revised.walkable : B3_ID_EQUALS(revised.shape, upper),
                      "The support query must observe landing deletion on the same tick");
                emit(remove ? "lab-interrupted-jump-landing-deleted" : "lab-interrupted-jump-landing-kept",
                     takeoff, launch, feet, (Support){.fraction = step.first_fraction}, step.penetration,
                     "landingProbeSupported", revised.walkable);
                edit_sampled = true;
            }
            if (dy < 0 && step.first_fraction < 1) {
                arrived = support_from_contacts(&step.contacts, feet, step.first_fraction);
            }
        }
        const float expect_y = remove ? 0.15f : 2;
        const float expect_time = remove ? 1.223f : 0.92f;
        check(edit_sampled && arrived.walkable && B3_ID_EQUALS(arrived.shape, expected) &&
                  fabsf(feet.y - expect_y) <= contact_allowance && fabsf(elapsed - expect_time) < 0.025f &&
                  peak_penetration <= contact_allowance,
              "The same airborne command must land on the upper deck or the lower recovery floor after deletion");
        emit(remove ? "lab-interrupted-jump-lower-recovery" : "lab-interrupted-jump-upper-arrival",
             takeoff, launch, feet, arrived, peak_penetration, "landingSeconds", elapsed);
        b3DestroyWorld(world);
    }
}

static bool lab_bridge_supported(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet)
{
    // Sample the capsule's plan-view cardinal points. For a +X move across this rectangular cut,
    // the leading sample is sufficient to witness the footprint crossing the straight edge.
    const b3Vec3 samples[] = {{0, 0, 0}, {capsule->radius, 0, 0}, {-capsule->radius, 0, 0},
                              {0, 0, capsule->radius}, {0, 0, -capsule->radius}};
    for (size_t sample = 0; sample < sizeof(samples) / sizeof(samples[0]); ++sample) {
        b3Vec3 ray_start = b3Add(b3Add(feet, samples[sample]), (b3Vec3){0, 0.06f, 0});
        b3RayResult hit = b3World_CastRayClosest(world, b3ToPos(ray_start), (b3Vec3){0, -0.12f, 0}, b3DefaultQueryFilter());
        if (hit.normal.y < walkable_normal_y) {
            return false;
        }
    }
    return true;
}

static void lab_destructible_bridge(void)
{
    // Lab destructible-layout.ts and observeBridgeBreak: retain the central 4x4 edit, exact pawn positions
    // and 0.21 m queued step. The Box3D fixture owns the fall and the explicit full-footprint policy.
    const float deck_y = 1.65f;
    const b3Capsule scout = {{0, 0.25f, 0}, {0, 0.45f, 0}, 0.25f};
    const b3Vec3 rider = {8.5f, deck_y, 8.5f};
    const b3Vec3 follower = {5.69f, deck_y, 8.5f};
    const b3Vec3 queued = {0.21f, 0, 0};
    b3WorldId world = world_new();
    b3ShapeId catch_floor = lab_dynamics_slab(world, b3_staticBody, 1, 2, 15, 14, 0, 0.2f);
    lab_dynamics_slab(world, b3_staticBody, 1, 2, 6, 14, deck_y, 0.2f);
    lab_dynamics_slab(world, b3_staticBody, 10, 2, 15, 14, deck_y, 0.2f);
    lab_dynamics_slab(world, b3_staticBody, 6, 2, 10, 6, deck_y, 0.2f);
    lab_dynamics_slab(world, b3_staticBody, 6, 10, 10, 14, deck_y, 0.2f);
    b3ShapeId panel = lab_dynamics_slab(world, b3_staticBody, 6, 6, 10, 10, deck_y, 0.2f);
    Move intact = move(world, &scout, follower, queued, b3_nullShapeId);
    check(lab_bridge_supported(world, &scout, rider) && lab_bridge_supported(world, &scout, intact.feet) &&
              intact.first_fraction == 1,
          "Intact bridge must support both the standing pawn and the queued follower step");

    b3DestroyBody(b3Shape_GetBody(panel));
    Support lost = support_below(world, &scout, rider, ground_snap, b3_nullShapeId);
    Move presented = move(world, &scout, follower, queued, b3_nullShapeId);
    Support capsule_edge = support_below(world, &scout, presented.feet, ground_snap, b3_nullShapeId);
    check(!lost.walkable && lab_bridge_supported(world, &scout, follower) && presented.first_fraction == 1 && capsule_edge.walkable &&
              !lab_bridge_supported(world, &scout, presented.feet),
          "Bridge deletion must drop the first pawn and reject the queued step by footprint, even with a clear capsule sweep");
    emit("lab-bridge-follower-stale-step-refused", follower, queued, follower,
         support_below(world, &scout, follower, ground_snap, b3_nullShapeId), presented.penetration,
         "candidateCapsuleSupport", capsule_edge.walkable);

    b3Vec3 feet = rider;
    Move falling = {0};
    Support caught = {0};
    int fall_ticks = 0;
    for (; fall_ticks < 60 && !caught.walkable; ++fall_ticks) {
        float dy = -gravity * tick_seconds * tick_seconds * ((float)fall_ticks + 0.5f);
        falling = move(world, &scout, feet, (b3Vec3){0, dy, 0}, b3_nullShapeId);
        feet = falling.feet;
        if (falling.first_fraction < 1) {
            caught = support_from_contacts(&falling.contacts, feet, falling.first_fraction);
        }
    }
    check(caught.walkable && B3_ID_EQUALS(caught.shape, catch_floor) && fabsf(feet.y) <= contact_allowance &&
              falling.penetration <= contact_allowance && fall_ticks >= 34 && fall_ticks <= 36,
          "First pawn must fall through the new opening and land on the lower floor");
    emit("lab-bridge-rider-falls-through-cut", rider, (b3Vec3){0, -deck_y, 0}, feet, caught, falling.penetration,
         "fallTicks", (float)fall_ticks);

    b3ShapeId restored = lab_dynamics_slab(world, b3_staticBody, 6, 6, 10, 10, deck_y, 0.2f);
    Support repaired = support_below(world, &scout, rider, ground_snap, b3_nullShapeId);
    Move retried = move(world, &scout, follower, queued, b3_nullShapeId);
    Support follow_support = support_below(world, &scout, retried.feet, ground_snap, b3_nullShapeId);
    check(!B3_ID_EQUALS(restored, panel) && B3_ID_EQUALS(repaired.shape, restored) &&
              lab_bridge_supported(world, &scout, retried.feet) && b3Length(b3Sub(retried.feet, intact.feet)) < 0.002f,
          "Restoring the panel must install fresh support and permit the same step immediately");
    emit("lab-bridge-restored-step", follower, queued, retried.feet, follow_support, retried.penetration,
         "firstCastFraction", retried.first_fraction);
    b3DestroyWorld(world);
}

static void lab_lift_board(b3WorldId world, const b3Capsule* capsule, b3Vec3* feet, b3Vec3 target,
                          b3ShapeId expected_support, bool should_board, const char* name)
{
    b3Vec3 before = *feet;
    b3Vec3 intent = b3Sub(target, before);
    Move candidate = move(world, capsule, before, intent, b3_nullShapeId);
    Support proposed = support_below(world, capsule, candidate.feet, ground_snap, b3_nullShapeId);
    bool can_board = b3Length(b3Sub(candidate.feet, target)) < 0.015f && proposed.walkable &&
                     B3_ID_EQUALS(proposed.shape, expected_support);
    check(can_board == should_board && candidate.penetration <= contact_allowance,
          "Lift boarding must require movement clearance and the correctly docked support body");
    if (can_board) {
        *feet = proposed.feet;
    }
    Support committed = support_below(world, capsule, *feet, ground_snap, b3_nullShapeId);
    check(committed.walkable, "Controlled lift boarding must always retain supported feet");
    emit(name, before, intent, *feet, committed, candidate.penetration, "candidateSupport", proposed.walkable);
}

static void lab_lift_ride(b3WorldId world, const b3Capsule* capsule, b3ShapeId lift, b3Vec3* feet, const char* name)
{
    const int travel_ticks = 8; // Lab schedule uses eight 0.25 s ticks to travel 3 m.
    const b3Vec3 start = *feet;
    b3BodyId body = b3Shape_GetBody(lift);
    b3WorldTransform base = b3Body_GetTransform(body);
    b3Vec3 anchor = b3Body_GetLocalPoint(body, b3ToPos(start));
    float error = 0;
    Move carried = {0};
    Support checked = {0};
    for (int tick = 1; tick <= travel_ticks; ++tick) {
        b3WorldTransform next = base;
        next.p = b3OffsetPos(base.p, (b3Vec3){0, 3.0f * tick / travel_ticks, 0});
        carried = carry(world, capsule, lift, *feet, next);
        *feet = carried.feet;
        checked = support_below(world, capsule, *feet, ground_snap, b3_nullShapeId);
        error = b3MaxFloat(error, b3Length(b3Sub(b3Body_GetLocalPoint(body, b3ToPos(*feet)), anchor)));
        check(checked.walkable && B3_ID_EQUALS(checked.shape, lift) && carried.penetration <= contact_allowance,
              "Each lift substep must carry feet on the expected support without excess penetration");
    }
    check(error < 0.002f && fabsf(feet->y - start.y - 3) < 0.002f, "Two-lift ride must preserve the local foot anchor for the entire trip");
    emit(name, start, (b3Vec3){0, 3, 0}, *feet, checked, carried.penetration, "maxAnchorErrorM", error);
}

static void lab_two_timed_lifts(void)
{
    // Lab lift-transfer-layout.ts and transferSteps: cabins, dock coordinates, stops and landing blocker.
    // Capsule height follows the Lab marker, and this driver executes the published phase order without route scheduling.
    const b3Capsule capsule = {{0, 0.25f, 0}, {0, 0.30f, 0}, 0.25f};
    const float thickness = 0.12f;
    b3WorldId world = world_new();
    lab_dynamics_slab(world, b3_staticBody, 4, 1.5f, 8, 4.7f, 0, thickness);
    b3ShapeId landing = lab_dynamics_slab(world, b3_staticBody, 4.7f, 6.3f, 6.3f, 9.7f, 3, thickness);
    b3ShapeId upstairs = lab_dynamics_slab(world, b3_staticBody, 4, 11.3f, 8, 14.5f, 6, thickness);
    b3ShapeId lift_a = lab_dynamics_slab(world, b3_kinematicBody, 4.7f, 4.7f, 6.3f, 6.3f, 3, thickness);
    b3ShapeId lift_b = lab_dynamics_slab(world, b3_kinematicBody, 4.7f, 9.7f, 6.3f, 11.3f, 6, thickness);
    b3Vec3 feet = {5.5f, 0, 4.12f};
    const b3Vec3 cabin_a = {5.5f, 0, 5.5f};
    const b3Vec3 cabin_b = {5.5f, 3, 10.5f};
    lab_lift_board(world, &capsule, &feet, cabin_a, lift_a, false, "lab-two-lifts-first-not-docked");
    b3Body_SetTransform(b3Shape_GetBody(lift_a), (b3Pos){cabin_a.x, cabin_a.y - thickness / 2, cabin_a.z}, b3Quat_identity);
    lab_lift_board(world, &capsule, &feet, cabin_a, lift_a, true, "lab-two-lifts-first-boarded");
    lab_lift_ride(world, &capsule, lift_a, &feet, "lab-two-lifts-first-ride");
    lab_lift_board(world, &capsule, &feet, (b3Vec3){5.5f, 3, 6.88f}, landing, true, "lab-two-lifts-landing-entry");

    b3BodyId blocker = body_new(world, b3_kinematicBody, (b3Vec3){5.5f, 3, 8});
    b3ShapeDef blocker_def = b3DefaultShapeDef();
    b3CreateCapsuleShape(blocker, &blocker_def, &capsule);
    const b3Vec3 landing_exit = {5.5f, 3, 9.12f};
    Move crowded = move(world, &capsule, feet, b3Sub(landing_exit, feet), b3_nullShapeId);
    Support stopped = support_below(world, &capsule, crowded.feet, ground_snap, b3_nullShapeId);
    check(crowded.first_fraction < 0.35f && crowded.feet.z < 7.51f && stopped.walkable &&
              B3_ID_EQUALS(stopped.shape, landing) && crowded.penetration <= contact_allowance,
          "A body occupying the transfer landing must stop the rider while the landing still supports it");
    emit("lab-two-lifts-landing-occupied", feet, b3Sub(landing_exit, feet), crowded.feet, stopped, crowded.penetration,
         "firstCastFraction", crowded.first_fraction);
    feet = crowded.feet;
    b3DestroyBody(blocker);
    lab_lift_board(world, &capsule, &feet, landing_exit, landing, true, "lab-two-lifts-landing-released");
    lab_lift_board(world, &capsule, &feet, cabin_b, lift_b, false, "lab-two-lifts-second-not-docked");
    b3Body_SetTransform(b3Shape_GetBody(lift_b), (b3Pos){cabin_b.x, cabin_b.y - thickness / 2, cabin_b.z}, b3Quat_identity);
    lab_lift_board(world, &capsule, &feet, cabin_b, lift_b, true, "lab-two-lifts-second-boarded");
    lab_lift_ride(world, &capsule, lift_b, &feet, "lab-two-lifts-second-ride");
    lab_lift_board(world, &capsule, &feet, (b3Vec3){5.5f, 6, 11.88f}, upstairs, true, "lab-two-lifts-upper-lobby");
    b3DestroyWorld(world);
}

static void lab_reversible_conveyor(void)
{
    // RECIPE-CONVEYOR: Lab route along +X, deck bounds and exact belt/walker speeds. Add a physical lane rail.
    // A conveyor shifts the material under the mover. Its kinematic velocity is read from the support body;
    // the fixture keeps the belt geometry fixed and sweeps the sum of walk and surface velocity.
    const b3Capsule capsule = {{0, 0.2f, 0}, {0, 0.5f, 0}, 0.2f};
    const b3Vec3 belt_start = {4.45f, 0.2f, 4};
    const float belt_speeds[] = {3, -3, 0, 3};
    const b3Vec3 relative_walk[] = {{2, 0, 0}, {2, 0, 0}, {2, 0, 4}, {-2, 0, 0}};
    const char* labels[] = {"lab-conveyor-forward-assist", "lab-conveyor-reversal-backdrive",
                            "lab-conveyor-stopped-rail-constraint", "lab-conveyor-opposite-direction"};
    b3WorldId world = world_new();
    b3ShapeId belt = lab_dynamics_slab(world, b3_kinematicBody, 3.8f, 3.35f, 7.2f, 4.65f, 0.2f, 0.12f);
    b3BodyId belt_body = b3Shape_GetBody(belt);
    box_new(world, b3_staticBody, (b3Vec3){5.5f, 0.62f, 4.65f}, (b3Vec3){1.7f, 0.42f, 0.05f});
    b3Vec3 feet = belt_start;
    const int sample_ticks = 12;
    for (size_t phase = 0; phase < sizeof(belt_speeds) / sizeof(belt_speeds[0]); ++phase) {
        b3Body_SetLinearVelocity(belt_body, (b3Vec3){belt_speeds[phase], 0, 0});
        b3Vec3 start = feet;
        float peak_penetration = 0;
        bool clipped = false;
        Support support = {0};
        for (int tick = 0; tick < sample_ticks; ++tick) {
            support = support_below(world, &capsule, feet, ground_snap, b3_nullShapeId);
            check(support.walkable && B3_ID_EQUALS(support.shape, belt), "Conveyor must preserve the belt as support through reversal");
            b3Vec3 surface = b3Body_GetLinearVelocity(b3Shape_GetBody(support.shape));
            b3Vec3 intent = b3MulSV(tick_seconds, b3Add(relative_walk[phase], surface));
            Move step = move(world, &capsule, feet, intent, b3_nullShapeId);
            feet = step.feet;
            clipped |= step.first_fraction < 1;
            peak_penetration = b3MaxFloat(peak_penetration, step.penetration);
        }
        support = support_below(world, &capsule, feet, ground_snap, b3_nullShapeId);
        float elapsed = tick_seconds * sample_ticks;
        float observed_speed = (feet.x - start.x) / elapsed;
        float expected_speed = relative_walk[phase].x + belt_speeds[phase];
        check(support.walkable && B3_ID_EQUALS(support.shape, belt) &&
                  fabsf(observed_speed - expected_speed) < 0.02f && clipped == (phase == 2) &&
                  fabsf(feet.y - belt_start.y) <= contact_allowance && feet.z <= 4.406f &&
                  (phase != 2 || feet.z > 4.38f) && peak_penetration <= contact_allowance,
              "The reversal must change physical travel immediately and a rail may clip only the transverse motion");
        emit(labels[phase], start, relative_walk[phase], feet, support, peak_penetration, "worldSpeedMps", observed_speed);
    }
    b3DestroyWorld(world);
}

typedef struct {
    b3ShapeId expected_pad;
    float fraction;
    int wrong_id_hits;
} LabPadContact;

static float lab_cast_pad_contact(b3ShapeId shape, b3Pos point, b3Vec3 normal, float fraction, uint64_t material,
                                  int triangle, int child, void* context)
{
    (void)point;
    (void)normal;
    (void)material;
    (void)triangle;
    (void)child;
    LabPadContact* hit = context;
    if (!B3_ID_EQUALS(shape, hit->expected_pad)) {
        ++hit->wrong_id_hits;
        return -1;
    }
    hit->fraction = fraction;
    return fraction;
}

static void lab_swept_launch_pad_contact(void)
{
    // GAME-T04 uses a floor-level point test at launch-a (2, 0), radius 0.25 m, with 0.20 m hit and
    // 0.35 m miss offsets. This stress variation traverses the pad in one large movement command.
    // The trigger has its own point sweep. The capsule uses the solid filter and does not stop at triggers.
    enum { solid = 1, trigger = 2 };
    b3WorldId world = world_new();
    b3ShapeDef trigger_def = b3DefaultShapeDef();
    trigger_def.filter.categoryBits = trigger;
    trigger_def.isSensor = true;
    const b3Sphere pad = {{0, 0, 0}, 0.25f};
    const b3Sphere decoy = {{0, 0, 0}, 0.045f};
    b3ShapeId target = b3CreateSphereShape(body_new(world, b3_staticBody, (b3Vec3){2, 0, 0}), &trigger_def, &pad);
    b3CreateSphereShape(body_new(world, b3_staticBody, (b3Vec3){1.68f, 0, 0.2f}), &trigger_def, &decoy);
    b3QueryFilter sensor_filter = b3DefaultQueryFilter();
    sensor_filter.maskBits = trigger;
    b3QueryFilter solid_filter = b3DefaultQueryFilter();
    solid_filter.maskBits = solid;
    const b3ShapeProxy foot = {&b3Vec3_zero, 1, 0};
    const b3Vec3 intent = {1, 0, 0};
    for (int miss = 0; miss < 2; ++miss) {
        b3Vec3 start = {1.5f, 0, miss ? 0.35f : 0.2f};
        b3Vec3 end = b3Add(start, intent);
        bool endpoint_hit = false;
        b3World_OverlapShape(world, b3ToPos(start), &foot, sensor_filter, record_overlap, &endpoint_hit);
        b3World_OverlapShape(world, b3ToPos(end), &foot, sensor_filter, record_overlap, &endpoint_hit);
        LabPadContact hit = {.expected_pad = target, .fraction = -1};
        b3World_CastShape(world, b3ToPos(start), &foot, intent, sensor_filter, lab_cast_pad_contact, &hit);
        float mover_fraction = b3World_CastMover(world, b3ToPos(start), &standing, intent, solid_filter, NULL, NULL);
        bool detected_expected = hit.fraction >= 0.33f && hit.fraction <= 0.37f;
        check(!endpoint_hit && mover_fraction == 1 &&
                  (miss ? hit.fraction < 0 : detected_expected && hit.wrong_id_hits > 0),
              "Swept launch-pad contact must survive endpoint misses, ignore the other pad and preserve the lateral miss");
        emit(miss ? "lab-launch-pad-sweep-lateral-miss" : "lab-launch-pad-sweep-between-endpoints", start, intent, end,
             (Support){.fraction = mover_fraction}, 0, "triggerFraction", hit.fraction);
    }
    b3DestroyWorld(world);
}

static void navigation_lab_dynamics_gameplay(void)
{
    lab_interrupted_jump();
    lab_destructible_bridge();
    lab_two_timed_lifts();
    lab_reversible_conveyor();
    lab_swept_launch_pad_contact();
}
