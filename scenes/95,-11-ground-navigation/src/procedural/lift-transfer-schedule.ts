export type LiftTrip = { open: number; depart: number; arrive: number }
export type Resource = 'lift A' | 'landing' | 'lift B'
export type Reservation = { resource: Resource; from: number; until: number }
export type TransferTimings = { ready: number; across: number; finish: number }
export type TransferSchedule = { first: readonly LiftTrip[]; second: readonly LiftTrip[]; doors: number }
type Ride = { board: number; trip: LiftTrip }
export type TransferPlan = {
  first: Ride
  second: Ride
  arrival: number
  reservations: Reservation[]
}

export function planLiftTransfer(
  schedule: TransferSchedule, walking: TransferTimings, occupied: readonly Reservation[]
): TransferPlan | undefined {
  const { first, second, doors } = schedule
  const available = (resource: Resource, from: number, until: number) =>
    occupied.every((slot) => slot.resource !== resource || from >= slot.until || until <= slot.from)
  let best: TransferPlan | undefined
  for (const a of first) {
    // Leaving the cabin and crossing the landing both take time.
    const readyForSecond = a.arrive + doors + walking.across
    for (let boardA = Math.max(a.open, walking.ready); boardA + doors <= a.depart; boardA++) {
      if (!available('lift A', boardA, a.arrive + doors)) continue
      for (const b of second) {
        const arrival = b.arrive + doors + walking.finish
        if (best && best.arrival <= arrival) continue
        for (let boardB = Math.max(b.open, readyForSecond); boardB + doors <= b.depart; boardB++) {
          if (!available('landing', a.arrive, boardB + doors) ||
              !available('lift B', boardB, b.arrive + doors)) continue
          best = {
            first: { board: boardA, trip: a }, second: { board: boardB, trip: b }, arrival,
            reservations: [
              { resource: 'lift A', from: boardA, until: a.arrive + doors },
              { resource: 'landing', from: a.arrive, until: boardB + doors },
              { resource: 'lift B', from: boardB, until: b.arrive + doors }
            ]
          }
          break
        }
      }
      break
    }
  }
  return best
}
