import { createCharacterMover } from '../character-mover/index'
import { hasSurfaceSupport, meshSurfaces } from '../character-mover/surface-support'
import type { Point, Route } from '../navmesh/types'
import {
  COUPLED_ACTORS, COUPLED_FLOORS, COUPLED_STATES, coupledFloor, coupledSurfaces, isCoupledStepSafe, judgeCoupledRoute, openCoupledTopology
} from './coupled-topology'

type Nav = Awaited<ReturnType<typeof openCoupledTopology>>
type Job = ReturnType<Nav['request']>[number]
type Actor = typeof COUPLED_ACTORS[number] & { position: Point; route: Route; next: number }
const initialCrossings = ['near', 'bypass', 'bypass'] as const
const revisedCrossings = ['bypass', 'shifted', 'bypass'] as const

export function createCoupledRun(nav: Nav, reverse = false) {
  let step = 0
  let world = COUPLED_STATES[0]
  function supportFor(topology: typeof world) {
    return COUPLED_FLOORS.map(floor => createCharacterMover({ radius: .3, height: 1.6 },
      meshSurfaces(coupledSurfaces(floor, topology[floor]))))
  }
  let support = supportFor(world)
  let held = false
  let staleRejected = 0
  let first: Job[] = []
  let newest: Job[] = []
  const actors: Actor[] = COUPLED_ACTORS.map((actor) => ({
    ...actor, position: actor.from, route: nav.route(actor.floor, actor.from, actor.goal), next: 0
  }))
  let lastStarts = COUPLED_ACTORS.map(({ from }) => from)
  let crossing: Array<NonNullable<ReturnType<typeof judgeCoupledRoute>['crossing']>> = actors.map((actor, i) => {
    const proof = judgeCoupledRoute(actor.route, world, actor.floor, actor.from, actor.goal)
    if (!proof.safe || proof.crossing !== initialCrossings[i]) throw new Error('Unexpected starting route.')
    return proof.crossing
  })
  if (nav.route(0, actors[0].from, actors[1].goal).status !== 'unreachable') {
    throw new Error('The lower planner reached the same XZ on the wrong floor.')
  }

  function walkActor(actor: Actor, dt: number) {
    let remaining = dt * 3.5
    while (actor.next < actor.route.points.length && remaining > 0) {
      const p = actor.position
      const q = actor.route.points[actor.next]
      const distance = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])
      const fraction = distance > remaining ? remaining / distance : 1
      const candidate: Point = [p[0] + (q[0] - p[0]) * fraction, p[1] + (q[1] - p[1]) * fraction, p[2] + (q[2] - p[2]) * fraction]
      if (!hasSurfaceSupport(support[actor.floor], candidate, .26) || !isCoupledStepSafe(world, actor.floor, p, candidate)) return false
      actor.position = candidate
      remaining -= Math.min(remaining, distance)
      if (fraction === 1) actor.next++
    }
    return true
  }

  function walk(dt: number) {
    if (!walkActor(actors[2], dt)) throw new Error('The unaffected upper route became unsafe.')
    if (step === 0 || step === 6) {
      if (!walkActor(actors[0], dt)) throw new Error('The lower controller attempted unsafe movement.')
    }
    if (step === 6 && !walkActor(actors[1], dt)) throw new Error('The upper controller attempted unsafe movement.')
  }

  function nextCompletion() {
    if (step === 1) return first[1]
    if (step === 3) return first[0]
    if (step === 4) return newest[reverse ? 0 : 1]
    if (step === 5) return newest[reverse ? 1 : 0]
  }

  function advance() {
    if (step >= 6) return
    const completed = nextCompletion()
    const outcome = completed && nav.finish(completed)
    if (step === 0) {
      world = COUPLED_STATES[1]
      support = supportFor(world)
      first = nav.request(world)
      // Try the old bridge route with a long movement tick after its removal.
      held = !walkActor(actors[0], .6)
      if (!held) throw new Error('The old lower route was accepted after the support disappeared.')
    } else if (step === 1) {
      if (outcome !== 'staged') throw new Error('First revision was published with only one floor.')
    } else if (step === 2) {
      world = COUPLED_STATES[2]
      support = supportFor(world)
      newest = nav.request(world)
    } else if (step === 3) {
      if (outcome !== 'stale') throw new Error('A result from the superseded revision was accepted.')
      staleRejected++
    } else if (step === 4) {
      if (outcome !== 'staged') throw new Error('New revision was published with only one floor.')
    } else {
      if (outcome !== 'published') throw new Error('The complete batch did not publish.')
      lastStarts = actors.map(({ position }) => position)
      crossing = actors.map((actor, i) => {
        // The witness keeps following the same unaffected bypass even if it is mid-bridge.
        const start = i === 2 ? actor.from : actor.position
        const route = nav.route(actor.floor, start, actor.goal)
        const proof = judgeCoupledRoute(route, world, actor.floor, start, actor.goal)
        if (!proof.safe || proof.crossing !== revisedCrossings[i]) {
          throw new Error(`Unexpected route for actor ${i + 1}: ${proof.crossing ?? route.status}, safe=${proof.safe}.`)
        }
        if (i !== 2) {
          actor.route = route
          actor.next = 0
        }
        return proof.crossing
      })
    }
    step++
    if (nav.published !== (step === 6 ? 2 : 0)) throw new Error('Observed a partially published revision.')
  }

  function checkFullBake() {
    if (step !== 0 && step !== 6) throw new Error('Wait for the committed snapshot before checking the full bake.')
    const full = nav.fullBake(world)
    try {
      if (full.route(actors[0].from, actors[1].goal).status !== 'unreachable') {
        throw new Error('A full bake connected the two stacked floors.')
      }
      for (const floor of COUPLED_FLOORS) {
        const { y } = coupledFloor(floor, world[floor])
        for (const [connector, z] of [['near', 4.2], ['shifted', 6.8]] as const) {
          const a: Point = [6.2, y, z], b: Point = [9.8, y, z]
          const status = world[floor] === connector ? 'complete' : 'unreachable'
          for (const [from, to] of [[a, b], [b, a]]) {
            if (nav.route(floor, from, to).status !== status || full.route(from, to).status !== status) {
              throw new Error('Unexpected reachability inside a bridge on floor ' + floor)
            }
          }
        }
      }
      return actors.map(({ floor, goal, from }, i) => {
        const start = i === 2 ? from : lastStarts[i]
        const result = judgeCoupledRoute(full.route(start, goal), world, floor, start, goal)
        if (!result.safe || result.crossing !== crossing[i]) throw new Error('Local and full bakes disagree.')
        return result.crossing
      })
    } finally {
      full.dispose()
    }
  }

  return {
    actors, advance, walk, checkFullBake, nextCompletion,
    get world() { return world },
    get phase() { return step },
    get revision() { return nav.published },
    get arrivals() { return actors.filter(({ next, route }) => next === route.points.length).length },
    get crossings() { return crossing },
    get held() { return held },
    get staleRejected() { return staleRejected }
  }
}
