import { expect, test } from 'vitest'
import { createCharacterMover, type StaticBox, type StaticCollider, type Vec3 } from '../src/character-mover/index'

const standing = { radius: 0.3, height: 1.6 }
const npcStart: Vec3 = [-1.5, 0, 0]
const npcDelta: Vec3 = [3, 0, 0]
const boxDelta: Vec3 = [0, 0, 3]
const zero: Vec3 = [0, 0, 0]
const boxAt = (z: number): StaticBox => ({ min: [-0.15, 0.2, z - 0.15], max: [0.15, 1.4, z + 0.15] })

test('detects the C rapid-crossing contact that both fixed endpoint poses miss', () => {
  const mover = createCharacterMover(standing, [])
  mover.setMovingColliders([boxAt(-1.5)])
  expect(mover.move(npcStart, npcDelta).firstFraction).toBe(1)
  mover.setMovingColliders([boxAt(1.5)])
  expect(mover.move(npcStart, npcDelta).firstFraction).toBe(1)

  const hit = mover.castMovingCollider(npcStart, npcDelta, boxAt(-1.5), boxDelta)
  expect(hit?.kind).toBe('hit')
  expect(hit?.fraction).toBeCloseTo(0.3805, 4)
  expect(hit?.normal[0]).toBeLessThan(0)
  expect(hit?.normal[2]).toBeGreaterThan(0)
  expect(mover.move(npcStart, npcDelta).firstFraction).toBe(1)
})

test('spatial and temporal misses do not stop the step', () => {
  const mover = createCharacterMover(standing, [])
  expect(mover.castMovingCollider(npcStart, npcDelta, boxAt(-1.5), [0, 0, 1])).toBeUndefined()
  expect(mover.castMovingCollider(npcStart, npcDelta, boxAt(-1.5), [0, 0, 6])).toBeUndefined()
  expect(mover.castMovingCollider(npcStart, npcDelta, boxAt(-1.5), npcDelta)).toBeUndefined()
})

test.each<StaticCollider>([
  boxAt(0),
  { kind: 'sphere', center: [0, 0.8, 0], radius: 0.15 },
  { kind: 'capsule', a: [0, 0.2, 0], b: [0, 1.4, 0], radius: 0.15 },
])('uses the same first-contact fraction in the frame of each supported shape', shape => {
  const mover = createCharacterMover(standing, [shape])
  const hit = mover.castMovingCollider(npcStart, npcDelta, shape, zero)
  expect(hit?.kind).toBe('hit')
  expect(hit?.fraction).toBeCloseTo(mover.move(npcStart, npcDelta).firstFraction, 9)
  const movingHit = mover.castMovingCollider(npcStart, npcDelta, shape, [0.2, 0, 0])
  expect(movingHit?.kind).toBe('hit')
  expect(movingHit?.fraction).toBeCloseTo(mover.move(npcStart, [2.8, 0, 0]).firstFraction, 9)
})

test('detects an approaching obstacle even when the NPC is stationary', () => {
  const mover = createCharacterMover(standing, [])
  const hit = mover.castMovingCollider(npcStart, zero, boxAt(0), [-2, 0, 0])
  expect(hit?.kind).toBe('hit')
  expect(hit?.fraction).toBeCloseTo(0.5275, 6)
  expect(hit?.normal[0]).toBeCloseTo(-1)
})

test('reports initial penetration before sweeping, and allows departure within the contact slop', () => {
  const mover = createCharacterMover(standing, [])
  const departing: Vec3 = [-1, 0, 0]
  const startOverlap = mover.castMovingCollider([-0.25, 0, 0], departing, boxAt(0), zero)
  expect(startOverlap).toMatchObject({ kind: 'initial-overlap', fraction: 0, normal: [-1, 0, 0] })
  expect(startOverlap?.kind === 'initial-overlap' && startOverlap.depth).toBeCloseTo(0.2)
  expect(mover.castMovingCollider([-0.445, 0, 0], departing, boxAt(0), zero)).toBeUndefined()
  const inward = mover.castMovingCollider([-0.445, 0, 0], [1, 0, 0], boxAt(0), zero)
  expect(inward?.kind).toBe('hit')
  expect(inward?.fraction).toBeCloseTo(0, 12)
})
