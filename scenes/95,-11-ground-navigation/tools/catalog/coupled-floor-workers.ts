import { initializeDetour } from '../../src/navmesh/detour-runtime'
import { toRecastGeometry } from '../../src/navmesh/geometry'
import type { Point } from '../../src/navmesh/types'
import { createCoupledPublication, type CoupledFloor, type FloorJob, type Topology } from '../../src/procedural/coupled-publication'
import { createCoupledRun } from '../../src/procedural/coupled-run'
import {
  COUPLED_BAKE_RADIUS, COUPLED_STATES, coupledFloor, coupledSurfaces, fullCoupledBake, type CoupledBackend
} from '../../src/procedural/coupled-topology'
import { CELL_SIZE, TILE_EDGE } from './native-tiles'
import { initialSnapshot, patchedSnapshot } from './revision-snapshot'
import type { TileCoordinate, TilePatch, WorldBounds } from './revision-tile-worker'
import { createRevisionWorkers } from './revision-workers'

const halo = (Math.ceil(COUPLED_BAKE_RADIUS / CELL_SIZE) + 3) * CELL_SIZE
const key = ({ revision, floor }: FloorJob) => revision + '/' + floor

function dirtyTiles(job: FloorJob, before: Topology) {
  const current = coupledFloor(job.floor, job.connector)
  const previous = coupledFloor(job.floor, before[job.floor])
  const changed = [previous.bridge, current.bridge]
  const bounds: WorldBounds = [[1, current.y, -13], [15, current.y, -2]]
  const [min, max] = bounds
  const columns = Math.ceil((max[0] - min[0]) / TILE_EDGE)
  const rows = Math.ceil((max[2] - min[2]) / TILE_EDGE)
  const coords: TileCoordinate[] = []
  for (let x = 0; x < columns; x++) {
    for (let z = 0; z < rows; z++) {
      const x0 = min[0] + x * TILE_EDGE
      const z0 = min[2] + z * TILE_EDGE
      if (changed.some((rect) => rect && rect[2] >= x0 - halo && rect[0] <= x0 + TILE_EDGE + halo &&
        -rect[1] >= z0 - halo && -rect[3] <= z0 + TILE_EDGE + halo)) coords.push([x, z])
    }
  }
  if (!coords.length) throw new Error('A changed connector has no dirty tiles.')
  return { bounds, coords, availableTiles: columns * rows }
}

type Group = {
  release(): void
  lastState(): number
  result: Promise<{ patches: TilePatch[] } | { error: unknown }>
  patches?: TilePatch[]
}

export async function openCoupledWorkerTopology(backend: CoupledBackend, workers: ReturnType<typeof createRevisionWorkers>) {
  if (backend === 'detour') await initializeDetour()
  let committed = COUPLED_STATES[0]
  const lower = initialSnapshot(backend, coupledSurfaces(0, committed[0]), COUPLED_BAKE_RADIUS)
  let upper: typeof lower
  try {
    upper = initialSnapshot(backend, coupledSurfaces(1, committed[1]), COUPLED_BAKE_RADIUS)
  } catch (error) {
    lower.dispose()
    throw error
  }
  const state = createCoupledPublication(committed, [lower, upper])
  const groups = new Map<string, Group>()
  const completions: { job: FloorJob; tiles: number; availableTiles: number; builtBeforeRelease: number }[] = []
  let target = committed

  function schedule(job: FloorJob) {
    const { bounds, coords, availableTiles } = dirtyTiles(job, committed)
    const geometry = toRecastGeometry(coupledSurfaces(job.floor, job.connector))
    let release!: () => void
    const gate = new Promise<void>((resolve) => { release = resolve })
    const tiles = coords.map((coordinates, i) => workers.build(
      { ...geometry, coordinates, bounds, radius: COUPLED_BAKE_RADIUS },
      i === coords.length - 1 ? gate : undefined
    ))
    let builtBeforeRelease = 0
    const result = Promise.all(tiles.map(({ result }) => result)).then((patches) => {
      if (tiles.some((tile) => tile.state() !== 2)) throw new Error('A tile completed without a worker progress flag.')
      completions.push({ job, tiles: patches.length, availableTiles, builtBeforeRelease })
      return { patches }
    }).catch((error: unknown) => ({ error }))
    groups.set(key(job), {
      release() {
        builtBeforeRelease = tiles.filter((tile) => tile.state() === 2).length
        release()
      },
      lastState: tiles[tiles.length - 1].state,
      result
    })
  }

  return {
    get published() { return state.published },
    completions,
    request(next: Topology) {
      target = next
      const jobs = state.request(next)
      for (const job of jobs) schedule(job)
      if (!jobs.length) committed = next
      return jobs
    },
    async receive(job: FloorJob) {
      const group = groups.get(key(job))
      if (!group || group.lastState() !== 0) throw new Error('Expected a held worker tile.')
      group.release()
      const result = await group.result
      if ('error' in result) throw result.error
      group.patches = result.patches
    },
    finish(job: FloorJob) {
      const id = key(job)
      const patches = groups.get(id)?.patches
      if (!patches) throw new Error('No completed worker tile batch.')
      const outcome = state.finish(job, (base) => patchedSnapshot(base, patches))
      groups.delete(id)
      if (outcome === 'published') committed = target
      return outcome
    },
    route(floor: CoupledFloor, from: Point, goal: Point) {
      return { revision: state.published, ...state.floor(floor).navigator.route(from, goal) }
    },
    fullBake(target: Topology) {
      state.floor(0)
      return fullCoupledBake(target, backend)
    },
    async dispose() {
      state.dispose()
      for (const group of groups.values()) group.release()
      await Promise.all([...groups.values()].map(({ result }) => result))
      groups.clear()
    }
  }
}

export async function runCoupledWorkerFixture(backend: CoupledBackend, workers: ReturnType<typeof createRevisionWorkers>, reverse = false) {
  const before = performance.now()
  const nav = await openCoupledWorkerTopology(backend, workers)
  try {
    const run = createCoupledRun(nav, reverse)
    const prepareMs = performance.now() - before
    run.walk(.35)
    const upperBefore = nav.route(1, [8, 3, 4.2], [9.8, 3, 4.2])
    const lowerBefore = nav.route(0, [8, 0, 4.2], [9.8, 0, 4.2])
    if (upperBefore.status !== 'unreachable' || lowerBefore.status !== 'complete') {
      throw new Error('Starting worker snapshot has incorrect bridge reachability.')
    }
    const editStart = performance.now()
    const stages = []
    while (run.phase < 6) {
      const job = run.nextCompletion()
      let awaitMs = 0
      if (job) {
        const beforeReply = performance.now()
        await nav.receive(job)
        awaitMs = performance.now() - beforeReply
        for (const [floor, original] of [[0, lowerBefore], [1, upperBefore]] as const) {
          const y = floor * 3
          const current = nav.route(floor, [8, y, 4.2], [9.8, y, 4.2])
          if (current.revision !== 0 || current.status !== original.status) {
            throw new Error('A partial tile reply changed the public floor snapshot.')
          }
        }
      }
      const beforeApply = performance.now()
      run.advance()
      stages.push({ job, awaitMs, applyMs: performance.now() - beforeApply })
      run.walk(.24)
    }
    const editToRouteMs = performance.now() - editStart
    const fullStart = performance.now()
    const fullBakeCrossings = run.checkFullBake()
    const fullBakeMs = performance.now() - fullStart
    for (let i = 0; i < 300 && run.arrivals < 3; i++) run.walk(.05)
    if (!run.held || run.revision !== 2 || run.staleRejected !== 1 || run.arrivals !== 3) {
      throw new Error('The worker scenario did not reach its expected final state.')
    }
    if (nav.completions.length !== 4 ||
        nav.completions.some(({ tiles, availableTiles }) => tiles >= availableTiles)) {
      throw new Error('Expected four real dirty-tile batches instead of entire-floor work.')
    }
    return {
      prepareMs, editToRouteMs, fullBakeMs, stages, completions: nav.completions,
      fullBakeCrossings, arrived: run.arrivals, staleRejected: run.staleRejected, revision: run.revision
    }
  } finally {
    await nav.dispose()
  }
}
