export function decodeBase64(value) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  const padding = value.endsWith('==') ? 2 : Number(value.endsWith('='))
  const bytes = new Uint8Array(value.length * 3 / 4 - padding)
  let accumulator = 0
  let bits = 0
  let offset = 0
  for (const char of value) {
    if (char === '=') break
    accumulator = (accumulator << 6) | alphabet.indexOf(char)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes[offset++] = accumulator >>> bits
    }
  }
  return bytes
}

export function openMoverWasm(module) {
  let memory
  const wasm = new WebAssembly.Instance(module, {
    env: { emscripten_notify_memory_growth() {} },
    wasi_snapshot_preview1: {
      proc_exit(code) { throw new Error(`Box3D exited ${code}`) },
      fd_write() { return 52 },
      fd_close() { return 52 },
      fd_seek() { return 52 },
      clock_time_get(_clock, _precision, address) {
        new DataView(memory.buffer).setBigUint64(address, BigInt(Math.floor(performance.now() * 1e6)), true)
        return 0
      }
    }
  }).exports
  memory = wasm.memory
  wasm._initialize()
  return wasm
}
