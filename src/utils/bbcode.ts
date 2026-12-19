/**
 * Bangumi BBCode 实时预览与表情资源工具 (`src/utils/bbcode.ts`)
 * 供讨论回复编辑器与帖子/日志/回复编辑弹窗复用。
 */
import { normalizeBgmAssetUrl } from '~/utils/url'

export interface SmileItem {
  code: string
  path: string
}

export interface SmileTab {
  id: string
  label: string
  items: SmileItem[]
}

const GIF_SMILE_IDS = new Set([11, 23, 500, 501, 505, 515, 516, 517, 518, 519, 521, 522, 523])

export const SMILE_TABS: SmileTab[] = [
  {
    id: 'tv',
    label: 'TV娘',
    items: Array.from({ length: 102 }, (_, i) => {
      const codeNum = i + 24
      const fileNum = String(i + 1).padStart(2, '0')
      return { code: `(bgm${codeNum})`, path: `/img/smiles/tv/${fileNum}.gif` }
    }),
  },
  {
    id: 'bgm',
    label: '经典',
    items: Array.from({ length: 23 }, (_, i) => {
      const n = i + 1
      const ext = GIF_SMILE_IDS.has(n) ? 'gif' : 'png'
      return { code: `(bgm${String(n).padStart(2, '0')})`, path: `/img/smiles/bgm/${String(n).padStart(2, '0')}.${ext}` }
    }),
  },
  {
    id: 'vs',
    label: 'VS',
    items: Array.from({ length: 39 }, (_, i) => {
      const n = i + 200
      return { code: `(bgm${n})`, path: `/img/smiles/tv_vs/bgm_${n}.png` }
    }),
  },
  {
    id: 'tv500',
    label: '500系',
    items: Array.from({ length: 30 }, (_, i) => {
      const n = i + 500
      const ext = GIF_SMILE_IDS.has(n) ? 'gif' : 'png'
      return { code: `(bgm${n})`, path: `/img/smiles/tv_500/bgm_${n}.${ext}` }
    }),
  },
]

export function smileAssetUrl(path: string): string {
  return normalizeBgmAssetUrl(path)
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function resolveSmilePathByNum(num: number): string | null {
  if (num >= 1 && num <= 23) {
    const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
    return `/img/smiles/bgm/${String(num).padStart(2, '0')}.${ext}`
  }
  if (num >= 24 && num <= 125) {
    return `/img/smiles/tv/${String(num - 23).padStart(2, '0')}.gif`
  }
  if (num >= 200 && num <= 238) {
    return `/img/smiles/tv_vs/bgm_${num}.png`
  }
  if (num >= 500 && num <= 529) {
    const ext = GIF_SMILE_IDS.has(num) ? 'gif' : 'png'
    return `/img/smiles/tv_500/bgm_${num}.${ext}`
  }
  return null
}

export function renderBbcodePreview(raw: string): string {
  if (!raw.trim())
    return ''
  let html = escapeHtml(raw)
  html = html.replace(/\[code\]([\s\S]*?)\[\/code\]/gi, (_, c) => `<pre class="pv-code"><code>${c}</code></pre>`)
  html = html.replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, '<blockquote class="quote">$1</blockquote>')
  html = html.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>')
  html = html.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>')
  html = html.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<span style="text-decoration:underline">$1</span>')
  html = html.replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<del>$1</del>')
  html = html.replace(/\[mask\]([\s\S]*?)\[\/mask\]/gi, '<span class="tsu-text-mask">$1</span>')
  html = html.replace(/\[color=([#a-z0-9(),.%\s-]+)\]([\s\S]*?)\[\/color\]/gi, '<span style="color:$1">$2</span>')
  html = html.replace(/\[size=(\d{1,2})\]([\s\S]*?)\[\/size\]/gi, (_, sz, body) => {
    const px = Math.min(42, Math.max(11, Number.parseInt(sz, 10)))
    return `<span style="font-size:${px}px">${body}</span>`
  })
  html = html.replace(/\[align=(left|center|right)\]([\s\S]*?)\[\/align\]/gi, '<div style="text-align:$1">$2</div>')
  html = html.replace(/\[(left|center|right)\]([\s\S]*?)\[\/\1\]/gi, '<div style="text-align:$1">$2</div>')
  html = html.replace(/\[hr\]/gi, '<hr>')
  html = html.replace(/\[url=([^\]]+)\]([\s\S]*?)\[\/url\]/gi, (_, href, label) => {
    const safeHref = /^https?:\/\//i.test(href) ? href : '#'
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`
  })
  html = html.replace(/\[url\](https?:\/\/[^\[]+)\[\/url\]/gi, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
  html = html.replace(/\[img\](https?:\/\/[^\[]+)\[\/img\]/gi, '<img src="$1" alt="" class="pv-img" loading="lazy">')
  html = html.replace(/\(bgm(\d{1,3})\)/g, (full, n) => {
    const path = resolveSmilePathByNum(Number.parseInt(n, 10))
    return path ? `<img src="${smileAssetUrl(path)}" alt="${full}" class="smile">` : full
  })
  return html.replace(/\r?\n/g, '<br>')
}
