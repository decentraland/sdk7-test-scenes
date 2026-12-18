import { describe, expect, it } from 'vitest'
import detourMeshes from '../src/generated/detour-meshes'
import navcatMeshes from '../src/generated/meshes'
import { openNavigation as openDetour } from '../src/navmesh/detour-runtime'
import { openNavigation as openNavcat } from '../src/navmesh/navcat-runtime'
import { createArenaRouteFollower, moveArenaCrowd } from '../src/navmesh/examples/arena-mover'
import { createCrowdObserver, createNavcatCrowd } from '../src/crowd'
import { OPPOSING_GROUPS } from '../src/arena'
import { GATE, GATE_SIZE, SCENARIOS } from '../src/navmesh/examples/layout'
import type { Backend, Point } from '../src/navmesh/types'
import referenceRoutes from '../src/reference-routes.json'

const gate = {
  min: [GATE.x - GATE_SIZE[0] / 2, GATE.y - GATE_SIZE[1] / 2, GATE.z - GATE_SIZE[2] / 2] as const,
  max: [GATE.x + GATE_SIZE[0] / 2, GATE.y + GATE_SIZE[1] / 2, GATE.z + GATE_SIZE[2] / 2] as const
}

function run(follower: ReturnType<typeof createArenaRouteFollower>) {
  for (let tick = 0; tick < 600; tick++) {
    const status = follower.advance(0.1)
    if (status !== 'moving') return status
  }
  return 'timeout'
}

describe.each(['navcat', 'detour'] as const)('%s arena routes through Box3D', backend => {
  async function open(backend: Backend, doorOpen: boolean) {
    const state = doorOpen ? 'open' : 'closed'
    return backend === 'navcat'
      ? openNavcat({ format: 1, backend, mesh: navcatMeshes[state] })
      : openDetour({ format: 1, backend, mesh: detourMeshes[state] })
  }

  it.each(SCENARIOS)('$id', async ({ start, goal, doorOpen, expected, via }) => {
    const navigation = await open(backend, doorOpen)
    try {
      const route = navigation.route(start, goal)
      expect(route.status).toBe(expected)
      if (route.status !== 'complete') return
      if (via) expect(route.points.some(([x, y]) => y > 1 && y < 2.9 && (via === 'west' ? x < 5 : x > 11))).toBe(true)
      const follower = createArenaRouteFollower()
      follower.setObstacle(doorOpen ? undefined : gate)
      follower.assign(start, route.points)
      expect(run(follower), JSON.stringify(follower.position())).toBe('arrived')
      const end = follower.position()
      expect(Math.hypot(...end.map((value, i) => value - goal[i]))).toBeLessThan(0.15)
    } finally {
      navigation.dispose()
    }
  })

  it('stops a stale route at the live gate, then follows a new route', async () => {
    const { start, goal } = SCENARIOS[0]
    const openNavigation = await open(backend, true)
    const closedNavigation = await open(backend, false)
    try {
      const follower = createArenaRouteFollower()
      follower.assign(start, openNavigation.route(start, goal).points)
      for (let tick = 0; tick < 20; tick++) expect(follower.advance(0.1)).toBe('moving')
      follower.setObstacle(gate)
      expect(run(follower)).toBe('blocked')
      const blockedAt: Point = follower.position()
      expect(blockedAt[2]).toBeLessThan(GATE.z)
      const replan = closedNavigation.route(blockedAt, goal)
      expect(replan.status).toBe('complete')
      follower.assign(blockedAt, replan.points)
      expect(run(follower), JSON.stringify(follower.position())).toBe('arrived')
    } finally {
      openNavigation.dispose()
      closedNavigation.dispose()
    }
  })
})

describe.each(referenceRoutes)('$backend arena replays through Box3D', ({ scenarios }) => {
  it.each(SCENARIOS)('$id', ({ id, start, goal, doorOpen, expected }) => {
    const reference = scenarios.find(scenario => scenario.id === id)
    expect(reference?.status).toBe(expected)
    if (reference?.status !== 'complete') return
    const points = reference.points.map(([x, y, z]): Point => [x, y, z])
    const follower = createArenaRouteFollower()
    follower.setObstacle(doorOpen ? undefined : gate)
    follower.assign(start, points)
    expect(run(follower), JSON.stringify(follower.position())).toBe('arrived')
    expect(Math.hypot(...follower.position().map((value, i) => value - goal[i]))).toBeLessThan(0.15)
  })
})

it('runs the existing six-agent crossing with Box3D contact resolution', () => {
  const crowd = moveArenaCrowd(createNavcatCrowd(navcatMeshes.open))
  const observer = createCrowdObserver()
  crowd.positions().splice(0, 1)
  expect(crowd.positions()).toHaveLength(6)
  for (let tick = 0; tick < OPPOSING_GROUPS.steps; tick++) {
    crowd.step(OPPOSING_GROUPS.stepSeconds)
    observer.observe(crowd.positions())
  }
  expect(observer.metrics()).toMatchObject({ arrived: 6, overlapSteps: 0 })
})
