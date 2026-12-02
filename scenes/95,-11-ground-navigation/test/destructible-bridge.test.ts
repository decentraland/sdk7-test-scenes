import { describe, expect, it } from 'vitest'
import { encodeBridgeModel } from '../scripts/bake-bridge-models'
import { BRIDGE_METHODS, geometryHoles, inspectBridgeRoute, observeBridgeBreak, openBridge } from '../src/procedural/destructible-bridge'
import {
  BRIDGE_FOLLOWER, BRIDGE_GOAL, BRIDGE_PHASES, BRIDGE_PROFILES, BRIDGE_RADIUS,
  bridgeCellMask, bridgeEndpoints, bridgeSurfaces, containsXZ, supportedBridgeStep, type XZ
} from '../src/procedural/destructible-layout'

function onTriangle([x, z]: XZ, [a, b, c]: XZ[]) {
  const sign = ([p, q]: XZ, [r, s]: XZ) => (r - p) * (z - q) - (s - q) * (x - p)
  const sides = [sign(a, b), sign(b, c), sign(c, a)]
  return sides.every((side) => side >= -1e-8) || sides.every((side) => side <= 1e-8)
}

describe('wide destructible bridge', () => {
  it('triangulates overlapping and boundary-crossing holes with no phantom support', () => {
    for (const { holes } of BRIDGE_PHASES) {
      const faces = bridgeSurfaces(holes).flatMap(({ vertices, triangles }) => {
        const faces: XZ[][] = []
        for (let i = 0; i < triangles.length; i += 3) {
          faces.push(triangles.slice(i, i + 3).map((index) => [vertices[index][0], vertices[index][2]]))
        }
        return faces
      })
      for (let x = 1.073; x < 15; x += .19) {
        for (let z = 2.029; z < 14; z += .27) {
          expect(faces.some((face) => onTriangle([x, z], face))).toBe(!holes.some((hole) => containsXZ(hole, [x, z])))
        }
      }
    }
    expect(bridgeCellMask(BRIDGE_PHASES[1].holes).ids).toHaveLength(16)
  })

  it('exports the same triangulated support to the SDK asset', () => {
    const surfaces = bridgeSurfaces(BRIDGE_PHASES[2].holes)
    const glb = encodeBridgeModel(surfaces)
    expect(glb.readUInt32LE(0)).toBe(0x46546c67)
    expect(glb.readUInt32LE(8)).toBe(glb.length)
    const jsonBytes = glb.readUInt32LE(12)
    const document = JSON.parse(glb.toString('utf8', 20, 20 + jsonBytes))
    const data = 28 + jsonBytes
    const points = surfaces.flatMap(({ vertices }) => vertices)
    expect(document.accessors[0].count).toBe(points.length)
    points.forEach(([x, y, z], i) => {
      expect(glb.readFloatLE(data + 12 * i)).toBeCloseTo(-x, 5)
      expect(glb.readFloatLE(data + 12 * i + 4)).toBeCloseTo(y, 5)
      expect(glb.readFloatLE(data + 12 * i + 8)).toBeCloseTo(z, 5)
    })
  })

  it.each(BRIDGE_METHODS)('$id respects the width, the cut and the old route guard', async (method) => {
    const intact = BRIDGE_PHASES[0]
    const nav = await openBridge(method, intact)
    try {
      const stale = nav.route('scout', BRIDGE_FOLLOWER, BRIDGE_GOAL)
      for (const phase of BRIDGE_PHASES) {
        const holes = geometryHoles(phase, method.geometry)
        if (phase.id === 'center') {
          expect(observeBridgeBreak(stale, holes)).toMatchObject({ fell: true, stopped: true, follower: BRIDGE_FOLLOWER })
        }
        if (phase !== intact) nav.update(phase)
        const [from, goal] = bridgeEndpoints(phase)
        for (const profile of BRIDGE_PROFILES) {
          if (phase.id === 'scattered') expect(supportedBridgeStep(from, goal, BRIDGE_RADIUS[profile], holes)).toBe(false)
          const route = inspectBridgeRoute(nav.route(profile, from, goal), from, goal, BRIDGE_RADIUS[profile], holes)
          expect(route.outcome).toBe(phase[profile] ? 'complete' : 'unreachable')
        }
      }
    } finally {
      nav.dispose()
    }
  })
})
