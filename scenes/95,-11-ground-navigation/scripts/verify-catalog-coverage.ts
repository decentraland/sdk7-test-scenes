import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import benchmarkInputs from '../tools/catalog/benchmark-inputs.json'
import { readExplorerEvidence } from '../tools/catalog/explorer-evidence'
import manifest from '../tools/catalog/manifest.json'
import type { CatalogResult } from '../tools/catalog/types'

type CatalogueRow = {
  id: string
  title: string
  coverage: 'specified' | 'adapted' | 'none'
  navcat: CatalogResult
  detour: CatalogResult
}

const digest = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex')
const [catalogueFile, explorerFile] = process.argv.slice(2)
if (!catalogueFile || !explorerFile || process.argv.length !== 4) {
  throw new Error('Usage: pnpm verify:coverage <full-node-catalogue.json> <explorer-evidence.json>. See docs/reproduce-catalogue.md.')
}

async function readReport(file: string, role: string) {
  try {
    return await readFile(file)
  } catch (error) {
    throw new Error('Cannot read ' + role + ' report ' + file + '. See docs/reproduce-catalogue.md. ' + String(error))
  }
}

const [nodeFile, liveFile] = await Promise.all([
  readReport(catalogueFile, 'full Node catalogue'), readReport(explorerFile, 'Explorer coverage'),
])
const node = JSON.parse(nodeFile.toString('utf8'))
const legacyArchive = Array.isArray(node)
let rows: CatalogueRow[]
if (legacyArchive) {
  if (digest(nodeFile) !== benchmarkInputs.recordedNodeSha256) {
    throw new Error('This legacy Node report is not the pinned measured archive. Re-run the catalogue with --full-evidence.')
  }
  rows = node
  console.log('Node evidence: recorded full measurement, 2026-11-25.')
} else {
  if (node?.format !== 1 || node.mode !== 'full' || !Array.isArray(node.results) ||
      !Array.isArray(node.skipped) || node.skipped.length !== 0 ||
      node.environment?.detourWasmSha256 !== benchmarkInputs.detourWasmSha256 ||
      node.movingAiSha256 !== digest(JSON.stringify(benchmarkInputs.movingAi)) ||
      (node.measuredTrials !== 0 && node.measuredTrials !== 5)) {
    throw new Error('Use the full Node catalogue with original Moving AI inputs and the pinned patched Detour. Run --full-evidence.')
  }
  const { commit, sceneDirty } = node.revision ?? {}
  const snapshot = commit === null && sceneDirty === null
  if (!snapshot && (!/^[0-9a-f]{40}$/.test(commit) || typeof sceneDirty !== 'boolean')) {
    throw new Error('Node evidence needs checkout or source snapshot provenance.')
  }
  if (node.manifestSha256 !== digest(JSON.stringify(manifest))) {
    throw new Error('The Node report was generated for a different catalogue manifest. Re-run --full-evidence.')
  }
  rows = node.results
  console.log('Node evidence (' + (node.measuredTrials ? 'measured' : 'correctness') + '): ' +
    node.capturedAt + ' with Node ' + node.environment.node + '.')
  if (snapshot) console.log('Node report provenance: downloaded source snapshot.')
  else if (sceneDirty) console.log('The Node report was captured with local scene changes.')
}
const explorer = readExplorerEvidence(JSON.parse(liveFile.toString('utf8')))
const liveCases = new Set([...explorer.local, ...explorer.multiplayer].flatMap((event) =>
  'id' in event ? [event.id] : []))
if (rows.some((row) => typeof row?.id !== 'string' || typeof row.title !== 'string')) {
  throw new Error('Each Node catalogue result needs the current case ID and title.')
}
const byId = new Map(rows.map((row) => [row.id, row]))
if (rows.length !== manifest.length || byId.size !== manifest.length) {
  throw new Error('Node catalogue has ' + byId.size + ' unique results for ' + manifest.length + ' current cases.')
}
const uncovered: string[] = []
for (const { id, title } of manifest) {
  const node = byId.get(id)
  const verdicts = [node?.navcat?.status, node?.detour?.status]
  const pass = verdicts[0] === 'pass' && (verdicts[1] === 'pass' || (id === 'E15' && verdicts[1] === 'not-applicable'))
  if (!node || (!legacyArchive && node.title !== title)) uncovered.push(id + ' ' + title + ' — current Node result missing')
  else if (!pass) uncovered.push(id + ' ' + title + ' — Node verdicts ' + verdicts.join(' / '))
  else if (node.coverage !== 'specified' && !liveCases.has(id)) uncovered.push(id + ' ' + title + ' — partial fixture without live evidence')
}

console.log('Explorer local evidence: ' + explorer.provenance.local.capturedOn + ' ' + explorer.provenance.local.client + '.')
console.log('Explorer multiplayer evidence: ' + explorer.provenance.multiplayer.capturedOn + ' ' + explorer.provenance.multiplayer.client + '.')
for (const item of uncovered) console.log(item)
console.log(manifest.length - uncovered.length + '/' + manifest.length + ' catalogue cases covered.')
if (uncovered.length) process.exitCode = 1
