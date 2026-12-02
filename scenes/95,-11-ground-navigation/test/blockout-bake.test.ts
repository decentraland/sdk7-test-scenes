import { describe, expect, test } from 'vitest'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh, NAVIGATION_BAKE } from '../src/navigation'
import { bakeDetourMesh } from '../src/navmesh/bake-detour'
import { createDetourNavigatorFromMesh } from '../src/navmesh/detour-query'
import { initializeDetour } from '../src/navmesh/detour-runtime'
import type { Navigator, Point } from '../src/navmesh/types'
import { rectDistance, type Rect } from '../src/procedural/clearance'
import { collectBlockoutSurfaces } from '../tools/navmesh/blockout-surfaces.mjs'
import blockout from '../tools/navmesh/blockout.json'

type Blockout = Parameters<typeof collectBlockoutSurfaces>[0]
type Bake = ReturnType<typeof collectBlockoutSurfaces>

const doorStart: Point = [7.5, 0, 2.1]
const doorGoal: Point = [7.5, 0, 9]
const unreachable = { status: 'unreachable', points: [] }

function footprint(box: Blockout['boxes'][number]): Rect {
  return [box.min[0], box.min[2], box.max[0], box.max[2]]
}

const backends: { name: string, open(bake: Bake): Promise<Navigator & { dispose?(): void }> }[] = [
  {
    name: 'navcat',
    async open({ surfaces, settings }) {
      return createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }))
    },
  },
  {
    name: 'Detour',
    async open({ surfaces, settings }) {
      await initializeDetour()
      return createDetourNavigatorFromMesh(bakeDetourMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }))
    },
  },
]

for (const backend of backends) {
  describe(backend.name, () => {
    async function withBlockout(input: Blockout, check: (nav: Navigator) => void) {
      const nav = await backend.open(collectBlockoutSurfaces(input))
      try {
        check(nav)
      } finally {
        nav.dispose?.()
      }
    }

    test('passes the 1.2 m doorway and detours around the thin wall with 0.35 m clearance', async () => {
      await withBlockout(blockout, (nav) => {
        expect(nav.route(doorStart, doorGoal).status).toBe('complete')
        const from: Point = [8.4, 0, 10.5]
        const goal: Point = [12.4, 0, 10.5]
        const wall = footprint(blockout.boxes[3])
        expect(rectDistance(from, goal, wall)).toBeLessThan(0.35)
        const detour = nav.route(from, goal)
        expect(detour.status).toBe('complete')
        expect(detour.points.length).toBeGreaterThan(2)
        for (const [index, endpoint] of detour.points.slice(1).entries()) {
          expect(rectDistance(detour.points[index], endpoint, wall)).toBeGreaterThanOrEqual(0.35)
        }
      })
    })

    test('closes the same doorway at a coarser cell size', async () => {
      await withBlockout({ ...blockout, settings: { ...blockout.settings, cellSize: 0.2 } }, (nav) => {
        expect(nav.route(doorStart, doorGoal)).toEqual(unreachable)
      })
    })

    test.each([undefined, 0.15])('blocks the low rail with ignoreBelow=%s', async (ignoreBelow) => {
      await withBlockout({ ...blockout, ignoreBelow }, (nav) => {
        expect(nav.route(doorStart, [7.5, 0, 3.6]).status).toBe('complete')
        expect(nav.route([7.5, 0, 5.4], doorGoal).status).toBe('complete')
        expect(nav.route(doorStart, doorGoal)).toEqual(unreachable)
      })
    })

    test('leaves neither a walkable box top nor floor inside its footprint at a 90° slope limit', async () => {
      await withBlockout({ ...blockout, settings: { ...blockout.settings, slope: 90 } }, (nav) => {
        const boxTop: Point = [3.9, 2.2, 11.5]
        expect(nav.route(boxTop, boxTop)).toEqual(unreachable)
        expect(nav.route(doorGoal, [3.9, 0, 11.5])).toEqual(unreachable)
      })
    })
  })
}

test('preserves the floor height and optional bake settings', () => {
  const { surfaces, settings } = collectBlockoutSurfaces({
    floor: { min: [-7, 3], max: [1, 10], y: 1.5 },
    boxes: [{ min: [-5, 1.5, 5], max: [-3, 5, 7] }],
    settings: { radius: 0.45 },
  })
  expect(surfaces.length).toBeGreaterThan(1)
  expect(surfaces.flatMap(({ vertices }) => vertices).every((point) => point[1] === 1.5)).toBe(true)
  expect(settings).toEqual({ radius: 0.45 })
})

test('rejects invalid floors, floating boxes, obstacle policy and bake settings', () => {
  expect(() => collectBlockoutSurfaces({ ...blockout, floor: { ...blockout.floor, max: [0, 15] } })).toThrow(/positive area/)
  expect(() => collectBlockoutSurfaces({ ...blockout, boxes: [{ min: [0, 1, 0], max: [1, 2, 1] }] })).toThrow(/floor\.y/)
  expect(() => collectBlockoutSurfaces({ ...blockout, ignoreBelow: -1 })).toThrow(/ignoreBelow/)
  expect(() => collectBlockoutSurfaces({ ...blockout, settings: { unknown: 1 } })).toThrow(/Unknown bake setting/)
  expect(() => collectBlockoutSurfaces({ ...blockout, settings: { slope: 91 } })).toThrow(/slope/)
})
