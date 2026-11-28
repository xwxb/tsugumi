import { resolve } from 'node:path'
import Vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig, type Plugin } from 'vite'

const r = (...args: string[]) => resolve(import.meta.dirname, ...args)

/**
 * 将编译出的全部 Vue 组件 scoped CSS 与 UnoCSS 内联进 Content Script IIFE 顶部：
 * 彻底消除 Shadow DOM `<link href="chrome-extension://.../style.css">` 因扩展重载失效、
 * 浏览器缓存或异步网络竞态导致的偶发裸奔无样式崩溃。
 */
function inlineShadowStylesPlugin(): Plugin {
  return {
    name: 'tsugumi:inline-shadow-styles',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let combinedCss = ''
      for (const [fileName, item] of Object.entries(bundle)) {
        if (fileName.endsWith('.css') && item.type === 'asset') {
          combinedCss += `${typeof item.source === 'string' ? item.source : Buffer.from(item.source).toString('utf8')}\n`
          delete bundle[fileName]
        }
      }
      if (!combinedCss)
        return
      for (const item of Object.values(bundle)) {
        if (item.type === 'chunk' && item.isEntry) {
          item.code = `globalThis.__TSUGUMI_BUNDLED_CSS__=${JSON.stringify(combinedCss)};\n${item.code}`
        }
      }
    },
  }
}

export default defineConfig({
  resolve: {
    alias: {
      '~/': `${r('src')}/`,
    },
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
    '__VUE_OPTIONS_API__': JSON.stringify(true),
    '__VUE_PROD_DEVTOOLS__': JSON.stringify(false),
  },
  plugins: [
    Vue(),
    UnoCSS(),
    inlineShadowStylesPlugin(),
  ],
  publicDir: false,
  build: {
    outDir: r('extension/dist/contentScripts'),
    cssCodeSplit: false,
    emptyOutDir: true,
    sourcemap: false,
    target: ['chrome120', 'firefox120', 'safari17'],
    lib: {
      entry: r('src/contentScripts/index.ts'),
      name: 'TsugumiContent',
      formats: ['iife'],
      cssFileName: 'style',
    },
    rollupOptions: {
      output: {
        entryFileNames: 'index.global.js',
        extend: true,
      },
    },
  },
})
