import { expect, test } from 'vitest'
import { createCharacterMover } from '../src/character-mover/index'
import { longFrameExample } from '../src/character-mover/examples/move-budget'

const { body, start, command, obstacles } = longFrameExample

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
