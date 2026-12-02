import { mkdtemp, rm } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { openNavigation } from '../creator/navcat/src/navmesh/runtime.mjs'
import type { Point } from '../src/navmesh/types'
import { createNavigationDemo, scenarios, tickSeconds, type DemoEvent, type Scenario } from '../src/recipes/authoritative-navigation/demo'
import blockout from '../tools/navmesh/blockout.json'
import { bakeAuthoritativeFixture } from './authoritative-fixture'

const temp = await mkdtemp(join(tmpdir(), 'authoritative-navigation-'))
try {
  const meshPath = join(temp, 'mesh.ts')
  bakeAuthoritativeFixture(meshPath, join(temp, 'surfaces.json'))
  const { default: mesh } = await import(pathToFileURL(meshPath).href)
  const openedAt = performance.now()
  const navigation = await openNavigation(mesh)
  const firstOpenMs = performance.now() - openedAt
  const warmup = 20
  const samples = 200
  try {
    function run(scenario: Scenario) {
      const started = performance.now()
      let queries = 0
      let queryMs = 0
      const demo = createNavigationDemo({
        route(from: Point, to: Point) {
          const begin = performance.now()
          const route = navigation.route(from, to)
          queryMs += performance.now() - begin
          queries++
          return route
        }
      }, blockout, scenario)
      const events: DemoEvent[] = []
      let ticks = 0
      while (demo.state().outcome === 'working') {
        if (++ticks > 160) throw new Error(`${scenario} exceeded the tick limit.`)
        events.push(...demo.tick())
      }
      return {
        ticks, queries, queryMs, totalMs: performance.now() - started, events,
        position: demo.state().position, outcome: demo.state().outcome
      }
    }

    function percentiles(values: number[]) {
      const sorted = values.slice().sort((a, b) => a - b)
      return { p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] }
    }
    const results = scenarios.map((scenario) => {
      for (let runIndex = 0; runIndex < warmup; runIndex++) run(scenario)
      const trials = Array.from({ length: samples }, () => run(scenario))
      const { ticks, queries, outcome, position, events } = trials[0]
      return {
        scenario, ticks, queries, outcome, position, events,
        routeQueriesMs: percentiles(trials.map(({ queryMs }) => queryMs)),
        fullSimulationMs: percentiles(trials.map(({ totalMs }) => totalMs))
      }
    })
    console.log(JSON.stringify({
      capturedAt: new Date().toISOString(),
      node: process.version, cpu: cpus()[0]?.model, platform: process.platform, arch: process.arch,
      source: 'navcat creator kit and synthetic flat box blockout', warmup, samples, tickSeconds, firstOpenMs, results
    }, null, 2))
  } finally {
    navigation.dispose()
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
