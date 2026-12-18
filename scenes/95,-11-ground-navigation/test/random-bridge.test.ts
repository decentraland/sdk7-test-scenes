import { describe, expect, it, vi } from 'vitest'
import { BRIDGE_METHODS, geometryHoles, openBridge } from '../src/procedural/destructible-bridge'
import {
  BRIDGE_BOUNDS, BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_PROFILES, BRIDGE_RADIUS, supportedBridgeStep
} from '../src/procedural/destructible-layout'
import { bridgeFloorProbe, createRandomBridge, runtimeBridgeRectangles, safeRandomBridgeRoute } from '../src/procedural/random-bridge'
import type { Route } from '../src/navmesh/types'

describe('random bridge damage', () => {
  it('rolls damage at edit time and replays position, size, and repair', () => {
    const first = createRandomBridge(0), replay = createRandomBridge(0), other = createRandomBridge(193172)
    expect(first.holes).toEqual([])
    expect(runtimeBridgeRectangles(first.holes)).toEqual([BRIDGE_BOUNDS])
    const patches = Array.from({ length: 12 }, () => first.breakNext()!)
    expect(Array.from({ length: 12 }, () => replay.breakNext())).toEqual(patches)
    expect(other.breakNext()?.bounds).not.toEqual(patches[0].bounds)
    expect(new Set(patches.map(({ bounds }) => bounds.join(','))).size).toBe(12)
    expect(patches.some(({ bounds }) => bounds.some((coordinate) => !Number.isInteger(coordinate)))).toBe(true)
    expect(first.repairLast()).toEqual(patches[11])
    expect(first.holes).toEqual(patches.slice(0, 11).map(({ hole }) => hole))
  })

  it('generates support boxes that physically exclude the new hole and restore it', () => {
    const state = createRandomBridge(849769)
    const damage = state.breakNext()!
    const [x, , z] = damage.center
    const coversCenter = ([x0, z0, x1, z1]: readonly number[]) => x > x0 && x < x1 && z > z0 && z < z1
    expect(runtimeBridgeRectangles(state.holes).some(coversCenter)).toBe(false)
    state.repairLast()
    expect(runtimeBridgeRectangles(state.holes).some(coversCenter)).toBe(true)
  })

  it('matches a vertical SDK ray when a repaired hole is still covered by snapped damage', () => {
    const state = createRandomBridge(1)
    for (let i = 0; i < 7; i++) expect(state.breakNext()).toBeDefined()
    const { center } = state.repairLast()!
    const rectangles = runtimeBridgeRectangles(geometryHoles(state, 'cells'))
    const hasFloor = bridgeFloorProbe(rectangles.map(([x0, z0, x1, z1]) => ({
      min: [x0, -.12, z0], max: [x1, 0, z1]
    })))
    const [x0, z0, x1, z1] = rectangles[0]
    expect(hasFloor(center)).toBe(false)
    expect(hasFloor([(x0 + x1) / 2, 0, (z0 + z1) / 2])).toBe(true)
  })

  it.each([
    { seed: 1976, anchor: 'start', point: BRIDGE_FROM },
    { seed: 1481, anchor: 'goal', point: BRIDGE_GOAL }
  ])('skips the planner when generated damage removes support at the $anchor', ({ seed, point }) => {
    const state = createRandomBridge(seed)
    expect(state.breakNext()).toBeDefined()
    const radius = BRIDGE_RADIUS.scout
    const other = point === BRIDGE_FROM ? BRIDGE_GOAL : BRIDGE_FROM
    expect(supportedBridgeStep(point, point, radius, state.holes)).toBe(false)
    expect(supportedBridgeStep(other, other, radius, state.holes)).toBe(true)
    const query = vi.fn(() => ({ status: 'complete' as const, points: [BRIDGE_FROM, BRIDGE_GOAL] }))
    const checked = () => safeRandomBridgeRoute(query, BRIDGE_FROM, BRIDGE_GOAL, radius, state.holes)
    expect(checked()).toMatchObject({ outcome: 'support-lost', points: [] })
    expect(query).not.toHaveBeenCalled()
    expect(state.repairLast()).toBeDefined()
    expect(checked().outcome).toBe('complete')
    expect(query).toHaveBeenCalledOnce()
  })

  it.each(BRIDGE_METHODS)('$id rejects a cached complete route after a break and accepts the fresh detour', async (method) => {
    const state = createRandomBridge(849769)
    const nav = await openBridge(method, state)
    try {
      const before = BRIDGE_PROFILES.map((profile) => nav.route(profile, BRIDGE_FROM, BRIDGE_GOAL))
      expect(before.map(({ status }) => status)).toEqual(['complete', 'complete'])
      expect(state.breakNext()).toBeDefined()
      const holes = geometryHoles(state, method.geometry)
      nav.update(state)
      for (const [i, profile] of BRIDGE_PROFILES.entries()) {
        const radius = BRIDGE_RADIUS[profile]
        expect(supportedBridgeStep(BRIDGE_FROM, BRIDGE_GOAL, radius, holes)).toBe(false)
        const checked = (query: () => Route) =>
          safeRandomBridgeRoute(query, BRIDGE_FROM, BRIDGE_GOAL, radius, holes)
        expect(checked(() => before[i])).toMatchObject({ outcome: 'rejected-unsafe', points: [] })
        const fresh = checked(() => nav.route(profile, BRIDGE_FROM, BRIDGE_GOAL))
        expect(fresh.outcome).toBe('complete')
        expect(fresh.points[0]).toEqual(BRIDGE_FROM)
        expect(fresh.points[fresh.points.length - 1]).toEqual(BRIDGE_GOAL)
        for (let j = 1; j < fresh.points.length; j++) {
          expect(supportedBridgeStep(fresh.points[j - 1], fresh.points[j], radius, holes)).toBe(true)
        }
      }
    } finally {
      nav.dispose()
    }
  })

  it.each(BRIDGE_METHODS.filter(({ id }) => id.endsWith('-dirty')))('$id updates from a mutable stream and repairs', async (method) => {
    const state = createRandomBridge(849769)
    const nav = await openBridge(method, state)
    try {
      expect(state.breakNext()).toBeDefined()
      const dirty = nav.update(state)
      expect(dirty.rebuiltTiles).toBeGreaterThan(0)
      expect(dirty.rebuiltTiles).toBeLessThan(dirty.totalTiles!)
      expect(state.repairLast()).toBeDefined()
      expect(nav.update(state).rebuiltTiles).toBe(dirty.rebuiltTiles)
      expect(nav.route('scout', BRIDGE_FROM, BRIDGE_GOAL).status).toBe('complete')
    } finally {
      nav.dispose()
    }
  })
})
