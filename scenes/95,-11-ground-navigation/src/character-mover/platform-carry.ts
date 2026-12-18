import type { ColliderFilter, ColliderId, ColliderInfo, MovingColliderHit, StaticCollider, Vec3, createCharacterMover } from './index.js'

type Mover = ReturnType<typeof createCharacterMover>

export type PlatformRiderState = {
  feet: Vec3
  movingColliders: readonly StaticCollider[]
}

export type PlatformPose = { center: Vec3; yaw?: number }

export type PlatformCarryResult = PlatformRiderState & {
  status: 'carried' | 'blocked' | 'unsupported'
  supportId?: ColliderId
}

const groundProbe: Vec3 = [0, -0.15, 0]
const zero: Vec3 = [0, 0, 0]
const contactAllowance = 0.006
const walkableNormalY = Math.SQRT1_2
const maxYawSlice = Math.PI / 12

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

function supported(hit: MovingColliderHit | undefined): hit is MovingColliderHit {
  return hit !== undefined && hit.normal[1] >= walkableNormalY &&
    (hit.kind === 'hit' || hit.depth <= contactAllowance)
}

/** Finds the current walkable support within 15 cm of the rider's feet. */
export function findPlatformSupport(mover: Pick<Mover, 'cast'>, feet: Vec3, filter?: ColliderFilter): ColliderId | undefined {
  const hit = mover.cast(feet, groundProbe, filter)
  return supported(hit) ? hit.collider.id : undefined
}

/**
 * Sweeps a rider along a box platform's translation and shortest yaw change.
 * Keep the mover's current world in sync with the supplied moving snapshot.
 * The mover indexes the new platform pose only after every slice and the final
 * support check succeed. The caller applies the returned feet and platform
 * snapshot together before advancing the rider's own movement.
 */
export function carryPlatformRider(mover: Mover, state: PlatformRiderState, platformId: ColliderId,
  pose: PlatformPose, filter?: ColliderFilter): PlatformCarryResult {
  const { feet, movingColliders } = state
  const supportId = findPlatformSupport(mover, feet, filter)
  const index = movingColliders.findIndex(collider => collider.id === platformId)
  const platform = movingColliders[index]
  if (supportId !== platformId || !platform || 'kind' in platform) {
    return { ...state, status: 'unsupported', supportId }
  }
  if (movingColliders.findIndex((collider, i) => i !== index && collider.id === platformId) !== -1) {
    throw new RangeError('Moving platforms require unique collider IDs')
  }

  const { min, max, yaw: startYaw = 0 } = platform
  const { center, yaw = startYaw } = pose
  if (center.length !== 3 || !center.every(Number.isFinite) || !Number.isFinite(yaw)) {
    throw new RangeError('Platform pose must be finite')
  }
  const startCenter: Vec3 = [min[0] / 2 + max[0] / 2, min[1] / 2 + max[1] / 2, min[2] / 2 + max[2] / 2]
  const [offsetX, offsetY, offsetZ] = subtract(feet, startCenter)
  const localX = offsetX * Math.cos(startYaw) + offsetZ * Math.sin(startYaw)
  const localZ = -offsetX * Math.sin(startYaw) + offsetZ * Math.cos(startYaw)
  const centerDelta = subtract(center, startCenter)
  const yawDelta = Math.atan2(Math.sin(yaw - startYaw), Math.cos(yaw - startYaw))
  const slices = Math.max(1, Math.ceil(Math.abs(yawDelta) / maxYawSlice))
  const withoutSupport = { ...filter, predicate: (collider: ColliderInfo) =>
    collider.id !== platformId && (!filter?.predicate || filter.predicate(collider)) }
  const blocked: PlatformCarryResult = { ...state, status: 'blocked', supportId }
  let position = feet
  for (let slice = 1; slice <= slices; slice++) {
    const fraction = slice / slices
    const angle = startYaw + fraction * yawDelta
    const target: Vec3 = [
      startCenter[0] + fraction * centerDelta[0] + localX * Math.cos(angle) - localZ * Math.sin(angle),
      startCenter[1] + fraction * centerDelta[1] + offsetY,
      startCenter[2] + fraction * centerDelta[2] + localX * Math.sin(angle) + localZ * Math.cos(angle)
    ]
    const delta = subtract(target, position)
    if (mover.cast(position, delta, withoutSupport)?.kind === 'initial-overlap') return blocked
    const moved = mover.move(position, delta, withoutSupport)
    if (moved.castLimitReached || moved.maxResidualOverlap > contactAllowance ||
      Math.hypot(...subtract(target, moved.position)) > contactAllowance) return blocked
    position = moved.position
  }

  const nextPlatform: StaticCollider = {
    ...platform, yaw,
    min: [min[0] + centerDelta[0], min[1] + centerDelta[1], min[2] + centerDelta[2]],
    max: [max[0] + centerDelta[0], max[1] + centerDelta[1], max[2] + centerDelta[2]]
  }
  if (!supported(mover.castMovingCollider(position, groundProbe, nextPlatform, zero, filter))) return blocked

  const next = movingColliders.slice()
  next[index] = nextPlatform
  mover.setMovingColliders(next)
  return { status: 'carried', supportId, feet: position, movingColliders: next }
}
