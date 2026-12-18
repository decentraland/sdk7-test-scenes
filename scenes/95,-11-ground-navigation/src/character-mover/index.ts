import { castBox, contactBox, contactSlop, prepareBox, type Capsule, type StaticBox, type Vec3 } from './geometry.js'
import { castPolytope, contactPolytope, prepareConvex, prepareMesh, type PreparedPolytope, type StaticConvex, type StaticMesh } from './mesh.js'
import { castRound, contactRound, prepareRound, type StaticCapsule, type StaticSphere } from './round.js'
import { createRefittableSpatialIndex, createSpatialIndex } from './spatial-index.js'

export type { Capsule, StaticBox, Vec3 } from './geometry.js'
export type { StaticConvex, StaticMesh } from './mesh.js'
export type { StaticCapsule, StaticSphere } from './round.js'
export type ColliderId = string | number

export type ColliderInfo = Readonly<{
  id?: ColliderId
  categoryBits: number
  maskBits: number
  trigger: boolean
  oneWay: boolean
}>

type ColliderOptions = Partial<Omit<ColliderInfo, 'oneWay'>>

export type StaticCollider = ColliderOptions & (
  (StaticBox & { oneWay?: boolean }) | ((StaticSphere | StaticCapsule) & { oneWay?: never })
)
export type WorldCollider = StaticCollider | (ColliderOptions & (StaticConvex | StaticMesh) & { oneWay?: never })

export type ColliderFilter = {
  categoryBits?: number
  maskBits?: number
  excludeId?: ColliderId
  predicate?: (collider: ColliderInfo) => boolean
}

export type ColliderOverlap = { collider: ColliderInfo; normal: Vec3; depth: number }

export type MoveResult = {
  position: Vec3
  firstFraction: number
  casts: number
  castLimitReached: boolean
  remainingDisplacement: Vec3
  maxResidualOverlap: number
}

export type MovingColliderHit =
  | { kind: 'hit'; fraction: number; normal: Vec3 }
  | { kind: 'initial-overlap'; fraction: 0; normal: Vec3; depth: number }

export type ColliderCast = MovingColliderHit & { collider: ColliderInfo }

type Contact = { normal: Vec3; depth: number }
type Plane = { normal: Vec3; offset: number }
type PreparedCollider = (ReturnType<typeof prepareBox> | ReturnType<typeof prepareRound> | PreparedPolytope) & {
  info: ColliderInfo
  platformTop?: number
}

const maxCasts = 5
const maxContactPasses = 8
const motionTolerance = 1e-6
const fractionTolerance = 1e-8
const contactTolerance = 1e-8
const oneWaySupportAllowance = 0.006
const allCategoryBits = 0xffffffff
const zero: Vec3 = [0, 0, 0]

function finiteVector(v: Vec3) {
  return v.length === 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2])
}

function categoryMask(bits: number): number {
  // Accept both signed JavaScript bitwise results and unsigned bit masks.
  if (!Number.isInteger(bits) || bits < -0x80000000 || bits > allCategoryBits) {
    throw new RangeError('Collider categories and masks must be 32-bit integers')
  }
  return bits >>> 0
}

function queryMatcher({ categoryBits = 1, maskBits = allCategoryBits, excludeId, predicate }: ColliderFilter = {}) {
  const category = categoryMask(categoryBits)
  const mask = categoryMask(maskBits)
  return (info: ColliderInfo) => (excludeId === undefined || excludeId !== info.id) &&
    (category & info.maskBits) !== 0 && (mask & info.categoryBits) !== 0 && (!predicate || predicate(info))
}

function solidMatcher(start: Vec3, intent: Vec3, filter?: ColliderFilter) {
  const matches = queryMatcher(filter)
  return (collider: PreparedCollider) => !collider.info.trigger &&
    (collider.platformTop === undefined || (start[1] >= collider.platformTop - oneWaySupportAllowance && intent[1] <= 0)) &&
    matches(collider.info)
}

function contactAt(collider: PreparedCollider, position: Vec3) {
  if (!('kind' in collider)) return contactBox(collider, position)
  return collider.kind === 'polytope' ? contactPolytope(collider, position) : contactRound(collider, position)
}

function castAgainst(collider: PreparedCollider, position: Vec3, delta: Vec3) {
  if (!('kind' in collider)) return castBox(collider, position, delta)
  return collider.kind === 'polytope' ? castPolytope(collider, position, delta) : castRound(collider, position, delta)
}

function addScaled(a: Vec3, b: Vec3, scale: number): Vec3 {
  return [a[0] + scale * b[0], a[1] + scale * b[1], a[2] + scale * b[2]]
}

function scaled(a: Vec3, scale: number): Vec3 {
  return [scale * a[0], scale * a[1], scale * a[2]]
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}

function hasMotion(v: Vec3) {
  return Math.hypot(v[0], v[1], v[2]) > motionTolerance
}

function meetsPlanes(vector: Vec3, planes: readonly Plane[], tolerance: number) {
  return planes.every(({ normal, offset }) => dot(vector, normal) >= offset - tolerance)
}

function closestFeasibleTime(origin: Vec3, direction: Vec3, targetTime: number,
  planes: readonly Plane[], tolerance: number): number | undefined {
  let first = -Infinity
  let last = Infinity
  for (const { normal, offset } of planes) {
    const required = offset - dot(origin, normal)
    const rate = dot(direction, normal)
    if (Math.abs(rate) <= Number.EPSILON) {
      if (required > tolerance) return undefined
      continue
    }
    if (rate > 0) first = Math.max(first, required / rate)
    else last = Math.min(last, required / rate)
    if (first > last) return undefined
  }
  return Math.max(first, Math.min(last, targetTime))
}

function projectOnPlanes(target: Vec3, planes: readonly Plane[], tolerance: number, vertices = false): Vec3 | undefined {
  let best: Vec3 | undefined
  let bestDistance = Infinity
  const consider = (candidate: Vec3) => {
    const distance = Math.hypot(candidate[0] - target[0], candidate[1] - target[1], candidate[2] - target[2])
    if (distance < bestDistance && meetsPlanes(candidate, planes, tolerance)) {
      best = candidate
      bestDistance = distance
    }
  }
  consider(zero)
  for (let i = 0; i < planes.length; i++) {
    const { normal: a, offset: offsetA } = planes[i]
    consider(addScaled(target, a, offsetA - dot(target, a)))
    for (let j = 0; j < i; j++) {
      const { normal: b, offset: offsetB } = planes[j]
      const edge = cross(a, b)
      const lengthSquared = dot(edge, edge)
      if (lengthSquared <= Number.EPSILON * Number.EPSILON) continue
      // The planes meet on a line. Find its point nearest the origin, then keep
      // the component of the requested motion along that line.
      const origin = scaled(addScaled(scaled(cross(b, edge), offsetA), cross(edge, a), offsetB), 1 / lengthSquared)
      if (vertices) {
        // A third plane may bound the line at a vertex. Intersect the other
        // half spaces along the line rather than enumerating every triple.
        const direction = scaled(edge, 1 / Math.sqrt(lengthSquared))
        const time = closestFeasibleTime(origin, direction, dot(target, direction), planes, tolerance)
        if (time !== undefined) consider(addScaled(origin, direction, time))
      } else {
        consider(addScaled(origin, edge, dot(target, edge) / lengthSquared))
      }
    }
  }
  return best
}

function clip(displacement: Vec3, normals: Vec3[]): Vec3 {
  const tolerance = Math.hypot(...displacement) * 1e-13
  let allowed = displacement
  for (let pass = 0; pass < maxContactPasses; pass++) {
    let projected = false
    for (const normal of normals) {
      const inward = dot(allowed, normal)
      if (inward < -tolerance) {
        allowed = addScaled(allowed, normal, -inward)
        projected = true
      }
    }
    if (!projected) return allowed
  }
  const planes = normals.map(normal => ({ normal, offset: 0 }))
  if (meetsPlanes(allowed, planes, tolerance)) return allowed
  return projectOnPlanes(displacement, planes, tolerance) ?? zero
}

/**
 * Builds a collider index for an upright capsule. Positions are at the feet.
 * The caller supplies desired displacement and collider poses in metres.
 */
export function createCharacterMover({ radius, height }: Capsule, colliders: readonly WorldCollider[]) {
  if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(height) || height / 2 < radius) {
    throw new RangeError('Capsule height must be at least its diameter, with finite positive dimensions')
  }
  const body = { radius, height }
  const slop = contactSlop(radius)
  function colliderInfo(collider: WorldCollider, oneWay: boolean): ColliderInfo {
    return Object.freeze({
      id: collider.id,
      categoryBits: categoryMask(collider.categoryBits ?? 1),
      maskBits: categoryMask(collider.maskBits ?? allCategoryBits),
      trigger: collider.trigger === true,
      oneWay
    })
  }

  function prepareCollider(collider: StaticCollider): PreparedCollider {
    let result
    let platformTop: number | undefined
    if ('kind' in collider) {
      if (collider.oneWay) throw new RangeError('Only box top faces can be one-way platforms')
      const a = collider.kind === 'sphere' ? collider.center : collider.a
      const b = collider.kind === 'sphere' ? collider.center : collider.b
      if (!finiteVector(a) || !finiteVector(b) || !Number.isFinite(collider.radius) || collider.radius <= 0) {
        throw new RangeError('Static spheres and capsules need finite positions and a positive finite radius')
      }
      result = prepareRound(a, b, collider.radius, body)
    } else {
      const { min, max, yaw } = collider
      if (!finiteVector(min) || !finiteVector(max) || min.some((value, axis) => value >= max[axis]) ||
          !Number.isFinite(yaw ?? 0)) {
        throw new RangeError('Static boxes need finite bounds with positive extents and a finite yaw')
      }
      result = prepareBox(collider, body)
      if (collider.oneWay) platformTop = max[1]
    }
    if (!finiteVector(result.boundsMin) || !finiteVector(result.boundsMax)) {
      throw new RangeError('Static collider and mover bounds exceed the numeric range')
    }
    return { ...result, info: colliderInfo(collider, platformTop !== undefined), platformTop }
  }
  function prepareWorldCollider(collider: WorldCollider): PreparedCollider[] {
    if ('kind' in collider && (collider.kind === 'mesh' || collider.kind === 'convex')) {
      if (collider.oneWay) throw new RangeError('Only box top faces can be one-way platforms')
      const info = colliderInfo(collider, false)
      if (collider.kind === 'mesh') return prepareMesh(collider, body).map(part => ({ ...part, info }))
      return [{ ...prepareConvex(collider, body), info }]
    }
    return [prepareCollider(collider)]
  }

  const queryStatic = createSpatialIndex(colliders.flatMap(prepareWorldCollider))
  let movingIndex: { query: typeof queryStatic; update?: (slot: number, collider: PreparedCollider) => void } | undefined

  /** Replaces the moving colliders with their poses for the next move. */
  function setMovingColliders(colliders: readonly StaticCollider[], { incremental = false } = {}) {
    const prepared = colliders.map(prepareCollider)
    movingIndex = incremental ? createRefittableSpatialIndex(prepared)
      : prepared.length ? { query: createSpatialIndex(prepared) } : undefined
  }

  /** Replaces one slot in an incremental moving index. Slots follow the last snapshot's input order. */
  function updateMovingCollider(slot: number, collider: StaticCollider) {
    if (!movingIndex?.update) throw new RangeError('Set an incremental moving collider snapshot before updating slots')
    movingIndex.update(slot, prepareCollider(collider))
  }

  function castAgainstCollider(prepared: PreparedCollider, start: Vec3,
    displacement: Vec3): MovingColliderHit | undefined {
    const initial = contactAt(prepared, start)
    if (initial && initial.depth > slop + contactTolerance) {
      return { kind: 'initial-overlap', fraction: 0, ...initial }
    }
    const hit = castAgainst(prepared, start, displacement)
    return hit && { kind: 'hit', ...hit }
  }

  /**
   * Queries first contact against one collider translating linearly during the step.
   * Both bodies start at their supplied poses. Apply the fraction to both displacements
   * to advance them to contact. A step that can finish returns undefined.
   * Initial penetration deeper than the contact slop returns a separate result at t=0.
   */
  function castMovingCollider(start: Vec3, displacement: Vec3, collider: WorldCollider,
    colliderDisplacement: Vec3, filter?: ColliderFilter): MovingColliderHit | undefined {
    const relative = addScaled(displacement, colliderDisplacement, -1)
    const prepared = prepareWorldCollider(collider)
    if (!finiteVector(start) || !finiteVector(displacement) || !finiteVector(colliderDisplacement) ||
        !finiteVector(addScaled(start, displacement, 1)) || !finiteVector(addScaled(start, relative, 1)) ||
        prepared.some(shape => !finiteVector(addScaled(shape.boundsMin, colliderDisplacement, 1)) ||
          !finiteVector(addScaled(shape.boundsMax, colliderDisplacement, 1)))) {
      throw new RangeError('Relative sweep requires finite XYZ poses and displacements')
    }

    const blocks = solidMatcher(start, relative, filter)
    let best: MovingColliderHit | undefined
    for (const shape of prepared) {
      if (!blocks(shape)) continue
      const hit = castAgainstCollider(shape, start, relative)
      if (hit?.kind === 'initial-overlap') {
        if (best?.kind !== 'initial-overlap' || hit.depth > best.depth) best = hit
      } else if (hit && (!best || hit.fraction < best.fraction)) {
        best = hit
      }
    }
    return best
  }

  function query(start: Vec3, end = start) {
    const nearby = queryStatic(start, end)
    return movingIndex ? nearby.concat(movingIndex.query(start, end)) : nearby
  }

  /** Reports positive penetration at a pose, including trigger volumes. */
  function overlap(position: Vec3, filter?: ColliderFilter): ColliderOverlap[] {
    if (!finiteVector(position)) throw new RangeError('Mover overlap position must be a finite XYZ vector')
    const matches = queryMatcher(filter)
    const contacts: ColliderOverlap[] = []
    for (const collider of query(position)) {
      if (!matches(collider.info)) continue
      const contact = contactAt(collider, position)
      if (contact && contact.depth > 0) contacts.push({ collider: collider.info, ...contact })
    }
    return contacts
  }

  /** Queries the first obstruction in the current snapshot before sliding or depenetrating. */
  function cast(start: Vec3, displacement: Vec3, filter?: ColliderFilter): ColliderCast | undefined {
    const target = addScaled(start, displacement, 1)
    if (!finiteVector(start) || !finiteVector(displacement) || !finiteVector(target)) {
      throw new RangeError('Mover start, displacement and target must be finite XYZ vectors')
    }
    const blocks = solidMatcher(start, displacement, filter)
    let first: ColliderCast | undefined
    for (const collider of query(start, target)) {
      if (!blocks(collider)) continue
      const hit = castAgainstCollider(collider, start, displacement)
      if (hit?.kind === 'initial-overlap') return { ...hit, collider: collider.info }
      if (hit && (!first || hit.fraction < first.fraction)) first = { ...hit, collider: collider.info }
    }
    return first
  }

  function contactsAt(position: Vec3, blocks: (collider: PreparedCollider) => boolean): Contact[] {
    const contacts: Contact[] = []
    for (const collider of query(position)) {
      if (!blocks(collider)) continue
      const contact = contactAt(collider, position)
      if (contact) contacts.push(contact)
    }
    return contacts
  }

  function separate(start: Vec3, blocks: (collider: PreparedCollider) => boolean): Vec3 {
    let position = start
    for (let pass = 0; pass < maxContactPasses; pass++) {
      const contacts = contactsAt(position, blocks)
      let correction: Vec3 = zero
      for (const { normal, depth } of contacts) {
        const push = depth - slop - dot(correction, normal)
        if (push > contactTolerance) correction = addScaled(correction, normal, push)
      }
      if (!hasMotion(correction)) break
      if (contacts.some(({ normal, depth }) => dot(correction, normal) < depth - slop - contactTolerance)) {
        const planes = contacts.map(({ normal, depth }) => ({ normal, offset: depth - slop }))
        const projected = projectOnPlanes(zero, planes, contactTolerance)
        if (projected) {
          correction = projected
        } else {
          const vertex = projectOnPlanes(zero, planes, contactTolerance, true)
          if (vertex) {
            // Nearly parallel contact planes can meet far beyond the original
            // shapes. Advance locally and refresh the contact planes there.
            const length = Math.hypot(...vertex)
            const limit = Math.max(radius, Math.hypot(...correction))
            correction = length > limit ? scaled(vertex, limit / length) : vertex
          }
        }
      }
      position = addScaled(position, correction, 1)
    }
    return position
  }

  function move(start: Vec3, displacement: Vec3, filter?: ColliderFilter): MoveResult {
    if (!finiteVector(start) || !finiteVector(displacement) || !finiteVector(addScaled(start, displacement, 1))) {
      throw new RangeError('Mover start, displacement and target must be finite XYZ vectors')
    }

    const blocks = solidMatcher(start, displacement, filter)
    let position = separate([start[0], start[1], start[2]], blocks)
    let remaining = displacement
    let firstFraction = 1
    let casts = 0
    while (casts < maxCasts && hasMotion(remaining)) {
      const target = addScaled(position, remaining, 1)
      let fraction = 1
      let normals: Vec3[] = []
      for (const collider of query(position, target)) {
        if (!blocks(collider)) continue
        const hit = castAgainst(collider, position, remaining)
        if (!hit) continue
        if (hit.fraction < fraction - fractionTolerance) normals = []
        if (hit.fraction <= fraction + fractionTolerance) {
          fraction = Math.min(fraction, hit.fraction)
          normals.push(hit.normal)
        }
      }
      if (casts === 0) firstFraction = fraction
      casts++
      position = separate(addScaled(position, remaining, fraction), blocks)
      if (fraction === 1) {
        remaining = zero
        break
      }

      for (const contact of contactsAt(position, blocks)) normals.push(contact.normal)
      const unspent = scaled(remaining, 1 - fraction)
      remaining = clip(unspent, normals)
      if (fraction === 0 && remaining === unspent) {
        remaining = zero
        break
      }
    }
    const maxResidualOverlap = contactsAt(position, blocks).reduce((max, contact) => Math.max(max, contact.depth), 0)
    const castLimitReached = casts === maxCasts && hasMotion(remaining)
    // Copy the zero vector so callers cannot mutate the solver's shared constant.
    const remainingDisplacement: Vec3 = castLimitReached ? remaining : [0, 0, 0]
    return { position, firstFraction, casts, castLimitReached, remainingDisplacement, maxResidualOverlap }
  }

  return { move, cast, setMovingColliders, updateMovingCollider, castMovingCollider, overlap }
}
