import { afterAll, beforeAll, expect, test } from 'vitest'
import { openNavigation } from '../creator/navcat/src/navmesh/runtime.mjs'
import { bakeNavcatMesh, NAVIGATION_BAKE } from '../src/navigation'
import type { Navigation, Point } from '../src/navmesh/types'
import { createNavigationDemo, door, type DemoEvent, type Scenario } from '../src/recipes/authoritative-navigation/demo'
import { canSweep, followRoute, requestRoute } from '../src/recipes/authoritative-navigation/movement'
import { collectBlockoutSurfaces } from '../tools/navmesh/blockout-surfaces.mjs'
import blockout from '../tools/navmesh/blockout.json'

let navigation: Navigation
beforeAll(async () => {
  const { surfaces, settings } = collectBlockoutSurfaces(blockout)
  navigation = await openNavigation({ format: 1, backend: 'navcat', mesh: bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }) })
})
afterAll(() => navigation?.dispose())

const controls: { scenario: Scenario; outcome: 'arrived' | 'stopped'; expected: string[]; goal?: Point }[] = [
  { scenario: 'doorway', outcome: 'arrived', expected: ['start:primary', 'arrived:primary'], goal: [7.5, 0, 9] },
  { scenario: 'door-closes', outcome: 'arrived',
    expected: ['start:primary', 'blocked:primary:unsafe-step', 'start:fallback', 'arrived:fallback'], goal: [5.4, 0, 5.85] },
  { scenario: 'target-upstairs', outcome: 'arrived',
    expected: ['start:primary', 'blocked:primary:goal-floor', 'start:fallback', 'arrived:fallback'], goal: [5.4, 0, 5.85] },
  { scenario: 'both-blocked', outcome: 'stopped',
    expected: ['start:primary', 'blocked:primary:unsafe-step', 'start:fallback', 'blocked:fallback:unsafe-step', 'stop'] }
]

function eventKey(event: DemoEvent) {
  if (event.kind === 'stop') return event.kind
  const key = `${event.kind}:${event.target}`
  return event.kind === 'blocked' ? `${key}:${event.reason}` : key
}

test.each(controls)('$scenario emits the HTN trace and respects physical clearance', ({ scenario, outcome, expected, goal }) => {
  let queries = 0
  const demo = createNavigationDemo({ route(from, to) { queries++; return navigation.route(from, to) } }, blockout, scenario)
  const events: string[] = []
  for (let tick = 0; tick < 160 && demo.state().outcome === 'working'; tick++) {
    const before = demo.state().position
    events.push(...demo.tick().map(eventKey))
    const after = demo.state()
    // At 3 m/s each tick is at most 15 cm. Each accepted end position must still fit the body.
    expect(Math.hypot(after.position[0] - before[0], after.position[2] - before[2])).toBeLessThanOrEqual(0.150001)
    expect(canSweep(blockout, after.obstacles, after.position, after.position)).toBe(true)
    if (after.gateClosed) expect(after.position[2]).toBeLessThan(door.min[2])
  }
  expect(events).toEqual(expected)
  expect(demo.state().outcome).toBe(outcome)
  if (goal) expect(Math.hypot(demo.state().position[0] - goal[0], demo.state().position[2] - goal[2])).toBeLessThanOrEqual(0.15)
  expect(queries).toBe(scenario === 'door-closes' || scenario === 'both-blocked' ? 2 : 1)
  for (let tick = 0; tick < 20; tick++) expect(demo.tick()).toEqual([])
})

test('a sweep cannot tunnel through a door when both step endpoints are clear', () => {
  const from: Point = [7.5, 0, 6]
  const to: Point = [7.5, 0, 8]
  expect(canSweep(blockout, [door], from, from)).toBe(true)
  expect(canSweep(blockout, [door], to, to)).toBe(true)
  expect(followRoute(blockout, [to], from).advance(1, [door])).toEqual({
    position: from, result: { status: 'blocked', reason: 'unsafe-step' }
  })
})

test('a route query failure or a snap away from the requested goal cannot become a straight walk', () => {
  const start: Point = [7.5, 0, 2.1]
  const goal: Point = [7.5, 0, 9]
  expect(requestRoute({ route: () => ({ status: 'unreachable', points: [start] }) }, blockout.floor, start, goal))
    .toEqual({ status: 'blocked', reason: 'unreachable' })
  expect(requestRoute({ route: () => ({ status: 'complete', points: [start, [7.5, 0, 8.7]] }) }, blockout.floor, start, goal))
    .toEqual({ status: 'blocked', reason: 'goal-snap' })
})
