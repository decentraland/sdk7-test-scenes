import { isObject } from './presets.mjs'

const REQUEST_ID = 1
const HEADER = /^latestSeq=(-?\d+) returned=(\d+)$/
const SEQUENCE = /^#(\d+) /

function decodeResult(text, eventStream) {
  const dataFrames = eventStream
    ? text.split(/\r?\n\r?\n/)
      .map((frame) => frame.split(/\r?\n/).filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).replace(/^ /, '')).join('\n'))
      .filter(Boolean)
    : [text]
  let result
  try {
    result = dataFrames.map((frame) => JSON.parse(frame)).find((message) => message?.id === REQUEST_ID)
  } catch {
    throw new Error('Unity MCP sent invalid JSON.')
  }
  if (result?.error || result?.result?.isError) throw new Error('Unity MCP reported a tool error.')
  if (result?.jsonrpc !== '2.0' || !Array.isArray(result.result?.content)) {
    throw new Error('Invalid Unity MCP tool response.')
  }
  return result.result
}

function resultText(result) {
  const blocks = result.content.filter((block) => block?.type === 'text' && typeof block.text === 'string')
  if (!blocks.length) throw new Error('Unity MCP returned no scene text.')
  return blocks.map((block) => block.text).join('\n')
}

export function decodeResponse(text, eventStream = false) {
  return resultText(decodeResult(text, eventStream))
}

async function readTool({ port, timeoutMs }, tool, args, request) {
  const response = await request(`http://127.0.0.1:${port}/unity-explorer-mcp`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: REQUEST_ID,
      method: 'tools/call',
      params: { name: tool, arguments: args },
    }),
  })
  if (!response.ok) throw new Error(`Unity MCP request failed (HTTP ${response.status}).`)
  const isEventStream = response.headers.get('content-type')?.includes('text/event-stream')
  return decodeResult(await response.text(), isEventStream)
}

export async function getSceneLogs({ port, limit, since, timeoutMs }, request = fetch) {
  const args = { limit, ...(since === undefined ? {} : { sinceSeq: since }) }
  return resultText(await readTool({ port, timeoutMs }, 'get_scene_logs', args, request))
}

export async function verifySceneParcel({ port, timeoutMs, parcel }, request = fetch) {
  const result = await readTool({ port, timeoutMs }, 'get_scene_state', {}, request)
  let state
  try {
    state = result.structuredContent ?? JSON.parse(resultText(result))
  } catch {
    throw new Error('Unity MCP returned an unreadable scene state.')
  }
  if (state?.scene?.isReady !== true || state.currentParcel?.x !== parcel.x || state.currentParcel?.y !== parcel.y) {
    throw new Error('Unity Explorer has no ready scene at the expected parcel.')
  }
  const field = (value) => typeof value === 'string' ? value : null
  return { currentParcel: parcel, sceneEntity: field(state.scene.sceneId), sdk: field(state.scene.sdkVersion) }
}

export function parseSceneLogs(text, markers, since) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  const header = HEADER.exec(lines[0])
  const latest = header === null ? null : Number(header[1])
  const returned = header === null ? null : Number(header[2])
  if (header && (!Number.isSafeInteger(latest) || latest < -1 || !Number.isSafeInteger(returned))) {
    throw new Error('Invalid Unity MCP sequence header.')
  }
  if (since !== undefined && !header) throw new Error('Unity MCP did not return sequence metadata for --since.')

  const seqs = []
  const events = []
  for (const [index, line] of lines.entries()) {
    const sequence = header ? SEQUENCE.exec(line) : null
    const seq = sequence === null ? null : Number(sequence[1])
    if (seq !== null) {
      if (!Number.isSafeInteger(seq)) throw new Error('Invalid scene log sequence number.')
      seqs.push(seq)
    }
    const match = /\[([a-z][a-z0-9-]*)\][ \t]*(\{.*)$/.exec(line)
    if (!match || !Object.hasOwn(markers, match[1])) continue
    let data
    try {
      data = JSON.parse(match[2])
    } catch {
      throw new Error(`Invalid structured navigation event on log line ${index + 1}.`)
    }
    if (!isObject(data)) throw new Error(`Expected an object on log line ${index + 1}.`)
    const marker = match[1]
    if (markers[marker](data)) events.push({ marker, seq, data })
    else if (marker !== 'ground-recipe') throw new Error(`Unexpected ${marker} event shape on log line ${index + 1}.`)
  }

  const first = seqs[0] ?? null
  const last = seqs.at(-1) ?? null
  const issues = []
  if (header && seqs.length !== returned) issues.push('The scene log entry count does not match the MCP header.')
  if (seqs.some((seq, index) => index > 0 && seq !== seqs[index - 1] + 1)) {
    issues.push('The Unity MCP scene log has missing or repeated sequence numbers.')
  }
  if (since !== undefined && latest < since) {
    issues.push('The requested sequence is ahead of this process. Capture a new cursor.')
  } else if (since !== undefined && ((first !== null && first !== since + 1) || (first === null && latest > since))) {
    issues.push('The log window missed events after the requested cursor. Capture sooner with a higher limit.')
  }
  return { events, issues, sequence: header ? { after: since ?? null, first, last, latest, returned } : null }
}
