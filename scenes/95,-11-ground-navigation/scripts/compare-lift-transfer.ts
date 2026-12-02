import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { LIFT_MODES, LIFT_SCHEDULE, LIFT_TICK_SECONDS, type LiftMode } from '../src/procedural/lift-transfer-layout'
import { openLiftRun } from '../src/procedural/lift-transfer'
import type { Backend } from '../src/navmesh/types'
import { earliestLiftArrival } from '../tools/catalog/lift-transfer-oracle'

const trials = 20
const clock = () => performance.now()
const p95 = (values: number[]) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]

async function measure(backend: Backend, mode: LiftMode) {
  const run = await openLiftRun(backend, mode, clock)
  const beforeReference = clock()
  const oracleArrivals = run.decisions.map(({ walking, occupied }) => earliestLiftArrival(LIFT_SCHEDULE, walking, occupied) ?? null)
  const oracleMs = clock() - beforeReference
  for (const [index, { arrival }] of run.decisions.entries()) {
    if ((arrival ?? null) !== oracleArrivals[index]) throw new Error('Transfer plan differs from the reference timeline.')
  }
  const frameMs = []
  for (let tick = 0; tick <= run.endTick; tick += .125) {
    const before = clock()
    run.frame(tick)
    frameMs.push(clock() - before)
  }
  return {
    bakeMs: run.bakeMs, planMs: run.planMs, oracleMs, sampledFrames: frameMs.length, frameP95Ms: p95(frameMs),
    walking: run.decisions.map(({ walking }) => walking), oracleArrivals, reservations: run.reserved,
    riders: run.riders.map(({ outcome, arrival, waitTicks, plan }) => ({
      outcome, arrivalSeconds: arrival === undefined ? null : arrival * LIFT_TICK_SECONDS,
      waitSeconds: waitTicks * LIFT_TICK_SECONDS, plan: plan ?? null
    }))
  }
}

const rows = []
for (const backend of ['navcat', 'detour'] as const) {
  for (const mode of LIFT_MODES) {
    await measure(backend, mode)
    const samples = []
    for (let i = 0; i < trials; i++) samples.push(await measure(backend, mode))
    const summary = {
      backend, mode, bakeP95Ms: p95(samples.map(({ bakeMs }) => bakeMs)),
      planP95Ms: p95(samples.map(({ planMs }) => planMs)),
      oracleP95Ms: p95(samples.map(({ oracleMs }) => oracleMs)),
      frameP95Ms: p95(samples.map(({ frameP95Ms }) => frameP95Ms)),
      riders: samples[0].riders.map(({ plan, ...outcome }) => outcome)
    }
    console.log(JSON.stringify(summary))
    rows.push({ ...summary, samples })
  }
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/lift-transfer.json', JSON.stringify({
  host: { platform: process.platform, arch: process.arch, runtime: process.version, cpu: cpus()[0]?.model },
  tickSeconds: LIFT_TICK_SECONDS, schedule: LIFT_SCHEDULE, trials, rows
}, null, 2) + '\n')
