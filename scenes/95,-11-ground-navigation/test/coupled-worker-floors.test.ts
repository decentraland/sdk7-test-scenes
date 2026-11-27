import { describe, expect, it } from 'vitest'
import { initializeDetour } from '../src/navmesh/detour-runtime'
import { createCoupledPublication } from '../src/procedural/coupled-publication'
import { COUPLED_ACTORS, COUPLED_BACKENDS, COUPLED_BAKE_RADIUS, COUPLED_STATES, coupledSurfaces } from '../src/procedural/coupled-topology'
import { runCoupledWorkerFixture } from '../tools/catalog/coupled-floor-workers'
import { initialSnapshot, patchedSnapshot } from '../tools/catalog/revision-snapshot'
import { createRevisionWorkers } from '../tools/catalog/revision-workers'

describe('coupled floor worker replies', () => {
  it.each(COUPLED_BACKENDS)('%s keeps the published floors when a tile import fails and can retry', async (backend) => {
    if (backend === 'detour') await initializeDetour()
    const initial = COUPLED_STATES[0]
    const lowerSnapshot = initialSnapshot(backend, coupledSurfaces(0, initial[0]), COUPLED_BAKE_RADIUS)
    const upperSnapshot = initialSnapshot(backend, coupledSurfaces(1, initial[1]), COUPLED_BAKE_RADIUS)
    const state = createCoupledPublication(initial, [lowerSnapshot, upperSnapshot])
    try {
      const [lower, upper] = state.request(COUPLED_STATES[2])
      const routes = () => COUPLED_ACTORS.map(({ floor, from, goal }) => state.floor(floor).navigator.route(from, goal))
      const original = routes()
      const removal = { backend, coordinates: [0, 0] as const }
      const wrongBackend = backend === 'navcat' ? 'detour' : 'navcat'
      expect(state.finish(upper, (base) => patchedSnapshot(base, []))).toBe('staged')
      expect(() => state.finish(lower, (base) => patchedSnapshot(base, [
        removal, { backend: wrongBackend, coordinates: [1, 0] }
      ]))).toThrow('Mismatched')
      expect(state.published).toBe(0)
      expect(state.floor(0)).toBe(lowerSnapshot)
      expect(state.floor(1)).toBe(upperSnapshot)
      expect(routes()).toEqual(original)
      expect(state.finish(lower, (base) => patchedSnapshot(base, [removal]))).toBe('published')
      expect(state.published).toBe(1)
      expect(state.floor(0)).not.toBe(lowerSnapshot)
      expect(state.floor(1)).not.toBe(upperSnapshot)
    } finally {
      state.dispose()
    }
  })

  it.each(COUPLED_BACKENDS)('%s receives real dirty-tile replies in both floor orders', async (backend) => {
    const workers = createRevisionWorkers(backend)
    try {
      for (const reverse of [false, true]) {
        const result = await runCoupledWorkerFixture(backend, workers, reverse)
        expect(result).toMatchObject({ arrived: 3, staleRejected: 1, revision: 2 })
        expect(result.fullBakeCrossings).toEqual(['bypass', 'shifted', 'bypass'])
        expect(result.completions.map(({ job }) => [job.revision, job.floor])).toEqual([
          [1, 1], [1, 0], [2, reverse ? 0 : 1], [2, reverse ? 1 : 0]
        ])
        expect(result.completions.map(({ tiles, availableTiles }) => [tiles, availableTiles])).toEqual([
          [15, 42], [15, 42], [reverse ? 15 : 10, 42], [reverse ? 10 : 15, 42]
        ])
      }
    } finally {
      await workers.dispose()
    }
  }, 45_000)
})
