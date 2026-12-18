export type Vec3 = readonly [number, number, number]

export type Capsule = { radius: number; height: number }
export type StaticBox = { min: Vec3; max: Vec3; yaw?: number }

export type PreparedBox = {
  boundsMin: Vec3
  boundsMax: Vec3
  center: Vec3
  coreMin: Vec3
  coreMax: Vec3
  cosine: number
  sine: number
  radius: number
  castRadius: number
}

export function contactSlop(radius: number): number {
  return Math.min(0.005, radius * 0.1)
}

export function prepareBox(box: StaticBox, capsule: Capsule): PreparedBox {
  const [minX, minY, minZ] = box.min
  const [maxX, maxY, maxZ] = box.max
  const center: Vec3 = [minX / 2 + maxX / 2, minY / 2 + maxY / 2, minZ / 2 + maxZ / 2]
  const halfX = maxX / 2 - minX / 2
  const halfY = maxY / 2 - minY / 2
  const halfZ = maxZ / 2 - minZ / 2
  const cosine = Math.cos(box.yaw ?? 0)
  const sine = Math.sin(box.yaw ?? 0)
  const { radius, height } = capsule
  // Subtract the vertical capsule segment [radius, height - radius] from the box.
  // Capsule feet then collide with the resulting box expanded by a sphere.
  const coreMin: Vec3 = [-halfX, -halfY - (height - radius), -halfZ]
  const coreMax: Vec3 = [halfX, halfY - radius, halfZ]
  const worldHalfX = Math.abs(cosine) * halfX + Math.abs(sine) * halfZ + radius
  const worldHalfZ = Math.abs(sine) * halfX + Math.abs(cosine) * halfZ + radius
  return {
    boundsMin: [center[0] - worldHalfX, minY - height, center[2] - worldHalfZ],
    boundsMax: [center[0] + worldHalfX, maxY, center[2] + worldHalfZ],
    center, coreMin, coreMax, cosine, sine, radius, castRadius: radius - contactSlop(radius),
  }
}

function localVector(box: PreparedBox, [x, y, z]: Vec3): Vec3 {
  return [box.cosine * x + box.sine * z, y, -box.sine * x + box.cosine * z]
}

function localPosition(box: PreparedBox, [x, y, z]: Vec3): Vec3 {
  return localVector(box, [x - box.center[0], y - box.center[1], z - box.center[2]])
}

function worldNormal(box: PreparedBox, [x, y, z]: Vec3): Vec3 {
  return [box.cosine * x - box.sine * z, y, box.sine * x + box.cosine * z]
}

function distanceToInterval(value: number, min: number, max: number): number {
  if (value < min) return value - min
  if (value > max) return value - max
  return 0
}

type Contact = { normal: Vec3; depth: number }

function localContact(box: PreparedBox, point: Vec3, radius: number): Contact {
  const { coreMin, coreMax } = box
  const x = distanceToInterval(point[0], coreMin[0], coreMax[0])
  const y = distanceToInterval(point[1], coreMin[1], coreMax[1])
  const z = distanceToInterval(point[2], coreMin[2], coreMax[2])
  const distance = Math.hypot(x, y, z)
  if (distance > 0) {
    return { normal: [x / distance, y / distance, z / distance], depth: radius - distance }
  }

  // Inside the unrounded core, the shortest exit goes through its nearest face.
  let faceDistance = Infinity
  let faceAxis = 0
  let faceSign = -1
  for (let axis = 0; axis < 3; axis++) {
    const toMin = point[axis] - coreMin[axis]
    const toMax = coreMax[axis] - point[axis]
    const nearest = Math.min(toMin, toMax)
    if (nearest < faceDistance) {
      faceDistance = nearest
      faceAxis = axis
      faceSign = toMin <= toMax ? -1 : 1
    }
  }
  const normal: [number, number, number] = [0, 0, 0]
  normal[faceAxis] = faceSign
  return { normal, depth: faceDistance + radius }
}

function pointAt(from: Vec3, displacement: Vec3, fraction: number): Vec3 {
  return [from[0] + fraction * displacement[0], from[1] + fraction * displacement[1],
    from[2] + fraction * displacement[2]]
}

function sweepInterval(box: PreparedBox, from: Vec3, displacement: Vec3): [number, number] | undefined {
  let first = 0
  let last = 1
  for (let axis = 0; axis < 3; axis++) {
    const min = box.coreMin[axis] - box.castRadius
    const max = box.coreMax[axis] + box.castRadius
    const delta = displacement[axis]
    if (delta === 0) {
      if (from[axis] < min || from[axis] > max) return undefined
      continue
    }
    const a = (min - from[axis]) / delta
    const b = (max - from[axis]) / delta
    first = Math.max(first, Math.min(a, b))
    last = Math.min(last, Math.max(a, b))
    if (first > last) return undefined
  }
  return [first, last]
}

function enteringRoot(box: PreparedBox, from: Vec3, delta: Vec3, first: number, last: number): number | undefined {
  const start = pointAt(from, delta, first)
  const middle = pointAt(from, delta, (first + last) / 2)
  let a = 0
  let b = 0
  let c = -(box.castRadius * box.castRadius)
  // On each interval the closest face, edge or corner is fixed. The squared
  // point-to-box distance is a quadratic in time measured from the interval start.
  for (let axis = 0; axis < 3; axis++) {
    const face = middle[axis] < box.coreMin[axis] ? box.coreMin[axis] : box.coreMax[axis]
    if (middle[axis] >= box.coreMin[axis] && middle[axis] <= box.coreMax[axis]) continue
    const offset = start[axis] - face
    a += delta[axis] * delta[axis]
    b += offset * delta[axis]
    c += offset * offset
  }
  if (b >= 0) return undefined
  if (c <= 0) return first
  const discriminant = b * b - a * c
  if (discriminant <= 0) return undefined
  const time = c / (Math.sqrt(discriminant) - b)
  if (time > last - first + 8 * Number.EPSILON) return undefined
  return Math.min(first + time, last)
}

export function castBox(box: PreparedBox, position: Vec3, displacement: Vec3): { fraction: number; normal: Vec3 } | undefined {
  const from = localPosition(box, position)
  const delta = localVector(box, displacement)
  const interval = sweepInterval(box, from, delta)
  if (!interval) return undefined
  const tolerance = box.radius * 1e-9

  if (interval[0] === 0) {
    const initial = localContact(box, from, box.castRadius)
    if (initial.depth >= -tolerance) {
      const [x, y, z] = initial.normal
      const inward = x * delta[0] + y * delta[1] + z * delta[2]
      if (inward < -Math.hypot(...delta) * 1e-12) {
        return { fraction: 0, normal: worldNormal(box, initial.normal) }
      }
      // The starting contact plane separates all further points on this ray from the obstacle.
      return undefined
    }
  }

  const limits = [...interval]
  for (let axis = 0; axis < 3; axis++) {
    if (delta[axis] === 0) continue
    for (const plane of [box.coreMin[axis], box.coreMax[axis]]) {
      const time = (plane - from[axis]) / delta[axis]
      if (time > interval[0] && time < interval[1]) limits.push(time)
    }
  }
  limits.sort((left, right) => left - right)
  for (let index = 1; index < limits.length; index++) {
    const first = limits[index - 1]
    const last = limits[index]
    if (first === last) continue
    const fraction = enteringRoot(box, from, delta, first, last)
    if (fraction === undefined || fraction >= 1) continue
    const contact = localContact(box, pointAt(from, delta, fraction), box.castRadius)
    return { fraction, normal: worldNormal(box, contact.normal) }
  }
  return undefined
}

export function contactBox(box: PreparedBox, position: Vec3): Contact | undefined {
  const contact = localContact(box, localPosition(box, position), box.radius)
  if (contact.depth < -box.radius * 1e-9) return undefined
  return { normal: worldNormal(box, contact.normal), depth: Math.max(0, contact.depth) }
}
