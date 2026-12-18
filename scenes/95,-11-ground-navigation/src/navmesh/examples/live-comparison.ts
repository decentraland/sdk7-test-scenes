import navcatMeshes from '../../generated/meshes'
import detourMeshes from '../../generated/detour-meshes'
import type { LiveRecipe } from '../../recipes/types'
import { openNavigation as openDetour } from '../detour-runtime'
import { openNavigation as openNavcat } from '../navcat-runtime'
import type { Point } from '../types'
import { createArenaRouteFollower } from './arena-mover'
import { mountTwoFloorExample } from './two-floors'

function followWithBox3D(start: Point, path: readonly Point[]) {
  const follower = createArenaRouteFollower()
  follower.assign(start, path)
  return follower
}

export const twoFloorTests: readonly LiveRecipe[] = [
  {
    id: 'two-floors-navcat',
    label: 'Two floors · navcat + Box3D',
    mount: (result) => mountTwoFloorExample(
      openNavcat, { format: 1, backend: 'navcat', mesh: navcatMeshes.open }, result, 64, undefined, followWithBox3D)
  },
  {
    id: 'two-floors-detour',
    label: 'Two floors · Detour + Box3D',
    mount: (result) => mountTwoFloorExample(
      openDetour, { format: 1, backend: 'detour', mesh: detourMeshes.open }, result, 64, undefined, followWithBox3D)
  }
]
