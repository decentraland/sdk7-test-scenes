import { spawnSync } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { DEFAULT_QUERY_FILTER, createFindNearestPolyResult, findNearestPoly } from 'navcat'
import { reflectZ, SNAP_EXTENTS, withinSnap } from '../src/navmesh/geometry'
import type { Point, Route } from '../src/navmesh/types'
import { createNavcatNavigatorFromMesh } from '../src/navigation'
import { findNavcatPathWithShortcut } from '../src/navigation-any-angle'
import { createDirectRoom, createPlanarNavMesh } from '../src/procedural/direct-room'
import { AGENT_RADII, generateRound, ROUND_SEEDS, slabSurface, toWorld, type Profile, type Slab } from '../src/procedural/layout'
import { distance } from '../src/procedural/routes'

type Triangle = [number, number, number]
type Query = { id: string; start: Point; goal: Point; reachable: boolean }
type NativeRoute = { points: Point[]; portals: string[] }
type LandmassRow = {
  seed: number; profile: Profile; buildMs: number; closeToRouteMs: number; gatePortal: string
  open: NativeRoute; closed: NativeRoute; removedUnreachable: boolean; restored: NativeRoute
}

const dir = resolve('.comparison/procedural-native')
const radius = AGENT_RADII.scout
const vertices: Point[] = []
const indices = new Map<string, number>()
const triangles: Triangle[] = []
const slabs: Slab[] = []
const xs = [1, 2.8, 4, 7.8, 9, 11.6, 13.4, 15]
const zs = [2, 2.8, 4, 8.3, 10.2, 12]
function vertex(x: number, z: number) {
  const key = x + ',' + z
  const existing = indices.get(key)
  if (existing !== undefined) return existing
  const i = vertices.length
  vertices.push([x, 0, z])
  indices.set(key, i)
  return i
}
for (let x = 0; x < xs.length - 1; x++) {
  for (let z = 0; z < zs.length - 1; z++) {
    if ((x === 2 && z === 2) || x === 5 || (x === 6 && z !== 4)) continue
    const [x0, x1, z0, z1] = [xs[x], xs[x + 1], zs[z], zs[z + 1]]
    slabs.push({ x0, x1, z0, z1, y0: 0, y1: 0 })
    const a = vertex(x0, z0)
    const b = vertex(x0, z1)
    const c = vertex(x1, z1)
    const d = vertex(x1, z0)
    if ((x + z) % 2) triangles.push([a, b, d], [b, c, d])
    else triangles.push([a, b, c], [a, c, d])
  }
}
const queries: Query[] = [
  { id: 'Across the offset island', start: [2.15, 0, 5.7], goal: [10.6, 0, 6.4], reachable: true },
  { id: 'Same-side shortcut', start: [1.7, 0, 3.4], goal: [9.4, 0, 3.1], reachable: true },
  { id: 'Around the lower corner', start: [2.4, 0, 6.1], goal: [6.4, 0, 9.7], reachable: true },
  { id: 'Across both diagonal bands', start: [2, 0, 10], goal: [10.8, 0, 3], reachable: true },
  { id: 'Disconnected platform', start: [2, 0, 10], goal: [14.2, 0, 11], reachable: false }
]

function native(tool: string, fixture: string, output: string, flags: string[] = []) {
  const args = ['run', '--locked', '--release', '--manifest-path', 'tools/' + tool + '/Cargo.toml', '--', ...flags, fixture, output]
  const result = spawnSync('cargo', args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(tool + ' reference exited with ' + result.status)
}

function pathLength(points: Point[]) {
  return points.slice(1).reduce((total, point, i) => total + distance(points[i], point), 0)
}

function inFixture(point: Point) {
  const cross = (a: Point, b: Point) => (b[0] - a[0]) * (point[2] - a[2]) - (b[2] - a[2]) * (point[0] - a[0])
  return triangles.some(([ai, bi, ci]) => {
    const a = vertices[ai]
    const b = vertices[bi]
    const c = vertices[ci]
    const edges = [cross(a, b), cross(b, c), cross(c, a)]
    return edges.every((sign) => sign <= .0001) || edges.every((sign) => sign >= -.0001)
  })
}

function validate(query: Query, points: Point[] | null) {
  if (!points) {
    if (query.reachable) throw new Error(query.id + ': a reachable goal returned no route.')
    return
  }
  if (!query.reachable || !points.length || distance(points[0], query.start) > .005 ||
      distance(points[points.length - 1], query.goal) > .005) {
    throw new Error(query.id + ': route endpoints differ from the shared fixture.')
  }
  for (let i = 1; i < points.length; i++) {
    const [x, , z] = points[i - 1]
    const [endX, , endZ] = points[i]
    const samples = Math.max(1, Math.ceil(distance(points[i - 1], points[i]) / .02))
    for (let sample = 0; sample <= samples; sample++) {
      const t = sample / samples
      if (!inFixture([x + (endX - x) * t, 0, z + (endZ - z) * t])) {
        throw new Error(query.id + ': a route crosses outside the shared triangles.')
      }
    }
  }
}

const maze = createPlanarNavMesh(vertices, triangles, radius)
const navigator = createNavcatNavigatorFromMesh(maze)

function shortcut(from: Point, to: Point): Route {
  const a = findNearestPoly(createFindNearestPolyResult(), maze, reflectZ(from), SNAP_EXTENTS, DEFAULT_QUERY_FILTER)
  const b = findNearestPoly(createFindNearestPolyResult(), maze, reflectZ(to), SNAP_EXTENTS, DEFAULT_QUERY_FILTER)
  const route = a.success && b.success && findNavcatPathWithShortcut(maze, a, b, DEFAULT_QUERY_FILTER, 30)
  return route
    ? { status: 'complete', points: route.path.map(({ position }) => reflectZ(position)) }
    : { status: 'unreachable', points: [] }
}

function measure(local: (from: Point, to: Point) => Route, query: Query) {
  const run = () => local(query.start, query.goal)
  const route = run()
  const points = route.status === 'complete' ? route.points : null
  validate(query, points)
  for (let i = 0; i < 24; i++) run()
  const timings = Array.from({ length: 128 }, () => {
    const started = performance.now()
    run()
    return performance.now() - started
  }).sort((a, b) => a - b)
  return { points, length: points && pathLength(points), p95Ms: timings[Math.ceil(timings.length * .95) - 1] }
}

function instance(seed: number, profile: Profile) {
  const round = generateRound(seed)
  const radius = AGENT_RADII[profile]
  const mesh = createDirectRoom(profile)
  const [tile] = Object.values(mesh.tiles)
  const vertices = Array.from({ length: tile.vertices.length / 3 }, (_, i) => {
    const n = 3 * i
    return reflectZ([tile.vertices[n], tile.vertices[n + 1], tile.vertices[n + 2]])
  })
  const shelf = round.slabs.find((slab) => slab.y0 === round.isolated.point[1] &&
    round.isolated.point[0] > slab.x0 && round.isolated.point[0] < slab.x1 &&
    round.isolated.point[2] > slab.z0 && round.isolated.point[2] < slab.z1)
  if (!shelf) throw new Error('Missing disconnected support in seed ' + seed)
  return {
    seed, profile, radius, mesh: { vertices, polygons: tile.polys.map((polygon) => polygon.vertices) },
    shelf: { vertices: slabSurface(shelf).vertices, polygons: [[0, 1, 2, 3]] },
    rooms: round.rooms.map((room) => ({
      deck: room.deck, translation: toWorld(room, [0, 0, 0]), rotation: room.rotated ? Math.PI : 0
    })),
    start: round.start.point, goal: round.goal.point, isolated: round.isolated.point,
    gatePortal: round.gatePortal,
    portals: round.portals.filter((portal) => !portal.onlyScout || profile === 'scout').map((portal) => ({
      id: portal.id, from: portal.from.point, to: portal.to.point, waypoints: portal.waypoints, twoWay: portal.twoWay,
      cost: pathLength(portal.waypoints) + (portal.kind === 'lift' ? 1.3 * 3.5 : 0)
    }))
  }
}

await mkdir(dir, { recursive: true })
const polyanyaInput = resolve(dir, 'polyanya-fixture.json')
const polyanyaOutput = resolve(dir, 'polyanya.json')
await writeFile(polyanyaInput, JSON.stringify({ vertices, triangles, queries }))
native('polyanya', polyanyaInput, polyanyaOutput)

const polyanya = JSON.parse(await readFile(polyanyaOutput, 'utf8')) as {
  buildMs: number; rows: { id: string; points: Point[] | null; pathLength: number | null; p95Ms: number }[]
}
const planar = queries.map((query) => {
  const native = polyanya.rows.find(({ id }) => id === query.id)
  if (!native) throw new Error('Missing Polyanya case: ' + query.id)
  validate(query, native.points)
  const plain = measure(navigator.route, query)
  const improved = measure(shortcut, query)
  if (native.pathLength !== null && (native.pathLength > plain.length! + .005 ||
      native.pathLength > improved.length! + .005 ||
      Math.abs(pathLength(native.points!) - native.pathLength) > .005)) {
    throw new Error(query.id + ': Polyanya distance failed the equal-mesh comparison.')
  }
  return { ...query, funnel: plain, shortcut: improved, polyanya: native }
})

const rounds = ROUND_SEEDS.flatMap((_, seed) =>
  (Object.keys(AGENT_RADII) as Profile[]).map((profile) => instance(seed, profile)))
const landmassInput = resolve(dir, 'landmass-fixture.json')
const landmassOutput = resolve(dir, 'landmass.json')
await writeFile(landmassInput, JSON.stringify({ rounds }))
native('landmass', landmassInput, landmassOutput, ['--procedural'])
const islands = JSON.parse(await readFile(landmassOutput, 'utf8')) as LandmassRow[]
if (islands.length !== rounds.length) throw new Error('Incomplete Landmass report.')
for (const row of islands) {
  const round = rounds.find((round) => round.seed === row.seed && round.profile === row.profile)
  if (!round || !row.removedUnreachable || !row.open.portals.includes(round.gatePortal) ||
      [row.open, row.closed, row.restored].some(({ points }) => !withinSnap(points[points.length - 1], round.goal)) ||
      [row.closed, row.restored].some(({ portals }) => portals.includes(round.gatePortal))) {
    throw new Error('Landmass failed its island lifecycle controls for ' + row.seed + '/' + row.profile)
  }
}

await writeFile(resolve(dir, 'report.json'), JSON.stringify({
  recordedUtc: new Date().toISOString(), host: process.platform + ' ' + process.arch, node: process.version,
  polyanyaBuildMs: polyanya.buildMs, planar, islands
}, null, 2) + '\n')
if (process.argv.includes('--write-replays')) {
  const points = (values: Point[] | null) => values?.map((point) => point.map((coordinate) => Number(coordinate.toFixed(5)))) ?? []
  const snapshot = {
    slabs,
    rounds: ROUND_SEEDS.map(({ label }, seed) => {
      const round = generateRound(seed)
      return { label, slabs: round.slabs, start: round.start.point, goal: round.goal.point }
    }),
    planar: planar.map(({ id, start, goal, funnel, shortcut, polyanya }) => ({
      id, start, goal, funnel: points(funnel.points), shortcut: points(shortcut.points), polyanya: points(polyanya.points)
    })),
    islands: islands.map(({ seed, profile, gatePortal, open, closed }) => ({
      seed, profile, gatePortal,
      open: { points: points(open.points), portals: open.portals },
      closed: { points: points(closed.points), portals: closed.portals }
    }))
  }
  const sections = Object.entries(snapshot).map(([key, rows]) =>
    '  ' + key + ': [\n' + rows.map((row) => '    ' + JSON.stringify(row)).join(',\n') + '\n  ]')
  await writeFile('src/procedural/native-replays.ts', "// Generated by pnpm compare:procedural-native --write-replays.\n" +
    "import type { NativeReplays } from './reference-scene'\n\n" +
    'const references: NativeReplays = {\n' + sections.join(',\n') + '\n}\n\nexport default references\n')
}
console.log(planar.length + ' equal-triangle Polyanya controls and ' + islands.length + ' Landmass island lifecycles passed.')
