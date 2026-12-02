import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { openDeliveryMap } from '../src/recipes/delivery/map'
import { createDeliveryRun, DELIVERY_CASES, verifyDeliveryRun, type DeliveryCase } from '../src/recipes/delivery/run'

const clock = () => performance.now()
const trials = 24
const p95 = (values: number[]) => values.slice().sort((a, b) => a - b)[Math.ceil(values.length * .95) - 1]

function measure(map: Awaited<ReturnType<typeof openDeliveryMap>>, variant: DeliveryCase) {
  const run = createDeliveryRun(map, variant, clock)
  const steps = []
  try {
    for (let i = 0; i < 420 && !run.done; i++) {
      const started = clock()
      run.step(.05)
      steps.push(clock() - started)
    }
    verifyDeliveryRun(run, variant)
    return {
      metrics: run.metrics, outcome: run.outcome, delivered: run.delivered, profile: run.profile,
      trace: run.trace, peakTickMs: Math.max(0, ...steps)
    }
  } finally {
    run.dispose()
  }
}

const rows = []
for (const backend of ['navcat', 'detour'] as const) {
  const initial = clock()
  const map = await openDeliveryMap(backend)
  const mapPreparationMs = clock() - initial
  try {
    for (const variant of DELIVERY_CASES) {
      measure(map, variant)
      const samples = Array.from({ length: trials }, () => measure(map, variant))
      const summary = {
        backend, variant: variant.id, profile: samples[0].profile, mapPreparationMs, outcome: samples[0].outcome,
        seconds: samples[0].metrics.seconds, resumeSeconds: samples[0].metrics.resumeSeconds,
        planP95Ms: p95(samples.map(({ metrics }) => metrics.planMs)),
        queryP95Ms: p95(samples.map(({ metrics }) => metrics.queryMs)),
        peakTickP95Ms: p95(samples.map(({ peakTickMs }) => peakTickMs)),
        claims: samples[0].metrics.claims, releases: samples[0].metrics.releases,
        staleRejected: samples[0].metrics.staleRejected, wrongFloorRejected: samples[0].metrics.wrongFloorRejected,
        partialRejected: samples[0].metrics.partialRejected
      }
      rows.push({ ...summary, samples })
      console.log(JSON.stringify(summary))
    }
  } finally {
    map.dispose()
  }
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/htn-delivery.json', JSON.stringify({
  host: { platform: process.platform, arch: process.arch, runtime: process.version, cpu: cpus()[0]?.model },
  trials, rows
}, null, 2) + '\n')
