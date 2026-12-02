import { cpus } from 'node:os'
import { performance } from 'node:perf_hooks'
import { openNavigation } from '../creator/navcat/src/navmesh/runtime.mjs'
import { bakeNavcatMesh, NAVIGATION_BAKE } from '../src/navigation'
import { runRoleRecipe } from '../src/recipes/authoritative-navigation/roles'
import { angledBlocker, runRouteSweep, sweepLayout } from '../src/recipes/authoritative-navigation/route-sweep'
import { runShelterRecipe } from '../src/recipes/authoritative-navigation/shelter'
import blockout from '../tools/navmesh/blockout.json'
import { collectBlockoutSurfaces } from '../tools/navmesh/blockout-surfaces.mjs'

async function open(layout: Parameters<typeof collectBlockoutSurfaces>[0]) {
  const { surfaces, settings } = collectBlockoutSurfaces(layout)
  return openNavigation({ format: 1, backend: 'navcat', mesh: bakeNavcatMesh(surfaces, { ...NAVIGATION_BAKE, ...settings }) })
}

function p95(samples: number[]) {
  if (!samples.length) return null
  const sorted = samples.slice().sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * .95) - 1]
}

const now = () => performance.now()
const samples = 50
function measure<T>(run: () => T) {
  for (let i = 0; i < 10; i++) run()
  const times = Array.from({ length: samples }, () => {
    const begin = now()
    run()
    return now() - begin
  })
  return { result: run(), scenarioMsP95: p95(times) }
}

const nav = await open(blockout)
const sweepNav = await open(sweepLayout)
try {
  const { result: { frames: _shelterFrames, nearest, ...shelter }, scenarioMsP95 } = measure(() => runShelterRecipe(nav, blockout, now))
  const roles = (['continuous', 'region'] as const).map((policy) => {
    const { result: { frames, ...result }, scenarioMsP95 } = measure(() => runRoleRecipe(nav, blockout, policy, now))
    return { ...result, ticks: frames.length, scenarioMsP95 }
  })
  runRouteSweep(sweepNav, undefined, 24, now)
  const sweep = runRouteSweep(sweepNav, undefined, undefined, now)
  console.log(JSON.stringify({
    capturedAt: new Date().toISOString(), node: process.version, cpu: cpus()[0]?.model, platform: process.platform, arch: process.arch,
    timings: { shelterAndRoles: { samples, warmup: 10 }, sweep: { warmupPairs: 24, cohortSize: 8 } },
    shelter: { ...shelter, nearest: nearest.map(({ positions, ...result }) => ({
      ...result, position: positions[positions.length - 1]
    })), scenarioMsP95 }, roles, sweep: {
      ...sweep, layout: sweepLayout, liveBlocker: angledBlocker, results: sweep.results.map(({ queryMs, tickMs, ...result }) => ({
        ...result, navcatQueryMsP95: p95(queryMs), cohortTickMsP95: p95(tickMs), peakCohortTickMs: Math.max(...tickMs)
      }))
    }
  }))
} finally {
  nav.dispose()
  sweepNav.dispose()
}
