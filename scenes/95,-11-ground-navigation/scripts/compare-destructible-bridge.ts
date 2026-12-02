import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { BRIDGE_METHODS, geometryHoles, inspectBridgeRoute, observeBridgeBreak, openBridge, type BridgeMethod } from '../src/procedural/destructible-bridge'
import {
  BRIDGE_FOLLOWER, BRIDGE_GOAL, BRIDGE_PHASES, BRIDGE_PROFILES, BRIDGE_RADIUS, bridgeEndpoints, type BridgePhase
} from '../src/procedural/destructible-layout'

const option = process.argv.find((arg) => arg.startsWith('--trials='))
const trials = option ? Number(option.slice('--trials='.length)) : 12
if (!Number.isSafeInteger(trials) || trials < 1) throw new Error('Expected a positive integer for --trials.')
const p95 = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]

async function measure(method: BridgeMethod) {
  const start = performance.now()
  const nav = await openBridge(method, BRIDGE_PHASES[0])
  const prepareMs = performance.now() - start
  const phases = []
  try {
    const stale = nav.route('scout', BRIDGE_FOLLOWER, BRIDGE_GOAL)
    for (const phase of BRIDGE_PHASES) {
      const holes = geometryHoles(phase, method.geometry)
      const [from, goal] = bridgeEndpoints(phase)
      const guard = phase.id === 'center' ? observeBridgeBreak(stale, holes) : undefined
      const beforeApply = performance.now()
      const update = phase.id === 'intact' ? {} : nav.update(phase)
      const applyMs = phase.id === 'intact' ? 0 : performance.now() - beforeApply
      const queries = BRIDGE_PROFILES.map((profile) => {
        const before = performance.now()
        const route = nav.route(profile, from, goal)
        return { profile, route, queryMs: performance.now() - before }
      })
      const routes = queries.map(({ profile, route, queryMs }) => ({
        profile, queryMs, ...inspectBridgeRoute(route, from, goal, BRIDGE_RADIUS[profile], holes)
      }))
      for (const { profile, outcome } of routes) {
        if (outcome !== (phase[profile] ? 'complete' : 'unreachable')) {
          throw new Error(method.id + ' / ' + phase.id + ' / ' + profile + ' reported ' + outcome)
        }
      }
      phases.push({
        id: phase.id, applyMs, update, guard, routes,
        firstRoutesMs: applyMs + routes.reduce((sum, { queryMs }) => sum + queryMs, 0)
      })
    }
  } finally {
    nav.dispose()
  }
  return { prepareMs, phases }
}

function phaseSummary(phase: BridgePhase, rows: Awaited<ReturnType<typeof measure>>[]) {
  const samples = rows.map(({ phases }) => phases.find(({ id }) => id === phase.id)!)
  return {
    id: phase.id, applyP95Ms: p95(samples.map(({ applyMs }) => applyMs)),
    firstRoutesP95Ms: p95(samples.map(({ firstRoutesMs }) => firstRoutesMs)),
    queryP95Ms: BRIDGE_PROFILES.map((_, i) => p95(samples.map(({ routes }) => routes[i].queryMs))),
    update: samples[0].update,
    routes: samples[0].routes.map(({ points, queryMs, ...route }) => route)
  }
}

const rows = []
for (const method of BRIDGE_METHODS) {
  await measure(method)
  const samples: Awaited<ReturnType<typeof measure>>[] = []
  for (let i = 0; i < trials; i++) samples.push(await measure(method))
  const summary = {
    method: method.id, geometry: method.geometry, prepareP95Ms: p95(samples.map(({ prepareMs }) => prepareMs)),
    phases: BRIDGE_PHASES.map((phase) => phaseSummary(phase, samples))
  }
  console.log(JSON.stringify(summary))
  rows.push({ ...summary, samples })
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/destructible-bridge.json', JSON.stringify({
  host: { platform: process.platform, arch: process.arch, runtime: process.version, cpu: cpus()[0]?.model },
  trials, radii: BRIDGE_RADIUS, scenario: BRIDGE_PHASES.map((phase) => ({ ...phase, endpoints: bridgeEndpoints(phase) })), rows
}, null, 2) + '\n')
