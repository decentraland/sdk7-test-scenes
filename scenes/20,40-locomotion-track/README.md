# Locomotion Track (20,40)

A flat, open track and a geometry course for measuring player locomotion (walk, jog, run, stops, direction changes,
jumps, ledges, stairs, slopes, walls) frame by frame and comparing explorers against each other.

## Layout

- **Parcels** 20,40 to 29,47 (10 x 8). The open track is 20,40 to 27,47: 128 m x 128 m with no colliders. The
  geometry course is 28,40 to 29,47 (scene x 128 to 160), east of an orange line that marks the track edge.
- **Spawn**: one default spawn point at the exact scene position `(64, 0, 64)`, the track centre (world position
  `(384, 0, 704)`, parcel 24,44), looking north. Every direction has 64 m of open ground, the diagonals about 90 m.
- **Grid**: thin lines every 1 m, stronger every 5 m, white every 10 m, aligned so a 10 m line runs through the spawn.
  Blue lines mark parcel borders; the north-south axis through the spawn is blue, the east-west axis red.
- **Labels**: distance from the spawn every 10 m along each axis (`N 10 m` ... `W 60 m`), the parcel coordinates at
  every parcel centre, and large N/E/S/W letters at the track edges.
- The scene adds no `AvatarModifierArea`, `InputModifier` or `AvatarLocomotionSettings`, so each explorer moves the
  player at its default speeds.

## Geometry course

Every feature starts at scene x = 130, 2 m east of the track edge, and faces the track. All of it is primitive boxes
with box colliders, so every explorer collides with the same shapes. Each item has a ground label at x = 129. The
numbers are in `src/layout.ts`.

Stairs and slopes are coloured against Unity Explorer's defaults (step offset 0.35 m, slope limit 46 degrees): green
below, yellow equal, red above.

| Feature | Scene position | Sizes |
| --- | --- | --- |
| Ledges | x 130..140, 4 m wide, z 2, 8, 14, 20, 26, 32 (south to north) | tops 0.5, 1, 2, 3, 4.7 and 10 m; vertical west edge at x = 130 |
| Stairs | from x = 130 rising east, 3 m wide, z 40, 44 ... 64 | risers 0.1, 0.2, 0.3, 0.35, 0.4, 0.5, 0.6 m; 6 steps, 0.5 m tread, 2 m top step |
| Slopes | rising east to a plateau 3 m high at x 148..152, 2.4 m wide, z 70 to 100.4 every 2.8 m | 10, 20, 30, 40, 45, 46, 47, 50, 60, 70, 80 degrees |
| Wall | x 150..150.5, z 103..127 | 3 m high, 24 m long |

- **Ledges**: walking west off a ledge lands on the open track, so the landing distance can be read off its grid. A
  yellow line marks the edge and a white line on the top marks 1 m back from it.
- **Slopes**: a ramp's bottom is 3 / tan(angle) m west of the plateau (the 10 degree ramp starts at x = 131). Stand on
  the plateau and walk west to step onto a slope from the top.
- Named spawn points (not default) put the player at a feature:

| Spawn point | Position | Facing |
| --- | --- | --- |
| `ledge-0.5`, `ledge-1`, `ledge-2`, `ledge-3`, `ledge-4.7`, `ledge-10` | `(131, height, 4 / 10 / 16 / 22 / 28 / 34)`: on the ledge, 1 m from its edge | west |
| `stairs` | `(129, 0, 53.5)`: before the 0.35 m stairs | east |
| `slopes` | `(129, 0, 85.2)`: before the 46 degree ramp | east |
| `slopes-top` | `(150, 3, 85.2)`: on the plateau above the 46 degree ramp | west |
| `wall` | `(138, 0, 115)` | east |

## Slide course

Faces steeper than the slope limit, for checking how the player slides down them, comes to rest between two of them
and stands on an edge. It sits east of the stairs and of the slopes plateau. All faces are red; the numbers are in
`src/layout.ts`.

| Feature | Scene position | Sizes |
| --- | --- | --- |
| Slide lanes | slabs falling west from a tower top 12 m high (tower x 152..158, z 40..56); 2.4 m wide, z 40.4, 43.6, 46.8, 50 | 47, 60, 80 and 85 degrees, from the tower top to the ground: 16.7 m of face at 47 degrees, 12.2 m at 85 |
| Slide into a drop | slab at z 53.2..55.6 on the same tower | 85 degrees, 3 m of face; it ends 9 m above the ground, so the slide turns into a fall |
| V troughs | two faces meeting on the ground along x = 152, running north, between plateaus 3 m high | 60/60 degrees at z 58..62, 60/85 degrees at z 63..67 |
| Pit | four faces meeting at a point on the ground at (141, 62.5), inside a ring 3 m high | 60 degrees; ring x 136.8..145.2, z 58.3..66.7 |
| Edges | a ledge 1 m high (z 72..78) and a step 0.25 m high (z 82..88), vertical west face at x = 154 | white lines 0.1, 0.2 and 0.3 m back from the edge |

A capsule 0.3 m in radius comes to rest on both faces of a trough or the pit, clear of the floor: in the 60/60 trough
its bottom is 0.3 m above the floor.

| Spawn point | Position | Facing |
| --- | --- | --- |
| `slide-47`, `slide-60`, `slide-80`, `slide-85`, `slide-85-drop` | `(153, 12, 41.6 / 44.8 / 48 / 51.2 / 54.4)`: on the tower, 1 m from the crest | west |
| `trough-60-60`, `trough-60-85` | `(149.27, 3, 60 / 65)`: on the west plateau, 1 m from the rim | east |
| `trough-60-60-in`, `trough-60-85-in` | `(152, 1, 60)`, `(151.9, 1, 65)`: just above the trough | north |
| `pit` | `(141, 3, 59.77)`: on the ring, 1 m from the south rim | north |
| `pit-in` | `(141, 1, 62.5)`: just above the bottom | north |
| `edge-1-0.3`, `edge-1-0.1`, `edge-1-0` | `(154.3 / 154.1 / 154, 1, 73 / 75 / 77)`: on the ledge, the capsule's axis 0.3, 0.1 and 0 m from the edge | west |
| `step-0.25` | `(152.8, 0, 85)`: before the step | east |
| `step-0.25-edge` | `(154.1, 0.25, 86)`: on the step, 0.1 m from its edge | west |

## Moving platforms

Boxes the player can ride, for watching remote avatars and a self-replica on a moving floor. They use the free ground
east of the ledges (x 141..159.5, z 2.5..35.5). Each platform is 3 x 3 m and 0.3 m thick; at its lowest its top is
0.3 m above the ground, so the player steps on. Each runs a fixed path forever, one linear `Tween` per leg; the phase
comes from the wall clock, so every client shows a platform in the same place. A sign 2 m south of each platform's
first stop names it; the numbers are in `src/layout.ts` and `src/platforms.ts`.

| Platform | Scene position of its top centre | Motion | Cycle |
| --- | --- | --- | --- |
| Horizontal | x 142.5, z 4 to 24, top 0.3 m | north and back at 2 m/s, 1 s at each end | 22 s |
| Lift | x 146.1, z 4, top 0.3 to 6.3 m | up and down at 1.5 m/s, 2 s at the bottom, 1 s at the top | 11 s |
| Diagonal | x 146.1, z 10 to 16, top 0.3 to 6.3 m | 45 degrees up going north and back at 2 m/s, 2 s at the bottom, 1 s at the top | 11.5 s |
| Switches | x 149.7, z 4 to 31, top 0.3 to 6.3 m | 3 m vertical, northward and 45 degree legs at 2 m/s, then the same path back south; 1 s holds at four corners, 2 s at each end | 64.5 s |
| Turns | top 0.3 m, between x 154 and 158, z 4 to 34 | a flat loop, below | 29.3 s |

- **Switches** goes through every switch between vertical, sideways and diagonal legs: north it runs up, sideways,
  down, sideways, diagonal up, up, diagonal down, down, diagonal up, sideways, diagonal down, up, diagonal up, down,
  diagonal down; coming back south reverses each switch, so up into sideways becomes sideways into down. The holds sit
  at corners whose switches also occur elsewhere without a stop.
- **Turns**, from (154, 4): 2 s stop, north 12 m at 1.5 m/s, east 4 m at 1.5 m/s, north 12 m at 4 m/s, 2 s stop,
  west 4 m at 2 m/s, north 6 m at 3 m/s, back south 12 m at 3 m/s without stopping, then on south 18 m at 5 m/s.

| Spawn point | Position | Facing |
| --- | --- | --- |
| `platforms` | `(136, 0, 1)`: south of the ledges, west of the platforms | north-east |

## Readout

A small panel shows the player's scene position, offset from the spawn, horizontal speed (averaged over 0.1 s),
peak speed, heading (0 = north, 90 = east) and distance moved. It updates at most 10 times a second.

- `1`: show or hide the panel (sampling stops while hidden).
- `2`: reset peak speed and distance.
- `3`: the next time of day, in the cycle scene default, night (00:00), morning (07:00), day (12:00), evening (18:00).
  Night to evening set `SkyboxTime`; scene default removes it, so the sky returns to the scene's own noon
  (`skyboxConfig.fixedTime`). The panel shows `scene default` until the first press, then the step it set last.

## Running

Locally: `npm install`, then `npm run start`. With pnpm the SDK needs a hoisted `node_modules`:
`pnpm install --config.node-linker=hoisted`, then `pnpm start`.

Deployed: the scene is in the `sdk7testscenes.dcl.eth` world on the zone environment. Arrive with
`?position=24,44`, for example `decentraland://?dclenv=zone&realm=sdk7testscenes.dcl.eth&position=24,44`; any parcel
of the scene leads to the default spawn point. Inside the world, the chat command
`/goto sdk7testscenes.dcl.eth/24,44/ledge-4.7` lands on a named spawn point; a `/goto` without the world name leaves
the world for Genesis City.

The grid texture `assets/grid-10m.png` is generated by `npm run grid-texture` (pnpm: `pnpm run grid-texture`).
