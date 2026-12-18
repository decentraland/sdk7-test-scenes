import { expect, test } from 'vitest'
import { createCharacterMover } from '../src/character-mover/index'
import { createMoverExample, moverExamples } from '../src/character-mover/examples/run'
import { authoredObstacle, createMoverComparison, doorClosesAt, moverComparisonTicks } from '../src/recipes/box3d-mover-comparison'

test('the same diagonal input stops Lab and slides the lean mover along the wall', () => {
  const run = createMoverComparison('wall-slide')
  const wall = authoredObstacle('wall-slide', 0)
  for (let tick = 0; tick < moverComparisonTicks; tick++) run.advance({ lab: wall, lean: wall })
  const { lab, lean, maxOverlap } = run.frame()
  expect(lab[0]).toBeCloseTo(1.68)
  expect(lab[2]).toBeCloseTo(1.68)
  expect(lean[0]).toBeCloseTo(1.705, 4)
  expect(lean[2]).toBeCloseTo(4.2)
  expect(maxOverlap).toBeLessThanOrEqual(0.006)
})

test('updating the door pose blocks the same step as the updated Lab sweep', () => {
  const run = createMoverComparison('closing-door')
  const openDoor = authoredObstacle('closing-door', 0)
  const closedDoor = authoredObstacle('closing-door', doorClosesAt)
  for (let tick = 0; tick < doorClosesAt; tick++) run.advance({ lab: openDoor, lean: openDoor })
  const open = run.frame()
  expect(open.lab).toEqual(open.lean)
  expect(open.obstacle?.min[2]).toBeGreaterThan(0)
  const closed = run.advance({ lab: closedDoor, lean: closedDoor })
  expect(closed.obstacle?.min[2]).toBeLessThan(0)
  for (let tick = closed.tick; tick < moverComparisonTicks; tick++) run.advance({ lab: closedDoor, lean: closedDoor })
  const { lab, lean, maxOverlap } = run.frame()
  expect(lab[0]).toBeCloseTo(2.17)
  expect(lean[0]).toBeCloseTo(2.205, 4)
  expect(maxOverlap).toBeLessThanOrEqual(0.006)
})

test('the door comparison uses the supplied snapshots rather than its authored timeline', () => {
  const open = { min: [0.9, 0, 0.75], max: [1.1, 1.8, 1.95] } as const
  const closed = { min: [0.9, 0, -0.6], max: [1.1, 1.8, 0.6] } as const
  const reopened = createMoverComparison('closing-door')
  const removed = createMoverComparison('closing-door')
  for (let tick = 0; tick < 16; tick++) {
    reopened.advance({ lab: closed, lean: closed })
    removed.advance({ lab: closed, lean: closed })
  }
  expect(reopened.frame().lean[0]).toBeCloseTo(0.605, 4)
  expect(reopened.frame().lab[0]).toBeCloseTo(0.56, 4)
  for (let tick = 16; tick < moverComparisonTicks; tick++) {
    reopened.advance({ lab: open, lean: open })
    removed.advance({ lab: open, lean: undefined })
  }
  expect(reopened.frame().lean[0]).toBeCloseTo(3.685, 4)
  expect(removed.frame().lean).toEqual(reopened.frame().lean)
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
