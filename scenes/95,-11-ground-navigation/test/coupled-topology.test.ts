import { describe, expect, it } from 'vitest'
import { createCoupledRun } from '../src/procedural/coupled-run'
import {
  COUPLED_ACTORS, COUPLED_BACKENDS, COUPLED_STATES, isCoupledStepSafe, judgeCoupledRoute, openCoupledTopology
} from '../src/procedural/coupled-topology'

describe('coupled edits at the same XZ on two floors', () => {
  it('sweeps over missing support even if both step endpoints have floor', () => {
    expect(isCoupledStepSafe(COUPLED_STATES[0], 0, [3, 0, 4.2], [13, 0, 4.2])).toBe(true)
    expect(isCoupledStepSafe(COUPLED_STATES[1], 0, [3, 0, 4.2], [13, 0, 4.2])).toBe(false)
    expect(isCoupledStepSafe(COUPLED_STATES[1], 1, [3, 3, 4.2], [13, 3, 4.2])).toBe(true)
  })

  it.each(COUPLED_BACKENDS)('%s publishes both floors atomically in either completion order', async (backend) => {
    for (const reverse of [false, true]) {
      const nav = await openCoupledTopology(backend)
      try {
        const run = createCoupledRun(nav, reverse)
        expect(run.checkFullBake()).toEqual(['near', 'bypass', 'bypass'])
        run.walk(.35)
        expect(run.actors[0].position[0]).toBeGreaterThan(3)
        run.advance()
        expect(run.held).toBe(true)
        const stopped = run.actors[0].position
        const before = run.actors[2].position
        for (let phase = 1; phase < 5; phase++) {
          run.advance()
          run.walk(.24)
          expect(run.revision).toBe(0)
          expect(run.actors[0].position).toEqual(stopped)
          const { from, goal } = COUPLED_ACTORS[1]
          const query = nav.route(1, from, goal)
          expect(query.revision).toBe(0)
          expect(judgeCoupledRoute(query, COUPLED_STATES[0], 1, from, goal).crossing).toBe('bypass')
          expect(nav.route(0, [6.2, 0, 4.2], [9.8, 0, 4.2]).status).toBe('complete')
        }
        expect(run.actors[2].position).not.toEqual(before)
        expect(run.staleRejected).toBe(1)
        run.advance()
        expect(run.revision).toBe(2)
        expect(run.crossings).toEqual(['bypass', 'shifted', 'bypass'])
        expect(run.checkFullBake()).toEqual(run.crossings)
        for (let frames = 0; frames < 300 && run.arrivals < 3; frames++) run.walk(.05)
        expect(run.arrivals).toBe(3)
      } finally {
        nav.dispose()
      }
    }
  }, 30_000)
})
