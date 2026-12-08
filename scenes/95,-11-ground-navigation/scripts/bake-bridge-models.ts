import { mkdir, writeFile } from 'node:fs/promises'
import type { Surface } from '../src/navmesh/types'
import { BRIDGE_PHASES, bridgeCellMask, bridgeModel, bridgeSurfaces } from '../src/procedural/destructible-layout'

export function encodeSurfaceModel(surfaces: readonly Surface[], {
  generator = 'SDK7 destructible floor fixture', name = 'bridge', color = [.27, .40, .50, 1]
} = {}) {
  // Match the Explorer importer convention used by the existing authoring fixtures.
  const positions: number[] = [], indices: number[] = []
  for (const { vertices, triangles } of surfaces) {
    const base = positions.length / 3
    for (const [x, y, z] of vertices) positions.push(-x, y, z)
    for (let i = 0; i < triangles.length; i += 3) {
      indices.push(base + triangles[i], base + triangles[i + 2], base + triangles[i + 1])
    }
  }
  const indexOffset = positions.length * 4
  const binary = Buffer.alloc(indexOffset + indices.length * 4)
  positions.forEach((value, i) => binary.writeFloatLE(value, i * 4))
  indices.forEach((value, i) => binary.writeUInt32LE(value, indexOffset + i * 4))
  const object = {
    asset: { version: '2.0', generator },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
    materials: [{ doubleSided: true, pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: 0 } }],
    buffers: [{ byteLength: binary.length }],
    bufferViews: [
      { buffer: 0, byteLength: indexOffset, target: 34962 },
      { buffer: 0, byteOffset: indexOffset, byteLength: binary.length - indexOffset, target: 34963 }
    ],
    accessors: [
      {
        bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3',
        min: [0, 1, 2].map((axis) => Math.min(...positions.filter((_, i) => i % 3 === axis))),
        max: [0, 1, 2].map((axis) => Math.max(...positions.filter((_, i) => i % 3 === axis)))
      },
      { bufferView: 1, componentType: 5125, count: indices.length, type: 'SCALAR' }
    ]
  }
  const source = Buffer.from(JSON.stringify(object))
  const json = Buffer.alloc(Math.ceil(source.length / 4) * 4, 0x20)
  source.copy(json)
  const file = Buffer.alloc(28 + json.length + binary.length)
  file.writeUInt32LE(0x46546c67, 0)
  file.writeUInt32LE(2, 4)
  file.writeUInt32LE(file.length, 8)
  file.writeUInt32LE(json.length, 12)
  file.writeUInt32LE(0x4e4f534a, 16)
  json.copy(file, 20)
  file.writeUInt32LE(binary.length, 20 + json.length)
  file.writeUInt32LE(0x004e4942, 24 + json.length)
  binary.copy(file, 28 + json.length)
  return file
}

export const encodeBridgeModel = encodeSurfaceModel

export async function writeBridgeModels() {
  await mkdir(new URL('../models/destructible-bridge/', import.meta.url), { recursive: true })
  for (const phase of BRIDGE_PHASES) {
    for (const kind of ['exact', 'cells'] as const) {
      const holes = kind === 'cells' ? bridgeCellMask(phase.holes).cells : phase.holes
      await writeFile(new URL('../' + bridgeModel(phase, kind), import.meta.url), encodeBridgeModel(bridgeSurfaces(holes)))
    }
  }
}
