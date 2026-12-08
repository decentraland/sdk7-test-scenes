export type VectorPoint = readonly [number, number]
export type VectorBounds = readonly [number, number, number, number]
export type VectorHole = readonly VectorPoint[]
type Segment = readonly [VectorPoint, VectorPoint]

const tolerance = 1e-8
export const vectorBounds = ([a, b]: Segment): VectorBounds =>
  [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]
export const overlaps = (a: VectorBounds, b: VectorBounds) =>
  a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
export const inflate = ([a, b, c, d]: VectorBounds, radius: number): VectorBounds =>
  [a - radius, b - radius, c + radius, d + radius]

function cross(x: number, z: number, u: number, v: number) {
  return x * v - z * u
}

function closedEdges(ring: VectorHole): Segment[] {
  return ring.map((point, index) => [point, ring[(index + 1) % ring.length]])
}

export function prepareVectorHole(source: VectorHole) {
  const ring = source.filter((p, i) => {
    const previous = source[(i + source.length - 1) % source.length]
    return p[0] !== previous[0] || p[1] !== previous[1]
  }).map(([x, z]): VectorPoint => [x, z])
  if (ring.length < 3 || ring.some((point) => !point.every(Number.isFinite))) {
    throw new Error('A vector hole needs a ring of finite coordinates.')
  }
  const area = closedEdges(ring).reduce((sum, [[x, z], [u, v]]) => sum + cross(x, z, u, v), 0)
  if (Math.abs(area) < tolerance) throw new Error('A vector hole must enclose an area.')
  if (area < 0) ring.reverse()
  const xs = ring.map(([x]) => x)
  const zs = ring.map(([, z]) => z)
  return {
    ring, segments: closedEdges(ring),
    bounds: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as VectorBounds
  }
}
export type PreparedHole = ReturnType<typeof prepareVectorHole>

function distanceSquared([x, z]: VectorPoint, [[ax, az], [bx, bz]]: Segment) {
  const dx = bx - ax, dz = bz - az
  const lengthSquared = dx * dx + dz * dz
  const t = lengthSquared > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / lengthSquared)) : 0
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2
}

function crosses([a, b]: Segment, [c, d]: Segment) {
  const rx = b[0] - a[0], rz = b[1] - a[1]
  const sx = d[0] - c[0], sz = d[1] - c[1]
  const dx = c[0] - a[0], dz = c[1] - a[1]
  const divisor = cross(rx, rz, sx, sz)
  if (Math.abs(divisor) <= tolerance) return undefined
  const t = cross(dx, dz, sx, sz) / divisor, u = cross(dx, dz, rx, rz) / divisor
  if (t < -tolerance || t > 1 + tolerance || u < -tolerance || u > 1 + tolerance) return undefined
  return [a[0] + t * rx, a[1] + t * rz] as VectorPoint
}

function contains([x, z]: VectorPoint, segments: readonly Segment[]) {
  let inside = false
  for (const [[ax, az], [bx, bz]] of segments) {
    if ((az > z) !== (bz > z) && x < ax + (z - az) * (bx - ax) / (bz - az)) inside = !inside
  }
  return inside
}

export function vectorMovementCheck(bounds: VectorBounds, holes: readonly PreparedHole[], radius: number) {
  const [xmin, zmin, xmax, zmax] = inflate(bounds, -radius)
  const threshold = Math.max(tolerance, radius - tolerance) ** 2
  const insideBounds = ([x, z]: VectorPoint) =>
    x >= xmin - tolerance && x <= xmax + tolerance && z >= zmin - tolerance && z <= zmax + tolerance
  const prepared = holes.map((hole) => ({ ...hole, influence: inflate(hole.bounds, radius) }))
  return (a: VectorPoint, b: VectorPoint) => {
    if (!insideBounds(a) || !insideBounds(b)) return false
    const path: Segment = [a, b]
    const pathBounds = vectorBounds(path)
    for (const hole of prepared) {
      if (!overlaps(pathBounds, hole.influence)) continue
      if (contains(a, hole.segments) || contains(b, hole.segments)) return false
      for (const edge of hole.segments) {
        if (crosses(path, edge) ||
            Math.min(distanceSquared(a, edge), distanceSquared(b, edge),
              distanceSquared(edge[0], path), distanceSquared(edge[1], path)) < threshold) return false
      }
    }
    return true
  }
}

function offsetEdges(hole: PreparedHole, radius: number): Segment[] {
  const normals = hole.segments.map(([[ax, az], [bx, bz]]): VectorPoint => {
    const x = bx - ax, z = bz - az
    const length = Math.hypot(x, z)
    return [z / length, -x / length]
  })
  const ring = hole.ring.flatMap(([x, z], index): VectorPoint[] => {
    const [ax, az] = normals[(index + normals.length - 1) % normals.length]
    const [bx, bz] = normals[index]
    const turn = cross(ax, az, bx, bz)
    const dot = ax * bx + az * bz
    if (turn < -tolerance && 1 + dot > tolerance) {
      // Adjacent parallel offsets meet at the reflex corner's miter.
      const scale = radius / (1 + dot)
      return [[x + (ax + bx) * scale, z + (az + bz) * scale]]
    }
    if (Math.abs(turn) <= tolerance && dot > 0) return [[x + ax * radius, z + az * radius]]
    const angle = Math.atan2(az, ax)
    const sweep = Math.atan2(Math.abs(turn), dot)
    const count = Math.max(1, Math.ceil(sweep / (Math.PI / 6)))
    const step = sweep / count
    const outward = radius / Math.cos(step / 2)
    // Vertices are intersections of adjacent tangents. Chords between circular samples can cut the hole.
    return Array.from({ length: count }, (_, i): VectorPoint => {
      const middle = angle + (i + .5) * step
      return [x + outward * Math.cos(middle), z + outward * Math.sin(middle)]
    })
  })
  return closedEdges(ring)
}

export function vectorWaypoints(
  bounds: VectorBounds, obstacles: readonly PreparedHole[], radius: number,
  clear: (a: VectorPoint, b: VectorPoint) => boolean
) {
  const [xmin, zmin, xmax, zmax] = inflate(bounds, -radius)
  const points = new Map<string, VectorPoint>()
  if (xmin > xmax || zmin > zmax) return points
  const outer: VectorHole = [[xmin, zmin], [xmax, zmin], [xmax, zmax], [xmin, zmax]]
  const edges = [
    ...closedEdges(outer), ...obstacles.flatMap((hole) => offsetEdges(hole, radius + .00001))
  ].map((edge) => ({ edge, bounds: vectorBounds(edge) }))
  function add(point: VectorPoint) {
    const key = point.map((coord) => coord.toFixed(8)).join(',')
    if (!points.has(key) && clear(point, point)) points.set(key, point)
  }
  for (const [i, { edge, bounds }] of edges.entries()) {
    add(edge[0])
    for (let j = i + 1; j < edges.length; j++) {
      const other = edges[j]
      if (!overlaps(bounds, other.bounds)) continue
      const point = crosses(edge, other.edge)
      if (point) add(point)
    }
  }
  return points
}
