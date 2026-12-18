import { createGroundRouteFollower } from '../../character-mover/ground-route'
import { meshSurfaces } from '../../character-mover/surface-support'
import { OPPOSING_GROUPS } from '../../arena'
import type { CrowdRun } from '../../crowd'
import { createNpcContactTick } from '../../recipes/box3d-npc-contact-tick'
import type { Point } from '../types'
import { getSurfaces } from './layout'

export const arenaBody = { radius: 0.25, height: 0.9 }

const arenaSurfaces = meshSurfaces(getSurfaces(true))

export function createArenaRouteFollower() {
  return createGroundRouteFollower(arenaBody, arenaSurfaces)
}

export function moveArenaCrowd(crowd: CrowdRun): CrowdRun {
  const { agents, radius, height, maxSpeed } = OPPOSING_GROUPS
  let feet = agents.map(({ start }) => start)
  const collision = createNpcContactTick({ radius, height }, arenaSurfaces,
    feet.map((position, id) => ({ id, position })))
  return {
    step(dt) {
      crowd.step(dt)
      const intents = new Map(crowd.positions().map(([x, , z], id) => {
        const [px, , pz] = feet[id]
        const dx = x - px, dz = z - pz
        const length = Math.hypot(dx, dz)
        const fraction = length === 0 ? 1 : Math.min(1, maxSpeed * dt / length)
        return [id, [dx * fraction, 0, dz * fraction] as Point]
      }))
      feet = collision.tick(intents).map(({ position }) => position)
    },
    positions: () => feet.map(([x, y, z]) => [x, y, z])
  }
}
