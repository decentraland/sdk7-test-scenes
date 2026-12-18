import { createCharacterMover, type StaticBox } from '../../character-mover/index'
import { hasSurfaceSupport, meshSurfaces } from '../../character-mover/surface-support'
import type { Point } from '../../navmesh/types'
import { rectDistance } from '../../procedural/clearance'
import { slabSurface } from '../../procedural/layout'
import { createRouteFollower, distance, type RouteGuard } from '../../procedural/routes'
import {
  BLOCKER, DELIVERY_PROFILES, DOOR, HELPER_START, LOWER_DROP, LOWER_SUPPORT, RAMP, START, SWITCH, UPPER_DROP, UPPER_SUPPORT,
  fitsCrossing, pathLength, routeEndsAt, type DeliveryMap, type DeliveryProfile, type Floor, type GroundRoute, type Place
} from './map'
import { createDeliveryPlanner, type Action, type Method } from './planning'

export const DELIVERY_CASES = [
  { id: 'routine', label: 'Deliver through helper door' },
  { id: 'helper-lost', label: 'Reroute, then lose helper' },
  { id: 'cancel-before', label: 'Cancel before crossing' },
  { id: 'cancel-crossing', label: 'Cancel during crossing' },
  { id: 'lower-drop', label: 'Use lower drop-off' },
  { id: 'wait', label: 'No route · safe wait' },
  { id: 'bulky', label: 'Wide crate · take ramp' },
  { id: 'partial-route', label: 'Partial route · safe wait' }
] as const
export type DeliveryCase = typeof DELIVERY_CASES[number]
export const deliveryProfileFor = (variant: DeliveryCase): DeliveryProfile => variant.id === 'bulky' ? 'bulky' : 'compact'
type WalkAction = '!approach' | '!walk-to-drop'
type Crossing = typeof DOOR
type Outcome = 'delivered' | 'cancelled' | 'waiting'
type Motor = ReturnType<typeof createRouteFollower>
const helperDispatchSeconds = .45
type Ticket = { actor: 'carrier'; serial: number; generation: number; revision: number; action: WalkAction; goal: Place }
type Reply = { ticket: Ticket; result: GroundRoute; due: number }
const sameTicket = (a: Ticket, b: Ticket) =>
  a.actor === b.actor && a.serial === b.serial && a.generation === b.generation && a.revision === b.revision &&
  a.action === b.action && a.goal.floor === b.goal.floor && distance(a.goal.point, b.goal.point) <= 1e-6
const crossesBlocker = (points: readonly Point[], radius: number) =>
  points.slice(1).some((point, i) => rectDistance(points[i], point, BLOCKER) < radius)
type State =
  | { tag: 'decide' }
  | { tag: 'movement'; state: 'await-route'; ticket: Ticket }
  | { tag: 'movement'; state: 'follow-route'; ticket: Ticket; motor: Motor }
  | { tag: 'transfer'; state: 'wait-for-helper'; portal: Crossing }
  | { tag: 'transfer'; state: 'cross'; portal: Crossing; motor: Motor }
  | { tag: 'recovery'; state: 'finish-crossing'; portal: Crossing; motor: Motor }
  | { tag: 'stop'; state: Outcome }

export type DeliveryTrace = {
  tick: number; seconds: number; event: string; reason: string; htn: Method; action: string;
  hfsm: string; revision: number; generation: number; floor: Floor; at: Point; deliveryGoal: Place;
  ticket?: Pick<Ticket, 'serial' | 'revision' | 'generation' | 'goal'>; route?: GroundRoute['status']; partialMetres?: number
}

function follow(from: Point, points: Point[], guard: RouteGuard) {
  const metres = pathLength(points)
  return createRouteFollower(from, { legs: [{ points, distance: metres }], distance: metres, portals: [] }, guard)
}

const supportSurfaces = meshSurfaces([...LOWER_SUPPORT, UPPER_SUPPORT, DOOR.support, RAMP.support].map(slabSurface))
const [blockX0, blockZ0, blockX1, blockZ1] = BLOCKER
const corridorBlocker: StaticBox = { min: [blockX0, 0, blockZ0], max: [blockX1, .9, blockZ1] }
const threshold = DOOR.support.z0
const doorLeft = DOOR.from.point[0] - DOOR.opening / 2
const doorRight = DOOR.from.point[0] + DOOR.opening / 2
const jambs: StaticBox[] = [
  { min: [DOOR.support.x0, 0, threshold - .07], max: [doorLeft, 1.34, threshold + .07] },
  { min: [doorRight, 0, threshold - .07], max: [DOOR.support.x1, 1.34, threshold + .07] }
]
const doorLeaf: StaticBox = { min: [doorLeft, 0, threshold - .07], max: [doorRight, 1.34, threshold + .07] }

function partialPrefix(result: Extract<GroundRoute, { status: 'complete' }>): GroundRoute {
  const start = result.points[0]
  const next = result.points.find((point) => distance(start, point) > 1e-6)
  const length = next && distance(start, next)
  if (!next || !length) throw new Error('The partial-route control needs a nonempty walkable prefix.')
  const metres = Math.min(.5, length / 2)
  const fraction = metres / length
  const end: Point = [
    start[0] + fraction * (next[0] - start[0]),
    start[1] + fraction * (next[1] - start[1]),
    start[2] + fraction * (next[2] - start[2])
  ]
  return { status: 'partial', reason: 'goal-not-reached', points: [start, end], metres }
}

export function createDeliveryRun(map: DeliveryMap, variant: DeliveryCase, now = () => Date.now()) {
  const planner = createDeliveryPlanner()
  const profile = deliveryProfileFor(variant)
  const radius = DELIVERY_PROFILES[profile]
  const carrierBody = { radius, height: .7 }
  const carrierSupport = createCharacterMover(carrierBody, supportSurfaces)
  const carrierSweep = createCharacterMover(carrierBody, jambs)
  const helperBody = { radius: DELIVERY_PROFILES.compact, height: .7 }
  const helperSupport = createCharacterMover(helperBody, supportSurfaces)
  const helperSweep = createCharacterMover(helperBody, jambs)
  let carrier = START, helper = HELPER_START
  let helperAvailable = variant.id !== 'wait' && variant.id !== 'lower-drop'
  const rampAvailable = helperAvailable
  const lowerAllowed = variant.id === 'lower-drop'
  let helperMotor: Motor | undefined
  let helperMovesAt = 0
  let held = false, blocked = false, claimed = false
  let method: Method = 'wait'
  let state: State = { tag: 'decide' }
  let stepNumber = 0, seconds = 0, generation = 0, revision = 0, serial = 0
  let delivered: Place | undefined
  let wrongFloorQueued = false, helperLoss = false
  let blockedAt: number | undefined, resumedAt: number | undefined
  const pending: Reply[] = []
  const trace: DeliveryTrace[] = []
  const metrics = { claims: 0, releases: 0, staleRejected: 0, wrongFloorRejected: 0, partialRejected: 0,
    routeRepairs: 0, methodChanges: 0, plans: 0, planMs: 0, queryMs: 0, queries: 0, movedMetres: 0 }

  const hfsm = () => state.tag === 'decide' ? state.tag : state.tag + '.' + state.state
  function log(event: string, reason: string, ticket?: Ticket, route?: GroundRoute['status'], partialMetres?: number) {
    trace.push({ tick: stepNumber, seconds, event, reason, htn: method, action: planner.current() ?? '',
      hfsm: hfsm(), revision, generation, floor: carrier.floor, at: carrier.point, deliveryGoal: destination(),
      ticket: ticket && { serial: ticket.serial, revision: ticket.revision, generation: ticket.generation, goal: ticket.goal },
      route, partialMetres })
  }
  const portal = () => method === 'helper-door' ? DOOR : RAMP
  const destination = () => method === 'lower-drop' ? LOWER_DROP : UPPER_DROP
  const motionGuard = (support: typeof carrierSupport, collision: typeof carrierSweep): RouteGuard => (from, to) => {
    collision.setMovingColliders([...(held ? [] : [doorLeaf]), ...(blocked ? [corridorBlocker] : [])])
    return hasSurfaceSupport(support, to, .28) &&
      !collision.cast(from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]])
  }
  const carrierGuard = motionGuard(carrierSupport, carrierSweep)
  const helperGuard = motionGuard(helperSupport, helperSweep)

  function query(from: Place, to: Place) {
    const before = now()
    const route = map.route(from, to, blocked)
    metrics.queryMs += now() - before
    metrics.queries++
    return route
  }

  function claim() {
    if (claimed || !helperAvailable || !fitsCrossing(profile, DOOR)) throw new Error('The helper cannot be reserved by this action.')
    const route = query(helper, SWITCH)
    if (route.status !== 'complete') throw new Error('The helper cannot reach the switch.')
    claimed = true
    metrics.claims++
    helperMotor = follow(helper.point, route.points, helperGuard)
    helperMovesAt = seconds + helperDispatchSeconds
    log('helper-claimed', 'helper-route-ready')
  }

  function release(reason: string) {
    if (!claimed) return
    claimed = held = false
    helperMotor = undefined
    metrics.releases++
    log('helper-released', reason)
  }

  function stop(outcome: Outcome, reason: string) {
    state = { tag: 'stop', state: outcome }
    release(reason)
    log('stop', reason)
    planner.cancel()
  }

  function newPlan(reason: string) {
    const upper = carrier.floor === 1 && query(carrier, UPPER_DROP).status === 'complete'
    const canDropBelow = lowerAllowed && carrier.floor === 0 && query(carrier, LOWER_DROP).status === 'complete'
    const onLowerDeck = carrier.floor === 0
    const doorUnavailableForProfile = onLowerDeck && helperAvailable && !fitsCrossing(profile, DOOR)
    const doorCost = onLowerDeck && helperAvailable && !doorUnavailableForProfile ? costThrough(DOOR, true) : undefined
    const rampCost = onLowerDeck && rampAvailable && fitsCrossing(profile, RAMP) ? costThrough(RAMP, false) : undefined
    const before = now()
    const next = planner.plan({ upper, canDropBelow, doorCost, rampCost })
    metrics.planMs += now() - before
    if (metrics.plans && next !== method) metrics.methodChanges++
    metrics.plans++
    generation++
    method = next
    state = { tag: 'decide' }
    log('plan', doorUnavailableForProfile ? 'carrier-too-wide-for-door' : reason)
    advancePlan()
  }

  function costThrough(pass: Crossing, withHelper: boolean) {
    const approach = query(carrier, pass.from), onward = query(pass.to, UPPER_DROP)
    if (approach.status !== 'complete' || onward.status !== 'complete') return
    let metresToEntry = approach.metres
    if (withHelper) {
      const helperApproach = query(helper, SWITCH)
      if (helperApproach.status !== 'complete') return
      metresToEntry = Math.max(metresToEntry, helperApproach.metres + helperDispatchSeconds * 3.5)
    }
    return (metresToEntry + pathLength(pass.waypoints) + onward.metres) / 3.5
  }

  function queueRoute(action: WalkAction, goal: Place, delay: number) {
    const ticket: Ticket = { actor: 'carrier', serial: ++serial, generation, revision, action, goal }
    const route = query(carrier, goal)
    // Feed the normal inbox a valid, nonzero prefix from the actual engine.
    const result = variant.id === 'partial-route' && action === '!approach' && route.status === 'complete'
      ? partialPrefix(route)
      : route
    pending.push({ ticket, result, due: seconds + delay })
    return ticket
  }

  function request(action: WalkAction, goal: Place, reason: string) {
    const ticket = queueRoute(action, goal, .14)
    state = { tag: 'movement', state: 'await-route', ticket }
    log('route-requested', reason, ticket)
    if (variant.id === 'routine' && goal.floor === 1 && !wrongFloorQueued) {
      wrongFloorQueued = true
      // Same ticket and XZ as the true goal, but the lower loading bay cannot satisfy an upper delivery.
      pending.push({ ticket, result: { status: 'complete', points: [carrier.point, LOWER_DROP.point], metres: 0 }, due: seconds + .04 })
    }
  }

  function accept({ ticket, result }: Reply) {
    if (state.tag !== 'movement' || state.state !== 'await-route' || !sameTicket(state.ticket, ticket) ||
        ticket.generation !== generation || ticket.revision !== revision || planner.current() !== ticket.action) {
      metrics.staleRejected++
      log('route-rejected', 'obsolete-request', ticket, result.status)
      return
    }
    if (result.status === 'unreachable') {
      log('route-unreachable', result.reason, ticket, result.status)
      stop('waiting', 'no-complete-route')
      return
    }
    if (result.status === 'partial') {
      metrics.partialRejected++
      log('route-rejected', result.reason, ticket, result.status, result.metres)
      stop('waiting', 'partial-route')
      return
    }
    if (carrier.floor !== ticket.goal.floor || !routeEndsAt(result.points, ticket.goal) ||
        !routeEndsAt(result.points.slice(0, 1), carrier) ||
        result.points.some((point) => Math.abs(point[1] - carrier.floor * 3) > .2)) {
      metrics.wrongFloorRejected++
      log('route-rejected', 'wrong-endpoint-or-floor', ticket, result.status)
      return
    }
    if (!carrier.floor && blocked && crossesBlocker(result.points, radius)) {
      throw new Error('The published route intersects the lower obstacle.')
    }
    state = { tag: 'movement', state: 'follow-route', motor: follow(carrier.point, result.points, carrierGuard), ticket }
    log('route-accepted', 'complete-on-current-floor', ticket, result.status)
  }

  function startCrossing(pass: Crossing) {
    if (!routeEndsAt([carrier.point], pass.from) || carrier.floor !== pass.from.floor) throw new Error('The transition starts on the wrong deck.')
    if (!fitsCrossing(profile, pass)) throw new Error('The carrier does not fit through this transition.')
    state = { tag: 'transfer', state: 'cross', portal: pass, motor: follow(carrier.point, pass.waypoints, carrierGuard) }
    log('crossing-committed', pass === DOOR ? 'helper-holds-door' : 'ramp-entry')
  }

  function advancePlan() {
    for (let guard = 0; guard < 8; guard++) {
      const action: Action | undefined = planner.current()
      switch (action) {
        case '!claim':
          claim()
          planner.complete()
          break
        case '!approach':
          request(action, portal().from, 'move-to-entry')
          return
        case '!cross':
          if (method === 'helper-door' && !held) {
            state = { tag: 'transfer', state: 'wait-for-helper', portal: DOOR }
            log('crossing-wait', 'helper-not-at-switch')
          } else startCrossing(portal())
          return
        case '!release':
          release('carrier-clear-of-door')
          planner.complete()
          break
        case '!walk-to-drop':
          request(action, destination(), 'move-to-drop-off')
          return
        case '!deliver': {
          const target = destination()
          if (carrier.floor !== target.floor || !routeEndsAt([carrier.point], target)) throw new Error('Delivery requires arrival on the target floor.')
          delivered = target
          stop('delivered', 'current-goal-reached')
          return
        }
        case '!wait':
          stop('waiting', 'no-available-delivery-method')
          return
        default:
          throw new Error('The delivery plan ended without a terminal action.')
      }
    }
    throw new Error('Too many consecutive delivery primitives.')
  }

  function replanCorridor(current: Extract<State, { tag: 'movement'; state: 'follow-route' }>) {
    const { action, goal } = current.ticket
    const obsolete = queueRoute(action, goal, .85)
    const queued = pending[pending.length - 1].result
    if (queued.status !== 'complete' || !crossesBlocker(queued.points, radius)) {
      throw new Error('The corridor edit must obstruct the previously viable route.')
    }
    log('route-queued', 'deliberately-delayed-old-snapshot', obsolete)
    blocked = true
    // Exercise the obsolete path against the same blocker the follower will see after this edit.
    if (queued.points.slice(1).every((point, index) => carrierGuard(queued.points[index], point, undefined))) {
      throw new Error('Box3D accepted the stale route after the corridor edit.')
    }
    blockedAt = seconds
    revision++
    metrics.routeRepairs++
    log('world-edit', 'corridor-blocked-same-goal')
    request(action, goal, 'repair-route-keep-htn-method')
  }

  function loseHelper() {
    helperAvailable = false
    helperLoss = true
    revision++
    release('helper-unavailable')
    newPlan('helper-unavailable')
  }

  function cancel(reason: string) {
    generation++
    if (state.tag === 'transfer' && state.state === 'cross') {
      state = { tag: 'recovery', state: 'finish-crossing', portal: state.portal, motor: state.motor }
      planner.cancel()
      log('cancel', 'commitment-retained-until-egress')
      return
    }
    stop('cancelled', reason)
  }

  function step(dt: number) {
    seconds += dt
    stepNumber++
    for (let i = 0; i < pending.length;) {
      if (pending[i].due <= seconds + 1e-8) accept(pending.splice(i, 1)[0])
      else i++
    }
    if (helperMotor && seconds >= helperMovesAt) {
      helperMotor.step(dt)
      helper = { floor: 0, point: helperMotor.position }
      if (helperMotor.complete) {
        helperMotor = undefined
        held = true
        log('helper-holding', 'switch-reached')
      }
    }
    const current = state
    if (current.tag === 'transfer' && current.state === 'wait-for-helper') {
      if (held) startCrossing(current.portal)
      return
    }
    if (current.tag !== 'recovery' && current.tag !== 'transfer' &&
        (current.tag !== 'movement' || current.state !== 'follow-route')) return
    if (current.tag === 'movement' && current.ticket.action === '!approach' && method === 'helper-door') {
      if (variant.id === 'helper-lost' && !blocked && metrics.movedMetres >= .3) {
        replanCorridor(current)
        return
      }
      if (variant.id === 'helper-lost' && resumedAt !== undefined && seconds - resumedAt >= .2 && !helperLoss) {
        loseHelper()
        return
      }
      if (variant.id === 'cancel-before' && metrics.movedMetres >= .3) {
        const late = queueRoute(current.ticket.action, current.ticket.goal, .35)
        log('route-queued', 'before-cancellation', late)
        cancel('before-entry')
        return
      }
    }
    if (current.tag === 'transfer' && variant.id === 'cancel-crossing' && carrier.point[1] > .25) {
      cancel('during-crossing')
      return
    }
    const before = carrier.point
    current.motor.step(dt)
    const after = current.motor.position
    const moved = distance(before, after)
    metrics.movedMetres += moved
    carrier = { floor: carrier.floor, point: after }
    if (current.tag === 'movement' && blockedAt !== undefined && resumedAt === undefined && moved > 0) {
      resumedAt = seconds
      log('motion-resumed', 'same-method-and-goal', current.ticket)
    }
    if (!current.motor.complete) return
    if (current.tag !== 'movement') {
      carrier = current.portal.to
      log('crossing-complete', current.portal === DOOR ? 'door-exit' : 'ramp-exit')
      if (current.tag === 'recovery') {
        stop('cancelled', 'safe-egress-complete')
        return
      }
    }
    planner.complete()
    advancePlan()
  }

  newPlan('new-delivery')
  return {
    step,
    trace,
    profile,
    get carrier() { return carrier },
    get helper() { return helper },
    get method() { return method },
    get hfsm() { return hfsm() },
    get doorOpen() { return held },
    get helperAvailable() { return helperAvailable },
    get corridorBlocked() { return blocked },
    get outcome() { return state.tag === 'stop' ? state.state : undefined },
    get delivered() { return delivered },
    get activeClaim() { return claimed },
    get done() { return state.tag === 'stop' && !pending.length },
    get metrics() {
      return { ...metrics, seconds, resumeSeconds: blockedAt !== undefined && resumedAt !== undefined ? resumedAt - blockedAt : null }
    },
    dispose() {
      pending.length = 0
      release('recipe-unmounted')
      planner.cancel()
    }
  }
}

export function verifyDeliveryRun(run: ReturnType<typeof createDeliveryRun>, variant: DeliveryCase) {
  if (!run.done || run.activeClaim || run.metrics.claims !== run.metrics.releases) {
    throw new Error('Delivery did not finish with balanced helper reservations.')
  }
  const expected = {
    routine: ['delivered', 'helper-door', 1, 0, 1],
    'helper-lost': ['delivered', 'ramp-bypass', 1, 1, 0],
    'cancel-before': ['cancelled', 'helper-door', 0, 1, 0],
    'cancel-crossing': ['cancelled', 'helper-door', 1, 0, 0],
    'lower-drop': ['delivered', 'lower-drop', 0, 0, 0],
    wait: ['waiting', 'wait', 0, 0, 0],
    bulky: ['delivered', 'ramp-bypass', 1, 0, 0],
    'partial-route': ['waiting', 'helper-door', 0, 0, 0]
  } as const
  const [outcome, method, floor, stale, wrongFloor] = expected[variant.id]
  if (run.outcome !== outcome || run.method !== method || run.carrier.floor !== floor ||
      run.metrics.staleRejected !== stale || run.metrics.wrongFloorRejected !== wrongFloor) {
    throw new Error('Unexpected terminal state for ' + variant.id + '.')
  }
  if (variant.id === 'helper-lost' && (run.metrics.routeRepairs !== 1 || run.metrics.methodChanges !== 1 || run.metrics.resumeSeconds === null)) {
    throw new Error('The corridor and helper edits did not cause distinct reactions.')
  }
  if (variant.id === 'bulky' && (run.metrics.claims !== 0 ||
      !run.trace.some(({ event, reason }) => event === 'plan' && reason === 'carrier-too-wide-for-door'))) {
    throw new Error('The wide carrier must choose the ramp without claiming the door.')
  }
  if (variant.id === 'partial-route' && (run.metrics.partialRejected !== 1 || run.metrics.movedMetres !== 0 ||
      run.metrics.claims !== 1 || run.delivered ||
      !run.trace.some(({ route, partialMetres }) => route === 'partial' && (partialMetres ?? 0) > 0))) {
    throw new Error('A nonempty partial reply must be refused before movement, with the helper released.')
  }
}
