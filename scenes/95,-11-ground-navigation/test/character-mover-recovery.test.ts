import { expect, test } from 'vitest'
import { createCharacterMover, type StaticBox, type StaticSphere } from '../src/character-mover/index'

const body = { radius: 0.3, height: 1.6 }
const floor: StaticBox = { min: [-5, -0.4, -5], max: [5, 0.015, 5] }
const left: StaticSphere = { kind: 'sphere', center: [-0.51, 1.33, -0.01], radius: 0.25 }
const right: StaticSphere = { kind: 'sphere', center: [0.51, 1.33, -0.01], radius: 0.25 }

test.each([[left, right], [right, left]])('recovers between the floor and two spheres in either order', (a, b) => {
  const mover = createCharacterMover(body, [floor, a, b])
  const result = mover.move([0, 0, 0], [0, 0, 0])
  expect(result.maxResidualOverlap).toBeLessThanOrEqual(0.006)
  expect(Math.hypot(...result.position)).toBeLessThanOrEqual(0.31)
})

test('reports remaining overlap when the floor and ceiling leave too little room', () => {
  const mover = createCharacterMover(body, [floor, { min: [-5, 1.55, -5], max: [5, 2, 5] }])
  const result = mover.move([0, 0, 0], [0, 0, 0])
  expect(result.position.every(Number.isFinite)).toBe(true)
  expect(Math.hypot(...result.position)).toBeLessThan(0.2)
  expect(result.maxResidualOverlap).toBeGreaterThan(0.006)
  expect(result.maxResidualOverlap).toBeLessThan(0.08)
})
