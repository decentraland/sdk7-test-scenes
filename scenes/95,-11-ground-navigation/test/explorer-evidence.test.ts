import { describe, expect, it } from 'vitest'
import recorded from '../docs/evidence/recorded-explorer.json'
import { readExplorerEvidence } from '../tools/catalog/explorer-evidence'

describe('Explorer catalogue evidence', () => {
  it('preserves the eight recorded outcomes and separate provenance', () => {
    const evidence = readExplorerEvidence(recorded)
    expect(evidence.local.filter(({ stage }) => stage === 'result')).toHaveLength(7)
    expect(evidence.multiplayer.filter(({ stage }) => stage === 'result')).toHaveLength(1)
    expect(evidence.provenance.local.rawSha256).not.toBe(evidence.provenance.multiplayer.rawSha256)
  })

  it('requires the actual two-guest stages instead of a completed local run', () => {
    expect(() => readExplorerEvidence(recorded.local)).toThrow(/old local SDK log/)
    expect(() => readExplorerEvidence({ ...recorded, multiplayer: recorded.multiplayer.slice(3) }))
      .toThrow(/missing the unique occupy-both stage/)
    const oneGuest = recorded.multiplayer.map((event) => event.phase === 'participants-ready' ? { ...event, count: 1 } : event)
    expect(() => readExplorerEvidence({ ...recorded, multiplayer: oneGuest })).toThrow(/needs ordered two-guest/)
  })

  it('rejects a passing label without occupancy evidence and omits raw account fields', () => {
    const fake = recorded.multiplayer.map((event) => event.stage === 'result' ? { ...event, detail: {} } : event)
    expect(() => readExplorerEvidence({ ...recorded, multiplayer: fake })).toThrow(/expected observations/)
    const withPrivateFields = recorded.multiplayer.map((event) => ({ ...event, accountName: 'private guest',
      ...(event.stage === 'result' && { detail: { ...event.detail, address: 'private address' } }) }))
    expect(JSON.stringify(readExplorerEvidence({ ...recorded, multiplayer: withPrivateFields }))).not.toMatch(/private/)
  })
})
