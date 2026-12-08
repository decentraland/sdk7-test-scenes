import manifest from './manifest.json'

const localIds = ['E22', 'GAME-10', 'GAME-24', 'E25', 'SDK-T01', 'SDK-T02', 'SDK-T04']
const remoteId = 'SDK-T03'
const titles = new Map(manifest.map(({ id, title }) => [id, title]))
const label = (id: string) => id + ' ' + titles.get(id)

type Event = { stage: string; phase?: string; count?: number; passed?: number; id?: string;
  title?: string; verdict?: string; detail?: unknown }
type Provenance = { capturedOn: string; client: string; sdk: string; rawSha256: string }

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function events(value: unknown, source: string): Event[] {
  if (!Array.isArray(value) || value.some((entry) => typeof object(entry).stage !== 'string')) {
    throw new Error(source + ' must be an array of [sdk-navigation-integration] event objects.')
  }
  return value as Event[]
}

function only<T>(entries: readonly T[], message: string): T {
  if (entries.length !== 1) throw new Error(message)
  return entries[0]
}

function provenance(value: unknown, source: string): Provenance {
  const { capturedOn, client, sdk, rawSha256 } = object(value)
  if (typeof capturedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(capturedOn) ||
      typeof client !== 'string' || !client.trim() || typeof sdk !== 'string' || !/^\d+\.\d+\.\d+/.test(sdk) ||
      typeof rawSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(rawSha256)) {
    throw new Error(source + ' needs capturedOn, client, sdk and the source JSON SHA-256.')
  }
  return { capturedOn, client, sdk, rawSha256 }
}

const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function metrics(id: string, detail: unknown) {
  const data = object(detail)
  const invalid = () => new Error('Explorer evidence lacks the expected observations for ' + label(id) + '.')
  if (id === 'SDK-T01') {
    const { oldResultTick, newResultTick, staleDeliveriesRejected, supportRestored } = data
    if (!nonnegative(oldResultTick) || !nonnegative(newResultTick) || newResultTick <= oldResultTick ||
        staleDeliveriesRejected !== 2 || supportRestored !== true) throw invalid()
    return { oldResultTick, newResultTick, staleDeliveriesRejected, supportRestored }
  }
  if (id === 'SDK-T02') {
    if (!Array.isArray(detail) || detail.length !== 3) throw invalid()
    return ['collider', 'decoration', 'missing'].map((kind) => {
      const { supported, loadingState, holds, decision } = object(only(detail.filter((value) => object(value).kind === kind),
        'Explorer is missing the unique ' + kind + ' model variant for ' + label(id) + '.'))
      const validState = kind === 'missing' ? loadingState === 2 || loadingState === 3 : loadingState === 4
      if (supported !== (kind === 'collider') || !validState ||
          !nonnegative(holds) || (kind !== 'collider' && holds < 1) ||
          decision !== (kind === 'collider' ? 'land' : 'hold')) throw invalid()
      return { kind, supported, loadingState, holds, decision }
    })
  }
  if (id === 'SDK-T04') {
    const { maxPositionDeltaM, maxYawDeltaDegrees } = data
    if (!nonnegative(maxPositionDeltaM) || maxPositionDeltaM > .02 ||
        !nonnegative(maxYawDeltaDegrees) || maxYawDeltaDegrees > 1) throw invalid()
    return { maxPositionDeltaM, maxYawDeltaDegrees }
  }
  if (id === remoteId) {
    const { initialOccupancy, finalOccupancy, remoteEntityId, initialWireIds, finalWireIds, chosenLanding } = data
    const occupancy = (value: unknown, left: boolean) => Array.isArray(value) && value.length === 2 &&
      value[0] === left && value[1] === true
    const wireIds = (value: unknown) => Array.isArray(value) && value.length === 2 &&
      value.every((item) => item === null || item === 0)
    if (!occupancy(initialOccupancy, true) || !occupancy(finalOccupancy, false) ||
        remoteEntityId !== 0 || !wireIds(initialWireIds) || !wireIds(finalWireIds) || chosenLanding !== 'left') throw invalid()
    return { initialOccupancy, finalOccupancy, remoteEntityId, initialWireIds, finalWireIds, chosenLanding }
  }
  if (!Array.isArray(detail) || detail.length !== 2) throw invalid()
  return ['navcat', 'detour'].map((backend) => {
    const result = only(detail.filter((entry) => object(entry).backend === backend),
      'Explorer is missing the unique ' + backend + ' result for ' + label(id) + '.')
    if (object(result).status !== 'pass') throw invalid()
    return { backend, status: 'pass' }
  })
}

function result(input: readonly Event[], id: string) {
  const match = only(input.filter((event) => event.stage === 'result' && event.id === id),
    'Explorer is missing the unique result for ' + label(id) + '.')
  if (match.verdict !== 'pass' || match.title !== titles.get(id)) {
    throw new Error('Explorer did not pass ' + label(id) + ' with the current case title.')
  }
  return { stage: 'result', id, title: match.title, verdict: 'pass', detail: metrics(id, match.detail) }
}

export function prepareExplorerEvidence(localValue: unknown, remoteValue: unknown, source: unknown) {
  const local = events(localValue, 'Local SDK probe')
  const start = only(local.filter(({ stage }) => stage === 'start'), 'Local SDK probe is missing its unique start stage.')
  const done = only(local.filter(({ stage }) => stage === 'done'), 'Local SDK probe is missing its unique done stage.')
  const localResults = localIds.map((id) => result(local, id))
  if (local[0] !== start || local[local.length - 1] !== done || start.count !== localIds.length ||
      done.passed !== localIds.length || done.count !== localIds.length ||
      local.filter(({ stage }) => stage === 'result').length !== localIds.length) {
    throw new Error('Use the seven-result local SDK integration report with a completed start/done pair.')
  }

  const multiplayer = events(remoteValue, 'Multiplayer SDK probe')
  const phases = ['occupy-both', 'participants-ready', 'release-left'].map((phase) => only(
    multiplayer.filter((event) => event.stage === 'avatar-instruction' && event.phase === phase),
    'Multiplayer SDK probe for ' + label(remoteId) + ' is missing the unique ' + phase + ' stage.'
  ))
  const count = phases[1].count
  const entries = [...phases, multiplayer.find((event) => event.stage === 'result' && event.id === remoteId)]
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 2 ||
      entries.some((entry, i) => !entry || (i > 0 && multiplayer.indexOf(entry) <= multiplayer.indexOf(entries[i - 1]!)))) {
    throw new Error('Multiplayer SDK probe needs ordered two-guest occupancy, release and result stages for ' + label(remoteId) + '.')
  }

  const info = object(source)
  return {
    format: 1,
    provenance: { local: provenance(info.local, 'Local SDK evidence'), multiplayer: provenance(info.multiplayer, 'Multiplayer SDK evidence') },
    local: [{ stage: 'start', count: localIds.length }, ...localResults,
      { stage: 'done', count: localIds.length, passed: localIds.length }],
    multiplayer: [...phases.map(({ phase }) => ({ stage: 'avatar-instruction', phase,
      ...(phase === 'participants-ready' && { count }) })), result(multiplayer, remoteId)],
  }
}

export function readExplorerEvidence(value: unknown) {
  const evidence = object(value)
  if (evidence.format !== 1) {
    throw new Error('Use an Explorer coverage report made by pnpm prepare:explorer-evidence. The old local SDK log has no multiplayer stage.')
  }
  return prepareExplorerEvidence(evidence.local, evidence.multiplayer, evidence.provenance)
}
