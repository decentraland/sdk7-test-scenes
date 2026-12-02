import type { Navigator, Point } from '../../navmesh/types'
import { canSweep, followRoute, horizontalDistance, requestRoute, type AcceptMove, type Blockout, type BlockReason,
  type Box, type MoveResult } from './movement'
import type { RepairJob, RepairQueue } from './repair-queue'

export type RepairMode = 'grid' | 'vector'
export type RepairMethod = 'direct' | RepairMode
type RepairInputs = [layout: Blockout, obstacles: readonly Box[], from: Point, goal: Point]
export type RepairPlanner = (...inputs: RepairInputs) => { method: RepairMethod; points: Point[] } | undefined

const noProgressSeconds = .5
const progressDistance = .03
const rejoinDistance = 5

type ProgressWatchdog = { anchor: Point; stillFor: number }

export function observeProgress(watchdog: ProgressWatchdog, position: Point, dt: number): boolean {
  if (horizontalDistance(watchdog.anchor, position) >= progressDistance) {
    watchdog.anchor = position
    watchdog.stillFor = 0
    return false
  }
  watchdog.stillFor += dt
  return watchdog.stillFor >= noProgressSeconds - 1e-9
}

export function createRepairPlanner(mode: RepairMode, search: (...inputs: RepairInputs) => Point[] | undefined): RepairPlanner {
  return (layout, obstacles, from, goal) => {
    if (canSweep(layout, obstacles, from, goal)) return { method: 'direct', points: [goal] }
    const points = search(layout, obstacles, from, goal)
    if (points) return { method: mode, points }
  }
}

export function createMoveAction(navigation: Navigator, layout: Blockout, start: Point, goal: Point,
  repair: RepairPlanner | null, queue: RepairQueue) {
  let position = start
  let liveObstacles: readonly Box[] = []
  const watchdog = { anchor: start, stillFor: 0 }
  let triedRepair = false
  let follower: ReturnType<typeof followRoute> | undefined
  let waiting: { job: RepairJob<ReturnType<RepairPlanner>>; reason: BlockReason; target: Point; suffix: Point[] } | undefined
  let terminal: Exclude<MoveResult, { status: 'moving' }> | undefined

  function blocked(reason: BlockReason): ActionStep {
    terminal = { status: 'blocked', reason }
    return { position, result: terminal }
  }

  function recover(reason: BlockReason): ActionStep {
    if (repair && !triedRepair && reason !== 'goal-floor') {
      triedRepair = true
      const { target, suffix } = repairTarget(position, [goal[0], layout.floor.y, goal[2]], follower?.remaining() ?? [])
      const from = position
      const job = queue.enqueue(() => repair(layout, liveObstacles, from, target))
      if (!job) return blocked('repair-queue-full')
      waiting = { job, reason, target, suffix }
      return { position, result: { status: 'waiting-repair' }, repairQueued: reason }
    }
    return blocked(reason)
  }

  return {
    cancel() {
      waiting?.job.cancel()
      waiting = undefined
      if (!terminal) blocked('cancelled')
    },
    advance(dt: number, obstacles: readonly Box[], acceptMove?: AcceptMove): ActionStep {
      if (terminal) return { position, result: terminal }
      liveObstacles = obstacles
      if (waiting) {
        const { job, reason, target, suffix } = waiting
        const state = job.read()
        if (state.status === 'pending') return { position, result: { status: 'waiting-repair' } }
        waiting = undefined
        if (state.status === 'expired') return blocked('repair-timeout')
        if (state.status === 'failed') return blocked('repair-error')
        if (state.status !== 'ready') return blocked('cancelled')
        const route = state.value
        const end = route?.points[route.points.length - 1]
        if (!route || !end?.every((axis, index) => axis === target[index])) return blocked(reason)
        follower = followRoute(layout, [...route.points, ...suffix], position)
        watchdog.anchor = position
        watchdog.stillFor = 0
        return { position, result: { status: 'moving' }, repair: { method: route.method, reason } }
      }
      if (!follower) {
        const route = requestRoute(navigation, layout.floor, position, goal)
        if ('status' in route) return recover(route.reason)
        follower = followRoute(layout, route.points, position)
      }
      const step = follower.advance(dt, obstacles, acceptMove)
      position = step.position
      if (step.result.status === 'blocked') return recover(step.result.reason)
      if (step.result.status === 'arrived') {
        terminal = step.result
        return step
      }
      if (observeProgress(watchdog, position, dt)) return recover('no-progress')
      return step
    }
  }
}

type ActionStep = {
  position: Point
  result: MoveResult | { status: 'waiting-repair' }
  repairQueued?: BlockReason
  repair?: { method: RepairMethod; reason: BlockReason }
}

function repairTarget(from: Point, goal: Point, remaining: readonly Point[]): { target: Point; suffix: Point[] } {
  // A nearby goal can be across a barrier. Keep the corridor until its remaining
  // length fits the local repair horizon.
  let previous = from
  let left = rejoinDistance
  for (const [index, point] of remaining.entries()) {
    const distance = horizontalDistance(previous, point)
    if (distance > left) {
      const fraction = left / distance
      const target: Point = [previous[0] + (point[0] - previous[0]) * fraction, previous[1],
        previous[2] + (point[2] - previous[2]) * fraction]
      return { target, suffix: remaining.slice(index) }
    }
    left -= distance
    previous = point
  }
  return { target: goal, suffix: [] }
}
