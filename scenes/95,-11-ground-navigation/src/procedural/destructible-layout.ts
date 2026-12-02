import type { Point, Surface } from '../navmesh/types'
import type { Rect } from './clearance'

export type XZ = readonly [number, number]
export type Hole = readonly XZ[]
export type BridgePhase = { id: string; label: string; holes: readonly Hole[]; scout: boolean; heavy: boolean }

export const BRIDGE_BOUNDS: Rect = [1, 2, 15, 14]
export const BRIDGE_FROM: Point = [2.5, 0, 8.5]
export const BRIDGE_GOAL: Point = [13.5, 0, 8.5]
export const BRIDGE_SCATTER_FROM: Point = [2.1, 0, 6.1]
export const BRIDGE_SCATTER_GOAL: Point = [13.9, 0, 6.1]
export const BRIDGE_STANDING: Point = [8.5, 0, 8.5]
export const BRIDGE_FOLLOWER: Point = [5.69, 0, 8.5]
export const BRIDGE_RADIUS = { scout: .25, heavy: .55 } as const
export const BRIDGE_PROFILES = ['scout', 'heavy'] as const
export type BridgeProfile = typeof BRIDGE_PROFILES[number]
export type BridgeGeometry = 'exact' | 'cells'

export const bridgeModel = (phase: BridgePhase, geometry: BridgeGeometry) => 'models/destructible-bridge/' + geometry + '-' + phase.id + '.glb'

export const rectHole = ([x0, z0, x1, z1]: Rect): Hole => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const center = rectHole([6, 6, 10, 10])
const merged: Hole = [[5.7, 4.7], [8.2, 3.6], [10.3, 5.5], [7.9, 8.1]]
const narrow = [center, merged, rectHole([7, 2, 9, 10]), rectHole([7, 11, 9, 14])]
const scattered = Array.from({ length: 16 }, (_, i) => {
  const x = 3.25 + 2.7 * (i % 4), z = [3.1, 5.8, 10.3, 12.9][Math.floor(i / 4)]
  return [[x + .1, z - .15], [x + .75, z + .1], [x + .55, z + .85], [x - .15, z + .65]] as Hole
})

export const BRIDGE_PHASES: readonly BridgePhase[] = [
  { id: 'intact', label: 'Intact floor', holes: [], scout: true, heavy: true },
  { id: 'center', label: 'Central hole', holes: [center], scout: true, heavy: true },
  { id: 'merged', label: 'Overlapping damage', holes: [center, merged], scout: true, heavy: true },
  { id: 'narrow', label: 'Scout-only passage', holes: narrow, scout: true, heavy: false },
  { id: 'cut', label: 'Cross-cut collapse', holes: [...narrow, rectHole([7, 10, 9, 11])], scout: false, heavy: false },
  { id: 'scattered', label: 'Restore · scattered fractures', holes: scattered, scout: true, heavy: true }
]

export function bridgeEndpoints(phase: BridgePhase): readonly [Point, Point] {
  return phase.id === 'scattered' ? [BRIDGE_SCATTER_FROM, BRIDGE_SCATTER_GOAL] : [BRIDGE_FROM, BRIDGE_GOAL]
}

const eps = 1e-8
type Edge = readonly [XZ, XZ]
function edges(polygon: Hole): Edge[] {
  return polygon.map((point, i) => [point, polygon[(i + 1) % polygon.length]])
}

export function containsXZ(polygon: Hole, [x, z]: XZ) {
  let inside = false
  for (const [[ax, az], [bx, bz]] of edges(polygon)) {
    if ((az > z) !== (bz > z) && x < ax + (z - az) * (bx - ax) / (bz - az)) inside = !inside
  }
  return inside
}

export function holeBounds(hole: Hole): Rect {
  return [
    Math.min(...hole.map(([x]) => x)), Math.min(...hole.map(([, z]) => z)),
    Math.max(...hole.map(([x]) => x)), Math.max(...hole.map(([, z]) => z))
  ]
}

export function dirtyBridgeRects(previous: readonly Hole[], next: readonly Hole[]) {
  const keys = (holes: readonly Hole[]) => new Set(holes.map((hole) => JSON.stringify(hole)))
  const before = keys(previous), after = keys(next)
  return [
    ...previous.filter((hole) => !after.has(JSON.stringify(hole))),
    ...next.filter((hole) => !before.has(JSON.stringify(hole)))
  ].map(holeBounds)
}

function edgeCrossing([[ax, az], [bx, bz]]: Edge, [[cx, cz], [dx, dz]]: Edge): XZ | undefined {
  const ux = bx - ax, uz = bz - az, vx = dx - cx, vz = dz - cz
  const determinant = ux * vz - uz * vx
  if (Math.abs(determinant) <= eps) return
  const t = ((cx - ax) * vz - (cz - az) * vx) / determinant
  const u = ((cx - ax) * uz - (cz - az) * ux) / determinant
  if (t >= -eps && t <= 1 + eps && u >= -eps && u <= 1 + eps) return [ax + t * ux, az + t * uz]
}

function zAt([[ax, az], [bx, bz]]: Edge, x: number) {
  return az + (x - ax) * (bz - az) / (bx - ax)
}

// Split the support plane along polygon vertices and edge intersections. In each
// open strip, boundary order is fixed, so midpoint membership identifies its spans.
export function bridgeSurfaces(holes: readonly Hole[], bounds = BRIDGE_BOUNDS): Surface[] {
  const [x0, z0, x1, z1] = bounds
  const limits: Edge[] = [[[x0, z0], [x1, z0]], [[x0, z1], [x1, z1]]]
  const cuts = [x0, x1, ...holes.flatMap((hole) => hole.map(([x]) => x))]
  const segments = [...limits, ...holes.flatMap(edges)]
  for (const [i, first] of segments.entries()) {
    for (let j = i + 1; j < segments.length; j++) {
      const hit = edgeCrossing(first, segments[j])
      if (hit) cuts.push(hit[0])
    }
  }
  const xs = cuts.filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b)
    .filter((x, i, all) => i === 0 || x - all[i - 1] > eps)
  const surfaces: Surface[] = []
  for (let i = 1; i < xs.length; i++) {
    const left = xs[i - 1], right = xs[i], mid = (left + right) / 2
    const strip = segments.filter(([[a], [b]]) => mid > Math.min(a, b) && mid < Math.max(a, b))
      .map((edge) => ({ edge, z: zAt(edge, mid) })).filter(({ z }) => z >= z0 && z <= z1)
      .sort((a, b) => a.z - b.z)
    for (let j = 1; j < strip.length; j++) {
      const lower = strip[j - 1], upper = strip[j]
      if (upper.z - lower.z <= eps || holes.some((hole) => containsXZ(hole, [mid, (lower.z + upper.z) / 2]))) continue
      const clipZ = (z: number) => Math.max(z0, Math.min(z1, z))
      const al = clipZ(zAt(lower.edge, left)), ah = clipZ(zAt(upper.edge, left))
      const bl = clipZ(zAt(lower.edge, right)), bh = clipZ(zAt(upper.edge, right))
      const triangles = [...(ah - al > eps ? [0, 1, 2] : []), ...(bh - bl > eps ? [0, 2, 3] : [])]
      if (triangles.length) surfaces.push({ vertices: [[left, 0, al], [left, 0, ah], [right, 0, bh], [right, 0, bl]], triangles })
    }
  }
  return surfaces
}

function clipPolygon(points: Hole, axis: 0 | 1, limit: number, keepGreater: boolean): XZ[] {
  const inside = (point: XZ) => keepGreater ? point[axis] >= limit : point[axis] <= limit
  const result: XZ[] = []
  for (const [a, b] of edges(points)) {
    if (inside(a) !== inside(b)) {
      const t = (limit - a[axis]) / (b[axis] - a[axis])
      result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
    }
    if (inside(b)) result.push(b)
  }
  return result
}

export function bridgeCellMask(holes: readonly Hole[], bounds = BRIDGE_BOUNDS, size = 1) {
  const [x0, z0, x1, z1] = bounds
  const columns = Math.round((x1 - x0) / size), rows = Math.round((z1 - z0) / size)
  const damaged = new Set<number>()
  for (const hole of holes) {
    const [minX, minZ, maxX, maxZ] = holeBounds(hole)
    const firstX = Math.max(0, Math.floor((minX - x0) / size)), endX = Math.min(columns, Math.ceil((maxX - x0) / size))
    const firstZ = Math.max(0, Math.floor((minZ - z0) / size)), endZ = Math.min(rows, Math.ceil((maxZ - z0) / size))
    for (let z = firstZ; z < endZ; z++) {
      for (let x = firstX; x < endX; x++) {
        const id = z * columns + x
        if (damaged.has(id)) continue
        const left = x0 + x * size, back = z0 + z * size
        let clip = clipPolygon(hole, 0, left, true)
        clip = clipPolygon(clip, 0, left + size, false)
        clip = clipPolygon(clip, 1, back, true)
        clip = clipPolygon(clip, 1, back + size, false)
        const area = edges(clip).reduce((sum, [[ax, az], [bx, bz]]) => sum + ax * bz - az * bx, 0)
        if (Math.abs(area) > eps) damaged.add(id)
      }
    }
  }
  const ids = Array.from(damaged).sort((a, b) => a - b)
  const cells = ids.map((id) => {
    const left = x0 + (id % columns) * size, back = z0 + Math.floor(id / columns) * size
    return rectHole([left, back, left + size, back + size])
  })
  return { ids, cells }
}

function toEdgeDistance(point: XZ, [a, b]: Edge) {
  const dx = b[0] - a[0], dz = b[1] - a[1]
  const norm = dx * dx + dz * dz
  const t = norm ? Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / norm)) : 0
  return Math.hypot(point[0] - a[0] - t * dx, point[1] - a[1] - t * dz)
}

export function bridgeClearance(from: Point, to: Point, holes: readonly Hole[], bounds = BRIDGE_BOUNDS) {
  const [left, back, right, front] = bounds
  const a: XZ = [from[0], from[2]], b: XZ = [to[0], to[2]]
  let clearance = Math.min(...[a, b].flatMap(([x, z]) => [x - left, right - x, z - back, front - z]))
  for (const hole of holes) {
    if (containsXZ(hole, a) || containsXZ(hole, b)) return 0
    for (const [c, d] of edges(hole)) {
      if (edgeCrossing([a, b], [c, d])) return 0
      clearance = Math.min(clearance, toEdgeDistance(a, [c, d]), toEdgeDistance(b, [c, d]), toEdgeDistance(c, [a, b]), toEdgeDistance(d, [a, b]))
    }
  }
  return clearance
}

export function supportedBridgeStep(from: Point, to: Point, radius: number, holes: readonly Hole[]) {
  return Math.abs(from[1]) <= .12 && Math.abs(to[1]) <= .12 && bridgeClearance(from, to, holes) + eps >= radius
}
