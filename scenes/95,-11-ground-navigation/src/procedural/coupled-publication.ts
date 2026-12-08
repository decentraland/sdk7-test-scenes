export type CoupledFloor = 0 | 1
export type Connector = 'closed' | 'near' | 'shifted'
export type Topology = readonly [Connector, Connector]
export type FloorJob = { revision: number; floor: CoupledFloor; connector: Connector }

export const COUPLED_FLOORS = [0, 1] as const

export function createCoupledPublication<T extends { dispose(): void }>(initial: Topology, floors: [T, T]) {
  let topology = initial
  let snapshot = floors
  let requested = 0, published = 0
  let disposed = false
  let pending: { topology: Topology; jobs: FloorJob[]; staged: Map<CoupledFloor, T> } | undefined

  function discard() {
    for (const floor of pending?.staged.values() ?? []) floor.dispose()
    pending = undefined
  }

  return {
    get published() { return published },
    request(target: Topology) {
      if (disposed) throw new Error('Coupled navigation is disposed.')
      discard()
      requested++
      const jobs = COUPLED_FLOORS.filter((floor) => topology[floor] !== target[floor])
        .map((floor) => ({ floor, revision: requested, connector: target[floor] }))
      if (jobs.length) pending = { topology: target, jobs, staged: new Map() }
      else published = requested
      return jobs
    },
    finish(job: FloorJob, prepare: (base: T) => T) {
      if (disposed) throw new Error('Coupled navigation is disposed.')
      if (!pending?.jobs.some((expected) =>
        expected.revision === job.revision && expected.floor === job.floor && expected.connector === job.connector
      ) || pending.staged.has(job.floor)) return 'stale'
      // A failed import cannot replace the active floor or stage any partial change.
      const floor = prepare(snapshot[job.floor])
      pending.staged.set(job.floor, floor)
      if (pending.staged.size < pending.jobs.length) return 'staged'
      const previous = snapshot
      const batch = pending
      snapshot = [batch.staged.get(0) ?? previous[0], batch.staged.get(1) ?? previous[1]]
      topology = batch.topology
      published = job.revision
      pending = undefined
      for (const { floor } of batch.jobs) previous[floor].dispose()
      return 'published'
    },
    floor(floor: CoupledFloor) {
      if (disposed) throw new Error('Coupled navigation is disposed.')
      return snapshot[floor]
    },
    dispose() {
      if (disposed) return
      disposed = true
      discard()
      for (const floor of snapshot) floor.dispose()
    }
  }
}
