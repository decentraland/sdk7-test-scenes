import { expect, test } from 'vitest'
import { createMoverComparison, doorClosesAt, moverComparisonTicks } from '../src/recipes/box3d-mover-comparison'

test('the same diagonal input stops Lab and slides the lean mover along the wall', () => {
  const run = createMoverComparison('wall-slide')
  for (let tick = 0; tick < moverComparisonTicks; tick++) run.advance()
  const { lab, lean, maxOverlap } = run.frame()
  expect(lab[0]).toBeCloseTo(1.68)
  expect(lab[2]).toBeCloseTo(1.68)
  expect(lean[0]).toBeCloseTo(1.705, 4)
  expect(lean[2]).toBeCloseTo(4.2)
  expect(maxOverlap).toBeLessThanOrEqual(0.006)
})

test('rebuilding lean from the door pose blocks the same step as the updated Lab sweep', () => {
  const run = createMoverComparison('closing-door')
  for (let tick = 0; tick < doorClosesAt; tick++) run.advance()
  const open = run.frame()
  expect(open.lab).toEqual(open.lean)
  expect(open.obstacle.min[2]).toBeGreaterThan(0)
  const closed = run.advance()
  expect(closed.obstacle.min[2]).toBeLessThan(0)
  for (let tick = closed.tick; tick < moverComparisonTicks; tick++) run.advance()
  const { lab, lean, maxOverlap } = run.frame()
  expect(lab[0]).toBeCloseTo(2.17)
  expect(lean[0]).toBeCloseTo(2.205, 4)
  expect(maxOverlap).toBeLessThanOrEqual(0.006)
})
