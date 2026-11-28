import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const r = (...args: string[]) => resolve(import.meta.dirname, ...args)

export default defineConfig({
  resolve: {
    alias: {
      '~/': `${r('src')}/`,
    },
  },
  publicDir: false,
  build: {
    outDir: r('extension/dist/background'),
    emptyOutDir: true,
    sourcemap: false,
    target: ['chrome120', 'firefox120', 'safari17'],
    lib: {
      entry: r('src/background/index.ts'),
      name: 'TsugumiBackground',
      formats: ['es'],
    },
    rollupOptions: {
      output: {
        entryFileNames: 'index.js',
      },
    },
  },
})
