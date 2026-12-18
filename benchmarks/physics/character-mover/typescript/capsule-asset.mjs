const sides = 24
const steps = 8

export function capsuleAsset({ a, b, radius }) {
  const [dx, dy, dz] = b.map((value, i) => value - a[i])
  const length = Math.hypot(dx, dy, dz)
  const axis = [dx / length, dy / length, dz / length]
  const horizontal = Math.hypot(dx, dy)
  const u = horizontal ? [dy / horizontal, -dx / horizontal, 0] : [1, 0, 0]
  const v = [-axis[2] * u[1], axis[2] * u[0], axis[0] * u[1] - axis[1] * u[0]]
  const vertices = []
  const triangles = []
  for (let ring = 0; ring < 2 * (steps + 1); ring++) {
    const upper = ring > steps
    const step = upper ? ring - steps - 1 : ring - steps
    const latitude = step * (Math.PI / 2) / steps
    const pole = Math.abs(step) === steps
    const radial = pole ? 0 : radius * Math.cos(latitude)
    const axial = radius * Math.sin(latitude)
    for (let side = 0; side < sides; side++) {
      const angle = 2 * Math.PI * side / sides
      const x = radial * Math.cos(angle)
      const y = radial * Math.sin(angle)
      for (let i = 0; i < 3; i++) vertices.push((upper ? b : a)[i] + axial * axis[i] + x * u[i] + y * v[i])
      if (ring === 0) continue
      const top = ring * sides + side
      const next = ring * sides + (side + 1) % sides
      if (ring > 1) triangles.push(top - sides, next - sides, top)
      if (ring < 2 * steps + 1) triangles.push(next - sides, next, top)
    }
  }

  const positions = new Float32Array(vertices)
  const indices = new Uint16Array(triangles)
  const bytes = Buffer.concat([Buffer.from(positions.buffer), Buffer.from(indices.buffer)])
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  positions.forEach((value, i) => {
    min[i % 3] = Math.min(min[i % 3], value)
    max[i % 3] = Math.max(max[i % 3], value)
  })
  return {
    asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    buffers: [{ byteLength: bytes.length, uri: `data:application/octet-stream;base64,${bytes.toString('base64')}` }],
    bufferViews: [
      { buffer: 0, byteLength: positions.byteLength, target: 34962 },
      { buffer: 0, byteOffset: positions.byteLength, byteLength: indices.byteLength, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5123, count: indices.length, type: 'SCALAR' }
    ]
  }
}
