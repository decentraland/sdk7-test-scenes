import { mkdtemp, rm } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { pathToFileURL } from 'node:url'
import { openNavigation } from '../creator/navcat/src/navmesh/runtime.mjs'
import type { Navigator, Point } from '../src/navmesh/types'
import { createNavigationDemo, demoRuns, repairForMode, thinWall, tickSeconds, type DemoEvent } from '../src/recipes/authoritative-navigation/demo'
import { createMoveAction, observeProgress, type RepairPlanner } from '../src/recipes/authoritative-navigation/move-action'
import { createRepairQueue, repairBudget } from '../src/recipes/authoritative-navigation/repair-queue'
import blockout from '../tools/navmesh/blockout.json'
import { bakeAuthoritativeFixture } from './authoritative-fixture'

function percentiles(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  return { p50: sorted[Math.ceil(sorted.length * 0.5) - 1], p95: sorted[Math.ceil(sorted.length * 0.95) - 1] }
}

function measureWatchdog() {
  const warmup = 20
  const samples = 100
  const ticksPerSample = 120
  const results = [100, 500, 1000].flatMap((bots) => [true, false].map((moving) => {
    const agents = Array.from({ length: bots }, (_, index) => {
      const start: Point = [index % 32 * .4, 0, Math.floor(index / 32) * .4]
      const next: Point = [start[0] + .12, 0, start[2] + .09]
      return { watchdog: { anchor: start, stillFor: 0 }, positions: [start, next] }
    })
    function run() {
      const start = performance.now()
      let signals = 0
      for (let tick = 0; tick < ticksPerSample; tick++) {
        const pose = moving ? (tick + 1) % 2 : 0
        for (const { watchdog, positions } of agents) {
          if (observeProgress(watchdog, positions[pose], tickSeconds)) {
            signals++
            watchdog.stillFor = 0
          }
        }
      }
      const perTickMs = (performance.now() - start) / ticksPerSample
      if (signals !== (moving ? 0 : bots * ticksPerSample / 10)) throw new Error('Unexpected watchdog signal count.')
      return perTickMs
    }
    for (let index = 0; index < warmup; index++) run()
    return { bots, workload: moving ? 'moving' : 'stationary', perTickMs: percentiles(Array.from({ length: samples }, run)) }
  }))
  return { warmup, samples, ticksPerSample, results }
}

function measureRepairBursts(navigation: Navigator) {
  const warmup = 10
  const samples = 40
  const obstacles = [...blockout.boxes, thinWall]
  const from: Point = [7.55, 0, 9.1]
  const goal: Point = [9.4, 0, 9.1]
  const results = (['grid', 'vector'] as const).flatMap((mode) => {
    const planner = repairForMode(mode)
    if (!planner) throw new Error(`Missing ${mode} planner.`)
    const repair = planner
    return [1, 8, 16].map((bots) => {
      function runImmediate() {
        const start = performance.now()
        for (let index = 0; index < bots; index++) {
          if (repair(blockout, obstacles, from, goal)?.method !== mode) throw new Error('Thin-wall repair was not used.')
        }
        return performance.now() - start
      }
      function runQueued() {
        const queue = createRepairQueue(repairBudget, () => performance.now())
        const moves = Array.from({ length: bots }, () => createMoveAction(navigation, blockout, from, goal, repair, queue))
        let peakDispatchMs = 0
        let lastReadyTick = 0
        let dispatched = 0
        for (let tick = 0; tick < 160; tick++) {
          const steps = moves.map((move) => move.advance(tickSeconds, obstacles))
          if (tick === 0 && queue.pending !== bots) throw new Error('Repairs did not enqueue together.')
          if (steps.some((step) => step.result.status === 'blocked')) throw new Error('A queued repair failed.')
          if (steps.some((step) => step.repair?.method === mode)) lastReadyTick = tick
          if (steps.every((step) => step.result.status === 'arrived' &&
              step.position.every((axis, index) => axis === goal[index]))) {
            if (dispatched !== bots || queue.pending) throw new Error('Unexpected queued repair count.')
            return { peakDispatchMs, lastReadyTick }
          }
          if (queue.pending) {
            const batch = queue.drain()
            dispatched += batch.dispatched
            peakDispatchMs = Math.max(peakDispatchMs, batch.elapsedMs)
          }
        }
        throw new Error('Queued repair did not reach the original goal.')
      }
      for (let index = 0; index < warmup; index++) runImmediate()
      const burstMs = percentiles(Array.from({ length: samples }, runImmediate))
      for (let index = 0; index < warmup; index++) runQueued()
      const scheduled = Array.from({ length: samples }, runQueued)
      return {
        bots, mode, burstMs,
        peakDispatchMs: percentiles(scheduled.map(({ peakDispatchMs }) => peakDispatchMs)),
        lastReadyTick: percentiles(scheduled.map(({ lastReadyTick }) => lastReadyTick))
      }
    })
  })
  return { warmup, samples, budget: repairBudget, from, goal, results }
}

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
    function run({ scenario, mode }: typeof demoRuns[number]) {
      const started = performance.now()
      let queries = 0
      let queryMs = 0
      let repairAttempts = 0
      let repairMs = 0
      const queue = createRepairQueue({}, () => performance.now())
      const planner = repairForMode(mode)
      const measureRepair: RepairPlanner | null = planner && ((layout, obstacles, from, goal) => {
        const begin = performance.now()
        const route = planner(layout, obstacles, from, goal)
        repairMs += performance.now() - begin
        repairAttempts++
        return route
      })
      const demo = createNavigationDemo({
        route(from: Point, to: Point) {
          const begin = performance.now()
          const route = navigation.route(from, to)
          queryMs += performance.now() - begin
          queries++
          return route
        }
      }, blockout, scenario, queue, measureRepair)
      const events: DemoEvent[] = []
      let ticks = 0
      while (demo.state().outcome === 'working') {
        if (++ticks > 160) throw new Error(`${scenario} exceeded the tick limit.`)
        events.push(...demo.tick())
        if (queue.pending) queue.drain()
      }
      return {
        ticks, queries, queryMs, repairAttempts, repairMs, totalMs: performance.now() - started, events,
        position: demo.state().position, outcome: demo.state().outcome
      }
    }

    const results = demoRuns.map((input) => {
      for (let runIndex = 0; runIndex < warmup; runIndex++) run(input)
      const trials = Array.from({ length: samples }, () => run(input))
      const { ticks, queries, repairAttempts, outcome, position, events } = trials[0]
      return {
        ...input, ticks, queries, repairAttempts, outcome, position, events,
        routeQueriesMs: percentiles(trials.map(({ queryMs }) => queryMs)),
        repairMs: repairAttempts ? percentiles(trials.map((trial) => trial.repairMs)) : null,
        fullSimulationMs: percentiles(trials.map(({ totalMs }) => totalMs))
      }
    })
    console.log(JSON.stringify({
      capturedAt: new Date().toISOString(),
      node: process.version, cpu: cpus()[0]?.model, platform: process.platform, arch: process.arch,
      source: 'navcat creator kit and synthetic flat box blockout', warmup, samples, tickSeconds, firstOpenMs, results,
      watchdog: measureWatchdog(), repairBursts: measureRepairBursts(navigation)
    }, null, 2))
  } finally {
    navigation.dispose()
  }
} finally {
  await rm(temp, { recursive: true, force: true })
}
