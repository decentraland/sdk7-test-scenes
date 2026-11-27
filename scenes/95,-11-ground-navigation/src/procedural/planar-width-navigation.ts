import { generateTileCache } from 'recast-navigation/generators'
import type { BoxObstacle } from 'recast-navigation'
import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import { initializeDetour } from '../navmesh/detour-runtime'
import { NAVIGATION_BAKE, toRecastGeometry } from '../navmesh/geometry'
import type { Navigator, Point } from '../navmesh/types'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh } from '../navigation'
import { bakeDetourMesh } from '../../tools/navmesh/bake-detour'
import { widthLeaf, widthSurfaces } from './planar-width'

export const WIDTH_MODES = ['portal', 'navcat', 'detour', 'tilecache'] as const
export type WidthMode = typeof WIDTH_MODES[number]

type WidthMap = {
  setWidth(width: number): void
  route: Navigator['route']
  dispose(): void
}

const bake = { ...NAVIGATION_BAKE, cellSize: .05, maxSimplificationError: .1, minRegionSize: 2, mergeRegionSize: 4 }

export async function openWidthMap(mode: WidthMode, radius: number, width: number): Promise<WidthMap> {
  if (mode === 'portal') {
    return {
      setWidth(next) { width = next },
      route: (from, to) => {
        // Authored corridors and approach anchors. Only the portal eligibility changes.
        const checkpoints: Point[] = 2 * radius <= width
          ? [[6, 0, 8.5 + width / 2], [10, 0, 8.5 + width / 2]]
          : [[4.3, 0, 3.3], [11.7, 0, 3.3]]
        return { status: 'complete', points: [from, ...checkpoints, to] }
      },
      dispose() {}
    }
  }
  if (mode !== 'navcat') await initializeDetour()
  if (mode === 'tilecache') return openWidthTileCache(radius, width)

  let navigator: Navigator & { dispose?(): void }
  function setWidth(next: number) {
    const surfaces = widthSurfaces(next)
    const settings = { ...bake, radius }
    const previous = navigator
    if (mode === 'navcat') {
      navigator = createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, settings))
    } else {
      const mesh = bakeDetourMesh(surfaces, settings)
      try {
        navigator = createDetourNavigatorFromMesh(mesh)
      } catch (error) {
        mesh.destroy()
        throw error
      }
    }
    previous?.dispose?.()
  }
  setWidth(width)
  return { setWidth, route: (from, to) => navigator.route(from, to), dispose: () => navigator.dispose?.() }
}

function openWidthTileCache(radius: number, width: number): WidthMap {
  const { positions, indices } = toRecastGeometry(widthSurfaces())
  const cs = bake.cellSize
  const ch = bake.cellHeight
  const result = generateTileCache(positions, indices, {
    // Keep a two-cell margin for static contour turns in this fixture.
    cs, ch, tileSize: 64, walkableRadius: Math.ceil(radius / cs) + 2,
    walkableHeight: Math.ceil(bake.height / ch), walkableClimb: Math.round(bake.climb / ch),
    maxSimplificationError: bake.maxSimplificationError, walkableSlopeAngle: bake.slope,
    expectedLayersPerTile: 2, maxObstacles: 4
  })
  if (!result.success) throw new Error(result.error)
  const { navMesh, tileCache } = result
  let nav: ReturnType<typeof createDetourNavigatorFromMesh>
  try {
    nav = createDetourNavigatorFromMesh(navMesh)
  } catch (error) {
    tileCache.destroy()
    navMesh.destroy()
    throw error
  }
  let obstacle: BoxObstacle | undefined
  function setWidth(next: number) {
    if (obstacle && !tileCache.removeObstacle(obstacle).success) throw new Error('Could not remove the old leaf.')
    const [x0, z0, x1, z1] = widthLeaf(next)
    // The temporary box carves cells after the static walkable area was eroded.
    // Inflate the new footprint so it leaves room for this agent's body too.
    const padding = Math.ceil(radius / cs) * cs + cs
    const added = tileCache.addBoxObstacle(
      { x: (x0 + x1) / 2, y: .5, z: -(z0 + z1) / 2 },
      { x: (x1 - x0) / 2 + padding, y: 1, z: (z1 - z0) / 2 + padding }, 0
    )
    if (!added.success) throw new Error('Could not queue the new leaf.')
    obstacle = added.obstacle
    for (let tick = 0; tick < 32; tick++) {
      const update = tileCache.update(navMesh)
      if (!update.success) throw new Error('Could not update the width tiles.')
      if (update.upToDate) return
    }
    throw new Error('Width tiles did not settle.')
  }
  function dispose() {
    tileCache.destroy()
    nav.dispose()
  }
  try {
    setWidth(width)
    return { setWidth, route: nav.route, dispose }
  } catch (error) {
    dispose()
    throw error
  }
}
