import { expect, test } from 'vitest'
import { createCharacterMover, type StaticCollider } from '../src/character-mover/index'

const body = { radius: 0.3, height: 1.6 }
const origin = [0, 0, 0] as const
const near = { id: 'near', min: [0.7, 0, -1], max: [0.9, 2, 1], categoryBits: 1 } as const
const far = { id: 'far', min: [2.5, 0, -1], max: [2.7, 2, 1], categoryBits: 2 } as const

test('filtering selects the same shapes for sweep, recovery and overlap', () => {
  const mover = createCharacterMover(body, [near, far])
  const delta = [3, 0, 0] as const
  expect(mover.move(origin, delta).position[0]).toBeCloseTo(0.405, 4)
  expect(mover.move(origin, delta, { maskBits: 2 }).position[0]).toBeCloseTo(2.205, 4)
  expect(mover.move(origin, delta, { predicate: shape => shape.id !== 'near' }).position[0]).toBeCloseTo(2.205, 4)
  const inside = [0.8, 0, 0] as const
  const filtered = { excludeId: near.id }
  expect(mover.move(inside, origin, filtered).position).toEqual(inside)
  expect(mover.move(inside, origin, filtered).maxResidualOverlap).toBe(0)
  expect(mover.overlap(inside, filtered)).toEqual([])
  expect(mover.overlap(inside)[0].collider.id).toBe(near.id)
  expect(mover.cast(origin, delta, filtered)?.collider.id).toBe(far.id)
  expect(mover.castMovingCollider(origin, delta, near, origin, filtered)).toBeUndefined()
})

test('a trigger is observable without blocking sweep or contributing to recovery', () => {
  const sensor = { ...near, id: 'sensor', categoryBits: 4, trigger: true }
  const mover = createCharacterMover(body, [sensor, far])
  const delta = [3, 0, 0] as const
  const inside = [0.8, 0, 0] as const
  expect(mover.move(origin, delta).position[0]).toBeCloseTo(2.205, 4)
  expect(mover.move(inside, origin).position).toEqual(inside)
  expect(mover.move(inside, origin).maxResidualOverlap).toBe(0)
  expect(mover.overlap(inside, { maskBits: 4 })[0]).toMatchObject({ collider: { id: 'sensor', trigger: true } })
  expect(mover.overlap(inside, { maskBits: 2 })).toEqual([])
  expect(mover.cast(origin, delta)?.collider.id).toBe(far.id)
  expect(mover.castMovingCollider(inside, delta, sensor, origin)).toBeUndefined()
})

test('replacing a collider makes its new categories and response visible immediately', () => {
  const mover = createCharacterMover(body, [])
  const actor = { categoryBits: 8, maskBits: 1 }
  const inside = [0.8, 0, 0] as const
  const delta = [3, 0, 0] as const
  mover.setMovingColliders([{ ...near, maskBits: 8 }])
  expect(mover.move(origin, delta, actor).position[0]).toBeCloseTo(0.405, 4)
  expect(mover.overlap(inside, { categoryBits: 16 })).toEqual([])
  mover.setMovingColliders([{ ...near, categoryBits: 2, maskBits: 8 }])
  expect(mover.move(origin, delta, actor).position).toEqual(delta)
  mover.setMovingColliders([{ ...near, maskBits: 8, trigger: true }])
  expect(mover.move(origin, delta, actor).position).toEqual(delta)
  expect(mover.overlap(inside, actor)[0].collider.trigger).toBe(true)
})

test('one-way platform passes upward motion and supports downward or stationary contact from above', () => {
  const platform: StaticCollider = { id: 'shelf', min: [-2, 2.1, -2], max: [2, 2.3, 2], oneWay: true }
  const mover = createCharacterMover(body, [platform])
  const up = [0, 3, 0] as const
  expect(mover.move(origin, up).position).toEqual(up)
  expect(mover.castMovingCollider(origin, up, platform, origin)).toBeUndefined()
  expect(mover.move([0, 1, 0], [0, -1, 0]).position).toEqual(origin)
  expect(mover.move([0, 4, 0], [0, -4, 0]).position[1]).toBeCloseTo(2.295, 4)
  const atContact = [0, 2.298, 0] as const
  expect(mover.move(atContact, [0, 0.1, 0]).position[1]).toBeCloseTo(2.398, 4)
  expect(mover.move(atContact, origin).position).toEqual(atContact)
  expect(mover.overlap(atContact)[0]).toMatchObject({ collider: { id: 'shelf', oneWay: true }, normal: [0, 1, 0] })
})
