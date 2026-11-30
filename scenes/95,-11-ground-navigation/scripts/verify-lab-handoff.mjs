import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const history = 'benchmarks/recorded/history'
const documentation = 'docs/research'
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
  for (const { path: file, sha256, byteLength } of records) {
    const target = localFile(base, file, 'File inventory')
    if (!target) continue
    const bytes = readFileSync(target)
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
      failures.push(`${file}: SHA-256 mismatch`)
    }
    if (byteLength !== undefined && bytes.length !== byteLength) failures.push(`${file}: byte count mismatch`)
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

const research = readJson(`${documentation}/source-inventory.json`).files
const reconciled = readJson(`${documentation}/reconciled/source-inventory.json`)
const discussions = readJson(`${documentation}/discussions/source-inventory.json`)
const tools = readJson(`${documentation}/tool-snapshots/source-inventory.json`)
verifyFiles('.', [...research, ...reconciled.files, ...discussions, ...tools.filter(record => record.sha256)])
for (const record of reconciled.sources) {
  for (const file of record.paths) localFile('.', file.split('#', 1)[0], record.source)
}
for (const record of tools) {
  if (!record.sha256) localFile('.', record.path, record.source)
}

const reports = [
  ...readJson(`${history}/source-archives.json`),
  ...readJson(`${history}/local-reports.json`).records,
]
verifyFiles(history, reports)
const reportPaths = new Set(reports.map(record => record.path))
if (reports.length !== reportPaths.size) failures.push('Historical report manifests contain duplicate paths')
for (const dir of ['initial', 'supplemental', 'experiments']) {
  const files = readdirSync(path.join(root, history, dir), { recursive: true })
  for (const file of files.filter(name => name.endsWith('.json'))) {
    const report = `${dir}/${file.split(path.sep).join('/')}`
    if (!reportPaths.has(report)) failures.push(`${report}: absent from historical report manifests`)
  }
}

const provenance = readJson(`${history}/provenance.json`)
for (const file of reportPaths) {
  const record = provenance.reports[file]
  if (!record) {
    failures.push(`${file}: missing historical provenance`)
    continue
  }
  if (!Object.hasOwn(provenance.methods, record.method)) failures.push(`${file}: unknown method ${record.method}`)
  for (const input of record.inputs) localFile(history, input.split('#', 1)[0], `${file} input`)
  if (record.revision !== null && (!record.revision.commit || !record.revision.title)) {
    failures.push(`${file}: source revision needs both commit and title, or null`)
  }
  if (!Object.hasOwn(record, 'versions') || !Object.hasOwn(record, 'capturedAt')) {
    failures.push(`${file}: report versions and capture date must be recorded or explicitly unknown`)
  }
}
for (const file of Object.keys(provenance.reports)) {
  if (!reportPaths.has(file)) failures.push(`${file}: historical provenance has no report`)
}
for (const [name, method] of Object.entries(provenance.methods)) {
  for (const reference of method.references) localFile(history, reference.split('#', 1)[0], `${name} method`)
}

const manifest = new Map(readJson('tools/catalog/manifest.json').map(record => [record.id, record]))
const recipes = readJson('tools/catalog/creator-recipes.json')
const recipeIds = new Set()
const cookbook = readFileSync(path.join(root, 'docs/recipes.md'), 'utf8')
const performance = readFileSync(path.join(root, 'docs/performance.md'), 'utf8')
const measured = new Set(readJson('benchmarks/recorded/catalog-full.json').results.map(result => result.id))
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
  if (!performance.includes(`| ${label} |`) || !measured.has(id)) {
    failures.push(`${label}: missing saved performance row or measured output`)
  }
}
for (const record of manifest.values()) {
  if (record.catalog === 'recipe' && !recipeIds.has(record.id)) {
    failures.push(`${record.id} ${record.title}: missing in recipe index`)
  }
}

const handoffDocuments = [
  'README.md', 'creator/README.md', 'docs/lab.md', 'docs/recipes.md', 'docs/performance.md',
  'docs/coverage-audit.md', 'docs/htn-delivery.md', 'docs/reproduce-catalogue.md',
  'benchmarks/recorded/README.md', `${history}/README.md`, 'tools/explorer/README.md',
  ...readdirSync(path.join(root, documentation), { recursive: true })
    .filter(file => file.endsWith('.md'))
    .map(file => path.join(documentation, file)),
]
for (const file of handoffDocuments) verifyLinks(file)

if (failures.length) {
  console.error(failures.join('\n'))
  process.exitCode = 1
} else {
  console.log(`Verified ${recipeIds.size} recipes, ${reportPaths.size} historical reports and ${handoffDocuments.length} handoff documents`)
}
