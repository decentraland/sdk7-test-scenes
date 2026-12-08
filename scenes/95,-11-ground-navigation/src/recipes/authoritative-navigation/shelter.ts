import type { Navigator, Point } from '../../navmesh/types'
import { door, tickSeconds } from './demo'
import { canSweep, followRoute, horizontalDistance, requestRoute, type Blockout, type Box } from './movement'
import { createRepairQueue, type RepairJob } from './repair-queue'

export const shelterStarts: readonly Point[] = [[6.4, 0, 5.7], [7.4, 0, 5.7]]
export const shelters: readonly { id: string; point: Point }[] = [
  { id: 'beyond-gate', point: [7.5, 0, 8.5] }, { id: 'upper', point: [6.8, 2.4, 5.9] },
  { id: 'west', point: [3.6, 0, 5.7] }, { id: 'east', point: [12.4, 0, 5.7] },
  { id: 'rear', point: [2.5, 0, 2.1] }
]
export const shelterObserver: Point = [7.5, 1.4, 12.5]
export const shelterScreen: Box = { min: [0, 0, 9.6], max: [15, 3, 9.8] }
type Shelter = typeof shelters[number]

// The authored opaque panel spans the sight lines from the observer to the candidates.
function occluded([x, y, z]: Point) {
  const [ox, oy, oz] = shelterObserver
  const t = (shelterScreen.max[2] - oz) / (z - oz)
  const hitX = ox + (x - ox) * t
  const hitY = oy + (y + 1.4 - oy) * t
  return t > 0 && t < 1 && hitX >= shelterScreen.min[0] && hitX <= shelterScreen.max[0] &&
    hitY >= shelterScreen.min[1] && hitY <= shelterScreen.max[1]
}

function closes(shelter: Shelter): Box {
  const [x, y, z] = shelter.point
  return { min: [x - .35, y, z - .35], max: [x + .35, y + 2, z + .35] }
}

function order(position: Point) {
  return [...shelters].sort((a, b) => horizontalDistance(a.point, position) - horizontalDistance(b.point, position))
}

type Claim = { shelter: Shelter; follower: ReturnType<typeof followRoute> }
type Pending = { job: RepairJob<Point[] | undefined>; shelter: Shelter; revision: number; tick: number }
type Actor = { position: Point; attempted: Set<string>; pending?: Pending; claim?: Claim; arrived: boolean }
type ShelterEvent = {
  tick: number; actor?: number; slot: string; kind: 'wrong-floor' | 'unreachable' | 'claim' |
    'closed' | 'revoke' | 'stale' | 'arrived'
  rejectedComplete?: boolean
}

export function runShelterRecipe(navigation: Navigator, layout: Blockout, now?: () => number) {
  const initial = [...layout.boxes, door, shelterScreen]
  let obstacles = initial
  const queue = createRepairQueue({ maxPerTick: 1 }, now)
  const claims = new Map<string, Claim>()
  const actors: Actor[] = shelterStarts.map((position) => ({ position, attempted: new Set(), arrived: false }))
  const events: ShelterEvent[] = []
  const frames: { positions: Point[]; reserved: string[]; closed?: Box }[] = []
  let revision = 0, queries = 0, longestWait = 0, peakPending = 0
  let closed: Box | undefined
  let closedAt = Infinity
  let tick = 0

  function release(actor: Actor) {
    const claim = actor.claim
    if (claim && claims.get(claim.shelter.id) === claim) claims.delete(claim.shelter.id)
    actor.claim = undefined
  }

  function advance(actor: Actor, index: number) {
    if (actor.arrived) return
    if (actor.claim) {
      const { shelter, follower } = actor.claim
      if (canSweep(layout, obstacles, shelter.point, shelter.point)) {
        const step = follower.advance(tickSeconds, obstacles)
        actor.position = step.position
        if (step.result.status === 'moving') return
        if (step.result.status === 'arrived') {
          actor.arrived = true
          events.push({ kind: 'arrived', tick, actor: index, slot: shelter.id })
          return
        }
      }
      events.push({ kind: 'revoke', tick, actor: index, slot: shelter.id })
      release(actor)
    }

    if (actor.pending) {
      const { job, revision: requested, shelter, tick: queued } = actor.pending
      const result = job.read()
      if (result.status === 'pending') return
      actor.pending = undefined
      longestWait = Math.max(longestWait, tick - queued)
      if (requested !== revision) events.push({
        kind: 'stale', tick, actor: index, slot: shelter.id, rejectedComplete: result.status === 'ready' && !!result.value
      })
      else if (result.status === 'ready' && result.value && !claims.has(shelter.id)) {
        const claim = { shelter, follower: followRoute(layout, result.value, actor.position) }
        actor.claim = claim
        claims.set(shelter.id, claim)
        events.push({ kind: 'claim', tick, actor: index, slot: shelter.id })
        return
      } else if (result.status === 'ready' && !result.value) {
        events.push({ kind: 'unreachable', tick, actor: index, slot: shelter.id })
      }
    }

    for (const shelter of order(actor.position)) {
      if (actor.attempted.has(shelter.id) || claims.has(shelter.id)) continue
      actor.attempted.add(shelter.id)
      if (shelter.point[1] !== layout.floor.y) {
        events.push({ kind: 'wrong-floor', tick, actor: index, slot: shelter.id })
        continue
      }
      if (!occluded(shelter.point) || !canSweep(layout, obstacles, shelter.point, shelter.point)) continue
      const from = actor.position
      const job = queue.enqueue(() => {
        queries++
        const route = requestRoute(navigation, layout.floor, from, shelter.point)
        if ('status' in route || !route.points.every((point, i) => canSweep(layout, obstacles, route.points[i - 1] ?? from, point))) return
        const end = route.points[route.points.length - 1]
        if (!canSweep(layout, obstacles, end, shelter.point)) return
        return [...route.points, shelter.point]
      })
      if (job) actor.pending = { job, shelter, revision, tick }
      return
    }
  }

  for (; tick < 140 && !actors.every((actor) => actor.arrived); tick++) {
    const approaching = actors.find((actor) => actor.claim && !actor.arrived)?.claim
    if (!closed && approaching && actors.some(({ pending }) => {
      const result = pending?.job.read()
      return result?.status === 'ready' && !!result.value
    })) {
      closed = closes(approaching.shelter)
      closedAt = tick
      obstacles = [...initial, closed]
      revision++
      for (const actor of actors) actor.attempted.clear()
      events.push({ kind: 'closed', tick, slot: approaching.shelter.id })
    }
    actors.forEach(advance)
    peakPending = Math.max(peakPending, queue.pending)
    if (queue.pending) queue.drain()
    frames.push({ positions: actors.map(({ position }) => position), reserved: [...claims.keys()], closed })
  }

  // Nearest hidden goal, with the same body checks at runtime.
  const nearest = shelterStarts.map((from) => {
    const positions = [from]
    const goal = order(from).find(({ point }) => point[1] === layout.floor.y && occluded(point) &&
      canSweep(layout, initial, point, point))
    if (!goal) return { slot: 'none', result: 'blocked', positions }
    const plan = requestRoute(navigation, layout.floor, from, goal.point)
    if ('status' in plan) return { slot: goal.id, result: 'blocked', positions }
    const follower = followRoute(layout, plan.points, from)
    for (let i = 0; i < 140; i++) {
      const step = follower.advance(tickSeconds, i >= closedAt ? obstacles : initial)
      positions.push(step.position)
      if (step.result.status !== 'moving') return { slot: goal.id, result: step.result.status, positions }
    }
    return { slot: goal.id, result: 'timeout', positions }
  })

  return {
    events, frames, nearest, ticks: tick, queries, longestWait, peakPending,
    arrived: actors.flatMap(({ arrived, claim }, actor) => arrived && claim ? [{ actor, slot: claim.shelter.id, position: claim.shelter.point }] : [])
  }
}
