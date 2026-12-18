import { expect, test } from 'vitest'
import { createCharacterMover } from '../src/character-mover/index'
import { createMoverExample, moverExamples } from '../src/character-mover/examples/run'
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

test('updating the door pose blocks the same step as the updated Lab sweep', () => {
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

test('the same mover uses new obstacle poses and retains its static collision world', () => {
  const fixed = { min: [3, 0, -1], max: [3.2, 2, 1] } as const
  const door = { min: [1, 0, 1], max: [1.2, 2, 2] } as const
  const body = { radius: 0.3, height: 1.6 }
  const mover = createCharacterMover(body, [fixed])
  const step = () => mover.move([0, 0, 0], [4, 0, 0]).position[0]
  mover.setMovingColliders([door])
  expect(step()).toBeCloseTo(2.705, 4)
  body.radius = 0.4
  mover.setMovingColliders([{ min: [1, 0, -1], max: [1.2, 2, 1] }])
  expect(step()).toBeCloseTo(0.705, 4)
  expect(() => mover.setMovingColliders([door, { min: [0, 0, 0], max: [0, 1, 1] }])).toThrow(RangeError)
  expect(step()).toBeCloseTo(0.705, 4)
  mover.setMovingColliders([])
  expect(step()).toBeCloseTo(2.705, 4)
})

test('the gallery runs the ten C comparison cases and seven sphere and capsule cases', () => {
  expect(new Set(moverExamples.map(({ id }) => id)).size).toBe(17)
  for (const example of moverExamples) {
    const run = createMoverExample(example)
    for (const _ of example.desired) run.advance()
    expect(run.frame().done, example.id).toBe(true)
  }
})
