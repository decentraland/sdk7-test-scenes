import { mkdir, writeFile } from 'node:fs/promises'
import { cpus } from 'node:os'
import { COUPLED_BACKENDS } from '../src/procedural/coupled-topology'
import { runCoupledWorkerFixture } from '../tools/catalog/coupled-floor-workers'
import { createRevisionWorkers } from '../tools/catalog/revision-workers'

const trials = 20
const p95 = (samples: number[]) => samples.slice().sort((a, b) => a - b)[Math.ceil(samples.length * .95) - 1]
const report = []
for (const backend of COUPLED_BACKENDS) {
  const workers = createRevisionWorkers(backend)
  try {
    for (const reverse of [false, true]) {
      await runCoupledWorkerFixture(backend, workers, reverse)
      const samples = []
      for (let trial = 0; trial < trials; trial++) samples.push(await runCoupledWorkerFixture(backend, workers, reverse))
      const summary = {
        backend, order: reverse ? 'lower-first' : 'upper-first',
        prepareP95Ms: p95(samples.map((row) => row.prepareMs)),
        editToRouteP95Ms: p95(samples.map((row) => row.editToRouteMs)),
        awaitTotalP95Ms: p95(samples.map((row) => row.stages.reduce((sum, stage) => sum + stage.awaitMs, 0))),
        peakApplyP95Ms: p95(samples.map((row) => Math.max(...row.stages.map((stage) => stage.applyMs)))),
        publishStageP95Ms: p95(samples.map((row) => row.stages[row.stages.length - 1].applyMs)),
        fullBakeP95Ms: p95(samples.map((row) => row.fullBakeMs)),
        tilesByReply: samples[0].completions.map(({ tiles, availableTiles }) => [tiles, availableTiles])
      }
      report.push({ ...summary, samples })
      console.log(JSON.stringify(summary))
    }
  } finally {
    await workers.dispose()
  }
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/coupled-workers.json', JSON.stringify({
  host: { platform: process.platform, arch: process.arch, runtime: process.version, cpu: cpus()[0]?.model },
  trials, report
}, null, 2) + '\n')
