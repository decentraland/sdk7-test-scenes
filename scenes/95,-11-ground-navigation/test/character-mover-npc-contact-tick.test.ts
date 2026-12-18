import { expect, test } from 'vitest'
import { createCharacterMover, type StaticCollider, type Vec3 } from '../src/character-mover/index'
import { createNpcContactTick } from '../src/recipes/box3d-npc-contact-tick'

const standing = { radius: 0.3, height: 1.6 }
const startA: Vec3 = [-1, 0, 0]
const startB: Vec3 = [1, 0, 0]
const towardB: Vec3 = [1.8, 0, 0]
const towardA: Vec3 = [-1.8, 0, 0]
const actors = [{ id: 'a', position: startA }, { id: 'b', position: startB }]

test('refreshes each accepted proxy in the C npc_pair case before advancing the next actor', () => {
  const proxies: StaticCollider[] = actors.map(({ id, position: [x, y, z] }) => ({
    id, kind: 'capsule', a: [x, y + 0.3, z], b: [x, y + 1.3, z], radius: 0.3,
  }))
  const frozen = createCharacterMover(standing, proxies)
  expect(frozen.move(startA, towardB, { excludeId: 'a' }).position[0])
    .toBeGreaterThan(frozen.move(startB, towardA, { excludeId: 'b' }).position[0])

  const driver = createNpcContactTick(standing, [], actors)
  const [a, b] = driver.tick(new Map([['a', towardB], ['b', towardA]]))
  expect(a.position[0]).toBeCloseTo(0.405, 6)
  expect(b.position[0]).toBeCloseTo(1, 6)
  expect(b.position[0] - a.position[0]).toBeGreaterThanOrEqual(0.595 - 1e-8)
  expect(a.firstFraction).toBeLessThan(1)
  expect(b.firstFraction).toBeLessThan(0.02)
  for (const result of [a, b]) {
    expect(result.accepted).toBe(true)
    expect(result.blocked).toBe(true)
    expect(result.maxResidualOverlap).toBeLessThanOrEqual(0.006)
  }
})

test('keeps blocking the pair across ticks regardless of roster or intent order', () => {
  const normal = createNpcContactTick(standing, [], actors)
  const reversed = createNpcContactTick(standing, [], [...actors].reverse())
  const intents = new Map([['a', towardB], ['b', towardA]])
  const reversedIntents = new Map([['b', towardA], ['a', towardB]])

  for (let tick = 0; tick < 4; tick++) {
    const results = normal.tick(intents)
    expect(results).toEqual(reversed.tick(reversedIntents))
    expect(results.map(({ id, blocked }) => ({ id, blocked })))
      .toEqual([{ id: 'a', blocked: true }, { id: 'b', blocked: true }])
    expect(results[1].position[0] - results[0].position[0]).toBeGreaterThanOrEqual(0.595 - 1e-8)
    expect(results.every(({ maxResidualOverlap }) => maxResidualOverlap <= 0.006)).toBe(true)
  }
})

test('an idle registered NPC does not collide with its own proxy', () => {
  const driver = createNpcContactTick(standing, [], [actors[0]])
  expect(driver.tick(new Map())[0]).toMatchObject({
    id: 'a', position: startA, accepted: true, blocked: false, maxResidualOverlap: 0,
  })
})

test('preserves a clear bypass around an idle NPC', () => {
  const driver = createNpcContactTick(standing, [], actors)
  const path: Vec3[] = [[0, 0, 1], [3, 0, 0], [0, 0, -1]]
  const positions: Vec3[] = [[-1, 0, 1], [2, 0, 1], [2, 0, 0]]
  for (const [index, command] of path.entries()) {
    const [a, b] = driver.tick(new Map([['a', command]]))
    expect(a).toMatchObject({ position: positions[index], blocked: false, maxResidualOverlap: 0 })
    expect(b).toMatchObject({ position: startB, blocked: false, maxResidualOverlap: 0 })
  }
})

test('does not publish an earlier actor pose if a later command makes the tick fail', () => {
  const driver = createNpcContactTick(standing, [], actors)
  const invalid: Vec3 = [NaN, 0, 0]
  expect(() => driver.tick(new Map([['a', towardB], ['b', invalid]]))).toThrow(RangeError)
  expect(driver.tick(new Map()).map(result => result.position)).toEqual([startA, startB])
})

test('rejects a pose with excess penetration and reports the failed attempt', () => {
  const walls: StaticCollider[] = [
    { min: [-2, 0, -5], max: [-0.2, 2, 5] },
    { min: [0.2, 0, -5], max: [2, 2, 5] },
  ]
  const start: Vec3 = [0, 0, 0]
  const driver = createNpcContactTick(standing, walls, [{ id: 'squeezed', position: start }])
  const [result] = driver.tick(new Map())
  expect(result).toMatchObject({ position: start, accepted: false, blocked: true })
  expect(result.maxResidualOverlap).toBeGreaterThan(0.006)
})
