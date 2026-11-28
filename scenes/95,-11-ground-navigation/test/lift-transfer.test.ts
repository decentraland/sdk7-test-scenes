import { describe, expect, it } from 'vitest'
import { LIFT_MODES, LIFT_SCHEDULE, RIDERS, liftHeightAt } from '../src/procedural/lift-transfer-layout'
import { openLiftRun } from '../src/procedural/lift-transfer'
import { planLiftTransfer, type Reservation, type Resource } from '../src/procedural/lift-transfer-schedule'
import { earliestLiftArrival } from '../tools/catalog/lift-transfer-oracle'
import { distance } from '../src/procedural/routes'

describe('two timed lifts with a one-NPC landing', () => {
  it('agrees with the expanded timeline around window and capacity boundaries', () => {
    const resources: Resource[] = ['lift A', 'landing', 'lift B']
    for (const ready of [0, 7, 11, 14, 35, 62, 70]) {
      for (const across of [1, 4, 10]) {
        for (const resource of resources) {
          for (const from of [3, 12, 22, 40, 52, 77]) {
            const occupied: Reservation[] = [{ resource, from, until: from + 8 }]
            const walk = { ready, across, finish: 4 }
            expect(planLiftTransfer(LIFT_SCHEDULE, walk, occupied)?.arrival)
              .toBe(earliestLiftArrival(LIFT_SCHEDULE, walk, occupied))
          }
        }
      }
    }
  })

  it('holds each cabin through the full doorway traversal', () => {
    for (const [index, trips] of [LIFT_SCHEDULE.first, LIFT_SCHEDULE.second].entries()) {
      const cabin = index === 0 ? 0 : 1
      for (const { open, depart, arrive } of trips) {
        expect(liftHeightAt(cabin, open)).toBe(cabin * 3)
        expect(liftHeightAt(cabin, depart)).toBe(cabin * 3)
        expect(liftHeightAt(cabin, (depart + arrive) / 2)).toBe(cabin * 3 + 1.5)
        expect(liftHeightAt(cabin, arrive + LIFT_SCHEDULE.doors)).toBe(cabin * 3 + 3)
      }
    }
  })

  it.each(['navcat', 'detour'] as const)('%s follows both lift schedules, takes the ramp, or waits safely', async (backend) => {
    for (const mode of LIFT_MODES) {
      const run = await openLiftRun(backend, mode)
      for (const { walking, occupied, arrival } of run.decisions) {
        expect(arrival).toBe(earliestLiftArrival(LIFT_SCHEDULE, walking, occupied))
      }
      let previous = run.frame(0).actors
      for (let tick = .125; tick <= run.endTick; tick += .125) {
        const { actors } = run.frame(tick)
        for (const [i, actor] of actors.entries()) {
          expect(distance(previous[i].point, actor.point)).toBeLessThanOrEqual(.076)
        }
        previous = actors
      }
      const end = run.frame(run.endTick).actors
      if (mode === 'Transfer and queue') {
        expect(run.riders.map(({ outcome }) => outcome)).toEqual(['transfer', 'transfer'])
        expect(run.riders.map(({ plan }) => plan?.first.trip.depart)).toEqual([14, 66])
        expect(run.riders[0].waitTicks).toBeGreaterThan(0)
        expect(run.frame(35).actors[0].phase).toBe('wait on landing')
        expect(end.map(({ point }) => point)).toEqual(RIDERS.map(({ goal }) => goal))
      } else {
        expect(run.decisions[0].arrival).toBeUndefined()
        const walk = run.decisions[0].walking
        const unblocked = planLiftTransfer(LIFT_SCHEDULE, walk, [])
        expect(unblocked?.first.trip.depart).toBe(14)
        expect(unblocked?.second.trip.depart).toBe(58)
        expect(run.frame(0).actors[0].point).toEqual(RIDERS[0].from)
        expect(end[0]).toEqual(mode === 'Blocked · ramp'
          ? { phase: 'at goal', point: RIDERS[0].goal }
          : { phase: 'safe stop', point: RIDERS[0].from })
        if (mode === 'Blocked · safe stop') {
          expect(run.endTick).toBeGreaterThanOrEqual(LIFT_SCHEDULE.second[0].arrive + LIFT_SCHEDULE.doors)
          expect(run.frame(LIFT_SCHEDULE.first[0].arrive).heights[0]).toBe(3)
          expect(run.frame(LIFT_SCHEDULE.second[0].arrive).heights[1]).toBe(6)
        }
      }
    }
  })
})
