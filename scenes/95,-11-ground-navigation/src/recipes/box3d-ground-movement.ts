import { createCharacterMover, type Capsule, type StaticCollider, type Vec3 } from '../character-mover/index'

type GroundOptions = { stepHeight?: number; snapDistance?: number; floorY?: number; ignoreBelow?: number }
type Support = { position: Vec3; supportNormal: Vec3 }
type GroundMove = { position: Vec3; supportNormal?: Vec3; mode: 'walk' | 'step' | 'blocked' }

function advance([x, y, z]: Vec3, [dx, dy, dz]: Vec3, fraction = 1): Vec3 {
  return [x + dx * fraction, y + dy * fraction, z + dz * fraction]
}

/** Horizontal walking policy with a 45-degree support limit and a bounded ground snap. */
export function createGroundMover(body: Capsule, colliders: readonly StaticCollider[], {
  stepHeight = 0.25, snapDistance = 0.15, floorY = 0, ignoreBelow = 0
}: GroundOptions = {}) {
  if (![stepHeight, snapDistance, floorY, ignoreBelow].every(Number.isFinite) ||
      stepHeight < 0 || snapDistance <= 0 || ignoreBelow < 0) {
    throw new RangeError('Ground thresholds must be finite, with a positive snap distance')
  }
  // The Lab threshold is relative to the authored floor. Keep the floor itself for the support probe.
  const mover = createCharacterMover(body, colliders.filter(collider =>
    'kind' in collider || collider.max[1] <= floorY || collider.max[1] >= floorY + ignoreBelow))

  function supportBelow(position: Vec3, range: number): Support | undefined {
    const down: Vec3 = [0, -range, 0]
    const hit = mover.cast(position, down)
    if (hit?.kind !== 'hit' || hit.normal[1] < Math.SQRT1_2 - 1e-8) return undefined
    return { position: advance(position, down, hit.fraction), supportNormal: hit.normal }
  }

  function tryStep(start: Vec3, forward: Vec3): Support | undefined {
    const up: Vec3 = [0, stepHeight, 0]
    if (mover.cast(start, up)) return undefined
    const raised = advance(start, up)
    if (mover.cast(raised, forward)) return undefined
    const landing = supportBelow(advance(raised, forward), stepHeight + snapDistance)
    if (!landing || landing.position[1] <= start[1] + 1e-6) return undefined
    return landing
  }

  function walk(start: Vec3, forward: Vec3): GroundMove {
    if (forward[1] !== 0) throw new RangeError('Ground walk requires a horizontal displacement')
    const support = supportBelow(start, snapDistance)
    const feet = support?.position ?? start
    const direct = mover.cast(feet, forward)
    if (!direct) {
      const position = advance(feet, forward)
      const snapped = support && supportBelow(position, snapDistance)
      return { position, ...snapped, mode: 'walk' }
    }
    if (direct.kind === 'initial-overlap') return { position: feet, mode: 'blocked' }

    const step = support && stepHeight > 0 && tryStep(feet, forward)
    if (step) return { ...step, mode: 'step' }
    const position = advance(feet, forward, direct.fraction)
    const snapped = support && supportBelow(position, snapDistance)
    return { position, ...snapped, mode: 'blocked' }
  }

  return { walk }
}
