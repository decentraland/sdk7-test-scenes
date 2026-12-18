import { castBox, contactSlop, type Capsule, type PreparedBox, type Vec3 } from './geometry.js'

export type StaticSphere = { kind: 'sphere'; center: Vec3; radius: number }
export type StaticCapsule = { kind: 'capsule'; a: Vec3; b: Vec3; radius: number }

type Edge = { start: Vec3; x: number; y: number; length: number; box: PreparedBox }
type Face = { width: number; rise: number; low: number; high: number }

export type PreparedRound = {
  kind: 'round'
  boundsMin: Vec3
  boundsMax: Vec3
  origin: Vec3
  x: number
  z: number
  radius: number
  castRadius: number
  edges: Edge[]
  face?: Face
}

function edge(start: Vec3, end: Vec3, radius: number, castRadius: number): Edge {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const length = Math.hypot(dx, dy)
  return {
    start, x: length ? dx / length : 1, y: length ? dy / length : 0, length,
    box: {
      boundsMin: [-radius, -radius, -radius], boundsMax: [length + radius, radius, radius],
      center: [0, 0, 0], coreMin: [0, 0, 0], coreMax: [length, 0, 0],
      cosine: 1, sine: 0, radius, castRadius
    }
  }
}

export function prepareRound(a: Vec3, b: Vec3, obstacleRadius: number, body: Capsule): PreparedRound {
  const origin: Vec3 = [a[0], a[1], a[2]]
  const dx = b[0] - a[0]
  const dz = b[2] - a[2]
  const width = Math.hypot(dx, dz)
  const rise = b[1] - a[1]
  const low = -(body.height - body.radius)
  const high = -body.radius
  const radius = obstacleRadius + body.radius
  const castRadius = radius - contactSlop(body.radius)
  if (!Number.isFinite(width + Math.abs(rise) + radius)) throw new RangeError('Round collider exceeds the numeric range')

  // Subtract the moving core segment from the obstacle core. The result is a
  // parallelogram, or a segment/point when either core has no transverse length.
  const face = width > 0 && high > low ? { width, rise, low, high } : undefined
  const edges = face ? [
    edge([0, low, 0], [width, rise + low, 0], radius, castRadius),
    edge([width, rise + low, 0], [width, rise + high, 0], radius, castRadius),
    edge([width, rise + high, 0], [0, high, 0], radius, castRadius),
    edge([0, high, 0], [0, low, 0], radius, castRadius)
  ] : [edge([0, low + (width === 0 ? Math.min(0, rise) : 0), 0],
    [width, high + (width === 0 ? Math.max(0, rise) : rise), 0], radius, castRadius)]
  return {
    kind: 'round', origin, radius, castRadius, edges, face,
    x: width ? dx / width : 1, z: width ? dz / width : 0,
    boundsMin: [Math.min(a[0], b[0]) - radius, Math.min(a[1], b[1]) - body.height - obstacleRadius,
      Math.min(a[2], b[2]) - radius],
    boundsMax: [Math.max(a[0], b[0]) + radius, Math.max(a[1], b[1]) + obstacleRadius,
      Math.max(a[2], b[2]) + radius]
  }
}

function localVector(round: PreparedRound, [x, y, z]: Vec3): Vec3 {
  return [round.x * x + round.z * z, y, -round.z * x + round.x * z]
}

function localPoint(round: PreparedRound, [x, y, z]: Vec3): Vec3 {
  return localVector(round, [x - round.origin[0], y - round.origin[1], z - round.origin[2]])
}

function worldVector(round: PreparedRound, [x, y, z]: Vec3): Vec3 {
  return [round.x * x - round.z * z, y, round.z * x + round.x * z]
}

function insideFace(face: Face, x: number, y: number) {
  if (x < 0 || x > face.width) return false
  const offset = y - x / face.width * face.rise
  return offset >= face.low && offset <= face.high
}

function localContact(round: PreparedRound, [x, y, z]: Vec3, radius: number) {
  let dx = 0
  let dy = 0
  if (!round.face || !insideFace(round.face, x, y)) {
    let nearest = Infinity
    for (const edge of round.edges) {
      const px = x - edge.start[0]
      const py = y - edge.start[1]
      const along = px * edge.x + py * edge.y
      const clamped = Math.max(0, Math.min(edge.length, along))
      // Avoid normalizing subtraction noise parallel to the edge when the point lies on it.
      const perpendicular = edge.x * py - edge.y * px
      const ex = along === clamped ? -perpendicular * edge.y : px - clamped * edge.x
      const ey = along === clamped ? perpendicular * edge.x : py - clamped * edge.y
      const distance = Math.hypot(ex, ey)
      if (distance < nearest) {
        nearest = distance
        dx = ex
        dy = ey
      }
    }
  }
  const distance = Math.hypot(dx, dy, z)
  const normal: Vec3 = distance > 0 ? [dx / distance, dy / distance, z / distance] : [0, 0, 1]
  return { normal, depth: radius - distance }
}

export function contactRound(round: PreparedRound, position: Vec3) {
  const contact = localContact(round, localPoint(round, position), round.radius)
  if (contact.depth < -round.radius * 1e-9) return undefined
  return { normal: worldVector(round, contact.normal), depth: Math.max(0, contact.depth) }
}

export function castRound(round: PreparedRound, position: Vec3, displacement: Vec3) {
  const from = localPoint(round, position)
  const delta = localVector(round, displacement)
  const initial = localContact(round, from, round.castRadius)
  if (initial.depth >= -round.radius * 1e-9) {
    const inward = initial.normal[0] * delta[0] + initial.normal[1] * delta[1] + initial.normal[2] * delta[2]
    if (inward < -Math.hypot(...delta) * 1e-12) return { fraction: 0, normal: worldVector(round, initial.normal) }
    return undefined
  }

  // The rounded boundary consists of two offset faces and the swept edge capsules.
  let fraction = 1
  let normal: Vec3 = [0, 0, 0]
  if (round.face && delta[2] !== 0) {
    const side = -Math.sign(delta[2])
    const time = (side * round.castRadius - from[2]) / delta[2]
    if (time >= 0 && time < fraction && insideFace(round.face, from[0] + time * delta[0], from[1] + time * delta[1])) {
      fraction = time
      normal = [0, 0, side]
    }
  }
  for (const edge of round.edges) {
    const px = from[0] - edge.start[0]
    const py = from[1] - edge.start[1]
    const hit = castBox(edge.box,
      [edge.x * px + edge.y * py, -edge.y * px + edge.x * py, from[2]],
      [edge.x * delta[0] + edge.y * delta[1], -edge.y * delta[0] + edge.x * delta[1], delta[2]])
    if (!hit || hit.fraction >= fraction) continue
    fraction = hit.fraction
    const [nx, ny, nz] = hit.normal
    normal = [edge.x * nx - edge.y * ny, edge.y * nx + edge.x * ny, nz]
  }
  return fraction < 1 ? { fraction, normal: worldVector(round, normal) } : undefined
}
