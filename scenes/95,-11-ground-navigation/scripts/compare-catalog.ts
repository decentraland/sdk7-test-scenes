import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { cpus, release } from 'node:os'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { init } from 'recast-navigation'
import packageInfo from '../package.json'
import { TRAVERSAL_CASE_REQUIREMENTS } from '../src/traversal/catalog-coverage'
import benchmarkInputs from '../tools/catalog/benchmark-inputs.json'
import recipes from '../tools/catalog/creator-recipes.json'
import manifest from '../tools/catalog/manifest.json'
import { advancedActionCases } from '../tools/catalog/advanced-actions'
import { executionCases } from '../tools/catalog/execution'
import { gridCases } from '../tools/catalog/grid'
import { groundCases } from '../tools/catalog/ground'
import { nativeRegressionCases } from '../tools/catalog/native-regressions'
import { PERFORMANCE_DOCUMENT, renderPerformanceReport, replacePerformanceReport } from '../tools/catalog/performance-report'
import { authoringRecipeCases } from '../tools/catalog/recipe-authoring'
import { creatorBehaviorCases } from '../tools/catalog/recipe-creator-behavior'
import { creatorGeometryCases } from '../tools/catalog/recipe-creator-geometry'
import { creatorOpsCases } from '../tools/catalog/recipe-creator-ops'
import { engineRecipeCases } from '../tools/catalog/recipe-engine'
import { gameplayRecipeCases } from '../tools/catalog/recipe-gameplay'
import { recipeRuntimeCases } from '../tools/catalog/recipe-runtime'
import { revisionCases } from '../tools/catalog/revisions'
import { topologyCases } from '../tools/catalog/topology'
import { timeCrowdCases } from '../tools/catalog/time-crowd'
import { missing, type CatalogCase, type CatalogResult } from '../tools/catalog/types'
import { TRAVERSAL_RUNS, runTraversalComparison } from '../tools/sdk-detour-probe/traversal-compare'

const comparisons = ['navcat', 'detour'] as const
type Backend = typeof comparisons[number]
const args = process.argv.slice(2)
const stockSmoke = args.includes('--stock-smoke')
const fullEvidence = args.includes('--full-evidence')
const verifyOnly = stockSmoke || args.includes('--verify-only')
const measuredTrials = verifyOnly ? 0 : 5
const selectedId = args.find((arg) => arg.startsWith('--case='))?.slice('--case='.length)
const detourWasm = args.find((arg) => arg.startsWith('--detour-wasm='))?.slice('--detour-wasm='.length)
const bundledFactory = 'creator/detour/src/navmesh/detour-wasm.mjs'
const updateReport = args.includes('--update-report') || args.includes('--update-readme')
if (stockSmoke && (fullEvidence || detourWasm !== undefined || selectedId !== undefined)) {
  throw new Error('--stock-smoke runs the entire built-in Node subset on stock Detour.')
}
if (fullEvidence && selectedId !== undefined) {
  throw new Error('--full-evidence needs the complete catalogue.')
}
const skipped = stockSmoke ? manifest.filter(({ id }) => benchmarkInputs.movingAiCases.includes(id)) : []
const selectedEntries = manifest.filter((entry) => !skipped.includes(entry) && (selectedId === undefined || entry.id === selectedId))
if (!selectedEntries.length) throw new Error('Unknown catalogue case: ' + selectedId)
if (selectedId !== undefined && updateReport) throw new Error('Updating the performance document requires the complete catalogue.')
if (verifyOnly && updateReport) throw new Error('Updating the performance document requires measured trials.')
const outputName = stockSmoke ? 'catalog-stock-smoke' : fullEvidence ? 'catalog-full' + (verifyOnly ? '-verification' : '')
  : verifyOnly ? 'catalog-verification' + (selectedId ? '-' + selectedId : '')
    : selectedId === undefined ? 'catalog-comparison' : 'catalog-' + selectedId
const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
process.env.DCL_MAPF_DATA ??= resolve('benchmarks/moving-ai')
function checkoutRevision() {
  const git = (...args: string[]) => execFileSync('git', ['-C', process.cwd(), ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim()
  try {
    git('ls-files', '--error-unmatch', '--', 'tools/catalog/manifest.json')
    return { commit: git('rev-parse', 'HEAD'), sceneDirty: git('status', '--porcelain', '--', '.') !== '' }
  } catch {
    return { commit: null, sceneDirty: null }
  }
}
const revision = stockSmoke || fullEvidence ? checkoutRevision() : undefined
if (fullEvidence) {
  for (const [file, { sha256: expected }] of Object.entries(benchmarkInputs.movingAi)) {
    let bytes: Buffer
    try {
      bytes = await readFile(resolve(process.env.DCL_MAPF_DATA, file))
    } catch (error) {
      throw new Error('Cannot read Moving AI input ' + file + '. Run pnpm compare:fetch-inputs. ' + String(error))
    }
    if (sha256(bytes) !== expected) throw new Error('Moving AI checksum mismatch for ' + file + '. See docs/reproduce-catalogue.md.')
  }
}
const catalogCases: CatalogCase[] = [
  ...groundCases, ...topologyCases, ...gridCases, ...revisionCases, ...nativeRegressionCases,
  ...advancedActionCases, ...executionCases, ...timeCrowdCases,
  ...authoringRecipeCases, ...recipeRuntimeCases, ...gameplayRecipeCases, ...engineRecipeCases,
  ...creatorGeometryCases, ...creatorBehaviorCases, ...creatorOpsCases
]
const implementations = new Map(catalogCases.map((entry) => [entry.id, entry]))
if (implementations.size !== catalogCases.length || catalogCases.some(({ id }) => !manifest.some((entry) => entry.id === id))) {
  throw new Error('Catalog has an unknown or duplicated implementation')
}
const indexedRecipes = new Set(recipes.map(({ caseId }) => caseId))
const listedRecipes = manifest.filter(({ catalog }) => catalog === 'recipe')
if (indexedRecipes.size !== recipes.length || indexedRecipes.size !== listedRecipes.length ||
    listedRecipes.some(({ id }) => !indexedRecipes.has(id) || !implementations.has(id))) {
  throw new Error('The recipe index, manifest and catalogue implementations disagree.')
}
const traversalRequirements = new Map(TRAVERSAL_CASE_REQUIREMENTS.map((entry) => [entry.id, entry]))
if (traversalRequirements.size !== TRAVERSAL_CASE_REQUIREMENTS.length ||
    TRAVERSAL_CASE_REQUIREMENTS.some(({ id }) => implementations.has(id) || !manifest.some((entry) => entry.id === id))) {
  throw new Error('Traversal has an unknown, duplicated, or already implemented catalog case')
}

let detourWasmHash: string | undefined
if (stockSmoke) {
  const require = createRequire(import.meta.url)
  const wrapper = createRequire(require.resolve('recast-navigation'))
  const core = createRequire(wrapper.resolve('@recast-navigation/core'))
  const { default: factory } = await import(pathToFileURL(core.resolve('@recast-navigation/wasm')).href)
  await init(factory)
} else if (detourWasm !== undefined) {
  if (!detourWasm) throw new Error('--detour-wasm= requires a path to a WASM module factory.')
  const path = resolve(detourWasm)
  detourWasmHash = sha256(await readFile(path))
  if (fullEvidence && detourWasmHash !== benchmarkInputs.detourWasmSha256) {
    throw new Error('Expected patched Detour SHA-256 ' + benchmarkInputs.detourWasmSha256 + ', got ' + detourWasmHash)
  }
  const { default: factory } = await import(pathToFileURL(path).href)
  if (typeof factory !== 'function') throw new Error('The Detour WASM module must export a default factory.')
  await init(factory)
} else {
  detourWasmHash = sha256(await readFile(bundledFactory))
  if (fullEvidence && detourWasmHash !== benchmarkInputs.detourWasmSha256) {
    throw new Error('Bundled Detour factory does not match the catalogue pin.')
  }
  await init()
}
function measureTraversal(record: typeof TRAVERSAL_RUNS[number]) {
  const start = performance.now()
  try {
    const result = runTraversalComparison(record, () => performance.now())
    return { ...result, wallMs: performance.now() - start }
  } catch (error) {
    return {
      backend: record.backend, scenario: record.scenario.id, variant: record.variant.id, verdict: 'error',
      detail: String(error), ticks: 0, wallMs: performance.now() - start
    }
  }
}

const requiredTraversal = TRAVERSAL_CASE_REQUIREMENTS.filter(({ id }) => selectedEntries.some((entry) => entry.id === id))
const traversalRecords = TRAVERSAL_RUNS.filter((record) =>
  record.backend !== 'reference' && requiredTraversal.some((item) =>
    item.scenario === record.scenario.id && item.variants.includes(record.variant.id)))
const traversal = Array.from({ length: measuredTrials + 1 }, (_, index) =>
  (index % 2 ? [...traversalRecords].reverse() : traversalRecords).map(measureTraversal))

function traversalOutcome(backend: Backend, required: typeof TRAVERSAL_CASE_REQUIREMENTS[number]): CatalogResult {
  const trials = traversal.map((records) => records.filter((run) =>
    run.scenario === required.scenario && run.backend === backend && required.variants.includes(run.variant)))
  const initial = trials[0]
  const missingVariants = required.variants.filter((variant) => !initial.some((run) => run.variant === variant))
  if (missingVariants.length) return missing('Missing required variants: ' + missingVariants.join(', '))
  if (initial.length !== required.variants.length) return { status: 'fail', detail: 'Duplicated required traversal result.' }
  const failedVariants = trials.flat().filter((run) => run.verdict !== 'pass')
  return {
    status: failedVariants.some((run) => run.verdict === 'error') ? 'error' : failedVariants.length ? 'fail' : 'pass',
    detail: failedVariants.length ? 'Failed required variants: ' + failedVariants.map((run) => run.variant + ' (' + run.detail + ')').join(', ')
      : 'Passed required variants: ' + required.variants.join(', '),
    metrics: { ticks: initial.reduce((sum, run) => sum + run.ticks, 0), variants: initial.length },
    ...(!verifyOnly && {
      performance: { scope: 'required variants', samplesMs: trials.slice(1).map((runs) => runs.reduce((sum, run) => sum + run.wallMs, 0)) }
    })
  }
}

async function measureCase(test: CatalogCase, backend: Backend) {
  const start = performance.now()
  let result: CatalogResult
  try {
    result = await test.run(backend)
  } catch (error) {
    result = { status: 'error', detail: String(error) }
  }
  return { result, wallMs: performance.now() - start }
}

async function measurePair(test: CatalogCase): Promise<Record<Backend, CatalogResult>> {
  const trials: Record<Backend, Awaited<ReturnType<typeof measureCase>>[]> = { navcat: [], detour: [] }
  for (let index = 0; index <= measuredTrials; index++) {
    const order = index % 2 ? [...comparisons].reverse() : comparisons
    for (const backend of order) {
      if (['unsupported', 'not-applicable', 'missing'].includes(trials[backend][0]?.result.status)) continue
      trials[backend].push(await measureCase(test, backend))
    }
  }
  function outcome(backend: Backend): CatalogResult {
    const [warmup, ...measured] = trials[backend]
    if (!measured.length) return warmup.result
    const failure = trials[backend].find(({ result }) => result.status !== 'pass')
    return {
      ...(failure ?? measured[0]).result,
      performance: {
        scope: 'full case',
        samplesMs: measured.map(({ wallMs }) => wallMs),
        ...(measured.some(({ result }) => result.metrics) && {
          sampleMetrics: measured.map(({ result }) => result.metrics ?? {})
        })
      }
    }
  }
  return { navcat: outcome('navcat'), detour: outcome('detour') }
}

type ReportRow = typeof manifest[number] & {
  layer: CatalogCase['layer'] | 'missing'
  coverage: string
} & Record<typeof comparisons[number], CatalogResult>
const report: ReportRow[] = []
for (const entry of selectedEntries) {
  const test = implementations.get(entry.id)
  const required = traversalRequirements.get(entry.id)
  const layer: ReportRow['layer'] = test?.layer ?? (required ? 'integration' : 'missing')
  const coverage = test ? test.coverage ?? 'specified' : required ? required.coverage ?? 'adapted' : 'none'
  function outcome(backend: Backend): CatalogResult {
    return required ? traversalOutcome(backend, required) : missing('No test registered for this catalog case.')
  }
  const results = test ? await measurePair(test) : { navcat: outcome('navcat'), detour: outcome('detour') }
  const row = { ...entry, layer, coverage, ...results }
  report.push(row)
  const statuses = comparisons.map((id) => row[id].status)
  if (statuses.some((status) => status !== 'pass')) {
    console.log(entry.id + ' ' + entry.title + ': ' + statuses.join(' / '))
  }
}

await mkdir('.comparison', { recursive: true })
const evidence = stockSmoke || fullEvidence ? {
  format: 1,
  mode: stockSmoke ? 'stock-smoke' : 'full',
  manifestSha256: sha256(JSON.stringify(manifest)),
  ...(fullEvidence && { movingAiSha256: sha256(JSON.stringify(benchmarkInputs.movingAi)) }),
  capturedAt: new Date().toISOString(),
  revision,
  environment: { node: process.version, platform: process.platform, arch: process.arch, os: release(), cpu: cpus()[0]?.model,
    navcat: packageInfo.dependencies.navcat, detour: packageInfo.dependencies['recast-navigation'],
    detourWasmSha256: detourWasmHash ?? null },
  measuredTrials,
  skipped,
  results: report,
} : report
await writeFile('.comparison/' + outputName + '.json', JSON.stringify(evidence, null, 2) + '\n')
if (!verifyOnly) {
  const performanceReport = renderPerformanceReport(report, measuredTrials, detourWasmHash)
  await writeFile('.comparison/' + (fullEvidence ? 'catalog-full-performance' : selectedId === undefined ? 'catalog-performance' : outputName) + '.md', performanceReport + '\n')
  if (updateReport) {
    const document = await readFile(PERFORMANCE_DOCUMENT, 'utf8')
    await writeFile(PERFORMANCE_DOCUMENT, replacePerformanceReport(document, performanceReport))
  }
}
if (stockSmoke) console.log('Stock Node smoke: ' + report.length + '/' + manifest.length + ' cases run; ' +
  skipped.length + ' require original Moving AI inputs. Live SDK7 evidence is separate.')
for (const backend of comparisons) {
  const counts = Object.fromEntries(['pass', 'fail', 'unsupported', 'not-applicable', 'missing', 'error'].map((status) => [
    status, report.filter((row) => row[backend].status === status).length
  ]))
  console.log(backend, counts)
}
const expectedStockUnsupported = new Set(['E14', 'RECIPE-PORTAL-WALL'])
const invalid = stockSmoke || fullEvidence ? report.filter(({ id, navcat, detour }) =>
  navcat.status !== 'pass' || !(detour.status === 'pass' || (id === 'E15' && detour.status === 'not-applicable') ||
    (stockSmoke && expectedStockUnsupported.has(id) && detour.status === 'unsupported')))
  : report.filter((row) => comparisons.some((backend) => ['fail', 'missing', 'error'].includes(row[backend].status)))
if (invalid.length) {
  console.error('Unexpected catalogue results: ' + invalid.map(({ id, title }) => id + ' ' + title).join(', '))
  process.exitCode = 1
}
