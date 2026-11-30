const recipe = (id) => ({
  'ground-recipe': (row) => typeof row.status === 'string' && (id ? row.id === id : typeof row.id === 'string'),
})

const stage = (row) => typeof row.stage === 'string'
const backend = (row) => typeof row.backend === 'string'
const number = (value) => typeof value === 'number' && Number.isFinite(value)

export const presets = {
  'glb-kits': { 'navmesh-two-floors': (row) => backend(row) && typeof row.status === 'string' },
  procedural: {
    'ground-procedural': (row) => typeof row.mode === 'string' && number(row.seed) && typeof row.edit === 'string',
    ...recipe('procedural-native-references'),
  },
  'coupled-floors': recipe('coupled-floor-topology'),
  'lift-transfer': recipe('two-lift-transfer'),
  'planar-width': recipe('planar-passage-width'),
  'destructible-bridge': {
    ...recipe('destructible-bridge'),
    'destructible-bridge-prepare': (row) => typeof row.method === 'string' && number(row.prepMs),
    'destructible-bridge-collider': (row) => typeof row.method === 'string' && typeof row.pass === 'boolean',
  },
  'random-bridge': {
    ...recipe('random-bridge-damage'),
    'random-bridge-damage': (row) => number(row.run) && number(row.revision) && typeof row.operation === 'string',
    'random-bridge-collider': (row) => number(row.run) && number(row.revision) && typeof row.pass === 'boolean',
  },
  delivery: {
    ...recipe('htn-helper-delivery'),
    'ground-delivery': (row) => backend(row) && typeof row.variant === 'string' && Array.isArray(row.trace),
  },
  'creator-recipes': {
    'creator-recipe-acceptance': stage,
    ...recipe(),
    'ground-nav-replay': (row) => typeof row.fixture === 'string' && Array.isArray(row.events),
    'ground-resume-map': (row) => stage(row) && number(row.requestId),
  },
  'sdk-integration': { 'sdk-navigation-integration': stage },
  traversal: { 'traversal-compare': stage },
  'crowd-load': { 'crowd-load': stage },
  'detour-queries': {
    'detour-wall-segments': (row) => (backend(row) && typeof row.variant === 'string') || row.verdict === 'error',
    'detour-sliced-search': (row) => backend(row) && typeof row.case === 'string' && typeof row.verdict === 'string',
  },
}

export const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

export function getPreset(name) {
  if (!Object.hasOwn(presets, name)) throw new Error('Unknown preset. Use --list for supported cases.')
  return presets[name]
}

// Historical bridge captures grouped rays and cases into separate arrays. Keep
// the group order and never infer the original chronology from those arrays.
export function archiveEvents(name, value) {
  const markers = getPreset(name)
  const groups =
    name === 'destructible-bridge' && isObject(value) && ('cases' in value || 'rays' in value)
      ? [['ground-recipe', value.cases], ['destructible-bridge-collider', value.rays]]
      : name === 'random-bridge' && isObject(value) && ('edits' in value || 'rays' in value)
        ? [['random-bridge-damage', value.edits], ['random-bridge-collider', value.rays]]
        : [[null, Array.isArray(value) ? value : [value]]]
  return groups.flatMap(([explicitMarker, rows]) => {
    if (!Array.isArray(rows)) throw new Error('The archive is missing an expected group.')
    return rows.map((data) => {
      const candidates = Object.entries(markers).filter(([marker, matches]) =>
        (!explicitMarker || marker === explicitMarker) && isObject(data) && matches(data))
      if (candidates.length !== 1) throw new Error('An archive row does not identify a unique event in this preset.')
      return { marker: candidates[0][0], data }
    })
  })
}

function deliveryProblems(row) {
  const metrics = row.metrics ?? {}
  const problems = []
  if (!number(metrics.claims) || metrics.claims !== metrics.releases || row.trace.length < 2) {
    problems.push('Delivery has an unbalanced reservation or an incomplete trace.')
  }
  if (row.variant === 'routine' && (metrics.wrongFloorRejected !== 1 || row.delivered?.floor !== 1)) {
    problems.push('Routine delivery did not prove the correct-floor guard.')
  }
  if (row.variant === 'helper-lost' &&
    (metrics.staleRejected !== 1 || metrics.routeRepairs !== 1 || metrics.methodChanges !== 1)) {
    problems.push('Loss of the helper did not prove a reroute and a replan.')
  }
  if (row.variant === 'bulky') {
    const hasReason = (reason) => row.trace.some((step) => step?.reason === reason)
    if (row.profile !== 'bulky' || row.delivered?.floor !== 1 || metrics.claims !== 0 ||
      !hasReason('carrier-too-wide-for-door') || !hasReason('ramp-exit')) {
      problems.push('The bulky carrier did not prove that it used the ramp.')
    }
  }
  if (row.variant === 'partial-route') {
    const rejected = row.trace.filter((step) =>
      step?.event === 'route-rejected' && step.route === 'partial' && step.partialMetres > 0)
    if (row.outcome !== 'waiting' || row.delivered || metrics.partialRejected !== 1 ||
      metrics.movedMetres !== 0 || metrics.claims !== 1 || metrics.releases !== 1 || rejected.length !== 1) {
      problems.push('The partial delivery route was not rejected safely.')
    }
  }
  return problems
}

export function checkEvents(events) {
  const problems = []
  const failed = new Set(['fail', 'failed', 'error', 'missing', 'unsupported'])
  for (const [i, { marker, data }] of events.entries()) {
    const messages = []
    if (data.pass === false || failed.has(data.status) || failed.has(data.verdict) || failed.has(data.stage)) {
      messages.push('The scene reported a failed or missing check.')
    }
    if (data.stage === 'done' && number(data.passed) && number(data.count) && data.passed !== data.count) {
      messages.push('The probe summary did not report a pass for every check.')
    }
    if (marker === 'ground-delivery') messages.push(...deliveryProblems(data))
    if (marker === 'ground-procedural' && data.mode === 'retained' &&
      (data.edit === 'obstacle' || data.edit === 'gap') && data.status === 'pass' &&
      !(data.metrics?.appliedColumns < data.metrics?.totalTiles)) {
      messages.push('The retained update did not prove a partial tile rebuild.')
    }
    if (data.id === 'destructible-bridge' && data.metrics?.phase === 1 &&
      (data.metrics.staleStopped !== 1 || data.metrics.fell !== 1)) {
      messages.push('The first bridge break did not prove that the stale route stopped and the agent fell.')
    }
    if (marker === 'random-bridge-collider') {
      const edit = events.find(({ marker: candidate, data: row }) =>
        candidate === 'random-bridge-damage' && row.method === data.method && row.seed === data.seed &&
        row.run === data.run && row.revision === data.revision)
      if (data.solidControl !== true ||
        (edit && data.method !== 'graph' && data.expected !== (edit.data.operation === 'repair'))) {
        messages.push('The changed-position ray or intact control did not match physical support.')
      }
    }
    const transfer = data.id === 'two-lift-transfer' && typeof data.detail === 'string'
      ? /^(?:navcat|detour) · (transfer \/ transfer|ramp|safe stop)\b/.exec(data.detail)
      : null
    if (transfer) {
      const arrivals = { 'transfer / transfer': 2, ramp: 1, 'safe stop': 0 }[transfer[1]]
      if (data.metrics?.arrivals !== arrivals || (arrivals === 2 && !(data.metrics.landingWaitSeconds > 0))) {
        messages.push('The lift result did not prove the expected arrivals and landing wait.')
      }
    }
    for (const message of messages) problems.push({ event: i + 1, marker, message })
  }
  return problems
}
