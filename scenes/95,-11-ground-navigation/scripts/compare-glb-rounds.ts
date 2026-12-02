import { mkdir, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { cpus } from 'node:os'
import templates from '../src/generated/procedural-glb'
import { initializeDetour } from '../src/navmesh/detour-runtime'
import type { Backend } from '../src/navmesh/types'
import { generateGlbRound, GLB_PHASES, GLB_SEEDS, type GlbPhase } from '../src/procedural/glb-round-layout'
import { checkGlbRound } from '../src/procedural/glb-round-navigation'

const warmups = 5
const repetitions = 25
type Timing = { bakeMs: number; queryMs: number; readyMs: number }
const rows: { backend: Backend; seed: number; phase: typeof GLB_PHASES[number]; samples: Timing[] }[] = []
const now = () => performance.now()
await initializeDetour()
for (const backend of ['navcat', 'detour'] as const) {
  for (const seed of GLB_SEEDS) {
    const round = generateGlbRound(seed)
    for (const [phase, label] of GLB_PHASES.entries()) {
      const samples = []
      for (let i = 0; i < warmups + repetitions; i++) {
        const { checks, passed, bakeMs, queryMs, readyMs } = checkGlbRound(round, phase as GlbPhase, backend, templates, now)
        if (!passed) throw new Error(JSON.stringify({ backend, seed, label, checks }))
        if (i >= warmups) samples.push({ bakeMs, queryMs, readyMs })
      }
      rows.push({ backend, seed, phase: label, samples })
    }
  }
}

const output = new URL(process.argv.includes('--record') ? '../benchmarks/recorded/' : '../.comparison/', import.meta.url)
await mkdir(output, { recursive: true })
const metadata = {
  node: process.version, platform: process.platform, arch: process.arch, cpu: cpus()[0]?.model.trim(),
  warmups, repetitions, sampleColumnsMs: ['bake', 'query', 'ready']
}
const header = JSON.stringify(metadata, null, 2).slice(0, -2)
const lines = rows.map(({ samples, ...row }) => '    ' + JSON.stringify({
  ...row, samples: samples.map(({ bakeMs, queryMs, readyMs }) =>
    [bakeMs, queryMs, readyMs].map((ms) => Number(ms.toFixed(4))))
}))
await writeFile(new URL('procedural-glb.json', output), header + ',\n  "rows": [\n' + lines.join(',\n') + '\n  ]\n}\n')

function percentile(samples: number[], fraction: number) {
  const sorted = samples.sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2)
}

console.table((['navcat', 'detour'] as const).flatMap((backend) => GLB_PHASES.map((phase) => {
  const samples = rows.filter((row) => row.backend === backend && row.phase === phase).flatMap((row) => row.samples)
  return { backend, phase, bakeP95Ms: percentile(samples.map((sample) => sample.bakeMs), .95),
    readyP95Ms: percentile(samples.map((sample) => sample.readyMs), .95),
    peakReadyMs: percentile(samples.map((sample) => sample.readyMs), 1) }
})))
