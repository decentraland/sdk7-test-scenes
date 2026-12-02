import { describe, expect, it } from 'vitest'
import type { Point } from '../src/navmesh/types'
import { rectDistance } from '../src/procedural/clearance'
import { openDestructibleGraph } from '../src/procedural/destructible-graph'

describe('authored destructible floor graph', () => {
  it('reroutes around the new support boundary and restores the direct route after repair', () => {
    const nav = openDestructibleGraph([0, 0, 6, 5])
    const from: Point = [1.5, 0, 2.5]
    const to: Point = [4.5, 0, 2.5]
    expect(nav.route(from, to, .3).points).toEqual([from, to])
    expect(nav.update([15, 15])).toEqual({ changedCells: 1 })
    expect(nav.update([15])).toEqual({ changedCells: 0 })
    const detour = nav.route(from, to, .3)
    expect(detour.status).toBe('complete')
    expect(detour.points.length).toBeGreaterThan(2)
    for (let i = 1; i < detour.points.length; i++) {
      expect(rectDistance(detour.points[i - 1], detour.points[i], [3, 2, 4, 3])).toBeGreaterThan(.3)
    }
    expect(nav.route([3.6, 0, 2.5], to, .3).status).toBe('unreachable')
    expect(() => nav.update([30])).toThrow(RangeError)
    expect(nav.route([3.6, 0, 2.5], to, .3).status).toBe('unreachable')
    expect(nav.update([])).toEqual({ changedCells: 1 })
    expect(nav.route(from, to, .3).points).toEqual([from, to])
  })

  it('tests each radius without snapping endpoints across a disconnected seam', () => {
    const nav = openDestructibleGraph([0, 0, 6, 5])
    const from: Point = [1.5, 0, 2.5]
    const to: Point = [4.5, 0, 2.5]
    nav.update([3, 9, 21, 27])
    expect(nav.route(from, to, .25).status).toBe('complete')
    expect(nav.route(from, to, .55).status).toBe('unreachable')
    nav.update([3, 21, 27])
    expect(nav.route(from, to, .55).status).toBe('complete')
    nav.update([3, 9, 15, 21, 27])
    expect(nav.route(from, to, .25).status).toBe('unreachable')
    expect(nav.route([1.5, 3, 2.5], from, .25).status).toBe('unreachable')
  })

  it('refuses diagonal shortcuts between two pieces with a shared corner only', () => {
    const nav = openDestructibleGraph([0, 0, 2, 2])
    nav.update([1, 2])
    expect(nav.route([.5, 0, .5], [1.5, 0, 1.5], 0).status).toBe('unreachable')
  })
})
