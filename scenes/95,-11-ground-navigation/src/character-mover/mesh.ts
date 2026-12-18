import { castBox, contactSlop, type Capsule, type PreparedBox, type Vec3 } from './geometry.js'

/** Indexed, two-sided triangle surface in world metres. Cells left out of the indices stay open. */
export type StaticMesh = { kind: 'mesh'; vertices: readonly Vec3[]; triangles: readonly number[] }
/** Closed, convex, indexed triangle hull in world metres. */
export type StaticConvex = { kind: 'convex'; vertices: readonly Vec3[]; triangles: readonly number[] }

type Face = { points: Vec3[]; normal: Vec3 }
type Edge = { start: Vec3; x: Vec3; y: Vec3; z: Vec3; box: PreparedBox }
export type PreparedPolytope = {
  kind: 'polytope'; origin: Vec3; boundsMin: Vec3; boundsMax: Vec3
  faces: Face[]; edges: Edge[]; solid: boolean; radius: number; castRadius: number
}

function addScaled([x, y, z]: Vec3, [dx, dy, dz]: Vec3, scale: number): Vec3 {
  return [x + dx * scale, y + dy * scale, z + dz * scale]
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return addScaled(a, b, -1)
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function scale([x, y, z]: Vec3, value: number): Vec3 {
  return [x * value, y * value, z * value]
}

function makeFace(points: Vec3[], center: Vec3): Face | undefined {
  const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]))
  const length = Math.hypot(...normal)
  if (length === 0) return undefined
  if (dot(normal, sub(center, points[0])) > 0) return { points: points.reverse(), normal: scale(normal, -1 / length) }
  return { points, normal: scale(normal, 1 / length) }
}

function makeEdge(start: Vec3, end: Vec3, radius: number, castRadius: number): Edge | undefined {
  const direction = sub(end, start)
  const length = Math.hypot(...direction)
  if (length === 0) return undefined
  const x = scale(direction, 1 / length)
  const axis: Vec3 = Math.abs(x[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const transverse = cross(x, axis)
  const z = scale(transverse, 1 / Math.hypot(...transverse))
  const y = cross(z, x)
  return { start, x, y, z, box: {
    boundsMin: [-radius, -radius, -radius], boundsMax: [length + radius, radius, radius],
    center: [0, 0, 0], coreMin: [0, 0, 0], coreMax: [length, 0, 0], radius, castRadius, cosine: 1, sine: 0
  } }
}

function prepareTriangle(a: Vec3, b: Vec3, c: Vec3, body: Capsule): PreparedPolytope | undefined {
  const ab = sub(b, a), ac = sub(c, a)
  const normal = cross(ab, ac)
  if (!normal.every(Number.isFinite)) throw new RangeError('Triangle exceeds the numeric range')
  if (Math.hypot(...normal) === 0) return undefined

  // Subtract the moving core from the surface. Its six vertices form a prism;
  // the capsule feet are a point swept against that prism expanded by the radius.
  const { height, radius } = body
  const low = -(height - radius), high = -radius
  const points: Vec3[] = [[0, low, 0], [ab[0], ab[1] + low, ab[2]], [ac[0], ac[1] + low, ac[2]],
    [0, high, 0], [ab[0], ab[1] + high, ab[2]], [ac[0], ac[1] + high, ac[2]]]
  const center: Vec3 = [(ab[0] + ac[0]) / 3, (ab[1] + ac[1]) / 3 + (low + high) / 2, (ab[2] + ac[2]) / 3]
  const sides = low === high ? [[0, 1, 2]] : [[0, 1, 2], [3, 5, 4], [0, 3, 4, 1], [1, 4, 5, 2], [2, 5, 3, 0]]
  const solid = low !== high && normal[1] !== 0
  const faces: Face[] = []
  for (const side of sides) {
    const face = makeFace(side.map(index => points[index]), center)
    if (!face) continue
    // At exact coplanar overlap neither side is nearer. Use the same tie-break
    // for both windings of a flattened prism.
    const axis = ([0, 1, 2] as const).reduce((max, i) => Math.abs(face.normal[i]) > Math.abs(face.normal[max]) ? i : max)
    faces.push(!solid && face.normal[axis] < 0
      ? { points: face.points.reverse(), normal: scale(face.normal, -1) }
      : face)
  }
  return preparePolytope(a, points, faces, solid, body)
}

function preparePolytope(origin: Vec3, points: readonly Vec3[], faces: Face[], solid: boolean, body: Capsule): PreparedPolytope {
  const { radius } = body
  const castRadius = radius - contactSlop(radius)
  const pointIndices = new Map(points.map((point, index) => [point, index]))
  const edges: Edge[] = []
  const visited = new Set<number>()
  for (const { points: outline } of faces) {
    for (const [i, start] of outline.entries()) {
      const end = outline[(i + 1) % outline.length]
      const ia = pointIndices.get(start)!
      const ib = pointIndices.get(end)!
      const key = Math.min(ia, ib) * points.length + Math.max(ia, ib)
      if (visited.has(key)) continue
      visited.add(key)
      const edge = makeEdge(start, end, radius, castRadius)
      if (edge) edges.push(edge)
    }
  }
  const boundsMin: [number, number, number] = [Infinity, Infinity, Infinity]
  const boundsMax: [number, number, number] = [-Infinity, -Infinity, -Infinity]
  for (const point of points) {
    for (const axis of [0, 1, 2] as const) {
      const value = point[axis] + origin[axis]
      boundsMin[axis] = Math.min(boundsMin[axis], value - radius)
      boundsMax[axis] = Math.max(boundsMax[axis], value + radius)
    }
  }
  if (!boundsMin.every(Number.isFinite) || !boundsMax.every(Number.isFinite) ||
      !points.every(point => point.every(Number.isFinite))) throw new RangeError('Mesh bounds exceed the numeric range')
  return { kind: 'polytope', origin: [...origin], boundsMin, boundsMax, faces, edges, solid, radius, castRadius }
}

function checkMesh(mesh: StaticMesh | StaticConvex) {
  const { vertices, triangles } = mesh
  if (triangles.length % 3 !== 0) throw new RangeError('Mesh indices must form triangles')
  if (vertices.some(vertex => vertex.length !== 3 || !vertex.every(Number.isFinite))) {
    throw new RangeError('Mesh vertices must be finite XYZ vectors')
  }
  if (triangles.some(index => !Number.isInteger(index) || index < 0 || index >= vertices.length)) {
    throw new RangeError('Mesh triangle index is outside the vertex array')
  }
}

export function prepareMesh(mesh: StaticMesh, body: Capsule): PreparedPolytope[] {
  checkMesh(mesh)
  const { vertices, triangles } = mesh
  const prepared: PreparedPolytope[] = []
  for (let i = 0; i < triangles.length; i += 3) {
    const [ia, ib, ic] = [triangles[i], triangles[i + 1], triangles[i + 2]]
    const triangle = prepareTriangle(vertices[ia], vertices[ib], vertices[ic], body)
    if (triangle) prepared.push(triangle)
  }
  return prepared
}

function faceOutline(vertices: readonly Vec3[], normal: Vec3, tolerance: number): Vec3[] {
  const axis: Vec3 = Math.abs(normal[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
  const perpendicular = cross(axis, normal)
  const x = scale(perpendicular, 1 / Math.hypot(...perpendicular))
  const y = cross(normal, x)
  const points = vertices.map(point => ({ point, x: dot(point, x), y: dot(point, y) }))
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  type Point = typeof points[number]
  function half(ordered: Point[]) {
    const result: Point[] = []
    for (const p of ordered) {
      while (result.length >= 2) {
        const [a, b] = [result[result.length - 2], result[result.length - 1]]
        const turn = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
        if (turn > tolerance ** 2) break
        result.pop()
      }
      result.push(p)
    }
    return result.slice(0, -1)
  }
  return [...half(points), ...half([...points].reverse())].map(({ point }) => point)
}

export function prepareConvex(hull: StaticConvex, body: Capsule): PreparedPolytope {
  checkMesh(hull)
  const { vertices, triangles } = hull
  if (vertices.length < 4 || new Set(triangles).size !== vertices.length) {
    throw new RangeError('Convex hull requires at least four referenced vertices')
  }
  const origin = vertices[0]
  const local = vertices.map(vertex => sub(vertex, origin))
  const center: Vec3 = local.reduce<Vec3>((sum, vertex) => addScaled(sum, vertex, 1 / vertices.length), [0, 0, 0])
  const extent = local.reduce((max, vertex) => Math.max(max, Math.hypot(...vertex)), 0)
  if (!Number.isFinite(extent)) throw new RangeError('Convex hull exceeds the numeric range')
  const tolerance = extent * 1e-9
  const directions: Vec3[] = []
  const edges = new Map<number, { a: Vec3; b: Vec3; count: number }>()
  const addDirection = (normal: Vec3) => {
    if (!directions.some(direction => Math.hypot(...sub(normal, direction)) < 1e-10)) directions.push(normal)
  }
  for (let i = 0; i < triangles.length; i += 3) {
    const indices = [triangles[i], triangles[i + 1], triangles[i + 2]]
    const face = makeFace(indices.map(index => local[index]), center)
    if (!face || dot(sub(center, face.points[0]), face.normal) >= -tolerance ||
        local.some(point => dot(sub(point, face.points[0]), face.normal) > tolerance)) {
      throw new RangeError('Hull faces must bound a nondegenerate convex volume')
    }
    addDirection(face.normal)
    for (const [side, first] of indices.entries()) {
      const second = indices[(side + 1) % 3]
      const key = Math.min(first, second) * local.length + Math.max(first, second)
      const edge = edges.get(key)
      if (edge) edge.count++
      else edges.set(key, { a: local[first], b: local[second], count: 1 })
    }
  }

  // The core extrusion retains the old face directions and can introduce
  // vertical faces along silhouette edges whose horizontal plane supports the hull.
  for (const { a, b, count } of edges.values()) {
    if (count !== 2) throw new RangeError('Convex hull must be a closed triangle surface')
    const dx = b[0] - a[0], dz = b[2] - a[2]
    const length = Math.hypot(dx, dz)
    if (length <= tolerance) continue
    for (const sign of [-1, 1]) {
      const normal: Vec3 = [sign * dz / length, 0, -sign * dx / length]
      if (local.every(point => dot(sub(point, a), normal) <= tolerance)) addDirection(normal)
    }
  }
  const offsets = body.height === 2 * body.radius ? [-body.radius] : [-(body.height - body.radius), -body.radius]
  const points = offsets.flatMap(offset => local.map(([x, y, z]): Vec3 => [x, y + offset, z]))
  const faces: Face[] = []
  for (const normal of directions) {
    const limit = points.reduce((max, point) => Math.max(max, dot(point, normal)), -Infinity)
    const outline = faceOutline(points.filter(point => limit - dot(point, normal) <= tolerance), normal, tolerance)
    if (outline.length >= 3) faces.push({ points: outline, normal })
  }
  if (faces.length < 4) throw new RangeError('Unable to build a solid convex hull at the supplied scale')
  return preparePolytope(origin, points, faces, true, body)
}

function contains(face: Face, point: Vec3, tolerance: number) {
  const { points, normal } = face
  for (const [i, edgeStart] of points.entries()) {
    const edge = sub(points[(i + 1) % points.length], edgeStart)
    if (dot(cross(edge, sub(point, edgeStart)), normal) < -tolerance * Math.hypot(...edge)) return false
  }
  return true
}

function localContact(triangle: PreparedPolytope, point: Vec3, radius: number) {
  const tolerance = triangle.radius * 1e-9
  let inside = triangle.solid
  let nearestPlane = -Infinity
  let nearestDistance = Infinity
  let planeNormal = triangle.faces[0].normal
  let nearestNormal = planeNormal

  for (const face of triangle.faces) {
    const plane = dot(sub(point, face.points[0]), face.normal)
    if (plane > 0) inside = false
    if (plane > nearestPlane) {
      nearestPlane = plane
      planeNormal = face.normal
    }
    const distance = Math.abs(plane)
    if (distance < nearestDistance && contains(face, addScaled(point, face.normal, -plane), tolerance)) {
      nearestDistance = distance
      nearestNormal = plane < 0 ? scale(face.normal, -1) : face.normal
    }
  }
  if (inside) return { normal: planeNormal, depth: radius - nearestPlane }

  for (const edge of triangle.edges) {
    const offset = sub(point, edge.start)
    const along = Math.max(0, Math.min(edge.box.coreMax[0], dot(offset, edge.x)))
    const difference = addScaled(offset, edge.x, -along)
    const distance = Math.hypot(...difference)
    if (distance < nearestDistance) {
      nearestDistance = distance
      nearestNormal = distance > 0 ? scale(difference, 1 / distance) : planeNormal
    }
  }
  return { normal: nearestNormal, depth: radius - nearestDistance }
}

export function contactPolytope(triangle: PreparedPolytope, position: Vec3) {
  const contact = localContact(triangle, sub(position, triangle.origin), triangle.radius)
  if (contact.depth < -triangle.radius * 1e-9) return undefined
  return { normal: contact.normal, depth: Math.max(0, contact.depth) }
}

export function castPolytope(triangle: PreparedPolytope, position: Vec3, displacement: Vec3) {
  const from = sub(position, triangle.origin)
  const tolerance = triangle.radius * 1e-9
  const inwardTolerance = Math.hypot(...displacement) * 1e-12
  const initial = localContact(triangle, from, triangle.castRadius)
  if (initial.depth >= -tolerance) {
    return dot(initial.normal, displacement) < -inwardTolerance ? { fraction: 0, normal: initial.normal } : undefined
  }

  let fraction = 1
  let normal: Vec3 = [0, 0, 0]
  for (const face of triangle.faces) {
    const speed = dot(displacement, face.normal)
    if (Math.abs(speed) <= inwardTolerance || (triangle.solid && speed > 0)) continue
    const side = speed < 0 ? 1 : -1
    const radius = side * triangle.castRadius
    const time = (radius - dot(sub(from, face.points[0]), face.normal)) / speed
    if (time < 0 || time >= fraction) continue
    const projected = addScaled(addScaled(from, displacement, time), face.normal, -radius)
    if (!contains(face, projected, tolerance)) continue
    fraction = time
    normal = scale(face.normal, side)
  }

  for (const edge of triangle.edges) {
    const offset = sub(from, edge.start)
    const hit = castBox(edge.box, [dot(offset, edge.x), dot(offset, edge.y), dot(offset, edge.z)],
      [dot(displacement, edge.x), dot(displacement, edge.y), dot(displacement, edge.z)])
    if (!hit || hit.fraction >= fraction) continue
    fraction = hit.fraction
    const [x, y, z] = hit.normal
    normal = addScaled(addScaled(scale(edge.x, x), edge.y, y), edge.z, z)
  }
  return fraction < 1 ? { fraction, normal } : undefined
}
