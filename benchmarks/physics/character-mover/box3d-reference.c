#ifdef _MSC_VER
#define _CRT_SECURE_NO_WARNINGS
#endif

#include <float.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <box3d/box3d.h>
#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#endif

enum { max_planes = 32, max_casts = 5 };

typedef struct {
    b3CollisionPlane planes[max_planes];
    int count;
} Contacts;

typedef struct {
    b3Vec3 position;
    float first_fraction;
    int casts;
    int contacts;
    float max_correction;
    float max_residual_overlap;
} Step;

static void fail(const char* message)
{
    fprintf(stderr, "%s\n", message);
    exit(EXIT_FAILURE);
}

#ifndef __EMSCRIPTEN__
static b3Vec3 read_vec(void)
{
    b3Vec3 v;
    if (scanf("%f%f%f", &v.x, &v.y, &v.z) != 3 || !b3IsValidVec3(v)) {
        fail("Expected a finite xyz vector");
    }
    return v;
}
#endif

static void add_box(b3WorldId world, b3Vec3 min, b3Vec3 max, float yaw)
{
    b3Vec3 half = b3MulSV(0.5f, b3Sub(max, min));
    b3BodyDef body_def = b3DefaultBodyDef();
    body_def.position = b3Add(min, half);
    // Lab yaw rotates the XZ footprint, with the opposite sign to Box3D's Y rotation.
    body_def.rotation = b3MakeQuatFromAxisAngle(b3Vec3_axisY, -yaw);
    b3BodyId body = b3CreateBody(world, &body_def);
    b3ShapeDef shape_def = b3DefaultShapeDef();
    b3BoxHull hull = b3MakeBoxHull(half.x, half.y, half.z);
    b3CreateHullShape(body, &shape_def, &hull.base);
}

static bool collect_planes(b3ShapeId shape, const b3PlaneResult* results, int count, void* context)
{
    (void)shape;
    Contacts* contacts = context;
    for (int i = 0; i < count; ++i) {
        if (b3LengthSquared(results[i].plane.normal) < 0.5f) {
            continue;
        }
        if (contacts->count == max_planes) {
            fail("Contact plane limit exceeded");
        }
        contacts->planes[contacts->count++] = (b3CollisionPlane){
            .plane = results[i].plane, .pushLimit = FLT_MAX, .clipVelocity = true
        };
    }
    return true;
}

static Contacts query_contacts(b3WorldId world, const b3Capsule* capsule, b3Vec3 position)
{
    Contacts contacts = {0};
    b3World_CollideMover(world, position, capsule, b3DefaultQueryFilter(), collect_planes, &contacts);
    return contacts;
}

static Step move(b3WorldId world, const b3Capsule* capsule, b3Vec3 position, b3Vec3 remaining, bool trace)
{
    const float min_motion = 1e-6f;
    Step step = {.position = position, .first_fraction = 1.0f};
    for (int i = 0; i < max_casts; ++i) {
        float fraction = 1.0f;
        if (b3LengthSquared(remaining) > min_motion * min_motion) {
            fraction = b3World_CastMover(world, step.position, capsule, remaining, b3DefaultQueryFilter(), NULL, NULL);
            ++step.casts;
        }
        if (i == 0) {
            step.first_fraction = fraction;
        }
        step.position = b3MulAdd(step.position, fraction, remaining);
        Contacts contacts = query_contacts(world, capsule, step.position);
        step.contacts += contacts.count;
        b3PlaneSolverResult separation = b3SolvePlanes(b3Vec3_zero, contacts.planes, contacts.count);
        step.position = b3Add(step.position, separation.delta);
        step.max_correction = b3MaxFloat(step.max_correction, b3Length(separation.delta));
        if (fraction == 1.0f) {
            break;
        }

        // The application consumes the remaining tangential displacement in this tick.
        // Recast it because sliding can lead to contact with a second surface.
        b3Vec3 unspent = b3MulSV(1.0f - fraction, remaining);
        contacts = query_contacts(world, capsule, step.position);
        b3SolvePlanes(unspent, contacts.planes, contacts.count);
        remaining = b3ClipVector(unspent, contacts.planes, contacts.count);
        if (b3LengthSquared(remaining) <= min_motion * min_motion ||
            (fraction == 0.0f && b3LengthSquared(b3Sub(remaining, unspent)) <= min_motion * min_motion)) {
            break;
        }
    }

    if (trace) {
        Contacts final = query_contacts(world, capsule, step.position);
        for (int i = 0; i < final.count; ++i) {
            step.max_residual_overlap = b3MaxFloat(step.max_residual_overlap, final.planes[i].plane.offset);
        }
    }
    return step;
}

#ifdef __EMSCRIPTEN__
static b3WorldId probe_world;
static b3Capsule probe_capsule;
static b3Vec3 probe_position;

EMSCRIPTEN_KEEPALIVE void mover_open(float radius, float height)
{
    b3WorldDef def = b3DefaultWorldDef();
    probe_world = b3CreateWorld(&def);
    probe_capsule = (b3Capsule){{0, radius, 0}, {0, height - radius, 0}, radius};
}

EMSCRIPTEN_KEEPALIVE void mover_box(float x0, float y0, float z0, float x1, float y1, float z1, float yaw)
{
    add_box(probe_world, (b3Vec3){x0, y0, z0}, (b3Vec3){x1, y1, z1}, yaw);
}

EMSCRIPTEN_KEEPALIVE const b3Vec3* mover_step(float x, float y, float z, float dx, float dy, float dz)
{
    probe_position = move(probe_world, &probe_capsule, (b3Vec3){x, y, z}, (b3Vec3){dx, dy, dz}, false).position;
    return &probe_position;
}

EMSCRIPTEN_KEEPALIVE void mover_close(void)
{
    b3DestroyWorld(probe_world);
}
#else
static void benchmark(int test, b3WorldId world, const b3Capsule* capsule, b3Vec3 start,
                      const b3Vec3* commands, int step_count)
{
    enum { warmups = 2, samples = 20, repeats = 10000 };
    for (int mode = 0; mode < 2; ++mode) {
        for (int sample = -warmups; sample < samples; ++sample) {
            double checksum = 0.0;
            uint64_t ticks = b3GetTicks();
            for (int repeat = 0; repeat < repeats; ++repeat) {
                b3Vec3 position = start;
                for (int i = 0; i < step_count; ++i) {
                    b3Vec3 delta = commands[i];
                    if (mode == 0) {
                        float fraction = b3World_CastMover(world, position, capsule, delta, b3DefaultQueryFilter(), NULL, NULL);
                        position = b3MulAdd(position, fraction, delta);
                    } else {
                        position = move(world, capsule, position, delta, false).position;
                    }
                }
                checksum += position.x + position.y + position.z;
            }
            double nanos = b3GetMilliseconds(ticks) * 1000000.0 / (repeats * step_count);
            if (sample >= 0) {
                printf("%d %d %d %.9g %.9g\n", test, mode, sample, nanos, checksum);
            }
        }
    }
}

int main(int argc, char** argv)
{
    bool run_benchmark = argc == 2 && strcmp(argv[1], "--benchmark") == 0;
    if (argc != 1 && !run_benchmark) {
        fail("Usage: character-mover-reference [--benchmark]");
    }
    int case_count;
    if (scanf("%d", &case_count) != 1 || case_count < 1) {
        fail("Expected a positive fixture count");
    }
    for (int test = 0; test < case_count; ++test) {
        int box_count, step_count;
        float radius, height;
        if (scanf("%d%d%f%f", &box_count, &step_count, &radius, &height) != 4 ||
            box_count < 1 || step_count < 1 || step_count > 10000 || radius <= 0.0f || height <= 2.0f * radius) {
            fail("Invalid fixture header");
        }
        b3Vec3 position = read_vec();
        b3Capsule capsule = {{0, radius, 0}, {0, height - radius, 0}, radius};
        b3WorldDef world_def = b3DefaultWorldDef();
        b3WorldId world = b3CreateWorld(&world_def);
        for (int i = 0; i < box_count; ++i) {
            b3Vec3 min = read_vec();
            b3Vec3 max = read_vec();
            float yaw;
            if (scanf("%f", &yaw) != 1 || min.x >= max.x || min.y >= max.y || min.z >= max.z) {
                fail("Invalid static box");
            }
            add_box(world, min, max, yaw);
        }
        if (run_benchmark) {
            b3Vec3* commands = malloc((size_t)step_count * sizeof(*commands));
            if (commands == NULL) fail("Could not allocate movement commands");
            for (int i = 0; i < step_count; ++i) commands[i] = read_vec();
            benchmark(test, world, &capsule, position, commands, step_count);
            free(commands);
        } else {
            for (int i = 0; i < step_count; ++i) {
                Step step = move(world, &capsule, position, read_vec(), true);
                position = step.position;
                printf("%d %d %.9g %.9g %.9g %.9g %d %d %.9g %.9g\n", test, i,
                       position.x, position.y, position.z, step.first_fraction, step.casts,
                       step.contacts, step.max_correction, step.max_residual_overlap);
            }
        }
        b3DestroyWorld(world);
    }
    return EXIT_SUCCESS;
}
#endif
