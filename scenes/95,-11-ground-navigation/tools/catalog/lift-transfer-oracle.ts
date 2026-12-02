import type { Reservation, Resource, TransferSchedule, TransferTimings } from '../../src/procedural/lift-transfer-schedule'

// A reference timeline that can explicitly wait one tick at a time on either fixed support.
export function earliestLiftArrival(
  { first, second, doors }: TransferSchedule, { ready, across, finish }: TransferTimings, occupied: readonly Reservation[]
) {
  const blocked = new Set<string>()
  for (const { resource, from, until } of occupied) {
    for (let tick = from; tick < until; tick++) blocked.add(resource + ':' + tick)
  }
  function free(resource: Resource, start: number, end: number) {
    for (let tick = start; tick < end; tick++) {
      if (blocked.has(resource + ':' + tick)) return false
    }
    return true
  }
  const horizon = Math.max(...second.map(({ arrive }) => arrive)) + doors + finish
  const lobby = new Set<number>([ready])
  const landing = new Set<number>()
  const goals = new Set<number>()
  for (let tick = ready; tick <= horizon; tick++) {
    if (goals.has(tick)) return tick
    if (lobby.has(tick)) {
      lobby.add(tick + 1)
      for (const trip of first) {
        if (tick < trip.open || tick + doors > trip.depart) continue
        const stepOff = trip.arrive + doors
        if (free('lift A', tick, stepOff) && free('landing', trip.arrive, stepOff + across)) {
          landing.add(stepOff + across)
        }
      }
    }
    if (landing.has(tick) && free('landing', tick, tick + 1)) {
      landing.add(tick + 1)
      for (const trip of second) {
        if (tick < trip.open || tick + doors > trip.depart) continue
        if (free('landing', tick, tick + doors) && free('lift B', tick, trip.arrive + doors)) {
          goals.add(trip.arrive + doors + finish)
        }
      }
    }
  }
}
