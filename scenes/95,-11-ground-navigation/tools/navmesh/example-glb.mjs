import { SLABS } from '../../src/navmesh/examples/layout.ts'

export function makeExampleGlb() {
  const vertices = [0, 0, 0, 0, 0, 1, 1, 0, 1, 1, 0, 0]
  const indices = [0, 1, 2, 0, 2, 3]
  const binary = Buffer.alloc(60)
  vertices.forEach((value, i) => binary.writeFloatLE(value, i * 4))
  indices.forEach((value, i) => binary.writeUInt16LE(value, 48 + i * 2))
  const slabs = [SLABS[0], SLABS[1], SLABS[5], SLABS[6],
    { kind: 'decorative-bridge', minX: 6, maxX: 9, minZ: 4, maxZ: 9, nearY: 3, farY: 3 }]
  const nodes = [{ name: 'Building', translation: [-2, 0, 2], children: [] }]
  for (const { kind, minX, maxX, minZ, maxZ, nearY, farY } of slabs) {
    const width = maxX - minX
    const length = maxZ - minZ
    const angle = -Math.atan2(farY - nearY, length)
    const mirrored = kind === 'ramp'
    const decorative = kind === 'decorative-bridge'
    const translation = [2 - (mirrored ? minX : maxX), nearY, minZ - 2]
    const transform = kind === 'bridge' ? {
      matrix: [width, 0, 0, 0, 0, 1, 0, 0, 0, 0, length, 0, ...translation, 1],
    } : {
      translation,
      rotation: [Math.sin(angle / 2), 0, 0, Math.cos(angle / 2)],
      scale: [mirrored ? -width : width, 1, Math.hypot(farY - nearY, length)],
    }
    nodes[0].children.push(nodes.length)
    nodes.push({ name: kind, ...transform, children: [nodes.length + 1, ...(decorative ? [] : [nodes.length + 2])] })
    nodes.push({ name: `${kind}_visual`, mesh: decorative ? 1 : 0 })
    if (!decorative) nodes.push({ name: mirrored ? 'Ramp_COLLIDER.001' : `${kind}_collider`, mesh: 0 })
  }
  const document = {
    asset: { version: '2.0', generator: 'Ground Navigation Lab' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes: [0, 1].map((material) => ({ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material }] })),
    materials: [
      { doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [.33, .46, .7, 1], metallicFactor: 0 } },
      { doubleSided: true, alphaMode: 'BLEND', pbrMetallicRoughness: { baseColorFactor: [.35, .6, .6, .19], metallicFactor: 0 } },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [1, 0, 1] },
      { bufferView: 1, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteLength: 48, target: 34962 },
      { buffer: 0, byteOffset: 48, byteLength: 12, target: 34963 },
    ],
    buffers: [{ byteLength: binary.length }],
  }
  const json = JSON.stringify(document)
  const padded = Buffer.from(json + ' '.repeat((4 - Buffer.byteLength(json) % 4) % 4))
  const header = Buffer.alloc(20)
  header.write('glTF')
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(28 + padded.length + binary.length, 8)
  header.writeUInt32LE(padded.length, 12)
  header.writeUInt32LE(0x4e4f534a, 16)
  const binaryHeader = Buffer.alloc(8)
  binaryHeader.writeUInt32LE(binary.length, 0)
  binaryHeader.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, padded, binaryHeader, binary])
}
