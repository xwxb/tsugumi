import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { deflateSync } from 'node:zlib'

const root = resolve(import.meta.dirname, '..')
const extDir = resolve(root, 'extension')
const assetsDir = resolve(extDir, 'assets')

mkdirSync(assetsDir, { recursive: true })

// 生成纯正若叶绿 Wakaba (#6F9C4E -> #5C873E) 圆角图标 PNG（零外部依赖 CRC32 + zlib）
function crc32(buf: Uint8Array): number {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0)
    }
  }
  return (c ^ 0xFFFFFFFF) >>> 0
}

function pngChunk(type: string, data: Uint8Array): Buffer {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crcInput = Buffer.concat([typeBuf, Buffer.from(data)])
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(crcInput), 0)
  return Buffer.concat([len, typeBuf, Buffer.from(data), crcBuf])
}

function generateIconPng(size: number): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4))
  const rCorner = size * 0.24
  for (let y = 0; y < size; y++) {
    const rowOffset = y * (1 + size * 4)
    raw[rowOffset] = 0
    for (let x = 0; x < size; x++) {
      const px = rowOffset + 1 + x * 4
      const qx = Math.max(Math.abs(x + 0.5 - size / 2) - (size / 2 - rCorner), 0)
      const qy = Math.max(Math.abs(y + 0.5 - size / 2) - (size / 2 - rCorner), 0)
      const dist = Math.hypot(qx, qy) - rCorner
      const alpha = Math.max(0, Math.min(1, 0.5 - dist))

      const nx = (x + 0.5) / size
      const ny = (y + 0.5) / size
      const inTileX = (nx >= 0.25 && nx <= 0.46) || (nx >= 0.54 && nx <= 0.75)
      const inTileY = (ny >= 0.26 && ny <= 0.47) || (ny >= 0.55 && ny <= 0.76)
      const isBottomRight = nx >= 0.54 && ny >= 0.55
      const inGlyph = inTileX && inTileY && !isBottomRight
      const inAccentDot = isBottomRight && inTileX && inTileY

      // 若叶绿温润底色 (#79A556 -> #5E893F)
      const t = ny
      let r = Math.round(121 * (1 - t) + 94 * t)
      let g = Math.round(165 * (1 - t) + 137 * t)
      let b = Math.round(86 * (1 - t) + 63 * t)

      if (inGlyph) {
        r = 250
        g = 252
        b = 247
      }
      else if (inAccentDot) {
        r = 216
        g = 236
        b = 194
      }

      raw[px] = r
      raw[px + 1] = g
      raw[px + 2] = b
      raw[px + 3] = Math.round(alpha * 255)
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const idat = deflateSync(raw)
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', new Uint8Array(0)),
  ])
}

for (const sz of [16, 48, 128]) {
  writeFileSync(resolve(assetsDir, `icon-${sz}.png`), generateIconPng(sz))
}

const earlyGuardCss = `/* Tsugumi Zero-Flash Guard (injected at document_start) */
html.tsugumi-takeover {
  background-color: #F6F8F3 !important;
}
html.tsugumi-takeover[data-tsu-theme="dark"] {
  background-color: #131612 !important;
}
html.tsugumi-takeover:not(.tsugumi-show-ukagaka) body > :not(#tsugumi) {
  display: none !important;
}
html.tsugumi-takeover.tsugumi-show-ukagaka body > :not(#tsugumi):not(#robot):not(#TB_overlay):not(#TB_window) {
  display: none !important;
}
html.tsugumi-takeover.tsugumi-show-ukagaka body > #robot {
  z-index: 950 !important;
}
html.tsugumi-takeover.tsugumi-show-ukagaka body > #TB_overlay {
  z-index: 99980 !important;
}
html.tsugumi-takeover.tsugumi-show-ukagaka body > #TB_window {
  z-index: 99990 !important;
}
html.tsugumi-takeover body {
  margin: 0 !important;
  padding: 0 !important;
  background: transparent !important;
  overflow: auto !important;
  min-width: 0 !important;
}
`
writeFileSync(resolve(assetsDir, 'early-guard.css'), earlyGuardCss, 'utf8')

const manifestVersion = (() => {
  const raw = process.env.RELEASE_VERSION?.trim()
  if (!raw)
    return '0.2.0'
  const cleaned = raw.replace(/^v/i, '').split('-')[0]
  return /^\d+(?:\.\d+){0,3}$/.test(cleaned) ? cleaned : '0.2.0'
})()

const manifest = {
  manifest_version: 3,
  name: 'Tsugumi — 番组桌面与定制条目页',
  version: manifestVersion,
  description: '为 Bangumi (bgm.tv / bangumi.tv / chii.in) 提供新标签页式弹性桌面、若叶绿余韵配色与可定制条目页',
  icons: {
    16: 'assets/icon-16.png',
    48: 'assets/icon-48.png',
    128: 'assets/icon-128.png',
  },
  action: {
    default_title: 'Tsugumi — 点击切换原版 / 新版 UI',
    default_icon: {
      16: 'assets/icon-16.png',
      48: 'assets/icon-48.png',
    },
  },
  background: {
    service_worker: 'dist/background/index.js',
    type: 'module',
  },
  permissions: [
    'storage',
  ],
  host_permissions: [
    '*://bgm.tv/*',
    '*://*.bgm.tv/*',
    '*://bangumi.tv/*',
    '*://*.bangumi.tv/*',
    '*://chii.in/*',
    '*://*.chii.in/*',
  ],
  content_scripts: [
    {
      matches: [
        '*://bgm.tv/*',
        '*://www.bgm.tv/*',
        '*://bangumi.tv/*',
        '*://www.bangumi.tv/*',
        '*://chii.in/*',
        '*://www.chii.in/*',
      ],
      css: ['assets/early-guard.css'],
      js: ['dist/contentScripts/index.global.js'],
      run_at: 'document_start',
    },
  ],
  web_accessible_resources: [
    {
      resources: [
        'assets/*',
      ],
      matches: [
        '*://bgm.tv/*',
        '*://www.bgm.tv/*',
        '*://bangumi.tv/*',
        '*://www.bangumi.tv/*',
        '*://chii.in/*',
        '*://www.chii.in/*',
      ],
    },
  ],
}

writeFileSync(resolve(extDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
console.log('[prepare] Generated extension/manifest.json, Wakaba icons, and early-guard.css')
