// Contact and step policies exercised with Ground Navigation Lab inputs.

static const b3Capsule lab_prototype_capsule = {{0, 0.25f, 0}, {0, 1.55f, 0}, 0.25f};

static bool lab_footprint_fits(b3Vec3 feet, float radius, b3Vec3 min, b3Vec3 max)
{
    return feet.x - radius >= min.x && feet.x + radius <= max.x &&
           feet.z - radius >= min.z && feet.z + radius <= max.z;
}

static b3ShapeId lab_box(b3WorldId world, b3Vec3 min, b3Vec3 max)
{
    return box_new(world, b3_staticBody, b3MulSV(0.5f, b3Add(min, max)), b3MulSV(0.5f, b3Sub(max, min)));
}

static void lab_landing_edge(void)
{
    // EXEC-T11 Edge contact on landing. A top contact needs a full supported
    // footprint, even if a rounded bevel can deflect a descending capsule.
    b3WorldId world = world_new();
    const b3Vec3 deck_min = {2, 0.8f, 0}, deck_max = {4, 1, 2};
    const b3ShapeId deck = lab_box(world, deck_min, deck_max);
    const b3ShapeId floor = lab_box(world, (b3Vec3){-1, -0.2f, -2}, (b3Vec3){6, 0, 4});
    const b3Vec3 desired = {2.08f, 1, 1};
    const b3Vec3 down = {0, -0.05f, 0};
    for (int grazing = 0; grazing < 2; ++grazing) {
        const b3Vec3 start = {grazing ? 1.80f : 2.28f, 1.1f, 1};
        b3Vec3 feet = start;
        bool near_in_air = false;
        int side_ticks = 0;
        Move last = {0};
        Support landing = {0};
        for (int tick = 0; tick < 30; ++tick) {
            last = move(world, &lab_prototype_capsule, feet, down, b3_nullShapeId);
            feet = last.feet;
            Support support = support_from_contacts(&last.contacts, feet, last.first_fraction);
            check(last.penetration <= contact_allowance, "Deck-edge descent exceeded contact tolerance");
            if (support.walkable && (B3_ID_EQUALS(support.shape, floor) ||
                (B3_ID_EQUALS(support.shape, deck) && lab_footprint_fits(feet, lab_prototype_capsule.radius, deck_min, deck_max)))) {
                landing = support;
                break;
            }
            for (int j = 0; j < last.contacts.count; ++j) {
                if (B3_ID_EQUALS(last.contacts.shapes[j], deck) && last.contacts.planes[j].plane.normal.x < -0.5f) {
                    ++side_ticks;
                    break;
                }
            }
            near_in_air |= b3Length(b3Sub(feet, desired)) <= 0.35f;
        }
        check(landing.walkable && near_in_air, "Both deck variants must enter the waypoint radius before reaching support");
        b3ShapeId expected_support = grazing ? floor : deck;
        check(B3_ID_EQUALS(landing.shape, expected_support) && (side_ticks > 0) == (grazing != 0),
              "Only the capsule over the deck may land on it; a side graze must land below");
        check(fabsf(feet.y - (grazing ? 0.0f : 1.0f)) <= contact_allowance, "Unexpected deck landing height");
        emit(grazing ? "lab-landing-edge-graze" : "lab-landing-edge-supported", start, down, feet, landing,
             last.penetration, "sideContactTicks", (float)side_ticks);
    }
    b3DestroyWorld(world);
}

static bool lab_try_step(b3WorldId world, b3Vec3 feet, b3Vec3 forward, float lift, Support* landing)
{
    const b3Vec3 up = {0, lift, 0};
    b3Vec3 raised = b3Add(feet, up);
    if (cast(world, &lab_prototype_capsule, feet, up, b3_nullShapeId) < 1 ||
        cast(world, &lab_prototype_capsule, raised, forward, b3_nullShapeId) < 1) {
        return false;
    }
    Support support = support_below(world, &lab_prototype_capsule,
        b3Add(b3Add(raised, forward), (b3Vec3){0, contact_allowance, 0}), lift + ground_snap, b3_nullShapeId);
    if (!support.walkable || support.feet.y <= feet.y + contact_allowance || support.feet.y - feet.y > lift + contact_allowance) {
        return false;
    }
    *landing = support;
    return true;
}

static void lab_wall_does_not_step(void)
{
    // EXEC-T12 False auto-step along a wall. Real capsule contacts leave the full
    // tangential displacement and never accept the 0.3 m lift/0.4 m advance.
    const int rates[] = {30, 60, 120};
    const char* names[] = {"lab-wall-no-step-30hz", "lab-wall-no-step-60hz", "lab-wall-no-step-120hz"};
    b3WorldId world = world_new();
    b3ShapeId wall = lab_box(world, (b3Vec3){0.25f, 0, -2}, (b3Vec3){0.6f, 2.4f, 8});
    lab_box(world, (b3Vec3){-3, -0.2f, -2}, (b3Vec3){3, 0, 8});
    const b3Vec3 forward = b3MulSV(0.4f, b3Normalize((b3Vec3){1, 0, 5}));
    for (size_t variant = 0; variant < sizeof(rates) / sizeof(rates[0]); ++variant) {
        const int hz = rates[variant];
        b3Vec3 input = {1.0f / hz, 0, 5.0f / hz};
        b3Vec3 feet = b3Vec3_zero;
        float max_penetration_m = 0;
        int wall_ticks = 0, step_attempts = 0, steps = 0;
        for (int tick = 0; tick < hz; ++tick) {
            float direct = cast(world, &lab_prototype_capsule, feet, input, b3_nullShapeId);
            step_attempts += direct < 1;
            Support raised;
            if (direct < 1 && lab_try_step(world, feet, forward, 0.3f, &raised)) {
                feet = raised.feet;
                ++steps;
            } else {
                Move slide = move(world, &lab_prototype_capsule, feet, input, b3_nullShapeId);
                feet = slide.feet;
                wall_ticks += has_side_contact(&slide.contacts, wall);
                max_penetration_m = b3MaxFloat(max_penetration_m, slide.penetration);
            }
        }
        Support floor = support_below(world, &lab_prototype_capsule, feet, ground_snap, b3_nullShapeId);
        check(step_attempts == hz && steps == 0 && wall_ticks == hz && floor.walkable,
              "Persistent wall slide must test step clearance on each blocked tick and remain grounded without stepping");
        check(fabsf(feet.z - 5) <= 0.01f && fabsf(feet.x) <= contact_allowance &&
              fabsf(feet.y) <= contact_allowance && max_penetration_m <= contact_allowance,
              "Wall contact must preserve tangential travel at every donor tick rate");
        emit(names[variant], b3Vec3_zero, (b3Vec3){1, 0, 5}, feet, floor, max_penetration_m, "wallContactTicks", (float)wall_ticks);
    }
    b3DestroyWorld(world);
}

static void lab_blocked_step_top(void)
{
    // EXEC-T13 Step at a valid height with an unusable top surface. Lift, clear
    // advance and a fully supported landing all have to pass before movement commits.
    const b3Vec3 start = {1.75f, 0, 0};
    const b3Vec3 min = {2, 0, -1}, max = {3, 0.25f, 1};
    const b3Vec3 forward = {0.65f, 0, 0};
    for (int cramped = 0; cramped < 2; ++cramped) {
        b3WorldId world = world_new();
        b3ShapeId floor = lab_box(world, (b3Vec3){-1, -0.2f, -2}, (b3Vec3){6, 0, 2});
        b3ShapeId step = lab_box(world, min, max);
        lab_box(world, (b3Vec3){cramped ? 2.45f : 2.95f, 0.25f, -1}, (b3Vec3){4, 2, 1});
        float direct = cast(world, &lab_prototype_capsule, start, (b3Vec3){0.1f, 0, 0}, b3_nullShapeId);
        check(direct < 1, "Both top-clearance variants must first encounter the same step");
        Support support = support_below(world, &lab_prototype_capsule, start, ground_snap, b3_nullShapeId);
        b3Vec3 end = start;
        Support raised;
        bool accepted = lab_try_step(world, start, forward, 0.25f, &raised) && B3_ID_EQUALS(raised.shape, step) &&
            lab_footprint_fits(raised.feet, lab_prototype_capsule.radius, min, max);
        if (accepted) {
            support = raised;
            end = raised.feet;
        }
        b3ShapeId expected_support = cramped ? floor : step;
        check(accepted == !cramped && support.walkable && B3_ID_EQUALS(support.shape, expected_support),
              "The short top must refuse the same rise that succeeds on a usable top");
        b3Vec3 expected = cramped ? start : (b3Vec3){2.4f, 0.25f, 0};
        Contacts contacts = contacts_at(world, &lab_prototype_capsule, end, b3_nullShapeId);
        float penetration = penetration_at(&contacts);
        check(b3Length(b3Sub(expected, end)) <= contact_allowance && penetration <= contact_allowance,
              "A refused step must be atomic, and accepted steps must land inside tolerance");
        emit(cramped ? "lab-step-top-cramped" : "lab-step-top-clear", start, forward, end, support, penetration,
             "blockedDirectFraction", direct);
        b3DestroyWorld(world);
    }
}

static bool lab_standing_clearance(b3WorldId world, b3Vec3 feet, const b3Capsule* low, const b3Capsule* high)
{
    const b3Vec3 added_centers[] = {low->center2, high->center2};
    const b3ShapeProxy added_volume = {added_centers, 2, high->radius};
    bool blocked = false;
    b3World_OverlapShape(world, b3ToPos(feet), &added_volume, b3DefaultQueryFilter(), record_overlap, &blocked);
    return !blocked;
}

static float lab_runup_distance(float speed, float dt)
{
    float accelerating = b3MinFloat(dt, (3.5f - speed) / 6.0f);
    float next_speed = speed + 6.0f * accelerating;
    return 0.5f * (speed + next_speed) * accelerating + next_speed * (dt - accelerating);
}

static void lab_crouch_before_gap(void)
{
    // GAME-T03 Standing from a crouch at the edge of a gap. On the tick before
    // standing becomes possible, the moving-beam variant extends over the launch pose.
    const float dt = 1.0f / 60.0f, radius = 0.24f, lip = 6.7f;
    const b3Capsule low = {{0, 0.24f, 0}, {0, 0.81f, 0}, 0.24f};
    const b3Capsule high = {{0, 0.24f, 0}, {0, 1.41f, 0}, 0.24f};
    const b3Vec3 launch_min = {6.35f, 0.75f, 2.6f}, launch_max = {9.65f, 1, 7.0f};
    const b3Vec3 target_min = {6.35f, 0.75f, 9.11f}, target_max = {9.65f, 1, 9.89f};
    const b3Vec3 start = {8, 1, 4.94f};
    int control_stand_tick = 0;
    for (int moving_beam = 0; moving_beam < 2; ++moving_beam) {
        b3WorldId world = world_new();
        b3ShapeId launch = lab_box(world, launch_min, launch_max);
        b3ShapeId goal = lab_box(world, target_min, target_max);
        lab_box(world, (b3Vec3){6.2f, 0, 2.2f}, (b3Vec3){9.8f, 0.2f, 13.2f});
        b3ShapeId beam = lab_box(world, (b3Vec3){6.6f, 2.26f, 4.88f}, (b3Vec3){9.4f, 2.57f, 6.2f});
        b3Vec3 feet = start;
        float speed = 0;
        float runup_penetration_m = 0;
        int shifted_tick = 0, stand_tick = 0, launch_tick = 0;
        bool standing_now = false;
        for (int tick = 1; tick <= 90; ++tick) {
            float left = lip - feet.z;
            float travel = b3MinFloat(left, lab_runup_distance(speed, dt));
            Move approach = move(world, standing_now ? &high : &low, feet, (b3Vec3){0, 0, travel}, b3_nullShapeId);
            feet = approach.feet;
            speed = b3MinFloat(3.5f, sqrtf(speed * speed + 12 * travel));
            runup_penetration_m = b3MaxFloat(runup_penetration_m, approach.penetration);
            check(approach.penetration <= contact_allowance && lab_footprint_fits(feet, radius, launch_min, launch_max),
                  "Run-up toward the gap must remain fully supported");
            if (!standing_now) {
                bool clear = lab_standing_clearance(world, feet, &low, &high);
                b3Vec3 next = {feet.x, feet.y, b3MinFloat(lip, feet.z + lab_runup_distance(speed, dt))};
                if (moving_beam && !shifted_tick && !clear && lab_standing_clearance(world, next, &low, &high)) {
                    b3BodyId body = b3Shape_GetBody(beam);
                    b3Body_SetTransform(body, (b3Pos){8, 2.415, 6.33}, b3Quat_identity);
                    shifted_tick = tick;
                    check(!lab_standing_clearance(world, next, &low, &high), "The extended beam must close the stand window on the same tick");
                }
                if (clear) {
                    standing_now = true;
                    stand_tick = tick;
                }
            }
            if (lip - feet.z <= motion_tolerance) {
                launch_tick = tick;
                break;
            }
        }
        const b3Vec3 along = {0, 0, lip - start.z};
        Support launch_contact = support_below(world, standing_now ? &high : &low, feet, ground_snap, b3_nullShapeId);
        bool launch_footprint = launch_contact.walkable && B3_ID_EQUALS(launch_contact.shape, launch) &&
            lab_footprint_fits(feet, radius, launch_min, launch_max);
        check(launch_tick > 0 && fabsf(feet.z - lip) <= motion_tolerance && speed == 3.5f && launch_footprint,
              "Run-up must reach the original lip without losing support");
        const b3Vec3 predicted = b3Add(feet, (b3Vec3){0, 0, speed * 0.8f});
        bool can_takeoff = standing_now && lab_standing_clearance(world, feet, &low, &high) && launch_footprint &&
            lab_footprint_fits(predicted, radius, target_min, target_max);
        check(can_takeoff == !moving_beam, "Takeoff gate must accept the open lip and reject the late beam");
        if (!can_takeoff) {
            check(shifted_tick + 1 == control_stand_tick && !standing_now && !stand_tick &&
                  !lab_standing_clearance(world, feet, &low, &high), "Late beam must prevent takeoff without moving feet off the lip");
            emit("lab-crouch-gap-beam-blocked", start, along, feet, launch_contact, runup_penetration_m, "beamShiftTick", (float)shifted_tick);
        } else {
            check(standing_now && stand_tick > 0 && stand_tick < launch_tick, "The clear beam must permit standing before takeoff");
            control_stand_tick = stand_tick;
            emit("lab-crouch-gap-clear-runup", start, along, feet, launch_contact, runup_penetration_m, "standTick", (float)stand_tick);
            const b3Vec3 takeoff = feet;
            float vertical_speed = 4;
            Support landed = {0};
            Move last = {0};
            for (int tick = 0; tick < 60; ++tick) {
                float vertical_delta = vertical_speed * dt - 5.0f * dt * dt;
                last = move(world, &high, feet, (b3Vec3){0, vertical_delta, speed * dt}, b3_nullShapeId);
                feet = last.feet;
                vertical_speed -= 10.0f * dt;
                check(last.penetration <= contact_allowance, "Run-up jump exceeded contact tolerance");
                Support surface = support_from_contacts(&last.contacts, feet, last.first_fraction);
                if (vertical_delta < 0 && surface.walkable) {
                    landed = surface;
                    break;
                }
            }
            check(landed.walkable && B3_ID_EQUALS(landed.shape, goal) &&
                  lab_footprint_fits(feet, radius, target_min, target_max) && fabsf(feet.z - 9.5f) <= speed * dt + contact_allowance,
                  "The clear run-up must land on the far deck within one tick of the analytical prediction");
            emit("lab-crouch-gap-clear-landing", takeoff, (b3Vec3){0, 4, speed}, feet, landed,
                 last.penetration, "launchSpeedMps", speed);
        }
        b3DestroyWorld(world);
    }
}

static void navigation_lab_geometry_gameplay(void)
{
    lab_landing_edge();
    lab_wall_does_not_step();
    lab_blocked_step_top();
    lab_crouch_before_gap();
}
