import type { Point } from '../navmesh/types'
import type { Slab } from './layout'
import type { Reservation, TransferSchedule } from './lift-transfer-schedule'

export const LIFT_TICK_SECONDS = .25
export const LIFT_MODES = ['Transfer and queue', 'Blocked · ramp', 'Blocked · safe stop'] as const
export type LiftMode = typeof LIFT_MODES[number]
export const LIFT_SCHEDULE: TransferSchedule = {
  first: [{ open: 6, depart: 14, arrive: 22 }, { open: 33, depart: 40, arrive: 48 }, { open: 59, depart: 66, arrive: 74 }],
  second: [{ open: 10, depart: 18, arrive: 26 }, { open: 50, depart: 58, arrive: 66 }, { open: 80, depart: 88, arrive: 96 }],
  doors: 3
}
export const LOBBY: Slab = { x0: 4, x1: 8, z0: 1.5, z1: 4.7, y0: 0, y1: 0 }
export const LANDING: Slab = { x0: 4.7, x1: 6.3, z0: 6.3, z1: 9.7, y0: 3, y1: 3 }
export const UPPER_LOBBY: Slab = { x0: 4, x1: 8, z0: 11.3, z1: 14.5, y0: 6, y1: 6 }
export const CABINS: readonly [Slab, Slab] = [
  { x0: 4.7, x1: 6.3, z0: 4.7, z1: 6.3, y0: 0, y1: 0 },
  { x0: 4.7, x1: 6.3, z0: 9.7, z1: 11.3, y0: 3, y1: 3 }
]
export const RAMP: readonly Slab[] = [
  { x0: 8, x1: 10.6, z0: 1.5, z1: 2.8, y0: 0, y1: 0 },
  { x0: 8, x1: 10.6, z0: 2.8, z1: 13.2, y0: 0, y1: 6 },
  { x0: 8, x1: 10.6, z0: 13.2, z1: 14.5, y0: 6, y1: 6 }
]
// Keep the turn on each level pad, with a waypoint at both grade changes.
export const RAMP_ANCHORS: readonly Point[] = [[9.3, 0, 2.15], [9.3, 0, 2.8], [9.3, 6, 13.2], [9.3, 6, 13.85]]
export const RIDERS: readonly { from: Point; goal: Point }[] = [
  { from: [4.8, 0, 2.35], goal: [4.8, 6, 13.65] },
  { from: [6.9, 0, 2.35], goal: [6.9, 6, 13.65] }
]
export const LOBBY_DOOR: Point = [5.5, 0, 4.12]
export const LANDING_ENTRY: Point = [5.5, 3, 6.88]
export const LANDING_EXIT: Point = [5.5, 3, 9.12]
export const UPPER_DOOR: Point = [5.5, 6, 11.88]
export const BLOCKER: Point = [5.5, 3, 8.0]
export const BLOCKED_LANDING: Reservation = { resource: 'landing', from: 0, until: 100 }

export function liftCabinPoint(cabin: 0 | 1, height: number): Point {
  const { x0, x1, z0, z1 } = CABINS[cabin]
  return [(x0 + x1) / 2, height, (z0 + z1) / 2]
}

export function liftHeightAt(cabin: 0 | 1, tick: number) {
  const { first, second, doors } = LIFT_SCHEDULE
  const low = cabin * 3, high = low + 3
  const trips = cabin === 0 ? first : second
  let height = low
  for (const [index, trip] of trips.entries()) {
    if (tick <= trip.depart) return low
    if (tick < trip.arrive) return low + 3 * (tick - trip.depart) / (trip.arrive - trip.depart)
    height = high
    const next = trips[index + 1]
    if (!next) break
    const leaves = trip.arrive + doors
    if (tick <= leaves) return high
    if (tick < next.open) return high - 3 * (tick - leaves) / (next.open - leaves)
  }
  return height
}
