import { readFileSync } from 'node:fs'
import { checkWidthRoute, widthInput, widthStart, WIDTH_GOAL, WIDTH_RADII, WIDTH_STEPS } from '../src/procedural/planar-width'
import { openWidthMap, WIDTH_MODES } from '../src/procedural/planar-width-navigation'
import { readDotsNavReplay, type DotsNavReplay } from '../src/procedural/dotsnav-replay'

if (process.argv[2] === '--fixture') {
  console.log(JSON.stringify(widthInput()))
} else {
  const nativePath = process.argv[2]
  const repetitions = Number(process.argv[3] ?? 21)
  if (!Number.isInteger(repetitions) || repetitions < 2) throw new Error('Expected at least two repetitions including warmup.')
  const p95 = (samples: number[]) => samples.slice(1).sort((a, b) => a - b)[Math.ceil((samples.length - 1) * .95) - 1]
  const rows = []
  for (const mode of WIDTH_MODES) {
    for (const [profile, radius] of Object.entries(WIDTH_RADII)) {
      const samples = WIDTH_STEPS.map(() => ({ edits: [] as number[], queries: [] as number[] }))
      let observed = []
      for (let iteration = 0; iteration < repetitions; iteration++) {
        const start = performance.now()
        const map = await openWidthMap(mode, radius, WIDTH_STEPS[0])
        let updateTime = performance.now() - start
        observed = []
        try {
          for (const [step, width] of WIDTH_STEPS.entries()) {
            const sample = samples[step]
            if (step > 0) {
              const before = performance.now()
              map.setWidth(width)
              updateTime = performance.now() - before
            }
            sample.edits.push(updateTime)
            const before = performance.now()
            const route = map.route(widthStart(step), WIDTH_GOAL)
            sample.queries.push(performance.now() - before)
            observed.push({ ...checkWidthRoute(route.points, width, radius, widthStart(step)), status: route.status })
          }
        } finally {
          map.dispose()
        }
      }
      rows.push(...observed.map((row, step) => ({
        mode, profile, step, width: WIDTH_STEPS[step], ...row,
        updateP95Ms: p95(samples[step].edits), queryP95Ms: p95(samples[step].queries)
      })))
    }
  }
  const dotsnav = nativePath ? readDotsNavReplay(JSON.parse(readFileSync(nativePath, 'utf8')) as DotsNavReplay) : undefined
  console.log(JSON.stringify({ repetitions: repetitions - 1, rows, dotsnav }, null, 2))
}
