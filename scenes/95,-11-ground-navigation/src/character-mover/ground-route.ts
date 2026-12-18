import { createCharacterMover, type Capsule, type StaticBox, type Vec3, type WorldCollider } from './index'

const movingObstacle = 'ground-route obstacle'
const distance = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const delta = (a: Vec3, b: Vec3): Vec3 => [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
const maxStep = 0.04
const maxSupportChange = 0.25
const supportRange = 0.4
const positionTolerance = 0.015
const contactClearance = 0.006

export function createGroundRouteFollower(body: Capsule, colliders: readonly WorldCollider[]) {
  const mover = createCharacterMover(body, colliders)
  let feet: Vec3 = [0, 0, 0]
  let points: readonly Vec3[] = []
  let waypoint = 0
  let along: Vec3 = feet

  function grounded([x, y, z]: Vec3): Vec3 | undefined {
    // Navmesh height can differ from the tilted surface under a rounded foot.
    const hit = mover.cast([x, y + supportRange, z], [0, -2 * supportRange, 0], { excludeId: movingObstacle })
    if (hit?.kind === 'hit' && hit.normal[1] > 0) {
      return [x, y + supportRange * (1 - 2 * hit.fraction) + contactClearance, z]
    }
  }

  function canStepOnto(from: Vec3, support: Vec3) {
    const rise = support[1] - from[1]
    if (rise <= positionTolerance || mover.cast(from, [0, rise, 0])) return false
    const raised: Vec3 = [from[0], support[1], from[2]]
    return !mover.cast(raised, delta(raised, support))
  }

  return {
    setObstacle(obstacle: StaticBox | undefined) {
      mover.setMovingColliders(obstacle ? [{ ...obstacle, id: movingObstacle }] : [])
    },
    assign(start: Vec3, route: readonly Vec3[]) {
      feet = start
      along = start
      points = route
      waypoint = 0
    },
    position: () => feet,
    advance(metres: number) {
      while (waypoint < points.length && metres > 1e-7) {
        const target = points[waypoint]
        const length = distance(along, target)
        const step = Math.min(metres, maxStep, length)
        const fraction = length === 0 ? 1 : step / length
        const next: Vec3 = fraction === 1 ? target : [
          along[0] + (target[0] - along[0]) * fraction,
          along[1] + (target[1] - along[1]) * fraction,
          along[2] + (target[2] - along[2]) * fraction
        ]
        const supported = grounded(next)
        if (!supported || Math.abs(supported[1] - feet[1]) > maxSupportChange) return 'blocked'
        const moved = mover.move(feet, delta(feet, supported))
        if (moved.castLimitReached || moved.maxResidualOverlap > 0.006) return 'blocked'
        if (distance(moved.position, supported) <= positionTolerance) feet = moved.position
        else if (canStepOnto(feet, supported)) feet = supported
        else {
          feet = moved.position
          return 'blocked'
        }
        along = next
        metres -= step
        if (fraction === 1) waypoint++
      }
      return waypoint === points.length ? 'arrived' : 'moving'
    }
  }
}
