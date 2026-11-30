import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { prepareExplorerEvidence } from '../tools/catalog/explorer-evidence'

const [localFile, multiplayerFile, provenanceFile, outputFile] = process.argv.slice(2)
if (!localFile || !multiplayerFile || !provenanceFile || !outputFile || process.argv.length !== 6) {
  throw new Error('Usage: pnpm prepare:explorer-evidence <local-events.json> <multiplayer-events.json> <provenance.json> <output.json>')
}
const [local, multiplayer, metadata] = await Promise.all([localFile, multiplayerFile, provenanceFile].map((file) => readFile(file)))
const source = JSON.parse(metadata.toString('utf8'))
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
const evidence = prepareExplorerEvidence(JSON.parse(local.toString('utf8')), JSON.parse(multiplayer.toString('utf8')), {
  local: { ...source.local, rawSha256: digest(local) },
  multiplayer: { ...source.multiplayer, rawSha256: digest(multiplayer) },
})
await writeFile(outputFile, JSON.stringify(evidence, null, 2) + '\n')
console.log('Wrote Explorer coverage evidence with separate local and multiplayer provenance to ' + outputFile)
