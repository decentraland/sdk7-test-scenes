import { describe, expect, it } from 'vitest'
import { BRIDGE_METHODS, openBridge } from '../src/procedural/destructible-bridge'
import { BRIDGE_BOUNDS, BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_RADIUS, rectHole } from '../src/procedural/destructible-layout'
import { createRandomBridge, runtimeBridgeRectangles, safeRandomBridgeRoute } from '../src/procedural/random-bridge'
import type { Point } from '../src/navmesh/types'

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

  it('rejects a stale segment and rejects unsupported anchors before querying', () => {
    const hole = rectHole([6, 6, 10, 10])
    const stale = () => ({ status: 'complete' as const, points: [BRIDGE_FROM, BRIDGE_GOAL] })
    expect(safeRandomBridgeRoute(stale, BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_RADIUS.scout, [hole])).toMatchObject({
      outcome: 'rejected-unsafe', points: []
    })
    const missing: Point = [8, 0, 8]
    expect(safeRandomBridgeRoute(() => { throw new Error('Unexpected query') }, missing, BRIDGE_GOAL, BRIDGE_RADIUS.scout, [hole]))
      .toMatchObject({ outcome: 'support-lost', points: [] })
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
