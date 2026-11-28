import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { BRIDGE_METHODS, geometryHoles, openBridge, type BridgeMethod } from '../src/procedural/destructible-bridge'
import { BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_PROFILES, BRIDGE_RADIUS } from '../src/procedural/destructible-layout'
import { createRandomBridge, MAX_RANDOM_BRIDGE_HOLES, safeRandomBridgeRoute } from '../src/procedural/random-bridge'

const seedOptions = process.argv.slice(2).filter((arg) => arg.startsWith('--seed='))
const seeds = seedOptions.length
  ? seedOptions.map((arg) => Number(arg.slice('--seed='.length)))
  : Array.from({ length: 8 }, (_, index) => Math.imul(index + 1, 0x9e3779b9) >>> 0)
if (new Set(seeds).size !== seeds.length || seeds.some((seed) => !Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)) {
  throw new Error('Specify distinct 32-bit unsigned values with --seed=VALUE.')
}
const requests = 12
const p95 = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]

async function run(method: BridgeMethod, seed: number) {
  const state = createRandomBridge(seed)
  const before = performance.now()
  const nav = await openBridge(method, state)
  const preparationMs = performance.now() - before
  const edits = []
  try {
    for (let edit = 0; edit <= requests; edit++) {
      const operation = edit === requests ? 'repair' : 'break'
      const damage = operation === 'repair' ? state.repairLast() : state.breakNext()
      if (!damage) throw new Error('Seed ' + seed + ' could not generate edit ' + (edit + 1))
      const holes = geometryHoles(state, method.geometry)
      const beforeUpdate = performance.now()
      const stats = nav.update(state)
      const updateMs = performance.now() - beforeUpdate
      const beforeRoutes = performance.now()
      const routes = BRIDGE_PROFILES.map((profile) => ({
        profile, ...safeRandomBridgeRoute(() => nav.route(profile, BRIDGE_FROM, BRIDGE_GOAL),
          BRIDGE_FROM, BRIDGE_GOAL, BRIDGE_RADIUS[profile], holes)
      }))
      const routeCheckMs = performance.now() - beforeRoutes
      edits.push({ operation, bounds: damage.bounds, center: damage.center, holes: state.count, stats, updateMs, routeCheckMs, routes })
    }
  } finally {
    nav.dispose()
  }
  return { seed, preparationMs, edits }
}

const rows = []
for (const method of BRIDGE_METHODS) {
  const samples = []
  for (const seed of seeds) samples.push(await run(method, seed))
  const edits = samples.flatMap(({ edits }) => edits)
  const outcomes = edits.flatMap(({ routes }) => routes.map(({ outcome }) => outcome))
  const metrics = {
    method: method.id,
    editToCheckedRoutesP95Ms: p95(edits.map(({ updateMs, routeCheckMs }) => updateMs + routeCheckMs)),
    updateP95Ms: p95(edits.map(({ updateMs }) => updateMs)),
    checkedRoutesP95Ms: p95(edits.map(({ routeCheckMs }) => routeCheckMs)),
    complete: outcomes.filter((outcome) => outcome === 'complete').length,
    unreachable: outcomes.filter((outcome) => outcome === 'unreachable').length,
    unsupportedAnchors: outcomes.filter((outcome) => outcome === 'support-lost').length,
    rejectedUnsafe: outcomes.filter((outcome) => outcome === 'rejected-unsafe').length
  }
  console.log(JSON.stringify(metrics))
  rows.push({ ...metrics, samples })
}
const differingReachability = []
for (const backend of ['navcat', 'detour']) {
  const dirty = rows.find(({ method }) => method === backend + '-dirty')!
  const full = rows.find(({ method }) => method === backend + '-full')!
  for (const [i, { seed, edits }] of dirty.samples.entries()) {
    for (const [j, { routes }] of edits.entries()) {
      for (const [k, { outcome, profile }] of routes.entries()) {
        const reference = full.samples[i].edits[j].routes[k].outcome
        if ((outcome === 'complete') !== (reference === 'complete')) {
          differingReachability.push({ backend, seed, edit: j + 1, profile, dirty: outcome, full: reference })
        }
      }
    }
  }
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/random-bridge.json', JSON.stringify({
  host: { platform: process.platform, arch: process.arch, runtime: process.version, cpu: cpus()[0]?.model },
  limit: MAX_RANDOM_BRIDGE_HOLES, seeds, requests, rows, differingReachability
}, null, 2) + '\n')
console.log('Dirty/full reachability differences: ' + differingReachability.length)
