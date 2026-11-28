import { resolve } from 'node:path'
import Vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig } from 'vite'

const r = (...args: string[]) => resolve(import.meta.dirname, ...args)

export default defineConfig({
  resolve: {
    alias: {
      '~/': `${r('src')}/`,
    },
  },
  plugins: [
    Vue(),
    UnoCSS(),
  ],
  publicDir: 'preview',
  test: {
    environment: 'jsdom',
    include: ['src/tests/**/*.spec.ts'],
  },
})
