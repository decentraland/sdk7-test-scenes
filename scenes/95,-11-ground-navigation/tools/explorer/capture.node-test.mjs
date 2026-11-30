import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, rmdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { main } from './capture.mjs'
import { archiveEvents, checkEvents, getPreset } from './presets.mjs'
import { decodeResponse, parseSceneLogs } from './scene-logs.mjs'

const quiet = () => undefined
const here = new URL('../../benchmarks/recorded/history/', import.meta.url)
const envelope = (text) => ({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text }] } })
const logWindow = [
  'latestSeq=13 returned=3',
  '#11 status update without evidence',
  '#12 [navmesh-two-floors] {"backend":"detour","status":"pass","metrics":{"finalY":3.1}}',
  '#13 [ground-recipe] {"id":"unrelated-case","status":"fail"}',
].join('\r\n')

test('Unity response keeps chronology and ignores unrelated console rows', () => {
  const json = JSON.stringify(envelope(logWindow))
  const stream = 'data: {"jsonrpc":"2.0","method":"notifications/progress"}\n\ndata: ' + json + '\n\n'
  for (const [payload, isStream] of [[json, false], [stream, true]]) {
    const result = parseSceneLogs(decodeResponse(payload, isStream), getPreset('glb-kits'), 10)
    assert.deepEqual(result.sequence, { after: 10, first: 11, last: 13, latest: 13, returned: 3 })
    assert.deepEqual(result.issues, [])
    assert.deepEqual(result.events.map(({ seq, data }) => [seq, data.backend]), [[12, 'detour']])
  }
})

test('capture detects a dropped prefix rather than accepting a partial window', () => {
  const result = parseSceneLogs(logWindow, getPreset('glb-kits'), 8)
  assert.equal(result.events.length, 1)
  assert.match(result.issues[0], /missed events after the requested cursor/)
  assert.match(parseSceneLogs('latestSeq=7 returned=0\n', {}, 12).issues[0], /ahead/)
  assert.throws(() => parseSceneLogs('#12 [navmesh-two-floors] {"backend":"detour"}', getPreset('glb-kits'), 11),
    /did not return sequence metadata/)
})

test('only the read-only tool is called and an existing output is protected', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nav-explorer-capture-'))
  const out = join(directory, 'capture.json')
  const request = async (url, { body, method, redirect }) => {
    assert.equal(url, 'http://127.0.0.1:8123/unity-explorer-mcp')
    assert.equal(method, 'POST')
    assert.equal(redirect, 'error')
    assert.deepEqual(JSON.parse(body), {
      jsonrpc: '2.0', id: 1, method: 'tools/call',
      params: { name: 'get_scene_logs', arguments: { limit: 500, sinceSeq: 10 } },
    })
    return Response.json(envelope(logWindow))
  }
  try {
    const args = ['--preset', 'glb-kits', '--port', '8123', '--since', '10', '--out', out,
      '--select', 'backend=detour', '--expect-count', '1', '--renderer', 'd3d12']
    assert.equal(await main(args, quiet, request), 0)
    const report = JSON.parse(await readFile(out, 'utf8'))
    assert.equal(report.provenance.renderer, 'd3d12')
    assert.equal(report.source.kind, 'unity-mcp')
    assert.match(report.source.sha256, /^[0-9a-f]{64}$/)
    assert.equal(report.events.length, 1)
    await assert.rejects(() => main(args, quiet, request), { code: 'EEXIST' })
  } finally {
    await rm(out, { force: true })
    await rmdir(directory)
  }
})

test('cursor uses the last returned entry and cannot skip a later concurrent log', async () => {
  const request = async (_url, { body }) => {
    assert.deepEqual(JSON.parse(body).params.arguments, { limit: 1 })
    return Response.json(envelope('latestSeq=54 returned=1\n#53 log message\n'))
  }
  const output = []
  assert.equal(await main(['--cursor', '--port', '8123'], (line) => output.push(line), request), 0)
  assert.deepEqual(output, ['53'])
})

test('optional parcel validation records observed scene provenance before requesting logs', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nav-explorer-parcel-'))
  const out = join(directory, 'capture.json')
  const calls = []
  const request = async (_url, { body }) => {
    const { name } = JSON.parse(body).params
    calls.push(name)
    if (name === 'get_scene_logs') return Response.json(envelope(logWindow))
    assert.equal(name, 'get_scene_state')
    const state = {
      currentParcel: { x: 95, y: -11 },
      scene: { isReady: true, sceneId: 'bafy-example-entity', sdkVersion: '7.30.1' },
    }
    return Response.json({ ...envelope(JSON.stringify(state)),
      result: { ...envelope(JSON.stringify(state)).result, structuredContent: state } })
  }
  try {
    const args = ['--preset', 'glb-kits', '--port', '8123', '--out', out]
    await assert.rejects(() => main([...args, '--parcel', '96,-11'], quiet, request), /expected parcel/)
    assert.deepEqual(calls, ['get_scene_state'])
    calls.length = 0
    assert.equal(await main([...args, '--parcel', '95,-11'], quiet, request), 0)
    assert.deepEqual(calls, ['get_scene_state', 'get_scene_logs'])
    const report = JSON.parse(await readFile(out, 'utf8'))
    assert.deepEqual(report.source.observedScene, {
      currentParcel: { x: 95, y: -11 }, sceneEntity: 'bafy-example-entity', sdk: '7.30.1',
    })
  } finally {
    await rm(out, { force: true })
    await rmdir(directory)
  }
})

test('archive presets retain all of the matching original scene events and controls', async () => {
  const fixtures = [
    ['glb-kits', 'supplemental/navmesh-copied-kits-explorer.json', 2],
    ['procedural', 'initial/procedural-local-results.json', 8],
    ['procedural', 'initial/procedural-retained-references-results.json', 4],
    ['coupled-floors', 'experiments/coupled-floors/coupled-floors-explorer-results.json', 2],
    ['lift-transfer', 'experiments/lift-transfer/lift-transfer-explorer-results.json', 6],
    ['planar-width', 'initial/planar-width-explorer-results.json', 20],
    ['destructible-bridge', 'experiments/bridge/destructible-bridge-explorer-results.json', 48],
    ['random-bridge', 'experiments/bridge/random-bridge-explorer-results.json', 48],
    ['delivery', 'experiments/delivery/htn-delivery-profile-explorer-results.json', 16],
    ['creator-recipes', 'supplemental/creator-recipes-explorer-rerun.json', 59, 2],
    ['creator-recipes', 'supplemental/creator-recipes-explorer-replay.json', 1],
    ['sdk-integration', 'supplemental/sdk-integration-acceptance-complete.json', 10],
    ['detour-queries', 'supplemental/wall-segments-live-windowed.json', 4],
  ]
  for (const [preset, file, count, issues = 0] of fixtures) {
    const events = archiveEvents(preset, JSON.parse(await readFile(new URL(file, here), 'utf8')))
    assert.equal(events.length, count, file)
    assert.equal(checkEvents(events).length, issues, file)
  }
})

test('failed probe stages and incomplete summaries are errors even without per-check verdicts', () => {
  for (const [preset, rows] of [
    ['crowd-load', [{ stage: 'failed', error: 'The probe could not initialize.' }]],
    ['traversal', [{ stage: 'failed', index: 2 }]],
    ['sdk-integration', [{ stage: 'done', passed: 6, count: 7 }]],
  ]) {
    const events = archiveEvents(preset, rows)
    assert.equal(checkEvents(events).length, 1, preset)
  }
})

test('SDK integration payload export retains source rows without changing their shape', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nav-explorer-catalogue-'))
  const out = join(directory, 'events.json')
  const archive = new URL('supplemental/sdk-integration-acceptance-complete.json', here)
  const expected = JSON.parse(await readFile(archive, 'utf8'))
  try {
    const input = join(directory, 'archive.json')
    await writeFile(input, JSON.stringify(expected))
    await main(['--preset', 'sdk-integration', '--archive', input, '--out', out, '--payloads'], quiet)
    assert.deepEqual(JSON.parse(await readFile(out, 'utf8')), expected)
  } finally {
    await rm(out, { force: true })
    await rm(join(directory, 'archive.json'), { force: true })
    await rmdir(directory)
  }
})

test('failed checks remain in the evidence report and identified private fields are withheld', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'nav-explorer-private-'))
  const input = join(directory, 'capture.log')
  const out = join(directory, 'evidence.json')
  const args = ['--preset', 'detour-queries', '--logs', input, '--out', out]
  try {
    await writeFile(input, '[detour-wall-segments] {"verdict":"error","detail":"Missing binding"}\n')
    assert.equal(await main(args, quiet), 1)
    const capture = JSON.parse(await readFile(out, 'utf8'))
    assert.equal(capture.issues.length, 1)
    assert.equal(capture.events[0].data.detail, 'Missing binding')
    await rm(out)
    for (const data of [
      { playerName: 'test-participant' },
      { account_id: 'example-account' },
      { displayName: 'Test Name' },
      { refresh_token: 'synthetic-token' },
      { client_secret: 'synthetic-secret' },
      { session_cookie: 'synthetic-session' },
      { detail: 'Missing D:/Fixture/project/mesh.json' },
      { detail: 'file:///opt/fixture/mesh.json' },
      { detail: 'Missing /tmp/fixture/mesh.json' },
      { detail: 'Unexpected authorization: Bearer synthetic-test-token' },
      { detail: 'Unexpected cookie: example=synthetic' },
      { detail: 'Open input=D%3A%2FFixture%2Fproject%2Fmesh.json' },
      { detail: 'https://example.com/fixture?X-Goog-Signature=synthetic-signature' },
    ]) {
      await writeFile(input, '[detour-wall-segments] ' + JSON.stringify({ verdict: 'error', ...data }) + '\n')
      await assert.rejects(() => main(args, quiet), /private-looking (?:field|value)/)
      await assert.rejects(() => readFile(out), { code: 'ENOENT' })
    }
    await writeFile(input, '[detour-wall-segments] {"backend":"detour","variant":"plain","verdict":"pass","detail":"https://example.com/home/guide"}\n')
    assert.equal(await main(args, quiet), 0)
  } finally {
    await rm(out, { force: true })
    await rm(input, { force: true })
    await rmdir(directory)
  }
})
