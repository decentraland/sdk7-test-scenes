import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const fixtures = 'benchmarks/recorded/fixtures'
const recorded = 'benchmarks/recorded'
const failures = []

function localFile(from, reference, context) {
  if (typeof reference !== 'string' || !reference || path.isAbsolute(reference) || reference.includes('\\')) {
    failures.push(`${context}: invalid local path`)
    return
  }
  const target = path.resolve(root, from, reference)
  const relative = path.relative(root, target)
  if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)) {
    failures.push(`${context}: path leaves the scene: ${reference}`)
    return
  }
  try {
    statSync(target)
    return target
  } catch {
    failures.push(`${context}: missing ${reference}`)
  }
}

function readJson(name) {
  return JSON.parse(readFileSync(path.join(root, name), 'utf8').replace(/^\uFEFF/, ''))
}

function verifyFiles(base, records) {
  for (const { path: file, sha256, bytes: expectedBytes } of records) {
    const target = localFile(base, file, 'File inventory')
    if (!target) continue
    const bytes = readFileSync(target)
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      failures.push(`${file}: SHA-256 mismatch`)
    }
    if (expectedBytes !== undefined && bytes.length !== expectedBytes) failures.push(`${file}: byte count mismatch`)
    if (path.extname(file) === '.json') JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''))
  }
}

function verifyLinks(file) {
  const source = readFileSync(path.join(root, file), 'utf8')
  const inlineLinks = /\[[^\]\r\n]+\]\(\s*(<[^>\r\n]+>|[^\s)\r\n]+)\s*\)/g
  const referenceLinks = /^ {0,3}\[[^\]\r\n]+\]:[ \t]+(<[^>\r\n]+>|[^\s\r\n]+)/gm
  for (const [, value] of [...source.matchAll(inlineLinks), ...source.matchAll(referenceLinks)]) {
    const reference = value.replace(/^<|>$/g, '').split('#', 1)[0]
    if (!reference) continue
    if (/^(?:file:|[a-z]:[\\/])/i.test(reference)) {
      failures.push(`${file}: workstation-only link`)
      continue
    }
    if (/^[a-z][a-z0-9+.-]*:/i.test(reference)) continue
    localFile(path.dirname(file), decodeURIComponent(reference), file)
  }
}

const fixtureInventory = readJson(fixtures + '/manifest.json')
verifyFiles(fixtures, fixtureInventory)
const fixturePaths = new Set(fixtureInventory.map(record => record.path))
if (fixturePaths.size !== fixtureInventory.length) failures.push('Fixture inventory contains duplicate paths')
for (const file of readdirSync(path.join(root, fixtures), { recursive: true })) {
  const relative = file.split(path.sep).join('/')
  if (relative.endsWith('.json') && relative !== 'manifest.json' && !fixturePaths.has(relative)) {
    failures.push(relative + ': absent from fixture inventory')
  }
}

const cases = readJson('tools/catalog/manifest.json')
const manifest = new Map(cases.map(record => [record.id, record]))
const benchmarkInputs = readJson('tools/catalog/benchmark-inputs.json')
const report = readJson(recorded + '/catalog-full.json')
const performance = readFileSync(path.join(root, recorded, 'catalog-full-performance.md'), 'utf8')
const rows = new Map(report.results.map(record => [record.id, record]))
verifyFiles('.', [{ path: 'creator/detour/src/navmesh/detour-wasm.mjs', sha256: benchmarkInputs.detourWasmSha256 }])

const sha256Json = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')
if (report.format !== 1 || report.mode !== 'full' || report.measuredTrials !== 5 || report.skipped.length ||
    report.manifestSha256 !== sha256Json(cases) ||
    report.movingAiSha256 !== sha256Json(benchmarkInputs.movingAi) ||
    report.environment.detourWasmSha256 !== benchmarkInputs.detourWasmSha256) {
  failures.push('The saved catalogue must be a measured run with the current cases, inputs and patched Detour')
}
if (manifest.size !== cases.length || rows.size !== report.results.length || rows.size !== manifest.size) {
  failures.push('Catalogue or report contains missing or duplicate cases')
}
if (!performance.includes(report.capturedAt.slice(0, 10)) ||
    !performance.includes(report.environment.detourWasmSha256)) {
  failures.push('The performance table must match the saved catalogue date and Detour factory')
}
if (!/^[a-f0-9]{40}$/.test(report.revision?.commit ?? '') || report.revision.sceneDirty !== false ||
    !performance.includes('Source checkout `' + report.revision.commit + '` (clean scene).')) {
  failures.push('The saved catalogue and table must name the same clean source checkout')
}
for (const { id, title } of manifest.values()) {
  if (rows.get(id)?.title !== title || !performance.includes('| ' + id + ' ' + title.replace(/\|/g, '\\|') + ' |')) {
    failures.push(id + ' ' + title + ': missing in the saved catalogue or its performance table')
  }
}

const recipes = readJson('tools/catalog/creator-recipes.json')
const recipeIds = new Set()
const cookbook = readFileSync(path.join(root, 'docs/recipes.md'), 'utf8')
for (const recipe of recipes) {
  const id = recipe.caseId
  const record = manifest.get(id)
  const label = record ? `${id} ${record.title}` : id
  if (recipeIds.has(id)) failures.push(`${label}: duplicate recipe entry`)
  recipeIds.add(id)
  if (record?.catalog !== 'recipe') failures.push(`${label}: missing recipe in the catalogue manifest`)
  if (!recipe.expect?.trim() || !recipe.control?.trim() || !recipe.source?.length) {
    failures.push(`${label}: recipe needs an expectation, adverse control and source files`)
  }
  for (const file of recipe.source ?? []) localFile('.', file, label)
  if (!cookbook.includes(`#### ${label}`)) failures.push(`${label}: missing cookbook heading`)
}
for (const record of manifest.values()) {
  if (record.catalog === 'recipe' && !recipeIds.has(record.id)) {
    failures.push(`${record.id} ${record.title}: missing in recipe index`)
  }
}

const handoffDocuments = [
  'README.md', 'creator/README.md', 'creator/navcat/README.md', 'creator/detour/README.md',
  recorded + '/README.md', fixtures + '/README.md', 'tools/explorer/README.md',
  ...readdirSync(path.join(root, 'docs'), { recursive: true })
    .filter(file => file.endsWith('.md'))
    .map(file => path.join('docs', file)),
]
for (const file of handoffDocuments) verifyLinks(file)

if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Verified ${manifest.size} measured catalogue cases, ${recipeIds.size} recipes, ${fixturePaths.size} reference fixtures and ${handoffDocuments.length} handoff documents`)
}
