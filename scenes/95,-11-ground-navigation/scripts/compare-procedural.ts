import { mkdir, writeFile } from 'node:fs/promises'
import { cpus, platform, release, arch } from 'node:os'
import { initializeDetour } from '../src/navmesh/detour-runtime'
import { AGENT_RADII, generateRound, ROUND_SEEDS, type Profile } from '../src/procedural/layout'
import { openRound, ROUND_MODES, type Mode, type PreparedRooms } from '../src/procedural/navigation'
import type { PassageEdit } from '../src/procedural/retained-tiles'
import { followRoundRoute, roundGateBox } from '../src/procedural/round-movement'
import { distance } from '../src/procedural/routes'
import { bakeRoom } from '../tools/navmesh/bake-procedural-room'
import versions from '../package.json'

const now = () => performance.now()
const verifyOnly = process.argv.includes('--verify-only')
const trials = verifyOnly ? 1 : 5
const repeatedQueries = 24

function percentile(values: number[], fraction: number) {
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(sorted.length * fraction) - 1)]
}

async function measure(seed: number, profile: Profile, mode: Mode, event: PassageEdit) {
  const generated = now()
  const round = generateRound(seed)
  const generationMs = now() - generated
  const opening = now()
  const nav = await openRound(round, profile, mode, rooms)
  const openMs = now() - opening
  try {
    const query = now()
    const initial = nav.plan()
    const firstRouteMs = now() - query
    if (!initial?.portals.includes(round.gatePortal) || nav.plan(round.start, round.isolated) ||
        nav.physicalGate?.() === false) throw new Error('Initial route, gate or isolation control failed.')
    const warm = Array.from({ length: repeatedQueries }, () => {
      const start = now()
      const next = nav.plan()
      if (!next) throw new Error('Repeated query returned no route.')
      return now() - start
    })
    const bot = followRoundRoute(round, profile, round.start.point, initial, false)
    bot.step(.45 / 3.5)
    const edit = now()
    nav.setGate(true, event)
    if (nav.plan()) throw new Error('Route accepted before revision commit.')
    let peakUpdateWorkMs = 0
    let updateTicks = 0
    for (;;) {
      const started = now()
      const ready = nav.update()
      peakUpdateWorkMs = Math.max(peakUpdateWorkMs, now() - started)
      updateTicks++
      if (ready) break
      if (updateTicks === 60) throw new Error('Tile updates did not settle.')
    }
    const revised = nav.plan({ deck: 0, point: bot.position })
    const replanMs = now() - edit
    if (!revised || revised.revision <= initial.revision || revised.portals.includes(round.gatePortal) ||
        nav.physicalGate?.() === true) throw new Error('Gate change produced no valid revised route.')
    const finish = followRoundRoute(round, profile, bot.position, revised, event === 'gap',
      event === 'obstacle' ? roundGateBox(round) : undefined)
    for (let step = 0; step < 1800 && !finish.complete; step++) finish.step(1 / 60)
    if (!finish.complete || distance(finish.position, round.goal.point) >= .35) throw new Error('NPC missed the target.')
    return {
      generationMs, openMs, firstRouteMs, firstUsableMs: generationMs + openMs + firstRouteMs, warm,
      replanMs, peakUpdateWorkMs, updateTicks, initialDistanceM: initial.distance, revisedDistanceM: revised.distance,
      initialPortals: initial.portals, revisedPortals: revised.portals, ...nav.counts
    }
  } finally {
    nav.dispose()
  }
}

const expStart = now()
await initializeDetour()
const detourStartupMs = now() - expStart
const profiles = Object.keys(AGENT_RADII) as Profile[]
function prepareRoom(profile: Profile) {
  const started = now()
  const mesh = bakeRoom(profile)
  const offlineBakeMs = now() - started
  return { mesh, measurements: { offlineBakeMs, navDataBytes: JSON.stringify(mesh).length } }
}
const scout = prepareRoom('scout')
const heavy = prepareRoom('heavy')
const rooms: PreparedRooms = { scout: scout.mesh, heavy: heavy.mesh }
const prepare = { scout: scout.measurements, heavy: heavy.measurements }
const rows = []
for (let seed = 0; seed < ROUND_SEEDS.length; seed++) {
  for (const profile of profiles) {
    const order = ROUND_MODES.map((_, index) => ROUND_MODES[(index + seed) % ROUND_MODES.length])
    const variants = order.flatMap(({ id }): { id: Mode; event: PassageEdit }[] => id === 'tilecache'
      ? [{ id, event: 'obstacle' }]
      : [{ id, event: 'obstacle' }, { id, event: 'gap' }])
    for (const { id, event } of variants) {
      const samples = []
      try {
        if (!verifyOnly) await measure(seed, profile, id, event)
        for (let i = 0; i < trials; i++) samples.push(await measure(seed, profile, id, event))
      } catch (error) {
        throw new Error('Procedural comparison failed: seed ' + seed + ' · ' + profile + ' · ' + id + ' · ' + event + '\n' + String(error))
      }
      const summary = {
        firstUsableP50Ms: percentile(samples.map((sample) => sample.firstUsableMs), .5),
        queryP50Ms: percentile(samples.flatMap((sample) => sample.warm), .5),
        queryP95Ms: percentile(samples.flatMap((sample) => sample.warm), .95),
        replanP50Ms: percentile(samples.map((sample) => sample.replanMs), .5),
        peakUpdateWorkMs: Math.max(...samples.map((sample) => sample.peakUpdateWorkMs))
      }
      rows.push({ seed, profile, mode: id, event, summary, samples })
    }
  }
}

const report = {
  recordedUtc: new Date().toISOString(), runtime: process.version, host: [platform(), release(), arch(), cpus()[0]?.model],
  sdk: versions.devDependencies['@dcl/sdk'], packages: versions.dependencies,
  clock: 'performance.now()', trials, repeatedQueries, detourStartupMs, prepare,
  semantics: 'Headless Node. Local search, shared portal graph and Box3D movement checks. Queued updates run immediately, so this is work time without Explorer frame or queue scheduling.',
  rows
}
await mkdir('.comparison', { recursive: true })
await writeFile(verifyOnly ? '.comparison/procedural-rounds-verification.json' : '.comparison/procedural-rounds.json',
  JSON.stringify(report, null, 2) + '\n')
console.log(rows.length + ' seed/profile/backend/event combinations reached the upper floor after closing the passage.')
