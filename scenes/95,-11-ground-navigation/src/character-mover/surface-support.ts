import type { Surface } from '../navmesh/types'
import type { Vec3, createCharacterMover } from './index'

export function meshSurfaces(surfaces: readonly Surface[]) {
  return surfaces.map(surface => ({ kind: 'mesh' as const, ...surface }))
}

/** Reconcile a planned foot height with the authored walkable surface below it. */
export function hasSurfaceSupport(mover: Pick<ReturnType<typeof createCharacterMover>, 'cast'>,
  [x, y, z]: Vec3, tolerance: number) {
  const support = mover.cast([x, y + tolerance, z], [0, -2 * tolerance, 0])
  return support?.kind === 'hit' && support.normal[1] >= Math.SQRT1_2
}
