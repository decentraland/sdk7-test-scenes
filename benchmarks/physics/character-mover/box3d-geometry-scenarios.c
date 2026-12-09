#ifdef _MSC_VER
#define _CRT_SECURE_NO_WARNINGS
#endif

#include <float.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <box3d/box3d.h>

enum { max_planes = 64 };

static const b3Capsule standard_capsule = {{0, 0.3f, 0}, {0, 1.3f, 0}, 0.3f};
static const b3Vec3 down = {0, -4, 0};
static const b3Vec3 unit_scale = {1, 1, 1};
static const b3Pos origin = {0, 0, 0};
static int failures;

typedef struct {
    b3CollisionPlane planes[max_planes];
    int count;
} Contacts;

static void require(bool condition, const char* message)
{
    if (!condition) {
        fprintf(stderr, "%s\n", message);
        exit(EXIT_FAILURE);
    }
}

static void expect(const char* scenario, const char* metric, double value, double minimum, double maximum)
{
    bool passed = isfinite(value) && minimum <= value && value <= maximum;
    printf("{\"scenario\":\"%s\",\"metric\":\"%s\",\"observed\":", scenario, metric);
    if (isfinite(value)) {
        printf("%.9g", value);
    } else {
        fputs("null", stdout);
    }
    printf(",\"expected\":[%.9g,%.9g],\"status\":\"%s\"}\n", minimum, maximum, passed ? "pass" : "fail");
    failures += !passed;
}

static b3WorldId new_world(void)
{
    b3WorldDef def = b3DefaultWorldDef();
    return b3CreateWorld(&def);
}

static b3BodyId body_at(b3WorldId world, b3Pos position, b3BodyType type)
{
    b3BodyDef def = b3DefaultBodyDef();
    def.position = position;
    def.type = type;
    return b3CreateBody(world, &def);
}

static b3ShapeId box_on(b3BodyId body, b3Vec3 half, uint64_t category, bool sensor)
{
    b3BoxHull hull = b3MakeBoxHull(half.x, half.y, half.z);
    b3ShapeDef def = b3DefaultShapeDef();
    def.filter.categoryBits = category;
    def.isSensor = sensor;
    return b3CreateHullShape(body, &def, &hull.base);
}

static void add_box(b3WorldId world, b3Pos center, b3Vec3 half)
{
    box_on(body_at(world, center, b3_staticBody), half, 1, false);
}

static b3CollisionPlane collision_plane(b3Vec3 normal, float offset)
{
    return (b3CollisionPlane){.plane = {normal, offset}, .pushLimit = FLT_MAX, .clipVelocity = true};
}

static bool collect_planes(b3ShapeId shape, const b3PlaneResult* result, int count, void* context)
{
    (void)shape;
    Contacts* contacts = context;
    require(count <= max_planes - contacts->count, "Geometry fixture exceeded contact storage");
    for (int i = 0; i < count; ++i) {
        require(fabsf(b3Length(result[i].plane.normal) - 1) < 0.001f, "Geometry fixture received an invalid normal");
        contacts->planes[contacts->count++] = collision_plane(result[i].plane.normal, result[i].plane.offset);
    }
    return true;
}

static Contacts contacts_at(b3WorldId world, const b3Capsule* capsule, b3Pos position, b3QueryFilter filter)
{
    Contacts contacts = {0};
    b3World_CollideMover(world, position, capsule, filter, collect_planes, &contacts);
    return contacts;
}

static float cast(b3WorldId world, const b3Capsule* capsule, b3Pos position, b3Vec3 delta, b3QueryFilter filter)
{
    return b3World_CastMover(world, position, capsule, delta, filter, NULL, NULL);
}

static float standard_cast(b3WorldId world, b3Pos position, b3Vec3 delta)
{
    return cast(world, &standard_capsule, position, delta, b3DefaultQueryFilter());
}

static b3Pos cast_end(b3WorldId world, b3Pos position, b3Vec3 delta)
{
    return b3OffsetPos(position, b3MulSV(standard_cast(world, position, delta), delta));
}

static float max_overlap(const Contacts* contacts, b3Vec3 translation)
{
    float overlap = 0;
    for (int i = 0; i < contacts->count; ++i) {
        b3Plane plane = contacts->planes[i].plane;
        overlap = b3MaxFloat(overlap, plane.offset - b3Dot(plane.normal, translation));
    }
    return overlap;
}

static float best_normal(const Contacts* contacts, b3Vec3 direction)
{
    float result = -1;
    for (int i = 0; i < contacts->count; ++i) {
        result = b3MaxFloat(result, b3Dot(contacts->planes[i].plane.normal, direction));
    }
    return result;
}

static bool count_shape(b3ShapeId shape, void* context)
{
    (void)shape;
    int* count = context;
    ++*count;
    return true;
}

static int overlaps(b3WorldId world, const b3Capsule* capsule, b3Pos position, b3QueryFilter filter)
{
    int count = 0;
    const b3Vec3 centers[] = {capsule->center1, capsule->center2};
    b3ShapeProxy proxy = {centers, 2, capsule->radius};
    b3World_OverlapShape(world, position, &proxy, filter, count_shape, &count);
    return count;
}

static void outside_corner_and_box_seam(void)
{
    b3WorldId corner = new_world();
    add_box(corner, (b3Pos){0, 1, 0}, (b3Vec3){1, 1, 1});
    const b3Pos start = {-2, 0, -1.305};
    const b3Vec3 edge = {4, 0, 0};
    b3Pos after_edge = cast_end(corner, start, edge);
    b3Pos after_turn = cast_end(corner, after_edge, (b3Vec3){0, 0, 3});
    expect("outside-corner", "x-after-tangent", after_edge.x, 1.999, 2.001);
    expect("outside-corner", "z-after-turn", after_turn.z, 1.694, 1.696);
    expect("outside-corner", "diagonal-into-corner-fraction",
           standard_cast(corner, start, (b3Vec3){3, 0, 2}), 0.2, 0.4);
    b3DestroyWorld(corner);

    b3WorldId seam = new_world();
    add_box(seam, (b3Pos){1.1, 1, -1}, (b3Vec3){0.1f, 1, 1});
    add_box(seam, (b3Pos){1.1, 1, 1}, (b3Vec3){0.1f, 1, 1});
    expect("box-seam", "tangent-fraction", standard_cast(seam, (b3Pos){0.695, 0, -1.5}, (b3Vec3){0, 0, 3}), 1, 1);
    Contacts contacts = contacts_at(seam, &standard_capsule, (b3Pos){0.702, 0, 0}, b3DefaultQueryFilter());
    expect("box-seam", "side-normal-alignment", best_normal(&contacts, (b3Vec3){-1, 0, 0}), 0.99, 1.001);
    b3DestroyWorld(seam);
}

static void sequential_contacts(void)
{
    b3WorldId world = new_world();
    add_box(world, (b3Pos){1.1, 1, 0}, (b3Vec3){0.1f, 1, 3});
    add_box(world, (b3Pos){0, 1, 2.1}, (b3Vec3){3, 1, 0.1f});
    add_box(world, (b3Pos){-1.1, 1, 0}, (b3Vec3){0.1f, 1, 3});

    b3Vec3 desired = {3, 0, 3};
    float first_fraction = standard_cast(world, origin, desired);
    b3Pos first = b3OffsetPos(origin, b3MulSV(first_fraction, desired));
    Contacts first_planes = contacts_at(world, &standard_capsule, first, b3DefaultQueryFilter());
    b3Vec3 remainder = b3MulSV(1 - first_fraction, desired);
    b3SolvePlanes(remainder, first_planes.planes, first_planes.count);
    b3Vec3 tangent = b3ClipVector(remainder, first_planes.planes, first_planes.count);
    b3Pos second = cast_end(world, first, tangent);
    b3Pos third = cast_end(world, second, (b3Vec3){-3, 0, 0});
    expect("contact-chain", "first-x", first.x, 0.695, 0.715);
    expect("contact-chain", "retained-z-displacement", tangent.z, 2.28, 2.31);
    expect("contact-chain", "second-z", second.z, 1.69, 1.72);
    expect("contact-chain", "third-x", third.x, -0.72, -0.69);
    b3DestroyWorld(world);
}

static float wall_hit(double shift, float side, float length)
{
    b3WorldId world = new_world();
    add_box(world, (b3Pos){shift + side * 1.1, 1, shift}, (b3Vec3){0.1f, 1, 10});
    float fraction = standard_cast(world, (b3Pos){shift, 0, shift}, (b3Vec3){side * length, 0, 0});
    b3DestroyWorld(world);
    return fraction;
}

static void cast_precision(void)
{
    float near = wall_hit(0, 1, 3);
    const float lengths[] = {0.25f, 0.69f, 0.72f, 1, 3, 20};
    float previous = 0;
    for (size_t i = 0; i < sizeof lengths / sizeof lengths[0]; ++i) {
        float distance = lengths[i] * wall_hit(0, 1, lengths[i]);
        char metric[48];
        snprintf(metric, sizeof metric, "travel-for-%.3g-m", lengths[i]);
        expect("sweep-length", metric, distance, previous - 0.001f, b3MinFloat(lengths[i], 0.715f));
        previous = distance;
    }
    expect("mirrored-sweep", "fraction-difference", fabsf(wall_hit(0, -1, 3) - near), 0, 0.0001);
    expect("translated-sweep", "10-km-fraction-difference", fabsf(wall_hit(10000, 1, 3) - near), 0, 0.001);
    const double far = 100000000;
    float far_hit = wall_hit(far, 1, 3);
    if (b3IsDoublePrecision()) {
        expect("translated-sweep-double", "100000-km-fraction-difference", fabsf(far_hit - near), 0, 0.001);
    } else {
        b3Pos position = {far, 0, far};
        expect("translated-sweep-f32", "100000-km-representable-1.1-m-offset",
               b3SubPos(b3OffsetPos(position, (b3Vec3){1.1f, 0, 0}), position).x, 0, 0);
        expect("translated-sweep-f32", "100000-km-fraction-difference", fabsf(far_hit - near), 0.1, 1);
    }

    b3WorldId world = new_world();
    add_box(world, (b3Pos){1.1, 1, 0}, (b3Vec3){0.1f, 1, 10});
    const b3Pos start = {0.695, 0, -2};
    expect("nearly-tangent", "slightly-outward-fraction", standard_cast(world, start, (b3Vec3){-0.02f, 0, 4}), 1, 1);
    expect("nearly-tangent", "slightly-inward-fraction", standard_cast(world, start, (b3Vec3){0.03f, 0, 4}), 0.05, 0.9);
    b3Pos current = start;
    for (int i = 0; i < 256; ++i) {
        current = cast_end(world, current, (b3Vec3){0, 0, 4});
        current = cast_end(world, current, (b3Vec3){0, 0, -4});
    }
    expect("repeated-tangent", "drift-after-256-round-trips", b3Length(b3SubPos(current, start)), 0, 0.00001);
    b3DestroyWorld(world);
}

static void capsule_sizes(void)
{
    b3WorldId world = new_world();
    add_box(world, (b3Pos){1, 1, -0.75}, (b3Vec3){0.1f, 1, 0.5f});
    add_box(world, (b3Pos){1, 1, 0.75}, (b3Vec3){0.1f, 1, 0.5f});
    add_box(world, (b3Pos){3, 1.3, 0}, (b3Vec3){0.5f, 0.1f, 0.8f});
    const b3Capsule narrow = {{0, 0.2f, 0}, {0, 1.4f, 0}, 0.2f};
    const b3Capsule short_capsule = {{0, 0.3f, 0}, {0, 0.7f, 0}, 0.3f};
    b3QueryFilter filter = b3DefaultQueryFilter();
    const b3Vec3 trip = {2, 0, 0};
    const b3Pos before_lintel = {2, 0, 0};
    const b3Pos under_lintel = {3, 0, 0};
    expect("thin-capsule", "50-cm-door-fraction", cast(world, &narrow, origin, trip, filter), 1, 1);
    expect("thin-capsule", "standard-door-fraction", standard_cast(world, origin, trip), 0.3, 0.5);
    expect("short-capsule", "lintel-fraction", cast(world, &short_capsule, before_lintel, trip, filter), 1, 1);
    expect("short-capsule", "standard-lintel-fraction", standard_cast(world, before_lintel, trip), 0.1, 0.35);
    expect("capsule-resize", "crouched-overlap-at-lintel", overlaps(world, &short_capsule, under_lintel, filter), 0, 0);
    expect("capsule-resize", "standing-overlap-at-lintel", overlaps(world, &standard_capsule, under_lintel, filter), 1, 1);
    expect("capsule-resize", "standing-overlap-after-clearing-lintel",
           overlaps(world, &standard_capsule, (b3Pos){4, 0, 0}, filter), 0, 0);
    b3DestroyWorld(world);
}

static bool count_sensor(b3ShapeId shape, void* context)
{
    int* count = context;
    *count += b3Shape_IsSensor(shape);
    return true;
}

static b3QueryFilter one_way_filter(b3QueryFilter filter, uint64_t platform_category, double platform_top,
                                    b3Pos feet, b3Vec3 intent)
{
    const double contact_allowance = 0.006;
    filter.maskBits &= ~platform_category;
    if (feet.y >= platform_top - contact_allowance && intent.y <= 0) {
        filter.maskBits |= platform_category;
    }
    return filter;
}

static void filter_and_index_scenarios(void)
{
    enum { solid = 1, trigger = 2, one_way = 4, actor = 8, other_actor = 16 };
    b3QueryFilter blocking = b3DefaultQueryFilter();
    blocking.maskBits = solid;
    b3QueryFilter triggers = b3DefaultQueryFilter();
    triggers.maskBits = trigger;

    b3WorldId world = new_world();
    b3BodyId door = body_at(world, (b3Pos){1.5, 1, 0}, b3_staticBody);
    box_on(door, (b3Vec3){0.1f, 1, 0.7f}, solid, false);
    box_on(body_at(world, (b3Pos){0.7, 0.8, 0}, b3_staticBody), (b3Vec3){0.2f, 0.8f, 0.6f}, trigger, true);
    b3Vec3 route = {3, 0, 0};
    float closed = cast(world, &standard_capsule, origin, route, blocking);
    b3Body_SetTransform(door, (b3Pos){1.5, 1, 2.2}, b3Quat_identity);
    float open = cast(world, &standard_capsule, origin, route, blocking);
    b3Body_SetTransform(door, (b3Pos){1.5, 1, 0}, b3Quat_identity);
    float closed_again = cast(world, &standard_capsule, origin, route, blocking);
    expect("door-same-tick", "closed-fraction", closed, 0.35, 0.4);
    expect("door-same-tick", "opened-fraction-before-world-step", open, 1, 1);
    expect("door-same-tick", "reclosed-fraction-difference", fabsf(closed_again - closed), 0, 0.00001);
    int hits = 0;
    const b3Vec3 centers[] = {standard_capsule.center1, standard_capsule.center2};
    b3ShapeProxy proxy = {centers, 2, standard_capsule.radius};
    b3World_OverlapShape(world, origin, &proxy, triggers, count_sensor, &hits);
    expect("nonblocking-trigger", "before-enter", hits, 0, 0);
    b3World_OverlapShape(world, (b3Pos){0.7, 0, 0}, &proxy, triggers, count_sensor, &hits);
    expect("nonblocking-trigger", "inside-trigger-count", hits, 1, 1);
    Contacts inside = contacts_at(world, &standard_capsule, (b3Pos){0.7, 0, 0}, blocking);
    expect("nonblocking-trigger", "blocking-plane-count", inside.count, 0, 0);
    b3DestroyWorld(world);

    world = new_world();
    const double platform_top = 2.3;
    const b3Pos below = {0, 1, 0};
    const b3Pos above = {0, 4, 0};
    const b3Pos at_contact = {0, 2.298, 0};
    const b3Vec3 up = {0, 3, 0};
    box_on(body_at(world, (b3Pos){0, 2.2, 0}, b3_staticBody), (b3Vec3){2, 0.1f, 2}, one_way, false);
    b3QueryFilter ascending_from_below = one_way_filter(blocking, one_way, platform_top, origin, up);
    b3QueryFilter descending_from_above = one_way_filter(blocking, one_way, platform_top, above, down);
    b3QueryFilter descending_from_below = one_way_filter(blocking, one_way, platform_top, below, down);
    b3QueryFilter ascending_from_contact = one_way_filter(descending_from_above, one_way, platform_top, at_contact, up);
    b3QueryFilter stationary_at_contact = one_way_filter(blocking, one_way, platform_top, at_contact, b3Vec3_zero);
    expect("one-way-platform", "upward-from-below-fraction",
           cast(world, &standard_capsule, origin, up, ascending_from_below), 1, 1);
    expect("one-way-platform", "downward-from-above-fraction",
           cast(world, &standard_capsule, above, down, descending_from_above), 0.4, 0.45);
    expect("one-way-platform", "downward-from-below-includes-platform", (descending_from_below.maskBits & one_way) != 0, 0, 0);
    expect("one-way-platform", "upward-from-contact-includes-platform", (ascending_from_contact.maskBits & one_way) != 0, 0, 0);
    Contacts below_planes = contacts_at(world, &standard_capsule, below, descending_from_below);
    Contacts upward_planes = contacts_at(world, &standard_capsule, at_contact, ascending_from_contact);
    Contacts support = contacts_at(world, &standard_capsule, at_contact, stationary_at_contact);
    expect("one-way-platform", "downward-from-below-blocking-planes", below_planes.count, 0, 0);
    expect("one-way-platform", "upward-from-contact-blocking-planes", upward_planes.count, 0, 0);
    expect("one-way-platform", "support-normal-alignment", best_normal(&support, b3Vec3_axisY), 0.99, 1.001);
    b3DestroyWorld(world);

    world = new_world();
    b3BodyId platform = body_at(world, (b3Pos){0, -0.2, 0}, b3_dynamicBody);
    b3ShapeId shape = box_on(platform, (b3Vec3){1, 0.2f, 1}, solid, false);
    const b3Pos feet = {0, -0.002, 0};
    const b3Pos above_platform = {0, 2, 0};
    b3QueryFilter actor_filter = blocking;
    actor_filter.categoryBits = actor;
    b3QueryFilter other_actor_filter = blocking;
    other_actor_filter.categoryBits = other_actor;
    Contacts before = contacts_at(world, &standard_capsule, feet, actor_filter);
    b3Filter original_filter = b3Shape_GetFilter(shape);
    b3Filter no_actor = original_filter;
    no_actor.maskBits &= ~(uint64_t)actor;
    b3Shape_SetFilter(shape, no_actor, false);
    Contacts after = contacts_at(world, &standard_capsule, feet, actor_filter);
    Contacts other_support = contacts_at(world, &standard_capsule, feet, other_actor_filter);
    expect("disable-dynamic-support", "original-support-normal", best_normal(&before, b3Vec3_axisY), 0.99, 1.001);
    expect("disable-dynamic-support", "post-mask-support-plane-count", after.count, 0, 0);
    expect("disable-dynamic-support", "post-mask-downward-fraction",
           cast(world, &standard_capsule, above_platform, down, actor_filter), 1, 1);
    expect("disable-dynamic-support", "other-actor-support-normal", best_normal(&other_support, b3Vec3_axisY), 0.99, 1.001);
    b3Shape_SetFilter(shape, original_filter, false);
    Contacts restored = contacts_at(world, &standard_capsule, feet, actor_filter);
    expect("disable-dynamic-support", "restored-support-normal", best_normal(&restored, b3Vec3_axisY), 0.99, 1.001);
    expect("disable-dynamic-support", "restored-downward-fraction",
           cast(world, &standard_capsule, above_platform, down, actor_filter), 0.49, 0.51);
    b3DestroyWorld(world);
}

static float door_contact_offset(b3BodyId door, b3WorldTransform pose, b3Pos feet, const b3Capsule* capsule)
{
    b3BodyPlaneResult plane;
    int count = b3Body_CollideMover(door, &plane, 1, feet, capsule, b3DefaultQueryFilter(), pose);
    return count == 0 ? 0 : b3MaxFloat(0, plane.result.plane.offset);
}

static b3WorldTransform door_pose(b3Pos hinge, float degrees)
{
    return (b3WorldTransform){hinge, b3MakeQuatFromAxisAngle(b3Vec3_axisY, -degrees * (B3_PI / 180.0f))};
}

static void swinging_door_arc(void)
{
    // RECIPE-SWING-DOOR in Lab: recipe-runtime.ts and recipe-runtime-support.ts.
    const b3Pos hinge = {4, 0.2, 2};
    const b3Pos unsafe_wait = {3.44, 0.2, 2.56};
    const b3Pos safe_pocket = {3.28, 0.2, 3.43};
    const b3Capsule capsule = {{0, 0.2f, 0}, {0, 1.45f, 0}, 0.2f};
    const float half_length = 1.1f / 2;
    const float half_height = 1.9f / 2;
    b3WorldId world = new_world();
    b3BodyId door = body_at(world, hinge, b3_kinematicBody);
    b3BoxHull leaf = b3MakeOffsetBoxHull(0.05f, half_height, half_length, (b3Vec3){0, half_height, half_length});
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3CreateHullShape(door, &shape_def, &leaf.base);

    const float contact_allowance = 0.006f;
    // The test driver subdivides Lab's 0.6 s swing at 60 Hz. Each query tests one hypothetical pose.
    const int swing_intervals = 36;
    float endpoint_contact = 0;
    float maximum_unsafe_contact = 0;
    float maximum_safe_contact = 0;
    float first_blocked_degrees = -1;
    for (int sample = 0; sample <= swing_intervals; ++sample) {
        float degrees = 90.0f * sample / swing_intervals;
        b3WorldTransform pose = door_pose(hinge, degrees);
        float unsafe_contact = door_contact_offset(door, pose, unsafe_wait, &capsule);
        maximum_unsafe_contact = b3MaxFloat(maximum_unsafe_contact, unsafe_contact);
        if (sample == 0 || sample == swing_intervals) {
            endpoint_contact = b3MaxFloat(endpoint_contact, unsafe_contact);
        }
        if (first_blocked_degrees < 0 && unsafe_contact > contact_allowance) {
            first_blocked_degrees = degrees;
        }
        maximum_safe_contact = b3MaxFloat(maximum_safe_contact, door_contact_offset(door, pose, safe_pocket, &capsule));
    }
    expect("lab-swinging-door", "unsafe-wait-endpoint-plane-offset-m", endpoint_contact, 0, 0);
    expect("lab-swinging-door", "unsafe-wait-first-blocked-angle-deg", first_blocked_degrees, 25, 32.5);
    expect("lab-swinging-door", "unsafe-wait-peak-plane-offset-m", maximum_unsafe_contact, 0.17, 0.205);
    expect("lab-swinging-door", "safe-pocket-peak-plane-offset-m", maximum_safe_contact, 0, 0);
    b3WorldTransform unchanged = b3Body_GetTransform(door);
    expect("lab-swinging-door", "hypothetical-position-change-m", b3Length(b3SubPos(unchanged.p, hinge)), 0, 0);
    expect("lab-swinging-door", "hypothetical-rotation-vector-length", b3Length(unchanged.q.v), 0, 0);

    // Box3D v0.1.0 does not supply a mover plane once the capsule core is inside a hull.
    b3WorldTransform midpoint = door_pose(hinge, 45);
    expect("lab-swinging-door", "unsafe-wait-midpoint-plane-offset-m",
           door_contact_offset(door, midpoint, unsafe_wait, &capsule), 0, 0);
    b3QueryFilter filter = b3DefaultQueryFilter();
    int endpoint_overlaps = 0;
    int safe_blocked_samples = 0;
    for (int sample = 0; sample <= swing_intervals; ++sample) {
        b3WorldTransform pose = door_pose(hinge, 90.0f * sample / swing_intervals);
        b3Body_SetTransform(door, pose.p, pose.q);
        safe_blocked_samples += overlaps(world, &capsule, safe_pocket, filter) != 0;
        if (sample == 0 || sample == swing_intervals) {
            endpoint_overlaps += overlaps(world, &capsule, unsafe_wait, filter);
        }
    }
    expect("lab-swinging-door", "unsafe-wait-endpoint-overlap-count", endpoint_overlaps, 0, 0);
    expect("lab-swinging-door", "safe-pocket-overlapping-samples", safe_blocked_samples, 0, 0);
    b3Body_SetTransform(door, midpoint.p, midpoint.q);
    expect("lab-swinging-door", "unsafe-wait-midpoint-overlap-count",
           overlaps(world, &capsule, unsafe_wait, filter), 1, 1);
    b3DestroyWorld(world);
}

static void contact_plane_sets(void)
{
    Contacts opposed = {.planes = {
        collision_plane((b3Vec3){1, 0, 0}, 0.1f), collision_plane((b3Vec3){-1, 0, 0}, 0.1f),
    }, .count = 2};
    b3PlaneSolverResult pinch = b3SolvePlanes(b3Vec3_zero, opposed.planes, opposed.count);
    expect("opposed-planes", "solver-iterations", pinch.iterationCount, 20, 20);
    expect("opposed-planes", "remaining-infeasible-penetration", max_overlap(&opposed, pinch.delta), 0.18, 0.2);
    expect("opposed-planes", "bounded-translation", b3Length(pinch.delta), 0, 0.1);

    Contacts axes = {.planes = {
        collision_plane(b3Vec3_axisX, 0.1f), collision_plane(b3Vec3_axisY, 0.2f), collision_plane(b3Vec3_axisZ, 0.3f),
    }, .count = 3};
    b3PlaneSolverResult orthogonal = b3SolvePlanes(b3Vec3_zero, axes.planes, axes.count);
    b3Vec3 clipped = b3ClipVector((b3Vec3){-3, -2, -1}, axes.planes, axes.count);
    expect("three-orthogonal-planes", "delta-x", orthogonal.delta.x, 0.094, 0.096);
    expect("three-orthogonal-planes", "delta-y", orthogonal.delta.y, 0.194, 0.196);
    expect("three-orthogonal-planes", "delta-z", orthogonal.delta.z, 0.294, 0.296);
    expect("three-orthogonal-planes", "residual-inward-length", b3Length(clipped), 0, 0.000001);

    b3Vec3 similar = b3Normalize((b3Vec3){1, 0, 0.001f});
    Contacts original = {.planes = {
        collision_plane(b3Vec3_axisX, 0.1f), collision_plane(b3Vec3_axisX, 0.1f),
        collision_plane(similar, 0.1005f), collision_plane(b3Vec3_axisZ, 0.2f),
    }, .count = 4};
    Contacts reversed = {.count = original.count};
    for (int i = 0; i < original.count; ++i) {
        reversed.planes[i] = original.planes[original.count - i - 1];
    }
    b3PlaneSolverResult forward = b3SolvePlanes(b3Vec3_zero, original.planes, original.count);
    b3PlaneSolverResult reverse = b3SolvePlanes(b3Vec3_zero, reversed.planes, reversed.count);
    expect("duplicate-and-near-parallel-planes", "residual", max_overlap(&original, forward.delta), 0, 0.007);
    expect("plane-order", "reverse-order-residual", max_overlap(&reversed, reverse.delta), 0, 0.007);
    expect("plane-order", "correction-distance-between-orders", b3Length(b3Sub(forward.delta, reverse.delta)), 0, 0.001);

    b3WorldId world = new_world();
    b3BodyId stack = body_at(world, (b3Pos){1.1, 1, 0}, b3_staticBody);
    for (int i = 0; i < 24; ++i) {
        box_on(stack, (b3Vec3){0.1f, 1, 1}, 1, false);
    }
    Contacts crowded = contacts_at(world, &standard_capsule, (b3Pos){0.72, 0, 0}, b3DefaultQueryFilter());
    b3PlaneSolverResult repeated = b3SolvePlanes(b3Vec3_zero, crowded.planes, crowded.count);
    expect("over-16-contacts", "reported-plane-count", crowded.count, 24, 24);
    expect("over-16-contacts", "residual", max_overlap(&crowded, repeated.delta), 0, 0.007);
    b3DestroyWorld(world);

    world = new_world();
    add_box(world, (b3Pos){1.1, 1, 0}, (b3Vec3){0.1f, 1, 3});
    add_box(world, (b3Pos){0, 1, 1.1}, (b3Vec3){3, 1, 0.1f});
    const b3Pos embedded = {0.95, 0, 0.95};
    Contacts from_both = contacts_at(world, &standard_capsule, embedded, b3DefaultQueryFilter());
    float before = max_overlap(&from_both, b3Vec3_zero);
    b3PlaneSolverResult escape = b3SolvePlanes(b3Vec3_zero, from_both.planes, from_both.count);
    Contacts escaped = contacts_at(world, &standard_capsule, b3OffsetPos(embedded, escape.delta), b3DefaultQueryFilter());
    expect("deep-overlap-two-bodies", "start-penetration", before, 0.22, 0.28);
    expect("deep-overlap-two-bodies", "solver-iterations", escape.iterationCount, 1, 3);
    expect("deep-overlap-two-bodies", "reported-plane-count", from_both.count, 2, 2);
    expect("deep-overlap-two-bodies", "end-penetration", max_overlap(&escaped, b3Vec3_zero), 0, 0.007);
    b3DestroyWorld(world);
}

static void compound_gap(void)
{
    b3WorldId world = new_world();
    b3BoxHull hull = b3MakeBoxHull(0.1f, 1, 0.45f);
    b3CompoundHullDef parts[] = {
        {.hull = &hull.base, .transform = {{0, 0, -1}, b3Quat_identity}, .material = b3DefaultSurfaceMaterial()},
        {.hull = &hull.base, .transform = {{0.5f, 0, 1}, b3Quat_identity}, .material = b3DefaultSurfaceMaterial()},
    };
    b3CompoundDef def = {.hulls = parts, .hullCount = 2};
    b3CompoundData* compound = b3CreateCompound(&def);
    require(compound != NULL, "Unable to create the compound fixture");
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3CreateCompoundShape(body_at(world, (b3Pos){2, 1, 0}, b3_staticBody), &shape_def, compound);
    const b3Vec3 move = {4, 0, 0};
    expect("compound-shape", "near-child-fraction", standard_cast(world, (b3Pos){0, 0, -1}, move), 0.39, 0.42);
    expect("compound-shape", "gap-fraction", standard_cast(world, origin, move), 1, 1);
    expect("compound-shape", "far-child-fraction", standard_cast(world, (b3Pos){0, 0, 1}, move), 0.51, 0.54);
    b3DestroyWorld(world);
    b3DestroyCompound(compound);
}

static b3MeshData* add_mesh(b3WorldId world, b3Vec3* vertices, int vertex_count, int32_t* indices, int triangle_count,
                            uint8_t* material_indices, b3ShapeDef shape_def)
{
    b3MeshDef mesh_def = {.vertices = vertices, .indices = indices, .materialIndices = material_indices,
        .vertexCount = vertex_count, .triangleCount = triangle_count, .identifyEdges = true};
    b3MeshData* mesh = b3CreateMesh(&mesh_def, NULL, 0);
    require(mesh != NULL, "Unable to create the mesh fixture");
    b3CreateMeshShape(body_at(world, origin, b3_staticBody), &shape_def, mesh, unit_scale);
    return mesh;
}

enum { hole_max_quads = 24 };

typedef struct {
    b3Vec3 vertices[4 * hole_max_quads];
    int32_t indices[6 * hole_max_quads];
    int quads;
} HoleMesh;

static void add_hole_floor(HoleMesh* mesh, float x0, float x1, float z0, float z1)
{
    require(mesh->quads < hole_max_quads, "Hole floor exceeds fixture mesh capacity");
    int start = 4 * mesh->quads;
    mesh->vertices[start] = (b3Vec3){x0, 0, z0};
    mesh->vertices[start + 1] = (b3Vec3){x0, 0, z1};
    mesh->vertices[start + 2] = (b3Vec3){x1, 0, z1};
    mesh->vertices[start + 3] = (b3Vec3){x1, 0, z0};
    const int32_t triangle_indices[] = {0, 1, 2, 0, 2, 3};
    for (int i = 0; i < 6; ++i) {
        mesh->indices[6 * mesh->quads + i] = start + triangle_indices[i];
    }
    ++mesh->quads;
}

static bool hole_floor_support(b3WorldId world, b3Pos position, b3Pos* supported)
{
    const b3Pos start = b3OffsetPos(position, (b3Vec3){0, 0.1f, 0});
    const b3Vec3 probe = {0, -0.2f, 0};
    float fraction = standard_cast(world, start, probe);
    if (fraction == 1) return false;
    b3Pos raw = b3OffsetPos(start, b3MulSV(fraction, probe));
    Contacts contacts = contacts_at(world, &standard_capsule, raw, b3DefaultQueryFilter());
    if (best_normal(&contacts, b3Vec3_axisY) < 0.70710678f) return false;
    b3Vec3 correction = b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count).delta;
    *supported = b3OffsetPos(raw, correction);
    return true;
}

static void hole_tessellation(void)
{
    // Ground Navigation Lab P02 tessellation invariance. The same floor has a
    // rectangular hole x=[4,6], z=[3,5] under either tessellation.
    const b3Pos route[] = {{1, 0, 4}, {3.6, 0, 2.65}, {6.4, 0, 2.65}, {9, 0, 4}};
    const float expected_length = 2 * sqrtf(2.6f * 2.6f + 1.35f * 1.35f) + 2.8f;
    const b3Vec3 skin = {0, 0.006f, 0};
    float baseline_length = 0, baseline_loss_x = 0;
    b3Pos baseline_end = origin;
    for (int strips = 0; strips < 2; ++strips) {
        HoleMesh layout = {0};
        const char* scenario = strips ? "lab-hole-tessellation-strips" : "lab-hole-tessellation-coarse";
        if (strips) {
            for (int i = 0; i < 20; ++i) {
                float x0 = 0.5f * i, x1 = x0 + 0.5f;
                if (i >= 8 && i < 12) {
                    add_hole_floor(&layout, x0, x1, 0, 3);
                    add_hole_floor(&layout, x0, x1, 5, 8);
                } else {
                    add_hole_floor(&layout, x0, x1, 0, 8);
                }
            }
        } else {
            add_hole_floor(&layout, 0, 4, 0, 8);
            add_hole_floor(&layout, 6, 10, 0, 8);
            add_hole_floor(&layout, 4, 6, 0, 3);
            add_hole_floor(&layout, 4, 6, 5, 8);
        }
        b3WorldId world = new_world();
        b3MeshData* mesh = add_mesh(world, layout.vertices, 4 * layout.quads, layout.indices, 2 * layout.quads,
                                   NULL, b3DefaultShapeDef());
        b3Pos feet = route[0];
        require(hole_floor_support(world, feet, &feet), "Hole route must start on supported floor");
        int supported_steps = 0, total_steps = 0;
        float covered_length = 0, min_fraction = 1, max_height_error = 0;
        for (size_t section = 1; section < sizeof(route) / sizeof(route[0]); ++section) {
            b3Vec3 span = b3SubPos(route[section], route[section - 1]);
            int steps = (int)ceilf(b3Length(span) / 0.125f);
            b3Vec3 delta = b3MulSV(1.0f / steps, span);
            for (int tick = 0; tick < steps; ++tick) {
                float fraction = standard_cast(world, b3OffsetPos(feet, skin), delta);
                b3Vec3 travel = b3MulSV(fraction, delta);
                feet = b3OffsetPos(feet, travel);
                supported_steps += hole_floor_support(world, feet, &feet);
                ++total_steps;
                min_fraction = b3MinFloat(min_fraction, fraction);
                covered_length += b3Length(travel);
                max_height_error = b3MaxFloat(max_height_error, fabsf((float)feet.y));
            }
        }
        expect(scenario, "supported-route-steps", supported_steps, total_steps, total_steps);
        expect(scenario, "minimum-route-cast-fraction", min_fraction, 1, 1);
        expect(scenario, "route-length-m", covered_length, expected_length - 0.001, expected_length + 0.001);
        expect(scenario, "maximum-route-foot-height-error-m", max_height_error, 0, 0.006);
        expect(scenario, "route-endpoint-error-m", b3Length(b3SubPos(feet, route[3])), 0, 0.0061);
        expect(scenario, "hole-center-down-cast-fraction", standard_cast(world, (b3Pos){5, 0.2, 4}, (b3Vec3){0, -0.4f, 0}), 1, 1);

        float first_loss_x = 0;
        for (int tick = 1; tick <= 32; ++tick) {
            b3Pos direct = {1 + 0.125f * tick, 0, 4};
            b3Pos ignored;
            if (!hole_floor_support(world, direct, &ignored)) {
                first_loss_x = (float)direct.x;
                break;
            }
        }
        expect(scenario, "first-unsupported-straight-step-x", first_loss_x, 4.0, 4.5);
        if (strips) {
            expect(scenario, "route-length-error-vs-coarse-m", fabsf(covered_length - baseline_length), 0, 0.001);
            expect(scenario, "route-endpoint-error-vs-coarse-m", b3Length(b3SubPos(feet, baseline_end)), 0, 0.006);
            expect(scenario, "hole-boundary-error-vs-coarse-m", fabsf(first_loss_x - baseline_loss_x), 0, 0.00001);
        } else {
            baseline_length = covered_length;
            baseline_end = feet;
            baseline_loss_x = first_loss_x;
        }
        b3DestroyWorld(world);
        b3DestroyMesh(mesh);
    }
}

static void ramp_seam_and_winding(void)
{
    b3Vec3 vertices[] = {{-2, 0, -2}, {-2, 0, 2}, {2, 2, -2}, {2, 2, 2}};
    int32_t fronts[] = {0, 1, 2, 1, 3, 2};
    int32_t backs[] = {0, 2, 1, 1, 2, 3};
    b3WorldId world = new_world();
    b3MeshData* mesh = add_mesh(world, vertices, 4, fronts, 2, NULL, b3DefaultShapeDef());
    const b3Pos start = {-0.6, 3, -0.6};
    b3Pos on_ramp = cast_end(world, start, down);
    expect("ramp-seam", "first-support-y", on_ramp.y, 0.72, 0.76);
    float crossing = standard_cast(world, b3OffsetPos(on_ramp, (b3Vec3){0, 0.002f, 0}), (b3Vec3){1.2f, 0.6f, 1.2f});
    expect("ramp-seam", "crossing-fraction", crossing, 1, 1);
    b3Pos supported = cast_end(world, (b3Pos){0.6, 3, 0.6}, down);
    Contacts second = contacts_at(world, &standard_capsule, supported, b3DefaultQueryFilter());
    expect("ramp-seam", "height-gain", supported.y - on_ramp.y, 0.59, 0.61);
    expect("ramp-seam", "second-support-normal-alignment", best_normal(&second, b3Normalize((b3Vec3){-0.5f, 1, 0})), 0.99, 1.001);
    float front_from_top = standard_cast(world, (b3Pos){0, 3, 0}, down);
    b3DestroyWorld(world);
    b3DestroyMesh(mesh);

    world = new_world();
    mesh = add_mesh(world, vertices, 4, backs, 2, NULL, b3DefaultShapeDef());
    float back_from_top = standard_cast(world, (b3Pos){0, 3, 0}, down);
    expect("reversed-triangle-winding", "front-down-fraction", front_from_top, 0.47, 0.51);
    expect("reversed-triangle-winding", "down-fraction-difference-after-reversal", fabsf(back_from_top - front_from_top), 0, 0.00001);
    expect("reversed-triangle-winding", "back-up-fraction",
           standard_cast(world, (b3Pos){0, -3, 0}, (b3Vec3){0, 4, 0}), 0.55, 0.65);
    b3DestroyWorld(world);
    b3DestroyMesh(mesh);
}

static void heightfield_hole_and_materials(void)
{
    b3WorldId world = new_world();
    enum { points = 5, cells = points - 1 };
    float heights[points * points] = {0};
    uint8_t surfaces[cells * cells] = {0};
    surfaces[2 * cells + 2] = 0xFF;
    b3HeightFieldDef def = {.heights = heights, .materialIndices = surfaces, .scale = unit_scale,
        .countX = points, .countZ = points, .globalMinimumHeight = -1, .globalMaximumHeight = 1};
    b3HeightFieldData* grid = b3CreateHeightField(&def);
    require(grid != NULL, "Unable to create the heightfield fixture");
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3CreateHeightFieldShape(body_at(world, origin, b3_staticBody), &shape_def, grid);
    float solid = standard_cast(world, (b3Pos){1.5, 2, 2.5}, down);
    expect("heightfield-hole", "solid-neighbor-fraction", solid, 0.49, 0.51);
    expect("heightfield-hole", "hole-fraction", standard_cast(world, (b3Pos){2.5, 2, 2.5}, down), 1, 1);
    Contacts support = contacts_at(world, &standard_capsule, (b3Pos){1.5, -0.002, 2.5}, b3DefaultQueryFilter());
    expect("heightfield-hole", "solid-neighbor-normal-alignment", best_normal(&support, b3Vec3_axisY), 0.99, 1.001);
    b3DestroyWorld(world);
    b3DestroyHeightField(grid);

    world = new_world();
    b3Vec3 vertices[] = {{-2, 0, -2}, {-2, 0, 2}, {2, 0, -2}, {2, 0, 2}};
    int32_t indices[] = {0, 1, 2, 1, 3, 2};
    uint8_t material_indices[] = {0, 1};
    b3SurfaceMaterial materials[] = {b3DefaultSurfaceMaterial(), b3DefaultSurfaceMaterial()};
    materials[0].userMaterialId = 71;
    materials[1].userMaterialId = 82;
    shape_def.materials = materials;
    shape_def.materialCount = 2;
    b3MeshData* mesh = add_mesh(world, vertices, 4, indices, 2, material_indices, shape_def);
    const b3Pos first = {-1, 2, -1};
    const b3Pos second = {1, 2, 1};
    b3RayResult first_hit = b3World_CastRayClosest(world, first, down, b3DefaultQueryFilter());
    b3RayResult second_hit = b3World_CastRayClosest(world, second, down, b3DefaultQueryFilter());
    expect("mesh-materials", "first-triangle-material-id", (double)first_hit.userMaterialId, 71, 71);
    expect("mesh-materials", "second-triangle-material-id", (double)second_hit.userMaterialId, 82, 82);
    float first_cast = standard_cast(world, first, down);
    float second_cast = standard_cast(world, second, down);
    expect("mesh-materials", "first-triangle-fraction", first_cast, 0.49, 0.51);
    expect("mesh-materials", "fraction-difference-across-materials", fabsf(first_cast - second_cast), 0, 0.00001);
    b3DestroyWorld(world);
    b3DestroyMesh(mesh);
}

static bool shelf_contains_footprint(float feet, float center, float width, float radius)
{
    return fabsf(feet - center) + radius <= 0.5f * width + 1e-6f;
}

static void thin_ledge_between_probes(void)
{
    // Ground Navigation Lab TALK-T08 Thin ledge between probes.
    const b3Capsule actor = {{0, 0.25f, 0}, {0, 1.55f, 0}, 0.25f};
    const b3Capsule post = {{0, 0.25f, 0}, {0, 1.55f, 0}, 0.42f};
    const b3Pos start = {0, 0, 0.9};
    const b3QueryFilter filter = b3DefaultQueryFilter();
    b3WorldId world = new_world();
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3CreateCapsuleShape(body_at(world, (b3Pos){2, 0, 0}, b3_staticBody), &shape_def, &post);
    int sweep_choices = 0;
    int fixed_choices = 0;
    int narrow_contacts = 0;
    int narrow_choices = 0;
    const float narrow_width = 0.42f;
    const float width = 0.54f;
    for (int i = 0; i < 8; ++i) {
        float center = 0.918f + 0.025f * i;
        // Full-footprint support is a gameplay rule. A raw downward cast onto the
        // too-small shelf still contacts and must be distinguished from eligibility.
        float first_z = center - 0.5f * width + actor.radius;
        b3BodyId shelf = body_at(world, (b3Pos){3, -0.1, center}, b3_staticBody);
        box_on(shelf, (b3Vec3){0.425f, 0.1f, 0.5f * width}, 1, false);
        b3Vec3 approach = {3, 0, first_z - 0.9f};
        float access = cast(world, &actor, start, approach, filter);
        float drop = cast(world, &actor, (b3Pos){3, 0.2, first_z}, (b3Vec3){0, -0.3f, 0}, filter);
        sweep_choices += access == 1 && drop < 1 && shelf_contains_footprint(first_z, center, width, actor.radius);
        for (int probe = 0; probe < 7; ++probe) {
            if (shelf_contains_footprint(probe * 0.2f, center, width, actor.radius)) {
                ++fixed_choices;
                break;
            }
        }
        b3DestroyBody(shelf);
        b3BodyId narrow = body_at(world, (b3Pos){3, -0.1, center}, b3_staticBody);
        box_on(narrow, (b3Vec3){0.425f, 0.1f, 0.5f * narrow_width}, 1, false);
        float narrow_drop = cast(world, &actor, (b3Pos){3, 0.2, center}, (b3Vec3){0, -0.3f, 0}, filter);
        narrow_contacts += narrow_drop < 1;
        narrow_choices += narrow_drop < 1 && shelf_contains_footprint(center, center, narrow_width, actor.radius);
        b3DestroyBody(narrow);
    }
    expect("lab-thin-ledge", "swept-approach-and-support-phases", sweep_choices, 8, 8);
    expect("lab-thin-ledge", "fixed-probe-found-phases", fixed_choices, 2, 2);
    expect("lab-thin-ledge", "narrow-phases-with-geometric-contact", narrow_contacts, 8, 8);
    expect("lab-thin-ledge", "narrow-phases-allowed-by-footprint-rule", narrow_choices, 0, 0);
    expect("lab-thin-ledge", "blocked-approach-fraction", cast(world, &actor, start, (b3Vec3){3, 0, -1.8f}, filter), 0.35, 0.65);
    b3DestroyWorld(world);
}

static void read_glb_mesh(b3Vec3* vertices, int vertex_count, int32_t* indices, int index_count)
{
    for (int i = 0; i < vertex_count; ++i) {
        require(scanf("%f%f%f", &vertices[i].x, &vertices[i].y, &vertices[i].z) == 3 && b3IsValidVec3(vertices[i]),
                "GLB fixture requires finite SDK-frame vertices on stdin");
    }
    for (int i = 0; i < index_count; ++i) {
        int index;
        require(scanf("%d", &index) == 1 && 0 <= index && index < vertex_count, "Invalid GLB triangle index");
        indices[i] = index;
    }
}

static void glb_ramp(void)
{
    b3Vec3 vertices[4];
    int32_t indices[6];
    read_glb_mesh(vertices, 4, indices, 6);
    b3WorldId world = new_world();
    b3MeshData* mesh = add_mesh(world, vertices, 4, indices, 2, NULL, b3DefaultShapeDef());
    const b3Pos low = {-0.45, 3, 0.7};
    const b3Pos high = {1, 3, 2.4};
    b3Pos low_hit = cast_end(world, low, down);
    b3Pos high_hit = cast_end(world, high, down);
    expect("lab-glb-ramp", "low-support-height", low_hit.y, 0.34, 0.39);
    expect("lab-glb-ramp", "high-support-height", high_hit.y, 1.14, 1.18);
    const b3Vec3 ramp_normal = b3Normalize((b3Vec3){0, 1, -1.5f / 3.2f});
    Contacts low_contacts = contacts_at(world, &standard_capsule, low_hit, b3DefaultQueryFilter());
    Contacts high_contacts = contacts_at(world, &standard_capsule, high_hit, b3DefaultQueryFilter());
    expect("lab-glb-ramp", "low-support-normal-alignment", best_normal(&low_contacts, ramp_normal), 0.99, 1.001);
    expect("lab-glb-ramp", "high-support-normal-alignment", best_normal(&high_contacts, ramp_normal), 0.99, 1.001);
    expect("lab-glb-ramp", "outside-mesh-fraction", standard_cast(world, (b3Pos){3, 3, 1.6}, down), 1, 1);
    b3DestroyWorld(world);
    b3DestroyMesh(mesh);
}

static void glb_mirrored(void)
{
    // Ground Navigation Lab RECIPE-MIRRORED-GLB Mirrored ramp in a nested GLB.
    const b3QueryFilter filter = b3DefaultQueryFilter();
    const b3Vec3 normal = b3Normalize((b3Vec3){0, 1, 0.2464f / 1.05f});
    const float bottom_offset = standard_capsule.radius * (1.0f / normal.y - 1.0f);
    const float stations[] = {0.6f, 1.3f, 2.0f, 2.7f, 3.4f};
    for (int instance = 0; instance < 2; ++instance) {
        const char* scenario = instance == 0 ? "lab-glb-mirrored-single" : "lab-glb-mirrored-double";
        b3Vec3 vertices[4];
        int32_t indices[6];
        read_glb_mesh(vertices, 4, indices, 6);
        for (int t = 0; t < 6; t += 3) {
            b3Vec3 a = vertices[indices[t]], b = vertices[indices[t + 1]], c = vertices[indices[t + 2]];
            b3Vec3 facing = b3Normalize(b3Cross(b3Sub(b, a), b3Sub(c, a)));
            expect(scenario, t == 0 ? "first-imported-winding" : "second-imported-winding", b3Dot(facing, normal), 0.999, 1.001);
        }
        b3WorldId world = new_world();
        b3MeshData* mesh = add_mesh(world, vertices, 4, indices, 2, NULL, b3DefaultShapeDef());
        b3Vec3 local_vertices[4];
        // Negative control: use the same decoded geometry while omitting its scene
        // parent position and yaw. Reverse that placement independently here.
        for (int i = 0; i < 4; ++i) {
            local_vertices[i] = (b3Vec3){10 - vertices[i].z, vertices[i].y - 0.2f, vertices[i].x - 6};
        }
        b3WorldId unplaced = new_world();
        b3MeshData* local = add_mesh(unplaced, local_vertices, 4, indices, 2, NULL, b3DefaultShapeDef());
        float height_error = 0, min_alignment = 1, max_overlap_m = 0, smallest_unplaced_fraction = 1;
        b3Pos first = origin, last = origin;
        for (size_t i = 0; i < sizeof(stations) / sizeof(stations[0]); ++i) {
            float distance = stations[i];
            float lateral = 0.9f + 0.1175f * distance;
            float x = instance == 0 ? 7.55f + 1.2f * lateral : 5.15f - 1.2f * lateral;
            float surface_y = (instance == 0 ? 0.32f : 0.60f) + 0.2464f * distance;
            float z = (instance == 0 ? 6.1f : 15.025f) - 1.05f * distance;
            b3Pos start = {x, surface_y + 1.0f, z};
            b3Pos raw = cast_end(world, start, down);
            Contacts contacts = contacts_at(world, &standard_capsule, raw, filter);
            b3Vec3 correction = b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count).delta;
            b3Pos settled = b3OffsetPos(raw, correction);
            if (i == 0) first = settled;
            last = settled;
            Contacts after = contacts_at(world, &standard_capsule, settled, filter);
            height_error = b3MaxFloat(height_error, fabsf((float)settled.y - surface_y - bottom_offset));
            min_alignment = b3MinFloat(min_alignment, best_normal(&contacts, normal));
            max_overlap_m = b3MaxFloat(max_overlap_m, max_overlap(&after, b3Vec3_zero));
            smallest_unplaced_fraction = b3MinFloat(smallest_unplaced_fraction, standard_cast(unplaced, start, down));
        }
        expect(scenario, "max-settled-height-error-m", height_error, 0, 0.01);
        expect(scenario, "min-support-normal-alignment", min_alignment, 0.99, 1.001);
        expect(scenario, "max-settled-penetration-m", max_overlap_m, 0, 0.006);
        expect(scenario, "unplaced-control-min-cast-fraction", smallest_unplaced_fraction, 1, 1);
        const b3Vec3 clearance = {0, 0.006f, 0};
        expect(scenario, "uphill-seam-cast-fraction", standard_cast(world, b3OffsetPos(first, clearance), b3SubPos(last, first)), 1, 1);
        expect(scenario, "downhill-seam-cast-fraction", standard_cast(world, b3OffsetPos(last, clearance), b3SubPos(first, last)), 1, 1);
        b3DestroyWorld(unplaced);
        b3DestroyMesh(local);
        b3DestroyWorld(world);
        b3DestroyMesh(mesh);
    }
}

static void glb_masks(void)
{
    // Ground Navigation Lab RECIPE-GLB-MASKS Pointer-only glass and a hidden physics wall.
    enum { glass = 2, physics = 4 };
    b3Vec3 vertices[2][8];
    int32_t indices[2][36];
    b3MeshData* meshes[2];
    b3WorldId world = new_world();
    for (int i = 0; i < 2; ++i) {
        read_glb_mesh(vertices[i], 8, indices[i], 36);
        b3ShapeDef shape_def = b3DefaultShapeDef();
        shape_def.filter.categoryBits = i == 0 ? glass : physics;
        meshes[i] = add_mesh(world, vertices[i], 8, indices[i], 12, NULL, shape_def);
    }
    b3QueryFilter physical_only = b3DefaultQueryFilter();
    physical_only.maskBits = physics;
    b3QueryFilter wrong_mesh_only = b3DefaultQueryFilter();
    wrong_mesh_only.maskBits = glass;
    const b3Capsule actor = {{0, 0.22f, 0}, {0, 1.38f, 0}, 0.22f};
    const b3Vec3 across = {4, 0, 0};
    expect("lab-glb-collision-masks", "direct-physical-hit",
           cast(world, &actor, (b3Pos){2, 0, 3}, across, physical_only), 0.39, 0.43);
    expect("lab-glb-collision-masks", "direct-wrong-mesh-clear",
           cast(world, &actor, (b3Pos){2, 0, 3}, across, wrong_mesh_only), 1, 1);
    expect("lab-glb-collision-masks", "bypass-ignores-pointer-mesh",
           cast(world, &actor, (b3Pos){2, 0, 4.7}, across, physical_only), 1, 1);
    expect("lab-glb-collision-masks", "bypass-wrong-mesh-hit",
           cast(world, &actor, (b3Pos){2, 0, 4.7}, across, wrong_mesh_only), 0.49, 0.55);
    const b3Pos start = {3.5, 0, 3.8};
    const b3Vec3 across_corner = {0.9f, 0, 0.85f};
    expect("lab-glb-collision-masks", "corner-cut-overlapping-endpoints",
           overlaps(world, &actor, start, physical_only) + overlaps(world, &actor, b3OffsetPos(start, across_corner), physical_only), 0, 0);
    expect("lab-glb-collision-masks", "corner-cut-swept-hit",
           cast(world, &actor, start, across_corner, physical_only), 0.1, 0.25);
    b3DestroyWorld(world);
    b3DestroyMesh(meshes[0]);
    b3DestroyMesh(meshes[1]);
}

int main(int argc, char** argv)
{
    if (argc == 2 && strcmp(argv[1], "--glb-ramp") == 0) {
        glb_ramp();
    } else if (argc == 2 && strcmp(argv[1], "--glb-mirrored") == 0) {
        glb_mirrored();
    } else if (argc == 2 && strcmp(argv[1], "--glb-masks") == 0) {
        glb_masks();
    } else if (argc == 1) {
        outside_corner_and_box_seam();
        sequential_contacts();
        cast_precision();
        capsule_sizes();
        filter_and_index_scenarios();
        swinging_door_arc();
        contact_plane_sets();
        compound_gap();
        ramp_seam_and_winding();
        heightfield_hole_and_materials();
        thin_ledge_between_probes();
        hole_tessellation();
    } else {
        require(false, "Usage: character-mover-geometry-scenarios [--glb-ramp|--glb-mirrored|--glb-masks < triangles]");
    }
    return failures == 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}
