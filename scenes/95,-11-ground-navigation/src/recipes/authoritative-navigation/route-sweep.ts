import type { Navigator, Point } from '../../navmesh/types'
import { repairForMode, tickSeconds } from './demo'
import { createMoveAction } from './move-action'
import { canSweep, followRoute, horizontalDistance, type Box } from './movement'
import { createRepairQueue } from './repair-queue'

export const sweepSeed = 0x6ab94801
export const sweepLayout = {
  floor: { min: [0, 0], max: [15, 15], y: 0 },
  boxes: [
    { min: [5.9, 0, 1.8], max: [6.15, 2, 8.6] },
    { min: [5.9, 0, 8.35], max: [11.1, 2, 8.6] },
    { min: [0, 0, 12.35], max: [15, 2, 12.55] }
  ],
  settings: { radius: .38, cellSize: .15, maxSimplificationError: .3 }
}
export const angledBlocker: Box = { min: [9.25, 0, 3.9], max: [9.55, 2, 7.6], yaw: Math.PI / 5 }
const obstacles = [...sweepLayout.boxes, angledBlocker]
const modes = ['checked-direct', 'navmesh', 'queued-grid'] as const
export type SweepMode = typeof modes[number]
type Pair = { id: number; from: Point; goal: Point; split: boolean }
type Trial = { pair: Pair; result: 'arrived' | 'blocked' | 'timeout' | 'false-arrival'; position: Point; reason?: string }

export function makeRoutePairs(seed: number, count: number): Pair[] {
  let state = seed >>> 0
  function next() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }
  function sample(upper: boolean): Point {
    for (let attempt = 0; attempt < 1000; attempt++) {
      const point: Point = [.65 + next() * 13.7, 0, upper ? 13.15 + next() * 1.2 : .65 + next() * 11]
      if (canSweep(sweepLayout, obstacles, point, point)) return point
    }
    throw new Error('Could not sample a clear standing point.')
  }
  return Array.from({ length: count }, (_, id) => {
    const split = id % 4 === 0
    const upper = id % 8 === 1
    const from = sample(upper)
    for (let i = 0; i < 1000; i++) {
      const goal = sample(split || upper)
      if (horizontalDistance(from, goal) >= .75) return { id, from, goal, split }
    }
    throw new Error('Could not sample a distinct destination.')
  })
}

function runMode(navigation: Navigator, pairs: readonly Pair[], mode: SweepMode, now: () => number,
  onStep?: (position: Point) => void) {
  const completed: Trial[] = []
  const queryMs: number[] = []
  const tickMs: number[] = []
  let completeQueries = 0, repairAttempts = 0
  const measuredNav: Navigator = { route(from, goal) {
    const begin = now()
    const route = navigation.route(from, goal)
    queryMs.push(now() - begin)
    if (route.status === 'complete') completeQueries++
    return route
  } }

  for (let offset = 0; offset < pairs.length; offset += 8) {
    const queue = createRepairQueue({}, now)
    const repair = repairForMode(mode === 'queued-grid' ? 'grid' : 'off')
    const trips = pairs.slice(offset, offset + 8).map((pair) => ({
      pair,
      move: mode === 'checked-direct' ? followRoute(sweepLayout, [pair.goal], pair.from) :
        createMoveAction(measuredNav, sweepLayout, pair.from, pair.goal, repair, queue),
      position: pair.from,
      ended: false
    }))
    let remaining = trips.length
    for (let tick = 0; tick < 200 && remaining; tick++) {
      const started = now()
      for (const trip of trips) {
        if (trip.ended) continue
        const { pair } = trip
        const step = trip.move.advance(tickSeconds, obstacles)
        trip.position = step.position
        onStep?.(step.position)
        if ('repairQueued' in step && step.repairQueued) repairAttempts++
        if (step.result.status === 'moving' || step.result.status === 'waiting-repair') continue
        if (step.result.status === 'blocked') {
          completed.push({ pair, position: step.position, result: 'blocked', reason: step.result.reason })
        } else {
          const reached = !pair.split && horizontalDistance(step.position, pair.goal) <= .150001 &&
            step.position[1] === pair.goal[1] && canSweep(sweepLayout, obstacles, step.position, step.position)
          completed.push({ pair, position: step.position, result: reached ? 'arrived' : 'false-arrival' })
        }
        trip.ended = true
        remaining--
      }
      if (queue.pending) queue.drain()
      tickMs.push(now() - started)
    }
    for (const { pair, position, ended } of trips) if (!ended) completed.push({ pair, position, result: 'timeout' })
  }
  const arrived = completed.filter(({ result }) => result === 'arrived').length
  return { mode, arrived, completeQueries, repairAttempts, queryMs, tickMs,
    blocked: completed.filter(({ result }) => result === 'blocked').length,
    timeouts: completed.filter(({ result }) => result === 'timeout').length,
    falseArrivals: completed.filter(({ result }) => result === 'false-arrival').length,
    failures: completed.filter(({ result }) => result !== 'arrived').sort((a, b) => a.pair.id - b.pair.id) }
}

export function runRouteSweep(navigation: Navigator, seed = sweepSeed, count = 96, now: () => number = () => 0) {
  const pairs = makeRoutePairs(seed, count)
  return { seed, count, disconnected: pairs.filter(({ split }) => split).length,
    results: modes.map((mode) => runMode(navigation, pairs, mode, now)) }
}

export function runRouteSample(navigation: Navigator, id: number, mode: SweepMode) {
  const pair = makeRoutePairs(sweepSeed, id + 1)[id]
  const positions = [pair.from]
  const outcome = runMode(navigation, [pair], mode, () => 0, (position) => positions.push(position))
  return { pair, positions, result: outcome.failures[0]?.result ?? 'arrived', reason: outcome.failures[0]?.reason }
}
