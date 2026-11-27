import { describe, expect, it } from 'vitest'
import type { Point } from '../src/navmesh/types'
import { readDotsNavReplay } from '../src/procedural/dotsnav-replay'
import replay from '../src/procedural/dotsnav-width-replay'
import { openWidthMap, WIDTH_MODES } from '../src/procedural/planar-width-navigation'
import {
  checkWidthRoute, widthStart, WIDTH_GOAL, WIDTH_MOVED, WIDTH_RADII, WIDTH_START, WIDTH_STEPS
} from '../src/procedural/planar-width'

const expected = [['short', 'short'], ['short', 'detour'], ['detour', 'detour'], ['short', 'short']]

describe('a planar passage changing under two agent profiles', () => {
  it('rejects a centerline that fits while its swept body intersects the leaf', () => {
    const path: Point[] = [WIDTH_START, [6, 0, 9.25], [10, 0, 9.25], WIDTH_GOAL]
    expect(checkWidthRoute(path, 1.5, .3, WIDTH_START)).toMatchObject({ lane: 'short', valid: true })
    const narrowed = checkWidthRoute(path, .9, .3, WIDTH_START)
    expect(narrowed.clearance).toBeCloseTo(.15)
    expect(narrowed).toMatchObject({ lane: 'short', valid: false })
  })

  it.each(WIDTH_MODES)('%s replans safely from the moving checkpoint and handles the reopen', async (mode) => {
    for (const [index, radius] of Object.values(WIDTH_RADII).entries()) {
      const map = await openWidthMap(mode, radius, WIDTH_STEPS[0])
      try {
        const stale = map.route(WIDTH_MOVED, WIDTH_GOAL)
        expect(checkWidthRoute(stale.points, .5, radius, WIDTH_MOVED).valid).toBe(false)
        for (const [step, width] of WIDTH_STEPS.entries()) {
          if (step > 0) map.setWidth(width)
          const start = widthStart(step)
          const route = map.route(start, WIDTH_GOAL)
          expect(route.status).toBe('complete')
          expect(checkWidthRoute(route.points, width, radius, start)).toMatchObject({ valid: true, lane: expected[step][index] })
        }
      } finally {
        map.dispose()
      }
    }
  })

  it('validates each recorded upstream LCT result, including the curved portions', () => {
    const rows = readDotsNavReplay(replay)
    for (const [i, row] of rows.entries()) {
      expect(row).toMatchObject({ state: 'PathFound', valid: true, lane: expected[row.step][i % 2] })
      expect(row.points.length).toBeGreaterThan(replay.rows[i].segments.length * 2)
      expect(row.vertices).toBeGreaterThan(0)
    }
    for (const row of rows.slice(0, 2)) {
      expect(checkWidthRoute(row.points, .5, WIDTH_RADII[row.profile], WIDTH_START).valid).toBe(false)
    }
  })
})
