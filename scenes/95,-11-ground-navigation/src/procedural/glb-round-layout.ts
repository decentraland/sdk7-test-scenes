import { placeSurface, transformPosition, type Placement, type Rotation } from '../navmesh/surface-transform'
import type { Point, Surface } from '../navmesh/types'

export const GLB_SEEDS = [11, 42, 77, 104] as const
export const GLB_PHASES = ['buildings placed', 'wall removed', 'ramp removed'] as const
export type GlbPhase = 0 | 1 | 2
export const GLB_ASSETS = ['ground', 'wall', 'ramp', 'deck', 'shelf'] as const
type Asset = typeof GLB_ASSETS[number]
export type GlbTemplates = Record<Asset, readonly Surface[]>
export const glbModelPath = (asset: Asset) => `models/procedural-glb/${asset}.glb`

const wallHalfWidth = 0.35
const wallHalfLength = 1.25
const wallHeight = 2.45
const rampRise = 1.5

type Instance = { asset: Asset; placement: Placement; probe: Point }

export function generateGlbRound(seed: number) {
  // Independent bits vary module placement as well as the transform of their common SDK parent.
  const bits = Math.imul(seed, 0x9e3779b1) >>> 0
  const yaw = (bits & 3) * Math.PI / 2
  const rotation: Rotation = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
  const root: Placement = {
    translation: [7.6 + ((bits >>> 2) & 3) * .25, .4, 7.6 + ((bits >>> 4) & 3) * .25],
    rotation
  }
  const wallX = (((bits >>> 6) & 3) - 1.5) * .45
  const rampX = 2.45 + ((bits >>> 8) & 3) * .25
  const mirror = bits & 1 ? -1 : 1
  const instances: Instance[] = [
    { asset: 'ground', placement: {}, probe: [-3, 0, -2] },
    { asset: 'wall', placement: { translation: [wallX, 0, 0] }, probe: [0, wallHeight, 0] },
    { asset: 'ramp', placement: { translation: [rampX, 0, 1.4], scale: [mirror, 1, 1] }, probe: [.55, .75, 1.6] },
    { asset: 'deck', placement: { translation: [rampX, rampRise, 4.6] }, probe: [0, 0, 1] },
    { asset: 'shelf', placement: { translation: [-3.1, rampRise, 4.6] }, probe: [0, 0, 1] },
  ]
  return {
    seed, root, instances, wallX,
    groundStart: [-4.25, 0, 0] as Point, groundGoal: [4.25, 0, 0] as Point,
    upperStart: [rampX, 0, -1.7] as Point, upperGoal: [rampX, rampRise, 5.85] as Point,
    deckStart: [rampX, rampRise, 5.25] as Point,
    shelfStart: [-3.65, rampRise, 5.65] as Point, shelfGoal: [-2.65, rampRise, 5.65] as Point,
  }
}

export type GlbRound = ReturnType<typeof generateGlbRound>
export const inScene = (round: GlbRound, point: Point) => transformPosition(point, round.root)

export function inRound(round: GlbRound, [x, y, z]: Point): Point {
  const [offsetX, offsetY, offsetZ] = round.root.translation!
  const [qx, qy, qz, qw] = round.root.rotation!
  return transformPosition([x - offsetX, y - offsetY, z - offsetZ], { rotation: [-qx, -qy, -qz, qw] })
}

export function hasGlb(phase: GlbPhase, asset: Asset) {
  return !(asset === 'wall' && phase > 0) && !(asset === 'ramp' && phase === 2)
}

export function glbRoundSurfaces(round: GlbRound, phase: GlbPhase, templates: GlbTemplates) {
  return round.instances.filter(({ asset }) => hasGlb(phase, asset)).flatMap(({ asset, placement }) =>
    templates[asset].map((surface) => placeSurface(surface, [placement, round.root])))
}

export function wallFootprint(round: GlbRound) {
  return [round.wallX - wallHalfWidth, -wallHalfLength, round.wallX + wallHalfWidth, wallHalfLength] as const
}

// Model-space authoring geometry. The build writes these GLBs, then extracts the
// nav input from the actual files with the same extractor that creators copy.
export function buildingModelSurfaces(asset: Asset): Surface[] {
  function slab(x0: number, x1: number, z0: number, z1: number, y0 = 0, y1 = y0): Surface {
    return {
      vertices: [[x0, y0, z0], [x0, y1, z1], [x1, y1, z1], [x1, y0, z0]],
      triangles: [0, 1, 2, 0, 2, 3]
    }
  }
  switch (asset) {
    case 'ground': return [slab(-5.4, 5.4, -4.7, 1.75)]
    case 'ramp': return [slab(-.9, 1.4, 0, 3.2, 0, rampRise)]
    case 'deck': return [slab(-1.65, 1.65, 0, 2.2)]
    case 'shelf': return [slab(-1.45, 1.45, 0, 2.2)]
    case 'wall': {
      const top = slab(-wallHalfWidth, wallHalfWidth, -wallHalfLength, wallHalfLength, wallHeight)
      const bottom = top.vertices.map(([x, , z]): Point => [x, -.12, z])
      return [{
        vertices: [...top.vertices, ...bottom],
        triangles: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6,
          0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0]
      }]
    }
  }
}
