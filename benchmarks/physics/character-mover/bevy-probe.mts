import { canSweep } from '@lab-movement'
import fixtures from './fixtures.json'

declare const BOX3D_BASE64: string
type Point = [number, number, number]
type Box = { min: Point; max: Point; yaw?: number }
type Workload = { id: string; start: Point; desired: Point[]; boxes: Box[] }
type World = WebAssembly.Exports & {
  memory: WebAssembly.Memory
  _initialize(): void
  mover_open(radius: number, height: number): void
  mover_box(...geometry: number[]): void
  mover_step(...coordinates: number[]): number
  mover_close(): void
}

const samples = 20
const warmups = 4
const targetBatchMs = 12
const maximumRepeats = 262144
const { body, floor: rawFloor } = fixtures
const floor = { min: rawFloor.min as [number, number], max: rawFloor.max as [number, number], y: rawFloor.y }
const cases = fixtures.cases as Workload[]
const distant = Array.from({ length: 128 }, (_, i): Box => {
  const x = 3.6 + (i % 8) * 0.42
  const z = -3.2 + Math.floor(i / 8) * 0.42
  return { min: [x, 0, z], max: [x + 0.2, 2, z + 0.2] }
})
const wall = cases.find(f => f.id === 'thin-wall-long-tick')!
const workloads = [...cases, { ...wall, id: `${wall.id}-128-distant`, boxes: [...distant, ...wall.boxes] }]

function initialize() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const padding = BOX3D_BASE64.endsWith('==') ? 2 : Number(BOX3D_BASE64.endsWith('='))
  const bytes = new Uint8Array(BOX3D_BASE64.length * 3 / 4 - padding)
  let accumulator = 0
  let bits = 0
  let offset = 0
  for (const char of BOX3D_BASE64) {
    if (char === '=') break
    accumulator = (accumulator << 6) | alphabet.indexOf(char)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes[offset++] = accumulator >>> bits
    }
  }
  let memory: WebAssembly.Memory
  const wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), {
    env: { emscripten_notify_memory_growth() {} },
    wasi_snapshot_preview1: {
      proc_exit(code: number) { throw new Error(`Box3D exited ${code}`) },
      fd_write() { return 52 },
      fd_close() { return 52 },
      fd_seek() { return 52 },
      clock_time_get(_clock: number, _precision: bigint, address: number) {
        new DataView(memory.buffer).setBigUint64(address, BigInt(Math.floor(performance.now() * 1e6)), true)
        return 0
      }
    }
  }).exports as World
  memory = wasm.memory
  wasm._initialize()
  return wasm
}

function quantiles(batchMs: number[], commandsPerBatch: number) {
  const means = batchMs.map(ms => ms * 1e3 / commandsPerBatch)
  const sorted = [...means].sort((a, b) => a - b)
  return { p50: (sorted[9] + sorted[10]) / 2, p95: sorted[18], commandsPerBatch, batchMs, batchMeans: means }
}

function runWorkload(wasm: World, f: Workload) {
  wasm.mover_open(body.radius, body.height)
  wasm.mover_box(floor.min[0], floor.y - 1, floor.min[1], floor.max[0], floor.y, floor.max[1], 0)
  for (const box of f.boxes) wasm.mover_box(...box.min, ...box.max, box.yaw ?? 0)
  const data = { lab: [] as number[], box3dWasm: [] as number[] }
  const repeats = { lab: 128, box3dWasm: 128 }
  const warmupLeft = { lab: warmups, box3dWasm: warmups }
  const layout = { floor, settings: body, boxes: f.boxes }
  let memory = new Float32Array(wasm.memory.buffer)
  const last = { lab: f.start, box3dWasm: f.start }
  let turn = 0

  return function tick() {
    const lab = (turn % 2 + Math.floor(turn / 2)) % 2 === 0
    turn++
    const backend = lab ? 'lab' : 'box3dWasm'
    if (data[backend].length === samples) return false
    let position: Point = f.start
    const started = performance.now()
    for (let repeat = 0; repeat < repeats[backend]; repeat++) {
      position = f.start
      for (const [dx, dy, dz] of f.desired) {
        if (lab) {
          const target: Point = [position[0] + dx, position[1] + dy, position[2] + dz]
          if (canSweep(layout, f.boxes, position, target)) position = target
        } else {
          const index = wasm.mover_step(position[0], position[1], position[2], dx, dy, dz) / 4
          if (memory.buffer !== wasm.memory.buffer) memory = new Float32Array(wasm.memory.buffer)
          position = [memory[index], memory[index + 1], memory[index + 2]]
        }
      }
    }
    const elapsed = performance.now() - started
    last[backend] = position
    if (warmupLeft[backend] > 0) {
      if (elapsed < targetBatchMs && repeats[backend] < maximumRepeats) {
        const factor = Math.min(4, Math.max(2, Math.ceil(targetBatchMs / elapsed)))
        repeats[backend] = Math.min(maximumRepeats, repeats[backend] * factor)
      } else {
        warmupLeft[backend]--
      }
    } else {
      if (elapsed <= 0) throw new Error(`Timer resolution exceeded by ${backend} in ${f.id}`)
      data[backend].push(elapsed)
    }
    if (data.lab.length !== samples || data.box3dWasm.length !== samples) return false

    wasm.mover_close()
    const expected = fixtures.cases.find(entry => entry.id === f.id || `${entry.id}-128-distant` === f.id)!.expect
    const [min, max] = expected.box3d
    const labOk = last.lab.every((value, axis) => Math.abs(value - expected.lab[axis]) <= 1e-8)
    const box3dOk = last.box3dWasm.every((value, axis) => min[axis] <= value && value <= max[axis])
    console.log(`[box3d-bevy] ${JSON.stringify({ id: f.id, status: labOk && box3dOk ? 'pass' : 'fail',
      units: 'us per movement command', samples, targetBatchMs,
      lab: quantiles(data.lab, repeats.lab * f.desired.length),
      box3dWasm: quantiles(data.box3dWasm, repeats.box3dWasm * f.desired.length), finalPosition: last })}`)
    return true
  }
}

let index = 0
let wasm: World | undefined
let measure: (() => boolean) | undefined
export function tick() {
  if (index >= workloads.length) return
  try {
    wasm ??= initialize()
    measure ??= runWorkload(wasm, workloads[index])
    if (measure()) { index++; measure = undefined }
  } catch (error) {
    console.error(`[box3d-bevy] ${JSON.stringify({ status: 'fail', detail: String(error) })}`)
    index = workloads.length
  }
}
