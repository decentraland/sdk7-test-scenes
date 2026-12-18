import { bakeNavcatMesh, createNavcatNavigatorFromMesh, NAVIGATION_BAKE } from '../navigation'
import { bakeDetourMesh } from '../navmesh/bake-detour'
import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import type { Backend, Navigation, Point, Surface } from '../navmesh/types'
import { rectDistance } from './clearance'
import { glbRoundSurfaces, inRound, inScene, wallFootprint,
  type GlbPhase, type GlbRound, type GlbTemplates } from './glb-round-layout'

const settings = { ...NAVIGATION_BAKE, cellSize: .1, cellHeight: .05 }
const snap: [number, number, number] = [.2, .15, .2]

export function createGlbRouteFollower(round: GlbRound, phase: GlbPhase, templates: GlbTemplates, points: readonly Point[]) {
  const follower = createGroundRouteFollower({ radius: settings.radius, height: settings.height },
    meshSurfaces(glbRoundSurfaces(round, phase, templates)))
  follower.assign(points[0], points)
  return follower
}

function openNavigation(backend: Backend, surfaces: readonly Surface[]): Navigation {
  if (backend === 'navcat') {
    const navigator = createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, settings), undefined, snap)
    return { ...navigator, dispose() {} }
  }
  const mesh = bakeDetourMesh(surfaces, settings)
  try {
    return createDetourNavigatorFromMesh(mesh, undefined, undefined, snap)
  } catch (error) {
    mesh.destroy()
    throw error
  }
}

function crossesShortcut(points: readonly Point[], wallX: number) {
  return points.slice(1).some(([x, , z], index) => {
    const [fromX, , fromZ] = points[index]
    if (fromX === x || (fromX - wallX) * (x - wallX) > 0) return false
    const crossingZ = fromZ + (z - fromZ) * (wallX - fromX) / (x - fromX)
    return Math.abs(crossingZ) <= .15
  })
}

/** Call initializeDetour() once before using the Detour backend. Each revision owns a fresh mesh. */
export function checkGlbRound(
  round: GlbRound, phase: GlbPhase, backend: Backend, templates: GlbTemplates, now = Date.now
) {
  const begin = now()
  const surfaces = glbRoundSurfaces(round, phase, templates)
  const navigator = openNavigation(backend, surfaces)
  const bakeReady = now()
  try {
    const route = (from: Point, to: Point) => navigator.route(inScene(round, from), inScene(round, to))
    const ground = route(round.groundStart, round.groundGoal)
    const upper = route(round.upperStart, round.upperGoal)
    const deck = route(round.deckStart, round.upperGoal)
    const shelf = route(round.shelfStart, round.shelfGoal)
    const isolated = route(round.groundStart, round.shelfGoal)
    const done = now()
    const groundLocal = ground.points.map((point) => inRound(round, point))
    const wall = wallFootprint(round)
    const laneCheck = phase === 0
      ? groundLocal.slice(1).every((point, index) => rectDistance(groundLocal[index], point, wall) >= settings.radius - .05)
      : crossesShortcut(groundLocal, round.wallX)
    const checks = {
      wall: ground.status === 'complete' && laneCheck,
      ramp: upper.status === (phase === 2 ? 'unreachable' : 'complete'),
      deck: deck.status === 'complete',
      shelf: shelf.status === 'complete' && isolated.status === 'unreachable',
    }
    return { ground, upper, checks, passed: Object.values(checks).every(Boolean),
      bakeMs: bakeReady - begin, queryMs: done - bakeReady, readyMs: done - begin }
  } finally {
    navigator.dispose()
  }
}
import { createGroundRouteFollower } from '../character-mover/ground-route'
import { meshSurfaces } from '../character-mover/surface-support'
