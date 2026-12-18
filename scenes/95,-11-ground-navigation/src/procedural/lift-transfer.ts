import { createDetourNavigatorFromMesh } from '../navmesh/detour-query'
import { initializeDetour } from '../navmesh/detour-runtime'
import { NAVIGATION_BAKE } from '../navmesh/geometry'
import type { Backend, Navigation, Navigator, Point } from '../navmesh/types'
import { bakeNavcatMesh, createNavcatNavigatorFromMesh } from '../navigation'
import { bakeDetourMesh } from '../navmesh/bake-detour'
import { slabSurface, type Slab } from './layout'
import { distance } from './routes'
import {
  BLOCKED_LANDING, BLOCKER, CABINS, LANDING, LANDING_ENTRY, LANDING_EXIT, LIFT_SCHEDULE, LIFT_TICK_SECONDS,
  LOBBY, LOBBY_DOOR, RAMP, RAMP_ANCHORS, RIDERS, UPPER_DOOR, UPPER_LOBBY, liftCabinPoint, liftHeightAt, type LiftMode
} from './lift-transfer-layout'
import { planLiftTransfer, type Reservation, type Resource, type TransferPlan } from './lift-transfer-schedule'

const radius = .25
const walkingMetresPerTick = 2.4 * LIFT_TICK_SECONDS
const settings = { ...NAVIGATION_BAKE, radius: .3, cellSize: .1, cellHeight: .05, maxSimplificationError: .35 }

type Phase = 'lobby' | 'board A' | 'ride A' | 'exit A' | 'transfer' | 'wait on landing' |
  'board B' | 'ride B' | 'exit B' | 'upper lobby' | 'ramp' | 'at goal' | 'safe stop'
type Step = { from: number; until: number; phase: Phase; position(at: number): Point }
type Rider = {
  steps: Step[]
  from: Point
  goal: Point
  outcome: 'transfer' | 'ramp' | 'safe stop'
  arrival?: number
  waitTicks: number
  plan?: TransferPlan
}

function groundPath(nav: Navigator, from: Point, to: Point) {
  const route = nav.route(from, to)
  const matchesAnchor = ([x, y, z]: Point, [ax, ay, az]: Point) =>
    Math.hypot(x - ax, z - az) <= .18 && Math.abs(y - ay) <= .3
  if (route.status !== 'complete' || route.points.length < 2 ||
      !matchesAnchor(from, route.points[0]) || !matchesAnchor(to, route.points[route.points.length - 1])) {
    throw new Error('No supported ground route from ' + from.join(', ') + ' to ' + to.join(', ') +
      ' (' + route.status + ': ' + JSON.stringify(route.points) + ').')
  }
  return [from, ...route.points.slice(1, -1), to]
}

function cumulativeDistance(points: readonly Point[]) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + distance(points[i - 1], points[i]))
  return lengths
}

function walkingTicks(points: readonly Point[]) {
  const lengths = cumulativeDistance(points)
  return Math.ceil(lengths[lengths.length - 1] / walkingMetresPerTick)
}

function walk(phase: Phase, from: number, until: number, points: readonly Point[]): Step {
  const lengths = cumulativeDistance(points)
  return {
    phase, from, until,
    position(at) {
      const covered = lengths[lengths.length - 1] * (at - from) / (until - from)
      for (let i = 1; i < lengths.length; i++) {
        if (covered >= lengths[i]) continue
        const ratio = (covered - lengths[i - 1]) / (lengths[i] - lengths[i - 1])
        const [x, y, z] = points[i - 1]
        const [tx, ty, tz] = points[i]
        return [x + ratio * (tx - x), y + ratio * (ty - y), z + ratio * (tz - z)]
      }
      return points[points.length - 1]
    }
  }
}

function transferSteps(
  plan: TransferPlan, approach: readonly Point[], across: readonly Point[], finish: readonly Point[]
): Step[] {
  const { first: a, second: b, arrival } = plan
  const doors = LIFT_SCHEDULE.doors
  const landingReached = a.trip.arrive + doors
  const otherDoorReached = landingReached + walkingTicks(across)
  return [
    walk('lobby', a.board - walkingTicks(approach), a.board, approach),
    walk('board A', a.board, a.board + doors, [LOBBY_DOOR, liftCabinPoint(0, 0)]),
    { phase: 'ride A', from: a.board + doors, until: a.trip.arrive, position: (at) => liftCabinPoint(0, liftHeightAt(0, at)) },
    walk('exit A', a.trip.arrive, landingReached, [liftCabinPoint(0, 3), LANDING_ENTRY]),
    walk('transfer', landingReached, otherDoorReached, across),
    { phase: 'wait on landing', from: otherDoorReached, until: b.board, position: () => LANDING_EXIT },
    walk('board B', b.board, b.board + doors, [LANDING_EXIT, liftCabinPoint(1, 3)]),
    { phase: 'ride B', from: b.board + doors, until: b.trip.arrive, position: (at) => liftCabinPoint(1, liftHeightAt(1, at)) },
    walk('exit B', b.trip.arrive, b.trip.arrive + doors, [liftCabinPoint(1, 6), UPPER_DOOR]),
    walk('upper lobby', b.trip.arrive + doors, arrival, finish)
  ]
}

export function liftSurfaces(mode: LiftMode) {
  return [LOBBY, LANDING, UPPER_LOBBY, ...(mode === 'Blocked · ramp' ? RAMP : [])]
}

function bakeNavigation(backend: Backend, slabs: readonly Slab[]): Navigation {
  const surfaces = slabs.map(slabSurface)
  if (backend === 'navcat') return {
    ...createNavcatNavigatorFromMesh(bakeNavcatMesh(surfaces, settings)), dispose() {}
  }
  const mesh = bakeDetourMesh(surfaces, settings)
  try {
    return createDetourNavigatorFromMesh(mesh)
  } catch (error) {
    mesh.destroy()
    throw error
  }
}

function riderAt(rider: Rider, tick: number): { phase: Phase; point: Point } {
  const stage = rider.steps.find(({ from, until }) => from <= tick && tick < until)
  if (stage) return { phase: stage.phase, point: stage.position(tick) }
  return rider.arrival !== undefined && tick >= rider.arrival
    ? { phase: 'at goal', point: rider.goal }
    : { phase: rider.outcome === 'safe stop' ? 'safe stop' : 'lobby', point: rider.from }
}

function supports(slab: Slab, x: number, y: number, z: number) {
  return x >= slab.x0 - 1e-6 && x <= slab.x1 + 1e-6 && z >= slab.z0 - 1e-6 && z <= slab.z1 + 1e-6 &&
    Math.abs(y - (slab.y0 + (slab.y1 - slab.y0) * (z - slab.z0) / (slab.z1 - slab.z0))) <= .21
}

const footprint = [[0, 0], ...Array.from({ length: 12 }, (_, i) => {
  const angle = i * Math.PI / 6
  return [radius * Math.cos(angle), radius * Math.sin(angle)]
})]

function cabinBox({ x0, x1, z0, z1 }: Slab, height: number, id: number): StaticBox & { id: number } {
  return { id, min: [x0, height - .12, z0], max: [x1, height, z1] }
}

export async function openLiftRun(backend: Backend, mode: LiftMode, now = () => Date.now()) {
  if (backend === 'detour') await initializeDetour()
  const base = liftSurfaces(mode)
  const beforeBake = now()
  // Lift cabs are runtime supports. Including them in the bake would create a static route.
  const nav = bakeNavigation(backend, base)
  const bakeMs = now() - beforeBake
  const beforePlan = now()
  const reserved: Reservation[] = mode === 'Transfer and queue' ? [] : [BLOCKED_LANDING]
  const riders: Rider[] = []
  const decisions = []
  try {
    const across = groundPath(nav, LANDING_ENTRY, LANDING_EXIT)
    const acrossTicks = walkingTicks(across)
    for (const { from, goal } of RIDERS.slice(0, mode === 'Transfer and queue' ? 2 : 1)) {
      const approach = groundPath(nav, from, LOBBY_DOOR)
      const finish = groundPath(nav, UPPER_DOOR, goal)
      const walking = { ready: walkingTicks(approach), across: acrossTicks, finish: walkingTicks(finish) }
      const plan = planLiftTransfer(LIFT_SCHEDULE, walking, reserved)
      decisions.push({ walking, occupied: [...reserved], arrival: plan?.arrival })
      if (plan) {
        reserved.push(...plan.reservations)
        riders.push({
          from, goal, steps: transferSteps(plan, approach, across, finish), outcome: 'transfer', plan,
          arrival: plan.arrival, waitTicks: plan.second.board - plan.first.trip.arrive - LIFT_SCHEDULE.doors - acrossTicks
        })
      } else if (mode === 'Blocked · ramp') {
        const stops = [...RAMP_ANCHORS, goal]
        const grade = RAMP[1]
        const ramp: Point[] = [from, ...stops.flatMap((to, i) =>
          groundPath(nav, i === 0 ? from : stops[i - 1], to).slice(1).map(([x, , z]): Point => {
            const fraction = Math.max(0, Math.min(1, (z - grade.z0) / (grade.z1 - grade.z0)))
            return [x, grade.y0 + fraction * (grade.y1 - grade.y0), z]
          })
        )]
        const arrival = walkingTicks(ramp)
        riders.push({ from, goal, steps: [walk('ramp', 0, arrival, ramp)], outcome: 'ramp', arrival, waitTicks: 0 })
      } else riders.push({ from, goal, steps: [], outcome: 'safe stop', waitTicks: 0 })
    }
  } finally {
    nav.dispose()
  }
  const expected = mode === 'Transfer and queue' ? 'transfer' : mode === 'Blocked · ramp' ? 'ramp' : 'safe stop'
  if (riders.some(({ outcome }) => outcome !== expected)) {
    throw new Error('Expected ' + expected + ' for every rider in ' + mode + '.')
  }
  const planMs = now() - beforePlan
  const mover = createCharacterMover({ radius, height: 1.6 }, meshSurfaces(base.map(slabSurface)))

  function frame(tick: number) {
    const heights = [liftHeightAt(0, tick), liftHeightAt(1, tick)] as const
    const cabins = CABINS.map((slab, i) => ({ ...slab, y0: heights[i], y1: heights[i] }))
    const supportsAtTick = [...base, ...cabins]
    const actors = riders.map((rider) => {
      const current = riderAt(rider, tick)
      if (current.phase !== 'ride A' && current.phase !== 'ride B') return current
      const index = current.phase === 'ride A' ? 0 : 1
      const trip = index === 0 ? rider.plan!.first : rider.plan!.second
      const previousY = liftHeightAt(index, Math.max(trip.board + LIFT_SCHEDULE.doors, tick - 1))
      const snapshots = CABINS.map((slab, i) => cabinBox(slab, i === index ? previousY : heights[i], i))
      mover.setMovingColliders(snapshots)
      const [x, y, z] = current.point
      const carried = carryPlatformRider(mover, { feet: [x, previousY, z], movingColliders: snapshots },
        index, { center: [x, y - .06, z] })
      if (carried.status !== 'carried') throw new Error('Box3D could not carry the rider in ' + current.phase + '.')
      return { ...current, point: carried.feet }
    })
    mover.setMovingColliders(cabins.map((slab, i) => cabinBox(slab, heights[i], i)))
    const present = mode === 'Transfer and queue' ? actors.map(({ point }) => point) : [...actors.map(({ point }) => point), BLOCKER]
    for (const [x, y, z] of present) {
      if (!hasSurfaceSupport(mover, [x, y, z], .28) ||
          footprint.some(([dx, dz]) => !supportsAtTick.some((slab) => supports(slab, x + dx, y, z + dz)))) {
        throw new Error(mode + ': NPC footprint left support at tick ' + tick + ' at ' +
          [x, y, z].map((coordinate) => coordinate.toFixed(2)).join(', ') + '.')
      }
    }
    const resourceFor = ([x, y, z]: Point): Resource | undefined => {
      if (supports(cabins[0], x, y, z)) return 'lift A'
      if (supports(cabins[1], x, y, z)) return 'lift B'
      if (supports(LANDING, x, y, z)) return 'landing'
    }
    const resources = present.map(resourceFor)
    for (const resource of ['lift A', 'landing', 'lift B'] as const) {
      if (resources.filter((place) => place === resource).length > 1 ||
          reserved.filter((slot) => slot.resource === resource && tick >= slot.from && tick < slot.until).length > 1) {
        throw new Error('Capacity exceeded at ' + resource + ' at tick ' + tick + '.')
      }
    }
    for (const [i, { point }] of actors.entries()) {
      const place = resourceFor(point)
      if (place && !riders[i].plan?.reservations.some((slot) => slot.resource === place && tick >= slot.from && tick < slot.until)) {
        throw new Error('NPC entered ' + place + ' outside its reservation at tick ' + tick + '.')
      }
    }
    if (present.length === 2 && distance(present[0], present[1]) < 2 * radius) {
      throw new Error('NPC footprints overlap at tick ' + tick + '.')
    }
    return { actors, heights }
  }
  const firstTripsFinish = Math.max(LIFT_SCHEDULE.first[0].arrive, LIFT_SCHEDULE.second[0].arrive) + LIFT_SCHEDULE.doors
  const endTick = Math.max(firstTripsFinish, ...riders.map(({ arrival }) => arrival ?? 0))
  return { frame, endTick, riders, decisions, reserved, bakeMs, planMs }
}
import { createCharacterMover, type StaticBox } from '../character-mover/index'
import { carryPlatformRider } from '../character-mover/platform-carry'
import { hasSurfaceSupport, meshSurfaces } from '../character-mover/surface-support'
