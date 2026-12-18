import data from './round-fixtures.json'
import { createCharacterMover, type MoveResult, type StaticCapsule, type StaticSphere, type Vec3 } from '../index.js'
import { contactSlop } from '../geometry.js'

// Box3D v0.1.0 test/test_mover.c (Erin Catto, MIT). Rotate the complete setup
// to make the mover upright. The capsule endpoints describe the core segment.
function vector([x, y, z]: number[]): Vec3 {
  return [x, y, z]
}

export const roundFixtures = data.cases.map(fixture => ({
  ...fixture, a: vector(fixture.a), b: vector(fixture.b), feet: vector(fixture.feet)
}))

export function roundCollider({ kind, a, b, radius }: typeof roundFixtures[number]): StaticSphere | StaticCapsule {
  return kind === 'sphere' ? { kind, center: a, radius } : { kind: 'capsule', a, b, radius }
}

export function checkRoundFixture(fixture: typeof roundFixtures[number], moved?: MoveResult) {
  const { feet, moverHeight: height, moverRadius: radius, depth, normal, id } = fixture
  const result = moved ?? createCharacterMover({ height, radius }, [roundCollider(fixture)]).move(feet, [0, 0, 0])
  const dx = result.position[0] - feet[0]
  const dy = result.position[1] - feet[1]
  const dz = result.position[2] - feet[2]
  const correction = Math.hypot(dx, dy, dz)
  const slop = contactSlop(radius)
  const expected = Math.max(0, depth - slop)
  if (!Number.isFinite(correction) || Math.abs(correction - expected) > 1e-5 ||
      result.maxResidualOverlap > Math.min(depth, slop) + 1e-6) {
    throw new Error(`${id}: recovery ${correction} m (expected ${expected}), residual ${result.maxResidualOverlap} m`)
  }
  if ((normal === 'negativeX' && dx / correction > -0.99) ||
      (normal === 'horizontal' && Math.abs(dy / correction) > 1e-5) ||
      (normal === 'alongZ' && Math.abs(dz / correction) < 0.99999)) {
    throw new Error(`${id}: unexpected correction direction [${dx}, ${dy}, ${dz}]`)
  }
  return { correction, residual: result.maxResidualOverlap, position: result.position }
}
