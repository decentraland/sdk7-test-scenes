import { createCharacterMover, type StaticBox } from '../character-mover/index'
import { carryPlatformRider } from '../character-mover/platform-carry'
import { hasSurfaceSupport, meshSurfaces } from '../character-mover/surface-support'
import type { Point } from '../navmesh/types'
import { AGENT_RADII, roundSurfaces, type Profile, type Round } from './layout'
import { createRouteFollower, type ProceduralRoute } from './routes'

export function roundGateBox({ gate: { x0, x1, z0, z1, y0, y1 } }: Round): StaticBox {
  const y = (y0 + y1) / 2 + .35
  return { min: [x0, y - 1, z0], max: [x1, y + 1, z1] }
}

export const roundLiftSize = [1.75, .12, 1.65] as const
const liftId = 'service lift'

export function followRoundRoute(round: Round, profile: Profile, from: Point, route: ProceduralRoute,
  removedSupport: boolean, gate?: StaticBox) {
  const body = { radius: AGENT_RADII[profile], height: 1.6 }
  const support = createCharacterMover(body, meshSurfaces(roundSurfaces(round, removedSupport)))
  const obstacles = createCharacterMover(body, gate ? [gate] : [])
  const cabinCenter = round.portals.find(({ kind }) => kind === 'lift')?.waypoints[1]
  return createRouteFollower(from, route, (start, end, portal) => {
    const delta: Point = [end[0] - start[0], end[1] - start[1], end[2] - start[2]]
    if (obstacles.cast(start, delta)) return false
    if (portal === 'lift' && delta[1] !== 0 && cabinCenter &&
        [start, end].every(([x, , z]) => Math.hypot(x - cabinCenter[0], z - cabinCenter[2]) < 1e-6)) {
      const [x, , z] = cabinCenter
      const y = start[1]
      const [width, thickness, depth] = roundLiftSize
      const cabin = { id: liftId, min: [x - width / 2, y - thickness, z - depth / 2] as const,
        max: [x + width / 2, y, z + depth / 2] as const }
      support.setMovingColliders([cabin])
      const carried = carryPlatformRider(support, { feet: start, movingColliders: [cabin] }, liftId,
        { center: [x, end[1] - thickness / 2, z] })
      support.setMovingColliders([])
      return carried.status === 'carried' && Math.hypot(
        carried.feet[0] - end[0], carried.feet[1] - end[1], carried.feet[2] - end[2]) < .006
    }
    // Hands or the authored connector own motion while the feet leave static support.
    if (portal && portal !== 'stairs') return !support.cast(start, delta)
    const samples = Math.max(1, Math.ceil(Math.hypot(...delta) / .08))
    for (let i = 1; i <= samples; i++) {
      const sample: Point = [start[0] + delta[0] * i / samples, start[1] + delta[1] * i / samples,
        start[2] + delta[2] * i / samples]
      if (!hasSurfaceSupport(support, sample, .34)) return false
    }
    return true
  })
}
