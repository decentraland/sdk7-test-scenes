import { describe, expect, it } from 'vitest'
import type { Point } from '../src/navmesh/types'
import { slabSurface } from '../src/procedural/layout'
import { rectDistance, type Rect } from '../src/procedural/clearance'
import { openDestructibleRaster } from '../src/procedural/destructible-tiles'

const bounds: Rect = [1, 2, 15, 14]
const left: Rect = [1, 2, 7, 14]
const right: Rect = [9, 2, 15, 14]
const cut: Rect = [7, 2, 9, 14]
const hole: Rect = [7, 6, 9, 10]
const from: Point = [2.5, 0, 8.5]
const to: Point = [13.5, 0, 8.5]

function slabs(rects: Rect[]) {
  return rects.map(([x0, z0, x1, z1]) => slabSurface({ x0, z0, x1, z1, y0: 0, y1: 0 }))
}

describe.each(['navcat', 'detour'] as const)('%s destruction tiles', (backend) => {
  it('rejects surfaces outside the deck plane', async () => {
    const [x0, z0, x1, z1] = bounds
    const elevated = slabSurface({ x0, z0, x1, z1, y0: 3, y1: 3 })
    await expect(openDestructibleRaster(backend, 'dirty', bounds, [elevated], .25))
      .rejects.toThrow('deck-local y = 0')
  })

  it('patches a local hole, agrees with a fresh bake, empties tiles and restores support', async () => {
    const radius = .25
    const intact = slabs([bounds])
    const dirty = await openDestructibleRaster(backend, 'dirty', bounds, intact, radius)
    const full = await openDestructibleRaster(backend, 'full', bounds, intact, radius)
    try {
      expect(dirty.route(from, to).status).toBe('complete')
      const damaged = slabs([left, right, [7, 2, 9, 6], [7, 10, 9, 14]])
      const patched = dirty.update(damaged, [hole, hole])
      expect(patched.rebuilt).toBeGreaterThan(0)
      expect(patched.rebuilt).toBeLessThan(patched.total)
      expect(full.update(damaged, [hole])).toEqual({ rebuilt: patched.total, total: patched.total })
      for (const map of [dirty, full]) {
        const route = map.route(from, to)
        expect(route.status).toBe('complete')
        for (let i = 1; i < route.points.length; i++) {
          expect(rectDistance(route.points[i - 1], route.points[i], hole)).toBeGreaterThanOrEqual(radius)
        }
      }
      const severed = slabs([left, right])
      dirty.update(severed, [cut])
      full.update(severed, [cut])
      expect(dirty.route(from, to)).toEqual({ status: 'unreachable', points: [] })
      expect(full.route(from, to)).toEqual({ status: 'unreachable', points: [] })
      dirty.update([], [bounds])
      expect(dirty.route(from, [4, 0, 8.5]).status).toBe('unreachable')
      dirty.update(intact, [bounds])
      expect(dirty.route(from, to).status).toBe('complete')
    } finally {
      dirty.dispose()
      full.dispose()
    }
  })

  it.each(['dirty', 'full'] as const)('%s distinguishes agent radii across a one-metre passage', async (kind) => {
    const faces = slabs([left, right, [7, 10, 9, 11]])
    const scout = await openDestructibleRaster(backend, kind, bounds, faces, .25)
    const heavy = await openDestructibleRaster(backend, kind, bounds, faces, .55)
    try {
      expect(scout.route(from, to).status).toBe('complete')
      expect(heavy.route(from, to).status).toBe('unreachable')
    } finally {
      scout.dispose()
      heavy.dispose()
    }
  })
})
