#ifdef _MSC_VER
#define _CRT_SECURE_NO_WARNINGS
#endif

#include <float.h>
#include <math.h>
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
    b3ShapeId ignored;
} Contacts;

typedef struct {
    b3Vec3 position;
    float first_fraction;
    int casts;
    int contacts;
    float max_correction;
    float max_residual_overlap;
    bool cast_limit_reached;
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

static b3BodyId add_box(b3WorldId world, b3Vec3 min, b3Vec3 max, float yaw)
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
    return body;
}

static bool collect_planes(b3ShapeId shape, const b3PlaneResult* results, int count, void* context)
{
    Contacts* contacts = context;
    if (B3_ID_EQUALS(shape, contacts->ignored)) return true;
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

static Contacts query_contacts(b3WorldId world, const b3Capsule* capsule, b3Vec3 position, b3ShapeId ignored)
{
    Contacts contacts = {.ignored = ignored};
    b3World_CollideMover(world, position, capsule, b3DefaultQueryFilter(), collect_planes, &contacts);
    return contacts;
}

static bool include_shape(b3ShapeId shape, void* context)
{
    b3ShapeId ignored = *(const b3ShapeId*)context;
    return !B3_ID_EQUALS(shape, ignored);
}

static Step move_with_budget(b3WorldId world, const b3Capsule* capsule, b3Vec3 position,
                             b3Vec3 remaining, bool trace, int cast_budget, b3ShapeId ignored)
{
    const float min_motion = 1e-6f;
    Step step = {.position = position, .first_fraction = 1.0f};
    for (int i = 0; i < cast_budget; ++i) {
        float fraction = 1.0f;
        if (b3LengthSquared(remaining) > min_motion * min_motion) {
            fraction = b3World_CastMover(world, step.position, capsule, remaining, b3DefaultQueryFilter(),
                                        B3_IS_NULL(ignored) ? NULL : include_shape, &ignored);
            ++step.casts;
        }
        if (i == 0) {
            step.first_fraction = fraction;
        }
        step.position = b3MulAdd(step.position, fraction, remaining);
        Contacts contacts = query_contacts(world, capsule, step.position, ignored);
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
        contacts = query_contacts(world, capsule, step.position, ignored);
        b3SolvePlanes(unspent, contacts.planes, contacts.count);
        remaining = b3ClipVector(unspent, contacts.planes, contacts.count);
        if (b3LengthSquared(remaining) <= min_motion * min_motion ||
            (fraction == 0.0f && b3LengthSquared(b3Sub(remaining, unspent)) <= min_motion * min_motion)) {
            break;
        }
        step.cast_limit_reached = i + 1 == cast_budget;
    }

    if (trace) {
        Contacts final = query_contacts(world, capsule, step.position, ignored);
        for (int i = 0; i < final.count; ++i) {
            step.max_residual_overlap = b3MaxFloat(step.max_residual_overlap, final.planes[i].plane.offset);
        }
    }
    return step;
}

static Step move(b3WorldId world, const b3Capsule* capsule, b3Vec3 position, b3Vec3 remaining, bool trace)
{
    return move_with_budget(world, capsule, position, remaining, trace, max_casts, b3_nullShapeId);
}

static b3ShapeId add_actor(b3WorldId world, const b3Capsule* capsule, b3Vec3 position)
{
    b3BodyDef body_def = b3DefaultBodyDef();
    body_def.type = b3_kinematicBody;
    body_def.position = position;
    b3BodyId body = b3CreateBody(world, &body_def);
    b3ShapeDef shape_def = b3DefaultShapeDef();
    return b3CreateCapsuleShape(body, &shape_def, capsule);
}

static Step replay_step(b3WorldId world, const b3Capsule* capsule, b3Vec3 position, b3Vec3 desired,
                        int budget, b3ShapeId actor)
{
    Step step = move_with_budget(world, capsule, position, desired, true, budget, actor);
    if (B3_IS_NON_NULL(actor)) {
        b3Body_SetTransform(b3Shape_GetBody(actor), step.position, b3Quat_identity);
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

EMSCRIPTEN_KEEPALIVE uint64_t mover_replay_box(float x0, float y0, float z0,
                                              float x1, float y1, float z1, float yaw)
{
    return b3StoreBodyId(add_box(probe_world, (b3Vec3){x0, y0, z0}, (b3Vec3){x1, y1, z1}, yaw));
}

EMSCRIPTEN_KEEPALIVE void mover_replay_edit(uint64_t body, float x, float y, float z, float yaw)
{
    b3Body_SetTransform(b3LoadBodyId(body), (b3Vec3){x, y, z}, b3MakeQuatFromAxisAngle(b3Vec3_axisY, -yaw));
}

EMSCRIPTEN_KEEPALIVE void mover_replay_rebuild(void)
{
    b3World_RebuildStaticTree(probe_world);
}

EMSCRIPTEN_KEEPALIVE uint64_t mover_replay_actor(float x, float y, float z)
{
    return b3StoreShapeId(add_actor(probe_world, &probe_capsule, (b3Vec3){x, y, z}));
}

EMSCRIPTEN_KEEPALIVE const float* mover_replay_crowd_step(float x, float y, float z, float dx, float dy, float dz,
                                                         int budget, uint64_t actor)
{
    static float output[9];
    if (budget < 1 || budget > max_casts) fail("Invalid replay cast budget");
    Step step = replay_step(probe_world, &probe_capsule, (b3Vec3){x, y, z}, (b3Vec3){dx, dy, dz}, budget,
                            b3LoadShapeId(actor));
    output[0] = step.position.x;
    output[1] = step.position.y;
    output[2] = step.position.z;
    output[3] = step.first_fraction;
    output[4] = (float)step.casts;
    output[5] = (float)step.contacts;
    output[6] = step.max_correction;
    output[7] = step.max_residual_overlap;
    output[8] = (float)step.cast_limit_reached;
    return output;
}

EMSCRIPTEN_KEEPALIVE const float* mover_replay_step(float x, float y, float z, float dx, float dy, float dz, int budget)
{
    return mover_replay_crowd_step(x, y, z, dx, dy, dz, budget, 0);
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
typedef struct {
    int box;
    b3Vec3 center;
    float yaw;
} BoxEdit;

static void* allocate(size_t count, size_t item_size)
{
    void* memory = calloc(count, item_size);
    if (memory == NULL) fail("Could not allocate replay data");
    return memory;
}

static void replay(bool crowd_mode)
{
    int box_count, actor_count, tick_count, budget;
    float radius, height;
    if (scanf("%d%d%d%d%f%f", &box_count, &actor_count, &tick_count, &budget, &radius, &height) != 6 ||
        box_count < 1 || box_count > 10000 || actor_count < 1 || actor_count > 1024 ||
        tick_count < 1 || tick_count > 10000 || budget < 1 || budget > max_casts ||
        !isfinite(radius) || !isfinite(height) || radius <= 0.0f || height <= 2.0f * radius) {
        fail("Invalid replay header");
    }
    int peer_contacts = 0;
    if (crowd_mode && (scanf("%d", &peer_contacts) != 1 || (peer_contacts != 0 && peer_contacts != 1))) {
        fail("Invalid replay crowd flags");
    }

    b3BodyId* bodies = allocate((size_t)box_count, sizeof(*bodies));
    BoxEdit* edits = allocate((size_t)box_count, sizeof(*edits));
    b3Vec3* positions = allocate((size_t)actor_count, sizeof(*positions));
    b3Vec3* desired = allocate((size_t)actor_count, sizeof(*desired));
    Step* results = allocate((size_t)actor_count, sizeof(*results));
    int* release_ticks = crowd_mode ? allocate((size_t)actor_count, sizeof(*release_ticks)) : NULL;
    b3ShapeId* actors = peer_contacts != 0 ? allocate((size_t)actor_count, sizeof(*actors)) : NULL;
    b3Capsule capsule = {{0, radius, 0}, {0, height - radius, 0}, radius};
    b3WorldDef def = b3DefaultWorldDef();
    b3WorldId world = b3CreateWorld(&def);
    for (int i = 0; i < box_count; ++i) {
        b3Vec3 min = read_vec();
        b3Vec3 max = read_vec();
        float yaw;
        if (scanf("%f", &yaw) != 1 || !isfinite(yaw) || min.x >= max.x || min.y >= max.y || min.z >= max.z) {
            fail("Invalid replay box");
        }
        bodies[i] = add_box(world, min, max, yaw);
    }
    for (int i = 0; i < actor_count; ++i) {
        positions[i] = read_vec();
        if (crowd_mode && (scanf("%d", release_ticks + i) != 1 || release_ticks[i] < 0 || release_ticks[i] >= tick_count)) {
            fail("Invalid replay actor release tick");
        }
    }

    for (int tick = 0; tick < tick_count; ++tick) {
        int edit_count, rebuild;
        if (scanf("%d%d", &edit_count, &rebuild) != 2 || edit_count < 0 || edit_count > box_count ||
            (rebuild != 0 && rebuild != 1)) {
            fail("Invalid replay tick");
        }
        for (int i = 0; i < edit_count; ++i) {
            BoxEdit* edit = edits + i;
            if (scanf("%d", &edit->box) != 1 || edit->box < 0 || edit->box >= box_count) fail("Invalid replay box index");
            edit->center = read_vec();
            if (scanf("%f", &edit->yaw) != 1 || !isfinite(edit->yaw)) fail("Invalid replay yaw");
        }
        for (int i = 0; i < actor_count; ++i) desired[i] = read_vec();

        uint64_t started = b3GetTicks();
        for (int i = 0; i < edit_count; ++i) {
            BoxEdit edit = edits[i];
            b3Body_SetTransform(bodies[edit.box], edit.center, b3MakeQuatFromAxisAngle(b3Vec3_axisY, -edit.yaw));
        }
        if (rebuild != 0) b3World_RebuildStaticTree(world);
        double index_ms = b3GetMilliseconds(started);
        started = b3GetTicks();
        // All actors released in this tick enter the world before any mover runs.
        if (actors != NULL) {
            for (int i = 0; i < actor_count; ++i) {
                if (release_ticks[i] == tick) actors[i] = add_actor(world, &capsule, positions[i]);
            }
        }
        // Committing ascending actor IDs immediately exposes each accepted pose to later actors.
        for (int i = 0; i < actor_count; ++i) {
            if (crowd_mode && release_ticks[i] > tick) {
                results[i] = (Step){.position = positions[i], .first_fraction = 1.0f};
                continue;
            }
            b3ShapeId actor = actors != NULL ? actors[i] : b3_nullShapeId;
            results[i] = replay_step(world, &capsule, positions[i], desired[i], budget, actor);
            positions[i] = results[i].position;
        }
        double movers_ms = b3GetMilliseconds(started);
        printf("T %d %.9g %.9g\n", tick, index_ms, movers_ms);
        for (int i = 0; i < actor_count; ++i) {
            const Step* step = results + i;
            printf("A %.9g %.9g %.9g %.9g %d %d %.9g %.9g %d\n",
                   step->position.x, step->position.y, step->position.z, step->first_fraction,
                   step->casts, step->contacts, step->max_correction, step->max_residual_overlap, step->cast_limit_reached);
        }
    }
    int extra;
    do { extra = getchar(); } while (extra == ' ' || extra == '\t' || extra == '\r' || extra == '\n');
    if (extra != EOF) fail("Unexpected trailing replay data");
    b3DestroyWorld(world);
    free(actors);
    free(release_ticks);
    free(results);
    free(desired);
    free(positions);
    free(edits);
    free(bodies);
}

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
    if (argc == 2 && strcmp(argv[1], "--replay") == 0) {
        replay(false);
        return EXIT_SUCCESS;
    }
    if (argc == 2 && strcmp(argv[1], "--replay-crowd") == 0) {
        replay(true);
        return EXIT_SUCCESS;
    }
    bool run_benchmark = argc == 2 && strcmp(argv[1], "--benchmark") == 0;
    if (argc != 1 && !run_benchmark) {
        fail("Usage: character-mover-reference [--benchmark|--replay|--replay-crowd]");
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
