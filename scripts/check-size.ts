/**
 * 构建产物体积巡检脚本 (`scripts/check-size.ts`)
 * 确保 `extension/` 插件目录始终轻量纯净（无预览图、无 sourcemap、无冗余字体），
 * 严守 < 2 MB 工程警戒线与 < 30 MB 硬性体积上限。
 */
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const EXT_DIR = join(import.meta.dirname, '../extension')
const SOFT_LIMIT_BYTES = 2 * 1024 * 1024 // 2 MB 工程内控线
const HARD_LIMIT_BYTES = 30 * 1024 * 1024 // 30 MB 用户红线

interface FileStatEntry {
  relPath: string
  bytes: number
}

function collectFiles(dir: string, acc: FileStatEntry[] = []): FileStatEntry[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) {
      collectFiles(full, acc)
    }
    else {
      acc.push({
        relPath: relative(EXT_DIR, full),
        bytes: st.size,
      })
    }
  }
  return acc
}

const files = collectFiles(EXT_DIR).sort((a, b) => b.bytes - a.bytes)
const totalBytes = files.reduce((s, f) => s + f.bytes, 0)

for (const f of files) {
  if (f.relPath.endsWith('.map') || f.relPath.startsWith('covers/')) {
    console.error(`[tsugumi:size] 检测到禁止打入插件包的开发文件: ${f.relPath}`)
    process.exit(1)
  }
}

const totalKB = (totalBytes / 1024).toFixed(1)
const totalMB = (totalBytes / (1024 * 1024)).toFixed(2)
const detail = files.map(f => `${f.relPath} (${(f.bytes / 1024).toFixed(1)} KB)`).join(', ')

console.log(`[tsugumi:size] extension 总体积: ${totalKB} KB (${totalMB} MB / 上限 30 MB) — ${detail}`)

if (totalBytes > HARD_LIMIT_BYTES) {
  console.error(`[tsugumi:size] 超出 30 MB 硬上限！当前: ${totalMB} MB`)
  process.exit(1)
}
if (totalBytes > SOFT_LIMIT_BYTES) {
  console.warn(`[tsugumi:size] 注意：体积已超过 2 MB 轻量警戒线 (${totalMB} MB)，请检查是否引入了大体积依赖。`)
}
