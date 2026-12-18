#include <float.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>

#include <box3d/box3d.h>

static const b3Capsule mover = {{0.0f, 0.3f, 0.0f}, {0.0f, 1.3f, 0.0f}, 0.3f};

typedef struct {
    b3CollisionPlane planes[16];
    int count;
} Contacts;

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
    return b3CreateWorld(&def);
}

static b3BodyId body_at(b3WorldId world, b3Vec3 position)
{
    b3BodyDef def = b3DefaultBodyDef();
    def.position = position;
    return b3CreateBody(world, &def);
}

static b3ShapeId box_on(b3BodyId body, b3Vec3 half, uint64_t category)
{
    b3BoxHull hull = b3MakeBoxHull(half.x, half.y, half.z);
    b3ShapeDef def = b3DefaultShapeDef();
    def.filter.categoryBits = category;
    return b3CreateHullShape(body, &def, &hull.base);
}

static bool ignore_shape(b3ShapeId candidate, void* context)
{
    b3ShapeId ignored = *(b3ShapeId*)context;
    return !B3_ID_EQUALS(candidate, ignored);
}

static bool collect(b3ShapeId shape, const b3PlaneResult* result, int count, void* context)
{
    (void)shape;
    Contacts* c = context;
    for (int i = 0; i < count; ++i) {
        check(c->count < 16, "Contact callback exceeded fixture capacity");
        check(fabsf(b3Length(result[i].plane.normal) - 1.0f) < 0.001f, "Contact normal is not a unit vector");
        c->planes[c->count++] = (b3CollisionPlane){.plane = result[i].plane, .pushLimit = FLT_MAX, .clipVelocity = true};
    }
    return true;
}

static Contacts contacts_at(b3WorldId world, b3Vec3 origin)
{
    Contacts contacts = {0};
    b3World_CollideMover(world, origin, &mover, b3DefaultQueryFilter(), collect, &contacts);
    return contacts;
}

static float cast(b3WorldId world, b3Vec3 origin, b3Vec3 movement)
{
    return b3World_CastMover(world, origin, &mover, movement, b3DefaultQueryFilter(), NULL, NULL);
}

static void filter_and_world_edits(void)
{
    b3WorldId world = world_new();
    b3BodyId near_body = body_at(world, (b3Vec3){2, 1, 0});
    b3ShapeId near_shape = box_on(near_body, (b3Vec3){0.1f, 1, 1}, 2);
    b3BodyId far_body = body_at(world, (b3Vec3){4, 1, 0});
    box_on(far_body, (b3Vec3){0.1f, 1, 1}, 4);
    b3Vec3 motion = {6, 0, 0};
    b3QueryFilter filter = b3DefaultQueryFilter();
    float near = cast(world, b3Vec3_zero, motion);
    filter.maskBits = 4;
    float masked = b3World_CastMover(world, b3Vec3_zero, &mover, motion, filter, NULL, NULL);
    float skipped = b3World_CastMover(world, b3Vec3_zero, &mover, motion, b3DefaultQueryFilter(), ignore_shape, &near_shape);
    check(near > 0.25f && near < 0.28f, "First wall should limit cast");
    check(masked > 0.59f && masked < 0.62f && fabsf(masked - skipped) < 0.001f, "Mask and callback should both skip the first wall");
    b3Body_SetTransform(near_body, (b3Vec3){2, 1, 3}, b3Quat_identity);
    check(fabsf(cast(world, b3Vec3_zero, motion) - masked) < 0.001f, "Moving a blocker clear must update the cast");
    b3DestroyBody(far_body);
    check(cast(world, b3Vec3_zero, motion) == 1.0f, "Removing the remaining blocker must clear the cast");
    b3DestroyWorld(world);
}

static void touching_and_far_origin(void)
{
    float fractions[2];
    for (int i = 0; i < 2; ++i) {
        float shift = i ? 10000.0f : 0.0f;
        b3WorldId world = world_new();
        box_on(body_at(world, (b3Vec3){shift + 1.1f, 1, shift}), (b3Vec3){0.1f, 1, 10}, 1);
        b3Vec3 touching = {shift + 0.7f, 0, shift};
        check(cast(world, touching, (b3Vec3){0, 0, 3}) == 1.0f, "Tangential motion must clear the touching wall");
        check(cast(world, touching, (b3Vec3){-1, 0, 0}) == 1.0f, "Motion away from the touching wall must clear");
        check(cast(world, touching, (b3Vec3){1, 0, 0}) < 0.02f, "Inward motion must stop near the touching wall");
        fractions[i] = cast(world, (b3Vec3){shift, 0, shift}, (b3Vec3){3, 0, 0});
        b3DestroyWorld(world);
    }
    check(fractions[0] > 0.22f && fractions[0] < 0.25f, "Near-origin cast did not hit the wall");
    check(fabsf(fractions[0] - fractions[1]) < 0.001f, "Translated fixture changed cast fraction");
}

static void plane_limits_and_velocity(void)
{
    b3CollisionPlane planes[] = {
        {.plane = {{1, 0, 0}, 0.1f}, .pushLimit = 0.025f, .clipVelocity = false},
        {.plane = {{0, 0, 1}, 0.1f}, .pushLimit = FLT_MAX, .clipVelocity = true}
    };
    b3PlaneSolverResult result = b3SolvePlanes(b3Vec3_zero, planes, 2);
    b3Vec3 inward = b3ClipVector((b3Vec3){-2, 3, -4}, planes, 2);
    b3Vec3 outward = b3ClipVector((b3Vec3){2, 3, 4}, planes, 2);
    check(fabsf(result.delta.x - 0.025f) < 0.001f && result.delta.z > 0.09f, "Soft and hard planes must differ in correction");
    check(inward.x == -2 && inward.y == 3 && inward.z == 0, "Only the active clipping plane should remove inward velocity");
    check(outward.x == 2 && outward.y == 3 && outward.z == 4, "Outward velocity must survive clipping");
}

// Box3D v0.1.0 test/test_mover.c, GamePlanes (Erin Catto, MIT).
static void game_planes(void)
{
    b3CollisionPlane planes[] = {
        {.plane = {{0.0f, -0.23941046f, 0.970918416f}, 0.390724182f}, .pushLimit = FLT_MAX},
        {.plane = {{0.0f, 0.0f, 1.0f}, 1.49998093f}, .pushLimit = FLT_MAX}
    };
    const b3Vec3 start = {-2.5390625f, 0.0f, -73.6880798f};
    for (int i = 0; i < 2; ++i) {
        planes[i].plane.offset -= b3Dot(planes[i].plane.normal, start);
    }
    b3PlaneSolverResult result = b3SolvePlanes(b3Vec3_zero, planes, 2);
    check(result.iterationCount == 20, "GamePlanes should exhaust the 20 Box3D solver iterations");
}

static void transformed_support(void)
{
    b3WorldId world = world_new();
    b3BodyId body = body_at(world, b3Vec3_zero);
    box_on(body, (b3Vec3){1, 0.25f, 1}, 1);
    b3Vec3 feet = {5, 1.22f, 0};
    b3BodyPlaneResult planes[4];
    b3QueryFilter filter = b3DefaultQueryFilter();
    int before = b3Body_CollideMover(body, planes, 4, feet, &mover, filter, b3Body_GetTransform(body));
    b3WorldTransform moved = {{5, 1, 0}, b3Quat_identity};
    int after = b3Body_CollideMover(body, planes, 4, feet, &mover, filter, moved);
    check(before == 0 && after == 1, "Per-body contact query must use the supplied transform");
    check(planes[0].result.plane.normal.y > 0.99f && planes[0].result.plane.offset > 0.02f,
          "Moved platform must produce an upward support plane");
    check(contacts_at(world, feet).count == 0, "Hypothetical transform must leave the world unchanged");
    b3DestroyWorld(world);
}

static void primitive_overlap(void)
{
    b3WorldId world = world_new();
    b3BodyId sphere_body = body_at(world, (b3Vec3){0.4f, 0.8f, 0});
    b3BodyId capsule_body = body_at(world, (b3Vec3){3.4f, 0, 0});
    b3ShapeDef def = b3DefaultShapeDef();
    const b3Sphere sphere = {{0, 0, 0}, 0.45f};
    const b3Capsule capsule = {{0, 0.3f, 0}, {0, 1.3f, 0}, 0.45f};
    b3CreateSphereShape(sphere_body, &def, &sphere);
    b3CreateCapsuleShape(capsule_body, &def, &capsule);
    for (int i = 0; i < 2; ++i) {
        b3Vec3 origin = {3.0f * i, 0, 0};
        Contacts contacts = contacts_at(world, origin);
        check(contacts.count > 0, "Deep primitive overlap should produce a plane");
        b3PlaneSolverResult correction = b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count);
        check(correction.delta.x < -0.3f, "Deep overlap should push away from the primitive");
        Contacts after = contacts_at(world, b3Add(origin, correction.delta));
        for (int j = 0; j < after.count; ++j) {
            check(after.planes[j].plane.offset < 0.007f, "Primitive overlap still exceeds the contact allowance");
        }
    }
    b3DestroyWorld(world);
}

static void triangle_ramp(void)
{
    b3WorldId world = world_new();
    b3Vec3 vertices[] = {{-2, 0, -2}, {-2, 0, 2}, {2, 2, -2}, {2, 2, 2}};
    int32_t indices[] = {0, 1, 2, 1, 3, 2};
    b3MeshDef mesh_def = {.vertices = vertices, .indices = indices, .vertexCount = 4, .triangleCount = 2, .identifyEdges = true};
    b3MeshData* mesh = b3CreateMesh(&mesh_def, NULL, 0);
    check(mesh != NULL, "Ramp mesh should be valid");
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3CreateMeshShape(body_at(world, b3Vec3_zero), &shape_def, mesh, (b3Vec3){1, 1, 1});
    for (int i = 0; i < 2; ++i) {
        b3Vec3 start = {0, 3, i ? 1.0f : -1.0f};
        b3Vec3 down = {0, -4, 0};
        float fraction = cast(world, start, down);
        check(fraction > 0.47f && fraction < 0.51f, "Downward cast must hit both triangles of the ramp");
        b3Vec3 feet = b3MulAdd(start, fraction, down);
        Contacts contacts = contacts_at(world, feet);
        check(contacts.count >= 1, "Ramp hit must expose a contact plane");
        check(contacts.planes[0].plane.normal.y > 0.85f && contacts.planes[0].plane.normal.x < -0.4f,
              "Ramp plane must have the correct upward and downhill components");
    }
    b3DestroyWorld(world);
    b3DestroyMesh(mesh);
}

int main(void)
{
    filter_and_world_edits();
    touching_and_far_origin();
    plane_limits_and_velocity();
    game_planes();
    transformed_support();
    primitive_overlap();
    triangle_ramp();
    puts("7 native scenario groups passed");
    return EXIT_SUCCESS;
}
