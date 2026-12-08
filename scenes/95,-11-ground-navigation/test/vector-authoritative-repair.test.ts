import { expect, test } from 'vitest'
import type { Point } from '../src/navmesh/types'
import { canSweep, type Blockout, type Box } from '../src/recipes/authoritative-navigation/movement'
import { findVectorRepair } from '../src/recipes/authoritative-navigation/vector-repair'

const layout: Blockout = {
  floor: { min: [0, 0], max: [15, 15], y: 0 },
  boxes: [],
  ignoreBelow: 0.2,
  settings: { radius: 0.45 }
}
const from: Point = [6.8, 0, 9.1]
const goal: Point = [9.4, 0, 9.1]
const wall: Box = { min: [8.11, 0, 8.35], max: [8.26, 2.2, 9.45] }

test('repairs a blocked route around a live thin wall tip and keeps the original goal', () => {
  expect(canSweep(layout, [wall], from, goal)).toBe(false)
  const points = findVectorRepair(layout, [wall], from, goal)
  expect(points?.length).toBeGreaterThan(1)
  expect(points?.[points.length - 1]).toEqual(goal)
  let previous = from
  for (const point of points ?? []) {
    expect(canSweep(layout, [wall], previous, point)).toBe(true)
    previous = point
  }
})

test('rejects a sealed passage and a destination on another floor', () => {
  const partition: Box = { min: [8.11, 0, 0], max: [8.26, 2.2, 15] }
  expect(findVectorRepair(layout, [partition], from, goal)).toBeUndefined()
  expect(findVectorRepair(layout, [], from, [goal[0], 2.2, goal[2]])).toBeUndefined()
})

test('applies the box budget to local body blockers and ignores low rails', () => {
  const rails: Box[] = Array.from({ length: 13 }, (_, index) => {
    const x = 7 + index * 0.12
    return { min: [x, 0, 8], max: [x + 0.05, 0.15, 8.25] }
  })
  expect(findVectorRepair(layout, rails, from, goal)).toEqual([goal])
  const blockers = rails.map(({ min, max }) => ({ min, max: [max[0], 2.2, max[2]] }))
  expect(findVectorRepair(layout, blockers, from, goal)).toBeUndefined()
})
