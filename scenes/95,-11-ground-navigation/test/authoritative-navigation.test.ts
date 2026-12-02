import { afterAll, beforeAll, expect, test } from 'vitest'
import { openNavigation } from '../creator/navcat/src/navmesh/runtime.mjs'
import { bakeNavcatMesh, NAVIGATION_BAKE } from '../src/navigation'
import type { Navigation, Point } from '../src/navmesh/types'
import { createNavigationDemo, door, repairForMode, thinWall, type DemoEvent, type Scenario } from '../src/recipes/authoritative-navigation/demo'
import { createMoveAction, type RepairMode } from '../src/recipes/authoritative-navigation/move-action'
import { canSweep, followRoute, requestRoute, type Box } from '../src/recipes/authoritative-navigation/movement'
import { createRepairQueue } from '../src/recipes/authoritative-navigation/repair-queue'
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
    expected: ['start:primary', 'repair-queued:primary:unsafe-step', 'blocked:primary:unsafe-step', 'start:fallback', 'arrived:fallback'], goal: [5.4, 0, 5.85] },
  { scenario: 'target-upstairs', outcome: 'arrived',
    expected: ['start:primary', 'blocked:primary:goal-floor', 'start:fallback', 'arrived:fallback'], goal: [5.4, 0, 5.85] },
  { scenario: 'both-blocked', outcome: 'stopped',
    expected: ['start:primary', 'repair-queued:primary:unsafe-step', 'blocked:primary:unsafe-step',
      'start:fallback', 'repair-queued:fallback:unsafe-step', 'blocked:fallback:unsafe-step', 'stop'] },
  { scenario: 'stall-recovery', outcome: 'arrived',
    expected: ['start:primary', 'repair-queued:primary:no-progress', 'repair:primary:direct:no-progress', 'arrived:primary'], goal: [9.4, 0, 9.1] }
]

function eventKey(event: DemoEvent) {
  if (event.kind === 'stop') return event.kind
  const key = `${event.kind}:${event.target}`
  if (event.kind === 'repair') return `${key}:${event.method}:${event.reason}`
  return 'reason' in event ? `${key}:${event.reason}` : key
}

test.each(controls)('$scenario emits the HTN trace and respects physical clearance', ({ scenario, outcome, expected, goal }) => {
  let queries = 0
  const queue = createRepairQueue()
  const demo = createNavigationDemo({ route(from, to) { queries++; return navigation.route(from, to) } }, blockout, scenario, queue)
  const events: string[] = []
  for (let tick = 0; tick < 160 && demo.state().outcome === 'working'; tick++) {
    const before = demo.state().position
    events.push(...demo.tick().map(eventKey))
    queue.drain()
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

test.each(['grid', 'vector'] as const)('%s bypasses the live thin wall and completes the same HTN move', (mode: RepairMode) => {
  const queue = createRepairQueue()
  const demo = createNavigationDemo(navigation, blockout, 'thin-wall-detour', queue, repairForMode(mode))
  const events: string[] = []
  for (let tick = 0; tick < 160 && demo.state().outcome === 'working'; tick++) {
    events.push(...demo.tick().map(eventKey))
    queue.drain()
    const { obstacles, position } = demo.state()
    expect(canSweep(blockout, obstacles, position, position)).toBe(true)
  }
  expect(events).toEqual(['start:primary', 'repair-queued:primary:unsafe-step', `repair:primary:${mode}:unsafe-step`, 'arrived:primary'])
  expect(demo.state()).toMatchObject({ outcome: 'arrived', wallAdded: true, position: [9.4, 0, 9.1] })
})

test('with repair disabled, the same thin wall makes HTN abandon the primary goal', () => {
  const demo = createNavigationDemo(navigation, blockout, 'thin-wall-detour', createRepairQueue(), null)
  const events: string[] = []
  for (let tick = 0; tick < 160 && demo.state().outcome === 'working'; tick++) {
    events.push(...demo.tick().map(eventKey))
  }
  expect(events.slice(0, 3)).toEqual(['start:primary', 'blocked:primary:unsafe-step', 'start:fallback'])
  expect(events).not.toContain('arrived:primary')
})

test('a permanent stall triggers one same-goal repair and then returns no-progress', () => {
  const start: Point = [6.8, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const queue = createRepairQueue()
  const move = createMoveAction(navigation, blockout, start, goal, repairForMode('grid'), queue)
  const steps = Array.from({ length: 25 }, () => {
    const step = move.advance(.05, blockout.boxes, () => false)
    queue.drain()
    return step
  })
  expect(steps.flatMap((step) => step.repair ?? [])).toEqual([{ method: 'direct', reason: 'no-progress' }])
  expect(steps.flatMap((step) => step.repairQueued ?? [])).toEqual(['no-progress'])
  expect(steps[19].result.status).toBe('moving')
  expect(steps[20]).toEqual({ position: start, result: { status: 'blocked', reason: 'no-progress' } })
  expect(steps[24]).toEqual(steps[20])
})

test('repairs a long straight corridor locally and rejoins the remaining route', () => {
  const layout = { floor: { min: [0, 0], max: [15, 15], y: 0 }, settings: { radius: .45 }, boxes: [] }
  const start: Point = [1.25, 0, 2]
  const goal: Point = [12.5, 0, 2]
  const wall: Box = { min: [4.5, 0, 1.5], max: [4.66, 2.2, 2.5] }
  const queue = createRepairQueue()
  const move = createMoveAction({ route: () => ({ status: 'complete', points: [start, goal] }) },
    layout, start, goal, repairForMode('grid'), queue)
  const accepted: Point[] = []
  const steps = Array.from({ length: 100 }, () => {
    const step = move.advance(.05, [wall], (from, to) => {
      expect(canSweep(layout, [wall], from, to)).toBe(true)
      accepted.push(to)
      return true
    })
    queue.drain()
    return step
  })
  expect(steps.flatMap((step) => step.repair ?? [])).toEqual([{ method: 'grid', reason: 'unsafe-step' }])
  expect(accepted).toContainEqual(goal)
  expect(steps[99]).toEqual({ position: goal, result: { status: 'arrived' } })
})

test('recovers the real doorway that coarse rasterization seals', async () => {
  const { surfaces, settings } = collectBlockoutSurfaces({ ...blockout, settings: { ...blockout.settings, cellSize: .2 } })
  const nav = await openNavigation({ format: 1, backend: 'navcat', mesh: bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }) })
  try {
    const start: Point = [7.5, 0, 2.1]
    const goal: Point = [7.5, 0, 9]
    expect(nav.route(start, goal).status).toBe('unreachable')
    const queue = createRepairQueue()
    const move = createMoveAction(nav, blockout, start, goal, repairForMode('grid'), queue)
    expect(move.advance(.05, blockout.boxes).repairQueued).toBe('unreachable')
    queue.drain()
    expect(move.advance(.05, blockout.boxes).repair).toEqual({ method: 'direct', reason: 'unreachable' })
    for (let tick = 0; tick < 50; tick++) move.advance(.05, blockout.boxes)
    expect(move.advance(.05, blockout.boxes)).toEqual({ position: goal, result: { status: 'arrived' } })
  } finally {
    nav.dispose()
  }
})

test('rejects a custom repair that stops short of the chosen target', () => {
  const start: Point = [6.8, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const queue = createRepairQueue()
  const move = createMoveAction({ route: () => ({ status: 'unreachable', points: [] }) },
    blockout, start, goal, () => ({ method: 'grid', points: [[9, 0, 9.1]] }), queue)
  expect(move.advance(.05, blockout.boxes).result.status).toBe('waiting-repair')
  queue.drain()
  expect(move.advance(.05, blockout.boxes)).toEqual({ position: start, result: { status: 'blocked', reason: 'unreachable' } })
})

test('waiting for the shared budget holds position and dispatches against the latest collider snapshot', () => {
  const start: Point = [7.6, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const queue = createRepairQueue({ maxPerTick: 1 })
  for (let index = 0; index < 12; index++) queue.enqueue(() => undefined)
  const move = createMoveAction(navigation, blockout, start, goal, repairForMode('grid'), queue)
  const obstacle = [...blockout.boxes, thinWall]
  const trigger = move.advance(.05, obstacle)
  expect(trigger.repairQueued).toBe('unsafe-step')
  for (let tick = 0; tick < 13; tick++) {
    const step = move.advance(.05, blockout.boxes)
    expect(step).toEqual({ position: trigger.position, result: { status: 'waiting-repair' } })
    expect(queue.pending).toBe(13 - tick)
    queue.drain()
  }
  expect(move.advance(.05, blockout.boxes).repair).toEqual({ method: 'direct', reason: 'unsafe-step' })
})

test('queue overload and expiry become explicit blocked outcomes with the bot in place', () => {
  const start: Point = [7.6, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const queue = createRepairQueue({ maxPerTick: 1, maxPending: 2, maxWaitTicks: 1 })
  queue.enqueue(() => undefined)
  const head = createMoveAction(navigation, blockout, start, goal, repairForMode('grid'), queue)
  const tail = createMoveAction(navigation, blockout, start, goal, repairForMode('grid'), queue)
  const obstacles = [...blockout.boxes, thinWall]
  expect(head.advance(.05, obstacles).result.status).toBe('waiting-repair')
  const rejected = tail.advance(.05, obstacles)
  expect(rejected).toEqual({ position: start, result: { status: 'blocked', reason: 'repair-queue-full' } })
  queue.drain()
  queue.drain()
  expect(head.advance(.05, obstacles)).toEqual({ position: start, result: { status: 'blocked', reason: 'repair-timeout' } })
})

test('cancelling a move removes its queued repair before it can run', () => {
  const start: Point = [7.6, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const queue = createRepairQueue()
  const obstacles = [...blockout.boxes, thinWall]
  let calls = 0
  const move = createMoveAction(navigation, blockout, start, goal, () => { calls++; return undefined }, queue)
  expect(move.advance(.05, obstacles).result.status).toBe('waiting-repair')
  move.cancel()
  expect(queue.drain().dispatched).toBe(0)
  expect(calls).toBe(0)
  expect(move.advance(.05, obstacles)).toEqual({ position: start, result: { status: 'blocked', reason: 'cancelled' } })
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
