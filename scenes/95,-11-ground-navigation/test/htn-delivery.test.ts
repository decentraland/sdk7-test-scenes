import { describe, expect, it } from 'vitest'
import { createDeliveryPlanner } from '../src/recipes/delivery/planning'
import { DOOR, fitsCrossing, LOWER_DROP, openDeliveryMap, RAMP, START, UPPER_DROP, type Place } from '../src/recipes/delivery/map'
import { createDeliveryRun, DELIVERY_CASES } from '../src/recipes/delivery/run'

describe('helper door delivery', () => {
  it('decomposes goal, availability and route cost into different HTN primitives', () => {
    const planner = createDeliveryPlanner()
    expect(planner.plan({ upper: false, doorCost: 8, rampCost: 5, canDropBelow: true })).toBe('ramp-bypass')
    expect(planner.current()).toBe('!approach')
    expect(planner.plan({ upper: false, doorCost: 3, rampCost: 5, canDropBelow: true })).toBe('helper-door')
    expect(planner.current()).toBe('!claim')
    expect(planner.plan({ upper: false, canDropBelow: true })).toBe('lower-drop')
    expect(planner.plan({ upper: false, canDropBelow: false })).toBe('wait')
    expect(planner.plan({ upper: true, canDropBelow: true })).toBe('upper-direct')
  })

  it.each(['navcat', 'detour'] as const)('%s executes every transition and rejects stale results', async (backend) => {
    const map = await openDeliveryMap(backend)
    try {
      expect(map.route(LOWER_DROP, UPPER_DROP, false)).toMatchObject({ status: 'unreachable', reason: 'floor-mismatch' })
      const wrongHeight: Place = { floor: 1, point: LOWER_DROP.point }
      const inObstacle: Place = { floor: 0, point: [8.2, 0, 4.1] }
      expect(map.route(wrongHeight, wrongHeight, false)).toMatchObject({ status: 'unreachable', reason: 'floor-mismatch' })
      expect(map.route(inObstacle, inObstacle, true).status).toBe('unreachable')
      expect(map.route(START, START, false)).toMatchObject({ status: 'complete', metres: 0 })
      for (const variant of DELIVERY_CASES) {
        const run = createDeliveryRun(map, variant)
        try {
          for (let i = 0; i < 420 && !run.done; i++) run.step(.05)
          expect(run.done, variant.id).toBe(true)
          expect(run.activeClaim).toBe(false)
          expect(run.metrics.claims).toBe(run.metrics.releases)
          const trace = run.trace
          const events = trace.map(({ event }) => event)
          const methods = trace.filter(({ event }) => event === 'plan').map(({ htn }) => htn)
          if (variant.id === 'routine') {
            expect(methods).toEqual(['helper-door'])
            expect(run.delivered).toEqual(UPPER_DROP)
            expect(run.metrics).toMatchObject({ claims: 1, releases: 1, wrongFloorRejected: 1 })
            expect(events).toContain('crossing-wait')
            const rejection = trace.findIndex(({ reason }) => reason === 'wrong-endpoint-or-floor')
            expect(rejection).toBeGreaterThanOrEqual(0)
            expect(trace[rejection].ticket?.goal).toEqual(UPPER_DROP)
            expect(trace.findIndex(({ reason }) => reason === 'current-goal-reached')).toBeGreaterThan(rejection)
          } else if (variant.id === 'helper-lost') {
            expect(methods).toEqual(['helper-door', 'ramp-bypass'])
            expect(run.delivered).toEqual(UPPER_DROP)
            expect(run.metrics).toMatchObject({ claims: 1, releases: 1, routeRepairs: 1, methodChanges: 1, staleRejected: 1 })
            const resumed = trace.find(({ event }) => event === 'motion-resumed')!
            const rejected = trace.find(({ reason }) => reason === 'obsolete-request')!
            expect(resumed).toMatchObject({ htn: 'helper-door', generation: 1, revision: 1, ticket: { goal: DOOR.from } })
            expect(rejected).toMatchObject({ htn: 'ramp-bypass', generation: 2, ticket: { revision: 0 } })
            expect(rejected.tick).toBeGreaterThan(resumed.tick)
            expect(trace.some(({ reason }) => reason === 'ramp-exit')).toBe(true)
          } else if (variant.id === 'cancel-before') {
            expect(run.outcome).toBe('cancelled')
            expect(run.carrier.floor).toBe(0)
            expect(run.metrics).toMatchObject({ claims: 1, releases: 1, staleRejected: 1 })
            expect(events).not.toContain('crossing-committed')
            expect(run.delivered).toBeUndefined()
            const stop = trace.find(({ reason }) => reason === 'before-entry')!
            expect(trace[trace.length - 1]?.at).toEqual(stop.at)
          } else if (variant.id === 'cancel-crossing') {
            expect(run.outcome).toBe('cancelled')
            expect(run.carrier).toEqual(DOOR.to)
            expect(run.delivered).toBeUndefined()
            const indices = ['cancel', 'crossing-complete', 'helper-released', 'stop'].map((event) => events.indexOf(event))
            expect(indices[0]).toBeGreaterThan(0)
            expect(indices).toEqual(indices.slice().sort((a, b) => a - b))
            expect(trace[indices[0]]).toMatchObject({ hfsm: 'recovery.finish-crossing', floor: 0 })
          } else if (variant.id === 'lower-drop') {
            expect(methods).toEqual(['lower-drop'])
            expect(run.delivered).toEqual(LOWER_DROP)
            expect(events).not.toContain('crossing-committed')
          } else if (variant.id === 'bulky') {
            expect(run.profile).toBe('bulky')
            expect(run.helperAvailable).toBe(true)
            expect(fitsCrossing('compact', DOOR)).toBe(true)
            expect(fitsCrossing(run.profile, DOOR)).toBe(false)
            expect(fitsCrossing(run.profile, RAMP)).toBe(true)
            expect(methods).toEqual(['ramp-bypass'])
            expect(trace[0]).toMatchObject({ reason: 'carrier-too-wide-for-door', deliveryGoal: UPPER_DROP })
            expect(trace).toContainEqual(expect.objectContaining({ event: 'crossing-complete', reason: 'ramp-exit' }))
            expect(run.metrics.claims).toBe(0)
            expect(run.delivered).toEqual(UPPER_DROP)
          } else if (variant.id === 'partial-route') {
            expect(run.outcome).toBe('waiting')
            expect(run.carrier).toEqual(START)
            expect(run.delivered).toBeUndefined()
            expect(run.metrics).toMatchObject({ partialRejected: 1, movedMetres: 0, claims: 1, releases: 1, staleRejected: 0 })
            const rejection = trace.find(({ route }) => route === 'partial')!
            expect(rejection).toMatchObject({ event: 'route-rejected', reason: 'goal-not-reached',
              deliveryGoal: UPPER_DROP, ticket: { goal: DOOR.from, revision: 0, generation: 1 } })
            expect(rejection.partialMetres).toBeGreaterThan(0)
            expect(events).not.toContain('route-accepted')
          } else {
            expect(methods).toEqual(['wait'])
            expect(run.outcome).toBe('waiting')
            expect(run.carrier).toEqual(START)
            expect(run.metrics).toMatchObject({ claims: 0, movedMetres: 0 })
          }
        } finally {
          run.dispose()
        }
      }
    } finally {
      map.dispose()
    }
  })

  it.each(['navcat', 'detour'] as const)('%s holds and releases the claim if the active route is unavailable', async (backend) => {
    const map = await openDeliveryMap(backend)
    let approaches = 0
    const run = createDeliveryRun({
      ...map,
      route(from, to, blocked) {
        if (from === START && to === DOOR.from && ++approaches === 2) {
          return { status: 'unreachable', reason: 'no-complete-route', points: [], metres: null }
        }
        return map.route(from, to, blocked)
      }
    }, DELIVERY_CASES[0])
    try {
      for (let i = 0; i < 8 && !run.done; i++) run.step(.05)
      expect(run.done).toBe(true)
      expect(run.outcome).toBe('waiting')
      expect(run.carrier).toEqual(START)
      expect(run.activeClaim).toBe(false)
      expect(run.metrics).toMatchObject({ claims: 1, releases: 1 })
      expect(run.trace).toContainEqual(expect.objectContaining({ event: 'route-unreachable', reason: 'no-complete-route' }))
    } finally {
      run.dispose()
      map.dispose()
    }
  })
})
