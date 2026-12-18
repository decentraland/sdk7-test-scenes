import { createCharacterMover, type StaticBox } from '../character-mover/index'
import type { Point, Route } from '../navmesh/types'
import type { Rect } from './clearance'
import { inspectBridgeRoute } from './destructible-bridge'
import { BRIDGE_BOUNDS, bridgeSurfaces, containsXZ, rectHole, supportedBridgeStep, type Hole } from './destructible-layout'

export const MAX_RANDOM_BRIDGE_HOLES = 16
export type BridgeDamage = { bounds: Rect; center: Point; hole: Hole }

export function bridgeFloorProbe(colliders: readonly StaticBox[]) {
  // This readback is compared with an SDK ray. A character-sized probe can
  // legitimately catch the far edge while the ray falls through the hole.
  const mover = createCharacterMover({ radius: .001, height: .002 }, colliders)
  return ([x, y, z]: Point) => {
    const hit = mover.cast([x, y + .1, z], [0, -.2, 0])
    return hit?.kind === 'hit' && hit.normal[1] > .999999
  }
}

export function createRandomBridge(seed: number) {
  let state = seed >>> 0
  const damage: BridgeDamage[] = []
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 0x100000000
  }
  return {
    seed: seed >>> 0,
    get holes() { return damage.map(({ hole }) => hole) },
    get count() { return damage.length },
    breakNext(): BridgeDamage | undefined {
      if (damage.length >= MAX_RANDOM_BRIDGE_HOLES) return
      const [left, back, right, front] = BRIDGE_BOUNDS
      for (let attempt = 0; attempt < 32; attempt++) {
        const x = left + .18 + random() * (right - left - .36)
        const z = back + .18 + random() * (front - back - .36)
        // A centre on surviving support guarantees that this blast removes new floor.
        if (damage.some(({ hole }) => containsXZ(hole, [x, z]))) continue
        const halfWidth = .36 + 1.25 * random(), halfDepth = .36 + 1.25 * random()
        const bounds: Rect = [Math.max(left, x - halfWidth), Math.max(back, z - halfDepth),
          Math.min(right, x + halfWidth), Math.min(front, z + halfDepth)]
        const patch: BridgeDamage = { bounds, center: [x, 0, z], hole: rectHole(bounds) }
        damage.push(patch)
        return patch
      }
    },
    repairLast() { return damage.pop() }
  }
}

export function runtimeBridgeRectangles(holes: readonly Hole[]): Rect[] {
  // Only this recipe's orthogonal holes reach the primitive collider controller.
  // The exact subtraction also supplies the meshes of the raster backends.
  return bridgeSurfaces(holes).map(({ vertices }) => {
    const [x0, , z0] = vertices[0], [x1, , z1] = vertices[2]
    return [x0, z0, x1, z1]
  })
}

export function safeRandomBridgeRoute(
  query: () => Route, from: Point, to: Point, radius: number, holes: readonly Hole[]
) {
  if (!supportedBridgeStep(from, from, radius, holes) || !supportedBridgeStep(to, to, radius, holes)) {
    return { outcome: 'support-lost' as const, points: [], metres: 0, clearance: null }
  }
  const checked = inspectBridgeRoute(query(), from, to, radius, holes)
  if (checked.outcome === 'unsafe') {
    return { outcome: 'rejected-unsafe' as const, points: [], metres: 0, clearance: checked.clearance }
  }
  return checked
}
