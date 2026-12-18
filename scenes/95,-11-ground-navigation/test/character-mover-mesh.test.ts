import { readFile } from 'node:fs/promises'
import { expect, test } from 'vitest'
import { collectGlbSurfaces } from '../creator/navcat/tools/glb-surfaces.mjs'
import { createCharacterMover, type StaticConvex, type StaticMesh, type Vec3, type WorldCollider } from '../src/character-mover/index'

const body = { radius: 0.3, height: 1.6 }
const rampAsset = new URL('../models/procedural-glb/ramp.glb', import.meta.url)

test('lands on either triangle of the GLB ramp with the same slope normal under reversed winding', async () => {
  const [surface] = collectGlbSurfaces(await readFile(rampAsset), ['ramp']).surfaces
  const mesh: StaticMesh = { kind: 'mesh', ...surface }
  const reversed: StaticMesh = { ...mesh, triangles: [...mesh.triangles].reverse() }
  for (const ramp of [mesh, reversed]) {
    const mover = createCharacterMover(body, [ramp])
    for (const [start, expectedY] of [[[-0.45, 3, 0.7], 0.36], [[1, 3, 2.4], 1.16]] as const) {
      const hit = mover.castMovingCollider(start, [0, -4, 0], ramp, [0, 0, 0])
      expect(hit?.kind).toBe('hit')
      if (hit?.kind !== 'hit') throw new Error('expected ramp impact')
      const slope = 1.5 / 3.2
      expect(hit.normal[1]).toBeCloseTo(1 / Math.hypot(1, slope), 5)
      expect(hit.normal[2]).toBeCloseTo(-slope / Math.hypot(1, slope), 5)
      expect(start[1] - 4 * hit.fraction).toBeCloseTo(expectedY, 1)
    }
    const outside = mover.move([3, 3, 1.6], [0, -4, 0])
    expect(outside.firstFraction).toBe(1)
  }
})

test('continues along a planar triangle seam at the allowed overlap', async () => {
  const [surface] = collectGlbSurfaces(await readFile(rampAsset), ['ramp']).surfaces
  const slope = 1.5 / 3.2
  const ramp: StaticMesh = { kind: 'mesh', ...surface }
  const mover = createCharacterMover(body, [ramp])
  const start: Vec3 = [-0.45, 3, 0.7]
  const hit = mover.castMovingCollider(start, [0, -4, 0], ramp, [0, 0, 0])
  if (hit?.kind !== 'hit') throw new Error('expected ramp impact')
  const onRamp: Vec3 = [start[0], start[1] - 4 * hit.fraction, start[2]]
  const along: Vec3 = [1.45, 1.7 * slope, 1.7]
  const result = mover.move(onRamp, along)
  result.position.forEach((value, i) => expect(value).toBeCloseTo(onRamp[i] + along[i], 5))
  expect(result.maxResidualOverlap).toBeLessThanOrEqual(0.005001)
})

test('preserves the missing cell in the native 5 by 5 heightfield fixture', () => {
  const vertices = Array.from({ length: 25 }, (_, i): Vec3 => [i % 5, 0, Math.floor(i / 5)])
  const triangles: number[] = []
  for (let z = 0; z < 4; z++) {
    for (let x = 0; x < 4; x++) {
      if (x === 2 && z === 2) continue
      const a = z * 5 + x
      triangles.push(a, a + 5, a + 6, a, a + 6, a + 1)
    }
  }
  const terrain: StaticMesh = { kind: 'mesh', vertices, triangles }
  const mover = createCharacterMover(body, [terrain])
  const down: Vec3 = [0, -4, 0]
  expect(mover.move([1.5, 2, 2.5], down).firstFraction).toBeCloseTo(0.50125, 5)
  expect(mover.move([2.5, 2, 2.5], down).position).toEqual([2.5, -2, 2.5])
})

test('recovers the same way when the capsule core is coplanar with a vertical surface', () => {
  const vertices: readonly Vec3[] = [[0, -1, -1], [0, 2, -1], [0, 2, 1], [0, -1, 1]]
  const triangles = [0, 1, 2, 0, 2, 3]
  for (const winding of [triangles, [...triangles].reverse()]) {
    const mover = createCharacterMover(body, [{ kind: 'mesh', vertices, triangles: winding }])
    const result = mover.move([0, 0, 0], [0, 0, 0])
    expect(result.position[0]).toBeCloseTo(0.295, 6)
    expect(result.maxResidualOverlap).toBeLessThanOrEqual(0.005001)
  }
})

test('shares the source collider metadata across mesh triangles and respects snapshot and moving filters', () => {
  const ramp: WorldCollider = {
    kind: 'mesh', id: 'ramp', categoryBits: 4, maskBits: 2,
    vertices: [[-2, 0, -2], [2, 0, -2], [2, 0, 2], [-2, 0, 2]], triangles: [0, 1, 2, 0, 2, 3]
  }
  const sensor: WorldCollider = { ...ramp, id: 'sensor', trigger: true,
    vertices: ramp.vertices.map(([x, y, z]): Vec3 => [x, y + 1, z]) }
  const mover = createCharacterMover(body, [ramp, sensor])
  const filter = { categoryBits: 2, maskBits: 4 }
  const down: Vec3 = [0, -4, 0]
  const idle: Vec3 = [0, 0, 0]
  for (const start of [[1, 2, -1], [-1, 2, 1]] as const) {
    const hit = mover.cast(start, down, filter)
    expect(hit?.collider).toMatchObject({ id: 'ramp', categoryBits: 4, maskBits: 2, trigger: false, oneWay: false })
    expect(mover.cast(start, down, { ...filter, excludeId: 'ramp' })).toBeUndefined()
    expect(mover.cast(start, down, { ...filter, categoryBits: 1 })).toBeUndefined()
    expect(mover.castMovingCollider(start, down, ramp, idle, filter)?.kind).toBe('hit')
    expect(mover.castMovingCollider(start, down, ramp, idle, { ...filter, excludeId: 'ramp' })).toBeUndefined()
  }
  expect(mover.overlap([0, 0.9, 0], filter).some(contact => contact.collider.id === 'sensor' && contact.collider.trigger)).toBe(true)
})

function boxHull([x, y, z]: Vec3, [hx, hy, hz]: Vec3): StaticConvex {
  return {
    kind: 'convex',
    vertices: [[x - hx, y - hy, z - hz], [x + hx, y - hy, z - hz], [x + hx, y + hy, z - hz], [x - hx, y + hy, z - hz],
      [x - hx, y - hy, z + hz], [x + hx, y - hy, z + hz], [x + hx, y + hy, z + hz], [x - hx, y + hy, z + hz]],
    triangles: [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3,
      1, 2, 6, 1, 6, 5, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2]
  }
}

test('keeps the gap between the two native compound hull children open', () => {
  const near = boxHull([2, 1, -1], [0.1, 1, 0.45])
  const far = boxHull([2.5, 1, 1], [0.1, 1, 0.45])
  const mover = createCharacterMover(body, [near, far])
  const movement: Vec3 = [4, 0, 0]
  expect(mover.move([0, 0, -1], movement).firstFraction).toBeCloseTo(0.40125, 5)
  expect(mover.move([0, 0, 0], movement).position).toEqual([4, 0, 0])
  expect(mover.move([0, 0, 1], movement).firstFraction).toBeCloseTo(0.52625, 5)
})

test('projects out of a solid non-box hull and rejects an open hull', () => {
  const tetrahedron: StaticConvex = { kind: 'convex', vertices: [[0, 0, 0], [2, 0, 0], [0, 2, 0], [0, 0, 2]],
    triangles: [0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2] }
  const mover = createCharacterMover(body, [tetrahedron])
  const start: Vec3 = [0.3, 0.1, 0.3]
  const initial = mover.castMovingCollider(start, [0, 0, 0], tetrahedron, [0, 0, 0])
  expect(initial?.kind).toBe('initial-overlap')
  const recovered = mover.move(start, [0, 0, 0])
  expect(recovered.position).not.toEqual(start)
  expect(recovered.maxResidualOverlap).toBeLessThanOrEqual(0.005001)

  const fromAbove: Vec3 = [0.5, 3, 0.5]
  const hit = mover.castMovingCollider(fromAbove, [0, -4, 0], tetrahedron, [0, 0, 0])
  expect(hit?.kind).toBe('hit')
  if (hit?.kind !== 'hit') throw new Error('expected tetrahedron impact')
  hit.normal.forEach(component => expect(component).toBeCloseTo(1 / Math.sqrt(3), 5))
  const rising = mover.castMovingCollider(fromAbove, [0, -4, 0], tetrahedron, [0, 0.5, 0])
  expect(rising?.kind).toBe('hit')
  expect(rising?.fraction).toBeCloseTo(hit.fraction * 4 / 4.5, 6)
  expect(() => createCharacterMover(body, [{ ...tetrahedron, triangles: tetrahedron.triangles.slice(3) }])).toThrow('closed')
})
