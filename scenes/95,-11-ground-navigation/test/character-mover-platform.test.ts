import { expect, test } from 'vitest'
import { createCharacterMover, type StaticCollider, type Vec3 } from '../src/character-mover/index'
import { carryPlatformRider, findPlatformSupport, type PlatformRiderState } from '../src/character-mover/platform-carry'

const body = { radius: 0.3, height: 1.6 }
const platform = { id: 'lift', min: [-2, -0.5, -2], max: [2, 0, 2] } as const
const standing: PlatformRiderState = { feet: [0.6, 0, 0], movingColliders: [platform] }

function closePosition(feet: Vec3, expected: Vec3) {
  expect(Math.hypot(feet[0] - expected[0], feet[1] - expected[1], feet[2] - expected[2])).toBeLessThan(1e-8)
}

test('carries the same local foot anchor up, down, horizontally, and through a quarter turn', () => {
  const mover = createCharacterMover(body, [])
  mover.setMovingColliders(standing.movingColliders)
  expect(findPlatformSupport(mover, standing.feet)).toBe('lift')

  const up = carryPlatformRider(mover, standing, 'lift', { center: [0, 0.55, 0] })
  expect(up.status).toBe('carried')
  closePosition(up.feet, [0.6, 0.8, 0])
  expect(findPlatformSupport(mover, up.feet)).toBe('lift')

  const down = carryPlatformRider(mover, up, 'lift', { center: [0, 0.15, 0] })
  expect(down.status).toBe('carried')
  closePosition(down.feet, [0.6, 0.4, 0])
  expect(findPlatformSupport(mover, down.feet)).toBe('lift')

  const shifted = carryPlatformRider(mover, down, 'lift', { center: [1.2, 0.15, 0.3] })
  expect(shifted.status).toBe('carried')
  closePosition(shifted.feet, [1.8, 0.4, 0.3])
  expect(findPlatformSupport(mover, shifted.feet)).toBe('lift')

  const turned = carryPlatformRider(mover, shifted, 'lift', { center: [1.2, 0.15, 0.3], yaw: -Math.PI / 2 })
  expect(turned.status).toBe('carried')
  closePosition(turned.feet, [1.2, 0.4, -0.3])
  expect(findPlatformSupport(mover, turned.feet)).toBe('lift')
  const walked = mover.move(turned.feet, [0.5, 0, 0])
  closePosition(walked.position, [1.7, 0.4, -0.3])
  expect(findPlatformSupport(mover, walked.position)).toBe('lift')
})

test('ceiling cancels the rider pose and platform snapshot together', () => {
  const ceiling = { min: [-2, 1.8, -2], max: [2, 2.1, 2] } as const
  const mover = createCharacterMover(body, [ceiling])
  const state: PlatformRiderState = { feet: [0, 0.005, 0], movingColliders: [platform] }
  mover.setMovingColliders(state.movingColliders)
  const result = carryPlatformRider(mover, state, 'lift', { center: [0, 0.25, 0] })
  expect(result.status).toBe('blocked')
  expect(result.feet).toBe(state.feet)
  expect(result.movingColliders).toBe(state.movingColliders)
  expect(findPlatformSupport(mover, state.feet)).toBe('lift')
  expect(mover.overlap(state.feet)).toEqual([])
})

test('a blocked rotational slice cancels the full update even when the direct chord is clear', () => {
  const post = { min: [0.98, 0.2, 0.98], max: [1.15, 2, 1.15] } as const
  const mover = createCharacterMover(body, [post])
  const state: PlatformRiderState = { feet: [1.5, 0, 0], movingColliders: [platform] }
  mover.setMovingColliders(state.movingColliders)
  expect(mover.cast(state.feet, [-1.5, 0, 1.5], { excludeId: 'lift' })).toBeUndefined()
  const result = carryPlatformRider(mover, state, 'lift', { center: [0, -0.25, 0], yaw: Math.PI / 2 })
  expect(result.status).toBe('blocked')
  expect(result.feet).toBe(state.feet)
  expect(result.movingColliders).toBe(state.movingColliders)
})

test('a rider initially inside a wall cannot commit a platform pose', () => {
  const wall = { min: [0.75, 0, -1], max: [1, 2, 1] } as const
  const mover = createCharacterMover(body, [wall])
  mover.setMovingColliders(standing.movingColliders)
  const result = carryPlatformRider(mover, standing, 'lift', { center: [0, 0.55, 0] })
  expect(result.status).not.toBe('carried')
  expect(result.feet).toBe(standing.feet)
  expect(result.movingColliders).toBe(standing.movingColliders)
  expect(findPlatformSupport(mover, [-1, 0, 0])).toBe('lift')
})

test('walking transfers support and removing the next platform lets the rider fall', () => {
  const left: StaticCollider = { id: 'left', min: [-2.05, -0.5, -1], max: [-0.05, 0, 1] }
  const right: StaticCollider = { id: 'right', min: [0.05, -0.5, -1], max: [2.05, 0, 1] }
  const mover = createCharacterMover(body, [])
  mover.setMovingColliders([left, right])
  const start = [-0.6, 0, 0] as const
  expect(findPlatformSupport(mover, start)).toBe('left')

  const crossed = mover.move(start, [1.2, 0, 0]).position
  expect(findPlatformSupport(mover, crossed)).toBe('right')
  const carried = carryPlatformRider(mover, { feet: crossed, movingColliders: [left, right] }, 'right', { center: [1.35, -0.25, 0] })
  expect(carried.status).toBe('carried')
  expect(carried.movingColliders[0]).toBe(left)

  const withoutSupport: PlatformRiderState = { feet: carried.feet, movingColliders: [left] }
  mover.setMovingColliders(withoutSupport.movingColliders)
  expect(findPlatformSupport(mover, carried.feet)).toBeUndefined()
  const removed = carryPlatformRider(mover, withoutSupport, 'right', { center: [1.35, 0, 0] })
  expect(removed.status).toBe('unsupported')
  expect(removed.movingColliders).toBe(withoutSupport.movingColliders)
  expect(mover.move(carried.feet, [0, -0.01, 0]).position[1]).toBeLessThan(carried.feet[1])
})
