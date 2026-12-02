import { describe, expect, it } from 'vitest'
import type { Point } from '../src/navmesh/types'
import { openDestructibleVector } from '../src/procedural/destructible-vector'
import type { VectorHole } from '../src/procedural/destructible-vector-geometry'
import {
  BRIDGE_BOUNDS, BRIDGE_PHASES, BRIDGE_PROFILES, BRIDGE_RADIUS, bridgeEndpoints, supportedBridgeStep
} from '../src/procedural/destructible-layout'

const bounds = [1, 2, 15, 14] as const
const from: Point = [2.5, 0, 8.5], goal: Point = [13.5, 0, 8.5]
const box = (x0: number, z0: number, x1: number, z1: number): VectorHole =>
  [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]

describe('planar vector navigation with changing holes', () => {
  it('keeps a narrow gap for the small profile and drops it after collapse', () => {
    const vector = openDestructibleVector(bounds)
    const holes = [box(7, 2, 9, 10), box(7, 11, 9, 14)]
    vector.update(holes)
    expect(vector.route(from, goal, .25).status).toBe('complete')
    expect(vector.route(from, goal, .55).status).toBe('unreachable')
    vector.update([...holes, box(7, 10, 9, 11)])
    expect(vector.route(from, goal, .25).status).toBe('unreachable')
    vector.update(holes)
    expect(vector.route(from, goal, .25).status).toBe('complete')
  })

  it('routes around overlapping angled and concave holes and refuses a missing endpoint', () => {
    const vector = openDestructibleVector(bounds)
    const concave: VectorHole = [[6, 5], [10, 6], [8, 8], [10, 11], [6, 10], [7, 8]]
    const triangle: VectorHole = [[5.5, 8], [8.7, 7], [8.3, 10]]
    expect(vector.update([concave, triangle]).changedHoles).toBe(2)
    const route = vector.route(from, goal, .55)
    expect(route.status).toBe('complete')
    expect(route.points.length).toBeGreaterThan(2)
    expect(route.points[0]).toEqual(from)
    expect(route.points[route.points.length - 1]).toEqual(goal)
    expect(vector.route(from, [7.4, 0, 8.3], .25).status).toBe('unreachable')
    const outside = box(12, 12, 17, 17)
    const edit = vector.update([outside, triangle, concave])
    expect(edit.changedHoles).toBe(1)
    expect(edit.retainedEdges).toBeGreaterThan(0)
    expect(vector.route(from, goal, .55).status).toBe('complete')
    expect(vector.update([]).changedHoles).toBe(3)
    expect(vector.route(from, goal, .55).points).toEqual([from, goal])
  })

  it('sweeps both profiles against the common bridge oracle through all edits', () => {
    const vector = openDestructibleVector(BRIDGE_BOUNDS)
    for (const phase of BRIDGE_PHASES) {
      vector.update(phase.holes)
      const [start, end] = bridgeEndpoints(phase)
      for (const profile of BRIDGE_PROFILES) {
        const radius = BRIDGE_RADIUS[profile]
        const route = vector.route(start, end, radius)
        expect(route.status === 'complete', phase.id + '/' + profile).toBe(phase[profile])
        for (let i = 1; i < route.points.length; i++) {
          expect(supportedBridgeStep(route.points[i - 1], route.points[i], radius, phase.holes)).toBe(true)
        }
      }
    }
  })
})
