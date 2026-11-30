import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { archiveEvents, checkEvents, getPreset, isObject, presets } from './presets.mjs'
import { getSceneLogs, parseSceneLogs, verifySceneParcel } from './scene-logs.mjs'

const option = { type: 'string' }
const options = {
  help: { type: 'boolean' },
  list: { type: 'boolean' },
  cursor: { type: 'boolean' },
  payloads: { type: 'boolean' },
  preset: option,
  port: option,
  logs: option,
  archive: option,
  out: option,
  since: option,
  limit: option,
  'timeout-ms': option,
  'expect-count': option,
  select: { type: 'string', multiple: true, default: [] },
  client: option,
  sdk: option,
  renderer: option,
  deployment: option,
  variant: option,
  parcel: option,
}

const usage = `Usage (from the scene directory)
  pnpm exec node tools/explorer/capture.mjs --list
  pnpm exec node tools/explorer/capture.mjs --cursor --port PORT
  pnpm exec node tools/explorer/capture.mjs --preset NAME (--port PORT | --logs FILE | --archive FILE) --out FILE
      [--since SEQ] [--limit 1..500] [--timeout-ms MS] [--parcel X,Y] [--expect-count N] [--select PATH=VALUE ...]
      [--client BUILD] [--sdk VERSION] [--renderer MODE] [--deployment ENTITY_OR_REVISION] [--variant LABEL]
      [--payloads]   SDK integration only, for pnpm prepare:explorer-evidence
`

function integer(name, value, min, max = Number.MAX_SAFE_INTEGER) {
  if (!/^-?\d+$/.test(value)) throw new Error(`--${name} must be an integer.`)
  const n = Number(value)
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(`--${name} is outside its allowed range.`)
  return n
}

function parseSelectors(values) {
  return values.map((value) => {
    const match = /^([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z][a-zA-Z0-9_]*)*)=(.+)$/.exec(value)
    if (!match) throw new Error('Expected --select PATH=VALUE, such as --select metrics.phase=1.')
    return [match[1].split('.'), match[2]]
  })
}

function selected(event, selectors) {
  return selectors.every(([keys, expected]) => {
    let found = keys[0] === 'marker' ? event : event.data
    for (const key of keys) {
      if (!isObject(found) || !Object.hasOwn(found, key)) return false
      found = found[key]
    }
    return ['string', 'number', 'boolean'].includes(typeof found) && String(found) === expected
  })
}

const identityField = /^(?:address|wallet(?:address)?|ethereumaddress|(?:user|player|account|avatar)(?:id|address|name)|displayname|email(?:address)?|phone(?:number)?|hostname|(?:machine|device)(?:id|name)|sessionid)$/i
const credentialField = /^(?:auth(?:orization|chain)|(?:access|refresh|auth|authorization|bearer|session|api)?token|(?:client)?secret|(?:session)?cookie|credentials?|apikey|(?:private|public)key|mnemonic|password)$/i
const privateValue = /\b0x[0-9a-f]{40,64}\b|[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,}/i
const workstationPath = /(?:^|[\s"'(<:=])(?:file:\/\/|[a-z]:[/\\]|\\\\[\w.-]+\\|\/(?:home|Users|work|workspaces?|data|mnt|tmp|root|opt|srv|usr\/local|private\/(?:tmp|var)|var\/(?:tmp|folders|lib))\/)/i
const credentialInText = /\b(?:Bearer|Basic)[ \t]+[a-z0-9._~+/=-]{12,}|\b(?:cookie|set-cookie|x-api-key):[ \t]*[^\s]+|\beyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+\b|\b(?:gh[pousr]_|github_pat_|sk-proj-)[a-z0-9_]+|[?&](?:token|access_token|api_key|auth|signature|x-amz-signature|x-goog-signature)=[^\s&]+|-----BEGIN (?:[a-z0-9]+ )*PRIVATE KEY-----/i

function decodeEscapes(value) {
  return value.replace(/%([a-f0-9]{2})/gi, (_, code) => String.fromCharCode(Number.parseInt(code, 16)))
}

function checkPrivate(value) {
  if (typeof value === 'string') {
    const decoded = decodeEscapes(value)
    const outsideWebUrls = value.replace(/\bhttps?:\/\/[^\s"'<>]+/gi, '')
    if (privateValue.test(decoded) || credentialInText.test(decoded) || workstationPath.test(decodeEscapes(outsideWebUrls))) {
      throw new Error('Structured evidence contains a private-looking value. Review and redact it before exporting.')
    }
  }
  if (Array.isArray(value)) {
    for (const item of value) checkPrivate(item)
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      const normalized = key.replace(/[-_]/g, '')
      if (identityField.test(normalized) || credentialField.test(normalized)) {
        throw new Error('Structured evidence contains a private-looking field. Review and redact it before exporting.')
      }
      checkPrivate(item)
    }
  }
}

export async function main(args, log = console.log, request = fetch) {
  const { values } = parseArgs({ options, args })
  if (values.help || !args.length) {
    log(usage)
    return 0
  }
  if (values.list) {
    log(Object.entries(presets).map(([name, markers]) => `${name}: ${Object.keys(markers).join(', ')}`).join('\n'))
    return 0
  }

  const provided = [values.port, values.logs, values.archive].filter((item) => item !== undefined)
  if (provided.length !== 1 || !provided[0]) throw new Error('Select one of --port, --logs or --archive.')
  const timeoutMs = integer('timeout-ms', values['timeout-ms'] ?? '5000', 1, 60000)
  const limit = integer('limit', values.limit ?? '500', 1, 500)
  const port = values.port === undefined ? undefined : integer('port', values.port, 1, 65535)
  const since = values.since === undefined ? undefined : integer('since', values.since, -1)
  if (port === undefined && (values.limit !== undefined || values['timeout-ms'] !== undefined || values.parcel !== undefined)) {
    throw new Error('--limit, --timeout-ms and --parcel apply to Unity MCP captures.')
  }
  if (values.cursor) {
    if (!port || values.preset || values.out || since !== undefined || values.select.length || values.payloads ||
      values.parcel !== undefined || values['expect-count'] !== undefined) {
      throw new Error('--cursor requires --port and cannot be combined with capture options.')
    }
    const { sequence, issues } = parseSceneLogs(await getSceneLogs({ port, limit: 1, timeoutMs }, request), {})
    if (!sequence || issues.length || (sequence.last === null && sequence.latest !== -1)) {
      throw new Error('Unity MCP did not return a usable cursor.')
    }
    log(String(sequence.last ?? -1))
    return 0
  }
  if (!values.preset || !values.out) throw new Error('Capture requires --preset and --out.')
  if (values.payloads && values.preset !== 'sdk-integration') {
    throw new Error('--payloads is reserved for the SDK integration evidence exporter.')
  }
  if (values.archive !== undefined && since !== undefined) throw new Error('Archives do not have MCP sequence numbers.')
  const expectCount = values['expect-count'] === undefined ? undefined : integer('expect-count', values['expect-count'], 1)
  const selectors = parseSelectors(values.select)
  const markers = getPreset(values.preset)
  let observedScene = null
  if (values.parcel !== undefined) {
    const match = /^(-?\d+),(-?\d+)$/.exec(values.parcel)
    if (!match) throw new Error('Expected --parcel X,Y, such as --parcel 95,-11.')
    const min = Number.MIN_SAFE_INTEGER
    const parcel = { x: integer('parcel', match[1], min), y: integer('parcel', match[2], min) }
    observedScene = await verifySceneParcel({ port, timeoutMs, parcel }, request)
  }
  const bytes = port !== undefined
    ? Buffer.from(await getSceneLogs({ port, limit, since, timeoutMs }, request))
    : await readFile(provided[0])
  const text = bytes.toString('utf8').replace(/^\uFEFF/, '')
  let result
  if (values.archive === undefined) {
    result = parseSceneLogs(text, markers, since)
  } else {
    let archived
    try {
      archived = JSON.parse(text)
    } catch {
      throw new Error('The archived input is not valid JSON.')
    }
    result = { events: archiveEvents(values.preset, archived), issues: [], sequence: null }
  }
  const events = result.events.filter((event) => selected(event, selectors))
  const issues = result.issues.map((message) => ({ message }))
  if (!events.length) issues.push({ message: 'No selected events. Check the preset, scene and log window.' })
  if (expectCount !== undefined && expectCount !== events.length) {
    issues.push({ message: `Expected ${expectCount} selected events, found ${events.length}.` })
  }
  issues.push(...checkEvents(events))
  const provenance = Object.fromEntries(['client', 'sdk', 'renderer', 'deployment', 'variant']
    .map((key) => [key, values[key] ?? null]))
  const report = {
    format: 'sdk7-navigation-explorer-capture-v1',
    preset: values.preset,
    exportedAtUtc: new Date().toISOString(),
    source: {
      kind: port !== undefined ? 'unity-mcp' : values.archive !== undefined ? 'structured-archive' : 'saved-console-text',
      sha256: createHash('sha256').update(bytes).digest('hex'),
      sequence: result.sequence,
      limit: port !== undefined ? limit : null,
      observedScene,
    },
    provenance,
    selection: { expectCount: expectCount ?? null, filters: values.select },
    events,
    issues,
  }
  checkPrivate(report)
  if (values.payloads && issues.length) {
    throw new Error('SDK evidence payloads were withheld. Run without --payloads to save the diagnostic report.')
  }
  await writeFile(values.out, JSON.stringify(values.payloads ? events.map(({ data }) => data) : report, null, 2) + '\n', { flag: 'wx' })
  log(`Selected ${events.length} navigation event(s) with ${issues.length} issue(s).`)
  for (const { event, marker, message } of issues) log(event ? `Event ${event} [${marker}]: ${message}` : message)
  return issues.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    process.exitCode = await main(process.argv.slice(2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
