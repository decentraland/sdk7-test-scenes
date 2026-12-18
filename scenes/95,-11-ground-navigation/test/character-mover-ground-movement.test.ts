import { expect, test } from 'vitest'
import layout from '../tools/navmesh/blockout.json'
import { createCharacterMover, type StaticBox, type Vec3 } from '../src/character-mover/index'
import { canSweep } from '../src/recipes/authoritative-navigation/movement'
import { createGroundMover } from '../src/recipes/box3d-ground-movement'

const standing = { radius: 0.3, height: 1.6 }
const floor: StaticBox = { min: [-4, -1, -2], max: [4, 0, 2] }
const start: Vec3 = [0.4, 0, 0]
const forward: Vec3 = [1, 0, 0]

test('climbs the C step-allowed fixture with a controlled up-forward-down cast', () => {
  const step: StaticBox = { min: [1, 0, -1], max: [2, 0.2, 1] }
  const raw = createCharacterMover(standing, [floor, step]).move(start, forward)
  const walk = createGroundMover(standing, [floor, step]).walk(start, forward)

  expect(raw.position[0]).toBeLessThan(1.35)
  expect(walk.mode).toBe('step')
  expect(walk.position[0]).toBeCloseTo(1.4)
  expect(walk.position[1]).toBeCloseTo(0.195, 3)
  expect(walk.supportNormal).toEqual([0, 1, 0])
})

test.each([
  { name: 'step-too-tall', height: 0.4, ceiling: false },
  { name: 'step-head-clearance', height: 0.2, ceiling: true },
])('rejects C $name without being lifted by the rounded lower cap', ({ height, ceiling }) => {
  const colliders: StaticBox[] = [floor, { min: [1, 0, -1], max: [2, height, 1] }]
  if (ceiling) colliders.push({ min: [-1, 1.75, -1], max: [2, 1.95, 1] })

  const result = createGroundMover(standing, colliders).walk(start, forward)
  expect(result.mode).toBe('blocked')
  expect(result.position[0]).toBeLessThan(0.85)
  expect(Math.abs(result.position[1])).toBeLessThanOrEqual(0.006)
  expect(result.supportNormal).toEqual([0, 1, 0])
})

test('follows Lab ignoreBelow policy over the 15 cm strip', () => {
  const strip = layout.boxes.find(box => box.max[1] === 0.15)!
  const vec = ([x, y, z]: number[]): Vec3 => [x, y, z]
  const box = { min: vec(strip.min), max: vec(strip.max) }
  const ground: StaticBox = { min: [0, -1, 0], max: [15, 0, 15] }
  const body = { radius: layout.settings.radius, height: 1.6 }
  const feet: Vec3 = [7.5, 0, 3]
  const delta: Vec3 = [0, 0, 2.5]
  const target: Vec3 = [7.5, 0, 5.5]
  const raw = createCharacterMover(body, [ground, box]).move(feet, delta)
  const lean = createGroundMover(body, [ground, box], { floorY: layout.floor.y, ignoreBelow: layout.ignoreBelow })
    .walk(feet, delta)

  expect(canSweep(layout, [strip], feet, target)).toBe(true)
  expect(raw.position[1]).toBeGreaterThan(0.2)
  expect(lean.position[0]).toBeCloseTo(target[0])
  expect(Math.abs(lean.position[1])).toBeLessThanOrEqual(0.006)
  expect(lean.position[2]).toBeCloseTo(target[2])
  expect(lean.supportNormal).toEqual([0, 1, 0])
})

test('snaps from the C 10 cm gap and leaves the 30 cm gap airborne', () => {
  const mover = createGroundMover(standing, [floor])
  const near = mover.walk([0, 0.1, 0], [0, 0, 0])
  expect(Math.abs(near.position[1])).toBeLessThanOrEqual(0.006)
  expect(near.supportNormal).toEqual([0, 1, 0])

  const far = mover.walk([0, 0.3, 0], [0, 0, 0])
  expect(far.position).toEqual([0, 0.3, 0])
  expect(far.supportNormal).toBeUndefined()
})

test('a steep primitive contact cannot serve as walking support', () => {
  const sphere = { kind: 'sphere', center: [0, 0, 0], radius: 0.6 } as const
  const feet: Vec3 = [0.8, 0.2, 0]
  const raw = createCharacterMover(standing, [sphere]).cast(feet, [0, -0.15, 0])
  expect(raw?.kind).toBe('hit')
  expect(raw!.normal[1]).toBeLessThan(Math.SQRT1_2)
  const result = createGroundMover(standing, [sphere]).walk(feet, [0, 0, 0])
  expect(result.position).toEqual(feet)
  expect(result.supportNormal).toBeUndefined()
})
