/**
 * Tsugumi 色彩与双轨协调引擎 (`color.ts`)
 *
 * 设计目的：
 * 1. 内置以「若叶绿（Wakaba）」为首的低噪温润预设色盘（告别刺眼荧光亮绿，采用日本传统色若葉色 H≈95° 暖调新芽绿），并支持任意 Hex 自定义取色；
 * 2. 从条目封面图（`lain.bgm.tv` 支持匿名 CORS）实时采样提炼柔和种子色相与克制色度，缓存于本地；
 * 3. 提供三档色彩联动策略：
 *    - `linger`（余韵联动，默认）：条目页随封面派生 MD3 色阶，回到主页时自动延续上一个浏览条目的色相余韵，消除跨页突兀感；
 *    - `subject-only`（仅条目动态）：主页固定使用基准色盘，仅条目页随封面变化；
 *    - `fixed`（全局固定）：主页与条目页均锁定使用所选基准色盘（预设或自定义）。
 */

export type PresetPaletteId = 'wakaba' | 'sakura' | 'sora' | 'hojicha' | 'fuji' | 'custom'
export type ColorHarmonyMode = 'linger' | 'subject-only' | 'fixed'

export interface ColorSeed {
  hue: number // 0..360
  sat: number // 18..55 (克制饱和度基准)
}

export interface PalettePreset {
  id: Exclude<PresetPaletteId, 'custom'>
  name: string
  desc: string
  swatch: string
  seed: ColorSeed
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'wakaba',
    name: '若叶绿',
    desc: '暖调春芽若葉色',
    swatch: '#78A355',
    seed: { hue: 95, sat: 35 },
  },
  {
    id: 'sakura',
    name: '初樱粉',
    desc: '经典番组珊瑚粉',
    swatch: '#E58590',
    seed: { hue: 353, sat: 56 },
  },
  {
    id: 'sora',
    name: '晴空青',
    desc: '澄澈苍穹微风蓝',
    swatch: '#5796C9',
    seed: { hue: 206, sat: 48 },
  },
  {
    id: 'hojicha',
    name: '焙茶珀',
    desc: '温润书页琥珀金',
    swatch: '#C2894E',
    seed: { hue: 31, sat: 46 },
  },
  {
    id: 'fuji',
    name: '藤紫霞',
    desc: '清雅暮色浅藤紫',
    swatch: '#8B79C4',
    seed: { hue: 254, sat: 38 },
  },
]

const COVER_SEED_CACHE_KEY = 'tsugumi:cover-seeds:v2'

let memoryCache: Record<string, ColorSeed> | null = null

function getSeedCache(): Record<string, ColorSeed> {
  if (memoryCache)
    return memoryCache
  try {
    const raw = localStorage.getItem(COVER_SEED_CACHE_KEY)
    memoryCache = raw ? JSON.parse(raw) : {}
  }
  catch {
    memoryCache = {}
  }
  return memoryCache!
}

function saveSeedToCache(key: string, seed: ColorSeed) {
  const cache = getSeedCache()
  cache[key] = seed
  const keys = Object.keys(cache)
  if (keys.length > 160) {
    delete cache[keys[0]]
  }
  try {
    localStorage.setItem(COVER_SEED_CACHE_KEY, JSON.stringify(cache))
  }
  catch {
    // ignore quota errors
  }
}

/**
 * 将 #RRGGBB 转换为柔和校准后的 ColorSeed
 */
export function hexToColorSeed(hex: string): ColorSeed {
  const clean = hex.replace(/^#/, '').trim()
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return { hue: 95, sat: 35 }
  }
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255
  const { h, s } = rgbToHsl(r, g, b)
  return {
    hue: Math.round(h),
    // 限制饱和度上限，防止用户选纯 #00FF00 导致大面积荧光刺眼
    sat: Math.round(Math.max(18, Math.min(54, s * 0.82))),
  }
}

function rgbToHsl(r: number, g: number, b: number): { h: number, s: number, l: number } {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) {
    return { h: 0, s: 0, l: l * 100 }
  }
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r)
    h = ((g - b) / d + (g < b ? 6 : 0)) / 6
  else if (max === g)
    h = ((b - r) / d + 2) / 6
  else
    h = ((r - g) / d + 4) / 6
  return { h: h * 360, s: s * 100, l: l * 100 }
}

/**
 * 根据字符串确定性回退柔和色相（当无封面或离线加载失败时使用）
 */
export function fallbackSeedFromKey(key: string): ColorSeed {
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) - hash + key.charCodeAt(i)) | 0
  }
  const pleasantHues = [95, 198, 28, 346, 152, 224, 42, 268]
  const hue = pleasantHues[Math.abs(hash) % pleasantHues.length]
  return { hue, sat: 36 }
}

/**
 * 从封面 URL 提取主色相与柔和饱和度（36 桶色相加权聚类，剔除死白/死黑与脏灰像素）
 */
export async function extractCoverColorSeed(coverUrl: string, fallbackKey = ''): Promise<ColorSeed> {
  if (!coverUrl)
    return fallbackSeedFromKey(fallbackKey)

  const cached = getSeedCache()[coverUrl]
  if (cached)
    return cached

  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return fallbackSeedFromKey(fallbackKey || coverUrl)
  }

  return new Promise<ColorSeed>((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => {
      resolve(fallbackSeedFromKey(fallbackKey || coverUrl))
    }, 3500)

    img.onload = () => {
      clearTimeout(timer)
      try {
        const canvas = document.createElement('canvas')
        const w = 28
        const h = 38
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(fallbackSeedFromKey(fallbackKey || coverUrl))
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        const data = ctx.getImageData(0, 0, w, h).data

        // 18 个 20° 色相桶，按彩度与适中明度加权，避免取到黑白字或肤色噪点
        const buckets = Array.from({ length: 18 }, () => ({ weight: 0, hSin: 0, hCos: 0, satSum: 0 }))
        let totalChromaticWeight = 0

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3]
          if (a < 180)
            continue
          const r = data[i] / 255
          const g = data[i + 1] / 255
          const b = data[i + 2] / 255
          const { h: hue, s: sat, l: light } = rgbToHsl(r, g, b)

          if (light < 10 || light > 95 || sat < 9)
            continue

          const lightBalance = 1 - Math.abs(light - 52) / 52
          const weight = (sat / 100) * Math.max(0.25, lightBalance)
          const idx = Math.floor(hue / 20) % 18
          const rad = (hue * Math.PI) / 180
          buckets[idx].weight += weight
          buckets[idx].hSin += Math.sin(rad) * weight
          buckets[idx].hCos += Math.cos(rad) * weight
          buckets[idx].satSum += sat * weight
          totalChromaticWeight += weight
        }

        if (totalChromaticWeight < 1.2) {
          // 黑白漫画封面：退回极低饱和温润墨灰调
          const monoSeed: ColorSeed = { hue: 95, sat: 16 }
          saveSeedToCache(coverUrl, monoSeed)
          resolve(monoSeed)
          return
        }

        let best = buckets[0]
        for (const b of buckets) {
          if (b.weight > best.weight)
            best = b
        }

        let meanHue = (Math.atan2(best.hSin, best.hCos) * 180) / Math.PI
        if (meanHue < 0)
          meanHue += 360
        const meanSat = best.satSum / Math.max(0.001, best.weight)

        // 若采样落入刺眼的纯荧光绿区间 (118°~142°) 且高饱和，轻微向自然若叶/青翠收敛饱和度
        const isHarshGreen = meanHue >= 115 && meanHue <= 145
        const tunedSat = Math.round(
          Math.max(22, Math.min(isHarshGreen ? 36 : 44, meanSat * 0.62)),
        )

        const seed: ColorSeed = {
          hue: Math.round(meanHue),
          sat: tunedSat,
        }
        saveSeedToCache(coverUrl, seed)
        resolve(seed)
      }
      catch {
        resolve(fallbackSeedFromKey(fallbackKey || coverUrl))
      }
    }

    img.onerror = () => {
      clearTimeout(timer)
      resolve(fallbackSeedFromKey(fallbackKey || coverUrl))
    }

    img.src = coverUrl
  })
}

/**
 * 根据首页色种与条目页色种生成全套内联 CSS 变量表（同时适配 Light / Dark）
 */
export function buildThemeCssVars(
  homeSeed: ColorSeed,
  subjectSeed: ColorSeed,
  isDark: boolean,
): Record<string, string> {
  const hh = homeSeed.hue
  const hs = homeSeed.sat

  const sh = subjectSeed.hue
  const ss = subjectSeed.sat

  if (!isDark) {
    // 浅色模式：清透纸感主页 + 柔和 MD3 种子色阶条目页
    const bgSat = Math.min(24, Math.round(hs * 0.52))
    const primaryLightness = hh >= 70 && hh <= 165 ? 43 : 54 // 黄绿/若叶色系适当压低明度，杜绝亮绿刺眼感
    const primarySat = hh >= 70 && hh <= 165 ? Math.min(38, hs) : Math.min(64, Math.round(hs * 1.12))

    const mdPrimaryL = sh >= 70 && sh <= 165 ? 35 : 38
    const mdSurfSat = Math.min(36, Math.round(ss * 0.85))

    return {
      '--tsu-hue': String(hh),
      '--tsu-primary': `hsl(${hh}, ${primarySat}%, ${primaryLightness}%)`,
      '--tsu-primary-soft': `hsl(${hh}, ${Math.min(48, Math.round(hs * 1.1))}%, 92.5%)`,
      '--tsu-primary-ink': `hsl(${hh}, ${Math.min(46, hs + 6)}%, 29%)`,
      '--tsu-bg': `hsl(${hh}, ${bgSat}%, 96.8%)`,
      '--tsu-surface': '#ffffff',
      '--tsu-surface-subtle': `hsl(${hh}, ${Math.min(20, Math.round(hs * 0.45))}%, 93%)`,
      '--tsu-surface-hover': `hsl(${hh}, ${Math.min(22, Math.round(hs * 0.5))}%, 89.5%)`,
      '--tsu-text-1': `hsl(${hh}, 14%, 13%)`,
      '--tsu-text-2': `hsl(${hh}, 9%, 37%)`,
      '--tsu-text-3': `hsl(${hh}, 7%, 56%)`,
      '--tsu-border': `hsla(${hh}, 20%, 20%, 0.075)`,
      '--tsu-shadow-sm': `0 4px 18px -4px hsla(${hh}, 24%, 16%, 0.06)`,
      '--tsu-shadow-lg': `0 20px 44px -12px hsla(${hh}, 28%, 16%, 0.13)`,

      '--md-h': String(sh),
      '--md-s': `${ss}%`,
      '--md-surface': `hsl(${sh}, ${mdSurfSat}%, 95.4%)`,
      '--md-surface-tray': `hsl(${sh}, ${Math.max(14, mdSurfSat - 4)}%, 91.2%)`,
      '--md-surface-bright': '#ffffff',
      '--md-surface-low': `hsl(${sh}, ${Math.max(14, mdSurfSat - 5)}%, 93.2%)`,
      '--md-surface-high': `hsl(${sh}, ${Math.max(14, mdSurfSat - 4)}%, 88.8%)`,
      '--md-secondary-container': `hsl(${sh}, ${Math.min(48, ss + 10)}%, 86.5%)`,
      '--md-on-secondary': `hsl(${sh}, ${Math.min(52, ss + 14)}%, 18%)`,
      '--md-primary': `hsl(${sh}, ${Math.min(52, ss + 12)}%, ${mdPrimaryL}%)`,
      '--md-on-primary': '#ffffff',
      '--md-on-surface': `hsl(${sh}, 28%, 12.5%)`,
      '--md-on-surface-variant': `hsl(${sh}, 14%, 39%)`,
      '--md-outline': `hsla(${sh}, 24%, 22%, 0.09)`,
      '--md-poster-glow': `hsla(${sh}, ${Math.min(48, ss + 10)}%, 36%, 0.24)`,
    }
  }

  // 深色模式：温润苔炭暗房 + MD3 柔和暗色表面阶梯
  const darkPrimarySat = hh >= 70 && hh <= 165 ? Math.min(44, hs + 8) : Math.min(68, hs + 14)
  const darkMdSat = Math.min(22, Math.round(ss * 0.55))

  return {
    '--tsu-hue': String(hh),
    '--tsu-primary': `hsl(${hh}, ${darkPrimarySat}%, 66%)`,
    '--tsu-primary-soft': `hsla(${hh}, ${darkPrimarySat}%, 62%, 0.16)`,
    '--tsu-primary-ink': `hsl(${hh}, ${Math.min(65, darkPrimarySat + 12)}%, 82%)`,
    '--tsu-bg': `hsl(${hh}, 10%, 8.2%)`,
    '--tsu-surface': `hsl(${hh}, 10%, 11.8%)`,
    '--tsu-surface-subtle': `hsl(${hh}, 10%, 15.2%)`,
    '--tsu-surface-hover': `hsl(${hh}, 11%, 19%)`,
    '--tsu-text-1': `hsl(${hh}, 14%, 93%)`,
    '--tsu-text-2': `hsl(${hh}, 8%, 66%)`,
    '--tsu-text-3': `hsl(${hh}, 6%, 46%)`,
    '--tsu-border': 'rgba(255, 255, 255, 0.075)',
    '--tsu-shadow-sm': '0 8px 24px -6px rgba(0, 0, 0, 0.38)',
    '--tsu-shadow-lg': '0 24px 52px -12px rgba(0, 0, 0, 0.62)',

    '--md-h': String(sh),
    '--md-s': `${ss}%`,
    '--md-surface': `hsl(${sh}, ${darkMdSat}%, 9.2%)`,
    '--md-surface-tray': `hsl(${sh}, ${darkMdSat}%, 12.6%)`,
    '--md-surface-bright': `hsl(${sh}, ${darkMdSat + 2}%, 16.2%)`,
    '--md-surface-low': `hsl(${sh}, ${darkMdSat}%, 13%)`,
    '--md-surface-high': `hsl(${sh}, ${darkMdSat + 2}%, 18.5%)`,
    '--md-secondary-container': `hsl(${sh}, ${Math.min(34, ss)}%, 23.5%)`,
    '--md-on-secondary': `hsl(${sh}, ${Math.min(68, ss + 24)}%, 88%)`,
    '--md-primary': `hsl(${sh}, ${Math.min(56, ss + 16)}%, 71%)`,
    '--md-on-primary': `hsl(${sh}, 42%, 12%)`,
    '--md-on-surface': `hsl(${sh}, 16%, 92.5%)`,
    '--md-on-surface-variant': `hsl(${sh}, 11%, 63%)`,
    '--md-outline': `hsla(${sh}, 24%, 82%, 0.09)`,
    '--md-poster-glow': `hsla(${sh}, ${Math.min(50, ss + 12)}%, 44%, 0.32)`,
  }
}
