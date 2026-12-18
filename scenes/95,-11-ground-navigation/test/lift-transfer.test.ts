import { describe, expect, it } from 'vitest'
import { LANDING_EXIT, LIFT_MODES, LIFT_SCHEDULE, RIDERS, liftCabinPoint, liftHeightAt } from '../src/procedural/lift-transfer-layout'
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

  it('misses a departure when the rider is one tick too late to clear the doorway', () => {
    const [onTime, tooLate] = [11, 12].map((ready) =>
      planLiftTransfer(LIFT_SCHEDULE, { ready, across: 4, finish: 4 }, []))
    expect(onTime?.first).toMatchObject({ board: 11, trip: { depart: 14 } })
    expect(tooLate?.first).toMatchObject({ trip: { depart: 40 } })
    expect(tooLate?.second.trip.depart).toBe(onTime?.second.trip.depart)
    expect(tooLate?.arrival).toBe(onTime?.arrival)
  })

  it.each(['navcat', 'detour'] as const)('%s follows both lift schedules, takes the ramp, or waits safely', async (backend) => {
    for (const mode of LIFT_MODES) {
      const run = await openLiftRun(backend, mode)
      for (const { walking, occupied, arrival } of run.decisions) {
        expect(arrival).toBe(earliestLiftArrival(LIFT_SCHEDULE, walking, occupied))
      }
      let previous = run.frame(0).actors
      const phases = previous.map(({ phase }) => [phase])
      for (let tick = .125; tick <= run.endTick; tick += .125) {
        const { actors } = run.frame(tick)
        for (const [i, actor] of actors.entries()) {
          expect(distance(previous[i].point, actor.point)).toBeLessThanOrEqual(.076)
          if (previous[i].phase !== actor.phase) phases[i].push(actor.phase)
        }
        previous = actors
      }
      const end = run.frame(run.endTick).actors
      if (mode === 'Transfer and queue') {
        expect(run.riders.map(({ outcome }) => outcome)).toEqual(['transfer', 'transfer'])
        expect(run.riders.map(({ plan }) => plan?.first.trip.depart)).toEqual([14, 66])
        expect(run.riders.map(({ plan }) => plan?.second.trip.depart)).toEqual([58, 88])
        for (const [i, { plan, waitTicks }] of run.riders.entries()) {
          // The first rider queues on the landing. The second waits below and boards B on arrival.
          const waitsOnLanding = i === 0
          expect(phases[i]).toEqual([
            'lobby', 'board A', 'ride A', 'exit A', 'transfer', ...(waitsOnLanding ? ['wait on landing'] : []),
            'board B', 'ride B', 'exit B', 'upper lobby', 'at goal'
          ])
          if (waitsOnLanding) expect(waitTicks).toBeGreaterThan(0)
          else expect(waitTicks).toBe(0)
          const { first, second } = plan!
          expect(run.frame(first.board - .125).actors[i].phase).toBe('lobby')
          expect(run.frame(first.board).actors[i].phase).toBe('board A')
          const halfwayA = run.frame((first.trip.depart + first.trip.arrive) / 2).actors[i]
          expect(halfwayA.phase).toBe('ride A')
          expect(distance(halfwayA.point, liftCabinPoint(0, 1.5))).toBeLessThan(1e-8)
          expect(run.frame(second.board - .125).actors[i].phase).toBe(waitsOnLanding ? 'wait on landing' : 'transfer')
          expect(run.frame(second.board).actors[i]).toEqual({ phase: 'board B', point: LANDING_EXIT })
          const halfwayB = run.frame((second.trip.depart + second.trip.arrive) / 2).actors[i]
          expect(halfwayB.phase).toBe('ride B')
          expect(distance(halfwayB.point, liftCabinPoint(1, 4.5))).toBeLessThan(1e-8)
        }
        expect(end.map(({ point }) => point)).toEqual(RIDERS.map(({ goal }) => goal))
      } else {
        expect(run.decisions[0].arrival).toBeUndefined()
        const walk = run.decisions[0].walking
        const unblocked = planLiftTransfer(LIFT_SCHEDULE, walk, [])
        expect(unblocked?.first.trip.depart).toBe(14)
        expect(unblocked?.second.trip.depart).toBe(58)
        const rampAvailable = mode === 'Blocked · ramp'
        expect(run.riders.map(({ outcome }) => outcome)).toEqual(rampAvailable ? ['ramp'] : ['safe stop'])
        expect(phases).toEqual(rampAvailable ? [['ramp', 'at goal']] : [['safe stop']])
        expect(run.frame(0).actors[0].point).toEqual(RIDERS[0].from)
        expect(end[0]).toEqual(rampAvailable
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
