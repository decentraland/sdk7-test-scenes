#include <float.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#include <box3d/box3d.h>

enum { max_planes = 32, max_casts = 5 };

static const float contact_allowance = 0.006f;
static const float motion_tolerance = 1e-6f;
static const float walkable_normal_y = 0.70710678f; // 45 degrees, inclusive.
static const float slope_tolerance = 1e-4f;
static const float ground_snap = 0.15f;
static const float step_height = 0.25f;
static const float gravity = 9.81f;
static const float tick_seconds = 1.0f / 60.0f;
static const float jump_speed = 4.0f;
static const float push_impulse = 0.75f;

// Positions are measured at the feet. Standing and crouching share a radius and foot position.
static const b3Capsule standing = {{0, 0.3f, 0}, {0, 1.3f, 0}, 0.3f};
static const b3Capsule crouching = {{0, 0.3f, 0}, {0, 0.6f, 0}, 0.3f};

typedef struct {
    b3CollisionPlane planes[max_planes];
    b3ShapeId shapes[max_planes];
    b3ShapeId ignored;
    int count;
} Contacts;

typedef struct {
    b3Vec3 feet;
    b3Vec3 normal;
    b3ShapeId shape;
    float fraction;
    bool walkable;
} Support;

typedef struct {
    b3Vec3 feet;
    float first_fraction;
    float penetration;
    Contacts contacts;
} Move;

static void check(bool passed, const char* message)
{
    if (!passed) {
        fprintf(stderr, "%s\n", message);
        exit(EXIT_FAILURE);
    }
}

static b3WorldId world_new(void)
{
    b3WorldDef def = b3DefaultWorldDef();
    def.gravity = b3Vec3_zero;
    return b3CreateWorld(&def);
}

static b3BodyId body_new(b3WorldId world, b3BodyType type, b3Vec3 center)
{
    b3BodyDef def = b3DefaultBodyDef();
    def.type = type;
    def.position = b3ToPos(center);
    return b3CreateBody(world, &def);
}

static b3ShapeId box_new(b3WorldId world, b3BodyType type, b3Vec3 center, b3Vec3 half)
{
    b3BoxHull hull = b3MakeBoxHull(half.x, half.y, half.z);
    b3ShapeDef def = b3DefaultShapeDef();
    return b3CreateHullShape(body_new(world, type, center), &def, &hull.base);
}

static b3ShapeId actor_new(b3WorldId world, b3Vec3 feet)
{
    b3ShapeDef def = b3DefaultShapeDef();
    return b3CreateCapsuleShape(body_new(world, b3_kinematicBody, feet), &def, &standing);
}

static bool include_shape(b3ShapeId candidate, void* context)
{
    b3ShapeId ignored = *(const b3ShapeId*)context;
    return !B3_ID_EQUALS(candidate, ignored);
}

static bool collect(b3ShapeId shape, const b3PlaneResult* result, int count, void* context)
{
    Contacts* contacts = context;
    if (include_shape(shape, &contacts->ignored)) {
        for (int i = 0; i < count; ++i) {
            if (b3LengthSquared(result[i].plane.normal) < 0.5f) {
                continue;
            }
            check(contacts->count < max_planes, "Gameplay fixture exceeded contact capacity");
            int index = contacts->count++;
            contacts->shapes[index] = shape;
            contacts->planes[index] = (b3CollisionPlane){
                .plane = result[i].plane, .pushLimit = FLT_MAX, .clipVelocity = true
            };
        }
    }
    return true;
}

static Contacts contacts_at(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet, b3ShapeId ignored)
{
    Contacts contacts = {.ignored = ignored};
    b3World_CollideMover(world, b3ToPos(feet), capsule, b3DefaultQueryFilter(), collect, &contacts);
    return contacts;
}

static float penetration_at(const Contacts* contacts)
{
    float penetration = 0.0f;
    for (int i = 0; i < contacts->count; ++i) {
        penetration = b3MaxFloat(penetration, contacts->planes[i].plane.offset);
    }
    return penetration;
}

static float cast(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet, b3Vec3 delta, b3ShapeId ignored)
{
    return b3World_CastMover(world, b3ToPos(feet), capsule, delta, b3DefaultQueryFilter(), include_shape, &ignored);
}

// Same five-cast slide and depenetration policy as the baseline, with an optional ignored proxy.
static Move move(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet, b3Vec3 remaining, b3ShapeId ignored)
{
    Move result = {.feet = feet, .first_fraction = 1.0f};
    for (int i = 0; i < max_casts; ++i) {
        float fraction = 1.0f;
        if (b3LengthSquared(remaining) > motion_tolerance * motion_tolerance) {
            fraction = cast(world, capsule, result.feet, remaining, ignored);
        }
        if (i == 0) {
            result.first_fraction = fraction;
        }
        result.feet = b3MulAdd(result.feet, fraction, remaining);
        Contacts contacts = contacts_at(world, capsule, result.feet, ignored);
        result.feet = b3Add(result.feet, b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count).delta);
        if (fraction == 1.0f) {
            break;
        }

        b3Vec3 unspent = b3MulSV(1.0f - fraction, remaining);
        contacts = contacts_at(world, capsule, result.feet, ignored);
        b3SolvePlanes(unspent, contacts.planes, contacts.count);
        remaining = b3ClipVector(unspent, contacts.planes, contacts.count);
        if (b3LengthSquared(remaining) <= motion_tolerance * motion_tolerance ||
            (fraction == 0.0f && b3LengthSquared(b3Sub(remaining, unspent)) <= motion_tolerance * motion_tolerance)) {
            break;
        }
    }

    result.contacts = contacts_at(world, capsule, result.feet, ignored);
    result.penetration = penetration_at(&result.contacts);
    return result;
}

static Support support_from_contacts(const Contacts* contacts, b3Vec3 feet, float fraction)
{
    Support support = {.feet = feet, .fraction = fraction};
    for (int i = 0; i < contacts->count; ++i) {
        b3Vec3 candidate = contacts->planes[i].plane.normal;
        if (candidate.y > support.normal.y) {
            support.normal = candidate;
            support.shape = contacts->shapes[i];
        }
    }
    support.walkable = support.normal.y + slope_tolerance >= walkable_normal_y;
    return support;
}

static Support support_below(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet, float distance, b3ShapeId ignored)
{
    b3Vec3 down = {0, -distance, 0};
    float fraction = cast(world, capsule, feet, down, ignored);
    b3Vec3 target = b3MulAdd(feet, fraction, down);
    Contacts contacts = contacts_at(world, capsule, target, ignored);
    Support support = support_from_contacts(&contacts, target, fraction);
    if (support.walkable) {
        // Raw mesh casts can reach up to 10 mm of overlap. Apply the same separation as a normal move.
        support.feet = b3Add(support.feet, b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count).delta);
    }
    return support;
}

static b3Vec3 walk_on_support(b3WorldId world, Support start, b3Vec3 horizontal, Support* end)
{
    b3Vec3 delta = horizontal;
    delta.y = -b3Dot(start.normal, horizontal) / start.normal.y;
    Move walk = move(world, &standing, start.feet, delta, b3_nullShapeId);
    *end = support_below(world, &standing, walk.feet, ground_snap, b3_nullShapeId);
    return end->walkable ? end->feet : walk.feet;
}

static void emit(const char* name, b3Vec3 start, b3Vec3 intent, b3Vec3 feet, Support support,
                 float penetration, const char* metric, float value)
{
    printf("{\"scenario\":\"%s\",\"start\":[%.8g,%.8g,%.8g],\"intent\":[%.8g,%.8g,%.8g],"
           "\"feet\":[%.8g,%.8g,%.8g],\"normal\":[%.8g,%.8g,%.8g],\"grounded\":%s,"
           "\"fraction\":%.8g,\"penetrationM\":%.8g,\"metrics\":{\"%s\":%.8g}}\n",
           name, start.x, start.y, start.z, intent.x, intent.y, intent.z, feet.x, feet.y, feet.z,
           support.normal.x, support.normal.y, support.normal.z, support.walkable ? "true" : "false",
           support.fraction, penetration, metric, value);
}

static void slopes(void)
{
    const float slopes[] = {0.36397023f, 1.0f, 1.428148f}; // tan(20), tan(45), tan(55)
    const char* names[] = {"slope-shallow", "slope-limit", "slope-steep-slide"};
    for (int i = 0; i < 3; ++i) {
        b3WorldId world = world_new();
        float rise = 3.0f * slopes[i];
        b3Vec3 vertices[] = {{-3, -rise, -2}, {-3, -rise, 2}, {3, rise, -2}, {3, rise, 2}};
        int32_t indices[] = {0, 1, 2, 1, 3, 2};
        b3MeshDef mesh_def = {.vertices = vertices, .indices = indices, .vertexCount = 4, .triangleCount = 2, .identifyEdges = true};
        b3MeshData* mesh = b3CreateMesh(&mesh_def, NULL, 0);
        check(mesh != NULL, "Slope mesh is degenerate");
        b3ShapeDef shape_def = b3DefaultShapeDef();
        b3CreateMeshShape(body_new(world, b3_staticBody, b3Vec3_zero), &shape_def, mesh, (b3Vec3){1, 1, 1});

        Support start = support_below(world, &standing, (b3Vec3){0, 2, 0.5f}, 3.0f, b3_nullShapeId);
        check(start.walkable == (i < 2), "Only shallow and inclusive-limit slopes are walkable");
        check(fabsf(start.normal.y - 1.0f / sqrtf(1.0f + slopes[i] * slopes[i])) < 0.001f, "Support must expose the ramp normal");
        if (start.walkable) {
            Support top;
            b3Vec3 uphill = {0.7f, 0, 0};
            b3Vec3 raised = walk_on_support(world, start, uphill, &top);
            check(top.walkable && raised.x > 0.65f && raised.y > start.feet.y + 0.2f, "Uphill walk must stay grounded and gain elevation");
            Contacts contacts = contacts_at(world, &standing, raised, b3_nullShapeId);
            check(penetration_at(&contacts) <= contact_allowance, "Uphill walk exceeded contact allowance");
            emit(names[i], start.feet, uphill, raised, top, penetration_at(&contacts), "elevationChangeM", raised.y - start.feet.y);

            Support bottom;
            b3Vec3 downhill = {-0.7f, 0, 0};
            b3Vec3 lowered = walk_on_support(world, top, downhill, &bottom);
            check(bottom.walkable && b3Length(b3Sub(lowered, start.feet)) < 0.015f, "Downhill walk must return without falling or drifting");
            contacts = contacts_at(world, &standing, lowered, b3_nullShapeId);
            check(penetration_at(&contacts) <= contact_allowance, "Downhill walk exceeded contact allowance");
            emit(i == 0 ? "slope-shallow-descent" : "slope-limit-descent", raised, downhill, lowered,
                 bottom, penetration_at(&contacts), "elevationChangeM", lowered.y - raised.y);
        } else {
            b3Vec3 drop = {0, -0.5f, 0};
            Move slide = move(world, &standing, start.feet, drop, b3_nullShapeId);
            check(slide.feet.x < -0.1f && slide.feet.y < start.feet.y - 0.1f, "Gravity on a steep slope must slide downhill");
            check(slide.penetration <= contact_allowance, "Steep downhill slide penetrated the ramp");
            emit(names[i], start.feet, drop, slide.feet, start, slide.penetration, "firstCastFraction", slide.first_fraction);
        }

        b3DestroyWorld(world);
        b3DestroyMesh(mesh);
    }
}

static void snap_down(void)
{
    b3WorldId world = world_new();
    box_new(world, b3_staticBody, (b3Vec3){0, -0.5f, 0}, (b3Vec3){4, 0.5f, 2});
    b3Vec3 near_floor = {0, 0.1f, 0};
    Support snap = support_below(world, &standing, near_floor, ground_snap, b3_nullShapeId);
    Support airborne = support_below(world, &standing, (b3Vec3){0, 0.3f, 0}, ground_snap, b3_nullShapeId);
    check(snap.walkable && fabsf(snap.feet.y) <= contact_allowance, "Snap must close a 10 cm support gap");
    check(!airborne.walkable, "Snap must leave a 30 cm support gap airborne");
    Contacts contacts = contacts_at(world, &standing, snap.feet, b3_nullShapeId);
    emit("snap-to-ground", near_floor, (b3Vec3){0, -ground_snap, 0}, snap.feet,
         snap, penetration_at(&contacts), "outOfRangeFraction", airborne.fraction);
    b3DestroyWorld(world);
}

static b3Vec3 step_up(b3WorldId world, b3Vec3 start, b3Vec3 forward, float direct_fraction)
{
    // At a step, test just the direct horizontal advance before using the explicit three casts.
    // This prevents a capsule from rolling up a rounded edge independently of the step rules.
    if (direct_fraction >= 1.0f) {
        return b3Add(start, forward);
    }
    float stop_fraction = b3MaxFloat(0.0f, direct_fraction - 2.0f * contact_allowance / b3Length(forward));
    b3Vec3 stopped = b3MulAdd(start, stop_fraction, forward);
    b3Vec3 up = {0, step_height, 0};
    if (cast(world, &standing, start, up, b3_nullShapeId) < 1.0f) {
        return stopped;
    }
    b3Vec3 raised = b3Add(start, up);
    if (cast(world, &standing, raised, forward, b3_nullShapeId) < 1.0f) {
        return stopped;
    }
    Support landing = support_below(world, &standing, b3Add(raised, forward), step_height + ground_snap, b3_nullShapeId);
    if (landing.walkable && landing.feet.y > start.y && landing.feet.y - start.y <= step_height + contact_allowance) {
        return landing.feet;
    }
    return stopped;
}

static void steps(void)
{
    const char* names[] = {"step-allowed", "step-too-tall", "step-head-clearance"};
    for (int i = 0; i < 3; ++i) {
        b3WorldId world = world_new();
        float height = i == 1 ? 0.4f : 0.2f;
        box_new(world, b3_staticBody, (b3Vec3){0, -0.5f, 0}, (b3Vec3){4, 0.5f, 2});
        box_new(world, b3_staticBody, (b3Vec3){1.5f, height * 0.5f, 0}, (b3Vec3){0.5f, height * 0.5f, 1});
        if (i == 2) {
            box_new(world, b3_staticBody, (b3Vec3){0.5f, 1.85f, 0}, (b3Vec3){1.5f, 0.1f, 1});
        }
        b3Vec3 start = {0.4f, 0, 0};
        b3Vec3 forward = {1, 0, 0};
        float direct = cast(world, &standing, start, forward, b3_nullShapeId);
        check(direct < 1.0f, "Control move must encounter the step edge");
        b3Vec3 end = step_up(world, start, forward, direct);
        Support support = support_below(world, &standing, b3Add(end, (b3Vec3){0, 0.01f, 0}), ground_snap, b3_nullShapeId);
        Contacts contacts = contacts_at(world, &standing, end, b3_nullShapeId);
        emit(names[i], start, forward, end, support, penetration_at(&contacts), "directCastFraction", direct);
        check(penetration_at(&contacts) <= contact_allowance, "Step policy produced excess penetration");
        if (i == 0) {
            check(end.x > 1.35f && fabsf(end.y - height) < 0.015f && support.walkable, "Low step must reach the top and stay grounded");
        } else {
            check(end.x < 0.85f && end.y < 0.07f && support.walkable, "Oversize step or low ceiling must stop ascent");
        }
        b3DestroyWorld(world);
    }
}

typedef struct {
    b3Vec3 feet;
    float velocity_y;
    bool grounded;
} VerticalMotion;

static Move vertical_tick(b3WorldId world, VerticalMotion* motion)
{
    const float fall_acceleration = -gravity;
    float dy = motion->velocity_y * tick_seconds + 0.5f * fall_acceleration * tick_seconds * tick_seconds;
    motion->velocity_y += fall_acceleration * tick_seconds;
    Move result = move(world, &standing, motion->feet, (b3Vec3){0, dy, 0}, b3_nullShapeId);
    motion->feet = result.feet;
    if (result.first_fraction < 1.0f) {
        // A ceiling ends ascent. A downward collision lands only on a walkable surface.
        Support below = support_below(world, &standing, result.feet, ground_snap, b3_nullShapeId);
        motion->grounded = dy < 0 && below.walkable;
        if (dy > 0 || motion->grounded) {
            motion->velocity_y = 0;
        }
    }
    return result;
}

static void fall_off_edge(void)
{
    b3WorldId world = world_new();
    box_new(world, b3_staticBody, (b3Vec3){0, -0.25f, 0}, (b3Vec3){1, 0.25f, 2});
    box_new(world, b3_staticBody, (b3Vec3){0, -1.25f, 0}, (b3Vec3){4, 0.25f, 2});
    b3Vec3 start = {0.6f, 0, 0};
    b3Vec3 horizontal = {1, 0, 0};
    check(support_below(world, &standing, start, ground_snap, b3_nullShapeId).walkable, "Edge control must start grounded");
    Move walk = move(world, &standing, start, horizontal, b3_nullShapeId);
    VerticalMotion fall = {.feet = walk.feet};
    Support over_edge = support_below(world, &standing, walk.feet, ground_snap, b3_nullShapeId);
    check(walk.feet.x > 1.5f && !over_edge.walkable, "Stepping off the edge must lose support within one tick");
    emit("fall-off-edge-support-loss", start, horizontal, walk.feet, over_edge, walk.penetration, "firstCastFraction", walk.first_fraction);
    int ticks = 0;
    Move last = {0};
    for (; ticks < 60 && !fall.grounded; ++ticks) {
        last = vertical_tick(world, &fall);
    }
    Support landed = support_below(world, &standing, fall.feet, ground_snap, b3_nullShapeId);
    check(fall.grounded && fall.velocity_y == 0 && fabsf(fall.feet.y + 1.0f) <= contact_allowance,
          "A one metre drop must end grounded on the lower floor");
    check(ticks >= 26 && ticks <= 29 && last.penetration <= contact_allowance, "Fall time or final penetration exceeds tolerance");
    emit("fall-off-edge-landing", walk.feet, (b3Vec3){0, -1, 0}, fall.feet, landed, last.penetration, "ticksUntilLanding", (float)ticks);
    b3DestroyWorld(world);
}

static void jump(void)
{
    for (int i = 0; i < 2; ++i) {
        b3WorldId world = world_new();
        box_new(world, b3_staticBody, (b3Vec3){0, -0.25f, 0}, (b3Vec3){2, 0.25f, 2});
        if (i == 1) {
            box_new(world, b3_staticBody, (b3Vec3){0, 1.95f, 0}, (b3Vec3){2, 0.15f, 2});
        }
        VerticalMotion airborne = {.velocity_y = jump_speed};
        Move highest = {0};
        b3Vec3 ceiling_normal = b3Vec3_zero;
        Move landed = {0};
        int ticks = 0;
        for (; ticks < 75 && !airborne.grounded; ++ticks) {
            landed = vertical_tick(world, &airborne);
            if (airborne.feet.y > highest.feet.y) {
                highest = landed;
            }
            for (int j = 0; j < landed.contacts.count; ++j) {
                b3Vec3 normal = landed.contacts.planes[j].plane.normal;
                if (normal.y < ceiling_normal.y) {
                    ceiling_normal = normal;
                }
            }
            check(landed.penetration <= contact_allowance, "Jump must respect ceiling and floor contact tolerance");
        }
        check(airborne.grounded && fabsf(airborne.feet.y) <= contact_allowance, "Jump must land back on the floor");
        if (i == 1) {
            check(highest.feet.y > 0.17f && highest.feet.y < 0.22f && ceiling_normal.y < -0.99f,
                  "Low ceiling must end ascent at an upward hit and allow subsequent landing");
        } else {
            const float apex = jump_speed * jump_speed / (2.0f * gravity);
            check(fabsf(highest.feet.y - apex) < 0.01f && ceiling_normal.y == 0.0f, "Clear jump must reach the analytical apex");
        }
        b3Vec3 intent = {0, jump_speed, 0};
        Support hit = {.normal = ceiling_normal, .fraction = highest.first_fraction};
        emit(i ? "jump-ceiling-contact" : "jump-clear-apex", b3Vec3_zero, intent, highest.feet, hit,
             highest.penetration, "ticksUntilLanding", (float)ticks);
        Support support = support_below(world, &standing, airborne.feet, ground_snap, b3_nullShapeId);
        emit(i ? "jump-ceiling-landing" : "jump-clear-landing", highest.feet, b3Vec3_zero, airborne.feet,
             support, landed.penetration, "landingVelocityMps", airborne.velocity_y);
        b3DestroyWorld(world);
    }
}

static bool has_side_contact(const Contacts* contacts, b3ShapeId wall)
{
    for (int i = 0; i < contacts->count; ++i) {
        b3Vec3 normal = contacts->planes[i].plane.normal;
        if (B3_ID_EQUALS(contacts->shapes[i], wall) && normal.x < -0.8f && fabsf(normal.y) < walkable_normal_y) {
            return true;
        }
    }
    return false;
}

static void jump_along_wall(void)
{
    // Ground Navigation Lab EXEC-T10 False floor contact while jumping alongside a wall.
    // Use its capsule, boxes, 30 Hz launch and run-up. Box3D resolves the rounded top edge.
    const b3Capsule capsule = {{0, 0.25f, 0}, {0, 1.55f, 0}, 0.25f};
    const float dt = 1.0f / 30.0f;
    const float launch_speed = 4.905f;
    const float expected_apex = launch_speed * launch_speed / (2 * gravity);
    float control_apex = 0;
    for (int side_wall = 0; side_wall < 2; ++side_wall) {
        b3WorldId world = world_new();
        b3ShapeId floor = box_new(world, b3_staticBody, (b3Vec3){0, -0.1f, 2.5f}, (b3Vec3){3, 0.1f, 5.5f});
        b3ShapeId wall = b3_nullShapeId;
        if (side_wall) {
            wall = box_new(world, b3_staticBody, (b3Vec3){0.325f, 0.7f, 1.1f}, (b3Vec3){0.075f, 0.7f, 1.7f});
        }
        const float target_x = side_wall ? 0.01f : 0;
        b3Vec3 feet = {0, 0, -0.6f};
        bool run_up_hit = false;
        for (int tick = 0; tick < 6; ++tick) {
            Move run_up = move(world, &capsule, feet, (b3Vec3){target_x - feet.x, 0, 0.1f}, b3_nullShapeId);
            run_up_hit |= has_side_contact(&run_up.contacts, wall);
            feet = run_up.feet;
        }
        Support launch = support_below(world, &capsule, feet, ground_snap, b3_nullShapeId);
        check(launch.walkable && B3_ID_EQUALS(launch.shape, floor) && run_up_hit == (side_wall != 0),
              "Wall jump must launch from the floor after the intended run-up contact");

        b3Vec3 start = feet;
        float velocity = launch_speed;
        bool grounded = false;
        bool side_contact = false;
        int ascent_contacts = 0;
        int retriggers = 0;
        int landings = 0;
        int landing_tick = 0;
        Move highest = {.feet = start};
        Move landed = {0};
        Support landing = {0};
        for (int tick = 0; tick < 35; ++tick) {
            if (tick == 1) {
                check(side_contact == (side_wall != 0), "The airborne jump request must follow the actual side contact");
                if (grounded) {
                    velocity = launch_speed;
                    ++retriggers;
                }
            }
            const float dy = velocity * dt - 0.5f * gravity * dt * dt;
            velocity -= gravity * dt;
            Move step = move(world, &capsule, feet, (b3Vec3){target_x - feet.x, dy, 0.1f}, b3_nullShapeId);
            feet = step.feet;
            side_contact = has_side_contact(&step.contacts, wall);
            Support support = support_from_contacts(&step.contacts, feet, step.first_fraction);
            if (dy > 0 && side_contact) {
                check(!support.walkable, "Ascent side contact must not classify as walkable support");
                ++ascent_contacts;
            }
            if (feet.y > highest.feet.y) {
                highest = step;
            }
            bool was_grounded = grounded;
            grounded = dy < 0 && support.walkable;
            if (grounded) {
                velocity = 0;
                if (!was_grounded) {
                    ++landings;
                    landing_tick = tick + 1;
                    landing = support;
                    landed = step;
                    check(B3_ID_EQUALS(landing.shape, floor), "Lateral contact must not count as a landing");
                }
            }
            check(step.penetration <= contact_allowance, "Wall jump exceeded the contact tolerance");
        }
        check(landings == 1 && grounded && retriggers == 0 && (ascent_contacts > 0) == (side_wall != 0),
              "Wall jump must reject the airborne impulse and produce one real landing");
        check(fabsf(highest.feet.y - start.y - expected_apex) <= contact_allowance &&
              landing_tick >= 29 && landing_tick <= 31 && fabsf(landed.feet.y) <= contact_allowance &&
              fabsf(landed.feet.z - start.z - 0.1f * landing_tick) < 0.001f,
              "Wall jump lost ballistics, tangential travel or contact allowance");
        if (side_wall) {
            check(fabsf(highest.feet.y - control_apex) <= contact_allowance, "Wall jump apex diverged from the clear control");
        } else {
            control_apex = highest.feet.y;
        }
        Support airborne = {.fraction = highest.first_fraction};
        emit(side_wall ? "jump-along-wall-apex" : "jump-along-wall-clear-control", start, (b3Vec3){0, launch_speed, 3},
             highest.feet, airborne, highest.penetration, "ascentSideContactTicks", (float)ascent_contacts);
        emit(side_wall ? "jump-along-wall-floor-landing" : "jump-along-wall-clear-landing", start, (b3Vec3){0, 0, 3},
             landed.feet, landing, landed.penetration, "airborneImpulsesAccepted", (float)retriggers);
        b3DestroyWorld(world);
    }
}

static bool fits(b3WorldId world, const b3Capsule* capsule, b3Vec3 feet)
{
    Contacts contacts = contacts_at(world, capsule, feet, b3_nullShapeId);
    return penetration_at(&contacts) <= contact_allowance;
}

static bool record_overlap(b3ShapeId shape, void* context)
{
    (void)shape;
    *(bool*)context = true;
    return false;
}

static bool can_stand(b3WorldId world, b3Vec3 feet)
{
    // Both capsules share the lower hemisphere. Test the volume swept by the top hemisphere
    // during the resize, without querying the floor again or relying on a depenetration normal.
    b3Vec3 new_volume[] = {crouching.center2, standing.center2};
    b3ShapeProxy proxy = {.points = new_volume, .count = 2, .radius = standing.radius};
    bool blocked = false;
    b3World_OverlapShape(world, b3ToPos(feet), &proxy, b3DefaultQueryFilter(), record_overlap, &blocked);
    return !blocked;
}

static void crouch_and_stand(void)
{
    b3WorldId world = world_new();
    box_new(world, b3_staticBody, (b3Vec3){0, -0.25f, 0}, (b3Vec3){4, 0.25f, 2});
    box_new(world, b3_staticBody, (b3Vec3){0, 1.15f, 0}, (b3Vec3){0.6f, 0.15f, 2});
    b3Vec3 start = {-1.3f, 0, 0};
    b3Vec3 walk = {1.3f, 0, 0};
    check(fits(world, &standing, start) && fits(world, &crouching, start), "Crouch must share the standing foot anchor");
    Move stand_blocked = move(world, &standing, start, walk, b3_nullShapeId);
    Move under = move(world, &crouching, start, walk, b3_nullShapeId);
    check(stand_blocked.first_fraction < 0.5f && under.first_fraction == 1.0f, "Only crouched capsule may enter the tunnel");
    bool resize_under = can_stand(world, under.feet);
    check(!resize_under && fits(world, &crouching, under.feet), "Stand request must be rejected under the tunnel ceiling");
    Support under_support = support_below(world, &crouching, under.feet, ground_snap, b3_nullShapeId);
    emit("crouch-under-ceiling", start, walk, under.feet, under_support, under.penetration, "standClearance", resize_under);
    Move clear = move(world, &crouching, under.feet, walk, b3_nullShapeId);
    Support standing_support = support_below(world, &standing, clear.feet, ground_snap, b3_nullShapeId);
    check(can_stand(world, clear.feet) && standing_support.walkable && fabsf(clear.feet.y - start.y) <= contact_allowance,
          "Standing must succeed outside the tunnel without moving the feet");
    emit("stand-when-clear", under.feet, walk, clear.feet, standing_support, clear.penetration, "standClearance", 1);
    b3DestroyWorld(world);
}

static Move carry(b3WorldId world, const b3Capsule* capsule, b3ShapeId platform, b3Vec3 feet, b3WorldTransform next)
{
    b3BodyId body = b3Shape_GetBody(platform);
    b3Vec3 anchor = b3Body_GetLocalPoint(body, b3ToPos(feet));
    b3Vec3 target = b3ToVec3(b3TransformWorldPoint(next, anchor));
    Move result = move(world, capsule, feet, b3Sub(target, feet), platform);
    if (b3Length(b3Sub(target, result.feet)) > contact_allowance) {
        // The platform driver rejects the whole transform when its rider is blocked.
        result.feet = feet;
        result.contacts = contacts_at(world, capsule, feet, b3_nullShapeId);
        result.penetration = penetration_at(&result.contacts);
        return result;
    }
    b3Body_SetTransform(body, next.p, next.q);
    result.contacts = contacts_at(world, capsule, result.feet, b3_nullShapeId);
    result.penetration = penetration_at(&result.contacts);
    return result;
}

static void platform_motion(void)
{
    b3WorldId world = world_new();
    b3ShapeId platform = box_new(world, b3_kinematicBody, (b3Vec3){0, -0.25f, 0}, (b3Vec3){2, 0.25f, 2});
    b3BodyId body = b3Shape_GetBody(platform);
    b3Vec3 start = {0.6f, 0, 0};
    const b3Vec3 lift_up = {0, 0.8f, 0};
    const b3Vec3 lift_down = {0, -0.4f, 0};
    const b3Vec3 horizontal = {1.2f, 0, 0.3f};
    const b3Vec3 deltas[] = {lift_up, lift_down, horizontal};
    const char* names[] = {"platform-lift-up", "platform-lift-down", "platform-horizontal"};
    for (int i = 0; i < 3; ++i) {
        b3WorldTransform next = b3Body_GetTransform(body);
        next.p = b3OffsetPos(next.p, deltas[i]);
        b3Vec3 expected = b3Add(start, deltas[i]);
        Move moved = carry(world, &standing, platform, start, next);
        Support support = support_below(world, &standing, moved.feet, ground_snap, b3_nullShapeId);
        check(support.walkable && B3_ID_EQUALS(support.shape, platform), "Moving platform must retain the rider's support");
        check(b3Length(b3Sub(moved.feet, expected)) < 0.008f && moved.penetration <= contact_allowance,
              "Rider must keep the original contact anchor in platform-local space");
        emit(names[i], start, b3Sub(expected, start), moved.feet, support, moved.penetration, "firstCastFraction", moved.first_fraction);
        start = moved.feet;
    }

    b3Vec3 rotation_start = start;
    for (int tick = 1; tick <= 6; ++tick) {
        // Sweep each 15 degree interval independently to follow the platform's changing frame.
        b3WorldTransform next = b3Body_GetTransform(body);
        next.q = b3MakeQuatFromAxisAngle(b3Vec3_axisY, tick * 0.261799388f);
        Move moved = carry(world, &standing, platform, start, next);
        Support support = support_below(world, &standing, moved.feet, ground_snap, b3_nullShapeId);
        check(moved.first_fraction == 1.0f && moved.penetration <= contact_allowance &&
              support.walkable && B3_ID_EQUALS(support.shape, platform), "Rotating platform must retain support through each interval");
        start = moved.feet;
    }
    b3Vec3 rotated = {1.2f, 0.4f, -0.3f};
    check(b3Length(b3Sub(start, rotated)) < 0.008f, "Quarter-turn must preserve the platform-local contact anchor");
    Contacts rotation_contacts = contacts_at(world, &standing, start, b3_nullShapeId);
    Support rotation_support = support_below(world, &standing, start, ground_snap, b3_nullShapeId);
    emit("platform-rotation", rotation_start, b3Sub(rotated, rotation_start), start, rotation_support,
         penetration_at(&rotation_contacts), "rotationDegrees", 90);

    b3Vec3 walk = {0.5f, 0, 0};
    Move walked = move(world, &standing, start, walk, b3_nullShapeId);
    Support walked_support = support_below(world, &standing, walked.feet, ground_snap, b3_nullShapeId);
    check(b3Length(b3Sub(walked.feet, b3Add(rotated, walk))) < 0.008f && walked.penetration <= contact_allowance &&
          walked_support.walkable && B3_ID_EQUALS(walked_support.shape, platform),
          "Apply the rider's own movement after carrying the anchor");
    emit("platform-relative-walk", start, walk, walked.feet, walked_support, walked.penetration, "firstCastFraction", walked.first_fraction);
    b3DestroyWorld(world);
}

static void platform_transfer_and_loss(void)
{
    b3WorldId world = world_new();
    b3ShapeId first = box_new(world, b3_kinematicBody, (b3Vec3){-1.05f, -0.25f, 0}, (b3Vec3){1, 0.25f, 1});
    b3ShapeId next = box_new(world, b3_kinematicBody, (b3Vec3){1.05f, -0.25f, 0}, (b3Vec3){1, 0.25f, 1});
    b3Vec3 start = {-0.6f, 0, 0};
    b3Vec3 across = {1.2f, 0, 0};
    Support initial = support_below(world, &standing, start, ground_snap, b3_nullShapeId);
    check(initial.walkable && B3_ID_EQUALS(initial.shape, first), "Transfer must start on the first platform");
    Move moved = move(world, &standing, start, across, b3_nullShapeId);
    Support transferred = support_below(world, &standing, moved.feet, ground_snap, b3_nullShapeId);
    check(transferred.walkable && B3_ID_EQUALS(transferred.shape, next) && moved.penetration <= contact_allowance,
          "Crossing the seam must switch the platform support");
    emit("platform-transfer", start, across, moved.feet, transferred, moved.penetration, "firstCastFraction", moved.first_fraction);

    b3DestroyBody(b3Shape_GetBody(next));
    Support removed = support_below(world, &standing, moved.feet, ground_snap, b3_nullShapeId);
    VerticalMotion fall = {.feet = moved.feet};
    Move falling = vertical_tick(world, &fall);
    check(!b3Shape_IsValid(next) && !removed.walkable && !fall.grounded && fall.feet.y < moved.feet.y,
          "Removing support must invalidate it and start falling on the same tick");
    emit("platform-support-deleted", moved.feet, b3Vec3_zero, fall.feet, removed, falling.penetration, "fallVelocityMps", fall.velocity_y);
    b3DestroyWorld(world);
}

static void platform_ceiling(void)
{
    b3WorldId world = world_new();
    b3Vec3 origin = {0, -0.25f, 0};
    b3ShapeId platform = box_new(world, b3_kinematicBody, origin, (b3Vec3){2, 0.25f, 2});
    box_new(world, b3_staticBody, (b3Vec3){0, 1.95f, 0}, (b3Vec3){2, 0.15f, 2});
    b3Vec3 feet = {0, 0.005f, 0};
    b3WorldTransform next = {b3ToPos((b3Vec3){0, 0.25f, 0}), b3Quat_identity};
    Move stopped = carry(world, &standing, platform, feet, next);
    Support support = support_below(world, &standing, stopped.feet, ground_snap, b3_nullShapeId);
    b3Vec3 actual_position = b3ToVec3(b3Body_GetPosition(b3Shape_GetBody(platform)));
    check(stopped.first_fraction < 0.5f && b3LengthSquared(b3Sub(stopped.feet, feet)) == 0.0f &&
          b3LengthSquared(b3Sub(actual_position, origin)) == 0.0f,
          "Ceiling must stop both rider and platform before crush");
    check(stopped.penetration <= contact_allowance && support.walkable && B3_ID_EQUALS(support.shape, platform),
          "Crush cancellation must leave rider supported and clear");
    emit("platform-ceiling-crush-rejected", feet, (b3Vec3){0, 0.5f, 0}, stopped.feet,
         support, stopped.penetration, "blockedCastFraction", stopped.first_fraction);
    b3DestroyWorld(world);
}

static void npc_pair(void)
{
    b3WorldId world = world_new();
    b3Vec3 start_a = {-1.0f, 0, 0};
    b3Vec3 start_b = {1.0f, 0, 0};
    b3ShapeId actors[] = {actor_new(world, start_a), actor_new(world, start_b)};
    b3Vec3 inputs[] = {{1.8f, 0, 0}, {-1.8f, 0, 0}};
    b3Vec3 starts[] = {start_a, start_b};
    Move result[2];
    for (int i = 0; i < 2; ++i) {
        // The authority applies input in stable actor order and updates each collision proxy before the next.
        result[i] = move(world, &standing, starts[i], inputs[i], actors[i]);
        b3Body_SetTransform(b3Shape_GetBody(actors[i]), b3ToPos(result[i].feet), b3Quat_identity);
    }
    float gap = result[1].feet.x - result[0].feet.x;
    check(result[0].first_fraction < 1.0f && result[1].first_fraction < 0.02f && gap >= 0.6f - contact_allowance,
          "Stable NPC order must stop both capsules without swapping or intersecting");
    const char* names[] = {"npc-pair-first", "npc-pair-second"};
    for (int i = 0; i < 2; ++i) {
        check(result[i].penetration <= contact_allowance, "NPC contacts exceeded allowed penetration");
        check(result[i].contacts.count == 1 && B3_ID_EQUALS(result[i].contacts.shapes[0], actors[1 - i]),
              "Each NPC must contact the other actor's proxy");
        Support impact = {.normal = result[i].contacts.planes[0].plane.normal, .fraction = result[i].first_fraction};
        emit(names[i], starts[i], inputs[i], result[i].feet, impact, result[i].penetration, "gapM", gap);
    }
    b3DestroyWorld(world);
}

static void pushable_box(void)
{
    b3WorldId world = world_new();
    b3Vec3 box_start = {1.5f, 0.8f, 0};
    b3ShapeId shape = box_new(world, b3_dynamicBody, box_start, (b3Vec3){0.25f, 0.4f, 0.4f});
    b3BodyId box = b3Shape_GetBody(shape);
    b3Vec3 walk = {1.4f, 0, 0};
    Move contact = move(world, &standing, b3Vec3_zero, walk, b3_nullShapeId);
    check(contact.first_fraction < 1.0f && b3LengthSquared(b3Body_GetLinearVelocity(box)) == 0.0f,
          "A geometric NPC query alone must impart no impulse");
    b3Vec3 normal = b3Vec3_zero;
    for (int i = 0; i < contact.contacts.count; ++i) {
        if (B3_ID_EQUALS(contact.contacts.shapes[i], shape) && b3Dot(contact.contacts.planes[i].plane.normal, walk) < 0) {
            normal = contact.contacts.planes[i].plane.normal;
            break;
        }
    }
    check(normal.x < -0.99f, "NPC must hit the pushable face before explicit impulse");
    b3Body_ApplyLinearImpulseToCenter(box, b3MulSV(-push_impulse, normal), true);
    float speed = b3Body_GetLinearVelocity(box).x;
    check(fabsf(speed * b3Body_GetMass(box) - push_impulse) < 0.002f, "Box must receive exactly the specified linear impulse");
    b3World_Step(world, tick_seconds, 4);
    b3Vec3 box_end = b3ToVec3(b3Body_GetPosition(box));
    float advance = box_end.x - box_start.x;
    check(advance > 0.0f && fabsf(advance - speed * tick_seconds) < 1e-5f && contact.penetration <= contact_allowance,
          "The physics step must advance the box away from the NPC");
    emit("pushable-box-npc", b3Vec3_zero, walk, contact.feet, (Support){.normal = normal, .fraction = contact.first_fraction},
         contact.penetration, "boxSpeedMps", speed);
    emit("pushable-box-body", box_start, b3MulSV(-push_impulse, normal), box_end, (Support){0}, 0, "boxSpeedMps", speed);
    b3DestroyWorld(world);
}

static void rapid_crossing(void)
{
    b3WorldId world = world_new();
    b3Vec3 body_start = {0, 0.8f, -1.5f};
    b3Vec3 body_delta = {0, 0, 3.0f};
    b3ShapeId box = box_new(world, b3_dynamicBody, body_start, (b3Vec3){0.15f, 0.6f, 0.15f});
    b3BodyId body = b3Shape_GetBody(box);
    b3Vec3 npc_start = {-1.5f, 0, 0};
    b3Vec3 npc_delta = {3, 0, 0};
    float blocked_at_start = cast(world, &standing, npc_start, npc_delta, b3_nullShapeId);
    b3Body_SetTransform(body, b3ToPos(b3Add(body_start, body_delta)), b3Quat_identity);
    float blocked_at_end = cast(world, &standing, npc_start, npc_delta, b3_nullShapeId);
    check(blocked_at_start == 1.0f && blocked_at_end == 1.0f, "Endpoint-only control should miss the crossing collider");

    // For this prescribed linear motion the paired trajectories reduce to one relative sweep.
    // At first contact the driver ends this tick's motion for both. It applies no contact impulse.
    b3Body_SetTransform(body, b3ToPos(body_start), b3Quat_identity);
    float hit = cast(world, &standing, npc_start, b3Sub(npc_delta, body_delta), b3_nullShapeId);
    b3Vec3 npc_end = b3MulAdd(npc_start, hit, npc_delta);
    b3Body_SetLinearVelocity(body, b3MulSV(1.0f / tick_seconds, body_delta));
    b3World_Step(world, hit * tick_seconds, 4);
    b3Vec3 body_end = b3ToVec3(b3Body_GetPosition(body));
    b3Body_SetLinearVelocity(body, b3Vec3_zero);
    Contacts contacts = contacts_at(world, &standing, npc_end, b3_nullShapeId);
    check(hit > 0.32f && hit < 0.46f && contacts.count > 0 && penetration_at(&contacts) <= contact_allowance,
          "Relative sweep must catch the fast intersection before the two trajectories cross");
    check(b3Length(b3Sub(body_end, b3MulAdd(body_start, hit, body_delta))) < 0.001f,
          "The dynamic box must advance to the same contact time");
    b3Vec3 hit_normal = contacts.planes[0].plane.normal;
    emit("rapid-crossing-npc", npc_start, npc_delta, npc_end, (Support){.normal = hit_normal, .fraction = hit},
         penetration_at(&contacts), "castAgainstEndPoseFraction", blocked_at_end);
    emit("rapid-crossing-body", body_start, body_delta, body_end, (Support){.fraction = hit}, 0,
         "castAgainstStartPoseFraction", blocked_at_start);
    b3DestroyWorld(world);
}

static void platform_and_actor(void)
{
    b3WorldId world = world_new();
    b3Vec3 platform_start = {0, -0.25f, 0};
    b3ShapeId platform = box_new(world, b3_kinematicBody, platform_start, (b3Vec3){2, 0.25f, 2});
    b3Vec3 rider_start = {0, 0, 0};
    b3Vec3 other_start = {1.3f, 0, 0};
    b3ShapeId other = actor_new(world, other_start);
    b3BodyId other_body = b3Shape_GetBody(other);
    b3Vec3 intended_platform = {1.2f, 0, 0};
    b3WorldTransform moved = {b3ToPos(b3Add(platform_start, intended_platform)), b3Quat_identity};
    Move reject = carry(world, &standing, platform, rider_start, moved);
    check(reject.first_fraction < 0.65f && reject.feet.x == rider_start.x &&
          b3ToVec3(b3Body_GetPosition(b3Shape_GetBody(platform))).x == platform_start.x,
          "The platform update must stop when carrying the rider would hit another actor");
    Support blocked_support = support_below(world, &standing, reject.feet, ground_snap, b3_nullShapeId);
    check(blocked_support.walkable && B3_ID_EQUALS(blocked_support.shape, platform), "Blocked rider must retain support");
    emit("platform-other-actor-blocked", rider_start, intended_platform, reject.feet, blocked_support,
         reject.penetration, "blockedCastFraction", reject.first_fraction);

    b3Vec3 other_intent = {0, 0, 1.0f};
    Move other_move = move(world, &standing, other_start, other_intent, other);
    b3Body_SetTransform(other_body, b3ToPos(other_move.feet), b3Quat_identity);
    Move retry = carry(world, &standing, platform, reject.feet, moved);
    Support support = support_below(world, &standing, retry.feet, ground_snap, b3_nullShapeId);
    check(other_move.first_fraction == 1.0f && retry.first_fraction == 1.0f && fabsf(retry.feet.x - 1.2f) < 0.008f &&
          support.walkable && B3_ID_EQUALS(support.shape, platform),
          "After the actor clears the route, platform carry must succeed on the same tick");
    check(retry.penetration <= contact_allowance, "Successful retry must not overlap the other actor");
    emit("platform-other-actor-cleared", reject.feet, intended_platform, retry.feet, support, retry.penetration,
         "firstCastFraction", retry.first_fraction);
    b3DestroyWorld(world);
}

#include "box3d-lab-dynamics-gameplay.inc"
#include "box3d-lab-geometry-gameplay.inc"

int main(void)
{
    printf("{\"policy\":{\"maxCasts\":%d,\"contactAllowanceM\":%.8g,\"maxSlopeDegrees\":45,\"groundSnapM\":%.8g,"
           "\"maxStepM\":%.8g,\"gravityMpsSquared\":%.8g,\"tickSeconds\":%.8g,\"jumpSpeedMps\":%.8g,\"pushImpulseNs\":%.8g}}\n",
           max_casts, contact_allowance, ground_snap, step_height, gravity, tick_seconds, jump_speed, push_impulse);
    slopes();
    snap_down();
    steps();
    fall_off_edge();
    jump();
    jump_along_wall();
    crouch_and_stand();
    platform_motion();
    platform_transfer_and_loss();
    platform_ceiling();
    npc_pair();
    pushable_box();
    rapid_crossing();
    platform_and_actor();
    navigation_lab_dynamics_gameplay();
    navigation_lab_geometry_gameplay();
    return EXIT_SUCCESS;
}
