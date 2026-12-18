import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const [floatBuild, doubleBuild, lab, compiler] = process.argv.slice(2)
assert(floatBuild && doubleBuild && lab && compiler,
  'Usage: node capture-native-scenarios.mjs <float build> <double-position build> <Ground Navigation Lab> <compiler version>')

function executable(build, target) {
  return resolve(build, process.platform === 'win32' ? `${target}.exe` : target)
}

function measuredTwice(command, args = []) {
  const first = spawnSync(command, args, { encoding: 'utf8', windowsHide: true })
  const second = spawnSync(command, args, { encoding: 'utf8', windowsHide: true })
  for (const run of [first, second]) {
    if (run.error) throw run.error
    assert.equal(run.status, 0, `${command}: ${run.stderr}${run.stdout}`)
  }
  assert.equal(first.stdout, second.stdout, `${command} returned differing evidence on repeat`)
  return first.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
}

const geometry = executable(floatBuild, 'character-mover-geometry-scenarios')
const geometryDouble = executable(doubleBuild, 'character-mover-geometry-scenarios')
const gameplay = executable(floatBuild, 'character-mover-gameplay-scenarios')
const glb = fileURLToPath(new URL('./geometry-fixtures.mjs', import.meta.url))

const floatGeometry = measuredTwice(geometry)
const doubleGeometry = measuredTwice(geometryDouble)
const doublePrecisionWitness = doubleGeometry.find(row => row.scenario === 'translated-sweep-double')
assert(floatGeometry.some(row => row.scenario === 'translated-sweep-f32') && doublePrecisionWitness,
  'Expected the default float and double-position builds respectively')

const floatGlb = measuredTwice(process.execPath, [glb, geometry, lab])
const doubleGlb = measuredTwice(process.execPath, [glb, geometryDouble, lab])
const [policy, ...gameplayScenarios] = measuredTwice(gameplay)
assert(policy.policy && gameplayScenarios.length > 0)
assert.equal(doubleGlb.length, floatGlb.length)

const sections = {
  geometryFloat: floatGeometry,
  glbFloat: floatGlb,
  gameplay: gameplayScenarios,
}
const header = {
  box3d: 'v0.1.0',
  host: `${process.platform}-${process.arch}`,
  compiler,
  identicalRecordedRuns: 2,
  geometryDouble: {
    measurementsPassed: doubleGeometry.length,
    glbMeasurementsPassed: doubleGlb.filter(row => row.status === 'pass').length,
    precisionWitness: doublePrecisionWitness,
  },
  gameplayPolicy: policy.policy,
}
console.log(JSON.stringify(header, null, 2).slice(0, -2) + ',')
for (const [index, [name, rows]] of Object.entries(sections).entries()) {
  const closing = index === Object.keys(sections).length - 1 ? ']' : '],'
  console.log(`  ${JSON.stringify(name)}: [\n${rows.map(row => `    ${JSON.stringify(row)}`).join(',\n')}\n  ${closing}`)
}
console.log('}')
