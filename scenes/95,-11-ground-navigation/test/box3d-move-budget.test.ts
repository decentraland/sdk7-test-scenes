import { expect, test } from 'vitest'
import { createCharacterMover, type StaticSphere, type Vec3 } from '../src/character-mover/index'

const body = { radius: 0.3, height: 1.6 }
const start: Vec3 = [0, 0, 0]
const command: Vec3 = [5, 0, 0]
const centers: Vec3[] = [
  [0.744638, 0.8, -0.536720], [1.290125, 0.8, 0.657871], [2.034763, 0.8, -0.423849],
  [2.580250, 0.8, 0.770743], [3.324888, 0.8, -0.310978]
]
const obstacles: StaticSphere[] = centers.map(center => ({ kind: 'sphere', center, radius: 0.25 }))

test('distinguishes exhausting the budget from finishing on the fifth sweep', () => {
  const completed = createCharacterMover(body, obstacles.slice(0, 4)).move(start, command)
  expect(completed.casts).toBe(5)
  expect(completed.castLimitReached).toBe(false)
  expect(completed.remainingDisplacement).toEqual(start)

  const mover = createCharacterMover(body, obstacles)
  const limited = mover.move(start, command)
  expect(limited.casts).toBe(5)
  expect(limited.castLimitReached).toBe(true)
  expect(limited.position[0]).toBeCloseTo(3.2264)
  expect(limited.remainingDisplacement[0]).toBeGreaterThan(1)

  const resumed = mover.move(limited.position, limited.remainingDisplacement)
  expect(resumed.position[0]).toBeGreaterThan(4.5)
  expect(resumed.maxResidualOverlap).toBeLessThanOrEqual(0.006)
})

test('reports no unspent step at a blocking wall or with zero input', () => {
  const mover = createCharacterMover(body, [{ min: [1, 0, -1], max: [1.2, 2, 1] }])
  for (const result of [mover.move(start, command), mover.move(start, start)]) {
    expect(result.castLimitReached).toBe(false)
    expect(result.remainingDisplacement).toEqual(start)
  }
})
