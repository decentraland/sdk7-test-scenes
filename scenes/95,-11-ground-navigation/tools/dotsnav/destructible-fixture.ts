import { readFileSync } from 'node:fs'
import {
  BRIDGE_BOUNDS, BRIDGE_PHASES, BRIDGE_PROFILES, BRIDGE_RADIUS,
  bridgeClearance, bridgeEndpoints, supportedBridgeStep
} from '../../src/procedural/destructible-layout'
import { dotsNavPoints } from '../../src/procedural/dotsnav-replay'

const pair = ([x, , z]: readonly [number, number, number]) => [x, z]
const input = {
  bounds: BRIDGE_BOUNDS,
  steps: BRIDGE_PHASES.map((phase) => {
    const [from, goal] = bridgeEndpoints(phase)
    return {
      id: phase.id,
      holes: phase.holes.map((ring) => ({ id: JSON.stringify(ring), vertices: ring.flat() })),
      start: pair(from), goal: pair(goal), radii: BRIDGE_PROFILES.map((profile) => BRIDGE_RADIUS[profile])
    }
  })
}

type Pair = [number, number]
type NativeResult = {
  unity: string; trials: number
  rows: {
    id: string; radius: number; state: string; vertices: number; inserted: number; removed: number
    updateP95Ms: number; queryP95Ms: number; updateMs: number[]; queryMs: number[]
    segments: { from: Pair; to: Pair; corner: Pair }[]
  }[]
}

function verify(result: NativeResult) {
  const expectedRows = BRIDGE_PHASES.length * BRIDGE_PROFILES.length
  if (result.rows.length !== expectedRows) throw new Error('Incomplete DotsNav bridge result.')
  const rows = result.rows.map((row, index) => {
    const phase = BRIDGE_PHASES[Math.floor(index / BRIDGE_PROFILES.length)]
    const profile = BRIDGE_PROFILES[index % BRIDGE_PROFILES.length]
    const radius = BRIDGE_RADIUS[profile]
    const [start, goal] = bridgeEndpoints(phase)
    if (phase.id !== row.id || Math.abs(radius - row.radius) > 1e-5 ||
        row.updateMs.length !== result.trials || row.queryMs.length !== result.trials) {
      throw new Error('DotsNav trace does not match the bridge fixture.')
    }
    const points = dotsNavPoints(row.segments)
    const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const segments = points.slice(1).map((to, i) => [points[i], to] as const)
    const reached = row.state === 'PathFound'
    const endpoints = points.length >= 2 && distance(points[0], start) <= 1e-5 &&
      distance(points[points.length - 1], goal) <= 1e-5
    const safe = endpoints && segments.every(([from, to]) => supportedBridgeStep(from, to, radius, phase.holes))
    const minimumClearance = segments.length
      ? Math.min(...segments.map(([from, to]) => bridgeClearance(from, to, phase.holes))) : null
    return { ...row, profile, points, reached, safe, minimumClearance, expected: phase[profile],
      pass: reached === phase[profile] && (!reached || safe) }
  })
  return { ...result, rows }
}

const file = process.argv[2]
const result = file ? verify(JSON.parse(readFileSync(file, 'utf8')) as NativeResult) : input
console.log(JSON.stringify(result, null, 2))
