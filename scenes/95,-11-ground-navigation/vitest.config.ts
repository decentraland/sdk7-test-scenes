import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import tsconfig from './tsconfig.json'

export default defineConfig({
  resolve: {
    alias: Object.entries(tsconfig.compilerOptions.paths).reverse().map(([find, [path]]) => ({
      find, replacement: fileURLToPath(new URL(path, import.meta.url)),
    })),
  },
})
