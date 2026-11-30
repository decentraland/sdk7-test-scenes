import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { basename, dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const require = createRequire(import.meta.url)
const sdkTools = createRequire(require.resolve('@dcl/sdk-commands/package.json'))
const extract = sdkTools('extract-zip')
const { movingAi } = require('../tools/catalog/benchmark-inputs.json')
const output = resolve(process.env.DCL_MAPF_DATA ?? '.comparison/movingai')
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')

for (const [file, pin] of Object.entries(movingAi)) {
  const target = join(output, file)
  const existing = await readFile(target).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (existing && sha256(existing) === pin.sha256) continue
  if (existing) throw new Error(file + ' has different bytes. Use an empty DCL_MAPF_DATA directory.')
  const url = 'https://movingai.com/benchmarks/' + pin.archive
  const response = await fetch(url)
  if (!response.ok) throw new Error('Cannot download ' + url + ': HTTP ' + response.status)
  const temporary = await mkdtemp(join(tmpdir(), 'sdk7-mapf-'))
  try {
    const zip = join(temporary, 'source.zip')
    const extracted = join(temporary, 'extracted')
    await writeFile(zip, Buffer.from(await response.arrayBuffer()))
    await extract(zip, { dir: extracted })
    const matches = (await readdir(extracted, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile() && entry.name === basename(file))
    if (matches.length !== 1) throw new Error('Expected exactly one ' + file + ' in ' + url)
    const bytes = await readFile(join(matches[0].parentPath, matches[0].name))
    if (sha256(bytes) !== pin.sha256) throw new Error('Moving AI checksum mismatch for ' + file + ' from ' + url)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, bytes, { flag: 'wx' })
    console.log('Verified ' + file)
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}
console.log('Moving AI inputs ready at ' + output)
