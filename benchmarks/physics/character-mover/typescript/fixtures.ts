import inputs from '../fixtures.json'
import native from '../results.windows-x64.json'
import type { Capsule, StaticBox, Vec3 } from './index.js'

type Fixture = {
  id: string
  start: Vec3
  boxes: StaticBox[]
  desired: Vec3[]
  expect: { box3d: [Vec3, Vec3] }
}

const { body, floor, cases } = inputs as unknown as {
  body: Capsule
  floor: { min: [number, number]; max: [number, number]; y: number }
  cases: Fixture[]
}
const nativeCases = native.results as unknown as {
  id: string
  steps: { desired: Vec3; box3d: { position: Vec3; castFraction: number } }[]
}[]

export const contactAllowance = 0.006
// The C solver can allow 5 mm of contact encroachment along each of two axes
// before clipping a corner. An 8 mm travel tolerance covers their vector length.
const parityToleranceM = 0.008
const floatingPointAllowance = 1e-6
export const ground: StaticBox = {
  min: [floor.min[0], floor.y - 1, floor.min[1]],
  max: [floor.max[0], floor.y, floor.max[1]],
}

export const fixtures = cases.map((fixture, index) => {
  const reference = nativeCases[index]
  if (reference?.id !== fixture.id || reference.steps.length !== fixture.desired.length ||
      reference.steps.some((step, stepIndex) => step.desired.some((value, axis) => value !== fixture.desired[stepIndex][axis]))) {
    throw new Error(`Recorded C reference does not match ${fixture.id}`)
  }
  return {
    ...fixture,
    body,
    boxes: [ground, ...fixture.boxes],
    reference: reference.steps.map(step => step.box3d),
  }
})

export type ComparisonFixture = typeof fixtures[number]
type Step = { position: Vec3; firstFraction: number; casts: number; maxResidualOverlap: number }

export function distance(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function compareStep(fixture: ComparisonFixture, stepIndex: number, step: Step) {
  const nativeStep = fixture.reference[stepIndex]
  if (!step.position.every(Number.isFinite) || !Number.isFinite(step.firstFraction) ||
      step.firstFraction < 0 || step.firstFraction > 1 || !Number.isInteger(step.casts) ||
      step.casts < 0 || step.casts > 5 || !Number.isFinite(step.maxResidualOverlap) ||
      step.maxResidualOverlap < 0 || step.maxResidualOverlap > contactAllowance + floatingPointAllowance) {
    throw new Error(`${fixture.id}/${stepIndex}: invalid mover diagnostics ${JSON.stringify(step)}`)
  }
  const positionErrorM = distance(step.position, nativeStep.position)
  const firstCastErrorM = Math.abs(step.firstFraction - nativeStep.castFraction) * Math.hypot(...fixture.desired[stepIndex])
  if (positionErrorM > parityToleranceM || firstCastErrorM > parityToleranceM) {
    throw new Error(`${fixture.id}/${stepIndex}: C parity drift ${positionErrorM} m, first cast ${firstCastErrorM} m ` +
      `(limit ${parityToleranceM} m, TS ${step.position.join(', ')}, C ${nativeStep.position.join(', ')})`)
  }
  if (stepIndex === fixture.desired.length - 1) {
    const [min, max] = fixture.expect.box3d
    if (step.position.some((value, axis) => value < min[axis] - floatingPointAllowance || value > max[axis] + floatingPointAllowance)) {
      throw new Error(`${fixture.id}: final position ${step.position.join(', ')} is outside the C fixture window`)
    }
  }
  return { positionErrorM, firstCastErrorM, residualOverlapM: step.maxResidualOverlap }
}
