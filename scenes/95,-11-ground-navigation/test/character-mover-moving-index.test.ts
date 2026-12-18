import { expect, test } from 'vitest'
import { createCharacterMover, type StaticCollider } from '../src/character-mover/index'

const standing = { radius: 0.3, height: 1.6 }
const boxAt = (x: number, id: number): StaticCollider => ({ id, min: [x, 0, -1], max: [x + 0.2, 2, 1] })

test('refits the shared tree when a slot moves across distant branches', () => {
  const mover = createCharacterMover(standing, [])
  mover.setMovingColliders(Array.from({ length: 16 }, (_, index) => boxAt(20 + 10 * index, index)),
    { incremental: true })
  expect(mover.cast([0, 0, 0], [3, 0, 0])).toBeUndefined()

  mover.updateMovingCollider(15, boxAt(1, 15))
  expect(mover.cast([0, 0, 0], [3, 0, 0])?.collider.id).toBe(15)
  expect(mover.cast([169, 0, 0], [3, 0, 0])).toBeUndefined()
  expect(mover.cast([0, 0, 0], [3, 0, 0], { excludeId: 15 })).toBeUndefined()
})

test('preserves slot order and current metadata, and rejects invalid replacements', () => {
  const mover = createCharacterMover(standing, [])
  const first = boxAt(1, 100)
  const second = boxAt(1, 0)
  const cast = () => mover.cast([0, 0, 0], [3, 0, 0])?.collider.id
  mover.setMovingColliders([first, boxAt(10, 0)], { incremental: true })
  mover.updateMovingCollider(1, second)
  expect(cast()).toBe(100)

  mover.updateMovingCollider(0, { ...first, categoryBits: 4, trigger: true })
  expect(cast()).toBe(0)
  expect(mover.overlap([1, 0, 0], { maskBits: 4 }).map(hit => hit.collider)).toMatchObject([
    { id: 100, categoryBits: 4, trigger: true },
  ])

  expect(() => mover.updateMovingCollider(2, boxAt(0, 2))).toThrow(RangeError)
  expect(() => mover.updateMovingCollider(1, { min: [0, 0, 0], max: [0, 2, 1] })).toThrow(RangeError)
  expect(cast()).toBe(0)
  mover.setMovingColliders([])
  expect(cast()).toBeUndefined()
  expect(() => mover.updateMovingCollider(0, first)).toThrow(RangeError)
})

test('refits moving slots while retaining static mesh candidates and query filters', () => {
  const mover = createCharacterMover(standing, [{
    id: 'mesh', kind: 'mesh', vertices: [[3, 0, -1], [3, 2, -1], [3, 2, 1], [3, 0, 1]],
    triangles: [0, 1, 2, 0, 2, 3]
  }])
  mover.setMovingColliders([boxAt(20, 7)], { incremental: true })
  const origin = [0, 0, 0] as const
  const intent = [5, 0, 0] as const
  expect(mover.cast(origin, intent)?.collider.id).toBe('mesh')
  mover.updateMovingCollider(0, boxAt(1, 7))
  expect(mover.cast(origin, intent)?.collider.id).toBe(7)
  expect(mover.cast(origin, intent, { excludeId: 7 })?.collider.id).toBe('mesh')
})
