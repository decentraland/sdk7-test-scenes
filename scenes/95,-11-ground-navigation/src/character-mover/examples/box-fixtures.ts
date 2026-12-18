import data from './box-fixtures.json'
import type { Capsule, StaticBox, Vec3 } from '../index.js'

type Fixture = {
  id: string
  start: Vec3
  boxes: StaticBox[]
  desired: Vec3[]
  expect: { box3d: [Vec3, Vec3] }
}

const { body, floor, cases } = data as unknown as {
  body: Capsule
  floor: { min: readonly [number, number]; max: readonly [number, number]; y: number }
  cases: Fixture[]
}

export const contactAllowance = 0.006
export const ground: StaticBox = {
  min: [floor.min[0], floor.y - 1, floor.min[1]],
  max: [floor.max[0], floor.y, floor.max[1]]
}

export const boxFixtures = cases.map(fixture => ({ ...fixture, body, boxes: [ground, ...fixture.boxes] }))

export function checkBoxFinish(fixture: Fixture, position: Vec3) {
  const [min, max] = fixture.expect.box3d
  if (position.some((value, axis) => value < min[axis] - 1e-6 || value > max[axis] + 1e-6)) {
    throw new Error(`${fixture.id}: final position ${position.join(', ')} is outside the C fixture window`)
  }
}
