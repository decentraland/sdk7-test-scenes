import { beforeAll, describe, expect, test } from 'vitest'
import { bakeDetourMesh, prepareMesh as prepareDetour } from '../src/navmesh/bake-detour'
import { createDetourNavigatorFromMesh } from '../src/navmesh/detour-query'
import { initializeDetour, openNavigation as openDetour } from '../src/navmesh/detour-runtime'
import { getSurfaces } from '../src/navmesh/examples/layout'
import { openNavigation as openNavcat } from '../src/navmesh/navcat-runtime'
import type { NavigationOptions, Point, PreparedMesh } from '../src/navmesh/types'
import { prepareMesh as prepareNavcat } from '../tools/navmesh/bake-navcat'

const backends = [
  { name: 'navcat', open: openNavcat, prepare: prepareNavcat },
  { name: 'Detour', open: openDetour, prepare: prepareDetour },
]

const inside: Point = [8, 0, 7]
const outsideX: Point = [1.5, 0, 7]
const outsideZ: Point = [8, 0, 14.4]
const unreachable = { status: 'unreachable', points: [] }

describe.each(backends)('$name endpoint snapping', ({ open, prepare }) => {
  let mesh: PreparedMesh

  beforeAll(async () => {
    mesh = JSON.parse(JSON.stringify(await prepare(getSurfaces(true)))) as PreparedMesh
  })

  test('allows a wider same-floor snap for either endpoint on this navigator', async () => {
    const defaults = await open(mesh)
    const wider = await open(mesh, { snapHorizontal: 1.25 })
    try {
      expect(defaults.route(outsideX, inside)).toEqual(unreachable)
      expect(defaults.route(inside, outsideZ)).toEqual(unreachable)

      const route = wider.route(outsideX, outsideZ)
      expect(route.status).toBe('complete')
      const from = route.points[0]
      const to = route.points[route.points.length - 1]
      expect(from[0] - outsideX[0]).toBeGreaterThan(0.55)
      expect(from[0] - outsideX[0]).toBeLessThan(1.25)
      expect(outsideZ[2] - to[2]).toBeGreaterThan(0.55)
      expect(outsideZ[2] - to[2]).toBeLessThan(1.25)
      expect(Math.abs(to[1] - outsideZ[1])).toBeLessThan(0.35)
      const projected = defaults.route(from, to)
      expect(projected.status).toBe('complete')
      expect(projected.points[projected.points.length - 1]).toEqual(to)

      const betweenFloors: Point = [8, 1.5, 11]
      expect(wider.route(betweenFloors, inside)).toEqual(unreachable)
      expect(wider.route(inside, betweenFloors)).toEqual(unreachable)
    } finally {
      defaults.dispose()
      wider.dispose()
    }
  })

  test('allows zero horizontal offset for endpoints directly above the mesh', async () => {
    const navigator = await open(mesh, { snapHorizontal: 0 })
    try {
      expect(navigator.route(inside, [8.2, 0, 11.1]).status).toBe('complete')
      expect(navigator.route(inside, outsideZ)).toEqual(unreachable)
    } finally {
      navigator.dispose()
    }
  })

  test.each([-1, 17, NaN, Infinity, '1.25', null])('rejects invalid horizontal extent %s', async (value) => {
    await expect(open(mesh, { snapHorizontal: value } as NavigationOptions)).rejects.toThrow(/snapHorizontal/)
  })
})

test('wider snap does not report a truncated Detour straight path as complete', async () => {
  await initializeDetour()
  const mesh = bakeDetourMesh(getSurfaces(true))
  const navigator = createDetourNavigatorFromMesh(mesh, undefined, { maxStraightPathPoints: 1 }, [1.25, 0.35, 1.25])
  try {
    expect(navigator.route(inside, [9, 0, 7])).toEqual(unreachable)
  } finally {
    navigator.dispose()
  }
})
