import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const INDEX_BYTES = { 5121: 1, 5123: 2, 5125: 4 }
const colliderName = (name) => name?.toLowerCase().includes('_collider')

function unpack(file) {
  if (file.length < 28 || file.toString('ascii', 0, 4) !== 'glTF' ||
      file.readUInt32LE(4) !== 2 || file.readUInt32LE(8) !== file.length) {
    throw new Error('Expected a GLB 2.0 file with embedded collision geometry.')
  }
  const jsonEnd = 20 + file.readUInt32LE(12)
  if (jsonEnd + 8 > file.length || file.readUInt32LE(16) !== 0x4e4f534a ||
      file.readUInt32LE(jsonEnd + 4) !== 0x004e4942) {
    throw new Error('Expected JSON followed by an embedded BIN chunk.')
  }
  const document = JSON.parse(file.toString('utf8', 20, jsonEnd))
  const binStart = jsonEnd + 8
  const binEnd = binStart + file.readUInt32LE(jsonEnd)
  const embedded = document.buffers?.[0]
  if (!embedded || embedded.uri || binEnd > file.length || embedded.byteLength > binEnd - binStart) {
    throw new Error('Invalid embedded GLB buffer.')
  }
  return { document, binary: file.subarray(binStart, binStart + embedded.byteLength) }
}

function localMatrix({ matrix, translation = [0, 0, 0], rotation = [0, 0, 0, 1], scale = [1, 1, 1] }) {
  if (matrix) return matrix
  const [x, y, z, w] = rotation
  const [sx, sy, sz] = scale
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    ...translation, 1,
  ]
}

function multiply(left, right) {
  return right.map((_, index) => {
    const column = index - index % 4
    const row = index % 4
    return left[row] * right[column] + left[row + 4] * right[column + 1] +
      left[row + 8] * right[column + 2] + left[row + 12] * right[column + 3]
  })
}

function determinant3(m) {
  return m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) +
    m[8] * (m[1] * m[6] - m[2] * m[5])
}

function accessor(document, binary, index, position) {
  const data = document.accessors?.[index]
  const view = document.bufferViews?.[data?.bufferView]
  const size = position ? 12 : INDEX_BYTES[data?.componentType]
  if (!view || view.buffer !== 0 || view.extensions?.EXT_meshopt_compression ||
      data.sparse || data.normalized || !size || !Number.isInteger(data.count) || data.count < 1 ||
      (position ? data.type !== 'VEC3' || data.componentType !== 5126 : data.type !== 'SCALAR')) {
    throw new Error(position ? 'Expected an uncompressed FLOAT VEC3 POSITION accessor.' :
      'Expected uncompressed unsigned scalar indices.')
  }
  const viewStart = view.byteOffset ?? 0
  const dataOffset = data.byteOffset ?? 0
  const stride = view.byteStride ?? size
  if (![viewStart, dataOffset, view.byteLength, stride].every(Number.isSafeInteger) ||
      viewStart < 0 || dataOffset < 0 || stride < size || viewStart + view.byteLength > binary.length ||
      dataOffset + stride * (data.count - 1) + size > view.byteLength) {
    throw new Error('Accessor exceeds the embedded GLB buffer view.')
  }
  return { count: data.count, offset: (i) => viewStart + dataOffset + stride * i, size }
}

function surfaceFromPrimitive(document, binary, primitive, matrix, flipWinding) {
  if ((primitive.mode ?? 4) !== 4 || primitive.extensions?.KHR_draco_mesh_compression || primitive.targets) {
    throw new Error('Selected collider must use static, uncompressed TRIANGLES.')
  }
  const positions = accessor(document, binary, primitive.attributes.POSITION, true)
  const vertices = Array.from({ length: positions.count }, (_, i) => {
    const offset = positions.offset(i)
    const x = binary.readFloatLE(offset)
    const y = binary.readFloatLE(offset + 4)
    const z = binary.readFloatLE(offset + 8)
    // Bake in the SDK scene frame. The GLB container at scene origin reflects glTF X.
    return [
      -(matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12]),
      matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13],
      matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14],
    ]
  })
  if (vertices.some((point) => !point.every(Number.isFinite))) throw new Error('Nonfinite collider vertex.')
  const indices = primitive.indices === undefined ? undefined : accessor(document, binary, primitive.indices, false)
  const count = indices?.count ?? positions.count
  if (count % 3) throw new Error('Collider triangle count is incomplete.')
  const indexAt = indices ? (i) => binary.readUIntLE(indices.offset(i), indices.size) : (i) => i
  const triangles = []
  for (let i = 0; i < count; i += 3) {
    const a = indexAt(i)
    const b = indexAt(i + 1)
    const c = indexAt(i + 2)
    if (Math.max(a, b, c) >= positions.count) throw new Error('Collider index exceeds POSITION count.')
    triangles.push(a, flipWinding ? c : b, flipWinding ? b : c)
  }
  return { vertices, triangles }
}

export function collectGlbSurfaces(file, names = []) {
  const { document, binary } = unpack(file)
  const roots = document.scenes?.[document.scene ?? 0]?.nodes
  if (!roots?.length) throw new Error('GLB has no nodes in its selected scene.')
  const selected = new Set(names)
  const found = new Set()
  const ancestors = new Set()
  const surfaces = []
  function visit(id, parent, parentName) {
    const node = document.nodes?.[id]
    if (!node || ancestors.has(id)) throw new Error('Invalid GLB scene hierarchy.')
    ancestors.add(id)
    const matrix = multiply(parent, localMatrix(node))
    const mesh = document.meshes?.[node.mesh]
    if (mesh && (selected.size ? selected.has(node.name) : [node.name, mesh.name, parentName].some(colliderName))) {
      try {
        const determinant = determinant3(matrix)
        if (!determinant || !Number.isFinite(determinant) || node.skin !== undefined ||
            node.extensions?.EXT_mesh_gpu_instancing || !mesh.primitives?.length) {
          throw new Error('Expected a static mesh with a nonsingular transform.')
        }
        // The SDK X reflection contributes one sign change. A mirrored node cancels it.
        for (const primitive of mesh.primitives) {
          surfaces.push(surfaceFromPrimitive(document, binary, primitive, matrix, determinant > 0))
        }
      } catch (error) {
        throw new Error(`${node.name}: ${error.message}`, { cause: error })
      }
      found.add(node.name)
    }
    for (const child of node.children ?? []) visit(child, matrix, node.name)
    ancestors.delete(id)
  }
  for (const root of roots) visit(root, IDENTITY)
  const missing = [...selected].filter((name) => !found.has(name))
  if (missing.length) throw new Error('Collider mesh nodes not found in the selected GLB scene: ' + missing.join(', '))
  if (!surfaces.length) throw new Error('No collision mesh nodes found. Use the _collider suffix or pass exact names.')
  return { surfaces }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [input, output, ...names] = process.argv.slice(2)
  if (!input || !output) throw new Error('Usage: node glb-surfaces.mjs <model.glb> <surfaces.json> [node-name ...]')
  const result = collectGlbSurfaces(await readFile(input), names)
  await writeFile(output, JSON.stringify(result, null, 2) + '\n')
  console.log(`Wrote ${result.surfaces.length} collision surfaces to ${output}`)
}
