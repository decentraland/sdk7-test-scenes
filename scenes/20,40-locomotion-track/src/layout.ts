import { Vector3 } from '@dcl/sdk/math'

// All positions are scene-relative metres: x grows east, z grows north, (0, 0) is the south-west corner of the
// base parcel 20,40.
export const BASE_PARCEL = { x: 20, y: 40 }
export const PARCEL_SIZE = 16

// Open track: parcels 20..27 x 40..47, no colliders. The spawn is its centre, 64 m from every edge.
export const TRACK_SIZE = 128
// Geometry course east of the track: parcels 28..29 x 40..47.
export const SIDE_MIN_X = TRACK_SIZE
export const SIDE_MAX_X = TRACK_SIZE + 2 * PARCEL_SIZE

// Must match the default spawn point in scene.json.
export const SPAWN = Vector3.create(64, 0, 64)

// The grid texture is one 10 m tile; the ground planes repeat it so a 10 m line runs through the spawn.
export const GRID_TILE = 10

// Every course feature starts 2 m east of the track edge and faces the track: the player walks east into stairs and
// slopes and walks west off the ledges, landing on the open track.
export const COURSE_FRONT_X = SIDE_MIN_X + 2

// Ledges: platforms 10 m deep (x 130..140) and 4 m wide with a vertical west face at x = 130. The named spawn point
// `ledge-<height>` in scene.json stands 1 m from that edge, facing west.
export const LEDGE_DEPTH = 10
export const LEDGE_WIDTH = 4
export const LEDGES = [
  { height: 0.5, zMin: 2 },
  { height: 1, zMin: 8 },
  { height: 2, zMin: 14 },
  { height: 3, zMin: 20 },
  { height: 4.7, zMin: 26 },
  { height: 10, zMin: 32 }
]

// Stairs: six steps with a 0.5 m tread rising east from x = 130, the top step 2 m deep; 3 m wide, 1 m apart.
export const STAIR_STEPS = 6
export const STAIR_TREAD = 0.5
export const STAIR_TOP_DEPTH = 2
export const STAIR_WIDTH = 3
export const STAIR_RISERS = [0.1, 0.2, 0.3, 0.35, 0.4, 0.5, 0.6]
export const STAIRS_Z_MIN = 40
export const STAIRS_PITCH = 4

// Slopes: ramps rising east to a shared plateau 3 m high at x 148..152; 2.4 m wide, 0.4 m apart. The bottom of a
// ramp is 3 / tan(angle) m west of the plateau.
export const SLOPE_RISE = 3
export const SLOPE_CREST_X = 148
export const PLATEAU_DEPTH = 4
export const SLOPE_WIDTH = 2.4
export const SLOPE_ANGLES = [10, 20, 30, 40, 45, 46, 47, 50, 60, 70, 80]
export const SLOPES_Z_MIN = 70
export const SLOPES_PITCH = 2.8

// Wall for collision tests: 24 m long along z, 3 m high, its west face 20 m east of the track edge.
export const WALL = { x: 150, zMin: 103, zMax: 127, height: 3, thickness: 0.5 }

// Slide course: long steep slabs, V troughs, a pit and edge checks for sliding down steep faces. It uses the free
// ground east of the stairs (x 136..158, z 40..67) and east of the slopes plateau (x 154..159, z 72..88). Unity
// Explorer's capsule is 0.3 m in radius and stands on faces up to 46 degrees.
//
// Every collider's axis-aligned bounds stay inside the scene (x 0..160): Unity Explorer turns off a primitive collider
// whose bounds cross the scene edge, and a steep slab's box reaches past its crest by its thickness.

// Tower the slabs hang from: its west face x = 152 is the crest of every slab.
export const SLIDE_TOWER = { xMin: 152, xMax: 158, height: 12, zMin: 40, zMax: 56 }
export const SLIDE_WIDTH = 2.4
// Slabs from the tower top to 0.2 m below the ground, 2.4 m wide, 0.8 m apart. The surface is 12.2 / sin(angle) m
// long: 16.7 m at 47 degrees, 12.2 m at 85.
export const SLIDE_LANES = [
  { angle: 47, zMin: 40.4 },
  { angle: 60, zMin: 43.6 },
  { angle: 80, zMin: 46.8 },
  { angle: 85, zMin: 50 }
]
// A 3 m slab at 85 degrees hanging from the tower top: the slide ends 9 m above the ground and turns into a fall.
export const SLIDE_DROP = { angle: 85, length: 3, zMin: 53.2 }

// V troughs: two faces meet at a line on the ground at x = 152 and rise to plateaus 3 m high. The trough runs north,
// open at both ends.
export const TROUGH_APEX_X = 152
export const TROUGH_RIM = 3
export const TROUGH_PLATEAU_WEST_X = 147
export const TROUGH_PLATEAU_EAST_X = 157
export const TROUGHS = [
  { west: 60, east: 60, zMin: 58, zMax: 62 },
  { west: 60, east: 85, zMin: 63, zMax: 67 }
]

// Pit: four 60 degree faces meet at a point on the ground and rise to a ring 3 m high and 2.5 m wide.
export const PIT = { x: 141, z: 62.5, angle: 60, rim: 3, ring: 2.5 }

// Edges: a ledge 1 m high and a step 0.25 m high (under Unity Explorer's 0.3 m step offset), each with a vertical
// west face at x = 154. Standing on such an edge must not count as standing on a steep face.
export const EDGE_LEDGE = { xMin: 154, xMax: 159, height: 1, zMin: 72, zMax: 78 }
export const EDGE_STEP = { xMin: 154, xMax: 159, height: 0.25, zMin: 82, zMax: 88 }

// Moving platforms: boxes the player can ride, in the free ground east of the ledges (x 141..159.5, z 2.5..37.5).
// Each is 3 x 3 m and 0.3 m thick; its lowest stop puts the top 0.3 m above the ground, under Unity Explorer's
// 0.35 m step offset, so the player steps on. Points are the centre of the top face. Every platform loops on the
// wall clock, so all clients see the same phase. Speeds are along the path, in m/s.
export const PLATFORM_SIZE = 3
export const PLATFORM_THICKNESS = 0.3
export const PLATFORM_TOP = 0.3
// Lanes running north, west to east; the lift and, north of it, the diagonal share one.
export const PLATFORM_HORIZONTAL_X = 142.5
export const PLATFORM_LIFT_X = 146.1
export const PLATFORM_SWITCHES_X = 149.7
// The path-changing platform turns between two lines, x 154 and x 158.
export const PLATFORM_TURNS_WEST_X = 154
export const PLATFORM_TURNS_EAST_X = 158
// Where the lanes start; their signs stand 2 m south of it.
export const PLATFORMS_Z_MIN = 4
