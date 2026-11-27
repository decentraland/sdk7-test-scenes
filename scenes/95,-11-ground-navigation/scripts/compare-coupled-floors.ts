import { mkdir, writeFile } from 'node:fs/promises'
import { createCoupledRun } from '../src/procedural/coupled-run'
import { COUPLED_BACKENDS, openCoupledTopology } from '../src/procedural/coupled-topology'

const trials = 20
const report = []
const p95 = (samples: number[]) => samples.slice().sort((a, b) => a - b)[Math.ceil(samples.length * .95) - 1]
for (const backend of COUPLED_BACKENDS) {
  for (const reverse of [false, true]) {
    const samples = []
    for (let trial = 0; trial <= trials; trial++) {
      const start = performance.now()
      const nav = await openCoupledTopology(backend)
      try {
        const run = createCoupledRun(nav, reverse)
        const ready = performance.now()
        run.walk(.35)
        const updatesMs = []
        while (run.phase < 6) {
          const before = performance.now()
          run.advance()
          updatesMs.push(performance.now() - before)
          run.walk(.24)
        }
        const beforeFullBake = performance.now()
        const reference = run.checkFullBake()
        const fullBakeMs = performance.now() - beforeFullBake
        for (let i = 0; i < 300 && run.arrivals < 3; i++) run.walk(.05)
        if (run.revision !== 2 || run.arrivals !== 3 || run.staleRejected !== 1 || !run.held) {
          throw new Error('Coupled floors failed for ' + backend)
        }
        if (trial > 0) samples.push({
          prepareMs: ready - start,
          editWorkMs: updatesMs.reduce((sum, time) => sum + time, 0),
          longestUpdateMs: Math.max(...updatesMs),
          updatesMs, fullBakeMs, reference,
          revision: run.revision, arrivals: run.arrivals, staleRejected: run.staleRejected
        })
      } finally {
        nav.dispose()
      }
    }
    const summary = {
      backend, order: reverse ? 'lower-first' : 'upper-first',
      prepareP95Ms: p95(samples.map(({ prepareMs }) => prepareMs)),
      editWorkP95Ms: p95(samples.map(({ editWorkMs }) => editWorkMs)),
      longestUpdateP95Ms: p95(samples.map(({ longestUpdateMs }) => longestUpdateMs)),
      fullBakeP95Ms: p95(samples.map(({ fullBakeMs }) => fullBakeMs)),
      samples
    }
    report.push(summary)
    const { samples: _, ...output } = summary
    console.log(JSON.stringify(output))
  }
}
await mkdir('.comparison', { recursive: true })
await writeFile('.comparison/coupled-floors.json', JSON.stringify({
  platform: process.platform, runtime: process.version, trials, report
}, null, 2) + '\n')
